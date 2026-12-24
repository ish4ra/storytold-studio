import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { BLUR_FRAG, BRIGHT_FRAG, DOF_FRAG, QUAD_VERT } from '../cable3d/shaders';
import { BACKDROP_FRAG, CHARCOAL, CORAL, GRADE_FRAG, lin, MINT } from './shaders';

interface StageCtx {
  /** Pixels per world unit at distance 1 */
  pxScale: number;
  time: number;
}
const StageContext = createContext<StageCtx>({ pxScale: 1000, time: 0 });
export const useStage = () => useContext(StageContext);

const NEAR = 0.02;
const FAR = 60;

let fontReady: Promise<unknown> | null = null;
/** Loads the bundled OFL Anton once, so the kinetic captions and thumbnails never fall back */
export function useAnton(): void {
  const [handle] = useState(() => delayRender('Loading Anton'));
  useEffect(() => {
    if (!fontReady) {
      fontReady = new FontFace('Anton', `url(${staticFile('fonts/anton/anton-latin-400-normal.woff2')}) format('woff2')`)
        .load()
        .then((f) => (document.fonts as unknown as { add: (x: FontFace) => void }).add(f))
        .catch(() => undefined);
    }
    fontReady.then(() => continueRender(handle));
  }, [handle]);
}

/** Reflections for the phone: black room, long softboxes, a mint and a coral kicker */
function buildStudio(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#050706');
  const panel = (color: string, power: number, size: [number, number], pos: Vec3) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(...size),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide })
    );
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  panel('#f2fff9', 9, [12, 1.4], [-3, 8, 5]);
  panel('#d8efe6', 3, [2, 12], [-9, 1, 4]);
  panel(MINT, 4, [2.4, 10], [10, 2, 3]);
  panel(CORAL, 3, [10, 1.2], [2, -7, -6]);
  return scene;
}

const Rig: React.FC<{ camera: CameraState; env: number }> = ({ camera: c, env }) => {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const rt = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const out = pmrem.fromScene(buildStudio(), 0.02);
    pmrem.dispose();
    return out;
  }, [gl]);
  useEffect(() => () => rt.dispose(), [rt]);
  scene.environment = rt.texture;
  scene.environmentIntensity = env;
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

const DOWN = [4, 8, 20];
const quadMat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });

interface PostProps {
  bloom: number;
  exposure: number;
  vignette: number;
  floor: number;
  /** Horizontal tearing for the voice-note glitch, in UV units */
  split: number;
  /** focus = distance to the sharp plane, aperture = far blur radius in px at 1080 wide */
  lens?: { focus: number; aperture: number };
}

/**
 * HDR render -> depth of field -> three-octave bloom -> grade. A render-priority `useFrame`, which
 * ThreeCanvas advances exactly once per Remotion frame, so the output stays deterministic.
 */
const Post: React.FC<PostProps> = ({ bloom, exposure, vignette, floor, split, lens }) => {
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
    main.texture.generateMipmaps = true;
    main.texture.minFilter = THREE.LinearMipmapLinearFilter;
    main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    const dof = rt(2);
    const chain = DOWN.map((d) => [rt(d), rt(d)] as const);
    const texel = { value: new THREE.Vector2(1 / w, 1 / h) };
    const bright = quadMat(BRIGHT_FRAG, { tMap: { value: main.texture }, uTexel: texel });
    const blur = quadMat(BLUR_FRAG, { tMap: { value: null }, uDir: { value: new THREE.Vector2() } });
    const lensMat = quadMat(DOF_FRAG, {
      tMap: { value: main.texture },
      tDepth: { value: main.depthTexture },
      uTexel: texel,
      uNear: { value: NEAR },
      uFar: { value: FAR },
      uFocus: { value: 1 },
      uAperture: { value: 0 },
      uLod: { value: 0 },
    });
    const grade = quadMat(GRADE_FRAG, {
      tMap: { value: main.texture },
      tDof: { value: dof.texture },
      tB0: { value: chain[0][0].texture },
      tB1: { value: chain[1][0].texture },
      tB2: { value: chain[2][0].texture },
      uDof: { value: 0 },
      uBloom: { value: 1 },
      uExposure: { value: 1 },
      uVignette: { value: 0.6 },
      uFloor: { value: 0 },
      uSeed: { value: 0 },
      uSplit: { value: 0 },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), grade);
    quad.frustumCulled = false;
    const quadScene = new THREE.Scene();
    quadScene.add(quad);
    return { main, dof, chain, bright, blur, lensMat, grade, texel, quad, quadScene, cam: new THREE.Camera() };
  }, [gl, width, height]);

  useEffect(
    () => () => {
      rig.main.depthTexture?.dispose();
      [rig.main, rig.dof, ...rig.chain.flat()].forEach((t) => t.dispose());
      [rig.bright, rig.blur, rig.lensMat, rig.grade].forEach((m) => m.dispose());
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
      r.render(rig.quadScene, rig.cam);
    };
    r.setRenderTarget(rig.main);
    r.render(scene, camera);
    const useLens = Boolean(lens && lens.aperture > 0.5);
    if (lens && useLens) {
      const ap = (lens.aperture * Math.min(px.x, px.y)) / 1080;
      rig.lensMat.uniforms.uFocus.value = lens.focus;
      rig.lensMat.uniforms.uAperture.value = ap;
      rig.lensMat.uniforms.uLod.value = Math.max(0, Math.log2((ap * 1.5 * 1.8) / Math.sqrt(28)));
      pass(rig.lensMat, rig.dof);
    }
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
    u.uDof.value = useLens ? 1 : 0;
    u.uBloom.value = bloom;
    u.uExposure.value = exposure;
    u.uVignette.value = vignette;
    u.uFloor.value = floor;
    u.uSplit.value = split;
    u.uSeed.value = (frame * 7) % 101;
    pass(rig.grade, null);
  }, 1);
  return null;
};

export interface Room {
  /** Mint and coral light on the back wall: gain and screen position (0..1) */
  mint?: number;
  coral?: number;
  mintPos?: [number, number];
  coralPos?: [number, number];
}

const Backdrop: React.FC<{ room: Room; aspect: number }> = ({ room, aspect }) => {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      quadMat(BACKDROP_FRAG, {
        uBase: { value: lin('#080b0a') },
        uGlowA: { value: new THREE.Vector3() },
        uGlowB: { value: new THREE.Vector3() },
        uPos: { value: new THREE.Vector4() },
        uAspect: { value: 1 },
      })
    );
    m.frustumCulled = false;
    m.renderOrder = -100;
    return m;
  }, []);
  const u = (mesh.material as THREE.ShaderMaterial).uniforms;
  u.uGlowA.value.copy(lin(MINT, room.mint ?? 0.012));
  u.uGlowB.value.copy(lin(CORAL, room.coral ?? 0));
  u.uPos.value.set(...(room.mintPos ?? [0.6, 0.6]), ...(room.coralPos ?? [0.4, 0.45]));
  u.uAspect.value = aspect;
  return <primitive object={mesh} />;
};

export interface VoiceStageProps extends Partial<PostProps> {
  camera: CameraState;
  children: React.ReactNode;
  room?: Room;
  env?: number;
}

export const VoiceStage: React.FC<VoiceStageProps> = ({
  camera,
  children,
  room = {},
  env = 0.8,
  bloom = 0.7,
  exposure = 1,
  vignette = 0.45,
  floor = 0.3,
  split = 0,
  lens,
}) => {
  useAnton();
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  // `fov` is authored for 9:16; landscape keeps the same vertical framing
  const pxScale = (dpr * height) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  const ctx = useMemo(() => ({ pxScale, time: frame / fps }), [pxScale, frame, fps]);
  return (
    <AbsoluteFill style={{ backgroundColor: CHARCOAL }}>
      <ThreeCanvas
        width={width}
        height={height}
        flat
        gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
        camera={{ fov: camera.fov, near: NEAR, far: FAR, position: camera.position }}
      >
        <Rig camera={camera} env={env} />
        <StageContext.Provider value={ctx}>
          <Backdrop room={room} aspect={width / height} />
          {children}
        </StageContext.Provider>
        <Post bloom={bloom} exposure={exposure} vignette={vignette} floor={floor} split={split} lens={lens} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
