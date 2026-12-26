import React from 'react';
import { AbsoluteFill } from 'remotion';
import { orbit } from '../brain3d/Brain3DStage';
import type { CameraState, Vec3 } from '../brain3d/Brain3DStage';
import { useAnton } from '../voice3d/VoiceStage';
import { DIM } from './geometry';
import { EMERALD, TUNGSTEN } from './materials';
import { Halo, Sparks } from './parts';
import { VaultModel } from './VaultModel';
import { VaultStage } from './VaultStage';

export type BankVaultThumbProps = {
  /** 'yt' = centred cutaway with full width type; 'tiktok' = type and shatter core left of x 78% and above y 72% */
  variant?: 'yt' | 'tiktok';
};

const Line: React.FC<{ size: number; color: string; glow?: boolean; children: string }> = ({ size, color, glow, children }) => (
  <div
    style={{
      fontFamily: 'Anton, "Bebas Neue", Impact, sans-serif', fontSize: size, lineHeight: 1.12, letterSpacing: '0.01em', color, whiteSpace: 'nowrap',
      textShadow: `${glow ? '0 0 80px rgba(16,185,129,0.55), ' : ''}0 8px 36px rgba(11,16,20,0.95), 0 2px 6px rgba(11,16,20,0.85)`,
    }}
  >
    {children}
  </div>
);

export const BankVaultThumb: React.FC<BankVaultThumbProps> = ({ variant = 'yt' }) => {
  useAnton();
  const yt = variant === 'yt';
  const target: Vec3 = yt ? [-0.3, 0.95, 0.2] : [0.38, 0.42, 0.2];
  const camera: CameraState = { target, position: orbit(target, 9.1, yt ? 0.38 : 0.36, 0.14), fov: 42, roll: yt ? -0.05 : 0 };
  return (
    <AbsoluteFill style={{ backgroundColor: TUNGSTEN }}>
      <VaultStage camera={camera} bloom={0.17} exposure={1.06} vignette={0.25} floor={0.15} envTurn={0.2}>
        <VaultModel
          state={{
            face: 'inner', bolts: 1, relock: [1, 1, 1, 1], alarm: 0.75, slack: 0.3,
            glass: { crack: 2, bold: true, burst: 0.21, impact: [0, 0], glow: 1.1, hot: 0 },
            drillZ: DIM.paneZ + 0.7, drillSpin: 0.6, drillHeat: 0.45,
          }}
        />
        <Halo pos={[0, 0, DIM.paneZ]} size={2.6} color="#34f5b0" gain={0.07} />
        <Sparks at={[0, 0, DIM.paneZ]} dir={[0, 0.1, 0.5]} t={0.3} from={0} to={0.3} count={70} speed={4.6} seed={17} />
      </VaultStage>
      <AbsoluteFill
        style={{
          background: yt
            ? 'linear-gradient(180deg, rgba(11,16,20,0.94) 0%, rgba(11,16,20,0.72) 20%, rgba(11,16,20,0) 34%)'
            : 'linear-gradient(180deg, rgba(11,16,20,0.92) 0%, rgba(11,16,20,0.78) 23%, rgba(11,16,20,0) 38%)',
        }}
      />
      {yt ? (
        <div style={{ position: 'absolute', left: 0, right: 0, top: 118, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ fontFamily: '"Inter", "Helvetica Neue", sans-serif', fontWeight: 600, fontSize: 34, letterSpacing: '0.42em', paddingLeft: '0.42em', color: '#CBD5E1', marginBottom: 14 }}>
            INSIDE BANK VAULTS
          </div>
          <Line size={196} color="#FFFFFF">THE SECRET</Line>
          <Line size={214} color={EMERALD} glow>GLASS TRAP</Line>
        </div>
      ) : (
        <div style={{ position: 'absolute', left: 60, top: 190 }}>
          <Line size={172} color="#FFFFFF">BANK VAULT</Line>
          <Line size={172} color={EMERALD} glow>GLASS TRAP</Line>
        </div>
      )}
    </AbsoluteFill>
  );
};
