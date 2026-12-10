#!/usr/bin/env python3
"""Tacoma Narrows Short — original procedural SFX + copyright-free music + final mix.

Everything is synthesized with NumPy (no samples, no third-party audio):
  wind-howl, steel-groan, concrete-crack, cable-snap, water-crash  (new)
  impact-boom, whoosh, riser, heartbeat                            (existing sfx_generator)
  storm-catastrophe score                                          (existing music_library)
Usage: tacoma_audio.py <work_dir>   (expects <work_dir>/audio/narration.mp3 + words.json)
"""
from __future__ import annotations

import json
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import music_library  # noqa: E402
import sfx_generator  # noqa: E402

SR = 44100
rng = np.random.default_rng(1940)
TOTAL = 52.0


# --------------------------------------------------------------------------- helpers
def fft_filter(x, lo=None, hi=None):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    m = np.ones_like(f)
    if lo:
        m *= 1 / (1 + (lo / np.maximum(f, 1e-3)) ** 4)
    if hi:
        m *= 1 / (1 + (f / hi) ** 4)
    return np.fft.irfft(X * m, len(x)).astype(np.float32)


def smooth_noise(n, hz):
    """Slow random control signal in 0..1."""
    k = max(int(n / SR * hz) + 3, 4)
    pts = rng.random(k)
    return np.interp(np.linspace(0, k - 1, n), np.arange(k), pts).astype(np.float32)


def norm(x, peak=0.9):
    return x / max(float(np.max(np.abs(x))), 1e-6) * peak


def stereo(x, width=0.015):
    d = int(SR * width)
    return np.stack([x, np.roll(x, d) * 0.97], axis=1)


# --------------------------------------------------------------------------- new SFX
def wind_howl(dur=TOTAL):
    n = int(SR * dur)
    t = np.arange(n) / SR
    base = rng.normal(0, 1, n).astype(np.float32)
    body = fft_filter(base, 180, 1400) * (0.35 + 0.65 * smooth_noise(n, 0.35))
    whistle = np.zeros(n, np.float32)
    for f0, a in ((430, 0.5), (690, 0.35), (1020, 0.2)):
        drift = f0 * (1 + 0.08 * (smooth_noise(n, 0.6) - 0.5))
        ph = 2 * np.pi * np.cumsum(drift) / SR
        whistle += a * np.sin(ph) * smooth_noise(n, 0.5) ** 2
    gust = 0.55 + 0.45 * smooth_noise(n, 0.25)
    sig = (body * 0.9 + whistle * 0.25 * fft_filter(base, 300, 2000)) * gust
    sig *= np.minimum(1, t / 0.4) * np.minimum(1, (dur - t) / 1.5)
    return norm(sig, 0.8)


def steel_groan(dur=1.9):
    n = int(SR * dur)
    t = np.arange(n) / SR
    f = 62 + 22 * np.sin(2 * np.pi * 0.55 * t) * np.exp(-t * 0.6) + 18 * smooth_noise(n, 3)
    ph = 2 * np.pi * np.cumsum(f) / SR
    saw = sum(np.sin(h * ph) / h ** 0.8 for h in range(1, 14))
    trem = 0.65 + 0.35 * np.sin(2 * np.pi * (7 + 3 * smooth_noise(n, 2)) * t)
    sig = fft_filter(saw.astype(np.float32), 40, 1700) * trem
    sig += 0.08 * fft_filter(rng.normal(0, 1, n).astype(np.float32), 600, 3500) * trem
    sig *= np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 0.7
    return norm(sig, 0.85)


def concrete_crack(dur=0.7):
    n = int(SR * dur)
    t = np.arange(n) / SR
    sig = fft_filter(rng.normal(0, 1, n).astype(np.float32), 700, 9000) * np.exp(-t * 14)
    for c in (0.0, 0.07, 0.15, 0.26):
        i = int(c * SR)
        sig[i:i + 300] += rng.normal(0, 1.4, 300) * np.exp(-np.arange(300) / 60)
    sig += 0.5 * fft_filter(rng.normal(0, 1, n).astype(np.float32), 60, 400) * np.exp(-t * 9)
    return norm(sig, 0.9)


def cable_snap(dur=1.1):
    n = int(SR * dur)
    t = np.arange(n) / SR
    click = rng.normal(0, 1, n).astype(np.float32) * np.exp(-t * 400)
    ring = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * d)
               for f, a, d in ((930, 0.6, 7), (1430, 0.5, 9), (2210, 0.35, 12), (3170, 0.2, 16)))
    whip = fft_filter(rng.normal(0, 1, n).astype(np.float32), 1500, 9000) * np.exp(-t * 35)
    thump = np.sin(2 * np.pi * (70 * np.exp(-t * 6) + 38) * t) * np.exp(-t * 7)
    return norm(click * 1.2 + ring * 0.6 + whip * 0.9 + thump * 0.9, 0.9)


def water_crash(dur=2.6):
    n = int(SR * dur)
    t = np.arange(n) / SR
    env = (1 - np.exp(-t * 30)) * np.exp(-t * 1.5)
    spray = fft_filter(rng.normal(0, 1, n).astype(np.float32), 400, 8000) * env
    roar = fft_filter(rng.normal(0, 1, n).astype(np.float32), 60, 900) * env * 1.3
    thump = np.sin(2 * np.pi * (80 * np.exp(-t * 5) + 28) * t) * np.exp(-t * 4)
    return norm(spray * 0.8 + roar + thump * 1.1, 0.95)


# --------------------------------------------------------------------------- mixing
def load_wav(path):
    with wave.open(str(path)) as w:
        ch, raw = w.getnchannels(), w.readframes(w.getnframes())
    a = np.frombuffer(raw, "<i2").astype(np.float32) / 32768
    return a.reshape(-1, ch) if ch > 1 else np.stack([a, a], 1)


def place(mix, clip, at, vol=1.0, dur=None):
    if clip.ndim == 1:
        clip = stereo(clip)
    if dur:
        clip = clip[: int(dur * SR)]
    i = int(at * SR)
    j = min(i + len(clip), len(mix))
    if i < len(mix):
        mix[i:j] += clip[: j - i] * vol


def main(work: Path):
    audio = work / "audio"
    words = json.load(open(audio / "words.json"))
    sfx_generator.generate_all_sfx()
    sd = sfx_generator.SFX_DIR
    old = {k: load_wav(sd / f"{k}.wav") for k in ("impact-boom", "whoosh", "riser", "heartbeat", "water-splash")}

    # music bed (copyright-free procedural score)
    mus_path = audio / "music.wav"
    music_library.synthesize_music_preset("storm-catastrophe", mus_path, TOTAL + 1)
    music = load_wav(mus_path)[: int(TOTAL * SR)]
    if len(music) < int(TOTAL * SR):
        music = np.pad(music, ((0, int(TOTAL * SR) - len(music)), (0, 0)))

    # narration -> wav
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(audio / "narration.mp3"), "-ar", str(SR), "-ac", "2",
                    str(audio / "narration.wav")], check=True)
    vo = load_wav(audio / "narration.wav")

    N = int(TOTAL * SR)
    mix = np.zeros((N, 2), np.float32)

    # ducking envelope from word spans (1 = voice active)
    duck = np.zeros(N, np.float32)
    for w in words:
        duck[int(w["s"] * SR): int(w["e"] * SR)] = 1
    k = int(0.28 * SR)
    duck = np.convolve(duck, np.ones(k) / k, mode="same")
    music_gain = 0.34 - 0.20 * duck
    # dramatic near-silence on "Tubby was the only casualty"
    cas = [w for w in words if w["w"].startswith("casualty")][0]
    i0, i1 = int((cas["e"] - 2.3) * SR), int((cas["e"] + 0.3) * SR)
    music_gain[i0:i1] *= 0.45
    music *= music_gain[:, None]
    fade = np.minimum(1, (TOTAL - np.arange(N) / SR) / 1.2)
    music *= fade[:, None]
    mix += music

    # wind bed + one-shots (times from the edit plan / word timings)
    def t_of(prefix, nth=0):
        return [w for w in words if w["w"].lower().startswith(prefix)][nth]["s"]

    wind = stereo(wind_howl(TOTAL))
    wind_gain = np.full(N, 0.16, np.float32)
    wind_gain[: int(4.3 * SR)] = 0.30                        # hook: loud wind
    wind_gain[int(7.8 * SR): int(10.5 * SR)] = 0.22
    wind_gain *= (1 - 0.35 * duck)
    mix += wind[:N] * wind_gain[:, None]

    groan, crack, snap, crash = (stereo(steel_groan()), stereo(concrete_crack()),
                                 stereo(cable_snap()), stereo(water_crash()))
    place(mix, old["impact-boom"], 0.0, 1.0)                              # frame-0 bass impact
    place(mix, groan, 0.9, 0.55)
    place(mix, groan, 7.9, 0.45)
    place(mix, old["impact-boom"], t_of("forty-two"), 0.45)
    place(mix, groan, 19.3, 0.6)
    place(mix, old["impact-boom"], t_of("slammed"), 0.55)
    place(mix, crack, t_of("cracking"), 0.7)
    place(mix, crack, t_of("cracking") + 0.55, 0.45)
    place(mix, groan, 29.9, 0.4)
    place(mix, snap, 36.45, 0.85)
    place(mix, old["riser"], 33.3, 0.5, dur=3.2)
    place(mix, crash, 38.5, 0.85)
    place(mix, old["water-splash"], 39.3, 0.45)
    place(mix, crash, 41.05, 0.6)
    for ct in (14.7, 19.0):
        place(mix, old["heartbeat"], ct, 0.0)
    hb = old["heartbeat"]
    step = 0.95
    for s in np.arange(23.8, 34.2, step):
        place(mix, hb, float(s), 0.34)
    for at in (4.3, 7.8, 10.5, 14.6, 21.1, 26.3, 29.4, 42.2, 44.0, 48.0):
        place(mix, old["whoosh"], at - 0.08, 0.28)
    place(mix, old["impact-boom"], 48.1, 0.35)

    # voice on top
    vo_full = np.zeros_like(mix)
    vo_full[: min(len(vo), N)] = vo[:N] * 1.0
    mix += vo_full * 1.15

    peak = float(np.max(np.abs(mix)))
    mix = mix / max(peak, 1.0) * 0.95
    out = audio / "mix_raw.wav"
    with wave.open(str(out), "wb") as wf:
        wf.setnchannels(2); wf.setsampwidth(2); wf.setframerate(SR)
        wf.writeframes((np.clip(mix, -1, 1) * 32767).astype("<i2").tobytes())
    # master: -14 LUFS, true-peak safe
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(out), "-af",
                    "loudnorm=I=-14:TP=-1.5:LRA=9", "-ar", "48000", str(audio / "mix_master.wav")], check=True)
    print("wrote", audio / "mix_master.wav")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
