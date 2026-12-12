"""Video 3 — Robert Hanssen / Gray Day: full Python + FFmpeg render.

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
from overlays import OV, stamp, dossier_card, paste_quad, reticle, ping  # noqa: E402
from painter import font  # noqa: E402
import episode  # noqa: E402

KF = EP / "keyframes"
AUD = EP / "audio"
FINAL = EP / "final"
TUNG, RED, TAPE, SLATE, ICE, GREEN = "#ffb56b", "#e0222a", "#f4f1e8", "#1c2a38", "#9cc8ff", "#7dffb0"
META = json.loads((KF / "meta.json").read_text())

_d = json.loads((AUD / "words.json").read_text())
WORDS, SEG, TOTAL = _d["words"], {s["id"]: s for s in _d["segments"]}, _d["total"]
DUR = round(TOTAL + 0.5, 2)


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


def proj(sc, t, x, y):
    return M.project(sc, t, x, y, 0)


# ----------------------------------------------------------------------------- sprites
def tape_strip(w=210, h=46, k=1.0, seed=1):
    """White adhesive tape strip; k = how much has been unrolled (0..1)."""
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    ww = max(2, int(w * k))
    rng = np.random.default_rng(seed)
    pts = [(0, 3), (ww, 0), (ww, h), (0, h - 2)]
    d.polygon(pts, fill=(244, 241, 232, 245))
    for _ in range(14):
        x = rng.uniform(0, ww)
        d.line([(x, 1), (x + rng.uniform(-6, 6), h - 1)], fill=(226, 222, 210, 245), width=1)
    if False:  # torn ends
        for x0 in (0, w - 6):
            for y in range(0, h, 6):
                d.polygon([(x0, y), (x0 + 6, y + 3), (x0, y + 6)], fill=(0, 0, 0, 0))
    return im


def scr_query(t, w=510, h=390):
    im = Image.new("RGBA", (w, h), (2, 18, 10, 255))
    d = ImageDraw.Draw(im)
    f = font("mono", 24)
    lines = ["FBI CASE SYSTEM  v3.1", "--------------------------", "> QUERY NAME:", "  HANSSEN, ROBERT P.",
             "> SEARCHING INDICES"]
    n = min(len(lines), int(t * 4) + 1)
    for i, l in enumerate(lines[:n]):
        d.text((18, 16 + i * 34), l, font=f, fill=(125, 255, 176, 255))
    if n == len(lines):
        dots = "." * (int(t * 3) % 4)
        d.text((18, 16 + 5 * 34), "  " + dots, font=f, fill=(125, 255, 176, 255))
    if int(t * 2.5) % 2 == 0:
        d.rectangle([18, h - 50, 34, h - 22], fill=(125, 255, 176, 255))
    for y in range(0, h, 3):
        d.line([(0, y), (w, y)], fill=(0, 0, 0, 60))
    return im


def mug_card(name, role, w=300, h=360):
    im = Image.new("RGBA", (w, h), (217, 208, 184, 250))
    d = ImageDraw.Draw(im)
    d.rectangle([20, 20, w - 20, h - 110], fill=(40, 44, 48, 255))
    cx = w / 2
    d.ellipse([cx - 52, 60, cx + 52, 175], fill=(10, 12, 14, 255))
    d.rounded_rectangle([cx - 100, 170, cx + 100, h - 110], 40, fill=(10, 12, 14, 255))
    d.text((cx, h - 80), name, font=font("monob", 28), fill=(28, 26, 22, 255), anchor="mm")
    d.text((cx, h - 42), role, font=font("mono", 22), fill=(70, 64, 54, 255), anchor="mm")
    return im


def waveform(ov, x0, y, w, t, start, color=ICE, a=1.0):
    if t < start:
        return
    k = M.clamp01((t - start) / 0.3)
    n = 46
    for i in range(n):
        ph = i * 0.6 + t * 9
        amp = (0.35 + 0.65 * abs(np.sin(ph) * np.sin(ph * 0.37 + 1.3))) * 60 * k
        x = x0 + i * w / n
        ov.line([(x, y - amp), (x, y + amp)], color, 6, a * 0.9)


def cctv(ov, tl, label, ts):
    if int(tl * 2) % 2 == 0:
        ov.circle(92, 262, 13, fill="#ff2a2a", a=0.95)
    ov.text((116, 246), "REC", "monob", 30, "#ffffff", 0.95)
    ov.text((W - 70, 246), label, "monob", 26, "#ffffff", 0.85, anchor="ra")
    ov.text((W - 70, 290), ts, "mono", 24, "#dfe8ee", 0.75, anchor="ra")
    for (x, y, dx, dy) in [(60, 220, 1, 1), (W - 60, 220, -1, 1), (60, 1540, 1, -1), (W - 60, 1540, -1, -1)]:
        ov.line([(x, y), (x + 60 * dx, y)], "#ffffff", 4, 0.7)
        ov.line([(x, y), (x, y + 60 * dy)], "#ffffff", 4, 0.7)


# ----------------------------------------------------------------------------- overlays
def brand_bug(ctx):
    ov = OV()
    ov.text((60, 140), "STORYTOLD", "bebas", 40, "#ffffff", 0.55, spacing=6)
    ov.text((60, 186), "CASE FILE 03 · UNITED STATES v. HANSSEN", "mono", 22, "#cfe0ee", 0.45)
    return ov.out()


def o_s1(ctx):
    ov = OV()
    sc, t = ctx.scene, ctx.t
    ov.typewriter((70, 300), "FEBRUARY 2001 · NORTHERN VIRGINIA", ctx.tl, 0.2, 30, "elite", 40, TAPE)
    tt = wt("s1_hook", "tape")
    if t > tt - 0.2:
        k = M.clamp01((t - tt + 0.2) / 0.45)
        x, y, s = proj(sc, t, *META["k01_tape"])
        sp = tape_strip(150, 48, k).resize((int(150 * s), int(48 * s)))
        ov.paste(sp, (x - 75 * s + sp.width / 2, y), 1.0, 1.0, -4)
        ov.label_tag((70, 1400), "SIGNAL: WHITE ADHESIVE TAPE", ctx.tl, tt - sc.start + 0.4, TAPE, size=30)
    tw = wt("s1_hook", "watching")
    if t > tw:
        x, y, s = proj(sc, t, 170, 1250)
        reticle(ov, x, y - 200 * s, 190 * s, t, tw, RED, "FBI SURVEILLANCE")
    return ov.out()


def o_s2(ctx):
    ov = OV()
    t = ctx.t
    dossier_card(ov, (70, 250, 1010, 610), ctx.tl, 0.1, "FBI PERSONNEL FILE",
                 ["NAME : ROBERT PHILIP HANSSEN", "ROLE : SPECIAL AGENT, 25 YRS", "FIELD: COUNTERINTELLIGENCE"], a=0.97)
    tm = wt("s2_who", "moscow")
    stamp(ov, (560, 850), "SPYING FOR MOSCOW", t, tm, RED, 84, -7, sub="1979 – 2001 · ON AND OFF")
    return ov.out()


def o_s3(ctx):
    ov = OV()
    sc, t = ctx.scene, ctx.t
    x0, y0, x1, y1 = META["k03_screen"]
    q = [proj(sc, t, x0, y1)[:2], proj(sc, t, x1, y1)[:2], proj(sc, t, x1, y0)[:2], proj(sc, t, x0, y0)[:2]]
    paste_quad(ov, scr_query(max(0.0, t - wt("s3_ghost", "searched"))), q)
    ov.label_tag((70, 290), "TO HIS HANDLERS: “B” · “RAMON GARCIA”", ctx.tl, 0.3, ICE, size=30)
    tn = wt("s3_ghost", "name")
    if t > tn:
        ov.label_tag((70, 370), "TRUE NAME: NEVER REVEALED", ctx.tl, tn - sc.start, RED, size=30)
    return ov.out()


def o_s4(ctx):
    ov = OV()
    sc, t = ctx.scene, ctx.t
    tt = wt("s4_damage", "tunnel")
    if t > tt:
        x, y, s = proj(sc, t, *META["k04_tunnel"])
        ov.label_tag((70, 1400), "FBI/NSA TUNNEL · SOVIET EMBASSY, D.C.", ctx.tl, tt - sc.start, TUNG, size=30)
        for px in (200, 594, 990):
            xx, yy, _ = proj(sc, t, px, META["k04_tunnel"][1])
            ping(ov, xx, yy, t, tt + px / 2000, RED, 70)
    tr = wt("s4_damage", "russians")
    if t > tr:
        k = M.ease_out(M.clamp01((t - tr) / 0.4))
        for i, (nm, role) in enumerate((("V. MARTYNOV", "KGB · FBI SOURCE"), ("S. MOTORIN", "KGB · FBI SOURCE"))):
            ov.paste(mug_card(nm, role), (330 + i * 420, 470 + (1 - k) * 120), k, 0.9, -3 + 6 * i)
    te = wt("s4_damage", "executed")
    stamp(ov, (540, 520), "EXECUTED", t, te, RED, 120, -10, sub="1987")
    return ov.out()


def o_s5(ctx):
    ov = OV()
    sc, t = ctx.scene, ctx.t
    ts = wt("s5_file", "seven")
    if t > ts - 0.3:
        ov.rect([0, 985, W, 1175], fill="#000000", a=0.6 * M.clamp01((t - ts + 0.3) / 0.3))
        ov.counter((540, 1060), 0, 7_000_000, t, ts - 0.3, 0.9, "${:,.0f}", "anton", 120, "#ffffff", 1, "mm",
                   glow=True)
        ov.text((540, 1140), "PAID FOR THE KGB FILE ON “B” · 2000", "monob", 28, TUNG, M.clamp01((t - ts) / 0.4),
                "mm")
    tf = wt("s5_file", "fingerprints")
    x, y, s = proj(sc, t, *META["k05_bag"])
    reticle(ov, x, y, 220 * s, t, tf, RED)
    if t > tf:
        ov.label_tag((70, 1330), "2 LATENT PRINTS → HANSSEN", ctx.tl, tf - sc.start, RED, size=28)
    tv = wt("s5_file", "voice")
    if t > tv:
        x2, y2, s2 = proj(sc, t, *META["k05_tape"])
        waveform(ov, 640, 1450, 380, t, tv, ICE)
        ov.label_tag((640, 1530), "TAPE: 1986 CALL · VOICE ID", ctx.tl, tv - sc.start, ICE, size=26)
    return ov.out()


def o_s6(ctx):
    ov = OV()
    sc, t = ctx.scene, ctx.t
    cctv(ov, ctx.tl, "FBI HQ · ROOM 9930", "JAN–FEB 2001")
    tf = wt("s6_trap", "fake")
    if t > tf:
        ov.label_tag((90, 340), "NEW POST AT HQ: A BOGUS ASSIGNMENT", ctx.tl, tf - sc.start, TUNG, size=28)
    tb = wt("s6_trap", "bugged")
    if t > tb:
        ov.label_tag((90, 410), "OFFICE: HIDDEN CAMERAS + MICS", ctx.tl, tb - sc.start, RED, size=28)
        x, y, s = proj(sc, t, *META["k06_cam"])
        ping(ov, x, y, t, tb, RED, 50)
    tu = wt("s6_trap", "undercover")
    x, y, s = proj(sc, t, *META["k06_asst"])
    reticle(ov, x, y - 120 * s, 170 * s, t, tu, ICE, "ASSISTANT: ERIC O'NEILL")
    return ov.out()


def o_s7(ctx):
    ov = OV()
    sc, t = ctx.scene, ctx.t
    ov.rect([40, 260, 1040, 440], fill="#03060a", a=0.55 * M.clamp01(ctx.tl / 0.3))
    ov.typewriter((70, 290), "SUNDAY · 18 FEBRUARY 2001", ctx.tl, 0.1, 30, "elite", 40, TAPE)
    tf = wt("s7_drop", "foxstone")
    ov.typewriter((70, 350), "FOXSTONE PARK", t, tf, 30, "elite", 34, TAPE, cursor=False)
    ov.typewriter((70, 396), "VIENNA, VIRGINIA", t, tf + 0.6, 30, "elite", 28, TUNG, cursor=False)
    tb = wt("s7_drop", "footbridge")
    x, y, s = proj(sc, t, *META["k07_bag"])
    reticle(ov, x, y, 170 * s, t, tb - 0.3, RED, "DEAD DROP “ELLIS”")
    tt = wt("s7_drop", "trash")
    if t > tt:
        ov.label_tag((70, 1400), "CLASSIFIED DOCS · TAPED BLACK TRASH BAG", ctx.tl, tt - sc.start, TAPE, size=28)
    return ov.out()


def o_s8(ctx):
    ov = OV()
    sc, t = ctx.scene, ctx.t
    ta = wt("s8_arrest", "swarmed")
    x, y, s = proj(sc, t, *META["k08_target"])
    tq = wt("s8_arrest", "what")
    reticle(ov, x, y - 120 * s, 200 * s, t, ta, RED, "SUBJECT IN CUSTODY" if t < tq else None)
    if t > tq:
        k = M.clamp01((t - tq) / 0.2)
        ov.slam((540, 380), "“WHAT TOOK YOU", t, tq, "anton", 92, "#ffffff", box="#3a0608", rot=-2)
        ov.slam((560, 490), "SO LONG?”", t, tq + 0.35, "anton", 92, "#ffffff", box="#3a0608", rot=-2)
        ov.text((560, 580), "— his reported first words", "mono", 24, "#ffd0c8", k * 0.85, "mm")
    return ov.out()


def o_s9(ctx):
    ov = OV()
    t = ctx.t
    tl_ = wt("s9_punch", "life")
    stamp(ov, (540, 400), "LIFE WITHOUT PAROLE", t, tl_, RED, 84, -6, sub="15 COUNTS · SENTENCED 10 MAY 2002")
    tg = wt("s9_punch", "garbage")
    if t > tg + 0.25:
        k = M.clamp01((t - tg - 0.25) / 0.4)
        ov.rect([0, 1350, W, 1540], fill="#000000", a=0.6 * k)
        ov.text((540, 1415), "UNITED STATES v. HANSSEN", "anton", 62, "#ffffff", k, "mm")
        ov.text((540, 1490), "STORYTOLD", "bebas", 42, ICE, k * 0.9, "mm", spacing=10)
    return ov.out()


def L(name, depth=1.0, **kw):
    return Layer(str(KF / f"{name}.png"), depth, **kw)


def build_project() -> Project:
    st = [seg_start(i) for i in range(len(episode.SEGMENTS))]
    sc = [
        Scene("s1", 0.0, st[1], [L("k01_park_sign")], Camera((1.18, 1.04), (60, 20), (20, 0), ease="out"), o_s1,
              "flash", "whip"),
        Scene("s2", st[1], st[2], [L("k02_hq")], Camera((1.0, 1.1), (0, 40), (0, -10)), o_s2, "whip", "whip"),
        Scene("s3", st[2], st[3], [L("k03_terminal")], Camera((1.0, 1.12), (0, 0), (0, -30)), o_s3, "whip", "glitch"),
        Scene("s4", st[3], st[4], [L("k04_tunnel")], Camera((1.12, 1.0), (0, -40), (0, 20)), o_s4, "glitch", "whip"),
        Scene("s5", st[4], st[5], [L("k05_file")], Camera((1.0, 1.1), (0, 0), (0, 30)), o_s5, "whip", "whip"),
        Scene("s6", st[5], st[6], [L("k06_office")], Camera((1.0, 1.08), (0, 0), (20, 0)), o_s6, "glitch", "fade"),
        Scene("s7", st[6], st[7], [L("k07_footbridge")], Camera((1.0, 1.16), (0, 0), (40, 30), ease="in"), o_s7,
              "fade", "flash"),
        Scene("s8", st[7], st[8], [L("k08_arrest")], Camera((1.14, 1.0), (0, -30), (0, 0), ease="out"), o_s8, "flash",
              "fade"),
        Scene("s9", st[8], DUR, [L("k09_tape")], Camera((1.0, 1.12), (0, 0), (0, 0)), o_s9, "fade", "cut"),
    ]
    ta = wt("s8_arrest", "swarmed")
    shakes = [(0.0, 8, 0.5), (wt("s2_who", "moscow"), 6, 0.3), (wt("s4_damage", "executed"), 9, 0.4),
              (st[7], 12, 0.6), (ta, 10, 0.8), (wt("s9_punch", "life"), 6, 0.3)]
    flashes = [(st[7], (1.0, 1.0, 1.0), 0.18, 0.7), (wt("s4_damage", "executed"), (1.0, 0.1, 0.1), 0.3, 0.35)]
    t = ta
    i = 0
    while t < st[8] - 0.2:  # red / blue strobe during the arrest
        flashes.append((t, (1.0, 0.1, 0.12) if i % 2 == 0 else (0.15, 0.35, 1.0), 0.22, 0.16))
        t += 0.32
        i += 1
    glitches = [(st[3], 0.2, 0.6), (st[5], 0.2, 0.5), (wt("s5_file", "voice"), 0.15, 0.3)]
    return Project(sc, DUR, shakes, flashes, glitches, brand_bug, grain=0.055, seed=33)


def build_audio():
    st = [seg_start(i) for i in range(len(episode.SEGMENTS))]
    t_trap = SEG["s7_drop"]["start"]
    t_arr = SEG["s8_arrest"]["start"]
    t_punch = SEG["s9_punch"]["start"]
    cues = {
        "intensity": [(0, 0.45), (7, 0.5), (19, 0.6), (27, 0.7), (37, 0.75), (t_trap, 0.85), (t_arr, 1.0),
                      (t_punch, 0.4), (DUR, 0.3)],
        "drop": [(t_trap - 0.45, 0.4), (t_punch - 0.5, 0.45)],
        "hits": [0.02, wt("s2_who", "moscow"), wt("s4_damage", "executed"), t_arr, wt("s9_punch", "life")],
        "risers": [(t_arr, 4.0), (wt("s5_file", "seven"), 1.5)],
    }
    music = A.synth_score(DUR + 0.5, 72, 38, [0, -3, -5, -4], cues, "noir", seed=7)
    A.write_wav(AUD / "music_score.wav", music)
    rain_bed = A.proc_sfx("static", DUR, 21)
    import scipy.signal as ss
    b, a = ss.butter(2, [400 / 24000, 6000 / 24000], "band")
    rain_bed = ss.lfilter(b, a, rain_bed, axis=0).astype(np.float32)
    ev = [(0.0, rain_bed, -22), (0.0, A.proc_sfx("sub_hit", 1.5), 0)]
    for t in st[1:]:
        ev.append((t - 0.18, A.proc_sfx("whoosh", 0.4, seed=int(t)), -9))
    tt = wt("s1_hook", "tape")
    ev.append((tt - 0.2, A.proc_sfx("scrape", 0.45, 3), -6))
    for i in range(18):
        ev.append((0.25 + i / 30, A.proc_sfx("click", 0.05, seed=i), -16))
    ev.append((st[2] + 0.2, A.proc_sfx("typing", 2.5, 4), -10))
    for base in (st[6] + 0.15,):
        for i in range(22):
            ev.append((base + i / 30, A.proc_sfx("click", 0.05, seed=40 + i), -16))
    ev.append((wt("s4_damage", "tunnel"), A.proc_sfx("boom", 1.5, 6), -10))
    ev.append((wt("s4_damage", "executed"), A.proc_sfx("boom", 2.0, 7), -3))
    ev.append((wt("s5_file", "seven"), A.proc_sfx("sub_hit", 1.0, 8), -5))
    ev.append((wt("s5_file", "fingerprints"), A.proc_sfx("beep", 0.3, 9), -8))
    ev.append((wt("s5_file", "voice"), A.proc_sfx("static", 0.8, 10), -14))
    ev.append((wt("s6_trap", "bugged"), A.proc_sfx("beep", 0.25, 11), -10))
    ev.append((wt("s6_trap", "bugged") + 0.2, A.proc_sfx("static", 0.4, 12), -18))
    ev.append((t_trap, A.proc_sfx("heartbeat", t_arr - t_trap, 13), -6))
    ev.append((t_arr, A.proc_sfx("boom", 2.0, 14), -2))
    ev.append((t_arr + 0.05, A.proc_sfx("static", 1.2, 15), -16))
    for tt2 in (wt("s9_punch", "life"),):
        ev.append((tt2, A.proc_sfx("sub_hit", 1.0, 16), -5))
    ev.append((wt("s9_punch", "garbage"), A.proc_sfx("boom", 2.5, 17), -3))
    A.mix(DUR, AUD / "vo_processed.wav", music, ev, AUD / "final_mix.wav", music_gain_db=-14, sfx_gain_db=-4)
    CAP.build_ass(WORDS, FINAL / "captions.ass", accent="#FF3B30", base="#FFFFFF", emphasis=episode.EMPHASIS,
                  emph_color="#9CC8FF", end_time=DUR)
    print("audio + captions done", DUR)


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "render"
    FINAL.mkdir(exist_ok=True, parents=True)
    if cmd == "audio":
        build_audio()
    elif cmd == "stills":
        out = Path("/tmp/claude-0/s/689310344031/scratchpad/v3_stills")
        out.mkdir(exist_ok=True)
        ts = [float(x) for x in sys.argv[2:]] or [1.0, 5.0, 9.0, 13.5, 16.0, 19.0, 22.0, 26.0, 30.5, 34.0, 36.4,
                                                  39.0, 42.0, 45.0, 49.5, 52.5, 54.8, 57.0, 59.5, 61.5]
        for t in ts:
            M.still(build_project, t, str(out / f"t{t:05.1f}.png"))
        print("stills ->", out)
    elif cmd == "render":
        work = HERE / ".work"
        silent = M.render_video(build_project, str(work / "silent.mp4"), str(work), workers=4, crf=14)
        out = FINAL / "03_hanssen_gray_day_9x16.mp4"
        M.mux_final(silent, str(AUD / "final_mix.wav"), str(FINAL / "captions.ass"),
                    str(EP.parents[0] / "pipeline/fonts"), str(out))
        print("rendered", out)
