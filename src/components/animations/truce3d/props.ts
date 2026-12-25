/** The three gifts of the football vignette: laced leather ball, brass chocolate tin, storm lantern */
import * as THREE from 'three';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { mulberry } from '../cable3d/geometry';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { at, Builder, KIND, tube } from './build';

export const BALL_R = 0.112;

/** Distance to the nearest seam of an eighteen panel ball (mirrors `seams` in shaders.ts) */
function seam(x: number, y: number, z: number): number {
  const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
  let u: number, v: number;
  if (ax >= ay && ax >= az) { u = y / ax; v = z / ax; }
  else if (ay >= az) { u = z / ay; v = x / ay; }
  else { u = x / az; v = y / az; }
  u = Math.atan(u) * 1.27324;
  v = Math.atan(v) * 1.27324;
  return Math.min(Math.abs(Math.abs(u) - 1 / 3), 1 - Math.abs(u), 1 - Math.abs(v));
}

export function buildBall(): THREE.BufferGeometry {
  const b = new Builder();
  const rad = (d: THREE.Vector3) => {
    const s = seam(d.x, d.y, d.z);
    const lump = 0.006 * Math.sin(d.x * 5 + 1) * Math.cos(d.z * 4) + 0.004 * Math.sin(d.y * 9 + d.x * 6);
    return BALL_R * (1 + lump + 0.026 * (1 - Math.exp(-s * 11)) - 0.024);
  };
  const g = new THREE.BoxGeometry(2, 2, 2, 84, 84, 84);
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const d = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), a = new THREE.Vector3(), c = new THREE.Vector3();
  const e = 0.006;
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i);
    d.set(Math.tan(d.x * 0.7854), Math.tan(d.y * 0.7854), Math.tan(d.z * 0.7854)).normalize();
    t1.set(d.y, d.z, d.x).cross(d).normalize();
    t2.crossVectors(d, t1);
    const r = rad(d);
    a.copy(d).addScaledVector(t1, e).normalize();
    c.copy(d).addScaledVector(t2, e).normalize();
    const da = (rad(a) - r) / (e * BALL_R), dc = (rad(c) - r) / (e * BALL_R);
    p.setXYZ(i, d.x * r, d.y * r, d.z * r);
    a.copy(d).addScaledVector(t1, -da).addScaledVector(t2, -dc).normalize();
    n.setXYZ(i, a.x, a.y, a.z);
  }
  b.push(g, { col: '#6b3f1e', kind: KIND.leather, snow: 0.22, gloss: 0.3, seed: 0.4 });
  // Rawhide lacing over the slit in the middle strip of the +z face
  const on = (x: number, y: number, lift: number): Vec3 => {
    const v = new THREE.Vector3(x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y)));
    return v.multiplyScalar(BALL_R * (1.0 + lift)).toArray() as Vec3;
  };
  const lace = { col: '#b79a6c', kind: KIND.burlap, snow: 0.1 };
  b.push(tube(Array.from({ length: 15 }, (_, i) => on(0.004 * Math.sin(i * 2), -0.4 + 0.8 * (i / 14), 0.002)), 0.0026, 6), { col: '#1a0f08', kind: KIND.leather });
  for (let i = 0; i < 7; i++) {
    const y = -0.34 + (0.68 * i) / 6;
    b.push(tube(Array.from({ length: 11 }, (_, k) => on(-0.13 + 0.26 * (k / 10), y + 0.018 * Math.sin(i * 2.4) * (k / 10 - 0.5), 0.012 + 0.018 * Math.sin((k / 10) * Math.PI))), 0.0036, 7), lace);
    if (i < 6) b.push(tube(Array.from({ length: 9 }, (_, k) => on((i % 2 ? 1 : -1) * (0.128 - 0.004 * k), y + (0.113 * k) / 8, 0.014)), 0.003, 6), lace);
  }
  b.push(tube(Array.from({ length: 12 }, (_, k) => on(0.13 + 0.012 * k, 0.34 + 0.05 * Math.sin(k * 0.5), 0.018 + 0.006 * Math.sin(k))), (u) => 0.0034 * (1 - 0.4 * u), 6), lace);
  return b.build();
}

/** Hinged brass tin, lid leaning open, scored chocolate inside half wrapped in foil. Sits on y = 0. */
export function buildTin(): THREE.BufferGeometry {
  const b = new Builder();
  const W = 0.19, D = 0.125, H = 0.042;
  const brass = { col: '#c9a552', kind: KIND.brass, snow: 0.35, gloss: 0.8 };
  const box = (w: number, h: number, d: number, r = 0.004) => new RoundedBoxGeometry(w, h, d, 3, r);
  b.push(box(W, 0.004, D, 0.0018), brass, at([0, 0.003, 0]));
  for (const s of [-1, 1]) {
    b.push(box(W, H, 0.0035, 0.0015), brass, at([0, H / 2, (s * D) / 2]));
    b.push(box(0.0035, H, D, 0.0015), brass, at([(s * W) / 2, H / 2, 0]));
  }
  const rim: Vec3[] = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const q = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.16);
    rim.push([q(Math.cos(a)) * (W / 2), H, q(Math.sin(a)) * (D / 2)]);
  }
  b.push(tube(rim, 0.0028, 7), brass);
  // Lid with an embossed border, laurel oval and star
  const lid = at([0, H + 0.002, -D / 2 - 0.002], [-1.15, 0, 0]);
  const L = (m: THREE.Matrix4) => lid.clone().multiply(m);
  b.push(box(W + 0.006, 0.01, D + 0.006, 0.004), brass, L(at([0, 0.004, D / 2])));
  const ringOn = (rx: number, rz: number, r: number, e: number) => {
    const pts: Vec3[] = [];
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const q = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
      pts.push([q(Math.cos(a)) * rx, -0.0015, D / 2 + q(Math.sin(a)) * rz]);
    }
    b.push(tube(pts, r, 6), brass, lid);
  };
  ringOn(W * 0.45, D * 0.43, 0.0016, 0.18);
  ringOn(W * 0.41, D * 0.38, 0.0009, 0.18);
  ringOn(W * 0.17, D * 0.29, 0.0014, 1);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    b.push(new THREE.SphereGeometry(1, 8, 6), brass, L(at([Math.cos(a) * W * 0.205, -0.0012, D / 2 + Math.sin(a) * D * 0.34], [0, -a + 0.9, 0], [0.0068, 0.0016, 0.0028])));
  }
  for (let i = 0; i < 5; i++) b.push(new THREE.ConeGeometry(0.0055, 0.018, 4), brass, L(at([Math.sin(i * 1.2566) * 0.008, -0.001, D / 2 + Math.cos(i * 1.2566) * 0.008], [Math.PI / 2, 0, -i * 1.2566], [1, 1, 0.25])));
  // Two scored bars, one resting across the other
  const bar = (m: THREE.Matrix4, nx: number, nz: number) => {
    const s = 0.0255;
    b.push(box(nx * s, 0.007, nz * s, 0.002), { col: '#3b1d0d', kind: KIND.cocoa, snow: 0.05, gloss: 0.12 }, m);
    for (let i = 0; i < nx; i++)
      for (let k = 0; k < nz; k++) {
        const g = new THREE.CylinderGeometry(0.0128, 0.0166, 0.006, 4, 1).rotateY(Math.PI / 4);
        b.push(g.toNonIndexed(), { col: '#4a2511', kind: KIND.cocoa, snow: 0, gloss: 0.12 }, m.clone().multiply(at([(i - (nx - 1) / 2) * s, 0.0062, (k - (nz - 1) / 2) * s])));
      }
  };
  bar(at([-0.022, 0.03, 0.004], [0.02, 0.06, 0.04]), 5, 4);
  bar(at([0.045, 0.047, 0.012], [0.05, -0.32, -0.16]), 3, 3);
  const rnd = mulberry(5);
  // Crinkled silver foil peeled back at one end
  const foil = new THREE.PlaneGeometry(0.075, 0.105, 18, 22);
  const p = foil.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.006 * (rnd() - 0.5) + 0.022 * Math.pow(Math.max(0, p.getX(i) / 0.0375), 2));
  foil.computeVertexNormals();
  b.push(foil, { col: '#c3c8d0', kind: KIND.brass, snow: 0.1, gloss: 0.9 }, at([0.072, 0.05, 0.0], [-Math.PI / 2, 0, 0.25]));
  return b.build();
}

export const LANTERN_FLAME: Vec3 = [0, 0.135, 0];

/** Tubular storm lantern standing on y = 0. The glass is separate so it can be drawn additively. */
export function buildLantern(): { frame: THREE.BufferGeometry; glass: THREE.BufferGeometry } {
  const b = new Builder();
  const iron = { col: '#4b4a46', kind: KIND.brass, snow: 0.7, gloss: 0.5 };
  const lathe = (pts: [number, number][]) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 40);
  b.push(lathe([[0, 0], [0.078, 0], [0.083, 0.008], [0.083, 0.05], [0.074, 0.062], [0.045, 0.072], [0.042, 0.088], [0.05, 0.092], [0.05, 0.1], [0.02, 0.112], [0.0, 0.112]]), iron);
  b.push(lathe([[0.036, 0.252], [0.052, 0.256], [0.055, 0.27], [0.044, 0.285], [0.034, 0.3], [0.034, 0.318], [0.052, 0.324], [0.05, 0.334], [0.02, 0.35], [0, 0.352]]), iron);
  for (const s of [-1, 1]) {
    const side: Vec3[] = [];
    for (let i = 0; i <= 26; i++) {
      const u = i / 26;
      side.push([s * (0.05 + 0.052 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.02)), 0.5)), 0.045 + 0.262 * u, 0]);
    }
    b.push(tube(side, 0.0085, 10), iron);
  }
  // Wire guards crossing the globe, then the bail handle
  for (const y of [0.145, 0.205]) {
    const pts: Vec3[] = [];
    for (let i = 0; i <= 40; i++) pts.push([Math.cos((i / 40) * 6.2832) * 0.064, y + 0.01 * Math.sin((i / 40) * 12.566), Math.sin((i / 40) * 6.2832) * 0.064]);
    b.push(tube(pts, 0.0018, 6), iron);
  }
  const bail: Vec3[] = [];
  for (let i = 0; i <= 30; i++) {
    const a = (i / 30) * Math.PI;
    bail.push([Math.cos(a) * 0.1, 0.29 + Math.sin(a) * 0.115, -0.025 * Math.sin(a)]);
  }
  b.push(tube(bail, 0.0026, 7), iron);
  const glass = lathe([[0.043, 0.1], [0.056, 0.125], [0.061, 0.155], [0.058, 0.19], [0.046, 0.225], [0.037, 0.254]]);
  return { frame: b.build(), glass };
}
