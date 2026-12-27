#!/usr/bin/env python3
"""
StoryTold Studio v4.0 — 30-Preset 100% Original Copyright-Free Procedural Music Library.

Generates stereo 44.1 kHz 16-bit WAV documentary & edit scores with zero Content ID risk
across 6 curated categories (27 active presets + 3 deprecated or archived presets):

  A. Aura & Dark Synth Edits:
     1. aura-dark-synth    — C minor 80 BPM slowed dark synthwave + warm 808 sub + shimmer arp
     2. aura-phonk-drift   — G minor 84 BPM slowed dark atmospheric phonk + cowbell motif + 808 glide
     3. aura-ethereal-void — Eb minor 74 BPM ultra-slowed cosmic choir pad + sub drops
     4. aura-cyber-noir    — F minor 96 BPM cyberpunk dystopian analog bassline + neon brass + rain

  B. Deep Mystery, Aviation & Cold Case:
     5. mystery-pulse      — D minor 90 BPM LEMMiNO-style clock pulse + eerie glass harmonics
     6. cold-case-box      — B minor 72 BPM haunting detuned music-box celesta + creeping cello
     7. radar-midnight     — E Phrygian 86 BPM aviation mystery + radar sonar pings + dark drone
     8. unsolved-archive   — C# minor 68 BPM vintage vinyl crackle + lo-fi tape-wobble felt piano

  C. True Survival, Disaster & High Stakes:
     9. survival-tension   — A minor 64 BPM bowed cello swells + double-thump heartbeat + wind
    10. storm-catastrophe  — D minor 102 BPM urgent disaster percussion + storm thunder/rain + strings
    11. jungle-labyrinth   — G Dorian 78 BPM Amazon tribal low drum + hollow wooden marimba + rain
    12. abyssal-dive       — F# Phrygian 58 BPM underwater pressure sub-drone + deep submarine sonar

  D. Melancholic, Emotional & Heroic Tribute:
    13. snowfall           — F#m9 ambient dreamy felt-pad + crystalline snow-drop motif
    14. valor-elegy        — D minor 66 BPM heroic low brass & cello tribute + solemn timpani
    15. aftermath-rain     — [ARCHIVED BY OWNER] A minor 62 BPM sparse felt piano + warm cello + steady rain
    16. dawn-rescue        — C minor -> Eb major 76 BPM dark tension blooming into hopeful chords

  E. Space, Sci-Fi & Thriller Tension:
    17. apollo-orbit       — E minor 70 BPM Interstellar-inspired space organ + orbital arpeggio
    18. cosmic-horizon     — G minor 64 BPM deep-space sweeping sub horizon + sparkling star chimes
    19. ticking-doomsday   — [DEPRECATED — DO NOT USE BY DEFAULT] repetitive 16th-note clock ticking.
                             The owner dislikes ticking/clicking percussion. Requests auto-substitute
                             `cold-war-tension` unless --allow-deprecated is passed explicitly.
    20. shadow-stalker     — F Phrygian 82 BPM eerie horror minor-2nd clusters + metallic dread knocks

  F. v4 Cinema-Grade (Zimmer / Nolan / dark documentary — ZERO ticking or clicking loops):
    21. zimmer-sub-drone      — [ARCHIVED BY OWNER] D minor 60 BPM warm sub-bass + slow brass swells
    22. melancholic-cello     — A minor 58 BPM emotional slow cello line + dark string pads
    23. cold-war-tension      — E minor 66 BPM low analog synth bass + haunting minor chords
    24. deep-ocean-abyss      — F# minor 50 BPM ethereal underwater pad + whale-like low resonance
    25. noir-piano-rain       — C minor 62 BPM sparse minor piano + soft warm vinyl rain bed
    26. tragic-requiem        — D minor 56 BPM solemn orchestral strings + choir-like pad
    27. midnight-mystery      — B minor 70 BPM warm pulsing Rhodes pad + deep atmospheric drone
    28. industrial-dread      — C# Phrygian 54 BPM low metallic resonance + ominous bass swell
    29. heroic-rise           — C minor -> Eb major 64 BPM quiet tension swelling into brass/strings
    30. minimal-heartbeat-pad — G minor 60 BPM ultra-clean dark pad + very soft deep sub-pulse

Run directly to audition all active presets (15s stereo WAVs -> out/music-previews/):
  .venv/bin/python scripts/music_library.py --preview
  .venv/bin/python scripts/music_library.py --list
  .venv/bin/python scripts/music_library.py --verify      # NaN/peak checks + v4 click detector
"""

from __future__ import annotations

import argparse
import math
import sys
import tempfile
import wave
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Sequence, Tuple

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SR = 44100


@dataclass(frozen=True)
class PresetSpec:
    name: str
    category: str
    description: str
    seed: int
    bpm: float
    chord_beats: float
    chords: Tuple[Tuple[float, ...], ...]
    pad_timbre: str          # felt | saw | cello | organ | choir | cluster | vinyl_piano
    bass_mode: str           # none | 808 | 808_glide | pulse_8th | heartbeat | timpani | cyber_16th | sub_drone | storm_tom
    lead_mode: str           # bell | arp | cowbell | glass | music_box | radar_ping | marimba | sonar | piano | star_chime | none
    lead_notes: Tuple[float, ...]
    tick_mode: str           # none | soft_clock | urgent_clock | tribal_rim | metal_knock
    texture: str             # air | rain | storm | vinyl | ocean | wind | tape
    texture_gain: float = 0.022
    reverb_mix: float = 1.0
    target_peak: float = 0.76
    fade_in_sec: float = 1.0
    # ---- v4.0 extensions (defaults keep the 20 legacy presets byte-identical) ----
    arc: str = "flat"               # flat | rise (global 0.35->1.0 intensity + chord half switch at 55%)
    swell_layer: str = "none"       # none | brass | choir | metal (slow long-attack swells per chord)
    swell_gain: float = 0.14
    bass_gain: float = 1.0          # only used by v4 bass modes
    master_lowpass_hz: float = 0.0  # 0 = off; FFT low-pass with smooth one-octave roll-off
    deprecated: bool = False


# ---------------------------------------------------------------------------
# 20 Curated Presets (5 Categories x 4 Tracks)
# ---------------------------------------------------------------------------
PRESET_SPECS: Tuple[PresetSpec, ...] = (
    # ==================== A. AURA & DARK SYNTH EDITS ====================
    PresetSpec(
        name="aura-dark-synth",
        category="Aura & Dark Synth",
        description="Slowed C-minor dark synthwave pad + warm 808 sub hits + ethereal shimmer arp",
        seed=108,
        bpm=80.0,
        chord_beats=8.0,
        chords=(
            (65.41, 130.81, 155.56, 196.00, 233.08, 293.66),  # Cm9
            (51.91, 103.83, 155.56, 196.00, 246.94, 311.13),  # Abmaj7
            (43.65, 87.31, 130.81, 155.56, 196.00, 261.63),   # Fm9
            (49.00, 98.00, 130.81, 174.61, 196.00, 293.66),   # G7sus4
        ),
        pad_timbre="saw",
        bass_mode="808",
        lead_mode="arp",
        lead_notes=(523.25, 466.16, 392.00, 311.13, 392.00, 466.16, 587.33, 466.16),
        tick_mode="none",
        texture="tape",
        texture_gain=0.018,
        target_peak=0.78,
    ),
    PresetSpec(
        name="aura-phonk-drift",
        category="Aura & Dark Synth",
        description="Slowed G-minor atmospheric dark phonk + saturated 808 glide + dark cowbell motif",
        seed=112,
        bpm=84.0,
        chord_beats=8.0,
        chords=(
            (49.00, 98.00, 116.54, 146.83, 174.61, 220.00),   # Gm9
            (38.89, 77.78, 116.54, 146.83, 174.61, 233.08),   # Ebmaj7
            (65.41, 130.81, 155.56, 196.00, 233.08, 293.66),  # Cm9
            (73.42, 146.83, 174.61, 220.00, 246.94, 293.66),  # D7b9 feel
        ),
        pad_timbre="saw",
        bass_mode="808_glide",
        lead_mode="cowbell",
        lead_notes=(392.00, 466.16, 440.00, 392.00, 349.23, 392.00, 523.25, 466.16),
        tick_mode="soft_clock",
        texture="vinyl",
        texture_gain=0.024,
        target_peak=0.80,
        fade_in_sec=0.5,
    ),
    PresetSpec(
        name="aura-ethereal-void",
        category="Aura & Dark Synth",
        description="Ultra-slowed Eb-minor cosmic aura edit + wide vocal choir pad + deep sub drops",
        seed=119,
        bpm=74.0,
        chord_beats=8.0,
        chords=(
            (38.89, 155.56, 185.00, 233.08, 277.18, 349.23),  # Ebm9
            (61.74, 123.47, 185.00, 233.08, 293.66, 369.99),  # Bmaj7
            (51.91, 103.83, 155.56, 185.00, 233.08, 311.13),  # Abm9
            (58.27, 116.54, 155.56, 207.65, 233.08, 349.23),  # Bb7sus4
        ),
        pad_timbre="choir",
        bass_mode="808",
        lead_mode="star_chime",
        lead_notes=(622.25, 554.37, 466.16, 369.99, 466.16, 554.37, 698.46, 554.37),
        tick_mode="none",
        texture="air",
        texture_gain=0.025,
        reverb_mix=1.35,
    ),
    PresetSpec(
        name="aura-cyber-noir",
        category="Aura & Dark Synth",
        description="Cyberpunk F-minor dystopian synth + pulsing 16th bassline + neon rain atmosphere",
        seed=127,
        bpm=96.0,
        chord_beats=8.0,
        chords=(
            (43.65, 174.61, 207.65, 261.63, 311.13, 392.00),  # Fm9
            (69.30, 138.59, 207.65, 261.63, 329.63, 415.30),  # Dbmaj7
            (58.27, 116.54, 174.61, 207.65, 261.63, 349.23),  # Bbm9
            (65.41, 130.81, 174.61, 233.08, 261.63, 392.00),  # C7sus4
        ),
        pad_timbre="saw",
        bass_mode="cyber_16th",
        lead_mode="arp",
        lead_notes=(523.25, 622.25, 587.33, 523.25, 415.30, 523.25, 698.46, 622.25),
        tick_mode="none",
        texture="rain",
        texture_gain=0.026,
        target_peak=0.78,
        fade_in_sec=0.6,
    ),

    # ==================== B. DEEP MYSTERY, AVIATION & COLD CASE ====================
    PresetSpec(
        name="mystery-pulse",
        category="Mystery & Cold Case",
        description="LEMMiNO-inspired D-minor investigative clock pulse + eerie glass harmonics + sub-drone",
        seed=207,
        bpm=90.0,
        chord_beats=8.0,
        chords=(
            (73.42, 146.83, 174.61, 220.00, 293.66, 349.23),  # Dm(add9)
            (58.27, 116.54, 174.61, 220.00, 293.66, 349.23),  # Bbmaj7
            (49.00, 98.00, 146.83, 174.61, 233.08, 293.66),   # Gm9
            (55.00, 110.00, 146.83, 164.81, 220.00, 293.66),  # Asus4
        ),
        pad_timbre="felt",
        bass_mode="pulse_8th",
        lead_mode="glass",
        lead_notes=(587.33, 659.25, 523.25, 440.00, 523.25, 587.33, 440.00, 392.00),
        tick_mode="soft_clock",
        texture="air",
        texture_gain=0.018,
        fade_in_sec=0.5,
    ),
    PresetSpec(
        name="cold-case-box",
        category="Mystery & Cold Case",
        description="Haunting B-minor detuned music-box celesta drenched in cavernous reverb + dark cello",
        seed=214,
        bpm=72.0,
        chord_beats=8.0,
        chords=(
            (61.74, 123.47, 146.83, 185.00, 220.00, 277.18),  # Bm9
            (49.00, 98.00, 146.83, 185.00, 246.94, 293.66),   # Gmaj7
            (41.20, 82.41, 123.47, 146.83, 185.00, 246.94),   # Em9
            (46.25, 92.50, 123.47, 164.81, 185.00, 277.18),   # F#7sus4
        ),
        pad_timbre="cello",
        bass_mode="sub_drone",
        lead_mode="music_box",
        lead_notes=(739.99, 659.25, 587.33, 493.88, 587.33, 659.25, 493.88, 440.00),
        tick_mode="none",
        texture="vinyl",
        texture_gain=0.020,
        reverb_mix=1.40,
    ),
    PresetSpec(
        name="radar-midnight",
        category="Mystery & Cold Case",
        description="E-Phrygian aviation disappearance atmosphere + distant radar pings + cockpit sub-hum",
        seed=223,
        bpm=86.0,
        chord_beats=8.0,
        chords=(
            (41.20, 82.41, 98.00, 123.47, 164.81, 196.00),    # Em
            (43.65, 87.31, 110.00, 130.81, 164.81, 220.00),   # Fmaj7 (Phrygian b2)
            (49.00, 98.00, 123.47, 146.83, 196.00, 246.94),   # G6
            (41.20, 82.41, 87.31, 123.47, 164.81, 174.61),    # Em(b9) tension
        ),
        pad_timbre="felt",
        bass_mode="pulse_8th",
        lead_mode="radar_ping",
        lead_notes=(987.77, 783.99, 1046.50, 783.99, 880.00, 659.25, 987.77, 659.25),
        tick_mode="soft_clock",
        texture="tape",
        texture_gain=0.022,
    ),
    PresetSpec(
        name="unsolved-archive",
        category="Mystery & Cold Case",
        description="1940s–1970s vintage mystery + warm vinyl crackle + lo-fi tape-wobble felt piano",
        seed=231,
        bpm=68.0,
        chord_beats=8.0,
        chords=(
            (69.30, 138.59, 164.81, 207.65, 246.94, 311.13),  # C#m9
            (55.00, 110.00, 164.81, 207.65, 277.18, 329.63),  # Amaj7
            (46.25, 92.50, 138.59, 164.81, 207.65, 277.18),   # F#m9
            (51.91, 103.83, 138.59, 185.00, 207.65, 311.13),  # G#7sus4
        ),
        pad_timbre="vinyl_piano",
        bass_mode="sub_drone",
        lead_mode="piano",
        lead_notes=(554.37, 493.88, 415.30, 329.63, 415.30, 493.88, 415.30, 369.99),
        tick_mode="none",
        texture="vinyl",
        texture_gain=0.032,
        reverb_mix=1.15,
    ),

    # ==================== C. TRUE SURVIVAL, DISASTER & HIGH STAKES ====================
    PresetSpec(
        name="survival-tension",
        category="Survival & Disaster",
        description="Dramatic A-minor bowed cello swells + 64 BPM double-thump heartbeat + cold wind",
        seed=311,
        bpm=64.0,
        chord_beats=6.0,
        chords=(
            (55.00, 110.00, 164.81, 220.00, 261.63, 329.63),  # Am
            (43.65, 87.31, 130.81, 174.61, 220.00, 329.63),   # Fmaj7
            (73.42, 146.83, 174.61, 220.00, 293.66, 329.63),  # Dm9
            (41.20, 82.41, 123.47, 164.81, 220.00, 246.94),   # Esus4
        ),
        pad_timbre="cello",
        bass_mode="heartbeat",
        lead_mode="none",
        lead_notes=(440.00, 392.00, 329.63, 293.66),
        tick_mode="none",
        texture="wind",
        texture_gain=0.030,
    ),
    PresetSpec(
        name="storm-catastrophe",
        category="Survival & Disaster",
        description="High-stakes D-minor disaster percussion + driving storm toms + heavy rain & rumble",
        seed=318,
        bpm=102.0,
        chord_beats=8.0,
        chords=(
            (73.42, 146.83, 174.61, 220.00, 261.63, 329.63),  # Dm9
            (58.27, 116.54, 146.83, 174.61, 220.00, 293.66),  # Bbmaj7
            (65.41, 130.81, 164.81, 196.00, 261.63, 293.66),  # C(add9)
            (55.00, 110.00, 138.59, 164.81, 220.00, 261.63),  # A7(#5)
        ),
        pad_timbre="cello",
        bass_mode="storm_tom",
        lead_mode="glass",
        lead_notes=(587.33, 523.25, 440.00, 349.23, 440.00, 523.25, 659.25, 587.33),
        tick_mode="urgent_clock",
        texture="storm",
        texture_gain=0.038,
        target_peak=0.80,
        fade_in_sec=0.45,
    ),
    PresetSpec(
        name="jungle-labyrinth",
        category="Survival & Disaster",
        description="G-Dorian Amazon wilderness survival + tribal muted pulse + hollow wooden marimba + rain",
        seed=325,
        bpm=78.0,
        chord_beats=8.0,
        chords=(
            (49.00, 98.00, 116.54, 146.83, 164.81, 220.00),   # Gm6/9 (Dorian)
            (65.41, 130.81, 164.81, 196.00, 220.00, 293.66),  # C6/9
            (58.27, 116.54, 146.83, 174.61, 220.00, 261.63),  # Bbmaj7
            (55.00, 110.00, 130.81, 164.81, 196.00, 220.00),  # Am7
        ),
        pad_timbre="felt",
        bass_mode="heartbeat",
        lead_mode="marimba",
        lead_notes=(392.00, 440.00, 466.16, 392.00, 329.63, 392.00, 523.25, 440.00),
        tick_mode="tribal_rim",
        texture="rain",
        texture_gain=0.030,
    ),
    PresetSpec(
        name="abyssal-dive",
        category="Survival & Disaster",
        description="Deep-ocean F#-Phrygian underwater pressure sub-drone + distant metallic submarine sonar",
        seed=334,
        bpm=58.0,
        chord_beats=8.0,
        chords=(
            (46.25, 92.50, 110.00, 138.59, 185.00, 220.00),   # F#m
            (49.00, 98.00, 123.47, 146.83, 185.00, 246.94),   # Gmaj7 (Phrygian b2)
            (41.20, 82.41, 110.00, 123.47, 164.81, 196.00),   # Em(add4)
            (46.25, 92.50, 98.00, 138.59, 185.00, 196.00),    # F#m(b9)
        ),
        pad_timbre="choir",
        bass_mode="sub_drone",
        lead_mode="sonar",
        lead_notes=(880.00, 739.99, 659.25, 739.99),
        tick_mode="none",
        texture="ocean",
        texture_gain=0.036,
        reverb_mix=1.45,
    ),

    # ==================== D. MELANCHOLIC, EMOTIONAL & HEROIC TRIBUTE ====================
    PresetSpec(
        name="snowfall",
        category="Emotional & Heroic",
        description="Dreamy F#m9 melancholic dark ambient felt-pad + crystalline snow-drop shimmer motif",
        seed=42,
        bpm=72.0,
        chord_beats=6.0,
        chords=(
            (92.50, 185.00, 220.00, 277.18, 329.63, 415.30),  # F#m9
            (73.42, 146.83, 220.00, 277.18, 369.99, 440.00),  # Dmaj7
            (61.74, 123.47, 185.00, 220.00, 277.18, 369.99),  # Bm9
            (69.30, 138.59, 207.65, 246.94, 329.63, 415.30),  # C#m7
        ),
        pad_timbre="felt",
        bass_mode="none",
        lead_mode="bell",
        lead_notes=(554.37, 493.88, 440.00, 369.99, 329.63, 440.00, 415.30, 329.63),
        tick_mode="none",
        texture="air",
        texture_gain=0.025,
        target_peak=0.72,
    ),
    PresetSpec(
        name="valor-elegy",
        category="Emotional & Heroic",
        description="Noble D-minor heroic memorial tribute + warm brass-cello swells + solemn timpani",
        seed=412,
        bpm=66.0,
        chord_beats=8.0,
        chords=(
            (73.42, 146.83, 174.61, 220.00, 293.66, 349.23),  # Dm
            (58.27, 116.54, 146.83, 174.61, 233.08, 293.66),  # Bb
            (65.41, 130.81, 164.81, 196.00, 261.63, 329.63),  # C
            (55.00, 110.00, 146.83, 164.81, 220.00, 293.66),  # Asus4 -> A
        ),
        pad_timbre="organ",
        bass_mode="timpani",
        lead_mode="bell",
        lead_notes=(440.00, 523.25, 587.33, 523.25, 440.00, 392.00, 440.00, 349.23),
        tick_mode="none",
        texture="wind",
        texture_gain=0.020,
        reverb_mix=1.30,
    ),
    PresetSpec(
        name="aftermath-rain",
        category="Emotional & Heroic",
        description="[ARCHIVED BY OWNER] Quiet heartbreaking A-minor epilogue + sparse felt piano notes + soothing steady rain",
        seed=421,
        bpm=62.0,
        chord_beats=8.0,
        chords=(
            (55.00, 110.00, 130.81, 164.81, 196.00, 246.94),  # Am9
            (43.65, 87.31, 130.81, 164.81, 196.00, 261.63),   # Fmaj9
            (65.41, 130.81, 164.81, 196.00, 246.94, 293.66),  # Cmaj9
            (49.00, 98.00, 123.47, 146.83, 196.00, 220.00),   # G6
        ),
        pad_timbre="cello",
        bass_mode="none",
        lead_mode="piano",
        lead_notes=(523.25, 493.88, 440.00, 329.63, 392.00, 440.00, 329.63, 293.66),
        tick_mode="none",
        texture="rain",
        texture_gain=0.032,
        reverb_mix=1.25,
        deprecated=True,
    ),
    PresetSpec(
        name="dawn-rescue",
        category="Emotional & Heroic",
        description="Hopeful C-minor to Eb-major survival rescue finale + shimmering uplifting chords",
        seed=429,
        bpm=76.0,
        chord_beats=8.0,
        chords=(
            (65.41, 130.81, 155.56, 196.00, 233.08, 293.66),  # Cm9
            (51.91, 103.83, 155.56, 196.00, 261.63, 311.13),  # Abmaj7
            (77.78, 155.56, 196.00, 233.08, 293.66, 349.23),  # Ebmaj9 (bright lift)
            (58.27, 116.54, 155.56, 174.61, 233.08, 293.66),  # Bb(add4)
        ),
        pad_timbre="choir",
        bass_mode="timpani",
        lead_mode="star_chime",
        lead_notes=(466.16, 523.25, 587.33, 622.25, 587.33, 523.25, 466.16, 392.00),
        tick_mode="none",
        texture="air",
        texture_gain=0.020,
        reverb_mix=1.30,
    ),

    # ==================== E. SPACE, SCI-FI & THRILLER TENSION ====================
    PresetSpec(
        name="apollo-orbit",
        category="Space & Thriller",
        description="Interstellar-inspired E-minor pipe organ swells + ticking orbital arpeggio + space hum",
        seed=505,
        bpm=70.0,
        chord_beats=8.0,
        chords=(
            (41.20, 82.41, 123.47, 164.81, 196.00, 246.94),   # Em
            (65.41, 130.81, 164.81, 196.00, 246.94, 329.63),  # Cmaj7
            (55.00, 110.00, 164.81, 196.00, 246.94, 261.63),  # Am9
            (61.74, 123.47, 164.81, 185.00, 246.94, 293.66),  # Bsus4
        ),
        pad_timbre="organ",
        bass_mode="sub_drone",
        lead_mode="arp",
        lead_notes=(329.63, 493.88, 659.25, 493.88, 392.00, 493.88, 739.99, 493.88),
        tick_mode="soft_clock",
        texture="air",
        texture_gain=0.016,
        reverb_mix=1.40,
    ),
    PresetSpec(
        name="cosmic-horizon",
        category="Space & Thriller",
        description="Expansive G-minor deep-space awe + sweeping sub horizon + sparkling star chimes",
        seed=514,
        bpm=64.0,
        chord_beats=8.0,
        chords=(
            (49.00, 98.00, 146.83, 174.61, 220.00, 293.66),   # Gm9
            (38.89, 77.78, 116.54, 146.83, 196.00, 233.08),   # Ebmaj7
            (43.65, 87.31, 130.81, 174.61, 220.00, 261.63),   # F(add9)
            (73.42, 146.83, 196.00, 220.00, 293.66, 329.63),  # Dsus4
        ),
        pad_timbre="choir",
        bass_mode="sub_drone",
        lead_mode="star_chime",
        lead_notes=(587.33, 698.46, 783.99, 659.25, 587.33, 523.25, 698.46, 587.33),
        tick_mode="none",
        texture="air",
        texture_gain=0.020,
        reverb_mix=1.50,
    ),
    PresetSpec(
        name="ticking-doomsday",
        category="Space & Thriller",
        description=(
            "[DEPRECATED — DO NOT USE BY DEFAULT] 112 BPM urgent clockwork ticking + staccato bass "
            "(owner dislikes repetitive ticking; use cold-war-tension instead)"
        ),
        seed=523,
        bpm=112.0,
        chord_beats=8.0,
        chords=(
            (65.41, 130.81, 155.56, 196.00, 246.94, 293.66),  # Cm(maj7/9)
            (61.74, 123.47, 155.56, 196.00, 233.08, 293.66),  # Cm/B
            (58.27, 116.54, 155.56, 196.00, 233.08, 293.66),  # Cm/Bb
            (51.91, 103.83, 155.56, 196.00, 246.94, 293.66),  # Abmaj7(#11)
        ),
        pad_timbre="cello",
        bass_mode="cyber_16th",
        lead_mode="glass",
        lead_notes=(523.25, 493.88, 466.16, 415.30, 523.25, 587.33, 622.25, 587.33),
        tick_mode="urgent_clock",
        texture="tape",
        texture_gain=0.018,
        target_peak=0.80,
        fade_in_sec=0.35,
        deprecated=True,
    ),
    PresetSpec(
        name="shadow-stalker",
        category="Space & Thriller",
        description="Creepy F-Phrygian horror mystery + dissonant minor-2nd string clusters + metallic knocks",
        seed=531,
        bpm=82.0,
        chord_beats=8.0,
        chords=(
            (43.65, 87.31, 92.50, 130.81, 174.61, 185.00),    # Fm(b9) eerie cluster
            (46.25, 92.50, 110.00, 138.59, 174.61, 207.65),   # Gbmaj7(#11)
            (41.20, 82.41, 98.00, 123.47, 155.56, 185.00),    # Diminished drift
            (43.65, 87.31, 103.83, 130.81, 185.00, 207.65),   # Fm dark resolve
        ),
        pad_timbre="cluster",
        bass_mode="sub_drone",
        lead_mode="glass",
        lead_notes=(554.37, 523.25, 415.30, 392.00, 554.37, 523.25, 369.99, 349.23),
        tick_mode="metal_knock",
        texture="wind",
        texture_gain=0.028,
        reverb_mix=1.45,
    ),
    # ==================== F. v4 CINEMA-GRADE (ZERO TICKING / CLICKING) ====================
    PresetSpec(
        name="zimmer-sub-drone",
        category="v4 Cinema-Grade",
        description="[ARCHIVED BY OWNER] Massive D-minor warm sub-bass swells + slow deep brass drones + wide string bed",
        seed=601,
        bpm=60.0,
        chord_beats=8.0,
        chords=(
            (36.71, 73.42, 110.00, 146.83, 174.61, 220.00),   # Dm9-ish
            (58.27, 116.54, 146.83, 174.61, 220.00),          # Bbmaj7
            (49.00, 98.00, 146.83, 196.00, 233.08),           # Gm
            (55.00, 110.00, 146.83, 164.81, 220.00),          # Asus4
        ),
        pad_timbre="strings",
        bass_mode="sub_swell",
        lead_mode="none",
        lead_notes=(),
        tick_mode="none",
        texture="air",
        texture_gain=0.012,
        reverb_mix=1.40,
        fade_in_sec=2.5,
        swell_layer="brass",
        swell_gain=0.17,
        master_lowpass_hz=4200.0,
        deprecated=True,
    ),
    PresetSpec(
        name="melancholic-cello",
        category="v4 Cinema-Grade",
        description="Emotional A-minor slow bowed cello melody over dark string pads (survival & human stories)",
        seed=607,
        bpm=58.0,
        chord_beats=8.0,
        chords=(
            (55.00, 110.00, 164.81, 220.00, 261.63),          # Am
            (43.65, 87.31, 130.81, 174.61, 220.00),           # Fmaj
            (36.71, 73.42, 146.83, 174.61, 220.00),           # Dm
            (41.20, 82.41, 123.47, 164.81, 207.65),           # E
        ),
        pad_timbre="strings",
        bass_mode="sub_drone",
        lead_mode="cello_line",
        lead_notes=(220.00, 261.63, 246.94, 164.81, 174.61, 164.81, 146.83, 164.81),
        tick_mode="none",
        texture="air",
        texture_gain=0.010,
        reverb_mix=1.35,
        fade_in_sec=2.0,
        master_lowpass_hz=5000.0,
    ),
    PresetSpec(
        name="cold-war-tension",
        category="v4 Cinema-Grade",
        description="Low E-minor analog synth bass + haunting minor chords + faint choir air (no ticking)",
        seed=613,
        bpm=66.0,
        chord_beats=8.0,
        chords=(
            (41.20, 82.41, 123.47, 164.81, 185.00, 196.00),   # Em(add9)
            (65.41, 130.81, 164.81, 185.00, 196.00, 246.94),  # Cmaj7(#11)
            (55.00, 110.00, 164.81, 220.00, 261.63),          # Am
            (61.74, 123.47, 155.56, 185.00, 220.00, 261.63),  # B7(b9)
        ),
        pad_timbre="analog",
        bass_mode="analog_bass",
        lead_mode="none",
        lead_notes=(),
        tick_mode="none",
        texture="tape",
        texture_gain=0.012,
        reverb_mix=1.25,
        fade_in_sec=1.8,
        swell_layer="choir",
        swell_gain=0.07,
        master_lowpass_hz=3800.0,
    ),
    PresetSpec(
        name="deep-ocean-abyss",
        category="v4 Cinema-Grade",
        description="Ethereal F#-minor underwater ambient pad + slow whale-like low resonance + deep water",
        seed=619,
        bpm=50.0,
        chord_beats=8.0,
        chords=(
            (46.25, 92.50, 138.59, 185.00, 220.00),           # F#m
            (36.71, 73.42, 138.59, 185.00, 220.00),           # Dmaj7
            (61.74, 123.47, 146.83, 185.00),                  # Bm
            (34.65, 69.30, 138.59, 185.00, 207.65),           # C#sus4
        ),
        pad_timbre="abyss",
        bass_mode="sub_drone",
        lead_mode="whale",
        lead_notes=(92.50, 110.00, 82.41, 123.47),
        tick_mode="none",
        texture="deep_water",
        texture_gain=0.030,
        reverb_mix=1.60,
        fade_in_sec=3.0,
        master_lowpass_hz=3000.0,
    ),
    PresetSpec(
        name="noir-piano-rain",
        category="v4 Cinema-Grade",
        description="Sparse C-minor noir piano chords + soft warm vinyl rain bed",
        seed=631,
        bpm=62.0,
        chord_beats=8.0,
        chords=(
            (65.41, 130.81, 155.56, 196.00, 233.08),          # Cm7
            (51.91, 103.83, 155.56, 196.00, 261.63),          # Abmaj7
            (43.65, 87.31, 130.81, 155.56, 196.00),           # Fm9
            (49.00, 98.00, 123.47, 174.61, 207.65),           # G7(b9)
        ),
        pad_timbre="felt",
        bass_mode="none",
        lead_mode="piano_sparse",
        lead_notes=(311.13, 261.63, 233.08, 196.00, 207.65, 196.00, 155.56, 174.61),
        tick_mode="none",
        texture="rain_vinyl",
        texture_gain=0.030,
        reverb_mix=1.30,
        fade_in_sec=1.5,
        master_lowpass_hz=6000.0,
    ),
    PresetSpec(
        name="tragic-requiem",
        category="v4 Cinema-Grade",
        description="Solemn D-minor orchestral strings + choir-like pad for heroic / tragic endings",
        seed=641,
        bpm=56.0,
        chord_beats=8.0,
        chords=(
            (36.71, 73.42, 146.83, 174.61, 220.00, 293.66),   # Dm
            (58.27, 116.54, 146.83, 196.00, 233.08, 293.66),  # Gm/Bb
            (55.00, 110.00, 138.59, 164.81, 220.00, 277.18),  # A
            (43.65, 87.31, 146.83, 174.61, 220.00, 261.63),   # Dm/F
        ),
        pad_timbre="strings",
        bass_mode="sub_swell",
        lead_mode="none",
        lead_notes=(),
        tick_mode="none",
        texture="air",
        texture_gain=0.012,
        reverb_mix=1.55,
        fade_in_sec=2.5,
        swell_layer="choir",
        swell_gain=0.15,
        master_lowpass_hz=4800.0,
    ),
    PresetSpec(
        name="midnight-mystery",
        category="v4 Cinema-Grade",
        description="Subtle B-minor warm pulsing Rhodes pad + deep atmospheric drone + soft sub pulse",
        seed=653,
        bpm=70.0,
        chord_beats=8.0,
        chords=(
            (61.74, 123.47, 146.83, 185.00, 220.00, 277.18),  # Bm9
            (49.00, 98.00, 146.83, 185.00, 246.94),           # Gmaj7
            (41.20, 82.41, 123.47, 164.81, 185.00, 196.00),   # Em9
            (46.25, 92.50, 138.59, 164.81, 246.94),           # F#7sus4
        ),
        pad_timbre="rhodes",
        bass_mode="soft_pulse",
        lead_mode="none",
        lead_notes=(),
        tick_mode="none",
        texture="air",
        texture_gain=0.014,
        reverb_mix=1.35,
        fade_in_sec=1.5,
        bass_gain=0.85,
        master_lowpass_hz=5200.0,
    ),
    PresetSpec(
        name="industrial-dread",
        category="v4 Cinema-Grade",
        description="C#-Phrygian low metallic resonance + slow ominous bass swell (nuclear / engineering disasters)",
        seed=661,
        bpm=54.0,
        chord_beats=8.0,
        chords=(
            (34.65, 69.30, 73.42, 103.83, 138.59, 164.81),    # C#m(b9)
            (36.71, 73.42, 110.00, 146.83, 185.00),           # D
            (34.65, 69.30, 103.83, 138.59),                   # C#5
            (34.65, 61.74, 123.47, 146.83, 185.00),           # Bm/C#
        ),
        pad_timbre="cluster",
        bass_mode="sub_swell",
        lead_mode="none",
        lead_notes=(),
        tick_mode="none",
        texture="metal_room",
        texture_gain=0.030,
        reverb_mix=1.50,
        fade_in_sec=2.5,
        swell_layer="metal",
        swell_gain=0.10,
        master_lowpass_hz=3500.0,
    ),
    PresetSpec(
        name="heroic-rise",
        category="v4 Cinema-Grade",
        description="Starts quiet & tense in C minor, gradually swells into warm Eb-major brass/strings for the twist",
        seed=673,
        bpm=64.0,
        chord_beats=8.0,
        chords=(
            # First half (tension, C minor)
            (65.41, 130.81, 155.56, 196.00, 233.08),          # Cm7
            (51.91, 103.83, 155.56, 196.00, 261.63),          # Abmaj7
            (43.65, 87.31, 130.81, 174.61, 207.65),           # Fm
            (49.00, 98.00, 146.83, 196.00, 261.63),           # Gsus4
            # Second half (release, Eb major)
            (38.89, 77.78, 155.56, 196.00, 233.08, 311.13),   # Eb
            (58.27, 116.54, 174.61, 233.08, 293.66),          # Bb
            (51.91, 103.83, 155.56, 207.65, 261.63),          # Ab
            (58.27, 116.54, 155.56, 233.08, 349.23),          # Bbsus4
        ),
        pad_timbre="strings",
        bass_mode="sub_swell",
        lead_mode="none",
        lead_notes=(),
        tick_mode="none",
        texture="air",
        texture_gain=0.012,
        reverb_mix=1.45,
        fade_in_sec=2.0,
        arc="rise",
        swell_layer="brass",
        swell_gain=0.20,
        master_lowpass_hz=5200.0,
    ),
    PresetSpec(
        name="minimal-heartbeat-pad",
        category="v4 Cinema-Grade",
        description="Ultra-clean G-minor dark ambient pad + very soft deep sub-pulse (lets the narrator shine)",
        seed=683,
        bpm=60.0,
        chord_beats=8.0,
        chords=(
            (49.00, 98.00, 146.83, 220.00, 233.08),           # Gm(add9)
            (38.89, 77.78, 155.56, 196.00, 233.08),           # Ebmaj7
            (43.65, 87.31, 130.81, 174.61, 220.00),           # F
            (36.71, 73.42, 146.83, 185.00, 220.00),           # D
        ),
        pad_timbre="abyss",
        bass_mode="soft_heartbeat",
        lead_mode="none",
        lead_notes=(),
        tick_mode="none",
        texture="air",
        texture_gain=0.010,
        reverb_mix=1.40,
        fade_in_sec=2.0,
        bass_gain=0.70,
        master_lowpass_hz=3600.0,
    ),
)

PRESET_BY_NAME: Dict[str, PresetSpec] = {spec.name: spec for spec in PRESET_SPECS}
MUSIC_PRESETS: Tuple[str, ...] = tuple(spec.name for spec in PRESET_SPECS)
ACTIVE_PRESETS: Tuple[str, ...] = tuple(spec.name for spec in PRESET_SPECS if not spec.deprecated)
DEPRECATED_PRESETS: Tuple[str, ...] = tuple(spec.name for spec in PRESET_SPECS if spec.deprecated)
V4_PRESETS: Tuple[str, ...] = tuple(spec.name for spec in PRESET_SPECS if spec.category == "v4 Cinema-Grade")
# Deprecated preset -> replacement used when the owner has not explicitly asked for it
DEPRECATED_REPLACEMENTS: Dict[str, str] = {
    "ticking-doomsday": "cold-war-tension",
    "aftermath-rain": "melancholic-cello",
    "zimmer-sub-drone": "deep-ocean-abyss",
}


# ---------------------------------------------------------------------------
# Modular Stereo DSP Building Blocks (NumPy 44.1 kHz)
# ---------------------------------------------------------------------------
def _apply_hall_reverb(
    left: np.ndarray,
    right: np.ndarray,
    scale: float = 1.0,
) -> Tuple[np.ndarray, np.ndarray]:
    taps = ((0.11, 0.34), (0.23, 0.26), (0.39, 0.20), (0.61, 0.14), (0.87, 0.09))
    n = len(left)
    wet_l = left.copy()
    wet_r = right.copy()
    for delay_sec, gain in taps:
        d = int(delay_sec * SR)
        g = gain * scale
        if 0 < d < n:
            wet_l[d:] += right[:-d] * g
            wet_r[d:] += left[:-d] * g
    return wet_l, wet_r


def _render_pad_layer(
    ts: np.ndarray,
    chord: Sequence[float],
    chord_dur: float,
    timbre: str,
    beat_sec: float,
    c_idx: int,
) -> Tuple[np.ndarray, np.ndarray]:
    pad_l = np.zeros_like(ts)
    pad_r = np.zeros_like(ts)

    # Smooth crossfade envelope
    if timbre == "saw":
        env = np.clip(ts / 0.40, 0.0, 1.0) * np.clip((chord_dur - ts) / 0.50, 0.0, 1.0)
        beat_phase = (ts % (beat_sec * 2.0)) / max(beat_sec * 2.0, 0.05)
        env = env * (0.74 + 0.26 * np.clip(beat_phase / 0.25, 0.0, 1.0))
    elif timbre == "vinyl_piano":
        env = np.clip(ts / 0.03, 0.0, 1.0) * np.exp(-ts * 0.42)
    elif timbre in ("strings", "abyss", "analog"):
        # v4: long overlapping legato swell (never fully silent between chords)
        x = np.clip(ts / chord_dur, 0.0, 1.0)
        env = 0.30 + 0.70 * np.maximum(np.sin(np.pi * x), 0.0) ** 0.9
        env = env * np.clip(ts / 0.35, 0.0, 1.0) * np.clip((chord_dur - ts) / 0.35, 0.0, 1.0)
    elif timbre == "rhodes":
        env = np.clip((chord_dur - ts) / 0.40, 0.0, 1.0)
    else:
        env = np.maximum(np.sin(np.pi * np.clip(ts / chord_dur, 0.0, 1.0)), 0.0) ** 0.76

    bright = 0.55 + 0.35 * np.sin(2.0 * np.pi * 0.08 * (ts + c_idx * chord_dur))
    wobble = 1.0 + 0.0045 * np.sin(2.0 * np.pi * 1.15 * ts) if timbre == "vinyl_piano" else 1.0

    start_idx = 1 if timbre == "saw" else 0
    for idx_f, freq in enumerate(chord[start_idx:]):
        w = 0.24 if idx_f == 0 else (0.14 if idx_f < 3 else 0.075)
        det = (0.0042 if timbre in ("saw", "choir", "cluster") else 0.0025) * (
            1 if idx_f % 2 == 0 else -1
        )
        f_l = freq * (1.0 + det) * wobble
        f_r = freq * (1.0 - det) * wobble

        if timbre == "saw":
            wl = (
                np.sin(2.0 * np.pi * f_l * ts)
                + 0.38 * bright * np.sin(2.0 * np.pi * f_l * 2.0 * ts + 0.2)
                + 0.16 * bright * np.sin(2.0 * np.pi * f_l * 3.0 * ts + 0.7)
            )
            wr = (
                np.sin(2.0 * np.pi * f_r * ts + 0.5)
                + 0.38 * bright * np.sin(2.0 * np.pi * f_r * 2.0 * ts + 0.9)
                + 0.16 * bright * np.sin(2.0 * np.pi * f_r * 3.0 * ts + 1.3)
            )
        elif timbre == "cello":
            vib = 1.0 + 0.0038 * np.sin(2.0 * np.pi * (4.1 + idx_f * 0.25) * ts)
            wl = (
                np.sin(2.0 * np.pi * f_l * vib * ts)
                + 0.34 * np.sin(2.0 * np.pi * f_l * vib * 2.0 * ts + 0.3)
                + 0.14 * np.sin(2.0 * np.pi * f_l * vib * 3.0 * ts + 0.9)
            )
            wr = (
                np.sin(2.0 * np.pi * f_r * vib * ts + 0.4)
                + 0.34 * np.sin(2.0 * np.pi * f_r * vib * 2.0 * ts + 1.0)
                + 0.14 * np.sin(2.0 * np.pi * f_r * vib * 3.0 * ts + 1.5)
            )
        elif timbre == "organ":
            wl = (
                np.sin(2.0 * np.pi * f_l * ts)
                + 0.42 * np.sin(2.0 * np.pi * f_l * 2.0 * ts)
                + 0.18 * np.sin(2.0 * np.pi * f_l * 4.0 * ts)
            )
            wr = (
                np.sin(2.0 * np.pi * f_r * ts + 0.3)
                + 0.42 * np.sin(2.0 * np.pi * f_r * 2.0 * ts + 0.4)
                + 0.18 * np.sin(2.0 * np.pi * f_r * 4.0 * ts + 0.5)
            )
        elif timbre == "choir":
            # Soft formant-like airy shimmer
            sw = 0.78 + 0.22 * np.sin(2.0 * np.pi * (0.28 + idx_f * 0.07) * ts)
            wl = sw * (
                np.sin(2.0 * np.pi * f_l * ts)
                + 0.25 * np.sin(2.0 * np.pi * f_l * 2.0 * ts + 0.6)
                + 0.10 * np.sin(2.0 * np.pi * f_l * 3.0 * ts + 1.2)
            )
            wr = sw * (
                np.sin(2.0 * np.pi * f_r * ts + 0.8)
                + 0.25 * np.sin(2.0 * np.pi * f_r * 2.0 * ts + 1.4)
                + 0.10 * np.sin(2.0 * np.pi * f_r * 3.0 * ts + 2.0)
            )
        elif timbre == "cluster":
            # Eerie trembling bowed cluster strings
            trem = 0.72 + 0.28 * np.sin(2.0 * np.pi * (5.6 + idx_f * 0.4) * ts)
            wl = trem * (
                np.sin(2.0 * np.pi * f_l * ts)
                + 0.28 * np.sin(2.0 * np.pi * f_l * 2.01 * ts)
            )
            wr = trem * (
                np.sin(2.0 * np.pi * f_r * ts + 0.9)
                + 0.28 * np.sin(2.0 * np.pi * f_r * 1.99 * ts + 0.4)
            )
        elif timbre == "strings":
            # v4: detuned 3-voice bowed string ensemble with delayed vibrato & bow swell
            vib_depth = 0.0032 * np.clip(ts / 1.8, 0.0, 1.0)
            vib = 1.0 + vib_depth * np.sin(2.0 * np.pi * (4.8 + idx_f * 0.17) * ts)
            bow = 0.82 + 0.18 * np.sin(2.0 * np.pi * (0.11 + idx_f * 0.03) * ts + idx_f)
            wl = np.zeros_like(ts)
            wr = np.zeros_like(ts)
            for v_i, v_det in enumerate((-0.0035, 0.0, 0.0035)):
                fl = f_l * (1.0 + v_det) * vib
                fr = f_r * (1.0 - v_det) * vib
                ph = 0.7 * v_i
                for h, hg in ((1.0, 1.0), (2.0, 0.45), (3.0, 0.22), (4.0, 0.10)):
                    wl += hg * np.sin(2.0 * np.pi * fl * h * ts + ph * h)
                    wr += hg * np.sin(2.0 * np.pi * fr * h * ts + ph * h + 0.6)
            wl *= bow / 3.0
            wr *= bow / 3.0
        elif timbre == "rhodes":
            # v4: warm electric-piano tines with slow stereo tremolo (soft 25ms attack, no click)
            r_env = np.clip(ts / 0.025, 0.0, 1.0) * (0.35 + 0.65 * np.exp(-ts * 0.45))
            trem = 0.85 + 0.15 * np.sin(2.0 * np.pi * 4.2 * ts)
            tine = 0.10 * np.exp(-ts * 5.0)
            wl = r_env * trem * (
                np.sin(2.0 * np.pi * f_l * ts)
                + 0.28 * np.sin(2.0 * np.pi * f_l * 2.0 * ts + 0.3)
                + tine * np.sin(2.0 * np.pi * f_l * 7.0 * ts)
            )
            wr = r_env * (1.7 - trem) * (
                np.sin(2.0 * np.pi * f_r * ts + 0.4)
                + 0.28 * np.sin(2.0 * np.pi * f_r * 2.0 * ts + 0.8)
                + tine * np.sin(2.0 * np.pi * f_r * 7.0 * ts + 0.2)
            )
        elif timbre == "analog":
            # v4: soft detuned analog square-ish pad (odd harmonics only, gently rolled off)
            drift = 1.0 + 0.0018 * np.sin(2.0 * np.pi * 0.21 * ts + idx_f)
            wl = np.zeros_like(ts)
            wr = np.zeros_like(ts)
            for h in (1.0, 3.0, 5.0, 7.0):
                hg = 1.0 / (h ** 1.35)
                wl += hg * np.sin(2.0 * np.pi * f_l * 1.006 * drift * h * ts)
                wr += hg * np.sin(2.0 * np.pi * f_r * 0.994 * drift * h * ts + 0.5)
        elif timbre == "abyss":
            # v4: slow chorused pure-sine pad with a sub-octave ghost
            chorus = 1.0 + 0.0022 * np.sin(2.0 * np.pi * (0.13 + idx_f * 0.02) * ts)
            wl = np.sin(2.0 * np.pi * f_l * chorus * ts) + 0.30 * np.sin(2.0 * np.pi * f_l * 0.5 * ts + 0.4)
            wr = np.sin(2.0 * np.pi * f_r * (2.0 - chorus) * ts + 0.9) + 0.30 * np.sin(
                2.0 * np.pi * f_r * 0.5 * ts + 1.1
            )
        else:  # felt / vinyl_piano
            wl = np.sin(2.0 * np.pi * f_l * ts) + 0.22 * np.sin(2.0 * np.pi * f_l * 2.0 * ts + 0.4)
            wr = np.sin(2.0 * np.pi * f_r * ts + 0.35) + 0.22 * np.sin(
                2.0 * np.pi * f_r * 2.0 * ts + 0.9
            )

        pad_l += w * wl
        pad_r += w * wr

    return pad_l * env, pad_r * env


def _render_bass_layer(
    ts: np.ndarray,
    root_f: float,
    next_root_f: float,
    chord_dur: float,
    beat_sec: float,
    mode: str,
) -> np.ndarray:
    sub = np.zeros_like(ts)
    if mode == "none":
        return sub

    if mode == "sub_drone":
        env = np.maximum(np.sin(np.pi * np.clip(ts / chord_dur, 0.0, 1.0)), 0.0) ** 0.65
        return 0.26 * env * (
            np.sin(2.0 * np.pi * root_f * ts) + 0.18 * np.sin(2.0 * np.pi * root_f * 2.0 * ts)
        )

    if mode in ("808", "808_glide"):
        bar_sec = beat_sec * 4.0
        hits = (0.0, bar_sec, bar_sec + beat_sec * 2.5) if mode == "808" else (
            0.0,
            beat_sec * 1.5,
            bar_sec,
            bar_sec + beat_sec * 2.5,
        )
        for h_i, hit_t in enumerate(hits):
            if hit_t >= chord_dur:
                continue
            dt = ts - hit_t
            mask = dt >= 0.0
            dtm = dt[mask]
            if mode == "808_glide" and h_i == len(hits) - 1:
                # Phonk octave glide up toward next chord
                glide = root_f + (next_root_f * 1.5 - root_f) * np.clip(dtm / 0.65, 0.0, 1.0)
                f_inst = glide * (1.0 + 0.45 * np.exp(-dtm * 26.0))
            else:
                f_inst = root_f * (1.0 + 0.55 * np.exp(-dtm * 24.0))
            phase = 2.0 * np.pi * np.cumsum(f_inst) / SR
            s_env = np.clip(dtm / 0.012, 0.0, 1.0) * np.exp(-dtm * (1.05 if mode == "808_glide" else 0.90))
            drive = 2.4 if mode == "808_glide" else 1.75
            sub[mask] += 0.40 * s_env * np.tanh(drive * np.sin(phase))
        return sub

    if mode in ("pulse_8th", "cyber_16th"):
        step_sec = beat_sec * (0.25 if mode == "cyber_16th" else 0.5)
        steps = int(math.ceil(chord_dur / step_sec))
        for st_i in range(steps):
            st = st_i * step_sec
            s0 = int(st * SR)
            s1 = min(len(ts), int((st + step_sec * 1.15) * SR))
            if s0 >= len(ts):
                break
            nt = np.arange(s1 - s0, dtype=np.float32) / SR
            accent = 1.0 if st_i % 4 == 0 else (0.70 if st_i % 2 == 0 else 0.48)
            decay = 16.0 if mode == "cyber_16th" else 10.5
            env = np.clip(nt / 0.006, 0.0, 1.0) * np.exp(-nt * decay)
            f_step = root_f * (2.0 if (mode == "cyber_16th" and st_i % 8 == 7) else 1.0)
            wave_s = np.sin(2.0 * np.pi * f_step * nt) + 0.42 * np.sin(2.0 * np.pi * f_step * 2.0 * nt)
            sub[s0:s1] += 0.30 * accent * env * np.tanh(1.5 * wave_s)
        return sub

    if mode == "heartbeat":
        hb_period = beat_sec * 2.0
        for hb_i in range(int(math.ceil(chord_dur / hb_period))):
            base = hb_i * hb_period
            for off, amp, freq in ((0.0, 0.36, 56.0), (0.28, 0.23, 46.0)):
                s0 = int((base + off) * SR)
                s1 = min(len(ts), int((base + off + 0.40) * SR))
                if s0 >= len(ts):
                    break
                nt = np.arange(s1 - s0, dtype=np.float32) / SR
                f_drop = freq * (1.0 + 0.42 * np.exp(-nt * 22.0))
                phase = 2.0 * np.pi * np.cumsum(f_drop) / SR
                sub[s0:s1] += amp * np.clip(nt / 0.012, 0.0, 1.0) * np.exp(-nt * 9.0) * np.sin(phase)
        return sub

    if mode == "timpani":
        for hit_t, amp in ((0.0, 0.40), (beat_sec * 4.0, 0.28)):
            if hit_t >= chord_dur:
                continue
            s0 = int(hit_t * SR)
            s1 = min(len(ts), int((hit_t + 1.8) * SR))
            if s0 >= len(ts):
                break
            nt = np.arange(s1 - s0, dtype=np.float32) / SR
            f_drop = root_f * (1.0 + 0.25 * np.exp(-nt * 18.0))
            phase = 2.0 * np.pi * np.cumsum(f_drop) / SR
            env = np.clip(nt / 0.015, 0.0, 1.0) * np.exp(-nt * 2.1)
            sub[s0:s1] += amp * env * (np.sin(phase) + 0.3 * np.sin(phase * 1.5))
        return sub

    if mode == "sub_swell":
        # v4: slow warm sub-bass swell (octave + fifth whisper), peaks mid-chord
        x = np.clip(ts / chord_dur, 0.0, 1.0)
        env = np.maximum(np.sin(np.pi * x), 0.0) ** 1.4
        f = root_f
        return 0.30 * env * (
            np.sin(2.0 * np.pi * f * ts)
            + 0.35 * np.sin(2.0 * np.pi * f * 2.0 * ts + 0.3)
            + 0.08 * np.sin(2.0 * np.pi * f * 3.0 * ts + 0.9)
        )

    if mode == "analog_bass":
        # v4: sustained low analog bass with slow brightness drift (no staccato, no ticks)
        env = np.clip(ts / 0.45, 0.0, 1.0) * np.clip((chord_dur - ts) / 0.5, 0.0, 1.0)
        bright = 0.25 + 0.20 * np.sin(2.0 * np.pi * 0.09 * ts)
        f = root_f if root_f >= 40.0 else root_f * 2.0
        raw = (
            np.sin(2.0 * np.pi * f * ts)
            + bright * np.sin(2.0 * np.pi * f * 2.0 * ts + 0.2)
            + 0.5 * bright * np.sin(2.0 * np.pi * f * 3.0 * ts + 0.6)
        )
        return 0.28 * env * np.tanh(1.2 * raw)

    if mode in ("soft_pulse", "soft_heartbeat"):
        # v4: very soft deep sine sub-pulse. 45ms attack => physically cannot click.
        f = root_f
        while f < 42.0:
            f *= 2.0
        period = beat_sec * 2.0
        hits = ((0.0, 1.0),) if mode == "soft_pulse" else ((0.0, 1.0), (0.34, 0.6))
        for p_i in range(int(math.ceil(chord_dur / period))):
            for off, amp in hits:
                st = p_i * period + off
                s0 = int(st * SR)
                s1 = min(len(ts), int((st + 1.2) * SR))
                if s0 >= len(ts):
                    break
                nt = np.arange(s1 - s0, dtype=np.float32) / SR
                env = np.clip(nt / 0.045, 0.0, 1.0) ** 2 * np.exp(-nt * 3.6)
                sub[s0:s1] += 0.24 * amp * env * np.sin(2.0 * np.pi * f * nt)
        return sub

    if mode == "storm_tom":
        # Urgent cinematic war/disaster low tom rhythm
        pattern = (0.0, 0.75, 1.5, 2.0, 3.0, 3.5, 4.0, 4.75, 5.5, 6.0, 7.0)
        for p_idx, b_off in enumerate(pattern):
            hit_t = b_off * beat_sec
            if hit_t >= chord_dur:
                continue
            s0 = int(hit_t * SR)
            s1 = min(len(ts), int((hit_t + 0.55) * SR))
            if s0 >= len(ts):
                break
            nt = np.arange(s1 - s0, dtype=np.float32) / SR
            amp = 0.38 if b_off in (0.0, 4.0) else 0.24
            f_tom = (root_f * 1.15 if p_idx % 2 == 0 else root_f * 1.45) * (1.0 + 0.6 * np.exp(-nt * 28.0))
            phase = 2.0 * np.pi * np.cumsum(f_tom) / SR
            sub[s0:s1] += amp * np.clip(nt / 0.008, 0.0, 1.0) * np.exp(-nt * 7.5) * np.tanh(1.6 * np.sin(phase))
        return sub

    return sub


def _render_lead_layer(
    ts: np.ndarray,
    chord_dur: float,
    beat_sec: float,
    mode: str,
    notes: Sequence[float],
    c_idx: int,
) -> Tuple[np.ndarray, np.ndarray]:
    l_out = np.zeros_like(ts)
    r_out = np.zeros_like(ts)
    if mode == "none" or not notes:
        return l_out, r_out

    if mode == "bell":
        nf = notes[c_idx % len(notes)]
        env = np.exp(-ts * 1.15) * np.clip(ts / 0.12, 0.0, 1.0)
        tone = 0.10 * env * (np.sin(2.0 * np.pi * nf * ts) + 0.20 * np.sin(2.0 * np.pi * nf * 2.0 * ts))
        pan = 0.65 if c_idx % 2 == 0 else 0.35
        return tone * pan, tone * (1.0 - pan)

    if mode == "glass":
        nf = notes[c_idx % len(notes)]
        env = np.maximum(np.sin(np.pi * np.clip(ts / chord_dur, 0.0, 1.0)), 0.0) ** 1.2
        vib = 1.0 + 0.0035 * np.sin(2.0 * np.pi * 0.45 * ts)
        gl = 0.075 * env * np.sin(2.0 * np.pi * nf * vib * ts)
        gr = 0.075 * env * np.sin(2.0 * np.pi * nf * (2.0 - vib) * ts + 0.7)
        return gl, gr

    if mode in ("sonar", "radar_ping"):
        ping_every = beat_sec * (4.0 if mode == "sonar" else 2.0)
        for p_i in range(int(math.ceil(chord_dur / ping_every))):
            st = p_i * ping_every + (beat_sec * 0.5 if mode == "radar_ping" else 0.2)
            s0 = int(st * SR)
            s1 = min(len(ts), int((st + 1.8) * SR))
            if s0 >= len(ts):
                break
            nt = np.arange(s1 - s0, dtype=np.float32) / SR
            nf = notes[(c_idx + p_i) % len(notes)]
            decay = 2.6 if mode == "sonar" else 5.5
            env = np.clip(nt / 0.008, 0.0, 1.0) * np.exp(-nt * decay)
            tone = (0.095 if mode == "sonar" else 0.075) * env * (
                np.sin(2.0 * np.pi * nf * nt) + 0.18 * np.sin(2.0 * np.pi * nf * 2.0 * nt)
            )
            pan = 0.32 if p_i % 2 == 0 else 0.68
            l_out[s0:s1] += tone * pan
            r_out[s0:s1] += tone * (1.0 - pan)
        return l_out, r_out

    if mode == "whale":
        # v4: one slow low gliding resonant "whale call" per chord
        nf = notes[c_idx % len(notes)]
        st = chord_dur * 0.15
        s0 = int(st * SR)
        s1 = min(len(ts), int((st + 4.8) * SR))
        if s0 < len(ts):
            nt = np.arange(s1 - s0, dtype=np.float32) / SR
            x = np.clip(nt / 4.8, 0.0, 1.0)
            glide = nf * (1.0 + 0.35 * np.sin(np.pi * x) - 0.10 * x)
            glide = glide * (1.0 + 0.006 * np.sin(2.0 * np.pi * 3.1 * nt))
            phase = 2.0 * np.pi * np.cumsum(glide) / SR
            env = np.sin(np.pi * x) ** 2
            tone = 0.10 * env * (np.sin(phase) + 0.25 * np.sin(2.0 * phase + 0.4))
            pan = 0.3 + 0.4 * x
            l_out[s0:s1] += tone * (1.0 - pan)
            r_out[s0:s1] += tone * pan
        return l_out, r_out

    if mode == "cello_line":
        # v4: slow legato bowed cello melody (2-bar notes, 0.6s bow attack, warm vibrato)
        step_sec = beat_sec * 4.0
        for step_i in range(int(math.ceil(chord_dur / step_sec))):
            st = step_i * step_sec
            s0 = int(st * SR)
            s1 = min(len(ts), int((st + step_sec * 1.1) * SR))
            if s0 >= len(ts):
                break
            nt = np.arange(s1 - s0, dtype=np.float32) / SR
            nf = notes[(c_idx * 2 + step_i) % len(notes)]
            vib = 1.0 + 0.0045 * np.clip(nt / 0.9, 0.0, 1.0) * np.sin(2.0 * np.pi * 5.1 * nt)
            phase = 2.0 * np.pi * np.cumsum(nf * vib) / SR
            env = np.clip(nt / 0.6, 0.0, 1.0) * np.clip((step_sec * 1.1 - nt) / 0.7, 0.0, 1.0)
            tone = 0.11 * env * (
                np.sin(phase) + 0.42 * np.sin(2.0 * phase + 0.2) + 0.20 * np.sin(3.0 * phase + 0.5)
                + 0.08 * np.sin(4.0 * phase + 0.9)
            )
            l_out[s0:s1] += tone * 0.55
            r_out[s0:s1] += tone * 0.45
        return l_out, r_out

    if mode == "piano_sparse":
        # v4: sparse, low-velocity noir piano (one note + soft lower octave every bar)
        step_sec = beat_sec * 4.0
        for step_i in range(int(math.ceil(chord_dur / step_sec))):
            st = step_i * step_sec + beat_sec * 0.5
            s0 = int(st * SR)
            s1 = min(len(ts), int((st + 3.6) * SR))
            if s0 >= len(ts):
                break
            nt = np.arange(s1 - s0, dtype=np.float32) / SR
            nf = notes[(c_idx * 2 + step_i) % len(notes)]
            env = np.clip(nt / 0.02, 0.0, 1.0) * np.exp(-nt * 1.1)
            tone = 0.085 * env * (
                np.sin(2.0 * np.pi * nf * nt)
                + 0.22 * np.sin(2.0 * np.pi * nf * 2.0 * nt + 0.3)
                + 0.40 * np.sin(2.0 * np.pi * nf * 0.5 * nt + 0.1)
            )
            pan = 0.42 if step_i % 2 == 0 else 0.58
            l_out[s0:s1] += tone * (1.0 - pan)
            r_out[s0:s1] += tone * pan
        return l_out, r_out

    # Stepped melodic motifs: arp | cowbell | music_box | marimba | piano | star_chime
    step_mult = {
        "arp": 0.5,
        "cowbell": 0.5,
        "music_box": 1.0,
        "marimba": 0.75,
        "piano": 2.0,
        "star_chime": 1.5,
    }.get(mode, 1.0)
    step_sec = beat_sec * step_mult

    for step_i in range(int(math.ceil(chord_dur / step_sec))):
        st = step_i * step_sec
        s0 = int(st * SR)
        note_len = 1.4 if mode in ("piano", "music_box", "star_chime") else 0.75
        s1 = min(len(ts), int((st + note_len) * SR))
        if s0 >= len(ts):
            break
        nt = np.arange(s1 - s0, dtype=np.float32) / SR
        nf = notes[(c_idx * 2 + step_i) % len(notes)]

        if mode == "cowbell":
            # Classic dark phonk metallic dual-ratio cowbell pluck (1.0 + 1.483)
            if step_i % 4 == 3:
                continue  # rhythmic pocket
            env = np.clip(nt / 0.004, 0.0, 1.0) * np.exp(-nt * 8.5)
            raw = np.sin(2.0 * np.pi * nf * nt) + 0.85 * np.sin(2.0 * np.pi * nf * 1.483 * nt)
            tone = 0.085 * env * np.tanh(2.2 * raw)
        elif mode == "music_box":
            det = 1.003 if step_i % 2 == 0 else 0.997
            env = np.clip(nt / 0.005, 0.0, 1.0) * np.exp(-nt * 2.4)
            tone = 0.085 * env * (
                np.sin(2.0 * np.pi * nf * nt)
                + 0.35 * np.sin(2.0 * np.pi * nf * 2.0 * det * nt)
                + 0.14 * np.sin(2.0 * np.pi * nf * 3.0 * nt)
            )
        elif mode == "marimba":
            env = np.clip(nt / 0.005, 0.0, 1.0) * np.exp(-nt * 6.8)
            tone = 0.11 * env * (
                np.sin(2.0 * np.pi * nf * nt) + 0.25 * np.sin(2.0 * np.pi * nf * 4.0 * nt)
            )
        elif mode == "piano":
            env = np.clip(nt / 0.012, 0.0, 1.0) * np.exp(-nt * 1.65)
            tone = 0.11 * env * (
                np.sin(2.0 * np.pi * nf * nt)
                + 0.28 * np.sin(2.0 * np.pi * nf * 2.0 * nt)
                + 0.09 * np.sin(2.0 * np.pi * nf * 3.0 * nt)
            )
        elif mode == "star_chime":
            env = np.clip(nt / 0.02, 0.0, 1.0) * np.exp(-nt * 2.2)
            tone = 0.075 * env * (
                np.sin(2.0 * np.pi * nf * nt) + 0.30 * np.sin(2.0 * np.pi * nf * 2.0 * nt + 0.5)
            )
        else:  # arp
            env = np.clip(nt / 0.012, 0.0, 1.0) * np.exp(-nt * 4.2)
            tone = 0.082 * env * (
                np.sin(2.0 * np.pi * nf * nt) + 0.28 * np.sin(2.0 * np.pi * nf * 2.0 * nt)
            )

        pan = 0.25 + 0.5 * ((step_i % 4) / 3.0)
        l_out[s0:s1] += tone * (1.0 - pan)
        r_out[s0:s1] += tone * pan

    return l_out, r_out


def _render_tick_layer(
    n: int,
    duration_sec: float,
    beat_sec: float,
    mode: str,
) -> Tuple[np.ndarray, np.ndarray]:
    l_out = np.zeros(n, dtype=np.float32)
    r_out = np.zeros(n, dtype=np.float32)
    if mode == "none":
        return l_out, r_out

    step_sec = beat_sec * (0.25 if mode == "urgent_clock" else (0.5 if mode == "tribal_rim" else 1.0))
    if mode == "metal_knock":
        step_sec = beat_sec * 2.5

    for step_i in range(int(math.ceil(duration_sec / step_sec))):
        st = step_i * step_sec
        s0 = int(st * SR)
        s1 = min(n, int((st + 0.16) * SR))
        if s0 >= n:
            break
        nt = np.arange(s1 - s0, dtype=np.float32) / SR
        if mode == "metal_knock":
            env = np.exp(-nt * 24.0)
            sig = 0.085 * env * (np.sin(2.0 * np.pi * 310.0 * nt) + 0.6 * np.sin(2.0 * np.pi * 685.0 * nt))
        elif mode == "tribal_rim":
            if step_i % 4 not in (1, 3):
                continue
            env = np.exp(-nt * 48.0)
            sig = 0.065 * env * np.sin(2.0 * np.pi * 520.0 * nt)
        else:
            f_tick = 1650.0 if step_i % 2 == 0 else 1180.0
            decay = 85.0 if mode == "urgent_clock" else 70.0
            amp = 0.065 if mode == "urgent_clock" else 0.050
            sig = amp * np.exp(-nt * decay) * np.sin(2.0 * np.pi * f_tick * nt)

        pan = 0.58 if step_i % 2 == 0 else 0.42
        l_out[s0:s1] += sig * pan
        r_out[s0:s1] += sig * (1.0 - pan)

    return l_out, r_out


def _render_texture_layer(
    n: int,
    t: np.ndarray,
    texture: str,
    gain: float,
    rng: np.random.Generator,
) -> Tuple[np.ndarray, np.ndarray]:
    raw_l = rng.normal(0.0, 1.0, n).astype(np.float32)
    raw_r = rng.normal(0.0, 1.0, n).astype(np.float32)

    k_len = {
        "tape": 32,
        "air": 48,
        "rain": 22,
        "wind": 76,
        "ocean": 128,
        "storm": 96,
        "vinyl": 40,
    }.get(texture, 48)
    kernel = np.ones(k_len, dtype=np.float32) / float(k_len)

    tex_l = np.convolve(raw_l, kernel, mode="same") * gain
    tex_r = np.convolve(raw_r, kernel, mode="same") * gain

    if texture in ("wind", "ocean", "storm"):
        swell = 0.65 + 0.35 * np.sin(2.0 * np.pi * 0.09 * t)
        tex_l *= swell
        tex_r *= 1.3 - swell * 0.5
        if texture == "storm":
            # Deep distant thunder rumble bed
            rumble = 0.045 * np.sin(2.0 * np.pi * 38.0 * t) * (0.5 + 0.5 * np.sin(2.0 * np.pi * 0.14 * t))
            tex_l += rumble
            tex_r += rumble
    elif texture in ("rain_vinyl", "deep_water", "metal_room"):
        # v4 textures: normalize filtered noise to unit RMS, then apply gain
        def _unit(x: np.ndarray) -> np.ndarray:
            return x / float(max(np.sqrt(np.mean(x * x)), 1e-9))

        if texture == "rain_vinyl":
            k2 = np.ones(10, dtype=np.float32) / 10.0
            rain_l = _unit(np.convolve(raw_l, k2, mode="same"))
            rain_r = _unit(np.convolve(raw_r, k2, mode="same"))
            # Soft warm crackle: sparse impulses smeared over ~4ms (no sharp pops)
            imp = (rng.random(n) > 0.9993).astype(np.float32) * rng.uniform(-1.0, 1.0, n).astype(np.float32)
            smear = np.hanning(180).astype(np.float32)
            crackle = np.convolve(imp, smear / smear.sum(), mode="same") * 6.0
            tex_l = gain * (rain_l * 0.8 + crackle)
            tex_r = gain * (rain_r * 0.8 + np.roll(crackle, 11))
        elif texture == "deep_water":
            k3 = np.ones(600, dtype=np.float32) / 600.0
            deep_l = _unit(np.convolve(raw_l, k3, mode="same"))
            deep_r = _unit(np.convolve(raw_r, k3, mode="same"))
            swell = 0.6 + 0.4 * np.sin(2.0 * np.pi * 0.05 * t)
            tex_l = gain * deep_l * swell
            tex_r = gain * deep_r * (1.2 - swell * 0.4)
        else:  # metal_room — slowly beating inharmonic low metallic resonance
            res_l = np.zeros(n, dtype=np.float32)
            res_r = np.zeros(n, dtype=np.float32)
            for r_i, (fr, rate) in enumerate(((97.0, 0.07), (141.3, 0.05), (223.7, 0.11), (311.9, 0.04))):
                am = 0.5 + 0.5 * np.sin(2.0 * np.pi * rate * t + r_i * 1.3)
                res_l += am * np.sin(2.0 * np.pi * fr * t + r_i)
                res_r += am * np.sin(2.0 * np.pi * fr * 1.003 * t + r_i * 0.7)
            k4 = np.ones(220, dtype=np.float32) / 220.0
            hiss = _unit(np.convolve(raw_l, k4, mode="same")) * 0.3
            tex_l = gain * (res_l * 0.5 + hiss)
            tex_r = gain * (res_r * 0.5 + np.roll(hiss, 37))
    elif texture == "vinyl":
        # Sparse vintage vinyl dust pops
        pops = (rng.random(n) > 0.99965).astype(np.float32) * rng.uniform(-0.14, 0.14, n).astype(np.float32)
        tex_l += pops
        tex_r += np.roll(pops, 7)

    return tex_l, tex_r


def _render_swell_layer(
    ts: np.ndarray,
    chord: Sequence[float],
    chord_dur: float,
    mode: str,
    gain: float,
) -> Tuple[np.ndarray, np.ndarray]:
    """v4: slow long-attack brass / choir / bowed-metal swell across each chord."""
    out_l = np.zeros_like(ts)
    out_r = np.zeros_like(ts)
    if mode == "none" or gain <= 0.0:
        return out_l, out_r

    x = np.clip(ts / chord_dur, 0.0, 1.0)
    # Swell rises from 20% to a peak at ~78% then releases into the next chord
    env = np.clip((x - 0.2) / 0.58, 0.0, 1.0) ** 1.6 * np.clip((1.0 - x) / 0.22, 0.0, 1.0)
    root = chord[0]
    while root < 70.0:
        root *= 2.0

    if mode == "brass":
        for f_mult, fg, det in ((1.0, 1.0, 0.002), (1.5, 0.55, -0.002), (2.0, 0.35, 0.001)):
            f = root * f_mult
            for h in range(1, 7):
                hg = fg / (h ** 1.15)
                out_l += hg * np.sin(2.0 * np.pi * f * (1.0 + det) * h * ts + 0.3 * h)
                out_r += hg * np.sin(2.0 * np.pi * f * (1.0 - det) * h * ts + 0.5 * h)
        # brightness opens with the swell (brass "blat" softened)
        out_l *= 0.35
        out_r *= 0.35
    elif mode == "choir":
        for idx_f, f in enumerate(chord[1:5]):
            sw = 0.75 + 0.25 * np.sin(2.0 * np.pi * (0.23 + idx_f * 0.05) * ts)
            out_l += sw * (np.sin(2.0 * np.pi * f * 2.0 * 1.003 * ts) + 0.3 * np.sin(2.0 * np.pi * f * 4.0 * ts))
            out_r += sw * (np.sin(2.0 * np.pi * f * 2.0 * 0.997 * ts + 0.6) + 0.3 * np.sin(2.0 * np.pi * f * 4.0 * ts + 0.4))
        out_l *= 0.45
        out_r *= 0.45
    else:  # metal — bowed-metal inharmonic partials
        for ratio, rg in ((1.0, 1.0), (2.76, 0.45), (5.40, 0.18)):
            f = root * ratio
            out_l += rg * np.sin(2.0 * np.pi * f * ts)
            out_r += rg * np.sin(2.0 * np.pi * f * 1.004 * ts + 0.8)
        out_l *= 0.6
        out_r *= 0.6

    return gain * env * out_l, gain * env * out_r


def _fft_lowpass(sig: np.ndarray, cutoff_hz: float) -> np.ndarray:
    """Zero-phase FFT low-pass with a smooth one-octave cosine roll-off (warm, click-free)."""
    if cutoff_hz <= 0.0:
        return sig
    n = len(sig)
    spec = np.fft.rfft(sig.astype(np.float64))
    freqs = np.fft.rfftfreq(n, 1.0 / SR)
    gain = np.ones_like(freqs)
    band = (freqs > cutoff_hz) & (freqs < cutoff_hz * 2.0)
    gain[band] = 0.5 * (1.0 + np.cos(np.pi * (freqs[band] - cutoff_hz) / cutoff_hz))
    gain[freqs >= cutoff_hz * 2.0] = 0.0
    return np.fft.irfft(spec * gain, n=n).astype(np.float32)


def _smoothstep(x: np.ndarray, lo: float, hi: float) -> np.ndarray:
    y = np.clip((x - lo) / max(hi - lo, 1e-6), 0.0, 1.0)
    return y * y * (3.0 - 2.0 * y)


def synthesize_from_spec(spec: PresetSpec, out_path: Path, duration_sec: float) -> None:
    """Render any PresetSpec cleanly into a 44.1 kHz 16-bit stereo WAV file."""
    n = int(math.ceil(duration_sec * SR))
    t = np.arange(n, dtype=np.float32) / SR
    rng = np.random.default_rng(spec.seed)

    beat_sec = 60.0 / spec.bpm
    chord_dur = beat_sec * spec.chord_beats

    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    num_chords = int(math.ceil(duration_sec / chord_dur))
    for c_idx in range(num_chords):
        start_s = int(c_idx * chord_dur * SR)
        end_s = min(n, int((c_idx + 1) * chord_dur * SR))
        if start_s >= n:
            break
        ts = np.arange(end_s - start_s, dtype=np.float32) / SR
        if spec.arc == "rise" and len(spec.chords) >= 2:
            # v4: tension half of the progression first, then the release half after ~55%
            half = len(spec.chords) // 2

            def _pick(ci: int) -> Tuple[float, ...]:
                prog = (ci * chord_dur) / max(duration_sec, 1e-6)
                return spec.chords[(ci % half) + (half if prog >= 0.55 else 0)]

            chord = _pick(c_idx)
            next_chord = _pick(c_idx + 1)
        else:
            chord = spec.chords[c_idx % len(spec.chords)]
            next_chord = spec.chords[(c_idx + 1) % len(spec.chords)]

        pad_l, pad_r = _render_pad_layer(ts, chord, chord_dur, spec.pad_timbre, beat_sec, c_idx)
        bass = _render_bass_layer(ts, chord[0], next_chord[0], chord_dur, beat_sec, spec.bass_mode)
        lead_l, lead_r = _render_lead_layer(
            ts, chord_dur, beat_sec, spec.lead_mode, spec.lead_notes, c_idx
        )

        if spec.bass_mode in ("sub_swell", "analog_bass", "soft_pulse", "soft_heartbeat"):
            bass = bass * spec.bass_gain

        left[start_s:end_s] += pad_l + bass + lead_l
        right[start_s:end_s] += pad_r + bass + lead_r

        if spec.swell_layer != "none":
            sw_l, sw_r = _render_swell_layer(ts, chord, chord_dur, spec.swell_layer, spec.swell_gain)
            if spec.arc == "rise":
                prog = (start_s + np.arange(end_s - start_s)) / float(n)
                sw_gate = _smoothstep(prog.astype(np.float32), 0.45, 0.9)
                sw_l = sw_l * sw_gate
                sw_r = sw_r * sw_gate
            left[start_s:end_s] += sw_l
            right[start_s:end_s] += sw_r

    if spec.arc == "rise":
        arc_env = 0.35 + 0.65 * _smoothstep(t / max(duration_sec, 1e-6), 0.12, 0.88)
        left *= arc_env
        right *= arc_env

    tick_l, tick_r = _render_tick_layer(n, duration_sec, beat_sec, spec.tick_mode)
    left += tick_l
    right += tick_r

    wet_l, wet_r = _apply_hall_reverb(left, right, scale=spec.reverb_mix)
    tex_l, tex_r = _render_texture_layer(n, t, spec.texture, spec.texture_gain, rng)

    if spec.master_lowpass_hz > 0.0:
        wet_l = _fft_lowpass(wet_l + tex_l, spec.master_lowpass_hz)
        wet_r = _fft_lowpass(wet_r + tex_r, spec.master_lowpass_hz)
        tex_l = np.zeros_like(tex_l)
        tex_r = np.zeros_like(tex_r)

    breath = 0.88 + 0.12 * np.sin(2.0 * np.pi * 0.06 * t)
    fade_in = np.clip(t / max(spec.fade_in_sec, 0.05), 0.0, 1.0)
    fade_out = np.clip((duration_sec - t) / 1.8, 0.0, 1.0)
    master = breath * fade_in * fade_out

    out_l = np.nan_to_num(np.tanh((wet_l + tex_l) * master * 1.15), nan=0.0, posinf=1.0, neginf=-1.0)
    out_r = np.nan_to_num(np.tanh((wet_r + tex_r) * master * 1.15), nan=0.0, posinf=1.0, neginf=-1.0)

    peak = float(max(np.max(np.abs(out_l)), np.max(np.abs(out_r)), 1e-6))
    scale = spec.target_peak / peak
    stereo = np.empty((n, 2), dtype="<i2")
    stereo[:, 0] = np.clip(out_l * scale * 32767.0, -32768, 32767).astype("<i2")
    stereo[:, 1] = np.clip(out_r * scale * 32767.0, -32768, 32767).astype("<i2")

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(out_path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(stereo.tobytes())


def resolve_music_style(style: str, allow_deprecated: bool = False) -> str:
    """
    Map a requested style to the preset that will actually be rendered.
    Unknown styles fall back to `snowfall`; deprecated presets (e.g. `ticking-doomsday`) are swapped
    for their tick-free replacement unless the owner explicitly allowed them.
    """
    if style not in PRESET_BY_NAME:
        return "snowfall"
    if PRESET_BY_NAME[style].deprecated and not allow_deprecated:
        replacement = DEPRECATED_REPLACEMENTS.get(style, "minimal-heartbeat-pad")
        print(
            f"[Music Library] WARNING: '{style}' is DEPRECATED / DO-NOT-USE-BY-DEFAULT "
            f"(the owner ruled this track out). Using '{replacement}' instead. "
            "Pass --allow-deprecated / --allow-deprecated-music only if the owner explicitly asked for it."
        )
        return replacement
    return style


def synthesize_music_preset(
    style: str,
    out_path: Path,
    duration_sec: float,
    allow_deprecated: bool = False,
) -> str:
    """Synthesize any built-in preset (unknown -> snowfall, deprecated -> safe replacement)."""
    chosen = resolve_music_style(style, allow_deprecated=allow_deprecated)
    synthesize_from_spec(PRESET_BY_NAME[chosen], out_path, duration_sec)
    return chosen


def generate_all_previews(
    out_dir: Path,
    duration_sec: float = 15.0,
    include_deprecated: bool = False,
) -> Dict[str, Path]:
    """Render stereo audition WAVs for every active copyright-free preset."""
    out_dir.mkdir(parents=True, exist_ok=True)
    specs = [sp for sp in PRESET_SPECS if include_deprecated or not sp.deprecated]
    outputs: Dict[str, Path] = {}
    for idx, spec in enumerate(PRESET_SPECS, start=1):
        if spec not in specs:
            continue
        target = out_dir / f"{idx:02d}-{spec.name}.wav"
        synthesize_from_spec(spec, target, duration_sec)
        outputs[spec.name] = target
        flag = "  [DEPRECATED]" if spec.deprecated else ""
        print(
            f"[Music Preview {len(outputs):02d}/{len(specs)}] {spec.name:22s} ({spec.category}) -> {target.name}{flag}"
        )
    return outputs


def print_catalog() -> None:
    print(
        f"StoryTold Studio — {len(ACTIVE_PRESETS)} active original copyright-free music presets "
        f"(+{len(DEPRECATED_PRESETS)} deprecated):"
    )
    last_cat = ""
    for idx, spec in enumerate(PRESET_SPECS, start=1):
        if spec.category != last_cat:
            print(f"\n[{spec.category}]")
            last_cat = spec.category
        mark = "  ✗ DEPRECATED" if spec.deprecated else ""
        print(f"  {idx:02d}. {spec.name:22s} — {spec.description}{mark}")


# ---------------------------------------------------------------------------
# Verification: numerical sanity + v4 click / tick detector
# ---------------------------------------------------------------------------
def _read_wav_stereo(path: Path) -> np.ndarray:
    with wave.open(str(path), "rb") as wf:
        raw = wf.readframes(wf.getnframes())
        ch = wf.getnchannels()
        sr = wf.getframerate()
    if sr != SR:
        raise ValueError(f"{path.name}: expected {SR} Hz, got {sr}")
    data = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0
    return data.reshape(-1, ch)


def transient_score(stereo: np.ndarray, cutoff_hz: float = 900.0, jump_db: float = 9.0) -> float:
    """
    Click / tick detector. High-passes the mono mix above 900 Hz, measures log energy in
    5 ms windows and counts sharp onsets per second: windows whose energy jumps more than
    `jump_db` above the max of the previous 20 ms. Clock ticks, rim clicks and knocks produce
    several such onsets every second; swells, bowed pads and stationary rain/air beds produce ~0.
    (Calibration: ticking-doomsday ≈ 2.1/s, storm-catastrophe ≈ 6.4/s, v4 presets ≤ 0.15/s.)
    """
    mono = stereo.mean(axis=1).astype(np.float64)
    spec = np.fft.rfft(mono)
    freqs = np.fft.rfftfreq(len(mono), 1.0 / SR)
    spec[freqs < cutoff_hz] = 0.0
    hp = np.fft.irfft(spec, n=len(mono))
    # skip fade in/out regions
    hp = hp[int(2.0 * SR): max(int(2.0 * SR) + 1, len(hp) - int(2.0 * SR))]
    win = int(0.005 * SR)
    usable = (len(hp) // win) * win
    if usable < win * 20:
        return 0.0
    energy_db = 10.0 * np.log10((hp[:usable].reshape(-1, win) ** 2).mean(axis=1) + 1e-12)
    prev = np.max(np.stack([np.roll(energy_db, k) for k in range(1, 5)]), axis=0)
    jumps = (energy_db - prev)[4:]
    return float((jumps > jump_db).sum() / (len(hp) / SR))


CLICK_THRESHOLD_PER_SEC = 1.0


def verify_presets(duration_sec: float = 20.0, include_deprecated: bool = False) -> bool:
    """Render presets to a temp dir and assert they synthesize cleanly (v4: zero ticking)."""
    ok = True
    names = [sp.name for sp in PRESET_SPECS if include_deprecated or not sp.deprecated]
    with tempfile.TemporaryDirectory() as tmp:
        for name in names:
            spec = PRESET_BY_NAME[name]
            path = Path(tmp) / f"{name}.wav"
            synthesize_from_spec(spec, path, duration_sec)
            data = _read_wav_stereo(path)
            problems: List[str] = []
            if data.shape[1] != 2:
                problems.append("not stereo")
            if not np.all(np.isfinite(data)):
                problems.append("NaN/Inf samples")
            peak = float(np.max(np.abs(data)))
            rms = float(np.sqrt(np.mean(data * data)))
            if peak > spec.target_peak + 0.01:
                problems.append(f"peak {peak:.3f} > target {spec.target_peak:.2f}")
            if rms < 0.01:
                problems.append(f"near-silent (rms {rms:.4f})")
            score = transient_score(data)
            is_v4 = name in V4_PRESETS
            if is_v4 and spec.tick_mode != "none":
                problems.append(f"tick_mode={spec.tick_mode} (v4 presets must be tick-free)")
            if (is_v4 or spec.deprecated) and score > CLICK_THRESHOLD_PER_SEC:
                problems.append(f"click onsets {score:.2f}/s > {CLICK_THRESHOLD_PER_SEC:.1f}/s (ticking detected)")
            status = "OK  " if not problems else "FAIL"
            if problems and not is_v4 and name not in DEPRECATED_PRESETS:
                # Legacy presets only fail on hard numerical problems
                hard = [p for p in problems if "click" not in p]
                status = "OK  " if not hard else "FAIL"
                problems = hard
            if spec.deprecated:
                status = "INFO"
            if status == "FAIL":
                ok = False
            tag = "v4" if is_v4 else ("deprecated" if spec.deprecated else "legacy")
            detail = f" <- {'; '.join(problems)}" if problems else ""
            print(
                f"[Verify {status}] {name:22s} [{tag:10s}] peak={peak:.3f} rms={rms:.3f} "
                f"clicks={score:4.2f}/s{detail}"
            )
    print(f"[Verify] {'ALL PRESETS CLEAN' if ok else 'FAILURES DETECTED'} ({len(names)} rendered)")
    return ok


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="StoryTold Studio v4 Procedural Music Library")
    parser.add_argument("--preview", action="store_true", help="Generate 15s preview WAVs for all active presets")
    parser.add_argument("--list", action="store_true", help="List all built-in presets by category")
    parser.add_argument("--verify", action="store_true", help="Synthesize every preset & run NaN/peak/click checks")
    parser.add_argument("--style", choices=list(MUSIC_PRESETS), help="Generate a single preset track")
    parser.add_argument("--duration", type=float, default=15.0, help="Duration in seconds (default 15)")
    parser.add_argument("--out", type=str, help="Output file or folder path")
    parser.add_argument(
        "--include-deprecated",
        action="store_true",
        help="Also render deprecated / archived presets in --preview / --verify",
    )
    parser.add_argument(
        "--allow-deprecated",
        action="store_true",
        help="Allow --style to render a deprecated preset (ONLY if the owner explicitly asked)",
    )
    args = parser.parse_args()

    if args.list:
        print_catalog()
    elif args.verify:
        sys.exit(0 if verify_presets(include_deprecated=args.include_deprecated) else 1)
    elif args.preview or not args.style:
        target_dir = Path(args.out) if args.out else (ROOT / "out" / "music-previews")
        generate_all_previews(target_dir, duration_sec=args.duration, include_deprecated=args.include_deprecated)
    else:
        target_file = Path(args.out) if args.out else (ROOT / "out" / "music-previews" / f"{args.style}.wav")
        used = synthesize_music_preset(args.style, target_file, args.duration, allow_deprecated=args.allow_deprecated)
        print(f"[Music Library] Generated {used} -> {target_file}")
