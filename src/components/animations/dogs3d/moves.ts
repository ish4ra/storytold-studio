import { lerp } from '../brain3d/Brain3DStage';
import type { Vec3 } from '../brain3d/Brain3DStage';

export const mix3 = (a: Vec3, b: Vec3, k: number): Vec3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** Handheld breath: slow, tiny and deterministic */
export const breath = (t: number, a = 0.006): Vec3 => [a * Math.sin(t * 0.9), a * 0.8 * Math.sin(t * 1.3 + 1), 0];
/** Cheap stable hash in 0..1 */
export const hash = (i: number, k: number): number => {
  const v = Math.sin(i * 127.1 + k * 311.7 + 0.37) * 43758.5453;
  return v - Math.floor(v);
};
