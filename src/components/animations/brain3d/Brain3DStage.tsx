import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo } from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { BRAIN_CYAN, BRAIN_GOLD, VOID_BG } from './brainData';
import {
  FILAMENT_FRAG,
  FILAMENT_VERT,
  GLOW_POINTS_FRAG,
  GLOW_POINTS_VERT,
  hexToVec3,
} from './shaders';

export type Vec3 = [number, number, number];

export interface CameraState {
  position: Vec3;
  target: Vec3;
  fov: number;
  /** Camera roll in radians */
  roll?: number;
}

interface StageCtx {
  /** Pixels per world unit at distance 1 (for perspective-correct point sizes) */
  pxScale: number;
  time: number;
}

const Brain3DContext = createContext<StageCtx>({ pxScale: 1000, time: 0 });
export const useStage = () => useContext(Brain3DContext);

// ---------------------------------------------------------------------------
// Easing / camera helpers (pure functions of the frame => deterministic renders)
// ---------------------------------------------------------------------------
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const easeInOutCubic = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
export const easeInOutSine = (t: number) => -(Math.cos(Math.PI * clamp01(t)) - 1) / 2;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const range = (v: number, a: number, b: number) => clamp01((v - a) / (b - a));

/** Spherical orbit position around a target (azimuth 0 = looking from the front, +z) */
export function orbit(target: Vec3, radius: number, azimuth: number, elevation: number): Vec3 {
  return [
    target[0] + radius * Math.cos(elevation) * Math.sin(azimuth),
    target[1] + radius * Math.sin(elevation),
    target[2] + radius * Math.cos(elevation) * Math.cos(azimuth),
  ];
}

const CameraRig: React.FC<CameraState> = ({ position, target, fov, roll = 0 }) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  useLayoutEffect(() => {
    camera.position.set(position[0], position[1], position[2]);
    camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    camera.lookAt(target[0], target[1], target[2]);
    camera.fov = fov;
    camera.near = 0.01;
    camera.far = 400;
    camera.updateProjectionMatrix();
  });
  return null;
};

// ---------------------------------------------------------------------------
// Stage: pitch-black cosmic void + ThreeCanvas + nebula/vignette grade overlays
// ---------------------------------------------------------------------------
export const Brain3DStage: React.FC<{
  camera: CameraState;
  children: React.ReactNode;
  /** 0..1 strength of the faint cyan/gold nebula haze */
  nebula?: number;
  /** Optional full-frame color wash (e.g. crimson pulse) as [hex, opacity] */
  wash?: [string, number];
  /** Void background color (default brain3d deep-space navy) */
  bg?: string;
  /** Nebula haze tints as "r,g,b" strings: [upper-left, lower-right, core] (defaults = brain3d cyan/gold/navy) */
  hazeColors?: [string, string, string];
}> = ({ camera, children, nebula = 0.5, wash, bg = VOID_BG, hazeColors = ['56,189,248', '251,191,36', '30,58,138'] }) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const pxScale = height / (2 * Math.tan((camera.fov * Math.PI) / 360));
  const ctx = useMemo(() => ({ pxScale, time: frame / fps }), [pxScale, frame, fps]);

  return (
    <AbsoluteFill style={{ backgroundColor: bg }}>
      <ThreeCanvas
        width={width}
        height={height}
        flat
        gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
        camera={{ fov: camera.fov, near: 0.01, far: 400, position: camera.position }}
      >
        <color attach="background" args={[bg]} />
        <CameraRig {...camera} />
        <Brain3DContext.Provider value={ctx}>{children}</Brain3DContext.Provider>
      </ThreeCanvas>

      {/* Faint volumetric nebula haze (screen-blended so it only ever adds light) */}
      <AbsoluteFill
        style={{
          mixBlendMode: 'screen',
          opacity: nebula,
          background: [
            `radial-gradient(ellipse 70% 38% at 30% 22%, rgba(${hazeColors[0]},0.10) 0%, rgba(${hazeColors[0]},0) 70%)`,
            `radial-gradient(ellipse 60% 34% at 76% 70%, rgba(${hazeColors[1]},0.07) 0%, rgba(${hazeColors[1]},0) 70%)`,
            `radial-gradient(ellipse 90% 50% at 50% 42%, rgba(${hazeColors[2]},0.16) 0%, rgba(3,6,14,0) 75%)`,
          ].join(','),
          pointerEvents: 'none',
        }}
      />
      {wash && wash[1] > 0.001 ? (
        <AbsoluteFill
          style={{
            mixBlendMode: 'screen',
            opacity: wash[1],
            background: `radial-gradient(ellipse 85% 60% at 50% 42%, ${wash[0]} 0%, rgba(0,0,0,0) 78%)`,
            pointerEvents: 'none',
          }}
        />
      ) : null}
      {/* Cinematic lens vignette */}
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(ellipse 78% 62% at 50% 44%, rgba(3,6,14,0) 52%, rgba(3,6,14,0.55) 82%, rgba(1,2,6,0.92) 100%)',
          pointerEvents: 'none',
        }}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// GlowPoints: additive luminous particle cloud driven by GLOW_POINTS shaders
// ---------------------------------------------------------------------------
export interface GlowPointsUniforms {
  size?: number;
  base?: number;
  goldMix?: number;
  waveZ?: number;
  waveWidth?: number;
  waveAmp?: number;
  hotPos?: Vec3;
  hotRadius?: number;
  hotAmp?: number;
  rippleCenter?: Vec3;
  rippleR?: number;
  rippleWidth?: number;
  rippleAmp?: number;
  focus?: number;
  dof?: number;
  opacity?: number;
  twinkle?: number;
  flicker?: number;
  drift?: number;
  regionGain?: [number, number, number, number];
  cyan?: string;
  gold?: string;
  tint?: Vec3;
}

export const GlowPoints: React.FC<{
  positions: Float32Array;
  rand: Float32Array;
  region?: Float32Array;
  uniforms: GlowPointsUniforms;
  position?: Vec3;
  rotation?: Vec3;
  scale?: number;
}> = ({ positions, rand, region, uniforms: u, position = [0, 0, 0], rotation = [0, 0, 0], scale = 1 }) => {
  const { pxScale, time } = useStage();

  const obj = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 1));
    geo.setAttribute(
      'aRegion',
      new THREE.BufferAttribute(region ?? new Float32Array(rand.length), 1)
    );
    const mat = new THREE.ShaderMaterial({
      vertexShader: GLOW_POINTS_VERT,
      fragmentShader: GLOW_POINTS_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uSize: { value: 0.012 },
        uScale: { value: 1000 },
        uBase: { value: 1 },
        uGoldMix: { value: 0 },
        uWaveZ: { value: 99 },
        uWaveWidth: { value: 0.2 },
        uWaveAmp: { value: 0 },
        uHotPos: { value: new THREE.Vector3() },
        uHotRadius: { value: 0.2 },
        uHotAmp: { value: 0 },
        uRippleCenter: { value: new THREE.Vector3() },
        uRippleR: { value: 0 },
        uRippleWidth: { value: 0.1 },
        uRippleAmp: { value: 0 },
        uFocus: { value: 3 },
        uDof: { value: 0 },
        uOpacity: { value: 1 },
        uTwinkle: { value: 0.35 },
        uFlicker: { value: 1 },
        uDrift: { value: 0.004 },
        uRegionGain: { value: new THREE.Vector4(1, 1, 1, 1) },
        uCyan: { value: new THREE.Vector3(...hexToVec3(BRAIN_CYAN)) },
        uGold: { value: new THREE.Vector3(...hexToVec3(BRAIN_GOLD)) },
        uTint: { value: new THREE.Vector3(1, 1, 1) },
      },
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    return pts;
  }, [positions, rand, region]);

  useEffect(
    () => () => {
      obj.geometry.dispose();
      (obj.material as THREE.Material).dispose();
    },
    [obj]
  );

  const un = (obj.material as THREE.ShaderMaterial).uniforms;
  un.uTime.value = time;
  un.uScale.value = pxScale;
  un.uSize.value = u.size ?? 0.012;
  un.uBase.value = u.base ?? 1;
  un.uGoldMix.value = u.goldMix ?? 0;
  un.uWaveZ.value = u.waveZ ?? 99;
  un.uWaveWidth.value = u.waveWidth ?? 0.2;
  un.uWaveAmp.value = u.waveAmp ?? 0;
  (un.uHotPos.value as THREE.Vector3).set(...(u.hotPos ?? [0, 0, 0]));
  un.uHotRadius.value = u.hotRadius ?? 0.2;
  un.uHotAmp.value = u.hotAmp ?? 0;
  (un.uRippleCenter.value as THREE.Vector3).set(...(u.rippleCenter ?? [0, 0, 0]));
  un.uRippleR.value = u.rippleR ?? 0;
  un.uRippleWidth.value = u.rippleWidth ?? 0.1;
  un.uRippleAmp.value = u.rippleAmp ?? 0;
  un.uFocus.value = u.focus ?? 3;
  un.uDof.value = u.dof ?? 0;
  un.uOpacity.value = u.opacity ?? 1;
  un.uTwinkle.value = u.twinkle ?? 0.35;
  un.uFlicker.value = u.flicker ?? 1;
  un.uDrift.value = u.drift ?? 0.004;
  (un.uRegionGain.value as THREE.Vector4).set(...(u.regionGain ?? [1, 1, 1, 1]));
  (un.uCyan.value as THREE.Vector3).set(...hexToVec3(u.cyan ?? BRAIN_CYAN));
  (un.uGold.value as THREE.Vector3).set(...hexToVec3(u.gold ?? BRAIN_GOLD));
  (un.uTint.value as THREE.Vector3).set(...(u.tint ?? [1, 1, 1]));

  obj.position.set(...position);
  obj.rotation.set(...rotation);
  obj.scale.setScalar(scale);

  return <primitive object={obj} />;
};

// ---------------------------------------------------------------------------
// Filaments: synaptic web line segments with travelling sparks & ripples
// ---------------------------------------------------------------------------
export interface FilamentUniforms {
  ignite?: number;
  pulseSpeed?: number;
  burst?: number;
  baseGlow?: number;
  opacity?: number;
  rippleCenter?: Vec3;
  rippleR?: number;
  rippleWidth?: number;
  rippleAmp?: number;
  goldBias?: number;
  focus?: number;
  dof?: number;
  /** Optional palette override (defaults: brain3d cyan / gold) */
  cyan?: string;
  gold?: string;
}

export const Filaments: React.FC<{
  positions: Float32Array;
  t: Float32Array;
  seed: Float32Array;
  uniforms: FilamentUniforms;
  rotation?: Vec3;
}> = ({ positions, t, seed, uniforms: u, rotation = [0, 0, 0] }) => {
  const { time } = useStage();
  const obj = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aT', new THREE.BufferAttribute(t, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const mat = new THREE.ShaderMaterial({
      vertexShader: FILAMENT_VERT,
      fragmentShader: FILAMENT_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uIgnite: { value: 1 },
        uPulseSpeed: { value: 0.6 },
        uBurst: { value: 1 },
        uBaseGlow: { value: 0.18 },
        uOpacity: { value: 1 },
        uRippleCenter: { value: new THREE.Vector3() },
        uRippleR: { value: 0 },
        uRippleWidth: { value: 0.1 },
        uRippleAmp: { value: 0 },
        uGoldBias: { value: 0.45 },
        uCyan: { value: new THREE.Vector3(...hexToVec3(BRAIN_CYAN)) },
        uGold: { value: new THREE.Vector3(...hexToVec3(BRAIN_GOLD)) },
        uFocus: { value: 2 },
        uDof: { value: 0 },
      },
    });
    const lines = new THREE.LineSegments(geo, mat);
    lines.frustumCulled = false;
    return lines;
  }, [positions, t, seed]);

  useEffect(
    () => () => {
      obj.geometry.dispose();
      (obj.material as THREE.Material).dispose();
    },
    [obj]
  );

  const un = (obj.material as THREE.ShaderMaterial).uniforms;
  un.uTime.value = time;
  un.uIgnite.value = u.ignite ?? 1;
  un.uPulseSpeed.value = u.pulseSpeed ?? 0.6;
  un.uBurst.value = u.burst ?? 1;
  un.uBaseGlow.value = u.baseGlow ?? 0.18;
  un.uOpacity.value = u.opacity ?? 1;
  (un.uRippleCenter.value as THREE.Vector3).set(...(u.rippleCenter ?? [0, 0, 0]));
  un.uRippleR.value = u.rippleR ?? 0;
  un.uRippleWidth.value = u.rippleWidth ?? 0.1;
  un.uRippleAmp.value = u.rippleAmp ?? 0;
  un.uGoldBias.value = u.goldBias ?? 0.45;
  un.uFocus.value = u.focus ?? 2;
  un.uDof.value = u.dof ?? 0;
  (un.uCyan.value as THREE.Vector3).set(...hexToVec3(u.cyan ?? BRAIN_CYAN));
  (un.uGold.value as THREE.Vector3).set(...hexToVec3(u.gold ?? BRAIN_GOLD));
  obj.rotation.set(...rotation);

  return <primitive object={obj} />;
};

// ---------------------------------------------------------------------------
// GlowRibbon: luminous 3D tube (core + two halo shells = fake volumetric bloom)
// ---------------------------------------------------------------------------
export const GlowRibbon: React.FC<{
  points: Vec3[];
  color: string;
  radius?: number;
  opacity?: number;
  halo?: number;
}> = ({ points, color, radius = 0.006, opacity = 1, halo = 1 }) => {
  const meshes = useMemo(() => {
    const make = () => {
      const m = new THREE.Mesh(
        new THREE.BufferGeometry(),
        new THREE.MeshBasicMaterial({
          transparent: true,
          depthWrite: false,
          depthTest: false,
          blending: THREE.AdditiveBlending,
        })
      );
      m.frustumCulled = false;
      return m;
    };
    return [make(), make(), make()];
  }, []);

  useEffect(
    () => () => {
      meshes.forEach((m) => {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      });
    },
    [meshes]
  );

  const valid = points.length >= 2;
  const curve = useMemo(
    () => (valid ? new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))) : null),
    [points, valid]
  );

  const layers: [number, number][] = [
    [radius, opacity],
    [radius * 3.2, opacity * 0.2 * halo],
    [radius * 8, opacity * 0.07 * halo],
  ];
  const segs = Math.max(16, Math.min(600, points.length * 2));
  meshes.forEach((m, i) => {
    m.geometry.dispose();
    m.geometry = curve
      ? new THREE.TubeGeometry(curve, segs, layers[i][0], i === 0 ? 8 : 10, false)
      : new THREE.BufferGeometry();
    const mat = m.material as THREE.MeshBasicMaterial;
    mat.color.set(color);
    mat.opacity = layers[i][1];
    m.visible = Boolean(curve) && layers[i][1] > 0.001;
  });

  return (
    <>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </>
  );
};

/** Soft glowing orb (core sphere + additive halo point) */
export const GlowOrb: React.FC<{
  position: Vec3;
  color: string;
  radius: number;
  intensity?: number;
  /** Opacity of the solid core sphere (0..1) relative to intensity */
  coreOpacity?: number;
}> = ({ position, color, radius, intensity = 1, coreOpacity = 0.85 }) => {
  const { pxScale } = useStage();
  const obj = useMemo(() => {
    const group = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 16),
      new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const haloGeo = new THREE.BufferGeometry();
    haloGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0]), 3));
    haloGeo.setAttribute('aRand', new THREE.BufferAttribute(new Float32Array([0.5]), 1));
    haloGeo.setAttribute('aRegion', new THREE.BufferAttribute(new Float32Array([0]), 1));
    const halo = new THREE.Points(
      haloGeo,
      new THREE.ShaderMaterial({
        vertexShader: GLOW_POINTS_VERT,
        fragmentShader: GLOW_POINTS_FRAG,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        uniforms: THREE.UniformsUtils.clone({
          uTime: { value: 0 },
          uSize: { value: 0.1 },
          uScale: { value: 1000 },
          uBase: { value: 1 },
          uGoldMix: { value: 0 },
          uWaveZ: { value: 99 },
          uWaveWidth: { value: 0.2 },
          uWaveAmp: { value: 0 },
          uHotPos: { value: new THREE.Vector3() },
          uHotRadius: { value: 0.2 },
          uHotAmp: { value: 0 },
          uRippleCenter: { value: new THREE.Vector3() },
          uRippleR: { value: 0 },
          uRippleWidth: { value: 0.1 },
          uRippleAmp: { value: 0 },
          uFocus: { value: 3 },
          uDof: { value: 0 },
          uOpacity: { value: 1 },
          uTwinkle: { value: 0 },
          uFlicker: { value: 1 },
          uDrift: { value: 0 },
          uRegionGain: { value: new THREE.Vector4(1, 1, 1, 1) },
          uCyan: { value: new THREE.Vector3(1, 1, 1) },
          uGold: { value: new THREE.Vector3(1, 1, 1) },
          uTint: { value: new THREE.Vector3(1, 1, 1) },
        }),
      })
    );
    core.frustumCulled = false;
    halo.frustumCulled = false;
    group.add(core, halo);
    return { group, core, halo };
  }, []);

  useEffect(
    () => () => {
      obj.core.geometry.dispose();
      (obj.core.material as THREE.Material).dispose();
      obj.halo.geometry.dispose();
      (obj.halo.material as THREE.Material).dispose();
    },
    [obj]
  );

  const coreMat = obj.core.material as THREE.MeshBasicMaterial;
  coreMat.color.set(color);
  coreMat.opacity = Math.min(1, coreOpacity * intensity);
  obj.core.scale.setScalar(radius);
  const un = (obj.halo.material as THREE.ShaderMaterial).uniforms;
  const rgb = hexToVec3(color);
  (un.uCyan.value as THREE.Vector3).set(...rgb);
  (un.uGold.value as THREE.Vector3).set(...rgb);
  un.uScale.value = pxScale;
  // halo point size: aRand=0.5 => factor 1.0
  un.uSize.value = radius * 9;
  un.uOpacity.value = 0.55 * intensity;
  obj.group.position.set(...position);

  return <primitive object={obj.group} />;
};
