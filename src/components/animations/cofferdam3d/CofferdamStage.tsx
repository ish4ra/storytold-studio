import React, { useEffect, useLayoutEffect, useMemo } from 'react';
import { AbsoluteFill, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { CofferdamModel, CofferdamState, SLATE } from './CofferdamModel';

/** Studio reflections for the steel: dark slate room, cool river softbox, warm amber strip */
function buildStudio(): THREE.Scene {
  const scene = new THREE.Scene();
  const panel = (color: string, power: number, size: [number, number], pos: Vec3) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(...size),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide })
    );
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  scene.background = new THREE.Color('#0d1c2b');
  panel('#dcecff', 5.5, [9, 5], [-7, 8, 7]);
  panel('#7fd3ff', 3.2, [4, 12], [-11, 1, 0]);
  panel('#ffb14a', 7, [3, 11], [10, 3, -5]);
  panel('#ffd9a6', 2.2, [10, 2], [5, 9, -9]);
  panel('#9fb6cc', 1.3, [16, 3], [0, -8, 6]);
  return scene;
}

const StudioRig: React.FC<{ camera: CameraState; exposure: number }> = ({ camera: c, exposure }) => {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;

  const env = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const rt = pmrem.fromScene(buildStudio(), 0.035);
    pmrem.dispose();
    return rt;
  }, [gl]);
  useEffect(() => () => env.dispose(), [env]);

  gl.localClippingEnabled = true;
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = exposure;
  scene.environment = env.texture;
  scene.environmentIntensity = 0.85;

  useLayoutEffect(() => {
    camera.position.set(...c.position);
    camera.up.set(0, 1, 0);
    camera.lookAt(...c.target);
    camera.fov = c.fov;
    camera.near = 1;
    camera.far = 80;
    camera.updateProjectionMatrix();
  });
  return null;
};

const KeyLight: React.FC = () => {
  const light = useMemo(() => {
    const l = new THREE.DirectionalLight('#fff3e2', 2.5);
    l.position.set(-6.5, 13, 9.5);
    l.target.position.set(0, 1.4, -1.8);
    l.castShadow = true;
    l.shadow.mapSize.set(2048, 2048);
    const cam = l.shadow.camera;
    cam.left = -7;
    cam.right = 7;
    cam.top = 8;
    cam.bottom = -7;
    cam.near = 2;
    cam.far = 34;
    l.shadow.bias = -0.0006;
    l.shadow.normalBias = 0.022;
    l.shadow.radius = 4;
    return l;
  }, []);
  useEffect(() => () => light.dispose(), [light]);
  return (
    <>
      <primitive object={light} />
      <primitive object={light.target} />
    </>
  );
};

/** Pixel position of a world point for the given camera (for crisp HTML annotations) */
export function project(c: CameraState, p: Vec3, width: number, height: number): [number, number] {
  const cam = new THREE.PerspectiveCamera(c.fov, width / height, 1, 80);
  cam.position.set(...c.position);
  cam.lookAt(...c.target);
  cam.updateMatrixWorld();
  const v = new THREE.Vector3(...p).project(cam);
  return [((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height];
}

/**
 * Architectural cutaway stage: slate void, faint drafting grid, studio-lit PBR diorama.
 * `camera.fov` is authored for 9:16; landscape keeps the same vertical framing.
 */
export const CofferdamStage: React.FC<{
  camera: CameraState;
  state: CofferdamState;
  exposure?: number;
  children?: React.ReactNode;
}> = ({ camera, state, exposure = 1.08, children }) => {
  const { width, height } = useVideoConfig();
  return (
    <AbsoluteFill style={{ backgroundColor: SLATE }}>
      <AbsoluteFill
        style={{
          background: [
            'radial-gradient(ellipse 80% 46% at 50% 47%, rgba(43,84,118,0.55) 0%, rgba(20,42,62,0.32) 45%, rgba(8,17,27,0) 78%)',
            'radial-gradient(ellipse 46% 26% at 88% 30%, rgba(245,158,11,0.10) 0%, rgba(245,158,11,0) 72%)',
          ].join(','),
        }}
      />
      <AbsoluteFill
        style={{
          backgroundImage:
            'linear-gradient(rgba(125,190,230,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(125,190,230,0.07) 1px, transparent 1px)',
          backgroundSize: '90px 90px',
          backgroundPosition: 'center',
          maskImage: 'radial-gradient(ellipse 75% 60% at 50% 46%, black 20%, transparent 88%)',
          WebkitMaskImage: 'radial-gradient(ellipse 75% 60% at 50% 46%, black 20%, transparent 88%)',
        }}
      />
      <ThreeCanvas
        width={width}
        height={height}
        shadows={{ type: THREE.PCFSoftShadowMap }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        camera={{ fov: camera.fov, near: 1, far: 80, position: camera.position }}
      >
        <StudioRig camera={camera} exposure={exposure} />
        <KeyLight />
        {/* Warm amber rim from behind, cool river fill from the left */}
        <directionalLight color="#ffb35a" intensity={1.35} position={[6, 7, -11]} />
        <directionalLight color="#4fc3ff" intensity={1.15} position={[-10, 3, 4]} />
        <hemisphereLight color="#9cc9ea" groundColor="#1a2430" intensity={0.5} />
        <CofferdamModel state={state} />
      </ThreeCanvas>
      {children}
    </AbsoluteFill>
  );
};
