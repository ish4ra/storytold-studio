#!/usr/bin/env python3
"""Yamaguchi 1945 — ElevenLabs voiceover with word-level timestamps.

Synthesises the full script in ONE request (consistent prosody), with the exact
voice settings from episodes/yamaguchi-1945-higgsfield.json, then writes:
  out/yamaguchi/vo.wav          48 kHz mono PCM
  out/yamaguchi/vo_words.json   [{word, start, end}] word-level timestamps
"""
from __future__ import annotations

import base64
import json
import os
import subprocess
import sys

import requests
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from build_episode import load_dotenv  # noqa: E402

EP = json.loads((ROOT / "episodes/yamaguchi-1945-higgsfield.json").read_text())
OUT = ROOT / "out/yamaguchi"


def main() -> None:
    load_dotenv()
    OUT.mkdir(parents=True, exist_ok=True)
    v = EP["voice"]
    # Paragraph breaks become natural pauses; "..." gives dramatic beats.
    text = "\n".join(EP["script"])  # single newline: quota-friendly; pauses are set in tighten_vo.py
    key = (os.environ.get("ELEVENLABS_API_KEY") or "proxy-injected").strip()
    # `requests` keeps the header's exact case (urllib rewrites it to "Xi-api-key", which the
    # credential-injecting proxy does not match).
    r = requests.post(
        f"https://api.elevenlabs.io/v1/text-to-speech/{v['voice_id']}/with-timestamps",
        json={"text": text, "model_id": v["model_id"], "voice_settings": v["voice_settings"]},
        headers={"xi-api-key": key, "Accept": "application/json"},
        timeout=180,
    )
    r.raise_for_status()
    data = r.json()
    mp3 = OUT / "vo_raw.mp3"
    mp3.write_bytes(base64.b64decode(data["audio_base64"]))
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(mp3), "-ac", "1", "-ar", "48000", str(OUT / "vo.wav")], check=True)

    al = data.get("alignment") or {}
    words, buf, ws, we = [], "", None, None
    for ch, st, en in zip(al.get("characters", []), al.get("character_start_times_seconds", []), al.get("character_end_times_seconds", [])):
        if ch.isspace():
            if buf:
                words.append({"word": buf, "start": round(ws, 3), "end": round(we, 3)})
            buf, ws, we = "", None, None
        else:
            ws = float(st) if ws is None else ws
            buf += ch
            we = float(en)
    if buf:
        words.append({"word": buf, "start": round(ws, 3), "end": round(we, 3)})
    (OUT / "vo_words.json").write_text(json.dumps(words, indent=1))
    print(f"VO: {len(words)} words, {words[-1]['end']:.2f}s")


if __name__ == "__main__":
    main()
