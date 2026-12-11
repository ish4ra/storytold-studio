#!/usr/bin/env python3
"""Final master: picture + 35mm grain + vignette + kinetic ASS captions + loudness-normalized mix.

Spec: 1080x1920, 30 fps, H.264 High, yuv420p, CRF 18, BT.709 tagged,
      AAC 192 kbps, 48 kHz stereo, -14 LUFS / <= -1.0 dBTP.
Usage: python3 scripts/petrov/render_final.py [--preview]   (--preview = fast 540x960 check render)
"""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
P = ROOT / "out/petrov"


def main(preview: bool = False) -> None:
    out = P / ("petrov-1983-preview-540p.mp4" if preview else "petrov-1983-final-1080x1920.mp4")
    vf = ("[0:v]noise=alls=6:allf=t+u,vignette=angle=PI/5.5:mode=forward,"
          f"ass={P / 'captions.ass'}:fontsdir=/usr/share/fonts/opentype/inter")
    if preview:
        vf += ",scale=540:960"
    vf += ",format=yuv420p[v]"
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", str(P / "picture.mp4"), "-i", str(P / "mix_master.wav"),
           "-filter_complex", vf, "-map", "[v]", "-map", "1:a",
           "-c:v", "libx264", "-profile:v", "high", "-preset", "veryfast" if preview else "slow",
           "-crf", "26" if preview else "18", "-pix_fmt", "yuv420p", "-r", "30",
           "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
           "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
           "-movflags", "+faststart", "-shortest", str(out)]
    subprocess.run(cmd, check=True)
    print("wrote", out)


if __name__ == "__main__":
    main("--preview" in sys.argv)
