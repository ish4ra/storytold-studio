import React, { useEffect, useMemo, useState } from 'react';
import { continueRender, delayRender, staticFile } from 'remotion';
import * as THREE from 'three';
import type { Vec3 } from '../brain3d/Brain3DStage';
import { lin } from '../cable3d/shaders';
import { once } from '../vault3d/geometry';
import { CRIMSON, MAT, SKY } from './materials';

let face: Promise<unknown> | undefined;
/** Saira Stencil One, bundled. `true` once it can be drawn. */
export const useStencil = (): boolean => {
  const [handle] = useState(() => delayRender('Loading Saira Stencil One'));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    face ??= new FontFace('Saira Stencil One', `url(${staticFile('fonts/saira-stencil-one/saira-stencil-one-latin-400-normal.woff2')}) format('woff2')`)
      .load().then((f) => (document.fonts as unknown as { add: (x: FontFace) => void }).add(f));
    face.then(() => { setReady(true); continueRender(handle); });
  }, [handle]);
  return ready;
};

/** World units per foot on the floor plan */
export const FT = 0.5;
/**
 * Who stood where: bearings and distances in feet from Fig. 4 of the Los Alamos report on the accident ("Disposition of personnel
 * in Pajarito accident, 3:20 p.m., May 21, 1946"), turned a quarter so the two far observers sit at the top of a 9:16 frame.
 * dx, dy are read off the printed map (right, up); `ft` is the distance printed beside each name.
 */
const MAP: { who: string; dx: number; dy: number; ft: number }[] = [
  { who: 'Graves', dx: -23, dy: 65, ft: 3 },
  { who: 'Young', dx: 13, dy: -112, ft: 6 },
  { who: 'Cieslicki', dx: 245, dy: 154, ft: 8 },
  { who: 'Cleary', dx: 190, dy: -152, ft: 8 },
  { who: 'Kline', dx: -47, dy: -150, ft: 8 },
  { who: 'Perlman', dx: 773, dy: -56, ft: 16 },
  { who: 'Schreiber', dx: 773, dy: 22, ft: 16 },
  { who: 'Slotin', dx: 19, dy: 38, ft: 1.5 },
];
export const MARKS = MAP.map(({ who, dx, dy, ft }) => {
  const d = Math.hypot(dx, dy);
  return { who, ft, x: (-dy / d) * ft * FT, z: (-dx / d) * ft * FT };
});
export const RINGS = [3, 6, 8, 16];

const FRAG = /* glsl */ `
uniform vec4 uMark[8];   // x, z, drawn 0..1, half size
uniform vec3 uTint[8];
uniform float uRing[4];  // drawn 0..1
uniform float uRad[4];
uniform vec3 uChalk;
uniform float uSweep;
uniform float uLinks;
varying vec2 vP;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float stroke(vec2 p, vec2 a, vec2 b, float w, float k) {
  vec2 ab = b - a; float t = dot(p - a, ab) / dot(ab, ab);
  if (k <= 0.0) return 0.0;
  float u = clamp(t, 0.0, k);
  return smoothstep(w, w * 0.45, length(p - a - ab * u));
}
void main() {
  float aa = fwidth(vP.x);
  float grain = 0.62 + 0.55 * vn(vP * 46.0) * (0.55 + 0.9 * vn(vP * 19.0));
  float wob = (vn(vP * 5.0) - 0.5) * 0.03;
  float r = length(vP), a = atan(vP.x, vP.y) / 6.2831853 + 0.5;
  vec3 c = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    float w = max(0.020, aa * 1.1);
    float l = smoothstep(w * 1.7, w * 0.5, abs(r + wob - uRad[i])) * step(a, uRing[i] * 1.001) * step(0.0001, uRing[i]);
    c += uChalk * l * 0.55;
  }
  for (int i = 0; i < 8; i++) {
    vec4 m = uMark[i]; if (m.z <= 0.0) continue;
    vec2 q = vP - m.xy; float s = m.w, w = max(0.042 * s / 0.24, aa * 1.6);
    float x = max(stroke(q + wob * 0.5, vec2(-s, -s), vec2(s, s), w, min(1.0, m.z * 2.0)), stroke(q - wob * 0.5, vec2(s, -s), vec2(-s, s), w, max(0.0, m.z * 2.0 - 1.0)));
    c += uTint[i] * x * 1.5;
    c += uTint[i] * exp(-dot(q, q) / (s * s * 2.4)) * 0.16 * m.z;
    // Dashed sight line from the core to the mark
    float L = length(m.xy); vec2 d = m.xy / L; float t = dot(vP, d), off = abs(dot(vP, vec2(-d.y, d.x)));
    c += uTint[i] * smoothstep(0.022, 0.010, off) * step(0.46, t) * step(t, mix(0.46, L - s * 1.3, uLinks)) * step(0.45, fract(t * 4.0)) * 0.55 * m.z;
  }
  c += uChalk * exp(-pow((r - uSweep) / 0.16, 2.0)) * 0.22 * step(0.01, uSweep);
  gl_FragColor = vec4(c * grain, 1.0);
}`;

export interface MapState {
  /** Per mark, same order as MARKS */
  drawn: number[];
  size: number[];
  /** 0 = plain chalk, 1 = its own colour; above 1 glows */
  tint: number[];
  rings: number[];
  sweep: number;
  links: number;
}
const mixTint = (who: string, k: number) => {
  const white = lin('#F8FAFC', 1.05), c = who === 'Slotin' ? lin(CRIMSON, 1.5) : lin(SKY, 1.45);
  return white.lerp(c, Math.min(1, k)).multiplyScalar(Math.max(1, k));
};

const text = (s: string, color: string) =>
  once(`demon-text-${s}-${color}`, () => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 160;
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.font = '112px "Saira Stencil One"';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 18;
    g.lineJoin = 'round';
    g.strokeStyle = '#18202C';
    g.strokeText(s, 256, 84);
    g.fillStyle = color;
    g.fillText(s, 256, 84);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false });
  });
const Words: React.FC<{ s: string; at: Vec3; w: number; alpha: number; color?: string }> = ({ s, at, w, alpha, color = '#F8FAFC' }) => {
  const mat = text(s, color);
  mat.opacity = alpha;
  return alpha > 0.01 ? <mesh material={mat} position={at} rotation={[-Math.PI / 2, 0, 0]} scale={[w, w * (160 / 512), 1]} renderOrder={40}><planeGeometry args={[1, 1]} /></mesh> : null;
};

/** Dark concrete floor, the bench seen from above, and the sketch drawn over them in chalk white */
export const PositionMap: React.FC<{ state: MapState; children?: React.ReactNode }> = ({ state: s, children }) => {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vP; void main() { vP = vec2(position.x, position.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uMark: { value: MARKS.map(() => new THREE.Vector4()) }, uTint: { value: MARKS.map(() => new THREE.Vector3()) }, uRing: { value: [0, 0, 0, 0] },
      uRad: { value: RINGS.map((f) => f * FT) }, uChalk: { value: lin('#E2E8F0', 1) }, uSweep: { value: 0 }, uLinks: { value: 0 },
    },
  }), []);
  MARKS.forEach((m, i) => {
    mat.uniforms.uMark.value[i].set(m.x, m.z, s.drawn[i], s.size[i]);
    mat.uniforms.uTint.value[i].copy(mixTint(m.who, s.tint[i]));
  });
  mat.uniforms.uRing.value = s.rings;
  mat.uniforms.uSweep.value = s.sweep;
  mat.uniforms.uLinks.value = s.links;
  const geo = once('demon-map', () => ({
    plane: new THREE.PlaneGeometry(24, 30).rotateX(-Math.PI / 2), slab: new THREE.BoxGeometry(3.96, 0.2, 3.96),
    floor: new THREE.MeshStandardMaterial({ color: '#1f2733', roughness: 0.95, bumpMap: MAT.concrete().bumpMap, bumpScale: 1.1 }), joint: new THREE.MeshStandardMaterial({ color: '#0d121a', roughness: 1 }),
  }));
  const ringAt = (i: number): Vec3 => {
    // Bearings that stay clear of the marks, the sight lines and the captions
    const a = [1.05, -1.08, 1.17, 0.36][i], r = RINGS[i] * FT + (i === 1 || i === 2 ? -0.44 : 0.34);
    return [r * Math.sin(a), 0.06, -r * Math.cos(a)];
  };
  return (
    <group>
      <mesh geometry={geo.plane} material={geo.joint} position={[0, -0.11, 0]} receiveShadow />
      {Array.from({ length: 48 }, (_, i) => <mesh key={i} geometry={geo.slab} material={geo.floor} position={[((i % 6) - 2.5) * 4, -0.1, (Math.floor(i / 6) - 4) * 4]} receiveShadow />)}
      <mesh geometry={geo.plane} material={mat} position={[0, 0.012, 0]} renderOrder={10} />
      {RINGS.map((f, i) => <Words key={f} s={`${f} FT`} at={ringAt(i)} w={1.95} alpha={Math.min(1, Math.max(0, s.rings[i] * 3 - 2))} />)}
      {children}
    </group>
  );
};
