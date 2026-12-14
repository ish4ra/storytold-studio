#!/usr/bin/env python3
"""
STORYTOLD — The Man from Taured: narration assembler.

Takes the single continuous narration take (public/taured/audio/narration-raw.mp3),
splits it at its natural pauses into the 28 script phrases, and re-times it with
designed silences (holds after the key reveals), fitting the speech to end by
SPEECH_END_TARGET so the end card lands under 60s. Writes:
  public/taured/audio/narration.wav
  src/data/taured-timeline.json   (phrase + caption timings for the Remotion film)
"""
import json, subprocess
from pathlib import Path
import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[2]
AUD = ROOT / "public" / "taured" / "audio"
SR = 44100
LEAD = 0.30            # tiny breath of room tone before the first word
SPEECH_END_TARGET = 56.95
MAX_TEMPO = 1.06       # never rush the narrator more than ~6%

PHRASES = [
    ("The passport looked real.", 0.45),
    ("The country on it...", 0.45),
    ("did not exist.", 0.90),
    ("According to the story,", 0.20),
    ("it was July, nineteen fifty-four.", 0.45),
    ("A traveler landed in Tokyo.", 0.55),
    ("His passport was stamped from earlier visits.", 0.45),
    ("But it had been issued by a country called...", 0.55),
    ("Taured.", 0.95),
    ("No one had heard of it.", 0.45),
    ("So they handed him a map.", 0.50),
    ("He pointed between France and Spain.", 0.35),
    ("But the map said...", 0.45),
    ("Andorra.", 0.65),
    ("He'd never heard of it.", 0.40),
    ("His country,", 0.15),
    ("he insisted, was a thousand years old.", 0.60),
    ("That night,", 0.15),
    ("they held him in a hotel room.", 0.30),
    ("Guards at the only door.", 0.80),
    ("By morning, the legend says...", 0.55),
    ("the room was empty.", 1.20),
    ("His papers had vanished too.", 0.55),
    ("No record of him has ever been found.", 0.80),
    ("So...", 0.30),
    ("was he never there at all?", 0.55),
    ("Or did he simply...", 0.45),
    ("go home?", 0.0),
]

# On-screen subtitle groups (indices into PHRASES)
CAPTIONS = [[0], [1, 2], [3, 4], [5], [6], [7, 8], [9], [10], [11], [12, 13], [14], [15, 16],
            [17, 18], [19], [20, 21], [22], [23], [24, 25], [26, 27]]


def main():
    raw_wav = AUD / "narration-raw.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(AUD / "narration-raw.mp3"),
                    "-ac", "1", "-ar", str(SR), str(raw_wav)], check=True)
    y, sr = sf.read(raw_wav)
    hop = int(sr * 0.01)
    n = len(y) // hop
    db = 20 * np.log10(np.array([np.sqrt(np.mean(y[i*hop:(i+1)*hop]**2)) for i in range(n)]) + 1e-9)
    quiet = db < db.max() - 40
    segs, i, start = [], 0, None
    while i < n:
        if quiet[i]:
            j = i
            while j < n and quiet[j]:
                j += 1
            if (j - i) * 0.01 >= 0.15:
                if start is not None:
                    segs.append((start, i * 0.01))
                start = None
            elif start is None:
                start = i * 0.01
            i = j
        else:
            if start is None:
                start = i * 0.01
            i += 1
    if start is not None:
        segs.append((start, n * 0.01))
    assert len(segs) == len(PHRASES), f"expected {len(PHRASES)} phrases, found {len(segs)}: {segs}"

    pad_in, pad_out = 0.03, 0.06
    clips = []
    for (a, b) in segs:
        a = max(0.0, a - pad_in); b = min(len(y) / sr, b + pad_out)
        c = y[int(a*sr):int(b*sr)].copy()
        f = int(0.008 * sr)
        c[:f] *= np.linspace(0, 1, f); c[-f:] *= np.linspace(1, 0, f)
        clips.append(c)

    speech = sum(len(c) for c in clips) / sr
    gaps = sum(g for _, g in PHRASES)
    natural_end = LEAD + speech + gaps
    tempo = min(MAX_TEMPO, max(1.0, speech / max(0.1, SPEECH_END_TARGET - gaps - LEAD)))
    print(f"speech={speech:.2f}s gaps={gaps:.2f}s natural_end={natural_end:.2f}s tempo={tempo:.3f}")

    if tempo > 1.001:
        sped = []
        for k, c in enumerate(clips):
            tmp_in, tmp_out = AUD / f"_c{k}.wav", AUD / f"_c{k}_t.wav"
            sf.write(tmp_in, c, sr)
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(tmp_in), "-af", f"atempo={tempo:.4f}",
                            str(tmp_out)], check=True)
            sped.append(sf.read(tmp_out)[0]); tmp_in.unlink(); tmp_out.unlink()
        clips = sped

    out, t, phrase_t = [np.zeros(int(LEAD * sr))], LEAD, []
    for (text, gap), c in zip(PHRASES, clips):
        d = len(c) / sr
        phrase_t.append({"text": text, "start": round(t, 3), "end": round(t + d, 3)})
        out.append(c); t += d
        out.append(np.zeros(int(gap * sr))); t += gap
    full = np.concatenate(out)
    full = full / (np.max(np.abs(full)) + 1e-9) * 0.89
    sf.write(AUD / "narration.wav", full, sr, subtype="PCM_16")

    caps = []
    for grp in CAPTIONS:
        caps.append({"text": " ".join(phrase_t[k]["text"] for k in grp),
                     "start": phrase_t[grp[0]]["start"], "end": phrase_t[grp[-1]]["end"]})
    tl = {"narrationSrc": "taured/audio/narration.wav", "speechEnd": round(phrase_t[-1]["end"], 3),
          "tempo": round(tempo, 4), "phrases": phrase_t, "captions": caps}
    (ROOT / "src" / "data" / "taured-timeline.json").write_text(json.dumps(tl, indent=2) + "\n")
    for k, p in enumerate(phrase_t):
        print(f"{k:2d} {p['start']:6.2f}-{p['end']:6.2f}  {p['text']}")


if __name__ == "__main__":
    main()
