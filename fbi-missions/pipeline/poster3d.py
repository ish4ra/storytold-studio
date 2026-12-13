"""Tiny Blender (bpy) toolkit for path-traced poster art — no AI image generation involved.

Every object is built from primitives in code; lighting/volumetrics/DOF come from Cycles.
"""
from __future__ import annotations

import math
import random

import bpy
from mathutils import Vector


def reset(w=1080, h=1920, samples=160):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 8
    sc.cycles.volume_bounces = 1
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_depth = "16"
    for vt, lk in (("AgX", "AgX - Punchy"), ("AgX", "Punchy"), ("Filmic", "High Contrast")):
        try:
            sc.view_settings.view_transform = vt
            sc.view_settings.look = lk
            break
        except TypeError:
            continue
    return sc


def world(color=(0.01, 0.015, 0.02), strength=1.0, fog=0.0, fog_color=(0.8, 0.85, 0.9), aniso=0.3):
    sc = bpy.context.scene
    w = bpy.data.worlds.new("W")
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes["Background"]
    bg.inputs["Color"].default_value = (*color, 1)
    bg.inputs["Strength"].default_value = strength
    if fog > 0:
        v = nt.nodes.new("ShaderNodeVolumePrincipled")
        v.inputs["Density"].default_value = fog
        v.inputs["Color"].default_value = (*fog_color, 1)
        v.inputs["Anisotropy"].default_value = aniso
        nt.links.new(v.outputs[0], nt.nodes["World Output"].inputs["Volume"])
    return w


def _bsdf(mat):
    mat.use_nodes = True
    return mat.node_tree.nodes["Principled BSDF"]


def mat(name, color=(0.5, 0.5, 0.5), rough=0.5, metal=0.0, emit=None, emit_strength=0.0, coat=0.0,
        transmission=0.0, alpha=1.0, ior=1.45):
    m = bpy.data.materials.new(name)
    b = _bsdf(m)
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["IOR"].default_value = ior
    if coat:
        b.inputs["Coat Weight"].default_value = coat
    if transmission:
        b.inputs["Transmission Weight"].default_value = transmission
    if emit is not None:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = emit_strength
    if alpha < 1:
        b.inputs["Alpha"].default_value = alpha
    return m


def mat_emit_image(name, path, strength=3.0, rough=0.08):
    """Glossy screen: image drives emission + base colour (with glass-like reflections)."""
    m = bpy.data.materials.new(name)
    b = _bsdf(m)
    nt = m.node_tree
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(path)
    tex.extension = "CLIP"
    nt.links.new(tex.outputs["Color"], b.inputs["Base Color"])
    nt.links.new(tex.outputs["Color"], b.inputs["Emission Color"])
    b.inputs["Emission Strength"].default_value = strength
    b.inputs["Roughness"].default_value = rough
    b.inputs["Coat Weight"].default_value = 1.0
    b.inputs["Coat Roughness"].default_value = 0.03
    return m


def mat_noise_rough(name, color, r0=0.05, r1=0.5, scale=8.0, metal=0.0, bump=0.15):
    """Wet / worn surface: roughness and bump driven by noise (puddle-like specular breakup)."""
    m = bpy.data.materials.new(name)
    b = _bsdf(m)
    nt = m.node_tree
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = scale
    n.inputs["Detail"].default_value = 8
    ramp = nt.nodes.new("ShaderNodeMapRange")
    ramp.inputs["To Min"].default_value = r0
    ramp.inputs["To Max"].default_value = r1
    ramp.inputs["From Min"].default_value = 0.4
    ramp.inputs["From Max"].default_value = 0.65
    nt.links.new(n.outputs["Fac"], ramp.inputs["Value"])
    nt.links.new(ramp.outputs["Result"], b.inputs["Roughness"])
    bm = nt.nodes.new("ShaderNodeBump")
    bm.inputs["Strength"].default_value = bump
    nt.links.new(n.outputs["Fac"], bm.inputs["Height"])
    nt.links.new(bm.outputs["Normal"], b.inputs["Normal"])
    return m


def mat_wood(name, c1=(0.25, 0.12, 0.05), c2=(0.08, 0.035, 0.015), scale=3.0, rough=0.45, stretch=8.0,
             axis="X"):
    m = bpy.data.materials.new(name)
    b = _bsdf(m)
    nt = m.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    sx = {"X": (1 / stretch, 1, 1), "Y": (1, 1 / stretch, 1), "Z": (1, 1, 1 / stretch)}[axis]
    mp.inputs["Scale"].default_value = sx
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    wv = nt.nodes.new("ShaderNodeTexWave")
    wv.inputs["Scale"].default_value = scale
    wv.inputs["Distortion"].default_value = 6
    wv.inputs["Detail"].default_value = 4
    nt.links.new(mp.outputs["Vector"], wv.inputs["Vector"])
    cr = nt.nodes.new("ShaderNodeValToRGB")
    cr.color_ramp.elements[0].color = (*c2, 1)
    cr.color_ramp.elements[1].color = (*c1, 1)
    nt.links.new(wv.outputs["Fac"], cr.inputs["Fac"])
    nt.links.new(cr.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rough
    bm = nt.nodes.new("ShaderNodeBump")
    bm.inputs["Strength"].default_value = 0.2
    nt.links.new(wv.outputs["Fac"], bm.inputs["Height"])
    nt.links.new(bm.outputs["Normal"], b.inputs["Normal"])
    return m


def _link(o):
    bpy.context.scene.collection.objects.link(o)
    return o


def box(name, size, loc, rot=(0, 0, 0), material=None, bevel=0.0, segs=3):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        mod = o.modifiers.new("bev", "BEVEL")
        mod.width = bevel
        mod.segments = segs
        mod.limit_method = "NONE"
    if material:
        o.data.materials.append(material)
    return o


def plane(name, size, loc, rot=(0, 0, 0), material=None):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = (size[0], size[1], 1)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if material:
        o.data.materials.append(material)
    return o


def cyl(name, r, depth, loc, rot=(0, 0, 0), material=None, verts=32, r2=None):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, location=loc, rotation=rot, vertices=verts)
    else:
        bpy.ops.mesh.primitive_cone_add(radius1=r, radius2=r2, depth=depth, location=loc, rotation=rot,
                                        vertices=verts)
    o = bpy.context.active_object
    o.name = name
    if material:
        o.data.materials.append(material)
    bpy.ops.object.shade_smooth()
    return o


def sphere(name, r, loc, material=None, seg=24, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=seg, ring_count=seg // 2)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    if material:
        o.data.materials.append(material)
    bpy.ops.object.shade_smooth()
    return o


def text(name, body, font_path, size, loc, rot=(0, 0, 0), material=None, extrude=0.0, align="CENTER",
         spacing=1.0):
    cu = bpy.data.curves.new(name, "FONT")
    cu.body = body
    cu.font = bpy.data.fonts.load(font_path)
    cu.size = size
    cu.extrude = extrude
    cu.align_x = align
    cu.align_y = "CENTER"
    cu.space_character = spacing
    o = _link(bpy.data.objects.new(name, cu))
    o.location = loc
    o.rotation_euler = rot
    if material:
        cu.materials.append(material)
    return o


def look_at(o, target):
    d = Vector(target) - o.location
    o.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def light(kind, energy, color, loc, target=None, size=0.1, spot_deg=45, blend=0.3, name=None, rot=None):
    ld = bpy.data.lights.new(name or kind, kind)
    ld.energy = energy
    ld.color = color
    if kind in ("AREA",):
        ld.size = size
    elif kind in ("POINT", "SPOT"):
        ld.shadow_soft_size = size
    if kind == "SPOT":
        ld.spot_size = math.radians(spot_deg)
        ld.spot_blend = blend
    o = _link(bpy.data.objects.new(name or kind, ld))
    o.location = loc
    if target is not None:
        look_at(o, target)
    elif rot is not None:
        o.rotation_euler = rot
    return o


def camera(loc, target, lens=50, fstop=None, focus=None, shift=(0, 0)):
    cd = bpy.data.cameras.new("cam")
    cd.lens = lens
    cd.sensor_fit = "VERTICAL"
    cd.sensor_height = 24
    cd.shift_x, cd.shift_y = shift
    o = _link(bpy.data.objects.new("cam", cd))
    o.location = loc
    look_at(o, target)
    bpy.context.scene.camera = o
    if fstop:
        cd.dof.use_dof = True
        cd.dof.aperture_fstop = fstop
        cd.dof.focus_distance = focus if focus else (Vector(target) - Vector(loc)).length
    return o


def bokeh_field(n, center, spread, colors, rmin, rmax, strength=(6, 20), seed=1):
    rnd = random.Random(seed)
    mats = [mat(f"bk{i}", c, emit=c, emit_strength=1) for i, c in enumerate(colors)]
    for i in range(n):
        m = mats[i % len(mats)].copy()
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Emission Strength"].default_value = rnd.uniform(*strength)
        loc = [center[k] + rnd.uniform(-spread[k], spread[k]) for k in range(3)]
        sphere(f"bk_{i}", rnd.uniform(rmin, rmax), loc, m, seg=12)


def render(path):
    sc = bpy.context.scene
    sc.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    return path
