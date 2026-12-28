/**
 * A seated dog as a signed distance field. It is only ever a place to find points, normals and flow lines
 * for the golden light: nothing here is drawn as a surface. Feet at y = 0, about 1 unit tall, facing +z.
 */
import * as THREE from 'three';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { mulberry } from '../cable3d/geometry';
import { capsule, ellipsoid, meshSdf, Sdf, smax, smin, Solid } from '../voice3d/meshing';

/** Ellipsoid tilted about the x axis (nose down is positive) */
const tilted = (x: number, y: number, z: number, c: Vec3, r: Vec3, a: number) => {
  const dy = y - c[1], dz = z - c[2], ca = Math.cos(a), sa = Math.sin(a);
  return ellipsoid(x - c[0], dy * ca + dz * sa, dz * ca - dy * sa, [0, 0, 0], r);
};

const EYE0: Vec3 = [0.043, 0.889, 0.268];
/** The head is modelled at 1:1, then enlarged a little about the nape: puppies and memories have big heads */
const HEAD = 1.2;
const NAPE: Vec3 = [0, 0.80, 0.135];
export const grown = (p: Vec3): Vec3 => [NAPE[0] + (p[0] - NAPE[0]) * HEAD, NAPE[1] + (p[1] - NAPE[1]) * HEAD, NAPE[2] + (p[2] - NAPE[2]) * HEAD];
export const EYE: Vec3 = grown([0.043, 0.8895, 0.276]);
export const NOSE: Vec3 = grown([0, 0.846, 0.396]);

export const headSdf: Sdf = (x, y, z) => HEAD * head(x / HEAD, NAPE[1] + (y - NAPE[1]) / HEAD, NAPE[2] + (z - NAPE[2]) / HEAD);
const head: Sdf = (sx, y, z) => {
  const x = Math.abs(sx);
  let d = ellipsoid(x, y, z, [0, 0.895, 0.185], [0.090, 0.080, 0.105]);
  // Cheeks, brow and the stop between the eyes
  d = smin(d, ellipsoid(x, y, z, [0.045, 0.853, 0.215], [0.050, 0.052, 0.068]), 0.035);
  d = smin(d, ellipsoid(x, y, z, [0.040, 0.922, 0.252], [0.034, 0.020, 0.026]), 0.022);
  d = smin(d, capsule(x, y, z, [0, 0.850, 0.250], [0, 0.840, 0.352], 0.050, 0.038), 0.026);
  // Lips fall a little below the jaw line
  d = smin(d, ellipsoid(x, y, z, [0.022, 0.816, 0.322], [0.024, 0.023, 0.050]), 0.020);
  d = smin(d, ellipsoid(x, y, z, [0, 0.852, 0.384], [0.022, 0.017, 0.014]), 0.008);
  // Eye hollows
  d = smax(d, -ellipsoid(x, y, z, [EYE0[0], EYE0[1], EYE0[2] + 0.014], [0.012, 0.010, 0.014]), 0.007);
  // Soft folded ears: a high base, then a hanging flap
  const ear = Math.min(
    smin(ellipsoid(x, y, z, [0.083, 0.938, 0.148], [0.030, 0.026, 0.040]), tilted(x - 0.35 * (0.93 - y) * 0.35, y, z, [0.104, 0.866, 0.168], [0.021, 0.078, 0.047], -0.22), 0.026)
  );
  return smin(d, ear, 0.008);
};

export const dogSdf: Sdf = (sx, y, z) => {
  const x = Math.abs(sx);
  // Back slopes from the withers down to the seat
  let d = capsule(0.8 * x, y, z, [0, 0.215, -0.225], [0, 0.525, 0.035], 0.150, 0.128);
  d = smin(d, ellipsoid(x, y, z, [0, 0.475, 0.098], [0.126, 0.185, 0.124]), 0.07);
  d = smin(d, ellipsoid(x, y, z, [0, 0.175, -0.245], [0.150, 0.165, 0.150]), 0.06);
  // Neck rises into the head
  d = smin(d, capsule(x, y, z, [0, 0.600, 0.070], [0, 0.840, 0.150], 0.116, 0.086), 0.065);
  d = smin(d, headSdf(sx, y, z), 0.030);
  // Front legs
  let leg = capsule(x, y, z, [0.078, 0.440, 0.090], [0.074, 0.270, 0.085], 0.062, 0.042);
  leg = smin(leg, capsule(x, y, z, [0.074, 0.270, 0.085], [0.070, 0.070, 0.115], 0.040, 0.029), 0.025);
  leg = smin(leg, ellipsoid(x, y, z, [0.071, 0.028, 0.142], [0.036, 0.028, 0.054]), 0.020);
  d = smin(d, leg, 0.035);
  // Folded hind legs
  let hind = tilted(x, y, z, [0.122, 0.180, -0.120], [0.062, 0.120, 0.160], -0.42);
  hind = smin(hind, capsule(x, y, z, [0.142, 0.042, -0.170], [0.138, 0.030, 0.030], 0.036, 0.030), 0.035);
  d = smin(d, hind, 0.030);
  // Tail resting on the floor with a hopeful curl
  let tail = capsule(sx, y, z, [0, 0.095, -0.365], [0.020, 0.045, -0.490], 0.044, 0.038);
  tail = smin(tail, capsule(sx, y, z, [0.020, 0.045, -0.490], [0.055, 0.052, -0.610], 0.038, 0.030), 0.02);
  tail = smin(tail, capsule(sx, y, z, [0.055, 0.052, -0.610], [0.085, 0.105, -0.690], 0.030, 0.012), 0.02);
  d = smin(d, tail, 0.03);
  return d;
};

const grad = (f: Sdf, p: Vec3): Vec3 => {
  const e = 0.002;
  const g: Vec3 = [f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)];
  const l = Math.hypot(...g) || 1;
  return [g[0] / l, g[1] / l, g[2] / l];
};

/** Area-uniform random points on a mesh, as [position, normal] */
export function scatter(s: Solid, count: number, seed: number): { p: Float32Array; n: Float32Array } {
  const rnd = mulberry(seed), tri = s.index.length / 3, cdf = new Float32Array(tri), P = s.position, N = s.normal, I = s.index;
  let sum = 0;
  for (let t = 0; t < tri; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    sum += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
    cdf[t] = sum;
  }
  const p = new Float32Array(count * 3), n = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const x = rnd() * sum;
    let lo = 0, hi = tri - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] < x) lo = m + 1; else hi = m; }
    let u = rnd(), v = rnd();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const a = I[lo * 3] * 3, b = I[lo * 3 + 1] * 3, c = I[lo * 3 + 2] * 3;
    for (let k = 0; k < 3; k++) {
      p[i * 3 + k] = P[a + k] * (1 - u - v) + P[b + k] * u + P[c + k] * v;
      n[i * 3 + k] = N[a + k] * (1 - u - v) + N[b + k] * u + N[c + k] * v;
    }
  }
  return { p, n };
}

export interface Strand {
  pts: Vec3[];
  nrm: Vec3[];
  seed: number;
  order: number;
}

/** Camera-facing ribbon geometry for a set of strands (see RIBBON_VERT) */
export function ribbons(strands: Strand[]): THREE.BufferGeometry {
  const pos: number[] = [], tan: number[] = [], nor: number[] = [], info: number[] = [], idx: number[] = [];
  for (const s of strands) {
    const n = s.pts.length;
    for (let i = 0; i < n; i++) {
      const a = s.pts[Math.max(0, i - 1)], b = s.pts[Math.min(n - 1, i + 1)];
      const base = pos.length / 3;
      for (const side of [-1, 1]) {
        pos.push(...s.pts[i]);
        tan.push(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        nor.push(...s.nrm[i]);
        info.push(side, i / (n - 1), s.seed, s.order);
      }
      if (i < n - 1) idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('aTan', new THREE.BufferAttribute(new Float32Array(tan), 3));
  g.setAttribute('aNormal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('aInfo', new THREE.BufferAttribute(new Float32Array(info), 4));
  g.setIndex(idx);
  return g;
}

/** 0..1 release order: tail and back go first, the face last */
const letGo = (p: Vec3, r: number) => Math.min(1, Math.max(0, 0.50 + 0.62 * (p[2] - 0.0) + 0.18 * (p[1] - 0.5) + 0.42 * (r - 0.5)));

/** Fur direction: back from the nose, down the chest and legs */
const fur = (p: Vec3): Vec3 => (Math.abs(p[0]) > 0.098 && p[1] > 0.78 && p[2] < 0.27 ? [0, -1, -0.10] : p[1] > 0.80 ? [0, -0.25, -1] : p[1] > 0.55 ? [0, -0.8, -0.6] : p[2] > 0.05 ? [0, -1, -0.15] : [0, -0.75, -0.7]);

export interface DogForm {
  dust: THREE.BufferGeometry;
  shade: THREE.BufferGeometry;
  strands: THREE.BufferGeometry;
}
export function pointGeo(p: Float32Array, n: Float32Array, seed: Float32Array): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('aNormal', new THREE.BufferAttribute(n, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  return g;
}

const cache = new Map<string, DogForm>();
/** 'dog' = the whole seated figure, 'head' = a dense head for close-ups. Built once per tab. */
export function getDog(part: 'dog' | 'head', count = part === 'dog' ? 26000 : 22000): DogForm {
  const key = `${part}-${count}`, hit = cache.get(key);
  if (hit) return hit;
  const dog = part === 'dog';
  const sdf = dog ? dogSdf : (((x, y, z) => smin(headSdf(x, y, z), capsule(x, y, z, [0, 0.66, 0.09], [0, 0.835, 0.165], 0.100, 0.072), 0.05)) as Sdf);
  const solid = dog ? meshSdf(sdf, [-0.26, -0.03, -0.76], [0.26, 1.07, 0.52], 0.0105) : meshSdf(sdf, [-0.22, 0.55, -0.08], [0.22, 1.06, 0.50], 0.0065);
  const rnd = mulberry(dog ? 11 : 23);
  const { p, n } = scatter(solid, count, 5);
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const q: Vec3 = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
    const big = rnd();
    seed.set([rnd(), rnd(), letGo(q, rnd()), 0.55 + 0.6 * rnd() + (big > 0.985 ? 1.7 : 0)], i * 4);
  }
  const m = dog ? 2600 : 1500;
  const inner = scatter(solid, m, 8), sSeed = new Float32Array(m * 4), sp = new Float32Array(m * 3);
  for (let i = 0; i < m; i++) {
    for (let k = 0; k < 3; k++) sp[i * 3 + k] = inner.p[i * 3 + k] - inner.n[i * 3 + k] * (dog ? 0.034 : 0.016);
    sSeed.set([rnd(), rnd(), letGo([sp[i * 3], sp[i * 3 + 1], sp[i * 3 + 2]], rnd()), 1], i * 4);
  }
  // Fur lines: walk along the surface with the lie of the coat
  const roots = scatter(solid, dog ? 1500 : 900, 17), strands: Strand[] = [];
  for (let i = 0; i < roots.p.length / 3; i++) {
    let q: Vec3 = [roots.p[i * 3], roots.p[i * 3 + 1], roots.p[i * 3 + 2]];
    if (!dog && q[1] < 0.66) continue;
    const pts: Vec3[] = [], nrm: Vec3[] = [], steps = 12 + Math.floor(rnd() * 14), h = (dog ? 0.0105 : 0.006) * (0.7 + 0.6 * rnd());
    const swirl = (rnd() - 0.5) * 0.7;
    for (let k = 0; k < steps; k++) {
      const g = grad(sdf, q), d = sdf(q[0], q[1], q[2]);
      q = [q[0] - g[0] * d, q[1] - g[1] * d, q[2] - g[2] * d];
      pts.push([q[0] + g[0] * 0.003, q[1] + g[1] * 0.003, q[2] + g[2] * 0.003]);
      nrm.push(g);
      const f = fur(q);
      f[0] += swirl;
      const dn = f[0] * g[0] + f[1] * g[1] + f[2] * g[2];
      const t: Vec3 = [f[0] - g[0] * dn, f[1] - g[1] * dn, f[2] - g[2] * dn], l = Math.hypot(...t);
      if (l < 0.08) break;
      q = [q[0] + (t[0] / l) * h, q[1] + (t[1] / l) * h, q[2] + (t[2] / l) * h];
    }
    if (pts.length > 6) strands.push({ pts, nrm, seed: rnd(), order: letGo(pts[0], rnd()) * 0.85 });
  }
  const out = { dust: pointGeo(p, n, seed), shade: pointGeo(sp, inner.n, sSeed), strands: ribbons(strands) };
  cache.set(key, out);
  return out;
}
