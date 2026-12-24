import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { Vec3 } from './meshing';
import { Bars, voiceLevels } from './Waves';
import { light, lin, MINT } from './shaders';
import { useStage } from './VoiceStage';

const W = 1.0;
const H = 2.06;

function slab(w: number, h: number, r: number, depth: number, bevel: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y);
  s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x, y - r);
  s.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y);
  s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -y + r);
  s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 6, curveSegments: 24 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** Speaker slot, in phone space */
export const SPEAKER: Vec3 = [0, H / 2 - 0.12, 0.08];

/** Minimal dark-glass phone playing a voice note. `play` 0..1 lights the note, `level` drives the speaker. */
export const Phone: React.FC<{ position: Vec3; rotation: Vec3; scale?: number; play: number; level: number; progress: number }> = ({
  position,
  rotation,
  scale = 1,
  play,
  level,
  progress,
}) => {
  const { time } = useStage();
  const g = useMemo(
    () => ({ body: slab(W, H, 0.17, 0.045, 0.028), screen: slab(W - 0.075, H - 0.075, 0.14, 0.001, 0), slot: slab(0.24, 0.024, 0.0119, 0.001, 0), edge: slab(W + 0.018, H + 0.018, 0.179, 0.006, 0) }),
    []
  );
  const m = useMemo(
    () => ({
      body: new THREE.MeshPhysicalMaterial({ color: '#5c6a65', metalness: 0.95, roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
      screen: new THREE.MeshPhysicalMaterial({ color: '#040605', emissive: '#0a1511', metalness: 0.1, roughness: 0.09, clearcoat: 1, clearcoatRoughness: 0.03 }),
      slot: new THREE.MeshBasicMaterial({ color: '#000' }),
      edge: new THREE.MeshBasicMaterial({ ...(light() as THREE.MeshBasicMaterialParameters) }),
    }),
    []
  );
  const mint = lin(MINT);
  const s = 0.1 + 3.2 * level;
  (m.slot.color as THREE.Color).setRGB(mint.x * s + 0.02, mint.y * s + 0.02, mint.z * s + 0.02);
  m.edge.color.setRGB(mint.x * (0.12 + 0.5 * play), mint.y * (0.12 + 0.5 * play), mint.z * (0.12 + 0.5 * play));
  const lv = voiceLevels(19, time * play, 23);
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh geometry={g.body} material={m.body} />
      <mesh geometry={g.edge} material={m.edge} position={[0, 0, 0.012]} renderOrder={18} />
      <mesh geometry={g.screen} material={m.screen} position={[0, 0, 0.052]} />
      <mesh geometry={g.slot} material={m.slot} position={[0, H / 2 - 0.095, 0.055]} />
      <group position={[0, -0.02, 0.066]}>
        <Bars
          order={19}
          bars={lv.map((h, i) => ({ x: (i - 9) * 0.041, h: 0.02 + 0.27 * h, w: 0.0098, played: play * (i / 18 < progress ? 1 : 0.18), gain: 0.95 }))}
        />
      </group>
    </group>
  );
};
