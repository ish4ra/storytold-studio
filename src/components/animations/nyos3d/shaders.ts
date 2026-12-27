/**
 * StoryTold nyos3d: GLSL for the topographic relief look. Matte ash card terraces, warm bone contour edges, one
 * raking dawn light. Everything is shaded in linear light into an HDR target; `NyosStage` composites and grades it.
 */
import { lin, NOISE } from '../cable3d/shaders';

export const CHARCOAL = '#0C0A09';
export const BONE = '#F5F5F4';
export const RUST = '#DC2626';
export const EMBER = '#EA580C';
export const MIST = '#E5E7EB';

export const PALETTE = {
  uBone: { value: lin('#F1EADD') },
  uRust: { value: lin(RUST) },
  uDeepRed: { value: lin('#5E0B0B') },
  uEmber: { value: lin(EMBER) },
  uMistCol: { value: lin(MIST) },
};
export const MAX_RINGS = 12;

/** Sun shadow, distance haze and shared helpers. Every lit material uses it. */
export const WORLD = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSun;
uniform vec3 uSky;
uniform vec3 uGround;
uniform vec3 uHazeCol;
uniform float uHaze;
uniform float uTime;
uniform float uCut;
uniform mat4 uSunMat;
uniform sampler2D tSun;
uniform float uSunTexel;
uniform vec3 uBone;
uniform vec3 uRust;
uniform vec3 uDeepRed;
uniform vec3 uEmber;
uniform vec3 uMistCol;
${NOISE}
float sunlit(vec3 p, vec3 n) {
  vec4 q = uSunMat * vec4(p + n * 0.035 + uSunDir * 0.03, 1.0);
  vec3 s = q.xyz / q.w * 0.5 + 0.5;
  if (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0) return 1.0;
  float l = 0.0;
  for (int i = 0; i < 9; i++) {
    float a = float(i) * 2.4, r = sqrt((float(i) + 0.5) / 9.0) * 2.1;
    l += step(s.z - 0.0009, texture2D(tSun, s.xy + vec2(cos(a), sin(a)) * r * uSunTexel).r);
  }
  return l / 9.0;
}
vec3 haze(vec3 c, float d) { return mix(uHazeCol, c, exp(-pow(max(d, 0.0) * uHaze, 2.0))); }
`;

export const RELIEF_VERT = /* glsl */ `
attribute vec3 aN;
attribute float aH;
varying vec3 vP;
varying vec3 vN;
varying float vH;
varying float vDist;
void main() {
  vP = position;
  vN = aN;
  vH = aH;
  vec4 mv = viewMatrix * vec4(position, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

export const RELIEF_FRAG = /* glsl */ `
${WORLD}
uniform vec3 uLow;
uniform vec3 uHigh;
uniform float uLine;
uniform float uLinePx;
uniform vec4 uRings[${MAX_RINGS}];
uniform float uRingPx;
uniform float uWarm;
varying vec3 vP;
varying vec3 vN;
varying float vH;
varying float vDist;
void main() {
  if (uCut > 0.5 && vP.z > 0.0) discard;
  bool house = vH < -50.0;
  bool tread = !house && vN.y > 0.5;
  vec3 n = tread ? vec3(0.0, 1.0, 0.0) : normalize(vN);
  float e = smoothstep(-4.8, 6.0, vP.y);
  vec3 alb = mix(uLow, uHigh, e * e * 0.7 + e * 0.3);
  // Faint card grain
  alb *= 0.93 + 0.14 * vnoise(vP.xz * 9.0) ;
  float line = 0.0, ao = 1.0;
  if (tread) {
    float k = floor(vP.y / 0.3 + 0.5);
    float f = clamp(vH - k, 0.0, 1.0);
    float w = max(fwidth(vH), 1e-5);
    float g = max(length(vN.xz), 0.06);
    float major = mod(k + 100.0, 5.0) < 0.5 ? 1.0 : 0.0;
    float px = uLinePx * (major > 0.5 ? 1.9 : 1.0);
    line = 1.0 - smoothstep(px - 0.55, px + 0.55, f / w);
    // Where terraces crowd closer than the line, thin the ink instead of flooding
    line *= clamp(0.42 / (w * px), 0.0, 1.0) * (0.42 + 0.58 * major);
    // Soft contact shadow under the next card up, tiny bevel light on this card's own edge
    ao = 1.0 - 0.52 * exp(-(1.0 - f) / g / 0.12);
    alb *= 1.0 + 0.16 * exp(-f / g / 0.05);
  } else if (!house) {
    ao = 0.62 + 0.38 * vH;
    alb *= 0.74;
  } else {
    alb = mix(alb, uBone * 0.5, 0.65);
  }
  float s = max(dot(n, uSunDir), 0.0);
  if (s > 0.0) s *= sunlit(vP, n);
  vec3 c = alb * (uSun * s + mix(uGround, uSky, 0.5 + 0.5 * n.y) * ao);
  c += uBone * line * uLine * (0.35 + 0.65 * smoothstep(0.0, 0.5, s));
  // Survey rings drape over every terrace
  float rp = max(fwidth(vP.x) + fwidth(vP.z), 1e-5) * 0.6;
  for (int i = 0; i < ${MAX_RINGS}; i++) {
    vec4 r = uRings[i];
    if (r.w <= 0.0) continue;
    vec2 q = vP.xz - r.xy;
    float d = length(q);
    if (d > 3.4) continue;
    float a = 1.0 - smoothstep(uRingPx - 0.5, uRingPx + 0.5, abs(d - 0.95) / rp);
    float pr = 0.95 + 1.9 * r.z;
    a = max(a, (1.0 - r.z) * (1.0 - smoothstep(uRingPx * 0.6 - 0.5, uRingPx * 0.6 + 0.5, abs(d - pr) / rp)));
    float tick = step(0.95, d) * step(d, 1.3);
    a = max(a, tick * (1.0 - smoothstep(uRingPx * 0.8 - 0.5, uRingPx * 0.8 + 0.5, min(abs(q.x), abs(q.y)) / rp)));
    c = mix(c, uRust * 1.9, a * r.w);
    c += uRust * 0.10 * r.w * exp(-d * d * 0.9);
  }
  c += uEmber * uWarm * 0.05 * (1.0 - e);
  gl_FragColor = vec4(haze(c, vDist), 1.0);
}`;

export const SUN_FRAG = /* glsl */ `
uniform float uCut;
varying vec3 vP;
void main() { if (uCut > 0.5 && vP.z > 0.0) discard; gl_FragColor = vec4(1.0); }`;

export const PLAIN_VERT = /* glsl */ `
varying vec3 vP;
varying vec3 vN;
varying float vDist;
void main() {
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    n = mat3(instanceMatrix) * n;
  #endif
  p = modelMatrix * p;
  vP = p.xyz;
  vN = normalize(mat3(modelMatrix) * n);
  vec4 mv = viewMatrix * p;
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

/** Siphon pipes, raft collars and the sliding cliff slabs */
export const SOLID_FRAG = /* glsl */ `
${WORLD}
uniform vec3 uAlb;
uniform float uSpec;
uniform float uFlow;
uniform float uGain;
varying vec3 vP;
varying vec3 vN;
varying float vDist;
void main() {
  vec3 n = normalize(vN);
  float s = max(dot(n, uSunDir), 0.0);
  if (s > 0.0 && uSpec < 0.5) s *= sunlit(vP, n);
  vec3 c = uAlb * (uSun * s + mix(uGround, uSky, 0.5 + 0.5 * n.y) + 0.10);
  if (uSpec > 0.5) {
    // Clean white tube: soft body shading, one long highlight, gas racing up inside
    float x = n.x;
    c = uAlb * (0.16 + 0.75 * smoothstep(-1.0, 0.5, -x) * uGain);
    c += vec3(0.9) * exp(-pow((x + 0.45) / 0.16, 2.0)) * uGain;
    float b = pow(vnoise(vec2(vP.x * 9.0, vP.y * 3.2 - uTime * 16.0)), 3.0);
    c += uBone * b * uFlow * 2.4;
  }
  gl_FragColor = vec4(haze(c, vDist), 1.0);
}`;

/** Lake seen from above: calm deep blue, then iron-rust red welling up from the middle */
export const LAKE_FRAG = /* glsl */ `
${WORLD}
uniform float uRed;
uniform float uChurn;
uniform float uSwirl;
uniform float uBoil;
uniform float uOpen;
varying vec3 vP;
varying float vDist;
vec2 twist(vec2 p, float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c) * p; }
void main() {
  if (uCut > 0.5 && vP.z > 0.0) discard;
  vec2 p = vP.xz / 5.2;
  // uOpen: open water without the crater's dark centre
  float r = mix(length(p), 1.0, uOpen);
  // Differential rotation winds the plumes into spirals
  vec2 q = twist(p, uSwirl * (2.6 * exp(-r * 1.7)) + uSwirl * 0.35);
  vec2 w = vec2(fbm(q * 2.3 + 3.1), fbm(q * 2.3 + vec2(8.2, 1.7))) - 0.5;
  float m = fbm(q * 2.7 + w * 2.6 + vec2(0.0, uTime * 0.03));
  float fine = fbm(q * 8.0 + w * 5.0 - uTime * 0.05);
  float k = uRed * 2.25 - r * 0.85 - 0.28 + (m - 0.5) * 2.0 * (1.0 - smoothstep(0.86, 1.0, uRed));
  float red = smoothstep(0.0, 0.20, k);
  float edge = red * (1.0 - smoothstep(0.10, 0.55, k));
  // Ripples
  float ez = 0.03;
  vec2 rp = vP.xz * (2.2 + uChurn * 1.1);
  float t = uTime * (0.35 + 0.5 * uChurn);
  float a0 = fbm(rp + t), ax = fbm(rp + vec2(ez * 6.0, 0.0) + t), az = fbm(rp + vec2(0.0, ez * 6.0) + t);
  vec3 n = normalize(vec3((a0 - ax) * (0.10 + 1.5 * uChurn), 1.0, (a0 - az) * (0.10 + 1.5 * uChurn)));
  n = normalize(n + vec3(-w.x, 0.0, -w.y) * red * uChurn * 0.8);
  vec3 v = normalize(cameraPosition - vP);
  vec3 blue = mix(vec3(0.007, 0.026, 0.078), vec3(0.020, 0.074, 0.180), smoothstep(0.45, 1.0, r) * 0.75 + 0.08 * a0);
  vec3 rust = mix(uDeepRed * 0.50, vec3(0.46, 0.020, 0.012), smoothstep(0.30, 0.78, m * 0.65 + fine * 0.45));
  rust = mix(rust, vec3(0.44, 0.095, 0.025), 0.35 * smoothstep(0.55, 0.8, fine));
  vec3 alb = mix(blue, rust, red);
  float s = max(dot(n, uSunDir), 0.0) * (0.25 + 0.75 * sunlit(vP, vec3(0.0, 1.0, 0.0)));
  vec3 c = alb * (uSun * s + uSky * 1.2) * mix(1.1, 0.82, red);
  float fr = 0.03 + 0.97 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 h = normalize(uSunDir + v);
  c += mix(uSky, uHazeCol * 2.0, 0.4) * fr * (1.0 - 0.65 * red);
  c += uSun * pow(max(dot(n, h), 0.0), 220.0) * (0.55 - 0.3 * red);
  // Foam where the red front breaks the surface
  c += uBone * edge * smoothstep(0.52, 0.72, fine) * 0.55;
  c = mix(c, uBone * (0.35 + 0.65 * s + 0.2), clamp(uBoil * exp(-r * r * mix(26.0, 5.0, uBoil)) * (0.5 + fine), 0.0, 1.0));
  gl_FragColor = vec4(haze(c, vDist), 1.0);
}`;

export const FACE_VERT = /* glsl */ `
attribute float aTop;
varying vec3 vP;
varying float vTop;
varying float vDist;
void main() {
  vP = position;
  vTop = aTop;
  vec4 mv = viewMatrix * vec4(position, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

/** Ember chamber, fissures and strata on the cut face. Shared by the bubble paths in `Fx.tsx`. */
export const FISSURES = [
  { x0: -1.9, x1: -2.1, w: 0.17, ph: 0.4 },
  { x0: 0.25, x1: 0.35, w: 0.24, ph: 2.1 },
  { x0: 2.0, x1: 2.3, w: 0.15, ph: 4.0 },
];
export const CHAMBER = { y: -16.6, rx: 6.4, ry: 2.9 };
export const fissureX = (i: number, y: number): number => {
  const f = FISSURES[i];
  const t = Math.min(1, Math.max(0, (y + 14.2) / 8.8));
  return f.x0 + (f.x1 - f.x0) * t + 0.34 * Math.sin(y * 0.9 + f.ph) * (0.35 + 0.65 * Math.sin(Math.PI * t)) + 0.09 * Math.sin(y * 2.7 + f.ph * 2);
};
const n1 = (x: number) => x.toFixed(3);
const FISSURE_GLSL = FISSURES.map(
  (f) => /* glsl */ `{
    float t = clamp((p.y + 14.2) / 8.8, 0.0, 1.0);
    float x = mix(${n1(f.x0)}, ${n1(f.x1)}, t) + 0.34 * sin(p.y * 0.9 + ${n1(f.ph)}) * (0.35 + 0.65 * sin(3.14159 * t)) + 0.09 * sin(p.y * 2.7 + ${n1(f.ph * 2)});
    float w = ${n1(f.w)} * mix(1.9, 0.6, t);
    d = min(d, max(abs(p.x - x) - w, p.y + 5.3));
  }`
).join('\n');

export const FACE_FRAG = /* glsl */ `
${WORLD}
uniform float uHeat;
uniform float uPulse;
uniform vec3 uRock;
varying vec3 vP;
varying float vTop;
varying float vDist;
float fissures(vec2 p) { float d = 1e3; ${FISSURE_GLSL} return d; }
void main() {
  vec2 p = vP.xy;
  float depth = vTop - p.y;
  // Folded strata, echoing the terraces above
  float warp = 1.5 * (fbm(vec2(p.x * 0.10, p.y * 0.05) + 4.0) - 0.5) * 2.0 + 0.35 * (fbm(p * 0.5) - 0.5) + 0.10 * abs(p.x) * smoothstep(0.0, -12.0, p.y) * 0.6;
  float q = (p.y + warp) / 0.78;
  float id = floor(q), f = fract(q);
  float w = max(fwidth(q), 1e-5);
  float tone = h21(vec2(id, 7.0));
  vec3 alb = uRock * (0.55 + 0.75 * tone);
  alb *= 0.86 + 0.28 * vnoise(p * vec2(5.0, 17.0));
  // Stipple in some beds, like a printed geological column
  vec2 g = p * 6.5; g.x += 0.5 * mod(floor(g.y), 2.0);
  float dotp = 1.0 - smoothstep(0.10, 0.17, length(fract(g) - 0.5));
  alb += uBone * 0.055 * dotp * step(0.68, tone);
  float line = (1.0 - smoothstep(0.7, 1.7, min(f, 1.0 - f) / w)) * (mod(id + 100.0, 5.0) < 0.5 ? 0.42 : 0.14);
  // Magma chamber
  vec2 c0 = (p - vec2(0.0, ${n1(CHAMBER.y)})) / vec2(${n1(CHAMBER.rx)}, ${n1(CHAMBER.ry)});
  float ang = atan(c0.y, c0.x);
  float wob = 0.09 * sin(ang * 3.0 + 0.7) + 0.05 * sin(ang * 7.0 + 2.0) + 0.05 * (fbm(vec2(ang * 3.0, 1.0)) - 0.5);
  float ch = (length(c0) - 1.0 - wob) * ${n1(CHAMBER.ry)};
  float fi = fissures(p);
  float d = min(ch, fi);
  float glow = uHeat * (0.85 + 0.15 * uPulse);
  vec3 c = alb * (uSky * 0.95 + uSun * 0.16) + uBone * line * 0.30;
  c *= mix(1.0, 0.45, smoothstep(-6.0, -22.0, p.y) * 0.7);
  // Baked rock halo
  c += uEmber * glow * (0.55 * exp(-max(ch, 0.0) * 1.15) + 0.42 * exp(-max(fi, 0.0) * 3.4) + 0.05 * exp(-max(ch, 0.0) * 0.3));
  if (d < 0.0) {
    vec2 u = p * vec2(0.55, 0.8) + vec2(0.0, -uTime * 0.10);
    vec2 wv = vec2(fbm(u * 1.4 + uTime * 0.05), fbm(u * 1.4 + 5.0 - uTime * 0.04)) - 0.5;
    float lava = fbm(u * 1.9 + wv * 2.4);
    float vein = 1.0 - smoothstep(0.0, 0.10, abs(lava - 0.50));
    float deep = smoothstep(0.0, -1.9, ch);
    vec3 m = mix(vec3(0.16, 0.012, 0.004), uEmber * 1.0, smoothstep(0.30, 0.66, lava));
    m = mix(m, vec3(1.7, 0.72, 0.20), vein * (0.35 + 0.65 * deep));
    m += vec3(1.5, 0.45, 0.09) * exp(d * 7.0) * 0.8;
    if (fi < ch) m = mix(uEmber * 0.9, m, 0.5) * (0.5 + 0.5 * smoothstep(-5.0, -11.0, p.y));
    c = mix(c, m * glow * 1.25, smoothstep(0.0, -0.05, d));
  }
  // Crisp ink edge along the ground and lake bed
  float py = max(fwidth(p.y), 1e-5);
  c = mix(c, uBone * 0.95, (1.0 - smoothstep(2.0, 3.2, depth / py)) * 0.9);
  c *= 1.0 - 0.35 * exp(-max(depth, 0.0) * 3.0) * step(3.0, depth / py);
  gl_FragColor = vec4(haze(c, vDist), 1.0);
}`;

/** The water column in section. Dissolved gas packs into a heavy, shimmering layer on the bed. */
export const WATER_FRAG = /* glsl */ `
${WORLD}
uniform float uGas;
uniform float uBurst;
uniform float uWaterRed;
uniform float uClear;
varying vec3 vP;
varying float vTop;
varying float vDist;
void main() {
  vec2 p = vP.xy;
  float dn = clamp((${n1(1.65)} - p.y) / 7.05, 0.0, 1.0);
  vec3 blue = mix(vec3(0.026, 0.092, 0.215), vec3(0.005, 0.015, 0.042), pow(dn, 0.65));
  float wa = fbm(p * vec2(0.7, 1.0) + vec2(-uTime * 0.05, uTime * 0.04));
  float cl = fbm(p * vec2(1.0, 2.1) + vec2(2.6 * wa + uTime * 0.05, 2.2 * wa - uTime * 0.10));
  vec3 red = mix(uDeepRed * 0.55, vec3(0.50, 0.017, 0.012), smoothstep(0.22, 0.85, cl + 0.34 * (0.6 - dn)));
  // The colour turns over as a front through the water, never as a purple blend
  float wr = smoothstep(0.0, 0.22, uWaterRed * 2.0 - 1.0 + (dn - 0.5) * 0.9 + (cl - 0.5) * 1.1) * smoothstep(0.0, 0.05, uWaterRed);
  wr = mix(wr, 1.0, smoothstep(0.85, 1.0, uWaterRed));
  vec3 c = mix(blue, red, wr);
  // Light shafts near the surface
  float sh = pow(vnoise(vec2(p.x * 1.1 + p.y * 0.35, uTime * 0.08)), 2.0) * exp(-dn * 4.2);
  c += mix(vec3(0.07, 0.15, 0.27), uRust * 0.22, wr) * sh * 0.7;
  // Pressurised layer
  float wave = 0.10 * sin(p.x * 1.6 + uTime * 0.7) + 0.07 * sin(p.x * 3.7 - uTime * 1.1) + 0.30 * uBurst * sin(p.x * 2.3 + uTime * 5.0);
  float top = ${n1(-5.42)} + uGas * 2.9 + wave * min(1.0, uGas * 3.0);
  float y = top - p.y;
  float py = max(fwidth(p.y), 1e-5);
  if (uGas > 0.002) {
    float in0 = smoothstep(0.0, 0.05, y);
    float sw = fbm(p * vec2(1.5, 2.6) + vec2(uTime * 0.16, sin(uTime * 0.4) * 0.2));
    vec3 g = mix(vec3(0.020, 0.006, 0.007), uDeepRed * 0.95, smoothstep(0.35, 0.75, sw));
    // Packed micro bubbles, brighter as they crowd
    for (int i = 0; i < 3; i++) {
      float s = 7.0 + float(i) * 5.0;
      vec2 b = p * s + vec2(float(i) * 3.7, -uTime * (0.25 + 0.2 * float(i)));
      vec2 ib = floor(b);
      vec2 o = vec2(h21(ib), h21(ib + 31.0)) * 0.6 + 0.2;
      float on = step(0.50, h21(ib + 9.0));
      float tw = 0.55 + 0.45 * sin(uTime * (2.0 + 3.0 * h21(ib + 3.0)) + 6.28 * h21(ib + 5.0));
      g += uMistCol * on * tw * (1.0 - smoothstep(0.07, 0.17, length(fract(b) - o))) * (0.50 - 0.10 * float(i));
    }
    g += uRust * 0.30 * exp(-y * 1.6);
    c = mix(c, g, in0 * (1.0 - 0.35 * uClear));
    // The lid
    c += uBone * (1.0 - smoothstep(1.2, 2.6, abs(y) / py)) * 0.75 + uMistCol * 0.045 * exp(-abs(y) * 7.0);
  }
  // Runaway column: the layer drills up through the lake
  if (uBurst > 0.001) {
    float head = mix(top, 2.6, smoothstep(0.0, 0.72, uBurst));
    float up = clamp((p.y - top) / 7.0, 0.0, 1.0);
    float half0 = mix(0.45, 1.35, smoothstep(0.5, 1.0, uBurst)) * mix(1.2, 0.8, up) + 1.3 * exp(-max(p.y - top, 0.0) * 1.8);
    float turb = fbm(vec2(p.x * 2.4, p.y * 0.8 - uTime * 4.2));
    float tur2 = fbm(vec2(p.x * 8.5 + 7.0 + turb * 2.0, p.y * 2.2 - uTime * 7.0));
    float x = abs(p.x - 0.35 * sin(p.y * 0.9 + uTime * 1.6)) + (turb - 0.5) * 1.5;
    float m = (1.0 - smoothstep(half0 - 0.28, half0 + 0.12, x)) * (1.0 - smoothstep(head - 0.8, head, p.y + (turb - 0.5) * 1.6));
    vec3 foam = mix(vec3(0.42, 0.014, 0.010), uMistCol * 0.95, smoothstep(0.30, 0.74, tur2 * 0.75 + turb * 0.30 - 0.10 * smoothstep(0.3, 1.6, x) + 0.06 * up));
    c = mix(c, foam, m);
  }
  float bed = p.y - vTop;
  c *= 0.72 + 0.28 * smoothstep(0.0, 0.5, bed);
  c = mix(c, uBone * 1.05, 1.0 - smoothstep(1.8, 3.0, (${n1(1.65)} - p.y) / py));
  gl_FragColor = vec4(haze(c, vDist), 1.0);
}`;

/** Backdrop: warm charcoal with a low band of dawn */
export const BACK_FRAG = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uBot;
uniform vec3 uGlow;
uniform float uBand;
varying vec2 vUv;
void main() {
  vec3 c = mix(uBot, uTop, smoothstep(0.15, 1.0, vUv.y));
  float d = (vUv.y - uBand);
  c += uGlow * exp(-d * d * 26.0) * (0.75 + 0.25 * cos((vUv.x - 0.3) * 3.0));
  gl_FragColor = vec4(c, 1.0);
}`;

// ---------------------------------------------------------------- overlay layer (premultiplied, soft against depth)
export const SOFT = /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uRes;
uniform float uNear;
uniform float uFar;
float sceneZ() {
  float z = texture2D(tDepth, gl_FragCoord.xy / uRes).r * 2.0 - 1.0;
  return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear));
}`;

/** Heavy CO2 sheet: optical depth comes from how much gas lies between its top and the terraces below */
const GAS = /* glsl */ `
// Rolling swells that travel down the valley: x across, arc length along
float swell(vec2 q, float t) {
  vec2 p = vec2(q.x * 0.42, q.y * 0.34 - t * 0.55);
  vec2 w = vec2(vnoise(p * 1.7 + 3.0), vnoise(p * 1.7 + 9.0)) - 0.5;
  return vnoise(p + w * 0.7) * 0.66 + vnoise(p * 2.3 - w * 1.2 + vec2(0.0, -t * 0.35)) * 0.34;
}`;
export const FOG_VERT = /* glsl */ `
${NOISE}
${GAS}
attribute vec3 aFlow;
attribute vec2 aSlope;
uniform float uFront;
uniform float uThick;
uniform float uTime;
uniform float uSpeed;
varying vec3 vP;
varying vec3 vF;
varying vec2 vSlope;
varying float vTh;
varying float vZ;
void main() {
  float behind = uFront - aFlow.y - 0.5 * aFlow.z - 0.9 * (vnoise(position.xz * 0.9) - 0.5);
  // The head stands taller than the river behind it
  float th = uThick * smoothstep(0.0, 1.5, behind) * (1.0 + 0.8 * exp(-pow((behind - 1.9) / 1.5, 2.0)));
  th *= 0.55 + 0.9 * swell(vec2(position.x, aFlow.y), uTime * uSpeed * 3.0);
  vec3 p = vec3(position.x, aFlow.x + th - 0.05, position.z);
  vP = p; vF = aFlow; vTh = th; vSlope = aSlope;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
export const FOG_FRAG = /* glsl */ `
${NOISE}
${GAS}
${SOFT}
uniform float uTime;
uniform float uSpeed;
uniform float uThick;
uniform float uDense;
uniform float uSheen;
uniform float uCut;
uniform vec3 uSunDir;
uniform vec3 uSun;
uniform vec3 uSky;
uniform vec3 uMistCol;
uniform float uHaze;
varying vec3 vP;
varying vec3 vF;
varying vec2 vSlope;
varying float vTh;
varying float vZ;
void main() {
  if (vTh < 0.012 || (uCut > 0.5 && vP.z > 0.0)) discard;
  float gap = sceneZ() - vZ;
  if (gap < 0.0) discard;
  float t = uTime * uSpeed * 3.0;
  vec2 q = vec2(vP.x, vF.y);
  const float e = 0.14;
  float s0 = swell(q, t), sx = swell(q + vec2(e, 0.0), t), sz = swell(q + vec2(0.0, e), t);
  vec2 g = vec2(sx - s0, sz - s0) / e * uThick * mix(0.45, 1.25, uSheen) + vSlope * 0.8;
  // Fine wisps, stretched along the flow
  float wisp = fbm(vec2(vP.x * 2.0, vF.y * 0.75 - t * 0.9) + 2.0 * (s0 - 0.5));
  vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
  float od = min(gap, 3.0) * uDense * (0.35 + 1.1 * s0 + 0.5 * (wisp - 0.5));
  float al = (1.0 - exp(-od * 2.4)) * smoothstep(0.012, 0.16, vTh);
  float l = clamp(dot(n, uSunDir) * 0.7 + 0.3, 0.0, 1.0);
  vec3 c = uMistCol * (uSun * 0.34 * l * l + uSky * (0.55 + 0.45 * n.y)) * 1.25 * (0.72 + 0.34 * s0 + 0.35 * (wisp - 0.5));
  // Liquid metal glint on the running gas
  vec3 v = normalize(cameraPosition - vP);
  vec3 r = reflect(-v, n);
  c += uMistCol * uSun * uSheen * (0.55 * pow(max(dot(r, uSunDir), 0.0), 9.0) + 0.14 * pow(1.0 - max(dot(n, v), 0.0), 3.0));
  al *= exp(-pow(vZ * uHaze * 0.8, 2.0));
  gl_FragColor = vec4(c * al, al);
}`;

/** Lit billows cut from a baked atlas (rg = normal, b = body, a = density) */
export const PUFF_VERT = /* glsl */ `
attribute vec4 aPos;
attribute vec4 aLook;
attribute vec3 aTint;
attribute vec4 aBody;
varying vec4 vBody;
varying vec2 vUv;
varying vec2 vTile;
varying float vA;
varying float vRot;
varying vec3 vC;
varying float vZ;
varying float vS;
void main() {
  vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0);
  float c = cos(aLook.x), s = sin(aLook.x);
  vec2 k = position.xy;
  mv.xy += mat2(c, s, -s, c) * k * aPos.w;
  vUv = k * 0.5 + 0.5;
  vTile = vec2(mod(aLook.y, 4.0), floor(aLook.y / 4.0));
  vRot = aLook.x;
  vA = aLook.z;
  vS = aPos.w;
  vBody = vec4(mat3(viewMatrix) * aBody.xyz, aBody.w);
  vC = aTint;
  vZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
export const PUFF_FRAG = /* glsl */ `
${SOFT}
uniform sampler2D tAtlas;
uniform vec3 uSunView;
uniform vec3 uSun;
uniform vec3 uSky;
varying vec2 vUv;
varying vec2 vTile;
varying float vA;
varying float vRot;
varying vec3 vC;
varying float vZ;
varying float vS;
varying vec4 vBody;
void main() {
  vec4 t = texture2D(tAtlas, (vTile + clamp(vUv, 0.01, 0.99)) * 0.25);
  float gap = sceneZ() - vZ;
  float a = t.a * vA * smoothstep(-vS * 0.25, vS * 0.55, gap);
  if (a < 0.004) discard;
  vec2 xy = t.rg * 2.0 - 1.0;
  float c = cos(vRot), s = sin(vRot);
  xy = mat2(c, s, -s, c) * xy;
  vec3 n = normalize(vec3(xy, sqrt(max(0.05, 1.0 - dot(xy, xy)))));
  // Each billow is lit as part of the whole column, so the cloud reads as one volume
  float b = clamp(length(vBody.xyz), 0.0, 1.0);
  n = normalize(mix(n, vBody.xyz / max(b, 1e-3), 0.58 * b));
  float l = clamp(dot(n, uSunView) * 0.60 + 0.40, 0.0, 1.0);
  vec3 col = vC * (uSun * 0.46 * l * l + uSky * (0.62 + 0.40 * n.y)) * (0.62 + 0.5 * t.b) * vBody.w;
  gl_FragColor = vec4(col * a, a);
}`;

/** Droplets, bubbles and lamps: camera-facing dots, optionally stretched along their motion */
export const DOT_VERT = /* glsl */ `
attribute vec4 aPos;
attribute vec4 aVel;
attribute vec4 aTint;
uniform vec2 uRes;
uniform float uMinPx;
varying vec2 vUv;
varying vec4 vC;
varying float vZ;
varying float vRing;
void main() {
  vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0);
  vec3 v = mat3(viewMatrix) * aVel.xyz;
  float l = length(v.xy);
  vec2 d = l > 1e-4 ? v.xy / l : vec2(0.0, 1.0);
  float px = -mv.z * 2.0 / (projectionMatrix[1][1] * uRes.y);
  float r = max(aPos.w, px * uMinPx);
  float dim = min(1.0, pow(aPos.w / r, 1.5));
  mv.xy += vec2(d.y, -d.x) * position.x * r + d * position.y * (r + l * 0.5);
  vUv = position.xy;
  vC = aTint * vec4(1.0, 1.0, 1.0, dim);
  vRing = aVel.w;
  vZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
export const DOT_FRAG = /* glsl */ `
${SOFT}
uniform float uAdd;
varying vec2 vUv;
varying vec4 vC;
varying float vZ;
varying float vRing;
void main() {
  float d = length(vUv);
  if (d > 1.0 || sceneZ() < vZ - 0.02) discard;
  float a = vRing > 0.5
    ? (smoothstep(1.0, 0.86, d) * (0.22 + 0.78 * smoothstep(0.52, 0.88, d)) + 0.9 * smoothstep(0.30, 0.12, length(vUv - vec2(-0.34, 0.36))))
    : exp(-d * d * 3.2) * smoothstep(1.0, 0.75, d);
  a = min(a, 1.0) * vC.a;
  gl_FragColor = vec4(vC.rgb * a, a * (1.0 - uAdd));
}`;

/** Lamp light spilling over the terrace it stands on */
export const POOL_VERT = /* glsl */ `
attribute vec4 aPos;
attribute float aPow;
varying vec2 vUv;
varying float vA;
varying float vZ;
void main() {
  vec4 mv = viewMatrix * vec4(aPos.xyz + vec3(position.x, 0.0, -position.y) * aPos.w, 1.0);
  vUv = position.xy;
  vA = aPow;
  vZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
export const POOL_FRAG = /* glsl */ `
${SOFT}
varying vec2 vUv;
varying float vA;
varying float vZ;
void main() {
  float d = length(vUv);
  if (d > 1.0 || sceneZ() < vZ - 0.06) discard;
  float a = pow(1.0 - d, 2.4) * vA;
  gl_FragColor = vec4(vec3(1.0, 0.42, 0.10) * a, 0.0);
}`;

export const COMP_FRAG = /* glsl */ `
uniform sampler2D tMap;
uniform sampler2D tOver;
varying vec2 vUv;
void main() {
  vec4 o = texture2D(tOver, vUv);
  gl_FragColor = vec4(max(texture2D(tMap, vUv).rgb, 0.0) * (1.0 - clamp(o.a, 0.0, 1.0)) + max(o.rgb, 0.0), 1.0);
}`;

export const NYOS_GRADE = /* glsl */ `
uniform sampler2D tMap;
uniform sampler2D tB0;
uniform sampler2D tB1;
uniform sampler2D tB2;
uniform float uBloom;
uniform float uExposure;
uniform float uVignette;
uniform float uFloor;
uniform float uSeed;
varying vec2 vUv;
vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec3 c = min(texture2D(tMap, vUv).rgb, vec3(40.0));
  c += (texture2D(tB0, vUv).rgb + texture2D(tB1, vUv).rgb + texture2D(tB2, vUv).rgb) * 0.42 * uBloom;
  vec2 q = vUv - vec2(0.5, 0.54);
  c *= 1.0 - uVignette * smoothstep(0.30, 0.82, length(q));
  // Quiet floor under the captions
  c *= 1.0 - uFloor * smoothstep(0.30, 0.10, vUv.y);
  c *= uExposure;
  float m = max(max(c.r, max(c.g, c.b)), 1e-4);
  c = mix(film(c), c / m * film(vec3(m)).r, 0.5);
  // Hold the blood reds: film curves wash them toward pink
  float redness = smoothstep(0.55, 0.92, (c.r - max(c.g, c.b)) / max(c.r, 1e-3)) * step(c.b, c.g * 2.2);
  c = mix(c, vec3(c.r * 0.92, c.g * 0.52, c.b * 0.40), redness);
  c = pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
  // Blacks settle on volcanic charcoal #0C0A09
  vec3 lift = vec3(0.047, 0.039, 0.035);
  c = c * (1.0 - lift) + lift;
  float n = fract(sin(dot(gl_FragCoord.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor = vec4(c + (n - 0.5) / 160.0, 1.0);
}`;
