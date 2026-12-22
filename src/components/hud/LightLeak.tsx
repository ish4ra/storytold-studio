import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';

/** Slow drifting warm analog light leak (screen-blended), for editorial / parallax plates. */
export const LightLeak: React.FC<{ intensity?: number; seed?: number }> = ({ intensity = 0.22, seed = 0 }) => {
  const frame = useCurrentFrame();
  const t = (frame + seed * 41) / 30;
  const x = 18 + 64 * (0.5 + 0.5 * Math.sin(t * 0.21));
  const y = 12 + 40 * (0.5 + 0.5 * Math.sin(t * 0.13 + 1.2));
  const breathe = 0.7 + 0.3 * Math.sin(t * 0.37 + seed);

  return (
    <AbsoluteFill
      style={{
        pointerEvents: 'none',
        mixBlendMode: 'screen',
        opacity: intensity * breathe,
        background: `radial-gradient(ellipse 55% 38% at ${x.toFixed(1)}% ${y.toFixed(1)}%, rgba(255,170,90,0.85) 0%, rgba(255,110,60,0.35) 38%, rgba(0,0,0,0) 72%)`,
      }}
    />
  );
};
