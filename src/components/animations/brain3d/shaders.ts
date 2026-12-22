/**
 * StoryTold brain3d — custom GLSL for luminous additive particles & synapse filaments.
 * Colors are passed as raw sRGB vec3s and written straight out (no tone mapping), so
 * #38BDF8 / #FBBF24 render exactly as art-directed.
 */

export const GLOW_POINTS_VERT = /* glsl */ `
uniform float uTime;
uniform float uSize;
uniform float uScale;
uniform float uBase;
uniform float uGoldMix;
uniform float uWaveZ;
uniform float uWaveWidth;
uniform float uWaveAmp;
uniform vec3  uHotPos;
uniform float uHotRadius;
uniform float uHotAmp;
uniform vec3  uRippleCenter;
uniform float uRippleR;
uniform float uRippleWidth;
uniform float uRippleAmp;
uniform float uFocus;
uniform float uDof;
uniform float uOpacity;
uniform float uTwinkle;
uniform float uFlicker;
uniform float uDrift;
uniform vec4  uRegionGain;
uniform vec3  uCyan;
uniform vec3  uGold;
uniform vec3  uTint;

attribute float aRand;
attribute float aRegion;

varying vec3  vColor;
varying float vAlpha;
varying float vSoft;

void main() {
  vec3 p = position;
  // Slow organic shimmer drift (living tissue, never static)
  p += uDrift * vec3(
    sin(uTime * 0.7 + aRand * 40.0),
    sin(uTime * 0.53 + aRand * 23.0),
    cos(uTime * 0.61 + aRand * 31.0)
  );

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float depth = max(0.05, -mv.z);

  float wave = uWaveAmp * exp(-pow((position.z - uWaveZ) / uWaveWidth, 2.0));
  float hot = uHotAmp * exp(-pow(length(position - uHotPos) / uHotRadius, 2.0));
  float rd = length(position - uRippleCenter);
  float ripple = uRippleAmp * exp(-pow((rd - uRippleR) / uRippleWidth, 2.0));

  float tw = 1.0 - uTwinkle + uTwinkle * (0.5 + 0.5 * sin(uTime * (1.3 + aRand * 3.7) + aRand * 61.0));
  float regionGain = aRegion < 0.5 ? uRegionGain.x : (aRegion < 1.5 ? uRegionGain.y : (aRegion < 2.5 ? uRegionGain.z : uRegionGain.w));

  vec3 base = mix(uCyan, uGold, uGoldMix) * uTint;
  float waveEdge = clamp(abs(position.z - uWaveZ) / uWaveWidth, 0.0, 1.0);
  vec3 waveCol = mix(uGold, uCyan, waveEdge * waveEdge);
  vec3 rippleCol = mix(uCyan, uGold, step(0.5, fract(aRand * 7.0)));

  vec3 col = base * uBase * tw * regionGain
    + waveCol * wave * 1.6
    + uGold * hot * 1.5
    + rippleCol * ripple * 1.7;

  // Depth-of-field: out-of-focus points bloom into soft dim bokeh discs
  float coc = clamp(abs(depth - uFocus) * uDof, 0.0, 6.0);
  float size = uSize * (0.55 + aRand * 0.9) * (1.0 + 1.4 * wave + 1.1 * hot + 1.3 * ripple) * (1.0 + coc);
  gl_PointSize = clamp(size * uScale / depth, 0.0, 220.0);

  vColor = col;
  vAlpha = uOpacity * uFlicker / (1.0 + coc * coc * 0.55);
  vSoft = clamp(coc / 2.0, 0.0, 1.0);
  gl_Position = projectionMatrix * mv;
}
`;

export const GLOW_POINTS_FRAG = /* glsl */ `
varying vec3  vColor;
varying float vAlpha;
varying float vSoft;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  if (d > 1.0) discard;
  float core = exp(-d * d * mix(10.0, 2.6, vSoft));
  float disk = smoothstep(1.0, 0.72, d) * 0.32 * vSoft;
  float a = (core + disk) * vAlpha;
  gl_FragColor = vec4(vColor * a, 1.0);
}
`;

export const FILAMENT_VERT = /* glsl */ `
uniform float uTime;
uniform float uIgnite;
uniform float uPulseSpeed;
uniform float uBurst;
uniform float uBaseGlow;
uniform float uOpacity;
uniform vec3  uRippleCenter;
uniform float uRippleR;
uniform float uRippleWidth;
uniform float uRippleAmp;
uniform float uGoldBias;
uniform vec3  uCyan;
uniform vec3  uGold;
uniform float uFocus;
uniform float uDof;

attribute float aT;
attribute float aSeed;

varying vec3 vColor;

void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float depth = max(0.05, -mv.z);
  float head = fract(uTime * uPulseSpeed * (0.6 + aSeed) + aSeed * 13.0);
  float spark = exp(-pow((aT - head) * 7.0, 2.0));
  float rd = length(position - uRippleCenter);
  float ripple = uRippleAmp * exp(-pow((rd - uRippleR) / uRippleWidth, 2.0));
  // Filaments ignite in a cascade ordered by their seed
  float gate = smoothstep(aSeed * 0.9, aSeed * 0.9 + 0.1, uIgnite);
  vec3 col = mix(uCyan, uGold, step(1.0 - uGoldBias, aSeed));
  float e = gate * (uBaseGlow + 0.95 * spark * uBurst + 1.5 * ripple);
  float dof = 1.0 / (1.0 + pow(abs(depth - uFocus) * uDof, 2.0));
  vColor = col * e * uOpacity * dof;
  gl_Position = projectionMatrix * mv;
}
`;

export const FILAMENT_FRAG = /* glsl */ `
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(vColor, 1.0);
}
`;

/** '#38BDF8' -> [0.22, 0.74, 0.97] raw sRGB triple for shader uniforms */
export function hexToVec3(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255,
  ];
}
