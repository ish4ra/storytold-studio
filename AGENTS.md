# StoryTold Studio — Agent Operating Rules (`AGENTS.md`)

> Synchronized with [`CLAUDE.md`](CLAUDE.md) (canonical reference). Every AI coding or production agent working in `ish4ra/storytold-studio` must follow these permanent StoryTold v4.0 rules.

---

## 1. YPP Monetization & Anti-Repetitive Content (MANDATORY)

- **No back-to-back reuse:** NEVER reuse the same `hudStyle` + `captionStyle` + `musicStyle` + thumbnail layout two episodes in a row.
- **Rotate upload formats:** Alternate across Pure `@remotion/three` 3D Science, 3D Engineering/Construction ASMR (ONLY when step-by-step building/mechanics naturally fit — never forced onto every video), Deep Space/Ocean, and Optional Public-Domain Archival Hybrid.
- **Archival footage is OPTIONAL:** ONLY include archival photos/video when the owner explicitly asks or the story genuinely requires historical proof. Never force archival media into pure 3D episodes.
- **Zero AI script clichés:** Never use *"In a world where..."*, *"Have you ever wondered..."*, *"Little did they know..."*, or filler hooks. Every script must include verified dates, real names/institutions, exact measurements, and genuine educational value.
- **Zero hyphens or dashes in social copy:** Never use `-`, `–`, or `—` in social titles, descriptions, or copy.
- **Rotate 4 thumbnail layouts & title structures:** Alternate between (1) movie poster, (2) clean 3D cutaway + minimal label, (3) editorial magazine, and (4) before/after comparison, and vary title structures so the channel grid never looks copy-pasted.
- **Preserve project files:** Never delete published episode JSONs, 3D/2D scene components, or Git history — keep them committed cleanly on `main` as proof of original craft for YPP review/appeal.
- **Preserve 16:9 landscape support:** Keep `npm run render:landscape` (`StoryTold-Landscape`) working for 4–10 min mini-documentaries. Long-form episodes use `"pacing": "documentary"` and `npm run render:chunks` (see `CLAUDE.md`).

## 2. Audio, Voice & Music

- **No `ticking-doomsday`:** NEVER use `ticking-doomsday` unless explicitly requested by the owner.
- **No `tragic-requiem`:** NEVER use, propose or preview `tragic-requiem`: the owner dislikes this track. The preset stays in the library only for older episodes.
- **Archived:** `zimmer-sub-drone` and `aftermath-rain`. The owner dislikes both: NEVER use, propose or preview them unless the owner asks to bring them back.
- **Music selection:** Choose from v4.0 cinema-grade music presets (or ultra-minimal/zero music for ASMR episodes) and generate 15s previews (`--preview-music` / `npm run gen:music-previews`) when needed.
- **Voice variety & projection:** Vary narrator voice (`gemini` `Charon`/`Fenrir`/`Orus`, `elevenlabs`, or human `--provider external`) and `voiceStylePrompt` pacing/emphasis per genre. Keep vocal projection clear and resonant; avoid unintended full-video whispering.
- **Procedural SFX (`scripts/sfx_generator.py` & `src/types/episode.ts`):** Maintain all 9 broadcast cues + 8 tactile 3D Engineering/Construction ASMR cues (`crisp-click`, `metal-clank`, `concrete-pour`, `stone-thud`, `cable-snap`, `hydraulic-hiss`, `glass-tap`, `gear-ratchet`) + 3 loopable ambience beds (`bed-highland-night`, `bed-low-wind`, `bed-fountain`).

## 3. 3D Visuals & Dual-Thumbnail Rules

- **Prefer `@remotion/three`:** Use React Three Fiber + Three.js + GLSL shaders + particles + clean geometric layers for sleek 3D visuals.
- **No primitive Blender vehicles:** Never hand-code crude primitive vehicles/planes in Blender Python — only use Blender with real high-detail CC0 `.glb` models.
- **Dual 9:16 Remotion `<Still>` thumbnails:** Every new Short ships with TWO bespoke 9:16 thumbnails:
  - YouTube Shorts: `out/*-thumb-yt.png`
  - TikTok safe-zone: `out/*-thumb-tiktok.png` (keep right **22%** and bottom **28%** completely clear of text)
- **One of a kind thumbnails (owner rule):** Every video, Short or 16:9, gets a cover with a new font, palette, picture idea and text style. NEVER reuse one from an earlier cover, never use Anton on a new cover, and never default to stacked white and accent capitals on a dark background. Check `docs/thumbnail-log.md` BEFORE designing, add a row for each new cover, and compare it at phone size beside the recent covers before delivery.

## 4. Verification & Git Hygiene

- Run `npm run gen:sfx` after editing `scripts/sfx_generator.py`.
- Run `npm run typecheck` (`tsc --noEmit`) before committing — must pass with zero errors.
- Never commit `.env`, API keys, heavy `.mp4` renders, or gitignored generated audio.
- Keep `CLAUDE.md` and `AGENTS.md` in sync whenever studio rules are updated.
