import * as THREE from 'three';
import { mulberry } from '../cable3d/geometry';
import { DIM } from './geometry';

type P2 = [number, number];
/** Clip a convex polygon to the half plane closer to `a` than to `b` */
function clip(poly: P2[], a: P2, b: P2): P2[] {
  const m: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const n: P2 = [b[0] - a[0], b[1] - a[1]];
  const side = (p: P2) => (p[0] - m[0]) * n[0] + (p[1] - m[1]) * n[1];
  const out: P2[] = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const [sp, sq] = [side(p), side(q)];
    if (sp <= 0) out.push(p);
    if (sp < 0 !== sq < 0) {
      const t = sp / (sp - sq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  });
  return out;
}

/**
 * Radial Voronoi fracture of the pane around `impact`: fine dice at the strike, long radial slivers further
 * out, plus loose tempered-glass crumbs that only exist once the pane has burst. All motion happens in the
 * vertex shader from these static attributes, so any frame can be rendered on its own.
 * `bold` breaks the pane into fewer, larger shards that still read at thumbnail size.
 */
export function shatteredPane(impact: P2, bold = false, seed = 23): THREE.BufferGeometry {
  const rnd = mulberry(seed);
  const [W, H] = DIM.pane;
  const T = DIM.paneT / 2;
  const sites: P2[] = [];
  // Sites share a set of spokes, so the cell walls line up into long radial cracks joined by short arcs
  for (let k = 0; k < (bold ? 7 : 17); k++) {
    const r = bold ? 0.13 * Math.pow(1.5, k) : 0.035 * Math.pow(1.275, k);
    const n = bold ? (k < 2 ? 6 : 13) : k < 3 ? 7 : k < 8 ? 15 : 30;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.24 * (rnd() - 0.5)) / n) * Math.PI * 2 + 0.13 * Math.sin(i * 2.4) + 0.05 * Math.sin(k * 1.9 + i);
      const rr = r * (0.9 + 0.22 * rnd());
      const p: P2 = [impact[0] + rr * Math.cos(a), impact[1] + rr * Math.sin(a)];
      if (Math.abs(p[0]) < W && Math.abs(p[1]) < H) sites.push(p);
    }
  }
  const pos: number[] = [];
  const nor: number[] = [];
  const cen: number[] = [];
  const rand: number[] = [];
  const edge: number[] = [];
  const kind: number[] = [];
  const put = (p: number[], n: number[], c: number[], s: number[], e: number, k: number) => {
    pos.push(...p); nor.push(...n); cen.push(...c); rand.push(...s); edge.push(e); kind.push(k);
  };
  sites.forEach((s, i) => {
    let poly: P2[] = [[-W, -H], [W, -H], [W, H], [-W, H]];
    sites.forEach((o, j) => { if (j !== i && poly.length) poly = clip(poly, s, o); });
    if (poly.length < 3) return;
    const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length;
    const cy = poly.reduce((a, p) => a + p[1], 0) / poly.length;
    const c = [cx, cy, 0];
    const r4 = [rnd(), rnd(), rnd(), rnd()];
    poly.forEach((p, k) => {
      const q = poly[(k + 1) % poly.length];
      const [ex, ey] = [q[0] - p[0], q[1] - p[1]];
      const L = Math.hypot(ex, ey);
      if (L < 1e-5) return;
      const n = [ey / L, -ex / L, 0];
      const inr = Math.abs((cx - p[0]) * n[0] + (cy - p[1]) * n[1]);
      for (const z of [1, -1]) {
        const tri = z > 0 ? [[cx, cy, inr], [p[0], p[1], 0], [q[0], q[1], 0]] : [[cx, cy, inr], [q[0], q[1], 0], [p[0], p[1], 0]];
        tri.forEach((v) => put([v[0], v[1], z * T], [0, 0, z], c, r4, v[2], 0));
      }
      const quad = [[p, -T], [q, -T], [q, T], [p, -T], [q, T], [p, T]] as [P2, number][];
      // Pane perimeter edges stay visible while whole, fracture walls only after the burst
      const rim = (v: P2) => Math.abs(Math.abs(v[0]) - W) < 1e-4 || Math.abs(Math.abs(v[1]) - H) < 1e-4;
      const outer = rim(p) && rim(q) && (Math.abs(ex) < 1e-4 || Math.abs(ey) < 1e-4);
      quad.forEach(([v, z]) => put([v[0], v[1], z], n, c, r4, 0.5 + z / T / 2, outer ? 1 : 2));
    });
  });
  // Crumbs
  const cube = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
  const cp = cube.attributes.position.array;
  const cn = cube.attributes.normal.array;
  for (let i = 0; i < (bold ? 170 : 620); i++) {
    const a = rnd() * 6.28;
    const r = 0.06 + 1.1 * Math.pow(rnd(), 0.8);
    const x = Math.max(-W, Math.min(W, impact[0] + r * Math.cos(a)));
    const y = Math.max(-H, Math.min(H, impact[1] + r * Math.sin(a)));
    const s = 0.012 + 0.03 * rnd() * rnd();
    const c = [x, y, 0];
    const r4 = [rnd(), rnd(), rnd(), rnd()];
    for (let v = 0; v < cp.length / 3; v++)
      put([x + cp[v * 3] * s, y + cp[v * 3 + 1] * s * (0.6 + r4[0]), cp[v * 3 + 2] * s * 1.3], [cn[v * 3], cn[v * 3 + 1], cn[v * 3 + 2]], c, r4, 0.5, 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aCenter', new THREE.Float32BufferAttribute(cen, 3));
  g.setAttribute('aRand', new THREE.Float32BufferAttribute(rand, 4));
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1));
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
  return g;
}
