"""Video 1 — ANOM keyframe plates, painted procedurally (Python/NumPy/Pillow/OpenCV; zero AI image generation).

Palette (cyber-noir espionage): midnight teal #04141a, deep #020a0e, monitor cyan #3fe0ff,
warning amber #ffb020, ping orange #ff8a1f, alarm red #ff3344 (sparingly).
Each plate is painted at 1188x2112 (1.1x overscan for camera moves). Some scenes split into
parallax layers (bg / fg RGBA).
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline"))
import painter as P  # noqa: E402
import props  # noqa: E402
import figures as F  # noqa: E402
from painter import Mask, blend, C  # noqa: E402

OW, OH = 1188, 2112
OUT = Path(__file__).resolve().parents[1] / "keyframes"
TEAL_D, TEAL, CYAN, AMBER, ORANGE, RED = "#020a0e", "#04141a", "#3fe0ff", "#ffb020", "#ff8a1f", "#ff3344"
META = {}


def cyber_grade(img, warm=0.0):
    return P.grade(img, shadows="#031820", highlights="#ffe6b8" if warm else "#d9fbff", contrast=1.1, sat=1.05,
                   split=0.55)


def save_layer(name, rgb, alpha=None):
    P.save(rgb, OUT / f"{name}.png", alpha)


# ----------------------------------------------------------------------------- K01 hook: phone on table
def k01():
    img = P.lin_grad(OW, OH, [(0, "#06222b"), (0.45, "#031319"), (1, "#010608")])
    img = props.bokeh(img, 34, ["#3fe0ff", "#ffb020", "#1d6f80", "#ff8a1f"], (0, 0, OW, 760), seed=11, rmin=14,
                      rmax=60, alpha=0.28)
    # window frame silhouettes (city at night beyond)
    m = Mask(OW, OH)
    for x in (300, 820):
        m.rect(x, 0, x + 26, 820)
    m.rect(0, 380, OW, 404)
    img = blend(img, "#01080b", m.get(2) * 0.85)
    img = props.table_surface(img, 820, "#0a1c22", "#050c0f", seed=3, grain=0.06, wood=True)
    # table edge highlight
    img = blend(img, CYAN, Mask(OW, OH).rect(0, 816, OW, 822).get(2) * 0.35, "add")
    img = props.lamp_pool(img, 600, 1300, 620, 420, "#1f6f7d", 0.55)
    # props: ashtray-free; stacked cash band + car key silhouettes for criminal context
    m = Mask(OW, OH)
    for i in range(4):
        m.poly(props.rot_pts(props.rrect_pts(230, 1620 - i * 16, 300, 130, 8), 230, 1620, -14))
    img = blend(img, "#1c3a2c", m.get(1) * 0.9)
    img = blend(img, "#cfe7c9", Mask(OW, OH).poly(props.rot_pts(props.rrect_pts(230, 1572, 300, 34, 3), 230, 1572,
                                                                       -14)).get(1) * 0.35)
    img, scr = props.phone(img, 640, 1310, 380, 790, angle=8, glow=CYAN, glow_amt=0.6)
    META["k01_screen"] = scr
    img = props.haze(img, "#0b3a44", 0.22, seed=4)
    img = cyber_grade(img)
    img = P.finish(img, seed=1, ht=0.18, ink=0.25)
    save_layer("k01_phone_table", img)


# ----------------------------------------------------------------------------- K02 interrogation / informant
def k02():
    img = P.lin_grad(OW, OH, [(0, "#0a2229"), (0.6, "#06161b"), (1, "#020809")])
    # tiled wall texture
    yy, xx = np.mgrid[0:OH, 0:OW].astype(np.float32)
    tiles = ((xx % 120 < 3) | (yy % 80 < 3)).astype(np.float32)
    img = blend(img, "#000000", P.blur(tiles, 1) * 0.3 * (yy < 1180))
    # one-way mirror on back wall
    img = blend(img, "#0c2d36", Mask(OW, OH).rect(120, 360, 760, 860).get(1))
    img = blend(img, "#5fb7c7", Mask(OW, OH).poly([(150, 380), (300, 380), (200, 840), (130, 840)]).get(6) * 0.12,
                "add")
    # floor
    img[1180:] = P.lin_grad(OW, OH - 1180, [(0, "#071418"), (1, "#020607")])
    # hanging lamp + amber cone
    img = blend(img, "#050505", Mask(OW, OH).line([(600, 0), (600, 470)], 6).get(0))
    img = blend(img, "#0d0f10", Mask(OW, OH).poly([(500, 560), (700, 560), (650, 470), (550, 470)]).get(0.8))
    cone = P.light_cone(OW, OH, (600, 540), 90, 64, 1300, soft=40)
    img = blend(img, "#ffc46b", cone * 0.42, "add")
    img = P.glow(img, "#ffd590", Mask(OW, OH).ellipse(600, 565, 90, 14).get(2), 30, 1.2)
    # informant seated behind table (head bowed)
    fig = F.silhouette(OW, OH, "bust_front", 600, 900, 820, feather=0.8)
    img = blend(img, "#06090a", fig)
    img = blend(img, "#ffcf86", P.rim(fig, 0, -1, 6, 2) * 0.7, "add")
    # table
    tbl = Mask(OW, OH).poly([(120, 1330), (1070, 1330), (1188, 1560), (0, 1560)]).get(0.8)
    img = blend(img, "#1b2326", tbl)
    img = blend(img, "#ffd590", P.rad_mask(OW, OH, 600, 1420, 520, 160, 1.4) * tbl * 0.5, "add")
    img = blend(img, "#0a0d0e", Mask(OW, OH).rect(0, 1560, OW, 1600).get(1))
    # on table: phone + evidence bag
    img, s1 = props.phone(img, 760, 1420, 120, 230, angle=-62, glow=CYAN, glow_amt=0.45)
    META["k02_phone"] = s1
    bag = Mask(OW, OH).poly(props.rot_pts(props.rrect_pts(420, 1430, 260, 170, 10), 420, 1430, 6)).get(1)
    img = blend(img, "#dfe8ea", bag * 0.22, "add")
    img = blend(img, "#cc2a2a", Mask(OW, OH).poly(props.rot_pts(props.rrect_pts(420, 1372, 260, 26, 2), 420, 1430,
                                                                       6)).get(1) * 0.85)
    # foreground agents (backs to camera, cropped)
    a1 = F.silhouette(OW, OH, "suit_front", 120, 1050, 1500, feather=1.2)
    a2 = F.silhouette(OW, OH, "suit_front", 1090, 1000, 1600, feather=1.2)
    img = blend(img, "#010203", np.maximum(a1, a2))
    img = blend(img, "#ffc46b", P.rim(np.maximum(a1, a2), 0.4, -1, 5, 2) * 0.45, "add")
    img = props.haze(img, "#2d4a4f", 0.18, seed=7)
    img = cyber_grade(img, warm=1)
    img = P.finish(img, seed=2)
    save_layer("k02_interrogation", img)


# ----------------------------------------------------------------------------- K03 hand holding phone
def k03():
    bg = P.lin_grad(OW, OH, [(0, "#051a21"), (1, "#010507")])
    bg = props.bokeh(bg, 40, ["#3fe0ff", "#ffb020", "#ff3344", "#1d6f80"], (0, 0, OW, OH), seed=21, rmin=20,
                     rmax=80, alpha=0.22)
    bg = P.blur(bg, 6)
    bg = cyber_grade(bg)
    bg = P.finish(bg, seed=3, ink=0, ht=0.1)
    save_layer("k03_bg", bg)
    # foreground: phone + hand (RGBA)
    fg = np.zeros((OH, OW, 3), np.float32)
    alpha = np.zeros((OH, OW), np.float32)
    cx, cy, w, h = 594, 1000, 620, 1300
    body = Mask(OW, OH).poly(props.rrect_pts(cx, cy, w, h, 70)).get(0.8)
    fg = blend(fg, "#0b0e10", body)
    alpha = np.maximum(alpha, body)
    edge = body - Mask(OW, OH).poly(props.rrect_pts(cx, cy, w - 10, h - 10, 66)).get(0.8)
    fg = blend(fg, "#a8c4cc", edge.clip(0, 1) * 0.5, "add")
    scr = Mask(OW, OH).poly(props.rrect_pts(cx, cy, w * 0.92, h * 0.93, 50)).get(0.6)
    fg = blend(fg, "#020608", scr)
    META["k03_screen"] = {"cx": cx, "cy": cy, "w": w * 0.92, "h": h * 0.93, "angle": 0}
    fg = blend(fg, "#000000", Mask(OW, OH).ellipse(cx, cy - h * 0.445, 12).get(0.5))
    # hand: wide palm rising from the frame bottom, thumb up the left edge, fingertips on the right edge
    hand = Mask(OW, OH)
    hand.poly(F.catmull([(120, 2200), (150, 1880), (230, 1700), (330, 1600), (430, 1590), (560, 1630),
                         (700, 1620), (840, 1560), (930, 1520), (990, 1600), (1010, 1800), (1060, 2200)], True, 12))
    hand.poly(F.catmull([(250, 1760), (232, 1560), (236, 1390), (262, 1300), (300, 1270), (330, 1300),
                         (338, 1420), (350, 1600), (360, 1700)], True, 10))
    for fy in (1170, 1310, 1450):
        hand.poly(F.catmull([(880, fy + 110), (930, fy + 30), (936, fy - 30), (912, fy - 48), (892, fy + 10),
                             (878, fy + 70)], True, 8))
    hm = hand.get(1.0)
    fg = blend(fg, "#0a0807", hm)
    fg = blend(fg, "#3fe0ff", P.rim(hm, -0.6, -1, 6, 2) * 0.55, "add")
    fg = blend(fg, "#ffb020", P.rim(hm, 1, 0.2, 4, 2) * 0.35, "add")
    alpha = np.maximum(alpha, hm)
    fg = P.finish(fg, seed=4, ht=0.12, ink=0.2, vig=0)
    save_layer("k03_fg", fg, alpha)


# ----------------------------------------------------------------------------- K04 back-room handoff
def k04():
    img = P.lin_grad(OW, OH, [(0, "#1a0f08"), (0.5, "#0b0806"), (1, "#030303")])
    # amber neon sign + brick
    yy, xx = np.mgrid[0:OH, 0:OW].astype(np.float32)
    brick = (((yy % 56) < 3) | (((xx + (yy // 56 % 2) * 60) % 120) < 3)).astype(np.float32)
    img = blend(img, "#000000", P.blur(brick, 1) * 0.4 * (yy < 1250))
    neon = Mask(OW, OH).text((594, 300), "OPEN LATE", ("bebas", 150), anchor="mm").get(0)
    img = P.glow(img, ORANGE, neon, 30, 1.6)
    img = blend(img, "#ffd9a0", neon)
    img = props.lamp_pool(img, 594, 900, 900, 700, "#5a3010", 0.5)
    # table
    img[1250:] = P.lin_grad(OW, OH - 1250, [(0, "#1b120c"), (1, "#050302")])
    img = props.table_surface(img, 1250, "#24170e", "#070403", seed=8, grain=0.08, wood=True)
    img = props.lamp_pool(img, 594, 1450, 600, 260, "#ffb020", 0.35)
    img = blend(img, "#ff9a3c", P.rad_mask(OW, OH, 250, 720, 420, 520, 1.6) * 0.5, "add")
    img = blend(img, "#ff9a3c", P.rad_mask(OW, OH, 940, 680, 420, 520, 1.6) * 0.5, "add")
    # two men (left giver, right receiver) seated across, busts
    a = F.silhouette(OW, OH, "bust_front", 250, 640, 900, feather=1)
    b = F.silhouette(OW, OH, "bust_front", 940, 600, 960, feather=1)
    img = blend(img, "#070504", np.maximum(a, b))
    img = blend(img, "#ffb36b", P.rim(a, 1, -0.3, 8, 2) * 1.0 + P.rim(b, -1, -0.3, 8, 2) * 1.0, "add")
    # arm reaching across with phone
    arm = Mask(OW, OH).line([(360, 1080), (520, 1230), (640, 1300)], 70).ellipse(660, 1300, 46, 40).get(1)
    img = blend(img, "#070504", arm)
    img = blend(img, "#ffb36b", P.rim(arm, 0, -1, 5, 2) * 0.25, "add")
    # boxed phones on table
    for i, (bx, by) in enumerate([(300, 1640), (470, 1700), (820, 1650), (960, 1760)]):
        img, _ = props.phone(img, bx, by, 110, 210, angle=-70 + i * 25, glow=CYAN, glow_amt=0.3)
    img, s = props.phone(img, 700, 1290, 120, 230, angle=-30, glow=CYAN, glow_amt=0.6)
    META["k04_phone"] = s
    img = props.haze(img, "#6b4426", 0.3, seed=12)
    img = P.grade(img, shadows="#0b0604", highlights="#ffd9a0", contrast=1.12, sat=1.08, split=0.5)
    img = P.finish(img, seed=5)
    save_layer("k04_backroom", img)


# ----------------------------------------------------------------------------- K05 world map
MAP_BOX = (40, 640, 1148, 1240)  # x0, y0, x1, y1 (equirectangular-ish map area in plate coords)


def lonlat_to_xy(lon, lat):
    x0, y0, x1, y1 = MAP_BOX
    return x0 + (lon + 180) / 360 * (x1 - x0), y0 + (83 - lat) / (83 + 58) * (y1 - y0)


def k05():
    img = P.lin_grad(OW, OH, [(0, "#031117"), (0.5, "#05202a"), (1, "#020a0d")])
    yy, xx = np.mgrid[0:OH, 0:OW].astype(np.float32)
    grid = (((xx % 54) < 1.5) | ((yy % 54) < 1.5)).astype(np.float32)
    img = blend(img, "#0f4450", grid * 0.25)
    gj = json.loads((Path(__file__).resolve().parents[2] / "pipeline/data/ne_110m_countries.geojson").read_text())
    land = Mask(OW, OH)
    border = Mask(OW, OH)
    for f in gj["features"]:
        geom = f["geometry"]
        polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
        for poly in polys:
            ring = [lonlat_to_xy(lo, la) for lo, la in poly[0] if la > -58]
            if len(ring) > 2:
                land.poly(ring)
                border.line(ring + [ring[0]], 1.2)
    lm = land.get(0.5)
    img = blend(img, "#0b3440", lm * 0.95)
    img = P.glow(img, "#1fb6d0", lm, 10, 0.25)
    img = blend(img, "#46e6ff", border.get(0) * 0.55, "add")
    # dot-matrix texture on land
    dots = ((xx % 9 < 2.2) & (yy % 9 < 2.2)).astype(np.float32)
    img = blend(img, "#3fe0ff", dots * lm * 0.12, "add")
    img = props.haze(img, "#0b3a44", 0.2, seed=13)
    img = cyber_grade(img)
    img = P.finish(img, seed=6, ink=0, ht=0)
    save_layer("k05_worldmap", img)


# ----------------------------------------------------------------------------- K06 server corridor
def k06():
    img = P.lin_grad(OW, OH, [(0, "#020b10"), (0.5, "#04161d"), (1, "#010406")])
    img = props.server_racks(img, (594, 1000), n=8, top=-60, bottom=2200, seed=31, color="#173039")
    img = blend(img, "#3fe0ff", P.rad_mask(OW, OH, 594, 1000, 700, 1100, 1.2) * 0.12, "add")
    # floor reflection + far glow
    img = P.glow(img, "#3fe0ff", P.rad_mask(OW, OH, 594, 1000, 160, 260, 2), 60, 0.9)
    img = blend(img, "#000000", Mask(OW, OH).rect(0, 1820, OW, OH).get(30) * 0.5)
    img = props.haze(img, "#0d4554", 0.25, seed=14)
    img = cyber_grade(img)
    img = P.finish(img, seed=7, ht=0.15, ink=0.2)
    save_layer("k06_servers", img)


# ----------------------------------------------------------------------------- K07 analysts + monitor wall
MON_RECTS = []


def k07():
    img = P.lin_grad(OW, OH, [(0, "#020a0d"), (1, "#010406")])
    MON_RECTS.clear()
    cols, rows = 3, 4
    mx0, my0, mw, mh, gap = 70, 240, 330, 220, 22
    for r in range(rows):
        for c in range(cols):
            x0 = mx0 + c * (mw + gap)
            y0 = my0 + r * (mh + gap)
            img, rect = props.monitor(img, x0, y0, x0 + mw, y0 + mh, glow_amt=0.22)
            MON_RECTS.append(rect)
    META["k07_monitors"] = MON_RECTS
    img = props.lamp_pool(img, 594, 900, 900, 700, "#0f5a6a", 0.4)
    # desks
    img = blend(img, "#030709", Mask(OW, OH).rect(0, 1420, OW, OH).get(2))
    img = blend(img, "#3fe0ff", Mask(OW, OH).rect(0, 1418, OW, 1424).get(2) * 0.3, "add")
    # analysts (backs) with headsets
    for cx, top, hgt in ((250, 1120, 900), (640, 1080, 960), (1010, 1150, 880)):
        m = F.silhouette(OW, OH, "headset_back", cx, top, hgt, feather=1)
        img = blend(img, "#010304", m)
        img = blend(img, "#5ff0ff", P.rim(m, 0, -1, 5, 2) * 0.7, "add")
        hs = Mask(OW, OH).line(F.catmull([(cx - hgt * 0.1, top + hgt * 0.1), (cx, top - hgt * 0.015),
                                          (cx + hgt * 0.1, top + hgt * 0.1)], False, 10), hgt * 0.018).get(0.5)
        img = blend(img, "#1a2a2e", hs)
    img = props.haze(img, "#0b3a44", 0.2, seed=15)
    img = cyber_grade(img)
    img = P.finish(img, seed=8, ht=0.15, ink=0.2)
    save_layer("k07_analysts", img)


# ----------------------------------------------------------------------------- K08a raid door
def k08a():
    img = P.lin_grad(OW, OH, [(0, "#05101a"), (1, "#010306")])
    # corridor walls perspective
    vp = (594, 860)
    walls = Mask(OW, OH).poly([(0, 0), (380, 560), (380, 1180), (0, OH)]).poly(
        [(OW, 0), (810, 560), (810, 1180), (OW, OH)]).get(1)
    img = blend(img, "#0a1a24", walls)
    # apartment door at end with light under it
    img = blend(img, "#1c1410", Mask(OW, OH).rect(430, 600, 760, 1180).get(1))
    img = blend(img, "#000000", Mask(OW, OH).rect(445, 615, 745, 1170).get(0.5) * 0.35)
    img = P.glow(img, "#ffb020", Mask(OW, OH).rect(440, 1172, 750, 1182).get(1), 25, 1.4)
    img = blend(img, "#cfa060", Mask(OW, OH).ellipse(720, 900, 12).get(1))  # handle
    img = blend(img, "#000000", Mask(OW, OH).rect(380, 1180, 810, OH).poly([(0, OH), (380, 1180), (810, 1180),
                                                                            (OW, OH)]).get(1) * 0.6)
    # red / blue strobe wash on walls
    img = blend(img, "#ff2840", P.rad_mask(OW, OH, 60, 900, 520, 1200, 1.6) * 0.45, "add")
    img = blend(img, "#2a6bff", P.rad_mask(OW, OH, 1140, 820, 520, 1200, 1.6) * 0.45, "add")
    # flashlight beams converging on door
    for apex, ang in (((180, 1500), -52), ((1000, 1520), -128), ((420, 1650), -72)):
        img = blend(img, "#dff6ff", P.light_cone(OW, OH, apex, ang, 14, 1100, soft=18) * 0.35, "add")
    # tactical officers stacked (foreground)
    for cx, top, hgt, flip in ((160, 1060, 1100, False), (1020, 1000, 1160, True), (390, 1250, 900, False)):
        m = F.silhouette(OW, OH, "tactical", cx, top, hgt, flip=flip, feather=1, extra=F.rifle)
        img = blend(img, "#020304", m)
        img = blend(img, "#ff5a6a" if not flip else "#5a8aff", P.rim(m, 1 if not flip else -1, -0.3, 6, 2) * 0.8,
                    "add")
    img = props.haze(img, "#2a3a55", 0.3, seed=16)
    img = P.grade(img, shadows="#04101a", highlights="#ffe6c8", contrast=1.15, sat=1.1, split=0.5)
    img = P.finish(img, seed=9)
    save_layer("k08a_raid", img)


# ----------------------------------------------------------------------------- K08b evidence table
def k08b():
    img = P.lin_grad(OW, OH, [(0, "#081419"), (1, "#020607")])
    img = blend(img, "#0e1e24", Mask(OW, OH).rect(0, 0, OW, 760).get(1) * 0.6)
    # wall chart: "EVIDENCE"
    img = props.table_surface(img, 760, "#1a2328", "#060a0c", seed=21, grain=0.05)
    img = props.lamp_pool(img, 594, 1250, 760, 520, "#d8f6ff", 0.35)
    img = props.brick_pile(img, 560, 1060, 4, 4, 230, 150, seed=4)
    # cash bundles
    rng = np.random.default_rng(5)
    for i in range(10):
        x, y = 150 + (i % 5) * 180 + rng.normal(0, 8), 1520 + (i // 5) * 110
        m = Mask(OW, OH).poly(props.rot_pts(props.rrect_pts(x, y, 170, 80, 5), x, y, rng.normal(0, 6))).get(0.8)
        img = blend(img, "#000000", P.blur(m, 10) * 0.6)
        img = blend(img, "#5b7a52", m)
        img = blend(img, "#e9e4c8", Mask(OW, OH).poly(props.rot_pts(props.rrect_pts(x, y, 36, 80, 2), x, y, 0)).get(
            0.8) * m * 0.8)
    # pistols (simple silhouettes)
    for (gx, gy, ang) in ((330, 1800, 12), (760, 1840, -20)):
        g = Mask(OW, OH).poly(props.rot_pts([(gx - 120, gy - 26), (gx + 110, gy - 26), (gx + 110, gy + 4),
                                             (gx - 40, gy + 4), (gx - 60, gy + 90), (gx - 110, gy + 86),
                                             (gx - 90, gy + 4), (gx - 120, gy + 4)], gx, gy, ang)).get(0.8)
        img = blend(img, "#000000", P.blur(g, 10) * 0.6)
        img = blend(img, "#22272a", g)
        img = blend(img, "#9fb4bd", P.rim(g, 0, -1, 3, 1) * 0.6, "add")
    # evidence-bagged ANOM phones
    for (px, py, ang) in ((980, 1640, 20), (1050, 1460, -15)):
        img, _ = props.phone(img, px, py, 110, 220, angle=ang, glow=CYAN, glow_amt=0.25)
        bag = Mask(OW, OH).poly(props.rot_pts(props.rrect_pts(px, py, 170, 280, 8), px, py, ang)).get(1)
        img = blend(img, "#e8f2f4", bag * 0.12, "add")
        img = blend(img, "#cc2a2a", Mask(OW, OH).poly(props.rot_pts(props.rrect_pts(px, py - 128, 170, 22, 2), px,
                                                                           py, ang)).get(1) * 0.85)
    img = P.grade(img, shadows="#04141a", highlights="#ffffff", contrast=1.12, sat=1.0, split=0.45)
    img = P.finish(img, seed=10)
    save_layer("k08b_evidence", img)


# ----------------------------------------------------------------------------- K09 closing: phone in evidence bag
def k09():
    img = P.lin_grad(OW, OH, [(0, "#0a1c22"), (1, "#020608")])
    img = props.table_surface(img, 0, "#141c20", "#050809", seed=31, grain=0.05)
    yy, xx = np.mgrid[0:OH, 0:OW].astype(np.float32)
    img = blend(img, "#000000", (np.sin(xx * 0.06) * 0.5 + 0.5) * 0.08)  # brushed steel
    img = props.lamp_pool(img, 594, 1050, 700, 700, "#1f6f7d", 0.55)
    img, scr = props.phone(img, 594, 1020, 420, 870, angle=-4, glow=CYAN, glow_amt=0.6)
    META["k09_screen"] = scr
    bag = Mask(OW, OH).poly(props.rot_pts(props.rrect_pts(594, 1060, 600, 1120, 14), 594, 1060, -4)).get(1.5)
    img = blend(img, "#e8f2f4", bag * 0.07, "add")
    img = blend(img, "#ffffff", P.rim(bag, -1, -1, 4, 2) * 0.25, "add")
    # red evidence seal strip at top of bag
    strip = Mask(OW, OH).poly(props.rot_pts(props.rrect_pts(594, 520, 600, 60, 4), 594, 1060, -4)).get(1)
    img = blend(img, "#b3121b", strip * 0.95)
    st = Mask(OW, OH).text((594, 500), "EVIDENCE", ("anton", 40), anchor="mm").get(0)
    img = blend(img, "#ffe6e0", st * 0.9)
    img = props.haze(img, "#0b3a44", 0.18, seed=17)
    img = cyber_grade(img)
    img = P.finish(img, seed=11, ht=0.15, ink=0.2)
    save_layer("k09_evidence_phone", img)


ALL = [k01, k02, k03, k04, k05, k06, k07, k08a, k08b, k09]

if __name__ == "__main__":
    only = sys.argv[1:]
    for fn in ALL:
        if not only or fn.__name__ in only:
            print("painting", fn.__name__)
            fn()
    mp = OUT / "meta.json"
    old = json.loads(mp.read_text()) if mp.exists() else {}
    old.update(META)
    mp.write_text(json.dumps(old, indent=1, default=float))
