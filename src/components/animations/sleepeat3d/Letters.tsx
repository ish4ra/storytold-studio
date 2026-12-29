import React from 'react';
import * as THREE from 'three';
import { useVideoConfig } from 'remotion';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { Cell, lettering } from './Cells';
import type { Look } from './Cells';
import { V } from './cells';

const TONES: Record<'white' | 'aqua' | 'crimson', Look> = {
  white: { base: [0.95, 0.97, 1.0], deep: [0.30, 0.34, 0.42], gloss: 0.9 },
  aqua: { base: [0.72, 0.98, 1.0], deep: [0.05, 0.45, 0.60], glow: [0.10, 0.60, 0.70], gloss: 0.9 },
  crimson: { base: [0.91, 0.040, 0.095], deep: [0.55, 0.0, 0.03], glow: [1.0, 0.06, 0.10], gloss: 1.1 },
};
const INK: Look = { base: [0.010, 0.018, 0.040], deep: [0.004, 0.008, 0.02], gloss: 0.35 };
export interface LettersProps {
  text: string;
  camera: CameraState;
  /** Screen place, 0..1 from the lower left */
  at: [number, number];
  /** Distance in front of the lens */
  depth: number;
  size: number;
  show: number;
  punch?: number;
  tilt?: number;
  tone: keyof typeof TONES;
}
/** Solid letters standing in the scene, lit by the same studio, always turned to the lens */
export const Letters: React.FC<LettersProps> = ({ text, camera, at, depth, size, show, punch = 0, tilt = 0, tone }) => {
  const { width, height } = useVideoConfig();
  if (show <= 0.01) return null;
  const eye = V(camera.position), fwd = V(camera.target).sub(eye).normalize(), right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(right, fwd);
  const h = 2 * depth * Math.tan((camera.fov * Math.PI) / 360), w = (h * width) / height;
  const p = eye.addScaledVector(fwd, depth).addScaledVector(right, (at[0] - 0.5) * w).addScaledVector(up, (at[1] - 0.5) * h);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, fwd.clone().negate())).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.06, tilt, 0)));
  const place = { position: [p.x, p.y, p.z] as Vec3, quaternion: q, scale: size * show * (1 + 0.16 * punch), order: 3 };
  return (
    <>
      <Cell geo={lettering(text, 'edge')} look={INK} {...place} />
      <Cell geo={lettering(text)} look={TONES[tone]} glow={0.10 + 0.5 * punch} {...place} />
    </>
  );
};
