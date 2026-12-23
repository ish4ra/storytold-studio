import React from 'react';
import { AbsoluteFill } from 'remotion';
import { orbit } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { Glows, MarineSnow } from './CableParts';
import { CableStage } from './CableStage';
import { CableCutaway, CutawayPose } from './Cutaway';
import { lin } from './shaders';

export type SubseaCablesThumbProps = {
  /** 'yt' = full-frame diagonal; 'tiktok' = text and bright core left of x 78% and above y 72% */
  variant?: 'yt' | 'tiktok';
};

const SANS = '"Inter", "SF Pro Display", "Helvetica Neue", system-ui, sans-serif';
const Line: React.FC<{ size: number; color: string; glow?: boolean; children: string }> = ({ size, color, glow, children }) => (
  <div
    style={{
      fontFamily: SANS,
      fontWeight: 900,
      fontSize: size,
      lineHeight: 1.02,
      letterSpacing: '-0.035em',
      color,
      whiteSpace: 'nowrap',
      textShadow: `${glow ? '0 0 60px rgba(6,182,212,0.45), ' : ''}0 6px 30px rgba(1,7,10,0.9), 0 2px 5px rgba(1,7,10,0.7)`,
    }}
  >
    {children}
  </div>
);

/** Every layer pulled apart along the axis, steel wires peeled open around the insulation */
const POSE: CutawayPose = {
  jacket: { x: -3.35, spin: 0.5 },
  steel: { x: -1.15, spin: 0.2, sweep: [-0.5, 0.35], sweepColor: '#c9f3ff' },
  poly: { x: 0.35 },
  copper: { x: 1.7, sweep: [-0.55, 0.25], sweepColor: '#ff9a4d' },
  gel: { x: 2.5 },
};
const peel = (x: number) => 0.62 * Math.pow(Math.max(0, 1 + x / 1.7), 2.2);

const ThumbScene: React.FC<{ yt: boolean }> = ({ yt }) => {
  const target: Vec3 = yt ? [1.75, 0.95, 0] : [2.02, -0.32, 0];
  const camera: CameraState = { target, position: orbit(target, yt ? 12.4 : 13.6, 0.98, 0.3), fov: 34, roll: yt ? 1.02 : 0.96 };
  return (
    <CableStage
      camera={camera}
      env={1.05}
      lens={{ focus: yt ? 10.6 : 13.2, aperture: 3 }}
      bloom={0.75}
      exposure={1.12}
      water={{ top: '#02141c', bottom: '#010608', haze: '#0b86a6', hazeGain: 0.3, hazePos: yt ? [0.66, 0.6] : [0.55, 0.56], hazeSize: 0.5 }}
    >
      <spotLight position={[4.5, 6.5, 5]} intensity={330} angle={0.6} penumbra={0.8} decay={2} color="#e4f5ff" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02} />
      <directionalLight position={[3, 1.5, -6]} intensity={1.8} color="#1fb8dc" />
      <directionalLight position={[-4, -5, 3]} intensity={0.8} color="#ff8a3c" />
      <pointLight position={[3.6, 0.3, 0.5]} intensity={16} decay={1.8} color="#3fdcf5" />
      <CableCutaway pose={POSE} tip={3.75} fan={0.7} flare={peel} gelGlow={1.5} tipGain={2.4} look={{ freq: 0.3, speed: 2.1, gain: 1.7, idle: 1.15 }} />
      <Glows items={[{ pos: [3.6, 0, 0], size: 4.2, gain: 0.5, color: lin('#22cdec') }]} />
      <MarineSnow center={[0.5, 0, 0]} box={[14, 14, 10]} count={1500} size={0.016} gain={1.1} />
    </CableStage>
  );
};

export const SubseaCablesThumb: React.FC<SubseaCablesThumbProps> = ({ variant = 'yt' }) => {
  const yt = variant === 'yt';
  return (
    <AbsoluteFill style={{ backgroundColor: '#030B0F' }}>
      <ThumbScene yt={yt} />
      {yt ? (
        <div style={{ position: 'absolute', left: 70, top: 150 }}>
          <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 36, letterSpacing: '0.26em', color: '#E0F2FE', opacity: 0.82, marginBottom: 22 }}>15,000 FEET DEEP</div>
          <Line size={196} color="#FFFFFF">98% OF</Line>
          <Line size={136} color="#FFFFFF">THE INTERNET</Line>
          <Line size={117} color="#06B6D4" glow>IS UNDERWATER</Line>
        </div>
      ) : (
        <div style={{ position: 'absolute', left: 64, top: 210 }}>
          <Line size={104} color="#FFFFFF">HOW INTERNET</Line>
          <Line size={87} color="#06B6D4" glow>CROSSES OCEANS</Line>
        </div>
      )}
    </AbsoluteFill>
  );
};
