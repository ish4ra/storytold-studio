import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo } from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { BLUR_FRAG, BRIGHT_FRAG, lin, QUAD_VERT } from '../cable3d/shaders';
import { BACK_FRAG, CHARCOAL, COMP_FRAG, NYOS_GRADE, PALETTE, RELIEF_VERT, SUN_FRAG } from './shaders';
import { terraceMeshes } from './terrain';
import { castersOf } from './sets';
import type { SetDef } from './sets';

type Uniforms = Record<string, THREE.IUniform>;

/** Light and air. Colours are linear, already multiplied by gain. */
export interface Look {
  /** Direction towards the sun */
  sunDir: Vec3;
  sun: THREE.Vector3;
  sky: THREE.Vector3;
  ground: THREE.Vector3;
  hazeCol: THREE.Vector3;
  /** 1 / distance at which the haze takes over */
  haze: number;
  back: { top: THREE.Vector3; bot: THREE.Vector3; glow: THREE.Vector3; band: number };
}
/** Bright raking first light: bone paper edges on ash card */
export const DAWN: Look = {
  sunDir: [-0.78, 0.52, -0.34], sun: lin('#FFE9CF', 3.1), sky: lin('#C9C6C2', 0.62), ground: lin('#6B5A4C', 0.35),
  hazeCol: lin('#8D857C', 0.75), haze: 0.0125,
  back: { top: lin('#3A342F', 0.8), bot: lin('#8D857C', 0.7), glow: lin('#F2C9A0', 0.35), band: 0.62 },
};
/** Same morning after the light has gone hard and cold */
export const STARK: Look = {
  sunDir: [0.84, 0.36, -0.40], sun: lin('#F4E7D8', 3.0), sky: lin('#9E9A97', 0.52), ground: lin('#3B322D', 0.4),
  hazeCol: lin('#3A332E', 0.7), haze: 0.0185,
  back: { top: lin(CHARCOAL, 1), bot: lin('#4A4038', 0.8), glow: lin('#E8C6A4', 0.42), band: 0.70 },
};
/** Studio light for the half section */
export const SECTION: Look = {
  sunDir: [-0.62, 0.66, 0.42], sun: lin('#FFEBD6', 2.3), sky: lin('#B9B4AF', 0.42), ground: lin('#4A3A30', 0.35),
  hazeCol: lin('#120E0C', 1), haze: 0.0125,
  back: { top: lin(CHARCOAL, 1), bot: lin('#1D1815', 1), glow: lin('#7A4A32', 0.30), band: 0.80 },
};
/** Night of the disaster: moonless charcoal with a cold rim */
export const NIGHT: Look = {
  sunDir: [0.70, 0.52, -0.46], sun: lin('#D9D3CC', 1.35), sky: lin('#8B8782', 0.20), ground: lin('#2B211B', 0.3),
  hazeCol: lin('#15110F', 1), haze: 0.0185,
  back: { top: lin(CHARCOAL, 0.8), bot: lin('#231D1A', 1), glow: lin('#6B5A4E', 0.25), band: 0.74 },
};
export function blend(a: Look, b: Look, t: number): Look {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const v = (x: THREE.Vector3, y: THREE.Vector3) => x.clone().lerp(y, t);
  const n = (x: number, y: number) => x + (y - x) * t;
  return {
    sunDir: a.sunDir, sun: v(a.sun, b.sun), sky: v(a.sky, b.sky), ground: v(a.ground, b.ground), hazeCol: v(a.hazeCol, b.hazeCol), haze: n(a.haze, b.haze),
    back: { top: v(a.back.top, b.back.top), bot: v(a.back.bot, b.back.bot), glow: v(a.back.glow, b.back.glow), band: n(a.back.band, b.back.band) },
  };
}

interface StageCtx {
  world: Uniforms;
  time: number;
  camera: CameraState;
}
const Ctx = createContext<StageCtx | null>(null);
export const useStage = (): StageCtx => {
  const c = useContext(Ctx);
  if (!c) throw new Error('nyos3d: useStage outside NyosStage');
  return c;
};

const NEAR = 0.5;
const FAR = 160;
const SUN_SIZE = 4096;
/** Gas, foam, droplets and lamps: drawn after the relief, softened against its depth */
export const OVERLAY = 1;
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
}

/**
 * Sun depth (once per light setup) -> HDR relief -> soft overlay -> bloom -> grade. A render-priority `useFrame`, which
 * ThreeCanvas advances exactly once per Remotion frame. Never animate in here.
 */
const Post: React.FC<PostProps & { world: Uniforms; set?: SetDef }> = ({ bloom, exposure, vignette, floor, world, set }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const gl = useThree((s) => s.gl);
  const rig = useMemo(() => {
    const px = gl.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(2, px.x), h = Math.max(2, px.y);
    const rt = (d: number, samples = 0) =>
      new THREE.WebGLRenderTarget(Math.max(2, Math.round(w / d)), Math.max(2, Math.round(h / d)), {
        type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: samples > 0, samples,
      });
    const main = rt(1, 4);
    main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    const sun = new THREE.WebGLRenderTarget(SUN_SIZE, SUN_SIZE, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    sun.depthTexture = new THREE.DepthTexture(SUN_SIZE, SUN_SIZE, THREE.UnsignedIntType);
    const over = rt(1), comp = rt(1);
    const chain = DOWN.map((d) => [rt(d), rt(d)] as const);
    const texel = { value: new THREE.Vector2(1 / w, 1 / h) };
    const bright = quadMat(BRIGHT_FRAG, { tMap: { value: comp.texture }, uTexel: texel });
    const blur = quadMat(BLUR_FRAG, { tMap: { value: null }, uDir: { value: new THREE.Vector2() } });
    const compose = quadMat(COMP_FRAG, { tMap: { value: main.texture }, tOver: { value: over.texture } });
    const grade = quadMat(NYOS_GRADE, {
      tMap: { value: comp.texture },
      tB0: { value: chain[0][0].texture }, tB1: { value: chain[1][0].texture }, tB2: { value: chain[2][0].texture },
      uBloom: { value: 1 }, uExposure: { value: 1 }, uVignette: { value: 0.4 }, uFloor: { value: 0 }, uSeed: { value: 0 },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), grade);
    quad.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(quad);
    const sunScene = new THREE.Scene();
    let shade: THREE.ShaderMaterial;
    if (set) {
      const c = castersOf(set, world.uCut);
      shade = c.material;
      sunScene.add(c.group);
    } else {
      shade = new THREE.ShaderMaterial({ vertexShader: RELIEF_VERT, fragmentShader: SUN_FRAG, uniforms: { uCut: world.uCut }, side: THREE.DoubleSide });
      sunScene.add(terraceMeshes(shade));
    }
    const half = set?.sun.half ?? 37, aim = set?.sun.centre ?? [0, 0, 12];
    const sunCam = new THREE.OrthographicCamera(-half, half, half, -half, 1, 130);
    return { main, sun, over, comp, chain, bright, blur, compose, grade, texel, quad, scene, sunScene, sunCam, aim, shade, key: '', cam: new THREE.Camera() };
  }, [gl, width, height, world, set]);

  useEffect(
    () => () => {
      [rig.main, rig.sun].forEach((t) => t.depthTexture?.dispose());
      [rig.main, rig.sun, rig.over, rig.comp, ...rig.chain.flat()].forEach((t) => t.dispose());
      [rig.bright, rig.blur, rig.compose, rig.grade, rig.shade].forEach((m) => m.dispose());
      rig.quad.geometry.dispose();
    },
    [rig]
  );

  useFrame(({ gl: r, scene, camera }) => {
    const px = r.getDrawingBufferSize(new THREE.Vector2());
    if (px.x !== rig.main.width || px.y !== rig.main.height) {
      [rig.main, rig.over, rig.comp].forEach((t) => t.setSize(px.x, px.y));
      rig.chain.forEach((pair, i) => pair.forEach((t) => t.setSize(Math.round(px.x / DOWN[i]), Math.round(px.y / DOWN[i]))));
      rig.texel.value.set(1 / px.x, 1 / px.y);
    }
    r.setClearColor(0x000000, 0);
    const dir = world.uSunDir.value as THREE.Vector3;
    const key = `${dir.toArray().map((v) => v.toFixed(4))}|${world.uCut.value}`;
    if (key !== rig.key) {
      rig.key = key;
      const [ax, ay, az] = rig.aim;
      rig.sunCam.position.copy(dir).multiplyScalar(62).add(new THREE.Vector3(ax, ay, az));
      rig.sunCam.lookAt(ax, ay, az);
      rig.sunCam.updateMatrixWorld();
      r.setRenderTarget(rig.sun);
      r.clear();
      r.render(rig.sunScene, rig.sunCam);
      (world.uSunMat.value as THREE.Matrix4).multiplyMatrices(rig.sunCam.projectionMatrix, rig.sunCam.matrixWorldInverse);
      world.tSun.value = rig.sun.depthTexture;
      world.uSunTexel.value = 1 / SUN_SIZE;
    }
    const pass = (mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) => {
      rig.quad.material = mat;
      r.setRenderTarget(target);
      r.render(rig.scene, rig.cam);
    };
    (world.uSunView.value as THREE.Vector3).copy(dir).transformDirection(camera.matrixWorldInverse);
    camera.layers.set(0);
    r.setRenderTarget(rig.main);
    r.clear();
    r.render(scene, camera);
    world.tDepth.value = rig.main.depthTexture;
    (world.uRes.value as THREE.Vector2).copy(px);
    camera.layers.set(OVERLAY);
    r.setRenderTarget(rig.over);
    r.clear();
    r.render(scene, camera);
    camera.layers.set(0);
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

const Backdrop: React.FC<{ look: Look }> = ({ look }) => {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      quadMat(BACK_FRAG, { uTop: { value: null }, uBot: { value: null }, uGlow: { value: null }, uBand: { value: 0.6 } })
    );
    m.frustumCulled = false;
    m.renderOrder = -100;
    return m;
  }, []);
  const u = (mesh.material as THREE.ShaderMaterial).uniforms;
  u.uTop.value = look.back.top;
  u.uBot.value = look.back.bot;
  u.uGlow.value = look.back.glow;
  u.uBand.value = look.back.band;
  return <primitive object={mesh} />;
};

export interface NyosStageProps extends Partial<PostProps> {
  camera: CameraState;
  look: Look;
  /** Half section: everything in front of z = 0 is cut away */
  cut?: boolean;
  /** Another landscape from `sets.ts` instead of the Lake Nyos relief */
  set?: SetDef;
  time?: number;
  children: React.ReactNode;
}

/** Museum relief stage. `camera.fov` is authored for 9:16; landscape keeps the same vertical framing. */
export const NyosStage: React.FC<NyosStageProps> = ({
  camera, look, cut = false, set, time, children, bloom = 0.35, exposure = 1, vignette = 0.42, floor = 0.42,
}) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const t = time ?? frame / fps;
  const world = useMemo<Uniforms>(
    () => ({
      ...PALETTE,
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunView: { value: new THREE.Vector3() }, uSun: { value: null }, uSky: { value: null }, uGround: { value: null },
      uHazeCol: { value: null }, uHaze: { value: 0.01 }, uTime: { value: 0 }, uCut: { value: 0 },
      uSunMat: { value: new THREE.Matrix4() }, tSun: { value: null }, uSunTexel: { value: 1 / SUN_SIZE },
      tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uNear: { value: NEAR }, uFar: { value: FAR },
    }),
    []
  );
  world.uSunDir.value.set(...look.sunDir).normalize();
  world.uSun.value = look.sun;
  world.uSky.value = look.sky;
  world.uGround.value = look.ground;
  world.uHazeCol.value = look.hazeCol;
  world.uHaze.value = look.haze;
  world.uTime.value = t;
  world.uCut.value = cut ? 1 : 0;
  const ctx = useMemo(() => ({ world, time: t, camera }), [world, t, camera]);
  return (
    <AbsoluteFill style={{ backgroundColor: CHARCOAL }}>
      <ThreeCanvas
        width={width}
        height={height}
        flat
        gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
        camera={{ fov: camera.fov, near: NEAR, far: FAR, position: camera.position }}
      >
        <Rig camera={camera} />
        <Ctx.Provider value={ctx}>
          <Backdrop look={look} />
          {children}
        </Ctx.Provider>
        <Post bloom={bloom} exposure={exposure} vignette={vignette} floor={floor} world={world} set={set} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
