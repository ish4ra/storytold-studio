"""Video 3 thumbnails — 9:16 cover + 16:9, branded and unbranded."""
import sys
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "pipeline"))
sys.path.insert(0, str(HERE))
import thumbs as T  # noqa: E402
from overlays import stamp_sprite  # noqa: E402
import build as B  # noqa: E402

KF = HERE.parent / "keyframes"
OUT = HERE.parent / "thumbnails"
WHITE, ICE, RED, TAPE = (255, 255, 255), (156, 200, 255), (255, 59, 48), (244, 241, 232)


def sign_art():
    art = Image.open(KF / "k01_park_sign.png").convert("RGBA")
    x, y = B.META["k01_tape"]
    tape = B.tape_strip(150, 48, 1.0).rotate(-4, expand=True, resample=Image.BICUBIC)
    art.alpha_composite(tape, (int(x - tape.width / 2), int(y - tape.height / 2)))
    return art


def make():
    art = sign_art()
    # ---------- 9:16
    for branded in (False, True):
        im = Image.new("RGBA", (1080, 1920), (6, 10, 14, 255))
        a2 = T._fit(art, (1080, 1920), (0.42, 0.62), 1.25)
        im.alpha_composite(a2)
        im = T.vignette(T.grade_pop(im), 0.55)
        st = stamp_sprite("FBI MOLE", "#e0222a", 150, sub="22 YEARS · SPYING FOR MOSCOW")
        im.alpha_composite(st.rotate(-8, expand=True, resample=Image.BICUBIC), (250, 1380))
        T.headline(im, [[("THE ", WHITE), ("FBI", RED)], [("CAUGHT ITS", WHITE)], [("OWN SPY", ICE)]],
                   540, 260, 160, max_w=980)
        if branded:
            T.brand(im, "tl", ICE)
            d = ImageDraw.Draw(im)
            d.text((540, 1840), "ROBERT HANSSEN · FOXSTONE PARK · 2001", font=T.font("monob", 32),
                   fill=(230, 238, 245, 230), anchor="mm")
        T.save_jpg(im, OUT / f"v3_hanssen_9x16_{'branded' if branded else 'unbranded'}.jpg")
    # ---------- 16:9
    for branded in (False, True):
        im = Image.new("RGBA", (1920, 1080), (6, 10, 14, 255))
        bg = T._fit(Image.open(KF / "k07_footbridge.png").convert("RGBA"), (1920, 1080), (0.5, 0.52), 1.0)
        im.alpha_composite(bg)
        sg = T._fit(art, (860, 1080), (0.45, 0.62), 1.3)
        im.alpha_composite(sg, (1060, 0))
        im = T.vignette(T.grade_pop(im), 0.5)
        sh = Image.new("RGBA", (1920, 1080), (0, 0, 0, 0))
        ImageDraw.Draw(sh).rectangle([0, 0, 1080, 1080], fill=(0, 0, 0, 140))
        im.alpha_composite(sh)
        T.headline(im, [[("THE ", WHITE), ("FBI", RED)], [("CAUGHT ITS", WHITE)], [("OWN SPY", ICE)]],
                   540, 290, 170, max_w=1000)
        st = stamp_sprite("FBI MOLE", "#e0222a", 96, sub="18 FEBRUARY 2001")
        im.alpha_composite(st.rotate(-8, expand=True, resample=Image.BICUBIC), (300, 790))
        if branded:
            T.brand(im, "tl", ICE)
        T.save_jpg(im, OUT / f"v3_hanssen_16x9_{'branded' if branded else 'unbranded'}.jpg")


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    make()
    print("thumbnails ->", OUT)
