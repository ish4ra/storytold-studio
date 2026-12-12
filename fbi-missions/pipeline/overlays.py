"""Animated motion-graphics overlay elements (drawn per frame with Pillow, returned as float RGBA)."""
from __future__ import annotations

import math
from functools import lru_cache

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from motion import W, H, ease_out, ease_in_out, clamp01
from painter import font, C


def rgba(c, a=1.0):
    col = C(c)
    return tuple(int(v * 255) for v in col) + (int(255 * clamp01(a)),)


class OV:
    def __init__(self):
        self.im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.im)
        self.used = False

    # ---------------------------------------------------------------- primitives
    def text(self, xy, s, fnt="mono", size=34, color="#ffffff", a=1.0, anchor="la", stroke=0,
             stroke_color="#000000", spacing=0):
        if a <= 0 or not s:
            return
        self.used = True
        f = font(fnt, size)
        if spacing:
            x, y = xy
            if anchor[0] == "m":
                total = sum(self.d.textlength(ch, font=f) + spacing for ch in s) - spacing
                x -= total / 2
                anchor = "l" + anchor[1]
            for ch in s:
                self.d.text((x, y), ch, font=f, fill=rgba(color, a), anchor=anchor, stroke_width=stroke,
                            stroke_fill=rgba(stroke_color, a))
                x += self.d.textlength(ch, font=f) + spacing
            return
        self.d.text(xy, s, font=f, fill=rgba(color, a), anchor=anchor, stroke_width=stroke,
                    stroke_fill=rgba(stroke_color, a))

    def rect(self, box, fill=None, outline=None, width=2, a=1.0, r=0):
        if a <= 0:
            return
        self.used = True
        kw = dict(fill=rgba(fill, a) if fill else None, outline=rgba(outline, a) if outline else None, width=width)
        if r:
            self.d.rounded_rectangle(box, radius=r, **kw)
        else:
            self.d.rectangle(box, **kw)

    def line(self, pts, color="#ffffff", width=2, a=1.0):
        if a <= 0:
            return
        self.used = True
        self.d.line(pts, fill=rgba(color, a), width=width)

    def circle(self, cx, cy, r, fill=None, outline=None, width=2, a=1.0):
        if a <= 0 or r <= 0:
            return
        self.used = True
        self.d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=rgba(fill, a) if fill else None,
                       outline=rgba(outline, a) if outline else None, width=width)

    def paste(self, sprite: Image.Image, xy, a=1.0, scale=1.0, rot=0.0, anchor="mm"):
        if a <= 0:
            return
        self.used = True
        sp = sprite
        if scale != 1.0:
            sp = sp.resize((max(1, int(sp.width * scale)), max(1, int(sp.height * scale))), Image.LANCZOS)
        if rot:
            sp = sp.rotate(rot, resample=Image.BICUBIC, expand=True)
        if a < 1:
            al = sp.getchannel("A").point(lambda v: int(v * a))
            sp = sp.copy()
            sp.putalpha(al)
        x, y = xy
        if anchor == "mm":
            x -= sp.width // 2
            y -= sp.height // 2
        self.im.alpha_composite(sp, (int(x), int(y)))

    def glow_text(self, xy, s, fnt, size, color, a=1.0, anchor="mm", radius=14, glow_a=0.8, stroke=0):
        if a <= 0:
            return
        g = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        ImageDraw.Draw(g).text(xy, s, font=font(fnt, size), fill=rgba(color, a * glow_a), anchor=anchor,
                               stroke_width=stroke + 4)
        g = g.filter(ImageFilter.GaussianBlur(radius))
        self.im.alpha_composite(g)
        self.text(xy, s, fnt, size, color, a, anchor, stroke=stroke)

    def out(self):
        if not self.used:
            return None
        return np.asarray(self.im, np.float32) / 255.0

    # ---------------------------------------------------------------- composite widgets
    def typewriter(self, xy, s, tl, start=0.0, cps=28, fnt="elite", size=40, color="#e8e2d0", a=1.0,
                   cursor=True, anchor="la", stroke=0):
        n = int(max(0.0, tl - start) * cps)
        if n <= 0:
            return
        shown = s[:n]
        self.text(xy, shown, fnt, size, color, a, anchor, stroke=stroke)
        if cursor and (n < len(s) or int(tl * 2.5) % 2 == 0):
            f = font(fnt, size)
            w = self.d.textlength(shown, font=f)
            x0 = xy[0] + (w if anchor[0] == "l" else w / 2)
            self.rect([x0 + 4, xy[1] + 4, x0 + 4 + size * 0.5, xy[1] + size * 1.05], fill=color, a=a * 0.85)

    def label_tag(self, xy, s, tl, start=0.0, color="#4fe3ff", fnt="monob", size=30, a=1.0, bg="#02080b"):
        k = ease_out((tl - start) / 0.35)
        if k <= 0:
            return
        f = font(fnt, size)
        w = self.d.textlength(s, font=f)
        x, y = xy
        ww = (w + 36) * k
        self.rect([x, y, x + ww, y + size + 22], fill=bg, a=0.78 * a)
        self.rect([x, y, x + 6, y + size + 22], fill=color, a=a)
        if k > 0.6:
            self.text((x + 20, y + 10), s[:int(len(s) * clamp01((k - 0.6) / 0.4))], fnt, size, color, a)

    def counter(self, xy, v0, v1, tl, start, dur, fmt="{:,.0f}", fnt="anton", size=120, color="#ffffff",
                a=1.0, anchor="mm", suffix="", glow=None):
        k = ease_out((tl - start) / dur, 4)
        if tl < start:
            return
        v = v0 + (v1 - v0) * k
        s = fmt.format(v) + suffix
        if glow:
            self.glow_text(xy, s, fnt, size, color, a, anchor, radius=18, glow_a=0.55)
        else:
            self.text(xy, s, fnt, size, color, a, anchor)

    def slam(self, xy, s, tl, start, fnt="anton", size=130, color="#ffffff", a=1.0, stroke=0, hold=None,
             rot=0.0, box=None):
        """Text that slams in (scale 1.6 -> 1) with quick fade."""
        if tl < start:
            return
        k = clamp01((tl - start) / 0.16)
        sc = 1 + 0.6 * (1 - ease_out(k))
        alpha = a * clamp01((tl - start) / 0.08)
        if hold is not None and tl > start + hold:
            alpha *= clamp01(1 - (tl - start - hold) / 0.25)
        sp = text_sprite(s, fnt, size, color, stroke, box)
        self.paste(sp, xy, alpha, sc, rot)


@lru_cache(maxsize=256)
def text_sprite(s, fnt, size, color, stroke=0, box=None):
    f = font(fnt, size)
    tmp = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
    bb = tmp.textbbox((0, 0), s, font=f, stroke_width=stroke)
    pad = 24
    w, h = bb[2] - bb[0] + pad * 2, bb[3] - bb[1] + pad * 2
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if box:
        d.rectangle([0, 0, w - 1, h - 1], fill=rgba(box, 0.92))
    d.text((pad - bb[0], pad - bb[1]), s, font=f, fill=rgba(color), stroke_width=stroke,
           stroke_fill=(0, 0, 0, 255))
    return im


@lru_cache(maxsize=64)
def stamp_sprite(s, color="#d0202a", size=92, border=10, fnt="anton", rough_seed=1, sub=None):
    f = font(fnt, size)
    tmp = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
    bb = tmp.textbbox((0, 0), s, font=f)
    pad = 34
    w = bb[2] - bb[0] + pad * 2
    sh = 0
    if sub:
        fs = font("monob", int(size * 0.28))
        sb = tmp.textbbox((0, 0), sub, font=fs)
        w = max(w, sb[2] - sb[0] + pad * 2)
        sh = sb[3] - sb[1] + 18
    h = bb[3] - bb[1] + pad * 2 + sh
    im = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(im)
    d.rectangle([border // 2, border // 2, w - border // 2, h - border // 2], outline=255, width=border)
    d.text(((w - (bb[2] - bb[0])) / 2 - bb[0], pad - bb[1]), s, font=f, fill=255)
    if sub:
        d.text((w / 2, h - pad - sh / 2 + 6), sub, font=fs, fill=255, anchor="mm")
    # grunge: knock out speckles
    rng = np.random.default_rng(rough_seed)
    arr = np.asarray(im, np.float32)
    noise = rng.random(arr.shape).astype(np.float32)
    blot = np.asarray(Image.fromarray((rng.random((h // 8 + 1, w // 8 + 1)) * 255).astype(np.uint8)).resize(
        (w, h), Image.BICUBIC), np.float32) / 255
    arr = arr * (noise > 0.12) * (blot > 0.22) * (0.75 + 0.25 * blot)
    col = C(color)
    out = np.zeros((h, w, 4), np.uint8)
    out[..., :3] = (col * 255).astype(np.uint8)
    out[..., 3] = arr.clip(0, 255).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def stamp(ov: OV, xy, s, tl, start, color="#d0202a", size=92, rot=-8, sub=None, a=1.0):
    if tl < start:
        return
    k = clamp01((tl - start) / 0.13)
    sc = 1 + 1.3 * (1 - ease_out(k, 2))
    alpha = a * (0.3 + 0.7 * k)
    ov.paste(stamp_sprite(s, color, size, sub=sub), xy, alpha * 0.92, sc, rot)


def dossier_card(ov: OV, box, tl, start, title, lines, redact=(), paper="#d9d0b8", ink="#1c1a16",
                 stamp_text=None, stamp_color="#b3121b", a=1.0, slide=True):
    """Redacted FBI-style dossier card that slides up, types lines and wipes redaction bars."""
    if tl < start:
        return
    k = ease_out((tl - start) / 0.45)
    x0, y0, x1, y1 = box
    dy = (1 - k) * 160 if slide else 0
    ov.rect([x0 + 10, y0 + 14 + dy, x1 + 10, y1 + 14 + dy], fill="#000000", a=0.45 * a * k)
    ov.rect([x0, y0 + dy, x1, y1 + dy], fill=paper, a=0.96 * a * k)
    ov.rect([x0 + 14, y0 + 14 + dy, x1 - 14, y1 - 14 + dy], outline="#8a7f66", width=2, a=0.7 * a * k)
    ov.text((x0 + 34, y0 + 30 + dy), title, "monob", 30, ink, a * k)
    ov.line([(x0 + 34, y0 + 78 + dy), (x1 - 34, y0 + 78 + dy)], ink, 2, a * k * 0.8)
    ty = y0 + 100 + dy
    t_lines = tl - start - 0.35
    for i, ln in enumerate(lines):
        ov.typewriter((x0 + 34, ty), ln, t_lines, start=i * 0.45, cps=55, fnt="courier", size=28, color=ink,
                      a=a * k, cursor=False)
        if i in redact:
            rk = ease_in_out((t_lines - i * 0.45 - 0.5) / 0.3)
            if rk > 0:
                f = font("courier", 28)
                full = ov.d.textlength(ln, font=f)
                ov.rect([x0 + 30, ty - 2, x0 + 30 + (full + 10) * rk, ty + 34], fill="#0a0a0a", a=a * k)
        ty += 44
    if stamp_text:
        stamp(ov, ((x0 + x1) / 2 + 60, y1 - 90 + dy), stamp_text, tl, start + 0.35 + len(lines) * 0.45 + 0.2,
              color=stamp_color, size=70, rot=-9)


def ping(ov: OV, cx, cy, tl, start, color="#ffb020", r_max=60, period=1.6, a=1.0, core=7):
    if tl < start:
        return
    k = ease_out((tl - start) / 0.25)
    ov.circle(cx, cy, core * k, fill=color, a=a)
    ph = ((tl - start) % period) / period
    ov.circle(cx, cy, core + r_max * ph, outline=color, width=3, a=a * (1 - ph) * 0.9)


def scanlines(ov: OV, tl, a=0.12, gap=4, color="#000000"):
    ov.used = True
    for y in range(0, H, gap):
        ov.d.line([(0, y), (W, y)], fill=rgba(color, a), width=1)
    yb = int((tl * 260) % (H + 200)) - 100
    ov.rect([0, yb, W, yb + 90], fill="#ffffff", a=0.035)


def rec_hud(ov: OV, tl, label="CAM 03", ts="02-18-2001  16:42:07", color="#ffffff"):
    if int(tl * 2) % 2 == 0:
        ov.circle(92, 182, 14, fill="#ff2a2a", a=0.95)
    ov.text((118, 166), "REC", "monob", 32, color, 0.95)
    ov.text((W - 80, 166), label, "monob", 30, color, 0.9, anchor="ra")
    ov.text((92, 1610), ts, "mono", 32, color, 0.85)
    for (x, y, dx, dy) in [(60, 130, 1, 1), (W - 60, 130, -1, 1), (60, 1680, 1, -1), (W - 60, 1680, -1, -1)]:
        ov.line([(x, y), (x + 70 * dx, y)], color, 4, 0.8)
        ov.line([(x, y), (x, y + 70 * dy)], color, 4, 0.8)


def bubble(ov: OV, xy, s, tl, start, side="left", fill="#13343c", color="#d8fbff", size=30, maxw=560, a=1.0,
           fnt="sans", tail=True):
    if tl < start:
        return 0
    k = ease_out((tl - start) / 0.3)
    f = font(fnt, size)
    words = s.split(" ")
    lines, cur = [], ""
    for wd in words:
        test = (cur + " " + wd).strip()
        if ov.d.textlength(test, font=f) > maxw - 40 and cur:
            lines.append(cur)
            cur = wd
        else:
            cur = test
    lines.append(cur)
    tw = max(ov.d.textlength(l, font=f) for l in lines)
    bw, bh = tw + 44, len(lines) * (size + 10) + 30
    x, y = xy
    if side == "right":
        x = x - bw
    y += (1 - k) * 40
    ov.rect([x, y, x + bw, y + bh], fill=fill, a=a * k * 0.95, r=22)
    for i, l in enumerate(lines):
        ov.text((x + 22, y + 15 + i * (size + 10)), l, fnt, size, color, a * k)
    return bh


def paste_quad(ov: OV, sprite: Image.Image, quad, a=1.0):
    """Perspective-map an RGBA sprite onto a screen-space quad [bl, br, tr, tl]."""
    import cv2
    bl, br, tr, tl = quad
    src = np.float32([[0, sprite.height], [sprite.width, sprite.height], [sprite.width, 0], [0, 0]])
    dst = np.float32([bl, br, tr, tl])
    Mx = cv2.getPerspectiveTransform(src, dst)
    arr = np.asarray(sprite.convert("RGBA"))
    warped = cv2.warpPerspective(arr, Mx, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT,
                                 borderValue=(0, 0, 0, 0))
    if a < 1:
        warped[..., 3] = (warped[..., 3] * a).astype(np.uint8)
    ov.used = True
    ov.im.alpha_composite(Image.fromarray(warped, "RGBA"))


def reticle(ov: OV, cx, cy, r, tl, start, color="#ff2a2a", label=None, a=1.0):
    if tl < start:
        return
    k = ease_out((tl - start) / 0.3)
    rr = r * (1.6 - 0.6 * k)
    L = rr * 0.4
    for sx, sy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        x0, y0 = cx + sx * rr, cy + sy * rr
        ov.line([(x0, y0), (x0 - sx * L, y0)], color, 5, a * k)
        ov.line([(x0, y0), (x0, y0 - sy * L)], color, 5, a * k)
    ov.circle(cx, cy, 5, fill=color, a=a * k)
    if label and k > 0.5:
        tw = ov.d.textlength(label, font=font("monob", 28))
        lx = max(40, min(cx - rr, W - 40 - tw))
        ov.text((lx, cy - rr - 44), label, "monob", 28, color, a * k)
