/**
 * Card-model props for the documentary sets: walls, roofs, trees, a truck, the KivuWatt barge. Every face knows its distance to its
 * own edges in world units (`aE` = left, right, bottom, top), so the shader can ink crisp outlines and patterns at any zoom.
 */
import * as THREE from 'three';
import { lin } from '../cable3d/shaders';
import { mix, rnd } from './terrain';
import type { Hut } from './sets';

/** Surface pattern painted by CARD_FRAG */
export const KIND = { plain: 0, sheet: 1, brick: 2, glass: 3, plank: 4 } as const;
type V = [number, number, number];
const FAR = 9;
const col = (hex: string, g = 1): V => lin(hex, g).toArray() as V;
export const INKS = {
  clay: col('#8A6A52'), clay2: col('#7C6656'), plaster: col('#B7A892'), tin: col('#8F8A84'), rust: col('#7A4B38'), wood: col('#4A3A30'), dark: col('#1C1714'),
  leaf: col('#4A4C38'), leaf2: col('#5C5A42'), bone: col('#D9D0C1'), steel: col('#77726C'), tyre: col('#171412'), paint: col('#8C8273'), crimson: col('#9E1D1D'),
};

export class Card {
  private pos: number[] = [];
  private nor: number[] = [];
  private tint: number[] = [];
  private edge: number[] = [];
  private kind: number[] = [];
  private m = new THREE.Matrix4();
  private nm = new THREE.Matrix3();

  /** Local frame for the parts that follow */
  at(x: number, y: number, z: number, turn = 0, tilt = 0): this {
    this.m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, turn, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
    this.nm.setFromMatrix4(this.m);
    return this;
  }
  private put(p: V, n: THREE.Vector3, c: V, e: [number, number, number, number], k: number): void {
    const q = new THREE.Vector3(...p).applyMatrix4(this.m), w = n.clone().applyMatrix3(this.nm).normalize();
    this.pos.push(q.x, q.y, q.z);
    this.nor.push(w.x, w.y, w.z);
    this.tint.push(...c);
    this.edge.push(...e);
    this.kind.push(k);
  }
  /** Four corners, counter-clockwise from outside: bottom left, bottom right, top right, top left */
  quad(a: V, b: V, c: V, d: V, ink: V, k: number = KIND.plain): this {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), D = new THREE.Vector3(...d);
    const n = B.clone().sub(A).cross(D.clone().sub(A)).normalize(), w = A.distanceTo(B), h = A.distanceTo(D);
    const E: [number, number, number, number][] = [[0, w, 0, h], [w, 0, 0, h], [w, 0, h, 0], [0, w, h, 0]];
    [[a, 0], [b, 1], [c, 2], [a, 0], [c, 2], [d, 3]].forEach(([p, i]) => this.put(p as V, n, ink, E[i as number], k));
    return this;
  }
  tri(a: V, b: V, c: V, ink: V): this {
    const n = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).cross(new THREE.Vector3(...c).sub(new THREE.Vector3(...a))).normalize();
    [a, b, c].forEach((p) => this.put(p, n, ink, [FAR, FAR, FAR, FAR], 0));
    return this;
  }
  /** Box centred on x and z, standing on y0 */
  box(x: number, y0: number, z: number, w: number, h: number, d: number, ink: V, k: number = KIND.plain, top: V = ink): this {
    const l = x - w / 2, r = x + w / 2, b = z - d / 2, f = z + d / 2, y1 = y0 + h;
    this.quad([l, y0, f], [r, y0, f], [r, y1, f], [l, y1, f], ink, k).quad([r, y0, b], [l, y0, b], [l, y1, b], [r, y1, b], ink, k);
    this.quad([r, y0, f], [r, y0, b], [r, y1, b], [r, y1, f], ink, k).quad([l, y0, b], [l, y0, f], [l, y1, f], [l, y1, b], ink, k);
    return this.quad([l, y1, f], [r, y1, f], [r, y1, b], [l, y1, b], top).quad([l, y0, b], [r, y0, b], [r, y0, f], [l, y0, f], ink);
  }
  /** Upright cylinder or cone frustum */
  drum(x: number, y0: number, z: number, r0: number, r1: number, h: number, ink: V, seg = 24): this {
    const P = (i: number, r: number, y: number): V => [x + Math.cos((i / seg) * 6.28319) * r, y, z - Math.sin((i / seg) * 6.28319) * r];
    for (let i = 0; i < seg; i++) {
      const a = P(i, r0, y0), b = P(i + 1, r0, y0), c = P(i + 1, r1, y0 + h), d = P(i, r1, y0 + h);
      const N = (j: number) => new THREE.Vector3(Math.cos((j / seg) * 6.28319), (r0 - r1) / h, -Math.sin((j / seg) * 6.28319)).normalize();
      [[a, i, 0], [b, i + 1, 0], [c, i + 1, 1], [a, i, 0], [c, i + 1, 1], [d, i, 1]].forEach(([p, j, t]) => this.put(p as V, N(j as number), ink, [FAR, FAR, (t as number) * h, (1 - (t as number)) * h], 0));
      for (const [y, r, s] of [[y0 + h, r1, 1], [y0, r0, -1]]) {
        const n = new THREE.Vector3(0, s, 0);
        const q = [P(i, r, y), P(i + 1, r, y)];
        if (s < 0) q.reverse();
        this.put([x, y, z], n, ink, [FAR, FAR, r, FAR], 0);
        q.forEach((p) => this.put(p, n, ink, [FAR, FAR, 0, FAR], 0));
      }
    }
    return this;
  }
  /** Side profile (x forward, y up) pushed out along z, with softly bevelled edges */
  profile(pts: [number, number][], z: number, depth: number, ink: V, bevel = 0.03): this {
    const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 12 });
    const p = g.toNonIndexed().getAttribute('position'), n = g.toNonIndexed().getAttribute('normal');
    for (let i = 0; i < p.count; i++) this.put([p.getX(i), p.getY(i), p.getZ(i) + z - depth / 2 + bevel], new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i)), ink, [FAR, FAR, FAR, FAR], 0);
    return this;
  }
  /** Copy a finished prop in, moved and scaled */
  add(g: THREE.BufferGeometry, x: number, y: number, z: number, s: number): this {
    const a = (k: string) => g.getAttribute(k), p = a('position'), n = a('normal'), c = a('aTint'), e = a('aE'), k = a('aKind');
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i) * s + x, p.getY(i) * s + y, p.getZ(i) * s + z);
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      this.tint.push(c.getX(i), c.getY(i), c.getZ(i));
      this.edge.push(e.getX(i) * s, e.getY(i) * s, e.getZ(i) * s, e.getW(i) * s);
      this.kind.push(k.getX(i));
    }
    return this;
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aTint', new THREE.Float32BufferAttribute(this.tint, 3));
    g.setAttribute('aE', new THREE.Float32BufferAttribute(this.edge, 4));
    g.setAttribute('aKind', new THREE.Float32BufferAttribute(this.kind, 1));
    return g;
  }

  // -------------------------------------------------------------- Subum
  /** Mud brick house with a pitched tin roof. Its front, with the door and one window, faces the road. */
  hut({ x, z, turn, w, l, h }: Hut, y: number, i: number): this {
    // Front looks towards x = 0
    this.at(x, y, z, turn + (x > 0 ? -Math.PI / 2 : Math.PI / 2));
    const W = l / 2, D = w / 2, wall = i % 3 === 1 ? INKS.plaster : i % 3 === 2 ? INKS.clay2 : INKS.clay, k = i % 3 === 1 ? KIND.plain : KIND.brick;
    const door = -0.42 * W, dw = 0.27, dh = 1.08;
    this.box(0, -0.1, 0, l + 0.24, 0.2, w + 0.3, INKS.steel);
    // Front wall built around the door opening
    const f = D, y0 = 0.1, y1 = h;
    this.quad([-W, y0, f], [door - dw, y0, f], [door - dw, y1, f], [-W, y1, f], wall, k).quad([door + dw, y0, f], [W, y0, f], [W, y1, f], [door + dw, y1, f], wall, k);
    this.quad([door - dw, y0 + dh, f], [door + dw, y0 + dh, f], [door + dw, y1, f], [door - dw, y1, f], wall, k);
    this.quad([W, y0, -D], [-W, y0, -D], [-W, y1, -D], [W, y1, -D], wall, k);
    const ridge = h + 0.62;
    for (const s of [-1, 1]) {
      const e = s * W;
      if (s > 0) this.quad([e, y0, D], [e, y0, -D], [e, y1, -D], [e, y1, D], wall, k).tri([e, y1, D], [e, y1, -D], [e, ridge, 0], wall);
      else this.quad([e, y0, -D], [e, y0, D], [e, y1, D], [e, y1, -D], wall, k).tri([e, y1, -D], [e, y1, D], [e, ridge, 0], wall);
    }
    // Door leaf set back in its frame
    this.quad([door - dw, y0, f - 0.09], [door + dw, y0, f - 0.09], [door + dw, y0 + dh, f - 0.09], [door - dw, y0 + dh, f - 0.09], INKS.wood, KIND.plank);
    this.box(door - dw - 0.03, y0, f + 0.0, 0.07, dh + 0.04, 0.09, INKS.dark).box(door + dw + 0.03, y0, f, 0.07, dh + 0.04, 0.09, INKS.dark).box(door, y0 + dh, f, dw * 2 + 0.14, 0.07, 0.1, INKS.dark);
    this.box(door, -0.1, f + 0.34, 0.8, 0.12, 0.36, INKS.steel);
    // Shuttered window: glass the lamp can light from inside
    const wx = 0.42 * W, wy = 0.66;
    this.quad([wx - 0.27, wy, f + 0.012], [wx + 0.27, wy, f + 0.012], [wx + 0.27, wy + 0.44, f + 0.012], [wx - 0.27, wy + 0.44, f + 0.012], INKS.dark, KIND.glass);
    this.box(wx, wy - 0.05, f + 0.02, 0.66, 0.05, 0.1, INKS.wood).box(wx, wy + 0.44, f + 0.02, 0.62, 0.05, 0.07, INKS.wood).box(wx, wy, f + 0.02, 0.03, 0.44, 0.04, INKS.wood);
    for (const s of [-1, 1]) this.quad([wx + s * 0.43 - 0.14, wy, f + 0.03 ], [wx + s * 0.43 + 0.14, wy, f + 0.03], [wx + s * 0.43 + 0.14, wy + 0.44, f + 0.03], [wx + s * 0.43 - 0.14, wy + 0.44, f + 0.03], INKS.wood, KIND.plank);
    // Corrugated roof with a thin edge
    const ov = 0.34, rw = W + 0.28, slope = 0.62 / D, ye = h - ov * slope, t = 0.05, tin = i % 4 === 2 ? INKS.rust : INKS.tin;
    for (const s of [1, -1]) {
      const ez = s * (D + ov);
      const A: V = [-s * rw, ye + t, ez], B: V = [s * rw, ye + t, ez], C: V = [s * rw, ridge + t, 0], E: V = [-s * rw, ridge + t, 0];
      this.quad(A, B, C, E, tin, KIND.sheet);
      this.quad([s * rw, ye, ez], [-s * rw, ye, ez], [-s * rw, ridge, 0], [s * rw, ridge, 0], INKS.dark);
      this.quad([-s * rw, ye, ez], [s * rw, ye, ez], B, A, tin);
      for (const q of [-1, 1]) {
        const X = q * rw, a: V = [X, ye, ez], b: V = [X, ridge, 0], c: V = [X, ridge + t, 0], d: V = [X, ye + t, ez];
        if (q * s > 0) this.quad(a, b, c, d, tin);
        else this.quad(b, a, d, c, tin);
      }
    }
    return this.at(0, 0, 0);
  }
  /** Architect's model tree: a stem carrying stacked discs */
  tree(x: number, y: number, z: number, s: number, i: number): this {
    this.at(x, y, z, rnd(i, 60) * 6);
    this.drum(0, -0.1, 0, 0.09 * s, 0.05 * s, 2.1 * s, INKS.wood, 10);
    const n = 5;
    for (let k = 0; k < n; k++) {
      const u = k / (n - 1), r = s * (0.55 + 0.75 * Math.sin(Math.PI * (0.18 + 0.72 * u))) * (0.9 + 0.2 * rnd(i, 61 + k));
      this.drum((rnd(i, 70 + k) - 0.5) * 0.35 * s, (1.25 + 0.34 * k) * s, (rnd(i, 80 + k) - 0.5) * 0.35 * s, r, r, 0.07 * s, k % 2 ? INKS.leaf : INKS.leaf2, 26);
    }
    return this.at(0, 0, 0);
  }
  post(x: number, y: number, z: number, h: number, i: number): this {
    return this.at(x, y, z, rnd(i, 50)).box(0, -0.1, 0, 0.07, h * (0.9 + 0.2 * rnd(i, 51)) + 0.1, 0.07, INKS.wood).box(0, h * 0.62, -0.5, 0.035, 0.035, 1.05, INKS.wood).at(0, 0, 0);
  }
  jar(x: number, y: number, z: number, r: number): this {
    this.at(x, y, z);
    const p: [number, number][] = [[0.55, 0], [0.92, 0.35], [1, 0.75], [0.85, 1.15], [0.45, 1.45], [0.55, 1.62]];
    for (let i = 1; i < p.length; i++) this.drum(0, p[i - 1][1] * r, 0, p[i - 1][0] * r, p[i][0] * r, (p[i][1] - p[i - 1][1]) * r, INKS.clay, 22);
    return this.at(0, 0, 0);
  }
  reeds(x: number, y: number, z: number, s: number, i: number): this {
    this.at(x, y, z);
    for (let k = 0; k < 6; k++) {
      const a = rnd(i, 90 + k) * 6.28, r = 0.16 * rnd(i, 97 + k), lean = 0.22 * (rnd(i, 104 + k) - 0.5), h = s * (0.7 + 0.6 * rnd(i, 111 + k));
      const X = Math.cos(a) * r, Z = Math.sin(a) * r;
      this.tri([X - 0.025, 0, Z], [X + 0.025, 0, Z], [X + lean, h, Z], INKS.leaf).tri([X + 0.025, 0, Z], [X - 0.025, 0, Z], [X + lean, h, Z], INKS.leaf);
    }
    return this.at(0, 0, 0);
  }

  // -------------------------------------------------------------- Monoun: a loaded pickup, nose along +x, 1 unit = 2 m
  truck(): this {
    const z = 0;
    // Chassis, then bonnet and cab drawn as one side profile
    this.box(-0.2, 0.34, z, 2.7, 0.1, 0.72, INKS.dark);
    this.profile([[0.22, 0.42], [1.42, 0.42], [1.46, 0.5], [1.45, 0.74], [1.36, 0.82], [0.92, 0.88], [0.72, 1.27], [0.64, 1.31], [0.27, 1.31], [0.22, 1.25]], z, 0.92, INKS.paint, 0.045);
    // Glass sits just proud of the cab
    for (const s of [1, -1]) {
      const g: V[] = [[0.31, 0.9, s * 0.468], [0.80, 0.9, s * 0.468], [0.665, 1.22, s * 0.468], [0.31, 1.22, s * 0.468]];
      if (s > 0) this.quad(g[0], g[1], g[2], g[3], INKS.dark, KIND.glass);
      else this.quad(g[1], g[0], g[3], g[2], INKS.dark, KIND.glass);
    }
    this.quad([0.955, 0.9, 0.36], [0.955, 0.9, -0.36], [0.765, 1.24, -0.34], [0.765, 1.24, 0.34], INKS.dark, KIND.glass);
    // Bumper, grille and lamps
    this.box(1.52, 0.38, z, 0.08, 0.12, 0.98, INKS.steel).box(1.495, 0.54, z, 0.02, 0.17, 0.42, INKS.dark, KIND.sheet);
    for (const s of [1, -1]) this.box(1.49, 0.56, s * 0.33, 0.04, 0.14, 0.15, INKS.bone);
    // Slatted load bed with a rack above it
    this.box(-0.72, 0.44, z, 1.78, 0.06, 0.96, INKS.wood, KIND.plank);
    for (const s of [1, -1]) {
      for (let k = 0; k < 3; k++) this.box(-0.72, 0.56 + k * 0.17, s * 0.47, 1.78, 0.09, 0.03, INKS.wood, KIND.plank);
      for (let k = 0; k < 4; k++) this.box(-1.56 + k * 0.56, 0.5, s * 0.485, 0.05, 0.92, 0.04, INKS.dark);
      this.box(-0.72, 1.40, s * 0.47, 1.8, 0.045, 0.045, INKS.steel);
    }
    for (let k = 0; k < 5; k++) this.box(-1.56 + k * 0.42, 1.42, z, 0.045, 0.035, 0.96, INKS.steel);
    for (let k = 0; k < 3; k++) this.box(-1.61, 0.56 + k * 0.17, z, 0.03, 0.09, 0.94, INKS.wood, KIND.plank);
    // Sacks in the bed
    for (let k = 0; k < 5; k++) this.box(-1.3 + k * 0.31, 0.5, (k % 2 ? -0.18 : 0.2), 0.36, 0.26 + 0.1 * rnd(k, 3), 0.42, k % 2 ? INKS.clay2 : INKS.plaster);
    for (const [X, s] of [[1.0, 1], [1.0, -1], [-1.0, 1], [-1.0, -1]]) {
      const pts: [number, number][] = Array.from({ length: 30 }, (_, i) => [X + 0.255 * Math.cos((i / 30) * 6.283), 0.26 + 0.255 * Math.sin((i / 30) * 6.283)]);
      const hub: [number, number][] = pts.map(([a, b]) => [mix(X, a, 0.5), mix(0.26, b, 0.5)]);
      this.profile(pts, s * 0.41, 0.17, INKS.tyre, 0.03).profile(hub, s * 0.47, 0.09, INKS.steel, 0.02);
    }
    return this;
  }

  // -------------------------------------------------------------- Lake Kivu: floating gas plant, simplified
  barge(): this {
    this.box(0, 1.45, 0, 7.4, 0.55, 3.0, INKS.steel).box(0, 1.95, 0, 7.8, 0.12, 3.3, INKS.bone);
    // Four gas and water separators stand through the deck
    for (let i = 0; i < 4; i++) {
      const x = -2.4 + i * 1.25;
      this.drum(x, 2.07, 0.35, 0.40, 0.40, 1.75, INKS.bone, 30).drum(x, 3.82, 0.35, 0.40, 0.16, 0.22, INKS.bone, 30).drum(x, 4.04, 0.35, 0.08, 0.08, 0.34, INKS.steel, 14);
      this.drum(x, 2.6, 0.35, 0.425, 0.425, 0.06, INKS.steel, 30).drum(x, 3.35, 0.35, 0.425, 0.425, 0.06, INKS.steel, 30);
    }
    this.box(-0.52, 4.3, 0.35, 4.6, 0.14, 0.14, INKS.steel);
    // Control cabin and wash towers
    this.box(2.65, 2.07, 0.1, 1.5, 1.0, 1.9, INKS.plaster).box(2.65, 3.07, 0.1, 1.7, 0.09, 2.1, INKS.dark);
    for (const s of [-0.4, 0.25]) this.quad([2.4 + s, 2.42, 1.062], [2.85 + s, 2.42, 1.062], [2.85 + s, 2.82, 1.062], [2.4 + s, 2.82, 1.062], INKS.dark, KIND.glass);
    this.drum(1.95, 2.07, -0.9, 0.24, 0.24, 3.4, INKS.bone, 24).drum(2.6, 3.1, -0.9, 0.05, 0.05, 2.7, INKS.steel, 10);
    for (let i = 0; i < 20; i++) for (const s of [1, -1]) this.box(-3.8 + i * 0.4, 2.07, s * 1.58, 0.03, 0.42, 0.03, INKS.steel);
    for (const s of [1, -1]) this.box(0, 2.47, s * 1.58, 7.66, 0.035, 0.035, INKS.steel);
    return this;
  }
}
