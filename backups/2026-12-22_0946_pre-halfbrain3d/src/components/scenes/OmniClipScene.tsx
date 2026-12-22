import React from 'react';
import {
  AbsoluteFill,
  Img,
  interpolate,
  OffthreadVideo,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { OmniClipScene as OmniClipSceneData } from '../../types/episode';
import { useStoryTheme } from '../../theme';
import { FocusRing, SceneHeadline } from '../hud/SceneHeadline';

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
  const { fps } = useVideoConfig();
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

      {/* v4: location / title / highlight rendered per hudStyle (no stacked pills) */}
      <SceneHeadline
        kicker={scene.locationTag ?? scene.badge}
        title={scene.title}
        highlight={scene.callout?.highlightHeadline}
      />

      <FocusRing callout={scene.callout} />
    </AbsoluteFill>
  );
};
