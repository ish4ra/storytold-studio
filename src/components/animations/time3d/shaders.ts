/**
 * GLSL for the sunlit horology studio: one warm room that every metal and crystal reflects, polished metal, refracting
 * crystal, thin glass, and the picture cards. All colours are linear light.
 */
export const SLATE = '#3B4559';
export const IVORY = [0.991, 0.896, 0.660] as const;
export const GOLD = [1.0, 0.560, 0.125] as const;
export const BRASS = [0.900, 0.560, 0.230] as const;
export const SAPPHIRE = [0.044, 0.223, 0.922] as const;
export const CRYSTAL = [0.745, 0.888, 0.991] as const;

export const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** Slate at the edges, champagne light behind the subject. Fog fades into the very same picture */
const BACKDROP = /* glsl */ `
uniform vec3 uBgEdge, uBgMid, uBgGlow;
uniform vec3 uGlowAt;       // x, y (0..1), size
uniform vec2 uRes;
vec3 backdrop(vec2 uv) {
  float a = uRes.x / uRes.y;
  vec2 q = (uv - uGlowAt.xy) * vec2(max(a, 0.5625) / 0.5625, 1.0) * vec2(0.80, 0.78);
  float d = length(q) / uGlowAt.z;
  vec3 c = mix(uBgGlow, uBgMid, smoothstep(0.0, 0.66, d));
  c = mix(c, uBgEdge, smoothstep(0.45, 1.20, d));
  return mix(c, uBgEdge, 0.55 * smoothstep(0.26, 0.0, uv.y));
}`;

/** Morning sun through a tall window: slanted soft bars, plus a few drifting discs of far light */
export const BACK_FRAG = /* glsl */ `
varying vec2 vUv;
uniform float uTime, uSun, uBokehGain;
uniform vec3 uBokeh;
${BACKDROP}
void main() {
  vec3 c = backdrop(vUv);
  float a = uRes.x / uRes.y;
  vec2 p = (vUv - vec2(0.5)) * vec2(a, 1.0);
  float s = p.x * 0.80 + p.y * 0.60, along = p.y * 0.80 - p.x * 0.60;
  float bars = 0.0;
  for (int i = 0; i < 4; i++) {
    float at = -0.36 + 0.235 * float(i) + 0.006 * sin(uTime * 0.25);
    bars += smoothstep(0.030, 0.0, abs(s - at) - 0.070);
  }
  c += uBgGlow * bars * uSun * smoothstep(-0.55, 0.45, along) * 0.42;
  for (int i = 0; i < 7; i++) {
    float f = float(i);
    vec2 at = vec2(fract(sin(f * 12.9 + 5.1) * 437.5), fract(sin(f * 78.2 + 2.7) * 437.5));
    at += 0.02 * vec2(sin(uTime * 0.4 + f), cos(uTime * 0.33 + f * 2.0));
    float r = 0.012 + 0.026 * fract(sin(f * 39.3) * 437.5), d = length((vUv - at) * vec2(a, 1.0));
    c += uBokeh * uBokehGain * smoothstep(r, r * 0.80, d) * (0.4 + 0.6 * smoothstep(r * 0.4, r, d)) * (0.4 + 0.6 * fract(sin(f * 7.7) * 437.5));
  }
  gl_FragColor = vec4(c, 1.0);
}`;

/** The room as a mirror sees it. Black flags beside the softboxes are what make gold look like gold */
export const STUDIO = /* glsl */ `
uniform vec3 uKey, uFill;
const vec3 L_KEY = vec3(-0.470, 0.690, 0.550);
float panel(vec3 r, vec3 d, vec2 size, float soft) {
  float f = dot(r, d);
  if (f < 0.05) return 0.0;
  vec3 t = normalize(cross(vec3(0.0, 1.0, 0.0), d)), b = cross(d, t);
  vec2 q = abs(vec2(dot(r, t), dot(r, b)) / f) - size;
  return smoothstep(soft, 0.0, length(max(q, 0.0)));
}
vec3 studio(vec3 r, float rough) {
  float s = 0.04 + rough, y = r.y;
  vec3 c = mix(vec3(0.050, 0.046, 0.055), vec3(0.32, 0.27, 0.23), smoothstep(-0.55 - s, 0.10 + s, y));
  c = mix(c, vec3(0.92, 0.82, 0.66), smoothstep(0.0 - s, 0.85 + s, y));
  float flag = panel(r, normalize(vec3(0.42, 0.22, 0.88)), vec2(0.13, 1.1), s * 0.8) + panel(r, normalize(vec3(-0.86, -0.05, 0.50)), vec2(0.18, 1.2), s * 0.8);
  c *= 1.0 - 0.78 * clamp(flag, 0.0, 1.0) * (1.0 - 0.6 * rough);
  float dim = 1.0 / (1.0 + 2.2 * rough);
  c += uKey * 8.0 * dim * panel(r, L_KEY, vec2(0.34, 0.24), s);
  c += uFill * 3.0 * dim * panel(r, normalize(vec3(0.88, 0.20, 0.42)), vec2(0.10, 0.75), s);
  c += uKey * 1.5 * dim * panel(r, normalize(vec3(-0.12, 0.10, 0.99)), vec2(0.10, 0.80), s);
  c += vec3(1.5, 1.05, 0.60) * dim * panel(r, normalize(vec3(0.15, -0.72, 0.68)), vec2(0.75, 0.10), s);
  return c;
}`;

/** Shadow of the key light: one depth map, nine soft taps */
const SHADOW = /* glsl */ `
uniform sampler2D tShade;
uniform mat4 uShadeM;
uniform float uShadeOn;
float lit(vec3 p, vec3 n) {
  if (uShadeOn < 0.5) return 1.0;
  vec4 q = uShadeM * vec4(p + n * 0.018, 1.0);
  vec3 s = q.xyz / q.w * 0.5 + 0.5;
  if (s.x < 0.01 || s.x > 0.99 || s.y < 0.01 || s.y > 0.99) return 1.0;
  float sum = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++)
    sum += step(s.z - 0.0016, texture2D(tShade, s.xy + vec2(float(x), float(y)) * 0.0021).x);
  return sum / 9.0;
}`;

export const SOLID_VERT = /* glsl */ `
attribute vec4 aTint;       // instanced: colour multiplier, self light
varying vec3 vP, vN, vL, vAx, vC0;
varying vec4 vT;
void main() {
  vL = position;
  mat4 m = modelMatrix;
  vT = vec4(1.0, 1.0, 1.0, 0.0);
#ifdef USE_INSTANCING
  m = modelMatrix * instanceMatrix;
  vT = aTint;
#endif
  vec4 w = m * vec4(position, 1.0);
  vP = w.xyz;
  vN = mat3(m) * normal;
  vAx = mat3(m) * vec3(0.0, 0.0, 1.0);
  vC0 = m[3].xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const SOLID_FRAG = /* glsl */ `
varying vec3 vP, vN, vL, vAx, vC0;
varying vec4 vT;
uniform vec3 uCam, uBase;
uniform float uMetal, uRough, uTurn, uGlow, uFog;
${BACKDROP}
${STUDIO}
${SHADOW}
void main() {
  vec3 v = normalize(uCam - vP), n = normalize(vN);
  if (dot(n, v) < 0.0) n = -n;
  vec3 base = uBase * vT.rgb;
  float nv = max(dot(n, v), 0.0), fr = pow(1.0 - nv, 5.0), sh = lit(vP, n), shade = mix(0.42, 1.0, sh);
  vec3 c;
  if (uMetal > 0.5) {
    vec3 refl;
    vec3 ax = normalize(vAx);
    float face = uTurn * smoothstep(0.90, 0.99, abs(dot(n, ax)));
    if (face > 0.01) {
      // Lathe marks run in circles, so the light fans out across them: the bow tie on a watch part
      vec3 radial = vP - vC0;
      radial = normalize(radial - ax * dot(radial, ax) + 1e-5);
      float r0 = length(vL.xy), px = fwidth(r0);
      float mark = (sin(r0 * 420.0) * 0.6 + sin(r0 * 173.0) * 0.4) * smoothstep(0.012, 0.003, px);
      vec3 a = normalize(n + radial * (0.03 * mark)), b1 = normalize(n + radial * 0.24), b2 = normalize(n - radial * 0.24);
      refl = mix(studio(reflect(-v, n), uRough), studio(reflect(-v, a), uRough) * 0.40 + (studio(reflect(-v, b1), uRough + 0.14) + studio(reflect(-v, b2), uRough + 0.14)) * 0.36, face);
    } else refl = studio(reflect(-v, n), uRough);
    vec3 f0 = mix(base, vec3(1.0, 0.95, 0.86), fr);
    c = f0 * refl * shade + base * (0.055 + 0.13 * max(dot(n, L_KEY), 0.0) * sh);
  } else {
    float k = clamp((dot(n, L_KEY) + 0.25) / 1.25, 0.0, 1.0) * sh;
    c = base * (uKey * k * 0.95 + mix(vec3(0.26, 0.25, 0.28), vec3(0.60, 0.56, 0.50), n.y * 0.5 + 0.5) * shade);
    c += studio(reflect(-v, n), uRough) * (0.045 + 0.90 * fr) * shade;
  }
  c += base * (uGlow + vT.a) * (0.55 + 0.45 * nv);
  float fog = 1.0 - exp(-pow(max(length(uCam - vP) - 3.0, 0.0) * uFog, 1.6));
  c = mix(c, backdrop(gl_FragCoord.xy / uRes), clamp(fog, 0.0, 1.0));
  gl_FragColor = vec4(c, 1.0);
}`;

/** Sculpted crystal. `uClear` 1 bends the room behind it like solid glass, 0 is a thin clear shell over what it holds */
export const CRYSTAL_VERT = /* glsl */ `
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
export const CRYSTAL_FRAG = /* glsl */ `
varying vec3 vP, vN, vL;
varying float vCrest;
uniform sampler2D tGrab;
uniform vec3 uCam, uTint, uDeep, uInner;
uniform float uTime, uClear, uBend, uFade, uFog, uSpark;
${BACKDROP}
${STUDIO}
void main() {
  vec3 v = normalize(uCam - vP), n = normalize(vN);
  if (dot(n, v) < 0.0) n = -n;
  float nv = max(dot(n, v), 0.0), rim = pow(1.0 - nv, 2.2), fold = pow(1.0 - vCrest, 1.4);
  vec2 uv = gl_FragCoord.xy / uRes;
  vec3 nView = (viewMatrix * vec4(n, 0.0)).xyz;
  vec3 mirror = studio(reflect(-v, n), 0.05), through;
  float fr = 0.055 + 0.945 * pow(1.0 - nv, 4.0);
  // Light carried inside the glass: brighter toward the lamp side, pooled in the folds
  float k = clamp(dot(n, L_KEY) * 0.5 + 0.5, 0.0, 1.0);
  vec3 body = mix(uTint, uDeep, fold * 0.85);
  // Slow glints travelling through the folds
  float wave = 0.5 + 0.5 * sin(vL.x * 7.0 + vL.y * 5.0 - vL.z * 6.0 - uTime * 2.2);
  vec3 inner = uInner * (0.25 + 0.75 * wave * wave) * (0.25 + 0.75 * fold) * uSpark;
  vec3 c;
  float a;
  if (uClear > 0.5) {
    vec2 off = nView.xy * uBend * vec2(uRes.y / uRes.x, 1.0);
    through = vec3(textureLod(tGrab, uv - off * 0.965, 1.4).r, textureLod(tGrab, uv - off, 1.4).g, textureLod(tGrab, uv - off * 1.035, 1.4).b);
    through = min(through, vec3(3.0));
    // Light leaves solid glass darkest just inside its outline, and that dark line is what reads as crystal
    through *= mix(0.22, 1.10, smoothstep(0.05, 0.70, nv)) * mix(1.0, 0.32, fold);
    c = through * mix(vec3(1.0), body * 1.2, 0.60) + uDeep * fold * (0.10 + 0.20 * k) + body * (0.01 + 0.07 * k * k) + inner * 0.8;
    c += uTint * pow(1.0 - nv, 5.0) * 0.5;
    c = mix(c, mirror, clamp(fr, 0.0, 1.0)) + mirror * 0.075;
    a = uFade;
  } else {
    c = body * (0.16 + 0.50 * k * k) + uTint * rim * 0.75 + inner + mirror * fr;
    a = clamp(0.10 + 0.55 * rim + 0.34 * fold + max(max(mirror.r, mirror.g) * fr - 0.10, 0.0), 0.0, 0.96) * uFade;
  }
  float fog = 1.0 - exp(-pow(max(length(uCam - vP) - 3.0, 0.0) * uFog, 1.6));
  c = mix(c, backdrop(uv), clamp(fog, 0.0, 1.0));
  gl_FragColor = vec4(c, a);
}`;

/** Blown glass wall: almost nothing face on, bright edges and tall window streaks */
export const THIN_FRAG = /* glsl */ `
varying vec3 vP, vN, vL;
varying float vCrest;
uniform vec3 uCam, uTint;
uniform float uFade;
${STUDIO}
void main() {
  vec3 v = normalize(uCam - vP), n = normalize(vN);
  if (dot(n, v) < 0.0) n = -n;
  float nv = max(dot(n, v), 0.0), rim = pow(1.0 - nv, 2.6), fr = 0.05 + 0.95 * pow(1.0 - nv, 4.0);
  vec3 m = studio(reflect(-v, n), 0.03);
  vec3 c = m * fr + uTint * rim * 0.85;
  // Premultiplied: light on top, a little cover at the edges
  gl_FragColor = vec4(c, 0.62 * rim + 0.03) * uFade;
}`;

/** Memory cards: a slab of crystal holding one luminous picture. Every picture is drawn here from plain shapes */
export const CARD_VERT = /* glsl */ `
attribute vec4 aA;          // picture, hue (0 gold .. 1 sapphire), grey, fade
attribute vec4 aB;          // light, seed, edge light, unused
varying vec3 vP, vN, vL, vNl;
varying vec4 vA, vB;
void main() {
  vL = position;
  vNl = normal;
  vA = aA;
  vB = aB;
  mat4 m = modelMatrix * instanceMatrix;
  vec4 w = m * vec4(position, 1.0);
  vP = w.xyz;
  vN = mat3(m) * normal;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const CARD_FRAG = /* glsl */ `
varying vec3 vP, vN, vL, vNl;
varying vec4 vA, vB;
uniform vec3 uCam;
uniform vec2 uHalf;
uniform float uTime, uFog;
${BACKDROP}
${STUDIO}
float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float boxd(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
float ink(float d, float w) { return smoothstep(w, -w, d); }
vec3 burst(vec2 p, vec2 at, float r, vec3 col, float seed) {
  vec2 q = p - at;
  float a = atan(q.y, q.x), d = length(q), ray = pow(0.5 + 0.5 * cos(a * 14.0 + seed), 10.0);
  float tip = exp(-pow((d - r * 0.92) / (r * 0.10), 2.0));
  return col * (ray * smoothstep(r, r * 0.25, d) * smoothstep(0.02, r * 0.35, d) * 1.5 + tip * ray * 2.6 + exp(-d * d / (r * r * 0.02)) * 1.2);
}
vec3 picture(float kind, vec2 p, float hue, float seed, float w) {
  // Two skies: late golden afternoon, and clear sapphire
  vec3 low = mix(vec3(1.15, 0.70, 0.26), vec3(0.52, 0.80, 1.05), hue), high = mix(vec3(0.95, 0.30, 0.045), vec3(0.035, 0.18, 0.78), hue);
  vec3 dark = mix(vec3(0.26, 0.065, 0.012), vec3(0.010, 0.045, 0.24), hue), lamp = vec3(1.55, 1.25, 0.72);
  float y = p.y * 0.5 + 0.5;
  vec3 c = mix(low, high, smoothstep(0.25, 1.05, y));
  if (kind < 0.5) {                       // sun over the sea
    vec2 s = vec2(0.30, 0.18);
    float d = length(p - s);
    c += lamp * (ink(d - 0.30, w) * 0.9 + 0.45 * exp(-d * 2.6));
    float sea = ink(p.y + 0.12, w);
    float glit = ink(abs(p.x - s.x) - (0.16 + 0.30 * (-p.y)) * (0.55 + 0.45 * sin(p.y * 34.0 + uTime * 3.0 + seed)), 0.05 + w);
    c = mix(c, mix(high, dark, smoothstep(-0.1, -1.0, p.y)) + lamp * glit * 0.75, sea);
  } else if (kind < 1.5) {                // hills and a balloon
    vec2 b = p - vec2(-0.45, 0.30 + 0.03 * sin(uTime + seed));
    float d = length(b * vec2(1.0, 0.92)) - 0.29;
    c += lamp * 0.35 * exp(-length(p - vec2(0.8, 0.5)) * 1.8);
    vec3 skin = mix(vec3(1.25, 0.98, 0.55), mix(vec3(0.06, 0.24, 0.95), vec3(1.0, 0.42, 0.04), hue), step(0.0, sin(b.x * 21.0 / sqrt(max(1.0 - b.y * b.y * 6.0, 0.12)))));
    c = mix(c, skin * (0.75 + 0.6 * smoothstep(0.2, -0.3, b.x + 0.2)), ink(d, w));
    c = mix(c, dark, ink(boxd(b + vec2(0.0, 0.47), vec2(0.055, 0.045)), w));
    c = mix(c, mix(high, dark, 0.35), ink(p.y + 0.42 - 0.20 * sin(p.x * 2.1 + 1.0), w));
    c = mix(c, dark, ink(p.y + 0.66 - 0.16 * sin(p.x * 2.7 + 3.6), w));
  } else if (kind < 2.5) {                // night sky, crescent moon
    c = mix(mix(low, high, 0.75), dark * 0.8, smoothstep(0.0, 0.8, y));
    for (int i = 0; i < 9; i++) {
      float f = float(i) + seed * 7.0;
      vec2 at = vec2(h1(f + 0.3) * 2.6 - 1.3, h1(f + 9.1) * 1.3 - 0.35);
      c += lamp * exp(-dot(p - at, p - at) * 900.0) * (0.7 + 0.5 * sin(uTime * 3.0 + f * 4.0)) * 1.6;
    }
    vec2 m = p - vec2(0.42, 0.34);
    c = mix(c, lamp * 1.15, ink(max(length(m) - 0.31, 0.27 - length(m - vec2(0.15, 0.08))), w));
    c = mix(c, dark * 0.55, ink(p.y + 0.55 - 0.13 * sin(p.x * 3.1) - 0.07 * sin(p.x * 7.0 + 1.0), w));
  } else if (kind < 3.5) {                // little sailing boat
    c += lamp * 0.35 * exp(-length(p - vec2(-0.7, 0.6)) * 2.0);
    vec2 q = p - vec2(0.05, 0.02 * sin(uTime * 1.6 + seed));
    float sail = max(max(-(q.x + 0.02), q.y - 0.62), (q.x - 0.02) * 0.80 + (q.y + 0.18) * 0.60 - 0.33);
    float jib = max(max(q.x + 0.06, -(q.y + 0.18)), -(q.x + 0.06) * 0.86 + q.y * 0.50 - 0.18);
    c = mix(c, vec3(1.35, 1.22, 0.95), ink(max(sail, -(q.y + 0.18)), w));
    c = mix(c, mix(vec3(0.07, 0.26, 0.95), vec3(1.1, 0.50, 0.06), hue), ink(jib, w));
    c = mix(c, dark, ink(max(max(q.y + 0.24, -(q.y + 0.42)), abs(q.x) - 0.44 - q.y * 0.5), w));
    float sea = p.y + 0.36 - 0.035 * sin(p.x * 9.0 + uTime * 2.0 + seed);
    c = mix(c, mix(high, dark, smoothstep(-0.3, -1.0, p.y)) + lamp * 0.16 * smoothstep(0.7, 1.0, sin(p.x * 13.0 + p.y * 40.0 + uTime * 2.0)), ink(sea, w));
  } else if (kind < 4.5) {                // new year fireworks
    c = mix(dark * 1.1, dark * 0.5, y);
    float pop = 0.90 + 0.10 * sin(uTime * 2.4 + seed * 5.0);
    c += burst(p, vec2(-0.42, 0.28), 0.62 * pop, vec3(1.6, 0.85, 0.20), seed) + burst(p, vec2(0.62, 0.02), 0.46 * pop, vec3(0.25, 0.65, 1.8), seed + 2.0);
    c = mix(c, dark * 0.30, ink(p.y + 0.72 - 0.10 * step(0.5, h1(floor(p.x * 5.0) + seed)) - 0.10 * h1(floor(p.x * 5.0) + 3.0), w));
  } else if (kind < 5.5) {                // one tree on a hill
    float d = length(p - vec2(-0.35, 0.05));
    c += lamp * (ink(d - 0.40, w) * 0.65 + 0.40 * exp(-d * 2.2));
    vec2 t = p - vec2(0.34, 0.0);
    float crown = min(min(length(t - vec2(0.0, 0.26)) - 0.27, length(t - vec2(-0.22, 0.10)) - 0.20), length(t - vec2(0.22, 0.12)) - 0.21);
    c = mix(c, dark, ink(min(crown, boxd(t + vec2(0.0, 0.25), vec2(0.035, 0.28))), w));
    c = mix(c, dark * 0.8, ink(p.y + 0.62 - 0.22 * cos((p.x - 0.3) * 1.3), w));
  } else if (kind < 6.5) {                // mountain lake
    c += lamp * 0.40 * exp(-length(p - vec2(0.5, 0.55)) * 2.0);
    float my = abs(p.y + 0.22) - 0.22, ridge = 0.46 - abs(p.x + 0.35) * 0.80, ridge2 = 0.26 - abs(p.x - 0.62) * 0.66;
    float up = p.y > -0.22 ? p.y : -0.44 - p.y;
    vec3 rock = mix(high, dark, 0.55);
    c = mix(c, mix(rock, low, 0.25), ink(up - ridge2, w));
    c = mix(c, up > ridge - 0.17 + 0.05 * sin(p.x * 26.0) ? vec3(1.35, 1.25, 1.08) : rock, ink(up - ridge, w));
    c = mix(c, c * 0.62 + high * 0.20, ink(p.y + 0.22, w));
    c += lamp * 0.35 * exp(-pow((p.y + 0.22) * 60.0, 2.0));
  } else {                                // routine: the same grey block of windows, every single day
    c = mix(vec3(0.62), vec3(0.42), y);
    c = mix(c, vec3(0.10), ink(boxd(p - vec2(0.0, -0.22), vec2(0.86, 0.80)), w));
    vec2 g = p * vec2(2.7, 2.9) + vec2(0.5, 0.20), cell = fract(g) - 0.5;
    float inside = step(abs(p.x), 0.76) * step(p.y, 0.46);
    c = mix(c, vec3(0.66), inside * ink(boxd(cell, vec2(0.25, 0.27)), w * 2.9));
  }
  return c;
}
void main() {
  if (vA.w < 0.004) discard;
  vec3 v = normalize(uCam - vP), n = normalize(vN);
  if (dot(n, v) < 0.0) n = -n;
  float nv = max(dot(n, v), 0.0);
  vec2 p = vL.xy / uHalf.y, b = vec2(uHalf.x / uHalf.y, 1.0);
  float d = boxd(p, b - 0.20) - 0.20, w = clamp(length(fwidth(p)) * 0.8, 0.006, 0.2);
  float flat_ = smoothstep(0.7, 0.95, abs(vNl.z));
  float pic = ink(d + 0.115, w) * flat_, line = ink(abs(d + 0.115) - 0.020, w) * flat_;
  vec3 art = picture(vA.x, p, vA.y, floor(vB.y * 64.0 + 0.5) / 64.0, w);
  float grey = dot(art, vec3(0.30, 0.55, 0.15));
  art = mix(art, vec3(grey) * vec3(0.86, 0.90, 1.0) * 0.72, vA.z);
  art *= vB.x * (1.0 - 0.16 * smoothstep(0.5, 1.6, length(p)));
  vec3 mirror = studio(reflect(-v, n), 0.03);
  float fr = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  vec3 rimC = mix(mix(vec3(1.0, 0.80, 0.42), vec3(0.62, 0.84, 1.0), vA.y), vec3(0.46, 0.49, 0.55), vA.z);
  vec3 edge = rimC * (0.40 + 0.45 * (1.0 - flat_) + vB.z) + mirror * 0.16;
  vec3 c = mix(edge, art, pic);
  c = mix(c, mix(vec3(1.0, 0.60, 0.15), vec3(0.42), vA.z) * (0.55 + mirror * 0.55), line * 0.9);
  c += mirror * fr * (1.0 - 0.45 * pic);
  float a = mix(0.66 + 0.30 * (1.0 - flat_), 0.955, max(pic, line));
  float fog = 1.0 - exp(-pow(max(length(uCam - vP) - 3.0, 0.0) * uFog, 1.6));
  c = mix(c, backdrop(gl_FragCoord.xy / uRes), clamp(fog, 0.0, 1.0));
  gl_FragColor = vec4(c, a * vA.w);
}`;

/** Living wires: warm glass thread, with a bright packet that travels at a true speed along its arc length */
export const WIRE_VERT = /* glsl */ `
attribute vec2 aWire;       // arc length from the first node, thickness class
varying vec3 vP, vN;
varying vec2 vW;
void main() {
  vW = aWire;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = w.xyz;
  vN = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const WIRE_FRAG = /* glsl */ `
varying vec3 vP, vN;
varying vec2 vW;
uniform vec3 uCam, uBase, uHot;
uniform vec4 uPulse[8];     // front (arc length), tail length, strength, only the hero route when 1
uniform float uLit, uGrown;
${STUDIO}
void main() {
  if (vW.x > uGrown) discard;
  vec3 v = normalize(uCam - vP), n = normalize(vN);
  float nv = max(dot(n, v), 0.0), k = clamp(dot(n, L_KEY) * 0.6 + 0.4, 0.0, 1.0);
  float hot = 0.0;
  for (int i = 0; i < 8; i++) {
    float d = uPulse[i].x - vW.x;
    float on = d > 0.0 ? exp(-d / max(uPulse[i].y, 1e-3) * 2.2) : exp(-d * d * 900.0);
    hot = max(hot, on * uPulse[i].z * (uPulse[i].w > 0.5 ? step(0.5, vW.y) : 1.0));
  }
  vec3 c = uBase * (uKey * k * 0.80 + 0.30 + uLit) + uBase * pow(1.0 - nv, 2.0) * 0.5;
  c += studio(reflect(-v, n), 0.45) * 0.10;
  c = mix(c, uHot * (1.1 + 1.6 * nv * nv), smoothstep(0.22, 0.42, hot));
  c = mix(c, vec3(3.2, 3.6, 4.2), smoothstep(0.88, 1.0, hot) * 0.7);
  gl_FragColor = vec4(c, 1.0);
}`;

const SAFE = /* glsl */ `
vec3 safe(vec3 c, float top) {
  return vec3(c.r > 0.0 ? min(c.r, top) : 0.0, c.g > 0.0 ? min(c.g, top) : 0.0, c.b > 0.0 ? min(c.b, top) : 0.0);
}`;
/** Half-resolution gather blur; alpha carries the circle of confusion. Same lens as cable3d, but silhouettes in focus stay crisp */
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
  float c0 = coc(vUv), z0 = viewZ(vUv);
  vec3 sum = safe(textureLod(tMap, vUv, uLod * 0.5).rgb, 14.0);
  float w = 1.0;
  float widest = c0;
  for (int i = 0; i < 28; i++) {
    float r = sqrt((float(i) + 0.5) / 28.0);
    float a = float(i) * 2.399963;
    vec2 off = vec2(cos(a), sin(a)) * r * uAperture * 1.5;
    vec2 uv = vUv + off * uTexel;
    float c = coc(uv);
    // Blur from behind never spills over something sharp in front of it
    if (viewZ(uv) > z0 * 1.02) c = min(c, c0);
    float k = smoothstep(r * uAperture * 1.5 - 1.5, r * uAperture * 1.5 + 1.5, max(c, 0.0));
    sum += safe(textureLod(tMap, uv, uLod).rgb, 14.0) * k;
    w += k;
    widest = max(widest, c * k);
  }
  gl_FragColor = vec4(sum / w, smoothstep(0.8, 3.5, widest));
}
`;
/** Only real light blooms: the threshold sits above the champagne backdrop */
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
  gl_FragColor = vec4(c * smoothstep(1.15, 2.8, max(c.r, max(c.g, c.b))), 1.0);
}`;
export const GRADE_FRAG = /* glsl */ `
uniform sampler2D tMap, tDof, tB0, tB1, tB2;
uniform float uDof, uBloom, uExposure, uFlash;
varying vec2 vUv;
${SAFE}
vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec3 c = safe(texture2D(tMap, vUv).rgb, 40.0);
  if (uDof > 0.5) { vec4 b = texture2D(tDof, vUv); c = mix(c, b.rgb, b.a); }
  c += (texture2D(tB0, vUv).rgb * 0.40 + texture2D(tB1, vUv).rgb * 0.42 + texture2D(tB2, vUv).rgb * 0.36) * uBloom;
  c *= uExposure * (1.0 + uFlash);
  float m = max(max(c.r, max(c.g, c.b)), 1e-4);
  c = mix(film(c), c / m * film(vec3(m)).r, 0.50);
  c = pow(c, vec3(1.0 / 2.2));
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.42);
  c = clamp(mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, 1.16), 0.0, 1.0);
  // House rule for this Short: gold may meet sapphire, but the mix turns pearl, never pink
  c.g = max(c.g, min(c.r, c.b));
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor = vec4(c + (n - 0.5) / 200.0, 1.0);
}`;
