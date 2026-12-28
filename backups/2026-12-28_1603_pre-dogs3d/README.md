<p align="center">
  <img src="docs/banner.svg" alt="StoryTold Studio — Reusable Documentary Video Engine" width="100%" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Remotion-4.x-38BDF8?style=flat-square&logo=react&logoColor=white" alt="Remotion 4" />
  <img src="https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Formats-9%3A16_%26_16%3A9-F97316?style=flat-square" alt="Dual Aspect Ratios" />
  <img src="https://img.shields.io/badge/Scenes-10_Templates-A855F7?style=flat-square" alt="10 Scene Templates" />
  <img src="https://img.shields.io/badge/Themes-7_Presets-D9A441?style=flat-square" alt="7 Theme Presets" />
  <img src="https://img.shields.io/badge/Version-4.0_Creative_%26_Audio-F43F5E?style=flat-square" alt="v4.0" />
  <img src="https://img.shields.io/badge/Music-27_Tick--Free_Scores-EC4899?style=flat-square" alt="27 Original Copyright-Free Scores" />
  <img src="https://img.shields.io/badge/Audio-ElevenLabs_%7C_Gemini_TTS_%7C_Kokoro-10B981?style=flat-square" alt="Multi-Provider TTS" />
  <img src="https://img.shields.io/badge/License-MIT-64748B?style=flat-square" alt="MIT License" />
</p>

<p align="center">
  Turn structured JSON storyboards, custom 2D vector animations, and verified archival media into <strong>high-retention Shorts (50–75s) and long-form documentaries</strong> in both <strong>9:16 Vertical</strong> (TikTok / Reels / Shorts) and <strong>16:9 Landscape</strong> (YouTube) — rendered 100% locally with zero cloud-rendering fees.
</p>

<p align="center">
  <a href="https://www.youtube.com/@storytold-media" target="_blank"><img src="docs/badges/youtube.svg" alt="StoryTold on YouTube" height="50" /></a>&nbsp;&nbsp;<a href="https://www.tiktok.com/@storytold.media" target="_blank"><img src="docs/badges/tiktok.svg" alt="StoryTold on TikTok" height="50" /></a>&nbsp;&nbsp;<a href="https://www.instagram.com/storytold.media/" target="_blank"><img src="docs/badges/instagram.svg" alt="StoryTold on Instagram" height="50" /></a>
  <br />
  <a href="https://www.facebook.com/storytold.meta/" target="_blank"><img src="docs/badges/facebook.svg" alt="StoryTold on Facebook" height="50" /></a>&nbsp;&nbsp;<a href="https://x.com/storytoldmedia" target="_blank"><img src="docs/badges/x.svg" alt="StoryTold on X" height="50" /></a>
</p>

---

## Visual Showcase

### Live 2D Animated Scenes & Multi-Theme Presets
> One reusable Remotion engine — auto-playing real rendered scenes across **Apollo Space**, **Misty Mountain (Viral Shorts)**, and **Vintage 1945 Archive** aesthetics.

<table>
  <thead>
    <tr>
      <th width="33%" align="center">Apollo 13 — 2D Cutaway Explosion<br />(<code>apollo-space</code>)</th>
      <th width="33%" align="center">Juliane Koepcke — 10,000 FT Drop<br />(<code>misty-mountain</code>)</th>
      <th width="33%" align="center">Flight 19 — Naval Chart<br />(<code>vintage-archive</code>)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td width="33%" align="center"><img src="docs/previews/apollo-explosion.gif" alt="Apollo 13 Cutaway Explosion" width="260" /></td>
      <td width="33%" align="center"><img src="docs/previews/juliane-fall.gif" alt="Juliane Koepcke 10,000 FT Autorotation Drop" width="260" /></td>
      <td width="33%" align="center"><img src="docs/previews/vintage-chart.gif" alt="Flight 19 Vintage Chart" width="260" /></td>
    </tr>
  </tbody>
</table>

### 16:9 Landscape Documentary Output

| Official Radio Console & Live Waveform | Radar Telemetry Reconstruction |
| :---: | :---: |
| ![Radio Console](docs/previews/landscape-radio.png) | ![Radar Telemetry](docs/previews/landscape-radar.png) |

---

## Architecture Pipeline

```mermaid
flowchart LR
    A["Episode Storyboard\n(episodes/*.json)"] --> B["Audio & Sync Builder\n(scripts/build_episode.py)"]
    B --> C["Voiceover Provider\nElevenLabs / Gemini 2.5 TTS\nKokoro Local / External MP3"]
    B --> D["Exact Word Sync\nNative Timestamps or\nLocal faster-whisper"]
    B --> E["20 Procedural Scores\nor Custom MP3 + 9 SFX"]
    M["Hybrid Archival Media\n(public/archival/)"] --> G
    C & D & E --> F["Synced Manifest\n(src/data/active-episode.json)"]
    F --> G["Remotion Studio\n2D SVG + Archival Hybrid"]
    G --> H["9:16 Vertical MP4\n(1080×1920)"]
    G --> I["16:9 Landscape MP4\n(1920×1080)"]
```

---

## StoryTold Permanent Creative Rules

> These rules are permanent and apply to every episode (they are mirrored for AI agents in [`CLAUDE.md`](CLAUDE.md)).

1. **Never repeat the look.** Never reuse the exact same `hudStyle` + `captionStyle` + `musicStyle` combination two episodes in a row. Check the previous episode before you pick.
2. **No `ticking-doomsday`.** Never use `ticking-doomsday` (or any repetitive ticking/clicking percussion) unless the owner explicitly asks for it. The build swaps it for `cold-war-tension` unless you pass `--allow-deprecated-music`.
3. **Music is the owner's call.** Always propose 2–3 music options, export previews (`--preview-music a,b,c`), and ask the owner before locking the final score.
4. **No crude primitive 3D.** Never hand-code crude primitive 3D vehicles or objects from scratch in Blender Python. Use real CC0 `.glb` models, high-detail AI keyframes, or verified archival media.
5. **Gemini TTS is the low-cost narrator backup.** When ElevenLabs credits are low, use `--provider gemini` with `Charon`, `Fenrir` or `Orus` plus a `voiceStylePrompt`.

---

## v4.0 Creative & Audio Upgrade

### 5 Visual Identities (`hudStyle`)
Set `"hudStyle"` at episode level. When you omit it, the episode renders as **`minimal-cinema`**. Older episodes are pinned to `"tactical-hud"`. If you leave `captionStyle` out, the identity's paired caption style is used.

| `hudStyle` | Look | Paired `captionStyle` |
| :--- | :--- | :--- |
| `minimal-cinema` *(default)* | No top pills, highlighter bar or stacked badges. A tiny low-opacity `STORYTOLD` corner watermark, full-bleed visuals and soft grain. | `netflix-clean` |
| `netflix-doc` | HBO/Netflix documentary look. Full-bleed visuals, a thin-sans lower-third (location/year) with an accent rule, a cold-open hook title, and a quiet source credit only on archival scenes. | `netflix-clean` |
| `editorial-vox` | Magazine look. Bold serif headline cards on cream paper, warm film grain and paper tone, and archival shots framed as floating plates (`parallax-float`). | `cinema-serif` |
| `noir-cinema` | Breathing letterbox (2.35:1 on 16:9, slim bars on 9:16), a high-contrast desaturated grade and a heavy vignette. A red/amber edge flash fires only on key beats (`keyBeat: true` or a `callout.highlightHeadline`). | `noir-minimal` |
| `tactical-hud` *(legacy)* | The v3 badge/callout look, cleaned up so **at most ONE top tag** shows. Priority: hook, then scene `badge`, then era/location, then channel. | theme default |

Mark any scene with `"keyBeat": true` to trigger the noir accent flash.

### `archival-clip` Framing (`fitMode`)
| `fitMode` | Behaviour |
| :--- | :--- |
| `full-bleed-kenburns` | Fills the whole 9:16/16:9 frame with a slow, wide zoom/pan, sub-pixel gate weave, 16mm film grain, and a dark gradient vignette so captions stay readable. Default for minimal, netflix and noir. |
| `parallax-float` | An edge-to-edge editorial plate (88% width) with a gentle 3D tilt/float, soft deep shadow, an animated warm light leak and a blurred backdrop, so the photo never sits as a tiny box in empty space. Default for editorial. |
| `dossier-frame` / `cover` | Legacy v3 framing (tactical-hud). |

### 10 Caption Styles (`captionStyle`)
**New in v4:**
- `cinema-serif`: editorial serif in cream, with a gold active word and a soft shadow. Best for historical and dramatic stories.
- `bold-kinetic`: heavy condensed uppercase with a crisp black outline and subtle glow. The active word scales up smoothly with no bounce.
- `netflix-clean`: medium sans on a subtle dark gradient backing, in natural 4–5 word phrases.
- `noir-minimal`: wide-tracked all-caps in stark white, with one crimson/amber keyword per phrase.
- `editorial-highlight`: clean white text, with a dark-glass pill that glides behind the active word.

**Legacy (still supported):** `viral-pop` · `cinema-subtitle` · `glass-pill` · `bold-impact` · `archival-bar`

---

## Core Capabilities

### 10 Modular Scene Templates (`src/components/scenes/`)
Every scene adapts cleanly to both **9:16** and **16:9** safe zones and supports optional Picture-in-Picture **`proofOverlay`** archival cards:

| Scene Type | Use Case | Highlights |
| :--- | :--- | :--- |
| `animated-scene` | **Custom 2D animated storytelling** | Code-driven SVG vector worlds (spacecraft cutaways, lightning strikes, autorotation drops, explosions, jungle survival — zero static slideshows) |
| `archival-clip` | **Real photos & public-domain footage** | `<OffthreadVideo>` & Ken Burns archival photos with shutter flash, blinking era stamp, tactical red focus ring (`callout`), yellow highlighter sweep & source credit pill |
| `radar-map` | Flight, naval & search tracks | Animated SVG radar sweep, moving beacon, anomaly alerts, live telemetry HUD |
| `radio-transcript` | ATC, NASA & distress calls | Real frequency spectrum (`@remotion/media-utils`) for archival clips, speaker cards, flatline signal-loss state |
| `title-card` | Documentary hook opener | Animated radar rings / vintage compass rose, case-file stamp, glowing divider |
| `chapter-beat` | Act dividers for 2–3 min pacing | Watermarked chapter numeral, glowing rule, tension hook |
| `evidence-card` | Investigative dossiers | Framed evidence visual, case badge, staggered verified facts & source citation |
| `split-reveal` | Contrasts & turning points | Dual-panel comparison (stacked on 9:16, side-by-side on 16:9) |
| `timeline-stat` | Scale, impact & chronology | Animated number counters + chronological milestone cards |
| `illustrated-scene` | Narrative art & atmospheric plates | 2.5D Ken Burns camera motion, atmospheric particles, stat cards & outro CTA |

### v3.2 Hybrid Archival Evidence Mode (`public/archival/`)
Switch seamlessly between **pure 2D animation**, **full-frame real archival footage/photos**, or **hybrid 70/30 documentary storytelling**:
- **Full-Frame `archival-clip` Scenes:** Layer Ken Burns motion, 4 documentary color grades (`authentic`, `vintage-bw`, `film-warm`, `tactical-dark`), pulsing red focus rings, animated yellow highlighter bars, and clean `SOURCE` pills over NASA, Wikimedia Commons, Internet Archive, or Pexels/Pixabay media.
- **Picture-in-Picture `proofOverlay` Cards:** Pop a tilted real archival photo or looping video card onto **any** 2D `animated-scene` mid-narration (with automatic `camera-shutter` SFX) to trigger instant *"this actually happened"* viewer curiosity.
- See [`public/archival/README.md`](public/archival/README.md) for copyright-safe sources and ready-to-copy JSON snippets.

### 7 Built-In Story Theme Presets (`themePreset`) & 5 Caption Styles (`captionStyle`)

| Theme Preset | Best For | Visual Identity |
| :--- | :--- | :--- |
| `apollo-space` | Space missions & orbital survival | Deep Cosmic `#040710` + Mission Orange `#F97316` & Instrument Cyan `#38BDF8` |
| `modern-radar` | Modern aviation, cyber & tech mysteries | Obsidian `#060A12` + Radar Cyan `#38BDF8`, digital scanlines |
| `vintage-archive` | 1940s / historical & naval mysteries | Warm Charcoal `#0D0A07` + Antique Brass `#D9A441`, editorial serif, compass rose & 16mm grain |
| `abyssal-ocean` | Deep-sea survival, caves & submarines | Mariana Black-Teal `#030B0F` + Sonar Teal `#14B8A6` |
| `misty-mountain` | Rainforest, mountain crashes & alpine survival | Foggy Pine `#080D0B` + Mist Mint `#34D399` & Flare Orange `#F97316` |
| `valor-memorial` | Historical heroes & memorials | Smoke Obsidian `#0B0809` + Honor Gold `#EAB308` & Crimson `#DC2626`, editorial serif |
| `noir-coldcase` | True crime & unsolved cold cases | Pitch Noir `#08080A` + Cold Silver `#E2E8F0` & Case Red `#EF4444` |

**5 Caption Styles:** `viral-pop` *(rapid 3-word spring bounce)* · `cinema-subtitle` *(clean Netflix-style text)* · `glass-pill` · `bold-impact` · `archival-bar`

### 27 Original Copyright-Free Procedural Music Presets (`scripts/music_library.py`)
100% locally synthesized 44.1 kHz stereo documentary scores with **zero Content ID risk** across YouTube Shorts, Reels, and TikTok — plus external MP3/WAV support in [`public/audio/music/`](public/audio/music/README.md) and **zero-credit `--music-only` swapping**:

| Category | Built-In Presets (`musicStyle`) |
| :--- | :--- |
| **Aura & Dark Synth** | `aura-dark-synth` · `aura-phonk-drift` · `aura-ethereal-void` · `aura-cyber-noir` |
| **Mystery & Cold Case** | `mystery-pulse` · `cold-case-box` · `radar-midnight` · `unsolved-archive` |
| **Survival & Disaster** | `survival-tension` · `storm-catastrophe` · `jungle-labyrinth` · `abyssal-dive` |
| **Emotional & Heroic** | `snowfall` · `valor-elegy` · ~~`aftermath-rain`~~ *(archived)* · `dawn-rescue` |
| **Space & Thriller** | `apollo-orbit` · `cosmic-horizon` · ~~`ticking-doomsday`~~ *(DEPRECATED, do not use by default)* · `shadow-stalker` |
| **v4 Cinema-Grade** *(zero ticking/clicking)* | ~~`zimmer-sub-drone`~~ *(archived)* · `melancholic-cello` · `cold-war-tension` · `deep-ocean-abyss` · `noir-piano-rain` · `tragic-requiem` · `midnight-mystery` · `industrial-dread` · `heroic-rise` · `minimal-heartbeat-pad` |

The 9 active **v4 Cinema-Grade** scores are slow, deep and atmospheric: warm sub-bass swells, bowed cello and string pads, deep brass drones, melancholic piano, choir-like pads and slow cinematic tension. Every one runs through a warm master low-pass. `python scripts/music_library.py --verify` checks every preset for NaN and peak problems, and runs a click/tick onset detector on the v4 scores.

> ⚠️ **`ticking-doomsday` is DEPRECATED / DO-NOT-USE-BY-DEFAULT.** The owner strongly dislikes repetitive ticking/clicking percussion. Unless `--allow-deprecated-music` is passed, the build substitutes `cold-war-tension` (with a warning) and `--preview-music` refuses it. It is also left out of `npm run gen:music-previews`. The same block applies to **`zimmer-sub-drone`** and **`aftermath-rain`**, archived because the owner dislikes them.

### v3 High-Retention Viral Shorts Engine (`"pacing": "shorts"`)
- **Zero Dead Air Audio Trimming:** Strips leading/trailing silence from every TTS clip (`trim_silence_wav`) and tightens scene cuts to `0.12s` so momentum never drops.
- **50–75s Retention Guardrail:** Warns automatically if a Shorts script exceeds the 75-second high-APV sweet spot.
- **First-2-Second Pattern-Interrupt Hook:** Instant spring punch-in (`viralMotion`), optional bold `hookBanner`, and `0.02s` bass impact drop (`autoSfx`).
- **9 Built-In Procedural Stereo SFX (`scripts/sfx_generator.py`):** `impact-boom`, `whoosh`, `alarm-beep`, `heartbeat`, `riser`, `static-burst`, `camera-shutter`, `tick-tock`, `water-splash`.
- **Seamless Loop Mode (`seamlessLoop: true`):** Removes end fade-outs so the final phrase flows straight back into Frame 0 (boosting APV past 100%).
- **Versioned Backups (`npm run backup`):** Snapshots core engine files into `backups/<date>_<label>/` before every major engine refactor.

### Multi-Provider Voiceover & Smart Audio Engine
- **ElevenLabs (`--provider elevenlabs`)** — Real documentary voice actors (`brian`, `daniel`, `george`, `adam`, `callum`) with native `/with-timestamps` word sync.
- **Gemini 2.5 Flash TTS (`--provider gemini`)**: the **primary free / low-cost cinematic narrator backup** when ElevenLabs credits are low. Use `Charon`, `Fenrir` or `Orus` with a `voiceStylePrompt` for acting direction. A deep cinematic default prompt applies automatically.
- **Kokoro-82M Local (`--provider kokoro`)** — Free offline neural TTS (`bm_george`, `am_onyx`) + local `faster-whisper` word alignment.
- **External Human Audio (`--provider external`)** — Drop any `.mp3`/`.wav` recording and auto-sync every caption via local `faster-whisper`.
- **Archival Audio Clips & Smart Ducking** — Attach real radio/ATC clips (`audioClip`) to pause narration, drive live frequency waveforms, and duck background music smoothly.

---

## Quick Start (macOS & Windows)

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/ish4ra/storytold-studio.git
cd storytold-studio
npm install
npx remotion browser ensure
```

### 2. Set Up the Python Audio Pipeline
```bash
# macOS / Linux
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt

# Windows (PowerShell)
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
```

### 3. Configure Optional Free Voiceover API Keys (Local `.env`)
Create a local `.env` file in the project root *(automatically gitignored)*:
```env
ELEVENLABS_API_KEY=your_elevenlabs_key
GEMINI_API_KEY=your_google_ai_studio_key
```

### 4. Build Audio, Preview Live & Render MP4
```bash
# Generate narration, exact word timestamps & copyright-free score
.venv/bin/python scripts/build_episode.py episodes/juliane-koepcke-shorts.json

# Audition all 27 active copyright-free music presets (15s stereo WAVs -> out/music-previews/)
npm run gen:music-previews

# v4: export 15s MP3 previews of 2–3 options for the owner BEFORE the final render (0 TTS credits)
.venv/bin/python scripts/build_episode.py episodes/trieste-1960-hybrid.json --preview-music deep-ocean-abyss,melancholic-cello,noir-piano-rain
.venv/bin/python scripts/build_episode.py episodes/trieste-1960-hybrid.json --preview-music   # previews the episode's musicStyle

# Swap soundtrack without spending TTS credits (procedural preset OR custom MP3 in public/audio/music/)
.venv/bin/python scripts/build_episode.py episodes/juliane-koepcke-shorts.json --music-only --music-style aura-dark-synth
.venv/bin/python scripts/build_episode.py episodes/juliane-koepcke-shorts.json --music-only --music-src audio/music/track.mp3 --music-start 12.0

# Create a backup snapshot before modifying core engine files
npm run backup -- pre-feature-name

# Launch interactive Remotion Studio in your browser
npm run studio

# Render Full HD MP4 locally
npm run render:vertical    # 1080×1920 (TikTok / Reels / Shorts)
npm run render:landscape   # 1920×1080 (YouTube)
```

---

## Project Structure

```text
storytold-studio/
├── backups/                     # Timestamped core-engine backup snapshots
├── episodes/                    # Portable JSON storyboards
│   ├── juliane-koepcke-shorts.json  # 65s high-retention 7-scene viral Short
│   ├── apollo-13-animated.json  # Full 2m 38s custom 2D animated episode
│   ├── flight-19-full.json      # Full vintage-archive historical episode
│   └── mh370-teaser.json        # Modern-radar hybrid showcase
├── public/archival/             # Hybrid real archival photos & public-domain clips (videos gitignored)
├── public/audio/music/          # Drop external copyright-free MP3/WAV tracks here (gitignored)
├── scripts/
│   ├── build_episode.py         # Multi-provider TTS, Whisper sync, dead-air trim & --music-only swap
│   ├── music_library.py         # 27 tick-free original scores (+3 deprecated or archived) across 6 categories, --verify
│   ├── sfx_generator.py         # 9 procedural stereo SFX cues
│   └── backup_snapshot.py       # Timestamped core-engine backup snapshots
├── src/
│   ├── hud.tsx                  # v4 hudStyle profiles (minimal-cinema, netflix-doc, editorial-vox, noir-cinema, tactical-hud)
│   ├── components/
│   │   ├── hud/                 # HudChrome, SceneHeadline, FilmGrain, LightLeak, Letterbox
│   │   ├── animations/          # Custom 2D SVG animation modules (apollo13/, juliane/)
│   │   ├── scenes/              # 10 responsive scene templates (incl. archival-clip & animated-scene)
│   │   ├── ArchivalProofOverlay.tsx  # Picture-in-Picture real archival evidence card overlay
│   │   ├── CinematicOverlay.tsx
│   │   └── KineticCaptions.tsx
│   ├── theme.tsx                # 7 theme presets & responsive layout system
│   ├── StoryToldVideo.tsx       # Master composition, archival audio & ducking
│   └── Root.tsx                 # 9:16 & 16:9 Remotion entry points
└── docs/                        # Animated SVG hero banner, social badges & live GIF previews
```

---

## License

Released under the [MIT License](LICENSE).  
*(Remotion is free for individuals and teams up to 3 people under the [Remotion License](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md).)*
