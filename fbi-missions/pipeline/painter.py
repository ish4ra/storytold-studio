"""
Storytold FBI Missions — procedural layered illustration toolkit (no AI image generation).

Every keyframe is painted in code: float32 RGB canvases in [0, 1], anti-aliased shapes
rendered with Pillow at 2x supersampling, light/shadow built from blurred masks, plus
noise-based paint texture, rim lights, volumetric cones and halftone ink.
"""
from __future__ import annotations

import math
from pathlib import Path
from typing import Iterable, Sequence

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
FONTS = ROOT / "fonts"
SS = 2  # supersampling for masks


# ----------------------------------------------------------------------------- colour
def hexc(h: str) -> np.ndarray:
    h = h.lstrip("#")
    return np.array([int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)], np.float32)


def C(c) -> np.ndarray:
    if isinstance(c, str):
        return hexc(c)
    return np.asarray(c, np.float32)


# ----------------------------------------------------------------------------- fonts
_font_cache: dict = {}


def font(name: str, size: int) -> ImageFont.FreeTypeFont:
    key = (name, size)
    if key in _font_cache:
        return _font_cache[key]
    lookup = {
        "anton": FONTS / "Anton-Regular.ttf",
        "bebas": FONTS / "BebasNeue-Regular.ttf",
        "elite": FONTS / "SpecialElite-Regular.ttf",
        "oswald": FONTS / "Oswald-Variable.ttf",
        "mono": "/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Regular.ttf",
        "monob": "/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Bold.ttf",
        "inter": "Inter",
        "serif": "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
        "sans": "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "sansb": "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "courier": "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf",
        "cjk": "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
    }
    path = lookup.get(name, name)
    try:
        f = ImageFont.truetype(str(path), size)
    except OSError:
        import subprocess
        p = subprocess.run(["fc-match", "-f", "%{file}", str(path)], capture_output=True, text=True).stdout
        f = ImageFont.truetype(p, size)
    _font_cache[key] = f
    return f


# ----------------------------------------------------------------------------- canvas basics
def canvas(w: int, h: int, color="#000000") -> np.ndarray:
    return np.ones((h, w, 3), np.float32) * C(color)


def lin_grad(w, h, stops: Sequence, angle_deg: float = 90.0) -> np.ndarray:
    """stops: [(pos, color), ...]; angle 90 = top->bottom."""
    a = math.radians(angle_deg)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    dx, dy = math.cos(a), math.sin(a)
    proj = (xx - w / 2) * dx + (yy - h / 2) * dy
    half = abs(w / 2 * dx) + abs(h / 2 * dy)
    t = (proj / (2 * half) + 0.5).clip(0, 1)
    return _ramp(t, stops)


def _ramp(t: np.ndarray, stops) -> np.ndarray:
    pos = np.array([s[0] for s in stops], np.float32)
    cols = np.stack([C(s[1]) for s in stops])
    out = np.empty(t.shape + (3,), np.float32)
    for ch in range(3):
        out[..., ch] = np.interp(t, pos, cols[:, ch])
    return out


def rad_mask(w, h, cx, cy, rx, ry=None, power=1.6) -> np.ndarray:
    ry = ry or rx
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2)
    return (1 - d).clip(0, 1) ** power


def blend(base: np.ndarray, color, mask: np.ndarray, mode: str = "normal") -> np.ndarray:
    m = mask[..., None] if mask.ndim == 2 else mask
    col = C(color) if not isinstance(color, np.ndarray) or color.ndim == 1 else color
    if mode == "normal":
        return base * (1 - m) + col * m
    if mode == "add":
        return base + col * m
    if mode == "screen":
        return 1 - (1 - base) * (1 - col * m)
    if mode == "multiply":
        return base * (1 - m + col * m)
    raise ValueError(mode)


def glow(base, color, mask, radius=40, strength=1.0):
    g = blur(mask, radius)
    return blend(base, color, g * strength, "add")


def blur(a: np.ndarray, radius: float) -> np.ndarray:
    if radius <= 0:
        return a
    k = int(radius * 3) | 1
    return cv2.GaussianBlur(a, (k, k), radius)


# ----------------------------------------------------------------------------- masks from vector shapes
class Mask:
    """Draw anti-aliased vector shapes into a float mask (via 2x supersampled PIL)."""

    def __init__(self, w, h):
        self.w, self.h = w, h
        self.img = Image.new("L", (w * SS, h * SS), 0)
        self.d = ImageDraw.Draw(self.img)

    def _s(self, pts):
        return [(x * SS, y * SS) for x, y in pts]

    def poly(self, pts, fill=255):
        self.d.polygon(self._s(pts), fill=fill)
        return self

    def rect(self, x0, y0, x1, y1, fill=255, r=0):
        if r:
            self.d.rounded_rectangle([x0 * SS, y0 * SS, x1 * SS, y1 * SS], radius=r * SS, fill=fill)
        else:
            self.d.rectangle([x0 * SS, y0 * SS, x1 * SS, y1 * SS], fill=fill)
        return self

    def ellipse(self, cx, cy, rx, ry=None, fill=255):
        ry = ry or rx
        self.d.ellipse([(cx - rx) * SS, (cy - ry) * SS, (cx + rx) * SS, (cy + ry) * SS], fill=fill)
        return self

    def line(self, pts, width, fill=255):
        self.d.line(self._s(pts), fill=fill, width=int(width * SS), joint="curve")
        return self

    def text(self, xy, txt, fnt, fill=255, anchor="la"):
        f2 = font(fnt[0], fnt[1] * SS) if isinstance(fnt, tuple) else fnt
        self.d.text((xy[0] * SS, xy[1] * SS), txt, font=f2, fill=fill, anchor=anchor)
        return self

    def get(self, feather: float = 0) -> np.ndarray:
        m = np.asarray(self.img.resize((self.w, self.h), Image.LANCZOS), np.float32) / 255.0
        return blur(m, feather) if feather else m


def bezier(p0, p1, p2, p3=None, n=24):
    pts = []
    for i in range(n + 1):
        t = i / n
        if p3 is None:
            x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0]
            y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]
        else:
            x = (1 - t) ** 3 * p0[0] + 3 * (1 - t) ** 2 * t * p1[0] + 3 * (1 - t) * t * t * p2[0] + t ** 3 * p3[0]
            y = (1 - t) ** 3 * p0[1] + 3 * (1 - t) ** 2 * t * p1[1] + 3 * (1 - t) * t * t * p2[1] + t ** 3 * p3[1]
        pts.append((x, y))
    return pts


# ----------------------------------------------------------------------------- textures
def fbm(w, h, scale=200.0, octaves=5, seed=0, persistence=0.5) -> np.ndarray:
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32)
    amp, total = 1.0, 0.0
    s = scale
    for _ in range(octaves):
        gw, gh = max(2, int(w / s) + 2), max(2, int(h / s) + 2)
        g = rng.random((gh, gw)).astype(np.float32)
        layer = cv2.resize(g, (int(gw * s), int(gh * s)), interpolation=cv2.INTER_CUBIC)[:h, :w]
        if layer.shape != (h, w):
            layer = cv2.resize(g, (w, h), interpolation=cv2.INTER_CUBIC)
        out += layer * amp
        total += amp
        amp *= persistence
        s /= 2
    out /= total
    return ((out - out.min()) / (np.ptp(out) + 1e-6)).astype(np.float32)


def paint_texture(img: np.ndarray, strength=0.06, seed=1, scale=90) -> np.ndarray:
    h, w = img.shape[:2]
    n = fbm(w, h, scale, 4, seed) - 0.5
    streak = cv2.resize(np.random.default_rng(seed + 9).random((h // 6, w // 60)).astype(np.float32), (w, h),
                        interpolation=cv2.INTER_LINEAR) - 0.5
    return (img * (1 + n[..., None] * strength * 2 + streak[..., None] * strength)).clip(0, 1.5)


def halftone(img: np.ndarray, cell=9, angle=22, strength=0.35, dark_only=True) -> np.ndarray:
    h, w = img.shape[:2]
    lum = img.mean(axis=2)
    a = math.radians(angle)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u = (xx * math.cos(a) + yy * math.sin(a)) / cell
    v = (-xx * math.sin(a) + yy * math.cos(a)) / cell
    d = np.sqrt((u - np.round(u)) ** 2 + (v - np.round(v)) ** 2)  # 0..0.707
    radius = np.sqrt((1 - lum).clip(0, 1)) * 0.62
    dots = (d < radius).astype(np.float32)
    dots = blur(dots, 0.6)
    weight = ((0.45 - lum) / 0.45).clip(0, 1) if dark_only else np.ones_like(lum)
    return img * (1 - dots[..., None] * strength * weight[..., None])


def ink_edges(img: np.ndarray, strength=0.5, thresh=0.08) -> np.ndarray:
    lum = cv2.cvtColor((img.clip(0, 1) * 255).astype(np.uint8), cv2.COLOR_RGB2GRAY).astype(np.float32) / 255
    gx = cv2.Sobel(lum, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(lum, cv2.CV_32F, 0, 1, ksize=3)
    mag = np.sqrt(gx ** 2 + gy ** 2)
    e = ((mag - thresh) / 0.4).clip(0, 1)
    return img * (1 - e[..., None] * strength)


def vignette(img: np.ndarray, strength=0.55, power=2.2) -> np.ndarray:
    h, w = img.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt(((xx - w / 2) / (w / 2)) ** 2 * 0.8 + ((yy - h / 2) / (h / 2)) ** 2)
    v = 1 - strength * (d / 1.25).clip(0, 1) ** power
    return img * v[..., None]


def light_cone(w, h, apex, angle_deg, spread_deg, length, soft=30, falloff=1.4) -> np.ndarray:
    """Volumetric cone mask from apex pointing angle (deg, 90 = down)."""
    a = math.radians(angle_deg)
    s = math.radians(spread_deg / 2)
    p1 = (apex[0] + length * math.cos(a - s), apex[1] + length * math.sin(a - s))
    p2 = (apex[0] + length * math.cos(a + s), apex[1] + length * math.sin(a + s))
    m = Mask(w, h).poly([apex, p1, p2]).get(soft)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    dist = np.sqrt((xx - apex[0]) ** 2 + (yy - apex[1]) ** 2) / length
    return m * (1 - dist.clip(0, 1)) ** falloff


def rim(mask: np.ndarray, dx: float, dy: float, width=6, soft=2.0) -> np.ndarray:
    """Edge band of mask lit from direction (dx,dy) (light comes from that side)."""
    M = np.float32([[1, 0, -dx * width], [0, 1, -dy * width]])
    shifted = cv2.warpAffine(mask, M, (mask.shape[1], mask.shape[0]))
    band = (mask - shifted).clip(0, 1)
    return blur(band, soft)


def dust(w, h, n=260, seed=3, size=(1, 4), alpha=0.5) -> np.ndarray:
    rng = np.random.default_rng(seed)
    m = Mask(w, h)
    for _ in range(n):
        r = rng.uniform(*size)
        m.ellipse(rng.uniform(0, w), rng.uniform(0, h), r, fill=int(255 * rng.uniform(0.2, 1) * alpha))
    return m.get(1.2)


def rain_streaks(w, h, n=900, seed=5, angle=78, length=(30, 90), alpha=0.35, width=1.6) -> np.ndarray:
    rng = np.random.default_rng(seed)
    m = Mask(w, h)
    a = math.radians(angle)
    for _ in range(n):
        x, y = rng.uniform(-100, w), rng.uniform(-100, h)
        L = rng.uniform(*length)
        m.line([(x, y), (x + L * math.cos(a), y + L * math.sin(a))], width * rng.uniform(0.6, 1.3),
               fill=int(255 * rng.uniform(0.3, 1) * alpha))
    return m.get(0.8)


# ----------------------------------------------------------------------------- figures
def figure(cx, base_y, height, pose="stand", facing="front", coat=True, hat=False, lean=0.0,
           arm=None, seed=0, shoulders=1.0, bald=False) -> list:
    """Return a list of polygons composing a stylised noir human silhouette.

    cx, base_y: centre-x and feet (or seat) y. height: full standing height in px.
    pose: 'stand' | 'seated' | 'walk' | 'bust' (head+shoulders only, base_y = chest bottom).
    """
    H = height
    hw = H * 0.068  # head half-width
    head_cy = base_y - H * 0.93 if pose != "seated" else base_y - H * 0.70
    if pose == "bust":
        head_cy = base_y - H * 0.40
    neck_y = head_cy + hw * 1.25
    sh_y = neck_y + H * 0.035
    sw = H * 0.135 * shoulders  # half shoulder width
    lx = lean * H
    polys = []
    # head
    polys.append(("ellipse", (cx + lx, head_cy, hw, hw * 1.22)))
    if hat:
        polys.append(("poly", [(cx + lx - hw * 2.0, head_cy - hw * 0.55), (cx + lx + hw * 2.0, head_cy - hw * 0.55),
                               (cx + lx + hw * 1.6, head_cy - hw * 0.75), (cx + lx + hw * 1.1, head_cy - hw * 0.8),
                               (cx + lx + hw * 1.0, head_cy - hw * 1.7), (cx + lx - hw * 1.0, head_cy - hw * 1.7),
                               (cx + lx - hw * 1.1, head_cy - hw * 0.8), (cx + lx - hw * 1.6, head_cy - hw * 0.75)]))
    # neck
    polys.append(("poly", [(cx + lx - hw * 0.55, head_cy + hw * 0.6), (cx + lx + hw * 0.55, head_cy + hw * 0.6),
                           (cx + lx * 0.9 + hw * 0.7, sh_y), (cx + lx * 0.9 - hw * 0.7, sh_y)]))
    if pose == "bust":
        bot = base_y
        polys.append(("poly", bezier((cx + lx * 0.8 - hw * 0.7, sh_y - 4), (cx - sw * 0.9, sh_y - 6),
                                     (cx - sw * 1.05, sh_y + H * 0.04)) +
                      [(cx - sw * 1.12, bot), (cx + sw * 1.12, bot)] +
                      bezier((cx + sw * 1.05, sh_y + H * 0.04), (cx + sw * 0.9, sh_y - 6),
                             (cx + lx * 0.8 + hw * 0.7, sh_y - 4))))
        return polys
    waist_y = base_y - H * 0.47 if pose != "seated" else base_y - H * 0.02
    hem_y = base_y - H * 0.22 if coat else waist_y + H * 0.04
    # torso / coat
    flare = H * 0.03 if coat else 0
    torso = (bezier((cx + lx * 0.8 - hw * 0.7, sh_y - 2), (cx - sw * 0.85, sh_y - 4), (cx - sw, sh_y + H * 0.035)) +
             [(cx - sw * 0.92, waist_y - H * 0.06),
              (cx - sw * 0.78 - flare, hem_y if pose != "seated" else waist_y),
              (cx + sw * 0.78 + flare, hem_y if pose != "seated" else waist_y),
              (cx + sw * 0.92, waist_y - H * 0.06)] +
             bezier((cx + sw, sh_y + H * 0.035), (cx + sw * 0.85, sh_y - 4), (cx + lx * 0.8 + hw * 0.7, sh_y - 2)))
    polys.append(("poly", torso))
    # arms
    aw = H * 0.032
    arm = arm or {}
    for side in (-1, 1):
        mode = arm.get("left" if side < 0 else "right", "down")
        sx = cx + side * sw * 0.9
        sy = sh_y + H * 0.03
        if mode == "down":
            ex, ey = sx + side * H * 0.02, sy + H * 0.2
            hx, hy = ex + side * H * 0.005, ey + H * 0.17
        elif mode == "forward":  # reaching forward/down onto a table (seen from behind)
            ex, ey = sx + side * H * 0.05, sy + H * 0.15
            hx, hy = cx + side * sw * 0.5, sy + H * 0.24
        elif mode == "up":
            ex, ey = sx + side * H * 0.06, sy - H * 0.06
            hx, hy = sx + side * H * 0.08, sy - H * 0.22
        elif mode == "point":
            ex, ey = sx + side * H * 0.13, sy + H * 0.02
            hx, hy = sx + side * H * 0.28, sy + H * 0.0
        elif mode == "gun":  # two-handed aim forward (side profile-ish)
            ex, ey = sx + side * H * 0.1, sy + H * 0.06
            hx, hy = cx + side * H * 0.02, sy + H * 0.1
        else:
            ex, ey = mode[0]
            hx, hy = mode[1]
        polys.append(("line", ([(sx, sy), (ex, ey), (hx, hy)], aw * 2)))
        polys.append(("ellipse", (hx, hy, aw * 1.05, aw * 1.25)))
    # legs
    lw = H * 0.042
    if pose == "seated":
        pass  # legs hidden under table / chair
    else:
        step = H * 0.09 if pose == "walk" else H * 0.03
        for side in (-1, 1):
            hipx = cx + side * sw * 0.42
            fx = cx + side * step
            polys.append(("line", ([(hipx, waist_y), (hipx + (fx - hipx) * 0.5, base_y - H * 0.24), (fx, base_y - lw * 0.4)],
                                   lw * 2)))
            polys.append(("poly", [(fx - lw * 1.1, base_y), (fx + lw * (1.6 if facing != "back" else 1.1), base_y),
                                   (fx + lw * 1.1, base_y - lw * 1.3), (fx - lw * 1.0, base_y - lw * 1.3)]))
    return polys


def draw_figure(m: Mask, polys, fill=255):
    for kind, data in polys:
        if kind == "ellipse":
            cx, cy, rx, ry = data
            m.ellipse(cx, cy, rx, ry, fill=fill)
        elif kind == "poly":
            m.poly(data, fill=fill)
        elif kind == "line":
            pts, wd = data
            m.line(pts, wd, fill=fill)
            for p in pts:
                m.ellipse(p[0], p[1], wd / 2, fill=fill)
    return m


def figure_mask(w, h, feather=0.6, **kw) -> np.ndarray:
    return draw_figure(Mask(w, h), figure(**kw)).get(feather)


# ----------------------------------------------------------------------------- compositing helpers
def text_layer(w, h, items: Iterable[dict]) -> np.ndarray:
    """Render RGBA text/graphics layer using PIL directly (premultiplied float RGBA)."""
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for it in items:
        f = font(it.get("font", "mono"), it.get("size", 32))
        col = tuple(int(c * 255) for c in C(it.get("color", "#ffffff"))) + (int(255 * it.get("alpha", 1.0)),)
        d.text(it["xy"], it["text"], font=f, fill=col, anchor=it.get("anchor", "la"),
               stroke_width=it.get("stroke", 0), stroke_fill=it.get("stroke_fill", (0, 0, 0, 255)))
    return np.asarray(im, np.float32) / 255.0


def over(base: np.ndarray, rgba: np.ndarray) -> np.ndarray:
    a = rgba[..., 3:4]
    return base * (1 - a) + rgba[..., :3] * a


def to_u8(img: np.ndarray) -> np.ndarray:
    return (img.clip(0, 1) * 255 + 0.5).astype(np.uint8)


def save(img: np.ndarray, path, alpha: np.ndarray | None = None):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    if alpha is not None:
        rgba = np.dstack([img.clip(0, 1), alpha.clip(0, 1)])
        Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), "RGBA").save(path)
    else:
        Image.fromarray(to_u8(img)).save(path)


def grade(img: np.ndarray, shadows="#0a1a22", highlights="#ffe2b0", contrast=1.12, sat=1.0,
          lift=0.0, gamma=1.0, split=0.5) -> np.ndarray:
    """Cinematic split-tone grade (never monochrome: sat >= 0.6)."""
    x = img.clip(0, 1.5)
    lum = (x * np.array([0.2126, 0.7152, 0.0722], np.float32)).sum(-1, keepdims=True)
    x = lum + (x - lum) * sat
    x = (x - 0.5) * contrast + 0.5 + lift
    x = x.clip(0, None) ** (1 / gamma)
    lum = (x * np.array([0.2126, 0.7152, 0.0722], np.float32)).sum(-1, keepdims=True).clip(0, 1)
    sh = C(shadows)
    hi = C(highlights)
    sw = (1 - lum) ** 2 * split
    hw = lum ** 2 * split
    x = x * (1 - sw * 0.5) + sh * sw * 0.5 * 2 * x.mean(-1, keepdims=True).clip(0.05, 1) + sh * sw * 0.25
    x = x * (1 - hw * 0.35) + x * hi * hw * 0.35 * 1.2
    return x.clip(0, 1)


def finish(img: np.ndarray, seed=0, texture=0.05, ht=0.22, ink=0.35, vig=0.5) -> np.ndarray:
    """Graphic-novel finishing pass for a keyframe background."""
    x = paint_texture(img, texture, seed)
    if ink:
        x = ink_edges(x, ink)
    if ht:
        x = halftone(x, strength=ht)
    if vig:
        x = vignette(x, vig)
    return x.clip(0, 1)
