#!/usr/bin/env python3
"""Procedural inserts & overlays for the Yamaguchi 1945 Short (PIL -> ffmpeg, 1080x1920 @ 30 fps).

AI video garbles text, so every readable card is drawn here, in a look that sits next to the
hand-painted anime footage: aged washi paper, sumi-ink linework, soft watercolour washes,
warm amber / ember accents, gentle Ken Burns drift and film grain.

Outputs:
  out/yamaguchi/inserts/P_*.mp4     full-frame insert shots (exact EDL durations + pad)
  out/yamaguchi/overlays/*.png      transparent overlays (hook title, name/location labels)
"""
from __future__ import annotations

import math
import subprocess
import sys
import zlib
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts/yamaguchi"))
from edl import timeline  # noqa: E402

W, H, FPS = 1080, 1920, 30
OUT_I = ROOT / "out/yamaguchi/inserts"
OUT_O = ROOT / "out/yamaguchi/overlays"

F_XB = "/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf"
F_SB = "/usr/share/fonts/opentype/inter/Inter-SemiBold.otf"
F_MED = "/usr/share/fonts/opentype/inter/Inter-Medium.otf"
F_JP = "/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf"

INK = (38, 32, 28)
INK_SOFT = (92, 80, 68)
AMBER = (255, 179, 0)
EMBER = (214, 92, 38)
PAPER = (231, 219, 194)
NIGHT = (24, 30, 46)

_fc: dict = {}


def font(path: str, size: int) -> ImageFont.FreeTypeFont:
    if (path, size) not in _fc:
        _fc[(path, size)] = ImageFont.truetype(path, size)
    return _fc[(path, size)]


def ease(x: float) -> float:
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


# ---------------------------------------------------------------------------
# Paper
# ---------------------------------------------------------------------------
def washi(seed: int, tint=PAPER, dark: float = 0.0) -> Image.Image:
    """Aged washi paper: low-frequency mottling, fibres, edge burn. Slightly oversized for drift."""
    rng = np.random.default_rng(seed)
    w, h = int(W * 1.08), int(H * 1.08)
    small = rng.normal(0, 1, (h // 64, w // 64)).astype(np.float32)
    mott = np.asarray(Image.fromarray(((small - small.min()) / np.ptp(small) * 255).astype(np.uint8))
                      .resize((w, h), Image.BICUBIC), np.float32) / 255 - 0.5
    fine = rng.normal(0, 1, (h // 4 + 1, w // 4 + 1)).astype(np.float32).repeat(4, 0).repeat(4, 1)[:h, :w]
    base = np.array(tint, np.float32)[None, None, :] * (1 + 0.10 * mott[..., None] + 0.015 * fine[..., None])
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    nx, ny = (xx - w / 2) / (w / 2), (yy - h / 2) / (h / 2)
    burn = np.clip((nx ** 2 + ny ** 2) ** 1.6 * 0.55, 0, 0.6)
    base *= (1 - burn[..., None] * np.array([0.55, 0.65, 0.8]))
    base *= (1 - dark)
    im = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im, "RGBA")
    for _ in range(900):  # paper fibres
        x, y = rng.uniform(0, w), rng.uniform(0, h)
        a, L = rng.uniform(0, math.pi), rng.uniform(10, 46)
        c = int(255 * (1 - dark)) if rng.random() < 0.6 else int(150 * (1 - dark))
        d.line([(x, y), (x + L * math.cos(a), y + L * math.sin(a))], fill=(c, c - 8, c - 20, 34), width=1)
    return im


def wash(im: Image.Image, box, color, alpha: float, blur: int = 40, seed: int = 0) -> None:
    """Soft watercolour wash blob."""
    layer = Image.new("RGBA", im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    rng = np.random.default_rng(seed)
    x0, y0, x1, y1 = box
    for _ in range(7):
        jx, jy = rng.uniform(-40, 40, 2)
        d.ellipse([x0 + jx, y0 + jy, x1 + jx, y1 + jy], fill=(*color, int(255 * alpha / 3)))
    im.alpha_composite(layer.filter(ImageFilter.GaussianBlur(blur)))


def drift(im: Image.Image, t: float, dur: float, z0=1.0, z1=1.045) -> Image.Image:
    """Ken Burns slow push on an oversized frame -> W x H."""
    z = z0 + (z1 - z0) * ease(t / max(dur, 0.01))
    cw, ch = im.width / z, im.height / z
    cx, cy = im.width / 2, im.height / 2
    return im.resize((W, H), Image.BICUBIC, box=(cx - cw / 2, cy - ch / 2, cx + cw / 2, cy + ch / 2))


def grain(im: Image.Image, t: float, amt: float = 7.0) -> Image.Image:
    rng = np.random.default_rng(int(t * 1000) + 7)
    a = np.asarray(im.convert("RGB"), np.float32)
    a += rng.normal(0, amt, (H // 2, W // 2, 1)).repeat(2, 0).repeat(2, 1)
    a *= 0.985 + 0.015 * math.sin(t * 31)  # projector flicker
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def text_c(d: ImageDraw.ImageDraw, xy, s, f, fill, anchor="mm", spacing=0):
    if spacing:
        total = sum(f.getlength(ch) for ch in s) + spacing * (len(s) - 1)
        x = xy[0] - total / 2 if anchor[0] == "m" else xy[0]
        for ch in s:
            d.text((x, xy[1]), ch, font=f, fill=fill, anchor="l" + anchor[1])
            x += f.getlength(ch) + spacing
    else:
        d.text(xy, s, font=f, fill=fill, anchor=anchor)


def fade_in(t: float, t0: float, d: float = 0.35) -> float:
    return ease((t - t0) / d)


def layer_text(base: Image.Image, draw_fn, alpha: float, dy: float = 0.0) -> None:
    if alpha <= 0:
        return
    lay = Image.new("RGBA", base.size, (0, 0, 0, 0))
    draw_fn(ImageDraw.Draw(lay))
    if dy:
        lay = lay.transform(lay.size, Image.AFFINE, (1, 0, 0, 0, 1, -dy))
    if alpha < 1:
        a = np.asarray(lay).copy(); a[..., 3] = (a[..., 3] * alpha).astype(np.uint8); lay = Image.fromarray(a)
    base.alpha_composite(lay)


# ---------------------------------------------------------------------------
# Ink clock (8:15 / 11:02)
# ---------------------------------------------------------------------------
def ink_clock(im: Image.Image, cx: int, cy: int, r: int, hh: int, mm: int, sec: float, ink=INK, face=None) -> None:
    d = ImageDraw.Draw(im, "RGBA")
    if face:
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=face)
    for k in range(3):  # brushy rim
        rr = r + k * 2 - 2
        d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], outline=(*ink, 210 - k * 60), width=6 - k * 2)
    for i in range(60):
        a = math.radians(i * 6 - 90)
        L = 26 if i % 5 == 0 else 10
        w = 7 if i % 5 == 0 else 3
        d.line([(cx + (r - 18) * math.cos(a), cy + (r - 18) * math.sin(a)),
                (cx + (r - 18 - L) * math.cos(a), cy + (r - 18 - L) * math.sin(a))], fill=(*ink, 230), width=w)

    def hand(angle_deg, length, width, col):
        a = math.radians(angle_deg - 90)
        d.line([(cx - 0.12 * length * math.cos(a), cy - 0.12 * length * math.sin(a)),
                (cx + length * math.cos(a), cy + length * math.sin(a))], fill=col, width=width)
    hand((hh % 12 + mm / 60) * 30, r * 0.52, 16, (*ink, 255))
    hand((mm + sec / 60) * 6, r * 0.78, 10, (*ink, 255))
    hand(sec * 6, r * 0.84, 4, (*EMBER, 255))
    d.ellipse([cx - 12, cy - 12, cx + 12, cy + 12], fill=(*ink, 255))


# ---------------------------------------------------------------------------
# Insert renderers: fn(t, dur) -> RGB Image
# ---------------------------------------------------------------------------
_PAPER_CACHE: dict = {}


def paper(key: str, **kw) -> Image.Image:
    if key not in _PAPER_CACHE:
        _PAPER_CACHE[key] = washi(zlib.crc32(key.encode()) % 9999, **kw)
    return _PAPER_CACHE[key]


def date_card(t: float, dur: float, city: str, kanji: str, date: str, hh: int, mm: int, night: bool) -> Image.Image:
    tint = (214, 200, 172) if not night else (176, 160, 136)
    base = paper(city, tint=tint, dark=0.0).convert("RGBA")
    wash(base, (90, 300, 1080, 1300), AMBER if not night else EMBER, 0.30 if not night else 0.26, 90, seed=3)
    wash(base, (-120, 1200, 700, 2100), (120, 150, 120) if not night else NIGHT, 0.22, 110, seed=5)
    # giant faint kanji watermark
    layer_text(base, lambda d: d.text((W * 1.08 / 2, 820), kanji, font=font(F_JP, 520), fill=(*INK, 26), anchor="mm"), 1.0)
    cx = int(W * 1.08 / 2)
    sec = (t * 1.0) % 60  # live second hand
    ink_clock(base, cx, 700, 230, hh, mm, sec, face=(245, 236, 214, 120))
    a1 = fade_in(t, 0.10); a2 = fade_in(t, 0.30); a3 = fade_in(t, 0.50)
    layer_text(base, lambda d: text_c(d, (cx, 1090), city, font(F_XB, 128), (*INK, 255), spacing=10), a1, (1 - a1) * 30)
    layer_text(base, lambda d: d.line([(cx - 250, 1178), (cx + 250, 1178)], fill=(*EMBER, 255), width=6), a2)
    layer_text(base, lambda d: text_c(d, (cx, 1260), date, font(F_SB, 66), (*INK_SOFT, 255), spacing=4), a2, (1 - a2) * 24)
    tm = f"{hh}:{mm:02d} AM"
    layer_text(base, lambda d: text_c(d, (cx, 1372), tm, font(F_XB, 92), (*EMBER, 255), spacing=6), a3, (1 - a3) * 24)
    out = drift(base.convert("RGB"), t, dur)
    return grain(out, t)


def r_hiro(t, dur):
    return date_card(t, dur, "HIROSHIMA", "広島", "AUG 6, 1945", 8, 15, night=False)


def r_naga(t, dur):
    return date_card(t, dur, "NAGASAKI", "長崎", "AUG 9, 1945", 11, 2, night=True)


# -------- map: Hiroshima -> Nagasaki by overnight train
LON0, LON1, LAT0, LAT1 = 129.25, 133.55, 31.0, 35.4
KYUSHU = [(130.88, 33.93), (131.05, 33.75), (131.28, 33.55), (131.62, 33.62), (131.72, 33.32), (131.98, 33.25),
          (131.85, 32.95), (131.68, 32.55), (131.52, 32.05), (131.42, 31.55), (131.12, 31.38), (130.72, 31.05),
          (130.62, 31.45), (130.48, 31.62), (130.25, 31.25), (130.15, 31.62), (130.25, 32.0), (130.55, 32.45),
          (130.62, 32.78), (130.42, 32.85), (130.35, 32.62), (130.15, 32.72), (130.05, 32.88), (129.92, 32.72),
          (129.78, 32.58), (129.85, 32.92), (129.68, 33.05), (129.72, 33.22), (129.55, 33.32), (129.85, 33.45),
          (130.05, 33.50), (130.35, 33.62), (130.55, 33.88), (130.75, 33.95)]
HONSHU = [(130.92, 34.02), (131.05, 34.35), (131.45, 34.45), (131.85, 34.68), (132.25, 34.90), (132.65, 35.30),
          (133.10, 35.55), (133.60, 35.55), (133.70, 35.60), (133.70, 34.55), (133.40, 34.42), (132.95, 34.30),
          (132.48, 34.34), (132.30, 34.18), (132.12, 34.05), (131.80, 33.98), (131.45, 34.02), (131.20, 33.95)]
SHIKOKU = [(132.55, 33.95), (132.85, 34.00), (133.20, 34.08), (133.60, 34.25), (133.70, 34.25), (133.70, 33.45),
           (133.30, 33.38), (133.00, 32.80), (132.60, 32.88), (132.45, 33.25), (132.05, 33.35), (132.40, 33.55)]
ROUTE = [(132.46, 34.39), (132.15, 34.10), (131.75, 34.05), (131.30, 34.05), (130.95, 33.95), (130.88, 33.88),
         (130.65, 33.60), (130.50, 33.38), (130.30, 33.25), (130.12, 33.05), (130.05, 32.84), (129.87, 32.75)]
# equirectangular with cos(33°) longitude scaling so the coastline keeps its true shape
_ASPECT = (LON1 - LON0) * math.cos(math.radians(33)) / (LAT1 - LAT0)
_MH = 1090
_MW = _MH * _ASPECT
MAP_BOX = (int(W * 1.08 / 2 - _MW / 2) - int(W * 0.04), 470, int(W * 1.08 / 2 + _MW / 2) - int(W * 0.04), 470 + _MH)


def _proj(lon, lat, off=(0, 0)):
    x0, y0, x1, y1 = MAP_BOX
    return (off[0] + x0 + (lon - LON0) / (LON1 - LON0) * (x1 - x0),
            off[1] + y1 - (lat - LAT0) / (LAT1 - LAT0) * (y1 - y0))


def _route_len(pts):
    return sum(math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1))


def r_map(t: float, dur: float) -> Image.Image:
    base = paper("MAP", tint=(204, 196, 178)).convert("RGBA")
    off = (int(W * 0.04), int(H * 0.04))
    # sea wash (twilight blue) and land (sage)
    wash(base, (0, 300, int(W * 1.08), 1700), (70, 96, 130), 0.36, 120, seed=11)
    land = Image.new("RGBA", base.size, (0, 0, 0, 0)); ld = ImageDraw.Draw(land)
    for poly in (KYUSHU, HONSHU, SHIKOKU):
        pts = [_proj(*p, off) for p in poly]
        ld.polygon(pts, fill=(196, 182, 140, 235))
    base.alpha_composite(land.filter(ImageFilter.GaussianBlur(2)))
    d = ImageDraw.Draw(base, "RGBA")
    for poly in (KYUSHU, HONSHU, SHIKOKU):  # ink coastline, drawn twice with jitter for a brush feel
        pts = [_proj(*p, off) for p in poly] + [_proj(*poly[0], off)]
        d.line(pts, fill=(*INK, 200), width=4, joint="curve")
        d.line([(x + 1.5, y + 1) for x, y in pts], fill=(*INK, 70), width=2, joint="curve")
    # animated route
    rpts = [_proj(*p, off) for p in ROUTE]
    total = _route_len(rpts)
    prog = ease((t - 0.35) / max(0.6, dur - 1.0))
    acc, drawn = 0.0, [rpts[0]]
    for i in range(len(rpts) - 1):
        seg = math.dist(rpts[i], rpts[i + 1])
        if acc + seg <= prog * total:
            drawn.append(rpts[i + 1]); acc += seg
        else:
            f = (prog * total - acc) / seg
            drawn.append((rpts[i][0] + f * (rpts[i + 1][0] - rpts[i][0]), rpts[i][1] + f * (rpts[i + 1][1] - rpts[i][1])))
            break
    # dashed rail line
    for i in range(len(drawn) - 1):
        (xa, ya), (xb, yb) = drawn[i], drawn[i + 1]
        L = math.dist((xa, ya), (xb, yb)); n = max(1, int(L / 22))
        for k in range(n):
            if k % 2 == 0:
                p0 = (xa + (xb - xa) * k / n, ya + (yb - ya) * k / n)
                p1 = (xa + (xb - xa) * min(1, (k + 1) / n), ya + (yb - ya) * min(1, (k + 1) / n))
                d.line([p0, p1], fill=(*EMBER, 255), width=9)
    hx, hy = drawn[-1]
    glow = Image.new("RGBA", base.size, (0, 0, 0, 0)); gd = ImageDraw.Draw(glow)
    gd.ellipse([hx - 34, hy - 34, hx + 34, hy + 34], fill=(*AMBER, 200))
    base.alpha_composite(glow.filter(ImageFilter.GaussianBlur(16)))
    d.ellipse([hx - 11, hy - 11, hx + 11, hy + 11], fill=(255, 236, 190, 255))
    # cities
    for (lon, lat), name, side, show in (((132.46, 34.39), "HIROSHIMA", "r", 0.0), ((129.87, 32.75), "NAGASAKI", "r", 0.97)):
        x, y = _proj(lon, lat, off)
        a = fade_in(t, 0.15) if show == 0 else ease((prog - 0.9) / 0.1)
        if a <= 0:
            continue
        col = (*INK, int(255 * a))
        d.ellipse([x - 16, y - 16, x + 16, y + 16], outline=col, width=6)
        d.ellipse([x - 6, y - 6, x + 6, y + 6], fill=col)
        if name == "NAGASAKI":
            d.text((x + 30, y), name, font=font(F_XB, 50), fill=col, anchor="lm")
        else:
            d.text((x, y - 44), name, font=font(F_XB, 50), fill=col, anchor="ms")
    cx = int(W * 1.08 / 2)
    a = fade_in(t, 0.2)
    layer_text(base, lambda dd: text_c(dd, (cx, 420), "THE OVERNIGHT TRAIN HOME", font(F_XB, 62), (*INK, 255), spacing=3), a)
    layer_text(base, lambda dd: text_c(dd, (cx, 1640), "≈ 300 KM  ·  AUG 7–8, 1945", font(F_SB, 52), (*INK_SOFT, 255), spacing=3), fade_in(t, 0.6))
    out = drift(base.convert("RGB"), t, dur, 1.0, 1.035)
    return grain(out, t, 6)


def r_fact(t: float, dur: float) -> Image.Image:
    """'Officially recognized' — nijū hibakusha card."""
    base = paper("FACT", tint=(208, 196, 170)).convert("RGBA")
    wash(base, (100, 500, 1060, 1500), AMBER, 0.25, 120, seed=21)
    cx = int(W * 1.08 / 2)
    layer_text(base, lambda d: d.text((cx, 700), "二重被爆者", font=font(F_JP, 150), fill=(*INK, 235), anchor="mm"), fade_in(t, 0.05))
    layer_text(base, lambda d: text_c(d, (cx, 860), "NIJŪ HIBAKUSHA", font(F_SB, 48), (*INK_SOFT, 255), spacing=8), fade_in(t, 0.2))
    layer_text(base, lambda d: d.line([(cx - 230, 930), (cx + 230, 930)], fill=(*EMBER, 255), width=6), fade_in(t, 0.3))
    a = fade_in(t, 0.4)
    layer_text(base, lambda d: text_c(d, (cx, 1030), "SURVIVOR OF", font(F_XB, 84), (*INK, 255), spacing=3), a, (1 - a) * 24)
    layer_text(base, lambda d: text_c(d, (cx, 1130), "BOTH BOMBINGS", font(F_XB, 84), (*EMBER, 255), spacing=3), a, (1 - a) * 24)
    layer_text(base, lambda d: text_c(d, (cx, 1260), "Officially recognized by Japan · 2009", font(F_MED, 44), (*INK_SOFT, 255)), fade_in(t, 0.7))
    out = drift(base.convert("RGB"), t, dur, 1.0, 1.03)
    return grain(out, t, 6)


def r_end(t: float, dur: float) -> Image.Image:
    base = paper("END", tint=(150, 136, 116), dark=0.55).convert("RGBA")
    wash(base, (200, 600, 980, 1300), EMBER, 0.20, 140, seed=31)
    cx = int(W * 1.08 / 2)
    a1, a2, a3 = fade_in(t, 0.25, 0.6), fade_in(t, 0.8, 0.6), fade_in(t, 1.6, 0.6)
    layer_text(base, lambda d: text_c(d, (cx, 820), "TSUTOMU YAMAGUCHI", font(F_XB, 78), (240, 230, 210, 255), spacing=4), a1)
    layer_text(base, lambda d: text_c(d, (cx, 915), "1916 – 2010", font(F_SB, 54), (*AMBER, 255), spacing=6), a1)
    layer_text(base, lambda d: text_c(d, (cx, 1040), "Engineer. Survivor. Voice for peace.", font(F_MED, 44), (210, 198, 178, 255)), a2)

    def brand(d):
        f = font(F_XB, 58); tw = f.getlength("STORYTOLD"); dot = 34
        x0 = cx - (dot + 24 + tw) / 2
        d.ellipse([x0, 1340 - dot / 2, x0 + dot, 1340 + dot / 2], fill=(229, 57, 53, 255))
        d.text((x0 + dot + 24, 1340), "STORYTOLD", font=f, fill=(245, 240, 230, 255), anchor="lm")
    layer_text(base, brand, a3)
    out = drift(base.convert("RGB"), t, dur, 1.0, 1.03)
    return grain(out, t, 6)


RENDERERS = {"P_HIRO": r_hiro, "P_NAGA": r_naga, "P_MAP": r_map, "P_FACT": r_fact, "P_END": r_end}


def render_insert(name: str, dur: float, pad: float) -> Path:
    OUT_I.mkdir(parents=True, exist_ok=True)
    out = OUT_I / f"{name}.mp4"
    n = int(round((dur + pad) * FPS))
    proc = subprocess.Popen(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
         "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-c:v", "libx264", "-preset", "medium", "-crf", "12",
         "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", str(out)],
        stdin=subprocess.PIPE)
    fn = RENDERERS[name]
    for i in range(n):
        proc.stdin.write(fn(i / FPS, dur + pad).convert("RGB").tobytes())
    proc.stdin.close(); proc.wait()
    print(f"insert {name}: {n} frames")
    return out


# ---------------------------------------------------------------------------
# Transparent overlays (composited by build_video.py)
# ---------------------------------------------------------------------------
def _shadow_text(im: Image.Image, xy, text, f, fill, anchor="mm", blur=10, stroke=0):
    sh = Image.new("RGBA", im.size, (0, 0, 0, 0)); sd = ImageDraw.Draw(sh)
    sd.text((xy[0] + 3, xy[1] + 5), text, font=f, fill=(0, 0, 0, 220), anchor=anchor, stroke_width=stroke + 5, stroke_fill=(0, 0, 0, 220))
    im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(blur)))
    ImageDraw.Draw(im).text(xy, text, font=f, fill=fill, anchor=anchor, stroke_width=stroke, stroke_fill=(0, 0, 0, 255))


def overlays() -> None:
    OUT_O.mkdir(parents=True, exist_ok=True)
    # Hook (first shot): upper third, clear of the caption zone (62-70 %)
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _shadow_text(im, (W // 2, 300), "A TRUE STORY · 1945", font(F_SB, 46), (*AMBER, 255))
    _shadow_text(im, (W // 2, 410), "HE SURVIVED", font(F_XB, 104), (255, 255, 255, 255), stroke=2)
    _shadow_text(im, (W // 2, 525), "BOTH", font(F_XB, 128), (*AMBER, 255), stroke=2)
    _shadow_text(im, (W // 2, 645), "ATOMIC BOMBS.", font(F_XB, 104), (255, 255, 255, 255), stroke=2)
    im.save(OUT_O / "hook.png")
    labels = {
        "label_name": ("TSUTOMU YAMAGUCHI", "Mitsubishi engineer · age 29", AMBER),
        "label_km": ("3 KM", "from ground zero", EMBER),
        "label_naga": ("NAGASAKI", "His hometown · 3 days later", AMBER),
    }
    for key, (title, sub, col) in labels.items():
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        d.rectangle([90, 250, 98, 380], fill=(*col, 255))
        _shadow_text(im, (122, 285), title, font(F_XB, 64 if len(title) < 12 else 54), (255, 255, 255, 255), anchor="lm")
        _shadow_text(im, (122, 352), sub, font(F_SB, 40), (255, 214, 140, 255), anchor="lm")
        im.save(OUT_O / f"{key}.png")
    print("overlays ok")


def main(only: list[str] | None = None) -> None:
    overlays()
    for c in timeline():
        if c["src"].startswith("P_") and (not only or c["src"] in only):
            render_insert(c["src"], c["dur"], pad=0.30)


if __name__ == "__main__":
    main(sys.argv[1:] or None)
