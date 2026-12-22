import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';

/**
 * Deterministic 16mm-style film grain. Rendered at half resolution via SVG feTurbulence and
 * scaled up 2x (cheap + organic clumping). Seed steps every 2 frames like real film stock.
 */
export const FilmGrain: React.FC<{ strength?: number; warm?: boolean; scratches?: boolean }> = ({
  strength = 0.4,
  warm = false,
  scratches = true,
}) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  if (strength <= 0) return null;

  const seed = Math.floor(frame / 2) % 997;
  const w = Math.ceil(width / 2);
  const h = Math.ceil(height / 2);
  const filterId = `st-grain-${seed}`;

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden' }}>
      <svg
        width={w}
        height={h}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          transform: 'scale(2)',
          transformOrigin: '0 0',
          opacity: Math.min(1, strength) * 0.32,
          mixBlendMode: 'overlay',
        }}
      >
        <filter id={filterId} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={seed} stitchTiles="stitch" />
          <feColorMatrix
            type="matrix"
            values={
              warm
                ? '0 0 0 0 0.62  0 0 0 0 0.52  0 0 0 0 0.40  0 0 0 1.4 -0.2'
                : '0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 1.4 -0.2'
            }
          />
        </filter>
        <rect width="100%" height="100%" filter={`url(#${filterId})`} />
      </svg>
      {/* Occasional faint vertical film scratch */}
      {scratches && seed % 23 === 0 ? (
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: `${(seed * 37) % 100}%`,
            width: 1,
            background: 'rgba(255,255,255,0.18)',
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};
