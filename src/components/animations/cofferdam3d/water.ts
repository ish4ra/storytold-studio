import * as THREE from 'three';

/**
 * River water: one shader drives the rippling surface and the section faces of the water block, so the
 * cut edge always meets the moving surface. `aTop` = 0 at the bed, 1 at the waterline; `aSurf` = 1 on the
 * top surface. Colours are authored in display space (written straight to the framebuffer).
 */
export const MAX_RIPPLES = 6;

const VERT = /* glsl */ `
attribute float aTop;
attribute float aSurf;
uniform float uTime;
uniform float uLevel;
uniform float uFlow;
uniform float uAmp;
uniform float uFloor;
uniform vec4 uRipples[${MAX_RIPPLES}]; // x, z, age (s), strength
varying vec3 vWorld;
varying float vTop;
varying float vSurf;
varying vec3 vNormalW;

float waves(vec2 p) {
  float t = uTime * uFlow;
  float h = 0.030 * sin(p.x * 2.1 - t * 1.7 + p.y * 0.6);
  h += 0.020 * sin(p.x * 3.7 - t * 2.4 - p.y * 1.9 + 1.3);
  h += 0.012 * sin(p.y * 5.1 + p.x * 1.3 - t * 1.9);
  h += 0.008 * sin(p.x * 8.3 - t * 3.1 + p.y * 4.7);
  h *= uAmp;
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    vec4 r = uRipples[i];
    if (r.w <= 0.0) continue;
    float d = distance(p, r.xy);
    float front = r.z * 1.7;
    float env = exp(-pow((d - front * 0.72) * 2.1, 2.0)) * exp(-r.z * 1.25);
    h += r.w * 0.11 * env * sin((d - front) * 15.0);
  }
  return h;
}

void main() {
  vec3 p = position;
  float level = uLevel + waves(p.xz);
  p.y = mix(max(position.y, uFloor), level, aTop);
  vec2 e = vec2(0.03, 0.0);
  float hx = waves(p.xz + e.xy) - waves(p.xz - e.xy);
  float hz = waves(p.xz + e.yx) - waves(p.xz - e.yx);
  vNormalW = normalize(vec3(-hx / 0.06, 1.0, -hz / 0.06));
  vWorld = p;
  vTop = aTop;
  vSurf = aSurf;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
}
`;

const FRAG = /* glsl */ `
uniform float uTime;
uniform float uFlow;
uniform float uLevel;
uniform float uOpacity;
uniform float uFoam;
uniform float uGlow;
uniform vec4 uPit; // xmin, xmax, zmin, on
varying vec3 vWorld;
varying float vTop;
varying float vSurf;
varying vec3 vNormalW;

float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}

void main() {
  float t = uTime * uFlow;
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 deep = vec3(0.022, 0.185, 0.315);
  vec3 cyan = vec3(0.150, 0.690, 0.945);
  vec3 col;
  float alpha;

  if (vSurf > 0.5) {
    // Fine surface chop on top of the geometric waves
    vec2 q = vWorld.xz * vec2(2.6, 4.6) - vec2(t * 1.1, t * 0.12);
    float n0 = vnoise(q) + 0.5 * vnoise(q * 2.3 + 7.0);
    float nx = vnoise(q + vec2(0.15, 0.0)) + 0.5 * vnoise((q + vec2(0.15, 0.0)) * 2.3 + 7.0) - n0;
    float nz = vnoise(q + vec2(0.0, 0.15)) + 0.5 * vnoise((q + vec2(0.0, 0.15)) * 2.3 + 7.0) - n0;
    vec3 N = normalize(vNormalW + vec3(-nx, 0.0, -nz) * 0.75);
    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    vec3 R = reflect(-V, N);
    float sky = smoothstep(-0.1, 0.9, R.y);
    vec3 refl = mix(vec3(0.03, 0.10, 0.17), vec3(0.42, 0.82, 1.0), sky * 0.8);
    float sunK = max(dot(R, normalize(vec3(0.62, 0.55, -0.56))), 0.0);
    float sunC = max(dot(R, normalize(vec3(-0.45, 0.72, 0.53))), 0.0);
    col = mix(mix(deep, cyan, 0.56 + 0.4 * (n0 - 0.75)), refl, 0.22 + 0.6 * fres);
    col += vec3(1.0, 0.72, 0.36) * (pow(sunK, 60.0) * 0.75 + pow(sunK, 9.0) * 0.12);
    col += vec3(0.75, 0.94, 1.0) * pow(sunC, 90.0) * 0.7;
    alpha = mix(0.66, 0.93, fres);
    if (uPit.w > 0.0) {
      // Soft foam line where the river presses against the steel
      vec2 d2 = max(vec2(uPit.x - vWorld.x, vWorld.x - uPit.y), 0.0);
      float dx = max(d2.x, d2.y);
      float dz = max(uPit.z - vWorld.z, 0.0);
      float d = length(vec2(dx, dz));
      float foam = smoothstep(0.17, 0.02, d + 0.12 * (vnoise(vWorld.xz * 9.0 - t) - 0.5));
      col = mix(col, vec3(0.80, 0.95, 1.0), foam * 0.6 * uPit.w);
    }
    float churn = smoothstep(0.62, 0.95, vnoise(vWorld.xz * 7.0 - vec2(t * 1.6, t * 0.5)) * 0.7 + 0.5 * vnoise(vWorld.xz * 16.0 + t)) * uFoam;
    col = mix(col, vec3(0.86, 0.97, 1.0), churn * 0.75);
  } else {
    float below = max(uLevel - vWorld.y, 0.0);
    float light = exp(-below * 0.42);
    col = mix(deep, cyan, light);
    float side = vWorld.x + vWorld.z * 0.8;
    // Slanted light shafts + drifting caustic web
    float shaft = vnoise(vec2(side * 1.5 + below * 0.42 - t * 0.16, 2.0)) * vnoise(vec2(side * 3.4 + below * 0.6 + t * 0.1, 9.0));
    col += vec3(0.16, 0.42, 0.52) * smoothstep(0.24, 0.72, shaft) * light * 0.9;
    vec2 c = vec2(side * 1.7 - t * 0.55, vWorld.y * 3.0);
    float web = abs(vnoise(c) - 0.5) + abs(vnoise(c * 1.9 + 4.0 + t * 0.2) - 0.5);
    col += vec3(0.30, 0.66, 0.80) * pow(max(0.0, 1.0 - web * 2.3), 5.0) * light * 0.30;
    // Bright meniscus along the cut
    col += vec3(0.55, 0.88, 1.0) * exp(-below * 26.0) * 0.75;
    float churn = smoothstep(0.55, 0.9, vnoise(vec2(side * 6.0 - t * 2.0, vWorld.y * 6.0 + t))) * uFoam * exp(-below * 1.8);
    col = mix(col, vec3(0.80, 0.95, 1.0), churn * 0.6);
    alpha = mix(0.80, 0.50, light);
  }
  col = mix(col, col * vec3(1.15, 1.45, 1.5) + vec3(0.0, 0.05, 0.08), uGlow);
  gl_FragColor = vec4(col, min(1.0, alpha * (uOpacity + 0.22 * uGlow)));
}
`;

export function makeWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uTime: { value: 0 },
      uLevel: { value: 4 },
      uFlow: { value: 1 },
      uAmp: { value: 1 },
      uFloor: { value: -10 },
      uOpacity: { value: 1 },
      uFoam: { value: 0 },
      uGlow: { value: 0 },
      uPit: { value: new THREE.Vector4(0, 0, 0, 0) },
      uRipples: { value: Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, 0, 0)) },
    },
  });
}

interface WaterPart {
  position: number[];
  aTop: number[];
  aSurf: number[];
  index: number[];
}

const newPart = (): WaterPart => ({ position: [], aTop: [], aSurf: [], index: [] });

/** Horizontal surface patch */
function addTop(p: WaterPart, x0: number, x1: number, z0: number, z1: number, step = 0.11): void {
  const nx = Math.max(2, Math.round((x1 - x0) / step));
  const nz = Math.max(2, Math.round((z1 - z0) / step));
  const base = p.aTop.length;
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      p.position.push(x0 + ((x1 - x0) * i) / nx, 0, z0 + ((z1 - z0) * j) / nz);
      p.aTop.push(1);
      p.aSurf.push(1);
    }
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = base + j * (nx + 1) + i;
      const b = a + 1;
      const c = a + nx + 1;
      const d = c + 1;
      p.index.push(a, c, b, b, c, d);
    }
  }
}

/** Vertical section face from (x0,z0) to (x1,z1); outward normal is to the right-hand side of travel */
function addFace(
  p: WaterPart,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  bottom: (x: number, z: number) => number
): void {
  const n = Math.max(2, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.08));
  const base = p.aTop.length;
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const z = z0 + ((z1 - z0) * i) / n;
    const y = bottom(x, z);
    p.position.push(x, y, z, x, y, z);
    p.aTop.push(0, 1);
    p.aSurf.push(0, 0);
  }
  for (let i = 0; i < n; i++) {
    const a = base + i * 2;
    p.index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
}

function toGeometry(p: WaterPart): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.position, 3));
  g.setAttribute('aTop', new THREE.Float32BufferAttribute(p.aTop, 1));
  g.setAttribute('aSurf', new THREE.Float32BufferAttribute(p.aSurf, 1));
  g.setIndex(p.index);
  return g;
}

export interface WaterDims {
  hx: number;
  depth: number;
  pitX: number;
  pitZ: number;
  bedY: (x: number, z: number) => number;
  pitBottom: number;
}

/** River around the cofferdam footprint (section faces + surface with a rectangular hole) */
export function riverGeometry(d: WaterDims): THREE.BufferGeometry {
  const p = newPart();
  addFace(p, -d.hx, 0, -d.pitX, 0, d.bedY);
  addFace(p, d.pitX, 0, d.hx, 0, d.bedY);
  addFace(p, d.hx, 0, d.hx, -d.depth, d.bedY);
  addFace(p, -d.hx, -d.depth, -d.hx, 0, d.bedY);
  addTop(p, -d.hx, -d.pitX, -d.depth, 0);
  addTop(p, d.pitX, d.hx, -d.depth, 0);
  addTop(p, -d.pitX, d.pitX, -d.depth, -d.pitZ);
  return toGeometry(p);
}

/** Water standing inside the cofferdam footprint (front section face + surface) */
export function pitWaterGeometry(d: WaterDims): THREE.BufferGeometry {
  const p = newPart();
  addFace(p, -d.pitX, 0, d.pitX, 0, () => d.pitBottom);
  addTop(p, -d.pitX, d.pitX, -d.pitZ, 0);
  return toGeometry(p);
}

/** Falling tongue of water (pump discharge / flood inflow): streaks race along the tube's length */
export function makeStreamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uPower: { value: 1 }, uFloorY: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying vec3 vW;
      uniform float uTime;
      void main() {
        vUv = uv; vN = normal;
        vec3 p = position + normal * 0.012 * sin(uv.x * 26.0 - uTime * 24.0 + uv.y * 12.566) * uv.x;
        vW = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying vec3 vW;
      uniform float uTime; uniform float uPower; uniform float uFloorY;
      float h(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float n(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        if (vW.y < uFloorY || vUv.x > uPower * 1.05) discard;
        float around = abs(vUv.y - 0.5) * 2.0;
        float s = n(vec2(vUv.x * 7.0 - uTime * 6.5, around * 9.0)) * 0.65 + n(vec2(vUv.x * 18.0 - uTime * 11.0, around * 17.0)) * 0.35;
        float rim = pow(1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vW))), 1.6);
        vec3 col = mix(vec3(0.16, 0.60, 0.84), vec3(0.88, 0.98, 1.0), smoothstep(0.32, 0.78, s) * 0.85 + rim * 0.35);
        float a = (0.62 + 0.36 * s) * (1.0 - 0.35 * smoothstep(0.55, 1.0, vUv.x));
        gl_FragColor = vec4(col, a);
      }`,
  });
}
