/**
 * StoryTold truce3d: geometry for the 1914 winter nocturne. Everything is seeded and merged into one
 * vertex format, so a whole trench draws in a single call. 1 unit = 1 m.
 *
 * aCol = linear albedo, aMat = (kind, snow hold, gloss, seed), aLoc = object space detail coordinate.
 */
import * as THREE from 'three';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { mulberry } from '../cable3d/geometry';
import type { Solid } from '../voice3d/meshing';

export const KIND = { snow: 0, timber: 1, burlap: 2, wire: 3, fir: 4, wool: 5, skin: 6, leather: 7, brass: 8, cocoa: 9, iron: 10, wax: 11 } as const;

export interface Paint {
  col: string;
  kind: number;
  /** How readily up-facing surfaces hold snow, 0..1 */
  snow?: number;
  gloss?: number;
  seed?: number;
}

const V = (p: Vec3) => new THREE.Vector3(...p);
const albedo = (hex: string) => new THREE.Color().setStyle(hex, THREE.SRGBColorSpace);

export class Builder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private mat: number[] = [];
  private loc: number[] = [];
  private idx: number[] = [];
  /** Applied to everything pushed afterwards */
  frame = new THREE.Matrix4();

  push(g: THREE.BufferGeometry, paint: Paint, m?: THREE.Matrix4): void {
    const base = this.pos.length / 3;
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const l = g.getAttribute('aLoc');
    const full = m ? this.frame.clone().multiply(m) : this.frame;
    const nm = new THREE.Matrix3().getNormalMatrix(full);
    const a = new THREE.Vector3();
    const c = albedo(paint.col);
    for (let i = 0; i < p.count; i++) {
      a.fromBufferAttribute(p, i);
      if (l) this.loc.push(l.getX(i), l.getY(i), l.getZ(i));
      else this.loc.push(a.x, a.y, a.z);
      a.applyMatrix4(full);
      this.pos.push(a.x, a.y, a.z);
      a.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      this.nor.push(a.x, a.y, a.z);
      this.col.push(c.r, c.g, c.b);
      this.mat.push(paint.kind, paint.snow ?? 1, paint.gloss ?? 0, paint.seed ?? 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
    g.dispose();
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.mat, 4));
    g.setAttribute('aLoc', new THREE.Float32BufferAttribute(this.loc, 3));
    g.setIndex(this.idx);
    return g;
  }
}

export const at = (p: Vec3, r: Vec3 = [0, 0, 0], s: Vec3 | number = 1): THREE.Matrix4 =>
  new THREE.Matrix4().compose(
    V(p),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),
    typeof s === 'number' ? new THREE.Vector3(s, s, s) : V(s)
  );

export function fromSolid(s: Solid): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(s.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(s.normal, 3));
  g.setIndex(new THREE.BufferAttribute(s.index, 1));
  return g;
}

// ---------------------------------------------------------------- timber
/** Hand-split post standing on y = 0: uneven radius, a lean in the grain and a splintered top */
export function post(height: number, radius: number, rnd: () => number): THREE.BufferGeometry {
  const radial = 11;
  const rows = 9;
  const g = new THREE.CylinderGeometry(1, 1, 1, radial, rows, false);
  const p = g.getAttribute('position');
  const loc = new Float32Array(p.count * 3);
  const facet = Array.from({ length: radial }, () => 0.82 + 0.34 * rnd());
  const crown = Array.from({ length: radial }, (_, i) => -0.05 - 0.2 * rnd() * (i % 3 === 0 ? 1.5 : 0.7));
  const bend = [(rnd() - 0.5) * 0.09, (rnd() - 0.5) * 0.09];
  const z0 = rnd() * 40;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), h = p.getY(i) + 0.5;
    const a = Math.atan2(z, x);
    const k = ((Math.round((a / (Math.PI * 2)) * radial) % radial) + radial) % radial;
    const r = Math.hypot(x, z) * radius * facet[k] * (1.08 - 0.22 * h) * (h > 0.97 ? 0.62 : 1);
    const y = h * height + (h > 0.97 ? crown[k] * Math.min(0.45, height * 0.28) + (Math.hypot(x, z) < 0.1 ? -0.05 : 0) : 0);
    p.setXYZ(i, Math.cos(a) * r + bend[0] * h * h, y, Math.sin(a) * r + bend[1] * h * h);
    loc.set([a * radius * 3, y, z0], i * 3);
  }
  g.computeVertexNormals();
  g.setAttribute('aLoc', new THREE.BufferAttribute(loc, 3));
  return g;
}

/** Rough board along x, centred: broken ends, warped faces */
export function plank(length: number, height: number, depth: number, rnd: () => number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(length, height, depth, 14, 2, 1);
  const p = g.getAttribute('position');
  const loc = new Float32Array(p.count * 3);
  const k = [rnd() * 9, rnd() * 9, rnd() * 9];
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i);
    const y = p.getY(i), z = p.getZ(i);
    const u = x / length + 0.5;
    const end = u < 0.001 ? -1 : u > 0.999 ? 1 : 0;
    if (end) x += end * 0.07 * Math.sin(y * 60 + k[0] + end);
    const wave = 0.012 * Math.sin(x * 2.3 + k[1]) + 0.007 * Math.sin(x * 7 + k[2]);
    p.setXYZ(i, x, y + wave + (y > 0 ? 0.008 * Math.sin(x * 13 + k[0]) : 0), z + wave * 0.8);
    loc.set([y * 3 + z, x, k[0] * 3], i * 3);
  }
  g.computeVertexNormals();
  g.setAttribute('aLoc', new THREE.BufferAttribute(loc, 3));
  return g;
}

/** Slumped sandbag, 1 unit long in x before scaling */
export function sandbag(rnd: () => number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 22, 14);
  const p = g.getAttribute('position');
  const k = [rnd() * 6, rnd() * 6, rnd() * 6];
  const sq = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const X = sq(x, 0.62), Z = sq(z, 0.72);
    const pinch = 1 - 0.3 * Math.pow(Math.abs(X), 6);
    const lump = 1 + 0.07 * Math.sin(X * 5 + k[0]) * Math.cos(Z * 4 + k[1]) + 0.04 * Math.sin(X * 11 + k[2]);
    p.setXYZ(i, X * 0.29, sq(y, 0.8) * 0.095 * lump * pinch - 0.018 * (1 - X * X), Z * 0.155 * lump * pinch);
  }
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- wire
/** Tube through points with parallel transport frames */
export function tube(pts: Vec3[], r: number | ((u: number) => number), radial = 5): THREE.BufferGeometry {
  const n = pts.length;
  const rad = typeof r === 'number' ? () => r : r;
  const P = pts.map(V);
  const pos: number[] = [], nor: number[] = [], loc: number[] = [], idx: number[] = [];
  const t = new THREE.Vector3(), u = new THREE.Vector3(0, 1, 0), b = new THREE.Vector3();
  let len = 0;
  for (let i = 0; i < n; i++) {
    t.copy(P[Math.min(n - 1, i + 1)]).sub(P[Math.max(0, i - 1)]).normalize();
    if (i === 0 && Math.abs(t.y) > 0.9) u.set(1, 0, 0);
    u.addScaledVector(t, -u.dot(t)).normalize();
    b.crossVectors(t, u);
    if (i) len += P[i].distanceTo(P[i - 1]);
    const R = rad(i / (n - 1));
    for (let k = 0; k < radial; k++) {
      const a = (k / radial) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      const nx = u.x * c + b.x * s, ny = u.y * c + b.y * s, nz = u.z * c + b.z * s;
      pos.push(P[i].x + nx * R, P[i].y + ny * R, P[i].z + nz * R);
      nor.push(nx, ny, nz);
      loc.push(a, len, 0);
      if (i < n - 1) {
        const k1 = (k + 1) % radial, o = i * radial;
        idx.push(o + k, o + k + radial, o + k1, o + k1, o + k + radial, o + k1 + radial);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aLoc', new THREE.Float32BufferAttribute(loc, 3));
  g.setIndex(idx);
  return g;
}

const WIRE: Paint = { col: '#2b2622', kind: KIND.wire, snow: 0.95, gloss: 0.5 };

/** Two twisted strands with four point barbs, following `path` (u 0..1) of about `length` m */
export function barbedWire(b: Builder, path: (u: number) => Vec3, length: number, rnd: () => number, r = 0.0042): void {
  const n = Math.max(12, Math.round(length * 34));
  for (const side of [0, Math.PI]) {
    const pts: Vec3[] = [];
    for (let i = 0; i <= n; i++) {
      const c = path(i / n);
      const a = (i / n) * length * 52 + side;
      pts.push([c[0] + Math.cos(a) * r * 0.55, c[1] + Math.sin(a) * r * 1.05, c[2] + Math.cos(a) * r * 0.7]);
    }
    b.push(tube(pts, r * 0.8, 5), WIRE);
  }
  const barbs = Math.max(2, Math.round(length / 0.135));
  for (let i = 0; i < barbs; i++) {
    const u = (i + 0.3 + 0.4 * rnd()) / barbs;
    const c = V(path(u));
    const t = V(path(Math.min(1, u + 0.004))).sub(V(path(Math.max(0, u - 0.004)))).normalize();
    const s = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(t).normalize();
    const q = new THREE.Vector3().crossVectors(t, s);
    const L = r * (5.5 + 2 * rnd());
    // Wrapped collar, then two crossing spikes
    const wrap: Vec3[] = [];
    for (let k = 0; k <= 12; k++) {
      const a = k * 1.05;
      const o = c.clone().addScaledVector(s, Math.cos(a) * r * 1.7).addScaledVector(q, Math.sin(a) * r * 1.7).addScaledVector(t, (k / 12 - 0.5) * r * 4);
      wrap.push(o.toArray() as Vec3);
    }
    b.push(tube(wrap, r * 0.6, 4), WIRE);
    for (const [d, o] of [[s, 1], [q, -1]] as const) {
      const m = c.clone().addScaledVector(t, o * r * 1.4);
      const lean = t.clone().multiplyScalar((rnd() - 0.5) * L * 0.7);
      const ends = [m.clone().addScaledVector(d, L).add(lean), m, m.clone().addScaledVector(d, -L).sub(lean)].map((v) => v.toArray() as Vec3);
      b.push(tube(ends, (u2) => r * (0.12 + 0.62 * (1 - Math.abs(u2 * 2 - 1))), 4), WIRE);
    }
  }
}

/** Sagging strand between two points */
export const strand = (a: Vec3, c: Vec3, sag: number, k = 0): ((u: number) => Vec3) => (u) => [
  a[0] + (c[0] - a[0]) * u,
  a[1] + (c[1] - a[1]) * u - sag * 4 * u * (1 - u) + 0.012 * Math.sin(u * 17 + k),
  a[2] + (c[2] - a[2]) * u + 0.02 * Math.sin(u * 11 + k * 2),
];

/** Loose concertina coil along x */
export function coil(b: Builder, from: Vec3, length: number, radius: number, loops: number, rnd: () => number, r = 0.0042): void {
  const k = rnd() * 9;
  barbedWire(
    b,
    (u) => {
      const a = u * loops * Math.PI * 2 + k;
      const R = radius * (1 + 0.16 * Math.sin(a * 0.37 + k) + 0.07 * Math.sin(a * 1.7));
      return [
        from[0] + u * length + 0.12 * Math.sin(a * 0.5 + k),
        from[1] + radius * 0.86 + Math.sin(a) * R * (Math.sin(a) < 0 ? 0.84 : 1),
        from[2] + Math.cos(a) * R * 0.8,
      ];
    },
    loops * radius * 6.28,
    rnd,
    r
  );
}

// ---------------------------------------------------------------- trench wall
export interface WallSpec {
  length: number;
  height: number;
  seed: number;
  /** Boards on the +z face */
  boards?: number;
  bags?: boolean;
  postGap?: number;
}

const TIMBERS = ['#3a2c20', '#33271d', '#443528', '#2c2219'];
const BAGS = ['#6e6250', '#625746', '#786a55'];

/** Timber and sandbag parapet along local x, facing +z, bag tops near y = height */
export function wall(b: Builder, s: WallSpec): void {
  const rnd = mulberry(s.seed);
  const gap = s.postGap ?? 0.72;
  const boards = s.boards ?? 5;
  const bh = (s.height - 0.16) / boards;
  for (let x = -s.length / 2; x <= s.length / 2; x += gap * (0.8 + 0.4 * rnd())) {
    const h = s.height * (0.98 + 0.42 * Math.pow(rnd(), 1.6));
    b.push(post(h, 0.05 + 0.022 * rnd(), rnd), { col: TIMBERS[Math.floor(rnd() * 4)], kind: KIND.timber, seed: rnd() }, at([x, -0.05, 0.075 + 0.02 * rnd()], [0.05 * (rnd() - 0.6), rnd() * 6, 0.11 * (rnd() - 0.5)]));
  }
  for (let r = 0; r < boards; r++) {
    let x = -s.length / 2 - rnd() * 0.8;
    while (x < s.length / 2) {
      const L = 1.3 + 1.1 * rnd();
      const missing = rnd() < 0.05;
      if (!missing)
        b.push(plank(L, bh * (0.8 + 0.14 * rnd()), 0.035, rnd), { col: TIMBERS[Math.floor(rnd() * 4)], kind: KIND.timber, seed: rnd(), snow: 0.9 }, at([x + L / 2, bh * (r + 0.5), 0.01 * rnd()], [0.05 * (rnd() - 0.5), 0.012 * (rnd() - 0.5), 0.035 * (rnd() - 0.5)]));
      x += L * (0.97 + 0.05 * rnd());
    }
  }
  // Packed earth behind the boards, so no gap ever shows the snow beyond
  b.push(new THREE.BoxGeometry(s.length, s.height - 0.06, 0.05), { col: '#15110d', kind: KIND.iron, snow: 0 }, at([0, (s.height - 0.06) / 2, -0.075]));
  if (s.bags === false) return;
  for (let row = 0; row < 2; row++)
    for (let x = -s.length / 2 + row * 0.27; x < s.length / 2; x += 0.5 + 0.07 * rnd()) {
      if (row === 1 && rnd() < 0.24) continue;
      b.push(sandbag(rnd), { col: BAGS[Math.floor(rnd() * 3)], kind: KIND.burlap, seed: rnd() }, at([x, s.height - 0.09 + row * 0.155, -0.13 - 0.06 * row + 0.05 * (rnd() - 0.5)], [0.1 * (rnd() - 0.5), 0.3 * (rnd() - 0.5), 0.14 * (rnd() - 0.5)], 0.95 + 0.16 * rnd()));
    }
}

/** A run of leaning pickets carrying sagging strands, plus an optional coil at their feet */
export function wireFence(
  b: Builder,
  o: { posts: Vec3[]; heights: number[]; strands: number[]; seed: number; coil?: number; thickness?: number; ground: (x: number, z: number) => number }
): void {
  const rnd = mulberry(o.seed);
  const tops: { base: Vec3; lean: number; h: number }[] = o.posts.map((p, i) => ({ base: [p[0], o.ground(p[0], p[2]) - 0.08, p[2]], lean: 0.26 * (rnd() - 0.5), h: o.heights[i] }));
  tops.forEach((t) => {
    b.push(post(t.h, 0.042 + 0.012 * rnd(), rnd), { col: TIMBERS[Math.floor(rnd() * 4)], kind: KIND.timber, seed: rnd() }, at(t.base, [0.05 * (rnd() - 0.5), 0, -t.lean]));
  });
  const on = (i: number, f: number): Vec3 => {
    const t = tops[i];
    return [t.base[0] + Math.sin(t.lean) * t.h * f, t.base[1] + Math.cos(t.lean) * t.h * f, t.base[2] + 0.05];
  };
  for (let i = 0; i < tops.length - 1; i++) {
    const L = V(tops[i].base).distanceTo(V(tops[i + 1].base));
    for (const f of o.strands) barbedWire(b, strand(on(i, f + 0.05 * (rnd() - 0.5)), on(i + 1, f + 0.05 * (rnd() - 0.5)), 0.05 + 0.09 * rnd(), rnd() * 9), L, rnd, o.thickness);
    if (o.coil) coil(b, [tops[i].base[0], o.ground(tops[i].base[0], tops[i].base[2]) - 0.05, tops[i].base[2] + 0.16], tops[i + 1].base[0] - tops[i].base[0], o.coil, Math.max(3, Math.round(L * 3.2)), rnd, o.thickness);
  }
}

// ---------------------------------------------------------------- fir trees
export interface FirSpec {
  height: number;
  seed: number;
  /** 1 = hero density */
  detail?: number;
  candles?: number;
}
export interface Wick {
  p: Vec3;
  seed: number;
  /** Candle stick height */
  h: number;
}

/** A small cut fir with drooping, needled boughs. Returns where the candle flames sit (local). */
export function fir(b: Builder, m: THREE.Matrix4, s: FirSpec): Wick[] {
  const rnd = mulberry(s.seed);
  const H = s.height;
  const detail = s.detail ?? 0.5;
  const pos: number[] = [], nor: number[] = [], loc: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const tri = (a: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, n: THREE.Vector3, tip: number) => {
    for (const [v, k] of [[a, 0], [c, 0], [d, tip]] as const) {
      pos.push(v.x, v.y, v.z);
      nor.push(n.x, n.y, n.z);
      loc.push(k, 0, 0);
    }
  };
  /** Needles all around a short twig */
  const sprig = (a: THREE.Vector3, d: THREE.Vector3, L: number, needle: number) => {
    const n = Math.round((L / (detail > 0.9 ? 0.00085 : 0.0034)) * (0.28 + 0.72 * detail));
    const side = new THREE.Vector3().crossVectors(d, up).normalize();
    const nUp = new THREE.Vector3().crossVectors(side, d).normalize();
    for (let i = 0; i < n; i++) {
      const u = (i + rnd()) / n;
      const o = a.clone().addScaledVector(d, L * u);
      o.y -= 0.12 * L * u * u;
      const ang = rnd() * Math.PI * 2;
      const out = side.clone().multiplyScalar(Math.cos(ang)).addScaledVector(nUp, 0.62 * Math.sin(ang) + 0.18).normalize();
      const dir = out.clone().multiplyScalar(0.82).addScaledVector(d, 0.62).normalize();
      const l = needle * (0.75 + 0.5 * rnd()) * (1 - 0.35 * u);
      const w = new THREE.Vector3().crossVectors(dir, out).normalize().multiplyScalar(needle * (detail > 0.9 ? 0.026 : 0.042 * (2.6 - 1.6 * detail)));
      tri(o.clone().add(w), o.clone().sub(w), o.clone().addScaledVector(dir, l), out.clone().multiplyScalar(0.7).addScaledVector(up, 0.45).normalize(), 1);
    }
  };
  const tips: THREE.Vector3[] = [];
  const whorls = detail > 0.9 ? 17 : Math.round(10 + 3 * detail);
  const needle = detail > 0.9 ? 0.019 + 0.009 * H : 0.032 + 0.016 * H;
  for (let w = 0; w < whorls; w++) {
    const f = w / (whorls - 1);
    const y = H * (0.13 + 0.8 * Math.pow(f, 0.92));
    const reach = H * 0.42 * Math.pow(1 - f, 0.86) + 0.04;
    const n = Math.round(10 - 4 * f);
    const spin = rnd() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = spin + ((i + 0.35 * (rnd() - 0.5)) / n) * Math.PI * 2;
      const L = reach * (0.8 + 0.34 * rnd());
      const d = new THREE.Vector3(Math.cos(a), 0.18 + 0.5 * f - 0.1 * (1 - f), Math.sin(a)).normalize();
      const o = new THREE.Vector3(0, y + 0.02 * (rnd() - 0.5), 0);
      const mid = o.clone().addScaledVector(d, L * 0.5);
      const d2 = d.clone().addScaledVector(up, -0.34).normalize();
      const end = mid.clone().addScaledVector(d2, L * 0.5);
      if (detail > 0.3) b.push(tube([o, mid, end].map((v) => v.toArray() as Vec3), (u) => 0.0055 * H * (1.1 - 0.55 * u), 5), { col: '#33261a', kind: KIND.timber, snow: 0.5 }, m);
      sprig(o, d, L * 0.5, needle * 0.9);
      sprig(mid, d2, L * 0.5, needle);
      const twigs = Math.max(1, Math.round((L / (H * 0.4)) * 4));
      for (let k = 0; k < twigs; k++)
        for (const sg of [-1, 1]) {
          const u = 0.28 + (0.66 * (k + 0.5 * rnd())) / twigs;
          const s0 = u < 0.5 ? o.clone().addScaledVector(d, L * u) : mid.clone().addScaledVector(d2, L * (u - 0.5));
          const td = d2.clone().applyAxisAngle(up, sg * (0.75 + 0.2 * rnd()));
          sprig(s0, td, L * 0.42 * (1.12 - u), needle * 0.9);
        }
      if (f < 0.92) tips.push(end.addScaledVector(d2, -0.018));
    }
  }
  sprig(new THREE.Vector3(0, H * 0.9, 0), up.clone().addScaledVector(new THREE.Vector3(1, 0, 0), 0.03).normalize(), H * 0.13, needle * 0.8);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aLoc', new THREE.Float32BufferAttribute(loc, 3));
  b.push(g, { col: '#1f3a28', kind: KIND.fir, snow: 0.8, seed: rnd() }, m);
  // A dark, ragged heart so the boughs never look see-through
  const heart = new THREE.ConeGeometry(H * (detail > 0.9 ? 0.13 : 0.2), H * 0.74, 13, 9, true).translate(0, H * 0.52, 0);
  const hp = heart.getAttribute('position');
  for (let i = 0; i < hp.count; i++) {
    const k = 0.55 + 0.75 * Math.abs(Math.sin(i * 12.99 + s.seed) % 1);
    hp.setXYZ(i, hp.getX(i) * k, hp.getY(i), hp.getZ(i) * k);
  }
  heart.computeVertexNormals();
  b.push(heart, { col: '#0f1c14', kind: KIND.wool, snow: 0 }, m);
  b.push(tube([[0, -0.12, 0], [0.004, H * 0.4, 0], [0, H * 0.95, 0]], (u) => 0.013 * H * (1.25 - u) + 0.002, 7), { col: '#2e2116', kind: KIND.timber, snow: 0.3 }, m);

  // Candles spread over the tree by picking tips that stay far apart
  const want = s.candles ?? 9;
  const chosen: THREE.Vector3[] = [];
  const pool = [...tips];
  while (chosen.length < want && pool.length) {
    let best = 0, far = -1;
    pool.forEach((p, i) => {
      const dd = chosen.reduce((mn, c) => Math.min(mn, c.distanceTo(p)), 9) * (0.85 + 0.3 * rnd()) * (p.z > -0.02 ? 1.25 : 0.7);
      if (dd > far) { far = dd; best = i; }
    });
    chosen.push(pool.splice(best, 1)[0]);
  }
  const h = 0.05;
  const wicks: Wick[] = [];
  const add = (p: THREE.Vector3) => {
    b.push(new THREE.CylinderGeometry(0.0072, 0.0082, h, 8).translate(p.x, p.y + h / 2, p.z), { col: '#e8dcc0', kind: KIND.wax, snow: 0 }, m);
    // Tin clip and drip cup that pin the candle to its bough
    b.push(new THREE.CylinderGeometry(0.016, 0.011, 0.005, 12).translate(p.x, p.y + 0.001, p.z), { col: '#8d8a80', kind: KIND.wool, snow: 0.4 }, m);
    b.push(new THREE.CylinderGeometry(0.005, 0.003, 0.024, 6).translate(p.x, p.y - 0.012, p.z), { col: '#3a3128', kind: KIND.wool, snow: 0 }, m);
    const q = new THREE.Vector3(p.x, p.y + h + 0.002, p.z).applyMatrix4(b.frame.clone().multiply(m));
    wicks.push({ p: q.toArray() as Vec3, seed: rnd(), h });
  };
  chosen.forEach(add);
  add(new THREE.Vector3(0.004, H * 1.0, 0));
  return wicks;
}

/** Heightfield over a rectangle, denser toward `nearZ` */
export function field(h: (x: number, z: number) => number, x: [number, number], z: [number, number], nx: number, nz: number, pow = 1.8): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nz; j++) {
    const zz = z[1] + (z[0] - z[1]) * Math.pow(j / nz, pow);
    for (let i = 0; i <= nx; i++) {
      const u = (i / nx) * 2 - 1;
      const xx = (x[0] + x[1]) / 2 + ((x[1] - x[0]) / 2) * Math.sign(u) * Math.pow(Math.abs(u), 1.5);
      const e = 0.03;
      const y = h(xx, zz);
      pos.push(xx, y, zz);
      const n = new THREE.Vector3(h(xx - e, zz) - h(xx + e, zz), 2 * e, h(xx, zz - e) - h(xx, zz + e)).normalize();
      nor.push(n.x, n.y, n.z);
      if (i < nx && j < nz) {
        const o = j * (nx + 1) + i;
        idx.push(o, o + 1, o + nx + 1, o + 1, o + nx + 2, o + nx + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/** Wind-packed snow with shell holes softened under it */
export function drift(x: number, z: number, amp = 1): number {
  return amp * (0.075 * Math.sin(x * 0.9 + z * 0.35 + 1) + 0.055 * Math.sin(z * 1.25 - x * 0.45) + 0.028 * Math.sin(x * 2.3 + z * 1.9 + 2) + 0.012 * Math.sin(x * 5.1 - z * 3.7));
}
