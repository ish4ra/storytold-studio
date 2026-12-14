#!/usr/bin/env python3
"""
STORYTOLD — The Man from Taured: bespoke score + sound design + final mix.

100% locally synthesised score (zero Content-ID risk) composed to the narration
timeline in src/data/taured-timeline.json, layered with two recorded-style SFX
beds (Higgsfield Mirelo) and procedural foley, ducked under the narrator and
loudness-normalised for TikTok / Shorts (-14 LUFS, -1.5 dBTP).

Writes public/taured/audio/mix.wav (the only audio track the film plays).
"""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[2]
AUD = ROOT / "public" / "taured" / "audio"
SR = 44100
TOTAL = 59.8
rng = np.random.default_rng(1954)

N = int(TOTAL * SR)
music = np.zeros((N, 2), np.float32)
sfx = np.zeros((N, 2), np.float32)

# Note frequencies
D1, A1, D2, A2, D3, E3, F3, Gs3, A3 = 36.71, 55.0, 73.42, 110.0, 146.83, 164.81, 174.61, 207.65, 220.0
C4, D4, E4, F4, Gs4, A4 = 261.63, 293.66, 329.63, 349.23, 415.30, 440.0
D5, E5, F5, A5 = 587.33, 659.25, 698.46, 880.0


def t_axis(n):
    return np.arange(n, dtype=np.float32) / SR


def place(buf, sig, at, gain=1.0, pan=0.0):
    """Add mono or stereo signal into buf at time `at` (s) with constant-power pan."""
    i = int(at * SR)
    if i >= len(buf):
        return
    if sig.ndim == 1:
        l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        sig = np.stack([sig * l, sig * r], 1)
    n = min(len(sig), len(buf) - i)
    buf[i:i + n] += sig[:n] * gain


def onepole_lp(x, fc):
    a = np.exp(-2 * np.pi * fc / SR)
    y = np.empty_like(x)
    acc = 0.0
    for k in range(len(x)):  # small signals only
        acc = (1 - a) * x[k] + a * acc
        y[k] = acc
    return y


def fft_lp(x, fc, order=2):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / np.sqrt(1 + (f / fc) ** (2 * order))
    return np.fft.irfft(X, len(x)).astype(np.float32)


def fft_bp(x, lo, hi):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1)) ** 4) / np.sqrt(1 + (f / hi) ** 4)
    return np.fft.irfft(X, len(x)).astype(np.float32)


def env_adsr(n, a, r, hold_curve=1.0):
    e = np.ones(n, np.float32)
    na, nr = max(1, int(a * SR)), max(1, int(r * SR))
    e[:na] = np.linspace(0, 1, na) ** 1.6
    e[-nr:] *= np.linspace(1, 0, nr) ** 1.4
    return e


# ---------------------------------------------------------------- instruments
def pad(freqs, dur, a=1.2, r=1.6, bright=900, detune=0.004, lfo=0.09):
    n = int(dur * SR)
    t = t_axis(n)
    out = np.zeros((n, 2), np.float32)
    for k, f in enumerate(freqs):
        for side, d in ((0, -detune), (1, detune)):
            ph = rng.uniform(0, 2 * np.pi)
            ff = f * (1 + d * (1 + 0.3 * k))
            w = 2 * ((ff * t + ph / (2 * np.pi)) % 1.0) - 1  # saw
            w = 0.55 * w + 0.45 * np.sin(2 * np.pi * ff * t + ph)
            out[:, side] += w / (1 + 0.35 * k)
    for s in range(2):
        out[:, s] = fft_lp(out[:, s], bright)
    trem = 1 + 0.12 * np.sin(2 * np.pi * lfo * t + 1.3)
    out *= (env_adsr(n, a, r) * trem)[:, None]
    return out / (len(freqs) * 0.9)


def piano(f, dur=4.5, vel=1.0):
    n = int(dur * SR)
    t = t_axis(n)
    sig = np.zeros(n, np.float32)
    for h, amp in enumerate([1.0, 0.42, 0.22, 0.12, 0.07, 0.04], start=1):
        fh = f * h * (1 + 0.0004 * h * h)
        sig += amp * np.sin(2 * np.pi * fh * t) * np.exp(-t * (1.1 + 0.9 * h))
    att = np.minimum(1, t / 0.004)
    hammer = fft_bp(rng.standard_normal(n).astype(np.float32), 1500, 6000) * np.exp(-t * 90) * 0.05
    return (sig * att + hammer) * vel * 0.5


def glass(f, dur):
    n = int(dur * SR)
    t = t_axis(n)
    vib = 1 + 0.003 * np.sin(2 * np.pi * 4.6 * t)
    s = np.sin(2 * np.pi * f * vib * t) + 0.25 * np.sin(2 * np.pi * 2 * f * t) + 0.08 * np.sin(2 * np.pi * 3.01 * f * t)
    return s * env_adsr(n, 1.4, 2.0) * 0.22


def boom(dur=2.6, f0=62, f1=34, vel=1.0):
    n = int(dur * SR)
    t = t_axis(n)
    f = f1 + (f0 - f1) * np.exp(-t * 3)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * np.exp(-t * 1.7)
    s += fft_lp(rng.standard_normal(n).astype(np.float32), 180) * np.exp(-t * 9) * 0.6
    return s * np.minimum(1, t / 0.006) * vel * 0.8


def tick(vel=1.0, tone=2400):
    n = int(0.09 * SR)
    t = t_axis(n)
    s = fft_bp(rng.standard_normal(n).astype(np.float32), tone * 0.6, tone * 1.6) * np.exp(-t * 140)
    s += 0.4 * np.sin(2 * np.pi * tone * 0.5 * t) * np.exp(-t * 90)
    return s * vel * 0.35


def heartbeat_pulse(vel=1.0):
    n = int(0.5 * SR)
    t = t_axis(n)
    s = np.sin(2 * np.pi * 48 * t) * np.exp(-t * 11) + 0.6 * np.sin(2 * np.pi * 44 * (t - 0.17)) * np.exp(-np.maximum(t - 0.17, 0) * 12) * (t > 0.17)
    return s * vel * 0.5


def noise_bed(dur, lo, hi, a=1.0, r=1.0, gain=1.0, swell_hz=0.0):
    n = int(dur * SR)
    t = t_axis(n)
    st = np.stack([fft_bp(rng.standard_normal(n).astype(np.float32), lo, hi) for _ in range(2)], 1)
    e = env_adsr(n, a, r)
    if swell_hz:
        e *= 0.65 + 0.35 * np.sin(2 * np.pi * swell_hz * t - 1.5)
    return st * e[:, None] * gain


def paper_rustle(dur=0.7, vel=1.0):
    n = int(dur * SR)
    t = t_axis(n)
    s = fft_bp(rng.standard_normal(n).astype(np.float32), 900, 7000)
    grains = (rng.random(n) < 0.004).astype(np.float32)
    grains = np.convolve(grains, np.exp(-np.arange(400) / 60), "same")
    return s * (0.25 + grains) * np.sin(np.pi * t / dur) ** 0.7 * vel * 0.18


def hum(dur, gain=1.0):
    n = int(dur * SR)
    t = t_axis(n)
    s = sum(np.sin(2 * np.pi * 100 * h * t) / h ** 1.3 for h in range(1, 7))
    flick = np.ones(n, np.float32)
    k = int(2.2 * SR)  # one faint flicker, matching the corridor bulb
    flick[k:k + int(0.12 * SR)] *= 0.35
    return s * env_adsr(n, 0.8, 0.8) * flick * gain * 0.05


def reverb(x, secs=3.2, mix=0.32, damp=4500):
    n = int(secs * SR)
    t = t_axis(n)
    out = np.empty_like(x)
    for s in range(2):
        ir = rng.standard_normal(n).astype(np.float32) * np.exp(-t * (6.9 / secs))
        ir = fft_lp(ir, damp)
        ir[: int(0.012 * SR)] = 0
        ir /= np.sqrt(np.sum(ir ** 2)) + 1e-9
        L = len(x) + n
        y = np.fft.irfft(np.fft.rfft(x[:, s], L) * np.fft.rfft(ir, L), L)[: len(x)]
        out[:, s] = (1 - mix) * x[:, s] + mix * y * 0.9
    return out


def load_sfx(name, tempo=1.0):
    p = AUD / name
    tmp = AUD / "_tmp_sfx.wav"
    af = f"atempo={tempo}" if tempo != 1.0 else "anull"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(p), "-af", af, "-ac", "2", "-ar", str(SR), str(tmp)], check=True)
    d, _ = sf.read(tmp, dtype="float32")
    tmp.unlink()
    return d


def fade(sig, a, r):
    n = len(sig)
    e = env_adsr(n, a, r)
    return sig * (e[:, None] if sig.ndim == 2 else e)


# ---------------------------------------------------------------- timeline
tl = json.loads((ROOT / "src" / "data" / "taured-timeline.json").read_text())
P = {p["text"]: p for p in tl["phrases"]}
ph = tl["phrases"]
T_EXIST_END = ph[2]["end"]          # "did not exist."
T_STORY = ph[3]["start"]            # "According to the story"
T_CUSTOMS = ph[6]["start"]
T_TAURED = ph[8]["start"]
T_OFFICE = ph[9]["start"]
T_MAP = ph[11]["start"]
T_ANDORRA = ph[13]["start"]
T_PORTRAIT = ph[15]["start"]
T_NIGHT = ph[17]["start"]
T_MORNING = ph[20]["start"]
T_EMPTY = ph[21]["start"]
T_PAPERS = ph[22]["start"]
T_RECORD = ph[23]["start"]
T_SO = ph[24]["start"]
T_HOME_END = ph[27]["end"]

# ---- Hook (0 – 5.8): passport foley, soft low impact, lone piano, drone that collapses
place(sfx, fade(load_sfx("sfx-passport-foley.mp3"), 0.01, 0.4), 0.0, 0.9)
place(music, boom(vel=0.55), 0.0)
place(music, pad([D2, A2, D3], T_EXIST_END + 0.6, a=0.35, r=0.7, bright=520), 0.0, 0.55)
place(music, piano(D5, vel=0.55), 0.06, pan=0.2)
place(music, piano(F5, vel=0.42), ph[1]["start"] + 0.02, pan=-0.15)
# "did not exist" — a dissonant swell that is cut, leaving only the room
place(music, pad([D3, Gs3, A3, D4], T_EXIST_END - ph[2]["start"] + 0.5, a=0.9, r=0.35, bright=1400), ph[2]["start"] - 0.25, 0.42)
place(music, piano(Gs4, vel=0.35), ph[2]["start"] + 0.05, pan=0.3)

# ---- Haneda 1954 (5.8 – 13.2): rain + propellers wind down, drone returns, sparse motif
place(sfx, fade(load_sfx("sfx-propeller-rain.mp3", tempo=0.84), 0.5, 1.6), T_STORY - 0.25, 0.55)
place(sfx, noise_bed(T_CUSTOMS - T_STORY + 1.0, 2500, 9000, a=1.0, r=1.2, gain=0.05), T_STORY)  # light rain hiss tail
place(music, pad([D2, A2, F3], 22.0, a=2.0, r=2.5, bright=650), T_STORY - 0.1, 0.45)
for k, (f, dt) in enumerate([(A4, 0.6), (F4, 2.9), (E4, 5.2)]):
    place(music, piano(f, vel=0.36), T_STORY + dt, pan=0.25 - 0.2 * k)

# ---- Customs & the office (13.2 – 24.7): a wall clock ticks; "Taured" lands with a low hit
for k in range(int((T_MAP - T_CUSTOMS) / 1.0)):
    tt = T_CUSTOMS + 0.3 + k * 1.0
    place(sfx, tick(vel=0.55 if k % 2 == 0 else 0.42, tone=2300 if k % 2 == 0 else 2050), tt, pan=0.45)
place(sfx, paper_rustle(0.6, 1.0), T_CUSTOMS + 0.15, pan=-0.2)
place(music, pad([C4, E4], 6.0, a=2.0, r=2.0, bright=1100), T_CUSTOMS + 0.5, 0.25)
place(music, boom(vel=0.5, f0=55, f1=30), T_TAURED - 0.02)
place(music, glass(Gs4, 3.2), T_TAURED - 0.1, 0.9)
place(music, glass(A4, 3.0), T_TAURED + 0.2, 0.5)
place(sfx, paper_rustle(0.9, 1.3), T_OFFICE + 1.6, pan=0.1)       # the map unfolds

# ---- The map (24.7 – 31.9): finger on paper, a slow pulse begins, Andorra chord
place(sfx, paper_rustle(0.5, 0.9), T_MAP + 0.05, pan=-0.1)
place(music, pad([D2, A2, D3, F3], T_NIGHT - T_MAP + 1.0, a=1.5, r=1.6, bright=800), T_MAP, 0.42)
k = 0
tt = T_MAP + 2.4
while tt < T_NIGHT - 0.4:
    place(music, heartbeat_pulse(0.5 + 0.25 * min(1, k / 8)), tt)
    tt += 0.86 - 0.01 * min(k, 10)
    k += 1
for f in (D4, F4, A4, E5):
    place(music, piano(f, dur=5.0, vel=0.25), T_ANDORRA + 0.03 + 0.015 * (f > 400), pan=0.1)
place(music, glass(F5, T_NIGHT - T_PORTRAIT + 0.6), T_PORTRAIT - 0.3, 0.35)

# ---- Night corridor (36.2 – 41.4): darker drone, bulb hum, slower heavier clock
place(music, pad([D1, A1, D2, Gs3], T_MORNING - T_NIGHT + 1.0, a=0.8, r=1.4, bright=420), T_NIGHT - 0.2, 0.55)
place(sfx, hum(T_MORNING - T_NIGHT + 0.4, 0.8), T_NIGHT)
for k in range(int((T_MORNING - T_NIGHT) / 1.25)):
    place(sfx, tick(vel=0.6, tone=1700), T_NIGHT + 0.5 + k * 1.25, pan=-0.35)

# ---- Morning: the room is empty (41.4 – 46.4): music thins to nothing, air + a lone glass tone
place(sfx, noise_bed(6.0, 200, 1400, a=1.6, r=2.2, gain=0.10, swell_hz=0.22), T_MORNING - 0.2)  # curtain draft
place(music, glass(A5, 4.6), T_EMPTY - 0.15, 0.55)
place(music, glass(D5, 4.0), T_EMPTY + 0.6, 0.25)

# ---- Aftermath (46.4 – 51.7): sparse piano, archive dust
place(music, pad([D2, A2, F3, C4], T_SO - T_PAPERS + 0.6, a=1.8, r=1.2, bright=600), T_PAPERS - 0.2, 0.3)
place(music, piano(D4, vel=0.32), T_PAPERS + 0.1, pan=-0.2)
place(music, piano(F4, vel=0.28), T_RECORD + 0.2, pan=0.2)
place(sfx, paper_rustle(0.8, 0.7), T_RECORD + 1.2, pan=0.3)

# ---- The question (51.7 – end): unresolved chord, descending motif, one note left hanging
place(music, pad([D2, A2, E3, F3, Gs3, D4], TOTAL - T_SO + 0.2, a=2.2, r=2.4, bright=900), T_SO - 0.3, 0.5)
for f, dt in [(A4, 0.35), (F4, 1.6), (E4, 3.2)]:
    place(music, piano(f, vel=0.33), T_SO + dt, pan=0.15)
place(music, piano(E5, dur=6.0, vel=0.85), T_HOME_END + 0.08, pan=0.0)
place(music, glass(E5, TOTAL - T_HOME_END), T_HOME_END + 0.2, 0.45)

# room tone throughout (very low) so silence is never digital black
place(sfx, noise_bed(TOTAL, 60, 700, a=0.3, r=1.5, gain=0.018), 0.0)

# ---------------------------------------------------------------- mix
music = reverb(music, secs=3.6, mix=0.38)
sfx = reverb(sfx, secs=1.4, mix=0.14, damp=6000)

vo, vsr = sf.read(AUD / "narration.wav", dtype="float32")
assert vsr == SR
vo = np.pad(vo, (0, max(0, N - len(vo))))[:N]
# ducking envelope from the narration (smooth attack 60 ms / release 450 ms)
hop = int(0.01 * SR)
rms = np.sqrt(np.convolve(vo ** 2, np.ones(hop) / hop, "same"))
act = (rms > 0.02).astype(np.float32)
env = np.zeros_like(act)
a_up, a_dn = 1 - np.exp(-1 / (0.06 * SR)), 1 - np.exp(-1 / (0.45 * SR))
acc = 0.0
for i in range(0, N, 32):  # control-rate smoothing
    target = act[i]
    coef = a_up if target > acc else a_dn
    acc += (target - acc) * (1 - (1 - coef) ** 32)
    env[i:i + 32] = acc
duck_music = 1 - 0.42 * env
duck_sfx = 1 - 0.28 * env

mix = music * duck_music[:, None] * 0.55 + sfx * duck_sfx[:, None] * 0.9 + np.stack([vo, vo], 1) * 1.0
# gentle fade at very end
fo = int(1.2 * SR)
mix[-fo:] *= np.linspace(1, 0, fo)[:, None] ** 1.5
mix /= np.max(np.abs(mix)) + 1e-9
mix *= 0.9
sf.write(AUD / "_premix.wav", mix, SR, subtype="PCM_24")
sf.write(AUD / "music-sfx-stem.wav", (music * duck_music[:, None] * 0.55 + sfx * duck_sfx[:, None] * 0.9) * 0.9, SR, subtype="PCM_16")

subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(AUD / "_premix.wav"),
                "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", str(SR), "-c:a", "pcm_s16le", str(AUD / "mix.wav")], check=True)
(AUD / "_premix.wav").unlink()
print("wrote", AUD / "mix.wav", f"{TOTAL}s")
