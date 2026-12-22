import React from 'react';
import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { clamp01, easeInOutCubic, easeInOutSine, easeOutCubic, orbit, range } from '../brain3d/Brain3DStage';
import type { CameraState } from '../brain3d/Brain3DStage';
import { NetworkSpec, Vec3 } from './cortex';
import { CUES } from './cues';
import { HalfBrainStage } from './HalfBrainStage';
import {
  Arcs,
  BrainSlice,
  Bridges,
  FluidHull,
  Hemisphere,
  Hindbrain,
  LightBlade,
  Motes,
  ScannerRing,
  Shatter,
  TelemetryArc,
} from './HalfBrainModel';
import { GOLD, TEAL } from './materials';

export interface SceneProps {
  sceneFrames: number;
}

/** Smooth keyframes: [[time, value], ...] eased between every pair */
export function kf(t: number, keys: [number, number][], ease: (x: number) => number = easeInOutSine): number {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      return keys[i - 1][1] + (keys[i][1] - keys[i - 1][1]) * ease(range(t, keys[i - 1][0], keys[i][0]));
    }
  }
  return keys[keys.length - 1][1];
}

/** 1 at `at`, decaying afterwards */
const hit = (t: number, at: number, rate = 5) => (t < at ? 0 : Math.exp(-(t - at) * rate));

function useClock(sceneFrames: number) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const landscape = width > height;
  return { t: frame / fps, dur: sceneFrames / fps, landscape };
}

/** Portrait framing distances shrink in 16:9, where height is the limiting side */
const cam = (landscape: boolean, target: Vec3, radius: number, az: number, el: number, fov = 30, roll = 0): CameraState => {
  const tgt: Vec3 = landscape ? [target[0], target[1] + 0.06, target[2]] : target;
  return { target: tgt, position: orbit(tgt, radius * (landscape ? 0.74 : 1), az, el), fov, roll };
};

// ---------------------------------------------------------------------------
// Networks
// ---------------------------------------------------------------------------
const spread = (n: number, from: number, to: number, pow = 1) =>
  Array.from({ length: n }, (_, i) => from + (to - from) * Math.pow(i / Math.max(1, n - 1), pow));

export const NET_FULL: NetworkSpec = { key: 'full', side: 1, starts: spread(38, 0, 1.6), dur: 0.9, radius: 0.0075, branches: 3, seed: 2019 };
const HERO_DUR = 0.95;
const NET_HERO: NetworkSpec = {
  key: 'hero', side: 1, starts: CUES.rewire.locks.map((l) => l - HERO_DUR), dur: HERO_DUR, radius: 0.02, branches: 5, seed: 4171,
};
const NET_CASCADE: NetworkSpec = {
  key: 'cascade', side: 1, starts: spread(20, CUES.rewire.cascade, CUES.rewire.reveal, 0.8), dur: 1.0, radius: 0.0115, branches: 2, seed: 1861,
};
const NET_SPARSE_L: NetworkSpec = { key: 'sparseL', side: 1, starts: spread(5, 0, 0.5), dur: 0.8, radius: 0.006, branches: 1, seed: 77 };
const NET_SPARSE_R: NetworkSpec = { key: 'sparseR', side: -1, starts: spread(5, 0, 0.5), dur: 0.8, radius: 0.006, branches: 1, seed: 78 };

// ---------------------------------------------------------------------------
// 1. Hook: the brain is cut in half and the right side turns to dust
// ---------------------------------------------------------------------------
export const HalfBrainHookSplit: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur, landscape } = useClock(sceneFrames);
  const c = CUES.hook;
  const front = clamp01((t - c.blade) / (c.snap - 0.12 - c.blade));
  const blade = range(t, 0.1, c.blade + 0.08) * (1 - range(t, c.snap, c.snap + 0.5));
  const cutGlow = range(t, 0.12, 0.3) * (1 - 0.8 * range(t, c.snap, c.snap + 0.9));
  const burn = c.snap - 0.28;
  const dissolve = range(t, burn, burn + 0.6) * 1.02;
  const part = easeOutCubic(range(t, c.snap - 0.22, c.snap + 0.5));
  const flash = hit(t, c.snap, 6);
  const az = Math.PI + kf(t, [[0, 0.16], [1.3, 0.2], [3.5, 0.86], [5.6, 1.36], [dur, 1.05]]);
  const el = kf(t, [[0, 0.78], [1.3, 0.7], [3.5, 0.34], [5.6, 0.12], [dur, 0.3]]);
  const r = kf(t, [[0, 5.6], [1.3, 5.3], [2.3, 5.8], [3.5, 6.3], [5.6, 6.8], [dur, 6.2]]);
  const tx = kf(t, [[0, 0], [1.4, 0], [3.4, 0.24]]);
  const alive = range(t, c.later + 0.2, c.lab + 0.5);
  const network = t - (c.lab - 0.2);

  return (
    <HalfBrainStage
      camera={cam(landscape, [tx, -0.12, 0], r, az, el)}
      bloom={0.55 + 0.45 * flash}
      exposure={1.3 + 0.2 * flash}
      haze={0.1 + 0.12 * flash + 0.05 * alive}
    >
      <Hindbrain look={{ vein: 0.06, dim: 0.7 }} />
      <Hemisphere
        side={1}
        look={{
          vein: kf(t, [[0, 0.9], [1.2, 0.8], [3.4, 0.6], [5.8, 1.0]]),
          inner: kf(t, [[1.2, 0], [2.6, 0.8], [5.6, 1.6]]),
          blade: cutGlow,
          bladeY: 1.35 - 2.3 * front,
          glass: 0.72 * easeInOutSine(range(t, c.lab - 0.5, c.lab + 0.7)),
          wave: (t - c.chat) * 0.9,
          waveAmp: t > c.chat ? 1.3 * hit(t, c.chat, 0.9) : 0,
        }}
      />
      <group position={[-0.13 * part, 0.02 * part, 0]} rotation={[0, 0, 0.1 * part]}>
        <Hemisphere side={-1} look={{ vein: 0.9 + 0.5 * flash, blade: cutGlow, bladeY: 1.35 - 2.3 * front, dissolve }} />
        <Shatter side={-1} age={t - burn} span={0.6} power={1.15} linger={1.9} size={0.017} gain={1.5} focus={r} dof={0.55} />
      </group>
      <LightBlade front={front} gain={blade} />
      {network > 0 ? <Bridges spec={NET_FULL} clock={network} thick={0.95} gain={0.95} nodeSize={0.045} /> : null}
      <Motes gain={0.5 + 0.4 * alive} focus={r} />
    </HalfBrainStage>
  );
};

// ---------------------------------------------------------------------------
// 2. Seizure storm, removal, calm
// ---------------------------------------------------------------------------
export const HalfBrainSeizureCalm: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur, landscape } = useClock(sceneFrames);
  const c = CUES.seizure;
  const strike = hit(t, c.strike, 3.5);
  const calm = easeInOutSine(range(t, c.remove, c.remove + 1.7));
  const spreadOut = 0.12 + 0.95 * easeOutCubic(range(t, c.strike, 2.3));
  const flicker = 0.78 + 0.22 * Math.sin(t * 41) * Math.sin(t * 23.7);
  const storm = range(t, 0.12, c.strike + 0.25) * (1 - calm) * flicker;
  const dissolve = 1.03 * easeInOutSine(range(t, c.remove + 0.1, c.remove + 1.9));
  const fluid = easeInOutSine(range(t, c.empty - 0.5, c.empty + 1.0));
  const az = kf(t, [[0, -1.02], [2.4, -0.6], [5.0, -0.34], [dur, -0.02]]);
  const el = kf(t, [[0, 0.16], [2.4, 0.34], [5.0, 0.62], [dur, 0.86]]);
  const r = kf(t, [[0, 6.9], [0.35, 6.6], [2.4, 6.7], [5.0, 6.8], [dur, 6.4]]);
  const shake = 0.02 * strike + 0.004 * storm;

  return (
    <HalfBrainStage
      camera={cam(landscape, [kf(t, [[0, 0.1], [2.4, 0], [5, -0.06]]) + shake * Math.sin(t * 71), -0.1 + shake * Math.cos(t * 83), 0], r, az, el, 30, shake * Math.sin(t * 57))}
      bloom={0.6 + 0.35 * strike}
      exposure={1.02 + 0.15 * strike}
      haze={0.1 + 0.2 * storm}
      hazeColor={storm > 0.02 ? '#B02408' : '#9A4A12'}
      hazePos={[0.42, 0.56]}
    >
      <Hindbrain look={{ vein: 0.06, dim: 0.75 - 0.4 * calm, fade: 1 - fluid }} />
      <Hemisphere side={1} look={{ vein: 0.15 + 0.55 * calm, inner: 1.1 * calm, dim: 0.62 + 0.38 * calm }} />
      <Hemisphere side={-1} look={{ storm, dissolve, vein: 0.05, dim: 0.95 }} />
      <Arcs side={-1} spread={spreadOut} gain={storm * 1.7} />
      <Shatter side={-1} age={t - c.remove - 0.1} span={1.8} power={0.62} linger={2.0} size={0.013} gain={1.0} focus={r} />
      {/* The empty half: nothing but clear, slowly rippling fluid */}
      <FluidHull side={-1} gain={fluid} />
      <Motes gain={0.35 + 0.5 * calm} focus={r} />
    </HalfBrainStage>
  );
};

// ---------------------------------------------------------------------------
// 3. Caltech fMRI: ring sweep, slices, six participants
// ---------------------------------------------------------------------------
const SLICE_Z = [0.56, 0.36, 0.16, -0.04, -0.24, -0.44, -0.62];
const SIX: Vec3[] = [
  [-0.45, 0.98, 0], [0.45, 0.98, 0],
  [-0.45, 0.18, 0], [0.45, 0.18, 0],
  [-0.45, -0.62, 0], [0.45, -0.62, 0],
];

export const HalfBrainCaltechScan: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur, landscape } = useClock(sceneFrames);
  const c = CUES.scan;
  const toFan = easeInOutCubic(range(t, c.year - 0.35, c.year + 0.75));
  const toSix = easeInOutSine(range(t, c.six - 0.35, c.six + 0.35));

  // Act A + B: single hemisphere, then its slices fanned out
  if (toSix < 0.5) {
    const ringIn = easeOutCubic(range(t, c.ring - 0.15, c.ring + 0.55));
    const ringZ = kf(t, [[c.ring, 1.25], [c.slice, SLICE_Z[2]], [c.slice + 0.35, SLICE_Z[2] - 0.02], [4.9, -1.1]]);
    const az = kf(t, [[0, 1.05], [2.4, 0.8], [5.0, 0.62], [6.6, 0.4], [c.six, 0.12]]);
    const el = kf(t, [[0, 0.1], [2.4, 0.26], [5.0, 0.3], [6.6, 0.12], [c.six, 0.05]]);
    const r = kf(t, [[0, 6.8], [2.4, 6.5], [5.0, 6.9], [6.6, 6.9], [c.six, 6.3]]);
    return (
      <HalfBrainStage
        camera={cam(landscape, [0.26 * (1 - toFan) - 0.06 * toFan, -0.1, 0], r, az, el)}
        bloom={0.6 + 0.3 * hit(t, c.slice, 5)}
        exposure={1.05}
        haze={0.09}
        hazeColor={toFan > 0.5 ? '#14463C' : '#9A4A12'}
      >
        <Hemisphere
          side={1}
          look={{
            scan: ringIn * (1 - range(t, 4.7, 5.1)),
            scanZ: ringZ,
            vein: 0.3,
            glass: 0.55 * range(t, c.ring + 0.3, c.slice) + 0.35 * range(t, c.slice, 4.6),
            fade: 1 - toFan,
          }}
        />
        {t < c.year ? <Hindbrain look={{ vein: 0.08, dim: 0.6, fade: 1 - range(t, c.slice - 0.6, c.slice + 0.2) }} /> : null}
        <ScannerRing z={ringZ} x={0.2} radius={0.92} fade={ringIn * (1 - range(t, 4.7, 5.3))} />
        {SLICE_Z.map((z, i) => {
          // The ring reveals each slice as it passes; slice 2 is the one that clicks into place
          const at = i <= 2 ? c.slice - (2 - i) * 0.42 : c.slice + 0.45 + (i - 2) * 0.52;
          const on = easeOutCubic(range(t, at, at + 0.22));
          const k = i - 3;
          const wave = Math.sin(t * 1.6 - i * 0.7);
          const fan: Vec3 = [k * 0.1, 0.1 + k * 0.2 + 0.012 * wave, -k * 0.3];
          const focusSlice = clamp01(1 - Math.abs((t - c.year - 0.7) / 0.42 - i));
          return (
            <BrainSlice
              key={z}
              side={1}
              cut={z}
              position={[fan[0] * toFan - 0.24 * toFan, fan[1] * toFan, z * (1 - toFan) + fan[2] * toFan]}
              scale={1 - 0.16 * toFan + 0.06 * focusSlice * toFan}
              opacity={on * (0.8 + 0.2 * toFan)}
              flash={hit(t, at, 4) * (i === 2 ? 1.6 : 0.8) + 0.55 * focusSlice * toFan}
            />
          );
        })}
        {/* Telemetry */}
        <TelemetryArc radius={1.08} from={t * 0.03} sweep={0.66 * ringIn} ticks={90} gain={0.5 * ringIn * (1 - toFan)} tint={TEAL} position={[0.2, 0.05, ringZ]} width={0.03} />
        <TelemetryArc radius={1.17} from={0.4 - t * 0.05} sweep={0.42 * ringIn} gain={0.8 * ringIn * (1 - toFan)} tint={GOLD} position={[0.2, 0.05, ringZ]} />
        <TelemetryArc radius={0.86} from={0.1 + t * 0.04} sweep={0.7 * toFan} ticks={72} gain={0.4 * toFan} tint={TEAL} position={[0, 0.05, 0]} width={0.026} />
        <TelemetryArc radius={0.94} from={0.7 - t * 0.06} sweep={0.4 * toFan} gain={0.7 * toFan} tint={GOLD} position={[0, 0.05, 0]} />
        <Motes gain={0.45} focus={r} />
      </HalfBrainStage>
    );
  }

  // Act C: six participants light up one by one, then the scanner passes over all of them
  const u = t - c.six;
  const sweepZ = kf(t, [[c.six + 1.9, 1.6], [dur, -1.7]]);
  const cols = landscape ? 3 : 2;
  const cells: Vec3[] = landscape
    ? SIX.map((_, i) => [(1 - (i % 3)) * 1.15, i < 3 ? 0.5 : -0.5, 0] as Vec3)
    : SIX;
  return (
    <HalfBrainStage camera={cam(landscape, [0, -0.06, 0], kf(t, [[c.six, 7.0], [dur, 6.4]]), 0, kf(t, [[c.six, 0.02], [dur, 0.1]]))} bloom={0.6} haze={0.1}>
      {cells.map((p, i) => {
        const at = c.six + 0.1 + i * 0.24;
        const on = easeOutCubic(range(t, at, at + 0.3));
        const pop = hit(t, at + 0.05, 4);
        const row = Math.floor(i / cols);
        const sweep = hit(t, c.six + 2.0 + row * 0.35, 1.6);
        const spin = 0.55 + 0.32 * u + i * 0.12;
        return (
          <group key={i} position={p} scale={0.4 * (0.9 + 0.1 * on)}>
            <group rotation={[0.12, spin, 0]}>
              <group position={[-0.28, -0.03, 0]}>
                <Hemisphere small side={1} look={{ dim: 0.1 + 0.9 * on, vein: 0.35 * on + 1.4 * sweep, inner: 1.0 * on, scan: on * range(t, c.six + 1.9, c.six + 2.1), scanZ: sweepZ }} />
              </group>
            </group>
            <TelemetryArc radius={0.9} width={0.02} from={0.05 * i + t * 0.05} sweep={0.8 * on} ticks={48} gain={0.35 * on + pop} tint={TEAL} rotation={[Math.PI / 2 - 0.35, 0, 0]} position={[0, -0.42, 0]} />
          </group>
        );
      })}
      <Motes gain={0.4} focus={6} />
    </HalfBrainStage>
  );
};

// ---------------------------------------------------------------------------
// 4. Inside the hemisphere: liquid-gold bridges grow and lock
// ---------------------------------------------------------------------------
export const HalfBrainGoldenRewire: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur, landscape } = useClock(sceneFrames);
  const c = CUES.rewire;
  const lockFlash = c.locks.reduce((s, l) => s + hit(t, l, 6), 0);
  const out = easeInOutCubic(range(t, c.reveal - 0.4, c.reveal + 1.5));
  const inn = easeInOutCubic(range(t, 0, 1.0));
  // Drift through the white matter, then pull straight back out to the whole hemisphere
  const inside: Vec3 = [
    0.24 + 0.05 * Math.sin(t * 0.42),
    0.02 + 0.05 * Math.sin(t * 0.31 + 1),
    kf(t, [[0, 2.5], [1.0, 1.22], [c.cascade, 0.95], [c.reveal, 0.86]]),
  ];
  const look: Vec3 = [0.3, 0.03 + 0.03 * Math.sin(t * 0.5), -0.5];
  const far = cam(landscape, [0.27, -0.1, 0], 6.7, kf(t, [[c.reveal, 0.5], [dur, 1.15]]), 0.2);
  const mix = (a: number, b: number) => a + (b - a) * out;
  const camera: CameraState = {
    position: [mix(inside[0], far.position[0]), mix(inside[1], far.position[1]), mix(inside[2], far.position[2])],
    target: [mix(look[0], far.target[0]), mix(look[1], far.target[1]), mix(look[2], far.target[2])],
    fov: mix(landscape ? 44 : 58, 30),
    roll: 0.12 * Math.sin(t * 0.33) * (1 - out),
  };
  const wave = t - c.links;

  return (
    <HalfBrainStage camera={camera} bloom={0.55 + 0.25 * lockFlash} exposure={1 + 0.1 * lockFlash} haze={0.16 + 0.1 * lockFlash} hazePos={[0.5, 0.52]} vignette={0.75} floor={0.88}>
      <Hemisphere
        side={1}
        look={{
          glass: 1 - 0.18 * out,
          vein: 0.25 + 0.3 * out + 0.25 * lockFlash,
          dim: 0.5 + 0.5 * Math.max(out, 1 - inn),
          wave: wave * 1.0,
          waveAmp: wave > 0 ? 1.6 * hit(t, c.links, 1.0) : 0,
        }}
      />
      <Bridges spec={NET_HERO} clock={t} thick={1 - 0.25 * out} gain={0.9} nodeSize={0.07} />
      <Bridges spec={NET_CASCADE} clock={t} gain={0.55 + 0.3 * out} nodeSize={0.045} />
      {out > 0 ? <Bridges spec={NET_FULL} clock={(t - c.reveal + 0.4) * 1.4} gain={0.9 * out} nodeSize={0.045} /> : null}
      <Motes count={380} size={0.007} gain={0.55} focus={1.2} dof={0.9} seed={88} />
    </HalfBrainStage>
  );
};

// ---------------------------------------------------------------------------
// 5. Whole brain (dim, sparse) vs half brain (blazing, dense)
// ---------------------------------------------------------------------------
export const HalfBrainStrongerCompare: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur, landscape } = useClock(sceneFrames);
  const c = CUES.compare;
  const ignite = easeOutCubic(range(t, c.ignite, c.ignite + 0.9));
  const flash = hit(t, c.ignite, 3.5);
  const lean = kf(t, [[c.ignite, 0], [c.stronger, 1], [c.both, 0.75], [dur, 0]]);
  // Viewed from behind, so world +x is screen left
  const whole: Vec3 = landscape ? [0.95, 0, 0] : [0.34, 0.72, 0.25];
  const half: Vec3 = landscape ? [-0.72, 0, 0] : [-0.2, -0.36, -0.2];
  const target: Vec3 = [half[0] * 0.1 * lean, 0.02 + half[1] * 0.45 * lean, 0];
  const r = kf(t, [[0, 6.9], [c.ignite, 6.5], [c.stronger, 5.8], [c.both, 6.1], [dur, 6.7]]);
  const spin = 0.24 * Math.sin(t * 0.5);
  const wave = t - c.stronger;

  return (
    <HalfBrainStage
      camera={cam(landscape, target, r, Math.PI, kf(t, [[0, 0.42], [dur, 0.56]]))}
      bloom={0.55 + 0.3 * flash + 0.05 * ignite}
      exposure={1 + 0.3 * flash}
      haze={0.06 + 0.14 * ignite}
      hazePos={landscape ? [0.7, 0.5] : [0.62, 0.4]}
    >
      <group position={whole} rotation={[0, spin + 0.1, 0]} scale={landscape ? 0.8 : 0.6}>
        <Hindbrain look={{ dim: 0.28 }} />
        <Hemisphere side={1} look={{ glass: 0.9, dim: 0.62 - 0.14 * ignite }} />
        <Hemisphere side={-1} look={{ glass: 0.9, dim: 0.62 - 0.14 * ignite }} />
        <Bridges spec={NET_SPARSE_L} clock={t + 0.2} gain={0.62} flow={0.3} nodeSize={0.035} tint="#C9A45C" />
        <Bridges spec={NET_SPARSE_R} clock={t + 0.2} gain={0.62} flow={0.3} nodeSize={0.035} tint="#C9A45C" />
      </group>
      <group position={half} rotation={[0, spin - 0.35, 0]} scale={landscape ? 1.0 : 0.88}>
        <group position={[-0.3, 0, 0]}>
          <Hemisphere
            side={1}
            look={{
              glass: 0.86,
              dim: 0.4 + 0.75 * ignite,
              vein: 0.05 + 0.4 * ignite + flash,
              inner: 0.2 + 0.5 * ignite,
              wave: wave * 0.9,
              waveAmp: wave > 0 ? 1.6 * hit(t, c.stronger, 1.1) : 0,
            }}
          />
          <Bridges spec={NET_FULL} clock={(t - c.ignite + 0.15) * 1.5} thick={1.1} gain={0.95 + 0.3 * lean} flow={1.3} nodeSize={0.05} />
          <Shatter side={1} age={0} hollow={0.35 * ignite} gain={0.35 * ignite} size={0.01} focus={r} />
        </group>
      </group>
      <Motes gain={0.4 + 0.3 * ignite} focus={r} />
    </HalfBrainStage>
  );
};

// ---------------------------------------------------------------------------
// 6. Wonder: rising orbit around the radiant half
// ---------------------------------------------------------------------------
export const HalfBrainWonderEnding: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur, landscape } = useClock(sceneFrames);
  const c = CUES.ending;
  const az = Math.PI + interpolate(t, [0, dur], [2.15, 0.35], { extrapolateRight: 'clamp' });
  const el = kf(t, [[0, -0.22], [dur, 0.62]]);
  const r = kf(t, [[0, 6.6], [2.4, 6.9], [c.question, 6.6], [dur, 6.0]]);
  const w1 = t - c.resilient;
  const w2 = t - c.question;
  const useSecond = w2 > 0;
  return (
    <HalfBrainStage camera={cam(landscape, [0.25, -0.1, 0], r, az, el)} bloom={0.6} exposure={1.05} haze={kf(t, [[0, 0.12], [dur, 0.2]])}>
      <Hemisphere
        side={1}
        look={{
          glass: kf(t, [[0, 0.5], [2.4, 0.8], [dur, 0.72]]),
          vein: 0.5,
          inner: 1.0,
          gilt: kf(t, [[0, 0], [dur, 0.18]]),
          wave: (useSecond ? w2 : w1) * 0.75,
          waveAmp: useSecond ? 1.5 * hit(t, c.question, 0.8) : w1 > 0 ? 1.5 * hit(t, c.resilient, 0.8) : 0,
        }}
      />
      <Bridges spec={NET_FULL} clock={t + 4} gain={0.9} flow={0.9} nodeSize={0.045} />
      <Motes count={520} size={0.018} gain={1.0} focus={r} dof={0.8} seed={6} />
    </HalfBrainStage>
  );
};
