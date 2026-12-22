import React, { createContext, useContext } from 'react';
import { ArchivalFitMode, CaptionStyle, EpisodeConfig, EpisodeScene, HudStyle } from './types/episode';

/**
 * StoryTold v4.0 HUD System — one source of truth for every episode-level visual identity.
 * Scenes & global chrome read the active profile via `useHud()` instead of hard-coding pills.
 */
export interface HudProfile {
  id: HudStyle;
  label: string;
  /** Persistent top chrome: nothing, or at most ONE tag (legacy tactical) */
  topChrome: 'none' | 'single-tag';
  /** How scene-level kicker/title/subtitle/highlight/source text is rendered */
  sceneHeader: 'none' | 'lower-third' | 'editorial-card' | 'noir-title' | 'tactical';
  /** Archival/omni focus ring treatment */
  focusRing: 'none' | 'subtle' | 'tactical';
  /** Archival framing used when a scene omits `fitMode` ('legacy' = v3 dossier logic) */
  archivalDefaultFit: ArchivalFitMode | 'legacy';
  /** 0..1 film grain strength applied globally (0 = off) */
  grain: number;
  /** Radial vignette darkness 0..1 */
  vignette: number;
  letterbox: boolean;
  watermark: boolean;
  progressBar: boolean;
  /** Treatment for episode.hookBanner */
  hookStyle: 'none' | 'top-tag' | 'cold-open' | 'serif-card' | 'noir-caps';
  /** Paired caption style used when the episode omits `captionStyle` (null = theme default) */
  pairedCaption: CaptionStyle | null;
  /** Optional CSS filter applied to the whole scene layer */
  sceneFilter?: string;
  /** Warm paper-tone overlay (editorial) */
  paperTone: boolean;
}

export const HUD_PROFILES: Record<HudStyle, HudProfile> = {
  'minimal-cinema': {
    id: 'minimal-cinema',
    label: 'Minimal Cinema (clean full-bleed, watermark only)',
    topChrome: 'none',
    sceneHeader: 'none',
    focusRing: 'none',
    archivalDefaultFit: 'full-bleed-kenburns',
    grain: 0.35,
    vignette: 0.55,
    letterbox: false,
    watermark: true,
    progressBar: false,
    hookStyle: 'none',
    pairedCaption: 'netflix-clean',
    paperTone: false,
  },
  'netflix-doc': {
    id: 'netflix-doc',
    label: 'Netflix / HBO Documentary (lower-thirds)',
    topChrome: 'none',
    sceneHeader: 'lower-third',
    focusRing: 'none',
    archivalDefaultFit: 'full-bleed-kenburns',
    grain: 0.25,
    vignette: 0.45,
    letterbox: false,
    watermark: true,
    progressBar: false,
    hookStyle: 'cold-open',
    pairedCaption: 'netflix-clean',
    paperTone: false,
  },
  'editorial-vox': {
    id: 'editorial-vox',
    label: 'Editorial Vox (serif cards, warm grain, framed plates)',
    topChrome: 'none',
    sceneHeader: 'editorial-card',
    focusRing: 'subtle',
    archivalDefaultFit: 'parallax-float',
    grain: 0.7,
    vignette: 0.4,
    letterbox: false,
    watermark: true,
    progressBar: false,
    hookStyle: 'serif-card',
    pairedCaption: 'cinema-serif',
    paperTone: true,
  },
  'noir-cinema': {
    id: 'noir-cinema',
    label: 'Noir Cinema (letterbox, high contrast, key-beat flash)',
    topChrome: 'none',
    sceneHeader: 'noir-title',
    focusRing: 'subtle',
    archivalDefaultFit: 'full-bleed-kenburns',
    grain: 0.55,
    vignette: 0.85,
    letterbox: true,
    watermark: true,
    progressBar: false,
    hookStyle: 'noir-caps',
    pairedCaption: 'noir-minimal',
    sceneFilter: 'contrast(1.14) saturate(0.62) brightness(0.96)',
    paperTone: false,
  },
  'tactical-hud': {
    id: 'tactical-hud',
    label: 'Tactical HUD (legacy badges, max ONE top tag)',
    topChrome: 'single-tag',
    sceneHeader: 'tactical',
    focusRing: 'tactical',
    archivalDefaultFit: 'legacy',
    grain: 0,
    vignette: 0.6,
    letterbox: false,
    watermark: false,
    progressBar: true,
    hookStyle: 'top-tag',
    pairedCaption: null,
    paperTone: false,
  },
};

export const DEFAULT_HUD_STYLE: HudStyle = 'minimal-cinema';

export function resolveHudStyle(episode: Pick<EpisodeConfig, 'hudStyle'>): HudStyle {
  const style = episode.hudStyle;
  return style && style in HUD_PROFILES ? style : DEFAULT_HUD_STYLE;
}

export function getHudProfile(style?: HudStyle): HudProfile {
  return HUD_PROFILES[style ?? DEFAULT_HUD_STYLE] ?? HUD_PROFILES[DEFAULT_HUD_STYLE];
}

/** A key beat triggers the noir-cinema accent flash */
export function isKeyBeat(scene: EpisodeScene | undefined): boolean {
  if (!scene) return false;
  if (scene.keyBeat) return true;
  return 'callout' in scene && Boolean(scene.callout?.highlightHeadline);
}

/** Clean stage-label scenes (3D cutaways) skip the editorial paper card, paper tone and film grain */
export function getStageLabel(scene: EpisodeScene | undefined): string | undefined {
  return scene?.type === 'animated-scene' ? scene.locationTag : undefined;
}

/** Scene-level kicker text (era stamp, location tag or eyebrow) for the single top tag / headers */
export function getSceneKicker(scene: EpisodeScene | undefined): string | undefined {
  if (!scene) return undefined;
  switch (scene.type) {
    case 'archival-clip':
      return scene.eraLabel;
    case 'omni-clip':
      return scene.locationTag;
    case 'animated-scene':
      return scene.locationTag ?? scene.eyebrow;
    case 'illustrated-scene':
      return scene.sublabel;
    default:
      return undefined;
  }
}

const HudContext = createContext<HudProfile>(HUD_PROFILES[DEFAULT_HUD_STYLE]);

export const HudProvider: React.FC<{ hudStyle?: HudStyle; children: React.ReactNode }> = ({
  hudStyle,
  children,
}) => <HudContext.Provider value={getHudProfile(hudStyle)}>{children}</HudContext.Provider>;

export function useHud(): HudProfile {
  return useContext(HudContext);
}
