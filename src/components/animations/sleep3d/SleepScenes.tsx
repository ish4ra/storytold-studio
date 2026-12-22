/**
 * StoryTold sleep3d — "What Actually Happens Inside Your Brain During Sleep Paralysis"
 * Six pure @remotion/three scenes. Midnight Neuroscience Thriller art direction:
 * pitch-black #05050A void, translucent particle brain + spinal cord, ice-blue #60A5FA
 * neural light vs. crimson #EF4444 REM-atonia lock. Everything is a pure function of
 * the Remotion frame (no useFrame / Math.random) so renders stay deterministic.
 */
import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { getBrainCloud, getNeuralGraph, getStarField, makeRng } from '../brain3d/brainData';
import {
  Brain3DStage,
  CameraState,
  clamp01,
  easeInOutCubic,
  easeInOutSine,
  easeOutCubic,
  Filaments,
  GlowOrb,
  GlowPoints,
  GlowPointsUniforms,
  GlowRibbon,
  lerp,
  orbit,
  range,
  Vec3,
} from '../brain3d/Brain3DStage';
import { FxPoints } from './FxPoints';
import {
  AMBER,
  CORD_CURVE_A,
  CORD_CURVE_F,
  CORD_LEN,
  CORD_POSITION,
  CORD_ROTATION,
  CRIMSON,
  CRIMSON_DEEP,
  DREAM_CYAN,
  getAurora,
  getBarrier,
  getCascade,
  getCordCloud,
  getHazeDisc,
  getSilhouette,
  getSmoke,
  ICE,
  ICE_HOT,
  LOCK_POINT,
  NOIR_HAZE,
  ringPath,
  ROOT_S,
  rootPath,
  SLEEP_ANCHORS,
  VIOLET,
  VOID,
} from './sleepData';
import {
  AURORA_VERT,
  CASCADE_VERT,
  FIGURE_VERT,
  FX_DARK_FRAG,
  FX_GLOW_FRAG,
  HAZE_VERT,
  SHATTER_VERT,
  SMOKE_VERT,
} from './sleepShaders';

interface SleepSceneProps {
  sceneFrames: number;
}

function useClock(sceneFrames: number) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return { t: frame / fps, p: clamp01(frame / Math.max(1, sceneFrames)), dur: sceneFrames / fps };
}

export function mixHex(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const k = clamp01(t);
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * k).toString(16).padStart(2, '0')).join('');
}

/** Deterministic electric flicker (0 or 1) */
const flick = (t: number, rate: number, thresh = 0.35) => (Math.sin(t * rate) * Math.sin(t * rate * 0.31 + 1.7) > thresh ? 1 : 0);

// ===========================================================================
// Shared building blocks
// ===========================================================================
export const NoirStage: React.FC<{
  camera: CameraState;
  nebula?: number;
  wash?: [string, number];
  haze?: [string, string, string];
  children: React.ReactNode;
}> = ({ camera, nebula = 0.45, wash, haze = NOIR_HAZE, children }) => (
  <Brain3DStage camera={camera} nebula={nebula} wash={wash} bg={VOID} hazeColors={haze}>
    {children}
  </Brain3DStage>
);

export const NoirStars: React.FC<{ brightness?: number; focus?: number }> = ({ brightness = 0.4, focus = 5 }) => {
  const far = getStarField(2000, 18, 70, 7);
  const near = getStarField(220, 3.5, 12, 11);
  return (
    <>
      <GlowPoints
        positions={far.positions}
        rand={far.rand}
        uniforms={{ size: 0.07, base: brightness * 1.4, goldMix: 0.12, twinkle: 0.65, drift: 0, cyan: '#C7DBFF', gold: '#FCA5A5' }}
      />
      <GlowPoints
        positions={near.positions}
        rand={near.rand}
        uniforms={{ size: 0.02, base: brightness * 0.6, goldMix: 0.2, twinkle: 0.4, drift: 0.02, focus, dof: 0.35, cyan: ICE, gold: CRIMSON }}
      />
    </>
  );
};

/** Translucent particle brain: cortex/cerebellum/haze and the brainstem as separately lit layers */
export const SleepBrain: React.FC<{
  cortex: GlowPointsUniforms;
  stem: GlowPointsUniforms;
}> = ({ cortex, stem }) => {
  const cloud = getBrainCloud();
  return (
    <>
      <GlowPoints
        positions={cloud.positions}
        rand={cloud.rand}
        region={cloud.region}
        uniforms={{ size: 0.015, cyan: ICE, gold: CRIMSON, regionGain: [1, 0.8, 0, 0.35], ...cortex }}
      />
      <GlowPoints
        positions={cloud.positions}
        rand={cloud.rand}
        region={cloud.region}
        uniforms={{ size: 0.017, cyan: CRIMSON, gold: AMBER, regionGain: [0, 0, 1, 0], twinkle: 0.2, ...stem }}
      />
    </>
  );
};

/** Spinal cord point cloud (cord-local frame: waveZ = -s * CORD_LEN travels down the cord) */
export const SpinalCord: React.FC<{ uniforms: GlowPointsUniforms }> = ({ uniforms }) => {
  const cord = getCordCloud();
  return (
    <GlowPoints
      positions={cord.positions}
      rand={cord.rand}
      region={cord.region}
      position={CORD_POSITION}
      rotation={CORD_ROTATION}
      uniforms={{ size: 0.014, cyan: CRIMSON, gold: ICE, regionGain: [1, 0.3, 0.8, 1.2], twinkle: 0.15, drift: 0.002, ...uniforms }}
    />
  );
};

/** Motor nerve pathways leaving the cord; state(k) => [color, opacity, reach] */
export const MotorRoots: React.FC<{ state: (k: number, s: number) => [string, number, number] }> = ({ state }) => (
  <>
    {ROOT_S.map((s, k) => {
      const [color, opacity, reach] = state(k, s);
      if (opacity < 0.01 || reach < 0.05) return null;
      return [1, -1].map((side) => (
        <GlowRibbon key={`${k}-${side}`} points={rootPath(k, side, reach)} color={color} radius={0.0045} opacity={opacity} halo={0.8} />
      ));
    })}
  </>
);

export const NeurotransmitterCascade: React.FC<{ front: number; opacity: number; speed?: number }> = ({
  front,
  opacity,
  speed = 0.16,
}) => {
  const c = getCascade();
  return (
    <FxPoints
      positions={c.positions}
      attributes={{ aRand: c.aRand, aPhase: c.aPhase, aAng: c.aAng, aRad: c.aRad }}
      vertexShader={CASCADE_VERT}
      fragmentShader={FX_GLOW_FRAG}
      position={CORD_POSITION}
      rotation={CORD_ROTATION}
      uniforms={{
        uSize: 0.016,
        uOpacity: opacity,
        uSpeed: speed,
        uLen: CORD_LEN,
        uCurveA: CORD_CURVE_A,
        uCurveF: CORD_CURVE_F,
        uFront: front,
        uSpread: 1,
        uColA: CRIMSON,
        uColB: AMBER,
      }}
    />
  );
};

/** The REM-atonia "lock": crimson hex lattice disc + rings at the brainstem/cord junction */
export const LockBarrier: React.FC<{
  pulse: number;
  opacity: number;
  shatter?: number;
  cool?: number;
  fade?: number;
  t: number;
  rings?: number;
}> = ({ pulse, opacity, shatter = 0, cool = 0, fade = 0, t, rings = 1 }) => {
  const b = getBarrier();
  const ringCol = mixHex(CRIMSON, ICE, cool);
  return (
    <>
      <FxPoints
        positions={b.positions}
        attributes={{ aRand: b.aRand, aVel: b.aVel }}
        vertexShader={SHATTER_VERT}
        fragmentShader={FX_GLOW_FRAG}
        position={LOCK_POINT}
        uniforms={{
          uSize: 0.014,
          uOpacity: opacity,
          uShatter: shatter,
          uCool: cool,
          uPulse: pulse,
          uFade: fade,
          uColA: CRIMSON,
          uColB: ICE,
        }}
      />
      {rings > 0.01 ? (
        <>
          <GlowRibbon
            points={ringPath(LOCK_POINT, 0.43 + 0.02 * pulse, 90, 0.008 * pulse, t)}
            color={ringCol}
            radius={0.006 + 0.004 * pulse}
            opacity={rings * opacity * (0.55 + 0.45 * pulse)}
          />
          <GlowRibbon
            points={ringPath(LOCK_POINT, 0.24, 72, 0.006 * pulse, t + 1.3)}
            color={ringCol}
            radius={0.004}
            opacity={rings * opacity * (0.35 + 0.4 * pulse)}
          />
        </>
      ) : null}
      <GlowOrb position={LOCK_POINT} color={ringCol} radius={0.03 + 0.02 * pulse} coreOpacity={0.08} intensity={rings * opacity * (0.35 + 0.65 * pulse)} />
    </>
  );
};

// ===========================================================================
// 1. sleep3d-hook-awakening — cortex snaps awake (ice-blue), cord freezes crimson
// ===========================================================================
export const Sleep3DHookAwakening: React.FC<SleepSceneProps> = ({ sceneFrames }) => {
  const { t, p } = useClock(sceneFrames);
  const graph = getNeuralGraph();
  const push = easeInOutSine(p);
  const radius = lerp(6.7, 5.5, push);
  const az = lerp(0.82, 1.08, push);
  const camera: CameraState = {
    position: orbit([0, -0.55, -0.1], radius, az, lerp(0.16, 0.1, push)),
    target: [0, lerp(-0.95, -0.8, push), -0.15],
    fov: 40,
  };

  const awake = easeOutCubic(range(t, 0.45, 0.8));
  const flash = Math.exp(-Math.pow((t - 0.55) / 0.12, 2));
  const crackle = 0.18 * awake * flick(t, 37);
  const frozen = easeOutCubic(range(t, 0.5, 1.3));
  const sweep = range(t, 0.5, 1.9);

  return (
    <NoirStage camera={camera} nebula={0.35 + 0.25 * awake} wash={['rgba(96,165,250,0.6)', 0.35 * flash]}>
      <NoirStars brightness={0.35} focus={radius} />
      <SleepBrain
        cortex={{
          base: 0.28 + 0.62 * awake + crackle,
          cyan: mixHex('#3B4A6B', ICE, awake),
          waveZ: lerp(1.3, -1.3, sweep),
          waveWidth: 0.22,
          waveAmp: 1.1 * awake * (sweep < 1 ? 1 : 0),
          gold: ICE_HOT,
          twinkle: 0.45,
          focus: radius,
          dof: 0.45,
        }}
        stem={{ base: 0.25 + 0.85 * frozen, twinkle: 0.25 * (1 - frozen), drift: 0.004 * (1 - frozen) }}
      />
      <Filaments
        positions={graph.edgePositions}
        t={graph.edgeT}
        seed={graph.edgeSeed}
        uniforms={{
          ignite: easeOutCubic(range(t, 0.45, 1.4)),
          burst: 0.8 + 0.6 * flash,
          baseGlow: 0.1 + 0.12 * awake,
          pulseSpeed: 0.9,
          goldBias: 0.12,
          cyan: ICE,
          gold: ICE_HOT,
          opacity: 0.75,
          focus: radius,
          dof: 0.4,
        }}
      />
      <SpinalCord
        uniforms={{
          base: 0.3 + 0.85 * frozen,
          cyan: mixHex('#4B2A3A', CRIMSON, frozen),
          twinkle: 0.3 * (1 - frozen),
          drift: 0.003 * (1 - frozen),
          focus: radius,
          dof: 0.35,
        }}
      />
      <MotorRoots state={() => [CRIMSON_DEEP, 0.15 + 0.35 * frozen, 1]} />
      <LockBarrier t={t} pulse={0.4 * frozen + 0.3 * flash} opacity={0.75 * frozen} rings={frozen} />
    </NoirStage>
  );
};

// ===========================================================================
// 2. sleep3d-rem-dreams — gliding through violet/cyan REM aurora over the cortex
// ===========================================================================
export const Sleep3DRemDreams: React.FC<SleepSceneProps> = ({ sceneFrames }) => {
  const { t, p } = useClock(sceneFrames);
  const glide = easeInOutSine(p);
  const radius = lerp(4.4, 3.5, glide);
  const camera: CameraState = {
    position: orbit([0, 0.1, 0], radius, lerp(0.75, -0.45, glide), lerp(0.88, 0.62, glide)),
    target: [0, lerp(0.0, 0.1, glide), lerp(0.1, -0.12, glide)],
    fov: 46,
    roll: lerp(-0.06, 0.08, glide),
  };
  const aurora = getAurora();
  const dreamMix = 0.5 + 0.35 * Math.sin(t * 1.3);
  const wavePeriod = 2.3;
  const wp = (t % wavePeriod) / wavePeriod;
  const rippleR = ((t % 1.6) / 1.6) * 1.5;

  return (
    <NoirStage camera={camera} nebula={0.65} haze={['34,211,238', '168,85,247', '49,46,129']}>
      <NoirStars brightness={0.3} focus={radius} />
      <SleepBrain
        cortex={{
          base: 0.55,
          cyan: DREAM_CYAN,
          gold: VIOLET,
          goldMix: dreamMix,
          waveZ: lerp(1.3, -1.3, wp),
          waveWidth: 0.25,
          waveAmp: 0.9,
          rippleCenter: SLEEP_ANCHORS.thalamus,
          rippleR,
          rippleWidth: 0.12,
          rippleAmp: 0.35 * (1 - (t % 1.6) / 1.6),
          twinkle: 0.5,
          focus: radius * 0.92,
          dof: 0.6,
          drift: 0.006,
        }}
        stem={{ base: 0.22, cyan: CRIMSON_DEEP }}
      />
      <FxPoints
        positions={aurora.positions}
        attributes={{ aRand: aurora.aRand }}
        vertexShader={AURORA_VERT}
        fragmentShader={FX_GLOW_FRAG}
        uniforms={{
          uSize: 0.018,
          uOpacity: 1.25,
          uReveal: lerp(0, 1.6, easeOutCubic(range(t, 0, 2.2))),
          uColTop: VIOLET,
          uColBottom: DREAM_CYAN,
        }}
      />
      <SpinalCord uniforms={{ base: 0.35, cyan: CRIMSON_DEEP }} />
    </NoirStage>
  );
};

// ===========================================================================
// 3. sleep3d-paralysis-switch — GABA/glycine cascade locks the motor pathways
// ===========================================================================
export const Sleep3DParalysisSwitch: React.FC<SleepSceneProps> = ({ sceneFrames }) => {
  const { t, p, dur } = useClock(sceneFrames);
  const dive = easeInOutCubic(range(p, 0, 0.42));
  const follow = easeInOutSine(range(p, 0.38, 1));
  const front = easeInOutSine(range(t, 1.0, Math.max(3, dur * 0.78)));
  const radius = lerp(4.6, 1.45, dive) + 0.75 * follow;
  const az = lerp(1.3, 0.95, dive) + 0.25 * follow;
  const target: Vec3 = [
    0,
    lerp(lerp(-0.45, -0.85, dive), -0.92 - 1.1 * front, follow),
    lerp(-0.2, -0.31, dive) - 0.06 * follow,
  ];
  const camera: CameraState = {
    position: orbit(target, radius, az, lerp(0.22, 0.12, dive) + 0.1 * follow),
    target,
    fov: 42,
  };
  // Heartbeat pulse in the brainstem (synced with the heartbeat SFX at 0.3s)
  const beat = (tt: number) => Math.exp(-Math.pow(((tt - 0.32) % 0.95) / 0.09, 2));
  const pulse = t > 0.25 ? beat(t) : 0;
  const release = easeOutCubic(range(t, 0.6, 1.6));

  return (
    <NoirStage camera={camera} nebula={0.4} wash={['rgba(239,68,68,0.45)', 0.08 + 0.1 * pulse]}>
      <NoirStars brightness={0.28} focus={radius} />
      <SleepBrain
        cortex={{ base: 0.42, cyan: '#6D8FD8', goldMix: 0, twinkle: 0.4, focus: radius, dof: 0.7 }}
        stem={{
          base: 0.6 + 0.5 * pulse + 0.3 * release,
          cyan: mixHex(AMBER, CRIMSON, 0.45),
          hotPos: SLEEP_ANCHORS.pons,
          hotRadius: 0.22,
          hotAmp: 0.6 + 0.6 * pulse,
          gold: AMBER,
          focus: radius,
          dof: 0.6,
        }}
      />
      <SpinalCord
        uniforms={{
          base: lerp(0.75, 0.38, front),
          cyan: mixHex(ICE, '#9F1D2B', clamp01(front * 1.15)),
          gold: CRIMSON,
          waveZ: -front * CORD_LEN,
          waveWidth: 0.12,
          waveAmp: 1.1 * (front > 0.001 && front < 0.999 ? 1 : 0),
          twinkle: lerp(0.45, 0.02, front),
          drift: lerp(0.004, 0, front),
          focus: radius,
          dof: 0.6,
        }}
      />
      <MotorRoots
        state={(k, s) => {
          const locked = easeOutCubic(range(front, s - 0.03, s + 0.07));
          const live = 0.8 + 0.2 * Math.sin(t * 6 + k * 1.7);
          return [mixHex(ICE, CRIMSON_DEEP, locked), lerp(0.85 * live, 0.2, locked), 1];
        }}
      />
      {ROOT_S.map((s, k) => {
        const snap = Math.exp(-Math.max(0, (front - s) * 18)) * (front > s ? 1 : 0);
        return snap > 0.02 ? (
          <GlowOrb
            key={k}
            position={[0, -0.95 - s * CORD_LEN, -0.32 - CORD_CURVE_A * Math.sin(s * CORD_CURVE_F)]}
            color={CRIMSON}
            radius={0.045}
            coreOpacity={0.4}
            intensity={snap}
          />
        ) : null;
      })}
      <NeurotransmitterCascade front={Math.min(1, front + 0.05)} opacity={release} />
      <GlowOrb position={SLEEP_ANCHORS.pons} color={AMBER} radius={0.04 + 0.02 * pulse} coreOpacity={0.35} intensity={0.5 + 0.5 * pulse} />
    </NoirStage>
  );
};

// ===========================================================================
// 4. sleep3d-glitch-awake (TENSION CLIMAX) — awake cortex fires into the locked barrier
// ===========================================================================
const BOLT_ORIGINS: Vec3[] = (() => {
  const g = getNeuralGraph();
  const rng = makeRng(4444);
  const out: Vec3[] = [];
  let guard = 0;
  while (out.length < 14 && guard < 5000) {
    guard++;
    const i = Math.floor(rng() * g.nodeCount);
    const y = g.nodes[i * 3 + 1];
    if (y < 0.3) continue;
    out.push([g.nodes[i * 3], y, g.nodes[i * 3 + 2]]);
  }
  return out;
})();

function boltPath(origin: Vec3, head: number, k: number): Vec3[] {
  const via1: Vec3 = [origin[0] * 0.45, 0.05, origin[2] * 0.4 - 0.08];
  const via2: Vec3 = [0, -0.42, -0.24];
  const end: Vec3 = [0, LOCK_POINT[1] + 0.03, LOCK_POINT[2]];
  const ctrl = [origin, via1, via2, end];
  const pts: Vec3[] = [];
  const N = 34;
  const n = Math.max(2, Math.round(N * clamp01(head)));
  for (let i = 0; i <= n; i++) {
    const u = (i / N) * 3;
    const seg = Math.min(2, Math.floor(u));
    const f = u - seg;
    const a = ctrl[seg];
    const b = ctrl[seg + 1];
    const jag = 0.018 * Math.sin(i * 2.7 + k * 5.1) * (i % 2 ? 1 : -1);
    pts.push([lerp(a[0], b[0], f) + jag, lerp(a[1], b[1], f), lerp(a[2], b[2], f) + jag * 0.6]);
  }
  return pts;
}

export const Sleep3DGlitchAwake: React.FC<SleepSceneProps> = ({ sceneFrames }) => {
  const { t, p, dur } = useClock(sceneFrames);
  const graph = getNeuralGraph();
  const awake = easeOutCubic(range(t, 0.1, 0.9));
  // Distress volleys accelerate as panic builds
  const hits: number[] = [];
  for (let tt = 0.7, gap = 0.95; tt < dur - 0.4; tt += gap, gap = Math.max(0.42, gap * 0.9)) hits.push(tt);
  const TRAVEL = 0.3;
  let impact = 0;
  hits.forEach((h) => {
    const dt = t - (h + TRAVEL);
    if (dt >= 0) impact += Math.exp(-dt / 0.2);
  });
  impact = Math.min(1.6, impact);
  const pulseHz = lerp(1.6, 3.2, p);
  const cortexPulse = Math.pow(0.5 + 0.5 * Math.sin(t * Math.PI * 2 * pulseHz), 3);
  const shake = 0.028 * Math.min(1, impact);
  const az = lerp(0.95, 1.28, easeInOutSine(p));
  const radius = lerp(4.9, 4.1, easeInOutSine(p));
  const target: Vec3 = [Math.sin(t * 83) * shake, -0.42 + Math.sin(t * 61) * shake, -0.12];
  const camera: CameraState = {
    position: orbit([0, -0.35, -0.1], radius, az, 0.12),
    target,
    fov: 40,
    roll: Math.sin(t * 47) * shake * 0.6,
  };
  const lastHit = hits.filter((h) => t >= h + TRAVEL).pop();
  const rippleR = lastHit !== undefined ? (t - lastHit - TRAVEL) * 1.6 : 0;

  return (
    <NoirStage
      camera={camera}
      nebula={0.4 + 0.3 * cortexPulse}
      wash={['rgba(239,68,68,0.6)', 0.22 * Math.min(1, impact)]}
    >
      <NoirStars brightness={0.3} focus={radius} />
      <SleepBrain
        cortex={{
          base: 0.55 + 0.65 * awake * (0.55 + 0.45 * cortexPulse) + 0.15 * flick(t, 41),
          cyan: mixHex(ICE, ICE_HOT, 0.35 + 0.5 * cortexPulse),
          gold: '#FFFFFF',
          waveZ: 1.3 - 2.6 * ((t * pulseHz * 0.5) % 1),
          waveWidth: 0.18,
          waveAmp: 0.8 * awake,
          twinkle: 0.35,
          focus: radius,
          dof: 0.4,
        }}
        stem={{
          base: 0.55 + 0.6 * Math.min(1, impact),
          rippleCenter: LOCK_POINT,
          rippleR,
          rippleWidth: 0.1,
          rippleAmp: 1.2 * Math.exp(-rippleR),
          gold: '#FFD0D0',
          focus: radius,
          dof: 0.4,
        }}
      />
      <Filaments
        positions={graph.edgePositions}
        t={graph.edgeT}
        seed={graph.edgeSeed}
        uniforms={{
          ignite: awake,
          burst: 0.7 + 1.1 * cortexPulse,
          baseGlow: 0.14 + 0.2 * cortexPulse,
          pulseSpeed: 1.3,
          goldBias: 0.3,
          cyan: ICE,
          gold: '#FFFFFF',
          opacity: 0.85,
          focus: radius,
          dof: 0.4,
        }}
      />
      {hits.map((h, k) => {
        const head = range(t, h, h + TRAVEL);
        const fade = 1 - range(t, h + TRAVEL, h + TRAVEL + 0.45);
        if (head <= 0 || fade <= 0) return null;
        const pts = boltPath(BOLT_ORIGINS[k % BOLT_ORIGINS.length], head, k);
        return (
          <React.Fragment key={k}>
            <GlowRibbon points={pts} color={ICE_HOT} radius={0.0065} opacity={0.95 * fade} halo={1.2} />
            {head < 1 ? <GlowOrb position={pts[pts.length - 1]} color="#FFFFFF" radius={0.025} intensity={0.9} /> : null}
          </React.Fragment>
        );
      })}
      <LockBarrier t={t} pulse={0.35 + 0.65 * Math.min(1, impact)} opacity={1} />
      <GlowOrb position={LOCK_POINT} color="#FFE4E6" radius={0.05 + 0.05 * Math.min(1, impact)} coreOpacity={0.2} intensity={0.8 * Math.min(1, impact)} />
      <SpinalCord uniforms={{ base: 0.38, cyan: '#9F1D2B', twinkle: 0.02, drift: 0, focus: radius, dof: 0.35 }} />
      <MotorRoots state={() => [CRIMSON_DEEP, 0.18, 1]} />
    </NoirStage>
  );
};

// ===========================================================================
// 5. sleep3d-shadow-amygdala — fear center flares; shadow smoke + silhouette emerge
// ===========================================================================
// Final framing: brain lower-right, the tall figure looming behind-left (solved for a 9:16 frame)
const S5_CAM_END: Vec3 = [2.9, -0.55, 1.9];
const S5_TARGET_END: Vec3 = [-1.6, 0.45, -0.5];
const SIL_SCALE = 1.2;
const SIL_POSITION: Vec3 = [-2.95, 1.45, -0.38];
const SIL_YAW = 1.2;
const SIL_HAZE_POS: Vec3 = [-3.99, 1.62, -0.93];

export const Sleep3DShadowAmygdala: React.FC<SleepSceneProps> = ({ sceneFrames }) => {
  const { t, p } = useClock(sceneFrames);
  const amyg = SLEEP_ANCHORS.amygdalaL;
  const plunge = easeInOutCubic(range(p, 0, 0.4));
  const pull = easeInOutSine(range(p, 0.42, 1));
  // Phase 1: plunge into the left amygdala from the patient's left side
  const p1Target: Vec3 = [lerp(0, amyg[0], plunge), lerp(-0.3, amyg[1], plunge), lerp(0, amyg[2], plunge)];
  const p1Pos = orbit(p1Target, lerp(4.8, 1.0, plunge), lerp(1.75, 1.5, plunge), lerp(0.08, 0.04, plunge));
  // Phase 2: pull back and up to reveal what the fear center conjures in the dark
  const camPos: Vec3 = [0, 1, 2].map((i) => lerp(p1Pos[i], S5_CAM_END[i], pull)) as Vec3;
  const target: Vec3 = [0, 1, 2].map((i) => lerp(p1Target[i], S5_TARGET_END[i], pull)) as Vec3;
  const camera: CameraState = { position: camPos, target, fov: lerp(lerp(40, 50, plunge), 50, pull) };
  const radius = Math.hypot(camPos[0], camPos[1] + 0.2, camPos[2]);
  const beat = Math.pow(0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 1.9), 6);
  const flare = easeOutCubic(range(t, 0.4, 2.2));
  const fearAmp = flare * (1.4 + 0.9 * beat);
  const reveal = easeInOutSine(range(p, 0.3, 0.72));
  const smoke = getSmoke(16, 260, 1.1, 2.1, -1.5, 1.2, 5151);
  const darkSmoke = getSmoke(10, 220, 0.6, 1.9, -1.9, 1.2, 6161);
  const sil = getSilhouette();
  const haze = getHazeDisc(900, 2.3, 8181);

  return (
    <NoirStage camera={camera} nebula={0.3} wash={['rgba(239,68,68,0.55)', 0.16 * flare * (0.4 + 0.6 * beat)]}>
      {/* Backlight behind the figure (drawn first) */}
      <FxPoints
        positions={haze.positions}
        attributes={{ aRand: haze.aRand }}
        vertexShader={HAZE_VERT}
        fragmentShader={FX_GLOW_FRAG}
        position={SIL_HAZE_POS}
        rotation={[0, SIL_YAW, 0]}
        renderOrder={-3}
        uniforms={{ uSize: 0.34, uOpacity: 0.5 * reveal, uColA: '#991B1B', uColB: '#3B1D6E' }}
      />
      <FxPoints
        positions={darkSmoke.positions}
        attributes={{ aRand: darkSmoke.aRand }}
        vertexShader={SMOKE_VERT}
        fragmentShader={FX_DARK_FRAG}
        blend="normal"
        renderOrder={-2}
        uniforms={{
          uSize: 0.16,
          uOpacity: 0.55,
          uSwirl: 0.18,
          uReveal: reveal,
          uPull: 0,
          uCenter: [SIL_POSITION[0], SIL_POSITION[1] - 1.2, SIL_POSITION[2]],
          uColA: '#020205',
          uColB: '#07050C',
        }}
      />
      <FxPoints
        positions={sil.positions}
        attributes={{ aRand: sil.aRand, aRim: sil.aRim }}
        vertexShader={FIGURE_VERT}
        fragmentShader={FX_DARK_FRAG}
        blend="normal"
        renderOrder={-1}
        position={SIL_POSITION}
        rotation={[0, SIL_YAW, 0]}
        scale={SIL_SCALE}
        uniforms={{ uSize: 0.075, uOpacity: 1, uReveal: reveal * 1.8, uRimOnly: 0, uDrift: 0.012, uColA: '#020204', uColB: '#03030A' }}
      />
      <FxPoints
        positions={sil.positions}
        attributes={{ aRand: sil.aRand, aRim: sil.aRim }}
        vertexShader={FIGURE_VERT}
        fragmentShader={FX_GLOW_FRAG}
        position={SIL_POSITION}
        rotation={[0, SIL_YAW, 0]}
        scale={SIL_SCALE}
        uniforms={{ uSize: 0.018, uOpacity: 0.5 * reveal, uReveal: reveal * 1.8, uRimOnly: 1, uDrift: 0.012, uColA: ICE, uColB: '#93C5FD' }}
      />
      <FxPoints
        positions={smoke.positions}
        attributes={{ aRand: smoke.aRand }}
        vertexShader={SMOKE_VERT}
        fragmentShader={FX_GLOW_FRAG}
        uniforms={{
          uSize: 0.05,
          uOpacity: 0.22 * easeOutCubic(range(p, 0.2, 0.6)),
          uSwirl: 0.35,
          uReveal: easeOutCubic(range(p, 0.15, 0.7)),
          uPull: 0.3 * reveal,
          uCenter: [-0.5, -0.25, -0.1],
          uColA: '#5B1427',
          uColB: '#312E81',
        }}
      />
      <SleepBrain
        cortex={{
          base: 0.5,
          cyan: '#5B7FC4',
          gold: CRIMSON,
          hotPos: amyg,
          hotRadius: 0.2 + 0.12 * flare,
          hotAmp: fearAmp,
          twinkle: 0.45,
          focus: radius,
          dof: lerp(0.75, 0.25, pull),
        }}
        stem={{ base: 0.55, cyan: CRIMSON_DEEP, focus: radius, dof: 0.6 }}
      />
      <GlowOrb position={amyg} color={CRIMSON} radius={0.03 + 0.025 * beat * flare} coreOpacity={0.45} intensity={flare * (0.6 + 0.4 * beat)} />
      <GlowOrb position={SLEEP_ANCHORS.amygdalaR} color={CRIMSON} radius={0.025} coreOpacity={0.3} intensity={0.5 * flare * beat} />
      <SpinalCord uniforms={{ base: 0.3, cyan: '#9F1D2B', twinkle: 0.02, drift: 0, focus: radius, dof: 0.5 }} />
      <LockBarrier t={t} pulse={0.3 + 0.3 * beat} opacity={0.7} />
    </NoirStage>
  );
};

// ===========================================================================
// 6. sleep3d-release-ending — the lock shatters into blue sparks, calm returns
// ===========================================================================
export const Sleep3DReleaseEnding: React.FC<SleepSceneProps> = ({ sceneFrames }) => {
  const { t, p, dur } = useClock(sceneFrames);
  const back = easeInOutSine(p);
  const radius = lerp(2.4, 7.4, back);
  const target: Vec3 = [0, lerp(-1.0, -0.75, back), lerp(-0.3, -0.18, back)];
  const camera: CameraState = {
    position: orbit(target, radius, lerp(1.15, 0.85, back), lerp(0.5, 0.26, back)),
    target,
    fov: 40,
  };
  const SHATTER_AT = 0.45;
  const burst = Math.exp(-Math.pow((t - SHATTER_AT - 0.05) / 0.14, 2));
  const shatter = 2.3 * easeOutCubic(range(t, SHATTER_AT, SHATTER_AT + 2.6)) + 0.12 * Math.max(0, t - SHATTER_AT - 2.6);
  const cool = easeOutCubic(range(t, SHATTER_AT + 0.1, SHATTER_AT + 1.4));
  const fade = range(t, 2.4, Math.max(3, dur - 0.5));
  const flow = easeInOutSine(range(t, 0.9, Math.min(dur - 0.6, 4.6)));
  const calm = 0.5 + 0.5 * Math.sin(t * 1.1);

  return (
    <NoirStage camera={camera} nebula={0.4 + 0.15 * calm} wash={['rgba(147,197,253,0.6)', 0.3 * burst]}>
      <NoirStars brightness={lerp(0.25, 0.6, back)} focus={radius} />
      <SleepBrain
        cortex={{ base: 0.6 + 0.08 * calm, cyan: ICE, gold: ICE_HOT, twinkle: 0.3, focus: radius, dof: 0.3 }}
        stem={{ base: lerp(0.8, 0.45, cool), cyan: mixHex(CRIMSON, ICE, cool), focus: radius, dof: 0.3 }}
      />
      <SpinalCord
        uniforms={{
          base: lerp(0.4, 0.72, flow),
          cyan: mixHex('#9F1D2B', ICE, clamp01(flow * 1.2)),
          gold: ICE_HOT,
          waveZ: lerp(0.1, -CORD_LEN - 0.3, flow),
          waveWidth: 0.2,
          waveAmp: 0.9 * (flow > 0.001 && flow < 0.999 ? 1 : 0),
          twinkle: lerp(0.02, 0.35, flow),
          drift: lerp(0, 0.004, flow),
          focus: radius,
          dof: 0.3,
        }}
      />
      <MotorRoots
        state={(k, s) => {
          const lit = easeOutCubic(range(flow, s - 0.02, s + 0.12));
          return [mixHex(CRIMSON_DEEP, ICE, lit), lerp(0.18, 0.7, lit), 1];
        }}
      />
      <LockBarrier t={t} pulse={t < SHATTER_AT ? 0.35 + 0.25 * Math.sin(t * 20) : 0.4 * burst} opacity={1} shatter={shatter} cool={cool} fade={fade} rings={1 - range(t, SHATTER_AT, SHATTER_AT + 0.12)} />
      <GlowOrb position={LOCK_POINT} color="#E0F2FE" radius={0.04 + 0.08 * burst} coreOpacity={0.02} intensity={burst} />
    </NoirStage>
  );
};
