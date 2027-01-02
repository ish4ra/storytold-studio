import React, { useLayoutEffect } from 'react';
import { AbsoluteFill, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { CHARCOAL, MolassesModel, MolassesState } from './MolassesModel';

const StudioRig: React.FC<{ camera: CameraState; exposure: number }> = ({ camera: c, exposure }) => {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;

  gl.localClippingEnabled = true;
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = exposure;

  useLayoutEffect(() => {
    camera.position.set(...c.position);
    camera.up.set(0, 1, 0);
    camera.lookAt(...c.target);
    camera.fov = c.fov;
    camera.near = 0.2;
    camera.far = 140;
    camera.updateProjectionMatrix();
  });
  return null;
};

/** Pixel position of a world point for the given camera (for crisp HTML annotations) */
export function project(c: CameraState, p: Vec3, width: number, height: number): [number, number] {
  const cam = new THREE.PerspectiveCamera(c.fov, width / height, 0.2, 140);
  cam.position.set(...c.position);
  cam.lookAt(...c.target);
  cam.updateMatrixWorld();
  const v = new THREE.Vector3(...p).project(cam);
  return [((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height];
}

/**
 * Museum diorama stage: warm charcoal void with a brass glow, studio-lit PBR model of the 1919 waterfront.
 * `camera.fov` is authored for 9:16; landscape keeps the same vertical framing.
 */
export const MolassesStage: React.FC<{
  camera: CameraState;
  state: MolassesState;
  exposure?: number;
  /** 0..1 cooling of the light for the freezing night after the flood */
  cold?: number;
  children?: React.ReactNode;
}> = ({ camera, state, exposure = 1.15, cold = 0, children }) => {
  const { width, height } = useVideoConfig();
  const scale = width > 800 || height > 800 ? 0.6 : 1;
  const cw = Math.round(width * scale);
  const ch = Math.round(height * scale);
  const keyColor = cold > 0 ? `#${new THREE.Color('#fff1dc').lerp(new THREE.Color('#c9dcf2'), cold).getHexString()}` : '#fff1dc';
  return (
    <AbsoluteFill style={{ backgroundColor: CHARCOAL }}>
      <AbsoluteFill
        style={{
          background: [
            `radial-gradient(ellipse 85% 50% at 50% 46%, rgba(${Math.round(92 - 40 * cold)},${Math.round(66 - 10 * cold)},${Math.round(40 + 40 * cold)},0.55) 0%, rgba(40,30,22,0.3) 48%, rgba(13,10,7,0) 80%)`,
            'radial-gradient(ellipse 50% 28% at 86% 24%, rgba(217,164,65,0.12) 0%, rgba(217,164,65,0) 72%)',
          ].join(','),
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: cw,
          height: ch,
          transform: `scale(${1 / scale})`,
          transformOrigin: '0 0',
        }}
      >
        <ThreeCanvas
          width={cw}
          height={ch}
          gl={{ antialias: false, alpha: true, powerPreference: 'high-performance' }}
          camera={{ fov: camera.fov, near: 0.2, far: 140, position: camera.position }}
        >
          <StudioRig camera={camera} exposure={exposure} />
          <directionalLight color={keyColor} intensity={3.1 - 0.6 * cold} position={[-9, 16, 12]} />
          <directionalLight color="#ffbe6b" intensity={2.2} position={[10, 8, -11]} />
          <hemisphereLight color={cold > 0.5 ? '#c4d8f0' : '#f0dec4'} groundColor="#3a2d22" intensity={1.05} />
          <MolassesModel state={state} />
        </ThreeCanvas>
      </div>
      {/* Soft film vignette so labels and captions sit on calm edges */}
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          background:
            'radial-gradient(ellipse 95% 70% at 50% 48%, rgba(0,0,0,0) 55%, rgba(8,6,4,0.55) 100%), linear-gradient(180deg, rgba(8,6,4,0.35) 0%, rgba(8,6,4,0) 16%, rgba(8,6,4,0) 78%, rgba(8,6,4,0.5) 100%)',
        }}
      />
      {children}
    </AbsoluteFill>
  );
};
