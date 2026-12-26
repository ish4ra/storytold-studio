import * as THREE from 'three';
import { surfaceTexture } from '../cable3d/geometry';
import { lin } from '../cable3d/shaders';
import { once } from './geometry';

export const TUNGSTEN = '#0B1014';
export const STEEL = '#CBD5E1';
export const EMERALD = '#10B981';
export const BRASS = '#F59E0B';
export const CRIMSON = '#EF4444';

const tex = (kind: 'brushed' | 'pitted', u: number, v: number) =>
  once(`tex-${kind}-${u}-${v}`, () => {
    const t = surfaceTexture(kind).clone();
    t.repeat.set(u, v);
    t.needsUpdate = true;
    return t;
  });

type Spec = THREE.MeshPhysicalMaterialParameters & { grain?: [number, number]; bump?: number; turned?: boolean };
/** Lathe-turned finish: the brush direction circles the part's own z axis exactly, instead of being guessed per triangle */
const turnedFinish = (m: THREE.MeshPhysicalMaterial) => {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTurn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTurn = normalMatrix * vec3(-position.y, position.x, 0.0);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTurn;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n{ vec3 tt = normalize(vTurn - normal * dot(vTurn, normal) + 1e-5); tbn = mat3(tt, cross(normal, tt), normal); }');
  };
  m.customProgramCacheKey = () => 'vault-turned';
  return m;
};
const metal = (key: string, { grain, bump = 0.4, turned = false, ...p }: Spec) =>
  once(`mat-${key}`, () => {
    const t = grain ? tex('brushed', ...grain) : undefined;
    const m = new THREE.MeshPhysicalMaterial({
      metalness: 1,
      side: THREE.DoubleSide,
      ...(t ? { bumpMap: t, bumpScale: bump } : {}),
      ...p,
    });
    return turned ? turnedFinish(m) : m;
  });

/** Studio metals. `brushed*` carry real anisotropy, so highlights streak across the grain as on machined steel. */
export const MAT = {
  brushed: () => metal('brushed', { color: '#a9b4c0', roughness: 0.3, anisotropy: 0.85, turned: true, grain: [0.5, 4], bump: 0.075 }),
  cutFace: () => metal('cutFace', { color: '#8f9ba8', roughness: 0.33, anisotropy: 0.85, turned: true, grain: [0.5, 5], bump: 0.075 }),
  bolt: () => metal('bolt', { color: '#eaeff5', roughness: 0.13, grain: [0.5, 9], bump: 0.012 }),
  satin: () => metal('satin', { color: '#97a3b0', roughness: 0.27, grain: [1, 6], bump: 0.04 }),
  chrome: () => metal('chrome', { color: '#eef2f6', roughness: 0.07 }),
  dark: () => metal('dark', { color: '#5d6875', roughness: 0.34, grain: [0.6, 5], bump: 0.05 }),
  cavity: () => metal('cavity', { color: '#6d7986', roughness: 0.3, anisotropy: 0.85, turned: true, grain: [0.5, 4], bump: 0.075 }),
  black: () => metal('black', { color: '#1c232b', roughness: 0.42, grain: [0.6, 5], bump: 0.05 }),
  brass: () => metal('brass', { color: '#e0a030', roughness: 0.24, grain: [1, 6], bump: 0.03 }),
  brassBright: () => metal('brassBright', { color: '#f3bb52', roughness: 0.17 }),
  blued: () => metal('blued', { color: '#2b4fae', roughness: 0.2 }),
  composite: () =>
    once('mat-composite', () => new THREE.MeshStandardMaterial({ color: '#39424c', roughness: 0.92, metalness: 0.05, bumpMap: tex('pitted', 2, 3), bumpScale: 3, map: tex('pitted', 2, 3), side: THREE.DoubleSide })),
  ruby: () => once('mat-ruby', () => new THREE.MeshPhysicalMaterial({ color: '#d3123c', roughness: 0.06, metalness: 0, clearcoat: 1, emissive: '#7a0018', emissiveIntensity: 0.7 })),
};

/** Unlit HDR colour, for lamps, hot metal and sparks */
export const glowMat = (hex: string, gain: number): THREE.MeshBasicMaterial => {
  const v = lin(hex, gain);
  const m = new THREE.MeshBasicMaterial({ toneMapped: false });
  m.color.setRGB(v.x, v.y, v.z, THREE.LinearSRGBColorSpace);
  return m;
};

// ---------------------------------------------------------------- tempered glass
export const GLASS_VERT = /* glsl */ `
attribute vec3 aCenter;
attribute vec4 aRand;
attribute float aEdge;
attribute float aKind;
uniform float uT;
uniform vec2 uImpact;
uniform vec3 uPush;
varying vec3 vN;
varying vec3 vW;
varying vec2 vPane;
varying float vEdge;
varying float vKind;
varying float vRnd;
mat3 rot(vec3 a, float t) {
  float c = cos(t), s = sin(t), k = 1.0 - c;
  return mat3(c + a.x*a.x*k, a.y*a.x*k + a.z*s, a.z*a.x*k - a.y*s,
              a.x*a.y*k - a.z*s, c + a.y*a.y*k, a.z*a.y*k + a.x*s,
              a.x*a.z*k + a.y*s, a.y*a.z*k - a.x*s, c + a.z*a.z*k);
}
void main() {
  vec2 d = aCenter.xy - uImpact;
  float dist = length(d);
  float t = max(0.0, uT - dist * 0.05);
  float near = exp(-dist * 1.6);
  vec2 dir = dist > 1e-4 ? d / dist : vec2(0.0);
  vec3 v = vec3(dir * (0.45 + 1.0 * aRand.x) * (0.7 + 1.1 * near), (0.5 + 2.2 * aRand.y) * (0.45 + 1.25 * near));
  v.xy += (aRand.zw - 0.5) * 0.7;
  if (aKind > 2.5) v *= 1.5 + 0.9 * aRand.z;
  v += uPush * (0.6 + 0.8 * aRand.w);
  float k = 0.85;
  float s = (1.0 - exp(-k * t)) / k;
  vec3 ax = normalize(aRand.yzx - 0.5 + 1e-3);
  mat3 R = rot(ax, s * (2.0 + 6.0 * aRand.w));
  float grow = aKind > 2.5 ? smoothstep(0.0, 0.03, t) : 1.0;
  vec3 p = aCenter + R * ((position - aCenter) * grow) + v * s + vec3(0.0, -0.75, 0.0) * t * t;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * (R * normal));
  vPane = position.xy;
  vEdge = aEdge;
  vKind = aKind;
  vRnd = aRand.x;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const GLASS_FRAG = /* glsl */ `
uniform sampler2D tGrab;
uniform vec2 uRes;
uniform float uT;
uniform float uCrack;
uniform vec2 uImpact;
uniform float uGlow;
uniform vec3 uHot;
uniform float uHotGain;
varying vec3 vN;
varying vec3 vW;
varying vec2 vPane;
varying float vEdge;
varying float vKind;
varying float vRnd;
vec3 studio(vec3 r) {
  vec3 c = mix(vec3(0.02, 0.03, 0.035), vec3(0.10, 0.13, 0.15), r.y * 0.5 + 0.5);
  c += vec3(3.6, 3.8, 4.0) * smoothstep(0.86, 0.95, dot(r, normalize(vec3(-0.55, 0.62, 0.55))));
  c += vec3(1.7, 2.1, 2.4) * smoothstep(0.80, 0.92, dot(r, normalize(vec3(0.85, 0.18, 0.48))));
  c += vec3(0.7, 0.8, 0.9) * smoothstep(0.70, 0.95, dot(r, normalize(vec3(0.0, -0.8, 0.6))));
  return c;
}
void main() {
  if (vKind > 1.5 && uT <= 0.0) discard;
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(vN);
  if (dot(N, V) < 0.0) N = -N;
  float burst = step(1e-5, uT);
  vec2 d = vPane - uImpact;
  float dist = length(d);
  // The crack front runs ahead along some directions and lags along others
  float a = atan(d.y, d.x);
  float lead = 0.82 + 0.20 * sin(a * 5.0 + 1.3) + 0.14 * sin(a * 11.0 + 4.0) + 0.08 * sin(a * 23.0);
  float open = smoothstep(0.0, 0.10, uCrack * lead - dist);
  float isFace = 1.0 - step(0.5, vKind);
  float px = fwidth(vEdge) + 1e-5;
  float seam = isFace * max(open, burst) * (1.0 - smoothstep(0.35, 1.5, vEdge / max(px, 0.0028)));
  // Cracked cells tilt a hair, so every one catches its own reflection
  N = normalize(N + isFace * open * (1.0 - burst) * 0.10 * vec3(sin(vRnd * 40.0), cos(vRnd * 71.0), 0.0));
  float bevel = isFace * burst * (1.0 - smoothstep(0.0, 0.016, vEdge));
  N = normalize(N + bevel * 0.5 * vec3(sin(vRnd * 90.0), cos(vRnd * 33.0), 0.3));
  float f = 0.04 + 0.96 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
  vec3 nv = (viewMatrix * vec4(N, 0.0)).xyz;
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 off = nv.xy * (isFace > 0.5 ? 0.030 : 0.075) * vec2(uRes.y / uRes.x, 1.0) * 0.75;
  vec3 bg = vec3(textureLod(tGrab, uv - off * 0.92, 0.0).r, textureLod(tGrab, uv - off, 0.0).g, textureLod(tGrab, uv - off * 1.10, 0.0).b);
  bg = min(bg, vec3(8.0));
  vec3 tint = isFace > 0.5 ? vec3(0.30, 0.93, 0.62) : vec3(0.08, 0.72, 0.40);
  vec3 em = vec3(0.005, 0.485, 0.219);
  vec3 c = bg * tint;
  // Light piped through the sheet pools at the edges
  float rim = isFace * (1.0 - smoothstep(0.0, 0.10, min(${'0.86'} - abs(vPane.x), ${'1.05'} - abs(vPane.y))));
  c += em * (0.05 + 0.55 * rim + 0.10 * burst) * uGlow;
  if (vKind > 0.5) c += em * (vKind > 2.5 ? 0.6 : 0.95) * uGlow * (0.25 + 1.5 * pow(abs(vEdge * 2.0 - 1.0), 3.0) + 0.7 * vRnd);
  c += studio(reflect(-V, N)) * f * (vKind > 0.5 ? 1.4 : 1.15);
  float front = exp(-abs(uCrack * lead - dist) * 9.0) * (1.0 - burst);
  c += seam * (vec3(0.30, 1.0, 0.70) * (0.75 + 2.6 * front) * uGlow + 0.35 * (1.0 - burst));
  // White bruise and heat where the drill bites
  float bite = exp(-dist * dist * 260.0) * smoothstep(0.0, 0.05, uCrack);
  c += vec3(0.8, 1.0, 0.9) * bite * 0.9 * (1.0 - burst);
  c += uHot * uHotGain * (exp(-dist * 9.0) * 0.55 + exp(-dist * dist * 160.0) * 1.6) * (1.0 - burst * smoothstep(0.0, 0.25, uT));
  gl_FragColor = vec4(c, 1.0);
}
`;

export function glassMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: GLASS_VERT,
    fragmentShader: GLASS_FRAG,
    side: THREE.DoubleSide,
    uniforms: {
      tGrab: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uT: { value: 0 }, uCrack: { value: 0 },
      uImpact: { value: new THREE.Vector2() }, uPush: { value: new THREE.Vector3() }, uGlow: { value: 1 },
      uHot: { value: lin('#ff7a1c') }, uHotGain: { value: 0 },
    },
  });
}

// ---------------------------------------------------------------- soft light sprites
export const HALO_VERT = /* glsl */ `
uniform float uSize;
varying vec2 vUv;
void main() {
  vUv = uv * 2.0 - 1.0;
  vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  c.xy += position.xy * uSize;
  c.z += uSize * 0.12;
  gl_Position = projectionMatrix * c;
}
`;
export const HALO_FRAG = /* glsl */ `
uniform vec3 uColor;
varying vec2 vUv;
void main() {
  float r = length(vUv);
  float a = pow(max(0.0, 1.0 - r), 2.4) + 0.8 * exp(-r * r * 60.0);
  gl_FragColor = vec4(uColor * a * step(r, 1.0), 1.0);
}
`;

export const VAULT_GRADE = /* glsl */ `
uniform sampler2D tMap;
uniform sampler2D tDof;
uniform sampler2D tB0;
uniform sampler2D tB1;
uniform sampler2D tB2;
uniform float uDof;
uniform float uBloom;
uniform float uExposure;
uniform float uVignette;
uniform float uFloor;
uniform float uFlash;
uniform float uSeed;
varying vec2 vUv;
vec3 safe(vec3 c, float top) {
  return vec3(c.r > 0.0 ? min(c.r, top) : 0.0, c.g > 0.0 ? min(c.g, top) : 0.0, c.b > 0.0 ? min(c.b, top) : 0.0);
}
vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec3 c = safe(texture2D(tMap, vUv).rgb, 60.0);
  if (uDof > 0.5) { vec4 b = texture2D(tDof, vUv); c = mix(c, b.rgb, b.a); }
  c += (texture2D(tB0, vUv).rgb * 0.45 + texture2D(tB1, vUv).rgb * 0.45 + texture2D(tB2, vUv).rgb * 0.45) * uBloom;
  vec2 q = vUv - vec2(0.5, 0.54);
  c *= 1.0 - uVignette * smoothstep(0.34, 0.80, length(q));
  // Quiet floor under the captions
  c *= 1.0 - uFloor * smoothstep(0.37, 0.17, vUv.y);
  c += vec3(0.86, 0.045, 0.045) * uFlash * smoothstep(0.18, 0.75, length(q));
  c *= uExposure;
  float m = max(max(c.r, max(c.g, c.b)), 1e-4);
  c = mix(film(c), c / m * film(vec3(m)).r, 0.45);
  c = pow(c, vec3(1.0 / 2.2));
  // Blacks settle on dark tungsten #0B1014
  vec3 lift = vec3(0.043, 0.063, 0.078);
  c = max(c, vec3(0.0)) * (1.0 - lift) + lift;
  float n = fract(sin(dot(gl_FragCoord.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor = vec4(c + (n - 0.5) / 190.0, 1.0);
}
`;
