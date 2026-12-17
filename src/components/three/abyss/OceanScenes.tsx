/**
 * StoryTold v4.0 — "Dark Oxygen" Abyssal Bioluminescent 3D Cinema scene set.
 * Six fully procedural @remotion/three scenes (zero footage, zero photographic textures):
 *   ocean3d-hook-descent · ocean3d-sensor-anomaly · ocean3d-geobattery-macro
 *   ocean3d-electrolysis-split · ocean3d-dark-moon-twist · ocean3d-final-wonder
 */
import React, { useEffect, useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import {
  ABYSS,
  AbyssEnvironment,
  CameraRig,
  GlowSprite,
  V3,
  clamp01,
  easeInOutCubic,
  easeInOutSine,
  easeOutCubic,
  fbm3,
  lerp,
  lerpV3,
  makeColorLerp,
  mulberry32,
  noise3,
  smoothstep,
  GLSL_NOISE,
} from './core';

const GLSL_NOISE_REF = GLSL_NOISE;
import {
  BubbleField,
  ElectricArc,
  GasGiant,
  HeroNodule,
  HoloWaveRibbon,
  IceMoon,
  MarineSnow,
  NoduleField,
  ResearchDome,
  Seabed,
  StarField,
  makeNoduleMaterial,
  seabedHeight,
} from './elements';

export interface Ocean3DSceneProps {
  frame: number;
  fps: number;
  durationFrames: number;
  variant?: 'a' | 'b';
}

// ---------------------------------------------------------------------------
// Shared atmosphere
// ---------------------------------------------------------------------------
const AbyssAtmosphere: React.FC<{ color?: string; density?: number }> = ({
  color = ABYSS.void,
  density = 0.045,
}) => (
  <>
    <color attach="background" args={[color]} />
    <fogExp2 attach="fog" args={[color, density]} />
  </>
);

/** Pair of ROV floodlights rigidly mounted on the camera. */
const RovLights: React.FC<{ camPos: V3; target: V3; intensity?: number; spread?: number }> = ({
  camPos,
  target,
  intensity = 900,
  spread = 1.6,
}) => {
  const lights = useMemo(() => {
    const mk = () => {
      const l = new THREE.SpotLight('#D8ECF5', 0, 120, 0.62, 0.75, 1.55);
      return l;
    };
    return [mk(), mk()];
  }, []);
  useLayoutEffect(() => {
    const fwd = new THREE.Vector3(...target).sub(new THREE.Vector3(...camPos)).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    lights.forEach((l, i) => {
      const side = i === 0 ? -1 : 1;
      l.position.set(...camPos).addScaledVector(right, side * spread).add(new THREE.Vector3(0, 0.6, 0));
      l.target.position.set(...target).addScaledVector(right, side * spread * 0.4);
      l.target.updateMatrixWorld();
      l.intensity = intensity;
    });
  });
  useEffect(() => () => lights.forEach((l) => l.dispose()), [lights]);
  return (
    <>
      {lights.map((l, i) => (
        <React.Fragment key={i}>
          <primitive object={l} />
          <primitive object={l.target} />
        </React.Fragment>
      ))}
    </>
  );
};

// Hero cluster layout shared by hook + macro scenes (world units ≈ 10 cm)
interface HeroSpec {
  seed: number;
  pos: V3;
  scale: V3;
  rotY: number;
}
function buildHeroCluster(center: [number, number], count: number, seed: number, spread = 2.2): HeroSpec[] {
  const rnd = mulberry32(seed);
  const out: HeroSpec[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rnd() * 0.6;
    const r = i === 0 ? 0 : spread * (0.55 + rnd() * 0.45);
    const x = center[0] + Math.cos(a) * r;
    const z = center[1] + Math.sin(a) * r;
    const s = i === 0 ? 1.2 : 0.72 + rnd() * 0.4;
    out.push({
      seed: 300 + i * 13 + seed,
      pos: [x, seabedHeight(x, z) + s * 0.32, z],
      scale: [s, s, s],
      rotY: rnd() * Math.PI * 2,
    });
  }
  return out;
}

function topOf(h: HeroSpec, towards?: V3, k = 0.55): V3 {
  const [x, y, z] = h.pos;
  const s = h.scale[0];
  if (!towards) return [x, y + s * 0.62, z];
  const dx = towards[0] - x;
  const dz = towards[2] - z;
  const d = Math.hypot(dx, dz) || 1;
  return [x + (dx / d) * s * k, y + s * 0.42, z + (dz / d) * s * k];
}

// ===========================================================================
// 1. ocean3d-hook-descent
// ===========================================================================
export const HookDescentScene: React.FC<Ocean3DSceneProps> = ({ frame, fps, durationFrames }) => {
  const t = frame / fps;
  const p = frame / Math.max(1, durationFrames);
  const descent = easeOutCubic(clamp01(p / 0.62));
  const settle = easeInOutSine(clamp01((p - 0.6) / 0.4));

  const camPos: V3 = lerpV3(lerpV3([3, 70, 22], [1.2, 9, 15], descent), [0.6, 6.2, 11.2], settle);
  const target: V3 = lerpV3(lerpV3([0.5, 40, 0], [0, 1.0, 0], descent), [0, 0.9, -0.4], settle);
  const roll = lerp(0.05, 0, descent);

  const charge = smoothstep(0.46, 0.56, p) * (0.85 + 0.15 * Math.sin(t * 9));
  const wave = lerp(0, 70, smoothstep(0.48, 0.95, p));
  const heroes = useMemo(() => buildHeroCluster([0, 0], 6, 11, 3.4), []);
  const arcOn = smoothstep(0.5, 0.58, p);
  const bubbleStart = durationFrames / fps * 0.55;

  const emitters: V3[] = useMemo(
    () => [...heroes.map((h) => topOf(h)), [4, seabedHeight(4, -3) + 0.3, -3], [-5, seabedHeight(-5, 2) + 0.3, 2], [2.5, seabedHeight(2.5, 4) + 0.3, 4]],
    [heroes]
  );

  return (
    <>
      <AbyssAtmosphere density={0.034} />
      <AbyssEnvironment />
      <CameraRig position={camPos} target={target} fov={42} roll={roll} />
      <hemisphereLight args={['#0B3540', '#000000', 0.35]} />
      <RovLights camPos={camPos} target={target} intensity={lerp(40, 110, descent)} spread={1.4} />
      <Seabed size={170} segments={240} />
      <NoduleField count={1600} radius={60} innerRadius={4.2} charge={charge * 0.6} time={t} waveRadius={wave} patchy={0.8} />
      {heroes.map((h, i) => (
        <HeroNodule
          key={h.seed}
          seed={h.seed}
          position={h.pos}
          rotation={[0, h.rotY, 0]}
          scale={h.scale}
          charge={charge * (i === 0 ? 1.2 : 1)}
          time={t + i}
        />
      ))}
      {heroes.slice(1).map((h, i) => (
        <ElectricArc
          key={`arc-${i}`}
          from={topOf(heroes[0], h.pos)}
          to={topOf(h, heroes[0].pos)}
          bulge={[0, 0.45 + (i % 2) * 0.25, 0]}
          frame={frame}
          seed={40 + i}
          intensity={arcOn * (i % 2 === 0 ? 1 : 0.8)}
          radius={0.03}
          regenEvery={2}
          lightPower={14}
        />
      ))}
      <BubbleField
        time={t}
        emitters={emitters}
        count={520}
        height={22}
        spread={0.9}
        size={0.11}
        speed={2.2}
        startAt={bubbleStart}
        ramp={2.6}
      />
      <MarineSnow time={t} count={3200} box={[70, 120, 70]} center={[0, 34, 0]} size={1.15} fall={0.35} biolum={0.2} far={65} />
      <MarineSnow time={t} count={900} box={[30, 100, 30]} center={[1, 36, 14]} size={2.6} fall={0.2} biolum={0.65} far={34} seed={19} />
    </>
  );
};

// ===========================================================================
// 2. ocean3d-sensor-anomaly
// ===========================================================================
export const SensorAnomalyScene: React.FC<Ocean3DSceneProps> = ({ frame, fps, durationFrames }) => {
  const t = frame / fps;
  const p = frame / Math.max(1, durationFrames);
  const orbit = lerp(-0.75, 0.15, easeInOutSine(p));
  const radius = lerp(16.5, 13.5, easeInOutSine(p));
  const domeY = seabedHeight(0, 0);
  const camPos: V3 = [Math.sin(orbit) * radius, domeY + lerp(5.6, 4.2, p), Math.cos(orbit) * radius];
  const target: V3 = [0, domeY + lerp(3.2, 3.8, p), 0];
  const spikeRaw = smoothstep(0.18, 0.62, p);
  const spike = spikeRaw * (1 + 0.18 * Math.sin(t * 6.5) * spikeRaw);
  const pulse = 0.4 + 0.6 * spikeRaw * (0.6 + 0.4 * Math.sin(t * 8));

  return (
    <>
      <AbyssAtmosphere density={0.05} />
      <AbyssEnvironment />
      <CameraRig position={camPos} target={target} fov={40} />
      <hemisphereLight args={['#0B3540', '#000000', 0.4]} />
      <spotLight position={[-6, 14, 6]} angle={0.5} penumbra={0.8} intensity={420} distance={60} decay={1.5} color="#BFE3F0" />
      <Seabed size={140} segments={200} />
      <NoduleField count={900} radius={40} innerRadius={4.2} charge={0.2 + 0.25 * spikeRaw} time={t} patchy={0.85} seed={23} />
      <ResearchDome time={t} pulse={pulse} position={[0, domeY + 0.05, 0]} />
      {[0, 1, 2].map((i) => (
        <HoloWaveRibbon
          key={i}
          time={t + i * 0.7}
          spike={spike * (1 - i * 0.18)}
          position={[Math.sin(-0.9 + i * 0.9) * 0.6, domeY + 3.4 + i * 0.55, Math.cos(-0.9 + i * 0.9) * 0.6 - 1.2 - i * 0.4]}
          rotationY={-0.25 + i * 0.25}
          width={7.5 - i * 1.1}
          height={4.2 - i * 0.6}
          seed={i * 3.3}
          opacity={smoothstep(0.02, 0.14, p) * (1 - i * 0.2)}
        />
      ))}
      <GlowSprite position={[0, domeY + 1.5, 0]} scale={6 + 3 * pulse} opacity={0.22 + 0.25 * pulse} />
      <BubbleField
        time={t}
        emitters={[[0, domeY + 3, 0]]}
        count={140}
        height={16}
        spread={1.8}
        size={0.07}
        speed={1.6}
        opacity={0.75}
        seed={44}
      />
      <MarineSnow time={t} count={2600} box={[60, 40, 60]} center={[0, 10, 0]} size={1.1} fall={0.25} biolum={0.16} far={55} />
    </>
  );
};

// ===========================================================================
// 3/4. ocean3d-geobattery-macro
// ===========================================================================
const VoltageRing: React.FC<{ time: number; period: number; offset: number; center: V3; maxR: number; strength: number }> = ({
  time,
  period,
  offset,
  center,
  maxR,
  strength,
}) => {
  const ph = ((time + offset) % period) / period;
  const r = 0.4 + ph * maxR;
  const op = (1 - ph) * (1 - ph) * 0.55 * strength;
  if (op < 0.005) return null;
  return (
    <mesh position={center} rotation={[-Math.PI / 2, 0, 0]} renderOrder={18}>
      <ringGeometry args={[r, r + 0.05 + ph * 0.08, 128]} />
      <meshBasicMaterial
        color={ABYSS.cyan}
        transparent
        opacity={op}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
};

export const GeobatteryMacroScene: React.FC<Ocean3DSceneProps> = ({ frame, fps, durationFrames, variant = 'a' }) => {
  const t = frame / fps;
  const p = frame / Math.max(1, durationFrames);
  const isB = variant === 'b';
  const heroes = useMemo(() => buildHeroCluster([0, 0], 7, isB ? 71 : 37, 2.8), [isB]);
  const center = heroes[0].pos;

  const sweep = easeInOutSine(p);
  const ang = isB ? lerp(2.4, 1.35, sweep) : lerp(-0.4, 0.75, sweep);
  const rad = isB ? lerp(8.2, 6.6, sweep) : lerp(10.5, 8.4, sweep);
  const h = isB ? lerp(2.6, 3.6, sweep) : lerp(4.6, 3.3, sweep);
  const camPos: V3 = [center[0] + Math.sin(ang) * rad, center[1] + h, center[2] + Math.cos(ang) * rad];
  const target: V3 = [center[0], center[1] + (isB ? 0.1 : 0.4), center[2]];

  const charge = isB ? lerp(0.75, 1.35, smoothstep(0.0, 0.5, p)) : lerp(0.15, 0.85, smoothstep(0.15, 0.85, p));
  const arcLevel = isB ? smoothstep(0.02, 0.18, p) : smoothstep(0.35, 0.75, p) * 0.85;

  // Inter-nodule arcs (neighbour pairs) + surface-crawling arcs
  const pairs = useMemo(() => {
    const out: [number, number][] = [];
    for (let i = 1; i < heroes.length; i++) {
      out.push([0, i]);
      if (i < heroes.length - 1 && i % 2 === 1) out.push([i, i + 1]);
    }
    return out;
  }, [heroes]);

  return (
    <>
      <AbyssAtmosphere density={0.06} />
      <AbyssEnvironment panelStrength={2.8} />
      <CameraRig position={camPos} target={target} fov={isB ? 36 : 38} />
      <hemisphereLight args={['#0B3540', '#000000', 0.32]} />
      <spotLight
        position={[center[0] - 4, center[1] + 9, center[2] + 5]}
        angle={0.45}
        penumbra={0.9}
        intensity={260}
        distance={40}
        decay={1.6}
        color="#CFE7F2"
      />
      <Seabed size={90} segments={260} />
      <NoduleField count={1300} radius={34} innerRadius={3.6} charge={charge * 0.55} time={t} patchy={0.6} seed={isB ? 91 : 61} scaleRange={[0.3, 0.9]} />
      {heroes.map((hh, i) => (
        <HeroNodule
          key={hh.seed}
          seed={hh.seed}
          position={hh.pos}
          rotation={[0, hh.rotY, 0]}
          scale={hh.scale}
          charge={charge * (0.8 + 0.4 * ((i * 37) % 10) / 10)}
          time={t + i * 0.7}
          detail={20}
        />
      ))}
      {pairs.map(([a, b], i) => (
        <ElectricArc
          key={`pair-${i}`}
          from={topOf(heroes[a], heroes[b].pos)}
          to={topOf(heroes[b], heroes[a].pos)}
          bulge={[0, 0.28 + (i % 3) * 0.12, 0]}
          frame={frame + i * 3}
          seed={(isB ? 500 : 200) + i}
          intensity={arcLevel * (isB || i % 2 === 0 ? 1 : 0.7)}
          radius={0.018}
          jitter={0.3}
          regenEvery={2}
          lightPower={9}
          withLight={i < 4}
        />
      ))}
      {heroes.slice(0, isB ? 5 : 3).map((hh, i) => {
        const s = hh.scale[0];
        const [x, y, z] = hh.pos;
        const a0 = i * 1.7 + 0.3;
        const from: V3 = [x + Math.cos(a0) * s * 0.75, y + s * 0.2, z + Math.sin(a0) * s * 0.75];
        const to: V3 = [x + Math.cos(a0 + 2.2) * s * 0.7, y + s * 0.25, z + Math.sin(a0 + 2.2) * s * 0.7];
        return (
          <ElectricArc
            key={`surf-${i}`}
            from={from}
            to={to}
            bulge={[0, s * 0.62, 0]}
            frame={frame + i * 5}
            seed={(isB ? 900 : 700) + i}
            intensity={arcLevel}
            radius={0.012}
            jitter={0.22}
            regenEvery={3}
            withLight={false}
          />
        );
      })}
      {[0, 1, 2].map((k) => (
        <VoltageRing key={k} time={t} period={1.8} offset={k * 0.6} center={[center[0], center[1] - 0.25, center[2]]} maxR={5.5} strength={arcLevel} />
      ))}
      <BubbleField
        time={t}
        emitters={heroes.map((hh) => topOf(hh))}
        count={isB ? 320 : 160}
        height={9}
        spread={0.35}
        size={0.045}
        speed={1.1}
        opacity={isB ? 0.95 : 0.55}
        seed={isB ? 52 : 51}
      />
      <MarineSnow time={t} count={1800} box={[30, 16, 30]} center={[center[0], center[1] + 4, center[2]]} size={0.55} fall={0.12} biolum={0.22} far={26} />
      <MarineSnow time={t} count={160} box={[10, 8, 10]} center={[camPos[0] * 0.6, camPos[1], camPos[2] * 0.6]} size={2.6} fall={0.06} biolum={0.35} far={14} seed={88} opacity={0.6} />
    </>
  );
};

// ===========================================================================
// 5. ocean3d-electrolysis-split (visual climax)
// ===========================================================================
function rockSurfaceY(x: number, z: number): number {
  const bowl = -0.018 * (x * x + z * z);
  const lumps = 0.55 * (fbm3(x * 0.32, 0.7, z * 0.32, 3) - 0.5) + 0.12 * (noise3(x * 1.7, 2.2, z * 1.7) - 0.5);
  return -1.2 + bowl + lumps;
}

const ChargedRockSurface: React.FC<{ charge: number; time: number }> = ({ charge, time }) => {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(36, 36, 260, 260);
    g.rotateX(-Math.PI / 2);
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, rockSurfaceY(x, z));
      const tone = 0.05 + 0.05 * noise3(x * 2.5, 1, z * 2.5);
      colors[i * 3] = tone;
      colors[i * 3 + 1] = tone * 0.95;
      colors[i * 3 + 2] = tone * 0.9;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  const { material, uniforms } = useMemo(() => makeNoduleMaterial(), []);
  useLayoutEffect(() => {
    uniforms.uCharge.value = charge;
    uniforms.uTime.value = time;
    uniforms.uSeed.value = 5.5;
    uniforms.uVeinScale.value = 0.42;
    material.roughness = 0.32;
  });
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  return <mesh geometry={geometry} material={material} scale={[1, 1, 1]} />;
};

const bubbleFresnelMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(ABYSS.cyan) } },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vView;
      void main() {
        mat4 m = modelMatrix * instanceMatrix;
        vec4 wp = m * vec4(position, 1.0);
        vN = normalize(mat3(m) * normal);
        vView = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying vec3 vN;
      varying vec3 vView;
      void main() {
        vec3 n = normalize(vN);
        vec3 v = normalize(vView);
        float f = 1.0 - max(dot(n, v), 0.0);
        float rim = pow(f, 2.2);
        float spec = pow(max(dot(reflect(-v, n), normalize(vec3(0.3, 0.9, 0.5))), 0.0), 30.0);
        vec3 col = uColor * (0.18 + rim * 1.8) + vec3(0.9, 1.0, 1.0) * spec * 1.3;
        float a = 0.1 + rim * 0.95 + spec;
        gl_FragColor = vec4(col, a);
      }
    `,
  });

interface MoleculePlan {
  spawn: number;
  approach: number;
  start: V3;
  hit: V3;
  spin: V3;
  riseSpeed: number;
  wobble: number;
}

const MOLECULES = 56;
const CYCLE = 6.4;

export const ElectrolysisSplitScene: React.FC<Ocean3DSceneProps> = ({ frame, fps, durationFrames }) => {
  const t = frame / fps;
  const p = frame / Math.max(1, durationFrames);
  // Slow-motion simulation clock
  const st = t * 0.62 + 1.2;

  const plans = useMemo<MoleculePlan[]>(() => {
    const rnd = mulberry32(2024);
    return Array.from({ length: MOLECULES }, (_, i) => {
      const hx = (rnd() - 0.5) * 9;
      const hz = (rnd() - 0.5) * 6 - 0.5;
      const hit: V3 = [hx, rockSurfaceY(hx, hz) + 0.12, hz];
      const start: V3 = [hx + (rnd() - 0.5) * 7, 4.5 + rnd() * 3, hz + (rnd() - 0.2) * 5];
      return {
        spawn: (i / MOLECULES) * CYCLE + rnd() * 0.08,
        approach: 1.5 + rnd() * 0.8,
        start,
        hit,
        spin: [rnd() * 3, rnd() * 3, rnd() * 3],
        riseSpeed: 0.9 + rnd() * 0.7,
        wobble: rnd() * 10,
      };
    });
  }, []);

  const { oMesh, hMesh, bMesh, matO, matH, matB } = useMemo(() => {
    const sO = new THREE.SphereGeometry(0.2, 24, 18);
    const sH = new THREE.SphereGeometry(0.12, 18, 12);
    const sB = new THREE.SphereGeometry(1, 24, 18);
    const mO = new THREE.MeshStandardMaterial({ color: '#E8FBFF', emissive: '#0E7490', emissiveIntensity: 0.9, roughness: 0.25, metalness: 0.1 });
    const mH = new THREE.MeshStandardMaterial({ color: '#BAEFFA', emissive: '#22D3EE', emissiveIntensity: 0.6, roughness: 0.3, metalness: 0.05, transparent: true });
    const mB = bubbleFresnelMaterial();
    const o = new THREE.InstancedMesh(sO, mO, MOLECULES);
    const hh = new THREE.InstancedMesh(sH, mH, MOLECULES * 2);
    const b = new THREE.InstancedMesh(sB, mB, MOLECULES);
    [o, hh, b].forEach((m) => {
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    });
    b.renderOrder = 10;
    return { oMesh: o, hMesh: hh, bMesh: b, matO: mO, matH: mH, matB: mB };
  }, []);

  // Per-frame molecule choreography
  const flashes: { pos: V3; k: number }[] = [];
  const recentHits: { pos: V3; age: number }[] = [];
  {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const zero = new THREE.Vector3(0, 0, 0);
    const one = new THREE.Vector3(1, 1, 1);
    plans.forEach((pl, i) => {
      const local = (((st - pl.spawn) % CYCLE) + CYCLE) % CYCLE;
      const hitT = pl.approach;
      const hidden = new THREE.Matrix4().compose(zero, q.identity(), new THREE.Vector3(0, 0, 0));
      if (local < hitT) {
        // approaching water molecule (H2O) with gentle tumbling
        const k = easeInOutCubic(local / hitT);
        const pos = lerpV3(pl.start, pl.hit, k);
        pos[1] += Math.sin(k * Math.PI) * 0.6;
        const fadeIn = smoothstep(0, 0.25, local);
        e.set(pl.spin[0] * st, pl.spin[1] * st, pl.spin[2] * st);
        q.setFromEuler(e);
        m.compose(new THREE.Vector3(...pos), q, one.clone().multiplyScalar(fadeIn));
        oMesh.setMatrixAt(i, m);
        const angle = (104.5 / 2) * (Math.PI / 180);
        [-1, 1].forEach((sgn, hi) => {
          const off = new THREE.Vector3(Math.sin(angle) * sgn * 0.27, -Math.cos(angle) * 0.27, 0).applyQuaternion(q);
          const hm = new THREE.Matrix4().compose(new THREE.Vector3(...pos).add(off), q, one.clone().multiplyScalar(fadeIn));
          hMesh.setMatrixAt(i * 2 + hi, hm);
        });
        bMesh.setMatrixAt(i, hidden);
      } else {
        const after = local - hitT;
        oMesh.setMatrixAt(i, hidden);
        // hydrogen fragments recoil sideways and dissolve
        [-1, 1].forEach((sgn, hi) => {
          const k = clamp01(after / 0.9);
          const s = (1 - k) * 0.9;
          const pos = new THREE.Vector3(pl.hit[0] + sgn * k * 1.4, pl.hit[1] + k * 0.35, pl.hit[2] + sgn * k * 0.4 * Math.cos(pl.wobble));
          hMesh.setMatrixAt(i * 2 + hi, new THREE.Matrix4().compose(pos, q.identity(), new THREE.Vector3(s, s, s)));
        });
        // pure O2 bubble rising in slow motion
        const rise = after * pl.riseSpeed;
        const grow = smoothstep(0, 0.35, after);
        const r = (0.16 + 0.1 * Math.min(1, rise * 0.15)) * grow;
        const fade = 1 - smoothstep(8, 11, rise);
        const pos = new THREE.Vector3(
          pl.hit[0] + Math.sin(after * 2.2 + pl.wobble) * 0.12,
          pl.hit[1] + 0.2 + rise,
          pl.hit[2] + Math.cos(after * 1.9 + pl.wobble) * 0.12
        );
        bMesh.setMatrixAt(i, new THREE.Matrix4().compose(pos, q.identity(), new THREE.Vector3(r * fade, r * 0.88 * fade, r * fade)));
        if (after < 0.55) flashes.push({ pos: pl.hit, k: 1 - after / 0.55 });
        recentHits.push({ pos: pl.hit, age: after });
      }
    });
  }
  useLayoutEffect(() => {
    oMesh.instanceMatrix.needsUpdate = true;
    hMesh.instanceMatrix.needsUpdate = true;
    bMesh.instanceMatrix.needsUpdate = true;
  });
  useEffect(
    () => () => {
      [oMesh, hMesh, bMesh].forEach((m) => {
        m.geometry.dispose();
        m.dispose();
      });
      matO.dispose();
      matH.dispose();
      matB.dispose();
    },
    [oMesh, hMesh, bMesh, matO, matH, matB]
  );

  recentHits.sort((a, b) => a.age - b.age);
  const lightHits = [0, 1, 2].map((i) => recentHits[i]);

  const hotspots: V3[] = useMemo(() => {
    const rnd = mulberry32(77);
    return Array.from({ length: 12 }, () => {
      const x = (rnd() - 0.5) * 10;
      const z = (rnd() - 0.5) * 6 - 0.5;
      return [x, rockSurfaceY(x, z) + 0.05, z] as V3;
    });
  }, []);

  const push = easeInOutSine(p);
  const camPos: V3 = [lerp(-1.6, 0.9, push), lerp(3.2, 2.2, push), lerp(12.5, 8.4, push)];
  const target: V3 = [0, lerp(0.2, 0.7, push), -0.5];
  const charge = 1.5 + 0.4 * Math.sin(t * 5.5);

  return (
    <>
      <AbyssAtmosphere color="#03141A" density={0.05} />
      <AbyssEnvironment panelStrength={3} />
      <CameraRig position={camPos} target={target} fov={40} />
      <hemisphereLight args={['#0E4552', '#000000', 0.5]} />
      <directionalLight position={[-4, 10, 6]} intensity={0.9} color="#BFE8F5" />
      <ChargedRockSurface charge={charge} time={t} />
      <primitive object={oMesh} />
      <primitive object={hMesh} />
      <primitive object={bMesh} />
      {flashes.map((f, i) => (
        <GlowSprite key={`fl-${i}`} position={[f.pos[0], f.pos[1] + 0.1, f.pos[2]]} scale={0.6 + 2.6 * f.k} opacity={f.k * 0.95} color={ABYSS.cyanHot} />
      ))}
      {lightHits.map((h, i) => (
        <pointLight
          key={`pl-${i}`}
          position={h ? [h.pos[0], h.pos[1] + 0.5, h.pos[2]] : [0, -50, 0]}
          color={ABYSS.cyan}
          intensity={h ? 22 * Math.max(0, 1 - h.age / 0.8) : 0}
          distance={6}
          decay={1.6}
        />
      ))}
      {lightHits.map((h, i) =>
        h && h.age < 0.6 ? (
          <ElectricArc
            key={`hz-${i}`}
            from={[h.pos[0] - 0.7, h.pos[1] - 0.02, h.pos[2] + 0.2]}
            to={[h.pos[0] + 0.6, h.pos[1] - 0.02, h.pos[2] - 0.15]}
            bulge={[0, 0.35, 0]}
            frame={frame}
            seed={1200 + i + Math.floor(t * 4)}
            intensity={1 - h.age / 0.6}
            radius={0.014}
            withLight={false}
          />
        ) : null
      )}
      <BubbleField time={t} emitters={hotspots} count={1100} height={13} spread={0.22} size={0.04} speed={0.95} opacity={0.95} seed={63} />
      <MarineSnow time={t} count={1400} box={[26, 18, 26]} center={[0, 5, 0]} size={0.45} fall={-0.25} biolum={0.4} far={30} cyanMix={0.25} />
    </>
  );
};

// ===========================================================================
// 5/6. ocean3d-dark-moon-twist  (ocean → cosmos → icy ocean moon)
// ===========================================================================
/** Luminous rippling ocean "ceiling" seen from below; the camera breaches it into space. */
const OceanCeiling: React.FC<{ time: number; y: number; intensity: number }> = ({ time, y, intensity }) => {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uIntensity: { value: 1 }, uColor: { value: new THREE.Color(ABYSS.cyan) } },
        vertexShader: /* glsl */ `
          varying vec2 vXZ;
          void main() {
            vXZ = position.xy;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime, uIntensity;
          uniform vec3 uColor;
          varying vec2 vXZ;
          ${GLSL_NOISE_REF}
          void main() {
            vec2 q = vXZ * 0.18;
            float n1 = vnoise(vec3(q * 1.0, uTime * 0.25));
            float n2 = vnoise(vec3(q * 2.3 + 7.0, -uTime * 0.31));
            float caustic = pow(1.0 - abs(n1 - n2) * 2.0, 9.0);
            float ripple = 0.5 + 0.5 * sin(length(vXZ) * 0.9 - uTime * 2.2);
            float r = length(vXZ) / 70.0;
            float fade = 1.0 - smoothstep(0.25, 1.0, r);
            float a = (caustic * 0.9 + ripple * 0.06 + 0.05) * fade * uIntensity;
            gl_FragColor = vec4(mix(uColor, vec3(0.85, 1.0, 1.0), caustic * 0.5), a);
          }
        `,
      }),
    []
  );
  useLayoutEffect(() => {
    material.uniforms.uTime.value = time;
    material.uniforms.uIntensity.value = intensity;
  });
  useEffect(() => () => material.dispose(), [material]);
  if (intensity <= 0.001) return null;
  return (
    <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} material={material} renderOrder={4}>
      <planeGeometry args={[160, 160, 1, 1]} />
    </mesh>
  );
};

const MOON_POS: V3 = [0, 46, -30];
const SUN_DIR: V3 = [-0.75, 0.32, 0.55];
const oceanToSpace = makeColorLerp(ABYSS.void, ABYSS.space);

export const DarkMoonTwistScene: React.FC<Ocean3DSceneProps> = ({ frame, fps, durationFrames }) => {
  const t = frame / fps;
  const p = frame / Math.max(1, durationFrames);
  const rise = easeInOutCubic(clamp01(p / 0.42));
  const turn = easeInOutCubic(clamp01((p - 0.2) / 0.4));
  const dolly = easeInOutSine(clamp01((p - 0.32) / 0.68));

  const camBase: V3 = [0, lerp(-6, MOON_POS[1], rise), lerp(10, 6, rise)];
  const camPos: V3 = lerpV3(camBase, [1.6, MOON_POS[1] + 1.2, -4.5], dolly);
  const lookUp: V3 = [camPos[0], camPos[1] + 12, camPos[2] - 4];
  const target = lerpV3(lookUp, MOON_POS, turn);
  const CEILING_Y = 22;
  const breach = smoothstep(CEILING_Y - 3, CEILING_Y + 0.5, camPos[1]);
  const spaceMix = Math.max(breach * 0.85, smoothstep(0.22, 0.5, p));
  const bg = oceanToSpace(spaceMix);
  const fogDensity = lerp(0.03, 0.0005, Math.max(breach, smoothstep(0.1, 0.45, p)));
  const snowOpacity = 1 - smoothstep(0.26, 0.42, p);
  const ceilingGlow = smoothstep(-6, CEILING_Y - 1, camPos[1]) * (1 - breach);
  const flash = Math.exp(-Math.pow((camPos[1] - CEILING_Y) / 2.2, 2));
  const starOpacity = smoothstep(0.22, 0.4, p);
  const moonReveal = smoothstep(0.25, 0.45, p);
  const speed = Math.max(0, Math.sin(Math.PI * clamp01(p / 0.42)));

  return (
    <>
      <color attach="background" args={[bg]} />
      <fogExp2 attach="fog" args={[bg, fogDensity]} />
      <CameraRig position={camPos} target={target} fov={40} />
      <MarineSnow
        time={t}
        count={7000}
        box={[46, 120, 46]}
        center={[0, 20, 2]}
        size={2.1}
        fall={0.3}
        biolum={0.5}
        far={60}
        opacity={snowOpacity}
        cyanMix={smoothstep(0.1, 0.35, p)}
        rise={speed}
      />
      <BubbleField
        time={t}
        emitters={[[-3, -10, 2], [3.5, -12, 0], [0.5, -11, 5], [-1.5, -12, -3], [5, -10, 4], [-5, -11, -1]]}
        count={700}
        height={70}
        spread={5}
        size={0.16}
        speed={9}
        opacity={snowOpacity * 0.85}
        seed={71}
      />
      <OceanCeiling time={t} y={CEILING_Y} intensity={ceilingGlow * 1.4} />
      <GlowSprite position={[camPos[0], CEILING_Y + 2, camPos[2] - 8]} scale={60} opacity={flash * 0.22} color={ABYSS.cyanHot} />
      <StarField time={t} opacity={starOpacity} />
      <IceMoon time={t} radius={4} position={MOON_POS} rotationY={t * 0.05} sunDir={SUN_DIR} glow={0.6 + 0.6 * moonReveal} opacity={moonReveal} />
      <MarineSnow
        time={t}
        count={500}
        box={[40, 30, 40]}
        center={MOON_POS}
        size={0.9}
        fall={-0.04}
        biolum={1}
        far={80}
        opacity={moonReveal * 0.55}
        cyanMix={1}
        seed={101}
      />
    </>
  );
};

// ===========================================================================
// 6. ocean3d-final-wonder (slow orbit + fade into cosmic water particles)
// ===========================================================================
export const FinalWonderScene: React.FC<Ocean3DSceneProps> = ({ frame, fps, durationFrames }) => {
  const t = frame / fps;
  const p = frame / Math.max(1, durationFrames);
  const ang = lerp(0.06, 0.7, easeInOutSine(p));
  const rad = lerp(25.5, 21, easeInOutSine(p));
  const camPos: V3 = [
    MOON_POS[0] + Math.sin(ang) * rad + 1.6 * (1 - p),
    MOON_POS[1] + lerp(1.2, 3.4, p),
    MOON_POS[2] + Math.cos(ang) * rad,
  ];
  const target: V3 = [MOON_POS[0] + lerp(0.8, 0, p), MOON_POS[1] - lerp(0.6, 1.2, p), MOON_POS[2]];
  const fade = smoothstep(0.62, 1, p);
  return (
    <>
      <color attach="background" args={[ABYSS.space]} />
      <CameraRig position={camPos} target={target} fov={40} />
      <StarField time={t + 20} opacity={1} />
      <GasGiant time={t} radius={70} position={[MOON_POS[0] - 95, MOON_POS[1] - 30, MOON_POS[2] - 170]} sunDir={SUN_DIR} opacity={0.9 * (1 - fade * 0.7)} />
      <IceMoon
        time={t + 6}
        radius={4}
        position={MOON_POS}
        rotationY={(t + 6) * 0.05 + 0.3}
        sunDir={SUN_DIR}
        glow={1.2 + 0.3 * Math.sin(t * 1.3)}
        opacity={1}
        brightness={1 - fade * 0.75}
      />
      <MarineSnow
        time={t}
        count={1400}
        box={[60, 40, 60]}
        center={MOON_POS}
        size={1}
        fall={-0.05}
        biolum={1}
        far={90}
        opacity={0.45 + fade * 0.55}
        cyanMix={1}
        seed={131}
      />
    </>
  );
};

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------
export const OCEAN_3D_SCENES: Record<string, React.FC<Ocean3DSceneProps>> = {
  'ocean3d-hook-descent': HookDescentScene,
  'ocean3d-sensor-anomaly': SensorAnomalyScene,
  'ocean3d-geobattery-macro': GeobatteryMacroScene,
  'ocean3d-electrolysis-split': ElectrolysisSplitScene,
  'ocean3d-dark-moon-twist': DarkMoonTwistScene,
  'ocean3d-final-wonder': FinalWonderScene,
};
