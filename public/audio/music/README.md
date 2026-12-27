# External Copyright-Free Music Library (`public/audio/music/`)

Drop any downloaded copyright-free `.mp3`, `.wav`, or `.m4a` tracks into this folder (audio files here are gitignored automatically so the repository stays lightweight).

## Recommended Copyright-Safe Sources (No Content ID)

| Vibe | Source / Artist | Credit Required? |
| --- | --- | --- |
| **Aura / Dark Synthwave / Cyberpunk** | [Karl Casey @ White Bat Audio](https://whitebataudio.com/) | Yes: `Music by Karl Casey @ White Bat Audio` |
| **Dark Ambient Phonk / Aura Loops** | [StockTune](https://stocktune.com/) / [FreeToUse](https://freetouse.com/) | Check track card (usually description link) |
| **Dark Cinematic / Mystery Scores** | [Liborio Conti](https://www.no-copyright-music.com/) | **No attribution required** |
| **Epic Documentary & Survival** | [Scott Buckley](https://www.scottbuckley.com.au/) (*Incantation*, *Legion Preserved*) | Yes: CC BY 4.0 credit in description |
| **Cold Case / Unsettling Drones** | Kevin MacLeod (*Black Vortex*, *Darkest Child*) / Myuu | Yes: CC BY 4.0 credit in description |
| **YouTube-Guaranteed Safe** | YouTube Studio → Audio Library (`Mood: Dark / Dramatic`, `Genre: Ambient / Cinematic`) | Check track icon (zero YouTube Content ID) |

## Using an External Track in an Episode

### Option A — Directly in Episode JSON
```json
{
  "musicSrc": "audio/music/white-bat-cyber-aura.mp3",
  "musicStartSec": 14.0,
  "musicDucking": {
    "enabled": true,
    "normalVolume": 0.30,
    "duckedVolume": 0.13
  }
}
```

### Option B — Zero-Credit Instant Swap on Active Episode (0 ElevenLabs Credits!)
Swap the soundtrack on the currently built episode without regenerating voiceover:

```bash
# Swap to a downloaded MP3 starting at 14.0s
.venv/bin/python scripts/build_episode.py episodes/juliane-koepcke-shorts.json \
  --music-only --music-src audio/music/my-aura-track.mp3 --music-start 14.0

# Or swap to any of the built-in 100% original procedural music presets:
#   Aura & Dark Synth : aura-dark-synth | aura-phonk-drift | aura-ethereal-void | aura-cyber-noir
#   Mystery & Archive : mystery-pulse | cold-case-box | radar-midnight | unsolved-archive
#   Survival & Nature : survival-tension | storm-catastrophe | jungle-labyrinth | abyssal-dive
#   Emotional & Tribute: snowfall | valor-elegy | dawn-rescue
#   Space & Thriller  : apollo-orbit | cosmic-horizon | ticking-doomsday | shadow-stalker
.venv/bin/python scripts/build_episode.py episodes/juliane-koepcke-shorts.json \
  --music-only --music-style aura-phonk-drift
```

## Built-in 100% Original Procedural Presets (20 Scores)

Preview all 20 zero-copyright built-in scores (15-second stereo WAVs in `out/music-previews/`):

```bash
npm run gen:music-previews
.venv/bin/python scripts/music_library.py --list
```
