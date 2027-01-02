import React from 'react';
import { AbsoluteFill } from 'remotion';
import { orbit } from '../brain3d/Brain3DStage';
import type { CameraState } from '../brain3d/Brain3DStage';
import { ANTON, useAntonFont } from '../brain3d/BrainPosterThumb';
import { BRASS, RIVET_UNZIP_SEC, TANK } from './MolassesModel';
import { MolassesStage } from './MolassesStage';

export type MolassesThumbProps = {
  /** 'yt' = editorial magazine cover; 'tiktok' = all text left of x 78% and above y 72% */
  variant?: 'yt' | 'tiktok';
};

const CREAM = '#F7F1E5';
const AMBER = '#F59E0B';

/** Editorial Magazine layout: crisp masthead + dramatic moment the 50 ft tank splits open */
const ThumbDiorama: React.FC<{ yt: boolean }> = ({ yt }) => {
  const target: [number, number, number] = yt ? [0, 1.8, 1.6] : [1.8, 1.2, 1.6];
  const camera: CameraState = {
    target,
    position: orbit(target, yt ? 31.5 : 35.0, -0.34, yt ? 0.34 : 0.33),
    fov: 35,
  };

  return (
    <MolassesStage
      camera={camera}
      exposure={1.18}
      state={{
        t: 2.1,
        paintY: TANK.h + 1,
        rivetAge: RIVET_UNZIP_SEC + 1.2,
        burstAge: 1.55,
        flood: {
          front: 11.4,
          crest: 2.65,
          tail: 2.8,
          sheet: 0.65,
          inner: 2.2,
          ripple: 0.14,
          thick: 0,
        },
        trainX: 3.5,
        figures: [
          { x: -1.8, z: 5.2, yaw: 0.3, sink: 0.35, lean: 0.35 },
          { x: 2.1, z: 6.1, yaw: -0.4, sink: 0.25, lean: 0.45 },
        ],
      }}
    />
  );
};

const EditorialText: React.FC<{ yt: boolean }> = ({ yt }) => {
  useAntonFont();
  const shadow = '0 6px 28px rgba(8,5,3,0.94), 0 2px 6px rgba(8,5,3,0.85)';

  if (yt) {
    return (
      <>
        {/* Top magazine masthead strip */}
        <div
          style={{
            position: 'absolute',
            left: 72,
            right: 72,
            top: 96,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderTop: `3px solid ${BRASS}`,
              borderBottom: '1px solid rgba(247,241,229,0.35)',
              padding: '12px 0',
              fontFamily: '"Inter", "SF Pro Display", system-ui, sans-serif',
              fontSize: 26,
              fontWeight: 700,
              letterSpacing: '0.22em',
              color: BRASS,
            }}
          >
            <span>BOSTON ARCHIVE</span>
            <span>JAN 15 • 1919</span>
          </div>
          <div
            style={{
              marginTop: 22,
              fontFamily: ANTON,
              fontSize: 164,
              lineHeight: 0.94,
              letterSpacing: '0.01em',
              color: CREAM,
              textShadow: shadow,
            }}
          >
            25 FT WAVE OF
          </div>
          <div
            style={{
              fontFamily: ANTON,
              fontSize: 190,
              lineHeight: 0.92,
              letterSpacing: '0.015em',
              color: AMBER,
              textShadow: `0 0 64px rgba(245,158,11,0.42), ${shadow}`,
            }}
          >
            MOLASSES
          </div>
        </div>

        {/* Bottom editorial stat bar */}
        <div
          style={{
            position: 'absolute',
            left: 72,
            right: 72,
            bottom: 130,
            borderTop: '1px solid rgba(247,241,229,0.35)',
            paddingTop: 20,
            display: 'flex',
            justifyContent: 'space-between',
            fontFamily: '"Inter", "SF Pro Display", system-ui, sans-serif',
            fontSize: 30,
            fontWeight: 700,
            letterSpacing: '0.14em',
            color: CREAM,
            textShadow: shadow,
          }}
        >
          <span>2.3M GALLONS</span>
          <span style={{ color: BRASS }}>35 MPH</span>
          <span>21 KILLED</span>
        </div>
      </>
    );
  }

  // TikTok safe zone: strictly left of x = 78% (842px) and above y = 72% (1382px)
  return (
    <div
      style={{
        position: 'absolute',
        left: 60,
        top: 120,
        width: 740,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div
        style={{
          borderTop: `3px solid ${BRASS}`,
          paddingTop: 12,
          fontFamily: '"Inter", "SF Pro Display", system-ui, sans-serif',
          fontSize: 26,
          fontWeight: 700,
          letterSpacing: '0.2em',
          color: BRASS,
          textShadow: shadow,
        }}
      >
        BOSTON • 1919
      </div>
      <div
        style={{
          marginTop: 14,
          fontFamily: ANTON,
          fontSize: 136,
          lineHeight: 0.94,
          color: CREAM,
          textShadow: shadow,
        }}
      >
        25 FT WAVE
      </div>
      <div
        style={{
          fontFamily: ANTON,
          fontSize: 148,
          lineHeight: 0.92,
          color: AMBER,
          textShadow: `0 0 54px rgba(245,158,11,0.4), ${shadow}`,
        }}
      >
        OF MOLASSES
      </div>
      <div
        style={{
          marginTop: 18,
          fontFamily: '"Inter", "SF Pro Display", system-ui, sans-serif',
          fontSize: 28,
          fontWeight: 700,
          letterSpacing: '0.12em',
          color: CREAM,
          opacity: 0.9,
          textShadow: shadow,
        }}
      >
        35 MPH • 2.3M GALLONS
      </div>
    </div>
  );
};

export const MolassesThumb: React.FC<MolassesThumbProps> = ({ variant = 'yt' }) => (
  <AbsoluteFill>
    <ThumbDiorama yt={variant === 'yt'} />
    <EditorialText yt={variant === 'yt'} />
  </AbsoluteFill>
);
