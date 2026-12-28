import React from 'react';
import { AbsoluteFill, useVideoConfig } from 'remotion';
import { useSpoken } from '../../../documentary';
import { orbit } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { Card, INKS } from './cards';
import { Drawn, ease, GlassBottle, glide, loop, MapLabel, mix3, risers, Shot, useClock, useProject, wave } from './docKit';
import type { NyosSceneProps } from './docKit';
import { Dots, fountain, fountainMist, Lamps, Lanterns, leak, plume, Puffs, spray, surge } from './Fx';
import type { Dot, Lamp, Puff } from './Fx';
import { NyosModel, Rockslide } from './NyosModel';
import { blend, DAWN, NIGHT, SECTION, STARK } from './NyosStage';
import type { Look } from './NyosStage';
import { Beam, CardMesh, SetModel } from './SetModel';
import { groundOf, HUTS, KIVU, KIVU_BED, KIVU_PLACES, kivuXZ, lane, MONOUN, PAIR, roadX, STUDIO, SUBUM, TWO_LAKES, WATT, WATT_BED } from './sets';
import { clamp01, mix, once, onPath, PATHS, rnd, smooth, treadAt, villages, WATER_Y } from './terrain';
import outline from './kivuOutline.json';

/**
 * The Exploding Lakes of Africa: 16:9 documentary shots. Beats follow the narrator's words through `useSpoken`, so a new take
 * never breaks sync; the numbers are fallbacks for rendering a scene without narration. No people are ever shown.
 */
const WINDOW: Vec3 = [4.02, 2.35, 0.97];
const VILLAGE = { low: '#4A3F33', high: '#9C8D79', line: 0.85, linePx: 1.2 };

// ================================================================ cold open: Subum
/** First light over the roofs, then down to one closed door */
export const DocSubumDawn: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const p = ease(-5, at('knocked', 10.3, 3.2), t);
  const q = smooth(at('knocked', 10.3), dur + 3, t);
  const camera: CameraState = { target: mix3(mix3([0.5, 1.4, -8], [3.4, 2.1, -0.9], p), [4.2, 2.1, -0.6], q), position: mix3(mix3([-6.5, 9.4, 22], [-2.6, 3.1, 4.6], p), [-1.0, 2.7, 3.0], q), fov: 34 };
  return (
    <Shot camera={camera} look={DAWN} set={SUBUM} exposure={1.12} vignette={0.36} bloom={0.3}>
      <SetModel set={SUBUM} state={{ ...VILLAGE, front: 120, thick: 0.40, dense: 0.55, gasSpeed: 0.03 }} />
    </Shot>
  );
};

/** One lit window. The gas comes up the lane and the lamp fails. */
export const DocHutNight: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const p = glide(t, dur);
  const out = at('never', 19.0);
  const low = 1 - 0.55 * smooth(at('nothing', 7.2), out - 1, t);
  const gutter = t > at('snoring', 11.2) ? 0.86 + 0.14 * Math.sin(t * 13) * Math.sin(t * 5.1 + 1) : 1;
  const power = low * gutter * (1 - smooth(out, out + 0.7, t));
  const camera: CameraState = { target: mix3([2.9, 2.15, 0.1], [3.7, 2.35, 0.7], p), position: mix3([-3.6, 3.5, 7.4], [-0.5, 2.75, 3.3], p), fov: 34 };
  return (
    <Shot camera={camera} look={NIGHT} set={SUBUM} exposure={1.45} vignette={0.42} bloom={0.55}>
      <SetModel set={SUBUM} state={{ ...VILLAGE, line: 0.8, lamp: { x: 4.6, z: 0.6, power }, front: mix(26, 62, smooth(0, dur, t)), thick: mix(0.7, 1.15, smooth(6, dur, t)), dense: 0.9, gasSpeed: 0.22 }} />
      <Lamps lamps={[{ p: [WINDOW[0] - 0.75, groundOf(SUBUM, 3.2, 1.1), WINDOW[2] + 0.2], pool: 1.9, size: 0, power: 0.75 * power }]} />
    </Shot>
  );
};

/** Down the lane, house after house */
export const DocVillageMorning: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const z = mix(8.5, -9.5, ease(-3, dur + 3, t));
  const camera: CameraState = { target: [lane(z - 9) * 0.8 + 0.7 * Math.sin(t * 0.32), 2.25, z - 9], position: [lane(z) - 0.2, 3.05, z], fov: 38 };
  return (
    <Shot camera={camera} look={blend(DAWN, STARK, 0.35)} set={SUBUM} exposure={1.05} vignette={0.42} bloom={0.3}>
      <SetModel set={SUBUM} state={{ ...VILLAGE, front: 120, thick: 0.26, dense: 0.45, gasSpeed: 0.02 }} />
    </Shot>
  );
};

/** From one silent village up over the whole valley, to the lake at its head */
export const DocSilentValley: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const more = at('more', 11.0), cut = more - 0.45;
  if (t < cut) {
    // Every house still standing, no smoke, nothing moving but the camera
    const k = ease(-0.6 * cut, 1.25 * cut, t);
    return (
      <Shot camera={{ target: mix3([-1.0, 1.7, -8], [0.6, 1.2, -9], k), position: mix3([3.4, 4.2, 10.5], [6.4, 10.5, 20], k), fov: 34 }} look={blend(DAWN, STARK, 0.5)} set={SUBUM} exposure={1.05} vignette={0.44} bloom={0.32}>
        <SetModel set={SUBUM} state={{ ...VILLAGE, front: 120, thick: 0.22, dense: 0.4, gasSpeed: 0.02 }} />
      </Shot>
    );
  }
  const q = ease(cut - 3, at('lake', 18.7, 0.4), t);
  const target = mix3([1.2, -2.0, 24], [0.1, 1.2, 1.2], q), position = mix3([10, 24, 54], [1.6, 11.5, 17.5], q);
  const rings = villages().map((v, i) => {
    const age = t - more - i * 0.28;
    return { x: v.x, z: v.z, pulse: age > 0 ? (age / 2.4) % 1 : 0, alpha: smooth(0, 0.3, age) * (1 - 0.6 * q) };
  });
  return (
    <Shot camera={{ target, position, fov: mix(36, 40, q), roll: 0.01 * Math.sin(t * 0.2) }} look={STARK} exposure={1.12} vignette={0.44} bloom={0.36}>
      <NyosModel state={{ low: '#2F2B27', high: '#A39A8E', line: 1.0, linePx: 1.2, rings, red: 1, swirl: 1.5 + 0.02 * t, churn: 0.1, front: 80, thick: 0.10, dense: 0.3, gasSpeed: 0.02 }} />
    </Shot>
  );
};

// ================================================================ chapter 1: Monoun
const GROVE = { low: '#322F27', high: '#8D8270', line: 0.9, linePx: 1.2 };
/** Lake Monoun at night, a tremor on the water, then a pale cloud before dawn */
export const DocMonounFog: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const p = glide(t, dur), bang = at('loud', 13.6), fog = at('before', 16.4);
  const kick = t > bang ? Math.exp(-(t - bang) * 0.9) : 0;
  const camera: CameraState = { target: mix3([-7, 1.4, -10], [-3.5, 1.7, -7], p), position: mix3([13, 9.0, 17], [8.0, 5.8, 13], p), fov: 36 };
  return (
    <Shot camera={camera} look={blend(NIGHT, DAWN, 0.04 + 0.22 * ease(fog - 1, dur + 3, t))} set={MONOUN} exposure={1.25} vignette={0.40} bloom={0.38}>
      <SetModel set={MONOUN} state={{ ...GROVE, front: mix(2, 38, ease(fog - 2.5, dur + 1.5, t)), thick: 0.8, dense: 0.62, gasSpeed: 0.10 + 0.02 * kick }} />
    </Shot>
  );
};

const truck = () => once('truck', () => new Card().truck().build());
/** Headlights go into the cloud. The engine dies. Only the roof rack stands clear of it. */
export const DocMonounTruck: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const die = at('engine', 3.3, 0.1), stop = die + 0.9;
  const u = clamp01(t / stop), z = mix(15, -2.4, 1 - Math.pow(1 - u, 1.7) * (1 - 0.15 * u));
  const x = roadX(z) + 0.1, turn = Math.PI / 2 - (roadX(z - 1) - roadX(z + 1)) * 0.5 * -1;
  const rattle = (1 - u) * 0.012 * Math.sin(t * 38);
  const lights = (1 - smooth(die + 0.3, die + 2.2, t)) * (t > die ? 0.8 + 0.2 * Math.sin(t * 47) : 1);
  const y = 2.1 + rattle, up = ease(at('two', 8.2, -1.2), at('breathe', 11.8, 0.6), t);
  const nose = (s: number): Vec3 => [x + Math.cos(turn) * 1.52 + Math.sin(turn) * s, y + 0.63, z - Math.sin(turn) * 1.52 + Math.cos(turn) * s];
  const follow = ease(0, stop + 1, t);
  const camera: CameraState = {
    target: mix3(mix3([1.4, 2.7, 3], [0.6, 2.75, -2.6], follow), [0.5, 3.1, -1.9], up),
    position: mix3(mix3([4.6, 3.4, -10.0], [4.3, 3.35, -7.4], smooth(0, dur, t)), [4.9, 6.1, -7.0], up), fov: 34,
  };
  return (
    <Shot camera={camera} look={blend(NIGHT, DAWN, 0.14)} set={MONOUN} exposure={1.3} vignette={0.42} bloom={0.6}>
      <SetModel set={MONOUN} state={{ ...GROVE, front: 90, thick: 0.74, dense: 0.55, gasSpeed: 0.05 }} />
      <CardMesh geometry={truck} position={[x, y, z]} rotation={[0, turn, 0]} fill={0.05} />
      {[0.33, -0.33].map((s) => <Beam key={s} from={nose(s)} turn={turn} length={7.5} radius={1.2} power={0.8 * lights} />)}
      <Lamps lamps={[0.33, -0.33].map((s): Lamp => ({ p: [nose(s)[0], nose(s)[1] - 0.1, nose(s)[2]], pool: 0, size: 0.075, power: lights, c: [7, 5.4, 3.4] }))} />
    </Shot>
  );
};

/** The road from above, marked like evidence. Each theory sends the same empty pulse. */
export const DocMonounRings: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const beats = [at('terrorism', 7.0), at('massacre', 8.8), at('chemical', 9.9)];
  const first = at('37', 1.3), p = glide(t, dur);
  const rings = Array.from({ length: 10 }, (_, i) => {
    const z = 11 - i * 2.9, on = first + 0.10 * i, beat = beats.filter((b) => t >= b).pop();
    return { x: roadX(z) + 2.4 * (rnd(i, 1) - 0.4), z, pulse: beat === undefined ? clamp01((t - on) / 1.6) : clamp01((t - beat) / 1.5), alpha: smooth(0, 0.15, t - on) };
  });
  const target: Vec3 = [0.4, 2, mix(-3, -1, p)];
  return (
    <Shot camera={{ target, position: orbit(target, mix(27, 22, p), mix(0.35, 0.12, p), mix(1.05, 0.98, p)), fov: 38, roll: mix(0.05, 0, p) }} look={blend(DAWN, STARK, 0.5)} set={MONOUN} exposure={1.02} vignette={0.46} bloom={0.34}>
      <SetModel set={MONOUN} state={{ ...GROVE, rings }} />
      <CardMesh geometry={truck} position={[roadX(-2.4) + 0.1, 2.1, -2.4]} rotation={[0, Math.PI / 2, 0]} />
    </Shot>
  );
};

/** A stoppered bottle comes up out of the dark. At the surface the lid lets go. */
export const DocBottle: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const surface = at('surface', 6.4), pop = at('popped', 7.5), age = t - pop;
  const speed = 1 - smooth(surface - 1.2, surface + 0.2, t);
  const light = ease(1.5, surface, t), fizz = smooth(pop - 0.1, pop + 1.6, t);
  // Suspended specks stream down past the climbing bottle
  const travel = t < surface - 1.2 ? 3.2 * t : 3.2 * (surface - 1.2) + 2.2 * smooth(surface - 1.2, surface + 0.2, t);
  const dots: Dot[] = [];
  for (let i = 0; i < 420; i++) {
    const y = ((((rnd(i, 1) * 12 - travel * (0.75 + 0.5 * rnd(i, 2))) % 12) + 12) % 12) - 6, x = (rnd(i, 3) - 0.5) * 16, z = -5.5 * rnd(i, 4) - 0.9;
    dots.push({ p: [x, y, z], r: 0.010 + 0.022 * Math.pow(rnd(i, 5), 3), v: [0, 0.07 * speed, 0], c: [0.75, 0.82, 0.9], a: (0.18 + 0.3 * rnd(i, 6)) * (0.4 + 0.6 * light) * (1 - 0.8 * smooth(surface, surface + 1, t)) });
  }
  // Gas inside: a few clinging bubbles, then the whole bottle
  loop(520, 1.15, t, pop - 0.05, 1e9, (id, u) => {
    const a = rnd(id, 1) * 6.28, r = Math.sqrt(rnd(id, 2)) * mix(0.62, 0.2, smooth(0.62, 0.95, u)), y = mix(-1.4, 1.62, u);
    dots.push({ p: [Math.cos(a) * r, y, Math.sin(a) * r], r: 0.018 + 0.035 * rnd(id, 5) * (0.5 + u), c: [1, 0.99, 0.97], a: 0.9 * smooth(0, 0.08, u), bubble: true });
  });
  for (let i = 0; i < 26; i++) dots.push({ p: [0.66 * Math.cos(i * 2.4), -1.2 + 2.0 * rnd(i, 3), 0.66 * Math.sin(i * 2.4)], r: 0.016 + 0.02 * rnd(i, 4), c: [1, 1, 1], a: 0.7 * (1 - fizz), bubble: true });
  const puffs: Puff[] = [];
  if (age > 0) {
    loop(150, 1.5, t, pop, pop + 3.2, (id, u) => {
      const a = rnd(id, 1) * 6.28, s = 0.12 + 0.85 * u * rnd(id, 2), h = 1.75 + (1.5 + 1.0 * rnd(id, 3)) * (1 - Math.pow(1 - u, 2)) * Math.exp(-0.25 * age) - 0.7 * u * u;
      puffs.push({ p: [Math.cos(a) * s, h, Math.sin(a) * s], size: mix(0.12, 0.62, u), rot: a + u, tile: Math.floor(rnd(id, 8) * 16), a: 0.5 * smooth(0, 0.08, u) * (1 - smooth(0.4, 1, u)), c: [0.97, 0.97, 0.97] });
    });
    loop(260, 0.9, t, pop, pop + 1.6, (id, u) => {
      const a = rnd(id, 11) * 6.28, v = 0.4 + 1.5 * rnd(id, 12), h = 1.1 + 1.6 * rnd(id, 13);
      dots.push({ p: [Math.cos(a) * v * u * 0.8, 1.7 + h * 4 * u * (1 - u) * 0.8, Math.sin(a) * v * u * 0.8], r: 0.012 + 0.02 * rnd(id, 14), v: [0, h * (1 - 2 * u) * 0.12, 0], c: [1, 1, 1], a: 0.9 * (1 - smooth(0.8, 1, u)) });
    });
  }
  const ly = age <= 0 ? 0 : 3.6 * age - 2.4 * age * age, tilt = age <= 0 ? 0 : 5.2 * age;
  const p = glide(t, dur);
  const target: Vec3 = [0, mix(-0.35, 0.35, smooth(surface, pop + 1, t)), 0];
  const look: Look = { ...blend(NIGHT, SECTION, 0.25 + 0.75 * light), haze: 0.02 };
  const air = smooth(surface - 0.5, surface + 0.3, t);
  look.back = { ...look.back, top: look.back.top.clone().lerp(DAWN.back.bot, 0.35 * air), bot: look.back.bot.clone().lerp(DAWN.back.top, 0.8 * air), glow: look.back.glow.clone().lerp(DAWN.back.bot, 0.7 * light).multiplyScalar(0.3 + 0.35 * light), band: mix(1.25, 0.62, light) };
  return (
    <Shot camera={{ target, position: orbit(target, mix(9.4, 8.9, p), mix(-0.25, 0.22, p), 0.06), fov: 34 }} look={look} set={STUDIO} exposure={1.25} vignette={0.5} floor={0.2} bloom={0.45}>
      <CardMesh geometry={() => once('lid', () => new Card().drum(0, 0, 0, 0.34, 0.34, 0.20, INKS.crimson, 40).drum(0, 0.2, 0, 0.13, 0.1, 0.1, INKS.steel, 24).build())} position={[0.34 * Math.max(0, age) * 1.3, 1.62 + ly, 0.25 * Math.max(0, age)]} rotation={[0.35 * tilt, 0, -tilt]} fill={0.12} line={0.6} />
      <CardMesh geometry={() => once('cage', () => { const c = new Card(); for (const a of [0.5, 2.6, 4.7]) c.box(Math.cos(a) * 0.80, -1.55, Math.sin(a) * 0.80, 0.03, 2.5, 0.03, INKS.steel); return c.drum(0, -1.62, 0, 0.84, 0.84, 0.07, INKS.steel, 48).build(); })} fill={0.05} line={0.6} />
      <GlassBottle fizz={fizz} />
      <Puffs puffs={puffs} />
      <Dots dots={dots} minPx={0.8} />
    </Shot>
  );
};

/** Two crater lakes cut in half. Depths are to scale with each other; the distance is not. */
export const DocTwoLakes: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const move = at('and', 11.9, -0.6), q = ease(move, at('another', 13.8, 0.8), t), wide = ease(at('more', 14.7, -0.4), dur + 0.8, t);
  const target = mix3(mix3([PAIR.monoun.x, 0.5, 0], [PAIR.nyos.x, -0.6, 0], q), [-0.6, -0.9, 0], wide);
  const camera: CameraState = { target, position: orbit(target, mix(mix(16 - 0.12 * t, 21, q), 31, wide), mix(-0.20, 0.12, smooth(0, dur, t)), 0.13), fov: 34 };
  const xy = useProject(camera);
  return (
    <AbsoluteFill>
      <Shot camera={camera} look={SECTION} cut set={TWO_LAKES} exposure={1.1} vignette={0.42} bloom={0.42}>
        <SetModel set={TWO_LAKES} cut state={{ low: '#2C2824', high: '#9A9084', line: 1.1, linePx: 1.25, layer: { y: -0.55, co2: 0.9, methane: 0, bed: PAIR.nyos.bed } }} />
      </Shot>
      <MapLabel at={xy([PAIR.monoun.x, WATER_Y, 0])} text="Lake Monoun" note="1984" on={ease(0.6, 1.8, t)} rise={150} />
      <MapLabel at={xy([PAIR.nyos.x, WATER_Y, 0])} text="Lake Nyos" note={'60 miles north'} on={ease(at('another', 13.8, -0.4), at('another', 13.8, 0.8), t)} rise={150} />
    </AbsoluteFill>
  );
};

// ================================================================ chapter 2: the night
/** Dusk over a still blue lake. One lamp on the cliff. Then the surface shivers. */
export const DocNyosCalm: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const evening = at('evening', 10.2), rumble = at('rumbling', 18.1);
  const p = ease(-4, evening + 1.5, t), q = ease(evening, dur + 3, t);
  const kick = t > rumble ? smooth(0, 0.3, t - rumble) * 0.05 : 0, sh = (k: number) => kick * (Math.sin(t * 43 + k * 9) + 0.6 * Math.sin(t * 67 + k * 5));
  const house: Vec3 = [6.9, treadAt(6.9, 1.2), 1.2];
  const target = mix3(mix3([0.8, 1.2, 6], [0.4, 1.4, 0.4], p), [2.0, 1.7, -0.2], q);
  const position = mix3(mix3([6.5, 9.5, 27], [2.4, 9.8, 15.5], p), [-3.4, 7.4, 13.4], q);
  return (
    <Shot camera={{ target: [target[0] + sh(1), target[1] + sh(2), target[2]], position, fov: 38 }} look={blend(DAWN, NIGHT, 0.45 + 0.55 * ease(evening - 2, evening + 2.5, t))} exposure={mix(1.02, 1.12, ease(evening - 2, evening + 2.5, t))} vignette={0.42} bloom={0.42}>
      <NyosModel state={{ low: '#2F2C26', high: '#9A9084', line: 1.0, linePx: 1.25, red: 0, churn: 0.12 + 0.5 * smooth(rumble, rumble + 1.2, t), front: 0, thick: 0 }} />
      <Lanterns gain={1.1} lit={(_, i) => smooth(evening - 2 + 2.5 * rnd(i, 4), evening - 1.4 + 2.5 * rnd(i, 4), t)} />
      <Lamps lamps={[{ p: house, pool: 1.5, size: 0.10, power: ease(evening + 0.6, evening + 2.0, t) }]} />
      <CardMesh geometry={() => once('cliffHouse', () => new Card().hut({ x: 0, z: 0, turn: 0, w: 2.4, l: 3.4, h: 1.6 }, 0, 0).build())} position={[house[0] + 0.4, house[1], house[2] - 0.35]} rotation={[0, 0.75, 0]} scale={0.26} line={0.5} />
    </Shot>
  );
};

/** The gas tears loose: foam above three hundred feet, then a wave over one shore */
export const DocEruption: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const breach = at('tore', 5.3), full = at('300', 9.6, 0.7), wv = at('wave', 12.2, -0.1), drop = at('dropped', 18.3);
  const up = t - breach;
  const fade = 1 - 0.55 * smooth(wv + 1.5, dur, t);
  const height = up <= 0 ? 0 : (4.4 * (1 - Math.exp(-up * 2.4)) + 6.6 * ease(breach + 0.8, full, t)) * fade;
  const quake = 0.045 * (1 - smooth(1.6, 3.0, t)) + 0.17 * Math.exp(-Math.max(0, up) * 1.2) * (up > 0 ? 1 : 0) + 0.02 * smooth(0, 2, up) * fade + 0.08 * (t > wv + 0.6 ? Math.exp(-(t - wv - 0.6) * 1.4) : 0);
  const sh = (k: number) => quake * (Math.sin(t * 47 + k * 9.1) + 0.6 * Math.sin(t * 71 + k * 4.7));
  const a = ease(0.6, breach + 0.4, t), b = ease(breach - 0.2, full, t), c = ease(wv - 1.2, wv + 1.4, t), d = ease(drop - 2, dur + 2, t);
  const target = mix3(mix3(mix3(mix3([0, 1.2, 0], [0, -1.7, 0], a), [0, 4.4, 0], b), [4.4, 2.9, -1.2], c), [1.6, 2.2, 0], d);
  const radius = mix(mix(mix(mix(19, 17, a), 30, b), 19, c), 22, d);
  const pos = orbit(target, radius, mix(mix(mix(0.18, 0.02, a), -0.18, b), -0.34, c), mix(mix(0.24, 0.10, a), mix(0.07, 0.17, c), b));
  const w = wave(t - wv, 3.0);
  const billow: Puff[] = [...plume({ t: up, height, width: mix(0.8, 1.35, smooth(0, 6, up)), count: 700, white: mix(0.40, 0.46, smooth(0.5, 6, up)) }), ...surge(up - 0.7, smooth(0.7, 4, up), 150), ...w.puffs];
  return (
    <Shot camera={{ target: [target[0] + sh(1), target[1] + sh(2), target[2]], position: [pos[0] + sh(3) * 0.4, pos[1] + sh(4) * 0.4, pos[2]], fov: 36, roll: 0.10 * sh(5) }} look={blend(SECTION, NIGHT, 0.35)} cut exposure={1.12} vignette={0.42} bloom={0.44}>
      <NyosModel
        cut
        state={{
          low: '#2A2622', high: '#8F857A', line: 1.0, linePx: 1.25, gas: 0.95 - 0.55 * smooth(0.2, 9, up), burst: 0.72 * ease(breach - 1.0, breach + 0.35, t) + 0.28 * smooth(0.2, 5, up) - 0.7 * smooth(wv + 1.5, dur, t),
          waterRed: smooth(0, 4.5, up), heat: 0.8, red: smooth(0, 4.5, up), churn: mix(0.2, 1, smooth(breach - 1, breach, t)), swirl: 0.4 + 0.16 * t, boil: 0.8 * smooth(-0.3, 0.6, up) * fade,
        }}
      />
      <Puffs puffs={billow} />
      <Dots dots={[...spray(up + 0.2, height * 1.02, 1500), ...w.dots]} minPx={1.0} />
    </Shot>
  );
};

/** The column sinks into a white lake of gas, which finds the lowest point of the rim */
export const DocGasRiver: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const settle = at('heavier', 9.2), spill = at('poured', 12.6);
  const height = 6.8 * (1 - 0.94 * ease(1.5, settle + 1.6, t));
  const front = t < spill ? mix(2.6, 5.7, ease(1, spill, t)) : 5.7 + 14.5 * Math.pow(clamp01((t - spill) / (dur + 0.6 - spill)), 1.35);
  const p = ease(settle - 1.5, spill + 0.6, t), q = ease(spill, dur + 1.2, t);
  const [fx, fz] = onPath(PATHS.main, Math.max(6.5, front - 3));
  const target = mix3(mix3([0, 3.4, 0], [0.6, 1.8, 4], p), [fx, 0.4, fz], q);
  const position = mix3(mix3([-7.5, 9.2, 21], [-5.2, 9.4, 17.5], p), [6.0, 6.8, 22], q);
  return (
    <Shot camera={{ target, position, fov: 38 }} look={NIGHT} exposure={1.2} vignette={0.42} bloom={0.42}>
      <NyosModel state={{ low: '#2B2724', high: '#8A8177', line: 0.95, linePx: 1.2, red: 1, swirl: 1.6, churn: 0.5, front, thick: mix(0.5, 1.2, smooth(0, settle, t)), dense: mix(0.8, 1.9, smooth(0, settle, t)), gasSpeed: 0.55, sheen: 0.65 }} />
      <Lanterns gain={1.3} lit={(s, i) => 1 - smooth(s, s + 0.9 + 0.4 * rnd(i, 3), front)} />
      <Puffs puffs={[...plume({ t: t + 9, height, width: 1.3, count: 560, white: 0.66 }).map((q) => ({ ...q, c: q.c.map((v) => v * 1.5) as [number, number, number], a: q.a * smooth(0.5, 2.6, height) })), ...surge(t + 6, 0.7 * (1 - smooth(settle, spill + 1, t)), 130)]} />
      <Dots dots={spray(t + 9, height, Math.round(260 * smooth(2.4, 4.6, height)))} minPx={0.9} />
    </Shot>
  );
};

/** Nyos, Cha, Subum, Fang: each name, then its lamps */
export const DocVillages: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const names = ['Nyos', 'Cha', 'Subum', 'Fang'], when = [at('nyos', 0.3), at('cha', 1.5), at('subum', 3.0), at('fang', 4.4)];
  const s = [14.6, 19.6, 24.6, 29.4];
  const keys: [number, number][] = [[-1.2, 11.5], ...when.map((w, i): [number, number] => [w + 0.75, s[i]]), [at('sixteen', 10.0, 0.6), 47], [dur + 1, 52]];
  let front = keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t >= keys[i - 1][0]) front = mix(keys[i - 1][1], keys[i][1], clamp01((t - keys[i - 1][0]) / Math.max(0.05, keys[i][0] - keys[i - 1][0])));
  const p = ease(-2, when[3] + 1.5, t), q = ease(when[3] + 0.5, at('sixteen', 10.0, 1.8), t);
  const target = mix3(mix3([-2.8, -1.6, 17.5], [-0.4, -2.2, 23.5], p), [2.6, -2.6, 25], q);
  const position = mix3(mix3([9.5, 9.6, 27], [12, 10.6, 35], p), [15.5, 21, 50], q);
  const camera: CameraState = { target, position, fov: 38 };
  const xy = useProject(camera), v = villages();
  return (
    <AbsoluteFill>
      <Shot camera={camera} look={NIGHT} exposure={1.2} vignette={0.42} bloom={0.45}>
        <NyosModel state={{ low: '#2B2724', high: '#8A8177', line: 0.95, linePx: 1.2, red: 1, swirl: 1.6, front, thick: 1.3, dense: mix(1.8, 2.3, q), gasSpeed: 0.7, sheen: 0.6 - 0.5 * q }} />
        <Lanterns gain={1.4} lit={(h, i) => 1 - smooth(h - 0.1 + 0.4 * rnd(i, 3), h + 0.9 + 0.4 * rnd(i, 3), front)} />
      </Shot>
      {names.map((n, i) => (
        <MapLabel key={n} at={xy([v[i].x, treadAt(v[i].x, v[i].z) + 0.4, v[i].z])} text={n} on={ease(when[i] - 0.25, when[i] + 0.45, t) * (1 - ease(at('sixteen', 10.0, 0.5), at('sixteen', 10.0, 1.8), t))} rise={92} />
      ))}
    </AbsoluteFill>
  );
};

/** Undamaged houses, then the lake: blue going red */
export const DocUntouched: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const cut = at('but', 11.9, -0.35);
  if (t < cut) {
    const p = glide(t, cut), target = mix3([-3.4, 2.0, -7.5], [-3.8, 2.1, -10.5], p);
    return (
      <Shot camera={{ target, position: mix3([3.3, 3.3, -1.7], [2.2, 3.0, -4.6], p), fov: 36 }} look={blend(DAWN, STARK, 0.55)} set={SUBUM} exposure={1.05} vignette={0.44} bloom={0.32}>
        <SetModel set={SUBUM} state={{ ...VILLAGE, front: 120, thick: 0.2, dense: 0.35, gasSpeed: 0.02 }} />
      </Shot>
    );
  }
  const u = t - cut, d = dur - cut, turn = at('changed', 17.6, -0.9);
  const p = glide(u, d), red = 0.16 * smooth(at('overnight', 16.2, -0.4), turn, t) + 0.84 * ease(turn, dur + 0.4, t);
  return (
    <Shot camera={{ target: [0, 1.2, mix(1.2, 0.2, p)], position: mix3([-3.4, 7.2, 15.8], [-1.0, 13.2, 11.8], p), fov: 38 }} look={blend(DAWN, STARK, 0.4)} exposure={1.05} vignette={0.44} bloom={0.36}>
      <NyosModel state={{ low: '#2B2925', high: '#A79D90', line: 1.1, linePx: 1.3, red, churn: 0.5 * smooth(turn - 1, turn + 1, t), swirl: 0.3 + 0.9 * ease(turn - 2, dur + 3, t) + 0.03 * u }} />
    </Shot>
  );
};

// ================================================================ chapter 3: red
/** Kling's second visit: the lake he remembered, and the lake he found */
export const DocRedArrival: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const over = at('sampled', 8.8), red = at('now', 17.2, 0.05);
  const p = ease(-3, over + 1, t), q = ease(over, dur + 3, t);
  return (
    <Shot camera={{ target: mix3(mix3([1.4, 0.4, 12], [0.4, 1.2, 1.6], p), [0, 1.2, 0], q), position: mix3(mix3([7.5, 7.5, 37], [3.4, 6.6, 17.6], p), [0.8, 14.2, 9.5], q), fov: 40, roll: mix(0.03, -0.01, q) }} look={DAWN} exposure={mix(1.12, 1.02, q)} vignette={0.40} bloom={0.34}>
      <NyosModel state={{ low: '#34342B', high: '#B2A99B', line: 1.15, linePx: 1.3, red: ease(red - 0.25, red + 1.3, t), churn: 0.12 + 0.6 * smooth(red - 0.2, red + 0.6, t) * (1 - 0.6 * smooth(red + 0.8, dur, t)), swirl: 0.9 * ease(red - 0.6, dur + 1, t) + 0.03 * t }} />
    </Shot>
  );
};

/** Section: clear iron water below, rust above, once it meets the air */
export const DocRedIron: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const bring = at('bring', 6.4), rust = at('rusts', 9.0);
  const p = ease(0.4, at('airless', 2.7, 1), t), q = ease(bring, rust + 0.8, t), w = ease(at('message', 10.8, -0.6), dur + 1.5, t);
  const target = mix3(mix3(mix3([0, 1.0, 0], [0, -3.4, 0], p), [0, 0.9, 0], q), [0, -1.3, 0], w);
  const ry = ease(bring, rust + 2.6, t);
  return (
    <Shot camera={{ target, position: orbit(target, mix(mix(mix(17, 14, p), 14.5, q), 19.5, w), mix(0.22, -0.14, smooth(0, dur, t)), mix(mix(0.24, 0.06, p), 0.13, q)), fov: 35 }} look={SECTION} cut exposure={1.12} vignette={0.42} bloom={0.4}>
      <NyosModel cut state={{ low: '#2C2824', high: '#9A9084', line: 1.1, linePx: 1.25, gas: 0.28, heat: 0.5, waterRed: ry, red: ry, churn: 0.3 * ry, swirl: 0.8 + 0.05 * t }} />
      <Dots dots={risers(t, bring - 0.4, 0.75 * smooth(bring - 0.4, rust, t), 0, -4.4, 1.6, 2.1, 760)} minPx={1.2} />
    </Shot>
  );
};

/** From the crater down to the heat, and back up with the gas */
export const DocSeep: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const rises = at('rises', 4.6), lake = at('lake', 7.0), turn = at('cold', 11.0);
  const a = ease(-2.5, 2.6, t), b = ease(rises, lake + 0.8, t), c = ease(lake + 1, dur + 1.5, t);
  const target = mix3(mix3(mix3([0, -3, 0], [0, -13.0, 0], a), [0, -3.4, 0], b), [0, -1.6, 0], c);
  const gas = 0.05 + 0.42 * smooth(lake - 1, turn - 0.5, t) * (1 - 0.95 * ease(turn, dur, t));
  return (
    <Shot camera={{ target, position: orbit(target, mix(mix(27, 25, a), 20, b), mix(0.26, -0.12, smooth(0, dur, t)), mix(0.16, 0.08, a)), fov: 35 }} look={SECTION} cut exposure={1.10} vignette={0.40} bloom={0.42}>
      <NyosModel cut state={{ low: '#2C2824', high: '#9A9084', line: 1.1, linePx: 1.25, gas, heat: mix(0.8, 1.1, a), clear: 0.4 * ease(turn, dur, t) }} />
      <Dots dots={[...leak(t, -10, 0.85, -5.42 + gas * 2.9), ...risers(t, turn + 0.2, 0.55, 0, -4.8, 1.6, 4.2, 700)]} minPx={1.5} />
    </Shot>
  );
};

/** The loaded layer builds under the weight of the lake, inside the outline of a bottle */
export const DocPressure: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const collect = at('collects', 5.1), held = at('held', 8.2), soda = at('bottle', 11.7), cap = at('cap', 15.2);
  const w = ease(held, soda + 1, t);
  const target = mix3([0, -3.4, 0], [0, -1.6, 0], w);
  const camera: CameraState = { target, position: orbit(target, mix(17 - 0.1 * t, 27.5, w), mix(0.16, 0, w), mix(0.09, 0.05, w)), fov: 35 };
  const gas = 0.04 + 0.94 * smooth(collect - 1.2, held + 0.8, t);
  const xy = useProject(camera), P = (x: number, y: number) => xy([x, y, 0.1]).map((v) => v.toFixed(1)).join(',');
  // Drawn bottle: base on the lake bed, neck above the water
  const side = (s: number) => `L ${P(s * 5.5, -5.0)} L ${P(s * 5.5, 0.9)} C ${P(s * 5.5, 2.9)} ${P(s * 1.3, 2.7)} ${P(s * 1.25, 4.4)} L ${P(s * 1.25, 5.3)}`;
  const base = `M ${P(0, -5.75)}`;
  const capPath = `M ${P(-1.5, 5.35)} L ${P(1.5, 5.35)} L ${P(1.5, 6.1)} L ${P(-1.5, 6.1)} Z`;
  return (
    <AbsoluteFill>
      <Shot camera={camera} look={SECTION} cut exposure={1.10} vignette={0.40} bloom={0.42}>
        <NyosModel cut state={{ low: '#2C2824', high: '#9A9084', line: mix(1.1, 0.6, w), linePx: 1.25, gas, heat: 0.7 }} />
        <Dots dots={leak(t, -10, 0.9, -5.42 + gas * 2.9)} minPx={1.6} />
      </Shot>
      {[1, -1].map((s) => <Drawn key={s} d={`${base} L ${P(s * 4.9, -5.75)} Q ${P(s * 5.5, -5.75)} ${P(s * 5.5, -5.0)} ${side(s)}`} draw={ease(soda - 0.2, soda + 1.9, t)} width={4} />)}
      <Drawn d={capPath} draw={ease(cap - 0.7, cap + 0.2, t)} tone="#DC2626" width={6} />
    </AbsoluteFill>
  );
};

/** Two suspects, no verdict, then the chain reaction that needs neither */
export const DocTrigger: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const slide = at('landslide', 2.4), rain = at('rain', 4.1), nobody = at('nobody', 6.6), lift = at('lift', 8.4), bub = at('bubbles', 11.5), whole = at('whole', 16.6);
  const a = ease(slide + 0.6, rain, t), b = ease(nobody, lift + 0.5, t), c = ease(whole - 1.2, dur + 1, t);
  const target = mix3(mix3(mix3([-3.2, 1.2, -0.6], [3.0, 1.4, -0.4], a), [0, -2.6, 0], b), [0, -0.6, 0], c);
  const camera: CameraState = { target, position: orbit(target, mix(mix(15 + 1.1 * (1 - ease(-1.2, rain, t)), 14.5, b), 21, c), mix(mix(0.32, -0.30, a), 0.02, b), mix(0.20, 0.07, b)), fov: 35 };
  const rainOn = smooth(rain - 0.8, rain, t) * (1 - smooth(nobody - 0.3, nobody + 1.2, t));
  const drops: Dot[] = [];
  if (rainOn > 0) loop(900, 0.9, t, -10, 1e9, (id, u) => {
    const x = 1.2 + 6.2 * rnd(id, 1), z = -0.2 - 5 * rnd(id, 2), g = Math.hypot(x, z) < 5 ? WATER_Y : treadAt(x, z);
    drops.push({ p: [x + 0.5 * (1 - u), mix(g + 7.5, g, u), z], r: 0.010, v: [-0.05, -0.55, 0], c: [0.8, 0.86, 0.92], a: 0.55 * rainOn });
  });
  // Cooled water slides down one wall
  if (rainOn > 0) loop(260, 2.4, t, rain + 0.2, 1e9, (id, u) => {
    drops.push({ p: [4.55 - 0.9 * u * u + 0.3 * rnd(id, 1), mix(1.5, -3.4, u), 0.1], r: 0.02 + 0.02 * rnd(id, 2), v: [0, -0.16, 0], c: [0.55, 0.75, 1.0], a: 0.6 * rainOn * smooth(0, 0.1, u) * (1 - smooth(0.7, 1, u)) });
  });
  const chain = smooth(bub - 0.2, whole + 0.8, t);
  return (
    <Shot camera={camera} look={SECTION} cut exposure={1.10} vignette={0.42} bloom={0.42}>
      <NyosModel cut state={{ low: '#2C2824', high: '#9A9084', line: 1.1, linePx: 1.25, gas: 0.92, heat: 0.7, burst: 0.62 * ease(whole - 0.6, dur + 0.6, t), churn: 0.15 + 0.7 * smooth(whole - 0.5, dur, t) }} />
      <Rockslide emerge t={t - slide + 0.35 > 0 && t < nobody + 1 ? t - slide + 0.35 : 0} />
      <Dots dots={[...drops, ...risers(t, lift + 0.2, 0.10 + 0.9 * chain, 0, -3.2, mix(-1.2, 1.6, smooth(bub, whole, t)), mix(0.35, 1.7, chain), 1100)]} minPx={1.4} />
    </Shot>
  );
};

/** Red above, and the layer filling again below */
export const DocRefill: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const build = at('building', 6.8), p = glide(t, dur), target = mix3([0, -0.2, 0], [0, -3.2, 0], ease(0.3, at('deep', 3.8, 0.6), t));
  const gas = 0.40 + 0.30 * smooth(build - 0.8, dur + 1, t);
  return (
    <Shot camera={{ target, position: orbit(target, mix(20, 15.5, p), mix(-0.16, 0.10, p), 0.10), fov: 35 }} look={SECTION} cut exposure={1.12} vignette={0.42} bloom={0.42}>
      <NyosModel cut state={{ low: '#2C2824', high: '#9A9084', line: 1.1, linePx: 1.25, gas, heat: 0.95, waterRed: 0.86, red: 1, swirl: 1.3 + 0.03 * t }} />
      <Dots dots={leak(t, -10, 0.95, -5.42 + gas * 2.9)} minPx={1.6} />
    </Shot>
  );
};

// ================================================================ chapter 4: the pipe
/** One pipe, one push from a pump, and the lake does the rest */
export const DocPipe: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const show = at('pipe', 4.3), lower = at('lower', 5.6), bottom = at('bottom', 6.4, 1.1), pump = at('pump', 8.7), climb = at('climbs', 13.9), out = at('comes', 15.0), drag = at('drags', 16.9);
  const down = 0.02 + 0.10 * ease(show - 1.2, show, t) + 0.88 * ease(lower - 0.2, bottom, t);
  const h = t < out ? 0 : 1.3 * (1 - Math.exp(-(t - out) * 3)) + 4.3 * ease(out + 0.4, drag + 1.8, t);
  const a = ease(lower - 0.4, bottom + 0.2, t), b = ease(climb - 0.6, drag + 0.6, t);
  const target = mix3(mix3([0, 3.4, 0], [0, -2.8, 0], a), [0, 2.0, 0], b);
  const camera: CameraState = { target, position: orbit(target, mix(mix(19, 17, a), 25, b), mix(0.30, -0.16, smooth(0, dur, t)), mix(0.18, 0.08, a)), fov: 36 };
  const flow = 0.35 * smooth(pump, pump + 0.8, t) + 0.65 * smooth(climb - 0.4, out, t);
  return (
    <Shot camera={camera} look={blend(SECTION, DAWN, 0.12)} cut exposure={1.08} vignette={0.40} bloom={0.4}>
      <NyosModel cut state={{ low: '#2E2B25', high: '#A2988B', line: 1.1, linePx: 1.25, gas: 0.92, waterRed: 0, red: 0, churn: 0.12, pipes: [0, t < show - 1.2 ? 0 : down, 0], pipeFlow: flow, heat: 0.65 }} />
      <Puffs puffs={fountainMist(0, 0.16, t - out, h, 2)} />
      <Dots dots={fountain(0, 0.16, t - out, h, 2, 2000)} minPx={0.9} />
    </Shot>
  );
};

/** Three fountains lose their height as the pressure leaves the lake */
export const DocFountains: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const two = at('two', 0.2), shrink = at('fountains', 5.9), ten = at('ten', 11.0, 0.2), left = at('leaving', 16.0);
  const start = [two - 0.1, -8, two + 0.5];
  const hi = 5.2, k = ease(shrink, ten, t);
  const jets: Dot[] = [], mist: Puff[] = [];
  [-2.35, 0, 2.35].forEach((x, i) => {
    const h = mix(hi * (1 - Math.exp(-Math.max(0, t - start[i]) * 1.6)), 0.38, k);
    jets.push(...fountain(x, -0.2, t - start[i], h, i + 1, Math.round(mix(1500, 500, k))));
    mist.push(...fountainMist(x, -0.2, t - start[i], h, i + 1));
  });
  const p = glide(t, dur), low = ease(shrink, ten + 1, t);
  const target = mix3([0.2, 3.3, 0], [0, 1.9, 0], low);
  return (
    <Shot camera={{ target, position: orbit(target, mix(mix(24, 20, p), 14.5, low), mix(-0.22, 0.20, p), mix(0.30, 0.24, low)), fov: 38 }} look={DAWN} exposure={1.06} vignette={0.38} bloom={0.32}>
      <NyosModel state={{ low: '#34362C', high: '#B5AB9D', line: 1.2, linePx: 1.25, red: 0, churn: 0.12 * (1 - 0.6 * smooth(ten, left, t)), pipes: [1, 1, 1] }} />
      <Puffs puffs={mist} />
      <Dots dots={jets} minPx={0.9} />
    </Shot>
  );
};

// ================================================================ chapter 5: Kivu
/** On Kivu's own open water, north of Idjwi */
const SPECK: Vec3 = [1.6, WATER_Y + 0.04, -3.2];
const NYOS_KM: [number, number] = [1.9, 1.2];
/** Lake Nyos as a card model at the scale of the Kivu set: 1 unit = 2 km */
const speck = () =>
  once('speck', () => {
    const c = new Card(), [a, b] = [NYOS_KM[0] / 4, NYOS_KM[1] / 4];
    const ring = (r0: number, r1: number, y: number, h: number, ink: [number, number, number]) => {
      const n = 72, P = (i: number, r: number, Y: number): Vec3 => [Math.cos((i / n) * 6.28319) * a * r, Y, -Math.sin((i / n) * 6.28319) * b * r];
      for (let i = 0; i < n; i++) {
        c.tri(P(i, r1, y + h), P(i + 1, r1, y + h), P(i + 1, r0, y + h), ink).tri(P(i, r1, y + h), P(i + 1, r0, y + h), P(i, r0, y + h), ink);
        c.tri(P(i, r1, y), P(i + 1, r1, y), P(i + 1, r1, y + h), ink).tri(P(i, r1, y), P(i + 1, r1, y + h), P(i, r1, y + h), ink);
        if (r0 > 0) c.tri(P(i + 1, r0, y), P(i, r0, y), P(i, r0, y + h), ink).tri(P(i + 1, r0, y), P(i, r0, y + h), P(i + 1, r0, y + h), ink);
      }
    };
    const lake: [number, number, number] = [0.02, 0.085, 0.2];
    ring(0, 1.0, 0, 0.05, lake);
    ring(1.0, 1.75, 0, 0.09, INKS.paint);
    ring(1.0, 1.52, 0.09, 0.05, INKS.plaster);
    ring(1.04, 1.32, 0.14, 0.05, INKS.bone);
    return c.build();
  });
const RIFT = { low: '#2E2C25', high: '#A2988A', line: 1.0, linePx: 1.2 };
/** Nyos fills the frame, then shrinks to a speck beside the real shoreline of Lake Kivu */
export const NyosKivuScale: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const kivu = at('lake#2', 5.2), fifty = at('fifty', 9.3), deep = at('more', 11.4);
  const p = ease(at('and', 2.0, -0.2), kivu + 1.4, t), q = ease(deep - 0.8, dur + 1.2, t);
  const near: Vec3 = [SPECK[0], SPECK[1], SPECK[2]], wide: Vec3 = [-10.5, 0, 14.6];
  // Exponential pull-back keeps the apparent speed even
  const r = 2.3 * Math.pow(1 - 0.02 * t, 2) * Math.pow(100 / 2.3, p), k = clamp01((r - 2.2) / (100 - 2.2));
  const target = mix3(mix3(near, wide, k), [-10.5, 0, 14.2], q);
  const camera: CameraState = { target, position: orbit(target, mix(r, 94, q), mix(mix(0.35, 0.02, p), -0.08, q), mix(mix(0.72, 1.16, p), 1.02, q)), fov: 36 };
  const xy = useProject(camera);
  const len = ease(fifty - 0.4, fifty + 1.4, t);
  const a = xy([-29.5, 1.6, kivuXZ(0, 54.5)[1]]), b = xy([-29.5, 1.6, kivuXZ(0, -44)[1]]), mid = xy([-29.5, 1.6, 8]);
  return (
    <AbsoluteFill>
      <Shot camera={camera} look={{ ...DAWN, haze: 0.006 }} set={KIVU} exposure={0.92} vignette={0.40} bloom={0.32}>
        <SetModel set={KIVU} state={RIFT} />
        <CardMesh geometry={speck} position={SPECK} line={0} />
      </Shot>
      <MapLabel at={xy([SPECK[0], SPECK[1] + 0.2, SPECK[2]])} text="Lake Nyos" note="About 1.2 miles long" on={ease(0.5, 1.4, t)} rise={mix(230, 74, p)} />
      <Drawn d={`M ${a[0] - 14},${a[1]} L ${a[0] + 14},${a[1]} M ${a.join(',')} L ${b.join(',')} M ${b[0] - 14},${b[1]} L ${b[0] + 14},${b[1]}`} draw={len} width={3} />
      <div style={{ position: 'absolute', right: `calc(100% - ${mid[0] - 40}px)`, top: mid[1] - 60, textAlign: 'right', whiteSpace: 'nowrap', opacity: ease(kivu - 0.1, kivu + 0.9, t), fontFamily: '"Inter", "Helvetica Neue", sans-serif', color: '#F1EADD', textShadow: '0 0 3px rgba(12,10,9,1), 0 1px 5px rgba(12,10,9,1), 0 0 16px rgba(12,10,9,0.95)' }}>
        <div style={{ fontWeight: 600, fontSize: 46, lineHeight: 1.1 }}>Lake Kivu</div>
        <div style={{ fontWeight: 500, fontSize: 28, lineHeight: 1.2, marginTop: 6, opacity: len }}>About 55<br />miles long</div>
      </div>
    </AbsoluteFill>
  );
};

const METHANE = '#F59E0B';
/** The northern basin in section: carbon dioxide first, then the methane dissolved in the same deep water */
export const NyosKivuGas: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const co2 = at('carbon', 3.7), ch4 = at('methane', 10.0), p = glide(t, dur);
  const target = mix3([1.5, 0.6, 0], [2.0, -1.4, 0], ease(-1, co2 + 1, t));
  const camera: CameraState = { target, position: orbit(target, mix(33, 25, p), mix(0.24, -0.10, p), mix(0.26, 0.13, ease(-1, co2 + 1, t))), fov: 36 };
  const xy = useProject(camera);
  const y = mix(KIVU_BED, WATER_Y, 0.46);
  const a = smooth(0.4, co2 + 0.4, t), b = smooth(at('60', 8.4), ch4 + 0.6, t);
  return (
    <AbsoluteFill>
      <Shot camera={camera} look={SECTION} cut set={KIVU} exposure={1.15} vignette={0.40} bloom={0.5}>
        <SetModel set={KIVU} cut state={{ ...RIFT, line: 1.1, layer: { y, co2: a, methane: b, bed: KIVU_BED } }} />
      </Shot>
      <MapLabel at={xy([-2.2, y - 1.2, 0.05])} text="Carbon dioxide" note="300 cubic kilometres" on={ease(co2 - 0.3, co2 + 0.7, t)} rise={mix(190, 210, p)} />
      <MapLabel at={xy([6.0, y - 1.7, 0.05])} text="Methane" note="60 cubic kilometres" on={ease(ch4 - 0.3, ch4 + 0.7, t)} rise={mix(230, 250, p)} tone={METHANE} />
    </AbsoluteFill>
  );
};

/** From the crater of Nyiragongo, under Goma, to where the 2021 intrusion stopped below the lake */
const DIKE: Vec3[] = [[KIVU_PLACES.nyiragongo[0], 0, KIVU_PLACES.nyiragongo[1]], [9.5, 0, -11.6], [KIVU_PLACES.goma[0] + 0.1, 0, KIVU_PLACES.goma[1]], [7.9, 0, -3.4]];
const dikeAt = (u: number): Vec3 => {
  const k = clamp01(u) * (DIKE.length - 1), i = Math.min(DIKE.length - 2, Math.floor(k)), [x, , z] = mix3(DIKE[i], DIKE[i + 1], k - i);
  return [x + 0.12 * Math.sin(z * 1.9), Math.max(WATER_Y, groundOf(KIVU, x, z)) + 0.04, z];
};
/** Is it about to explode? A gauge that stops halfway, then the push from outside that worries people */
export const NyosKivuRisk: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const { width: w, height: h } = useVideoConfig();
  const at = useSpoken();
  const cut = at('what', 18.3, -0.25);
  const night = t >= cut, u = t - cut, y = mix(KIVU_BED, WATER_Y, 0.46);
  const p = night ? glide(u, dur - cut) : glide(t, cut);
  const target: Vec3 = night ? mix3([9.0, 2.6, -11.6], [8.6, 2.6, -12.0], p) : mix3([4.6, -1.0, 0], [6.0, -1.9, 0], p);
  const camera: CameraState = night
    ? { target, position: mix3([-3.0, 13.5, 14.5], [4.6, 17.5, 13.5], p), fov: 38 }
    : { target, position: orbit(target, mix(31, 25, p), mix(-0.26, 0.10, p), mix(0.20, 0.11, p)), fov: 36 };
  const xy = useProject(camera);
  if (!night) {
    const say = at('measurable', 9.1), half = at('halfway', 15.3), no = at('no', 4.8);
    const gx = w * (w > h ? 0.745 : 0.64), top = h * 0.265, bottom = h * 0.74, frame = ease(no - 0.6, no + 0.8, t), fill = 0.5 * ease(at('worst', 12.6, -0.3), half + 0.4, t);
    const Y = (k: number) => mix(bottom, top, k);
    const note = (yy: number, on: number, title: string, sub: string, tone: string) => (
      <div style={{ position: 'absolute', left: gx + 44, top: yy - 22, opacity: on, whiteSpace: 'nowrap', fontFamily: '"Inter", "Helvetica Neue", sans-serif', color: '#F1EADD', textShadow: '0 0 3px rgba(12,10,9,1), 0 1px 5px rgba(12,10,9,1), 0 0 16px rgba(12,10,9,0.95)' }}>
        <div style={{ fontWeight: 600, fontSize: 34, lineHeight: 1.1, color: tone }}>{title}</div>
        <div style={{ fontWeight: 500, fontSize: 26, lineHeight: 1.35 }}>{sub}</div>
      </div>
    );
    return (
      <AbsoluteFill>
        <Shot camera={camera} look={SECTION} cut set={KIVU} exposure={1.10} vignette={0.44} bloom={0.45}>
          <SetModel set={KIVU} cut state={{ ...RIFT, line: 1.1, layer: { y, co2: 0.95, methane: 0.75, bed: KIVU_BED } }} />
        </Shot>
        <MapLabel at={xy([-1.6, y - 1.3, 0.05])} text="No measurable rise" note="45 years of data" on={ease(say - 0.3, say + 0.7, t)} rise={210} />
        <Drawn d={`M ${gx},${bottom} L ${gx},${top}`} draw={frame} width={3} opacity={0.75} />
        <Drawn d={`M ${gx - 26},${bottom} L ${gx + 26},${bottom}`} draw={frame} width={3} />
        <Drawn d={`M ${gx - 34},${top} L ${gx + 34},${top}`} draw={ease(no, no + 0.8, t)} width={7} tone="#EF4444" />
        <Drawn d={`M ${gx},${bottom} L ${gx},${Y(Math.max(fill, 0.001))}`} draw={fill > 0 ? 1 : 0} width={15} tone={METHANE} />
        {note(top, ease(no + 0.2, no + 1.1, t), 'The lake erupts', 'by itself', '#F87171')}
        {note(Y(fill), ease(half - 0.6, half + 0.4, t), 'Kivu today', 'at its worst depth', METHANE)}
      </AbsoluteFill>
    );
  }
  const magma = at('magma', 24.6), ran = at('ran', 26.8), goma = at('goma', 28.5), stop = at('stopped', 29.6);
  const run = 0.66 * ease(ran - 0.3, goma + 0.3, t) + 0.34 * ease(goma - 0.1, stop + 1.5, t);
  const crater = 0.35 * smooth(0, 1.6, u) + 0.65 * smooth(at('violent', 19.9, -0.4), magma + 0.4, t), flick = 0.92 + 0.08 * Math.sin(t * 5.1) * Math.sin(t * 2.3 + 1);
  const lamps: Lamp[] = [...SHORE_LIGHTS()], N = 170;
  for (let i = 0; i <= N * run && run > 0.002; i++) {
    const q = i / N, head = smooth(0.12, 0, run - q) * (1 - 0.6 * ease(stop + 1.2, dur, t));
    lamps.push({ p: dikeAt(q), pool: 0.40 + 0.45 * head, size: 0.085 + 0.07 * head, power: (0.36 + 0.4 * head) * flick, c: [6, 0.75 + 0.9 * head, 0.12] });
  }
  const c = dikeAt(0);
  lamps.push({ p: [c[0], c[1] + 0.25, c[2]], pool: 1.7, size: 0.34, power: crater * flick, c: [6, 1.0, 0.18] });
  const [gX, gZ] = KIVU_PLACES.goma;
  return (
    <AbsoluteFill>
      <Shot camera={camera} look={NIGHT} set={KIVU} exposure={1.7} vignette={0.44} bloom={0.6}>
        <SetModel set={KIVU} state={{ ...RIFT, low: '#2B2724', high: '#8A8177', line: 0.9 }} />
        <Lamps cap={420} lamps={lamps} />
      </Shot>
      <MapLabel at={xy([c[0], c[1] + 0.3, c[2]])} text="Nyiragongo" note="Erupted May 2021" on={ease(magma - 0.3, magma + 0.6, t)} rise={64} />
      <MapLabel at={xy([gX + 0.9, groundOf(KIVU, gX + 0.9, gZ - 0.5) + 0.05, gZ - 0.5])} text="Goma" note="Magma passes underneath" on={ease(goma - 0.6, goma + 0.3, t)} rise={120} />
    </AbsoluteFill>
  );
};

const barge = () => once('barge', () => new Card().barge().build());
const risersGeo = () =>
  once('wattPipes', () => {
    const c = new Card();
    for (let i = 0; i < 4; i++) c.drum(-2.4 + i * 1.25, -6.4, 0.2, 0.075, 0.075, 7.9, INKS.bone, 18).drum(-2.4 + i * 1.25, -6.62, 0.2, 0.12, 0.16, 0.24, INKS.steel, 20);
    return c.build();
  });
/** A floating plant draws up the deep water, takes the methane, and keeps an eye on the rest */
export const NyosKivuWatt: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const drawn = at('drawn', 6.0), burn = at('burned', 10.3), mon = at('monitoring', 13.2);
  const a = ease(drawn - 1.6, drawn + 2.2, t), b = ease(burn - 1.6, burn + 1.2, t), c = ease(mon - 0.6, dur + 1, t);
  const target = mix3(mix3(mix3([-0.2, 2.9, 0], [-0.2, -2.2, 0], a), [0.2, 1.6, 0], b), [1.4, -1.9, 0], c);
  const camera: CameraState = { target, position: orbit(target, mix(mix(mix(14.5, 16, a), 15.5, b), 21, c), mix(0.42, -0.24, smooth(0, dur, t)), mix(mix(0.20, 0.06, a), mix(0.15, 0.07, c), b)), fov: 35 };
  const y = -2.4, dots: Dot[] = [];
  for (let i = 0; i < 4; i++) loop(46, 2.2, t, drawn - 0.3 + 0.2 * i, 1e9, (id, u) => dots.push({ p: [-2.4 + i * 1.25 + 0.05 * Math.sin(id), mix(-6.4, 1.4, u), 0.32], r: 0.035 + 0.02 * rnd(id, 3), v: [0, 0.10, 0], c: u > 0.45 ? [2.4, 1.05, 0.25] : [1.6, 0.35, 0.2], a: 0.95 * smooth(0, 0.1, u) * (1 - smooth(0.9, 1, u)) }));
  // Sensor line: one slow pulse after another
  const sx = 5.6, probe = mix(1.2, -4.2, ease(mon - 0.6, mon + 2.4, t));
  for (let k = 0; k < 60; k++) {
    const yy = 1.5 - k * 0.14;
    if (yy < probe) break;
    dots.push({ p: [sx, yy, 0.2], r: 0.034, c: [1.2, 1.15, 1.05], a: 0.95 * smooth(mon - 0.6, mon, t) });
  }
  const beat = Math.pow(Math.max(0, Math.cos(((t - mon) % 1.9) * 2.1)), 6);
  if (t > mon - 0.2) dots.push({ p: [sx, probe, 0.25], r: 0.10, c: [3, 0.55, 0.45], a: 1 }, { p: [sx, probe, 0.25], r: 0.5 + 0.5 * beat, c: [1.4, 0.2, 0.15], a: 0.22 + 0.4 * beat });
  const power = ease(burn - 0.5, burn + 1, t);
  return (
    <Shot camera={camera} look={blend(SECTION, DAWN, 0.30)} cut set={WATT} exposure={1.10} vignette={0.42} bloom={0.48}>
      <SetModel set={WATT} cut state={{ low: '#2E2C25', high: '#9A9082', line: 1.0, linePx: 1.2, layer: { y, co2: 0.85, methane: 0.75, bed: WATT_BED } }} />
      <CardMesh geometry={barge} fill={0.05} />
      <CardMesh geometry={risersGeo} fill={0.10} line={0} />
      <Dots dots={dots} minPx={1.2} />
      <Lamps lamps={[[2.0, 2.42, 1.07], [2.9, 2.42, 1.07], [-3.6, 2.5, 1.55], [3.7, 2.5, 1.55], [2.6, 5.8, -0.9]].map((p): Lamp => ({ p: p as Vec3, pool: 0, size: 0.07, power: 0.9 * power }))} />
    </Shot>
  );
};

// ================================================================ closing
const bike = () =>
  once('bike', () => {
    const c = new Card();
    for (const X of [0.36, -0.36]) {
      const tyre: [number, number][] = Array.from({ length: 28 }, (_, i) => [X + 0.17 * Math.cos((i / 28) * 6.283), 0.17 + 0.17 * Math.sin((i / 28) * 6.283)]);
      c.profile(tyre, 0, 0.06, INKS.tyre, 0.015).profile(tyre.map(([a, b]) => [mix(X, a, 0.72), mix(0.17, b, 0.72)]), 0, 0.07, INKS.steel, 0.01);
    }
    c.profile([[-0.42, 0.34], [-0.2, 0.2], [0.14, 0.16], [0.24, 0.3], [0.33, 0.5], [0.2, 0.52], [0.06, 0.46], [-0.38, 0.45]], 0, 0.13, INKS.crimson, 0.02);
    return c.box(0.3, 0.52, 0, 0.04, 0.05, 0.40, INKS.dark).box(0.36, 0.4, 0, 0.07, 0.09, 0.1, INKS.steel).box(-0.18, 0.455, 0, 0.42, 0.05, 0.13, INKS.dark).build();
  });
/** A single headlight through the valley at nine in the morning */
export const DocClosingRoad: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const go = at('got', 3.0), on = smooth(go - 0.3, go + 0.4, t), p = glide(t, dur);
  // Away up the lane, between houses with closed doors, until the light is only a point
  const u = clamp01((t - go) / (dur + 1.5 - go)), z = -3.5 - 27 * (0.35 * u * u + 0.65 * u), x = lane(z), y = groundOf(SUBUM, x, z);
  const k = 1 - 0.55 * u;
  return (
    <Shot camera={{ target: mix3([0.2, 1.7, -7], [0.4, 1.9, -13], p), position: mix3([-1.2, 5.6, 16], [-0.4, 7.4, 15], p), fov: 34 }} look={{ ...blend(DAWN, STARK, 0.55), haze: 0.021 }} set={SUBUM} exposure={0.86} vignette={0.5} bloom={0.5}>
      <SetModel set={SUBUM} state={{ ...VILLAGE, front: 120, thick: 0.42, dense: 0.5, gasSpeed: 0.03 }} />
      <Beam from={[x, y + 0.45, z - 0.5]} turn={Math.PI / 2} length={6} radius={0.9} power={0.34 * on * k} />
      <Lamps lamps={[{ p: [x, y, z - 2.6], pool: 2.2, size: 0, power: 0.9 * on }, { p: [x, y + 0.24, z + 0.45], pool: 0.7, size: 0.075, power: 0.9 * on, c: [7, 0.6, 0.4] }]} />
      <CardMesh geometry={bike} position={[x, y, z]} rotation={[0, Math.PI / 2, 0]} fill={0.02} line={0.5} />
    </Shot>
  );
};

/** Lights along the real shoreline of Lake Kivu */
const SHORE_LIGHTS = (): Lamp[] =>
  once('shoreLights', () => {
    const out: Lamp[] = [], pts = outline.shore;
    for (let i = 0; i < 150; i++) {
      const j = Math.floor(rnd(i, 1) * (pts.length - 1)), u = rnd(i, 2);
      const [x0, z0] = kivuXZ(mix(pts[j][0], pts[j + 1][0], u), mix(pts[j][1], pts[j + 1][1], u));
      const x = x0 * (1.03 + 0.05 * rnd(i, 3)) + 0.1, z = z0 + (z0 < 0 ? -0.5 : 0) * rnd(i, 4), y = groundOf(KIVU, x, z);
      if (y > WATER_Y) out.push({ p: [x, y, z], pool: 0.35, size: 0.035 + 0.03 * rnd(i, 5), power: 0.7 + 0.3 * rnd(i, 6) });
    }
    // Goma, on the northern shore
    for (let i = 0; i < 46; i++) {
      const x = KIVU_PLACES.goma[0] + 2.6 * (rnd(i, 11) - 0.5), z = KIVU_PLACES.goma[1] - 1.6 * rnd(i, 12), y = groundOf(KIVU, x, z);
      if (y > WATER_Y) out.push({ p: [x, y, z], pool: 0.3, size: 0.04, power: 0.9 });
    }
    return out;
  });
/** Nyos, calm and blue again. Then Kivu at night, and one steady signal. */
export const DocClosingLake: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const at = useSpoken();
  const cut = at('kivu', 20.8, -0.55);
  if (t < cut) {
    const p = glide(t, cut), target = mix3([0, 1.3, 0.4], [0.6, 0.4, 5.5], p);
    return (
      <Shot camera={{ target, position: mix3([-1.6, 7.0, 13.5], [4.6, 14.5, 27], p), fov: 38 }} look={DAWN} exposure={1.06} vignette={0.42} bloom={0.32}>
        <NyosModel state={{ low: '#34362C', high: '#B5AB9D', line: 1.15, linePx: 1.25, red: 0, churn: 0.05, front: 80, thick: 0.12, dense: 0.3, gasSpeed: 0.02 }} />
      </Shot>
    );
  }
  const u = t - cut, p = glide(u, dur - cut), [bx, bz] = KIVU_PLACES.karongi;
  const buoy: Vec3 = [bx - 4.4, WATER_Y, bz - 1.5], target = mix3([2.5, 0.6, 5], [1.0, 0.4, 7], p);
  const ping = (u / 2.1) % 1, fade = 1 - ease(dur - 1.6, dur - 0.2, t);
  return (
    <Shot camera={{ target, position: mix3([-9, 17, 38], [-12, 27, 50], p), fov: 38 }} look={NIGHT} set={KIVU} exposure={1.5 * fade + 0.0001} vignette={0.46} bloom={0.55}>
      <SetModel set={KIVU} state={{ ...RIFT, low: '#2B2724', high: '#8A8177', line: 0.9, rings: [{ x: buoy[0], z: buoy[2], pulse: ping, alpha: 0 }] }} />
      <Lamps cap={220} lamps={[...SHORE_LIGHTS(), { p: buoy, pool: 0.6 + 3.2 * ping, size: 0, power: 0.9 * (1 - ping), c: [4, 0.5, 0.4] }, { p: buoy, pool: 0, size: 0.17, power: 0.7 + 0.3 * Math.pow(1 - ping, 3), c: [6, 0.9, 0.7] }]} />
    </Shot>
  );
};
