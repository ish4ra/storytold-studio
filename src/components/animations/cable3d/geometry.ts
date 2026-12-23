import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Vec3 } from '../brain3d/Brain3DStage';

/** Seeded PRNG: every scatter in cable3d is identical in every render tab */
export function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  // Mixed sources (extrude, lathe, tube): normalise to non-indexed position/normal/uv
  const flat = parts.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) n.deleteAttribute(k);
    return n;
  });
  const out = mergeGeometries(flat, false);
  if (!out) throw new Error('cable3d: geometry merge failed');
  return out;
}

export interface SweepOptions {
  radius: number | ((u: number) => number);
  segs?: number;
  radial?: number;
  seed?: number;
  /** Arc length assigned to the start of the sweep */
  s0?: number;
  caps?: boolean;
}

/** Tube along any path with parallel-transport frames, plus arc length (`aS`) and seed (`aSeed`) attributes */
export function sweep(path: (u: number) => Vec3, o: SweepOptions): THREE.BufferGeometry {
  const segs = o.segs ?? 160;
  const radial = o.radial ?? 14;
  const rad = typeof o.radius === 'number' ? () => o.radius as number : o.radius;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i++) pts.push(new THREE.Vector3(...path(i / segs)));
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const aS: number[] = [];
  const seed: number[] = [];
  const axis: number[] = [];
  const idx: number[] = [];
  const tan = (i: number) => pts[Math.min(segs, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
  let t = tan(0);
  let n = new THREE.Vector3(0, 1, 0);
  if (Math.abs(t.dot(n)) > 0.9) n.set(0, 0, 1);
  n.sub(t.clone().multiplyScalar(n.dot(t))).normalize();
  let s = o.s0 ?? 0;
  const ring = (i: number, normal?: THREE.Vector3) => {
    const b = new THREE.Vector3().crossVectors(t, n);
    const r = rad(i / segs);
    for (let k = 0; k <= radial; k++) {
      const a = (k / radial) * Math.PI * 2;
      const d = n.clone().multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a));
      pos.push(pts[i].x + d.x * r, pts[i].y + d.y * r, pts[i].z + d.z * r);
      const m = normal ?? d;
      nor.push(m.x, m.y, m.z);
      uv.push(k / radial, s);
      aS.push(s);
      seed.push(o.seed ?? 0);
      axis.push(t.x, t.y, t.z);
    }
  };
  const cap = (i: number, dir: number) => {
    const base = pos.length / 3;
    const nn = t.clone().multiplyScalar(dir);
    ring(i, nn);
    pos.push(pts[i].x, pts[i].y, pts[i].z);
    nor.push(nn.x, nn.y, nn.z);
    uv.push(0.5, s);
    aS.push(s);
    seed.push(o.seed ?? 0);
    axis.push(t.x, t.y, t.z);
    const c = pos.length / 3 - 1;
    for (let k = 0; k < radial; k++) dir > 0 ? idx.push(base + k, base + k + 1, c) : idx.push(base + k + 1, base + k, c);
  };
  if (o.caps) cap(0, -1);
  const first = pos.length / 3;
  for (let i = 0; i <= segs; i++) {
    if (i) {
      s += pts[i].distanceTo(pts[i - 1]);
      const t2 = tan(i);
      const q = new THREE.Quaternion().setFromUnitVectors(t, t2);
      n.applyQuaternion(q).normalize();
      t = t2;
    }
    ring(i);
    if (i) {
      for (let k = 0; k < radial; k++) {
        const a = first + (i - 1) * (radial + 1) + k;
        const b = a + radial + 1;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  if (o.caps) cap(segs, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(aS, 1));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
  g.setAttribute('aAxis', new THREE.Float32BufferAttribute(axis, 3));
  g.setIndex(idx);
  return g;
}

/** Merge sweeps while keeping `aS` / `aSeed` */
export function mergeFibers(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = mergeGeometries(parts, false);
  if (!out) throw new Error('cable3d: fiber merge failed');
  return out;
}

/**
 * Solid of revolution around +x from an (x, r) profile. Hard edges stay hard: every profile segment gets its
 * own normals, so bevels catch a clean line of light. UVs are metric (around, along).
 */
export function turned(profile: [number, number][], radial = 128, wobble?: (x: number, a: number) => number): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j + 1 < profile.length; j++) {
    const [x1, r1] = profile[j];
    const [x2, r2] = profile[j + 1];
    const len = Math.hypot(x2 - x1, r2 - r1) || 1;
    // Outward normal when the profile runs back -> front over the outside
    const nx = -(r2 - r1) / len;
    const nr = (x2 - x1) / len;
    const base = pos.length / 3;
    for (const [x, r] of [[x1, r1], [x2, r2]] as const) {
      for (let k = 0; k <= radial; k++) {
        const a = (k / radial) * Math.PI * 2;
        const rr = r + (wobble ? wobble(x, a) : 0);
        pos.push(x, Math.cos(a) * rr, Math.sin(a) * rr);
        nor.push(nx, Math.cos(a) * nr, Math.sin(a) * nr);
        uv.push(k / radial, x);
      }
    }
    for (let k = 0; k < radial; k++) {
      const a = base + k;
      const b = a + radial + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Hollow sleeve, front face at x = 0, body running to x = -length, bevelled lips */
export function sleeve(rOut: number, rIn: number, length: number, bevel = 0.02): THREE.BufferGeometry {
  return turned([
    [-length, rIn],
    [-length, rOut - bevel],
    [-length + bevel, rOut],
    [-bevel, rOut],
    [0, rOut - bevel],
    [0, rIn + bevel * 0.6],
    [-bevel * 0.6, rIn],
    [-length, rIn],
  ]);
}

/** One armor layer: `count` steel wires laid in a helix, front ends at x = 0. `flare` peels the front open. */
export function armorWires(R: number, wire: number, count: number, length: number, pitch: number, flare?: (x: number) => number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const a0 = (i / count) * Math.PI * 2;
    parts.push(
      sweep(
        (u) => {
          const x = -length + u * length;
          const a = a0 + (x / pitch) * Math.PI * 2;
          const r = R + (flare ? flare(x) : 0);
          return [x, Math.cos(a) * r, Math.sin(a) * r];
        },
        { radius: wire, segs: 110, radial: 10, caps: true }
      )
    );
  }
  return merge(parts);
}

/** Tarred polypropylene yarn serving: rope-like helical ridges with two inlaid tracer yarns (vertex colours) */
export function yarnJacket(rOut: number, rIn: number, length: number, base: string, tracer: string): THREE.BufferGeometry {
  const N = 40;
  const radial = N * 8;
  const segs = 150;
  const pitch = 3.4;
  const pos: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const b = new THREE.Color(base);
  const tr = new THREE.Color(tracer);
  for (let i = 0; i <= segs; i++) {
    const x = -length + (i / segs) * (length - 0.03);
    for (let k = 0; k <= radial; k++) {
      const a = (k / radial) * Math.PI * 2;
      const ph = ((a / (Math.PI * 2) - x / pitch) * N) % N;
      const id = (((Math.floor(ph) % N) + N) % N) | 0;
      const f = ph - Math.floor(ph);
      const r = rOut - 0.030 + 0.030 * Math.sqrt(Math.max(0, 1 - Math.pow(2 * f - 1, 2)));
      pos.push(x, Math.cos(a) * r, Math.sin(a) * r);
      const c = id === 3 || id === 4 || id === 23 || id === 24 ? tr : b;
      const v = 0.55 + 0.45 * Math.sin(Math.PI * f);
      col.push(c.r * v, c.g * v, c.b * v);
      uv.push(k / radial, x);
    }
  }
  for (let i = 0; i < segs; i++)
    for (let k = 0; k < radial; k++) {
      const p = i * (radial + 1) + k;
      const q = p + radial + 1;
      idx.push(p, p + 1, q, q, p + 1, q + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const lip = turned([
    [-0.03, rOut - 0.012],
    [0, rOut - 0.045],
    [0, rIn + 0.012],
    [-0.012, rIn],
    [-length, rIn],
  ]);
  const n = lip.attributes.position.count;
  lip.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [b.r * 1.5, b.g * 1.5, b.b * 1.5]).flat(), 3));
  return merge([g, lip]);
}

// ---------------------------------------------------------------- hard-surface helpers
export function place(g: THREE.BufferGeometry, pos: Vec3, rot: Vec3 = [0, 0, 0]): THREE.BufferGeometry {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot));
  m.setPosition(...pos);
  return g.applyMatrix4(m);
}
export const box = (size: Vec3, pos: Vec3, rot?: Vec3, r = 0.03) =>
  place(new RoundedBoxGeometry(size[0], size[1], size[2], 2, Math.min(r, Math.min(...size) * 0.45)), pos, rot);
/** Cylinder between two points */
export function rod(a: Vec3, b: Vec3, r: number, radial = 12, r2 = r): THREE.BufferGeometry {
  const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const g = new THREE.CylinderGeometry(r2, r, p.distanceTo(q), radial);
  const m = new THREE.Matrix4().makeRotationFromQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize())
  );
  m.setPosition(p.add(q).multiplyScalar(0.5));
  return g.applyMatrix4(m);
}
/** Smooth hose or pipe through points */
export function pipe(points: Vec3[], r: number, segs = 60, radial = 10): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  return new THREE.TubeGeometry(curve, segs, r, radial, false);
}
/** Bevelled plate cut from an x/y outline, centred on `z` */
export function plate(outline: [number, number][], thickness: number, z = 0, bevel = 0.02, holes: [number, number, number][] = []): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const [x, y, r] of holes) {
    const h = new THREE.Path();
    h.absarc(x, y, r, 0, Math.PI * 2, true);
    shape.holes.push(h);
  }
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, thickness - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 20,
  });
  g.translate(0, 0, z - thickness / 2 + bevel);
  return g;
}

/** Brushed / pitted surface detail as a tiling grey texture */
const texCache = new Map<string, THREE.DataTexture>();
export function surfaceTexture(kind: 'brushed' | 'pitted'): THREE.DataTexture {
  const hit = texCache.get(kind);
  if (hit) return hit;
  const S = 256;
  const rnd = mulberry(kind === 'brushed' ? 7 : 19);
  const field = new Float32Array(S * S);
  const layers = kind === 'brushed' ? [[2, 128, 0.6], [4, 256, 0.4]] : [[8, 8, 0.4], [32, 32, 0.3], [128, 128, 0.3]];
  for (const [px, py, amp] of layers) {
    const grid = Float32Array.from({ length: px * py }, rnd);
    const at = (i: number, j: number) => grid[(((j % py) + py) % py) * px + (((i % px) + px) % px)];
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const fx = (x / S) * px;
        const fy = (y / S) * py;
        const [i, j] = [Math.floor(fx), Math.floor(fy)];
        const u = (fx - i) ** 2 * (3 - 2 * (fx - i));
        const v = (fy - j) ** 2 * (3 - 2 * (fy - j));
        field[y * S + x] += amp * ((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v);
      }
  }
  const data = new Uint8Array(S * S * 4);
  field.forEach((f, i) => {
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = Math.max(0, Math.min(255, f * 255));
    data[i * 4 + 3] = 255;
  });
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  texCache.set(kind, t);
  return t;
}
