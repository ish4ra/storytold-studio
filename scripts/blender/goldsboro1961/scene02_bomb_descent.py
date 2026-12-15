"""Clip 2 — 02-bomb-descent.mp4 (270 f / 9 s @ 30 fps, 1080x1920, EEVEE).

Low-angle night shot from a frozen Carolina farm field, looking up through cold mist and moonbeams:
a big ring-slot parachute snaps open and slows a Mark 39 that sways silently down toward pine silhouettes.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
from mathutils import Euler, Vector  # noqa: E402

import assets as A  # noqa: E402
import stlib as L  # noqa: E402

FRAMES = 270
F_OPEN = 36
FPS = 30
rng = random.Random(1961)

sc = L.reset_scene()
L.setup_render(sc, FRAMES, samples=24, vol_tile=4, vol_samples=64)
sc.eevee.volumetric_end = 700
L.setup_compositor(sc, glare_threshold=1.0, glare_strength=0.5, glare_size=8, vignette=0.62)

moon_dir = Vector((-0.10, 0.80, 0.59)).normalized()
L.moon_sky(sc, moon_dir, cloud_col=(0.42, 0.52, 0.72), scale=0.8, cover=(0.48, 0.74), glow=7.0,
           drift=((0, 0, 0), (0.25, 0.05, 0), 1, FRAMES))
# thin atmosphere for moonbeams: a finite box (a world volume would absorb the sky entirely in EEVEE Next)
atm = bpy.data.materials.new("Atmos")
atm.use_nodes = True
atm.node_tree.nodes.clear()
_o = atm.node_tree.nodes.new("ShaderNodeOutputMaterial")
_v = atm.node_tree.nodes.new("ShaderNodeVolumePrincipled")
_v.inputs["Density"].default_value = 0.0005
_v.inputs["Color"].default_value = (0.62, 0.72, 0.95, 1)
_v.inputs["Anisotropy"].default_value = 0.7
atm.node_tree.links.new(_v.outputs[0], _o.inputs["Volume"])

# ----------------------------------------------------------------------------- moon
moon_mat = L.mat_emission("MoonDisc", (0.82, 0.9, 1.0), 40)[0]
moon_disc = L.ico("MoonDisc", 14, 3, moon_mat)
moon_disc.location = moon_dir * 1500
moon_disc.visible_shadow = False
moon = L.light("Moon", "SUN", (0, 0, 0), 1.7, (0.56, 0.70, 1.0), size=math.radians(0.6), vol=2.2)
moon.rotation_euler = (-moon_dir).to_track_quat("-Z", "Y").to_euler()
fill = L.light("SkyFill", "SUN", (0, 0, 0), 0.18, (0.45, 0.55, 0.85), size=math.radians(20), shadow=False, vol=0.0)
fill.rotation_euler = (0, 0, 0)

# ----------------------------------------------------------------------------- ground: frozen furrowed field
soil = bpy.data.materials.new("FrozenField")
soil.use_nodes = True
nt = soil.node_tree
p = nt.nodes["Principled BSDF"]
geo = nt.nodes.new("ShaderNodeNewGeometry")
wave = nt.nodes.new("ShaderNodeTexWave")
wave.wave_type = "BANDS"
wave.bands_direction = "Y"
wave.inputs["Scale"].default_value = 0.9
wave.inputs["Distortion"].default_value = 1.5
wave.inputs["Detail"].default_value = 4
mp = nt.nodes.new("ShaderNodeMapping")
mp.inputs["Scale"].default_value = (0.08, 0.08, 0.08)
mp.inputs["Rotation"].default_value = (0, 0, math.radians(28))
nt.links.new(geo.outputs["Position"], mp.inputs["Vector"])
nt.links.new(mp.outputs[0], wave.inputs["Vector"])
nz = nt.nodes.new("ShaderNodeTexNoise")
nz.inputs["Scale"].default_value = 0.6
nz.inputs["Detail"].default_value = 10
nt.links.new(geo.outputs["Position"], nz.inputs["Vector"])
frost = nt.nodes.new("ShaderNodeMapRange")
frost.inputs["From Min"].default_value, frost.inputs["From Max"].default_value = 0.45, 0.7
nt.links.new(nz.outputs["Fac"], frost.inputs["Value"])
mixc = nt.nodes.new("ShaderNodeMix")
mixc.data_type = "RGBA"
mixc.inputs[6].default_value = (0.018, 0.015, 0.012, 1)
mixc.inputs[7].default_value = (0.22, 0.25, 0.30, 1)
mul = nt.nodes.new("ShaderNodeMath")
mul.operation = "MULTIPLY"
nt.links.new(frost.outputs[0], mul.inputs[0])
nt.links.new(wave.outputs["Fac"], mul.inputs[1])
nt.links.new(mul.outputs[0], mixc.inputs["Factor"])
nt.links.new(mixc.outputs[2], p.inputs["Base Color"])
p.inputs["Roughness"].default_value = 0.85
bump = nt.nodes.new("ShaderNodeBump")
bump.inputs["Strength"].default_value = 0.8
bump.inputs["Distance"].default_value = 0.15
nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
nt.links.new(bump.outputs["Normal"], p.inputs["Normal"])
ground = L.mesh_obj("Field", [(-900, -900, 0), (900, -900, 0), (900, 900, 0), (-900, 900, 0)], [(0, 1, 2, 3)],
                    smooth=False)
L.assign(ground, soil)

# ----------------------------------------------------------------------------- pines
bark = L.mat_principled("Bark", color=(0.012, 0.009, 0.007), roughness=0.9)
# needle tufts: dark, with a high-frequency dithered alpha so silhouettes read as feathery needles
needles = bpy.data.materials.new("Needles")
needles.use_nodes = True
needles.surface_render_method = "DITHERED"  # alpha is disconnected below (opaque = much faster)
_n = needles.node_tree
_p = _n.nodes["Principled BSDF"]
_p.inputs["Base Color"].default_value = (0.006, 0.011, 0.008, 1)
_p.inputs["Roughness"].default_value = 0.75
_tc = _n.nodes.new("ShaderNodeTexCoord")
_nz = _n.nodes.new("ShaderNodeTexNoise")
_nz.inputs["Scale"].default_value = 55.0
_nz.inputs["Detail"].default_value = 3.0
_nz.inputs["Distortion"].default_value = 1.2
_n.links.new(_tc.outputs["Object"], _nz.inputs["Vector"])
_lw = _n.nodes.new("ShaderNodeLayerWeight")
_lw.inputs["Blend"].default_value = 0.35
_mx = _n.nodes.new("ShaderNodeMath")
_mx.operation = "MULTIPLY_ADD"
_mx.inputs[2].default_value = 0.0
_n.links.new(_lw.outputs["Fresnel"], _mx.inputs[0])
_n.links.new(_nz.outputs["Fac"], _mx.inputs[1])
_al = _n.nodes.new("ShaderNodeMath")
_al.operation = "LESS_THAN"
_al.inputs[1].default_value = 0.42
_n.links.new(_mx.outputs[0], _al.inputs[0])
# (feathered alpha disabled for render speed; tuft displacement provides the ragged silhouette)


def pine_mesh(name, h, seed):
    """Loblolly-style pine (unit height): tall bare trunk; whorls of up-curving branches, each ending in
    several displaced needle tufts, giving a clumpy, ragged crown silhouette."""
    import bmesh
    r = random.Random(seed)
    bm = bmesh.new()
    mi_list = []

    def tube(p0, p1, r0, r1, seg=6):
        d = (p1 - p0)
        n = d.normalized()
        u = n.orthogonal().normalized()
        w = n.cross(u)
        ring0, ring1 = [], []
        for k in range(seg):
            a = 2 * math.pi * k / seg
            off = u * math.cos(a) + w * math.sin(a)
            ring0.append(bm.verts.new(p0 + off * r0))
            ring1.append(bm.verts.new(p1 + off * r1))
        for k in range(seg):
            f = bm.faces.new((ring0[k], ring0[(k + 1) % seg], ring1[(k + 1) % seg], ring1[k]))
            f.material_index = 0
            f.smooth = True

    def tuft(c, rad, flat=0.55):
        res = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=rad)
        vs = res["verts"]
        for v in vs:
            v.co = Vector((v.co.x, v.co.y, v.co.z * flat))
            n = v.co.normalized() if v.co.length else Vector((0, 0, 1))
            v.co += n * rad * r.uniform(-0.35, 0.45)
            v.co += c
        for f in {f for v in vs for f in v.link_faces}:
            f.material_index = 1
            f.smooth = True

    lean = Vector((r.uniform(-0.03, 0.03), r.uniform(-0.03, 0.03), 0))
    top = Vector((0, 0, 1.0)) + lean
    tube(Vector((0, 0, -0.02)), top * 0.97, 0.016, 0.004, seg=8)
    whorls = r.randint(9, 12)
    for t in range(whorls):
        f = t / (whorls - 1)
        z = 0.42 + 0.56 * f
        base = Vector((0, 0, z)) + lean * z
        nb = r.randint(3, 5)
        length = (0.22 - 0.17 * f) * r.uniform(0.75, 1.25)
        for b in range(nb):
            a = r.uniform(0, 2 * math.pi)
            dirv = Vector((math.cos(a), math.sin(a), r.uniform(0.15, 0.55))).normalized()
            tip = base + dirv * length
            tube(base, tip, 0.006, 0.002, seg=5)
            for k in range(r.randint(2, 4)):
                c = base.lerp(tip, r.uniform(0.45, 1.0)) + Vector((r.uniform(-1, 1), r.uniform(-1, 1),
                                                                    r.uniform(-0.3, 0.6))) * length * 0.25
                tuft(c, length * r.uniform(0.28, 0.42))
    # crown top tuft
    tuft(top, 0.05, 0.9)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(bark)
    me.materials.append(needles)
    me.use_fake_user = True
    return me


pine_meshes = [pine_mesh(f"Pine{i}", 1.0, 100 + i) for i in range(8)]


def place_pine(loc, h, k, rotz):
    ob = bpy.data.objects.new("PineI", pine_meshes[k % len(pine_meshes)])
    ob.location = loc
    ob.scale = (h * rng.uniform(0.85, 1.1), h * rng.uniform(0.85, 1.1), h)
    ob.rotation_euler = (rng.uniform(-0.03, 0.03), rng.uniform(-0.03, 0.03), rotz)
    return L.link(ob)


# treeline: wide arc behind the field (+Y), with nearer framing trees at the bottom corners of the frame
for i in range(115):
    a = rng.uniform(-1.1, 1.1)
    d = rng.uniform(105, 210)
    place_pine((math.sin(a) * d, math.cos(a) * d + 30, 0), rng.uniform(17, 27), i, rng.uniform(0, 6.28))
for i in range(25):
    a = rng.uniform(math.pi * 0.55, math.pi * 1.45)
    d = rng.uniform(60, 140)
    place_pine((math.sin(a) * d, math.cos(a) * d, 0), rng.uniform(16, 24), i + 3, rng.uniform(0, 6.28))
for loc, h in (((-24.0, 30.0, 0), 24), ((27.0, 36.0, 0), 26), ((-33, 48, 0), 22), ((36, 58, 0), 23),
               ((-21, 18, 0), 21), ((23, 21, 0), 22), ((-40, 70, 0), 25), ((44, 80, 0), 24)):
    place_pine(loc, h, rng.randint(0, 6), rng.uniform(0, 6.28))

# distant farmhouse with one warm window (people live nearby)
house_mat = L.mat_principled("House", color=(0.01, 0.01, 0.012), roughness=0.8)
win_mat = L.mat_emission("Window", (1.0, 0.55, 0.22), 22)[0]
house = L.mesh_obj("House", [(-6, -4, 0), (6, -4, 0), (6, 4, 0), (-6, 4, 0), (-6, -4, 5), (6, -4, 5), (6, 4, 5),
                             (-6, 4, 5), (-6, 0, 8.5), (6, 0, 8.5)],
                   [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 9, 8), (6, 7, 8, 9), (5, 6, 9),
                    (7, 4, 8)], smooth=False)
L.assign(house, house_mat)
house.location = (-70, 150, 0)
house.rotation_euler = (0, 0, math.radians(18))
win = L.mesh_obj("Window", [(-0.7, -4.05, 1.6), (0.7, -4.05, 1.6), (0.7, -4.05, 2.8), (-0.7, -4.05, 2.8)],
                 [(0, 1, 2, 3)], smooth=False)
L.assign(win, win_mat)
L.parent(win, house, keep=False)

# ground mist
mist_mat, _, _ = L.mat_cloud("GroundMist", density=0.045, color=(0.65, 0.74, 0.92), scale=0.03, detail=6,
                             contrast=(0.38, 0.72), anisotropy=0.5, coord="world", falloff="z",
                             falloff_range=(0.0, 1.0), distortion=0.6,
                             offset_anim=((0, 0, 0), (14, 4, 0), 1, FRAMES))
L.volume_box("GroundMist", (0, 150, 6), (260, 120, 8), mist_mat)
haze_mat, _, _ = L.mat_cloud("HighHaze", density=0.0018, color=(0.7, 0.78, 0.95), scale=0.012, detail=5,
                             contrast=(0.35, 0.75), anisotropy=0.7, coord="world", falloff="sphere",
                             falloff_range=(0.4, 1.0), distortion=0.5, offset_anim=((0, 0, 0), (25, 0, 0), 1, FRAMES))
L.volume_box("HighHaze", (0, 60, 140), (480, 480, 120), haze_mat, shape="sphere")
atmo = L.volume_box("Atmos", (0, 0, 0), (520, 520, 520), atm, shape="sphere")  # camera-centred: no seams

# ----------------------------------------------------------------------------- parachute (ring-slot canopy)
fabric = bpy.data.materials.new("ChuteFabric")
fabric.use_nodes = True
fabric.use_backface_culling = False
fnt = fabric.node_tree
fnt.nodes.clear()
fo = fnt.nodes.new("ShaderNodeOutputMaterial")
dif = fnt.nodes.new("ShaderNodeBsdfDiffuse")
dif.inputs["Color"].default_value = (0.62, 0.62, 0.58, 1)
trn = fnt.nodes.new("ShaderNodeBsdfTranslucent")
trn.inputs["Color"].default_value = (1.0, 0.96, 0.86, 1)
sheen = fnt.nodes.new("ShaderNodeBsdfSheen")
sheen.inputs["Color"].default_value = (0.7, 0.75, 0.9, 1)
m1 = fnt.nodes.new("ShaderNodeMixShader")
m1.inputs[0].default_value = 0.72
fnt.links.new(dif.outputs[0], m1.inputs[1])
fnt.links.new(trn.outputs[0], m1.inputs[2])
m2 = fnt.nodes.new("ShaderNodeAddShader")
fnt.links.new(m1.outputs[0], m2.inputs[0])
fnt.links.new(sheen.outputs[0], m2.inputs[1])
fnt.links.new(m2.outputs[0], fo.inputs["Surface"])
tape = L.mat_principled("ChuteTape", color=(0.35, 0.33, 0.28), roughness=0.8)
cord = L.mat_principled("Cord", color=(0.5, 0.48, 0.42), roughness=0.8)

R = 6.8         # canopy radius (~45 ft dia)
LINE = 12.0     # suspension line length (skirt -> confluence)
GORES = 28
PHI_MAX = math.radians(84)
LAT = 22
SLOTS = [(0.05, 0.12), (0.34, 0.39), (0.55, 0.59), (0.72, 0.755)]   # see-through ring slots (fraction of PHI)


def canopy_point(phi, ang):
    g = (ang / (2 * math.pi / GORES)) % 1.0
    bulge = 1.0 + 0.07 * math.sin(math.pi * g) * (phi / PHI_MAX)
    rr = R * math.sin(phi) * bulge
    z = LINE + R * 0.72 * math.cos(phi) - R * 0.72 * math.cos(PHI_MAX)
    return Vector((math.cos(ang) * rr, math.sin(ang) * rr, z))


verts, faces, fmat = [], [], []
AROUND = GORES * 4
for i in range(LAT + 1):
    phi = PHI_MAX * (0.04 + 0.96 * i / LAT)
    for j in range(AROUND):
        verts.append(canopy_point(phi, 2 * math.pi * j / AROUND))
for i in range(LAT):
    fr = (i + 0.5) / LAT
    if any(a <= fr <= b for a, b in SLOTS):
        continue
    for j in range(AROUND):
        a0, a1 = i * AROUND + j, i * AROUND + (j + 1) % AROUND
        faces.append((a0, a1, a1 + AROUND, a0 + AROUND))
        fmat.append(0)
# radial tapes along every gore seam (thin raised strips) + skirt band
base = len(verts)
for k in range(GORES):
    ang = 2 * math.pi * k / GORES
    for i in range(LAT + 1):
        phi = PHI_MAX * (0.04 + 0.96 * i / LAT)
        pnt = canopy_point(phi, ang) * 1.0
        nrm = Vector((math.cos(ang) * math.cos(phi), math.sin(ang) * math.cos(phi), math.sin(phi))).normalized()
        side = Vector((-math.sin(ang), math.cos(ang), 0)) * 0.035
        verts.append(pnt + side + nrm * 0.012)
        verts.append(pnt - side + nrm * 0.012)
    s0 = base + k * (LAT + 1) * 2
    for i in range(LAT):
        a = s0 + i * 2
        faces.append((a, a + 1, a + 3, a + 2))
        fmat.append(1)
# suspension lines: skirt -> confluence (square cross-section tubes)
conf = Vector((0, 0, 0))
for k in range(GORES):
    ang = 2 * math.pi * k / GORES
    top = canopy_point(PHI_MAX * 1.0, ang)
    d = (conf - top).normalized()
    u = d.orthogonal().normalized() * 0.018
    w = d.cross(u).normalized() * 0.018
    b0 = len(verts)
    for end in (top, conf + (top - conf).normalized() * 0.15):
        for off in (u, w, -u, -w):
            verts.append(end + off)
    for q in range(4):
        faces.append((b0 + q, b0 + (q + 1) % 4, b0 + 4 + (q + 1) % 4, b0 + 4 + q))
        fmat.append(2)
canopy = L.mesh_obj("Canopy", verts, faces, smooth=True)
L.assign(canopy, fabric, tape, cord)
for poly, mi in zip(canopy.data.polygons, fmat):
    poly.material_index = mi
L.add_mod(canopy, "SOLIDIFY", thickness=0.01)
# fabric flutter (animated wave displacement)
flutter = canopy.modifiers.new("flutter", "WAVE")
flutter.height = 0.09
flutter.width = 1.4
flutter.speed = 0.06
flutter.narrowness = 1.2
flutter.start_position_x = 0
flutter.use_normal = True
flutter.time_offset = -10

# riser (confluence -> bomb tail) + swivel
riser = L.lathe("Riser", [(0.0, 0.0), (0.0, 0.05), (-2.7, 0.04), (-2.75, 0.0)], segments=10)
riser.rotation_euler = (0, math.radians(-90), 0)   # hang downward from the confluence
L.apply_transform(riser)
riser.location = (0, 0, 0)
L.assign(riser, cord)

# ----------------------------------------------------------------------------- bomb + rig
steel, bdark, band = A.bomb_materials()
bomb = A.build_mk39("MK39", steel, bdark, band)
rig = L.empty("Rig")          # pivot at canopy skirt centre
conf_e = L.empty("Confluence")
L.parent(conf_e, rig, keep=False)
conf_e.location = (0, 0, -LINE)
L.parent(canopy, conf_e, keep=False)
L.parent(riser, conf_e, keep=False)
L.parent(bomb, conf_e, keep=False)
bomb.rotation_euler = (0, math.radians(90), 0)        # nose down
bomb.location = (0, 0, -2.75 - 2.12)

# path (world): fast fall with streaming chute, snap, then slow swaying descent toward the treeline
CAM = Vector((0, 0, 1.5))
P_START = Vector((10, 120, 250))
P_OPEN = Vector((6, 96, 128))
P_END = Vector((-2, 66, 34))
for f in range(1, FRAMES + 1, 3):
    if f <= F_OPEN:
        t = (f - 1) / (F_OPEN - 1)
        pos = P_START.lerp(P_OPEN, t ** 1.15)
    else:
        t = (f - F_OPEN) / (FRAMES - F_OPEN)
        k = 1 - math.exp(-6.0 * t)                       # quick deceleration after the snap
        lin = P_OPEN.lerp(P_END, t)
        dec = P_OPEN.lerp(P_END, 0.18 * k + 0.82 * t)
        pos = dec if t < 1 else P_END
    L.key_loc(rig, f, pos)
for fc in L._fcurves(rig):
    for kp in fc.keyframe_points:
        kp.interpolation = "LINEAR"

# pendulum sway (rig rotation) — violent jolt at the snap, then a decaying silent swing
for f in range(1, FRAMES + 1, 2):
    if f < F_OPEN:
        rx = 0.10 * math.sin(f * 0.9)
        ry = 0.08 * math.cos(f * 1.3)
    else:
        t = (f - F_OPEN) / FPS
        amp = math.radians(16) * math.exp(-0.28 * t) + math.radians(5)
        rx = amp * math.sin(2 * math.pi * t / 3.4 + 0.4)
        ry = amp * 0.55 * math.sin(2 * math.pi * t / 4.1 + 1.7)
    L.key_rot(rig, f, (rx, ry, 0.15 * math.sin(f / 70)))

# canopy inflation: streamer -> snap -> overshoot -> breathing
for f, sxy, sz in ((1, 0.07, 1.35), (F_OPEN - 4, 0.08, 1.4), (F_OPEN, 0.22, 1.25), (F_OPEN + 3, 0.75, 1.05),
                   (F_OPEN + 6, 1.12, 0.92), (F_OPEN + 10, 0.95, 1.02), (F_OPEN + 15, 1.03, 0.99),
                   (F_OPEN + 22, 1.0, 1.0)):
    canopy.scale = (sxy, sxy, sz)
    canopy.keyframe_insert("scale", frame=f)
for f in range(F_OPEN + 30, FRAMES + 1, 24):
    s = 1.0 + 0.025 * math.sin(f * 0.37)
    canopy.scale = (s, s, 1.0 - 0.015 * math.sin(f * 0.37))
    canopy.keyframe_insert("scale", frame=f)
for f, r in ((1, 0.0), (F_OPEN, 1.5), (FRAMES, 4.0)):
    canopy.rotation_euler = (0, 0, r)
    canopy.keyframe_insert("rotation_euler", frame=f)

# ----------------------------------------------------------------------------- camera
target = L.empty("CamTarget")
cam = L.camera("Cam", tuple(CAM), lens=20, fstop=2.2, focus_obj=bomb)
cam.data.sensor_fit = "VERTICAL"
cam.data.sensor_height = 36
L.track_to(cam, target)
# camera looks up at the falling chute, then slowly tilts down with it toward the trees (lagged)
for f in range(1, FRAMES + 1, 6):
    sc.frame_set(max(1, f - 10))
    bpy.context.view_layer.update()
    rp = rig.matrix_world.translation.copy() + Vector((0, 0, -LINE * 0.6))
    anchor = Vector((0, 140, 18))          # keep the treeline in the bottom of frame
    L.key_loc(target, f, rp.lerp(anchor, 0.42))
for f, loc in ((1, CAM), (F_OPEN, CAM + Vector((0.2, 0.6, 0.0))), (FRAMES, CAM + Vector((0.6, 3.0, -0.4)))):
    L.key_loc(cam, f, tuple(loc))
for f, lens in ((1, 26), (F_OPEN, 26), (FRAMES, 30)):
    cam.data.lens = lens
    cam.data.keyframe_insert("lens", frame=f)
sc.frame_set(1)
L.interp_all(target)
L.add_shake(cam, strength=0.025, scale=18, prop="location", seed=7)

L.cli_and_render(sc, "02-bomb-descent.mp4")
