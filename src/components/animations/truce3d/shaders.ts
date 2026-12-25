/**
 * StoryTold truce3d: GLSL for the midnight snow and candlelight look. One surface shader covers snow,
 * frosted timber, wool, leather and brass; every material shares the same sky, key light, candles and
 * mist, so nothing ever sits outside the weather. Linear HDR; `TruceStage` tone maps.
 */
import { NOISE } from '../cable3d/shaders';

export const MIDNIGHT = '#060B14';
export const FROST = '#CBD5E1';
export const AMBER = '#F59E0B';
export const CANDLE = '#FDE68A';
export const IVORY = '#FEF3C7';

export const LIGHTS = 16;
export const BLOCKERS = 8;

/** Uniforms shared by reference across every material of a stage */
export const WORLD = /* glsl */ `
uniform float uTime;
uniform vec3 uSkyTop;
uniform vec3 uSkyLow;
uniform vec3 uGlow;       // light around the key azimuth (dawn, moon haze)
uniform vec4 uGlowDir;    // xyz, tightness
uniform vec4 uFlash;      // xyz, strength: the distant shell flash
uniform vec3 uKeyDir;
uniform vec3 uKeyCol;
uniform vec3 uAmbUp;
uniform vec3 uAmbDown;
uniform vec4 uL[${LIGHTS}];  // xyz, intensity
uniform vec3 uLCol;
uniform vec3 uFog;        // haze per metre, ground mist density, mist height
vec3 skyAt(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 c = mix(uSkyLow, uSkyTop, 1.0 - exp(-h * 3.4));
  float g = max(dot(normalize(vec3(d.x, d.y * 0.75, d.z)), uGlowDir.xyz), 0.0);
  c += uGlow * (pow(g, uGlowDir.w) + 0.22 * pow(g, uGlowDir.w * 0.25) * exp(-h * 4.0));
  float f = max(dot(d, uFlash.xyz), 0.0);
  c += vec3(1.0, 0.72, 0.45) * uFlash.w * (pow(f, 46.0) + 0.16 * pow(f, 7.0)) * exp(-h * 4.5);
  return c;
}
float mistAmount(vec3 from, vec3 to) {
  float len = max(length(to - from), 0.0);
  float dy = to.y - from.y;
  float H = uFog.z;
  float a = exp(-max(from.y, -1.0) / H), b = exp(-max(to.y, -1.0) / H);
  float low = abs(dy) < 0.02 ? a : clamp((a - b) * H / dy, 0.0, 3.0);
  return 1.0 - exp(-len * (uFog.x + uFog.y * low));
}
vec3 inMist(vec3 c, vec3 w) {
  vec3 d = normalize(w - cameraPosition);
  return mix(c, skyAt(vec3(d.x, max(d.y, 0.0) * 0.6 + 0.01, d.z)), mistAmount(cameraPosition, w));
}
`;

/** Weather and light sprites draw after the lens blur, so they test scene depth themselves */
export const SEEN = /* glsl */ `
#ifdef OVERLAY
uniform sampler2D tDepth;
uniform vec4 uScreen;     // width, height, near, far
float seen(float soft) {
  float d = texture2D(tDepth, gl_FragCoord.xy / uScreen.xy).x;
  float s = uScreen.z * uScreen.w / (uScreen.w - d * (uScreen.w - uScreen.z));
  return clamp((s - 1.0 / gl_FragCoord.w) / soft, 0.0, 1.0);
}
#else
float seen(float soft) { return 1.0; }
#endif
`;

export const SURF_VERT = /* glsl */ `
attribute vec3 aCol;
attribute vec4 aMat;
attribute vec3 aLoc;
varying vec3 vW;
varying vec3 vN;
varying vec3 vC;
varying vec4 vM;
varying vec3 vL;
void main() {
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    n = mat3(instanceMatrix) * n;
  #endif
  vec4 w = modelMatrix * p;
  vW = w.xyz;
  vN = mat3(modelMatrix) * n;
  vC = aCol; vM = aMat; vL = aLoc;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const SURF_FRAG = /* glsl */ `
${WORLD}
${NOISE}
uniform vec4 uOa[${BLOCKERS}];  // capsule start + radius (0 = unused)
uniform vec4 uOb[${BLOCKERS}];  // capsule end
uniform vec4 uTrack;            // x0, z0, x1, z1 of the groove pressed into the snow
uniform float uRim;
uniform float uSparkle;
varying vec3 vW;
varying vec3 vN;
varying vec3 vC;
varying vec4 vM;
varying vec3 vL;

float capsuleShade(vec3 ro, vec3 rd, float maxT, vec3 a, vec3 b, float r, float k) {
  vec3 ba = b - a, oa = ro - a;
  float oad = dot(oa, rd), dba = dot(rd, ba), baba = max(dot(ba, ba), 1e-5), oaba = dot(oa, ba);
  float den = baba - dba * dba;
  vec2 th = den < 1e-4 ? vec2(-oad, 0.0) : vec2(-oad * baba + dba * oaba, oaba - oad * dba) / den;
  th.x = clamp(th.x, 0.0001, maxT);
  th.y = clamp(th.y, 0.0, 1.0);
  // Re-solve along the ray once the segment parameter is clamped
  th.x = clamp(dot(a + ba * th.y - ro, rd), 0.0001, maxT);
  float d = length(a + ba * th.y - (ro + rd * th.x)) - r;
  float s = clamp(k * d / (th.x + 0.06) + 0.5, 0.0, 1.0);
  return s * s * (3.0 - 2.0 * s);
}
float shade(vec3 p, vec3 l, float maxT, float k) {
  float s = 1.0;
  for (int i = 0; i < ${BLOCKERS}; i++) {
    if (uOa[i].w <= 0.0) break;
    s *= capsuleShade(p, l, maxT, uOa[i].xyz, uOb[i].xyz, uOa[i].w, k);
  }
  return s;
}

// Old eighteen panel ball: three strips per cube face, each face turned a quarter
float seams(vec3 p, out float strip) {
  vec3 a = abs(p);
  vec2 q; float f;
  if (a.x >= a.y && a.x >= a.z) { q = p.yz / a.x; f = 0.0 + step(0.0, p.x); }
  else if (a.y >= a.z) { q = p.zx / a.y; f = 2.0 + step(0.0, p.y); }
  else { q = p.xy / a.z; f = 4.0 + step(0.0, p.z); }
  q = atan(q) * 1.27324;
  strip = f * 3.0 + floor((q.x + 1.0) * 1.5);
  float s = min(abs(abs(q.x) - 0.3333), 1.0 - abs(q.x));
  return min(s, 1.0 - abs(q.y));
}

void main() {
  float dist = length(vW - cameraPosition);
  vec3 v = (cameraPosition - vW) / max(dist, 1e-4);
  vec3 n = normalize(vN);
  int kind = int(vM.x + 0.5);
  if (kind == 4 && dot(n, v) < 0.0) n = normalize(n + v * 0.6);
  vec3 alb = vC;
  float hold = vM.y, gloss = vM.z, cover = 0.0, wrap = 0.12, glow = 0.0, occ = 1.0;
  float fine = exp(-dist * 0.16);

  if (kind == 0) {
    vec2 q = vW.xz;
    float e = 0.012 + dist * 0.0015;
    #define SNOWH(p) (0.030 * fbm((p) * 2.1) + 0.0075 * vnoise((p) * 13.0) + 0.0028 * vnoise((p) * 46.0) * fine)
    float h0 = SNOWH(q);
    vec3 g = vec3(h0 - SNOWH(q + vec2(e, 0.0)), 0.0, h0 - SNOWH(q + vec2(0.0, e))) / e;
    vec2 ab = uTrack.zw - uTrack.xy;
    float al = dot(ab, ab);
    if (al > 1e-4) {
      float u = clamp(dot(q - uTrack.xy, ab) / al, 0.0, 1.0);
      vec2 off = q - uTrack.xy - ab * u;
      float d = length(off) + 0.016 * (vnoise(q * 26.0) - 0.5);
      float side = exp(-pow((d - 0.062) / 0.020, 2.0));
      g.xz += normalize(off + 1e-4) * (d < 0.062 ? -0.85 : 0.75) * side;
      occ *= 1.0 - 0.32 * smoothstep(0.066, 0.02, d);
    }
    n = normalize(n + g * 1.15);
    alb = vec3(0.78, 0.83, 0.90) * (0.88 + 0.2 * fbm(q * 0.8));
    cover = 1.0; wrap = 0.34;
  } else if (kind == 1) {
    float s = vM.w * 31.0;
    float grain = fbm(vec2(vL.x * 26.0 + s, vL.y * 2.1 + s)) ;
    float crack = smoothstep(0.62, 0.70, vnoise(vec2(vL.x * 46.0 + s, vL.y * 3.3)));
    alb *= (0.45 + 1.05 * grain) * (1.0 - 0.72 * crack);
    n = normalize(n + 0.35 * fine * (grain - 0.5) * vec3(n.z, 0.0, -n.x));
    gloss = 0.10;
    // Rime frost creeping along the grain
    alb = mix(alb, vec3(0.62, 0.70, 0.80), 0.42 * hold * smoothstep(0.52, 0.86, fbm(vec2(vL.x * 9.0 + s, vL.y * 5.0)) + 0.18 * n.y));
  } else if (kind == 2) {
    vec2 q = vec2(vL.x + vL.y, vL.z - vL.x * 0.3 + vL.y) * 190.0;
    float weave = sin(q.x) * sin(q.y);
    alb *= 0.74 + 0.2 * weave * fine + 0.5 * (fbm(vL.xz * 9.0 + vM.w * 9.0) - 0.4);
  } else if (kind == 4) {
    alb = mix(alb, vec3(0.16, 0.26, 0.17), vL.x * 0.6);
    wrap = 0.5;
    hold *= 0.35 + 0.65 * step(0.48, h21(floor(vW.xz * 55.0)));
  } else if (kind == 5) {
    alb *= 0.8 + 0.5 * fbm(vL.xy * 22.0 + vL.z * 13.0);
    wrap = 0.28;
  } else if (kind == 7) {
    float strip;
    float s = seams(normalize(vL), strip);
    float tone = 0.72 + 0.5 * h21(vec2(strip, 3.7));
    float grime = fbm(vL.xy * 17.0 + vL.z * 23.0);
    float pore = vnoise((vL.xy + vL.zz * vec2(0.7, 1.3)) * 460.0);
    alb *= tone * (0.62 + 0.75 * grime);
    alb = mix(alb, vec3(0.42, 0.27, 0.15), 0.35 * smoothstep(0.58, 0.8, fbm(vL.zy * 31.0 + strip)));
    float groove = smoothstep(0.045, 0.006, s);
    alb *= 1.0 - 0.86 * groove;
    // Waxed stitches either side of every seam
    vec3 cell = vL * 175.0;
    float st = smoothstep(0.018, 0.0, abs(s - 0.062)) * step(0.1, sin(cell.x + cell.y * 1.3 + cell.z * 0.8));
    alb = mix(alb, vec3(0.50, 0.38, 0.22), 0.6 * st);
    n = normalize(n + 0.16 * (pore - 0.5));
    gloss = 0.34 * (1.0 - groove);
    hold *= smoothstep(0.42, 0.62, grime);
  } else if (kind == 8) {
    float tar = fbm(vL.xz * 34.0 + vL.y * 20.0);
    alb = mix(alb, alb * vec3(0.58, 0.52, 0.42), 0.45 * smoothstep(0.38, 0.75, tar));
    n = normalize(n + 0.10 * (fbm(vL.xz * 90.0) - 0.45));
  } else if (kind == 9) {
    alb *= 0.85 + 0.3 * vnoise(vL.xz * 120.0);
  }
  // Settled snow on anything that faces up
  if (kind != 0) {
    float edge = 0.30 * (fbm(vW.xz * 7.0 + vW.y * 5.0) - 0.42) + 0.12 * (vnoise(vW.xz * 41.0) - 0.5);
    cover = hold * smoothstep(0.50, 0.68, n.y + edge);
    alb = mix(alb, vec3(0.76, 0.82, 0.90), cover);
    gloss *= 1.0 - cover;
    wrap = mix(wrap, 0.3, cover);
  }

  vec3 pos = vW + n * 0.006;
  vec3 amb = mix(uAmbDown, uAmbUp, n.y * 0.5 + 0.5) * occ;
  float key = max((dot(n, uKeyDir) + wrap) / (1.0 + wrap), 0.0);
  float sh = key > 0.001 ? shade(pos, uKeyDir, 60.0, 9.0) : 1.0;
  vec3 c = alb * (amb * mix(1.0, sh, 0.35) + uKeyCol * key * sh);
  vec3 refl = reflect(-v, n);
  float spec = 0.0;
  for (int i = 0; i < ${LIGHTS}; i++) {
    float I = uL[i].w;
    if (I <= 0.0) continue;
    vec3 to = uL[i].xyz - vW;
    float d2 = dot(to, to);
    // Windowed falloff: candles pool on the snow instead of tinting the whole field
    float win = clamp(1.0 - d2 / 20.0, 0.0, 1.0);
    float fall = I * win * win / (d2 + 0.045);
    if (fall < 0.002) continue;
    vec3 l = to * inversesqrt(d2 + 1e-5);
    float dif = max((dot(n, l) + wrap) / (1.0 + wrap), 0.0);
    if (i == 0) fall *= shade(pos, l, sqrt(d2), 4.5);
    c += alb * uLCol * fall * dif;
    spec += fall * pow(max(dot(refl, l), 0.0), mix(9.0, 90.0, gloss));
  }
  float nv = max(dot(n, v), 0.0);
  float fr = pow(1.0 - nv, 4.0);
  if (kind == 8) {
    // Metal: tinted reflections only
    c = c * 0.75 + alb * (skyAt(normalize(vec3(refl.x, abs(refl.y), refl.z))) * (0.7 + fr) + skyAt(normalize(vec3(refl.x * 0.6, abs(refl.y) * 0.3 + 0.05, -1.0))) * 0.55 + uLCol * spec * 1.6 + uKeyCol * pow(max(dot(refl, uKeyDir), 0.0), 40.0) * 3.0 * sh) * (1.0 - cover);
  } else {
    if (kind == 9) fr *= 0.15;
    c += gloss * (uLCol * spec * 0.55 + uKeyCol * pow(max(dot(refl, uKeyDir), 0.0), 24.0) * sh * 0.8);
    c += skyAt(normalize(vec3(refl.x, abs(refl.y) * 0.4, refl.z))) * fr * uRim * mix(1.0, 0.45, cover);
  }
  // Wax glows from within instead of taking the full orange of its own flame
  if (kind == 11) c = vec3(1.0, 0.80, 0.55) * 0.55 * dot(c, vec3(0.5, 0.4, 0.1)) + vec3(0.98, 0.90, 0.84) * 0.42 * dot(amb, vec3(0.33));
  // Ice crystals: rare facets that catch the light as the camera moves
  if (cover > 0.3 && uSparkle > 0.0 && dist < 9.0) {
    vec3 s = vW * 240.0;
    vec3 id = floor(s);
    float h = h21(id.xz + id.y * 7.1);
    if (h > 0.90) {
      vec3 f = normalize(vec3(h21(id.xy + 3.0), h21(id.yz + 9.0), h21(id.zx + 5.0)) - 0.5);
      float tw = pow(abs(dot(f, normalize(v + uKeyDir * 0.6))), 60.0);
      c += (uKeyCol * sh + uLCol * 0.5 * spec + uAmbUp) * tw * 26.0 * uSparkle * cover * exp(-dist * 0.45) * smoothstep(0.7, 0.2, length(fract(s) - 0.5));
    }
  }
  gl_FragColor = vec4(inMist(c, vW), 1.0);
}
`;

// ---------------------------------------------------------------- sky
export const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vec4 p = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
  vDir = mat3(inverse(viewMatrix)) * (p.xyz / p.w);
  gl_Position = vec4(position.xy, 0.99999, 1.0);
}
`;
export const SKY_FRAG = /* glsl */ `
${WORLD}
${NOISE}
uniform float uCloud;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  vec3 c = skyAt(d);
  float h = max(d.y, 0.0);
  vec2 q = d.xz / (h + 0.22) * 1.1 + vec2(uTime * 0.012, 0.0);
  float cl = fbm(q * 1.4 + 3.0) * 0.65 + fbm(q * 3.4) * 0.35;
  c *= 1.0 + uCloud * (cl - 0.45) * 1.9 * smoothstep(0.0, 0.2, h);
  gl_FragColor = vec4(c, 1.0);
}
`;

// ---------------------------------------------------------------- flames, halos, smoke
export const FLAME_VERT = /* glsl */ `
uniform float uTime;
attribute vec3 aPos;
attribute vec3 aFx;      // level, seed, size
varying vec2 vQ;
varying vec2 vFx;
void main() {
  float s = aFx.y * 60.0;
  float gust = 0.55 * sin(uTime * 2.1 + s) + 0.3 * sin(uTime * 5.7 + s * 1.7) + 0.15 * sin(uTime * 11.3 + s * 2.3);
  vQ = vec2(position.x * 2.0, position.y);
  vFx = aFx.xy;
  float H = aFx.z * aFx.x * (1.0 + 0.10 * gust);
  vec3 right = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]));
  vec3 w = (modelMatrix * vec4(aPos, 1.0)).xyz;
  w += right * (position.x * aFx.z * 0.62 * (0.5 + 0.5 * aFx.x) + gust * 0.16 * H * position.y * position.y);
  w.y += (position.y * 1.12 - 0.06) * H;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}
`;
export const FLAME_FRAG = /* glsl */ `
${SEEN}
varying vec2 vQ;
varying vec2 vFx;
void main() {
  if (vFx.x <= 0.002) discard;
  float y = clamp(vQ.y, 0.0, 1.0);
  float w = 1.55 * pow(y + 0.015, 0.55) * pow(1.0 - y, 0.85) * 0.62;
  float x = abs(vQ.x) / max(w, 1e-3);
  float body = 1.0 - smoothstep(0.72, 1.0, x);
  float core = exp(-x * x * 2.4);
  vec3 c = mix(vec3(3.6, 1.25, 0.16), vec3(9.5, 6.2, 2.5), core) * smoothstep(0.02, 0.34, y) * (1.15 - 0.5 * y);
  c += vec3(0.10, 0.28, 1.1) * exp(-y * 11.0) * 0.9;
  float a = body * smoothstep(0.0, 0.2, y + 0.1);
  if (a < 0.03) discard;
  gl_FragColor = vec4(c * body, a) * seen(0.03);
}
`;
export const HALO_VERT = /* glsl */ `
attribute vec3 aPos;
attribute vec3 aFx;      // gain, size, warmth
varying vec2 vQ;
varying float vG;
varying float vK;
void main() {
  vQ = position.xy * 2.0;
  vG = aFx.x; vK = aFx.z;
  vec4 mv = viewMatrix * modelMatrix * vec4(aPos, 1.0);
  mv.xy += position.xy * aFx.y;
  mv.z += 0.04;
  gl_Position = projectionMatrix * mv;
}
`;
export const HALO_FRAG = /* glsl */ `
${SEEN}
varying vec2 vQ;
varying float vG;
varying float vK;
void main() {
  float r2 = dot(vQ, vQ);
  if (r2 > 1.0 || vG <= 0.0) discard;
  float a = (0.22 * exp(-r2 * 5.0) + 0.9 * exp(-r2 * 60.0)) * (1.0 - r2);
  gl_FragColor = vec4(mix(vec3(1.0, 0.42, 0.09), vec3(1.0, 0.66, 0.30), vK) * a * vG * (0.35 + 0.65 * seen(0.12)), 0.0);
}
`;
export const SMOKE_VERT = /* glsl */ `
uniform float uTime;
attribute vec3 aPos;
attribute vec3 aFx;      // seconds since the flame died (<0 = still lit), seed, size
varying vec2 vQ;
varying vec2 vAge;
varying vec3 vW;
void main() {
  float age = max(aFx.x, 0.0), s = aFx.y * 47.0;
  vQ = vec2(position.x * 2.0, position.y);
  vAge = vec2(aFx.x, aFx.y);
  float y = position.y;
  float H = aFx.z * (1.0 - exp(-age * 1.15)) * 1.35;
  float amp = aFx.z * 0.13 * pow(y, 1.25);
  float sway = amp * (sin(y * 7.0 - uTime * 1.9 + s) + 0.55 * sin(y * 15.0 - uTime * 2.9 + s * 1.9)) + aFx.z * 0.16 * y * y;
  float width = aFx.z * (0.022 + 0.10 * y * y);
  vec3 right = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]));
  vec3 w = (modelMatrix * vec4(aPos, 1.0)).xyz + right * (sway + position.x * width * 2.0);
  w.y += y * H;
  vW = w;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}
`;
export const SMOKE_FRAG = /* glsl */ `
${SEEN}
${WORLD}
${NOISE}
uniform float uGain;
varying vec2 vQ;
varying vec2 vAge;
varying vec3 vW;
void main() {
  if (vAge.x < 0.0) discard;
  float x = abs(vQ.x), y = vQ.y;
  float strand = exp(-pow((vQ.x - 0.35 * sin(y * 9.0 + vAge.y * 30.0 - uTime * 2.0)) * 3.2, 2.0));
  float a = (0.45 * exp(-x * x * 3.5) + 0.85 * strand) * (1.0 - x) ;
  a *= smoothstep(0.0, 0.05, y) * pow(1.0 - y, 1.1) * (0.55 + 0.9 * vnoise(vec2(vQ.x * 2.0, y * 8.0 - uTime * 1.4 + vAge.y * 20.0)));
  a *= smoothstep(0.0, 0.25, vAge.x) * exp(-vAge.x * 0.42) * uGain;
  a = clamp(a, 0.0, 0.8) * seen(0.05);
  gl_FragColor = vec4((uAmbUp * 1.7 + vec3(0.07, 0.085, 0.11)) * a, a);
}
`;

// ---------------------------------------------------------------- snowfall with its own bokeh
export const FALL_VERT = /* glsl */ `
${WORLD}
attribute vec4 aRnd;
uniform float uPx;
uniform vec3 uBox;
uniform vec3 uCenter;
uniform vec3 uWind;
uniform vec2 uLens;       // focus distance, blur px per unit of defocus
uniform float uSize;
uniform float uGain;
varying float vA;
varying float vSoft;
varying vec3 vCol;
void main() {
  float sp = 0.7 + 0.6 * aRnd.y;
  vec3 p = position * uBox + uWind * uTime * sp;
  p += vec3(sin(uTime * (0.7 + aRnd.x) + aRnd.z * 40.0), 0.0, cos(uTime * (0.6 + aRnd.z) + aRnd.x * 40.0)) * 0.09;
  p = uCenter + (fract((p - uCenter) / uBox + 0.5) - 0.5) * uBox;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float d = max(-mv.z, 0.02);
  vec3 e = abs(p - uCenter) / uBox * 2.0;
  float edge = 1.0 - smoothstep(0.82, 1.0, max(e.x, max(e.y, e.z)));
  float flake = uSize * (0.45 + 1.1 * aRnd.w * aRnd.w) * uPx / d;
  float coc = uLens.y * abs(1.0 - uLens.x / d);
  float px = max(sqrt(flake * flake + coc * coc), 1.9);
  vSoft = clamp(coc / 12.0, 0.0, 1.0);
  float energy = min(1.0, flake * flake / (px * px));
  vA = edge * pow(energy, 0.55) * smoothstep(0.22, 0.7, d) * (0.45 + 0.55 * aRnd.x);
  vec3 lit = uAmbUp * 1.15 + uKeyCol * (0.10 + 0.5 * pow(max(dot(normalize(p - cameraPosition), uKeyDir), 0.0), 6.0));
  for (int i = 0; i < ${LIGHTS}; i++) {
    if (uL[i].w <= 0.0) continue;
    vec3 to = uL[i].xyz - p;
    lit += uLCol * uL[i].w * 0.42 / (dot(to, to) + 0.10);
  }
  vCol = min(mix(lit * uGain, skyAt(normalize(p - cameraPosition)), mistAmount(cameraPosition, p) * 0.6), vec3(3.2));
  gl_PointSize = min(px, 150.0);
  gl_Position = projectionMatrix * mv;
}
`;
export const FALL_FRAG = /* glsl */ `
${SEEN}
varying float vA;
varying float vSoft;
varying vec3 vCol;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float disc = (1.0 - smoothstep(0.80, 1.0, r)) * (0.72 + 0.28 * smoothstep(0.4, 0.9, r));
  float a = mix(max(exp(-r * r * 3.6) - 0.027, 0.0), disc, vSoft) * vA;
  if (a <= 0.002) discard;
  a *= seen(0.02);
  gl_FragColor = vec4(vCol * a, a);
}
`;

/** Drifting ground mist on camera-facing cards */
export const MIST_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vW;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const MIST_FRAG = /* glsl */ `
${WORLD}
${NOISE}
uniform float uGain;
uniform float uSeed;
varying vec2 vUv;
varying vec3 vW;
void main() {
  vec2 q = vec2(vW.x * 0.34 + uTime * 0.05 + uSeed * 7.0, vW.y * 0.85 + uSeed * 3.0);
  float f = fbm(q + 0.6 * fbm(q * 1.7 - uTime * 0.03));
  float a = smoothstep(0.30, 0.78, f) * smoothstep(0.0, 0.25, vUv.y) * pow(1.0 - vUv.y, 1.3) * 2.0;
  a *= smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
  vec3 d = normalize(vW - cameraPosition);
  vec3 c = skyAt(vec3(d.x, 0.03, d.z)) * 1.15 + uAmbUp * 0.10;
  for (int i = 0; i < ${LIGHTS}; i++) {
    if (uL[i].w <= 0.0) continue;
    vec3 to = uL[i].xyz - vW;
    c += uLCol * uL[i].w * 0.045 / (dot(to, to) + 0.5);
  }
  gl_FragColor = vec4(c, clamp(a * uGain, 0.0, 0.85));
}
`;

// ---------------------------------------------------------------- ribbons of song
export const RIBBON_VERT = /* glsl */ `
uniform float uTime;
uniform vec3 uP[4];
uniform vec4 uWave;       // amplitude, turns, phase, twist
attribute vec2 aStrand;   // strand -1..1 and seed
varying float vU;
varying float vS;
varying float vSeed;
varying vec3 vW;
vec3 along(float u) {
  float k = 1.0 - u;
  vec3 c = uP[0] * k * k * k + 3.0 * uP[1] * k * k * u + 3.0 * uP[2] * k * u * u + uP[3] * u * u * u;
  float env = sin(3.14159 * clamp(u, 0.0, 1.0));
  float a = u * uWave.y * 6.28318 - uTime * 0.85 + uWave.z;
  return c + uWave.x * env * vec3(0.5 * cos(a * 0.7), sin(a), cos(a));
}
void main() {
  float u = position.x;
  vec3 c = along(u);
  vec3 t = normalize(along(u + 0.004) - along(u - 0.004));
  vec3 toCam = normalize(cameraPosition - c);
  vec3 flat_ = normalize(cross(t, toCam));
  float a = u * uWave.w * 6.28318 + uTime * 0.5 + uWave.z;
  // The band rolls as it travels, so strands cross like a turning silk
  float spread = position.z * (0.35 + 0.65 * sin(3.14159 * u)) * cos(a);
  c += (flat_ * spread + toCam * position.z * 0.3 * sin(a)) * aStrand.x;
  c += flat_ * position.y;
  vU = u; vS = position.y; vSeed = aStrand.y; vW = c;
  gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.0);
}
`;
export const RIBBON_FRAG = /* glsl */ `
${SEEN}
${WORLD}
${NOISE}
uniform vec3 uColor;
uniform vec3 uCore;
uniform float uGain;
uniform float uFront;
uniform float uTail;
uniform float uWidth;
varying float vU;
varying float vS;
varying float vSeed;
varying vec3 vW;
void main() {
  float x = vS / uWidth;
  float line = exp(-x * x * 5.0);
  float head = smoothstep(uFront, uFront - 0.14, vU) * smoothstep(uFront - uTail, uFront - uTail * 0.45, vU);
  float tip = exp(-pow((vU - uFront + 0.03) / 0.035, 2.0));
  float note = pow(0.5 + 0.5 * sin(vU * 46.0 - uTime * 4.6 + vSeed * 19.0), 14.0);
  float silk = 0.35 + 0.9 * vnoise(vec2(vU * 15.0 - uTime * 0.7, vSeed * 13.0));
  vec3 c = (uColor * (silk + 1.6 * note) + uCore * (1.5 * note * line + 2.0 * tip)) * line * head * uGain;
  c *= smoothstep(0.0, 0.07, vU) * smoothstep(1.0, 0.86, vU) * (1.0 - 0.75 * mistAmount(cameraPosition, vW));
  gl_FragColor = vec4(c * seen(0.1), 0.0);
}
`;

/** Lantern glass */
export const GLASS_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vN = mat3(modelMatrix) * normal;
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const GLASS_FRAG = /* glsl */ `
${WORLD}
uniform float uGain;
varying vec3 vN;
varying vec3 vW;
void main() {
  vec3 v = normalize(cameraPosition - vW);
  float f = pow(1.0 - abs(dot(normalize(vN), v)), 2.4);
  vec3 r = reflect(-v, normalize(vN));
  vec3 c = skyAt(vec3(r.x, abs(r.y), r.z)) * (0.08 + f) + uLCol * uGain * (0.05 + 0.55 * f);
  gl_FragColor = vec4(c, 1.0);
}
`;

/** Snow kicked up by the ball: position = launch velocity */
export const SPRAY_VERT = /* glsl */ `
${WORLD}
attribute vec4 aRnd;
uniform vec4 uHit;        // xyz, seconds since impact
uniform float uPx;
varying float vA;
varying vec3 vCol;
void main() {
  float t = uHit.w - aRnd.x * 0.05;
  float drag = (1.0 - exp(-t * 2.6)) / 2.6;
  vec3 p = uHit.xyz + position * drag;
  p.y = max(p.y - 1.5 * t * t * (0.35 + 0.65 * aRnd.y), uHit.y - 0.10);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float d = max(-mv.z, 0.05);
  float life = 0.7 + 1.5 * aRnd.z;
  float px = 0.0125 * (0.4 + 1.8 * aRnd.w * aRnd.w) * uPx / d;
  vA = step(0.0, t) * smoothstep(life, life * 0.3, t) * min(1.0, px * px / 3.0);
  vec3 to = uL[0].xyz - p;
  vCol = uAmbUp * 1.5 + uKeyCol * (0.5 + 0.9 * pow(max(dot(normalize(p - cameraPosition), uKeyDir), 0.0), 4.0)) + uLCol * uL[0].w * 0.4 / (dot(to, to) + 0.08);
  gl_PointSize = clamp(px, 1.7, 46.0);
  gl_Position = projectionMatrix * mv;
}
`;

/** Lens-blurred scene with the sharp weather layer over it */
export const COMPOSE_FRAG = /* glsl */ `
uniform sampler2D tMap;
uniform sampler2D tDof;
uniform sampler2D tOver;
uniform float uDof;
varying vec2 vUv;
vec3 safe(vec3 c) { return vec3(c.r > 0.0 ? min(c.r, 60.0) : 0.0, c.g > 0.0 ? min(c.g, 60.0) : 0.0, c.b > 0.0 ? min(c.b, 60.0) : 0.0); }
void main() {
  vec3 c = safe(texture2D(tMap, vUv).rgb);
  if (uDof > 0.5) { vec4 b = texture2D(tDof, vUv); c = mix(c, b.rgb, b.a); }
  vec4 o = texture2D(tOver, vUv);
  gl_FragColor = vec4(c * (1.0 - clamp(o.a, 0.0, 1.0)) + safe(o.rgb), 1.0);
}
`;

export const TRUCE_GRADE = /* glsl */ `
uniform sampler2D tMap;
uniform sampler2D tOver;
uniform sampler2D tB0;
uniform sampler2D tB1;
uniform sampler2D tB2;
uniform float uBloom;
uniform float uExposure;
uniform float uVignette;
uniform float uFloor;
uniform float uSeed;
varying vec2 vUv;
vec3 safe(vec3 c, float top) {
  return vec3(c.r > 0.0 ? min(c.r, top) : 0.0, c.g > 0.0 ? min(c.g, top) : 0.0, c.b > 0.0 ? min(c.b, top) : 0.0);
}
// Edge pass: bright dawn behind dark coats defeats MSAA in HDR, so edges are smoothed in display range
vec3 tap(vec2 uv) { vec3 c = safe(texture2D(tMap, uv).rgb, 60.0); return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 smoothEdges(vec2 uv) {
  vec2 px = 1.0 / vec2(textureSize(tMap, 0));
  const vec3 L = vec3(0.3, 0.6, 0.1);
  vec3 m = tap(uv);
  float a = dot(tap(uv + vec2(-1.0, -1.0) * px), L), b = dot(tap(uv + vec2(1.0, -1.0) * px), L);
  float c = dot(tap(uv + vec2(-1.0, 1.0) * px), L), d = dot(tap(uv + vec2(1.0, 1.0) * px), L), e = dot(m, L);
  float lo = min(e, min(min(a, b), min(c, d))), hi = max(e, max(max(a, b), max(c, d)));
  bool edge = hi - lo > max(0.012, hi * 0.09);
  if (edge) {
    // Snowflakes and flames are already soft sprites: leave those pixels alone
    vec3 o0 = texture2D(tOver, uv).rgb, o1 = texture2D(tOver, uv + vec2(-1.0, -1.0) * px).rgb, o2 = texture2D(tOver, uv + vec2(1.0, -1.0) * px).rgb;
    vec3 o3 = texture2D(tOver, uv + vec2(-1.0, 1.0) * px).rgb, o4 = texture2D(tOver, uv + vec2(1.0, 1.0) * px).rgb;
    vec3 d = max(o0, max(max(o1, o2), max(o3, o4))) - min(o0, min(min(o1, o2), min(o3, o4)));
    edge = dot(d, L) < 0.02;
  }
  if (edge) {
    vec2 dir = vec2(-((a + b) - (c + d)), (a + c) - (b + d));
    float reduce = max((a + b + c + d) * 0.03, 0.004);
    dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + reduce), -8.0, 8.0) * px;
    vec3 near = 0.5 * (tap(uv + dir * (1.0 / 3.0 - 0.5)) + tap(uv + dir * (2.0 / 3.0 - 0.5)));
    vec3 wide = near * 0.5 + 0.25 * (tap(uv - dir * 0.5) + tap(uv + dir * 0.5));
    float w = dot(wide, L);
    m = w < lo || w > hi ? near : wide;
  }
  return m / max(1.0 - max(m.r, max(m.g, m.b)), 0.016);
}
vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec3 c = smoothEdges(vUv);
  c += (texture2D(tB0, vUv).rgb * 0.42 + texture2D(tB1, vUv).rgb * 0.55 + texture2D(tB2, vUv).rgb * 0.75) * uBloom;
  c *= 1.0 - uVignette * smoothstep(0.36, 0.86, length(vUv - vec2(0.5, 0.52)));
  c *= 1.0 - uFloor * smoothstep(0.34, 0.10, vUv.y);
  c *= uExposure;
  float m = max(max(c.r, max(c.g, c.b)), 1e-4);
  c = mix(film(c), c / m * film(vec3(m)).r, 0.55);
  c = pow(c, vec3(1.0 / 2.2));
  // Blacks settle on frozen midnight #060B14
  vec3 lift = vec3(0.0235, 0.0431, 0.0784);
  c = max(c, vec3(0.0)) * (1.0 - lift) + lift;
  float n = fract(sin(dot(gl_FragCoord.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor = vec4(c + (n - 0.5) / 130.0, 1.0);
}
`;
