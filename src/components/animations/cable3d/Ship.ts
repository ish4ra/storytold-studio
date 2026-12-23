import * as THREE from 'three';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { box, merge, mulberry, pipe, place, plate, rod, surfaceTexture, turned } from './geometry';

/**
 * Cable-laying vessel, lofted hull and layered superstructure, bow toward +x, waterline at y = 0.
 * Built to be read as a lit silhouette at night.
 */
export const DRUM: Vec3 = [-8.6, 3.95, 0];
export const DRUM_R = 1.75;
export const SHEAVE: Vec3 = [-13.75, 3.55, 0];
export const SHEAVE_R = 0.72;

const KEEL = -1.7;
const deckY = (x: number) => 1.55 + 1.7 * Math.pow(Math.max(0, (x - 3) / 10.5), 1.7);
const halfBeam = (x: number) => 2.7 * (1 - Math.pow(Math.max(0, (x - 3.2) / 10.4), 2.3)) * (x < -10 ? 1 - 0.05 * Math.pow((-10 - x) / 3, 2) : 1);
const breadth = (x: number, v: number) => {
  const bow = Math.pow(Math.max(0, (x + 1) / 14.5), 1.6);
  return v <= 0 ? 0 : halfBeam(x) * Math.pow(v, 0.16 + 0.95 * bow);
};

function hull(): THREE.BufferGeometry {
  const NX = 110;
  const NV = 26;
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [1, -1]) {
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= NX; i++) {
      const u = i / NX;
      const x0 = -13 + 26.4 * u;
      for (let j = 0; j <= NV; j++) {
        const v = Math.pow(j / NV, 1.6);
        // Raked stem: the bow leans forward as it rises
        const x = x0 + (u > 0.75 ? ((u - 0.75) / 0.25) ** 2 * (v - 0.5) * 1.9 : 0);
        pos.push(x, KEEL + v * (deckY(x0) + 0.35 - KEEL), side * breadth(x0, v));
      }
    }
    for (let i = 0; i < NX; i++)
      for (let j = 0; j < NV; j++) {
        const a = i * (NV + 1) + j;
        const b = a + NV + 1;
        side > 0 ? idx.push(a, b, a + 1, b, b + 1, a + 1) : idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    parts.push(g);
  }
  // Transom and deck
  const t: [number, number][] = [];
  for (let j = 0; j <= NV; j++) {
    const v = Math.pow(j / NV, 1.6);
    t.push([breadth(-13, v), KEEL + v * (deckY(-13) + 0.35 - KEEL)]);
  }
  const outline = [...t, ...t.slice().reverse().map(([z, y]) => [-z, y] as [number, number])];
  parts.push(place(plate(outline, 0.08, 0, 0.01), [-13, 0, 0], [0, Math.PI / 2, 0]));
  return merge(parts);
}
function deck(): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= 80; i++) {
    const x = -13 + 26.2 * (i / 80);
    pos.push(x, deckY(x), halfBeam(x) * 0.985, x, deckY(x), -halfBeam(x) * 0.985);
    if (i) idx.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i, 2 * i + 1, 2 * i - 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function railing(path: Vec3[], h = 0.34, gap = 0.5): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i + 1 < path.length; i++) {
    const [a, b] = [path[i], path[i + 1]];
    for (const k of [0.5, 1]) out.push(rod([a[0], a[1] + h * k, a[2]], [b[0], b[1] + h * k, b[2]], 0.014, 5));
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / gap));
    for (let j = 0; j <= n; j++) {
      const p: Vec3 = [a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n, a[2] + ((b[2] - a[2]) * j) / n];
      out.push(rod(p, [p[0], p[1] + h, p[2]], 0.014, 5));
    }
  }
  return out;
}

export interface Ship {
  group: THREE.Group;
  drum: THREE.Group;
  sheave: THREE.Group;
  lamps: { pos: Vec3; warm: boolean; size: number }[];
}

export function buildShip(): Ship {
  const steel = new THREE.MeshStandardMaterial({ color: '#15242d', metalness: 0.55, roughness: 0.48, side: THREE.DoubleSide });
  const house = new THREE.MeshStandardMaterial({ color: '#3a4b55', metalness: 0.25, roughness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: '#0b1418', metalness: 0.6, roughness: 0.4 });
  const paint = new THREE.MeshStandardMaterial({ color: '#e8650c', metalness: 0.2, roughness: 0.42, bumpMap: surfaceTexture('pitted'), bumpScale: 0.2 });
  const bright = new THREE.MeshStandardMaterial({ color: '#b6c3ca', metalness: 1, roughness: 0.28 });
  const rope = new THREE.MeshStandardMaterial({ color: '#1a2328', metalness: 0.1, roughness: 0.42, vertexColors: false });
  const group = new THREE.Group();
  const add = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D = group) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = mesh.receiveShadow = true;
    to.add(mesh);
    return mesh;
  };
  add(hull(), steel);
  add(deck(), dark);

  // Rubbing strakes give the flank a line of light
  const strake = (y: number): THREE.BufferGeometry[] =>
    [1, -1].map((s) =>
      pipe(Array.from({ length: 22 }, (_, i): Vec3 => {
        const x = -12.9 + 24.4 * (i / 21);
        const v = (y + 0.18 * Math.pow(Math.max(0, x / 12), 2) - KEEL) / (deckY(x) + 0.35 - KEEL);
        return [x, KEEL + v * (deckY(x) + 0.35 - KEEL), s * (breadth(x, v) + 0.02)];
      }), 0.045, 120, 6)
    );
  add(merge([...strake(1.05), ...strake(0.55)]), house);

  // Twin ducted azimuth thrusters under the stern, only ever seen from below
  const pods: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) {
    const [px, py, pz] = [-11.3, KEEL - 0.85, s * 1.35];
    pods.push(rod([px, KEEL + 0.15, pz], [px, py, pz], 0.2, 18, 0.16), rod([px - 0.45, py, pz], [px + 0.75, py, pz], 0.24, 24, 0.12));
    pods.push(place(turned([[-0.32, 0.72], [-0.3, 0.79], [0.1, 0.84], [0.34, 0.82], [0.36, 0.76], [0.05, 0.71], [-0.32, 0.72]], 64), [px - 0.42, py, pz]));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.2832;
      pods.push(box([0.05, 0.52, 0.26], [px - 0.42, py + Math.cos(a) * 0.42, pz + Math.sin(a) * 0.42], [a, 0.5, 0], 0.02));
    }
  }
  // Bilge keels and a skeg break up the flat of the bottom
  for (const s of [1, -1]) pods.push(plate([[-7, KEEL - 0.05], [5, KEEL - 0.05], [4.2, KEEL + 0.3], [-6.4, KEEL + 0.3]], 0.05, s * 2.3, 0.01));
  pods.push(plate([[-12.4, KEEL + 0.05], [-4, KEEL + 0.05], [-9.6, KEEL - 0.75]], 0.16, 0, 0.03));
  add(merge(pods), house);

  // Superstructure
  const D = 1.6;
  const tiers: [number, number, number, number, number, number][] = [
    // x0, x1, y0, h, half width, nose slope
    [-3.2, 7.6, D, 1.25, 2.25, 0.4],
    [-2.2, 7.0, D + 1.25, 1.1, 2.1, 0.5],
    [-0.8, 6.4, D + 2.35, 1.05, 1.95, 0.5],
    [1.2, 5.9, D + 3.4, 1.0, 1.85, 0.5],
  ];
  const houseParts: THREE.BufferGeometry[] = [];
  const windows: { p: Vec3; r: number; w: number; h: number }[] = [];
  const rails: THREE.BufferGeometry[] = [];
  tiers.forEach(([x0, x1, y0, h, w, slope]) => {
    houseParts.push(plate([[x0, y0], [x1 + slope, y0], [x1, y0 + h - 0.06], [x0 + 0.05, y0 + h - 0.06]], w * 2, 0, 0.03));
    houseParts.push(box([x1 - x0 + 0.5, 0.07, w * 2 + 0.34], [(x0 + x1) / 2 - 0.05, y0 + h - 0.02, 0], undefined, 0.02));
    for (let x = x0 + 0.45; x < x1 - 0.35; x += 0.46) for (const s of [1, -1]) windows.push({ p: [x, y0 + h * 0.55, s * (w + 0.012)], r: s > 0 ? 0 : Math.PI, w: 0.19, h: 0.24 });
    for (let z = -w + 0.4; z < w - 0.3; z += 0.5) windows.push({ p: [x0 - 0.012, y0 + h * 0.55, z], r: -Math.PI / 2, w: 0.2, h: 0.24 });
    const e = w + 0.12;
    rails.push(...railing([[x1, y0 + h, e], [x0 - 0.1, y0 + h, e], [x0 - 0.1, y0 + h, -e], [x1, y0 + h, -e]], 0.3));
  });
  // Bridge with wings and a raked window band
  const by = D + 4.4;
  houseParts.push(plate([[2.0, by], [5.7, by], [6.1, by + 0.95], [2.2, by + 0.95]], 5.6, 0, 0.04));
  houseParts.push(box([4.6, 0.1, 5.9], [4.0, by + 1.0, 0], undefined, 0.04));
  for (let x = 2.5; x < 5.7; x += 0.42) for (const s of [1, -1]) windows.push({ p: [x, by + 0.58, s * 2.815], r: s > 0 ? 0 : Math.PI, w: 0.34, h: 0.36 });
  for (let z = -2.5; z <= 2.5; z += 0.42) windows.push({ p: [2.08, by + 0.58, z], r: -Math.PI / 2, w: 0.34, h: 0.36 });
  // Twin funnels
  for (const s of [1, -1]) {
    houseParts.push(plate([[-2.0, D + 2.3], [-0.5, D + 2.3], [-0.75, D + 5.0], [-1.95, D + 4.7]], 0.75, s * 1.35, 0.06));
    houseParts.push(rod([-1.35, D + 4.7, s * 1.35], [-1.55, D + 5.45, s * 1.35], 0.15, 14));
  }
  add(merge(houseParts), house);
  add(merge(rails), bright);

  // Masts, radomes, radar
  const mast: THREE.BufferGeometry[] = [
    rod([3.6, by + 1, 0], [3.6, by + 4.2, 0], 0.11, 10, 0.05),
    rod([3.0, by + 1, 0.5], [3.6, by + 3.0, 0], 0.045, 6),
    rod([3.0, by + 1, -0.5], [3.6, by + 3.0, 0], 0.045, 6),
    rod([3.6, by + 2.3, -1.1], [3.6, by + 2.3, 1.1], 0.045, 6),
    box([0.12, 0.12, 1.7], [3.75, by + 2.62, 0]),
    box([0.1, 0.1, 1.1], [3.7, by + 3.35, 0]),
    rod([5.2, by + 1, 1.9], [5.2, by + 3.1, 1.9], 0.02, 5),
    rod([5.2, by + 1, -1.9], [5.2, by + 3.1, -1.9], 0.02, 5),
  ];
  for (const [x, z, r] of [[2.7, 1.7, 0.42], [2.7, -1.7, 0.42], [4.7, 0.9, 0.26]]) {
    mast.push(place(new THREE.SphereGeometry(r, 24, 16), [x, by + 1.05 + r * 1.2, z]), rod([x, by + 1, z], [x, by + 1.1 + r * 0.5, z], r * 0.55, 14));
  }
  add(merge(mast), house);

  // Aft working deck: drum cradle, tensioner, stern gantry with the overboarding sheave, deck crane
  const work: THREE.BufferGeometry[] = [];
  const [dx, dy] = DRUM;
  for (const s of [1, -1]) {
    work.push(plate([[dx - 1.7, D], [dx - 1.25, D], [dx - 0.1, dy - 0.45], [dx + 0.1, dy - 0.45], [dx + 1.25, D], [dx + 1.7, D], [dx + 0.42, dy + 0.3], [dx - 0.42, dy + 0.3]], 0.2, s * 1.98, 0.03, [[dx, dy, 0.2]]));
    work.push(rod([dx - 0.95, D + 0.75, s * 1.98], [dx + 0.95, D + 0.75, s * 1.98], 0.07, 10));
    // Gantry legs
    const [sx, sy] = SHEAVE;
    work.push(plate([[sx + 1.7, D - 0.05], [sx + 2.15, D - 0.05], [sx + 0.2, sy + 0.32], [sx - 0.2, sy + 0.24], [sx - 0.16, sy - 0.2]], 0.16, s * 0.5, 0.025));
    work.push(rod([sx + 3.0, D, s * 0.5], [sx + 0.25, sy + 0.15, s * 0.5], 0.07, 10));
  }
  work.push(box([0.9, 0.7, 0.7], [dx + 0.3, D + 0.35, 2.35]), box([1.6, 0.5, 1.3], [-11.0, D + 0.25, 0]));
  add(merge(work), paint);
  const crane = [
    rod([-5.0, D, -1.9], [-5.0, D + 2.2, -1.9], 0.24, 16),
    rod([-5.0, D + 2.1, -1.9], [-9.4, D + 4.9, -2.2], 0.12, 10, 0.08),
    rod([-5.0, D + 3.0, -1.9], [-9.4, D + 4.9, -2.2], 0.025, 5),
    rod([-5.0, D + 2.2, -1.9], [-5.0, D + 3.0, -1.9], 0.07, 8),
    rod([-9.4, D + 4.9, -2.2], [-9.4, D + 3.7, -2.2], 0.02, 5),
  ];
  add(merge(crane), paint);
  const edge = (s: number): Vec3[] => Array.from({ length: 9 }, (_, i): Vec3 => { const x = -12.8 + i * 1.18; return [x, deckY(x) + 0.05, s * halfBeam(x) * 0.96]; });
  add(merge([...railing(edge(1), 0.42), ...railing(edge(-1), 0.42)]), bright);

  // Drum: two spoked flanges around a helically wound core
  const drum = new THREE.Group();
  drum.position.set(...DRUM);
  const W = 3.3;
  const spokes: [number, number, number][] = Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * 6.2832) * 1.18, Math.sin((i / 8) * 6.2832) * 1.18, 0.34]);
  const flange = Array.from({ length: 96 }, (_, i): [number, number] => [Math.cos((i / 96) * 6.2832) * 2.12, Math.sin((i / 96) * 6.2832) * 2.12]);
  add(merge([1, -1].map((s) => plate(flange, 0.13, (s * W) / 2, 0.035, spokes))), paint, drum);
  const rows = 26;
  const winding = turned(
    Array.from({ length: rows * 10 + 1 }, (_, i): [number, number] => [-W / 2 + 0.08 + ((W - 0.16) * i) / (rows * 10), DRUM_R]),
    96,
    (x, a) => {
      const f = (((x + W / 2) / (W / rows) + a / 6.2832) % 1 + 1) % 1;
      return -0.062 + 0.062 * Math.sqrt(Math.max(0, 1 - Math.pow(2 * f - 1, 2)));
    }
  );
  winding.computeVertexNormals();
  winding.rotateY(-Math.PI / 2);
  add(winding, rope, drum);
  const hub = [rod([0, 0, -W / 2 - 0.42], [0, 0, W / 2 + 0.42], 0.26, 28)];
  for (const s of [1, -1]) for (let i = 0; i < 12; i++) hub.push(rod([Math.cos((i / 12) * 6.2832) * 0.5, Math.sin((i / 12) * 6.2832) * 0.5, s * (W / 2 + 0.05)], [Math.cos((i / 12) * 6.2832) * 0.5, Math.sin((i / 12) * 6.2832) * 0.5, s * (W / 2 + 0.13)], 0.055, 6));
  for (const s of [1, -1]) for (let i = 0; i < 24; i++) hub.push(rod([Math.cos((i / 24) * 6.2832) * 1.98, Math.sin((i / 24) * 6.2832) * 1.98, s * (W / 2 + 0.05)], [Math.cos((i / 24) * 6.2832) * 1.98, Math.sin((i / 24) * 6.2832) * 1.98, s * (W / 2 + 0.11)], 0.035, 6));
  add(merge(hub), dark, drum);
  group.add(drum);

  const sheave = new THREE.Group();
  sheave.position.set(...SHEAVE);
  const wheel = turned([[-0.2, 0.18], [-0.2, SHEAVE_R + 0.1], [-0.14, SHEAVE_R + 0.12], [-0.05, SHEAVE_R - 0.06], [0.05, SHEAVE_R - 0.06], [0.14, SHEAVE_R + 0.12], [0.2, SHEAVE_R + 0.1], [0.2, 0.18]], 64);
  wheel.rotateY(-Math.PI / 2);
  add(wheel, bright, sheave);
  add(merge([rod([0, 0, -0.62], [0, 0, 0.62], 0.13, 18), ...Array.from({ length: 6 }, (_, i) => box([0.12, 0.5, 0.44], [Math.cos((i / 6) * 6.2832) * 0.4, Math.sin((i / 6) * 6.2832) * 0.4, 0], [0, 0, (i / 6) * 6.2832 - Math.PI / 2]))]), paint, sheave);
  group.add(sheave);

  // Lit windows: one instanced HDR quad per pane, a few cabins dark
  const r = mulberry(77);
  const pane = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff' }), windows.length);
  windows.forEach((w, i) => {
    pane.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(...w.p), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, w.r, 0)), new THREE.Vector3(w.w, w.h, 1)));
    const on = r() > 0.28;
    pane.setColorAt(i, new THREE.Color('#ffc98a').multiplyScalar(on ? 0.9 + 1.5 * r() : 0.04));
  });
  group.add(pane);

  const lamps: Ship['lamps'] = [
    { pos: [-3.35, D + 2.3, 1.9], warm: true, size: 1.5 },
    { pos: [-3.35, D + 2.3, -1.9], warm: true, size: 1.5 },
    { pos: [-5.0, D + 3.1, -1.9], warm: true, size: 1.1 },
    { pos: [3.6, by + 4.25, 0], warm: false, size: 0.9 },
    { pos: [SHEAVE[0] + 0.2, SHEAVE[1] + 0.95, 0.62], warm: true, size: 0.8 },
    { pos: [SHEAVE[0] + 0.2, SHEAVE[1] + 0.95, -0.62], warm: true, size: 0.8 },
  ];
  return { group, drum, sheave, lamps };
}
