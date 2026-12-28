import React, { useEffect, useState } from 'react';
import { AbsoluteFill, continueRender, delayRender, staticFile } from 'remotion';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { DogLight } from './DogLight';
import { DogsStage } from './DogsStage';
import { Collar, Doorway } from './Doorway';
import type { RoomLight } from './Doorway';
import { AMBER, IVORY } from './shaders';

export type DogsDisappearThumbProps = {
  variant: 'yt' | 'tiktok';
};

/** Young Serif (OFL), bundled: the still waits for it, so it can never fall back to a system font */
function useYoungSerif(): boolean {
  const [handle] = useState(() => delayRender('Loading Young Serif'));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    new FontFace('Young Serif', `url(${staticFile('fonts/young-serif/young-serif-latin-400-normal.woff2')}) format('woff2')`).load().then((f) => {
      (document.fonts as unknown as { add: (x: FontFace) => void }).add(f);
      setReady(true);
    });
  }, []);
  useEffect(() => {
    if (ready) continueRender(handle);
  }, [ready, handle]);
  return ready;
}

interface Layout {
  camera: CameraState;
  dog: Vec3;
  collar: Vec3;
  left: number;
  top: number;
  lines: { text: string; size: number; color: string; gap: number; track: string }[];
}
const LAYOUT: Record<DogsDisappearThumbProps['variant'], Layout> = {
  yt: {
    camera: { position: [0.10, 0.60, 3.05], target: [0.04, 0.66, -1.0], fov: 42 },
    dog: [-0.12, 0, -0.75], collar: [0.37, 0, -0.12], left: 76, top: 118,
    lines: [
      { text: '900 million gone', size: 50, color: IVORY, gap: 0, track: '0.01em' },
      { text: 'If every dog', size: 156, color: IVORY, gap: 26, track: '-0.02em' },
      { text: 'vanished today', size: 128, color: AMBER, gap: 6, track: '-0.02em' },
    ],
  },
  // Right 22% and bottom 28% stay free of words, dog and collar
  tiktok: {
    camera: { position: [0.34, 0.62, 3.65], target: [0.30, 0.30, -1.0], fov: 42 },
    dog: [-0.02, 0, -0.75], collar: [0.36, 0, -0.35], left: 70, top: 236,
    lines: [
      { text: 'What if every', size: 111, color: IVORY, gap: 0, track: '-0.02em' },
      { text: 'dog vanished?', size: 111, color: AMBER, gap: 8, track: '-0.02em' },
    ],
  },
};

/** The dog half gone: its back already stardust, its face still here, the collar waiting in the light */
export const DogsDisappearThumb: React.FC<DogsDisappearThumbProps> = ({ variant }) => {
  const ready = useYoungSerif(), l = LAYOUT[variant];
  const light: RoomLight = { warmth: 0.92, glow: { p: [l.dog[0], 0.45, l.dog[2]], k: 0.9 }, haze: 0.020, sun: 0.62 };
  return (
    <DogsStageWithWords ready={ready} l={l}>
      <DogsStage camera={l.camera} time={4} haze bloom={0.72} vignette={0.4} floor={0.3}>
        <Doorway light={light} />
        <Collar light={light} position={l.collar} />
        <DogLight position={l.dog} yaw={1.02} age={1.05} span={2.1} lift={1.15} size={0.0112} reflect={1} shade={0.7} gain={1.1} />
      </DogsStage>
    </DogsStageWithWords>
  );
};

const DogsStageWithWords: React.FC<{ ready: boolean; l: Layout; children: React.ReactNode }> = ({ ready, l, children }) => (
  <AbsoluteFill>
    {children}
    <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(7,11,20,0.90) 0%, rgba(7,11,20,0.62) 24%, rgba(7,11,20,0) 42%)' }} />
    {ready ? (
      <div style={{ position: 'absolute', left: l.left, top: l.top, whiteSpace: 'nowrap', textShadow: '0 4px 30px rgba(7,11,20,0.75)' }}>
        {l.lines.map(({ text, size, color, gap, track }) => (
          <div key={text} style={{ fontFamily: 'Young Serif', fontVariantNumeric: 'lining-nums', fontSize: size, lineHeight: 1.04, letterSpacing: track, marginTop: gap, color }}>{text}</div>
        ))}
      </div>
    ) : null}
  </AbsoluteFill>
);
