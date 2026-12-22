import React from 'react';
import { AbsoluteFill } from 'remotion';
import { CameraState, orbit, Vec3 } from '../brain3d/Brain3DStage';
import { AMBER, CofferdamState } from './CofferdamModel';
import { CofferdamStage } from './CofferdamStage';

export type CofferdamThumbProps = {
  /** 'yt' = full-width top-left editorial stack; 'tiktok' = text inside the safe zone (no right 22%, no bottom 28%) */
  variant?: 'yt' | 'tiktok';
};

const DISPLAY = '"Inter Display", "Inter", "SF Pro Display", "Helvetica Neue", system-ui, sans-serif';

/** One frozen moment: river standing 40 ft high outside, dry amber-lit pit inside, pier half risen */
const DRY_PIT: CofferdamState = {
  t: 2.35,
  flow: 1.2,
  waterGlow: 1,
  pileOffset: () => 0,
  frontCut: 1,
  walers: 1,
  struts: 1,
  pitWater: null,
  mud: 1,
  workers: 1,
  workLights: 1.9,
  rebarMat: 1,
  rebarBars: 1,
  rebarHoops: 36,
  concrete: 2.05,
  cure: 0.75,
};

const Line: React.FC<{ size: number; color: string; tracking?: string; children: string }> = ({
  size,
  color,
  tracking = '-0.035em',
  children,
}) => (
  <div
    style={{
      fontFamily: DISPLAY,
      fontWeight: 900,
      fontSize: size,
      lineHeight: 0.93,
      letterSpacing: tracking,
      color,
      whiteSpace: 'nowrap',
      textShadow: '0 6px 34px rgba(4,9,16,0.85), 0 2px 6px rgba(4,9,16,0.6)',
    }}
  >
    {children}
  </div>
);

export const CofferdamThumb: React.FC<CofferdamThumbProps> = ({ variant = 'yt' }) => {
  const yt = variant === 'yt';
  const target: Vec3 = yt ? [0, 3.5, -1.2] : [1.12, 2.54, -1.2];
  const camera: CameraState = yt
    ? { target, position: orbit(target, 21.5, -0.36, 0.3), fov: 30 }
    : { target, position: orbit(target, 32, 0.34, 0.3), fov: 30 };

  return (
    <CofferdamStage camera={camera} state={DRY_PIT} exposure={1.18}>
      {/* River glow: lifts the water against the slate void */}
      <AbsoluteFill
        style={{
          mixBlendMode: 'screen',
          background:
            'radial-gradient(ellipse 34% 26% at 4% 62%, rgba(56,189,248,0.30) 0%, rgba(56,189,248,0) 100%), radial-gradient(ellipse 34% 26% at 96% 62%, rgba(56,189,248,0.30) 0%, rgba(56,189,248,0) 100%)',
        }}
      />
      <AbsoluteFill
        style={{
          background: yt
            ? 'linear-gradient(180deg, rgba(6,13,22,0.92) 0%, rgba(6,13,22,0.72) 22%, rgba(6,13,22,0) 38%)'
            : 'linear-gradient(180deg, rgba(6,13,22,0.9) 0%, rgba(6,13,22,0.78) 28%, rgba(6,13,22,0) 46%)',
        }}
      />
      {yt ? (
        <div style={{ position: 'absolute', left: 64, top: 128 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginBottom: 26 }}>
            <div style={{ width: 64, height: 6, background: AMBER }} />
            <div
              style={{
                fontFamily: DISPLAY,
                fontWeight: 700,
                fontSize: 37,
                letterSpacing: '0.15em',
                color: '#DCEBF7',
                whiteSpace: 'nowrap',
              }}
            >
              HOW BRIDGES ARE BUILT
            </div>
          </div>
          <Line size={236} color="#FFFFFF">
            DRY PIT
          </Line>
          <Line size={143} color={AMBER}>
            UNDERWATER
          </Line>
        </div>
      ) : (
        <div style={{ position: 'absolute', left: 60, top: 262 }}>
          <Line size={148} color="#FFFFFF">
            HOW THEY
          </Line>
          <Line size={148} color="#FFFFFF">
            BUILD
          </Line>
          <Line size={114} color={AMBER}>
            UNDERWATER
          </Line>
        </div>
      )}
    </CofferdamStage>
  );
};
