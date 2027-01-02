/**
 * StoryTold molasses3d: "The Great Molasses Flood (Boston, 1919)".
 * Six pure @remotion/three architectural diorama scenes sharing one parametric waterfront model.
 * Every pose is a pure function of the Remotion frame, and every impact lands on a time from cues.ts.
 */
import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import * as THREE from 'three';
import {
  CameraState,
  clamp01,
  easeInOutCubic,
  easeInOutSine,
  easeOutCubic,
  lerp,
  orbit,
  range,
  Vec3,
} from '../brain3d/Brain3DStage';
import { BRASS, EL, FigureSpec, FIREHOUSE, RIVET_UNZIP_SEC, STREET, TANK } from './MolassesModel';
import { MolassesStage, project } from './MolassesStage';
import { CUES } from './cues';

interface SceneProps {
  sceneFrames: number;
}

function useClock(sceneFrames: number) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return { t: frame / fps, dur: sceneFrames / fps, p: clamp01(frame / Math.max(1, sceneFrames)) };
}

const ring = (t: number, hit: number, decay = 7) => (t >= hit ? Math.exp(-(t - hit) * decay) : 0);
const shake = (t: number, hit: number, amp: number) => amp * ring(t, hit, 8) * Math.sin((t - hit) * 58);

function cam(target: Vec3, radius: number, az: number, el: number, fov = 32): CameraState {
  return { position: orbit(target, radius, az, el), target, fov };
}

/** Crisp architectural dimension bracket anchored to two 3D world points */
const MeasureLine: React.FC<{
  camera: CameraState;
  a: Vec3;
  b: Vec3;
  label: string;
  opacity: number;
  offset?: [number, number];
  accent?: string;
}> = ({ camera, a, b, label, opacity, offset = [18, 0], accent = BRASS }) => {
  const { width, height } = useVideoConfig();
  if (opacity <= 0.01) return null;
  const p1 = project(camera, a, width, height);
  const p2 = project(camera, b, width, height);
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = (-dy / len) * 11;
  const ny = (dx / len) * 11;
  const mx = THREE.MathUtils.clamp((p1[0] + p2[0]) / 2 + offset[0], 230, width - 230);
  const my = THREE.MathUtils.clamp((p1[1] + p2[1]) / 2 + offset[1], 160, height - 340);
  return (
    <AbsoluteFill style={{ opacity, pointerEvents: 'none' }}>
      <svg width={width} height={height}>
        <g stroke={accent} strokeWidth={3} strokeLinecap="round">
          <line x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} />
          <line x1={p1[0] - nx} y1={p1[1] - ny} x2={p1[0] + nx} y2={p1[1] + ny} />
          <line x1={p2[0] - nx} y1={p2[1] - ny} x2={p2[0] + nx} y2={p2[1] + ny} />
        </g>
      </svg>
      <div
        style={{
          position: 'absolute',
          left: mx,
          top: my,
          transform: 'translate(-50%, -50%)',
          fontFamily: '"Inter", "SF Pro Display", "Helvetica Neue", system-ui, sans-serif',
          fontSize: 28,
          fontWeight: 800,
          fontVariantNumeric: 'tabular-nums',
          letterSpacing: '0.04em',
          color: '#F8F4EC',
          whiteSpace: 'nowrap',
          background: 'rgba(13,10,7,0.78)',
          border: `1.5px solid ${accent}`,
          borderRadius: 6,
          padding: '5px 14px',
          textShadow: '0 2px 10px rgba(0,0,0,0.9)',
        }}
      >
        {label}
      </div>
    </AbsoluteFill>
  );
};

// ===========================================================================
// 1. Hook: 25-foot molasses wave surging down Commercial Street at 35 mph
// ===========================================================================
const HOOK_FIGURES: FigureSpec[] = [
  { x: -1.6, z: 5.5, yaw: 0.4 },
  { x: 1.9, z: 6.4, yaw: -0.3 },
  { x: 4.1, z: 5.2, yaw: 0.1 },
];

export const Molasses3DHookWave: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, p } = useClock(sceneFrames);
  const surge = easeOutCubic(range(t, CUES.hook.surge, Math.max(4.5, sceneFrames / 30 - 0.3)));
  const front = lerp(5.4, 13.0, surge);
  const jolt = shake(t, CUES.hook.impact, 0.09);
  const camera = cam(
    [lerp(0.4, 0.0, p), lerp(2.1, 1.8, p) + jolt, lerp(2.4, 3.6, p)],
    lerp(33.0, 36.5, easeInOutSine(p)),
    lerp(-0.44, 0.34, easeInOutSine(p)),
    lerp(0.28, 0.36, p),
    35
  );

  return (
    <MolassesStage
      camera={camera}
      state={{
        t,
        paintY: TANK.h + 1,
        burstAge: 0.8 + t * 0.7,
        rivetAge: RIVET_UNZIP_SEC + 1.5,
        flood: {
          front,
          crest: 2.55,
          tail: 2.8,
          sheet: 0.62,
          inner: lerp(3.4, 1.1, surge),
          ripple: 0.12,
          thick: 0,
        },
        trainX: lerp(-9, 7, p),
        figures: HOOK_FIGURES.map((f) => {
          const dist = Math.hypot(f.x - TANK.x, f.z - TANK.z);
          const hit = clamp01((front - dist) / 1.2);
          return { ...f, sink: 0.45 * hit, lean: 0.55 * hit };
        }),
      }}
    >
      <MeasureLine
        camera={camera}
        a={[2.6, 0, 5.1]}
        b={[2.6, 2.5, 5.1]}
        label="25 FT WAVE • 35 MPH"
        opacity={easeOutCubic(range(t, 4.4, 5.1)) * (1 - range(p, 0.9, 1))}
        offset={[120, -24]}
      />
    </MolassesStage>
  );
};

// ===========================================================================
// 2. The tank: 50 ft tall x 90 ft wide cutaway, 2.3M gallons vs 6-inch water test
// ===========================================================================
export const Molasses3DTankScale: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur, p } = useClock(sceneFrames);
  const cut = easeInOutCubic(range(t, 1.4, 2.8));
  const showTest = range(t, CUES.tank.testWater, CUES.tank.testWater + 0.5);
  // Show full 2.3M gallon molasses fill first, then swap to the shocking 6-inch water test line
  const fillIn = easeOutCubic(range(t, 1.6, 3.0));
  const swapOut = easeInOutCubic(range(t, CUES.tank.testWater, Math.min(dur - 0.8, CUES.tank.testWater + 1.3)));
  const fill = fillIn * (1 - swapOut);
  const testWater = showTest * (0.35 + 0.65 * swapOut);

  const camera = cam(
    [0, lerp(2.4, 1.6, swapOut), TANK.z + 0.4],
    lerp(34.0, 29.0, easeInOutSine(p)),
    lerp(-0.42, 0.28, easeInOutSine(p)),
    lerp(0.25, 0.22, p),
    35
  );

  return (
    <MolassesStage
      camera={camera}
      state={{
        t,
        paintY: -1, // Original blue-grey paint before the company repainted it brown
        cutaway: cut,
        fill,
        testWater,
        figures: [
          { x: -5.4, z: 2.2, yaw: 0.7 },
          { x: 5.5, z: 1.8, yaw: -0.6 },
        ],
      }}
    >
      <MeasureLine
        camera={camera}
        a={[TANK.r + 0.55, 0, TANK.z]}
        b={[TANK.r + 0.55, TANK.h, TANK.z]}
        label="50 FT TALL"
        opacity={easeOutCubic(range(t, 2.9, 3.4)) * (1 - swapOut * 0.75)}
        offset={[-90, 0]}
      />
      <MeasureLine
        camera={camera}
        a={[-TANK.r, TANK.h + 0.75, TANK.z]}
        b={[TANK.r, TANK.h + 0.75, TANK.z]}
        label="90 FT WIDE • 2.3M GAL"
        opacity={easeOutCubic(range(t, 4.1, 4.7)) * (1 - swapOut * 0.75)}
        offset={[0, -38]}
      />
      <MeasureLine
        camera={camera}
        a={[-TANK.r - 0.35, 0.08, TANK.z]}
        b={[-TANK.r - 0.35, 0.22, TANK.z]}
        label="TESTED: 6 INCHES OF WATER"
        opacity={easeOutCubic(range(t, CUES.tank.testWater + 0.6, CUES.tank.testWater + 1.2))}
        offset={[180, -48]}
        accent="#59c2ea"
      />
    </MolassesStage>
  );
};

// ===========================================================================
// 3. Leaks from day one: kids with buckets, then brown paint hides the streaks
// ===========================================================================
const KIDS: FigureSpec[] = [
  { x: -1.8, z: TANK.z + TANK.r + 0.75, h: 0.44, yaw: 2.9, bucket: true },
  { x: 0.6, z: TANK.z + TANK.r + 0.85, h: 0.41, yaw: -2.8, bucket: true },
  { x: 2.3, z: TANK.z + TANK.r + 0.65, h: 0.46, yaw: -2.4, bucket: true },
];

export const Molasses3DLeakPaint: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur, p } = useClock(sceneFrames);
  const leaks = easeOutCubic(range(t, CUES.leaks.dripsStart, 3.4));
  const paintSweep = easeInOutCubic(range(t, CUES.leaks.paintStart, dur - 0.5));
  const paintY = paintSweep <= 0.001 ? -1 : lerp(0, TANK.h + 0.2, paintSweep);
  // As brown paint climbs the wall, the dark syrup streaks blend into it
  const leakContrast = lerp(1, 0.22, paintSweep);

  const camera = cam(
    [0.15, lerp(1.7, 2.35, paintSweep), TANK.z + TANK.r - 1.2],
    lerp(24.0, 28.0, easeInOutSine(p)),
    lerp(-0.34, 0.3, easeInOutSine(p)),
    lerp(0.2, 0.26, p),
    35
  );

  return (
    <MolassesStage
      camera={camera}
      state={{
        t,
        paintY,
        leaks,
        leakContrast,
        fill: 0.94,
        figures: KIDS,
      }}
    />
  );
};

// ===========================================================================
// 4. 12:40 PM: rivets unzip like machine-gun fire, steel plates peel open
// ===========================================================================
export const Molasses3DRivetRupture: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur, p } = useClock(sceneFrames);
  const { stress, rivetsPop, wallSplits } = CUES.rupture;
  const rivetAge = t < rivetsPop ? null : t - rivetsPop;
  const burstAge = t < wallSplits ? null : t - wallSplits;

  const tremor =
    (t >= stress && t < wallSplits ? 0.03 * range(t, stress, wallSplits) * Math.sin(t * 72) : 0) +
    shake(t, rivetsPop, 0.06) +
    shake(t, wallSplits, 0.16);

  const splitPush = easeOutCubic(range(t, wallSplits, dur));
  const camera = cam(
    [0, lerp(2.1, 2.3, splitPush) + tremor, TANK.z + lerp(TANK.r - 1.4, 1.4, splitPush)],
    lerp(22.0, 34.0, splitPush),
    lerp(-0.22, 0.34, easeInOutSine(p)),
    lerp(0.18, 0.32, splitPush),
    35
  );

  const front = burstAge === null ? 0 : lerp(TANK.r, 9.8, easeOutCubic(range(burstAge, 0, Math.max(1.5, dur - wallSplits))));

  return (
    <MolassesStage
      camera={camera}
      state={{
        t,
        paintY: TANK.h + 1,
        leaks: 1,
        leakContrast: 0.25,
        fill: 0.96,
        rivetAge,
        burstAge,
        flood:
          burstAge === null
            ? null
            : {
                front,
                crest: 2.6,
                tail: 2.4,
                sheet: 0.55,
                inner: lerp(4.8, 2.4, splitPush),
                ripple: 0.14,
                thick: 0,
              },
        figures: [
          { x: -2.2, z: STREET.z0 + 0.6, yaw: 0.2 },
          { x: 2.8, z: STREET.z0 + 1.1, yaw: -0.3 },
        ],
      }}
    />
  );
};

// ===========================================================================
// 5. 13,000 tons tear through North End: houses, firehouse, elevated railway
// ===========================================================================
export const Molasses3DStreetFlood: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur, p } = useClock(sceneFrames);
  const { surge, firehouseHit, railwaySnap } = CUES.wave;
  const advance = easeOutCubic(range(t, surge, dur - 0.2));
  const front = lerp(6.8, 16.5, advance);
  const jolt = shake(t, firehouseHit, 0.1) + shake(t, railwaySnap, 0.13);

  const camera = cam(
    [lerp(-1.2, 0.4, p), lerp(1.8, 2.2, p) + jolt, lerp(1.4, 2.6, p)],
    lerp(38.0, 43.0, easeInOutSine(p)),
    lerp(-0.52, 0.46, easeInOutSine(p)),
    lerp(0.38, 0.46, p),
    36
  );

  // Train clears the elevated span right before the columns buckle
  const trainX = lerp(-4.5, 11.5, easeInOutSine(range(t, 0, Math.min(dur, railwaySnap + 0.8))));

  return (
    <MolassesStage
      camera={camera}
      state={{
        t,
        paintY: TANK.h + 1,
        rivetAge: RIVET_UNZIP_SEC + 2,
        burstAge: 2.5 + t * 0.4,
        trainX,
        flood: {
          front,
          crest: lerp(2.5, 1.35, advance),
          tail: 3.1,
          sheet: 0.72,
          inner: lerp(2.2, 0.45, advance),
          ripple: 0.12,
          thick: 0.05,
        },
        figures: [
          { x: FIREHOUSE.x + 2.1, z: FIREHOUSE.z + 1.9, yaw: 0.8, sink: 0.55 * clamp01((front - 7.8) / 1.5), lean: 0.35 },
          { x: 3.2, z: EL.z - 0.8, yaw: -0.4, sink: 0.6 * clamp01((front - 7.4) / 1.5), lean: 0.5 },
        ],
      }}
    />
  );
};

// ===========================================================================
// 6. Cold trap: January air thickens the syrup 4x, solemn pull-back aftermath
// ===========================================================================
const AFTERMATH_FIGURES: FigureSpec[] = [
  { x: -1.4, z: 4.9, yaw: 0.2, sink: 0.62, lean: 0.22 },
  { x: 1.8, z: 5.7, yaw: -0.5, sink: 0.58, lean: -0.18 },
  { x: 5.2, z: 4.4, yaw: 0.9, sink: 0.52, lean: 0.15 },
];

export const Molasses3DColdTrap: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur, p } = useClock(sceneFrames);
  const chill = easeInOutCubic(range(t, CUES.aftermath.chill, Math.min(dur * 0.58, 6.2)));

  const camera = cam(
    [0, lerp(1.5, 2.2, p), lerp(2.4, 1.4, p)],
    lerp(33.0, 44.0, easeInOutSine(p)),
    lerp(0.32, -0.36, easeInOutSine(p)),
    lerp(0.32, 0.5, easeInOutSine(p)),
    35
  );

  return (
    <MolassesStage
      camera={camera}
      cold={chill}
      exposure={lerp(1.08, 0.96, chill)}
      state={{
        t,
        paintY: TANK.h + 1,
        rivetAge: RIVET_UNZIP_SEC + 5,
        burstAge: 6,
        flood: {
          front: 16.8,
          crest: 0.45,
          tail: 4.2,
          sheet: 0.78,
          inner: 0.35,
          ripple: 0.08,
          thick: chill,
        },
        figures: AFTERMATH_FIGURES,
      }}
    >
      <MeasureLine
        camera={camera}
        a={[-2.2, 0.78, 5.4]}
        b={[-2.2, 0.0, 5.4]}
        label="4X THICKER IN COLD AIR"
        opacity={easeOutCubic(range(t, CUES.aftermath.thicker, CUES.aftermath.thicker + 0.6)) * (1 - range(p, 0.68, 0.78))}
        offset={[120, -40]}
        accent="#93c5fd"
      />
    </MolassesStage>
  );
};
