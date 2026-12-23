import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { Fibers, FiberLook, Glows, MAT, SweptMaterial, useDispose } from './CableParts';
import { useStage } from './CableStage';
import { armorWires, sleeve, yarnJacket } from './geometry';
import { CYAN, FIBER_WHITE, GEL_FRAG, lin, LOCAL_VERT } from './shaders';

/** Layer order, inside out. Radii in cable units; every sleeve's local origin is its front lip. */
export const LAYERS = ['gel', 'copper', 'poly', 'steel', 'jacket'] as const;
export type LayerId = (typeof LAYERS)[number];
export const RADII = {
  bundle: 0.15,
  gel: [0.235, 0.165],
  copper: [0.335, 0.245],
  poly: [0.66, 0.345],
  steel: [0.745, 0.078],
  jacket: [1.0, 0.835],
} as const;
export const PITCH = 6.2;
const FIBER_COUNT = 8;
const BODY = 13;

export interface LayerPose {
  /** x of the front lip */
  x: number;
  visible?: boolean;
  /** Rotation about the cable axis */
  spin?: number;
  /** Radial scale (1 = seated) */
  open?: number;
  /** Light sweep: local x behind the lip, strength */
  sweep?: [number, number];
  sweepColor?: string;
}
export type CutawayPose = Record<LayerId, LayerPose>;

export interface CutawayProps {
  pose: CutawayPose;
  /** x of the fiber tips */
  tip?: number;
  /** Fibers fan out over their last units by this much */
  fan?: number;
  look?: FiberLook;
  gelGlow?: number;
  tipGain?: number;
  length?: number;
  /** Peels the steel wires open toward their front ends (thumbnails) */
  flare?: (x: number) => number;
}

function fiberOffset(i: number, x: number, tip: number, fan: number): [number, number] {
  if (i === 0) {
    const d = fan * 0.25 * Math.pow(Math.max(0, 1 - (tip - x) / 1.6), 2);
    return [d, d * 0.4];
  }
  const a = (i / (FIBER_COUNT - 1)) * Math.PI * 2 + x * 0.55;
  const r = 0.104 + fan * (0.55 + 0.45 * Math.sin(i * 2.4)) * Math.pow(Math.max(0, 1 - (tip - x) / 1.9), 2);
  return [Math.cos(a) * r, Math.sin(a) * r];
}
/** Slightly uneven cleaved ends read as real fibers */
const tipOf = (i: number, tip: number) => tip - 0.16 * ((i * 0.618) % 1);

export const CableCutaway: React.FC<CutawayProps> = ({
  pose,
  tip = 3.1,
  fan = 0.12,
  look,
  gelGlow = 1,
  tipGain = 1,
  length = BODY,
  flare,
}) => {
  const { time } = useStage();
  const parts = useMemo(() => {
    const mats = { copper: MAT.copper(), poly: MAT.poly(), steel: MAT.steel(), jacket: MAT.jacket() };
    const gelMat = new THREE.ShaderMaterial({
      vertexShader: LOCAL_VERT,
      fragmentShader: GEL_FRAG,
      uniforms: { uTime: { value: 0 }, uFreq: { value: 0.4 }, uSpeed: { value: 2 }, uGlow: { value: 1 }, uCyan: { value: lin(CYAN) } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mk = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = m !== gelMat;
      mesh.receiveShadow = m !== gelMat;
      return mesh;
    };
    return {
      gel: mk(sleeve(RADII.gel[0], RADII.gel[1], length, 0.012), gelMat),
      copper: mk(sleeve(RADII.copper[0], RADII.copper[1], length, 0.014), mats.copper),
      poly: mk(sleeve(RADII.poly[0], RADII.poly[1], length, 0.035), mats.poly),
      steel: mk(armorWires(RADII.steel[0], RADII.steel[1], 29, length, PITCH, flare), mats.steel),
      jacket: mk(yarnJacket(RADII.jacket[0], RADII.jacket[1], length, '#12191d', '#d4600f'), mats.jacket),
      gelMat,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useDispose(...LAYERS.map((l) => parts[l].geometry), ...LAYERS.map((l) => parts[l].material as THREE.Material));

  for (const l of LAYERS) {
    const p = pose[l];
    const m = parts[l];
    m.visible = p.visible !== false;
    m.position.x = p.x;
    m.rotation.x = p.spin ?? 0;
    m.scale.set(1, p.open ?? 1, p.open ?? 1);
    if (l !== 'gel') {
      const s = (m.material as SweptMaterial).userData.sweep;
      s.x.value = p.sweep?.[0] ?? 0;
      s.gain.value = p.sweep?.[1] ?? 0;
      s.width.value = 0.28;
      s.color.value.set(p.sweepColor ?? CYAN);
    }
  }
  const gu = parts.gelMat.uniforms;
  gu.uTime.value = time;
  gu.uFreq.value = look?.freq ?? 0.4;
  gu.uSpeed.value = look?.speed ?? 2;
  gu.uGlow.value = gelGlow + 3 * (pose.gel.sweep?.[1] ?? 0);

  const front = look?.front ?? 1e4;
  return (
    <>
      <Fibers
        look={look}
        build={() =>
          Array.from({ length: FIBER_COUNT }, (_, i) => ({
            radius: 0.047,
            segs: 260,
            s0: -length,
            path: (u: number): Vec3 => {
              const x = -length + u * (tipOf(i, tip) + length);
              const [y, z] = fiberOffset(i, x, tip, fan);
              return [x, y, z];
            },
          }))
        }
      />
      {LAYERS.map((l) => (
        <primitive key={l} object={parts[l]} />
      ))}
      <Glows
        items={Array.from({ length: FIBER_COUNT }, (_, i) => {
          const x = tipOf(i, tip) + 0.01;
          const [y, z] = fiberOffset(i, x, tip, fan);
          const beat = 0.6 + 0.4 * Math.sin(time * 11 + i * 2.1);
          return { pos: [x, y, z] as Vec3, size: 0.55, gain: front > x ? 1.5 * tipGain * beat : 0, color: i % 2 ? lin(FIBER_WHITE) : lin('#45d3ee') };
        })}
      />
    </>
  );
};
