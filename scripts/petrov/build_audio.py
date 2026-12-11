#!/usr/bin/env python3
"""Petrov 1983 — audio mix (48 kHz stereo) -> two-pass loudnorm to -14 LUFS / -1.0 dBTP.

Layers
  VO      Daniel (ElevenLabs), paced: out/petrov/vo_paced.wav
  Music   100% procedural, copyright-free (scripts/music_library.py), 3-part arc:
            radar-midnight   (calm watch)        0  -> alarm
            ticking-doomsday (crisis)            alarm -> "So Petrov makes his choice"
            near-silence     (decision & wait)   -> "He was right"
            valor-elegy      (aftermath/tribute) -> end
          ducked 20 dB under the voice, swelling a little in the gaps.
  SFX     procedural, peaking -12..-16 dBFS: Soviet klaxon, CRT hum bed, missile-count beeps,
          teletype, rotary-phone pickup, breathing, ticking clock, stamp thuds, sub-bass hits.
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
sys.path.insert(0, str(ROOT / "scripts/petrov"))
from edl import TOTAL, W  # noqa: E402
from music_library import synthesize_music_preset  # noqa: E402
from sfx_generator import generate_all_sfx  # noqa: E402

SR = 48000
P = ROOT / "out/petrov"
N = int(TOTAL * SR)
rng = np.random.default_rng(1983)


def db(x: float) -> float:
    return 10 ** (x / 20)


def load_wav(path: Path) -> np.ndarray:
    """Any audio -> float32 stereo @48k via ffmpeg."""
    tmp = P / "tmp_load.wav"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(path), "-ac", "2", "-ar", str(SR), "-c:a", "pcm_s16le", str(tmp)], check=True)
    with wave.open(str(tmp)) as wf:
        a = np.frombuffer(wf.readframes(wf.getnframes()), "<i2").astype(np.float32).reshape(-1, 2) / 32768
    tmp.unlink()
    return a


def place(bus: np.ndarray, sig: np.ndarray, t: float, peak_db: float | None = None, gain: float = 1.0) -> None:
    if sig.ndim == 1:
        sig = np.stack([sig, sig], 1)
    if peak_db is not None:
        sig = sig / (np.max(np.abs(sig)) + 1e-9) * db(peak_db)
    sig = sig * gain
    i = int(t * SR)
    if i >= len(bus):
        return
    j = min(len(bus), i + len(sig))
    bus[i:j] += sig[: j - i]


def env(n: int, a: float, r: float) -> np.ndarray:
    e = np.ones(n, np.float32)
    na, nr = int(a * SR), int(r * SR)
    if na:
        e[:na] = np.linspace(0, 1, na)
    if nr:
        e[-nr:] *= np.linspace(1, 0, nr)
    return e


def lp(x: np.ndarray, k: int) -> np.ndarray:
    return np.convolve(x, np.ones(k) / k, mode="same").astype(np.float32)


# ---------------------------------------------------------------- procedural SFX
def klaxon(dur: float) -> np.ndarray:
    """Two-tone Soviet facility alarm: alternating ~560/420 Hz buzzy horn, 0.42 s per tone."""
    t = np.arange(int(dur * SR)) / SR
    f = np.where((t // 0.42) % 2 == 0, 560.0, 420.0)
    ph = 2 * np.pi * np.cumsum(f) / SR
    horn = np.tanh(2.6 * (np.sin(ph) + 0.5 * np.sin(2 * ph) + 0.3 * np.sin(3 * ph)))
    horn = lp(horn, 6) * env(len(t), 0.03, 0.4)
    # concrete-corridor slap echo
    out = horn.copy()
    for dly, g in ((0.11, 0.45), (0.23, 0.25), (0.37, 0.12)):
        k = int(dly * SR)
        out[k:] += horn[:-k] * g
    left, right = out, np.roll(out, int(0.006 * SR))
    return np.stack([left, right * 0.92], 1)


def crt_hum(dur: float) -> np.ndarray:
    t = np.arange(int(dur * SR)) / SR
    hum = 0.6 * np.sin(2 * np.pi * 50 * t) + 0.3 * np.sin(2 * np.pi * 100 * t) + 0.18 * np.sin(2 * np.pi * 150 * t)
    whine = 0.035 * np.sin(2 * np.pi * 15625 * t)  # line-output transformer
    hiss = lp(rng.normal(0, 0.05, len(t)).astype(np.float32), 3)
    sig = (hum * (1 + 0.04 * np.sin(2 * np.pi * 0.3 * t)) + whine + hiss) * env(len(t), 1.0, 1.5)
    return np.stack([sig, sig * 0.97], 1)


def sub_hit(dur: float = 1.6) -> np.ndarray:
    t = np.arange(int(dur * SR)) / SR
    f = 70 * np.exp(-t * 3.5) + 32
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.2) * np.clip(t / 0.006, 0, 1)
    click = lp(rng.normal(0, 1, len(t)).astype(np.float32), 20) * np.exp(-t * 40) * 0.4
    return np.tanh(1.6 * (s + click)).astype(np.float32)


def teletype(dur: float) -> np.ndarray:
    n = int(dur * SR)
    out = np.zeros(n, np.float32)
    t = 0.0
    while t < dur - 0.05:
        k = int(t * SR)
        L = int(0.025 * SR)
        tt = np.arange(L) / SR
        click = rng.normal(0, 1, L) * np.exp(-tt * 260) + 0.6 * np.sin(2 * np.pi * 2300 * tt) * np.exp(-tt * 180)
        out[k:k + L] += click[: n - k] * rng.uniform(0.6, 1.0)
        t += rng.uniform(0.045, 0.085)
    return out


def rotary_pickup() -> np.ndarray:
    n = int(0.6 * SR); t = np.arange(n) / SR
    clack = rng.normal(0, 1, n) * np.exp(-t * 90) * 0.8 + np.sin(2 * np.pi * 180 * t) * np.exp(-t * 30) * 0.6
    bell = 0.12 * np.sin(2 * np.pi * 1850 * t) * np.exp(-t * 14)  # tiny sympathetic bell ting
    second = np.zeros(n); k = int(0.09 * SR)
    second[k:] = clack[: n - k] * 0.5
    return (clack + second + bell).astype(np.float32)


def breathing(dur: float, rate: float = 0.55) -> np.ndarray:
    """Tense breaths: band-limited noise in inhale/exhale envelopes."""
    n = int(dur * SR); t = np.arange(n) / SR
    noise = rng.normal(0, 1, n).astype(np.float32)
    band = lp(noise, 6) - lp(noise, 40)
    cyc = (t * rate) % 1.0
    e = np.where(cyc < 0.4, np.sin(np.pi * cyc / 0.4) ** 2 * 0.7, np.where(cyc < 0.9, np.sin(np.pi * (cyc - 0.4) / 0.5) ** 2, 0))
    return (band * e * env(n, 0.3, 0.5)).astype(np.float32)


def stamp_thud() -> np.ndarray:
    n = int(0.5 * SR); t = np.arange(n) / SR
    body = np.sin(2 * np.pi * (95 * np.exp(-t * 18) + 55) * t) * np.exp(-t * 16)
    slap = lp(rng.normal(0, 1, n).astype(np.float32), 4) * np.exp(-t * 60) * 0.7
    return np.tanh(1.5 * (body + slap)).astype(np.float32)


def radar_ping() -> np.ndarray:
    n = int(1.6 * SR); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * 1180 * t) * np.exp(-t * 3.0) * np.clip(t / 0.004, 0, 1)).astype(np.float32)


# ---------------------------------------------------------------- build
def main() -> None:
    P.mkdir(parents=True, exist_ok=True)
    words = json.loads((P / "words_paced.json").read_text())

    # --- VO
    vo = load_wav(P / "vo_paced.wav")
    vo = vo / np.max(np.abs(vo)) * db(-3.0)
    vo_bus = np.zeros((N, 2), np.float32); vo_bus[: min(N, len(vo))] = vo[:N]

    # --- speech activity -> duck envelope (attack 60 ms, release 350 ms)
    act = np.zeros(N, np.float32)
    for w in words:
        act[int(max(0, w["start"] - 0.08) * SR): int((w["end"] + 0.12) * SR)] = 1
    # merge short gaps (<0.45 s) so music doesn't pump between words
    k = int(0.45 * SR)
    act = (np.convolve(act, np.ones(k), "same") > 0).astype(np.float32)
    # attack/release follower at 1 kHz control rate, then upsampled
    CR = 1000
    ctl = act[:: SR // CR]
    sm = np.zeros_like(ctl); s = 0.0
    a_c, r_c = 1 - np.exp(-1 / (0.06 * CR)), 1 - np.exp(-1 / (0.35 * CR))
    for i, target in enumerate(ctl):
        s += (target - s) * (a_c if target > s else r_c)
        sm[i] = s
    smooth = np.interp(np.arange(N) / SR, np.arange(len(sm)) / CR, sm).astype(np.float32)
    # music level: -20 dB under VO while speaking, -11 dB in pauses (relative to VO peak reference)
    duck = db(-11) + (db(-20) - db(-11)) * smooth

    # --- music arc (procedural presets)
    t_alarm = W("alarm.", 1, 0.25)
    t_choice = W("So", 1, 0.3)
    t_right = W("He", 3, 0.2)
    sections = [("radar-midnight", 0.0, t_alarm + 0.4, 0.2, 0.5),
                ("ticking-doomsday", t_alarm - 0.2, t_choice + 0.6, 0.15, 1.1),
                ("valor-elegy", t_right, TOTAL, 1.8, 2.2)]
    music = np.zeros((N, 2), np.float32)
    for style, t0, t1, fin, fout in sections:
        wav = P / f"music_{style}.wav"
        if not wav.exists():
            synthesize_music_preset(style, wav, t1 - t0 + 1.0)
        m = load_wav(wav)[: int((t1 - t0) * SR)]
        rms = np.sqrt(np.mean(m ** 2)) + 1e-9
        m = m / rms * db(-15)            # loudness-match the presets (RMS)
        m *= env(len(m), fin, fout)[:, None]
        place(music, m, t0)
    music *= duck[:, None] * db(3.0)      # VO peak -3 dBFS reference -> music -20 dB under VO
    # near-silence over the decision and the wait: -40 dB bed until "He was right"
    gate = np.ones(N, np.float32)
    i0, i1 = int((t_choice + 0.6) * SR), int(t_right * SR)
    gate[i0:i1] = db(-40) / db(0)
    music *= gate[:, None]

    # --- SFX bus
    sfx = np.zeros((N, 2), np.float32)
    lib = generate_all_sfx()
    L = {k: load_wav(ROOT / "public" / v) for k, v in lib.items()}

    t_bunker = W("Serpukhov-15.")
    place(sfx, crt_hum(t_choice + 9.0 - t_bunker), t_bunker, peak_db=-22)   # low room-tone bed (quiet by design)
    for t in (0.0, t_alarm, W("START.", 1, 0.0), W("He", 3, 0.0), W("How", 1, 0.05)):
        place(sfx, sub_hit(), t, peak_db=-12 if t in (t_alarm,) else -13)
    place(sfx, klaxon(W("Then", 1) - t_alarm + 4.2), t_alarm + 0.05, peak_db=-12)
    for wd in ("One", "second.", "third.", "fourth.", "fifth."):
        place(sfx, L["alarm-beep"], W(wd, 1, 0.0), peak_db=-14)
    place(sfx, teletype(2.1), W("Weeks") + 0.1, peak_db=-16)
    tick = L["tick-tock"]
    place(sfx, tick[: int(1.3 * SR)], W("Just"), peak_db=-14)
    place(sfx, breathing(3.2), W("He", 1, 0.3), peak_db=-16)
    place(sfx, breathing(3.6, 0.45), t_choice, peak_db=-15)
    place(sfx, rotary_pickup(), W("choice.", 1, 0.0) + 0.15, peak_db=-13)
    place(sfx, teletype(1.9), W("He", 2, 0.0) + 0.35, peak_db=-16)
    wait = np.concatenate([tick] * 4)[: int((W("Nothing") - W("Then", 2) + 0.2) * SR)]
    place(sfx, wait * env(len(wait), 0.4, 0.6)[:, None], W("Then", 2), peak_db=-12)
    place(sfx, radar_ping(), W("Ground", 1, 0.0), peak_db=-16)
    place(sfx, L["static-burst"], W("The", 4), peak_db=-16)
    place(sfx, stamp_thud(), W("reprimanded", 1, 0.0), peak_db=-12)
    place(sfx, stamp_thud(), W("secret", 1, 0.0), peak_db=-12)

    mix = vo_bus + music + sfx
    pre = P / "mix_pre.wav"
    with wave.open(str(pre), "wb") as wf:
        wf.setnchannels(2); wf.setsampwidth(2); wf.setframerate(SR)
        wf.writeframes((np.clip(mix, -1, 1) * 32767).astype("<i2").tobytes())

    # --- two-pass EBU R128 loudnorm
    target = "I=-14:TP=-1.5:LRA=11"
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(pre), "-af", f"loudnorm={target}:print_format=json", "-f", "null", "-"],
                       capture_output=True, text=True)
    meas = json.loads(re.search(r"\{[^{}]+\}", r.stderr[r.stderr.rfind("[Parsed_loudnorm"):], re.S).group(0))
    af = (f"loudnorm={target}:measured_I={meas['input_i']}:measured_TP={meas['input_tp']}:measured_LRA={meas['input_lra']}"
          f":measured_thresh={meas['input_thresh']}:offset={meas['target_offset']}:linear=true:print_format=summary")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(pre), "-af", af, "-ar", str(SR), "-c:a", "pcm_s24le",
                    str(P / "mix_master.wav")], check=True)
    print(f"mix: {TOTAL:.2f}s, pre-norm I={meas['input_i']} LUFS TP={meas['input_tp']}")


if __name__ == "__main__":
    main()
