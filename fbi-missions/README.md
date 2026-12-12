# Storytold — FBI Missions (3-part Shorts series)

Three animated vertical Shorts on real FBI operations. Each is 9:16, 1080×1920, 30 fps, 58–62 s, with word-level burned-in captions.

| # | Video | Length | Words | Final file |
|---|---|---|---|---|
| 1 | Operation Trojan Shield / ANOM | 61.6 s | 143 | `01-anom-trojan-shield/final/01_anom_trojan_shield_9x16.mp4` |
| 2 | Silk Road: the Glen Park Library arrest | 58.2 s | 148 | `02-silk-road-library-sting/final/02_silk_road_library_sting_9x16.mp4` |
| 3 | Robert Hanssen: arrest at Foxstone Park | 61.8 s | 153 | `03-hanssen-gray-day/final/03_hanssen_gray_day_9x16.mp4` |

## How it was made
- **Zero Higgsfield.** No Higgsfield tool, API or credit was used. **No Remotion** either.
- **No AI image generation at all.** Every keyframe plate is painted procedurally in Python (NumPy, Pillow, OpenCV). The plates use vector silhouettes, light cones, haze, rim light, ink edges, halftone and a split-tone colour grade, and each video has its own palette: V1 cyber-noir teal, cyan and amber; V2 tungsten neo-noir with red; V3 Cold-War slate rain with red and white tape. Nothing is graded to full black-and-white.
- **Motion and compositing:** done in Python and FFmpeg (`pipeline/motion.py`): a 2.5D camera, camera-tracked UI and screens, whip, glitch, flash and fade transitions, impact shakes, film grain and vignette. Rendering runs on 4 parallel workers that pipe raw frames to libx264. The final mux burns in the `.ass` captions.
- **Captions:** `pipeline/captions.py` builds word-level ASS from the narration's word timings. The active word pops in an accent colour, key terms get a second colour, and the text sits in the platform-safe band at y≈1240.
- **Music and SFX:** an original procedural score and sound effects (`pipeline/audio.py`), side-chain ducked under the voice and loudness-normalised to −14 LUFS.

## ⚠️ Voiceover note
The brief asked for ElevenLabs **George** (not Brian). The ElevenLabs account had **8 of 10,000 credits left (quota_exceeded)**, and its Music API is not on the free plan. So the narration in all three videos uses a **local fallback**: Kokoro-82M with a deep male voice blend, pitched down and EQ'd and compressed for a gravelly read. Word timestamps come from DTW alignment.
To re-voice with George once credits are available (the code tries ElevenLabs first; voice `JBFqnCBsd6RMkjVDRZzb`):
```bash
cd fbi-missions/0X-*/build
python3 -c "import sys; sys.path.insert(0,'../../pipeline'); import audio as A, episode; A.narration(episode.SEGMENTS, '../audio', provider='elevenlabs')"
python3 build.py audio && python3 build.py render
```
(Timings, captions and every overlay cue are derived from `audio/words.json`, so they re-sync automatically.)

## Per-video folder layout
```
research/dossier.md               verified research dossier + line-by-line narration fact check + sources
script/script_and_storyboard.md   timed script + beat-by-beat storyboard
keyframes/PROMPTS.md              keyframe visual prompts (non-Higgsfield) + the painted plates (*.png, meta.json)
build/episode.py                  narration segments
build/keyframes.py                procedural plate painter
build/build.py                    full Python + FFmpeg render script (audio | stills | render)
build/thumbnail.py                thumbnail generator
audio/                            narration, score, final mix, words.json
final/                            final MP4 + captions.ass
thumbnails/                       9:16 and 16:9, branded and unbranded
upload/upload_copy.md             YouTube Shorts, TikTok, Instagram Reels, Facebook Reels, X copy
```

## Rebuild
Requires Python 3 (numpy, scipy, pillow, opencv-python, kokoro-onnx for the local voice) and FFmpeg with libass.
```bash
cd fbi-missions/03-hanssen-gray-day/build
python3 keyframes.py && python3 build.py audio && python3 build.py render && python3 thumbnail.py
```

## Research note
This environment blocked direct fetches of justice.gov, fbi.gov, europol.europa.eu and irp.fas.org. Facts were verified against the indexed text of those primary documents and against major reporting, as documented in each dossier. Single-source or disputed details are flagged in the dossiers and attributed in the narration (for example Hanssen's *reported* first words), or left out.
