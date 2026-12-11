#!/usr/bin/env python3
"""Petrov 1983 — picture pipeline (FFmpeg only, no Remotion).

1. prep:     each Higgsfield clip 720x1280@24 -> motion-interpolated 30 fps -> Lanczos 1080x1920
             + light sharpen + unified Cold War grade (steel-teal shadows, warm amber/crimson highs)
2. segments: one file per EDL cut (exact frame count), with overlays / reverse / glitch
3. assemble: hard cuts + 0.25 s cross-dissolves (xfade) -> out/petrov/picture.mp4

Usage: python3 scripts/petrov/build_video.py [prep|segments|assemble|all]
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts/petrov"))
from edl import TOTAL, XF, timeline  # noqa: E402

FPS = 30
P = ROOT / "out/petrov"
CLIPS, PREP, SEG, INS, OVL = P / "clips", P / "prep", P / "segments", P / "inserts", P / "overlays"

# Unified grade. Shadows pushed to steel-teal, highlights kept warm so crimson lamps and amber CRTs survive.
GRADE = ("eq=contrast=1.05:saturation=0.96:gamma=0.98,"
         "colorbalance=rs=-0.03:gs=0.0:bs=0.05:rm=-0.01:bm=0.02:rh=0.03:gh=0.01:bh=-0.03")
ENC = ["-c:v", "libx264", "-preset", "medium", "-crf", "12", "-pix_fmt", "yuv420p", "-r", str(FPS),
       "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"]


def run(cmd: list[str]) -> None:
    subprocess.run(cmd, check=True)


def prep() -> None:
    PREP.mkdir(parents=True, exist_ok=True)
    for src in sorted(CLIPS.glob("H*.mp4")):
        out = PREP / src.name
        if out.exists():
            continue
        vf = ("minterpolate=fps=30:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1,"
              "scale=1080:1920:flags=lanczos,unsharp=5:5:0.45:5:5:0.0," + GRADE)
        run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(src), "-vf", vf, "-an", *ENC, str(out)])
        print("prep", out.name)


def overlay_chain(c: dict, dur: float) -> tuple[list[str], str]:
    """Return extra inputs and filter suffix compositing PNG overlays with fades."""
    inputs, f = [], ""
    ov = []
    if c.get("overlay") == "date":
        ov.append(("date.png", 0.15, dur - 0.25))
    if c.get("overlay") == "nocontact":
        ov.append(("nocontact.png", 0.35, dur - 0.1))
    if c.get("overlay") == "start":
        from edl import W as word
        t_on = word("START.", 1, 0.0) - c["start"]
        ov.append(("start.png", t_on, dur))
    if c.get("label"):
        name = "label_loc.png" if c["label"][0].startswith("SERP") else "label_name.png"
        ov.append((name, 0.3, dur - 0.2))
    return inputs, ov


def make_segment(c: dict, nxt: dict | None) -> Path:
    SEG.mkdir(parents=True, exist_ok=True)
    out = SEG / f"{c['idx']:02d}_{c['src']}.mp4"
    tail = XF if (nxt and nxt.get("xfade")) else 0.0
    dur = round(c["dur"] + tail, 3)
    nfr = int(round(dur * FPS))
    if c["src"].startswith("P_"):
        src = INS / f"{c['src']}.mp4"
        base = f"[0:v]trim=start=0:end_frame={nfr},setpts=PTS-STARTPTS"
        inputs = ["-i", str(src)]
    else:
        src = PREP / f"{c['src']}.mp4"
        sin = c["src_in"]
        if c.get("reverse"):
            # play the source span backwards (slow drifts reverse naturally)
            base = f"[0:v]trim=start={sin}:duration={dur + 0.05},setpts=PTS-STARTPTS,reverse,trim=end_frame={nfr}"
        else:
            base = f"[0:v]trim=start={sin}:duration={dur + 0.05},setpts=PTS-STARTPTS,trim=end_frame={nfr}"
        if c.get("glitch"):
            base += (",rgbashift=rh=-10:bh=10:enable='lt(mod(t,0.9),0.12)'"
                     ",eq=brightness=0.06:enable='lt(mod(t+0.3,1.3),0.06)'"
                     ",noise=alls=18:allf=t:enable='lt(mod(t,0.9),0.12)'")
        inputs = ["-i", str(src)]
    _, ovs = overlay_chain(c, dur)
    fc = base + "[v0]"
    last = "v0"
    for i, (png, t0, t1) in enumerate(ovs, start=1):
        inputs += ["-loop", "1", "-t", f"{dur}", "-i", str(OVL / png)]
        fade_in = 0.06 if png == "start.png" else 0.3
        fc += (f";[{i}:v]format=rgba,scale=out_color_matrix=bt709:out_range=tv,format=yuva420p,fade=t=in:st={max(0, t0):.3f}:d={fade_in}:alpha=1,"
               f"fade=t=out:st={max(t0 + 0.3, t1 - 0.3):.3f}:d=0.3:alpha=1[o{i}]"
               f";[{last}][o{i}]overlay=0:0:enable='gte(t,{max(0, t0):.3f})'[v{i}]")
        last = f"v{i}"
        if png == "start.png":
            # red flash frame on the word START
            fc += f";[{last}]eq=brightness=0.18:saturation=1.3:enable='between(t,{t0:.3f},{t0 + 0.1:.3f})'[vf{i}]"
            last = f"vf{i}"
    run(["ffmpeg", "-y", "-loglevel", "error", *inputs, "-filter_complex", fc, "-map", f"[{last}]",
         "-frames:v", str(nfr), "-an", *ENC, str(out)])
    return out


def segments() -> list[Path]:
    tl = timeline()
    outs = []
    for i, c in enumerate(tl):
        nxt = tl[i + 1] if i + 1 < len(tl) else None
        outs.append(make_segment(c, nxt))
        print(f"seg {c['idx']:02d} {c['src']}")
    return outs


def assemble() -> Path:
    tl = timeline()
    segs = sorted(SEG.glob("*.mp4"))
    assert len(segs) == len(tl), (len(segs), len(tl))
    inputs = []
    for s in segs:
        inputs += ["-i", str(s)]
    # Build chain: hard cut -> concat, dissolve -> xfade. Track running length in seconds.
    # normalise every input to the same timebase/fps (xfade requires matching links)
    fc = "".join(f"[{i}:v]fps={FPS},settb=AVTB,setpts=PTS-STARTPTS[n{i}];" for i in range(len(tl)))
    cur, cur_len = "[n0]", tl[0]["dur"] + (XF if tl[1].get("xfade") else 0)
    for i in range(1, len(tl)):
        c = tl[i]
        seg_len = c["dur"] + (XF if i + 1 < len(tl) and tl[i + 1].get("xfade") else 0)
        label = f"[c{i}]"
        if c.get("xfade"):
            off = cur_len - XF
            fc += f"{cur}[n{i}]xfade=transition=fade:duration={XF}:offset={off:.3f},settb=AVTB{label};"
            cur_len = off + seg_len
        else:
            fc += f"{cur}[n{i}]concat=n=2:v=1:a=0,settb=AVTB{label};"
            cur_len += seg_len
        cur = label
    fc = fc.rstrip(";")
    out = P / "picture.mp4"
    run(["ffmpeg", "-y", "-loglevel", "error", *inputs, "-filter_complex", fc, "-map", cur, "-an", *ENC, str(out)])
    print(f"picture: expected {TOTAL:.2f}s (chain {cur_len:.2f}s)")
    return out


if __name__ == "__main__":
    step = sys.argv[1] if len(sys.argv) > 1 else "all"
    if step in ("prep", "all"):
        prep()
    if step in ("segments", "all"):
        segments()
    if step in ("assemble", "all"):
        assemble()
