import React, { useEffect, useMemo } from 'react';
import { useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { useSpoken } from '../../../documentary';
import { easeInOutCubic, easeInOutSine, easeOutCubic, lerp, range } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { ring, SceneProps, useClock } from '../cable3d/util';
import { add, breath, hash, mix3 } from '../dogs3d/moves';
import { lathe, once } from '../vault3d/geometry';
import { CUES } from './cues';
import { Card, Cards, CARD, Clock, CrystalBrain, CRYSTALS, FINISH, gearGeo, Label, PICTURES, pose, quat, RGB, ROUTINE, Solid, sphere, Sprites, T, TAU, ThinGlass, V } from './parts';
import { Net, olderNet, youngNet } from './paths';
import { CRYSTAL, GOLD, IVORY, SAPPHIRE, WIRE_FRAG, WIRE_VERT } from './shaders';
import { blendMood, MOODS, TimeStage, useStage } from './TimeStage';

const FOV = 36;
const orbitAt = (target: Vec3, r: number, az: number, el: number): Vec3 => [target[0] + r * Math.sin(az) * Math.cos(el), target[1] + r * Math.sin(el), target[2] + r * Math.cos(az) * Math.cos(el)];
const useWide = () => {
  const { width, height } = useVideoConfig();
  return width > height;
};
/** Neighbouring cards never share a picture */
const picOf = (i: number) => (((i * 3) % PICTURES) + PICTURES) % PICTURES;
const hueOf = (i: number) => [0, 1, 0, 0, 1][((i % 5) + 5) % 5];

// ---------------------------------------------------------------- 1. a steady clock beside a thinning stream
const RIVER = () => once('time-river', () => {
  const c = new THREE.CatmullRomCurve3([[2.6, 4.6, -9.0], [2.0, 3.0, -4.6], [1.25, 1.75, -1.6], [0.95, 0.40, 0.4], [0.35, -0.95, 1.7], [-0.9, -2.3, 3.0], [-2.6, -3.6, 4.2]].map((p) => new THREE.Vector3(...(p as Vec3))), false, 'centripetal');
  c.arcLengthDivisions = 600;
  return { c, len: c.getLength() };
});
const FLOW = 2.9;
/** Departure times: a rush of new frames, then longer and longer gaps. The speed of the stream itself never changes */
const DEPART = once('time-depart', () => {
  const out: number[] = [];
  for (let t = -6; t < 10; t += t < 1.6 ? 0.165 : lerp(0.165, 1.30, easeInOutSine(range(t, 1.6, 3.4)))) out.push(t);
  return out;
});
export const Time3DHookFrames: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames), wide = useWide();
  const at = useSpoken(), C = CUES.hook, turn = at('entire', 4.04) - 0.15, physics = at('physics', 7.0);
  const river = RIVER(), click = ring(t, C.click, 5), tap = ring(t, C.tap, 3);
  const cards: Card[] = [];
  DEPART.forEach((t0, i) => {
    const s = (t - t0) * FLOW;
    if (s < 0 || s > river.len) return;
    const u = s / river.len, p = river.c.getPointAt(u), side = hash(i, 1) - 0.5, up = hash(i, 2) - 0.5;
    const spin = 0.5 * Math.sin(t * 0.9 + i * 1.7), z = Math.min(1, range(u, 0, 0.12)) * (1 - range(u, 0.90, 1));
    cards.push({
      m: pose([p.x + side * 0.55, p.y + up * 0.40, p.z + 0.25 * side], [-0.10 + 0.22 * up, -0.30 + 0.45 * side + 0.16 * spin, 0.16 * side + 0.08 * spin], 0.68),
      pic: picOf(i), hue: hueOf(i), fade: z, seed: hash(i, 5), light: 1.12 + 0.35 * click + 0.6 * tap * Math.exp(-Math.pow((u - 0.55) * 6, 2)), edge: 0.15 + 0.5 * tap,
    });
  });
  const k = range(t, 0, dur), push = easeInOutCubic(range(t, physics - 0.6, dur + 0.4));
  const target: Vec3 = mix3([0.10, 0.36, 0], [-0.10, 0.52, 0], push), r = lerp(lerp(8.4, 8.0, k), 7.0, push);
  const camera: CameraState = { position: add(orbitAt(target, r, lerp(0.10, -0.06, easeInOutSine(k)), 0.05), breath(t, 0.012)), target: add(target, [wide ? 0.4 : 0, -0.05, 0]), fov: FOV };
  const flip = range(t, turn, turn + 0.45);
  return (
    <TimeStage camera={camera} focus={r - 0.35} aperture={8} glowAt={[0.42, 0.62, 1.05]} shade={{ at: [0, 0.6, 0], r: 2.6 }} flash={0.05 * click}>
      {/* The ring turns at one constant speed from the first frame to the last */}
      <Clock at={[-0.44, 1.00, 0]} rotation={[-0.16, 0.36, 0.02]} scale={1.0} turn={0.42 * t} hour={0.9 + 0.07 * t} minute={5.2 + 0.42 * t} second={1.9 * t + 2.2} light={0.4 + click} />
      <Cards cards={cards} max={90} />
      <Sprites n={70} each={(i, put) => {
        const u = (hash(i, 1) + t * 0.055 * (0.6 + hash(i, 2))) % 1, p = river.c.getPointAt(u);
        put([p.x + (hash(i, 3) - 0.5) * 2.2, p.y + (hash(i, 4) - 0.5) * 1.8, p.z + (hash(i, 5) - 0.5) * 1.4], hash(i, 6) > 0.35 ? GOLD : CRYSTAL, 0.75 * Math.sin(Math.PI * u) * (0.5 + 0.5 * Math.sin(t * 3 + i * 2)), 0.035 + 0.03 * hash(i, 7), 0.3);
      }} />
      <Label text="YOUTH" camera={camera} at={[0.385, 0.895]} depth={r * 0.93} size={0.060} show={easeOutCubic(range(t, -0.2, 0.15)) * (1 - range(flip, 0, 0.5))} />
      <Label text="ADULT" camera={camera} at={[0.385, 0.895]} depth={r * 0.93} size={0.060} show={easeOutCubic(range(flip, 0.5, 1))} />
    </TimeStage>
  );
};

// ---------------------------------------------------------------- 2. gears that tick, a mind that projects
const M = 0.070;
interface Wheel {
  n: number;
  at: [number, number];
  z: number;
  thick: number;
  spokes: number;
  look: keyof typeof FINISH;
  /** Drives: index of the wheel it meshes with */
  by?: number;
}
/** Meshing train: every wheel touches its driver at the pitch circle */
const TRAIN: Wheel[] = (() => {
  const list: Wheel[] = [{ n: 26, at: [0, 0], z: 0, thick: 0.13, spokes: 5, look: 'goldTurned' }];
  const mate = (by: number, n: number, deg: number, spokes: number, look: Wheel['look'], z = 0) => {
    const p = list[by], d = ((p.n + n) * M) / 2, a = (deg * Math.PI) / 180;
    list.push({ n, at: [p.at[0] + d * Math.cos(a), p.at[1] + d * Math.sin(a)], z, thick: 0.12, spokes, look, by });
  };
  mate(0, 14, -28, 4, 'champagne');
  mate(0, 12, 246, 0, 'champagne');
  mate(0, 16, 176, 4, 'brass');
  mate(1, 20, 42, 5, 'brass');
  return list;
})();
const Gears: React.FC<{ at: Vec3; rotation: Vec3; scale: number; angle: number; glow: number }> = ({ at, rotation, scale, angle, glow }) => {
  const q = quat(rotation), base = new THREE.Matrix4().compose(V(at), q, new THREE.Vector3(scale, scale, scale));
  const turns: number[] = [];
  TRAIN.forEach((w, i) => {
    if (w.by === undefined) {
      turns.push(angle);
      return;
    }
    // Tooth against gap: at the contact direction the two phases add up to half a tooth
    const p = TRAIN[w.by], th = Math.atan2(w.at[1] - p.at[1], w.at[0] - p.at[0]);
    turns[i] = th + Math.PI + Math.PI / w.n + ((th - turns[w.by]) * p.n) / w.n;
  });
  const pin = once('time-pin', () => lathe([[0, 0.10], [0.055, 0.10], [0.075, 0.085], [0.075, 0], [0, 0]], 40));
  return (
    <>
      {TRAIN.map((w, i) => {
        const p = T(new THREE.Vector3(w.at[0], w.at[1], w.z).applyMatrix4(base)), front = T(new THREE.Vector3(w.at[0], w.at[1], w.z + 0.10).applyMatrix4(base)), r = Math.min(1.5, (w.n / 26) * 1.5);
        return (
          <React.Fragment key={i}>
            <Solid geo={gearGeo(w.n, M, w.thick, w.spokes)} look={FINISH[w.look]} glow={glow * 0.16} position={p} quaternion={q.clone().multiply(quat([0, 0, turns[i]]))} scale={scale} />
            <Solid geo={pin} look={FINISH.gold} position={front} quaternion={q} scale={scale * r} />
            <Solid geo={sphere()} look={FINISH.sapphire} glow={0.3 + glow} position={T(new THREE.Vector3(w.at[0], w.at[1], w.z + 0.10 + 0.10 * r).applyMatrix4(base))} quaternion={q} scale={[0.044 * scale * r, 0.044 * scale * r, 0.026 * scale * r]} />
          </React.Fragment>
        );
      })}
    </>
  );
};
/** One tooth every half second, with the quick settle of an escapement */
const tickTurn = (t: number, from: number): number => {
  const beats = (t - from) / 0.5, n = Math.floor(beats), f = beats - n, snap = 1 - Math.exp(-f * 9) * Math.cos(f * 20);
  return ((n + snap) * TAU) / 26;
};
export const Time3DClockVsMind: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames), wide = useWide();
  const at = useSpoken(), C = CUES.mind, clock = at('clock', 6.57), they = at('they', 7.63), mind = at('mind', 8.12), number = at('number', 9.46);
  const gearsAt: Vec3 = wide ? [-2.5, 0.35, 0] : [-0.14, 1.16, 0], brainAt: Vec3 = wide ? [2.0, 0.15, 0] : [0, -0.60, 0.2];
  const go = easeInOutCubic(range(t, they - 0.5, mind + 0.5)), k = range(t, 0, dur), click = ring(t, C.click, 3);
  const mid: Vec3 = wide ? [0, 0.1, 0] : [0, 0.04, 0], target = mix3(mid, add(brainAt, wide ? [-0.4, 0.05, 0] : [0, -0.24, 0]), go * 0.92), r = lerp(lerp(8.7, 8.1, range(t, 0, they)), lerp(6.5, 6.0, range(t, mind, dur)), go);
  const camera: CameraState = { position: add(orbitAt(target, r, lerp(-0.14, 0.12, easeInOutSine(k)), 0.06), breath(t, 0.012)), target: add(target, [0, -0.10, 0]), fov: FOV };
  // Film cards leave the brow, sweep past the lens side and circle away: a few at first, then a flood
  const cards: Card[] = [];
  for (let i = 0; i < 60; i++) {
    const t0 = C.click + (i < 12 ? i * 0.42 : 12 * 0.42 + (i - 12) * 0.17), age = t - t0;
    if (age < 0) break;
    const u = age / 3.4;
    if (u > 1) continue;
    const a = lerp(-0.25, 4.6, u) + 0.3 * (hash(i, 1) - 0.5), R = lerp(0.40, 1.42, easeOutCubic(range(u, 0, 0.30))) + 0.16 * (hash(i, 2) - 0.5), y = -0.58 * Math.sin(a) + 0.16 * Math.sin(age * 1.1 + i * 2);
    const p = add(brainAt, [R * Math.cos(a) * (wide ? 1.15 : 0.90), 0.10 + y, R * 0.95 * Math.sin(-a) * -1]);
    cards.push({ m: pose(p, [0.05, 0.32 * Math.cos(a), 0.10 * (hash(i, 3) - 0.5)], lerp(0.10, 0.33, easeOutCubic(range(u, 0, 0.22)))), pic: picOf(i), hue: hueOf(i + 1), fade: range(u, 0, 0.06) * (1 - range(u, 0.86, 1)), seed: hash(i, 5), light: 1.15 + 0.9 * Math.exp(-age * 3), edge: 0.2 + 0.8 * Math.exp(-age * 3) });
  }
  const front = cards.filter((c) => new THREE.Vector3().setFromMatrixPosition(c.m).z > brainAt[2]), back = cards.filter((c) => !front.includes(c));
  const spark = 0.45 + 0.5 * range(t, C.click - 0.3, C.click + 0.6) + 0.5 * range(t, mind, number) + click * 0.8;
  return (
    <TimeStage camera={camera} mood={blendMood(MOODS.sunlit, MOODS.morning, go)} focus={r - 0.25} aperture={7} glowAt={[0.5, lerp(0.66, 0.60, go), 1.05]} refract shade={{ at: mid, r: wide ? 3.8 : 2.9 }}>
      <Gears at={add(gearsAt, wide ? [0, 0, 0] : [0, 2.3 * go * go, -0.4 * go])} rotation={[-0.14, 0.26, 0]} scale={0.74} angle={tickTurn(t, C.ratchet)} glow={0.5 * ring(t, clock, 1.2) + 0.15} />
      <Cards cards={back} max={60} order={2} />
      <CrystalBrain solid at={brainAt} rotation={[0.04, Math.PI / 2 - 0.24 + 0.10 * Math.sin(t * 0.5), 0]} scale={1.06} bend={0.17} spark={spark} order={6} />
      <Cards cards={front} max={60} order={9} />
      <Sprites n={46} order={8} each={(i, put) => {
        const a = hash(i, 1) * TAU + t * 0.35 * (hash(i, 2) > 0.5 ? 1 : -1), R = 0.95 + 0.7 * hash(i, 3);
        put(add(brainAt, [R * Math.cos(a), 0.1 + (hash(i, 4) - 0.5) * 1.5, R * 0.8 * Math.sin(a)]), hash(i, 5) > 0.5 ? GOLD : [0.35, 0.65, 1.5], 0.9 * range(t, C.click, C.click + 1) * (0.5 + 0.5 * Math.sin(t * 2.6 + i * 3)), 0.035 + 0.035 * hash(i, 6), 0.35);
      }} />
      <Label text="CLOCK TIME" camera={camera} at={wide ? [0.26, 0.90] : [0.5, 0.925]} depth={r * 0.93} size={0.044} show={easeOutCubic(range(t, C.ratchet - 0.2, C.ratchet + 0.2)) * (1 - range(t, they - 0.3, they + 0.1))} />
      <Label text="MIND TIME" camera={camera} at={wide ? [0.72, 0.90] : [0.5, 0.925]} depth={r * 0.93} size={0.050} show={easeOutCubic(range(t, mind - 0.15, mind + 0.25))} />
    </TimeStage>
  );
};

// ---------------------------------------------------------------- 3. the same trip, short and long
interface Pulse {
  t0: number;
  k?: number;
  hero?: boolean;
}
const Wires: React.FC<{ net: Net; at: Vec3; rotation: Vec3; scale: number; base: RGB; hot: RGB; speed: number; pulses: Pulse[]; lit?: number; tail?: number }> = ({ net, at, rotation, scale, base, hot, speed, pulses, lit = 0, tail = 0.45 }) => {
  const { world, time: t } = useStage();
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(net.geo, new THREE.ShaderMaterial({ vertexShader: WIRE_VERT, fragmentShader: WIRE_FRAG, uniforms: { ...world, uBase: { value: new THREE.Vector3() }, uHot: { value: new THREE.Vector3() }, uLit: { value: 0 }, uGrown: { value: 99 }, uPulse: { value: Array.from({ length: 8 }, () => new THREE.Vector4(-9, 1, 0, 0)) } } }));
    m.frustumCulled = false;
    return m;
  }, [world, net]);
  useEffect(() => () => (mesh.material as THREE.Material).dispose(), [mesh]);
  const u = (mesh.material as THREE.ShaderMaterial).uniforms;
  u.uBase.value.set(...base);
  u.uHot.value.set(...hot);
  u.uLit.value = lit;
  const live = pulses.filter((p) => t >= p.t0 && (t - p.t0) * speed < net.far + 1.2).slice(-8);
  (u.uPulse.value as THREE.Vector4[]).forEach((v, i) => (live[i] ? v.set((t - live[i].t0) * speed, tail, live[i].k ?? 1, live[i].hero ? 1 : 0) : v.set(-9, 1, 0, 0)));
  mesh.position.set(...at);
  mesh.rotation.set(...rotation);
  mesh.scale.setScalar(scale);
  const place = new THREE.Matrix4().compose(V(at), quat(rotation), new THREE.Vector3(scale, scale, scale));
  const world_ = (p: Vec3): Vec3 => T(V(p).applyMatrix4(place));
  const flash = (s: number) => live.reduce((n, p) => Math.max(n, (p.k ?? 1) * ring(t - p.t0, s / speed, 5)), 0);
  const ends = net.nodes.map((n) => pose(n.p, [0, 0, 0], (net === youngNet() ? 0.032 : 0.015) * n.r * (1 + 0.5 * flash(n.s))));
  return (
    <>
      <primitive object={mesh} />
      <Solid geo={sphere()} look={{ base: [base[0], base[1], base[2]], rough: 0.05, glow: 0.25 }} copies={ends} tint={(i) => [1, 1, 1, 2.6 * flash(net.nodes[i].s)]} position={at} rotation={rotation} scale={scale} cast={false} />
      <Sprites n={live.length + net.nodes.length} order={5} each={(i, put) => {
        if (i < live.length) {
          const s = (t - live[i].t0) * speed;
          // The travelling head, then a flare where it lands
          if (s < net.route) put(world_(net.at(s)), hot, 1.9 * (live[i].k ?? 1), 0.26 * scale, 0.15);
          else put(world_(net.at(net.route)), hot, 2.4 * ring(s / speed, net.route / speed, 4), 0.55 * scale, 0.1);
          return;
        }
        const n = net.nodes[i - live.length], f = flash(n.s);
        if (f > 0.02) put(world_(n.p), [1.0, 0.72, 0.30], 1.1 * f, 0.15 * scale * n.r, 0.1);
      }} />
    </>
  );
};
/** A crystal eye on a graduated gold arc. It jumps from mark to mark: `rate` jumps per second, `lag` seconds in flight */
const eyeGeo = () => once('time-eye-ring', () => lathe([[0.80, -0.10], [1.02, -0.10], [1.06, -0.04], [1.06, 0.08], [0.98, 0.16], [0.86, 0.12], [0.80, 0.02], [0.80, -0.10]], 96));
const irisGeo = () => once('time-iris', () => lathe([[0.30, 0.02], [0.80, -0.12], [0.80, -0.20], [0.30, -0.10], [0.30, 0.02]], 96));
const lensGeo = () => once('time-lens', () => {
  const g = new THREE.SphereGeometry(1, 48, 32);
  g.setAttribute('aCrest', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(1), 1));
  return g;
});
const Eye: React.FC<{ at: Vec3; scale: number; from: number; rate: number; lag: number; dir: number; alive: number }> = ({ at, scale, from, rate, lag, dir, alive }) => {
  const { time: t } = useStage();
  const n = Math.floor(Math.max(0, t - from) * rate), f = Math.max(0, t - from) - n / rate, spot = (i: number) => (i <= 0 ? 0 : (hash(i, 3) * 0.55 + 0.45) * (i % 2 ? 1 : -1) * 0.62);
  const look = lerp(spot(n), spot(n + 1), easeInOutSine(range(f, 0, lag))) * alive, R = 2.35;
  const ticks = Array.from({ length: 13 }, (_, i) => {
    const a = ((i - 6) / 6) * 0.70;
    return pose([dir * R * Math.cos(a), R * Math.sin(a), 0], [0, 0, a], i % 3 === 0 ? [1.5, 1, 1] : 1);
  });
  const mark = once('time-arc-tick', () => new THREE.BoxGeometry(0.20, 0.035, 0.05)), q: Vec3 = [0, dir * 0.75 * Math.cos(look), look * 0.9];
  const s: Vec3 = [at[0] + scale * dir * R * Math.cos(look), at[1] + scale * R * Math.sin(look), at[2]];
  return (
    <>
      <Solid geo={eyeGeo()} look={FINISH.gold} position={at} rotation={q} scale={scale} />
      <Solid geo={irisGeo()} look={{ base: [0.05, 0.24, 0.95], metal: true, rough: 0.2, turn: 1, glow: 0.45 }} position={at} rotation={q} scale={scale} />
      <Solid geo={sphere()} look={FINISH.ink} position={add(at, [dir * 0.02, 0, -0.10 * scale])} scale={0.30 * scale} cast={false} />
      <ThinGlass geo={lensGeo()} position={at} rotation={q} scale={[0.90 * scale, 0.90 * scale, 0.42 * scale]} order={9} />
      <Solid geo={mark} look={FINISH.gold} copies={ticks} position={at} scale={scale} tint={(i) => [1, 1, 1, 1.6 * Math.exp(-Math.pow((((i - 6) / 6) * 0.70 - look) * 9, 2))]} />
      <Sprites n={18} order={9} each={(i, put) => {
        if (i === 0) put(s, [0.45, 0.75, 1.7], 2.0 * alive, 0.75 * scale, 0.2);
        // The beam between lens and mark
        else put(mix3(at, s, 0.42 + 0.034 * i), [0.30, 0.58, 1.6], 0.30 * alive, 0.30 * scale, 0.05);
      }} />
    </>
  );
};
export const Time3DYoungVsOldPaths: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames), wide = useWide();
  const at = useSpoken(), C = CUES.paths, short = at('short', 3.21), dart = at('dart', 5.19), more = at('more', 7.27);
  const A: Vec3 = wide ? [-2.15, 0.1, 0] : [-0.34, 1.34, 0], B: Vec3 = wide ? [2.0, 0.1, 0] : [-0.24, -0.62, 0], sA = wide ? 1.35 : 1.00, sB = wide ? 1.62 : 1.17;
  const out = easeInOutCubic(range(t, C.click - 1.0, C.click + 0.5)), k = range(t, 0, dur), eyes = easeInOutSine(range(t, dart - 0.7, dart + 0.5));
  const both: Vec3 = wide ? [0, 0.1, 0] : [0.02, 0.30, 0], target = mix3(add(A, [0.10, 0.02, 0]), both, out), r = lerp(lerp(5.6, 5.0, range(t, 0, C.click)), lerp(8.75, 8.35, range(t, C.click, dur)), out);
  const camera: CameraState = { position: add(orbitAt(target, r, lerp(0.16, -0.10, easeInOutSine(k)), 0.04), breath(t, 0.01)), target: add(target, [0, lerp(-0.22, -0.20, out), 0]), fov: FOV };
  const rot: Vec3 = [0, Math.PI / 2, 0];
  // Both signals leave on the same beat, every time
  const beats = [C.tap, 1.45, C.click, dart - 0.1, more], rush = (from: number, to: number, gap: number): Pulse[] => Array.from({ length: Math.max(0, Math.floor((to - from) / gap)) }, (_, i) => ({ t0: from + i * gap, k: 0.75 }));
  const young: Pulse[] = [...beats.map((t0) => ({ t0 })), ...rush(C.click + 0.55, dur, 0.55)].sort((a, b) => a.t0 - b.t0), older: Pulse[] = [C.click, more - 0.5].map((t0) => ({ t0 }));
  // New images reach the young brain as fast as its eye can jump
  const cards: Card[] = [];
  const feed = (o: Vec3, s: number, from: number, gap: number, seed: number) => {
    for (let i = 0; i < 40; i++) {
      const age = t - from - i * gap, life = 1.15;
      if (age < 0) break;
      if (age > life) continue;
      const u = age / life, a = (hash(i + seed, 1) - 0.5) * 1.5, p = add(o, mul3([lerp(1.72, 1.0, easeInOutSine(u)), lerp(-0.12 + 0.62 * a, -0.14, u), lerp(0.70, 0.44, u)], s));
      cards.push({ m: pose(p, [0, -0.25, 0.2 * a], s * lerp(0.36, 0.05, easeInOutSine(range(u, 0.35, 1)))), pic: picOf(i + seed), hue: hueOf(i + seed), fade: range(u, 0, 0.15) * (1 - range(u, 0.92, 1)), light: 1.25, edge: 0.3, seed: hash(i, 4) });
    }
  };
  feed(A, sA, dart, 0.20, 0);
  feed(B, sB * 0.82, dart + 0.35, 1.7, 5);
  const eyeAt = (o: Vec3, s: number): Vec3 => add(o, [s * 1.00, -s * 0.16, 0.42]);
  return (
    <TimeStage camera={camera} mood={MOODS.morning} focus={r - 0.25} aperture={6} glowAt={[0.5, 0.60, 1.1]} shade={{ at: both, r: wide ? 3.9 : 2.9 }} bloom={0.65}>
      <Wires net={youngNet()} at={A} rotation={rot} scale={sA} base={[1.0, 0.50, 0.07]} hot={[0.09, 0.36, 1.7]} speed={2.6} pulses={young} lit={0.30 + 0.3 * ring(t, short, 1.5)} tail={0.5} />
      <CrystalBrain at={A} rotation={rot} scale={sA} look={CRYSTALS.honey} spark={0.25} order={6} />
      <Wires net={olderNet()} at={B} rotation={rot} scale={sB} base={[0.80, 0.40, 0.10]} hot={[0.09, 0.36, 1.7]} speed={1.75} pulses={older} lit={0.12} tail={0.7} />
      <CrystalBrain at={B} rotation={rot} scale={sB} look={CRYSTALS.ice} spark={0.18} fade={range(t, 0.9, 1.6)} order={6} />
      <Cards cards={cards} max={40} order={10} cast={false} />
      <Eye at={eyeAt(A, sA)} scale={0.17 * sA} from={dart - 1.2} rate={lerp(3.4, 4.6, eyes)} lag={0.07} dir={1} alive={0.45 + 0.55 * eyes} />
      <Eye at={eyeAt(B, sB * 0.92)} scale={0.17 * sA} from={dart - 1.2} rate={0.75} lag={0.42} dir={1} alive={0.45 + 0.40 * eyes} />
      <Label text="YOUNG" camera={camera} at={wide ? [0.27, 0.90] : [0.5, 0.935]} depth={r * 0.93} size={0.046} show={easeOutCubic(range(t, C.tap - 0.35, C.tap))} />
      <Label text="OLDER" camera={camera} at={wide ? [0.73, 0.90] : [0.5, 0.552]} depth={r * 0.93} size={0.046} show={easeOutCubic(range(t, C.click - 0.1, C.click + 0.25))} />
    </TimeStage>
  );
};
const mul3 = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];

// ---------------------------------------------------------------- 4. one day, full and empty
const H = 2.72, RAD = 0.92, N = 34, FLOOR = -1.18;
const discGeo = () => once('time-disc', () => lathe([[0, 0.018], [0.60, 0.018], [0.62, 0.026], [0.80, 0.026], [0.83, 0.010], [0.83, -0.010], [0.80, -0.026], [0, -0.026]], 96));
const tubeGeo = () => once('time-tube', () => {
  const g = new THREE.CylinderGeometry(1, 1, 1, 128, 1, true);
  g.setAttribute('aCrest', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(1), 1));
  return g;
});
const collarGeo = () => once('time-collar', () => lathe([[0.93, -0.06], [1.03, -0.06], [1.05, -0.03], [1.05, 0.03], [1.03, 0.06], [0.93, 0.06], [0.90, 0.03], [0.90, -0.03], [0.93, -0.06]], 160));
const dayRingGeo = () => once('time-dayring', () => lathe([[1.16, -0.05], [1.52, -0.05], [1.55, -0.02], [1.55, 0.02], [1.52, 0.045], [1.49, 0.045], [1.47, 0.025], [1.20, 0.025], [1.18, 0.045], [1.16, 0.03], [1.16, -0.05]], 200));
const FLAT: Vec3 = [-Math.PI / 2, 0, 0];
export const Time3D24hCompression: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken(), C = CUES.day, slower = at('slower', 5.43), fewer = at('fewer', 6.43), race = at('race', 11.33);
  const empty = (i: number) => slower - 0.25 + 1.35 * hash(i, 8), keepers = [3, 10, 17, 24, 31], pitch = (H - 0.20) / N;
  const stackY = (i: number) => FLOOR + 0.10 + (i + 0.5) * pitch;
  const discs = Array.from({ length: N }, (_, i) => {
    // A dozen are home on the first frame; the rest rain in, faster than one a tenth of a second
    const land = i < 12 ? -1 : lerp(0.35, C.thud - 0.30, (i - 12) / (N - 13)), fall = Math.pow(1 - range(t, land - 0.38, land), 1.6);
    const y0 = stackY(i) + fall * (FLOOR + H + 1.5 - stackY(i)) - 0.012 * ring(t, land, 14), k = keepers.indexOf(i);
    if (t < land - 0.38) return { m: pose([0, 99, 0], FLAT, 0.001), glow: 0, i };
    if (k >= 0) {
      const y1 = FLOOR + 0.42 + (k * (H - 0.84)) / 4 + 0.035 * Math.sin(t * 1.1 + k * 2), u = easeInOutCubic(range(t, fewer - 0.6, fewer + 0.9));
      return { m: pose([0, lerp(y0, y1, u), 0], [FLAT[0] + 0.05 * u * Math.sin(t * 0.8 + k), 0.05 * u * Math.cos(t * 0.7 + k * 1.7), 0]), glow: 0.30 + 0.5 * u + 0.8 * ring(t, land, 6), i };
    }
    // The rest dissolve upward and are gone
    const gone = range(t, empty(i), empty(i) + 0.55);
    return { m: pose([0, y0 + 0.25 * gone, 0], FLAT, Math.max(0.001, 1 - easeInOutSine(gone))), glow: 0.30 + 1.6 * gone + 0.8 * ring(t, land, 6), i };
  });
  // One smooth hand: unhurried through the full day, then racing around the very same ring
  const slow = 0.9, fast = 6.6, ramp0 = fewer, ramp1 = fewer + 2.4, w = Math.max(0, Math.min(t, ramp1) - ramp0), hand = slow * t + ((fast - slow) * w * w) / (2 * (ramp1 - ramp0)) + (fast - slow) * Math.max(0, t - ramp1), speed = lerp(slow, fast, range(t, ramp0, ramp1));
  const thud = ring(t, C.thud, 7), lid = Math.pow(1 - range(t, C.thud - 0.35, C.thud), 2), lidOn = t > C.thud - 0.35;
  const k = range(t, 0, dur), late = easeInOutSine(range(t, slower, race)), target: Vec3 = [0, 0.22 - 0.035 * thud * Math.sin((t - C.thud) * 50), 0], r = lerp(lerp(9.5, 9.0, range(t, 0, C.thud)), 8.6, late);
  const camera: CameraState = { position: add(orbitAt(target, r, lerp(-0.16, 0.20, easeInOutSine(k)), lerp(0.20, 0.26, late)), breath(t, 0.01)), target: add(target, [0, -0.06, 0]), fov: FOV };
  const swap = range(t, C.thud + 0.2, C.thud + 0.7);
  const trail = Array.from({ length: 52 }, (_, i) => i);
  const marks = Array.from({ length: 24 }, (_, i) => pose([1.33 * Math.sin((i / 24) * TAU), FLOOR - 0.115, 1.33 * Math.cos((i / 24) * TAU)], [0, (i / 24) * TAU, 0], i % 6 === 0 ? [1.9, 1.4, 1] : 1));
  return (
    <TimeStage camera={camera} mood={MOODS.sunlit} focus={r - 0.6} aperture={6} glowAt={[0.5, 0.58, 1.1]} shade={{ at: [0, 0, 0], r: 2.9 }} flash={0.05 * thud}>
      <Solid geo={dayRingGeo()} look={FINISH.goldTurned} position={[0, FLOOR - 0.15, 0]} rotation={FLAT} />
      <Solid geo={once('time-hourmark', () => new THREE.BoxGeometry(0.030, 0.022, 0.16))} look={FINISH.blued} copies={marks} />
      <Solid geo={once('time-base', () => lathe([[0, 0.05], [1.02, 0.05], [1.05, 0.02], [1.05, -0.12], [0, -0.12]], 160))} look={FINISH.champagne} position={[0, FLOOR - 0.02, 0]} rotation={FLAT} />
      <Solid geo={discGeo()} look={{ base: [1.0, 0.60, 0.16], metal: true, rough: 0.12, turn: 1 }} copies={discs.map((d) => d.m)} tint={(i) => (i % 4 === 1 ? [0.10, 0.42, 3.2, discs[i].glow * 0.9] : [1, 1, 1, discs[i].glow * 0.55])} />
      <Solid geo={collarGeo()} look={FINISH.gold} position={[0, FLOOR + 0.06, 0]} rotation={FLAT} />
      <Solid geo={collarGeo()} look={FINISH.gold} position={[0, FLOOR + H, 0]} rotation={FLAT} />
      {lidOn ? <Solid geo={once('time-lid', () => lathe([[0, 0.20], [0.08, 0.20], [0.12, 0.16], [0.12, 0.09], [0.86, 0.07], [0.98, 0.03], [1.0, 0.0], [0.98, -0.03], [0, -0.03]], 160))} look={FINISH.goldTurned} position={[0, FLOOR + H + 0.09 + 1.6 * lid, 0]} rotation={FLAT} /> : null}
      <ThinGlass geo={tubeGeo()} position={[0, FLOOR + H / 2, 0]} scale={[RAD + 0.03, H, RAD + 0.03]} />
      {/* The hand rides the ring, outside the glass */}
      <Solid geo={once('time-rider', () => { const g = new THREE.ConeGeometry(0.085, 0.50, 4); g.rotateX(-Math.PI / 2); g.scale(1, 0.45, 1); return g; })} look={FINISH.gold} glow={0.35} position={[1.33 * Math.sin(-hand), FLOOR - 0.02, 1.33 * Math.cos(-hand)]} rotation={[0, -hand + Math.PI, 0]} />
      {/* Its upright needle sweeps the whole height of the day */}
      <Solid geo={once('time-needle', () => { const g = new THREE.CylinderGeometry(0.012, 0.034, H + 0.16, 14); g.translate(0, (H + 0.16) / 2, 0); return g; })} look={FINISH.gold} glow={0.30} position={[1.16 * Math.sin(-hand), FLOOR - 0.06, 1.16 * Math.cos(-hand)]} />
      <Solid geo={sphere()} look={FINISH.sapphire} glow={0.7} position={[1.16 * Math.sin(-hand), FLOOR + H + 0.12, 1.16 * Math.cos(-hand)]} scale={0.055} />
      <Solid geo={sphere()} look={FINISH.sapphire} glow={0.7} position={[1.52 * Math.sin(-hand), FLOOR + 0.0, 1.52 * Math.cos(-hand)]} scale={0.062} />
      <Sprites n={trail.length + 40} each={(i, put) => {
        if (i < trail.length) {
          const a = -hand + (i % 26) * 0.012 * speed, up = i >= 26;
          put([(up ? 1.16 : 1.40) * Math.sin(a), up ? FLOOR + H + 0.12 : FLOOR - 0.03, (up ? 1.16 : 1.40) * Math.cos(a)], [1.0, 0.66, 0.20], 1.0 * (1 - (i % 26) / 26) * range(speed, 1.2, 5), 0.17, 0.12);
          return;
        }
        const j = i - trail.length, g0 = empty(j), age = t - g0;
        if (age < 0.1 || age > 1.6 || keepers.includes(j)) return;
        const a = hash(j, 2) * TAU;
        put([0.7 * Math.cos(a), stackY(j) + 0.55 * age, 0.7 * Math.sin(a)], GOLD, 1.3 * (1 - age / 1.6), 0.09, 0.2);
      }} />
      <Label text="24H" camera={camera} at={[0.5, 0.925]} depth={r * 0.93} size={0.074} look={{ ...FINISH.gold, glow: 0.42 }} />
      <Label text="YOUNG" camera={camera} at={[0.5, 0.852]} depth={r * 0.93} size={0.036} show={easeOutCubic(range(t, 0, 0.3)) * (1 - range(swap, 0, 0.5))} />
      <Label text="OLDER" camera={camera} at={[0.5, 0.852]} depth={r * 0.93} size={0.036} show={easeOutCubic(range(swap, 0.5, 1))} />
    </TimeStage>
  );
};

// ---------------------------------------------------------------- 5. the routine bursts open
/** Rosette of memories: three wreaths that open outward around the clock */
const WREATHS = [{ n: 9, r: 1.36, z: 0.34, s: 0.50, turn: 0.10 }, { n: 14, r: 2.08, z: -0.15, s: 0.56, turn: -0.07 }, { n: 19, r: 2.92, z: -0.75, s: 0.64, turn: 0.05 }];
export const Time3DNoveltyBloom: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken(), C = CUES.bloom, brk = at('break', 2.19), burst = at('new', 3.91) - 0.05, ask = at('at', 7.89);
  const open = range(t, burst, burst + 1.5), warm = easeInOutSine(range(t, burst - 0.15, burst + 0.9)), tap = ring(t, C.tap, 2.2), pop = ring(t, burst, 3.2);
  // The routine steps forward one place at a time, always the same card
  const beat = (Math.max(0, t) / 0.62), step = Math.floor(beat) + easeInOutCubic(range(beat % 1, 0.55, 1)), rattle = range(t, brk, burst) * (t < burst ? 1 : 0);
  const cards: Card[] = [];
  const total = WREATHS.reduce((n, w) => n + w.n, 0);
  let id = 0;
  WREATHS.forEach((w, wi) => {
    for (let j = 0; j < w.n; j++, id++) {
      const slot = ((id * 17) % total) - 6 + (step % 1), row = Math.floor(step);
      const z = 1.9 - slot * 0.90, q0 = pose([0.50 - slot * 0.215 + 0.0035 * slot * slot + rattle * 0.02 * Math.sin(t * 60 + id * 3), -0.45 + slot * 0.335, z], [-0.05, 0.34, rattle * 0.05 * Math.sin(t * 47 + id * 5)], 0.74);
      const delay = 0.10 * wi + 0.22 * hash(id, 1), u = easeOutCubic(range(t, burst + delay, burst + delay + 1.25)), a = (j / w.n) * TAU + wi * 0.3 + w.turn * (t - burst) + (1 - u) * 1.6;
      const R = w.r * (0.10 + 0.90 * u) * (1 + 0.03 * Math.sin(t * 0.9 + id) + 0.05 * range(t, burst, dur));
      const p1: Vec3 = [R * Math.sin(a), 0.42 + R * Math.cos(a), w.z + 0.30 * Math.sin(t * 0.7 + id * 1.3) + 0.6 * Math.sin(Math.PI * u) * 1.5];
      const q1 = pose(p1, [0.22 * Math.cos(a), -0.26 * Math.sin(a), -a * 0.0 + 0.16 * Math.sin(a) + 0.06 * Math.sin(t * 0.8 + id * 2)], w.s * (0.35 + 0.65 * u));
      void row;
      if (u <= 0) {
        const near = range(slot, -4.8, -3.4), first = slot > -0.9 && slot < 0.1;
        cards.push({ m: q0, pic: ROUTINE, hue: 0, grey: 1, fade: near * (1 - range(slot, 24, 34)), light: 0.95 + (first ? 0.6 * tap : 0) + 0.9 * rattle * rattle * range(t, burst - 0.5, burst), edge: 0.05 + 0.9 * range(t, burst - 0.6, burst) + (first ? 0.7 * tap : 0) });
      } else {
        const p0 = new THREE.Vector3(), r0 = new THREE.Quaternion(), s0 = new THREE.Vector3(), p2 = new THREE.Vector3(), r2 = new THREE.Quaternion(), s2 = new THREE.Vector3(), m = new THREE.Matrix4(), g = easeOutCubic(range(u, 0, 0.55));
        q0.decompose(p0, r0, s0);
        q1.decompose(p2, r2, s2);
        const seen = range(slot, -4.8, -3.4) * (1 - range(slot, 24, 34));
        cards.push({ m: m.compose(p0.lerp(p2, g), r0.slerp(r2, g), s0.lerp(s2, g)), pic: picOf(id), hue: hueOf(id), grey: 1 - range(u, 0.02, 0.30), fade: Math.max(seen, range(u, 0.05, 0.3)), light: 1.14 + 1.1 * (1 - u), edge: 0.18 + 1.2 * (1 - u), seed: hash(id, 5) });
      }
    }
  });
  const target: Vec3 = mix3([0.06, 0.32, 0], [0, 0.30, 0], warm), r = lerp(lerp(8.6, 7.7, easeInOutSine(range(t, 0, burst))), lerp(9.4, 8.7, easeInOutSine(range(t, burst, dur))), easeOutCubic(range(t, burst, burst + 1.4)));
  const camera: CameraState = { position: add(orbitAt(target, r, lerp(0.16, -0.05, easeInOutSine(range(t, 0, dur))), 0.05), breath(t, 0.012)), target: add(target, [0, -0.10, 0]), fov: FOV };
  const clockIn = easeOutCubic(range(t, burst + 0.05, burst + 1.0));
  return (
    <TimeStage camera={camera} mood={blendMood(MOODS.routine, MOODS.jubilee, warm)} focus={r - 0.2} aperture={7} glowAt={[0.5, 0.60, lerp(0.95, 1.20, warm)]} sun={lerp(0.5, 1.2, warm)} bokeh={lerp(0.1, 0.4, warm)} flash={0.30 * pop} shade={{ at: [0, 0.4, 0], r: 3.4 }}>
      {clockIn > 0.01 ? <Clock at={[0, 0.42, 0.25]} rotation={[-0.10, 0.16 * Math.sin(t * 0.6), 0]} scale={0.90 * clockIn} turn={0.12 * (t - burst)} hour={-0.05} minute={0.06 * (t - ask)} second={0.55 * (t - burst)} light={0.5 + 2 * pop} /> : null}
      <Cards cards={cards} max={total} />
      <Sprites n={150} each={(i, put) => {
        const age = t - burst - 0.3 * hash(i, 1);
        if (age <= 0) return;
        const a = hash(i, 2) * TAU, v = 1.2 + 3.0 * hash(i, 3), R = v * (1 - Math.exp(-1.5 * age)), z = (hash(i, 4) - 0.4) * 3.2 * (1 - Math.exp(-1.2 * age));
        const col: RGB = hash(i, 5) > 0.35 ? [1.0, 0.62, 0.16] : hash(i, 5) > 0.15 ? [0.30, 0.60, 1.6] : IVORY;
        put([R * Math.cos(a), 0.42 + R * Math.sin(a) - 0.05 * age, z], col, (0.35 + 1.3 * Math.exp(-age * 1.1)) * (0.6 + 0.4 * Math.sin(t * 5 + i * 2)), 0.05 + 0.06 * hash(i, 6), 0.25);
      }} />
    </TimeStage>
  );
};
void CARD;
void SAPPHIRE;
