/**
 * StoryTold voice3d: signed distance helpers and a sparse surface-nets mesher.
 * Pure functions of their inputs, so every render worker builds identical geometry.
 */
export type Vec3 = [number, number, number];
export type Vec2 = [number, number];
export type Sdf = (x: number, y: number, z: number) => number;

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const sstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
export const bump = (d: number, w: number) => Math.exp(-(d * d) / (w * w));

export function ellipsoid(x: number, y: number, z: number, c: Vec3, r: Vec3): number {
  const px = x - c[0];
  const py = y - c[1];
  const pz = z - c[2];
  const k0 = Math.sqrt((px / r[0]) ** 2 + (py / r[1]) ** 2 + (pz / r[2]) ** 2);
  const k1 = Math.sqrt((px / (r[0] * r[0])) ** 2 + (py / (r[1] * r[1])) ** 2 + (pz / (r[2] * r[2])) ** 2) || 1e-6;
  return (k0 * (k0 - 1)) / k1;
}

export function capsule(x: number, y: number, z: number, a: Vec3, b: Vec3, ra: number, rb = ra): number {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const px = x - a[0], py = y - a[1], pz = z - a[2];
  const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return Math.sqrt((px - bx * h) ** 2 + (py - by * h) ** 2 + (pz - bz * h) ** 2) - (ra + (rb - ra) * h);
}

/** Signed distance to a closed polygon */
export function polygon(px: number, py: number, pts: Vec2[]): number {
  let d = Infinity;
  let s = 1;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i++) {
    const ex = pts[j][0] - pts[i][0], ey = pts[j][1] - pts[i][1];
    const wx = px - pts[i][0], wy = py - pts[i][1];
    const h = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1);
    d = Math.min(d, (wx - ex * h) ** 2 + (wy - ey * h) ** 2);
    const c1 = py >= pts[i][1], c2 = py < pts[j][1], c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d);
}

/** Closed or open Catmull-Rom resample of 2D control points */
export function spline2(pts: Vec2[], per: number, closed: boolean): Vec2[] {
  const n = pts.length;
  const at = (i: number) => (closed ? pts[((i % n) + n) % n] : pts[clamp(i, 0, n - 1)]);
  const out: Vec2[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per;
      const f = (j: 0 | 1) =>
        0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
      out.push([f(0), f(1)]);
    }
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}

export interface Solid {
  position: Float32Array;
  normal: Float32Array;
  index: Uint32Array;
}

const B = 4;
/**
 * Naive surface nets over a sparse grid: 4-cell blocks far from the surface are never sampled
 * (`slack` widens that test for fields that overestimate distance).
 * Normals come from the field itself, so the glass reads smooth even between vertices.
 */
export function meshSdf(sdf: Sdf, min: Vec3, max: Vec3, cell: number, slack = 1.5): Solid {
  const nb = [0, 1, 2].map((k) => Math.ceil((max[k] - min[k]) / (cell * B)));
  const n = nb.map((v) => v * B + 1);
  const field = new Float32Array(n[0] * n[1] * n[2]).fill(1e3);
  const id = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k);
  const blocks: Vec3[] = [];
  const reach = cell * B * 0.87 * slack;
  for (let c = 0; c < nb[2]; c++)
    for (let b = 0; b < nb[1]; b++)
      for (let a = 0; a < nb[0]; a++) {
        const h = B / 2;
        const d = sdf(min[0] + (a * B + h) * cell, min[1] + (b * B + h) * cell, min[2] + (c * B + h) * cell);
        if (Math.abs(d) > reach) continue;
        blocks.push([a, b, c]);
        for (let k = 0; k <= B; k++)
          for (let j = 0; j <= B; j++)
            for (let i = 0; i <= B; i++) {
              const o = id(a * B + i, b * B + j, c * B + k);
              if (field[o] === 1e3)
                field[o] = sdf(min[0] + (a * B + i) * cell, min[1] + (b * B + j) * cell, min[2] + (c * B + k) * cell);
            }
      }
  const vert = new Map<number, number>();
  const pos: number[] = [];
  const corner = [0, 1, n[0], n[0] + 1, n[0] * n[1], n[0] * n[1] + 1, n[0] * n[1] + n[0], n[0] * n[1] + n[0] + 1];
  const v = new Float64Array(8);
  for (const [a, b, c] of blocks)
    for (let k = c * B; k < (c + 1) * B; k++)
      for (let j = b * B; j < (b + 1) * B; j++)
        for (let i = a * B; i < (a + 1) * B; i++) {
          const o = id(i, j, k);
          let mask = 0;
          for (let q = 0; q < 8; q++) {
            v[q] = field[o + corner[q]];
            if (v[q] < 0) mask |= 1 << q;
          }
          if (mask === 0 || mask === 255) continue;
          let sx = 0, sy = 0, sz = 0, m = 0;
          for (let q = 0; q < 8; q++)
            for (const ax of [1, 2, 4]) {
              if (q & ax) continue;
              const r = q | ax;
              if (v[q] < 0 === v[r] < 0) continue;
              const t = v[q] / (v[q] - v[r]);
              sx += (q & 1) + (ax === 1 ? t : 0);
              sy += ((q >> 1) & 1) + (ax === 2 ? t : 0);
              sz += ((q >> 2) & 1) + (ax === 4 ? t : 0);
              m++;
            }
          vert.set(o, pos.length / 3);
          pos.push(min[0] + (i + sx / m) * cell, min[1] + (j + sy / m) * cell, min[2] + (k + sz / m) * cell);
        }
  const index: number[] = [];
  const quad = (a?: number, b?: number, c?: number, d?: number, flip?: boolean) => {
    if (a === undefined || b === undefined || c === undefined || d === undefined) return;
    if (flip) index.push(a, b, c, a, c, d);
    else index.push(a, c, b, a, d, c);
  };
  const X = 1, Y = n[0], Z = n[0] * n[1];
  for (const o of vert.keys()) {
    const f = field[o] < 0;
    if (f !== field[o + X] < 0) quad(vert.get(o), vert.get(o - Y), vert.get(o - Y - Z), vert.get(o - Z), f);
    if (f !== field[o + Y] < 0) quad(vert.get(o), vert.get(o - Z), vert.get(o - X - Z), vert.get(o - X), f);
    if (f !== field[o + Z] < 0) quad(vert.get(o), vert.get(o - X), vert.get(o - X - Y), vert.get(o - Y), f);
  }
  const position = new Float32Array(pos);
  const normal = new Float32Array(pos.length);
  const e = cell * 0.6;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    // Tetrahedral gradient: four samples instead of six
    const a = sdf(x + e, y - e, z - e), b = sdf(x - e, y - e, z + e), c = sdf(x - e, y + e, z - e), d = sdf(x + e, y + e, z + e);
    const gx = a - b - c + d, gy = -a - b + c + d, gz = -a + b - c + d;
    const l = Math.hypot(gx, gy, gz) || 1;
    normal.set([gx / l, gy / l, gz / l], i);
  }
  return { position, normal, index: new Uint32Array(index) };
}
