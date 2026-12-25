import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { mulberry } from '../cable3d/geometry';
import type { Wick } from './build';
import {
  FALL_FRAG, FALL_VERT, FLAME_FRAG, FLAME_VERT, GLASS_FRAG, GLASS_VERT, HALO_FRAG, HALO_VERT, MIST_FRAG, MIST_VERT,
  RIBBON_FRAG, RIBBON_VERT, SMOKE_FRAG, SMOKE_VERT, SPRAY_VERT, SURF_FRAG, SURF_VERT,
} from './shaders';
import { HIP, SHOULDER, SoldierParts, THIGH, UPPER } from './soldiers';
import { OVERLAY, useStage } from './TruceStage';

const ADD: Partial<THREE.ShaderMaterialParameters> = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };
/** Premultiplied output: alpha 0 adds light, alpha 1 covers */
const PRE: Partial<THREE.ShaderMaterialParameters> = {
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
};
const AFTER_LENS: Partial<THREE.ShaderMaterialParameters> = { ...PRE, depthTest: false, defines: { OVERLAY: 1 } };
const SOFT: Partial<THREE.ShaderMaterialParameters> = { transparent: true, depthWrite: false, side: THREE.DoubleSide };

function useMaterial(vertexShader: string, fragmentShader: string, own: Record<string, THREE.IUniform>, extra: Partial<THREE.ShaderMaterialParameters> = {}) {
  const { world } = useStage();
  const mat = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...world, ...own }, ...extra }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [world]
  );
  useEffect(() => () => mat.dispose(), [mat]);
  return mat;
}

/** The one opaque surface material, shared by everything solid in a stage */
export function useSurface(): THREE.ShaderMaterial {
  return useMaterial(SURF_VERT, SURF_FRAG, {}, { side: THREE.DoubleSide });
}

export const Solid: React.FC<{ geo: THREE.BufferGeometry; pos?: Vec3; quat?: THREE.Quaternion; rot?: Vec3; scale?: number }> = ({ geo, pos = [0, 0, 0], quat, rot = [0, 0, 0], scale = 1 }) => {
  const mat = useSurface();
  return <mesh geometry={geo} material={mat} position={pos} {...(quat ? { quaternion: quat } : { rotation: rot })} scale={scale} frustumCulled={false} />;
};

export const Crowd: React.FC<{ geo: THREE.BufferGeometry; at: { p: Vec3; yaw: number; s: number }[] }> = ({ geo, at }) => {
  const mat = useSurface();
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(geo, mat, at.length);
    m.frustumCulled = false;
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo, mat, at.length]);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  at.forEach((a, i) => mesh.setMatrixAt(i, m4.compose(new THREE.Vector3(...a.p), q.setFromEuler(e.set(0, a.yaw, 0)), new THREE.Vector3(a.s, a.s, a.s))));
  mesh.instanceMatrix.needsUpdate = true;
  return <primitive object={mesh} />;
};

/** Instanced quads with a static position and a per-frame effect triple */
function useSprites(n: number, base: () => THREE.BufferGeometry) {
  return useMemo(() => {
    const g = new THREE.InstancedBufferGeometry();
    const b = base();
    g.setAttribute('position', b.getAttribute('position'));
    g.setIndex(b.index);
    g.instanceCount = n;
    const pos = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    const fx = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    g.setAttribute('aPos', pos);
    g.setAttribute('aFx', fx);
    return { g, pos, fx };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);
}
type Triple = [number, number, number];
function fill(s: ReturnType<typeof useSprites>, n: number, p: (i: number) => Vec3, fx: (i: number) => Triple) {
  for (let i = 0; i < n; i++) {
    s.pos.setXYZ(i, ...p(i));
    s.fx.setXYZ(i, ...fx(i));
  }
  s.pos.needsUpdate = true;
  s.fx.needsUpdate = true;
}

/** Shared candle flicker: the same value drives the flame's halo and the light it throws */
export const flicker = (t: number, seed: number) =>
  1 + 0.09 * Math.sin(t * 6.1 + seed * 60) + 0.06 * Math.sin(t * 13.7 + seed * 110) + 0.04 * Math.sin(t * 23.9 + seed * 170);

export interface Burning extends Wick {
  /** 0 = out, 1 = burning, may overshoot while catching */
  level: number;
  /** Seconds since it went out; negative or undefined = no smoke */
  out?: number;
}

/** `lens` keeps a flame inside the depth of field (a lantern that goes out of focus) */
export const Candles: React.FC<{ items: Burning[]; size?: number; halo?: number; haloSize?: number; smoke?: number; smokeSize?: number; lens?: boolean }> = ({
  items, size = 0.062, halo = 1, haloSize = 0.5, smoke = 0, smokeSize = 0.55, lens = false,
}) => {
  const { time } = useStage();
  const n = items.length;
  const layer = lens ? 0 : OVERLAY;
  const quad = () => new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const flame = useSprites(n, quad);
  const glow = useSprites(n, () => new THREE.PlaneGeometry(1, 1));
  const wisp = useSprites(n, () => new THREE.PlaneGeometry(1, 1, 4, 40).translate(0, 0.5, 0));
  const flameMat = useMaterial(FLAME_VERT, FLAME_FRAG, {}, lens ? { ...PRE, depthWrite: true } : AFTER_LENS);
  const glowMat = useMaterial(HALO_VERT, HALO_FRAG, {}, lens ? PRE : AFTER_LENS);
  const smokeMat = useMaterial(SMOKE_VERT, SMOKE_FRAG, { uGain: { value: 1 } }, AFTER_LENS);
  smokeMat.uniforms.uGain.value = smoke;
  fill(flame, n, (i) => items[i].p, (i) => [items[i].level, items[i].seed, size]);
  fill(glow, n, (i) => [items[i].p[0], items[i].p[1] + size * 0.45, items[i].p[2]], (i) => [items[i].level * flicker(time, items[i].seed) * halo, haloSize * (0.8 + 0.4 * items[i].seed), 0.55]);
  fill(wisp, n, (i) => items[i].p, (i) => [items[i].out ?? -1, items[i].seed, smokeSize * (0.75 + 0.5 * items[i].seed)]);
  return (
    <>
      <mesh geometry={flame.g} material={flameMat} layers={layer} frustumCulled={false} renderOrder={4} />
      <mesh geometry={glow.g} material={glowMat} layers={layer} frustumCulled={false} renderOrder={5} />
      {smoke > 0 ? <mesh geometry={wisp.g} material={smokeMat} layers={OVERLAY} frustumCulled={false} renderOrder={6} /> : null}
    </>
  );
};

/** Layered snowfall wrapped around the camera, lit by every candle it drifts past */
export const Snowfall: React.FC<{ count?: number; center: Vec3; box?: Vec3; size?: number; wind?: Vec3; seed?: number; blur?: number; gain?: number }> = ({
  count = 3200, center, box = [9, 7, 12], size = 0.0185, wind = [0.12, -0.55, 0.05], seed = 1, blur = 1, gain = 3.2,
}) => {
  const { px, focus, aperture } = useStage();
  const geo = useMemo(() => {
    const rnd = mulberry(1000 + seed);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: count * 3 }, () => rnd() - 0.5), 3));
    g.setAttribute('aRnd', new THREE.Float32BufferAttribute(Array.from({ length: count * 4 }, () => rnd()), 4));
    return g;
  }, [count, seed]);
  const mat = useMaterial(FALL_VERT, FALL_FRAG, {
    uPx: { value: 1 }, uBox: { value: new THREE.Vector3() }, uCenter: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector3() },
    uLens: { value: new THREE.Vector2() }, uSize: { value: 0.01 }, uGain: { value: 1 },
  }, AFTER_LENS);
  const u = mat.uniforms;
  u.uPx.value = px;
  u.uBox.value.set(...box);
  u.uCenter.value.set(...center);
  u.uWind.value.set(...wind);
  u.uLens.value.set(focus, Math.max(aperture, 3) * blur);
  u.uSize.value = size;
  u.uGain.value = gain;
  return <points geometry={geo} material={mat} layers={OVERLAY} frustumCulled={false} renderOrder={8} />;
};

export const Mist: React.FC<{ z: number; y?: number; w?: number; h?: number; gain?: number; seed?: number; x?: number }> = ({ z, y = 0, w = 16, h = 2.4, gain = 0.6, seed = 0, x = 0 }) => {
  const mat = useMaterial(MIST_VERT, MIST_FRAG, { uGain: { value: gain }, uSeed: { value: seed } }, SOFT);
  mat.uniforms.uGain.value = gain;
  return (
    <mesh position={[x, y + h / 2, z]} scale={[w, h, 1]} material={mat} renderOrder={3} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
    </mesh>
  );
};

/** A band of song: thin parallel strands that roll like silk along a curve */
export const Ribbon: React.FC<{
  path: [Vec3, Vec3, Vec3, Vec3]; color: THREE.Vector3; core: THREE.Vector3; gain?: number; front: number; tail?: number;
  wave?: [number, number, number, number]; spread?: number; strands?: number; width?: number; seed?: number;
}> = ({ path, color, core, gain = 1, front, tail = 1.6, wave = [0.2, 1.4, 0, 1], spread = 0.16, strands = 9, width = 0.02, seed = 0 }) => {
  const geo = useMemo(() => {
    const pos: number[] = [], st: number[] = [], idx: number[] = [];
    const n = 220;
    for (let s = 0; s < strands; s++) {
      const k = strands > 1 ? (s / (strands - 1)) * 2 - 1 : 0;
      for (let i = 0; i <= n; i++)
        for (const e of [-1, 1]) {
          pos.push(i / n, e * width, spread);
          st.push(k, (s * 0.37 + seed) % 1);
          if (i < n && e < 0) {
            const o = pos.length / 3 - 1;
            idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
          }
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aStrand', new THREE.Float32BufferAttribute(st, 2));
    g.setIndex(idx);
    return g;
  }, [strands, width, spread, seed]);
  const mat = useMaterial(RIBBON_VERT, RIBBON_FRAG, {
    uP: { value: path.map((p) => new THREE.Vector3(...p)) }, uWave: { value: new THREE.Vector4(...wave) },
    uColor: { value: color }, uCore: { value: core }, uGain: { value: 1 }, uFront: { value: 0 }, uTail: { value: tail }, uWidth: { value: width },
  }, AFTER_LENS);
  mat.uniforms.uGain.value = gain;
  mat.uniforms.uFront.value = front;
  (mat.uniforms.uP.value as THREE.Vector3[]).forEach((v, i) => v.set(...path[i]));
  return <mesh geometry={geo} material={mat} layers={OVERLAY} frustumCulled={false} renderOrder={7} />;
};

export const Glass: React.FC<{ geo: THREE.BufferGeometry; pos: Vec3; rot?: Vec3; gain: number }> = ({ geo, pos, rot = [0, 0, 0], gain }) => {
  const mat = useMaterial(GLASS_VERT, GLASS_FRAG, { uGain: { value: gain } }, ADD);
  mat.uniforms.uGain.value = gain;
  return <mesh geometry={geo} material={mat} position={pos} rotation={rot} renderOrder={6} />;
};

export const Spray: React.FC<{ hit: Vec3; since: number; power?: number; count?: number; seed?: number; drift?: Vec3 }> = ({ hit, since, power = 1, count = 900, seed = 1, drift = [0, 0, 0] }) => {
  const { px } = useStage();
  const geo = useMemo(() => {
    const rnd = mulberry(77 + seed);
    const pos: number[] = [], r: number[] = [];
    for (let i = 0; i < count; i++) {
      const a = rnd() * 6.2832;
      const out = (0.25 + 1.15 * Math.pow(rnd(), 1.4)) * power;
      pos.push(Math.cos(a) * out + drift[0], (0.25 + 1.9 * Math.pow(rnd(), 1.6)) * power + drift[1], Math.sin(a) * out + drift[2]);
      r.push(rnd(), rnd(), rnd(), rnd());
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aRnd', new THREE.Float32BufferAttribute(r, 4));
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, seed, power]);
  const mat = useMaterial(SPRAY_VERT, FALL_FRAG.replace('varying float vSoft;', '').replace(/vSoft/g, '0.0'), { uHit: { value: new THREE.Vector4() }, uPx: { value: 1 } }, AFTER_LENS);
  mat.uniforms.uHit.value.set(...hit, since);
  mat.uniforms.uPx.value = px;
  return since > -0.05 && since < 3 ? <points geometry={geo} material={mat} layers={OVERLAY} frustumCulled={false} renderOrder={9} /> : null;
};

// ---------------------------------------------------------------- jointed figure
export interface Arm {
  /** Radians: negative swings forward; then outward lift, elbow bend, twist of the forearm */
  swing: number;
  lift?: number;
  elbow?: number;
  twist?: number;
}
export interface Pose {
  pos: Vec3;
  yaw: number;
  /** Walk phase in radians: left heel lands at PI/2, right at 3PI/2 */
  phase?: number;
  /** Hip swing amplitude in radians, 0 = standing */
  stride?: number;
  lean?: number;
  left?: Arm;
  right?: Arm;
}

export const Soldier: React.FC<{ parts: SoldierParts; pose: Pose }> = ({ parts, pose }) => {
  const mat = useSurface();
  const { phase = 0, stride = 0, lean = 0 } = pose;
  const leg = (s: 1 | -1) => {
    const a = phase + (s < 0 ? Math.PI : 0);
    // Forward swing of the hip, knee folding only while the foot travels forward
    return { hip: -stride * Math.sin(a) + 0.02, knee: 0.08 + stride * 1.7 * Math.pow(Math.max(0, Math.cos(a)), 1.4) };
  };
  const bob = -0.5 * 0.88 * stride * stride * Math.pow(Math.sin(phase), 2);
  const m = (g: THREE.BufferGeometry) => <mesh geometry={g} material={mat} frustumCulled={false} />;
  return (
    <group position={[pose.pos[0], pose.pos[1] + bob, pose.pos[2]]} rotation={[0, pose.yaw, 0]}>
      <group rotation={[lean, 0, 0.018 * Math.cos(phase) * Math.min(1, stride * 4)]}>
        {m(parts.body)}
        {([1, -1] as const).map((s) => {
          const arm = (s > 0 ? pose.left : pose.right) ?? { swing: stride * 0.75 * Math.sin(phase + (s < 0 ? Math.PI : 0)), lift: 0.09, elbow: 0.32 };
          return (
            <group key={s} position={[s * SHOULDER[0], SHOULDER[1], SHOULDER[2]]} rotation={[arm.swing, 0, s * (arm.lift ?? 0.09)]}>
              {m(parts.upper)}
              <group position={[0, -UPPER, 0]} rotation={[-(arm.elbow ?? 0.3), arm.twist ?? 0, 0]} scale={[s, 1, 1]}>{m(parts.fore)}</group>
            </group>
          );
        })}
      </group>
      {([1, -1] as const).map((s) => {
        const l = leg(s);
        return (
          <group key={s} position={[s * HIP[0], HIP[1] * Math.cos(lean), HIP[1] * Math.sin(lean)]} rotation={[l.hip + lean, 0, 0]}>
            {m(parts.thigh)}
            <group position={[0, -THIGH, 0]} rotation={[l.knee, 0, 0]}>{m(parts.shin)}</group>
          </group>
        );
      })}
    </group>
  );
};
