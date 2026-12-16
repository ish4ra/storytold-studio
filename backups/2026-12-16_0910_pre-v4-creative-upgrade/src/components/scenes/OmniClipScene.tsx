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
import { OmniClipScene as OmniClipSceneData } from '../../types/episode';
import { getSafeLayout, useStoryTheme } from '../../theme';

function getGradeCss(mode: OmniClipSceneData['gradeMode']): string {
  switch (mode) {
    case 'cinematic-contrast':
      return 'contrast(1.08) saturate(1.08) brightness(0.97)';
    case 'noir-glow':
      return 'contrast(1.12) saturate(0.92) brightness(0.94)';
    case 'native':
    default:
      return 'contrast(1.03) saturate(1.04)';
  }
}

/**
 * Full-bleed AI-animated cinematic video scene tailored for Gemini Omni 1.2 Flash clips.
 * Keeps the central 70% of the frame vivid and unobstructed, adds clean edge gradients for
 * HUD & viral-pop caption legibility, and optionally blends subtle native Omni ambient SFX
 * underneath the main StoryTold narration.
 */
export const OmniClipScene: React.FC<{
  scene: OmniClipSceneData;
  sceneFrames: number;
  usePosterFallback?: boolean;
}> = ({ scene, sceneFrames, usePosterFallback = false }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();

  const safeFrames = Math.max(sceneFrames, 1);
  const progress = interpolate(frame, [0, safeFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Gentle cinematic breath scale (stronger Ken Burns motion in poster animatic preview mode)
  const scale = usePosterFallback
    ? interpolate(progress, [0, 1], [1.02, 1.13])
    : interpolate(progress, [0, 1], [1.0, 1.038]);
  const driftY = usePosterFallback ? Math.sin(frame * 0.04) * 5 : 0;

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

  const highlightSweep = interpolate(frame, [10, 26], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const mediaUrl = staticFile(usePosterFallback && scene.posterSrc ? scene.posterSrc : scene.src);
  const gradeCss = getGradeCss(scene.gradeMode);
  const startFromFrames = Math.max(0, Math.round((scene.trimStartSec ?? 0) * fps));
  const useAmbient = Boolean(scene.ambientAudio);

  return (
    <AbsoluteFill style={{ backgroundColor: theme.bg, overflow: 'hidden' }}>
      {/* Main Full-Bleed Gemini Omni 1.2 Animated Video Clip (or Animatic Keyframe Preview) */}
      <AbsoluteFill
        style={{
          justifyContent: 'center',
          alignItems: 'center',
          transform: `translateY(${driftY.toFixed(1)}px) scale(${scale.toFixed(4)})`,
        }}
      >
        {usePosterFallback && scene.posterSrc ? (
          <Img
            src={mediaUrl}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              filter: gradeCss,
            }}
          />
        ) : (
          <OffthreadVideo
            src={mediaUrl}
            startFrom={startFromFrames}
            playbackRate={scene.playbackRate ?? 1}
            muted={!useAmbient}
            volume={useAmbient ? (scene.ambientVolume ?? 0.22) : 0}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              filter: gradeCss,
            }}
          />
        )}
      </AbsoluteFill>

      {/* Clean Top & Bottom Legibility Vignettes — center 55% remains crystal clear */}
      <AbsoluteFill
        style={{
          background:
            'linear-gradient(180deg, rgba(4,7,11,0.72) 0%, rgba(4,7,11,0.14) 22%, rgba(4,7,11,0.0) 48%, rgba(4,7,11,0.18) 70%, rgba(4,7,11,0.88) 100%)',
          pointerEvents: 'none',
        }}
      />

      {/* Optional Sleek Cinematic Location Tag, Title & Highlighter Callout */}
      {scene.locationTag || scene.title || scene.callout?.highlightHeadline ? (
        <div
          style={{
            position: 'absolute',
            top: layout.isVertical ? 156 : 104,
            left: layout.padX,
            right: layout.padX,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            opacity: headerEnter,
            transform: `translateY(${interpolate(headerEnter, [0, 1], [-12, 0])}px)`,
            pointerEvents: 'none',
          }}
        >
          {scene.locationTag ? (
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '8px 16px',
                  borderRadius: 999,
                  background: 'rgba(8, 11, 16, 0.72)',
                  border: `1px solid ${theme.accentPrimary}66`,
                  backdropFilter: 'blur(10px)',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
                }}
              >
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    backgroundColor: theme.accentPrimary,
                    boxShadow: `0 0 10px ${theme.accentPrimary}`,
                  }}
                />
                <span
                  style={{
                    fontFamily: theme.fontMono,
                    fontSize: layout.isVertical ? 17 : 15,
                    fontWeight: 700,
                    letterSpacing: '0.13em',
                    color: '#F8FAFC',
                    textTransform: 'uppercase',
                  }}
                >
                  {scene.locationTag}
                </span>
              </div>
            </div>
          ) : null}

          {scene.title ? (
            <div
              style={{
                fontFamily: theme.fontDisplay,
                fontSize: layout.isVertical ? 42 : 38,
                fontWeight: 900,
                color: '#F8FAFC',
                lineHeight: 1.12,
                textShadow: '0 6px 24px rgba(0,0,0,0.92)',
              }}
            >
              {scene.title}
            </div>
          ) : null}

          {scene.callout?.highlightHeadline ? (
            <div
              style={{
                marginTop: 4,
                alignSelf: 'flex-start',
                position: 'relative',
                overflow: 'hidden',
                borderRadius: 6,
                boxShadow: '0 8px 24px rgba(0,0,0,0.55)',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: theme.accentSecondary,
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
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  opacity: interpolate(highlightSweep, [0.1, 0.4], [0, 1], {
                    extrapolateLeft: 'clamp',
                    extrapolateRight: 'clamp',
                  }),
                }}
              >
                {scene.callout.highlightHeadline}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Optional Tactical Focus Ring Callout */}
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
              border: `4px solid ${theme.accentAlert}`,
              boxShadow: `0 0 28px ${theme.accentAlert}CC, inset 0 0 18px ${theme.accentAlert}40`,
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
    </AbsoluteFill>
  );
};
