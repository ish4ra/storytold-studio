import React from 'react';
import { AbsoluteFill } from 'remotion';
import { getNeuralGraph } from '../brain3d/brainData';
import { CameraState, Filaments, GlowOrb, orbit, Vec3 } from '../brain3d/Brain3DStage';
import { ANTON, useAntonFont } from '../brain3d/BrainPosterThumb';
import { CRIMSON, CRIMSON_DEEP, ICE, ICE_HOT, LOCK_POINT } from './sleepData';
import { LockBarrier, MotorRoots, NoirStage, NoirStars, SleepBrain, SpinalCord } from './SleepScenes';

export type SleepParalysisPosterThumbProps = {
  /** 'yt' = centred movie-poster layout; 'tiktok' = text kept in the upper-left safe zone */
  variant?: 'yt' | 'tiktok';
  /** Tiny STORYTOLD mark (YT only — TikTok keeps the right 22% free of text) */
  branded?: boolean;
};

const SANS = '"Inter Display", "Inter", "SF Pro Display", "Helvetica Neue", system-ui, sans-serif';
const CRIMSON_GLOW =
  '0 0 30px rgba(239,68,68,0.6), 0 0 90px rgba(239,68,68,0.38), 0 10px 40px rgba(0,0,0,0.92)';
const WHITE_SHADOW = '0 0 26px rgba(96,165,250,0.22), 0 10px 40px rgba(0,0,0,0.9)';

/** One frozen frame of the story: cortex electric-awake, brainstem + cord locked crimson */
const PosterScene: React.FC<{ camera: CameraState }> = ({ camera }) => {
  const graph = getNeuralGraph();
  const dist = Math.hypot(...(camera.position.map((v, i) => v - camera.target[i]) as Vec3));
  return (
    <NoirStage camera={camera} nebula={0.55} wash={['rgba(239,68,68,0.5)', 0.08]}>
      <NoirStars brightness={0.32} focus={dist} />
      <SleepBrain
        cortex={{
          size: 0.019,
          base: 0.95,
          cyan: ICE,
          gold: ICE_HOT,
          waveZ: 0.55,
          waveWidth: 0.4,
          waveAmp: 0.75,
          twinkle: 0.3,
          drift: 0,
        }}
        stem={{ size: 0.021, base: 1.25, hotPos: [0, -0.62, -0.28], hotRadius: 0.3, hotAmp: 0.6, twinkle: 0, drift: 0 }}
      />
      <Filaments
        positions={graph.edgePositions}
        t={graph.edgeT}
        seed={graph.edgeSeed}
        uniforms={{ ignite: 1, burst: 0.9, baseGlow: 0.16, pulseSpeed: 0.8, goldBias: 0.18, cyan: ICE, gold: ICE_HOT, opacity: 0.85 }}
      />
      <SpinalCord uniforms={{ size: 0.016, base: 1.0, cyan: CRIMSON, twinkle: 0, drift: 0 }} />
      <MotorRoots state={(k) => [CRIMSON_DEEP, 0.55 - k * 0.04, 1]} />
      <LockBarrier t={0.2} pulse={0.75} opacity={1} />
      <GlowOrb position={LOCK_POINT} color="#FFE4E6" radius={0.04} coreOpacity={0.05} intensity={0.7} />
    </NoirStage>
  );
};

export const SleepParalysisPosterThumb: React.FC<SleepParalysisPosterThumbProps> = ({
  variant = 'yt',
  branded = true,
}) => {
  const fontReady = useAntonFont();
  const tiktok = variant === 'tiktok';

  // YT: brain centred between the two headline blocks. TikTok: brain sits low-centre under the text.
  const camera: CameraState = tiktok
    ? { position: orbit([0, 0.05, -0.1], 5.4, 0.95, 0.1), target: [0.08, 0.3, -0.15], fov: 40 }
    : { position: orbit([0, -0.3, -0.1], 5.7, 0.95, 0.12), target: [0, -0.32, -0.15], fov: 40 };

  return (
    <AbsoluteFill style={{ backgroundColor: '#05050A' }}>
      <PosterScene camera={camera} />

      {/* Legibility grade under the type */}
      <AbsoluteFill
        style={{
          background: tiktok
            ? 'linear-gradient(180deg, rgba(5,5,10,0.82) 0%, rgba(5,5,10,0.55) 30%, rgba(5,5,10,0) 44%)'
            : 'linear-gradient(180deg, rgba(5,5,10,0.78) 0%, rgba(5,5,10,0) 27%, rgba(5,5,10,0) 70%, rgba(5,5,10,0.82) 100%)',
        }}
      />

      {fontReady ? (
        tiktok ? (
          <div style={{ position: 'absolute', top: 128, left: 72, width: 760 }}>
            <div
              style={{
                fontFamily: SANS,
                fontWeight: 700,
                fontSize: 30,
                letterSpacing: '0.3em',
                color: '#93C5FD',
                marginBottom: 22,
                whiteSpace: 'nowrap',
                textShadow: '0 2px 18px rgba(0,0,0,0.9)',
              }}
            >
              3:00 AM &bull; TRAPPED AWAKE
            </div>
            <div style={{ fontFamily: ANTON, fontSize: 158, lineHeight: 0.92, color: '#F8FAFC', textShadow: WHITE_SHADOW }}>
              YOUR EYES
              <br />
              OPENED.
            </div>
            <div
              style={{
                fontFamily: ANTON,
                fontSize: 158,
                lineHeight: 0.92,
                marginTop: 18,
                color: CRIMSON,
                textShadow: CRIMSON_GLOW,
              }}
            >
              YOUR BODY
              <br />
              DIDN&rsquo;T.
            </div>
          </div>
        ) : (
          <>
            <div style={{ position: 'absolute', top: 132, left: 0, right: 0, textAlign: 'center' }}>
              <div
                style={{
                  fontFamily: SANS,
                  fontWeight: 700,
                  fontSize: 32,
                  letterSpacing: '0.34em',
                  color: '#93C5FD',
                  marginBottom: 24,
                  textShadow: '0 2px 18px rgba(0,0,0,0.9)',
                }}
              >
                3:00 AM &bull; TRAPPED AWAKE
              </div>
              <div style={{ fontFamily: ANTON, fontSize: 196, lineHeight: 0.9, color: '#F8FAFC', textShadow: WHITE_SHADOW }}>
                YOUR EYES
                <br />
                OPENED.
              </div>
            </div>
            <div style={{ position: 'absolute', bottom: 128, left: 0, right: 0, textAlign: 'center' }}>
              <div style={{ fontFamily: ANTON, fontSize: 196, lineHeight: 0.9, color: CRIMSON, textShadow: CRIMSON_GLOW }}>
                YOUR BODY
                <br />
                DIDN&rsquo;T.
              </div>
            </div>
          </>
        )
      ) : null}

      {branded && !tiktok ? (
        <div
          style={{
            position: 'absolute',
            top: 64,
            right: 64,
            fontFamily: SANS,
            fontWeight: 600,
            fontSize: 22,
            letterSpacing: '0.42em',
            color: 'rgba(248,250,252,0.45)',
          }}
        >
          STORYTOLD
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
