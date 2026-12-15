"""Clip 1 — 01-b52-breakup.mp4 (270 f / 9 s @ 30 fps, 1080x1920, EEVEE).

Midnight over North Carolina: a dark B-52G banks hard above a moonlit storm-cloud deck; its right wing
fractures in an orange-white fireball and ember storm, and two Mark 39s tumble out and fall toward the mist.
The camera slowly tracks down with the bombs.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
from mathutils import Euler, Matrix, Vector  # noqa: E402

import assets as A  # noqa: E402
import stlib as L  # noqa: E402

FRAMES = 270
F_FRACTURE = 58
F_REL = (74, 88)
G = 7.0          # stylised slow-motion gravity (m/s^2)
FPS = 30

sc = L.reset_scene()
L.setup_render(sc, FRAMES, samples=24, vol_tile=int(os.environ.get("ST_VOL_TILE", 4)), vol_samples=64)
sc.eevee.volumetric_end = 1600
sc.eevee.use_shadows = False  # A/B tested: no visible loss at night, ~35% faster on CPU
L.set_world(sc, color=(0.0025, 0.0045, 0.010), strength=1.0)
L.setup_compositor(sc, glare_threshold=1.2, glare_strength=0.6, glare_size=8, vignette=0.6)

# ----------------------------------------------------------------------------- bomber
skin, dark, glass, intake = A.skin_materials()
b52 = A.build_b52(skin, dark, glass, intake, split_right_at=18.0)
root, hinge, outer = b52["root"], b52["hinge"], b52["outer"]
fp = b52["fracture_point"]

# bank right, then (after the break) roll further and pitch nose-down as it departs controlled flight
L.key_rot(root, 1, (math.radians(10), 0, 0))
L.key_rot(root, F_FRACTURE, (math.radians(30), math.radians(-2), math.radians(1)))
L.key_rot(root, 150, (math.radians(52), math.radians(-14), math.radians(6)))
L.key_rot(root, FRAMES, (math.radians(74), math.radians(-26), math.radians(10)))
L.key_loc(root, 1, (0, 0, 0))
L.key_loc(root, F_FRACTURE, (2, 0, 0.4))
L.key_loc(root, 150, (5, 1.5, -4))
L.key_loc(root, FRAMES, (6, 4, -16))
L.add_shake(root, strength=0.06, scale=6, prop="location", seed=1)

# outer right wing: fold up at the fracture, then tear back and tumble away
L.key_rot(outer, 1, (0, 0, 0))
L.key_rot(outer, F_FRACTURE, (0, 0, 0))
L.key_rot(outer, F_FRACTURE + 10, (math.radians(-24), math.radians(4), math.radians(-6)))
L.key_rot(outer, F_FRACTURE + 50, (math.radians(-95), math.radians(40), math.radians(-38)))
L.key_rot(outer, FRAMES, (math.radians(-260), math.radians(110), math.radians(-95)))
L.key_loc(outer, 1, (0, 0, 0))
L.key_loc(outer, F_FRACTURE, (0, 0, 0))
L.key_loc(outer, F_FRACTURE + 10, (-0.6, -0.6, 0.5))
L.key_loc(outer, F_FRACTURE + 50, (-14, -8, -6))
L.key_loc(outer, FRAMES, (-60, -22, -70))
L.interp_all(outer)

# nav lights + beacon
red = L.mat_emission("NavRed", (1.0, 0.05, 0.03), 60)[0]
green = L.mat_emission("NavGreen", (0.1, 1.0, 0.35), 60)[0]
navL = L.ico("NavL", 0.16, 2, red)
navL.location = (5.0 - 28 * math.tan(math.radians(35)) - 1.6, 28.1, 1.55 - 28 * math.tan(math.radians(1.5)))
L.parent(navL, root, keep=False)
navR = L.ico("NavR", 0.16, 2, green)
navR.location = (5.0 - 28 * math.tan(math.radians(35)) - 1.6, -28.1, 1.55 - 28 * math.tan(math.radians(1.5)))
L.parent(navR, outer, keep=False)
bmat, bem = L.mat_emission("Beacon", (1.0, 0.08, 0.04), 0)
beacon = L.ico("Beacon", 0.22, 2, bmat)
beacon.location = (6.0, 0, 2.25)
L.parent(beacon, root, keep=False)
for f in range(1, FRAMES, 22):
    bem.inputs["Strength"].default_value = 0
    bem.inputs["Strength"].keyframe_insert("default_value", frame=f)
    bem.inputs["Strength"].default_value = 220
    bem.inputs["Strength"].keyframe_insert("default_value", frame=f + 2)
    bem.inputs["Strength"].default_value = 0
    bem.inputs["Strength"].keyframe_insert("default_value", frame=f + 5)

# ----------------------------------------------------------------------------- fracture fire
fire_anchor = L.empty("FireAnchor", fp)
L.parent(fire_anchor, root, keep=False)

fire_mat, fire_em = L.mat_fire("Fire", strength=0.0, scale=2.4, flow=((0, 0, 0), (2.0, 0.3, -7.0), 1, FRAMES))
es = fire_em.inputs["Strength"]
for f, v in ((1, 0), (F_FRACTURE - 6, 0), (F_FRACTURE - 2, 4), (F_FRACTURE, 1), (F_FRACTURE + 1, 60),
             (F_FRACTURE + 6, 34), (F_FRACTURE + 20, 18), (F_FRACTURE + 60, 12), (FRAMES, 9)):
    es.default_value = v
    es.keyframe_insert("default_value", frame=f)
# fireball = cluster of displaced blobs that bloom outward then settle into a streaming wing fire
blobs = [((0, 0, 0), 1.0, 1.0), ((-1.8, -0.6, 0.6), 0.8, 0.9), ((-3.6, 0.4, 0.3), 0.7, 0.85),
         ((1.2, 0.8, -0.5), 0.6, 0.8), ((-5.8, -0.2, 0.9), 0.55, 0.8), ((-0.6, 1.1, 1.0), 0.5, 0.75)]
for i, (off, r, peak) in enumerate(blobs):
    bl = L.fire_blob(f"FireBlob{i}", fire_mat, 1.0, seed=i, displace=0.55, tex_scale=0.9 + 0.13 * i)
    L.parent(bl, fire_anchor, keep=False)
    for f, s, k in ((1, 0.01, 0.0), (F_FRACTURE, 0.01, 0.0), (F_FRACTURE + 3 + i, 4.5 * r * peak, 1.4),
                    (F_FRACTURE + 16 + i, 6.0 * r * peak, 1.8), (F_FRACTURE + 50, 3.4 * r, 1.0), (FRAMES, 2.6 * r, 1.0)):
        bl.scale = (s * (1.4 if f > F_FRACTURE + 20 else 1.0), s, s)
        bl.location = Vector(off) * k
        bl.keyframe_insert("scale", frame=f)
        bl.keyframe_insert("location", frame=f)
    bl.rotation_euler = (0, 0, 0)
    bl.keyframe_insert("rotation_euler", frame=1)
    bl.rotation_euler = (i * 1.3, 2.0 + i, -1.1 * i)
    bl.keyframe_insert("rotation_euler", frame=FRAMES)

# trailing burning-fuel streak aft of the fracture (stretched blobs) + dark smoke volume
trail_mat, trail_em = L.mat_fire("FireTrail", strength=0.0, scale=1.8, flow=((0, 0, 0), (26.0, 0, 0), 1, FRAMES),
                                 smoke_edge=0.42)
for f, v in ((1, 0), (F_FRACTURE + 4, 0), (F_FRACTURE + 14, 9), (FRAMES, 6)):
    trail_em.inputs["Strength"].default_value = v
    trail_em.inputs["Strength"].keyframe_insert("default_value", frame=f)
for i in range(4):
    tb = L.fire_blob(f"Trail{i}", trail_mat, 1.0, seed=10 + i, displace=0.4, tex_scale=1.4)
    L.parent(tb, fire_anchor, keep=False)
    for f, sx, ox in ((1, 0.01, 0), (F_FRACTURE + 4, 0.2, 0), (F_FRACTURE + 30, 3.2 + 1.0 * i, -4 - 5.5 * i),
                      (FRAMES, 4.0 + 1.4 * i, -5 - 7.5 * i)):
        tb.scale = (sx, max(0.01, min(2.4, sx * 0.6)) * (1 - 0.12 * i), max(0.01, min(2.0, sx * 0.5)) * (1 - 0.12 * i))
        tb.location = (ox, 0.6 * i - 0.8, 0.5 * i)
        tb.keyframe_insert("scale", frame=f)
        tb.keyframe_insert("location", frame=f)

smoke_mat, _, _ = L.mat_cloud("Smoke", density=0.9, color=(0.04, 0.04, 0.045), scale=0.5, detail=6,
                              contrast=(0.4, 0.75), anisotropy=0.2, coord="object", falloff="sphere",
                              falloff_range=(0.3, 1.0), distortion=0.8, offset_anim=((0, 0, 0), (6, 0, 0), 1, FRAMES))
smoke = L.volume_box("Smoke", (0, 0, 0), (0.01, 0.01, 0.01), smoke_mat, shape="sphere")
L.parent(smoke, fire_anchor, keep=False)
for f, sx, ox in ((1, 0.01, 0), (F_FRACTURE + 6, 0.5, 0), (F_FRACTURE + 40, 22, -24), (FRAMES, 40, -46)):
    smoke.scale = (sx, max(0.01, min(5.0, sx * 0.25)), max(0.01, min(4.0, sx * 0.2)))
    smoke.location = (ox, 0, 1.5 if sx > 1 else 0)
    smoke.keyframe_insert("scale", frame=f)
    smoke.keyframe_insert("location", frame=f)

# fire light (flicker)
fl = L.light("FireLight", "POINT", (0, 0, 0), 0, (1.0, 0.45, 0.12), size=3.0, vol=0.15, shadow=False)
L.parent(fl, fire_anchor, keep=False)
for f, v in ((1, 0), (F_FRACTURE - 1, 0), (F_FRACTURE + 1, 2.2e6), (F_FRACTURE + 8, 9e5), (F_FRACTURE + 30, 4e5),
             (FRAMES, 2.5e5)):
    fl.data.energy = v
    fl.data.keyframe_insert("energy", frame=f)
for fc in L._fcurves(fl.data):
    m = fc.modifiers.new("NOISE")
    m.strength = 1.4e5
    m.scale = 2.0
    m.frame_start = F_FRACTURE + 2
    m.use_restricted_range = True
    m.frame_end = FRAMES

# embers / sparks (particles), emitted in world space from the fracture
ember_mat = L.mat_emission("Ember", (1.0, 0.55, 0.16), 45)[0]
spark_mat = L.mat_emission("Spark", (1.0, 0.85, 0.55), 90)[0]
ember = L.ico("EmberInst", 0.07, 1, ember_mat)
spark = L.ico("SparkInst", 0.05, 1, spark_mat)
for o in (ember, spark):
    o.location = (0, 0, -5000)
    o.scale = (3.0, 1.0, 1.0)


def emitter(name, inst, count, f0, f1, life, normal_v, rand_v, align, gravity, size, size_rand, radius):
    em = L.ico(name, radius, 1)
    L.parent(em, fire_anchor, keep=False)
    ps_mod = em.modifiers.new(name, "PARTICLE_SYSTEM")
    ps = ps_mod.particle_system.settings
    ps.count = count
    ps.frame_start, ps.frame_end = f0, f1
    ps.lifetime, ps.lifetime_random = life, 0.6
    ps.emit_from = "VOLUME"
    ps.normal_factor = normal_v
    ps.factor_random = rand_v
    ps.object_align_factor = align
    ps.effector_weights.gravity = gravity
    ps.render_type = "OBJECT"
    ps.instance_object = inst
    ps.particle_size = size
    ps.size_random = size_rand
    ps.use_rotations = True
    ps.rotation_mode = "VEL"
    ps.drag_factor = 0.12
    em.show_instancer_for_render = False
    em.show_instancer_for_viewport = False
    return em


emitter("SparkBurst", spark, 520, F_FRACTURE, F_FRACTURE + 4, 34, 22.0, 16.0, (-6, 0, 2), 0.25, 1.0, 0.8, 2.0)
emitter("EmberStream", ember, 1300, F_FRACTURE + 2, FRAMES, 55, 4.0, 5.0, (-22, 0, -1), 0.35, 1.0, 0.8, 2.4)

# ----------------------------------------------------------------------------- Mark 39 bombs
steel, bdark, band = A.bomb_materials()
bay_local = [Vector((-1.6, 0.42, -1.1)), Vector((1.4, -0.42, -1.1))]
bombs = []
dg = None
for i, (f_rel, bl) in enumerate(zip(F_REL, bay_local)):
    b = A.build_mk39(f"MK39_{i}", steel, bdark, band)
    bombs.append(b)
    sc.frame_set(f_rel)
    bpy.context.view_layer.update()
    mw = root.matrix_world.copy()
    p0 = mw @ bl
    r0 = mw.to_euler()
    # hidden in the bay until release, then a slow-motion ballistic fall with drag-back drift and tumble
    b.location = p0
    b.rotation_euler = r0
    b.keyframe_insert("location", frame=1)
    b.keyframe_insert("rotation_euler", frame=1)
    vx, vy = (-6.0 - 0.7 * i), (-0.6 + 0.9 * i)
    spin = (0.55 + 0.25 * i, -0.75 + 0.2 * i, 0.22 - 0.4 * i)  # rad/s
    for f in range(f_rel, FRAMES + 12, 4):
        t = (f - f_rel) / FPS
        b.location = p0 + Vector((vx * t, vy * t, -2.0 * t - 0.5 * G * t * t))
        b.rotation_euler = Euler((r0.x + spin[0] * t * t * 0.9, r0.y + spin[1] * t * 1.6 - 0.25 * t,
                                  r0.z + spin[2] * t), "XYZ")
        b.keyframe_insert("location", frame=f)
        b.keyframe_insert("rotation_euler", frame=f)
    for fc in L._fcurves(b):
        for k in fc.keyframe_points:
            k.interpolation = "LINEAR"
    b.hide_render = True
    b.keyframe_insert("hide_render", frame=1)
    b.hide_render = False
    b.keyframe_insert("hide_render", frame=f_rel)
sc.frame_set(1)

# ----------------------------------------------------------------------------- clouds
DRIFT = ((0, 0, 0), (420, 0, 0), 1, FRAMES)   # bomber flies +X → cloud field streams aft
deck_mat, _, _ = L.mat_cloud("Deck", density=0.06, color=(0.75, 0.82, 0.95), scale=0.006, detail=8,
                             contrast=(0.44, 0.64), anisotropy=0.6, coord="world", falloff="z",
                             falloff_range=(0.2, 1.0), distortion=0.35, offset_anim=DRIFT)
L.volume_box("CloudDeck", (0, 0, -205), (1400, 1400, 55), deck_mat)
low_mat, _, _ = L.mat_cloud("LowMist", density=0.03, color=(0.6, 0.68, 0.82), scale=0.02, detail=6,
                            contrast=(0.52, 0.72), anisotropy=0.5, coord="world", falloff="z",
                            falloff_range=(0.3, 1.0), distortion=0.4, offset_anim=DRIFT)
L.volume_box("MistBand", (0, 0, -130), (900, 900, 22), low_mat)
# scattered wisps at bomber altitude for parallax
wisp_mat, _, _ = L.mat_cloud("Wisp", density=0.05, color=(0.7, 0.78, 0.92), scale=0.035, detail=6,
                             contrast=(0.45, 0.72), anisotropy=0.5, coord="world", falloff="sphere",
                             falloff_range=(0.35, 1.0), distortion=0.5, offset_anim=DRIFT)
for i, (loc, s) in enumerate((((-40, 60, -30), (70, 40, 14)), ((80, -70, -45), (90, 50, 16)),
                              ((-120, -30, -70), (80, 60, 18)), ((20, 120, 10), (90, 50, 20)),
                              ((-60, -140, -95), (100, 60, 20)))):
    w = L.volume_box(f"Wisp{i}", loc, s, wisp_mat, shape="sphere")
    L.key_loc(w, 1, loc)
    L.key_loc(w, FRAMES, (loc[0] - 260, loc[1], loc[2]))
    for fc in L._fcurves(w):
        for k in fc.keyframe_points:
            k.interpolation = "LINEAR"

# ----------------------------------------------------------------------------- moonlight
CAM0 = Vector((-72, -60, 26))
moon_dir = Vector((0.74, 0.62, 0.26)).normalized()
moon_pos = CAM0 + moon_dir * 1600
moon_mat = L.mat_emission("MoonDisc", (0.80, 0.88, 1.0), 45)[0]
moon_disc = L.ico("MoonDisc", 16, 3, moon_mat)
moon_disc.location = moon_pos
moon_disc.visible_shadow = False
moon = L.light("Moon", "SUN", (0, 0, 0), 3.2, (0.58, 0.72, 1.0), size=math.radians(0.8))
moon.rotation_euler = (-moon_dir).to_track_quat("-Z", "Y").to_euler()
rim = L.light("Fill", "SUN", (0, 0, 0), 0.45, (0.5, 0.62, 0.9), size=math.radians(3), shadow=False)
rim.rotation_euler = Vector((0.55, 0.45, -0.7)).to_track_quat("-Z", "Y").to_euler()
rim.data.volume_factor = 0.0
L.moon_sky(sc, moon_dir, drift=((0, 0, 0), (0.5, 0.1, 0), 1, FRAMES))

# cold under-glow bounced off the cloud deck
bounce = L.light("DeckBounce", "AREA", (-30, -20, -120), 9.0e5, (0.45, 0.6, 0.9), size=300, shadow=False)
bounce.data.volume_factor = 0.0

# ----------------------------------------------------------------------------- camera
target = L.empty("CamTarget", (-5, -3, -1))
cam = L.camera("Cam", tuple(CAM0), lens=26, fstop=2.8, focus_obj=target)
cam.data.sensor_fit = "VERTICAL"
cam.data.sensor_height = 36
cam.data.lens = 26
cam.data.keyframe_insert("lens", frame=60)
cam.data.lens = 34
cam.data.keyframe_insert("lens", frame=FRAMES)
track = L.track_to(cam, target)


def bombs_mid(f):
    sc.frame_set(f)
    bpy.context.view_layer.update()
    return (bombs[0].matrix_world.translation + bombs[1].matrix_world.translation) * 0.5


for f in (1, 40):
    L.key_loc(target, f, (-5 + 0.05 * f, -3 - 0.05 * f, -1))
L.key_loc(target, F_FRACTURE, (-3, -8, -3))
L.key_loc(cam, 1, tuple(CAM0))
L.key_loc(cam, F_FRACTURE, (-66, -58, 20))
prev = None
for f in range(96, FRAMES + 1, 12):
    mid = bombs_mid(max(f - 8, F_REL[1]))
    blend = min(1.0, (f - 90) / 70.0)
    tgt = Vector((-3, -8, -3)).lerp(mid, blend)
    L.key_loc(target, f, tgt)
    L.key_loc(cam, f, tgt + Vector((-60 + 36 * blend, -52 + 32 * blend, 22 - 9 * blend)))
sc.frame_set(1)
L.interp_all(cam)
L.interp_all(target)
L.add_shake(cam, strength=0.12, scale=14, prop="location", seed=3)

L.cli_and_render(sc, "01-b52-breakup.mp4")
