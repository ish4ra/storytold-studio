"""Thumbnail composer: 9:16 covers (1080x1920) and 16:9 (1920x1080), branded + unbranded variants."""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

from painter import font


def _fit(img: Image.Image, size, focus=(0.5, 0.5), zoom=1.0):
    W, H = size
    s = max(W / img.width, H / img.height) * zoom
    im = img.resize((int(img.width * s), int(img.height * s)), Image.LANCZOS)
    x = int((im.width - W) * focus[0])
    y = int((im.height - H) * focus[1])
    return im.crop((x, y, x + W, y + H))


def _glow_text(base: Image.Image, xy, text, fnt, fill, glow, radius=18, anchor="mm", stroke=0, stroke_fill=None):
    g = Image.new("RGBA", base.size, (0, 0, 0, 0))
    ImageDraw.Draw(g).text(xy, text, font=fnt, fill=glow, anchor=anchor, stroke_width=stroke + 6)
    base.alpha_composite(g.filter(ImageFilter.GaussianBlur(radius)))
    ImageDraw.Draw(base).text(xy, text, font=fnt, fill=fill, anchor=anchor, stroke_width=stroke,
                              stroke_fill=stroke_fill)


def headline(base: Image.Image, lines, x, y, size, line_gap=1.02, anchor="mm", max_w=None):
    """lines: list of list of (text, (r,g,b)) spans; rendered centred with heavy outline + shadow."""
    d = ImageDraw.Draw(base)
    f = font("anton", size)
    yy = y
    for spans in lines:
        total = sum(d.textlength(t, font=f) for t, _ in spans)
        fs = f
        if max_w and total > max_w:
            fs = font("anton", int(size * max_w / total))
            total = sum(d.textlength(t, font=fs) for t, _ in spans)
        xx = x - total / 2 if anchor == "mm" else x
        sh = Image.new("RGBA", base.size, (0, 0, 0, 0))
        sd = ImageDraw.Draw(sh)
        cx = xx
        for t, col in spans:
            sd.text((cx + 8, yy + 10), t, font=fs, fill=(0, 0, 0, 200), anchor="lm", stroke_width=10,
                    stroke_fill=(0, 0, 0, 200))
            cx += d.textlength(t, font=fs)
        base.alpha_composite(sh.filter(ImageFilter.GaussianBlur(6)))
        cx = xx
        for t, col in spans:
            d.text((cx, yy), t, font=fs, fill=col + (255,), anchor="lm", stroke_width=7, stroke_fill=(0, 0, 0, 255))
            cx += d.textlength(t, font=fs)
        yy += fs.size * line_gap
    return yy


def brand(base: Image.Image, corner="tl", accent=(255, 176, 32)):
    d = ImageDraw.Draw(base)
    W, H = base.size
    s = max(1, int(W / 1080 * 46)) if W < H else int(H / 1080 * 46)
    f = font("bebas", s)
    pad = int(s * 1.2)
    txt = "S T O R Y T O L D"
    tw = d.textlength(txt, font=f)
    x = pad if corner == "tl" else W - pad - tw - 30
    y = pad
    d.rectangle([x - 18, y - 12, x + tw + 18, y + s + 6], fill=(0, 0, 0, 170))
    d.rectangle([x - 18, y - 12, x - 10, y + s + 6], fill=accent + (255,))
    d.text((x, y), txt, font=f, fill=(255, 255, 255, 235))


def grade_pop(im: Image.Image, contrast=1.15, color=1.15, bright=1.08):
    im = ImageEnhance.Contrast(im).enhance(contrast)
    im = ImageEnhance.Color(im).enhance(color)
    return ImageEnhance.Brightness(im).enhance(bright)


def vignette(im: Image.Image, strength=0.55):
    W, H = im.size
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    d = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2)
    v = (1 - strength * (d / 1.4).clip(0, 1) ** 2)[..., None]
    arr = np.asarray(im.convert("RGB"), np.float32) * v
    return Image.fromarray(arr.clip(0, 255).astype(np.uint8)).convert("RGBA")


def save_jpg(im: Image.Image, path):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    im.convert("RGB").save(path, quality=93, optimize=True)
