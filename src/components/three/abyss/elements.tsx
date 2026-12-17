/**
 * StoryTold v4.0 — Abyssal 3D building blocks (React Three Fiber, fully deterministic).
 * Every element derives its state from the `time` prop (seconds) so Remotion can render any
 * frame in any order on any worker.
 */
import React, { useEffect, useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  ABYSS,
  GLSL_NOISE,
  V3,
  clamp01,
  fbm3,
  mulberry32,
  noise3,
} from './core';

// ===========================================================================
// Marine snow & bioluminescent plankton (GPU point sprites)
// ===========================================================================
export const MarineSnow: React.FC<{
  time: number;
  count?: number;
  box?: V3;
  center?: V3;
  size?: number;
  fall?: number;
  biolum?: number;
  opacity?: number;
  far?: number;
  seed?: number;
  /** 0 = soft white snow, 1 = everything glows cyan */
  cyanMix?: number;
  /** Vertical streak stretch for fast camera travel (0 = round) */
  rise?: number;
}> = ({
  time,
  count = 2600,
  box = [60, 60, 60],
  center = [0, 0, 0],
  size = 1,
  fall = 0.18,
  biolum = 0.12,
  opacity = 1,
  far = 70,
  seed = 7,
  cyanMix = 0,
  rise = 0,
}) => {
  const geometry = useMemo(() => {
    const rnd = mulberry32(seed);
    const pos = new Float32Array(count * 3);
    const rand = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rnd() - 0.5) * box[0];
      pos[i * 3 + 1] = (rnd() - 0.5) * box[1];
      pos[i * 3 + 2] = (rnd() - 0.5) * box[2];
      rand[i * 4] = rnd();
      rand[i * 4 + 1] = rnd();
      rand[i * 4 + 2] = rnd();
      rand[i * 4 + 3] = rnd();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aRand', new THREE.BufferAttribute(rand, 4));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    return g;
  }, [count, box[0], box[1], box[2], seed]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uSize: { value: 1 },
          uFall: { value: 0.18 },
          uBox: { value: new THREE.Vector3() },
          uCenter: { value: new THREE.Vector3() },
          uBiolum: { value: 0.12 },
          uOpacity: { value: 1 },
          uFar: { value: 70 },
          uCyan: { value: new THREE.Color(ABYSS.cyan) },
          uCyanMix: { value: 0 },
          uRise: { value: 0 },
        },
        vertexShader: /* glsl */ `
          attribute vec4 aRand;
          uniform float uTime, uSize, uFall, uBiolum, uFar, uRise;
          uniform vec3 uBox, uCenter;
          varying float vGlow;
          varying float vAlpha;
          void main() {
            vec3 p = position;
            float yy = p.y - uTime * uFall * (0.45 + aRand.x) + uBox.y * 0.5;
            p.y = mod(yy, uBox.y) - uBox.y * 0.5;
            p.x += sin(uTime * 0.31 + aRand.y * 6.283) * 0.35 * aRand.z;
            p.z += cos(uTime * 0.27 + aRand.z * 6.283) * 0.35 * aRand.y;
            vec4 mv = modelViewMatrix * vec4(p + uCenter, 1.0);
            float glow = step(1.0 - uBiolum, aRand.w);
            vGlow = glow * (0.5 + 0.5 * sin(uTime * (1.2 + aRand.x * 2.4) + aRand.y * 40.0));
            float dist = max(-mv.z, 0.001);
            float sz = uSize * (0.35 + aRand.z * 1.2) * (1.0 + glow * 0.9);
            gl_PointSize = clamp(sz * (260.0 / dist), 0.0, 72.0);
            vAlpha = smoothstep(0.25, 2.0, dist) * (1.0 - smoothstep(uFar * 0.45, uFar, dist));
            vAlpha *= 1.0 - clamp(uRise * 0.15, 0.0, 0.3);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uCyan;
          uniform float uOpacity, uCyanMix, uRise;
          varying float vGlow;
          varying float vAlpha;
          void main() {
            vec2 c = gl_PointCoord - 0.5;
            c.x *= 1.0 + uRise * 2.5;
            float d = length(c);
            float a = smoothstep(0.5, 0.0, d);
            a *= a;
            float g = max(vGlow, uCyanMix);
            vec3 col = mix(vec3(0.62, 0.74, 0.76), uCyan * 1.35, g);
            gl_FragColor = vec4(col, a * vAlpha * uOpacity * (0.32 + g * 0.95));
          }
        `,
      }),
    []
  );

  useLayoutEffect(() => {
    const u = material.uniforms;
    u.uTime.value = time;
    u.uSize.value = size;
    u.uFall.value = fall;
    u.uBox.value.set(box[0], box[1], box[2]);
    u.uCenter.value.set(center[0], center[1], center[2]);
    u.uBiolum.value = biolum;
    u.uOpacity.value = opacity;
    u.uFar.value = far;
    u.uCyanMix.value = cyanMix;
    u.uRise.value = rise;
  });

  useEffect(() => () => {
    geometry.dispose();
  }, [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  if (opacity <= 0.001) return null;
  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={5} />;
};

// ===========================================================================
// Rising O2 bubble streams (instanced spheres, fresnel shader)
// ===========================================================================
export const BubbleField: React.FC<{
  time: number;
  emitters: V3[];
  count?: number;
  height?: number;
  spread?: number;
  size?: number;
  speed?: number;
  startAt?: number;
  ramp?: number;
  opacity?: number;
  color?: string;
  seed?: number;
}> = ({
  time,
  emitters,
  count = 400,
  height = 14,
  spread = 0.4,
  size = 0.06,
  speed = 1.4,
  startAt = -100,
  ramp = 8,
  opacity = 1,
  color = ABYSS.cyan,
  seed = 31,
}) => {
  const emitterKey = emitters.map((e) => e.join(',')).join('|');
  const geometry = useMemo(() => {
    const base = new THREE.SphereGeometry(1, 18, 12);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute('position', base.getAttribute('position'));
    g.setAttribute('normal', base.getAttribute('normal'));
    const rnd = mulberry32(seed);
    const aEmit = new Float32Array(count * 3);
    const aRand = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const e = emitters[i % Math.max(1, emitters.length)] || [0, 0, 0];
      aEmit[i * 3] = e[0];
      aEmit[i * 3 + 1] = e[1];
      aEmit[i * 3 + 2] = e[2];
      aRand[i * 4] = rnd();
      aRand[i * 4 + 1] = rnd();
      aRand[i * 4 + 2] = rnd();
      aRand[i * 4 + 3] = rnd();
    }
    g.setAttribute('aEmit', new THREE.InstancedBufferAttribute(aEmit, 3));
    g.setAttribute('aRand', new THREE.InstancedBufferAttribute(aRand, 4));
    g.instanceCount = count;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, seed, emitterKey]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uHeight: { value: 14 },
          uSpread: { value: 0.4 },
          uSize: { value: 0.06 },
          uSpeed: { value: 1.4 },
          uStart: { value: -100 },
          uRamp: { value: 8 },
          uOpacity: { value: 1 },
          uColor: { value: new THREE.Color(ABYSS.cyan) },
        },
        vertexShader: /* glsl */ `
          attribute vec3 aEmit;
          attribute vec4 aRand;
          uniform float uTime, uHeight, uSpread, uSize, uSpeed, uStart, uRamp;
          varying vec3 vN;
          varying vec3 vView;
          varying float vFade;
          void main() {
            float tt = uTime - uStart - aRand.y * uRamp;
            float alive = step(0.0, tt);
            float spd = uSpeed * (0.55 + 0.9 * aRand.x);
            float life = fract(max(tt, 0.0) * spd / uHeight + aRand.w * step(uRamp, -uStart));
            float y = life * uHeight;
            float spreadGrow = 1.0 + y * 0.12;
            vec3 c = aEmit + vec3((aRand.z - 0.5) * uSpread * spreadGrow, y, (aRand.w - 0.5) * uSpread * spreadGrow);
            float wob = 0.05 + y * 0.012;
            c.x += sin(uTime * 2.3 + aRand.y * 31.0 + y * 1.7) * wob;
            c.z += cos(uTime * 2.0 + aRand.z * 27.0 + y * 1.3) * wob;
            float r = uSize * (0.35 + 1.1 * aRand.z * aRand.x) * (1.0 + life * 0.55) * alive;
            vec3 lp = position * r;
            lp.y *= 0.8 + 0.12 * sin(uTime * 7.0 + aRand.x * 40.0);
            vec4 wp = modelMatrix * vec4(c + lp, 1.0);
            vN = normalize(mat3(modelMatrix) * normal);
            vView = normalize(cameraPosition - wp.xyz);
            vFade = smoothstep(0.0, 0.05, life) * (1.0 - smoothstep(0.78, 1.0, life));
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          uniform float uOpacity;
          varying vec3 vN;
          varying vec3 vView;
          varying float vFade;
          void main() {
            vec3 n = normalize(vN);
            vec3 v = normalize(vView);
            float f = 1.0 - max(dot(n, v), 0.0);
            float rim = pow(f, 2.4);
            vec3 l = normalize(vec3(0.35, 0.9, 0.45));
            float spec = pow(max(dot(reflect(-v, n), l), 0.0), 28.0);
            vec3 col = uColor * (0.10 + rim * 1.7) + vec3(0.85, 1.0, 1.0) * spec * 1.1;
            float a = (0.08 + rim * 0.9 + spec) * vFade * uOpacity;
            gl_FragColor = vec4(col, a);
          }
        `,
      }),
    []
  );

  useLayoutEffect(() => {
    const u = material.uniforms;
    u.uTime.value = time;
    u.uHeight.value = height;
    u.uSpread.value = spread;
    u.uSize.value = size;
    u.uSpeed.value = speed;
    u.uStart.value = startAt;
    u.uRamp.value = ramp;
    u.uOpacity.value = opacity;
    (u.uColor.value as THREE.Color).set(color);
  });

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  if (opacity <= 0.001) return null;
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={8} />;
};

// ===========================================================================
// Seabed sediment terrain
// ===========================================================================
export function seabedHeight(x: number, z: number): number {
  return (
    0.9 * (fbm3(x * 0.035, 0.5, z * 0.035, 3) - 0.5) +
    0.22 * (fbm3(x * 0.22, 3.1, z * 0.22, 3) - 0.5) +
    0.05 * (noise3(x * 1.6, 7.7, z * 1.6) - 0.5)
  );
}

export const Seabed: React.FC<{
  size?: number;
  segments?: number;
  center?: [number, number];
}> = ({ size = 160, segments = 220, center = [0, 0] }) => {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(size, size, segments, segments);
    g.rotateX(-Math.PI / 2);
    g.translate(center[0], 0, center[1]);
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = seabedHeight(x, z);
      pos.setY(i, h);
      const n = fbm3(x * 0.4, 1.3, z * 0.4, 3);
      const speck = noise3(x * 5.0, 2.0, z * 5.0);
      const base = 0.028 + n * 0.035 + speck * 0.012;
      colors[i * 3] = base * 0.92;
      colors[i * 3 + 1] = base * 1.0;
      colors[i * 3 + 2] = base * 1.02;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, [size, segments, center[0], center[1]]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.96} metalness={0} envMapIntensity={0.25} />
    </mesh>
  );
};

// ===========================================================================
// Polymetallic manganese nodules (displaced botryoidal geometry + live cyan veins)
// ===========================================================================
const noduleGeoCache = new Map<string, THREE.BufferGeometry>();

export function getNoduleGeometry(seed: number, detail = 14): THREE.BufferGeometry {
  const key = `${seed}:${detail}`;
  const hit = noduleGeoCache.get(key);
  if (hit) return hit;
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-4);
  const rnd = mulberry32(seed * 97 + 13);
  const sx = 0.95 + rnd() * 0.35;
  const sy = 0.62 + rnd() * 0.18;
  const sz = 0.8 + rnd() * 0.3;
  const o = rnd() * 100;
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const lump = fbm3(v.x * 1.4 + o, v.y * 1.4, v.z * 1.4 - o, 3) - 0.5;
    const botry = noise3(v.x * 7.5 + o, v.y * 7.5, v.z * 7.5) - 0.5;
    const grain = noise3(v.x * 22 + o, v.y * 22, v.z * 22) - 0.5;
    const r = 1 + lump * 0.55 + botry * 0.11 + grain * 0.025;
    let x = v.x * r * sx;
    let y = v.y * r * sy;
    const z = v.z * r * sz;
    if (y < -0.28) y = -0.28 + (y + 0.28) * 0.35; // flattened sediment-facing underside
    x += 0.04 * Math.sin(v.y * 3 + o);
    pos.setXYZ(i, x, y, z);
    const tone = 0.03 + (botry + 0.5) * 0.035 + (grain + 0.5) * 0.015;
    const rust = Math.max(0, -v.y) * 0.02;
    colors[i * 3] = tone + rust * 1.4;
    colors[i * 3 + 1] = tone * 0.92 + rust * 0.7;
    colors[i * 3 + 2] = tone * 0.86;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  noduleGeoCache.set(key, g);
  return g;
}

export interface NoduleUniforms {
  uCharge: { value: number };
  uTime: { value: number };
  uSeed: { value: number };
  uVeinColor: { value: THREE.Color };
  uWave: { value: number };
  uPatch: { value: number };
  uVeinScale: { value: number };
}

/** MeshStandardMaterial with injected crawling cyan electric veins. */
export function makeNoduleMaterial(): { material: THREE.MeshStandardMaterial; uniforms: NoduleUniforms } {
  const uniforms: NoduleUniforms = {
    uCharge: { value: 0 },
    uTime: { value: 0 },
    uSeed: { value: 0 },
    uVeinColor: { value: new THREE.Color(ABYSS.cyan).multiplyScalar(2.2) },
    uWave: { value: 1e4 },
    uPatch: { value: 0 },
    uVeinScale: { value: 1 },
  };
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.78,
    roughness: 0.42,
    envMapIntensity: 0.9,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vObjPos;
         varying vec3 vInstPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vObjPos = position;
         vInstPos = vec3(0.0);
         #ifdef USE_INSTANCING
           vInstPos = instanceMatrix[3].xyz;
         #endif`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uCharge;
         uniform float uTime;
         uniform float uSeed;
         uniform vec3 uVeinColor;
         uniform float uWave;
         uniform float uPatch;
         uniform float uVeinScale;
         varying vec3 vObjPos;
         varying vec3 vInstPos;
         ${GLSL_NOISE}`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         {
           float iSeed = uSeed + vInstPos.x * 1.37 + vInstPos.z * 2.11;
           vec3 vp = vObjPos * uVeinScale;
           float n1 = vnoise(vp * 3.4 + vec3(iSeed));
           float n1b = vnoise(vp * 6.8 + vec3(iSeed * 0.5 + 3.0));
           float ridge = 1.0 - abs(n1 * 2.0 - 1.0);
           float ridgeB = 1.0 - abs(n1b * 2.0 - 1.0);
           float vein = smoothstep(0.935, 0.992, ridge) + 0.45 * smoothstep(0.955, 0.995, ridgeB);
           float n2 = vnoise(vp * 5.0 + vec3(uTime * 0.9, iSeed, -uTime * 0.7));
           float crawl = smoothstep(0.48, 0.82, n2);
           float flick = 0.55 + 0.45 * sin(uTime * 27.0 + n2 * 14.0 + iSeed);
           float d = length(vInstPos.xz);
           float wave = 1.0 - smoothstep(uWave - 6.0, uWave, d);
           float patchOn = mix(1.0, step(0.55, hash31(floor(vInstPos * 0.5) + vec3(iSeed * 0.01))), uPatch);
           float glow = vein * (0.06 + crawl * 2.4) * flick * uCharge * wave * patchOn;
           totalEmissiveRadiance += uVeinColor * glow;
           totalEmissiveRadiance += uVeinColor * 0.012 * uCharge * wave * patchOn * crawl;
         }`
      );
  };
  material.customProgramCacheKey = () => 'storytold-nodule-veins-v1';
  return { material, uniforms };
}

export const HeroNodule: React.FC<{
  seed: number;
  position: V3;
  rotation?: V3;
  scale?: number | V3;
  charge: number;
  time: number;
  detail?: number;
}> = ({ seed, position, rotation = [0, 0, 0], scale = 1, charge, time, detail = 18 }) => {
  const geometry = useMemo(() => getNoduleGeometry(seed, detail), [seed, detail]);
  const { material, uniforms } = useMemo(() => makeNoduleMaterial(), []);
  useLayoutEffect(() => {
    uniforms.uCharge.value = charge;
    uniforms.uTime.value = time;
    uniforms.uSeed.value = seed * 3.7;
  });
  useEffect(() => () => material.dispose(), [material]);
  const s: V3 = typeof scale === 'number' ? [scale, scale, scale] : scale;
  return (
    <mesh
      geometry={geometry}
      material={material}
      position={position}
      rotation={rotation}
      scale={s}
      castShadow
    />
  );
};

/** Instanced field of half-buried nodules scattered across the seabed. */
export const NoduleField: React.FC<{
  count?: number;
  radius?: number;
  innerRadius?: number;
  center?: [number, number];
  scaleRange?: [number, number];
  charge: number;
  time: number;
  waveRadius?: number;
  patchy?: number;
  seed?: number;
  variants?: number;
}> = ({
  count = 900,
  radius = 40,
  innerRadius = 0,
  center = [0, 0],
  scaleRange = [0.35, 1.0],
  charge,
  time,
  waveRadius = 1e4,
  patchy = 0.6,
  seed = 5,
  variants = 4,
}) => {
  const groups = useMemo(() => {
    const rnd = mulberry32(seed);
    const out: { geo: THREE.BufferGeometry; matrices: THREE.Matrix4[] }[] = [];
    for (let v = 0; v < variants; v++) {
      out.push({ geo: getNoduleGeometry(100 + v * 17, 8), matrices: [] });
    }
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 6) {
      guard++;
      const a = rnd() * Math.PI * 2;
      const rr = Math.sqrt(rnd()) * radius;
      if (rr < innerRadius) continue;
      const x = center[0] + Math.cos(a) * rr;
      const z = center[1] + Math.sin(a) * rr;
      // clustered coverage like real CCZ nodule pavements
      const density = fbm3(x * 0.09, 4.4, z * 0.09, 2);
      if (rnd() > 0.25 + density * 1.1) continue;
      const s = scaleRange[0] + (scaleRange[1] - scaleRange[0]) * Math.pow(rnd(), 1.6);
      e.set((rnd() - 0.5) * 0.4, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.4);
      q.setFromEuler(e);
      const y = seabedHeight(x, z) + s * 0.12;
      m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s, s));
      out[placed % variants].matrices.push(m.clone());
      placed++;
    }
    return out;
  }, [count, radius, innerRadius, center[0], center[1], scaleRange[0], scaleRange[1], seed, variants]);

  const { material, uniforms } = useMemo(() => makeNoduleMaterial(), []);
  useLayoutEffect(() => {
    uniforms.uCharge.value = charge;
    uniforms.uTime.value = time;
    uniforms.uWave.value = waveRadius;
    uniforms.uPatch.value = patchy;
  });
  useEffect(() => () => material.dispose(), [material]);

  return (
    <group>
      {groups.map((g, gi) => (
        <InstancedNodules key={gi} geometry={g.geo} matrices={g.matrices} material={material} />
      ))}
    </group>
  );
};

const InstancedNodules: React.FC<{
  geometry: THREE.BufferGeometry;
  matrices: THREE.Matrix4[];
  material: THREE.Material;
}> = ({ geometry, matrices, material }) => {
  const mesh = useMemo(() => {
    const im = new THREE.InstancedMesh(geometry, material, Math.max(1, matrices.length));
    matrices.forEach((m, i) => im.setMatrixAt(i, m));
    im.count = matrices.length;
    im.instanceMatrix.needsUpdate = true;
    im.frustumCulled = false;
    return im;
  }, [geometry, matrices, material]);
  useEffect(() => () => {
    mesh.dispose();
  }, [mesh]);
  return <primitive object={mesh} />;
};

// ===========================================================================
// Electric micro-lightning arcs (regenerated every few frames, seeded)
// ===========================================================================
function midpointBolt(
  a: THREE.Vector3,
  b: THREE.Vector3,
  rnd: () => number,
  depth: number,
  jitter: number,
  bulge: THREE.Vector3
): THREE.Vector3[] {
  let pts = [a.clone(), b.clone()];
  let amp = a.distanceTo(b) * jitter;
  for (let d = 0; d < depth; d++) {
    const next: THREE.Vector3[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i];
      const q = pts[i + 1];
      const mid = p.clone().add(q).multiplyScalar(0.5);
      mid.x += (rnd() - 0.5) * amp;
      mid.y += (rnd() - 0.5) * amp;
      mid.z += (rnd() - 0.5) * amp;
      next.push(p, mid);
    }
    next.push(pts[pts.length - 1]);
    pts = next;
    amp *= 0.55;
  }
  const n = pts.length - 1;
  return pts.map((p, i) => p.clone().addScaledVector(bulge, Math.sin((Math.PI * i) / n)));
}

export const ElectricArc: React.FC<{
  from: V3;
  to: V3;
  bulge?: V3;
  frame: number;
  seed: number;
  intensity: number;
  radius?: number;
  jitter?: number;
  regenEvery?: number;
  color?: string;
  withLight?: boolean;
  lightPower?: number;
}> = ({
  from,
  to,
  bulge = [0, 0, 0],
  frame,
  seed,
  intensity,
  radius = 0.012,
  jitter = 0.32,
  regenEvery = 2,
  color = ABYSS.cyan,
  withLight = true,
  lightPower = 6,
}) => {
  const step = Math.floor(frame / Math.max(1, regenEvery));
  const rndFlicker = mulberry32(seed * 7919 + step * 31 + 1)();
  // Strobing: arcs are not continuously on — they crackle
  const strobe = rndFlicker > 0.22 ? 0.65 + 0.35 * rndFlicker : 0.08;
  const level = clamp01(intensity) * strobe;

  const geos = useMemo(() => {
    const rnd = mulberry32(seed * 1013 + step * 7 + 3);
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const bul = new THREE.Vector3(...bulge);
    const main = midpointBolt(a, b, rnd, 5, jitter, bul);
    const curves: THREE.Curve<THREE.Vector3>[] = [
      new THREE.CatmullRomCurve3(main, false, 'centripetal'),
    ];
    const branches = 1 + Math.floor(rnd() * 2);
    for (let i = 0; i < branches; i++) {
      const idx = 4 + Math.floor(rnd() * (main.length - 8));
      const start = main[idx];
      const dir = b.clone().sub(a);
      const len = dir.length() * (0.18 + rnd() * 0.22);
      const end = start
        .clone()
        .add(
          new THREE.Vector3(rnd() - 0.5, rnd() * 0.6 - 0.1, rnd() - 0.5)
            .normalize()
            .multiplyScalar(len)
        );
      const br = midpointBolt(start, end, rnd, 3, jitter * 1.2, new THREE.Vector3());
      curves.push(new THREE.CatmullRomCurve3(br, false, 'centripetal'));
    }
    return curves.map((c, ci) => ({
      core: new THREE.TubeGeometry(c, ci === 0 ? 72 : 24, radius * (ci === 0 ? 1 : 0.6), 5, false),
      glow: new THREE.TubeGeometry(c, ci === 0 ? 48 : 16, radius * (ci === 0 ? 4 : 2.5), 6, false),
      halo: new THREE.TubeGeometry(c, ci === 0 ? 32 : 12, radius * (ci === 0 ? 11 : 6), 6, false),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed, step, from.join(','), to.join(','), bulge.join(','), jitter, radius]);

  useEffect(
    () => () => {
      geos.forEach((g) => {
        g.core.dispose();
        g.glow.dispose();
        g.halo.dispose();
      });
    },
    [geos]
  );

  const mid: V3 = [
    (from[0] + to[0]) / 2 + bulge[0],
    (from[1] + to[1]) / 2 + bulge[1],
    (from[2] + to[2]) / 2 + bulge[2],
  ];

  return (
    <group>
      {withLight ? (
        <pointLight
          position={mid}
          color={color}
          intensity={lightPower * level}
          distance={radius * 420}
          decay={1.6}
        />
      ) : null}
      {level > 0.002
        ? geos.map((g, i) => (
            <group key={i}>
              <mesh geometry={g.halo} renderOrder={30}>
                <meshBasicMaterial
                  color={color}
                  transparent
                  opacity={0.07 * level}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                  toneMapped={false}
                />
              </mesh>
              <mesh geometry={g.glow} renderOrder={31}>
                <meshBasicMaterial
                  color={color}
                  transparent
                  opacity={0.32 * level}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                  toneMapped={false}
                />
              </mesh>
              <mesh geometry={g.core} renderOrder={32}>
                <meshBasicMaterial
                  color={ABYSS.cyanHot}
                  transparent
                  opacity={Math.min(1, 1.15 * level)}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                  toneMapped={false}
                />
              </mesh>
            </group>
          ))
        : null}
    </group>
  );
};

// ===========================================================================
// Benthic research lander dome (translucent fresnel glass + instrument core)
// ===========================================================================
const fresnelVertex = /* glsl */ `
  varying vec3 vN;
  varying vec3 vView;
  varying vec3 vPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
    vView = normalize(cameraPosition - wp.xyz);
    vPos = position;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const ResearchDome: React.FC<{ time: number; pulse: number; position?: V3; scale?: number }> = ({
  time,
  pulse,
  position = [0, 0, 0],
  scale = 1,
}) => {
  const glassMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uPulse: { value: 0 },
          uColor: { value: new THREE.Color(ABYSS.cyan) },
        },
        vertexShader: fresnelVertex,
        fragmentShader: /* glsl */ `
          uniform float uTime, uPulse;
          uniform vec3 uColor;
          varying vec3 vN;
          varying vec3 vView;
          varying vec3 vPos;
          void main() {
            float f = 1.0 - abs(dot(normalize(vN), normalize(vView)));
            float rim = pow(f, 2.6);
            float lat = abs(sin(vPos.y * 9.0));
            float lon = abs(sin(atan(vPos.z, vPos.x) * 8.0));
            float grid = smoothstep(0.985, 1.0, lat) + smoothstep(0.985, 1.0, lon);
            float scan = smoothstep(0.04, 0.0, abs(fract(vPos.y * 0.6 - uTime * 0.35) - 0.5) - 0.46);
            float a = 0.012 + rim * 0.55 + grid * 0.10 + scan * 0.16 * (0.4 + uPulse);
            gl_FragColor = vec4(uColor * (1.0 + uPulse * 0.35), a);
          }
        `,
      }),
    []
  );
  useLayoutEffect(() => {
    glassMat.uniforms.uTime.value = time;
    glassMat.uniforms.uPulse.value = pulse;
  });
  useEffect(() => () => glassMat.dispose(), [glassMat]);

  const legs = [0, 1, 2, 3].map((i) => (i / 4) * Math.PI * 2 + Math.PI / 4);
  const blink = 0.5 + 0.5 * Math.sin(time * 5.2);

  return (
    <group position={position} scale={[scale, scale, scale]}>
      {/* Glass hemisphere */}
      <mesh material={glassMat} position={[0, 0.9, 0]} renderOrder={12}>
        <sphereGeometry args={[2.2, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      {/* Titanium base ring */}
      <mesh position={[0, 0.9, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.22, 0.09, 16, 96]} />
        <meshStandardMaterial color="#1A2328" metalness={0.9} roughness={0.32} envMapIntensity={1.4} />
      </mesh>
      {/* Glowing light strip */}
      <mesh position={[0, 0.78, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.18, 0.025, 8, 128]} />
        <meshBasicMaterial color={ABYSS.cyan} toneMapped={false} transparent opacity={0.65 + 0.35 * pulse} />
      </mesh>
      {/* Lander frame legs */}
      {legs.map((a, i) => (
        <group key={i}>
          <mesh
            position={[Math.cos(a) * 2.35, 0.42, Math.sin(a) * 2.35]}
            rotation={[Math.sin(a) * 0.22, 0, -Math.cos(a) * 0.22]}
          >
            <cylinderGeometry args={[0.06, 0.08, 1.05, 12]} />
            <meshStandardMaterial color="#20292E" metalness={0.85} roughness={0.4} envMapIntensity={1.2} />
          </mesh>
          <mesh position={[Math.cos(a) * 2.55, 0.0, Math.sin(a) * 2.55]}>
            <cylinderGeometry args={[0.26, 0.3, 0.06, 20]} />
            <meshStandardMaterial color="#1A1F22" metalness={0.7} roughness={0.6} />
          </mesh>
        </group>
      ))}
      {/* Instrument core: incubation chambers + O2 optode */}
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2;
        return (
          <group key={`ch-${i}`} position={[Math.cos(a) * 0.95, 0.95, Math.sin(a) * 0.95]}>
            <mesh>
              <cylinderGeometry args={[0.32, 0.32, 0.9, 32]} />
              <meshStandardMaterial
                color="#0E1A1F"
                metalness={0.6}
                roughness={0.25}
                envMapIntensity={1.6}
                transparent
                opacity={0.92}
              />
            </mesh>
            <mesh position={[0, 0.5, 0]}>
              <cylinderGeometry args={[0.34, 0.34, 0.08, 32]} />
              <meshStandardMaterial color="#2A363C" metalness={0.9} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0.0, 0.33]}>
              <boxGeometry args={[0.12, 0.5, 0.02]} />
              <meshBasicMaterial color={ABYSS.cyan} toneMapped={false} transparent opacity={0.4 + 0.6 * pulse} />
            </mesh>
          </group>
        );
      })}
      <mesh position={[0, 1.4, 0]}>
        <cylinderGeometry args={[0.12, 0.12, 1.6, 16]} />
        <meshStandardMaterial color="#283238" metalness={0.9} roughness={0.25} />
      </mesh>
      <mesh position={[0, 2.25, 0]}>
        <sphereGeometry args={[0.13, 24, 16]} />
        <meshBasicMaterial color={ABYSS.cyanHot} toneMapped={false} transparent opacity={0.35 + 0.65 * blink} />
      </mesh>
      <pointLight position={[0, 1.4, 0]} color={ABYSS.cyan} intensity={6 + 14 * pulse} distance={9} decay={1.5} />
    </group>
  );
};

// ===========================================================================
// Holographic oxygen-level waveform ribbons (spiking upward)
// ===========================================================================
export const HoloWaveRibbon: React.FC<{
  time: number;
  spike: number;
  position?: V3;
  rotationY?: number;
  width?: number;
  height?: number;
  seed?: number;
  opacity?: number;
}> = ({ time, spike, position = [0, 0, 0], rotationY = 0, width = 8, height = 3, seed = 1, opacity = 1 }) => {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(width, 1, 220, 1);
    g.translate(0, 0.5, 0);
    return g;
  }, [width]);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uSpike: { value: 0 },
          uHeight: { value: 3 },
          uWidth: { value: 8 },
          uSeed: { value: 1 },
          uOpacity: { value: 1 },
          uColor: { value: new THREE.Color(ABYSS.cyan) },
        },
        vertexShader: /* glsl */ `
          uniform float uTime, uSpike, uHeight, uWidth, uSeed;
          varying vec2 vUv;
          varying float vH;
          ${GLSL_NOISE}
          float wave(float x) {
            float base = 0.16 + 0.07 * sin(x * 3.1 + uTime * 2.4 + uSeed) + 0.05 * sin(x * 7.3 - uTime * 3.7);
            base += 0.08 * (vnoise(vec3(x * 2.2, uTime * 0.8, uSeed)) - 0.5);
            float c1 = exp(-pow((x - 0.62) * 7.0, 2.0));
            float c2 = exp(-pow((x - 0.38) * 11.0, 2.0)) * 0.7;
            float c3 = exp(-pow((x - 0.8) * 14.0, 2.0)) * 0.55;
            float jag = 0.85 + 0.15 * sin(x * 90.0 + uTime * 12.0);
            return base + uSpike * (c1 + c2 + c3) * jag;
          }
          void main() {
            vUv = uv;
            float x = uv.x;
            float h = wave(x) * uHeight;
            vec3 p = position;
            p.y = uv.y * h;
            vH = h;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          uniform float uOpacity, uTime;
          varying vec2 vUv;
          varying float vH;
          void main() {
            float edge = smoothstep(0.93, 1.0, vUv.y);
            float body = pow(vUv.y, 2.2) * 0.32;
            float lines = smoothstep(0.92, 1.0, abs(sin(vUv.x * 160.0))) * 0.12 * vUv.y;
            float side = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x);
            float a = (body + edge * 1.25 + lines) * side * uOpacity;
            vec3 col = mix(uColor, vec3(0.85, 1.0, 1.0), edge * 0.6);
            gl_FragColor = vec4(col, a);
          }
        `,
      }),
    []
  );
  useLayoutEffect(() => {
    const u = material.uniforms;
    u.uTime.value = time;
    u.uSpike.value = spike;
    u.uHeight.value = height;
    u.uWidth.value = width;
    u.uSeed.value = seed;
    u.uOpacity.value = opacity;
  });
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh
      geometry={geometry}
      material={material}
      position={position}
      rotation={[0, rotationY, 0]}
      frustumCulled={false}
      renderOrder={14}
    />
  );
};

// ===========================================================================
// Star field
// ===========================================================================
export const StarField: React.FC<{ time: number; count?: number; radius?: number; opacity?: number; seed?: number }> = ({
  time,
  count = 4200,
  radius = 260,
  opacity = 1,
  seed = 77,
}) => {
  const geometry = useMemo(() => {
    const rnd = mulberry32(seed);
    const pos = new Float32Array(count * 3);
    const rand = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const u = rnd() * 2 - 1;
      const th = rnd() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const r = radius * (0.85 + rnd() * 0.15);
      pos[i * 3] = Math.cos(th) * s * r;
      pos[i * 3 + 1] = u * r;
      pos[i * 3 + 2] = Math.sin(th) * s * r;
      rand[i * 2] = rnd();
      rand[i * 2 + 1] = rnd();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aRand', new THREE.BufferAttribute(rand, 2));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    return g;
  }, [count, radius, seed]);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 } },
        vertexShader: /* glsl */ `
          attribute vec2 aRand;
          uniform float uTime;
          varying float vTw;
          varying float vTint;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            float big = pow(aRand.x, 9.0);
            gl_PointSize = 2.0 + big * 6.5;
            vTw = 0.55 + 0.45 * sin(uTime * (0.8 + aRand.y * 2.5) + aRand.x * 60.0);
            vTint = aRand.y;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uOpacity;
          varying float vTw;
          varying float vTint;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            float a = smoothstep(0.5, 0.0, d);
            vec3 col = mix(vec3(0.75, 0.88, 1.0), vec3(0.55, 0.95, 1.0), step(0.7, vTint));
            gl_FragColor = vec4(col, a * vTw * uOpacity);
          }
        `,
      }),
    []
  );
  useLayoutEffect(() => {
    material.uniforms.uTime.value = time;
    material.uniforms.uOpacity.value = opacity;
  });
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  if (opacity <= 0.001) return null;
  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={1} />;
};

// ===========================================================================
// Icy ocean moon (Europa-inspired): cracked ice shell + pulsing cyan subsurface ocean
// ===========================================================================
export const IceMoon: React.FC<{
  time: number;
  radius?: number;
  position?: V3;
  rotationY?: number;
  sunDir?: V3;
  glow?: number;
  opacity?: number;
  brightness?: number;
}> = ({
  time,
  radius = 4,
  position = [0, 0, 0],
  rotationY = 0,
  sunDir = [-0.6, 0.35, 0.7],
  glow = 1,
  opacity = 1,
  brightness = 1,
}) => {
  const surfaceMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        uniforms: {
          uTime: { value: 0 },
          uSun: { value: new THREE.Vector3(-0.6, 0.35, 0.7).normalize() },
          uGlow: { value: 1 },
          uOpacity: { value: 1 },
          uBright: { value: 1 },
          uCyan: { value: new THREE.Color(ABYSS.cyan) },
        },
        vertexShader: /* glsl */ `
          varying vec3 vObj;
          varying vec3 vN;
          varying vec3 vView;
          void main() {
            vObj = normalize(position);
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vN = normalize(mat3(modelMatrix) * normal);
            vView = normalize(cameraPosition - wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime, uGlow, uOpacity, uBright;
          uniform vec3 uSun, uCyan;
          varying vec3 vObj;
          varying vec3 vN;
          varying vec3 vView;
          ${GLSL_NOISE}
          float lineae(vec3 p, float scale, float seed) {
            float n = fbm3(p * scale + vec3(seed));
            return 1.0 - smoothstep(0.0, 0.016, abs(n - 0.5));
          }
          void main() {
            vec3 p = vObj;
            float base = fbm3(p * 2.2);
            float mott = fbm3(p * 9.0 + 4.0);
            vec3 ice = mix(vec3(0.70, 0.76, 0.80), vec3(0.93, 0.96, 1.0), base);
            ice = mix(ice, vec3(0.58, 0.64, 0.70), smoothstep(0.55, 0.8, mott) * 0.45);
            float cr1 = lineae(p, 1.6, 1.0);
            float cr2 = lineae(p, 3.2, 7.0) * 0.8;
            float cr3 = lineae(p, 6.5, 13.0) * 0.3;
            float cracks = clamp(cr1 + cr2 + cr3, 0.0, 1.0);
            // chaos terrain patches
            float chaos = smoothstep(0.62, 0.75, fbm3(p * 3.0 + 20.0));
            vec3 n = normalize(vN);
            float diff = max(dot(n, normalize(uSun)), 0.0);
            float wrap = max((dot(n, normalize(uSun)) + 0.25) / 1.25, 0.0);
            vec3 col = ice * (0.05 + 1.05 * pow(wrap, 1.2));
            col = mix(col, col * vec3(0.72, 0.6, 0.55), cracks * 0.35 * diff);
            // subsurface ocean pulse travelling across the moon
            float pulse = 0.5 + 0.5 * sin(uTime * 1.6 - (p.y * 4.0 + p.x * 2.0));
            float beneath = fbm3(p * 4.0 + vec3(0.0, uTime * 0.05, 0.0));
            float sub = cracks * (0.35 + 0.75 * pulse) + chaos * 0.12 * pulse + beneath * 0.05;
            float night = 1.0 - smoothstep(-0.1, 0.35, dot(n, normalize(uSun)));
            col += uCyan * sub * uGlow * (0.4 + 1.0 * night);
            float f = 1.0 - max(dot(n, normalize(vView)), 0.0);
            col += uCyan * pow(f, 3.0) * 0.35 * uGlow;
            gl_FragColor = vec4(col * uBright, uOpacity);
          }
        `,
      }),
    []
  );
  const haloMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uColor: { value: new THREE.Color(ABYSS.cyan) }, uGlow: { value: 1 }, uTime: { value: 0 } },
        vertexShader: fresnelVertex,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          uniform float uGlow, uTime;
          varying vec3 vN;
          varying vec3 vView;
          void main() {
            float f = max(dot(normalize(vN), normalize(vView)), 0.0);
            float a = pow(f, 3.2) * 0.9 * uGlow * (0.85 + 0.15 * sin(uTime * 1.6));
            gl_FragColor = vec4(uColor, a);
          }
        `,
      }),
    []
  );
  useLayoutEffect(() => {
    surfaceMat.uniforms.uTime.value = time;
    (surfaceMat.uniforms.uSun.value as THREE.Vector3).set(...sunDir).normalize();
    surfaceMat.uniforms.uGlow.value = glow;
    surfaceMat.uniforms.uOpacity.value = opacity;
    surfaceMat.uniforms.uBright.value = brightness;
    haloMat.uniforms.uGlow.value = glow * opacity * (0.4 + 0.6 * brightness);
    haloMat.uniforms.uTime.value = time;
  });
  useEffect(() => () => surfaceMat.dispose(), [surfaceMat]);
  useEffect(() => () => haloMat.dispose(), [haloMat]);

  return (
    <group position={position}>
      <mesh material={surfaceMat} rotation={[0.18, rotationY, 0.08]}>
        <sphereGeometry args={[radius, 160, 120]} />
      </mesh>
      <mesh material={haloMat} renderOrder={6}>
        <sphereGeometry args={[radius * 1.16, 96, 64]} />
      </mesh>
    </group>
  );
};

// ===========================================================================
// Banded gas giant (dim backdrop planet)
// ===========================================================================
export const GasGiant: React.FC<{ time: number; radius?: number; position?: V3; sunDir?: V3; opacity?: number }> = ({
  time,
  radius = 40,
  position = [0, 0, -120],
  sunDir = [-0.6, 0.35, 0.7],
  opacity = 1,
}) => {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        uniforms: {
          uTime: { value: 0 },
          uSun: { value: new THREE.Vector3(-0.6, 0.35, 0.7).normalize() },
          uOpacity: { value: 1 },
        },
        vertexShader: /* glsl */ `
          varying vec3 vObj;
          varying vec3 vN;
          void main() {
            vObj = normalize(position);
            vN = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime, uOpacity;
          uniform vec3 uSun;
          varying vec3 vObj;
          varying vec3 vN;
          ${GLSL_NOISE}
          void main() {
            vec3 p = vObj;
            float turb = fbm3(vec3(p.x * 3.0 + uTime * 0.01, p.y * 18.0, p.z * 3.0)) - 0.5;
            float lat = p.y + turb * 0.06;
            float bands = 0.5 + 0.5 * sin(lat * 26.0) * 0.6 + 0.25 * sin(lat * 61.0);
            vec3 a = vec3(0.32, 0.27, 0.22);
            vec3 b = vec3(0.62, 0.52, 0.42);
            vec3 c = vec3(0.24, 0.30, 0.34);
            vec3 col = mix(a, b, bands);
            col = mix(col, c, smoothstep(0.55, 0.9, abs(p.y)));
            float l = max((dot(normalize(vN), normalize(uSun)) + 0.1) / 1.1, 0.0);
            col *= 0.04 + 0.85 * pow(l, 1.3);
            gl_FragColor = vec4(col, uOpacity);
          }
        `,
      }),
    []
  );
  useLayoutEffect(() => {
    mat.uniforms.uTime.value = time;
    (mat.uniforms.uSun.value as THREE.Vector3).set(...sunDir).normalize();
    mat.uniforms.uOpacity.value = opacity;
  });
  useEffect(() => () => mat.dispose(), [mat]);
  if (opacity <= 0.001) return null;
  return (
    <mesh material={mat} position={position} rotation={[0.05, 0, 0.12]}>
      <sphereGeometry args={[radius, 128, 96]} />
    </mesh>
  );
};
