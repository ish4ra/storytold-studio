import React from 'react';
import { AbsoluteFill } from 'remotion';
import { orbit } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { useAnton } from '../voice3d/VoiceStage';
import { Dots, leak, plume, Puffs, spray, surge } from './Fx';
import { NyosModel } from './NyosModel';
import { NyosStage, SECTION } from './NyosStage';
import { BONE, CHARCOAL, RUST } from './shaders';

export type LakeNyosThumbProps = {
  /** 'yt' = full-bleed editorial poster; 'tiktok' = type upper left, right 22% and bottom 28% kept clear */
  variant?: 'yt' | 'tiktok';
};

const Line: React.FC<{ size: number; color: string; children: string }> = ({ size, color, children }) => (
  <div style={{ fontFamily: 'Anton, "Bebas Neue", Impact, sans-serif', fontSize: size, lineHeight: 1.1, letterSpacing: '-0.005em', color, whiteSpace: 'nowrap', textShadow: '0 4px 40px rgba(12,10,9,0.75)' }}>
    {children}
  </div>
);

export const LakeNyosThumb: React.FC<LakeNyosThumbProps> = ({ variant = 'yt' }) => {
  useAnton();
  const yt = variant === 'yt';
  const target: Vec3 = yt ? [-0.4, 1.7, 0] : [1.3, 2.1, 0];
  const camera: CameraState = { target, position: orbit(target, yt ? 26 : 29, yt ? 0.16 : -0.22, yt ? 0.13 : 0.16), fov: 40, roll: yt ? 0 : 0.03 };
  const base: Vec3 = yt ? [2.9, 1.65, -0.35] : [0.9, 1.65, -0.35];
  const height = yt ? 9.4 : 4.9;
  const t = 7.3;
  return (
    <AbsoluteFill style={{ backgroundColor: CHARCOAL }}>
      <NyosStage camera={camera} look={SECTION} cut time={t} exposure={1.26} vignette={0.30} floor={0.1} bloom={0.45}>
        <NyosModel cut state={{ low: '#2A2622', high: '#9A8F83', line: 1.15, linePx: 1.5, gas: 0.62, burst: 0, waterRed: 1, heat: 1.15, red: 1, churn: 0.5, swirl: 1.2 }} />
        <Dots dots={leak(t, -10, 1, -3.6)} minPx={1.8} />
        <Puffs puffs={[...plume({ t, height, base, width: yt ? 1.0 : 0.72, count: 720, white: yt ? 0.5 : 0.42 }), ...surge(t, 0.3, 60).map((q) => ({ ...q, p: [q.p[0] + base[0] * 0.6, q.p[1], q.p[2]] as Vec3 }))]} />
        <Dots dots={spray(t, height, 1500).map((d) => ({ ...d, p: [d.p[0] + base[0], d.p[1], d.p[2]] as Vec3 }))} minPx={1.2} />
      </NyosStage>
      {yt ? (
        <>
          <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(12,10,9,0.55) 0%, rgba(12,10,9,0.10) 26%, rgba(12,10,9,0) 40%), linear-gradient(90deg, rgba(12,10,9,0.55) 0%, rgba(12,10,9,0) 55%)', maskImage: 'linear-gradient(180deg, #000 42%, transparent 50%)' }} />
          <div style={{ position: 'absolute', left: 64, top: 96 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 22, marginBottom: 26 }}>
              <div style={{ width: 132, height: 5, background: RUST }} />
              <div style={{ fontFamily: '"Inter", "Helvetica Neue", sans-serif', fontWeight: 600, fontSize: 30, letterSpacing: '0.24em', color: BONE }}>CAMEROON • 1986</div>
            </div>
            <Line size={232} color={BONE}>SILENT</Line>
            <Line size={232} color={BONE}>LAKE.</Line>
            <div style={{ height: 14 }} />
            <Line size={138} color={RUST}>1,746 GONE.</Line>
          </div>
        </>
      ) : (
        <>
          <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(12,10,9,0.62) 0%, rgba(12,10,9,0.35) 24%, rgba(12,10,9,0) 40%)' }} />
          <div style={{ position: 'absolute', left: 64, top: 150, borderLeft: `6px solid ${RUST}`, paddingLeft: 30 }}>
            <Line size={136} color={BONE}>THE LAKE THAT</Line>
            <Line size={152} color={RUST}>KILLED 1,746</Line>
          </div>
        </>
      )}
    </AbsoluteFill>
  );
};
