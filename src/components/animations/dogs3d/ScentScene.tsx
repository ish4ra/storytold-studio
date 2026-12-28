import React, { useMemo } from 'react';
import * as THREE from 'three';
import { useSpoken } from '../../../documentary';
import { easeInOutCubic, easeInOutSine, easeOutCubic, lerp, range } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { mulberry } from '../cable3d/geometry';
import { ring, SceneProps, useClock } from '../cable3d/util';
import { CUES } from './cues';
import { DogLight } from './DogLight';
import { DogsStage, Prim } from './DogsStage';
import { NOSE } from './dogSdf';
import type { Strand } from './dogSdf';
import { along, boxes, Dots, Lines } from './Kit';
import { add, breath, hash, mix3 } from './moves';
import { MAZE_FRAG, MODEL_VERT } from './shaders';

const GOAL: Vec3 = [0.12, 0.20, -4.45];
/** Slab walls across the hall: z, opening centre, opening half width */
const WALLS: [number, number, number][] = [[1.1, -0.42, 0.21], [-0.45, 0.46, 0.20], [-1.95, -0.30, 0.19], [-3.35, 0.36, 0.18]];
const FLOOR = 0;

function build() {
  const list: { a: Vec3; b: Vec3; id?: number }[] = [];
  const T = 0.055, Y = 0.50, X = 1.75;
  WALLS.forEach(([z, x, w]) => {
    list.push({ a: [-X, FLOOR, z - T], b: [x - w, Y, z + T] }, { a: [x + w, FLOOR, z - T], b: [X, Y, z + T] });
  });
  // Side partitions and crates: a hall that would take machines hours
  list.push({ a: [0.60, 0, -0.45], b: [0.68, 0.40, 0.55] }, { a: [-0.98, 0, -1.95], b: [-0.90, 0.40, -0.95] }, { a: [0.82, 0, -3.35], b: [0.90, 0.40, -2.45] });
  const crate = (x: number, z: number, s: number, h: number) => list.push({ a: [x - s, 0, z - s], b: [x + s, h, z + s] });
  crate(0.72, 0.10, 0.0, 0.0);
  crate(-0.92, 0.35, 0.15, 0.30); crate(-0.60, 0.12, 0.11, 0.20); crate(1.05, -1.15, 0.17, 0.34); crate(0.25, -1.45, 0.10, 0.17); crate(-1.10, -2.75, 0.16, 0.30); crate(-0.62, -2.95, 0.12, 0.20); crate(1.05, 1.75, 0.18, 0.34);
  const curve = new THREE.CatmullRomCurve3([[0.55, 0.26, 3.6], [0.10, 0.30, 2.2], ...WALLS.flatMap(([z, x]) => [[x, 0.30, z + 0.10], [x, 0.30, z - 0.10]]), [0.24, 0.30, -3.95], GOAL].map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal');
  curve.arcLengthDivisions = 1600;
  const rnd = mulberry(9), strands: Strand[] = [];
  for (let i = 0; i < 58; i++) {
    const a0 = rnd() * 6.283, r0 = 0.03 + 0.13 * Math.sqrt(rnd()), turns = 1.5 + rnd() * 3.5, pts: Vec3[] = [], nrm: Vec3[] = [];
    for (let j = 0; j <= 280; j++) {
      const u = j / 280, p = curve.getPointAt(u);
      // Tight where it slips through an opening, loose in the open rooms, gathered at the goal
      const near = Math.min(...WALLS.map(([z]) => Math.abs(p.z - z)));
      const r = r0 * (0.55 + 0.75 * (1 - Math.exp(-Math.pow(near / 0.34, 2)))) * (1 - 0.85 * Math.pow(u, 14)), a = a0 + u * turns * 6.283;
      pts.push([p.x + Math.cos(a) * r, Math.max(0.02, p.y + Math.sin(a) * r * 0.8), p.z + 0.25 * Math.sin(a * 0.7) * r]);
      nrm.push([Math.cos(a), Math.sin(a), 0]);
    }
    strands.push({ pts, nrm, seed: rnd(), order: rnd() });
  }
  return { model: boxes(list.filter((b) => b.b[1] > 0.01)), floor: boxes([{ a: [-22, -0.02, -22], b: [22, 0, 8] }]), curve, strands, ring: new THREE.TorusGeometry(1, 0.012, 8, 96).rotateX(Math.PI / 2) };
}

// ---------------------------------------------------------------- 3. the trail that finds, and the machines that cannot
export const Dogs3DScentLifeline: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const g = useMemo(build, []);
  const lock = CUES.scent.lock, lose = at('lose', 2.5), machines = at('best', 4.8), nose = at("dog's", 6.8), million = at('three', 8.4);
  const cut = easeInOutSine(range(t, lose - 0.05, lose + 1.9));
  const alive = 1 - cut, head = lerp(0.62, 1.06, easeOutCubic(range(t, 0, lock)));
  const radar = range(t, lose + 1.5, machines + 0.3) * (1 - 0.75 * easeInOutSine(range(t, nose - 0.5, nose + 0.6)));
  // The antenna lurches from bearing to bearing
  const step = (t - machines) * 2.1, sweep = (Math.floor(step) + easeInOutCubic(Math.min(1, (step - Math.floor(step)) * 2.2))) * 0.42 - 1.0;
  const memory = easeInOutSine(range(t, nose - 0.55, nose + 0.45));
  const k = easeInOutSine(t / dur);
  const camera: CameraState = {
    position: add(mix3([0.10, 3.75, 4.35], [0.0, 4.05, 3.65], k), breath(t, 0.012)),
    target: mix3([0.02, 0.0, -1.15], [0.0, 0.0, -1.35], k),
    fov: 43,
  };
  const found = t >= lock ? 1 : 0, dim = 1 - 0.66 * memory;
  const goalGain = found * (0.25 + 0.75 * alive);
  const front = along(g.curve, 0.35 + 0.3 * Math.sin(t * 0.9)), tip = add(GOAL, [0, 0.05, 0]);
  // The head is turned to stand level in front of a camera that looks down into the hall
  const S = 2.0, pitch = -0.62, yaw = 0.98, turn = new THREE.Euler(pitch, yaw, 0);
  const origin = new THREE.Vector3(-0.20, 1.72, 0.95).sub(new THREE.Vector3(0, 0.86, 0.17).multiplyScalar(S).applyEuler(turn)), HEAD: Vec3 = [origin.x, origin.y, origin.z];
  const nv = new THREE.Vector3(...NOSE).multiplyScalar(S).applyEuler(turn).add(origin);
  const nosePt: Vec3 = [nv.x, nv.y, nv.z];
  const u = {
    uDim: dim, uGold: new THREE.Vector4(front[0], front[1], front[2], 0.55 * alive), uGold2: new THREE.Vector4(tip[0], tip[1], tip[2], 1.0 * goalGain + 1.6 * ring(t, lock, 6)),
    uRadar: new THREE.Vector4(-0.25, 2.35, sweep, radar), uPing: Math.floor(t * 5) * 0.19,
  };
  const inhale = memory * range(t, nose - 0.2, million);
  return (
    <DogsStage camera={camera} bloom={0.8} vignette={0.5} floor={0.8}>
      <Prim geo={g.floor} vert={MODEL_VERT} frag={MAZE_FRAG} u={{ ...u, uIsFloor: 1 }} />
      <Prim geo={g.model} vert={MODEL_VERT} frag={MAZE_FRAG} u={{ ...u, uIsFloor: 0 }} />
      <Lines strands={g.strands} width={0.0048} core={0.75} flow={0.9} head={head} cut={cut * 1.14} cold={0} foot={1} gain={0.85 * (1 - range(t, lose + 1.2, lose + 2.1))} />
      {/* Scent molecules riding the trail; when it breaks they lose their way */}
      <Dots n={1500} each={(i, put) => {
        const free = Math.max(0, t - lose - 1.2 * hash(i, 5)), u0 = (hash(i, 1) + t * (0.085 + 0.05 * hash(i, 2)) - free * 0.04) % 1;
        if (u0 > head) return;
        const p = along(g.curve, u0), a = hash(i, 3) * 6.283 + t * 0.8, r = 0.02 + 0.17 * hash(i, 4) + free * 0.16;
        const b = 0.85 * Math.exp(-free * 1.5) * Math.min(1, u0 * 12);
        if (b < 0.01) return;
        put([p[0] + Math.cos(a) * r, Math.max(0.02, p[1] + Math.sin(a) * r * 0.8 + free * free * 0.05), p[2] + 0.1 * Math.sin(a * 2)], b, 0.46 * b, 0.10 * b, 0.012 + 0.020 * hash(i, 6) * hash(i, 7));
      }} />
      {/* The find */}
      <Dots n={3} each={(i, put) => {
        const f = goalGain * (0.9 + 0.1 * Math.sin(t * 5)) * (1 - 0.6 * memory) + (i === 0 ? 1.4 * ring(t, lock, 5) : 0);
        put(GOAL, f * 1.2, f * 0.62, f * 0.20, [0.34, 0.13, 0.9][i] * (i === 2 ? 1 + 2 * range(t, lock, lock + 0.8) : 1));
      }} />
      {/* One memory of the nose that could: up to 300 million receptors gathering light */}
      {memory > 0 ? <DogLight part="head" position={HEAD} yaw={yaw} pitch={pitch} scale={S} gain={0.92 * memory} age={Math.max(0, 1.5 * (1 - memory))} span={0.6} shade={0.75} core={0.12} size={0.0042} /> : null}
      {memory > 0 ? (
        <Dots n={3400} order={12} hidden={false} each={(i, put) => {
          const life = (hash(i, 1) + t * (0.26 + 0.22 * hash(i, 2))) % 1, a = hash(i, 3) * 6.283, spread = 1 - Math.pow(life, 1.6);
          const reach = 0.80 * spread * (0.35 + 0.65 * hash(i, 4)), b = 0.95 * inhale * Math.sin(life * Math.PI) * (hash(i, 8) < 0.35 + 0.65 * range(t, million - 0.4, million + 0.8) ? 1 : 0);
          if (b < 0.01) return;
          const sway = Math.sin(a * 3 + life * 7) * 0.10 * spread;
          put([nosePt[0] + (0.25 + 0.75 * Math.cos(a)) * reach, nosePt[1] + 0.9 * Math.sin(a) * reach + sway * 0.5, nosePt[2] + Math.cos(a) * 0.5 * reach + sway], b, 0.50 * b, 0.13 * b, 0.008 + 0.014 * hash(i, 6) * hash(i, 7));
        }} />
      ) : null}
    </DogsStage>
  );
};
