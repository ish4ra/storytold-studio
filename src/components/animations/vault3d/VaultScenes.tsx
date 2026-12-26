import React from 'react';
import { clamp01, easeInOutCubic, easeInOutSine, easeOutCubic, lerp, orbit, range } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { ring, shake, slamTo, useClock } from '../cable3d/util';
import type { SceneProps } from '../cable3d/util';
import { CUES } from './cues';
import { AbsoluteFill, interpolate, useVideoConfig } from 'remotion';
import { useAnton } from '../voice3d/VoiceStage';
import { BOLT_ANGLES, DIM } from './geometry';
import { CRIMSON } from './materials';
import { Halo, Sparks } from './parts';
import { BAR_X, MODULE_Y, TimeLock } from './TimeLock';
import { VaultModel } from './VaultModel';
import { VaultStage } from './VaultStage';

/** Back face of the pane: where the drill point stops */
export const PANE_BACK = DIM.paneZ - DIM.paneT / 2;
const smooth = (t: number, a: number, b: number) => easeInOutSine(range(t, a, b));
interface Shot { target: Vec3; r: number; az: number; el: number; fov: number; roll?: number }
const shot = (s: Shot): CameraState => ({ target: s.target, position: orbit(s.target, s.r, s.az, s.el), fov: s.fov, roll: s.roll ?? 0 });
const blend = (a: Shot, b: Shot, k: number): Shot => ({
  target: a.target.map((v, i) => lerp(v, b.target[i], k)) as Vec3,
  r: lerp(a.r, b.r, k), az: lerp(a.az, b.az, k), el: lerp(a.el, b.el, k), fov: lerp(a.fov, b.fov, k), roll: lerp(a.roll ?? 0, b.roll ?? 0, k),
});
/** Camera path through timed poses, easing at every key */
function path(t: number, keys: [number, Shot][], ease: (x: number) => number = easeInOutSine): Shot {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) return blend(keys[i - 1][1], keys[i][1], ease(range(t, keys[i - 1][0], keys[i][0])));
  return keys[keys.length - 1][1];
}
const TAU = Math.PI * 2;
const all = (v: number): [number, number, number, number] => [v, v, v, v];

export const Vault3DHookShatter: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t } = useClock(sceneFrames);
  const c = CUES.hook;
  // One clock for the trap: forward, back to whole, then forward again on "if a thief cracks it"
  const undo = easeInOutCubic(range(t, c.rewind, c.whole));
  const replay = t > c.recrack - 0.4;
  const crack = replay
    ? 1.9 * easeOutCubic(range(t, c.recrack, c.reburst + 0.1))
    : (t < c.crack ? 0 : 0.24 + 1.75 * easeOutCubic(range(t, c.crack, c.snap + 0.15))) * (undo >= 0.94 ? 1 - range(undo, 0.94, 1) : 1);
  const fwd = Math.max(0, t - c.snap);
  const burst = replay ? 0.62 * Math.max(0, t - c.reburst) : (0.10 * Math.min(1, fwd * 12) + 0.48 * fwd) * (1 - clamp01(undo / 0.93));
  const slack = replay ? Math.max(0, t - c.reburst) * 0.8 : (Math.min(fwd, c.rewind - c.snap) * 0.8 + 0) * (1 - clamp01(undo / 0.9));
  const bolt = replay ? slamTo(t, c.jam, 0.2, 2.6) : slamTo(t, c.slam, 0.22, 2.6) * (1 - easeInOutCubic(range(t, c.rewind + 0.1, c.whole - 0.1)));
  const alarm = replay ? bolt * (0.8 + 0.35 * ring(t, c.jam, 4)) : bolt * (0.75 + 0.5 * ring(t, c.slam, 5));
  const hit = shake(t, c.slam, 0.03) + shake(t, c.jam, 0.035);
  const biting = replay ? range(t, c.recrack - 0.5, c.recrack - 0.1) : 1 - undo;
  const drillZ = replay ? lerp(0.05, PANE_BACK, range(t, c.recrack - 0.4, c.recrack)) + 0.12 * range(t, c.reburst, c.reburst + 0.3) : lerp(0.05, lerp(PANE_BACK - 0.05, PANE_BACK, range(t, 0, c.crack)) + 0.12 * range(t, c.snap, c.snap + 0.3), 1 - undo);
  const cam = path(t, [
    [0, { target: [0.05, 0.12, 0.7], r: 3.7, az: 0.62, el: 0.16, fov: 40, roll: -0.03 }],
    [c.snap, { target: [0.12, 0.25, 0.7], r: 3.5, az: 0.55, el: 0.17, fov: 40, roll: -0.02 }],
    [c.slam + 0.1, { target: [0.35, 0.85, 0.45], r: 5.2, az: 0.42, el: 0.14, fov: 42 }],
    [c.rewind + 0.2, { target: [0.3, 0.8, 0.45], r: 5.6, az: 0.36, el: 0.12, fov: 42 }],
    [c.whole + 0.5, { target: [0, 0.1, 0.5], r: 6.2, az: -0.42, el: 0.1, fov: 42 }],
    [c.recrack, { target: [0, 0.05, 0.4], r: 7.4, az: -0.34, el: 0.14, fov: 42 }],
    [c.jam + 0.1, { target: [0, 0.1, 0.2], r: 10.4, az: -0.12, el: 0.1, fov: 42 }],
    [8.2, { target: [0, 0.1, 0.2], r: 10.9, az: 0.0, el: 0.08, fov: 42 }],
  ]);
  cam.target = [cam.target[0], cam.target[1] + hit, cam.target[2]];
  return (
    <VaultStage camera={shot(cam)} envTurn={0.12 * t} flash={0.16 * ring(t, c.slam, 6) + 0.2 * ring(t, c.jam, 5)} lens={{ focus: cam.r - 0.1, aperture: lerp(9, 3, range(cam.r, 4, 9)) }}>
      <VaultModel
        state={{
          face: 'inner', bolts: 1, relock: all(bolt), alarm, slack, hum: t < c.snap ? 0.012 * Math.sin(t * 90) * range(t, c.crack, c.snap) : 0,
          glass: { crack, burst, impact: [0, 0], glow: 1.15, hot: 0.9 * biting },
          drillZ, drillSpin: t * 46, drillHeat: 0.25 + 0.75 * biting, cableGlow: 0,
        }}
      />
      <Sparks at={[0, 0, PANE_BACK - 0.02]} dir={[0, 0.1, -0.7]} t={t} from={-0.5} to={c.snap} count={150} speed={3} />
      <Sparks at={[0, 0, PANE_BACK - 0.02]} dir={[0, 0.1, -0.7]} t={t} from={c.recrack - 0.05} to={c.reburst} count={70} speed={3} seed={9} />
      <Halo pos={[0, 0, DIM.paneZ + 0.1]} size={2.4} color="#34f5b0" gain={1.1 * ring(t, c.snap, 7) * (t < c.rewind ? 1 : 0) + 0.7 * ring(t, c.reburst, 6)} />
    </VaultStage>
  );
};

export const Vault3DLockingBolts: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const c = CUES.bolts;
  // Two strokes: the noses strike into the frame, then the cam rolls over dead centre and seats them
  const bolts = 0.56 * slamTo(t, c.engage, 1.35, 2.1) + 0.44 * slamTo(t, c.seat, 0.95, 2.4);
  const seat = easeOutCubic(range(t, 0, c.wheel));
  const wheel = -7.2 * (0.55 * easeInOutSine(range(t, c.wheel, c.engage)) + 0.45 * easeInOutCubic(range(t, c.engage + 0.1, c.seat))) + 0.035 * ring(t, c.seat, 6) * Math.sin((t - c.seat) * 40);
  const hit = shake(t, c.engage, 0.022) + shake(t, c.seat, 0.03);
  const cam = path(t, [
    [0, { target: [0, 0.1, 0.5], r: 8.4, az: 0.62, el: 0.2, fov: 42 }],
    [1.35, { target: [0.1, 0.4, 0.4], r: 7.2, az: 0.48, el: 0.16, fov: 42 }],
    [c.engage, { target: [0.75, 2.35, 0.1], r: 4.9, az: 0.34, el: -0.12, fov: 42, roll: 0.05 }],
    [c.seat + 0.1, { target: [0.85, 2.75, 0.05], r: 4.1, az: 0.16, el: -0.2, fov: 42, roll: 0.08 }],
    [c.sweep, { target: [1.7, 2.1, 0.05], r: 4.6, az: 0.42, el: -0.06, fov: 42, roll: 0.05 }],
    [5.7, { target: [1.2, 0.2, 0.1], r: 7.6, az: 0.5, el: 0.05, fov: 42 }],
    [dur, { target: [0, 0.1, 0.2], r: 10.6, az: 0.08, el: 0.06, fov: 42 }],
  ]);
  cam.target = [cam.target[0], cam.target[1] + hit, cam.target[2]];
  return (
    <VaultStage camera={shot(cam)} glass={false} envTurn={-0.1 + 0.1 * t} lens={{ focus: cam.r - 0.15, aperture: lerp(9, 2, range(cam.r, 4, 9)) }}>
      <VaultModel state={{ face: 'outer', bolts, wheel, doorZ: 0.55 * (1 - seat) }} />
      <Sparks at={[Math.cos(BOLT_ANGLES[2]) * 3.04, Math.sin(BOLT_ANGLES[2]) * 3.04, 0.18]} dir={[0.2, 0.7, 0.9]} t={t} from={c.engage} to={c.engage + 0.07} count={36} speed={2.4} seed={3} />
      <Sparks at={[Math.cos(BOLT_ANGLES[1]) * 3.04, Math.sin(BOLT_ANGLES[1]) * 3.04, 0.18]} dir={[0.5, 0.4, 0.9]} t={t} from={c.engage} to={c.engage + 0.07} count={36} speed={2.4} seed={8} />
    </VaultStage>
  );
};

export const Vault3DTripleTimelock: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const c = CUES.timelock;
  // Dead-beat escapement: every tick the whole train jumps one step and rests. From `gears` it runs faster.
  const ticks = t < c.gears ? Math.max(0, (t - c.tick) * 3) : (c.gears - c.tick) * 3 + (t - c.gears) * 6;
  const n = Math.floor(ticks);
  const step = n + easeOutCubic(range(ticks - n, 0, 0.55));
  const press = [c.tryOpen, 8.4, c.code].reduce((m, at) => Math.max(m, ring(t, at, 3.4) * range(t, at, at + 0.05)), 0);
  const jolt = shake(t, c.tryOpen, 0.016) + shake(t, c.code, 0.016);
  const cam = path(t, [
    [0, { target: [0.28, MODULE_Y[0] - 0.02, 0.05], r: 2.5, az: 0.46, el: 0.2, fov: 40, roll: -0.04 }],
    [c.gears, { target: [0.3, MODULE_Y[0] - 0.1, 0.05], r: 2.2, az: 0.24, el: 0.08, fov: 40 }],
    [3.3, { target: [0.25, MODULE_Y[1], 0.05], r: 3.1, az: -0.14, el: 0.06, fov: 40 }],
    [4.6, { target: [0.26, -0.3, 0], r: 8.2, az: -0.2, el: 0.08, fov: 40 }],
    [5.6, { target: [0.26, -0.3, 0], r: 8.5, az: -0.05, el: 0.06, fov: 40 }],
    [c.expires + 0.35, { target: [-0.5, MODULE_Y[1] - 0.1, 0.05], r: 2.0, az: 0.2, el: 0.1, fov: 40 }],
    [7.0, { target: [-0.46, MODULE_Y[1] - 0.1, 0.05], r: 1.95, az: 0.14, el: 0.08, fov: 40 }],
    [c.tryOpen + 0.1, { target: [BAR_X - 0.32, -2.3, 0.1], r: 3.7, az: 0.32, el: 0.16, fov: 40, roll: 0.03 }],
    [c.code, { target: [BAR_X - 0.36, -2.22, 0.1], r: 3.5, az: 0.12, el: 0.12, fov: 40, roll: 0.01 }],
    [dur, { target: [0.26, -0.35, 0], r: 8.4, az: 0.1, el: 0.06, fov: 40 }],
  ]);
  cam.target = [cam.target[0] + jolt, cam.target[1], cam.target[2]];
  return (
    <VaultStage camera={shot(cam)} glass={false} span={3.6} envTurn={0.35 + 0.08 * t} keyAt={[-4, 6, 9]} exposure={0.95} lens={{ focus: cam.r - 0.08, aperture: lerp(11, 2, range(cam.r, 2, 7)) }}>
      <TimeLock
        state={{
          drive: step * 0.0952, beat: (step * TAU) / 30, swing: 1.5 * Math.sin(ticks * Math.PI),
          hours: 46 - 0.35 * step, press, alarm: press, hold: ring(t, c.click, 0.9) + 0.35 * range(t, c.click, c.click + 0.1),
        }}
      />
      <Halo pos={[BAR_X, -2.36, 0.3]} size={0.7} color={press > 0.05 ? CRIMSON : '#10b981'} gain={press > 0.05 ? 0.9 * press : 0.9 * ring(t, c.click, 1.6)} />
    </VaultStage>
  );
};

/** Crimson LOCKED: two hard blinks on the slam, then it holds */
const LockedFlash: React.FC<{ t: number; at: number; until: number }> = ({ t, at, until }) => {
  useAnton();
  const { width, height } = useVideoConfig();
  const f = (t - at) * 30;
  if (f < 0) return null;
  const on = f < 3 || (f >= 5 && f < 8) || f >= 10 ? 1 : 0.12;
  const size = Math.min(width * 0.27, height * 0.2);
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', opacity: on * interpolate(t, [until - 0.12, until], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) }}>
      <div
        style={{
          fontFamily: 'Anton, "Bebas Neue", Impact, sans-serif', fontSize: size, lineHeight: 1, letterSpacing: '0.04em', color: '#FF4B4B',
          transform: `translateY(${-height * 0.045}px) scale(${1 + 0.16 * Math.exp(-f * 0.45)})`,
          textShadow: '0 0 34px rgba(239,68,68,0.85), 0 0 110px rgba(239,68,68,0.6), 0 8px 30px rgba(11,16,20,0.95), 0 2px 5px rgba(11,16,20,0.9)',
        }}
      >
        LOCKED
      </div>
    </AbsoluteFill>
  );
};

export const Vault3DGlassRelocker: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const c = CUES.trap;
  const bitten = c.shatter;
  const crack = t < bitten ? 0 : 0.35 + 1.7 * easeOutCubic(range(t, bitten, bitten + 0.35));
  const b = Math.max(0, t - bitten - 0.07);
  const burst = 0.07 * Math.min(1, b * 9) + 0.24 * Math.min(b, c.snap - bitten - 0.07) + 0.55 * Math.max(0, t - c.snap);
  const slack = 0.85 * Math.max(0, t - c.snap);
  const creep = 0.13 * easeInOutSine(range(t, c.snap + 0.1, c.slam - 0.15));
  const fire = (lag: number) => Math.max(creep, lerp(creep, 1, slamTo(t, c.slam + lag, 0.15, 2.4)));
  const relock: [number, number, number, number] = [fire(0.03), fire(0), fire(0.05), fire(0.02)];
  const alarm = range(t, c.slam - 0.02, c.slam + 0.03) * (0.9 + 0.5 * ring(t, c.slam, 4) + 0.1 * Math.sin(t * 7));
  const through = c.drill + 0.32;
  // Bulge, breakthrough of the armour, then a quick feed to the glass
  const drillZ = t < c.drill - 0.25 ? undefined : t < through ? lerp(DIM.floor - 0.35, DIM.floor + 0.08, range(t, c.drill - 0.25, through)) : lerp(DIM.floor + 0.08, PANE_BACK, easeInOutSine(range(t, through, bitten))) + 0.14 * range(t, bitten + 0.1, bitten + 0.5);
  const glow = range(t, c.cables, c.cables + 0.35) * (1 - range(t, c.drill, c.drill + 0.4));
  const ping = ring(t, c.ping, 3.2);
  const hit = shake(t, c.shatter, 0.02) + shake(t, c.snap, 0.02) + shake(t, c.slam, 0.045);
  const cam = path(t, [
    [0, { target: [0, 0.05, 0.4], r: 7.4, az: -0.5, el: 0.16, fov: 42 }],
    [1.6, { target: [0, 0.05, 0.55], r: 5.6, az: -0.34, el: 0.12, fov: 42 }],
    [c.cables, { target: [0.12, 0.25, 0.6], r: 4.9, az: 0.32, el: 0.18, fov: 42 }],
    [5.1, { target: [0.1, 0.6, 0.6], r: 5.0, az: 0.56, el: 0.2, fov: 42, roll: -0.02 }],
    [c.drill + 0.1, { target: [0.02, 0.05, 0.3], r: 4.3, az: 0.98, el: 0.16, fov: 42, roll: -0.03 }],
    [c.shatter, { target: [0.08, 0.05, 0.7], r: 3.5, az: 0.86, el: 0.14, fov: 42, roll: -0.03 }],
    [c.travel, { target: [0.2, 0.35, 0.7], r: 4.4, az: 0.5, el: 0.12, fov: 42 }],
    [c.slam - 0.35, { target: [0.12, 2.35, 0.1], r: 4.1, az: 0.36, el: -0.1, fov: 42, roll: 0.03 }],
    [c.slam + 0.15, { target: [0.08, 2.45, 0.1], r: 4.3, az: 0.3, el: -0.1, fov: 42, roll: 0.02 }],
    [c.slam + 1.05, { target: [0, 0.1, 0.2], r: 10.2, az: 0.12, el: 0.08, fov: 42 }],
    [dur, { target: [0, 0.1, 0.2], r: 10.8, az: 0.02, el: 0.06, fov: 42 }],
  ]);
  cam.target = [cam.target[0], cam.target[1] + hit, cam.target[2]];
  return (
    <AbsoluteFill>
      <VaultStage camera={shot(cam)} envTurn={-0.25 + 0.09 * t + 0.5 * easeOutCubic(range(t, c.ping, c.ping + 0.9))} flash={0.3 * ring(t, c.slam, 3.5)} lens={{ focus: cam.r - 0.1, aperture: lerp(9, 2, range(cam.r, 4, 9)) }}>
        <VaultModel
          state={{
            face: 'inner', bolts: 1, relock, alarm, slack, cableGlow: glow * (0.75 + 0.25 * Math.sin(t * 9)),
            hum: 0.011 * Math.sin(t * 95) * (0.5 * ping + glow + range(t, c.shatter, c.shatter + 0.1) * (t < c.snap ? 1 : 0)),
            glass: { crack, burst, impact: [0, 0], glow: 1.1 + 1.3 * ping, hot: range(t, through, bitten) },
            drillZ, drillSpin: t * 46, drillHeat: 1 - 0.6 * range(t, bitten + 0.5, bitten + 2),
          }}
        />
        <Sparks at={[0, 0, DIM.floor + 0.05]} dir={[0, 0.05, 0.9]} t={t} from={c.drill - 0.05} to={through + 0.25} count={130} speed={2.3} seed={12} />
        <Sparks at={[0, 0, PANE_BACK - 0.02]} dir={[0, 0.1, -0.7]} t={t} from={bitten - 0.12} to={bitten + 0.3} count={90} speed={3} seed={6} />
        <Halo pos={[0, 0, DIM.paneZ + 0.1]} size={2.3} color="#34f5b0" gain={1.1 * ring(t, bitten, 7)} />
        <Sparks at={[0, 3.02, 0.12]} dir={[0, 0.5, 1]} t={t} from={c.slam - 0.01} to={c.slam + 0.04} count={70} speed={5} seed={21} />
      </VaultStage>
      <LockedFlash t={t} at={c.slam + 0.03} until={dur} />
    </AbsoluteFill>
  );
};

export const Vault3DSealedForever: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const c = CUES.sealed;
  // The combination runs left, right, left, but nothing behind it answers
  const spin = 4.4 * easeInOutCubic(range(t, c.dial, 1.35)) - 3.1 * easeInOutCubic(range(t, 1.4, 2.05)) + 6.5 * easeInOutSine(range(t, 3.4, dur));
  const pull = 0.13 * slamTo(t, c.jam, 0.22, 1.6);
  const wheel = -(t < c.jam ? pull : 0.13 * Math.exp(-(t - c.jam) * 5) * Math.cos((t - c.jam) * 30)) - 0.05 * Math.max(ring(t, 3.72, 8) * Math.cos((t - 3.72) * 40), 0);
  const alarm = (0.62 + 0.2 * Math.sin(t * 3.1)) * range(t, 0, 0.3) + 0.8 * ring(t, c.jam, 3) + 0.35 * range(t, c.glow - 0.4, c.glow) ;
  const hit = shake(t, c.jam, 0.03);
  const cam = path(t, [
    [0, { target: [-0.36, 1.68, 0.45], r: 2.9, az: -0.42, el: 0.12, fov: 42, roll: -0.03 }],
    [1.5, { target: [-0.3, 1.64, 0.45], r: 2.7, az: -0.2, el: 0.08, fov: 42 }],
    [c.jam, { target: [0, 0.35, 0.6], r: 5.4, az: 0.28, el: 0.14, fov: 42 }],
    [c.pull, { target: [0, 0.3, 0.5], r: 6.0, az: 0.34, el: 0.13, fov: 42 }],
    [c.ask, { target: [0, 0.1, 0.2], r: 10.2, az: 0.24, el: 0.1, fov: 42 }],
    [dur, { target: [0, 0.1, 0.2], r: 12.2, az: -0.12, el: 0.05, fov: 42 }],
  ]);
  cam.target = [cam.target[0] + 0.5 * hit, cam.target[1] + hit, cam.target[2]];
  return (
    <VaultStage camera={shot(cam)} glass={false} envTurn={0.2 - 0.09 * t} flash={0.12 * ring(t, c.jam, 5)} lens={{ focus: cam.r - 0.15, aperture: lerp(9, 1.5, range(cam.r, 3, 9)) }}>
      <VaultModel state={{ face: 'closed', bolts: 1, relock: all(1), alarm, wheel, dial: spin }} />
    </VaultStage>
  );
};
