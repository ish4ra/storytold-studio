import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { OVERLAY, useStage } from './NyosStage';
import { CHAMBER, DOT_FRAG, DOT_VERT, FISSURES, fissureX, POOL_FRAG, POOL_VERT, PUFF_FRAG, PUFF_VERT } from './shaders';
import { BED_Y, clamp01, houses, mix, once, rnd, smooth, treadAt, WATER_Y } from './terrain';

type RGB = [number, number, number];
const WHITE: RGB = [1.0, 0.985, 0.96];
const BLOOD: RGB = [0.62, 0.035, 0.03];
const tint = (t: number): RGB => [mix(BLOOD[0], WHITE[0], t), mix(BLOOD[1], WHITE[1], t), mix(BLOOD[2], WHITE[2], t)];

const QUAD = () => new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]);
const premultiplied = {
  transparent: true, depthTest: false, depthWrite: false,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
} as const;

/** Instanced quads whose attributes are rewritten every frame */
function useSprites(cap: number, attrs: Record<string, number>, make: () => THREE.ShaderMaterial, order: number): THREE.Mesh {
  const mesh = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(QUAD(), 3));
    for (const [k, n] of Object.entries(attrs)) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k, a);
    }
    const m = new THREE.Mesh(g, make());
    m.frustumCulled = false;
    m.layers.set(OVERLAY);
    m.renderOrder = order;
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    },
    [mesh]
  );
  return mesh;
}
const buf = (m: THREE.Mesh, k: string): Float32Array => {
  const a = m.geometry.getAttribute(k) as THREE.InstancedBufferAttribute;
  a.needsUpdate = true;
  return a.array as Float32Array;
};

// ---------------------------------------------------------------- billows
/** 4 x 4 tiles of eroded billows: rg = normal, b = body shade, a = density */
const atlas = (): THREE.DataTexture =>
  once('atlas', () => {
    const T = 128, S = T * 4;
    const px = new Uint8Array(S * S * 4);
    const noise = (x: number, y: number, s: number) => {
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
      const h = (a: number, b: number) => rnd((ix + a) * 157 + (iy + b) * 7933, s);
      return mix(mix(h(0, 0), h(1, 0), u), mix(h(0, 1), h(1, 1), u), v);
    };
    // Cauliflower: folded noise leaves round lobes with sharp creases
    const lobes = (x: number, y: number, s: number) => {
      let a = 0.55, o = 0, f = 2.6;
      for (let i = 0; i < 4; i++) {
        // Each octave turned, so the noise lattice never shows as a weave
        const c = Math.cos(1 + i * 1.3), n = Math.sin(1 + i * 1.3);
        o += a * (1 - Math.abs(2 * noise((x * c - y * n) * f + 40 + 11 * i, (x * n + y * c) * f + 40 + 5 * i, s + i) - 1));
        a *= 0.52;
        f *= 2.05;
      }
      return o;
    };
    for (let k = 0; k < 16; k++) {
      const h = new Float32Array(T * T), den = new Float32Array(T * T);
      for (let j = 0; j < T; j++)
        for (let i = 0; i < T; i++) {
          const x = (i / (T - 1)) * 2 - 1, y = (j / (T - 1)) * 2 - 1, r = Math.hypot(x, y);
          const l = lobes(x + 3, y + 3, 40 + k * 9);
          const body = Math.max(0, 1 - r * r * 1.18);
          h[j * T + i] = Math.sqrt(body) * 0.85 + l * 0.42;
          den[j * T + i] = smooth(0.10, 0.85, body * (0.35 + 0.95 * l)) * smooth(1, 0.70, r);
        }
      for (let j = 0; j < T; j++)
        for (let i = 0; i < T; i++) {
          const at = (a: number, b: number) => h[Math.min(T - 1, Math.max(0, b)) * T + Math.min(T - 1, Math.max(0, a))];
          const nx = (at(i - 1, j) - at(i + 1, j)) * T * 0.075, ny = (at(i, j - 1) - at(i, j + 1)) * T * 0.075, l = Math.hypot(nx, ny, 1);
          const o = (((Math.floor(k / 4) * T + j) * S) + (k % 4) * T + i) * 4;
          px[o] = (nx / l) * 127 + 128;
          px[o + 1] = (ny / l) * 127 + 128;
          px[o + 2] = clamp01(h[j * T + i] * 0.8) * 255;
          px[o + 3] = den[j * T + i] * 255;
        }
    }
    const t = new THREE.DataTexture(px, S, S, THREE.RGBAFormat);
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  });

export interface Puff {
  p: [number, number, number];
  size: number;
  rot: number;
  tile: number;
  a: number;
  c: RGB;
  /** Outward normal of the whole cloud here (length = weight), and its own shade */
  body?: [number, number, number, number];
}
export const Puffs: React.FC<{ puffs: Puff[]; cap?: number; order?: number }> = ({ puffs, cap = 1200, order = 20 }) => {
  const { world, camera } = useStage();
  const mesh = useSprites(
    cap, { aPos: 4, aLook: 4, aTint: 3, aBody: 4 },
    () => new THREE.ShaderMaterial({ vertexShader: PUFF_VERT, fragmentShader: PUFF_FRAG, uniforms: { ...world, tAtlas: { value: atlas() } }, ...premultiplied }),
    order
  );
  const e = camera.position, d = [camera.target[0] - e[0], camera.target[1] - e[1], camera.target[2] - e[2]];
  const depth = (q: Puff) => (q.p[0] - e[0]) * d[0] + (q.p[1] - e[1]) * d[1] + (q.p[2] - e[2]) * d[2];
  const list = puffs.slice(0, cap).map((q) => [depth(q), q] as const).sort((a, b) => b[0] - a[0]);
  const pos = buf(mesh, 'aPos'), look = buf(mesh, 'aLook'), col = buf(mesh, 'aTint'), body = buf(mesh, 'aBody');
  list.forEach(([, q], i) => {
    pos.set([...q.p, q.size], i * 4);
    look.set([q.rot, q.tile, q.a, 0], i * 4);
    col.set(q.c, i * 3);
    body.set(q.body ?? [0, 0, 0, 1], i * 4);
  });
  (mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = list.length;
  mesh.visible = list.length > 0;
  return <primitive object={mesh} />;
};

/**
 * Looping emitter in closed form: particle `i` is always somewhere in its life, so any frame renders on its own.
 * Calls `each(id, u, age)` for particles born between `from` and `until`.
 */
function emit(count: number, life: number, t: number, from: number, until: number, each: (id: number, u: number) => void): void {
  for (let i = 0; i < count; i++) {
    const c = t / life + i / count + rnd(i, 77) / count;
    const u = c - Math.floor(c), born = t - u * life;
    if (born < from || born > until) continue;
    each(i + 4096 * Math.floor(c), u);
  }
}

export interface PlumeState {
  /** Seconds since the breach; negative = nothing yet */
  t: number;
  height: number;
  base?: [number, number, number];
  width?: number;
  count?: number;
  life?: number;
  /** 0 = mostly crimson foam, 1 = mostly white gas */
  white?: number;
}
/** The limnic column: crimson foam at the throat, white CO2 above, curling over and falling back as heavy gas */
export function plume({ t, height, base = [0, WATER_Y, -0.35], width = 1, count = 620, life = 2.6, white = 0.5 }: PlumeState): Puff[] {
  const out: Puff[] = [];
  if (t <= 0 || height <= 0.05) return out;
  emit(count, life, t, 0, 1e9, (id, u) => {
    const a = rnd(id, 1) * Math.PI * 2, k = Math.sqrt(rnd(id, 2));
    const outer = smooth(0.55, 1, k);
    const reach = height * (0.62 + 0.42 * rnd(id, 3)) * (1 - 0.32 * outer);
    const rise = 1 - Math.pow(1 - Math.min(1, u * 1.32), 2.3);
    const over = Math.max(0, u - 0.52) / 0.48;
    const y = reach * rise - outer * over * over * height * 0.42;
    const rad = width * (0.30 + 0.55 * k * (0.5 + rise) + over * over * (0.6 + 1.3 * k) * (0.38 + 0.055 * height));
    const sway = 0.05 * y * Math.sin(t * 0.7 + y * 0.35);
    // Crimson foam climbs in ribbons that wind around the white core
    const ribbon = 0.5 + 0.5 * Math.sin(a * 2 + y * 0.85 - t * 1.4);
    const hot = clamp01(rise * 1.05 + (rnd(id, 4) - 0.5) * 0.25 + (white - 0.5) * 1.5 - 1.15 * Math.pow(ribbon, 4) * smooth(0.35, 0.8, k) * (1 - over) + 0.12);
    out.push({
      p: [base[0] + Math.cos(a) * rad * k + sway, base[1] + y, base[2] + Math.sin(a) * rad * k * 0.8],
      size: width * mix(0.40, 1.15 + 0.045 * height, Math.pow(u, 0.75)) * (0.75 + 0.5 * rnd(id, 5)),
      rot: rnd(id, 6) * 6.28 + (rnd(id, 7) - 0.5) * u * 2.4,
      tile: Math.floor(rnd(id, 8) * 16),
      a: smooth(0, 0.05, u) * (1 - smooth(0.60, 1, u)) * 0.72,
      body: [Math.cos(a) * k, 0.15 + 0.5 * over, Math.sin(a) * k, 0.72 + 0.42 * k],
      c: tint(smooth(0.12, 0.72, hot)),
    });
  });
  return out;
}
/** Heavy gas rolling outward from the foot of the column over the water and rim */
export function surge(t: number, amount: number, count = 200): Puff[] {
  const out: Puff[] = [];
  if (t <= 0 || amount <= 0) return out;
  emit(count, 4.2, t, 0, 1e9, (id, u) => {
    const a = rnd(id, 1) * Math.PI * 2;
    const r = 1.2 + 7.2 * Math.pow(u, 0.8) * (0.7 + 0.5 * rnd(id, 2)) * amount;
    const x = Math.cos(a) * r, z = Math.sin(a) * r * 0.9 - 0.3;
    if (z > 0.1) return;
    const ground = Math.max(WATER_Y, treadAt(x, z));
    out.push({
      p: [x, ground + 0.35 + 0.35 * rnd(id, 3), z], size: mix(0.6, 1.9, u) * (0.7 + 0.5 * rnd(id, 5)), rot: rnd(id, 6) * 6.28 + u, tile: Math.floor(rnd(id, 8) * 16),
      body: [Math.cos(a) * 0.4, 0.7, Math.sin(a) * 0.4, 1], a: smooth(0, 0.12, u) * (1 - smooth(0.45, 1, u)) * 0.42 * amount, c: tint(0.86 + 0.14 * rnd(id, 9)),
    });
  });
  return out;
}

// ---------------------------------------------------------------- droplets, bubbles, lamps
export interface Dot {
  p: [number, number, number];
  r: number;
  /** World-space streak */
  v?: [number, number, number];
  c: RGB;
  a: number;
  bubble?: boolean;
}
export const Dots: React.FC<{ dots: Dot[]; cap?: number; add?: number; minPx?: number; order?: number }> = ({ dots, cap = 8000, add = 0, minPx = 0.9, order = 30 }) => {
  const { world } = useStage();
  const mesh = useSprites(
    cap, { aPos: 4, aVel: 4, aTint: 4 },
    () => new THREE.ShaderMaterial({ vertexShader: DOT_VERT, fragmentShader: DOT_FRAG, uniforms: { ...world, uAdd: { value: 0 }, uMinPx: { value: 1 } }, ...premultiplied }),
    order
  );
  const u = (mesh.material as THREE.ShaderMaterial).uniforms;
  u.uAdd.value = add;
  u.uMinPx.value = minPx;
  const n = Math.min(cap, dots.length);
  const pos = buf(mesh, 'aPos'), vel = buf(mesh, 'aVel'), col = buf(mesh, 'aTint');
  for (let i = 0; i < n; i++) {
    const d = dots[i], o = i * 4;
    pos[o] = d.p[0]; pos[o + 1] = d.p[1]; pos[o + 2] = d.p[2]; pos[o + 3] = d.r;
    vel[o] = d.v?.[0] ?? 0; vel[o + 1] = d.v?.[1] ?? 0; vel[o + 2] = d.v?.[2] ?? 0; vel[o + 3] = d.bubble ? 1 : 0;
    col[o] = d.c[0]; col[o + 1] = d.c[1]; col[o + 2] = d.c[2]; col[o + 3] = d.a;
  }
  (mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = n;
  mesh.visible = n > 0;
  return <primitive object={mesh} />;
};

/** Water and foam thrown out of the column */
export function spray(t: number, height: number, count = 1500): Dot[] {
  const out: Dot[] = [];
  if (t <= 0) return out;
  emit(count, 2.1, t, 0, 1e9, (id, u) => {
    const a = rnd(id, 1) * Math.PI * 2, k = 0.25 + rnd(id, 2);
    const h = height * (0.35 + 0.72 * rnd(id, 3));
    const w = 0.35 + k * u * (0.6 + 0.16 * height);
    const y = h * 4 * u * (1 - u) + 0.1;
    const x = Math.cos(a) * w, z = Math.sin(a) * w - 0.35;
    const vy = (h * 4 * (1 - 2 * u)) / 2.1;
    out.push({ p: [x, WATER_Y + y, z], r: 0.011 + 0.020 * Math.pow(rnd(id, 5), 2), v: [Math.cos(a) * 0.02 * height, vy * 0.030, 0], c: tint(rnd(id, 6) > 0.35 ? 1 : 0.0), a: 0.9 * smooth(0, 0.04, u) * (1 - smooth(0.85, 1, u)) });
  });
  return out;
}

/** One siphon fountain: a tight silver jet that opens into a falling veil */
export function fountain(x: number, z: number, t: number, height: number, seed: number, count = 2200): Dot[] {
  const out: Dot[] = [];
  if (t <= 0 || height < 0.05) return out;
  const life = 1.9;
  emit(count, life, t, 0, 1e9, (id0, u) => {
    const id = id0 + seed * 977;
    const core = rnd(id, 2) < 0.42;
    const a = rnd(id, 1) * Math.PI * 2, k = core ? 0.25 * rnd(id, 4) : 0.4 + 0.8 * rnd(id, 4);
    const h = height * (core ? 0.86 + 0.16 * rnd(id, 3) : 0.55 + 0.42 * rnd(id, 3));
    // Fast up, hanging at the top, drifting down
    const y = u < 0.36 ? h * (1 - Math.pow(1 - u / 0.36, 1.9)) : h * (1 - Math.pow((u - 0.36) / 0.64, 1.75));
    const w = 0.03 + k * height * (0.012 + 0.17 * Math.pow(Math.max(0, u - 0.18), 1.25));
    const wind = 0.10 * height * Math.pow(Math.max(0, u - 0.3), 1.6);
    const vy = u < 0.36 ? (1 - u / 0.36) * 0.34 * h * 0.35 : -0.10 * h * (u - 0.36);
    out.push({
      p: [x + Math.cos(a) * w + wind, WATER_Y + y, z + Math.sin(a) * w], r: core ? 0.024 + 0.016 * rnd(id, 5) : 0.011 + 0.017 * rnd(id, 5), v: [0, vy * 1.5, 0],
      c: [1.25, 1.27, 1.3], a: (core ? 0.9 : 0.62) * (1 - smooth(0.86, 1, u)),
    });
  });
  return out;
}
export function fountainMist(x: number, z: number, t: number, height: number, seed: number, count = 46): Puff[] {
  const out: Puff[] = [];
  if (t <= 0 || height < 0.3) return out;
  emit(count, 2.8, t, 0, 1e9, (id0, u) => {
    const id = id0 + seed * 977;
    const top = height * (0.45 + 0.52 * rnd(id, 3));
    const y = u < 0.3 ? top * smooth(0, 0.3, u) : top * (1 - 0.72 * Math.pow((u - 0.3) / 0.7, 1.4));
    out.push({
      p: [x + (rnd(id, 1) - 0.5) * 0.10 * height * u + 0.13 * height * u * u, WATER_Y + y, z + (rnd(id, 2) - 0.5) * 0.3 * u], size: height * mix(0.04, 0.20, u),
      rot: rnd(id, 6) * 6.28 + u, tile: Math.floor(rnd(id, 8) * 16), a: 0.17 * smooth(0, 0.25, u) * (1 - smooth(0.5, 1, u)), c: [0.96, 0.97, 0.98],
    });
  });
  return out;
}

/** CO2 leaking up the fissures and joining the layer on the lake bed. `gain` 0..1, `layerTop` = where bubbles dissolve */
export function leak(t: number, from: number, gain: number, layerTop: number, count = 620): Dot[] {
  const out: Dot[] = [];
  if (gain <= 0) return out;
  emit(count, 6.0, t + 20, from + 20, 1e9, (id, u) => {
    if (rnd(id, 9) > gain) return;
    const i = Math.floor(rnd(id, 1) * FISSURES.length);
    const y0 = CHAMBER.y + CHAMBER.ry * 0.8, y1 = Math.max(layerTop, BED_Y + 0.4) - 0.1;
    const y = mix(y0, y1, u);
    const inRock = y < BED_Y;
    const spread = inRock ? 0 : (y - BED_Y) * 0.75;
    const w = FISSURES[i].w * mix(1.6, 0.5, clamp01((y + 14.2) / 8.8));
    const x = fissureX(i, Math.min(y, BED_Y)) + (rnd(id, 2) - 0.5) * 1.5 * w + (rnd(id, 3) - 0.5) * 2 * spread + 0.03 * Math.sin(t * 5 + id);
    out.push({ p: [x, y, 0.06 + 0.1 * rnd(id, 4)], r: (0.028 + 0.055 * Math.pow(rnd(id, 5), 2)) * (0.8 + 0.6 * u), c: [1.0, 0.98, 0.95], a: 0.95 * smooth(0, 0.06, u) * (1 - smooth(0.9, 1, u)), bubble: true });
  });
  return out;
}

export interface Lamp {
  p: [number, number, number];
  /** Radius of the light on the ground */
  pool: number;
  size: number;
  power: number;
  c?: RGB;
}
/** Single lamps with a pool of light under them */
export const Lamps: React.FC<{ lamps: Lamp[]; cap?: number }> = ({ lamps, cap = 24 }) => {
  const { world } = useStage();
  const pool = useSprites(
    cap, { aPos: 4, aPow: 1 },
    () => new THREE.ShaderMaterial({ vertexShader: POOL_VERT, fragmentShader: POOL_FRAG, uniforms: { ...world }, ...premultiplied }),
    5
  );
  const pos = buf(pool, 'aPos'), pow = buf(pool, 'aPow');
  const dots: Dot[] = [];
  lamps.forEach((l, i) => {
    pos.set([l.p[0], l.p[1] + 0.012, l.p[2], Math.max(0.001, l.pool)], i * 4);
    pow[i] = l.pool > 0 ? l.power : 0;
    const [r, g, b] = l.c ?? [6.5, 3.1, 0.85], y = l.p[1] + l.size * 1.4;
    if (l.power > 0.003 && l.size > 0) dots.push({ p: [l.p[0], y, l.p[2]], r: l.size, c: [r, g, b], a: l.power }, { p: [l.p[0], y, l.p[2]], r: l.size * 5, c: [r * 0.11, g * 0.085, b * 0.06], a: l.power * 0.55 });
  });
  (pool.geometry as THREE.InstancedBufferGeometry).instanceCount = lamps.length;
  pool.visible = lamps.length > 0;
  return (
    <>
      <primitive object={pool} />
      <Dots dots={dots} cap={cap * 2} add={1} minPx={1.5} order={12} />
    </>
  );
};

/** Warm lantern beside every house. `lit(house, index)` returns 0..1 */
export const Lanterns: React.FC<{ lit: (s: number, i: number, village: number) => number; gain?: number }> = ({ lit, gain = 1 }) => {
  const { world, time } = useStage();
  const list = houses();
  const pool = useSprites(
    list.length, { aPos: 4, aPow: 1 },
    () => new THREE.ShaderMaterial({ vertexShader: POOL_VERT, fragmentShader: POOL_FRAG, uniforms: { ...world }, ...premultiplied }),
    5
  );
  const pos = buf(pool, 'aPos'), pow = buf(pool, 'aPow');
  const dots: Dot[] = [];
  list.forEach((h, i) => {
    const l = clamp01(lit(h.s, i, h.village));
    const flick = 0.86 + 0.14 * Math.sin(time * (5 + 4 * rnd(i, 21)) + i) * (0.5 + 0.5 * Math.sin(time * 1.7 + i * 2.3));
    const x = h.x + Math.sin(h.turn) * h.size * 1.9, z = h.z - Math.cos(h.turn) * h.size * 1.9;
    pos.set([x, h.y + 0.012, z, 0.95], i * 4);
    pow[i] = 1.1 * l * flick * gain;
    if (l > 0.003) {
      dots.push({ p: [x, h.y + 0.16, z], r: 0.075, c: [6.5, 3.1, 0.85], a: l * flick * gain }, { p: [x, h.y + 0.17, z], r: 0.34, c: [0.75, 0.27, 0.05], a: l * flick * 0.55 * gain });
    }
  });
  return (
    <>
      <primitive object={pool} />
      <Dots dots={dots} cap={list.length * 2} add={1} minPx={2.4} order={12} />
    </>
  );
};
