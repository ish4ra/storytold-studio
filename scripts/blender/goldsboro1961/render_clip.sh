#!/usr/bin/env bash
# Render one Goldsboro clip as a resumable PNG sequence (auto-restarting on crashes), then encode
# it to MPEG-4 / H.264 (1080x1920, 30 fps, yuv420p, +faststart).
#   usage: render_clip.sh <scene_script.py> <output_name.mp4> <frame_count> [python-with-bpy]
#   Uses the Blender app instead when BLENDER is set, e.g. on macOS:
#     BLENDER=/Applications/Blender.app/Contents/MacOS/Blender ./render_clip.sh scene01_b52_breakup.py 01-b52-breakup.mp4 270
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../../.." && pwd)"
SCRIPT="$1"; NAME="$2"; N="$3"; PY="${4:-python}"
OUT="$REPO/public/blender/goldsboro1961"
FR="$OUT/_frames/${NAME%.mp4}"
for attempt in $(seq 1 25); do
  have=$(ls "$FR" 2>/dev/null | grep -c '^[0-9]\{4\}\.png$')
  [ "$have" -ge "$N" ] && break
  echo "[render_clip] $NAME attempt $attempt ($have/$N frames on disk)"
  if [ -n "${BLENDER:-}" ]; then
    "$BLENDER" -b --python-exit-code 1 --python "$HERE/$SCRIPT" -- || echo "[render_clip] renderer exited with $? — resuming"
  else
    "$PY" -I "$HERE/$SCRIPT" || echo "[render_clip] renderer exited with $? — resuming"
  fi
done
have=$(ls "$FR" 2>/dev/null | grep -c '^[0-9]\{4\}\.png$')
if [ "$have" -lt "$N" ]; then echo "[render_clip] FAILED: only $have/$N frames"; exit 1; fi
ffmpeg -v error -y -framerate 30 -i "$FR/%04d.png" -c:v libx264 -preset slow -crf 15 -pix_fmt yuv420p \
  -profile:v high -movflags +faststart -r 30 "$OUT/$NAME"
echo "[render_clip] DONE $OUT/$NAME"
