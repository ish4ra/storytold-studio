import React, { useMemo } from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import {
  ANCHORS,
  BRAIN_CYAN,
  BRAIN_GOLD,
  ecgShape,
  getBrainCloud,
  getNeuralGraph,
  getStarField,
} from './brainData';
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
} from './Brain3DStage';

interface Brain3DSceneProps {
  sceneFrames: number;
}

/** Per-scene clock: seconds since scene start + normalized progress */
function useClock(sceneFrames: number) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return { t: frame / fps, p: clamp01(frame / Math.max(1, sceneFrames)), fps, frame };
}

function mixHex(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const k = clamp01(t);
  return (
    '#' +
    pa
      .map((v, i) => Math.round(v + (pb[i] - v) * k).toString(16).padStart(2, '0'))
      .join('')
  );
}

const STAR_CYAN = '#CFE6FF';
const STAR_GOLD = '#FFE9B8';

/** Deep-space backdrop: far twinkling stars + sparse nearer dust for parallax */
const CosmicBackdrop: React.FC<{ brightness?: number; nearDust?: number; focus?: number }> = ({
  brightness = 0.55,
  nearDust = 0.35,
  focus = 3.5,
}) => {
  const far = getStarField(2400, 18, 70, 7);
  const near = getStarField(260, 3.5, 12, 11);
  return (
    <>
      <GlowPoints
        positions={far.positions}
        rand={far.rand}
        uniforms={{
          size: 0.075,
          base: brightness * 1.5,
          goldMix: 0.25,
          twinkle: 0.65,
          drift: 0,
          cyan: STAR_CYAN,
          gold: STAR_GOLD,
        }}
      />
      {nearDust > 0 ? (
        <GlowPoints
          positions={near.positions}
          rand={near.rand}
          uniforms={{
            size: 0.022,
            base: nearDust,
            goldMix: 0.4,
            twinkle: 0.4,
            drift: 0.02,
            focus,
            dof: 0.35,
            cyan: BRAIN_CYAN,
            gold: BRAIN_GOLD,
          }}
        />
      ) : null}
    </>
  );
};

/** The translucent crystalline brain point-cloud */
const BrainCloud: React.FC<{ uniforms: GlowPointsUniforms; rotationY?: number }> = ({
  uniforms,
  rotationY = 0,
}) => {
  const cloud = getBrainCloud();
  return (
    <GlowPoints
      positions={cloud.positions}
      rand={cloud.rand}
      region={cloud.region}
      rotation={[0, rotationY, 0]}
      uniforms={{ size: 0.015, regionGain: [1, 0.85, 0.7, 0.35], ...uniforms }}
    />
  );
};

/** Places children on a plane that always faces the given camera azimuth */
const FacingGroup: React.FC<{ azimuth: number; children: React.ReactNode }> = ({ azimuth, children }) => (
  <group rotation={[0, azimuth, 0]}>{children}</group>
);

/** Heart-monitor style trace: x in [x0,x1] at height y, depth z (in FacingGroup local space) */
function buildEcgTrace(
  x0: number,
  x1: number,
  head: number,
  y: number,
  z: number,
  amp: number,
  signal: (x: number) => number,
  samples = 260
): Vec3[] {
  const pts: Vec3[] = [];
  const end = lerp(x0, x1, clamp01(head));
  for (let i = 0; i <= samples; i++) {
    const x = lerp(x0, end, i / samples);
    pts.push([x, y + amp * signal(x), z]);
  }
  return pts;
}

// ===========================================================================
// 1. brain3d-hook-ignition
// ===========================================================================
export const Brain3DHookIgnition: React.FC<Brain3DSceneProps> = ({ sceneFrames }) => {
  const { t, p, fps } = useClock(sceneFrames);
  const az = lerp(1.0, 1.5, easeInOutSine(p));
  const radius = lerp(5.7, 5.15, easeInOutSine(p));
  const target: Vec3 = [0, -0.3, 0];
  const camera: CameraState = {
    position: orbit([0, -0.05, 0], radius, az, lerp(0.26, 0.16, p)),
    target,
    fov: 38,
  };

  // Two neural light sweeps front -> back: a strong ignition wave then a softer echo
  const w1 = range(t, 0.45, 2.6);
  const w2 = range(t, 3.7, 6.0);
  const waveActive = w1 > 0 && w1 < 1 ? 1 : w2 > 0 && w2 < 1 ? 0.65 : 0;
  const waveZ = w1 < 1 ? lerp(1.25, -1.25, easeInOutSine(w1)) : lerp(1.25, -1.25, easeInOutSine(w2));
  const afterglow = 0.12 * range(t, 1.2, 3.0);

  // Background ECG: beats weaken left -> right and settle into a soft flatline
  const head = range(t, 0, Math.min(7.5, (sceneFrames / fps) * 0.92));
  const ecg = buildEcgTrace(-1.6, 1.6, head, 1.05, -1.6, 0.34, (x) => {
    const fade = 1 - clamp01((x + 0.2) / 1.1);
    return ecgShape((x + 1.6) / 0.62) * fade * fade;
  });
  const headPt = ecg[ecg.length - 1];

  return (
    <Brain3DStage camera={camera} nebula={0.55}>
      <CosmicBackdrop brightness={0.5} focus={radius} />
      <BrainCloud
        uniforms={{
          base: 0.78 + afterglow + 0.12 * range(t, 0, 0.6),
          goldMix: 0.12 + 0.18 * range(t, 1.0, 3.0),
          waveZ,
          waveWidth: 0.2,
          waveAmp: 0.95 * waveActive,
          focus: radius,
          dof: 0.55,
          opacity: 0.55 + 0.45 * easeOutCubic(range(t, 0, 0.5)),
        }}
      />
      <FacingGroup azimuth={az}>
        <GlowRibbon points={ecg} color="#5EC8F5" radius={0.008} opacity={0.6} />
        <GlowOrb position={headPt} color="#BFE9FF" radius={0.018} intensity={0.8 * (1 - range(head, 0.92, 1))} />
      </FacingGroup>
    </Brain3DStage>
  );
};

// ===========================================================================
// 2. brain3d-eeg-capture
// ===========================================================================
const EEG_RINGS = [
  { r: 1.05, tiltX: 0.18, tiltZ: 0.08, k: 16, a: 0.035, speed: 2.4, color: '#2DD4BF', phase: 0 },
  { r: 1.18, tiltX: -0.22, tiltZ: 0.3, k: 12, a: 0.04, speed: -1.8, color: '#38BDF8', phase: 1.3 },
  { r: 1.3, tiltX: 0.32, tiltZ: -0.28, k: 20, a: 0.03, speed: 3.1, color: '#5EEAD4', phase: 2.1 },
  { r: 1.42, tiltX: -0.1, tiltZ: -0.12, k: 10, a: 0.045, speed: -2.6, color: '#22D3EE', phase: 0.7 },
];

function ringPoints(
  ring: (typeof EEG_RINGS)[number],
  t: number,
  reveal: number,
  center: Vec3
): Vec3[] {
  const pts: Vec3[] = [];
  const N = 200;
  const span = Math.PI * 2 * clamp01(reveal);
  if (span < 0.05) return pts;
  const cx = Math.cos(ring.tiltX);
  const sx = Math.sin(ring.tiltX);
  const cz = Math.cos(ring.tiltZ);
  const sz = Math.sin(ring.tiltZ);
  for (let i = 0; i <= N; i++) {
    const s = ring.phase + (span * i) / N;
    const wave = ring.a * Math.sin(ring.k * s - ring.speed * t) * (0.7 + 0.3 * Math.sin(3 * s + t));
    // Ring in XZ plane with sine displacement along Y, then tilt (X then Z)
    const lx = (ring.r + wave * 0.4) * Math.cos(s);
    const ly = wave;
    const lz = (ring.r + wave * 0.4) * Math.sin(s);
    const y1 = ly * cx - lz * sx;
    const z1 = ly * sx + lz * cx;
    const x2 = lx * cz - y1 * sz;
    const y2 = lx * sz + y1 * cz;
    pts.push([center[0] + x2, center[1] + y2, center[2] + z1]);
  }
  return pts;
}

const SENSORS: Vec3[] = (() => {
  const out: Vec3[] = [];
  const rings: [number, number][] = [
    [0, 1],
    [0.55, 6],
    [1.0, 10],
  ];
  rings.forEach(([phi, count], ri) => {
    for (let i = 0; i < count; i++) {
      const lam = (i / count) * Math.PI * 2 + ri * 0.4;
      const dx = Math.sin(phi) * Math.cos(lam);
      const dy = Math.cos(phi);
      const dz = Math.sin(phi) * Math.sin(lam);
      out.push([dx * 0.84, 0.04 + dy * 0.7, dz * 0.98]);
    }
  });
  return out;
})();

export const Brain3DEegCapture: React.FC<Brain3DSceneProps> = ({ sceneFrames }) => {
  const { t, p } = useClock(sceneFrames);
  const az = lerp(-0.7, 1.75, easeInOutCubic(p));
  const radius = lerp(5.6, 5.1, easeInOutSine(p));
  const camera: CameraState = {
    position: orbit([0, -0.05, 0], radius, az, lerp(0.42, 0.2, easeInOutSine(p))),
    target: [0, -0.3, 0],
    fov: 40,
  };
  const center: Vec3 = [0, 0.02, 0];

  return (
    <Brain3DStage camera={camera} nebula={0.5}>
      <CosmicBackdrop brightness={0.45} focus={radius} />
      <BrainCloud
        uniforms={{
          base: 0.8,
          goldMix: 0.06,
          waveZ: 1.25 - 2.5 * ((t / 3.2) % 1),
          waveWidth: 0.16,
          waveAmp: 0.4,
          focus: radius,
          dof: 0.5,
        }}
      />
      {EEG_RINGS.map((ring, i) => (
        <GlowRibbon
          key={i}
          points={ringPoints(ring, t, easeOutCubic(range(t, 0.2 + i * 0.35, 2.4 + i * 0.35)), center)}
          color={ring.color}
          radius={0.005}
          opacity={0.6}
        />
      ))}
      {SENSORS.map((s, i) => {
        const appear = easeOutCubic(range(t, 0.15 + i * 0.07, 0.75 + i * 0.07));
        const lift = 0.1 + 0.025 * Math.sin(t * 1.6 + i * 1.7);
        const len = Math.hypot(s[0], s[1] - 0.04, s[2]) || 1;
        const pos: Vec3 = [
          s[0] + (s[0] / len) * lift,
          s[1] + ((s[1] - 0.04) / len) * lift,
          s[2] + (s[2] / len) * lift,
        ];
        const blink = 0.75 + 0.25 * Math.sin(t * 5.2 + i * 2.3);
        return (
          <GlowOrb
            key={i}
            position={pos}
            color={i % 4 === 0 ? '#FDE68A' : '#7DD3FC'}
            radius={0.022}
            intensity={appear * blink}
          />
        );
      })}
    </Brain3DStage>
  );
};

// ===========================================================================
// 3. brain3d-heart-stop
// ===========================================================================
const BEATS: number[] = (() => {
  const out: number[] = [];
  let tt = 0.25;
  let interval = 0.78;
  while (tt < 4.9) {
    out.push(tt);
    tt += interval;
    interval *= 1.22;
  }
  return out;
})();
const HEART_STOP_SEC = BEATS[BEATS.length - 1] + 0.6;

function heartSignal(tau: number): number {
  let v = 0;
  BEATS.forEach((bt, k) => {
    const ph = 0.31 + (tau - bt) / 0.85;
    if (ph >= 0 && ph < 1) v += ecgShape(ph) * Math.pow(0.84, k);
  });
  return v;
}

export const Brain3DHeartStop: React.FC<Brain3DSceneProps> = ({ sceneFrames }) => {
  const { t, p } = useClock(sceneFrames);
  const push = easeInOutCubic(range(p, 0.05, 1));
  const az = lerp(0.35, 0.6, easeInOutSine(p));
  const radius = lerp(5.6, 1.05, push);
  const camera: CameraState = {
    position: orbit([0, 0.0, 0], radius, az, lerp(0.18, 0.05, push)),
    target: [0, lerp(-0.3, -0.02, push), 0],
    fov: lerp(40, 46, push),
  };

  // Beat pulse envelope
  let pulse = 0;
  BEATS.forEach((bt, k) => {
    pulse += Math.exp(-Math.pow((t - bt - 0.02) / 0.11, 2)) * Math.pow(0.82, k);
  });
  const cold = easeInOutSine(range(t, 1.2, HEART_STOP_SEC + 0.6));
  const tissue = mixHex('#F43F5E', '#9BD4FF', cold);
  const dark = range(t, HEART_STOP_SEC, HEART_STOP_SEC + 1.6);
  // "...something woke up": faint golden embers at the core in the final beat
  const wake = easeInOutSine(range(p, 0.8, 1));

  // Flicker as the heart fails (deterministic pseudo-random by frame)
  const fl = Math.sin(t * 47.3) * Math.sin(t * 13.1);
  const failing = range(t, HEART_STOP_SEC - 1.6, HEART_STOP_SEC) * (1 - range(t, HEART_STOP_SEC, HEART_STOP_SEC + 0.4));
  const flicker = 1 - 0.35 * failing * (fl > 0.35 ? 1 : 0);

  // Monitor trace: scrolling 4.5s window, newest sample at the right edge
  const trace = buildEcgTrace(-1.25, 1.25, 1, -1.02, 0.35, 0.3, (x) => {
    const tau = t - (1.25 - x) / 0.55;
    const noise = 0.012 * Math.sin(x * 60 + t * 9) * (1 - dark * 0.7);
    return heartSignal(tau) + noise;
  });

  return (
    <Brain3DStage
      camera={camera}
      nebula={0.35 * (1 - dark * 0.6)}
      wash={['rgba(244,63,94,0.55)', (0.28 * pulse + 0.1) * (1 - cold)]}
    >
      <CosmicBackdrop brightness={0.42 * (1 - 0.4 * dark)} nearDust={0.25} focus={radius} />
      <BrainCloud
        uniforms={{
          cyan: tissue,
          gold: BRAIN_GOLD,
          base: (0.6 + 0.6 * pulse) * (1 - 0.55 * dark) * flicker,
          goldMix: 0,
          hotPos: ANCHORS.thalamus,
          hotRadius: 0.32,
          hotAmp: 0.9 * wake,
          focus: radius * 0.9,
          dof: 0.8,
          twinkle: 0.25 + 0.4 * dark,
          flicker,
        }}
      />
      <FacingGroup azimuth={az}>
        <GlowRibbon
          points={trace}
          color={mixHex('#FB7185', '#BAE6FD', cold)}
          radius={0.0055}
          opacity={0.8 * (1 - range(p, 0.55, 0.75)) * flicker}
        />
      </FacingGroup>
      <GlowOrb
        position={ANCHORS.thalamus}
        color={BRAIN_GOLD}
        radius={0.035}
        intensity={wake * (0.6 + 0.4 * Math.sin(t * 9))}
      />
    </Brain3DStage>
  );
};

// ===========================================================================
// 4. brain3d-gamma-surge (VISUAL CLIMAX)
// ===========================================================================
function bezier3(a: Vec3, b: Vec3, c: Vec3, d: Vec3, t: number): Vec3 {
  const u = 1 - t;
  return [0, 1, 2].map(
    (i) => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]
  ) as Vec3;
}

export const Brain3DGammaSurge: React.FC<Brain3DSceneProps> = ({ sceneFrames }) => {
  const { t, p } = useClock(sceneFrames);
  const graph = getNeuralGraph();

  // Fly-through: from just outside the frontal pole deep into the neural web
  const fly = easeInOutSine(p);
  const P0: Vec3 = [0.55, 0.25, 2.0];
  const P1: Vec3 = [0.25, 0.12, 0.95];
  const P2: Vec3 = [-0.05, 0.02, 0.3];
  const P3: Vec3 = [-0.08, 0.0, -0.18];
  const pos = bezier3(P0, P1, P2, P3, fly);
  const ahead = bezier3(P0, P1, P2, P3, Math.min(1, fly + 0.12));
  const look: Vec3 = [
    ahead[0] + (ahead[0] - pos[0]) * 2 - 0.02,
    ahead[1] + (ahead[1] - pos[1]) * 2 - 0.05,
    ahead[2] + (ahead[2] - pos[2]) * 2 - 0.4,
  ];
  const camera: CameraState = { position: pos, target: look, fov: 64, roll: 0.22 * easeInOutSine(p) };

  // Ignition cascade then synchronized harmonic gamma bursts
  const ignite = easeInOutCubic(range(t, 0.25, 2.3));
  const surge = range(t, 1.4, 2.6);
  const harmonic = Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * 2.2 * t), 3);
  const shimmer = 0.88 + 0.12 * Math.sin(2 * Math.PI * 7.5 * t);
  const burst = (0.6 + 0.4 * harmonic) * shimmer;
  const ripplePeriod = 1.15;
  const rippleR = ((t % ripplePeriod) / ripplePeriod) * 1.7;
  const rippleAmp = 1.3 * surge * (1 - (t % ripplePeriod) / ripplePeriod);
  const goldMix = 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.9 * t);
  const camDist = Math.hypot(pos[0], pos[1], pos[2]);
  // Focus plane rides just ahead of the camera: in focus on approach, bokeh-rich inside the web
  const focus = Math.min(2.2, Math.max(0.55, camDist * 0.85));

  return (
    <Brain3DStage
      camera={camera}
      nebula={0.3 + 0.4 * surge}
      wash={['rgba(251,191,36,0.45)', 0.12 * surge * harmonic]}
    >
      <CosmicBackdrop brightness={0.35} nearDust={0} />
      <BrainCloud
        uniforms={{
          size: 0.008,
          base: 0.28 + 0.3 * surge * burst,
          goldMix,
          waveZ: 1.2 - 2.4 * ((t * 0.9) % 1),
          waveWidth: 0.12,
          waveAmp: 1.1 * surge,
          rippleCenter: ANCHORS.thalamus,
          rippleR,
          rippleWidth: 0.09,
          rippleAmp: rippleAmp * 0.8,
          focus,
          dof: 0.9,
          drift: 0.006,
        }}
      />
      <Filaments
        positions={graph.edgePositions}
        t={graph.edgeT}
        seed={graph.edgeSeed}
        uniforms={{
          ignite,
          pulseSpeed: 0.55 + 0.6 * surge,
          burst: 0.4 + 1.2 * burst * surge,
          baseGlow: 0.12 + 0.4 * surge * burst,
          rippleCenter: ANCHORS.thalamus,
          rippleR,
          rippleWidth: 0.11,
          rippleAmp,
          goldBias: 0.35 + 0.3 * goldMix,
          focus,
          dof: 0.8,
          opacity: 0.85,
        }}
      />
      <GlowPoints
        positions={graph.nodes}
        rand={graph.nodeRand}
        uniforms={{
          size: 0.022,
          base: (0.18 + 0.9 * surge * burst) * ignite,
          goldMix,
          twinkle: 0.6,
          rippleCenter: ANCHORS.thalamus,
          rippleR,
          rippleWidth: 0.12,
          rippleAmp: rippleAmp * 1.2,
          focus,
          dof: 0.9,
          drift: 0.008,
        }}
      />
      <GlowOrb
        position={ANCHORS.thalamus}
        color={goldMix > 0.5 ? BRAIN_GOLD : BRAIN_CYAN}
        radius={0.012 + 0.008 * harmonic * surge}
        coreOpacity={0.25}
        intensity={(0.3 + 0.7 * surge) * clamp01(camDist / 0.4)}
      />
    </Brain3DStage>
  );
};

// ===========================================================================
// 5. brain3d-memory-echo
// ===========================================================================
const MEMORY_ORBS = Array.from({ length: 8 }, (_, i) => ({
  r: 0.55 + (i % 4) * 0.17,
  period: 7 + (i % 3) * 2.4,
  tiltX: -0.6 + i * 0.19,
  tiltZ: 0.4 - (i % 5) * 0.21,
  phase: i * 0.83,
  size: 0.026 + (i % 3) * 0.008,
  color: ['#FBBF24', '#FDE68A', '#FCD34D', '#FFE4B5', '#F59E0B', '#FEF3C7', '#BAE6FD', '#FDE68A'][i],
}));

function orbPos(o: (typeof MEMORY_ORBS)[number], tt: number, center: Vec3): Vec3 {
  const a = o.phase + (tt / o.period) * Math.PI * 2;
  const lx = Math.cos(a) * o.r;
  const lz = Math.sin(a) * o.r * 0.82;
  const y1 = -lz * Math.sin(o.tiltX);
  const z1 = lz * Math.cos(o.tiltX);
  const x2 = lx * Math.cos(o.tiltZ) - y1 * Math.sin(o.tiltZ);
  const y2 = lx * Math.sin(o.tiltZ) + y1 * Math.cos(o.tiltZ);
  return [center[0] + x2, center[1] + y2, center[2] + z1];
}

export const Brain3DMemoryEcho: React.FC<Brain3DSceneProps> = ({ sceneFrames }) => {
  const { t, p } = useClock(sceneFrames);
  const az = lerp(-1.15, -0.45, easeInOutSine(p));
  const radius = lerp(4.9, 4.3, easeInOutSine(p));
  const camera: CameraState = {
    position: orbit([0, -0.08, 0], radius, az, lerp(0.16, 0.24, p)),
    target: [0, -0.3, 0],
    fov: 40,
  };
  const core: Vec3 = [0, -0.16, 0.02];
  const bokeh = getStarField(90, 1.2, 5.5, 5150);
  const appear = easeOutCubic(range(t, 0, 1.6));

  return (
    <Brain3DStage camera={camera} nebula={0.75} wash={['rgba(251,191,36,0.35)', 0.1]}>
      <CosmicBackdrop brightness={0.4} nearDust={0.2} focus={radius} />
      <BrainCloud
        uniforms={{
          base: 0.5,
          goldMix: 0.6,
          hotPos: core,
          hotRadius: 0.36,
          hotAmp: 0.85 + 0.15 * Math.sin(t * 1.4),
          opacity: 0.8,
          focus: radius,
          dof: 0.6,
          twinkle: 0.5,
        }}
      />
      {/* Dreamy foreground/background bokeh */}
      <GlowPoints
        positions={bokeh.positions}
        rand={bokeh.rand}
        uniforms={{
          size: 0.03,
          base: 0.55,
          goldMix: 0.7,
          twinkle: 0.3,
          drift: 0.05,
          focus: radius,
          dof: 1.4,
          opacity: 0.8,
        }}
      />
      <GlowOrb position={core} color="#FDE68A" radius={0.045} intensity={0.9} />
      {MEMORY_ORBS.map((o, i) => {
        const trail: Vec3[] = [];
        for (let k = 0; k <= 28; k++) trail.push(orbPos(o, t - 1.9 + (k / 28) * 1.9, core));
        const fade = appear * (0.75 + 0.25 * Math.sin(t * 1.1 + i));
        return (
          <React.Fragment key={i}>
            <GlowRibbon points={trail} color={o.color} radius={0.0032} opacity={0.32 * fade} halo={0.8} />
            <GlowOrb position={orbPos(o, t, core)} color={o.color} radius={o.size} intensity={fade} />
          </React.Fragment>
        );
      })}
    </Brain3DStage>
  );
};

// ===========================================================================
// 6. brain3d-final-question
// ===========================================================================
export const Brain3DFinalQuestion: React.FC<Brain3DSceneProps> = ({ sceneFrames }) => {
  const { t, p } = useClock(sceneFrames);
  const pull = easeInOutCubic(p);
  const radius = lerp(4.6, 17, pull);
  const az = lerp(0.85, 1.35, easeInOutSine(p));
  const camera: CameraState = {
    position: orbit([0, 0, 0], radius, az, lerp(0.12, 0.4, pull)),
    target: [0, lerp(-0.3, 0.9, pull), 0],
    fov: 40,
  };
  const fade = 1 - 0.85 * easeInOutSine(range(p, 0.55, 1));
  const memoryLight = useMemo(() => getStarField(260, 1.1, 2.4, 909), []);

  return (
    <Brain3DStage camera={camera} nebula={0.6}>
      <CosmicBackdrop brightness={0.5 + 0.35 * pull} nearDust={0.45} focus={radius} />
      <BrainCloud
        uniforms={{
          base: 0.85 * fade + 0.05,
          goldMix: 0.9,
          hotPos: [0, -0.1, 0],
          hotRadius: 0.5,
          hotAmp: 0.45 * fade,
          waveZ: 1.2 - 2.4 * ((t / 4) % 1),
          waveWidth: 0.25,
          waveAmp: 0.35 * fade,
          opacity: 0.25 + 0.75 * fade,
          focus: radius,
          dof: 0.25,
        }}
      />
      {/* Golden memory sparks dispersing outward into the void */}
      <GlowPoints
        positions={memoryLight.positions}
        rand={memoryLight.rand}
        scale={1 + 1.8 * pull}
        uniforms={{
          size: 0.02,
          base: 0.45 * (0.4 + 0.6 * fade),
          goldMix: 1,
          twinkle: 0.7,
          drift: 0.03,
          focus: radius,
          dof: 0.2,
        }}
      />
    </Brain3DStage>
  );
};
