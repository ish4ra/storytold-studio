/**
 * StoryTold sleep3d — GLSL for time-driven particle effects. All motion is a pure
 * function of uTime (seconds from the Remotion frame clock) so renders are deterministic.
 */

/** Shared additive soft-glow point fragment */
export const FX_GLOW_FRAG = /* glsl */ `
varying vec3  vColor;
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  if (d > 1.0) discard;
  float a = (exp(-d * d * 6.0) + smoothstep(1.0, 0.6, d) * 0.12) * vAlpha;
  gl_FragColor = vec4(vColor * a, 1.0);
}
`;

/** Normal-blended dark occluder fragment (shadow figure / dark smoke) */
export const FX_DARK_FRAG = /* glsl */ `
varying vec3  vColor;
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  if (d > 1.0) discard;
  float a = smoothstep(1.0, 0.25, d) * vAlpha;
  gl_FragColor = vec4(vColor, a);
}
`;

/**
 * GABA / glycine cascade: particles stream down the spinal cord (cord LOCAL frame:
 * axis along -z, S-curve offset on y). `uFront` (0..1) limits how far down they reach.
 */
export const CASCADE_VERT = /* glsl */ `
uniform float uTime;
uniform float uScale;
uniform float uSize;
uniform float uOpacity;
uniform float uSpeed;
uniform float uLen;
uniform float uCurveA;
uniform float uCurveF;
uniform float uFront;
uniform float uSpread;
uniform vec3  uColA;
uniform vec3  uColB;

attribute float aRand;
attribute float aPhase;
attribute float aAng;
attribute float aRad;

varying vec3  vColor;
varying float vAlpha;

void main() {
  float s = fract(aPhase + uTime * uSpeed * (0.65 + 0.7 * aRand));
  float ang = aAng + uTime * (1.2 + 2.2 * aRand) + s * 11.0;
  float r = aRad * uSpread * (1.0 + 0.6 * sin(s * 20.0 + aRand * 9.0));
  vec3 p = vec3(cos(ang) * r, uCurveA * sin(s * uCurveF) + sin(ang) * r, -s * uLen);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float depth = max(0.05, -mv.z);
  float gate = 1.0 - smoothstep(uFront - 0.08, uFront, s);
  float ends = smoothstep(0.0, 0.04, s) * (1.0 - smoothstep(0.9, 1.0, s));
  float tw = 0.65 + 0.35 * sin(uTime * 7.0 + aRand * 50.0);
  gl_PointSize = clamp(uSize * (0.55 + aRand * 0.9) * uScale / depth, 0.0, 140.0);
  vColor = mix(uColA, uColB, aRand) * tw;
  vAlpha = uOpacity * gate * ends;
  gl_Position = projectionMatrix * mv;
}
`;

/**
 * Lock barrier: hex lattice that pulses, then shatters outward (uShatter = travelled
 * distance factor) while cooling from crimson (uColA) to ice-blue sparks (uColB).
 */
export const SHATTER_VERT = /* glsl */ `
uniform float uTime;
uniform float uScale;
uniform float uSize;
uniform float uOpacity;
uniform float uShatter;
uniform float uCool;
uniform float uPulse;
uniform float uFade;
uniform vec3  uColA;
uniform vec3  uColB;

attribute float aRand;
attribute vec3  aVel;

varying vec3  vColor;
varying float vAlpha;

void main() {
  float k = uShatter;
  vec3 drift = 0.05 * k * vec3(
    sin(uTime * 0.9 + aRand * 31.0),
    sin(uTime * 0.7 + aRand * 17.0),
    cos(uTime * 0.8 + aRand * 23.0)
  );
  vec3 p = position + aVel * k + drift + vec3(0.0, -0.06 * k * k, 0.0);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float depth = max(0.05, -mv.z);
  float shimmer = 0.75 + 0.25 * sin(uTime * 9.0 + aRand * 70.0);
  float cool = clamp(uCool * (0.7 + 0.6 * aRand), 0.0, 1.0);
  float life = 1.0 - smoothstep(0.0, 1.0, uFade * (0.55 + 0.9 * aRand));
  gl_PointSize = clamp(uSize * (0.6 + aRand * 0.8) * (1.0 + 0.6 * uPulse) * uScale / depth, 0.0, 120.0);
  vColor = mix(uColA, uColB, cool) * shimmer * (0.7 + 0.9 * uPulse);
  vAlpha = uOpacity * life;
  gl_Position = projectionMatrix * mv;
}
`;

/**
 * REM aurora curtains hovering over the cortex. position.x = u (along curtain),
 * position.y = v (down the curtain), position.z = curtain index.
 */
export const AURORA_VERT = /* glsl */ `
uniform float uTime;
uniform float uScale;
uniform float uSize;
uniform float uOpacity;
uniform float uReveal;
uniform vec3  uColTop;
uniform vec3  uColBottom;

attribute float aRand;

varying vec3  vColor;
varying float vAlpha;

void main() {
  float u = position.x;
  float v = position.y;
  float c = position.z;
  float t = uTime;
  // Each curtain is an arc over the cortex dome, front (+z) to back (-z)
  float sweep = mix(-1.05, 1.05, u);
  float side = (c - 2.0) * 0.27;
  float lat = side + 0.16 * sin(u * 5.5 + t * (0.6 + 0.12 * c) + c * 1.7);
  float r = 1.02 + 0.07 * c;
  vec3 top = vec3(
    lat * 0.95,
    0.2 + r * cos(sweep * 0.95) * 0.82,
    r * sin(sweep) * 1.1
  );
  // Curtain hangs inward toward the cortex, rippling like silk
  float hang = 0.42 * v;
  vec3 inward = normalize(vec3(top.x * 0.4, top.y - 0.05, top.z * 0.6));
  vec3 p = top - inward * hang;
  p.x += 0.05 * sin(v * 9.0 + t * 2.1 + u * 7.0 + c);
  p += 0.012 * vec3(sin(t + aRand * 40.0), cos(t * 1.3 + aRand * 20.0), sin(t * 0.7 + aRand * 11.0));

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float depth = max(0.05, -mv.z);
  // Travelling brightness folds along each curtain
  float fold = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(u * 18.0 - t * 2.4 + c * 2.3), 2.0);
  float edge = smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.92, 1.0, u));
  gl_PointSize = clamp(uSize * (0.6 + aRand * 0.8) * uScale / depth, 0.0, 90.0);
  vColor = mix(uColTop, uColBottom, v) * fold;
  vAlpha = uOpacity * edge * (1.0 - v * 0.85) * smoothstep(0.0, 0.12, uReveal - (u * 0.6 + c * 0.08));
  gl_Position = projectionMatrix * mv;
}
`;

/**
 * Shadow smoke: tendril particles orbiting a centre (position = radius, height, angle).
 * Used both additively (dim violet-crimson smoke light) and as dark occluders.
 */
export const SMOKE_VERT = /* glsl */ `
uniform float uTime;
uniform float uScale;
uniform float uSize;
uniform float uOpacity;
uniform float uSwirl;
uniform float uReveal;
uniform float uPull;
uniform vec3  uCenter;
uniform vec3  uColA;
uniform vec3  uColB;

attribute float aRand;

varying vec3  vColor;
varying float vAlpha;

void main() {
  float r = position.x * (1.0 - 0.25 * uPull);
  float a = position.z + uTime * uSwirl / (0.6 + r) + 0.2 * sin(uTime * 0.6 + aRand * 20.0);
  float h = position.y + 0.14 * sin(uTime * 0.8 + a * 2.0 + aRand * 6.0);
  vec3 p = uCenter + vec3(cos(a) * r, h, sin(a) * r);
  p += 0.06 * vec3(sin(uTime * 0.9 + aRand * 31.0), cos(uTime * 0.7 + aRand * 13.0), sin(uTime * 1.1 + aRand * 7.0));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float depth = max(0.05, -mv.z);
  float vis = step(aRand, uReveal);
  gl_PointSize = clamp(uSize * (0.5 + aRand * 1.2) * uScale / depth, 0.0, 260.0);
  vColor = mix(uColA, uColB, fract(aRand * 3.7));
  vAlpha = uOpacity * vis * (0.55 + 0.45 * sin(uTime * 1.7 + aRand * 25.0));
  gl_Position = projectionMatrix * mv;
}
`;

/**
 * Silhouette / static figure points with slow drift. aRim = 1 marks outline points.
 * uRimOnly: 1 => only rim points render (for the additive edge-light pass).
 */
export const FIGURE_VERT = /* glsl */ `
uniform float uTime;
uniform float uScale;
uniform float uSize;
uniform float uOpacity;
uniform float uReveal;
uniform float uRimOnly;
uniform float uDrift;
uniform vec3  uColA;
uniform vec3  uColB;

attribute float aRand;
attribute float aRim;

varying vec3  vColor;
varying float vAlpha;

void main() {
  vec3 p = position;
  // Particles condense from a wider cloud as the figure materialises
  float form = smoothstep(0.0, 1.0, (uReveal - aRand * 0.6) / 0.4);
  p += (1.0 - form) * vec3(sin(aRand * 91.0), cos(aRand * 57.0) * 0.6, sin(aRand * 33.0)) * 0.9;
  p += uDrift * vec3(sin(uTime * 0.8 + aRand * 40.0), sin(uTime * 0.5 + aRand * 23.0) * 1.6, cos(uTime * 0.6 + aRand * 31.0));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float depth = max(0.05, -mv.z);
  float keep = mix(1.0, aRim, uRimOnly);
  gl_PointSize = clamp(uSize * (0.7 + aRand * 0.6) * uScale / depth, 0.0, 200.0);
  vColor = mix(uColA, uColB, aRim);
  vAlpha = uOpacity * keep * form;
  gl_Position = projectionMatrix * mv;
}
`;

/** Static positions, simple twinkle (backlight haze discs, sparks) */
export const HAZE_VERT = /* glsl */ `
uniform float uTime;
uniform float uScale;
uniform float uSize;
uniform float uOpacity;
uniform vec3  uColA;
uniform vec3  uColB;

attribute float aRand;

varying vec3  vColor;
varying float vAlpha;

void main() {
  vec3 p = position + 0.03 * vec3(sin(uTime * 0.4 + aRand * 30.0), cos(uTime * 0.3 + aRand * 20.0), 0.0);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float depth = max(0.05, -mv.z);
  gl_PointSize = clamp(uSize * (0.5 + aRand) * uScale / depth, 0.0, 300.0);
  vColor = mix(uColA, uColB, aRand);
  vAlpha = uOpacity * (0.6 + 0.4 * sin(uTime * 0.9 + aRand * 17.0));
  gl_Position = projectionMatrix * mv;
}
`;
