#!/usr/bin/env python3
"""Yamaguchi 1945 thumbnails — lossless PNG, 1080x1920 covers + 1280x720 landscape,
each concept in a branded (● STORYTOLD) and an unbranded version: 3 concepts x 2 sizes x 2 = 12 PNGs.

Bases: 2K Higgsfield plates (gpt_image_2_6, 9:16 and 16:9 composed separately) in out/yamaguchi/thumbnails/T*.png
Output: out/yamaguchi/thumbs_final/*.png  (copied to docs/thumbnails/yamaguchi-1945/ for the repo)
"""
from __future__ import annotations

import shutil
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "out/yamaguchi/thumbnails"
OUT = ROOT / "out/yamaguchi/thumbs_final"
DOCS = ROOT / "docs/thumbnails/yamaguchi-1945"
XB = "/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf"
SB = "/usr/share/fonts/opentype/inter/Inter-SemiBold.otf"
WHITE, AMBER, EMBER, INK, RED = (255, 255, 255), (255, 179, 0), (214, 82, 30), (28, 22, 18), (229, 57, 53)

# mode: "ink" = dark text on the white flash sky; "light" = white text over a shaded zone
CONCEPTS = {
    "white-sky": {
        "key": "T1", "mode": "ink",
        "lines": [("HE SURVIVED", INK), ("BOTH", EMBER), ("ATOMIC BOMBS", INK)],
        "kicker": "HIROSHIMA · NAGASAKI · 1945",
        "v_zone": (0.17, 0.40), "l_zone": ("right", 0.12, 0.52, 0.66),
    },
    "twilight-train": {
        "key": "T2", "mode": "light",
        "lines": [("HE WAS GOING", WHITE), ("HOME…", WHITE), ("TO NAGASAKI.", AMBER)],
        "kicker": "AUG 7, 1945 · HIROSHIMA → NAGASAKI",
        "v_zone": (0.68, 0.90), "l_zone": ("left", 0.20, 0.80, 0.27),
    },
    "office-window": {
        "key": "T3", "mode": "light",
        "lines": [("HIS BOSS LAUGHED.", WHITE), ("THEN THE WINDOW", WHITE), ("TURNED WHITE.", AMBER)],
        "kicker": "NAGASAKI · AUG 9 · 11:02 AM",
        "v_zone": (0.70, 0.91), "l_zone": ("left", 0.22, 0.80, 0.30),
    },
}


def font(path, size):
    return ImageFont.truetype(path, size)


def cover(im: Image.Image, w: int, h: int) -> Image.Image:
    s = max(w / im.width, h / im.height)
    r = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x, y = (r.width - w) // 2, (r.height - h) // 2
    return r.crop((x, y, x + w, y + h))


def grade(im: Image.Image) -> Image.Image:
    a = np.asarray(im.convert("RGB"), np.float32) / 255
    a = np.clip((a - 0.5) * 1.06 + 0.5, 0, 1)
    return Image.fromarray((a * 255).astype(np.uint8))


def shade_band(im: Image.Image, top: float, bottom: float, strength=0.62) -> Image.Image:
    w, h = im.size
    yy = np.linspace(0, 1, h)[:, None]
    mid, half = (top + bottom) / 2, (bottom - top) / 2 + 0.10
    g = np.clip(1 - np.abs(yy - mid) / half, 0, 1) ** 0.8 * strength
    g = np.repeat(g, w, 1)
    return Image.fromarray((np.asarray(im, np.float32) * (1 - g[..., None])).clip(0, 255).astype(np.uint8))


def shade_side(im: Image.Image, side: str, strength=0.72) -> Image.Image:
    w, h = im.size
    xx = np.linspace(0, 1, w)[None, :]
    g = np.clip((1 - xx if side == "left" else xx) * 1.5 - 0.35, 0, 1) * strength
    g = np.repeat(g, h, 0)
    return Image.fromarray((np.asarray(im, np.float32) * (1 - g[..., None])).clip(0, 255).astype(np.uint8))


def text(im: Image.Image, xy, s, f, fill, mode: str, anchor="mm", stroke=4):
    # transparent pixels carry the halo colour, so the blur never drags black into the glow
    layer = Image.new("RGBA", im.size, (255, 250, 238, 0) if mode == "ink" else (0, 0, 0, 0)); d = ImageDraw.Draw(layer)
    if mode == "ink":   # soft warm-white halo so ink reads on the flash
        d.text(xy, s, font=f, fill=(255, 250, 238, 230), anchor=anchor, stroke_width=stroke + 10, stroke_fill=(255, 250, 238, 230))
        im.alpha_composite(layer.filter(ImageFilter.GaussianBlur(14)))
        ImageDraw.Draw(im).text(xy, s, font=f, fill=fill, anchor=anchor)
    else:
        d.text((xy[0] + 4, xy[1] + 8), s, font=f, fill=(0, 0, 0, 210), anchor=anchor, stroke_width=stroke + 6, stroke_fill=(0, 0, 0, 210))
        im.alpha_composite(layer.filter(ImageFilter.GaussianBlur(12)))
        ImageDraw.Draw(im).text(xy, s, font=f, fill=fill, anchor=anchor, stroke_width=stroke, stroke_fill=(0, 0, 0))


def fit_size(lines, max_w, start, path=XB):
    size = start
    while size > 30 and max(font(path, size).getlength(t) for t, _ in lines) > max_w:
        size -= 4
    return size


def brand(im: Image.Image, x: int, y: int, size: int, mode: str):
    f = font(XB, size)
    tw, dot = f.getlength("STORYTOLD"), int(size * 0.62)
    x0 = int(x - (dot + size * 0.45 + tw) / 2)
    ImageDraw.Draw(im).ellipse([x0, y - dot // 2, x0 + dot, y + dot // 2], fill=RED)
    text(im, (x0 + dot + size * 0.45, y), "STORYTOLD", f, INK if mode == "ink" else WHITE, mode, anchor="lm", stroke=2)


def kicker_color(mode):
    return (120, 52, 20) if mode == "ink" else AMBER


def vertical(c: dict, base: Image.Image, branded: bool) -> Image.Image:
    im = grade(cover(base, 1080, 1920))
    top, bot = c["v_zone"]
    if c["mode"] == "light":
        im = shade_band(im, top, bot)
    im = im.convert("RGBA")
    lines, mode = c["lines"], c["mode"]
    size = fit_size(lines, 920, 150)
    lh = int(size * 1.04)
    y = int(1920 * (top + bot) / 2 - lh * (len(lines) - 1) / 2 + lh * 0.25)
    text(im, (540, y - int(lh * 0.95)), c["kicker"], font(SB, 42), kicker_color(mode), mode, stroke=2)
    for i, (t, col) in enumerate(lines):
        text(im, (540, y + i * lh), t, font(XB, size), col, mode)
    if branded:
        brand(im, 540, 140 if mode == "light" or top > 0.3 else 1780, 46, mode if top <= 0.3 else "light")
    return im.convert("RGB")


def landscape(c: dict, base: Image.Image, branded: bool) -> Image.Image:
    im = grade(cover(base, 1280, 720))
    side, top, bot, cxf = c["l_zone"]
    mode = c["mode"]
    if mode == "light":
        im = shade_side(im, side)
    im = im.convert("RGBA")
    lines = c["lines"]
    cx = int(1280 * cxf)
    size = fit_size(lines, 600, 110)
    lh = int(size * 1.05)
    y = int(720 * (top + bot) / 2 - lh * (len(lines) - 1) / 2 + lh * 0.25)
    text(im, (cx, y - int(lh * 0.95)), c["kicker"], font(SB, 26), kicker_color(mode), mode, stroke=2)
    for i, (t, col) in enumerate(lines):
        text(im, (cx, y + i * lh), t, font(XB, size), col, mode)
    if branded:
        brand(im, cx, 672 if mode == "light" else 48, 30, mode)
    return im.convert("RGB")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True); DOCS.mkdir(parents=True, exist_ok=True)
    made = []
    for name, c in CONCEPTS.items():
        bv = Image.open(SRC / f"{c['key']}_9x16.png").convert("RGB")
        bl = Image.open(SRC / f"{c['key']}_16x9.png").convert("RGB")
        for branded in (True, False):
            tag = "branded" if branded else "unbranded"
            p = OUT / f"yamaguchi-{name}-1080x1920-{tag}.png"; vertical(c, bv, branded).save(p, optimize=True); made.append(p)
            p = OUT / f"yamaguchi-{name}-1280x720-{tag}.png"; landscape(c, bl, branded).save(p, optimize=True); made.append(p)
    for p in made:
        shutil.copy2(p, DOCS / p.name)
    print(f"{len(made)} thumbnails -> {DOCS.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
