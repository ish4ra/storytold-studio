import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo } from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { lerp } from '../brain3d/Brain3DStage';
import { BLUR_FRAG } from '../cable3d/shaders';
import { BACK_FRAG, BRIGHT_FRAG, DOF_FRAG, GRADE_FRAG, QUAD_VERT, SLATE } from './shaders';

type Uniforms = Record<string, THREE.IUniform>;

/** One lighting state of the studio, in linear light */
export interface Mood {
  edge: Vec3;
  mid: Vec3;
  glow: Vec3;
  key: Vec3;
  fill: Vec3;
  bokeh: Vec3;
}
export const MOODS = {
  /** Slate pearl to champagne: the house light of this Short */
  sunlit: { edge: [0.017, 0.024, 0.044], mid: [0.040, 0.050, 0.080], glow: [0.285, 0.218, 0.140], key: [1.14, 0.98, 0.74], fill: [0.80, 0.94, 1.12], bokeh: [0.40, 0.27, 0.11] },
  /** A cooler, clearer morning for the mind and its crystal */
  morning: { edge: [0.016, 0.025, 0.052], mid: [0.032, 0.049, 0.090], glow: [0.165, 0.180, 0.205], key: [1.12, 1.0, 0.82], fill: [0.70, 0.92, 1.20], bokeh: [0.20, 0.28, 0.42] },
  /** The routine: still a lit room, only its warmth has gone */
  routine: { edge: [0.017, 0.021, 0.032], mid: [0.045, 0.053, 0.070], glow: [0.165, 0.175, 0.200], key: [0.70, 0.72, 0.78], fill: [0.62, 0.70, 0.82], bokeh: [0.08, 0.09, 0.11] },
  /** New Year's morning */
  jubilee: { edge: [0.026, 0.031, 0.052], mid: [0.085, 0.082, 0.100], glow: [0.52, 0.34, 0.155], key: [1.18, 1.02, 0.76], fill: [0.80, 0.95, 1.15], bokeh: [0.55, 0.36, 0.14] },
} satisfies Record<string, Mood>;
export const blendMood = (a: Mood, b: Mood, k: number): Mood =>
  Object.fromEntries(Object.keys(a).map((key) => {
    const x = a[key as keyof Mood], y = b[key as keyof Mood];
    return [key, x.map((v, i) => lerp(v, y[i], k))];
  })) as unknown as Mood;

interface StageCtx {
  world: Uniforms;
  time: number;
}
const Ctx = createContext<StageCtx | null>(null);
export const useStage = (): StageCtx => {
  const c = useContext(Ctx);
  if (!c) throw new Error('time3d: useStage outside TimeStage');
  return c;
};

const NEAR = 0.1;
const FAR = 60;
const DOWN = [4, 8, 20];
/** Meshes on this layer cast the key light's shadow */
export const CASTER = 1;
/** Crystal that bends what stands behind it: left out of the picture it refracts */
export const REFRACT = 2;
const KEY_DIR = new THREE.Vector3(-0.470, 0.690, 0.550).normalize();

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
    camera.layers.enable(REFRACT);
    camera.updateProjectionMatrix();
  });
  return null;
};

interface PostProps {
  bloom: number;
  exposure: number;
  flash: number;
  /** Distance to the sharp plane, and blur radius in pixels at 1080 wide */
  focus: number;
  aperture: number;
  /** Centre and radius of the area that receives shadows; radius 0 = none */
  shade: { at: Vec3; r: number };
  /** Something in the scene refracts */
  refract: boolean;
}
/**
 * Shadow depth -> picture behind the crystal -> HDR render -> lens blur -> bloom -> grade. A render-priority `useFrame`, which
 * ThreeCanvas advances exactly once per Remotion frame, so the output stays deterministic. Never animate in here.
 */
const Post: React.FC<PostProps & { world: Uniforms }> = ({ world, bloom, exposure, flash, focus, aperture, shade, refract }) => {
  const { width, height } = useVideoConfig();
  const gl = useThree((s) => s.gl);
  const rig = useMemo(() => {
    const px = gl.getDrawingBufferSize(new THREE.Vector2());
    const rt = (d: number, samples = 0, depth = d === 1) =>
      new THREE.WebGLRenderTarget(Math.max(2, Math.round(px.x / d)), Math.max(2, Math.round(px.y / d)), {
        type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: depth, samples,
      });
    const quadMat = (fragmentShader: string, uniforms: Uniforms) =>
      new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    const main = rt(1, 4), behind = rt(2, 0, true), dof = rt(2);
    for (const t of [main, behind]) {
      t.texture.generateMipmaps = true;
      t.texture.minFilter = THREE.LinearMipmapLinearFilter;
    }
    main.depthTexture = new THREE.DepthTexture(main.width, main.height, THREE.UnsignedIntType);
    const shadow = new THREE.WebGLRenderTarget(1536, 1536, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    shadow.depthTexture = new THREE.DepthTexture(1536, 1536, THREE.UnsignedIntType);
    const sun = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
    sun.layers.set(CASTER);
    const chain = DOWN.map((d) => [rt(d), rt(d)] as const), texel = { value: new THREE.Vector2(1 / main.width, 1 / main.height) };
    const bright = quadMat(BRIGHT_FRAG, { tMap: { value: main.texture }, uTexel: texel });
    const blur = quadMat(BLUR_FRAG, { tMap: { value: null }, uDir: { value: new THREE.Vector2() } });
    const lens = quadMat(DOF_FRAG, {
      tMap: { value: main.texture }, tDepth: { value: main.depthTexture }, uTexel: texel, uNear: { value: NEAR }, uFar: { value: FAR },
      uFocus: { value: 1 }, uAperture: { value: 0 }, uLod: { value: 0 },
    });
    const grade = quadMat(GRADE_FRAG, {
      tMap: { value: main.texture }, tDof: { value: dof.texture }, tB0: { value: chain[0][0].texture }, tB1: { value: chain[1][0].texture }, tB2: { value: chain[2][0].texture },
      uDof: { value: 0 }, uBloom: { value: 1 }, uExposure: { value: 1 }, uFlash: { value: 0 },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), grade), scene = new THREE.Scene();
    quad.frustumCulled = false;
    scene.add(quad);
    return { main, behind, dof, shadow, sun, depth: new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), chain, bright, blur, lens, grade, texel, quad, scene, cam: new THREE.Camera() };
  }, [gl, width, height]);
  useEffect(
    () => () => {
      [rig.main, rig.shadow].forEach((t) => t.depthTexture?.dispose());
      [rig.main, rig.behind, rig.dof, rig.shadow, ...rig.chain.flat()].forEach((t) => t.dispose());
      [rig.bright, rig.blur, rig.lens, rig.grade, rig.depth].forEach((m) => m.dispose());
      rig.quad.geometry.dispose();
    },
    [rig]
  );
  useFrame(({ gl: r, scene, camera }) => {
    const px = r.getDrawingBufferSize(new THREE.Vector2());
    if (px.x !== rig.main.width || px.y !== rig.main.height) {
      rig.main.setSize(px.x, px.y);
      [rig.behind, rig.dof].forEach((t) => t.setSize(Math.round(px.x / 2), Math.round(px.y / 2)));
      rig.chain.forEach((pair, i) => pair.forEach((t) => t.setSize(Math.round(px.x / DOWN[i]), Math.round(px.y / DOWN[i]))));
      rig.texel.value.set(1 / px.x, 1 / px.y);
    }
    const pass = (mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) => {
      rig.quad.material = mat;
      r.setRenderTarget(target);
      r.render(rig.scene, rig.cam);
    };
    world.uShadeOn.value = 0;
    world.tShade.value = null;
    world.tGrab.value = null;
    if (shade.r > 0) {
      const { sun } = rig, at = new THREE.Vector3(...shade.at);
      sun.left = sun.bottom = -shade.r;
      sun.right = sun.top = shade.r;
      sun.position.copy(at).addScaledVector(KEY_DIR, 15);
      sun.lookAt(at);
      sun.updateProjectionMatrix();
      sun.updateMatrixWorld();
      scene.overrideMaterial = rig.depth;
      r.setRenderTarget(rig.shadow);
      r.render(scene, sun);
      scene.overrideMaterial = null;
      (world.uShadeM.value as THREE.Matrix4).multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse);
      world.tShade.value = rig.shadow.depthTexture;
      world.uShadeOn.value = 1;
    }
    r.setClearColor(0x3b4559, 1);
    if (refract) {
      const res = world.uRes.value as THREE.Vector2, full = res.clone();
      camera.layers.disable(REFRACT);
      res.set(rig.behind.width, rig.behind.height);
      r.setRenderTarget(rig.behind);
      r.render(scene, camera);
      camera.layers.enable(REFRACT);
      res.copy(full);
      world.tGrab.value = rig.behind.texture;
    }
    r.setRenderTarget(rig.main);
    r.render(scene, camera);
    const on = aperture > 0.5;
    if (on) {
      const ap = (aperture * Math.min(px.x, px.y)) / 1080;
      rig.lens.uniforms.uFocus.value = focus;
      rig.lens.uniforms.uAperture.value = ap;
      rig.lens.uniforms.uLod.value = Math.max(0, Math.log2((ap * 1.5 * 1.8) / Math.sqrt(28)));
      pass(rig.lens, rig.dof);
    }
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
    u.uDof.value = on ? 1 : 0;
    u.uBloom.value = bloom;
    u.uExposure.value = exposure;
    u.uFlash.value = flash;
    pass(rig.grade, null);
  }, 1);
  return null;
};

const Backdrop: React.FC<{ gain: number; sun: number }> = ({ gain, sun }) => {
  const { world } = useStage();
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT, fragmentShader: BACK_FRAG, uniforms: { ...world, uBokehGain: { value: 0 }, uSun: { value: 0 } }, depthTest: false, depthWrite: false,
    }));
    m.frustumCulled = false;
    m.renderOrder = -100;
    return m;
  }, [world]);
  const u = (mesh.material as THREE.ShaderMaterial).uniforms;
  u.uBokehGain.value = gain;
  u.uSun.value = sun;
  return <primitive object={mesh} />;
};

export interface TimeStageProps extends Partial<PostProps> {
  camera: CameraState;
  children: React.ReactNode;
  mood?: Mood;
  /** Centre of the champagne light in screen space, and its size */
  glowAt?: Vec3;
  fog?: number;
  bokeh?: number;
  /** Strength of the window bars on the wall */
  sun?: number;
  /** Overrides the frame clock (thumbnails) */
  time?: number;
}

export const TimeStage: React.FC<TimeStageProps> = ({
  camera, children, mood = MOODS.sunlit, glowAt = [0.5, 0.60, 1], fog = 0.02, bokeh = 0.16, sun = 1, time, bloom = 0.55, exposure = 1, flash = 0, focus = 8, aperture = 7,
  shade = { at: [0, 0, 0], r: 3.2 }, refract = false,
}) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const dpr = typeof window === 'undefined' ? 1 : Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const t = time ?? frame / fps;
  const world = useMemo<Uniforms>(() => {
    const v = () => ({ value: new THREE.Vector3() });
    return {
      uTime: { value: 0 }, uPx: { value: 1 }, uFog: { value: 0 }, uRes: { value: new THREE.Vector2() }, uCam: v(), uBgEdge: v(), uBgMid: v(), uBgGlow: v(), uGlowAt: v(), uKey: v(), uFill: v(), uBokeh: v(),
      tShade: { value: null }, uShadeM: { value: new THREE.Matrix4() }, uShadeOn: { value: 0 }, tGrab: { value: null },
    };
  }, []);
  world.uTime.value = t;
  world.uFog.value = fog;
  world.uPx.value = (dpr * height) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  world.uRes.value.set(width * dpr, height * dpr);
  world.uCam.value.set(...camera.position);
  world.uGlowAt.value.set(...glowAt);
  ([['uBgEdge', mood.edge], ['uBgMid', mood.mid], ['uBgGlow', mood.glow], ['uKey', mood.key], ['uFill', mood.fill], ['uBokeh', mood.bokeh]] as [string, Vec3][])
    .forEach(([k, c]) => world[k].value.set(...c));
  return (
    <AbsoluteFill style={{ backgroundColor: SLATE }}>
      <ThreeCanvas
        width={width}
        height={height}
        flat
        gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
        camera={{ fov: camera.fov, near: NEAR, far: FAR, position: camera.position }}
      >
        <Rig camera={camera} />
        <Ctx.Provider value={{ world, time: t }}>
          <Backdrop gain={bokeh} sun={sun} />
          {children}
        </Ctx.Provider>
        <Post world={world} bloom={bloom} exposure={exposure} flash={flash} focus={focus} aperture={aperture} shade={shade} refract={refract} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
