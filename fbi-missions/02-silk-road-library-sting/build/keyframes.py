"""Video 2 — Silk Road library sting keyframe plates, painted procedurally (no AI image generation).

Palette (claustrophobic neo-noir): tungsten #ffb56b, dark wood #2a160c / #120804, laptop glow #cfeaff,
tension red #ff2a2a. Plates at 1188x2112 (1.1x overscan).
"""
from __future__ import annotations

import json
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
TUNG, WOOD_D, WOOD, GLOW, RED = "#ffb56b", "#120804", "#2a160c", "#cfeaff", "#ff2a2a"
META = {}


def noir_grade(img, red=0.0):
    return P.grade(img, shadows="#120804", highlights="#ffe2b8", contrast=1.14, sat=1.05, split=0.55)


def save_layer(name, rgb, alpha=None):
    P.save(rgb, OUT / f"{name}.png", alpha)


def shelves(img, x0, x1, y0, y1, rows=7, seed=1, light=0.9, depth_shade=1.0):
    """Wooden bookshelf with procedurally varied book spines."""
    H_, W_ = img.shape[:2]
    rng = np.random.default_rng(seed)
    img = blend(img, C("#1c0e06") * depth_shade, Mask(W_, H_).rect(x0, y0, x1, y1).get(0.5))
    rh = (y1 - y0) / rows
    spine_cols = ["#5a1a12", "#2f3a2a", "#6b4a1e", "#1f2a3a", "#7a6a50", "#3a1f2a", "#8a5a2a", "#22302a",
                  "#4a3a2a", "#9a7a4a", "#2a2a2a", "#6a2a1a"]
    for r in range(rows):
        sy0 = y0 + r * rh + 10
        sy1 = y0 + (r + 1) * rh - 14
        x = x0 + 12
        m_list = {}
        while x < x1 - 20:
            bw = rng.uniform(10, 34)
            bh = (sy1 - sy0) * rng.uniform(0.7, 1.0)
            col = spine_cols[rng.integers(0, len(spine_cols))]
            lean = rng.random() < 0.06
            pts = [(x, sy1), (x + bw, sy1), (x + bw, sy1 - bh), (x, sy1 - bh)]
            if lean:
                pts = [(x, sy1), (x + bw, sy1), (x + bw + 18, sy1 - bh), (x + 18, sy1 - bh)]
            m_list.setdefault(col, Mask(W_, H_)).poly(pts)
            x += bw + rng.uniform(0, 3) + (18 if lean else 0)
            if rng.random() < 0.03:
                x += rng.uniform(30, 90)
        for col, m in m_list.items():
            mm = m.get(0.5)
            img = blend(img, C(col) * rng.uniform(0.7, 1.05) * depth_shade, mm)
        # shelf board
        img = blend(img, C("#3a2212") * depth_shade, Mask(W_, H_).rect(x0, sy1, x1, sy1 + 14).get(0.5))
        img = blend(img, C(TUNG), Mask(W_, H_).rect(x0, sy1, x1, sy1 + 3).get(0.5) * 0.25 * light, "add")
        img = blend(img, "#000000", Mask(W_, H_).rect(x0, sy0 - 10, x1, sy0 + 30).get(14) * 0.45)
    return img


# ----------------------------------------------------------------------------- K01 laptop on the reading table
def k01():
    img = P.lin_grad(OW, OH, [(0, "#1a0d06"), (1, "#060302")])
    img = shelves(img, -20, OW + 20, 0, 1100, rows=6, seed=2, depth_shade=0.6)
    img = P.blur(img, 5)
    img = props.lamp_pool(img, 250, 700, 600, 500, "#ff9a40", 0.35)
    img = props.table_surface(img, 1100, "#3a2010", "#0c0603", seed=5, grain=0.1, wood=True)
    img = blend(img, TUNG, Mask(OW, OH).rect(0, 1096, OW, 1102).get(2) * 0.35, "add")
    # desk lamp (left)
    lamp = Mask(OW, OH).poly([(150, 760), (330, 760), (290, 690), (190, 690)]).line([(240, 760), (300, 1060)], 12) \
        .ellipse(300, 1090, 70, 16).get(0.8)
    img = blend(img, "#0e0805", lamp)
    img = blend(img, "#ffd9a0", P.light_cone(OW, OH, (240, 760), 75, 70, 900, 40) * 0.35, "add")
    img = P.glow(img, "#ffd9a0", Mask(OW, OH).ellipse(240, 762, 80, 10).get(2), 30, 1.3)
    img, scr = props.laptop_open(img, 650, 1560, 640, 420, tilt=0.05, body="#9aa0a6", glow=GLOW, glow_amt=0.6)
    META["k01_screen"] = scr
    img = props.haze(img, "#5a3018", 0.18, seed=3)
    img = noir_grade(img)
    img = P.finish(img, seed=1)
    save_layer("k01_laptop_table", img)


# ----------------------------------------------------------------------------- K02 over-the-shoulder
def k02():
    img = P.lin_grad(OW, OH, [(0, "#140a05"), (1, "#050302")])
    img = shelves(img, 600, OW + 30, 0, 1150, rows=6, seed=4, depth_shade=0.5)
    img = P.blur(img, 7)
    img = props.lamp_pool(img, 900, 500, 500, 500, "#ff9a40", 0.3)
    img = props.table_surface(img, 1150, "#2c180c", "#0a0503", seed=7, grain=0.1, wood=True)
    img, scr = props.laptop_open(img, 700, 1500, 760, 520, tilt=0.04, body="#8c9298", glow=GLOW, glow_amt=0.7)
    META["k02_screen"] = scr
    ross = F.silhouette(OW, OH, "seated_back", 170, 1000, 1300, feather=1.2, extra=F.curly_hair)
    img = blend(img, "#070403", ross)
    img = blend(img, "#cfeaff", P.rim(ross, 1, -0.2, 7, 2) * 0.55, "add")
    img = blend(img, TUNG, P.rim(ross, -0.3, -1, 5, 2) * 0.35, "add")
    img = props.haze(img, "#5a3018", 0.15, seed=8)
    img = noir_grade(img)
    img = P.finish(img, seed=2)
    save_layer("k02_over_shoulder", img)


# ----------------------------------------------------------------------------- K03 evidence board
def k03():
    img = P.lin_grad(OW, OH, [(0, "#3a2414"), (1, "#120a05")])
    cork = P.fbm(OW, OH, 6, 3, 11)
    img = img * (0.85 + 0.3 * cork[..., None])
    img = props.lamp_pool(img, 594, 900, 800, 900, "#ffb56b", 0.35)
    rng = np.random.default_rng(3)
    pins = []
    cards = [(160, 300, 330, 230, -4), (720, 260, 320, 240, 5), (420, 640, 360, 470, -2), (130, 1180, 300, 220, 6),
             (800, 1140, 300, 260, -6), (480, 1420, 260, 200, 3)]
    for (x, y, w, h, a) in cards:
        cx, cy = x + w / 2, y + h / 2
        pts = props.rot_pts([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], cx, cy, a)
        img = blend(img, "#000000", Mask(OW, OH).poly([(px + 10, py + 14) for px, py in pts]).get(10) * 0.55)
        img = blend(img, "#e6dcc2", Mask(OW, OH).poly(pts).get(0.6))
        # typed lines
        for i in range(int(h / 34) - 1):
            lp = props.rot_pts([(x + 24, y + 40 + i * 30), (x + w - 24 - rng.uniform(0, 80), y + 40 + i * 30)], cx,
                               cy, a)
            img = blend(img, "#2a2620", Mask(OW, OH).line(lp, 5).get(0.5) * 0.55)
        pin = props.rot_pts([(x + w / 2, y + 14)], cx, cy, a)[0]
        pins.append(pin)
    # silhouette mugshot card (centre)
    x, y, w, h = 420, 640, 360, 470
    head = F.silhouette(OW, OH, "bust_front", x + w / 2, y + 90, 500, feather=1, extra=F.curly_hair)
    clip = Mask(OW, OH).poly(props.rot_pts([(x + 30, y + 60), (x + w - 30, y + 60), (x + w - 30, y + h - 30),
                                            (x + 30, y + h - 30)], x + w / 2, y + h / 2, -2)).get(0.5)
    img = blend(img, "#1a1410", head * clip)
    # red string between pins
    order = [0, 2, 1, 2, 3, 2, 4, 5]
    for a_, b_ in zip(order, order[1:]):
        img = blend(img, "#c01818", Mask(OW, OH).line([pins[a_], pins[b_]], 4).get(0.5))
    for p in pins:
        img = blend(img, "#e02020", Mask(OW, OH).ellipse(p[0], p[1], 12).get(0.5))
        img = blend(img, "#ffffff", Mask(OW, OH).ellipse(p[0] - 3, p[1] - 3, 4).get(0.5) * 0.6, "add")
    img = noir_grade(img)
    img = P.finish(img, seed=3)
    save_layer("k03_evidence_board", img)


# ----------------------------------------------------------------------------- K04 library wide
def k04():
    img = P.lin_grad(OW, OH, [(0, "#2a1608"), (1, "#0a0503")])
    # tall window right with afternoon light
    img = blend(img, "#ffdca0", Mask(OW, OH).rect(760, 180, 1150, 1240).get(2) * 0.85)
    for x in (880, 1010):
        img = blend(img, "#3a2010", Mask(OW, OH).rect(x, 180, x + 14, 1240).get(1))
    for y in (560, 900):
        img = blend(img, "#3a2010", Mask(OW, OH).rect(760, y, 1150, y + 14).get(1))
    img = P.glow(img, "#ffcf80", Mask(OW, OH).rect(760, 180, 1150, 1240).get(2), 60, 0.7)
    # light shafts across floor
    for i, x in enumerate((780, 900, 1020)):
        shaft = Mask(OW, OH).poly([(x, 1240), (x + 110, 1240), (x - 380, 2112), (x - 600, 2112)]).get(30)
        img = blend(img, "#ffc070", shaft * 0.16, "add")
    # shelves left receding
    img = shelves(img, 0, 640, 120, 1300, rows=8, seed=6, depth_shade=0.8)
    img = shelves(img, 0, 300, 300, 1500, rows=8, seed=7, depth_shade=1.0)
    # aisle-end sign
    sign = Mask(OW, OH).rect(300, 560, 640, 660).get(0.6)
    img = blend(img, "#e8dcc0", sign)
    img = blend(img, "#1a1410", Mask(OW, OH).text((470, 610), "SCIENCE FICTION", ("oswald", 40), anchor="mm").get(0))
    # floor
    img[1300:] = img[1300:] * 0.6 + P.lin_grad(OW, OH - 1300, [(0, "#3a2010"), (1, "#0a0503")]) * 0.4
    # reading table with Ross (small, by window)
    img = blend(img, "#2a160c", Mask(OW, OH).poly([(520, 1500), (1120, 1500), (1188, 1620), (470, 1620)]).get(0.6))
    img = blend(img, "#120804", Mask(OW, OH).rect(500, 1620, 530, 1900).rect(1120, 1620, 1150, 1900).get(0.6))
    ross = F.silhouette(OW, OH, "seated_back", 820, 1250, 420, feather=0.8, extra=F.curly_hair)
    img = blend(img, "#080403", ross)
    img = blend(img, "#ffd9a0", P.rim(ross, 1, -0.3, 4, 1.5) * 0.8, "add")
    img = P.glow(img, GLOW, Mask(OW, OH).ellipse(820, 1440, 120, 40).get(6), 40, 0.4)
    img = props.haze(img, "#8a5a2a", 0.22, seed=9)
    img = P.blend(img, "#ffd9a0", P.dust(OW, OH, 220, 4, (1, 3), 0.6) * P.rad_mask(OW, OH, 950, 900, 600, 900, 1),
                  "add")
    img = noir_grade(img)
    img = P.finish(img, seed=4)
    save_layer("k04_library_wide", img)
    META["k04_ross"] = [820, 1380]


# ----------------------------------------------------------------------------- K05 typing hands (undercover chat)
def k05():
    img = P.lin_grad(OW, OH, [(0, "#0a0605"), (1, "#030202")])
    img = props.bokeh(img, 26, ["#ffb56b", "#cfeaff", "#ff8a40"], (0, 0, OW, 900), seed=5, rmin=20, rmax=70,
                      alpha=0.2)
    img, scr = props.laptop_open(img, 594, 1300, 900, 640, tilt=0.03, body="#2a2c30", glow=GLOW, glow_amt=0.6)
    META["k05_screen"] = scr
    deck = Mask(OW, OH).poly([(100, 1300), (1088, 1300), (1188, 1700), (0, 1700)]).get(1)
    img = blend(img, "#3a3e44", deck)
    keys = Mask(OW, OH)
    for r in range(5):
        for c in range(14):
            x = 150 + c * 64 + r * 6
            y = 1340 + r * 62
            keys.rect(x, y, x + 52, y + 48, r=6)
    img = blend(img, "#15171a", keys.get(0.5) * deck)
    img = blend(img, GLOW, P.rad_mask(OW, OH, 594, 1350, 700, 300, 1.4) * deck * 0.35, "add")
    # keyboard deck glow + hands
    hands = Mask(OW, OH)
    for s in (-1, 1):
        cx = 594 + s * 230
        hands.poly(F.catmull([(cx - 160 * s, 2112), (cx - 140 * s, 1700), (cx - 40 * s, 1480), (cx + 30 * s, 1420),
                              (cx + 120 * s, 1440), (cx + 150 * s, 1520), (cx + 90 * s, 1700), (cx + 60 * s, 2112)],
                             True, 10))
    hm = hands.get(1)
    img = blend(img, "#0a0605", hm)
    img = blend(img, GLOW, P.rim(hm, 0, -1, 8, 2) * 1.0, "add")
    img = blend(img, TUNG, P.rim(hm, 1, 0, 5, 2) * 0.4, "add")
    img = noir_grade(img)
    img = P.finish(img, seed=5)
    save_layer("k05_typing", img)


# ----------------------------------------------------------------------------- K06 the staged fight
def k06():
    img = P.lin_grad(OW, OH, [(0, "#1c0e06"), (1, "#060302")])
    img = shelves(img, -20, OW + 20, 0, 1250, rows=7, seed=10, depth_shade=0.55)
    img = P.blur(img, 4)
    img = blend(img, RED, P.rad_mask(OW, OH, 594, 650, 700, 700, 1.4) * 0.35, "add")
    # arguing couple behind Ross (mid-ground)
    man = F.silhouette(OW, OH, "coat_front", 330, 330, 1050, feather=1)
    wom = F.silhouette(OW, OH, "woman_stand", 860, 380, 980, feather=1, flip=True)
    arm = Mask(OW, OH).line([(905, 560), (760, 520), (690, 470)], 34).ellipse(690, 468, 22).get(1)  # pointing
    arm2 = Mask(OW, OH).line([(270, 520), (200, 420), (170, 330)], 36).ellipse(170, 325, 22).get(1)  # raised
    couple = np.maximum(man, wom)
    img = blend(img, "#0b0504", couple)
    img = blend(img, "#ff4a3a", P.rim(couple, 0, -1, 6, 2) * 0.8, "add")
    # table + laptop lid back (Ross faces camera)
    img = props.table_surface(img, 1500, "#3a2010", "#0c0603", seed=11, grain=0.1, wood=True)
    lid = Mask(OW, OH).poly([(300, 1500), (900, 1500), (870, 1120), (330, 1120)]).get(0.8)
    img = blend(img, "#4e5359", lid)
    img = blend(img, "#9aa3ab", P.rad_mask(OW, OH, 600, 1250, 260, 120, 1.5) * lid * 0.5, "add")
    img = blend(img, "#ffffff", P.rim(lid, 0, -1, 4, 1.5) * 0.3, "add")
    img = P.glow(img, GLOW, Mask(OW, OH).rect(330, 1120, 870, 1130).get(2), 40, 0.5)
    # Ross head/shoulders above lid, face in shadow, lit by screen from below
    ross = F.silhouette(OW, OH, "bust_front", 600, 820, 760, feather=1, extra=F.curly_hair)
    ross = ross * (1 - lid)
    img = blend(img, "#0d0806", ross)
    img = blend(img, GLOW, P.rim(ross, 0, 1, 6, 2) * 0.55, "add")
    img = props.haze(img, "#5a2018", 0.2, seed=12)
    img = noir_grade(img)
    img = P.finish(img, seed=6)
    save_layer("k06_fight", img)


# ----------------------------------------------------------------------------- K07 the grab (motion-blurred)
def k07():
    img = P.lin_grad(OW, OH, [(0, "#1a0d06"), (1, "#060302")])
    img = props.table_surface(img, 700, "#3a2010", "#0c0603", seed=13, grain=0.12, wood=True)
    img = blend(img, RED, P.rad_mask(OW, OH, 594, 500, 900, 500, 1.3) * 0.3, "add")
    lap = np.zeros_like(img)
    lap, scr = props.laptop_open(lap, 760, 1500, 620, 420, tilt=0.06, body="#9aa0a6", glow=GLOW, glow_amt=0.6,
                                 screen="#dfefff")
    lm = (lap.max(axis=2) > 0.02).astype(np.float32)
    # horizontal motion smear
    k = np.zeros((1, 90), np.float32)
    k[0, :] = 1 / 90
    import cv2
    smear = cv2.filter2D(lap, -1, k)
    sm = cv2.filter2D(lm, -1, k)
    img = img * (1 - sm[..., None]) + smear
    img = img * (1 - lm[..., None] * 0.6) + lap * lm[..., None] * 0.6
    # grabbing hand on the lid (right) + Ross's hand reaching (left)
    hand = Mask(OW, OH)
    hand.poly(F.catmull([(1188, 1000), (1060, 1040), (980, 1080), (950, 1130), (990, 1170), (1080, 1160),
                         (1188, 1150)], True, 10))
    for fy in (1090, 1120, 1150):
        hand.poly(F.catmull([(1000, fy - 18), (930, fy - 6), (920, fy + 8), (1000, fy + 14)], True, 6))
    reach = Mask(OW, OH).poly(F.catmull([(0, 1700), (120, 1640), (260, 1600), (330, 1620), (300, 1680),
                                         (140, 1760), (0, 1800)], True, 10)).get(1)
    hm = np.maximum(hand.get(1), reach)
    img = blend(img, "#0a0605", hm)
    img = blend(img, "#ffb56b", P.rim(hm, 0, -1, 5, 2) * 0.6, "add")
    img = noir_grade(img)
    img = P.finish(img, seed=7)
    save_layer("k07_grab", img)


# ----------------------------------------------------------------------------- K08 screen + BlackBerry
def k08():
    img = P.lin_grad(OW, OH, [(0, "#0e0705"), (1, "#030202")])
    img, scr = props.laptop_open(img, 594, 1420, 1060, 760, tilt=0.03, body="#9aa0a6", glow=GLOW, glow_amt=0.55)
    META["k08_screen"] = scr
    # hand holding BlackBerry (foreground right-bottom)
    bb = Mask(OW, OH).poly(props.rot_pts(props.rrect_pts(860, 1660, 300, 460, 30), 860, 1660, -12)).get(0.8)
    img = blend(img, "#0b0b0c", bb)
    img = blend(img, "#cfd6da", P.rim(bb, -1, -1, 4, 1.5) * 0.45, "add")
    bscr = Mask(OW, OH).poly(props.rot_pts(props.rrect_pts(845, 1580, 230, 170, 6), 860, 1660, -12)).get(0.6)
    img = blend(img, "#8fd0ff", bscr * 0.85)
    keys = Mask(OW, OH)
    rng = np.random.default_rng(2)
    for r in range(4):
        for c in range(5):
            x, y = 770 + c * 44, 1700 + r * 34
            keys.ellipse(x, y, 14, 9)
    km = keys.get(0.5)
    import cv2
    M = cv2.getRotationMatrix2D((860, 1660), 12, 1.0)
    km = cv2.warpAffine(km, M, (OW, OH))
    img = blend(img, "#3a3d40", km * bb)
    hand = Mask(OW, OH).poly(F.catmull([(1188, 1500), (1040, 1560), (990, 1700), (1000, 1860), (1080, 1960),
                                        (1188, 2000)], True, 10)).poly(
        F.catmull([(700, 2112), (720, 1880), (800, 1850), (900, 1900), (1000, 2112)], True, 10)).get(1)
    img = blend(img, "#0a0605", hand)
    img = blend(img, GLOW, P.rim(hand, -0.5, -1, 5, 2) * 0.5, "add")
    META["k08_bb"] = [845, 1580]
    img = noir_grade(img)
    img = P.finish(img, seed=8)
    save_layer("k08_screen_bb", img)


# ----------------------------------------------------------------------------- K09 empty table aftermath
def k09():
    img = P.lin_grad(OW, OH, [(0, "#22120a"), (1, "#050302")])
    img = shelves(img, -20, OW + 20, 0, 1050, rows=6, seed=14, depth_shade=0.5)
    img = P.blur(img, 5)
    img = blend(img, "#4a6a9a", P.rad_mask(OW, OH, 1000, 400, 600, 600, 1.4) * 0.25, "add")  # dusk window
    img = props.table_surface(img, 1150, "#3a2010", "#0c0603", seed=15, grain=0.1, wood=True)
    img = props.lamp_pool(img, 594, 1350, 600, 260, "#ffb56b", 0.35)
    # paperback books on table
    for i, (x, y, a, col) in enumerate([(700, 1300, -8, "#6a2a1a"), (760, 1270, 6, "#1f3a5a"), (420, 1330, 14,
                                                                                               "#8a6a2a")]):
        m = Mask(OW, OH).poly(props.rot_pts(props.rrect_pts(x, y, 220, 150, 4), x, y, a)).get(0.6)
        img = blend(img, "#000000", P.blur(m, 10) * 0.6)
        img = blend(img, col, m)
    # outline of where the laptop was (dust-free rectangle)
    img = blend(img, "#ffffff", Mask(OW, OH).rect(500, 1180, 900, 1250).get(4) * 0.04, "add")
    img = props.haze(img, "#5a3018", 0.16, seed=16)
    img = noir_grade(img)
    img = P.finish(img, seed=9)
    save_layer("k09_empty_table", img)


ALL = [k01, k02, k03, k04, k05, k06, k07, k08, k09]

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
