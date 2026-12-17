/**
 * StoryTold v4.0 — Abyssal Bioluminescent 3D Cinema core helpers.
 * Deterministic (frame-driven) utilities shared by every @remotion/three scene:
 * seeded RNG, value noise (JS + GLSL), easing, camera rig, glow sprite texture and a
 * procedural abyssal PMREM environment so metallic surfaces pick up cyan reflections
 * without any external HDRI or photographic asset.
 */
import React, { useLayoutEffect } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';

export type V3 = [number, number, number];

export const ABYSS = {
  void: '#030B0F',
  deep: '#06161C',
  cyan: '#22D3EE',
  cyanHot: '#A5F3FC',
  teal: '#14B8A6',
  ice: '#E6F6FF',
  space: '#010307',
};

// ---------------------------------------------------------------------------
// Math & easing
// ---------------------------------------------------------------------------
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
export const easeInOutCubic = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
export const easeInOutSine = (t: number) => -(Math.cos(Math.PI * clamp01(t)) - 1) / 2;
export const lerpV3 = (a: V3, b: V3, t: number): V3 => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];

/** Deterministic seeded PRNG (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash3(ix: number, iy: number, iz: number): number {
  let h = (ix * 374761393 + iy * 668265263 + iz * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Smooth trilinear 3D value noise in [0, 1]. */
export function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);
  const c = (dx: number, dy: number, dz: number) => hash3(ix + dx, iy + dy, iz + dz);
  const x00 = lerp(c(0, 0, 0), c(1, 0, 0), ux);
  const x10 = lerp(c(0, 1, 0), c(1, 1, 0), ux);
  const x01 = lerp(c(0, 0, 1), c(1, 0, 1), ux);
  const x11 = lerp(c(0, 1, 1), c(1, 1, 1), ux);
  return lerp(lerp(x00, x10, uy), lerp(x01, x11, uy), uz);
}

export function fbm3(x: number, y: number, z: number, octaves = 4): number {
  let amp = 0.5;
  let sum = 0;
  let norm = 0;
  let f = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3(x * f, y * f, z * f);
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}

// ---------------------------------------------------------------------------
// GLSL snippets
// ---------------------------------------------------------------------------
export const GLSL_NOISE = /* glsl */ `
float hash31(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float vnoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i + vec3(0.0, 0.0, 0.0)), hash31(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(hash31(i + vec3(0.0, 1.0, 0.0)), hash31(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0.0, 0.0, 1.0)), hash31(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(hash31(i + vec3(0.0, 1.0, 1.0)), hash31(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z);
}
float fbm3(vec3 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 5; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.4);
    a *= 0.5;
  }
  return s / 0.96875;
}
`;

// ---------------------------------------------------------------------------
// Camera rig — imperatively drives the R3F default camera every frame
// ---------------------------------------------------------------------------
export const CameraRig: React.FC<{
  position: V3;
  target: V3;
  fov?: number;
  roll?: number;
}> = ({ position, target, fov, roll = 0 }) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  useLayoutEffect(() => {
    camera.position.set(position[0], position[1], position[2]);
    camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    camera.lookAt(target[0], target[1], target[2]);
    if (fov !== undefined && Math.abs(camera.fov - fov) > 1e-4) {
      camera.fov = fov;
    }
    camera.near = 0.05;
    camera.far = 600;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  });
  return null;
};

// ---------------------------------------------------------------------------
// Soft radial glow sprite texture (generated once, offline)
// ---------------------------------------------------------------------------
let glowTextureSingleton: THREE.Texture | null = null;
export function getGlowTexture(): THREE.Texture {
  if (glowTextureSingleton) return glowTextureSingleton;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.12, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.22)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.05)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  glowTextureSingleton = tex;
  return tex;
}

const glowMaterialCache: THREE.ShaderMaterial[] = [];
function makeGlowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(ABYSS.cyan) }, uOpacity: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float core = exp(-d * d * 28.0);
        float halo = exp(-d * d * 4.5) * 0.55;
        float a = (core + halo) * (1.0 - smoothstep(0.85, 1.0, d)) * uOpacity;
        vec3 col = mix(uColor, vec3(1.0), core * 0.7);
        gl_FragColor = vec4(col, a);
      }
    `,
  });
}
void glowMaterialCache;

/** Camera-facing additive glow billboard (shader-based, no texture). */
export const GlowSprite: React.FC<{
  position: V3;
  scale: number;
  color?: string;
  opacity?: number;
}> = ({ position, scale, color = ABYSS.cyan, opacity = 1 }) => {
  const camera = useThree((s) => s.camera);
  const material = React.useMemo(() => makeGlowMaterial(), []);
  const ref = React.useRef<THREE.Mesh>(null);
  useLayoutEffect(() => {
    material.uniforms.uOpacity.value = opacity;
    (material.uniforms.uColor.value as THREE.Color).set(color);
    if (ref.current) ref.current.quaternion.copy(camera.quaternion);
  });
  React.useEffect(() => () => material.dispose(), [material]);
  const visible = opacity > 0.001 && scale > 0.0001;
  return (
    <mesh ref={ref} position={position} scale={[scale, scale, scale]} material={material} renderOrder={20} visible={visible}>
      <planeGeometry args={[1, 1]} />
    </mesh>
  );
};

// ---------------------------------------------------------------------------
// Procedural abyssal environment map (PMREM) — cyan bioluminescent reflections
// ---------------------------------------------------------------------------
export const AbyssEnvironment: React.FC<{
  top?: string;
  horizon?: string;
  bottom?: string;
  panelColor?: string;
  panelStrength?: number;
}> = ({
  top = '#0A2C34',
  horizon = '#04161B',
  bottom = '#010405',
  panelColor = ABYSS.cyan,
  panelStrength = 1.6,
}) => {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);

  useLayoutEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envScene = new THREE.Scene();
    const domeGeo = new THREE.SphereGeometry(10, 48, 24);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uTop: { value: new THREE.Color(top) },
        uHorizon: { value: new THREE.Color(horizon) },
        uBottom: { value: new THREE.Color(bottom) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uBottom;
        varying vec3 vDir;
        void main() {
          float y = vDir.y;
          vec3 c = y > 0.0 ? mix(uHorizon, uTop, pow(y, 0.7)) : mix(uHorizon, uBottom, pow(-y, 0.5));
          gl_FragColor = vec4(c, 1.0);
        }
      `,
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    envScene.add(dome);

    const panelGeo = new THREE.PlaneGeometry(1, 1);
    const panelMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(panelColor).multiplyScalar(panelStrength),
      side: THREE.DoubleSide,
    });
    const softMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#9FD8E6').multiplyScalar(0.22),
      side: THREE.DoubleSide,
    });
    const panels: THREE.Mesh[] = [];
    const addPanel = (pos: V3, scale: [number, number], mat: THREE.Material) => {
      const m = new THREE.Mesh(panelGeo, mat);
      m.position.set(pos[0], pos[1], pos[2]);
      m.scale.set(scale[0], scale[1], 1);
      m.lookAt(0, 0, 0);
      envScene.add(m);
      panels.push(m);
    };
    addPanel([-5, 6, 3], [5, 1.2], panelMat);
    addPanel([6, 3, -4], [1.2, 4], panelMat);
    addPanel([0, 8.5, 0], [6, 6], softMat);
    addPanel([3, -2, 7], [3, 0.6], panelMat);

    const rt = pmrem.fromScene(envScene, 0.035);
    scene.environment = rt.texture;

    return () => {
      scene.environment = null;
      rt.dispose();
      pmrem.dispose();
      domeGeo.dispose();
      domeMat.dispose();
      panelGeo.dispose();
      panelMat.dispose();
      softMat.dispose();
    };
  }, [gl, scene, top, horizon, bottom, panelColor, panelStrength]);

  return null;
};

/** Returns t -> hex color interpolated between two colors (sRGB space). */
export function makeColorLerp(a: string, b: string): (t: number) => string {
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  return (t: number) => `#${ca.clone().lerp(cb, clamp01(t)).getHexString()}`;
}
