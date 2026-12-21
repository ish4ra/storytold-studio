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

1. **Banned Default Music Preset:**
   - **NEVER** use `ticking-doomsday` unless explicitly requested by the owner.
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
