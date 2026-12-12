"""Video 2 thumbnails — 9:16 cover + 16:9, branded and unbranded."""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "pipeline"))
sys.path.insert(0, str(HERE))
import thumbs as T  # noqa: E402
from overlays import stamp_sprite  # noqa: E402
import build as B  # noqa: E402

KF = HERE.parent / "keyframes"
OUT = HERE.parent / "thumbnails"
WHITE, TUNG, RED, GLOW = (255, 255, 255), (255, 181, 107), (255, 42, 42), (207, 234, 255)


def warp_onto(plate: Image.Image, sprite: Image.Image, quad):
    """quad = [bl, br, tr, tl] in plate pixels."""
    w, h = sprite.size
    src = np.float32([[0, h], [w, h], [w, 0], [0, 0]])
    m = cv2.getPerspectiveTransform(src, np.float32(quad))
    arr = cv2.warpPerspective(np.asarray(sprite.convert("RGBA")), m, plate.size, flags=cv2.INTER_LINEAR)
    plate.alpha_composite(Image.fromarray(arr))
    return plate


def laptop_art():
    plate = Image.open(KF / "k08_screen_bb.png").convert("RGBA")
    return warp_onto(plate, B.scr_mastermind(2.0), B.META["k08_screen"])


def make():
    art = laptop_art()
    # ---------- 9:16
    for branded in (False, True):
        im = Image.new("RGBA", (1080, 1920), (8, 5, 3, 255))
        a2 = art.resize((1080, int(2112 * 1080 / 1188)), Image.LANCZOS)
        im.alpha_composite(a2, (0, 300))
        im = T.vignette(T.grade_pop(im), 0.55)
        st = stamp_sprite("LID OPEN", "#ff2a2a", 140, sub="1 OCTOBER 2013")
        im.alpha_composite(st.rotate(-9, expand=True, resample=Image.BICUBIC), (300, 1400))
        T.headline(im, [[("THE FBI NEEDED", WHITE)], [("THIS LAPTOP", TUNG)], [("OPEN", RED)]],
                   540, 250, 150, max_w=980)
        if branded:
            T.brand(im, "tl", TUNG)
            d = ImageDraw.Draw(im)
            d.text((540, 1840), "SILK ROAD · GLEN PARK LIBRARY · 2013", font=T.font("monob", 32),
                   fill=(245, 230, 210, 230), anchor="mm")
        T.save_jpg(im, OUT / f"v2_silk_road_9x16_{'branded' if branded else 'unbranded'}.jpg")
    # ---------- 16:9
    for branded in (False, True):
        im = Image.new("RGBA", (1920, 1080), (8, 5, 3, 255))
        bg = T._fit(Image.open(KF / "k04_library_wide.png").convert("RGBA"), (1920, 1080), (0.5, 0.35), 1.0)
        im.alpha_composite(bg)
        ph = T._fit(art, (820, 1080), (0.5, 0.42), 1.0)
        im.alpha_composite(ph, (1100, 0))
        im = T.vignette(T.grade_pop(im), 0.5)
        sh = Image.new("RGBA", (1920, 1080), (0, 0, 0, 0))
        ImageDraw.Draw(sh).rectangle([0, 0, 1120, 1080], fill=(0, 0, 0, 150))
        im.alpha_composite(sh)
        T.headline(im, [[("THE FBI NEEDED", WHITE)], [("THIS LAPTOP", TUNG)], [("OPEN", RED)]],
                   560, 290, 160, max_w=1040)
        st = stamp_sprite("LID OPEN", "#ff2a2a", 96, sub="1 OCTOBER 2013")
        im.alpha_composite(st.rotate(-8, expand=True, resample=Image.BICUBIC), (300, 780))
        if branded:
            T.brand(im, "tl", TUNG)
        T.save_jpg(im, OUT / f"v2_silk_road_16x9_{'branded' if branded else 'unbranded'}.jpg")


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    make()
    print("thumbnails ->", OUT)
