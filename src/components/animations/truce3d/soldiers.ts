/**
 * Greatcoated figures of December 1914 as signed distance fields: a rigid body plus jointed limbs, so
 * they can walk and shake hands. Always unarmed. 1 unit = 1 m, feet at y = 0, facing +z, +x = left.
 */
import * as THREE from 'three';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { capsule, clamp, ellipsoid, meshSdf, Sdf, smax, smin, Solid } from '../voice3d/meshing';
import { Builder, fromSolid, KIND } from './build';

export type Headgear = 'tommy' | 'feldmuetze' | 'pickelhaube';
export const HIP: Vec3 = [0.088, 0.92, 0];
export const SHOULDER: Vec3 = [0.205, 1.425, -0.005];
export const THIGH = 0.43;
export const UPPER = 0.285;

function headgear(kind: Headgear, x: number, yy: number, z: number): number {
  // Worn above the brow
  const y = yy - 0.02;
  if (kind === 'tommy') {
    // Stiff peaked service cap, crown a little wider than the band
    const crown = ellipsoid(x, y - 0.10 * z, z, [0, 1.752, -0.004], [0.128, 0.024, 0.134]);
    const band = smax(Math.hypot(x, (z + 0.004) * 0.92) - 0.092, Math.abs(y - 1.722) - 0.024, 0.012);
    const peak = smax(ellipsoid(x, y + 0.42 * (z - 0.09), z, [0, 1.702, 0.1], [0.082, 0.015, 0.068]), 0.07 - z, 0.01);
    return Math.min(smin(crown, band, 0.03), peak);
  }
  if (kind === 'feldmuetze') {
    // Round, brimless field cap with a soft crown
    const band = smax(Math.hypot(x, (z + 0.004) * 0.92) - 0.096, Math.abs(y - 1.725) - 0.028, 0.014);
    return smin(band, ellipsoid(x, y + 0.1 * x, z, [0.004, 1.758, -0.008], [0.110, 0.024, 0.116]), 0.03);
  }
  // Spiked helmet under its cloth field cover
  const dome = smax(ellipsoid(x, y, z, [0, 1.722, -0.004], [0.112, 0.112, 0.132]), 1.712 - y, 0.012);
  const front = smax(ellipsoid(x, y + 0.5 * (z - 0.1), z, [0, 1.706, 0.105], [0.082, 0.012, 0.062]), 0.06 - z, 0.01);
  const back = smax(ellipsoid(x, y - 0.55 * (z + 0.11), z, [0, 1.69, -0.115], [0.085, 0.013, 0.055]), 0.07 + z, 0.01);
  const spike = capsule(x, y, z, [0, 1.82, -0.004], [0, 1.915, -0.004], 0.017, 0.005);
  const boss = ellipsoid(x, y, z, [0, 1.836, -0.004], [0.034, 0.012, 0.034]);
  return Math.min(dome, front, back, smin(spike, boss, 0.02));
}

const bodySdf = (hat: Headgear, scarf: boolean): Sdf => (x, y, z) => {
  const ang = Math.atan2(x, z);
  // Coat skirt: a flared cone with deep vertical folds and a rear vent
  const k = clamp((1.06 - y) / 0.58, 0, 1);
  const fold = 0.014 * k * Math.sin(ang * 8 + 1.2) + 0.008 * k * Math.sin(ang * 13 + 3);
  const rx = 0.178 + 0.082 * k + fold, rz = 0.138 + 0.082 * k + fold;
  let coat = (Math.hypot(x / rx, z / rz) - 1) * Math.min(rx, rz);
  coat = smax(coat, Math.max(0.47 + 0.012 * Math.sin(ang * 8) - y, y - 1.08), 0.02);
  coat = smax(coat, -(smax(Math.abs(x) - 0.006 - 0.02 * k, z + 0.08, 0.01)), 0.02);
  let d = smin(coat, ellipsoid(x, y, z, [0, 1.1, 0], [0.18, 0.18, 0.135]), 0.07);
  d = smin(d, ellipsoid(x, y, z, [0, 1.3, -0.006], [0.212, 0.2, 0.145]), 0.09);
  d = smin(d, capsule(x, y, z, [-0.155, 1.437, -0.012], [0.155, 1.437, -0.012], 0.072), 0.07);
  // Belt, pouches and cross straps
  const belt = smax(Math.abs(Math.hypot(x / 0.186, z / 0.146) - 1) * 0.15 - 0.012, Math.abs(y - 1.06) - 0.024, 0.008);
  d = smin(d, belt, 0.012);
  for (const s of [-1, 1]) {
    const px = Math.abs(x - s * 0.085) - 0.045, py = Math.abs(y - 1.055) - 0.036, pz = Math.abs(z - 0.142) - 0.024;
    d = smin(d, Math.hypot(Math.max(px, 0), Math.max(py, 0), Math.max(pz, 0)) + Math.min(Math.max(px, py, pz), 0) - 0.006, 0.012);
  }
  d = Math.min(d, smax(Math.abs(x * 0.8 + (y - 1.27) * 0.62) - 0.018, d - 0.009, 0.006));
  // Turned-up collar or a knitted scarf
  const collar = smax(Math.abs(Math.hypot(x, z - 0.006) - 0.082 + 0.25 * (y - 1.52)) - 0.012, Math.abs(y - 1.52) - 0.05, 0.012);
  d = smin(d, collar, 0.03);
  if (scarf) {
    const a = Math.hypot(Math.hypot(x, z - 0.006) - 0.076, (y - 1.532 + 0.12 * z) * 0.8) - 0.036;
    d = smin(d, a + 0.005 * Math.sin(ang * 14 + y * 90), 0.015);
    d = smin(d, capsule(x, y, z, [0.05, 1.5, 0.12], [0.075, 1.26, 0.158], 0.034, 0.03), 0.02);
  }
  // Head: skull, jaw, brow, nose, ears
  let h = ellipsoid(x, y, z, [0, 1.685, -0.006], [0.077, 0.098, 0.096]);
  h = smin(h, ellipsoid(x, y, z, [0, 1.618, 0.028], [0.054, 0.062, 0.062]), 0.05);
  h = smin(h, capsule(x, y, z, [0, 1.684, 0.088], [0, 1.648, 0.11], 0.009, 0.015), 0.018);
  h = smin(h, ellipsoid(x, y, z, [0, 1.582, 0.066], [0.026, 0.02, 0.022]), 0.022);
  h = smin(h, ellipsoid(x, y, z, [0, 1.622, 0.084], [0.02, 0.012, 0.012]), 0.014);
  h = smin(h, ellipsoid(Math.abs(x), y, z, [0.079, 1.662, -0.004], [0.012, 0.032, 0.02]), 0.012);
  h = smin(h, capsule(x, y, z, [0, 1.46, -0.01], [0, 1.62, -0.006], 0.058), 0.03);
  return Math.min(smin(d, h, 0.012), headgear(hat, x, y, z));
};

const upperArm: Sdf = (x, y, z) => smin(capsule(x, y, z, [0, 0, 0], [0, -UPPER, 0], 0.07, 0.054), ellipsoid(x, y, z, [0, -0.02, 0], [0.072, 0.075, 0.074]), 0.04) + 0.0022 * Math.sin(y * 41 + x * 34) * Math.sin(y * 17 - z * 26 + 1);
const foreArm: Sdf = (x, y, z) => {
  let d = capsule(x, y, z, [0, 0, 0], [0, -0.2, 0], 0.054, 0.05) + 0.0022 * Math.sin(y * 52 + z * 38) * Math.sin(y * 21 + x * 30 + 2);
  d = smin(d, smax(Math.hypot(x, z) - 0.056, Math.abs(y + 0.185) - 0.035, 0.01), 0.01); // cuff
  // Woollen glove, fingers loosely curled
  d = smin(d, ellipsoid(x, y, z, [0, -0.264, 0.002], [0.026, 0.052, 0.043]), 0.02);
  for (let i = 0; i < 4; i++) {
    const fz = -0.028 + i * 0.0195, tip = -0.334 + 0.005 * Math.abs(i - 1.6);
    d = smin(d, capsule(x, y, z, [0.004, -0.292, fz], [-0.006, tip, fz], 0.0125, 0.0115), 0.006);
    d = smin(d, capsule(x, y, z, [-0.006, tip, fz], [-0.036, tip + 0.01, fz], 0.0115, 0.0105), 0.006);
  }
  return smin(d, capsule(x, y, z, [-0.004, -0.245, 0.034], [-0.026, -0.306, 0.05], 0.014, 0.0115), 0.012);
};
const thigh: Sdf = (x, y, z) => capsule(x, y, z, [0, 0, 0], [0, -THIGH, 0], 0.088, 0.064);
const shin: Sdf = (x, y, z) => {
  // Puttees wind round the calf above an ankle boot
  let d = smin(capsule(x, y, z, [0, 0, 0], [0, -0.38, 0], 0.062, 0.044), ellipsoid(x, y, z, [0, -0.13, -0.018], [0.056, 0.12, 0.062]), 0.04);
  d += 0.004 * Math.abs(Math.sin(y * 62 + Math.atan2(x, z) * 0.5));
  let boot = smin(ellipsoid(x, y, z, [0, -0.44, 0.052], [0.05, 0.05, 0.138]), capsule(x, y, z, [0, -0.34, -0.012], [0, -0.44, -0.02], 0.052, 0.054), 0.05);
  boot = smax(boot, -0.49 - y, 0.012);
  return smin(d, boot, 0.012);
};

export interface SoldierParts {
  body: THREE.BufferGeometry;
  upper: THREE.BufferGeometry;
  fore: THREE.BufferGeometry;
  thigh: THREE.BufferGeometry;
  shin: THREE.BufferGeometry;
}
const cache = new Map<string, SoldierParts>();

/** Surface nets leave faint steps on a long silhouette; slide every vertex onto the true surface */
function settle(sdf: Sdf, s: Solid): Solid {
  const p = s.position, n = s.normal;
  for (let pass = 0; pass < 2; pass++)
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2], e = 0.003;
      const d = sdf(x, y, z);
      const slope = Math.max(0.5, (sdf(x + n[i] * e, y + n[i + 1] * e, z + n[i + 2] * e) - d) / e);
      const k = clamp(d / slope, -0.006, 0.006);
      p[i] -= n[i] * k; p[i + 1] -= n[i + 1] * k; p[i + 2] -= n[i + 2] * k;
    }
  return s;
}

export function soldierParts(hat: Headgear, scarf: boolean, cell = 0.011): SoldierParts {
  const id = `${hat}${scarf}${cell}`;
  const hit = cache.get(id);
  if (hit) return hit;
  const wool = hat === 'tommy' ? '#4a4433' : '#444a4c';
  const part = (sdf: Sdf, min: Vec3, max: Vec3, kind: number, col: string, snow = 0.55, fine = 1) => {
    const b = new Builder();
    b.push(fromSolid(settle(sdf, meshSdf(sdf, min, max, cell * fine, 2))), { col, kind, snow, seed: 0.3 });
    return b.build();
  };
  const out: SoldierParts = {
    body: part(bodySdf(hat, scarf), [-0.33, 0.42, -0.3], [0.33, 1.95, 0.3], KIND.wool, wool),
    upper: part(upperArm, [-0.1, -0.38, -0.1], [0.1, 0.1, 0.1], KIND.wool, wool),
    fore: part(foreArm, [-0.09, -0.4, -0.09], [0.09, 0.08, 0.09], KIND.wool, wool, 0.2, 0.55),
    thigh: part(thigh, [-0.11, -0.52, -0.11], [0.11, 0.1, 0.11], KIND.wool, wool, 0.1),
    shin: part(shin, [-0.09, -0.52, -0.12], [0.09, 0.08, 0.22], KIND.wool, '#2e2a22', 0.3),
  };
  cache.set(id, out);
  return out;
}

/** One merged standing figure for the crowd in the mist */
export function standing(hat: Headgear, stride: number, seed: number): THREE.BufferGeometry {
  const p = soldierParts(hat, seed % 2 === 0, 0.022);
  const b = new Builder();
  const M = (pos: Vec3, rx: number, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(1, 1, 1));
  const paint = { col: '#3f4240', kind: KIND.wool, snow: 0.5 };
  b.push(p.body.clone(), paint);
  for (const s of [-1, 1]) {
    const hip = M([s * HIP[0], HIP[1], 0], -s * stride);
    b.push(p.thigh.clone(), paint, hip);
    b.push(p.shin.clone(), paint, hip.clone().multiply(M([0, -THIGH, 0], s < 0 ? 0.1 : stride * 0.9)));
    const sh = M([s * SHOULDER[0], SHOULDER[1], SHOULDER[2]], s * stride * 0.8, s * 0.09);
    b.push(p.upper.clone(), paint, sh);
    b.push(p.fore.clone(), paint, sh.clone().multiply(M([0, -UPPER, 0], -0.35)));
  }
  return b.build();
}
