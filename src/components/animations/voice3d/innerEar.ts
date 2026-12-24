/**
 * StoryTold voice3d: the inner ear. A tapering 2.5-turn cochlea with its rows of hair cells, the
 * vestibule and three balance canals. Drawn about twice life size so the coil can be read on a phone.
 */
import * as THREE from 'three';
import { makeRng } from '../brain3d/brainData';
import type { Vec3 } from './meshing';

export interface Frame {
  p: Vec3;
  /** unit tangent, then two axes across the tube: n points away from the coil axis */
  t: Vec3;
  n: Vec3;
  b: Vec3;
}

const TURNS = 2.6;
/** Coil centre line in local space: axis = +z, base at the outside, apex raised at the centre */
export function coilPoint(s: number): Vec3 {
  const a = -s * TURNS * Math.PI * 2 + 0.4;
  const r = 1.0 * Math.pow(1 - s, 0.82) * 0.86 + 0.1;
  return [Math.cos(a) * r, Math.sin(a) * r, 0.78 * Math.pow(s, 1.15)];
}
export const coilRadius = (s: number) => 0.158 * (1 - 0.58 * s) * (s > 0.97 ? Math.sqrt(Math.max(0.02, (1 - s) / 0.03)) : 1);

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

export function coilFrame(s: number): Frame {
  const p = coilPoint(s);
  const t = unit(sub(coilPoint(Math.min(1, s + 0.002)), coilPoint(Math.max(0, s - 0.002))));
  const out = unit([p[0], p[1], 0]);
  const b = unit(cross(t, out));
  return { p, t, n: unit(cross(b, t)), b };
}

/** Any curve -> frames with a stable up reference */
export function curveFrames(path: (u: number) => Vec3, segs: number, up: Vec3 = [0, 1, 0]): Frame[] {
  return Array.from({ length: segs + 1 }, (_, i) => {
    const u = i / segs;
    const t = unit(sub(path(Math.min(1, u + 0.002)), path(Math.max(0, u - 0.002))));
    const b = unit(cross(t, up));
    return { p: path(u), t, n: unit(cross(b, t)), b };
  });
}

/** Tube with an `aS` attribute; from/to cut an opening along the tube wall (radians around n) */
export function tube(frames: Frame[], radius: (s: number) => number, s: (u: number) => number, sides = 28, from = 0, to = Math.PI * 2): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], as: number[] = [], idx: number[] = [];
  frames.forEach((f, i) => {
    const u = i / (frames.length - 1);
    const r = radius(u);
    for (let j = 0; j <= sides; j++) {
      const a = from + ((to - from) * j) / sides;
      const c = Math.cos(a), d = Math.sin(a);
      const n: Vec3 = [f.n[0] * c + f.b[0] * d, f.n[1] * c + f.b[1] * d, f.n[2] * c + f.b[2] * d];
      pos.push(f.p[0] + n[0] * r, f.p[1] + n[1] * r, f.p[2] + n[2] * r);
      nor.push(...n);
      as.push(s(u));
      if (i < frames.length - 1 && j < sides) {
        const o = i * (sides + 1) + j;
        idx.push(o, o + 1, o + sides + 1, o + 1, o + sides + 2, o + sides + 1);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(as, 1));
  g.setIndex(idx);
  return g;
}

const cache = new Map<string, THREE.BufferGeometry>();
const once = (k: string, f: () => THREE.BufferGeometry) => {
  let g = cache.get(k);
  if (!g) cache.set(k, (g = f()));
  return g;
};

export const getCoil = () =>
  once('coil', () => tube(Array.from({ length: 421 }, (_, i) => coilFrame(i / 420)), coilRadius, (u) => u, 30));

/** The coil with its near wall lifted away, for the macro scene */
export const getOpenCoil = () =>
  once('open', () => tube(Array.from({ length: 841 }, (_, i) => coilFrame(i / 840)), coilRadius, (u) => u, 40, 0.42 * Math.PI + 0.5, 2.42 * Math.PI - 0.5));

/** Vestibule plus the three semicircular canals, one merged list */
export const getCanals = () =>
  once('canals', () => {
    const base = coilPoint(0);
    const hub: Vec3 = [base[0] + 0.34, base[1] + 0.42, 0.0];
    const parts: THREE.BufferGeometry[] = [];
    const loop = (axisA: Vec3, axisB: Vec3, r: number) => {
      const A = unit(axisA), Bx = unit(axisB);
      const c: Vec3 = [hub[0] + A[0] * r * 0.92, hub[1] + A[1] * r * 0.92, hub[2] + A[2] * r * 0.92];
      const path = (u: number): Vec3 => {
        const a = Math.PI + 0.35 + u * (Math.PI * 2 - 0.7);
        return [0, 1, 2].map((k) => c[k] + (A[k] * Math.cos(a) + Bx[k] * Math.sin(a)) * r) as Vec3;
      };
      const n = cross(A, Bx);
      parts.push(tube(curveFrames(path, 72, n), (u) => 0.062 + 0.045 * Math.exp(-Math.pow(u / 0.09, 2)), () => -1, 16));
    };
    loop([0.25, 1, -0.1], [1, -0.2, 0.75], 0.5);
    loop([0.45, 0.85, -0.55], [0.4, 0.2, -1], 0.46);
    loop([1, 0.25, -0.25], [0.1, 0.35, 1], 0.42);
    const v = new THREE.SphereGeometry(0.27, 30, 22);
    v.scale(1.1, 1.25, 0.95);
    v.translate(...hub);
    v.setAttribute('aS', new THREE.Float32BufferAttribute(new Float32Array(v.attributes.position.count).fill(-1), 1));
    parts.push(v);
    // Bridge from the vestibule into the base turn
    parts.push(tube(curveFrames((u) => [base[0] + (hub[0] - base[0]) * u, base[1] + (hub[1] - base[1]) * u, 0], 20, [0, 0, 1]), (u) => 0.158 + 0.06 * u, () => -1, 24));
    return merge(parts);
  });

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], as: number[] = [], idx: number[] = [];
  for (const g of parts) {
    const o = pos.length / 3;
    for (const v of g.attributes.position.array) pos.push(v);
    for (const v of g.attributes.normal.array) nor.push(v);
    for (const v of g.attributes.aS.array) as.push(v);
    for (const v of g.index!.array) idx.push(v + o);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(as, 1));
  g.setIndex(idx);
  return g;
}

/** The vibrating floor of the coil: a ribbon across the tube, wider toward the apex like the real one */
export const getMembrane = () =>
  once('membrane', () => {
    const pos: number[] = [], nor: number[] = [], as: number[] = [], idx: number[] = [];
    const N = 900;
    for (let i = 0; i <= N; i++) {
      const s = i / N;
      const f = coilFrame(s);
      const r = coilRadius(s) * 0.96;
      for (let j = 0; j <= 6; j++) {
        const q = (j / 6) * 2 - 1;
        const y = -0.34 * r + 0.05 * r * Math.cos(q * 3);
        for (let k = 0; k < 3; k++) pos.push(f.p[k] + f.n[k] * q * r * 0.93 + f.b[k] * y);
        nor.push(...f.b);
        as.push(s);
        if (i < N && j < 6) {
          const o = i * 7 + j;
          idx.push(o, o + 7, o + 1, o + 1, o + 7, o + 8);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aS', new THREE.Float32BufferAttribute(as, 1));
    g.setIndex(idx);
    return g;
  });

/** Four rows of hair cells standing on the membrane (one inner row, three outer, as in life) */
export const getHairCells = () =>
  once('hair', () => {
    const rng = makeRng(1851);
    const p: number[] = [], d: number[] = [];
    const N = 760;
    for (let i = 0; i < N; i++) {
      const s = 0.004 + 0.97 * (i / N);
      const f = coilFrame(s);
      const r = coilRadius(s);
      [-0.42, 0.12, 0.27, 0.42].forEach((q) => {
        const j = (rng() - 0.5) * 0.03;
        for (let k = 0; k < 3; k++) p.push(f.p[k] + f.n[k] * (q + j) * r + f.b[k] * -0.3 * r);
        d.push(f.b[0] - f.n[0] * q * 0.35, f.b[1] - f.n[1] * q * 0.35, f.b[2] - f.n[2] * q * 0.35, s);
      });
    }
    const rod = new THREE.CylinderGeometry(0.05, 0.13, 1, 6, 5, false);
    rod.translate(0, 0.5, 0);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', rod.attributes.position);
    g.setIndex(rod.index);
    g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(p), 3));
    g.setAttribute('iD', new THREE.InstancedBufferAttribute(new Float32Array(d), 4));
    g.instanceCount = p.length / 3;
    return g;
  });
