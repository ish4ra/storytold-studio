/**
 * StoryTold brain3d — deterministic procedural neuro-anatomy point clouds.
 *
 * Everything here is seeded (no Math.random) so every Remotion frame and every
 * render worker sees byte-identical geometry. Coordinates: +x = patient's left
 * hemisphere side, +y = superior (up), +z = anterior (frontal pole). The whole
 * brain fits roughly inside a 1.45 x 1.25 x 1.75 box centred near the origin.
 */

export const BRAIN_CYAN = '#38BDF8';
export const BRAIN_GOLD = '#FBBF24';
export const VOID_BG = '#03060E';

/** mulberry32 seeded PRNG */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Tiny deterministic 3D value noise + fbm
// ---------------------------------------------------------------------------
function hash3(x: number, y: number, z: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

export function valueNoise3(x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = smooth(x - xi);
  const yf = smooth(y - yi);
  const zf = smooth(z - zi);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const c000 = hash3(xi, yi, zi);
  const c100 = hash3(xi + 1, yi, zi);
  const c010 = hash3(xi, yi + 1, zi);
  const c110 = hash3(xi + 1, yi + 1, zi);
  const c001 = hash3(xi, yi, zi + 1);
  const c101 = hash3(xi + 1, yi, zi + 1);
  const c011 = hash3(xi, yi + 1, zi + 1);
  const c111 = hash3(xi + 1, yi + 1, zi + 1);
  return lerp(
    lerp(lerp(c000, c100, xf), lerp(c010, c110, xf), yf),
    lerp(lerp(c001, c101, xf), lerp(c011, c111, xf), yf),
    zf
  );
}

export function fbm3(x: number, y: number, z: number, octaves = 4): number {
  let amp = 0.5;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise3(x * freq, y * freq, z * freq);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

/** Ridged noise in 0..1 — peaks trace thin winding crests (gyri), valleys = sulci */
function ridged(x: number, y: number, z: number): number {
  const n = fbm3(x, y, z, 3) * 2 - 1;
  return 1 - Math.abs(n);
}

// ---------------------------------------------------------------------------
// Cerebral hemisphere surface model
// ---------------------------------------------------------------------------
type Vec3 = [number, number, number];

/** Surface point of one hemisphere along unit direction d (side = +1 left / -1 right) */
function hemisphereSurface(d: Vec3, side: number): Vec3 {
  const [dx, dy, dz] = d;
  const lateral = dx * side; // >0 faces outward, <0 faces the midline
  // Lateral side rounds out fully; medial side is a near-flat wall (longitudinal fissure)
  const ax = lateral >= 0 ? 0.37 : 0.34;
  const lx = lateral >= 0 ? lateral : -Math.pow(-lateral, 0.32);

  // Frontal lobe is taller/rounder, occipital pole slightly narrower and pointier
  const frontal = Math.max(0, dz);
  const occipital = Math.max(0, -dz);
  const ay = (dy >= 0 ? 0.58 : 0.4) * (1 + 0.06 * frontal - 0.1 * occipital * occipital);
  const az = 0.86 + 0.03 * frontal;

  let x = side * (0.375 + ax * lx * (1 - 0.12 * occipital));
  let y = ay * dy + 0.04;
  let z = az * dz;

  // Temporal lobe: lateral-inferior bulge in the anterior half, sitting below the Sylvian fissure
  if (dy < 0.05 && lateral > -0.2) {
    const tz = Math.exp(-Math.pow((dz - 0.12) / 0.42, 2));
    const ty = Math.exp(-Math.pow((dy + 0.45) / 0.35, 2));
    const bulge = tz * ty;
    x += side * 0.06 * bulge;
    y -= 0.16 * bulge;
  }

  // Flattened orbital base under the frontal lobe
  if (dy < -0.3 && dz > 0.45) y *= 0.82;

  return [x, y, z];
}

function randomUnit(rng: () => number): Vec3 {
  const u = rng() * 2 - 1;
  const th = rng() * Math.PI * 2;
  const s = Math.sqrt(1 - u * u);
  return [s * Math.cos(th), u, s * Math.sin(th)];
}

export interface BrainCloud {
  positions: Float32Array;
  /** per-point random 0..1 (twinkle phase, size jitter) */
  rand: Float32Array;
  /** 0 cortex, 1 cerebellum, 2 brainstem, 3 inner volume haze */
  region: Float32Array;
  count: number;
}

let cachedCloud: BrainCloud | null = null;

/**
 * ~6,900-point translucent brain: gyri-weighted bi-hemisphere cortex,
 * foliated cerebellum, tapered brainstem and a faint inner volumetric haze.
 */
export function getBrainCloud(): BrainCloud {
  if (cachedCloud) return cachedCloud;
  const rng = makeRng(30_2022);
  const pos: number[] = [];
  const rnd: number[] = [];
  const reg: number[] = [];

  const push = (p: Vec3, region: number) => {
    pos.push(p[0], p[1], p[2]);
    rnd.push(rng());
    reg.push(region);
  };

  // --- Cortex: rejection-sample onto gyral crests so folds read as luminous ridges
  const CORTEX_TARGET = 7600;
  let cortex = 0;
  let guard = 0;
  while (cortex < CORTEX_TARGET && guard < 900_000) {
    guard++;
    const side = rng() < 0.5 ? 1 : -1;
    const d = randomUnit(rng);
    const s = hemisphereSurface(d, side);
    const ridge = ridged(s[0] * 6.2 + side * 11, s[1] * 6.2, s[2] * 6.2);

    // Sylvian (lateral) fissure: deep groove rising posteriorly on the lateral face
    const lateral = d[0] * side;
    const sylvianY = -0.06 + 0.22 * -s[2];
    const inSylvian = lateral > 0.35 && s[2] > -0.35 && s[2] < 0.5 && Math.abs(s[1] - sylvianY) < 0.028;
    // Central sulcus: a gentle groove running over the vertex
    const centralZ = -0.05 + 0.15 * s[1];
    const inCentral = s[1] > 0.1 && Math.abs(s[2] - centralZ) < 0.018;
    if ((inSylvian || inCentral) && rng() < 0.85) continue;

    // Thin out the flat medial wall so front views don't show two bulbous outlines
    if (lateral < -0.25 && rng() < 0.72) continue;
    const accept = Math.pow(ridge, 6);
    if (rng() > accept) continue;

    // Gyri stand proud, sulci sink inward
    const k = 1 + 0.05 * (ridge - 0.6);
    push([s[0] * k, (s[1] - 0.04) * k + 0.04, s[2] * k], 0);
    cortex++;
  }

  // --- Cerebellum: tucked under the occipital lobes, horizontal folia striations
  for (let i = 0, made = 0; made < 950 && i < 30_000; i++) {
    const d = randomUnit(rng);
    const x = d[0] * 0.44;
    const y = -0.36 + d[1] * (d[1] > 0 ? 0.16 : 0.2);
    const z = -0.5 + d[2] * 0.26;
    const fol = 0.5 + 0.5 * Math.sin(y * 115 + Math.abs(x) * 6);
    if (rng() > 0.15 + 0.85 * Math.pow(fol, 3)) continue;
    // Vermis notch at the midline
    if (Math.abs(x) < 0.03 && d[2] < 0 && rng() < 0.6) continue;
    push([x, y, z], 1);
    made++;
  }

  // --- Brainstem: pons bulge tapering into the medulla
  for (let i = 0; i < 520; i++) {
    const t = rng();
    const ang = rng() * Math.PI * 2;
    const yy = -0.22 - t * 0.78;
    const pons = Math.exp(-Math.pow((t - 0.28) / 0.16, 2));
    const r = (0.115 - t * 0.04) * (1 + 0.35 * pons);
    push([Math.cos(ang) * r, yy, -0.2 - t * 0.12 + Math.sin(ang) * r * 0.85], 2);
  }

  // --- Inner volumetric haze (makes the shell read as translucent crystal, not a hollow shell)
  for (let i = 0; i < 520; i++) {
    const side = rng() < 0.5 ? 1 : -1;
    const s = hemisphereSurface(randomUnit(rng), side);
    const f = 0.25 + 0.65 * Math.cbrt(rng());
    push([s[0] * f + side * 0.08 * (1 - f), s[1] * f, s[2] * f], 3);
  }

  cachedCloud = {
    positions: new Float32Array(pos),
    rand: new Float32Array(rnd),
    region: new Float32Array(reg),
    count: pos.length / 3,
  };
  return cachedCloud;
}

// ---------------------------------------------------------------------------
// Neural network graph (for synapse filaments)
// ---------------------------------------------------------------------------
export interface NeuralGraph {
  nodes: Float32Array;
  nodeRand: Float32Array;
  nodeCount: number;
  /** LineSegments buffer: 2 vertices per edge */
  edgePositions: Float32Array;
  /** 0 at edge start, 1 at edge end (for travelling spark pulses) */
  edgeT: Float32Array;
  edgeSeed: Float32Array;
  edgeCount: number;
}

let cachedGraph: NeuralGraph | null = null;

export function getNeuralGraph(): NeuralGraph {
  if (cachedGraph) return cachedGraph;
  const rng = makeRng(2023_0430);
  const nodes: Vec3[] = [];
  // Nodes fill the cerebral volume, denser near the cortex like a real white-matter web
  while (nodes.length < 680) {
    const side = rng() < 0.5 ? 1 : -1;
    const s = hemisphereSurface(randomUnit(rng), side);
    const f = 0.18 + 0.8 * Math.pow(rng(), 0.45);
    nodes.push([s[0] * f + side * 0.05 * (1 - f), s[1] * f, s[2] * f]);
  }
  const ePos: number[] = [];
  const eT: number[] = [];
  const eSeed: number[] = [];
  const seen = new Set<string>();
  const K = 3;
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    const dists: { j: number; d: number }[] = [];
    for (let j = 0; j < nodes.length; j++) {
      if (j === i) continue;
      const b = nodes[j];
      const d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
      dists.push({ j, d });
    }
    dists.sort((p, q) => p.d - q.d);
    for (let k = 0; k < K; k++) {
      const j = dists[k].j;
      const key = i < j ? `${i}-${j}` : `${j}-${i}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const b = nodes[j];
      // Gentle curvature: split each filament into 4 sub-segments bowed by noise
      const mid: Vec3 = [
        (a[0] + b[0]) / 2 + (fbm3(i * 0.37, j * 0.11, 1.3) - 0.5) * 0.06,
        (a[1] + b[1]) / 2 + (fbm3(i * 0.21, j * 0.53, 4.1) - 0.5) * 0.06,
        (a[2] + b[2]) / 2 + (fbm3(i * 0.17, j * 0.29, 7.7) - 0.5) * 0.06,
      ];
      const seed = rng();
      const SEG = 4;
      const pt = (t: number): Vec3 => {
        const u = 1 - t;
        return [
          u * u * a[0] + 2 * u * t * mid[0] + t * t * b[0],
          u * u * a[1] + 2 * u * t * mid[1] + t * t * b[1],
          u * u * a[2] + 2 * u * t * mid[2] + t * t * b[2],
        ];
      };
      for (let s = 0; s < SEG; s++) {
        const t0 = s / SEG;
        const t1 = (s + 1) / SEG;
        const p0 = pt(t0);
        const p1 = pt(t1);
        ePos.push(...p0, ...p1);
        eT.push(t0, t1);
        eSeed.push(seed, seed);
      }
    }
  }
  const flat = new Float32Array(nodes.length * 3);
  const nr = new Float32Array(nodes.length);
  nodes.forEach((n, i) => {
    flat[i * 3] = n[0];
    flat[i * 3 + 1] = n[1];
    flat[i * 3 + 2] = n[2];
    nr[i] = rng();
  });
  cachedGraph = {
    nodes: flat,
    nodeRand: nr,
    nodeCount: nodes.length,
    edgePositions: new Float32Array(ePos),
    edgeT: new Float32Array(eT),
    edgeSeed: new Float32Array(eSeed),
    edgeCount: ePos.length / 6,
  };
  return cachedGraph;
}

// ---------------------------------------------------------------------------
// Star field & bokeh dust
// ---------------------------------------------------------------------------
export interface SimpleCloud {
  positions: Float32Array;
  rand: Float32Array;
  count: number;
}

const starCache = new Map<string, SimpleCloud>();

export function getStarField(count: number, rMin: number, rMax: number, seed: number): SimpleCloud {
  const key = `${count}-${rMin}-${rMax}-${seed}`;
  const hit = starCache.get(key);
  if (hit) return hit;
  const rng = makeRng(seed);
  const pos = new Float32Array(count * 3);
  const rnd = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const d = randomUnit(rng);
    const r = rMin + (rMax - rMin) * Math.pow(rng(), 0.6);
    pos[i * 3] = d[0] * r;
    pos[i * 3 + 1] = d[1] * r;
    pos[i * 3 + 2] = d[2] * r;
    rnd[i] = rng();
  }
  const out = { positions: pos, rand: rnd, count };
  starCache.set(key, out);
  return out;
}

/** Anatomical anchors (approximate, in brain-space units) */
export const ANCHORS = {
  hippocampusL: [0.27, -0.2, 0.02] as Vec3,
  hippocampusR: [-0.27, -0.2, 0.02] as Vec3,
  thalamus: [0, -0.02, -0.05] as Vec3,
};

/** Classic PQRST-ish ECG trace, phase in beats (fractional part = position inside a beat) */
export function ecgShape(phase: number): number {
  const p = phase - Math.floor(phase);
  const g = (c: number, w: number, a: number) => a * Math.exp(-Math.pow((p - c) / w, 2));
  return (
    g(0.18, 0.035, 0.12) + // P
    g(0.285, 0.012, -0.14) + // Q
    g(0.31, 0.014, 1.0) + // R
    g(0.335, 0.014, -0.3) + // S
    g(0.56, 0.06, 0.22) // T
  );
}
