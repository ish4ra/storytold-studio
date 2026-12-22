import * as THREE from 'three';

/** Seeded, tileable procedural PBR textures (no image files, no Math.random). */

const SIZE = 512;

function hash(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Tileable value noise with integer lattice period `p` over u,v in 0..1 */
function noise(u: number, v: number, p: number, q: number, seed: number): number {
  const x = u * p;
  const y = v * q;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % p) + p) % p;
  const y0 = ((yi % q) + q) % q;
  const x1 = (x0 + 1) % p;
  const y1 = (y0 + 1) % q;
  const a = hash(x0, y0, seed);
  const b = hash(x1, y0, seed);
  const c = hash(x0, y1, seed);
  const d = hash(x1, y1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(u: number, v: number, p: number, q: number, seed: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise(u, v, p << i, q << i, seed + i * 17);
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

/** Distance to the nearest jittered cell point + that cell's random id (tileable) */
function cells(u: number, v: number, p: number, seed: number): [number, number] {
  const x = u * p;
  const y = v * p;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let best = 9;
  let id = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = (((xi + i) % p) + p) % p;
      const cy = (((yi + j) % p) + p) % p;
      const px = xi + i + 0.2 + 0.6 * hash(cx, cy, seed);
      const py = yi + j + 0.2 + 0.6 * hash(cx, cy, seed + 5);
      const d = Math.hypot(x - px, (y - py) * 1.35);
      if (d < best) {
        best = d;
        id = hash(cx, cy, seed + 9);
      }
    }
  }
  return [best, id];
}

type Texel = [r: number, g: number, b: number, height: number];
export interface PbrMaps {
  map: THREE.DataTexture;
  bumpMap: THREE.DataTexture;
}

function bake(fn: (u: number, v: number) => Texel): PbrMaps {
  const color = new Uint8Array(SIZE * SIZE * 4);
  const bump = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const [r, g, b, h] = fn(x / SIZE, y / SIZE);
      const i = (y * SIZE + x) * 4;
      color[i] = Math.max(0, Math.min(255, r));
      color[i + 1] = Math.max(0, Math.min(255, g));
      color[i + 2] = Math.max(0, Math.min(255, b));
      color[i + 3] = 255;
      const k = Math.max(0, Math.min(255, h * 255));
      bump[i] = bump[i + 1] = bump[i + 2] = k;
      bump[i + 3] = 255;
    }
  }
  const make = (data: Uint8Array<ArrayBuffer>, srgb: boolean) => {
    const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { map: make(color, true), bumpMap: make(bump, false) };
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Muddy riverbed silt: damp brown clay with embedded pebbles and faint sediment layering */
function bakeSilt(): PbrMaps {
  return bake((u, v) => {
    const n = fbm(u, v, 5, 5, 11, 5);
    const layer = 0.5 + 0.5 * Math.sin((v * 9 + (fbm(u, v, 3, 3, 23, 3) - 0.5) * 1.6) * Math.PI * 2);
    const [d, id] = cells(u, v, 16, 31);
    const r0 = 0.13 + 0.2 * id;
    const peb = id > 0.52 ? 1 - smooth(r0 * 0.72, r0, d) : 0;
    const shade = 0.62 + 0.55 * n + 0.1 * layer;
    const pebTone = 0.75 + 0.5 * hash(Math.floor(id * 999), 3, 7);
    return [
      mix(98 * shade, 138 * pebTone, peb),
      mix(76 * shade, 126 * pebTone, peb),
      mix(56 * shade, 110 * pebTone, peb),
      0.3 + 0.36 * n + peb * 0.34 * (1 - (d / r0) * (d / r0)),
    ];
  });
}

/** Solid grey bedrock: warped strata, fractures and mineral flecks */
function bakeRock(): PbrMaps {
  return bake((u, v) => {
    const warp = fbm(u, v, 3, 3, 71, 4) - 0.5;
    const strata = fbm(0.3, v + warp * 0.09, 2, 14, 53, 3);
    const n = fbm(u, v, 8, 8, 61, 5);
    const crackField = Math.abs(fbm(u + warp * 0.1, v, 4, 4, 83, 4) - 0.5);
    const crack = (1 - smooth(0.0, 0.007, crackField)) * smooth(0.42, 0.62, fbm(u, v, 3, 3, 88, 3));
    const seam = 1 - smooth(0, 0.05, Math.abs(strata - 0.5));
    const tone = 0.46 + 0.5 * strata + 0.5 * (n - 0.5) - 0.24 * crack - 0.1 * seam;
    return [150 * tone, 160 * tone, 172 * tone, 0.55 + 0.4 * (n - 0.5) + 0.3 * (strata - 0.5) - 0.42 * crack];
  });
}

/** Board-marked architectural concrete with fine pores */
function bakeConcrete(): PbrMaps {
  return bake((u, v) => {
    const n = fbm(u, v, 6, 6, 91, 5);
    const cloud = fbm(u, v, 2, 2, 97, 3);
    const board = (v * 8) % 1;
    const line = 1 - smooth(0, 0.035, Math.min(board, 1 - board));
    const [d, id] = cells(u, v, 40, 101);
    const pore = id > 0.8 ? 1 - smooth(0.06, 0.14, d) : 0;
    const tone = 0.86 + 0.16 * (n - 0.5) + 0.16 * (cloud - 0.5) - 0.12 * line - 0.26 * pore;
    return [206 * tone, 208 * tone, 208 * tone, 0.6 + 0.16 * (n - 0.5) - 0.2 * line - 0.4 * pore];
  });
}

/** Brushed mill steel: long vertical grain with soft weathering blooms */
function bakeSteel(): PbrMaps {
  return bake((u, v) => {
    const brush = fbm(u, v, 64, 2, 111, 3);
    const bloom = smooth(0.56, 0.74, fbm(u, v, 4, 3, 131, 5));
    const tone = 0.8 + 0.34 * (brush - 0.5);
    return [
      mix(214 * tone, 168 * tone, bloom * 0.55),
      mix(222 * tone, 146 * tone, bloom * 0.55),
      mix(232 * tone, 128 * tone, bloom * 0.55),
      0.5 + 0.22 * (brush - 0.5) + 0.06 * bloom,
    ];
  });
}

export interface CofferdamTextures {
  silt: PbrMaps;
  rock: PbrMaps;
  concrete: PbrMaps;
  steel: PbrMaps;
}

let cache: CofferdamTextures | null = null;
export function getCofferdamTextures(): CofferdamTextures {
  if (!cache) {
    cache = { silt: bakeSilt(), rock: bakeRock(), concrete: bakeConcrete(), steel: bakeSteel() };
  }
  return cache;
}
