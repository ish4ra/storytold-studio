/** The sets: a candlelit German parapet seen across No Man's Land, and the lane between both trenches */
import * as THREE from 'three';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { mulberry } from '../cable3d/geometry';
import { at, barbedWire, Builder, coil, drift, field, fir, KIND, plank, post, tube, wall, Wick, wireFence } from './build';

const SNOW = { col: '#ffffff', kind: KIND.snow, snow: 1 };

export interface TreeInfo {
  wicks: Wick[];
  /** Where this tree's light sits */
  lamp: Vec3;
  x: number;
  /** 0 = nearest ridge, 1 and 2 = trenches farther off */
  ridge: number;
  hero: boolean;
}
export interface RidgeSet {
  geo: THREE.BufferGeometry;
  trees: TreeInfo[];
  ground: (x: number, z: number) => number;
}

export const RIDGE_Z = -6.2;
export const HERO: Vec3 = [0.34, 1.3, RIDGE_Z + 0.02];
const cache = new Map<string, unknown>();
function once<T>(id: string, make: () => T): T {
  if (!cache.has(id)) cache.set(id, make());
  return cache.get(id) as T;
}

const centre = (w: Wick[], forward: number): Vec3 => {
  const c = w.reduce((s, q) => [s[0] + q.p[0], s[1] + q.p[1], s[2] + q.p[2]], [0, 0, 0]).map((v) => v / w.length) as Vec3;
  return [c[0], c[1], c[2] + forward];
};

/** `solo` = thumbnail version: one single tree on the ridge */
export function ridgeSet(solo = false): RidgeSet {
  return once(`ridge${solo}`, () => {
    const b = new Builder();
    const g = (x: number, z: number) => {
      const d = z - RIDGE_Z;
      let y = drift(x, z) + 0.40 * Math.exp(-Math.pow((d - 0.2) / 0.62, 2)) * (1 + 0.28 * Math.sin(x * 1.7 + 0.6));
      // Old shell holes softened by the snow
      y -= 0.24 * Math.exp(-((x + 0.9) ** 2 + (z + 3.0) ** 2) / 0.5) - 0.07 * Math.exp(-Math.pow(Math.hypot(x + 0.9, z + 3.0) - 1.0, 2) / 0.05);
      if (d < -0.24) y += Math.min(1, (-d - 0.24) / 0.3) * 0.82;
      if (d < -1.2) y += 0.098 * (-d - 1.2) + 0.16 * Math.sin(x * 0.5 + z * 0.4);
      return y;
    };
    b.push(field(g, [-26, 26], [-60, 3], 170, 300, 2.3), SNOW);
    // Offset so no picket stands in front of the hero tree
    b.frame = at([0.36, 0.06, RIDGE_Z]);
    wall(b, { length: 9, height: 1.02, seed: 14, boards: 5 });
    const trees: TreeInfo[] = [];
    const rnd = mulberry(5);
    const plant = (x: number, y: number, z: number, h: number, ridge: number, hero: boolean, seed: number) => {
      const wicks = fir(b, at([x, y, z], [0, rnd() * 6, 0.05 * (rnd() - 0.5)]), {
        height: h, seed, detail: hero ? 1 : ridge ? 0.12 : 0.55, candles: hero ? 15 : ridge ? 6 : 8,
      });
      trees.push({ wicks, lamp: centre(wicks, 0.16 + h * 0.2), x, ridge, hero });
    };
    b.frame = new THREE.Matrix4();
    plant(HERO[0], HERO[1] - 0.1, HERO[2] - 0.12, solo ? 1.34 : 1.08, 0, true, 21);
    if (!solo) {
      ([[-1.72, 0.66], [-1.02, 0.78], [-0.4, 0.56], [1.12, 0.7], [1.8, 0.62]] as const).forEach(([x, h], i) => plant(x, 1.16, RIDGE_Z - 0.13 + 0.05 * (i % 2), h, 0, false, 31 + i));
      // The next trenches back, on rising ground
      for (const [ridge, z, step] of [[1, -14.5, 1.05], [2, -25, 1.75]] as const) {
        const y0 = g(0, z) + (ridge === 1 ? 0.5 : 0.9);
        b.frame = at([0, y0 - 0.75, z]);
        wall(b, { length: 22, height: 0.95, seed: 50 + ridge, boards: 3, postGap: 1.1 });
        b.frame = new THREE.Matrix4();
        for (let i = 0; i < 5; i++) plant((i - 2 + 0.3 * (rnd() - 0.5)) * step + 0.2, y0 + 0.2, z - 0.1, 0.72 + 0.3 * rnd(), ridge, false, 70 + ridge * 10 + i);
      }
    } else {
      b.frame = at([0, 1.6, -16]);
      wall(b, { length: 24, height: 0.95, seed: 51, boards: 3, postGap: 1.2 });
      b.frame = new THREE.Matrix4();
    }
    // Wire: a belt in the middle distance and frosted strands right in front of the lens
    wireFence(b, { posts: [[-3.2, 0, -3.5], [-1.45, 0, -3.35], [0.1, 0, -3.6], [1.5, 0, -3.4], [3.1, 0, -3.55]], heights: [0.95, 1.05, 0.8, 1.0, 0.9], strands: [0.5, 0.86], seed: 8, coil: 0.26, thickness: 0.0052, ground: g });
    wireFence(b, { posts: [[-1.7, 0, -1.0], [-0.56, 0, -0.92], [0.72, 0, -1.02], [1.9, 0, -1.0]], heights: [1.1, 1.0, 1.06, 1.0], strands: [0.42, 0.66, 0.9], seed: 19, coil: 0.24, thickness: 0.0042, ground: g });
    return { geo: b.build(), trees, ground: g };
  });
}

export interface LaneSet {
  geo: THREE.BufferGeometry;
  trees: TreeInfo[];
  lanterns: Vec3[];
}
export const LANE_X = 2.05;

/** No Man's Land as a lane: German wall and its trees on the left, British wall and lanterns on the right */
export function laneSet(): LaneSet {
  return once('lane', () => {
    const b = new Builder();
    const g = (x: number, z: number) => drift(x, z, 0.8) + 0.42 * Math.exp(-Math.pow((Math.abs(x) - LANE_X + 0.05) / 0.5, 2)) + (Math.abs(x) > LANE_X + 0.1 ? 0.9 : 0);
    b.push(field(g, [-14, 14], [-46, 7], 170, 260, 1.9), SNOW);
    b.frame = at([-LANE_X, 0.02, -12], [0, Math.PI / 2, 0]);
    wall(b, { length: 36, height: 1.34, seed: 91, boards: 6 });
    b.frame = at([LANE_X, 0.02, -12], [0, -Math.PI / 2, 0]);
    wall(b, { length: 36, height: 1.42, seed: 92, boards: 6 });
    b.frame = new THREE.Matrix4();
    const rnd = mulberry(17);
    const trees: TreeInfo[] = [];
    [1.7, 0.2, -1.5, -3.1, -4.9, -6.9, -9.2, -12, -15.5, -20].forEach((z, i) => {
      const near = i > 1 && i < 6;
      const wicks = fir(b, at([-LANE_X - 0.06, 1.44, z], [0, rnd() * 6, 0.06 * (rnd() - 0.5)]), { height: 0.62 + 0.34 * rnd(), seed: 200 + i, detail: near ? 0.7 : i < 8 ? 0.35 : 0.12, candles: near ? 11 : 7 });
      const c = centre(wicks, 0);
      trees.push({ wicks, lamp: [c[0] + 0.24, c[1], c[2]], x: z, ridge: 0, hero: i === 4 });
    });
    wireFence(b, { posts: [[-0.95, 0, -2.2], [-0.5, 0, -4.6], [-0.85, 0, -7.2], [-0.4, 0, -10.2]], heights: [0.75, 0.9, 0.85, 0.9], strands: [0.55, 0.9], seed: 61, thickness: 0.0046, ground: g });
    wireFence(b, { posts: [[1.0, 0, -1.2], [0.72, 0, -3.8], [1.05, 0, -6.4], [0.75, 0, -9.4]], heights: [0.85, 0.8, 0.95, 0.85], strands: [0.5, 0.88], seed: 62, thickness: 0.0046, ground: g });
    b.frame = at([-0.3, 0, -8.2], [0, 0.25, 0]);
    coil(b, [-0.7, 0, 0], 1.5, 0.3, 7, rnd, 0.005);
    const lanterns: Vec3[] = [-0.6, -4.0, -7.6, -11.6, -16.5].map((z) => [LANE_X - 0.02, 1.62, z] as Vec3);
    return { geo: b.build(), trees, lanterns };
  });
}

/** Picket with a crossbar that carries the meeting lantern; `hook` is where the lantern stands */
export function lanternPost(hook: Vec3, floor: number): THREE.BufferGeometry {
  return once('hang', () => {
    const b = new Builder();
    const rnd = mulberry(77);
    const top = hook[1] + 0.92;
    const wood = { col: '#33271d', kind: KIND.timber, seed: 0.4 };
    b.push(post(top - floor + 0.22, 0.048, rnd), wood, at([hook[0] - 0.5, floor - 0.1, hook[2] - 0.05], [0, 0, 0.03]));
    b.push(plank(0.86, 0.055, 0.05, rnd), wood, at([hook[0] - 0.24, top + 0.02, hook[2]], [0, 0, 0.035]));
    b.push(tube([[hook[0], top, hook[2]], [hook[0] + 0.004, top - 0.25, hook[2]], [hook[0], hook[1] + 0.4, hook[2]]], 0.004, 6), { col: '#2b2622', kind: KIND.wire, snow: 0.3 });
    return b.build();
  });
}

/** Open snowfield with a belt of wire that has been parted in the middle */
export function fieldSet(): { geo: THREE.BufferGeometry; ground: (x: number, z: number) => number } {
  return once('field', () => {
    const b = new Builder();
    const g = (x: number, z: number) => drift(x, z, 0.7) * Math.min(1, 0.25 + Math.hypot(x, z + 6) * 0.2) + (z < -16 ? 0.05 * (-16 - z) * 0.5 : 0);
    b.push(field(g, [-34, 34], [-80, 5], 180, 280, 2.0), SNOW);
    wireFence(b, { posts: [[-3.3, 0, -1.9], [-1.95, 0, -1.7], [-0.72, 0, -1.55]], heights: [1.2, 1.05, 1.32], strands: [0.4, 0.66, 0.92], seed: 41, coil: 0.27, thickness: 0.0048, ground: g });
    wireFence(b, { posts: [[0.86, 0, -1.6], [2.1, 0, -1.8], [3.4, 0, -1.7]], heights: [1.24, 1.0, 1.15], strands: [0.4, 0.66, 0.92], seed: 42, coil: 0.27, thickness: 0.0048, ground: g });
    const rnd = mulberry(43);
    // Cut ends curling back from the gap
    for (const [x, s] of [[-0.7, 1], [0.84, -1]] as const)
      for (let i = 0; i < 3; i++) {
        const y = 0.42 + i * 0.34, L = 0.2 + 0.14 * rnd();
        barbedWire(b, (u) => [x + s * L * Math.sin(u * 2.0), y - 0.32 * u * u + 0.05 * Math.sin(u * 5 + i), -1.52 + 0.24 * u * u], 0.42, rnd, 0.0046);
      }
    for (const z of [-13, -24]) wireFence(b, { posts: Array.from({ length: 9 }, (_, i) => [-9 + i * 2.2 + 0.5 * rnd(), 0, z + rnd()] as Vec3), heights: Array.from({ length: 9 }, () => 0.8 + 0.5 * rnd()), strands: [0.5, 0.9], seed: 44 - z, thickness: 0.008, ground: g });
    return { geo: b.build(), ground: g };
  });
}

/** Low, close snow for the football vignette */
export function giftSet(): { geo: THREE.BufferGeometry; ground: (x: number, z: number) => number } {
  return once('gift', () => {
    const b = new Builder();
    const g = (x: number, z: number) => {
      const lane = Math.exp(-Math.pow((x - 0.03) / 0.4, 2));
      return drift(x, z, 0.5) * (1 - 0.85 * lane) * Math.min(1, 0.3 + 0.3 * Math.hypot(x, z));
    };
    b.push(field(g, [-30, 30], [-70, 2.4], 220, 320, 2.6), SNOW);
    wireFence(b, { posts: [[-3.4, 0, -4.6], [-1.7, 0, -4.4], [-0.5, 0, -4.9], [1.5, 0, -4.7], [3.2, 0, -4.5]], heights: [1.0, 1.15, 0.9, 1.1, 1.0], strands: [0.5, 0.88], seed: 71, coil: 0.26, thickness: 0.006, ground: g });
    return { geo: b.build(), ground: g };
  });
}
