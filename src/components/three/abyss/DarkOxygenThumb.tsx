/**
 * StoryTold v4.0 — "Dark Oxygen" bespoke 9:16 thumbnails (Remotion <Still> + @remotion/three).
 *  - variant 'yt'     : dark cinematic movie-poster layout (eyebrow / DARK OXYGEN / STORYTOLD mark)
 *  - variant 'tiktok' : strict TikTok safe-zone cover — all text stays out of the right 22%
 *                       (action rail) and bottom 28% (caption area)
 */
import React, { useMemo } from 'react';
import { ThreeCanvas } from '@remotion/three';
import { AbsoluteFill, useVideoConfig } from 'remotion';
import { ABYSS, AbyssEnvironment, CameraRig, GlowSprite, V3, mulberry32 } from './core';
import {
  BubbleField,
  ElectricArc,
  HeroNodule,
  MarineSnow,
  NoduleField,
  Seabed,
  seabedHeight,
} from './elements';

export type DarkOxygenThumbProps = {
  variant: 'yt' | 'tiktok';
  /** Tint the TikTok UI no-text zones red (QA only) */
  debugSafeZones?: boolean;
};

const FONT = '"Inter Display", "Inter", system-ui, sans-serif';

interface Hero {
  seed: number;
  pos: V3;
  s: number;
  rotY: number;
}

const ThumbScene: React.FC<{ variant: 'yt' | 'tiktok' }> = ({ variant }) => {
  const isTT = variant === 'tiktok';
  const t = 6.4;
  const frame = isTT ? 131 : 117;
  const heroes = useMemo<Hero[]>(() => {
    const rnd = mulberry32(isTT ? 909 : 404);
    const layout: [number, number, number][] = [
      [0, 0, 1.35],
      [-2.3, 0.9, 1.0],
      [2.2, 0.6, 1.05],
      [-0.9, 2.3, 0.85],
      [1.2, 2.4, 0.9],
      [-3.4, -1.4, 0.75],
      [3.3, -1.5, 0.8],
    ];
    return layout.map(([x, z, s], i) => ({
      seed: 610 + i * 7 + (isTT ? 3 : 0),
      pos: [x, seabedHeight(x, z) + s * 0.32, z] as V3,
      s,
      rotY: rnd() * Math.PI * 2,
    }));
  }, [isTT]);

  const top = (h: Hero, to?: V3): V3 => {
    if (!to) return [h.pos[0], h.pos[1] + h.s * 0.6, h.pos[2]];
    const dx = to[0] - h.pos[0];
    const dz = to[2] - h.pos[2];
    const d = Math.hypot(dx, dz) || 1;
    return [h.pos[0] + (dx / d) * h.s * 0.55, h.pos[1] + h.s * 0.42, h.pos[2] + (dz / d) * h.s * 0.55];
  };

  const camPos: V3 = isTT ? [0.6, 4.2, 10.5] : [0, 3.6, 11.5];
  const target: V3 = isTT ? [0.3, 3.0, 0] : [0, 3.4, 0];
  const pairs: [number, number][] = [
    [0, 1],
    [0, 2],
    [0, 3],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 4],
  ];

  return (
    <>
      <color attach="background" args={[ABYSS.void]} />
      <fogExp2 attach="fog" args={[ABYSS.void, 0.05]} />
      <AbyssEnvironment panelStrength={2.2} />
      <CameraRig position={camPos} target={target} fov={44} />
      <hemisphereLight args={['#0B3540', '#000000', 0.4]} />
      <spotLight position={[-3, 12, 7]} angle={0.5} penumbra={0.9} intensity={160} distance={40} decay={1.5} color="#CFE7F2" />
      <Seabed size={90} segments={200} />
      <NoduleField count={900} radius={32} innerRadius={4.4} charge={0.55} time={t} patchy={0.6} seed={17} />
      {heroes.map((h, i) => (
        <HeroNodule
          key={h.seed}
          seed={h.seed}
          position={h.pos}
          rotation={[0, h.rotY, 0]}
          scale={h.s}
          charge={i === 0 ? 1.7 : 1.25}
          time={t + i * 0.9}
          detail={22}
        />
      ))}
      {pairs.map(([a, b], i) => (
        <ElectricArc
          key={i}
          from={top(heroes[a], heroes[b].pos)}
          to={top(heroes[b], heroes[a].pos)}
          bulge={[0, 0.45 + (i % 3) * 0.2, 0]}
          frame={frame + i * 2}
          seed={3100 + i * 11}
          intensity={1}
          radius={0.024}
          lightPower={12}
          withLight={i < 5}
        />
      ))}
      <GlowSprite position={[heroes[0].pos[0], heroes[0].pos[1] + 1.2, heroes[0].pos[2]]} scale={isTT ? 9 : 7} opacity={0.45} />
      <BubbleField
        time={t}
        emitters={heroes.map((h) => top(h))}
        count={isTT ? 900 : 700}
        height={isTT ? 16 : 14}
        spread={0.8}
        size={isTT ? 0.12 : 0.1}
        speed={1.6}
        opacity={1}
        seed={isTT ? 12 : 9}
      />
      <BubbleField
        time={t + 3}
        emitters={[top(heroes[0])]}
        count={260}
        height={14}
        spread={0.5}
        size={0.2}
        speed={1.2}
        seed={33}
      />
      <MarineSnow time={t} count={2400} box={[40, 30, 40]} center={[0, 6, 0]} size={1} fall={0.2} biolum={0.35} far={45} />
    </>
  );
};

const PosterGrade: React.FC = () => (
  <AbsoluteFill
    style={{
      background:
        'linear-gradient(180deg, rgba(2,8,11,0.92) 0%, rgba(2,8,11,0.55) 22%, rgba(2,8,11,0) 42%, rgba(2,8,11,0) 76%, rgba(2,8,11,0.75) 100%), radial-gradient(ellipse at 50% 62%, rgba(0,0,0,0) 40%, rgba(1,4,6,0.75) 100%)',
    }}
  />
);

const YouTubeLayout: React.FC = () => (
  <AbsoluteFill>
    <div
      style={{
        position: 'absolute',
        top: 168,
        left: 0,
        right: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 22,
      }}
    >
      <div style={{ width: 64, height: 2, background: `linear-gradient(90deg, transparent, ${ABYSS.cyan})` }} />
      <div
        style={{
          fontFamily: FONT,
          fontSize: 34,
          fontWeight: 600,
          letterSpacing: '0.42em',
          color: ABYSS.cyanHot,
          paddingLeft: '0.42em',
          textShadow: `0 0 18px ${ABYSS.cyan}88`,
        }}
      >
        13,000 FEET DEEP
      </div>
      <div style={{ width: 64, height: 2, background: `linear-gradient(90deg, ${ABYSS.cyan}, transparent)` }} />
    </div>
    <div
      style={{
        position: 'absolute',
        top: 244,
        left: 0,
        right: 0,
        textAlign: 'center',
        fontFamily: FONT,
        fontWeight: 900,
        fontSize: 214,
        lineHeight: 0.9,
        letterSpacing: '-0.025em',
        color: '#FFFFFF',
        textShadow: `0 0 60px ${ABYSS.cyan}55, 0 10px 40px rgba(0,0,0,0.85)`,
      }}
    >
      DARK
      <br />
      <span style={{ color: ABYSS.cyanHot, textShadow: `0 0 34px ${ABYSS.cyan}, 0 0 80px ${ABYSS.cyan}88, 0 10px 40px rgba(0,0,0,0.9)` }}>
        OXYGEN
      </span>
    </div>
    <div
      style={{
        position: 'absolute',
        bottom: 96,
        left: 0,
        right: 0,
        textAlign: 'center',
        fontFamily: FONT,
        fontSize: 26,
        fontWeight: 700,
        letterSpacing: '0.6em',
        paddingLeft: '0.6em',
        color: 'rgba(240,253,250,0.62)',
      }}
    >
      STORYTOLD
    </div>
  </AbsoluteFill>
);

const TikTokLayout: React.FC<{ debugSafeZones?: boolean }> = ({ debugSafeZones }) => {
  const { width, height } = useVideoConfig();
  const rightRail = Math.round(width * 0.22);
  const bottomZone = Math.round(height * 0.28);
  return (
    <AbsoluteFill>
      {/* Text block: strictly inside x < 78% and y < 72% */}
      <div
        style={{
          position: 'absolute',
          left: 64,
          top: 210,
          width: width - rightRail - 64 - 20,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
        }}
      >
        <div
          style={{
            fontFamily: FONT,
            fontWeight: 900,
            fontSize: 182,
            lineHeight: 0.88,
            letterSpacing: '-0.035em',
            color: '#FFFFFF',
            textShadow: `0 0 50px ${ABYSS.cyan}66, 0 8px 30px rgba(0,0,0,0.9)`,
          }}
        >
          DARK
          <br />
          <span style={{ color: ABYSS.cyanHot, textShadow: `0 0 36px ${ABYSS.cyan}, 0 8px 30px rgba(0,0,0,0.9)` }}>
            OXYGEN
          </span>
        </div>
        <div
          style={{
            marginTop: 34,
            padding: '12px 26px 14px',
            background: ABYSS.cyan,
            borderRadius: 10,
            boxShadow: `0 0 40px ${ABYSS.cyan}99`,
            fontFamily: FONT,
            fontWeight: 900,
            fontSize: 90,
            lineHeight: 1,
            letterSpacing: '-0.01em',
            color: '#021015',
          }}
        >
          NO SUNLIGHT
        </div>
        <div
          style={{
            marginTop: 26,
            fontFamily: FONT,
            fontWeight: 700,
            fontSize: 40,
            letterSpacing: '0.16em',
            color: 'rgba(240,253,250,0.9)',
            textShadow: '0 4px 18px rgba(0,0,0,0.9)',
          }}
        >
          13,000 FT DOWN
        </div>
      </div>
      {debugSafeZones ? (
        <>
          <div style={{ position: 'absolute', top: 0, right: 0, width: rightRail, height, background: 'rgba(255,0,0,0.25)' }} />
          <div style={{ position: 'absolute', left: 0, bottom: 0, width, height: bottomZone, background: 'rgba(255,0,0,0.25)' }} />
        </>
      ) : null}
    </AbsoluteFill>
  );
};

export const DarkOxygenThumb: React.FC<DarkOxygenThumbProps> = ({
  variant,
  debugSafeZones = false,
}) => {
  const { width, height } = useVideoConfig();
  return (
    <AbsoluteFill style={{ backgroundColor: ABYSS.void }}>
      <ThreeCanvas
        width={width}
        height={height}
        camera={{ fov: 44, near: 0.05, far: 600, position: [0, 4, 12] }}
        gl={{ antialias: true }}
      >
        <ThumbScene variant={variant} />
      </ThreeCanvas>
      <PosterGrade />
      {variant === 'yt' ? <YouTubeLayout /> : <TikTokLayout debugSafeZones={debugSafeZones} />}
    </AbsoluteFill>
  );
};
