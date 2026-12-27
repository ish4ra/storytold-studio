import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { TimelineStatScene as TimelineStatSceneData } from '../../types/episode';
import { getAccentHex, getSafeLayout, useStoryTheme } from '../../theme';
import { useDocumentary } from '../../documentary';
import { DocStats } from './DocPlates';

export const TimelineStatScene: React.FC<{ scene: TimelineStatSceneData }> = ({ scene }) =>
  useDocumentary() ? <DocStats scene={scene} /> : <StatPlate scene={scene} />;

const StatPlate: React.FC<{ scene: TimelineStatSceneData }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();
  const isVintage = theme.overlayStyle === 'vintage-film';

  const countProgress = interpolate(frame, [8, Math.min(durationInFrames - 20, 70)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 50% 35%, ${theme.bgRadial} 0%, ${theme.bg} 74%)`,
        paddingLeft: layout.padX,
        paddingRight: layout.padX,
        paddingTop: layout.isVertical ? 170 : 112,
        paddingBottom: layout.isVertical ? 360 : 140,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        gap: 32,
      }}
    >
      <div>
        <div
          style={{
            fontFamily: theme.fontDisplay,
            fontSize: layout.isVertical ? 54 : 52,
            fontWeight: 800,
            color: theme.textPrimary,
            lineHeight: 1.08,
          }}
        >
          {scene.headline}
        </div>
        {scene.subtitle ? (
          <div
            style={{
              fontFamily: theme.fontBody,
              fontSize: 25,
              color: theme.textMuted,
              marginTop: 10,
            }}
          >
            {scene.subtitle}
          </div>
        ) : null}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: layout.isVertical ? '1fr' : `repeat(${scene.metrics.length}, 1fr)`,
          gap: 18,
        }}
      >
        {scene.metrics.map((metric, idx) => {
          const hex = getAccentHex(metric.accent, theme);
          const val = Math.round(metric.value * countProgress);
          return (
            <div
              key={idx}
              style={{
                padding: '24px 28px',
                borderRadius: isVintage ? 8 : 18,
                background: theme.bgCard,
                border: `1px solid ${hex}44`,
                borderTop: `4px solid ${hex}`,
              }}
            >
              <div
                style={{
                  fontFamily: theme.fontMono,
                  fontSize: layout.isVertical ? 58 : 52,
                  fontWeight: 800,
                  color: theme.textPrimary,
                }}
              >
                {metric.prefix || ''}
                {val.toLocaleString('en-US')}
                {metric.suffix || ''}
              </div>
              <div
                style={{
                  fontFamily: theme.fontBody,
                  fontSize: 22,
                  fontWeight: 600,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  color: theme.textMuted,
                  marginTop: 8,
                }}
              >
                {metric.label}
              </div>
            </div>
          );
        })}
      </div>

      {scene.milestones && scene.milestones.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {scene.milestones.map((m, idx) => {
            const enter = spring({
              frame: Math.max(0, frame - 12 - idx * 8),
              fps,
              config: { damping: 18, stiffness: 140 },
            });
            return (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 18,
                  padding: '16px 22px',
                  borderRadius: isVintage ? 6 : 14,
                  background: m.highlight ? `${theme.accentAlert}28` : theme.bgCard,
                  border: `1px solid ${m.highlight ? `${theme.accentAlert}88` : theme.borderSubtle}`,
                  opacity: enter,
                  transform: `translateX(${interpolate(enter, [0, 1], [-24, 0])}px)`,
                }}
              >
                <span
                  style={{
                    fontFamily: theme.fontMono,
                    fontSize: 21,
                    fontWeight: 700,
                    color: m.highlight ? '#FCA5A5' : theme.accentPrimary,
                    minWidth: 140,
                  }}
                >
                  {m.time}
                </span>
                <span
                  style={{
                    fontFamily: theme.fontBody,
                    fontSize: 25,
                    fontWeight: 600,
                    color: theme.textPrimary,
                  }}
                >
                  {m.label}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
