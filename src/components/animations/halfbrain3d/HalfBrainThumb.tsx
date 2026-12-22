import React from 'react';
import { AbsoluteFill } from 'remotion';
import { orbit } from '../brain3d/Brain3DStage';
import type { CameraState } from '../brain3d/Brain3DStage';
import type { Vec3 } from './cortex';
import { Bridges, Hemisphere, Motes, Shatter } from './HalfBrainModel';
import { NET_FULL } from './HalfBrainScenes';
import { HalfBrainStage, PLAYFAIR } from './HalfBrainStage';
import { GOLD, IVORY } from './materials';

export type HalfBrainThumbProps = {
  /** 'yt' = centred poster; 'tiktok' = all text left of x 78% and above y 72% */
  variant?: 'yt' | 'tiktok';
};

const Line: React.FC<{ size: number; color: string; glow?: boolean; children: string }> = ({ size, color, glow, children }) => (
  <div
    style={{
      fontFamily: `"${PLAYFAIR}", Georgia, serif`,
      fontWeight: 900,
      fontSize: size,
      lineHeight: 0.98,
      letterSpacing: '-0.018em',
      wordSpacing: '0.06em',
      fontVariantNumeric: 'lining-nums',
      color,
      whiteSpace: 'nowrap',
      textShadow: `${glow ? '0 0 70px rgba(234,179,8,0.42), ' : ''}0 6px 30px rgba(5,3,3,0.9), 0 2px 5px rgba(5,3,3,0.7)`,
    }}
  >
    {children}
  </div>
);

/** One frozen moment: the left hemisphere is poured gold, the right one is an outline of drifting dust */
const ThumbScene: React.FC<HalfBrainThumbProps> = ({ variant = 'yt' }) => {
  const yt = variant === 'yt';
  // Seen from behind and above, so the person's left hemisphere is on the left of the picture
  const target: Vec3 = yt ? [0, 0.23, 0] : [-0.17, 0.225, 0];
  const radius = yt ? 5.5 : 7.15;
  const camera: CameraState = { target, position: orbit(target, radius, Math.PI, yt ? 0.82 : 0.6), fov: 30 };

  return (
    <HalfBrainStage camera={camera} bloom={0.6} exposure={1.25} haze={0.2} hazePos={yt ? [0.42, 0.4] : [0.36, 0.42]} floor={0} vignette={0.45}>
      <Hemisphere side={1} look={{ gilt: 1, inner: 0.8 }} />
      <Bridges spec={NET_FULL} clock={6} gain={0.8} nodeSize={0.03} />
      <Shatter side={-1} age={0} hollow={1} size={yt ? 0.0125 : 0.015} gain={1.3} focus={radius} count={15000} />
      <Motes gain={0.6} focus={radius} />
    </HalfBrainStage>
  );
};

const ThumbText: React.FC<{ yt: boolean }> = ({ yt }) =>
  yt ? (
    <>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 150, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <Line size={186} color={IVORY}>50% GONE.</Line>
        <Line size={168} color={GOLD} glow>100% ALIVE.</Line>
      </div>
      <div
        style={{
          position: 'absolute', left: 0, right: 0, top: 1652, textAlign: 'center',
          fontFamily: `"${PLAYFAIR}", Georgia, serif`, fontWeight: 600, fontSize: 32, letterSpacing: '0.3em', textIndent: '0.3em',
          fontVariantNumeric: 'lining-nums', color: IVORY, opacity: 0.62,
        }}
      >
        CALTECH • 2019
      </div>
    </>
  ) : (
    <div style={{ position: 'absolute', left: 64, top: 140 }}>
      <Line size={138} color={IVORY}>HALF A</Line>
      <Line size={138} color={IVORY}>BRAIN.</Line>
      <Line size={138} color={GOLD} glow>STILL</Line>
      <Line size={138} color={GOLD} glow>NORMAL.</Line>
    </div>
  );

export const HalfBrainThumb: React.FC<HalfBrainThumbProps> = ({ variant = 'yt' }) => (
  <AbsoluteFill>
    <ThumbScene variant={variant} />
    <ThumbText yt={variant === 'yt'} />
  </AbsoluteFill>
);
