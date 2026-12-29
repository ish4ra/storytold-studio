/** Cell anatomy for sleepeat3d: every shape is a list of cones, posed by plain numbers */
import * as THREE from 'three';
import { clamp01, easeInOutCubic, easeInOutSine, easeOutCubic, lerp, range } from '../brain3d/Brain3DStage';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { mulberry } from '../cable3d/geometry';
import { add, hash, mix3 } from '../dogs3d/moves';
import { cortexPoint } from '../halfbrain3d/cortex';
import { ball, blob, limb } from './blob';
import type { Cone } from './blob';

export const V = (p: Vec3) => new THREE.Vector3(...p);
export const T = (v: THREE.Vector3): Vec3 => [v.x, v.y, v.z];
export const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const toward = (from: Vec3, to: Vec3): Vec3 => T(V(to).sub(V(from)).normalize());

// ------------------------------------------------------------------ the synapse
export interface Joint {
  /** Sending bulb and receiving spine head */
  pre: Vec3;
  post: Vec3;
  rPre: number;
  rPost: number;
}
export const JOINT: Joint = { pre: [-0.27, 0.40, 0.08], post: [0.22, -0.28, 0.08], rPre: 0.35, rPost: 0.31 };

/** Axon that ends in a fat bulb. `s` grows toward the synapse, reaching 4 at the bulb */
export function axonCones(j: Joint, squeeze = 0): Cone[] {
  const p = j.pre, r = j.rPre;
  const path: Vec3[] = [add(p, [-2.1, 2.0, -0.75]), add(p, [-1.15, 1.02, -0.30]), add(p, [-0.62, 0.42, -0.02]), add(p, [-0.24, 0.17, 0.0])];
  const len = limb(path, () => 0.1).reduce((n, c) => Math.max(n, c.s1), 0);
  const cones = limb(path, (u) => lerp(0.21, 0.135, u) * (1 + 0.12 * Math.sin(u * 17)), { k: 0.14, tint: 0.55, s0: 4 - len });
  const u = toward(j.pre, j.post);
  // The bulb narrows at the waist while something is gripping it
  cones.push({ ...ball(add(p, mul(u, -0.05)), r * (1 - 0.10 * squeeze), 0.20, 0.55, 4.1) });
  cones.push({ ...ball(add(p, mul(u, 0.10 + 0.05 * squeeze)), r * (0.90 - 0.06 * squeeze), 0.10, 0.55, 4.3) });
  cones.push(...limb([add(p, [-1.15, 1.02, -0.30]), add(p, [-1.0, 0.35, -0.65]), add(p, [-1.45, -0.55, -1.0])], (x) => lerp(0.13, 0.05, x), { k: 0.16, tint: 0.55, s0: 2 }));
  return cones;
}
/** Dendrite with a spine whose cupped head faces the bulb. `s` runs away from the synapse, from 5 */
export function dendriteCones(j: Joint, squeeze = 0): Cone[] {
  const q = j.post, r = j.rPost, u = toward(j.post, j.pre);
  const root: Vec3 = add(q, [0.20, -0.92, -0.14]);
  const cones = limb([add(q, [-2.0, -1.42, -0.55]), add(q, [-0.75, -1.12, -0.26]), root, add(q, [1.05, -0.98, -0.40]), add(q, [2.2, -0.45, -0.95])], (x) => 0.265 - 0.05 * Math.abs(x - 0.5) + 0.018 * Math.sin(x * 23), { k: 0.14, s0: 6 });
  cones.push(...limb([root, add(q, [0.20, -0.52, -0.05]), add(q, [0.06, -0.16, 0])], (x) => lerp(0.17, 0.125, Math.sin(Math.PI * clamp01(x * 1.1))), { k: 0.16, s0: 5 }));
  cones.push(ball(add(q, mul(u, -0.04)), r * (1 - 0.08 * squeeze), 0.16, 0, 5));
  // A wider lip toward the gap
  const e1 = T(new THREE.Vector3().crossVectors(V(u), new THREE.Vector3(0, 0, 1)).normalize());
  cones.push({ a: add(add(q, mul(u, 0.10)), mul(e1, -0.15)), b: add(add(q, mul(u, 0.10)), mul(e1, 0.15)), ra: r * 0.72, rb: r * 0.72, k: 0.12, s0: 5, s1: 5, tint: 0 });
  for (const [x, y, z, l] of [[-0.95, 0.24, 0.05, 0.10], [1.02, 0.30, 0.16, 0.10], [-0.30, -0.36, 0.22, 0.09]]) {
    const o = add(q, [x - 0.02, -1.10, -0.26]);
    cones.push(...limb([o, add(o, [x * 0.10, y * 0.8, z]), add(o, [x * 0.16, y * 1.5, z * 1.3])], () => 0.075, { k: 0.12, s0: 6.4 }), ball(add(o, [x * 0.18, y * 1.75, z * 1.4]), l * 1.35, 0.08, 0, 6.6));
  }
  return cones;
}
export const gapOf = (j: Joint): Vec3 => {
  const u = toward(j.pre, j.post), a = add(j.pre, mul(u, 0.10 + j.rPre * 0.9)), b = add(j.post, mul(u, -0.10 - j.rPost * 0.72));
  return mix3(a, b, 0.5);
};

// ------------------------------------------------------------------ astrocytes
export interface Arm {
  path: Vec3[];
  /** 0..1 how much of the path the arm has reached */
  grow: number;
  root: number;
  tip: number;
}
/** Star body, arms that snake along their paths, and an optional feeding cup */
export function astroCones(body: Vec3, r: number, arms: Arm[], cup?: { to: Vec3; r: number }): Cone[] {
  const out: Cone[] = [ball(body, r, 0.12), ball(add(body, [r * 0.30, r * 0.22, 0]), r * 0.78, 0.16), ball(add(body, [-r * 0.26, -r * 0.24, r * 0.1]), r * 0.80, 0.16)];
  for (const { path, grow, root, tip } of arms) {
    if (grow <= 0.02) continue;
    const curve = new THREE.CatmullRomCurve3([body, ...path].map(V), false, 'centripetal'), n = Math.max(4, Math.ceil(path.length * 4.5));
    let a = body, s = 0;
    for (let i = 1; i <= n; i++) {
      const u = (i / n) * grow, p = T(curve.getPoint(u)), l = V(p).distanceTo(V(a));
      // Thick at the star's shoulder, slim along the reach, a soft pad at the tip
      const w = (x: number) => tip + (root - tip) * Math.pow(1 - x, 3.6) + tip * 0.45 * Math.exp(-Math.pow((1 - x) * 9, 2));
      out.push({ a, b: p, ra: w((i - 1) / n), rb: w(i / n), k: i < 2 ? 0.10 : 0.012, s0: s, s1: s + l, tint: 0 });
      a = p;
      s += l;
    }
  }
  if (cup) {
    const mid = mix3(body, cup.to, 0.5), u = toward(body, cup.to);
    out.push({ a: body, b: mid, ra: r * 0.72, rb: cup.r * 0.78, k: 0.16, s0: 0, s1: 0.4, tint: 0 });
    out.push({ a: mid, b: cup.to, ra: cup.r * 0.78, rb: cup.r, k: 0.14, s0: 0.4, s1: 0.8, tint: 0 });
    out.push(ball(add(cup.to, mul(u, cup.r * 0.1)), cup.r * 1.04, 0.10, 0, 0.9));
  }
  return out;
}
/** A path that leaves `from`, meets the synapse and coils round its axis */
export function coil(from: Vec3, at: Vec3, axis: Vec3, R: number, start: number, sweep: number, climb: number): Vec3[] {
  const u = V(axis).normalize(), out = V(from).sub(V(at));
  const e1 = out.clone().addScaledVector(u, -out.dot(u)).normalize(), e2 = new THREE.Vector3().crossVectors(u, e1);
  const pts: Vec3[] = [], n = 9;
  for (let i = 0; i <= n; i++) {
    const a = start + (sweep * i) / n, r = R * (1 + 0.35 * Math.pow(1 - i / n, 5));
    pts.push(T(V(at).addScaledVector(u, climb * (i / n - 0.4)).addScaledVector(e1, Math.cos(a) * r).addScaledVector(e2, Math.sin(a) * r)));
  }
  return [mix3(from, pts[0], 0.5), ...pts];
}

/** One mouthful: the cup closes over `at`, tears it away on `t` and swallows it */
export interface Meal {
  t: number;
  at: Vec3;
  r: number;
  /** Reach time before the bite */
  lead?: number;
}
export const bitten = (t: number, m: Meal): number => m.r * easeOutCubic(range(t, m.t - 0.02, m.t + 0.10));
export function cupFor(t: number, body: Vec3, meals: Meal[], idle: Vec3): { to: Vec3; r: number } {
  for (const m of meals) {
    const lead = m.lead ?? 0.62;
    if (t < m.t - lead || t > m.t + 0.75) continue;
    const reach = easeInOutCubic(range(t, m.t - lead, m.t - lead * 0.30)), back = 1 - Math.pow(1 - range(t, m.t, m.t + 0.75), 3);
    const grip = 1 + 0.10 * Math.sin(range(t, m.t - lead * 0.3, m.t) * Math.PI * 3);
    return { to: mix3(mix3(idle, m.at, reach), mix3(body, m.at, 0.25), back), r: lerp(lerp(0.09, m.r * 1.12, reach) * grip, 0.10, back) };
  }
  return { to: idle, r: 0.09 };
}
/** Where the torn piece is, and how much of it is left */
export function morsel(t: number, body: Vec3, m: Meal): { at: Vec3; size: number; heat: number } | null {
  const k = range(t, m.t, m.t + 0.75), gone = range(t, m.t + 0.75, m.t + 2.1);
  if (t < m.t || gone >= 1) return null;
  const e = 1 - Math.pow(1 - k, 2.6), swirl = Math.sin(k * Math.PI) * 0.06;
  return { at: add(mix3(m.at, add(body, [0.05, -0.06, 0.05]), e * 0.96), [swirl, swirl, 0.02]), size: m.r * lerp(0.92, 0.62, e) * (1 - easeInOutSine(gone)), heat: 1 - 0.8 * gone };
}

// ------------------------------------------------------------------ microglia
/** 0 = pale, branching watchman. 1 = swollen body, short thick spikes */
export function microgliaCones(alarm: number, t: number, seed = 1): Cone[] {
  const rnd = mulberry(900 + seed), out: Cone[] = [], k = alarm;
  const over = 1 + 0.10 * k * Math.sin(t * 9.4);
  out.push(ball([0, 0, 0], lerp(0.20, 0.31, k) * over, 0.10), ball([0.10, 0.05, 0.02], lerp(0.13, 0.25, k), 0.14), ball([-0.12, -0.05, 0.03], lerp(0.12, 0.24, k), 0.14));
  const golden = Math.PI * (3 - Math.sqrt(5)), arms = 11;
  for (let i = 0; i < arms; i++) {
    const y = 1 - (2 * (i + 0.5)) / arms, rr = Math.sqrt(1 - y * y), a = i * golden + rnd() * 0.5;
    const d = V([Math.cos(a) * rr, y, Math.sin(a) * rr * 0.75]).normalize(), side = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(d).normalize();
    const len = lerp(0.62 + 0.34 * rnd(), 0.60 + 0.42 * rnd(), k) * (1 + 0.06 * Math.sin(t * lerp(0.9, 7, k) + i * 2)), curl = lerp(0.20, 0.05, k), ph = rnd() * 6;
    const at = (u: number): Vec3 => T(d.clone().multiplyScalar(len * u).addScaledVector(side, curl * Math.sin(u * 4.2 + ph + t * 0.7 * (1 - k)) * u));
    const w = (u: number) => lerp(0.062 * (1 - 0.62 * u), 0.170 * Math.pow(1 - u, 1.15) + 0.012, k);
    for (let q = 0; q < 6; q++) out.push({ a: at(q / 6), b: at((q + 1) / 6), ra: w(q / 6), rb: w((q + 1) / 6), k: q ? 0.012 : 0.09, s0: q / 6, s1: (q + 1) / 6, tint: 0 });
    // Fine twigs draw back into the body on alarm
    const twig = 1 - easeOutCubic(range(k, 0, 0.6));
    if (twig > 0.03) for (const [u0, sg] of [[0.55, 1], [0.75, -1], [0.92, 1]] as const) {
      const o = at(u0), e = T(V(o).addScaledVector(d, 0.15 * twig).addScaledVector(side, 0.17 * sg * twig).add(new THREE.Vector3(0, 0, 0.05 * sg)));
      out.push({ a: o, b: e, ra: 0.030, rb: 0.017, k: 0.05, s0: u0, s1: 1, tint: 0 });
    }
  }
  // Thorns that push out of the body
  if (k > 0.05) for (let i = 0; i < 16; i++) {
    const y = 1 - (2 * (i + 0.5)) / 16, rr = Math.sqrt(1 - y * y), a = i * golden + 1.1, d: Vec3 = [Math.cos(a) * rr, y, Math.sin(a) * rr], L = 0.30 + (0.16 + 0.14 * hash(i, seed)) * k;
    out.push({ a: mul(d, 0.22), b: mul(d, L), ra: 0.075 * k + 0.01, rb: 0.012, k: 0.05, s0: 0.3, s1: 1, tint: 0 });
  }
  return out;
}

// ------------------------------------------------------------------ the wide network: exactly 52 synapses
export interface Site {
  at: Vec3;
  axis: Vec3;
  /** Open side, where an astrocyte can sit */
  out: Vec3;
  size: number;
}
export interface Network {
  geo: THREE.BufferGeometry;
  sites: Site[];
  /** 3 of 52 = 5.8% (asleep), 7 of 52 = 13.5% (chronic sleep loss): the two proportions in Bellesi et al. 2017 */
  tagged: number[];
}
export const SYNAPSES = 52, RESTED = 3, OVERDRIVE = 7;
let net: Network | null = null;
export function getNetwork(): Network {
  if (net) return net;
  const rnd = mulberry(4107), cones: Cone[] = [], sites: Site[] = [];
  const shafts: Vec3[][] = [
    [[-1.75, -3.0, -0.5], [-1.05, -1.5, -0.10], [-0.95, 0.0, 0.10], [-1.15, 1.5, -0.2], [-0.7, 3.1, -0.6]],
    [[-0.35, -3.1, 0.15], [-0.15, -1.6, 0.30], [-0.42, -0.2, 0.34], [-0.10, 1.3, 0.20], [0.10, 3.1, -0.1]],
    [[0.90, -3.0, -0.3], [0.62, -1.5, 0.05], [0.72, 0.1, 0.16], [0.42, 1.6, 0.0], [0.85, 3.1, -0.4]],
    [[2.1, -2.4, -0.9], [1.45, -0.9, -0.45], [1.42, 0.7, -0.2], [1.62, 2.2, -0.7], [1.5, 3.2, -1.0]],
    [[-2.3, 0.5, -1.4], [-0.9, 0.95, -1.05], [0.4, 0.55, -1.0], [1.9, 1.3, -1.3]],
    [[-2.2, -1.4, -1.5], [-0.6, -0.85, -1.15], [0.7, -1.2, -1.1], [2.2, -0.6, -1.5]],
  ];
  const curves = shafts.map((p) => new THREE.CatmullRomCurve3(p.map(V), false, 'centripetal'));
  shafts.forEach((p, i) => cones.push(...limb(p, (u) => (i < 4 ? 0.105 : 0.085) * (1 + 0.07 * Math.sin(u * 23 + i)), { k: 0.08, s0: i * 7.3, per: 7 })));
  // Two cell bodies, so the wide shot reads as neurons
  for (const [c, r, s] of [[[-1.12, 1.45, -0.22], 0.30, 9], [[0.70, -1.72, 0.0], 0.32, 21]] as [Vec3, number, number][]) cones.push(ball(c, r, 0.22, 0, s), ball(add(c, [0.06, 0.12, 0.03]), r * 0.8, 0.2, 0, s));
  let guard = 0;
  while (sites.length < SYNAPSES && guard++ < 9000) {
    const i = Math.floor(rnd() * curves.length), u = 0.12 + 0.76 * rnd(), p = curves[i].getPoint(u), tan = curves[i].getTangent(u);
    const d = new THREE.Vector3(rnd() - 0.5, (rnd() - 0.5) * 0.7, 0.30 * rnd() + 0.05);
    d.addScaledVector(tan, -d.dot(tan)).normalize();
    const size = 0.85 + 0.75 * Math.pow(rnd(), 2.2), at = p.clone().addScaledVector(d, 0.10 + 0.27 * size);
    if (Math.abs(at.x) > 1.32 || at.y < -1.55 || at.y > 1.95) continue;
    if (sites.some((s) => V(s.at).distanceTo(at) < 0.33) || curves.some((c, q) => q !== i && Array.from({ length: 25 }, (_, w) => c.getPoint(w / 24)).some((x) => x.distanceTo(at) < 0.24))) continue;
    const head = p.clone().addScaledVector(d, 0.10 + 0.15 * size), bulb = p.clone().addScaledVector(d, 0.10 + 0.40 * size), s0 = i * 7.3 + u * 6;
    cones.push({ a: T(p), b: T(head), ra: 0.055, rb: 0.038 * size, k: 0.05, s0, s1: s0 + 0.2, tint: 0 }, ball(T(head), 0.080 * size, 0.04, 0, s0 + 0.25));
    // Each bulb hangs on its own thin axon, which bends away and runs on through the tissue
    const run = new THREE.Vector3((rnd() - 0.5) * 1.3, rnd() < 0.5 ? 1 : -1, -0.35 - 0.5 * rnd()), wob = () => new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.22);
    const tail = [bulb, bulb.clone().addScaledVector(d, 0.15).addScaledVector(run, 0.08), ...[0.40, 0.85].map((l) => bulb.clone().addScaledVector(d, 0.20).addScaledVector(run, l).add(wob()))].map(T);
    cones.push(ball(T(bulb), 0.092 * size, 0.004, 1, s0 + 0.4), ...limb(tail, (x) => lerp(0.019, 0.010, x) + 0.022 * Math.exp(-x * 14), { k: 0.03, tint: 1, s0: s0 + 0.4, per: 4 }));
    sites.push({ at: T(at), axis: T(d), out: T(new THREE.Vector3(0, 0, 1).addScaledVector(d, -d.z).normalize()), size });
  }
  if (sites.length !== SYNAPSES) throw new Error(`sleepeat3d: expected ${SYNAPSES} synapses, placed ${sites.length}`);
  // Astrocytes go for the largest synapses, spread out so each one can be counted
  const order = sites.map((_, i) => i).sort((a, b) => sites[b].size + 0.25 * sites[b].at[2] - sites[a].size - 0.25 * sites[a].at[2]), tagged: number[] = [];
  for (const gap of [0.95, 0.80, 0.68, 0.58, 0.48]) for (const i of order) if (tagged.length < OVERDRIVE && !tagged.includes(i) && Math.abs(sites[i].at[0]) < 0.95 && sites[i].at[1] < 0.72 && sites[i].at[1] > -1.0 && tagged.every((q) => Math.hypot(sites[q].at[0] - sites[i].at[0], sites[q].at[1] - sites[i].at[1]) > gap)) tagged.push(i);
  net = { geo: blob({ cones, cell: 0.024, lumps: 0.004 }), sites, tagged };
  return net;
}

/** A small astrocyte clasping a synapse. Local frame: synapse at the origin, its axis along +y, the cell sits on +x */
let clasp: THREE.BufferGeometry | null = null;
export const CLASP_BODY: Vec3 = [0.36, 0.02, 0.02];
export function getClasp(): THREE.BufferGeometry {
  if (clasp) return clasp;
  const b = CLASP_BODY, arms: Arm[] = [
    { path: coil(b, [0, 0.06, 0], [0, 1, 0], 0.150, 0.5, 2.3, 0.05), grow: 1, root: 0.060, tip: 0.022 },
    { path: coil(b, [0, -0.06, 0], [0, 1, 0], 0.145, -0.5, -2.3, -0.05), grow: 1, root: 0.085, tip: 0.026 },
  ];
  [[0.42, 0.42, 0.05], [0.62, 0.12, 0.10], [0.52, -0.38, 0.02], [0.18, 0.55, -0.12], [0.22, -0.52, 0.10], [0.50, 0.05, -0.38]].forEach((d, i) =>
    arms.push({ path: [add(b, mul(d as Vec3, 0.45)), add(b, add(mul(d as Vec3, 0.85), [0.05 * Math.sin(i * 2), 0.06 * Math.cos(i * 3), 0.03]))], grow: 1, root: 0.062, tip: 0.014 }));
  clasp = blob({ cones: astroCones(b, 0.115, arms).map((c) => ({ ...c, k: Math.min(c.k, 0.06) })), cell: 0.014 });
  return clasp;
}

// ------------------------------------------------------------------ wiring inside the glass brain
let wires: THREE.BufferGeometry | null = null;
export function getWires(): THREE.BufferGeometry {
  if (wires) return wires;
  const rnd = mulberry(77), cones: Cone[] = [];
  for (let i = 0; i < 60; i++) {
    const side = i % 2 ? 1 : -1, g = (i + 0.5) / 60, el = -0.35 + 1.75 * ((g * 7.3) % 1), a = (((g * 11.7) % 1) - 0.5) * Math.PI;
    const d = V([(0.16 + 0.84 * Math.cos(a)) * Math.cos(el), Math.sin(el), Math.sin(a) * 1.25 * Math.cos(el)]).normalize(), end = cortexPoint(T(d), side as 1 | -1, -0.13);
    const start: Vec3 = [(0.07 + 0.08 * rnd()) * side, -0.10 + 0.22 * rnd(), 0.55 * end[2] + 0.12 * (rnd() - 0.5)], mid = add(mul(mix3(start, end, 0.55), 1.0), [0.10 * side * rnd(), 0.14 * (rnd() - 0.3), 0.12 * (rnd() - 0.5)]);
    cones.push(...limb([start, mid, end], (u) => lerp(0.021, 0.011, u), { k: 0.03, s0: i * 0.63, per: 6 }), ball(end, 0.029, 0.02, 0.6, i * 0.63 + 1));
    const fork = add(mix3(mid, end, 0.45), [0, 0, 0]), tip = cortexPoint(T(d.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.7)).normalize()), side as 1 | -1, -0.13);
    cones.push(...limb([fork, mix3(fork, tip, 0.5), tip], (u) => lerp(0.013, 0.009, u), { k: 0.02, s0: i * 0.63 + 0.5, per: 4 }), ball(tip, 0.024, 0.02, 0.6, i * 0.63 + 1.2));
  }
  wires = blob({ cones, cell: 0.012 });
  return wires;
}
