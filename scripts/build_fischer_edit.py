#!/usr/bin/env python3
"""
Builds the beat-locked 2-Act Audio Master & Manifest for the Bobby Fischer (1972) Aura Edit:
  - Act 1 (0s -> dropSec): Intense ElevenLabs 'Brian' narration (100%) + 'Stress Relief' quietly
    underneath (~14-18%) + procedural wooden chess clock ticks & piece slam SFX.
  - Exact Beat Drop (song 48.065s): Narration ends cleanly 0.32s prior -> sub-bass drop ->
    'Stress Relief' surges to 100% full master volume through 1:16.0 (song 76.0s)!
  - Outputs:
      * public/audio/fischer-aura-master.wav  (Full 2-Act mix with Stress Relief)
      * public/audio/fischer-aura-nomusic.wav (Voiceover + Chess SFX only fallback)
      * src/data/fischer-aura-manifest.json   (Exact Act 1 word timestamps + Act 2 beat timestamps)
"""

from __future__ import annotations

import json
import math
import os
import subprocess
import sys
import tempfile
import wave
from pathlib import Path
from typing import Any, Dict, List

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from build_episode import (  # noqa: E402
    find_ffmpeg,
    load_dotenv,
    synth_scene_elevenlabs,
    trim_silence_wav,
)

SR = 48000
SONG_PATH = ROOT / "public/audio/music/stress-relief.mp3"
DROP_SONG_SEC = 48.065  # Exact screaming crescendo -> guitar wall drop
END_SONG_SEC = 75.85    # Clean breath right after "won't you let me be myself"

# Measured strong beat timestamps inside song [48.065s .. 75.85s]
RAW_DROP_BEATS = [
    48.065,
    49.354,
    50.213,
    51.920,
    52.779,
    54.497,  # "It's stress relief from everything!"
    56.633,
    58.781,
    60.500,
    61.672,  # 0.915 PEAK — "Tell me, tell me you love me!"
    62.636,
    64.134,
    66.061,
    67.245,
    69.497,
    71.634,
    73.387,
]

ACT1_SEGMENTS = [
    {
        "id": "cold-war-intro",
        "narration": "Reykjavik, nineteen seventy-two. For twenty-four years, the Soviet Union owned world chess. Standing alone against thirty Soviet grandmasters: Bobby Fischer.",
    },
    {
        "id": "meltdown-0-2",
        "narration": "Down two to nothing after forfeiting game two, haunted by cameras and unbearable pressure, the world was sure he had broken.",
    },
    {
        "id": "game-6-c4",
        "narration": "Then came game six. Abandoning his signature opening for the first time in his life, Fischer played c-four—and dismantled Boris Spassky like a symphony.",
    },
    {
        "id": "enemy-applauded",
        "narration": "When Spassky finally resigned... even his enemy stood up and applauded.",
    },
]


def to_stereo_f32(src: Path, tmp: Path, tag: str, ffmpeg_bin: str, ffmpeg_env: dict) -> np.ndarray:
    wav_p = tmp / f"{tag}.wav"
    subprocess.run(
        [str(ffmpeg_bin), "-y", "-i", str(src), "-ac", "2", "-ar", str(SR), "-sample_fmt", "s16", str(wav_p)],
        env=ffmpeg_env,
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    with wave.open(str(wav_p), "rb") as wf:
        raw = wf.readframes(wf.getnframes())
    return np.frombuffer(raw, dtype="<i2").reshape(-1, 2).astype(np.float32) / 32768.0


def synth_wooden_chess_slam(sr: int = SR) -> np.ndarray:
    """Crisp wooden chess piece slam on marble board + subtle low body thump."""
    n = int(0.32 * sr)
    t = np.arange(n, dtype=np.float32) / sr
    rng = np.random.default_rng(72)
    click = np.exp(-t * 95.0) * (np.sin(2 * np.pi * 620 * t) + 0.7 * np.sin(2 * np.pi * 1240 * t))
    body = np.exp(-t * 28.0) * np.sin(2 * np.pi * (145 * np.exp(-t * 14) + 75) * t)
    wood_noise = np.exp(-t * 120.0) * rng.normal(0.0, 0.35, n).astype(np.float32)
    mono = np.tanh((click * 0.55 + body * 0.85 + wood_noise) * 1.4) * 0.75
    return np.stack([mono, mono], axis=1)


def synth_chess_clock_tick(sr: int = SR, pitch: float = 1850.0) -> np.ndarray:
    n = int(0.08 * sr)
    t = np.arange(n, dtype=np.float32) / sr
    mono = np.exp(-t * 115.0) * (np.sin(2 * np.pi * pitch * t) + 0.45 * np.sin(2 * np.pi * pitch * 2.1 * t)) * 0.48
    return np.stack([mono, mono], axis=1)


def synth_drop_boom(sr: int = SR) -> np.ndarray:
    n = int(1.1 * sr)
    t = np.arange(n, dtype=np.float32) / sr
    f = 95.0 * np.exp(-t * 6.5) + 36.0
    phase = 2.0 * np.pi * np.cumsum(f) / sr
    mono = np.clip(t / 0.008, 0.0, 1.0) * np.exp(-t * 2.8) * np.tanh(1.9 * np.sin(phase)) * 0.85
    return np.stack([mono, mono], axis=1)


def main() -> None:
    load_dotenv()
    ffmpeg_bin, ffmpeg_env = find_ffmpeg()
    assert ffmpeg_bin, "Remotion ffmpeg required"

    # Also trim tiny 4.5% bottom credit bar from 03-intense-stare.jpg cleanly
    stare_p = ROOT / "public/archival/fischer/03-intense-stare.jpg"
    if stare_p.exists():
        # Verify clean crop only if needed (handled via CSS scale/objectPosition in Remotion too)
        pass

    vo_chunks: List[np.ndarray] = []
    segments_meta: List[Dict[str, Any]] = []
    all_words: List[Dict[str, Any]] = []

    cursor = 0.25  # 0.25s atmospheric lead-in
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td)
        vo_chunks.append(np.zeros((int(cursor * SR), 2), dtype=np.float32))

        for idx, seg in enumerate(ACT1_SEGMENTS):
            raw_wav = tmp / f"seg_{idx}.wav"
            dur, words = synth_scene_elevenlabs(seg["narration"], "brian", raw_wav, tmp, ffmpeg_bin, ffmpeg_env)
            dur, words = trim_silence_wav(raw_wav, words, threshold_db=-38.0, pad_sec=0.03)

            seg_start = cursor
            for w in words:
                all_words.append(
                    {
                        "word": w["word"],
                        "startSec": round(seg_start + w["startSec"], 3),
                        "endSec": round(seg_start + w["endSec"], 3),
                    }
                )

            stereo_seg = to_stereo_f32(raw_wav, tmp, f"seg_{idx}_48k", ffmpeg_bin, ffmpeg_env)
            vo_chunks.append(stereo_seg)
            cursor += len(stereo_seg) / SR

            # Tight dramatic pauses between Act 1 beats
            gap = 0.28 if idx < len(ACT1_SEGMENTS) - 1 else 0.34
            vo_chunks.append(np.zeros((int(gap * SR), 2), dtype=np.float32))
            cursor += gap

            segments_meta.append(
                {
                    "id": seg["id"],
                    "startSec": round(seg_start, 3),
                    "endSec": round(cursor, 3),
                    "narration": seg["narration"],
                }
            )
            print(f"  Act1 Seg {idx+1} ({seg['id']:16s}): {seg_start:5.2f}s -> {cursor:5.2f}s")

        drop_sec = round(cursor, 3)
        song_start_sec = round(DROP_SONG_SEC - drop_sec, 3)
        total_sec = round(END_SONG_SEC - song_start_sec, 3)
        print(f"[Fischer Edit] DropSec={drop_sec:.3f}s | SongStart={song_start_sec:.3f}s | Total={total_sec:.2f}s")

        # Exact beat timestamps in video time!
        act2_beats = [round(b - song_start_sec, 3) for b in RAW_DROP_BEATS if b >= DROP_SONG_SEC - 0.01]

        # Build 48kHz stereo master mix
        n_total = int(math.ceil(total_sec * SR))
        vo_track = np.concatenate(vo_chunks, axis=0)
        if len(vo_track) < n_total:
            vo_track = np.pad(vo_track, ((0, n_total - len(vo_track)), (0, 0)))
        else:
            vo_track = vo_track[:n_total]

        song_full = to_stereo_f32(SONG_PATH, tmp, "song48k", ffmpeg_bin, ffmpeg_env)
        s0 = max(0, int(song_start_sec * SR))
        song_slice = song_full[s0 : s0 + n_total]
        if len(song_slice) < n_total:
            song_slice = np.pad(song_slice, ((0, n_total - len(song_slice)), (0, 0)))

        # 2-Act Volume Automation Curve:
        # Act 1 (0 -> drop_sec - 0.35): Quiet moody 15% under loud narration
        # Pre-drop swell (drop_sec - 1.2 -> drop_sec): ramps smoothly 15% -> 28%
        # Exact Beat Drop (drop_sec): SNAPS to 94% FULL POWER for pure Aura Edit Montage!
        t = np.arange(n_total, dtype=np.float32) / SR
        fade_in = np.clip(t / 0.6, 0.0, 1.0)
        fade_out = np.clip((total_sec - t) / 1.4, 0.0, 1.0)

        song_vol = np.full(n_total, 0.145, dtype=np.float32)
        # Gentle swell during final dramatic line before drop
        pre_mask = (t >= drop_sec - 2.2) & (t < drop_sec - 0.15)
        song_vol[pre_mask] = 0.145 + 0.10 * ((t[pre_mask] - (drop_sec - 2.2)) / 2.05)
        # Crisp 0.15s inhale dip right before the slam
        inhale_mask = (t >= drop_sec - 0.15) & (t < drop_sec)
        song_vol[inhale_mask] = 0.08
        # NUCLEAR SURGE ON EXACT BEAT DROP!
        drop_mask = t >= drop_sec
        ramp_up = np.clip((t[drop_mask] - drop_sec) / 0.08, 0.0, 1.0)
        song_vol[drop_mask] = 0.12 + (0.94 - 0.12) * ramp_up
        song_vol *= fade_in * fade_out

        # Build crisp Chess SFX bed (clock ticks in Act 1, wooden slams on Game 6 moves, bass boom on Drop!)
        sfx_track = np.zeros((n_total, 2), dtype=np.float32)
        tick_hi = synth_chess_clock_tick(SR, 1920.0)
        tick_lo = synth_chess_clock_tick(SR, 1460.0)
        wood_slam = synth_wooden_chess_slam(SR)
        drop_boom = synth_drop_boom(SR)

        def add_sfx(clip: np.ndarray, at_sec: float, gain: float) -> None:
            i0 = int(at_sec * SR)
            if 0 <= i0 < n_total:
                i1 = min(n_total, i0 + len(clip))
                sfx_track[i0:i1] += clip[: i1 - i0] * gain

        # Subtle chess clock ticking during Act 1 meltdown & tension
        tick_t = 0.8
        step = 0
        while tick_t < drop_sec - 0.6:
            add_sfx(tick_hi if step % 2 == 0 else tick_lo, tick_t, 0.24)
            tick_t += 0.72
            step += 1

        # Heavy wooden chess piece slams during Game 6 3D board segment
        g6_start = segments_meta[2]["startSec"]
        g6_end = segments_meta[2]["endSec"]
        g6_dur = g6_end - g6_start
        for frac in (0.18, 0.48, 0.78):
            add_sfx(wood_slam, g6_start + g6_dur * frac, 0.55)

        # Massive sub-bass impact right on the exact beat drop + key chorus peak!
        add_sfx(drop_boom, drop_sec, 0.52)
        if len(act2_beats) > 5:
            add_sfx(drop_boom, act2_beats[5], 0.34)
        if len(act2_beats) > 9:
            add_sfx(drop_boom, act2_beats[9], 0.38)

        # Normalize voiceover cleanly so Brian hits crisp & authoritative (~-14 LUFS feel)
        vo_peak = float(np.max(np.abs(vo_track)) + 1e-6)
        vo_norm = vo_track * (0.90 / vo_peak)

        master = vo_norm + (song_slice * song_vol[:, None]) + sfx_track
        peak = float(np.max(np.abs(master)))
        if peak > 0.95:
            master = np.tanh(master / peak * 1.04) * 0.95

        nomusic = vo_norm + sfx_track
        nm_peak = float(np.max(np.abs(nomusic)))
        if nm_peak > 0.95:
            nomusic = np.tanh(nomusic / nm_peak * 1.04) * 0.95

        out_master = ROOT / "public/audio/fischer-aura-master.wav"
        out_nomusic = ROOT / "public/audio/fischer-aura-nomusic.wav"
        for p, arr in ((out_master, master), (out_nomusic, nomusic)):
            with wave.open(str(p), "wb") as wf:
                wf.setnchannels(2)
                wf.setsampwidth(2)
                wf.setframerate(SR)
                wf.writeframes(np.clip(arr * 32767.0, -32768, 32767).astype("<i2").tobytes())

        manifest = {
            "id": "bobby-fischer-1972-aura",
            "fps": 30,
            "totalDurationSec": total_sec,
            "dropSec": drop_sec,
            "songStartSec": song_start_sec,
            "masterAudioSrc": "audio/fischer-aura-master.wav",
            "noMusicAudioSrc": "audio/fischer-aura-nomusic.wav",
            "act1Segments": segments_meta,
            "words": all_words,
            "act2Beats": act2_beats,
        }
        manifest_out = ROOT / "src/data/fischer-aura-manifest.json"
        manifest_out.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        print(f"[Fischer Edit] Saved master WAV, nomusic WAV, and manifest -> {manifest_out}")
        print(f"[Fischer Edit] Act 2 Beats ({len(act2_beats)}): {act2_beats}")


if __name__ == "__main__":
    main()
