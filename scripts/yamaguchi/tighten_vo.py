#!/usr/bin/env python3
"""Re-pace the Yamaguchi voiceover: compress ordinary breaths, lengthen dramatic beats,
George reads slowly already, so no tempo change (TEMPO 1.0); the piece lands near 88 s.

in : out/yamaguchi/vo.wav, out/yamaguchi/vo_words.json
out: out/yamaguchi/vo_paced.wav (48 kHz mono), out/yamaguchi/words_paced.json
"""
import json
import subprocess
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "out/yamaguchi"
SR = 48000
ORDINARY_GAP = 0.45          # target for normal sentence breaths
TEMPO = 1.0                  # atempo (pitch preserved); 1.0 = untouched
# Dramatic beats: gap BEFORE this word (keyed by (previous word, word))
BEATS = {
    ("trip.", "At"): 0.55,             # date card -> the morning walk
    ("down.", "Then..."): 0.85,        # parachutes ... (silence) ... flash
    ("Then...", "a"): 0.70,            # held breath before "a flash"
    ("flare.\"", "He"): 0.80,          # deafening silence / ear-ringing after the flash
    ("smoke.", "After"): 0.75,         # ash -> night
    ("Nagasaki.", "August"): 0.95,     # train -> NAGASAKI date card
    ("city?\"", "11:02"): 1.10,        # near-silence before the second flash
    ("moment...", "the"): 0.55,
    ("white.", "The"): 0.75,           # flash
    ("survives.", "Again."): 0.55,
    ("Again.", "He"): 0.95,            # aftermath
    ("peace.", "He"): 0.80,            # closing line
    ("twice.", "Will"): 0.70,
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
