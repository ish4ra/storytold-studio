"""Video 1 thumbnails — 9:16 cover + 16:9, branded and unbranded."""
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
WHITE, AMBER, CYAN, RED = (255, 255, 255), (255, 176, 32), (63, 224, 255), (255, 51, 68)


def phone_art(size):
    """Hand + phone plate with the ANØM login screen composited in."""
    bg = Image.open(KF / "k03_bg.png").convert("RGBA")
    fg = Image.open(KF / "k03_fg.png").convert("RGBA")
    scr = B.META["k03_screen"]
    sp = B.calc_screen(int(scr["w"]), int(scr["h"]), "", "", None, 0, 1.0, 4, seed=3)
    fg2 = Image.new("RGBA", fg.size, (0, 0, 0, 0))
    fg2.alpha_composite(sp, (int(scr["cx"] - sp.width / 2), int(scr["cy"] - sp.height / 2)))
    fg2.alpha_composite(fg, (0, 0))  # hand over screen edges
    # re-draw only screen region over the dark screen of fg (fg is opaque there) -> composite screen on top
    art = bg.copy()
    art.alpha_composite(fg)
    art.alpha_composite(sp, (int(scr["cx"] - sp.width / 2), int(scr["cy"] - sp.height / 2)))
    hand = fg.copy()
    # keep hand (non-phone) pixels on top: mask out phone rectangle
    m = Image.new("L", fg.size, 255)
    ImageDraw.Draw(m).rounded_rectangle([scr["cx"] - scr["w"] / 2 - 18, scr["cy"] - scr["h"] / 2 - 30,
                                         scr["cx"] + scr["w"] / 2 + 18, scr["cy"] + scr["h"] / 2 + 30], 60, fill=0)
    hand.putalpha(Image.composite(hand.getchannel("A"), Image.new("L", fg.size, 0), m))
    art.alpha_composite(hand)
    return art


def make():
    art = phone_art(None)
    # ---------- 9:16
    for branded in (False, True):
        im = Image.new("RGBA", (1080, 1920), (2, 8, 11, 255))
        a2 = art.resize((1080, int(2112 * 1080 / 1188)), Image.LANCZOS)
        im.alpha_composite(a2, (0, 330))
        im = T.vignette(T.grade_pop(im), 0.55)
        st = stamp_sprite("BCC: FBI", "#ff3344", 150, sub="EVERY MESSAGE COPIED")
        im.alpha_composite(st.rotate(-10, expand=True, resample=Image.BICUBIC), (380, 1330))
        T.headline(im, [[("THE ", WHITE), ("FBI", AMBER)], [("SOLD CRIMINALS", WHITE)], [("THIS PHONE", CYAN)]],
                   540, 260, 150, max_w=980)
        if branded:
            T.brand(im, "tl", AMBER)
            d = ImageDraw.Draw(im)
            d.text((540, 1840), "OPERATION TROJAN SHIELD", font=T.font("monob", 34), fill=(220, 240, 245, 230),
                   anchor="mm")
        T.save_jpg(im, OUT / f"v1_anom_9x16_{'branded' if branded else 'unbranded'}.jpg")
    # ---------- 16:9
    for branded in (False, True):
        im = Image.new("RGBA", (1920, 1080), (2, 10, 14, 255))
        bg = T._fit(Image.open(KF / "k05_worldmap.png").convert("RGBA"), (1920, 1080), (0.5, 0.45), 1.0)
        im.alpha_composite(bg)
        ph = T._fit(art, (760, 1080), (0.5, 0.4), 1.0)
        im.alpha_composite(ph, (1120, 0))
        im = T.vignette(T.grade_pop(im), 0.5)
        T.headline(im, [[("THE ", WHITE), ("FBI", AMBER), (" SOLD", WHITE)], [("CRIMINALS", WHITE)],
                        [("THIS PHONE", CYAN)]], 580, 300, 170, max_w=1040)
        st = stamp_sprite("BCC: FBI", "#ff3344", 96, sub="27 MILLION MESSAGES")
        im.alpha_composite(st.rotate(-8, expand=True, resample=Image.BICUBIC), (300, 760))
        if branded:
            T.brand(im, "tl", AMBER)
        T.save_jpg(im, OUT / f"v1_anom_16x9_{'branded' if branded else 'unbranded'}.jpg")


if __name__ == "__main__":
    make()
    print("thumbnails ->", OUT)
