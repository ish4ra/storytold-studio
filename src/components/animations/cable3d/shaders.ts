/**
 * StoryTold cable3d: GLSL for the deep-sea industrial look. Everything is shaded in linear light into an
 * HDR target; `CableStage` adds depth of field, bloom, tone mapping and gamma.
 */
import * as THREE from 'three';

export const ABYSS = '#030B0F';
export const CYAN = '#06B6D4';
export const COPPER = '#F97316';
export const FIBER_WHITE = '#E0F2FE';

/** sRGB hex -> linear vec3 */
export function lin(hex: string, gain = 1): THREE.Vector3 {
  const c = new THREE.Color().setStyle(hex, THREE.SRGBColorSpace);
  return new THREE.Vector3(c.r, c.g, c.b).multiplyScalar(gain);
}

export const NOISE = /* glsl */ `
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; }
  return s;
}
`;

/** Procedural reflections of a dark dive-lit studio: icy strip, cyan softbox, copper kicker */
const ENV = /* glsl */ `
vec3 studio(vec3 r) {
  vec3 c = mix(vec3(0.001, 0.005, 0.008), vec3(0.006, 0.035, 0.05), pow(r.y * 0.5 + 0.5, 1.5));
  c += vec3(2.4, 3.2, 3.6) * smoothstep(0.90, 0.97, dot(r, normalize(vec3(-0.35, 0.80, 0.45))));
  c += vec3(0.05, 0.75, 1.0) * smoothstep(0.62, 0.95, dot(r, normalize(vec3(0.75, 0.25, 0.60))));
  c += vec3(1.1, 0.36, 0.06) * smoothstep(0.86, 0.98, dot(r, normalize(vec3(0.10, -0.55, -0.80))));
  return c;
}
`;

/** Light packets racing toward +s. `uFreq` = packets per unit, `uSpeed` = packets per second. */
export const PULSE = /* glsl */ `
float packet(float s, float t, float freq, float speed, float seed) {
  float a = fract(s * freq - t * speed + seed);
  float b = fract(s * freq * 0.43 - t * speed * 0.62 + seed * 3.7);
  float pa = pow(a, 16.0) * (1.0 - smoothstep(0.975, 1.0, a));
  float pb = pow(b, 34.0) * (1.0 - smoothstep(0.985, 1.0, b));
  return pa * 1.25 + pb * 1.5;
}
`;

// ---------------------------------------------------------------- glass fibers
export const FIBER_VERT = /* glsl */ `
attribute float aS;
attribute float aSeed;
attribute vec3 aAxis;
varying vec3 vT;
varying vec3 vN;
varying vec3 vV;
varying float vS;
varying float vSeed;
varying float vDist;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalMatrix * normal;
  vT = normalMatrix * aAxis;
  vV = -mv.xyz;
  vS = aS;
  vSeed = aSeed;
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;

export const FIBER_FRAG = /* glsl */ `
uniform float uTime;
uniform float uFreq;
uniform float uSpeed;
uniform float uGain;
uniform float uIdle;
uniform float uFront;   // light has only reached s < uFront
uniform float uFog;
uniform vec3 uCyan;
uniform vec3 uWhite;
varying vec3 vN;
varying vec3 vV;
varying float vS;
varying float vSeed;
varying float vDist;
varying vec3 vT;
${ENV}
${PULSE}
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(vV);
  vec3 ax = normalize(vT);
  // Position across the fiber (1 = centre line), independent of how steeply we look down it
  float cap = smoothstep(0.7, 0.9, abs(dot(n, ax)));
  float nv = mix(clamp(dot(n, normalize(v - ax * dot(v, ax) + 1e-4)), 0.0, 1.0), 1.0, cap);
  float off = sqrt(max(0.0, 1.0 - nv * nv));
  float lit = smoothstep(0.0, 1.2, uFront - vS);
  float p = packet(vS, uTime, uFreq, uSpeed * (0.85 + 0.3 * fract(vSeed * 7.3)), vSeed) * lit;
  float core = 1.0 - smoothstep(0.16, 0.42, off);
  float halo = exp(-off * off * 3.2);
  // Clear glass: near-black body, two crisp refracted edge lines, one icy specular streak
  vec3 r = studio(reflect(-v, n));
  float f = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0);
  vec3 c = vec3(dot(r, vec3(0.3, 0.5, 0.2))) * uWhite * (0.05 + 0.35 * f);
  c += uCyan * 0.55 * exp(-pow((off - 0.80) / 0.09, 2.0));
  c += uWhite * 0.28 * exp(-pow((off - 0.95) / 0.035, 2.0));
  c += (uCyan * 0.10 * halo + (uCyan * 0.8 + uWhite * 0.35) * core) * uIdle * lit;
  c += (uWhite * 7.0 * core + uCyan * 7.5 * halo + uCyan * 0.8) * p * uGain;
  c *= exp(-max(vDist, 0.0) * uFog);
  gl_FragColor = vec4(c, 1.0);
}
`;

// ---------------------------------------------------------------- translucent gel tube
export const GEL_FRAG = /* glsl */ `
uniform float uTime;
uniform float uFreq;
uniform float uSpeed;
uniform float uGlow;
uniform vec3 uCyan;
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
${ENV}
${PULSE}
void main() {
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 v = normalize(vV);
  float nv = clamp(dot(n, v), 0.0, 1.0);
  float f = pow(1.0 - nv, 2.2);
  float p = packet(vP.x, uTime, uFreq, uSpeed, 0.31);
  vec3 c = studio(reflect(-v, n)) * (0.10 + 0.9 * f);
  c += uCyan * (0.10 + 0.55 * f + 1.1 * p * (0.4 + nv)) * uGlow;
  float a = clamp(0.16 + 0.75 * f, 0.0, 1.0);
  gl_FragColor = vec4(c, a);
}
`;
export const LOCAL_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
varying vec2 vUv;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalMatrix * normal;
  vV = -mv.xyz;
  vP = position;
  vUv = uv;
  gl_Position = projectionMatrix * mv;
}
`;

// ---------------------------------------------------------------- marine snow
export const SNOW_VERT = /* glsl */ `
attribute vec4 aRnd;
uniform float uTime;
uniform float uPx;
uniform float uSize;
uniform vec3 uBox;
uniform vec3 uCenter;
uniform vec3 uDrift;
uniform float uFog;
varying float vA;
void main() {
  vec3 p = position + uDrift * uTime + 0.10 * vec3(sin(uTime * 0.5 + aRnd.x * 40.0), cos(uTime * 0.4 + aRnd.y * 40.0), sin(uTime * 0.6 + aRnd.z * 40.0));
  p = uCenter + (fract((p - uCenter) / uBox + 0.5) - 0.5) * uBox;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float d = max(-mv.z, 0.001);
  vec3 e = abs(p - uCenter) / uBox * 2.0;
  float edge = 1.0 - smoothstep(0.75, 1.0, max(e.x, max(e.y, e.z)));
  float px = uSize * (0.35 + 1.5 * aRnd.w * aRnd.w * aRnd.w) * uPx / d;
  float big = max(px, 1.3);
  vA = edge * exp(-d * uFog) * min(1.0, (px * px) / (big * big)) * (0.35 + 0.65 * aRnd.x) * smoothstep(0.12, 0.6, d);
  // Out-of-focus flakes near the lens grow large, so keep their energy low
  vA *= 1.0 / (1.0 + pow(px / 26.0, 2.0));
  gl_PointSize = min(big, 90.0);
  gl_Position = projectionMatrix * mv;
}
`;
export const SNOW_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uGain;
varying float vA;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = exp(-r * r * 4.0) - 0.018;
  if (a <= 0.0) discard;
  gl_FragColor = vec4(uColor * a * vA * uGain, 1.0);
}
`;

// ---------------------------------------------------------------- seabed lit by the cable itself
export const SEABED_VERT = /* glsl */ `
varying vec3 vW;
varying vec3 vN;
varying float vDist;
void main() {
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    n = mat3(instanceMatrix) * n;
  #endif
  vec4 w = modelMatrix * p;
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * n);
  vec4 mv = viewMatrix * w;
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;
export const SEABED_FRAG = /* glsl */ `
uniform float uTime;
uniform float uFreq;
uniform float uSpeed;
uniform float uGlow;        // light thrown by the cable
uniform float uAmbient;
uniform float uFog;
uniform float uWidth;
uniform float uGrain;
uniform vec3 uCyan;
uniform vec3 uFogColor;
uniform vec4 uLamp;         // xyz + intensity: a single dive lamp
uniform vec3 uLampColor;
uniform float uLampFall;
uniform vec4 uPulse;        // x, strength, width, unused: a travelling flash along the cable
uniform sampler2D uPath;    // (z, y, s) of the cable, indexed by x
uniform vec2 uPathX;        // x range of that table
varying vec3 vW;
varying vec3 vN;
varying float vDist;
${NOISE}
${PULSE}
float bump(vec2 p) {
  float r = sin(p.x * 5.2 + 2.6 * vnoise(p * 0.7) + p.y * 1.1);
  return 0.030 * r + 0.10 * fbm(p * 2.3) + 0.035 * vnoise(p * 19.0);
}
void main() {
  vec3 n = normalize(vN);
  vec2 q = vW.xz;
  float e = 0.012 + max(vDist, 0.0) * 0.0009;
  float b0 = bump(q);
  n = normalize(n + uGrain * vec3(b0 - bump(q + vec2(e, 0.0)), 0.0, b0 - bump(q + vec2(0.0, e))) / e * exp(-max(vDist, 0.0) * 0.035));
  float grain = 0.72 + 0.5 * vnoise(q * 34.0) * exp(-max(vDist, 0.0) * 0.12) + 0.35 * (fbm(q * 1.4) - 0.5);
  vec3 albedo = vec3(0.30, 0.37, 0.38) * grain;

  float u = clamp((vW.x - uPathX.x) / (uPathX.y - uPathX.x), 0.0, 1.0);
  vec4 path = texture2D(uPath, vec2(u, 0.5));
  vec3 to = vec3(0.0, path.y + 0.10 - vW.y, path.x - vW.z);
  float d = length(to);
  float p = 0.0;
  for (int i = 0; i < 4; i++) p += packet(path.z, uTime, uFreq, uSpeed, float(i) * 0.27 + 0.1);
  float flash = uPulse.y * exp(-pow((vW.x - uPulse.x) / uPulse.z, 2.0));
  float fall = 1.0 / (1.0 + pow(d / uWidth, 2.0) * (1.0 + d * 0.4));
  float dif = 0.22 + 0.78 * max(dot(n, to / max(d, 0.001)), 0.0);
  vec3 light = uCyan * uGlow * (0.55 + 1.9 * p + 5.0 * flash) * fall * dif;

  vec3 L = uLamp.xyz - vW;
  float ld = length(L);
  light += uLampColor * uLamp.w * max(dot(n, L / ld), 0.0) / (1.0 + uLampFall * ld * ld);
  light += vec3(0.05, 0.20, 0.27) * uAmbient * (0.35 + 0.65 * max(dot(n, normalize(vec3(-0.4, 0.55, -0.7))), 0.0));
  // Contact shadow where the cable presses into the silt
  vec3 c = albedo * light * (1.0 - 0.75 * exp(-pow(d / (uWidth * 0.10), 2.0)));
  c = mix(uFogColor, c, exp(-max(vDist, 0.0) * uFog));
  gl_FragColor = vec4(c, 1.0);
}
`;

// ---------------------------------------------------------------- screen-space passes
export const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

export const BACKDROP_FRAG = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uBottom;
uniform vec3 uHaze;
uniform vec2 uHazePos;
uniform float uHazeSize;
uniform float uAspect;
uniform float uRays;
uniform float uTime;
varying vec2 vUv;
${NOISE}
void main() {
  vec3 c = mix(uBottom, uTop, smoothstep(0.0, 1.0, vUv.y));
  vec2 q = (vUv - uHazePos) * vec2(uAspect, 1.0) / uHazeSize;
  float m = 0.75 + 0.5 * fbm(vUv * vec2(uAspect, 1.0) * 3.0 + vec2(uTime * 0.02, -uTime * 0.012));
  c += uHaze * exp(-dot(q, q) * 2.2) * m;
  if (uRays > 0.0) {
    float a = (vUv.x - 0.5) * uAspect / (1.6 - vUv.y);
    float ray = pow(vnoise(vec2(a * 13.0 + uTime * 0.10, uTime * 0.12)), 2.0) + 0.6 * pow(vnoise(vec2(a * 29.0 - uTime * 0.14, 4.0)), 3.0);
    c += uHaze * ray * uRays * smoothstep(0.15, 1.0, vUv.y);
  }
  gl_FragColor = vec4(c, 1.0);
}
`;

/** One bad sample (NaN, negative or runaway) must never reach the bloom, where it would become a disc */
const SAFE = /* glsl */ `
vec3 safe(vec3 c, float top) {
  return vec3(c.r > 0.0 ? min(c.r, top) : 0.0, c.g > 0.0 ? min(c.g, top) : 0.0, c.b > 0.0 ? min(c.b, top) : 0.0);
}`;

/** Half-resolution gather blur; alpha carries the circle of confusion */
export const DOF_FRAG = /* glsl */ `
uniform sampler2D tMap;
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform float uNear;
uniform float uFar;
uniform float uFocus;
uniform float uAperture;  // blur radius in full-res pixels at infinity
uniform float uLod;
varying vec2 vUv;
${SAFE}
float viewZ(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  return uNear * uFar / (uFar - d * (uFar - uNear));
}
float coc(vec2 uv) { return clamp(abs(1.0 - uFocus / viewZ(uv)) * uAperture, 0.0, uAperture * 1.7); }
void main() {
  float c0 = coc(vUv);
  vec3 sum = safe(textureLod(tMap, vUv, uLod * 0.5).rgb, 14.0);
  float w = 1.0;
  float widest = c0;
  for (int i = 0; i < 28; i++) {
    float r = sqrt((float(i) + 0.5) / 28.0);
    float a = float(i) * 2.399963;
    vec2 off = vec2(cos(a), sin(a)) * r * uAperture * 1.5;
    vec2 uv = vUv + off * uTexel;
    float c = coc(uv);
    float k = smoothstep(r * uAperture * 1.5 - 1.5, r * uAperture * 1.5 + 1.5, max(c, 0.0));
    sum += safe(textureLod(tMap, uv, uLod).rgb, 14.0) * k;
    w += k;
    widest = max(widest, c * k);
  }
  gl_FragColor = vec4(sum / w, smoothstep(0.8, 3.5, widest));
}
`;

export const BRIGHT_FRAG = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uTexel;
varying vec2 vUv;
${SAFE}
void main() {
  vec3 c = vec3(0.0);
  for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++)
    c += safe(texture2D(tMap, vUv + (vec2(float(x), float(y)) - 0.5) * 2.0 * uTexel).rgb, 12.0);
  c *= 0.25;
  float l = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(0.55, 1.7, l), 1.0);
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
varying vec2 vUv;
${SAFE}
vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec3 c = safe(texture2D(tMap, vUv).rgb, 60.0);
  if (uDof > 0.5) { vec4 b = texture2D(tDof, vUv); c = mix(c, b.rgb, b.a); }
  c += (texture2D(tB0, vUv).rgb * 0.50 + texture2D(tB1, vUv).rgb * 0.55 + texture2D(tB2, vUv).rgb * 0.60) * uBloom;
  vec2 q = (vUv - vec2(0.5, 0.54)) * vec2(1.0, 1.0);
  c *= 1.0 - uVignette * smoothstep(0.32, 0.80, length(q));
  c *= 1.0 - uFloor * smoothstep(0.30, 0.14, vUv.y);
  c *= uExposure;
  float m = max(max(c.r, max(c.g, c.b)), 1e-4);
  c = mix(film(c), c / m * film(vec3(m)).r, 0.35);
  // Abyssal lift: blacks settle on #030B0F, never on dead grey
  c = pow(c, vec3(1.0 / 2.2));
  c = max(c, vec3(0.0)) * (1.0 - vec3(0.012, 0.043, 0.059)) + vec3(0.012, 0.043, 0.059);
  float n = fract(sin(dot(gl_FragCoord.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor = vec4(c + (n - 0.5) / 170.0, 1.0);
}
`;
