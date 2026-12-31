import React, { useEffect, useState } from 'react';
import { AbsoluteFill, continueRender, delayRender, staticFile } from 'remotion';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { add, hash } from '../dogs3d/moves';
import { Card, Cards, Clock, CrystalBrain, pose, Sprites, TAU } from './parts';
import { CRYSTAL, GOLD } from './shaders';
import { MOODS, TimeStage } from './TimeStage';

export type TimeFasterThumbProps = {
  variant: 'yt' | 'tiktok';
};
let face: Promise<unknown> | undefined;
/** Alfa Slab One, bundled: the still waits for it */
const useSlab = () => {
  const [handle] = useState(() => delayRender('Loading Alfa Slab One'));
  useEffect(() => {
    face ??= new FontFace('Alfa Slab One', `url(${staticFile('fonts/alfa-slab-one/alfa-slab-one-latin-400-normal.woff2')}) format('woff2')`).load().then((f) => (document.fonts as unknown as { add: (x: FontFace) => void }).add(f));
    face.then(() => continueRender(handle));
  }, [handle]);
};

interface Layout {
  camera: CameraState;
  /** Centre and size of the clock with the brain inside it */
  at: Vec3;
  scale: number;
  /** Place, size, lean, picture, hue */
  cards: [Vec3, number, number, number, number][];
  top: number;
  left?: number;
  lines: { text: string; size: number; color: string }[];
}
const WHITE = '#FFFFFF', AMBER = '#F59E0B', INK = '#141A28';
const LAYOUT: Record<TimeFasterThumbProps['variant'], Layout> = {
  yt: {
    camera: { position: [0.55, 0.55, 8.4], target: [0, 0.32, 0], fov: 36 },
    at: [0, -0.42, 0],
    scale: 1.38,
    cards: [
      [[-1.08, 0.98, 0.75], 0.46, 0.16, 0, 0], [[1.10, 0.86, 0.60], 0.44, -0.14, 3, 1], [[1.24, -0.98, 1.0], 0.46, 0.14, 1, 0], [[-1.16, -1.20, 1.1], 0.50, -0.12, 2, 1],
      [[0.10, -1.78, 1.2], 0.46, 0.05, 4, 0], [[-1.52, -0.10, -0.8], 0.42, 0.10, 5, 1], [[1.60, -0.10, -0.9], 0.42, -0.08, 0, 0],
    ],
    top: 130,
    lines: [{ text: 'WHY EVERY YEAR', size: 94, color: WHITE }, { text: 'FEELS FASTER', size: 111, color: AMBER }],
  },
  // Words, clock, brain and cards all stay left of 78% and above 72%
  tiktok: {
    camera: { position: [0.95, 0.55, 8.6], target: [0.40, -0.06, 0], fov: 36 },
    at: [-0.06, -0.12, 0],
    scale: 1.08,
    cards: [
      [[0.86, 0.72, 0.60], 0.34, -0.12, 3, 1], [[0.66, -0.98, 0.95], 0.34, 0.12, 1, 0], [[-0.66, -0.98, 1.0], 0.34, -0.12, 2, 1],
    ],
    top: 130,
    left: 56,
    lines: [{ text: 'WHY YEARS', size: 108, color: WHITE }, { text: 'FLY BY', size: 142, color: AMBER }, { text: 'FASTER', size: 142, color: AMBER }],
  },
};

/** The crystal brain set inside a gold watch, at one minute to midnight, with its memories drifting out */
export const TimeFasterThumb: React.FC<TimeFasterThumbProps> = ({ variant }) => {
  useSlab();
  const l = LAYOUT[variant], t = 2.0, eye = l.camera.position[2];
  const cards: Card[] = l.cards.map(([p, s, lean, pic, hue], i) => ({ m: pose(add(p, [0, l.at[1] + 0.42, 0]), [-0.04, -0.22 * Math.sign(p[0]), lean], s), pic, hue, light: 1.2, edge: 0.4, seed: 0.13 * i }));
  const front = cards.filter((_, i) => l.cards[i][0][2] > 0), back = cards.filter((c) => !front.includes(c));
  return (
    <AbsoluteFill>
      <TimeStage camera={l.camera} mood={MOODS.jubilee} time={t} focus={eye - 0.4} aperture={6} glowAt={variant === 'yt' ? [0.5, 0.42, 1.05] : [0.40, 0.52, 1.0]} bloom={0.6} refract shade={{ at: l.at, r: 2.6 }} bokeh={0.3} sun={1.2}>
        <Clock at={add(l.at, [0, 0, -0.55])} rotation={[-0.06, 0.05, 0]} scale={l.scale} light={0.7} turn={0} dial />
        <Cards cards={back} max={12} order={2} />
        <CrystalBrain solid at={add(l.at, [0, 0.06 * l.scale, 0.15])} rotation={[0.05, Math.PI / 2 - 0.30, 0.02]} scale={l.scale * 0.80} bend={0.16} spark={0.35} />
        <Cards cards={front} max={12} order={9} />
        <Sprites n={90} order={10} each={(i, put) => {
          const a = hash(i, 1) * TAU, R = l.scale * (0.9 + 0.75 * hash(i, 2));
          put(add(l.at, [R * Math.cos(a), R * Math.sin(a), (hash(i, 3) - 0.3) * 1.8]), hash(i, 4) > 0.4 ? GOLD : CRYSTAL, 1.1 * hash(i, 5), 0.04 + 0.06 * hash(i, 6), 0.25);
        }} />
      </TimeStage>
      <div style={{ position: 'absolute', top: l.top, left: l.left ?? 0, right: l.left === undefined ? 0 : undefined, textAlign: l.left === undefined ? 'center' : 'left', whiteSpace: 'nowrap' }}>
        {l.lines.map(({ text, size, color }) => (
          <div key={text} style={{ fontFamily: 'Alfa Slab One', fontSize: size, lineHeight: 1.10, letterSpacing: '0.01em', color, WebkitTextStroke: `${Math.round(size * 0.13)}px ${INK}`, paintOrder: 'stroke fill', strokeLinejoin: 'round', filter: `drop-shadow(0 ${Math.round(size * 0.05)}px 0 ${INK}) drop-shadow(0 10px 18px rgba(12,16,28,0.55))` } as React.CSSProperties}>
            {text}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};
