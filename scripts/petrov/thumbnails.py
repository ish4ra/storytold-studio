#!/usr/bin/env python3
"""Petrov 1983 thumbnails — lossless PNG, 1080x1920 covers + 1280x720 landscape,
each concept in a branded (● STORYTOLD) and an unbranded version. No arrows / circles.

Bases: 2K AI-upscaled Higgsfield keyframes in out/petrov/thumbs_src/<name>.png
Output: out/petrov/thumbnails/*.png  (copied to docs/thumbnails/petrov-1983/ for the repo)
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "out/petrov/thumbs_src"
OUT = ROOT / "out/petrov/thumbnails"
XB = "/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf"
SB = "/usr/share/fonts/opentype/inter/Inter-SemiBold.otf"
SANS_B = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"
WHITE, RED, AMBER = (255, 255, 255), (229, 57, 53), (255, 179, 0)

# name: (base image, landscape focus y (0-1), landscape text side, headline lines [(text, colour)], kicker)
CONCEPTS = {
    "red-phone": ("H09", 0.62, "left",
                  [("5 NUCLEAR", WHITE), ("MISSILES.", RED), ("ONE PHONE", WHITE), ("CALL.", RED)], "26 · 09 · 1983"),
    "start-alarm": ("H06", 0.185, "bottom",
                    [("THE MAN WHO", WHITE), ("STOPPED", WHITE), ("WORLD WAR III", RED)], "SERPUKHOV-15 · 1983"),
    "doubt-eyes": ("H08", 0.40, "left",
                   [("HE DOUBTED", WHITE), ("THE MACHINE.", RED)], "AND THE WORLD LIVED · 1983"),
    "dawn-silhouette": ("H14", 0.48, "left",
                        [("NO MEDAL.", WHITE), ("JUST A", WHITE), ("REPRIMAND.", RED)], "THE MAN WHO SAVED THE WORLD · 1983"),
}


def font(path, size):
    return ImageFont.truetype(path, size)


def cover(im: Image.Image, w: int, h: int, focus_y: float = 0.5) -> Image.Image:
    s = max(w / im.width, h / im.height)
    r = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x = (r.width - w) // 2
    y = int(min(max(0, focus_y * r.height - h / 2), r.height - h))
    return r.crop((x, y, x + w, y + h))


def grade(im: Image.Image) -> Image.Image:
    a = np.asarray(im.convert("RGB"), np.float32) / 255
    a = np.clip((a - 0.5) * 1.08 + 0.5, 0, 1)                     # a touch more contrast
    sh = (1 - a.mean(2, keepdims=True)) ** 2
    a += sh * np.array([-0.015, 0.0, 0.03])                       # steel-teal shadows
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))


def shade(im: Image.Image, top: float, bottom: float, side: str | None = None) -> Image.Image:
    """Darken the region under the headline so it reads at phone size."""
    w, h = im.size
    g = np.zeros((h, w), np.float32)
    yy = np.linspace(0, 1, h)[:, None]
    g += np.clip(1 - np.abs(yy - (top + bottom) / 2) / ((bottom - top) / 2 + 0.12), 0, 1) * 0.72
    if side:
        xx = np.linspace(0, 1, w)[None, :]
        g = np.clip((1 - xx if side == "left" else xx) * 1.25 - 0.15, 0, 1) * 0.82 + g * 0
    a = np.asarray(im, np.float32) * (1 - g[..., None])
    return Image.fromarray(a.clip(0, 255).astype(np.uint8))


def text(im: Image.Image, xy, s, f, fill, anchor="mm", stroke=4):
    layer = Image.new("RGBA", im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(layer)
    d.text((xy[0] + 4, xy[1] + 8), s, font=f, fill=(0, 0, 0, 200), anchor=anchor, stroke_width=stroke + 6, stroke_fill=(0, 0, 0, 200))
    im.alpha_composite(layer.filter(ImageFilter.GaussianBlur(12)))
    ImageDraw.Draw(im).text(xy, s, font=f, fill=fill, anchor=anchor, stroke_width=stroke, stroke_fill=(0, 0, 0))


def fit_size(lines, max_w, start, path=XB):
    size = start
    while size > 30 and max(font(path, size).getlength(t) for t, _ in lines) > max_w:
        size -= 4
    return size


def brand(im: Image.Image, x: int, y: int, size: int, anchor_center=True):
    f = font(XB, size)
    tw = f.getlength("STORYTOLD")
    dot = int(size * 0.62)
    total = dot + size * 0.45 + tw
    x0 = int(x - total / 2) if anchor_center else x
    d = ImageDraw.Draw(im)
    d.ellipse([x0, y - dot // 2, x0 + dot, y + dot // 2], fill=RED)
    text(im, (x0 + dot + size * 0.45, y), "STORYTOLD", f, WHITE, anchor="lm", stroke=2)


def start_panel(im: Image.Image) -> Image.Image:
    """Composite a readable «СТАРТ» onto the blank glowing red panel of the H06 keyframe."""
    a = np.asarray(im.convert("RGB")).astype(np.int32)
    top = a[: a.shape[0] * 2 // 5]
    m = (top[..., 0] > 190) & (top[..., 1] < 90) & (top[..., 2] < 90)
    ys, xs = np.nonzero(m)
    if len(xs) < 500:
        return im
    x0, x1 = np.percentile(xs, 3), np.percentile(xs, 97)
    y0, y1 = np.percentile(ys, 3), np.percentile(ys, 97)
    cx, cy, w = (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0
    out = im.convert("RGBA")
    glow = Image.new("RGBA", out.size, (0, 0, 0, 0)); gd = ImageDraw.Draw(glow)
    size = fit_size([("СТАРТ", None)], w * 0.78, int((y1 - y0) * 0.9), SANS_B)
    gd.text((cx, cy), "СТАРТ", font=font(SANS_B, size), fill=(255, 210, 200, 255), anchor="mm")
    out.alpha_composite(glow.filter(ImageFilter.GaussianBlur(size * 0.12)))
    ImageDraw.Draw(out).text((cx, cy), "СТАРТ", font=font(SANS_B, size), fill=(255, 245, 240, 255), anchor="mm")
    return out.convert("RGB")


def vertical(name, base, lines, kicker, branded: bool) -> Image.Image:
    im = grade(cover(base, 1080, 1920, 0.5))
    # headline block in the upper-middle (clear of platform UI at the bottom)
    top, bot = (0.36, 0.62) if name != "start-alarm" else (0.40, 0.66)
    im = shade(im, top, bot).convert("RGBA")
    size = fit_size(lines, 900, 150)
    lh = int(size * 1.02)
    y = int(1920 * (top + bot) / 2 - lh * (len(lines) - 1) / 2)
    text(im, (540, y - int(lh * 0.95)), kicker, font(MONO, 40), AMBER, stroke=2)
    for i, (t, c) in enumerate(lines):
        text(im, (540, y + i * lh), t, font(XB, size), c)
    if branded:
        brand(im, 540, 150, 46)
    return im.convert("RGB")


def landscape(name, base, focus, side, lines, kicker, branded: bool) -> Image.Image:
    im = grade(cover(base, 1280, 720, focus))
    if side == "bottom":
        # red START panel fills the lower frame; two-line headline over the dark emblem area on top
        im = shade(im, 0.0, 0.26).convert("RGBA")
        two = [(" ".join(t for t, _ in lines[:-1]), WHITE), lines[-1]]
        size = fit_size(two, 1100, 64)
        text(im, (640, 34), kicker, font(MONO, 24), AMBER, stroke=2)
        text(im, (640, 88), two[0][0], font(XB, size), two[0][1])
        text(im, (640, 88 + int(size * 1.05)), two[1][0], font(XB, size), two[1][1])
        if branded:
            brand(im, 1140, 688, 26)
        return im.convert("RGB")
    im = shade(im, 0, 1, side).convert("RGBA")
    cx = 330 if side == "left" else 950
    size = fit_size(lines, 560, 110)
    lh = int(size * 1.04)
    y = int(360 - lh * (len(lines) - 1) / 2 + 20)
    text(im, (cx, y - int(lh * 0.95)), kicker, font(MONO, 28), AMBER, stroke=2)
    for i, (t, c) in enumerate(lines):
        text(im, (cx, y + i * lh), t, font(XB, size), c)
    if branded:
        brand(im, cx, 660, 32)
    return im.convert("RGB")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    made = []
    for name, (key, focus, side, lines, kicker) in CONCEPTS.items():
        base = Image.open(SRC / f"{key}.png").convert("RGB")
        if key == "H06":
            base = start_panel(base)
        for branded in (True, False):
            tag = "branded" if branded else "unbranded"
            v = vertical(name, base, lines, kicker, branded); p = OUT / f"petrov-{name}-1080x1920-{tag}.png"; v.save(p, optimize=True); made.append(p)
            l = landscape(name, base, focus, side, lines, kicker, branded); p = OUT / f"petrov-{name}-1280x720-{tag}.png"; l.save(p, optimize=True); made.append(p)
    # textless clean plates (alternate compositions for the platform cover pickers)
    for key in ("H09", "H06"):
        base = Image.open(SRC / f"{key}.png").convert("RGB")
        if key == "H06":
            base = start_panel(base)
        p = OUT / f"petrov-clean-plate-{key}-1080x1920.png"; grade(cover(base, 1080, 1920)).save(p, optimize=True); made.append(p)
    print(f"{len(made)} thumbnails")


if __name__ == "__main__":
    main()
