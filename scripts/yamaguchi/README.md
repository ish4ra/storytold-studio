# Yamaguchi 1945 — Stylized Anime FFmpeg/Python Short Pipeline (no Remotion)

Second episode on the Petrov pattern (`scripts/petrov/` on the Petrov branch), re-tuned for a **hand-painted 1990s
theatrical anime** look instead of photorealism: painted keyframes first, then image-to-video, then a word-anchored
FFmpeg edit with washi-paper text cards, kinetic ASS captions and a loudness-normalized mix.

| Step | Script | Output (`out/yamaguchi/`, gitignored) |
|---|---|---|
| 1. Config | `episodes/yamaguchi-1945-higgsfield.json` | script, voice, style suffix, 15 shot prompts, 3 thumbnail prompts |
| 2. Voiceover | `build_voiceover.py` | `vo.wav`, `vo_words.json` (ElevenLabs **George**, `eleven_multilingual_v2`, word timestamps) |
| 3. Pacing | `tighten_vo.py` | `vo_paced.wav`, `words_paced.json` (breaths ≤ 0.45 s, dramatic beats before each flash) |
| 4. Assets | `fetch_assets.py` + `higgsfield_jobs.json` | keyframes, clips, thumbnail plates (job IDs + spend ledger committed) |
| 5. Edit | `edl.py` | 29 cuts anchored to words; speed / punch-in / whiteout / from-white / pop options |
| 6. Inserts | `inserts.py` | washi-paper date cards with ink clocks (8:15 / 11:02), animated train map, 二重被爆者 card, end card, overlays |
| 7. Picture | `build_video.py prep\|segments\|assemble` | 24→30 fps frame-duplication (cel-safe), Lanczos 720p→1080×1920, per-act grade, `picture.mp4` |
| 8. Audio | `build_audio.py` | 5-preset procedural score, procedural SFX (cicadas, bomber drone, tinnitus, train, clock, glass), ducking, 2-pass loudnorm |
| 9. Captions | `captions.py` | `captions.ass` (Inter ExtraBold, 2–4 words, active word #FFB300) |
| 10. Master | `render_final.py [--preview]` | `yamaguchi-1945-final-1080x1920.mp4` |
| 11. Thumbnails | `thumbnails.py` | 3 concepts × (1080×1920, 1280×720) × (branded, unbranded) → `docs/thumbnails/yamaguchi-1945/` |

```bash
python3 scripts/yamaguchi/build_voiceover.py
python3 scripts/yamaguchi/tighten_vo.py
python3 scripts/yamaguchi/fetch_assets.py
python3 scripts/yamaguchi/inserts.py
python3 scripts/yamaguchi/build_video.py all
python3 scripts/yamaguchi/build_audio.py
python3 scripts/yamaguchi/captions.py
python3 scripts/yamaguchi/render_final.py
python3 scripts/yamaguchi/thumbnails.py
```

## What changed vs. Petrov (and why)
- **Keyframe-first anime style.** Every shot starts from a `gpt_image_2_6` painted still (style suffix + "flat cel shading,
  ink linework, watercolor backgrounds, no 3D, no photograph"); the clip model only animates it, so the look never drifts to photoreal.
- **Model A/B.** H10 (bandaged figure on the twilight train) was animated by both Cinema Studio 3.0 and Seedance 2.5 from the
  same keyframe. Both held the style; Cinema Studio kept crisper linework and richer parallax at 25 vs 35 credits, so it won.
  The Seedance take is reused as shot H10B.
- **No motion interpolation.** Petrov used `minterpolate` (MCI); on line art it smears and warps, so 24→30 fps is done by
  frame duplication, which reads as authentic cel timing.
- **Flags.** The image model kept adding Rising Sun ensigns; those keyframes were re-rolled and the keyframe suffix now ends
  with "no flags or banners anywhere".
- **requests, not urllib** for ElevenLabs: urllib rewrites the header to `Xi-api-key`, which the credential-injecting proxy ignores.

## Higgsfield spend (this episode) — 445.75 credits
| Item | Credits |
|---|---|
| 15 keyframes `gpt_image_2_6` high 1k (incl. H15) | 18.75 |
| 4 keyframe re-rolls (flags) | 5.00 |
| A/B test on H10: Cinema Studio 3.0 + Seedance 2.5 | 60.00 |
| 14 more Cinema Studio 3.0 clips (720p, 5 s, 9:16, start_image = keyframe) | 350.00 |
| 6 thumbnail plates `gpt_image_2_6` high 2k (3 concepts × 9:16 + 16:9) | 12.00 |

**Export spec:** H.264 High, yuv420p, CRF 18, BT.709 tagged, 30 fps · AAC 192 kbps, 48 kHz stereo ·
−14 LUFS integrated, ≤ −1.0 dBTP.

Secrets: the ElevenLabs key comes from the environment / proxy or the gitignored `.env`; nothing is stored here.
