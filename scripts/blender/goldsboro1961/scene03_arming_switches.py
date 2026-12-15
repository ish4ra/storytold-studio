"""Clip 3 — 03-arming-switches.mp4 (300 f / 10 s @ 30 fps, 1080x1920, EEVEE).

Tactical Cold-War macro cutaway inside a nuclear arming-circuit housing. Four vintage military safety switches
(modelled after the MC-772 arm/safe switch: olive housing, rotary SAFE/ARM drum window, toggle lever, jewel
lamp). Switches 1-3 snap from green SAFE to pulsing red ARMED with spark bursts; the camera pushes in on the
tiny 4th low-voltage switch, which vibrates — and holds on SAFE.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402

import stlib as L  # noqa: E402

FRAMES = 300
ARM_F = [44, 100, 156]          # frames when switches 1..3 arm
rng = random.Random(39)

sc = L.reset_scene()
L.setup_render(sc, FRAMES, samples=24, vol_tile=4, vol_samples=48)
sc.eevee.volumetric_end = 3.0
sc.eevee.volumetric_start = 0.01
L.set_world(sc, color=(0.0006, 0.0005, 0.0006), strength=1.0)
L.setup_compositor(sc, glare_threshold=1.0, glare_strength=0.45, glare_size=6, vignette=0.7, streaks=True)

U = 0.01  # 1 cm

# ----------------------------------------------------------------------------- materials
olive = L.mat_principled("OliveHousing", color=(0.032, 0.042, 0.018), metallic=0.25, roughness=0.5,
                         noise_bump=0.12, noise_scale=180.0, rough_var=0.15)
steel = L.mat_principled("DarkSteel", color=(0.06, 0.062, 0.066), metallic=1.0, roughness=0.34,
                         noise_bump=0.08, noise_scale=90.0, rough_var=0.12)
chrome = L.mat_principled("Chrome", color=(0.78, 0.79, 0.8), metallic=1.0, roughness=0.24, aniso=0.3)
blackmat = L.mat_principled("Bakelite", color=(0.012, 0.011, 0.01), roughness=0.32, coat=0.6)
copper = L.mat_principled("Copper", color=(0.95, 0.45, 0.24), metallic=1.0, roughness=0.26, rough_var=0.1,
                          noise_scale=300.0)
brass = L.mat_principled("Brass", color=(0.78, 0.58, 0.25), metallic=1.0, roughness=0.3)
ins_cols = [(0.20, 0.02, 0.015), (0.02, 0.02, 0.02), (0.45, 0.42, 0.33), (0.35, 0.24, 0.03), (0.04, 0.07, 0.03)]
insul = [L.mat_principled(f"Insul{i}", color=c, roughness=0.55, noise_bump=0.25, noise_scale=400.0)
         for i, c in enumerate(ins_cols)]
guard_red = L.mat_principled("GuardRed", color=(0.35, 0.02, 0.015), metallic=0.3, roughness=0.38, coat=0.4)
edge_glow = L.mat_emission("CutEdge", (1.0, 0.36, 0.08), 0.7)[0]


def lamp_material(name):
    """Jewel lamp lens: emission colour blends green->red by a keyable 'arm' factor; strength keyable."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    o = nt.nodes.new("ShaderNodeOutputMaterial")
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs[6].default_value = (0.08, 1.0, 0.25, 1)
    mix.inputs[7].default_value = (1.0, 0.03, 0.02, 1)
    mix.inputs["Factor"].default_value = 0.0
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Strength"].default_value = 14.0
    nt.links.new(mix.outputs[2], em.inputs["Color"])
    gl = nt.nodes.new("ShaderNodeBsdfGlossy")
    gl.inputs["Roughness"].default_value = 0.05
    add = nt.nodes.new("ShaderNodeAddShader")
    nt.links.new(em.outputs[0], add.inputs[0])
    nt.links.new(gl.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], o.inputs["Surface"])
    return m, mix.inputs["Factor"], em.inputs["Strength"]


def drum_material(name):
    """Rotary indicator drum: green (SAFE) and red (ARM) segments split by white index stripes."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs[0])
    ny = nt.nodes.new("ShaderNodeMath")
    ny.operation = "MULTIPLY"
    ny.inputs[1].default_value = -1.0
    nt.links.new(sep.outputs["Y"], ny.inputs[0])
    at = nt.nodes.new("ShaderNodeMath")
    at.operation = "ARCTAN2"
    nt.links.new(sep.outputs["Z"], at.inputs[0])
    nt.links.new(ny.outputs[0], at.inputs[1])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    cr = ramp.color_ramp
    red, white, green = (0.5, 0.012, 0.01, 1), (0.8, 0.8, 0.75, 1), (0.025, 0.4, 0.07, 1)
    cr.elements[0].position, cr.elements[0].color = 0.0, red
    cr.elements[1].position, cr.elements[1].color = 0.27, white
    for pos, col in ((0.30, green), (0.70, white), (0.73, red)):
        e = cr.elements.new(pos)
        e.color = col
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = -math.pi, math.pi
    nt.links.new(at.outputs[0], mr.inputs["Value"])
    nt.links.new(mr.outputs[0], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], p.inputs["Base Color"])
    nt.links.new(ramp.outputs["Color"], p.inputs["Emission Color"])
    p.inputs["Emission Strength"].default_value = 0.22
    p.inputs["Roughness"].default_value = 0.45
    return m


# ----------------------------------------------------------------------------- part builders
def rbox(name, sx, sy, sz, mat, bev=0.12):
    verts = [(x * sx / 2, y * sy / 2, z * sz / 2) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    ob = L.mesh_obj(name, verts, faces, smooth=False)
    L.assign(ob, mat)
    L.add_mod(ob, "BEVEL", width=min(sx, sy, sz) * bev, segments=3, limit_method="ANGLE")
    L.add_mod(ob, "WEIGHTED_NORMAL")
    return ob


def cyl(name, r, h, mat, seg=32, axis="Z", bev=0.0):
    prof = [(-h / 2, 0.0), (-h / 2, r), (h / 2, r), (h / 2, 0.0)]
    ob = L.lathe(name, prof, segments=seg, axis="X", smooth=True)
    if axis == "Z":
        ob.rotation_euler = (0, math.radians(-90), 0)
        L.apply_transform(ob)
    elif axis == "Y":
        ob.rotation_euler = (0, 0, math.radians(90))
        L.apply_transform(ob)
    L.assign(ob, mat)
    if bev:
        L.add_mod(ob, "BEVEL", width=bev, segments=2, limit_method="ANGLE")
    return ob


def hexnut(name, r, h, mat):
    ob = L.lathe(name, [(-h / 2, 0.0), (-h / 2, r), (h / 2, r), (h / 2, 0.0)], segments=6, axis="X", smooth=False)
    ob.rotation_euler = (0, math.radians(-90), 0)
    L.apply_transform(ob)
    L.assign(ob, mat)
    L.add_mod(ob, "BEVEL", width=r * 0.08, segments=1, limit_method="ANGLE")
    return ob


def screw(name, loc, r, mat, axis="Y"):
    """Pan-head screw with a slot, facing -Y (toward camera) by default."""
    head = L.lathe(name, [(0.0, 0.0), (0.0, r), (r * 0.35, r * 0.92), (r * 0.55, r * 0.6), (r * 0.6, 0.0)],
                   segments=20, axis="X")
    head.rotation_euler = (0, 0, math.radians(-90))  # +X -> -Y
    L.apply_transform(head)
    L.assign(head, mat)
    slot = rbox(name + "_slot", r * 1.7, r * 0.5, r * 0.28, blackmat, bev=0.0)
    slot.location = (0, -r * 0.55, 0)
    slot.rotation_euler = (0, rng.uniform(0, 3.14), 0)
    o = L.join([head, slot], name)
    o.location = loc
    return o


def switch_module(idx, x, scale=1.0):
    """One MC-772-style switch module. Returns dict with lever pivot, drum, lamp material sockets, root."""
    s = scale
    root = L.empty(f"SW{idx}", (x, 0, 0))
    parts = []
    # flange plate with 4 screws
    fl = rbox(f"SW{idx}_flange", 7.4 * U * s, 1.0 * U * s, 7.4 * U * s, olive, bev=0.1)
    fl.location = (0, 0.4 * U * s, 0)
    parts.append(fl)
    for sx_ in (-1, 1):
        for sz_ in (-1, 1):
            parts.append(screw(f"SW{idx}_scr", (sx_ * 3.05 * U * s, -0.15 * U * s, sz_ * 3.05 * U * s),
                               0.38 * U * s, steel))
    # main body + side bosses
    body = rbox(f"SW{idx}_body", 5.2 * U * s, 5.0 * U * s, 5.6 * U * s, olive, bev=0.1)
    body.location = (0, -2.4 * U * s, 0.3 * U * s)
    parts.append(body)
    for sx_ in (-1, 1):
        bo = cyl(f"SW{idx}_boss", 1.3 * U * s, 1.2 * U * s, olive, seg=36, axis="X", bev=0.08 * U * s)
        bo.location = (sx_ * 2.9 * U * s, -2.4 * U * s, 0.2 * U * s)
        parts.append(bo)
    # indicator window shroud (hollow frame protruding from the front face) + small data plate with rivets
    for nm, dx, dz, w, h in (("top", 0, 0.88, 3.4, 0.25), ("bot", 0, -0.88, 3.4, 0.25),
                             ("lft", -1.58, 0, 0.25, 2.0), ("rgt", 1.58, 0, 0.25, 2.0)):
        bar = rbox(f"SW{idx}_shroud_{nm}", w * U * s, 1.5 * U * s, h * U * s, steel, bev=0.18)
        bar.location = (dx * U * s, -5.6 * U * s, (1.2 + dz) * U * s)
        parts.append(bar)
    plate = rbox(f"SW{idx}_plate", 3.6 * U * s, 0.12 * U * s, 1.3 * U * s, brass, bev=0.15)
    plate.location = (0, -4.95 * U * s, -1.15 * U * s)
    parts.append(plate)
    for sx_ in (-1, 1):
        rv = L.ico(f"SW{idx}_prv", 0.13 * U * s, 2, steel)
        rv.location = (sx_ * 1.55 * U * s, -5.03 * U * s, -1.15 * U * s)
        parts.append(rv)
    # mounting cap on top, threaded bushing, hex nut
    cap = cyl(f"SW{idx}_cap", 1.9 * U * s, 0.7 * U * s, olive, seg=40, bev=0.1 * U * s)
    cap.location = (0, -2.4 * U * s, 3.45 * U * s)
    parts.append(cap)
    bush = cyl(f"SW{idx}_bush", 0.62 * U * s, 1.1 * U * s, chrome, seg=24)
    bush.location = (0, -2.4 * U * s, 4.3 * U * s)
    parts.append(bush)
    nut = hexnut(f"SW{idx}_nut", 1.05 * U * s, 0.42 * U * s, chrome)
    nut.location = (0, -2.4 * U * s, 4.0 * U * s)
    parts.append(nut)
    # cutaway window into the body (exposed copper contacts & coil wire inside)
    for k in range(6):
        coil = L.lathe(f"SW{idx}_coil", [(-0.12 * U * s, 0.0), (-0.12 * U * s, 0.55 * U * s),
                                         (0.12 * U * s, 0.55 * U * s), (0.12 * U * s, 0.0)], segments=18, axis="X")
        coil.location = ((-1.2 + 0.45 * k) * U * s, -4.6 * U * s, -2.2 * U * s)
        L.assign(coil, copper)
        parts.append(coil)
    body_o = L.join(parts, f"SW{idx}_Housing")
    L.parent(body_o, root, keep=False)
    body_o.location = (0, 0, 0)

    # rotary drum behind the window (rotates SAFE->ARM)
    drum = cyl(f"SW{idx}_drum", 0.62 * U * s, 2.8 * U * s, drum_material(f"Drum{idx}"), seg=48, axis="X")
    L.parent(drum, root, keep=False)
    drum.location = (0, -5.55 * U * s, 1.2 * U * s)
    # window glass
    glass = L.mat_principled(f"Win{idx}", color=(0.8, 0.85, 0.9), roughness=0.05, alpha=0.08, coat=0.0)
    glass.surface_render_method = "BLENDED"
    win = rbox(f"SW{idx}_win", 3.0 * U * s, 0.1 * U * s, 1.6 * U * s, glass, bev=0.1)
    L.parent(win, root, keep=False)
    win.location = (0, -6.3 * U * s, 1.2 * U * s)

    # toggle lever (pivot at bushing top)
    piv = L.empty(f"SW{idx}_pivot")
    L.parent(piv, root, keep=False)
    piv.location = (0, -2.4 * U * s, 4.85 * U * s)
    lev = L.lathe(f"SW{idx}_lever", [(0.0, 0.0), (0.0, 0.36 * U * s), (3.2 * U * s, 0.22 * U * s),
                                       (3.25 * U * s, 0.0)], segments=20, axis="X")
    lev.rotation_euler = (0, math.radians(-90), 0)
    L.apply_transform(lev)
    tip = L.ico(f"SW{idx}_tip", 0.42 * U * s, 3)
    tip.location = (0, 0, 3.3 * U * s)
    L.apply_transform(tip)
    lever = L.join([lev, tip], f"SW{idx}_Lever")
    L.assign(lever, chrome)
    L.parent(lever, piv, keep=False)

    # jewel lamp above/right of module
    lmat, arm_fac, lstr = lamp_material(f"Lamp{idx}")
    lamp_root = L.empty(f"SW{idx}_lamp")
    L.parent(lamp_root, root, keep=False)
    lamp_root.location = (0, -0.2 * U * s, -4.6 * U * s)
    bezr = L.lathe(f"SW{idx}_lampbez", [(0.0, 0.0), (0.0, 1.15 * U * s), (0.35 * U * s, 1.15 * U * s),
                                         (0.45 * U * s, 0.95 * U * s), (0.45 * U * s, 0.0)], segments=36, axis="X")
    bezr.rotation_euler = (0, 0, math.radians(-90))
    L.apply_transform(bezr)
    L.assign(bezr, chrome)
    L.parent(bezr, lamp_root, keep=False)
    jewel = L.lathe(f"SW{idx}_jewel", [(0.0, 0.0), (0.0, 0.85 * U * s), (0.35 * U * s, 0.78 * U * s),
                                        (0.62 * U * s, 0.5 * U * s), (0.78 * U * s, 0.0)], segments=12,
                    axis="X", smooth=False)  # faceted jewel
    jewel.rotation_euler = (0, 0, math.radians(-90))
    jewel.location = (0, -0.4 * U * s, 0)
    L.apply_transform(jewel)
    L.assign(jewel, lmat)
    L.parent(jewel, lamp_root, keep=False)
    glow = L.light(f"SW{idx}_glow", "POINT", (0, 0, 0), 0.0, (0.1, 1.0, 0.3), size=0.6 * U * s, vol=1.5,
                   shadow=False)
    L.parent(glow, lamp_root, keep=False)
    glow.location = (0, -1.6 * U * s, 0)
    return {"root": root, "pivot": piv, "drum": drum, "arm": arm_fac, "str": lstr, "glow": glow,
            "lamp": lamp_root, "s": s}


# ----------------------------------------------------------------------------- enclosure (cutaway)
SPACING = 9.5 * U
X0 = -1.5 * SPACING
back = rbox("BackPlate", 48 * U, 1.2 * U, 22 * U, steel, bev=0.02)
back.location = (0.9 * U, 1.6 * U, 0.5 * U)
# perforated rib pattern on back plate
for i in range(13):
    rib = rbox(f"Rib{i}", 0.6 * U, 0.5 * U, 20 * U, steel, bev=0.2)
    rib.location = ((-22 + 3.6 * i) * U, 0.85 * U, 0.5 * U)
# rivets along the back-plate edges
for i in range(24):
    for z in (-10.2, 11.2):
        rv = L.ico("Rivet", 0.32 * U, 2, steel)
        rv.scale = (1, 0.55, 1)
        rv.location = ((-22.5 + 1.95 * i) * U, 0.95 * U, z * U)
# side walls + floor + roof cut away at the front with glowing section edges
for nm, loc, dims in (("Floor", (0.9, -6, -11.0), (48, 15, 0.8)), ("Roof", (0.9, -6, 12.0), (48, 15, 0.8)),
                      ("WallL", (-23.5, -6, 0.5), (0.8, 15, 23)), ("WallR", (25.3, -6, 0.5), (0.8, 15, 23))):
    w = rbox(nm, dims[0] * U, dims[1] * U, dims[2] * U, steel, bev=0.05)
    w.location = Vector(loc) * U
    if nm.startswith("Wall"):
        e = rbox(nm + "_cut", (dims[0] + 0.05) * U, 0.12 * U, (dims[2] + 0.05) * U, edge_glow, bev=0.0)
        e.location = (Vector(loc) + Vector((0, -dims[1] / 2 - 0.02, 0))) * U
# terminal strip along the floor
ts = rbox("TermStrip", 40 * U, 2.4 * U, 1.4 * U, blackmat, bev=0.08)
ts.location = (0.9 * U, -2.0 * U, -9.6 * U)
terms = []
for i in range(16):
    x = (-18.5 + 2.5 * i) * U
    t = screw(f"Term{i}", (x, -3.25 * U, -9.6 * U), 0.42 * U, brass)
    terms.append(Vector((x, -3.1 * U, -9.2 * U)))

# ----------------------------------------------------------------------------- switches
switches = []
for i in range(4):
    s = 1.0 if i < 3 else 0.62          # the 4th: a tiny low-voltage switch
    sw = switch_module(i, X0 + i * SPACING + (0.9 * U if i == 3 else 0), s)
    switches.append(sw)
    if i == 3:
        sw["root"].location.z = -1.6 * U


# ----------------------------------------------------------------------------- wiring (bezier tubes)
def wire(name, pts, mat, r=0.14 * U, copper_tip=True):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = r
    cu.bevel_resolution = 3
    cu.resolution_u = 18
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts):
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = "AUTO"
    ob = bpy.data.objects.new(name, cu)
    L.link(ob)
    ob.data.materials.append(mat)
    if copper_tip:
        end = Vector(pts[-1])
        tipo = cyl(name + "_cu", r * 0.55, 0.9 * U, copper, seg=10)
        tipo.location = end + Vector((0, 0, 0.35 * U))
    return ob


for i, sw in enumerate(switches):
    base = Vector((X0 + i * SPACING, -2.4 * U, -2.6 * U * sw["s"]))
    for k in range(4 if i < 3 else 3):
        t_end = terms[min(15, i * 4 + k)]
        mid = base.lerp(t_end, 0.5) + Vector((rng.uniform(-1.5, 1.5) * U, -rng.uniform(1.5, 3.5) * U,
                                             rng.uniform(-1.0, 1.0) * U))
        start = base + Vector(((k - 1.5) * 0.8 * U, -0.6 * U, 0))
        wire(f"W{i}_{k}", [start, mid, t_end + Vector((0, 0, 0.6 * U))], insul[(i + k) % len(insul)])
# overhead harness bundle across the top (laced)
for k in range(7):
    off = Vector((0, rng.uniform(-0.5, 0.5) * U, rng.uniform(-0.5, 0.5) * U))
    wire(f"Harness{k}", [Vector((-24 * U, -1.0 * U, 9.2 * U)) + off, Vector((-6 * U, -2.4 * U, 8.4 * U)) + off,
                         Vector((10 * U, -1.6 * U, 9.0 * U)) + off, Vector((26 * U, -0.8 * U, 8.6 * U)) + off],
         insul[k % len(insul)], r=0.2 * U, copper_tip=False)
for i in range(9):
    lace = L.lathe("Lace", [(-0.15 * U, 0.0), (-0.15 * U, 1.0 * U), (0.15 * U, 1.0 * U), (0.15 * U, 0.0)],
                   segments=16, axis="X")
    L.assign(lace, brass)
    lace.location = ((-20 + 5 * i) * U, -1.6 * U, 8.8 * U)
    lace.rotation_euler = (0, 0, 0.1)

# ----------------------------------------------------------------------------- arming animation
spark_mat = L.mat_emission("Spark", (1.0, 0.74, 0.35), 22)[0]
spark_inst = L.ico("SparkInst", 0.045 * U, 1, spark_mat)
spark_inst.scale = (1, 1, 3.5)
spark_inst.location = (0, 0, -5)


def key_socket(sock, f, v):
    sock.default_value = v
    sock.keyframe_insert("default_value", frame=f)


for i, sw in enumerate(switches):
    piv, drum, s = sw["pivot"], sw["drum"], sw["s"]
    # lever: SAFE leans back (-X tilt), ARMED snaps forward
    safe_rot, arm_rot = (0, math.radians(-28), 0), (0, math.radians(28), 0)
    L.key_rot(piv, 1, safe_rot)
    L.key_rot(drum, 1, (0, 0, 0))
    key_socket(sw["arm"], 1, 0.0)
    sw["glow"].data.color = (0.1, 1.0, 0.3)
    sw["glow"].data.energy = 0.012 * s
    sw["glow"].data.keyframe_insert("energy", frame=1)
    sw["glow"].data.keyframe_insert("color", frame=1)
    if i < 3:
        f = ARM_F[i]
        L.key_rot(piv, f - 1, safe_rot)
        L.key_rot(piv, f + 2, (0, math.radians(34), 0))   # overshoot
        L.key_rot(piv, f + 5, arm_rot)
        L.key_rot(drum, f - 1, (0, 0, 0))
        L.key_rot(drum, f + 4, (math.radians(190), 0, 0))
        L.key_rot(drum, f + 8, (math.radians(180), 0, 0))
        key_socket(sw["arm"], f, 0.0)
        key_socket(sw["arm"], f + 2, 1.0)
        # red lamp pulses
        for ff in range(f + 2, FRAMES + 1, 4):
            key_socket(sw["str"], ff, 16.0 + 9.0 * math.sin((ff - f) * 0.33))
        key_socket(sw["str"], f + 1, 40.0)
        g = sw["glow"].data
        g.keyframe_insert("energy", frame=f)
        g.energy = 0.12
        g.keyframe_insert("energy", frame=f + 1)
        g.color = (0.1, 1.0, 0.3)
        g.keyframe_insert("color", frame=f + 1)
        g.color = (1.0, 0.05, 0.03)
        g.keyframe_insert("color", frame=f + 2)
        for ff in range(f + 4, FRAMES + 1, 4):
            g.energy = 0.03 + 0.015 * math.sin((ff - f) * 0.33)
            g.keyframe_insert("energy", frame=ff)
        # spark burst at the lever base
        em = L.ico(f"SparkEm{i}", 0.25 * U, 1)
        L.parent(em, sw["root"], keep=False)
        em.location = (0, -2.4 * U, 4.6 * U)
        ps = em.modifiers.new("sparks", "PARTICLE_SYSTEM").particle_system.settings
        ps.count = 70
        ps.frame_start, ps.frame_end = f, f + 2
        ps.lifetime, ps.lifetime_random = 9, 0.7
        ps.emit_from = "VOLUME"
        ps.normal_factor = 0.10
        ps.factor_random = 0.14
        ps.effector_weights.gravity = 0.12
        ps.render_type = "OBJECT"
        ps.instance_object = spark_inst
        ps.particle_size = 1.0
        ps.size_random = 0.7
        ps.use_rotations = True
        ps.rotation_mode = "VEL"
        em.show_instancer_for_render = False
        # arc flash light
        fl = L.light(f"Arc{i}", "POINT", (0, 0, 0), 0.0, (0.75, 0.85, 1.0), size=0.2 * U, shadow=False, vol=2.0)
        L.parent(fl, sw["root"], keep=False)
        fl.location = (0, -3.0 * U, 4.8 * U)
        for ff, e in ((f - 1, 0.0), (f, 0.5), (f + 1, 0.15), (f + 2, 0.35), (f + 4, 0.0)):
            fl.data.energy = e
            fl.data.keyframe_insert("energy", frame=ff)
    for fc in L._fcurves(drum) + L._fcurves(piv):
        for k in fc.keyframe_points:
            k.interpolation = "BEZIER"

# switch 4: holds SAFE, vibrating harder as the others arm; its green lamp flickers but stays green
sw4 = switches[3]
L.add_shake(sw4["root"], strength=0.035 * U, scale=1.2, prop="location", seed=4)
L.add_shake(sw4["pivot"], strength=math.radians(1.6), scale=1.0, prop="rotation_euler", seed=5)
for fc in L._fcurves(sw4["root"]) + L._fcurves(sw4["pivot"]):
    for m in fc.modifiers:
        m.use_restricted_range = True
        m.frame_start, m.frame_end = 150, FRAMES + 20
        m.blend_in = 40
for ff in range(1, FRAMES + 1, 3):
    flick = 1.0 if ff < 170 else (0.75 + 0.25 * math.sin(ff * 1.7) * math.sin(ff * 0.53))
    key_socket(sw4["str"], ff, 13.0 * flick)

# ----------------------------------------------------------------------------- lighting + haze
red_wash = L.light("RedWash", "SPOT", (-0.18, -0.20, 0.22), 0.0, (1.0, 0.08, 0.03), spot=math.radians(55),
                   blend=0.8, size=0.03, vol=1.4)
L.look_at(red_wash, (0.0, 0.0, 0.0))
for f, e in ((1, 3.0), (ARM_F[0], 3.0), (ARM_F[0] + 4, 22.0), (ARM_F[1] + 4, 40.0), (ARM_F[2] + 4, 60.0),
             (FRAMES, 64.0)):
    red_wash.data.energy = e
    red_wash.data.keyframe_insert("energy", frame=f)
for fc in L._fcurves(red_wash.data):
    m = fc.modifiers.new("NOISE")
    m.strength = 6.0
    m.scale = 3
amber = L.light("AmberKey", "SPOT", (0.25, -0.16, 0.18), 30.0, (1.0, 0.55, 0.18), spot=math.radians(40),
                blend=0.6, size=0.02, vol=1.0)
L.look_at(amber, (0.1, 0.0, 0.0))
cool = L.light("CoolTop", "AREA", (0.0, -0.06, 0.30), 22.0, (0.55, 0.68, 1.0), size=0.25, vol=0.3)
L.look_at(cool, (0.0, 0.0, 0.0))
rimL = L.light("Rim", "SPOT", (-0.05, -0.30, 0.20), 14.0, (0.6, 0.75, 1.0), spot=math.radians(60), blend=0.5,
               size=0.02, vol=0.2)
L.look_at(rimL, (0.0, -0.03, 0.0))

# crimson rim on the last switch, as if from the armed lamps behind it
sw4_rim = L.light("SW4Rim", "SPOT", (0.12, 0.03, 0.03), 0.0, (1.0, 0.06, 0.03), spot=math.radians(70), blend=0.7,
                  size=0.01, vol=0.25, shadow=False)
L.look_at(sw4_rim, (0.152, -0.03, 0.0))
for f, e in ((1, 0.0), (ARM_F[2], 0.0), (ARM_F[2] + 6, 0.2), (FRAMES, 0.32)):
    sw4_rim.data.energy = e
    sw4_rim.data.keyframe_insert("energy", frame=f)

haze_mat, _, _ = L.mat_cloud("Haze", density=float(os.environ.get("ST_HAZE", 4.0)), color=(0.85, 0.8, 0.78), scale=60.0, detail=4,
                             contrast=(0.3, 0.8), anisotropy=0.45, coord="world", falloff=None,
                             distortion=0.6, offset_anim=((0, 0, 0), (0.03, 0.0, 0.015), 1, FRAMES))
L.volume_box("Haze", (0.01, -0.05, 0.005), (0.25, 0.06, 0.12), haze_mat)

# ----------------------------------------------------------------------------- camera
focus = L.empty("Focus")
cam = L.camera("Cam", (0, 0, 0), lens=50, fstop=5.6, focus_obj=focus)
cam.data.sensor_fit = "VERTICAL"
cam.data.sensor_height = 36
aim = L.empty("Aim")
L.track_to(cam, aim)
sw_pos = [Vector((X0 + i * SPACING, -2.4 * U, 0.8 * U)) for i in range(4)]
sw_pos[3] = Vector((X0 + 3 * SPACING + 0.9 * U, -2.4 * U, -0.6 * U))
# wide 3/4 view down the row (switch 1 nearest, left), then a slow push into the tiny 4th switch
cam_path = [(1, Vector((-0.30, -0.36, 0.10))), (60, Vector((-0.27, -0.33, 0.09))),
            (150, Vector((-0.12, -0.27, 0.06))), (230, Vector((0.06, -0.17, 0.03))),
            (300, Vector((0.072, -0.150, 0.052)))]
aim_path = [(1, Vector((-0.02, 0.0, -0.005))), (60, Vector((-0.01, 0.0, -0.005))), (150, sw_pos[2].lerp(sw_pos[3], 0.4)),
            (230, sw_pos[3] + Vector((0, 0, 0.008))), (300, sw_pos[3] + Vector((0, 0, 0.013)))]
for f, p in cam_path:
    L.key_loc(cam, f, p)
for f, p in aim_path:
    L.key_loc(aim, f, p)
foc = [(1, sw_pos[0]), (ARM_F[0] + 6, sw_pos[0]), (ARM_F[1] - 4, sw_pos[1]), (ARM_F[2] - 4, sw_pos[2]),
       (200, sw_pos[3]), (300, sw_pos[3])]
for f, p in foc:
    L.key_loc(focus, f, p)
for f, lens, fs in ((1, 40, 8.0), (150, 48, 9.0), (300, 60, 13.0)):
    cam.data.lens = lens
    cam.data.keyframe_insert("lens", frame=f)
    cam.data.dof.aperture_fstop = fs
    cam.data.dof.keyframe_insert("aperture_fstop", frame=f)
L.interp_all(cam)
L.interp_all(aim)
L.add_shake(cam, strength=0.0006, scale=10, prop="location", seed=11)

L.cli_and_render(sc, "03-arming-switches.mp4")
