import React, { useMemo } from 'react';
import * as THREE from 'three';
import { useSpoken } from '../../../documentary';
import { easeInOutCubic, easeInOutSine, easeOutCubic, lerp, range } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { mulberry } from '../cable3d/geometry';
import { SceneProps, useClock } from '../cable3d/util';
import { CUES } from './cues';
import { DogsStage, Prim } from './DogsStage';
import { boxes, Dots } from './Kit';
import { add, breath, hash, mix3 } from './moves';
import { CURTAIN_FRAG, LAND_FRAG, LOCAL_VERT, MODEL_VERT } from './shaders';

const FARM: [number, number, number] = [0, -2.75, 1.42];
const CITY: [number, number, number] = [0, 1.75, 1.30];

function build() {
  const rnd = mulberry(63), list: { a: Vec3; b: Vec3; id?: number; roof?: number }[] = [];
  const barn = (x: number, z: number, w: number, d: number, h: number, r: number) => {
    list.push({ a: [x - w, 0, z - d], b: [x + w, h, z + d], id: 90 }, { a: [x - w * 1.12, h, z - d * 1.08], b: [x + w * 1.12, h + r, z + d * 1.08], id: 40, roof: 1 });
  };
  barn(-0.16, FARM[1] - 0.10, 0.17, 0.24, 0.17, 0.13); barn(0.24, FARM[1] + 0.10, 0.11, 0.15, 0.12, 0.10); barn(0.20, FARM[1] - 0.34, 0.09, 0.11, 0.10, 0.08);
  // Post-and-rail fences on two pasture rings
  for (const [r, n] of [[0.78, 44], [1.42, 84]] as const)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832, x = FARM[0] + Math.cos(a) * r, z = FARM[1] + Math.sin(a) * r;
      list.push({ a: [x - 0.007, 0, z - 0.007], b: [x + 0.007, r > 1 ? 0.085 : 0.065, z + 0.007], id: 41 });
    }
  // City blocks sit between streets on the half-unit grid
  for (let i = -5; i <= 4; i++)
    for (let j = 0; j <= 8; j++) {
      const cx = (i + 0.5) * 0.5, cz = 0.25 + j * 0.5, far = Math.hypot(cx - CITY[0], cz - CITY[1]);
      const tall = 0.10 + 0.46 * Math.pow(rnd(), 1.8) * Math.exp(-far * 0.45);
      const split = rnd() > 0.45, w = 0.170;
      if (split) {
        const h2 = 0.06 + tall * (0.35 + 0.4 * rnd());
        list.push({ a: [cx - w, 0, cz - w], b: [cx - 0.012, tall, cz + w], id: i * 9 + j + 60 }, { a: [cx + 0.012, 0, cz - w], b: [cx + w, h2, cz + w], id: i * 7 + j + 50 });
      } else list.push({ a: [cx - w, 0, cz - w], b: [cx + w, tall, cz + w], id: i * 9 + j + 60 });
    }
  const wall = (r: number) => new THREE.CylinderGeometry(r, r, 1, 150, 1, true).translate(0, 0.5, 0);
  return { model: boxes(list), ground: boxes([{ a: [-9, -0.05, -12], b: [9, 0, 9] }]), farm: wall(FARM[2]), city: wall(CITY[2]) };
}

/** A walker on the street grid: straight runs, square corners, always between the buildings */
function street(i: number, d: number): [number, number] {
  let gx = Math.round((hash(i, 1) - 0.5) * 8), gz = Math.round(hash(i, 2) * 8), left = d + hash(i, 3), x = gx * 0.5, z = gz * 0.5;
  for (let k = 0; left > 0 && k < 24; k++) {
    let dir = Math.floor(hash(i, 10 + k) * 4);
    if ((dir === 0 && gx >= 4) || (dir === 1 && gx <= -4)) dir ^= 1;
    if ((dir === 2 && gz >= 8) || (dir === 3 && gz <= 0)) dir ^= 1;
    const run = Math.min(0.5, left), dx = dir === 0 ? 1 : dir === 1 ? -1 : 0, dz = dir === 2 ? 1 : dir === 3 ? -1 : 0;
    x += dx * run; z += dz * run; left -= run;
    if (run >= 0.5) { gx += dx; gz += dz; }
  }
  return [x + (hash(i, 4) - 0.5) * 0.075, z + (hash(i, 5) - 0.5) * 0.075];
}

// ---------------------------------------------------------------- 4. the golden rings fall and the dark walks in
export const Dogs3DEcosystemRipple: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const g = useMemo(build, []);
  const thud = CUES.ripple.thud, major = at('major', 3.8), dogs = at('dogs', 6.1), clean = at('clean', 6.4), could = at('could', 7.5), boom = at('populations', 8.3);
  const farmFall = easeInOutSine(range(t, thud, thud + 1.1)), cityFall = easeInOutSine(range(t, clean, could));
  const go = easeInOutCubic(range(t, major - 0.85, major + 1.1)), threat = easeInOutSine(range(t, thud + 0.5, thud + 2.6));
  const k = t / dur;
  const camera: CameraState = {
    position: add(mix3([lerp(0.75, 0.35, k * 2), 2.45, 0.75], [lerp(0.9, 0.25, k), lerp(2.75, 2.45, k), lerp(5.05, 4.75, k)], go), breath(t, 0.012)),
    target: mix3([0.02, -0.12, FARM[1] + 0.32], [0.0, -0.25, CITY[1] + 0.42], go),
    fov: 44,
  };
  const u = {
    uDim: 1, uFarm: new THREE.Vector4(...FARM, 1 - farmFall), uCity: new THREE.Vector4(...CITY, 1 - cityFall),
    uThreat: threat, uLamps: 1 - 0.75 * cityFall,
  };
  const swarm = 0.18 * range(t, clean, could) + 0.82 * easeInOutSine(range(t, could, boom + 0.75));
  return (
    <DogsStage camera={camera} bloom={0.85} vignette={0.5}>
      <Prim geo={g.ground} vert={MODEL_VERT} frag={LAND_FRAG} u={{ ...u, uIsFloor: 1 }} />
      <Prim geo={g.model} vert={MODEL_VERT} frag={LAND_FRAG} u={{ ...u, uIsFloor: 0 }} />
      {farmFall < 1 ? <Prim geo={g.farm} vert={LOCAL_VERT} frag={CURTAIN_FRAG} blend="add" double position={[FARM[0], 0, FARM[1]]} scale={[1, 0.48, 1]} u={{ uGain: 0.85, uFall: farmFall }} /> : null}
      {cityFall < 1 && go > 0 ? <Prim geo={g.city} vert={LOCAL_VERT} frag={CURTAIN_FRAG} blend="add" double position={[CITY[0], 0, CITY[1]]} scale={[1, 0.62, 1]} u={{ uGain: 0.75 * go, uFall: cityFall }} /> : null}
      {/* Embers of the fallen rings */}
      <Dots n={900} each={(i, put) => {
        const farm = i % 2 === 0, [cx, cz, r] = farm ? FARM : CITY, a = hash(i, 1) * 6.283, a0 = farm ? thud + 0.9 * hash(i, 2) : lerp(clean, could, hash(i, 2)), age = t - a0;
        if (age < 0 || age > 3) return;
        const b = 0.8 * Math.exp(-age * 1.3);
        put([cx + Math.cos(a) * (r + 0.05 * age), 0.03 + 0.35 * hash(i, 3) * Math.min(1, age * 3) + 0.28 * age * hash(i, 4), cz + Math.sin(a) * (r + 0.05 * age)], b, 0.46 * b, 0.09 * b, 0.014 + 0.018 * hash(i, 5));
      }} />
      {/* The flock draws together */}
      {go < 1 ? <Dots n={64} each={(i, put) => {
        const a = hash(i, 1) * 6.283, r = lerp(0.88 + 0.44 * hash(i, 2), 0.84 + 0.12 * hash(i, 2), threat), w = a + 0.10 * Math.sin(t * 0.7 + i) + threat * 0.25 * Math.sin(a * 3);
        put([FARM[0] + Math.cos(w) * r, 0.028, FARM[1] + Math.sin(w) * r], 0.62, 0.58, 0.48, 0.046);
      }} /> : null}
      {/* Predators in loose packs: silver first, crimson as they cross the line */}
      {go < 1 ? <Dots n={330} each={(i, put) => {
        const pack = Math.floor(i / 11), a = (pack / 30) * 6.283 + (hash(pack, 1) - 0.5) * 0.2 + (hash(i, 2) - 0.5) * 0.24;
        const start = thud + 0.15 + 0.9 * hash(pack, 3), go2 = Math.max(0, t - start), r = Math.max(0.86 + 0.20 * hash(i, 4), 3.05 + 0.6 * hash(i, 5) - 0.86 * go2 - 0.05 * Math.sin(t * 5 + i));
        const near = range(r, 2.2, 1.35), b = (0.30 + 0.75 * near) * range(t, start - 0.6, start) * (0.8 + 0.2 * Math.sin(t * 6 + i * 2));
        const w = a + 0.06 * Math.sin(t * 1.7 + i);
        put([FARM[0] + Math.cos(w) * r, 0.03, FARM[1] + Math.sin(w) * r], lerp(0.55, 1.0, near) * b, lerp(0.62, 0.07, near) * b, lerp(0.78, 0.10, near) * b, 0.036 + 0.014 * hash(i, 6));
      }} /> : null}
      {/* Free roaming dogs: golden lights that keep the streets */}
      {go > 0 ? <Dots n={170} each={(i, put) => {
        const [x, z] = street(i + 5000, t * 0.22 + 2), gone = lerp(clean, could, hash(i, 7)), b = 1.25 * go * (1 - range(t, gone, gone + 0.35)) * (1 + 0.7 * Math.exp(-Math.pow((t - dogs) * 3, 2)));
        put([x, 0.035 + 0.5 * Math.pow(Math.max(0, t - gone), 2), z], b, 0.50 * b, 0.10 * b, 0.050);
      }} /> : null}
      {/* Rats: a few, then every street at once */}
      {t > clean ? <Dots n={3200} each={(i, put) => {
        const on = hash(i, 8);
        if (on > swarm) return;
        const [x, z] = street(i, (t - clean) * (0.42 + 0.5 * hash(i, 9)) + 1.2), b = easeOutCubic(range(swarm, on, on + 0.06)) * (0.45 + 0.5 * hash(i, 6)), red = hash(i, 7) > 0.42;
        put([x, 0.016, z], (red ? 1.0 : 0.62) * b, (red ? 0.055 : 0.68) * b, (red ? 0.085 : 0.82) * b, 0.030 + 0.012 * hash(i, 5));
      }} /> : null}
    </DogsStage>
  );
};
