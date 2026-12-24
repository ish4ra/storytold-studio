import React, { useMemo } from 'react';
import * as THREE from 'three';
import { makeRng } from '../brain3d/brainData';
import { Frame } from './innerEar';
import type { Vec3 } from './meshing';
import {
  BAR_FRAG, BAR_VERT, DUST_FRAG, DUST_VERT, GLOW_FRAG, GLOW_VERT, light, lin, MINT, PEARL, RING_FRAG, RING_VERT, STRAND_FRAG, STRAND_VERT,
} from './shaders';
import { useStage } from './VoiceStage';

const TAU = Math.PI * 2;
export const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const crossV = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unitV = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

// ---------------------------------------------------------------- rings and arcs
export interface Ring {
  c: Vec3;
  /** Two unit axes spanning the ring plane */
  u: Vec3;
  v: Vec3;
  r: number;
  th: number;
  color: THREE.Vector3;
  gain: number;
  wobble?: number;
  /** Partial ring: centre angle from u, half width. Omit for a full ring */
  arc?: [number, number];
  phase?: number;
}
const MAX_RINGS = 96;

export const Rings: React.FC<{ items: Ring[]; order?: number; depthTest?: boolean }> = ({ items, order = 12, depthTest = true }) => {
  const mesh = useMemo(() => {
    const A = 160, T = 8;
    const ring: number[] = [], pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= A; i++)
      for (let j = 0; j <= T; j++) {
        ring.push((i / A) * TAU, (j / T) * TAU);
        pos.push(0, 0, 0);
        if (i < A && j < T) {
          const o = i * (T + 1) + j;
          idx.push(o, o + T + 1, o + 1, o + 1, o + T + 1, o + T + 2);
        }
      }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aRing', new THREE.Float32BufferAttribute(ring, 2));
    g.setIndex(idx);
    g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(MAX_RINGS * 3), 3));
    for (const k of ['iU', 'iV', 'iCol', 'iArc']) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(MAX_RINGS * 4), 4));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: RING_VERT, fragmentShader: RING_FRAG, ...light({ depthTest }) }));
    m.frustumCulled = false;
    return m;
  }, [depthTest]);
  const g = mesh.geometry as THREE.InstancedBufferGeometry;
  const at = (k: string) => g.getAttribute(k) as THREE.InstancedBufferAttribute;
  const list = items.filter((r) => r.gain > 0.004 && r.r > 0).slice(0, MAX_RINGS);
  list.forEach((r, i) => {
    at('iC').setXYZ(i, ...r.c);
    at('iU').setXYZW(i, ...r.u, r.r);
    at('iV').setXYZW(i, ...r.v, r.th);
    at('iCol').setXYZW(i, r.color.x * r.gain, r.color.y * r.gain, r.color.z * r.gain, r.wobble ?? 0);
    at('iArc').setXYZW(i, r.arc?.[0] ?? 0, r.arc?.[1] ?? 4, 0, r.phase ?? 0);
  });
  ['iC', 'iU', 'iV', 'iCol', 'iArc'].forEach((k) => (at(k).needsUpdate = true));
  g.instanceCount = list.length;
  mesh.visible = list.length > 0;
  mesh.renderOrder = order;
  return <primitive object={mesh} />;
};

export function bezier(p: [Vec3, Vec3, Vec3, Vec3], u: number): Vec3 {
  const w = 1 - u;
  const k = [w * w * w, 3 * w * w * u, 3 * w * u * u, u * u * u];
  return [0, 1, 2].map((i) => p[0][i] * k[0] + p[1][i] * k[1] + p[2][i] * k[2] + p[3][i] * k[3]) as Vec3;
}
/** Axes across a path at u */
export function pathFrame(p: [Vec3, Vec3, Vec3, Vec3], u: number) {
  const a = bezier(p, Math.max(0, u - 0.004)), b = bezier(p, Math.min(1, u + 0.004));
  const t = unitV(add(b, a, -1));
  const side = unitV(crossV(t, [0, 1, 0]));
  return { p: bezier(p, u), t, u: side, v: crossV(side, t) };
}

// ---------------------------------------------------------------- strands
export interface StrandLook {
  color: THREE.Vector3;
  core?: THREE.Vector3;
  gain: number;
  amp: number;
  /** Cycles along the whole curve, cycles per second */
  freq: number;
  speed: number;
  radius: number;
  phase?: number;
  twist?: number;
  /** Second harmonic: [relative amplitude, frequency multiple] */
  harmonic?: [number, number];
  taper?: [number, number];
  reveal?: [number, number];
  glitch?: number;
}

export function strandGeometry(frames: Frame[], sides = 9): THREE.BufferGeometry {
  const pos: number[] = [], n: number[] = [], b: number[] = [], s: number[] = [], a: number[] = [], idx: number[] = [];
  frames.forEach((f, i) => {
    for (let j = 0; j <= sides; j++) {
      pos.push(...f.p);
      n.push(...f.n);
      b.push(...f.b);
      s.push(i / (frames.length - 1));
      a.push((j / sides) * TAU);
      if (i < frames.length - 1 && j < sides) {
        const o = i * (sides + 1) + j;
        idx.push(o, o + 1, o + sides + 1, o + 1, o + sides + 2, o + sides + 1);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aN', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('aB', new THREE.Float32BufferAttribute(b, 3));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(s, 1));
  g.setAttribute('aA', new THREE.Float32BufferAttribute(a, 1));
  g.setIndex(idx);
  return g;
}

export const Strand: React.FC<{ geometry: THREE.BufferGeometry; look: StrandLook; order?: number; depthTest?: boolean }> = ({
  geometry,
  look,
  order = 13,
  depthTest = true,
}) => {
  const { time } = useStage();
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: STRAND_VERT,
        fragmentShader: STRAND_FRAG,
        uniforms: {
          uTime: { value: 0 }, uAmp: { value: 0 }, uFreq: { value: 1 }, uSpeed: { value: 1 }, uRadius: { value: 0.01 }, uPhase: { value: 0 },
          uTwist: { value: 0 }, uAmp2: { value: new THREE.Vector2() }, uEnv: { value: new THREE.Vector2() }, uGlitch: { value: 0 },
          uColor: { value: new THREE.Vector3() }, uCore: { value: new THREE.Vector3() }, uGain: { value: 1 }, uReveal: { value: new THREE.Vector2() },
        },
        ...light({ depthTest }),
      }),
    [depthTest]
  );
  const u = mat.uniforms;
  u.uTime.value = time;
  u.uAmp.value = look.amp;
  u.uFreq.value = look.freq;
  u.uSpeed.value = look.speed;
  u.uRadius.value = look.radius;
  u.uPhase.value = look.phase ?? 0;
  u.uTwist.value = look.twist ?? 0;
  u.uAmp2.value.set(...(look.harmonic ?? [0, 1]));
  u.uEnv.value.set(...(look.taper ?? [0.12, 0.12]));
  u.uGlitch.value = look.glitch ?? 0;
  u.uColor.value.copy(look.color);
  u.uCore.value.copy(look.core ?? lin(PEARL));
  u.uGain.value = look.gain;
  u.uReveal.value.set(...(look.reveal ?? [-0.1, 1.1]));
  return look.gain > 0.004 ? <mesh geometry={geometry} material={mat} renderOrder={order} frustumCulled={false} /> : null;
};

// ---------------------------------------------------------------- voice note bars
export interface Bar {
  x: number;
  h: number;
  /** half width */
  w: number;
  played: number;
  gain?: number;
  dx?: number;
  dy?: number;
  z?: number;
}
const MAX_BARS = 80;
export const Bars: React.FC<{ bars: Bar[]; fade?: number; mirror?: boolean; order?: number }> = ({ bars, fade = 1, mirror = false, order = 20 }) => {
  const { geometry, mats } = useMemo(() => {
    const cap = new THREE.SphereGeometry(1, 20, 20);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', cap.attributes.position);
    g.setAttribute('normal', cap.attributes.normal);
    g.setIndex(cap.index);
    for (const k of ['iBar', 'iFx']) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(MAX_BARS * 4), 4));
    const mk = (m: number) =>
      new THREE.ShaderMaterial({
        vertexShader: BAR_VERT,
        fragmentShader: BAR_FRAG,
        uniforms: { uMint: { value: lin(MINT) }, uPearl: { value: lin(PEARL) }, uMirror: { value: m }, uFade: { value: 1 } },
        ...light({ depthWrite: m === 0, side: m ? THREE.DoubleSide : THREE.FrontSide }),
      });
    return { geometry: g, mats: [mk(0), mk(1)] };
  }, []);
  const at = (k: string) => geometry.getAttribute(k) as THREE.InstancedBufferAttribute;
  bars.slice(0, MAX_BARS).forEach((b, i) => {
    at('iBar').setXYZW(i, b.x, Math.max(b.h, b.w), b.w, b.played);
    at('iFx').setXYZW(i, b.dy ?? 0, b.dx ?? 0, b.gain ?? 1, b.z ?? 0);
  });
  at('iBar').needsUpdate = true;
  at('iFx').needsUpdate = true;
  geometry.instanceCount = Math.min(bars.length, MAX_BARS);
  mats.forEach((m) => (m.uniforms.uFade.value = fade));
  if (fade < 0.004) return null;
  return (
    <>
      <mesh geometry={geometry} material={mats[0]} renderOrder={order} frustumCulled={false} />
      {mirror ? <mesh geometry={geometry} material={mats[1]} renderOrder={order - 1} frustumCulled={false} /> : null}
    </>
  );
};

/** A believable voice note: seeded syllables with rests, always in motion */
export function voiceLevels(n: number, t: number, seed = 7): number[] {
  const r = makeRng(seed);
  return Array.from({ length: n }, (_, i) => {
    const u = i / (n - 1);
    const syll = 0.35 + 0.65 * Math.abs(Math.sin(u * 9.2 + 0.6) * Math.cos(u * 4.1 - 0.4));
    const jitter = 0.55 + 0.75 * r();
    const env = 0.35 + 0.65 * Math.pow(Math.sin(Math.PI * (0.06 + 0.88 * u)), 0.7);
    const live = 0.78 + 0.22 * Math.sin(t * (6 + 5 * r()) + r() * TAU) + 0.14 * Math.sin(t * 13 + i * 0.9);
    return Math.max(0.1, syll * jitter * env * live);
  });
}

// ---------------------------------------------------------------- dust and light sprites
export const Dust: React.FC<{ center: Vec3; box: Vec3; count?: number; size?: number; gain?: number; color?: string }> = ({
  center,
  box,
  count = 500,
  size = 0.008,
  gain = 0.5,
  color = '#bfe8d8',
}) => {
  const { time, pxScale } = useStage();
  const pts = useMemo(() => {
    const r = makeRng(404);
    const p = new Float32Array(count * 3), q = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      p.set([(r() - 0.5) * box[0], (r() - 0.5) * box[1], (r() - 0.5) * box[2]], i * 3);
      q.set([r(), r(), r(), r()], i * 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('aRnd', new THREE.BufferAttribute(q, 4));
    const m = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        vertexShader: DUST_VERT,
        fragmentShader: DUST_FRAG,
        uniforms: {
          uTime: { value: 0 }, uPx: { value: 1 }, uSize: { value: size }, uColor: { value: new THREE.Vector3() },
          uBox: { value: new THREE.Vector3(...box) }, uCenter: { value: new THREE.Vector3() },
        },
        ...light(),
      })
    );
    m.frustumCulled = false;
    m.renderOrder = 30;
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, size, box[0], box[1], box[2]]);
  const u = (pts.material as THREE.ShaderMaterial).uniforms;
  u.uTime.value = time;
  u.uPx.value = pxScale;
  u.uCenter.value.set(...center);
  u.uColor.value.copy(lin(color, gain));
  return <primitive object={pts} />;
};

export const Glow: React.FC<{ pos: Vec3; size: number; color: string; gain: number; order?: number; depthTest?: boolean }> = ({
  pos,
  size,
  color,
  gain,
  order = 7,
  depthTest = false,
}) => {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GLOW_VERT,
        fragmentShader: GLOW_FRAG,
        uniforms: { uPos: { value: new THREE.Vector3() }, uSize: { value: 1 }, uColor: { value: new THREE.Vector3() } },
        ...light({ depthTest }),
      }),
    [depthTest]
  );
  mat.uniforms.uPos.value.set(...pos);
  mat.uniforms.uSize.value = size;
  mat.uniforms.uColor.value.copy(lin(color, gain));
  return gain > 0.002 ? (
    <mesh material={mat} renderOrder={order} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
    </mesh>
  ) : null;
};
