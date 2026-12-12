"""Video 1 — Operation Trojan Shield / ANOM: full Python + FFmpeg render.

    python3 build.py audio      # narration (ElevenLabs George -> Kokoro fallback), music, SFX, mix
    python3 build.py stills     # preview stills
    python3 build.py render     # full 1080x1920 30fps render + captions burn-in
"""
from __future__ import annotations

import json
import math
import sys
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent
EP = HERE.parent
sys.path.insert(0, str(EP.parents[0] / "pipeline"))
sys.path.insert(0, str(HERE))

import audio as A  # noqa: E402
import captions as CAP  # noqa: E402
import motion as M  # noqa: E402
from motion import Layer, Camera, Scene, Project, W, H  # noqa: E402
from overlays import OV, stamp, dossier_card, ping, bubble, rgba  # noqa: E402
from painter import font  # noqa: E402
import episode  # noqa: E402

KF = EP / "keyframes"
AUD = EP / "audio"
FINAL = EP / "final"
CYAN, AMBER, ORANGE, RED, PAPER = "#3fe0ff", "#ffb020", "#ff8a1f", "#ff3344", "#e8e2d0"
META = json.loads((KF / "meta.json").read_text()) if (KF / "meta.json").exists() else {}


# ----------------------------------------------------------------------------- timing helpers
def load_words():
    d = json.loads((AUD / "words.json").read_text())
    return d["words"], {s["id"]: s for s in d["segments"]}, d["total"]


WORDS, SEG, TOTAL = load_words()
DUR = round(TOTAL + 0.55, 2)


def wt(seg_id, token, occ=0, end=False):
    """Absolute time of a word (matched case-insensitively, punctuation stripped) inside a segment."""
    s = SEG[seg_id]
    n = 0
    for w in WORDS:
        if s["start"] - 0.05 <= w["s"] <= s["end"] + 0.05:
            if w["w"].lower().strip(".,?!:…'\"") == token.lower().strip(".,?!:…'\""):
                if n == occ:
                    return w["e"] if end else w["s"]
                n += 1
    raise KeyError(f"{token} not in {seg_id}")


def seg_start(i):
    return 0.0 if i == 0 else SEG[episode.SEGMENTS[i]["id"]]["start"] - 0.12


# ----------------------------------------------------------------------------- screen sprites
def calc_screen(w, h, expr, result, pressed=None, glitch=0.0, login=0.0, pin=0, seed=0):
    im = Image.new("RGBA", (w, h), (4, 8, 10, 255))
    d = ImageDraw.Draw(im)
    if login < 1:
        d.text((w - 40, 250), expr, font=font("inter", 74), fill=(220, 240, 245, 255), anchor="rs")
        if result:
            d.text((w - 40, 340), result, font=font("inter", 54), fill=(110, 150, 160, 255), anchor="rs")
        keys = [["C", "( )", "%", "÷"], ["7", "8", "9", "×"], ["4", "5", "6", "−"], ["1", "2", "3", "+"],
                ["0", ".", "⌫", "="]]
        kx0, ky0, gap = 30, 430, 18
        kw = (w - kx0 * 2 - gap * 3) / 4
        kh = (h - ky0 - 60 - gap * 4) / 5
        for r, row in enumerate(keys):
            for c, k in enumerate(row):
                x0 = kx0 + c * (kw + gap)
                y0 = ky0 + r * (kh + gap)
                op = k in "÷×−+="
                col = (255, 176, 32, 255) if k == "=" else ((28, 52, 60, 255) if op else (18, 26, 30, 255))
                if pressed == k:
                    col = (120, 230, 255, 255)
                d.rounded_rectangle([x0, y0, x0 + kw, y0 + kh], radius=int(kh / 2), fill=col)
                tc = (10, 10, 10, 255) if k == "=" or pressed == k else (225, 240, 245, 255)
                d.text((x0 + kw / 2, y0 + kh / 2), k, font=font("inter", 56), fill=tc, anchor="mm")
    if login > 0:
        lg = Image.new("RGBA", (w, h), (2, 6, 8, 255))
        ld = ImageDraw.Draw(lg)
        ld.text((w / 2, 230), "ANØM", font=font("anton", 120), fill=(63, 224, 255, 255), anchor="mm")
        ld.text((w / 2, 330), "SECURE  MESSENGER", font=font("monob", 30), fill=(140, 200, 210, 255), anchor="mm")
        ld.text((w / 2, 470), "ENTER PIN", font=font("monob", 40), fill=(230, 240, 240, 255), anchor="mm")
        for i in range(6):
            x = w / 2 + (i - 2.5) * 62
            ld.ellipse([x - 14, 540 - 14, x + 14, 540 + 14], outline=(63, 224, 255, 255), width=3,
                       fill=(63, 224, 255, 255) if i < pin else None)
        digits = list("0123456789")
        np.random.default_rng(seed).shuffle(digits)
        kw, kh = (w - 120) / 3, 150
        for i, dg in enumerate(digits[:9] + [None, digits[9], None]):
            if dg is None:
                continue
            x = 60 + (i % 3) * kw + kw / 2
            y = 690 + (i // 3) * (kh + 10) + kh / 2
            ld.ellipse([x - 62, y - 62, x + 62, y + 62], outline=(40, 90, 100, 255), width=3)
            ld.text((x, y), dg, font=font("inter", 64), fill=(225, 245, 250, 255), anchor="mm")
        ld.text((w / 2, h - 70), "KEYPAD LAYOUT RANDOMISED", font=font("mono", 24), fill=(90, 140, 150, 255),
                anchor="mm")
        im = Image.blend(im, lg, min(1.0, login))
    if glitch > 0:
        arr = np.asarray(im).copy()
        rng = np.random.default_rng(int(glitch * 1000))
        for _ in range(int(14 * glitch)):
            y = rng.integers(0, h - 30)
            hh = rng.integers(6, 50)
            arr[y:y + hh] = np.roll(arr[y:y + hh], int(rng.normal(0, 80 * glitch)), axis=1)
        arr[..., 0] = np.roll(arr[..., 0], int(10 * glitch), axis=1)
        im = Image.fromarray(arr)
    return im


def splash_screen(w, h, t, label="ANØM"):
    im = Image.new("RGBA", (w, h), (2, 7, 9, 255))
    d = ImageDraw.Draw(im)
    g = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(g).text((w / 2, h * 0.44), label, font=font("anton", int(w * 0.26)), fill=(63, 224, 255, 200),
                           anchor="mm")
    g = g.filter(ImageFilter.GaussianBlur(18))
    im.alpha_composite(g)
    d.text((w / 2, h * 0.44), label, font=font("anton", int(w * 0.26)), fill=(210, 250, 255, 255), anchor="mm")
    d.text((w / 2, h * 0.53), "ENCRYPTED  ·  INVITE ONLY", font=font("monob", int(w * 0.045)),
           fill=(120, 190, 200, 255), anchor="mm")
    k = (t * 0.6) % 1
    d.rectangle([w * 0.2, h * 0.6, w * 0.2 + w * 0.6 * k, h * 0.6 + 8], fill=(63, 224, 255, 255))
    d.rectangle([w * 0.2, h * 0.6, w * 0.8, h * 0.6 + 8], outline=(40, 90, 100, 255), width=2)
    return im


def chat_screen(w, h, t, bcc=0.0, ticks=2):
    im = Image.new("RGBA", (w, h), (3, 9, 12, 255))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, w, 120], fill=(8, 24, 30, 255))
    d.text((40, 60), "ANØM", font=font("anton", 54), fill=(63, 224, 255, 255), anchor="lm")
    d.text((w - 40, 60), "● online", font=font("mono", 28), fill=(86, 255, 156, 255), anchor="rm")
    y = 200
    for i, (txt, me) in enumerate([("██████ ███ tuesday", False), ("█████ kg. same port.", True),
                                   ("understood ██████", False), ("nobody can read this.", True)]):
        f = font("sans", 34)
        tw = d.textlength(txt, font=f)
        x0 = w - 40 - tw - 40 if me else 40
        d.rounded_rectangle([x0, y, x0 + tw + 40, y + 70], radius=24,
                            fill=(20, 70, 82, 255) if me else (22, 30, 34, 255))
        d.text((x0 + 20, y + 35), txt, font=f, fill=(225, 245, 250, 255), anchor="lm")
        if me:
            d.text((x0 + tw + 30, y + 88), "✓✓" if ticks else "✓", font=font("sans", 24),
                   fill=(63, 224, 255, 255), anchor="rm")
        y += 130
    if bcc > 0:
        a = int(255 * min(1, bcc))
        d.rounded_rectangle([40, y + 30, w - 40, y + 150], radius=18, fill=(80, 10, 16, a), outline=(255, 51, 68, a),
                            width=3)
        d.text((w / 2, y + 90), "BCC  →  FBI", font=font("anton", 64), fill=(255, 220, 220, a), anchor="mm")
    return im


# ----------------------------------------------------------------------------- overlays per scene
def brand_bug(ctx):
    ov = OV()
    ov.text((60, 140), "STORYTOLD", "bebas", 40, "#ffffff", 0.55, spacing=6)
    ov.text((60, 186), "CASE FILE 01 · OPERATION TROJAN SHIELD", "mono", 22, "#bfefff", 0.45)
    return ov.out()


def paste_screen(ov, sc, t, scr, sprite, layer=0):
    x, y, s = M.project(sc, t, scr["cx"], scr["cy"], layer)
    ov.paste(sprite, (x, y), 1.0, s * scr["w"] / sprite.width, -scr["angle"])


def o_s1(ctx):
    ov = OV()
    scr = META["k01_screen"]
    sp = splash_screen(int(scr["w"]), int(scr["h"]), ctx.tl)
    paste_screen(ov, ctx.scene, ctx.t, scr, sp)
    ov.typewriter((70, 300), "SAN DIEGO, CALIFORNIA · 2018", ctx.tl, 0.35, 30, "elite", 44, PAPER)
    ov.label_tag((70, 380), "FBI · OPERATION TROJAN SHIELD", ctx.tl, 1.2, CYAN, size=32)
    stamp(ov, (780, 1470), "SEALED", ctx.tl, wt("s1_hook", "organized") - ctx.scene.start, RED, 110, -10,
          sub="UNTIL 7 JUNE 2021")
    return ov.out()


def o_s2(ctx):
    ov = OV()
    t_anom = wt("s2_source", "anom") - ctx.scene.start
    dossier_card(ov, (70, 250, 1010, 760), ctx.tl, 0.3, "FBI SAN DIEGO  //  CASE FILE",
                 ["SUBJECT: PHANTOM SECURE", "STATUS : DISMANTLED, MARCH 2018", "SOURCE : CONFIDENTIAL HUMAN SOURCE",
                  "IDENTITY: XXXXXXXXXXXXXXXX", "OFFER  : NEXT-GEN DEVICE"], redact={3}, a=0.97)
    if ctx.tl >= t_anom:
        k = ctx.tl - t_anom
        ov.glow_text((540, 880), "ANØM", "anton", int(250 + 40 * max(0, 0.2 - k) * 5), CYAN, min(1, k * 6),
                     radius=26, glow_a=0.9)
    return ov.out()


def o_s3(ctx):
    ov = OV()
    sc = ctx.scene
    scr = META["k03_screen"]
    t = ctx.t
    t_type = wt("s3_calc", "type")
    t_sum = wt("s3_calc", "sum")
    t_eq = wt("s3_calc", "equals")
    t_login = wt("s3_calc", "secret")
    presses = [(t_type + 0.05, "7"), (t_type + 0.32, "×"), (t_sum, "6")]
    expr = "".join(k for (tp, k) in presses if t >= tp)
    pressed = next((k for (tp, k) in presses if 0 <= t - tp < 0.15), None)
    result = ""
    if t >= t_eq:
        pressed = "=" if t - t_eq < 0.2 else pressed
        expr, result = "42", "7×6"
    login = M.clamp01((t - t_login) / 0.25)
    glitch = max(0.0, 1 - abs(t - t_login) / 0.18) if abs(t - t_login) < 0.18 else 0
    pin = int(min(6, max(0, (t - t_login - 0.4) * 7))) if t > t_login else 0
    sp = calc_screen(int(scr["w"]), int(scr["h"]), expr, result, pressed, glitch, login, pin, seed=int(t * 2))
    paste_screen(ov, sc, t, scr, sp, layer=1)
    ov.label_tag((60, 120 + 130), "GOOGLE PIXEL · CUSTOM OS", ctx.tl, 0.3, CYAN, size=30)
    ov.label_tag((60, 120 + 210), "NO STOCK APPS · NO GPS", ctx.tl, 0.9, AMBER, size=30)
    if t > t_login:
        ov.label_tag((60, 120 + 290), "HIDDEN APP: ANØM", ctx.tl, t_login - sc.start + 0.1, RED, size=30)
    return ov.out()


NODES = [(594, 1290), (300, 1020), (880, 980), (180, 1520), (1000, 1480), (420, 760), (760, 700), (120, 820),
         (980, 760), (560, 520), (240, 560), (900, 1200), (330, 1260), (700, 1000)]


def o_s4(ctx):
    ov = OV()
    sc = ctx.scene
    ov.typewriter((70, 470), "OCTOBER 2018 · TEST PHASE", ctx.tl, 0.2, 30, "elite", 46, PAPER)
    ov.label_tag((70, 550), "3 FORMER PHANTOM SECURE DISTRIBUTORS", ctx.tl, 1.0, AMBER, size=28)
    t_boss = wt("s4_spread", "crime") - sc.start
    if ctx.tl > t_boss:
        k = ctx.tl - t_boss
        n = min(len(NODES), 1 + int(k * 7))
        for i in range(1, n):
            par = NODES[(i - 1) // 2]
            ov.line([par, NODES[i]], AMBER, 3, 0.65)
        for i in range(n):
            ping(ov, NODES[i][0], NODES[i][1], ctx.tl, t_boss + i / 7, ORANGE, 46, 1.2, 0.95, 9)
        ov.label_tag((70, 1420), "AFFIDAVIT: 100% OF TEST USERS → CRIME", ctx.tl, t_boss + 0.6, RED, size=28)
    return ov.out()


PINGS = None


def _pings():
    global PINGS
    if PINGS is None:
        import keyframes as K
        rng = np.random.default_rng(4)
        hubs = [(134, -27, 40), (147, -36, 25), (5, 50, 40), (12, 45, 18), (-3, 40, 16), (28, 40, 14), (55, 25, 14),
                (-58, -23, 16), (-74, 4, 10), (-99, 20, 10), (101, 13, 10), (175, -40, 8), (18, -30, 6), (37, 0, 5),
                (-80, 40, 6), (-123, 49, 6), (77, 22, 6), (120, 30, 4), (36, 33, 8)]
        pts = []
        for lon, lat, n in hubs:
            for _ in range(n):
                pts.append(K.lonlat_to_xy(lon + rng.normal(0, 4), lat + rng.normal(0, 3)))
        rng.shuffle(pts)
        PINGS = pts
    return PINGS


def o_s5(ctx):
    ov = OV()
    sc = ctx.scene
    pts = _pings()
    t1, t2, t3 = (wt("s5_scale", "twelve"), wt("s5_scale", "three"), wt("s5_scale", "over"))
    n = int(len(pts) * M.clamp01((ctx.t - sc.start) / (t3 - sc.start + 1.2)))
    for i in range(n):
        x, y, s = M.project(sc, ctx.t, pts[i][0], pts[i][1])
        ping(ov, x, y, ctx.t, sc.start + i * (t3 - sc.start + 1.2) / len(pts), ORANGE if i % 3 else AMBER, 34, 1.4,
             0.9, 5)
    for (tt, v, label, x) in ((t1, 12000, "DEVICES", 190), (t2, 300, "SYNDICATES", 540),
                              (t3, 100, "COUNTRIES", 890)):
        if ctx.t >= tt:
            ov.counter((x, 1420), 0, v, ctx.t, tt, 0.6, "{:,.0f}", "anton", 96, "#ffffff", 1.0, "mm", "+", glow=True)
            ov.text((x, 1490), label, "monob", 28, AMBER, M.clamp01((ctx.t - tt) / 0.3), "mm", spacing=3)
    ov.text((540, 470), "ANØM NETWORK  ·  2018–2021", "monob", 32, CYAN, 0.85, "mm", spacing=3)
    return ov.out()


def o_s6(ctx):
    ov = OV()
    t0 = SEG["s6_twist"]["start"]
    t_copy = wt("s6_twist", "copy")
    t_srv = wt("s6_twist", "server")
    t_fbi = wt("s6_twist", "fbi.")
    t = ctx.t
    # outgoing message bubble (top) and its BCC ghost flying to the vanishing point
    bubble(ov, (110, 330), "██████ kg. same port. 0300.", t, t0, "left", "#13343c", "#d8fbff", 38, 760)
    ov.text((120, 300), "MESSAGE SENT  ✓✓", "monob", 26, CYAN, M.clamp01((t - t0) / 0.3))
    if t > t_copy:
        k = M.ease_in_out((t - t_copy) / 1.6)
        x, y, s = M.project(ctx.scene, t, 594, 1000)
        bx = 110 + (x - 110 - 200) * k
        by = 330 + (y - 330 - 40) * k
        sc_ = 1 - 0.75 * k
        sp = _ghost_bubble()
        ov.paste(sp, (bx + sp.width * sc_ / 2, by + sp.height * sc_ / 2), 0.85 * (1 - 0.3 * k), sc_)
        ov.text((130, 480), "HIDDEN COPY  (BCC)", "monob", 30, RED, M.clamp01((t - t_copy) / 0.3))
    if t > t_srv:
        ov.label_tag((70, 1380), "“iBOT” SERVER  ·  THIRD COUNTRY", ctx.tl, t_srv - ctx.scene.start, CYAN, size=32)
        ov.text((90, 1470), "REPORTED 2025: ŠIAULIAI, LITHUANIA", "mono", 26, "#9fd6df",
                M.clamp01((t - t_srv - 0.6) / 0.4))
    stamp(ov, (560, 800), "FBI", ctx.tl, t_fbi - ctx.scene.start, RED, 150, -6, sub="COPIED EVERY MESSAGE")
    return ov.out()


@lru_cache(1)
def _ghost_bubble():
    im = Image.new("RGBA", (760, 110), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, 759, 109], radius=26, fill=(80, 12, 18, 200), outline=(255, 51, 68, 255), width=3)
    d.text((24, 55), "██████ kg. same port. 0300.", font=font("sans", 38), fill=(255, 220, 220, 255), anchor="lm")
    return im


SCRIPTS = ["ship arrives tue ██", "Контейнер ██ порт", "παράδοση ██ λιμάνι", "cargamento ██ puerto",
           "lading ██ haven", "sevkiyat ██ liman", "貨物 ██ 港口", "Ladung ██ Hafen", "carico ██ porto",
           "rahti ██ satama", "carga ██ porto", "bateau ██ quai"]


def o_s7(ctx):
    ov = OV()
    sc = ctx.scene
    t = ctx.t
    for i, (x0, y0, x1, y1) in enumerate(META["k07_monitors"]):
        a, b, s = M.project(sc, t, x0, y0)
        c, d_, _ = M.project(sc, t, x1, y1)
        rows = 5
        for r in range(rows):
            line = SCRIPTS[(i * 3 + r + int(t * 3)) % len(SCRIPTS)]
            yy = b + 14 + r * (d_ - b - 20) / rows
            fnt = "cjk" if any(ord(ch) > 0x3000 for ch in line) else "sans"
            ov.text((a + 14, yy), line, fnt, int(max(14, 20 * s)), "#9ff4ff", 0.75)
    t27, t45 = wt("s7_intel", "twenty-seven"), wt("s7_intel", "forty-five")
    t_drug, t_murder = wt("s7_intel", "drug"), wt("s7_intel", "murder")
    if t >= t27:
        ov.rect([0, 800, W, 1130], fill="#010608", a=0.72 * M.clamp01((t - t27) / 0.25))
        ov.counter((540, 900), 0, 27_000_000, t, t27, 1.2, "{:,.0f}", "anton", 128, "#ffffff", 1, "mm", "+",
                   glow=True)
        ov.text((540, 980), "MESSAGES REVIEWED", "monob", 30, CYAN, 1, "mm", spacing=4)
    if t >= t45:
        ov.slam((540, 1075), "45 LANGUAGES", t, t45, "anton", 74, AMBER)
    if t >= t_drug:
        ov.slam((330, 1400), "DRUG SHIPMENTS", t, t_drug, "anton", 58, "#ffffff", box="#7a0d14", rot=3)
    if t >= t_murder:
        ov.slam((760, 1500), "MURDER PLOTS", t, t_murder, "anton", 58, "#ffffff", box="#b3121b", rot=-4)
    return ov.out()


def o_s8a(ctx):
    ov = OV()
    t = ctx.t
    ov.typewriter((70, 300), "7–8 JUNE 2021 · H-HOUR", ctx.tl, 0.1, 30, "elite", 46, PAPER)
    t16 = wt("s8_raid", "sixteen")
    if t >= t16:
        ov.slam((540, 820), "16", t, t16, "anton", 260, "#ffffff")
        ov.slam((540, 990), "COUNTRIES", t, t16 + 0.1, "anton", 90, AMBER)
    return ov.out()


def o_s8b(ctx):
    ov = OV()
    t = ctx.t
    t800, t8 = wt("s8_raid", "eight"), wt("s8_raid", "eight", 1)
    ov.slam((540, 330), "800+ ARRESTS", t, t800, "anton", 120, "#ffffff", box="#06161b")
    if t >= t8:
        ov.slam((540, 520), "8 TONS OF COCAINE", t, t8, "anton", 92, "#101010", box=AMBER)
        ov.typewriter((70, 1390), "+ 250 FIREARMS · 55 LUXURY CARS · $48M", ctx.tl, t8 - ctx.scene.start + 0.5,
                      40, "courier", 30, PAPER)
        ov.text((70, 1440), "SOURCE: EUROPOL, 8 JUNE 2021", "mono", 22, "#9fb4bd",
                M.clamp01((t - t8 - 1.0) / 0.4))
    return ov.out()


def o_s9(ctx):
    ov = OV()
    scr = META["k09_screen"]
    t_fbi = wt("s9_punch", "fbi.")
    bcc = M.clamp01((ctx.t - t_fbi) / 0.25)
    sp = chat_screen(int(scr["w"]), int(scr["h"]), ctx.tl, bcc)
    paste_screen(ov, ctx.scene, ctx.t, scr, sp)
    if ctx.t > t_fbi + 0.3:
        k = M.clamp01((ctx.t - t_fbi - 0.3) / 0.4)
        ov.rect([0, 1350, W, 1540], fill="#000000", a=0.6 * k)
        ov.text((540, 1415), "OPERATION TROJAN SHIELD", "anton", 64, "#ffffff", k, "mm")
        ov.text((540, 1490), "STORYTOLD", "bebas", 42, CYAN, k * 0.9, "mm", spacing=10)
    return ov.out()


# ----------------------------------------------------------------------------- project
def L(name, depth=1.0, **kw):
    return Layer(str(KF / f"{name}.png"), depth, **kw)


def build_project() -> Project:
    st = [seg_start(i) for i in range(len(episode.SEGMENTS))]
    t8b = wt("s8_raid", "over") - 0.1
    sc = [
        Scene("s1", 0.0, st[1], [L("k01_phone_table")], Camera((1.18, 1.0), (40, 0), (60, 0), ease="out"), o_s1,
              "flash", "whip"),
        Scene("s2", st[1], st[2], [L("k02_interrogation")], Camera((1.0, 1.12), (0, 0), (0, -60)), o_s2, "whip",
              "glitch"),
        Scene("s3", st[2], st[3], [L("k03_bg", 0.4), L("k03_fg", 1.0)], Camera((1.05, 1.0), (0, 0), (30, -10)),
              o_s3, "glitch", "whip"),
        Scene("s4", st[3], st[4], [L("k04_backroom")], Camera((1.0, 1.1), (-30, 30), (0, -40)), o_s4, "whip",
              "whip"),
        Scene("s5", st[4], st[5], [L("k05_worldmap")], Camera((1.0, 1.06), (0, 0), (0, 0)), o_s5, "whip", "cut"),
        Scene("s6", st[5], st[6], [L("k06_servers")], Camera((1.0, 1.22), (0, 0), (0, 0), ease="in"), o_s6, "flash",
              "whip"),
        Scene("s7", st[6], st[7], [L("k07_analysts")], Camera((1.12, 1.0), (0, 0), (-40, 0)), o_s7, "whip",
              "glitch"),
        Scene("s8a", st[7], t8b, [L("k08a_raid")], Camera((1.0, 1.14), (0, 0), (0, -30), ease="in"), o_s8a,
              "glitch", "whip"),
        Scene("s8b", t8b, st[8], [L("k08b_evidence")], Camera((1.12, 1.0), (0, 0), (40, 0), ease="out"), o_s8b,
              "whip", "cut"),
        Scene("s9", st[8], DUR, [L("k09_evidence_phone")], Camera((1.0, 1.1), (0, 0), (0, 0)), o_s9, "flash",
              "cut"),
    ]
    t_anom = wt("s2_source", "anom")
    shakes = [(0.0, 9, 0.5), (t_anom, 8, 0.4), (wt("s6_twist", "fbi."), 9, 0.45), (st[7], 10, 0.6),
              (wt("s8_raid", "sixteen"), 8, 0.4), (wt("s8_raid", "over"), 8, 0.4), (wt("s8_raid", "eight", 1), 8, 0.4),
              (wt("s9_punch", "fbi."), 10, 0.5)]
    flashes = [(t_anom, (0.25, 0.85, 1.0), 0.25, 0.5), (wt("s6_twist", "fbi."), (1.0, 0.2, 0.25), 0.3, 0.45),
               (wt("s9_punch", "fbi."), (1.0, 0.2, 0.25), 0.35, 0.5)]
    # raid strobe red/blue
    t = st[7]
    while t < t8b:
        flashes.append((t, (1.0, 0.1, 0.2), 0.12, 0.18))
        flashes.append((t + 0.25, (0.15, 0.35, 1.0), 0.12, 0.18))
        t += 0.5
    glitches = [(t_anom - 0.05, 0.25, 0.8), (wt("s3_calc", "secret"), 0.2, 0.6), (wt("s1_hook", "organized"), 0.2, 0.5)]
    return Project(sc, DUR, shakes, flashes, glitches, brand_bug, grain=0.05, seed=11)


# ----------------------------------------------------------------------------- audio
def build_audio():
    st = [seg_start(i) for i in range(len(episode.SEGMENTS))]
    t_but = SEG["s6_twist"]["start"]
    t_punch = SEG["s9_punch"]["start"]
    cues = {
        "intensity": [(0, 0.55), (6, 0.6), (15, 0.7), (30, 0.85), (t_but - 0.5, 0.9), (t_but, 0.5), (t_but + 3, 0.8),
                      (st[7], 1.0), (t_punch - 0.3, 0.9), (t_punch, 0.45), (DUR, 0.4)],
        "drop": [(t_but - 0.55, 0.5), (t_punch - 0.45, 0.42)],
        "hits": [0.02, wt("s2_source", "anom"), t_but, st[7], wt("s9_punch", "fbi.")],
        "risers": [(t_but - 0.55, 3.0), (st[7], 2.5)],
    }
    music = A.synth_score(DUR + 0.5, 96, 38, [0, -4, 5, -2], cues, "cyber", seed=3)
    A.write_wav(AUD / "music_score.wav", music)
    ping_mp3 = Path("/tmp/claude-0/s/689310344031/scratchpad/el/ping.mp3")
    ping = A.read_audio(ping_mp3) if ping_mp3.exists() else A.proc_sfx("beep", 0.3)
    ev = [(0.0, A.proc_sfx("sub_hit", 1.5), 0), (0.9, ping, -4)]
    # transitions whooshes
    for t in st[1:] + [wt("s8_raid", "over") - 0.1]:
        ev.append((t - 0.18, A.proc_sfx("whoosh", 0.4, seed=int(t)), -8))
    # typewriter clicks for title cards
    for base in (0.35, st[3] + 0.2, st[7] + 0.1):
        for i in range(22):
            ev.append((base + i / 30 + (i % 3) * 0.004, A.proc_sfx("click", 0.05, seed=i), -16))
    # calculator taps, equals, glitch to login
    t_type = wt("s3_calc", "type")
    for tt in (t_type + 0.05, t_type + 0.32, wt("s3_calc", "sum"), wt("s3_calc", "equals")):
        ev.append((tt, A.proc_sfx("tick", 0.08, seed=int(tt * 10)), -6))
    ev.append((wt("s3_calc", "secret"), A.proc_sfx("static", 0.35, 2), -10))
    ev.append((wt("s3_calc", "secret") + 0.25, ping, -6))
    ev.append((wt("s2_source", "anom"), A.proc_sfx("static", 0.3, 5), -10))
    # node pings
    t_boss = wt("s4_spread", "crime")
    for i in range(len(NODES)):
        ev.append((t_boss + i / 7, A.proc_sfx("beep", 0.06), -22))
    for tt in (wt("s5_scale", "twelve"), wt("s5_scale", "three"), wt("s5_scale", "over")):
        ev.append((tt, A.proc_sfx("sub_hit", 0.8, seed=int(tt)), -9))
    ev.append((wt("s6_twist", "copy"), ping, -6))
    ev.append((wt("s6_twist", "fbi."), A.proc_sfx("boom", 2.0, 9), -4))
    ev.append((wt("s7_intel", "twenty-seven"), A.proc_sfx("static", 0.5, 7), -14))
    for tt in (wt("s7_intel", "drug"), wt("s7_intel", "murder")):
        ev.append((tt, A.proc_sfx("sub_hit", 0.8, seed=int(tt)), -8))
    ev.append((st[7], A.proc_sfx("boom", 2.2, 11), -2))
    ev.append((st[7] + 0.3, A.proc_sfx("static", 1.0, 12), -14))  # radio
    for tt in (wt("s8_raid", "sixteen"), wt("s8_raid", "over"), wt("s8_raid", "eight", 1)):
        ev.append((tt, A.proc_sfx("sub_hit", 1.0, seed=int(tt)), -6))
    ev.append((wt("s8_raid", "over") - 0.05, A.proc_sfx("shutter", 0.2, 3), -8))
    ev.append((wt("s9_punch", "fbi."), A.proc_sfx("boom", 2.5, 13), -2))
    A.mix(DUR, AUD / "vo_processed.wav", music, ev, AUD / "final_mix.wav", music_gain_db=-13.5, sfx_gain_db=-4)
    CAP.build_ass(WORDS, EP / "final" / "captions.ass", accent=AMBER, emphasis=episode.EMPHASIS, emph_color=CYAN,
                  end_time=DUR)
    print("audio + captions done", DUR)


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "render"
    FINAL.mkdir(exist_ok=True, parents=True)
    if cmd == "audio":
        build_audio()
    elif cmd == "stills":
        import shutil
        out = Path("/tmp/claude-0/s/689310344031/scratchpad/v1_stills")
        out.mkdir(exist_ok=True)
        ts = [float(x) for x in sys.argv[2:]] or [1.5, 5.0, 10.0, 13.5, 19.5, 21.5, 23.0, 28.0, 32.5, 36.5, 39.0,
                                                  41.5, 45.5, 47.5, 50, 53, 55.5, 58, 60.5]
        for t in ts:
            M.still(build_project, t, str(out / f"t{t:05.1f}.png"))
        print("stills ->", out)
    elif cmd == "render":
        work = HERE / ".work"
        silent = M.render_video(build_project, str(work / "silent.mp4"), str(work), workers=4, crf=14)
        out = FINAL / "01_anom_trojan_shield_9x16.mp4"
        M.mux_final(silent, str(AUD / "final_mix.wav"), str(FINAL / "captions.ass"), str(EP.parents[0] / "pipeline/fonts"),
                    str(out))
        print("rendered", out)
