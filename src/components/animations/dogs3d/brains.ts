/** Two sculpted brains for the oxytocin bridge. Both face +z, +y up. The human one is the halfbrain3d cortex. */
import * as THREE from 'three';
import { getHemisphere, getHindbrain } from '../halfbrain3d/cortex';
import { fbm3 } from '../brain3d/brainData';
import { ellipsoid, meshSdf, Sdf, smax, smin, Solid, sstep } from '../voice3d/meshing';

const toGeo = (position: Float32Array, normal: Float32Array, index: Uint32Array, crest: Float32Array) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('aCrest', new THREE.BufferAttribute(crest, 1));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
};

let human: THREE.BufferGeometry[] | null = null;
export function getHumanBrain(): THREE.BufferGeometry[] {
  human ??= [getHemisphere(1, 6), getHemisphere(-1, 6), getHindbrain()].map((m) => toGeo(m.position, m.normal, m.index, m.crest));
  return human;
}

/**
 * Canine cortex. The folds follow real dog anatomy: gyri stacked as arches around the pseudosylvian fissure,
 * a cruciate groove across the front, and large olfactory bulbs ahead of it.
 */
const folds = (x: number, y: number, z: number): number => {
  const w = 0.15 * (fbm3(x * 3.6 + 3, y * 3.6, z * 3.6, 2) - 0.5) + 0.045 * (fbm3(x * 10 + 9, y * 10, z * 10, 2) - 0.5);
  const dy = y + 0.24, dz = (z - 0.02) * (z > 0.02 ? 0.66 : 0.56);
  const arch = Math.hypot(dy * 1.05, dz) + w;
  const c = 0.5 + 0.5 * Math.cos((arch / 0.112) * Math.PI * 2 + 0.6);
  const fissure = 1 - Math.exp(-Math.pow((z - 0.02 + 0.35 * dy) / 0.028, 2)) * sstep(0.40, 0.20, dy) * sstep(0.10, 0.22, x);
  const cruciate = 1 - Math.exp(-Math.pow((z - 0.36 + w) / 0.024, 2)) * sstep(0.10, 0.22, y) * sstep(0.30, 0.10, x);
  return Math.min(Math.pow(c, 0.55), fissure, cruciate);
};
const cortexForm: Sdf = (x, y, z) => {
  let d = ellipsoid(x, y, z, [0.17, 0.02, -0.06], [0.30, 0.33, 0.52]);
  d = smin(d, ellipsoid(x, y, z, [0.13, 0.03, 0.34], [0.185, 0.215, 0.30]), 0.10);
  d = smin(d, ellipsoid(x, y, z, [0.27, -0.16, -0.02], [0.17, 0.16, 0.30]), 0.05);
  return smax(smax(d, -(y + 0.30), 0.06), 0.014 - x, 0.025);
};
const bulb: Sdf = (x, y, z) => ellipsoid(x, y + 0.24 * (z - 0.70), z, [0.080, -0.085, 0.72], [0.070, 0.082, 0.175]);
const stem: Sdf = (sx, y, z) => {
  const x = Math.abs(sx);
  let d = ellipsoid(x, y, z, [0, -0.045, -0.60], [0.155, 0.185, 0.165]);
  d = smin(d, ellipsoid(x, y, z, [0.15, -0.09, -0.56], [0.13, 0.13, 0.135]), 0.03);
  // Brainstem running back and down
  const k = Math.min(1, Math.max(0, (-0.35 - z) / 0.55));
  return smin(d, Math.hypot(x, y + 0.27 + 0.20 * k * k) - lerp(0.105, 0.070, k) + (z > -0.10 ? (z + 0.10) : 0) + (z < -0.80 ? -0.80 - z : 0), 0.04);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

let dog: THREE.BufferGeometry[] | null = null;
export function getDogBrain(): THREE.BufferGeometry[] {
  if (dog) return dog;
  const deep = 0.040;
  const cortex: Sdf = (sx, y, z) => {
    const x = Math.abs(sx), d = cortexForm(x, y, z);
    if (d > 0.09) return Math.min(d, bulb(x, y, z));
    const outer = sstep(0.02, 0.10, x);
    return smin(d + deep * (1 - folds(x, y, z)) * outer, bulb(x, y, z), 0.02);
  };
  const crestOf = (s: Solid, f: (x: number, y: number, z: number) => number) => {
    const n = s.position.length / 3, c = new Float32Array(n);
    for (let i = 0; i < n; i++) c[i] = f(Math.abs(s.position[i * 3]), s.position[i * 3 + 1], s.position[i * 3 + 2]);
    return c;
  };
  const a = meshSdf(cortex, [-0.54, -0.40, -0.66], [0.54, 0.42, 0.94], 0.0125, 1.8);
  const leaves = (y: number, z: number) => 0.5 + 0.5 * Math.cos(Math.atan2(y + 0.045, -(z + 0.58)) * 21);
  const b = meshSdf((x, y, z) => stem(x, y, z) + (z < -0.44 && y > -0.21 ? 0.008 * (1 - leaves(y, z)) : 0), [-0.34, -0.60, -0.90], [0.34, 0.20, 0.0], 0.0125, 1.8);
  dog = [
    toGeo(a.position, a.normal, a.index, crestOf(a, (x, y, z) => (bulb(x, y, z) < 0.012 ? 0.55 + 0.45 * Math.sin(z * 90) * 0.5 : folds(x, y, z)))),
    toGeo(b.position, b.normal, b.index, crestOf(b, (_x, y, z) => (z < -0.44 && y > -0.21 ? leaves(y, z) : 0.7))),
  ];
  return dog;
}
