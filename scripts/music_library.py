#!/usr/bin/env python3
"""
StoryTold Studio — 20-Preset 100% Original Copyright-Free Procedural Music Library.

Generates stereo 44.1 kHz 16-bit WAV documentary & edit scores with zero Content ID risk
across 5 curated categories (20 distinct presets):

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
    15. aftermath-rain     — A minor 62 BPM fragile sparse felt piano + warm cello + steady rain
    16. dawn-rescue        — C minor -> Eb major 76 BPM dark tension blooming into hopeful chords

  E. Space, Sci-Fi & Thriller Tension:
    17. apollo-orbit       — E minor 70 BPM Interstellar-inspired space organ + orbital arpeggio
    18. cosmic-horizon     — G minor 64 BPM deep-space sweeping sub horizon + sparkling star chimes
    19. ticking-doomsday   — C minor 112 BPM high-urgency thriller clockwork + taut staccato bass
    20. shadow-stalker     — F Phrygian 82 BPM eerie horror minor-2nd clusters + metallic dread knocks

  F. v4.0 Cinematic Atmosphere (3D documentary scores):
    21. deep-ocean-abyss   — D Aeolian 54 BPM bioluminescent abyss choir + rising bubble glints + ocean hush
    22. zimmer-sub-drone   — C minor 60 BPM massive brass "braam" swells + cello ostinato + sub pressure
    23. midnight-mystery   — B minor 68 BPM nocturnal glass-harmonic mystery + soft clock pulse + dark air

Audition only selected presets (15s stereo WAVs -> out/music-previews/):
  .venv/bin/python scripts/music_library.py --preview-music deep-ocean-abyss zimmer-sub-drone midnight-mystery

Run directly to audition all 20 presets (15s stereo WAVs -> out/music-previews/):
  .venv/bin/python scripts/music_library.py --preview
  .venv/bin/python scripts/music_library.py --list
"""

from __future__ import annotations

import argparse
import math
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
        description="Quiet heartbreaking A-minor epilogue + sparse felt piano notes + soothing steady rain",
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
        description="Oppenheimer / Chernobyl 112 BPM urgent thriller clockwork + taut staccato bass pulse",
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

    # ==================== F. v4.0 CINEMATIC ATMOSPHERE ====================
    PresetSpec(
        name="deep-ocean-abyss",
        category="v4.0 Cinematic Atmosphere",
        description="Bioluminescent D-Aeolian abyss choir + rising bubble glints + slow sub swells + deep ocean hush",
        seed=611,
        bpm=54.0,
        chord_beats=8.0,
        chords=(
            (36.71, 73.42, 110.00, 146.83, 174.61, 220.00),   # Dm(add9) low
            (29.14, 58.27, 116.54, 146.83, 174.61, 220.00),   # Bbmaj7
            (43.65, 87.31, 130.81, 174.61, 220.00, 261.63),   # F(add9)
            (32.70, 65.41, 98.00, 130.81, 164.81, 196.00),    # C(sus2) suspended lift
        ),
        pad_timbre="choir",
        bass_mode="sub_drone",
        lead_mode="bio_bubble",
        lead_notes=(587.33, 659.25, 880.00, 698.46, 783.99, 587.33, 1046.50, 880.00),
        tick_mode="none",
        texture="ocean",
        texture_gain=0.030,
        reverb_mix=1.60,
        target_peak=0.74,
        fade_in_sec=1.4,
    ),
    PresetSpec(
        name="zimmer-sub-drone",
        category="v4.0 Cinematic Atmosphere",
        description="Epic C-minor brass 'braam' swells + driving cello ostinato + seismic sub pressure",
        seed=622,
        bpm=60.0,
        chord_beats=8.0,
        chords=(
            (32.70, 65.41, 98.00, 130.81, 155.56, 196.00),    # Cm
            (25.96, 51.91, 103.83, 130.81, 155.56, 207.65),   # Ab
            (38.89, 77.78, 116.54, 155.56, 196.00, 233.08),   # Eb
            (29.14, 58.27, 116.54, 146.83, 174.61, 233.08),   # Bb
        ),
        pad_timbre="cello",
        bass_mode="braam",
        lead_mode="none",
        lead_notes=(),
        tick_mode="none",
        texture="air",
        texture_gain=0.014,
        reverb_mix=1.35,
        target_peak=0.80,
        fade_in_sec=0.8,
    ),
    PresetSpec(
        name="midnight-mystery",
        category="v4.0 Cinematic Atmosphere",
        description="Nocturnal B-minor glass-harmonic mystery + soft clock pulse + creeping cello + dark air",
        seed=633,
        bpm=68.0,
        chord_beats=8.0,
        chords=(
            (61.74, 123.47, 146.83, 185.00, 220.00, 277.18),  # Bm9
            (49.00, 98.00, 146.83, 185.00, 246.94, 293.66),   # Gmaj7
            (55.00, 110.00, 130.81, 164.81, 220.00, 246.94),  # Am(add9) borrowed
            (46.25, 92.50, 138.59, 174.61, 220.00, 277.18),   # F#7(b9) feel
        ),
        pad_timbre="cello",
        bass_mode="pulse_8th",
        lead_mode="glass",
        lead_notes=(739.99, 659.25, 587.33, 554.37),
        tick_mode="soft_clock",
        texture="air",
        texture_gain=0.018,
        reverb_mix=1.40,
        target_peak=0.76,
    ),
)

PRESET_BY_NAME: Dict[str, PresetSpec] = {spec.name: spec for spec in PRESET_SPECS}
MUSIC_PRESETS: Tuple[str, ...] = tuple(spec.name for spec in PRESET_SPECS)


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

    if mode == "braam":
        # Massive cinematic brass 'braam': slow swell on every chord, saturated detuned saws + sub
        swell = np.clip(ts / 1.6, 0.0, 1.0) ** 1.6 * np.exp(-np.maximum(ts - 2.2, 0.0) * 0.55)
        tail = np.maximum(np.sin(np.pi * np.clip(ts / chord_dur, 0.0, 1.0)), 0.0) ** 0.8
        env = np.maximum(swell, 0.35 * tail)
        raw = np.zeros_like(ts)
        for det in (0.996, 1.0, 1.004):
            ph = (root_f * 2.0 * det * ts) % 1.0
            raw += 2.0 * ph - 1.0
        raw += 0.6 * np.sin(2.0 * np.pi * root_f * 3.0 * ts)
        brass = np.tanh(1.8 * raw / 3.0)
        sub_tone = np.sin(2.0 * np.pi * root_f * ts)
        return env * (0.16 * brass + 0.24 * sub_tone)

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

    if mode == "bio_bubble":
        # Rising bioluminescent bubble glints: short upward-gliding sine blips scattered across the chord
        rng_b = np.random.default_rng(9000 + c_idx)
        n_blips = int(max(3, chord_dur / (beat_sec * 0.75)))
        for b_i in range(n_blips):
            st = float(rng_b.uniform(0.0, max(0.1, chord_dur - 0.8)))
            s0 = int(st * SR)
            dur_b = float(rng_b.uniform(0.35, 0.9))
            s1 = min(len(ts), int((st + dur_b) * SR))
            if s0 >= len(ts) or s1 <= s0:
                continue
            nt = np.arange(s1 - s0, dtype=np.float32) / SR
            nf = notes[(c_idx * 3 + b_i) % len(notes)]
            glide = 1.0 + 0.35 * (nt / dur_b) ** 1.5
            phase = 2.0 * np.pi * nf * np.cumsum(glide) / SR
            env = np.clip(nt / 0.01, 0.0, 1.0) * np.exp(-nt * 4.0)
            tone = 0.045 * env * (np.sin(phase) + 0.22 * np.sin(2.0 * phase))
            pan = float(rng_b.uniform(0.15, 0.85))
            l_out[s0:s1] += tone * (1.0 - pan)
            r_out[s0:s1] += tone * pan
        # Long glassy bioluminescent shimmer under the blips
        nf = notes[c_idx % len(notes)] * 0.5
        env = np.maximum(np.sin(np.pi * np.clip(ts / chord_dur, 0.0, 1.0)), 0.0) ** 1.5
        sh = 0.030 * env * np.sin(2.0 * np.pi * nf * ts + 0.4 * np.sin(2.0 * np.pi * 0.3 * ts))
        return l_out + sh, r_out + sh * 0.92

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
    elif texture == "vinyl":
        # Sparse vintage vinyl dust pops
        pops = (rng.random(n) > 0.99965).astype(np.float32) * rng.uniform(-0.14, 0.14, n).astype(np.float32)
        tex_l += pops
        tex_r += np.roll(pops, 7)

    return tex_l, tex_r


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
        chord = spec.chords[c_idx % len(spec.chords)]
        next_chord = spec.chords[(c_idx + 1) % len(spec.chords)]

        pad_l, pad_r = _render_pad_layer(ts, chord, chord_dur, spec.pad_timbre, beat_sec, c_idx)
        bass = _render_bass_layer(ts, chord[0], next_chord[0], chord_dur, beat_sec, spec.bass_mode)
        lead_l, lead_r = _render_lead_layer(
            ts, chord_dur, beat_sec, spec.lead_mode, spec.lead_notes, c_idx
        )

        left[start_s:end_s] += pad_l + bass + lead_l
        right[start_s:end_s] += pad_r + bass + lead_r

    tick_l, tick_r = _render_tick_layer(n, duration_sec, beat_sec, spec.tick_mode)
    left += tick_l
    right += tick_r

    wet_l, wet_r = _apply_hall_reverb(left, right, scale=spec.reverb_mix)
    tex_l, tex_r = _render_texture_layer(n, t, spec.texture, spec.texture_gain, rng)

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


def synthesize_music_preset(style: str, out_path: Path, duration_sec: float) -> str:
    """Synthesize any built-in preset (falls back to snowfall if unknown)."""
    chosen = style if style in PRESET_BY_NAME else "snowfall"
    synthesize_from_spec(PRESET_BY_NAME[chosen], out_path, duration_sec)
    return chosen


def generate_all_previews(
    out_dir: Path, duration_sec: float = 15.0, only: Sequence[str] | None = None
) -> Dict[str, Path]:
    """Render stereo audition WAVs for all built-in presets (or only the named subset)."""
    out_dir.mkdir(parents=True, exist_ok=True)
    outputs: Dict[str, Path] = {}
    for idx, spec in enumerate(PRESET_SPECS, start=1):
        if only and spec.name not in only:
            continue
        target = out_dir / f"{idx:02d}-{spec.name}.wav"
        synthesize_from_spec(spec, target, duration_sec)
        outputs[spec.name] = target
        print(f"[Music Preview {idx:02d}/{len(PRESET_SPECS)}] {spec.name:20s} ({spec.category}) -> {target.name}")
    return outputs


def print_catalog() -> None:
    print(f"StoryTold Studio — {len(PRESET_SPECS)} Original Copyright-Free Music Presets:\n")
    last_cat = ""
    for idx, spec in enumerate(PRESET_SPECS, start=1):
        if spec.category != last_cat:
            print(f"\n[{spec.category}]")
            last_cat = spec.category
        print(f"  {idx:02d}. {spec.name:20s} — {spec.description}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="StoryTold Studio Procedural Music Library")
    parser.add_argument("--preview", action="store_true", help="Generate 15s preview WAVs for all presets")
    parser.add_argument(
        "--preview-music",
        nargs="+",
        choices=list(MUSIC_PRESETS),
        metavar="STYLE",
        help="Generate 15s preview WAVs for only the named presets",
    )
    parser.add_argument("--list", action="store_true", help="List all built-in presets by category")
    parser.add_argument("--style", choices=list(MUSIC_PRESETS), help="Generate a single preset track")
    parser.add_argument("--duration", type=float, default=15.0, help="Duration in seconds (default 15)")
    parser.add_argument("--out", type=str, help="Output file or folder path")
    args = parser.parse_args()

    if args.list:
        print_catalog()
    elif args.preview_music:
        target_dir = Path(args.out) if args.out else (ROOT / "out" / "music-previews")
        generate_all_previews(target_dir, duration_sec=args.duration, only=args.preview_music)
    elif args.preview or not args.style:
        target_dir = Path(args.out) if args.out else (ROOT / "out" / "music-previews")
        generate_all_previews(target_dir, duration_sec=args.duration)
    else:
        target_file = Path(args.out) if args.out else (ROOT / "out" / "music-previews" / f"{args.style}.wav")
        synthesize_music_preset(args.style, target_file, args.duration)
        print(f"[Music Library] Generated {args.style} -> {target_file}")
