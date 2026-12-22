/**
 * StoryTold halfbrain3d: GLSL for the warm liquid-gold & ivory medical-art look.
 * All shading happens in linear light and is written to an HDR target; `HalfBrainStage` adds bloom,
 * tone mapping and gamma. Lights live in view space so the brain is always beautifully lit.
 */
import * as THREE from 'three';

export const OBSIDIAN = '#0B0809';
export const GOLD = '#EAB308';
export const IVORY = '#FEF3C7';
export const TEAL = '#5EEAD4';

/** sRGB hex -> linear vec3 */
export function lin(hex: string, gain = 1): THREE.Vector3 {
  const c = new THREE.Color().setStyle(hex, THREE.SRGBColorSpace);
  return new THREE.Vector3(c.r, c.g, c.b).multiplyScalar(gain);
}

/** Procedural photo-studio reflections shared by ivory glass, liquid gold and the scanner ring */
const ENV = /* glsl */ `
vec3 studio(vec3 r) {
  float up = r.y * 0.5 + 0.5;
  vec3 c = mix(vec3(0.012, 0.007, 0.004), vec3(0.15, 0.10, 0.055), pow(up, 1.6));
  c += vec3(4.2, 3.6, 2.7) * smoothstep(0.86, 0.95, dot(r, normalize(vec3(-0.50, 0.62, 0.60))));
  c += vec3(2.6, 1.55, 0.50) * smoothstep(0.80, 0.97, dot(r, normalize(vec3(0.88, 0.22, -0.10))));
  c += vec3(0.8, 0.40, 0.10) * smoothstep(0.55, 0.95, dot(r, normalize(vec3(0.20, -0.92, 0.30))));
  c += vec3(1.1, 0.95, 0.75) * smoothstep(0.90, 0.97, dot(r, normalize(vec3(0.30, 0.90, 0.10))));
  return c;
}
const vec3 LIQUID = vec3(1.0, 0.47, 0.052);
`;

// ---------------------------------------------------------------------------
// Cortex
// ---------------------------------------------------------------------------
export const CORTEX_VERT = /* glsl */ `
attribute float crest;
attribute float order;
attribute float callosum;
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
varying float vCrest;
varying float vOrder;
varying float vCal;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalMatrix * normal;
  vV = -mv.xyz;
  vP = position;
  vCrest = crest;
  vOrder = order;
  vCal = callosum;
  gl_Position = projectionMatrix * mv;
}
`;

export const CORTEX_FRAG = /* glsl */ `
uniform float uTime;
uniform float uGlass;     // 0 = solid ivory, 1 = clear shell (interior shows through)
uniform float uGilt;      // 0 = ivory, 1 = poured liquid gold
uniform float uVein;      // gold light running in the sulci
uniform float uInner;     // glow of the exposed inner wall
uniform float uDissolve;  // 0 = whole, > 1 = gone
uniform float uStorm;     // seizure heat 0..1
uniform float uBlade;     // cut line strength
uniform float uBladeY;    // cut front height (moves downward)
uniform float uScanZ;
uniform float uScan;
uniform float uWave;      // expanding light wave radius
uniform float uWaveAmp;
uniform float uDim;
uniform float uFade;
uniform float uBack;
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
varying float vCrest;
varying float vOrder;
varying float vCal;
${ENV}
void main() {
  if (vOrder < uDissolve) discard;
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 v = normalize(vV);
  float nv = clamp(dot(n, v), 0.0, 1.0);
  vec3 r = reflect(-v, n);
  vec3 env = studio(r);
  float ao = mix(0.08, 1.0, smoothstep(0.0, 0.95, vCrest));

  // Warm wrapped key + rim + under-fill: reads as translucent, light-soaked ivory
  float key = clamp((dot(n, normalize(vec3(-0.50, 0.62, 0.60))) + 0.22) / 1.22, 0.0, 1.0);
  float rim = clamp(dot(n, normalize(vec3(0.88, 0.22, -0.35))), 0.0, 1.0);
  float under = clamp(dot(n, normalize(vec3(0.10, -0.90, 0.25))) * 0.5 + 0.5, 0.0, 1.0);
  vec3 ivory = vec3(0.80, 0.65, 0.44);
  vec3 deep = vec3(0.26, 0.055, 0.012);
  vec3 albedo = mix(deep, ivory, smoothstep(0.05, 0.85, vCrest));
  vec3 light = vec3(0.98, 0.84, 0.66) * pow(key, 4.0) + vec3(1.0, 0.48, 0.12) * rim * rim + vec3(0.085, 0.038, 0.016) * under + 0.012;
  vec3 body = albedo * light * ao;
  body += vec3(0.55, 0.20, 0.045) * pow(1.0 - nv, 2.0) * 0.35 * ao;            // light bleeding through edges
  float fres = 0.13 + 0.80 * pow(1.0 - nv, 4.0);
  vec3 gloss = env * fres * mix(0.35, 1.0, ao);

  // Liquid gold skin
  float fold = smoothstep(0.10, 1.0, vCrest);
  fold *= fold;
  vec3 gilt = env * LIQUID * 1.7 * mix(0.05, 1.0, fold) + LIQUID * (0.03 + 0.26 * key * key) * fold + LIQUID * vec3(0.9, 0.36, 0.2) * 0.05 * (1.0 - vCrest);
  body = mix(body, gilt, uGilt);
  gloss *= 1.0 - 0.6 * uGilt;

  vec3 glow = vec3(0.0);
  float valley = smoothstep(0.66, 0.08, vCrest);
  float flow = 0.55 + 0.45 * sin(vP.z * 9.0 + vP.y * 7.0 - uTime * 2.6 + vOrder * 9.0);
  glow += LIQUID * valley * uVein * (0.55 + 1.5 * flow * flow);
  glow += LIQUID * 0.55 * vCal * uInner * (0.75 + 0.25 * sin(vP.z * 14.0 - uTime * 3.0));

  // Chaotic seizure heat crawling over the folds
  float s1 = sin(vP.x * 13.0 + uTime * 9.0) * sin(vP.y * 11.0 - uTime * 12.0) * sin(vP.z * 9.0 + uTime * 7.0);
  float heat = smoothstep(0.10, 0.75, s1 + vOrder * 0.55) * uStorm;
  glow += mix(vec3(1.0, 0.035, 0.008), vec3(1.0, 0.13, 0.015), vCrest) * heat * (0.34 + 1.25 * valley);
  body *= (1.0 - 0.45 * uStorm) * mix(vec3(1.0), vec3(0.42, 0.10, 0.06), heat);
  gloss *= 1.0 - 0.6 * heat;

  // Razor cut along the midline
  float cut = exp(-pow(vP.x / 0.020, 2.0)) * smoothstep(uBladeY - 0.03, uBladeY + 0.02, vP.y);
  float tip = exp(-(pow(vP.x / 0.10, 2.0) + pow((vP.y - uBladeY) / 0.09, 2.0)));
  glow += vec3(1.0, 0.74, 0.30) * uBlade * (cut * 2.6 + tip * 1.3);

  // Scanner plane sweeping front to back
  float d = vP.z - uScanZ;
  glow += (vec3(0.18, 0.95, 0.78) * exp(-pow(d / 0.030, 2.0)) * 1.5 + LIQUID * exp(-pow(d / 0.11, 2.0)) * 0.7) * uScan;

  float w = length(vP - vec3(0.25, 0.0, 0.0)) - uWave;
  glow += LIQUID * exp(-pow(w / 0.09, 2.0)) * uWaveAmp * (0.4 + 1.4 * valley);

  // Burning edge where matter turns to dust
  float edge = smoothstep(0.075, 0.0, vOrder - uDissolve) * step(0.002, uDissolve);
  glow += vec3(1.0, 0.56, 0.13) * edge * 1.7;

  float shell = 0.05 + 0.85 * pow(1.0 - nv, 2.2) + 0.10 * (1.0 - vCrest);
  float a = mix(1.0, clamp(shell, 0.0, 1.0), uGlass);
  if (uBack > 0.5) { body *= 0.4; gloss *= 0.2; glow *= 0.5; a *= 0.5; }
  a = max(a, edge * 0.8);
  vec3 rgb = (body * a + gloss * mix(1.0, 0.8, uGlass) + glow * mix(1.0, 0.32, uGlass)) * uDim;
  gl_FragColor = vec4(rgb * uFade, a * uFade);
}
`;

// ---------------------------------------------------------------------------
// Fluid that fills the empty half
// ---------------------------------------------------------------------------
export const FLUID_FRAG = /* glsl */ `
uniform float uTime;
uniform float uGain;
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
${ENV}
void main() {
  vec3 n = normalize(vN);
  // Slow ripples travel through the fluid
  float r1 = sin(length(vP - vec3(-0.3, 0.55, 0.3)) * 24.0 - uTime * 2.4);
  float r2 = sin(length(vP - vec3(-0.25, 0.1, -0.7)) * 19.0 - uTime * 1.9);
  n = normalize(n + 0.10 * vec3(r1, r1 * r2, r2));
  vec3 v = normalize(vV);
  float nv = clamp(dot(n, v), 0.0, 1.0);
  float fres = pow(1.0 - nv, 2.4);
  vec3 c = vec3(0.62, 0.86, 0.80) * (fres * 0.62 + 0.018) + studio(reflect(-v, n)) * (0.045 + 0.30 * fres);
  c += vec3(0.50, 0.80, 0.72) * pow(max(0.5 * (r1 + r2), 0.0), 6.0) * 0.10;
  gl_FragColor = vec4(c * uGain, (0.05 + 0.22 * fres) * uGain);
}
`;

// ---------------------------------------------------------------------------
// Liquid-gold bridges
// ---------------------------------------------------------------------------
export const TUBE_VERT = /* glsl */ `
attribute vec3 center;
attribute vec3 info;
attribute vec2 timing;
uniform float uTime;
uniform float uClock;
uniform float uThick;
varying vec3 vN;
varying vec3 vV;
varying float vT;
varying float vG;
varying float vSeed;
varying float vLock;
void main() {
  float g = clamp((uClock - timing.x) / timing.y, 0.0, 1.0);
  g = 1.0 - pow(1.0 - g, 2.2);
  float t = info.x;
  float head = smoothstep(0.0, 0.10, g * 1.10 - t);
  float beads = 1.0 + 0.20 * sin(t * 26.0 - uTime * 4.2 + info.z * 40.0) + 0.10 * sin(t * 61.0 - uTime * 7.0 + info.z * 90.0);
  float root = 0.72 + 0.55 * (pow(1.0 - t, 6.0) + pow(t, 6.0));
  float since = uClock - timing.x - timing.y;
  vLock = step(0.0, since) * exp(-max(since, 0.0) * 3.2);
  // Bridges thin out right in front of the lens instead of filling the frame
  float near = smoothstep(0.12, 0.75, -(modelViewMatrix * vec4(center, 1.0)).z);
  float rad = info.y * uThick * head * beads * root * (1.0 + 0.45 * vLock) * near;
  vec4 mv = modelViewMatrix * vec4(center + normal * rad, 1.0);
  vN = normalMatrix * normal;
  vV = -mv.xyz;
  vT = t;
  vG = g;
  vSeed = info.z;
  gl_Position = projectionMatrix * mv;
}
`;

export const TUBE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uGain;
uniform float uFlow;
uniform vec3 uTint;
varying vec3 vN;
varying vec3 vV;
varying float vT;
varying float vG;
varying float vSeed;
varying float vLock;
${ENV}
void main() {
  if (vT > vG * 1.10 || vG <= 0.0) discard;
  vec3 n = normalize(vN);
  vec3 v = normalize(vV);
  float nv = clamp(dot(n, v), 0.0, 1.0);
  vec3 col = studio(reflect(-v, n)) * uTint * 1.1;
  col += uTint * (0.10 + 0.26 * nv * nv);
  col += uTint * vec3(1.0, 0.7, 0.4) * pow(1.0 - nv, 3.0) * 0.5;
  // Packets of light racing along the bridge
  float ph = fract(vT * 1.3 - uTime * (0.45 + 0.35 * vSeed) + vSeed * 7.0);
  col += (uTint * 1.5 + 0.12) * exp(-pow((ph - 0.5) / 0.055, 2.0)) * uFlow;
  // White-hot growing tip, and a flash when it locks
  float growing = 1.0 - smoothstep(0.985, 1.0, vG);
  col += vec3(1.0, 0.72, 0.32) * exp(-max(vG * 1.10 - vT, 0.0) * 16.0) * 2.8 * growing;
  col += vec3(1.0, 0.66, 0.24) * vLock * 1.7;
  gl_FragColor = vec4(col * uGain, 1.0);
}
`;

export const NODE_VERT = /* glsl */ `
attribute vec3 node;
uniform float uClock;
uniform float uTime;
uniform float uScale;
uniform float uSize;
varying float vHot;
varying float vOn;
void main() {
  float age = uClock - node.x;
  vOn = smoothstep(0.0, 0.05, age);
  vHot = exp(-max(age, 0.0) * 3.6);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float beat = 1.0 + 0.12 * sin(uTime * 3.0 + node.z * 40.0);
  gl_PointSize = clamp(uSize * node.y * beat * (1.0 + 2.4 * vHot) * uScale / max(0.05, -mv.z), 0.0, 420.0) * vOn;
  gl_Position = projectionMatrix * mv;
}
`;

export const NODE_FRAG = /* glsl */ `
uniform float uGain;
varying float vHot;
varying float vOn;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float core = smoothstep(0.26, 0.16, d);
  float halo = exp(-d * d * 7.0) * (1.0 - smoothstep(0.8, 1.0, d));
  float ring = exp(-pow((d - (0.95 - 0.75 * vHot)) / 0.05, 2.0)) * vHot;
  vec3 c = vec3(1.0, 0.86, 0.58) * core * 2.0 + vec3(1.0, 0.58, 0.12) * halo * (0.55 + 1.6 * vHot) + vec3(1.0, 0.72, 0.30) * ring;
  gl_FragColor = vec4(c * uGain * vOn, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Seizure arcs
// ---------------------------------------------------------------------------
export const ARC_VERT = /* glsl */ `
attribute vec3 center;
attribute vec3 info;
attribute vec2 timing;
uniform float uTime;
uniform float uSpread;
varying float vA;
varying float vNv;
varying float vSeed;
float hash(float x) { return fract(sin(x * 127.1) * 43758.5453); }
void main() {
  float tick = floor(uTime * 13.0 + info.z * 5.0);
  float on = step(0.52, hash(tick + info.z * 311.0));
  float k = fract(uTime * 13.0 + info.z * 5.0);
  float reach = smoothstep(timing.x, timing.x + 0.12, uSpread);
  vA = on * reach * (1.0 - 0.7 * k);
  vSeed = info.z;
  float rad = info.y * (0.35 + 0.65 * sin(3.14159 * clamp(info.x, 0.03, 0.97))) * step(0.001, vA);
  vec4 mv = modelViewMatrix * vec4(center + normal * rad, 1.0);
  vNv = clamp(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)), 0.0, 1.0);
  gl_Position = projectionMatrix * mv;
}
`;

export const ARC_FRAG = /* glsl */ `
uniform float uGain;
varying float vA;
varying float vNv;
varying float vSeed;
void main() {
  if (vA < 0.01) discard;
  vec3 c = mix(vec3(1.0, 0.05, 0.012), vec3(1.0, 0.30, 0.045), vSeed);
  gl_FragColor = vec4((c * 3.2 + vec3(1.0, 0.42, 0.16) * pow(vNv, 4.0) * 1.5) * vA * uGain, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Shatter dust + floating motes (both with cheap depth of field)
// ---------------------------------------------------------------------------
export const SHATTER_VERT = /* glsl */ `
attribute float order;
attribute vec3 rnd;
uniform float uTime;
uniform float uAge;      // seconds since the shatter began
uniform float uSpan;     // seconds the dissolve front needs to cross the hemisphere
uniform float uPower;
uniform float uLinger;   // how long the dust stays visible
uniform float uHollow;   // 0..1: dust that keeps the outline of the missing half
uniform float uScale;
uniform float uSize;
uniform float uFocus;
uniform float uDof;
uniform float uSide;
varying float vA;
varying float vSoft;
varying float vRnd;
void main() {
  float age = max(0.0, uAge - order * uSpan);
  vec3 jit = rnd * 2.0 - 1.0;
  vec3 dir = normal * 0.42 + vec3(uSide * 0.85, 0.16, 0.0) + jit * 0.62;
  float burst = 1.0 - exp(-age * 2.1);
  vec3 p = position + dir * uPower * (0.55 + 0.9 * rnd.x) * (0.62 * burst + 0.10 * age);
  p += 0.09 * burst * vec3(sin(age * 1.3 + rnd.y * 30.0), cos(age * 1.1 + rnd.z * 30.0), sin(age * 0.9 + rnd.x * 30.0));
  p.y += 0.05 * age * rnd.z;
  p = mix(p, position + jit * 0.012 + dir * pow(rnd.x, 7.0) * 0.6 * (1.0 + 0.05 * sin(uTime + rnd.x * 20.0)), uHollow);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float depth = max(0.05, -mv.z);
  float coc = clamp(abs(depth - uFocus) * uDof, 0.0, 4.0);
  float sparkle = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(uTime * (3.0 + rnd.x * 6.0) + rnd.y * 60.0), 2.0);
  float life = step(0.0001, age) * exp(-age / uLinger);
  vA = mix(life, 0.55, uHollow) * sparkle / (1.0 + coc * coc * 0.7);
  vSoft = clamp(coc * 0.5, 0.0, 1.0);
  vRnd = rnd.z;
  gl_PointSize = clamp(uSize * (0.35 + 1.5 * pow(rnd.y, 3.0)) * (1.0 + coc) * uScale / depth, 0.0, 90.0) * step(0.002, vA);
  gl_Position = projectionMatrix * mv;
}
`;

export const DUST_FRAG = /* glsl */ `
uniform float uGain;
varying float vA;
varying float vSoft;
varying float vRnd;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float a = exp(-d * d * mix(7.0, 2.0, vSoft)) * (1.0 - smoothstep(0.85, 1.0, d)) + 0.25 * vSoft * smoothstep(1.0, 0.8, d);
  vec3 c = mix(vec3(1.0, 0.52, 0.10), vec3(1.0, 0.84, 0.58), vRnd);
  gl_FragColor = vec4(c * a * vA * uGain, 1.0);
}
`;

export const MOTE_VERT = /* glsl */ `
attribute vec3 rnd;
uniform float uTime;
uniform float uScale;
uniform float uSize;
uniform float uFocus;
uniform float uDof;
varying float vA;
varying float vSoft;
varying float vRnd;
void main() {
  vec3 p = position;
  p.y = mod(p.y + uTime * (0.03 + 0.05 * rnd.x) + 2.0, 4.0) - 2.0;
  p.x += 0.10 * sin(uTime * 0.4 + rnd.y * 40.0);
  p.z += 0.10 * cos(uTime * 0.33 + rnd.z * 40.0);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float depth = max(0.05, -mv.z);
  float coc = clamp(abs(depth - uFocus) * uDof, 0.0, 5.0);
  float edge = smoothstep(2.0, 1.5, abs(p.y));
  vA = edge * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (0.8 + rnd.x * 1.5) + rnd.y * 50.0), 2.0)) / (1.0 + coc * coc * 0.8);
  vA *= smoothstep(0.3, 0.9, depth);
  vSoft = clamp(coc * 0.4, 0.0, 1.0);
  vRnd = rnd.z;
  gl_PointSize = clamp(uSize * (0.5 + rnd.y) * (1.0 + coc) * uScale / depth, 0.0, 120.0);
  gl_Position = projectionMatrix * mv;
}
`;

// ---------------------------------------------------------------------------
// fMRI slices, scanner ring, light plane, backdrop
// ---------------------------------------------------------------------------
export const SLICE_VERT = /* glsl */ `
attribute float radial;
varying float vR;
varying vec2 vXY;
void main() {
  vR = radial;
  vXY = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const SLICE_FRAG = /* glsl */ `
uniform float uOpacity;
uniform float uFlash;
uniform float uSeed;
uniform float uTime;
varying float vR;
varying vec2 vXY;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  float ribbonEdge = 0.80 + 0.09 * (vn(vXY * 26.0 + uSeed * 9.0) - 0.5) * 2.0;
  float ribbon = smoothstep(ribbonEdge - 0.03, ribbonEdge + 0.02, vR);
  float pial = smoothstep(0.965, 0.995, vR);
  // Active blobs, thresholded like a real activation map
  float act = vn(vXY * 6.5 + uSeed * 3.7 + vec2(uTime * 0.12, 0.0)) * 0.65 + vn(vXY * 15.0 - uSeed * 5.0) * 0.35;
  float hot = smoothstep(0.52, 0.72, act);
  float tract = smoothstep(0.06, 0.0, abs(vn(vXY * 8.0 + uSeed) - 0.5)) * (1.0 - ribbon);
  vec3 teal = vec3(0.10, 0.62, 0.52);
  vec3 gold = vec3(1.0, 0.56, 0.10);
  vec3 c = vec3(0.030, 0.050, 0.045) + teal * 0.10 * tract;
  c += teal * ribbon * 0.34 + vec3(0.55, 1.0, 0.88) * pial * 0.42;
  c += gold * hot * (0.16 + 0.62 * ribbon);
  float grid = max(smoothstep(0.93, 1.0, abs(fract(vXY.x * 20.0) - 0.5) * 2.0), smoothstep(0.93, 1.0, abs(fract(vXY.y * 20.0) - 0.5) * 2.0));
  c += teal * grid * 0.07;
  c += vec3(0.7, 1.0, 0.85) * uFlash * (0.08 + 0.55 * ribbon);
  c *= 0.72;
  float a = (0.66 + 0.31 * ribbon) * uOpacity;
  gl_FragColor = vec4(c * uOpacity, a);
}
`;

export const RING_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalMatrix * normal;
  vV = -mv.xyz;
  vUv = uv;
  gl_Position = projectionMatrix * mv;
}
`;

export const RING_FRAG = /* glsl */ `
uniform float uTime;
uniform float uFade;
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
${ENV}
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(vV);
  float nv = clamp(abs(dot(n, v)), 0.0, 1.0);
  float f = 0.06 + 0.8 * pow(1.0 - nv, 2.6);
  vec3 c = studio(reflect(-v, n)) * f * 0.8;
  float seg = smoothstep(0.42, 0.5, abs(fract(vUv.x * 48.0) - 0.5));
  float chase = pow(0.5 + 0.5 * cos((vUv.x - uTime * 0.35) * 6.28318 * 2.0), 8.0);
  c += vec3(0.10, 0.80, 0.64) * (1.0 - seg) * (0.06 + 0.9 * chase) * smoothstep(0.30, 0.02, abs(vUv.y - 0.5));
  float a = 0.12 + 0.55 * f;
  gl_FragColor = vec4(c * uFade, a * uFade);
}
`;

/** Flat additive emitter with a soft cross profile (light blades, telemetry arcs, halos) */
export const EMIT_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const BLADE_FRAG = /* glsl */ `
uniform float uGain;
uniform float uFront;   // 0 = blade tip at the top, 1 = fully down
uniform float uTime;
varying vec2 vUv;
void main() {
  float y = 1.0 - vUv.y;
  float body = smoothstep(uFront, uFront - 0.02, y);
  float tip = exp(-pow((y - uFront) / 0.022, 2.0));
  float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x) * smoothstep(0.0, 0.12, y);
  float shimmer = 0.85 + 0.15 * sin(vUv.x * 9.0 + uTime * 9.0);
  gl_FragColor = vec4(vec3(1.0, 0.66, 0.22) * (body * 0.07 * shimmer + tip * 2.2) * edge * uGain, 1.0);
}
`;

export const ARCBAND_FRAG = /* glsl */ `
uniform float uGain;
uniform float uFrom;
uniform float uSweep;
uniform float uTicks;
uniform vec3 uTint;
varying vec2 vUv;
void main() {
  float a = fract(vUv.x - uFrom);
  float on = step(a, uSweep) * smoothstep(0.0, 0.02, a);
  float ticks = uTicks > 0.5 ? smoothstep(0.30, 0.36, abs(fract(vUv.x * uTicks) - 0.5)) : 1.0;
  float head = exp(-pow((a - uSweep) / 0.006, 2.0)) * 2.0;
  gl_FragColor = vec4(uTint * (on * ticks + head) * uGain, 1.0);
}
`;

export const BACKDROP_FRAG = /* glsl */ `
uniform vec3 uBg;
uniform vec3 uHaze;
uniform float uHazeAmt;
uniform vec2 uHazePos;
uniform float uAspect;
varying vec2 vUv;
void main() {
  vec2 q = vUv - uHazePos;
  q.x *= min(uAspect, 1.0) * 1.35;
  float g = exp(-dot(q, q) * 9.0);
  gl_FragColor = vec4(uBg + uHaze * g * uHazeAmt, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Post: bloom + filmic grade
// ---------------------------------------------------------------------------
export const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

export const BRIGHT_FRAG = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec3 c = vec3(0.0);
  for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++)
    c += min(texture2D(tMap, vUv + (vec2(float(x), float(y)) - 0.5) * 2.0 * uTexel).rgb, vec3(12.0));
  c *= 0.25;
  float l = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(0.45, 1.5, l), 1.0);
}
`;

export const BLUR_FRAG = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tMap, vUv).rgb * 0.227027;
  c += (texture2D(tMap, vUv + uDir * 1.384615).rgb + texture2D(tMap, vUv - uDir * 1.384615).rgb) * 0.316216;
  c += (texture2D(tMap, vUv + uDir * 3.230769).rgb + texture2D(tMap, vUv - uDir * 3.230769).rgb) * 0.070270;
  gl_FragColor = vec4(c, 1.0);
}
`;

export const GRADE_FRAG = /* glsl */ `
uniform sampler2D tMap;
uniform sampler2D tB0;
uniform sampler2D tB1;
uniform sampler2D tB2;
uniform float uBloom;
uniform float uExposure;
uniform float uVignette;
uniform float uFloor;   // quiets the lower third, where captions sit
uniform float uSeed;
varying vec2 vUv;
vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec3 c = texture2D(tMap, vUv).rgb;
  c += (texture2D(tB0, vUv).rgb * 0.55 + texture2D(tB1, vUv).rgb * 0.60 + texture2D(tB2, vUv).rgb * 0.65) * uBloom;
  vec2 q = (vUv - vec2(0.5, 0.54)) * vec2(1.05, 1.0);
  c *= 1.0 - uVignette * smoothstep(0.30, 0.78, length(q));
  c *= 1.0 - uFloor * smoothstep(0.44, 0.20, vUv.y);
  // Half hue-preserving, half per-channel: gold stays gold in the highlights instead of going lemon
  c *= uExposure;
  float m = max(max(c.r, max(c.g, c.b)), 1e-4);
  c = mix(film(c), c / m * film(vec3(m)).r, 0.6);
  c = pow(c, vec3(1.0 / 2.2));
  // Dither away banding in the deep obsidian gradients
  float n = fract(sin(dot(gl_FragCoord.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor = vec4(c + (n - 0.5) / 190.0, 1.0);
}
`;
