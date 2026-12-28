import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { lin } from '../cable3d/shaders';
import { Prim } from './DogsStage';
import { getDog, ribbons } from './dogSdf';
import { getFace } from './face';
import { DUST_FRAG, DUST_VERT, RIBBON_FRAG, RIBBON_VERT, SHADE_FRAG, SHADE_VERT } from './shaders';

export interface DogLightProps {
  part?: 'dog' | 'head';
  position?: Vec3;
  /** Turn about the vertical axis */
  yaw?: number;
  /** Nod toward the camera and head tilt */
  pitch?: number;
  tilt?: number;
  /** Strength of the drawn features (head only) */
  face?: number;
  scale?: number;
  gain?: number;
  /** Seconds since the figure began to let go (0 = whole) */
  age?: number;
  /** Seconds between the first and last particle leaving */
  span?: number;
  /** Strength of the reflection in a floor at y = 0 */
  reflect?: number;
  /** 0..1 darkening behind the light */
  shade?: number;
  core?: number;
  rim?: number;
  size?: number;
  lift?: number;
  /** 0..1 inner eyebrow lift */
  brow?: number;
}

/** The dog, made of light only: dust on its outline, ribbons along its coat, and a held breath of shade inside */
export const DogLight: React.FC<DogLightProps> = ({
  part = 'dog', position = [0, 0, 0], yaw = 0, pitch = 0, tilt = 0, face = 1, scale = 1, gain = 1, age = 0, span = 1, reflect = 0, shade = 0.5, core = 0.15, rim = 1, size = 0.0092, lift = 1, brow = 0,
}) => {
  const form = useMemo(() => getDog(part), [part]);
  const tint = useMemo(() => lin('#0a0f1c', 0.8) as THREE.Vector3, []);
  const place = { position, rotation: [pitch, yaw, tilt] as Vec3, scale };
  const uNeck = part === 'head' ? 0.60 : -9;
  const dust = { uSize: size * scale, uAge: age, uSpan: span, uRim: rim, uCore: core, uLift: lift, uBrow: brow, uNeck };
  const lines = { uWidth: 0.0021 * scale, uAge: age, uSpan: span, uCore: core * 0.9, uFlow: 0.35, uCold: 0, uHead: 1.2, uCut: 0, uFoot: 0, uBrow: brow, uNeck };
  const drawn = useMemo(() => (part === 'head' ? ribbons(getFace().face) : null), [part]);
  if (gain <= 0.001) return null;
  return (
    <>
      {shade > 0 ? <Prim points geo={form.shade} vert={SHADE_VERT} frag={SHADE_FRAG} blend="veil" u={{ uSize: (part === 'dog' ? 0.11 : 0.06) * scale, uAge: age, uSpan: span, uGain: shade * Math.min(1, gain), uTint: tint, uNeck }} {...place} /> : null}
      <Prim points geo={form.dust} vert={DUST_VERT} frag={DUST_FRAG} blend="add" u={{ ...dust, uGain: 1.25 * gain, uMirror: 0 }} {...place} />
      <Prim geo={form.strands} vert={RIBBON_VERT} frag={RIBBON_FRAG} blend="add" double u={{ ...lines, uGain: 1.6 * gain, uMirror: 0 }} {...place} />
      {drawn && face > 0 ? <Prim geo={drawn} vert={RIBBON_VERT} frag={RIBBON_FRAG} blend="add" double order={13} u={{ ...lines, uWidth: 0.0017 * scale, uCore: 0.85, uGain: 1.15 * gain * face, uMirror: 0 }} {...place} /> : null}
      {reflect > 0 ? <Prim points geo={form.dust} vert={DUST_VERT} frag={DUST_FRAG} blend="add" hidden={false} order={3} u={{ ...dust, uSize: size * scale * 1.5, uGain: 0.10 * gain * reflect, uMirror: 1 }} {...place} /> : null}
    </>
  );
};
