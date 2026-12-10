#!/usr/bin/env python3
"""Tacoma Narrows 1940 — theatrical one-sheet poster (1080x1920) from a textless plate.
Style: worm's-eye IMAX one-sheet, steel-teal + single sodium-amber accent, tall architectural
title, credit-block footer. No arrows / circles / boxes.
Usage: tacoma_poster.py <plate.png> <out_dir>
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1080, 1920
INTER = "/usr/share/fonts/opentype/inter"
BONE = (240, 236, 226)
AMBER = (255, 190, 70)


def F(name, size):
    return ImageFont.truetype(f"{INTER}/{name}.otf", size)


def tracked(d, xy, text, font, fill, track=0, anchor="m", stroke=0, stroke_fill=(0, 0, 0)):
    total = sum(d.textlength(c, font=font) + track for c in text) - track
    x = xy[0] - total / 2 if anchor == "m" else xy[0] - total if anchor == "r" else xy[0]
    for c in text:
        d.text((x, xy[1]), c, font=font, fill=fill, anchor="ls", stroke_width=stroke, stroke_fill=stroke_fill)
        x += d.textlength(c, font=font) + track
    return total


def build(plate: Path, out: Path, branded: bool):
    im = Image.open(plate).convert("RGB")
    # cover-crop to 1080x1920
    s = max(W / im.width, H / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    im = im.crop(((im.width - W) // 2, (im.height - H) // 2, (im.width - W) // 2 + W, (im.height - H) // 2 + H))
    a = np.asarray(im).astype(np.float32) / 255

    # grade: gentle S-curve, vignette, and top/bottom scrims for type
    a = np.clip((a - 0.5) * 1.12 + 0.5, 0, 1)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    vign = 1 - 0.38 * (((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2) ** 1.2
    a *= vign[..., None]
    top = np.clip(1 - yy / 700, 0, 1) ** 1.6 * 0.55
    bot = np.clip((yy - 1480) / 440, 0, 1) ** 1.4 * 0.78
    a *= (1 - top - bot)[..., None].clip(0.12, 1)
    rng = np.random.default_rng(1940)
    a += rng.normal(0, 0.018, (H, W, 1))                      # film grain
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).convert("RGBA")

    # type layer
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    tracked(d, (W / 2, 142), "NOVEMBER 7, 1940  ·  11:02 AM", F("Inter-SemiBold", 31), BONE + (230,), track=9)
    d.line((W / 2 - 60, 170, W / 2 + 60, 170), fill=AMBER + (255,), width=3)
    # title, tall + tight
    tracked(d, (W / 2, 328), "GALLOPING", F("Inter-Black", 160), BONE + (255,), track=-4)
    tracked(d, (W / 2, 506), "GERTIE", F("Inter-Black", 212), BONE + (255,), track=-2)
    tracked(d, (W / 2, 556), "THE BRIDGE THAT TWISTED LIKE RUBBER", F("Inter-SemiBold", 30), AMBER + (255,), track=6)

    # footer credit block
    d.line((90, 1700, W - 90, 1700), fill=BONE + (120,), width=2)
    tracked(d, (W / 2, 1756), "42 MPH WIND  ·  2,800 FT SPAN  ·  4 MONTHS OLD", F("Inter-SemiBold", 26), BONE + (220,), track=4)
    tracked(d, (W / 2, 1806), "TACOMA NARROWS, WASHINGTON", F("Inter-Medium", 26), BONE + (170,), track=9)
    if branded:
        tracked(d, (W / 2, 1868), "● STORYTOLD", F("Inter-Bold", 34), BONE + (235,), track=8)

    # soft shadow under type so it holds on bright fog
    shadow = layer.filter(ImageFilter.GaussianBlur(10))
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sh.putalpha(shadow.getchannel("A").point(lambda v: int(v * 0.65)))
    im = Image.alpha_composite(im, sh)
    im = Image.alpha_composite(im, layer).convert("RGB")
    out.parent.mkdir(parents=True, exist_ok=True)
    im.save(out, quality=95)
    print("wrote", out)


if __name__ == "__main__":
    plate, outdir = Path(sys.argv[1]), Path(sys.argv[2])
    build(plate, outdir / "tacoma-poster-storytold.png", True)
    build(plate, outdir / "tacoma-poster-unbranded.png", False)
