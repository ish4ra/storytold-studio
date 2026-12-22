/**
 * StoryTold sleep3d — deterministic procedural geometry for the Sleep Paralysis Short.
 *
 * Shares the brain3d coordinate space (+x = patient's left, +y = up, +z = anterior).
 * The brain point-cloud itself comes from brain3d's getBrainCloud(); this module adds
 * the spinal cord, the REM-atonia "lock" barrier, GABA/glycine cascade particles,
 * REM aurora curtains, shadow-smoke tendrils and the hallucinated silhouette.
 *
 * Spinal cord LOCAL frame: the cord axis runs along local -z (z = 0 at the top of the
 * cord, z = -CORD_LEN at the bottom) so brain3d's GLSL `waveZ` sweeps travel down the
 * cord. Render cord objects with `CORD_ROTATION` + `CORD_POSITION` to place them in
 * world space (local z -> world y, local y -> world -z).
 */
import { makeRng, fbm3 } from '../brain3d/brainData';
import type { Vec3 } from '../brain3d/Brain3DStage';

// ---------------------------------------------------------------------------
// Palette (noir-coldcase × midnight neuroscience thriller)
// ---------------------------------------------------------------------------
export const VOID = '#05050A';
export const ICE = '#60A5FA';
export const ICE_HOT = '#DBEAFE';
export const CRIMSON = '#EF4444';
export const CRIMSON_DEEP = '#B91C1C';
export const AMBER = '#F59E0B';
export const VIOLET = '#A855F7';
export const DREAM_CYAN = '#22D3EE';
/** Stage nebula haze tints ("r,g,b"): ice-blue / crimson / deep indigo */
export const NOIR_HAZE: [string, string, string] = ['96,165,250', '239,68,68', '30,27,75'];

// ---------------------------------------------------------------------------
// Spinal cord centreline
// ---------------------------------------------------------------------------
export const CORD_TOP_Y = -0.95;
export const CORD_TOP_Z = -0.32;
export const CORD_LEN = 1.85;
export const CORD_CURVE_A = 0.07;
export const CORD_CURVE_F = Math.PI * 1.25;
export const CORD_ROTATION: Vec3 = [-Math.PI / 2, 0, 0];
export const CORD_POSITION: Vec3 = [0, CORD_TOP_Y, CORD_TOP_Z];

/** Local-frame offset of the gentle cervical/thoracic S-curve */
export const cordCurve = (s: number) => CORD_CURVE_A * Math.sin(s * CORD_CURVE_F);

/** World-space point on the cord axis, s = 0 (top, brainstem junction) .. 1 (bottom) */
export function cordPoint(s: number, dx = 0, dzLocal = 0): Vec3 {
  return [dx, CORD_TOP_Y - s * CORD_LEN, CORD_TOP_Z - cordCurve(s) - dzLocal];
}

/** Where the brainstem meets the cord: the paralysis "lock" sits here */
export const LOCK_POINT: Vec3 = [0, -0.92, -0.31];
/** Approximate anatomical anchors in brain space */
export const SLEEP_ANCHORS = {
  amygdalaL: [0.23, -0.24, 0.16] as Vec3,
  amygdalaR: [-0.23, -0.24, 0.16] as Vec3,
  pons: [0, -0.44, -0.26] as Vec3,
  medulla: [0, -0.78, -0.3] as Vec3,
  thalamus: [0, -0.02, -0.05] as Vec3,
  motorCortexL: [0.42, 0.55, -0.05] as Vec3,
  motorCortexR: [-0.42, 0.55, -0.05] as Vec3,
};

type Vec3Local = [number, number, number];

export interface CordCloud {
  positions: Float32Array;
  rand: Float32Array;
  /** 0 cord tube, 1 vertebral rings, 2 nerve-root sprays, 3 inner core */
  region: Float32Array;
  count: number;
}

/** Paired motor-root exits along the cord (s values) */
export const ROOT_S: number[] = Array.from({ length: 9 }, (_, i) => 0.1 + i * 0.1);

let cordCache: CordCloud | null = null;

/** ~4,000-point translucent spinal cord in the cord LOCAL frame */
export function getCordCloud(): CordCloud {
  if (cordCache) return cordCache;
  const rng = makeRng(3_0300);
  const pos: number[] = [];
  const rnd: number[] = [];
  const reg: number[] = [];
  const push = (p: Vec3Local, region: number) => {
    pos.push(p[0], p[1], p[2]);
    rnd.push(rng());
    reg.push(region);
  };
  const radiusAt = (s: number) => {
    // Cervical enlargement near the top, gentle taper below
    const cervical = Math.exp(-Math.pow((s - 0.22) / 0.14, 2));
    return 0.07 * (1 + 0.28 * cervical) * (1 - 0.18 * s);
  };

  // Cord tube surface with longitudinal fibre streaks
  for (let i = 0; i < 2300; i++) {
    const s = rng();
    const ang = rng() * Math.PI * 2;
    const streak = 0.5 + 0.5 * Math.sin(ang * 9 + fbm3(s * 6, ang, 2.1) * 4);
    if (rng() > 0.35 + 0.65 * streak) continue;
    const r = radiusAt(s) * (0.94 + 0.08 * rng());
    push([Math.cos(ang) * r, cordCurve(s) + Math.sin(ang) * r, -s * CORD_LEN], 0);
  }
  // Inner core (grey-matter butterfly glow)
  for (let i = 0; i < 700; i++) {
    const s = rng();
    const ang = rng() * Math.PI * 2;
    const r = radiusAt(s) * 0.45 * Math.sqrt(rng());
    push([Math.cos(ang) * r * 1.3, cordCurve(s) + Math.sin(ang) * r * 0.8, -s * CORD_LEN], 3);
  }
  // Vertebral rings (protective column, faint)
  for (let v = 0; v < 15; v++) {
    const s = 0.04 + v * 0.066;
    for (let k = 0; k < 70; k++) {
      const ang = (k / 70) * Math.PI * 2 + rng() * 0.05;
      const r = 0.15 + 0.012 * rng();
      const dz = (rng() - 0.5) * 0.04;
      push([Math.cos(ang) * r, cordCurve(s) + Math.sin(ang) * r * 1.05, -s * CORD_LEN + dz], 1);
    }
  }
  // Motor nerve-root sprays exiting laterally
  for (const s of ROOT_S) {
    for (const side of [1, -1]) {
      for (let k = 0; k < 60; k++) {
        const u = rng();
        const x = side * (radiusAt(s) + u * 0.55);
        const droop = -u * u * 0.22;
        const jitter = 0.012 * (rng() - 0.5);
        push([x, cordCurve(s) + jitter + 0.04 * u, -s * CORD_LEN + droop + jitter], 2);
      }
    }
  }
  cordCache = {
    positions: new Float32Array(pos),
    rand: new Float32Array(rnd),
    region: new Float32Array(reg),
    count: pos.length / 3,
  };
  return cordCache;
}

/** World-space polyline of one motor root (k = root index, side = +1 left / -1 right) */
export function rootPath(k: number, side: number, reach = 1): Vec3[] {
  const s = ROOT_S[k];
  const pts: Vec3[] = [];
  const N = 14;
  for (let i = 0; i <= N; i++) {
    const u = (i / N) * reach;
    const x = side * (0.07 + u * 0.62);
    const yLocalDown = u * u * 0.26;
    const base = cordPoint(s);
    pts.push([x, base[1] - yLocalDown, base[2] - 0.04 * u]);
  }
  return pts;
}

/** World-space cord axis polyline between s0 and s1 */
export function cordAxis(s0: number, s1: number, n = 40, dx = 0): Vec3[] {
  const pts: Vec3[] = [];
  for (let i = 0; i <= n; i++) pts.push(cordPoint(s0 + ((s1 - s0) * i) / n, dx));
  return pts;
}

// ---------------------------------------------------------------------------
// GABA / glycine cascade particles (animated in the CASCADE shader, cord local frame)
// ---------------------------------------------------------------------------
export interface CascadeCloud {
  positions: Float32Array; // unused base (zeros) — motion is computed in GLSL
  aRand: Float32Array;
  aPhase: Float32Array;
  aAng: Float32Array;
  aRad: Float32Array;
  count: number;
}

let cascadeCache: CascadeCloud | null = null;

export function getCascade(): CascadeCloud {
  if (cascadeCache) return cascadeCache;
  const rng = makeRng(4_1700);
  const n = 1500;
  const out: CascadeCloud = {
    positions: new Float32Array(n * 3),
    aRand: new Float32Array(n),
    aPhase: new Float32Array(n),
    aAng: new Float32Array(n),
    aRad: new Float32Array(n),
    count: n,
  };
  for (let i = 0; i < n; i++) {
    out.aRand[i] = rng();
    out.aPhase[i] = rng();
    out.aAng[i] = rng() * Math.PI * 2;
    // Two populations: tight core stream + looser spiralling sheath
    out.aRad[i] = rng() < 0.55 ? 0.03 + rng() * 0.05 : 0.09 + rng() * 0.09;
  }
  cascadeCache = out;
  return out;
}

// ---------------------------------------------------------------------------
// Paralysis lock barrier (hex lattice disc + rim) with per-point shatter velocity
// ---------------------------------------------------------------------------
export interface BarrierCloud {
  positions: Float32Array;
  aRand: Float32Array;
  aVel: Float32Array;
  count: number;
}

let barrierCache: BarrierCloud | null = null;

/** Disc in its LOCAL xz-plane (y = 0), centred at origin; place it at LOCK_POINT */
export function getBarrier(): BarrierCloud {
  if (barrierCache) return barrierCache;
  const rng = makeRng(9_1100);
  const pos: number[] = [];
  const rnd: number[] = [];
  const vel: number[] = [];
  const R = 0.42;
  const push = (x: number, y: number, z: number) => {
    pos.push(x, y, z);
    const r = Math.hypot(x, z) || 1e-3;
    const out = 0.55 + rng() * 0.9;
    vel.push((x / r) * out * (0.5 + r / R), (rng() - 0.35) * 0.7, (z / r) * out * (0.5 + r / R));
    rnd.push(rng());
  };
  // Hex lattice edges
  const a = 0.075;
  const hexR = a;
  for (let q = -7; q <= 7; q++) {
    for (let r = -7; r <= 7; r++) {
      const cx = a * 1.5 * q;
      const cz = a * Math.sqrt(3) * (r + q / 2);
      if (Math.hypot(cx, cz) > R - 0.02) continue;
      for (let e = 0; e < 6; e++) {
        const a0 = (Math.PI / 3) * e;
        const a1 = a0 + Math.PI / 3;
        for (let k = 0; k < 6; k++) {
          const t = k / 6;
          const x = cx + hexR * Math.cos(a0) * (1 - t) + hexR * Math.cos(a1) * t;
          const z = cz + hexR * Math.sin(a0) * (1 - t) + hexR * Math.sin(a1) * t;
          if (Math.hypot(x, z) > R) continue;
          push(x, (rng() - 0.5) * 0.006, z);
        }
      }
    }
  }
  // Dense glowing rim
  for (let i = 0; i < 520; i++) {
    const ang = rng() * Math.PI * 2;
    const r = R + (rng() - 0.5) * 0.025;
    push(Math.cos(ang) * r, (rng() - 0.5) * 0.02, Math.sin(ang) * r);
  }
  barrierCache = {
    positions: new Float32Array(pos),
    aRand: new Float32Array(rnd),
    aVel: new Float32Array(vel),
    count: pos.length / 3,
  };
  return barrierCache;
}

/** Concentric barrier ring polyline in world space (horizontal circle) */
export function ringPath(center: Vec3, r: number, n = 72, wobble = 0, t = 0): Vec3[] {
  const pts: Vec3[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const w = wobble * Math.sin(a * 6 + t * 5);
    pts.push([center[0] + Math.cos(a) * (r + w), center[1] + w * 0.4, center[2] + Math.sin(a) * (r + w)]);
  }
  return pts;
}

// ---------------------------------------------------------------------------
// REM aurora curtains (animated in the AURORA shader)
// ---------------------------------------------------------------------------
export interface AuroraCloud {
  /** position.xy = (u along curtain, v down the curtain), position.z = curtain index */
  positions: Float32Array;
  aRand: Float32Array;
  count: number;
}

let auroraCache: AuroraCloud | null = null;

export function getAurora(curtains = 5, perCurtain = 1400): AuroraCloud {
  if (auroraCache) return auroraCache;
  const rng = makeRng(5_0505);
  const n = curtains * perCurtain;
  const pos = new Float32Array(n * 3);
  const rnd = new Float32Array(n);
  for (let c = 0, i = 0; c < curtains; c++) {
    for (let k = 0; k < perCurtain; k++, i++) {
      pos[i * 3] = rng();
      // Density falls off down the curtain like real aurora rays
      pos[i * 3 + 1] = Math.pow(rng(), 1.6);
      pos[i * 3 + 2] = c;
      rnd[i] = rng();
    }
  }
  auroraCache = { positions: pos, aRand: rnd, count: n };
  return auroraCache;
}

// ---------------------------------------------------------------------------
// Shadow smoke tendrils (animated in the SMOKE shader)
// ---------------------------------------------------------------------------
export interface SmokeCloud {
  /** position = (orbit radius, height, start angle) */
  positions: Float32Array;
  aRand: Float32Array;
  count: number;
}

const smokeCache = new Map<string, SmokeCloud>();

export function getSmoke(
  tendrils: number,
  perTendril: number,
  rMin: number,
  rMax: number,
  yMin: number,
  yMax: number,
  seed: number
): SmokeCloud {
  const key = `${tendrils}-${perTendril}-${rMin}-${rMax}-${yMin}-${yMax}-${seed}`;
  const hit = smokeCache.get(key);
  if (hit) return hit;
  const rng = makeRng(seed);
  const n = tendrils * perTendril;
  const pos = new Float32Array(n * 3);
  const rnd = new Float32Array(n);
  for (let t = 0, i = 0; t < tendrils; t++) {
    const r0 = rMin + (rMax - rMin) * rng();
    const y0 = yMin + (yMax - yMin) * rng();
    const a0 = rng() * Math.PI * 2;
    const len = 1.6 + rng() * 2.2;
    const climb = (rng() - 0.5) * 1.3;
    for (let k = 0; k < perTendril; k++, i++) {
      const u = k / perTendril;
      const spread = 0.05 + 0.12 * u;
      pos[i * 3] = r0 + (fbm3(t * 3.1, u * 4, 1.7) - 0.5) * 0.5 + (rng() - 0.5) * spread;
      pos[i * 3 + 1] = y0 + climb * u + (rng() - 0.5) * spread;
      pos[i * 3 + 2] = a0 + u * len;
      rnd[i] = rng();
    }
  }
  const out = { positions: pos, aRand: rnd, count: n };
  smokeCache.set(key, out);
  return out;
}

// ---------------------------------------------------------------------------
// Hallucinated silhouette: a tall, faceless figure of dark drifting particles
// ---------------------------------------------------------------------------
export interface SilhouetteCloud {
  positions: Float32Array;
  aRand: Float32Array;
  /** 1 = outline rim point (receives the faint ice-blue edge light), 0 = body */
  aRim: Float32Array;
  count: number;
}

let silCache: SilhouetteCloud | null = null;

function sdCapsule(p: Vec3, a: Vec3, b: Vec3, r: number): number {
  const pa: Vec3 = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const ba: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const h = Math.min(1, Math.max(0, (pa[0] * ba[0] + pa[1] * ba[1] + pa[2] * ba[2]) / (ba[0] ** 2 + ba[1] ** 2 + ba[2] ** 2)));
  return Math.hypot(pa[0] - ba[0] * h, pa[1] - ba[1] * h, pa[2] - ba[2] * h) - r;
}

/** Figure SDF in its local space: height ~3.4 units, feet at y = -1.9, facing +z (its local front) */
function figureSdf(p: Vec3): number {
  const head = Math.hypot(p[0] / 0.92, (p[1] - 1.28) / 1.12, p[2] / 0.95) - 0.2;
  const neck = sdCapsule(p, [0, 1.02, 0], [0, 1.14, 0], 0.07);
  // Shoulders slope down, overly long arms — uncanny proportions
  const shoulders = sdCapsule(p, [-0.36, 0.9, 0], [0.36, 0.9, 0], 0.12);
  const torso = sdCapsule(p, [0, 0.86, 0], [0, -0.1, 0], 0.27);
  const hips = sdCapsule(p, [-0.14, -0.15, 0], [0.14, -0.15, 0], 0.2);
  const armL = sdCapsule(p, [0.42, 0.86, 0], [0.56, -0.62, 0.05], 0.085);
  const armR = sdCapsule(p, [-0.42, 0.86, 0], [-0.56, -0.62, 0.05], 0.085);
  const legL = sdCapsule(p, [0.13, -0.2, 0], [0.18, -1.9, 0], 0.12);
  const legR = sdCapsule(p, [-0.13, -0.2, 0], [-0.18, -1.9, 0], 0.12);
  return Math.min(head, neck, shoulders, torso, hips, armL, armR, legL, legR);
}

export function getSilhouette(): SilhouetteCloud {
  if (silCache) return silCache;
  const rng = makeRng(7_3300);
  const pos: number[] = [];
  const rnd: number[] = [];
  const rim: number[] = [];
  let guard = 0;
  while (pos.length / 3 < 9000 && guard < 900_000) {
    guard++;
    const p: Vec3 = [(rng() - 0.5) * 1.5, -1.95 + rng() * 3.5, (rng() - 0.5) * 0.7];
    const d = figureSdf(p);
    if (d > 0.015) continue;
    // Legs dissolve into smoke toward the floor
    const fade = Math.min(1, Math.max(0, (p[1] + 1.95) / 1.2));
    if (rng() > 0.25 + 0.75 * fade) continue;
    pos.push(p[0], p[1], p[2]);
    rnd.push(rng());
    rim.push(d > -0.012 ? 1 : 0);
  }
  silCache = {
    positions: new Float32Array(pos),
    aRand: new Float32Array(rnd),
    aRim: new Float32Array(rim),
    count: pos.length / 3,
  };
  return silCache;
}

/** Soft disc of backlight haze points (local xy-plane, facing +z) */
export function getHazeDisc(count: number, radius: number, seed: number): { positions: Float32Array; aRand: Float32Array } {
  const rng = makeRng(seed);
  const pos = new Float32Array(count * 3);
  const rnd = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const r = radius * Math.sqrt(rng());
    const a = rng() * Math.PI * 2;
    pos[i * 3] = Math.cos(a) * r * 0.75;
    pos[i * 3 + 1] = Math.sin(a) * r * 1.15;
    pos[i * 3 + 2] = (rng() - 0.5) * 0.3;
    rnd[i] = rng();
  }
  return { positions: pos, aRand: rnd };
}
