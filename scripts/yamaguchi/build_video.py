#!/usr/bin/env python3
"""Yamaguchi 1945 — picture pipeline (FFmpeg only, no Remotion).

1. prep:     each Higgsfield clip 720x1280@24 -> 30 fps by frame duplication (NOT motion interpolation:
             MCI warps hand-drawn line art; held frames read as authentic cel animation)
             -> Lanczos 1080x1920 + light sharpen + per-act grade (amber day / ember / twilight / office)
2. segments: one file per EDL cut (exact frame count) with speed, punch-in zoom, overlays and
             atomic-flash effects (whiteout / from_white / pop)
3. assemble: hard cuts + 0.25 s cross-dissolves (xfade) -> out/yamaguchi/picture.mp4

Usage: python3 scripts/yamaguchi/build_video.py [prep|segments|assemble|all]
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts/yamaguchi"))
from edl import TOTAL, XF, timeline  # noqa: E402

FPS = 30
P = ROOT / "out/yamaguchi"
CLIPS, PREP, SEG, INS, OVL = P / "clips", P / "prep", P / "segments", P / "inserts", P / "overlays"

# Per-act grades: gentle, because the keyframes are already painted in the right palette.
G_DAY = "eq=contrast=1.03:saturation=1.05,colorbalance=rm=0.02:bm=-0.03:rh=0.03:bh=-0.02"          # 1945 summer amber/green
G_EMBER = "eq=contrast=1.06:saturation=1.06,colorbalance=rs=0.03:bs=-0.02:rm=0.03:bm=-0.03"         # ash grey + ember orange
G_TWI = "eq=contrast=1.04:saturation=0.98,colorbalance=rs=-0.02:bs=0.04:bm=0.02"                    # cool twilight blue
G_OFFICE = "eq=contrast=1.08:saturation=0.95:gamma=0.96,colorbalance=rs=0.02:bs=-0.01:rh=0.02"      # tense shadowed wood
G_DUSK = "eq=contrast=1.03:saturation=1.02,colorbalance=bs=0.02:rh=0.02"                           # lantern epilogue
GRADES = {"H01": G_DAY, "H02": G_DAY, "H03": G_DAY, "H04": G_DAY, "H05": G_DAY, "H11": G_DAY,
          "H06": G_EMBER, "H07": G_EMBER, "H08": G_EMBER, "H15": G_EMBER,
          "H09": G_TWI, "H10": G_TWI, "H10B": G_TWI,
          "H12": G_OFFICE, "H13": G_OFFICE, "H14": G_DUSK}

ENC = ["-c:v", "libx264", "-preset", "medium", "-crf", "12", "-pix_fmt", "yuv420p", "-r", str(FPS),
       "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"]


def run(cmd: list[str]) -> None:
    subprocess.run(cmd, check=True)


def prep() -> None:
    PREP.mkdir(parents=True, exist_ok=True)
    for src in sorted(CLIPS.glob("H*.mp4")):
        out = PREP / src.name
        if out.exists() and out.stat().st_mtime > src.stat().st_mtime:
            continue
        vf = ("fps=30,scale=1080:1920:flags=lanczos,unsharp=5:5:0.35:5:5:0.0,"
              + GRADES.get(src.stem, G_DAY) + ",scale=out_color_matrix=bt709:out_range=tv")
        run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(src), "-vf", vf, "-an", *ENC, str(out)])
        print("prep", out.name)


def _white(dur: float) -> list[str]:
    return ["-f", "lavfi", "-t", f"{dur:.3f}", "-i", f"color=c=0xFFFDF6:s=1080x1920:r={FPS}"]


def make_segment(c: dict, nxt: dict | None) -> Path:
    SEG.mkdir(parents=True, exist_ok=True)
    out = SEG / f"{c['idx']:02d}_{c['src']}.mp4"
    tail = XF if (nxt and nxt.get("xfade")) else 0.0
    dur = round(c["dur"] + tail, 3)
    nfr = int(round(dur * FPS))
    sp = c.get("speed", 1.0)
    if c["src"].startswith("P_"):
        inputs = ["-i", str(INS / f"{c['src']}.mp4")]
        fc = f"[0:v]trim=start=0:end_frame={nfr},setpts=PTS-STARTPTS"
    else:
        inputs = ["-i", str(PREP / f"{c['src']}.mp4")]
        fc = (f"[0:v]trim=start={c['src_in']}:duration={dur * sp + 0.1:.3f},setpts=(PTS-STARTPTS)/{sp},"
              f"fps={FPS}")
        if c.get("zoom"):
            zx, zy, z = c["zoom"]
            cw, ch = 1080 / z, 1920 / z
            x = min(max(0, zx * 1080 - cw / 2), 1080 - cw)
            y = min(max(0, zy * 1920 - ch / 2), 1920 - ch)
            fc += f",crop={cw:.0f}:{ch:.0f}:{x:.0f}:{y:.0f},scale=1080:1920:flags=lanczos"
        fc += f",trim=end_frame={nfr}"
    fc += ",format=yuv420p[v0]"
    last, k = "v0", 1

    # PNG overlays with fades
    if c.get("overlay"):
        name = c["overlay"]
        t0 = (c["ov_at"] - c["start"]) if c.get("ov_at") else (0.15 if name == "hook" else 0.3)
        t1 = dur - (0.25 if name == "hook" else 0.2)
        inputs += ["-loop", "1", "-t", f"{dur}", "-i", str(OVL / f"{name}.png")]
        fc += (f";[{k}:v]format=rgba,fade=t=in:st={max(0, t0):.3f}:d=0.3:alpha=1,"
               f"fade=t=out:st={max(t0 + 0.4, t1 - 0.35):.3f}:d=0.35:alpha=1[o{k}]"
               f";[{last}][o{k}]overlay=0:0:format=auto[v{k}]")
        last = f"v{k}"; k += 1

    # atomic flash effects (white layer with animated alpha)
    def white_layer(fades: str) -> None:
        nonlocal fc, last, k, inputs
        inputs += _white(dur)
        fc += f";[{k}:v]format=rgba,{fades}[w{k}];[{last}][w{k}]overlay=0:0:format=auto[v{k}]"
        last = f"v{k}"; k += 1

    if c.get("whiteout") is not None:
        tw = c["whiteout"] - c["start"]
        white_layer(f"fade=t=in:st={tw:.3f}:d=0.14:alpha=1")
    if c.get("from_white"):
        white_layer(f"fade=t=out:st=0.08:d={c['from_white']:.3f}:alpha=1")
    if c.get("pop") is not None:
        tp = c["pop"] - c["start"]
        white_layer(f"fade=t=in:st={tp:.3f}:d=0.05:alpha=1,fade=t=out:st={tp + 0.18:.3f}:d=0.9:alpha=1")

    run(["ffmpeg", "-y", "-loglevel", "error", *inputs, "-filter_complex", fc, "-map", f"[{last}]",
         "-frames:v", str(nfr), "-an", *ENC, str(out)])
    return out


def segments() -> list[Path]:
    for old in SEG.glob("*.mp4"):
        old.unlink()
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
    out = P / "picture.mp4"
    run(["ffmpeg", "-y", "-loglevel", "error", *inputs, "-filter_complex", fc.rstrip(";"), "-map", cur, "-an", *ENC, str(out)])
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
