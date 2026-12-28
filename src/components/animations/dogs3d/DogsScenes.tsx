import React from 'react';
import { useSpoken } from '../../../documentary';
import { easeInOutCubic, easeInOutSine, easeOutCubic, lerp, range } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { ring, SceneProps, useClock } from '../cable3d/util';
import { CUES } from './cues';
import { DogLight } from './DogLight';
import { DogsStage } from './DogsStage';
import { Collar, COLLAR_AT, Doorway, Pawprint } from './Doorway';
import type { RoomLight } from './Doorway';
import { Dots } from './Kit';
import type { Put } from './Kit';
import { add, breath, hash, mix3 } from './moves';

export const DOG_AT: Vec3 = [-0.13, 0, -0.85];
export const DOG_YAW = 1.02;

/** Golden lights far beyond the doorway: every dog on Earth, going out one after another */
const farLights = (t: number, from: number, out: number, to: number) => (i: number, put: Put) => {
  const x = (hash(i, 1) - 0.5) * 13, up = Math.pow(hash(i, 2), 1.5), z = -10 - 9 * hash(i, 3);
  const born = from + 1.3 * hash(i, 4), dies = lerp(out, to, 0.72 * (0.5 + x / 13) + 0.28 * hash(i, 5));
  const on = easeOutCubic(range(t, born, born + 0.5)) * (1 - range(t, dies, dies + 0.28));
  if (on <= 0) return;
  const flare = 1 + 1.6 * Math.exp(-Math.pow((t - dies) * 9, 2)), tw = 0.75 + 0.25 * Math.sin(t * (2 + 3 * hash(i, 6)) + i);
  const k = on * tw * flare * (0.35 + 1.1 * hash(i, 7)), hot = hash(i, 8);
  put([x * (1 + (-z - 10) * 0.05), -0.25 + up * 6.8 + 0.05 * t, z], 0.95 * k, lerp(0.34, 0.66, hot) * k, lerp(0.03, 0.28, hot) * k, 0.11 + 0.20 * hash(i, 9) * hash(i, 10));
};

// ---------------------------------------------------------------- 1. the dog lets go, the collar stays
export const Dogs3DHookCollar: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const C = CUES.hook;
  const billion = at('Nearly', 4.7), vanish = at('vanished', 7.0), world = at('world', 9.1);
  const cool = easeInOutSine(range(t, 0.7, 2.6));
  const here = 1 - easeOutCubic(range(t, C.letGo, 1.5));
  const light: RoomLight = { warmth: 1 - cool, glow: { p: [DOG_AT[0], 0.45, DOG_AT[2]], k: here }, haze: lerp(0.030, 0.034, cool), sun: 1 - 0.35 * easeInOutSine(range(t, world, dur)) };
  // Down to the collar, up to the lights beyond the door, and back to the collar alone
  const k = easeInOutCubic(range(t, 0.9, 3.6)), up = easeInOutCubic(range(t, billion - 0.7, billion + 1.5)), back = easeInOutCubic(range(t, vanish + 0.7, dur + 0.4));
  let position = mix3([0.05, 0.62, 3.15], [0.16, 0.46, 1.42], k), target = mix3([0.02, 0.44, -1.0], [COLLAR_AT[0] - 0.13, 0.08, COLLAR_AT[2]], k);
  position = mix3(mix3(position, [0.10, 0.40, 2.10], up), [0.22, 0.42, 1.05], back);
  target = mix3(mix3(target, [0.08, 0.50, -1.0], up), [COLLAR_AT[0] - 0.09, 0.05, COLLAR_AT[2]], back);
  const camera: CameraState = { position: add(position, breath(t)), target, fov: 42 };
  // The band rocks once as it comes to rest on the clank
  const settle = t < C.clank ? 0.9 * easeInOutSine(range(t, 1.5, 1.9)) * (1 - Math.pow(range(t, 2.05, C.clank), 2)) : 0.16 * ring(t, C.clank, 7) * Math.cos((t - C.clank) * 24);
  return (
    <DogsStage camera={camera} haze bloom={0.75}>
      <Doorway light={light} />
      {t > billion - 0.3 ? <Dots n={900} each={farLights(t, billion - 0.2, vanish, vanish + 1.7)} order={2} /> : null}
      <Collar light={light} settle={settle} />
      {t < 7 ? <DogLight position={DOG_AT} yaw={DOG_YAW} age={Math.max(0, t - C.letGo)} span={0.95} reflect={1} shade={0.55} /> : null}
    </DogsStage>
  );
};

// ---------------------------------------------------------------- 6. a pawprint of stars beside the collar
export const Dogs3DEmptyDoorway: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const together = at('together', 3.1), hug = at('hug', 4.1), tell = at('tell', 6.0);
  const warm = 0.20 + 0.46 * easeInOutSine(range(t, 1.2, together + 0.9));
  const rise = Math.max(0, t - tell + 0.35);
  const print = easeOutCubic(range(t, -0.4, 0.8)) * (0.80 + 0.35 * Math.exp(-Math.pow((t - together - 0.3) * 1.6, 2)) + 0.35 * Math.exp(-Math.pow((t - hug - 0.2) * 2, 2)));
  const paw: Vec3 = [-0.035, 0, 0.02];
  const light: RoomLight = { warmth: warm, glow: { p: [paw[0], 0.10, paw[2]], k: 0.10 * print * (1 - range(rise, 0, 2.6)) }, haze: 0.026, sun: 0.50 };
  const k = easeInOutSine(range(t, 0, tell)), end = easeInOutCubic(range(t, tell - 0.3, dur + 0.5));
  const camera: CameraState = {
    position: add(mix3(mix3([0.20, 1.02, 1.42], [0.10, 0.92, 1.62], k), [0.06, 0.66, 2.30], end), breath(t)),
    target: mix3(mix3([0.14, 0.09, -0.12], [0.12, 0.13, -0.22], k), [0.09, 0.44, -0.70], end),
    fov: 42,
  };
  return (
    <DogsStage camera={camera} haze bloom={0.8}>
      <Doorway light={light} />
      <Collar light={light} position={[0.34, 0, -0.16]} />
      <Pawprint position={paw} yaw={-0.20} scale={0.185} gain={1.35 * print} age={rise} span={1.7} />
    </DogsStage>
  );
};
