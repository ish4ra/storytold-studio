import React from 'react';
import { easeInOutSine, easeOutCubic, lerp, orbit, range } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { Glows, MarineSnow } from './CableParts';
import { CableStage } from './CableStage';
import { CUES } from './cues';
import { CableCutaway, CutawayPose, LayerId, LayerPose, LAYERS, PITCH, RADII } from './Cutaway';
import { lin } from './shaders';
import { ring, SceneProps, shake, slamTo, useClock } from './util';

/** Seated position of every front lip: a clean staircase from jacket to bare glass */
export const SEATS: Record<LayerId, number> = { gel: 1.85, copper: 1.15, poly: 0.3, steel: -0.6, jacket: -1.5 };
const C = CUES.layers;
const HITS: Record<LayerId, number> = { gel: C.gel, copper: C.copper, poly: C.insulation, steel: C.steel, jacket: C.jacket };
const LEAD: Record<LayerId, number> = { gel: 1.05, copper: 1.05, poly: 1.05, steel: 1.2, jacket: 0.95 };
const SPOKEN: Partial<Record<LayerId, number>> = { gel: C.spoken.gel, copper: C.spoken.copper, poly: C.spoken.insulation, steel: C.spoken.steel };
const TINT: Record<LayerId, string> = { gel: '#06B6D4', copper: '#ff9a4d', poly: '#8fe6f7', steel: '#c9f3ff', jacket: '#F97316' };
const OUTER: Record<LayerId, number> = { gel: RADII.gel[0], copper: RADII.copper[0], poly: RADII.poly[0], steel: RADII.steel[0] + RADII.steel[1], jacket: RADII.jacket[0] };
const TRAVEL = 8.5;

/** Camera keys: [time, target x, radius, azimuth, elevation, roll]. The frame widens as the cable grows. */
const KEYS: [number, number, number, number, number, number][] = [
  [0, 1.9, 2.7, 0.3, 0.24, 0.62],
  [1.8, 1.5, 3.7, 0.5, 0.28, 0.56],
  [3.1, 1.0, 5.0, 0.64, 0.32, 0.5],
  [4.4, 0.45, 6.8, 0.76, 0.35, 0.46],
  [5.8, 0.0, 8.6, 0.84, 0.36, 0.42],
  [7.2, -0.15, 9.7, 0.9, 0.34, 0.42],
  [9.1, 0.1, 8.9, 1.04, 0.29, 0.38],
  [11.6, 0.2, 8.1, 1.2, 0.22, 0.34],
];
function keyed(t: number): number[] {
  let i = 0;
  while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) i++;
  // Catmull-Rom so the move never stops at a key
  const P = (k: number) => KEYS[Math.min(KEYS.length - 1, Math.max(0, k))];
  const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
  const u = Math.min(1, Math.max(0, (t - b[0]) / (c[0] - b[0])));
  return b.slice(1).map((_, k) => {
    const [p0, p1, p2, p3] = [a[k + 1], b[k + 1], c[k + 1], d[k + 1]];
    return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u * u * u);
  });
}

export const Cable3DLayersAsmr: React.FC<SceneProps> = ({ sceneFrames }) => {
  const { t } = useClock(sceneFrames);
  const turn = 0.16 * t;
  const pose = {} as CutawayPose;
  let jolt = 0;
  for (const l of LAYERS) {
    const hit = HITS[l];
    const go = slamTo(t, hit, LEAD[l], l === 'steel' ? 1.5 : 1.7);
    // A hair of overshoot, then the sleeve settles back into its seat
    const settle = t > hit ? -0.05 * Math.sin((t - hit) * 26) * Math.exp(-(t - hit) * 9) : 0;
    const x = SEATS[l] - TRAVEL * (1 - go) + settle;
    const word = SPOKEN[l];
    const sw = word === undefined ? -1 : range(t, word - 0.05, word + 0.85);
    const lock = ring(t, hit, 5);
    const p: LayerPose = {
      x,
      visible: t > hit - LEAD[l],
      // Steel wires screw home along their own lay
      spin: turn + (l === 'steel' ? ((SEATS.steel - x) / PITCH) * Math.PI * 2 : 0),
      open: l === 'steel' ? 1 + 0.34 * (1 - easeOutCubic(range(t, hit - 0.22, hit))) : 1,
      sweep: sw > 0 && sw < 1 ? [lerp(0.2, -1.9, easeInOutSine(sw)), (l === 'poly' ? 0.24 : 0.8) * Math.sin(Math.PI * sw)] : [0, (l === 'poly' ? 0.4 : 1.1) * lock],
      sweepColor: TINT[l],
    };
    pose[l] = p;
    jolt += shake(t, hit, l === 'steel' ? 0.03 : 0.014);
  }
  const [tx, r, az, el, roll] = keyed(t);
  const target: Vec3 = [tx, jolt, 0];
  const camera: CameraState = { target, position: orbit(target, r, az, el), fov: 34, roll };
  const rings = LAYERS.filter((l) => t >= HITS[l]).map((l) => ({
    pos: [SEATS[l], 0, 0] as Vec3,
    size: OUTER[l] * 5,
    gain: 0.4 * ring(t, HITS[l], 7),
    color: lin(TINT[l]),
  }));
  const wake = range(t, 0, C.fibers);
  return (
    <CableStage
      camera={camera}
      env={0.95}
      lens={{ focus: r - 0.3, aperture: lerp(11, 6, range(t, 0, 6)) }}
      bloom={0.7}
      exposure={1.05}
      water={{ top: '#020b0f', bottom: '#010406', haze: '#0a5f78', hazeGain: 0.16, hazePos: [0.6, 0.52], hazeSize: 0.42 }}
    >
      <spotLight position={[4.5, 6.5, 5]} intensity={260} angle={0.5} penumbra={0.8} decay={2} color="#e4f5ff" castShadow shadow-mapSize={[1536, 1536]} shadow-bias={-0.0004} shadow-normalBias={0.02} />
      <directionalLight position={[3, 1.5, -6]} intensity={1.3} color="#1fb8dc" />
      <directionalLight position={[-4, -5, 3]} intensity={0.55} color="#ff8a3c" />
      <CableCutaway
        pose={pose}
        look={{ freq: 0.34, speed: 2.1, gain: 0.9 + 1.4 * ring(t, C.fibers, 4), idle: 0.9, front: lerp(-1.6, 3.0, wake) + (t > C.fibers ? 9 : 0) }}
        tip={2.75}
        gelGlow={0.8}
        tipGain={0.55 + 1.2 * ring(t, C.fibers, 4)}
      />
      <Glows items={rings} />
      <MarineSnow center={[0.5, 0, 0]} box={[12, 10, 10]} count={900} size={0.013} gain={0.9} drift={[0.12, -0.03, 0]} />
    </CableStage>
  );
};
