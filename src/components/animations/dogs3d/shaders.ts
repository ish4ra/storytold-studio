import { NOISE } from '../cable3d/shaders';

export const NAVY = '#070B14';
export const AMBER = '#F59E0B';
export const IVORY = '#FEF3C7';
export const FROST = '#60A5FA';

export const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** Light budget: deep amber where thin, ivory where it gathers */
const GOLD = /* glsl */ `
vec3 gold(float k) {
  vec3 c = mix(vec3(0.62, 0.13, 0.006), vec3(0.95, 0.36, 0.018), smoothstep(0.0, 0.45, k));
  return mix(c, vec3(1.0, 0.80, 0.46), smoothstep(0.45, 1.25, k));
}`;

/** World points with a rim-weighted glow; each one lets go at its own time and drifts up on a closed-form path */
export const DUST_VERT = /* glsl */ `
attribute vec3 aNormal;
attribute vec4 aSeed;    // random, random, release order, size
uniform float uTime, uPx, uSize, uAge, uSpan, uGain, uRim, uCore, uLift, uMirror;
uniform vec3 uCam;
uniform float uBrow, uNeck;
/** The inner eyebrow lift (levator anguli oculi medialis) */
vec3 lift(vec3 p) {
  vec2 d = (vec2(abs(p.x), p.y) - vec2(0.036, 0.946)) / vec2(0.036, 0.024);
  float w = exp(-dot(d, d)) * smoothstep(0.20, 0.27, p.z) * uBrow;
  return p + vec3(-sign(p.x) * 0.006, 0.017, 0.003) * w;
}
varying float vA;
varying float vHot;
void main() {
  float age = max(0.0, uAge - aSeed.z * uSpan);
  float hero = step(0.86, aSeed.x);
  float e = 1.0 - exp(-age * 1.7);
  vec3 p = lift(position) + aNormal * 0.0035 * sin(uTime * 1.3 + aSeed.x * 40.0);
  p += aNormal * e * (0.05 + 0.16 * aSeed.y);
  p.y += uLift * (0.20 * age + 0.13 * age * age) * (0.35 + 0.9 * aSeed.x);
  float w = min(age, 2.5);
  p.x += w * 0.075 * sin(p.y * 4.2 + aSeed.y * 6.28 + uTime * 0.7);
  p.z += w * 0.075 * cos(p.y * 3.7 + aSeed.x * 6.28 + uTime * 0.6);
  p.y = mix(p.y, -p.y, uMirror);
  vec3 n = aNormal; n.y = mix(n.y, -n.y, uMirror);
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vec3 wn = normalize(mat3(modelMatrix) * n);
  vec3 v = normalize(uCam - wp.xyz);
  float nv = dot(wn, v);
  float rim = pow(1.0 - min(abs(nv), 1.0), 2.3);
  float face = nv > 0.0 ? 1.0 : 0.30;
  float held = (uCore + uRim * rim) * face;
  float freeA = 0.55 * exp(-age * mix(1.9, 0.75, hero)) * (1.0 + hero);
  float a = mix(held, freeA, smoothstep(0.0, 0.25, age)) * smoothstep(uNeck, uNeck + 0.20, position.y + 0.05 * sin(position.x * 40.0));
  a *= 0.72 + 0.28 * sin(uTime * (2.0 + 3.0 * aSeed.y) + aSeed.x * 50.0);
  vec4 mv = viewMatrix * wp;
  gl_Position = projectionMatrix * mv;
  float s = uSize * aSeed.w * (1.0 + 0.9 * hero * smoothstep(0.0, 0.3, age)) * uPx / max(-mv.z, 0.05);
  gl_PointSize = clamp(s, 1.6, 90.0);
  vA = a * uGain * min(1.0, s * s / 2.56);
  vHot = a * 1.1 + 0.25 * aSeed.y;
}`;
export const DUST_FRAG = /* glsl */ `
varying float vA;
varying float vHot;
${GOLD}
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = pow(max(1.0 - d, 0.0), 1.7);
  gl_FragColor = vec4(gold(vHot) * a * vA, 1.0);
}`;

/** Soft dark motes inside the body, so the gold reads against a bright doorway */
export const SHADE_FRAG = /* glsl */ `
varying float vA;
uniform vec3 uTint;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(uTint, pow(max(1.0 - d, 0.0), 1.2) * vA);
}`;
export const SHADE_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uPx, uSize, uAge, uSpan, uGain, uNeck;
varying float vA;
void main() {
  float age = max(0.0, uAge - aSeed.z * uSpan);
  vec4 mv = modelViewMatrix * vec4(position + vec3(0.0, 0.12 * age, 0.0), 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uSize * uPx / max(-mv.z, 0.05), 1.0, 220.0);
  vA = uGain * exp(-age * 5.0) * smoothstep(uNeck, uNeck + 0.24, position.y);
}`;

/** Camera-facing light ribbons */
export const RIBBON_VERT = /* glsl */ `
attribute vec3 aTan;
attribute vec3 aNormal;
attribute vec4 aInfo;    // side, 0..1 along, seed, release order
uniform float uPx, uWidth, uAge, uSpan, uMirror;
uniform vec3 uCam;
uniform float uBrow, uNeck;
/** The inner eyebrow lift (levator anguli oculi medialis) */
vec3 lift(vec3 p) {
  vec2 d = (vec2(abs(p.x), p.y) - vec2(0.036, 0.946)) / vec2(0.036, 0.024);
  float w = exp(-dot(d, d)) * smoothstep(0.20, 0.27, p.z) * uBrow;
  return p + vec3(-sign(p.x) * 0.006, 0.017, 0.003) * w;
}
varying vec4 vI;
varying float vRim;
varying float vNeck;
varying float vAge;
varying float vHigh;
void main() {
  float age = max(0.0, uAge - aInfo.w * uSpan);
  vec3 p = lift(position) + aNormal * age * 0.10;
  p.y += age * age * 0.10;
  vec3 tn = aTan, nn = aNormal;
  p.y = mix(p.y, -p.y, uMirror); tn.y = mix(tn.y, -tn.y, uMirror); nn.y = mix(nn.y, -nn.y, uMirror);
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vec3 v = normalize(uCam - wp.xyz);
  vec3 t = normalize(mat3(modelMatrix) * tn);
  vec3 side = normalize(cross(t, v) + 1e-5);
  float dist = length(uCam - wp.xyz);
  float w = max(uWidth * (0.25 + 0.75 * sin(3.14159 * aInfo.y)), 0.75 * dist / uPx);
  wp.xyz += side * aInfo.x * w;
  float nv = dot(normalize(mat3(modelMatrix) * nn), v);
  vRim = pow(1.0 - min(abs(nv), 1.0), 1.7) * (nv > 0.0 ? 1.0 : 0.25);
  vRim *= smoothstep(uNeck, uNeck + 0.20, position.y);
  vI = aInfo;
  vNeck = smoothstep(uNeck, uNeck + 0.20, position.y);
  vAge = age;
  gl_Position = projectionMatrix * viewMatrix * wp;
  vHigh = gl_Position.y / max(gl_Position.w, 0.05);
}`;
export const RIBBON_FRAG = /* glsl */ `
uniform float uTime, uGain, uCore, uFlow, uCold, uHead, uCut, uFoot;
varying vec4 vI;
varying float vRim;
varying float vNeck;
varying float vAge;
varying float vHigh;
${GOLD}
void main() {
  float across = 1.0 - abs(vI.x);
  float ends = smoothstep(0.0, 0.18, vI.y) * smoothstep(1.0, 0.72, vI.y);
  float pulse = pow(0.5 + 0.5 * sin(6.28318 * (vI.y * 1.3 - uTime * uFlow + vI.z * 7.0)), 6.0);
  float a = (uCore + vRim) * (0.55 + 1.1 * pulse) * ends * vNeck * smoothstep(0.0, 0.7, across) * exp(-vAge * 6.0);
  a *= smoothstep(uHead, uHead - 0.05, vI.y) * (1.0 + 2.5 * exp(-pow((vI.y - uHead + 0.03) * 22.0, 2.0)));
  float shard = fract(sin(floor(vI.y * 15.0) * 12.99 + vI.z * 78.23) * 43758.5453);
  a *= smoothstep(uCut - 0.12, uCut, shard + 0.001);
  // Ease off behind the captions
  a *= mix(1.0, 0.07 + 0.93 * smoothstep(-0.70, -0.46, vHigh), uFoot);
  vec3 c = mix(gold(a * 0.9 + 0.12), vec3(0.09, 0.22, 0.55), uCold);
  gl_FragColor = vec4(c * a * uGain, 1.0);
}`;

/** Everything in the room is lit analytically by one doorway: shafts, soft edges and reflections stay exact */
export const ROOM = /* glsl */ `
uniform vec4 uDoor;      // centre x, half width, height, z
uniform vec3 uBeam;      // travel direction of the light
uniform vec3 uSun, uSkyHi, uSkyLo, uFill, uAmb;
uniform vec4 uGlowP;     // golden presence: position, strength
uniform vec3 uCam;
uniform float uTime;
${NOISE}
float doorGate(vec2 q, float soft) {
  float x = smoothstep(uDoor.y + soft, uDoor.y - soft, abs(q.x - uDoor.x));
  return x * smoothstep(uDoor.z + soft, uDoor.z - soft, q.y);
}
/** How much direct light reaches p through the doorway */
float shaft(vec3 p) {
  float s = (p.z - uDoor.w) / uBeam.z;
  if (s < 0.0) return 0.0;
  return doorGate(p.xy - uBeam.xy * s, 0.012 + 0.030 * s);
}
vec3 outside(float y) {
  float h = clamp(y / uDoor.z, -0.4, 1.4);
  vec3 c = mix(uSkyLo, uSkyHi, smoothstep(0.02, 0.72, h));
  return c + uSkyLo * 0.9 * exp(-pow((h - 0.10) * 6.0, 2.0));
}
/** What a mirror at p sees along r */
vec3 mirror(vec3 p, vec3 r, float rough) {
  vec3 c = uAmb * (0.35 + 0.35 * r.y);
  if (r.z < -0.02) {
    float s = (uDoor.w - p.z) / r.z;
    vec2 q = p.xy + r.xy * s;
    c = mix(c, outside(q.y), doorGate(q, 0.01 + rough * s) * step(-0.05, q.y + rough * s));
  }
  return c;
}`;
export const ROOM_VERT = /* glsl */ `
varying vec3 vP;
varying vec3 vN;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const FLOOR_FRAG = /* glsl */ `
varying vec3 vP;
varying vec3 vN;
${ROOM}
void main() {
  vec3 v = normalize(uCam - vP);
  vec2 g = vP.xz;
  vec2 tile = vec2(1.15, 0.86);
  vec2 q = g / tile + vec2(0.5, 0.13);
  float row = floor(q.y);
  q.x += 0.5 * mod(row, 2.0);
  vec2 id = floor(q), f = (fract(q) - 0.5) * tile;
  vec2 ed = tile * 0.5 - abs(f);
  float dist = length(uCam - vP);
  float joint = 1.0 - smoothstep(0.003, 0.006 + 0.0012 * dist, min(ed.x, ed.y));
  float tone = 0.82 + 0.36 * h21(id + 3.7);
  float cloud = fbm(g * 2.6 + id * 5.1), fine = fbm(g * 21.0);
  vec3 alb = vec3(0.026, 0.036, 0.058) * tone * (0.72 + 0.42 * cloud + 0.22 * fine) * (1.0 - 0.72 * joint);
  vec2 b = (vec2(fbm(g * 9.0), fbm(g * 9.0 + 7.3)) - 0.47) * 0.050 + (h21(id) - 0.5) * 0.010;
  vec3 n = normalize(vec3(b.x, 1.0, b.y));
  float sun = shaft(vP);
  vec3 c = alb * uSun * sun * max(-uBeam.y, 0.0) * 5.0;
  // Skylight spilling from the opening
  vec3 d = vec3(uDoor.x, uDoor.z * 0.45, uDoor.w) - vP;
  float r2 = dot(d, d);
  c += alb * uFill * 3.2 * max(d.y, 0.0) / (0.4 + r2 * sqrt(r2)) ;
  c += alb * uAmb * 5.0;
  float fr = 0.030 + 0.60 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
  c += mirror(vP, reflect(-v, n), 0.055) * fr * (0.75 + 0.5 * cloud) * (1.0 - 0.8 * joint);
  vec3 gd = uGlowP.xyz - vP;
  c += (alb * 5.0 + 0.012) * vec3(1.0, 0.40, 0.06) * uGlowP.w * 0.16 / (0.10 + dot(gd, gd));
  gl_FragColor = vec4(c, 1.0);
}`;
export const WALL_FRAG = /* glsl */ `
varying vec3 vP;
varying vec3 vN;
uniform vec3 uAlb;
${ROOM}
void main() {
  vec3 n = normalize(vN);
  vec3 alb = uAlb * (0.90 + 0.20 * fbm(vP.xy * 5.0 + vP.z * 3.0));
  vec3 d = vec3(uDoor.x, uDoor.z * 0.4, uDoor.w - 0.35) - vP;
  float r2 = dot(d, d);
  vec3 c = alb * uFill * 1.3 * max(dot(n, normalize(d)), 0.0) / (0.10 + r2);
  c += alb * uAmb * (0.6 + 1.6 * exp(-vP.y * 0.9)) * 2.0;
  // Light bounced up off the bright floor
  float bounce = exp(-pow((vP.x - uDoor.x) / 1.1, 2.0)) * exp(-vP.y * 0.95);
  c += alb * uSun * 0.20 * bounce * (0.35 + 0.65 * max(n.z, 0.0));
  c += alb * uSun * shaft(vP + n * 0.01) * max(dot(n, -uBeam), 0.0) * 1.2;
  vec3 gd = uGlowP.xyz - vP;
  float g2 = dot(gd, gd);
  c += alb * vec3(1.0, 0.40, 0.06) * uGlowP.w * 0.9 * max(dot(n, normalize(gd)), 0.0) / (0.15 + g2);
  gl_FragColor = vec4(c, 1.0);
}`;
export const SKY_FRAG = /* glsl */ `
varying vec3 vP;
varying vec3 vN;
${ROOM}
void main() {
  // Seen from the camera, wherever the pane stands
  float s = (uDoor.w - uCam.z) / (vP.z - uCam.z);
  float y = mix(uCam.y, vP.y, s);
  vec3 c = outside(y) * (0.94 + 0.12 * fbm(vP.xy * vec2(0.5, 1.6)));
  gl_FragColor = vec4(c, 1.0);
}`;
export const METAL_FRAG = /* glsl */ `
varying vec3 vP;
varying vec3 vN;
uniform vec3 uAlb;
uniform float uRough, uMetal;
${ROOM}
void main() {
  vec3 n = normalize(vN), v = normalize(uCam - vP);
  if (dot(n, v) < 0.0) n = -n;
  n = normalize(n + (vec3(vnoise(vP.xy * 260.0), vnoise(vP.yz * 260.0), vnoise(vP.zx * 260.0)) - 0.5) * 0.10 * uRough * 3.0);
  vec3 r = reflect(-v, n);
  float sun = shaft(vP);
  float fr = pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 f0 = mix(vec3(0.04), uAlb, uMetal);
  vec3 F = f0 + (1.0 - f0) * fr * 0.7;
  vec3 h = normalize(v - uBeam);
  float pw = mix(420.0, 24.0, uRough);
  // Two studio strips keep the brass gleaming when the room goes cold
  float strip = smoothstep(0.30, 0.42, r.y) * smoothstep(0.66, 0.54, r.y) * smoothstep(-0.55, 0.35, r.z);
  float kick = smoothstep(0.86, 0.97, dot(r, normalize(vec3(-0.72, 0.42, 0.55))));
  vec3 c = F * (vec3(1.0, 0.80, 0.52) * (1.15 * strip + 3.0 * kick) + vec3(0.17, 0.14, 0.11) * (0.7 + 0.6 * r.y));
  c += F * uSun * sun * pow(max(dot(n, h), 0.0), pw) * (pw + 8.0) * 0.030;
  c += F * (mirror(vP, r, 0.03 + uRough * 0.35) * 1.5 + uFill * 0.10 * smoothstep(-0.2, 0.9, r.y));
  c += uAlb * mix(1.0, 0.30, uMetal) * (uSun * sun * max(dot(n, -uBeam), 0.0) * 0.5 + uAmb * (1.2 + 0.8 * n.y));
  vec3 gd = uGlowP.xyz - vP;
  float g2 = dot(gd, gd);
  vec3 gn = normalize(gd);
  c += vec3(1.0, 0.42, 0.07) * uGlowP.w * (F * 3.0 * pow(max(dot(r, gn), 0.0), 9.0) + uAlb * 0.35 * max(dot(n, gn), 0.0)) / (0.25 + g2);
  // Contact shade where it rests on the slate
  c *= 0.45 + 0.55 * smoothstep(0.0, 0.02, vP.y);
  gl_FragColor = vec4(c, 1.0);
}`;
/** The visible beam: a short march through the doorway's light, drawn at quarter size */
export const HAZE_FRAG = /* glsl */ `
varying vec2 vUv;
uniform mat4 uInvPV;
uniform float uHaze;
${ROOM}
void main() {
  vec4 h = uInvPV * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dir = normalize(h.xyz / h.w - uCam);
  float far = 9.0;
  if (dir.y < -0.001) far = min(far, -uCam.y / dir.y);
  if (dir.z < -0.001) far = min(far, (uDoor.w - uCam.z) / dir.z);
  float jit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  float sum = 0.0;
  const int N = 26;
  float dt = far / float(N);
  for (int i = 0; i < N; i++) {
    vec3 p = uCam + dir * (float(i) + jit) * dt;
    float dens = 0.65 + 0.7 * vnoise(p.xy * 1.7 + vec2(p.z * 1.1 - uTime * 0.05, uTime * 0.04));
    sum += shaft(p) * dens * dt;
  }
  float fwd = 0.5 + 0.9 * pow(max(dot(dir, -uBeam), 0.0), 5.0);
  gl_FragColor = vec4(uSun * sum * uHaze * fwd, 1.0);
}`;

// ---------------------------------------------------------------- post
const SAFE = /* glsl */ `
vec3 safe(vec3 c, float top) {
  return vec3(c.r > 0.0 ? min(c.r, top) : 0.0, c.g > 0.0 ? min(c.g, top) : 0.0, c.b > 0.0 ? min(c.b, top) : 0.0);
}`;
export const BRIGHT_FRAG = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uTexel;
varying vec2 vUv;
${SAFE}
void main() {
  vec3 c = vec3(0.0);
  for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++)
    c += safe(texture2D(tMap, vUv + (vec2(float(x), float(y)) - 0.5) * 2.0 * uTexel).rgb, 9.0);
  c *= 0.25;
  gl_FragColor = vec4(c * smoothstep(0.30, 1.5, max(c.r, max(c.g, c.b))), 1.0);
}`;
export const GRADE_FRAG = /* glsl */ `
uniform sampler2D tMap, tHaze, tB0, tB1, tB2;
uniform float uBloom, uExposure, uVignette, uFloor, uSeed, uHazeOn;
varying vec2 vUv;
${SAFE}
vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec3 c = safe(texture2D(tMap, vUv).rgb, 60.0);
  c += safe(texture2D(tHaze, vUv).rgb, 20.0) * uHazeOn;
  c += (texture2D(tB0, vUv).rgb * 0.38 + texture2D(tB1, vUv).rgb * 0.46 + texture2D(tB2, vUv).rgb * 0.58) * uBloom;
  c *= 1.0 - uVignette * smoothstep(0.34, 0.84, length(vUv - vec2(0.5, 0.54)));
  c *= 1.0 - uFloor * smoothstep(0.30, 0.08, vUv.y);
  c *= uExposure;
  float m = max(max(c.r, max(c.g, c.b)), 1e-4);
  c = mix(film(c), c / m * film(vec3(m)).r, 0.45);
  c = pow(c, vec3(1.0 / 2.2));
  // Blacks settle on twilight navy #070B14
  vec3 lift = vec3(0.027, 0.043, 0.078);
  c = c * (1.0 - lift) + lift;
  float n = fract(sin(dot(gl_FragCoord.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor = vec4(c + (n - 0.5) / 150.0, 1.0);
}`;

// ---------------------------------------------------------------- scenes
/** Plain coloured sprites, placed by the scene */
export const DOT_VERT = /* glsl */ `
attribute vec4 aCol;     // rgb, size
uniform float uPx;
varying vec3 vC;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float s = aCol.w * uPx / max(-mv.z, 0.05);
  gl_PointSize = clamp(s, 1.6, 160.0);
  vC = aCol.rgb * min(1.0, s * s / 2.56);
}`;
export const DOT_FRAG = /* glsl */ `
varying vec3 vC;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = pow(max(1.0 - d, 0.0), 2.2) + 0.9 * smoothstep(0.34, 0.16, d);
  gl_FragColor = vec4(vC * a, 1.0);
}`;
/** Points on the globe: gold until their moment, one flare, then quiet silver blue */
export const CITY_VERT = /* glsl */ `
attribute vec4 aSeed;    // random, off time 0..1, size, random
uniform float uPx, uTime, uFrom, uTo, uPulse;
uniform vec3 uCam;
varying vec3 vC;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float facing = dot(normalize(wp.xyz), normalize(uCam - wp.xyz));
  float off = mix(uFrom, uTo, aSeed.y);
  float on = 1.0 - smoothstep(off, off + 0.22, uTime);
  float flare = exp(-pow((uTime - off) * 7.0, 2.0));
  float tw = 0.75 + 0.25 * sin(uTime * (1.5 + 3.0 * aSeed.w) + aSeed.x * 40.0);
  vec3 warm = mix(vec3(0.95, 0.33, 0.02), vec3(1.0, 0.72, 0.34), aSeed.x * aSeed.x);
  vec3 cold = vec3(0.10, 0.20, 0.42) * (0.35 + 0.5 * aSeed.x);
  vC = warm * on * tw * (1.15 + 0.9 * uPulse) + vec3(1.0, 0.86, 0.6) * flare * 1.6 + cold * (1.0 - on);
  vC *= smoothstep(0.02, 0.30, facing);
  vec4 mv = viewMatrix * wp;
  gl_Position = projectionMatrix * mv;
  float s = aSeed.z * (1.0 + 0.8 * flare) * uPx / max(-mv.z, 0.05);
  gl_PointSize = clamp(s, 1.7, 60.0);
  vC *= min(1.0, s * s / 2.89);
}`;
export const EARTH_FRAG = /* glsl */ `
varying vec3 vP;
varying vec3 vN;
varying vec3 vL;
uniform sampler2D uLand;
uniform vec3 uCam;
uniform float uWarm;
${NOISE}
void main() {
  vec3 p = normalize(vL);
  float lon = atan(-p.z, p.x), lat = asin(p.y);
  vec2 uv = vec2(lon / 6.2831853 + 0.5, lat / 3.14159265 + 0.5);
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  if (abs(dx.x) > 0.5) dx.x = 0.0;
  if (abs(dy.x) > 0.5) dy.x = 0.0;
  float land = textureGrad(uLand, uv, dx, dy).r;
  vec3 n = normalize(vN), v = normalize(uCam - vP);
  float nv = max(dot(n, v), 0.0);
  vec3 L = normalize(vec3(-0.65, 0.70, 0.35));
  float key = max(dot(n, L), 0.0);
  vec2 g = vec2(lon * cos(lat), lat);
  float relief = fbm(g * 20.0) * 0.6 + fbm(g * 64.0) * 0.4;
  vec3 sea = vec3(0.0009, 0.0021, 0.0058) * (0.7 + 2.0 * key) * (0.8 + 0.5 * fbm(g * 9.0));
  vec3 soil = vec3(0.0050, 0.0085, 0.0185) * (0.5 + 2.6 * key) * (0.45 + 1.1 * relief);
  soil += vec3(0.020, 0.0070, 0.0008) * uWarm * (0.4 + 0.9 * relief);
  vec3 c = mix(sea, soil, smoothstep(0.35, 0.65, land));
  float coast = smoothstep(0.12, 0.5, land) * (1.0 - smoothstep(0.5, 0.88, land));
  c += mix(vec3(0.022, 0.046, 0.10), vec3(0.080, 0.044, 0.018), uWarm) * coast * (0.35 + key);
  vec3 h = normalize(L + v);
  c += vec3(0.20, 0.30, 0.5) * pow(max(dot(n, h), 0.0), 30.0) * 0.025 * (1.0 - land);
  vec3 rim = mix(vec3(0.05, 0.13, 0.36), vec3(0.20, 0.13, 0.12), uWarm);
  c += rim * pow(1.0 - nv, 3.6) * (0.20 + 1.1 * max(dot(n, normalize(vec3(-0.7, 0.6, 0.0))), 0.0));
  gl_FragColor = vec4(c, 1.0);
}`;
export const LOCAL_VERT = /* glsl */ `
varying vec3 vP;
varying vec3 vN;
varying vec3 vL;
void main() {
  vL = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const HALO_FRAG = /* glsl */ `
varying vec3 vP;
varying vec3 vN;
varying vec3 vL;
uniform vec3 uCam;
uniform float uWarm;
void main() {
  float d = abs(dot(normalize(vN), normalize(uCam - vP)));
  float a = pow(smoothstep(0.0, 0.46, d), 4.2) * (0.25 + 1.0 * max(dot(normalize(-vN), normalize(vec3(0.6, -0.65, 0.0))), 0.0));
  gl_FragColor = vec4(mix(vec3(0.05, 0.13, 0.36), vec3(0.17, 0.11, 0.11), uWarm) * a * 0.26, 1.0);
}`;

/** Matte architectural model: navy card, crisp bevel light on every edge */
const MODEL = /* glsl */ `
varying vec3 vP;
varying vec3 vN;
varying vec2 vUv;
flat varying float vId;
uniform vec3 uCam;
uniform float uTime, uDim;
${NOISE}
vec3 card(vec3 n, vec3 alb) {
  float up = 0.5 + 0.5 * n.y;
  return alb * (vec3(0.012, 0.024, 0.058) * (0.35 + 1.2 * up) + vec3(0.030, 0.046, 0.088) * max(dot(n, normalize(vec3(-0.5, 0.75, 0.42))), 0.0));
}
float bevel() {
  vec2 e = min(vUv, 1.0 - vUv) / max(fwidth(vUv), vec2(1e-5));
  return 1.0 - smoothstep(0.6, 2.0, min(e.x, e.y));
}`;
export const MODEL_VERT = /* glsl */ `
attribute float aId;
varying vec3 vP;
varying vec3 vN;
varying vec2 vUv;
flat varying float vId;
void main() {
  vUv = uv;
  vId = aId;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
/** Scent labyrinth: slab walls and floor, lit gold by the trail or struck by clumsy blue radar */
export const MAZE_FRAG = /* glsl */ `
${MODEL}
uniform vec4 uGold;      // light travelling with the trail: xyz, strength
uniform vec4 uGold2;
uniform vec4 uRadar;     // xz of the antenna, sweep angle, strength
uniform float uPing;
uniform float uIsFloor;
void main() {
  vec3 n = normalize(vN);
  vec3 alb = vec3(0.62) * (0.88 + 0.24 * fbm(vP.xz * 3.0 + vP.y));
  vec3 c = card(n, alb);
  if (uIsFloor > 0.5) {
    vec2 q = abs(fract(vP.xz * 2.5) - 0.5);
    c *= 0.55;
    c += vec3(0.006, 0.011, 0.025) * (1.0 - smoothstep(0.0, 0.028, 0.5 - max(q.x, q.y)));
  } else c += vec3(0.030, 0.050, 0.105) * bevel();
  for (int i = 0; i < 2; i++) {
    vec4 G = i == 0 ? uGold : uGold2;
    vec3 d = G.xyz - vP;
    float r2 = dot(d, d);
    c += alb * vec3(1.0, 0.40, 0.05) * G.w * (0.25 + max(dot(n, normalize(d)), 0.0)) * 0.20 / (0.05 + r2);
  }
  // Radar: stepped sweep and square-edged pings that die at the first walls
  vec2 r = vP.xz - uRadar.xy;
  float R = length(r), a = atan(r.x, -r.y);
  float da = uRadar.z - a;
  float wedge = step(0.0, da) * smoothstep(0.62, 0.0, da);
  float line = exp(-abs(da) * R * 90.0);
  float rings = 1.0 - smoothstep(0.010, 0.022, abs(fract(R * 1.45 - uPing) - 0.5) / 1.45);
  float dash = step(0.35, fract(a * 9.0));
  float reach = exp(-R * 0.34) * mix(1.0, 0.16, smoothstep(0.0, 0.05, 1.12 - vP.z)) ;
  float noise = 0.55 + 0.45 * step(0.35, h21(floor(vP.xz * 26.0) + floor(uTime * 9.0)));
  c += vec3(0.10, 0.34, 0.95) * uRadar.w * reach * noise * (wedge * 0.22 + line * 1.5 + rings * dash * 0.8) * (uIsFloor > 0.5 ? 1.0 : 0.65);
  c *= exp(-max(0.0, -vP.z - 4.0) * 0.22) * uDim;
  gl_FragColor = vec4(c, 1.0);
}`;
/** Farm rings above, city blocks below, one sheet of navy card */
export const LAND_FRAG = /* glsl */ `
${MODEL}
uniform vec4 uFarm;      // xz, radius, golden strength
uniform vec4 uCity;      // xz, radius, golden strength
uniform float uThreat;
uniform float uLamps;
uniform float uIsFloor;
void main() {
  vec3 n = normalize(vN);
  vec3 c;
  float rf = length(vP.xz - uFarm.xy), rc = length(vP.xz - uCity.xy);
  if (uIsFloor > 0.5) {
    float field = fbm(vP.xz * 1.6) ;
    vec3 alb = vec3(0.34) * (0.8 + 0.5 * field);
    c = card(n, alb);
    float px = fwidth(rf);
    float wob = rf + 0.10 * (fbm(vP.xz * 1.1 + 4.0) - 0.5);
    float inFarm = smoothstep(3.6, 1.2, rf);
    float contour = 1.0 - smoothstep(px * 0.5, px * 1.7, abs(fract(wob * 4.2) - 0.5) / 4.2);
    c += vec3(0.012, 0.022, 0.048) * contour * inFarm;
    float furrow = smoothstep(0.55, 0.95, sin((vP.x * 0.8 + vP.z * 0.6) * 74.0)) * step(rf, uFarm.z) * step(0.78, rf);
    c += vec3(0.004, 0.007, 0.013) * furrow;
    // Streets between the blocks
    float city = smoothstep(0.0, 0.35, vP.z - uCity.w * 0.0 + 0.10);
    vec2 q = abs(fract(vP.xz / 0.5 + 0.5) - 0.5) * 0.5;
    float road = 1.0 - smoothstep(0.055, 0.062, min(q.x, q.y));
    c = mix(c, vec3(0.0018, 0.0030, 0.0070) * (1.0 + 0.6 * field), road * city);
    float lane = 1.0 - smoothstep(0.002, 0.005, min(q.x, q.y));
    c += vec3(0.007, 0.012, 0.026) * lane * city * step(0.5, fract((vP.x + vP.z) * 11.0));
    c += vec3(1.0, 0.40, 0.05) * (uFarm.w * (0.20 * exp(-abs(rf - uFarm.z) * 9.0) + 0.030 * step(rf, uFarm.z)) + uCity.w * (0.16 * exp(-abs(rc - uCity.z) * 9.0) + 0.018 * step(rc, uCity.z)));
    c += vec3(0.42, 0.018, 0.030) * uThreat * 0.050 * smoothstep(3.4, 1.3, rf) * smoothstep(0.7, 2.2, rf);
  } else {
    c = card(n, vec3(0.50) * (0.7 + 0.6 * h21(vec2(vId, 3.1)))) + vec3(0.018, 0.031, 0.066) * bevel();
    vec3 w = vP * vec3(26.0, 22.0, 26.0);
    float side = abs(n.x) > 0.5 ? w.z : w.x;
    vec2 cell = floor(vec2(side, w.y)), f = fract(vec2(side, w.y));
    float lit = step(0.80, h21(cell + vId * 7.7)) * step(abs(n.y), 0.4) * step(vId, 89.5);
    float pane = smoothstep(0.18, 0.28, f.x) * smoothstep(0.82, 0.72, f.x) * smoothstep(0.2, 0.3, f.y) * smoothstep(0.8, 0.7, f.y);
    c += mix(vec3(0.05, 0.11, 0.24), vec3(0.62, 0.27, 0.06), uLamps) * lit * pane * 0.8;
    c += vec3(1.0, 0.40, 0.05) * 0.10 * uCity.w * smoothstep(0.5, 0.0, abs(rc - uCity.z)) + vec3(1.0, 0.40, 0.05) * 0.16 * uFarm.w * step(89.5, vId);
  }
  c *= uDim;
  gl_FragColor = vec4(c, 1.0);
}`;
/** Protective curtain of light around a place */
export const CURTAIN_FRAG = /* glsl */ `
varying vec3 vP;
varying vec3 vN;
varying vec3 vL;
uniform float uTime, uGain, uFall;
${NOISE}
void main() {
  float h = clamp(vL.y, 0.0, 1.0), a = atan(vL.z, vL.x);
  float top = 1.0 - uFall;
  float veil = pow(max(1.0 - h / max(top, 0.02), 0.0), 1.8);
  float ray = 0.35 + 0.65 * pow(vnoise(vec2(a * 34.0, uTime * 0.5)), 1.6) + 0.35 * vnoise(vec2(a * 110.0, uTime * 0.8));
  float base = exp(-h * 26.0) * 1.7;
  float gap = smoothstep(uFall * 1.25 - 0.15, uFall * 1.25 + 0.02, vnoise(vec2(a * 9.0, 2.0)) + 0.001);
  vec3 c = mix(vec3(0.95, 0.33, 0.02), vec3(1.0, 0.76, 0.40), base * 0.4 + 0.25 * ray);
  gl_FragColor = vec4(c * (veil * ray * 0.55 + base) * gap * uGain, 1.0);
}`;
/** Sculpted translucent brain: light lives in the folds and at the edge */
export const BRAIN_VERT = /* glsl */ `
attribute float aCrest;
varying vec3 vP;
varying vec3 vN;
varying vec3 vL;
varying float vCrest;
void main() {
  vL = position;
  vCrest = aCrest;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const BRAIN_FRAG = /* glsl */ `
varying vec3 vP;
varying vec3 vN;
varying vec3 vL;
varying float vCrest;
uniform vec3 uCam;
uniform vec4 uWave;      // ignition origin (local), radius
uniform float uTime, uGain, uWarmth, uSpark, uFade;
${NOISE}
void main() {
  vec3 n = normalize(vN), v = normalize(uCam - vP);
  float nv = max(dot(n, v), 0.0), rim = pow(1.0 - nv, 2.4);
  float d = length(vL - uWave.xyz);
  float lit = smoothstep(uWave.w, uWave.w - 0.35, d) * uWarmth;
  float front = exp(-pow((d - uWave.w) * 11.0, 2.0)) * uWarmth;
  float fold = pow(1.0 - vCrest, 1.6);
  float soft = max(dot(n, normalize(vec3(-0.4, 0.8, 0.5))), 0.0);
  float spec = pow(max(dot(reflect(-v, n), normalize(vec3(-0.35, 0.75, 0.55))), 0.0), 26.0);
  // Cold glass
  vec3 cold = vec3(0.012, 0.024, 0.058) * (0.5 + 1.2 * soft) * (0.35 + 0.8 * vCrest);
  cold += vec3(0.10, 0.24, 0.60) * rim * 0.75 + vec3(0.03, 0.08, 0.22) * fold * 0.35 + vec3(0.30, 0.42, 0.62) * spec * 0.18;
  // Warm glass: amber glowing out of the folds, ivory on the crests
  float beat = 0.82 + 0.18 * sin(uTime * 2.6 - d * 4.0);
  vec3 warm = vec3(0.085, 0.022, 0.0022) * (0.35 + 1.2 * soft) * (0.25 + vCrest);
  warm += vec3(1.0, 0.33, 0.022) * (fold * 0.62 * beat + rim * 0.50) + vec3(1.0, 0.72, 0.36) * (spec * 0.22 + 0.018 * soft * vCrest);
  vec3 c = mix(cold, warm, lit) + vec3(1.0, 0.66, 0.26) * front * (0.22 + 0.7 * fold);
  float net = pow(vnoise(vL.zy * 9.0 + uTime * 0.6) , 7.0) * 5.0;
  c += vec3(0.30, 0.55, 1.0) * net * uSpark * fold;
  gl_FragColor = vec4(c * uGain, uFade);
}`;

/** A kind eye: wide pupil, amber iris, one catch light. Drawn on a sprite, closed by `uOpen` */
export const EYE_VERT = /* glsl */ `
uniform float uPx, uSize;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * uPx / max(-mv.z, 0.05);
}`;
export const EYE_FRAG = /* glsl */ `
uniform float uOpen, uGain, uCold;
void main() {
  vec2 q = (gl_PointCoord - 0.5) * 2.0;
  q.y = -q.y;
  float lid = 0.74 * sqrt(max(1.0 - q.x * q.x * 1.15, 0.0)) * uOpen;
  float in1 = smoothstep(0.0, 0.10, lid - abs(q.y + 0.02));
  float r = length(q);
  float iris = smoothstep(0.74, 0.66, r), pupil = smoothstep(0.55, 0.46, r);
  vec3 amber = mix(vec3(0.80, 0.27, 0.02), vec3(1.0, 0.66, 0.22), smoothstep(0.2, -0.7, q.y));
  amber = mix(amber, vec3(0.10, 0.26, 0.62), uCold);
  vec3 c = amber * (iris * (1.0 - pupil)) * (0.75 + 0.5 * smoothstep(0.40, 0.66, r));
  c += vec3(1.0, 0.93, 0.78) * (smoothstep(0.20, 0.10, length(q - vec2(-0.20, 0.24))) * 1.9 + smoothstep(0.09, 0.03, length(q - vec2(0.18, -0.20))) * 0.5);
  float edge = exp(-pow((lid - abs(q.y + 0.02)) * 16.0, 2.0)) * step(abs(q.x), 0.92);
  vec3 o = c * in1 + mix(vec3(1.0, 0.55, 0.14), vec3(0.12, 0.28, 0.66), uCold) * edge * 0.9;
  float a = max(in1 * 0.96, edge);
  gl_FragColor = vec4(o * uGain, a * min(1.0, uGain));
}`;
