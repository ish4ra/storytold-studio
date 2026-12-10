#!/usr/bin/env python3
"""Tacoma Narrows Short — FFmpeg/Python compositor (no Remotion, no SVG templates).

Stages: (1) grade + cut every shot to 1080x1920@30  (2) concat  (3) gauge graphic (PIL frames)
        (4) kinetic ASS captions  (5) overlay chips + captions + mux audio  -> 9:16 H.264/AAC.
Usage: tacoma_edit.py <work_dir> [--only-base]
"""
from __future__ import annotations

import json
import math
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

W, H, FPS, TOTAL = 1080, 1920, 30, 52.0
INTER = "/usr/share/fonts/opentype/inter"
AMBER = (255, 200, 61)

work = Path(sys.argv[1]).resolve()
RAW = work / "raw" / "elliott_prelinger.mp4"
HF = work / "hf"
BUILD = work / "build"
BUILD.mkdir(exist_ok=True)

# kind: R = real 1940 footage (Prelinger Archives), H = Higgsfield AI recreation
# t0/t1 = timeline seconds, ss = source in-point, speed = playback rate, cx = 9:16 crop centre (src px)
SHOTS = [
    dict(k="R", t0=0.0,  t1=2.0,  src=RAW, ss=168.2, speed=1.0,  cx=250, z=(1.00, 1.14)),
    dict(k="R", t0=2.0,  t1=4.3,  src=RAW, ss=170.3, speed=1.0,  cx=250, z=(1.05, 1.18)),
    dict(k="R", t0=4.3,  t1=7.8,  src=RAW, ss=185.0, speed=0.8,  cx=390, z=(1.00, 1.12), dim=-0.14),
    dict(k="R", t0=7.8,  t1=10.5, src=RAW, ss=189.0, speed=0.85, cx=250, z=(1.10, 1.22), dim=-0.08),
    dict(k="R", t0=10.5, t1=14.1, src=RAW, ss=80.0,  speed=1.0,  cx=330, z=(1.00, 1.12)),
    dict(k="H", t0=14.1, t1=17.8, src=HF / "h1.mp4", ss=0.4, z=(1.00, 1.10)),
    dict(k="H", t0=17.8, t1=21.1, src=HF / "h2.mp4", ss=0.0, z=(1.05, 1.16), roll=19.1 - 17.8),
    dict(k="R", t0=21.1, t1=23.6, src=RAW, ss=191.0, speed=1.0,  cx=250, z=(1.08, 1.22)),
    dict(k="H", t0=23.6, t1=26.4, src=HF / "h3.mp4", ss=0.5, z=(1.00, 1.10)),
    dict(k="R", t0=26.4, t1=29.2, src=RAW, ss=194.0, speed=1.0,  cx=315, z=(1.05, 1.35)),
    dict(k="H", t0=29.2, t1=32.3, src=HF / "h4.mp4", ss=0.5, z=(1.00, 1.12)),
    dict(k="H", t0=32.3, t1=34.8, src=HF / "h5.mp4", ss=1.5, z=(1.00, 1.08)),
    dict(k="H", t0=34.8, t1=37.6, src=HF / "h6.mp4", ss=2.2, z=(1.00, 1.08)),
    dict(k="R", t0=37.6, t1=40.4, src=RAW, ss=204.0, speed=1.0,  cx=320, z=(1.05, 1.15)),
    dict(k="H", t0=40.4, t1=42.2, src=HF / "h7.mp4", ss=2.6, z=(1.00, 1.08)),
    dict(k="R", t0=42.2, t1=44.0, src=RAW, ss=225.0, speed=1.0,  cx=430, z=(1.00, 1.10)),
    dict(k="H", t0=44.0, t1=48.0, src=HF / "h8.mp4", ss=0.5, z=(1.00, 1.10)),
    dict(k="R", t0=48.0, t1=52.0, src=RAW, ss=172.0, speed=0.47, cx=270, z=(1.00, 1.22), dim=-0.10),
]


def run(cmd):
    subprocess.run(cmd, check=True)


def render_shot(i, s):
    dur = s["t1"] - s["t0"]
    n = round(dur * FPS)
    speed = s.get("speed", 1.0)
    span = dur * speed + 0.2
    z0, z1 = s["z"]
    zoom = (f"zoompan=z='{z0}+({z1}-{z0})*on/{n}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
            f":d=1:s={W}x{H}:fps={FPS}")
    if s["k"] == "R":
        x0 = max(0, min(370, s["cx"] - 135))
        chain = [f"crop=270:480:{x0}:0", "hue=s=0", f"scale={W}:{H}:flags=lanczos",
                 f"setpts=PTS/{speed}"]
        if speed < 0.9:
            chain.append(f"minterpolate=fps={FPS}:mi_mode=blend")
        chain += [f"fps={FPS}", zoom,
                  f"eq=contrast=1.38:brightness={0.03 + s.get('dim', 0)}:gamma=1.08",
                  "unsharp=7:7:1.6:7:7:0", "noise=alls=15:allf=t", "vignette=PI/5"]
    else:
        chain = ["hue=s=0", f"scale={W}:{H}:flags=lanczos"]
        if "roll" in s:  # camera heave: ramps in when the deck starts to twist
            r0 = s["roll"]
            chain = ["hue=s=0", "scale=1400:2490:flags=lanczos",
                     f"rotate=a='0.11*sin(2*PI*1.7*t)*min(1,max(0,(t-{r0})/0.5))':ow=iw:oh=ih:fillcolor=black",
                     f"crop={W}:{H}"]
        chain += [f"fps={FPS}", zoom, "eq=contrast=1.12:brightness=0.02",
                  "unsharp=5:5:0.8:5:5:0", "noise=alls=8:allf=t", "vignette=PI/6"]
    chain += ["format=yuv420p"]
    out = BUILD / f"shot{i:02d}.mp4"
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{s['ss']}", "-t", f"{span:.3f}", "-i", str(s["src"]),
         "-vf", ",".join(chain), "-frames:v", str(n), "-r", str(FPS), "-an",
         "-c:v", "libx264", "-crf", "14", "-preset", "medium", "-pix_fmt", "yuv420p", str(out)])
    return out


# ------------------------------------------------------------------ gauge graphic (PIL frames)
def font(name, size):
    return ImageFont.truetype(f"{INTER}/{name}.otf", size)


def draw_text(d, xy, text, f, fill, anchor="la", stroke=0, track=0):
    if track:
        total = sum(d.textlength(c, font=f) + track for c in text) - track
        x = xy[0] - (total / 2 if anchor[0] == "m" else total if anchor[0] == "r" else 0)
        for c in text:
            d.text((x, xy[1]), c, font=f, fill=fill, anchor="l" + anchor[1], stroke_width=stroke,
                   stroke_fill=(0, 0, 0, 255))
            x += d.textlength(c, font=f) + track
        return
    d.text(xy, text, font=f, fill=fill, anchor=anchor, stroke_width=stroke, stroke_fill=(0, 0, 0, 255))


def ease(x):
    x = max(0.0, min(1.0, x))
    return 1 - (1 - x) ** 3


def gauge_frames(outdir: Path):
    outdir.mkdir(exist_ok=True)
    for f in outdir.glob("g_*.png"):
        f.unlink()
    t0, t1 = 4.55, 10.35
    n = int((t1 - t0) * FPS)
    f_lab, f_num, f_mph, f_small = font("Inter-Bold", 36), font("Inter-Black", 300), font("Inter-ExtraBold", 74), font("Inter-Bold", 34)
    for i in range(n):
        t = t0 + i / FPS
        a = ease((t - t0) / 0.25) * (1 - ease((t - (t1 - 0.3)) / 0.3))
        img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        # soft dark scrim so the numerals pop on bright 16mm frames
        scrim = Image.new("RGBA", (W, 620), (0, 0, 0, int(105 * a)))
        img.alpha_composite(scrim, (0, 300))
        d = ImageDraw.Draw(img)
        al = int(255 * a)
        draw_text(d, (W / 2, 372), "WIND SPEED AT COLLAPSE", f_lab, (255, 255, 255, al), "ma", stroke=3, track=7)
        count = ease((t - 5.15) / 1.0)
        val = round(42 * count)
        draw_text(d, (W / 2 - 80, 600), f"{val}", f_num, AMBER + (al,), "mm", stroke=8)
        draw_text(d, (W / 2 + 205, 640), "MPH", f_mph, (255, 255, 255, al), "lm", stroke=5)
        # bar: 0 -> 120 mph scale
        bx0, bx1, by = 90, 990, 760
        d.rounded_rectangle((bx0, by, bx1, by + 30), 15, fill=(255, 255, 255, int(70 * a)))
        fill_w = (bx1 - bx0) * (42 / 120) * count
        if fill_w > 4:
            d.rounded_rectangle((bx0, by, bx0 + fill_w, by + 30), 15, fill=AMBER + (al,))
        tm = ease((t - 8.1) / 0.35)          # "built for a hundred and twenty" lands
        if tm > 0:
            ex = bx0 + (bx1 - bx0) * tm
            d.rounded_rectangle((bx0, by - 4, ex, by + 34), 17, outline=(255, 255, 255, int(255 * a * tm)), width=5)
            d.rectangle((bx1 - 4, by - 22, bx1, by + 52), fill=(255, 255, 255, int(255 * a * tm)))
            draw_text(d, (bx1, by + 66), "BUILT FOR 120 MPH", f_small, (255, 255, 255, int(255 * a * tm)), "ra", stroke=3, track=3)
        draw_text(d, (bx0, by + 66), "0", f_small, (255, 255, 255, int(200 * a)), "la", stroke=3)
        img.save(outdir / f"g_{i:04d}.png")
    return t0, n


# ------------------------------------------------------------------ captions (ASS, word-level)
def ass_time(t):
    h, m = int(t // 3600), int(t % 3600 // 60)
    return f"{h}:{m:02d}:{t % 60:05.2f}"


def build_ass(words, path: Path):
    capfont = ImageFont.truetype(f"{INTER}/Inter-ExtraBold.otf", 84)
    maxw = 790

    def width(ws):
        return capfont.getlength(" ".join(x["w"] for x in ws).upper()) + 1.0 * sum(len(x["w"]) + 1 for x in ws)

    chunks, cur = [], []
    for w in words:
        if cur and width(cur + [w]) > maxw:
            chunks.append(cur); cur = []
        cur.append(w)
        if len(cur) >= 3 or w["w"][-1] in ".?" or (w["w"][-1] in ",!" and len(cur) >= 2):
            chunks.append(cur); cur = []
    if cur:
        chunks.append(cur)
    hdr = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding
Style: Cap,Inter ExtraBold,84,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,0,0,0,0,100,100,1,0,1,7,2,2,130,130,600,1

[Events]
Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text
"""
    lines = []
    for ci, ch in enumerate(chunks):
        nxt = chunks[ci + 1][0]["s"] if ci + 1 < len(chunks) else TOTAL
        for wi, w in enumerate(ch):
            st = w["s"] if wi else max(w["s"] - 0.04, 0)
            en = ch[wi + 1]["s"] if wi + 1 < len(ch) else min(ch[-1]["e"] + 0.18, nxt, TOTAL)
            parts = []
            for wj, x in enumerate(ch):
                word = x["w"].upper().replace("'", "’")
                if wj == wi:
                    parts.append(r"{\1c&H003DC8FF&\t(0,90,\fscx116\fscy116)\t(90,200,\fscx108\fscy108)}" + word + r"{\r}")
                else:
                    parts.append(word)
            lines.append(f"Dialogue: 0,{ass_time(st)},{ass_time(en)},Cap,,0,0,0,,{' '.join(parts)}")
    path.write_text(hdr + "\n".join(lines) + "\n", encoding="utf-8")


# ------------------------------------------------------------------ main
def main():
    base = BUILD / "base.mp4"
    redo = {int(a.split("=")[1]) for a in sys.argv if a.startswith("--redo=")}
    reuse = "--reuse" in sys.argv
    parts = [(BUILD / f"shot{i:02d}.mp4") if reuse and i not in redo and (BUILD / f"shot{i:02d}.mp4").exists()
             else render_shot(i, s) for i, s in enumerate(SHOTS)]
    (BUILD / "list.txt").write_text("".join(f"file '{p}'\n" for p in parts))
    run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(BUILD / "list.txt"),
         "-c", "copy", str(base)])
    if "--only-base" in sys.argv:
        return
    g0, gn = gauge_frames(BUILD / "gauge")
    words = json.load(open(work / "audio" / "words.json"))
    build_ass(words, BUILD / "captions.ass")

    # chips: provenance label per shot + tiny brand mark (inside the Shorts/Reels safe zone)
    chips = []
    for s in SHOTS:
        txt = "● REAL FOOTAGE · 1940" if s["k"] == "R" else "● AI RECREATION"
        chips.append((s["t0"], s["t1"], txt))
    fb = f"{INTER}/Inter-Bold.otf"
    vf = "[0:v][1:v]overlay=0:0:eof_action=pass:shortest=0[a];[a]"
    dt = []
    for t0, t1, txt in chips:
        dt.append(f"drawtext=fontfile={fb}:text='{txt}':x=64:y=210:fontsize=35:fontcolor=white@0.95:"
                  f"box=1:boxcolor=black@0.55:boxborderw=14:enable='between(t,{t0 + 0.05:.2f},{t1 - 0.05:.2f})'")
    dt.append(f"drawtext=fontfile={fb}:text='● STORYTOLD':x=w-tw-64:y=216:fontsize=35:"
              f"fontcolor=white@0.8:shadowcolor=black@0.7:shadowx=2:shadowy=2")
    vf += ",".join(dt) + f",ass={BUILD / 'captions.ass'}:fontsdir={INTER},format=yuv420p[v]"
    out = work / "out"
    out.mkdir(exist_ok=True)
    final = out / "tacoma-narrows-1940.mp4"
    run(["ffmpeg", "-v", "error", "-y",
         "-i", str(base),
         "-framerate", str(FPS), "-itsoffset", f"{g0}", "-i", str(BUILD / "gauge" / "g_%04d.png"),
         "-i", str(work / "audio" / "mix_master.wav"),
         "-filter_complex", vf, "-map", "[v]", "-map", "2:a",
         "-c:v", "libx264", "-crf", "20", "-maxrate", "14M", "-bufsize", "28M", "-preset", "medium", "-profile:v", "high", "-pix_fmt", "yuv420p",
         "-r", str(FPS), "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-t", f"{TOTAL}",
         "-movflags", "+faststart", str(final)])
    print("wrote", final)


if __name__ == "__main__":
    main()
