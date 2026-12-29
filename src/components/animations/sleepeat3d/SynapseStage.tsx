import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { lerp } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { BLUR_FRAG, DOF_FRAG } from '../cable3d/shaders';
import { BACK_FRAG, BRIGHT_FRAG, GRADE_FRAG, QUAD_VERT, SLATE } from './shaders';

type Uniforms = Record<string, THREE.IUniform>;

/** One lighting state of the studio, in linear light */
export interface Mood {
  edge: Vec3;
  mid: Vec3;
  glow: Vec3;
  key: Vec3;
  fill: Vec3;
  rim: Vec3;
  bokeh: Vec3;
}
export const MOODS = {
  studio: { edge: [0.040, 0.066, 0.115], mid: [0.105, 0.170, 0.275], glow: [0.36, 0.49, 0.66], key: [1.06, 1.0, 0.93], fill: [0.62, 0.80, 1.05], rim: [0.95, 1.0, 1.08], bokeh: [0.62, 0.42, 0.50] },
  aqua: { edge: [0.012, 0.085, 0.130], mid: [0.035, 0.230, 0.320], glow: [0.26, 0.66, 0.74], key: [0.98, 1.02, 1.0], fill: [0.45, 0.95, 1.10], rim: [0.80, 1.05, 1.10], bokeh: [0.45, 0.75, 0.82] },
  stress: { edge: [0.050, 0.044, 0.105], mid: [0.165, 0.140, 0.280], glow: [0.60, 0.50, 0.70], key: [1.16, 0.98, 0.78], fill: [1.05, 0.55, 0.36], rim: [1.10, 0.95, 0.90], bokeh: [0.85, 0.45, 0.42] },
  alarm: { edge: [0.070, 0.045, 0.085], mid: [0.220, 0.150, 0.230], glow: [0.72, 0.60, 0.68], key: [1.08, 1.0, 0.98], fill: [1.0, 0.45, 0.55], rim: [1.10, 0.92, 0.95], bokeh: [0.80, 0.28, 0.36] },
  pearl: { edge: [0.040, 0.072, 0.130], mid: [0.110, 0.185, 0.300], glow: [0.44, 0.58, 0.74], key: [1.06, 1.02, 0.98], fill: [0.70, 0.88, 1.08], rim: [1.0, 1.05, 1.10], bokeh: [0.75, 0.82, 0.92] },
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
  if (!c) throw new Error('sleepeat3d: useStage outside SynapseStage');
  return c;
};

/** Bundled OFL faces: a render waits for them, so it can never fall back to a system font */
const FACES = { Oswald: ['oswald/oswald-latin-700-normal.woff2', '200 900'], 'Passion One': ['passion-one/passion-one-latin-900-normal.woff2', '900'] } as const;
const loading: Partial<Record<keyof typeof FACES, Promise<unknown>>> = {};
export function useFace(name: keyof typeof FACES): void {
  const [handle] = useState(() => delayRender(`Loading ${name}`));
  useEffect(() => {
    const [file, weight] = FACES[name];
    loading[name] ??= new FontFace(name, `url(${staticFile(`fonts/${file}`)}) format('woff2')`, { weight }).load().then((f) => (document.fonts as unknown as { add: (x: FontFace) => void }).add(f));
    loading[name]!.then(() => continueRender(handle));
  }, [handle, name]);
}

const NEAR = 0.1;
const FAR = 60;
const DOWN = [4, 8, 20];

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
  });
  return null;
};

interface PostProps {
  bloom: number;
  exposure: number;
  vignette: number;
  flash: number;
  /** Distance to the sharp plane, and blur radius in pixels at 1080 wide */
  focus: number;
  aperture: number;
}
/**
 * HDR render -> lens blur -> bloom -> grade. A render-priority `useFrame`, which ThreeCanvas advances exactly once per
 * Remotion frame, so the output stays deterministic. Never animate in here.
 */
const Post: React.FC<PostProps> = ({ bloom, exposure, vignette, flash, focus, aperture }) => {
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
    const main = rt(1, 4), dof = rt(2);
    main.texture.generateMipmaps = true;
    main.texture.minFilter = THREE.LinearMipmapLinearFilter;
    main.depthTexture = new THREE.DepthTexture(main.width, main.height, THREE.UnsignedIntType);
    const chain = DOWN.map((d) => [rt(d), rt(d)] as const), texel = { value: new THREE.Vector2(1 / main.width, 1 / main.height) };
    const bright = quadMat(BRIGHT_FRAG, { tMap: { value: main.texture }, uTexel: texel });
    const blur = quadMat(BLUR_FRAG, { tMap: { value: null }, uDir: { value: new THREE.Vector2() } });
    const lens = quadMat(DOF_FRAG, {
      tMap: { value: main.texture }, tDepth: { value: main.depthTexture }, uTexel: texel, uNear: { value: NEAR }, uFar: { value: FAR },
      uFocus: { value: 1 }, uAperture: { value: 0 }, uLod: { value: 0 },
    });
    const grade = quadMat(GRADE_FRAG, {
      tMap: { value: main.texture }, tDof: { value: dof.texture }, tB0: { value: chain[0][0].texture }, tB1: { value: chain[1][0].texture }, tB2: { value: chain[2][0].texture },
      uDof: { value: 0 }, uBloom: { value: 1 }, uExposure: { value: 1 }, uVignette: { value: 0 }, uFlash: { value: 0 },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), grade), scene = new THREE.Scene();
    quad.frustumCulled = false;
    scene.add(quad);
    return { main, dof, chain, bright, blur, lens, grade, texel, quad, scene, cam: new THREE.Camera() };
  }, [gl, width, height]);
  useEffect(
    () => () => {
      rig.main.depthTexture?.dispose();
      [rig.main, rig.dof, ...rig.chain.flat()].forEach((t) => t.dispose());
      [rig.bright, rig.blur, rig.lens, rig.grade].forEach((m) => m.dispose());
      rig.quad.geometry.dispose();
    },
    [rig]
  );
  useFrame(({ gl: r, scene, camera }) => {
    const px = r.getDrawingBufferSize(new THREE.Vector2());
    if (px.x !== rig.main.width || px.y !== rig.main.height) {
      rig.main.setSize(px.x, px.y);
      rig.dof.setSize(Math.round(px.x / 2), Math.round(px.y / 2));
      rig.chain.forEach((pair, i) => pair.forEach((t) => t.setSize(Math.round(px.x / DOWN[i]), Math.round(px.y / DOWN[i]))));
      rig.texel.value.set(1 / px.x, 1 / px.y);
    }
    const pass = (mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) => {
      rig.quad.material = mat;
      r.setRenderTarget(target);
      r.render(rig.scene, rig.cam);
    };
    r.setClearColor(0x334155, 1);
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
    u.uVignette.value = vignette;
    u.uFlash.value = flash;
    pass(rig.grade, null);
  }, 1);
  return null;
};

const Backdrop: React.FC<{ gain: number }> = ({ gain }) => {
  const { world } = useStage();
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT, fragmentShader: BACK_FRAG, uniforms: { ...world, uBokehGain: { value: 0 } }, depthTest: false, depthWrite: false,
    }));
    m.frustumCulled = false;
    m.renderOrder = -100;
    return m;
  }, [world]);
  (mesh.material as THREE.ShaderMaterial).uniforms.uBokehGain.value = gain;
  return <primitive object={mesh} />;
};

export interface SynapseStageProps extends Partial<PostProps> {
  camera: CameraState;
  children: React.ReactNode;
  mood?: Mood;
  /** Centre of the pearl light in screen space, and its size */
  glowAt?: Vec3;
  fog?: number;
  bokeh?: number;
  /** Overrides the frame clock (thumbnails) */
  time?: number;
}

export const SynapseStage: React.FC<SynapseStageProps> = ({
  camera, children, mood = MOODS.studio, glowAt = [0.5, 0.60, 1], fog = 0.055, bokeh = 0.30, time, bloom = 0.55, exposure = 1, vignette = 0.10, flash = 0, focus = 5, aperture = 9,
}) => {
  useFace('Oswald');
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const dpr = typeof window === 'undefined' ? 1 : Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const t = time ?? frame / fps;
  const world = useMemo<Uniforms>(() => {
    const v = () => ({ value: new THREE.Vector3() });
    return { uTime: { value: 0 }, uPx: { value: 1 }, uFog: { value: 0 }, uRes: { value: new THREE.Vector2() }, uCam: v(), uBgEdge: v(), uBgMid: v(), uBgGlow: v(), uGlowAt: v(), uKey: v(), uFill: v(), uRim: v(), uBokeh: v() };
  }, []);
  world.uTime.value = t;
  world.uFog.value = fog;
  world.uPx.value = (dpr * height) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  world.uRes.value.set(width * dpr, height * dpr);
  world.uCam.value.set(...camera.position);
  world.uGlowAt.value.set(...glowAt);
  ([['uBgEdge', mood.edge], ['uBgMid', mood.mid], ['uBgGlow', mood.glow], ['uKey', mood.key], ['uFill', mood.fill], ['uRim', mood.rim], ['uBokeh', mood.bokeh]] as [string, Vec3][])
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
          <Backdrop gain={bokeh} />
          {children}
        </Ctx.Provider>
        <Post bloom={bloom} exposure={exposure} vignette={vignette} flash={flash} focus={focus} aperture={aperture} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
