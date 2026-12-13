"""Video 3 'aura' vertical thumbnail — path-traced 3D hero (Blender/Cycles, built in code) + poster type.

    python3 thumb_aura.py art [preview] | compose | all
"""
import math
import random
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
EP = HERE.parent
FONTS = EP.parents[0] / "pipeline" / "fonts"
sys.path.insert(0, str(EP.parents[0] / "pipeline"))
import poster_type as PT  # noqa: E402

ART = EP / "keyframes" / "aura_art.png"
OUT = EP / "thumbnails"


def art(preview=False):
    import poster3d as B
    rnd = random.Random(11)
    B.reset(540 if preview else 1080, 960 if preview else 1920, 48 if preview else 200)
    B.world((0.008, 0.013, 0.022), 1.0, fog=0.05, fog_color=(0.6, 0.7, 0.85), aniso=0.6)
    ground = B.mat_noise_rough("ground", (0.018, 0.02, 0.022), 0.03, 0.55, scale=2.5, bump=0.25)
    B.plane("ground", (90, 90), (0, 30, 0), material=ground)
    # path (lighter, wetter)
    path = B.mat_noise_rough("path", (0.05, 0.05, 0.05), 0.02, 0.3, scale=5, bump=0.15)
    B.plane("path", (2.2, 60), (0.6, 30, 0.002), material=path)
    # winter woods
    bark = B.mat("bark", (0.03, 0.025, 0.02), rough=0.8)
    for i in range(95):
        x = rnd.uniform(-14, 14)
        y = rnd.uniform(3.5, 40)
        if -0.8 < x < 2.2:
            continue
        r = rnd.uniform(0.1, 0.32)
        B.cyl(f"tree{i}", r, 16, (x, y, 8), (rnd.uniform(-0.05, 0.05), rnd.uniform(-0.05, 0.05), 0), bark,
              verts=12, r2=r * 0.4)
        for k in range(rnd.randint(1, 3)):  # a few bare limbs
            z = rnd.uniform(3, 9)
            ang = rnd.uniform(0, 6.28)
            B.cyl(f"limb{i}_{k}", r * 0.25, rnd.uniform(1.5, 3.5),
                  (x + math.cos(ang) * 0.8, y + math.sin(ang) * 0.8, z), (math.radians(rnd.uniform(35, 60)), 0, ang),
                  bark, verts=8, r2=r * 0.05)
    # Foxstone Park sign: two posts + routed board
    wood = B.mat_wood("signwood", (0.30, 0.17, 0.08), (0.10, 0.05, 0.02), scale=4, rough=0.35, stretch=12)
    post_wood = B.mat_wood("postwood", (0.24, 0.13, 0.06), (0.08, 0.04, 0.02), scale=5, rough=0.35, stretch=14,
                           axis="Z")
    px0, px1, py = -0.38, 1.62, 1.9
    for px in (px0, px1):
        B.box(f"post{px}", (0.11, 0.11, 2.1), (px, py, 1.05), material=post_wood, bevel=0.01)
    B.box("board", (2.25, 0.07, 0.62), (0.62, py - 0.06, 1.80), material=wood, bevel=0.012)
    paint = B.mat("paint", (0.85, 0.76, 0.56), rough=0.45)
    B.text("signtxt", "FOXSTONE PARK", str(FONTS / "PlayfairDisplay-Variable.ttf"), 0.24,
           (0.62, py - 0.096, 1.80), (math.radians(90), 0, 0), paint, extrude=0.004)
    # the signal: a strip of white adhesive tape across the left post
    tape = B.mat("tape", (0.92, 0.9, 0.84), rough=0.55, emit=(1, 1, 1), emit_strength=0.35)
    B.box("tape", (0.16, 0.006, 0.05), (px0, py - 0.058, 0.98), (0, math.radians(-4), 0), tape, bevel=0.001)
    # figure walking away down the path (overcoat silhouette)
    fig = B.mat("fig", (0.005, 0.005, 0.006), rough=0.8)
    fx, fy = 0.75, 10.5
    B.cyl("coat", 0.32, 1.15, (fx, fy, 0.95), material=fig, r2=0.22)
    B.cyl("shoulders", 0.24, 0.35, (fx, fy, 1.6), material=fig, r2=0.2)
    B.sphere("head", 0.12, (fx, fy, 1.88), fig)
    B.cyl("legL", 0.07, 0.5, (fx - 0.1, fy, 0.25), material=fig)
    B.cyl("legR", 0.07, 0.5, (fx + 0.12, fy - 0.12, 0.25), (math.radians(-12), 0, 0), fig)
    # lights: sodium streetlight far down the path, agents' flashlight beams, distant red/blue strobes
    B.light("POINT", 900, (1.0, 0.62, 0.3), (2.2, 17, 4.2), size=0.2, name="street")
    B.sphere("lamp", 0.12, (2.2, 17, 4.2), B.mat("lampglow", (1, 0.7, 0.4), emit=(1, 0.65, 0.35), emit_strength=40))
    for i, (sx, sy, sz) in enumerate(((-4.5, 7.0, 1.5), (5.0, 8.0, 1.6), (-3.0, 13.0, 1.4))):
        B.light("SPOT", 2600, (0.85, 0.93, 1.0), (sx, sy, sz), target=(fx, fy, 1.3), spot_deg=7, blend=0.5,
                size=0.02, name=f"flash{i}")
    B.light("POINT", 500, (1.0, 0.05, 0.06), (-2.5, 24, 1.2), size=0.15, name="red")
    B.light("POINT", 500, (0.1, 0.25, 1.0), (3.5, 24, 1.2), size=0.15, name="blue")
    B.light("AREA", 3000, (0.55, 0.7, 1.0), (0, 45, 18), target=(0, 10, 0), size=20, name="moon_back")
    B.light("SPOT", 140, (0.75, 0.85, 1.0), (-1.6, py - 1.6, 1.6), target=(px0, py, 1.0), spot_deg=10, blend=0.6, size=0.05, name="key_tape")
    B.light("AREA", 10, (1.0, 0.7, 0.4), (1.2, 0.9, 0.6), target=(px0, py, 1.0), size=0.4, name="warm_bounce")
    B.camera((px0 + 0.30, py - 2.2, 1.0), (px0 + 0.95, py + 9, 1.25), lens=22, fstop=2.2, focus=2.2, shift=(0, 0.0))
    B.render(ART)


def compose():
    OUT.mkdir(exist_ok=True)
    base = Image.open(ART).convert("RGB").resize((1080, 1920), Image.LANCZOS)
    base = PT.rain(base, n=1700, seed=9, alpha=60)
    base = PT.finish(base, bloom=0.45, vignette=0.62, grain=0.035, sat=1.05, warm=(0.98, 1.0, 1.04))
    base = PT.shade_bands(base, top=0.78, top_h=820, bottom=0.8, bottom_h=520)
    for branded in (True, False):
        im = base.copy()
        PT.kicker(im, 235, "THE FBI'S OWN AGENT · 1979–2001", (150, 200, 255), size=28)
        PT.headline(im, [("HE SPIED", (255, 255, 255)), ("FOR MOSCOW", (255, 255, 255)),
                         ("FOR 22 YEARS.", (255, 59, 48))], 285, size=172, glow=(255, 40, 30))
        PT.tag(im, (540, 790), "THE SIGNAL: ONE STRIP OF WHITE TAPE", (236, 232, 222), fg=(20, 20, 24), size=24)
        PT.statline(im, 1760, ["FOXSTONE PARK, VA", "FEB 18, 2001", "LIFE WITHOUT PAROLE"])
        if branded:
            PT.brand(im, 1845)
        im.save(OUT / f"v3_hanssen_aura_9x16_{'branded' if branded else 'unbranded'}.jpg", quality=93)


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "all"
    if cmd in ("art", "all"):
        art(preview="preview" in sys.argv)
    if cmd in ("compose", "all"):
        compose()
