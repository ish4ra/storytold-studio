import React from 'react';
import { AbsoluteFill } from 'remotion';
import { orbit } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { Bench, CoreModel, wedge } from './CoreModel';
import { DemonStage } from './DemonStage';
import { GapSheet, Halo } from './Fx';
import { SKY } from './materials';
import { useStencil } from './PositionMap';

export type DemonCoreThumbProps = { variant: 'yt' | 'tiktok' };

const INK = '#0B1322';
interface Row { text: string; size: number; color: string }
const LAYOUT: Record<DemonCoreThumbProps['variant'], { target: Vec3; r: number; az: number; el: number; top: number; left?: number; rows: Row[]; sub?: string }> = {
  yt: { target: [0.20, 0.55, 1.0], r: 11.4, az: -0.42, el: 0.09, top: 110, rows: [{ text: 'ONE SLIPPED', size: 150, color: '#FFFFFF' }, { text: 'SCREWDRIVER', size: 138, color: SKY }], sub: 'THE DEMON CORE • 1946' },
  // Words, sphere and blade tip stay left of 78% and above 72%
  tiktok: { target: [0.62, 0.35, 1.0], r: 13.2, az: -0.42, el: 0.09, top: 130, left: 60, rows: [{ text: 'THE DEMON', size: 132, color: SKY }, { text: 'CORE', size: 132, color: SKY }, { text: '1 SLIPPED', size: 96, color: '#FFFFFF' }, { text: 'SCREWDRIVER', size: 96, color: '#FFFFFF' }] },
};

/** Two silver shells held open by one screwdriver, with the blue already getting out */
export const DemonCoreThumb: React.FC<DemonCoreThumbProps> = ({ variant }) => {
  useStencil();
  const l = LAYOUT[variant], w = wedge(0.5, 0, 0.05);
  const camera: CameraState = { target: l.target, position: orbit(l.target, l.r, l.az, l.el), fov: 38 };
  return (
    <AbsoluteFill>
      <DemonStage camera={camera} envTurn={0.15} ion={0.15} ionAt={[0, 0.3, 1.2]} bloom={0.42} floor={0} exposure={1.12}>
        <Bench bare />
        <CoreModel state={w} />
        <GapSheet gain={16} tilt={w.tilt} time={1} reach={3.1} />
        <Halo at={[0, 0.3, 0.3]} size={2.5} gain={8} />
        <Halo at={[0, 0.35, 0.9]} size={1.5} gain={7} color="#c8f7ff" />
      </DemonStage>
      <div style={{ position: 'absolute', top: l.top, left: l.left ?? 0, right: l.left === undefined ? 0 : undefined, textAlign: l.left === undefined ? 'center' : 'left', whiteSpace: 'nowrap', fontFamily: 'Saira Stencil One' }}>
        {l.rows.map(({ text, size, color }) => (
          <div key={text} style={{ fontSize: size, lineHeight: 1.0, color, WebkitTextStroke: `${Math.round(size * 0.10)}px ${INK}`, paintOrder: 'stroke fill', strokeLinejoin: 'round', filter: 'drop-shadow(0 8px 14px rgba(8,14,26,0.55))' } as React.CSSProperties}>{text}</div>
        ))}
        {l.sub ? <div style={{ marginTop: 22, fontSize: 52, letterSpacing: '0.06em', color: '#E2E8F0', WebkitTextStroke: `8px ${INK}`, paintOrder: 'stroke fill', strokeLinejoin: 'round' } as React.CSSProperties}>{l.sub}</div> : null}
      </div>
    </AbsoluteFill>
  );
};
