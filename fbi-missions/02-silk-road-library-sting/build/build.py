"""Video 2 — Silk Road library sting: full Python + FFmpeg render.

    python3 build.py audio | stills [t ...] | render
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
EP = HERE.parent
sys.path.insert(0, str(EP.parents[0] / "pipeline"))
sys.path.insert(0, str(HERE))

import audio as A  # noqa: E402
import captions as CAP  # noqa: E402
import motion as M  # noqa: E402
from motion import Layer, Camera, Scene, Project, W, H  # noqa: E402
from overlays import OV, stamp, dossier_card, ping, bubble, paste_quad, reticle  # noqa: E402
from painter import font  # noqa: E402
import episode  # noqa: E402

KF = EP / "keyframes"
AUD = EP / "audio"
FINAL = EP / "final"
TUNG, GLOW, RED, PAPER, GREEN = "#ffb56b", "#cfeaff", "#ff2a2a", "#e8e2d0", "#7dffb0"
META = json.loads((KF / "meta.json").read_text())

_d = json.loads((AUD / "words.json").read_text())
WORDS, SEG, TOTAL = _d["words"], {s["id"]: s for s in _d["segments"]}, _d["total"]
DUR = round(TOTAL + 0.6, 2)


def _norm(x):
    return x.lower().strip(".,?!:…'\"")


def wt(seg_id, token, occ=0, end=False):
    s = SEG[seg_id]
    n = 0
    for w in WORDS:
        if s["start"] - 0.05 <= w["s"] <= s["end"] + 0.05 and _norm(w["w"]) == _norm(token):
            if n == occ:
                return w["e"] if end else w["s"]
            n += 1
    raise KeyError(f"{token} not in {seg_id}")


def seg_start(i):
    return 0.0 if i == 0 else SEG[episode.SEGMENTS[i]["id"]]["start"] - 0.12


def quad(sc, t, q, layer=0):
    return [M.project(sc, t, x, y, layer)[:2] for x, y in q]


# ----------------------------------------------------------------------------- screen sprites (generic UI, no real logos)
SW, SH = 960, 600


def scr_terminal(t):
    im = Image.new("RGBA", (SW, SH), (6, 10, 12, 255))
    d = ImageDraw.Draw(im)
    lines = ["$ tor --quiet", "[notice] Bootstrapped 100%: Done", "$ ssh frosty@ ██████.onion", "connected.", "$ _"]
    n = int(t * 3) + 1
    for i, l in enumerate(lines[:n]):
        d.text((30, 30 + i * 52), l, font=font("mono", 34), fill=(150, 230, 170, 255))
    return im


def scr_market(t):
    im = Image.new("RGBA", (SW, SH), (238, 232, 218, 255))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, SW, 90], fill=(60, 82, 50, 255))
    d.text((30, 45), "SILK ROAD", font=font("oswald", 50), fill=(240, 236, 220, 255), anchor="lm")
    d.text((SW - 30, 45), "anonymous market", font=font("serif", 28), fill=(210, 220, 200, 255), anchor="rm")
    for i in range(7):
        y = 115 + i * 66
        d.rectangle([30, y, 120, y + 54], fill=(200, 190, 170, 255))
        d.text((140, y + 8), "████████ ███████", font=font("sans", 28), fill=(40, 40, 40, 255))
        d.text((SW - 30, y + 27), f"฿ {0.08 + ((i * 37 + int(t * 2)) % 90) / 100:.2f}", font=font("monob", 28),
               fill=(60, 82, 50, 255), anchor="rm")
        d.line([(30, y + 60), (SW - 30, y + 60)], fill=(200, 190, 170, 255), width=2)
    return im


def scr_chat(t, logged):
    im = Image.new("RGBA", (SW, SH), (10, 14, 18, 255))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, SW, 80], fill=(24, 32, 40, 255))
    d.text((30, 40), "SUPPORT CHAT", font=font("monob", 32), fill=(207, 234, 255, 255), anchor="lm")
    col = (125, 255, 176, 255) if logged else (140, 150, 160, 255)
    d.text((SW - 30, 40), "● DPR ONLINE" if logged else "○ DPR ...", font=font("monob", 28), fill=col, anchor="rm")
    msgs = [("███ ██████ ████ ██?", False), ("██ ████ ███", True), ("████████ ██ ███ ███", False)]
    n = min(len(msgs), int(t * 1.5) + 1)
    for i, (m, me) in enumerate(msgs[:n]):
        f = font("sans", 32)
        tw = d.textlength(m, font=f)
        x0 = SW - 40 - tw - 40 if me else 40
        y = 120 + i * 110
        d.rounded_rectangle([x0, y, x0 + tw + 40, y + 70], 20, fill=(40, 90, 120, 255) if me else (36, 44, 52, 255))
        d.text((x0 + 20, y + 35), m, font=f, fill=(230, 240, 250, 255), anchor="lm")
    if logged:
        d.rounded_rectangle([40, SH - 110, SW - 40, SH - 30], 16, outline=(125, 255, 176, 255), width=3)
        d.text((SW / 2, SH - 70), "TARGET LOGGED IN  ✓", font=font("monob", 38), fill=(125, 255, 176, 255),
               anchor="mm")
    return im


def scr_mastermind(t):
    im = Image.new("RGBA", (SW, SH), (240, 236, 226, 255))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, SW, 90], fill=(60, 82, 50, 255))
    d.text((30, 45), "SILK ROAD  ·  mastermind", font=font("oswald", 44), fill=(240, 236, 220, 255), anchor="lm")
    d.text((30, 130), "logged in as:", font=font("sans", 30), fill=(90, 90, 90, 255))
    d.text((240, 128), "Dread Pirate Roberts", font=font("sansb", 32), fill=(150, 20, 20, 255))
    rows = ["vendors", "orders pending", "support tickets", "commission (฿)", "server status"]
    for i, r in enumerate(rows):
        y = 200 + i * 72
        d.rectangle([30, y, SW - 30, y + 60], fill=(226, 220, 205, 255))
        d.text((50, y + 30), r, font=font("sans", 30), fill=(40, 40, 40, 255), anchor="lm")
        d.text((SW - 50, y + 30), "███████", font=font("sans", 30), fill=(40, 40, 40, 255), anchor="rm")
    return im


# ----------------------------------------------------------------------------- overlays
def brand_bug(ctx):
    ov = OV()
    ov.text((60, 140), "STORYTOLD", "bebas", 40, "#ffffff", 0.55, spacing=6)
    ov.text((60, 186), "CASE FILE 02 · UNITED STATES v. ULBRICHT", "mono", 22, "#ffe2b8", 0.45)
    return ov.out()


def o_s1(ctx):
    ov = OV()
    sc = ctx.scene
    paste_quad(ov, scr_terminal(ctx.tl), quad(sc, ctx.t, META["k01_screen"]))
    ov.typewriter((70, 300), "FBI  ·  SAN FRANCISCO  ·  2013", ctx.tl, 0.3, 30, "elite", 44, PAPER)
    x, y, s = M.project(sc, ctx.t, 650, 1300)
    reticle(ov, x, y, 330 * s, ctx.tl, 1.2, RED, "TARGET: LAPTOP")
    t_open = wt("s1_hook", "open") - sc.start
    if ctx.tl > t_open:
        ov.label_tag((70, 1420), "STATUS: LID OPEN  ·  UNLOCKED", ctx.tl, t_open, RED, size=30)
    return ov.out()


def o_s2(ctx):
    ov = OV()
    sc, t = ctx.scene, ctx.t
    paste_quad(ov, scr_market(ctx.tl), quad(sc, t, META["k02_screen"]))
    tb = wt("s2_empire", "billion")
    if t > tb - 0.5:
        ov.rect([0, 260, W, 560], fill="#050302", a=0.7 * M.clamp01((t - tb + 0.5) / 0.3))
        ov.counter((540, 370), 0, 1_200_000_000, t, tb - 0.5, 1.0, "≈${:,.0f}", "anton", 104, "#ffffff", 1, "mm",
                   glow=True)
        ov.text((540, 455), "IN SALES  ·  ≈ 9.5 MILLION BITCOIN", "monob", 28, TUNG, M.clamp01((t - tb) / 0.4), "mm")
        ov.text((540, 505), "SOURCE: FBI CRIMINAL COMPLAINT, SEPT 2013", "mono", 22, "#c8b8a0",
                M.clamp01((t - tb - 0.6) / 0.4), "mm")
    td = wt("s2_empire", "dread")
    ov.slam((540, 1430), "“DREAD PIRATE ROBERTS”", t, td, "anton", 72, "#ffffff", box="#8a0d0d")
    return ov.out()


def o_s3(ctx):
    ov = OV()
    t = ctx.t
    dossier_card(ov, (70, 250, 1010, 640), ctx.tl, 0.1, "SUBJECT FILE",
                 ["NAME : ROSS WILLIAM ULBRICHT", "AGE  : 29", "ALIAS: DREAD PIRATE ROBERTS"], a=0.97)
    te, tl_ = wt("s3_ross", "encrypted"), wt("s3_ross", "lid")
    if t > te:
        ov.label_tag((70, 1400), "LAPTOP: ENCRYPTED", ctx.tl, te - ctx.scene.start, TUNG, size=32)
    if t > tl_:
        stamp(ov, (560, 900), "LID CLOSED", ctx.tl, tl_ - ctx.scene.start, RED, 100, -7, sub="= EVIDENCE LOCKED")
    return ov.out()


def o_s4(ctx):
    ov = OV()
    sc, t = ctx.scene, ctx.t
    ov.rect([40, 260, 1040, 440], fill="#050302", a=0.55 * M.clamp01(ctx.tl / 0.3))
    ov.typewriter((70, 290), "OCT 1, 2013 · SHORTLY AFTER 3 P.M.", ctx.tl, 0.2, 32, "elite", 38, PAPER)
    tg = wt("s4_library", "glen")
    ov.typewriter((70, 350), "GLEN PARK BRANCH LIBRARY", ctx.t, tg, 34, "elite", 34, PAPER, cursor=False)
    ov.typewriter((70, 400), "SAN FRANCISCO, CALIFORNIA", ctx.t, tg + 0.7, 34, "elite", 30, TUNG, cursor=False)
    x, y, s = M.project(sc, t, *META["k04_ross"])
    ts = wt("s4_library", "science")
    reticle(ov, x, y - 40 * s, 120 * s, t, ts, RED, "TARGET")
    return ov.out()


def o_s5(ctx):
    ov = OV()
    sc, t = ctx.scene, ctx.t
    tl_ = wt("s5_chat", "logged")
    paste_quad(ov, scr_chat(ctx.tl, t > tl_), quad(sc, t, META["k05_screen"]))
    ov.label_tag((70, 300), "UNDERCOVER FEDERAL AGENT", ctx.tl, 0.4, TUNG, size=30)
    ov.label_tag((70, 380), "COVER: SILK ROAD STAFF ACCOUNT", ctx.tl, 1.2, GLOW, size=30)
    return ov.out()


def o_s6(ctx):
    ov = OV()
    sc, t = ctx.scene, ctx.t
    ts = wt("s6_fight", "exploded")
    if t > ts:
        k = M.clamp01((t - ts) / 0.15)
        ov.slam((560, 330), "“I'M SO SICK OF YOU!”", t, ts, "anton", 66, "#ffffff", box="#5a0808", rot=-3)
        ov.text((560, 420), "— witness account, Rolling Stone", "mono", 22, "#ffd0c0", k * 0.8, "mm")
    tb = wt("s6_fight", "both")
    for (px, py, lab) in ((330, 700, "FBI"), (860, 740, "FBI")):
        x, y, s = M.project(sc, t, px, py)
        reticle(ov, x, y, 150 * s, t, tb + (0.15 if px > 500 else 0), RED, lab)
    return ov.out()


def o_s7(ctx):
    ov = OV()
    t = ctx.t
    tg = wt("s7_grab", "grabbed")
    ov.slam((540, 360), "GRABBED", t, tg, "anton", 170, "#ffffff")
    tl_ = wt("s7_grab", "lock")
    if t > tl_:
        ov.label_tag((70, 1400), "LID STILL OPEN · UNLOCKED", ctx.tl, tl_ - ctx.scene.start, GREEN, size=32)
    return ov.out()


def o_s8(ctx):
    ov = OV()
    sc, t = ctx.scene, ctx.t
    paste_quad(ov, scr_mastermind(ctx.tl), quad(sc, t, META["k08_screen"]))
    ov.label_tag((70, 280), "SAMSUNG 700Z  ·  USER: “frosty”", ctx.tl, 0.4, TUNG, size=30)
    tp = wt("s8_screen", "photographed")
    if t > tp:
        ov.label_tag((70, 360), "PHOTOGRAPHED ON AN FBI BLACKBERRY", ctx.tl, tp - sc.start + 0.2, GLOW, size=30)
    return ov.out()


def o_s9(ctx):
    ov = OV()
    t = ctx.t
    tl_, tp, tq = wt("s9_punch", "life"), wt("s9_punch", "pardon"), wt("s9_punch", "quarrel")
    stamp(ov, (540, 420), "LIFE WITHOUT PAROLE", t, tl_, RED, 84, -6, sub="SENTENCED 29 MAY 2015")
    stamp(ov, (560, 760), "PARDONED", t, tp, "#e8e2d0", 96, 5, sub="21 JANUARY 2025")
    if t > tq + 0.2:
        k = M.clamp01((t - tq - 0.2) / 0.4)
        ov.rect([0, 1350, W, 1540], fill="#000000", a=0.6 * k)
        ov.text((540, 1415), "UNITED STATES v. ULBRICHT", "anton", 62, "#ffffff", k, "mm")
        ov.text((540, 1490), "STORYTOLD", "bebas", 42, TUNG, k * 0.9, "mm", spacing=10)
    return ov.out()


def L(name, depth=1.0, **kw):
    return Layer(str(KF / f"{name}.png"), depth, **kw)


def build_project() -> Project:
    st = [seg_start(i) for i in range(len(episode.SEGMENTS))]
    sc = [
        Scene("s1", 0.0, st[1], [L("k01_laptop_table")], Camera((1.2, 1.02), (0, 0), (80, 0), ease="out"), o_s1,
              "flash", "whip"),
        Scene("s2", st[1], st[2], [L("k02_over_shoulder")], Camera((1.0, 1.1), (0, 40), (0, -20)), o_s2, "whip",
              "whip"),
        Scene("s3", st[2], st[3], [L("k03_evidence_board")], Camera((1.12, 1.0), (0, 0), (0, 30)), o_s3, "whip",
              "whip"),
        Scene("s4", st[3], st[4], [L("k04_library_wide")], Camera((1.0, 1.15), (0, 60), (0, 40)), o_s4, "fade",
              "whip"),
        Scene("s5", st[4], st[5], [L("k05_typing")], Camera((1.0, 1.08), (0, 0), (0, -20)), o_s5, "whip", "cut"),
        Scene("s6", st[5], st[6], [L("k06_fight")], Camera((1.0, 1.12), (0, 0), (0, -30), ease="in"), o_s6, "flash",
              "glitch"),
        Scene("s7", st[6], st[7], [L("k07_grab")], Camera((1.15, 1.0), (60, -40), (0, 0), ease="out"), o_s7, "glitch",
              "whip"),
        Scene("s8", st[7], st[8], [L("k08_screen_bb")], Camera((1.0, 1.1), (0, 0), (0, -20)), o_s8, "whip", "cut"),
        Scene("s9", st[8], DUR, [L("k09_empty_table")], Camera((1.0, 1.08), (0, 0), (0, 0)), o_s9, "fade", "cut"),
    ]
    ts, tg, tp = wt("s6_fight", "exploded"), wt("s7_grab", "grabbed"), wt("s8_screen", "photographed")
    shakes = [(0.0, 8, 0.5), (ts, 9, 1.2), (st[6], 10, 0.6), (tg, 12, 0.5), (wt("s9_punch", "life"), 6, 0.3),
              (wt("s9_punch", "pardon"), 6, 0.3)]
    flashes = [(tg, (1.0, 0.15, 0.1), 0.3, 0.45), (wt("s6_fight", "both"), (1.0, 0.1, 0.1), 0.3, 0.35)]
    for i in range(3):  # BlackBerry camera flashes
        flashes.append((tp + i * 0.32, (1.0, 1.0, 1.0), 0.12, 0.6))
    t = ts
    while t < st[6]:  # red pulse during the fight
        flashes.append((t, (1.0, 0.1, 0.05), 0.25, 0.12))
        t += 0.55
    glitches = [(st[6], 0.2, 0.7), (tg, 0.15, 0.5)]
    return Project(sc, DUR, shakes, flashes, glitches, brand_bug, grain=0.05, seed=22)


def build_audio():
    st = [seg_start(i) for i in range(len(episode.SEGMENTS))]
    t_fight = SEG["s6_fight"]["start"]
    t_punch = SEG["s9_punch"]["start"]
    tg = wt("s7_grab", "grabbed")
    cues = {
        "intensity": [(0, 0.5), (6, 0.55), (19, 0.6), (26, 0.75), (t_fight - 0.4, 0.85), (t_fight, 1.0),
                      (st[7], 0.8), (t_punch, 0.4), (DUR, 0.35)],
        "drop": [(t_fight - 0.5, 0.45), (t_punch - 0.45, 0.42)],
        "hits": [0.02, wt("s2_empire", "dread"), t_fight, tg, wt("s9_punch", "life")],
        "risers": [(t_fight - 0.5, 3.5), (tg, 1.8)],
    }
    music = A.synth_score(DUR + 0.5, 84, 40, [0, -4, -2, -5], cues, "clock", seed=5)
    A.write_wav(AUD / "music_score.wav", music)
    room = A.proc_sfx("room", DUR, 3) * 0.35
    ev = [(0.0, room, -26), (0.0, A.proc_sfx("sub_hit", 1.5), 0)]
    for t in st[1:]:
        ev.append((t - 0.18, A.proc_sfx("whoosh", 0.4, seed=int(t)), -9))
    for base in (0.3, st[3] + 0.2):
        for i in range(24):
            ev.append((base + i / 32, A.proc_sfx("click", 0.05, seed=i), -16))
    ev.append((st[1] + 0.3, A.proc_sfx("typing", 2.2, 4), -14))
    ev.append((st[4] + 0.2, A.proc_sfx("typing", 3.5, 6), -10))
    ping_mp3 = Path("/tmp/claude-0/s/689310344031/scratchpad/el/ping.mp3")
    ping = A.read_audio(ping_mp3) if ping_mp3.exists() else A.proc_sfx("beep", 0.3)
    ev.append((wt("s5_chat", "logged"), ping, -6))
    ev.append((wt("s3_ross", "lid"), A.proc_sfx("thud", 0.5, 2), -6))
    # the staged fight: muffled reported line + crowd tension
    yell = AUD / "fx_yell.wav"
    if not yell.exists():
        from kokoro_onnx import Kokoro
        k = A._k()
        a, sr = k.create("I'm so sick of you!", voice="af_nicole", speed=1.15, lang="en-us")
        A.write_wav(AUD / "fx_yell_raw.wav", np.stack([a, a], 1), sr)
        import subprocess
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(AUD / "fx_yell_raw.wav"), "-af",
                        "lowpass=f=2600,highpass=f=250,aecho=0.8:0.6:40:0.35,volume=1.6", "-ar", "44100",
                        str(yell)], check=True)
        (AUD / "fx_yell_raw.wav").unlink()
    ts = wt("s6_fight", "exploded")
    ev.append((ts - 0.1, A.read_audio(yell), -12))
    ev.append((ts, A.proc_sfx("static", 0.6, 8), -22))
    ev.append((wt("s6_fight", "both"), A.proc_sfx("boom", 2.0, 9), -4))
    ev.append((SEG["s7_grab"]["start"], A.proc_sfx("scrape", 0.7, 5), -4))
    ev.append((tg, A.proc_sfx("thud", 0.6, 7), -2))
    ev.append((tg, A.proc_sfx("whoosh", 0.35, 8), -4))
    tp = wt("s8_screen", "photographed")
    for i in range(3):
        ev.append((tp + i * 0.32, A.proc_sfx("shutter", 0.2, 10 + i), -6))
    for tt in (wt("s9_punch", "life"), wt("s9_punch", "pardon")):
        ev.append((tt, A.proc_sfx("sub_hit", 1.0, seed=int(tt)), -5))
    ev.append((wt("s9_punch", "quarrel"), A.proc_sfx("boom", 2.5, 13), -3))
    A.mix(DUR, AUD / "vo_processed.wav", music, ev, AUD / "final_mix.wav", music_gain_db=-14, sfx_gain_db=-4)
    CAP.build_ass(WORDS, FINAL / "captions.ass", accent="#FF3B30", base="#FFFFFF", emphasis=episode.EMPHASIS,
                  emph_color="#FFB56B", end_time=DUR)
    print("audio + captions done", DUR)


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "render"
    FINAL.mkdir(exist_ok=True, parents=True)
    if cmd == "audio":
        build_audio()
    elif cmd == "stills":
        out = Path("/tmp/claude-0/s/689310344031/scratchpad/v2_stills")
        out.mkdir(exist_ok=True)
        ts = [float(x) for x in sys.argv[2:]] or [1.0, 4.5, 9.0, 11.5, 15.0, 18.5, 22.0, 25.0, 29.0, 31.8, 34.0,
                                                  37.5, 39.0, 41.5, 43.5, 46.0, 49.5, 52.0, 54.5, 57.8]
        for t in ts:
            M.still(build_project, t, str(out / f"t{t:05.1f}.png"))
        print("stills ->", out)
    elif cmd == "render":
        work = HERE / ".work"
        silent = M.render_video(build_project, str(work / "silent.mp4"), str(work), workers=4, crf=14)
        out = FINAL / "02_silk_road_library_sting_9x16.mp4"
        M.mux_final(silent, str(AUD / "final_mix.wav"), str(FINAL / "captions.ass"),
                    str(EP.parents[0] / "pipeline/fonts"), str(out))
        print("rendered", out)
