import React from 'react';
import {
  AbsoluteFill,
  Img,
  interpolate,
  OffthreadVideo,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { ArchivalClipScene as ArchivalClipSceneData } from '../../types/episode';
import { getSafeLayout, useStoryTheme } from '../../theme';

function getFilterCss(mode: ArchivalClipSceneData['filterMode']): string {
  switch (mode) {
    case 'vintage-bw':
      return 'grayscale(1) contrast(1.18) brightness(0.92)';
    case 'film-warm':
      return 'sepia(0.28) contrast(1.1) saturate(0.92) brightness(0.92)';
    case 'tactical-dark':
      return 'contrast(1.14) saturate(0.75) brightness(0.76)';
    case 'authentic':
    default:
      return 'contrast(1.06) brightness(0.92)';
  }
}

/**
 * Full-frame Hybrid Documentary Scene for authentic archival photos & real public-domain video clips.
 * Layers cinematic Ken Burns motion, optional camera-shutter flash, tactical focus callout ring,
 * Johnny-Harris-style yellow highlighter bar, and clean source credit attribution.
 */
export const ArchivalClipScene: React.FC<{
  scene: ArchivalClipSceneData;
  sceneFrames: number;
}> = ({ scene, sceneFrames }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();

  const safeFrames = Math.max(sceneFrames, 1);
  const progress = interpolate(frame, [0, safeFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Subtle Ken Burns motion + gentle handheld documentary drift
  const motion = scene.motion ?? 'zoom-in';
  let scale = 1.04;
  let tx = 0;
  let ty = 0;
  if (scene.mediaType === 'photo') {
    if (motion === 'zoom-in') {
      scale = interpolate(progress, [0, 1], [1.03, 1.15]);
    } else if (motion === 'zoom-out') {
      scale = interpolate(progress, [0, 1], [1.16, 1.03]);
    } else if (motion === 'pan-right') {
      scale = 1.12;
      tx = interpolate(progress, [0, 1], [-26, 26]);
    } else if (motion === 'pan-left') {
      scale = 1.12;
      tx = interpolate(progress, [0, 1], [26, -26]);
    }
    ty = Math.sin(frame * 0.045) * 4;
  } else {
    scale = interpolate(progress, [0, 1], [1.01, 1.06]);
  }

  const showFlash = scene.cameraFlash ?? scene.mediaType === 'photo';
  const flashOpacity = showFlash
    ? interpolate(frame, [0, 2, 7], [0.75, 0.35, 0], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      })
    : 0;

  const headerEnter = spring({
    frame: Math.max(0, frame - 4),
    fps,
    config: { damping: 16, stiffness: 200, mass: 0.6 },
  });

  const calloutEnter = spring({
    frame: Math.max(0, frame - 14),
    fps,
    config: { damping: 14, stiffness: 220, mass: 0.55 },
  });

  const highlightSweep = interpolate(frame, [12, 30], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const mediaUrl = staticFile(scene.src);
  const filterCss = getFilterCss(scene.filterMode);
  const startFromFrames = Math.max(0, Math.round((scene.trimStartSec ?? 0) * fps));
  const useDossierFrame =
    scene.fitMode === 'dossier-frame' || (scene.fitMode === undefined && layout.isVertical && scene.mediaType === 'photo');

  return (
    <AbsoluteFill style={{ backgroundColor: '#05070A', overflow: 'hidden' }}>
      {/* Blurred atmospheric backdrop fills edges seamlessly for non-matching archival aspect ratios */}
      {scene.mediaType === 'photo' ? (
        <Img
          src={mediaUrl}
          style={{
            position: 'absolute',
            inset: -40,
            width: 'calc(100% + 80px)',
            height: 'calc(100% + 80px)',
            objectFit: 'cover',
            filter: `${filterCss} blur(28px) brightness(0.34)`,
            transform: 'scale(1.12)',
          }}
        />
      ) : useDossierFrame ? (
        <OffthreadVideo
          src={mediaUrl}
          startFrom={startFromFrames}
          playbackRate={scene.playbackRate ?? 1}
          muted
          style={{
            position: 'absolute',
            inset: -40,
            width: 'calc(100% + 80px)',
            height: 'calc(100% + 80px)',
            objectFit: 'cover',
            filter: `${filterCss} blur(26px) brightness(0.32)`,
            transform: 'scale(1.14)',
          }}
        />
      ) : null}

      {/* Main Archival Photo or Real Public-Domain Video Clip */}
      {useDossierFrame ? (
        <AbsoluteFill
          style={{
            justifyContent: 'center',
            alignItems: 'center',
            padding: layout.isVertical ? '0 36px' : '0 120px',
          }}
        >
          <div
            style={{
              width: '100%',
              height: layout.isVertical ? 690 : 620,
              borderRadius: 16,
              overflow: 'hidden',
              border: '2px solid rgba(248, 250, 252, 0.35)',
              boxShadow: '0 28px 70px rgba(0, 0, 0, 0.85)',
              backgroundColor: '#090D12',
              position: 'relative',
            }}
          >
            {scene.mediaType === 'video' ? (
              <OffthreadVideo
                src={mediaUrl}
                startFrom={startFromFrames}
                playbackRate={scene.playbackRate ?? 1}
                muted={scene.muted ?? true}
                volume={scene.muted === false ? (scene.volume ?? 0.35) : 0}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  filter: filterCss,
                  transform: `scale(${scale.toFixed(4)})`,
                }}
              />
            ) : (
              <Img
                src={mediaUrl}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  filter: filterCss,
                  transform: `translate(${(tx * 0.6).toFixed(1)}px, ${(ty * 0.6).toFixed(1)}px) scale(${scale.toFixed(4)})`,
                }}
              />
            )}
          </div>
        </AbsoluteFill>
      ) : (
        <AbsoluteFill
          style={{
            justifyContent: 'center',
            alignItems: 'center',
            transform: `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${scale.toFixed(4)})`,
          }}
        >
          {scene.mediaType === 'video' ? (
            <OffthreadVideo
              src={mediaUrl}
              startFrom={startFromFrames}
              playbackRate={scene.playbackRate ?? 1}
              muted={scene.muted ?? true}
              volume={scene.muted === false ? (scene.volume ?? 0.35) : 0}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                filter: filterCss,
              }}
            />
          ) : (
            <Img
              src={mediaUrl}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                filter: filterCss,
              }}
            />
          )}
        </AbsoluteFill>
      )}

      {/* Top & bottom readability vignettes so HUD & viral-pop captions always pop */}
      <AbsoluteFill
        style={{
          background:
            'linear-gradient(180deg, rgba(4,7,11,0.82) 0%, rgba(4,7,11,0.18) 28%, rgba(4,7,11,0.14) 64%, rgba(4,7,11,0.88) 100%)',
          pointerEvents: 'none',
        }}
      />

      {/* Subtle Documentary Film-Frame Corner Brackets */}
      <div
        style={{
          position: 'absolute',
          inset: layout.isVertical ? '138px 34px 230px 34px' : '92px 48px 150px 48px',
          border: '1px solid rgba(255,255,255,0.12)',
          borderRadius: 12,
          pointerEvents: 'none',
        }}
      />

      {/* Top Archival Evidence Header & Era Stamp */}
      <div
        style={{
          position: 'absolute',
          top: layout.isVertical ? 154 : 104,
          left: layout.padX,
          right: layout.padX,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          opacity: headerEnter,
          transform: `translateY(${interpolate(headerEnter, [0, 1], [-14, 0])}px)`,
          pointerEvents: 'none',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              padding: '8px 16px',
              borderRadius: 999,
              background: 'rgba(127, 29, 29, 0.86)',
              border: '1px solid rgba(252, 165, 165, 0.65)',
              boxShadow: '0 6px 20px rgba(0,0,0,0.45)',
            }}
          >
            <span
              style={{
                width: 9,
                height: 9,
                borderRadius: '50%',
                backgroundColor: '#FCA5A5',
                opacity: frame % 24 < 16 ? 1 : 0.3,
              }}
            />
            <span
              style={{
                fontFamily: theme.fontMono,
                fontSize: layout.isVertical ? 17 : 15,
                fontWeight: 800,
                letterSpacing: '0.14em',
                color: '#FFFFFF',
                textTransform: 'uppercase',
              }}
            >
              {scene.eraLabel ?? (scene.mediaType === 'video' ? 'REAL ARCHIVAL FOOTAGE' : 'REAL ARCHIVAL PHOTO')}
            </span>
          </div>

          {scene.sourceCredit ? (
            <div
              style={{
                padding: '7px 14px',
                borderRadius: 8,
                background: 'rgba(8, 12, 18, 0.78)',
                border: '1px solid rgba(255,255,255,0.18)',
                fontFamily: theme.fontMono,
                fontSize: layout.isVertical ? 14 : 13,
                fontWeight: 600,
                letterSpacing: '0.08em',
                color: '#CBD5E1',
                textTransform: 'uppercase',
              }}
            >
              {scene.sourceCredit}
            </div>
          ) : null}
        </div>

        {scene.title ? (
          <div
            style={{
              fontFamily: theme.fontDisplay,
              fontSize: layout.isVertical ? 42 : 38,
              fontWeight: 900,
              color: '#F8FAFC',
              lineHeight: 1.12,
              textShadow: '0 6px 24px rgba(0,0,0,0.9)',
            }}
          >
            {scene.title}
          </div>
        ) : null}

        {scene.subtitle ? (
          <div
            style={{
              fontFamily: theme.fontBody,
              fontSize: layout.isVertical ? 22 : 20,
              color: '#CBD5E1',
              textShadow: '0 4px 16px rgba(0,0,0,0.9)',
            }}
          >
            {scene.subtitle}
          </div>
        ) : null}

        {/* Optional Johnny-Harris-style Animated Yellow Highlighter Headline Bar */}
        {scene.callout?.highlightHeadline ? (
          <div style={{ marginTop: 6, alignSelf: 'flex-start', position: 'relative', overflow: 'hidden', borderRadius: 6 }}>
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: '#FACC15',
                transformOrigin: 'left center',
                transform: `scaleX(${highlightSweep})`,
              }}
            />
            <div
              style={{
                position: 'relative',
                padding: '8px 16px',
                fontFamily: theme.fontDisplay,
                fontSize: layout.isVertical ? 28 : 26,
                fontWeight: 900,
                color: '#09090B',
                letterSpacing: '0.03em',
                textTransform: 'uppercase',
                opacity: interpolate(highlightSweep, [0.1, 0.4], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
              }}
            >
              {scene.callout.highlightHeadline}
            </div>
          </div>
        ) : null}
      </div>

      {/* Optional Tactical Red Focus Ring Callout Over Specific Detail in Photo/Video */}
      {scene.callout && scene.callout.x !== undefined && scene.callout.y !== undefined ? (
        <div
          style={{
            position: 'absolute',
            left: `${scene.callout.x}%`,
            top: `${scene.callout.y}%`,
            transform: `translate(-50%, -50%) scale(${interpolate(calloutEnter, [0, 1], [1.45, 1])})`,
            opacity: calloutEnter,
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              width: (scene.callout.radius ?? 76) * 2,
              height: (scene.callout.radius ?? 76) * 2,
              borderRadius: '50%',
              border: '4px solid #EF4444',
              boxShadow: '0 0 28px rgba(239, 68, 68, 0.8), inset 0 0 20px rgba(239, 68, 68, 0.25)',
              transform: `scale(${1 + 0.04 * Math.sin(frame * 0.2)})`,
            }}
          />
          {scene.callout.label ? (
            <div
              style={{
                position: 'absolute',
                top: (scene.callout.radius ?? 76) * 2 + 12,
                left: '50%',
                transform: 'translateX(-50%)',
                whiteSpace: 'nowrap',
                padding: '7px 14px',
                borderRadius: 8,
                background: 'rgba(153, 27, 27, 0.92)',
                border: '1px solid #FCA5A5',
                fontFamily: theme.fontMono,
                fontSize: 17,
                fontWeight: 800,
                letterSpacing: '0.1em',
                color: '#FFFFFF',
                boxShadow: '0 6px 20px rgba(0,0,0,0.7)',
              }}
            >
              {scene.callout.label}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Brief Archival Camera-Shutter White Flash */}
      {flashOpacity > 0 ? (
        <AbsoluteFill style={{ backgroundColor: '#FFFFFF', opacity: flashOpacity, pointerEvents: 'none' }} />
      ) : null}
    </AbsoluteFill>
  );
};
