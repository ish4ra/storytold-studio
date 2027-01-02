import * as THREE from 'three';

/**
 * Seeded procedural textures for the 1919 North End diorama (no image files, no Math.random).
 * Everything is baked once per tab and cached, so every frame samples identical pixels.
 */

export function hash(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Tileable value noise with integer lattice period p */
function noise(u: number, v: number, p: number, seed: number): number {
  const x = u * p;
  const y = v * p;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % p) + p) % p;
  const y0 = ((yi % p) + p) % p;
  const x1 = (x0 + 1) % p;
  const y1 = (y0 + 1) % p;
  const a = hash(x0, y0, seed);
  const b = hash(x1, y0, seed);
  const c = hash(x0, y1, seed);
  const d = hash(x1, y1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

export function fbm(u: number, v: number, p: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise(u, v, p << i, seed + i * 31);
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

type RGB = [number, number, number];
const hex = (h: string): RGB => {
  const c = new THREE.Color(h);
  return [c.r, c.g, c.b];
};
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export interface BakedMaps {
  map: THREE.DataTexture;
  bumpMap: THREE.DataTexture;
}

function bake(size: number, fn: (u: number, v: number) => [RGB, number], repeat: [number, number] = [1, 1]): BakedMaps {
  const color = new Uint8Array(size * size * 4);
  const bump = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [rgb, h] = fn((x + 0.5) / size, (y + 0.5) / size);
      const i = (y * size + x) * 4;
      // Linear -> sRGB bytes so the texture can be tagged SRGBColorSpace
      const c = new THREE.Color(rgb[0], rgb[1], rgb[2]).convertLinearToSRGB();
      color[i] = Math.round(THREE.MathUtils.clamp(c.r, 0, 1) * 255);
      color[i + 1] = Math.round(THREE.MathUtils.clamp(c.g, 0, 1) * 255);
      color[i + 2] = Math.round(THREE.MathUtils.clamp(c.b, 0, 1) * 255);
      color[i + 3] = 255;
      const b = Math.round(THREE.MathUtils.clamp(h, 0, 1) * 255);
      bump[i] = b;
      bump[i + 1] = b;
      bump[i + 2] = b;
      bump[i + 3] = 255;
    }
  }
  const mk = (data: Uint8Array<ArrayBuffer>, srgb: boolean) => {
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 8;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };
  return { map: mk(color, true), bumpMap: mk(bump, false) };
}

const cache = new Map<string, BakedMaps>();
function cached(key: string, make: () => BakedMaps): BakedMaps {
  let v = cache.get(key);
  if (!v) {
    v = make();
    cache.set(key, v);
  }
  return v;
}

/** Granite street setts laid in running courses (one tile = 8 x 8 setts) */
export const settsTexture = (tone: 'street' | 'yard') =>
  cached(`setts-${tone}`, () => {
    const base = tone === 'street' ? hex('#4a4540') : hex('#6b625a');
    const joint = tone === 'street' ? hex('#1d1a17') : hex('#2e2925');
    return bake(256, (u, v) => {
      const rows = 8;
      const row = Math.floor(v * rows);
      const cols = 6;
      const shift = row % 2 ? 0.5 / cols : 0;
      const cu = (u + shift) * cols;
      const col = Math.floor(cu);
      const fu = cu - col;
      const fv = v * rows - row;
      const edge = Math.min(fu, 1 - fu, fv * 0.75, (1 - fv) * 0.75);
      const stone = THREE.MathUtils.smoothstep(edge, 0.02, 0.07);
      const id = hash(col % cols, row, tone === 'street' ? 3 : 7);
      const grain = fbm(u, v, 16, 11, 3);
      const c = mix(base, hex('#8a7f73'), id * 0.35 + grain * 0.18);
      return [mix(joint, c, stone), 0.2 + 0.6 * stone * (0.75 + 0.25 * grain)];
    });
  });

/** Red brick facade with a grid of sash windows; u spans 4 bays, v spans 4 storeys */
export const facadeTexture = (seed: number) =>
  cached(`facade-${seed}`, () => {
    const bricks = [hex('#6e2f22'), hex('#7b3a27'), hex('#5c2a20'), hex('#7a4a33')];
    const brick = bricks[seed % bricks.length];
    return bake(256, (u, v) => {
      const bay = (u * 4) % 1;
      const storey = (v * 4) % 1;
      const inWin = bay > 0.3 && bay < 0.7 && storey > 0.28 && storey < 0.78;
      const frame = bay > 0.27 && bay < 0.73 && storey > 0.24 && storey < 0.82;
      const br = Math.floor(v * 96);
      const bx = u * 48 + (br % 2) * 0.5;
      const mortar = Math.min((v * 96) % 1, 1 - ((v * 96) % 1)) < 0.12 || Math.min(bx % 1, 1 - (bx % 1)) < 0.05;
      const tone = hash(Math.floor(bx), br, seed) * 0.22;
      const wall = mortar ? hex('#8d7f70') : mix(brick, hex('#2a140e'), tone);
      if (inWin) {
        const lit = hash(Math.floor(u * 4), Math.floor(v * 4), seed + 40) > 0.7;
        const glass = lit ? hex('#c9933f') : hex('#1a2430');
        const mullion = Math.abs(storey - 0.53) < 0.012 || Math.abs(bay - 0.5) < 0.01;
        return [mullion ? hex('#d8d0c0') : glass, 0.15];
      }
      if (frame) return [hex('#d8d0c0'), 0.55];
      return [wall, mortar ? 0.25 : 0.6 + tone];
    });
  });

/** Painted clapboard siding for the wooden houses beside the tank */
export const clapboardTexture = () =>
  cached('clapboard', () =>
    bake(256, (u, v) => {
      const board = (v * 20) % 1;
      const shadow = THREE.MathUtils.smoothstep(board, 0.0, 0.12);
      const grain = fbm(u, v, 8, 5, 3);
      const c = mix(hex('#8e8a80'), hex('#c8c2b4'), 0.55 + 0.25 * grain);
      return [mix(hex('#4a4740'), c, shadow), board];
    })
  );

/** Layered fill and blue clay for the cut edges of the diorama block */
export const soilTexture = () =>
  cached('soil', () =>
    bake(256, (u, v) => {
      const n = fbm(u, v, 8, 21, 4);
      const band = v + 0.06 * (n - 0.5);
      const layers: RGB[] = [hex('#2a2320'), hex('#3b3028'), hex('#4a3d31'), hex('#33302d')];
      const c = layers[Math.max(0, Math.min(3, Math.floor(band * 4)))];
      return [mix(c, hex('#1a1512'), n * 0.4), n];
    })
  );

/** Vertical molasses drip streaks with alpha (red channel = opacity) */
export const dripTexture = () =>
  cached('drip', () =>
    bake(256, (u, v) => {
      let a = 0;
      for (let i = 0; i < 5; i++) {
        const cx = 0.12 + 0.19 * i + 0.05 * (hash(i, 1, 9) - 0.5);
        const w = 0.02 + 0.035 * hash(i, 2, 9);
        const len = 0.45 + 0.55 * hash(i, 3, 9);
        // v = 0 at the bottom of the plane, 1 at the seam
        const reach = THREE.MathUtils.smoothstep(v, 1 - len, 1 - len + 0.08);
        const wob = 0.01 * Math.sin(v * 40 + i * 2);
        const d = Math.abs(u - cx - wob) / w;
        const bead = 1 - THREE.MathUtils.smoothstep(Math.hypot((u - cx) / (w * 1.6), (v - (1 - len)) / 0.03), 0.6, 1);
        a = Math.max(a, (1 - THREE.MathUtils.smoothstep(d, 0.5, 1)) * reach, bead);
      }
      return [[a, a, a], a];
    })
  );
