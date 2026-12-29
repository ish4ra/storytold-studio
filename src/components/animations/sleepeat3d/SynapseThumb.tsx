import React from 'react';
import { AbsoluteFill } from 'remotion';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { BiteScene } from './Bite';
import type { Eater } from './Bite';
import type { Joint } from './cells';
import { MOODS, SynapseStage, useFace } from './SynapseStage';

export type BrainEatsItselfThumbProps = {
  variant: 'yt' | 'tiktok';
};
interface Line {
  text: string;
  size: number;
  color: string;
  gap: number;
}
interface Layout {
  camera: CameraState;
  joint: Joint;
  eater: Eater;
  top: number;
  left?: number;
  lines: Line[];
}
const WHITE = '#FFFFFF', CRIMSON = '#F43F5E', AMBER = '#F59E0B', INK = '#0B1120';
/** The still is taken a blink after the tear: wound open, mouthful inside the cell, sparks in the air */
const NOW = 2.0;
const JAW: Joint = { pre: [-0.30, 0.30, 0.08], post: [0.12, -0.48, 0.08], rPre: 0.40, rPost: 0.36 };
const LAYOUT: Record<BrainEatsItselfThumbProps['variant'], Layout> = {
  yt: {
    camera: { position: [0.10, 0.52, 5.0], target: [0.09, 0.32, 0.1], fov: 40 },
    joint: JAW,
    eater: { body: [0.60, 0.34, 0.34], r: 0.31, wrap: 1, free: [[0.70, 0.62, -0.1], [0.10, 0.80, -0.2], [0.85, -0.30, 0.1], [0.55, -0.95, -0.1], [-0.45, 0.62, 0.25]], meals: [{ t: NOW - 0.17, at: [0.02, 0.40, 0.32], r: 0.27 }] },
    top: 120,
    lines: [
      { text: 'YOUR BRAIN', size: 160, color: WHITE, gap: 0 },
      { text: 'EATS ITSELF', size: 174, color: CRIMSON, gap: -6 },
      { text: 'WHEN YOU SKIP SLEEP', size: 88, color: WHITE, gap: 14 },
    ],
  },
  // Right 22% and bottom 28% stay free of words and of the bite itself
  tiktok: {
    camera: { position: [0.52, 0.12, 6.3], target: [0.50, 0.22, 0.1], fov: 40 },
    joint: JAW,
    eater: { body: [0.52, 0.32, 0.34], r: 0.30, wrap: 1, free: [[0.75, 0.55, -0.1], [0.15, 0.75, -0.2], [0.90, -0.20, 0.1], [0.55, -0.90, -0.1], [-0.40, 0.60, 0.25]], meals: [{ t: NOW - 0.17, at: [0.02, 0.40, 0.32], r: 0.27 }] },
    top: 150,
    left: 58,
    lines: [
      { text: 'NO SLEEP:', size: 160, color: AMBER, gap: 0 },
      { text: 'YOUR BRAIN', size: 126, color: WHITE, gap: 0 },
      { text: 'EATS ITSELF', size: 136, color: CRIMSON, gap: 0 },
    ],
  },
};

/** An amber astrocyte caught mid bite on a living synapse, in full daylight */
export const BrainEatsItselfThumb: React.FC<BrainEatsItselfThumbProps> = ({ variant }) => {
  useFace('Passion One');
  const l = LAYOUT[variant];
  return (
    <AbsoluteFill>
      <SynapseStage camera={l.camera} mood={MOODS.studio} time={NOW} focus={l.camera.position[2] - 0.3} aperture={9} glowAt={[0.5, 0.50, 1.15]} bokeh={0.26} bloom={0.6} fog={0.03}>
        <BiteScene fine joint={l.joint} eaters={[l.eater]} power={1} />
      </SynapseStage>
      <div style={{ position: 'absolute', top: l.top, left: l.left ?? 0, right: l.left === undefined ? 0 : undefined, textAlign: l.left === undefined ? 'center' : 'left', whiteSpace: 'nowrap' }}>
        {l.lines.map(({ text, size, color, gap }) => (
          <div key={text} style={{ fontFamily: 'Passion One', fontWeight: 900, fontSize: size, lineHeight: 0.98, letterSpacing: '0.03em', wordSpacing: '0.06em', marginTop: gap, color, WebkitTextStroke: `${Math.round(size * 0.12)}px ${INK}`, paintOrder: 'stroke fill', strokeLinejoin: 'round', filter: `drop-shadow(0 ${Math.round(size * 0.05)}px 0 ${INK})` } as React.CSSProperties}>
            {text}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};
