import React, { useMemo } from 'react';
import * as THREE from 'three';
import { getJaw, getSkin, getSkull } from './anatomy';
import { getCanals, getCoil } from './innerEar';
import type { Solid, Vec3 } from './meshing';
import {
  BODY_VERT, BONE_FRAG, CORAL, glass, LABY_FRAG, LABY_VERT, light, lin, MINT, PEARL, SKIN_FRAG, THROAT,
} from './shaders';
import { useStage } from './VoiceStage';

/** Landmarks in head space (1 unit = 10 cm) */
export const MOUTH: Vec3 = [0, -0.45, 1.03];
export const EAR_HOLE: Vec3 = [0.74, -0.01, -0.03];
export const DRUM: Vec3 = [0.5, 0, 0];
export const COCHLEA: Vec3 = [0.3, 0.03, 0.12];
/** Coil size and attitude inside the head: the axis points forward and out, as in life */
export const COCHLEA_SCALE = 0.135;
export const COCHLEA_ROT: Vec3 = [-0.12, 0.95, 0.1];

export interface HeadPose {
  /** Overall glass brightness and outline strength */
  skin?: number;
  rim?: number;
  bone?: number;
  boneOpacity?: number;
  /** Times (s) of the two bass surges, idle hum, strength */
  surge?: [number, number, number, number];
  /** mint and amber energy in the inner ear, idle glow */
  ear?: [number, number, number];
  /** mint light at the mouth, at the ear canal, over the whole face */
  air?: [number, number, number];
  /** Slice bone (and glass) at this x */
  cut?: number;
  /** Eardrum vibration 0..1 */
  drum?: number;
}

function toGeometry(s: Solid): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(s.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(s.normal, 3));
  g.setIndex(new THREE.BufferAttribute(s.index, 1));
  return g;
}
const geoCache = new Map<Solid, THREE.BufferGeometry>();
const geo = (s: Solid) => {
  let g = geoCache.get(s);
  if (!g) geoCache.set(s, (g = toGeometry(s)));
  return g;
};

const v3 = (v: Vec3) => new THREE.Vector3(...v);

export const Head: React.FC<{ pose: HeadPose }> = ({ pose }) => {
  const { time } = useStage();
  const rig = useMemo(() => {
    const shared = {
      uTime: { value: 0 },
      uSurge: { value: new THREE.Vector4() },
      uThroat: { value: v3(THROAT) },
      uEar: { value: new THREE.Vector4(...COCHLEA, 0) },
      uAmber: { value: lin(CORAL) },
      uMint: { value: lin(MINT) },
    };
    const skinU = {
      ...shared,
      uTint: { value: lin('#cfe6e0') },
      uRim: { value: 1 },
      uGain: { value: 1 },
      uAir: { value: new THREE.Vector4() },
      uMouth: { value: v3(MOUTH) },
      uEarHole: { value: v3(EAR_HOLE) },
    };
    const skin = (back: boolean) =>
      new THREE.ShaderMaterial({
        vertexShader: BODY_VERT,
        fragmentShader: SKIN_FRAG,
        uniforms: { ...skinU, uBack: { value: back ? 1 : 0 } },
        ...glass({ side: back ? THREE.BackSide : THREE.FrontSide }),
      });
    const boneU = { ...shared, uBone: { value: lin('#dfe5dc') }, uGain: { value: 1 }, uOpacity: { value: 1 }, uCut: { value: 9 } };
    const boneDepth = new THREE.ShaderMaterial({
      vertexShader: BODY_VERT,
      fragmentShader: 'uniform float uCut; varying vec3 vN; varying vec3 vV; varying vec3 vP; void main() { if (vP.x > uCut) discard; gl_FragColor = vec4(0.0); }',
      uniforms: boneU,
      colorWrite: false,
      transparent: true,
      side: THREE.DoubleSide,
    });
    const bone = new THREE.ShaderMaterial({
      vertexShader: BODY_VERT,
      fragmentShader: BONE_FRAG,
      uniforms: boneU,
      ...glass({ side: THREE.DoubleSide }),
    });
    const labyU = { ...shared, uPearl: { value: lin(PEARL) }, uLevel: { value: new THREE.Vector4() } };
    const laby = new THREE.ShaderMaterial({ vertexShader: LABY_VERT, fragmentShader: LABY_FRAG, uniforms: labyU, ...light({ side: THREE.DoubleSide, depthTest: false }) });
    const skinDepth = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true });
    return { shared, skinU, boneU, labyU, back: skin(true), front: skin(false), bone, boneDepth, laby, skinDepth };
  }, []);

  const [m, a, idle] = pose.ear ?? [0, 0, 0.35];
  rig.shared.uTime.value = time;
  rig.shared.uSurge.value.set(...(pose.surge ?? [99, 99, 0, 0]));
  rig.shared.uEar.value.w = 1.1;
  rig.skinU.uGain.value = pose.skin ?? 1;
  rig.skinU.uRim.value = pose.rim ?? 1;
  rig.skinU.uAir.value.set(...(pose.air ?? [0, 0, 0]), 1);
  rig.boneU.uGain.value = pose.bone ?? 1;
  rig.boneU.uOpacity.value = pose.boneOpacity ?? 0.7;
  rig.boneU.uCut.value = pose.cut ?? 9;
  rig.labyU.uLevel.value.set(m, a, idle, 1);

  const skin = geo(getSkin());
  const bones = [geo(getSkull()), geo(getJaw())];
  return (
    <group>
      <mesh geometry={skin} material={rig.back} renderOrder={1} />
      {bones.map((g, i) => (
        <React.Fragment key={i}>
          <mesh geometry={g} material={rig.boneDepth} renderOrder={2} />
          <mesh geometry={g} material={rig.bone} renderOrder={3} />
        </React.Fragment>
      ))}
      <group position={COCHLEA} rotation={COCHLEA_ROT} scale={COCHLEA_SCALE}>
        <mesh geometry={getCoil()} material={rig.laby} renderOrder={5} />
        <mesh geometry={getCanals()} material={rig.laby} renderOrder={5} />
      </group>
      <Drum level={pose.drum ?? 0} glow={(pose.air?.[1] ?? 0) * 0.6 + 0.25} />
      <mesh geometry={skin} material={rig.skinDepth} renderOrder={8} />
      <mesh geometry={skin} material={rig.front} renderOrder={9} />
    </group>
  );
};

/** Eardrum: a glowing disc whose surface ripples as each wave lands */
export const Drum: React.FC<{ level: number; glow: number; order?: number }> = ({ level, glow, order = 6 }) => {
  const { time } = useStage();
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: `
uniform float uTime; uniform float uLevel; varying float vR; varying float vH;
void main() {
  vR = length(position.xy);
  vH = sin(vR * 7.0 - uTime * 30.0) * (1.0 - vR * vR);
  vec3 p = position; p.z += -0.35 * (1.0 - vR * vR) + 0.38 * uLevel * vH;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`,
        fragmentShader: `
uniform vec3 uMint; uniform float uLevel; uniform float uGlow; varying float vR; varying float vH;
void main() {
  float rim = exp(-pow((vR - 0.93) / 0.07, 2.0));
  float ring = pow(0.5 + 0.5 * vH, 2.0);
  vec3 c = uMint * (uGlow * (0.45 + 1.6 * rim) + uLevel * (0.5 + 2.4 * ring)) + vec3(0.6) * uLevel * exp(-vR * vR * 14.0);
  gl_FragColor = vec4(c, 1.0);
}`,
        uniforms: { uTime: { value: 0 }, uLevel: { value: 0 }, uGlow: { value: 0 }, uMint: { value: lin(MINT) } },
        ...light({ side: THREE.DoubleSide, depthTest: false }),
      }),
    []
  );
  mat.uniforms.uTime.value = time;
  mat.uniforms.uLevel.value = level;
  mat.uniforms.uGlow.value = glow;
  const disc = useMemo(() => {
    const g = new THREE.RingGeometry(0.001, 1, 48, 18);
    return g;
  }, []);
  return <mesh geometry={disc} material={mat} position={DRUM} rotation={[0, Math.PI / 2 - 0.25, 0]} scale={0.075} renderOrder={order} />;
};
