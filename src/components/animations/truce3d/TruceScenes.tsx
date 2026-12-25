import React, { useMemo } from 'react';
import * as THREE from 'three';
import { clamp01, easeInOutCubic, easeInOutSine, easeOutCubic, lerp, range } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { lin } from '../cable3d/shaders';
import { mulberry } from '../cable3d/geometry';
import { SceneProps, useClock } from '../cable3d/util';
import { CUES } from './cues';
import { Burning, Candles, Crowd, flicker, Glass, Mist, Pose, Ribbon, Snowfall, Soldier, Solid, Spray } from './Kit';
import { BALL_R, buildBall, buildLantern, buildTin, LANTERN_FLAME } from './props';
import { fieldSet, giftSet, HERO, laneSet, lanternPost, ridgeSet, RIDGE_Z, TreeInfo } from './sets';
import { soldierParts, standing } from './soldiers';
import { blend, Blocker, COLD, DAWN, Lamp, Look, NIGHT, TruceStage } from './TruceStage';

const mix3 = (a: Vec3, b: Vec3, k: number): Vec3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
/** Handheld breath: slow, tiny and deterministic */
const breath = (t: number, a = 0.012): Vec3 => [a * Math.sin(t * 0.9), a * 0.8 * Math.sin(t * 1.3 + 1), 0];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** A wick catching: a quick flare, then settling */
const catchFire = (t: number, at: number) => {
  const k = range(t, at, at + 0.42);
  return k <= 0 ? 0 : easeOutCubic(k) * (1 + 0.55 * Math.sin(k * Math.PI));
};
/** Guttering out: a dip, a last flutter, then nothing */
const goOut = (t: number, at: number) => {
  const k = range(t, at - 0.5, at);
  return k >= 1 ? 0 : 1 - 0.35 * k - 0.65 * Math.pow(k, 6) - 0.22 * k * Math.sin(t * 31);
};

const treeLamp = (tr: TreeInfo, levels: number[], t: number, gain: number): Lamp => ({
  p: tr.lamp,
  i: levels.reduce((s, l, i) => s + l * flicker(t, tr.wicks[i].seed), 0) * gain,
});

// ---------------------------------------------------------------- 1. candles catch along the parapet
export const Truce3DHookCandles: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const set = useMemo(() => ridgeSet(), []);
  const C = CUES.hook;
  const at = (tr: TreeInfo, i: number): number => {
    const n = tr.wicks.length;
    // Top candle first, then down through the boughs
    const order = i === n - 1 ? 0 : i + 1;
    if (tr.hero) return C.hero + order * 0.085;
    if (tr.ridge) return (tr.ridge === 1 ? C.ridge2 : C.ridge3) + Math.abs(tr.x) * 0.06 + order * 0.045;
    return C.first + (tr.x + 1.72) * 0.36 + order * 0.14;
  };
  const items: Burning[] = [], far: Burning[] = [];
  const lamps: Lamp[] = [];
  set.trees.forEach((tr) => {
    const lv = tr.wicks.map((_, i) => catchFire(t, at(tr, i)));
    lv.forEach((level, i) => (tr.ridge ? far : items).push({ ...tr.wicks[i], level }));
    lamps.push(treeLamp(tr, lv, t, tr.ridge ? 0.06 : 0.04));
  });
  const k = easeInOutSine(t / dur);
  const camera: CameraState = {
    position: add(mix3([-0.16, 1.02, 1.5], [0.14, 1.24, -0.12], k), breath(t)),
    target: mix3([0.06, 1.36, RIDGE_Z], [0.24, 1.62, RIDGE_Z], k),
    fov: 47,
  };
  const boom = t < C.flash ? 0 : Math.exp(-(t - C.flash) * 4.2) * (0.75 + 0.25 * Math.sin(t * 70));
  const look = NIGHT;
  return (
    <TruceStage camera={camera} look={look} lamps={lamps} flash={{ dir: [-0.16, 0.16, -1], k: boom * 1.15 }} focus={lerp(7.2, 6.1, k)} aperture={11} bloom={0.8} exposure={1.12}>
      <Solid geo={set.geo} />
      <Mist z={-4.6} y={-0.1} gain={0.3} seed={1} h={1.6} />
      <Mist z={-10.5} y={0.9} gain={0.5} seed={2} w={26} h={3} />
      <Mist z={-20} y={2.2} gain={0.55} seed={3} w={44} h={4.4} />
      <Candles items={items} size={0.072} halo={0.8} haloSize={0.42} />
      <Candles items={far} size={0.11} halo={0.85} haloSize={0.62} />
      <Snowfall count={7200} center={[0, 2.0, -4.4]} box={[7, 6.4, 11]} seed={1} />
      <Snowfall count={3600} center={[0, 5, -15]} box={[18, 13, 16]} seed={2} size={0.02} />
    </TruceStage>
  );
};

// ---------------------------------------------------------------- 2. two trenches singing
const GOLD = lin('#F59E0B', 1.25), GOLD_CORE = lin('#FDE68A', 2.6);
const SILVER = lin('#cbb893', 0.85), SILVER_CORE = lin('#e8eefc', 2.3);

export const Truce3DCarolsSnow: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const set = useMemo(() => laneSet(), []);
  const C = CUES.carols;
  const k = easeInOutSine(t / dur) * 0.75 + 0.25 * (t / dur);
  const z = lerp(3.4, -4.6, k);
  const camera: CameraState = {
    position: add([lerp(0.34, -0.06, k), lerp(0.62, 0.98, k), z], breath(t)),
    target: [lerp(-0.62, 0.0, easeInOutSine(range(t, 1, dur))), lerp(1.12, 1.95, easeInOutSine(range(t, 4, dur))), z - 4.6],
    fov: 58,
    roll: 0.012 * Math.sin(t * 0.5),
  };
  const items: Burning[] = [];
  // Only trees near the lens throw light; the rest are read from their flames
  const near = [...set.trees].sort((a, b) => Math.abs(a.lamp[2] - z + 3) - Math.abs(b.lamp[2] - z + 3)).slice(0, 7);
  const lamps: Lamp[] = near.map((tr) => treeLamp(tr, tr.wicks.map(() => 1), t, 0.045 * clamp01(1.6 - Math.abs(tr.lamp[2] - z + 3) / 7)));
  set.trees.forEach((tr) => tr.wicks.forEach((w) => items.push({ ...w, level: 1 })));
  const answered = range(t, C.answer - 0.4, C.answer + 1.2);
  set.lanterns.forEach((p, i) => lamps.push({ p: [p[0] - 0.24, p[1], p[2]], i: (0.06 + 0.2 * answered) * flicker(t, i * 0.21) }));
  const weave = easeInOutSine(range(t, C.weave - 1.2, C.silent + 1));
  const flow = (at: number, sp: number) => range(t, at, at + sp) * 1.25;
  const y = 1.75 + 0.85 * weave;
  return (
    <TruceStage camera={camera} look={{ ...NIGHT, mist: 0.04 }} lamps={lamps} focus={4.2} aperture={9} bloom={0.85} exposure={1.14} floor={0.2}>
      <Solid geo={set.geo} />
      <Mist z={z - 7} y={-0.1} w={8} h={1.7} gain={0.32} seed={4} />
      <Mist z={z - 13} y={0} w={14} h={3.2} gain={0.55} seed={5} />
      <Candles items={items} size={0.07} halo={0.62} haloSize={0.38} />
      <Candles items={set.lanterns.map((p, i) => ({ p, seed: i * 0.21, h: 0, level: 0.5 + 0.5 * answered }))} size={0.085} halo={1.1} haloSize={0.75} />
      <Ribbon path={[[-2.1, 1.75, -1.0], [-0.9, 2.5, -2.8], [0.5, 1.45, -5.4], [1.9, 2.2, -8.6]]} color={GOLD} core={GOLD_CORE} front={flow(C.ribbon, 3.8)} tail={2.4} wave={[0.26, 1.5, 0, 1.1]} spread={0.2} gain={1 - range(t, 5.4, 7.6)} seed={0.1} width={0.013} />
      <Ribbon path={[[2.1, 1.75, -3.4], [0.9, 2.5, -5.0], [-0.5, 1.6, -7.2], [-1.9, 2.3, -10.6]]} color={SILVER} core={SILVER_CORE} front={flow(C.answer, 3.6)} tail={2.4} wave={[0.26, 1.5, 2.1, 1.1]} spread={0.2} gain={1 - range(t, 6.6, 8.6)} seed={0.6} width={0.013} />
      {/* The two songs braided into one, climbing into the snow */}
      <Ribbon path={[[-1.9, 1.6, -5.4], [-0.3, y, -6.6], [0.35, y + 0.5, -8.6], [-0.1, 4.6, -12.5]]} color={GOLD} core={GOLD_CORE} front={flow(C.weave - 1.6, 3.4)} tail={2.4} wave={[0.4, 2.1, 0.4, 1.4]} spread={0.17} gain={1.05} seed={0.3} width={0.014} />
      <Ribbon path={[[1.9, 1.6, -5.4], [0.3, y, -6.6], [0.35, y + 0.5, -8.6], [-0.1, 4.6, -12.5]]} color={SILVER} core={SILVER_CORE} front={flow(C.weave - 1.2, 3.4)} tail={2.4} wave={[0.4, 2.1, 0.4 + Math.PI, 1.4]} spread={0.17} gain={1.05} seed={0.8} width={0.014} />
      <Snowfall count={7600} center={[0, 1.9, z - 4.4]} box={[7, 6, 10.5]} seed={3} />
    </TruceStage>
  );
};

// ---------------------------------------------------------------- 3. unarmed into the frost
const walkPhase = (t: number) => Math.PI / 2 + ((t - CUES.field.stepA) / (CUES.field.stepB - CUES.field.stepA)) * Math.PI;

function useCrowd() {
  return useMemo(() => {
    const rnd = mulberry(303);
    const kinds = [standing('tommy', 0.24, 1), standing('feldmuetze', 0.2, 2), standing('pickelhaube', 0.27, 3)];
    const place = kinds.map((_, k) =>
      Array.from({ length: 26 }, () => {
        const z = -9 - 26 * Math.pow(rnd(), 1.15);
        const side = k === 0 ? -1 : 1;
        const x = side * (0.25 + rnd() * 1.0) * (-z * 0.33) + (rnd() - 0.5) * 1.6;
        return { x, z, yaw: k === 0 ? 1.2 + (rnd() - 0.5) : -1.2 + (rnd() - 0.5), s: 0.94 + 0.12 * rnd(), v: 0.16 + 0.14 * rnd(), b: rnd() * 6 };
      })
    );
    return { kinds, place };
  }, []);
}

export const Truce3DNoMansLand: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const C = CUES.field;
  const set = useMemo(() => fieldSet(), []);
  const kit = useMemo(() => ({ tommy: soldierParts('tommy', true), kap: soldierParts('feldmuetze', false), spike: soldierParts('pickelhaube', true), cap: soldierParts('tommy', false) }), []);
  const lantern = useMemo(() => buildLantern(), []);
  const crowd = useCrowd();
  const shot = t < C.morning ? 0 : t < C.meet ? 1 : 2;
  const g = set.ground;
  const on = (x: number, z: number): Vec3 => [x, g(x, z), z];

  const warm = easeInOutSine(range(t, 3.4, C.morning + 1.6));
  const first: Look = blend(COLD, DAWN, 0.16);
  const look = blend(first, DAWN, warm);
  const phase = walkPhase(t);
  const V = 0.43; // m/s matching the stride below
  const men: { parts: typeof kit.tommy; pose: Pose }[] = [];
  const lamps: Lamp[] = [];
  let camera: CameraState;
  let focus = 4;
  let lampAt: Vec3 | null = null;

  if (shot === 0) {
    // Low behind the parted wire: one man steps through with a lantern, others follow
    const z1 = 0.15 - V * t;
    men.push({ parts: kit.tommy, pose: { pos: on(0.1, z1), yaw: Math.PI, phase, stride: 0.36, lean: 0.03, right: { swing: 0.05 + 0.08 * Math.sin(phase), lift: 0.2, elbow: 0.25 } } });
    men.push({ parts: kit.cap, pose: { pos: on(-1.25, -3.4 - V * t), yaw: Math.PI - 0.12, phase: phase + 1.9, stride: 0.34 } });
    men.push({ parts: kit.cap, pose: { pos: on(1.45, -4.6 - V * t), yaw: Math.PI + 0.1, phase: phase + 4.1, stride: 0.33 } });
    lampAt = add(on(0.1, z1), [0.4, 0.415 + 0.012 * Math.sin(phase * 2), 0.02]);
    const k = easeInOutSine(t / C.morning);
    camera = { position: add([-0.24, 0.55, 2.75 - 0.75 * k], breath(t)), target: [0.08, 1.02 + 0.08 * k, -3], fov: 47 };
    focus = 2.75 - 0.75 * k - z1;
  } else if (shot === 1) {
    // Christmas morning: the crane rises and the whole field is full of men
    const u = t - C.morning;
    const k = easeInOutCubic(u / (C.meet - C.morning + 0.6));
    ([[kit.tommy, -1.15, -3.3, 1.75, 0], [kit.cap, -0.55, -5.2, 1.9, 2], [kit.kap, 1.2, -4.0, -1.75, 1], [kit.spike, 0.75, -6.1, -1.9, 3]] as const).forEach(([parts, x, z, yaw, ph]) => {
      men.push({ parts, pose: { pos: on(x + Math.sin(yaw) * V * u * 0.62, z + Math.cos(yaw) * V * u * 0.62), yaw, phase: phase + ph, stride: 0.27 } });
    });
    camera = { position: add([lerp(-0.2, 0.1, k), lerp(0.85, 3.3, k), lerp(1.2, 2.2, k)], breath(t)), target: [0, lerp(1.35, 1.0, k), lerp(-7, -11, k)], fov: 45 };
    focus = lerp(5.2, 8, k);
  } else {
    // Two hands meet over the lantern
    const u = t - C.meet;
    const reach = easeInOutCubic(range(t, C.meet - 0.1, C.shake));
    const pump = reach >= 1 ? 0.07 * Math.sin((t - C.shake) * 7.4) * Math.exp(-(t - C.shake) * 0.55) : 0;
    const gap = lerp(0.62, 0.455, reach);
    const arm = { swing: lerp(-0.1, -0.52, reach) + pump, lift: lerp(0.05, -0.27, reach), elbow: lerp(0.4, 0.84, reach) - pump * 1.4, twist: 0 };
    const other = { swing: 0.08, lift: 0.12, elbow: 0.3 };
    men.push({ parts: kit.tommy, pose: { pos: on(-gap, -2.6), yaw: Math.PI / 2, lean: 0.05 + 0.04 * reach, phase: Math.PI / 2, stride: 0.13 * (1 - 0.4 * reach), right: arm, left: other } });
    men.push({ parts: kit.kap, pose: { pos: on(gap, -2.6), yaw: -Math.PI / 2, lean: 0.05 + 0.05 * reach, phase: Math.PI / 2, stride: 0.13 * (1 - 0.4 * reach), right: arm, left: other } });
    men.push({ parts: kit.spike, pose: { pos: on(1.75, -5.4), yaw: -1.9, phase: 1, stride: 0.1 } });
    men.push({ parts: kit.cap, pose: { pos: on(-1.7, -5.9), yaw: 1.9, phase: 1, stride: 0.1 } });
    lampAt = [0.02, 1.33, -3.5];
    camera = { position: add([lerp(0.26, -0.1, u / 3.5), 1.02, lerp(0.75, 0.15, easeInOutSine(u / 3.5))], breath(t)), target: [0, 1.2, -2.6], fov: 42 };
    focus = lerp(3.35, 2.75, easeInOutSine(u / 3.5));
  }
  if (lampAt) lamps.push({ p: add(lampAt, [0, 0.15, shot === 2 ? 0.3 : 0]), i: (shot === 2 ? 0.3 : 0.26) * flicker(t, 0.3) });
  const blockers: Blocker[] = men.map((m) => ({ a: [m.pose.pos[0], m.pose.pos[1] + 0.12, m.pose.pos[2]], b: [m.pose.pos[0], m.pose.pos[1] + 1.55, m.pose.pos[2]], r: 0.19 }));
  const moving = shot === 1 ? t - C.morning : 0;
  return (
    <TruceStage key="field" camera={camera} look={look} lamps={lamps} blockers={blockers} focus={focus} aperture={shot === 1 ? 6 : 12} bloom={0.75} exposure={lerp(1.15, 1.0, warm)} floor={0.22}>
      <Solid geo={set.geo} />
      {men.map((m, i) => <Soldier key={`${shot}-${i}`} parts={m.parts} pose={m.pose} />)}
      {crowd.kinds.map((geo, i) => (
        <Crowd key={i} geo={geo} at={crowd.place[i].map((c) => {
          const x = c.x + Math.sin(c.yaw) * c.v * moving, z = c.z + Math.cos(c.yaw) * c.v * moving * 0.4;
          return { p: [x, g(x, z) + 0.012 * Math.sin(t * 4 + c.b), z] as Vec3, yaw: c.yaw, s: shot === 0 ? 0.0001 : c.s };
        })} />
      ))}
      {lampAt ? (
        <>
          <Solid geo={lantern.frame} pos={lampAt} />
          {shot === 2 ? <Solid geo={lanternPost(lampAt, g(lampAt[0] - 0.5, lampAt[2]))} /> : null}
          <Glass geo={lantern.glass} pos={lampAt} gain={1.4 * flicker(t, 0.3)} />
          <Candles items={[{ p: add(lampAt, LANTERN_FLAME), seed: 0.3, h: 0, level: 1 }]} size={0.075} halo={1.1} haloSize={0.75} lens />
        </>
      ) : null}
      <Mist z={-7.4} y={-0.1} w={22} h={1.7} gain={0.42} seed={6} />
      <Mist z={-15} y={0} w={36} h={2.8} gain={0.6} seed={7} />
      <Mist z={-27} y={0.3} w={60} h={4.5} gain={0.7} seed={8} />
      <Snowfall count={6000} center={[camera.position[0], camera.position[1] + 0.7, camera.position[2] - 4.5]} box={[8, 6, 10]} seed={5} wind={[0.2, -0.42, 0.05]} />
    </TruceStage>
  );
};

// ---------------------------------------------------------------- 4. football, chocolate, lantern
const TIN: Vec3 = [0.215, 0, -0.5];
const LAMP: Vec3 = [-0.26, 0, -0.64];
/** Where the ball comes down: straight between the two gifts, a little beyond them */
const LAND: Vec3 = [-0.02, 0, -1.4];

/** Ball centre: a high kick out of the dawn, one bounce, then a long roll past the gifts */
function ballAt(t: number, floor: (x: number, z: number) => number): { p: Vec3; air: boolean; travel: number } {
  const L = CUES.gifts.land;
  const land = LAND;
  if (t < L) {
    const u = L - t;
    const x = land[0] - 0.42 * u, z = land[2] - 2.5 * u;
    return { p: [x, floor(land[0], land[2]) + BALL_R + Math.max(0, 3.35 * u - 1.35 * u * u), z], air: true, travel: -u * 2.5 };
  }
  const u = t - L;
  // Speed bleeds off into the snow, then the ball eases toward the lens
  const s = 1.42 * (1 - Math.exp(-u * 0.62));
  const a = clamp01(s / 1.42);
  const x = lerp(land[0], -0.045, a), z = lerp(land[2], -0.04, a);
  const hop = u < 0.46 ? 0.42 * u - 0.913 * u * u : u < 0.7 ? 0.14 * (u - 0.46) - 0.583 * (u - 0.46) ** 2 : 0;
  return { p: [x, floor(x, z) + BALL_R - 0.018 * range(u, 0, 0.4) + Math.max(0, hop), z], air: false, travel: s };
}

export const Truce3DFootballGifts: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const C = CUES.gifts;
  const set = useMemo(() => giftSet(), []);
  const geo = useMemo(() => ({ ball: buildBall(), tin: buildTin(), lantern: buildLantern() }), []);
  const kit = useMemo(() => ({ tommy: soldierParts('tommy', true), kap: soldierParts('feldmuetze', false), spike: soldierParts('pickelhaube', false) }), []);
  const g = set.ground;
  const b = ballAt(t, g);
  // Rolling without slipping: spin about the axis square to the direction of travel
  const quat = useMemo(() => new THREE.Quaternion(), []);
  const dirX = b.air ? 0.42 : 0.05, dirZ = b.air ? 2.5 : 1.36;
  const axis = new THREE.Vector3(dirZ, 0, -dirX).normalize();
  const rest = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.32, 0.38, 0.22));
  // Counted back from the final frame so the lacing always ends facing the lens
  const end = ballAt(dur, g).travel;
  quat.setFromAxisAngle(axis, ((b.travel - end) / BALL_R) * (b.air ? 0.35 : 0.96)).multiply(rest);

  const tin: Vec3 = [TIN[0], g(TIN[0], TIN[2]) - 0.006, TIN[2]];
  const lamp: Vec3 = [LAMP[0], g(LAMP[0], LAMP[2]) - 0.008, LAMP[2]];
  const flame = add(lamp, LANTERN_FLAME);
  const fl = flicker(t, 0.62);

  // Lens: gifts and far players, then down to the landing, the chocolate, and finally the leather
  const a = easeInOutSine(range(t, 0, C.land + 0.4));
  const c = easeInOutSine(range(t, C.land + 0.5, C.chocolate + 0.5));
  const d = easeInOutSine(range(t, C.ball - 0.7, dur - 0.4));
  let pos = mix3([0.02, 0.36, 1.2], [-0.02, 0.34, 1.04], a);
  let tgt = mix3([-0.02, 0.5, -1.4], [-0.01, 0.2, -0.9], a);
  pos = mix3(pos, [0.1, 0.3, 0.5], c);
  tgt = mix3(tgt, [0.15, 0.1, -0.55], c);
  pos = mix3(pos, [0.0, 0.2, 0.97], d);
  tgt = mix3(tgt, [0.02, 0.17, -0.3], d);
  const camera: CameraState = { position: add(pos, breath(t, 0.004)), target: tgt, fov: 44 };
  const dist = (p: Vec3) => Math.hypot(p[0] - pos[0], p[1] - pos[1], p[2] - pos[2]);
  const focus = lerp(lerp(lerp(dist(lamp), dist([LAND[0], 0.14, LAND[2]]), easeInOutSine(range(t, 1.9, 2.7))), dist(add(tin, [0, 0.05, 0])), c), dist(b.p) - 0.08, d);

  const L = CUES.gifts.land;
  const startX = LAND[0], startZ = LAND[2];
  const blockers: Blocker[] = [
    { a: b.p, b: b.p, r: BALL_R * 0.98 },
    { a: add(tin, [-0.075, 0.02, 0]), b: add(tin, [0.075, 0.02, 0]), r: 0.036 },
    { a: add(tin, [-0.07, 0.1, -0.09]), b: add(tin, [0.07, 0.1, -0.09]), r: 0.03 },
    { a: add(lamp, [0, 0.03, 0]), b: add(lamp, [0, 0.05, 0]), r: 0.07 },
    { a: add(lamp, [0, 0.27, 0]), b: add(lamp, [0, 0.32, 0]), r: 0.04 },
  ];
  // The lantern must not shadow its own flame, so its light starts just in front of the glass
  const lamps: Lamp[] = [{ p: add(flame, [0.02, 0.03, 0.085]), i: 0.06 * fl }, { p: [-0.32, 0.42, 0.55], i: 0.24 }];
  const kick = range(t, 0.0, 0.5);
  const men: { parts: typeof kit.tommy; pose: Pose }[] = [
    { parts: kit.tommy, pose: { pos: [-1.35, g(-1.35, -8.6), -8.6], yaw: 0.25, phase: Math.PI / 2 - kick * 1.2, stride: 0.5 * (1 - 0.7 * range(t, 0.4, 1.4)) } },
    { parts: kit.kap, pose: { pos: [0.7 - 0.12 * t, g(0.7, -7.2), -7.2], yaw: -0.8, phase: t * 3.4, stride: 0.3 } },
    { parts: kit.spike, pose: { pos: [1.7 - 0.2 * t, g(1.7, -9.8), -9.8], yaw: -1.2, phase: t * 3.6 + 2, stride: 0.32 } },
    { parts: kit.tommy, pose: { pos: [-0.35 + 0.1 * t, g(-0.3, -11), -11], yaw: 0.6, phase: t * 3.2 + 1, stride: 0.28 } },
  ];
  const look: Look = { ...DAWN, keyDir: [-0.22, 0.24, -1], glowDir: [-0.14, 0.07, -1], key: lin('#ffc67c', 1.5), ambUp: lin('#7f93b8', 0.5), ambDown: lin('#4a4a55', 0.5), haze: 0.014, mist: 0.05 };
  const rolling = !b.air && t < dur - 0.6;
  return (
    <TruceStage camera={camera} look={look} lamps={lamps} blockers={blockers} focus={focus} aperture={15} bloom={0.7} exposure={1.0} floor={0.18}
      track={b.air ? undefined : [startX, startZ, b.p[0], b.p[2]]} sparkle={1.5}>
      <Solid geo={set.geo} />
      {men.map((m, i) => <Soldier key={i} parts={m.parts} pose={m.pose} />)}
      <Solid geo={geo.ball} pos={b.p} quat={quat} />
      <Solid geo={geo.tin} pos={tin} rot={[0.02, -0.34, 0.03]} />
      <Solid geo={geo.lantern.frame} pos={lamp} rot={[0.02, 0.42, -0.03]} />
      <Glass geo={geo.lantern.glass} pos={lamp} rot={[0.02, 0.42, -0.03]} gain={0.7 * fl} />
      <Candles items={[{ p: flame, seed: 0.62, h: 0, level: 1 }]} size={0.095} halo={2.4} haloSize={0.5} lens />
      <Mist z={-5.6} y={-0.1} w={20} h={1.5} gain={0.4} seed={9} />
      <Mist z={-13} y={0} w={36} h={2.8} gain={0.6} seed={10} />
      <Spray hit={[startX, g(startX, startZ) + 0.02, startZ]} since={t - L} power={1.2} count={1700} seed={1} drift={[0.03, 0, 0.4]} />
      {/* Powder thrown up along the roll */}
      {[0.5, 0.85, 1.25, 1.7, 2.2, 2.8].map((o, i) => {
        const q = ballAt(L + o, g).p;
        return <Spray key={i} hit={[q[0], q[1] - BALL_R + 0.03, q[2]]} since={rolling || t > L + o ? t - L - o : -1} power={0.4 - 0.04 * i} count={220} seed={i + 2} drift={[0, 0, 0.14]} />;
      })}
      <Snowfall count={2200} center={[0, 0.9, -2.2]} box={[5, 3.6, 6.6]} seed={7} size={0.0075} wind={[0.16, -0.36, 0.05]} blur={0.8} />
      <Snowfall count={900} center={[0, 3, -10]} box={[16, 8, 12]} seed={8} size={0.016} wind={[0.16, -0.36, 0.05]} blur={0.5} />
    </TruceStage>
  );
};

// ---------------------------------------------------------------- 5. the candles go out
export const Truce3DCandlesFade: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t } = useClock(sceneFrames);
  const set = useMemo(() => ridgeSet(), []);
  const C = CUES.fade;
  const hero = set.trees[0];
  // The last flame faces the lens at eye level: the candle nearest the camera
  const lastIdx = useMemo(() => {
    let best = 0, score = -9;
    hero.wicks.forEach((w, i) => {
      const s = w.p[2] * 1.2 - Math.abs(w.p[1] - 1.72) * 0.6 - Math.abs(w.p[0] - HERO[0]) * 0.35;
      if (s > score) { score = s; best = i; }
    });
    return best;
  }, [hero]);
  const last = hero.wicks[lastIdx];
  const items: Burning[] = [], far: Burning[] = [];
  const lamps: Lamp[] = [];
  let order = 0;
  const near = set.trees.filter((tr) => !tr.ridge && !tr.hero);
  const span = near.reduce((s, tr) => s + tr.wicks.length, 0);
  set.trees.forEach((tr) => {
    const lv = tr.wicks.map((w, i) => {
      let at: number;
      if (tr.ridge) at = C.first - 0.5 + (tr.ridge === 1 ? 0.7 : 0) + 0.9 * w.seed;
      else if (tr.hero) at = i === lastIdx ? C.last : C.lastTree - 1.4 + 2.3 * ((i * 7) % tr.wicks.length) / tr.wicks.length;
      else at = C.first + 3.3 * (((order++ * 23) % span) / span) + 0.2 * w.seed;
      const level = goOut(t, at);
      (tr.ridge ? far : items).push({ ...w, level, out: t - at });
      return level;
    });
    lamps.push(treeLamp(tr, lv, t, tr.ridge ? 0.06 : 0.04));
  });
  const cool = easeInOutSine(range(t, C.chill, 4.6));
  const look = blend(blend(COLD, DAWN, 0.42), { ...COLD, top: lin('#101c2e', 0.8), low: lin('#33475f', 0.78), ambUp: lin('#4a628a', 0.4), key: lin('#a9c0e0', 0.15) }, cool);
  const k = easeInOutCubic(range(t, 0.6, C.last - 0.1));
  const drifted = range(t, 0, 9.3);
  const camera: CameraState = {
    position: add(mix3([0.12, 1.24, 0.1], [last.p[0] - 0.12, last.p[1] + 0.06, last.p[2] + 1.02], k), add(breath(t, 0.008), [0, 0.05 * drifted, 0])),
    target: mix3([0.2, 1.6, RIDGE_Z], [last.p[0] - 0.01, last.p[1] + 0.075, last.p[2]], easeInOutSine(range(t, 0.6, C.last - 1))),
    fov: lerp(47, 40, k),
  };
  const focus = Math.hypot(...([0, 1, 2].map((i) => camera.position[i] - last.p[i]) as Vec3));
  return (
    <TruceStage camera={camera} look={look} lamps={lamps} focus={focus} aperture={lerp(9, 13, k)} bloom={0.8} exposure={1.08}>
      <Solid geo={set.geo} />
      <Mist z={-4.6} y={-0.1} gain={0.3 * (1 - k)} seed={1} h={1.6} />
      <Mist z={-10.5} y={0.9} gain={0.55} seed={2} w={26} h={3} />
      <Mist z={-20} y={2.2} gain={0.6} seed={3} w={44} h={4.4} />
      <Candles items={items} size={lerp(0.072, 0.056, k)} halo={0.75} haloSize={lerp(0.42, 0.3, k)} smoke={1} smokeSize={0.6} />
      <Candles items={far} size={0.11} halo={0.85} haloSize={0.62} smoke={0.5} smokeSize={1.1} />
      <Snowfall count={6000} center={[0, 2.0, camera.position[2] - 4.6]} box={[7, 6.4, 11]} seed={1} wind={[0.08, -0.36, 0.03]} />
      <Snowfall count={3600} center={[0, 5, -15]} box={[18, 13, 16]} seed={2} size={0.02} wind={[0.08, -0.36, 0.03]} />
    </TruceStage>
  );
};
