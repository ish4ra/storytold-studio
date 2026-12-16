import React from 'react';
import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion';

/**
 * Breathing cinema letterbox. Landscape crops to ~2.35:1; vertical uses slim top/bottom bars
 * that ease in on each scene entry (`sceneFrame` = frames since the active scene started).
 */
export const Letterbox: React.FC<{ sceneFrame: number }> = ({ sceneFrame }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const isVertical = height > width;

  const target = isVertical ? height * 0.07 : Math.max(0, (height - width / 2.35) / 2);
  const ease = interpolate(sceneFrame, [0, 18], [0.55, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const breathe = 1 + 0.04 * Math.sin(frame / 45);
  const bar = target * ease * breathe;

  const barStyle: React.CSSProperties = {
    position: 'absolute',
    left: 0,
    right: 0,
    height: bar,
    background: '#000',
    pointerEvents: 'none',
  };
  return (
    <>
      <div style={{ ...barStyle, top: 0 }} />
      <div style={{ ...barStyle, bottom: 0 }} />
    </>
  );
};
