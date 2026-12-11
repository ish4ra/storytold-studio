#!/usr/bin/env python3
"""Yamaguchi 1945 — audio mix (48 kHz stereo) -> two-pass loudnorm to -14 LUFS / -1.0 dBTP.

Layers
  VO      George (ElevenLabs eleven_multilingual_v2), paced: out/yamaguchi/vo_paced.wav
  Music   100 % procedural, copyright-free (scripts/music_library.py), 5-part arc:
            unsolved-archive  1940s felt piano + vinyl   Hiroshima morning      0 -> "Then..."
            (silence + tinnitus after the flash)
            survival-tension  cello + heartbeat           ash / shelter / train  "He dives" -> "August 9th"
            mystery-pulse     investigative clock pulse   Nagasaki office        -> "11:02"
            near-silence      clock ticks only            11:02 card -> flash
            aftermath-rain    felt piano + rain           "And survives" -> "He saw"
            valor-elegy       memorial swell              closing line + end card
          ducked 20 dB under the voice, swelling a little in the gaps.
  SFX     procedural, peaking -12..-20 dBFS: cicadas, distant bomber drone, flash sub-hit + ear-ringing
          (deafening silence), muffled shockwave, ember crackle, shelter lantern, train clatter + steam,
          harbour horn, office clock, glass/paper burst, sub-bass hits.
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
sys.path.insert(0, str(ROOT / "scripts/yamaguchi"))
from edl import TOTAL, T, W  # noqa: E402
from music_library import synthesize_music_preset  # noqa: E402
from sfx_generator import generate_all_sfx  # noqa: E402

SR = 48000
P = ROOT / "out/yamaguchi"
N = int(TOTAL * SR)
rng = np.random.default_rng(1945)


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
    na, nr = min(n, int(a * SR)), min(n, int(r * SR))
    if na:
        e[:na] = np.linspace(0, 1, na)
    if nr:
        e[-nr:] *= np.linspace(1, 0, nr)
    return e


def lp(x: np.ndarray, k: int) -> np.ndarray:
    return np.convolve(x, np.ones(k) / k, mode="same").astype(np.float32)


def noise(n: int) -> np.ndarray:
    return rng.normal(0, 1, n).astype(np.float32)


# ---------------------------------------------------------------- procedural SFX
def cicadas(dur: float) -> np.ndarray:
    """Japanese summer cicada chorus: band-limited noise, fast 45-60 Hz buzz, slow swells; stereo-decorrelated."""
    n = int(dur * SR); t = np.arange(n) / SR
    out = []
    for ch in range(2):
        x = noise(n)
        band = lp(x, 2) - lp(x, 5)                           # ~4-9 kHz hiss
        buzz = 0.55 + 0.45 * np.sin(2 * np.pi * (52 + 6 * ch) * t) ** 2
        swell = 0.55 + 0.45 * np.sin(2 * np.pi * (0.11 + 0.03 * ch) * t + ch * 1.7)
        out.append(band * buzz * swell)
    return np.stack(out, 1) * env(n, 1.5, 0.05)[:, None]


def bomber_drone(dur: float) -> np.ndarray:
    """Distant four-engine drone: detuned low partials with slow beating, heavily low-passed, rising."""
    n = int(dur * SR); t = np.arange(n) / SR
    sig = np.zeros(n, np.float32)
    for f, a in ((54.0, 1.0), (56.3, 0.9), (108.6, 0.5), (112.4, 0.45), (163.0, 0.25), (217.0, 0.12)):
        sig += a * np.sign(np.sin(2 * np.pi * f * t)) * 0.4 + a * np.sin(2 * np.pi * f * t)
    sig = lp(lp(sig, 24), 24) + lp(noise(n), 60) * 0.4
    rise = np.linspace(0.35, 1.0, n) ** 1.5
    return (sig * rise * env(n, 2.0, 0.05)).astype(np.float32)


def sub_hit(dur: float = 2.2) -> np.ndarray:
    t = np.arange(int(dur * SR)) / SR
    f = 62 * np.exp(-t * 3.0) + 28
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.8) * np.clip(t / 0.006, 0, 1)
    return np.tanh(1.8 * s).astype(np.float32)


def tinnitus(dur: float, f: float = 4200.0) -> np.ndarray:
    n = int(dur * SR); t = np.arange(n) / SR
    s = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(2 * np.pi * (f * 1.004) * t)
    return (s * env(n, 0.04, dur * 0.7)).astype(np.float32)


def shockwave(dur: float) -> np.ndarray:
    """Muffled roar heard through ruptured eardrums: heavy low-passed noise, debris rumble."""
    n = int(dur * SR); t = np.arange(n) / SR
    roar = lp(lp(noise(n), 90), 90) * 6
    debris = lp(noise(n), 30) * (np.sin(2 * np.pi * 7 * t) > 0.6) * 0.6
    e = np.clip(t / 0.08, 0, 1) * np.exp(-t * 0.9)
    return (np.tanh((roar + debris) * 1.5) * e).astype(np.float32)


def embers(dur: float) -> np.ndarray:
    n = int(dur * SR); out = lp(noise(n), 200) * 0.6
    for _ in range(int(dur * 14)):
        k = int(rng.uniform(0, n - 600)); L = int(rng.uniform(80, 500))
        out[k:k + L] += noise(L) * np.exp(-np.arange(L) / (L / 5)) * rng.uniform(0.3, 1.0)
    return (out * env(n, 0.8, 1.0)).astype(np.float32)


def train(dur: float) -> np.ndarray:
    """Steam train interior: rumble bed + double clack every ~0.62 s + occasional steam hiss."""
    n = int(dur * SR); t = np.arange(n) / SR
    bed = lp(lp(noise(n), 40), 40) * 3 * (1 + 0.15 * np.sin(2 * np.pi * 1.6 * t))
    out = bed.copy()
    k = 0.0
    while k < dur - 0.2:
        for dly in (0.0, 0.13):
            i = int((k + dly) * SR); L = int(0.06 * SR)
            tt = np.arange(L) / SR
            out[i:i + L] += (noise(L) * np.exp(-tt * 90) + np.sin(2 * np.pi * 210 * tt) * np.exp(-tt * 60)) * 0.9
        k += 0.62
    hs = int(1.2 * SR) if dur > 2.5 else 0
    if hs:
        i = int(0.6 * SR)
        out[i:i + hs] += (lp(noise(hs), 2) - lp(noise(hs), 6)) * env(hs, 0.2, 0.7) * 0.5
    return (out * env(n, 0.4, 0.8)).astype(np.float32)


def ship_horn(dur: float = 2.6) -> np.ndarray:
    n = int(dur * SR); t = np.arange(n) / SR
    s = sum(a * np.sin(2 * np.pi * f * t) for f, a in ((110, 1.0), (220, 0.5), (330, 0.3), (440, 0.15)))
    return (lp(s, 8) * env(n, 0.25, 1.0)).astype(np.float32)


def harbour(dur: float) -> np.ndarray:
    n = int(dur * SR); t = np.arange(n) / SR
    return (lp(lp(noise(n), 60), 60) * 3 * (0.6 + 0.4 * np.sin(2 * np.pi * 0.25 * t)) * env(n, 0.6, 0.6)).astype(np.float32)


def room_tone(dur: float) -> np.ndarray:
    n = int(dur * SR)
    return (lp(lp(noise(n), 120), 120) * 4 * env(n, 0.5, 0.5)).astype(np.float32)


def glass_burst(dur: float = 1.6) -> np.ndarray:
    n = int(dur * SR); t = np.arange(n) / SR
    out = np.zeros(n, np.float32)
    for _ in range(40):
        k = int(abs(rng.normal(0, 0.18)) * SR); L = int(0.25 * SR)
        if k + L > n:
            continue
        tt = np.arange(L) / SR
        f = rng.uniform(2500, 7000)
        out[k:k + L] += np.sin(2 * np.pi * f * tt) * np.exp(-tt * rng.uniform(18, 40)) * rng.uniform(0.2, 0.7)
    out += (lp(noise(n), 2) - lp(noise(n), 8)) * np.exp(-t * 3.5) * 0.8      # paper flutter / air
    return out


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
    k = int(0.45 * SR)
    act = (np.convolve(act, np.ones(k), "same") > 0).astype(np.float32)
    CR = 1000
    ctl = act[:: SR // CR]
    sm = np.zeros_like(ctl); s = 0.0
    a_c, r_c = 1 - np.exp(-1 / (0.06 * CR)), 1 - np.exp(-1 / (0.35 * CR))
    for i, target in enumerate(ctl):
        s += (target - s) * (a_c if target > s else r_c)
        sm[i] = s
    smooth = np.interp(np.arange(N) / SR, np.arange(len(sm)) / CR, sm).astype(np.float32)
    duck = db(-11) + (db(-20) - db(-11)) * smooth   # -20 dB under VO, -11 dB in gaps

    # --- key times
    t_flash1 = T("flash.") - 0.08
    t_dive = W("He", 2)
    t_naga = W("August", 2)
    t_1102 = W("11:02")
    t_flash2 = T("white.")
    t_surv = W("And", 1)
    t_close = W("He", 7)

    # --- music arc
    sections = [("unsolved-archive", 0.0, W("Then...") + 0.3, 0.6, 0.9),
                ("survival-tension", t_dive + 0.4, t_naga + 0.6, 2.5, 1.0),
                ("mystery-pulse", t_naga - 0.2, t_1102 + 0.3, 1.2, 0.6),
                ("aftermath-rain", t_surv + 0.6, t_close + 1.0, 2.0, 1.8),
                ("valor-elegy", t_close - 0.6, TOTAL, 2.0, 2.5)]
    music = np.zeros((N, 2), np.float32)
    for style, t0, t1, fin, fout in sections:
        wav = P / f"music_{style}.wav"
        if not wav.exists():
            synthesize_music_preset(style, wav, t1 - t0 + 1.0)
        m = load_wav(wav)[: int((t1 - t0) * SR)]
        rms = np.sqrt(np.mean(m ** 2)) + 1e-9
        m = m / rms * db(-15)
        m *= env(len(m), fin, fout)[:, None]
        place(music, m, t0)
    music *= duck[:, None] * db(3.0)

    # --- SFX bus
    sfx = np.zeros((N, 2), np.float32)
    lib = generate_all_sfx()
    L = {k: load_wav(ROOT / "public" / v) for k, v in lib.items()}

    # Act 1: summer morning, the plane
    place(sfx, cicadas(t_flash1 - 0.0), 0.0, peak_db=-24)
    place(sfx, bomber_drone(t_flash1 - W("he", 1) + 0.6), W("he", 1) - 0.6, peak_db=-17)
    place(sfx, L["whoosh"], W("two") - 0.1, peak_db=-24)                      # parachutes open, far away
    # The flash: everything cuts, sub hit + ringing silence
    place(sfx, sub_hit(2.6), t_flash1, peak_db=-11)
    place(sfx, tinnitus(5.5), t_flash1 + 0.05, peak_db=-24)
    place(sfx, shockwave(4.2), t_dive - 0.2, peak_db=-13)
    place(sfx, L["impact-boom"], t_dive - 0.2, peak_db=-14)
    place(sfx, tinnitus(4.0, 3600), W("The", 1) + 0.3, peak_db=-28)        # ruptured eardrums
    place(sfx, embers(W("After") - W("the", 2) + 1.0), W("the", 2), peak_db=-20)
    # Act 3: shelter, train
    place(sfx, room_tone(W("he", 3) - W("After") + 0.5), W("After"), peak_db=-24)
    place(sfx, train(t_naga - W("he", 3) + 0.4), W("he", 3), peak_db=-15)
    # Act 4: Nagasaki harbour, office, the clock
    place(sfx, harbour(W("he", 4) - t_naga + 0.4), t_naga, peak_db=-22)
    place(sfx, ship_horn(), t_naga + 0.5, peak_db=-20)
    place(sfx, room_tone(t_flash2 - W("he", 4)), W("he", 4), peak_db=-26)
    tick = L["tick-tock"]
    ticks = np.concatenate([tick] * 8)[: int((t_flash2 - W("He", 3)) * SR)]
    tick_env = np.linspace(0.35, 1.0, len(ticks)) ** 2                    # clock grows louder toward 11:02
    place(sfx, ticks * tick_env[:, None], W("He", 3), peak_db=-15)
    place(sfx, sub_hit(1.8), t_1102 + 0.05, peak_db=-16)
    # Second flash
    place(sfx, sub_hit(3.0), t_flash2, peak_db=-10)
    place(sfx, glass_burst(), t_flash2 + 0.05, peak_db=-15)
    place(sfx, shockwave(3.0), t_flash2 + 0.6, peak_db=-15)
    place(sfx, tinnitus(4.5), t_flash2 + 0.1, peak_db=-25)
    # Hook + closing accents
    place(sfx, sub_hit(1.6), 0.0, peak_db=-16)
    place(sfx, L["heartbeat"], W("Again.") - 0.2, peak_db=-18)
    place(sfx, sub_hit(2.0), W("twice."), peak_db=-15)

    # deafening silence: music & ambience fully out from flash 1 until the dive, and around flash 2
    gate = np.ones(N, np.float32)
    for a, b in ((t_flash1, t_dive + 0.4), (t_1102 + 0.3, t_surv + 0.6)):
        gate[int(a * SR): int(b * SR)] = 0.0
    music *= gate[:, None]

    mix = vo_bus + music + sfx
    pre = P / "mix_pre.wav"
    with wave.open(str(pre), "wb") as wf:
        wf.setnchannels(2); wf.setsampwidth(2); wf.setframerate(SR)
        wf.writeframes((np.clip(mix, -1, 1) * 32767).astype("<i2").tobytes())

    # --- two-pass EBU R128 loudnorm (TP target -1.5 leaves headroom so AAC stays <= -1.0 dBTP)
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
