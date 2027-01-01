export type AspectMode = 'vertical' | 'landscape';

export type ThemePresetId =
  | 'modern-radar'
  | 'vintage-archive'
  | 'abyssal-ocean'
  | 'misty-mountain'
  | 'valor-memorial'
  | 'noir-coldcase'
  | 'apollo-space';

export type CaptionStyle =
  | 'glass-pill'
  | 'cinema-subtitle'
  | 'bold-impact'
  | 'archival-bar'
  | 'viral-pop'
  // v4.0 Creative Upgrade caption identities
  | 'cinema-serif'
  | 'bold-kinetic'
  | 'netflix-clean'
  | 'noir-minimal'
  | 'editorial-highlight';

/**
 * v4.0 episode-level visual identity (HUD / chrome / scene typography).
 * - 'minimal-cinema' (DEFAULT when omitted): zero pills, tiny low-opacity STORYTOLD watermark, full-bleed visuals
 * - 'netflix-doc': HBO/Netflix documentary lower-thirds + subtle archival source credit
 * - 'editorial-vox': editorial serif headline cards, warm film grain, framed archival plates
 * - 'noir-cinema': letterboxed high-contrast moody framing + red/amber flash on key beats
 * - 'tactical-hud': legacy badge/callout look, cleaned up to at most ONE top tag
 */
export type HudStyle =
  | 'minimal-cinema'
  | 'netflix-doc'
  | 'editorial-vox'
  | 'noir-cinema'
  | 'tactical-hud';

/** 'documentary' = 16:9 long-form: natural pauses, hard cuts inside a chapter, two-line subtitles, serif chapter plates */
export type PacingMode = 'shorts' | 'cinematic' | 'documentary';

export type BuiltinSfxType =
  | 'impact-boom'
  | 'whoosh'
  | 'alarm-beep'
  | 'heartbeat'
  | 'riser'
  | 'static-burst'
  | 'camera-shutter'
  | 'tick-tock'
  | 'water-splash'
  | 'crisp-click'
  | 'metal-clank'
  | 'concrete-pour'
  | 'stone-thud'
  | 'cable-snap'
  | 'hydraulic-hiss'
  | 'glass-tap'
  | 'gear-ratchet'
  // Loopable 12s ambience beds, meant for `scene.ambience`
  | 'bed-highland-night'
  | 'bed-low-wind'
  | 'bed-fountain';

export interface SfxCue {
  /** Built-in procedural SFX name (auto-generated into public/audio/sfx/) */
  type?: BuiltinSfxType;
  /** Or custom audio file relative to public/ */
  src?: string;
  /** Offset in seconds from scene start */
  atSceneSec?: number;
  /** Pin the sound to a spoken word instead ("popped", or "gas#2" for the second time); the build fills in atSceneSec */
  atWord?: string;
  /** Shift from `atWord` in seconds (negative = earlier) */
  offsetSec?: number;
  /** Playback volume (0.0 - 1.0, default 0.48) */
  volume?: number;
}

/** Quiet looping bed under one scene; neighbours that share a `type` play as one uninterrupted bed */
export interface AmbienceBed {
  type: BuiltinSfxType;
  /** Playback volume (0.0 - 1.0, default 0.06) */
  volume?: number;
  /** Cut the bed dead at this many seconds into the scene */
  stopAtSec?: number;
}

export type VoiceProvider = 'elevenlabs' | 'gemini' | 'kokoro' | 'edge-tts' | 'external';

export type MusicStyle =
  | 'aura-dark-synth'
  | 'aura-phonk-drift'
  | 'aura-ethereal-void'
  | 'aura-cyber-noir'
  | 'mystery-pulse'
  | 'cold-case-box'
  | 'radar-midnight'
  | 'unsolved-archive'
  | 'survival-tension'
  | 'storm-catastrophe'
  | 'jungle-labyrinth'
  | 'abyssal-dive'
  | 'snowfall'
  | 'valor-elegy'
  /** @deprecated Archived: the owner dislikes this track. Never use, propose or preview it. */
  | 'aftermath-rain'
  | 'dawn-rescue'
  | 'apollo-orbit'
  | 'cosmic-horizon'
  /** @deprecated Repetitive ticking/clicking percussion — NEVER use unless explicitly requested by the owner. */
  | 'ticking-doomsday'
  | 'shadow-stalker'
  | 'drone'
  // v4.0 cinema-grade tick-free scores
  /** @deprecated Archived: the owner dislikes this track. Never use, propose or preview it. */
  | 'zimmer-sub-drone'
  | 'melancholic-cello'
  | 'cold-war-tension'
  | 'deep-ocean-abyss'
  | 'noir-piano-rain'
  | 'tragic-requiem'
  | 'midnight-mystery'
  | 'industrial-dread'
  | 'heroic-rise'
  | 'minimal-heartbeat-pad'
  | 'custom';

export interface WordTimestamp {
  word: string;
  startSec: number;
  endSec: number;
}

export interface ArchivalAudioClip {
  /** Relative path under public/, e.g. "audio/clips/atc-final.mp3" */
  src: string;
  /** Optional display badge for the archival clip */
  label?: string;
  /** Playback volume (0.0 - 1.0, default 1.0) */
  volume?: number;
  /** Trim start in source file (seconds) */
  trimStartSec?: number;
  /** Clip playback duration in seconds (auto-measured by build_episode.py if omitted) */
  durationSec?: number;
  /** Offset from scene start in seconds when this archival clip plays (computed by build_episode.py) */
  playAtSceneSec?: number;
}

export interface RadarWaypoint {
  id: string;
  label: string;
  /** Normalized 0..100 coordinates on the SVG radar canvas */
  x: number;
  y: number;
  timeLabel?: string;
  alert?: boolean;
}

export interface RadioLine {
  timestamp: string;
  speaker: string;
  role: 'atc' | 'cockpit' | 'system';
  text: string;
  /** Delay in seconds from scene start when this line appears */
  atSec: number;
}

export interface StatMetric {
  label: string;
  value: number;
  suffix?: string;
  prefix?: string;
  accent?: 'cyan' | 'amber' | 'crimson';
}

export type SceneType =
  | 'title-card'
  | 'illustrated-scene'
  | 'radar-map'
  | 'radio-transcript'
  | 'timeline-stat'
  | 'chapter-beat'
  | 'evidence-card'
  | 'split-reveal'
  | 'animated-scene'
  | 'archival-clip'
  | 'omni-clip';

export type ArchivalMediaType = 'photo' | 'video';

export type ArchivalFitMode = 'cover' | 'dossier-frame' | 'full-bleed-kenburns' | 'parallax-float';

export interface ArchivalCallout {
  /** Normalized 0..100 horizontal focus coordinate for pulsing red tactical target ring */
  x?: number;
  /** Normalized 0..100 vertical focus coordinate */
  y?: number;
  /** Circle radius in px (default 76) */
  radius?: number;
  /** Short callout tag next to focus circle (e.g. "ACTUAL WRECKAGE • 1971") */
  label?: string;
  /** Optional Johnny-Harris-style animated yellow highlighter headline bar */
  highlightHeadline?: string;
}

export interface ProofOverlay {
  /** Relative path under public/, e.g. "archival/juliane/real-survivor.jpg" or ".mp4" */
  src: string;
  /** 'photo' (default) or 'video' */
  mediaType?: ArchivalMediaType;
  /** Short bold evidence caption strip on the PiP card (e.g. "REAL PHOTO • DEC 1971") */
  caption: string;
  /** Clean small attribution (e.g. "Wikimedia Commons" or "NASA Public Domain") */
  sourceCredit?: string;
  /** Seconds from scene start when the evidence card springs in (default 1.0) */
  startSec?: number;
  /** How many seconds the evidence card stays visible (default 3.0) */
  durationSec?: number;
  /** Placement in safe frame area (default 'top-right') */
  position?: 'top-right' | 'top-left' | 'bottom-right' | 'center-pop';
  /** Subtle polaroid/dossier tilt angle in degrees (default -2.4) */
  tiltDeg?: number;
  /** Optional start offset for video PiP in seconds */
  trimStartSec?: number;
}

export interface BaseScene {
  id: string;
  type: SceneType;
  /** Narration spoken during this scene */
  narration: string;
  /** Optional authentic archival audio clip played inside this scene (narrator pauses & music ducks) */
  audioClip?: ArchivalAudioClip;
  /** Optional Picture-in-Picture real archival photo/clip popping onto ANY scene (ideal over 2D animations!) */
  proofOverlay?: ProofOverlay;
  /** Optional sound effect cues synced to moments inside this scene */
  sfx?: SfxCue[];
  /** Quiet looping ambience under this scene */
  ambience?: AmbienceBed;
  /** Consecutive scenes sharing a take name are narrated in ONE TTS request, then cut at the silences */
  voiceTake?: string;
  /** documentary pacing: silence after the narration (default 0.65s). Shorts: only on the last scene (default 0.75s) */
  pauseAfterSec?: number;
  /** Optional explicit minimum duration in seconds */
  durationSec?: number;
  /** Actual computed start/end times filled by build_episode.py */
  startSec?: number;
  endSec?: number;
  /** Optional small top badge (e.g., "01:21 MYT • SOUTH CHINA SEA") */
  badge?: string;
  /** v4: mark a dramatic key beat (noir-cinema red/amber accent flash on entry) */
  keyBeat?: boolean;
}

export interface TitleCardScene extends BaseScene {
  type: 'title-card';
  eyebrow: string;
  title: string;
  subtitle: string;
  accent?: 'cyan' | 'amber' | 'crimson';
}

export interface IllustratedScene extends BaseScene {
  type: 'illustrated-scene';
  /** Relative path under public/, e.g. "assets/flight19-formation.jpg" */
  imageSrc: string;
  motion?: 'zoom-in' | 'zoom-out' | 'pan-right' | 'pan-left';
  headline?: string;
  sublabel?: string;
  citation?: string;
  stats?: StatMetric[];
  outroTagline?: string;
}

export interface RadarMapScene extends BaseScene {
  type: 'radar-map';
  title: string;
  subtitle?: string;
  waypoints: RadarWaypoint[];
  anomalyIndex?: number;
  telemetry: {
    label: string;
    value: string;
    alert?: boolean;
  }[];
  statusBanner?: string;
}

export interface RadioTranscriptScene extends BaseScene {
  type: 'radio-transcript';
  channelLabel: string;
  frequency: string;
  lines: RadioLine[];
  signalLostAtSec?: number;
  signalLostLabel?: string;
}

export interface TimelineStatScene extends BaseScene {
  type: 'timeline-stat';
  headline: string;
  subtitle?: string;
  metrics: StatMetric[];
  milestones?: { time: string; label: string; highlight?: boolean }[];
}

export interface ChapterBeatScene extends BaseScene {
  type: 'chapter-beat';
  /** documentary pacing: an empty string turns the plate into the film's main title */
  chapterNumber: string;
  title: string;
  statement: string;
  accent?: 'cyan' | 'amber' | 'crimson';
}

export interface EvidenceCardScene extends BaseScene {
  type: 'evidence-card';
  caseCode: string;
  headline: string;
  imageSrc: string;
  facts: { label: string; value: string; highlight?: boolean }[];
  sourceNote?: string;
}

export interface SplitRevealScene extends BaseScene {
  type: 'split-reveal';
  headline: string;
  leftTitle: string;
  leftTag: string;
  leftPoints: string[];
  leftAccent?: 'cyan' | 'amber' | 'crimson';
  rightTitle: string;
  rightTag: string;
  rightPoints: string[];
  rightAccent?: 'cyan' | 'amber' | 'crimson';
}

export interface AnimatedStoryScene extends BaseScene {
  type: 'animated-scene';
  /** Registered custom 2D vector animation ID */
  animationId: string;
  /** Clean architectural stage label (e.g. "STAGE 01 • SHEET PILES"); editorial-vox draws it as a hairline label, no card */
  locationTag?: string;
  /** Optional top eyebrow label */
  eyebrow?: string;
  /** Optional scene headline */
  headline?: string;
  /** Optional subtitle / stat footer */
  captionNote?: string;
}

export interface ArchivalClipScene extends BaseScene {
  type: 'archival-clip';
  /** Relative path under public/, e.g. "archival/nasa/apollo13-launch.mp4" or "archival/juliane.jpg" */
  src: string;
  /** 'photo' | 'video' */
  mediaType: ArchivalMediaType;
  /** Optional motion for photos (default 'zoom-in') */
  motion?: 'zoom-in' | 'zoom-out' | 'pan-right' | 'pan-left';
  /** Archival stamp pill (e.g. "REAL FOOTAGE • NASA 1970" or "ARCHIVAL PHOTO • 1971") */
  eraLabel?: string;
  /** Optional bold headline shown in top dossier bar */
  title?: string;
  /** Optional concise context line under title */
  subtitle?: string;
  /** Clean source credit pill (e.g. "SOURCE: NASA / PUBLIC DOMAIN" or "SOURCE: WIKIMEDIA COMMONS") */
  sourceCredit?: string;
  /** Color grade look: 'authentic' | 'vintage-bw' | 'film-warm' | 'tactical-dark' */
  filterMode?: 'authentic' | 'vintage-bw' | 'film-warm' | 'tactical-dark';
  /**
   * Framing mode (default chosen by hudStyle when omitted):
   * - 'full-bleed-kenburns': fills the entire frame with slow zoom/pan, 16mm grain & caption-safe vignette
   * - 'parallax-float': large 88%-width editorial plate with gentle 3D tilt/float, soft shadow & light leak
   * - 'dossier-frame': legacy boxed frame (tactical-hud default for vertical photos)
   * - 'cover': plain full-frame cover
   */
  fitMode?: ArchivalFitMode;
  /** Video trim start in seconds (for mediaType: 'video') */
  trimStartSec?: number;
  /** Video playback speed (default 1.0) */
  playbackRate?: number;
  /** Mute real clip audio so narration stays clean (default true) */
  muted?: boolean;
  /** Volume if muted === false (default 0.35) */
  volume?: number;
  /** Optional animated tactical target ring & yellow highlighter headline sweep */
  callout?: ArchivalCallout;
  /** Crisp 6-frame archival camera-shutter flash on scene entry (default true for photos) */
  cameraFlash?: boolean;
}

export interface OmniGenerationSpec {
  /** Detailed cinematic animation prompt for Gemini Omni 1.2 Flash */
  prompt: string;
  /** Desired clip duration in whole seconds (3..15, default 10) */
  durationSec?: number;
  /** Reference image paths relative to public/ (up to 6 images for style/character consistency) */
  referenceImages?: string[];
  /** Optional first-frame image path relative to public/ (first-frame-to-video animation) */
  firstFrameImage?: string;
  /** Optional creative style tag */
  styleTag?: string;
}

export interface OmniClipScene extends BaseScene {
  type: 'omni-clip';
  /** Relative path under public/, e.g. "omni/chernobyl-divers/01-hook.mp4" */
  src: string;
  /** Optional fallback poster image relative to public/ */
  posterSrc?: string;
  /** Video trim start in seconds */
  trimStartSec?: number;
  /** Video playback speed (default 1.0) */
  playbackRate?: number;
  /** Keep subtle native Omni ambient audio underneath narration (default false) */
  ambientAudio?: boolean;
  /** Native ambient audio volume when ambientAudio is true (default 0.22) */
  ambientVolume?: number;
  /** Optional sleek top-left cinematic location/date pill */
  locationTag?: string;
  /** Optional bold headline overlay */
  title?: string;
  /** Optional animated highlight callout or tactical focus ring */
  callout?: ArchivalCallout;
  /** Color grade look: 'native' (untouched) | 'cinematic-contrast' | 'noir-glow' */
  gradeMode?: 'native' | 'cinematic-contrast' | 'noir-glow';
  /** Gemini Omni 1.2 Flash generation recipe consumed by scripts/generate_omni_clips.py */
  omni?: OmniGenerationSpec;
}

export type EpisodeScene =
  | TitleCardScene
  | IllustratedScene
  | RadarMapScene
  | RadioTranscriptScene
  | TimelineStatScene
  | ChapterBeatScene
  | EvidenceCardScene
  | SplitRevealScene
  | AnimatedStoryScene
  | ArchivalClipScene
  | OmniClipScene;

export interface MusicDuckingConfig {
  enabled: boolean;
  normalVolume: number;
  duckedVolume: number;
}

export interface EpisodeConfig {
  id: string;
  channelName: string;
  title: string;
  fps: number;
  /** TTS provider: elevenlabs | gemini | kokoro | edge-tts | external */
  voiceProvider?: VoiceProvider;
  /** Provider-specific voice name or ElevenLabs Voice ID */
  voice: string;
  /** Acting direction prompt for Gemini 2.5 Flash TTS */
  voiceStylePrompt?: string;
  voiceRate?: string;
  /** Pitch-preserving narration time-stretch applied after TTS (e.g. 1.2 = 20% faster). Default 1.0 */
  voiceTempo?: number;
  voicePitch?: string;
  /** Optional external pre-recorded voiceover file (relative to public/) */
  externalVoiceoverSrc?: string;
  /** Generated or resolved voiceover path under public/ */
  voiceoverSrc?: string;
  /** Built-in ambient style when musicSrc is not supplied: snowfall | drone | custom */
  musicStyle?: MusicStyle;
  /** Relative path under public/ for background music / ambient score */
  musicSrc?: string;
  /** Start offset inside background music track (seconds) */
  musicStartSec?: number;
  musicVolume?: number;
  musicDucking?: MusicDuckingConfig;
  /** Visual theme preset tailored to the story genre */
  themePreset?: ThemePresetId;
  /** Caption visual style override (defaults to the hudStyle's paired caption, or the theme's for tactical-hud) */
  captionStyle?: CaptionStyle;
  /** editorial-highlight only: tint the active word pill with `accentColor` (default: neutral dark glass) */
  captionPillAccent?: boolean;
  /** `bold-kinetic` and `cinema-serif`: larger words with a heavy dark outline, for bright scenes. The value is the active word colour */
  captionPop?: string;
  /** `bold-kinetic`: long words grow less when spoken, so they never touch their neighbours. Off by default */
  captionSteadyPop?: boolean;
  /** v4 visual identity for HUD chrome & scene typography (default 'minimal-cinema') */
  hudStyle?: HudStyle;
  /** Pacing preset: 'shorts' (zero dead air, 50-75s high-retention), 'cinematic' or 'documentary' (16:9 long-form) */
  pacing?: PacingMode;
  /** Disable end fade-out so last frame & narration loop seamlessly back to frame 0 */
  seamlessLoop?: boolean;
  /** Auto-attach hook impact at 0.05s and subtle transition whooshes on scene cuts */
  autoSfx?: boolean;
  /** Enable punchy 0s hook zoom-in and subtle 2.5s visual rhythm micro-pulses */
  viralMotion?: boolean;
  /** Optional bold first-2-second pattern-interrupt hook banner at top of frame */
  hookBanner?: string;
  accentColor?: string;
  totalDurationSec?: number;
  words?: WordTimestamp[];
  /** Speech activity intervals [startSec, endSec] used for smooth music auto-ducking */
  speechIntervals?: [number, number][];
  scenes: EpisodeScene[];
}
