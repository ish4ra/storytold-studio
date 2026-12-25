import React, { useMemo } from 'react';
import { AbsoluteFill } from 'remotion';
import type { CameraState } from '../brain3d/Brain3DStage';
import { lin } from '../cable3d/shaders';
import { PLAYFAIR } from '../halfbrain3d/HalfBrainStage';
import { Burning, Candles, flicker, Mist, Snowfall, Solid } from './Kit';
import { ridgeSet, RIDGE_Z } from './sets';
import { AMBER, IVORY, MIDNIGHT } from './shaders';
import { NIGHT, TruceStage } from './TruceStage';

export type ChristmasTruceThumbProps = {
  /** 'yt' = centred poster; 'tiktok' = type and tree left of x 78% and above y 72% */
  variant?: 'yt' | 'tiktok';
};

const Line: React.FC<{ size: number; color: string; weight?: 600 | 800 | 900; track?: string; glow?: boolean; children: string }> = ({ size, color, weight = 900, track = '0', glow, children }) => (
  <div
    style={{
      fontFamily: `"${PLAYFAIR}", Georgia, serif`, fontWeight: weight, fontSize: size, lineHeight: 1.06, letterSpacing: track, color, whiteSpace: 'nowrap',
      textShadow: `${glow ? '0 0 60px rgba(245,158,11,0.42), ' : ''}0 4px 30px rgba(6,11,20,0.9), 0 2px 5px rgba(6,11,20,0.7)`,
    }}
  >
    {children}
  </div>
);

export const ChristmasTruceThumb: React.FC<ChristmasTruceThumbProps> = ({ variant = 'yt' }) => {
  const yt = variant === 'yt';
  const set = useMemo(() => ridgeSet(true), []);
  const time = 7.3;
  const tree = set.trees[0];
  const items: Burning[] = tree.wicks.map((w) => ({ ...w, level: 1 }));
  const camera: CameraState = yt
    ? { position: [0.3, 1.2, -0.25], target: [0.34, 1.86, RIDGE_Z], fov: 40 }
    : { position: [0.42, 1.2, 0.25], target: [0.76, 1.86, RIDGE_Z], fov: 42 };
  return (
    <AbsoluteFill style={{ backgroundColor: MIDNIGHT }}>
      <TruceStage
        camera={camera} time={time} focus={6} aperture={7} bloom={1.0} exposure={1.15} vignette={0.4} floor={0.2}
        look={{ ...NIGHT, low: lin('#2a456e', 0.5), ambUp: lin('#4668a0', 0.32), glow: lin('#7fa0d0', 0.09) }}
        lamps={[{ p: tree.lamp, i: 0.34 * flicker(time, 0.2) }, { p: [tree.lamp[0], tree.lamp[1] - 0.4, tree.lamp[2] + 0.3], i: 0.1 }]}
      >
        <Solid geo={set.geo} />
        <Mist z={-9.5} y={0.8} gain={0.5} seed={2} w={26} h={3} />
        <Candles items={items} size={0.105} halo={0.8} haloSize={0.46} />
        <Snowfall count={3200} center={[0.3, 2.2, -4.6]} box={[7, 7, 9.6]} seed={11} size={0.02} />
        <Snowfall count={1300} center={[0, 5, -15]} box={[18, 13, 14]} seed={2} size={0.032} />
      </TruceStage>
      {yt ? (
        <div style={{ position: 'absolute', left: 0, right: 0, top: 170, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <Line size={40} weight={600} color="#CBD5E1" track="0.24em">DECEMBER 24, 1914</Line>
          <div style={{ height: 26 }} />
          <Line size={164} color={IVORY}>THE NIGHT</Line>
          <Line size={98} color={AMBER} glow>THE WAR STOPPED</Line>
        </div>
      ) : (
        <div style={{ position: 'absolute', left: 72, top: 210 }}>
          <Line size={64} weight={800} color={AMBER} track="0.08em" glow>DEC 25, 1914</Line>
          <div style={{ height: 18 }} />
          <Line size={142} color={IVORY}>THE WAR</Line>
          <Line size={142} color={IVORY}>STOPPED</Line>
        </div>
      )}
    </AbsoluteFill>
  );
};
