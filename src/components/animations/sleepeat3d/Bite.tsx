import React from 'react';
import { clamp01, easeInOutSine, lerp, range } from '../brain3d/Brain3DStage';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { add, hash, mix3 } from '../dogs3d/moves';
import { ball } from './blob';
import type { Bite } from './blob';
import { Arcs, LOOKS, mixLook, Sprites, Tissue } from './Cells';
import type { Look } from './Cells';
import { astroCones, axonCones, bitten, coil, cupFor, dendriteCones, gapOf, morsel, mul, toward } from './cells';
import type { Arm, Joint, Meal } from './cells';
import { GOLD } from './shaders';
import { useStage } from './SynapseStage';

export interface Eater {
  body: Vec3;
  r: number;
  /** 0..1 how tightly the two holding arms are wound round the synapse */
  wrap: number;
  /** Free arms: directions from the body */
  free: Vec3[];
  meals: Meal[];
  /** Coil direction, so neighbours do not run through each other */
  turn?: number;
  coilAt?: number;
}
export interface BiteSceneProps {
  joint: Joint;
  eaters: Eater[];
  /** Which half each meal is taken from */
  onPost?: (m: Meal) => boolean;
  /** Strength of the healthy signal */
  power: number;
  squeeze?: number;
  dim?: number;
  fine?: boolean;
}
const q = (v: number, step = 0.004) => Math.round(v / step);

/** A synapse at work, and whatever is feeding on it. Shared by the hook, the overdrive scene and both covers */
export const BiteScene: React.FC<BiteSceneProps> = ({ joint, eaters, onPost = () => false, power, squeeze = 0, dim = 0, fine = false }) => {
  const { time: t } = useStage();
  const gap = gapOf(joint), meals = eaters.flatMap((e) => e.meals), cell = fine ? 0.020 : 0.026;
  const holes = (post: boolean): Bite[] => meals.filter((m) => onPost(m) === post).map((m) => ({ c: m.at, r: bitten(t, m) })).filter((b) => b.r > 0);
  const key = (post: boolean) => [q(squeeze, 0.02), ...holes(post).map((b) => q(b.r))].join();
  // One spark every 0.55 s: down the axon, over the gap, on into the dendrite
  const beat = 0.55, ph = (t % beat) / beat, down = lerp(1.6, 4.4, Math.pow(ph, 0.9)), away = lerp(4.9, 8.2, Math.pow(ph, 0.8));
  const flash = 0.55 + 0.45 * Math.pow(1 - ph, 2), torn = meals.reduce((k, m) => Math.max(k, t >= m.t ? Math.exp(-(t - m.t) * 5) : 0), 0);
  const spot = { at: add(gap, [0, 0, 0.25]), k: 0.85 * power * flash + 1.4 * torn };
  return (
    <>
      <Tissue pose={`pre${key(false)}`} shape={() => ({ cones: axonCones(joint, q(squeeze, 0.02) * 0.02), bites: holes(false), cell, lumps: 0.007 })}
        look={LOOKS.neuron} pulses={[[down, 0.28, 1.25 * power], [down - 1.5, 0.22, 0.9 * power]]} spot={spot} dim={dim} glow={0.05 * power} />
      <Tissue pose={`post${key(true)}`} shape={() => ({ cones: dendriteCones(joint, q(squeeze, 0.02) * 0.02), bites: holes(true), cell, lumps: 0.007 })}
        look={LOOKS.neuron} pulses={[[away, 0.32, 1.15 * power * (1 - 0.7 * ph)], [away - 1.7, 0.25, 0.6 * power]]} spot={spot} dim={dim} glow={0.05 * power} />
      <Arcs from={add(joint.pre, mul(toward(joint.pre, joint.post), joint.rPre * 0.98))} to={add(joint.post, mul(toward(joint.post, joint.pre), joint.rPost * 0.90))} n={12} spread={0.30} width={0.075} power={clamp01(power * (0.7 + 0.5 * flash) + torn * 0.6)} />
      <Sprites n={70} each={(i, put) => {
        if (i < 2) { put(add(gap, [0, 0, 0.12]), GOLD, (0.85 * flash * power + 1.2 * torn) * (i ? 0.45 : 1), i ? 1.25 : 0.55, i ? 0.05 : 0.45); return; }
        // Transmitter grains drifting over the gap, and sparks thrown out by a tear
        if (i < 26) { const life = (hash(i, 1) + t * (1.1 + hash(i, 2))) % 1, a = hash(i, 3) * 6.283, r = 0.16 * Math.sqrt(hash(i, 4)); put(add(mix3(joint.pre, joint.post, 0.40 + 0.22 * life), [Math.cos(a) * r, Math.sin(a) * r * 0.7, 0.10 + r * 0.5]), GOLD, power * Math.sin(Math.PI * life), 0.045 + 0.035 * hash(i, 5), 1); return; }
        const m = meals[i % Math.max(1, meals.length)], age = m ? t - m.t : -1;
        if (age < 0 || age > 0.9) return;
        const a = hash(i, 6) * 6.283, v = 0.7 + 1.5 * hash(i, 7), e = (1 - Math.exp(-age * 4)) / 4;
        put(add(m.at, [Math.cos(a) * v * e, Math.sin(a) * v * e - 0.35 * age * age, (0.3 + 0.8 * hash(i, 8)) * e]), GOLD, 2.2 * Math.exp(-age * 2.6), 0.045 + 0.055 * hash(i, 9), 1);
      }} />
      {eaters.map((e, i) => <Astro key={i} e={e} joint={joint} t={t} cell={cell} />)}
    </>
  );
};

const Astro: React.FC<{ e: Eater; joint: Joint; t: number; cell: number }> = ({ e, joint, t, cell }) => {
  // The body lurches with every mouthful
  const pull = e.meals.reduce((k, m) => k + (t >= m.t ? Math.exp(-(t - m.t) * 4) * Math.sin((t - m.t) * 14) : 0), 0);
  const gap = gapOf(joint), axis = toward(joint.pre, joint.post), dir = toward(gap, e.body), body = add(e.body, mul(dir, 0.05 * pull + 0.012 * Math.sin(t * 2.1 + e.r * 40)));
  const cup = cupFor(t, body, e.meals, add(body, mul(dir, -e.r * 0.9))), turn = e.turn ?? 1, R = lerp(joint.rPre * 1.5, joint.rPre * 1.10, easeInOutSine(range(e.wrap, 0.75, 1)));
  const at = e.coilAt ?? 0;
  const arms: Arm[] = [
    { path: coil(body, add(gap, mul(axis, -0.36 + at)), axis, R, 0.45 * turn, 3.5 * turn, -0.12), grow: e.wrap, root: e.r * 0.44, tip: 0.036 },
    { path: coil(body, add(gap, mul(axis, 0.36 + at)), axis, R * 0.92, -0.55 * turn, -3.1 * turn, 0.10), grow: Math.min(1, e.wrap * 1.04), root: e.r * 0.44, tip: 0.034 },
    { path: coil(body, add(gap, mul(axis, -0.66 + at)), axis, R * 0.92, -0.2 * turn, -3.0 * turn, 0.08), grow: Math.min(1, e.wrap * 0.97), root: e.r * 0.40, tip: 0.032 },
    ...e.free.map((d, i): Arm => {
      const w = 0.05 * Math.sin(t * 1.4 + i * 2.1);
      return { path: [add(body, mul(d, 0.42)), add(body, add(mul(d, 0.78), [w, 0.10 * Math.sin(i * 2.7), 0.04])), add(body, add(mul(d, 1.18), [-w * 1.6, 0.05 * Math.cos(i * 4.1), -0.05]))], grow: 1, root: e.r * 0.46, tip: 0.024 };
    }),
  ];
  const look: Look = LOOKS.astrocyte, fed = e.meals.reduce((k, m) => Math.max(k, Math.exp(-Math.pow((t - m.t - 1.0) * 1.8, 2))), 0);
  return (
    <>
      {e.meals.map((m, i) => {
        const p = morsel(t, body, m);
        return p ? (
          <Tissue key={i} pose={`m${i}`} shape={() => ({ cones: [ball([0, 0, 0], 0.80, 0.3), ball([0.35, 0.2, 0.1], 0.55, 0.3), ball([-0.3, -0.28, 0.15], 0.5, 0.3), ball([0.05, -0.35, -0.3], 0.5, 0.3)], cell: 0.09, lumps: 0.05 })}
            look={mixLook(LOOKS.morsel, LOOKS.neuron, 0.25)} glow={0.55 * p.heat} position={p.at} rotation={[t * 1.3, t * 0.9 + i, 0]} scale={p.size} order={1} />
        ) : null;
      })}
      <Tissue pose={t.toFixed(3)} shape={() => ({ cones: astroCones(body, e.r, arms, cup), cell: cell * 1.05, lumps: 0.006 })} look={look}
        core={{ at: add(body, [-0.02, 0.03, 0]), r: e.r * 0.52 }} vein={0.35 + 0.9 * fed} glow={0.05 + 0.24 * fed} spot={{ at: gap, k: 0.35 }} />
    </>
  );
};
