import React, { useMemo } from 'react';
import * as THREE from 'three';
import { useSpoken } from '../../../documentary';
import { easeInOutSine, lerp, range } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { mulberry } from '../cable3d/geometry';
import globe from '../cable3d/globeData.json';
import { onGlobe } from '../cable3d/GlobeScene';
import { SceneProps, useClock } from '../cable3d/util';
import { CUES } from './cues';
import { DogsStage, Prim } from './DogsStage';
import type { Strand } from './dogSdf';
import { Dots, Lines } from './Kit';
import { hash } from './moves';
import { CITY_VERT, DOT_FRAG, EARTH_FRAG, HALO_FRAG, LOCAL_VERT } from './shaders';

const W = 2048, H = 1024;
/** Land mask from the Natural Earth coastlines already used by cable3d */
function landMask() {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff';
  g.beginPath();
  for (const r of globe.coast)
    for (let i = 0; i < r.length; i += 2) {
      const x = ((r[i] / 10 + 180) / 360) * W, y = ((90 - r[i + 1] / 10) / 180) * H;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
  g.fill('evenodd');
  const data = g.getImageData(0, 0, W, H).data;
  const land = (lon: number, lat: number) => data[(Math.min(H - 1, Math.floor(((90 - lat) / 180) * H)) * W + (((Math.floor(((lon + 180) / 360) * W) % W) + W) % W)) * 4] > 127;
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return { tex, land };
}
/** Where people, and so dogs, live closest together: [lon, lat, spread in degrees, weight]. Illustrative, not a census */
const HUBS = [
  [78, 24, 11, 1.7], [80, 13, 6, 0.8], [90, 24, 5, 0.9], [115, 32, 11, 1.4], [106, 12, 9, 1.0], [122, 13, 6, 0.8], [110, -7, 6, 0.8], [138, 36, 5, 0.8], [10, 48, 12, 1.5], [33, 50, 12, 0.8], [30, 28, 6, 0.6],
  [6, 9, 10, 1.3], [37, 2, 9, 1.0], [29, -25, 8, 0.9], [-80, 38, 10, 1.4], [-96, 36, 12, 0.8], [-120, 38, 6, 0.8], [-99, 20, 7, 1.2], [-46, -20, 10, 1.5], [-60, -33, 8, 0.9], [-74, 5, 7, 0.9], [-72, -14, 8, 0.6], [146, -34, 8, 0.9], [44, 34, 9, 0.7],
];
function build() {
  const { tex, land } = landMask(), rnd = mulberry(41), n = 13000;
  const p = new Float32Array(n * 3), s = new Float32Array(n * 4), places: [number, number, number][] = [];
  let k = 0;
  while (k < n) {
    const lat = Math.asin(rnd() * 1.86 - 0.9) / (Math.PI / 180), lon = rnd() * 360 - 180;
    if (lat > 71 || lat < -56 || !land(lon, lat)) continue;
    let d = 0.055;
    for (const [a, b, r, w] of HUBS) {
      const dx = ((((lon - a + 540) % 360) + 360) % 360 - 180) * Math.cos((lat * Math.PI) / 180), dy = lat - b;
      d += w * 0.62 * Math.exp(-(dx * dx + dy * dy) / (r * r));
    }
    if (rnd() > d) continue;
    p.set(onGlobe(lon, lat, 1.004), k * 3);
    // Darkness sweeps the planet in broad fronts, ragged at the edge
    const wave = lon < -40 ? 0.10 + 0.25 * Math.abs(Math.sin(lat * 0.05)) : Math.min(1, (lon + 40) / 178 + 0.10 * Math.sin(lat * 0.07));
    const off = Math.min(1, Math.max(0, 0.80 * wave + 0.34 * (rnd() - 0.3)));
    const big = rnd();
    s.set([rnd(), off, 0.0085 + 0.0070 * rnd() + (big > 0.97 ? 0.014 : 0), rnd()], k * 4);
    if (d > 0.4 && rnd() > 0.72) places.push([lon, lat, off]);
    k++;
  }
  const dots = new THREE.BufferGeometry();
  dots.setAttribute('position', new THREE.BufferAttribute(p, 3));
  dots.setAttribute('aSeed', new THREE.BufferAttribute(s, 4));
  // Lifelines: a guide and the person who trusts them
  const ties: Strand[] = [];
  for (let i = 0; i < 9000 && ties.length < 150; i++) {
    const a = places[Math.floor(rnd() * places.length)], b = places[Math.floor(rnd() * places.length)];
    const A = new THREE.Vector3(...onGlobe(a[0], a[1])), B = new THREE.Vector3(...onGlobe(b[0], b[1])), ang = A.angleTo(B);
    if (ang < 0.10 || ang > 0.30) continue;
    const pts: Vec3[] = [], nrm: Vec3[] = [];
    for (let j = 0; j <= 26; j++) {
      const u = j / 26, q = A.clone().lerp(B, u).normalize(), h = 1.004 + ang * 0.34 * Math.sin(Math.PI * u);
      nrm.push([q.x, q.y, q.z]);
      pts.push([q.x * h, q.y * h, q.z * h]);
    }
    ties.push({ pts, nrm, seed: rnd(), order: rnd() });
  }
  return { tex, dots, ties, ball: new THREE.SphereGeometry(1, 160, 110), shell: new THREE.SphereGeometry(1.13, 96, 64) };
}

// ---------------------------------------------------------------- 2. the golden continents go dark
export const Dogs3DGlobalDots: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const g = useMemo(build, []);
  const beat = CUES.globe.heartbeat, people = at('blind', 3.3), lose = at('lose', 5.6), safe = at('safe', 8.1);
  const pulse = Math.exp(-Math.pow((t - beat) * 5.5, 2)) + 0.7 * Math.exp(-Math.pow((t - beat - 0.34) * 6.5, 2));
  const warm = 1 - easeInOutSine(range(t, 1.6, safe));
  const k = easeInOutSine(t / dur);
  const spin: Vec3 = [lerp(0.30, 0.20, k), lerp(-1.62, -3.36, t / dur), 0];
  const camera: CameraState = { position: [0.10, lerp(0.05, -0.10, k), lerp(3.75, 5.15, k)], target: [0.10 * (1 - k), lerp(-0.12, -0.24, k), 0], fov: 40 };
  return (
    <DogsStage camera={camera} bloom={0.95} vignette={0.35} floor={0.2}>
      <Dots n={420} order={-4} each={(i, put) => {
        const a = hash(i, 1) * 6.283, y = hash(i, 2) * 2 - 1, q = Math.sqrt(1 - y * y), b = 0.05 + 0.30 * Math.pow(hash(i, 3), 4);
        put([Math.cos(a) * q * 40, y * 40, -Math.abs(Math.sin(a) * q * 40) - 6], 0.6 * b, 0.75 * b, b, 0.10 + 0.14 * hash(i, 4));
      }} />
      <Prim geo={g.shell} vert={LOCAL_VERT} frag={HALO_FRAG} blend="add" double order={-3} u={{ uWarm: warm }} />
      <Prim geo={g.ball} vert={LOCAL_VERT} frag={EARTH_FRAG} rotation={spin} u={{ uLand: g.tex, uWarm: warm }} />
      <Prim points geo={g.dots} vert={CITY_VERT} frag={DOT_FRAG} blend="add" rotation={spin} u={{ uFrom: 1.7, uTo: safe + 0.5, uPulse: pulse }} />
      <Lines strands={g.ties} rotation={spin} width={0.0034} core={0.9} flow={0.8} head={1.1 * easeInOutSine(range(t, people - 0.7, people + 0.9))} age={Math.max(0, t - lose)} span={1.5} gain={0.85 * range(t, people - 0.7, people)} />
    </DogsStage>
  );
};
