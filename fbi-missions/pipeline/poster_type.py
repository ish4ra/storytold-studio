"""Poster finishing + typography for 'aura' vertical thumbnails (Storytold channel style).

Layout (1080x1920): small tracked kicker → huge 2–3 line headline (white + accent line) →
hero image → stat line → STORYTOLD mark.
"""
from __future__ import annotations

import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONTS = Path(__file__).resolve().parent / "fonts"


def F(name, size, weight=None):
    path = {"mont": "Montserrat-Variable.ttf", "play": "PlayfairDisplay-Variable.ttf",
            "archivo": "ArchivoBlack-Regular.ttf", "anton": "Anton-Regular.ttf", "bebas": "BebasNeue-Regular.ttf",
            "oswald": "Oswald-Variable.ttf"}[name]
    f = ImageFont.truetype(str(FONTS / path), size)
    if weight:
        try:
            f.set_variation_by_name(weight)
        except Exception:
            pass
    return f


# ----------------------------------------------------------------------------- image finishing
def zoom(img: Image.Image, z=1.1, cx=0.5, cy=0.6):
    """Crop-zoom around a focus point (keeps output size)."""
    w, h = img.size
    cw, ch = w / z, h / z
    x0 = min(max(0, cx * w - cw / 2), w - cw)
    y0 = min(max(0, cy * h - ch / 2), h - ch)
    return img.crop((x0, y0, x0 + cw, y0 + ch)).resize((w, h), Image.LANCZOS)


def finish(img: Image.Image, bloom=0.35, bloom_thresh=0.72, vignette=0.55, grain=0.035, warm=(1, 1, 1),
           contrast=1.06, sat=1.08, seed=3) -> Image.Image:
    a = np.asarray(img.convert("RGB")).astype(np.float32) / 255
    # bloom
    lum = a.max(-1, keepdims=True)
    hi = (a * np.clip((lum - bloom_thresh) / (1 - bloom_thresh), 0, 1))
    hi_img = Image.fromarray((hi * 255).astype(np.uint8))
    b1 = np.asarray(hi_img.filter(ImageFilter.GaussianBlur(18))).astype(np.float32) / 255
    b2 = np.asarray(hi_img.filter(ImageFilter.GaussianBlur(60))).astype(np.float32) / 255
    a = 1 - (1 - a) * (1 - (b1 * 0.6 + b2 * 0.8) * bloom)
    # grade
    m = a.mean(-1, keepdims=True)
    a = m + (a - m) * sat
    a = (a - 0.5) * contrast + 0.5
    a = a * np.array(warm, np.float32)
    # vignette
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    r = np.sqrt(((xx - w / 2) / (w * 0.62)) ** 2 + ((yy - h * 0.52) / (h * 0.6)) ** 2)
    a = a * (1 - vignette * np.clip(r - 0.45, 0, 1) ** 1.6)[..., None]
    # grain
    rng = np.random.default_rng(seed)
    a = a + rng.normal(0, grain, a.shape[:2])[..., None].astype(np.float32)
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))


def rain(img: Image.Image, n=1400, seed=5, alpha=70, angle=78, length=(40, 140), width=2, region=None):
    rng = np.random.default_rng(seed)
    w, h = img.size
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    a = math.radians(angle)
    for _ in range(n):
        x, y = rng.uniform(-100, w), rng.uniform(-150, h)
        if region and not (region[1] <= y <= region[3]):
            continue
        L = rng.uniform(*length)
        d.line([(x, y), (x + L * math.cos(a), y + L * math.sin(a))], fill=(210, 225, 240, int(alpha * rng.uniform(0.3, 1))),
               width=max(1, int(width * rng.uniform(0.6, 1.3))))
    lay = lay.filter(ImageFilter.GaussianBlur(0.8))
    out = img.convert("RGBA")
    out.alpha_composite(lay)
    return out.convert("RGB")


def shade_bands(img: Image.Image, top=0.62, top_h=760, bottom=0.7, bottom_h=520, color=(0, 0, 0)):
    """Soft dark gradients behind the title (top) and stat line (bottom)."""
    w, h = img.size
    a = np.zeros((h, w), np.float32)
    y = np.arange(h, dtype=np.float32)
    a = np.maximum(a, (np.clip(1 - y / top_h, 0, 1) ** 1.4 * top)[:, None])
    a = np.maximum(a, (np.clip((y - (h - bottom_h)) / bottom_h, 0, 1) ** 1.4 * bottom)[:, None])
    lay = Image.new("RGBA", img.size, (*color, 0))
    lay.putalpha(Image.fromarray((a * 255).astype(np.uint8)))
    out = img.convert("RGBA")
    out.alpha_composite(lay)
    return out.convert("RGB")


# ----------------------------------------------------------------------------- typography
def _tracked(d, xy, s, f, fill, tracking=0, anchor="mm"):
    """Draw text with letter-spacing, centred on xy."""
    widths = [d.textlength(c, font=f) for c in s]
    total = sum(widths) + tracking * (len(s) - 1)
    x, y = xy
    x0 = x - total / 2 if anchor[0] == "m" else x
    for c, cw in zip(s, widths):
        d.text((x0, y), c, font=f, fill=fill, anchor="l" + anchor[1])
        x0 += cw + tracking
    return total


def _fit_font(d, s, name, weight, size, max_w, tracking=0):
    while size > 20:
        f = F(name, size, weight)
        w = d.textlength(s, font=f) + tracking * (len(s) - 1)
        if w <= max_w:
            return f
        size -= 4
    return F(name, size, weight)


def headline(img: Image.Image, lines, y, size=150, font=("mont", "Black"), max_w=980, gap=0.92, tracking=0,
             shadow=True, glow=None):
    """lines: [(text, (r,g,b)), ...]; each line auto-fits max_w. Returns bottom y."""
    w, h = img.size
    base = img.convert("RGBA")
    txt = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(txt)
    cy = y
    boxes = []
    for s, col in lines:
        f = _fit_font(d, s, font[0], font[1], size, max_w, tracking)
        asc, desc = f.getmetrics()
        lh = asc * gap
        _tracked(d, (w / 2, cy + lh / 2), s, f, (*col, 255), tracking, "mm")
        boxes.append((s, col, f, cy + lh / 2))
        cy += lh
    a = txt.getchannel("A")
    if shadow:
        sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
        sh.putalpha(a.filter(ImageFilter.GaussianBlur(14)).point(lambda v: int(v * 0.85)))
        base.alpha_composite(sh, (0, 8))
    if glow:
        gl = Image.new("RGBA", img.size, (*glow, 0))
        gl.putalpha(a.filter(ImageFilter.GaussianBlur(30)).point(lambda v: int(v * 0.45)))
        base.alpha_composite(gl)
    base.alpha_composite(txt)
    img.paste(base.convert("RGB"))
    return cy


def kicker(img, y, s, color, size=30, tracking=5, dots=True, font=("mont", "Bold")):
    d = ImageDraw.Draw(img)
    f = F(font[0], size, font[1])
    tw = _tracked(d, (img.width / 2, y), s, f, color, tracking)
    if dots:
        for sx in (-1, 1):
            x = img.width / 2 + sx * (tw / 2 + 34)
            d.ellipse([x - 6, y - 6, x + 6, y + 6], fill=color)


def statline(img, y, items, color=(235, 235, 235), size=26, tracking=3, sep_color=None):
    s = "  ·  ".join(items)
    d = ImageDraw.Draw(img)
    f = _fit_font(d, s, "mont", "SemiBold", size, img.width - 120, tracking)
    _tracked(d, (img.width / 2, y), s, f, color, tracking)


def brand(img, y, color=(255, 255, 255), size=34):
    d = ImageDraw.Draw(img)
    f = F("bebas", size)
    _tracked(d, (img.width / 2, y), "STORYTOLD", f, color, 9)


def tag(img, xy, s, bg, fg=(255, 255, 255), size=26, pad=(18, 10)):
    d = ImageDraw.Draw(img)
    f = F("mont", size, "ExtraBold")
    tw = d.textlength(s, font=f) + 2 * (len(s) - 1)
    x, y = xy
    d.rounded_rectangle([x - tw / 2 - pad[0], y - size / 2 - pad[1], x + tw / 2 + pad[0], y + size / 2 + pad[1]], 6,
                        fill=bg)
    _tracked(d, (x, y), s, f, fg, 2)
