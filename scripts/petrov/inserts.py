#!/usr/bin/env python3
"""Procedural inserts & overlays for the Petrov 1983 Short (PIL -> ffmpeg, 1080x1920 @ 30 fps).

Why procedural: AI video garbles text, so every readable screen, document, number and
title is drawn here: amber-phosphor CRT screens (scanlines, bloom, flicker) and
steel-blue-lit Soviet paperwork with crimson stamps, matching the Higgsfield grade.

Outputs:
  out/petrov/inserts/P_*.mp4         full-frame insert shots (exact EDL durations)
  out/petrov/overlays/*.png          transparent overlays (titles, labels, START, radar HUD)
"""
from __future__ import annotations

import math
import random
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts/petrov"))
from edl import WORDS, timeline  # noqa: E402

W, H, FPS = 1080, 1920, 30
OUT_I = ROOT / "out/petrov/inserts"
OUT_O = ROOT / "out/petrov/overlays"

F_MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"
F_SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
F_SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
F_INTER_XB = "/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf"
F_INTER_SB = "/usr/share/fonts/opentype/inter/Inter-SemiBold.otf"

AMBER = (255, 179, 0)
AMBER_DIM = (150, 96, 10)
CRIMSON = (229, 57, 53)
STEEL = (16, 26, 32)
PAPER = (196, 188, 168)

_font_cache: dict = {}


def font(path: str, size: int) -> ImageFont.FreeTypeFont:
    key = (path, size)
    if key not in _font_cache:
        _font_cache[key] = ImageFont.truetype(path, size)
    return _font_cache[key]


def word_time(word: str, n: int = 1) -> float:
    return [w for w in WORDS if w["word"] == word][n - 1]["start"]


# ---------------------------------------------------------------------------
# CRT look
# ---------------------------------------------------------------------------
def _scanline_mask() -> Image.Image:
    arr = np.ones((H, W), np.float32)
    arr[::4, :] = 0.55
    arr[1::4, :] = 0.8
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    nx, ny = (xx - W / 2) / (W / 2), (yy - H / 2) / (H / 2)
    vig = np.clip(1.15 - 0.55 * (nx ** 2 + ny ** 2) ** 1.3, 0.0, 1.0)
    return Image.fromarray((arr * vig * 255).astype(np.uint8), "L")


SCAN = None


def crt_finish(content: Image.Image, t: float, seed: int = 0) -> Image.Image:
    """content: RGB on black. Adds bloom, scanlines, vignette, flicker, noise and a steel bezel tint."""
    global SCAN
    if SCAN is None:
        SCAN = _scanline_mask()
    glow = content.filter(ImageFilter.GaussianBlur(14))
    base = Image.blend(content, glow, 0.35)
    arr = np.asarray(base, np.float32) + np.asarray(glow, np.float32) * 0.9
    flick = 0.94 + 0.06 * math.sin(t * 47.0 + seed) + random.uniform(-0.02, 0.02)
    arr *= flick
    arr *= (np.asarray(SCAN, np.float32)[..., None] / 255.0)
    # faint steel-teal phosphor floor so blacks aren't dead black
    arr += np.array([6, 12, 14], np.float32)
    rng = np.random.default_rng(int(t * 1000) + seed)
    arr += rng.normal(0, 5, (H // 4, W // 4, 1)).repeat(4, 0).repeat(4, 1)
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")


def type_on(text: str, t: float, cps: float = 28.0) -> str:
    n = max(0, int(t * cps))
    return text[:n]


def centered(d: ImageDraw.ImageDraw, y: int, text: str, f, fill, anchor="mm"):
    d.text((W // 2, y), text, font=f, fill=fill, anchor=anchor)


# ---------------------------------------------------------------------------
# Insert renderers: fn(t, dur) -> RGB Image
# ---------------------------------------------------------------------------
def r_kal(t: float, dur: float) -> Image.Image:
    im = Image.new("RGB", (W, H)); d = ImageDraw.Draw(im)
    d.text((110, 470), "ТАСС  ·  01.09.1983  ·  ТЕЛЕТАЙП", font=font(F_MONO, 40), fill=AMBER_DIM)
    d.line([(110, 530), (970, 530)], fill=AMBER_DIM, width=3)
    lines = ["KOREAN AIR LINES", "FLIGHT 007", "BOEING 747", "", "SHOT DOWN BY", "SOVIET INTERCEPTOR", "NEAR SAKHALIN"]
    full = "\n".join(lines)
    shown = type_on(full, t, cps=62)
    y = 600
    for ln in shown.split("\n"):
        d.text((110, y), ln, font=font(F_MONO, 74), fill=AMBER)
        y += 96
    if int(t * 3) % 2 == 0:
        d.rectangle([110 + 44 * len(shown.split("\n")[-1]), y - 96, 150 + 44 * len(shown.split("\n")[-1]), y - 20], fill=AMBER)
    return crt_finish(im, t, 1)


SAKHALIN = [(0.18, 0.22), (0.22, 0.30), (0.20, 0.40), (0.24, 0.52), (0.22, 0.62), (0.27, 0.70), (0.25, 0.78)]
KAMCHATKA = [(0.70, 0.10), (0.78, 0.18), (0.82, 0.30), (0.78, 0.42), (0.72, 0.36), (0.68, 0.22)]
MAINLAND = [(0.0, 0.10), (0.08, 0.30), (0.05, 0.50), (0.10, 0.72), (0.06, 0.90)]


def _poly(d, pts, box, fill, width=5):
    x0, y0, x1, y1 = box
    d.line([(x0 + px * (x1 - x0), y0 + py * (y1 - y0)) for px, py in pts], fill=fill, width=width, joint="curve")


def r_kalmap(t: float, dur: float) -> Image.Image:
    im = Image.new("RGB", (W, H)); d = ImageDraw.Draw(im)
    box = (90, 420, 990, 1300)
    for gx in range(6):
        x = box[0] + gx * (box[2] - box[0]) / 5
        d.line([(x, box[1]), (x, box[3])], fill=(60, 40, 6), width=2)
    for gy in range(6):
        y = box[1] + gy * (box[3] - box[1]) / 5
        d.line([(box[0], y), (box[2], y)], fill=(60, 40, 6), width=2)
    for pts in (SAKHALIN, KAMCHATKA, MAINLAND):
        _poly(d, pts, box, AMBER, 6)
    d.text((box[0] + 30, box[1] + 0.82 * (box[3] - box[1])), "САХАЛИН", font=font(F_MONO, 34), fill=AMBER_DIM)
    d.text((box[0] + 0.62 * (box[2] - box[0]), box[1] + 0.46 * (box[3] - box[1])), "КАМЧАТКА", font=font(F_MONO, 34), fill=AMBER_DIM)
    # flight path from the east, dashed, progressing with t
    path = [(0.98, 0.05), (0.80, 0.42), (0.55, 0.55), (0.30, 0.56)]
    prog = min(1.0, t / (dur * 0.7))
    pts = []
    total = len(path) - 1
    for i in range(total):
        for k in range(20):
            u = (i + k / 20) / total
            if u > prog:
                break
            a, b = path[i], path[i + 1]
            pts.append((a[0] + (b[0] - a[0]) * k / 20, a[1] + (b[1] - a[1]) * k / 20))
    for i in range(0, len(pts) - 1, 2):
        _poly(d, [pts[i], pts[i + 1]], box, (255, 220, 120), 5)
    if prog >= 1.0 and int(t * 6) % 2 == 0:
        x = box[0] + 0.30 * (box[2] - box[0]); y = box[1] + 0.56 * (box[3] - box[1])
        d.line([(x - 40, y - 40), (x + 40, y + 40)], fill=CRIMSON, width=12)
        d.line([(x - 40, y + 40), (x + 40, y - 40)], fill=CRIMSON, width=12)
    d.text((110, 330), "KAL 007  ·  01 SEP 1983", font=font(F_MONO, 54), fill=AMBER)
    return crt_finish(im, t, 2)


def r_269(t: float, dur: float) -> Image.Image:
    im = Image.new("RGB", (W, H), (8, 10, 13)); d = ImageDraw.Draw(im)
    n = int(min(1.0, (t / 0.9) ** 0.6) * 269)
    glow = Image.new("RGB", (W, H)); gd = ImageDraw.Draw(glow)
    centered(gd, 760, f"{n}", font(F_INTER_XB, 330), CRIMSON)
    im = Image.composite(glow, im, glow.convert("L"))
    im = Image.blend(im, im.filter(ImageFilter.GaussianBlur(22)), 0.25)
    d = ImageDraw.Draw(im)
    centered(d, 760, f"{n}", font(F_INTER_XB, 330), (245, 70, 64))
    a = int(255 * min(1.0, max(0.0, (t - 0.5) / 0.4)))
    centered(d, 1000, "PEOPLE KILLED", font(F_INTER_XB, 72), (a, a, a))
    centered(d, 1080, "THE WORLD ON THE EDGE", font(F_INTER_SB, 44), (int(a * 0.7), int(a * 0.75), int(a * 0.8)))
    arr = np.asarray(im, np.float32)
    arr += np.random.default_rng(int(t * 997)).normal(0, 6, (H // 3, W // 3, 1)).repeat(3, 0).repeat(3, 1)
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


def r_count(t: float, dur: float, t0: float) -> Image.Image:
    im = Image.new("RGB", (W, H)); d = ImageDraw.Draw(im)
    marks = [word_time("second."), word_time("third."), word_time("fourth."), word_time("fifth.")]
    n = 1 + sum(1 for m in marks if t0 + t >= m - 0.05)
    since = min([t0 + t - m for m in marks if t0 + t >= m - 0.05] or [9])
    d.text((110, 380), "ОКО  ·  СПРН  ·  БОЕВОЙ РЕЖИМ", font=font(F_MONO, 40), fill=AMBER_DIM)
    d.line([(110, 440), (970, 440)], fill=AMBER_DIM, width=3)
    d.text((110, 500), "ПУСК МБР  /  ICBM LAUNCH", font=font(F_MONO, 50), fill=AMBER)
    d.text((110, 570), "ИСТОЧНИК: США  ·  MINUTEMAN", font=font(F_MONO, 42), fill=AMBER)
    centered(d, 830, f"{n}", font(F_MONO, 400), (255, 200, 60))
    centered(d, 1040, "РАКЕТ / MISSILES", font(F_MONO, 54), AMBER)
    d.text((110, 1100), "ДОСТОВЕРНОСТЬ: ВЫСШАЯ", font=font(F_MONO, 44), fill=AMBER)
    if since < 0.35 or int(t * 4) % 2 == 0:
        d.rectangle([60, 300, 1020, 1185], outline=CRIMSON, width=10 if since < 0.35 else 5)
    return crt_finish(im, t, 3)


US = (0.22, 0.78)
USSR = (0.72, 0.18)


def _arc(d, a, b, box, color, width, prog=1.0, bend=0.18, jitter=(0, 0)):
    x0, y0, x1, y1 = box
    ax, ay = a[0] + jitter[0], a[1]
    bx, by = b[0] + jitter[1], b[1]
    pts = []
    for k in range(int(40 * prog) + 1):
        u = k / 40
        mx = ax + (bx - ax) * u - bend * math.sin(math.pi * u)
        my = ay + (by - ay) * u - bend * 0.6 * math.sin(math.pi * u)
        pts.append((x0 + mx * (x1 - x0), y0 + my * (y1 - y0)))
    if len(pts) > 1:
        d.line(pts, fill=color, width=width)


def _strike_map(d, box):
    x0, y0, x1, y1 = box
    d.rectangle(box, outline=AMBER_DIM, width=3)
    d.ellipse([x0 + 0.08 * (x1 - x0), y0 + 0.62 * (y1 - y0), x0 + 0.38 * (x1 - x0), y0 + 0.92 * (y1 - y0)], outline=AMBER_DIM, width=4)
    d.ellipse([x0 + 0.52 * (x1 - x0), y0 + 0.04 * (y1 - y0), x0 + 0.95 * (x1 - x0), y0 + 0.34 * (y1 - y0)], outline=AMBER_DIM, width=4)
    d.text((x0 + 0.12 * (x1 - x0), y0 + 0.93 * (y1 - y0)), "США", font=font(F_MONO, 40), fill=AMBER_DIM)
    d.text((x0 + 0.66 * (x1 - x0), y0 + 0.35 * (y1 - y0)), "СССР", font=font(F_MONO, 40), fill=AMBER_DIM)


def r_five(t: float, dur: float) -> Image.Image:
    im = Image.new("RGB", (W, H)); d = ImageDraw.Draw(im)
    box = (110, 430, 970, 1290)
    _strike_map(d, box)
    for i in range(5):
        p = min(1.0, max(0.0, (t - i * 0.12) / 1.2))
        _arc(d, US, USSR, box, (255, 200, 60), 6, p, bend=0.10 + i * 0.03, jitter=(i * 0.02 - 0.04, i * 0.015))
    d.text((110, 330), "ПОДТВЕРЖДЕНО: 5 ЦЕЛЕЙ", font=font(F_MONO, 50), fill=AMBER)
    centered(d, 1460, "ONLY FIVE?", font(F_MONO, 84), (255, 200, 60))
    return crt_finish(im, t, 4)


def r_hundreds(t: float, dur: float) -> Image.Image:
    im = Image.new("RGB", (W, H)); d = ImageDraw.Draw(im)
    box = (110, 430, 970, 1290)
    _strike_map(d, box)
    rng = random.Random(83)
    n = int(min(1.0, t / 1.4) * 260)
    for i in range(260):
        jx, jy, bend = rng.uniform(-0.12, 0.12), rng.uniform(-0.16, 0.16), rng.uniform(0.05, 0.35)
        if i >= n:
            break
        _arc(d, US, USSR, box, (255, 120, 40) if i % 7 else CRIMSON, 2, 1.0, bend=bend, jitter=(jx, jy))
    centered(d, 330, "A REAL FIRST STRIKE", font(F_MONO, 56), AMBER)
    centered(d, 1470, "HUNDREDS", font(F_MONO, 110), CRIMSON)
    return crt_finish(im, t, 5)


def r_report(t: float, dur: float) -> Image.Image:
    im = Image.new("RGB", (W, H)); d = ImageDraw.Draw(im)
    d.text((110, 470), "ДОКЛАД  ·  ДЕЖУРНЫЙ ОФИЦЕР", font=font(F_MONO, 42), fill=AMBER_DIM)
    d.line([(110, 530), (970, 530)], fill=AMBER_DIM, width=3)
    body = "ЛОЖНАЯ\nТРЕВОГА\n\nFALSE\nALARM"
    shown = type_on(body, t, cps=24)
    y = 620
    for i, ln in enumerate(shown.split("\n")):
        f = font(F_MONO, 120 if i < 2 else 96)
        d.text((110, y), ln, font=f, fill=AMBER if i < 2 else (255, 215, 120))
        y += 150 if i < 2 else 118
    return crt_finish(im, t, 6)


def r_sun(t: float, dur: float) -> Image.Image:
    im = Image.new("RGB", (W, H)); d = ImageDraw.Draw(im)
    # Earth limb
    d.arc([-700, 1150, 1780, 3600], 200, 340, fill=AMBER, width=6)
    # clouds
    for cx in (380, 470, 560):
        d.ellipse([cx - 70, 1270, cx + 70, 1340], outline=(255, 215, 120), width=4)
    # satellite (top right)
    sx, sy = 820, 520
    d.rectangle([sx - 26, sy - 26, sx + 26, sy + 26], outline=AMBER, width=5)
    d.line([(sx - 120, sy), (sx - 26, sy)], fill=AMBER, width=5); d.line([(sx + 26, sy), (sx + 120, sy)], fill=AMBER, width=5)
    # sun (top left)
    d.ellipse([90, 380, 230, 520], outline=(255, 220, 120), width=6)
    p = min(1.0, t / (dur * 0.6))
    # incoming ray sun -> clouds, reflected ray clouds -> satellite
    def seg(a, b, u):
        return (a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u)
    s, c, k = (190, 500), (470, 1290), (sx, sy + 30)
    d.line([s, seg(s, c, min(1, p * 2))], fill=(255, 225, 140), width=7)
    if p > 0.5:
        d.line([c, seg(c, k, (p - 0.5) * 2)], fill=CRIMSON, width=8)
    d.text((110, 1480), "SUNLIGHT ON HIGH CLOUDS", font=font(F_MONO, 54), fill=AMBER)
    d.text((110, 1550), "= FALSE LAUNCH SIGNAL", font=font(F_MONO, 54), fill=CRIMSON)
    return crt_finish(im, t, 7)


def _paper_base(seed: int) -> Image.Image:
    rng = np.random.default_rng(seed)
    noise = rng.normal(0, 1, (H // 6, W // 6)).astype(np.float32)
    noise = np.asarray(Image.fromarray(((noise * 18) + 128).clip(0, 255).astype(np.uint8)).resize((W, H), Image.BICUBIC), np.float32)
    base = np.zeros((H, W, 3), np.float32)
    # steel-blue desk, paper sheet in cold light
    base[:] = (14, 22, 28)
    x0, y0, x1, y1 = 120, 300, 960, 1500
    sheet = np.array(PAPER, np.float32) * 0.78
    base[y0:y1, x0:x1] = sheet + (noise[y0:y1, x0:x1, None] - 128) * 0.35
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    light = np.clip(1.25 - ((xx - 400) ** 2 + (yy - 700) ** 2) / (1300 ** 2), 0.35, 1.2)
    base *= light[..., None]
    base[..., 2] *= 1.06  # cool cast
    return Image.fromarray(base.clip(0, 255).astype(np.uint8))


PAPER_A = None


def _stamp(im: Image.Image, text: str, sub: str, cx: int, cy: int, angle: float, t_since: float) -> Image.Image:
    if t_since < 0:
        return im
    s = 1.0 + 0.35 * max(0.0, 1 - t_since / 0.12)
    layer = Image.new("RGBA", (900, 360), (0, 0, 0, 0)); d = ImageDraw.Draw(layer)
    d.rounded_rectangle([20, 20, 880, 340], 18, outline=(200, 30, 30, 230), width=14)
    d.text((450, 150), text, font=font(F_SANS, 118 if len(text) < 9 else 84), fill=(205, 32, 32, 235), anchor="mm")
    if sub:
        d.text((450, 275), sub, font=font(F_SANS, 46), fill=(205, 32, 32, 220), anchor="mm")
    layer = layer.resize((int(900 * s), int(360 * s)), Image.LANCZOS).rotate(angle, expand=True, resample=Image.BICUBIC)
    im = im.copy(); im.paste(layer, (cx - layer.width // 2, cy - layer.height // 2), layer)
    return im


def _doc_text(d: ImageDraw.ImageDraw, lines):
    y = 380
    for txt, size, col in lines:
        d.text((180, y), txt, font=font(F_SERIF if size > 44 else F_MONO, size), fill=col)
        y += int(size * 1.55)


def r_reprimand(t: float, dur: float, t0: float) -> Image.Image:
    global PAPER_A
    if PAPER_A is None:
        PAPER_A = _paper_base(7)
    im = PAPER_A.copy(); d = ImageDraw.Draw(im)
    ink = (38, 36, 40)
    _doc_text(d, [("ПРИКАЗ", 64, ink), ("ORDER  ·  1983", 34, ink), ("", 30, ink),
                  ("Подполковник С. Е. Петров", 38, ink), ("Lt. Col. S. Y. Petrov", 34, ink), ("", 30, ink),
                  ("Неполная запись в", 38, ink), ("боевом журнале.", 38, ink), ("Incomplete entries in", 34, ink), ("the combat log.", 34, ink)])
    im = _stamp(im, "ВЫГОВОР", "REPRIMAND", 560, 1010, 9, t0 + t - word_time("reprimanded"))
    return _grain(im, t)


def r_secret(t: float, dur: float, t0: float) -> Image.Image:
    global PAPER_A
    if PAPER_A is None:
        PAPER_A = _paper_base(7)
    im = PAPER_A.copy(); d = ImageDraw.Draw(im)
    ink = (38, 36, 40)
    _doc_text(d, [("ДЕЛО № 26-09-83", 56, ink), ("CASE FILE", 34, ink), ("", 30, ink),
                  ("Серпухов-15. Ложное", 38, ink), ("срабатывание СПРН «Око».", 38, ink), ("Serpukhov-15. Oko false", 34, ink), ("launch detection.", 34, ink)])
    im = _stamp(im, "СОВЕРШЕННО", "СЕКРЕТНО · TOP SECRET", 540, 960, -7, t0 + t - word_time("secret"))
    ts = t0 + t - word_time("nineteen-nineties.")
    if ts > 0:
        d = ImageDraw.Draw(im)
        a = int(255 * min(1.0, ts / 0.3))
        d.rectangle([120, 1580, 960, 1700], fill=(10, 12, 14))
        centered(d, 1640, "KEPT SECRET UNTIL 1998", font(F_INTER_XB, 58), (a, int(a * 0.71), 0))
    return _grain(im, t)


def _grain(im: Image.Image, t: float) -> Image.Image:
    arr = np.asarray(im, np.float32)
    arr += np.random.default_rng(int(t * 991)).normal(0, 7, (H // 3, W // 3, 1)).repeat(3, 0).repeat(3, 1)
    return Image.fromarray(arr.clip(0, 255).astype(np.uint8))


def r_end(t: float, dur: float) -> Image.Image:
    im = Image.new("RGB", (W, H), (7, 11, 14)); d = ImageDraw.Draw(im)
    a = min(1.0, t / 0.6)
    c = lambda rgb, k=1.0: tuple(int(v * a * k) for v in rgb)
    centered(d, 760, "STANISLAV PETROV", font(F_INTER_XB, 92), c((255, 255, 255)))
    centered(d, 860, "1939 – 2017", font(F_INTER_SB, 54), c(AMBER))
    d.line([(390, 950), (690, 950)], fill=c(CRIMSON), width=5)
    centered(d, 1040, "26 · 09 · 1983", font(F_MONO, 46), c((170, 185, 195)))
    d.ellipse([W // 2 - 170, 1686, W // 2 - 142, 1714], fill=c(CRIMSON))
    d.text((W // 2 - 120, 1700), "STORYTOLD", font=font(F_INTER_XB, 48), fill=c((255, 255, 255), 0.9), anchor="lm")
    return _grain(Image.blend(im, im.filter(ImageFilter.GaussianBlur(8)), 0.15), t)


RENDERERS = {
    "P_KAL": r_kal, "P_KALMAP": r_kalmap, "P_269": r_269, "P_COUNT": r_count, "P_FIVE": r_five,
    "P_HUNDREDS": r_hundreds, "P_REPORT": r_report, "P_SUN": r_sun, "P_REPRIMAND": r_reprimand,
    "P_SECRET": r_secret, "P_END": r_end,
}
NEEDS_T0 = {"P_COUNT", "P_REPRIMAND", "P_SECRET"}


def render_insert(name: str, dur: float, t0: float, pad: float) -> Path:
    OUT_I.mkdir(parents=True, exist_ok=True)
    out = OUT_I / f"{name}.mp4"
    n = int(round((dur + pad) * FPS))
    proc = subprocess.Popen(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
         "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-c:v", "libx264", "-preset", "medium", "-crf", "12",
         "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", str(out)],
        stdin=subprocess.PIPE)
    fn = RENDERERS[name]
    random.seed(hash(name) & 0xFFFF)
    for i in range(n):
        t = i / FPS
        im = fn(t, dur, t0) if name in NEEDS_T0 else fn(t, dur)
        proc.stdin.write(im.convert("RGB").tobytes())
    proc.stdin.close(); proc.wait()
    print(f"insert {name}: {n} frames")
    return out


# ---------------------------------------------------------------------------
# Transparent overlays (composited by build_video.py)
# ---------------------------------------------------------------------------
def _shadow_text(im: Image.Image, xy, text, f, fill, anchor="mm", blur=10, stroke=0):
    sh = Image.new("RGBA", im.size, (0, 0, 0, 0)); sd = ImageDraw.Draw(sh)
    sd.text((xy[0] + 3, xy[1] + 5), text, font=f, fill=(0, 0, 0, 220), anchor=anchor, stroke_width=stroke + 4, stroke_fill=(0, 0, 0, 220))
    im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(blur)))
    ImageDraw.Draw(im).text(xy, text, font=f, fill=fill, anchor=anchor, stroke_width=stroke, stroke_fill=(0, 0, 0, 255))


def overlays() -> None:
    OUT_O.mkdir(parents=True, exist_ok=True)
    # Hook title (cut 1)
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _shadow_text(im, (W // 2, 300), "26 · 09 · 1983", font(F_MONO, 56), (255, 179, 0, 255))
    _shadow_text(im, (W // 2, 410), "ONE MAN.", font(F_INTER_XB, 96), (255, 255, 255, 255), stroke=2)
    _shadow_text(im, (W // 2, 515), "FIVE MISSILES.", font(F_INTER_XB, 96), (229, 57, 53, 255), stroke=2)
    _shadow_text(im, (W // 2, 620), "MINUTES TO DECIDE.", font(F_INTER_XB, 80), (255, 255, 255, 255), stroke=2)
    im.save(OUT_O / "date.png")
    # Location / name labels (top-left lower-third style, kept above caption zone)
    for key, (title, sub) in {"label_loc": ("SERPUKHOV-15", "Early-warning bunker · near Moscow"),
                              "label_name": ("LT. COL. STANISLAV PETROV", "Duty officer · age 44")}.items():
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        d.rectangle([90, 250, 98, 380], fill=(229, 57, 53, 255))
        _shadow_text(im, (122, 285), title, font(F_INTER_XB, 58 if len(title) < 16 else 46), (255, 255, 255, 255), anchor="lm")
        _shadow_text(im, (122, 350), sub, font(F_INTER_SB, 38), (255, 196, 80, 255), anchor="lm")
        im.save(OUT_O / f"{key}.png")
    # START banner (cut with H06) — glowing Cyrillic + English, upper third
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0)); gd = ImageDraw.Draw(glow)
    gd.rounded_rectangle([120, 250, 960, 560], 16, fill=(229, 40, 36, 200))
    im.alpha_composite(glow.filter(ImageFilter.GaussianBlur(40)))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([140, 270, 940, 540], 12, fill=(150, 10, 10, 235), outline=(255, 120, 110, 255), width=6)
    d.text((W // 2, 385), "СТАРТ", font=font(F_SANS, 170), fill=(255, 236, 230, 255), anchor="mm")
    d.text((W // 2, 500), "LAUNCH", font=font(F_MONO, 46), fill=(255, 190, 180, 255), anchor="mm")
    im.save(OUT_O / "start.png")
    # Ground-radar HUD (cut with H11)
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im); d.rounded_rectangle([140, 240, 940, 420], 10, fill=(10, 14, 12, 190), outline=(255, 179, 0, 255), width=4)
    d.text((W // 2, 300), "РЛС: ЦЕЛЕЙ НЕТ", font=font(F_MONO, 60), fill=(255, 179, 0, 255), anchor="mm")
    d.text((W // 2, 370), "GROUND RADAR: NO CONTACT", font=font(F_MONO, 40), fill=(255, 220, 140, 255), anchor="mm")
    im.save(OUT_O / "nocontact.png")
    print("overlays ok")


def main(only: list[str] | None = None) -> None:
    overlays()
    for c in timeline():
        if c["src"].startswith("P_") and (not only or c["src"] in only):
            render_insert(c["src"], c["dur"], c["start"], pad=0.30)


if __name__ == "__main__":
    main(sys.argv[1:] or None)
