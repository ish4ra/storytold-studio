import React, { useEffect, useMemo } from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import * as THREE from 'three';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { OVERLAY, NyosStage, useStage } from './NyosStage';
import type { NyosStageProps } from './NyosStage';
import type { Dot, Puff } from './Fx';
import { PLAIN_VERT, SOFT } from './shaders';
import { clamp01, mix, rnd, smooth, WATER_Y } from './terrain';

export interface NyosSceneProps {
  sceneFrames: number;
}
export const useClock = (sceneFrames: number): { t: number; dur: number } => {
  const { fps } = useVideoConfig();
  return { t: useCurrentFrame() / fps, dur: sceneFrames / fps };
};
/** Eased 0..1 between two times */
export const ease = (a: number, b: number, t: number): number => {
  const x = clamp01((t - a) / (b - a));
  return x * x * x * (x * (x * 6 - 15) + 10);
};
/** Long camera move that is already gliding when the shot starts and has not stopped when it ends */
export const glide = (t: number, dur: number): number => ease(-0.45 * dur, 1.35 * dur, t);
export const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Documentary stage: authored for 16:9; a vertical frame opens the lens so the same subject stays inside */
export const Shot: React.FC<NyosStageProps> = ({ camera, floor = 0.34, ...p }) => {
  const { width, height } = useVideoConfig();
  const fov = height > width ? (2 * Math.atan(Math.tan((camera.fov * Math.PI) / 360) * 1.55) * 180) / Math.PI : camera.fov;
  return <NyosStage {...p} camera={{ ...camera, fov }} floor={floor} />;
};

/** World point -> screen pixels, for labels and drawn lines */
export function useProject(c: CameraState): (p: Vec3) => [number, number] {
  const { width, height } = useVideoConfig();
  const fov = height > width ? (2 * Math.atan(Math.tan((c.fov * Math.PI) / 360) * 1.55) * 180) / Math.PI : c.fov;
  const cam = new THREE.PerspectiveCamera(fov, width / height, 0.5, 300);
  const roll = c.roll ?? 0;
  cam.position.set(...c.position);
  cam.up.set(Math.sin(roll), Math.cos(roll), 0);
  cam.lookAt(...c.target);
  cam.updateMatrixWorld();
  return (p) => {
    const v = new THREE.Vector3(...p).project(cam);
    return [((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height];
  };
}
const SANS = '"Inter", "Helvetica Neue", system-ui, sans-serif';
/** Map label: a hairline up from the place, then its name. No pill, no box. */
export const MapLabel: React.FC<{ at: [number, number]; text: string; note?: string; on: number; rise?: number; tone?: string }> = ({ at, text, note, on, rise = 74, tone = '#F1EADD' }) => {
  if (on <= 0.001) return null;
  const h = rise * interpolate(on, [0, 0.6], [0, 1], { extrapolateRight: 'clamp' });
  return (
    <div style={{ position: 'absolute', left: at[0], top: at[1], pointerEvents: 'none' }}>
      <div style={{ position: 'absolute', left: -1, bottom: 0, width: 2, height: h, background: tone, opacity: 0.9 * on, boxShadow: '0 0 4px rgba(12,10,9,0.9)' }} />
      <div style={{ position: 'absolute', left: -4, top: -4, width: 8, height: 8, borderRadius: 8, background: tone, opacity: on }} />
      <div style={{ position: 'absolute', left: 14, bottom: h - 14, whiteSpace: 'nowrap', opacity: clamp01(on * 2 - 1), textShadow: '0 0 3px rgba(12,10,9,1), 0 1px 5px rgba(12,10,9,1), 0 0 16px rgba(12,10,9,0.95), 0 0 34px rgba(12,10,9,0.7)' }}>
        <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 34, lineHeight: 1.1, color: tone }}>{text}</div>
        {note ? <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 26, lineHeight: 1.3, color: 'rgba(241,234,221,0.94)' }}>{note}</div> : null}
      </div>
    </div>
  );
};
/** Hairline drawing over the picture; `draw` 0..1 runs the pen along the path */
export const Drawn: React.FC<{ d: string; draw: number; tone?: string; width?: number; dash?: boolean; opacity?: number }> = ({ d, draw, tone = '#F1EADD', width = 3, dash = false, opacity = 1 }) => {
  const { width: w, height: h } = useVideoConfig();
  if (draw <= 0) return null;
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <svg width={w} height={h} style={{ filter: 'drop-shadow(0 0 5px rgba(12,10,9,0.8))' }}>
        <path d={d} fill="none" stroke={tone} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" opacity={opacity * (dash ? draw : 1)} {...(dash ? { strokeDasharray: '3 13' } : { pathLength: 1, strokeDasharray: '1 1', strokeDashoffset: 1 - draw })} />
      </svg>
    </AbsoluteFill>
  );
};

/** Closed form loop: calls `each(id, u)` for particles born between `from` and `until` */
export function loop(count: number, life: number, t: number, from: number, until: number, each: (id: number, u: number) => void): void {
  for (let i = 0; i < count; i++) {
    const c = t / life + i / count + rnd(i, 77) / count, u = c - Math.floor(c), born = t - u * life;
    if (born >= from && born <= until) each(i + 4096 * Math.floor(c), u);
  }
}
/** Bubbles growing as they climb from a parcel of deep water */
export function risers(t: number, from: number, gain: number, x: number, y0: number, y1: number, width: number, count = 900): Dot[] {
  const out: Dot[] = [];
  if (gain <= 0) return out;
  loop(count, 3.4, t, from, 1e9, (id, u) => {
    if (rnd(id, 9) > gain) return;
    const k = Math.pow(u, 1.25), w = width * (0.25 + 0.75 * k);
    out.push({
      p: [x + (rnd(id, 2) - 0.5) * 2 * w + 0.08 * Math.sin(t * 4 + id), mix(y0, y1, k), 0.08 + 0.1 * rnd(id, 4)], r: (0.02 + 0.05 * Math.pow(rnd(id, 5), 2)) * (0.6 + 1.5 * k),
      c: [1, 0.98, 0.95], a: 0.95 * smooth(0, 0.06, u) * (1 - smooth(0.92, 1, u)), bubble: true,
    });
  });
  return out;
}
/** One heavy wave thrown sideways out of the crater. `x1` = far side of the headland it washes over */
export function wave(t: number, height: number): { dots: Dot[]; puffs: Puff[] } {
  const dots: Dot[] = [], puffs: Puff[] = [];
  if (t <= 0 || t > 5) return { dots, puffs };
  for (let i = 0; i < 2600; i++) {
    const born = 1.7 * Math.pow(rnd(i, 1), 1.4), age = t - born, life = 1.7 + 0.6 * rnd(i, 2);
    if (age < 0 || age > life) continue;
    const u = age / life, vx = 2.0 + 2.4 * rnd(i, 3), h = height * (0.45 + 0.65 * rnd(i, 4)), z = -0.25 - 4.6 * rnd(i, 5);
    const x = 3.3 + 0.5 * rnd(i, 6) - 0.06 * z * z + vx * age, y = WATER_Y + h * 4 * u * (1 - u) * (0.8 + 0.5 * u);
    const foam = rnd(i, 7);
    dots.push({ p: [x, y, z], r: 0.014 + 0.032 * Math.pow(rnd(i, 8), 2), v: [vx * 0.05, (h * 4 * (1 - 2 * u) * 0.03) / life, 0], c: foam > 0.3 ? [1, 0.97, 0.93] : [0.55, 0.06, 0.05], a: 0.85 * (1 - smooth(0.8, 1, u)) });
    if (i % 13 === 0) puffs.push({ p: [x, y * 0.98, z], size: 0.35 + 0.75 * u, rot: rnd(i, 9) * 6.28 + u, tile: Math.floor(rnd(i, 10) * 16), a: 0.5 * smooth(0, 0.1, u) * (1 - smooth(0.6, 1, u)), c: foam > 0.4 ? [0.95, 0.92, 0.88] : [0.42, 0.10, 0.08] });
  }
  return { dots, puffs };
}

/** Clear glass sample bottle, seen by its edges: two crisp rims, a waterline and whatever is inside */
export const GlassBottle: React.FC<{ y?: number; fizz: number }> = ({ y = 0, fizz }) => {
  const { world } = useStage();
  const kit = useMemo(() => {
    const pts: [number, number][] = [[0, -1.5], [0.62, -1.5], [0.72, -1.42], [0.74, -1.2], [0.74, 0.45], [0.70, 0.68], [0.55, 0.92], [0.34, 1.10], [0.27, 1.24], [0.27, 1.52], [0.31, 1.55], [0.31, 1.63], [0.26, 1.66]];
    const g = new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([a, b]) => new THREE.Vector2(a, b))).getPoints(90), 96);
    const m = new THREE.ShaderMaterial({
      vertexShader: PLAIN_VERT.replace('varying float vDist;', 'varying float vDist;\nvarying float vZ;').replace('vDist = length(mv.xyz);', 'vDist = length(mv.xyz);\n  vZ = -mv.z;'),
      fragmentShader: /* glsl */ `
${SOFT}
uniform float uFizz;
uniform float uY;
uniform vec3 uBone;
varying vec3 vP;
varying vec3 vN;
varying float vZ;
void main() {
  if (sceneZ() < vZ - 0.02) discard;
  vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
  float f = 1.0 - abs(dot(n, v));
  float y = vP.y - uY;
  float rim = pow(f, 3.2);
  // Tall soft window reflections
  float hl = exp(-pow((n.x + 0.62) / 0.10, 2.0)) * 0.55 + exp(-pow((n.x - 0.80) / 0.06, 2.0)) * 0.35;
  float inside = step(y, 1.02) * step(-1.44, y);
  vec3 water = mix(vec3(0.020, 0.052, 0.085), vec3(0.30, 0.31, 0.32), uFizz * smoothstep(-1.4, 1.0, y));
  vec3 c = uBone * (rim * 0.95 + hl * step(0.0, dot(n, v)));
  float a = clamp(rim * 0.5 + inside * mix(0.16, 0.30, uFizz), 0.0, 1.0);
  c += water * inside * 0.55 + uBone * 0.55 * exp(-pow((y - 1.02) / 0.012, 2.0)) * inside;
  gl_FragColor = vec4(c, a);
}`,
      uniforms: { ...world, uFizz: { value: 0 }, uY: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    return { g, m };
  }, [world]);
  useEffect(() => () => { kit.g.dispose(); kit.m.dispose(); }, [kit]);
  kit.m.uniforms.uFizz.value = fizz;
  kit.m.uniforms.uY.value = y;
  return <mesh geometry={kit.g} material={kit.m} position={[0, y, 0]} onUpdate={(o) => o.layers.set(OVERLAY)} renderOrder={14} frustumCulled={false} />;
};
