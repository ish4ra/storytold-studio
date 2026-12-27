/**
 * StoryTold nyos3d: the Lake Nyos relief. One smooth seeded heightfield (maar crater, spill lip, two winding
 * valleys) is sliced into real stacked terraces, exactly like the card layers of an architect's site model.
 * 1 unit is about 100 m across; heights are exaggerated. +z runs down the valleys, the crater sits at the origin.
 */
import * as THREE from 'three';

/** Height of one terrace */
export const STEP = 0.3;
/** Lake surface, halfway up a riser so the shoreline is always one clean contour */
export const WATER_Y = 1.65;
export const LAKE_R = 5.1;
export const BED_Y = -5.4;
/** Lip where the crater overflows into the valley */
export const LIP_Y = 2.05;

const DX = 0.13;
const NX = 400;
const NZ = 520;
const X0 = -26;
/** Row 170 lies exactly on z = 0, the section plane */
const Z0 = -170 * DX;

const cache = new Map<string, unknown>();
/** Heavy geometry is built once per browser tab */
export function once<T>(key: string, make: () => T): T {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key) as T;
}

export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
export const smooth = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Deterministic hash in 0..1 */
export const rnd = (i: number, k = 0): number => {
  let h = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(k + 11, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

/** Smooth 2D gradient noise, about -1..1 */
export function gnoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const g = (cx: number, cy: number) => {
    const a = rnd(cx * 7919 + cy * 104729, seed) * Math.PI * 2;
    return Math.cos(a) * (x - cx) + Math.sin(a) * (y - cy);
  };
  const s = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const u = s(fx), v = s(fy);
  return 1.5 * mix(mix(g(ix, iy), g(ix + 1, iy), u), mix(g(ix, iy + 1), g(ix + 1, iy + 1), u), v);
}

// ---------------------------------------------------------------- valleys
type P2 = [number, number];
interface Path {
  p: P2[];
  /** Arc length from the lake centre at each sample */
  s: number[];
}
function spline(pts: P2[], s0: number): Path {
  const p: P2[] = [];
  const at = (i: number) => pts[Math.min(pts.length - 1, Math.max(0, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < 14; k++) {
      const t = k / 14, t2 = t * t, t3 = t2 * t;
      const f = (n: 0 | 1) =>
        0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t2 + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t3);
      p.push([f(0), f(1)]);
    }
  }
  p.push(pts[pts.length - 1]);
  const s = [s0];
  for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  return { p, s };
}
const MAIN = spline([[0.2, 0], [0.8, 5.2], [1.3, 8.6], [-1.4, 12.6], [-4.4, 17], [-2.4, 22], [2.4, 26], [3.6, 31], [-0.6, 36], [-3, 41], [-1.5, 48]], 0);
const FORK = MAIN.p.reduce((best, q, i) => (Math.abs(q[1] - 12.6) < Math.abs(MAIN.p[best][1] - 12.6) ? i : best), 0);
const EAST = spline([MAIN.p[FORK], [3, 15.4], [8, 18], [11, 23], [10, 29], [13.4, 35], [12.8, 41], [15, 48]], MAIN.s[FORK]);
export const PATHS = { main: MAIN, east: EAST };

/** Point on a valley floor at arc length `s`, shifted `side` units across the flow */
export function onPath(path: Path, s: number, side = 0): P2 {
  let i = 1;
  while (i < path.s.length - 1 && path.s[i] < s) i++;
  const t = clamp01((s - path.s[i - 1]) / (path.s[i] - path.s[i - 1] || 1));
  const a = path.p[i - 1], b = path.p[i];
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
  return [mix(a[0], b[0], t) + (dz / l) * side, mix(a[1], b[1], t) - (dx / l) * side];
}

/** Valley floor elevation along the flow */
export function floorAt(s: number): number {
  const drop = LIP_Y - 3.3 * smooth(7.2, 14, s) - 3.0 * smooth(12, 52, s);
  return drop;
}

function nearest(path: Path, x: number, z: number): [number, number] {
  let best = 1e9, bs = 0;
  for (let i = 1; i < path.p.length; i++) {
    const a = path.p[i - 1], b = path.p[i];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const t = clamp01(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1));
    const d = (x - a[0] - dx * t) ** 2 + (z - a[1] - dz * t) ** 2;
    if (d < best) {
      best = d;
      bs = mix(path.s[i - 1], path.s[i], t);
    }
  }
  return [Math.sqrt(best), bs];
}
/** Distance to the closest valley axis and the arc length there */
export function flow(x: number, z: number): [number, number] {
  const a = nearest(MAIN, x, z), b = nearest(EAST, x, z);
  return a[0] <= b[0] ? a : b;
}

// ---------------------------------------------------------------- heightfield
export function heightAt(x: number, z: number): number {
  const [d, s] = flow(x, z);
  const n1 = gnoise(x * 0.095 + 4, z * 0.095, 3), n2 = gnoise(x * 0.21, z * 0.21 + 9, 7), n3 = gnoise(x * 0.47 + 2, z * 0.47, 13);
  const hills = 2.1 + 6.2 * n1 + 2.6 * n2 + 0.7 * n3 - 0.055 * Math.max(0, z);
  // Valleys: flat floor, then walls that climb into the hills
  const w = 0.75 + 0.95 * smooth(8, 24, s) + 0.25 * n2;
  const floor = floorAt(s) + 0.10 * n3;
  const wall = floor + 5.6 * Math.pow(Math.max(0, d - w) / 5.2, 1.35) + 0.3 * n2 * smooth(w, w + 2, d);
  const k = 1.1, h = clamp01(0.5 + (0.5 * (wall - Math.max(hills, floor + 1.1))) / k);
  const land = mix(wall, Math.max(hills, floor + 1.1), h) - k * h * (1 - h);

  const r0 = Math.hypot(x, z);
  if (r0 > 15) return land;
  const ang = Math.atan2(x, z);
  const r = r0 * (1 + 0.035 * gnoise(Math.cos(ang) * 1.6 + 5, Math.sin(ang) * 1.6, 21) + 0.012 * n3);
  const notch = Math.exp(-Math.pow((ang - 0.15) / 0.2, 2));
  const rim = WATER_Y + (3.0 + 0.8 * gnoise(Math.cos(ang) * 1.2, Math.sin(ang) * 1.2 + 3, 5)) * (1 - notch) + (LIP_Y - WATER_Y) * notch;
  if (r < LAKE_R) {
    // Maar bowl: near vertical walls, broad flat bottom
    const q = r / LAKE_R;
    return BED_Y + (WATER_Y - 0.02 - BED_Y) * Math.pow(q, 5.5) + 0.12 * n3 * (1 - q);
  }
  const inner = mix(WATER_Y, rim, Math.pow(smooth(LAKE_R - 0.6, 6.7, r) * 1.02 - 0.02, 0.9));
  const outer = mix(rim, land, smooth(6.9, 12.5, r));
  return mix(inner, outer, smooth(6.35, 7.05, r));
}

/** Sample lattice of one landscape: `nx` x `nz` cells of size `dx` from the corner (`x0`, `z0`) */
export interface Grid {
  x0: number;
  z0: number;
  nx: number;
  nz: number;
  dx: number;
}
const NYOS_GRID: Grid = { x0: X0, z0: Z0, nx: NX, nz: NZ, dx: DX };

export interface Field {
  /** Height in terraces (h / STEP) */
  q: Float32Array;
  gx: Float32Array;
  gz: Float32Array;
}
/** Priority flood: closed hollows in the hills become plateaus, so nothing reads as a stray hole. The crater is left alone. */
function fillPits(q: Float32Array, W: number, H: number): void {
  const seen = new Uint8Array(W * H), heap: number[] = [], lv: number[] = [];
  const push = (c: number, h: number) => {
    let i = heap.length;
    heap.push(c);
    lv.push(h);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (lv[p] <= lv[i]) break;
      [lv[p], lv[i]] = [lv[i], lv[p]];
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = (): [number, number] => {
    const c = heap[0], h = lv[0], lc = heap.pop() as number, lh = lv.pop() as number;
    if (heap.length) {
      heap[0] = lc;
      lv[0] = lh;
      for (let i = 0; ; ) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < heap.length && lv[l] < lv[m]) m = l;
        if (r < heap.length && lv[r] < lv[m]) m = r;
        if (m === i) break;
        [lv[m], lv[i]] = [lv[i], lv[m]];
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return [c, h];
  };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const c = j * W + i;
    if (Math.hypot(X0 + i * DX, Z0 + j * DX) < 7) seen[c] = 1;
    else if (i === 0 || j === 0 || i === W - 1 || j === H - 1) {
      seen[c] = 1;
      push(c, q[c]);
    }
  }
  while (heap.length) {
    const [c, h] = pop();
    const i = c % W, j = (c - i) / W;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = i + a, y = j + b, n = y * W + x;
      if (x < 0 || y < 0 || x >= W || y >= H || seen[n]) continue;
      seen[n] = 1;
      q[n] = Math.max(q[n], h);
      push(n, q[n]);
    }
  }
}
function blur(src: Float32Array, W: number, H: number, sigma: number): Float32Array {
  const R = Math.ceil(sigma * 2.6), k = Array.from({ length: R * 2 + 1 }, (_, i) => Math.exp(-((i - R) ** 2) / (2 * sigma * sigma)));
  const sum = k.reduce((a, b) => a + b, 0), a = new Float32Array(W * H), b = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    let v = 0;
    for (let d = -R; d <= R; d++) v += k[d + R] * src[j * W + Math.min(W - 1, Math.max(0, i + d))];
    a[j * W + i] = v / sum;
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    let v = 0;
    for (let d = -R; d <= R; d++) v += k[d + R] * a[Math.min(H - 1, Math.max(0, j + d)) * W + i];
    b[j * W + i] = v / sum;
  }
  return b;
}
/** Gaussian smoothing so every contour is one clean curve: light in the crater, stronger where valley walls meet in a crease */
function soften(q: Float32Array, W: number, H: number): void {
  const fine = blur(q, W, H, 1.3), wide = blur(q, W, H, 5);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const r = Math.hypot(X0 + i * DX, Z0 + j * DX);
    q[j * W + i] = mix(fine[j * W + i], wide[j * W + i], smooth(5.9, 8.2, r));
  }
}
const field = (): Field =>
  once('field', () => {
    const W = NX + 1, H = NZ + 1;
    const q = new Float32Array(W * H), gx = new Float32Array(W * H), gz = new Float32Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) q[j * W + i] = heightAt(X0 + i * DX, Z0 + j * DX) / STEP;
    fillPits(q, W, H);
    soften(q, W, H);
    slopes(q, gx, gz, NYOS_GRID);
    return { q, gx, gz };
  });
function slopes(q: Float32Array, gx: Float32Array, gz: Float32Array, { nx, nz, dx }: Grid): void {
  const W = nx + 1;
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i < W; i++) {
      const c = j * W + i;
      gx[c] = (q[j * W + Math.min(nx, i + 1)] - q[j * W + Math.max(0, i - 1)]) / (2 * dx);
      gz[c] = (q[Math.min(nz, j + 1) * W + i] - q[Math.max(0, j - 1) * W + i]) / (2 * dx);
    }
}
/** Samples any height function into terraces, smoothed by `sigma` cells so every contour is one clean curve */
export function sampleField(height: (x: number, z: number) => number, g: Grid, sigma: number): Field {
  const W = g.nx + 1, H = g.nz + 1;
  const raw = new Float32Array(W * H), gx = new Float32Array(W * H), gz = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) raw[j * W + i] = height(g.x0 + i * g.dx, g.z0 + j * g.dx) / STEP;
  const q = blur(raw, W, H, sigma);
  slopes(q, gx, gz, g);
  return { q, gx, gz };
}

/** Height of the terrace tread under a point */
export const treadAt = (x: number, z: number): number => treadOf(field(), NYOS_GRID, x, z);
export function treadOf({ q }: Field, g: Grid, x: number, z: number): number {
  const fi = Math.min(g.nx - 1e-3, Math.max(0, (x - g.x0) / g.dx)), fj = Math.min(g.nz - 1e-3, Math.max(0, (z - g.z0) / g.dx));
  const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j, W = g.nx + 1;
  const h = mix(mix(q[j * W + i], q[j * W + i + 1], u), mix(q[(j + 1) * W + i], q[(j + 1) * W + i + 1], u), v);
  return Math.floor(h) * STEP;
}

// ---------------------------------------------------------------- villages
export interface House {
  x: number;
  y: number;
  z: number;
  /** Arc length along the valley: when the gas front gets here */
  s: number;
  turn: number;
  size: number;
  village: number;
}
const VILLAGES: [keyof typeof PATHS, number, number][] = [
  ['main', 14.6, 10], ['main', 19.6, 11], ['main', 24.6, 12], ['main', 29.4, 13], ['main', 34.4, 12], ['main', 39.6, 10],
  ['east', 20.4, 9], ['east', 26.2, 12], ['east', 32.6, 11], ['east', 39, 10],
];
export const villages = (): { x: number; z: number; s: number }[] =>
  VILLAGES.map(([p, s]) => {
    const [x, z] = onPath(PATHS[p], s);
    return { x, z, s };
  });
export const houses = (): House[] =>
  once('houses', () => {
    const out: House[] = [];
    VILLAGES.forEach(([p, s0, n], v) => {
      let placed = 0;
      for (let k = 0; k < 400 && placed < n; k++) {
        const id = v * 1000 + k;
        const s = s0 + (rnd(id, 1) - 0.5) * 3.6;
        const [x, z] = onPath(PATHS[p], s, (rnd(id, 2) - 0.5) * 3.0);
        const size = 0.15 + 0.07 * rnd(id, 3);
        if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 0.42)) continue;
        // Whole footprint on one tread
        const y = treadAt(x, z);
        const c = size * 1.7;
        if ([[c, c], [-c, c], [c, -c], [-c, -c]].some(([a, b]) => treadAt(x + a, z + b) !== y)) continue;
        out.push({ x, y, z, s, turn: rnd(id, 4) * Math.PI, size, village: v });
        placed++;
      }
    });
    return out;
  });

// ---------------------------------------------------------------- terraces
/** aH marks houses in the merged relief mesh */
const HOUSE = -100;

/**
 * Attributes: `position`; `aN` = (gradient x, 1, gradient z) on treads and the outward normal on risers;
 * `aH` = continuous height in terraces on treads, 0..1 up the face on risers.
 */
type Put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, h: number) => void;
export function sliceTerraces({ q, gx, gz }: Field, { x0: X0, z0: Z0, nx: NX, nz: NZ, dx: DX }: Grid, extra?: (put: Put) => void, corner = -26): THREE.BufferGeometry[] {
    const W = NX + 1;
    let cap = 1 << 22, n = 0;
    let pos = new Float32Array(cap * 3), nor = new Float32Array(cap * 3), hh = new Float32Array(cap);
    const put: Put = (x, y, z, nx, ny, nz, h) => {
      if (n === cap) {
        cap *= 2;
        const g = (a: Float32Array, m: number) => {
          const b = new Float32Array(cap * m);
          b.set(a);
          return b;
        };
        pos = g(pos, 3); nor = g(nor, 3); hh = g(hh, 1);
      }
      pos[n * 3] = x; pos[n * 3 + 1] = y; pos[n * 3 + 2] = z;
      nor[n * 3] = nx; nor[n * 3 + 1] = ny; nor[n * 3 + 2] = nz;
      hh[n++] = h;
    };
    // Vertex = [x, z, q, gx, gz]
    type V = [number, number, number, number, number];
    const cut = (a: V, b: V, l: number): V => {
      const t = (l - a[2]) / (b[2] - a[2]);
      return [mix(a[0], b[0], t), mix(a[1], b[1], t), l, mix(a[3], b[3], t), mix(a[4], b[4], t)];
    };
    const clip = (poly: V[], l: number, above: boolean): V[] => {
      const out: V[] = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        const ina = above ? a[2] >= l : a[2] <= l, inb = above ? b[2] >= l : b[2] <= l;
        if (ina) out.push(a);
        if (ina !== inb) out.push(cut(a, b, l));
      }
      return out;
    };
    const tri = (a: V, b: V, c: V) => {
      const lo = Math.floor(Math.min(a[2], b[2], c[2])), hi = Math.floor(Math.max(a[2], b[2], c[2]));
      for (let k = lo; k <= hi; k++) {
        let poly: V[] = [a, b, c];
        if (k > lo) poly = clip(poly, k, true);
        if (k < hi) poly = clip(poly, k + 1, false);
        const y = k * STEP;
        for (let i = 1; i < poly.length - 1; i++) for (const v of [poly[0], poly[i], poly[i + 1]]) put(v[0], y, v[1], v[3], 1, v[4], v[2]);
        if (k === lo) continue;
        // Riser between terrace k - 1 and k
        const e: V[] = [];
        for (const [p, r] of [[a, b], [b, c], [c, a]] as [V, V][]) if (p[2] < k !== r[2] < k) e.push(cut(p, r, k));
        if (e.length < 2) continue;
        const nn = e.map((v) => {
          const l = Math.hypot(v[3], v[4]) || 1;
          return [-v[3] / l, -v[4] / l];
        });
        const Y = (k - 1) * STEP;
        const quad: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];
        for (const [i, up] of quad) put(e[i][0], up ? y : Y, e[i][1], nn[i][0], 0, nn[i][1], up);
      }
    };
    for (let j = 0; j < NZ; j++)
      for (let i = 0; i < NX; i++) {
        const v = (a: number, b: number): V => {
          const c = (j + b) * W + i + a;
          return [X0 + (i + a) * DX, Z0 + (j + b) * DX, q[c], gx[c], gz[c]];
        };
        const a = v(0, 0), b = v(1, 0), c = v(1, 1), d = v(0, 1);
        if ((i + j) & 1) { tri(a, d, b); tri(b, d, c); } else { tri(a, d, c); tri(a, c, b); }
      }
    extra?.(put);
    // Tiles let the renderer skip what is off screen and draw near to far, which is most of the cost of a frame
    const S = 5.2, cols = Math.max(11, Math.ceil((X0 + NX * DX - corner) / S) + 1);
    const tile = new Uint16Array(n / 3), size: number[] = [];
    for (let i = 0; i < n / 3; i++) {
      const o = i * 9;
      const cx = (pos[o] + pos[o + 3] + pos[o + 6]) / 3, cz = (pos[o + 2] + pos[o + 5] + pos[o + 8]) / 3;
      // Tile borders fall on z = 0, the section plane
      const k = Math.floor((cz - corner) / S) * cols + Math.max(0, Math.floor((cx - corner) / S));
      tile[i] = k;
      size[k] = (size[k] ?? 0) + 1;
    }
    const at: number[] = [];
    const out = size.map((c) => ({ pos: new Float32Array(c * 9), nor: new Float32Array(c * 9), hh: new Float32Array(c * 3) }));
    for (let i = 0; i < n / 3; i++) {
      const k = tile[i], c = at[k] ?? 0, o = out[k];
      o.pos.set(pos.subarray(i * 9, i * 9 + 9), c * 9);
      o.nor.set(nor.subarray(i * 9, i * 9 + 9), c * 9);
      o.hh.set(hh.subarray(i * 3, i * 3 + 3), c * 3);
      at[k] = c + 1;
    }
    return out.filter(Boolean).map((o) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(o.pos, 3));
      g.setAttribute('aN', new THREE.BufferAttribute(o.nor, 3));
      g.setAttribute('aH', new THREE.BufferAttribute(o.hh, 1));
      g.computeBoundingBox();
      g.computeBoundingSphere();
      return g;
    });
}
export const terraceGeometry = (): THREE.BufferGeometry[] =>
  once('terraces', () => sliceTerraces(field(), NYOS_GRID, (put) => {
    // Card-model houses: box with a pitched roof
    for (const o of houses()) {
      const c = Math.cos(o.turn), s = Math.sin(o.turn);
      const w = o.size, l = o.size * 1.45, h = o.size * 0.8, r = o.size * 1.5;
      const p = (x: number, y: number, z: number): [number, number, number] => [o.x + x * c - z * s, o.y + y, o.z + x * s + z * c];
      const face = (...f: [number, number, number][]) => {
        const [A, B, C] = f.map((v) => p(...v));
        const nv = new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]).cross(new THREE.Vector3(C[0] - A[0], C[1] - A[1], C[2] - A[2])).normalize();
        const mid = f.reduce((m, v) => [m[0] + v[0], m[1] + v[1] - h * 0.5, m[2] + v[2]], [0, 0, 0]);
        const wm = [mid[0] * c - mid[2] * s, mid[1], mid[0] * s + mid[2] * c];
        if (nv.x * wm[0] + nv.y * wm[1] + nv.z * wm[2] < 0) nv.negate();
        for (let i = 1; i < f.length - 1; i++) for (const v of [f[0], f[i], f[i + 1]]) put(...p(...v), nv.x, nv.y, nv.z, HOUSE);
      };
      for (const e of [-1, 1]) {
        face([-w, 0, e * l], [w, 0, e * l], [w, h, e * l], [0, r, e * l], [-w, h, e * l]);
        face([e * w, 0, -l], [e * w, 0, l], [e * w, h, l], [e * w, h, -l]);
        face([e * w * 1.18, h * 0.9, -l * 1.1], [e * w * 1.18, h * 0.9, l * 1.1], [0, r, l * 1.1], [0, r, -l * 1.1]);
      }
    }
  }));
/** One mesh per tile. The meshes sit at the origin, so each carries its centre for depth sorting. */
export function terraceMeshes(material: THREE.Material, tiles = terraceGeometry()): THREE.Group {
  const group = new THREE.Group();
  tiles.forEach((g) => {
    const m = new THREE.Mesh(g, material);
    m.userData.front = (g.boundingBox as THREE.Box3).min.z > -0.01;
    m.userData.centre = (g.boundingSphere as THREE.Sphere).center;
    group.add(m);
  });
  return group;
}

// ---------------------------------------------------------------- section plane (z = 0)
/** Stepped ground profile along the cut: [x, y] corners */
const profile = (): [number, number][] => once('profile', () => profileOf(field(), NYOS_GRID));
function profileOf({ q }: Field, { x0: X0, z0, nx: NX, dx: DX }: Grid): [number, number][] {
    const row = Math.round(-z0 / DX) * (NX + 1);
    const out: [number, number][] = [[X0, Math.floor(q[row]) * STEP]];
    for (let i = 0; i < NX; i++) {
      const a = q[row + i], b = q[row + i + 1];
      const up = b > a;
      const from = Math.floor(a), to = Math.floor(b);
      for (let k = from; k !== to; k += up ? 1 : -1) {
        const l = up ? k + 1 : k;
        const x = X0 + (i + (l - a) / (b - a)) * DX;
        out.push([x, k * STEP], [x, (up ? k + 1 : k - 1) * STEP]);
      }
      out.push([X0 + (i + 1) * DX, to * STEP]);
    }
    return out;
}
/** Rock and water faces of any landscape along z = 0, for a half section. The grid needs a row on z = 0. */
export function sectionFaces(f: Field, g: Grid, bottom: number): { rock: THREE.BufferGeometry; water: THREE.BufferGeometry } {
  const pr = profileOf(f, g);
  return { rock: strips((y) => [bottom, y], pr), water: strips((y) => (y < WATER_Y ? [y, WATER_Y] : null), pr) };
}
export const FACE_BOTTOM = -30;
/** Vertical strips under the profile; `aTop` = ground height above the point */
export const faceGeometry = (): THREE.BufferGeometry => once('face', () => strips((y) => [FACE_BOTTOM, y]));
/** Water between the bed and the surface; `aTop` = bed height */
export const waterFaceGeometry = (): THREE.BufferGeometry =>
  once('waterFace', () => strips((y, x) => (y < WATER_Y && Math.abs(x) < 6 ? [y, WATER_Y] : null)));
function strips(span: (y: number, x: number) => [number, number] | null, pr = profile()): THREE.BufferGeometry {
  const pos: number[] = [], top: number[] = [];
  for (let i = 1; i < pr.length; i++) {
    const [x0, y0] = pr[i - 1], [x1, y1] = pr[i];
    if (x1 - x0 < 1e-6) continue;
    const a = span(y0, x0), b = span(y1, x1);
    if (!a || !b) continue;
    for (const [x, y, t] of [[x0, a[0], y0], [x1, b[0], y1], [x1, b[1], y1], [x0, a[0], y0], [x1, b[1], y1], [x0, a[1], y0]]) {
      pos.push(x, y, 0);
      top.push(t);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aTop', new THREE.Float32BufferAttribute(top, 1));
  return g;
}

// ---------------------------------------------------------------- gas sheet
/** Regular sheet over the crater and valleys. `aFlow` = (valley floor height, arc length, distance from the axis) */
export const fogGeometry = (): THREE.BufferGeometry =>
  once('fog', () => {
    const d = 0.26, nx = 172, nz = 214, x0 = -21, z0 = -8;
    const pos = new Float32Array((nx + 1) * (nz + 1) * 3), fl = new Float32Array((nx + 1) * (nz + 1) * 3);
    const idx: number[] = [];
    for (let j = 0, c = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++, c++) {
        const x = x0 + i * d, z = z0 + j * d;
        const [dist, s] = flow(x, z);
        const r = Math.hypot(x, z);
        pos.set([x, 0, z], c * 3);
        // Inside the crater the gas simply lies on the lake
        fl.set(r < 7 ? [LIP_Y - 0.25, Math.min(s, r), 0] : [floorAt(s), s, dist], c * 3);
        if (i < nx && j < nz) idx.push(c, c + nx + 1, c + 1, c + 1, c + nx + 1, c + nx + 2);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aFlow', new THREE.BufferAttribute(fl, 3));
    // Smoothed slope of the ground under the gas, so the sheet shades as one liquid surface
    const sl = new Float32Array((nx + 1) * (nz + 1) * 2);
    const at = (i: number, j: number) => fl[(Math.min(nz, Math.max(0, j)) * (nx + 1) + Math.min(nx, Math.max(0, i))) * 3];
    for (let j = 0, c = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++, c++) sl.set([(at(i + 2, j) - at(i - 2, j)) / (4 * d), (at(i, j + 2) - at(i, j - 2)) / (4 * d)], c * 2);
    g.setAttribute('aSlope', new THREE.BufferAttribute(sl, 2));
    g.setIndex(idx);
    return g;
  });
