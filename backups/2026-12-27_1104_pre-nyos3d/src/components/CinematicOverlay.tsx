import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { getSafeLayout, useStoryTheme } from '../theme';

interface CinematicOverlayProps {
  channelName: string;
  badge?: string;
  /**
   * v4 tactical-hud: when set, render exactly ONE top tag (this text) instead of the
   * channel pill + badge pair, so tags never stack.
   */
  singleTag?: string;
}

export const CinematicOverlay: React.FC<CinematicOverlayProps> = ({ channelName, badge, singleTag }) => {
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
            {singleTag ?? channelName}
          </span>
        </div>

        {badge && singleTag === undefined ? (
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
