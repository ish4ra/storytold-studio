import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { clamp01, easeInOutCubic, easeOutCubic, lerp, range } from '../brain3d/Brain3DStage';
import {
  bedY,
  box,
  cyl,
  deckGeometry,
  DIM,
  formworkHalf,
  iBeam,
  merge,
  pierGeometry,
  rebarHoop,
  rockY,
  scatter,
  sheetPilePair,
  stadium,
  stadiumDisc,
  stratum,
  strutCollar,
  strutTube,
  V3,
  workerGeometry,
  worldUV,
} from './geometry';
import { getCofferdamTextures, PbrMaps } from './textures';
import { makeStreamMaterial, makeWaterMaterial, MAX_RIPPLES, pitWaterGeometry, riverGeometry } from './water';

export const SLATE = '#08111B';
export const RIVER = '#38BDF8';
export const AMBER = '#F59E0B';

/** Sheet piles are driven in interlocked pairs: 4 back, 3 right, 3 left, 4 front = 14 pairs (28 sheets) */
export const PAIR_COUNT = 14;
const FRONT_PAIR = 10;

export interface SplashEvent {
  x: number;
  z: number;
  /** Height the droplets leave from (default: river surface) */
  y?: number;
  /** Seconds since the splash (negative = not yet) */
  age: number;
  power: number;
}

/** Everything the diorama can do, as plain values. Scenes and thumbnails only compute this object. */
export interface CofferdamState {
  t: number;
  /** River speed multiplier */
  flow?: number;
  /** Extra luminosity of the river body (thumbnails) */
  waterGlow?: number;
  /** Height offset of each sheet-pile pair (0 = fully driven, null = not in shot) */
  pileOffset?: (pair: number) => number | null;
  /** 0..1 impact heat on a pair */
  pileGlow?: (pair: number) => number;
  /** Crane block height above the pair head (null = no crane) */
  craneLift?: (pair: number) => number | null;
  /** Vertical squash of the piles (hook scene shows a short hovering ring) */
  pileScale?: number;
  /** 0 = front wall in place, 1 = cut away on the section plane */
  frontCut?: number;
  /** Amber guide frame riding on the piles (hook ring) */
  guideFrame?: number | null;
  /** 0..1 waler frames travel to the wall, 0..1 struts telescope out */
  walers?: number;
  struts?: number;
  braceLift?: number;
  strutLift?: number;
  /** Water level inside the footprint (null = drained) */
  pitWater?: number | null;
  pitFoam?: number;
  /** Discharge pump presence; jet = its outflow, inflow = river let back in through the left wall */
  pump?: number;
  jet?: number;
  inflow?: number;
  /** Mud excavation 0..1 (1 = bare bedrock) */
  mud?: number;
  workers?: number;
  workLights?: number;
  /** Rebar: footing mat, starter-bar height 0..1, hoop count (fractional = one arriving) */
  rebarMat?: number;
  rebarBars?: number;
  rebarHoops?: number;
  /** Formwork presence 0..1 and opening 0..1 */
  form?: number;
  formOpen?: number;
  /** Top of the concrete (null = none) and curing 0..1 */
  concrete?: number | null;
  cure?: number;
  tremie?: boolean;
  riprap?: number;
  /** Deck height above its bearings (null = not in shot) and lamp glow */
  deck?: number | null;
  lamps?: number;
  splashes?: SplashEvent[];
}

function radialGlow(): THREE.DataTexture {
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const d = Math.hypot(x - 31.5, y - 31.5) / 31.5;
      const v = 255 * Math.pow(Math.max(0, 1 - d), 2.6);
      data.set([255, 255, 255, v], (y * n + x) * 4);
    }
  }
  const tex = new THREE.DataTexture(data, n, n);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

const HOOPS = 36;
const LEVELS = [4.2, 2.45, 0.75];

const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const P = new THREE.Vector3();
const S = new THREE.Vector3();
const C = new THREE.Color();

function compose(p: V3, rot: V3 = [0, 0, 0], scale: V3 | number = 1): THREE.Matrix4 {
  Q.setFromEuler(E.set(...rot));
  P.set(...p);
  if (typeof scale === 'number') S.setScalar(scale);
  else S.set(...scale);
  return M.compose(P, Q, S);
}

interface PairSpec {
  pos: V3;
  rotY: number;
  mid: [number, number];
}

const W_FRONT = (DIM.pitX * 2) / 4;
const W_SIDE = DIM.pitZ / 3;
/** The front wall stands just proud of the section plane so it reads against the soil layers */
const FRONT_Z = 0.13;

const PAIRS: PairSpec[] = Array.from({ length: PAIR_COUNT }, (_, i) => {
  if (i < 4) {
    const x = -DIM.pitX + i * W_FRONT;
    return { pos: [x, 0, -DIM.pitZ], rotY: 0, mid: [x + W_FRONT / 2, -DIM.pitZ] };
  }
  if (i < 7) {
    const z = -DIM.pitZ + (i - 4) * W_SIDE;
    return { pos: [DIM.pitX, 0, z], rotY: -Math.PI / 2, mid: [DIM.pitX, z + W_SIDE / 2] };
  }
  if (i < FRONT_PAIR) {
    const z = -(i - 7) * W_SIDE;
    return { pos: [-DIM.pitX, 0, z], rotY: Math.PI / 2, mid: [-DIM.pitX, z - W_SIDE / 2] };
  }
  const x = -DIM.pitX + (i - FRONT_PAIR) * W_FRONT;
  return { pos: [x, 0, FRONT_Z], rotY: 0, mid: [x + W_FRONT / 2, FRONT_Z] };
});
export const pairMid = (i: number): [number, number] => PAIRS[i].mid;

const pbr = (maps: PbrMaps, o: THREE.MeshStandardMaterialParameters, bump = 1): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ map: maps.map, bumpMap: maps.bumpMap, bumpScale: bump, ...o });

/** Imperative rig: built once per canvas, then posed from a CofferdamState on every frame. */
export class CofferdamRig {
  readonly group = new THREE.Group();
  private readonly disposables: { dispose: () => void }[] = [];
  private readonly river: THREE.Mesh;
  private readonly pit: THREE.Mesh;
  private readonly piles: THREE.InstancedMesh;
  private readonly frontPiles: THREE.InstancedMesh;
  private readonly corners: THREE.InstancedMesh;
  private readonly cutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 20);
  private readonly cutLine: THREE.Mesh;
  private readonly crane: THREE.InstancedMesh;
  private readonly cable: THREE.InstancedMesh;
  private readonly guide: THREE.Group;
  private readonly guideRays: THREE.LineSegments;
  private readonly walers: { mesh: THREE.Object3D; home: V3; out: V3 }[] = [];
  private readonly struts: { tube: THREE.Mesh; a: THREE.Mesh; b: THREE.Mesh; y: number; z: number }[] = [];
  private readonly pumpGroup = new THREE.Group();
  private readonly jet: THREE.InstancedMesh;
  private readonly streamOut: THREE.Mesh;
  private readonly streamIn: THREE.Mesh;
  private readonly mudTiles: THREE.InstancedMesh;
  private readonly mudInfo: { x: number; y: number; z: number; delay: number; spin: number; crew: boolean }[];
  private readonly workers: { g: THREE.Group; x: number; z: number; rot: number }[] = [];
  private readonly lights: THREE.Group = new THREE.Group();
  private readonly lampMat: THREE.MeshBasicMaterial;
  private readonly pitLights: THREE.PointLight[] = [];
  private readonly mat: THREE.InstancedMesh;
  private readonly bars: THREE.InstancedMesh;
  private readonly hoops: THREE.InstancedMesh;
  private readonly formL = new THREE.Group();
  private readonly formR = new THREE.Group();
  private readonly formSkin: THREE.MeshStandardMaterial;
  private readonly formRib: THREE.MeshStandardMaterial;
  private readonly pier: THREE.Mesh;
  private readonly pierPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  private readonly pierMat: THREE.MeshStandardMaterial;
  private readonly wetMat: THREE.MeshStandardMaterial;
  private readonly discs: { foot: THREE.Mesh; shaft: THREE.Mesh; cap: THREE.Mesh };
  private readonly tremie = new THREE.Group();
  private readonly tremiePipe: THREE.Mesh;
  private readonly tremieStream: THREE.Mesh;
  private readonly riprap: THREE.InstancedMesh;
  private readonly riprapInfo: { p: V3; r: V3; s: V3; delay: number }[];
  private readonly deck = new THREE.Group();
  private readonly deckLampMat: THREE.MeshBasicMaterial;
  private readonly deckGlow: THREE.PointLight;
  private readonly lampGlow: THREE.SpriteMaterial;
  private readonly slings: THREE.InstancedMesh;
  private readonly drops: THREE.InstancedMesh;
  private readonly streaks: THREE.InstancedMesh;
  private readonly streakInfo: { x: number; y: number; z: number; s: number; v: number }[];

  constructor() {
    const tex = getCofferdamTextures();
    const { hx, depth, pitX, pitZ, rockTop, base, water, pierZ } = DIM;

    const siltMat = pbr(tex.silt, { roughness: 0.94, metalness: 0 }, 2.4);
    const rockMat = pbr(tex.rock, { roughness: 0.82, metalness: 0.02 }, 3);
    const deepRockMat = pbr(tex.rock, { roughness: 0.88, metalness: 0.02, color: '#7d8a99' }, 3);
    const steelMat = pbr(tex.steel, { color: '#b4c3d1', roughness: 0.4, metalness: 0.7 }, 0.6);
    const frontSteel = steelMat.clone();
    frontSteel.clippingPlanes = [this.cutPlane];
    const amberMat = new THREE.MeshStandardMaterial({ color: '#F0930A', roughness: 0.38, metalness: 0.35 });
    const darkSteel = new THREE.MeshStandardMaterial({ color: '#4b5a69', roughness: 0.42, metalness: 0.75 });
    const rebarMatl = new THREE.MeshStandardMaterial({ color: '#c9b8a4', roughness: 0.27, metalness: 0.92 });
    this.pierMat = pbr(tex.concrete, { roughness: 0.78, metalness: 0 }, 1.4);
    this.pierMat.clippingPlanes = [this.pierPlane];
    this.wetMat = pbr(tex.concrete, { color: '#8d9296', roughness: 0.24, metalness: 0.05 }, 1);

    // ---- Ground: silt over stratified bedrock, sliced on the section plane ----
    const deepY = (x: number) => -1.95 + 0.09 * Math.sin(x * 1.4 + 0.5) + 0.03 * Math.sin(x * 5.1);
    this.add(new THREE.Mesh(stratum(-hx, hx, -depth, 0, rockY, deepY, 0.36), rockMat), true, true);
    this.add(new THREE.Mesh(stratum(-hx, hx, -depth, 0, deepY, () => base, 0.3), deepRockMat), true, true);
    this.add(
      new THREE.Mesh(
        merge([
          stratum(-hx, -pitX, -depth, 0, bedY, rockY, 0.42),
          stratum(pitX, hx, -depth, 0, bedY, rockY, 0.42),
          stratum(-pitX, pitX, -depth, -pitZ, bedY, rockY, 0.42),
        ]),
        siltMat
      ),
      true,
      true
    );

    // Boulders resting on the riverbed
    const rough = new THREE.IcosahedronGeometry(1, 1);
    const bp = rough.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const k = 1 + 0.16 * Math.sin(bp.getX(i) * 7.1 + bp.getY(i) * 5.3 + bp.getZ(i) * 9.7);
      bp.setXYZ(i, bp.getX(i) * k, bp.getY(i) * k * 0.72, bp.getZ(i) * k);
    }
    rough.computeVertexNormals();
    const boulder = worldUV(rough, 0.5);
    const stones = this.instanced(boulder, rockMat, 70);
    scatter(70, 77, (rng, i) => {
      let x = 0;
      let z = 0;
      do {
        x = (rng() * 2 - 1) * (hx - 0.12);
        z = -0.14 - rng() * (depth - 0.3);
      } while (Math.abs(x) < pitX + 0.22 && z > -pitZ - 0.24);
      const s = 0.035 + 0.13 * rng() * rng();
      stones.setMatrixAt(i, compose([x, bedY(x) + s * 0.25, z], [rng() * 3, rng() * 6, rng() * 3], s));
    });

    // Architect's section outline
    const edge = new THREE.LineSegments(
      new THREE.EdgesGeometry(
        new THREE.BoxGeometry(hx * 2, water - base, depth).translate(0, (water + base) / 2, -depth / 2)
      ),
      new THREE.LineBasicMaterial({ color: RIVER, transparent: true, opacity: 0.2 })
    );
    this.group.add(edge);
    this.disposables.push(edge.geometry, edge.material as THREE.Material);

    // ---- Water ----
    const dims = { hx, depth, pitX, pitZ, bedY: (x: number) => bedY(x), pitBottom: rockTop };
    this.river = this.add(new THREE.Mesh(riverGeometry(dims), makeWaterMaterial()));
    this.pit = this.add(new THREE.Mesh(pitWaterGeometry(dims), makeWaterMaterial()));
    this.river.renderOrder = 5;
    this.pit.renderOrder = 4;

    // ---- Sheet piles ----
    const pile = sheetPilePair(W_FRONT, DIM.pileLen);
    this.piles = this.instanced(pile, steelMat, FRONT_PAIR);
    this.frontPiles = this.instanced(pile, frontSteel, PAIR_COUNT - FRONT_PAIR);
    this.corners = this.instanced(worldUV(box(0.17, DIM.pileLen, 0.17, [0, DIM.pileLen / 2, 0]), 0.55), steelMat, 4);
    this.cutLine = this.add(
      new THREE.Mesh(
        new THREE.BoxGeometry(pitX * 2 + 0.3, 0.022, 0.02),
        new THREE.MeshBasicMaterial({ color: '#9be4ff', toneMapped: false })
      )
    );
    this.crane = this.instanced(
      merge([
        box(0.46, 0.3, 0.24, [0, 0.24, 0]),
        box(0.12, 0.22, 0.09, [-0.12, 0.02, 0]),
        box(0.12, 0.22, 0.09, [0.12, 0.02, 0]),
        cyl(0.07, 0.12, [0, 0.45, 0], 'x', 14),
      ]),
      amberMat,
      PAIR_COUNT
    );
    this.cable = this.instanced(
      merge([cyl(0.011, 14, [-0.05, 7.4, 0], 'y', 5), cyl(0.011, 14, [0.05, 7.4, 0], 'y', 5)]),
      darkSteel,
      PAIR_COUNT
    );

    // Hovering guide frame used by the hook ring
    this.guide = new THREE.Group();
    const longBeam = iBeam(pitX * 2 + 0.75, 0.24, 0.2);
    const shortBeam = iBeam(pitZ + 0.75, 0.24, 0.2);
    [
      [longBeam, 0, FRONT_Z + 0.24, 0],
      [longBeam, 0, -pitZ - 0.27, 0],
      [shortBeam, pitX + 0.27, -pitZ / 2, Math.PI / 2],
      [shortBeam, -pitX - 0.27, -pitZ / 2, Math.PI / 2],
    ].forEach(([g, x, z, r]) => {
      const m = new THREE.Mesh(g as THREE.BufferGeometry, amberMat);
      m.position.set(x as number, 0, z as number);
      m.rotation.y = r as number;
      m.castShadow = m.receiveShadow = true;
      this.guide.add(m);
    });
    this.group.add(this.guide);
    this.disposables.push(longBeam, shortBeam, amberMat, darkSteel);
    const rays = new THREE.BufferGeometry().setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [
          [-pitX, 0.02],
          [pitX, 0.02],
          [pitX, -pitZ],
          [-pitX, -pitZ],
        ].flatMap(([x, z], i, all) => {
          const [x2, z2] = all[(i + 1) % 4];
          return [x, 0, z, x, 1, z, x, 0, z, x2, 0, z2];
        }),
        3
      )
    );
    this.guideRays = new THREE.LineSegments(
      rays,
      new THREE.LineBasicMaterial({ color: AMBER, transparent: true, opacity: 0.6, depthTest: false })
    );
    this.guideRays.renderOrder = 8;
    this.group.add(this.guideRays);
    this.disposables.push(rays, this.guideRays.material as THREE.Material);

    // ---- Bracing: walers against three walls, tubular cross struts, corner knees ----
    const inner = 0.24;
    const backLen = (pitX - inner) * 2 + 0.17;
    const sideLen = pitZ - inner;
    const backG = iBeam(backLen);
    const sideG = iBeam(sideLen);
    const kneeG = iBeam(0.86, 0.15, 0.13);
    const tubeG = strutTube(1);
    const collarG = strutCollar();
    this.disposables.push(backG, sideG, kneeG, tubeG, collarG);
    const placed = (g: THREE.BufferGeometry, home: V3, rot: number, out: V3) => {
      const m = new THREE.Mesh(g, amberMat);
      m.rotation.y = rot;
      m.castShadow = m.receiveShadow = true;
      this.group.add(m);
      this.walers.push({ mesh: m, home, out });
    };
    LEVELS.forEach((y) => {
      placed(backG, [0, y, -pitZ + inner], 0, [0, 0, 1]);
      placed(sideG, [pitX - inner, y, -sideLen / 2], Math.PI / 2, [-1, 0, 0]);
      placed(sideG, [-pitX + inner, y, -sideLen / 2], Math.PI / 2, [1, 0, 0]);
      placed(kneeG, [pitX - inner - 0.3, y, -pitZ + inner + 0.3], -Math.PI / 4, [-0.8, 0, 0.8]);
      placed(kneeG, [-pitX + inner + 0.3, y, -pitZ + inner + 0.3], Math.PI / 4, [0.8, 0, 0.8]);
      [-0.4, -2.2].forEach((z) => {
        const tube = new THREE.Mesh(tubeG, amberMat);
        const a = new THREE.Mesh(collarG, darkSteel);
        const b = new THREE.Mesh(collarG, darkSteel);
        [tube, a, b].forEach((m) => {
          m.castShadow = m.receiveShadow = true;
          this.group.add(m);
        });
        this.struts.push({ tube, a, b, y, z });
      });
    });

    // ---- Dewatering pump: riser pipe over the left wall, discharging into the river ----
    const pipePath = new THREE.CatmullRomCurve3(
      [
        [-1.28, 0.2, -2.0],
        [-1.28, 1.6, -2.0],
        [-1.28, 4.5, -2.0],
        [-1.36, 5.02, -2.0],
        [-1.7, 5.2, -2.0],
        [-2.05, 5.08, -2.0],
        [-2.2, 4.78, -2.0],
      ].map((p) => new THREE.Vector3(...(p as V3))),
      false,
      'centripetal'
    );
    const pipe = new THREE.Mesh(
      merge([
        new THREE.TubeGeometry(pipePath, 90, 0.085, 14, false),
        ...[0.9, 2.0, 3.5].map((y) => cyl(0.115, 0.05, [-1.28, y, -2.0], 'y', 16)),
        cyl(0.12, 0.07, [-2.17, 4.84, -2.0], 'y', 16),
      ]),
      new THREE.MeshStandardMaterial({ color: '#c7d2dc', roughness: 0.3, metalness: 0.75 })
    );
    const pumpBody = new THREE.Mesh(
      merge([cyl(0.19, 0.42, [-1.28, 0.27, -2.0], 'y', 20), cyl(0.23, 0.07, [-1.28, 0.05, -2.0], 'y', 20)]),
      amberMat
    );
    [pipe, pumpBody].forEach((m) => {
      m.castShadow = m.receiveShadow = true;
      this.pumpGroup.add(m);
    });
    this.group.add(this.pumpGroup);
    this.disposables.push(pipe.geometry, pipe.material as THREE.Material, pumpBody.geometry);
    const dropG = new THREE.IcosahedronGeometry(1, 1);
    const dropMat = new THREE.MeshStandardMaterial({
      color: '#bfeaff',
      roughness: 0.12,
      metalness: 0.1,
      emissive: '#1b7fb0',
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.86,
    });
    // Solid tongues of moving water; loose droplets are layered on top
    const stream = (from: V3, vx: number, vy: number, vz: number, g: number, T: number, r0: number, r1: number) => {
      const pts = Array.from({ length: 15 }, (_, i) => {
        const a = (T * i) / 14;
        return new THREE.Vector3(from[0] + vx * a, from[1] + vy * a - g * a * a, from[2] + vz * a);
      });
      const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 1, 14, false);
      // TubeGeometry has one radius: re-inflate each ring along its normal
      const pos = geo.attributes.position;
      const nor = geo.attributes.normal;
      const uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const k = 1 - lerp(r0, r1, uv.getX(i));
        pos.setXYZ(i, pos.getX(i) - nor.getX(i) * k, pos.getY(i) - nor.getY(i) * k, pos.getZ(i) - nor.getZ(i) * k);
      }
      const mesh = this.add(new THREE.Mesh(geo, makeStreamMaterial()));
      mesh.renderOrder = 6;
      return mesh;
    };
    this.streamOut = stream([-2.2, 4.8, -2.0], -0.62, -0.9, 0, 3.4, 0.4, 0.085, 0.13);
    this.streamIn = stream([-1.62, 3.35, -0.72], 1.15, 0, -0.1, 3.6, 1.14, 0.13, 0.24);
    this.jet = this.instanced(dropG, dropMat, 90, false);
    this.drops = this.instanced(dropG, dropMat, 220, false);
    this.jet.renderOrder = this.drops.renderOrder = 7;

    // ---- Mud inside the footprint, cut into lifts ----
    const tx = 8;
    const tz = 6;
    const ty = 2;
    const tw = (pitX * 2 - 0.02) / tx;
    const td = (pitZ - 0.02) / tz;
    const th = -rockTop / ty;
    const tile = worldUV(new THREE.BoxGeometry(tw, th, td), 0.42);
    this.mudInfo = [];
    const rngMud = scatter(tx * tz * ty, 5, (rng) => [rng(), rng()]);
    for (let y = 0; y < ty; y++) {
      for (let z = 0; z < tz; z++) {
        for (let x = 0; x < tx; x++) {
          const k = this.mudInfo.length;
          // The strip the crew stands on is dug last and sinks under them instead of lifting
          const crew = z === 0 && x >= 5;
          this.mudInfo.push({
            crew,
            x: -pitX + 0.01 + tw * (x + 0.5),
            y: -th * (y + 0.5),
            z: -0.004 - td * (z + 0.5),
            delay: crew ? 0.48 + 0.5 * y : y * 0.42 + 0.3 * (x / tx) + 0.1 * (z / tz) + 0.07 * rngMud[k][0],
            spin: rngMud[k][1] - 0.5,
          });
        }
      }
    }
    // Per-tile UV shift keeps the section face continuous instead of repeating one tile
    const mudMat = siltMat.clone();
    mudMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        #ifdef USE_INSTANCING
          vec2 tileShift = (abs(normal.y) > 0.5 ? vec2(instanceMatrix[3].x, instanceMatrix[3].z)
            : abs(normal.x) > 0.5 ? vec2(instanceMatrix[3].z, instanceMatrix[3].y)
            : vec2(instanceMatrix[3].x, instanceMatrix[3].y)) * 0.42;
          vMapUv += tileShift;
          vBumpMapUv += tileShift;
        #endif`
      );
    };
    this.mudTiles = this.instanced(tile, mudMat, this.mudInfo.length);

    // ---- Scale figures ----
    const vestMat = new THREE.MeshStandardMaterial({ color: '#ff8a1f', roughness: 0.7, emissive: '#ff7a00', emissiveIntensity: 0.12 });
    const trouser = new THREE.MeshStandardMaterial({ color: '#22303f', roughness: 0.85 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#b98a68', roughness: 0.7 });
    const helmetMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 });
    this.disposables.push(vestMat, trouser, skinMat, helmetMat);
    [
      { x: 1.38, z: -0.32, rot: -0.9 },
      { x: 1.1, z: -0.19, rot: -0.35 },
      { x: 0.66, z: -0.24, rot: 0.55 },
    ].forEach((w, i) => {
      const g = new THREE.Group();
      const parts = workerGeometry(i === 1 ? 1 : i === 2 ? -1 : 0.4);
      (
        [
          [parts.vest, vestMat],
          [parts.dark, trouser],
          [parts.skin, skinMat],
          [parts.helmet, helmetMat],
        ] as [THREE.BufferGeometry, THREE.Material][]
      ).forEach(([geo, m]) => {
        const mesh = new THREE.Mesh(geo, m);
        mesh.castShadow = mesh.receiveShadow = true;
        g.add(mesh);
        this.disposables.push(geo);
      });
      this.group.add(g);
      this.workers.push({ g, ...w });
    });

    // ---- Work lights hung on the walers (warm pit) ----
    this.lampMat = new THREE.MeshBasicMaterial({ color: '#ffc878', toneMapped: false });
    const lampG = box(0.15, 0.06, 0.05);
    const cowlG = box(0.21, 0.12, 0.06);
    [
      [-0.95, 2.62, -pitZ + 0.4],
      [0.95, 2.62, -pitZ + 0.4],
      [0, 0.95, -pitZ + 0.4],
    ].forEach(([x, y, z], i) => {
      const cowl = new THREE.Mesh(cowlG, darkSteel);
      cowl.position.set(x, y, z);
      const lamp = new THREE.Mesh(lampG, this.lampMat);
      lamp.position.set(x, y, z + 0.03);
      this.lights.add(cowl, lamp);
      const pl = new THREE.PointLight('#ffa040', 0, 6.5, 1.5);
      pl.position.set(x * 0.8, y - 0.1, i === 2 ? -0.35 : z + 0.75);
      this.pitLights.push(pl);
      this.group.add(pl);
    });
    this.group.add(this.lights);
    this.disposables.push(this.lampMat, lampG, cowlG);

    // ---- Rebar: two-way footing mat, vertical bars, stacked hoops ----
    const barG = cyl(0.019, 1, [0, 0.5, 0], 'y', 7);
    this.mat = this.instanced(barG, rebarMatl, 60);
    this.bars = this.instanced(barG, rebarMatl, 34);
    this.hoops = this.instanced(rebarHoop(DIM.shaftA, DIM.shaftR - 0.1, 0.0145), rebarMatl, HOOPS);

    // ---- Formwork + concrete ----
    this.formSkin = new THREE.MeshStandardMaterial({
      color: '#a8dcf5',
      roughness: 0.08,
      metalness: 0.15,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.formRib = new THREE.MeshStandardMaterial({ color: '#5f7183', roughness: 0.35, metalness: 0.85, transparent: true });
    ([[this.formL, -1], [this.formR, 1]] as [THREE.Group, 1 | -1][]).forEach(([g, side]) => {
      const { skin, ribs } = formworkHalf(side);
      const a = new THREE.Mesh(skin, this.formSkin);
      const b = new THREE.Mesh(ribs, this.formRib);
      a.renderOrder = 3;
      b.castShadow = true;
      g.add(a, b);
      this.group.add(g);
      this.disposables.push(skin, ribs);
    });
    this.disposables.push(this.formSkin, this.formRib);
    this.pier = this.add(new THREE.Mesh(pierGeometry(), this.pierMat), true, true);
    const flat = (w: number, d: number) => worldUV(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), 0.42);
    this.discs = {
      foot: this.add(new THREE.Mesh(flat(2.5, 1.9), this.wetMat), false, true),
      shaft: this.add(new THREE.Mesh(stadiumDisc(), this.wetMat), false, true),
      cap: this.add(new THREE.Mesh(flat(1, 1), this.wetMat), false, true),
    };
    this.tremiePipe = new THREE.Mesh(merge([cyl(0.1, 14, [0, 7, 0], 'y', 18), cyl(0.13, 0.08, [0, 0.05, 0], 'y', 18)]), amberMat);
    this.tremieStream = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.1, 1, 14).translate(0, 0.5, 0), this.wetMat);
    this.tremie.add(this.tremiePipe, this.tremieStream);
    this.tremie.position.set(0, 0, pierZ);
    this.tremiePipe.castShadow = true;
    this.group.add(this.tremie);
    this.disposables.push(this.tremiePipe.geometry, this.tremieStream.geometry);

    // ---- Riprap scour protection packed around the footing ----
    this.riprapInfo = scatter(250, 404, (rng) => {
      const s = 0.13 + 0.12 * rng();
      const x = (rng() * 2 - 1) * (pitX - 0.14);
      const z = -0.36 - rng() * (pitZ - 0.62);
      const onFoot = Math.abs(x) < 1.3 && Math.abs(z - pierZ) < 1.0;
      const nearShaft = Math.abs(x) < 1.0 && Math.abs(z - pierZ) < 0.6;
      const lift = onFoot ? 0.62 : 0.02;
      const y = rockTop + lift + s * 0.55 + Math.sqrt(rng()) * (onFoot ? 0.36 : 0.86);
      return {
        p: [nearShaft ? Math.sign(x || 1) * (1.05 + 0.4 * rng()) : x, Math.min(y, -0.06), z] as V3,
        r: [rng() * 6, rng() * 6, rng() * 6] as V3,
        s: [s, s * 0.85, s * 0.95] as V3,
        delay: rng() * 0.45 + (y - rockTop) * 0.4,
      };
    });
    this.riprap = this.instanced(boulder, rockMat, this.riprapInfo.length);

    // ---- Bridge deck ----
    const d = deckGeometry(hx * 2 + 0.2);
    const deckConc = pbr(tex.concrete, { roughness: 0.74, metalness: 0, color: '#eef2f5' }, 1.2);
    this.deckLampMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
    (
      [
        [d.concrete, deckConc],
        [d.steel, darkSteel],
        [d.road, new THREE.MeshStandardMaterial({ color: '#2a323b', roughness: 0.9 })],
        [d.paint, new THREE.MeshStandardMaterial({ color: '#f3f6f8', roughness: 0.7 })],
        [d.lamps, this.deckLampMat],
        [merge([box(0.5, 0.09, 0.4, [-0.42, -0.045, 0]), box(0.5, 0.09, 0.4, [0.42, -0.045, 0])]), darkSteel],
      ] as [THREE.BufferGeometry, THREE.Material][]
    ).forEach(([g, m]) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = mesh.receiveShadow = true;
      this.deck.add(mesh);
      this.disposables.push(g, m);
    });
    this.deckGlow = new THREE.PointLight('#ffc27a', 0, 5, 1.6);
    this.deckGlow.position.set(0, 1.6, -0.6);
    this.deck.add(this.deckGlow);
    this.lampGlow = new THREE.SpriteMaterial({
      map: radialGlow(),
      color: '#ffc77d',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
    });
    [-2.55, 0, 2.55].forEach((x) => {
      const glow = new THREE.Sprite(this.lampGlow);
      glow.position.set(x, 1.89, -0.74);
      glow.scale.setScalar(0.95);
      glow.renderOrder = 9;
      this.deck.add(glow);
    });
    this.group.add(this.deck);
    this.disposables.push(this.lampGlow.map as THREE.Texture, this.lampGlow);
    // Crane slings: 2 per strut + 4 on the deck
    this.slings = this.instanced(cyl(0.012, 16, [0, 8, 0], 'y', 5), darkSteel, 16, false);

    // ---- Current streaks drifting through the river ----
    this.streakInfo = scatter(150, 909, (rng) => ({
      x: rng(),
      y: 0.18 + rng() * 3.6,
      z: -0.05 - rng() * (depth - 0.15),
      s: 0.5 + rng(),
      v: 0.55 + 0.7 * rng(),
    }));
    this.streaks = this.instanced(
      new THREE.BoxGeometry(1, 0.012, 0.012),
      new THREE.MeshBasicMaterial({ color: '#c9f0ff', transparent: true, opacity: 0.4, depthWrite: false }),
      150,
      false
    );
    this.streaks.renderOrder = 6;
  }

  private add<T extends THREE.Mesh>(m: T, cast = false, receive = false): T {
    m.castShadow = cast;
    m.receiveShadow = receive;
    this.group.add(m);
    this.disposables.push(m.geometry, m.material as THREE.Material);
    return m;
  }

  private instanced(g: THREE.BufferGeometry, m: THREE.Material, n: number, shadow = true): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(g, m, n);
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = shadow;
    for (let i = 0; i < n; i++) mesh.setMatrixAt(i, hidden);
    this.group.add(mesh);
    this.disposables.push(g, m, mesh);
    return mesh;
  }

  pose(s: CofferdamState): void {
    const { t } = s;
    const flow = s.flow ?? 1;
    const { hx, pitX, pitZ, water, pileToe, pileLen, rockTop, footTop, shaftTop, pierTop, pierZ } = DIM;

    // ---- Water ----
    const events = (s.splashes ?? []).filter((e) => e.age >= 0 && e.age < 4).slice(-MAX_RIPPLES);
    const pilesUp = s.pileOffset ? s.pileOffset(0) : null;
    const standing = pilesUp !== null && pilesUp < 1.2;
    const last = s.pileOffset ? s.pileOffset(PAIR_COUNT - 1) : null;
    const sealedK = last === null ? 0 : 1 - clamp01(last / 1.2);
    const pit = s.pitWater === undefined ? water : s.pitWater;
    [this.river, this.pit].forEach((mesh, k) => {
      const u = (mesh.material as THREE.ShaderMaterial).uniforms;
      u.uGlow.value = s.waterGlow ?? 0;
      u.uTime.value = t;
      u.uFlow.value = flow;
      const open = 0.8 + 0.35 * flow;
      u.uAmp.value = k === 1 && pilesUp !== null ? lerp(0.35, open, clamp01(pilesUp / 3)) : open;
      u.uFloor.value = k === 1 ? ((s.mud ?? 0) > 0.5 ? rockTop : 0) : -10;
      u.uLevel.value = k === 1 ? (pit ?? 0) : water;
      u.uFoam.value = k === 1 ? (s.pitFoam ?? 0) : 0;
      (u.uPit.value as THREE.Vector4).set(-pitX - 0.12, pitX + 0.12, -pitZ - 0.12, k === 0 ? sealedK : 0);
      (u.uRipples.value as THREE.Vector4[]).forEach((v, i) => {
        const e = events[i];
        if (e) v.set(e.x, e.z, e.age, e.power);
        else v.set(0, 0, 0, 0);
      });
    });
    this.pit.visible = pit !== null && pit > rockTop + 0.02;

    // ---- Sheet piles, crane rig and corner posts ----
    const ps = s.pileScale ?? 1;
    const glowOf = s.pileGlow ?? (() => 0);
    const pileY = (i: number) => {
      const o = s.pileOffset ? s.pileOffset(i) : null;
      return o === null ? null : pileToe + o;
    };
    PAIRS.forEach((p, i) => {
      const mesh = i < FRONT_PAIR ? this.piles : this.frontPiles;
      const k = i < FRONT_PAIR ? i : i - FRONT_PAIR;
      const y = pileY(i);
      mesh.setMatrixAt(k, y === null ? hidden : compose([p.pos[0], y, p.pos[2]], [0, p.rotY, 0], [1, ps, 1]));
      const g = glowOf(i);
      mesh.setColorAt(k, C.setRGB(1 + g * 2.6, 1 + g * 1.5, 1 + g * 0.55));
      const lift = s.craneLift ? s.craneLift(i) : null;
      if (y === null || lift === null) {
        this.crane.setMatrixAt(i, hidden);
        this.cable.setMatrixAt(i, hidden);
      } else {
        const m = compose([p.mid[0], y + pileLen * ps + lift, p.mid[1]], [0, p.rotY, 0]);
        this.crane.setMatrixAt(i, m);
        this.cable.setMatrixAt(i, m);
      }
    });
    [
      [-pitX, -pitZ, 0],
      [pitX, -pitZ, 3],
      [pitX, FRONT_Z * 0.35, 6],
      [-pitX, FRONT_Z * 0.35, 7],
    ].forEach(([x, z, pair], i) => {
      const y = pileY(pair);
      this.corners.setMatrixAt(i, y === null ? hidden : compose([x, y, z], [0, 0, 0], [1, ps, 1]));
    });
    [this.piles, this.frontPiles, this.crane, this.cable, this.corners].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    });
    const cut = s.frontCut ?? 0;
    const cutY = lerp(pileToe + pileLen + 0.2, pileToe - 0.1, cut);
    this.cutPlane.constant = cut > 0 ? cutY : 60;
    this.frontPiles.visible = cut < 0.999;
    this.cutLine.visible = cut > 0.001 && cut < 0.999;
    this.cutLine.position.set(0, cutY, FRONT_Z + 0.16);

    // ---- Hook guide frame ----
    const gf = s.guideFrame ?? null;
    this.guide.visible = this.guideRays.visible = gf !== null;
    if (gf !== null) {
      this.guide.position.y = gf;
      const bottom = pileY(0) ?? 0;
      this.guideRays.position.y = rockTop + 0.02;
      this.guideRays.scale.y = Math.max(0.01, bottom - rockTop);
      (this.guideRays.material as THREE.LineBasicMaterial).opacity = 0.7 + 0.2 * Math.sin(t * 2.4);
    }

    // ---- Bracing ----
    const w = s.walers ?? 0;
    const st = s.struts ?? 0;
    const lift = s.braceLift ?? 0;
    this.walers.forEach(({ mesh, home, out }) => {
      mesh.visible = w > 0.001;
      const away = 0.62 * (1 - w);
      mesh.position.set(home[0] + out[0] * away, home[1] + lift + (1 - w) * 1.5, home[2] + out[2] * away);
    });
    const full = (pitX - 0.33) * 2;
    this.struts.forEach(({ tube, a, b, y, z }) => {
      const on = st > 0.001;
      tube.visible = a.visible = b.visible = on;
      const len = full * lerp(0.4, 1, st);
      const yy = y + (s.strutLift ?? 0) + (1 - st) * 0.9;
      tube.position.set(0, yy, z);
      tube.scale.set(len - 0.1, 1, 1);
      a.position.set(-len / 2, yy, z);
      b.position.set(len / 2, yy, z);
      b.rotation.y = Math.PI;
    });

    // ---- Pump + discharge jet ----
    const pump = s.pump ?? 0;
    this.pumpGroup.visible = pump > 0.001;
    this.pumpGroup.position.y = (1 - pump) * 6;
    const jet = s.jet ?? 0;
    const inflow = s.inflow ?? 0;
    const power = Math.max(jet, inflow);
    const inside = inflow > 0;
    const surface = inside ? Math.max(pit ?? rockTop, rockTop) : water;
    for (let i = 0; i < 90; i++) {
      const life = (i / 90 + t * 1.9) % 1;
      const age = life * (inside ? 1.0 : 0.62);
      const spread = inside ? 0.16 + 0.12 * life : 0.09 + 0.07 * life;
      const wob = Math.sin(i * 12.99) * spread;
      const wob2 = Math.cos(i * 7.3) * spread;
      const y = inside ? 3.35 - 3.6 * age * age + wob2 : 4.74 - 0.9 * age - 3.4 * age * age;
      this.jet.setMatrixAt(
        i,
        power < 0.01 || y < surface - 0.05
          ? hidden
          : compose(
              inside
                ? [-1.52 + 1.15 * age + wob * age, y, -0.72 + wob * 1.3 - 0.1 * age]
                : [-2.24 - 0.62 * age + wob, y, -2.0 + wob2],
              [0, 0, inside ? 0.9 - 0.8 * age : 0.35],
              [0.022 * power, 0.036 * power, 0.022 * power]
            )
      );
    }
    this.jet.instanceMatrix.needsUpdate = true;
    ([[this.streamOut, jet, water], [this.streamIn, inflow, surface]] as [THREE.Mesh, number, number][]).forEach(
      ([mesh, k, floor]) => {
        mesh.visible = k > 0.01;
        const u = (mesh.material as THREE.ShaderMaterial).uniforms;
        u.uTime.value = t;
        u.uPower.value = k;
        u.uFloorY.value = floor - 0.04;
      }
    );

    // ---- Excavation ----
    const mud = s.mud ?? 0;
    this.mudTiles.visible = mud < 0.999;
    this.mudInfo.forEach((m, i) => {
      const k = clamp01((mud * 1.5 - m.delay) / 0.5);
      if (m.crew) {
        const h = 1 - easeInOutCubic(k);
        const tile = -rockTop / 2;
        this.mudTiles.setMatrixAt(i, h < 0.01 ? hidden : compose([m.x, m.y - (tile * (1 - h)) / 2, m.z], [0, 0, 0], [1, h, 1]));
        return;
      }
      const e = k * k;
      const shrink = 1 - range(k, 0.55, 1);
      this.mudTiles.setMatrixAt(
        i,
        k >= 1 || shrink <= 0
          ? hidden
          : compose(
              [m.x, m.y + e * 3.4, m.z],
              [m.spin * e * 1.6, m.spin * e * 2.2, m.spin * e],
              mud > 0 ? shrink * (1 - 0.05 * clamp01(mud * 14)) : 1
            )
      );
    });
    this.mudTiles.instanceMatrix.needsUpdate = true;

    // ---- Crew + work lights ----
    const crew = s.workers ?? 0;
    this.workers.forEach(({ g, x, z, rot }, i) => {
      g.visible = crew > 0.01;
      const dug = (delay: number) => easeInOutCubic(clamp01((mud * 1.5 - delay) / 0.5));
      const floor = (rockTop / 2) * (dug(0.48) + dug(0.98));
      g.position.set(x, floor, z);
      g.rotation.y = rot + 0.1 * Math.sin(t * 0.9 + i * 2.1);
      g.scale.setScalar(easeOutCubic(crew));
    });
    const wl = s.workLights ?? 0;
    this.lights.visible = wl > 0.02;
    this.pitLights.forEach((l, i) => {
      l.intensity = wl * (i === 2 ? 1.9 : 5);
    });

    // ---- Rebar ----
    const matK = s.rebarMat ?? 0;
    const conc = s.concrete ?? null;
    for (let i = 0; i < 60; i++) {
      const layer = i >= 30 ? 1 : 0;
      const j = i % 30;
      const alongX = j < 13;
      const drop = (1 - matK) * (1.1 + layer * 0.5 + 0.012 * j);
      const y = rockTop + 0.1 + layer * 0.34 + drop + (alongX ? 0 : 0.036);
      this.mat.setMatrixAt(
        i,
        matK < 0.01
          ? hidden
          : alongX
            ? compose([1.16, y, pierZ - 0.84 + (1.68 * j) / 12], [0, 0, Math.PI / 2], [1, 2.32, 1])
            : compose([-1.12 + (2.24 * (j - 13)) / 16, y, pierZ + 0.86], [-Math.PI / 2, 0, 0], [1, 1.72, 1])
      );
    }
    this.mat.instanceMatrix.needsUpdate = true;
    const barsK = s.rebarBars ?? 0;
    const ring = stadium(DIM.shaftA, DIM.shaftR - 0.075, 34);
    const barLen = 6.05;
    ring.forEach(([x, z], i) => {
      const k = clamp01(barsK * 1.25 - 0.25 * ((i * 7) % 34) / 34);
      this.bars.setMatrixAt(
        i,
        k < 0.01 ? hidden : compose([x, rockTop + 0.06, z + pierZ], [0, 0, 0], [1, barLen * easeOutCubic(k), 1])
      );
    });
    this.bars.instanceMatrix.needsUpdate = true;
    const hoopsN = s.rebarHoops ?? 0;
    for (let i = 0; i < HOOPS; i++) {
      const k = clamp01(hoopsN - i);
      const y = rockTop + 0.28 + i * 0.155 + (1 - k * k) * 1.25;
      this.hoops.setMatrixAt(i, k <= 0 ? hidden : compose([0, y, pierZ]));
    }
    this.hoops.instanceMatrix.needsUpdate = true;

    // ---- Formwork ----
    const form = s.form ?? 0;
    const open = s.formOpen ?? 0;
    const fv = form * (1 - range(open, 0.35, 1));
    [this.formL, this.formR].forEach((g, i) => {
      g.visible = fv > 0.01;
      g.position.set((i === 0 ? -1 : 1) * 0.6 * easeInOutCubic(open), (1 - easeOutCubic(form)) * 2.2, 0);
    });
    this.formSkin.opacity = 0.14 * fv;
    this.formRib.opacity = fv;

    // ---- Concrete ----
    this.pier.visible = conc !== null;
    const cure = s.cure ?? 0;
    this.pierMat.color.setRGB(lerp(0.46, 0.93, cure), lerp(0.48, 0.94, cure), lerp(0.5, 0.95, cure));
    this.pierMat.roughness = lerp(0.3, 0.8, cure);
    const lvl = conc ?? 0;
    // Clear of the top face once full, so the clip never z-fights with the cap
    this.pierPlane.constant = lvl >= pierTop - 0.005 ? pierTop + 1 : lvl;
    const pouring = conc !== null && lvl < pierTop - 0.005;
    this.discs.foot.visible = pouring && lvl <= footTop;
    this.discs.shaft.visible = pouring && lvl > footTop && lvl <= shaftTop;
    this.discs.cap.visible = pouring && lvl > shaftTop;
    this.discs.foot.position.set(0, lvl, pierZ);
    this.discs.shaft.position.set(0, lvl, pierZ);
    this.discs.cap.position.set(0, lvl, pierZ);
    const flare = clamp01((lvl - shaftTop) / ((pierTop - shaftTop) * 0.62));
    this.discs.cap.scale.set(2 * (DIM.shaftA + 0.42), 1, 2 * lerp(DIM.shaftR, 0.8, flare));
    this.tremie.visible = Boolean(s.tremie) && conc !== null;
    if (this.tremie.visible) {
      const mouth = Math.max(lvl + 0.55, footTop + 0.2);
      this.tremiePipe.position.y = mouth;
      this.tremieStream.position.y = lvl;
      this.tremieStream.scale.y = mouth - lvl + 0.05;
      this.tremieStream.scale.x = this.tremieStream.scale.z = 1 + 0.07 * Math.sin(t * 23);
      this.tremieStream.visible = pouring;
    }

    // ---- Riprap ----
    const rip = s.riprap ?? 0;
    this.riprap.visible = rip > 0.001;
    this.riprapInfo.forEach((r, i) => {
      const k = clamp01((rip * 1.6 - r.delay) / 0.55);
      this.riprap.setMatrixAt(
        i,
        k <= 0 ? hidden : compose([r.p[0], r.p[1] + (1 - k * k) * 1.9, r.p[2]], r.r, r.s.map((v) => v * Math.min(1, k * 3)) as V3)
      );
    });
    this.riprap.instanceMatrix.needsUpdate = true;

    // ---- Deck ----
    const deck = s.deck ?? null;
    this.deck.visible = deck !== null;
    if (deck !== null) this.deck.position.set(0, pierTop + 0.09 + deck, pierZ);
    const lamps = s.lamps ?? 0;
    this.deckLampMat.color.setRGB(lerp(0.2, 1.0, lamps), lerp(0.22, 0.86, lamps), lerp(0.25, 0.6, lamps));
    this.deckGlow.intensity = lamps * 5;
    this.lampGlow.opacity = 0.85 * lamps;

    const strutLift = s.strutLift ?? 0;
    this.struts.forEach(({ y, z }, i) => {
      [-0.9, 0.9].forEach((x, k) =>
        this.slings.setMatrixAt(i * 2 + k, st > 0.5 && strutLift > 0.01 ? compose([x, y + strutLift, z]) : hidden)
      );
    });
    [
      [-2.2, -1.1],
      [2.2, -1.1],
      [-2.2, 1.1],
      [2.2, 1.1],
    ].forEach(([x, z], i) =>
      this.slings.setMatrixAt(
        12 + i,
        deck === null || deck <= 0.001 ? hidden : compose([x, pierTop + 0.09 + deck + 0.65, pierZ + z])
      )
    );
    this.slings.instanceMatrix.needsUpdate = true;

    // ---- Splash droplets (ballistic) ----
    let di = 0;
    events.forEach((e, ei) => {
      const n = Math.min(72, Math.round(34 * e.power));
      for (let i = 0; i < n && di < 220; i++, di++) {
        const a = i * 2.399 + ei * 1.7;
        const q = ((i * 73) % 97) / 97;
        const sp = (0.35 + 0.75 * q) * Math.sqrt(e.power);
        const vy = (1.7 + 2.1 * (((i * 41) % 89) / 89)) * Math.sqrt(e.power);
        const from = e.y ?? water;
        const y = from + vy * e.age - 4.9 * e.age * e.age;
        const r = (0.018 + 0.028 * (((i * 29) % 53) / 53)) * Math.max(0, 1 - e.age * 0.55);
        this.drops.setMatrixAt(
          di,
          y < from - 0.06 || r <= 0
            ? hidden
            : compose([e.x + Math.cos(a) * (0.08 + sp * e.age), y, e.z + Math.sin(a) * (0.08 + sp * e.age)], [0, 0, 0], r)
        );
      }
    });
    for (; di < 220; di++) this.drops.setMatrixAt(di, hidden);
    this.drops.instanceMatrix.needsUpdate = true;

    // ---- Current streaks ----
    const span = hx * 2;
    this.streakInfo.forEach((k, i) => {
      const x = -hx + ((((k.x * span + t * k.v * (0.45 + 0.75 * flow)) % span) + span) % span);
      const len = 0.07 + 0.2 * k.s * flow;
      const blocked = standing && Math.abs(x) < pitX + 0.25 + len / 2 && k.z > -pitZ - 0.25;
      const edge = Math.min(1, (hx - Math.abs(x)) / 0.5);
      const y = k.y + 0.05 * Math.sin(t * 1.1 + i);
      this.streaks.setMatrixAt(
        i,
        blocked || Math.abs(x) + len / 2 > hx || y < bedY(x) + 0.08 ? hidden : compose([x, y, k.z], [0, 0, 0], [len * edge, 0.8 + 0.5 * k.s, 1])
      );
    });
    this.streaks.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    new Set(this.disposables).forEach((d) => d.dispose());
  }
}

export const CofferdamModel: React.FC<{ state: CofferdamState }> = ({ state }) => {
  const rig = useMemo(() => new CofferdamRig(), []);
  useEffect(() => () => rig.dispose(), [rig]);
  rig.pose(state);
  return <primitive object={rig.group} />;
};
