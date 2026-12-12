"""
Storytold FBI Missions — 2.5D motion-comic compositor (Python + NumPy/OpenCV -> FFmpeg).

Scenes hold parallax layers (RGBA keyframe plates) + a camera move + a per-frame overlay
callback (motion-graphics UI). Global FX: whip-zoom / flash / glitch transitions, handheld
micro-shake on impact beats, light flicker, 35mm grain, vignette. Frames are rendered in
parallel worker processes, each piping raw RGB into its own FFmpeg encoder; chunks are
concatenated losslessly and the final pass muxes audio and burns the .ass captions.
"""
from __future__ import annotations

import math
import multiprocessing as mp
import os
import subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, List, Optional

import cv2
import numpy as np
from PIL import Image

W, H, FPS = 1080, 1920, 30


# ----------------------------------------------------------------------------- easing
def ease_in_out(t):
    t = min(max(t, 0.0), 1.0)
    return t * t * (3 - 2 * t)


def ease_out(t, p=3):
    t = min(max(t, 0.0), 1.0)
    return 1 - (1 - t) ** p


def ease_in(t, p=3):
    t = min(max(t, 0.0), 1.0)
    return t ** p


def lerp(a, b, t):
    return a + (b - a) * t


def clamp01(x):
    return min(max(x, 0.0), 1.0)


# ----------------------------------------------------------------------------- data
@dataclass
class Layer:
    path: str                     # PNG (RGB or RGBA)
    depth: float = 1.0            # parallax multiplier for camera pan/zoom (bg < 1 < fg)
    drift: tuple = (0.0, 0.0)     # extra px/sec drift (e.g., rain, fog)
    opacity: float = 1.0
    blend: str = "normal"         # normal | add | screen
    flicker: float = 0.0          # random opacity flicker amount
    _img: Optional[np.ndarray] = None

    def load(self):
        if self._img is None:
            im = Image.open(self.path)
            im = im.convert("RGBA")
            self._img = np.asarray(im, np.float32) / 255.0
        return self._img


@dataclass
class Camera:
    zoom: tuple = (1.0, 1.08)
    x: tuple = (0.0, 0.0)          # pan in output px (positive moves view right)
    y: tuple = (0.0, 0.0)
    rot: tuple = (0.0, 0.0)        # degrees
    ease: str = "inout"            # inout | linear | out | in


@dataclass
class Scene:
    name: str
    start: float
    end: float
    layers: List[Layer]
    cam: Camera = field(default_factory=Camera)
    overlay: Optional[Callable] = None    # overlay(ctx) -> RGBA float (H,W,4) or None
    trans_in: str = "cut"                 # cut | whip | flash | glitch | fade
    trans_out: str = "cut"
    grade: Optional[Callable] = None      # per-frame grade callable(img, t_local) -> img


@dataclass
class Ctx:
    t: float          # absolute seconds
    tl: float         # local seconds in scene
    p: float          # progress 0..1
    dur: float
    frame: int
    scene: Scene


@dataclass
class Project:
    scenes: List[Scene]
    duration: float
    shakes: list = field(default_factory=list)      # (t, amplitude_px, duration)
    flashes: list = field(default_factory=list)     # (t, (r,g,b), duration, strength)
    glitches: list = field(default_factory=list)    # (t, duration, strength)
    global_overlay: Optional[Callable] = None       # drawn over everything (pre-grain)
    grain: float = 0.055
    vignette: float = 0.25
    seed: int = 7


# ----------------------------------------------------------------------------- rendering
_cam_ease = {"inout": ease_in_out, "linear": lambda t: clamp01(t), "out": ease_out, "in": ease_in}


def _render_layer(acc: np.ndarray, layer: Layer, cam_z, cam_x, cam_y, cam_r, tl, rng):
    img = layer.load()
    lh, lw = img.shape[:2]
    base = max(W / lw, H / lh)
    d = layer.depth
    z = base * (1 + (cam_z - 1) * d)
    tx = -cam_x * d + layer.drift[0] * tl
    ty = -cam_y * d + layer.drift[1] * tl
    M = cv2.getRotationMatrix2D((lw / 2, lh / 2), cam_r * d, z)
    M[0, 2] += W / 2 - lw / 2 + tx
    M[1, 2] += H / 2 - lh / 2 + ty
    if layer.drift != (0.0, 0.0):
        warped = cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    else:
        warped = cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT,
                                borderValue=(0, 0, 0, 0))
    a = warped[..., 3:4] * layer.opacity
    if layer.flicker:
        a = a * (1 - layer.flicker * rng.random())
    rgb = warped[..., :3]
    if layer.blend == "normal":
        acc[:] = acc * (1 - a) + rgb * a
    elif layer.blend == "add":
        acc[:] = acc + rgb * a
    elif layer.blend == "screen":
        acc[:] = 1 - (1 - acc) * (1 - rgb * a)


def render_scene_frame(sc: Scene, t: float, frame: int, rng) -> np.ndarray:
    dur = sc.end - sc.start
    tl = t - sc.start
    p = clamp01(tl / dur)
    e = _cam_ease[sc.cam.ease](p)
    z = lerp(*sc.cam.zoom, e)
    x = lerp(*sc.cam.x, e)
    y = lerp(*sc.cam.y, e)
    r = lerp(*sc.cam.rot, e)
    acc = np.zeros((H, W, 3), np.float32)
    for L in sc.layers:
        _render_layer(acc, L, z, x, y, r, tl, rng)
    if sc.grade:
        acc = sc.grade(acc, tl)
    if sc.overlay:
        ov = sc.overlay(Ctx(t, tl, p, dur, frame, sc))
        if ov is not None:
            if isinstance(ov, list):
                for o in ov:
                    acc = _comp(acc, o)
            else:
                acc = _comp(acc, ov)
    return acc


def _comp(acc, ov):
    if ov.shape[2] == 4:
        a = ov[..., 3:4]
        return acc * (1 - a) + ov[..., :3] * a
    return acc + ov


def zoom_blur(img: np.ndarray, amount: float, steps=5) -> np.ndarray:
    if amount <= 0.002:
        return img
    out = np.zeros_like(img)
    for i in range(steps):
        s = 1 + amount * i / (steps - 1)
        M = cv2.getRotationMatrix2D((W / 2, H / 2), 0, s)
        out += cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    return out / steps


def rgb_split(img, px):
    if px < 0.5:
        return img
    out = img.copy()
    M1 = np.float32([[1, 0, px], [0, 1, 0]])
    M2 = np.float32([[1, 0, -px], [0, 1, 0]])
    out[..., 0] = cv2.warpAffine(img[..., 0], M1, (W, H), borderMode=cv2.BORDER_REFLECT)
    out[..., 2] = cv2.warpAffine(img[..., 2], M2, (W, H), borderMode=cv2.BORDER_REFLECT)
    return out


def slice_glitch(img, strength, rng):
    out = img.copy()
    n = int(4 + 10 * strength)
    for _ in range(n):
        y0 = int(rng.integers(0, H - 40))
        hgt = int(rng.integers(8, 90))
        dx = int(rng.normal(0, 60 * strength))
        out[y0:y0 + hgt] = np.roll(img[y0:y0 + hgt], dx, axis=1)
    return out


class Grain:
    def __init__(self, seed=7, n=16):
        rng = np.random.default_rng(seed)
        self.frames = []
        for _ in range(n):
            g = rng.normal(0, 1, (H // 2, W // 2)).astype(np.float32)
            g = cv2.resize(g, (W, H), interpolation=cv2.INTER_LINEAR)
            g = cv2.GaussianBlur(g, (3, 3), 0.6)
            self.frames.append(g)

    def apply(self, img, frame, amt):
        g = self.frames[frame % len(self.frames)]
        lum = img.mean(axis=2, keepdims=True)
        return img + g[..., None] * amt * (0.55 + 0.45 * (1 - lum)) * 0.5


def _vignette_mask(strength):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    d = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 * 0.75 + ((yy - H / 2) / (H / 2)) ** 2)
    return (1 - strength * (d / 1.3).clip(0, 1) ** 2.4)[..., None].astype(np.float32)


TRANS_FR = 6  # frames for whip/glitch halves


def render_frame(proj: Project, frame: int, grain: Grain, vig) -> np.ndarray:
    t = frame / FPS
    rng = np.random.default_rng(proj.seed * 100003 + frame)
    sc_i = next((i for i, s in enumerate(proj.scenes) if s.start <= t < s.end), len(proj.scenes) - 1)
    sc = proj.scenes[sc_i]
    img = render_scene_frame(sc, t, frame, rng)

    # transitions (in/out halves around boundaries)
    f_in = (t - sc.start) * FPS
    f_out = (sc.end - t) * FPS
    if sc.trans_in == "fade" and sc_i > 0 and f_in < 12:
        prev = proj.scenes[sc_i - 1]
        a = f_in / 12
        img = img * a + render_scene_frame(prev, min(t, prev.end - 1e-3), frame, rng) * (1 - a)
    if sc.trans_in == "whip" and f_in < TRANS_FR:
        k = 1 - f_in / TRANS_FR
        img = zoom_blur(img, 0.22 * k * k)
        img = img + 0.25 * k * k
    if sc.trans_out == "whip" and f_out < TRANS_FR:
        k = 1 - f_out / TRANS_FR
        M = cv2.getRotationMatrix2D((W / 2, H / 2), 0, 1 + 0.18 * k * k)
        img = cv2.warpAffine(img, M, (W, H), borderMode=cv2.BORDER_REFLECT)
        img = zoom_blur(img, 0.25 * k * k)
    if sc.trans_in == "glitch" and f_in < TRANS_FR:
        k = 1 - f_in / TRANS_FR
        img = slice_glitch(rgb_split(img, 18 * k), k, rng)
    if sc.trans_out == "glitch" and f_out < TRANS_FR:
        k = 1 - f_out / TRANS_FR
        img = slice_glitch(rgb_split(img, 18 * k), k, rng)
    if sc.trans_in == "flash" and f_in < 8:
        img = img + (1 - f_in / 8) ** 2 * 0.9

    # global glitches
    for (gt, gd, gs) in proj.glitches:
        if gt <= t < gt + gd:
            k = gs * (1 - (t - gt) / gd)
            img = slice_glitch(rgb_split(img, 14 * k), k, rng)

    # flashes
    for (ft, col, fd, fs) in proj.flashes:
        if ft <= t < ft + fd:
            k = fs * (1 - (t - ft) / fd) ** 2
            img = img + np.array(col, np.float32) * k

    if proj.global_overlay:
        ov = proj.global_overlay(Ctx(t, t, t / proj.duration, proj.duration, frame, sc))
        if ov is not None:
            img = _comp(img, ov)

    # handheld micro-shake on impact beats (+ always-on subtle float)
    sx = math.sin(t * 1.3) * 1.2 + math.sin(t * 2.9 + 1) * 0.8
    sy = math.cos(t * 1.1) * 1.2 + math.sin(t * 3.7) * 0.6
    for (st, amp, sd) in proj.shakes:
        if st <= t < st + sd:
            k = amp * (1 - (t - st) / sd) ** 1.5
            sx += rng.normal(0, k)
            sy += rng.normal(0, k)
    if abs(sx) + abs(sy) > 0.3:
        M = np.float32([[1.012, 0, sx - W * 0.006], [0, 1.012, sy - H * 0.006]])
        img = cv2.warpAffine(img, M, (W, H), borderMode=cv2.BORDER_REFLECT)

    img = img * vig
    img = grain.apply(img, frame, proj.grain)
    return img


def _worker(args):
    build_fn, frames, out_path, crf = args
    proj = build_fn()
    grain = Grain(proj.seed)
    vig = _vignette_mask(proj.vignette)
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
           "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", str(crf),
           "-pix_fmt", "yuv420p", "-tune", "film", out_path]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for f in frames:
        img = render_frame(proj, f, grain, vig)
        p.stdin.write((img.clip(0, 1) * 255 + 0.5).astype(np.uint8).tobytes())
    p.stdin.close()
    p.wait()
    return out_path


def render_video(build_fn: Callable[[], Project], out_path: str, workdir: str, workers: int = 4, crf: int = 14,
                 frame_range=None):
    """build_fn must be a top-level picklable callable that returns the Project (rebuilt per worker)."""
    proj = build_fn()
    n = int(round(proj.duration * FPS))
    frames = list(range(n)) if frame_range is None else list(range(*frame_range))
    os.makedirs(workdir, exist_ok=True)
    chunks = np.array_split(frames, workers)
    jobs = [(build_fn, list(map(int, c)), os.path.join(workdir, f"chunk_{i:02d}.mp4"), crf)
            for i, c in enumerate(chunks) if len(c)]
    with mp.get_context("fork").Pool(len(jobs)) as pool:
        outs = pool.map(_worker, jobs)
    lst = os.path.join(workdir, "chunks.txt")
    with open(lst, "w") as fh:
        for o in outs:
            fh.write(f"file '{os.path.abspath(o)}'\n")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy",
                    out_path], check=True)
    return out_path


def still(build_fn, t: float, out_png: str):
    proj = build_fn()
    grain = Grain(proj.seed)
    vig = _vignette_mask(proj.vignette)
    img = render_frame(proj, int(t * FPS), grain, vig)
    Image.fromarray((img.clip(0, 1) * 255 + 0.5).astype(np.uint8)).save(out_png)


def mux_final(video: str, audio: str, ass: str, fonts_dir: str, out: str, crf: int = 18):
    ass_esc = ass.replace(":", r"\:")
    fd_esc = fonts_dir.replace(":", r"\:")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", video, "-i", audio,
                    "-vf", f"ass='{ass_esc}':fontsdir='{fd_esc}'",
                    "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "slow", "-crf", str(crf),
                    "-maxrate", "10M", "-bufsize", "20M",
                    "-pix_fmt", "yuv420p", "-profile:v", "high", "-r", str(FPS),
                    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", "-shortest", out],
                   check=True)
    return out


def cam_state(sc: Scene, t: float):
    p = clamp01((t - sc.start) / (sc.end - sc.start))
    e = _cam_ease[sc.cam.ease](p)
    return lerp(*sc.cam.zoom, e), lerp(*sc.cam.x, e), lerp(*sc.cam.y, e), lerp(*sc.cam.rot, e)


def project(sc: Scene, t: float, px: float, py: float, layer_index: int = 0):
    """Map plate coordinates of a scene layer to output-frame coordinates. Returns (x, y, scale)."""
    L = sc.layers[layer_index]
    img = L.load()
    lh, lw = img.shape[:2]
    z, x, y, r = cam_state(sc, t)
    d = L.depth
    base = max(W / lw, H / lh)
    zz = base * (1 + (z - 1) * d)
    tl = t - sc.start
    dx, dy = (px - lw / 2) * zz, (py - lh / 2) * zz
    if r:
        a = math.radians(-r * d)
        dx, dy = dx * math.cos(a) - dy * math.sin(a), dx * math.sin(a) + dy * math.cos(a)
    return W / 2 + dx - x * d + L.drift[0] * tl, H / 2 + dy - y * d + L.drift[1] * tl, zz
