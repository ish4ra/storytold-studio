# Petrov 1983 — FFmpeg/Python Higgsfield Short Pipeline (no Remotion)

A reusable template for AI-footage Shorts: Higgsfield keyframes → Cinema Studio clips → word-anchored
FFmpeg edit, procedural inserts, kinetic ASS captions, and a loudness-normalized mix.

| Step | Script | Output (`out/petrov/`, gitignored) |
|---|---|---|
| 1. Config | `episodes/petrov-1983-higgsfield.json` | script, voice settings, shot prompts, style suffix |
| 2. Voiceover | `build_voiceover.py` | `vo.wav`, `vo_words.json` (ElevenLabs Daniel, word timestamps) |
| 3. Pacing | `tighten_vo.py` | `vo_paced.wav`, `words_paced.json` (breaths 0.26 s, dramatic beats, 1.08× tempo) |
| 4. Assets | `fetch_assets.py` + `higgsfield_jobs.json` | keyframes & clips (job IDs are committed for reproducibility) |
| 5. Edit | `edl.py` | 36 cuts anchored to words, 0.25 s dissolves at act changes |
| 6. Inserts | `inserts.py` | amber-CRT / dossier inserts + overlays (readable Cyrillic, numbers, titles) |
| 7. Picture | `build_video.py prep|segments|assemble` | 24→30 fps MCI, Lanczos 720p→1080×1920, grade, `picture.mp4` |
| 8. Audio | `build_audio.py` | 3-preset procedural music arc, procedural SFX, ducking, 2-pass loudnorm |
| 9. Captions | `captions.py` | `captions.ass` (Inter ExtraBold, 2–4 words, active word #E53935) |
| 10. Master | `render_final.py [--preview]` | `petrov-1983-final-1080x1920.mp4` |
| 11. Thumbnails | `thumbnails.py` | 4 concepts × (1080×1920, 1280×720) × (branded, unbranded) + clean plates |

```bash
python3 scripts/petrov/build_voiceover.py
python3 scripts/petrov/tighten_vo.py
python3 scripts/petrov/fetch_assets.py
python3 scripts/petrov/inserts.py
python3 scripts/petrov/build_video.py all
python3 scripts/petrov/build_audio.py
python3 scripts/petrov/captions.py
python3 scripts/petrov/render_final.py
python3 scripts/petrov/thumbnails.py
```

**Higgsfield spend (this episode):** 16 keyframes × 1.25 (gpt_image_2_6, incl. 2 re-rolls) + 14 clips × 25
(Cinema Studio 3.0, 720p, 5 s, 9:16, start_image = keyframe) + 4 thumbnail upscales × 2 ≈ **378 credits**.

**Export spec:** H.264 High, yuv420p, CRF 18, BT.709 tagged, 30 fps · AAC 192 kbps, 48 kHz stereo ·
−14 LUFS integrated, ≤ −1.0 dBTP.

Secrets: the ElevenLabs key comes from the environment or the gitignored `.env`; nothing is stored here.
