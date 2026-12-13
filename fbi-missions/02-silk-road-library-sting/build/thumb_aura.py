"""Video 2 'aura' vertical thumbnail — path-traced 3D hero (Blender/Cycles, built in code) + poster type.

    python3 thumb_aura.py art [preview] | compose | all
"""
import math
import random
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


def screen_texture():
    w, h = 1600, 1000
    im = Image.new("RGB", (w, h), (238, 233, 220))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, w, 150], fill=(58, 82, 48))
    d.text((50, 75), "SILK ROAD", font=PT.F("oswald", 86, "Bold"), fill=(242, 238, 222), anchor="lm")
    d.text((470, 82), "·  mastermind", font=PT.F("play", 58, "Regular"), fill=(214, 224, 200), anchor="lm")
    d.rectangle([0, 150, w, 270], fill=(225, 216, 196))
    d.text((50, 210), "logged in as:", font=PT.F("mont", 46, "Medium"), fill=(80, 80, 80), anchor="lm")
    d.text((400, 210), "Dread Pirate Roberts", font=PT.F("mont", 56, "ExtraBold"), fill=(170, 20, 20), anchor="lm")
    rows = ["vendors", "orders pending", "support tickets", "commission (฿)", "server status"]
    for i, r in enumerate(rows):
        y = 320 + i * 125
        d.rectangle([50, y, w - 50, y + 100], fill=(226, 220, 205))
        d.text((90, y + 50), r, font=PT.F("mont", 44, "Medium"), fill=(40, 40, 40), anchor="lm")
        d.rectangle([w - 420, y + 28, w - 90, y + 72], fill=(30, 30, 30))
    im.save(SCREEN)


def art(preview=False):
    import poster3d as B
    screen_texture()
    rnd = random.Random(4)
    B.reset(540 if preview else 1080, 960 if preview else 1920, 48 if preview else 220)
    B.world((0.01, 0.006, 0.004), 1.0, fog=0.03, fog_color=(1.0, 0.85, 0.7), aniso=0.55)
    # table + floor
    table = B.mat_wood("table", (0.30, 0.14, 0.06), (0.09, 0.04, 0.015), scale=2.5, rough=0.32, stretch=10)
    B.box("table", (2.4, 1.4, 0.04), (0, 0.35, -0.02), material=table)
    B.plane("floor", (12, 12), (0, 2, -0.75), material=B.mat("floor", (0.03, 0.02, 0.015), rough=0.6))
    # laptop
    alu = B.mat("alu", (0.62, 0.64, 0.66), rough=0.28, metal=1.0)
    dark = B.mat("keys", (0.02, 0.02, 0.022), rough=0.5)
    B.box("base", (0.32, 0.22, 0.016), (0, 0, 0.008), material=alu, bevel=0.004)
    B.box("deck", (0.29, 0.115, 0.001), (0, 0.035, 0.0165), material=dark)
    B.box("pad", (0.10, 0.06, 0.001), (0, -0.07, 0.0165), material=B.mat("pad", (0.5, 0.52, 0.54), 0.35, 1.0))
    tilt = math.radians(-16)
    hy, hz, L = 0.108, 0.016, 0.215
    cy = hy + math.sin(-tilt) * L / 2
    cz = hz + math.cos(tilt) * L / 2
    B.box("lid", (0.32, 0.006, L), (0, cy + 0.003, cz), (tilt, 0, 0), alu, bevel=0.003)
    scr = B.mat_emit_image("screen", str(SCREEN), strength=2.0)
    B.plane("screen", (0.296, 0.185), (0, cy - 0.0005, cz + 0.004), (math.radians(90) + tilt, 0, 0), scr)
    # banker's lamp (left)
    brass = B.mat("brass", (0.8, 0.55, 0.25), rough=0.25, metal=1.0)
    B.cyl("lbase", 0.075, 0.02, (-0.42, 0.22, 0.01), material=brass)
    B.cyl("lstem", 0.008, 0.32, (-0.42, 0.22, 0.17), material=brass)
    green = B.mat("glass", (0.02, 0.35, 0.12), rough=0.15, emit=(0.05, 0.6, 0.2), emit_strength=0.6)
    B.cyl("shade", 0.07, 0.3, (-0.42, 0.18, 0.34), (0, math.radians(90), 0), green, verts=48)
    B.light("POINT", 9, (1.0, 0.72, 0.4), (-0.42, 0.18, 0.29), size=0.03, name="bulb")
    B.light("SPOT", 30, (1.0, 0.7, 0.38), (-0.42, 0.18, 0.3), target=(-0.3, 0.1, 0.0), spot_deg=95, blend=0.7,
            size=0.05, name="lamp_pool")
    # bookshelves behind
    shelf = B.mat("shelf", (0.10, 0.05, 0.022), rough=0.5)
    book_cols = [(0.35, 0.06, 0.04), (0.10, 0.16, 0.10), (0.42, 0.28, 0.10), (0.08, 0.10, 0.18), (0.45, 0.4, 0.3),
                 (0.22, 0.08, 0.12), (0.5, 0.3, 0.12), (0.1, 0.12, 0.1), (0.25, 0.2, 0.15), (0.6, 0.45, 0.25)]
    bmats = [B.mat(f"book{i}", c, rough=0.6) for i, c in enumerate(book_cols)]
    for side_y in (1.9,):
        B.box("back", (5, 0.05, 2.6), (0, side_y + 0.2, 0.55), material=shelf)
        for z in (-0.7, -0.25, 0.2, 0.65, 1.1, 1.55):
            B.box(f"sh{z}", (5, 0.32, 0.03), (0, side_y, z), material=shelf)
            x = -2.4
            while x < 2.4:
                bw = rnd.uniform(0.025, 0.06)
                bh = rnd.uniform(0.24, 0.36)
                B.box(f"b{x:.3f}{z}", (bw, rnd.uniform(0.18, 0.24), bh), (x, side_y - 0.02, z + 0.015 + bh / 2),
                      (0, rnd.uniform(-0.03, 0.03), 0), bmats[rnd.randrange(len(bmats))])
                x += bw + rnd.uniform(0.002, 0.01) + (0.15 if rnd.random() < 0.03 else 0)
    # the staged lovers' fight: two silhouettes behind, rim-lit red
    fig = B.mat("fig", (0.01, 0.01, 0.01), rough=0.7)
    for fx, h, r, lean in ((-0.36, 1.78, 0.2, 6), (0.34, 1.66, 0.18, -8)):
        B.cyl(f"body{fx}", r, 1.2, (fx, 1.2, -0.15), (0, math.radians(lean), 0), fig, r2=r * 0.85)
        B.cyl(f"chest{fx}", r * 1.15, 0.5, (fx, 1.2, h - 0.75 - 0.42), (0, math.radians(lean), 0), fig,
              r2=r * 0.95)
        B.sphere(f"head{fx}", 0.1, (fx + math.sin(math.radians(lean)) * 0.3, 1.2, h - 0.75 - 0.05), fig)
    B.light("AREA", 90, (1.0, 0.06, 0.04), (0, 1.45, 0.5), target=(0, 1.9, 0.6), size=1.4, name="red_back")
    B.light("SPOT", 40, (1.0, 0.1, 0.05), (0, 1.7, 1.6), target=(0, 1.15, 0.8), spot_deg=60, blend=0.8, size=0.2, name="red_rim")
    # window beam (warm afternoon) through the haze
    B.light("SPOT", 900, (1.0, 0.82, 0.6), (1.6, 0.9, 2.0), target=(0.05, 0.05, 0.0), spot_deg=18, blend=0.4,
            size=0.15, name="window")
    B.light("AREA", 4, (0.8, 0.9, 1.0), (0, -0.4, 0.3), target=(0, 0.05, 0.1), size=0.6, name="fill")
    B.camera((0.05, -0.56, 0.31), (-0.02, 0.12, 0.13), lens=22, fstop=1.8, focus=0.66, shift=(0, 0.13))
    B.render(ART)


def compose():
    OUT.mkdir(exist_ok=True)
    base = Image.open(ART).convert("RGB").resize((1080, 1920), Image.LANCZOS)
    base = PT.finish(base, bloom=0.4, vignette=0.6, grain=0.03, sat=1.08, warm=(1.03, 1.0, 0.96))
    base = PT.shade_bands(base, top=0.78, top_h=820, bottom=0.8, bottom_h=520)
    for branded in (True, False):
        im = base.copy()
        PT.kicker(im, 235, "SILK ROAD · SAN FRANCISCO · 2013", (255, 70, 60), size=28)
        PT.headline(im, [("THE FBI FAKED", (255, 255, 255)), ("A LOVERS' FIGHT", (255, 255, 255)),
                         ("FOR HIS LAPTOP.", (255, 59, 48))], 285, size=172, glow=(255, 40, 20))
        PT.tag(im, (540, 790), "THE DARK-WEB KING · STILL LOGGED IN", (20, 16, 12), fg=(255, 196, 140), size=24)
        PT.statline(im, 1760, ["$1.2 BILLION EMPIRE", "GLEN PARK LIBRARY", "OCT 1, 2013"])
        if branded:
            PT.brand(im, 1845)
        im.save(OUT / f"v2_silk_road_aura_9x16_{'branded' if branded else 'unbranded'}.jpg", quality=93)


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "all"
    if cmd in ("art", "all"):
        art(preview="preview" in sys.argv)
    if cmd in ("compose", "all"):
        compose()
