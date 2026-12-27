import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { SplitRevealScene as SplitRevealSceneData } from '../../types/episode';
import { getAccentHex, getSafeLayout, useStoryTheme } from '../../theme';
import { useDocumentary } from '../../documentary';
import { DocSplit } from './DocPlates';

export const SplitRevealScene: React.FC<{ scene: SplitRevealSceneData }> = ({ scene }) =>
  useDocumentary() ? <DocSplit scene={scene} /> : <SplitPlate scene={scene} />;

const SplitPlate: React.FC<{ scene: SplitRevealSceneData }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();
  const isVintage = theme.overlayStyle === 'vintage-film';

  const leftHex = getAccentHex(scene.leftAccent || 'primary', theme);
  const rightHex = getAccentHex(scene.rightAccent || 'alert', theme);

  const leftEnter = spring({
    frame: Math.max(0, frame - 4),
    fps,
    config: { damping: 18, stiffness: 130 },
  });

  const rightEnter = spring({
    frame: Math.max(0, frame - 18),
    fps,
    config: { damping: 18, stiffness: 130 },
  });

  const renderPanel = (
    tag: string,
    title: string,
    points: string[],
    hex: string,
    enter: number
  ) => (
    <div
      style={{
        flex: 1,
        padding: layout.isVertical ? '28px 28px' : '32px 32px',
        borderRadius: isVintage ? 10 : 20,
        background: theme.bgCard,
        border: `1px solid ${hex}4D`,
        borderTop: `4px solid ${hex}`,
        boxShadow: `0 18px 46px rgba(0,0,0,0.5), inset 0 0 28px ${hex}12`,
        opacity: enter,
        transform: `translateY(${interpolate(enter, [0, 1], [24, 0])}px)`,
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
      }}
    >
      <div
        style={{
          fontFamily: theme.fontMono,
          fontSize: 18,
          fontWeight: 700,
          letterSpacing: '0.16em',
          color: hex,
          textTransform: 'uppercase',
        }}
      >
        {tag}
      </div>
      <div
        style={{
          fontFamily: theme.fontDisplay,
          fontSize: layout.isVertical ? 36 : 34,
          fontWeight: 800,
          color: theme.textPrimary,
          lineHeight: 1.12,
        }}
      >
        {title}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 4 }}>
        {points.map((pt, idx) => (
          <div
            key={idx}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 12,
              fontFamily: theme.fontBody,
              fontSize: layout.isVertical ? 25 : 23,
              fontWeight: 500,
              lineHeight: 1.35,
              color: theme.textSecondary,
            }}
          >
            <span style={{ color: hex, fontWeight: 900, lineHeight: 1.3 }}>▸</span>
            <span>{pt}</span>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 50% 45%, ${theme.bgRadial} 0%, ${theme.bg} 78%)`,
        paddingLeft: layout.padX,
        paddingRight: layout.padX,
        paddingTop: layout.isVertical ? 160 : 108,
        paddingBottom: layout.isVertical ? 365 : 155,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        gap: 26,
      }}
    >
      <div
        style={{
          fontFamily: theme.fontDisplay,
          fontSize: layout.isVertical ? 50 : 48,
          fontWeight: 900,
          textAlign: 'center',
          color: theme.textPrimary,
          lineHeight: 1.08,
        }}
      >
        {scene.headline}
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: layout.isVertical ? 'column' : 'row',
          gap: 22,
        }}
      >
        {renderPanel(scene.leftTag, scene.leftTitle, scene.leftPoints, leftHex, leftEnter)}
        {renderPanel(scene.rightTag, scene.rightTitle, scene.rightPoints, rightHex, rightEnter)}
      </div>
    </AbsoluteFill>
  );
};
