import React from 'react';
import { useSpoken } from '../../../documentary';
import { clamp01, easeInOutCubic, easeInOutSine, easeOutCubic, lerp, orbit, range } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { ring, shake, useClock } from '../cable3d/util';
import type { SceneProps } from '../cable3d/util';
import { Bench, CoreModel, DIM, Screwdriver, wedge } from './CoreModel';
import type { DriverPose } from './CoreModel';
import { CUES } from './cues';
import { DemonStage } from './DemonStage';
import { GapSheet, GhostShell, Halo, Neutrons, Shockwave } from './Fx';
import { MAT } from './materials';
import { FT, MARKS, PositionMap, useStencil } from './PositionMap';

const PITCH = 0.57;
const smooth = (t: number, a: number, b: number) => easeInOutSine(range(t, a, b));
interface Shot { target: Vec3; r: number; az: number; el: number; fov: number; roll?: number }
const shot = (s: Shot): CameraState => ({ target: s.target, position: orbit(s.target, s.r, s.az, s.el), fov: s.fov, roll: s.roll ?? 0 });
const blend = (a: Shot, b: Shot, k: number): Shot => ({
  target: a.target.map((v, i) => lerp(v, b.target[i], k)) as Vec3,
  r: lerp(a.r, b.r, k), az: lerp(a.az, b.az, k), el: lerp(a.el, b.el, k), fov: lerp(a.fov, b.fov, k), roll: lerp(a.roll ?? 0, b.roll ?? 0, k),
});
/** Camera path through timed poses, easing at every key */
function path(t: number, keys: [number, Shot][]): Shot {
  if (t <= keys[0][0]) return { ...keys[0][1] };
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) return blend(keys[i - 1][1], keys[i][1], easeInOutSine(range(t, keys[i - 1][0], keys[i][0])));
  return { ...keys[keys.length - 1][1] };
}

/** One screwdriver holds a silver shell off the core */
export const Demon3DHookScrewdriver: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const c = CUES.hook;
  // Two small settles on the blade: the clank, then the click
  const give = 0.05 * easeOutCubic(range(t, c.clank, c.clank + 0.1)) + 0.06 * easeOutCubic(range(t, c.click, c.click + 0.08));
  const roll = 0.1 + give * 3 + shake(t, c.clank, 0.05) + shake(t, c.click, 0.05);
  const w = wedge(PITCH, 0, roll);
  const glint = at('blue', 4.26), flash = at('flash', 5.32);
  const ion = 0.16 + 0.03 * Math.sin(t * 7) + 0.22 * ring(t, c.click, 2.2) + 0.45 * smooth(t, glint - 0.5, flash) + 0.35 * ring(t, flash, 2);
  const cam = path(t, [
    [0, { target: [0.42, -0.30, 0.9], r: 11.6, az: -0.42, el: 0.11, fov: 40, roll: 0.02 }],
    [glint, { target: [0.32, 0.02, 1.0], r: 9.0, az: -0.36, el: 0.08, fov: 40, roll: 0 }],
    [dur, { target: [0.14, 0.12, 1.0], r: 7.2, az: -0.30, el: 0.06, fov: 40, roll: -0.01 }],
  ]);
  return (
    <DemonStage camera={shot(cam)} envTurn={0.10 * t} ion={0.03 * ion} ionAt={[0, 0.3, 0.6]} lens={{ focus: cam.r - 0.8, aperture: 7 }}>
      <Bench />
      <CoreModel state={w} />
      <GapSheet gain={1.5 * ion} tilt={w.tilt} time={t} />
      <Halo at={[0, 0.3, 0.3]} size={2.1} gain={0.9 * ion} />
    </DemonStage>
  );
};

/** Cutaway: the closer the shell, the more neutrons come back */
export const Demon3DCriticalGap: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const named = at('demon', 4.83), driver = at('screwdriver', 7.33), closing = at('closing', 9.65);
  // The shell comes down in careful steps
  const steps: [number, number][] = [[1.6, 0.16], [3.1, 0.16], [named - 0.2, 0.18], [6.2, 0.15], [driver + 0.8, 0.15], [closing - 0.1, 0.20]];
  const down = steps.reduce((k, [s, d]) => k + d * easeInOutCubic(range(t, s, s + 0.7)), 0);
  const base = wedge(PITCH, 0, 0.1), low = wedge(PITCH, 0, 1.15);
  const open = 1 - clamp01(down);
  const tilt = lerp(low.tilt * 0.9, base.tilt * 1.75, open);
  const d: DriverPose = { tip: [0, lerp(low.driver.tip[1] - 0.05, base.driver.tip[1] + 0.2, open), base.driver.tip[2]], pitch: lerp(PITCH - 0.02, PITCH + 0.10, open), roll: lerp(1.0, 0.0, open) };
  const grow = Math.pow(1 - open, 2.2);
  const pulse = 1 + 0.12 * Math.sin(t * (5 + 9 * grow));
  const cam = path(t, [
    [0, { target: [0, 0.05, 0], r: 13.0, az: -1.55, el: 0.32, fov: 38 }],
    [named, { target: [0, 0.05, 0], r: 10.2, az: -1.08, el: 0.24, fov: 38 }],
    [driver + 0.3, { target: [0.15, -0.02, 0.5], r: 11.6, az: -0.80, el: 0.20, fov: 38 }],
    [dur, { target: [0, 0.05, 0.1], r: 9.4, az: -0.98, el: 0.16, fov: 38 }],
  ]);
  const ping = ring(t, CUES.gap.tap, 2.5);
  return (
    <DemonStage camera={shot(cam)} envTurn={0.08 * t} ion={(0.03 + 0.42 * grow) * pulse} ionAt={[-0.9, 0.2, 0.5]} bloom={0.18} lens={{ focus: cam.r - 0.9, aperture: 4 }}>
      <Bench />
      <CoreModel state={{ tilt, driver: d, cutaway: true }} />
      <GhostShell gain={0.55 + 0.5 * ping} tilt={tilt} />
      <Neutrons time={t} crowd={0.05 + 0.10 * (1 - open) + 0.85 * grow} tilt={tilt} gain={1 + 0.6 * grow} />
      <Halo at={[0, 0, 0]} size={1.7 + 0.7 * grow} gain={(0.06 + 0.8 * grow + 0.25 * ping) * pulse} through />
    </DemonStage>
  );
};

/** The blade slides off the rim, and the shell drops */
export const Demon3DTheSlip: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const slip = at('slipped', CUES.slip.slipped), touched = at('touched', 0.8), critical = at('critical', 2.64), then = at('then', 3.54), frac = at('fraction', 4.52);
  const seal = Math.min(slip + 0.5, dur - 0.08);
  // A tremble that grows until the blade lets go, with two small creeps towards the edge
  const fear = range(t, CUES.slip.riser, slip) ** 2 * (t < slip ? 1 : 0);
  const creep = 0.10 * easeOutCubic(range(t, then, then + 0.25)) + 0.16 * easeOutCubic(range(t, frac, frac + 0.2));
  const go = easeOutCubic(range(t, slip, slip + 0.34));
  const slide = creep + 1.25 * go;
  const roll = 0.35 + 0.05 * Math.sin(t * 41) * fear + 0.5 * go;
  const held = wedge(PITCH, 0, 0.35), now = wedge(PITCH, creep, 0.35);
  // Resting on the blade, then in free fall until the rims meet
  const fall = range(t, slip + 0.07, seal) ** 2.2;
  const tilt = lerp(lerp(held.tilt, now.tilt, 0.6), 0, fall) + 0.0035 * Math.sin(t * 37) * fear;
  const d = wedge(PITCH, slide, roll).driver;
  const driver: DriverPose = { ...d, tip: [d.tip[0] + 0.006 * Math.sin(t * 47) * fear + 0.25 * go, d.tip[1] + 0.005 * Math.sin(t * 53) * fear - 0.15 * go, d.tip[2]], yaw: 0.10 * go };
  const ion = 0.18 + 0.5 * ring(t, touched, 2.4) + 0.9 * ring(t, critical, 1.8) + 0.3 * fear + 1.6 * fall * (t < seal ? 1 : 0.5);
  const cam = path(t, [
    [0, { target: [0.2, 0.15, 0.9], r: 10.0, az: -0.90, el: 0.10, fov: 38 }],
    [critical, { target: [0, 0.22, 1.2], r: 7.0, az: -0.98, el: 0.08, fov: 38 }],
    [then + 0.3, { target: [0, 0.26, 1.75], r: 4.5, az: -1.12, el: 0.09, fov: 38 }],
    [slip, { target: [0, 0.24, 1.90], r: 3.8, az: -1.16, el: 0.08, fov: 38, roll: 0.02 }],
    [dur, { target: [0, 0.16, 1.70], r: 4.9, az: -1.10, el: 0.08, fov: 38, roll: -0.015 }],
  ]);
  cam.target = [cam.target[0], cam.target[1] + shake(t, seal, 0.05), cam.target[2]];
  return (
    <DemonStage camera={shot(cam)} envTurn={-0.55 + 0.05 * t} ion={0.03 * ion} ionAt={[0, 0.2, 0.9]} lens={{ focus: cam.r - 0.05, aperture: lerp(5, 12, range(cam.r, 7, 3)) }}>
      <Bench />
      <CoreModel state={{ tilt, driver }} />
      <GapSheet gain={1.3 * ion} tilt={tilt} time={t} />
      <Halo at={[0, 0.2, 0.4]} size={1.9} gain={0.8 * ion} />
    </DemonStage>
  );
};

/** One flash that swells and decays (never a strobe), then the shell is thrown off and the light is gone */
export const Demon3DBlueFlash: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const boom = CUES.flash.boom, flip = at('flipped', CUES.flash.flipped), heat = at('heat', 4.28);
  const s = t - boom;
  const off = 1 - easeInOutCubic(range(t, flip + 0.04, flip + 0.5));
  const peak = s > 0 ? Math.min(1, s / 0.07) * Math.exp(-Math.max(0, s - 0.12) * 1.9) : 0;
  const hold = (s > 0 ? Math.min(1, s / 0.1) : 0) * (0.44 + 0.50 * Math.exp(-s * 0.9) + 0.06 * Math.sin(t * 9) + 0.14 * Math.exp(-((t - heat) ** 2) * 2.2)) * off;
  // Thrown sideways: up, over, and out to the left
  const k = Math.max(0, t - flip), go = 1 - Math.exp(-k * 1.9);
  const upper = { pos: [-7.2 * go, 7.4 * k * Math.exp(-k * 1.1) - 1.4 * go * go, 0.9 * go] as Vec3, rot: [0.5 * go, 0, 3.0 * go] as Vec3 };
  const cam = path(t, [
    [0, { target: [0, -0.1, 0], r: 8.6, az: -0.45, el: 0.20, fov: 40 }],
    [1.1, { target: [0, -0.3, 0], r: 12.6, az: -0.36, el: 0.34, fov: 40 }],
    [flip - 0.2, { target: [0, -0.2, 0], r: 10.6, az: -0.08, el: 0.36, fov: 40 }],
    [dur, { target: [-0.1, -0.1, 0], r: 8.2, az: 0.06, el: 0.46, fov: 40 }],
  ]);
  const hit = shake(t, boom, 0.16) + shake(t, flip, 0.07);
  cam.target = [cam.target[0] + hit * 0.4, cam.target[1] + hit, cam.target[2]];
  const seated = Math.min(1, hold);
  // The floodlights are drowned by the blue; afterwards the room is left dim
  const day = lerp(1, 0.74, range(t, boom, boom + 0.5)) * lerp(0.82, 1, off);
  const open = k > 0 ? go : 0;
  return (
    <DemonStage camera={shot(cam)} day={day} envTurn={0.1} ion={2.4 * hold + 5 * peak} ionAt={[0, 2.6, 2.6]} span={9} flash={1.15 * peak + 0.17 * seated} flashAt={[0.5, 0.53]} bloom={0.2 + 0.25 * peak} floor={0.3}>
      <Bench />
      <CoreModel state={{ tilt: 0, upper, driver: { tip: [1.9, DIM.bench + 0.38, 2.6], pitch: 0, yaw: 0.75, roll: 1.5 } }} />
      <Halo at={[0, 0, 0]} size={4.2 + 2.2 * peak} gain={2.0 * hold + 6 * peak} through />
      <Halo at={[0, 0, 0]} size={2.5} gain={(1.4 * hold + 5 * peak) * (1 - 0.6 * open)} color="#e6fbff" through />
      <GapSheet gain={5 * hold} tilt={0} time={t} reach={5.5} />
      <Shockwave t={s} hold={hold} />
    </DemonStage>
  );
};

/** His sketch of the room: seven lived, one did not */
export const Demon3DChalkMap: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const ready = useStencil();
  const first = CUES.map.click, doctors = at('doctors', 2.73), dose = at('dose', 4.03), seven = at('seven', 5.23), lived = at('lived', 5.81), died = at('slotin', CUES.map.thud);
  const n = MARKS.length;
  // Nearest the core last, so the eye lands on the bench
  const order = [5, 4, 2, 3, 1, 0, 6, 7];
  const start = (i: number) => first + (order[i] === 7 ? 7 : order[i]) * 0.24;
  const drawn = MARKS.map((_, i) => range(t, start(i), start(i) + 0.26));
  const calm = easeOutCubic(range(t, seven - 0.15, seven + 0.25)), alarm = easeOutCubic(range(t, died, died + 0.16));
  const tint = MARKS.map((_, i) => i === n - 1
    ? alarm * (1.15 + 0.55 * ring(t, died, 2.2) + 0.25 * Math.sin((t - died) * 5.2))
    : calm * (1.0 + 0.45 * ring(t, seven, 2.4) + 0.35 * ring(t, lived, 3) + 0.12 * Math.sin((t - seven) * 4.2)) * lerp(1, 0.9, alarm));
  const size = MARKS.map((m, i) => (i === n - 1 ? 0.22 + 0.12 * alarm + 0.05 * ring(t, died, 4) : m.ft === 3 ? 0.25 : 0.30));
  const sweep = t > doctors ? 0.6 + 15 * easeInOutSine(range(t, doctors, dose + 0.9)) : 0;
  const cam = path(t, [
    [0, { target: [0, 0, -1.6], r: 21.5, az: -0.26, el: 1.02, fov: 40 }],
    [doctors, { target: [0.15, 0, -2.1], r: 25.0, az: 0, el: 1.40, fov: 40 }],
    [died - 0.25, { target: [0.15, 0, -2.1], r: 24.0, az: 0, el: 1.45, fov: 40 }],
    [dur, { target: [0.15, 0, -2.05], r: 23.4, az: 0, el: 1.46, fov: 40 }],
  ]);
  return (
    <DemonStage camera={shot(cam)} day={lerp(1, 0.72, alarm)} keyAt={[-6, 11, -3]} span={11} ion={0} floor={0.1} bloom={0.22}>
      {ready ? (
        <PositionMap state={{ drawn, size, tint, rings: [0, 1, 2, 3].map((i) => easeInOutSine(range(t, doctors - 0.5 + 0.34 * i, doctors + 0.35 + 0.34 * i))), sweep, links: easeOutCubic(range(t, seven - 0.3, seven + 0.5)) }}>
          {/* Bench from above, to scale with the rings: under 2 ft square, the shells 9 in across */}
          <mesh position={[0, 0.15, 0]} scale={[1.55 * FT, 0.3, 1.55 * FT]} material={MAT.stand()} castShadow receiveShadow><boxGeometry /></mesh>
          <mesh position={[0, 0.32, 0]} scale={[1.7 * FT, 0.05, 1.7 * FT]} material={MAT.bench()} castShadow receiveShadow><boxGeometry /></mesh>
          <group position={[0, 0.345 + 0.1875, 0]} scale={(0.375 * FT) / DIM.R}>
            <CoreModel state={{ tilt: 0, noUpper: true, hideStand: true }} />
          </group>
          <group position={[0.22, 0.37, 0.06]} scale={0.07}><Screwdriver tip={[0, 0, 0]} pitch={0} yaw={0.5} roll={1.5} /></group>
        </PositionMap>
      ) : null}
    </DemonStage>
  );
};
