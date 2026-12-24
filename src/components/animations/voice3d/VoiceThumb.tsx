import React from 'react';
import { AbsoluteFill } from 'remotion';
import { orbit } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { COCHLEA, Head, MOUTH } from './HeadModel';
import { CHARCOAL, CORAL, lin, MINT, THROAT } from './shaders';
import { VoiceStage } from './VoiceStage';
import { throatRings } from './VoiceScenes';
import { Glow, Ring, Rings } from './Waves';

export type RecordedVoiceThumbProps = {
  /** 'yt' = centred profile, full width type; 'tiktok' = type and bright core left of x 78% and above y 72% */
  variant?: 'yt' | 'tiktok';
};

const Line: React.FC<{ size: number; color: string; glow?: boolean; children: string }> = ({ size, color, glow, children }) => (
  <div
    style={{
      fontFamily: 'Anton, "Bebas Neue", Impact, sans-serif',
      fontSize: size,
      lineHeight: 1.14,
      letterSpacing: '0.005em',
      color,
      whiteSpace: 'nowrap',
      textShadow: `${glow ? '0 0 70px rgba(52,211,153,0.45), ' : ''}0 6px 34px rgba(4,7,6,0.95), 0 2px 6px rgba(4,7,6,0.8)`,
    }}
  >
    {children}
  </div>
);

/** Bold concentric fronts leaving the lips, in the plane of the profile */
const fronts = (radii: number[], gain: number): Ring[] =>
  radii.map((r, i) => ({
    c: MOUTH, u: [0, 0, 1], v: [0, 1, 0], r, th: 0.027 - 0.0022 * i, color: lin(MINT), gain: gain * (1 - 0.13 * i), arc: [0, 0.95],
  }));

export const RecordedVoiceThumb: React.FC<RecordedVoiceThumbProps> = ({ variant = 'yt' }) => {
  const yt = variant === 'yt';
  const target: Vec3 = yt ? [0.05, 0.3, 0.27] : [0.05, 0.12, -0.12];
  const camera: CameraState = { target, position: orbit(target, yt ? 8.9 : 9.9, 1.36, 0.04), fov: 34 };
  return (
    <AbsoluteFill style={{ backgroundColor: CHARCOAL }}>
      <VoiceStage
        camera={camera}
        bloom={0.5}
        exposure={0.98}
        vignette={0.3}
        floor={0.25}
        room={{ mint: 0.014, coral: 0.006, mintPos: yt ? [0.12, 0.42] : [0.1, 0.45], coralPos: yt ? [0.6, 0.5] : [0.45, 0.55] }}
      >
        <Head
          pose={{
            skin: 1.05, rim: 1.15, bone: 0.8, boneOpacity: 0.8, cut: 0.02,
            surge: [-1.62, -0.62, 0.05, 0.62], ear: [0.1, 8, 0.8], air: [0.5, 0.25, 0.03], drum: 0.2,
          }}
        />
        <Glow pos={COCHLEA} size={0.62} color={CORAL} gain={2.4} />
        <Glow pos={THROAT} size={0.8} color={CORAL} gain={0.12} />
        <Rings order={6} items={throatRings(1.35, [0, 0.75], 1.5)} />
        <Rings items={fronts(yt ? [0.3, 0.46, 0.62, 0.78, 0.94] : [0.3, 0.44, 0.58, 0.72], 2.2)} />
      </VoiceStage>
      {yt ? (
        <div style={{ position: 'absolute', left: 0, right: 0, top: 150, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <Line size={150} color="#FFFFFF">WHY YOUR VOICE</Line>
          <Line size={164} color={MINT} glow>SOUNDS WEIRD</Line>
        </div>
      ) : (
        <div style={{ position: 'absolute', left: 64, top: 190 }}>
          <Line size={128} color="#FFFFFF">WHY YOU HATE</Line>
          <Line size={113} color={MINT} glow>YOUR OWN VOICE</Line>
        </div>
      )}
    </AbsoluteFill>
  );
};
