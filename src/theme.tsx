import React, { createContext, useContext } from 'react';
import { AspectMode, CaptionStyle, HudStyle, ThemePresetId } from './types/episode';
import { getHudProfile, HudProvider } from './hud';

export interface StoryTheme {
  /** True when the episode supplied its own accentColor (v4 captions prefer it for keywords) */
  accentOverridden?: boolean;
  /** editorial-highlight: tint the active word pill with the accent colour */
  captionPillAccent?: boolean;
  captionPop?: string;
  captionSteadyPop?: boolean;
  id: ThemePresetId;
  name: string;
  bg: string;
  bgRadial: string;
  bgSurface: string;
  bgCard: string;
  borderSubtle: string;
  borderGlow: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accentPrimary: string;
  accentSecondary: string;
  accentAlert: string;
  fontDisplay: string;
  fontBody: string;
  fontMono: string;
  overlayStyle: 'digital-scanline' | 'vintage-film' | 'underwater-haze' | 'mist-fog' | 'noir-grain';
  vignetteTint: string;
  imageFilter: string;
  captionStyle: CaptionStyle;
}

export const THEME_PRESETS: Record<ThemePresetId, StoryTheme> = {
  'modern-radar': {
    id: 'modern-radar',
    name: 'Modern Radar (MH370 / Aviation / Tech)',
    bg: '#060A12',
    bgRadial: '#101B33',
    bgSurface: '#0D1424',
    bgCard: 'rgba(13, 20, 36, 0.80)',
    borderSubtle: 'rgba(148, 163, 184, 0.20)',
    borderGlow: 'rgba(56, 189, 248, 0.45)',
    textPrimary: '#F8FAFC',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    accentPrimary: '#38BDF8',
    accentSecondary: '#F59E0B',
    accentAlert: '#EF4444',
    fontDisplay: '"SF Pro Display", "Inter", "Helvetica Neue", system-ui, sans-serif',
    fontBody: '"SF Pro Text", "Inter", system-ui, sans-serif',
    fontMono: '"SF Mono", "JetBrains Mono", "Menlo", monospace',
    overlayStyle: 'digital-scanline',
    vignetteTint: 'rgba(3, 6, 12, 0.74)',
    imageFilter: 'contrast(1.06) saturate(0.92)',
    captionStyle: 'glass-pill',
  },
  'vintage-archive': {
    id: 'vintage-archive',
    name: 'Vintage Archive (1945 / Historical / Naval)',
    bg: '#0D0A07',
    bgRadial: '#211810',
    bgSurface: '#18120C',
    bgCard: 'rgba(26, 20, 14, 0.84)',
    borderSubtle: 'rgba(217, 164, 65, 0.24)',
    borderGlow: 'rgba(217, 164, 65, 0.55)',
    textPrimary: '#FAF3E6',
    textSecondary: '#DFD0B8',
    textMuted: '#A8957A',
    accentPrimary: '#D9A441',
    accentSecondary: '#E07A3B',
    accentAlert: '#C53030',
    fontDisplay: '"Georgia", "Iowan Old Style", "Palatino", "Times New Roman", serif',
    fontBody: '"SF Pro Text", "Helvetica Neue", system-ui, sans-serif',
    fontMono: '"Courier New", "SF Mono", "Menlo", monospace',
    overlayStyle: 'vintage-film',
    vignetteTint: 'rgba(12, 8, 4, 0.80)',
    imageFilter: 'contrast(1.08) sepia(0.22) saturate(0.86)',
    captionStyle: 'cinema-subtitle',
  },
  'abyssal-ocean': {
    id: 'abyssal-ocean',
    name: 'Abyssal Ocean (Deep Sea / Harrison Okene / Cave)',
    bg: '#030B0F',
    bgRadial: '#08222C',
    bgSurface: '#071820',
    bgCard: 'rgba(7, 24, 32, 0.82)',
    borderSubtle: 'rgba(45, 212, 191, 0.22)',
    borderGlow: 'rgba(20, 184, 166, 0.52)',
    textPrimary: '#F0FDFA',
    textSecondary: '#CCFBF1',
    textMuted: '#7EA8B3',
    accentPrimary: '#14B8A6',
    accentSecondary: '#38BDF8',
    accentAlert: '#F97316',
    fontDisplay: '"SF Pro Display", "Inter", system-ui, sans-serif',
    fontBody: '"SF Pro Text", "Inter", system-ui, sans-serif',
    fontMono: '"SF Mono", "Menlo", monospace',
    overlayStyle: 'underwater-haze',
    vignetteTint: 'rgba(2, 9, 13, 0.82)',
    imageFilter: 'contrast(1.08) saturate(0.90) hue-rotate(-6deg)',
    captionStyle: 'cinema-subtitle',
  },
  'misty-mountain': {
    id: 'misty-mountain',
    name: 'Misty Mountain (Saptha Kanya / Forest / Crash)',
    bg: '#080D0B',
    bgRadial: '#15241E',
    bgSurface: '#101A16',
    bgCard: 'rgba(16, 26, 22, 0.82)',
    borderSubtle: 'rgba(110, 231, 183, 0.20)',
    borderGlow: 'rgba(249, 115, 22, 0.48)',
    textPrimary: '#F3FAF7',
    textSecondary: '#C8DCD3',
    textMuted: '#89A398',
    accentPrimary: '#34D399',
    accentSecondary: '#F97316',
    accentAlert: '#EA580C',
    fontDisplay: '"SF Pro Display", "Helvetica Neue", system-ui, sans-serif',
    fontBody: '"SF Pro Text", system-ui, sans-serif',
    fontMono: '"SF Mono", "Menlo", monospace',
    overlayStyle: 'mist-fog',
    vignetteTint: 'rgba(6, 11, 9, 0.78)',
    imageFilter: 'contrast(1.05) saturate(0.84)',
    captionStyle: 'cinema-subtitle',
  },
  'valor-memorial': {
    id: 'valor-memorial',
    name: 'Valor Memorial (Hasalaka Gamini / Heroes / History)',
    bg: '#0B0809',
    bgRadial: '#241416',
    bgSurface: '#171012',
    bgCard: 'rgba(23, 16, 18, 0.84)',
    borderSubtle: 'rgba(234, 179, 8, 0.24)',
    borderGlow: 'rgba(234, 179, 8, 0.55)',
    textPrimary: '#FEFCE8',
    textSecondary: '#E7DDD0',
    textMuted: '#A8978E',
    accentPrimary: '#EAB308',
    accentSecondary: '#F97316',
    accentAlert: '#DC2626',
    fontDisplay: '"Georgia", "Palatino", "Times New Roman", serif',
    fontBody: '"SF Pro Text", system-ui, sans-serif',
    fontMono: '"SF Mono", "Menlo", monospace',
    overlayStyle: 'vintage-film',
    vignetteTint: 'rgba(12, 6, 7, 0.80)',
    imageFilter: 'contrast(1.10) saturate(0.88)',
    captionStyle: 'cinema-subtitle',
  },
  'noir-coldcase': {
    id: 'noir-coldcase',
    name: 'Noir Cold Case (True Crime / Unsolved)',
    bg: '#08080A',
    bgRadial: '#191920',
    bgSurface: '#121216',
    bgCard: 'rgba(18, 18, 22, 0.85)',
    borderSubtle: 'rgba(226, 232, 240, 0.18)',
    borderGlow: 'rgba(239, 68, 68, 0.52)',
    textPrimary: '#F8FAFC',
    textSecondary: '#CBD5E1',
    textMuted: '#8B93A1',
    accentPrimary: '#E2E8F0',
    accentSecondary: '#FACC15',
    accentAlert: '#EF4444',
    fontDisplay: '"SF Pro Display", "Helvetica Neue", system-ui, sans-serif',
    fontBody: '"SF Pro Text", system-ui, sans-serif',
    fontMono: '"SF Mono", "Menlo", monospace',
    overlayStyle: 'noir-grain',
    vignetteTint: 'rgba(4, 4, 6, 0.84)',
    imageFilter: 'contrast(1.14) saturate(0.55)',
    captionStyle: 'bold-impact',
  },
  'apollo-space': {
    id: 'apollo-space',
    name: 'Apollo Space (1970 NASA Mission / Orbital)',
    bg: '#040710',
    bgRadial: '#0E1933',
    bgSurface: '#091122',
    bgCard: 'rgba(9, 17, 34, 0.82)',
    borderSubtle: 'rgba(148, 163, 184, 0.22)',
    borderGlow: 'rgba(249, 115, 22, 0.52)',
    textPrimary: '#F8FAFC',
    textSecondary: '#CBD5E1',
    textMuted: '#8CA0BA',
    accentPrimary: '#F97316',
    accentSecondary: '#38BDF8',
    accentAlert: '#EF4444',
    fontDisplay: '"SF Pro Display", "Helvetica Neue", system-ui, sans-serif',
    fontBody: '"SF Pro Text", system-ui, sans-serif',
    fontMono: '"SF Mono", "Menlo", monospace',
    overlayStyle: 'digital-scanline',
    vignetteTint: 'rgba(2, 4, 10, 0.72)',
    imageFilter: 'contrast(1.06)',
    captionStyle: 'cinema-subtitle',
  },
};

export const STORYTOLD_THEME = THEME_PRESETS['modern-radar'];

const ThemeContext = createContext<StoryTheme>(STORYTOLD_THEME);

export const StoryThemeProvider: React.FC<{
  preset?: ThemePresetId;
  accentOverride?: string;
  captionStyleOverride?: CaptionStyle;
  captionPillAccent?: boolean;
  captionPop?: string;
  captionSteadyPop?: boolean;
  /** v4 visual identity; omitted captionStyle falls back to the HUD's paired caption */
  hudStyle?: HudStyle;
  children: React.ReactNode;
}> = ({ preset = 'modern-radar', accentOverride, captionStyleOverride, captionPillAccent, captionPop, captionSteadyPop, hudStyle, children }) => {
  const base = THEME_PRESETS[preset] || THEME_PRESETS['modern-radar'];
  const hud = getHudProfile(hudStyle);
  const merged: StoryTheme = {
    ...base,
    accentPrimary: accentOverride || base.accentPrimary,
    accentOverridden: Boolean(accentOverride),
    captionPillAccent: Boolean(captionPillAccent),
    captionPop,
    captionSteadyPop,
    captionStyle: captionStyleOverride || hud.pairedCaption || base.captionStyle,
  };
  return (
    <ThemeContext.Provider value={merged}>
      <HudProvider hudStyle={hud.id}>{children}</HudProvider>
    </ThemeContext.Provider>
  );
};

export function useStoryTheme(): StoryTheme {
  return useContext(ThemeContext);
}

export function getAccentHex(
  accent?: 'cyan' | 'amber' | 'crimson' | 'primary' | 'secondary' | 'alert',
  theme: StoryTheme = STORYTOLD_THEME
): string {
  switch (accent) {
    case 'amber':
    case 'secondary':
      return theme.accentSecondary;
    case 'crimson':
    case 'alert':
      return theme.accentAlert;
    case 'cyan':
    case 'primary':
    default:
      return theme.accentPrimary;
  }
}

export function getAspectMode(width: number, height: number): AspectMode {
  return height > width ? 'vertical' : 'landscape';
}

export function getSafeLayout(width: number, height: number) {
  const mode = getAspectMode(width, height);
  const isVertical = mode === 'vertical';
  return {
    mode,
    isVertical,
    padX: isVertical ? 64 : 110,
    padTop: isVertical ? 140 : 68,
    padBottom: isVertical ? 260 : 120,
    captionBottom: isVertical ? 245 : 64,
    titleSize: isVertical ? 88 : 96,
    subtitleSize: isVertical ? 32 : 34,
    bodySize: isVertical ? 30 : 28,
    captionSize: isVertical ? 52 : 44,
    badgeSize: isVertical ? 22 : 20,
  };
}
