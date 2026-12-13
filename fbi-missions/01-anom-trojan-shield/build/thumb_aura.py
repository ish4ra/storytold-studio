"""Video 1 'aura' vertical thumbnail — path-traced 3D hero (Blender/Cycles, built in code) + poster type.

    python3 thumb_aura.py art [preview]   # render the 3D hero plate
    python3 thumb_aura.py compose         # poster typography -> thumbnails/
"""
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
EP = HERE.parent
sys.path.insert(0, str(EP.parents[0] / "pipeline"))
import poster_type as PT  # noqa: E402

ART = EP / "keyframes" / "aura_art.png"
SCREEN = EP / "keyframes" / "aura_screen.png"
OUT = EP / "thumbnails"
FONTS = EP.parents[0] / "pipeline" / "fonts"


def screen_texture():
    w, h = 660, 1400
    im = Image.new("RGB", (w, h), (6, 8, 10))
    d = ImageDraw.Draw(im)
    d.text((34, 26), "9:41", font=PT.F("mont", 30, "SemiBold"), fill=(230, 235, 240))
    d.text((w - 34, 26), "▮▮▮ 87%", font=PT.F("mont", 26, "SemiBold"), fill=(230, 235, 240), anchor="ra")
    d.text((w - 40, 330), "7 × 6", font=PT.F("mont", 64, "Medium"), fill=(150, 160, 170), anchor="rs")
    d.text((w - 36, 520), "42", font=PT.F("mont", 230, "Light"), fill=(255, 255, 255), anchor="rs")
    keys = [["AC", "±", "%", "÷"], ["7", "8", "9", "×"], ["4", "5", "6", "−"], ["1", "2", "3", "+"],
            ["0", "", ".", "="]]
    r = 64
    for i, row in enumerate(keys):
        for j, k in enumerate(row):
            if k == "":
                continue
            cx, cy = 92 + j * 158, 650 + i * 158
            op = j == 3
            top = i == 0
            col = (255, 159, 10) if op else (165, 165, 165) if top else (51, 51, 51)
            if k == "0":
                d.rounded_rectangle([cx - r, cy - r, cx + 158 + r, cy + r], r, fill=col)
                d.text((cx, cy), "0", font=PT.F("mont", 62, "Medium"), fill=(255, 255, 255), anchor="mm")
                continue
            if k == "=":
                d.ellipse([cx - r - 6, cy - r - 6, cx + r + 6, cy + r + 6], fill=(255, 210, 120))
            d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
            d.text((cx, cy), k, font=PT.F("mont", 62, "Medium"), fill=(0, 0, 0) if top else (255, 255, 255),
                   anchor="mm")
    im.save(SCREEN)


def bill_texture(path):
    import numpy as np
    w, h = 1000, 430
    rng = np.random.default_rng(2)
    a = np.zeros((h, w, 3), np.float32)
    a[:] = (0.78, 0.82, 0.72)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    guil = (np.sin(xx * 0.09 + np.sin(yy * 0.05) * 4) * np.sin(yy * 0.08 + np.sin(xx * 0.03) * 3)) * 0.5 + 0.5
    a -= (guil[..., None] * np.array((0.22, 0.16, 0.24))) * 0.55
    im = Image.fromarray((a.clip(0, 1) * 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    ink = (40, 70, 50)
    d.rectangle([18, 18, w - 18, h - 18], outline=ink, width=8)
    d.rectangle([34, 34, w - 34, h - 34], outline=ink, width=2)
    d.ellipse([w / 2 - 120, h / 2 - 150, w / 2 + 120, h / 2 + 150], fill=(150, 160, 140), outline=ink, width=5)
    for (x, y) in ((90, 90), (w - 90, 90), (90, h - 90), (w - 90, h - 90)):
        d.text((x, y), "100", font=PT.F("play", 70, "Black"), fill=ink, anchor="mm")
    d.text((w / 2 + 250, h / 2), "100", font=PT.F("play", 150, "Black"), fill=(30, 90, 70), anchor="mm")
    d.text((w / 2 - 280, h / 2 - 40), "FEDERAL", font=PT.F("play", 40, "Bold"), fill=ink, anchor="mm")
    d.text((w / 2 - 280, h / 2 + 10), "RESERVE NOTE", font=PT.F("play", 30, "Bold"), fill=ink, anchor="mm")
    im.save(path)


def art(preview=False):
    import poster3d as B
    screen_texture()
    B.reset(540 if preview else 1080, 960 if preview else 1920, 48 if preview else 256)
    B.world((0.004, 0.006, 0.01), 1.0, fog=0.018, fog_color=(0.7, 0.8, 0.9), aniso=0.6)
    table = B.mat_noise_rough("table", (0.012, 0.016, 0.02), 0.02, 0.35, scale=6, bump=0.08)
    B.plane("table", (6, 6), (0, 1.5, 0), material=table)
    # cash stacks
    paper = B.mat_wood("cash", (0.60, 0.64, 0.54), (0.44, 0.48, 0.39), scale=420, rough=0.8, stretch=1, axis="Z")
    band = B.mat("band", (0.85, 0.66, 0.30), rough=0.45)
    bill_png = EP / "keyframes" / "aura_bill.png"
    bill_texture(bill_png)
    bill = B.mat_emit_image("bill", str(bill_png), strength=0.0, rough=0.7)
    stacks = [(-0.045, 0.0, 0, 3), (0.045, 0.005, 2, 3), (-0.16, 0.12, 35, 2), (0.17, 0.10, -20, 2),
              (-0.02, 0.21, 80, 1)]
    for i, (x, y, rz, n) in enumerate(stacks):
        for k in range(n):
            z = 0.016 + k * 0.032
            B.box(f"cash{i}_{k}", (0.068, 0.157, 0.030), (x, y, z), (0, 0, math.radians(rz + k * 3)), paper, 0.002)
            B.box(f"band{i}_{k}", (0.071, 0.034, 0.031), (x, y, z), (0, 0, math.radians(rz + k * 3)), band, 0.001)
            B.plane(f"bill{i}_{k}", (0.157, 0.067), (x, y, z + 0.0151), (0, 0, math.radians(rz + k * 3 + 90)), bill)
    # phone on top of the two front stacks
    top_z = 0.016 + 2 * 0.032 + 0.016 + 0.005
    rz = math.radians(-14)
    body = B.mat("body", (0.015, 0.016, 0.018), rough=0.35, metal=0.6)
    B.box("phone", (0.076, 0.162, 0.009), (0, 0.0, top_z), (0, 0, rz), body, bevel=0.007, segs=6)
    scr = B.mat_emit_image("screen", str(SCREEN), strength=4.0)
    B.plane("screen", (0.0705, 0.1505), (0, 0.0, top_z + 0.0047), (0, 0, rz), scr)
    # camera bump
    B.box("cam_bar", (0.07, 0.018, 0.003), (0, 0.0, top_z - 0.006), (0, 0, rz), body, 0.001)
    # city bokeh behind (amber / cyan / white + police red & blue hint)
    B.bokeh_field(90, (0, 3.2, 0.55), (2.4, 1.0, 0.45), [(1.0, 0.55, 0.15), (0.2, 0.8, 1.0), (1, 0.9, 0.75)],
                  0.03, 0.09, (4, 14), seed=3)
    B.bokeh_field(8, (-0.55, 2.4, 0.45), (0.3, 0.4, 0.2), [(1.0, 0.05, 0.08)], 0.05, 0.1, (12, 30), seed=7)
    B.bokeh_field(8, (0.55, 2.4, 0.45), (0.3, 0.4, 0.2), [(0.1, 0.3, 1.0)], 0.05, 0.1, (12, 30), seed=8)
    # lights
    B.light("AREA", 55, (1.0, 0.5, 0.15), (-0.55, 0.45, 0.22), target=(0, 0, 0.06), size=0.25, name="amber_rim")
    B.light("AREA", 50, (0.2, 0.75, 1.0), (0.55, 0.45, 0.22), target=(0, 0, 0.06), size=0.25, name="cyan_rim")
    B.light("SPOT", 6, (0.7, 0.9, 1.0), (0.0, -0.05, 0.8), target=(0, 0.0, 0.0), spot_deg=16, blend=0.9,
            size=0.03, name="top")
    B.light("AREA", 0.6, (0.5, 0.6, 0.8), (0, -0.6, 0.4), target=(0, 0, 0.05), size=1.0, name="fill")
    B.camera((0.0, -0.50, 0.30), (0.0, 0.08, 0.05), lens=36, fstop=2.0, focus=0.58, shift=(0, 0.1))
    B.render(ART)


def compose():
    OUT.mkdir(exist_ok=True)
    base = Image.open(ART).convert("RGB").resize((1080, 1920), Image.LANCZOS)
    base = PT.zoom(base, 1.1, 0.5, 0.44)
    base = PT.finish(base, bloom=0.45, vignette=0.6, grain=0.03, sat=1.1)
    base = PT.shade_bands(base, top=0.75, top_h=820, bottom=0.8, bottom_h=520)
    for branded in (True, False):
        im = base.copy()
        PT.kicker(im, 235, "OPERATION TROJAN SHIELD · 2018", (255, 176, 32), size=28)
        PT.headline(im, [("CRIMINALS", (255, 255, 255)), ("BOUGHT THE", (255, 255, 255)),
                         ("FBI'S PHONE.", (255, 176, 32))], 285, size=172, glow=(255, 140, 20))
        PT.tag(im, (540, 790), "EVERY MESSAGE COPIED TO THE FBI", (200, 20, 32), size=26)
        PT.statline(im, 1760, ["12,000 DEVICES", "27M MESSAGES", "800+ ARRESTS"])
        if branded:
            PT.brand(im, 1845)
        im.save(OUT / f"v1_anom_aura_9x16_{'branded' if branded else 'unbranded'}.jpg", quality=93)


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "all"
    if cmd in ("art", "all"):
        art(preview="preview" in sys.argv)
    if cmd in ("compose", "all"):
        compose()
