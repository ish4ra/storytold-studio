/**
 * StoryTold cofferdam3d: "How Engineers Build Bridge Pillars Underwater".
 * Six pure @remotion/three engineering ASMR cutaway scenes sharing one parametric diorama.
 * Every pose is a pure function of the Remotion frame, and every impact lands on a time from cues.ts.
 */
import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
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
import { AMBER, CofferdamState, PAIR_COUNT, pairMid, SplashEvent } from './CofferdamModel';
import { CofferdamStage, project } from './CofferdamStage';
import { CUES } from './cues';
import { DIM } from './geometry';

interface SceneProps {
  sceneFrames: number;
}

function useClock(sceneFrames: number) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return { t: frame / fps, dur: sceneFrames / fps, p: clamp01(frame / Math.max(1, sceneFrames)) };
}

/** Accelerating travel that makes contact exactly at `hit` */
const slamTo = (t: number, hit: number, lead: number, power = 2.4) =>
  Math.pow(range(t, hit - lead, hit), power);
/** Decaying energy after an impact */
const ring = (t: number, hit: number, decay = 7) => (t >= hit ? Math.exp(-(t - hit) * decay) : 0);
const shake = (t: number, hit: number, amp: number) => amp * ring(t, hit, 9) * Math.sin((t - hit) * 62);

function cam(target: Vec3, radius: number, az: number, el: number, fov = 30): CameraState {
  return { position: orbit(target, radius, az, el), target, fov };
}

/** The river cofferdam once every sheet is driven and the front wall is sectioned away */
const SEALED: Partial<CofferdamState> = { pileOffset: () => 0, frontCut: 1, walers: 1, struts: 1 };

// ===========================================================================
// 1. Hook: section block of a deep river, gleaming steel ring hovering above
// ===========================================================================
export const Cofferdam3DHookCutaway: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, p } = useClock(sceneFrames);
  const hit = CUES.hook.splash;
  const hover = 5.35 + 0.55 * (1 - easeOutCubic(range(t, 0, 3.2))) + 0.07 * Math.sin(t * 1.25) - 0.3 * easeInOutSine(p);
  const rush = easeInOutSine(range(t, 5.4, 7.2));
  const splashes: SplashEvent[] = [
    [-1.1, -0.35],
    [0.5, -0.2],
    [1.45, -1.2],
    [-0.4, -2.3],
  ].map(([x, z], i) => ({ x, z, age: t - hit - 0.02 * i, power: i === 1 ? 1.5 : 0.95 }));

  return (
    <CofferdamStage
      camera={cam([0, 2.35, -1.7], lerp(31.5, 28.5, easeInOutSine(p)), lerp(-0.66, 0.5, easeInOutSine(p)), lerp(0.24, 0.33, p))}
      state={{
        t,
        flow: 1 + 1.1 * rush,
        pileOffset: () => hover - DIM.pileToe,
        pileScale: 0.36,
        guideFrame: hover + 1.55,
        splashes,
      }}
    />
  );
};

// ===========================================================================
// 2. Sheet piles: one interlocked pair lands every 0.3 s, box closes on the thud
// ===========================================================================
const pileHit = (i: number) =>
  i === PAIR_COUNT - 1 ? CUES.piles.boxSealed : CUES.piles.firstHit + CUES.piles.interval * i;
const pileProud = (i: number) => 0.3 + 0.42 * (0.5 + 0.5 * Math.sin(i * 2.7 + 0.8));
const DROP = 0.6;

export const Cofferdam3DSheetPiles: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, p } = useClock(sceneFrames);
  const splashes: SplashEvent[] = [];
  for (let i = 0; i < PAIR_COUNT; i++) {
    const [x, z] = pairMid(i);
    splashes.push({ x, z, age: t - pileHit(i), power: i === PAIR_COUNT - 1 ? 1.5 : 0.7 });
  }
  const up = easeInOutCubic(range(t, 4.7, 8.6));
  const sealed = CUES.piles.boxSealed;
  const target: Vec3 = [0, lerp(2.55, 2.75, up) + shake(t, sealed, 0.035), -1.6];

  return (
    <CofferdamStage
      camera={cam(target, lerp(30, 26.5, up), lerp(0.5, -0.42, easeInOutSine(p)), lerp(0.36, 0.72, up))}
      state={{
        t,
        pileOffset: (i) => {
          const hit = pileHit(i);
          if (t < hit - DROP) return null;
          const proud = pileProud(i);
          if (t < hit) return proud + 8.5 * (1 - slamTo(t, hit, DROP, 1.9));
          // Each sheet bites, then the whole wall is pressed level after the box closes
          const bite = 0.07 * ring(t, hit, 11);
          return (proud + bite) * (1 - easeInOutCubic(range(t, sealed + 0.25 + 0.11 * i, sealed + 1.35 + 0.11 * i)));
        },
        pileGlow: (i) => ring(t, pileHit(i), 6.5) + 0.5 * ring(t, sealed, 4),
        craneLift: (i) => {
          const dt = t - pileHit(i);
          if (dt < 0) return 0.03;
          return dt > 1.35 ? null : 0.03 + 7.5 * dt * dt;
        },
        splashes: splashes.filter((s) => s.age >= 0),
      }}
    />
  );
};

// ===========================================================================
// 3. Bracing snaps in, then the pumps drain the box while the river stays high
// ===========================================================================
export const Cofferdam3DBracingPump: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const { width, height } = useVideoConfig();
  const { walersLock, strutsSnap, pumpStart } = CUES.brace;
  const drain = easeInOutSine(range(t, pumpStart, dur - 0.75));
  const level = lerp(DIM.water, 0, drain);
  const push = easeInOutCubic(range(t, 2.4, dur));
  const lock = shake(t, walersLock, 0.022) + shake(t, strutsSnap, 0.022);
  const camera = cam([0, lerp(2.45, 2.0, push) + lock, -1.3], lerp(26.5, 21.5, push), lerp(-0.46, 0.2, easeInOutSine(t / dur)), lerp(0.42, 0.3, push));
  const pumping = range(t, pumpStart, pumpStart + 0.25) * (1 - range(t, dur - 0.7, dur - 0.25));

  const top = project(camera, [2.12, DIM.water, 0.04], width, height);
  const bottom = project(camera, [2.12, level, 0.04], width, height);
  const show = range(t, pumpStart + 0.15, pumpStart + 0.55);
  const feet = Math.round(40 * drain);

  return (
    <CofferdamStage
      camera={camera}
      state={{
        t,
        pileOffset: () => 0,
        frontCut: easeInOutCubic(range(t, 0.04, 0.46)),
        walers: slamTo(t, walersLock, 0.42, 2),
        struts: t < strutsSnap - 0.5 ? 0 : Math.max(0.002, slamTo(t, strutsSnap, 0.5, 2.2)),
        pump: easeOutCubic(range(t, 1.9, 2.8)),
        jet: pumping,
        pitWater: drain >= 1 ? null : level,
        pitFoam: 0.55 * pumping,
        workLights: range(drain, 0.3, 0.95),
      }}
    >
      <AbsoluteFill style={{ opacity: show, pointerEvents: 'none' }}>
        <svg width={width} height={height}>
          <g stroke={AMBER} strokeWidth={3} strokeLinecap="round">
            <line x1={top[0]} y1={top[1]} x2={bottom[0]} y2={bottom[1]} />
            <line x1={top[0] - 15} y1={top[1]} x2={top[0] + 15} y2={top[1]} />
            <line x1={bottom[0] - 15} y1={bottom[1]} x2={bottom[0] + 15} y2={bottom[1]} />
          </g>
        </svg>
        <div
          style={{
            position: 'absolute',
            left: bottom[0],
            top: (top[1] + bottom[1]) / 2,
            transform: 'translate(20px, -50%)',
            fontFamily: '"Inter", "SF Pro Display", "Helvetica Neue", system-ui, sans-serif',
            fontSize: 34,
            fontWeight: 700,
            fontVariantNumeric: 'tabular-nums',
            letterSpacing: '0.02em',
            color: '#FFFFFF',
            whiteSpace: 'nowrap',
            textShadow: '0 2px 12px rgba(4,9,16,0.95)',
          }}
        >
          {feet} FT
        </div>
      </AbsoluteFill>
    </CofferdamStage>
  );
};

// ===========================================================================
// 4. Mud clears to bedrock, then the rebar cage stacks upward layer by layer
// ===========================================================================
export const Cofferdam3DExcavateRebar: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const { mudBreak, matClick, cageLock } = CUES.rebar;
  const rise = easeInOutSine(range(t, 4.0, dur - 0.4));
  const kick = shake(t, mudBreak, 0.05) + shake(t, matClick, 0.018) + shake(t, cageLock, 0.028);
  const hoops = t < cageLock ? slamTo(t, cageLock, 0.4, 1.6) * 0.999 : 1 + 35 * range(t, cageLock + 0.05, dur - 0.7);

  return (
    <CofferdamStage
      camera={cam(
        [0, lerp(1.75, 2.75, rise) + kick, -1.3],
        lerp(20.5, 27, rise),
        lerp(0.26, -0.44, easeInOutSine(t / dur)),
        lerp(0.36, 0.3, rise)
      )}
      state={{
        t,
        ...SEALED,
        pitWater: null,
        pump: 1 - Math.pow(range(t, 0, 0.55), 2),
        mud: t < mudBreak ? 0 : Math.max(0.004, range(t, mudBreak, matClick - 0.12)),
        workers: 1,
        workLights: 1,
        rebarMat: slamTo(t, matClick, 0.42, 2),
        rebarBars: range(t, matClick + 0.12, 7.2),
        rebarHoops: hoops,
      }}
    />
  );
};

// ===========================================================================
// 5. Concrete rises around the rebar, cures, and the river is let back in
// ===========================================================================
export const Cofferdam3DConcretePour: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const { start, floodBack } = CUES.pour;
  const pour = easeInOutSine(range(t, start, 3.75));
  const flood = range(t, floodBack, dur + 0.2);
  const wide = easeInOutSine(range(t, 0.6, 4.2));
  const inflow = range(t, floodBack, floodBack + 0.16) * (1 - range(t, dur - 0.9, dur - 0.2));

  return (
    <CofferdamStage
      camera={cam(
        [0, lerp(1.7, 2.6, wide) + shake(t, floodBack, 0.02), -1.3],
        lerp(20, 27.5, wide),
        lerp(-0.4, 0.36, easeInOutSine(t / dur)),
        lerp(0.38, 0.27, wide)
      )}
      state={{
        t,
        ...SEALED,
        strutLift: 11 * Math.pow(range(t, 5.3, 7.1), 2.2),
        struts: t > 7.1 ? 0 : 1,
        mud: 1,
        rebarMat: 1,
        rebarBars: 1,
        rebarHoops: 36,
        workLights: 1 - range(t, 4.1, 5.0),
        form: 1,
        formOpen: range(t, 3.85, 4.75),
        concrete: t < start ? DIM.rockTop : lerp(DIM.rockTop, DIM.pierTop, pour),
        cure: range(t, 3.4, 4.9),
        tremie: t < 4.05,
        riprap: range(t, 4.9, 7.6),
        pitWater: t < floodBack ? null : lerp(DIM.rockTop, 3.55, easeInOutSine(flood)),
        pitFoam: inflow,
        inflow,
        splashes: [
          { x: -0.75, z: -0.72, y: DIM.rockTop + 0.05, age: t - floodBack, power: 1.7 },
          { x: -0.35, z: -0.6, y: DIM.rockTop + 0.05, age: t - floodBack - 0.1, power: 1.2 },
        ],
      }}
    />
  );
};

// ===========================================================================
// 6. Piles slide straight out, the deck settles on its bearings, proud orbit
// ===========================================================================
export const Cofferdam3DExtractionReveal: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, p } = useClock(sceneFrames);
  const { pilesRelease, deckLands } = CUES.finale;
  const lift = (i: number) => {
    const d = t - pilesRelease - 0.022 * ((i * 5) % PAIR_COUNT);
    return d <= 0 ? 0 : 0.09 * easeOutCubic(d / 0.1) + 14 * Math.pow(clamp01(d / 1.55), 2.3);
  };
  const hang = 0.24;
  const deck =
    t < 1.95
      ? null
      : t < 2.52
        ? hang + 6.5 * (1 - easeOutCubic(range(t, 1.95, 2.52)))
        : hang * (1 - slamTo(t, deckLands, deckLands - 2.52, 2));
  const gone = t > 2.35;

  return (
    <CofferdamStage
      camera={cam(
        [0, lerp(2.6, 2.75, p) + shake(t, deckLands, 0.045) + shake(t, pilesRelease, 0.02), -1.5],
        lerp(28.5, 30.5, easeInOutSine(range(t, 0.4, 3.4))) - 1.8 * easeInOutSine(range(t, 4.2, 8.2)),
        lerp(0.4, -0.62, easeInOutSine(p)),
        lerp(0.25, 0.31, easeInOutSine(p))
      )}
      state={{
        t,
        pileOffset: (i) => (gone ? null : lift(i)),
        pileGlow: () => 0.7 * ring(t, pilesRelease, 5),
        frontCut: 1,
        walers: gone ? 0 : 1,
        braceLift: lift(0),
        mud: 1,
        concrete: DIM.pierTop,
        cure: 1,
        riprap: 1,
        pitWater: lerp(3.55, DIM.water, easeInOutSine(range(t, 0, 1.1))),
        pitFoam: 0.7 * (1 - range(t, 0.9, 2.6)),
        deck,
        lamps: easeInOutSine(range(t, deckLands + 0.35, deckLands + 1.3)),
        splashes: [
          { x: -1.6, z: -0.7, age: t - pilesRelease, power: 0.8 },
          { x: 1.6, z: -1.6, age: t - pilesRelease - 0.08, power: 0.8 },
          { x: 0.2, z: -2.5, age: t - pilesRelease - 0.16, power: 0.8 },
          { x: 0, z: -1.3, age: t - deckLands, power: 0.9 },
        ],
      }}
    />
  );
};
