import React, { useMemo } from 'react';
import * as THREE from 'three';
import { useSpoken } from '../../../documentary';
import { clamp01, easeInOutCubic, easeInOutSine, easeOutCubic, lerp, range } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { ring, SceneProps, shake, useClock } from '../cable3d/util';
import { getHumanBrain } from '../dogs3d/brains';
import { add, breath, hash, mix3 } from '../dogs3d/moves';
import { BiteScene } from './Bite';
import type { Eater } from './Bite';
import { ball, blob } from './blob';
import { Cell, LOOKS, mixLook, Sprites, Tissue } from './Cells';
import { CLASP_BODY, gapOf, getClasp, getNetwork, getWires, JOINT, microgliaCones, mul, OVERDRIVE, RESTED, T, V } from './cells';
import type { Joint, Meal, Site } from './cells';
import { CUES } from './cues';
import { GLASS_FRAG, GLASS_VERT, GOLD } from './shaders';
import { Letters } from './Letters';
import { blendMood, MOODS, SynapseStage, useStage } from './SynapseStage';

const orbitAt = (target: Vec3, r: number, az: number, el: number): Vec3 => [target[0] + r * Math.sin(az) * Math.cos(el), target[1] + r * Math.sin(el), target[2] + r * Math.cos(az) * Math.cos(el)];

// ---------------------------------------------------------------- 1. a live synapse, bitten
const HOOK_MEALS = (eat: number, living: number): Meal[] => [
  { t: CUES.hook.tear, at: [0.03, 0.50, 0.26], r: 0.225, lead: 0.75 },
  { t: eat, at: [-0.17, 0.66, 0.24], r: 0.185, lead: 0.7 },
  { t: living, at: [0.45, -0.24, 0.24], r: 0.185, lead: 0.7 },
];
const FREE: Vec3[] = [[0.95, 0.75, -0.15], [0.35, 1.15, -0.30], [1.15, -0.05, 0.10], [0.75, -0.85, -0.35], [-0.35, 0.95, -0.55], [0.55, 0.35, 0.75]];

export const SleepEat3DHookBite: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken(), C = CUES.hook;
  const eat = at('eating', 4.47), living = at('living', 5.69), own = at('own', 2.93);
  const meals = HOOK_MEALS(eat, living);
  const lunge = easeOutCubic(range(t, C.lunge - 0.05, 1.0)), wrap = lerp(0.40, 1, easeInOutSine(range(t, C.lunge - 0.1, 1.0)));
  const eater: Eater = { body: mix3([1.02, 0.98, 0.10], [0.66, 0.46, 0.22], lunge), r: 0.27, wrap, free: FREE, meals };
  // Sputters at the tear, limps on, nearly gone by the last bite
  const sput = t < C.tear ? 1 : lerp(0.75, 0.22, range(t, C.tear, living)) * (hash(Math.floor(t * 11), 3) > 0.35 ? 1 : 0.15);
  const k = easeInOutSine(range(t, 0, 1.5)), see = easeInOutCubic(range(t, 2.0, own + 0.7)), back = easeInOutCubic(range(t, eat - 0.8, eat + 0.2)), end = easeInOutSine(range(t, eat, dur));
  const target = mix3(mix3(mix3([0.12, 0.10, 0], [0.14, 0.14, 0.08], k), [0.38, 0.34, 0.08], see), [0.12, 0.16, 0.10], back);
  const r = lerp(lerp(lerp(5.5, 4.7, k), 4.9, see), lerp(4.5, 3.9, end), back), az = lerp(lerp(lerp(-0.12, 0.02, k), 0.46, see), lerp(0.10, -0.10, end), back);
  const hit = meals.reduce((s, m) => s + shake(t, m.t, 0.018), 0);
  const camera: CameraState = { position: add(add(orbitAt(target, r, az, 0.10), breath(t, 0.01)), [hit, hit * 0.6, 0]), target: add(target, [0, -0.24, 0]), fov: 40 };
  return (
    <SynapseStage camera={camera} mood={MOODS.studio} focus={r - 0.10} aperture={11} flash={0.12 * meals.reduce((s, m) => s + ring(t, m.t, 9), 0)} glowAt={[0.5, 0.60, 1.02]}>
      <BiteScene joint={JOINT} eaters={[eater]} onPost={(m) => m.t === living} power={sput} squeeze={range(t, 0.95, C.tear) * (1 - range(t, C.tear, C.tear + 0.15))} dim={0.55 * range(t, C.tear, dur)} />
    </SynapseStage>
  );
};

// ---------------------------------------------------------------- the wide network, shared by scenes 2, 3 and 4
const siteFrame = (s: Site): THREE.Quaternion => {
  // The star faces the lens, leaning inward so it never leaves the frame
  const y = V(s.axis), z = V(s.out), x = new THREE.Vector3().crossVectors(y, z);
  if (x.x * s.at[0] > 0) x.negate();
  x.addScaledVector(z, 0.45).addScaledVector(y, -x.dot(y)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
};
interface FieldProps {
  /** 0..1 arrival of each tagged astrocyte */
  hold: (i: number) => number;
  /** Health of the signal */
  power: number;
  dim?: number;
  /** Beat of the feeding astrocytes, 0..1 */
  chew?: (i: number) => number;
  /** 0..1 light on the tagged synapses only */
  mark?: number;
}
const Field: React.FC<FieldProps> = ({ hold, power, dim = 0, chew = () => 0, mark = 0 }) => {
  const { time: t } = useStage();
  const net = getNetwork(), frames = useMemo(() => net.tagged.map((i) => siteFrame(net.sites[i])), [net]);
  return (
    <>
      <Cell geo={net.geo} look={LOOKS.neuron} flow={[0.55, 0.62, 0.95 * power]} dim={dim} glow={0.04} />
      {net.tagged.map((id, i) => {
        const s = net.sites[id], k = hold(i), pop = k + 0.18 * Math.sin(Math.PI * k), c = chew(i);
        if (k <= 0.01) return null;
        const scale = (0.92 + 0.24 * s.size) * pop * (1 + 0.05 * c), q = frames[i];
        return <Cell key={id} geo={getClasp()} look={LOOKS.astrocyte} position={s.at} quaternion={q} scale={scale} glow={0.06 + 0.30 * c + 0.10 * mark} vein={0.3 + c}
          core={{ at: add(s.at, T(V(CLASP_BODY).multiplyScalar(scale).applyQuaternion(q))), r: 0.062 * scale }} />;
      })}
      <Sprites n={net.sites.length + OVERDRIVE} each={(i, put) => {
        if (i >= net.sites.length) {
          const j = i - net.sites.length, s = net.sites[net.tagged[j]], k = hold(j);
          put(add(s.at, [0, 0, 0.1]), [1, 0.42, 0.03], (0.10 * mark + 0.22 * chew(j)) * k, 0.9, 0.05);
          return;
        }
        // Each synapse fires on its own clock
        const s = net.sites[i], T0 = 1.1 + 1.3 * hash(i, 1), ph = ((t + 9 * hash(i, 2)) % T0) / T0, b = Math.exp(-ph * 7) * power * (dim > 0.05 && hash(i, Math.floor(t * 9)) < dim * 0.8 ? 0.1 : 1);
        put(add(s.at, [0, 0, 0.05]), GOLD, 1.25 * b, (0.16 + 0.14 * s.size) * (0.7 + 0.5 * b), 0.8);
      }} />
    </>
  );
};

/** Dull grains leaving the small synapses of the wide shot */
const Motes: React.FC<{ n: number; from: number }> = ({ n, from }) => {
  const { time: t } = useStage();
  const net = getNetwork(), geo = useMemo(() => blob(DUST), []);
  const copies = Array.from({ length: n }, (_, i) => {
    const s = net.sites[Math.floor(hash(i, 1) * net.sites.length)], age = Math.max(0, t - from - 2.2 * hash(i, 2)), a = hash(i, 3) * 6.283, r = 0.12 + 0.05 * hash(i, 4);
    const p = add(s.at, [Math.cos(a) * (r + 0.09 * age) + 0.04 * Math.sin(age * 1.4 + i), Math.sin(a) * r + 0.10 * age, 0.08 + 0.10 * age]), size = (0.018 + 0.022 * hash(i, 7)) * Math.max(1e-3, 1 - range(age, 2.4, 3.8));
    return new THREE.Matrix4().compose(V(p), new THREE.Quaternion().setFromEuler(new THREE.Euler(i + t * 0.6, i * 2 + t * 0.4, 0)), new THREE.Vector3(size, size, size));
  });
  return <Cell geo={geo} look={LOOKS.debris} copies={copies} order={1} />;
};

// ---------------------------------------------------------------- 2. a sleeping network, gently swept
const STAR: Vec3[] = [[1.0, 0.55, -0.1], [0.35, 1.05, -0.15], [-0.45, 0.95, -0.2], [1.05, -0.35, 0.05], [0.45, -1.0, -0.2], [-0.95, 0.45, 0.05]];
const DUST = { cones: [ball([0, 0, 0], 0.6, 0.3), ball([0.4, 0.2, 0], 0.4, 0.3), ball([-0.3, 0.3, 0.2], 0.35, 0.3), ball([0, -0.4, -0.2], 0.4, 0.3)], cell: 0.12, lumps: 0.08 };
/** Worn grey grains on the big synapse: they loosen, drift, and are drawn into the star */
const Grains: React.FC<{ n: number; from: number; sweep: number; to: Vec3 }> = ({ n, from, sweep, to }) => {
  const { time: t } = useStage();
  const geo = useMemo(() => blob(DUST), []);
  const copies = Array.from({ length: n }, (_, i) => {
    const post = i % 2 === 0, c = post ? JOINT.post : JOINT.pre, R = (post ? JOINT.rPost : JOINT.rPre) * 1.04, a = hash(i, 1) * 6.283, z = 0.15 + 0.8 * hash(i, 2), rr = Math.sqrt(1 - z * z);
    const seat: Vec3 = add(c, [R * rr * Math.cos(a), R * rr * Math.sin(a), R * z]), go = from + 1.6 * hash(i, 3), age = Math.max(0, t - go);
    const loose = add(seat, [0.07 * age * Math.cos(a) + 0.02 * Math.sin(age * 2 + i), 0.09 * age + 0.02 * Math.sin(age * 1.6 + i * 2), 0.12 * Math.min(age, 1.6)]);
    const pull = easeInOutCubic(range(t, sweep + 1.3 * hash(i, 4), sweep + 1.0 + 1.3 * hash(i, 4)));
    const size = (0.022 + 0.026 * hash(i, 5)) * (1 - 0.75 * range(pull, 0.85, 1));
    return new THREE.Matrix4().compose(V(mix3(loose, add(to, mul([hash(i, 6) - 0.5, hash(i, 7) - 0.5, 0.2], 0.22)), pull)), new THREE.Quaternion().setFromEuler(new THREE.Euler(i + t * 0.7, i * 2 + t * 0.5, 0)), new THREE.Vector3(size, size, size));
  });
  return <Cell geo={geo} look={LOOKS.debris} copies={copies} order={1} />;
};
export const SleepEat3DRested: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken(), star = at('star', 1.77) - 0.15, gentle = at('gentle', 3.97), across = at('across', 6.41) - 0.20, six = at('six', 7.01);
  const tap = ring(t, CUES.rested.tap, 2.5);
  if (t >= star && t < across) {
    const k = range(t, star, across), body: Vec3 = [0.62, 0.62, 0.42], target: Vec3 = mix3([0.46, 0.40, 0.2], [0.26, 0.22, 0.1], easeInOutSine(range(t, gentle - 0.6, gentle + 1.2))), r = lerp(5.3, 4.5, easeInOutSine(k));
    const camera: CameraState = { position: add(orbitAt(target, r, lerp(0.34, -0.12, k), 0.08), breath(t, 0.01)), target: add(target, [0, -0.16, 0]), fov: 40 };
    return (
      <SynapseStage camera={camera} mood={MOODS.aqua} focus={r - 0.4} aperture={11} glowAt={[0.5, 0.62, 1.05]} bokeh={0.26}>
        <BiteScene joint={JOINT} power={0.45} eaters={[{ body, r: 0.29, wrap: lerp(0.40, 0.62, easeInOutSine(range(t, gentle - 0.4, gentle + 1.4))), free: STAR, meals: [] }]} />
        <Grains n={64} from={star + 0.3} sweep={gentle} to={body} />
      </SynapseStage>
    );
  }
  const late = t >= across, target: Vec3 = [0, 0.05, 0], k = late ? range(t, across, dur) : range(t, 0, star), r = late ? lerp(7.3, 6.7, easeInOutSine(k)) : lerp(6.2, 5.5, easeInOutSine(k));
  const camera: CameraState = { position: add(orbitAt(target, r, late ? lerp(-0.12, 0.02, k) : lerp(0.18, 0.06, k), 0.05), breath(t, 0.008)), target, fov: 40 };
  const show = easeOutCubic(range(t, six - 0.25, six + 0.2));
  return (
    <SynapseStage camera={camera} mood={MOODS.aqua} focus={r - 0.1} aperture={6} fog={0.080} glowAt={[0.5, 0.62, 1.1]} flash={0.06 * tap} bokeh={0.20}>
      <Field power={0.60 + 0.4 * tap} mark={late ? show : 0} hold={(i) => (i < RESTED ? (late ? easeOutCubic(range(t, across - 0.05 + i * 0.22, across + 0.35 + i * 0.22)) : 1) : 0)} chew={(i) => 0.25 * (0.5 + 0.5 * Math.sin(t * 2.2 + i)) + 0.6 * show * Math.exp(-Math.pow((t - six - 0.25 - i * 0.12) * 4, 2))} />
      <Motes n={110} from={late ? across - 2.4 : -0.8} />
      <Letters text="6%" camera={camera} at={[0.5, 0.80]} depth={r - 1.5} size={0.150 * (r - 1.5)} show={late ? show : 0} punch={0.6 * ring(t, six, 5)} tilt={-0.18 + 0.10 * (t - six)} tone="aqua" />
    </SynapseStage>
  );
};

// ---------------------------------------------------------------- 3. five days without enough sleep
const HUB: Joint = { pre: [-0.16, 0.50, 0.05], post: [0.10, -0.34, 0.05], rPre: 0.44, rPost: 0.40 };
const CREW = (tear: number, last: number): Eater[] => {
  const a: Meal[] = [{ t: tear, at: [0.21, 0.62, 0.31], r: 0.181, lead: 0.8 }, { t: tear + 1.55, at: [0.05, 0.88, 0.26], r: 0.152 }, { t: last, at: [0.24, 0.34, 0.33], r: 0.166 }, { t: last + 1.75, at: [0.02, 0.62, 0.40], r: 0.173 }];
  const b: Meal[] = [{ t: tear + 0.75, at: [-0.50, 0.44, 0.27], r: 0.159, lead: 0.7 }, { t: last + 0.62, at: [-0.42, 0.72, 0.25], r: 0.159 }, { t: last + 2.35, at: [-0.44, 0.22, 0.28], r: 0.152 }];
  const c: Meal[] = [{ t: tear + 2.2, at: [0.40, -0.40, 0.25], r: 0.152, lead: 0.7 }, { t: last + 1.2, at: [0.20, -0.52, 0.34], r: 0.159 }, { t: last + 2.95, at: [0.42, -0.22, 0.22], r: 0.152 }];
  return [
    { body: [0.80, 0.86, 0.24], r: 0.27, wrap: 1, free: [[0.85, 0.75, -0.2], [0.15, 1.1, -0.2], [1.1, 0.05, 0.1], [0.3, 0.6, 0.7]], meals: a, coilAt: -0.12 },
    { body: [-0.98, 0.42, 0.26], r: 0.25, wrap: 1, free: [[-0.95, 0.55, -0.2], [-0.8, -0.65, 0.1], [-0.25, 1.0, -0.3], [-0.5, 0.1, 0.75]], meals: b, turn: -1, coilAt: 0.06 },
    { body: [0.86, -0.62, 0.30], r: 0.25, wrap: 1, free: [[0.95, -0.35, 0.0], [0.55, -0.95, 0.1], [0.9, 0.45, -0.3], [0.0, -0.75, 0.6]], meals: c, coilAt: 0.30 },
  ];
};
export const SleepEat3DOverdrive: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken(), C = CUES.overdrive;
  const scan = at('scanned', 4.35), more = at('Astrocyte', 8.97), doubled = at('doubled', 10.69), num = at('thirteen', 11.43), pct = at('percent', 12.67), dev = at('devouring', 13.79);
  // Hub from the landing until the numbers, then the whole network, then back for the feast
  const cutIn = C.land - 0.35, cutOut = more - 0.15, cutBack = dev - 0.35, hub = (t >= cutIn && t < cutOut) || t >= cutBack;
  const days = [C.day1, 1.9, 3.1, C.land, C.tear], day = days.filter((d) => t >= d).length;
  const worn = easeInOutSine(range(t, 0.8, C.tear)), mood = blendMood(MOODS.aqua, MOODS.stress, hub ? 1 : lerp(0.25, 1, worn));
  const since = day ? t - days[day - 1] : 0;
  if (hub) {
    const feast = t >= cutBack, crew = CREW(C.tear, dev + 0.35), meals = crew.flatMap((e) => e.meals), k = feast ? range(t, cutBack, dur) : range(t, cutIn, cutOut);
    const land = (i: number) => easeInOutSine(range(t, cutIn - 0.1 + i * 0.30, C.land + 0.55 + i * 0.35));
    const eaters = crew.map((e, i): Eater => {
      const g = gapOf(HUB), far = add(e.body, mul(T(V(e.body).sub(V(g)).normalize()), 0.55));
      return feast ? e : { ...e, body: mix3(far, e.body, easeOutCubic(land(i))), wrap: lerp(0.35, 1, land(i)) };
    });
    const target: Vec3 = [0.0, 0.10, 0.1], r = feast ? lerp(5.7, 4.7, easeInOutSine(k)) : lerp(6.5, 5.6, easeInOutSine(k)), az = feast ? lerp(0.38, -0.20, k) : lerp(-0.30, 0.22, k);
    const hit = meals.reduce((s, m) => s + shake(t, m.t, 0.020), 0) + (feast ? 0 : shake(t, C.land, 0.045));
    const camera: CameraState = { position: add(add(orbitAt(target, r, az, feast ? 0.16 : 0.06), breath(t, 0.01)), [hit, hit * 0.7, 0]), target: add(target, [0, -0.16, 0]), fov: 40 };
    const eatenAway = meals.filter((m) => t >= m.t).length / meals.length;
    return (
      <SynapseStage camera={camera} mood={mood} focus={r - 0.2} aperture={11} fog={0.045} flash={0.10 * meals.reduce((s, m) => s + ring(t, m.t, 9), 0)} glowAt={[0.5, 0.60, 1.05]} bokeh={0.34}>
        <BiteScene joint={HUB} eaters={eaters} onPost={(m) => m.at[1] < 0.0} power={lerp(1.0, 0.25, eatenAway) * (eatenAway > 0.1 && hash(Math.floor(t * 12), 5) < 0.3 ? 0.3 : 1)} dim={0.28 * eatenAway} />
        {feast ? null : <Letters text={`DAY ${Math.max(1, day)}`} camera={camera} at={[0.5, 0.845]} depth={r - 1.15} size={0.104 * (r - 1.15)} show={1} punch={ring(t, day ? days[day - 1] : 0, 6)} tilt={-0.12 + 0.05 * since} tone={day >= 5 ? 'crimson' : 'white'} />}
      </SynapseStage>
    );
  }
  const count = t >= cutOut, swarm = (i: number) => (i < RESTED ? 1 : count ? easeOutCubic(range(t, doubled - 0.25 + (i - RESTED) * 0.42, doubled + 0.30 + (i - RESTED) * 0.42)) : 0);
  const rise = easeInOutSine(range(t, doubled, num + 0.75)), value = lerp(6, 13.5, rise), k = count ? range(t, cutOut, cutBack) : range(t, 0, cutIn);
  const r = count ? lerp(7.4, 6.5, easeInOutSine(k)) : lerp(7.0, 5.2, easeInOutCubic(k)), target: Vec3 = count ? [0, 0.12, 0] : mix3([0, 0.05, 0], [-0.15, 0.10, 0], k);
  const camera: CameraState = { position: add(orbitAt(target, r, count ? lerp(0.16, -0.12, k) : lerp(-0.14, 0.14, k), 0.05), breath(t, 0.008)), target, fov: 40 };
  const text = count ? `${rise >= 1 ? '13.5' : rise <= 0 ? '6' : value.toFixed(1)}%` : `DAY ${Math.max(1, day)}`;
  return (
    <SynapseStage camera={camera} mood={mood} focus={r - 0.1} aperture={6} fog={0.080} glowAt={[0.5, 0.62, 1.08]} bokeh={0.28} flash={0.10 * ring(t, count ? pct : days[Math.max(0, day - 1)], 7)}>
      <Field power={lerp(1, 0.55, count ? 1 : worn * 0.5)} dim={count ? 0.22 : 0.15 * worn} mark={count ? 1 : 0} hold={swarm} chew={(i) => (count ? Math.pow(0.5 + 0.5 * Math.sin((t - doubled) * 7.5 + i * 1.7), 3) * swarm(i) : 0.15)} />
      <Letters text={text} camera={camera} at={[0.5, count ? 0.855 : 0.83]} depth={r - 1.5} size={(count ? lerp(0.120, 0.128, rise) : 0.112) * (r - 1.5)} show={count ? easeOutCubic(range(t, cutOut + 0.1, cutOut + 0.5)) : easeOutCubic(range(t, C.day1 - 0.12, C.day1 + 0.1))} punch={count ? ring(t, pct, 5) + ring(t, num + 0.75, 6) : ring(t, days[Math.max(0, day - 1)], 6)} tilt={count ? 0.14 - 0.05 * (t - cutOut) : -0.14 + 0.05 * since} tone={count && rise > 0.35 ? 'crimson' : 'white'} />
      {/* The imaging plane that sweeps the tissue as he scans it */}
      {!count ? <ScanPlane k={range(t, 2.35, scan - 0.55)} /> : null}
    </SynapseStage>
  );
};
const ScanPlane: React.FC<{ k: number }> = ({ k }) => {
  const obj = useMemo(() => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.4), new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vUv; uniform float uK; void main() { vec2 e = min(vUv, 1.0 - vUv); float edge = smoothstep(0.02, 0.0, min(e.x * 1.3, e.y)); float g = max(smoothstep(0.03, 0.0, abs(fract(vUv.x * 14.0) - 0.5)), smoothstep(0.03, 0.0, abs(fract(vUv.y * 10.0) - 0.5))); float a = (0.10 + 0.16 * g + 0.75 * edge) * uK; gl_FragColor = vec4(vec3(0.80, 0.97, 1.0) * 1.25 * a, a * 0.7); }',
      uniforms: { uK: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    m.renderOrder = 8;
    return m;
  }, []);
  obj.visible = k > 0 && k < 1;
  (obj.material as THREE.ShaderMaterial).uniforms.uK.value = Math.min(1, Math.sin(Math.PI * k) * 2.2);
  obj.rotation.set(-Math.PI / 2 + 0.24, 0, 0);
  obj.position.set(0, lerp(2.1, -1.6, easeInOutSine(k)), -0.2);
  return <primitive object={obj} />;
};

// ---------------------------------------------------------------- 4. the watchmen turn
interface Guard { from: Vec3; to: Vec3; s: number; spin: Vec3; late: number; seed: number }
const GUARDS: Guard[] = [
  { from: [0.18, 0.62, 0.95], to: [0.02, 0.42, 1.75], s: 0.98, spin: [0.2, 0.3, 0.1], late: 0, seed: 1 },
  { from: [-1.02, 1.72, 0.10], to: [-0.80, 1.50, 0.75], s: 0.66, spin: [1.1, 0.2, 0.6], late: 0.35, seed: 2 },
  { from: [1.12, -0.62, 0.25], to: [0.84, -0.52, 1.00], s: 0.70, spin: [0.4, 1.7, 0.2], late: 0.55, seed: 1 },
  { from: [1.25, 1.98, -0.75], to: [0.98, 1.72, -0.10], s: 0.62, spin: [2.0, 0.6, 1.2], late: 0.75, seed: 2 },
  { from: [-1.30, -0.35, -0.55], to: [-0.98, -0.42, 0.30], s: 0.64, spin: [0.9, 2.4, 0.4], late: 0.95, seed: 1 },
];
export const SleepEat3DMicroglia: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken(), C = CUES.microglia;
  const immune = at('immune', 5.10), over = at('overdrive', 7.30), brainW = at('brain', 8.48), alz = at("Alzheimer's.", 9.36);
  const wake = C.riser, alarm = easeInOutSine(range(t, wake - 0.3, wake + 1.6)), beat = Math.pow(Math.max(0, Math.sin((t - C.heartbeat) * Math.PI * 1.9)), 6);
  const go = easeInOutSine(range(t, wake + 0.9, dur)), closer = easeInOutCubic(range(t, immune - 0.5, immune + 0.7)), back = easeInOutCubic(range(t, over - 0.35, over + 0.75));
  const hero = GUARDS[0], heroAt = mix3(hero.from, hero.to, go), target = mix3(mix3([0.0, 0.42, 0.2], add(heroAt, [0, -0.12, 0]), closer), [0, 0.30, 0.5], back);
  const r = lerp(lerp(lerp(5.3, 4.5, range(t, 0, wake + 1)), 2.75, closer), lerp(5.3, 4.5, range(t, over, dur)), back), az = lerp(lerp(lerp(-0.30, 0.05, range(t, 0, wake + 1)), -0.32, closer), lerp(0.18, 0.0, range(t, over, dur)), back);
  const jolt = shake(t, wake + 0.55, 0.02) + 0.006 * alarm * Math.sin(t * 47);
  const camera: CameraState = { position: add(add(orbitAt(target, r, az, 0.05), breath(t, 0.01)), [jolt, 0, 0]), target, fov: 40 };
  const fail = 0.85 * easeInOutSine(range(t, wake + 0.6, alz));
  return (
    <SynapseStage camera={camera} mood={blendMood(MOODS.studio, MOODS.alarm, alarm)} focus={V(camera.position).distanceTo(V(heroAt)) - 0.2} aperture={12} fog={0.080} glowAt={[0.5, 0.62, 1.1]} bokeh={0.30} flash={0.10 * ring(t, wake + 0.55, 6) + 0.05 * beat}>
      <Field power={lerp(0.95, 0.18, fail)} dim={fail} hold={() => 0} />
      {GUARDS.map((g, i) => {
        const own = easeInOutCubic(range(t, wake - 0.15 + g.late, wake + 0.85 + g.late)), live = clamp01(own + 0.10 * beat * (1 - own)), p = mix3(g.from, g.to, go);
        const twitch = own * 0.05 * Math.sin(t * 13 + i * 2);
        return (
          <Tissue key={i} pose={`${(i === 0 ? t : Math.floor(t * 15) / 15).toFixed(3)}`} shape={() => ({ cones: microgliaCones(live, t + i, g.seed), cell: i === 0 ? 0.026 : 0.036, lumps: 0.010 })}
            look={mixLook(LOOKS.watcher, LOOKS.hunter, own)} glow={own * (0.10 + 0.12 * Math.sin(t * 9 + i)) + 0.10 * ring(t, wake + 0.5 + g.late, 4)} position={p} rotation={[g.spin[0] + 0.10 * t + twitch, g.spin[1] + 0.16 * t * (1 + own), g.spin[2] + twitch]} scale={g.s * (1 + 0.10 * brainPulse(t, brainW))} order={2} />
        );
      })}
      <Sprites n={5} order={11} each={(i, put) => {
        const g = GUARDS[i], own = easeInOutCubic(range(t, wake - 0.15 + g.late, wake + 0.85 + g.late));
        put(mix3(g.from, g.to, go), [1, 0.02, 0.05], 0.22 * own * (1 + 0.4 * Math.sin(t * 9 + i)), 2.1 * g.s, 0.05);
      }} />
    </SynapseStage>
  );
};
const brainPulse = (t: number, w: number) => ring(t, w, 5);

// ---------------------------------------------------------------- 5. a clear brain, half restored
const GlassBrain: React.FC<{ wave: number; calm: number; fade: number; rotation: Vec3; scale: number; position: Vec3 }> = ({ wave, calm, fade, rotation, scale, position }) => {
  const { world } = useStage();
  const rig = useMemo(() => {
    const uniforms: Record<string, THREE.IUniform> = { ...world, uWave: { value: 0 }, uCalm: { value: 0 }, uFade: { value: 1 } }, group = new THREE.Group();
    // Far wall first, then a depth pass, then the near wall: clean glass with no self overlap noise
    getHumanBrain().forEach((geo, i) => {
      const mk = (side: THREE.Side, order: number, color: boolean) => {
        const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: GLASS_VERT, fragmentShader: GLASS_FRAG, uniforms, transparent: true, side, depthWrite: !color || side === THREE.FrontSide, colorWrite: color }));
        m.renderOrder = order + i * 0.01;
        m.frustumCulled = false;
        group.add(m);
      };
      mk(THREE.FrontSide, 7, false);
      mk(THREE.FrontSide, 7.5, true);
    });
    return { group, uniforms };
  }, [world]);
  rig.uniforms.uWave.value = wave;
  rig.uniforms.uCalm.value = calm;
  rig.uniforms.uFade.value = fade;
  rig.group.visible = fade > 0.01;
  rig.group.rotation.set(...rotation);
  rig.group.position.set(...position);
  rig.group.scale.setScalar(scale);
  return <primitive object={rig.group} />;
};
export const SleepEat3DWakeQuestion: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const catching = at('catching', 2.32), rev = at('reverses', 4.2), honest = at('honest:', 5.56), how = at('how', 6.38);
  // Starts among the glowing tips inside, pulls out through the cortex
  const out = easeInOutCubic(range(t, 0.1, catching + 0.1)), spin = -0.46 + 0.052 * t, S = 1.24, at0: Vec3 = [0, 0.22, 0];
  const rotation: Vec3 = [0.10, spin, 0], inside = add(T(V([0.34, 0.24, 0.42]).applyEuler(new THREE.Euler(...rotation)).multiplyScalar(S)), at0);
  const r = lerp(lerp(0.85, 5.7, out), 5.25, easeInOutSine(range(t, catching, dur))), target = mix3(inside, add(at0, [0, -0.02, 0]), out);
  const camera: CameraState = { position: add(orbitAt(target, r, 0.10 * (1 - out), lerp(0.05, 0.26, out)), breath(t, 0.008)), target, fov: 40 };
  const wave = lerp(-1.05, 0.0, easeInOutSine(range(t, catching - 0.1, rev + 0.5))), calm = range(t, catching - 0.2, catching + 0.3), glass = easeInOutSine(range(out, 0.22, 0.62));
  const ask = 0.5 + 0.5 * Math.sin((t - how) * 3.2), tap = ring(t, CUES.wake.tap, 3);
  return (
    <SynapseStage camera={camera} mood={MOODS.pearl} focus={lerp(r, r - 0.5, out)} aperture={lerp(15, 5, out)} fog={lerp(0.22, 0.02, out)} glowAt={[0.5, 0.60, 1.12]} bokeh={0.22} bloom={0.6} flash={0.10 * tap}>
      <Cell geo={getWires()} look={LOOKS.neuron} rotation={rotation} position={at0} scale={S} flow={[0.62, 0.70, 1.10 + 0.35 * ask * range(t, honest, how)]} glow={0.10 + 0.25 * tap} />
      <Sprites n={26} order={9} each={(i, put) => {
        // Live tips flashing around the lens before it pulls away
        const b = Math.pow(Math.max(0, Math.sin(t * (4 + 3 * hash(i, 1)) + i * 1.9)), 6) * (1 - range(out, 0.15, 0.5));
        put(add(inside, [0.62 * (hash(i, 2) - 0.5), 0.95 * (hash(i, 3) - 0.5), 0.30 * (hash(i, 4) - 0.6)]), GOLD, 1.5 * b, 0.035 + 0.05 * hash(i, 5), 0.9);
      }} />
      <GlassBrain wave={wave} calm={calm} fade={glass} rotation={rotation} scale={S} position={at0} />
      <Sprites n={90} order={12} each={(i, put) => {
        if (calm <= 0) return;
        // Cool motes that ride just behind the wave
        const x = -1.05 + 1.05 * hash(i, 1), y = -0.55 + 1.35 * hash(i, 2), z = -0.85 + 1.7 * hash(i, 3);
        if ((x * x) / 0.55 + (y * y) / 0.62 + (z * z) / 1.0 > 1.0 || x > wave) return;
        const w = V([-x, y + 0.03 * Math.sin(t * 1.5 + i), z]).applyEuler(new THREE.Euler(...rotation)).multiplyScalar(S);
        put(add(T(w), at0), [0.25, 0.85, 1.0], 0.5 * calm * (0.5 + 0.5 * Math.sin(t * 2.4 + i * 1.7)), 0.030 + 0.03 * hash(i, 4), 0.5);
      }} />
    </SynapseStage>
  );
};
