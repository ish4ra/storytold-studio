#!/usr/bin/env python3
"""
StoryTold Studio v4.0 — Procedural Copyright-Free Broadcast & ASMR SFX Generator
--------------------------------------------------------------------------------
Generates crisp, zero-copyright documentary, viral Shorts, and 3D Engineering /
Construction ASMR sound effects into `public/audio/sfx/*.wav` using pure NumPy
(44.1kHz stereo 16-bit WAV).
"""

from __future__ import annotations

import math
import wave
from pathlib import Path
from typing import Dict

import numpy as np

SR = 44100
ROOT = Path(__file__).resolve().parent.parent
SFX_DIR = ROOT / "public" / "audio" / "sfx"


def _write_stereo_wav(out_path: Path, left: np.ndarray, right: np.ndarray, gain: float = 0.85) -> None:
    left = left.astype(np.float32) - float(np.mean(left))
    right = right.astype(np.float32) - float(np.mean(right))
    peak = float(max(np.max(np.abs(left)), np.max(np.abs(right)), 1e-6))
    scale = gain / peak
    n = len(left)
    stereo = np.empty((n, 2), dtype="<i2")
    stereo[:, 0] = np.clip(left * scale * 32767.0, -32768, 32767).astype("<i2")
    stereo[:, 1] = np.clip(right * scale * 32767.0, -32768, 32767).astype("<i2")
    with wave.open(str(out_path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(stereo.tobytes())


def _lowpass(sig: np.ndarray, taps: int) -> np.ndarray:
    k = np.ones(max(1, taps), dtype=np.float32) / float(max(1, taps))
    return np.convolve(sig, k, mode="same").astype(np.float32)


def _highpass(sig: np.ndarray, taps: int) -> np.ndarray:
    return (sig - _lowpass(sig, taps)).astype(np.float32)


def _bandpass(sig: np.ndarray, low_taps: int, high_taps: int) -> np.ndarray:
    return (_lowpass(sig, low_taps) - _lowpass(sig, high_taps)).astype(np.float32)


def _fade_edges(sig: np.ndarray, fade_in_ms: float = 1.5, fade_out_ms: float = 12.0) -> np.ndarray:
    out = sig.astype(np.float32).copy()
    n = len(out)
    fi = min(n // 2, max(1, int(SR * fade_in_ms / 1000.0)))
    fo = min(n // 2, max(1, int(SR * fade_out_ms / 1000.0)))
    out[:fi] *= np.linspace(0.0, 1.0, fi, dtype=np.float32)
    out[-fo:] *= np.linspace(1.0, 0.0, fo, dtype=np.float32)
    return out


def generate_all_sfx(force: bool = False) -> Dict[str, str]:
    """Ensure all built-in procedural SFX exist under public/audio/sfx/ and return rel paths."""
    SFX_DIR.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(2026)
    sfx_map: Dict[str, str] = {}

    # 1. impact-boom (0.95s cinematic bass drop + transient punch for 0.0s hook & twists)
    p = SFX_DIR / "impact-boom.wav"
    sfx_map["impact-boom"] = "audio/sfx/impact-boom.wav"
    if force or not p.exists():
        n = int(SR * 0.95)
        t = np.arange(n, dtype=np.float32) / SR
        freq = 115.0 * np.exp(-t * 7.5) + 34.0
        phase = 2.0 * np.pi * np.cumsum(freq) / SR
        sub = np.sin(phase) * np.exp(-t * 3.8)
        punch = _lowpass(rng.normal(0, 1, n).astype(np.float32), 14) * np.exp(-t * 22.0) * 0.9
        sig = sub + punch
        _write_stereo_wav(p, sig, sig * 0.98)

    # 2. whoosh (0.42s crisp air-sweep transition for fast 2-3s scene cuts)
    p = SFX_DIR / "whoosh.wav"
    sfx_map["whoosh"] = "audio/sfx/whoosh.wav"
    if force or not p.exists():
        n = int(SR * 0.42)
        t = np.arange(n, dtype=np.float32) / SR
        env = np.sin(np.pi * (t / 0.42)) ** 1.7
        noise = rng.normal(0, 1, n).astype(np.float32)
        soft = _lowpass(noise, 18) * env
        airy = _lowpass(noise, 5) * (env ** 2) * 0.35
        pan = np.linspace(0.35, 0.65, n, dtype=np.float32)
        _write_stereo_wav(p, (soft + airy) * (1.1 - pan), (soft + airy) * (0.4 + pan), gain=0.72)

    # 3. alarm-beep (0.85s NASA / cockpit master caution double beep)
    p = SFX_DIR / "alarm-beep.wav"
    sfx_map["alarm-beep"] = "audio/sfx/alarm-beep.wav"
    if force or not p.exists():
        n = int(SR * 0.85)
        t = np.arange(n, dtype=np.float32) / SR
        gate = ((t < 0.16) | ((t >= 0.28) & (t < 0.44)) | ((t >= 0.56) & (t < 0.72))).astype(np.float32)
        gate = _lowpass(gate, 120)
        tone = (np.sin(2 * np.pi * 1046.5 * t) + 0.35 * np.sin(2 * np.pi * 2093.0 * t)) * gate
        _write_stereo_wav(p, tone, tone, gain=0.68)

    # 4. heartbeat (1.1s tense double-thump lub-dub for danger moments)
    p = SFX_DIR / "heartbeat.wav"
    sfx_map["heartbeat"] = "audio/sfx/heartbeat.wav"
    if force or not p.exists():
        n = int(SR * 1.1)
        t = np.arange(n, dtype=np.float32) / SR
        lub = np.sin(2 * np.pi * 54.0 * t) * np.exp(-((t - 0.14) ** 2) / 0.0022)
        dub = np.sin(2 * np.pi * 46.0 * t) * np.exp(-((t - 0.38) ** 2) / 0.0028) * 0.82
        sig = lub + dub
        _write_stereo_wav(p, sig, sig, gain=0.82)

    # 5. riser (1.8s tension swell leading into climax / reveal)
    p = SFX_DIR / "riser.wav"
    sfx_map["riser"] = "audio/sfx/riser.wav"
    if force or not p.exists():
        n = int(SR * 1.8)
        t = np.arange(n, dtype=np.float32) / SR
        progress = t / 1.8
        freq = 110.0 + (progress ** 2.1) * 520.0
        phase = 2 * np.pi * np.cumsum(freq) / SR
        tone = (np.sin(phase) + 0.4 * np.sin(phase * 1.5)) * (progress ** 2.2)
        hiss = _lowpass(rng.normal(0, 1, n).astype(np.float32), 10) * (progress ** 2.6) * 0.45
        tail_cut = np.clip((1.8 - t) / 0.04, 0.0, 1.0)
        sig = (tone + hiss) * tail_cut
        _write_stereo_wav(p, sig, sig * 0.96, gain=0.72)

    # 6. static-burst (0.55s archival radio squelch / carrier drop)
    p = SFX_DIR / "static-burst.wav"
    sfx_map["static-burst"] = "audio/sfx/static-burst.wav"
    if force or not p.exists():
        n = int(SR * 0.55)
        t = np.arange(n, dtype=np.float32) / SR
        env = np.clip(t / 0.02, 0, 1) * np.exp(-t * 5.2)
        raw = rng.normal(0, 1, n).astype(np.float32)
        band = _lowpass(raw, 4) - _lowpass(raw, 28)
        beep = np.sin(2 * np.pi * 1750.0 * t) * np.exp(-t * 16.0) * 0.45
        sig = (band + beep) * env
        _write_stereo_wav(p, sig, sig, gain=0.65)

    # 7. camera-shutter (0.18s crisp documentary dossier snap)
    p = SFX_DIR / "camera-shutter.wav"
    sfx_map["camera-shutter"] = "audio/sfx/camera-shutter.wav"
    if force or not p.exists():
        n = int(SR * 0.18)
        t = np.arange(n, dtype=np.float32) / SR
        click1 = rng.normal(0, 1, n).astype(np.float32) * np.exp(-((t - 0.02) ** 2) / 0.00004)
        click2 = rng.normal(0, 1, n).astype(np.float32) * np.exp(-((t - 0.09) ** 2) / 0.00006) * 0.7
        sig = _lowpass(click1 + click2, 3)
        _write_stereo_wav(p, sig, sig, gain=0.72)

    # 8. tick-tock (0.50s sharp countdown clock tick)
    p = SFX_DIR / "tick-tock.wav"
    sfx_map["tick-tock"] = "audio/sfx/tick-tock.wav"
    if force or not p.exists():
        n = int(SR * 0.50)
        t = np.arange(n, dtype=np.float32) / SR
        tick = np.sin(2 * np.pi * 2400.0 * t) * np.exp(-t * 85.0)
        body = np.sin(2 * np.pi * 620.0 * t) * np.exp(-t * 45.0) * 0.5
        sig = tick + body
        _write_stereo_wav(p, sig, sig, gain=0.68)

    # 9. water-splash (1.1s ocean splashdown / underwater plunge)
    p = SFX_DIR / "water-splash.wav"
    sfx_map["water-splash"] = "audio/sfx/water-splash.wav"
    if force or not p.exists():
        n = int(SR * 1.1)
        t = np.arange(n, dtype=np.float32) / SR
        env = np.clip(t / 0.04, 0, 1) * np.exp(-t * 2.8)
        noise_l = rng.normal(0, 1, n).astype(np.float32)
        noise_r = rng.normal(0, 1, n).astype(np.float32)
        splash_l = _lowpass(noise_l, 9) * env + np.sin(2 * np.pi * 78.0 * t) * np.exp(-t * 10.0) * 0.6
        splash_r = _lowpass(noise_r, 9) * env + np.sin(2 * np.pi * 76.0 * t) * np.exp(-t * 10.0) * 0.6
        _write_stereo_wav(p, splash_l, splash_r, gain=0.76)

    # -----------------------------------------------------------------------
    # 3D Engineering / Construction Tactile ASMR SFX (10–17)
    # -----------------------------------------------------------------------

    # 10. crisp-click (0.16s sharp tactile mechanical switch / snap)
    p = SFX_DIR / "crisp-click.wav"
    sfx_map["crisp-click"] = "audio/sfx/crisp-click.wav"
    if force or not p.exists():
        n = int(SR * 0.16)
        t = np.arange(n, dtype=np.float32) / SR
        dt1 = np.maximum(0.0, t - 0.008)
        act1 = (t >= 0.008).astype(np.float32)
        dt2 = np.maximum(0.0, t - 0.040)
        act2 = (t >= 0.040).astype(np.float32)

        n1 = _highpass(rng.normal(0, 1, n).astype(np.float32), 6)
        n2 = _highpass(rng.normal(0, 1, n).astype(np.float32), 5)

        snap1 = (
            n1 * np.exp(-dt1 * 380.0) * 1.1
            + np.sin(2 * np.pi * 3250.0 * dt1) * np.exp(-dt1 * 210.0) * 0.75
            + np.sin(2 * np.pi * 5900.0 * dt1) * np.exp(-dt1 * 290.0) * 0.40
            + np.sin(2 * np.pi * 1120.0 * dt1) * np.exp(-dt1 * 150.0) * 0.55
        ) * act1

        snap2 = (
            n2 * np.exp(-dt2 * 420.0) * 0.45
            + np.sin(2 * np.pi * 4150.0 * dt2) * np.exp(-dt2 * 240.0) * 0.38
            + np.sin(2 * np.pi * 1480.0 * dt2) * np.exp(-dt2 * 180.0) * 0.22
        ) * act2

        sig_l = _fade_edges(snap1 + snap2, fade_in_ms=0.5, fade_out_ms=10.0)
        sig_r = np.roll(sig_l, 3) * 0.96
        sig_r[:3] = 0.0
        _write_stereo_wav(p, sig_l, sig_r, gain=0.80)

    # 11. metal-clank (0.85s resonant heavy steel beam / bolt impact)
    p = SFX_DIR / "metal-clank.wav"
    sfx_map["metal-clank"] = "audio/sfx/metal-clank.wav"
    if force or not p.exists():
        n = int(SR * 0.85)
        t = np.arange(n, dtype=np.float32) / SR
        dt = np.maximum(0.0, t - 0.006)
        gate = (t >= 0.006).astype(np.float32)

        # Heavy solid strike + slight bolt settle bounce at 46ms
        impact_freq = 195.0 * np.exp(-dt * 42.0) + 92.0
        impact_phase = 2.0 * np.pi * np.cumsum(impact_freq) / SR
        strike = np.sin(impact_phase) * np.exp(-dt * 28.0) * 0.85
        strike_noise = _bandpass(rng.normal(0, 1, n).astype(np.float32), 2, 18) * np.exp(-dt * 75.0) * 0.9

        # Inharmonic steel beam & plate modal partials
        modes_l = [
            (312.0, 5.2, 0.52),
            (548.0, 6.4, 0.46),
            (862.0, 8.0, 0.42),
            (1340.0, 10.5, 0.34),
            (2188.0, 14.0, 0.25),
            (3475.0, 20.0, 0.16),
            (4920.0, 28.0, 0.09),
        ]
        ring_l = np.zeros(n, dtype=np.float32)
        ring_r = np.zeros(n, dtype=np.float32)
        for idx, (f0, decay, amp) in enumerate(modes_l):
            detune = 1.4 if idx % 2 == 0 else -1.6
            ring_l += np.sin(2.0 * np.pi * f0 * dt) * np.exp(-dt * decay) * amp
            ring_r += np.sin(2.0 * np.pi * (f0 + detune) * dt + 0.35) * np.exp(-dt * (decay * 1.03)) * amp

        dt_b = np.maximum(0.0, t - 0.048)
        bounce = (
            (t >= 0.048).astype(np.float32)
            * np.sin(2.0 * np.pi * 915.0 * dt_b)
            * np.exp(-dt_b * 34.0)
            * 0.22
        )

        sig_l = _fade_edges((strike + strike_noise + ring_l + bounce) * gate, fade_in_ms=0.5, fade_out_ms=35.0)
        sig_r = _fade_edges((strike * 0.95 + strike_noise * 0.9 + ring_r + bounce * 1.05) * gate, fade_in_ms=0.5, fade_out_ms=35.0)
        _write_stereo_wav(p, sig_l, sig_r, gain=0.82)

    # 12. concrete-pour (1.45s textured granular low-mid rumble / pour)
    p = SFX_DIR / "concrete-pour.wav"
    sfx_map["concrete-pour"] = "audio/sfx/concrete-pour.wav"
    if force or not p.exists():
        n = int(SR * 1.45)
        t = np.arange(n, dtype=np.float32) / SR
        env = np.clip(t / 0.14, 0.0, 1.0) * np.clip((1.45 - t) / 0.32, 0.0, 1.0) ** 1.4
        flow_mod = 0.78 + 0.22 * np.sin(2.0 * np.pi * 4.3 * t + 0.4) * np.cos(2.0 * np.pi * 1.7 * t)

        raw_l = rng.normal(0, 1, n).astype(np.float32)
        raw_r = rng.normal(0, 1, n).astype(np.float32)

        # Viscous slurry low-mid bed + deep structural rumble
        slurry_l = _bandpass(raw_l, 10, 95) * env * flow_mod * 1.25
        slurry_r = _bandpass(raw_r, 10, 95) * env * flow_mod * 1.25
        sub_bed = _lowpass(raw_l + raw_r, 140) * env * 0.55

        # Granular aggregate gravel & pebble impacts scattered across stereo field
        gravel_l = np.zeros(n, dtype=np.float32)
        gravel_r = np.zeros(n, dtype=np.float32)
        grain_times = rng.uniform(0.06, 1.26, size=145)
        for gt in grain_times:
            start_i = int(gt * SR)
            glen = int(rng.integers(int(SR * 0.004), int(SR * 0.015)))
            end_i = min(n, start_i + glen)
            actual = end_i - start_i
            if actual < 8:
                continue
            gt_arr = np.arange(actual, dtype=np.float32) / SR
            gfreq = float(rng.uniform(420.0, 2600.0))
            gamp = float(rng.uniform(0.18, 0.65))
            pan_l = float(rng.uniform(0.25, 1.0))
            pan_r = 1.25 - pan_l
            grain_sig = (
                rng.normal(0, 1, actual).astype(np.float32) * 0.6
                + np.sin(2.0 * np.pi * gfreq * gt_arr) * 0.4
            ) * np.exp(-gt_arr * float(rng.uniform(220.0, 520.0))) * gamp
            gravel_l[start_i:end_i] += grain_sig * pan_l
            gravel_r[start_i:end_i] += grain_sig * pan_r

        gravel_l = _bandpass(gravel_l, 3, 28) * env
        gravel_r = _bandpass(gravel_r, 3, 28) * env

        sig_l = _fade_edges(slurry_l + sub_bed + gravel_l * 0.85, fade_in_ms=10.0, fade_out_ms=45.0)
        sig_r = _fade_edges(slurry_r + sub_bed + gravel_r * 0.85, fade_in_ms=10.0, fade_out_ms=45.0)
        _write_stereo_wav(p, sig_l, sig_r, gain=0.78)

    # 13. stone-thud (0.62s deep solid compacted earth / slab drop)
    p = SFX_DIR / "stone-thud.wav"
    sfx_map["stone-thud"] = "audio/sfx/stone-thud.wav"
    if force or not p.exists():
        n = int(SR * 0.62)
        t = np.arange(n, dtype=np.float32) / SR
        dt = np.maximum(0.0, t - 0.008)
        gate = (t >= 0.008).astype(np.float32)

        freq = 96.0 * np.exp(-dt * 16.0) + 36.0
        phase = 2.0 * np.pi * np.cumsum(freq) / SR
        sub = np.sin(phase) * np.exp(-dt * 10.5) * 1.15
        body = np.sin(2.0 * np.pi * 138.0 * dt) * np.exp(-dt * 28.0) * 0.52

        raw_l = rng.normal(0, 1, n).astype(np.float32)
        raw_r = rng.normal(0, 1, n).astype(np.float32)
        crack_l = _lowpass(raw_l, 12) * np.exp(-dt * 52.0) * 0.85
        crack_r = _lowpass(raw_r, 12) * np.exp(-dt * 52.0) * 0.85

        # Subtle dry stone dust/grit settle after the heavy slab lands
        settle_env = np.clip((dt - 0.04) / 0.02, 0.0, 1.0) * np.exp(-np.maximum(0.0, dt - 0.04) * 14.0)
        grit_l = _bandpass(raw_l, 5, 34) * settle_env * 0.22
        grit_r = _bandpass(raw_r, 5, 34) * settle_env * 0.22

        sig_l = _fade_edges((sub + body + crack_l + grit_l) * gate, fade_in_ms=1.0, fade_out_ms=30.0)
        sig_r = _fade_edges((sub * 0.98 + body * 0.97 + crack_r + grit_r) * gate, fade_in_ms=1.0, fade_out_ms=30.0)
        _write_stereo_wav(p, sig_l, sig_r, gain=0.84)

    # 14. cable-snap (0.58s tight high-tension wire / rebar snap)
    p = SFX_DIR / "cable-snap.wav"
    sfx_map["cable-snap"] = "audio/sfx/cable-snap.wav"
    if force or not p.exists():
        n = int(SR * 0.58)
        t = np.arange(n, dtype=np.float32) / SR
        dt = np.maximum(0.0, t - 0.005)
        gate = (t >= 0.005).astype(np.float32)

        # Sharp whip-crack transient at tension break
        crack = _highpass(rng.normal(0, 1, n).astype(np.float32), 4) * np.exp(-dt * 145.0) * 1.15

        # Stiff steel cable tension-release pitch whip (430 Hz -> 228 Hz)
        base_f = 228.0 + 205.0 * np.exp(-dt * 26.0)
        ph = 2.0 * np.pi * np.cumsum(base_f) / SR
        twang = (
            np.sin(ph) * np.exp(-dt * 7.8) * 0.65
            + np.sin(ph * 2.02) * np.exp(-dt * 11.5) * 0.45
            + np.sin(ph * 3.09) * np.exp(-dt * 16.0) * 0.30
            + np.sin(ph * 4.21) * np.exp(-dt * 22.0) * 0.20
            + np.sin(ph * 6.35) * np.exp(-dt * 34.0) * 0.12
        )

        # Fast recoil stereo sweep as wire whips across frame
        sweep = np.clip(dt / 0.09, 0.0, 1.0)
        pan_l = 1.05 - 0.35 * sweep
        pan_r = 0.70 + 0.35 * sweep

        core = (crack + twang) * gate
        sig_l = _fade_edges(core * pan_l, fade_in_ms=0.5, fade_out_ms=25.0)
        sig_r = _fade_edges(core * pan_r, fade_in_ms=0.5, fade_out_ms=25.0)
        _write_stereo_wav(p, sig_l, sig_r, gain=0.80)

    # 15. hydraulic-hiss (0.92s clean pressurized air / piston release)
    p = SFX_DIR / "hydraulic-hiss.wav"
    sfx_map["hydraulic-hiss"] = "audio/sfx/hydraulic-hiss.wav"
    if force or not p.exists():
        n = int(SR * 0.92)
        t = np.arange(n, dtype=np.float32) / SR
        dt = np.maximum(0.0, t - 0.008)
        gate = (t >= 0.008).astype(np.float32)

        # Crisp pneumatic valve unseat click
        valve = (
            np.sin(2.0 * np.pi * 2150.0 * dt) * np.exp(-dt * 180.0) * 0.35
            + np.sin(2.0 * np.pi * 760.0 * dt) * np.exp(-dt * 120.0) * 0.28
        )

        # Wide stereo pressurized air stream with natural pressure taper
        raw_l = rng.normal(0, 1, n).astype(np.float32)
        raw_r = rng.normal(0, 1, n).astype(np.float32)
        attack = np.clip(dt / 0.018, 0.0, 1.0)
        env_hi = attack * np.exp(-dt * 3.8)
        env_mid = attack * np.exp(-dt * 2.5)

        hiss_l = _highpass(raw_l, 3) * env_hi * 0.78 + _bandpass(raw_l, 4, 24) * env_mid * 0.62
        hiss_r = _highpass(raw_r, 3) * env_hi * 0.78 + _bandpass(raw_r, 4, 24) * env_mid * 0.62

        # Subtle nozzle air-jet resonance
        jet = np.sin(2.0 * np.pi * (3850.0 - 620.0 * np.clip(dt / 0.85, 0.0, 1.0)) * dt) * env_hi * 0.045

        sig_l = _fade_edges((valve + hiss_l + jet) * gate, fade_in_ms=1.0, fade_out_ms=40.0)
        sig_r = _fade_edges((valve * 0.95 + hiss_r + jet * 0.9) * gate, fade_in_ms=1.0, fade_out_ms=40.0)
        _write_stereo_wav(p, sig_l, sig_r, gain=0.72)

    # 16. glass-tap (0.38s crisp clear laminated glass tap)
    p = SFX_DIR / "glass-tap.wav"
    sfx_map["glass-tap"] = "audio/sfx/glass-tap.wav"
    if force or not p.exists():
        n = int(SR * 0.38)
        t = np.arange(n, dtype=np.float32) / SR
        dt = np.maximum(0.0, t - 0.005)
        gate = (t >= 0.005).astype(np.float32)

        # Clean contact tick + laminated glass structural knock
        tick = _bandpass(rng.normal(0, 1, n).astype(np.float32), 2, 10) * np.exp(-dt * 260.0) * 0.65
        panel = np.sin(2.0 * np.pi * 490.0 * dt) * np.exp(-dt * 72.0) * 0.32

        # Clear tempered/laminated glass ping modes (crystalline yet cleanly damped)
        ping_l = (
            np.sin(2.0 * np.pi * 1690.0 * dt) * np.exp(-dt * 24.0) * 0.72
            + np.sin(2.0 * np.pi * 2960.0 * dt) * np.exp(-dt * 32.0) * 0.50
            + np.sin(2.0 * np.pi * 4625.0 * dt) * np.exp(-dt * 44.0) * 0.30
            + np.sin(2.0 * np.pi * 6340.0 * dt) * np.exp(-dt * 58.0) * 0.16
        )
        ping_r = (
            np.sin(2.0 * np.pi * 1692.0 * dt + 0.15) * np.exp(-dt * 24.5) * 0.70
            + np.sin(2.0 * np.pi * 2957.0 * dt + 0.25) * np.exp(-dt * 32.5) * 0.52
            + np.sin(2.0 * np.pi * 4630.0 * dt) * np.exp(-dt * 45.0) * 0.28
            + np.sin(2.0 * np.pi * 6335.0 * dt) * np.exp(-dt * 58.0) * 0.16
        )

        sig_l = _fade_edges((tick + panel + ping_l) * gate, fade_in_ms=0.4, fade_out_ms=20.0)
        sig_r = _fade_edges((tick * 0.94 + panel + ping_r) * gate, fade_in_ms=0.4, fade_out_ms=20.0)
        _write_stereo_wav(p, sig_l, sig_r, gain=0.76)

    # 17. gear-ratchet (0.72s clean precision mechanical ratchet clicks)
    p = SFX_DIR / "gear-ratchet.wav"
    sfx_map["gear-ratchet"] = "audio/sfx/gear-ratchet.wav"
    if force or not p.exists():
        n = int(SR * 0.72)
        sig_l = np.zeros(n, dtype=np.float32)
        sig_r = np.zeros(n, dtype=np.float32)

        # 7 crisp pawl-on-tooth clicks accelerating slightly into a firm final lock
        click_specs = [
            (0.020, 0.72, 2580.0, 0.94),
            (0.115, 0.80, 2660.0, 0.98),
            (0.205, 0.86, 2710.0, 1.02),
            (0.290, 0.90, 2760.0, 0.96),
            (0.370, 0.94, 2820.0, 1.04),
            (0.445, 0.96, 2880.0, 0.97),
            (0.535, 1.12, 2420.0, 1.00),  # firm final locking tooth
        ]
        click_dur = int(SR * 0.048)
        ct = np.arange(click_dur, dtype=np.float32) / SR
        for onset, amp, f_hi, lr_bias in click_specs:
            idx0 = int(onset * SR)
            idx1 = min(n, idx0 + click_dur)
            clen = idx1 - idx0
            if clen <= 0:
                continue
            lt = ct[:clen]
            burst = _highpass(rng.normal(0, 1, clen).astype(np.float32), 5) * np.exp(-lt * 340.0) * 0.9
            pawl = (
                np.sin(2.0 * np.pi * f_hi * lt) * np.exp(-lt * 135.0) * 0.72
                + np.sin(2.0 * np.pi * (f_hi * 1.84) * lt) * np.exp(-lt * 190.0) * 0.36
                + np.sin(2.0 * np.pi * 880.0 * lt) * np.exp(-lt * 115.0) * 0.42
            )
            tooth = (burst + pawl) * amp
            sig_l[idx0:idx1] += tooth * lr_bias
            sig_r[idx0:idx1] += tooth * (2.0 - lr_bias) * 0.97

        sig_l = _fade_edges(sig_l, fade_in_ms=0.5, fade_out_ms=25.0)
        sig_r = _fade_edges(sig_r, fade_in_ms=0.5, fade_out_ms=25.0)
        _write_stereo_wav(p, sig_l, sig_r, gain=0.78)

    # ---------------------------------------------------------------- ambience beds (loopable, for `scene.ambience`)
    bed_n = int(SR * 12.0)
    bt = np.arange(bed_n, dtype=np.float32) / SR

    def _loop(sig: np.ndarray, extra: np.ndarray) -> np.ndarray:
        """Crossfade the overrun back into the start so the bed loops without a seam."""
        k = np.linspace(0.0, 1.0, len(extra), dtype=np.float32)
        out = sig.copy()
        out[: len(extra)] = sig[: len(extra)] * np.sqrt(k) + extra * np.sqrt(1.0 - k)
        return out

    def _noise_bed(r: np.random.Generator, low_taps: int, high_taps: int) -> np.ndarray:
        over = int(SR * 1.5)
        raw = _bandpass(r.normal(0, 1, bed_n + over).astype(np.float32), low_taps, high_taps)
        raw = raw / (float(np.std(raw)) + 1e-9)
        return _loop(raw[:bed_n], raw[bed_n:])

    def _swell(phase: float, a: int, b: int) -> np.ndarray:
        # Whole cycles per loop keep the swell seamless
        w = 2.0 * np.pi / 12.0
        return 0.62 + 0.24 * np.sin(w * a * bt + phase) + 0.14 * np.sin(w * b * bt + phase * 2.3)

    # 18. bed-highland-night (crickets over a light breeze)
    p = SFX_DIR / "bed-highland-night.wav"
    sfx_map["bed-highland-night"] = "audio/sfx/bed-highland-night.wav"
    if force or not p.exists():
        r = np.random.default_rng(1986)
        chans = []
        for ch in range(2):
            air = _noise_bed(r, 60, 700) * _swell(0.4 + ch, 1, 3) * 0.16
            bugs = np.zeros(bed_n, dtype=np.float32)
            for f0, rate, amp, ph in ((4180.0, 3, 0.050, 0.0), (4630.0, 4, 0.034, 0.31), (3720.0, 2, 0.030, 0.57), (5210.0, 5, 0.016, 0.13)):
                f0 = round(f0 * 12.0) / 12.0
                # Three quick pulses per chirp, whole chirps per loop
                c = (bt * rate / 2.0 + ph + 0.11 * ch) % 1.0
                pulse = sum(np.exp(-(((c - 0.10 - 0.075 * k) / 0.020) ** 2)) for k in range(3))
                bugs += (np.sin(2.0 * np.pi * f0 * bt) * pulse * amp * (0.8 + 0.4 * ((ch + int(ph * 10)) % 2))).astype(np.float32)
            chans.append(air + bugs)
        _write_stereo_wav(p, chans[0], chans[1], gain=0.6)

    # 19. bed-low-wind (empty valley: slow, hollow air)
    p = SFX_DIR / "bed-low-wind.wav"
    sfx_map["bed-low-wind"] = "audio/sfx/bed-low-wind.wav"
    if force or not p.exists():
        r = np.random.default_rng(1987)
        chans = [
            _noise_bed(r, 110, 1500) * _swell(ch * 0.9, 1, 2) + 0.30 * _noise_bed(r, 34, 150) * _swell(1.7 + ch, 2, 3) ** 2
            for ch in range(2)
        ]
        _write_stereo_wav(p, chans[0], chans[1], gain=0.6)

    # 20. bed-fountain (a tall jet falling back on open water)
    p = SFX_DIR / "bed-fountain.wav"
    sfx_map["bed-fountain"] = "audio/sfx/bed-fountain.wav"
    if force or not p.exists():
        r = np.random.default_rng(2001)
        chans = [
            _noise_bed(r, 6, 60) * _swell(ch * 0.7, 2, 5) + 0.7 * _noise_bed(r, 45, 420) * _swell(1.1 + ch, 1, 3)
            for ch in range(2)
        ]
        _write_stereo_wav(p, chans[0], chans[1], gain=0.6)

    return sfx_map


if __name__ == "__main__":
    generated = generate_all_sfx(force=True)
    print(f"[StoryTold SFX] Generated {len(generated)} procedural SFX under {SFX_DIR}")

