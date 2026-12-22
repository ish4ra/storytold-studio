import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeRng } from '../brain3d/brainData';

/**
 * Dimensions of the cutaway diorama. 1 world unit = 10 ft, y = 0 is the riverbed, so the river
 * surface sits at y = 4 (40 ft of water). The front face of the block (z = 0) is the section plane.
 */
export const DIM = {
  hx: 3.5,
  depth: 4.9,
  water: 4,
  rockTop: -1.1,
  base: -2.75,
  pitX: 1.7,
  pitZ: 2.6,
  pileToe: -1.24,
  pileLen: 5.95,
  pierZ: -1.3,
  footTop: -0.5,
  shaftTop: 5.15,
  pierTop: 5.85,
  shaftA: 0.42,
  shaftR: 0.5,
} as const;

export type V3 = [number, number, number];

/** Project UVs from world position along each face's dominant axis (keeps texel density constant) */
export function worldUV(geo: THREE.BufferGeometry, perUnit: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));
    const az = Math.abs(n.getZ(i));
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const [u, v] = ay >= ax && ay >= az ? [x, z] : ax >= az ? [z, y] : [x, y];
    uv[i * 2] = u * perUnit;
    uv[i * 2 + 1] = v * perUnit;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const clean = parts.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const key of Object.keys(n.attributes)) {
      if (!['position', 'normal', 'uv'].includes(key)) n.deleteAttribute(key);
    }
    return n;
  });
  return mergeGeometries(clean, false) as THREE.BufferGeometry;
}

export function box(w: number, h: number, d: number, at: V3 = [0, 0, 0], rot?: V3): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rot) g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]);
  return g.translate(...at);
}

export function cyl(r: number, h: number, at: V3 = [0, 0, 0], axis: 'x' | 'y' | 'z' = 'y', seg = 14): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r, r, h, seg);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  return g.translate(...at);
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const outside = (x: number) => smooth(DIM.pitX, DIM.pitX + 0.7, Math.abs(x));

/** Riverbed (top of silt) and bedrock profiles along the section */
export const bedY = (x: number): number =>
  outside(x) * (0.07 * Math.sin(x * 2.3 + 0.6) + 0.04 * Math.sin(x * 5.9 + 2) + 0.02 * Math.sin(x * 13));
export const rockY = (x: number): number =>
  DIM.rockTop + outside(x) * (0.13 * Math.sin(x * 1.9 + 2.1) + 0.05 * Math.sin(x * 6.7));

/** Slab between two profiles, extruded back from the section plane */
export function stratum(
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  top: (x: number) => number,
  bottom: (x: number) => number,
  perUnit: number
): THREE.BufferGeometry {
  const n = Math.max(2, Math.round((x1 - x0) / 0.09));
  const shape = new THREE.Shape();
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    if (i === 0) shape.moveTo(x, top(x));
    else shape.lineTo(x, top(x));
  }
  for (let i = n; i >= 0; i--) {
    const x = x0 + ((x1 - x0) * i) / n;
    shape.lineTo(x, bottom(x));
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false });
  g.translate(0, 0, z0);
  return worldUV(g, perUnit);
}

/** Corrugated interlocking sheet-pile pair (one full hat profile), local x: 0..w, y: 0..len */
export function sheetPilePair(w: number, len: number): THREE.BufferGeometry {
  const amp = 0.115;
  const th = 0.026;
  const mid: [number, number][] = [
    [0, -amp],
    [0.17 * w, -amp],
    [0.33 * w, amp],
    [0.67 * w, amp],
    [0.83 * w, -amp],
    [w, -amp],
  ];
  const offset = (sign: number): [number, number][] =>
    mid.map((pt, i) => {
      const a = mid[Math.max(0, i - 1)];
      const b = mid[Math.min(mid.length - 1, i + 1)];
      const d1 = i > 0 ? [pt[0] - a[0], pt[1] - a[1]] : [b[0] - pt[0], b[1] - pt[1]];
      const d2 = i < mid.length - 1 ? [b[0] - pt[0], b[1] - pt[1]] : d1;
      const n1 = [-d1[1], d1[0]].map((v) => v / Math.hypot(d1[0], d1[1]));
      const n2 = [-d2[1], d2[0]].map((v) => v / Math.hypot(d2[0], d2[1]));
      const nx = n1[0] + n2[0];
      const ny = n1[1] + n2[1];
      const l = Math.hypot(nx, ny);
      const miter = th / Math.max(0.5, (l * l) / 2 / l);
      return [pt[0] + (sign * miter * nx) / l, pt[1] + (sign * miter * ny) / l];
    });
  const outer = offset(1);
  const inner = offset(-1).reverse();
  const shape = new THREE.Shape();
  [...outer, ...inner].forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  const body = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false });
  body.rotateX(-Math.PI / 2);
  // Interlock knuckles at the pair joint and the centre joint
  const locks = [0, w / 2].map((x, i) => cyl(0.04, len, [x, len / 2, i === 0 ? amp : -amp], 'y', 8));
  // Lifting-eye reinforcement plate near the head
  const plate = box(0.2 * w, 0.2, 0.02, [w / 2, len - 0.2, -amp - th - 0.012]);
  return worldUV(merge([body, ...locks, plate]), 0.55);
}

/** Rolled I-beam along x (centred) with stiffener plates */
export function iBeam(len: number, h = 0.2, w = 0.17): THREE.BufferGeometry {
  const parts = [
    box(len, 0.034, w, [0, h / 2 - 0.017, 0]),
    box(len, 0.034, w, [0, -h / 2 + 0.017, 0]),
    box(len, h, 0.03),
  ];
  const n = Math.max(2, Math.round(len / 0.42));
  for (let i = 0; i <= n; i++) {
    const x = -len / 2 + 0.02 + ((len - 0.04) * i) / n;
    parts.push(box(0.022, h - 0.06, w - 0.02, [x, 0, 0]));
  }
  return merge(parts);
}

/** Tubular steel strut along x (unit length 1 between end plates; scale x to telescope) */
export function strutTube(len: number): THREE.BufferGeometry {
  return merge([cyl(0.072, len, [0, 0, 0], 'x', 18)]);
}
export function strutCollar(): THREE.BufferGeometry {
  return merge([
    cyl(0.135, 0.04, [0, 0, 0], 'x', 18),
    cyl(0.1, 0.16, [0.09, 0, 0], 'x', 18),
    ...[0, 1, 2, 3, 4, 5].map((k) =>
      cyl(0.017, 0.03, [0.03, 0.115 * Math.cos((k * Math.PI) / 3), 0.115 * Math.sin((k * Math.PI) / 3)], 'x', 6)
    ),
  ]);
}

/** Stadium (pill) outline, counter-clockwise in x/z */
export function stadium(a: number, r: number, n = 48): [number, number][] {
  const pts: [number, number][] = [];
  const arc = Math.PI * r;
  const total = 2 * arc + 4 * a;
  for (let i = 0; i < n; i++) {
    let s = (i / n) * total;
    if (s < 2 * a) pts.push([-a + s, r]);
    else if ((s -= 2 * a) < arc) pts.push([a + r * Math.sin(s / r), r * Math.cos(s / r)]);
    else if ((s -= arc) < 2 * a) pts.push([a - s, -r]);
    else {
      s -= 2 * a;
      pts.push([-a - r * Math.sin(s / r), -r * Math.cos(s / r)]);
    }
  }
  return pts;
}

function stadiumShape(a: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  stadium(a, r, 72).forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)));
  return s;
}

/** Closed rebar hoop following the pier outline */
export function rebarHoop(a: number, r: number, bar: number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    stadium(a, r, 40).map(([x, z]) => new THREE.Vector3(x, 0, z)),
    true
  );
  return new THREE.TubeGeometry(curve, 84, bar, 6, true);
}

/** Finished pier: footing, round-nosed shaft and flared cap (one solid, revealed by a clipping plane) */
export function pierGeometry(): THREE.BufferGeometry {
  const { rockTop, footTop, shaftTop, pierTop, pierZ, shaftA, shaftR } = DIM;
  const foot = new THREE.BoxGeometry(2.5, footTop - rockTop, 1.9).translate(0, (footTop + rockTop) / 2, pierZ);
  const shaft = new THREE.ExtrudeGeometry(stadiumShape(shaftA, shaftR), {
    depth: shaftTop - footTop,
    bevelEnabled: false,
    curveSegments: 4,
  });
  shaft.rotateX(-Math.PI / 2).translate(0, footTop, pierZ);
  const cap = new THREE.Shape();
  const h = pierTop - shaftTop;
  cap.moveTo(-shaftR, 0);
  cap.lineTo(shaftR, 0);
  cap.lineTo(0.8, h * 0.62);
  cap.lineTo(0.8, h);
  cap.lineTo(-0.8, h);
  cap.lineTo(-0.8, h * 0.62);
  cap.closePath();
  const capW = 2 * (shaftA + 0.42);
  const capG = new THREE.ExtrudeGeometry(cap, { depth: capW, bevelEnabled: false });
  capG.rotateY(Math.PI / 2).translate(-capW / 2, shaftTop, pierZ);
  return worldUV(merge([foot, shaft, capG]), 0.42);
}

export function stadiumDisc(): THREE.BufferGeometry {
  return worldUV(new THREE.ShapeGeometry(stadiumShape(DIM.shaftA, DIM.shaftR)).rotateX(-Math.PI / 2), 0.42);
}

/** Half of the shaft formwork: skin panel (side = -1 left, +1 right) */
export function formworkHalf(side: 1 | -1): { skin: THREE.BufferGeometry; ribs: THREE.BufferGeometry } {
  const { shaftA: a, shaftR: r, footTop, shaftTop, pierZ } = DIM;
  const rr = r + 0.035;
  const half: [number, number][] = [];
  for (let i = 0; i <= 4; i++) half.push([(a * i) / 4, rr]);
  for (let i = 1; i <= 16; i++) half.push([a + rr * Math.sin((Math.PI * i) / 16), rr * Math.cos((Math.PI * i) / 16)]);
  for (let i = 1; i <= 4; i++) half.push([a - (a * i) / 4, -rr]);
  const pts = half.map(([x, z]) => [x * side, z] as [number, number]);
  const h = shaftTop - footTop;
  const pos: number[] = [];
  const idx: number[] = [];
  pts.forEach(([x, z]) => pos.push(x, 0, z, x, h, z));
  for (let i = 0; i < pts.length - 1; i++) {
    const k = i * 2;
    if (side === 1) idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    else idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  }
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  skin.setIndex(idx);
  skin.computeVertexNormals();
  skin.translate(0, footTop, pierZ);

  const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x * 1.02, 0, z * 1.06)));
  const parts: THREE.BufferGeometry[] = [];
  for (let y = 0.18; y < h; y += 0.72) {
    parts.push(new THREE.TubeGeometry(curve, 36, 0.032, 6, false).translate(0, y, 0));
  }
  [2, 8, 12, 16, 22].forEach((i) => {
    const [x, z] = pts[i];
    parts.push(box(0.045, h, 0.045, [x * 1.05, h / 2, z * 1.11]));
  });
  return { skin, ribs: merge(parts).translate(0, footTop, pierZ) };
}

/** Bridge deck segment (origin at the soffit): box girder, slab, parapets, railings */
export function deckGeometry(len: number): { concrete: THREE.BufferGeometry; steel: THREE.BufferGeometry; road: THREE.BufferGeometry; paint: THREE.BufferGeometry; lamps: THREE.BufferGeometry } {
  const prof: [number, number][] = [
    [-0.62, 0],
    [0.62, 0],
    [0.78, 0.4],
    [1.22, 0.47],
    [1.22, 0.72],
    [1.12, 0.72],
    [1.12, 0.58],
    [-1.12, 0.58],
    [-1.12, 0.72],
    [-1.22, 0.72],
    [-1.22, 0.47],
    [-0.78, 0.4],
  ];
  const s = new THREE.Shape();
  prof.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
  s.closePath();
  const girder = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false });
  girder.rotateY(Math.PI / 2).translate(-len / 2, 0, 0);
  const steel: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  [-1.17, 1.17].forEach((z) => {
    steel.push(cyl(0.016, len, [0, 0.96, z], 'x', 6), cyl(0.012, len, [0, 0.85, z], 'x', 6));
    for (let x = -len / 2 + 0.1; x < len / 2; x += 0.36) steel.push(box(0.022, 0.26, 0.022, [x, 0.84, z]));
  });
  [-2.55, 0, 2.55].forEach((x) => {
    steel.push(cyl(0.022, 1.25, [x, 1.3, -1.17], 'y', 8), cyl(0.016, 0.42, [x, 1.92, -0.97], 'z', 6));
    lamps.push(box(0.09, 0.026, 0.2, [x, 1.905, -0.76]));
  });
  // Bearings under the soffit: they fill the 0.09 gap down to the pier cap
  [-0.62, 0, 0.62].forEach((x) =>
    [-0.5, 0.5].forEach((z) => {
      steel.push(box(0.3, 0.05, 0.22, [x, -0.025, z]), box(0.36, 0.045, 0.27, [x, -0.0675, z]));
    }),
  );
  const paint: THREE.BufferGeometry[] = [
    box(len, 0.004, 0.025, [0, 0.601, 0.98]),
    box(len, 0.004, 0.025, [0, 0.601, -0.98]),
  ];
  for (let x = -len / 2 + 0.25; x < len / 2; x += 0.62) paint.push(box(0.32, 0.004, 0.03, [x, 0.601, 0]));
  return {
    concrete: worldUV(girder, 0.42),
    steel: merge(steel),
    road: box(len, 0.02, 2.22, [0, 0.589, 0]),
    paint: merge(paint),
    lamps: merge(lamps),
  };
}

/** Architectural-model scale figure, feet at y = 0, ~6 ft tall. Returned per material. */
export function workerGeometry(pose: number): { vest: THREE.BufferGeometry; dark: THREE.BufferGeometry; helmet: THREE.BufferGeometry; skin: THREE.BufferGeometry } {
  const cap = (r: number, l: number, at: V3, rot: V3 = [0, 0, 0]) =>
    new THREE.CapsuleGeometry(r, l, 4, 10).rotateX(rot[0]).rotateZ(rot[2]).translate(...at);
  const arm = 0.5 + 0.5 * Math.sin(pose * 2.1);
  return {
    dark: merge([
      cap(0.036, 0.2, [-0.045, 0.14, 0.012 * pose], [0.06 * pose, 0, 0.05]),
      cap(0.036, 0.2, [0.045, 0.14, -0.012 * pose], [-0.06 * pose, 0, -0.05]),
      box(0.062, 0.035, 0.1, [-0.052, 0.018, 0.02]),
      box(0.062, 0.035, 0.1, [0.052, 0.018, 0.02]),
    ]),
    vest: merge([
      cap(0.076, 0.13, [0, 0.36, 0]),
      cap(0.026, 0.15, [-0.105, 0.37, 0.02], [-0.25 - arm * 0.5, 0, -0.18]),
      cap(0.026, 0.15, [0.105, 0.37 + arm * 0.03, 0.045], [-0.6 - arm * 0.8, 0, 0.18]),
    ]),
    skin: merge([new THREE.SphereGeometry(0.046, 14, 10).translate(0, 0.528, 0)]),
    helmet: merge([
      new THREE.SphereGeometry(0.057, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.54, 0),
      cyl(0.07, 0.01, [0, 0.543, 0.012], 'y', 16),
    ]),
  };
}

/** Deterministic scatter helper */
export function scatter<T>(count: number, seed: number, fn: (rng: () => number, i: number) => T): T[] {
  const rng = makeRng(seed);
  return Array.from({ length: count }, (_, i) => fn(rng, i));
}
