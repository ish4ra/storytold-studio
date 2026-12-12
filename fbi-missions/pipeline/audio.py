"""
Audio engine: ElevenLabs narration (/with-timestamps, per-segment for exact scene sync),
ElevenLabs sound-effects generation (cached) with procedural fallbacks, an original
procedural espionage underscore (NumPy synthesis, zero Content-ID risk), side-chain ducking
and a final loudness-normalised mix (-14 LUFS, Shorts/Reels/TikTok target).
"""
from __future__ import annotations

import base64
import hashlib
import json
import math
import subprocess
import time
from pathlib import Path

import numpy as np
import requests

SR = 44100
EL = "https://api.elevenlabs.io"
HEAD = {"xi-api-key": "proxy-injected", "Content-Type": "application/json"}
VOICES = {"george": "JBFqnCBsd6RMkjVDRZzb"}  # NOT Brian, per brief


# ----------------------------------------------------------------------------- io helpers
def read_audio(path, sr=SR) -> np.ndarray:
    """Decode any audio to float32 stereo (n, 2) via ffmpeg."""
    out = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(path), "-f", "f32le", "-ac", "2", "-ar", str(sr),
                          "-"], capture_output=True, check=True).stdout
    return np.frombuffer(out, np.float32).reshape(-1, 2).copy()


def write_wav(path, x: np.ndarray, sr=SR):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    x = np.asarray(x, np.float32)
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    p = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ac", "2", "-ar", str(sr), "-i", "-",
                        "-c:a", "pcm_s24le", str(path)], input=x.astype(np.float32).tobytes(), check=True)
    return path


# ----------------------------------------------------------------------------- narration
def _post(url, payload, retries=4, timeout=180):
    for i in range(retries):
        r = requests.post(url, headers=HEAD, data=json.dumps(payload), timeout=timeout)
        if r.status_code == 200:
            return r
        if r.status_code in (429, 500, 502, 503, 504):
            time.sleep(2 * (i + 1))
            continue
        raise RuntimeError(f"ElevenLabs {r.status_code}: {r.text[:400]}")
    raise RuntimeError("ElevenLabs: retries exhausted")


def tts_segment(text, out_dir: Path, voice="george", model="eleven_multilingual_v2", settings=None,
                prev_text=None, next_text=None, speed=1.0):
    settings = settings or {"stability": 0.42, "similarity_boost": 0.82, "style": 0.32, "use_speaker_boost": True,
                            "speed": speed}
    key = hashlib.sha1(json.dumps([text, voice, model, settings, prev_text, next_text]).encode()).hexdigest()[:14]
    mp3 = out_dir / f"seg_{key}.mp3"
    meta = out_dir / f"seg_{key}.json"
    if not (mp3.exists() and meta.exists()):
        out_dir.mkdir(parents=True, exist_ok=True)
        payload = {"text": text, "model_id": model, "voice_settings": settings}
        if prev_text:
            payload["previous_text"] = prev_text
        if next_text:
            payload["next_text"] = next_text
        r = _post(f"{EL}/v1/text-to-speech/{VOICES.get(voice, voice)}/with-timestamps?output_format=mp3_44100_128",
                  payload)
        d = r.json()
        mp3.write_bytes(base64.b64decode(d["audio_base64"]))
        meta.write_text(json.dumps(d.get("alignment") or d.get("normalized_alignment")))
    align = json.loads(meta.read_text())
    return mp3, align


def words_from_alignment(align, offset=0.0):
    chars = align["characters"]
    st = align["character_start_times_seconds"]
    en = align["character_end_times_seconds"]
    words, cur, cs, ce = [], "", None, None
    for ch, s, e in zip(chars, st, en):
        if ch.isspace():
            if cur:
                words.append({"w": cur, "s": cs + offset, "e": ce + offset})
            cur, cs = "", None
            continue
        if cs is None:
            cs = s
        cur += ch
        ce = e
    if cur:
        words.append({"w": cur, "s": cs + offset, "e": ce + offset})
    return words


def build_narration(segments, out_dir, voice="george", lead_in=0.35, speed=1.0, settings=None,
                    pitch_ratio=0.955):
    """segments: list of dicts {id, text, pause (sec after)}. Returns (vo_wav_path, words, seg_times, total)."""
    out_dir = Path(out_dir)
    clips, words, seg_times = [], [], []
    t = lead_in
    for i, sg in enumerate(segments):
        prev_t = segments[i - 1]["text"] if i else None
        next_t = segments[i + 1]["text"] if i + 1 < len(segments) else None
        mp3, align = tts_segment(sg["text"], out_dir / "tts_cache", voice, prev_text=prev_t, next_text=next_t,
                                 speed=sg.get("speed", speed), settings=settings)
        a = read_audio(mp3)
        # trim leading silence (keep alignment consistent)
        amp = np.abs(a).max(1)
        thr = 10 ** (-45 / 20)
        nz = np.where(amp > thr)[0]
        head = max(0, nz[0] - int(0.02 * SR)) if len(nz) else 0
        tail = min(len(a), nz[-1] + int(0.12 * SR)) if len(nz) else len(a)
        a = a[head:tail]
        off = head / SR
        ws = words_from_alignment(align, t - off)
        seg_times.append({"id": sg["id"], "start": t, "end": t + len(a) / SR, "text": sg["text"]})
        clips.append((t, a))
        words.extend(ws)
        t += len(a) / SR + sg.get("pause", 0.25)
    total = t
    buf = np.zeros((int((total + 1.0) * SR), 2), np.float32)
    for st, a in clips:
        i0 = int(st * SR)
        buf[i0:i0 + len(a)] += a
    raw = out_dir / "vo_raw.wav"
    write_wav(raw, buf)
    # gravitas chain: subtle pitch-down (timing preserved), low-shelf warmth, de-harsh, compression
    vo = out_dir / "vo_processed.wav"
    af = (f"asetrate={SR}*{pitch_ratio},aresample={SR},atempo={1/pitch_ratio:.6f},"
          "highpass=f=55,equalizer=f=120:t=q:w=1.0:g=3.5,equalizer=f=3200:t=q:w=1.2:g=-1.5,"
          "equalizer=f=7500:t=q:w=1.5:g=1.2,"
          "acompressor=threshold=-20dB:ratio=3.5:attack=8:release=120:makeup=3,alimiter=limit=0.95")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(raw), "-af", af, "-c:a", "pcm_s24le", str(vo)],
                   check=True)
    (out_dir / "words.json").write_text(json.dumps({"words": words, "segments": seg_times, "total": total},
                                                   indent=1))
    return vo, words, seg_times, total


# ----------------------------------------------------------------------------- SFX
def el_sfx(name, prompt, dur, cache_dir: Path, influence=0.45):
    cache_dir.mkdir(parents=True, exist_ok=True)
    key = hashlib.sha1(f"{prompt}|{dur}|{influence}".encode()).hexdigest()[:10]
    p = cache_dir / f"{name}_{key}.mp3"
    if p.exists():
        return p
    try:
        r = _post(f"{EL}/v1/sound-generation", {"text": prompt, "duration_seconds": dur,
                                                "prompt_influence": influence}, retries=2, timeout=120)
        p.write_bytes(r.content)
        return p
    except Exception as e:  # quota / plan limits -> procedural fallback
        print(f"  [sfx] ElevenLabs unavailable for {name}: {e}")
        return None


def _env(n, a=0.005, d=0.3, sr=SR):
    t = np.arange(n) / sr
    return np.minimum(t / max(a, 1e-4), 1) * np.exp(-t / d)


def proc_sfx(kind, dur=1.0, seed=0) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    t = np.arange(n) / SR
    if kind == "sub_hit":
        f = 70 * np.exp(-t * 6) + 32
        s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.6)
        s += np.convolve(rng.normal(0, 1, n), np.ones(30) / 30, "same") * np.exp(-t * 30) * 0.8
    elif kind == "boom":
        f = 120 * np.exp(-t * 8) + 38
        s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.0)
        nz = rng.normal(0, 1, n)
        nz = np.convolve(nz, np.ones(60) / 60, "same")
        s += nz * np.exp(-t * 5) * 1.2
    elif kind == "riser":
        nz = rng.normal(0, 1, n)
        out = np.zeros(n)
        # swept band via moving average of decreasing length
        for i, k in enumerate(np.linspace(80, 3, 12)):
            seg = slice(int(n * i / 12), int(n * (i + 1) / 12))
            out[seg] = np.convolve(nz, np.ones(int(k)) / k, "same")[seg]
        tone = np.sin(2 * np.pi * np.cumsum(200 + 900 * (t / dur) ** 2) / SR) * 0.25
        s = (out * 2.5 + tone) * (t / dur) ** 2.2
    elif kind == "whoosh":
        nz = np.convolve(rng.normal(0, 1, n), np.ones(18) / 18, "same")
        s = nz * np.sin(np.pi * t / dur) ** 3 * 2.5
    elif kind == "tick":
        s = np.sin(2 * np.pi * 2400 * t) * np.exp(-t * 300) + rng.normal(0, 1, n) * np.exp(-t * 600) * 0.5
    elif kind == "click":
        s = rng.normal(0, 1, n) * np.exp(-t * 900) + np.sin(2 * np.pi * 1800 * t) * np.exp(-t * 400) * 0.6
    elif kind == "beep":
        s = np.sin(2 * np.pi * 1320 * t) * (t < dur * 0.8) * 0.6
    elif kind == "static":
        s = rng.normal(0, 1, n) * (0.6 + 0.4 * np.sin(2 * np.pi * 13 * t)) * np.exp(-t * 2)
        s = np.convolve(s, [1, -0.6], "same")
    elif kind == "heartbeat":
        s = np.zeros(n)
        for st in (0.0, 0.28):
            i0 = int(st * SR)
            m = n - i0
            tt = np.arange(m) / SR
            s[i0:] += np.sin(2 * np.pi * 55 * tt) * np.exp(-tt * 14)
    elif kind == "shutter":
        s = np.zeros(n)
        for st in (0.0, 0.07):
            i0 = int(st * SR)
            m = min(n - i0, int(0.05 * SR))
            s[i0:i0 + m] += rng.normal(0, 1, m) * np.exp(-np.arange(m) / SR * 120)
    elif kind == "scrape":  # chair legs dragged on floor
        nz = rng.normal(0, 1, n)
        chatter = (np.sin(2 * np.pi * (38 + 25 * t / dur) * t) > 0.2).astype(np.float64)
        band = np.convolve(nz, np.ones(4) / 4, "same") - np.convolve(nz, np.ones(40) / 40, "same")
        s = band * (0.4 + 0.6 * chatter) * np.sin(np.pi * np.minimum(t / dur, 1)) ** 0.6
    elif kind == "thud":
        f = 90 * np.exp(-t * 20) + 45
        s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 14) + \
            np.convolve(rng.normal(0, 1, n), np.ones(25) / 25, "same") * np.exp(-t * 40)
    elif kind == "typing":
        s = np.zeros(n)
        tt = 0.0
        while tt < dur - 0.05:
            i0 = int(tt * SR)
            m = int(0.03 * SR)
            k = np.arange(m) / SR
            s[i0:i0 + m] += (rng.normal(0, 1, m) * np.exp(-k * 700) + np.sin(2 * np.pi * rng.uniform(1500, 2600) * k)
                             * np.exp(-k * 500) * 0.4) * rng.uniform(0.5, 1)
            tt += rng.uniform(0.07, 0.19)
    elif kind == "room":
        nz = rng.normal(0, 1, n)
        s = np.convolve(nz, np.ones(200) / 200, "same") * 6 + np.sin(2 * np.pi * 60 * t) * 0.02
    else:
        raise ValueError(kind)
    s = s.astype(np.float32)
    s /= (np.abs(s).max() + 1e-6)
    return np.stack([s, s * 0.97], 1)


# ----------------------------------------------------------------------------- music
def _lp(x, cutoff):
    """One-pole low-pass (vectorised via FFT for speed)."""
    X = np.fft.rfft(x, axis=0)
    f = np.fft.rfftfreq(x.shape[0], 1 / SR)
    resp = 1 / np.sqrt(1 + (f / cutoff) ** 4)
    return np.fft.irfft(X * (resp[:, None] if x.ndim == 2 else resp), n=x.shape[0], axis=0).astype(np.float32)


def _reverb(x, decay=2.4, mix=0.3, seed=3):
    rng = np.random.default_rng(seed)
    n = int(decay * SR)
    ir_t = np.arange(n) / SR
    ir = rng.normal(0, 1, (n, 2)) * np.exp(-ir_t * 6.9 / decay)[:, None]
    ir[: int(0.012 * SR)] = 0
    ir /= np.sqrt((ir ** 2).sum(0))
    L = x.shape[0] + n
    nfft = 1 << (L - 1).bit_length()
    out = np.fft.irfft(np.fft.rfft(x, nfft, axis=0) * np.fft.rfft(ir, nfft, axis=0), nfft, axis=0)[:x.shape[0]]
    return (x * (1 - mix) + out.astype(np.float32) * mix * 1.6).astype(np.float32)


def note(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def synth_score(total, bpm, root_midi, prog, cues, style="cyber", seed=1):
    """Original procedural underscore.

    prog: list of chord root offsets (semitones from root) per 2 bars, minor chords.
    cues: dict with keys 'drop' (list of (t, dur) silence-drop moments), 'hits' (list of t),
          'risers' (list of (t_end, dur)), 'intensity' (list of (t, level 0..1)).
    """
    rng = np.random.default_rng(seed)
    n = int(total * SR)
    t = np.arange(n) / SR
    beat = 60 / bpm
    out = np.zeros((n, 2), np.float32)
    # intensity envelope
    pts = cues.get("intensity", [(0, 0.5), (total, 1.0)])
    inten = np.interp(t, [p[0] for p in pts], [p[1] for p in pts]).astype(np.float32)

    # --- drone pad: detuned saws on chord tones, low-passed, slow swell
    bar = beat * 4
    chord_len = bar * 2
    pad = np.zeros((n, 2), np.float32)
    for ci in range(int(total / chord_len) + 1):
        off = prog[ci % len(prog)]
        t0 = ci * chord_len
        i0, i1 = int(t0 * SR), min(n, int((t0 + chord_len + 0.6) * SR))
        if i0 >= n:
            break
        tt = np.arange(i1 - i0) / SR
        env = np.minimum(tt / 0.8, 1) * np.minimum((chord_len + 0.6 - tt) / 0.9, 1).clip(0, 1)
        for k, iv in enumerate((0, 3, 7, 12)):
            f = note(root_midi + 12 + off + iv)
            for dt, pan in ((-0.09, 0.3), (0.11, 0.7)):
                ph = 2 * np.pi * f * (1 + dt / 100) * tt + rng.uniform(0, 6)
                saw = 2 * ((ph / (2 * np.pi)) % 1) - 1
                v = saw * env * (0.06 if k else 0.08)
                pad[i0:i1, 0] += v * (1 - pan)
                pad[i0:i1, 1] += v * pan
    pad = _lp(pad, 900 if style == "cyber" else 650)
    out += pad * (0.55 + 0.45 * inten[:, None])

    # --- sub drone
    sub = np.sin(2 * np.pi * note(root_midi) * t) * 0.22 + np.sin(2 * np.pi * note(root_midi - 12) * t) * 0.12
    out += (sub * (0.6 + 0.4 * np.sin(2 * np.pi * t / (bar * 2)) ** 2))[:, None].astype(np.float32)

    # --- pulse bass (8ths) gated by intensity
    pulse = np.zeros(n, np.float32)
    step = beat / 2
    for i in range(int(total / step)):
        st = i * step
        ci = int(st / chord_len)
        f = note(root_midi + prog[ci % len(prog)])
        i0 = int(st * SR)
        m = min(n - i0, int(step * SR))
        tt = np.arange(m) / SR
        acc = 1.0 if i % 2 == 0 else 0.6
        pulse[i0:i0 + m] += (np.sin(2 * np.pi * f * tt) + 0.35 * np.sin(4 * np.pi * f * tt)) * np.exp(-tt * 9) * acc
    gate = ((inten - 0.35) / 0.3).clip(0, 1)
    out += (pulse * gate * 0.32)[:, None]

    # --- ticks / hats
    tick = np.zeros(n, np.float32)
    tick_div = 4 if style == "clock" else 4
    for i in range(int(total / (beat / tick_div * 2))):
        st = i * beat / tick_div * 2
        i0 = int(st * SR)
        m = min(n - i0, int(0.05 * SR))
        tt = np.arange(m) / SR
        hp = rng.normal(0, 1, m)
        hp = hp - np.convolve(hp, np.ones(6) / 6, "same")
        v = hp * np.exp(-tt * (90 if i % 2 else 160)) * (0.9 if i % 2 == 0 else 0.45)
        if style == "clock":
            v = (np.sin(2 * np.pi * 2600 * tt) * np.exp(-tt * 260) + hp * 0.3 * np.exp(-tt * 400)) * \
                (1.0 if i % 2 == 0 else 0.0)
        tick[i0:i0 + m] += v
    tgate = ((inten - 0.2) / 0.3).clip(0, 1)
    out[:, 0] += tick * tgate * 0.06
    out[:, 1] += tick * tgate * 0.075

    # --- arp (cyber) or bell motif (cold war) — sparse, cold
    arp = np.zeros((n, 2), np.float32)
    pattern = (0, 7, 12, 15, 12, 7, 3, 7) if style == "cyber" else (12, 15, 19, 15)
    adiv = beat / 2 if style == "cyber" else beat * 2
    for i in range(int(total / adiv)):
        st = i * adiv
        ci = int(st / chord_len)
        f = note(root_midi + 24 + prog[ci % len(prog)] + pattern[i % len(pattern)])
        i0 = int(st * SR)
        m = min(n - i0, int(adiv * 2.5 * SR))
        tt = np.arange(m) / SR
        tone = (np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(2 * np.pi * f * 2.01 * tt)) * np.exp(-tt * (5 if style == "cyber" else 2.2))
        pan = 0.5 + 0.35 * math.sin(i * 1.7)
        arp[i0:i0 + m, 0] += tone * (1 - pan)
        arp[i0:i0 + m, 1] += tone * pan
    agate = ((inten - 0.45) / 0.25).clip(0, 1)
    out += arp * agate[:, None] * (0.05 if style == "cyber" else 0.04)

    # --- risers, hits
    for (te, d) in cues.get("risers", []):
        r = proc_sfx("riser", d, seed=int(te * 10)) * 0.32
        i0 = max(0, int((te - d) * SR))
        out[i0:i0 + len(r)] += r[: n - i0]
    for th in cues.get("hits", []):
        h = proc_sfx("boom", 2.5, seed=int(th * 10)) * 0.55
        i0 = int(th * SR)
        out[i0:i0 + len(h)] += h[: max(0, n - i0)]

    out = _reverb(out, 2.8, 0.28)
    # --- silence drops before twists (applied after reverb so tails cut hard)
    g = np.ones(n, np.float32)
    for (td, dd) in cues.get("drop", []):
        i0, i1 = int(td * SR), int((td + dd) * SR)
        fade = int(0.05 * SR)
        g[max(0, i0 - fade):i0] = np.minimum(g[max(0, i0 - fade):i0], np.linspace(1, 0.05, min(fade, i0)))
        g[i0:i1] = 0.05
        g[i1:i1 + fade] = np.linspace(0.05, 1, len(g[i1:i1 + fade]))
    out *= g[:, None]
    # gentle fade in/out
    fi = int(0.3 * SR)
    out[:fi] *= np.linspace(0, 1, fi)[:, None]
    fo = int(1.2 * SR)
    out[-fo:] *= np.linspace(1, 0, fo)[:, None]
    out /= (np.abs(out).max() + 1e-6)
    return out * 0.8


# ----------------------------------------------------------------------------- mix
def duck_env(vo: np.ndarray, depth_db=-10.0, attack=0.04, release=0.35):
    lvl = np.abs(vo).max(1)
    win = int(0.02 * SR)
    lvl = np.convolve(lvl, np.ones(win) / win, "same")
    on = (lvl > 0.02).astype(np.float32)
    env = np.zeros_like(on)
    a = 1 - math.exp(-1 / (attack * SR))
    r = 1 - math.exp(-1 / (release * SR))
    # vectorised-ish smoothing by downsampling
    ds = 100
    o = on[::ds]
    e = np.zeros_like(o)
    v = 0.0
    aa = 1 - math.exp(-ds / (attack * SR))
    rr = 1 - math.exp(-ds / (release * SR))
    for i, x in enumerate(o):
        v += (x - v) * (aa if x > v else rr)
        e[i] = v
    env = np.repeat(e, ds)[: len(on)]
    if len(env) < len(on):
        env = np.pad(env, (0, len(on) - len(env)), "edge")
    g = 10 ** (depth_db * env / 20)
    return g.astype(np.float32)


def mix(total, vo_path, music: np.ndarray, sfx_events, out_path, music_gain_db=-15.0, sfx_gain_db=-6.0):
    """sfx_events: list of (t, ndarray stereo or path, gain_db)."""
    n = int(total * SR)
    vo = read_audio(vo_path)[:n]
    vo = np.pad(vo, ((0, n - len(vo)), (0, 0)))
    m = music[:n]
    m = np.pad(m, ((0, n - len(m)), (0, 0)))
    g = duck_env(vo, -9.0)
    bus = vo * 1.0 + m * (10 ** (music_gain_db / 20)) * g[:, None]
    for (t, src, gdb) in sfx_events:
        a = read_audio(src) if isinstance(src, (str, Path)) else src
        i0 = int(t * SR)
        if i0 >= n:
            continue
        seg = a[: n - i0] * (10 ** ((gdb + sfx_gain_db) / 20))
        bus[i0:i0 + len(seg)] += seg
    fo = int(0.25 * SR)
    bus[-fo:] *= np.linspace(1, 0, fo)[:, None]
    tmp = Path(out_path).with_suffix(".pre.wav")
    write_wav(tmp, bus / max(1.0, np.abs(bus).max()))
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(tmp), "-af",
                    "loudnorm=I=-14:TP=-1.0:LRA=9", "-ar", "48000", "-c:a", "pcm_s24le", str(out_path)], check=True)
    tmp.unlink()
    return out_path


# ----------------------------------------------------------------------------- local fallback: Kokoro-82M + DTW word alignment
KOKORO_DIR = Path("/home/user/models")
_kokoro = None
KOKORO_BLEND = {"am_fenrir": 0.45, "am_onyx": 0.33, "am_michael": 0.22}  # deep, gravelly male narrator blend


def _k():
    global _kokoro
    if _kokoro is None:
        from kokoro_onnx import Kokoro
        _kokoro = Kokoro(str(KOKORO_DIR / "kokoro-v1.0.onnx"), str(KOKORO_DIR / "voices-v1.0.bin"))
    return _kokoro


def _style(blend):
    k = _k()
    return sum(k.get_voice_style(v) * w for v, w in blend.items()).astype(np.float32)


def _logmel(a, sr=24000, n_mels=40):
    hop, win = int(0.01 * sr), int(0.025 * sr)
    if len(a) < win:
        a = np.pad(a, (0, win - len(a)))
    frames = np.lib.stride_tricks.sliding_window_view(a, win)[::hop] * np.hanning(win)
    spec = np.abs(np.fft.rfft(frames, 512)) ** 2
    f = np.fft.rfftfreq(512, 1 / sr)
    mel = lambda x: 2595 * np.log10(1 + x / 700)
    edges = np.linspace(mel(60), mel(7600), n_mels + 2)
    hz = 700 * (10 ** (edges / 2595) - 1)
    fb = np.zeros((n_mels, len(f)))
    for i in range(n_mels):
        l, c, r = hz[i], hz[i + 1], hz[i + 2]
        fb[i] = np.clip(np.minimum((f - l) / (c - l), (r - f) / (r - c)), 0, None)
    m = np.log(spec @ fb.T + 1e-8)
    m -= m.mean(0)
    m /= (np.linalg.norm(m, axis=1, keepdims=True) + 1e-6)
    return m.astype(np.float32)


def _dtw_path(A, B):
    cost = 1 - A @ B.T
    n, m = cost.shape
    D = np.full((n + 1, m + 1), np.inf, np.float32)
    D[0, 0] = 0
    for i in range(1, n + 1):
        ci = cost[i - 1]
        Di, Dp = D[i], D[i - 1]
        for j in range(1, m + 1):
            a, b, c = Dp[j - 1], Dp[j], Di[j - 1]
            Di[j] = ci[j - 1] + (a if a <= b and a <= c else (b if b <= c else c))
    i, j, path = n, m, []
    while i > 0 and j > 0:
        path.append((i - 1, j - 1))
        a, b, c = D[i - 1, j - 1], D[i - 1, j], D[i, j - 1]
        if a <= b and a <= c:
            i, j = i - 1, j - 1
        elif b <= c:
            i -= 1
        else:
            j -= 1
    return path[::-1]


def kokoro_segment(text, out_dir: Path, speed=0.92, blend=None, lang="en-us"):
    """Synthesize a segment with Kokoro, align words via DTW against isolated-word renders."""
    import soundfile as sf
    blend = blend or KOKORO_BLEND
    key = hashlib.sha1(json.dumps([text, speed, blend, lang, "v2"]).encode()).hexdigest()[:14]
    wav = out_dir / f"kseg_{key}.wav"
    meta = out_dir / f"kseg_{key}.json"
    if wav.exists() and meta.exists():
        return wav, json.loads(meta.read_text())
    out_dir.mkdir(parents=True, exist_ok=True)
    k = _k()
    st = _style(blend)
    audio, sr = k.create(text, voice=st, speed=speed, lang=lang)
    words = text.split()
    ref, bounds, pos = [], [], 0
    gap = np.zeros(int(0.06 * sr), np.float32)
    for w in words:
        clean = w.strip(".,?!:;…\"'") or w
        a, _ = k.create(clean, voice=st, speed=speed, lang=lang)
        ref.append(a)
        bounds.append((pos, pos + len(a)))
        pos += len(a)
        ref.append(gap)
        pos += len(gap)
    ref = np.concatenate(ref)
    A, B = _logmel(ref, sr), _logmel(audio, sr)
    path = _dtw_path(A, B)
    r2t = {}
    for i, j in path:
        r2t.setdefault(i, []).append(j)
    hop = 0.01
    res = []
    for w, (s, e) in zip(words, bounds):
        fs, fe = int(s / sr / hop), max(int(s / sr / hop) + 1, int(e / sr / hop) - 1)
        fs, fe = min(fs, len(A) - 1), min(fe, len(A) - 1)
        ts = min(r2t.get(fs, [0])) * hop
        te = max(r2t.get(fe, [0])) * hop
        res.append({"w": w, "s": ts, "e": max(te, ts + 0.08)})
    for i in range(1, len(res)):  # monotonic, no overlap
        res[i]["s"] = max(res[i]["s"], res[i - 1]["s"] + 0.05)
        res[i - 1]["e"] = min(res[i - 1]["e"], res[i]["s"] + 0.15)
    sf.write(str(wav), audio, sr)
    meta.write_text(json.dumps(res))
    return wav, res


def build_narration_kokoro(segments, out_dir, lead_in=0.35, speed=0.92, pitch_ratio=0.95, blend=None):
    out_dir = Path(out_dir)
    clips, words, seg_times = [], [], []
    t = lead_in
    for sg in segments:
        wav, ws = kokoro_segment(sg["text"], out_dir / "tts_cache", sg.get("speed", speed), blend)
        a = read_audio(wav)
        amp = np.abs(a).max(1)
        nz = np.where(amp > 10 ** (-45 / 20))[0]
        head = max(0, nz[0] - int(0.02 * SR)) if len(nz) else 0
        tail = min(len(a), nz[-1] + int(0.10 * SR)) if len(nz) else len(a)
        a = a[head:tail]
        off = head / SR
        for w in ws:
            words.append({"w": w["w"], "s": w["s"] - off + t, "e": w["e"] - off + t})
        seg_times.append({"id": sg["id"], "start": t, "end": t + len(a) / SR, "text": sg["text"]})
        clips.append((t, a))
        t += len(a) / SR + sg.get("pause", 0.25)
    total = t
    buf = np.zeros((int((total + 1.0) * SR), 2), np.float32)
    for st_, a in clips:
        i0 = int(st_ * SR)
        buf[i0:i0 + len(a)] += a
    raw = out_dir / "vo_raw.wav"
    write_wav(raw, buf)
    vo = out_dir / "vo_processed.wav"
    af = (f"asetrate={SR}*{pitch_ratio},aresample={SR},atempo={1/pitch_ratio:.6f},"
          "highpass=f=50,equalizer=f=110:t=q:w=1.0:g=4,equalizer=f=280:t=q:w=1.2:g=-1.5,"
          "equalizer=f=3000:t=q:w=1.4:g=1.5,equalizer=f=8000:t=q:w=1.5:g=-2,"
          "acompressor=threshold=-21dB:ratio=3.5:attack=6:release=110:makeup=3.5,alimiter=limit=0.95")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(raw), "-af", af, "-c:a", "pcm_s24le", str(vo)],
                   check=True)
    (out_dir / "words.json").write_text(json.dumps({"words": words, "segments": seg_times, "total": total,
                                                    "provider": "kokoro", "blend": blend or KOKORO_BLEND},
                                                   indent=1))
    return vo, words, seg_times, total


def narration(segments, out_dir, provider="auto", **kw):
    """ElevenLabs George first (per brief); falls back to local Kokoro when quota is unavailable."""
    if provider in ("auto", "elevenlabs"):
        try:
            return build_narration(segments, out_dir) + ("elevenlabs",)
        except RuntimeError as e:
            if provider == "elevenlabs":
                raise
            print(f"[narration] ElevenLabs unavailable -> Kokoro fallback: {str(e)[:160]}")
    return build_narration_kokoro(segments, out_dir, **kw) + ("kokoro",)
