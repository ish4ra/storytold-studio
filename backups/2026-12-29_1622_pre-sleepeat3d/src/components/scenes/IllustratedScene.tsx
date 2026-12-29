import React from 'react';
import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { IllustratedScene as IllustratedSceneData } from '../../types/episode';
import { getAccentHex, getSafeLayout, useStoryTheme } from '../../theme';
import { useHud } from '../../hud';
import { SceneHeadline } from '../hud/SceneHeadline';

const PARTICLES = Array.from({ length: 24 }, (_, idx) => ({
  x: (idx * 43 + 17) % 100,
  y: (idx * 67 + 29) % 100,
  size: 2 + (idx % 4),
  speed: 0.15 + (idx % 5) * 0.08,
  alpha: 0.18 + (idx % 4) * 0.1,
}));

export const IllustratedScene: React.FC<{ scene: IllustratedSceneData }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();
  const hud = useHud();
  const isTactical = hud.id === 'tactical-hud';

  const progress = interpolate(frame, [0, Math.max(durationInFrames, 1)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  let scale = 1.06;
  let tx = 0;
  let ty = 0;
  switch (scene.motion) {
    case 'zoom-out':
      scale = interpolate(progress, [0, 1], [1.18, 1.04]);
      ty = interpolate(progress, [0, 1], [-12, 10]);
      break;
    case 'pan-right':
      scale = 1.15;
      tx = interpolate(progress, [0, 1], [-36, 36]);
      break;
    case 'pan-left':
      scale = 1.15;
      tx = interpolate(progress, [0, 1], [36, -36]);
      break;
    case 'zoom-in':
    default:
      scale = interpolate(progress, [0, 1], [1.04, 1.18]);
      ty = interpolate(progress, [0, 1], [12, -16]);
      break;
  }

  const cardEnter = spring({
    frame: Math.max(0, frame - 10),
    fps,
    config: { damping: 18, stiffness: 120 },
  });

  const statProgress = interpolate(frame, [14, Math.min(durationInFrames - 20, 75)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill style={{ backgroundColor: theme.bg, overflow: 'hidden' }}>
      <AbsoluteFill style={{ transform: `translate(${tx}px, ${ty}px) scale(${scale})` }}>
        <Img
          src={staticFile(scene.imageSrc)}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            filter: theme.imageFilter,
          }}
        />
      </AbsoluteFill>

      <AbsoluteFill
        style={{
          background: `linear-gradient(180deg, ${theme.bg}B0 0%, rgba(0,0,0,0.10) 34%, rgba(0,0,0,0.22) 60%, ${theme.bg}E6 100%)`,
        }}
      />

      <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
        {PARTICLES.map((p, i) => {
          const px = ((p.x + frame * p.speed * 0.14) % 104) - 2;
          const py = ((p.y - frame * p.speed * 0.08 + 100) % 104) - 2;
          return (
            <circle
              key={i}
              cx={(px / 100) * width}
              cy={(py / 100) * height}
              r={p.size}
              fill={theme.textSecondary}
              opacity={p.alpha}
            />
          );
        })}
      </svg>

      {!isTactical ? (
        <SceneHeadline kicker={scene.sublabel ?? scene.badge} title={scene.headline} sourceCredit={scene.citation} />
      ) : null}

      {isTactical && scene.headline ? (
        <div
          style={{
            position: 'absolute',
            top: layout.isVertical ? 170 : 124,
            left: layout.padX,
            right: layout.padX,
            opacity: cardEnter,
            transform: `translateY(${interpolate(cardEnter, [0, 1], [20, 0])}px)`,
          }}
        >
          {scene.sublabel ? (
            <div
              style={{
                fontFamily: theme.fontMono,
                fontSize: layout.isVertical ? 22 : 20,
                fontWeight: 600,
                letterSpacing: '0.18em',
                textTransform: 'uppercase',
                color: theme.accentPrimary,
                marginBottom: 10,
              }}
            >
              {scene.sublabel}
            </div>
          ) : null}
          <div
            style={{
              fontFamily: theme.fontDisplay,
              fontSize: layout.isVertical ? 54 : 52,
              fontWeight: 800,
              lineHeight: 1.08,
              color: theme.textPrimary,
              textShadow: '0 8px 28px rgba(0,0,0,0.85)',
              maxWidth: layout.isVertical ? '100%' : '62%',
            }}
          >
            {scene.headline}
          </div>
        </div>
      ) : null}

      {scene.stats && scene.stats.length > 0 ? (
        <div
          style={{
            position: 'absolute',
            left: layout.padX,
            right: layout.padX,
            bottom: layout.isVertical ? 420 : 190,
            display: 'flex',
            flexDirection: layout.isVertical ? 'column' : 'row',
            gap: 18,
            opacity: cardEnter,
            transform: `translateY(${interpolate(cardEnter, [0, 1], [24, 0])}px)`,
          }}
        >
          {scene.stats.map((st, idx) => {
            const currentVal = Math.round(st.value * statProgress);
            const hex = getAccentHex(st.accent, theme);
            return (
              <div
                key={idx}
                style={{
                  flex: 1,
                  padding: '20px 24px',
                  borderRadius: 14,
                  background: theme.bgCard,
                  border: `1px solid ${hex}44`,
                  borderLeft: `4px solid ${hex}`,
                  backdropFilter: 'blur(10px)',
                }}
              >
                <div
                  style={{
                    fontFamily: theme.fontMono,
                    fontSize: layout.isVertical ? 46 : 42,
                    fontWeight: 800,
                    color: theme.textPrimary,
                    letterSpacing: '-0.02em',
                  }}
                >
                  {st.prefix || ''}
                  {currentVal.toLocaleString('en-US')}
                  {st.suffix || ''}
                </div>
                <div
                  style={{
                    fontFamily: theme.fontBody,
                    fontSize: 20,
                    fontWeight: 600,
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    color: theme.textMuted,
                    marginTop: 4,
                  }}
                >
                  {st.label}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {scene.outroTagline ? (
        <div
          style={{
            position: 'absolute',
            left: layout.padX,
            right: layout.padX,
            bottom: layout.isVertical ? 140 : 148,
            textAlign: 'center',
            opacity: interpolate(
              frame,
              [Math.max(0, durationInFrames - 45), Math.max(1, durationInFrames - 20)],
              [0, 1],
              { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
            ),
          }}
        >
          <span
            style={
              isTactical
                ? {
                    display: 'inline-block',
                    padding: '10px 22px',
                    borderRadius: 999,
                    background: `${theme.accentPrimary}22`,
                    border: `1px solid ${theme.accentPrimary}77`,
                    fontFamily: theme.fontMono,
                    fontSize: 20,
                    fontWeight: 700,
                    letterSpacing: '0.16em',
                    color: theme.accentPrimary,
                    textTransform: 'uppercase',
                  }
                : {
                    display: 'inline-block',
                    fontFamily: '"Inter", "SF Pro Display", "Helvetica Neue", system-ui, sans-serif',
                    fontSize: 20,
                    fontWeight: 500,
                    letterSpacing: '0.3em',
                    color: 'rgba(255,255,255,0.82)',
                    textTransform: 'uppercase',
                    textShadow: '0 2px 12px rgba(0,0,0,0.9)',
                  }
            }
          >
            {scene.outroTagline}
          </span>
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
