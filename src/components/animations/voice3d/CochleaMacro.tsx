import React, { useMemo } from 'react';
import * as THREE from 'three';
import { easeInOutCubic, easeInOutSine, easeOutCubic, lerp, range } from '../brain3d/Brain3DStage';
import type { CameraState } from '../brain3d/Brain3DStage';
import { ring } from '../cable3d/util';
import { CUES } from './cues';
import { coilFrame, coilRadius, Frame, getHairCells, getMembrane, getOpenCoil } from './innerEar';
import type { Vec3 } from './meshing';
import { CORAL, HAIR_FRAG, HAIR_VERT, LABY_FRAG, LABY_VERT, lin, MINT, PEARL } from './shaders';
import { useStage, VoiceStage } from './VoiceStage';
import { Dust, Glow, Ring, Rings, Strand, strandGeometry } from './Waves';

/** Strand path riding inside the opened coil: `lift` above the axis, `side` across it (tube radii) */
const riding = (lift: number, side: number, s0: number, s1: number, n: number): Frame[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const s = lerp(s0, s1, i / n);
    const f = coilFrame(s);
    const r = coilRadius(s);
    return { ...f, p: [0, 1, 2].map((k) => f.p[k] + f.b[k] * lift * r + f.n[k] * side * r) as Vec3 };
  });

export const CoilInterior: React.FC<{ mint: number; amber: number; idle: number; hair?: number }> = ({ mint, amber, idle, hair = 1 }) => {
  const { time } = useStage();
  const m = useMemo(() => {
    const level = { value: new THREE.Vector4() };
    const base = { uTime: { value: 0 }, uMint: { value: lin(MINT) }, uAmber: { value: lin(CORAL) }, uPearl: { value: lin(PEARL) } };
    const wall = new THREE.ShaderMaterial({ vertexShader: LABY_VERT, fragmentShader: LABY_FRAG, uniforms: { ...base, uLevel: level }, side: THREE.DoubleSide });
    const floor = new THREE.ShaderMaterial({ vertexShader: LABY_VERT, fragmentShader: LABY_FRAG, uniforms: { ...base, uLevel: { value: new THREE.Vector4() } }, side: THREE.DoubleSide });
    const cells = new THREE.ShaderMaterial({ vertexShader: HAIR_VERT, fragmentShader: HAIR_FRAG, uniforms: { ...base, uLevel: { value: new THREE.Vector4() } } });
    return { base, wall, floor, cells };
  }, []);
  m.base.uTime.value = time;
  m.wall.uniforms.uLevel.value.set(mint * 0.10, amber * 0.13, idle * 0.42, 1);
  m.floor.uniforms.uLevel.value.set(mint * 0.22, amber * 0.3, idle * 0.2, 1);
  m.cells.uniforms.uLevel.value.set(mint, amber, idle * 1.3, 0.066 * hair);
  return (
    <group>
      <mesh geometry={getOpenCoil()} material={m.wall} />
      <mesh geometry={getMembrane()} material={m.floor} />
      <mesh geometry={getHairCells()} material={m.cells} frustumCulled={false} />
    </group>
  );
};

export const CochleaMacro: React.FC<{ t: number; dur: number }> = ({ t, dur }) => {
  const C = CUES.boost;
  const swell = easeOutCubic(range(t, C.swell, C.swell + 0.7));
  const hit = ring(t, C.swell, 2.4);
  const lock = ring(t, C.lock, 2.4);
  const locked = easeOutCubic(range(t, C.lock, C.lock + 0.35));
  const rise = easeInOutCubic(range(t, C.rise - 1.0, C.warm + 0.9));
  const warm = range(t, C.warm - 0.2, C.warm + 0.6);
  const throb = 0.8 + 0.2 * Math.sin(t * 7.5);

  const geo = useMemo(
    () => ({
      mint: strandGeometry(riding(1.3, 0.3, 0.0, 0.9, 1500), 8),
      amber: strandGeometry(riding(1.12, -0.1, 0.0, 0.97, 1100), 12),
      sum: strandGeometry(riding(1.36, -0.1, 0.0, 0.965, 1500), 10),
    }),
    []
  );
  const M = lin(MINT), A = lin(CORAL);

  // Low glide along the opened first turn, then up and out until the whole spiral is in view
  const sAt = 0.085 + 0.034 * t;
  const f = coilFrame(sAt), g = coilFrame(sAt + 0.052);
  const low: CameraState = {
    position: [f.p[0] * 1.06 - f.t[0] * 0.2, f.p[1] * 1.06 - f.t[1] * 0.2, f.p[2] + 0.62],
    target: [g.p[0] * 0.98, g.p[1] * 0.98, g.p[2] + 0.02],
    fov: 40,
    roll: 0,
  };
  const spin = 0.12 * t;
  const high: CameraState = { position: [1.5 * Math.sin(spin) - 0.6, -1.75, 6.0 - 0.12 * t], target: [0.02, -0.08, 0.12], fov: 34, roll: 0.12 };
  const lp = (a: Vec3, b: Vec3): Vec3 => [lerp(a[0], b[0], rise), lerp(a[1], b[1], rise), lerp(a[2], b[2], rise)];
  const camera: CameraState = { position: lp(low.position, high.position), target: lp(low.target, high.target), fov: lerp(low.fov, high.fov, rise), roll: lerp(low.roll ?? 0, high.roll ?? 0, easeInOutSine(rise)) };

  const halo: Ring[] = [0, 1, 2, 3].flatMap((i) => {
    const age = t - C.lock - i * 0.16;
    const again = t - C.warm - i * 0.2;
    const mk = (a: number, amber: boolean): Ring => ({
      c: [0, 0, 0.05], u: [1, 0, 0], v: [0, 1, 0], r: a > 0 ? 1.0 + a * 0.75 : 0, th: amber ? 0.02 : 0.008,
      color: amber ? A : M, gain: a > 0 ? 0.75 * Math.exp(-a * 1.5) : 0, wobble: 0, phase: t * 4 + i,
    });
    return [mk(age, i % 2 === 0), mk(again, i % 2 === 0)];
  });
  return (
    <VoiceStage
      camera={camera}
      lens={{ focus: lerp(0.68, 5.9, rise), aperture: lerp(12, 4, rise) }}
      bloom={0.5}
      exposure={1}
      vignette={0.5}
      room={{ mint: 0.02, coral: 0.025 * swell + 0.01 * warm, coralPos: [0.5, 0.5], mintPos: [0.7, 0.75] }}
    >
      <CoilInterior mint={0.75 + 0.5 * lock} amber={(0.85 * throb + 0.5 * hit) * swell + 0.35 * warm} idle={0.34} />
      <Strand geometry={geo.mint} look={{ color: M, gain: 1.05 + 0.7 * lock, amp: 0.03 + 0.006 * locked, freq: 88, speed: 5.5, radius: 0.0062, harmonic: [0.3, 1.9], taper: [0.02, 0.35] }} />
      <Strand
        geometry={geo.amber}
        look={{ color: A, core: lin('#ffd9a8'), gain: swell * (1.0 + 0.8 * hit + 0.5 * lock + 0.25 * warm), amp: 0.056 * swell * (1 + 0.25 * warm), freq: 16, speed: 1.9, radius: 0.023 + 0.006 * warm, taper: [0.02, 0.05], reveal: [-0.1, 0.12 + 1.0 * easeOutCubic(range(t, C.swell, C.swell + 1.9))] }}
      />
      <Strand
        geometry={geo.sum}
        look={{ color: lin('#ffc58a'), core: lin('#fff3e2'), gain: locked * (0.75 + 1.2 * lock + 0.25 * warm), amp: 0.056, freq: 16, speed: 1.9, radius: 0.0105, harmonic: [0.34, 5.5], taper: [0.02, 0.08], reveal: [-0.1, 0.05 + 1.05 * range(t, C.lock, C.lock + 0.8)] }}
      />
      <Rings items={halo} />
      <Glow pos={[0, 0, 0.3]} size={3.2} color={CORAL} gain={0.03 * swell + 0.1 * lock + 0.02 * warm} order={2} />
      <Dust center={[0, 0, 0.6]} box={[4, 4, 4]} count={500} size={0.005} gain={0.5} color="#f3dcc8" />
    </VoiceStage>
  );
};
