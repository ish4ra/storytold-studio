import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { getSafeLayout, useStoryTheme } from '../theme';
import { EpisodeScene, HudStyle } from '../types/episode';

interface CinematicOverlayProps {
  channelName: string;
  badge?: string;
  hudStyle?: HudStyle;
  scenes?: EpisodeScene[];
}

/**
 * 'netflix-doc' HUD: a single clean documentary lower-third (location / depth) that wipes in
 * shortly after each scene cut. No top pills, no highlighter bars, no progress track.
 */
const NetflixDocLowerThird: React.FC<{ scenes: EpisodeScene[] }> = ({ scenes }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();
  const t = frame / fps;

  const scene = scenes.find(
    (s) => t >= (s.startSec ?? 0) && t < (s.endSec ?? Number.MAX_SAFE_INTEGER)
  );
  if (!scene?.locationTag) return null;

  const start = (scene.startSec ?? 0) + 0.35;
  const end = scene.endSec ?? start + 4;
  const local = t - start;
  const reveal = interpolate(local, [0, 0.55], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const exit = interpolate(t, [end - 0.45, end - 0.1], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const eased = 1 - Math.pow(1 - reveal, 3);
  const opacity = Math.min(eased, exit);
  if (opacity <= 0.001) return null;

  const accent = theme.accentPrimary;
  return (
    <div
      style={{
        position: 'absolute',
        left: layout.padX,
        bottom: layout.isVertical ? 440 : 150,
        maxWidth: layout.isVertical ? width * 0.7 : width * 0.5,
        opacity,
        transform: `translateX(${(1 - eased) * -18}px)`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'stretch', gap: 16 }}>
        <div
          style={{
            width: 3,
            borderRadius: 2,
            background: accent,
            boxShadow: `0 0 14px ${accent}AA`,
            transform: `scaleY(${eased})`,
            transformOrigin: 'bottom',
          }}
        />
        <div
          style={{
            fontFamily: '"Inter Display", "Inter", system-ui, sans-serif',
            fontSize: layout.isVertical ? 27 : 24,
            fontWeight: 600,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color: 'rgba(240, 253, 250, 0.94)',
            textShadow: '0 2px 12px rgba(0,0,0,0.85)',
            lineHeight: 1.25,
            padding: '4px 0',
            clipPath: `inset(0 ${(1 - eased) * 100}% 0 0)`,
            whiteSpace: 'nowrap',
          }}
        >
          {scene.locationTag}
        </div>
      </div>
    </div>
  );
};

export const CinematicOverlay: React.FC<CinematicOverlayProps> = ({
  channelName,
  badge,
  hudStyle = 'classic',
  scenes = [],
}) => {
  const frame = useCurrentFrame();
  const { width, height, durationInFrames } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();
  const accentHex = theme.accentPrimary;

  const progress = interpolate(frame, [0, Math.max(durationInFrames - 1, 1)], [0, 100], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const grainOffsetX = ((frame * 37) % 120) - 60;
  const grainOffsetY = ((frame * 53) % 120) - 60;
  const isVintage = theme.overlayStyle === 'vintage-film';

  if (hudStyle === 'netflix-doc') {
    return (
      <AbsoluteFill style={{ pointerEvents: 'none' }}>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: `radial-gradient(ellipse at center, rgba(0,0,0,0) 50%, ${theme.vignetteTint} 100%)`,
          }}
        />
        <NetflixDocLowerThird scenes={scenes} />
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {/* Theme-matched atmospheric vignette */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: `radial-gradient(ellipse at center, rgba(0,0,0,0) 44%, ${theme.vignetteTint} 100%)`,
        }}
      />

      {/* Warm subtle vintage film border frame for archival/memorial themes */}
      {isVintage ? (
        <div
          style={{
            position: 'absolute',
            inset: layout.isVertical ? 24 : 20,
            border: `1px solid ${theme.borderSubtle}`,
            borderRadius: 6,
            opacity: 0.45,
          }}
        />
      ) : null}

      {/* Animated grain / scanline texture */}
      <div
        style={{
          position: 'absolute',
          inset: -80,
          opacity: isVintage ? 0.075 : 0.045,
          transform: `translate(${grainOffsetX}px, ${grainOffsetY}px)`,
          backgroundImage: isVintage
            ? 'radial-gradient(rgba(250,240,220,0.45) 1px, transparent 1px), repeating-linear-gradient(90deg, rgba(217,164,65,0.18) 0px, transparent 2px, transparent 19px)'
            : 'repeating-linear-gradient(0deg, rgba(255,255,255,0.4) 0px, transparent 1px, transparent 3px), repeating-linear-gradient(90deg, rgba(255,255,255,0.25) 0px, transparent 1px, transparent 4px)',
          backgroundSize: isVintage ? '18px 18px, 24px 24px' : undefined,
        }}
      />

      {/* Top HUD Bar */}
      <div
        style={{
          position: 'absolute',
          top: layout.isVertical ? 64 : 38,
          left: layout.padX,
          right: layout.padX,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '8px 16px',
            borderRadius: isVintage ? 6 : 999,
            background: theme.bgCard,
            border: `1px solid ${theme.borderSubtle}`,
            backdropFilter: 'blur(8px)',
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: isVintage ? 2 : '50%',
              background: accentHex,
              boxShadow: `0 0 10px ${accentHex}`,
            }}
          />
          <span
            style={{
              fontFamily: theme.fontDisplay,
              fontSize: layout.badgeSize,
              fontWeight: 700,
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
              color: theme.textPrimary,
            }}
          >
            {channelName}
          </span>
        </div>

        {badge ? (
          <div
            style={{
              padding: '8px 16px',
              borderRadius: isVintage ? 4 : 8,
              background: theme.bgCard,
              border: `1px solid ${theme.borderSubtle}`,
              fontFamily: theme.fontMono,
              fontSize: layout.badgeSize - 2,
              fontWeight: 600,
              letterSpacing: '0.08em',
              color: theme.textSecondary,
              textTransform: 'uppercase',
            }}
          >
            {badge}
          </div>
        ) : null}
      </div>

      {/* Bottom slim documentary progress track */}
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: 5,
          background: 'rgba(255,255,255,0.08)',
        }}
      >
        <div
          style={{
            width: `${progress}%`,
            height: '100%',
            background: `linear-gradient(90deg, ${accentHex}, ${theme.textPrimary})`,
            boxShadow: `0 0 14px ${accentHex}`,
          }}
        />
      </div>
    </AbsoluteFill>
  );
};
