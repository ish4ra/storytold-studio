# StoryTold Studio — Permanent v4.0 Production & Engineering Rules

This repository (`ish4ra/storytold-studio`) is the reusable Remotion documentary & Shorts video engine for StoryTold Studio (9:16 Vertical Shorts/Reels/TikTok and 16:9 Landscape YouTube documentaries).

All contributors and AI coding/production agents working on `main` or any feature branch **must** follow these permanent StoryTold v4.0 creative, YPP monetization-safety, audio, 3D visual, and dual-thumbnail standards.

---

## 1. YPP Monetization & Anti-Repetitive Content Rules (MANDATORY)

1. **Zero Back-to-Back Styling Reuse:**
   - **NEVER** reuse the exact same combination of `hudStyle` + `captionStyle` + `musicStyle` + thumbnail layout two episodes in a row.
   - Always check the most recently published/committed episode under `episodes/` before picking visual, caption, HUD, music, and thumbnail settings for a new episode.
2. **Format Rotation Across Uploads:**
   - Rotate across distinct production formats so the channel demonstrates clear original creative variety:
     - **Pure `@remotion/three` 3D Science** (physics, materials, cutaway explainers, structural mechanics)
     - **3D Engineering / Construction ASMR** (**ONLY** for topics where step-by-step building, assembly, or physical mechanics naturally fit — never forced onto every video)
     - **Deep Space / Ocean** (orbital mechanics, abyssal dives, planetary/underwater environments)
     - **Optional Public-Domain Archival Hybrid** (when authentic historical proof enhances the story)
3. **Archival Media Is Strictly Optional:**
   - Real/archival photos or footage are **OPTIONAL**.
   - **ONLY** include archival media (`archival-clip` or `proofOverlay`) when the owner explicitly requests it or when the story genuinely requires historical visual proof.
   - **NEVER** force archival footage or photos into pure 3D episodes.
4. **Original, Fact-Dense Documentary Scripts (Zero AI Clichés):**
   - **ZERO** generic AI script clichés — banned openings and filler include *"In a world where..."*, *"Have you ever wondered..."*, *"Little did they know..."*, *"What happens next will shock you..."*, and similar templated phrasing.
   - Every script must deliver genuine educational value grounded in **verified dates**, **real names and institutions**, and **exact measurements/numbers**.
5. **Clean Social Copy (Zero Hyphens or Dashes):**
   - Use **ZERO hyphens or dashes** (`-`, `–`, `—`) in social titles, descriptions, hashtags, pinned comments, and publishing copy.
6. **Thumbnail Layout & Title Variety:**
   - Rotate across **4 distinct thumbnail layouts** so the channel grid never looks copy-pasted:
     1. **Movie poster** (cinematic hero visual + bold theatrical title stack)
     2. **Clean 3D cutaway + minimal label** (sleek technical cross-section with minimal typography)
     3. **Editorial magazine** (typographic cover composition with clean hierarchy)
     4. **Before / after comparison** (high-contrast split or state transformation)
   - Vary title structures across consecutive uploads (never repeat the same title template back-to-back).
7. **Project File Preservation (YPP Craft Proof):**
   - **NEVER** delete published episode JSONs (`episodes/*.json`), 3D/2D scene components (`src/components/**`), thumbnail `<Still>` components, or Git history.
   - Keep all production source files cleanly committed on `main` as verifiable proof of original human-directed engineering and creative craft for YouTube Partner Program (YPP) review or appeal.
8. **Long-Form 16:9 Readiness:**
   - Always preserve **16:9 landscape support** (`npm run render:landscape` / `StoryTold-Landscape`) across all shared scenes, overlays, captions, and 3D compositions to support future 4–8 minute mini-documentaries.

---

## 2. Audio, Voice & Music Rules

1. **Banned Music Presets:**
   - **NEVER** use `ticking-doomsday` unless explicitly requested by the owner.
   - **NEVER** use, propose or preview `tragic-requiem`: the owner dislikes this track. The preset stays in the library only for older episodes.
   - **ARCHIVED:** `zimmer-sub-drone` and `aftermath-rain`. The owner dislikes both: **NEVER** use, propose or preview them unless the owner asks to bring them back. The build refuses to preview them and swaps them out.
2. **Cinema-Grade Music Selection & Auditioning:**
   - Always select from the v4.0 cinema-grade music presets in `scripts/music_library.py` (or use **ultra-minimal / zero music** for tactile 3D Engineering/Construction ASMR episodes so the mechanical SFX shine).
   - Generate 15-second music previews (`--preview-music` / `npm run gen:music-previews`) when auditioning or selecting a new soundtrack mood.
   - Use `--music-only` when swapping soundtracks on an existing episode to avoid spending extra TTS credits.
3. **Narrator Voice & Vocal Projection Variety:**
   - Vary narrator voice and provider across genres:
     - `gemini` (`Charon`, `Fenrir`, `Orus`) with genre-tailored `voiceStylePrompt` pacing and emphasis
     - `elevenlabs` documentary voices
     - Human voiceover via `--provider external`
   - Keep vocal projection **clear, grounded, and resonant**. Avoid unintended full-video whispering or monotonous flat delivery.
4. **Procedural Copyright-Free SFX Library (`scripts/sfx_generator.py` & `src/types/episode.ts`):**
   - All built-in SFX are 44.1 kHz stereo 16-bit copyright-free procedural WAVs generated into `public/audio/sfx/` via `npm run gen:sfx`.
   - **Documentary / Broadcast SFX (9):** `impact-boom`, `whoosh`, `alarm-beep`, `heartbeat`, `riser`, `static-burst`, `camera-shutter`, `tick-tock`, `water-splash`.
   - **3D Engineering / Construction ASMR SFX (8):** `crisp-click`, `metal-clank`, `concrete-pour`, `stone-thud`, `cable-snap`, `hydraulic-hiss`, `glass-tap`, `gear-ratchet`.
   - **Loopable ambience beds, 12s (3):** `bed-highland-night`, `bed-low-wind`, `bed-fountain`. Meant for `scene.ambience`, not `scene.sfx`.
   - Keep `scripts/sfx_generator.py` and `BuiltinSfxType` in `src/types/episode.ts` strictly in sync whenever adding new procedural SFX.

---

## 3. 3D Visuals & Dual-Thumbnail Rules

1. **3D Engine Preference (`@remotion/three`):**
   - Prefer **`@remotion/three`** (React Three Fiber + Three.js + custom GLSL shaders + instanced particles + clean geometric cutaway layers) for sleek, deterministic, frame-accurate 3D visuals.
2. **Blender Guardrail:**
   - **NEVER** hand-code crude primitive vehicles, aircraft, or structures in Blender Python (`bpy`).
   - Only use Blender when importing and lighting real, high-detail **CC0 `.glb`** assets.
3. **Mandatory Dual 9:16 Bespoke Remotion `<Still>` Thumbnails:**
   - Every new Short must ship with **TWO** bespoke 9:16 (`1080x1920`) Remotion `<Still>` thumbnails registered in `src/Root.tsx`:
     - **YouTube Shorts thumbnail:** rendered to `out/*-thumb-yt.png`
     - **TikTok safe-zone thumbnail:** rendered to `out/*-thumb-tiktok.png` — must keep the **right 22%** (`x >= 78%`, interaction icons column) and **bottom 28%** (`y >= 72%`, caption/audio chrome) **completely clear of text and critical focal elements**.
4. **Every Video Gets a One of a Kind Thumbnail (OWNER RULE):**
   - Applies to every thumbnail, 9:16 and 16:9. **NEVER** reuse an earlier cover's **font**, **colour palette**, **main picture idea** or **text style**. Only the YouTube and TikTok versions of the same Short may match each other.
   - **BANNED as a default look:** stacked heavy capitals in white plus one accent colour on a dark background. **NEVER** use Anton on a new cover: it is worn out.
   - **Check `docs/thumbnail-log.md` BEFORE designing.** It lists every cover so far. Pick a font that is not in it (open licence, bundled with its `OFL.txt` under `public/fonts/<font>/`), and add a row for the new cover in the same commit.
   - The picture must carry the story by itself. A cutaway or 3D model with a title placed beside it is not a design.
   - **Compare before delivery:** view the new cover at phone size (320 px wide for 16:9, 180 px for 9:16) beside the most recent covers. If it could be mistaken for one of them, or the words cannot be read, redesign it.
   - The four layout rotation in section 1 still applies on top of this rule.

---

## 4. Engineering & Repository Hygiene

- **Verification Commands:**
  - `npm run gen:sfx` — regenerate and verify all procedural 44.1 kHz stereo WAVs under `public/audio/sfx/`
  - `npm run typecheck` — must pass with zero TypeScript errors (`tsc --noEmit`)
  - `npm run gen:music-previews` — generate 15s music preset previews under `out/music-previews/`
  - `npm run render:vertical` / `npm run render:landscape` — render 9:16 and 16:9 compositions
  - `npm run backup -- <label>` — snapshot core engine files before major refactors
- **Never Commit Secrets or Heavy Media Artifacts:**
  - Never commit `.env`, API keys, `.mp4`/`.mov` renders, `out/`, or gitignored generated WAVs (`public/audio/*.wav`, `public/audio/sfx/*.wav`, `public/audio/music/*`).
- **Clean Git History:**
  - Keep commits clean, focused, and properly attributed without AI `Co-authored-by` trailers.
  - Keep `AGENTS.md` synchronized with `CLAUDE.md` whenever permanent studio rules change.

---

## 5. Music Sign-off & TTS Provider

- **ALWAYS propose 2–3 music options and ask the owner before locking the final music**, unless the owner already named the `musicStyle` in the brief. Export auditions first:
  `.venv/bin/python scripts/build_episode.py episodes/<ep>.json --preview-music optA,optB,optC`
  This writes 15s MP3s to `out/music-previews/`. Wait for the owner's pick before the final build or render.
- Never pass `--allow-deprecated-music` on your own initiative.
- **Gemini TTS is the primary free / low-cost cinematic narrator backup** when ElevenLabs credits are low. Use `"voiceProvider": "gemini"` (or `--provider gemini`) with voice `Charon`, `Fenrir` or `Orus` plus a `voiceStylePrompt`. `GEMINI_API_KEY` goes in `.env`.

---

# Engine Reference

## Key Commands

```bash
npm run backup -- <label>     # ALWAYS snapshot core engine files before editing them
npm run typecheck             # tsc --noEmit — must pass before committing
npm run studio                # Remotion Studio preview
npm run render:vertical       # 1080x1920 MP4
npm run render:landscape      # 1920x1080 MP4
npm run render:chunks -- out/<name>-16x9.mp4   # long-form: scene by scene, resumable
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
- `cofferdam3d-hook-cutaway`, `cofferdam3d-sheet-piles`, `cofferdam3d-bracing-pump`, `cofferdam3d-excavate-rebar`, `cofferdam3d-concrete-pour`, `cofferdam3d-extraction-reveal` (Cofferdam Engineering ASMR Short) live in `src/components/animations/cofferdam3d/`. One parametric rig (`CofferdamModel.tsx`, 1 unit = 10 ft) is posed by a plain `CofferdamState`, so all scenes and both thumbnails share the same structure. Mechanical beats read their times from `cues.ts`: keep it in sync with the `sfx` times in the episode JSON. Thumbnails: `StoryTold-Thumb-Cofferdam-YT` / `-TikTok` (`npm run thumbs:cofferdam`).
- `halfbrain3d-hook-split`, `halfbrain3d-seizure-calm`, `halfbrain3d-caltech-scan`, `halfbrain3d-golden-rewire`, `halfbrain3d-stronger-compare`, `halfbrain3d-wonder-ending` (Half a Brain Short) live in `src/components/animations/halfbrain3d/`. The cortex is a sculpted mesh (`cortex.ts`: SDF lobes plus reaction-diffusion folds, seeded, cached per tab), shaded by GLSL in `materials.ts` and drawn through an HDR bloom + grade pass in `HalfBrainStage.tsx`. That pass is a render-priority `useFrame`, which `ThreeCanvas` advances once per frame, so it is the one allowed exception to the no-`useFrame` rule: never animate in it. +x is the person's left; the right hemisphere is the one removed. Beats live in `cues.ts`: keep them in sync with the episode's `sfx` times. Thumbnails: `StoryTold-Thumb-HalfBrain-YT` / `-TikTok` (`npm run thumbs:halfbrain`).
- `cable3d-hook-light`, `cable3d-layers-asmr`, `cable3d-ship-spool`, `cable3d-seaplow-trench`, `cable3d-abyss-repeater`, `cable3d-global-web` (Subsea Internet Cables ASMR Short) live in `src/components/animations/cable3d/`. `Cutaway.tsx` is the parametric cable (gel, copper, insulation, steel, jacket) posed by a plain `CutawayPose`, shared by the assembly scene and both thumbnails. Beats live in `cues.ts`: keep them in sync with the episode's `sfx` times. `CableStage.tsx` runs an HDR depth of field + bloom + grade pass as a render-priority `useFrame` (same allowed exception as halfbrain3d: never animate in it). In GLSL, clamp interpolated distances (`max(vDist, 0.0)`) before `exp()`: MSAA extrapolates them below zero at the horizon and one bad pixel blooms into a disc. `globeData.json` (coastlines + ocean-only corridors, illustrative rather than a cable survey) is baked by `scripts/build_globe_data.mjs`. Thumbnails: `StoryTold-Thumb-SubseaCables-YT` / `-TikTok` (`npm run thumbs:cable`).
- `voice3d-hook-waveform`, `voice3d-air-conduction`, `voice3d-bone-conduction`, `voice3d-bass-boost`, `voice3d-recording-strip` (Recorded Voice ASMR Short) live in `src/components/animations/voice3d/`. The head, skull, jaw and ear are signed distance fields (`anatomy.ts`, `innerEar.ts`) meshed once per tab by `meshing.ts` (about 4s), then posed by a plain `HeadPose` (`HeadModel.tsx`) shared by the scenes and both thumbnails; 1 unit = 10 cm, face toward +z. Mint = air conduction, amber = bone conduction. Beats live in `cues.ts`: keep them in sync with the episode's `sfx` times. `VoiceStage.tsx` uses the same render-priority `useFrame` post pass as cable3d (never animate in it). Cameras match across cuts, so `StoryToldVideo.tsx` and `HudChrome.tsx` skip the per-scene fades and letterbox re-entry for `voice3d` scenes. Thumbnails: `StoryTold-Thumb-RecordedVoice-YT` / `-TikTok` (`npm run thumbs:voice`).
- `truce3d-hook-candles`, `truce3d-carols-snow`, `truce3d-no-mans-land`, `truce3d-football-gifts`, `truce3d-candles-fade` (1914 Christmas Truce Short) live in `src/components/animations/truce3d/`. One surface shader (`shaders.ts`) shades everything by the `KIND` painted in `build.ts`, so new props only need a `Builder` geometry; places are in `sets.ts`, props in `props.ts`, and the greatcoated soldiers (`soldiers.ts`) are signed distance fields posed by a plain `Pose` in `Kit.tsx`. 1 unit = 1 m. `TruceStage.tsx` uses the same render-priority `useFrame` post pass as cable3d (never animate in it); snow, flames, smoke, ribbons and spray sit on the `OVERLAY` layer, drawn after the depth of field so they stay crisp. Beats live in `cues.ts`: keep them in sync with the episode's `sfx` times. Thumbnails: `StoryTold-Thumb-ChristmasTruce-YT` / `-TikTok` (`npm run thumbs:truce`).
- `vault3d-hook-shatter`, `vault3d-locking-bolts`, `vault3d-triple-timelock`, `vault3d-glass-relocker`, `vault3d-sealed-forever` (Bank Vault Glass Trap ASMR Short) live in `src/components/animations/vault3d/`. One parametric door (`VaultModel.tsx`, faces `inner` / `outer` / `closed`) is posed by a plain `VaultState`, shared by the scenes and both thumbnails; `TimeLock.tsx` is the three-movement macro. The glass is always drawn from its own Voronoi shards (`fracture.ts`) and moved in the vertex shader by `burst` seconds, so any frame renders on its own. Beats live in `cues.ts`: keep them in sync with the episode's `sfx` times (scene 4 is timed to the narrator's words). `VaultStage.tsx` uses the same render-priority `useFrame` post pass as cable3d (never animate in it), plus an opaque grab that the glass refracts. Matched cuts work as in `voice3d`. `captionPillAccent: true` (episode JSON) tints the `editorial-highlight` pill with `accentColor`; off by default. Thumbnails: `StoryTold-Thumb-BankVault-YT` / `-TikTok` (`npm run thumbs:vault`).
- `nyos3d-hook-silence`, `nyos3d-unmarked-mystery`, `nyos3d-blood-red-lake`, `nyos3d-soda-pressure`, `nyos3d-limnic-eruption`, `nyos3d-invisible-river`, `nyos3d-degassing-fountains` (Lake Nyos 1986 Short) live in `src/components/animations/nyos3d/`. `terrain.ts` slices one smooth seeded heightfield into real stacked terraces (treads, risers, tiles for culling), built once per tab; contour ink is drawn in the shader at the terrace lips. `NyosModel.tsx` is posed by a plain `NyosState` shared by the scenes and both thumbnails; `cut` opens the half section on the plane z = 0. The gas front is an arc length along the valley paths, and lamps die when it passes them. Plume, spray, bubbles and fountains in `Fx.tsx` are closed form in time, so any frame renders on its own. Beats live in `cues.ts`: keep them in sync with the episode's `sfx` times. `NyosStage.tsx` uses the same render-priority `useFrame` post pass as cable3d (never animate in it). `SceneHeadline` takes a `survey` line that turns the stage label into a small map stamp; only `nyos3d` scenes set it. Thumbnails: `StoryTold-Thumb-LakeNyos-YT` / `-TikTok` (`npm run thumbs:nyos`).
- `nyos3d-doc-*`, `nyos3d-kivu-scale`, `nyos3d-kivu-gas`, `nyos3d-kivu-risk` and `nyos3d-kivu-watt` (The Exploding Lakes of Africa, 16:9 documentary) live beside the Short in `nyos3d/`, exported by `doc.ts`. `NyosDocScenes.tsx` holds the shots; the Short's own scenes stay untouched. `sets.ts` defines extra places (Subum, the Monoun road, the two lakes, Kivu from its real shoreline, the KivuWatt section), each sliced by the same `terrain.ts` code and drawn by `SetModel.tsx`; pass the same `set` to `NyosStage`. `cards.ts` is the `Card` builder for folded card props (huts, trees, truck, barge). Beats follow the narrator's own words: `const at = useSpoken()` then `at('popped', fallbackSec, offsetSec)` (`'lake#2'` = second time the word is said), so there is no cues file to keep in sync. Coastlines in `kivuOutline.json` / `africaOutline.json` come from Natural Earth (public domain). No people or bodies are ever shown. Thumbnail: `StoryTold-Thumb-LakeNyos-Doc-Cover` in `NyosDocCover.tsx` (`npm run thumbs:nyos-doc`); `StoryTold-Thumb-LakeNyos-Doc-16x9` is the rejected first version, kept as history.
- `dogs3d-hook-collar`, `dogs3d-global-dots`, `dogs3d-scent-lifeline`, `dogs3d-ecosystem-ripple`, `dogs3d-oxytocin-bridge`, `dogs3d-empty-doorway` (What If Every Dog Disappeared Short) live in `src/components/animations/dogs3d/`. **Dogs are only ever light:** `dogSdf.ts` is a distance field used to sample points and contour ribbons for `DogLight.tsx`, and is never drawn as a solid body. `Doorway.tsx` (slate, door, brass collar, leash, pawprint) is posed by a plain `RoomLight` whose `warmth` runs from frost blue (0) to amber (1), shared by scenes 1 and 6 and both thumbnails. The human brain comes from `halfbrain3d/cortex.ts`; the canine brain is built in `brains.ts`. Beats tied to `sfx` live in `cues.ts`: keep them in sync with the episode. Every other beat follows the narrator's words through `useSpoken()`, so a new voice take needs no edits. `DogsStage.tsx` uses the same render-priority `useFrame` post pass as cable3d (never animate in it). Dots on the globe are illustrative, not a census. Thumbnails: `StoryTold-Thumb-DogsDisappear-YT` / `-TikTok` (`npm run thumbs:dogs`).
- `sleepeat3d-hook-bite`, `sleepeat3d-rested-6pct`, `sleepeat3d-overdrive-13pct`, `sleepeat3d-microglia-alarm`, `sleepeat3d-wake-question` (Your Brain Eats Itself Short) live in `src/components/animations/sleepeat3d/`. Bright studio on purpose: coral neurons, gold pulses, clear amber astrocytes, white then crimson microglia. `blob.ts` meshes smooth unions of cones on every frame, so arms fuse, coil and tear cleanly; `cells.ts` builds the joint, the cells and the wide network. That network holds exactly 52 synapses with 3 tagged (6%) or 7 tagged (13.5%): keep those counts true to the paper. `BiteScene` (`Bite.tsx`) takes a plain `Joint` and `Eater[]` and is shared by the hook, the overdrive scene and both thumbnails. Beats tied to `sfx` live in `cues.ts`: keep them in sync with the episode. Every other beat follows the narrator through `useSpoken()`. `SynapseStage.tsx` uses the same render-priority `useFrame` post pass as cable3d (never animate in it). These scenes hard cut, hold their last frame, and skip the HUD vignette, grain and scratches. 3D lettering comes from `glyphs.json` (Oswald outlines). Thumbnails: `StoryTold-Thumb-BrainEatsItself-YT` / `-TikTok` (`npm run thumbs:sleepeat`).
- `time3d-hook-frames`, `time3d-clock-vs-mind`, `time3d-young-vs-old-paths`, `time3d-24h-compression`, `time3d-novelty-bloom` (Why Every Year Feels Faster Short) live in `src/components/animations/time3d/`. Bright horology studio on purpose: gold, ivory, crystal and sapphire, **never pink** (the grade pass turns any gold and blue mix to pearl). `parts.tsx` holds the kit (`Clock`, `gearGeo`, `CrystalBrain`, `Cards`, `ThinGlass`, `Label`), shared by the scenes and both thumbnails. Memory pictures are drawn in `CARD_FRAG`, not loaded. `CrystalBrain solid` needs `refract` on `TimeStage`; without `solid` it is a clear shell over the pathways from `paths.ts`. In 9:16 scenes 2 and 3 stack top and bottom; in 16:9 they sit side by side. Beats tied to `sfx` live in `cues.ts`: keep them in sync with the episode. Every other beat follows the narrator through `useSpoken()`. `TimeStage.tsx` uses the same render-priority `useFrame` post pass as cable3d (never animate in it). 3D lettering comes from `glyphs.json` (Playfair Display outlines, only the letters used so far). Only the clock time vs mind time idea and the pathway argument are from Bejan's 2019 paper; the advice to break your routine is from his later interviews. Thumbnails: `StoryTold-Thumb-TimeFaster-YT` / `-TikTok` (`npm run thumbs:time`).
- `demon3d-hook-screwdriver`, `demon3d-critical-gap`, `demon3d-the-slip`, `demon3d-blue-flash`, `demon3d-chalk-map` (Demon Core 1946 Short) live in `src/components/animations/demon3d/`. Floodlit metal lab on purpose: silver beryllium, electric blue, never murky. `CoreModel.tsx` is the one rig (shells and core in true proportion, 1 unit = 2.25 in) posed by a plain `CoreState`, shared by the scenes and both thumbnails; `wedge()` returns the screwdriver pose and the shell angle it holds open, so the blade always touches both rims. The flash is a single swell and decay: **never make it strobe**. No people are shown. `PositionMap.tsx` draws who stood where from Fig. 4 of the Los Alamos accident report (1.5, 3, 6, 8 and 16 ft): keep those distances true to it. The position sketch is documented; chalk marks on the floor are **not**, so never narrate them. `sfx` beats live in `cues.ts`; the slip, flip and closing thud are pinned with `atWord`. `DemonStage.tsx` uses the same render-priority `useFrame` post pass as cable3d (never animate in it). These scenes hard cut, hold their last frame, and skip the HUD vignette and grain. Thumbnails: `StoryTold-Thumb-DemonCore-YT` / `-TikTok` (`npm run thumbs:demon`).
- `captionSteadyPop: true` (episode JSON, `bold-kinetic`) makes long words grow less when spoken, so they never touch their neighbours. `pauseAfterSec` on the last scene of a Short sets its tail (default 0.75 s).
- `captionPop: "#FBBF24"` (episode JSON, `bold-kinetic` or `cinema-serif`) gives larger captions with a heavy dark outline and that active word colour, set a little higher. With `cinema-serif` the words are ivory in the bundled Playfair Display 800. Use it on bright scenes; off by default.
- `animated-scene` accepts `locationTag`. Under `editorial-vox` it renders a clean stage label (amber hairline + caps, no card, pill or paper grain) instead of the serif card.
- `@remotion/three` must match the installed `remotion` version exactly (`npm ls remotion`). R3F stays on v8 while we are on React 18.
- WebGL renderer is set in `remotion.config.ts`: `angle` on macOS, `swangle` (CPU SwiftShader) on Linux; override with `REMOTION_GL=angle|swangle|egl`. `REMOTION_BROWSER=/path/to/chrome-headless-shell` points Remotion at a preinstalled browser (cloud sessions use the Playwright headless shell under `/opt/pw-browsers/`).

## Long-Form 16:9 Documentary Mode (`"pacing": "documentary"`)

Everything below is off unless the episode sets this pacing, so Shorts and older episodes render exactly as before.

- **Narration.** `voiceTake: "name"` on consecutive scenes records them in ONE TTS request, then cuts the take at its silences (fewer requests, more natural flow). Editing any word of a take means recording that whole take again. `pauseAfterSec` sets the silence after a scene. A take that reads faster than 4 words per second is rejected as truncated.
- **Sound.** `ambience: { type, volume, stopAtSec }` lays a quiet loop under a scene; neighbours with the same `type` play as one bed. An `sfx` cue may use `atWord` + `offsetSec` instead of `atSceneSec`. The music breathes down at every chapter card.
- **Picture** (`src/documentary.tsx`). Hard cuts inside a chapter, short dips to charcoal around `chapter-beat` cards. `chapter-beat`, `timeline-stat` and `split-reveal` switch to editorial serif plates (`DocPlates.tsx`). `cinema-subtitle` becomes real subtitles: at most two lines, no highlight, no bounce. Scene cuts land on whole frames.
- **Render in pieces:** `npm run render:chunks -- out/<name>-16x9.mp4`. It renders one muted clip per scene into `out/chunks/`, skips finished ones, then joins them and lays the audio over the top, so an interrupted render resumes and a new score costs no picture time (`--join`). It cannot see code edits: re-render those scenes with `--only id,id`.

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
- **`musicStyle`**: prefer the tick-free v4 cinema-grade presets: `melancholic-cello`, `cold-war-tension`, `deep-ocean-abyss`, `noir-piano-rain`, `midnight-mystery`, `industrial-dread`, `heroic-rise`, `minimal-heartbeat-pad`.

## Architecture Notes

- **Main composition.** `src/StoryToldVideo.tsx` lays out the timeline and renders `HudChrome` (`src/components/hud/`) over the scenes, with `KineticCaptions` on top.
- **Scene text.** `archival-clip`, `omni-clip`, `animated-scene` and `illustrated-scene` render their scene text through `SceneHeadline`. Don't add new hard-coded pills to scenes; extend the HUD profile instead.
- **Legacy episodes.** The pre-v4 episodes are pinned to `"hudStyle": "tactical-hud"`, so changes to that profile affect all of them.
- **Music presets.** New presets go in `PRESET_SPECS` in `scripts/music_library.py`. Keep `tick_mode="none"` and make sure `--verify` passes. Legacy presets must stay byte-identical, so new `PresetSpec` fields need defaults that preserve existing output.
- **Large files.** Archival videos, Omni clips and generated audio are gitignored. Never commit them.
