/**
 * StoryTold sleepeat3d: living tissue as fused round cones.
 *
 * A cell is a plain list of `Cone`s, blended by a smooth minimum and meshed with sparse surface nets. It is fast enough
 * to run on every frame, so tendrils really fuse, pinch and tear instead of intersecting. Pure functions of their
 * inputs: every render worker builds the same geometry.
 */
import * as THREE from 'three';
import type { Vec3 } from '../brain3d/Brain3DStage';

export interface Cone {
  a: Vec3;
  b: Vec3;
  ra: number;
  rb: number;
  /** Blend width with what came before */
  k: number;
  /** Distance along the branch at both ends (carries the electric pulses) */
  s0: number;
  s1: number;
  /** 0..1 colour variation, free for the shader */
  tint: number;
}
/** A mouthful taken out of the surface */
export interface Bite {
  c: Vec3;
  r: number;
}
export interface BlobSpec {
  cones: Cone[];
  bites?: Bite[];
  cell: number;
  /** Height of the slow organic swelling */
  lumps?: number;
}

const lump = (x: number, y: number, z: number) => Math.sin(x * 7.1 + 1.7 * Math.sin(z * 5.3)) * Math.sin(y * 6.3 + 1.3 * Math.sin(x * 4.9)) * Math.sin(z * 6.7 + 1.1 * Math.sin(y * 5.7));
const crumb = (x: number, y: number, z: number) => Math.sin(x * 31 + 2 * Math.sin(z * 23)) * Math.sin(y * 29 + 2 * Math.sin(x * 19)) * Math.sin(z * 27 + 2 * Math.sin(y * 21));

export function blob({ cones, bites = [], cell, lumps = 0 }: BlobSpec): THREE.BufferGeometry {
  const N = cones.length;
  // Flat copies: the inner loop runs millions of times
  const f = new Float64Array(N * 10);
  let kMax = 0.01, x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
  cones.forEach((c, i) => {
    const bx = c.b[0] - c.a[0], by = c.b[1] - c.a[1], bz = c.b[2] - c.a[2];
    f.set([c.a[0], c.a[1], c.a[2], bx, by, bz, 1 / Math.max(1e-9, bx * bx + by * by + bz * bz), c.ra, c.rb - c.ra, c.k], i * 10);
    kMax = Math.max(kMax, c.k);
    for (const [p, r] of [[c.a, c.ra], [c.b, c.rb]] as [Vec3, number][]) {
      x0 = Math.min(x0, p[0] - r); y0 = Math.min(y0, p[1] - r); z0 = Math.min(z0, p[2] - r);
      x1 = Math.max(x1, p[0] + r); y1 = Math.max(y1, p[1] + r); z1 = Math.max(z1, p[2] + r);
    }
  });
  const pad = cell * 3 + kMax * 0.3 + lumps;
  // Snap the grid to the world so a moving shape does not make the surface shimmer
  const lo = [x0, y0, z0].map((v) => Math.floor((v - pad) / cell) * cell);
  const B = 4, W = 4;
  const nb = [x1, y1, z1].map((v, i) => Math.max(1, Math.ceil((v + pad - lo[i]) / (cell * B))));
  const n0 = nb[0] * B + 1, n1 = nb[1] * B + 1, n2 = nb[2] * B + 1;
  const field = new Float32Array(n0 * n1 * n2).fill(1e3);

  const one = (o: number, x: number, y: number, z: number) => {
    const px = x - f[o], py = y - f[o + 1], pz = z - f[o + 2];
    let h = (px * f[o + 3] + py * f[o + 4] + pz * f[o + 5]) * f[o + 6];
    h = h < 0 ? 0 : h > 1 ? 1 : h;
    const qx = px - f[o + 3] * h, qy = py - f[o + 4] * h, qz = pz - f[o + 5] * h;
    return Math.sqrt(qx * qx + qy * qy + qz * qz) - f[o + 7] - f[o + 8] * h;
  };
  let list: Int32Array = new Int32Array(N), len = 0;
  const sdf = (x: number, y: number, z: number) => {
    let d = 1e3;
    for (let i = 0; i < len; i++) {
      const o = list[i], e = one(o, x, y, z), k = f[o + 9];
      const h = k - Math.abs(d - e);
      d = d < e ? d : e;
      if (h > 0) d -= (h * h) / (4 * k);
    }
    if (lumps) d += lumps * lump(x, y, z);
    for (const b of bites) {
      if (b.r <= 0) continue;
      const e = b.r - Math.hypot(x - b.c[0], y - b.c[1], z - b.c[2]) + 0.10 * b.r * crumb(x / (b.r * 5), y / (b.r * 5), z / (b.r * 5));
      const h = 0.03 - Math.abs(d - e);
      d = d > e ? d : e;
      if (h > 0) d += (h * h) / 0.12;
    }
    return d;
  };
  const cull = (from: Int32Array, count: number, x: number, y: number, z: number, reach: number, out: Int32Array) => {
    let m = 0, best = 1e3;
    for (let i = 0; i < count; i++) best = Math.min(best, one(from[i], x, y, z));
    if (best > reach + kMax * 0.5 + lumps) return -1;
    const lim = Math.max(best, 0) + 2 * reach + kMax;
    for (let i = 0; i < count; i++) if (one(from[i], x, y, z) < lim) out[m++] = from[i];
    return m;
  };

  const all = Int32Array.from({ length: N }, (_, i) => i * 10), mid = new Int32Array(N), near = new Int32Array(N);
  const blocks: number[] = [], lists: Int32Array[] = [];
  const rb = cell * B * 0.87, rw = rb * W;
  for (let C = 0; C < nb[2]; C += W) for (let BB = 0; BB < nb[1]; BB += W) for (let A = 0; A < nb[0]; A += W) {
    const m = cull(all, N, lo[0] + (A + W / 2) * B * cell, lo[1] + (BB + W / 2) * B * cell, lo[2] + (C + W / 2) * B * cell, rw, mid);
    if (m < 0) continue;
    for (let c = C; c < Math.min(nb[2], C + W); c++) for (let b = BB; b < Math.min(nb[1], BB + W); b++) for (let a = A; a < Math.min(nb[0], A + W); a++) {
      const cx = lo[0] + (a + 0.5) * B * cell, cy = lo[1] + (b + 0.5) * B * cell, cz = lo[2] + (c + 0.5) * B * cell;
      const q = cull(mid, m, cx, cy, cz, rb, near);
      if (q < 0) continue;
      list = near;
      len = q;
      if (Math.abs(sdf(cx, cy, cz)) > rb * 1.5 + lumps) continue;
      blocks.push(a, b, c);
      lists.push(near.slice(0, q));
      for (let k = 0; k <= B; k++) for (let j = 0; j <= B; j++) for (let i = 0; i <= B; i++) {
        const o = a * B + i + n0 * (b * B + j + n1 * (c * B + k));
        if (field[o] === 1e3) field[o] = sdf(lo[0] + (a * B + i) * cell, lo[1] + (b * B + j) * cell, lo[2] + (c * B + k) * cell);
      }
    }
  }

  const vert = new Int32Array(n0 * n1 * n2).fill(-1);
  const X = 1, Y = n0, Z = n0 * n1, corner = [0, X, Y, X + Y, Z, X + Z, Y + Z, X + Y + Z];
  const pos: number[] = [], nor: number[] = [], data: number[] = [], cells: number[] = [], v = new Float64Array(8), e = cell * 0.7;
  for (let q = 0; q < lists.length; q++) {
    const a = blocks[q * 3], b = blocks[q * 3 + 1], c = blocks[q * 3 + 2];
    list = lists[q];
    len = list.length;
    for (let k = c * B; k < (c + 1) * B; k++) for (let j = b * B; j < (b + 1) * B; j++) for (let i = a * B; i < (a + 1) * B; i++) {
      const o = i + n0 * (j + n1 * k);
      let mask = 0;
      for (let w = 0; w < 8; w++) {
        v[w] = field[o + corner[w]];
        if (v[w] < 0) mask |= 1 << w;
      }
      if (mask === 0 || mask === 255) continue;
      let sx = 0, sy = 0, sz = 0, m = 0;
      for (let w = 0; w < 8; w++) for (let ax = 1; ax < 8; ax <<= 1) {
        if (w & ax) continue;
        const p = v[w], r = v[w | ax];
        if (p < 0 === r < 0) continue;
        const t = p / (p - r);
        sx += (w & 1) + (ax === 1 ? t : 0);
        sy += ((w >> 1) & 1) + (ax === 2 ? t : 0);
        sz += ((w >> 2) & 1) + (ax === 4 ? t : 0);
        m++;
      }
      const x = lo[0] + (i + sx / m) * cell, y = lo[1] + (j + sy / m) * cell, z = lo[2] + (k + sz / m) * cell;
      vert[o] = pos.length / 3;
      cells.push(o);
      pos.push(x, y, z);
      const n = sdf(x + e, y - e, z - e), r = sdf(x - e, y - e, z + e), s = sdf(x - e, y + e, z - e), u = sdf(x + e, y + e, z + e);
      const gx = n - r - s + u, gy = -n - r + s + u, gz = -n + r - s + u, l = Math.hypot(gx, gy, gz) || 1;
      nor.push(gx / l, gy / l, gz / l);
      // Pulse coordinate and tint: weighted by closeness, so joints blend
      let ws = 0, ss = 0, st = 0, best = 1e3;
      for (let w = 0; w < len; w++) best = Math.min(best, one(list[w], x, y, z));
      for (let w = 0; w < len; w++) {
        const of = list[w], d = one(of, x, y, z) - best;
        if (d > 0.09) continue;
        const g = (1 - d / 0.09) ** 2 + 1e-4, cone = cones[of / 10];
        const h = Math.min(1, Math.max(0, ((x - f[of]) * f[of + 3] + (y - f[of + 1]) * f[of + 4] + (z - f[of + 2]) * f[of + 5]) * f[of + 6]));
        ws += g;
        ss += g * (cone.s0 + (cone.s1 - cone.s0) * h);
        st += g * cone.tint;
      }
      let cut = 0;
      for (const w of bites) if (w.r > 0) cut = Math.max(cut, 1 - Math.min(1, Math.max(0, (Math.hypot(x - w.c[0], y - w.c[1], z - w.c[2]) - w.r * 1.02) / (0.10 * w.r))));
      data.push(ws ? ss / ws : 0, ws ? st / ws : 0, cut);
    }
  }
  const index: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) index.push(a, b, c, a, c, d);
    else index.push(a, c, b, a, d, c);
  };
  for (const o of cells) {
    const s = field[o] < 0;
    if (s !== field[o + X] < 0) quad(vert[o], vert[o - Y], vert[o - Y - Z], vert[o - Z], s);
    if (s !== field[o + Y] < 0) quad(vert[o], vert[o - Z], vert[o - X - Z], vert[o - X], s);
    if (s !== field[o + Z] < 0) quad(vert[o], vert[o - X], vert[o - X - Y], vert[o - Y], s);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aData', new THREE.Float32BufferAttribute(data, 3));
  g.setIndex(index);
  return g;
}

export interface LimbOptions {
  k?: number;
  tint?: number;
  s0?: number;
  /** Pieces per control point */
  per?: number;
}
/**
 * A smooth tapering branch through control points; `r` runs from root to tip. Only the root blends widely: a wide blend
 * at every joint would inflate the branch into beads.
 */
export function limb(pts: Vec3[], r: (u: number) => number, { k = 0.08, tint = 0, s0 = 0, per = 4 }: LimbOptions = {}): Cone[] {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const n = Math.max(2, (pts.length - 1) * per), out: Cone[] = [];
  let prev = curve.getPoint(0), s = s0;
  for (let i = 1; i <= n; i++) {
    const p = curve.getPoint(i / n), l = p.distanceTo(prev);
    out.push({ a: [prev.x, prev.y, prev.z], b: [p.x, p.y, p.z], ra: r((i - 1) / n), rb: r(i / n), k: i === 1 ? k : k * 0.12, s0: s, s1: s + l, tint });
    s += l;
    prev = p;
  }
  return out;
}
export const ball = (c: Vec3, r: number, k = 0.1, tint = 0, s = 0): Cone => ({ a: c, b: [c[0], c[1] + 1e-4, c[2]], ra: r, rb: r, k, s0: s, s1: s, tint });
