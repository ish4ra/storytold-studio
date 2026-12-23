import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { useStage } from './CableStage';
import { mulberry, surfaceTexture, sweep, mergeFibers } from './geometry';
import {
  CYAN,
  FIBER_FRAG,
  FIBER_VERT,
  FIBER_WHITE,
  lin,
  SEABED_FRAG,
  SEABED_VERT,
  SNOW_FRAG,
  SNOW_VERT,
} from './shaders';

const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;

// ---------------------------------------------------------------- PBR materials with a travelling light sweep
export interface Sweep {
  x: { value: number };
  gain: { value: number };
  width: { value: number };
  color: { value: THREE.Color };
}
export type SweptMaterial = THREE.MeshStandardMaterial & { userData: { sweep: Sweep } };

/** Adds a soft band of light at local x = sweep.x to any standard material */
export function swept(m: THREE.MeshStandardMaterial): SweptMaterial {
  const s: Sweep = { x: { value: 0 }, gain: { value: 0 }, width: { value: 0.35 }, color: { value: new THREE.Color(CYAN) } };
  m.userData.sweep = s;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uSwX: s.x, uSwGain: s.gain, uSwWidth: s.width, uSwColor: s.color });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vSwX;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSwX = position.x;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vSwX;\nuniform float uSwX, uSwGain, uSwWidth;\nuniform vec3 uSwColor;')
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uSwColor * uSwGain * exp(-pow((vSwX - uSwX) / uSwWidth, 2.0));'
      );
  };
  m.customProgramCacheKey = () => 'cable3d-swept';
  return m as SweptMaterial;
}

function detail(kind: 'brushed' | 'pitted', rx: number, ry: number): THREE.Texture {
  const t = surfaceTexture(kind).clone();
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

export const MAT = {
  copper: () =>
    swept(new THREE.MeshStandardMaterial({ color: '#e07a3c', metalness: 1, roughness: 0.3, bumpMap: detail('brushed', 1, 1.5), bumpScale: 0.35, side: THREE.DoubleSide })),
  poly: () =>
    swept(new THREE.MeshStandardMaterial({ color: '#20292e', metalness: 0, roughness: 0.44, bumpMap: detail('pitted', 6, 1), bumpScale: 0.25, side: THREE.DoubleSide })),
  steel: () => swept(new THREE.MeshStandardMaterial({ color: '#b4c1c8', metalness: 1, roughness: 0.27 })),
  jacket: () => swept(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.5, side: THREE.DoubleSide })),
  black: () => swept(new THREE.MeshStandardMaterial({ color: '#0c1114', metalness: 0, roughness: 0.42, bumpMap: detail('pitted', 4, 1), bumpScale: 0.3 })),
  titanium: () => swept(new THREE.MeshStandardMaterial({ color: '#98a4ab', metalness: 1, roughness: 0.34, bumpMap: detail('brushed', 1, 1.2), bumpScale: 0.3, side: THREE.DoubleSide })),
};

export function useDispose(...items: { dispose(): void }[]): void {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => () => items.forEach((i) => i.dispose()), items);
}

// ---------------------------------------------------------------- glass fibers
export interface FiberPath {
  path: (u: number) => Vec3;
  radius: number;
  s0?: number;
  segs?: number;
}
export interface FiberLook {
  freq?: number;
  speed?: number;
  gain?: number;
  idle?: number;
  front?: number;
  fog?: number;
}

export const Fibers: React.FC<{ build: () => FiberPath[]; look?: FiberLook; radial?: number }> = ({ build, look = {}, radial = 14 }) => {
  const { time } = useStage();
  const mesh = useMemo(() => {
    const parts = build().map((f, i) =>
      sweep(f.path, { radius: f.radius, segs: f.segs ?? 220, radial, seed: (i * 0.381966) % 1, s0: f.s0, caps: true })
    );
    const mat = new THREE.ShaderMaterial({
      vertexShader: FIBER_VERT,
      fragmentShader: FIBER_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uFreq: { value: 0.4 },
        uSpeed: { value: 2 },
        uGain: { value: 1 },
        uIdle: { value: 1 },
        uFront: { value: 1e4 },
        uFog: { value: 0 },
        uCyan: { value: lin(CYAN) },
        uWhite: { value: lin(FIBER_WHITE) },
      },
    });
    const m = new THREE.Mesh(mergeFibers(parts), mat);
    m.frustumCulled = false;
    return m;
    // Geometry is static per scene
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const u = (mesh.material as THREE.ShaderMaterial).uniforms;
  u.uTime.value = time;
  u.uFreq.value = look.freq ?? 0.4;
  u.uSpeed.value = look.speed ?? 2;
  u.uGain.value = look.gain ?? 1;
  u.uIdle.value = look.idle ?? 1;
  u.uFront.value = look.front ?? 1e4;
  u.uFog.value = look.fog ?? 0;
  useDispose(mesh.geometry, mesh.material as THREE.Material);
  return <primitive object={mesh} />;
};

// ---------------------------------------------------------------- soft additive glows
const GLOW_VERT = /* glsl */ `
attribute vec4 aColor;
attribute float aSize;
uniform float uPx;
varying vec4 vC;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vC = aColor;
  gl_PointSize = clamp(aSize * uPx / max(-mv.z, 0.01), 1.0, 900.0);
  gl_Position = projectionMatrix * mv;
}`;
const GLOW_FRAG = /* glsl */ `
varying vec4 vC;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  float a = pow(1.0 - r, 3.0) + 1.4 * exp(-r * r * 70.0);
  gl_FragColor = vec4(vC.rgb * vC.a * a, 1.0);
}`;

export interface Glow {
  pos: Vec3;
  size: number;
  gain: number;
  color?: THREE.Vector3;
}
const CYAN_LIN = lin(CYAN);

export const Glows: React.FC<{ items: Glow[]; depthTest?: boolean }> = ({ items, depthTest = true }) => {
  const { pxScale } = useStage();
  const pts = useMemo(() => {
    const p = new THREE.Points(
      new THREE.BufferGeometry(),
      new THREE.ShaderMaterial({ vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG, uniforms: { uPx: { value: 1 } }, ...ADD, depthTest })
    );
    p.frustumCulled = false;
    p.renderOrder = 20;
    return p;
  }, [depthTest]);
  const g = pts.geometry;
  const live = items.filter((i) => i.gain > 0.001);
  g.setAttribute('position', new THREE.Float32BufferAttribute(live.flatMap((i) => i.pos), 3));
  g.setAttribute(
    'aColor',
    new THREE.Float32BufferAttribute(live.flatMap((i) => { const c = i.color ?? CYAN_LIN; return [c.x, c.y, c.z, i.gain]; }), 4)
  );
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(live.map((i) => i.size), 1));
  g.setDrawRange(0, live.length);
  pts.visible = live.length > 0;
  (pts.material as THREE.ShaderMaterial).uniforms.uPx.value = pxScale;
  return <primitive object={pts} />;
};

// ---------------------------------------------------------------- marine snow
export const MarineSnow: React.FC<{
  center: Vec3;
  box: Vec3;
  count?: number;
  size?: number;
  gain?: number;
  drift?: Vec3;
  color?: string;
  fog?: number;
  seed?: number;
}> = ({ center, box, count = 900, size = 0.012, gain = 1, drift = [0.02, -0.06, 0.01], color = '#8fdcf0', fog = 0.03, seed = 5 }) => {
  const { time, pxScale } = useStage();
  const pts = useMemo(() => {
    const r = mulberry(seed);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [r() * box[0], r() * box[1], r() * box[2]]).flat(), 3));
    g.setAttribute('aRnd', new THREE.Float32BufferAttribute(Array.from({ length: count * 4 }, r), 4));
    const p = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        vertexShader: SNOW_VERT,
        fragmentShader: SNOW_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uPx: { value: 1 },
          uSize: { value: size },
          uBox: { value: new THREE.Vector3(...box) },
          uCenter: { value: new THREE.Vector3() },
          uDrift: { value: new THREE.Vector3() },
          uFog: { value: fog },
          uColor: { value: lin(color) },
          uGain: { value: gain },
        },
        ...ADD,
      })
    );
    p.frustumCulled = false;
    p.renderOrder = 10;
    return p;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, seed]);
  const u = (pts.material as THREE.ShaderMaterial).uniforms;
  u.uTime.value = time;
  u.uPx.value = pxScale;
  u.uSize.value = size;
  u.uCenter.value.set(...center);
  u.uDrift.value.set(...drift);
  u.uGain.value = gain;
  return <primitive object={pts} />;
};

// ---------------------------------------------------------------- volumetric lamp beam
const BEAM_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uGain;
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
varying vec2 vUv;
void main() {
  float nv = abs(dot(normalize(vN), normalize(vV)));
  float a = pow(nv, 1.6) * pow(1.0 - vUv.y, 2.0) * smoothstep(0.0, 0.03, vUv.y);
  gl_FragColor = vec4(uColor * a * uGain, 1.0);
}`;
const BEAM_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
varying vec2 vUv;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalMatrix * normal;
  vV = -mv.xyz;
  vP = position;
  vUv = uv;
  gl_Position = projectionMatrix * mv;
}`;

/** Open cone from the lamp at the group origin, along +x */
export function buildBeam(length: number, spread: number, color: THREE.Vector3): THREE.Mesh {
  const g = new THREE.CylinderGeometry(0.05, spread, length, 48, 1, true);
  // uv.y = 1 at the narrow end; flip so 0 = lamp
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  g.translate(0, -length / 2, 0);
  g.rotateZ(Math.PI / 2);
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      vertexShader: BEAM_VERT,
      fragmentShader: BEAM_FRAG,
      uniforms: { uColor: { value: color }, uGain: { value: 1 } },
      side: THREE.DoubleSide,
      ...ADD,
    })
  );
  m.renderOrder = 15;
  return m;
}

// ---------------------------------------------------------------- seabed
export interface SeabedSpec {
  /** Cable centre line z(x), for x in `range` */
  cableZ: (x: number) => number;
  /** Cable height above y(x, z) terrain */
  cableLift: number;
  /** Absolute cable height, where it hangs free of the floor */
  cableY?: (x: number) => number;
  range: [number, number];
  halfWidth: number;
  height: (x: number, z: number) => number;
  seed?: number;
  nodules?: number;
}
export interface SeabedLook {
  glow?: number;
  ambient?: number;
  fog?: number;
  width?: number;
  freq?: number;
  speed?: number;
  lamp?: [number, number, number, number];
  lampColor?: string;
  lampFall?: number;
  pulse?: [number, number, number];
  fogColor?: string;
}

export const Seabed: React.FC<{ spec: SeabedSpec; look: SeabedLook }> = ({ spec, look }) => {
  const { time } = useStage();
  const group = useMemo(() => {
    const [x0, x1] = spec.range;
    const nx = 420;
    const nz = 170;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= nx; i++) {
      const x = x0 + ((x1 - x0) * i) / nx;
      const c = spec.cableZ(x);
      for (let j = 0; j <= nz; j++) {
        // Denser rows near the cable
        const w = (j / nz) * 2 - 1;
        const z = c * (1 - Math.abs(w)) + Math.sign(w) * Math.pow(Math.abs(w), 2.2) * spec.halfWidth;
        pos.push(x, spec.height(x, z), z);
      }
    }
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const a = i * (nz + 1) + j;
        const b = a + nz + 1;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();

    const T = 1024;
    const table = new Float32Array(T * 4);
    let s = x0;
    let prev: Vec3 | null = null;
    for (let i = 0; i < T; i++) {
      const x = x0 + ((x1 - x0) * i) / (T - 1);
      const z = spec.cableZ(x);
      const y = spec.cableY ? spec.cableY(x) : spec.height(x, z) + spec.cableLift;
      if (prev) s += Math.hypot(x - prev[0], y - prev[1], z - prev[2]);
      prev = [x, y, z];
      table.set([z, y, s, 0], i * 4);
    }
    const tex = new THREE.DataTexture(table, T, 1, THREE.RGBAFormat, THREE.FloatType);
    tex.needsUpdate = true;
    const uniforms = {
      uTime: { value: 0 },
      uFreq: { value: 0.4 },
      uSpeed: { value: 2 },
      uGlow: { value: 1 },
      uAmbient: { value: 1 },
      uFog: { value: 0.05 },
      uWidth: { value: 0.6 },
      uGrain: { value: 1 },
      uCyan: { value: lin(CYAN) },
      uFogColor: { value: lin('#020a0e') },
      uLamp: { value: new THREE.Vector4() },
      uLampColor: { value: lin('#d8f3ff') },
      uLampFall: { value: 0.05 },
      uPulse: { value: new THREE.Vector4(0, 0, 1, 0) },
      uPath: { value: tex },
      uPathX: { value: new THREE.Vector2(x0, x1) },
    };
    const mat = new THREE.ShaderMaterial({ vertexShader: SEABED_VERT, fragmentShader: SEABED_FRAG, uniforms });
    const ground = new THREE.Mesh(g, mat);
    ground.frustumCulled = false;
    const out = new THREE.Group();
    out.add(ground);
    const n = spec.nodules ?? 0;
    if (n) {
      const r = mulberry(spec.seed ?? 3);
      const ico = new THREE.IcosahedronGeometry(1, 3);
      const p = ico.attributes.position as THREE.BufferAttribute;
      const v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const k = 1 + 0.16 * Math.sin(v.x * 5 + 1) * Math.sin(v.y * 4.3 + 2) + 0.10 * Math.sin(v.z * 9 + v.x * 6);
        p.setXYZ(i, v.x * k, v.y * k * 0.62, v.z * k);
      }
      ico.computeVertexNormals();
      const inst = new THREE.InstancedMesh(ico, mat, n);
      const m = new THREE.Matrix4();
      for (let i = 0; i < n; i++) {
        const x = x0 + (x1 - x0) * Math.pow(r(), 1.5);
        const side = r() < 0.5 ? -1 : 1;
        const z = spec.cableZ(x) + side * (0.35 + Math.pow(r(), 2) * spec.halfWidth * 0.6);
        const size = 0.025 + 0.13 * Math.pow(r(), 4);
        m.compose(
          new THREE.Vector3(x, spec.height(x, z) + size * 0.2, z),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 0.6, r() * 6.28, r() * 0.6)),
          new THREE.Vector3(size, size, size)
        );
        inst.setMatrixAt(i, m);
      }
      inst.frustumCulled = false;
      out.add(inst);
    }
    return { out, uniforms };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const u = group.uniforms;
  u.uTime.value = time;
  u.uFreq.value = look.freq ?? 0.4;
  u.uSpeed.value = look.speed ?? 2;
  u.uGlow.value = look.glow ?? 1;
  u.uAmbient.value = look.ambient ?? 1;
  u.uFog.value = look.fog ?? 0.05;
  u.uWidth.value = look.width ?? 0.6;
  u.uLamp.value.set(...(look.lamp ?? [0, 0, 0, 0]));
  if (look.lampColor) u.uLampColor.value.copy(lin(look.lampColor));
  u.uLampFall.value = look.lampFall ?? 0.05;
  u.uPulse.value.set(...(look.pulse ?? [0, 0, 1]), 0);
  if (look.fogColor) u.uFogColor.value.copy(lin(look.fogColor));
  return <primitive object={group.out} />;
};

/** Smooth layered dunes shared by both seabed scenes */
export function dunes(x: number, z: number, amp = 1): number {
  return (
    amp *
    (0.34 * Math.sin(x * 0.23 + 0.6 * Math.sin(z * 0.19)) * Math.cos(z * 0.21 + 0.4) +
      0.16 * Math.sin(x * 0.61 + z * 0.47 + 1.3) +
      0.05 * Math.sin(x * 1.7 - z * 1.1) +
      0.02 * Math.sin(x * 4.1 + z * 2.9))
  );
}
