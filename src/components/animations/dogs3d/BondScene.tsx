import React, { useMemo } from 'react';
import * as THREE from 'three';
import { useSpoken } from '../../../documentary';
import { easeInOutCubic, easeInOutSine, easeOutCubic, lerp, range } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { mulberry } from '../cable3d/geometry';
import { ring, SceneProps, useClock } from '../cable3d/util';
import { getDogBrain, getHumanBrain } from './brains';
import { CUES } from './cues';
import { DogLight } from './DogLight';
import { DogsStage, Prim } from './DogsStage';
import { EYE } from './dogSdf';
import { getFace } from './face';
import type { Strand } from './dogSdf';
import { along, Dots, Lines } from './Kit';
import { add, breath, hash, mix3 } from './moves';
import { BRAIN_FRAG, BRAIN_VERT, EYE_FRAG, EYE_VERT } from './shaders';

interface BrainProps {
  kind: 'human' | 'dog';
  position: Vec3;
  rotation: Vec3;
  scale: number;
  warmth: number;
  /** Ignition front, in the brain's own units */
  wave: number;
  spark?: number;
  gain?: number;
}
const Brain: React.FC<BrainProps> = ({ kind, position, rotation, scale, warmth, wave, spark = 0, gain = 1 }) => {
  const parts = useMemo(() => (kind === 'human' ? getHumanBrain() : getDogBrain()), [kind]);
  const from = kind === 'human' ? new THREE.Vector4(0, -0.22, 0.85, wave) : new THREE.Vector4(0, -0.10, 0.90, wave);
  return (
    <>
      {parts.map((geo, i) => (
        <Prim key={i} geo={geo} vert={BRAIN_VERT} frag={BRAIN_FRAG} position={position} rotation={rotation} scale={scale} u={{ uWave: from, uWarmth: warmth, uSpark: spark, uGain: gain, uFade: 1 }} />
      ))}
    </>
  );
};

/** Two warm eyes under the brow */
const Eyes: React.FC<{ position: Vec3; rotation: Vec3; scale: number; open: number; gain: number; cold: number }> = ({ position, rotation, scale, open, gain, cold }) => {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([EYE[0], EYE[1], EYE[2] + 0.004, -EYE[0], EYE[1], EYE[2] + 0.004]), 3));
    return g;
  }, []);
  return gain > 0.001 ? <Prim points geo={geo} vert={EYE_VERT} frag={EYE_FRAG} blend="veil" order={14} position={position} rotation={rotation} scale={scale} u={{ uSize: 0.072 * scale, uOpen: open, uGain: gain, uCold: cold }} /> : null;
};

const HUMAN: Vec3 = [-0.42, 0.62, 0], DOG: Vec3 = [0.44, -0.36, 0.05];
const HUMAN_TURN: Vec3 = [0.16, 1.22, 0], DOG_TURN: Vec3 = [-0.30, -1.20, 0], HUMAN_S = 0.58, DOG_S = 0.54;
const spot = (at: Vec3, turn: Vec3, s: number, p: Vec3): Vec3 => {
  const v = new THREE.Vector3(...p).multiplyScalar(s).applyEuler(new THREE.Euler(...turn));
  return [at[0] + v.x, at[1] + v.y, at[2] + v.z];
};
/** The gaze leaves from where the eyes would be, just ahead of each brain */
const HUMAN_EYE = spot(HUMAN, HUMAN_TURN, HUMAN_S, [0.05, -0.30, 0.90]), DOG_EYE = spot(DOG, DOG_TURN, DOG_S, [-0.05, 0.06, 0.98]);

function bridge() {
  const rnd = mulberry(52), strands: Strand[] = [], rays: Strand[] = [];
  // Woven strands: a slow twist around the line from one deep brain to the other
  const A = new THREE.Vector3(...spot(HUMAN, HUMAN_TURN, HUMAN_S, [0, -0.12, 0.30])), B = new THREE.Vector3(...spot(DOG, DOG_TURN, DOG_S, [0, -0.06, 0.30]));
  const axis = B.clone().sub(A).normalize(), e1 = new THREE.Vector3(0, 0, 1), e2 = axis.clone().cross(e1).normalize();
  for (let i = 0; i < 96; i++) {
    const a0 = (i / 96) * 6.283 * 3 + rnd() * 0.5, r = 0.05 + 0.13 * Math.pow(rnd(), 0.7), turns = 0.9 + 0.35 * rnd(), pts: Vec3[] = [];
    for (let j = 0; j <= 60; j++) {
      const u = j / 60, w = Math.sin(Math.PI * u), a = a0 + turns * 6.283 * u, q = A.clone().lerp(B, u);
      const rr = r * (0.30 + 0.90 * Math.pow(w, 0.8)) * (1 - 0.35 * Math.exp(-Math.pow((u - 0.5) * 6, 2)));
      q.addScaledVector(e1, Math.cos(a) * rr + 0.16 * w).addScaledVector(e2, Math.sin(a) * rr + 0.10 * Math.sin(2 * Math.PI * u));
      pts.push([q.x, q.y, q.z]);
    }
    strands.push({ pts, nrm: pts.map(() => [0, 0, 1] as Vec3), seed: rnd(), order: rnd() });
  }
  for (let i = 0; i < 26; i++) {
    const o = [(rnd() - 0.5) * 0.030, (rnd() - 0.5) * 0.030, (rnd() - 0.5) * 0.04], pts = Array.from({ length: 31 }, (_, j) => {
      const u = j / 30, w = 0.15 + 0.85 * Math.sin(Math.PI * u);
      return add(mix3(HUMAN_EYE, DOG_EYE, u), [o[0] * w, o[1] * w, o[2] * w]);
    });
    rays.push({ pts, nrm: pts.map(() => [0, 0, 1] as Vec3), seed: rnd(), order: rnd() });
  }
  return { strands, rays, back: rays.map((r) => ({ ...r, pts: [...r.pts].reverse() })) };
}

// ---------------------------------------------------------------- 5. one look, two brains, one light
export const Dogs3DOxytocinBridge: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const g = useMemo(bridge, []);
  const C = CUES.bond;
  const over = at('Over', 3.6), brow = at('eyebrow', 7.4), wolves = at('wolves', 8.3), fell = at('fell', 10.8), eyesW = at('expressive', 11.7), sci = at('Scientists', 12.8), lock = at('locking', 14.4), raise = at('raises', 16.0), both = at('both', 17.1), same = at('bonding', 18.7), mother = at('mother', 20.6);
  const A = 1 - easeInOutSine(range(t, over - 0.25, over + 0.45)), Cc = easeInOutSine(range(t, sci - 0.30, sci + 0.45)), B = (1 - A) * (1 - Cc);

  // A: our own brain, losing its warmth
  if (A > 0.001) {
    const drain = 1 - easeInOutSine(range(t, C.riser, at('own', 2.6) + 0.4)), tap = ring(t, C.spark, 4);
    const camera: CameraState = { position: add([lerp(0.5, -0.1, t / 4), 0.32, lerp(4.5, 3.9, t / 4)], breath(t)), target: [0.02, -0.16, 0], fov: 40 };
    return (
      <DogsStage camera={camera} bloom={0.85} exposure={A}>
        <Brain kind="human" position={[0, 0.10, 0]} rotation={[0, 1.02 + 0.07 * t, 0]} scale={0.80} warmth={1} wave={lerp(-0.4, 3.0, drain)} spark={0.35 * range(t, 1.5, 3) + 1.6 * tap} />
        <Dots n={700} each={(i, put) => {
          const a0 = C.riser + 2.4 * hash(i, 1), age = t - a0;
          if (age < 0 || age > 2.6) return;
          const a = hash(i, 2) * 6.283, y = hash(i, 3) * 1.4 - 0.5, r = 0.60 * Math.sqrt(Math.max(0, 1 - Math.pow(y / 1.05, 2))) + 0.10 * age, b = 0.75 * Math.exp(-age * 1.2) * Math.min(1, age * 5);
          put([Math.cos(a) * r, 0.10 + y * 0.6 + 0.24 * age + 0.06 * age * age, Math.sin(a) * r], b, 0.46 * b, 0.10 * b, 0.012 + 0.018 * hash(i, 4));
        }} />
      </DogsStage>
    );
  }
  // B: the face that learned to ask
  if (B > 0.001 || t < sci) {
    const born = easeOutCubic(range(t, over - 0.1, over + 2.3));
    const up = easeInOutCubic(range(t, brow - 0.15, brow + 0.55)), wolf = easeInOutSine(range(t, wolves - 0.15, wolves + 0.45)) * (1 - easeInOutSine(range(t, fell - 0.75, fell + 0.05)));
    const again = easeInOutCubic(range(t, fell - 0.45, fell + 0.35)), raised = up * (1 - wolf) * (t > fell - 0.8 ? again : 1);
    const S = 2.35, k = easeInOutSine(range(t, over, sci));
    // A quarter view that comes round to face us; the head tilts on "fell"
    const yaw = lerp(0.50, 0.10, easeInOutCubic(range(t, over, brow + 0.4))) - 0.16 * wolf, tilt = 0.17 * easeInOutCubic(range(t, fell - 0.3, fell + 0.6)) + 0.02 * Math.sin(t * 0.9);
    const turn: Vec3 = [0.06, yaw, tilt], pivot: Vec3 = [0, 0.84, 0.15];
    const pos = add([0, 0.06, 0], spot([0, 0, 0], turn, -S, pivot));
    const camera: CameraState = {
      position: add([0, 0.12, lerp(3.75, 2.95, k) - 0.25 * easeInOutSine(range(t, eyesW - 0.5, sci))], breath(t)),
      target: [0, -0.06, 0], fov: 38,
    };
    const flex = range(t, brow - 0.45, brow);
    return (
      <DogsStage camera={camera} bloom={0.7} exposure={B} vignette={0.5}>
        <DogLight part="head" position={pos} pitch={turn[0]} yaw={yaw} tilt={tilt} scale={S} gain={0.85 - 0.25 * wolf} age={2.2 * (1 - born)} span={1.0} shade={0.95} core={0.06} rim={0.9} size={0.0040} brow={raised} face={1.1} />
        <Lines strands={getFace().muscle} position={add(pos, [0, 0.030 * raised, 0.012])} rotation={turn} scale={S} width={0.0020 * S} core={1.0} flow={1.1} head={1.1 * range(t, brow - 0.45, brow + 0.2)} gain={0.95 * flex * (1 - 0.94 * wolf) * (1 - 0.45 * range(t, eyesW, sci))} cold={wolf} hidden={false} />
        <Eyes position={pos} rotation={turn} scale={S} open={(0.76 + 0.22 * raised - 0.20 * wolf)} gain={1.0 * range(t, over + 0.5, over + 1.8)} cold={0.85 * wolf} />
      </DogsStage>
    );
  }
  // C: eye to eye
  const gaze = easeInOutCubic(range(t, lock - 0.35, lock + 0.95)), spark = ring(t, lock + 0.95, 2.6);
  const fire = easeInOutSine(range(t, raise - 0.25, both + 0.9)), span = easeInOutCubic(range(t, raise + 0.1, both + 0.5));
  const hum = 1 + 0.16 * Math.sin((t - both) * 2.4) * range(t, both, same) + 0.35 * Math.exp(-Math.pow((t - mother) * 1.7, 2));
  const k = easeInOutSine(range(t, sci - 0.3, dur)), turn = lerp(-0.17, 0.16, k);
  const camera: CameraState = {
    position: add([Math.sin(turn) * 4.7, 0.30, Math.cos(turn) * lerp(5.05, 4.55, k)], breath(t)), target: [0.0, -0.10, 0.04], fov: 41,
  };
  const mid = mix3(HUMAN_EYE, DOG_EYE, 0.5), path = g.strands;
  return (
    <DogsStage camera={camera} bloom={0.95} exposure={Cc} vignette={0.42}>
      <Brain kind="human" position={HUMAN} rotation={HUMAN_TURN} scale={HUMAN_S} warmth={Math.min(1, fire * 1.4)} wave={lerp(-0.4, 3.3, fire)} spark={0.4 * (1 - fire)} gain={lerp(1, hum, fire)} />
      <Brain kind="dog" position={DOG} rotation={DOG_TURN} scale={DOG_S} warmth={Math.min(1, fire * 1.4)} wave={lerp(-0.4, 3.3, fire)} spark={0.4 * (1 - fire)} gain={lerp(1, hum, fire)} />
      <Lines strands={g.rays} width={0.0032} core={1} flow={1.2} head={0.56 * gaze + 0.5 * span} gain={0.55 * gaze * hum * (1 - 0.45 * span)} />
      <Lines strands={g.back} width={0.0032} core={1} flow={1.2} head={0.56 * gaze + 0.5 * span} gain={0.55 * gaze * hum * (1 - 0.45 * span)} />
      <Lines strands={g.strands} width={0.0046} core={0.8} flow={0.55} head={1.1 * span} gain={0.50 * span * hum} />
      <Dots n={4} hidden={false} each={(i, put) => {
        if (i > 1) { const e = 0.55 * gaze * hum; put(i === 2 ? HUMAN_EYE : DOG_EYE, e, 0.60 * e, 0.22 * e, 0.17); return; }
        const b = 1.7 * spark * (t > lock + 0.9 ? 1 : 0) + 0.12 * span; put(mid, b, 0.62 * b, 0.22 * b, i ? 0.13 : 0.75 + 0.5 * (1 - spark)); }} />
      {/* Oxytocin drifting both ways across the bridge */}
      {span > 0 ? <Dots n={1700} hidden={false} order={13} each={(i, put) => {
        const s = path[i % path.length].pts, dir = i % 2 ? 1 : -1, life = (hash(i, 1) + t * (0.10 + 0.10 * hash(i, 2))) % 1, u = dir > 0 ? life : 1 - life;
        if (u > span * 1.1) return;
        const f = u * 60, j = Math.min(59, Math.floor(f)), p = mix3(s[j], s[j + 1], f - j), w = 0.035 * (hash(i, 3) + 0.2);
        const b = 0.95 * hum * Math.sin(Math.PI * life) * (0.35 + 0.65 * hash(i, 4)), hot = hash(i, 5);
        put([p[0] + w * Math.sin(t * 1.3 + i), p[1] + w * Math.cos(t * 1.1 + i * 2), p[2] + w * Math.sin(t + i * 3)], b, lerp(0.42, 0.74, hot) * b, lerp(0.07, 0.38, hot) * b, 0.012 + 0.022 * hash(i, 6) * hash(i, 7));
      }} /> : null}
    </DogsStage>
  );
};
