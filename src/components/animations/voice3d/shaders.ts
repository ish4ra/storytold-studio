/**
 * StoryTold voice3d: GLSL for the dark acoustic studio look. Everything is shaded in linear light
 * into an HDR target; `VoiceStage` adds depth of field, bloom, tone mapping and gamma.
 */
import * as THREE from 'three';
import { lin } from '../cable3d/shaders';

export { lin };
export const CHARCOAL = '#090C0B';
export const MINT = '#34D399';
export const CORAL = '#F97316';
export const PEARL = '#DDF5EA';

/** Speed of the bone ripple in world units per second, shared by every amber material */
export const BONE_SPEED = 1.15;
/** Where the voice starts: the larynx */
export const THROAT: [number, number, number] = [0, -1.12, 0.16];

const STUDIO = /* glsl */ `
vec3 studio(vec3 r) {
  vec3 c = mix(vec3(0.003, 0.004, 0.004), vec3(0.018, 0.026, 0.023), pow(r.y * 0.5 + 0.5, 1.4));
  // Tall strip softboxes: they draw long clean lines over curved glass
  float az = atan(r.x, r.z);
  float h = smoothstep(-0.25, 0.10, r.y) * smoothstep(0.97, 0.70, r.y);
  c += vec3(1.9, 2.15, 2.05) * h * (smoothstep(0.085, 0.045, abs(az + 0.62)) + 0.45 * smoothstep(0.03, 0.012, abs(az + 0.80)));
  c += vec3(0.30, 0.80, 0.58) * h * smoothstep(0.10, 0.04, abs(az - 1.05));
  c += vec3(0.70, 0.26, 0.07) * smoothstep(0.90, 0.98, dot(r, normalize(vec3(-0.25, -0.45, -0.85))));
  return c;
}
`;

/** Amber bass surges climbing through bone. uSurge = (start time a, start time b, idle level, strength) */
export const RIPPLE = /* glsl */ `
uniform vec4 uSurge;
uniform vec3 uThroat;
uniform vec4 uEar;      // xyz of the cochlea + how strongly it gathers the energy
float surge(float d, float age, float speed) {
  float front = age * speed;
  float on = step(0.0, age) * smoothstep(front + 0.03, front - 0.10, d);
  float edge = exp(-pow((d - front) / 0.10, 2.0)) * step(0.0, age);
  float tail = exp(-max(front - d, 0.0) * 0.55);
  float w = pow(0.5 + 0.5 * sin((d - front) * 17.0 + 1.2), 4.0);
  return on * tail * (0.05 + 1.15 * w) + 1.5 * edge * exp(-front * 0.22);
}
float bass(vec3 p, float t) {
  float d = length(p - uThroat);
  float s = surge(d, t - uSurge.x, ${BONE_SPEED.toFixed(2)}) + surge(d, t - uSurge.y, ${BONE_SPEED.toFixed(2)});
  float idle = uSurge.z * (0.06 + 0.94 * pow(0.5 + 0.5 * sin(d * 15.0 - t * 8.5), 4.0));
  float gather = 1.0 + uEar.w * exp(-dot(p - uEar.xyz, p - uEar.xyz) * 9.0);
  return (s + idle) * uSurge.w * gather;
}
`;

export const BODY_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalMatrix * normal;
  vV = -mv.xyz;
  vP = position;
  gl_Position = projectionMatrix * mv;
}
`;

// ---------------------------------------------------------------- glass skin
export const SKIN_FRAG = /* glsl */ `
uniform float uTime;
uniform float uGain;
uniform float uRim;
uniform float uBack;      // 1 = far wall of the glass, drawn first and dimmer
uniform vec3 uTint;
uniform vec3 uMint;
uniform vec3 uAmber;
uniform vec4 uAir;        // mouth glow, ear glow, travelling light, opacity
uniform vec3 uMouth;
uniform vec3 uEarHole;
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
${STUDIO}
${RIPPLE}
void main() {
  vec3 n = normalize(vN) * (uBack > 0.5 ? -1.0 : 1.0);
  vec3 v = normalize(vV);
  float nv = clamp(dot(n, v), 0.0, 1.0);
  float f = pow(1.0 - nv, 2.6);
  float edge = pow(1.0 - nv, 6.0);
  float fade = smoothstep(-1.92, -1.05, vP.y) * smoothstep(1.2, 0.85, abs(vP.x));
  vec3 r = studio(reflect(-v, n));
  // Sculpting light: soft key from the upper front so the features read inside the glass
  float key = max(dot(n, normalize(vec3(0.35, 0.65, 0.55))), 0.0);
  vec3 c = r * (0.05 + 0.75 * f) + uTint * (0.010 + 0.050 * key * key + 0.42 * f * uRim + 0.95 * edge * uRim);
  float dm = length(vP - uMouth);
  float de = length(vec3(abs(vP.x), vP.yz) - uEarHole);
  c += uMint * uAir.x * exp(-dm * 4.2) * (0.35 + 0.65 * f + 0.25 * sin(dm * 34.0 - uTime * 15.0));
  c += uMint * uAir.y * step(0.0, vP.x) * exp(-de * 6.0) * (0.5 + f);
  c += uMint * uAir.z * (0.05 + 0.6 * f) * exp(-dm * 0.9);
  // Bass leaking out through the glass
  c += uAmber * bass(vP, uTime) * (0.035 + 0.30 * f);
  float a = (0.05 + 0.40 * f) * uAir.w;
  float g = fade * uGain * (uBack > 0.5 ? 0.38 : 1.0);
  gl_FragColor = vec4(c * g, a * fade * (uBack > 0.5 ? 0.3 : 1.0));
}
`;

// ---------------------------------------------------------------- bone
export const BONE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uGain;
uniform float uOpacity;
uniform vec3 uBone;
uniform vec3 uAmber;
uniform float uCut;       // everything with x > uCut is sliced away
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
${STUDIO}
${RIPPLE}
float h31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z);
}
/** Cranial sutures: the wandering seams where the plates of the skull meet */
float seam(float d, float along) {
  float zig = 0.010 * sin(along * 61.0) + 0.007 * sin(along * 113.0 + 1.7) + 0.012 * sin(along * 17.0);
  return exp(-pow((d + zig) / 0.0065, 2.0));
}
float sutures(vec3 p) {
  float up = smoothstep(0.20, 0.45, p.y);
  float coronal = seam(p.z - 0.20 + 0.22 * (p.y - 0.9), p.y + abs(p.x) * 0.8) * up;
  float squama = seam(length(p.yz - vec2(0.16, 0.06)) - 0.36, atan(p.y, p.z) * 0.4) * smoothstep(0.18, 0.3, p.y);
  float lambda = seam(p.z + 0.62 - 0.35 * (p.y - 0.3), p.y * 1.1 + abs(p.x)) * smoothstep(-0.05, 0.1, p.y) * smoothstep(0.95, 0.8, p.y);
  return max(coronal, max(squama, lambda));
}
void main() {
  if (vP.x > uCut) discard;
  vec3 v = normalize(vV);
  vec3 n = normalize(vN);
  float b = bass(vP, uTime);
  vec3 c;
  if (dot(n, v) < 0.0 && uCut < 1.0 && abs(vP.x - uCut) < 0.35 && !gl_FrontFacing) {
    // Sliced bone: spongy marrow, lit from inside by the bass
    float m = n3(vP * 34.0) * 0.6 + n3(vP * 71.0) * 0.4;
    c = uBone * (0.10 + 0.34 * m) + uAmber * b * (0.7 + 0.9 * m) + uAmber * 0.035;
  } else {
    if (!gl_FrontFacing) n = -n;
    float nv = clamp(dot(n, v), 0.0, 1.0);
    float f = pow(1.0 - nv, 2.2);
    float key = 0.5 + 0.5 * dot(n, normalize(vec3(0.35, 0.65, 0.55)));
    float g = 0.90 + 0.20 * n3(vP * 5.0 + n3(vP * 11.0));
    float su = sutures(vP);
    c = uBone * g * (0.012 + 0.115 * key * key * key + 0.30 * f) * (1.0 - 0.65 * su) + studio(reflect(-v, n)) * (0.015 + 0.16 * f);
    b *= 1.0 + 0.9 * su;
    c += uAmber * b * (0.42 + 1.1 * f) * g;
    // Warm translucency at thin edges
    c += uAmber * 0.05 * f;
  }
  gl_FragColor = vec4(c * uGain * uOpacity, uOpacity);
}
`;

// ---------------------------------------------------------------- inner ear labyrinth
export const LABY_VERT = /* glsl */ `
attribute float aS;       // 0 = base of the coil, 1 = apex; < 0 on the balance canals
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
varying float vS;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalMatrix * normal;
  vV = -mv.xyz;
  vP = position;
  vS = aS;
  gl_Position = projectionMatrix * mv;
}
`;
export const LABY_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uMint;
uniform vec3 uAmber;
uniform vec3 uPearl;
uniform vec4 uLevel;      // mint energy, amber energy, idle glow, opacity
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
varying float vS;
${STUDIO}
void main() {
  vec3 v = normalize(vV);
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
  float f = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 1.7);
  float s = max(vS, 0.0);
  float coil = step(0.0, vS);
  // High notes peak near the base, bass runs all the way to the apex
  float hi = (0.35 + 0.65 * pow(0.5 + 0.5 * sin(s * 95.0 - uTime * 20.0), 2.0)) * exp(-s * 2.4);
  float lo = (0.22 + 0.95 * pow(0.5 + 0.5 * sin(s * 34.0 - uTime * 8.5), 3.0)) * (0.45 + 0.75 * s);
  vec3 c = studio(reflect(-v, n)) * (0.05 + 0.5 * f);
  c += uPearl * uLevel.z * (0.10 + 0.55 * f) * mix(0.35, 1.0, coil) / (1.0 + 1.6 * uLevel.y);
  c += uMint * uLevel.x * hi * coil * (0.18 + 1.2 * f);
  c += uAmber * uLevel.y * lo * coil * (0.10 + 1.25 * f * f + 0.3 * f);
  c += uAmber * uLevel.y * (1.0 - coil) * 0.18 * f;
  gl_FragColor = vec4(c * uLevel.w, (0.10 + 0.5 * f) * uLevel.w);
}
`;

// ---------------------------------------------------------------- sound rings (instanced)
export const RING_VERT = /* glsl */ `
attribute vec2 aRing;     // angle, tube angle
attribute vec3 iC;
attribute vec4 iU;        // first axis, radius
attribute vec4 iV;        // second axis, tube radius
attribute vec4 iCol;      // color * gain, wobble
attribute vec4 iArc;      // arc centre, half width, dish depth, phase
varying vec3 vCol;
varying float vEdge;
varying vec3 vN;
varying vec3 vVw;
void main() {
  float a = aRing.x;
  vec3 u = iU.xyz, w = iV.xyz;
  vec3 ax = cross(u, w);
  float wob = 1.0 + iCol.w * sin(a * 9.0 + iArc.w) + iCol.w * 0.6 * sin(a * 14.0 - iArc.w * 1.4);
  float d = abs(mod(a - iArc.x + 3.14159265, 6.2831853) - 3.14159265);
  float fade = iArc.y > 3.1 ? 1.0 : smoothstep(iArc.y, iArc.y * 0.35, d);
  vec3 rad = cos(a) * u + sin(a) * w;
  float r = iU.w * wob;
  float th = iV.w * (0.25 + 0.75 * fade);
  vec3 nrm = cos(aRing.y) * rad + sin(aRing.y) * ax;
  vec3 p = iC + rad * r + ax * iArc.z + nrm * th;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalMatrix * nrm;
  vVw = -mv.xyz;
  vCol = iCol.rgb;
  vEdge = fade;
  gl_Position = projectionMatrix * mv;
}
`;
export const RING_FRAG = /* glsl */ `
varying vec3 vCol;
varying float vEdge;
varying vec3 vN;
varying vec3 vVw;
void main() {
  float nv = clamp(abs(dot(normalize(vN), normalize(vVw))), 0.0, 1.0);
  vec3 c = vCol * (0.30 + 0.95 * nv * nv) + vec3(dot(vCol, vec3(0.33))) * 0.55 * pow(nv, 8.0);
  gl_FragColor = vec4(c * vEdge, 1.0);
}
`;

// ---------------------------------------------------------------- displaced wave strands
export const STRAND_VERT = /* glsl */ `
attribute float aS;       // 0..1 along the curve
attribute float aA;       // tube angle
attribute vec3 aN;        // displacement axis
attribute vec3 aB;
uniform float uTime;
uniform float uAmp;
uniform float uFreq;      // full cycles along the curve
uniform float uSpeed;     // cycles per second
uniform float uRadius;
uniform float uPhase;
uniform float uTwist;     // turns the displacement axis around the curve
uniform vec2 uAmp2;       // second harmonic: amplitude, frequency
uniform vec2 uEnv;        // taper at each end
uniform float uGlitch;
varying vec3 vNn;
varying vec3 vVw;
varying float vS;
varying float vH;
float h11(float p) { return fract(sin(p * 127.1) * 43758.5453); }
void main() {
  float env = smoothstep(0.0, max(uEnv.x, 1e-4), aS) * smoothstep(0.0, max(uEnv.y, 1e-4), 1.0 - aS);
  float ph = (aS * uFreq - uTime * uSpeed + uPhase) * 6.2831853;
  float h = sin(ph) + uAmp2.x * sin(ph * uAmp2.y + 0.7);
  float slice = floor(aS * 46.0);
  h += uGlitch * (h11(slice + floor(uTime * 24.0) * 3.1) - 0.5) * 3.2;
  float tw = uTwist;
  vec3 dir = cos(tw) * aN + sin(tw) * aB;
  float rad = uRadius * (0.35 + 0.65 * env);
  vec3 nrm = cos(aA) * aN + sin(aA) * aB;
  vec3 p = position + dir * h * uAmp * env + nrm * rad;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vNn = normalMatrix * nrm;
  vVw = -mv.xyz;
  vS = aS;
  vH = h;
  gl_Position = projectionMatrix * mv;
}
`;
export const STRAND_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uCore;
uniform float uGain;
uniform vec2 uReveal;     // visible between these two positions along the curve
varying vec3 vNn;
varying vec3 vVw;
varying float vS;
varying float vH;
void main() {
  float nv = clamp(abs(dot(normalize(vNn), normalize(vVw))), 0.0, 1.0);
  float on = smoothstep(uReveal.x, uReveal.x + 0.03, vS) * smoothstep(uReveal.y, uReveal.y - 0.03, vS);
  if (on < 0.003) discard;
  vec3 c = uColor * (0.22 + 0.95 * nv * nv) + uCore * 0.8 * pow(nv, 7.0);
  c *= 0.75 + 0.35 * abs(vH);
  gl_FragColor = vec4(c * uGain * on, 1.0);
}
`;

// ---------------------------------------------------------------- voice note bars
export const BAR_VERT = /* glsl */ `
attribute vec4 iBar;      // x, height, half width, played (0..1)
attribute vec4 iFx;       // y offset, x offset, gain, z
uniform float uMirror;
varying vec3 vNn;
varying vec3 vVw;
varying float vY;
varying float vPlayed;
varying float vGain;
void main() {
  float hw = iBar.z;
  float half_ = max(iBar.y - hw, 0.0);
  vec3 p = position * hw;
  p.y += (position.y >= 0.0 ? 1.0 : -1.0) * half_;
  vY = p.y / max(iBar.y, 1e-3);
  p += vec3(iBar.x + iFx.y, iFx.x, iFx.w);
  vNn = normalMatrix * normal;
  if (uMirror > 0.5) p.y = -2.5 - p.y;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vVw = -mv.xyz;
  vPlayed = iBar.w;
  vGain = iFx.z;
  gl_Position = projectionMatrix * mv;
}
`;
export const BAR_FRAG = /* glsl */ `
uniform vec3 uMint;
uniform vec3 uPearl;
uniform float uMirror;
uniform float uFade;
varying vec3 vNn;
varying vec3 vVw;
varying float vY;
varying float vPlayed;
varying float vGain;
${STUDIO}
void main() {
  vec3 n = normalize(vNn), v = normalize(vVw);
  float nv = clamp(dot(n, v), 0.0, 1.0);
  float f = pow(1.0 - nv, 2.5);
  vec3 idle = uMint * (0.05 + 0.10 * nv);
  vec3 hot = uMint * (0.42 + 1.25 * nv * nv + 0.4 * abs(vY)) + uPearl * 0.22 * pow(nv, 6.0);
  vec3 c = mix(idle, hot, vPlayed) * vGain + studio(reflect(-v, n)) * (0.05 + 0.45 * f);
  float a = 1.0;
  if (uMirror > 0.5) { a = 0.16 * smoothstep(1.3, -0.3, -vY + 0.2); c *= a; }
  gl_FragColor = vec4(c * uFade, 1.0);
}
`;

// ---------------------------------------------------------------- hair cells
export const HAIR_VERT = /* glsl */ `
attribute vec3 iP;
attribute vec4 iD;        // direction, position along the coil
uniform float uTime;
uniform vec4 uLevel;      // mint, amber, idle, scale
varying float vH;
varying float vS;
varying float vE;
void main() {
  float s = iD.w;
  float hi = uLevel.x * exp(-pow((s - 0.12) / 0.16, 2.0)) * sin(s * 190.0 - uTime * 44.0);
  float lo = uLevel.y * smoothstep(0.05, 0.75, s) * sin(s * 44.0 - uTime * 15.0);
  vec3 side = normalize(cross(iD.xyz, vec3(0.31, 0.2, 0.93)));
  vec3 fwd = cross(side, iD.xyz);
  float y = position.y;
  float k = uLevel.w * (1.0 - 0.62 * s);
  vec3 p = iP + (side * position.x + fwd * position.z + iD.xyz * y) * k;
  p += side * y * y * k * (0.45 * hi + 0.65 * lo);
  vH = y;
  vS = s;
  vE = abs(hi) + abs(lo) * 1.2;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;
export const HAIR_FRAG = /* glsl */ `
uniform vec3 uMint;
uniform vec3 uAmber;
uniform vec3 uPearl;
uniform vec4 uLevel;
varying float vH;
varying float vS;
varying float vE;
void main() {
  float bassy = smoothstep(0.12, 0.45, vS) * step(0.02, uLevel.y);
  vec3 tint = mix(uMint * step(0.01, uLevel.x), uAmber, bassy);
  vec3 c = uPearl * uLevel.z * (0.10 + 0.5 * vH) + tint * vE * (0.2 + 1.7 * vH * vH);
  gl_FragColor = vec4(c, 1.0);
}
`;

// ---------------------------------------------------------------- dust in the studio light
export const DUST_VERT = /* glsl */ `
attribute vec4 aRnd;
uniform float uTime;
uniform float uPx;
uniform vec3 uBox;
uniform vec3 uCenter;
uniform float uSize;
varying float vA;
void main() {
  vec3 p = position + 0.12 * vec3(sin(uTime * 0.31 + aRnd.x * 40.0), 0.35 * uTime + cos(uTime * 0.27 + aRnd.y * 40.0), sin(uTime * 0.23 + aRnd.z * 40.0));
  p = uCenter + (fract((p - uCenter) / uBox + 0.5) - 0.5) * uBox;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float d = max(-mv.z, 0.001);
  float px = uSize * (0.4 + 1.6 * aRnd.w * aRnd.w) * uPx / d;
  float big = max(px, 1.4);
  vA = min(1.0, (px * px) / (big * big)) * (0.2 + 0.8 * aRnd.x) * smoothstep(0.15, 0.8, d) / (1.0 + pow(px / 22.0, 2.0));
  gl_PointSize = min(big, 60.0);
  gl_Position = projectionMatrix * mv;
}
`;
export const DUST_FRAG = /* glsl */ `
uniform vec3 uColor;
varying float vA;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = exp(-r * r * 4.0) - 0.018;
  if (a <= 0.0) discard;
  gl_FragColor = vec4(uColor * a * vA, 1.0);
}
`;

// ---------------------------------------------------------------- soft light sprites
export const GLOW_VERT = /* glsl */ `
uniform vec3 uPos;
uniform float uSize;
varying vec2 vQ;
void main() {
  vQ = position.xy * 2.0;
  vec4 mv = viewMatrix * modelMatrix * vec4(uPos, 1.0);
  mv.xy += position.xy * uSize;
  gl_Position = projectionMatrix * mv;
}
`;
export const GLOW_FRAG = /* glsl */ `
uniform vec3 uColor;
varying vec2 vQ;
void main() {
  float r2 = dot(vQ, vQ);
  if (r2 > 1.0) discard;
  float a = exp(-r2 * 4.5) * (1.0 - r2);
  gl_FragColor = vec4(uColor * a, 1.0);
}
`;

// ---------------------------------------------------------------- screen-space passes
export const BACKDROP_FRAG = /* glsl */ `
uniform vec3 uBase;
uniform vec3 uGlowA;
uniform vec3 uGlowB;
uniform vec4 uPos;        // glow a xy, glow b xy
uniform float uAspect;
varying vec2 vUv;
void main() {
  vec3 c = uBase * mix(0.55, 1.35, smoothstep(0.0, 1.0, vUv.y));
  vec2 a = (vUv - uPos.xy) * vec2(uAspect, 1.0) / 0.52;
  vec2 b = (vUv - uPos.zw) * vec2(uAspect, 1.0) / 0.46;
  c += uGlowA * exp(-dot(a, a) * 2.0) + uGlowB * exp(-dot(b, b) * 2.0);
  gl_FragColor = vec4(c, 1.0);
}
`;

export const GRADE_FRAG = /* glsl */ `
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
uniform float uSeed;
uniform float uSplit;     // glitch: horizontal channel tearing in UV units
varying vec2 vUv;
vec3 safe(vec3 c, float top) {
  return vec3(c.r > 0.0 ? min(c.r, top) : 0.0, c.g > 0.0 ? min(c.g, top) : 0.0, c.b > 0.0 ? min(c.b, top) : 0.0);
}
float h11(float p) { return fract(sin(p * 127.1) * 43758.5453); }
vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec2 uv = vUv;
  if (uSplit > 0.0) uv.x += uSplit * (h11(floor(vUv.y * 38.0) + uSeed) - 0.5) * step(0.55, h11(floor(vUv.y * 11.0) + uSeed * 1.7));
  vec3 c = safe(texture2D(tMap, uv).rgb, 60.0);
  if (uDof > 0.5) { vec4 b = texture2D(tDof, uv); c = mix(c, b.rgb, b.a); }
  c += (texture2D(tB0, uv).rgb * 0.50 + texture2D(tB1, uv).rgb * 0.55 + texture2D(tB2, uv).rgb * 0.60) * uBloom;
  c *= 1.0 - uVignette * smoothstep(0.34, 0.82, length(vUv - vec2(0.5, 0.54)));
  c *= 1.0 - uFloor * smoothstep(0.32, 0.14, vUv.y);
  c *= uExposure;
  float m = max(max(c.r, max(c.g, c.b)), 1e-4);
  c = mix(film(c), c / m * film(vec3(m)).r, 0.8);
  // Blacks settle on studio charcoal #090C0B
  c = pow(c, vec3(1.0 / 2.2));
  c = max(c, vec3(0.0)) * (1.0 - vec3(0.035, 0.047, 0.043)) + vec3(0.035, 0.047, 0.043);
  float n = fract(sin(dot(gl_FragCoord.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor = vec4(c + (n - 0.5) / 150.0, 1.0);
}
`;

/** Light that adds onto whatever is behind it, plus a little absorption through alpha */
export const glass = (extra: Partial<THREE.ShaderMaterialParameters> = {}): Partial<THREE.ShaderMaterialParameters> => ({
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  ...extra,
});
export const light = (extra: Partial<THREE.ShaderMaterialParameters> = {}): Partial<THREE.ShaderMaterialParameters> => ({
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  ...extra,
});
