/** GLSL for the bright bio studio: one backdrop, one glossy tissue shader, sprites, arcs and the grade */
export const SLATE = '#334155';
/** Linear light */
export const CORAL = [0.965, 0.165, 0.235] as const;
export const AMBER = [0.96, 0.36, 0.012] as const;
export const GOLD = [1.0, 0.52, 0.03] as const;
export const CRIMSON = [0.80, 0.010, 0.060] as const;
export const PEARL = [0.80, 0.83, 0.88] as const;

export const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** Slate at the edges, pearl light behind the subject. Fog fades into the very same picture */
const BACKDROP = /* glsl */ `
uniform vec3 uBgEdge, uBgMid, uBgGlow;
uniform vec3 uGlowAt;       // x, y (0..1), size
uniform vec2 uRes;
vec3 backdrop(vec2 uv) {
  float a = uRes.x / uRes.y;
  vec2 q = (uv - uGlowAt.xy) * vec2(max(a, 0.5625) / 0.5625, 1.0) * vec2(0.86, 0.72);
  float d = length(q) / uGlowAt.z;
  vec3 c = mix(uBgGlow, uBgMid, smoothstep(0.0, 0.62, d));
  c = mix(c, uBgEdge, smoothstep(0.45, 1.25, d));
  return mix(c, uBgEdge * 0.86, 0.72 * smoothstep(0.30, 0.02, uv.y));
}`;

/** Far, out of focus tissue: huge soft discs that give the studio depth */
export const BACK_FRAG = /* glsl */ `
varying vec2 vUv;
uniform float uTime;
uniform vec3 uBokeh;
uniform float uBokehGain;
${BACKDROP}
void main() {
  vec3 c = backdrop(vUv);
  float a = uRes.x / uRes.y;
  for (int i = 0; i < 9; i++) {
    float f = float(i);
    vec2 at = vec2(fract(sin(f * 12.9 + 3.1) * 437.5), fract(sin(f * 78.2 + 1.7) * 437.5));
    at += 0.02 * vec2(sin(uTime * 0.4 + f), cos(uTime * 0.33 + f * 2.0));
    float r = 0.05 + 0.10 * fract(sin(f * 39.3) * 437.5);
    float d = length((vUv - at) * vec2(a, 1.0));
    float disc = smoothstep(r, r * 0.80, d) * (0.55 + 0.45 * smoothstep(r * 0.4, r, d));
    c = mix(c, uBokeh, disc * uBokehGain * (0.4 + 0.6 * fract(sin(f * 7.7) * 437.5)));
  }
  gl_FragColor = vec4(c, 1.0);
}`;

export const CELL_VERT = /* glsl */ `
attribute vec3 aData;
varying vec3 vP, vN, vL, vD;
void main() {
  vD = aData;
  vL = position;
  mat4 m = modelMatrix;
#ifdef USE_INSTANCING
  m = modelMatrix * instanceMatrix;
#endif
  vec4 w = m * vec4(position, 1.0);
  vP = w.xyz;
  vN = mat3(m) * normal;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

/** Three softboxes in the reflection, wrapped light through soft tissue, and a white rim */
const STUDIO = /* glsl */ `
uniform vec3 uKey, uFill, uRim;
float panel(vec3 r, vec3 d, vec2 size, float soft) {
  float f = dot(r, d);
  if (f < 0.05) return 0.0;
  vec3 t = normalize(cross(vec3(0.0, 1.0, 0.0), d)), b = cross(d, t);
  vec2 q = abs(vec2(dot(r, t), dot(r, b)) / f) - size;
  return smoothstep(soft, 0.0, length(max(q, 0.0)));
}
const vec3 L_KEY = vec3(-0.470, 0.705, 0.531);
const vec3 L_FILL = vec3(0.861, 0.123, 0.493);
const vec3 L_BACK = vec3(0.35, 0.55, -0.76);
vec3 gloss(vec3 n, vec3 v, float k) {
  vec3 r = reflect(-v, n);
  float fr = 0.045 + 0.955 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 lamps = uKey * 5.5 * panel(r, L_KEY, vec2(0.30, 0.20), 0.10) + uFill * 2.2 * panel(r, L_FILL, vec2(0.10, 0.60), 0.10);
  lamps += uRim * 1.2 * panel(r, vec3(0.0, 1.0, 0.001), vec2(0.7, 0.35), 0.5);
  vec3 room = mix(vec3(0.16, 0.20, 0.27), vec3(0.85, 0.90, 0.98), smoothstep(-0.5, 0.8, r.y));
  return (lamps * (0.09 + fr) + room * fr * 0.45) * k;
}
vec3 tissue(vec3 n, vec3 v, vec3 base, vec3 deep, float soft) {
  float k = clamp((dot(n, L_KEY) + soft) / (1.0 + soft), 0.0, 1.0);
  float f = clamp((dot(n, L_FILL) + soft) / (1.0 + soft), 0.0, 1.0);
  float b = clamp(dot(n, L_BACK), 0.0, 1.0);
  float nv = max(dot(n, v), 0.0);
  vec3 hemi = mix(vec3(0.24, 0.26, 0.33), vec3(0.62, 0.66, 0.72), n.y * 0.5 + 0.5);
  vec3 c = base * (uKey * pow(k, 1.5) * 0.92 + uFill * f * 0.26 + hemi * 0.30);
  // Light that travelled through the tissue comes out deeper and redder, strongest where it turns away
  c += deep * (0.30 * (1.0 - k) + 0.42 * k * (1.0 - k) * 2.0);
  c += (uRim * 0.30 + base * 0.70) * pow(1.0 - nv, 3.0) * (0.25 + 1.1 * b + 0.3 * (n.y * 0.5 + 0.5));
  return c;
}`;

export const CELL_FRAG = /* glsl */ `
varying vec3 vP, vN, vL, vD;
uniform vec3 uCam, uBase, uAlt, uDeep, uGlowC;
uniform vec4 uPulse[4];     // place along the branch, width, strength, unused
uniform vec3 uFlow;         // endless gentle packets: per unit, per second, strength
uniform vec4 uCore;         // nucleus centre (world) and radius
uniform vec3 uCoreC;
uniform vec4 uSpot;         // local light: place (world) and strength
uniform float uTime, uAlpha, uClear, uGloss, uRough, uFog, uGlow, uDim, uFade, uVein;
${BACKDROP}
${STUDIO}
void main() {
  vec3 v = normalize(uCam - vP), n = normalize(vN);
  // Fine membrane texture, cheap and stable
  vec3 q = vL * 26.0;
  n = normalize(n + uRough * vec3(sin(q.y + 1.7 * sin(q.z)), sin(q.z + 1.7 * sin(q.x)), sin(q.x + 1.7 * sin(q.y))));
  float nv = max(dot(n, v), 0.0);
  vec3 base = mix(uBase, uAlt, vD.y), deep = uDeep;
  // Freckles of slightly deeper pigment
  float fr = sin(vL.x * 17.0 + 2.0 * sin(vL.y * 13.0)) * sin(vL.y * 19.0 + 2.0 * sin(vL.z * 11.0)) * sin(vL.z * 15.0 + 2.0 * sin(vL.x * 12.0));
  base *= 1.0 + 0.10 * fr;
  float cut = smoothstep(0.35, 0.9, vD.z);
  base = mix(base, vec3(0.80, 0.085, 0.015), cut);
  // Electricity running down the branch: gold in the flesh itself, so the form stays readable
  float hot = 0.0;
  for (int i = 0; i < 4; i++) {
    float d = (vD.x - uPulse[i].x) / max(uPulse[i].y, 1e-3);
    hot = max(hot, (d < 0.0 ? exp(-d * d * 0.35) : exp(-d * d * 3.0)) * uPulse[i].z);
  }
  float pk = fract(vD.x * uFlow.x - uTime * uFlow.y);
  hot = max(hot, pow(pk, 14.0) * smoothstep(1.0, 0.975, pk) * uFlow.z);
  base = mix(base, vec3(1.0, 0.50, 0.02), min(hot, 1.0) * 0.92);
  deep = mix(deep, vec3(1.0, 0.24, 0.0), min(hot, 1.0));
  vec3 c = tissue(n, v, base, deep, 0.42) + vec3(1.0, 0.46, 0.03) * hot * (0.18 + 0.55 * nv * nv);
  // Jelly: bright and clear where thin, richer through the middle
  if (uClear > 0.0) {
    c = mix(c, base * (0.50 + 0.75 * pow(1.0 - nv, 1.4)) * (uKey * 0.8 + 0.2) + deep * 0.22, 0.50 * uClear);
    vec3 pc = uCore.xyz - vP;
    float along = dot(pc, -v), miss = length(pc + v * along);
    float core = smoothstep(uCore.w, uCore.w * 0.62, miss) * step(0.0, along) * smoothstep(uCore.w * 4.5, uCore.w * 1.5, along);
    c = mix(c, uCoreC * (0.55 + 0.65 * smoothstep(uCore.w, 0.0, length(pc + v * along + vec3(0.25, -0.3, 0.0) * uCore.w))), core * 0.80);
    float vein = 0.5 + 0.5 * sin(vD.x * 26.0 - uTime * 5.0);
    c += uGlowC * uVein * pow(vein, 6.0) * 0.35;
  }
  c += uGlowC * uGlow * (0.35 + 0.65 * pow(nv, 1.5));
  float sp = length(uSpot.xyz - vP);
  c += vec3(1.0, 0.50, 0.08) * base * uSpot.w * 2.4 / (1.0 + 26.0 * sp * sp) * (0.35 + 0.65 * max(dot(n, normalize(uSpot.xyz - vP)), 0.0));
  c += vec3(1.0, 0.30, 0.012) * cut * (0.40 + 0.22 * sin(uTime * 9.0 + vL.x * 30.0));
  c = mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))) * vec3(0.80, 0.86, 0.98), uDim * 0.62 * (1.0 - cut) * (1.0 - min(hot, 1.0))) * (1.0 - 0.34 * uDim);
  c *= 1.0 - 0.30 * cut;
  c += gloss(n, v, uGloss * (1.0 - 0.6 * cut));
  float away = length(uCam - vP);
  float fog = 1.0 - exp(-pow(max(away - 1.5, 0.0) * uFog, 1.6));
  c = mix(c, backdrop(gl_FragCoord.xy / uRes), clamp(fog, 0.0, 1.0));
  float a = mix(uAlpha, 1.0, pow(1.0 - nv, 1.6)) ;
  gl_FragColor = vec4(c, clamp(a, 0.0, 1.0) * uFade);
}`;

/** Coloured jelly filters what is behind it before its own skin is drawn on top */
export const FILTER_FRAG = /* glsl */ `
varying vec3 vP, vN;
uniform vec3 uCam, uTintC;
uniform float uFade;
void main() {
  float nv = max(dot(normalize(vN), normalize(uCam - vP)), 0.0);
  gl_FragColor = vec4(mix(vec3(1.0), pow(uTintC, vec3(0.55 + 0.9 * pow(1.0 - nv, 1.5))), uFade), 1.0);
}`;

/** Clear glass cortex: no fill, only edges, folds and studio reflections */
export const GLASS_VERT = /* glsl */ `
attribute float aCrest;
varying vec3 vP, vN, vL;
varying float vCrest;
void main() {
  vL = position;
  vCrest = aCrest;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = w.xyz;
  vN = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const GLASS_FRAG = /* glsl */ `
varying vec3 vP, vN, vL;
varying float vCrest;
uniform vec3 uCam;
uniform float uTime, uWave, uFade, uCalm;
${STUDIO}
void main() {
  vec3 v = normalize(uCam - vP), n = normalize(vN);
  float nv = max(dot(n, v), 0.0), rim = pow(1.0 - nv, 2.0), fold = pow(1.0 - vCrest, 1.5);
  float k = clamp(dot(n, L_KEY) * 0.5 + 0.5, 0.0, 1.0);
  // Restored tissue behind the wave turns aqua, the rest keeps a tired rose
  float d = vL.x + 0.05 * sin(vL.y * 9.0 + uTime * 1.6) + 0.04 * sin(vL.z * 11.0 - uTime * 1.1);
  float done = smoothstep(uWave + 0.05, uWave - 0.05, -d) * uCalm;
  float front = exp(-pow((-d - uWave) * 13.0, 2.0)) * uCalm;
  vec3 tired = mix(vec3(0.86, 0.42, 0.46), vec3(0.62, 0.035, 0.10), fold);
  vec3 calm = mix(vec3(0.20, 0.78, 0.92), vec3(0.0, 0.20, 0.46), fold);
  vec3 tint = mix(tired, calm, done);
  vec3 c = tint * (0.30 + 0.72 * k * k) + vec3(0.9, 0.96, 1.0) * rim * 0.32;
  c += vec3(0.35, 0.90, 1.0) * front * 0.9 + vec3(0.10, 0.45, 0.60) * done * (0.10 + 0.10 * sin(uTime * 2.0 - length(vL) * 7.0));
  c += gloss(n, v, 1.0);
  float a = 0.20 + 0.45 * rim + 0.60 * fold + 0.25 * front;
  a = max(a, clamp(max(gloss(n, v, 1.0).g - 0.25, 0.0), 0.0, 0.9));
  gl_FragColor = vec4(c, clamp(a, 0.0, 0.95) * uFade);
}`;

/** Premultiplied light: `aCol.a` 1 covers what is behind, 0 only adds. Reads as gold even on a pearl backdrop */
export const DOT_VERT = /* glsl */ `
attribute vec4 aCol;
attribute vec2 aShape;      // size, cover
uniform float uPx;
varying vec4 vC;
varying float vCover;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float s = aShape.x * uPx / max(-mv.z, 0.05);
  gl_PointSize = clamp(s, 1.5, 420.0);
  vC = aCol * min(1.0, s * s / 2.25);
  vCover = aShape.y;
}`;
export const DOT_FRAG = /* glsl */ `
varying vec4 vC;
varying float vCover;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float halo = pow(1.0 - d, 2.0), core = smoothstep(0.40, 0.12, d);
  float a = clamp(halo * 0.75 + core, 0.0, 1.0) * vC.a;
  vec3 c = mix(vC.rgb, vec3(1.0, 0.93, 0.74) * max(vC.r, vC.b), core * 0.7);
  gl_FragColor = vec4(c * (halo * 0.8 + core * 1.5) * vC.a, a * vCover);
}`;

/** Lightning: a camera-facing ribbon with a white heart and a gold skirt */
export const ARC_VERT = /* glsl */ `
attribute vec3 aDir;
attribute vec3 aInfo;       // side, along 0..1, power
uniform vec3 uCam;
uniform float uWidth;
varying vec3 vI;
void main() {
  vI = aInfo;
  vec3 side = normalize(cross(aDir, uCam - position));
  gl_Position = projectionMatrix * viewMatrix * vec4(position + side * aInfo.x * uWidth * (0.5 + 0.5 * aInfo.z), 1.0);
}`;
export const ARC_FRAG = /* glsl */ `
varying vec3 vI;
void main() {
  float d = abs(vI.x), core = smoothstep(0.24, 0.10, d), halo = pow(1.0 - d, 2.2);
  float a = clamp(core + halo * 0.85, 0.0, 1.0) * vI.z;
  vec3 c = vec3(1.0, 0.40, 0.008) * halo * 1.7 + vec3(4.2, 3.2, 1.3) * core;
  gl_FragColor = vec4(c * vI.z, a);
}`;

const SAFE = /* glsl */ `
vec3 safe(vec3 c, float top) {
  return vec3(c.r > 0.0 ? min(c.r, top) : 0.0, c.g > 0.0 ? min(c.g, top) : 0.0, c.b > 0.0 ? min(c.b, top) : 0.0);
}`;
/** Only real light blooms: the threshold sits above the pearl backdrop */
export const BRIGHT_FRAG = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uTexel;
varying vec2 vUv;
${SAFE}
void main() {
  vec3 c = vec3(0.0);
  for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++)
    c += safe(texture2D(tMap, vUv + (vec2(float(x), float(y)) - 0.5) * 2.0 * uTexel).rgb, 7.0);
  c *= 0.25;
  gl_FragColor = vec4(c * smoothstep(1.05, 2.4, max(c.r, max(c.g, c.b))), 1.0);
}`;
export const GRADE_FRAG = /* glsl */ `
uniform sampler2D tMap, tDof, tB0, tB1, tB2;
uniform float uDof, uBloom, uExposure, uVignette, uFlash;
varying vec2 vUv;
${SAFE}
vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec3 c = safe(texture2D(tMap, vUv).rgb, 40.0);
  if (uDof > 0.5) { vec4 b = texture2D(tDof, vUv); c = mix(c, b.rgb, b.a); }
  c += (texture2D(tB0, vUv).rgb * 0.40 + texture2D(tB1, vUv).rgb * 0.42 + texture2D(tB2, vUv).rgb * 0.40) * uBloom;
  c *= 1.0 - uVignette * smoothstep(0.40, 0.90, length(vUv - vec2(0.5, 0.54)));
  c *= uExposure * (1.0 + uFlash);
  float m = max(max(c.r, max(c.g, c.b)), 1e-4);
  c = mix(film(c), c / m * film(vec3(m)).r, 0.55);
  c = pow(c, vec3(1.0 / 2.2));
  // Studio print: firm contrast around the mid tones, richer colour, no crushed blacks
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.42);
  c = clamp(mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, 1.20), 0.0, 1.0);
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor = vec4(c + (n - 0.5) / 200.0, 1.0);
}`;
