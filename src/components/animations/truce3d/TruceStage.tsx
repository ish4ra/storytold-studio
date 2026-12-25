import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo } from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { BLUR_FRAG, BRIGHT_FRAG, DOF_FRAG, lin, QUAD_VERT } from '../cable3d/shaders';
import { usePlayfair } from '../halfbrain3d/HalfBrainStage';
import { BLOCKERS, COMPOSE_FRAG, LIGHTS, MIDNIGHT, SKY_FRAG, SKY_VERT, TRUCE_GRADE } from './shaders';

type Uniforms = Record<string, THREE.IUniform>;

export interface Lamp {
  p: Vec3;
  /** Intensity: about 0.05 for one candle, 0.4 for a lantern */
  i: number;
}
export interface Blocker {
  a: Vec3;
  b: Vec3;
  r: number;
}
/** Everything the weather and light depend on. Colours are linear, already multiplied by gain. */
export interface Look {
  top: THREE.Vector3;
  low: THREE.Vector3;
  glow: THREE.Vector3;
  glowDir: Vec3;
  glowTight: number;
  keyDir: Vec3;
  key: THREE.Vector3;
  ambUp: THREE.Vector3;
  ambDown: THREE.Vector3;
  haze: number;
  mist: number;
  mistHeight: number;
  cloud: number;
  rim: number;
}

/** Frozen midnight with a faint moon behind the cloud, over the far trench */
export const NIGHT: Look = {
  top: lin('#0a1424', 0.42), low: lin('#24395a', 0.36),
  glow: lin('#5f7fa8', 0.07), glowDir: [0.12, 0.26, -1], glowTight: 6,
  keyDir: [0.35, 0.62, -0.7], key: lin('#a9c2e6', 0.085),
  ambUp: lin('#3b567f', 0.25), ambDown: lin('#0d1626', 0.35),
  haze: 0.012, mist: 0.032, mistHeight: 0.55, cloud: 0.7, rim: 0.9,
};
/** Christmas morning: gold on the horizon, slate blue overhead */
export const DAWN: Look = {
  top: lin('#26467c', 0.6), low: lin('#b87f68', 0.42),
  glow: lin('#ffb964', 1.0), glowDir: [0.02, 0.05, -1], glowTight: 70,
  keyDir: [0.05, 0.2, -1], key: lin('#ffc67c', 1.0),
  ambUp: lin('#7388ae', 0.42), ambDown: lin('#33343f', 0.34),
  haze: 0.016, mist: 0.07, mistHeight: 0.8, cloud: 0.55, rim: 0.8,
};
/** Stark twilight after the warmth has gone */
export const COLD: Look = {
  top: lin('#16243a', 0.6), low: lin('#4d6584', 0.45),
  glow: lin('#7d97b8', 0.1), glowDir: [0.1, 0.12, -1], glowTight: 5,
  keyDir: [0.3, 0.6, -0.75], key: lin('#b4c8e4', 0.14),
  ambUp: lin('#5b7499', 0.32), ambDown: lin('#1a2536', 0.42),
  haze: 0.018, mist: 0.05, mistHeight: 0.6, cloud: 0.8, rim: 0.85,
};

export function blend(a: Look, b: Look, t: number): Look {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const out = {} as Record<string, unknown>;
  for (const k of Object.keys(a) as (keyof Look)[]) {
    const x = a[k], y = b[k];
    if (typeof x === 'number') out[k] = x + ((y as number) - x) * t;
    else if (x instanceof THREE.Vector3) out[k] = x.clone().lerp(y as THREE.Vector3, t);
    else out[k] = (x as Vec3).map((v, i) => v + ((y as Vec3)[i] - v) * t);
  }
  return out as unknown as Look;
}

interface StageCtx {
  world: Uniforms;
  /** Pixels per world unit at distance 1 */
  px: number;
  time: number;
  focus: number;
  aperture: number;
  camera: CameraState;
}
const Ctx = createContext<StageCtx | null>(null);
export const useStage = (): StageCtx => {
  const c = useContext(Ctx);
  if (!c) throw new Error('truce3d: useStage outside TruceStage');
  return c;
};

const NEAR = 0.05;
const FAR = 160;
const DOWN = [4, 8, 20];
const quadMat = (fragmentShader: string, uniforms: Uniforms) =>
  new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });

const Rig: React.FC<{ camera: CameraState }> = ({ camera: c }) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  useLayoutEffect(() => {
    const roll = c.roll ?? 0;
    camera.position.set(...c.position);
    camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    camera.lookAt(...c.target);
    camera.fov = c.fov;
    camera.near = NEAR;
    camera.far = FAR;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  });
  return null;
};

interface PostProps {
  bloom: number;
  exposure: number;
  vignette: number;
  floor: number;
  focus: number;
  aperture: number;
  world: Uniforms;
}

/** Sprites on this layer (snow, flames, smoke, ribbons) are drawn after the depth of field */
export const OVERLAY = 1;

/**
 * HDR render -> depth of field -> sharp weather layer -> three-octave bloom -> grade. A render-priority `useFrame`, which
 * ThreeCanvas advances exactly once per Remotion frame, so the output stays deterministic.
 */
const Post: React.FC<PostProps> = ({ bloom, exposure, vignette, floor, focus, aperture, world }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const gl = useThree((s) => s.gl);
  const rig = useMemo(() => {
    const px = gl.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(2, px.x), h = Math.max(2, px.y);
    const rt = (d: number, samples = 0) =>
      new THREE.WebGLRenderTarget(Math.max(2, Math.round(w / d)), Math.max(2, Math.round(h / d)), {
        type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: d === 1, samples,
      });
    const main = rt(1, 4);
    main.texture.generateMipmaps = true;
    main.texture.minFilter = THREE.LinearMipmapLinearFilter;
    main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    const dof = rt(2);
    const flat = (samples = 0) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, samples });
    const over = flat();
    const comp = flat();
    const chain = DOWN.map((d) => [rt(d), rt(d)] as const);
    const texel = { value: new THREE.Vector2(1 / w, 1 / h) };
    const bright = quadMat(BRIGHT_FRAG, { tMap: { value: comp.texture }, uTexel: texel });
    const blur = quadMat(BLUR_FRAG, { tMap: { value: null }, uDir: { value: new THREE.Vector2() } });
    const lens = quadMat(DOF_FRAG, {
      tMap: { value: main.texture }, tDepth: { value: main.depthTexture }, uTexel: texel,
      uNear: { value: NEAR }, uFar: { value: FAR }, uFocus: { value: 1 }, uAperture: { value: 0 }, uLod: { value: 0 },
    });
    const compose = quadMat(COMPOSE_FRAG, { tMap: { value: main.texture }, tDof: { value: dof.texture }, tOver: { value: over.texture }, uDof: { value: 0 } });
    const grade = quadMat(TRUCE_GRADE, {
      tMap: { value: comp.texture }, tOver: { value: over.texture },
      tB0: { value: chain[0][0].texture }, tB1: { value: chain[1][0].texture }, tB2: { value: chain[2][0].texture },
      uBloom: { value: 1 }, uExposure: { value: 1 }, uVignette: { value: 0.5 }, uFloor: { value: 0 }, uSeed: { value: 0 },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), grade);
    quad.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(quad);
    return { main, dof, over, comp, chain, bright, blur, lens, compose, grade, texel, quad, scene, cam: new THREE.Camera() };
  }, [gl, width, height]);

  useEffect(
    () => () => {
      rig.main.depthTexture?.dispose();
      [rig.main, rig.dof, rig.over, rig.comp, ...rig.chain.flat()].forEach((t) => t.dispose());
      [rig.bright, rig.blur, rig.lens, rig.compose, rig.grade].forEach((m) => m.dispose());
      rig.quad.geometry.dispose();
    },
    [rig]
  );

  useFrame(({ gl: r, scene, camera }) => {
    const px = r.getDrawingBufferSize(new THREE.Vector2());
    if (px.x !== rig.main.width || px.y !== rig.main.height) {
      [rig.main, rig.over, rig.comp].forEach((t) => t.setSize(px.x, px.y));
      rig.dof.setSize(Math.round(px.x / 2), Math.round(px.y / 2));
      rig.chain.forEach((pair, i) => pair.forEach((t) => t.setSize(Math.round(px.x / DOWN[i]), Math.round(px.y / DOWN[i]))));
      rig.texel.value.set(1 / px.x, 1 / px.y);
    }
    const pass = (mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) => {
      rig.quad.material = mat;
      r.setRenderTarget(target);
      r.render(rig.scene, rig.cam);
    };
    camera.layers.set(0);
    r.setRenderTarget(rig.main);
    r.render(scene, camera);
    const useLens = aperture > 0.5;
    if (useLens) {
      const ap = (aperture * Math.min(px.x, px.y)) / 1080;
      rig.lens.uniforms.uFocus.value = focus;
      rig.lens.uniforms.uAperture.value = ap;
      rig.lens.uniforms.uLod.value = Math.max(0, Math.log2((ap * 1.5 * 1.8) / Math.sqrt(28)));
      pass(rig.lens, rig.dof);
    }
    world.tDepth.value = rig.main.depthTexture;
    world.uScreen.value.set(px.x, px.y, NEAR, FAR);
    r.setClearColor(0x000000, 0);
    camera.layers.set(OVERLAY);
    r.setRenderTarget(rig.over);
    r.render(scene, camera);
    camera.layers.set(0);
    rig.compose.uniforms.uDof.value = useLens ? 1 : 0;
    pass(rig.compose, rig.comp);
    let src: THREE.WebGLRenderTarget | null = null;
    rig.chain.forEach(([a, b]) => {
      if (!src) pass(rig.bright, a);
      else {
        rig.blur.uniforms.tMap.value = src.texture;
        rig.blur.uniforms.uDir.value.set(0, 0);
        pass(rig.blur, a);
      }
      for (let i = 0; i < 2; i++) {
        rig.blur.uniforms.tMap.value = a.texture;
        rig.blur.uniforms.uDir.value.set((1 + i) / a.width, 0);
        pass(rig.blur, b);
        rig.blur.uniforms.tMap.value = b.texture;
        rig.blur.uniforms.uDir.value.set(0, (1 + i) / a.height);
        pass(rig.blur, a);
      }
      src = a;
    });
    const u = rig.grade.uniforms;
    u.uBloom.value = bloom;
    u.uExposure.value = exposure;
    u.uVignette.value = vignette;
    u.uFloor.value = floor;
    u.uSeed.value = (frame * 7) % 101;
    pass(rig.grade, null);
  }, 1);
  return null;
};

function makeWorld(): Uniforms {
  const v3 = () => ({ value: new THREE.Vector3() });
  const v4 = () => ({ value: new THREE.Vector4() });
  const list = (n: number) => ({ value: Array.from({ length: n }, () => new THREE.Vector4()) });
  return {
    tDepth: { value: null }, uScreen: v4(),
    uTime: { value: 0 }, uSkyTop: v3(), uSkyLow: v3(), uGlow: v3(), uGlowDir: v4(), uFlash: v4(),
    uKeyDir: v3(), uKeyCol: v3(), uAmbUp: v3(), uAmbDown: v3(), uL: list(LIGHTS), uLCol: { value: lin('#ffab4a') },
    uFog: v3(), uOa: list(BLOCKERS), uOb: list(BLOCKERS), uTrack: v4(), uRim: { value: 1 }, uSparkle: { value: 1 }, uCloud: { value: 0.5 },
  };
}

const Sky: React.FC<{ world: Uniforms }> = ({ world }) => {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, uniforms: world, depthTest: false, depthWrite: false })
    );
    m.frustumCulled = false;
    m.renderOrder = -100;
    return m;
  }, [world]);
  return <primitive object={mesh} />;
};

export interface TruceStageProps extends Partial<Omit<PostProps, 'world'>> {
  camera: CameraState;
  look: Look;
  children: React.ReactNode;
  lamps?: Lamp[];
  blockers?: Blocker[];
  /** Distant shell flash: direction and strength */
  flash?: { dir: Vec3; k: number };
  track?: [number, number, number, number];
  sparkle?: number;
  /** Overrides the frame clock (thumbnails) */
  time?: number;
}

export const TruceStage: React.FC<TruceStageProps> = ({
  camera, look, children, lamps = [], blockers = [], flash, track, sparkle = 1, time,
  bloom = 0.85, exposure = 1, vignette = 0.45, floor = 0.25, focus = 6, aperture = 0,
}) => {
  usePlayfair();
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  // `fov` is authored for 9:16; landscape keeps the same vertical framing
  const px = (dpr * height) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  const t = time ?? frame / fps;
  const world = useMemo(makeWorld, []);
  const dir = (d: Vec3) => new THREE.Vector3(...d).normalize();
  world.uTime.value = t;
  world.uSkyTop.value.copy(look.top);
  world.uSkyLow.value.copy(look.low);
  world.uGlow.value.copy(look.glow);
  const gd = dir(look.glowDir);
  world.uGlowDir.value.set(gd.x, gd.y, gd.z, look.glowTight);
  const fd = dir(flash?.dir ?? [0, 0, -1]);
  world.uFlash.value.set(fd.x, fd.y, fd.z, flash?.k ?? 0);
  world.uKeyDir.value.copy(dir(look.keyDir));
  world.uKeyCol.value.copy(look.key);
  world.uAmbUp.value.copy(look.ambUp);
  world.uAmbDown.value.copy(look.ambDown);
  world.uFog.value.set(look.haze, look.mist, look.mistHeight);
  world.uCloud.value = look.cloud;
  world.uRim.value = look.rim;
  world.uSparkle.value = sparkle;
  world.uTrack.value.set(...(track ?? [0, 0, 0, 0]));
  for (let i = 0; i < LIGHTS; i++) {
    const l = lamps[i];
    (world.uL.value as THREE.Vector4[])[i].set(...(l?.p ?? [0, 0, 0]), l?.i ?? 0);
  }
  for (let i = 0; i < BLOCKERS; i++) {
    const b = blockers[i];
    (world.uOa.value as THREE.Vector4[])[i].set(...(b?.a ?? [0, 0, 0]), b?.r ?? 0);
    (world.uOb.value as THREE.Vector4[])[i].set(...(b?.b ?? [0, 0, 0]), 0);
  }
  const ctx: StageCtx = { world, px, time: t, focus, aperture, camera };
  return (
    <AbsoluteFill style={{ backgroundColor: MIDNIGHT }}>
      <ThreeCanvas
        width={width}
        height={height}
        flat
        gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
        camera={{ fov: camera.fov, near: NEAR, far: FAR, position: camera.position }}
      >
        <Rig camera={camera} />
        <Ctx.Provider value={ctx}>
          <Sky world={world} />
          {children}
        </Ctx.Provider>
        <Post bloom={bloom} exposure={exposure} vignette={vignette} floor={floor} focus={focus} aperture={aperture} world={world} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
