# StoryTold (StoryTold Studio) — A–Z Master Handover for Google AI Studio

> **Provenance warning (read first).** This document was compiled from the **repository only** (`ish4ra/storytold-studio`: git history to commit `efb83e5`, README, episode JSONs, scripts, components, docs). The earlier chats were **not available** in the session that wrote this. Anything that lived only in chat (brand voice discussions, rejected ideas, backlog, upload cadence, monetization, publish status, view stats) is marked **"Not discussed here / not recoverable from repo"**. Nothing has been invented.
>
> **Status labels used:**
> - **Owner-Approved (Implemented):** built and committed to the repo. Treat as the owner's de-facto decision, since it exists in the owner's repo. Not a verbal confirmation.
> - **AI Proposal (Not Yet Approved):** suggestions marked as such. No chat evidence of approval.
> - **Pending Idea:** referenced as unfinished in code or docs.
> - **Unknown (ask owner):** needs confirmation.
>
> **Please paste your real chat takeaways into Sections 1, 2, 5 (backlog), 6, 8 where marked ⚠️.**

---

## 0. Project Snapshot

| Item | Value |
|---|---|
| Brand | **StoryTold** (`channelName: "STORYTOLD"` in every episode manifest) |
| Tool | **StoryTold Studio** — reusable Remotion (React/TypeScript) video engine plus Python audio pipeline |
| Repo | `github.com/ish4ra/storytold-studio` (MIT license) |
| Concept | Structured JSON storyboards, custom 2D SVG animation, verified archival media and AI-animated clips become high-retention Shorts (50–75s) and long-form documentaries |
| Formats | 9:16 (1080×1920, Shorts/TikTok/Reels) and 16:9 (1920×1080, YouTube) |
| Rendering | 100% local (macOS and Windows supported), zero cloud-rendering fees |
| Version | `package.json` says `3.0.0`. Docs and commits reference **v3.2** (Hybrid Archival Mode). The package version was never bumped. |
| Latest commit | `efb83e5` (2026-12-11): `useOmniPosterFallback` animatic preview mode |
| Social handles (from README) | YouTube `@storytold-media`, TikTok `@storytold.media`, Instagram `@storytold.media`, Facebook `storytold.meta`, X `@storytoldmedia` |

---

## 1. Brand Vision, Positioning & Audience

**Evidenced in repo (Owner-Approved, Implemented):**
- **Niche:** short, cinematic **historical/true-story documentaries**. Subjects so far: aviation disasters and survival, space-mission survival, naval and deep-sea history, Cold War chess, nuclear disaster heroism.
- **Format identity:** "high-retention Shorts (50–75s) and long-form documentaries". The README says the engine "turns structured JSON storyboards, custom 2D vector animations, and verified archival media into…" videos. Every episode uses `channelName: "STORYTOLD"` and a documentary-style title.
- **Differentiators encoded in the engine:**
  1. Code-driven 2D animated worlds instead of static slideshows. The README says "zero static slideshows".
  2. **Hybrid evidence:** real archival photos and footage mixed with animation, to trigger the viewer reaction "this actually happened".
  3. Verified facts and sources (`sourceCredit` pills, "verified 1945 Navy radio quote", Game 6 chess moves "100% historically verbatim").
  4. Copyright-safe by design: procedural music, public-domain archival only, and an explicit "avoid Getty / AP / Reuters" rule.
- **Tone of voice (inferred from narration and style prompts):** calm, authoritative, suspenseful documentary narrator. The recurring `voiceStylePrompt` is *"Narrate like a gripping, deeply human cinematic documentary narrator—calm authority, rich chesty tone, subtle tension and natural breathing pauses."* Scripts are punchy and fact-dense, with numbers spelled out for TTS ("nineteen seventy-one").
- **Audience:** README targets TikTok / Reels / YouTube Shorts viewers plus YouTube long-form. No audience demographics are in the repo. ⚠️ **Not discussed here / not recoverable from repo.**

**⚠️ Not recoverable:** formal mission statement, channel tagline, persona, competitor analysis, banned topics.

---

## 2. Content Strategy & Viral Storytelling Rules

### 2.1 Story pillars (derived from built episodes — Owner-Approved by implementation)
| Pillar | Episodes |
|---|---|
| Aviation survival and disaster | Juliane Koepcke, Aloha 243 |
| Aviation mysteries | Flight 19, MH370 teaser |
| Space survival | Apollo 13 |
| Deep-sea and naval history | Trieste 1960 |
| Cold War and genius-under-pressure | Bobby Fischer 1972 |
| Nuclear disaster heroism | Chernobyl 3 Divers |

The theme presets suggest additional intended pillars (`valor-memorial` for historical heroes, `noir-coldcase` for true crime and unsolved cases). They are built, but no episode uses `valor-memorial` yet.

### 2.2 Engine-encoded retention rules (Owner-Approved, Implemented — `"pacing": "shorts"`)
- **Length guardrail:** **50–75s** sweet spot. The build script warns if a Short exceeds **75s**.
- **First-2-seconds pattern-interrupt hook:** instant spring punch-in (`viralMotion`), bold `hookBanner`, and a `0.02s` bass impact drop (`autoSfx`).
- **Zero dead air:** silence trimmed from every TTS clip (`trim_silence_wav`) and scene cuts tightened to `0.12s`.
- **Seamless loop (`seamlessLoop: true`):** no end fade-out, so the last phrase flows into frame 0 (stated goal: APV > 100%). Used on Juliane and Aloha. **Turned off** on Trieste and Chernobyl, which end on a comment-bait question instead.
- **Comment-trigger ending (Trieste, Chernobyl):** the final line is *"Be honest: would you have kept diving?"* / *"Be honest: would you have walked in?"*
- **Structure blueprint** (`shorts-viral-template.json`): `hook-0-3s` → `setup-3-18s` → `crisis-18-42s` → `loop-payoff-42-60s`.

### 2.3 Hook patterns actually used (verbatim)
| Episode | Hook banner (`hookBanner`) | Opening narration |
|---|---|---|
| Juliane Koepcke | `FELL 10,000 FT — WALKED OUT ALIVE` | "On Christmas Eve nineteen seventy-one, lightning tore LANSA Flight five-oh-eight apart in mid-air. Her mother whispered, 'Now it's all over'…" |
| Aloha 243 | `NO ROOF AT 24,000 FT — 94 SURVIVED` | "Look closely at this real photograph. Eighteen feet of this Boeing seven-thirty-seven's roof ripped completely off at twenty-four thousand f…" |
| Trieste | `7 MILES DEEP • WINDOW CRACKED` | "Seven miles beneath the ocean, where water pressure crushes steel instantly—their submarine window suddenly cracked like a gunshot." |
| Chernobyl | `MAY 4, 1986 • REACTOR 4 BASEMENT` | "Nine days after Chernobyl exploded, three engineers waded into pitch-black radioactive water beneath the melting core—believing they wouldn't survive." |
| Template | `FELL 10,000 FT — SURVIVED` | Title card `3,000 METERS DOWN` |

**Hook formula (observed, AI-inferred from the above, not stated by owner):** [extreme number or stake] + [impossible-sounding outcome or imminent danger], ideally with a real-footage or real-photo opener ("Look closely at this real photograph…"). Treat as an **observed pattern**, not a confirmed rule.

### 2.4 Scriptwriting style rules (observed across all JSONs)
- Numbers and dates spelled out phonetically for TTS ("nineteen seventy-one", "five-oh-eight").
- Short, declarative sentences with em-dash turns ("—").
- Fact-checked quotes only. Commit `cae6712` replaced a quote with a "verified 1945 Navy radio quote". Chess moves are verified (see 3.6).
- Caption phrasing is polished to **avoid single-word line breaks** (commits `cae6712`, `cabca35`).
- Each scene has an `id` such as `hook-…`, `…-climax`, `…-loop`, and a `badge` / `locationTag` chip.

**⚠️ Not recoverable:** formal topic-selection criteria, banned topics, fact-check policy, sensitivity rules for tragedy content, A/B hook testing results.

---

## 3. Visual Direction, Art Style & Editing

### 3.1 Scene types (Owner-Approved, Implemented — `src/components/scenes/`)
`animated-scene` (custom 2D SVG), `archival-clip` (photo or video, Ken Burns, callouts), `omni-clip` (Gemini Omni AI-animated video), `radar-map`, `radio-transcript`, `title-card`, `chapter-beat`, `evidence-card`, `split-reveal`, `timeline-stat`, `illustrated-scene`. The README badge says "10 Scene Templates", but 11 scene files exist now because `omni-clip` was added after the badge.

### 3.2 Theme presets (`themePreset`, exact hex values from README)
| Preset | Use | Palette |
|---|---|---|
| `apollo-space` | Space | `#040710` + Mission Orange `#F97316` + Cyan `#38BDF8` |
| `modern-radar` | Modern aviation and tech | `#060A12` + Radar Cyan `#38BDF8`, scanlines |
| `vintage-archive` | 1940s, historical, naval | `#0D0A07` + Antique Brass `#D9A441`, editorial serif, compass rose, 16mm grain |
| `abyssal-ocean` | Deep sea | `#030B0F` + Sonar Teal `#14B8A6` |
| `misty-mountain` | Rainforest and alpine | `#080D0B` + Mist Mint `#34D399` + Flare Orange `#F97316` |
| `valor-memorial` | Heroes and memorials | `#0B0809` + Honor Gold `#EAB308` + Crimson `#DC2626`, serif |
| `noir-coldcase` | True crime and cold cases | `#08080A` + Cold Silver `#E2E8F0` + Case Red `#EF4444` |

### 3.3 Caption styles (`captionStyle`)
`viral-pop` (rapid 3-word spring bounce — **default for all Shorts**), `cinema-subtitle` (clean Netflix-style — used on the long-form Apollo and Flight 19), `glass-pill`, `bold-impact`, `archival-bar`.
Note: the README text says "4 caption styles" in one heading, but the table lists 5.

### 3.4 Archival and hybrid rules (Owner-Approved, Implemented)
- **Hybrid modes:** pure 2D, full-frame archival, or **70/30 hybrid**.
- **4 archival color grades:** `authentic`, `vintage-bw`, `film-warm`, `tactical-dark`.
- **Callouts:** pulsing red focus ring, yellow highlighter sweep, `SOURCE` pill, blinking era stamp.
- **`proofOverlay` PiP:** tilted real photo or looping clip pops onto any scene, with an auto `camera-shutter` SFX.
- **Aloha:** "dossier-frame archival view".
- **Source whitelist:** NASA, US Navy, NOAA, NARA, Wikimedia Commons (PD or CC BY with credit), Internet Archive, Pexels, Pixabay. **Avoid Getty, AP, Reuters.**

### 3.5 AI-animated style (Gemini Omni 1.2 Flash) — Chernobyl (Owner-Approved, Implemented)
- **Style tag:** `arcane-3d-painterly-noir`. This is an Arcane-inspired hand-painted 3D graphic-novel look: "olive-grey Soviet wetsuits, teal-and-amber lighting".
- **Method:** first-frame image (`refs/0X-….jpg`) plus an animation prompt per 10s clip.
- **Prompt formula (verbatim structure, see Section 5.4):**
  `Animate the attached stylized painterly 3D [frame type] in one [camera move] shot, strictly preserving the Arcane hand-painted [style anchors] … [action beats with timing] … Ambient sound only: [list]. No spoken dialogue, no music, no text overlays.`
- **Grade:** `gradeMode: "native"`. Ambient audio is kept at `ambientVolume: 0.22`.
- **Fallback:** `useOmniPosterFallback` shows a Ken Burns animatic from the reference stills for free previews when the MP4s are not generated.

### 3.6 Bobby Fischer "Aura Edit" (Owner-Approved, Implemented)
- **Style:** 2-act edit. Act 1 is narration over cinema-frame archival photos plus a 3D chessboard. After the beat drop, Act 2 is music-driven with flash words (e.g. `GAME 6`, `41. Qf4!!`).
- **Framing:** 2.35:1 breathing cinema letterbox bars, with photos uncropped ("uncropped cinema photo framing" fix in commit `c648a4c`).
- **3D chessboard:** **must be chess-legal and historically verbatim.** Act 1 shows `1.c4 e6 2.Nf3 d5 3.d4 Nf6 4.Nc3 Be7 5.Bg5`; Act 2 shows the Move 41 endgame `41.Qf4` (1-0, Spassky resigns). The fix was explicit: "legal Game 6 animated chessboard".
- **Unbranded Personal variant:** a prop disables **all** StoryTold branding ("zero StoryTold branding anywhere") for a personal-profile version.
- **Bespoke poster:** double-exposure ghost 9:16 documentary poster (`FischerPosterThumb.tsx`).

### 3.7 Thumbnails and posters
- `ThumbnailStill.tsx` is a Remotion thumbnail composer (added with Aloha).
- Bespoke posters exist for Fischer (double-exposure ghost) and Trieste (porthole, `TriestePosterThumb.tsx`).
- **⚠️ No formal thumbnail rulebook is in the repo.** Pattern: a bespoke, episode-specific poster per hero Short.

### 3.8 Explicitly rejected or fixed visuals (from fix commits; chat dislikes ⚠️ not recoverable)
- Cropped / awkward photo framing → fixed to uncropped cinema framing (`c648a4c`).
- Single-word caption line breaks → fixed (`cae6712`, `cabca35`).
- Illegal or non-historical chess positions → replaced with verified Game 6 (`c648a4c`).
- Duplicate Apollo preview in README → replaced with Juliane GIF (`c981b76`).
- Static slideshows → engine philosophy is to avoid them.
- The Chernobyl `valve` scene prompt says "No text overlays / no text or labels" to keep AI clips text-free, since text is added by Remotion.

---

## 4. Audio, Voiceover & Music Decisions

### 4.1 Voice (Owner-Approved, Implemented)
- **Primary / default for all new Shorts:** ElevenLabs, voice **`brian`**. Provider list: `brian, daniel, george, adam, callum`.
- **Alternatives built:** Gemini 2.5 Flash TTS (`Charon`, `Fenrir`, `Orus`, with a `voiceStylePrompt`), local Kokoro-82M (`bm_george`, `am_onyx`, `kokoroSpeed 0.91`, used in Flight 19), external human audio (`--provider external`), and Edge-TTS (`en-US-ChristopherNeural`, `-3%` rate, `-2Hz` pitch, used in the MH370 teaser).
- **Word-sync:** ElevenLabs native `/with-timestamps`, or local `faster-whisper`.
- **Credit conservation rule:** `produce_omni_episode.py` skips TTS if the active episode audio is already built, "to save credits".
- **Keys:** `.env` with `ELEVENLABS_API_KEY` and `GEMINI_API_KEY` (gitignored). **Never commit keys.**

### 4.2 Music
- **Rule:** zero Content ID risk. The 20 **original procedural** scores (`scripts/music_library.py`) are the default.
- **Preset → episode mapping (Implemented):**
  - Apollo 13, Flight 19, Juliane → `snowfall`
  - Aloha, Chernobyl → `ticking-doomsday`
  - Trieste → `abyssal-dive`
- **20 presets:**
  - Aura / Dark Synth: `aura-dark-synth`, `aura-phonk-drift`, `aura-ethereal-void`, `aura-cyber-noir`
  - Mystery: `mystery-pulse`, `cold-case-box`, `radar-midnight`, `unsolved-archive`
  - Survival: `survival-tension`, `storm-catastrophe`, `jungle-labyrinth`, `abyssal-dive`
  - Emotional: `snowfall`, `valor-elegy`, `aftermath-rain`, `dawn-rescue`
  - Space / Thriller: `apollo-orbit`, `cosmic-horizon`, `ticking-doomsday`, `shadow-stalker`
- **Ducking:** typical `normalVolume 0.28–0.30`, `duckedVolume 0.12–0.13`. Snowfall ducking is a stated v2 feature.
- **Zero-credit swap:** `--music-only --music-style <preset>` or `--music-src audio/music/<file> --music-start <sec>`. Use this to change music without re-spending ElevenLabs credits.
- **External library (gitignored `public/audio/music/`):** Karl Casey @ White Bat Audio (credit required), StockTune / FreeToUse (check card), Liborio Conti (no attribution), Scott Buckley (CC BY 4.0, credit), Kevin MacLeod / Myuu (CC BY 4.0, credit), YouTube Audio Library.
- **Fischer edit:** uses the track **"Stress Relief"** (`public/audio/music/stress-relief.mp3`, **not committed**; gitignored). The beat drop is at song **48.065s** and the end at **75.85s**. ⚠️ **Licensing for "Stress Relief" is not documented in the repo — verify before monetized/public upload.** This is an open risk, particularly given the "zero Content ID" rule above. The "unbranded personal variant" suggests personal use.

### 4.3 SFX (Implemented — `scripts/sfx_generator.py`)
9 procedural stereo cues: `impact-boom, whoosh, alarm-beep, heartbeat, riser, static-burst, camera-shutter, tick-tock, water-splash`. `autoSfx: true` places them automatically. Fischer adds wooden chess slam, clock ticks and a drop boom.

---

## 5. Episode Pipeline, Ideas Backlog & Status

> **Publish status is unknown for all episodes.** The repo records builds, not uploads. Treat "Built" as "ready or rendered", and ask the owner which are live.

### 5.1 Built (in repo)
| # | Episode | File / location | Length | Type / Theme |
|---|---|---|---|---|
| 1 | **MH370 — 38 Minutes to Silence** | `episodes/mh370-teaser.json` | short teaser | Edge-TTS, first showcase |
| 2 | **Flight 19 — Five Bombers. Zero Trace.** | `flight-19-full.json` | long-form (12 scenes) | `vintage-archive`, Kokoro |
| 3 | **Apollo 13 — Explosion 320,000 Kilometers From Home** | `apollo-13-animated.json` | 2m38s (9 scenes) | `apollo-space`, 2D animated |
| 4 | **Juliane Koepcke — The Girl Who Fell 10,000 Feet Into the Amazon** | `juliane-koepcke-shorts.json` | 65s, 7 scenes ("Director's Cut") | `misty-mountain`, seamless loop |
| 5 | **60-Second Viral Shorts Blueprint** | `shorts-viral-template.json` | ~60s | Template |
| 6 | **Aloha Airlines Flight 243 — The Boeing 737 That Landed Without a Roof** | `aloha-243-hybrid.json` | 89s (7 scenes) | `modern-radar`, hybrid archival, seamless loop |
| 7 | **Bobby Fischer 1972 — Aura Edit** | `src/data/fischer-aura-manifest.json` + `build_fischer_edit.py` | 58.7s (drop at 30.9s) | 2-act aura edit |
| 8 | **7 Miles Underwater: Their Submarine Window Cracked (Mariana Trench, 1960)** | `trieste-1960-hybrid.json` | ~54s, 6 scenes | `abyssal-ocean`, hybrid, not looped |
| 9 | **The 3 Men Who Walked Into Chernobyl's Flooded Basement (1986)** | `chernobyl-3-divers-omni.json` | ~58s, 6 × 10s Omni clips | `noir-coldcase`, accent `#F97316` |

### 5.2 In progress / blocked on assets (evidence-based)
- **Chernobyl Omni clips:** the 6 `.mp4` files (`public/omni/chernobyl-3-divers/*.mp4`) are **gitignored and not in the repo**. Only the 6 reference stills exist. The most recent commit added the poster-fallback animatic for previewing without them. **Unknown whether the clips were ever generated or the episode rendered.** ⚠️
- **Trieste real footage:** `trieste-dive-1960.mp4` is fetched by `fetch_trieste_media.py` and is gitignored. Only the 4 photos are in the repo.
- **Aloha archival:** 4 images in repo (`n73711-before.jpg`, `after-accident.jpg`, `fuselage-left.jpg`, `fuselage-diagram.png`).
- **Fischer archival photos:** in gitignored `public/archival/fischer/`.
- Rendered MP4s go to `out/` (gitignored), so no render outputs exist in the repo.

### 5.3 Scripted / planned and Backlog
- **No unscripted backlog list exists in the repo.** ⚠️ **Not discussed here / not recoverable.**
- Implicit candidates (**AI Proposals — Not Yet Approved**): a `valor-memorial` episode (preset unused), an `aura-*` music Short, and re-doing earlier Shorts with Omni clips.

### 5.4 Exact Omni prompts and assets (verbatim, `episodes/chernobyl-3-divers-omni.json`)
Common settings: `durationSec: 10`, `styleTag: "arcane-3d-painterly-noir"`, `firstFrameImage: omni/chernobyl-3-divers/refs/0N-….jpg`, `ambientAudio: true`, `ambientVolume: 0.22`, `gradeMode: "native"`.

**Scene 1 `hook-flooded-basement`** (tag `CHERNOBYL • MAY 4, 1986`, badge `REACTOR 4 • BUBBLER POOL`, highlight `3 MEN VS. A SECOND EXPLOSION`, SFX `impact-boom` @0.04s vol 0.56, `water-splash` @1.2s vol 0.26)
> Animate the attached stylized painterly 3D graphic-novel frame in one continuous cinematic shot, strictly preserving the Arcane-inspired hand-painted brushwork, olive-grey Soviet wetsuits, and teal-and-amber lighting. Smooth slow tracking camera pushes forward behind the three divers as they wade deliberately deeper into the dark rippled radioactive water. Their narrow tungsten flashlight beams sweep slowly across concrete pillars and dripping rusted pipes while glowing molten orange cracks in the ceiling pulse softly, dripping glowing sparks and curling dense steam upward. Subtle underwater ripples expand from every heavy step. Ambient sound only: echoing heavy footsteps sloshing through water, distant deep industrial rumble, faint irregular Geiger counter clicks, dripping water. No spoken dialogue, no music, no text overlays.

**Scene 2 `molten-core-threat`** (tag `20,000 TONS OF TRAPPED WATER`, badge `THERMAL STEAM THREAT`, highlight `20,000 TONS OF WATER BELOW`)
> Animate the attached stylized painterly 3D cutaway diagram in one continuous vertical camera tilt moving slowly downward from the blazing molten reactor core toward the flooded basement chamber below. Keep the exact Arcane hand-painted 3D art style and zero text. White-hot orange-crimson corium oozes and drips slowly through fractured concrete slabs, sending glowing embers and violent bursts of steam downward; tiny glowing droplets fall into the dark teal bubbler pool below, erupting in small hissing splashes as surface ripples spread ominously. Ambient sound only: intense low fiery crackle, concrete groaning under heat, sharp sizzling steam bursts when droplets hit water. No spoken dialogue, no music, no text or labels.

**Scene 3 `three-volunteers`** (tag `ANANENKO • BEZPALOV • BARANOV`, badge `ONLY 3 VOLUNTEERS`, highlight `ONLY ONE KNEW THE VALVES`)
> Animate the attached stylized painterly 3D character frame smoothly in one steady cinematic push-in shot, preserving the exact faces, olive-grey Soviet wetsuits, respirators, goggles, and hand-painted Arcane texture style. Steam drifts softly behind the three resolute Soviet engineers in the damp concrete corridor. The center engineer clicks on and raises his heavy yellow-brass waterproof lantern, casting a bright warm cone through floating mist while all three exchange a brief solemn nod, pull their protective goggles down over their eyes, and begin stepping forward into the dark corridor. Ambient sound only: metallic lantern switch click, muffled rubber wetsuit creaks, quiet tense breathing, water dripping from overhead pipes. No spoken dialogue, no music, no text overlays.

**Scene 4 `flashlight-blackout`** (tag `TOTAL DARKNESS • SUB-LEVEL`, badge `LAMP FAILURE`, highlight `THEIR LIGHT DIED IN THE DARK`)
> Animate the attached stylized painterly 3D close-up frame in one claustrophobic handheld-feel camera shot, keeping the exact Arcane graphic-novel style and diver suit design. Waist-deep in dark rippling water, the diver slides his black-gloved hand carefully along the wet rusted pipe as steam swirls around his goggles. Three seconds in, his yellow waterproof lantern flickers violently twice with a sharp electrical sputter and dies completely, plunging the corridor into near-total suffocating darkness lit only by faint cold blue-teal reflections on the water and his wet goggles as he keeps feeling blindly forward along the steel pipe. Ambient sound only: frantic rapid Geiger counter crackling, electrical lamp flicker and snap-off, heavy muffled breathing inside respirator, dark water lapping. No spoken dialogue, no music, no text.

**Scene 5 `valve-turn-climax`** (tag `DRAIN VALVES • OPENED`, badge `VALVES BROKEN FREE`, highlight `WATER BEGAN TO DRAIN`)
> Animate the attached stylized painterly 3D close-up frame in one intense dynamic camera shot, strictly preserving the Arcane hand-painted textures and crimson-iron valve wheel. The heavy black-gloved hands grip tightly and strain with trembling force against the rusted red gate-valve wheel; rusty water splashes off the spokes until the jammed wheel suddenly breaks loose with a shudder and spins rapidly counter-clockwise. Immediately, the dark water around the pipe begins swirling furiously downward into a powerful draining vortex with rising mist and dramatic droplets catching warm rim light. Ambient sound only: loud rusted metal screech and clunk as the valve breaks free, followed by the massive thunderous roar of rushing water draining through giant underground pipes. No spoken dialogue, no music, no text.

**Scene 6 `survivors-dawn-twist`** (tag `THE UNBELIEVABLE TWIST`, badge `ALL 3 SURVIVED`, highlight `ALL THREE MEN SURVIVED`)
> Animate the attached stylized painterly 3D hero frame in one slow triumphant pull-back shot, strictly preserving the Arcane graphic-novel art style and the three engineers' faces and drenched olive-grey wetsuits. Steam curls lazily off their wet suits as the three exhausted men step slowly out of the dark smoky concrete bunker doorway into warm golden morning sunlight. The man on the left rubs his brow in quiet relief, the center man exhales deeply looking up toward the dawn sky, and water drips onto the sunlit concrete floor as golden rays break through mist above the distant cooling tower. Ambient sound only: soft morning wind, gentle water dripping from wetsuits, quiet exhausted exhale, distant calm air. No spoken dialogue, no music, no text.

**Chernobyl narration (verbatim):**
1. "Nine days after Chernobyl exploded, three engineers waded into pitch-black radioactive water beneath the melting core—believing they wouldn't survive."
2. "Above them, molten fuel was burning through concrete toward twenty thousand tons of trapped water—threatening a catastrophic second steam explosion across Europe."
3. "Someone had to drain the pools by hand. Alexei Ananenko—who knew the valve locations—volunteered alongside Valeri Bezpalov and Boris Baranov."
4. "Inside the flooded labyrinth, Geiger counters screamed—then their waterproof lamp died. Trapped in pitch blackness, they felt blindly along a rusted steel pipe."
5. "Straining underwater, they found both massive iron valves and wrenched them open—until a deafening roar echoed through the basement. The water was draining."
6. "Rumors said they died within weeks. The truth? All three survived—two lived for decades, saving millions. Be honest: would you have walked in?"

**Fischer Act 1 narration (verbatim):**
1. "Reykjavik, nineteen seventy-two. For twenty-four years, the Soviet Union owned world chess. Standing alone against thirty Soviet grandmasters: Bobby Fischer."
2. "Down two to nothing after forfeiting game two, haunted by cameras and unbearable pressure, the world was sure he had broken."
3. "Then came game six. Abandoning his signature opening for the first time in his life, Fischer played c-four—and dismantled Boris Spassky like a symphony."
4. "When Spassky finally resigned... even his enemy stood up and applauded."

**Trieste closing line (verbatim):** "With a cracked window, they somehow made it back alive—and nobody dared return for fifty-two years. Be honest: would you have kept diving?"

**Fact-check flags for the owner (AI observations, not decisions):** Chernobyl script says "Nine days after" while the tag says `MAY 4, 1986`; the explosion was April 26, which is 8 days earlier, so verify the wording. The Chernobyl "two lived for decades" claim needs a source check. The Fischer "first time in his life" opening claim should be verified. Trieste's "nobody dared return for fifty-two years" should be verified (the next crewed Challenger Deep dive was 2012).

---

## 6. Platform, Growth & Monetization Strategy

**Evidenced:**
- Platforms: YouTube (Shorts and long-form), TikTok, Instagram Reels, Facebook, X (README badges and handles).
- Both 9:16 and 16:9 exports are first-class.
- Monetization-safety rule: no strict-license press agencies, and procedural or credited music only, to "keep monetization 100% safe from DMCA takedowns".
- APV/loop focus: `seamlessLoop` aims to push average percentage viewed past 100%.
- SEO-friendly title pattern in recent episodes: `[Specific shocking fact]: [Hook] ([Place, Year])`, e.g. "7 Miles Underwater: Their Submarine Window Cracked (Mariana Trench, 1960)".
- Pinned-comment / comment-bait CTA: "Be honest: would you have…?"

**⚠️ Not discussed here / not recoverable from repo:** upload cadence, per-platform captions/hashtags, posting times, channel analytics, monetization status (YPP/Creator Rewards), sponsorship plans, community strategy.

---

## 7. Technical / Workflow Decisions & Constraints

### 7.1 Stack
- **Remotion 4.x**, React 18, TypeScript 5.7. Scripts: `studio`, `render:vertical`, `render:landscape`, `render:both`, `gen:sfx`, `gen:music-previews`, `backup`, `omni:dry-run`, `omni:produce`, `typecheck`.
- **Python** (venv `.venv`): `numpy, soundfile, kokoro-onnx, faster-whisper, edge-tts`.
- **Key flow:** `episodes/*.json` → `scripts/build_episode.py` (TTS, word sync, trim, music, SFX) → `src/data/active-episode.json` → Remotion render → `out/*.mp4`.
- **One active episode at a time:** `active-episode.json` currently holds Chernobyl.
- **Versioned backups:** `npm run backup -- <label>` writes `backups/<date>_<label>/` **before any core-engine refactor**. 4 snapshots exist (v2.2, v3.0, v3.1 ×2).

### 7.2 Budget and credit constraints (from script docstrings)
- **Google AI Pro Flow credits ($20/mo plan):** `gflow` backend. Documented estimates: **180 credits for 6 × 10s clips @ 720p, 60 credits for a 360p `--draft` pass**. Pricing tiers change at ≤10s vs >10s.
- **Gemini API alternative:** paid-tier key, model `gemini-omni-1.2-flash` (API) or `omni-1.2-flash` (gflow). Clips may be 3–15s.
- **ElevenLabs credits:** treated as scarce. Use `--music-only` swaps and TTS-skip logic.
- **Dry-run first:** `--dry-run` spends 0.
- **Conversational Omni edits** are only on the `api` backend: `--edit <scene> "<instruction>"`.
- **Local rendering:** macOS and Windows both supported. ⚠️ The user's mention of an M1 Mac and a Windows PC is **not in the repo**, so it is unverified.

### 7.3 Known repo quirks / debt (AI observations)
- `package.json` is still `3.0.0` while the docs say v3.2.
- The README scene count is stale (10 listed, 11 exist, `omni-clip` is undocumented) and the Project Structure omits newer episodes and the Aloha / Trieste / Fischer / Omni files.
- The Fischer episode has no `episodes/*.json`; it uses a bespoke manifest and its own build script.
- Large media (mp4, mp3, wav, `public/archival/fischer/`) is gitignored, so a fresh clone **cannot render** several episodes until assets are regenerated (`fetch_trieste_media.py`, `build_fischer_edit.py`, Omni generation).

---

## 8. Open Questions, Rejected Approaches & Next Steps

### 8.1 Open questions (⚠️ ask the owner)
1. Which episodes are published, and where? What are their results?
2. Were the Chernobyl Omni clips generated, and was the episode rendered? Did the Arcane-style look pass review?
3. Is the "Stress Relief" track licensed for public monetized use?
4. Upload cadence, hashtag set and caption templates.
5. Is the long-form (16:9) line continuing, or is the focus now Shorts only?
6. Is Higgsfield (an MCP server was available in the session that wrote this) part of the intended toolchain, or is Gemini Omni / Flow the only AI-video path?

### 8.2 Dead-ends / fixes to not repeat (from commit history)
- Don't ship single-word caption breaks.
- Don't use cropped photos. Use the uncropped cinema frame.
- Don't animate illegal or unverified chess moves.
- Don't leave unverified quotes. Use verified ones.
- Don't commit API keys (`.env` is gitignored) or heavy media.
- Per-scene duration propagation was a bug fixed in `5d740f1`. Watch for regressions when editing custom 2D animations.
- Back up before core-engine changes.

### 8.3 Next steps (**AI Proposals — Not Yet Approved**)
1. Run `npm run omni:dry-run`, then a `--draft` (60-credit) pass on Chernobyl, then the full 720p pass, and render.
2. Fact-check flagged claims (Section 5.4) before publishing.
3. Resolve the "Stress Relief" licensing, or swap with `--music-only` presets for monetized uploads.
4. Sync docs: bump the version to 3.2, document `omni-clip` and the new episodes in the README.
5. Pick the next episode from the owner's backlog (not in repo).

---

## 9. AI Studio Handoff Instructions (paste as system rules)

```text
You are continuing the StoryTold / StoryTold Studio project for its owner.

SOURCE OF TRUTH
1. The repository (ish4ra/storytold-studio) and this handover. If they conflict, the repo wins. Ask the owner when a preference is not documented. Never invent stats, specs, publish status, or past decisions.

NON-NEGOTIABLE PREFERENCES (Owner-Approved by implementation)
- Brand name: StoryTold (channelName "STORYTOLD"). Dark, cinematic, documentary tone; calm authoritative narrator; verified facts only.
- Shorts: 50–75 seconds, "pacing": "shorts", viral-pop captions, a hookBanner, pattern-interrupt in the first 2 seconds, zero dead air, autoSfx, viralMotion. Use seamlessLoop for loop endings, or end on a comment-bait question ("Be honest: would you have…?").
- Numbers/dates are spelled out for TTS. Avoid single-word caption breaks.
- Default voice: ElevenLabs "brian". Protect credits: use --music-only swaps and never regenerate TTS needlessly.
- Music must be copyright-safe: the 20 procedural presets by default, or credited CC/royalty-free tracks. Never suggest Content-ID-risky tracks.
- Archival sources: NASA, US Navy, NOAA, NARA, Wikimedia Commons, Internet Archive, Pexels, Pixabay. Never Getty, AP, Reuters. Always include a sourceCredit pill.
- Chess or technical content must be legal and historically verbatim.
- AI-animated clips (Gemini Omni 1.2 Flash): follow the Chernobyl prompt formula ("Animate the attached … frame in one … shot, strictly preserving … Ambient sound only: … No spoken dialogue, no music, no text overlays."). Text is added by Remotion, never baked into the AI clip. Dry-run first. Estimate Flow credits (6 × 10s @ 720p = 180; 360p draft = 60).
- Back up before changing core engine files (npm run backup -- <label>).
- Never commit .env keys or heavy media. Do not open pull requests unless asked.

HOW TO WORK
- Label every output as: Owner-Approved, AI Proposal (Not Yet Approved), or Pending Idea. Present proposals as options, not decisions.
- Do not contradict the style, voice, music or sourcing rules above. If a request would, flag the conflict and ask.
- Before new episodes: confirm topic, hook, and the unverified fact checks from Section 5.4.
- Items marked ⚠️ in this handover are unknown. Ask the owner rather than assuming.
```

---
*Compiled from repository evidence on 2026-12-15. Update the ⚠️ sections with chat-derived decisions before treating this as final.*
