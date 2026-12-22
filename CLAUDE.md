# CLAUDE.md — StoryTold Studio

StoryTold Studio is a Remotion (React + TypeScript) engine that turns JSON storyboards in `episodes/` into 9:16 Shorts and 16:9 documentaries. A Python pipeline in `scripts/` produces the narration (TTS), word timestamps, SFX and procedural music, and writes `src/data/active-episode.json`, the manifest Remotion renders.

## Permanent StoryTold Rules (owner directives — always follow)

1. **NEVER reuse the exact same `hudStyle` + `captionStyle` + `musicStyle` two episodes in a row.** Before choosing styles for a new episode, read the most recent episode JSON in `episodes/` (and `src/data/active-episode.json`) and pick a different triple.
2. **NEVER use `ticking-doomsday` unless the owner explicitly requests it.** The owner strongly dislikes repetitive ticking/clicking percussion. Don't propose it, and don't pass `--allow-deprecated-music` on your own initiative.
3. **ALWAYS propose 2–3 music options and ask the owner before locking the final music.** Export auditions first:
   `.venv/bin/python scripts/build_episode.py episodes/<ep>.json --preview-music optA,optB,optC`
   This writes 15s MP3s to `out/music-previews/`. Wait for the owner's pick before the final build or render.
4. **NEVER hand-code crude primitive 3D vehicles or objects from scratch in Blender Python.** Use real CC0 `.glb` models, high-detail AI keyframes, or verified archival media instead.
5. **Gemini TTS is the primary free / low-cost cinematic narrator backup** when ElevenLabs credits are low. Use `"voiceProvider": "gemini"` (or `--provider gemini`) with voice `Charon`, `Fenrir` or `Orus` plus a `voiceStylePrompt`. `GEMINI_API_KEY` goes in `.env`.
6. **Real/archival footage is OPTIONAL — only used when the owner asks for it.** Pure 3D/animated episodes (e.g. `brain3d-*` / `@remotion/three` scenes) stay 100% custom animation: never force archival photos/clips, `archival-clip` scenes or `proofOverlay` PiPs into them.


## Key Commands

```bash
npm run backup -- <label>     # ALWAYS snapshot core engine files before editing them
npm run typecheck             # tsc --noEmit — must pass before committing
npm run studio                # Remotion Studio preview
npm run render:vertical       # 1080x1920 MP4
npm run render:landscape      # 1920x1080 MP4
npm run gen:music-previews    # 15s WAV previews of every active music preset

.venv/bin/python scripts/build_episode.py episodes/<ep>.json                       # full TTS + music build
.venv/bin/python scripts/build_episode.py episodes/<ep>.json --music-only --music-style <preset>
.venv/bin/python scripts/build_episode.py episodes/<ep>.json --preview-music a,b,c # 15s MP3 auditions, no TTS
.venv/bin/python scripts/music_library.py --list | --verify
```

Python setup: `python3 -m venv .venv && .venv/bin/pip install -r requirements.txt`. The music library only needs `numpy`.

Narration notes:
- Raw Gemini TTS takes are cached in `.cache/tts/` (keyed by voice + style prompt + text), so music/tempo rebuilds cost 0 API calls. The free tier allows only a handful of TTS requests per day: avoid needless full rebuilds.
- `"voiceTempo": 1.2` (episode JSON) applies a pitch-preserving ffmpeg `atempo` stretch to slow takes so a Short lands in its 50–60s window without rewriting the script.
- Captions always display the exact script words: Whisper only supplies timings (`snap_to_script`).

### 3D scenes (`@remotion/three`)

- `animated-scene` IDs `brain3d-hook-ignition`, `brain3d-eeg-capture`, `brain3d-heart-stop`, `brain3d-gamma-surge`, `brain3d-memory-echo`, `brain3d-final-question` live in `src/components/animations/brain3d/` (seeded point-cloud geometry in `brainData.ts`, GLSL in `shaders.ts`, reusable `Brain3DStage` / `GlowPoints` / `Filaments` / `GlowRibbon` / `GlowOrb` in `Brain3DStage.tsx`). Drive everything from `useCurrentFrame()` — never `useFrame` or `Math.random` — so renders stay deterministic.
- `sleep3d-hook-awakening`, `sleep3d-rem-dreams`, `sleep3d-paralysis-switch`, `sleep3d-glitch-awake`, `sleep3d-shadow-amygdala`, `sleep3d-release-ending` (Sleep Paralysis Short) live in `src/components/animations/sleep3d/`. They reuse the brain3d kit plus a spinal cord / lock-barrier / aurora / smoke / silhouette geometry module (`sleepData.ts`, cord built in a local frame so `waveZ` travels down it), time-driven GLSL (`sleepShaders.ts`) and a generic `FxPoints` renderer (`blend="normal"` + negative `renderOrder` for dark occluders). Thumbnails: `StoryTold-Thumb-SleepParalysis-YT` / `-TikTok` (`npm run thumbs:sleep`).
- `@remotion/three` must match the installed `remotion` version exactly (`npm ls remotion`). R3F stays on v8 while we are on React 18.
- WebGL renderer is set in `remotion.config.ts`: `angle` on macOS, `swangle` (CPU SwiftShader) on Linux; override with `REMOTION_GL=angle|swangle|egl`. `REMOTION_BROWSER=/path/to/chrome-headless-shell` points Remotion at a preinstalled browser (cloud sessions use the Playwright headless shell under `/opt/pw-browsers/`).

## v4.0 Style Matrix

**`hudStyle`** is set at episode level and defined in `src/hud.tsx`. If omitted, the episode renders as `minimal-cinema`.

| hudStyle | Identity | Default caption | Default archival `fitMode` |
| --- | --- | --- | --- |
| `minimal-cinema` | Zero pills; tiny low-opacity watermark | `netflix-clean` | `full-bleed-kenburns` |
| `netflix-doc` | Thin lower-thirds + accent rule, quiet source credit | `netflix-clean` | `full-bleed-kenburns` |
| `editorial-vox` | Serif headline cards, warm grain, framed plates | `cinema-serif` | `parallax-float` |
| `noir-cinema` | Letterbox, high contrast, red/amber flash on `keyBeat` scenes | `noir-minimal` | `full-bleed-kenburns` |
| `tactical-hud` | Legacy v3 badges, max ONE top tag | theme default | legacy `dossier-frame` |

- **`captionStyle`**: v4 styles are `cinema-serif`, `bold-kinetic`, `netflix-clean`, `noir-minimal`, `editorial-highlight`. Legacy styles are `viral-pop`, `cinema-subtitle`, `glass-pill`, `bold-impact`, `archival-bar`.
- **`musicStyle`**: prefer the tick-free v4 cinema-grade presets: `zimmer-sub-drone`, `melancholic-cello`, `cold-war-tension`, `deep-ocean-abyss`, `noir-piano-rain`, `tragic-requiem`, `midnight-mystery`, `industrial-dread`, `heroic-rise`, `minimal-heartbeat-pad`.

## Architecture Notes

- **Main composition.** `src/StoryToldVideo.tsx` lays out the timeline and renders `HudChrome` (`src/components/hud/`) over the scenes, with `KineticCaptions` on top.
- **Scene text.** `archival-clip`, `omni-clip`, `animated-scene` and `illustrated-scene` render their scene text through `SceneHeadline`. Don't add new hard-coded pills to scenes; extend the HUD profile instead.
- **Legacy episodes.** The pre-v4 episodes are pinned to `"hudStyle": "tactical-hud"`, so changes to that profile affect all of them.
- **Music presets.** New presets go in `PRESET_SPECS` in `scripts/music_library.py`. Keep `tick_mode="none"` and make sure `--verify` passes. Legacy presets must stay byte-identical, so new `PresetSpec` fields need defaults that preserve existing output.
- **Large files.** Archival videos, Omni clips and generated audio are gitignored. Never commit them.
