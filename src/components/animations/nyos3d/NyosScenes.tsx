import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { orbit } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { CUES } from './cues';
import { Dots, fountain, fountainMist, Lanterns, leak, plume, Puffs, spray, surge } from './Fx';
import type { Dot, Puff } from './Fx';
import { NyosModel, PIPES, Rockslide, slabAt } from './NyosModel';
import { blend, DAWN, NIGHT, NyosStage, SECTION, STARK } from './NyosStage';
import { clamp01, houses, mix, onPath, PATHS, rnd, smooth, villages, WATER_Y } from './terrain';

export interface NyosSceneProps {
  sceneFrames: number;
}
const useClock = (sceneFrames: number): { t: number; dur: number } => {
  const { fps } = useVideoConfig();
  return { t: useCurrentFrame() / fps, dur: sceneFrames / fps };
};
/** Eased 0..1 between two times */
const ease = (a: number, b: number, t: number): number => {
  const x = clamp01((t - a) / (b - a));
  return x * x * x * (x * (x * 6 - 15) + 10);
};
const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** 1. Bright dawn relief from above. Lanterns go out one by one while mist settles into the contours. */
export const Nyos3DHookSilence: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const c = CUES.silence;
  const p = t / dur;
  const target: Vec3 = [mix(1.6, 2.2, p), -2.6, mix(28.6, 26.4, p)];
  const camera: CameraState = { target, position: orbit(target, mix(33, 25.5, ease(-3, dur + 3, t)), mix(0.24, -0.02, p), mix(1.06, 0.92, p)), fov: 36, roll: mix(0.05, 0, p) };
  const n = houses().length;
  return (
    <NyosStage camera={camera} look={DAWN} exposure={1.5} vignette={0.26} floor={0.45} bloom={0.30}>
      <NyosModel state={{ low: '#35372C', high: '#B9B0A2', line: 1.25, linePx: 1.25, front: 80, thick: mix(0.10, 0.95, smooth(0.2, c.mistFull, t)), dense: mix(0.30, 0.95, smooth(0.2, c.mistFull, t)), gasSpeed: 0.05 }} />
      <Lanterns
        gain={1.25}
        lit={(_, i) => {
          const order = ((i * 47) % n) / n;
          const off = mix(c.lampsFrom, c.lampsTo, Math.pow(order, 0.85));
          // A last flutter, then dark
          const f = t > off - 0.35 && t < off ? 0.45 + 0.55 * Math.abs(Math.sin(t * 40 + i)) : 1;
          return f * (1 - smooth(off, off + 0.16, t));
        }}
      />
    </NyosStage>
  );
};

/** 2. Hard light, dead lamps, no smoke. Survey rings mark each village as the toll is read. */
export const Nyos3DUnmarkedMystery: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const c = CUES.toll;
  const p = ease(-2.5, dur + 2.5, t);
  const target: Vec3 = mix3([-1.2, -2.2, 19], [3.6, -2.8, 30], p);
  const camera: CameraState = { target, position: orbit(target, mix(19, 25, p), mix(-0.95, 0.62, p), mix(0.62, 0.80, p)), fov: 40, roll: mix(-0.035, 0.02, p) };
  const order = [1, 6, 2, 7, 0, 3, 8, 4, 9, 5];
  const rings = villages().map((v, i) => {
    const at = c.heartbeat + order.indexOf(i) * c.ringEvery;
    const age = t - at;
    return { x: v.x, z: v.z, pulse: age > 0 ? (age / 1.55) % 1 : 0, alpha: smooth(0, 0.12, age) };
  });
  return (
    <NyosStage camera={camera} look={STARK} exposure={1.2} vignette={0.5} floor={0.55} bloom={0.42}>
      <NyosModel state={{ low: '#2C2926', high: '#A39A8E', line: 1.05, linePx: 1.2, rings, front: 80, thick: 0.10, dense: 0.30, gasSpeed: 0.02 }} />
    </NyosStage>
  );
};

/** 3. Over the rim to a calm blue lake, which turns inside out into iron red. */
export const Nyos3DBloodRedLake: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const c = CUES.redLake;
  const p = ease(-0.6, 5.2, t);
  const q = smooth(4.2, dur + 1.5, t);
  const camera: CameraState = {
    target: mix3([0.4, 2.4, 3.2], [0, 1.2, 0.1], p),
    position: mix3(mix3([3.4, 5.0, 15.5], [1.2, 13.4, 11.2], p), [-0.6, 14.4, 7.4], q),
    fov: mix(46, 43, p), roll: mix(0.06, -0.03, p),
  };
  const red = mix(0.30 * smooth(c.stir, c.turn, t), 1, ease(c.turn - 0.35, c.red, t));
  return (
    <NyosStage camera={camera} look={blend(DAWN, STARK, 0.35)} exposure={1.02} vignette={0.42} floor={0.45} bloom={0.36}>
      <NyosModel
        state={{
          low: '#2B2925', high: '#A79D90', line: 1.15, linePx: 1.35, red,
          churn: smooth(c.stir - 0.6, c.turn + 0.4, t) * (1 - 0.45 * smooth(c.red, dur, t)),
          swirl: 1.5 * ease(c.stir - 1.2, dur + 2, t) + 0.05 * t,
        }}
      />
    </NyosStage>
  );
};

/** 4. Half section, from the still surface down to the magma and back up to the loaded layer. */
export const Nyos3DSodaPressure: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const c = CUES.soda;
  const a = ease(0.6, 3.4, t), b = ease(4.6, 7.2, t), d = ease(7.6, 10.2, t);
  const target: Vec3 = mix3(mix3(mix3([0, 1.6, 0], [0, -4.4, 0], a), [0, -12.2, 0], b), [0, -2.9, 0], d);
  const radius = mix(mix(mix(24, 31, a), 25, b), mix(21.5, 18.5, smooth(9, dur, t)), d);
  const camera: CameraState = { target, position: orbit(target, radius, mix(0.30, -0.16, ease(0, dur, t)), mix(mix(0.34, 0.10, a), 0.07, d)), fov: 35 };
  const gas = 0.08 + 0.92 * smooth(c.hiss + 0.4, c.trapped + 0.8, t);
  const squeeze = smooth(c.trapped, c.bottle, t);
  const top = -5.42 + gas * 2.9;
  return (
    <NyosStage camera={camera} look={SECTION} cut exposure={1.08} vignette={0.40} floor={0.5} bloom={0.42}>
      <NyosModel cut state={{ low: '#2C2824', high: '#9A9084', line: 1.1, linePx: 1.25, gas: gas - 0.05 * squeeze, heat: mix(0.55, 1.1, smooth(3.6, c.magma + 0.6, t)) }} />
      <Dots dots={leak(t, c.hiss, mix(0.55, 1, smooth(c.hiss, c.magma, t)), top)} minPx={1.6} />
    </NyosStage>
  );
};

/** 5. The wall slips, the layer lets go, and the lake goes up. */
export const Nyos3DLimnicEruption: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const c = CUES.eruption;
  const up = t - c.breach;
  // Violent first jet, a held breath of growth, then the full tower on the words
  const height = up <= 0 ? 0 : 4.6 * (1 - Math.exp(-up * 2.6)) + 2.0 * smooth(1.2, 5.5, up) + 5.4 * ease(c.tower - 2.2, c.full, t);
  const quake = 0.10 * Math.exp(-Math.max(0, t - c.slide) * 1.1) * (t > c.slide ? 1 : 0) + 0.20 * Math.exp(-Math.max(0, up) * 1.3) * (up > 0 ? 1 : 0) + 0.035 * smooth(c.tower - 1.5, c.full, t);
  const sh = (k: number) => quake * (Math.sin(t * 47 + k * 9.1) + 0.6 * Math.sin(t * 71 + k * 4.7));
  const a = ease(c.breach - 0.5, c.breach + 1.9, t), b = ease(c.breach + 0.6, c.full, t);
  const target = mix3(mix3([-3.1, 0.6, -0.4], [0, 0.6, 0], a), [0, 3.9, 0], b);
  const radius = mix(mix(15.5, 25, a), 37, b);
  const pos = orbit(target, radius, mix(mix(0.42, 0.20, a), -0.16, b), mix(mix(0.26, 0.10, a), 0.07, b));
  const camera: CameraState = { target: [target[0] + sh(1), target[1] + sh(2), target[2]], position: [pos[0] + sh(3) * 0.4, pos[1] + sh(4) * 0.4, pos[2]], fov: 37, roll: 0.12 * sh(5) };

  const splashes: Dot[] = [];
  for (let i = 0; i < 70; i++) {
    const s = slabAt(i, 0), age = t - c.slide - s.hit;
    if (age < 0 || age > 1.3) continue;
    const at = slabAt(i, s.hit).p;
    for (let k = 0; k < 14; k++) {
      const id = i * 40 + k, an = rnd(id, 1) * 6.28, sp = 0.35 + 1.0 * rnd(id, 2), vy = 1.8 + 2.6 * rnd(id, 3);
      const y = WATER_Y + vy * age - 3.4 * age * age;
      if (y < WATER_Y) continue;
      splashes.push({ p: [at[0] + 0.5 + Math.cos(an) * sp * age, y, Math.min(-0.05, at[2] + Math.sin(an) * sp * age)], r: 0.02 + 0.035 * rnd(id, 4), v: [0, (vy - 6.8 * age) * 0.03, 0], c: [1, 0.98, 0.95], a: 0.9 * (1 - age / 1.3) });
    }
  }
  const billow: Puff[] = [...plume({ t: up, height, width: mix(0.8, 1.45, smooth(0, 7.5, up)), count: 720, white: mix(0.40, 0.44, smooth(0.5, 6, up)) }), ...surge(up - 0.7, smooth(0.7, 4, up), 170)];
  return (
    <NyosStage camera={camera} look={blend(SECTION, NIGHT, 0.25)} cut exposure={1.08} vignette={0.42} floor={0.45} bloom={0.42}>
      <NyosModel
        cut
        state={{
          low: '#2A2622', high: '#8F857A', line: 1.0, linePx: 1.25, gas: 0.95 - 0.55 * smooth(0.2, 8, up) + 0.10 * smooth(c.impact, c.breach, t),
          burst: 0.72 * ease(c.impact - 0.15, c.breach + 0.35, t) + 0.28 * smooth(0.2, 5, up), waterRed: smooth(0, 3.2, up), heat: 0.8,
          red: smooth(0, 3.2, up), churn: smooth(c.slide, c.breach, t), swirl: 0.4 + 0.2 * t, boil: 0.8 * smooth(-0.3, 0.6, up),
        }}
      />
      <Rockslide t={t - c.slide} />
      <Puffs puffs={billow} />
      <Dots dots={[...splashes, ...spray(t - c.splash + 0.45, height * 1.02, 1700)]} minPx={1.0} />
    </NyosStage>
  );
};

/** 6. Fog like mercury: over the lip, down the terraces, village after village. */
export const Nyos3DInvisibleRiver: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const c = CUES.river;
  const u = clamp01((t - c.spill + 0.3) / (c.end - c.spill));
  // Slow spill, then it races
  const front = 5.6 + 48 * (0.30 * u + 0.70 * u * u * (1.6 - 0.6 * u));
  const lead = mix(8.5, 5.5, smooth(c.spill, c.race + 1, t));
  const near = smooth(8, 24, front);
  // Aim at the body of the wave, just behind its head
  const [fx, fz] = onPath(PATHS.main, Math.min(front, 34) - mix(4, 2, near));
  const [cx, cz] = onPath(PATHS.main, Math.min(front, 34) + lead);
  const wide = ease(c.silent - 1.4, dur + 0.6, t);
  const target = mix3([fx, mix(1.3, -2.0, smooth(8, 20, front)), fz + mix(0, 0.6, near)], [3.4, -2.4, 24.5], wide);
  // Over the lip first, clear of the ridges, then dropping in front of the wave
  const position = mix3(mix3([2.6, 8.6, 18.4], [mix(cx, fx, 0.35) + 2.4, 5.6, cz + 5.2], near), [9, 23, 50], wide);
  const camera: CameraState = { target, position, fov: mix(46, 38, wide), roll: mix(-0.04, 0.02, wide) };
  return (
    <NyosStage camera={camera} look={NIGHT} exposure={1.3} vignette={0.42} floor={0.5} bloom={0.45}>
      <NyosModel state={{ low: '#2B2724', high: '#8A8177', line: 0.95, linePx: 1.2, red: 1, swirl: 1.6, front, thick: mix(1.15, 1.4, wide), dense: mix(1.7, 2.4, wide), gasSpeed: 0.8, sheen: 1 - 0.9 * wide }} />
      <Lanterns gain={1.35} lit={(s, i) => 1 - smooth(s - 0.1 + 0.4 * rnd(i, 3), s + 0.9 + 0.4 * rnd(i, 3), front)} />
    </NyosStage>
  );
};

/** 7. Three pipes, three fountains, and a lake that turns back to blue. */
export const Nyos3DDegassingFountains: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const c = CUES.fountains;
  const wide = t >= c.wide;
  const start = [c.jet, c.jet + 0.75, c.jet + 1.4];
  const h = start.map((s) => (t < s ? 0 : 1.7 * (1 - Math.exp(-(t - s) * 3)) + 3.7 * ease(c.tall - 1.4, c.full, t)));
  const clear = ease(c.clear - 1.2, c.calm + 0.2, t);
  const jets: Dot[] = [], mist: Puff[] = [];
  PIPES.forEach(([x, z], i) => {
    const zz = wide ? -0.2 : z;
    const hh = wide ? 5.4 : h[i];
    jets.push(...fountain(x, zz, t - start[i], hh, i + 1, 1400));
    mist.push(...fountainMist(x, zz, t - start[i], hh, i + 1));
  });
  if (wide) {
    const p = (t - c.wide) / (dur - c.wide);
    const target: Vec3 = [0.3, mix(3.2, 3.5, p), 0];
    const camera: CameraState = { target, position: orbit(target, mix(24, 28, p), mix(0.02, 0.15, p), mix(0.44, 0.38, p)), fov: 38 };
    return (
      <NyosStage camera={camera} look={DAWN} exposure={1.12} vignette={0.36} floor={0.5} bloom={0.32}>
        <NyosModel state={{ low: '#34362C', high: '#B5AB9D', line: 1.2, linePx: 1.25, red: 0, churn: 0.12, pipes: [1, 1, 1] }} />
        <Lanterns gain={1.1} lit={(_, i) => smooth(0.2 + 1.2 * rnd(i, 4), 0.7 + 1.2 * rnd(i, 4), t - c.wide)} />
        <Puffs puffs={mist} />
        <Dots dots={jets} minPx={0.9} />
      </NyosStage>
    );
  }
  const a = ease(0.2, c.bottom, t), b = ease(c.tall - 2.0, c.full, t), d = ease(c.clear, c.wide + 1, t);
  const target = mix3(mix3([0, 2.4, 0], [0, -1.9, 0], a), [0, 2.0, 0], b);
  const camera: CameraState = { target, position: orbit(target, mix(mix(mix(19, 22, a), 30, b), 27, d), mix(0.44, mix(-0.12, -0.26, d), ease(0, c.full, t)), mix(0.20, 0.09, a)), fov: 37 };
  // Pipes arrive one after another; the last one seats as the first jet fires
  const down = [0, 1, 2].map((i) => ease(-0.9 + i * 0.35, c.bottom - 0.7 + i * 0.35, t)) as [number, number, number];
  return (
    <NyosStage camera={camera} look={blend(SECTION, DAWN, 0.16 + 0.18 * clear)} cut exposure={1.06} vignette={0.38} floor={0.48} bloom={0.38}>
      <NyosModel
        cut
        state={{
          low: '#2E2B25', high: '#A2988B', line: 1.1, linePx: 1.25, gas: 0.95 * (1 - 0.97 * clear) * (1 - 0.18 * smooth(c.jet, c.clear, t)), clear, waterRed: 1 - clear,
          red: 1 - clear, churn: 0.15, swirl: 1.4, pipes: down, pipeFlow: smooth(c.jet - 0.3, c.jet + 0.6, t), heat: 0.65,
        }}
      />
      <Puffs puffs={mist} />
      <Dots dots={jets} minPx={0.9} />
    </NyosStage>
  );
};
