"""Procedural hero assets: B-52G Stratofortress and Mark 39 thermonuclear bomb (meters, +X forward, +Z up)."""
from __future__ import annotations

import math

import bpy
from mathutils import Vector

import stlib as L


# ----------------------------------------------------------------------------- airfoil helpers

def _airfoil(chord, thick, n=14):
    """Closed NACA-ish symmetric airfoil ring in the XZ plane, LE at x=0 → TE at x=-chord."""
    pts = []
    for i in range(n + 1):  # upper surface LE→TE (cosine spacing)
        t = 0.5 * (1 - math.cos(math.pi * i / n))
        yt = 5 * thick * (0.2969 * math.sqrt(t) - 0.126 * t - 0.3516 * t ** 2 + 0.2843 * t ** 3 - 0.1036 * t ** 4)
        pts.append((-t * chord, yt * chord))
    for i in range(n - 1, 0, -1):  # lower surface TE→LE
        t = 0.5 * (1 - math.cos(math.pi * i / n))
        yt = 5 * thick * (0.2969 * math.sqrt(t) - 0.126 * t - 0.3516 * t ** 2 + 0.2843 * t ** 3 - 0.1036 * t ** 4)
        pts.append((-t * chord, -yt * chord))
    return pts


def lifting_surface(name, stations, coll=None, vertical=False):
    """stations: list of (span_pos, le_x, chord, thickness_ratio, z_offset). Lofts airfoils.
    Horizontal surfaces span along Y; vertical along Z."""
    rings = []
    for span, le_x, chord, th, zoff in stations:
        ring = []
        for (ax, az) in _airfoil(chord, th):
            if vertical:
                ring.append(Vector((le_x + ax, az, span + zoff)))
            else:
                ring.append(Vector((le_x + ax, span, zoff + az)))
        rings.append(ring)
    return L.loft(name, rings, closed_ends=True, smooth=True, coll=coll)


def _superellipse_ring(cx, w, h, zc, n=2.5, seg=40, bottom_flat=0.0):
    ring = []
    for k in range(seg):
        t = 2 * math.pi * k / seg
        c, s = math.cos(t), math.sin(t)
        y = (w / 2) * math.copysign(abs(c) ** (2 / n), c)
        z = (h / 2) * math.copysign(abs(s) ** (2 / n), s)
        ring.append(Vector((cx, y, zc + z)))
    return ring


# ----------------------------------------------------------------------------- B-52G

def build_b52(mat_skin, mat_dark, mat_glass, mat_intake, scale=1.0, split_right_at=None):
    """Return dict of objects. Root empty 'B52' at origin; nose +X; left wing +Y, right wing -Y.
    If split_right_at (meters of semi-span) is given the outer right wing is a separate object
    'B52_RightOuter' parented to an empty at the fracture line (so it can be animated breaking away)."""
    root = L.empty("B52")
    parts = []

    # Fuselage: x from -24 (tail) to +24 (nose). (x, width, height, z_center)
    prof = [
        (-24.0, 0.25, 0.6, 1.9), (-22.5, 0.9, 1.6, 1.45), (-20.0, 1.7, 2.6, 1.0), (-16.0, 2.4, 3.4, 0.55),
        (-10.0, 2.85, 3.9, 0.2), (-2.0, 2.95, 4.0, 0.0), (8.0, 2.95, 4.0, 0.0), (14.0, 2.9, 3.95, 0.0),
        (17.0, 2.85, 3.7, -0.12), (19.5, 2.6, 3.2, -0.3), (21.5, 2.15, 2.5, -0.45), (23.0, 1.4, 1.6, -0.55),
        (23.8, 0.6, 0.75, -0.6), (24.15, 0.12, 0.15, -0.62),
    ]
    rings = [_superellipse_ring(x, w, h, z, n=2.6) for x, w, h, z in prof]
    fus = L.loft("B52_Fuselage", rings)
    L.assign(fus, mat_skin)
    L.subsurf(fus, 1)
    parts.append(fus)

    # Cockpit canopy hump + glazing strip
    can_prof = [(14.2, 0.0), (15.0, 0.45), (16.3, 0.72), (17.6, 0.78), (18.7, 0.62), (19.6, 0.2), (19.9, 0.0)]
    canopy = L.lathe("B52_Canopy", can_prof, segments=32)
    canopy.scale = (1.0, 1.55, 1.0)
    canopy.location = (0, 0, 1.72)
    L.apply_transform(canopy)
    L.assign(canopy, mat_glass)
    parts.append(canopy)

    # Dorsal spine fairing toward fin
    spine = L.lathe("B52_Spine", [(-20, 0.0), (-17, 0.35), (-8, 0.42), (2, 0.38), (6, 0.0)], segments=24)
    spine.scale = (1, 1.2, 1.0)
    spine.location = (0, 0, 1.85)
    L.apply_transform(spine)
    L.assign(spine, mat_skin)
    parts.append(spine)

    # Wings: high-mounted, 35° sweep, semi-span 28 m. (span, le_x, chord, t, z)
    sweep = math.tan(math.radians(35))
    def wst(span):
        root_c, tip_c = 14.5, 4.2
        f = span / 28.0
        chord = root_c + (tip_c - root_c) * f
        le = 5.0 - span * sweep
        th = 0.13 - 0.06 * f
        z = 1.55 - span * math.tan(math.radians(1.5))
        return le, chord, th, z
    stations_l = [(s,) + wst(s) for s in (1.2, 4, 8, 12, 16, 20, 24, 27.2, 28.0)]
    lw = lifting_surface("B52_WingL", [(s, le, c, t, z) for s, le, c, t, z in stations_l])
    L.assign(lw, mat_skin)
    parts.append(lw)
    split = split_right_at
    if split is None:
        rw = lifting_surface("B52_WingR", [(-s, le, c, t, z) for s, le, c, t, z in reversed(stations_l)])
        L.assign(rw, mat_skin)
        parts.append(rw)
        outer = None
    else:
        inner_st = [s for s in (1.2, 4, 8, 12, 16, 20, 24) if s < split] + [split]
        outer_st = [split] + [s for s in (20, 24, 27.2, 28.0) if s > split]
        rw = lifting_surface("B52_WingR", [(-s,) + wst(s) for s in reversed(inner_st)])
        L.assign(rw, mat_skin)
        parts.append(rw)
        ow = lifting_surface("B52_WingR_Outer", [(-s,) + wst(s) for s in reversed(outer_st)])
        L.assign(ow, mat_skin)
        outer = [ow]

    # Engine pods: two twin-nacelle pods per wing at 9 m and 17.5 m semi-span
    def twin_pod(span, side):
        le, chord, th, z = wst(span)
        objs = []
        for dy in (-0.95, 0.95):
            nac = L.lathe("Nacelle", [(0.0, 0.62), (0.15, 0.74), (0.6, 0.8), (3.2, 0.82), (5.6, 0.72),
                                       (6.6, 0.52), (7.0, 0.38), (7.05, 0.0)], segments=28)
            nac.rotation_euler = (0, 0, math.pi)  # intake forward (+X)
            nac.location = (le + 4.6, side * span + dy, z - 2.25)
            L.apply_transform(nac)
            L.assign(nac, mat_skin)
            intake = L.lathe("Intake", [(0.0, 0.0), (0.02, 0.6), (0.05, 0.0)], segments=24)
            intake.location = (le + 4.5, side * span + dy, z - 2.25)
            L.apply_transform(intake)
            L.assign(intake, mat_intake)
            objs += [nac, intake]
        pylon = lifting_surface("Pylon", [(z - 1.6, le + 2.8, 4.6, 0.10, 0), (z - 0.1, le + 0.4, 5.2, 0.10, 0)],
                                vertical=True)
        pylon.location.y = side * span
        L.apply_transform(pylon)
        L.assign(pylon, mat_skin)
        objs.append(pylon)
        return objs

    for side in (1, -1):
        for sp in (9.0, 17.5):
            pod = twin_pod(sp, side)
            if outer is not None and side == -1 and sp > (split or 99):
                outer += pod
            else:
                parts += pod

    # External wing tanks (B-52G) near 22 m
    def tank(side):
        le, chord, th, z = wst(22.0)
        t = L.lathe("Tank", [(-4.6, 0.0), (-4.2, 0.28), (-2.5, 0.52), (1.5, 0.52), (3.6, 0.3), (4.4, 0.0)],
                    segments=24)
        t.location = (le - 1.2, side * 22.0, z - 1.1)
        L.apply_transform(t)
        L.assign(t, mat_skin)
        return t
    lt, rt = tank(1), tank(-1)
    parts.append(lt)
    if outer is not None:
        outer.append(rt)
    else:
        parts.append(rt)

    # Tail: vertical fin (G model, ~ 6.4 m) and stabilizers
    fin = lifting_surface("B52_Fin", [(1.9, -12.5, 9.0, 0.10, 0), (5.0, -17.2, 5.6, 0.09, 0), (8.3, -21.4, 3.2, 0.08, 0)],
                          vertical=True)
    L.assign(fin, mat_skin)
    parts.append(fin)
    hst = [(0.5, -17.0, 6.0, 0.09, 1.3), (4.0, -19.0, 4.4, 0.08, 1.35), (7.9, -21.4, 2.4, 0.07, 1.4)]
    for side in (1, -1):
        h = lifting_surface("B52_Stab", [(side * s, le, c, t, z) for s, le, c, t, z in (hst if side > 0 else reversed(hst))])
        L.assign(h, mat_skin)
        parts.append(h)

    # Bomb-bay doors (dark recessed panel under fuselage)
    bay = L.loft("BombBay", [
        [Vector((x, y, -1.98)) for y in (-0.9, 0.9)] + [Vector((x, y, -1.9)) for y in (0.9, -0.9)]
        for x in (-6.0, 3.5)
    ])
    L.assign(bay, mat_dark)
    parts.append(bay)

    body = L.join(parts, "B52_Body")
    L.add_mod(body, "WEIGHTED_NORMAL")
    for o in [body]:
        o.scale = (scale, scale, scale)
        L.parent(o, root)

    res = {"root": root, "body": body}
    if outer is not None:
        le, chord, th, z = wst(split)
        hinge = L.empty("B52_FractureHinge", (le - chord * 0.45, -split, z))
        L.parent(hinge, root)
        ow = L.join(outer, "B52_RightOuter")
        L.parent(ow, hinge)
        res["outer"] = ow
        res["hinge"] = hinge
        res["fracture_point"] = Vector((le - chord * 0.45, -split, z))
    return res


# ----------------------------------------------------------------------------- Mark 39

def build_mk39(name, mat_body, mat_dark, mat_band, with_chute_pack=True):
    """Mark 39 Mod 2: ~3.7 m long, 0.89 m dia. Nose +X. Origin at center of mass."""
    r = 0.445
    prof = [(1.86, 0.0), (1.84, 0.12), (1.78, 0.25), (1.66, 0.36), (1.48, 0.425), (1.25, r), (-0.9, r),
            (-1.15, 0.43), (-1.32, 0.38), (-1.42, 0.30), (-1.46, 0.0)]
    body = L.lathe(name + "_Body", prof, segments=56)
    L.assign(body, mat_body)
    parts = [body]
    # Raised reinforcing bands / lift lugs
    for x in (0.95, -0.25):
        band = L.lathe(name + "_Band", [(x - 0.06, 0.0), (x - 0.06, r + 0.012), (x + 0.06, r + 0.012), (x + 0.06, 0.0)],
                       segments=56)
        L.assign(band, mat_band)
        parts.append(band)
    for x in (0.55, -0.45):
        lug = L.lathe(name + "_Lug", [(-0.05, 0.0), (-0.05, 0.05), (0.05, 0.05), (0.05, 0.0)], segments=12)
        lug.rotation_euler = (0, math.pi / 2, 0)
        lug.location = (x, 0, r + 0.03)
        L.apply_transform(lug)
        L.assign(lug, mat_dark)
        parts.append(lug)
    # Tail cone + parachute pack housing
    if with_chute_pack:
        pack = L.lathe(name + "_Pack", [(-1.40, 0.0), (-1.40, 0.31), (-2.05, 0.30), (-2.1, 0.26), (-2.12, 0.0)],
                       segments=40)
        L.assign(pack, mat_dark)
        parts.append(pack)
    # Four cruciform fins
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        fin = L.loft(name + "_Fin", [
            [Vector((-1.05, 0.0, 0.30)), Vector((-1.05, 0.012, 0.30)), Vector((-1.05, 0.012, 0.44)), Vector((-1.05, 0.0, 0.44))],
            [Vector((-1.95, 0.0, 0.26)), Vector((-1.95, 0.012, 0.26)), Vector((-1.95, 0.012, 0.66)), Vector((-1.95, 0.0, 0.66))],
        ], smooth=False)
        fin.rotation_euler = (a, 0, 0)
        L.apply_transform(fin)
        L.assign(fin, mat_body)
        parts.append(fin)
    ob = L.join(parts, name)
    L.bevel(ob, 0.006, 2)
    L.add_mod(ob, "WEIGHTED_NORMAL")
    return ob


def skin_materials():
    skin = L.mat_principled("B52_Skin", color=(0.045, 0.048, 0.055), metallic=0.85, roughness=0.36,
                            noise_bump=0.06, noise_scale=6.0, rough_var=0.12)
    dark = L.mat_principled("Dark", color=(0.01, 0.01, 0.012), metallic=0.4, roughness=0.6)
    glass = L.mat_principled("Glass", color=(0.02, 0.03, 0.04), metallic=0.0, roughness=0.05, coat=1.0)
    intake = L.mat_principled("Intake", color=(0.004, 0.004, 0.005), metallic=0.2, roughness=0.8)
    return skin, dark, glass, intake


def bomb_materials():
    steel = L.mat_principled("MK39_Steel", color=(0.42, 0.44, 0.45), metallic=1.0, roughness=0.28,
                             aniso=0.4, noise_bump=0.025, noise_scale=30.0, rough_var=0.1)
    dark = L.mat_principled("MK39_Dark", color=(0.06, 0.065, 0.07), metallic=0.8, roughness=0.45)
    band = L.mat_principled("MK39_Band", color=(0.25, 0.26, 0.27), metallic=1.0, roughness=0.22)
    return steel, dark, band
