#!/usr/bin/env python3
"""Re-pace the Petrov voiceover: compress ordinary breaths, lengthen dramatic beats,
then apply a gentle pitch-preserving tempo so the piece lands near 90 s.

in : out/petrov/vo.wav, out/petrov/vo_words.json
out: out/petrov/vo_paced.wav (48 kHz mono), out/petrov/words_paced.json
"""
import json
import subprocess
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "out/petrov"
SR = 48000
ORDINARY_GAP = 0.26          # target for normal sentence breaths
TEMPO = 1.08                 # atempo (pitch preserved)
# Dramatic beats: gap BEFORE this word (first occurrence after the given previous word)
BEATS = {
    ("launches.", "Just"): 0.75,     # calm -> alarm
    ("fifth.", "The"): 0.55,         # before START
    ("hundreds.", "So"): 0.85,       # the decision (music drops out)
    ("alarm.", "Then"): 0.55,
    ("minutes.", "Nothing"): 1.00,   # 23 minutes of waiting
    ("hits.", "He"): 0.55,
    ("nineteen-nineties.", "One"): 0.60,
    ("machine.", "How"): 0.80,       # closing question
    ("first...", "why"): 0.45,
}


def main() -> None:
    with wave.open(str(OUT / "vo.wav")) as wf:
        assert wf.getframerate() == SR
        audio = np.frombuffer(wf.readframes(wf.getnframes()), dtype="<i2").astype(np.float32)
    words = json.loads((OUT / "vo_words.json").read_text())

    pieces, new_words, cursor_src, cursor_dst = [], [], 0.0, 0.0
    lead = 0.15
    pieces.append(np.zeros(int(lead * SR), np.float32))
    cursor_dst = lead
    cursor_src = max(0.0, words[0]["start"] - 0.02)
    for i, w in enumerate(words):
        if i > 0:
            prev = words[i - 1]
            g = w["start"] - prev["end"]
            target = BEATS.get((prev["word"], w["word"]), min(g, ORDINARY_GAP) if g > ORDINARY_GAP else g)
            mid = prev["end"] + g / 2
            # copy source up to the gap midpoint, then jump so the remaining gap half is shortened/extended
            a, b = int(cursor_src * SR), int(mid * SR)
            pieces.append(audio[a:b]); cursor_dst += (b - a) / SR
            delta = target - g
            if delta >= 0:
                pieces.append(np.zeros(int(delta * SR), np.float32)); cursor_dst += int(delta * SR) / SR
                cursor_src = mid
            else:
                cursor_src = mid - delta  # skip |delta| seconds of silence
        offset = cursor_dst - cursor_src
        new_words.append({"word": w["word"], "start": w["start"] + offset, "end": w["end"] + offset})
    pieces.append(audio[int(cursor_src * SR):int((words[-1]["end"] + 0.25) * SR)])
    pieces.append(np.zeros(int(0.4 * SR), np.float32))
    out = np.concatenate(pieces)

    tmp = OUT / "vo_paced_1x.wav"
    with wave.open(str(tmp), "wb") as wf:
        wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(SR)
        wf.writeframes(np.clip(out, -32768, 32767).astype("<i2").tobytes())
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(tmp), "-af", f"atempo={TEMPO}",
                    "-ar", str(SR), "-ac", "1", str(OUT / "vo_paced.wav")], check=True)
    for w in new_words:
        w["start"] = round(w["start"] / TEMPO, 3); w["end"] = round(w["end"] / TEMPO, 3)
    (OUT / "words_paced.json").write_text(json.dumps(new_words, indent=1))
    print(f"paced VO: {len(out)/SR/TEMPO:.2f}s, last word ends {new_words[-1]['end']:.2f}s")


if __name__ == "__main__":
    main()
