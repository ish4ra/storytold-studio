import React from 'react';
import { easeInOutCubic, easeInOutSine, lerp, range } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { dunes, Fibers, MarineSnow, Seabed } from './CableParts';
import type { FiberPath, SeabedSpec } from './CableParts';
import { CableStage } from './CableStage';
import { CUES } from './cues';
import { mulberry } from './geometry';
import { SceneProps, useClock } from './util';

const FLOOR = -4.2;
const smooth = (x: number, a: number, b: number) => {
  const t = range(x, a, b);
  return t * t * (3 - 2 * t);
};
const cableZ = (x: number) => smooth(x, 5, 18) * (1.9 * Math.sin(x * 0.16 - 0.6) + 0.9 * Math.sin(x * 0.071 + 1));
/** Dunes flatten along the cable's corridor so no crest hides the line on its way to the horizon */
const calm = (x: number, z: number) => 1 - 0.72 * smooth(x, 9, 24) * Math.exp(-Math.pow((z - cableZ(x)) / 5, 2));
const ground = (x: number, z: number) => FLOOR + dunes(x, z, 1.15 * calm(x, z)) - 0.05 * Math.exp(-Math.pow((z - cableZ(x)) / 0.3, 2));
/** The line bridges small ripples instead of tracing them */
const rest = (x: number) => {
  let y = 0;
  for (let k = -3; k <= 3; k++) y += ground(x + k * 0.55, cableZ(x + k * 0.55)) / 7;
  return y + 0.1 + 0.06 * smooth(x, 12, 40);
};
const centreY = (x: number) => lerp(rest(x), 0.1 * Math.sin(x * 0.7), 1 - smooth(x, -3, 13));
const bed: SeabedSpec = { cableZ, cableLift: 0.08, cableY: centreY, range: [-8, 78], halfWidth: 34, height: ground, nodules: 900, seed: 11 };

/** Suspended and splayed near the lens, gathered into one line by the time it touches the floor */
function hookFibers(): FiberPath[] {
  const r = mulberry(42);
  return Array.from({ length: 17 }, (_, i) => {
    const a0 = (i / 17) * Math.PI * 2;
    const rho = 0.18 + 0.82 * Math.sqrt(r());
    const lay = 0.24 + 0.1 * r();
    return {
      radius: 0.017,
      segs: 520,
      s0: -14,
      path: (u: number): Vec3 => {
        const x = -14 + 90 * Math.pow(u, 1.25);
        const gather = 1 - smooth(x, -4, 11);
        const spread = 0.05 * (1 - 0.5 * smooth(x, 12, 40)) + 0.6 * gather * rho;
        const a = a0 + x * lay * (0.35 + gather);
        const z = cableZ(x);
        const y = centreY(x);
        return [x, y + Math.sin(a) * spread, z + Math.cos(a) * spread];
      },
    };
  });
}
const SPEED = 2.5;
const FREQ = 0.2;

export const Cable3DHookLight: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const pull = easeInOutCubic(range(t, CUES.hook.release - 0.35, 5.4));
  const drift = easeInOutSine(range(t, 0, dur));
  const glint = t < CUES.hook.glint ? 0 : Math.exp(-(t - CUES.hook.glint) * 5);
  const snap = t < CUES.hook.release ? 0 : Math.exp(-(t - CUES.hook.release) * 3.2);
  const from: CameraState = { position: [-1.7 + 0.3 * t, 0.34, 0.98], target: [0.6 + 0.3 * t, -0.2, -0.12], fov: 50 };
  const to: CameraState = { position: [-6.4 + 3.4 * drift, 0.7 + 1.3 * drift, 1.9 - 0.5 * drift], target: [9, -3.4, 0.2 + 0.5 * drift], fov: 46 };
  const mix = (a: Vec3, b: Vec3): Vec3 => [lerp(a[0], b[0], pull), lerp(a[1], b[1], pull), lerp(a[2], b[2], pull)];
  const camera: CameraState = {
    position: mix(from.position, to.position),
    target: mix(from.target, to.target),
    fov: lerp(from.fov, to.fov, pull),
    roll: lerp(0.62, 0.0, pull) + 0.03 * Math.sin(t * 0.7),
  };
  const gain = 1 + 1.2 * glint + 1.3 * snap;
  return (
    <CableStage
      camera={camera}
      lens={{ focus: lerp(1.3, 11, pull), aperture: lerp(14, 5, pull) }}
      bloom={lerp(0.5, 0.42, pull)}
      exposure={1.08}
      water={{ top: '#010709', bottom: '#010507', haze: '#0b6f8c', hazeGain: lerp(0.1, 0.07, pull), hazePos: [0.55, lerp(0.6, 0.66, pull)], hazeSize: 0.5 }}
    >
      <Seabed spec={bed} look={{ glow: 1.5 * gain, ambient: 0.35, fog: 0.05, width: 1.0, freq: FREQ, speed: SPEED, fogColor: '#02090c' }} />
      <Fibers build={hookFibers} look={{ freq: FREQ, speed: SPEED, gain, idle: 0.8, fog: 0.024 }} />
      <MarineSnow center={[lerp(1.5, 4, pull), lerp(0, -1.4, pull), 0]} box={[16, 9, 11]} count={1500} size={0.014} gain={1.5} drift={[0.05, -0.05, 0.03]} />
    </CableStage>
  );
};
