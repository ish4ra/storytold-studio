/** The dog's face as a few drawn lines of light, laid on the head's own surface from the front. */
import type { Vec3 } from '../brain3d/Brain3DStage';
import { mulberry } from '../cable3d/geometry';
import { grown, headSdf } from './dogSdf';
import type { Strand } from './dogSdf';

/** Where the head's surface is, straight behind the front view point (x, y) */
export function onFace(x: number, y: number): Vec3 {
  let z = 0.62;
  for (let i = 0; i < 60; i++) {
    const d = headSdf(x, y, z);
    if (d < 0.0006 || z < 0.05) break;
    z -= Math.max(d * 0.7, 0.0006);
  }
  return [x, y, z + 0.003];
}

type P = [number, number];
/** Front view drawing, right half, in head units before enlargement */
const LINES: { pts: P[]; n: number; loose: number; both: boolean; closed?: boolean }[] = [
  { pts: [[0.022, 0.888], [0.032, 0.9005], [0.044, 0.9035], [0.056, 0.8985], [0.063, 0.8885]], n: 5, loose: 0.0010, both: true },
  { pts: [[0.022, 0.888], [0.032, 0.8795], [0.044, 0.8775], [0.055, 0.8805], [0.063, 0.8885]], n: 3, loose: 0.0008, both: true },
  { pts: [[0.020, 0.9120], [0.032, 0.9235], [0.047, 0.9265], [0.062, 0.9190]], n: 9, loose: 0.0042, both: true },
  { pts: [[-0.019, 0.8570], [-0.012, 0.8655], [0, 0.8670], [0.012, 0.8655], [0.019, 0.8570], [0.014, 0.8465], [0, 0.8405], [-0.014, 0.8465], [-0.019, 0.8570]], n: 7, loose: 0.0013, both: false },
  { pts: [[0.006, 0.8510], [0.0115, 0.8545], [0.0155, 0.8505]], n: 3, loose: 0.0007, both: true },
  { pts: [[0, 0.8405], [0, 0.8300], [0, 0.8205]], n: 3, loose: 0.0007, both: false },
  { pts: [[0, 0.8205], [0.011, 0.8125], [0.024, 0.8105], [0.036, 0.8180], [0.043, 0.8290]], n: 5, loose: 0.0012, both: true },
  { pts: [[0.017, 0.8720], [0.020, 0.8810], [0.021, 0.8930], [0.017, 0.9060]], n: 3, loose: 0.0022, both: true },
  { pts: [[0.004, 0.9060], [0.005, 0.9250], [0.010, 0.9450]], n: 4, loose: 0.0030, both: true },
];

const smooth = (pts: P[], u: number): P => {
  const f = u * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), t = f - i;
  const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)];
  const k = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
  return [k(0), k(1)];
};

let cache: { face: Strand[]; muscle: Strand[] } | null = null;
/** `face` = features; `muscle` = the inner eyebrow lifter (levator anguli oculi medialis) on both sides */
export function getFace(): { face: Strand[]; muscle: Strand[] } {
  if (cache) return cache;
  const rnd = mulberry(83), face: Strand[] = [], muscle: Strand[] = [];
  const lay = (to: Strand[], pts: P[], side: number, ox: number, oy: number, steps: number) => {
    const out: Vec3[] = [];
    for (let j = 0; j <= steps; j++) {
      const [x, y] = smooth(pts, j / steps), g = grown([x * side + ox, y + oy, 0]);
      out.push(onFace(g[0], g[1]));
    }
    to.push({ pts: out, nrm: out.map(() => [0, 0, 1] as Vec3), seed: rnd(), order: 0.7 + 0.3 * rnd() });
  };
  const loose = (a: number) => (rnd() + rnd() - 1) * a;
  for (const l of LINES) for (const side of l.both ? [1, -1] : [1]) for (let i = 0; i < l.n; i++) lay(face, l.pts, side, loose(l.loose), loose(l.loose), 26);
  // A slim fan from the middle of the brow down to the inner corner of the eye
  for (const side of [1, -1])
    for (let i = 0; i < 24; i++) {
      const w = i / 23 - 0.5;
      lay(muscle, [[0.006 + 0.010 * (w + 0.5), 0.9500 + 0.004 * w], [0.017 + 0.013 * (w + 0.5), 0.9345 + 0.005 * w], [0.027 + 0.017 * (w + 0.5), 0.9135 - 0.002 * w]], side, loose(0.0008), loose(0.0008), 18);
    }
  return (cache = { face, muscle });
}
