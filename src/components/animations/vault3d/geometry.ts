import * as THREE from 'three';
import { box, merge, place, rod, turned } from '../cable3d/geometry';
import type { Vec3 } from '../brain3d/Brain3DStage';

/**
 * Vault door, 1 unit = about 30 cm. The door axis is z and the cutaway plane is z = 0: every bolt runs
 * radially in that plane, half sunk in milled channels, so the whole locking action stays in view.
 */
export const DIM = {
  bolts: 12, boltR: 0.21, boltL: 1.37,
  pinR: 0.95, link: 1.4, throwAngle: (59.9 * Math.PI) / 180,
  doorIn: 2.42, doorOut: 2.975, frameIn: 3.03, frameOut: 4.1, socketEnd: 3.76, floor: -0.55,
  relockR: 0.17, relockL: 0.9, relockIn: 2.05, relockStroke: 0.65,
  pane: [0.86, 1.05] as [number, number], paneZ: 0.85, paneT: 0.09,
} as const;
export const BOLT_ANGLES = Array.from({ length: DIM.bolts }, (_, i) => ((15 + 30 * i) * Math.PI) / 180);
export const RELOCK_ANGLES = [0, 1, 2, 3].map((i) => (i * Math.PI) / 2);

const TAU = Math.PI * 2;
const cache = new Map<string, unknown>();
/** Build once per render tab */
export function once<T>(key: string, build: () => T): T {
  if (!cache.has(key)) cache.set(key, build());
  return cache.get(key) as T;
}

/** Smooth parametric patch with finite-difference normals */
export function patch(f: (u: number, v: number) => Vec3, nu: number, nv: number, uvOf?: (u: number, v: number) => [number, number], flip = false): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const e = 1e-3;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const u = i / nu;
      const v = j / nv;
      const p = f(u, v);
      pos.push(...p);
      const [u0, u1] = [Math.max(0, u - e), Math.min(1, u + e)];
      const [v0, v1] = [Math.max(0, v - e), Math.min(1, v + e)];
      a.set(...f(u1, v)).sub(c.set(...f(u0, v)));
      b.set(...f(u, v1)).sub(c.set(...f(u, v0)));
      a.cross(b).normalize().multiplyScalar(flip ? -1 : 1);
      nor.push(a.x, a.y, a.z);
      uv.push(...(uvOf ? uvOf(u, v) : ([u, v] as [number, number])));
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const p = j * (nu + 1) + i;
      const q = p + nu + 1;
      if (flip) idx.push(p, q, p + 1, p + 1, q, q + 1);
      else idx.push(p, p + 1, q, q, p + 1, q + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Flat annulus facing +z with concentric (lathe-turned) UVs */
export const annulus = (r0: number, r1: number, z: number, seg = 160): THREE.BufferGeometry =>
  patch((u, v) => {
    const r = r0 + (r1 - r0) * v;
    return [r * Math.cos(u * TAU), r * Math.sin(u * TAU), z];
  }, seg, 2, (u, v) => [u * 5, (r0 + (r1 - r0) * v) * 1.4], true);

/** Solid of revolution around +z from an (r, z) profile, crisp bevels */
export const lathe = (profile: [number, number][], radial = 144): THREE.BufferGeometry =>
  place(turned(profile.map(([r, z]) => [z, r]), radial), [0, 0, 0], [0, -Math.PI / 2, 0]);

/** Armour ring cut open at z = 0 with half-round milled channels for the bolts */
export function socketRing(rIn: number, rOut: number, depth: number, sockets: { a: number; r: number }[], rEnd: number | null): THREE.BufferGeometry {
  const s = [...sockets].sort((p, q) => p.a - q.a);
  const end = rEnd ?? rOut;
  const parts: THREE.BufferGeometry[] = [];
  const half = (r: number, sr: number) => Math.asin(Math.min(1, sr / r));
  const uvc = (r: number, a: number): [number, number] => [(a / TAU) * 5, r * 1.4];
  s.forEach((p, i) => {
    const q = s[(i + 1) % s.length];
    const qa = i === s.length - 1 ? q.a + TAU : q.a;
    // Land between two channels, with a small chamfer lip along each channel
    const lip = 0.022;
    const ang = (u: number, r: number) => {
      const [a0, a1] = [p.a + half(r, p.r + lip), qa - half(r, q.r + lip)];
      return a0 + (a1 - a0) * u;
    };
    const radius = (v: number) => rIn + (end - rIn) * v;
    parts.push(patch((u, v) => { const r = radius(v); const a = ang(u, r); return [r * Math.cos(a), r * Math.sin(a), 0]; }, 10, 8, (u, v) => uvc(radius(v), ang(u, radius(v))), true));
    // Channel
    const [dx, dy] = [Math.cos(p.a), Math.sin(p.a)];
    parts.push(patch((u, v) => {
      const r = radius(v);
      const t = -Math.cos(u * Math.PI) * p.r;
      return [dx * r - dy * t, dy * r + dx * t, -Math.sin(u * Math.PI) * p.r];
    }, 22, 2, (u, v) => [radius(v) * 1.2, u * 0.9], true));
    for (const k of [-1, 1])
      parts.push(patch((u, v) => {
        const r = radius(v);
        const t = k * (p.r + lip * u);
        return [dx * r - dy * t, dy * r + dx * t, -0.022 * (1 - u)];
      }, 1, 2, (u, v) => [radius(v), u * 0.1], k > 0));
    if (rEnd !== null)
      parts.push(patch((u, v) => {
        const t = -Math.cos(u * Math.PI) * p.r * v;
        return [dx * end - dy * t, dy * end + dx * t, -Math.sin(u * Math.PI) * p.r * v];
      }, 18, 1, undefined, false));
  });
  if (rEnd !== null) parts.push(annulus(rEnd, rOut, 0, 200));
  // Bore and rim walls, dipping under each channel mouth
  const wall = (r: number, inward: boolean) =>
    patch((u, v) => {
      const a = u * TAU;
      let top = 0;
      if (inward || rEnd === null)
        for (const p of s) {
          const d = r * Math.sin(a - p.a);
          if (Math.cos(a - p.a) > 0 && Math.abs(d) < p.r) top = -Math.sqrt(p.r * p.r - d * d);
        }
      return [r * Math.cos(a), r * Math.sin(a), top + (-depth - top) * v];
    }, 720, 1, (u, v) => [v * depth, u * 12], inward);
  parts.push(wall(rIn, true), wall(rOut, false));
  return merge(parts);
}

/** Solid steel locking bolt along +x: tang, shoulder, two oil grooves, wide chamfered nose */
export const lockBolt = (r: number, L: number, neck: number): THREE.BufferGeometry =>
  turned([
    [0, 0], [0, r * 0.42], [0.02, r * 0.5], [neck, r * 0.5], [neck, r - 0.03], [neck + 0.03, r],
    [L * 0.52, r], [L * 0.52 + 0.012, r - 0.016], [L * 0.52 + 0.04, r - 0.016], [L * 0.52 + 0.052, r],
    [L * 0.6, r], [L * 0.6 + 0.012, r - 0.016], [L * 0.6 + 0.04, r - 0.016], [L * 0.6 + 0.052, r],
    [L - 0.085, r], [L - 0.012, r * 0.68], [L, r * 0.62], [L, 0],
  ], 64);

/** Inner end of a locking bolt for a cam angle: a true slider crank that dies on dead centre when locked */
export const boltInner = (cam: number) => DIM.pinR * Math.cos(cam) + Math.sqrt(DIM.link ** 2 - (DIM.pinR * Math.sin(cam)) ** 2);

export interface GearSpec {
  teeth: number;
  /** Pitch radius = teeth * module / 2 */
  module: number;
  t: number;
  bore?: number;
  spokes?: number;
  rim?: number;
  bevel?: number;
  /** Pointed escape-wheel teeth */
  hooked?: boolean;
}
export function gear({ teeth, module: m, t, bore = 0.03, spokes = 0, rim = 0.09, bevel = 0.006, hooked = false }: GearSpec): THREE.BufferGeometry {
  const rp = (teeth * m) / 2;
  const [ra, rf] = hooked ? [rp + m * 1.5, rp - m * 1.6] : [rp + m * 0.92, rp - m * 1.12];
  const pitch = TAU / teeth;
  const shape = new THREE.Shape();
  const pts: [number, number][] = [];
  for (let i = 0; i < teeth; i++) {
    const a = i * pitch;
    const w = pitch / 4;
    if (hooked) pts.push([rf, a - w * 1.5], [ra, a + w * 0.55], [ra, a + w * 0.85], [rf, a + w * 0.95]);
    else pts.push([rf, a - w * 1.42], [rp - m * 0.25, a - w * 1.1], [rp + m * 0.25, a - w * 0.86], [ra, a - w * 0.46], [ra, a + w * 0.46], [rp + m * 0.25, a + w * 0.86], [rp - m * 0.25, a + w * 1.1], [rf, a + w * 1.42]);
  }
  pts.forEach(([r, a], i) => (i ? shape.lineTo(r * Math.cos(a), r * Math.sin(a)) : shape.moveTo(r * Math.cos(a), r * Math.sin(a))));
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, bore, 0, TAU, true);
  shape.holes.push(hole);
  if (spokes) {
    const [r0, r1] = [Math.max(bore * 2.2, rp * 0.2), rf - rim * rp];
    const sw = 0.055 * rp + 0.012;
    for (let i = 0; i < spokes; i++) {
      const [a0, a1] = [(i / spokes) * TAU, ((i + 1) / spokes) * TAU];
      const h = new THREE.Path();
      const o = (r: number) => Math.asin(Math.min(0.9, sw / r));
      h.absarc(0, 0, r1, a0 + o(r1), a1 - o(r1), false);
      h.absarc(0, 0, r0, a1 - o(r0), a0 + o(r0), true);
      h.closePath();
      shape.holes.push(h);
    }
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: t - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 14 });
  g.translate(0, 0, -t / 2 + bevel);
  return g;
}

/** Coil spring along +x from 0 to `len` */
export function coil(len: number, R: number, wire: number, turns: number): THREE.BufferGeometry {
  class Helix extends THREE.Curve<THREE.Vector3> {
    constructor() {
      super();
    }
    getPoint(u: number, out = new THREE.Vector3()) {
      const a = u * turns * TAU;
      // Closed, ground end coils like a real die spring
      const e = 0.8 / turns;
      const k = u < e ? u * 0.35 : u > 1 - e ? 1 - (1 - u) * 0.35 : e * 0.35 + ((u - e) / (1 - 2 * e)) * (1 - 0.7 * e);
      return out.set(k * len, Math.cos(a) * R, Math.sin(a) * R);
    }
  }
  const g = new THREE.TubeGeometry(new Helix(), Math.round(turns * 22), wire, 8, false);
  return g;
}

/** Ship-wheel handle: rim, tapered spokes, ball grips, stepped hub. Faces +z. */
export const handWheel = (R: number): THREE.BufferGeometry => {
  const parts: THREE.BufferGeometry[] = [new THREE.TorusGeometry(R, 0.085, 24, 140)];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + Math.PI / 6;
    const d = (r: number): Vec3 => [r * Math.cos(a), r * Math.sin(a), 0];
    parts.push(rod(d(0.2), d(R), 0.066, 28, 0.05), rod(d(R + 0.05), d(R + 0.2), 0.045, 24));
    parts.push(place(lathe([[0.12, -0.03], [0.12, 0.03], [0.1, 0.045], [0.06, 0.05]], 40), d(R - 0.08), [0, 0, 0]));
    // Turned grip
    const grip = new THREE.SphereGeometry(1, 32, 24);
    grip.scale(0.2, 0.082, 0.082);
    parts.push(place(grip, d(R + 0.33), [0, 0, a]));
  }
  parts.push(lathe([[0.3, -0.2], [0.33, -0.17], [0.33, -0.02], [0.27, 0.05], [0.24, 0.05], [0.22, 0.11], [0.17, 0.15], [0.09, 0.175], [0, 0.18]], 72));
  return merge(parts);
};

/** Twist drill along +z with its point at z = 0 */
export function twistDrill(r: number, len: number): THREE.BufferGeometry {
  const twist = 7.5;
  const body = patch((u, v) => {
    const a = u * TAU;
    const c = Math.cos(a * 2);
    const flute = 1 - 0.42 * Math.pow(Math.max(0, c), 0.7) + (c < -0.82 ? 0.05 : 0);
    const point = Math.min(1, (v * len) / (r * 0.62));
    const rr = r * flute * point;
    const b = a - v * len * twist;
    return [rr * Math.cos(b), rr * Math.sin(b), -v * len];
  }, 72, 220, (u, v) => [u, v * 6], false);
  return body;
}

export const capScrew = (r: number): THREE.BufferGeometry =>
  merge([lathe([[r * 1.35, 0], [r * 1.35, r * 0.18], [r * 1.0, r * 0.2], [r, r * 0.95], [r * 0.88, r * 1.08], [r * 0.56, r * 1.08], [r * 0.52, r * 0.5], [0, r * 0.5]], 28)]);

/** Perimeter posts, clamps and shoes that carry the glass */
export function paneBracket(): THREE.BufferGeometry {
  const [w, h] = DIM.pane;
  const z = DIM.paneZ;
  const parts: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      const [x, y] = [sx * 0.76, sy * (h + 0.16)];
      parts.push(place(lathe([[0.15, 0], [0.15, 0.07], [0.09, 0.1], [0.075, 0.13], [0.075, z - DIM.floor - 0.12], [0.1, z - DIM.floor - 0.1], [0.1, z - DIM.floor + 0.08], [0.08, z - DIM.floor + 0.1], [0, z - DIM.floor + 0.1]], 32), [x, y, DIM.floor]));
      for (const k of [-1, 1]) parts.push(box([0.2, 0.26, 0.05], [x, y - sy * 0.13, z + k * 0.075], undefined, 0.02));
      parts.push(rod([x, y - sy * 0.19, z - 0.12], [x, y - sy * 0.19, z + 0.13], 0.035, 16));
    }
  void w;
  return merge(parts);
}

/** Point where each trigger cable meets the glass (index by RELOCK_ANGLES) and its sear on the bolt */
export const cableEnds = (i: number): [Vec3, Vec3] => {
  const a = RELOCK_ANGLES[i];
  const [w, h] = DIM.pane;
  const r0 = i % 2 === 0 ? w + 0.05 : h + 0.05;
  return [
    [Math.cos(a) * r0, Math.sin(a) * r0, DIM.paneZ],
    [Math.cos(a) * 2.2, Math.sin(a) * 2.2, 0.47],
  ];
};
