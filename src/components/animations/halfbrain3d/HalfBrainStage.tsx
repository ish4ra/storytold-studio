import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { CameraState } from '../brain3d/Brain3DStage';
import {
  BACKDROP_FRAG,
  BLUR_FRAG,
  BRIGHT_FRAG,
  GRADE_FRAG,
  lin,
  OBSIDIAN,
  QUAD_VERT,
} from './materials';

interface StageCtx {
  /** Pixels per world unit at distance 1 (perspective-correct point sizes) */
  pxScale: number;
  time: number;
}
const StageContext = createContext<StageCtx>({ pxScale: 1000, time: 0 });
export const useStage = () => useContext(StageContext);

export const PLAYFAIR = 'Playfair Display';
let fontsReady: Promise<unknown> | null = null;

/** Loads the bundled OFL serif once, so captions and thumbnails never fall back to a system font */
export function usePlayfair(): void {
  const [handle] = useState(() => delayRender('Loading Playfair Display'));
  useEffect(() => {
    if (!fontsReady) {
      fontsReady = Promise.all(
        ([600, 800, 900] as const).map((w) =>
          new FontFace(
            PLAYFAIR,
            `url(${staticFile(`fonts/playfair-display/playfair-display-latin-${w}-normal.woff2`)}) format('woff2')`,
            { weight: String(w) }
          )
            .load()
            .then((f) => (document.fonts as unknown as { add: (x: FontFace) => void }).add(f))
        )
      ).catch(() => undefined);
    }
    fontsReady.then(() => continueRender(handle));
  }, [handle]);
}

const CameraRig: React.FC<CameraState> = ({ position, target, fov, roll = 0 }) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  useLayoutEffect(() => {
    camera.position.set(...position);
    camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    camera.lookAt(...target);
    camera.fov = fov;
    camera.near = 0.02;
    camera.far = 60;
    camera.updateProjectionMatrix();
  });
  return null;
};

/** Bloom octaves: fraction of full resolution */
const DOWN = [4, 8, 20];

const quadMat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });

/**
 * HDR render -> three-octave bloom -> filmic grade. Uses a render-priority `useFrame`, which
 * ThreeCanvas advances exactly once per Remotion frame, so the output stays deterministic.
 */
const Post: React.FC<{ bloom: number; exposure: number; vignette: number; floor: number }> = ({ bloom, exposure, vignette, floor }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const gl = useThree((s) => s.gl);

  const rig = useMemo(() => {
    const px = gl.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(2, px.x);
    const h = Math.max(2, px.y);
    const rt = (d: number, samples = 0) =>
      new THREE.WebGLRenderTarget(Math.max(2, Math.round(w / d)), Math.max(2, Math.round(h / d)), {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: d === 1,
        samples,
      });
    const main = rt(1, 4);
    const chain = DOWN.map((d) => [rt(d), rt(d)] as const);
    const bright = quadMat(BRIGHT_FRAG, { tMap: { value: main.texture }, uTexel: { value: new THREE.Vector2(1 / w, 1 / h) } });
    const blur = quadMat(BLUR_FRAG, { tMap: { value: null }, uDir: { value: new THREE.Vector2() } });
    const grade = quadMat(GRADE_FRAG, {
      tMap: { value: main.texture },
      tB0: { value: chain[0][0].texture },
      tB1: { value: chain[1][0].texture },
      tB2: { value: chain[2][0].texture },
      uBloom: { value: 1 },
      uExposure: { value: 1 },
      uVignette: { value: 0.6 },
      uFloor: { value: 0 },
      uSeed: { value: 0 },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), grade);
    quad.frustumCulled = false;
    const quadScene = new THREE.Scene();
    quadScene.add(quad);
    return { main, chain, bright, blur, grade, quad, quadScene, cam: new THREE.Camera() };
  }, [gl, width, height]);

  useEffect(
    () => () => {
      rig.main.dispose();
      rig.chain.forEach(([a, b]) => {
        a.dispose();
        b.dispose();
      });
      [rig.bright, rig.blur, rig.grade].forEach((m) => m.dispose());
      rig.quad.geometry.dispose();
    },
    [rig]
  );

  useFrame(({ gl: r, scene, camera }) => {
    const px = r.getDrawingBufferSize(new THREE.Vector2());
    if (px.x !== rig.main.width || px.y !== rig.main.height) {
      rig.main.setSize(px.x, px.y);
      rig.chain.forEach((pair, i) => pair.forEach((t) => t.setSize(Math.round(px.x / DOWN[i]), Math.round(px.y / DOWN[i]))));
      rig.bright.uniforms.uTexel.value.set(1 / px.x, 1 / px.y);
    }
    const pass = (mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) => {
      rig.quad.material = mat;
      r.setRenderTarget(target);
      r.render(rig.quadScene, rig.cam);
    };
    r.setRenderTarget(rig.main);
    r.render(scene, camera);
    let src: THREE.WebGLRenderTarget | null = null;
    rig.chain.forEach(([a, b]) => {
      if (!src) {
        pass(rig.bright, a);
      } else {
        rig.blur.uniforms.tMap.value = src.texture;
        rig.blur.uniforms.uDir.value.set(0, 0);
        pass(rig.blur, a);
      }
      for (let i = 0; i < 2; i++) {
        const k = 1 + i;
        rig.blur.uniforms.tMap.value = a.texture;
        rig.blur.uniforms.uDir.value.set(k / a.width, 0);
        pass(rig.blur, b);
        rig.blur.uniforms.tMap.value = b.texture;
        rig.blur.uniforms.uDir.value.set(0, k / a.height);
        pass(rig.blur, a);
      }
      src = a;
    });
    rig.grade.uniforms.uBloom.value = bloom;
    rig.grade.uniforms.uExposure.value = exposure;
    rig.grade.uniforms.uVignette.value = vignette;
    rig.grade.uniforms.uFloor.value = floor;
    rig.grade.uniforms.uSeed.value = (frame * 7) % 101;
    pass(rig.grade, null);
  }, 1);
  return null;
};

const Backdrop: React.FC<{ haze: number; hazePos: [number, number]; hazeColor: string; aspect: number }> = ({
  haze,
  hazePos,
  hazeColor,
  aspect,
}) => {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      quadMat(BACKDROP_FRAG, {
        uBg: { value: lin(OBSIDIAN) },
        uHaze: { value: new THREE.Vector3() },
        uHazeAmt: { value: 0 },
        uHazePos: { value: new THREE.Vector2(0.5, 0.55) },
        uAspect: { value: 1 },
      })
    );
    m.frustumCulled = false;
    m.renderOrder = -100;
    return m;
  }, []);
  const u = (mesh.material as THREE.ShaderMaterial).uniforms;
  u.uHaze.value.copy(lin(hazeColor));
  u.uHazeAmt.value = haze;
  u.uHazePos.value.set(...hazePos);
  u.uAspect.value = aspect;
  return <primitive object={mesh} />;
};

export const HalfBrainStage: React.FC<{
  camera: CameraState;
  children: React.ReactNode;
  bloom?: number;
  exposure?: number;
  vignette?: number;
  floor?: number;
  haze?: number;
  hazePos?: [number, number];
  hazeColor?: string;
}> = ({
  camera,
  children,
  bloom = 0.75,
  exposure = 1,
  vignette = 0.6,
  floor = 0.45,
  haze = 0.1,
  hazePos = [0.5, 0.56],
  hazeColor = '#9A4A12',
}) => {
  usePlayfair();
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  const pxScale = (dpr * height) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  const ctx = useMemo(() => ({ pxScale, time: frame / fps }), [pxScale, frame, fps]);
  return (
    <AbsoluteFill style={{ backgroundColor: OBSIDIAN }}>
      <ThreeCanvas
        width={width}
        height={height}
        flat
        gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
        camera={{ fov: camera.fov, near: 0.02, far: 60, position: camera.position }}
      >
        <CameraRig {...camera} />
        <StageContext.Provider value={ctx}>
          <Backdrop haze={haze} hazePos={hazePos} hazeColor={hazeColor} aspect={width / height} />
          {children}
        </StageContext.Provider>
        <Post bloom={bloom} exposure={exposure} vignette={vignette} floor={floor} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
