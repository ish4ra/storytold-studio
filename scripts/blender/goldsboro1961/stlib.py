"""Shared helpers for the Goldsboro 1961 Blender scenes (bpy 5.x, headless EEVEE).

Usage (from repo root), either with the Blender app or a Python that has `pip install bpy==5.3.1`:
    blender -b --python scripts/blender/goldsboro1961/<scene>.py -- --still 120   # one test keyframe PNG
    python  scripts/blender/goldsboro1961/<scene>.py --still 120
    scripts/blender/goldsboro1961/render_clip.sh <scene>.py <name>.mp4 <frames>    # full clip -> MP4

Requires the `bpy` module (pip install bpy==5.3.1, Python 3.13). On machines without a GPU,
install Mesa (libegl1 libegl-mesa0 libgl1-mesa-dri mesa-vulkan-drivers) so EEVEE can run on llvmpipe.
"""
from __future__ import annotations

import argparse
import math
import os
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

REPO = Path(__file__).resolve().parents[3]
OUT_DIR = REPO / "public" / "blender" / "goldsboro1961"


# ----------------------------------------------------------------------------- scene / render

def reset_scene() -> bpy.types.Scene:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    return scene


def setup_render(scene, frames: int, samples: int = 24, vol_tile: int = 8, vol_samples: int = 48):
    r = scene.render
    r.engine = "BLENDER_EEVEE"
    r.resolution_x, r.resolution_y, r.resolution_percentage = 1080, 1920, 100
    r.fps = 30
    scene.frame_start, scene.frame_end = 1, frames
    r.film_transparent = False
    e = scene.eevee
    samples = int(os.environ.get("ST_SAMPLES", samples))
    vol_samples = int(os.environ.get("ST_VOL_SAMPLES", vol_samples))
    e.taa_render_samples = samples
    e.volumetric_tile_size = str(vol_tile)
    e.volumetric_samples = vol_samples
    e.volumetric_sample_distribution = 0.85
    e.use_volumetric_shadows = os.environ.get("ST_VOL_SHADOWS", "1") == "1"
    e.volumetric_shadow_samples = 12
    e.use_shadows = os.environ.get("ST_SHADOWS", "1") == "1"
    e.shadow_ray_count = 1
    e.shadow_step_count = 4
    e.shadow_resolution_scale = float(os.environ.get("ST_SHADOW_RES", 0.5))
    e.use_raytracing = False
    e.clamp_surface_indirect = 10.0
    for vt, look in (("AgX", "AgX - High Contrast"), ("Filmic", "High Contrast")):
        try:
            scene.view_settings.view_transform = vt
            try:
                scene.view_settings.look = look
            except TypeError:
                pass
            break
        except TypeError:
            continue
    scene.view_settings.exposure = 0.0


def set_world(scene, color=(0.004, 0.006, 0.012), strength=1.0, density=0.0, vol_color=(0.6, 0.7, 0.85),
              anisotropy=0.55):
    world = bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = (*color, 1)
    bg.inputs["Strength"].default_value = strength
    nt.links.new(bg.outputs[0], out.inputs["Surface"])
    if density > 0:
        vol = nt.nodes.new("ShaderNodeVolumePrincipled")
        vol.inputs["Density"].default_value = density
        vol.inputs["Color"].default_value = (*vol_color, 1)
        vol.inputs["Anisotropy"].default_value = anisotropy
        nt.links.new(vol.outputs[0], out.inputs["Volume"])
    return world


def setup_compositor(scene, glare_threshold=0.9, glare_strength=0.55, glare_size=7, vignette=0.55,
                     glare_type="Fog Glow", streaks=False):
    """Render Layers -> Glare (bloom) -> [optional streaks] -> lens dispersion -> vignette -> output."""
    if os.environ.get("ST_COMP", "1") != "1":
        return None
    tree = bpy.data.node_groups.new("Comp", "CompositorNodeTree")
    tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    scene.compositing_node_group = tree
    n = tree.nodes
    L = tree.links
    rl = n.new("CompositorNodeRLayers")
    rl.scene = scene
    g = n.new("CompositorNodeGlare")
    g.inputs["Type"].default_value = glare_type
    g.inputs["Quality"].default_value = "High"
    g.inputs["Threshold"].default_value = glare_threshold
    g.inputs["Strength"].default_value = glare_strength
    g.inputs["Size"].default_value = glare_size / 9.0 if glare_size > 1 else glare_size
    L.new(rl.outputs["Image"], g.inputs["Image"])
    last = g.outputs["Image"]
    if streaks:
        s = n.new("CompositorNodeGlare")
        s.inputs["Type"].default_value = "Streaks"
        s.inputs["Quality"].default_value = "High"
        s.inputs["Threshold"].default_value = glare_threshold * 1.6
        s.inputs["Strength"].default_value = 0.18
        s.inputs["Streaks"].default_value = 4
        s.inputs["Streaks Angle"].default_value = math.radians(45)
        s.inputs["Fade"].default_value = 0.9
        L.new(last, s.inputs["Image"])
        last = s.outputs["Image"]
    ld = n.new("CompositorNodeLensdist")
    ld.inputs["Dispersion"].default_value = 0.012
    ld.inputs["Distortion"].default_value = 0.0
    L.new(last, ld.inputs["Image"])
    last = ld.outputs["Image"]
    # vignette
    em = n.new("CompositorNodeEllipseMask")
    em.inputs["Size"].default_value = (0.95, 0.80)
    em.inputs["Position"].default_value = (0.5, 0.5)
    bl = n.new("CompositorNodeBlur")
    bl.inputs["Size"].default_value = (420, 420)
    bl.inputs["Type"].default_value = "Gaussian"
    L.new(em.outputs["Mask"], bl.inputs["Image"])
    mr = n.new("ShaderNodeMapRange")
    mr.inputs["To Min"].default_value = 1.0 - vignette
    mr.inputs["To Max"].default_value = 1.0
    L.new(bl.outputs["Image"], mr.inputs["Value"])
    mx = n.new("ShaderNodeMix")
    mx.data_type = "RGBA"
    mx.blend_type = "MULTIPLY"
    mx.inputs["Factor"].default_value = 1.0
    L.new(last, mx.inputs[6])
    L.new(mr.outputs[0], mx.inputs[7])
    out = n.new("NodeGroupOutput")
    L.new(mx.outputs[2], out.inputs[0])
    return tree


def setup_output(scene, name: str):
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    r = scene.render
    r.image_settings.media_type = "VIDEO"
    r.image_settings.file_format = "FFMPEG"
    r.ffmpeg.format = "MPEG4"
    r.ffmpeg.codec = "H264"
    r.ffmpeg.constant_rate_factor = "HIGH"
    r.ffmpeg.ffmpeg_preset = "GOOD"
    r.ffmpeg.gopsize = 15
    r.ffmpeg.audio_codec = "NONE"
    r.filepath = str(OUT_DIR / name)
    r.use_file_extension = False


def cli_and_render(scene, name: str):
    ap = argparse.ArgumentParser()
    ap.add_argument("--still", type=int, default=None, help="render one keyframe PNG to the scratch path")
    ap.add_argument("--still-out", default=None)
    ap.add_argument("--pct", type=int, default=100)
    ap.add_argument("--range", default=None, help="start:end subset (debug)")
    ap.add_argument("--save-blend", action="store_true")
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    if bpy.app.binary_path and not sys.argv[0].endswith(".py") and "--" not in sys.argv:
        argv = []  # launched by the Blender app without script args
    a = ap.parse_args(argv)
    scene.render.resolution_percentage = a.pct
    if a.save_blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(OUT_DIR / name.replace(".mp4", ".blend")))
    if a.still is not None:
        for f in range(scene.frame_start, a.still + 1):  # step so particle caches evaluate
            scene.frame_set(f)
        scene.render.image_settings.media_type = "IMAGE"
        scene.render.image_settings.file_format = "PNG"
        scene.render.filepath = a.still_out or str(OUT_DIR / f"_test_{name.replace('.mp4', '')}_f{a.still}.png")
        bpy.ops.render.render(write_still=True)
        print("STILL", scene.render.filepath)
        return
    # Default: resumable PNG sequence (robust to llvmpipe crashes), encoded to H.264 MP4 by encode.sh.
    # Frames are stepped in order so particle simulations stay correct; existing frames are skipped.
    frames_dir = OUT_DIR / "_frames" / name.replace(".mp4", "")
    frames_dir.mkdir(parents=True, exist_ok=True)
    start, end = scene.frame_start, scene.frame_end
    if a.range:
        s_, e_ = a.range.split(":")
        start, end = int(s_), int(e_)
    scene.render.image_settings.media_type = "IMAGE"
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_depth = "8"
    scene.render.image_settings.compression = 30
    for f in range(scene.frame_start, end + 1):
        scene.frame_set(f)
        if f < start:
            continue
        out = frames_dir / f"{f:04d}.png"
        if out.exists() and out.stat().st_size > 0:
            continue
        tmp = frames_dir / f"_tmp_{f:04d}.png"
        scene.render.filepath = str(tmp)
        bpy.ops.render.render(write_still=True)
        os.replace(tmp, out)
        print(f"FRAME_DONE {f}", flush=True)
    print("SEQUENCE_DONE", frames_dir, flush=True)


# ----------------------------------------------------------------------------- objects

def link(obj, coll=None):
    (coll or bpy.context.scene.collection).objects.link(obj)
    return obj


def mesh_obj(name, verts, faces, smooth=True, coll=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.validate()
    me.update()
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    return link(ob, coll)


def loft(name, sections, closed_ends=True, smooth=True, coll=None):
    """sections: list of rings (each a list of Vector-like with equal length). Returns object."""
    n = len(sections[0])
    verts, faces = [], []
    for ring in sections:
        verts.extend(ring)
    for i in range(len(sections) - 1):
        a0, b0 = i * n, (i + 1) * n
        for j in range(n):
            j2 = (j + 1) % n
            faces.append((a0 + j, a0 + j2, b0 + j2, b0 + j))
    if closed_ends:
        faces.append(tuple(reversed(range(n))))
        last = (len(sections) - 1) * n
        faces.append(tuple(range(last, last + n)))
    return mesh_obj(name, verts, faces, smooth, coll)


def lathe(name, profile, segments=48, axis="X", coll=None, smooth=True):
    """profile: list of (axial, radius). Revolve around axis; tips with r=0 collapse to poles."""
    rings = []
    for ax, r in profile:
        ring = []
        for k in range(segments):
            t = 2 * math.pi * k / segments
            c, s = math.cos(t) * max(r, 1e-4), math.sin(t) * max(r, 1e-4)
            ring.append(Vector((ax, c, s)) if axis == "X" else Vector((c, s, ax)))
        rings.append(ring)
    return loft(name, rings, closed_ends=True, smooth=smooth, coll=coll)


def add_mod(ob, kind, **kw):
    m = ob.modifiers.new(kind.lower(), kind)
    for k, v in kw.items():
        setattr(m, k, v)
    return m


def bevel(ob, width=0.02, segments=2):
    return add_mod(ob, "BEVEL", width=width, segments=segments, limit_method="ANGLE")


def subsurf(ob, levels=2):
    return add_mod(ob, "SUBSURF", levels=levels, render_levels=levels)


def empty(name, loc=(0, 0, 0), coll=None):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    return link(e, coll)


def parent(child, par, keep=True):
    bpy.context.view_layer.update()
    child.parent = par
    if keep:
        child.matrix_parent_inverse = par.matrix_world.inverted()
    return child


def apply_transform(ob):
    me = ob.data
    me.transform(ob.matrix_basis)
    ob.matrix_basis = Matrix.Identity(4)


def join(objs, name):
    """Merge mesh objects (applying their transforms) into one mesh object."""
    bpy.context.view_layer.update()   # matrix_world is stale for freshly moved objects
    bm = bmesh.new()
    mats = []
    for o in objs:
        me = o.data.copy()
        me.transform(o.matrix_world)
        for m in o.data.materials:
            if m and m.name not in [x.name for x in mats]:
                mats.append(m)
        idx_map = {i: (mats.index(m) if m else 0) for i, m in enumerate(o.data.materials)}
        for p in me.polygons:
            p.material_index = idx_map.get(p.material_index, 0)
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    for o in objs:
        bpy.data.objects.remove(o, do_unlink=True)
    ob = bpy.data.objects.new(name, me)
    return link(ob)


# ----------------------------------------------------------------------------- materials

def mat_principled(name, color=(0.05, 0.05, 0.05), metallic=0.0, roughness=0.5, emission=None,
                   emission_strength=0.0, alpha=1.0, coat=0.0, aniso=0.0, noise_bump=0.0, noise_scale=40.0,
                   rough_var=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Metallic"].default_value = metallic
    p.inputs["Roughness"].default_value = roughness
    p.inputs["Coat Weight"].default_value = coat
    p.inputs["Anisotropic"].default_value = aniso
    if emission is not None:
        p.inputs["Emission Color"].default_value = (*emission, 1)
        p.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0:
        p.inputs["Alpha"].default_value = alpha
    if noise_bump > 0 or rough_var > 0:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        nz = nt.nodes.new("ShaderNodeTexNoise")
        nz.inputs["Scale"].default_value = noise_scale
        nz.inputs["Detail"].default_value = 8
        nt.links.new(tc.outputs["Object"], nz.inputs["Vector"])
        if noise_bump > 0:
            bp = nt.nodes.new("ShaderNodeBump")
            bp.inputs["Strength"].default_value = noise_bump
            bp.inputs["Distance"].default_value = 0.01
            nt.links.new(nz.outputs["Fac"], bp.inputs["Height"])
            nt.links.new(bp.outputs["Normal"], p.inputs["Normal"])
        if rough_var > 0:
            mr = nt.nodes.new("ShaderNodeMapRange")
            mr.inputs["To Min"].default_value = max(0.0, roughness - rough_var)
            mr.inputs["To Max"].default_value = min(1.0, roughness + rough_var)
            nt.links.new(nz.outputs["Fac"], mr.inputs["Value"])
            nt.links.new(mr.outputs[0], p.inputs["Roughness"])
    return m


def mat_emission(name, color, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    o = nt.nodes.new("ShaderNodeOutputMaterial")
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs["Color"].default_value = (*color, 1)
    e.inputs["Strength"].default_value = strength
    nt.links.new(e.outputs[0], o.inputs["Surface"])
    return m, e


def mat_cloud(name, density=1.0, color=(0.7, 0.75, 0.85), scale=0.02, detail=7.0, contrast=(0.45, 0.75),
              anisotropy=0.4, emission=None, emission_strength=0.0, coord="world", falloff="sphere",
              falloff_range=(0.55, 1.0), distortion=0.3, offset_anim=None, roughness=0.62, absorption=None):
    """Procedural cloud/smoke/fire volume. coord: 'world' (meters, unstretched) or 'object'.
    falloff: 'sphere' (fade toward object bounds), 'z' (fade toward top/bottom), or None.
    offset_anim: ((x0,y0,z0), (x1,y1,z1), f0, f1) linear drift of the noise field."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N, Lk = nt.nodes, nt.links
    o = N.new("ShaderNodeOutputMaterial")
    v = N.new("ShaderNodeVolumePrincipled")
    v.inputs["Color"].default_value = (*color, 1)
    v.inputs["Anisotropy"].default_value = anisotropy
    if absorption is not None:
        v.inputs["Absorption Color"].default_value = (*absorption, 1)
    if emission is not None:
        v.inputs["Emission Color"].default_value = (*emission, 1)
        v.inputs["Emission Strength"].default_value = emission_strength
    tc = N.new("ShaderNodeTexCoord")
    geo = N.new("ShaderNodeNewGeometry")
    src = geo.outputs["Position"] if coord == "world" else tc.outputs["Object"]
    mp = N.new("ShaderNodeMapping")
    Lk.new(src, mp.inputs["Vector"])
    if offset_anim:
        a, b, f0, f1 = offset_anim
        mp.inputs["Location"].default_value = a
        mp.inputs["Location"].keyframe_insert("default_value", frame=f0)
        mp.inputs["Location"].default_value = b
        mp.inputs["Location"].keyframe_insert("default_value", frame=f1)
        for fc in _fcurves(nt):
            for k in fc.keyframe_points:
                k.interpolation = "LINEAR"
    nz = N.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = scale
    nz.inputs["Detail"].default_value = detail
    nz.inputs["Roughness"].default_value = roughness
    nz.inputs["Distortion"].default_value = distortion
    Lk.new(mp.outputs[0], nz.inputs["Vector"])
    mr = N.new("ShaderNodeMapRange")
    mr.interpolation_type = "SMOOTHSTEP"
    mr.inputs["From Min"].default_value = contrast[0]
    mr.inputs["From Max"].default_value = contrast[1]
    Lk.new(nz.outputs["Fac"], mr.inputs["Value"])
    dens = mr.outputs[0]
    if falloff:
        if falloff == "sphere":
            ln = N.new("ShaderNodeVectorMath")
            ln.operation = "LENGTH"
            Lk.new(tc.outputs["Object"], ln.inputs[0])
            fval = ln.outputs["Value"]
        else:
            sep = N.new("ShaderNodeSeparateXYZ")
            Lk.new(tc.outputs["Object"], sep.inputs[0])
            ab = N.new("ShaderNodeMath")
            ab.operation = "ABSOLUTE"
            Lk.new(sep.outputs["Z"], ab.inputs[0])
            fval = ab.outputs[0]
        fr = N.new("ShaderNodeMapRange")
        fr.interpolation_type = "SMOOTHSTEP"
        fr.inputs["From Min"].default_value = falloff_range[0]
        fr.inputs["From Max"].default_value = falloff_range[1]
        fr.inputs["To Min"].default_value = 1.0
        fr.inputs["To Max"].default_value = 0.0
        Lk.new(fval, fr.inputs["Value"])
        mul = N.new("ShaderNodeMath")
        mul.operation = "MULTIPLY"
        Lk.new(dens, mul.inputs[0])
        Lk.new(fr.outputs[0], mul.inputs[1])
        dens = mul.outputs[0]
    mul2 = N.new("ShaderNodeMath")
    mul2.operation = "MULTIPLY"
    mul2.inputs[1].default_value = density
    Lk.new(dens, mul2.inputs[0])
    Lk.new(mul2.outputs[0], v.inputs["Density"])
    Lk.new(v.outputs[0], o.inputs["Volume"])
    m["density_node"] = mul2.name
    return m, v, mul2


def volume_box(name, loc, scale, mat, shape="cube"):
    if shape == "cube":
        verts = [(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
        faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
        ob = mesh_obj(name, verts, faces, smooth=False)
    else:
        me = bpy.data.meshes.new(name)
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0)
        bm.to_mesh(me)
        bm.free()
        ob = link(bpy.data.objects.new(name, me))
    ob.location = loc
    ob.scale = scale
    assign(ob, mat)
    return ob


def ico(name, radius=1.0, subdiv=2, mat=None):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=radius)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    ob = link(bpy.data.objects.new(name, me))
    if mat:
        assign(ob, mat)
    return ob


def _fcurves(idblock):
    """Return fcurves of an ID's action (works with 5.x layered actions)."""
    ad = idblock.animation_data
    if not ad or not ad.action:
        return []
    act = ad.action
    if hasattr(act, "fcurves") and len(getattr(act, "fcurves", [])):
        return list(act.fcurves)
    out = []
    for layer in getattr(act, "layers", []):
        for strip in layer.strips:
            for bag in strip.channelbags:
                out.extend(bag.fcurves)
    return out


def interp_all(ob, mode="BEZIER", easing="AUTO"):
    for fc in _fcurves(ob):
        for k in fc.keyframe_points:
            k.interpolation = mode
            k.easing = easing


def assign(ob, *mats):
    ob.data.materials.clear()
    for m in mats:
        ob.data.materials.append(m)
    return ob


# ----------------------------------------------------------------------------- lights / camera

def light(name, kind, loc, energy, color=(1, 1, 1), rot=(0, 0, 0), size=0.5, spot=None, blend=0.3,
          shadow=True, vol=1.0):
    ld = bpy.data.lights.new(name, kind)
    ld.energy = energy
    ld.color = color
    ld.use_shadow = shadow
    if hasattr(ld, "volume_factor"):
        ld.volume_factor = vol
    if kind in ("AREA",):
        ld.size = size
    elif kind in ("POINT", "SPOT"):
        ld.shadow_soft_size = size
    elif kind == "SUN":
        ld.angle = size
    if kind == "SPOT" and spot:
        ld.spot_size = spot
        ld.spot_blend = blend
    ob = bpy.data.objects.new(name, ld)
    ob.location = loc
    ob.rotation_euler = rot
    return link(ob)


def look_at(ob, target):
    d = Vector(target) - ob.location
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def camera(name, loc, target=None, lens=35, fstop=2.8, focus_obj=None, focus_dist=10.0, sensor=36):
    cd = bpy.data.cameras.new(name)
    cd.lens = lens
    cd.sensor_width = sensor
    cd.clip_start = 0.05
    cd.clip_end = 5000
    cd.dof.use_dof = os.environ.get("ST_DOF", "1") == "1"
    cd.dof.aperture_fstop = fstop
    cd.dof.aperture_blades = 7
    if focus_obj is not None:
        cd.dof.focus_object = focus_obj
    else:
        cd.dof.focus_distance = focus_dist
    ob = bpy.data.objects.new(name, cd)
    ob.location = loc
    link(ob)
    if target is not None:
        look_at(ob, target)
    bpy.context.scene.camera = ob
    return ob


def track_to(ob, target):
    c = ob.constraints.new("TRACK_TO")
    c.target = target
    c.track_axis = "TRACK_NEGATIVE_Z"
    c.up_axis = "UP_Y"
    return c


def key_loc(ob, frame, loc):
    ob.location = loc
    ob.keyframe_insert("location", frame=frame)


def key_rot(ob, frame, rot):
    ob.rotation_euler = rot
    ob.keyframe_insert("rotation_euler", frame=frame)


def key_val(owner, path, frame, value):
    setattr(owner, path, value) if not isinstance(owner, bpy.types.NodeSocket) else None
    if isinstance(owner, bpy.types.NodeSocket):
        owner.default_value = value
        owner.keyframe_insert("default_value", frame=frame)
    else:
        owner.keyframe_insert(path, frame=frame)


def add_shake(ob, strength=0.02, scale=8.0, prop="location", seed=0):
    """Procedural noise on an already-keyframed (or static) transform channel."""
    if not (ob.animation_data and ob.animation_data.action):
        ob.keyframe_insert(prop, frame=1)
    for fc in _fcurves(ob):
        if fc.data_path == prop:
            m = fc.modifiers.new("NOISE")
            m.strength = strength
            m.scale = scale
            m.phase = seed * 13.7 + fc.array_index * 5.1


def mat_fire(name, strength=40.0, scale=2.2, flow=((0, 0, 0), (0, 0, -6), 1, 270), smoke_edge=0.35):
    """Surface fire: animated noise -> blackbody colour ramp emission, feathered to transparent at the
    silhouette (layer-weight facing) so displaced blobs read as soft flame instead of hard shells."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.surface_render_method = "BLENDED"
    m.use_transparency_overlap = True
    nt = m.node_tree
    nt.nodes.clear()
    N, Lk = nt.nodes, nt.links
    out = N.new("ShaderNodeOutputMaterial")
    tc = N.new("ShaderNodeTexCoord")
    mp = N.new("ShaderNodeMapping")
    Lk.new(tc.outputs["Object"], mp.inputs["Vector"])
    a, b, f0, f1 = flow
    mp.inputs["Location"].default_value = a
    mp.inputs["Location"].keyframe_insert("default_value", frame=f0)
    mp.inputs["Location"].default_value = b
    mp.inputs["Location"].keyframe_insert("default_value", frame=f1)
    for fc in _fcurves(nt):
        for k in fc.keyframe_points:
            k.interpolation = "LINEAR"
    nz = N.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = scale
    nz.inputs["Detail"].default_value = 10
    nz.inputs["Roughness"].default_value = 0.62
    nz.inputs["Distortion"].default_value = 1.6
    Lk.new(mp.outputs[0], nz.inputs["Vector"])
    lw = N.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.45
    # heat = noise * facing (hotter in the core of each blob)
    inv = N.new("ShaderNodeMath")
    inv.operation = "SUBTRACT"
    inv.inputs[0].default_value = 1.0
    Lk.new(lw.outputs["Facing"], inv.inputs[1])
    heat = N.new("ShaderNodeMath")
    heat.operation = "MULTIPLY"
    Lk.new(nz.outputs["Fac"], heat.inputs[0])
    Lk.new(inv.outputs[0], heat.inputs[1])
    hp = N.new("ShaderNodeMath")
    hp.operation = "MULTIPLY_ADD"
    hp.inputs[1].default_value = 1.9
    hp.inputs[2].default_value = -0.25
    Lk.new(heat.outputs[0], hp.inputs[0])
    ramp = N.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position, cr.elements[0].color = 0.0, (0.0, 0.0, 0.0, 1)
    cr.elements[1].position, cr.elements[1].color = 1.0, (1.0, 0.92, 0.72, 1)
    for pos, col in ((0.22, (0.35, 0.02, 0.0, 1)), (0.42, (1.0, 0.16, 0.01, 1)), (0.64, (1.0, 0.45, 0.06, 1)),
                     (0.84, (1.0, 0.72, 0.3, 1))):
        e = cr.elements.new(pos)
        e.color = col
    Lk.new(hp.outputs[0], ramp.inputs["Fac"])
    em = N.new("ShaderNodeEmission")
    em.inputs["Strength"].default_value = strength
    Lk.new(ramp.outputs["Color"], em.inputs["Color"])
    # alpha: heat thresholded -> wispy edges
    al = N.new("ShaderNodeMapRange")
    al.interpolation_type = "SMOOTHSTEP"
    al.inputs["From Min"].default_value = smoke_edge * 0.5
    al.inputs["From Max"].default_value = smoke_edge + 0.25
    Lk.new(heat.outputs[0], al.inputs["Value"])
    tr = N.new("ShaderNodeBsdfTransparent")
    mix = N.new("ShaderNodeMixShader")
    Lk.new(al.outputs[0], mix.inputs[0])
    Lk.new(tr.outputs[0], mix.inputs[1])
    Lk.new(em.outputs[0], mix.inputs[2])
    Lk.new(mix.outputs[0], out.inputs["Surface"])
    return m, em


def fire_blob(name, mat, radius=1.0, seed=0, displace=0.45, tex_scale=1.1):
    ob = ico(name, radius, 4, mat)
    tex = bpy.data.textures.new(name + "_tx", "CLOUDS")
    tex.noise_scale = tex_scale * radius
    tex.noise_depth = 3
    d = ob.modifiers.new("disp", "DISPLACE")
    d.texture = tex
    d.strength = displace * radius
    d.mid_level = 0.5
    d.texture_coords = "LOCAL"
    ob.modifiers.new("smooth", "SMOOTH").iterations = 3
    ob.visible_shadow = False
    return ob


def moon_sky(scene, moon_dir, base=(0.0025, 0.0045, 0.010), cloud_col=(0.45, 0.55, 0.75), scale=0.9,
             cover=(0.45, 0.72), glow=6.0, drift=((0, 0, 0), (0.6, 0, 0), 1, 270)):
    """Smooth procedural night sky in the world shader: planar-projected cirrus lit by a moon glow."""
    world = bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    N, Lk = nt.nodes, nt.links
    out = N.new("ShaderNodeOutputWorld")
    tc = N.new("ShaderNodeTexCoord")
    sep = N.new("ShaderNodeSeparateXYZ")
    Lk.new(tc.outputs["Generated"], sep.inputs[0])
    zc = N.new("ShaderNodeMath"); zc.operation = "MAXIMUM"; zc.inputs[1].default_value = 0.12
    Lk.new(sep.outputs["Z"], zc.inputs[0])
    comb = N.new("ShaderNodeCombineXYZ")
    dx = N.new("ShaderNodeMath"); dx.operation = "DIVIDE"
    dy = N.new("ShaderNodeMath"); dy.operation = "DIVIDE"
    Lk.new(sep.outputs["X"], dx.inputs[0]); Lk.new(zc.outputs[0], dx.inputs[1])
    Lk.new(sep.outputs["Y"], dy.inputs[0]); Lk.new(zc.outputs[0], dy.inputs[1])
    Lk.new(dx.outputs[0], comb.inputs["X"]); Lk.new(dy.outputs[0], comb.inputs["Y"])
    mp = N.new("ShaderNodeMapping")
    Lk.new(comb.outputs[0], mp.inputs["Vector"])
    a, b, f0, f1 = drift
    mp.inputs["Location"].default_value = a
    mp.inputs["Location"].keyframe_insert("default_value", frame=f0)
    mp.inputs["Location"].default_value = b
    mp.inputs["Location"].keyframe_insert("default_value", frame=f1)
    nz = N.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = scale
    nz.inputs["Detail"].default_value = 9
    nz.inputs["Roughness"].default_value = 0.56
    nz.inputs["Distortion"].default_value = 0.25
    Lk.new(mp.outputs[0], nz.inputs["Vector"])
    cv = N.new("ShaderNodeMapRange"); cv.interpolation_type = "SMOOTHSTEP"
    cv.inputs["From Min"].default_value, cv.inputs["From Max"].default_value = cover
    Lk.new(nz.outputs["Fac"], cv.inputs["Value"])
    # horizon fade
    hz = N.new("ShaderNodeMapRange"); hz.interpolation_type = "SMOOTHSTEP"
    hz.inputs["From Min"].default_value, hz.inputs["From Max"].default_value = 0.10, 0.38
    Lk.new(sep.outputs["Z"], hz.inputs["Value"])
    cm = N.new("ShaderNodeMath"); cm.operation = "MULTIPLY"
    Lk.new(cv.outputs[0], cm.inputs[0]); Lk.new(hz.outputs[0], cm.inputs[1])
    # moon glow terms
    dot = N.new("ShaderNodeVectorMath"); dot.operation = "DOT_PRODUCT"
    dot.inputs[1].default_value = tuple(moon_dir)
    Lk.new(tc.outputs["Generated"], dot.inputs[0])
    dcl = N.new("ShaderNodeMath"); dcl.operation = "MAXIMUM"; dcl.inputs[1].default_value = 0.0
    Lk.new(dot.outputs["Value"], dcl.inputs[0])
    p1 = N.new("ShaderNodeMath"); p1.operation = "POWER"; p1.inputs[1].default_value = 40.0
    p2 = N.new("ShaderNodeMath"); p2.operation = "POWER"; p2.inputs[1].default_value = 4.0
    Lk.new(dcl.outputs[0], p1.inputs[0]); Lk.new(dcl.outputs[0], p2.inputs[0])
    g = N.new("ShaderNodeMath"); g.operation = "MULTIPLY_ADD"; g.inputs[1].default_value = glow
    Lk.new(p1.outputs[0], g.inputs[0])
    g2 = N.new("ShaderNodeMath"); g2.operation = "MULTIPLY_ADD"; g2.inputs[1].default_value = 0.35
    g2.inputs[2].default_value = 0.06
    Lk.new(p2.outputs[0], g2.inputs[0])
    Lk.new(g2.outputs[0], g.inputs[2])
    # cloud brightness = cover * glow ; haze = small glow everywhere near moon
    cl = N.new("ShaderNodeMath"); cl.operation = "MULTIPLY"
    Lk.new(cm.outputs[0], cl.inputs[0]); Lk.new(g.outputs[0], cl.inputs[1])
    haze = N.new("ShaderNodeMath"); haze.operation = "MULTIPLY"; haze.inputs[1].default_value = 0.08
    Lk.new(p1.outputs[0], haze.inputs[0])
    tot = N.new("ShaderNodeMath"); tot.operation = "ADD"
    Lk.new(cl.outputs[0], tot.inputs[0]); Lk.new(haze.outputs[0], tot.inputs[1])
    mix = N.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.blend_type = "ADD"; mix.clamp_result = False
    mix.inputs["Factor"].default_value = 1.0
    mix.inputs[6].default_value = (*base, 1)
    sc = N.new("ShaderNodeMix"); sc.data_type = "RGBA"; sc.blend_type = "MULTIPLY"
    sc.inputs["Factor"].default_value = 1.0
    sc.inputs[7].default_value = (*cloud_col, 1)
    Lk.new(tot.outputs[0], sc.inputs[6])
    Lk.new(sc.outputs[2], mix.inputs[7])
    # horizon haze band + distant moonlit cloud deck below the horizon
    az = N.new("ShaderNodeMath"); az.operation = "ABSOLUTE"
    Lk.new(sep.outputs["Z"], az.inputs[0])
    band = N.new("ShaderNodeMapRange"); band.interpolation_type = "SMOOTHSTEP"
    band.inputs["From Min"].default_value, band.inputs["From Max"].default_value = 0.0, 0.22
    band.inputs["To Min"].default_value, band.inputs["To Max"].default_value = 1.0, 0.0
    Lk.new(az.outputs[0], band.inputs["Value"])
    below = N.new("ShaderNodeMapRange"); below.interpolation_type = "SMOOTHSTEP"
    below.inputs["From Min"].default_value, below.inputs["From Max"].default_value = 0.02, -0.06
    Lk.new(sep.outputs["Z"], below.inputs["Value"])
    hb = N.new("ShaderNodeMath"); hb.operation = "MULTIPLY_ADD"; hb.inputs[1].default_value = 0.9
    Lk.new(below.outputs[0], hb.inputs[0]); Lk.new(band.outputs[0], hb.inputs[2])
    hg = N.new("ShaderNodeMath"); hg.operation = "MULTIPLY"
    Lk.new(hb.outputs[0], hg.inputs[0]); Lk.new(g2.outputs[0], hg.inputs[1])
    hcol = N.new("ShaderNodeMix"); hcol.data_type = "RGBA"; hcol.blend_type = "MULTIPLY"
    hcol.inputs["Factor"].default_value = 1.0
    hcol.inputs[7].default_value = (0.55, 0.68, 0.92, 1)
    Lk.new(hg.outputs[0], hcol.inputs[6])
    mix2 = N.new("ShaderNodeMix"); mix2.data_type = "RGBA"; mix2.blend_type = "ADD"; mix2.clamp_result = False
    mix2.inputs["Factor"].default_value = 1.0
    Lk.new(mix.outputs[2], mix2.inputs[6]); Lk.new(hcol.outputs[2], mix2.inputs[7])
    bg = N.new("ShaderNodeBackground")
    Lk.new(mix2.outputs[2], bg.inputs["Color"])
    Lk.new(bg.outputs[0], out.inputs["Surface"])
    return world
