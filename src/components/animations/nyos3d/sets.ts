/**
 * nyos3d documentary sets: more landscapes sliced from stacked cards like the Lake Nyos relief, plus card-model props.
 * Every set keeps its water at WATER_Y and is built once per browser tab.
 */
import * as THREE from 'three';
import { FACE_VERT, SUN_FRAG } from './shaders';
import {
  clamp01, Field, gnoise, Grid, mix, once, rnd, sampleField, sectionFaces, sliceTerraces, smooth, terraceMeshes, treadOf, WATER_Y,
} from './terrain';
import outline from './kivuOutline.json';
import { Card } from './cards';

export interface SetDef {
  key: string;
  grid?: Grid;
  height?: (x: number, z: number) => number;
  sigma?: number;
  /** No open water in this set */
  dry?: boolean;
  /** Static card props that also cast shadows */
  props?: () => THREE.BufferGeometry;
  /** Shadow box: centre and half width */
  sun: { centre: [number, number, number]; half: number };
  /** Ground mist: height of its floor and the distance its front has to travel to reach a point */
  mist?: { level: (x: number, z: number) => number; arc: (x: number, z: number) => number };
  /** Lowest point of the section face */
  bottom?: number;
}
export const fieldOf = (s: SetDef): Field => once(`${s.key}:field`, () => sampleField(s.height!, s.grid!, s.sigma ?? 3));
export const tilesOf = (s: SetDef): THREE.BufferGeometry[] =>
  s.grid ? once(`${s.key}:tiles`, () => sliceTerraces(fieldOf(s), s.grid!, undefined, Math.min(s.grid!.x0, s.grid!.z0) - 0.2)) : [];
export const propsOf = (s: SetDef): THREE.BufferGeometry | null => (s.props ? once(`${s.key}:props`, s.props) : null);
export const facesOf = (s: SetDef) => once(`${s.key}:faces`, () => sectionFaces(fieldOf(s), s.grid!, s.bottom ?? -30));
export const groundOf = (s: SetDef, x: number, z: number): number => treadOf(fieldOf(s), s.grid!, x, z);
/** Gas sheet over the whole set, drawn by the same shader as the Lake Nyos gas */
export const mistOf = (s: SetDef): THREE.BufferGeometry =>
  once(`${s.key}:mist`, () => {
    const g = s.grid!, d = 0.4, nx = Math.floor((g.nx * g.dx) / d), nz = Math.floor((g.nz * g.dx) / d), n = (nx + 1) * (nz + 1);
    const pos = new Float32Array(n * 3), fl = new Float32Array(n * 3), sl = new Float32Array(n * 2), idx: number[] = [];
    const lv = (i: number, j: number) => s.mist!.level(g.x0 + i * d, g.z0 + j * d);
    for (let j = 0, c = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++, c++) {
        const x = g.x0 + i * d, z = g.z0 + j * d;
        pos.set([x, 0, z], c * 3);
        fl.set([lv(i, j), s.mist!.arc(x, z), 0], c * 3);
        sl.set([(lv(i + 1, j) - lv(i - 1, j)) / (2 * d), (lv(i, j + 1) - lv(i, j - 1)) / (2 * d)], c * 2);
        if (i < nx && j < nz) idx.push(c, c + nx + 1, c + 1, c + 1, c + nx + 1, c + nx + 2);
      }
    const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    b.setAttribute('aFlow', new THREE.BufferAttribute(fl, 3));
    b.setAttribute('aSlope', new THREE.BufferAttribute(sl, 2));
    b.setIndex(idx);
    return b;
  });
/** Everything in the set that throws a shadow */
export function castersOf(s: SetDef, uCut: THREE.IUniform): { group: THREE.Group; material: THREE.ShaderMaterial } {
  const material = new THREE.ShaderMaterial({ vertexShader: FACE_VERT, fragmentShader: SUN_FRAG, uniforms: { uCut }, side: THREE.DoubleSide });
  const group = terraceMeshes(material, tilesOf(s));
  const p = propsOf(s);
  if (p) group.add(new THREE.Mesh(p, material));
  group.children.forEach((m) => (m.frustumCulled = false));
  return { group, material };
}

const bump = (d: number, w: number): number => Math.exp(-(d * d) / (w * w));

// ---------------------------------------------------------------- Subum: 1 unit = 2 m
/** Centre line of the village road */
export const lane = (z: number): number => 1.6 * Math.sin(z * 0.11 + 0.4) + 0.05 * z;
export interface Hut {
  x: number;
  z: number;
  turn: number;
  w: number;
  l: number;
  h: number;
}
/** The first house is Nkwain's in the opening shots */
export const HUTS: Hut[] = [
  { x: 5.4, z: 0.5, turn: -0.22, w: 2.5, l: 3.6, h: 1.62 },
  { x: -5.6, z: -4.5, turn: 0.34, w: 2.3, l: 3.2, h: 1.55 },
  { x: 6.6, z: -9.5, turn: -0.5, w: 2.4, l: 3.9, h: 1.6 },
  { x: -5.2, z: -13.8, turn: 0.12, w: 2.4, l: 3.3, h: 1.5 },
  { x: 5.6, z: -19, turn: 0.2, w: 2.2, l: 3.2, h: 1.55 },
  { x: -7.2, z: -23.5, turn: 0.5, w: 2.5, l: 3.6, h: 1.6 },
  { x: -7.4, z: 5.6, turn: -0.2, w: 2.5, l: 3.4, h: 1.6 },
  { x: 13.5, z: -4, turn: 0.9, w: 2.3, l: 3.2, h: 1.5 },
  { x: 13, z: -16.5, turn: -0.9, w: 2.3, l: 3.4, h: 1.5 },
  { x: -13.8, z: -9.5, turn: 1.0, w: 2.4, l: 3.3, h: 1.5 },
  { x: -14.5, z: -20, turn: -0.4, w: 2.2, l: 3.0, h: 1.5 },
  { x: 7.4, z: 11.5, turn: 0.3, w: 2.4, l: 3.5, h: 1.6 },
];
export const TREES: [number, number, number][] = [[10.2, -7, 1.2], [-10.4, -1.2, 1.35], [9.8, 4.8, 1.05], [-9.8, -17.8, 1.1], [10, -24, 1.3], [-12.2, 9.5, 1.25], [16.5, 3, 1.4], [-17.5, -4, 1.35], [17.5, -11, 1.15], [1.5, -31, 1.4], [-6, -31, 1.1], [14, 12, 1.2]];
const YARD = 1.5;
export const SUBUM: SetDef = {
  key: 'subum', dry: true, grid: { x0: -34, z0: -44, nx: 340, nz: 320, dx: 0.2 }, sigma: 3,
  mist: { level: () => 1.1, arc: (x, z) => z + 44 + 0.12 * Math.abs(x) },
  sun: { centre: [0, 1, -8], half: 34 },
  height: (x, z) => {
    const d = Math.abs(x - lane(z));
    const side = Math.max(0, Math.abs(x) - 15 - 3 * gnoise(x * 0.05, z * 0.05, 2)), back = Math.max(0, -z - 27);
    const hill = 0.36 * side + 0.003 * side * side + 0.32 * back;
    const n = gnoise(x * 0.07 + 3, z * 0.07, 4), m = gnoise(x * 0.2, z * 0.2 + 5, 8);
    const h = YARD + 0.10 + 0.34 * smooth(0.2, 1, n) + hill * (0.85 + 0.25 * n) + 0.5 * m * smooth(0, 5, side + back);
    // Sunken road, one card lower than the yards
    const road = smooth(1.9, 1.1, d);
    return mix(h, YARD - 0.22, road * smooth(-34, -26, z));
  },
  props: () => {
    const c = new Card();
    HUTS.forEach((h, i) => c.hut(h, groundOf(SUBUM, h.x, h.z), i));
    TREES.forEach(([x, z, s], i) => c.tree(x, groundOf(SUBUM, x, z), z, s, i));
    // Fences and jars, the ordinary things nobody touched
    for (let i = 0; i < 9; i++) c.post(9.2 + 0.25 * i, groundOf(SUBUM, 9.2, -1.6), 1.6 - i * 1.0, 0.62, i);
    for (let i = 0; i < 8; i++) c.post(-9.0 - 0.1 * i, groundOf(SUBUM, -9, -7), -2.4 - i * 1.0, 0.62, i + 20);
    c.jar(3.45, groundOf(SUBUM, 3.4, 1.9), 2.1, 0.3).jar(3.05, groundOf(SUBUM, 3.0, 1.6), 1.6, 0.22).jar(-3.6, groundOf(SUBUM, -3.6, -3), -2.9, 0.28);
    return c.build();
  },
};

// ---------------------------------------------------------------- Monoun: 1 unit = 2 m
/** Shoreline and the road that follows it */
export const shoreX = (z: number): number => -6.2 + 1.5 * Math.sin(z * 0.09 + 0.6) + 0.5 * Math.sin(z * 0.23);
export const roadX = (z: number): number => 0.2 + 1.1 * Math.sin(z * 0.075 + 0.5);
const ROAD_Y = 2.1;
export const MONOUN: SetDef = {
  key: 'monoun', grid: { x0: -40, z0: -46, nx: 340, nz: 340, dx: 0.2 }, sigma: 2.6,
  // Creeps off the water and across the road
  mist: { level: (x, z) => mix(WATER_Y, ROAD_Y - 0.1, smooth(0, 4, x - shoreX(z))), arc: (x, z) => x - shoreX(z) + 24 + 2 * gnoise(z * 0.1, 3, 4) },
  sun: { centre: [0, 1, -4], half: 34 },
  height: (x, z) => {
    const s = x - shoreX(z), d = Math.abs(x - roadX(z));
    if (s < 0) {
      // Far shore closes the lake
      const far = Math.max(0, -x - 30 + 3 * gnoise(1, z * 0.08, 6));
      return far > 0 ? WATER_Y - 0.4 + 0.42 * far : Math.max(-3, WATER_Y - 0.12 + 0.32 * s);
    }
    const n = gnoise(x * 0.09 + 7, z * 0.09, 5), m = gnoise(x * 0.24, z * 0.24, 9);
    const bank = mix(WATER_Y - 0.1, ROAD_Y + 0.1, smooth(0, 3.2, s));
    const up = Math.max(0, x - roadX(z) - 2.6);
    const h = bank + 0.30 * up + 0.004 * up * up + 0.55 * n * smooth(0, 7, up) + 0.4 * m * smooth(1, 6, up);
    return mix(h, ROAD_Y, smooth(2.5, 1.7, d));
  },
  props: () => {
    const c = new Card();
    for (let i = 0; i < 26; i++) {
      const z = -42 + i * 2.7 + rnd(i, 3), x = roadX(z) + 5 + 13 * rnd(i, 1);
      // Keep the camera's side of the road open
      if (z > -13 && z < 24 && x < roadX(z) + 13) continue;
      c.tree(x, groundOf(MONOUN, x, z), z, 0.9 + 0.7 * rnd(i, 2), i);
    }
    for (let i = 0; i < 70; i++) {
      const z = -40 + rnd(i, 5) * 62, x = shoreX(z) + 0.25 + 0.9 * rnd(i, 6);
      c.reeds(x, groundOf(MONOUN, x, z), z, 0.5 + 0.5 * rnd(i, 7), i);
    }
    return c.build();
  },
};

// ---------------------------------------------------------------- the two lakes side by side, in section
/** Depths to scale: Lake Monoun about 96 m, Lake Nyos 208 m. The gap between them is not. */
export const PAIR = { monoun: { x: -9.6, r: 2.9, bed: WATER_Y - 3.25 }, nyos: { x: 7.6, r: 5.2, bed: WATER_Y - 7.05 } };
export const TWO_LAKES: SetDef = {
  key: 'pair', grid: { x0: -26, z0: -20, nx: 260, nz: 140, dx: 0.2 }, sigma: 2, bottom: -26,
  sun: { centre: [0, 0, -4], half: 32 },
  height: (x, z) => {
    const n = gnoise(x * 0.12 + 2, z * 0.12, 3), m = gnoise(x * 0.33, z * 0.33, 6);
    let h = 3.0 + 1.5 * n + 0.5 * m + 0.09 * Math.max(0, -z);
    for (const l of [PAIR.monoun, PAIR.nyos]) {
      const r = Math.hypot(x - l.x, z * 1.15) * (1 + 0.05 * gnoise(x * 0.4, z * 0.4, 12));
      const q = r / l.r;
      if (q < 1) return l.bed + (WATER_Y - 0.02 - l.bed) * Math.pow(q, 5);
      h = mix(mix(WATER_Y, 3.6, Math.pow(smooth(l.r - 0.4, l.r + 1.3, r), 0.9)), h, smooth(l.r + 1.2, l.r + 4, r));
    }
    return h;
  },
};

// ---------------------------------------------------------------- Lake Kivu: 1 unit = 2 km, real shoreline, depth exaggerated
/** Kilometres east and north of the outline's origin -> set units. The section plane crosses the deep northern basin. */
export const kivuXZ = (e: number, n: number): [number, number] => [e / 2, -(n - 30) / 2];
export const KIVU_PLACES = { nyiragongo: kivuXZ(19.51, 61.84), goma: kivuXZ(17.28, 44.15), karongi: kivuXZ(29.52, 2.13) };
export const KIVU_BED = -6.0;
type Ring = [number, number][];
const toSet = (r: number[][]): Ring => r.map(([e, n]) => kivuXZ(e, n));
const SHORE = toSet(outline.shore), ISLAND = toSet(outline.island);
/** Signed distance to a closed outline: positive inside */
function inside(r: Ring, x: number, z: number): number {
  let d = 1e9, odd = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, az] = r[j], [bx, bz] = r[i];
    const dx = bx - ax, dz = bz - az;
    const t = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1));
    d = Math.min(d, (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2);
    if (bz > z !== az > z && x < ((ax - bx) * (z - bz)) / (az - bz) + bx) odd = !odd;
  }
  return Math.sqrt(d) * (odd ? 1 : -1);
}
export const KIVU: SetDef = {
  key: 'kivu', grid: { x0: -27, z0: -24, nx: 270, nz: 340, dx: 0.2 }, sigma: 1.1, bottom: -24,
  sun: { centre: [0, 0, 10], half: 40 },
  height: (x, z) => {
    const s = Math.min(inside(SHORE, x, z), -inside(ISLAND, x, z));
    const n = gnoise(x * 0.12 + 4, z * 0.12, 3), m = gnoise(x * 0.3, z * 0.3 + 9, 7);
    if (s > 0) return WATER_Y - 0.05 - (WATER_Y - KIVU_BED) * (1 - Math.exp(-s * mix(0.55, 1.5, smooth(12, -6, z)))) - 0.15 * m;
    const o = -s;
    // Rift shoulders east and west, the volcano field to the north
    const rift = 0.30 * o * smooth(-24, 0, x < 0 ? -x - 24 : x - 24);
    const [vx, vz] = KIVU_PLACES.nyiragongo;
    const v = Math.hypot(x - vx, z - vz), cone = 3.6 * Math.exp(-v / 4.2) - 0.9 * bump(v, 0.8);
    const w = Math.hypot(x - vx + 6.9, z - vz - 1.3), cone2 = 2.8 * Math.exp(-w / 4.2) - 0.7 * bump(w, 0.8);
    return WATER_Y + 0.08 + 1.5 * (1 - Math.exp(-o * 1.3)) + Math.min(1, o * 0.7) * (0.9 * n + 0.45 * m) + 0.10 * o + rift * 0.4 + cone + cone2;
  },
};

// ---------------------------------------------------------------- open water for the floating plant
export const WATT_BED = -9.6;
export const WATT: SetDef = {
  key: 'watt', grid: { x0: -34, z0: -30, nx: 340, nz: 160, dx: 0.2 }, sigma: 3, bottom: -16,
  sun: { centre: [0, 1, -4], half: 26 },
  height: (x, z) => {
    const n = gnoise(x * 0.1, z * 0.1, 5), m = gnoise(x * 0.27 + 3, z * 0.27, 8);
    // Rwandan shore along the back
    const far = -z - 21 + 2.4 * n + 0.08 * Math.abs(x);
    if (far > 0) return WATER_Y - 0.1 + 0.40 * far + 0.6 * m * smooth(0, 3, far);
    return WATT_BED + 0.5 * n + 0.25 * m + Math.max(0, far + 9) * 1.1;
  },
};

/** A bare studio: no ground at all */
export const STUDIO: SetDef = { key: 'studio', sun: { centre: [0, 0, 0], half: 20 } };
