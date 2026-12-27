import React from 'react';
import { AbsoluteFill } from 'remotion';
import { orbit } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { useAnton } from '../voice3d/VoiceStage';
import { Dots, leak, plume, Puffs, spray, surge } from './Fx';
import { NyosModel } from './NyosModel';
import { NyosStage, SECTION } from './NyosStage';
import { BONE, CHARCOAL, RUST } from './shaders';
import { mix, rnd, smooth } from './terrain';

const Line: React.FC<{ size: number; color: string; children: string }> = ({ size, color, children }) => (
  <div style={{ fontFamily: 'Anton, "Bebas Neue", Impact, sans-serif', fontSize: size, lineHeight: 1.08, letterSpacing: '-0.005em', color, whiteSpace: 'nowrap', textShadow: '0 6px 60px rgba(12,10,9,0.9), 0 2px 10px rgba(12,10,9,0.6)' }}>{children}</div>
);

/** Stepped ridge in the foreground with a sleeping village: silhouettes only, a few lamps still lit */
const ground = (x: number, k: number): number => {
  const y = mix(1100, 1016 - k * 26, smooth(820 - k * 60, 1250, x)) - 34 * smooth(1560, 1920, x) - 9 * Math.sin(x * 0.006 + k * 2) - 5 * Math.sin(x * 0.017 + k);
  return Math.round(y / 9) * 9;
};
const Valley: React.FC = () => {
  const ridge = (k: number) => {
    let d = 'M 700 1090';
    for (let x = 700, last = 1090; x <= 1930; x += 3) {
      const y = ground(x, k);
      if (y !== last) d += ` H ${x} V ${y}`;
      last = y;
    }
    return `${d} H 1930 V 1090 Z`;
  };
  return (
    <svg width={1920} height={1080} style={{ position: 'absolute' }}>
      <path d={ridge(1)} fill="#1C1613" stroke="rgba(241,234,221,0.28)" strokeWidth={2} />
      <path d={ridge(0)} fill="#080605" stroke="rgba(241,234,221,0.5)" strokeWidth={2} />
      {Array.from({ length: 15 }, (_, i) => {
        const w = 26 + 9 * rnd(i, 2), h = 17 + 4 * rnd(i, 3), x = 1130 + i * 52 + 20 * rnd(i, 1), y = Math.max(ground(x - w / 2, 0), ground(x + w / 2, 0)) + 2;
        return (
          <g key={i}>
            <path d={`M ${x - w / 2} ${y} V ${y - h} L ${x - w / 2 - 5} ${y - h + 2} L ${x} ${y - h - 14} L ${x + w / 2 + 5} ${y - h + 2} L ${x + w / 2} ${y - h} V ${y} Z`} fill="#080605" stroke="rgba(241,234,221,0.42)" strokeWidth={1.5} />
            {i % 4 === 1 ? <rect x={x - 4} y={y - h + 4} width={8} height={8} fill="#FFB347" /> : null}
          </g>
        );
      })}
    </svg>
  );
};

/** 16:9 documentary thumbnail: the lake in section, erupting on the left; three words on the right */
export const LakeNyosDocThumb: React.FC = () => {
  useAnton();
  const target: Vec3 = [6.3, 1.9, 0], t = 7.3, height = 7.4;
  const camera: CameraState = { target, position: orbit(target, 27, -0.05, 0.12), fov: 36 };
  return (
    <AbsoluteFill style={{ backgroundColor: CHARCOAL }}>
      <NyosStage camera={camera} look={{ ...SECTION, back: { ...SECTION.back, glow: SECTION.back.glow.clone().multiplyScalar(0.8), band: 0.66 } }} cut time={t} exposure={1.3} vignette={0.24} floor={0.05} bloom={0.55}>
        <NyosModel cut state={{ low: '#241F1C', high: '#6E645A', line: 0.8, linePx: 1.6, gas: 0.62, waterRed: 1, heat: 1.2, red: 1, churn: 0.5, swirl: 1.2 }} />
        <Dots dots={leak(t, -10, 1, -3.6)} minPx={1.8} />
        <Puffs puffs={[...plume({ t, height, width: 1.25, count: 760, white: 0.52 }), ...surge(t, 0.35, 90)]} />
        <Dots dots={spray(t, height, 1500)} minPx={1.3} />
      </NyosStage>
      <AbsoluteFill style={{ background: 'linear-gradient(90deg, rgba(12,10,9,0) 44%, rgba(12,10,9,0.62) 62%, rgba(12,10,9,0.74) 100%)', maskImage: 'linear-gradient(180deg, #000 72%, transparent 92%)' }} />
      <Valley />
      <div style={{ position: 'absolute', left: 1006, top: 14 }}>
        <Line size={226} color={BONE}>THE</Line>
        <Line size={330} color={RUST}>SILENT</Line>
        <Line size={330} color={BONE}>LAKE</Line>
      </div>
    </AbsoluteFill>
  );
};
