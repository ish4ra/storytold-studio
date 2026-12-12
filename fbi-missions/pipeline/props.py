"""Reusable painted props (phones, laptops, monitors, server racks, lamps, haze, bokeh, tables)."""
from __future__ import annotations

import math

import numpy as np

import painter as P
from painter import Mask, C, blend, blur


def rot_pts(pts, cx, cy, ang_deg):
    a = math.radians(ang_deg)
    ca, sa = math.cos(a), math.sin(a)
    return [(cx + (x - cx) * ca - (y - cy) * sa, cy + (x - cx) * sa + (y - cy) * ca) for x, y in pts]


def rrect_pts(cx, cy, w, h, r, n=8):
    pts = []
    for (qx, qy, a0) in ((cx + w / 2 - r, cy - h / 2 + r, -90), (cx + w / 2 - r, cy + h / 2 - r, 0),
                         (cx - w / 2 + r, cy + h / 2 - r, 90), (cx - w / 2 + r, cy - h / 2 + r, 180)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((qx + r * math.cos(a), qy + r * math.sin(a)))
    return pts


def phone(img, cx, cy, w, h, angle=0.0, body="#0b0e10", glow="#3fe0ff", glow_amt=0.55, shadow=True,
          screen_color="#02080b"):
    H_, W_ = img.shape[:2]
    if shadow:
        sm = Mask(W_, H_).poly(rot_pts(rrect_pts(cx + w * 0.06, cy + h * 0.05, w * 1.02, h * 1.01, w * 0.12),
                                       cx, cy, angle)).get(w * 0.12)
        img = blend(img, "#000000", sm * 0.8)
    body_m = Mask(W_, H_).poly(rot_pts(rrect_pts(cx, cy, w, h, w * 0.11), cx, cy, angle)).get(0.8)
    img = blend(img, body, body_m)
    # bevel highlight along the edge
    edge = (body_m - Mask(W_, H_).poly(rot_pts(rrect_pts(cx, cy, w - 6, h - 6, w * 0.10), cx, cy, angle)).get(0.8))
    img = blend(img, "#9fb4bd", edge.clip(0, 1) * 0.35, "add")
    sw, sh = w * 0.9, h * 0.9
    scr = Mask(W_, H_).poly(rot_pts(rrect_pts(cx, cy - h * 0.005, sw, sh, w * 0.07), cx, cy, angle)).get(0.6)
    img = blend(img, screen_color, scr)
    if glow_amt:
        img = P.glow(img, glow, scr, radius=w * 0.35, strength=glow_amt)
        img = blend(img, glow, scr * 0.08, "add")
    # punch-hole camera
    pcx, pcy = rot_pts([(cx, cy - h * 0.43)], cx, cy, angle)[0]
    img = blend(img, "#000000", Mask(W_, H_).ellipse(pcx, pcy, w * 0.025).get(0.5))
    return img, {"cx": cx, "cy": cy - h * 0.005, "w": sw, "h": sh, "angle": angle}


def lamp_pool(img, cx, cy, rx, ry, color, strength=0.8, power=1.8):
    H_, W_ = img.shape[:2]
    return blend(img, color, P.rad_mask(W_, H_, cx, cy, rx, ry, power) * strength, "add")


def haze(img, color, strength=0.25, seed=1, scale=260, region=None):
    H_, W_ = img.shape[:2]
    n = P.fbm(W_, H_, scale, 4, seed)
    n = ((n - 0.35) / 0.65).clip(0, 1) ** 1.5
    if region is not None:
        n = n * region
    return blend(img, color, n * strength, "screen")


def bokeh(img, n, colors, region, seed=2, rmin=8, rmax=40, alpha=0.35):
    H_, W_ = img.shape[:2]
    rng = np.random.default_rng(seed)
    x0, y0, x1, y1 = region
    for i in range(n):
        m = Mask(W_, H_).ellipse(rng.uniform(x0, x1), rng.uniform(y0, y1), rng.uniform(rmin, rmax)).get(2.5)
        img = blend(img, colors[i % len(colors)], m * rng.uniform(0.3, 1) * alpha, "add")
    return img


def table_surface(img, y_top, color_far, color_near, seed=4, grain=0.08, wood=False):
    H_, W_ = img.shape[:2]
    g = P.lin_grad(W_, H_ - y_top, [(0, color_far), (1, color_near)])
    if wood:
        yy, xx = np.mgrid[0:H_ - y_top, 0:W_].astype(np.float32)
        n = P.fbm(W_, H_ - y_top, 120, 3, seed)
        rings = np.sin((xx * 0.02 + n * 9 + yy * 0.002) * 2.4) * 0.5 + 0.5
        g = g * (1 - grain + grain * 2 * rings[..., None])
    else:
        g = P.paint_texture(g, grain, seed, 60)
    img[y_top:] = g
    return img


def monitor(img, x0, y0, x1, y1, screen="#06222a", glow="#3fe0ff", glow_amt=0.35, bezel="#07090a"):
    H_, W_ = img.shape[:2]
    img = blend(img, bezel, Mask(W_, H_).rect(x0 - 10, y0 - 10, x1 + 10, y1 + 10, r=6).get(0.6))
    scr = Mask(W_, H_).rect(x0, y0, x1, y1).get(0.5)
    img = blend(img, screen, scr)
    img = P.glow(img, glow, scr, radius=(x1 - x0) * 0.25, strength=glow_amt)
    return img, (x0, y0, x1, y1)


def server_racks(img, vp, n=7, side="both", color="#0a1418", led_colors=("#3fe0ff", "#56ff9c", "#ffb020"),
                 seed=9, top=None, bottom=None):
    """One-point-perspective server corridor toward vanishing point vp."""
    H_, W_ = img.shape[:2]
    rng = np.random.default_rng(seed)
    vx, vy = vp
    top = top if top is not None else -100
    bottom = bottom if bottom is not None else H_ + 100
    for s in ((-1, 1) if side == "both" else ((-1,) if side == "left" else (1,))):
        for i in range(n):
            f0 = (i / n) ** 1.6
            f1 = ((i + 0.86) / n) ** 1.6
            xa = vx + s * (W_ * 0.62) * (1 - f0)
            xb = vx + s * (W_ * 0.62) * (1 - f1)
            ya0, ya1 = vy + (top - vy) * (1 - f0), vy + (bottom - vy) * (1 - f0)
            yb0, yb1 = vy + (top - vy) * (1 - f1), vy + (bottom - vy) * (1 - f1)
            m = Mask(W_, H_).poly([(xa, ya0), (xb, yb0), (xb, yb1), (xa, ya1)]).get(0.6)
            shade = 0.6 + 0.4 * (1 - f0)
            img = blend(img, C(color) * shade, m)
            # rack units + LEDs
            rows = 26
            for r in range(rows):
                fy = (r + 0.5) / rows
                ya = ya0 + (ya1 - ya0) * fy
                yb = yb0 + (yb1 - yb0) * fy
                lm = Mask(W_, H_).line([(xa, ya), (xb, yb)], max(1, 2.2 * (1 - f0))).get(0)
                img = blend(img, "#000000", lm * 0.6)
                for k in range(3):
                    if rng.random() < 0.55:
                        fx = rng.uniform(0.1, 0.9)
                        lx = xa + (xb - xa) * fx
                        ly = ya + (yb - ya) * fx - 6 * (1 - f0)
                        rr = max(1.2, 4.5 * (1 - f0))
                        col = led_colors[rng.integers(0, len(led_colors))]
                        lm = Mask(W_, H_).ellipse(lx, ly, rr).get(0.5)
                        img = P.glow(img, col, lm, radius=rr * 3, strength=0.9)
                        img = blend(img, col, lm)
    return img


def laptop_open(img, cx, base_y, w, h_screen, tilt=0.08, body="#1a1c1f", screen="#020406", glow="#bfe9ff",
                glow_amt=0.4):
    """Open laptop seen from behind-left three-quarter-ish (screen facing viewer)."""
    H_, W_ = img.shape[:2]
    deck_h = w * 0.16
    deck = [(cx - w / 2 - w * 0.06, base_y), (cx + w / 2 + w * 0.06, base_y), (cx + w / 2, base_y - deck_h),
            (cx - w / 2, base_y - deck_h)]
    img = blend(img, "#000000", Mask(W_, H_).poly([(x + 18, y + 14) for x, y in deck]).get(14) * 0.7)
    img = blend(img, body, Mask(W_, H_).poly(deck).get(0.6))
    lid_b = base_y - deck_h
    lid = [(cx - w / 2, lid_b), (cx + w / 2, lid_b), (cx + w / 2 * (1 - tilt), lid_b - h_screen),
           (cx - w / 2 * (1 - tilt), lid_b - h_screen)]
    img = blend(img, "#0d0e10", Mask(W_, H_).poly(lid).get(0.6))
    inset = w * 0.035
    scr = [(cx - w / 2 + inset, lid_b - inset), (cx + w / 2 - inset, lid_b - inset),
           (cx + w / 2 * (1 - tilt) - inset, lid_b - h_screen + inset),
           (cx - w / 2 * (1 - tilt) + inset, lid_b - h_screen + inset)]
    sm = Mask(W_, H_).poly(scr).get(0.6)
    img = blend(img, screen, sm)
    img = P.glow(img, glow, sm, radius=w * 0.25, strength=glow_amt)
    return img, scr


def stack_bricks(img, x, y, n_cols, n_rows, bw, bh, color="#e9e4d6", wrap="#c9c2ae", seed=3, tag=None):
    H_, W_ = img.shape[:2]
    rng = np.random.default_rng(seed)
    for r in range(n_rows):
        for c in range(n_cols):
            bx = x + c * bw * 1.04 + (r % 2) * bw * 0.5 + rng.normal(0, 3)
            by = y - r * bh * 0.82
            pts = [(bx, by), (bx + bw, by), (bx + bw * 0.96, by - bh), (bx + bw * 0.04, by - bh)]
            m = Mask(W_, H_).poly(pts).get(0.6)
            img = blend(img, "#000000", blur(m, 8) * 0.5)
            img = blend(img, C(color) * rng.uniform(0.82, 1.0), m)
            top = Mask(W_, H_).poly([(bx + bw * 0.04, by - bh), (bx + bw * 0.96, by - bh),
                                     (bx + bw * 0.9, by - bh * 1.18), (bx + bw * 0.1, by - bh * 1.18)]).get(0.5)
            img = blend(img, C(wrap) * 1.08, top)
            # tape band
            tb = Mask(W_, H_).rect(bx + bw * 0.42, by - bh, bx + bw * 0.56, by).get(0.5)
            img = blend(img, "#2c2a26", tb * 0.55)
    return img


def brick_pile(img, cx, cy, cols, rows, bw, bh, seed=3, color="#ece6d4", tape="#7a6a4a"):
    """Top-down-ish pile of vacuum-sealed bricks (top face + front face), back rows first."""
    H_, W_ = img.shape[:2]
    rng = np.random.default_rng(seed)
    depth = bh * 0.32
    for r in range(rows):
        for c in range(cols):
            bx = cx + (c - (cols - 1) / 2) * bw * 1.06 + (r % 2) * bw * 0.25 + rng.normal(0, 6)
            by = cy + (r - (rows - 1) / 2) * bh * 0.95 + rng.normal(0, 4)
            ang = rng.normal(0, 4)
            top = rot_pts(rrect_pts(bx, by, bw, bh, 10), bx, by, ang)
            front = rot_pts([(bx - bw / 2 + 6, by + bh / 2 - 4), (bx + bw / 2 - 6, by + bh / 2 - 4),
                             (bx + bw / 2 - 10, by + bh / 2 + depth), (bx - bw / 2 + 10, by + bh / 2 + depth)],
                            bx, by, ang)
            sh = Mask(W_, H_).poly([(x + 14, y + 22) for x, y in top + front]).get(14)
            img = blend(img, "#000000", sh * 0.55)
            img = blend(img, C(color) * 0.62, Mask(W_, H_).poly(front).get(0.6))
            tm = Mask(W_, H_).poly(top).get(0.6)
            shade = rng.uniform(0.85, 1.0)
            img = blend(img, C(color) * shade, tm)
            # plastic wrap sheen + tape cross
            img = blend(img, "#ffffff", P.rad_mask(W_, H_, bx - bw * 0.2, by - bh * 0.25, bw * 0.35, bh * 0.3, 2)
                        * tm * 0.35, "add")
            t1 = Mask(W_, H_).line(rot_pts([(bx - bw * 0.45, by - bh * 0.4), (bx + bw * 0.45, by + bh * 0.4)], bx, by,
                                           ang), bw * 0.07).line(
                rot_pts([(bx + bw * 0.45, by - bh * 0.4), (bx - bw * 0.45, by + bh * 0.4)], bx, by, ang),
                bw * 0.07).get(0.6)
            img = blend(img, tape, t1 * tm * 0.75)
            img = blend(img, "#000000", P.rim(tm, 0.2, 1, 3, 1) * 0.35)
    return img
