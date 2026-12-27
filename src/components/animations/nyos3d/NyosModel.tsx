import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { lin } from '../cable3d/shaders';
import { OVERLAY, useStage } from './NyosStage';
import {
  FACE_FRAG, FACE_VERT, FOG_FRAG, FOG_VERT, LAKE_FRAG, MAX_RINGS, PLAIN_VERT, RELIEF_FRAG, RELIEF_VERT, SOLID_FRAG, WATER_FRAG,
} from './shaders';
import { BED_Y, clamp01, faceGeometry, fogGeometry, mix, once, rnd, smooth, terraceMeshes, treadAt, WATER_Y, waterFaceGeometry } from './terrain';

type Uniforms = Record<string, THREE.IUniform>;

function useMesh(geometry: () => THREE.BufferGeometry, material: () => THREE.ShaderMaterial, setup?: (m: THREE.Mesh) => void): [THREE.Mesh, Uniforms] {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(geometry(), material());
    m.frustumCulled = false;
    setup?.(m);
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Geometry is shared for the life of the tab; only the material belongs to this mount
  useEffect(() => () => (mesh.material as THREE.Material).dispose(), [mesh]);
  return [mesh, (mesh.material as THREE.ShaderMaterial).uniforms];
}

export interface Ring {
  x: number;
  z: number;
  /** 0..1 expanding pulse */
  pulse: number;
  alpha: number;
}
export interface NyosState {
  /** Card colours of the lowest and highest terraces */
  low?: string;
  high?: string;
  /** Contour ink brightness and weight in pixels at 1080 wide */
  line?: number;
  linePx?: number;
  rings?: Ring[];
  /** Lake from above: 0 blue .. 1 red */
  red?: number;
  churn?: number;
  swirl?: number;
  boil?: number;
  /** Half section only */
  gas?: number;
  burst?: number;
  waterRed?: number;
  clear?: number;
  heat?: number;
  /** 0 = pipes hang above the lake, 1 = resting on the bed; undefined = no pipes */
  pipes?: [number, number, number];
  pipeFlow?: number;
  /** Arc length reached by the gas front; undefined = no gas sheet */
  front?: number;
  thick?: number;
  dense?: number;
  gasSpeed?: number;
  /** Liquid metal glint on the running gas */
  sheen?: number;
}

export const PIPES: [number, number][] = [[-2.35, 0.16], [0, 0.16], [2.35, 0.16]];

const Section: React.FC<{ state: NyosState }> = ({ state }) => {
  const { world, time } = useStage();
  const [face, f] = useMesh(faceGeometry, () =>
    new THREE.ShaderMaterial({ vertexShader: FACE_VERT, fragmentShader: FACE_FRAG, side: THREE.DoubleSide, uniforms: { ...world, uHeat: { value: 1 }, uPulse: { value: 0 }, uRock: { value: lin('#4A3F39', 0.62) } } })
  );
  const [water, w] = useMesh(waterFaceGeometry, () =>
    new THREE.ShaderMaterial({ vertexShader: FACE_VERT, fragmentShader: WATER_FRAG, side: THREE.DoubleSide, uniforms: { ...world, uGas: { value: 0 }, uBurst: { value: 0 }, uWaterRed: { value: 0 }, uClear: { value: 0 } } })
  );
  f.uHeat.value = state.heat ?? 1;
  f.uPulse.value = Math.sin(time * 1.3) * 0.6 + Math.sin(time * 2.9) * 0.4;
  w.uGas.value = state.gas ?? 0;
  w.uBurst.value = state.burst ?? 0;
  w.uWaterRed.value = state.waterRed ?? 0;
  w.uClear.value = state.clear ?? 0;
  return (
    <>
      <primitive object={face} />
      <primitive object={water} />
    </>
  );
};

const Pipes: React.FC<{ down: [number, number, number]; flow: number; cut: boolean }> = ({ down, flow, cut }) => {
  const { world } = useStage();
  const kit = useMemo(() => {
    const mat = (alb: string, spec: number) =>
      new THREE.ShaderMaterial({
        vertexShader: PLAIN_VERT, fragmentShader: SOLID_FRAG,
        uniforms: { ...world, uAlb: { value: lin(alb) }, uSpec: { value: spec }, uFlow: { value: 0 }, uGain: { value: 1 } },
      });
    return {
      tube: new THREE.CylinderGeometry(0.085, 0.085, 1, 28, 1), foot: new THREE.CylinderGeometry(0.17, 0.12, 0.22, 28, 1),
      raft: new THREE.TorusGeometry(0.42, 0.075, 14, 48), deck: new THREE.CylinderGeometry(0.30, 0.30, 0.06, 36, 1),
      white: mat('#F7F6F3', 1), bone: mat('#D9D5CD', 0),
    };
  }, [world]);
  useEffect(() => () => Object.values(kit).forEach((o) => o.dispose()), [kit]);
  kit.white.uniforms.uFlow.value = flow;
  const top = WATER_Y + 0.42, full = top - (BED_Y + 0.28);
  return (
    <>
      {PIPES.map(([x, z], i) => {
        const d = clamp01(down[i]);
        if (d <= 0) return null;
        // The string of pipe is lowered through the raft
        const above = (1 - d) * 7.5;
        const y1 = top + above, y0 = y1 - full;
        return (
          <group key={x} position={[x, 0, cut ? z : -0.2]}>
            <mesh geometry={kit.tube} material={kit.white} position={[0, (y0 + y1) / 2, 0]} scale={[1, y1 - y0, 1]} />
            <mesh geometry={kit.foot} material={kit.white} position={[0, y0, 0]} />
            <mesh geometry={kit.raft} material={kit.bone} position={[0, WATER_Y + 0.05, 0]} rotation={[Math.PI / 2, 0, 0]} />
            <mesh geometry={kit.deck} material={kit.bone} position={[0, WATER_Y + 0.10, 0]} />
          </group>
        );
      })}
    </>
  );
};

/** Stepped relief, lake, optional half section, siphon pipes and gas sheet, posed by a plain `NyosState` */
export const NyosModel: React.FC<{ state: NyosState; cut?: boolean }> = ({ state, cut = false }) => {
  const { world, time, camera } = useStage();
  const relief = useMemo(() => terraceMeshes(
    new THREE.ShaderMaterial({
      vertexShader: RELIEF_VERT, fragmentShader: RELIEF_FRAG, side: THREE.DoubleSide,
      uniforms: {
        ...world, uLow: { value: null }, uHigh: { value: null }, uLine: { value: 1 }, uLinePx: { value: 1.2 }, uWarm: { value: 0 }, uRingPx: { value: 2.4 },
        uRings: { value: Array.from({ length: MAX_RINGS }, () => new THREE.Vector4()) },
      },
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ), []);
  const ash = (relief.children[0] as THREE.Mesh).material as THREE.ShaderMaterial;
  useEffect(() => () => ash.dispose(), [ash]);
  // Near tiles first: hidden ones then cost almost nothing
  const eye = new THREE.Vector3(...camera.position);
  relief.children.forEach((m) => {
    m.visible = !(cut && m.userData.front);
    m.renderOrder = 1 + (m.userData.centre as THREE.Vector3).distanceTo(eye) * 0.01;
  });
  const r = ash.uniforms;
  r.uLow.value = lin(state.low ?? '#2A2822');
  r.uHigh.value = lin(state.high ?? '#8E867B');
  r.uLine.value = state.line ?? 1;
  r.uLinePx.value = state.linePx ?? 1.15;
  (r.uRings.value as THREE.Vector4[]).forEach((v, i) => {
    const q = state.rings?.[i];
    if (q) v.set(q.x, q.z, q.pulse, q.alpha);
    else v.set(0, 0, 0, 0);
  });
  const [lake, l] = useMesh(
    () => once('lakeDisc', () => {
      const g = new THREE.CircleGeometry(6.2, 96);
      g.rotateX(-Math.PI / 2);
      g.translate(0, WATER_Y, 0);
      return g;
    }),
    () => new THREE.ShaderMaterial({ vertexShader: PLAIN_VERT, fragmentShader: LAKE_FRAG, uniforms: { ...world, uRed: { value: 0 }, uChurn: { value: 0 }, uSwirl: { value: 0 }, uBoil: { value: 0 }, uOpen: { value: 0 } } })
  );
  l.uRed.value = state.red ?? 0;
  l.uChurn.value = state.churn ?? 0;
  l.uSwirl.value = state.swirl ?? 0;
  l.uBoil.value = state.boil ?? 0;
  const [fog, g] = useMesh(
    fogGeometry,
    () => new THREE.ShaderMaterial({
      vertexShader: FOG_VERT, fragmentShader: FOG_FRAG, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...world, uFront: { value: 0 }, uThick: { value: 0 }, uDense: { value: 1 }, uSpeed: { value: 0 }, uSheen: { value: 0 } },
    }),
    (m) => {
      m.layers.set(OVERLAY);
      m.renderOrder = 10;
    }
  );
  fog.visible = state.front !== undefined && (state.thick ?? 1) > 0.001;
  g.uFront.value = state.front ?? 0;
  g.uThick.value = state.thick ?? 1;
  g.uDense.value = state.dense ?? 1;
  g.uSpeed.value = state.gasSpeed ?? 0.06;
  g.uSheen.value = state.sheen ?? 0;
  void time;
  return (
    <>
      <primitive object={relief} />
      <primitive object={lake} />
      {cut ? <Section state={state} /> : null}
      {state.pipes ? <Pipes down={state.pipes} flow={state.pipeFlow ?? 0} cut={cut} /> : null}
      <primitive object={fog} />
    </>
  );
};

/**
 * A slab of the crater wall lets go: thin terrace cards sliding into the lake. `t` = seconds since release.
 * `emerge`: each card lifts out of the wall as it breaks away, instead of the whole slab showing at once.
 */
export const Rockslide: React.FC<{ t: number; count?: number; emerge?: boolean }> = ({ t, count = 70, emerge }) => {
  const { world } = useStage();
  const mesh = useMemo(() => {
    const s = new THREE.Shape();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2, rad = 1 + 0.16 * Math.sin(a * 2 + 0.6) + 0.10 * Math.sin(a * 3 + 2) + 0.05 * Math.sin(a * 5);
      if (i) s.lineTo(Math.cos(a) * rad, Math.sin(a) * rad * 0.72);
      else s.moveTo(rad, 0);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.42, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 });
    g.rotateX(-Math.PI / 2);
    const m = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        vertexShader: PLAIN_VERT, fragmentShader: SOLID_FRAG,
        uniforms: { ...world, uAlb: { value: lin('#8A7F74') }, uSpec: { value: 0 }, uFlow: { value: 0 }, uGain: { value: 1 } },
      }),
      count
    );
    m.frustumCulled = false;
    return m;
  }, [world, count]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    },
    [mesh]
  );
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < count; i++) {
    const p = slabAt(i, t);
    const out = emerge ? smooth(0, 0.14, p.tip) : 1;
    const size = (0.10 + 0.22 * Math.pow(rnd(i, 5), 2)) * Math.max(out, 1e-4);
    p.p[1] -= 0.3 * (1 - out);
    e.set(p.tip * (rnd(i, 6) - 0.5) * 3, rnd(i, 7) * 6.28 + p.tip * 2 * (rnd(i, 8) - 0.5), -0.75 * Math.min(1, p.tip * 2) + p.tip * (rnd(i, 9) - 0.5) * 2);
    m4.compose(new THREE.Vector3(...p.p), q.setFromEuler(e), new THREE.Vector3(size, size, size).multiplyScalar(p.show));
    mesh.setMatrixAt(i, m4);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.visible = t > 0;
  return <primitive object={mesh} />;
};
/** Slab `i` runs down the western wall, hits the water after about 0.8 s and sinks */
export function slabAt(i: number, t: number): { p: Vec3; tip: number; show: number; hit: number } {
  const delay = 0.55 * rnd(i, 1);
  const a = -Math.PI / 2 - 0.12 - 0.75 * rnd(i, 2);
  const from = 6.75 - 0.9 * rnd(i, 3), to = 4.2 - 0.9 * rnd(i, 4);
  const k = Math.max(0, t - delay) / 0.85;
  const u = Math.min(1.25, k * k);
  const r = mix(from, to, u);
  const x = Math.sin(a) * r, z = Math.cos(a) * r;
  const ground = r > 5.05 ? treadAt(x, z) + 0.12 : mix(WATER_Y - 1.4, WATER_Y + 0.35, smooth(to, 5.05, r));
  return { p: [x, ground + 0.45 * Math.sin(Math.PI * clamp01(u)) * rnd(i, 10), z], tip: u, show: t > 0 && u < 1.2 ? 1 : 0, hit: delay + 0.85 * Math.sqrt(0.75) };
}
