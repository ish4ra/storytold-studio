import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo } from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { BLUR_FRAG } from '../cable3d/shaders';
import { BRIGHT_FRAG, GRADE_FRAG, NAVY, QUAD_VERT } from './shaders';

type Uniforms = Record<string, THREE.IUniform>;
export type UniformValue = number | THREE.Vector3 | THREE.Vector4 | THREE.Texture | THREE.Matrix4;

interface StageCtx {
  world: Uniforms;
  time: number;
}
const Ctx = createContext<StageCtx | null>(null);
export const useStage = (): StageCtx => {
  const c = useContext(Ctx);
  if (!c) throw new Error('dogs3d: useStage outside DogsStage');
  return c;
};

const NEAR = 0.05;
const FAR = 90;
const DOWN = [4, 8, 20];
/** Soft volumetric light lives on this layer and is drawn at quarter size */
const HAZE = 1;

const Rig: React.FC<{ camera: CameraState; world: Uniforms }> = ({ camera: c, world }) => {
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
    (world.uInvPV.value as THREE.Matrix4).multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
  });
  return null;
};

interface PostProps {
  bloom: number;
  exposure: number;
  vignette: number;
  floor: number;
  haze: boolean;
}

/**
 * HDR render + quarter-size haze -> three-octave bloom -> grade. A render-priority `useFrame`, which ThreeCanvas
 * advances exactly once per Remotion frame, so the output stays deterministic. Never animate in here.
 */
const Post: React.FC<PostProps> = ({ bloom, exposure, vignette, floor, haze }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const gl = useThree((s) => s.gl);
  const rig = useMemo(() => {
    const px = gl.getDrawingBufferSize(new THREE.Vector2());
    const rt = (d: number, samples = 0) =>
      new THREE.WebGLRenderTarget(Math.max(2, Math.round(px.x / d)), Math.max(2, Math.round(px.y / d)), {
        type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: d === 1, samples,
      });
    const quadMat = (fragmentShader: string, uniforms: Uniforms) =>
      new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    const main = rt(1, 4), fog = rt(4);
    const chain = DOWN.map((d) => [rt(d), rt(d)] as const);
    const bright = quadMat(BRIGHT_FRAG, { tMap: { value: main.texture }, uTexel: { value: new THREE.Vector2(1 / main.width, 1 / main.height) } });
    const blur = quadMat(BLUR_FRAG, { tMap: { value: null }, uDir: { value: new THREE.Vector2() } });
    const grade = quadMat(GRADE_FRAG, {
      tMap: { value: main.texture }, tHaze: { value: fog.texture },
      tB0: { value: chain[0][0].texture }, tB1: { value: chain[1][0].texture }, tB2: { value: chain[2][0].texture },
      uBloom: { value: 1 }, uExposure: { value: 1 }, uVignette: { value: 0.5 }, uFloor: { value: 0 }, uSeed: { value: 0 }, uHazeOn: { value: 0 },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), grade);
    quad.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(quad);
    return { main, fog, chain, bright, blur, grade, quad, scene, cam: new THREE.Camera() };
  }, [gl, width, height]);
  useEffect(
    () => () => {
      [rig.main, rig.fog, ...rig.chain.flat()].forEach((t) => t.dispose());
      [rig.bright, rig.blur, rig.grade].forEach((m) => m.dispose());
      rig.quad.geometry.dispose();
    },
    [rig]
  );
  useFrame(({ gl: r, scene, camera }) => {
    const px = r.getDrawingBufferSize(new THREE.Vector2());
    if (px.x !== rig.main.width || px.y !== rig.main.height) {
      rig.main.setSize(px.x, px.y);
      rig.fog.setSize(Math.round(px.x / 4), Math.round(px.y / 4));
      rig.chain.forEach((pair, i) => pair.forEach((t) => t.setSize(Math.round(px.x / DOWN[i]), Math.round(px.y / DOWN[i]))));
      rig.bright.uniforms.uTexel.value.set(1 / px.x, 1 / px.y);
    }
    const pass = (mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) => {
      rig.quad.material = mat;
      r.setRenderTarget(target);
      r.render(rig.scene, rig.cam);
    };
    const smooth = (a: THREE.WebGLRenderTarget, b: THREE.WebGLRenderTarget, rounds: number) => {
      for (let i = 0; i < rounds; i++) {
        rig.blur.uniforms.tMap.value = a.texture;
        rig.blur.uniforms.uDir.value.set((1 + i) / a.width, 0);
        pass(rig.blur, b);
        rig.blur.uniforms.tMap.value = b.texture;
        rig.blur.uniforms.uDir.value.set(0, (1 + i) / a.height);
        pass(rig.blur, a);
      }
    };
    r.setClearColor(0x000000, 1);
    camera.layers.set(0);
    r.setRenderTarget(rig.main);
    r.render(scene, camera);
    if (haze) {
      camera.layers.set(HAZE);
      r.setRenderTarget(rig.fog);
      r.render(scene, camera);
      camera.layers.set(0);
      smooth(rig.fog, rig.chain[0][1], 2);
    }
    let src: THREE.WebGLRenderTarget | null = null;
    rig.chain.forEach(([a, b]) => {
      if (!src) pass(rig.bright, a);
      else {
        rig.blur.uniforms.tMap.value = src.texture;
        rig.blur.uniforms.uDir.value.set(0, 0);
        pass(rig.blur, a);
      }
      smooth(a, b, 2);
      src = a;
    });
    const u = rig.grade.uniforms;
    u.uBloom.value = bloom;
    u.uExposure.value = exposure;
    u.uVignette.value = vignette;
    u.uFloor.value = floor;
    u.uHazeOn.value = haze ? 1 : 0;
    u.uSeed.value = (frame * 7) % 101;
    pass(rig.grade, null);
  }, 1);
  return null;
};

export interface DogsStageProps extends Partial<PostProps> {
  camera: CameraState;
  children: React.ReactNode;
  /** Overrides the frame clock (thumbnails) */
  time?: number;
}

export const DogsStage: React.FC<DogsStageProps> = ({ camera, children, time, bloom = 0.8, exposure = 1, vignette = 0.45, floor = 0.35, haze = false }) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  // The canvas never drops below one pixel per CSS pixel, so reduced-scale previews must not shrink the points
  const dpr = typeof window === 'undefined' ? 1 : Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const t = time ?? frame / fps;
  const world = useMemo<Uniforms>(() => ({ uTime: { value: 0 }, uPx: { value: 1 }, uCam: { value: new THREE.Vector3() }, uInvPV: { value: new THREE.Matrix4() } }), []);
  world.uTime.value = t;
  // `fov` is authored for 9:16; landscape keeps the same vertical framing
  world.uPx.value = (0.5 * dpr * height) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  (world.uCam.value as THREE.Vector3).set(...camera.position);
  return (
    <AbsoluteFill style={{ backgroundColor: NAVY }}>
      <ThreeCanvas
        width={width}
        height={height}
        flat
        gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
        camera={{ fov: camera.fov, near: NEAR, far: FAR, position: camera.position }}
      >
        <Rig camera={camera} world={world} />
        <Ctx.Provider value={{ world, time: t }}>{children}</Ctx.Provider>
        <Post bloom={bloom} exposure={exposure} vignette={vignette} floor={floor} haze={haze} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};

export interface PrimProps {
  geo: THREE.BufferGeometry;
  vert: string;
  frag: string;
  u?: Record<string, UniformValue>;
  points?: boolean;
  /** 'add' = light, 'veil' = soft shade, 'solid' = opaque */
  blend?: 'add' | 'veil' | 'solid';
  /** Light that solid things in front may hide */
  hidden?: boolean;
  double?: boolean;
  order?: number;
  haze?: boolean;
  position?: Vec3;
  rotation?: Vec3;
  scale?: number | Vec3;
}

/** One object, one shader: `u` is copied into its uniforms every frame, the world uniforms are shared */
export const Prim: React.FC<PrimProps> = ({ geo, vert, frag, u = {}, points = false, blend = 'solid', hidden = true, double = false, order, haze = false, position = [0, 0, 0], rotation = [0, 0, 0], scale = 1 }) => {
  const { world } = useStage();
  const obj = useMemo(() => {
    const uniforms: Uniforms = { ...world };
    for (const k of Object.keys(u)) uniforms[k] = { value: u[k] };
    const solid = blend === 'solid';
    const mat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, uniforms, transparent: !solid, depthWrite: solid, depthTest: hidden,
      blending: blend === 'add' ? THREE.CustomBlending : THREE.NormalBlending, side: double ? THREE.DoubleSide : THREE.FrontSide,
    });
    if (blend === 'add') {
      mat.blendSrc = THREE.OneFactor;
      mat.blendDst = THREE.OneFactor;
    }
    const o = points ? new THREE.Points(geo, mat) : new THREE.Mesh(geo, mat);
    o.frustumCulled = false;
    o.renderOrder = order ?? (blend === 'add' ? 10 : blend === 'veil' ? 5 : 0);
    if (haze) o.layers.set(HAZE);
    return o;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo, vert, frag, points, blend, hidden, double, order, haze, world]);
  useEffect(() => () => (obj.material as THREE.Material).dispose(), [obj]);
  const un = (obj.material as THREE.ShaderMaterial).uniforms;
  for (const k of Object.keys(u)) un[k].value = u[k];
  obj.position.set(...position);
  obj.rotation.set(...rotation);
  if (typeof scale === 'number') obj.scale.setScalar(scale);
  else obj.scale.set(...scale);
  return <primitive object={obj} />;
};
