/**
 * StoryTold halfbrain3d: sculpted cortex geometry.
 *
 * Each cerebral hemisphere is a solid ~41k vertex mesh. The overall form is a smooth union of
 * lobes (signed distance field) cut by a flat medial wall, and the gyri are grown on the mesh
 * itself with a seeded activator/inhibitor (difference of Gaussians) pass, so folds wind and
 * branch like real cortex instead of looking like noise.
 *
 * Coordinates: +x = the person's LEFT, +y = up, +z = front of the head. Everything is seeded, so
 * every render worker builds identical geometry.
 */
import { fbm3, makeRng } from '../brain3d/brainData';

export type Vec3 = [number, number, number];

/** -1 = right hemisphere (the one removed), +1 = left hemisphere (the one that stays) */
export type Side = 1 | -1;

export interface CortexMesh {
  position: Float32Array;
  normal: Float32Array;
  index: Uint32Array;
  /** 0 = bottom of a sulcus, 1 = crest of a gyrus */
  crest: Float32Array;
  /** 0..1 seeded dissolve order (low = goes first) */
  order: Float32Array;
  /** 0..1 corpus callosum / white matter on the exposed medial wall */
  callosum: Float32Array;
  count: number;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const norm = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

// ---------------------------------------------------------------------------
// Hemisphere form (built for the left side, mirrored for the right)
// ---------------------------------------------------------------------------
const smin = (a: number, b: number, k: number) => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return b + (a - b) * h - k * h * (1 - h);
};
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);

function ellipsoid(x: number, y: number, z: number, c: Vec3, r: Vec3): number {
  const px = x - c[0];
  const py = y - c[1];
  const pz = z - c[2];
  const k0 = Math.hypot(px / r[0], py / r[1], pz / r[2]);
  const k1 = Math.hypot(px / (r[0] * r[0]), py / (r[1] * r[1]), pz / (r[2] * r[2])) || 1e-6;
  return (k0 * (k0 - 1)) / k1;
}

/** Signed distance to the unfolded left hemisphere (negative = inside) */
export function hemisphereSdf(x: number, y: number, z: number): number {
  let d = ellipsoid(x, y, z, [0.15, 0.1, -0.02], [0.52, 0.5, 0.84]);
  d = smin(d, ellipsoid(x, y, z, [0.2, 0.08, 0.44], [0.36, 0.4, 0.46]), 0.09);
  d = smin(d, ellipsoid(x, y, z, [0.24, 0.2, -0.24], [0.42, 0.41, 0.48]), 0.09);
  d = smin(d, ellipsoid(x, y, z, [0.19, -0.02, -0.56], [0.31, 0.31, 0.34]), 0.09);
  // Flat orbital / tentorial base
  d = smax(d, -(y + 0.25 + 0.06 * z), 0.09);
  // Temporal lobe: tucked under the Sylvian fissure, tip pointing forward and slightly down
  const ty = y + 0.16 * (z - 0.08);
  d = smin(d, ellipsoid(x, ty, z, [0.41, -0.23, 0.08], [0.235, 0.175, 0.5]), 0.028);
  // Flat medial wall (longitudinal fissure)
  return smax(d, 0.022 - x, 0.035);
}

const CENTER: Vec3 = [0.27, 0.03, 0];

/** Surface point along unit direction `d` from the hemisphere centre (left side) */
export function surfaceAlong(d: Vec3): Vec3 {
  let lo = 0;
  let hi = 1.3;
  for (let i = 0; i < 14; i++) {
    const m = (lo + hi) / 2;
    if (hemisphereSdf(CENTER[0] + d[0] * m, CENTER[1] + d[1] * m, CENTER[2] + d[2] * m) < 0) lo = m;
    else hi = m;
  }
  const r = (lo + hi) / 2;
  return [CENTER[0] + d[0] * r, CENTER[1] + d[1] * r, CENTER[2] + d[2] * r];
}

/** Surface point (either side), pushed `lift` along the ray */
export function cortexPoint(d: Vec3, side: Side, lift = 0): Vec3 {
  const p = surfaceAlong(norm(d));
  const u = norm(d);
  return [side * (p[0] + u[0] * lift), p[1] + u[1] * lift, p[2] + u[2] * lift];
}

// ---------------------------------------------------------------------------
// Icosphere
// ---------------------------------------------------------------------------
const icoCache = new Map<number, { dirs: Float32Array; index: Uint32Array }>();

function icosphere(levels: number) {
  const hit = icoCache.get(levels);
  if (hit) return hit;
  const t = (1 + Math.sqrt(5)) / 2;
  const verts: Vec3[] = (
    [
      [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
      [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
      [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
    ] as Vec3[]
  ).map(norm);
  let faces: number[] = [
    0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8,
    3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1,
  ];
  for (let l = 0; l < levels; l++) {
    const mids = new Map<number, number>();
    const next: number[] = [];
    const mid = (a: number, b: number) => {
      const key = a < b ? a * 1_000_000 + b : b * 1_000_000 + a;
      const m = mids.get(key);
      if (m !== undefined) return m;
      const va = verts[a];
      const vb = verts[b];
      verts.push(norm([va[0] + vb[0], va[1] + vb[1], va[2] + vb[2]]));
      mids.set(key, verts.length - 1);
      return verts.length - 1;
    };
    for (let i = 0; i < faces.length; i += 3) {
      const [a, b, c] = [faces[i], faces[i + 1], faces[i + 2]];
      const ab = mid(a, b);
      const bc = mid(b, c);
      const ca = mid(c, a);
      next.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca);
    }
    faces = next;
  }
  const dirs = new Float32Array(verts.length * 3);
  verts.forEach((v, i) => dirs.set(v, i * 3));
  const out = { dirs, index: new Uint32Array(faces) };
  icoCache.set(levels, out);
  return out;
}

/** Fixed 6-slot neighbour table (missing slots repeat the vertex itself) */
function neighbours(count: number, index: Uint32Array): Int32Array {
  const nb = new Int32Array(count * 6).fill(-1);
  const add = (a: number, b: number) => {
    for (let k = 0; k < 6; k++) {
      const s = a * 6 + k;
      if (nb[s] === b) return;
      if (nb[s] === -1) {
        nb[s] = b;
        return;
      }
    }
  };
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
    add(a, b); add(a, c); add(b, a); add(b, c); add(c, a); add(c, b);
  }
  for (let i = 0; i < nb.length; i++) if (nb[i] === -1) nb[i] = Math.floor(i / 6);
  return nb;
}

function computeNormals(pos: Float32Array, index: Uint32Array): Float32Array {
  const n = new Float32Array(pos.length);
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3;
    const b = index[i + 1] * 3;
    const c = index[i + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const s of [a, b, c]) {
      n[s] += nx;
      n[s + 1] += ny;
      n[s + 2] += nz;
    }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l;
    n[i + 1] /= l;
    n[i + 2] /= l;
  }
  return n;
}

/** Even out triangle sizes (rays graze the medial wall, which would otherwise be badly stretched) */
function relax(pos: Float32Array, nb: Int32Array, rounds: number): void {
  const n = pos.length / 3;
  const tmp = new Float32Array(pos.length);
  for (let r = 0; r < rounds; r++) {
    for (let s = 0; s < 6; s++) {
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 3; k++) {
          let m = 0;
          for (let j = 0; j < 6; j++) m += pos[nb[i * 6 + j] * 3 + k];
          tmp[i * 3 + k] = m / 6;
        }
      }
      pos.set(tmp);
    }
    for (let i = 0; i < n; i++) {
      const d = norm([pos[i * 3] - CENTER[0], pos[i * 3 + 1] - CENTER[1], pos[i * 3 + 2] - CENTER[2]]);
      pos.set(surfaceAlong(d), i * 3);
    }
  }
}

/** Corpus callosum profile on the medial wall: 1 on the C-shaped band, plus distances around it */
function callosumProfile(y: number, z: number) {
  const cy = -0.03;
  const cz = -0.02;
  const e = Math.hypot((y - cy) / 0.2, (z - cz) / 0.36); // 1 = centre of the band
  const above = smoothstep(-0.1, 0.02, y - cy + 0.05);
  const band = Math.exp(-Math.pow((e - 1) / 0.15, 2)) * above;
  const inside = smoothstep(0.9, 0.6, e) * above; // ventricle recess
  const ringSulcus = Math.exp(-Math.pow((e - 1.34) / 0.07, 2)) * above;
  const cingulate = Math.exp(-Math.pow((e - 1.95) / 0.07, 2)) * above;
  const thalamus = Math.exp(-(Math.pow((y + 0.05) / 0.085, 2) + Math.pow((z + 0.04) / 0.13, 2)));
  return { band, inside, ringSulcus, cingulate, thalamus, smooth: smoothstep(1.4, 1.15, e) * above };
}

/** Split every triangle in four; `fields` (stride 1 or 3 arrays) are interpolated at the new midpoints */
function subdivide(index: Uint32Array, count: number, fields: { data: Float32Array; n: number }[]) {
  const mids = new Map<number, number>();
  const pairs: number[] = [];
  const out = new Uint32Array(index.length * 4);
  const mid = (a: number, b: number) => {
    const key = a < b ? a * 4_194_304 + b : b * 4_194_304 + a;
    let m = mids.get(key);
    if (m === undefined) {
      m = count + pairs.length / 2;
      pairs.push(a, b);
      mids.set(key, m);
    }
    return m;
  };
  for (let i = 0, o = 0; i < index.length; i += 3) {
    const a = index[i], b = index[i + 1], c = index[i + 2];
    const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
    for (const v of [a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca]) out[o++] = v;
  }
  const total = count + pairs.length / 2;
  const grown = fields.map(({ data, n }) => {
    const g = new Float32Array(total * n);
    g.set(data);
    for (let i = 0; i < pairs.length; i += 2) {
      for (let k = 0; k < n; k++) {
        g[(count + i / 2) * n + k] = (data[pairs[i] * n + k] + data[pairs[i + 1] * n + k]) / 2;
      }
    }
    return g;
  });
  return { index: out, count: total, fields: grown };
}

const GROW_LEVEL = 5;
const meshCache = new Map<string, CortexMesh>();

/** `levels` 7 = ~164k vertices (hero), 6 = ~41k (small copies). Folds are always grown at level 5. */
export function getHemisphere(side: Side, levels = 7): CortexMesh {
  const key = `${side}:${levels}`;
  const hit = meshCache.get(key);
  if (hit) return hit;

  const ico = icosphere(GROW_LEVEL);
  const dirs = ico.dirs;
  let index = ico.index;
  let count = dirs.length / 3;
  const nb = neighbours(count, index);
  let base: Float32Array = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const p = surfaceAlong([dirs[i * 3], dirs[i * 3 + 1], dirs[i * 3 + 2]]);
    base.set(p, i * 3);
  }
  relax(base, nb, 10);

  // --- Diffusion rate per vertex so fold width stays constant in world units
  const len2 = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    let s = 0;
    for (let k = 0; k < 6; k++) {
      const j = nb[i * 6 + k];
      s += (base[i * 3] - base[j * 3]) ** 2 + (base[i * 3 + 1] - base[j * 3 + 1]) ** 2 + (base[i * 3 + 2] - base[j * 3 + 2]) ** 2;
    }
    len2[i] = s / 6;
  }
  const D = 3.4e-4;
  const rate = new Float32Array(count);
  for (let i = 0; i < count; i++) rate[i] = Math.min(1, D / len2[i]);

  // --- Seed field: random waves of one wavelength (isotropic, no grid artefacts)
  const rng = makeRng(side === 1 ? 20191119 : 60842);
  const waves = Array.from({ length: 26 }, () => {
    const u = rng() * 2 - 1;
    const th = rng() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const k = (2 * Math.PI) / 0.155;
    return [s * Math.cos(th) * k, u * k, s * Math.sin(th) * k, rng() * Math.PI * 2];
  });
  let u: Float32Array = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2];
    let v = 0;
    // Domain warp: bends and pinches the folds so they never run parallel for long
    const wx = x + 0.13 * (fbm3(x * 3.1 + 5, y * 3.1, z * 3.1, 2) - 0.5) * 2;
    const wy = y + 0.13 * (fbm3(x * 3.1, y * 3.1 + 9, z * 3.1, 2) - 0.5) * 2;
    const wz = z + 0.13 * (fbm3(x * 3.1, y * 3.1, z * 3.1 + 7, 2) - 0.5) * 2;
    for (const w of waves) v += Math.cos(w[0] * wx + w[1] * wy + w[2] * wz + w[3]);
    u[i] = v / 5;
  }

  const blur = (src: Float32Array, steps: number) => {
    let a: Float32Array = src;
    let b: Float32Array = new Float32Array(count);
    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < count; i++) {
        const o = i * 6;
        const m = (a[nb[o]] + a[nb[o + 1]] + a[nb[o + 2]] + a[nb[o + 3]] + a[nb[o + 4]] + a[nb[o + 5]]) / 6;
        b[i] = a[i] + (m - a[i]) * rate[i];
      }
      const t = a === src ? new Float32Array(count) : a;
      a = b;
      b = t;
    }
    return a;
  };

  // --- Grow the labyrinth. Both signs become gyri; the thin zero line between them is the sulcus.
  const n1 = 4;
  const n2 = 8;
  for (let it = 0; it < 6; it++) {
    const g1 = blur(u, n1);
    const g2 = blur(g1, n2);
    const next = new Float32Array(count);
    for (let i = 0; i < count; i++) next[i] = Math.tanh(5 * (g1[i] - g2[i]));
    u = next;
  }
  let soft = blur(u, 2);

  // --- Refine: smooth fields are interpolated, so the creases stay crisp at any density
  for (let l = GROW_LEVEL; l < levels; l++) {
    const fine = subdivide(index, count, [{ data: base, n: 3 }, { data: soft, n: 1 }]);
    index = fine.index;
    count = fine.count;
    const fnb = neighbours(count, index);
    base = fine.fields[0];
    const src = fine.fields[1];
    soft = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const o = i * 6;
      const m = (src[fnb[o]] + src[fnb[o + 1]] + src[fnb[o + 2]] + src[fnb[o + 3]] + src[fnb[o + 4]] + src[fnb[o + 5]]) / 6;
      soft[i] = 0.4 * src[i] + 0.6 * m;
      const d = norm([base[i * 3] - CENTER[0], base[i * 3 + 1] - CENTER[1], base[i * 3 + 2] - CENTER[2]]);
      base.set(surfaceAlong(d), i * 3);
    }
  }
  const baseN = computeNormals(base, index);

  // --- Displace
  const pos = new Float32Array(count * 3);
  const crest = new Float32Array(count);
  const callosum = new Float32Array(count);
  const order = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2];
    const nx = baseN[i * 3], ny = baseN[i * 3 + 1], nz = baseN[i * 3 + 2];
    const medial = smoothstep(0.6, 0.92, -nx) * smoothstep(0.12, 0.05, x);
    const s0 = clamp(Math.hypot(soft[i], 0.045) / 0.72 - 0.0625, 0, 1);
    // Rounded crest with a gentle height variation and shallow tertiary dimples
    let h = 1 - Math.pow(1 - s0, 2.0);
    h *= 0.86 + 0.28 * (fbm3(x * 9 + 3, y * 9, z * 9, 2) - 0.25);
    h = clamp(h, 0, 1);
    // Central sulcus: one long groove over the convexity
    const cz = -0.02 + 0.3 * (y - 0.3) + 0.03 * Math.sin(y * 16 + 1);
    const central = Math.exp(-Math.pow((z - cz) / 0.016, 2)) * smoothstep(0.02, 0.16, y) * (1 - medial);
    h *= 1 - 0.85 * central;

    let depth = 0.052 * (1 - h);
    let cal = 0;
    if (medial > 0.001) {
      const c = callosumProfile(y, z);
      let mh = h * (1 - 0.8 * c.cingulate) * (1 - c.ringSulcus);
      mh = mh * (1 - c.smooth) + c.smooth * 0.85;
      let md = 0.036 * (1 - mh) + 0.075 * c.inside * (1 - 0.85 * c.thalamus) - 0.014 * c.band;
      md = Math.max(md, -0.016);
      h = h * (1 - medial) + medial * clamp(mh - 0.6 * c.inside * (1 - c.thalamus), 0, 1);
      depth = depth * (1 - medial) + medial * md;
      cal = medial * clamp(c.band + 0.45 * c.thalamus, 0, 1);
    }
    pos[i * 3] = side * (x - nx * depth);
    pos[i * 3 + 1] = y - ny * depth;
    pos[i * 3 + 2] = z - nz * depth;
    crest[i] = h;
    callosum[i] = cal;
    // Dissolve order: starts at the midline cut and at the crown, broken up by noise
    const f = fbm3(x * 5.5 + 9, y * 5.5, z * 5.5, 4);
    order[i] = clamp(0.62 * f + 0.38 * (x / 0.66) + 0.16 * (0.5 - y) - 0.04, 0, 1);
  }

  let idx = index;
  if (side === -1) {
    // Mirroring flips the winding
    idx = new Uint32Array(index.length);
    for (let i = 0; i < index.length; i += 3) {
      idx[i] = index[i];
      idx[i + 1] = index[i + 2];
      idx[i + 2] = index[i + 1];
    }
  }
  // Two smoothing passes on the normals: hides triangle stitching along the tight creases
  let normal = computeNormals(pos, idx);
  const nnb = neighbours(count, idx);
  for (let pass = 0; pass < 2; pass++) {
    const sm = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      let x = normal[i * 3] * 2, y = normal[i * 3 + 1] * 2, z = normal[i * 3 + 2] * 2;
      for (let k = 0; k < 6; k++) {
        const j = nnb[i * 6 + k] * 3;
        x += normal[j];
        y += normal[j + 1];
        z += normal[j + 2];
      }
      const l = Math.hypot(x, y, z) || 1;
      sm[i * 3] = x / l;
      sm[i * 3 + 1] = y / l;
      sm[i * 3 + 2] = z / l;
    }
    normal = sm;
  }
  const out: CortexMesh = { position: pos, normal, index: idx, crest, order, callosum, count };
  meshCache.set(key, out);
  return out;
}

const hullCache = new Map<Side, { position: Float32Array; normal: Float32Array; index: Uint32Array }>();

/** Smooth, unfolded outline of a hemisphere: the fluid that fills the space after the operation */
export function getHull(side: Side) {
  const hit = hullCache.get(side);
  if (hit) return hit;
  const { dirs, index } = icosphere(GROW_LEVEL);
  const position = new Float32Array(dirs.length);
  for (let i = 0; i < dirs.length; i += 3) {
    const p = surfaceAlong([dirs[i], dirs[i + 1], dirs[i + 2]]);
    position.set([side * p[0], p[1], p[2]], i);
  }
  const idx = side === 1 ? index : index.map((_, i) => index[i % 3 === 0 ? i : i % 3 === 1 ? i + 1 : i - 1]);
  const out = { position, normal: computeNormals(position, idx), index: idx };
  hullCache.set(side, out);
  return out;
}

// ---------------------------------------------------------------------------
// Cerebellum + brainstem (both survive a hemispherectomy)
// ---------------------------------------------------------------------------
let stemCache: CortexMesh | null = null;

export function getHindbrain(): CortexMesh {
  if (stemCache) return stemCache;
  const { dirs, index } = icosphere(6);
  const n = dirs.length / 3;
  const pos: number[] = [];
  const crest: number[] = [];
  const idx: number[] = [];
  const order: number[] = [];

  // Cerebellum: two lobes, fine horizontal folia
  for (let i = 0; i < n; i++) {
    const dx = dirs[i * 3], dy = dirs[i * 3 + 1], dz = dirs[i * 3 + 2];
    const notch = Math.exp(-Math.pow(dx / 0.2, 2)) * smoothstep(0.3, -0.7, dz);
    const lobes = 1 + 0.07 * Math.sin(Math.abs(dx) * 2.6) - 0.2 * notch;
    const x = dx * 0.38 * lobes;
    const y = -0.325 + dy * (dy > 0 ? 0.13 : 0.165) * lobes;
    const z = -0.42 + dz * 0.25 * lobes;
    // Folia run side to side, stacked around the transverse axis
    const phi = Math.atan2(dy, -dz) + 0.18 * Math.abs(dx);
    const fol = Math.abs(Math.sin(phi * 21 + 0.35 * Math.sin(x * 22)));
    const h = Math.pow(fol, 0.55) * smoothstep(0.995, 0.9, Math.abs(dx)) + smoothstep(0.9, 0.995, Math.abs(dx));
    pos.push(x - dx * 0.01 * (1 - h), y - dy * 0.01 * (1 - h), z - dz * 0.01 * (1 - h));
    crest.push(0.15 + 0.7 * h);
    order.push(fbm3(x * 6, y * 6, z * 6, 3));
  }
  for (let i = 0; i < index.length; i++) idx.push(index[i]);

  // Brainstem: pons bulge tapering into the medulla and cord stump
  const rings = 60;
  const seg = 40;
  const start = pos.length / 3;
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const yy = -0.14 - t * 0.68;
    const pons = Math.exp(-Math.pow((t - 0.3) / 0.13, 2));
    const cap = Math.sqrt(clamp(1 - Math.pow(clamp((t - 0.94) / 0.06, 0, 1), 2), 0, 1));
    const rad = (0.098 - 0.045 * smoothstep(0.3, 0.8, t)) * (1 + 0.32 * pons) * cap;
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      const groove = 1 - 0.09 * Math.exp(-Math.pow(Math.sin(a - Math.PI / 2) - 1, 2) / 0.004);
      pos.push(Math.cos(a) * rad * groove, yy, -0.16 - t * 0.14 + Math.sin(a) * rad * 0.9 * groove + 0.035 * pons);
      crest.push(0.75 + 0.2 * Math.sin(a * 6));
      order.push(0.3 + 0.7 * t);
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < seg; s++) {
      const a = start + r * seg + s;
      const b = start + r * seg + ((s + 1) % seg);
      const c = a + seg;
      const d = b + seg;
      idx.push(a, b, c, b, d, c);
    }
  }
  const position = new Float32Array(pos);
  const ix = new Uint32Array(idx);
  stemCache = {
    position,
    normal: computeNormals(position, ix),
    index: ix,
    crest: new Float32Array(crest),
    order: new Float32Array(order),
    callosum: new Float32Array(crest.length),
    count: crest.length,
  };
  return stemCache;
}

// ---------------------------------------------------------------------------
// Shatter particles
// ---------------------------------------------------------------------------
export interface ShatterCloud {
  position: Float32Array;
  normal: Float32Array;
  order: Float32Array;
  rand: Float32Array;
  count: number;
}

const shatterCache = new Map<string, ShatterCloud>();

/** Particles sampled from a hemisphere's surface, carrying the same dissolve order as the mesh */
export function getShatter(side: Side, count = 6500): ShatterCloud {
  const key = `${side}:${count}`;
  const hit = shatterCache.get(key);
  if (hit) return hit;
  const m = getHemisphere(side);
  const rng = makeRng(7719 + side);
  const out: ShatterCloud = {
    position: new Float32Array(count * 3),
    normal: new Float32Array(count * 3),
    order: new Float32Array(count),
    rand: new Float32Array(count * 3),
    count,
  };
  for (let i = 0; i < count; i++) {
    const v = Math.floor(rng() * m.count);
    for (let k = 0; k < 3; k++) {
      out.position[i * 3 + k] = m.position[v * 3 + k];
      out.normal[i * 3 + k] = m.normal[v * 3 + k];
      out.rand[i * 3 + k] = rng();
    }
    out.order[i] = m.order[v];
  }
  shatterCache.set(key, out);
  return out;
}

// ---------------------------------------------------------------------------
// Tubes: liquid-gold bridges, sparse baseline links, seizure arcs
// ---------------------------------------------------------------------------
export interface TubeSet {
  center: Float32Array;
  normal: Float32Array;
  /** x = 0..1 along the strand, y = radius, z = seed */
  info: Float32Array;
  /** x = growth start (sec), y = growth duration (sec) */
  timing: Float32Array;
  index: Uint32Array;
  /** Synaptic end nodes: xyz, and [time the strand arrives, size, seed] */
  nodes: Float32Array;
  nodeInfo: Float32Array;
}

interface Strand {
  pts: Vec3[];
  radius: number;
  start: number;
  dur: number;
  seed: number;
}

function buildTubes(strands: Strand[], ends: { p: Vec3; at: number; size: number; seed: number }[], ringSeg = 7): TubeSet {
  const center: number[] = [];
  const normal: number[] = [];
  const info: number[] = [];
  const timing: number[] = [];
  const index: number[] = [];
  for (const s of strands) {
    const n = s.pts.length;
    const first = center.length / 3;
    let ref: Vec3 = [0.31, 0.92, 0.23];
    for (let i = 0; i < n; i++) {
      const a = s.pts[Math.max(0, i - 1)];
      const b = s.pts[Math.min(n - 1, i + 1)];
      const t = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      // Parallel-transport the frame along the strand
      const dt = ref[0] * t[0] + ref[1] * t[1] + ref[2] * t[2];
      const e1 = norm([ref[0] - t[0] * dt, ref[1] - t[1] * dt, ref[2] - t[2] * dt]);
      ref = e1;
      const e2: Vec3 = [t[1] * e1[2] - t[2] * e1[1], t[2] * e1[0] - t[0] * e1[2], t[0] * e1[1] - t[1] * e1[0]];
      for (let k = 0; k < ringSeg; k++) {
        const an = (k / ringSeg) * Math.PI * 2;
        const c = Math.cos(an);
        const q = Math.sin(an);
        center.push(...s.pts[i]);
        normal.push(e1[0] * c + e2[0] * q, e1[1] * c + e2[1] * q, e1[2] * c + e2[2] * q);
        info.push(i / (n - 1), s.radius, s.seed);
        timing.push(s.start, s.dur);
      }
    }
    for (let i = 0; i < n - 1; i++) {
      for (let k = 0; k < ringSeg; k++) {
        const a = first + i * ringSeg + k;
        const b = first + i * ringSeg + ((k + 1) % ringSeg);
        index.push(a, b, a + ringSeg, b, b + ringSeg, a + ringSeg);
      }
    }
  }
  return {
    center: new Float32Array(center),
    normal: new Float32Array(normal),
    info: new Float32Array(info),
    timing: new Float32Array(timing),
    index: new Uint32Array(index),
    nodes: new Float32Array(ends.flatMap((e) => e.p)),
    nodeInfo: new Float32Array(ends.flatMap((e) => [e.at, e.size, e.seed])),
  };
}

const bez = (a: Vec3, b: Vec3, c: Vec3, d: Vec3, t: number): Vec3 => {
  const u = 1 - t;
  const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [0, 1, 2].map((k) => w[0] * a[k] + w[1] * b[k] + w[2] * c[k] + w[3] * d[k]) as Vec3;
};

/** Organic sway made of low harmonics only: liquid bends, never corners */
function wander(p: Vec3, seed: number, t: number, amp: number): Vec3 {
  const e = Math.sin(Math.PI * t) * amp * 0.3;
  const sway = (k: number) =>
    Math.sin(t * (6.5 + 3 * k) + seed * (41 + 17 * k)) + 0.45 * Math.sin(t * (14 + 2.5 * k) + seed * (97 + 29 * k));
  return [p[0] + sway(0) * e, p[1] + sway(1) * e, p[2] + sway(2) * e];
}

export interface NetworkSpec {
  key: string;
  side: Side;
  /** Growth start time of each main bridge (its first node locks at start + dur) */
  starts: number[];
  dur: number;
  radius: number;
  /** Side branches per bridge */
  branches: number;
  seed: number;
}

const netCache = new Map<string, TubeSet>();

/**
 * Long-range association bridges: every main strand runs from one patch of cortex to a distant one,
 * dipping through the white matter, and throws off root-like branches that land on their own nodes.
 */
export function getNetwork(spec: NetworkSpec): TubeSet {
  const hit = netCache.get(spec.key);
  if (hit) return hit;
  const rng = makeRng(spec.seed);
  const strands: Strand[] = [];
  const ends: { p: Vec3; at: number; size: number; seed: number }[] = [];
  const dir = (): Vec3 => {
    // Lateral, dorsal and polar cortex only: keeps nodes off the flat medial wall
    for (;;) {
      const u = rng() * 2 - 1;
      const th = rng() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const d: Vec3 = [s * Math.cos(th), u, s * Math.sin(th)];
      if (d[0] > -0.35 && d[1] > -0.75) return d;
    }
  };
  const inside = (d: Vec3): Vec3 => cortexPoint(d, spec.side, -0.075);
  const mid = (p: Vec3, f: number): Vec3 => {
    const c: Vec3 = [spec.side * 0.24, 0.05, 0];
    return [p[0] + (c[0] - p[0]) * f, p[1] + (c[1] - p[1]) * f, p[2] + (c[2] - p[2]) * f];
  };

  for (const start of spec.starts) {
    let a = inside(dir());
    let b = inside(dir());
    // Favour long front-to-back spans
    for (let tries = 0; tries < 12 && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.75; tries++) {
      a = inside(dir());
      b = inside(dir());
    }
    const seed = rng();
    const c1 = mid(a, 0.12 + 0.45 * rng());
    const c2 = mid(b, 0.12 + 0.45 * rng());
    const N = 84;
    const pts: Vec3[] = [];
    for (let i = 0; i <= N; i++) pts.push(wander(bez(a, c1, c2, b, i / N), seed, i / N, 0.16));
    const radius = spec.radius * (0.75 + 0.6 * rng());
    strands.push({ pts, radius, start, dur: spec.dur, seed });
    ends.push({ p: a, at: start, size: 1.0, seed: rng() });
    ends.push({ p: b, at: start + spec.dur, size: 1.35, seed: rng() });

    for (let k = 0; k < spec.branches; k++) {
      const from = 0.25 + 0.6 * rng();
      const i0 = Math.round(from * N);
      const o = pts[i0];
      const tan = norm([pts[i0 + 1][0] - pts[i0 - 1][0], pts[i0 + 1][1] - pts[i0 - 1][1], pts[i0 + 1][2] - pts[i0 - 1][2]]);
      // Pick the landing spot closest to "forward and outward" from the branch point
      let best: Vec3 = b;
      let bestScore = Infinity;
      for (let q = 0; q < 14; q++) {
        const e = inside(dir());
        const v: Vec3 = [e[0] - o[0], e[1] - o[1], e[2] - o[2]];
        const l = Math.hypot(...v);
        const fwd = (v[0] * tan[0] + v[1] * tan[1] + v[2] * tan[2]) / (l || 1);
        const score = Math.abs(l - 0.34) - 0.25 * fwd;
        if (score < bestScore) {
          bestScore = score;
          best = e;
        }
      }
      const h: Vec3 = [o[0] + tan[0] * 0.14, o[1] + tan[1] * 0.14, o[2] + tan[2] * 0.14];
      const g = mid(best, 0.3);
      const bs = rng();
      const M = 44;
      const bp: Vec3[] = [];
      for (let i = 0; i <= M; i++) bp.push(wander(bez(o, h, g, best, i / M), bs, i / M, 0.12));
      const bStart = start + spec.dur * from;
      const bDur = spec.dur * 0.6;
      strands.push({ pts: bp, radius: radius * 0.55, start: bStart, dur: bDur, seed: bs });
      ends.push({ p: best, at: bStart + bDur, size: 0.8, seed: rng() });
    }
  }
  const out = buildTubes(strands, ends, spec.radius > 0.01 ? 14 : 8);
  netCache.set(spec.key, out);
  return out;
}

const arcCache = new Map<string, TubeSet>();

/** Jagged electrical arcs crawling just above the cortex. `start` holds a 0..1 spread order. */
export function getArcs(side: Side, count: number, seed: number): TubeSet {
  const key = `${side}:${count}:${seed}`;
  const hit = arcCache.get(key);
  if (hit) return hit;
  const rng = makeRng(seed);
  const strands: Strand[] = [];
  const focus = norm([0.75, 0.25, 0.1]); // seizure focus on the lateral cortex
  for (let i = 0; i < count; i++) {
    const spread = Math.pow(rng(), 0.7);
    const jitter = (amt: number): Vec3 => [(rng() - 0.5) * amt, (rng() - 0.5) * amt, (rng() - 0.5) * amt];
    const j0 = jitter(2.4 * spread);
    const d0 = norm([focus[0] + j0[0], focus[1] + j0[1], focus[2] + j0[2]]);
    const j1 = jitter(1.7);
    const d1 = norm([d0[0] + j1[0], d0[1] + j1[1], d0[2] + j1[2]]);
    const N = 26;
    const pts: Vec3[] = [];
    let kick: Vec3 = [0, 0, 0];
    for (let k = 0; k <= N; k++) {
      const t = k / N;
      if (k % 2 === 0) kick = jitter(0.09 * Math.sin(Math.PI * t) + 0.012);
      const d = norm([
        d0[0] + (d1[0] - d0[0]) * t + kick[0],
        d0[1] + (d1[1] - d0[1]) * t + kick[1],
        d0[2] + (d1[2] - d0[2]) * t + kick[2],
      ]);
      pts.push(cortexPoint(d, side, 0.012 + 0.1 * Math.sin(Math.PI * t) * (0.3 + 0.7 * rng())));
    }
    strands.push({ pts, radius: 0.0035 + 0.0045 * rng(), start: spread, dur: 1, seed: rng() });
  }
  const out = buildTubes(strands, [], 5);
  arcCache.set(key, out);
  return out;
}

// ---------------------------------------------------------------------------
// fMRI cross sections
// ---------------------------------------------------------------------------
export interface SliceMesh {
  position: Float32Array;
  /** 0 at the slice centre, 1 at the pial surface */
  radial: Float32Array;
  index: Uint32Array;
  z: number;
}

const sliceCache = new Map<string, SliceMesh>();

/** Coronal slice of a folded hemisphere at depth z, as a fan built from the true mesh contour */
export function getSlice(side: Side, z: number): SliceMesh {
  const key = `${side}:${z.toFixed(4)}`;
  const hit = sliceCache.get(key);
  if (hit) return hit;
  const m = getHemisphere(side);
  const BINS = 220;
  const rad = new Float32Array(BINS);
  const cx = side * 0.25;
  const cy = 0.04;
  const p = m.position;
  for (let i = 0; i < m.index.length; i += 3) {
    const tri = [m.index[i] * 3, m.index[i + 1] * 3, m.index[i + 2] * 3];
    for (let e = 0; e < 3; e++) {
      const a = tri[e];
      const b = tri[(e + 1) % 3];
      const da = p[a + 2] - z;
      const db = p[b + 2] - z;
      if (da * db >= 0) continue;
      const t = da / (da - db);
      const x = p[a] + (p[b] - p[a]) * t - cx;
      const y = p[a + 1] + (p[b + 1] - p[a + 1]) * t - cy;
      const bin = Math.floor(((Math.atan2(y, x) / (Math.PI * 2) + 1) % 1) * BINS) % BINS;
      rad[bin] = Math.max(rad[bin], Math.hypot(x, y));
    }
  }
  for (let pass = 0; pass < BINS; pass++) {
    let holes = 0;
    for (let b = 0; b < BINS; b++) {
      if (rad[b] > 0) continue;
      const v = Math.max(rad[(b + 1) % BINS], rad[(b + BINS - 1) % BINS]);
      if (v > 0) rad[b] = v;
      else holes++;
    }
    if (!holes) break;
  }
  const RINGS = 8;
  const pos: number[] = [];
  const radial: number[] = [];
  const index: number[] = [];
  for (let r = 0; r <= RINGS; r++) {
    const f = Math.pow(r / RINGS, 0.7);
    for (let b = 0; b < BINS; b++) {
      const a = ((b + 0.5) / BINS) * Math.PI * 2;
      pos.push(cx + Math.cos(a) * rad[b] * f, cy + Math.sin(a) * rad[b] * f, 0);
      radial.push(f);
      if (r < RINGS) {
        const i0 = r * BINS + b;
        const i1 = r * BINS + ((b + 1) % BINS);
        index.push(i0, i0 + BINS, i1, i1, i0 + BINS, i1 + BINS);
      }
    }
  }
  const out = { position: new Float32Array(pos), radial: new Float32Array(radial), index: new Uint32Array(index), z };
  sliceCache.set(key, out);
  return out;
}
