import * as THREE from 'three';
import { surfaceTexture } from '../cable3d/geometry';
import { once } from '../vault3d/geometry';

export const SLATE = '#18202C';
export const SLATE_LIGHT = '#2B3648';
export const STEEL = '#E2E8F0';
export const TUNGSTEN = '#FDE68A';
export const SKY = '#38BDF8';
export const ION = '#00E5FF';
export const CRIMSON = '#EF4444';

const grain = (kind: 'brushed' | 'pitted', u: number, v: number) =>
  once(`demon-tex-${kind}-${u}-${v}`, () => {
    const t = surfaceTexture(kind).clone();
    t.repeat.set(u, v);
    t.needsUpdate = true;
    return t;
  });
const metal = (key: string, p: THREE.MeshPhysicalMaterialParameters) =>
  once(`demon-mat-${key}`, () => new THREE.MeshPhysicalMaterial({ metalness: 1, side: THREE.DoubleSide, ...p }));

export const MAT = {
  /** Lathe-turned beryllium: the brush lines circle the axis because the lathe's u runs around it */
  shell: () => metal('shell', { color: '#dfe4ea', roughness: 0.16, bumpMap: grain('brushed', 1, 4), bumpScale: 0.07 }),
  rim: () => metal('rim', { color: '#f3f5f8', roughness: 0.12, bumpMap: grain('brushed', 1, 2), bumpScale: 0.05 }),
  /** Mirror-polished dish around the core */
  cavity: () => metal('cavity', { color: '#dfe7ef', roughness: 0.09 }),
  section: () => metal('section', { color: '#aebccb', roughness: 0.32, bumpMap: grain('brushed', 2, 2), bumpScale: 0.15 }),
  core: () => metal('core', { color: '#f6efe2', roughness: 0.045, clearcoat: 1, clearcoatRoughness: 0.03 }),
  seam: () => metal('seam', { color: '#8d8578', roughness: 0.3 }),
  blade: () => metal('blade', { color: '#e6ebf1', roughness: 0.24, bumpMap: grain('brushed', 1, 1), bumpScale: 0.06 }),
  ferrule: () => metal('ferrule', { color: '#b9a27a', roughness: 0.24 }),
  stand: () => metal('stand', { color: '#4a525d', roughness: 0.36 }),
  bench: () => metal('bench', { color: '#a3adb9', roughness: 0.40, metalness: 0.85, bumpMap: grain('brushed', 3, 9), bumpScale: 0.25 }),
  paint: () => once('demon-mat-paint', () => new THREE.MeshStandardMaterial({ color: '#4a5a70', roughness: 0.55, metalness: 0.25 })),
  concrete: () => once('demon-mat-concrete', () => new THREE.MeshStandardMaterial({ color: '#6c7889', roughness: 0.94, bumpMap: grain('pitted', 5, 5), bumpScale: 1.2 })),
  wood: () =>
    once('demon-mat-wood', () => {
      const S = 256, data = new Uint8Array(S * S * 4);
      for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++) {
          // Grain runs along the handle (v); rings wander slowly around it (u)
          const a = (x / S) * Math.PI * 2;
          const g = 0.5 + 0.5 * Math.sin(9 * Math.sin(a) + 5 * Math.cos(2 * a) + 1.6 * Math.sin((y / S) * 6.283 + a));
          const f = 0.5 + 0.5 * Math.sin(x * 2.45 + 2 * Math.sin((y / S) * 6.283));
          const k = 0.72 + 0.22 * g + 0.06 * f, i = (y * S + x) * 4;
          data.set([188 * k, 104 * k, 44 * k, 255], i);
        }
      const map = new THREE.DataTexture(data, S, S);
      map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.magFilter = THREE.LinearFilter;
      map.minFilter = THREE.LinearMipmapLinearFilter;
      map.generateMipmaps = true;
      map.needsUpdate = true;
      return new THREE.MeshPhysicalMaterial({ map, roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.16 });
    }),
};

export const DEMON_GRADE = /* glsl */ `
uniform sampler2D tMap;
uniform sampler2D tDof;
uniform sampler2D tB0;
uniform sampler2D tB1;
uniform sampler2D tB2;
uniform float uDof;
uniform float uBloom;
uniform float uExposure;
uniform float uFloor;
uniform float uFlash;
uniform vec2 uFlashAt;
uniform float uAspect;
varying vec2 vUv;
vec3 safe(vec3 c, float top) {
  return vec3(c.r > 0.0 ? min(c.r, top) : 0.0, c.g > 0.0 ? min(c.g, top) : 0.0, c.b > 0.0 ? min(c.b, top) : 0.0);
}
vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec3 c = safe(texture2D(tMap, vUv).rgb, 60.0);
  if (uDof > 0.5) { vec4 b = texture2D(tDof, vUv); c = mix(c, b.rgb, b.a); }
  c += (texture2D(tB0, vUv).rgb * 0.40 + texture2D(tB1, vUv).rgb * 0.45 + texture2D(tB2, vUv).rgb * 0.55) * uBloom;
  c *= 1.0 - uFloor * smoothstep(0.32, 0.14, vUv.y);
  c *= uExposure;
  // Ionized air lights the whole lens: white at the source, electric blue at the edges
  float d = length((vUv - uFlashAt) * vec2(uAspect, 1.0));
  c += (vec3(0.02, 0.62, 1.25) * exp(-d * 1.5) + vec3(1.5, 1.9, 2.1) * exp(-d * d * 16.0)) * uFlash;
  float m = max(max(c.r, max(c.g, c.b)), 1e-4);
  c = mix(film(c), c / m * film(vec3(m)).r, 0.4);
  c = pow(c, vec3(1.0 / 2.2));
  // Crisp clinical contrast
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.45);
  // Blacks settle on clinical slate, never on pure black
  vec3 lift = vec3(0.030, 0.040, 0.058);
  c = max(c, vec3(0.0)) * (1.0 - lift) + lift;
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor = vec4(c + (n - 0.5) / 255.0, 1.0);
}
`;
