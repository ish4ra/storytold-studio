#!/usr/bin/env python3
"""
StoryTold Studio v2 — Multi-Provider Episode Audio & Sync Pipeline
-------------------------------------------------------------------
Supports:
  1. ElevenLabs (ELEVENLABS_API_KEY) — Real documentary male voices + native /with-timestamps
  2. Gemini 2.5 Flash TTS (GEMINI_API_KEY) — Expressive human-like male voices + style prompt
  3. Kokoro-82M Neural Local TTS (kokoro-onnx) — Free offline warm deep male narrator (bm_george / am_onyx)
  4. External Human / Pre-recorded Audio — Drop any MP3/WAV from ElevenLabs Web, AI Studio, or mic
  5. Edge-TTS — Lightweight fallback

Also provides:
  - Local faster-whisper word-level timestamp alignment for crisp kinetic captions
  - Per-scene authentic archival audio clips (auto-pauses narrator + triggers music ducking)
  - Lush "Snowfall-style" melancholic dark ambient synthesizer (or custom musicSrc with ducking)
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import json
import math
import os
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import wave
from pathlib import Path
from typing import Any, Dict, List, Tuple

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
PUBLIC_DIR = ROOT / "public"
AUDIO_OUT_DIR = PUBLIC_DIR / "audio"
DATA_OUT_DIR = ROOT / "src" / "data"
MODEL_CACHE_DIR = ROOT / ".cache" / "kokoro"


def load_dotenv() -> None:
    """Load local .env file (gitignored) into os.environ without overwriting existing vars."""
    env_file = ROOT / ".env"
    if not env_file.exists():
        return
    for raw_line in env_file.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and val and not os.environ.get(key):
            os.environ[key] = val


load_dotenv()

SR = 44100

# Curated ElevenLabs deep documentary male voice presets (name -> voice_id)
ELEVENLABS_VOICES: Dict[str, str] = {
    "daniel": "onwK4e9ZLuTAKqWW03F9",   # Deep authoritative British documentary narrator
    "george": "JBFqnCBsd6RMkjVDRZzb",   # Warm raspy British storytelling voice
    "brian": "nPczCjzI2devNBz1zQrb",    # Deep resonant American cinematic narrator
    "adam": "pNInz6obpgDQGcFmaJgB",     # Classic deep viral storytelling voice
    "callum": "N2lVS1w4EtoT3dr4eOWO",   # Hoarse, suspenseful mystery narrator
}

# Gemini 2.5 Flash TTS: primary free / low-cost cinematic narrator backup when ElevenLabs credits are low
GEMINI_CINEMATIC_VOICES: Tuple[str, ...] = ("Charon", "Fenrir", "Orus")
GEMINI_DEFAULT_STYLE_PROMPT = (
    "Narrate like a seasoned cinematic documentary voice: deep, warm, low-pitched and grounded. "
    "Calm controlled intensity, natural breathing, deliberate pacing with subtle dramatic pauses "
    "before key facts. Never rushed, never theatrical, never salesy."
)

MUSIC_PREVIEW_DIR = ROOT / "out" / "music-previews"
MUSIC_PREVIEW_SEC = 15.0

KOKORO_MODEL_URL = (
    "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.int8.onnx"
)
KOKORO_VOICES_URL = (
    "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin"
)


def find_ffmpeg() -> Tuple[str | None, Dict[str, str] | None]:
    """Locate Remotion's bundled ffmpeg (macOS/Windows/Linux) first, then PATH."""
    node_modules = ROOT / "node_modules" / "@remotion"
    exe_names = ("ffmpeg.exe", "ffmpeg") if os.name == "nt" else ("ffmpeg",)
    if node_modules.exists():
        for name in exe_names:
            for candidate in node_modules.rglob(name):
                if candidate.is_file() and os.access(candidate, os.X_OK):
                    env = os.environ.copy()
                    if sys.platform == "darwin":
                        env["DYLD_LIBRARY_PATH"] = str(candidate.parent)
                    elif sys.platform.startswith("linux"):
                        env["LD_LIBRARY_PATH"] = str(candidate.parent)
                    try:
                        res = subprocess.run(
                            [str(candidate), "-version"],
                            stdout=subprocess.PIPE,
                            stderr=subprocess.PIPE,
                            env=env,
                            timeout=5,
                        )
                        if res.returncode == 0:
                            return str(candidate), env
                    except Exception:
                        pass
    for bin_name in exe_names:
        try:
            res = subprocess.run(
                [bin_name, "-version"],
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                timeout=5,
            )
            if res.returncode == 0:
                return bin_name, None
        except Exception:
            pass
    return None, None


def audio_to_pcm_wav(
    src_path: Path,
    wav_path: Path,
    ffmpeg_bin: str | None,
    ffmpeg_env: Dict[str, str] | None,
) -> float:
    """Convert any audio file (MP3/WAV/M4A/FLAC) to 44.1kHz mono 16-bit PCM WAV."""
    if ffmpeg_bin:
        subprocess.run(
            [
                ffmpeg_bin,
                "-y",
                "-i",
                str(src_path),
                "-ar",
                str(SR),
                "-ac",
                "1",
                "-c:a",
                "pcm_s16le",
                str(wav_path),
            ],
            check=True,
            env=ffmpeg_env,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    elif sys.platform == "darwin":
        subprocess.run(
            [
                "afconvert",
                "-f",
                "WAVE",
                "-d",
                f"LEI16@{SR}",
                "-c",
                "1",
                str(src_path),
                str(wav_path),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    else:
        raise RuntimeError(
            "No working ffmpeg found. Run `npm install` first so Remotion's bundled ffmpeg is available."
        )
    with wave.open(str(wav_path), "rb") as wf:
        return wf.getnframes() / float(wf.getframerate())


def write_float_mono_wav(samples: np.ndarray, sample_rate: int, out_path: Path) -> float:
    """Resample float32 mono array to 44.1kHz 16-bit PCM WAV with gentle broadcast normalization."""
    arr = np.asarray(samples, dtype=np.float32).flatten()
    if sample_rate != SR and len(arr) > 1:
        new_len = int(round(len(arr) * (SR / float(sample_rate))))
        x_old = np.linspace(0.0, 1.0, len(arr), endpoint=False)
        x_new = np.linspace(0.0, 1.0, new_len, endpoint=False)
        arr = np.interp(x_new, x_old, arr).astype(np.float32)

    peak = float(np.max(np.abs(arr))) if len(arr) else 0.0
    if peak > 1e-6:
        arr = arr * (0.90 / peak)

    pcm16 = np.clip(arr * 32767.0, -32768, 32767).astype("<i2")
    with wave.open(str(out_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm16.tobytes())
    return len(pcm16) / float(SR)


# ---------------------------------------------------------------------------
# Word-level alignment via local faster-whisper (0 API cost)
# ---------------------------------------------------------------------------
_WHISPER_MODEL = None


def _norm_token(tok: str) -> str:
    return "".join(ch for ch in tok.lower() if ch.isalnum())


def snap_to_script(heard: List[Dict[str, Any]], script_text: str) -> List[Dict[str, Any]]:
    """
    Keep Whisper's timings but display the exact script words. Whisper (tiny.en) can mishear
    ("fear center panics" -> "fierce interpanics") or split compounds ("brainstem" -> "brain stem");
    captions must always show what the narration actually says. Matching runs are copied 1:1;
    mismatched runs share their heard time span, weighted by character length.
    """
    import difflib

    tokens = script_text.split()
    if not tokens or not heard:
        return heard
    a = [_norm_token(t) for t in tokens]
    b = [_norm_token(w["word"]) for w in heard]
    out: List[Dict[str, Any]] = [dict(word=t, startSec=0.0, endSec=0.0) for t in tokens]
    sm = difflib.SequenceMatcher(a=a, b=b, autojunk=False)
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if i1 == i2:
            continue  # Whisper heard extra words: their time folds into neighbours
        if tag == "equal":
            for k in range(i2 - i1):
                out[i1 + k]["startSec"] = heard[j1 + k]["startSec"]
                out[i1 + k]["endSec"] = heard[j1 + k]["endSec"]
            continue
        if j2 > j1:
            span0, span1 = float(heard[j1]["startSec"]), float(heard[j2 - 1]["endSec"])
        else:
            span0 = float(heard[j1 - 1]["endSec"]) if j1 > 0 else 0.0
            span1 = float(heard[j1]["startSec"]) if j1 < len(heard) else span0 + 0.3 * (i2 - i1)
        weights = [max(len(t), 2) for t in tokens[i1:i2]]
        total = float(sum(weights))
        cursor = span0
        for k, wgt in enumerate(weights):
            dur = (span1 - span0) * wgt / total
            out[i1 + k]["startSec"] = cursor
            out[i1 + k]["endSec"] = cursor + max(dur, 0.06)
            cursor += dur
    for w in out:
        w["startSec"] = round(float(w["startSec"]), 3)
        w["endSec"] = round(max(float(w["endSec"]), w["startSec"] + 0.06), 3)
    return out


def align_words_whisper(wav_path: Path, fallback_text: str, audio_dur: float) -> List[Dict[str, Any]]:
    """Extract millisecond-accurate word timestamps locally using faster-whisper."""
    global _WHISPER_MODEL
    try:
        from faster_whisper import WhisperModel

        if _WHISPER_MODEL is None:
            print("[StoryTold] Loading local faster-whisper (tiny.en) for word-level caption sync...")
            _WHISPER_MODEL = WhisperModel("tiny.en", device="cpu", compute_type="int8")

        # Decode ourselves (16 kHz mono float32) so newer PyAV releases that dropped
        # av.open(metadata_errors=...) can't break faster-whisper's own decoder.
        import soundfile as sf

        audio, sr = sf.read(str(wav_path), dtype="float32", always_2d=True)
        audio = audio.mean(axis=1)
        if sr != 16000:
            n_out = int(round(len(audio) * 16000 / sr))
            audio = np.interp(
                np.linspace(0, len(audio) - 1, n_out), np.arange(len(audio)), audio
            ).astype(np.float32)

        segments, _ = _WHISPER_MODEL.transcribe(
            audio,
            language="en",
            word_timestamps=True,
            vad_filter=False,
        )
        words: List[Dict[str, Any]] = []
        for seg in segments:
            if not seg.words:
                continue
            for w in seg.words:
                token = w.word.strip()
                if not token:
                    continue
                # Whisper splits compounds like "87-year-old" into "87", "-year", "-old": rejoin them
                if token.startswith("-") and words:
                    words[-1]["word"] += token
                    words[-1]["endSec"] = round(max(words[-1]["endSec"], float(w.end)), 3)
                    continue
                words.append(
                    {
                        "word": token,
                        "startSec": round(max(0.0, float(w.start)), 3),
                        "endSec": round(max(float(w.start) + 0.08, float(w.end)), 3),
                    }
                )
        if words:
            return snap_to_script(words, fallback_text)
    except Exception as exc:
        print(f"[StoryTold] Whisper alignment fallback ({exc}); using weighted word pacing.")

    # Graceful character-weighted fallback if whisper unavailable
    tokens = fallback_text.split()
    total_chars = sum(max(len(t), 2) for t in tokens) or 1
    cursor = 0.05
    usable = max(0.2, audio_dur - 0.1)
    out: List[Dict[str, Any]] = []
    for tok in tokens:
        w_dur = usable * (max(len(tok), 2) / total_chars)
        out.append(
            {
                "word": tok,
                "startSec": round(cursor, 3),
                "endSec": round(cursor + max(w_dur, 0.08), 3),
            }
        )
        cursor += w_dur
    return out


# ---------------------------------------------------------------------------
# Provider 1: ElevenLabs (/with-timestamps for real voice actor aura)
# ---------------------------------------------------------------------------
def synth_scene_elevenlabs(
    text: str,
    voice: str,
    wav_path: Path,
    tmp_dir: Path,
    ffmpeg_bin: str | None,
    ffmpeg_env: Dict[str, str] | None,
) -> Tuple[float, List[Dict[str, Any]]]:
    api_key = (os.environ.get("ELEVENLABS_DIRECT_KEY") or os.environ.get("ELEVENLABS_API_KEY") or "").strip()
    if not api_key:
        raise RuntimeError("ELEVENLABS_API_KEY is not set.")

    voice_id = ELEVENLABS_VOICES.get(voice.lower(), voice)
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/with-timestamps"
    payload = json.dumps(
        {
            "text": text,
            "model_id": "eleven_multilingual_v2",
            "voice_settings": {
                "stability": 0.48,
                "similarity_boost": 0.78,
                "style": 0.35,
                "use_speaker_boost": True,
            },
        }
    ).encode("utf-8")

    req = urllib.request.Request(
        url,
        data=payload,
        headers={
            "xi-api-key": api_key,
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = json.loads(resp.read().decode("utf-8"))

    audio_bytes = base64.b64decode(data["audio_base64"])
    mp3_path = tmp_dir / f"{wav_path.stem}.mp3"
    mp3_path.write_bytes(audio_bytes)
    dur = audio_to_pcm_wav(mp3_path, wav_path, ffmpeg_bin, ffmpeg_env)

    # Convert character-level alignment into word-level timestamps
    words: List[Dict[str, Any]] = []
    alignment = data.get("alignment") or {}
    chars = alignment.get("characters") or []
    starts = alignment.get("character_start_times_seconds") or []
    ends = alignment.get("character_end_times_seconds") or []

    buf = ""
    w_start = None
    w_end = None
    for ch, st, en in zip(chars, starts, ends):
        if ch.isspace():
            if buf:
                words.append({"word": buf, "startSec": round(w_start, 3), "endSec": round(w_end, 3)})
                buf, w_start, w_end = "", None, None
        else:
            if w_start is None:
                w_start = float(st)
            buf += ch
            w_end = float(en)
    if buf and w_start is not None and w_end is not None:
        words.append({"word": buf, "startSec": round(w_start, 3), "endSec": round(w_end, 3)})

    if not words:
        words = align_words_whisper(wav_path, text, dur)
    return dur, words


# ---------------------------------------------------------------------------
# Provider 2: Gemini 2.5 Flash Preview TTS (human cinematic narration + prompt)
# ---------------------------------------------------------------------------
TTS_CACHE_DIR = ROOT / ".cache" / "tts"


def apply_voice_tempo(
    wav_path: Path, tempo: float, ffmpeg_bin: str | None, ffmpeg_env: Dict[str, str] | None
) -> float:
    """
    Pitch-preserving time-stretch (ffmpeg atempo/WSOLA) of a 44.1kHz mono WAV in place.
    Lets a slow, breathy narrator take hit the Shorts window without re-synthesis or
    changing the voice's pitch. Returns the new duration in seconds.
    """
    if abs(tempo - 1.0) < 1e-3:
        with wave.open(str(wav_path), "rb") as wf:
            return wf.getnframes() / float(wf.getframerate())
    if not ffmpeg_bin:
        raise RuntimeError("voiceTempo needs ffmpeg (npm install provides Remotion's bundled ffmpeg).")
    # atempo accepts 0.5..2.0 per instance; chain for anything outside
    filters: List[str] = []
    rem = tempo
    while rem > 2.0:
        filters.append("atempo=2.0")
        rem /= 2.0
    while rem < 0.5:
        filters.append("atempo=0.5")
        rem /= 0.5
    filters.append(f"atempo={rem:.5f}")
    tmp_out = wav_path.with_name(wav_path.stem + "-tempo.wav")
    subprocess.run(
        [ffmpeg_bin, "-y", "-loglevel", "error", "-i", str(wav_path), "-filter:a", ",".join(filters),
         "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le", str(tmp_out)],
        check=True,
        env=ffmpeg_env,
    )
    tmp_out.replace(wav_path)
    with wave.open(str(wav_path), "rb") as wf:
        return wf.getnframes() / float(wf.getframerate())


def squeeze_dead_air(samples: np.ndarray, sr: int, longest: float = 1.1, keep: float = 0.55) -> np.ndarray:
    """
    Gemini TTS sometimes pads a good take with seconds (or minutes) of dead air. Shorten every
    silence over `longest` seconds to `keep`, and drop stray clicks that follow the last sentence.
    Takes without such gaps are returned untouched.
    """
    win = max(1, int(sr * 0.02))
    n = len(samples) // win
    if n < 2:
        return samples
    rms = np.sqrt((samples[: n * win].reshape(n, win) ** 2).mean(axis=1))
    loud = np.flatnonzero(rms > max(0.004, float(rms.max()) * 0.02))
    if len(loud) == 0:
        return samples
    limit = int(longest * sr / win)
    runs = [r for r in np.split(loud, np.flatnonzero(np.diff(loud) > limit) + 1)]
    while len(runs) > 1 and (runs[-1][-1] - runs[-1][0]) * win < 0.35 * sr:
        runs.pop()
    while len(runs) > 1 and (runs[0][-1] - runs[0][0]) * win < 0.35 * sr:
        runs.pop(0)
    tail = n - 1 - runs[-1][-1]
    if len(runs) == 1 and tail <= limit and runs[0][0] <= limit:
        return samples
    pad = int(keep * sr / 2)
    pieces = [samples[max(0, r[0] * win - pad) : min(len(samples), (r[-1] + 1) * win + pad)] for r in runs]
    out = np.concatenate(pieces)
    print(f"  [Gemini TTS] Removed dead air: {len(samples) / sr:.1f}s -> {len(out) / sr:.1f}s")
    return out


def synth_scene_gemini(
    text: str,
    voice: str,
    style_prompt: str,
    wav_path: Path,
    tempo: float = 1.0,
    ffmpeg_bin: str | None = None,
    ffmpeg_env: Dict[str, str] | None = None,
    pause_limit: Tuple[float, float] = (1.1, 0.55),
) -> Tuple[float, List[Dict[str, Any]]]:
    import hashlib

    def tidy(raw: np.ndarray) -> np.ndarray:
        out = squeeze_dead_air(raw, 24000, *pause_limit)
        # Gemini sometimes stops reading halfway and pads with silence: nobody speaks 4 words a second
        if len(text.split()) >= 12 and len(text.split()) / (len(out) / 24000.0) > 4.0:
            cache_pcm.unlink(missing_ok=True)
            raise RuntimeError(
                f"Gemini TTS returned a truncated take ({len(out) / 24000.0:.1f}s for {len(text.split())} words). Run the build again."
            )
        return out

    voice_name = voice if voice and voice[0].isupper() else "Charon"
    # Raw Gemini takes are cached per (voice, style, text) so tempo/music rebuilds cost 0 API calls.
    # Delete .cache/tts/ (or edit the narration) to force a fresh take.
    cache_key = hashlib.sha1(f"gemini|{voice_name}|{style_prompt}|{text}".encode("utf-8")).hexdigest()[:20]
    cache_pcm = TTS_CACHE_DIR / f"gemini-{cache_key}.pcm"
    if cache_pcm.exists():
        print(f"  [Gemini TTS] Reusing cached take {cache_pcm.name}")
        samples = np.frombuffer(cache_pcm.read_bytes(), dtype="<i2").astype(np.float32) / 32768.0
        samples = tidy(samples)
        write_float_mono_wav(samples, 24000, wav_path)
        dur = apply_voice_tempo(wav_path, tempo, ffmpeg_bin, ffmpeg_env)
        return dur, align_words_whisper(wav_path, text, dur)

    api_key = (os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY") or "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not set.")

    if voice_name not in GEMINI_CINEMATIC_VOICES:
        print(
            f"  [Gemini TTS] Note: '{voice_name}' is not a curated cinematic narrator. "
            f"StoryTold recommends {', '.join(GEMINI_CINEMATIC_VOICES)} with a voiceStylePrompt."
        )
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        "gemini-2.5-flash-preview-tts:generateContent"
    )
    def _request(prompt_text: str) -> Dict[str, Any]:
        payload = json.dumps(
            {
                "contents": [{"parts": [{"text": prompt_text}]}],
                "generationConfig": {
                    "responseModalities": ["AUDIO"],
                    "speechConfig": {
                        "voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice_name}}
                    },
                },
            }
        ).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=payload,
            headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=120) as resp:
            return json.loads(resp.read().decode("utf-8"))

    # Gemini TTS occasionally returns a candidate with no audio (finishReason OTHER) or
    # stalls; retry with backoff, and after two misses frame the text explicitly as a script.
    part = None
    last_err = ""
    for attempt in range(6):
        if style_prompt and attempt >= 2:
            prompt_text = f"{style_prompt}\n\nRead aloud the following narration exactly as written:\n\n{text}"
        else:
            prompt_text = f"{style_prompt}\n\n{text}" if style_prompt else text
        try:
            data = _request(prompt_text)
            cand = (data.get("candidates") or [{}])[0]
            parts = (cand.get("content") or {}).get("parts") or []
            if parts and "inlineData" in parts[0]:
                part = parts[0]["inlineData"]
                break
            last_err = f"no audio in response (finishReason={cand.get('finishReason')})"
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", "replace")
            last_err = f"HTTP {exc.code}"
            hinted = 0.0
            if exc.code == 429:
                import re as _re

                if "PerDay" in body:
                    raise RuntimeError(f"Gemini TTS daily quota exhausted: {body[:400]}")
                m = _re.search(r'"retryDelay":\s*"(\d+(?:\.\d+)?)s"', body)
                hinted = float(m.group(1)) + 2.0 if m else 0.0
            wait = max(hinted, 6 * (attempt + 1))
            print(f"  [Gemini TTS] Attempt {attempt + 1} failed: {last_err}; retrying in {wait:.0f}s...")
            time.sleep(wait)
            continue
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            last_err = str(exc)
        wait = 6 * (attempt + 1)
        print(f"  [Gemini TTS] Attempt {attempt + 1} failed: {last_err}; retrying in {wait}s...")
        time.sleep(wait)
    if part is None:
        raise RuntimeError(f"Gemini TTS failed after retries: {last_err}")
    pcm_raw = base64.b64decode(part["data"])
    TTS_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_pcm.write_bytes(pcm_raw)
    # Gemini 2.5 Flash TTS returns 24kHz 16-bit mono signed PCM
    samples = np.frombuffer(pcm_raw, dtype="<i2").astype(np.float32) / 32768.0
    samples = tidy(samples)
    write_float_mono_wav(samples, 24000, wav_path)
    dur = apply_voice_tempo(wav_path, tempo, ffmpeg_bin, ffmpeg_env)
    words = align_words_whisper(wav_path, text, dur)
    return dur, words


# ---------------------------------------------------------------------------
# Provider 3: Kokoro-82M Local Neural TTS (100% Free Offline Deep Male Voice)
# ---------------------------------------------------------------------------
_KOKORO_INSTANCE = None


def ensure_kokoro_models() -> Tuple[Path, Path]:
    MODEL_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    model_path = MODEL_CACHE_DIR / "kokoro-v1.0.int8.onnx"
    voices_path = MODEL_CACHE_DIR / "voices-v1.0.bin"

    for url, dest in [(KOKORO_MODEL_URL, model_path), (KOKORO_VOICES_URL, voices_path)]:
        if not dest.exists() or dest.stat().st_size < 100_000:
            print(f"[StoryTold] Downloading Kokoro neural voice model -> {dest.name} ...", flush=True)
            tmp_dest = dest.with_suffix(dest.suffix + ".part")
            urllib.request.urlretrieve(url, str(tmp_dest))
            tmp_dest.replace(dest)
    return model_path, voices_path


def synth_scene_kokoro(
    text: str,
    voice: str,
    speed: float,
    wav_path: Path,
) -> Tuple[float, List[Dict[str, Any]]]:
    global _KOKORO_INSTANCE
    from kokoro_onnx import Kokoro

    if _KOKORO_INSTANCE is None:
        model_path, voices_path = ensure_kokoro_models()
        _KOKORO_INSTANCE = Kokoro(str(model_path), str(voices_path))

    # Deep cinematic documentary male voices: bm_george (British warm), am_onyx (deep resonant US)
    voice_id = voice if "_" in voice else "bm_george"
    lang = "en-gb" if voice_id.startswith("b") else "en-us"
    samples, sample_rate = _KOKORO_INSTANCE.create(text, voice=voice_id, speed=speed, lang=lang)
    dur = write_float_mono_wav(samples, sample_rate, wav_path)
    words = align_words_whisper(wav_path, text, dur)
    return dur, words


# ---------------------------------------------------------------------------
# Provider 4: Edge-TTS Fallback
# ---------------------------------------------------------------------------
async def _synth_edge_async(text: str, voice: str, rate: str, pitch: str, mp3_path: Path) -> List[Dict[str, Any]]:
    import edge_tts

    communicate = edge_tts.Communicate(text, voice=voice, rate=rate, pitch=pitch)
    word_events: List[Dict[str, Any]] = []
    with open(mp3_path, "wb") as f:
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                start_sec = chunk["offset"] / 10_000_000.0
                dur_sec = chunk["duration"] / 10_000_000.0
                word_events.append(
                    {
                        "word": chunk["text"],
                        "startSec": round(start_sec, 3),
                        "endSec": round(start_sec + max(dur_sec, 0.08), 3),
                    }
                )
    return word_events


def synth_scene_edge(
    text: str,
    voice: str,
    rate: str,
    pitch: str,
    wav_path: Path,
    tmp_dir: Path,
    ffmpeg_bin: str | None,
    ffmpeg_env: Dict[str, str] | None,
) -> Tuple[float, List[Dict[str, Any]]]:
    mp3_path = tmp_dir / f"{wav_path.stem}.mp3"
    events = asyncio.run(_synth_edge_async(text, voice, rate, pitch, mp3_path))
    dur = audio_to_pcm_wav(mp3_path, wav_path, ffmpeg_bin, ffmpeg_env)
    if not events:
        events = align_words_whisper(wav_path, text, dur)
    return dur, events


# ---------------------------------------------------------------------------
# Lush "Snowfall-Style" Melancholic Dark Ambient Synthesizer (0% Copyright Risk)
# ---------------------------------------------------------------------------
def synthesize_snowfall_ambient_wav(out_path: Path, duration_sec: float, seed: int = 1945) -> None:
    """
    Generate a dreamy, melancholic dark-ambient synth pad inspired by the iconic
    Snowfall (Øneheart × reidenshi) mystery aesthetic:
      - Slow minor-9th chord cycle: F#m9 -> Dmaj7 -> Bm9 -> C#m7 (4.5s per chord)
      - Warm detuned felt-pad + soft sub-bass + sparse high crystalline shimmer notes
      - Multi-tap lush stereo hall reverb + faint atmospheric rain/vinyl floor
    Computed cleanly with NumPy at 44.1kHz stereo 16-bit WAV.
    """
    n = int(math.ceil(duration_sec * SR))
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(seed)

    # Chord frequencies (Hz): dreamy F# minor 9th atmospheric progression
    chords = [
        [92.50, 185.00, 220.00, 277.18, 329.63, 415.30],   # F#m9
        [73.42, 146.83, 220.00, 277.18, 369.99, 440.00],   # Dmaj7
        [61.74, 123.47, 185.00, 220.00, 277.18, 369.99],   # Bm9
        [69.30, 138.59, 207.65, 246.94, 329.63, 415.30],   # C#m7
    ]
    # Sparse melancholic upper bell-pad motif notes (Hz)
    motif_notes = [554.37, 493.88, 440.00, 369.99, 329.63, 440.00, 415.30, 329.63]

    chord_dur = 5.0
    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    num_chords = int(math.ceil(duration_sec / chord_dur))
    for c_idx in range(num_chords):
        start_s = int(c_idx * chord_dur * SR)
        end_s = min(n, int((c_idx + 1) * chord_dur * SR))
        if start_s >= n:
            break
        seg_len = end_s - start_s
        ts = np.arange(seg_len, dtype=np.float32) / SR

        # Soft dreamy attack & long tail crossfade envelope
        env = np.sin(np.pi * np.clip(ts / chord_dur, 0.0, 1.0)) ** 0.72
        chord = chords[c_idx % len(chords)]

        pad_l = np.zeros(seg_len, dtype=np.float32)
        pad_r = np.zeros(seg_len, dtype=np.float32)

        for idx_f, freq in enumerate(chord):
            weight = 0.26 if idx_f == 0 else (0.14 if idx_f < 3 else 0.075)
            detune = 0.0028 * (1 if idx_f % 2 == 0 else -1)
            # Warm fundamental + gentle 2nd harmonic (felt/Rhodes pad character)
            w_l = (
                np.sin(2.0 * np.pi * freq * (1.0 + detune) * ts)
                + 0.22 * np.sin(2.0 * np.pi * freq * 2.0 * ts + 0.4)
            )
            w_r = (
                np.sin(2.0 * np.pi * freq * (1.0 - detune) * ts + 0.35)
                + 0.22 * np.sin(2.0 * np.pi * freq * 2.0 * ts + 0.9)
            )
            pad_l += weight * w_l
            pad_r += weight * w_r

        # Delicate slow drifting snow-drop motif note every chord
        m_freq = motif_notes[c_idx % len(motif_notes)]
        m_env = np.exp(-ts * 1.15) * np.clip(ts / 0.12, 0.0, 1.0)
        motif = 0.095 * m_env * (
            np.sin(2.0 * np.pi * m_freq * ts)
            + 0.18 * np.sin(2.0 * np.pi * m_freq * 2.0 * ts)
        )
        pan_l = 0.65 if c_idx % 2 == 0 else 0.35
        pan_r = 1.0 - pan_l

        left[start_s:end_s] += (pad_l * env) + motif * pan_l
        right[start_s:end_s] += (pad_r * env) + motif * pan_r

    # Multi-tap lush stereo hall reverb tail
    taps = [(0.11, 0.36), (0.23, 0.28), (0.39, 0.22), (0.61, 0.16), (0.89, 0.11)]
    wet_l = left.copy()
    wet_r = right.copy()
    for delay_sec, gain in taps:
        d = int(delay_sec * SR)
        if d < n:
            wet_l[d:] += right[:-d] * gain
            wet_r[d:] += left[:-d] * gain

    # Subtle dreamy atmospheric air/rain noise floor (gentle moving-average lowpass)
    noise_l = rng.normal(0.0, 1.0, n).astype(np.float32)
    noise_r = rng.normal(0.0, 1.0, n).astype(np.float32)
    kernel = np.ones(48, dtype=np.float32) / 48.0
    air_l = np.convolve(noise_l, kernel, mode="same") * 0.025
    air_r = np.convolve(noise_r, kernel, mode="same") * 0.025

    out_l = wet_l + air_l
    out_r = wet_r + air_r

    # Slow breathing LFO + global fade-in/out
    breath = 0.86 + 0.14 * np.sin(2.0 * np.pi * 0.06 * t)
    fade_in = np.clip(t / 1.8, 0.0, 1.0)
    fade_out = np.clip((duration_sec - t) / 2.8, 0.0, 1.0)
    master_env = breath * fade_in * fade_out

    out_l *= master_env
    out_r *= master_env

    peak = float(max(np.max(np.abs(out_l)), np.max(np.abs(out_r)), 1e-6))
    scale = 0.72 / peak
    stereo = np.empty((n, 2), dtype="<i2")
    stereo[:, 0] = np.clip(out_l * scale * 32767.0, -32768, 32767).astype("<i2")
    stereo[:, 1] = np.clip(out_r * scale * 32767.0, -32768, 32767).astype("<i2")

    with wave.open(str(out_path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(stereo.tobytes())


def resolve_provider(requested: str | None) -> str:
    """Pick requested voice provider or gracefully select the highest-quality available."""
    if requested and requested != "auto":
        return requested
    if os.environ.get("ELEVENLABS_API_KEY"):
        return "elevenlabs"
    if os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY"):
        return "gemini"
    try:
        import kokoro_onnx  # noqa: F401
        return "kokoro"
    except ImportError:
        return "edge-tts"


def trim_silence_wav(
    wav_path: Path,
    word_events: List[Dict[str, Any]],
    threshold_db: float = -38.0,
    pad_sec: float = 0.04,
) -> Tuple[float, List[Dict[str, Any]]]:
    """
    Trim leading and trailing dead air from a mono 16-bit PCM WAV (critical for
    high-retention Shorts!) and shift word timestamps cleanly by the trimmed lead-in.
    """
    with wave.open(str(wav_path), "rb") as wf:
        raw = wf.readframes(wf.getnframes())
        sr = wf.getframerate()

    pcm = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0
    if len(pcm) < sr // 10:
        return len(pcm) / float(sr), word_events

    thresh = 10.0 ** (threshold_db / 20.0)
    win = max(1, int(sr * 0.015))
    # Compute 15ms sliding RMS energy
    sq = np.convolve(pcm * pcm, np.ones(win, dtype=np.float32) / win, mode="same")
    rms = np.sqrt(np.maximum(sq, 0.0))
    active = np.where(rms > thresh)[0]
    if len(active) == 0:
        return len(pcm) / float(sr), word_events

    pad = int(sr * pad_sec)
    start_idx = max(0, int(active[0]) - pad)
    end_idx = min(len(pcm), int(active[-1]) + pad)
    trimmed = pcm[start_idx:end_idx]

    out_i16 = np.clip(trimmed * 32767.0, -32768, 32767).astype("<i2")
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(out_i16.tobytes())

    lead_shift = start_idx / float(sr)
    new_dur = len(out_i16) / float(sr)
    shifted_words = []
    for ev in word_events:
        st = max(0.0, float(ev["startSec"]) - lead_shift)
        en = min(new_dur, max(st + 0.06, float(ev["endSec"]) - lead_shift))
        shifted_words.append(
            {"word": ev["word"], "startSec": round(st, 3), "endSec": round(en, 3)}
        )
    return new_dur, shifted_words


def split_take(
    wav_path: Path, words: List[Dict[str, Any]], texts: List[str], out_paths: List[Path]
) -> List[Tuple[float, List[Dict[str, Any]]]]:
    """
    Cut one long narration take into its scenes. Each cut lands in the middle of the longest silence between the
    last word of one scene and the first word of the next, so no breath or consonant is ever clipped.
    """
    with wave.open(str(wav_path), "rb") as wf:
        sr = wf.getframerate()
        pcm = np.frombuffer(wf.readframes(wf.getnframes()), dtype="<i2")
    counts = [len(t.split()) for t in texts]
    if sum(counts) != len(words):
        raise RuntimeError(f"Narration take has {len(words)} aligned words, script has {sum(counts)}.")
    win = max(1, int(sr * 0.01))
    n = len(pcm) // win
    rms = np.sqrt((pcm[: n * win].astype(np.float32).reshape(n, win) ** 2).mean(axis=1)) / 32768.0
    quiet = rms < max(0.004, float(np.percentile(rms, 95)) * 0.045)

    def silence(t0: float, t1: float) -> Tuple[int, int]:
        lo, hi = max(0, int(t0 * 100)), min(n, int(t1 * 100) + 1)
        best, start = (lo, lo), None
        for i in range(lo, hi + 1):
            q = i < hi and bool(quiet[i])
            if q and start is None:
                start = i
            elif not q and start is not None:
                if i - start > best[1] - best[0]:
                    best = (start, i)
                start = None
        return best

    # (end of speech, start of next speech) around every boundary, in 10 ms windows
    edges: List[Tuple[int, int]] = []
    at = 0
    for c in counts[:-1]:
        at += c
        a, b = words[at - 1], words[at]
        gap = silence((a["startSec"] + a["endSec"]) / 2, (b["startSec"] + b["endSec"]) / 2)
        if gap[1] - gap[0] < 12:
            print(f"  [!] Take split between '{a['word']}' and '{b['word']}' found only {(gap[1] - gap[0]) * 10} ms of silence")
        edges.append(gap)
    keep = 9  # leave 90 ms of room tone around the speech; the scene pause is added by the timeline
    starts = [0] + [max(g[0] + (g[1] - g[0]) // 2, g[1] - keep) for g in edges]
    ends = [min(g[0] + (g[1] - g[0]) // 2, g[0] + keep) for g in edges] + [n]
    out: List[Tuple[float, List[Dict[str, Any]]]] = []
    at = 0
    for i, c in enumerate(counts):
        piece = pcm[starts[i] * win : ends[i] * win].astype(np.float32)
        ramp = min(len(piece) // 2, int(sr * 0.008))
        piece[:ramp] *= np.linspace(0, 1, ramp)
        piece[-ramp:] *= np.linspace(1, 0, ramp)
        with wave.open(str(out_paths[i]), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(sr)
            wf.writeframes(piece.astype("<i2").tobytes())
        t0, dur = starts[i] / 100.0, len(piece) / sr
        ws = [
            {
                "word": w["word"],
                "startSec": round(min(dur - 0.08, max(0.0, w["startSec"] - t0)), 3),
                "endSec": round(min(dur, max(0.08, w["endSec"] - t0)), 3),
            }
            for w in words[at : at + c]
        ]
        at += c
        out.append((dur, ws))
    return out


def build_episode(
    episode_path: Path,
    provider_override: str | None = None,
    music_style_override: str | None = None,
    music_src_override: str | None = None,
    music_start_override: float | None = None,
    music_only: bool = False,
    allow_deprecated_music: bool = False,
) -> None:
    AUDIO_OUT_DIR.mkdir(parents=True, exist_ok=True)
    DATA_OUT_DIR.mkdir(parents=True, exist_ok=True)
    active_out = DATA_OUT_DIR / "active-episode.json"

    # Ensure built-in procedural SFX WAVs are always present
    try:
        from sfx_generator import generate_all_sfx
        generate_all_sfx(force=False)
    except Exception as exc:
        print(f"[StoryTold v4] SFX generator skipped: {exc}")

    if music_only and active_out.exists():
        with open(active_out, "r", encoding="utf-8") as f:
            episode: Dict[str, Any] = json.load(f)
        ep_id = episode["id"]
        print(f"[StoryTold v4] Music-only swap for '{ep_id}' (0 TTS credits used)")
    else:
        with open(episode_path, "r", encoding="utf-8") as f:
            episode = json.load(f)

        ep_id = episode["id"]
        pacing = episode.get("pacing", "cinematic")
        is_shorts = pacing == "shorts"
        # Long-form: natural pauses, every scene may set its own `pauseAfterSec`
        is_doc = pacing == "documentary"
        seamless_loop = bool(episode.get("seamlessLoop", is_shorts))
        auto_sfx = bool(episode.get("autoSfx", is_shorts))
        ffmpeg_bin, ffmpeg_env = find_ffmpeg()

    # External pre-recorded voiceover mode (skipped during --music-only swaps)
    ext_vo = episode.get("externalVoiceoverSrc")
    if music_only and active_out.exists():
        pass
    elif ext_vo or provider_override == "external":
        if not ext_vo:
            raise ValueError("Set `externalVoiceoverSrc` (relative to public/) when using external provider.")
        src_audio = PUBLIC_DIR / ext_vo
        if not src_audio.exists():
            raise FileNotFoundError(f"External voiceover not found: {src_audio}")

        vo_rel = f"audio/{ep_id}-voiceover.wav"
        vo_out = PUBLIC_DIR / vo_rel
        total_dur = audio_to_pcm_wav(src_audio, vo_out, ffmpeg_bin, ffmpeg_env)
        full_text = " ".join(s.get("narration", "") for s in episode["scenes"])
        all_words = align_words_whisper(vo_out, full_text, total_dur)

        # Proportionally map scenes to word count when using single external track
        weights = [max(len(s.get("narration", "").split()), 4) for s in episode["scenes"]]
        w_sum = sum(weights) or 1
        cur = 0.0
        for scene, w in zip(episode["scenes"], weights):
            s_dur = total_dur * (w / w_sum)
            scene["startSec"] = round(cur, 3)
            scene["endSec"] = round(cur + s_dur, 3)
            scene["durationSec"] = round(s_dur, 3)
            cur += s_dur

        episode["voiceoverSrc"] = vo_rel
        episode["totalDurationSec"] = round(total_dur, 3)
        episode["words"] = all_words
        episode["speechIntervals"] = [[0.2, round(max(0.5, total_dur - 0.5), 3)]]
    else:
        provider = resolve_provider(provider_override or episode.get("voiceProvider", "auto"))
        voice = episode.get("voice", "bm_george")
        rate = episode.get("voiceRate", "-3%")
        pitch = episode.get("voicePitch", "-2Hz")
        kokoro_speed = float(episode.get("kokoroSpeed", 0.92))
        # Optional pitch-preserving narration speed-up (Gemini takes), e.g. 1.2
        voice_tempo = float(episode.get("voiceTempo", 1.0))
        if abs(voice_tempo - 1.0) > 1e-3:
            print(f"[StoryTold v4] voiceTempo={voice_tempo:.3f} (pitch-preserving time-stretch)")
        style_prompt = episode.get(
            "voiceStylePrompt",
            GEMINI_DEFAULT_STYLE_PROMPT
            if provider == "gemini"
            else "Read in a deep, calm, suspenseful documentary narrator voice with natural pacing and subtle dramatic pauses.",
        )

        print(
            f"[StoryTold v4] Building '{ep_id}' | pacing={pacing} | provider={provider} "
            f"| voice={voice} | ffmpeg={ffmpeg_bin or 'afconvert'}"
        )

        combined_pcm = bytearray()
        all_words: List[Dict[str, Any]] = []
        speech_intervals: List[List[float]] = []

        # Zero dead-air lead-in for Shorts (0.06s) vs spacious cinematic lead-in (0.55s)
        lead_in_sec = 0.06 if is_shorts else 0.55
        combined_pcm.extend(b"\x00\x00" * int(SR * lead_in_sec))
        cursor_sec = lead_in_sec

        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)

            def synth(text: str, wav_path: Path) -> Tuple[float, List[Dict[str, Any]]]:
                if provider == "elevenlabs":
                    return synth_scene_elevenlabs(text, voice, wav_path, tmp, ffmpeg_bin, ffmpeg_env)
                if provider == "gemini":
                    return synth_scene_gemini(
                        text, voice, style_prompt, wav_path,
                        tempo=voice_tempo, ffmpeg_bin=ffmpeg_bin, ffmpeg_env=ffmpeg_env,
                        # Long-form keeps the narrator's longer breaths
                        pause_limit=(1.25, 0.85) if is_doc else (1.1, 0.55),
                    )
                if provider == "kokoro":
                    return synth_scene_kokoro(text, voice, kokoro_speed, wav_path)
                return synth_scene_edge(text, voice, rate, pitch, wav_path, tmp, ffmpeg_bin, ffmpeg_env)

            # Scenes that share a `voiceTake` are read in one breath: one TTS request, then cut at the silences
            groups: Dict[str, List[int]] = {}
            for idx, scene in enumerate(episode["scenes"]):
                if scene.get("voiceTake") and scene.get("narration", "").strip():
                    groups.setdefault(str(scene["voiceTake"]), []).append(idx)
            takes: Dict[int, Tuple[float, List[Dict[str, Any]]]] = {}
            for name, members in groups.items():
                texts = [episode["scenes"][i]["narration"].strip() for i in members]
                take_wav = tmp / f"take_{name}.wav"
                dur, ws = synth("\n\n".join(texts), take_wav)
                print(f"  Take '{name}': {len(members)} scenes, {len(ws)} words, {dur:.1f}s ({len(ws) / dur * 60:.0f} wpm)")
                for i, piece in zip(members, split_take(take_wav, ws, texts, [tmp / f"scene_{i}.wav" for i in members])):
                    takes[i] = piece

            for idx, scene in enumerate(episode["scenes"]):
                narration = scene.get("narration", "").strip()
                scene_start = cursor_sec

                if narration:
                    wav_path = tmp / f"scene_{idx}.wav"
                    if idx in takes:
                        audio_dur, word_events = takes[idx]
                    else:
                        audio_dur, word_events = synth(narration, wav_path)

                    # In Shorts pacing mode, strip dead air from every clip for maximum APV!
                    if is_shorts:
                        audio_dur, word_events = trim_silence_wav(wav_path, word_events)

                    for ev in word_events:
                        all_words.append(
                            {
                                "word": ev["word"],
                                "startSec": round(scene_start + ev["startSec"], 3),
                                "endSec": round(scene_start + ev["endSec"], 3),
                            }
                        )
                    speech_intervals.append([round(scene_start, 3), round(scene_start + audio_dur, 3)])

                    with wave.open(str(wav_path), "rb") as wf:
                        combined_pcm.extend(wf.readframes(wf.getnframes()))
                    cursor_sec += audio_dur

                    # `atWord` pins a sound to the narrator: "popped", or "gas#2" for the second time it is said
                    for cue in scene.get("sfx") or []:
                        if cue.get("atWord"):
                            name, _, nth = str(cue["atWord"]).partition("#")
                            hits = [w for w in word_events if _norm_token(w["word"]) == _norm_token(name)]
                            if len(hits) < int(nth or 1):
                                raise ValueError(f"Scene '{scene['id']}': sfx atWord '{cue['atWord']}' is never spoken.")
                            cue["atSceneSec"] = round(max(0.0, hits[int(nth or 1) - 1]["startSec"] + float(cue.get("offsetSec", 0.0))), 3)

                # Optional authentic archival audio clip played right after scene intro narration
                clip = scene.get("audioClip")
                if clip and clip.get("src"):
                    clip_file = PUBLIC_DIR / clip["src"]
                    if clip_file.exists():
                        pre_gap = 0.45
                        combined_pcm.extend(b"\x00\x00" * int(SR * pre_gap))
                        cursor_sec += pre_gap

                        clip_dur = float(clip.get("durationSec") or 0.0)
                        if clip_dur <= 0.0:
                            probe_wav = tmp / f"clip_{idx}.wav"
                            clip_dur = audio_to_pcm_wav(clip_file, probe_wav, ffmpeg_bin, ffmpeg_env)
                            clip["durationSec"] = round(clip_dur, 3)

                        clip["playAtSceneSec"] = round(cursor_sec - scene_start, 3)
                        speech_intervals.append([round(cursor_sec, 3), round(cursor_sec + clip_dur, 3)])
                        combined_pcm.extend(b"\x00\x00" * int(SR * clip_dur))
                        cursor_sec += clip_dur

                # Auto-attach viral SFX (hook impact on scene 1, whoosh on cuts, camera-shutter on archival proof)
                if auto_sfx:
                    existing_sfx = list(scene.get("sfx") or [])
                    if idx == 0 and not any(c.get("atSceneSec", 0) <= 0.1 for c in existing_sfx):
                        existing_sfx.insert(0, {"type": "impact-boom", "atSceneSec": 0.02, "volume": 0.45})
                    elif idx > 0 and not any(c.get("atSceneSec", 0) <= 0.1 for c in existing_sfx):
                        if scene.get("type") == "archival-clip" and scene.get("mediaType") == "photo":
                            existing_sfx.insert(0, {"type": "camera-shutter", "atSceneSec": 0.02, "volume": 0.42})
                        else:
                            existing_sfx.insert(0, {"type": "whoosh", "atSceneSec": 0.0, "volume": 0.28})

                    # Auto-attach subtle camera shutter when a PiP archival proof card pops onto a 2D scene
                    proof = scene.get("proofOverlay")
                    if proof and proof.get("src"):
                        pop_t = float(proof.get("startSec", 1.0))
                        if not any(abs(float(c.get("atSceneSec", -99)) - pop_t) < 0.25 for c in existing_sfx):
                            existing_sfx.append({"type": "camera-shutter", "atSceneSec": round(pop_t, 3), "volume": 0.36})

                    scene["sfx"] = existing_sfx

                # Tight 0.12s cuts & 0.16s seamless loop tail for Shorts vs cinematic breathing
                if is_shorts:
                    pause_sec = 0.12 if idx < len(episode["scenes"]) - 1 else (0.16 if seamless_loop else 0.75)
                elif is_doc:
                    pause_sec = float(scene.get("pauseAfterSec", 0.65 if idx < len(episode["scenes"]) - 1 else 4.0))
                else:
                    pause_sec = 0.85 if idx < len(episode["scenes"]) - 1 else 2.2
                min_dur = float(scene.get("durationSec") or 0.0)
                elapsed = cursor_sec - scene_start
                extra = pause_sec if is_shorts else max(pause_sec, min_dur - elapsed)
                if is_doc:
                    # Cut on whole frames, sample exact: a new take then never moves the timing inside other scenes
                    frame = SR // int(episode.get("fps") or 30)
                    have = len(combined_pcm) // 2
                    end = -(-(have + int(SR * extra)) // frame) * frame
                    combined_pcm.extend(b"\x00\x00" * (end - have))
                    cursor_sec = end / SR
                else:
                    combined_pcm.extend(b"\x00\x00" * int(SR * extra))
                    cursor_sec += extra

                scene["startSec"] = round(scene_start, 3)
                scene["endSec"] = round(cursor_sec, 3)
                scene["durationSec"] = round(cursor_sec - scene_start, 3)
                print(
                    f"  Scene {idx + 1:02d} ({scene['type']:16s}): "
                    f"{scene['startSec']:6.2f}s -> {scene['endSec']:6.2f}s ({scene['durationSec']:.2f}s)"
                )

        if episode["scenes"]:
            episode["scenes"][0]["startSec"] = 0.0
            episode["scenes"][0]["durationSec"] = round(episode["scenes"][0]["endSec"], 3)

        total_dur = round(cursor_sec, 3)
        episode["totalDurationSec"] = total_dur
        episode["words"] = all_words
        episode["speechIntervals"] = speech_intervals

        vo_rel = f"audio/{ep_id}-voiceover.wav"
        vo_out = PUBLIC_DIR / vo_rel
        with wave.open(str(vo_out), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(SR)
            wf.writeframes(combined_pcm)
        episode["voiceoverSrc"] = vo_rel
        print(f"[StoryTold v4] Voiceover ready: {vo_out} ({total_dur:.2f}s, {len(all_words)} words)")
        if is_shorts and total_dur > 75.0:
            print(
                f"  [!] SHORTS RETENTION WARNING: {total_dur:.1f}s exceeds the 50–75s high-APV sweet spot! "
                "Tighten script words (~145–175 words) to maximize 85%+ Average Percentage Viewed."
            )

    # Background Music: custom external track OR 100% original procedural preset
    if music_start_override is not None:
        episode["musicStartSec"] = float(music_start_override)

    if music_src_override:
        src_path = PUBLIC_DIR / music_src_override
        if not src_path.exists():
            raise FileNotFoundError(
                f"External music file not found under public/: {src_path} "
                "(drop copyright-free MP3/WAV files in public/audio/music/)"
            )
        episode["musicSrc"] = music_src_override
        episode["musicStyle"] = "custom"
        episode.setdefault(
            "musicDucking",
            {"enabled": True, "normalVolume": 0.30, "duckedVolume": 0.13},
        )
        print(f"[StoryTold v4] Attached external copyright-free music: {music_src_override}")
    elif music_style_override or not episode.get("musicSrc"):
        from music_library import synthesize_music_preset

        from music_library import resolve_music_style

        requested_style = music_style_override or episode.get("musicStyle", "snowfall")
        # Deprecated presets (ticking-doomsday) are swapped for a tick-free replacement unless allowed
        resolved_style = resolve_music_style(requested_style, allow_deprecated=allow_deprecated_music)
        music_rel = f"audio/{ep_id}-{resolved_style}.wav"
        music_out = PUBLIC_DIR / music_rel
        used_style = synthesize_music_preset(
            resolved_style,
            music_out,
            float(episode["totalDurationSec"]) + 1.0,
            allow_deprecated=allow_deprecated_music,
        )
        episode["musicStyle"] = used_style
        episode["musicSrc"] = music_rel
        episode.setdefault(
            "musicDucking",
            {"enabled": True, "normalVolume": 0.32, "duckedVolume": 0.14},
        )
        print(f"[StoryTold v4] Synthesized copyright-free '{used_style}' score: {music_out}")

    with open(active_out, "w", encoding="utf-8") as f:
        json.dump(episode, f, indent=2, ensure_ascii=False)
    print(f"[StoryTold v4] Updated Remotion manifest: {active_out}")


def _encode_mp3_preview(
    src: Path,
    dest: Path,
    start_sec: float = 0.0,
    duration_sec: float = MUSIC_PREVIEW_SEC,
) -> Path:
    """Encode a short faded MP3 audition clip (falls back to WAV when no MP3-capable ffmpeg exists)."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    fade_out_start = max(0.0, duration_sec - 1.2)
    found_bin, found_env = find_ffmpeg()
    candidates: List[Tuple[str, Dict[str, str] | None]] = []
    if found_bin:
        candidates.append((found_bin, found_env))
    if found_bin != "ffmpeg":
        candidates.append(("ffmpeg", None))

    for ff_bin, ff_env in candidates:
        cmd = [
            ff_bin, "-y", "-hide_banner", "-loglevel", "error",
            "-ss", f"{start_sec:.3f}", "-t", f"{duration_sec:.3f}", "-i", str(src),
            "-af", f"afade=t=in:st=0:d=0.6,afade=t=out:st={fade_out_start:.2f}:d=1.2",
            "-ar", "44100", "-ac", "2", "-c:a", "libmp3lame", "-b:a", "192k", str(dest),
        ]
        try:
            res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=ff_env, timeout=120)
            if res.returncode == 0 and dest.exists() and dest.stat().st_size > 0:
                return dest
        except Exception:
            continue

    wav_dest = dest.with_suffix(".wav")
    print(f"  [!] No MP3-capable ffmpeg found — saving WAV preview instead: {wav_dest.name}")
    with wave.open(str(src), "rb") as wf_in:
        sr = wf_in.getframerate()
        wf_in.setpos(min(wf_in.getnframes(), int(start_sec * sr)))
        frames = wf_in.readframes(int(duration_sec * sr))
        params = wf_in.getparams()
    with wave.open(str(wav_dest), "wb") as wf_out:
        wf_out.setparams(params)
        wf_out.writeframes(frames)
    return wav_dest


def export_music_previews(
    episode_path: Path,
    styles_arg: str,
    music_style_override: str | None = None,
    music_src_override: str | None = None,
    music_start_override: float | None = None,
    allow_deprecated_music: bool = False,
) -> List[Path]:
    """
    `--preview-music`: export quick 15-second MP3 auditions so the owner can pick a score
    BEFORE the final render. Spends zero TTS credits and leaves active-episode.json untouched.
    """
    from music_library import MUSIC_PRESETS, PRESET_BY_NAME, synthesize_music_preset

    with open(episode_path, "r", encoding="utf-8") as f:
        episode = json.load(f)
    ep_id = episode.get("id", episode_path.stem)
    outputs: List[Path] = []

    styles = [s.strip() for s in (styles_arg or "").split(",") if s.strip()]
    if not styles:
        if music_style_override:
            styles = [music_style_override]
        elif music_src_override or (episode.get("musicStyle") == "custom" and episode.get("musicSrc")):
            src_rel = music_src_override or episode["musicSrc"]
            src = PUBLIC_DIR / src_rel
            if not src.exists():
                raise FileNotFoundError(f"External music file not found under public/: {src}")
            start = float(music_start_override if music_start_override is not None else episode.get("musicStartSec", 0.0))
            out = _encode_mp3_preview(src, MUSIC_PREVIEW_DIR / f"{ep_id}-{Path(src_rel).stem}-preview.mp3", start)
            print(f"[StoryTold v4] Music preview ready (external {src_rel} @ {start:.1f}s): {out}")
            return [out]
        else:
            styles = [episode.get("musicStyle") or "snowfall"]

    for style in styles:
        if style not in PRESET_BY_NAME:
            raise SystemExit(
                f"[StoryTold v4] Unknown music preset '{style}'. Choose from: {', '.join(MUSIC_PRESETS)}"
            )
        if PRESET_BY_NAME[style].deprecated and not allow_deprecated_music:
            raise SystemExit(
                f"[StoryTold v4] '{style}' is DEPRECATED / DO-NOT-USE-BY-DEFAULT (owner dislikes repetitive "
                "ticking/clicking). Pass --allow-deprecated-music only if the owner explicitly asked for it."
            )

    with tempfile.TemporaryDirectory() as tmpdir:
        for style in styles:
            tmp_wav = Path(tmpdir) / f"{style}.wav"
            # +1.5s tail so the 15s clip never reaches the synthesized end-of-track fade
            synthesize_music_preset(style, tmp_wav, MUSIC_PREVIEW_SEC + 1.5, allow_deprecated=allow_deprecated_music)
            out = _encode_mp3_preview(tmp_wav, MUSIC_PREVIEW_DIR / f"{ep_id}-{style}-preview.mp3")
            outputs.append(out)
            desc = PRESET_BY_NAME[style].description
            print(f"[StoryTold v4] Music preview ready: {out.relative_to(ROOT)}  — {desc}")

    print(
        f"[StoryTold v4] {len(outputs)} preview(s) in {MUSIC_PREVIEW_DIR.relative_to(ROOT)}/ — "
        "listen and confirm the final score with the owner before rendering."
    )
    return outputs


if __name__ == "__main__":
    from music_library import MUSIC_PRESETS

    parser = argparse.ArgumentParser(description="Build StoryTold Studio episode audio & timeline.")
    parser.add_argument("episode", help="Path to episode JSON (e.g., episodes/juliane-koepcke-shorts.json)")
    parser.add_argument(
        "--provider",
        choices=["auto", "elevenlabs", "gemini", "kokoro", "edge-tts", "external"],
        default=None,
        help="Override voiceover provider",
    )
    parser.add_argument(
        "--music-style",
        choices=list(MUSIC_PRESETS),
        default=None,
        help=(
            "Override built-in copyright-free procedural music preset (29 active presets; "
            "'ticking-doomsday' is deprecated and needs --allow-deprecated-music)"
        ),
    )
    parser.add_argument(
        "--music-src",
        type=str,
        default=None,
        help="Use external copyright-free MP3/WAV relative to public/ (e.g. audio/music/track.mp3)",
    )
    parser.add_argument(
        "--music-start",
        type=float,
        default=None,
        help="Start offset in seconds for background music track",
    )
    parser.add_argument(
        "--music-only",
        action="store_true",
        help="Swap background music on active-episode.json without regenerating TTS (0 credits)",
    )
    parser.add_argument(
        "--preview-music",
        nargs="?",
        const="",
        default=None,
        metavar="STYLE[,STYLE...]",
        help=(
            "Export 15s MP3 auditions to out/music-previews/ and exit (no TTS, no manifest write). "
            "Alone: previews --music-style / the episode's musicStyle / --music-src. "
            "With a comma list: previews each option, e.g. zimmer-sub-drone,melancholic-cello,noir-piano-rain"
        ),
    )
    parser.add_argument(
        "--allow-deprecated-music",
        action="store_true",
        help="Permit deprecated presets (ticking-doomsday) — ONLY when the owner explicitly requests it",
    )
    args = parser.parse_args()
    if args.preview_music is not None:
        export_music_previews(
            Path(args.episode).resolve(),
            args.preview_music,
            music_style_override=args.music_style,
            music_src_override=args.music_src,
            music_start_override=args.music_start,
            allow_deprecated_music=args.allow_deprecated_music,
        )
        sys.exit(0)
    build_episode(
        Path(args.episode).resolve(),
        provider_override=args.provider,
        music_style_override=args.music_style,
        music_src_override=args.music_src,
        music_start_override=args.music_start,
        music_only=args.music_only,
        allow_deprecated_music=args.allow_deprecated_music,
    )
