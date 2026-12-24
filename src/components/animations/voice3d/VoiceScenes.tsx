import React, { useMemo } from 'react';
import * as THREE from 'three';
import { clamp01, easeInOutCubic, easeInOutSine, easeOutCubic, lerp, orbit, range } from '../brain3d/Brain3DStage';
import type { CameraState } from '../brain3d/Brain3DStage';
import { makeRng } from '../brain3d/brainData';
import { ring, SceneProps, useClock } from '../cable3d/util';
import { CUES } from './cues';
import { CochleaMacro } from './CochleaMacro';
import { COCHLEA, EAR_HOLE, Head, MOUTH } from './HeadModel';
import { curveFrames } from './innerEar';
import type { Vec3 } from './meshing';
import { Phone } from './Phone';
import { BONE_SPEED, CORAL, lin, MINT, PEARL, THROAT } from './shaders';
import { VoiceStage } from './VoiceStage';
import { add, Bar, Bars, bezier, Dust, Glow, pathFrame, Ring, Rings, Strand, strandGeometry, voiceLevels } from './Waves';

const mix3 = (a: Vec3, b: Vec3, k: number): Vec3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const mixCam = (a: CameraState, b: CameraState, k: number): CameraState => ({
  position: mix3(a.position, b.position, k),
  target: mix3(a.target, b.target, k),
  fov: lerp(a.fov, b.fov, k),
  roll: lerp(a.roll ?? 0, b.roll ?? 0, k),
});
const cam = (target: Vec3, r: number, az: number, el: number, fov: number): CameraState => ({ target, position: orbit(target, r, az, el), fov });

const M = lin(MINT);
const A = lin(CORAL);

// ---------------------------------------------------------------- the air path, mouth to ear
export const AIR_PATH: [Vec3, Vec3, Vec3, Vec3] = [[0, -0.45, 1.12], [0.3, -0.6, 2.1], [1.95, -0.22, 1.3], [0.8, -0.01, -0.03]];
/** Ring size along the path: born at the lips, widest in open air, funnelled into the ear canal */
const airSize = (u: number) => 0.05 + 0.36 * Math.pow(Math.sin(Math.PI * Math.pow(u, 1.2)), 0.9) * (1 - 0.35 * u);

/** Rings travelling the air path. `travel` seconds from lips to eardrum, one ring every `every` s. */
export function airRings(t: number, start: number, travel: number, every: number, gain: number, thin = 1): Ring[] {
  const out: Ring[] = [];
  const newest = Math.floor((t - start) / every);
  for (let i = Math.max(0, newest - Math.ceil(travel / every)); i <= newest; i++) {
    const u = (t - start - i * every) / travel;
    if (u < 0 || u > 1) continue;
    const f = pathFrame(AIR_PATH, u);
    const major = i % 3 === 0 ? 1 : 0.62;
    out.push({
      c: f.p, u: f.u, v: f.v,
      r: airSize(u),
      th: 0.0095 * thin * (0.75 + 0.5 * major),
      color: M,
      gain: gain * major * Math.min(1, u * 9) * (0.75 + 0.9 * u * u),
      wobble: 0.003,
      phase: t * 6 + i,
    });
  }
  return out;
}

/** Concentric fronts spreading from the lips into the room, drawn as arcs in the plane of the profile */
export function mouthFronts(t: number, start: number, gain: number, speed = 0.95, every = 0.34, reach = 2.0): Ring[] {
  const out: Ring[] = [];
  const newest = Math.floor((t - start) / every);
  for (let i = Math.max(0, newest - Math.ceil(reach / speed / every)); i <= newest; i++) {
    const age = t - start - i * every;
    const r = 0.08 + age * speed;
    if (age < 0 || r > reach) continue;
    const g = gain * Math.min(1, age * 6) * Math.pow(1 - r / reach, 1.1) * (i % 2 ? 0.6 : 1);
    out.push({ c: MOUTH, r, th: 0.0105, color: M, phase: i, u: [0, 0, 1], v: [0, 1, 0], arc: [0, 1.15], gain: g });
  }
  return out;
}

/** Bass rings climbing from the larynx toward the inner ear, inside the head */
export function throatRings(t: number, starts: number[], gain: number): Ring[] {
  const top: Vec3 = [0.06, 0.32, 0.12];
  const out: Ring[] = [];
  starts.forEach((s, k) => {
    for (let i = 0; i < 5; i++) {
      const age = t - s - i * 0.24;
      const u = (age * BONE_SPEED) / 1.6;
      if (age < 0 || u > 1) continue;
      out.push({
        c: mix3(THROAT, top, u),
        u: [1, 0, 0], v: [0, 0.25, 0.968],
        r: 0.1 + 0.5 * Math.pow(u, 0.8),
        th: 0.022 * (1 - 0.1 * i),
        color: A,
        gain: gain * Math.min(1, u * 8) * Math.pow(1 - u, 0.7) * (1 - 0.14 * i),
        wobble: 0.006, phase: t * 3 + i + k,
      });
    }
  });
  return out;
}

/** Cameras and glass settings shared across cuts, so each scene starts exactly where the last one ended */
const CAM_AIR = cam([0.02, -0.04, 0.12], 5.6, 0.95, 0.05, 34);
const CAM_EAR = cam([0.42, -0.08, 0.2], 4.4, 1.12, 0.06, 34);
const GLASS = { skin: 1.1, bone: 0.85, boneOpacity: 0.55 };

const EarFlash: React.FC<{ level: number; color?: string }> = ({ level, color = MINT }) => (
  <Glow pos={[0.56, 0, 0]} size={0.9} color={color} gain={0.55 * level} />
);

// ---------------------------------------------------------------- 1. hook
const N_BARS = 25;
export const Voice3DHookWaveform: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const C = CUES.hook;
  const kick = ring(t, C.click, 5);
  const glitch = ring(t, C.glitch, 5.5);
  const thin = easeOutCubic(range(t, C.glitch, C.glitch + 0.28));
  const dive = easeInOutCubic(range(t, C.dive - 0.3, C.head + 0.55));
  const settle = easeInOutSine(range(t, C.head, dur));

  const levels = voiceLevels(N_BARS, t);
  const swell = 0.8 + 0.2 * easeOutCubic(range(t, C.click - 0.1, C.click + 0.2)) + 0.22 * kick;
  const rnd = makeRng(Math.floor(t * 15) + 3);
  const Z = 5.2;
  const part = easeInOutCubic(range(t, C.dive - 0.1, C.head));
  const bars: Bar[] = levels.map((l, i) => {
    const c = i - (N_BARS - 1) / 2;
    const j = glitch > 0.03 ? rnd() - 0.5 : 0;
    // Everything is lit from frame 0; the playhead brightens each bar as it passes
    const head = (t / 2.3) * N_BARS;
    const near = Math.exp(-Math.pow((i - head) / 1.6, 2));
    return {
      x: c * 0.0655 * (1 + 0.12 * part) + Math.sign(c || 1) * part * (0.5 + 0.035 * Math.abs(c)),
      h: (0.04 + 0.56 * l * swell) * lerp(1, 0.5 + 0.18 * Math.sin(i * 2.4), thin) * (1 + 0.12 * near),
      w: lerp(0.0215, 0.008, thin),
      played: 1,
      gain: (1.0 + 0.45 * near + 0.5 * kick) * lerp(1, 0.86, thin),
      dx: j * 0.09 * glitch,
      dy: (glitch > 0.03 ? rnd() - 0.5 : 0) * 0.16 * glitch,
      z: Z + 0.25 * Math.cos(c * 0.16),
    };
  });
  const ripple: Ring[] = [C.click, C.glitch].flatMap((s, k) =>
    [0, 0.09, 0.2].map((d, i) => {
      const age = t - s - d;
      return {
        c: [0, 0, Z] as Vec3, u: [1, 0, 0] as Vec3, v: [0, 1, 0] as Vec3,
        r: age > 0 ? 0.15 + age * 2.1 : 0, th: k ? 0.005 : 0.011, color: M,
        gain: age > 0 ? 0.9 * Math.exp(-age * 3.2) * (1 - 0.25 * i) : 0, wobble: k ? 0.02 : 0.004, phase: t * 9,
      };
    })
  );

  const a: CameraState = { position: [0.16 - 0.05 * t, 0.1, 9.4 - 0.2 * t], target: [0, 0.0, 4], fov: 34 };
  const b = cam([0.02, -0.04, 0.12], lerp(6.2, 5.6, settle), lerp(0.4, 0.95, settle), 0.05, 34);
  const shown = range(t, C.dive - 0.2, C.head);
  const reason = range(t, C.reason - 0.2, C.reason + 0.5);
  const rings = airRings(t, C.head, 1.9, 0.26, 0.85 * range(t, C.head, C.head + 0.5) * (1 - range(t, dur - 0.35, dur)));
  return (
    <VoiceStage
      camera={mixCam(a, b, dive)}
      split={0.055 * glitch}
      lens={{ focus: lerp(4.1, 5.3, dive), aperture: lerp(9, 3, dive) }}
      bloom={0.62}
      room={{ mint: lerp(0.05, 0.012, dive) + 0.05 * kick, mintPos: [0.5, 0.52] }}
    >
      <Bars bars={bars} fade={1 - range(t, C.head - 0.75, C.head - 0.1)} mirror />
      <Rings items={[...ripple, ...rings]} />
      {shown > 0 ? (
        <Head
          pose={{
            skin: GLASS.skin * shown, bone: GLASS.bone, boneOpacity: GLASS.boneOpacity * shown,
            air: [0.8 * reason, 0.7 * reason, 0.12 * shown], ear: [0.5 * reason, 0, 0.4 * shown], drum: 0.7 * reason,
          }}
        />
      ) : null}
      <Dust center={[0, 0, 3.5]} box={[6, 6, 9]} count={420} gain={0.55} />
    </VoiceStage>
  );
};

// ---------------------------------------------------------------- 2. air conduction
export const Voice3DAirConduction: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const C = CUES.air;
  const travel = C.drum - C.emit; // the first ring reaches the eardrum exactly on the click
  const hit = ring(t, C.drum, 2.2);
  const heard = range(t, C.drum, C.drum + 0.25);
  const pulse = heard * (0.55 + 0.45 * Math.pow(0.5 + 0.5 * Math.cos(((t - C.drum) / 0.42) * Math.PI * 2), 2));
  const push = easeInOutCubic(range(t, C.drum + 0.1, dur));
  const settle = easeInOutCubic(range(t, 0, 1.7));
  const tail = 1 - range(t, dur - 0.3, dur);
  const speak = ring(t, C.emit, 1.4) * 0.8 + 0.5 * range(t, C.emit, C.emit + 0.3);
  const wide = mixCam(CAM_AIR, cam([0.1, -0.12, 0.62], 7.5, 1.2, 0.07, 34), settle);
  return (
    <VoiceStage camera={mixCam(wide, CAM_EAR, push)} lens={{ focus: lerp(6.5, 3.7, push), aperture: 3 }} room={{ mint: 0.02 + 0.02 * hit, mintPos: [0.3, 0.52] }}>
      <Head
        pose={{
          ...GLASS,
          air: [0.9 * speak, 0.25 + 1.1 * pulse + hit, 0.16 * speak],
          ear: [1.1 * pulse, 0, 0.4], drum: Math.min(1.2, pulse + 0.6 * hit),
        }}
      />
      <EarFlash level={0.7 * pulse + 1.6 * hit} />
      <Rings items={[...airRings(t, C.emit, travel, 0.21, 1.1 * tail), ...mouthFronts(t, C.emit, 1.0 * tail)]} />
      <Dust center={[0.4, 0, 1]} box={[6, 6, 6]} count={420} gain={0.5} />
    </VoiceStage>
  );
};

// ---------------------------------------------------------------- 3. bone conduction
export const Voice3DBoneConduction: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const C = CUES.bone;
  const reach = Math.hypot(COCHLEA[0] - THROAT[0], COCHLEA[1] - THROAT[1], COCHLEA[2] - THROAT[2]) / BONE_SPEED;
  const ear = [C.surgeA, C.surgeB, C.bones + 0.2, C.skull].reduce((m, s) => Math.max(m, ring(t, s + reach, 1.1)), 0);
  const hum = 0.55 * range(t, C.surgeA + 0.6, C.surgeB) + 0.4 * range(t, C.bones, C.skull);
  const bones = range(t, C.bones - 0.2, C.skull);
  const final = easeInOutCubic(range(t, C.skull + 0.1, dur + 0.1));
  const open = easeInOutCubic(range(t, C.open, C.open + 1.9));
  const airUp = 0.35 * range(t, 1.6, 2.4) + 0.75 * ring(t, C.air, 0.55) + 0.25 * range(t, C.air, C.air + 0.4);

  const start = CAM_EAR;
  const inside = cam([0.05, -0.2, 0.12], 5.6, 1.3, 0.02, 34);
  const skullShot = cam([0.05, 0.06, 0.08], 4.9, 1.42, 0.08, 34);
  const earShot = cam([COCHLEA[0], COCHLEA[1] - 0.02, COCHLEA[2]], 1.0, 1.0, 0.12, 34);
  let camera = mixCam(start, inside, easeInOutCubic(range(t, 0.2, 3.6)));
  camera = mixCam(camera, skullShot, easeInOutSine(range(t, C.surgeB + 0.2, C.skull)));
  camera = mixCam(camera, earShot, final);

  return (
    <VoiceStage
      camera={camera}
      lens={{ focus: lerp(4.6, 1.0, final), aperture: lerp(3, 8, final) }}
      bloom={0.66}
      room={{ mint: 0.012, coral: 0.022 + 0.05 * ring(t, C.surgeA, 1.2) + 0.05 * ring(t, C.surgeB, 1.2) + 0.02 * bones, coralPos: [0.5, 0.42] }}
    >
      <Head
        pose={{
          skin: lerp(GLASS.skin, 0.8, open), boneOpacity: lerp(GLASS.boneOpacity, 0.86, open), bone: lerp(GLASS.bone, 0.7, open),
          cut: lerp(0.85, 0.02, open),
          surge: [C.surgeA, C.surgeB, hum, 1.15],
          air: [0.5 * airUp, 0.25 + 0.6 * airUp * (1 - final), 0.05],
          ear: [0.45 * airUp + 0.3 * final, 1.1 * ear + 0.7 * final, 0.4],
          drum: 0.35 * airUp,
        }}
      />
      <Glow pos={THROAT} size={1.5} color={CORAL} gain={0.5 * (ring(t, C.surgeA, 1.8) + ring(t, C.surgeB, 1.8) + 0.3 * bones)} />
      <Glow pos={COCHLEA} size={0.95} color={CORAL} gain={0.26 * ear * (1 - final)} />
      <Rings order={6} items={throatRings(t, [C.surgeA, C.surgeB, C.bones, C.bones + 1.2, C.skull + 0.3], 0.95 * (1 - 0.8 * final))} />
      <Rings items={airRings(t, 1.3, 2.2, 0.24, airUp * (1 - range(final, 0, 0.35)))} />
      <Dust center={[0.2, 0, 0.5]} box={[5, 5, 5]} count={420} gain={0.45} color="#f3d9c4" />
    </VoiceStage>
  );
};

// ---------------------------------------------------------------- 4. bass boost
export const Voice3DBassBoost: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  return <CochleaMacro t={t} dur={dur} />;
};

// ---------------------------------------------------------------- 5. recording strips the bass
const PHONE_POS: Vec3 = [0.98, -0.92, 1.95];
const PHONE_ROT: Vec3 = [-0.12, 0.86, 0.1];
export const Voice3DRecordingStrip: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const C = CUES.strip;
  const before = t < C.snap ? 1 : 0;
  const flash = ring(t, C.snap, 9);
  const ember = ring(t, C.snap, 2.6) * 0.16;
  const back = easeInOutCubic(range(t, C.snap + 0.2, C.phone + 0.5));
  const play = easeOutCubic(range(t, C.phone, C.phone + 0.35));
  const kick = ring(t, C.phone, 3);
  // Close on the phone, into the ringing ear, then round to a front portrait for the question
  const close = easeInOutCubic(range(t, C.close - 0.35, C.close + 0.55));
  const inside = easeInOutCubic(range(t, C.everyone - 0.35, C.everyone + 0.6));
  const front = easeInOutCubic(range(t, C.ask - 0.45, C.ask + 0.65));
  const drift = range(t, C.ask - 0.45, dur);
  const ask = range(t, C.ask, C.ask + 0.5);
  const hate = ring(t, C.hate, 3);
  const beat = 0.55 + 0.45 * Math.pow(0.5 + 0.5 * Math.sin(t * 9.5), 2);

  const start = cam(mix3(COCHLEA, [0.16, 0.0, 0.1], easeOutCubic(range(t, 0, C.snap))), lerp(0.95, 3.0, easeOutCubic(range(t, 0, C.snap + 0.1))), lerp(1.0, 1.2, range(t, 0, C.snap)), 0.08, 34);
  const pulled = cam([0.42, -0.36, 0.74], 7.9, 1.0, 0.05, 34);
  const onPhone = cam([0.98, -0.8, 1.98], lerp(3.3, 2.9, range(t, C.close, C.everyone)), lerp(1.0, 0.8, range(t, C.close - 0.35, C.everyone + 0.4)), 0.12, 34);
  const inEar = cam([0.55, -0.02, 0.08], lerp(2.9, 2.35, range(t, C.everyone, C.ask)), lerp(1.3, 1.05, range(t, C.everyone, C.ask)), 0.06, 34);
  const portrait = cam([0, -0.14, 0.1], lerp(6.9, 6.2, drift), lerp(0.24, -0.14, easeInOutSine(drift)), 0.03, 34);
  const shake: Vec3 = [0, 0.03 * flash * Math.sin(t * 90), 0.02 * flash * Math.cos(t * 77)];
  const c0 = mixCam(mixCam(mixCam(mixCam(start, pulled, back), onPhone, close), inEar, inside), portrait, front);
  const focus = lerp(lerp(lerp(lerp(2.6, 6.6, back), 3.0, close), 2.2, inside), 5.4, front);
  const sent = 1 - range(t, C.ask - 0.5, C.ask - 0.05); // the travelling wave fades as the camera leaves the ear

  // The thin wave leaves the speaker, bends past the cheek and reaches the ear
  const speaker: Vec3 = useMemo(() => {
    const p = new THREE.Vector3(0, 0.95 * 0.72, 0.05).applyEuler(new THREE.Euler(...PHONE_ROT)).add(new THREE.Vector3(...PHONE_POS));
    return [p.x, p.y, p.z];
  }, []);
  const path = useMemo<[Vec3, Vec3, Vec3, Vec3]>(() => [speaker, add(speaker, [0.12, 0.62, 0.05]), [1.5, 0.35, 0.85], EAR_HOLE], [speaker]);
  const wave = useMemo(() => strandGeometry(curveFrames((u) => bezier(path, u), 720, [0.6, 0, 0.8])), [path]);
  const reach = range(t, C.phone, C.phone + 0.9);
  const pulses: Ring[] = Array.from({ length: 9 }, (_, i) => {
    const every = 0.3;
    const age = ((t - C.phone) % every) + i * every;
    const u = age / 2.4;
    const alive = t - C.phone - age >= 0 && u < 1;
    const f = pathFrame(path, Math.min(0.999, u));
    return { c: f.p, u: f.u, v: f.v, r: 0.045 + 0.13 * Math.sin(Math.PI * u), th: 0.0042, color: M, gain: alive ? 0.75 * Math.min(1, u * 10) * (1 - 0.3 * u) : 0, phase: i, wobble: 0.01 };
  });
  const shards = useMemo(() => {
    const r = makeRng(77);
    return Array.from({ length: 34 }, () => ({ d: [r() - 0.5, r() - 0.35, r() - 0.5] as Vec3, s: 0.6 + r(), p: r() * 6 }));
  }, []);
  // Broken amber rings fly apart on the snap
  const debris: Ring[] = shards.map((s, i) => {
    const age = Math.max(0, t - C.snap);
    return {
      c: add([0.1, -0.1, 0.1], s.d, 1.3 + age * 2.6 * s.s),
      u: [Math.cos(s.p), Math.sin(s.p), 0], v: [0, 0.3, 0.95],
      r: 0.16 + 0.1 * s.s, th: 0.008 * Math.exp(-age * 3), color: A,
      gain: t >= C.snap ? 1.5 * Math.exp(-age * 5.5) : 0, arc: [s.p + age * 3, 0.55], phase: i,
    };
  });
  // The hook's voice note returns, thin, across the lips
  const N = 23;
  const grow = easeOutCubic(range(t, C.ask + 0.05, C.ask + 0.6));
  const note: Bar[] = voiceLevels(N, t).map((l, i) => {
    const c = i - (N - 1) / 2;
    const on = easeOutCubic(range(grow * 1.6 - Math.abs(c) / N, 0, 0.6));
    return { x: c * 0.062, h: (0.02 + (0.26 + 0.14 * hate) * l) * on, w: 0.0085, played: 1, gain: (1.05 + 0.7 * hate) * on, dy: -0.46, z: 1.75 - 0.35 * Math.pow(c / 11, 2) };
  });
  const echo: Ring[] = [0, 0.14, 0.3].map((d, i) => {
    const age = t - C.hate - d;
    return { c: [0, -0.1, -0.9], u: [1, 0, 0], v: [0, 1, 0], r: age > 0 ? 0.75 + age * 1.15 : 0, th: 0.011, color: M, gain: age > 0 ? 0.8 * Math.exp(-age * 1.7) * (1 - 0.25 * i) : 0, phase: i };
  });
  return (
    <VoiceStage
      camera={{ ...c0, target: add(c0.target, shake) }}
      lens={{ focus, aperture: lerp(3, 6, close * (1 - front)) }}
      bloom={0.62}
      split={0.02 * flash}
      room={{ mint: 0.014 + 0.02 * kick + 0.012 * front + 0.016 * hate, coral: 0.07 * before + 0.04 * ember, mintPos: [0.42, 0.46] }}
    >
      <Head
        pose={{
          skin: lerp(1, 1.12, back), boneOpacity: lerp(0.8, 0.46, back), bone: lerp(1, 0.7, back),
          surge: [-1.2, -0.35, 0.9 * before, before + 2.2 * flash * (1 - before) + ember],
          ear: [0.45 * before + (0.35 + 0.5 * beat) * range(t, C.phone + 0.9, C.phone + 1.4), 0.8 * before + 1.2 * flash * (1 - before), 0.35],
          air: [0.4 * before, 0.35 * before + 0.7 * beat * range(t, C.phone + 0.9, C.phone + 1.4), 0.05 + 0.05 * ask],
          drum: 0.5 * before + 0.5 * beat * range(t, C.phone + 0.9, C.phone + 1.4),
        }}
      />
      <Glow pos={COCHLEA} size={1} color={CORAL} gain={0.12 * before + 0.6 * flash} />
      <Rings items={[...throatRings(t + 3, [1.4, 2.6], 0.25 * before), ...debris]} order={6} />
      <Rings items={pulses.map((p) => ({ ...p, gain: p.gain * sent }))} />
      <Rings items={echo} order={0} />
      {grow > 0 ? <Bars bars={note} /> : null}
      {back > 0.02 && front < 0.5 ? (
        <Phone position={add(PHONE_POS, [0, -1.6 * (1 - easeOutCubic(range(t, C.snap + 0.5, C.phone - 0.35))) - 2.4 * range(t, C.everyone + 0.7, C.ask - 0.6), 0])} rotation={PHONE_ROT} scale={0.72} play={play} level={play * beat} progress={range(t, C.phone, dur - 0.4)} />
      ) : null}
      <Glow pos={speaker} size={0.7} color={MINT} gain={(0.3 * play * beat + 0.7 * kick) * (1 - 0.6 * close) * (1 - range(t, C.everyone + 0.4, C.everyone + 0.9))} order={21} />
      <Strand
        geometry={wave}
        look={{ color: M, core: lin(PEARL), gain: 1.25 * play * sent, amp: 0.052, freq: 22, speed: 4.5, radius: 0.0078, harmonic: [0.35, 1.7], twist: Math.PI / 2, taper: [0.06, 0.12], reveal: [-0.1, 1.1 * reach] }}
      />
      <Dust center={[0.5, 0, 1]} box={[7, 7, 7]} count={420} gain={clamp01(0.5)} />
    </VoiceStage>
  );
};
