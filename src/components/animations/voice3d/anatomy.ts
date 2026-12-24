/**
 * StoryTold voice3d: sculpted head, skull, jaw and inner ear.
 *
 * Units: 1 = 10 cm. Origin = the ear canal axis on the midline. +x = the person's left, +y = up,
 * +z = front of the face. Proportions follow average adult landmarks (vertex 13 cm above the ear
 * canal, nose tip 12 cm in front of it). The inner ear is drawn larger than life so it can be read.
 */
import { bump, capsule, clamp, ellipsoid, meshSdf, polygon, smax, smin, Solid, spline2, sstep, Vec2, Vec3 } from './meshing';

const H = Math.hypot;

// ---------------------------------------------------------------- outer ear
export const EAR_ORIGIN: Vec3 = [0.63, 0.0, 0.0];
const EAR_YAW = 0.42;
const EAR_TILT = 0.2;
const cy = Math.cos(EAR_YAW), sy = Math.sin(EAR_YAW), ct = Math.cos(EAR_TILT), st = Math.sin(EAR_TILT);

/** Ear plane coordinates: u = toward the back, v = up, w = outward */
function earLocal(ax: number, y: number, z: number): Vec3 {
  const dx = ax - EAR_ORIGIN[0], dy = y - EAR_ORIGIN[1], dz = z - EAR_ORIGIN[2];
  const u0 = -dz * cy + dx * sy;
  const w = dx * cy + dz * sy;
  return [u0 * ct - dy * st, u0 * st + dy * ct, w];
}

const HELIX = spline2([[0.075, 0.03], [0.01, 0.085], [-0.022, 0.17], [0.012, 0.28], [0.1, 0.35], [0.21, 0.345], [0.3, 0.265], [0.33, 0.14], [0.31, 0.01], [0.255, -0.11], [0.185, -0.2]], 4, false);
const ANTIHELIX = spline2([[0.1, 0.235], [0.17, 0.2], [0.215, 0.12], [0.215, 0.02], [0.175, -0.07], [0.115, -0.115]], 4, false);
const PLATE = spline2([[0.0, 0.1], [0.012, 0.28], [0.1, 0.35], [0.21, 0.345], [0.3, 0.265], [0.33, 0.14], [0.31, 0.01], [0.255, -0.11], [0.18, -0.24], [0.09, -0.285], [0.025, -0.23], [0.0, -0.08]], 3, true);

function polyline(u: number, v: number, w: number, pts: Vec2[], lift: (t: number) => number, r: (t: number) => number): number {
  let d = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const t = i / (pts.length - 2 || 1);
    const l = lift(t);
    d = Math.min(d, capsule(u, v, w, [pts[i][0], pts[i][1], l], [pts[i + 1][0], pts[i + 1][1], l], r(t)));
  }
  return d;
}

function earSdf(ax: number, y: number, z: number): number {
  const [u, v, w] = earLocal(ax, y, z);
  const bound = ellipsoid(u, v, w, [0.15, 0.03, 0.03], [0.24, 0.38, 0.2]);
  if (bound > 0.12) return bound;
  const p = polygon(u, v, PLATE);
  let d = smax(p + 0.012, Math.abs(w - 0.045) - 0.02, 0.03);
  d = smin(d, polyline(u, v, w, HELIX, (t) => 0.062 + 0.012 * Math.sin(t * Math.PI), (t) => 0.03 - 0.008 * t), 0.022);
  d = smin(d, polyline(u, v, w, ANTIHELIX, () => 0.062, (t) => 0.024 + 0.008 * t), 0.03);
  // Bowl behind the plate ties the ear to the head
  d = smin(d, ellipsoid(u, v, w, [0.11, 0.02, -0.03], [0.12, 0.17, 0.1]), 0.05);
  // Lobe
  d = smin(d, ellipsoid(u, v, w, [0.095, -0.215, 0.045], [0.078, 0.078, 0.034]), 0.04);
  // Concha hollow
  d = smax(d, -ellipsoid(u, v, w, [0.095, 0.0, 0.085], [0.088, 0.115, 0.105]), 0.025);
  d = smax(d, -ellipsoid(u, v, w, [0.1, 0.15, 0.085], [0.06, 0.05, 0.05]), 0.03);
  // Tragus and antitragus guard the opening
  d = smin(d, ellipsoid(u, v, w, [0.004, -0.022, 0.055], [0.03, 0.055, 0.034]), 0.03);
  return d;
}

// ---------------------------------------------------------------- skin
/** Forward displacement of the face, as a function of the front view */
function faceRelief(ax: number, y: number): number {
  let d = 0;
  // Brow, orbit, closed eyelid
  d += 0.045 * bump(y - 0.43, 0.1) * bump(ax - 0.2, 0.26);
  d -= 0.115 * bump(ax - 0.29, 0.15) * bump(y - 0.235, 0.105);
  d += 0.075 * bump(ax - 0.31, 0.105) * bump(y - 0.215, 0.07);
  d -= 0.012 * bump(ax - 0.31, 0.11) * bump(y - 0.185 + 0.16 * (ax - 0.31) ** 2, 0.012);
  d -= 0.05 * bump(ax, 0.09) * bump(y - 0.28, 0.08);
  // Nose
  const k = clamp((0.31 - y) / 0.4, 0, 1.12);
  const nh = 0.178 * Math.pow(k, 0.95) * (1 - sstep(-0.05, -0.245, y)) + 0.03 * bump(ax, 0.075) * bump(y + 0.085, 0.075);
  const nw = 0.064 + 0.05 * k * k;
  d += nh * Math.exp(-Math.pow(ax / nw, 2.3));
  d += 0.1 * bump(ax - 0.125, 0.052) * bump(y + 0.13, 0.062);
  // Lips
  const arch = Math.exp(-Math.pow(ax / 0.25, 3));
  d += 0.075 * arch * bump(y + 0.372 - 0.02 * bump(ax - 0.06, 0.05), 0.058);
  d -= 0.012 * bump(ax, 0.026) * bump(y + 0.29, 0.06);
  d += 0.07 * Math.exp(-Math.pow(ax / 0.21, 3)) * bump(y + 0.535, 0.06);
  d -= 0.05 * Math.exp(-Math.pow(ax / 0.27, 4)) * bump(y + 0.452, 0.017);
  // Labiomental fold, chin, cheeks
  d -= 0.035 * bump(ax, 0.26) * bump(y + 0.655, 0.055);
  d += 0.055 * bump(ax, 0.2) * bump(y + 0.81, 0.1);
  d += 0.05 * bump(ax - 0.42, 0.17) * bump(y + 0.02, 0.15);
  d -= 0.03 * bump(ax - 0.36, 0.14) * bump(y + 0.4, 0.16);
  return d;
}

export function skinSdf(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  const front = sstep(0.25, 0.75, z);
  const zf = front > 0 && y < 0.8 && y > -1.1 ? z - faceRelief(ax, y) * front : z;
  let d = ellipsoid(ax, y, zf, [0, 0.48, -0.02], [0.745, 0.83, 0.955]);
  // Fuller occiput, flatter temples
  d = smin(d, ellipsoid(ax, y, zf, [0, 0.36, -0.42], [0.62, 0.6, 0.6]), 0.2);
  d = smin(d, ellipsoid(ax, y, zf, [0, -0.12, 0.42], [0.56, 0.74, 0.545]), 0.16);
  d = smin(d, ellipsoid(ax, y, zf, [0, -0.655, 0.49], [0.445, 0.33, 0.48]), 0.12);
  d = smin(d, capsule(ax, y, zf, [0.42, -0.18, 0.12], [0.385, -0.56, 0.2], 0.15, 0.14), 0.14);
  // Neck with the sternomastoid ridge and a hint of the larynx
  d = smin(d, capsule(ax * 1.06, y, z, [0, -0.35, -0.16], [0, -2.0, -0.3], 0.5, 0.52), 0.13);
  d = smin(d, capsule(ax, y, z, [0.5, -0.25, -0.16], [0.14, -1.72, 0.2], 0.09, 0.075), 0.1);
  d = smin(d, ellipsoid(ax, y, z, [0, -1.22, 0.25], [0.08, 0.13, 0.09]), 0.14);
  // Shoulders
  d = smin(d, ellipsoid(ax, y, z, [0, -2.42, -0.28], [1.9, 0.62, 0.6]), 0.4);
  if (ax > 0.4) d = smin(d, earSdf(ax, y, z), 0.035);
  // Ear canal
  d = smax(d, -capsule(ax, y, z, [0.8, -0.012, -0.045], [0.5, 0.0, 0.0], 0.036, 0.034), 0.02);
  return d;
}

// ---------------------------------------------------------------- skull
/** U curve through the tooth row or jaw, seen from above: [distance, arc length from the midline] */
function makeArch(half: number, frontZ: number, depth: number) {
  const N = 22;
  const px: number[] = [], pz: number[] = [], len: number[] = [0];
  for (let i = 0; i <= N; i++) {
    const a = ((i / N) * Math.PI) / 2;
    px.push(half * Math.pow(Math.sin(a), 0.92));
    pz.push(frontZ - depth * (1 - Math.cos(a)));
    if (i) len.push(len[i - 1] + H(px[i] - px[i - 1], pz[i] - pz[i - 1]));
  }
  return (ax: number, z: number): Vec2 => {
    let best = Infinity, at = 0;
    for (let i = 0; i < N; i++) {
      const ex = px[i + 1] - px[i], ez = pz[i + 1] - pz[i];
      const h = clamp(((ax - px[i]) * ex + (z - pz[i]) * ez) / (ex * ex + ez * ez), 0, 1);
      const d = H(ax - px[i] - ex * h, z - pz[i] - ez * h);
      if (d < best) {
        best = d;
        at = len[i] + (len[i + 1] - len[i]) * h;
      }
    }
    return [best, at];
  };
}
const UPPER_ARCH = makeArch(0.265, 0.872, 0.42);
const LOWER_ARCH = makeArch(0.258, 0.855, 0.4);
const JAW_ARCH = makeArch(0.405, 0.862, 0.74);

/** One row of separate teeth. `gum` is the root line, `tip` the biting edge. */
function teeth([dist, s]: Vec2, y: number, gum: number, tip: number, width: number): number {
  const dir = Math.sign(tip - gum);
  const cell = s / width;
  const q = (cell - Math.floor(cell) - 0.5) * width; // across one tooth
  const molar = sstep(0.27, 0.36, s);
  const h = (y - gum) * dir;
  const len = Math.abs(tip - gum) * (1 - 0.12 * molar);
  const taper = 0.5 * width - 0.0045 - 0.016 * sstep(0.05, 0, h) ;
  const thick = 0.034 + 0.02 * molar - 0.018 * sstep(0.03, len, h) * (1 - molar);
  const box = smax(smax(Math.abs(q) - taper, dist - thick, 0.022), Math.abs(h - len / 2) - len / 2, 0.022);
  // Alveolar bone with the faint swelling of each root
  const root = smax(dist - 0.05 + 0.012 * Math.abs(q / width) * 2, Math.abs(h + 0.045) - 0.06, 0.04);
  return smin(box, root, 0.012);
}

export const BRAINCASE: { c: Vec3; r: Vec3 } = { c: [0, 0.5, -0.03], r: [0.625, 0.7, 0.84] };

export function skullSdf(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  let d = ellipsoid(ax, y, z, [0, 0.48, -0.02], [0.685, 0.765, 0.89]);
  d = smin(d, ellipsoid(ax, y, z, [0, 0.36, -0.42], [0.56, 0.54, 0.54]), 0.18);
  // Skull base rises toward the front
  d = smax(d, -(y + 0.2 - 0.1 * z), 0.12);
  // Frontal bone and brow ridge
  d = smin(d, capsule(ax, y, z, [0.0, 0.4, 0.84], [0.42, 0.42, 0.66], 0.075, 0.06), 0.1);
  // Maxilla, nasal bones, cheekbones and arch
  d = smin(d, ellipsoid(ax, y, z, [0, -0.1, 0.54], [0.33, 0.34, 0.35]), 0.09);
  d = smin(d, capsule(ax, y, z, [0, 0.32, 0.86], [0, 0.1, 0.97], 0.05, 0.035), 0.05);
  d = smin(d, ellipsoid(ax, y, z, [0.375, 0.0, 0.6], [0.115, 0.11, 0.14]), 0.07);
  d = smin(d, capsule(ax, y, z, [0.42, 0.36, 0.6], [0.425, 0.06, 0.57], 0.045, 0.05), 0.05);
  d = smin(d, capsule(ax, y, z, [0.43, 0.0, 0.54], [0.53, 0.01, 0.34], 0.045, 0.032), 0.04);
  d = smin(d, capsule(ax, y, z, [0.53, 0.01, 0.34], [0.55, 0.03, 0.08], 0.032, 0.042), 0.04);
  // Mastoid
  d = smin(d, ellipsoid(ax, y, z, [0.45, -0.17, -0.13], [0.095, 0.17, 0.11]), 0.08);
  // Upper tooth row
  if (y < -0.12 && y > -0.56) d = smin(d, teeth(UPPER_ARCH(ax, z), y, -0.33, -0.45, 0.077), 0.02);
  // Orbits, nasal opening, temporal fossa
  d = smax(d, -ellipsoid(ax, y + 0.1 * (ax - 0.28), z, [0.275, 0.215, 0.84], [0.152, 0.138, 0.36]), 0.05);
  d = smax(d, -ellipsoid(ax, y, z, [0.03, -0.07, 0.94], [0.075, 0.13, 0.24]), 0.04);
  d = smax(d, -ellipsoid(ax, y, z, [0.7, 0.16, 0.42], [0.15, 0.26, 0.2]), 0.12);
  // Palate / airway hollow behind the teeth
  d = smax(d, -ellipsoid(ax, y, z, [0, -0.4, 0.42], [0.21, 0.13, 0.42]), 0.05);
  // Braincase cavity, so a cut shows real bone thickness
  const { c, r } = BRAINCASE;
  let cav = ellipsoid(ax, y, z, c, r);
  cav = smin(cav, ellipsoid(ax, y, z, [0, 0.36, -0.42], [0.5, 0.48, 0.48]), 0.18);
  cav = smax(cav, -(y - 0.0 - 0.36 * sstep(0.1, 0.6, z)), 0.1);
  d = smax(d, -cav, 0.03);
  // Bony ear canal
  d = smax(d, -capsule(ax, y, z, [0.8, 0, 0], [0.42, 0, 0], 0.042), 0.02);
  return d;
}

const JAW = spline2(
  [[0.86, -0.55], [0.885, -0.66], [0.925, -0.75], [0.89, -0.832], [0.77, -0.842], [0.5, -0.765], [0.24, -0.655], [0.1, -0.565], [0.045, -0.42], [0.05, -0.2], [0.035, -0.055], [0.1, -0.03], [0.15, -0.1], [0.2, -0.17], [0.27, -0.07], [0.32, -0.09], [0.345, -0.28], [0.42, -0.5], [0.62, -0.56]],
  4,
  true
);
export function jawSdf(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  const side = polygon(z, y, JAW);
  // The body of the jaw follows the arch, then the ramus flares out to the joint
  const arch = JAW_ARCH(ax, z)[0];
  const ramus = Math.abs(ax - 0.405 - 0.085 * sstep(-0.62, 0, y)) + 5 * Math.max(0, z - 0.3) ** 2;
  const wall = smin(arch, ramus, 0.1) + 0.012;
  let d = smax(side, wall - (0.042 + 0.026 * sstep(0.6, 0.9, z)), 0.05);
  if (y > -0.72 && y < -0.38) d = smin(d, teeth(LOWER_ARCH(ax, z), y, -0.57, -0.462, 0.07), 0.025);
  // Joint
  return smin(d, ellipsoid(ax, y, z, [0.49, -0.05, 0.075], [0.085, 0.045, 0.05]), 0.03);
}

// ---------------------------------------------------------------- cached meshes
const cache = new Map<string, Solid>();
const once = (key: string, make: () => Solid) => {
  let m = cache.get(key);
  if (!m) cache.set(key, (m = make()));
  return m;
};
export const getSkin = () => once('skin', () => meshSdf(skinSdf, [-1.2, -2.05, -1.15], [1.2, 1.4, 1.35], 0.0145, 2.6));
export const getSkull = () => once('skull', () => meshSdf(skullSdf, [-0.78, -0.55, -1.05], [0.78, 1.35, 1.08], 0.0145));
export const getJaw = () => once('jaw', () => meshSdf(jawSdf, [-0.7, -1.02, -0.05], [0.7, 0.05, 1.08], 0.0125));
