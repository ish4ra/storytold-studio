/**
 * Two neural networks inside the same cortex. Both carry a signal from the same entry to the same target: the young one almost
 * straight, the older one through a labyrinth. `aWire.x` is the true distance travelled from the entry, so one speed is enough
 * to make the older signal arrive later.
 */
import * as THREE from 'three';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { mulberry } from '../cable3d/geometry';
import { hemisphereSdf } from '../halfbrain3d/cortex';

export interface Net {
  geo: THREE.BufferGeometry;
  /** Length of the route from entry to target */
  route: number;
  /** End points: place, distance from the entry, size */
  nodes: { p: Vec3; s: number; r: number }[];
  /** Point on the main route at a distance */
  at: (s: number) => Vec3;
  /** Longest distance anywhere in the network */
  far: number;
}
/** The hemisphere that faces the lens is the one at x < 0 */
const SIDE = -1;
const room = (p: THREE.Vector3) => hemisphereSdf(Math.abs(p.x), p.y, p.z);
/** Pull a point back until it sits inside the cortex by `margin` */
const keep = (p: THREE.Vector3, margin: number): THREE.Vector3 => {
  const c = new THREE.Vector3(SIDE * 0.28, 0.06, 0);
  for (let i = 0; i < 40 && room(p) > -margin; i++) p.lerp(c, 0.07);
  return p;
};
const zy = (z: number, y: number, x = 0.30) => new THREE.Vector3(SIDE * x, y, z);

function wire(curve: THREE.Curve<THREE.Vector3>, r0: number, r1: number, s0: number, hero: boolean, radial: number): { geo: THREE.BufferGeometry; len: number } {
  curve.arcLengthDivisions = 400;
  const len = curve.getLength(), segs = Math.max(8, Math.round(len * (hero ? 60 : 34)));
  const g = new THREE.TubeGeometry(curve, segs, 1, radial, false), pos = g.getAttribute('position') as THREE.BufferAttribute, nor = g.getAttribute('normal') as THREE.BufferAttribute;
  const w = new Float32Array(pos.count * 2);
  for (let i = 0; i <= segs; i++) {
    const u = i / segs, c = curve.getPointAt(u), r = r0 + (r1 - r0) * u;
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      pos.setXYZ(k, c.x + nor.getX(k) * r, c.y + nor.getY(k) * r, c.z + nor.getZ(k) * r);
      w[k * 2] = s0 + u * len;
      w[k * 2 + 1] = hero ? 1 : 0;
    }
  }
  g.setAttribute('aWire', new THREE.BufferAttribute(w, 2));
  return { geo: g, len };
}
function join(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], w: number[] = [], idx: number[] = [];
  for (const g of parts) {
    const o = pos.length / 3;
    for (const v of (g.getAttribute('position') as THREE.BufferAttribute).array) pos.push(v);
    for (const v of (g.getAttribute('normal') as THREE.BufferAttribute).array) nor.push(v);
    for (const v of (g.getAttribute('aWire') as THREE.BufferAttribute).array) w.push(v);
    for (const v of g.index!.array) idx.push(v + o);
    g.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aWire', new THREE.Float32BufferAttribute(w, 2));
  g.setIndex(idx);
  return g;
}

interface Spec {
  route: THREE.Vector3[];
  width: [number, number];
  /** Generations of branches: how many, how long, how winding, how thick */
  twigs: { n: number; len: [number, number]; turn: number; r: number; lean?: number }[];
  seed: number;
}
function grow({ route, width, twigs, seed }: Spec): Net {
  const rnd = mulberry(seed), parts: THREE.BufferGeometry[] = [], nodes: Net['nodes'] = [];
  const main = new THREE.CatmullRomCurve3(route.map((p) => keep(p.clone(), 0.05)), false, 'centripetal');
  const hero = wire(main, width[0], width[1], 0, true, 18);
  parts.push(hero.geo);
  let parents: { c: THREE.Curve<THREE.Vector3>; s0: number; len: number }[] = [{ c: main, s0: 0, len: hero.len }], far = hero.len;
  for (const u of [0, 1]) {
    const e = main.getPointAt(u);
    nodes.push({ p: [e.x, e.y, e.z], s: u * hero.len, r: 1.7 });
  }
  twigs.forEach((g, gi) => {
    const next: typeof parents = [], total = parents.reduce((n, p) => n + p.len, 0);
    for (let i = 0; i < g.n; i++) {
      // Spread the branch points evenly along everything grown so far
      let at = ((i + 0.2 + 0.6 * rnd()) / g.n) * total, k = 0;
      while (k < parents.length - 1 && at > parents[k].len) at -= parents[k++].len;
      const par = parents[k], u = Math.min(0.97, Math.max(0.03, at / par.len)), start = par.c.getPointAt(u), tan = par.c.getTangentAt(u);
      const dir = new THREE.Vector3((rnd() - 0.5) * 0.9, tan.z, -tan.y).multiplyScalar(i % 2 ? 1 : -1).addScaledVector(tan, (g.lean ?? 0.35) * (0.4 + 1.2 * rnd())).normalize();
      const L = g.len[0] + (g.len[1] - g.len[0]) * rnd(), steps = Math.max(3, Math.round(L / 0.11)), pts = [start.clone()], p = start.clone();
      let bend = (rnd() - 0.5) * 2 * g.turn;
      for (let j = 0; j < steps; j++) {
        if (rnd() < 0.35) bend = (rnd() - 0.5) * 2 * g.turn;
        dir.applyAxisAngle(new THREE.Vector3(1, 0, 0), bend);
        dir.x = dir.x * 0.8 + (rnd() - 0.5) * 0.25 - (Math.abs(p.x) - 0.30) * SIDE * 0.6;
        dir.normalize();
        p.addScaledVector(dir, L / steps);
        // At the wall of the cortex the branch turns along it instead of leaving
        if (room(p) > -0.05) {
          keep(p, 0.055);
          dir.applyAxisAngle(new THREE.Vector3(1, 0, 0), 1.4 * Math.sign(bend || 1));
        }
        if (p.distanceTo(pts[pts.length - 1]) > 0.02) pts.push(p.clone());
      }
      if (pts.length < 3) continue;
      const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), s0 = par.s0 + u * par.len, w = wire(c, g.r, g.r * 0.45, s0, false, 10);
      parts.push(w.geo);
      far = Math.max(far, s0 + w.len);
      next.push({ c, s0, len: w.len });
      const e = pts[pts.length - 1];
      nodes.push({ p: [e.x, e.y, e.z], s: s0 + w.len, r: gi ? 0.75 : 1 });
    }
    parents = next;
  });
  const at = (s: number): Vec3 => {
    const p = main.getPointAt(Math.min(1, Math.max(0, s / hero.len)));
    return [p.x, p.y, p.z];
  };
  return { geo: join(parts), route: hero.len, nodes, at, far };
}

let young: Net | null = null, older: Net | null = null;
/** Short and thick, a dozen direct branches */
export const youngNet = (): Net => (young ??= grow({
  route: [zy(0.70, 0.02), zy(0.35, 0.16), zy(0.0, 0.20), zy(-0.35, 0.16), zy(-0.68, 0.06)],
  width: [0.034, 0.030],
  twigs: [{ n: 13, len: [0.26, 0.52], turn: 0.30, r: 0.020, lean: 1.0 }, { n: 12, len: [0.10, 0.22], turn: 0.30, r: 0.012, lean: 0.9 }],
  seed: 11,
}));
/** The same two ends, joined the long way round */
export const olderNet = (): Net => (older ??= grow({
  route: [zy(0.70, 0.02), zy(0.62, 0.28), zy(0.38, 0.46), zy(0.20, 0.34), zy(0.36, 0.12), zy(0.44, -0.10), zy(0.20, -0.22), zy(0.04, -0.04), zy(0.10, 0.22), zy(0.0, 0.48), zy(-0.24, 0.50), zy(-0.26, 0.26), zy(-0.14, 0.04), zy(-0.24, -0.16), zy(-0.46, -0.10), zy(-0.44, 0.14), zy(-0.52, 0.34), zy(-0.70, 0.24), zy(-0.68, 0.06)],
  width: [0.024, 0.022],
  twigs: [{ n: 34, len: [0.28, 0.60], turn: 0.62, r: 0.0125 }, { n: 52, len: [0.16, 0.34], turn: 0.7, r: 0.0075 }],
  seed: 47,
}));
