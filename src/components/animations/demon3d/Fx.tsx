import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { clamp01, lerp, range } from '../brain3d/Brain3DStage';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { lin } from '../cable3d/shaders';
import { hash } from '../dogs3d/moves';
import { once } from '../vault3d/geometry';
import { DIM } from './CoreModel';
import { ION } from './materials';

const TAU = Math.PI * 2;
const add = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, depthTest = true) =>
  new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, depthTest, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
const PLAIN = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/** Camera-facing glow. Depth tested, so light inside the shells only leaks out where there is a gap. */
export const Halo: React.FC<{ at: Vec3; size: number; gain: number; color?: string; through?: boolean }> = ({ at, size, gain, color = ION, through = false }) => {
  const mat = useMemo(() => add(
    /* glsl */ `uniform float uSize; varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy * uSize * 2.0; gl_Position = projectionMatrix * c; }`,
    /* glsl */ `uniform vec3 uC; varying vec2 vUv; void main() { float d = length(vUv); float f = pow(max(0.0, 1.0 - d), 2.0) * 0.5 + exp(-d * d * 14.0); gl_FragColor = vec4(uC * f * smoothstep(1.0, 0.8, d), 1.0); }`,
    { uC: { value: new THREE.Vector3() }, uSize: { value: 1 } }, !through), [through]);
  mat.uniforms.uC.value.copy(lin(color, gain));
  mat.uniforms.uSize.value = size;
  return gain > 0.001 ? <mesh geometry={once('demon-quad', () => new THREE.PlaneGeometry(1, 1))} material={mat} position={at} frustumCulled={false} renderOrder={20} /> : null;
};

/** The thin sheet of ionized air that lies in the split plane between the shells */
export const GapSheet: React.FC<{ gain: number; tilt: number; time: number; reach?: number }> = ({ gain, tilt, time, reach = 2.5 }) => {
  const mat = useMemo(() => add(PLAIN, /* glsl */ `
    uniform vec3 uC; uniform float uT; varying vec2 vUv;
    void main() {
      vec2 q = vUv * 2.0 - 1.0; float d = length(q), a = atan(q.y, q.x);
      float w = 0.72 + 0.16 * sin(a * 7.0 + uT * 3.1) + 0.12 * sin(a * 17.0 - uT * 5.3 + d * 9.0);
      float f = smoothstep(0.28, 0.36, d) * exp(-(d - 0.3) * 3.4) * smoothstep(1.0, 0.75, d);
      gl_FragColor = vec4(uC * f * w, 1.0);
    }`, { uC: { value: new THREE.Vector3() }, uT: { value: 0 } }), []);
  mat.uniforms.uC.value.copy(lin(ION, gain));
  mat.uniforms.uT.value = time;
  const geo = once('demon-sheet', () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2));
  if (gain <= 0.001) return null;
  return (
    <group>
      {[0.3, 0.5, 0.7].map((k) => (
        <group key={k} position={[0, 0.01, -DIM.R]} rotation={[-tilt * k, 0, 0]}>
          <mesh geometry={geo} material={mat} position={[0, 0, DIM.R]} scale={reach} renderOrder={18} />
        </group>
      ))}
    </group>
  );
};

/** X-ray ghost of the metal removed by the cutaway */
export const GhostShell: React.FC<{ gain: number; tilt: number }> = ({ gain, tilt }) => {
  const mat = useMemo(() => add(
    /* glsl */ `varying vec3 vN; varying vec3 vV; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vV = normalize(-p.xyz); vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * p; }`,
    /* glsl */ `uniform vec3 uC; varying vec3 vN; varying vec3 vV; void main() { float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.6); gl_FragColor = vec4(uC * (f + 0.02), 1.0); }`,
    { uC: { value: new THREE.Vector3() } }), []);
  mat.uniforms.uC.value.copy(lin('#7dd3fc', gain));
  const half = once('demon-ghost', () => [DIM.R * 0.998, DIM.cavity * 1.002].map((r) => new THREE.SphereGeometry(r, 96, 32, 0, TAU, 0, Math.PI / 2)));
  return (
    <>
      <group position={[0, 0, -DIM.R]} rotation={[-tilt, 0, 0]}>{half.map((g, i) => <mesh key={i} geometry={g} material={mat} position={[0, 0, DIM.R]} renderOrder={15} />)}</group>
      {half.map((g, i) => <mesh key={i} geometry={g} material={mat} scale={[1, -1, 1]} renderOrder={15} />)}
    </>
  );
};

/**
 * Neutrons in the open sector of the cutaway: out of the core, scattered in the beryllium, back into the core. Closed form in
 * time, so any frame renders on its own. `crowd` 0..1 is how many of them are alive.
 */
export const Neutrons: React.FC<{ time: number; crowd: number; tilt: number; count?: number; gain?: number }> = ({ time, crowd, tilt, count = 460, gain = 1 }) => {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const geo = once('demon-neutron', () => new THREE.SphereGeometry(1, 10, 8));
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), []);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), P = new THREE.Vector3(), V = new THREE.Vector3();
    const q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), S = new THREE.Vector3(), mm = new THREE.Matrix4(), col = new THREE.Color(), base = lin(ION), hot = lin('#e0f7ff');
    const dir = (out: THREE.Vector3, az: number, sy: number, r: number) => { const c = Math.sqrt(1 - sy * sy); return out.set(r * c * Math.sin(az), r * sy, r * c * Math.cos(az)); };
    for (let i = 0; i < count; i++) {
      const life = 0.75 + 0.6 * hash(i, 1), x = time / life + hash(i, 2) * 7, n = Math.floor(x), f = x - n;
      const k = i * 7 + n * 131, h = (j: number) => hash(k, j);
      // Centre of the open sector is az = -65 deg
      const az = -1.135 + (h(3) - 0.5) * 1.75, sy = (h(4) - 0.5) * 1.7;
      dir(A, az + (h(5) - 0.5) * 0.9, clamp01(sy * 0.5 + 0.5) * 2 - 1 > 0.98 ? 0.98 : sy, DIM.core);
      dir(B, az, sy, lerp(DIM.cavity + 0.1, DIM.R * 0.96, h(6) ** 1.6));
      if (sy > 0) B.y += tilt * (DIM.R + B.z);
      dir(C, az + (h(7) - 0.5) * 1.1, Math.max(-0.9, Math.min(0.9, sy + (h(8) - 0.5) * 0.9)), DIM.core);
      const out = f < 0.5, u = out ? f * 2 : f * 2 - 1;
      P.lerpVectors(out ? A : B, out ? B : C, u);
      V.subVectors(out ? B : C, out ? A : B).normalize();
      const on = range(crowd, i / count, i / count + 0.02) * Math.min(1, f * 10) * Math.min(1, (1 - f) * 10);
      const flare = Math.exp(-Math.abs(f - 0.5) * 26);
      const s = (0.011 + 0.007 * h(9)) * (1 + 1.5 * flare);
      q.setFromUnitVectors(X, V);
      mm.compose(P, q, S.set(on > 0 ? s * lerp(13, 1.1, Math.min(1, flare * 1.6)) : 0, on > 0 ? s : 0, on > 0 ? s : 0));
      m.setMatrixAt(i, mm);
      const g = on * gain * (1.1 + 4 * flare), w = 0.35 + 0.65 * flare;
      col.setRGB(lerp(base.x, hot.x, w) * g, lerp(base.y, hot.y, w) * g, lerp(base.z, hot.z, w) * g, THREE.LinearSRGBColorSpace);
      m.setColorAt(i, col);
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[geo, mat, count]} frustumCulled={false} renderOrder={16} />;
};

/** Ionized air: a shock shell bursting off the sphere and heat rings running out over the bench */
export const Shockwave: React.FC<{ t: number; hold: number }> = ({ t, hold }) => {
  const camera = useThree((s) => s.camera);
  const mats = useMemo(() => ({
    shell: add(
      /* glsl */ `varying vec3 vN; varying vec3 vV; varying vec3 vP; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vV = normalize(-p.xyz); vN = normalize(normalMatrix * normal); vP = position; gl_Position = projectionMatrix * p; }`,
      /* glsl */ `uniform vec3 uC; uniform float uT; varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main() { float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2); float w = 0.75 + 0.25 * sin(vP.y * 15.0 + 4.0 * sin(vP.x * 5.0 + uT * 2.0) + uT * 6.0); gl_FragColor = vec4(uC * f * w, 1.0); }`,
      { uC: { value: new THREE.Vector3() }, uT: { value: 0 } }),
    rings: add(PLAIN, /* glsl */ `
      uniform vec3 uC; uniform vec3 uH; uniform float uT; uniform float uHold; varying vec2 vUv;
      void main() {
        vec2 q = (vUv * 2.0 - 1.0) * 11.0; float r = length(q);
        vec3 c = vec3(0.0);
        for (int i = 0; i < 3; i++) { float age = uT - float(i) * 0.16; if (age > 0.0) { float R = 1.6 + 7.5 * (1.0 - exp(-age * 1.9)); float w = 0.10 + 0.22 * age; c += uC * exp(-pow((r - R) / w, 2.0)) * exp(-age * 1.5) * 1.6; } }
        // Slow concentric heat after the front has passed
        float s = 0.5 + 0.5 * sin((r - uT * 1.5) * 5.2); c += mix(uC, uH, 0.35) * pow(s, 6.0) * exp(-r * 0.33) * uHold * 0.55 * smoothstep(1.4, 2.4, r);
        c += uC * exp(-r * 0.55) * uHold * 0.6;
        gl_FragColor = vec4(c * smoothstep(11.0, 8.0, r), 1.0);
      }`, { uC: { value: new THREE.Vector3() }, uH: { value: lin('#ffb26b', 1) }, uT: { value: 0 }, uHold: { value: 0 } }),
  }), []);
  void camera;
  if (t <= 0) return null;
  const blast = Math.exp(-t * 2.4), r = DIM.R * (1.02 + 3.1 * (1 - Math.exp(-t * 2.6)));
  mats.shell.uniforms.uC.value.copy(lin(ION, 2.6 * blast));
  mats.shell.uniforms.uT.value = t;
  mats.rings.uniforms.uC.value.copy(lin(ION, 1.1));
  mats.rings.uniforms.uT.value = t;
  mats.rings.uniforms.uHold.value = hold;
  return (
    <>
      <mesh geometry={once('demon-shock', () => new THREE.SphereGeometry(1, 96, 64))} material={mats.shell} scale={r} renderOrder={22} />
      <mesh geometry={once('demon-rings', () => new THREE.PlaneGeometry(22, 22).rotateX(-Math.PI / 2))} material={mats.rings} position={[0, DIM.bench + 0.02, 0]} renderOrder={17} />
    </>
  );
};
