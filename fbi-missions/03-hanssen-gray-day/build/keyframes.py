"""Video 3 — Hanssen / Gray Day keyframe plates, painted procedurally (no AI image generation).

Palette (Cold-War rain): slate blue #1c2a38, wet asphalt #0b1015, office tungsten #ffb56b,
classified red #e0222a, signal-tape white #f4f1e8. Plates at 1188x2112 (1.1x overscan).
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
SLATE, ASPH, TUNG, RED, TAPE = "#1c2a38", "#0b1015", "#ffb56b", "#e0222a", "#f4f1e8"
META = {}


def rain_grade(img):
    return P.grade(img, shadows="#0a1622", highlights="#ffe0b8", contrast=1.14, sat=1.05, split=0.55)


def save_layer(name, rgb, alpha=None):
    P.save(rgb, OUT / f"{name}.png", alpha)


def rain(img, n=1100, seed=5, alpha=0.32, color="#b8cde0"):
    return blend(img, color, P.rain_streaks(OW, OH, n, seed, 80, (40, 120), alpha, 1.6), "add")


def trees(img, seed=1, n=14, y_ground=1500, color="#0a1016", depth=(0.4, 1.0), sky_holes=True):
    """Bare winter woods: trunks + branch strokes + fBm canopy darkness."""
    rng = np.random.default_rng(seed)
    order = sorted(range(n), key=lambda i: rng.random())
    for i in order:
        d = rng.uniform(*depth)
        x = rng.uniform(-60, OW + 60)
        w = 14 + 46 * d
        top = -50
        bot = y_ground + 60 * d
        lean = rng.uniform(-30, 30)
        m = Mask(OW, OH).poly([(x - w / 2, bot), (x + w / 2, bot), (x + lean + w * 0.25, top), (x + lean - w * 0.25, top)])
        for _ in range(int(6 + 8 * d)):
            by = rng.uniform(150, bot - 400)
            bx = x + lean * (1 - by / bot)
            L = rng.uniform(120, 380) * d
            side = rng.choice([-1, 1])
            m.line([(bx, by), (bx + side * L, by - L * rng.uniform(0.4, 0.9))], max(2, w * 0.18))
        col = C(color) * (0.6 + 0.5 * (1 - d)) + C(SLATE) * 0.35 * (1 - d)
        img = blend(img, col, m.get(1.2 if d > 0.6 else 3))
    return img


def wood_texture(w, h, seed, base="#5a4030", dark="#2a1a10", vertical=False):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    n = P.fbm(w, h, 200, 3, seed)
    if vertical:
        rings = np.sin(xx * 0.09 + n * 5 + np.sin(yy * 0.004) * 2) * 0.5 + 0.5
    else:
        rings = np.sin((yy * 0.05 + n * 4 + xx * 0.002) * 2.0) * 0.5 + 0.5
    a, b = C(base), C(dark)
    return a * rings[..., None] + b * (1 - rings[..., None])


def paste_rect(img, tex, x0, y0):
    h, w = tex.shape[:2]
    x1, y1 = min(OW, x0 + w), min(OH, y0 + h)
    img[y0:y1, x0:x1] = tex[: y1 - y0, : x1 - x0]
    return img


# ----------------------------------------------------------------------------- K01 Foxstone Park sign at dusk
def park_sign(img, cx, cy, w, h, seed=3, scale=1.0):
    """Wooden park sign on two posts; returns img, tape point (on left post)."""
    post_w = 34 * scale
    post_h = h * 2.1
    for px in (cx - w * 0.38, cx + w * 0.38):
        m = Mask(OW, OH).rect(px - post_w / 2, cy - h * 0.6, px + post_w / 2, cy + post_h).get(0.8)
        img = blend(img, "#2a1c12", m)
        img = blend(img, TUNG, P.rim(m, -1, 0, 4, 1.5) * 0.25, "add")
    board = Mask(OW, OH).rect(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, r=10 * scale).get(0.8)
    tex = wood_texture(OW, OH, seed, "#6a4a32", "#3a2618")
    img = img * (1 - board[..., None]) + tex * board[..., None]
    inner = Mask(OW, OH).rect(cx - w / 2 + 16 * scale, cy - h / 2 + 16 * scale, cx + w / 2 - 16 * scale,
                              cy + h / 2 - 16 * scale, r=6 * scale).get(1)
    img = blend(img, "#000000", (board - inner).clip(0, 1) * 0.35)
    txt = Mask(OW, OH).text((cx, cy - h * 0.12), "FOXSTONE", P.font("serif", int(h * 0.34)), anchor="mm") \
        .text((cx, cy + h * 0.25), "PARK", P.font("serif", int(h * 0.26)), anchor="mm").get(0.6)
    img = blend(img, "#e8d8b0", txt * 0.85)
    img = blend(img, "#9ab4c8", P.rim(board, 0, -1, 5, 2) * 0.4, "add")  # wet top edge
    return img, (cx - w * 0.38, cy + h * 0.5 + 60)


def k01():
    img = P.lin_grad(OW, OH, [(0, "#2a3a4c"), (0.55, "#141e28"), (1, "#06090c")])
    img = blend(img, "#5a6a7a", P.rad_mask(OW, OH, 700, 500, 700, 500) * 0.35, "screen")
    img = trees(img, seed=2, n=12, depth=(0.2, 0.55), color="#18222c")
    img = props.haze(img, "#3a4a5a", 0.35, seed=4)
    img = trees(img, seed=3, n=8, depth=(0.6, 1.0))
    # wet ground / path
    img = props.table_surface(img, 1500, "#1a232c", "#05080b", seed=6, grain=0.12)
    img = blend(img, "#8aa0b4", Mask(OW, OH).poly([(470, 1500), (720, 1500), (1188, OH), (200, OH)]).get(20) * 0.12,
                "add")
    img = props.lamp_pool(img, 900, 380, 420, 300, "#ffb070", 0.25)  # distant streetlight
    img, tp = park_sign(img, 660, 1120, 720, 290, seed=7)
    META["k01_tape"] = [round(tp[0]), round(tp[1])]
    # man in overcoat at the sign (left)
    man = F.silhouette(OW, OH, "coat_front", 110, 960, 1050, feather=1.2)
    img = blend(img, "#06090c", man)
    img = blend(img, TUNG, P.rim(man, 1, -0.3, 6, 2) * 0.45, "add")
    img = blend(img, "#9ab4c8", P.rim(man, -1, -1, 4, 2) * 0.35, "add")
    img = rain(img, seed=8)
    img = rain_grade(img)
    img = P.finish(img, seed=1)
    save_layer("k01_park_sign", img)


# ----------------------------------------------------------------------------- K02 brutalist HQ in rain
def k02():
    img = P.lin_grad(OW, OH, [(0, "#1a2634"), (1, "#05080b")])
    # brutalist block (perspective), overhanging top floors
    body = [(120, 260), (1100, 340), (1100, 1260), (120, 1240)]
    img = blend(img, "#2a323a", Mask(OW, OH).poly(body).get(1))
    tex = P.fbm(OW, OH, 30, 3, 9)
    img = img * (1 - 0.18 * (tex[..., None] - 0.5) * Mask(OW, OH).poly(body).get(1)[..., None])
    rng = np.random.default_rng(4)
    for r in range(9):
        for c in range(12):
            x0 = 150 + c * 78
            y0 = 300 + r * 98 + c * 6.5
            lit = rng.random() < 0.16
            m = Mask(OW, OH).rect(x0, y0, x0 + 52, y0 + 60).get(0.6)
            img = blend(img, "#e8a860" if lit else "#0a0e12", m * (0.7 if lit else 0.9))
            if lit:
                img = P.glow(img, "#ffb060", m, 16, 0.25)
    img = blend(img, "#1a2026", Mask(OW, OH).rect(120, 1240, 1100, 1300).get(1))
    # pillars at ground level
    for x in range(160, 1100, 140):
        img = blend(img, "#20282e", Mask(OW, OH).rect(x, 1260, x + 40, 1500).get(1))
    img = blend(img, "#0a0e12", Mask(OW, OH).rect(120, 1300, 1100, 1500).get(1) * 0.7)
    # wet street with reflections
    img = props.table_surface(img, 1500, "#141c24", "#040608", seed=3, grain=0.1)
    refl = np.flipud(img[1000:1500]).copy()
    refl = P.blur(refl, 6) * 0.35
    img[1500:2000] = img[1500:2000] + refl
    for x in (240, 980):
        img = blend(img, "#10161c", Mask(OW, OH).rect(x - 8, 1000, x + 8, 1560).get(1))
        img = P.glow(img, "#ffb060", Mask(OW, OH).ellipse(x, 1000, 22, 12).get(1), 70, 1.4)
        img = blend(img, "#ffb060", P.light_cone(OW, OH, (x, 1000), 90, 32, 600, 30) * 0.18, "add")
    # walking figure in overcoat (foreground)
    man = F.silhouette(OW, OH, "walk_side", 560, 1300, 760, feather=1.2)
    img = blend(img, "#030507", man)
    img = blend(img, TUNG, P.rim(man, -1, -0.4, 5, 2) * 0.4, "add")
    img = props.haze(img, "#3a4a5a", 0.25, seed=5)
    img = rain(img, seed=11, n=1400)
    img = rain_grade(img)
    img = P.finish(img, seed=2)
    save_layer("k02_hq", img)


# ----------------------------------------------------------------------------- K03 night office terminal
def blinds(img, x0, y0, x1, y1, n=18, amt=0.35):
    for i in range(n):
        y = y0 + (y1 - y0) * i / n
        img = blend(img, "#9ab8d0", Mask(OW, OH).poly([(x0, y), (x1, y + 60), (x1, y + 82), (x0, y + 22)]).get(4) * amt,
                    "add")
    return img


def k03():
    img = P.lin_grad(OW, OH, [(0, "#16202a"), (1, "#06090c")])
    img = blinds(img, 0, 100, OW, 1000, 16, 0.16)
    img = props.lamp_pool(img, 250, 1000, 500, 400, "#ffa850", 0.35)
    img = props.table_surface(img, 1180, "#3a2a1c", "#0a0705", seed=5, grain=0.1, wood=True)
    # CRT monitor (beige body + screen)
    img = blend(img, "#c8bea8", Mask(OW, OH).rect(330, 560, 960, 1150, r=30).get(1))
    img = blend(img, "#000000", P.rim(Mask(OW, OH).rect(330, 560, 960, 1150, r=30).get(1), 1, 1, 10, 4) * 0.4)
    img = blend(img, "#a89e88", Mask(OW, OH).poly([(500, 1150), (790, 1150), (840, 1200), (450, 1200)]).get(1))
    img, scr = props.monitor(img, 390, 620, 900, 1010, screen="#03140c", glow="#7dffb0", glow_amt=0.35,
                             bezel="#2a2a26")
    META["k03_screen"] = [scr[0], scr[1], scr[2], scr[3]]
    # keyboard
    img = blend(img, "#b8ae98", Mask(OW, OH).poly([(380, 1260), (920, 1260), (980, 1380), (330, 1380)]).get(1))
    # desk lamp
    img = blend(img, "#0a0806", Mask(OW, OH).poly([(80, 860), (260, 860), (220, 790), (120, 790)])
                .line([(170, 860), (210, 1180)], 10).get(0.8))
    img = blend(img, "#ffd09a", P.light_cone(OW, OH, (170, 860), 80, 60, 700, 40) * 0.3, "add")
    # man seated, back to camera
    man = F.silhouette(OW, OH, "seated_back", 640, 980, 1300, feather=1.2)
    img = blend(img, "#05070a", man)
    img = blend(img, "#7dffb0", P.rim(man, 0, -1, 6, 2) * 0.35, "add")
    img = blend(img, TUNG, P.rim(man, -1, 0, 5, 2) * 0.4, "add")
    img = props.haze(img, "#2a3a48", 0.18, seed=6)
    img = rain_grade(img)
    img = P.finish(img, seed=3)
    save_layer("k03_terminal", img)


# ----------------------------------------------------------------------------- K04 tunnel cross-section
def k04():
    img = P.lin_grad(OW, OH, [(0, "#1e2c3a"), (0.36, "#0e161e"), (0.37, "#2a2018"), (1, "#0c0806")])
    # embassy building silhouette at street level
    gy = 760
    bld = Mask(OW, OH).rect(200, 260, 1000, gy).poly([(160, 260), (1040, 260), (1000, 220), (200, 220)])
    img = blend(img, "#0a0f14", bld.get(1))
    rng = np.random.default_rng(2)
    for r in range(4):
        for c in range(8):
            if rng.random() < 0.35:
                x0, y0 = 240 + c * 96, 300 + r * 110
                img = blend(img, "#ffc070", Mask(OW, OH).rect(x0, y0, x0 + 46, y0 + 64).get(0.6) * 0.8)
    img = blend(img, "#9ab4c8", Mask(OW, OH).rect(0, gy - 4, OW, gy + 4).get(1) * 0.5, "add")
    # earth strata
    strata = P.fbm(OW, OH, 90, 4, 7)
    soil = Mask(OW, OH).rect(0, gy, OW, OH).get(0)
    img = img * (1 - 0.25 * soil[..., None] * (strata[..., None] - 0.5))
    for y in (1000, 1300, 1700):
        img = blend(img, "#3a2c20", Mask(OW, OH).line([(0, y), (400, y + 30), (800, y - 20), (OW, y + 10)], 10).get(6)
                    * 0.6)
    # tunnel tube (cross-section running left-right beneath the building)
    ty = 1240
    tube = Mask(OW, OH).rect(-20, ty - 130, OW + 20, ty + 130, r=130).get(1)
    img = blend(img, "#0a0d10", tube)
    inner = Mask(OW, OH).rect(-20, ty - 110, OW + 20, ty + 110, r=110).get(1)
    img = blend(img, "#12202a", inner)
    for x in range(60, OW, 150):
        img = P.glow(img, "#ffd070", Mask(OW, OH).ellipse(x, ty - 90, 10, 6).get(1), 40, 1.0)
        img = blend(img, "#ffd070", P.light_cone(OW, OH, (x, ty - 90), 90, 50, 190, 20) * 0.18 * inner, "add")
    img = blend(img, "#1a2a34", Mask(OW, OH).rect(0, ty + 70, OW, ty + 110).get(1))
    for x in range(0, OW, 60):  # rail ties
        img = blend(img, "#2a3a44", Mask(OW, OH).rect(x, ty + 76, x + 30, ty + 100).get(0.5))
    # vertical shaft up to the building
    img = blend(img, "#0a0d10", Mask(OW, OH).rect(520, gy, 640, ty - 110).get(1))
    for y in range(gy + 30, ty - 110, 50):
        img = blend(img, "#3a4a54", Mask(OW, OH).rect(540, y, 620, y + 6).get(0.5))
    META["k04_tunnel"] = [594, ty]
    img = rain(img, seed=9, n=500, alpha=0.25) * (1 - 0) if False else img
    rmask = P.rain_streaks(OW, OH, 600, 9, 80, (40, 100), 0.3) * (np.arange(OH)[:, None] < gy)
    img = blend(img, "#b8cde0", rmask, "add")
    img = rain_grade(img)
    img = P.finish(img, seed=4)
    save_layer("k04_tunnel", img)


# ----------------------------------------------------------------------------- K05 the KGB file (overhead)
def k05():
    img = props.table_surface(P.canvas(OW, OH), 0, "#1a2430", "#0a0f14", seed=3, grain=0.08)
    img = props.lamp_pool(img, 594, 900, 800, 900, "#ffb56b", 0.4)
    # open manila folder
    fold = props.rot_pts([(140, 260), (1050, 260), (1050, 980), (140, 980)], 594, 620, -4)
    img = blend(img, "#000000", Mask(OW, OH).poly([(x + 16, y + 20) for x, y in fold]).get(14) * 0.6)
    img = blend(img, "#c9a86a", Mask(OW, OH).poly(fold).get(0.6))
    page = props.rot_pts([(620, 300), (1010, 300), (1010, 940), (620, 940)], 594, 620, -4)
    img = blend(img, "#ece4cc", Mask(OW, OH).poly(page).get(0.6))
    rng = np.random.default_rng(5)
    for i in range(17):
        y = 360 + i * 32
        lp = props.rot_pts([(650, y), (980 - rng.uniform(0, 140), y)], 594, 620, -4)
        img = blend(img, "#1a1a1a" if rng.random() > 0.35 else "#000000", Mask(OW, OH).line(lp, 9 if rng.random() < 0.35 else 4).get(0.5) * 0.7)
    photo = props.rot_pts([(220, 340), (540, 340), (540, 720), (220, 720)], 594, 620, -4)
    img = blend(img, "#e8e2d0", Mask(OW, OH).poly(photo).get(0.6))
    img = blend(img, "#20262c", Mask(OW, OH).poly(props.rot_pts([(240, 360), (520, 360), (520, 640), (240, 640)], 594, 620, -4)).get(0.6))
    head = F.silhouette(OW, OH, "bust_front", 380, 400, 340, feather=1)
    img = blend(img, "#05070a", head * Mask(OW, OH).poly(props.rot_pts([(240, 360), (520, 360), (520, 640), (240, 640)], 594, 620, -4)).get(0.5))
    # evidence bag with black plastic fragment (left-bottom)
    bag = props.rot_pts([(130, 1120), (600, 1120), (600, 1640), (130, 1640)], 365, 1380, 6)
    img = blend(img, "#000000", Mask(OW, OH).poly([(x + 14, y + 18) for x, y in bag]).get(12) * 0.5)
    img = blend(img, "#c8d8e4", Mask(OW, OH).poly(bag).get(0.6) * 0.18, "add")
    img = blend(img, RED, Mask(OW, OH).poly(props.rot_pts([(130, 1120), (600, 1120), (600, 1170), (130, 1170)], 365, 1380, 6)).get(0.6) * 0.9)
    frag = [(200, 1260), (330, 1220), (470, 1250), (540, 1340), (510, 1480), (400, 1560), (250, 1530), (180, 1420)]
    img = blend(img, "#06080a", Mask(OW, OH).poly(frag).get(2))
    for i in range(7):
        a = rng.uniform(0, np.pi)
        cx_, cy_ = rng.uniform(250, 480), rng.uniform(1280, 1500)
        img = blend(img, "#8aa0b4", Mask(OW, OH).line([(cx_, cy_), (cx_ + 70 * np.cos(a), cy_ + 70 * np.sin(a))], 3).get(2) * 0.45, "add")
    META["k05_bag"] = [360, 1390]
    # cassette tape (right-bottom)
    cas = props.rot_pts([(700, 1240), (1060, 1240), (1060, 1470), (700, 1470)], 880, 1355, -8)
    img = blend(img, "#000000", Mask(OW, OH).poly([(x + 12, y + 16) for x, y in cas]).get(10) * 0.5)
    img = blend(img, "#1a1c20", Mask(OW, OH).poly(cas).get(0.6))
    lab = props.rot_pts([(730, 1265), (1030, 1265), (1030, 1360), (730, 1360)], 880, 1355, -8)
    img = blend(img, "#e8e2d0", Mask(OW, OH).poly(lab).get(0.6))
    for dx in (-70, 70):
        c = props.rot_pts([(880 + dx, 1405)], 880, 1355, -8)[0]
        img = blend(img, "#0a0a0a", Mask(OW, OH).ellipse(c[0], c[1], 34).get(0.6))
        img = blend(img, "#c8c0b0", Mask(OW, OH).ellipse(c[0], c[1], 14).get(0.6))
    META["k05_tape"] = [880, 1355]
    img = rain_grade(img)
    img = P.finish(img, seed=5, ink=0.25)
    save_layer("k05_file", img)


# ----------------------------------------------------------------------------- K06 the bugged office
def k06():
    img = P.lin_grad(OW, OH, [(0, "#222c36"), (1, "#0a0e12")])
    img = blinds(img, 680, 200, 1150, 900, 12, 0.22)
    img = blend(img, "#000000", Mask(OW, OH).rect(680, 200, 1150, 900).get(1) * 0.0)
    img = props.lamp_pool(img, 594, 260, 700, 260, "#e8f0ff", 0.18)  # fluorescent
    img = blend(img, "#e8f0ff", Mask(OW, OH).rect(300, 40, 900, 64).get(2) * 0.8)
    img = props.table_surface(img, 1300, "#2a2620", "#0a0908", seed=4, grain=0.08)
    # back desk with seated man facing camera (bust) and CRT side
    img = blend(img, "#1a1612", Mask(OW, OH).rect(120, 1080, 760, 1300).get(1))
    man = F.silhouette(OW, OH, "suit_front", 430, 560, 1000, feather=1.2)
    man = man * (np.arange(OH)[:, None] < 1090)
    img = blend(img, "#06080a", man)
    img = blend(img, TUNG, P.rim(man, 1, -0.4, 5, 2) * 0.4, "add")
    img = blend(img, "#b8c4cc", Mask(OW, OH).rect(560, 860, 760, 1080, r=10).get(1))
    img, _ = props.monitor(img, 580, 880, 740, 1000, screen="#03140c", glow="#7dffb0", glow_amt=0.2,
                           bezel="#2a2a26")
    # assistant at foreground desk, back to camera (right)
    asst = F.silhouette(OW, OH, "seated_back", 900, 1180, 1000, feather=1.2)
    img = blend(img, "#030406", asst)
    img = blend(img, "#9ab4c8", P.rim(asst, -1, -0.6, 5, 2) * 0.35, "add")
    # ceiling dome camera (top-left corner)
    img = blend(img, "#0a0c0e", Mask(OW, OH).rect(60, 150, 260, 190).get(1))
    img = blend(img, "#1a1e22", Mask(OW, OH).ellipse(160, 200, 60, 45).get(1))
    img = P.glow(img, RED, Mask(OW, OH).ellipse(180, 210, 7).get(1), 24, 1.5)
    META["k06_cam"] = [160, 200]
    META["k06_man"] = [430, 700]
    META["k06_asst"] = [900, 1300]
    img = props.haze(img, "#3a4a58", 0.15, seed=7)
    img = rain_grade(img)
    img = P.finish(img, seed=6)
    save_layer("k06_office", img)


# ----------------------------------------------------------------------------- K07 the footbridge drop
def k07():
    img = P.lin_grad(OW, OH, [(0, "#24323f"), (0.6, "#101820"), (1, "#05080a")])
    img = trees(img, seed=12, n=12, depth=(0.2, 0.5), color="#18222c", y_ground=1200)
    img = props.haze(img, "#3a4a5a", 0.4, seed=13)
    img = trees(img, seed=14, n=6, depth=(0.6, 1.0), y_ground=1500)
    # creek bed
    img = blend(img, "#0a1218", Mask(OW, OH).rect(0, 1150, OW, 1500).get(10))
    img = blend(img, "#4a6070", Mask(OW, OH).poly([(0, 1380), (OW, 1330), (OW, 1420), (0, 1470)]).get(20) * 0.4, "add")
    # footbridge: deck + railings + beams
    deck_y = 1140
    img = blend(img, "#2a1c12", Mask(OW, OH).rect(-20, deck_y, OW + 20, deck_y + 40).get(1))
    img = blend(img, "#9ab4c8", Mask(OW, OH).rect(-20, deck_y, OW + 20, deck_y + 4).get(1) * 0.35, "add")
    img = blend(img, "#1a120c", Mask(OW, OH).rect(-20, deck_y + 40, OW + 20, deck_y + 70).get(1))
    for x in range(40, OW, 180):
        img = blend(img, "#2a1c12", Mask(OW, OH).rect(x, deck_y - 170, x + 22, deck_y).get(1))
        img = blend(img, "#140e08", Mask(OW, OH).rect(x + 4, deck_y + 70, x + 26, 1420).get(1))
    for y in (deck_y - 170, deck_y - 90):
        img = blend(img, "#2a1c12", Mask(OW, OH).rect(-20, y, OW + 20, y + 16).get(1))
    # dark package taped up under the bridge (in shadow)
    bag = [(500, deck_y + 76), (720, deck_y + 76), (740, deck_y + 160), (700, deck_y + 200), (520, deck_y + 196),
           (480, deck_y + 150)]
    img = blend(img, "#030405", Mask(OW, OH).poly(bag).get(1.5))
    img = blend(img, "#8aa0b4", Mask(OW, OH).line([(520, deck_y + 120), (700, deck_y + 112)], 3).get(1) * 0.4, "add")
    META["k07_bag"] = [610, deck_y + 140]
    # figure crossing on the bridge (walking)
    man = F.silhouette(OW, OH, "walk_side", 860, deck_y - 520, 530, feather=1.0, flip=True)
    img = blend(img, "#040608", man)
    img = blend(img, TUNG, P.rim(man, 1, -0.4, 4, 1.5) * 0.4, "add")
    img = props.table_surface(img, 1500, "#141c22", "#040608", seed=15, grain=0.12)
    img = rain(img, seed=16, n=1300)
    img = rain_grade(img)
    img = P.finish(img, seed=7)
    save_layer("k07_footbridge", img)


# ----------------------------------------------------------------------------- K08 the arrest
def k08():
    img = P.lin_grad(OW, OH, [(0, "#1a2430"), (1, "#05070a")])
    img = trees(img, seed=21, n=10, depth=(0.2, 0.5), color="#141c24", y_ground=1200)
    img = props.haze(img, "#3a4a5a", 0.3, seed=22)
    img = props.table_surface(img, 1250, "#1a222a", "#030406", seed=23, grain=0.1)
    # parked car (side) with headlights
    car = Mask(OW, OH).poly([(620, 1260), (1200, 1250), (1200, 1110), (1060, 1100), (980, 1010), (760, 1010),
                             (680, 1100), (620, 1120)]).get(1)
    img = blend(img, "#0a0e12", car)
    img = blend(img, "#8aa0b4", P.rim(car, 0, -1, 4, 1.5) * 0.4, "add")
    img = P.glow(img, "#ffe8c0", Mask(OW, OH).ellipse(630, 1150, 18, 12).get(1), 50, 1.6)
    img = blend(img, "#fff0d0", P.light_cone(OW, OH, (630, 1150), 175, 18, 700, 30) * 0.25, "add")
    # strobe wash
    img = blend(img, "#ff2840", P.rad_mask(OW, OH, 60, 900, 520, 1100, 1.6) * 0.35, "add")
    img = blend(img, "#2a6bff", P.rad_mask(OW, OH, 1140, 820, 520, 1100, 1.6) * 0.35, "add")
    # suspect centre, agents around with flashlights
    tgt = F.silhouette(OW, OH, "coat_front", 594, 760, 760, feather=1.2)
    img = blend(img, "#05070a", tgt)
    img = blend(img, "#dff6ff", P.rim(tgt, 0, -1, 6, 2) * 0.6, "add")
    META["k08_target"] = [594, 1000]
    for cx, top, hgt, flip, ang in ((150, 1000, 1150, False, -40), (1040, 980, 1170, True, -140),
                                    (380, 1250, 900, False, -60), (820, 1260, 880, True, -118)):
        m = F.silhouette(OW, OH, "aim_side", cx, top, hgt, flip=flip, feather=1)
        img = blend(img, "#020304", m)
        img = blend(img, "#ff5a6a" if not flip else "#5a8aff", P.rim(m, 1 if not flip else -1, -1, 5, 2) * 0.5,
                    "add")
        hx = cx + (hgt * 0.32 if not flip else -hgt * 0.32)
        hy = top + hgt * 0.27
        img = blend(img, "#dff6ff", P.light_cone(OW, OH, (hx, hy), ang, 9, 900, 16) * 0.3, "add")
    img = rain(img, seed=24, n=1300)
    img = P.grade(img, shadows="#06101a", highlights="#ffe6c8", contrast=1.15, sat=1.1, split=0.5)
    img = P.finish(img, seed=8)
    save_layer("k08_arrest", img)


# ----------------------------------------------------------------------------- K09 the strip of tape (close-up)
def k09():
    img = P.lin_grad(OW, OH, [(0, "#1c2834"), (1, "#05080a")])
    img = trees(img, seed=31, n=10, depth=(0.2, 0.5), color="#18222c")
    img = P.blur(img, 10)
    img = props.haze(img, "#3a4a5a", 0.3, seed=32)
    # big wooden post close-up
    tex = wood_texture(520, OH, 33, "#6a4a32", "#2e1e12", vertical=True)
    m = Mask(OW, OH).rect(330, -20, 850, OH + 20).get(1.2)
    big = np.zeros_like(img)
    big[:, 330:850] = tex
    img = img * (1 - m[..., None]) + big * m[..., None]
    img = blend(img, "#9ab4c8", P.rim(m, -1, 0, 8, 3) * 0.35, "add")
    img = blend(img, "#000000", P.rim(m, 1, 0, 40, 20) * 0.5)
    # strip of white adhesive tape across the post
    tape = props.rot_pts([(300, 1000), (880, 1000), (880, 1080), (300, 1080)], 590, 1040, -6)
    img = blend(img, "#000000", Mask(OW, OH).poly([(x + 6, y + 10) for x, y in tape]).get(8) * 0.5)
    img = blend(img, TAPE, Mask(OW, OH).poly(tape).get(0.8))
    img = blend(img, "#c8c4b8", P.fbm(OW, OH, 8, 2, 34)[..., None].squeeze() * Mask(OW, OH).poly(tape).get(0.8) * 0.3)
    META["k09_tape"] = [590, 1040]
    img = rain(img, seed=35, n=900)
    img = rain_grade(img)
    img = P.finish(img, seed=9)
    save_layer("k09_tape", img)


ALL = {"k01": k01, "k02": k02, "k03": k03, "k04": k04, "k05": k05, "k06": k06, "k07": k07, "k08": k08,
       "k09": k09}

if __name__ == "__main__":
    OUT.mkdir(exist_ok=True, parents=True)
    which = sys.argv[1:] or list(ALL)
    for k in which:
        ALL[k]()
        print("painted", k)
    mp = OUT / "meta.json"
    old = json.loads(mp.read_text()) if mp.exists() else {}
    old.update(META)
    mp.write_text(json.dumps(old, indent=1))
