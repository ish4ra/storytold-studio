import React, { useMemo } from 'react';
import * as THREE from 'three';
import { clamp01, lerp } from '../brain3d/Brain3DStage';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { merge, mulberry } from '../cable3d/geometry';
import { lin } from '../cable3d/shaders';
import { Prim } from './DogsStage';
import type { UniformValue } from './DogsStage';
import { pointGeo } from './dogSdf';
import { DUST_FRAG, DUST_VERT, FLOOR_FRAG, HAZE_FRAG, METAL_FRAG, QUAD_VERT, ROOM_VERT, SKY_FRAG, WALL_FRAG } from './shaders';

/** Doorway: centre x, half width, height, z of the outer face */
const DOOR = new THREE.Vector4(0, 0.52, 2.15, -2.0);
const WALL_T = 0.24;
export const COLLAR_AT: Vec3 = [0.36, 0, -0.30];

export interface RoomLight {
  /** 1 = warm evening beam, 0 = lonely frost blue */
  warmth: number;
  /** Golden presence that lights the slate and the brass */
  glow?: { p: Vec3; k: number };
  sun?: number;
  haze?: number;
}

/** Uniforms shared by everything that stands in the room */
export function roomUniforms({ warmth, glow, sun = 1 }: RoomLight): Record<string, UniformValue> {
  const k = clamp01(warmth);
  const mix = (cold: THREE.Vector3, warm: THREE.Vector3) => cold.clone().lerp(warm, k);
  return {
    uDoor: DOOR,
    uBeam: new THREE.Vector3(0.10, -0.40, 1).normalize(),
    uSun: mix(lin('#7FB2F5', 0.24), lin('#FFA53C', 1.35)).multiplyScalar(sun),
    uSkyHi: mix(lin('#16264A', 0.20), lin('#14213F', 0.24)),
    uSkyLo: mix(lin('#4E7DBE', 0.055), lin('#E8862A', 0.13)),
    uFill: mix(lin('#5E92DA', 0.080), lin('#8C7FA6', 0.085)),
    uAmb: mix(lin('#3160B4', 0.050), lin('#2A55A8', 0.085)),
    uGlowP: new THREE.Vector4(...(glow?.p ?? [0, 0, 0]), glow?.k ?? 0),
  };
}

const box = (a: Vec3, b: Vec3) => {
  const g = new THREE.BoxGeometry(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return g;
};

function buildRoom() {
  const { y: w, z: h, w: z } = DOOR, f = z + WALL_T, e = 0.075, p = f + 0.022;
  return {
    walls: merge([box([-8, 0, z], [-w, 5, f]), box([w, 0, z], [8, 5, f]), box([-w, h, z], [w, 5, f])]),
    trim: merge([
      box([-w - e, 0, f - 0.02], [-w, h + e, p]), box([w, 0, f - 0.02], [w + e, h + e, p]), box([-w, h, f - 0.02], [w, h + e, p]),
      box([-8, 0, f - 0.01], [-w - e, 0.13, f + 0.016]), box([w + e, 0, f - 0.01], [8, 0.13, f + 0.016]),
      box([-w, -0.02, z - 0.02], [w, 0.018, f]),
    ]),
    floor: new THREE.PlaneGeometry(18, 14).rotateX(-Math.PI / 2).translate(0, 0, 4.9),
    sky: new THREE.PlaneGeometry(90, 90).translate(0, 2, -40),
  };
}

/** A flat band with rounded edges, turned around the y axis */
function band(r: number, h: number, t: number): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [], c = t * 0.48;
  const corner = (cx: number, cy: number, from: number) => {
    for (let i = 0; i <= 5; i++) {
      const a = from + (i / 5) * (Math.PI / 2);
      pts.push(new THREE.Vector2(r + cx + Math.cos(a) * c, cy + Math.sin(a) * c));
    }
  };
  corner(t / 2 - c, c, -Math.PI / 2);
  for (let i = 1; i < 5; i++) pts.push(new THREE.Vector2(r + t / 2, lerp(c, h - c, i / 5)));
  corner(t / 2 - c, h - c, 0);
  corner(-t / 2 + c, h - c, Math.PI / 2);
  for (let i = 1; i < 5; i++) pts.push(new THREE.Vector2(r - t / 2, lerp(h - c, c, i / 5)));
  corner(-t / 2 + c, c, Math.PI);
  pts.push(pts[0].clone());
  return new THREE.LatheGeometry(pts, 160);
}
/** Name tag: a coin with a soft rim, lying in the xz plane */
function coin(r: number, t: number): THREE.BufferGeometry {
  const pts = [[0, 0], [r * 0.90, 0], [r * 0.98, t * 0.2], [r, t * 0.5], [r * 0.98, t * 0.85], [r * 0.92, t], [r * 0.84, t], [r * 0.79, t * 0.72], [0, t * 0.72]];
  return new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 72);
}

function buildCollar() {
  const R = 0.150, H = 0.034, T = 0.0075;
  const frame = new THREE.TorusGeometry(0.0235, 0.0036, 14, 4).rotateZ(Math.PI / 4).scale(1.0, 1.05, 1).translate(0, H / 2, R + T * 0.9);
  const pin = new THREE.CylinderGeometry(0.0022, 0.0022, 0.040, 10).rotateZ(Math.PI / 2).translate(0, H / 2, R + T * 1.4);
  const keeper = box([0.040, -0.002, R - 0.012], [0.052, H + 0.002, R + 0.004]).translate(0, 0, 0);
  const studs = [-0.55, -0.85, -1.15, 0.75, 1.05, 1.35].map((a) => new THREE.SphereGeometry(0.0055, 14, 10).translate(Math.sin(a) * (R + T * 0.4), H / 2, Math.cos(a) * (R + T * 0.4)));
  const loop = new THREE.TorusGeometry(0.0125, 0.0021, 12, 36).rotateY(Math.PI / 2).rotateZ(0.5).translate(-0.045, 0.0125, R + 0.010);
  return { strap: band(R, H, T), fittings: merge([frame, pin, keeper, loop, ...studs]), tag: coin(0.036, 0.0052) };
}

function buildLeash() {
  const x = 0.80, z = DOOR.w + WALL_T;
  const v = (a: number, b: number, c: number) => new THREE.Vector3(x + a, b, z + c);
  const path = new THREE.CatmullRomCurve3([
    v(-0.02, 1.12, 0.022), v(-0.050, 1.26, 0.024), v(-0.028, 1.385, 0.040), v(0.0, 1.418, 0.052), v(0.030, 1.38, 0.040), v(0.048, 1.24, 0.026),
    v(0.018, 1.10, 0.026), v(-0.006, 0.98, 0.022), v(0.016, 0.80, 0.022), v(0.052, 0.56, 0.022), v(0.030, 0.40, 0.026), v(-0.010, 0.44, 0.028), v(-0.030, 0.62, 0.030),
  ], false, 'centripetal');
  const hook = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(0, 1.44, 0), v(0, 1.415, 0.030), v(0, 1.400, 0.055), v(0, 1.415, 0.074), v(0, 1.436, 0.076)]), 24, 0.006, 10);
  const plate = new THREE.CylinderGeometry(0.022, 0.022, 0.008, 28).rotateX(Math.PI / 2).translate(x, 1.44, z + 0.004);
  const clip = new THREE.TorusGeometry(0.016, 0.0036, 10, 28).scale(0.75, 1.25, 1).translate(x - 0.032, 0.648, z + 0.030);
  return { rope: new THREE.TubeGeometry(path, 220, 0.0072, 10), brass: merge([hook, plate, clip]) };
}

/** Minimal room at dusk: slate floor, one open doorway, an unused leash on the wall */
export const Doorway: React.FC<{ light: RoomLight }> = ({ light }) => {
  const g = useMemo(() => ({ ...buildRoom(), leash: buildLeash(), quad: new THREE.PlaneGeometry(2, 2) }), []);
  const mats = useMemo(() => ({ wall: lin('#3E4A61', 0.62), trim: lin('#66728A', 0.8), rope: lin('#7A4524', 0.9), brass: lin('#E0A040', 1) }), []);
  const u = roomUniforms(light);
  return (
    <>
      <Prim geo={g.sky} vert={ROOM_VERT} frag={SKY_FRAG} u={u} order={-5} />
      <Prim geo={g.floor} vert={ROOM_VERT} frag={FLOOR_FRAG} u={u} />
      <Prim geo={g.walls} vert={ROOM_VERT} frag={WALL_FRAG} u={{ ...u, uAlb: mats.wall }} />
      <Prim geo={g.trim} vert={ROOM_VERT} frag={WALL_FRAG} u={{ ...u, uAlb: mats.trim }} />
      <Prim geo={g.leash.rope} vert={ROOM_VERT} frag={METAL_FRAG} u={{ ...u, uAlb: mats.rope, uRough: 0.9, uMetal: 0 }} />
      <Prim geo={g.leash.brass} vert={ROOM_VERT} frag={METAL_FRAG} u={{ ...u, uAlb: mats.brass, uRough: 0.25, uMetal: 1 }} />
      <Prim geo={g.quad} vert={QUAD_VERT} frag={HAZE_FRAG} blend="add" hidden={false} haze u={{ ...u, uHaze: light.haze ?? 0.03 }} />
    </>
  );
};

/** The collar left behind. `settle` tips it by a few degrees as it comes to rest */
export const Collar: React.FC<{ light: RoomLight; position?: Vec3; yaw?: number; settle?: number; scale?: number }> = ({ light, position = COLLAR_AT, yaw = 0.55, settle = 0, scale = 1 }) => {
  const g = useMemo(buildCollar, []);
  const mats = useMemo(() => ({ strap: lin('#D9952F', 1), brass: lin('#F0B95C', 1) }), []);
  const u = roomUniforms(light);
  const tilt: Vec3 = [settle * 0.16, yaw, settle * 0.05];
  const lift = Math.abs(settle) * 0.024 * scale;
  const at: Vec3 = [position[0], position[1] + lift, position[2]];
  const s = Math.sin(yaw), c = Math.cos(yaw), tx = -0.052, tz = 0.196;
  const tagAt: Vec3 = [position[0] + (tx * c + tz * s) * scale, position[1] + (0.004 + lift * 0.6) * 1, position[2] + (tz * c - tx * s) * scale];
  return (
    <>
      <Prim geo={g.strap} vert={ROOM_VERT} frag={METAL_FRAG} double u={{ ...u, uAlb: mats.strap, uRough: 0.34, uMetal: 1 }} position={at} rotation={tilt} scale={scale} />
      <Prim geo={g.fittings} vert={ROOM_VERT} frag={METAL_FRAG} double u={{ ...u, uAlb: mats.brass, uRough: 0.14, uMetal: 1 }} position={at} rotation={tilt} scale={scale} />
      <Prim geo={g.tag} vert={ROOM_VERT} frag={METAL_FRAG} double u={{ ...u, uAlb: mats.brass, uRough: 0.16, uMetal: 1 }} position={tagAt} rotation={[0.10 + settle * 0.9, yaw, 0.03]} scale={scale} />
    </>
  );
};

/** One pawprint drawn in stars on the slate: four toes and a three-lobed pad */
export const Pawprint: React.FC<{ position: Vec3; yaw?: number; scale?: number; gain: number; age?: number; span?: number }> = ({ position, yaw = 0, scale = 1, gain, age = 0, span = 2.4 }) => {
  const geo = useMemo(() => {
    const rnd = mulberry(77), p: number[] = [], n: number[] = [], s: number[] = [];
    const toes = [[-0.66, -0.30, 0.20, 0.30, 0.40], [-0.25, -0.78, 0.21, 0.32, 0.12], [0.25, -0.78, 0.21, 0.32, -0.12], [0.66, -0.30, 0.20, 0.30, -0.40]];
    const inToe = (x: number, z: number, t: number[]) => {
      const c = Math.cos(t[4]), q = Math.sin(t[4]), dx = x - t[0], dz = z - t[1];
      return Math.hypot((dx * c - dz * q) / t[2], (dx * q + dz * c) / t[3]);
    };
    const inPad = (x: number, z: number) =>
      Math.min(Math.hypot(x / 0.36, (z - 0.22) / 0.33), Math.hypot((Math.abs(x) - 0.27) / 0.27, (z - 0.47) / 0.25), Math.hypot(x / 0.30, (z - 0.50) / 0.20));
    let guard = 0;
    while (p.length / 3 < 3600 && guard++ < 400000) {
      const x = (rnd() - 0.5) * 2.1, z = (rnd() - 0.5) * 2.4, d = Math.min(inPad(x, z), ...toes.map((t) => inToe(x, z, t)));
      if (d > 1) continue;
      const edge = Math.pow(d, 5);
      if (rnd() > 0.16 + 0.84 * edge) continue;
      const star = rnd() > 0.982;
      p.push(x, 0.012 + 0.03 * rnd() * rnd(), z);
      n.push(0, 1, 0);
      s.push(rnd(), rnd(), Math.min(1, 0.55 * (0.5 - z * 0.42) + 0.45 * rnd()), star ? 3.4 : 0.55 + 0.75 * rnd());
    }
    return pointGeo(new Float32Array(p), new Float32Array(n), new Float32Array(s));
  }, []);
  if (gain <= 0.001) return null;
  return (
    <Prim points geo={geo} vert={DUST_VERT} frag={DUST_FRAG} blend="add" position={position} rotation={[0, yaw, 0]} scale={scale}
      u={{ uSize: 0.0085, uAge: age, uSpan: span, uRim: 0.2, uCore: 0.8, uLift: 0.9 / scale, uGain: gain, uMirror: 0, uBrow: 0, uNeck: -9 }} />
  );
};
