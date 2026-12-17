import React from 'react';
import {
  AbsoluteFill,
  Audio,
  interpolate,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { EpisodeConfig, EpisodeScene } from './types/episode';
import { getSafeLayout, StoryThemeProvider, useStoryTheme } from './theme';
import { TitleCardScene } from './components/scenes/TitleCardScene';
import { IllustratedScene } from './components/scenes/IllustratedScene';
import { RadarMapScene } from './components/scenes/RadarMapScene';
import { RadioTranscriptScene } from './components/scenes/RadioTranscriptScene';
import { TimelineStatScene } from './components/scenes/TimelineStatScene';
import { ChapterBeatScene } from './components/scenes/ChapterBeatScene';
import { EvidenceCardScene } from './components/scenes/EvidenceCardScene';
import { SplitRevealScene } from './components/scenes/SplitRevealScene';
import { AnimatedStoryScene } from './components/scenes/AnimatedStoryScene';
import { ArchivalClipScene } from './components/scenes/ArchivalClipScene';
import { OmniClipScene } from './components/scenes/OmniClipScene';
import { ThreeStoryScene } from './components/scenes/ThreeStoryScene';
import { ArchivalProofOverlay } from './components/ArchivalProofOverlay';
import { KineticCaptions } from './components/KineticCaptions';
import { EditorialCaptions } from './components/EditorialCaptions';
import { CinematicOverlay } from './components/CinematicOverlay';

const SceneWrapper: React.FC<{
  scene: EpisodeScene;
  sceneFrames: number;
  isFirst: boolean;
  isLast: boolean;
  isShortsPacing: boolean;
  seamlessLoop: boolean;
  viralMotion: boolean;
  useOmniPosterFallback?: boolean;
}> = ({
  scene,
  sceneFrames,
  isFirst,
  isLast,
  isShortsPacing,
  seamlessLoop,
  viralMotion,
  useOmniPosterFallback = false,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Snappier 5-frame crossfade for viral Shorts vs 12-frame cinematic dissolve for long-form
  const transFrames = isShortsPacing ? 5 : 12;

  const fadeIn = isFirst
    ? 1
    : interpolate(frame, [0, transFrames], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });

  const fadeOut =
    isLast && seamlessLoop
      ? 1
      : isLast
        ? interpolate(frame, [Math.max(0, sceneFrames - 24), sceneFrames], [1, 0], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          })
        : interpolate(
            frame,
            [Math.max(0, sceneFrames - transFrames), sceneFrames],
            [1, 0],
            {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            }
          );

  const opacity = Math.min(fadeIn, fadeOut);

  // Viral micro-motion: snappy hook punch-in on scene entry + subtle 2.5s rhythm breath
  let motionScale = 1;
  if (viralMotion) {
    const entrySpring = spring({
      frame,
      fps,
      config: { damping: 18, stiffness: 220, mass: 0.6 },
    });
    const punchScale = interpolate(entrySpring, [0, 1], [isFirst ? 1.07 : 1.035, 1.0]);
    const rhythmPulse = 1 + 0.008 * Math.sin((frame / (fps * 2.5)) * Math.PI * 2);
    motionScale = punchScale * rhythmPulse;
  }

  let content: React.ReactNode = null;
  switch (scene.type) {
    case 'title-card':
      content = <TitleCardScene scene={scene} />;
      break;
    case 'illustrated-scene':
      content = <IllustratedScene scene={scene} />;
      break;
    case 'radar-map':
      content = <RadarMapScene scene={scene} />;
      break;
    case 'radio-transcript':
      content = <RadioTranscriptScene scene={scene} />;
      break;
    case 'timeline-stat':
      content = <TimelineStatScene scene={scene} />;
      break;
    case 'chapter-beat':
      content = <ChapterBeatScene scene={scene} />;
      break;
    case 'evidence-card':
      content = <EvidenceCardScene scene={scene} />;
      break;
    case 'split-reveal':
      content = <SplitRevealScene scene={scene} />;
      break;
    case 'animated-scene':
      content = <AnimatedStoryScene scene={scene} sceneFrames={sceneFrames} />;
      break;
    case 'archival-clip':
      content = <ArchivalClipScene scene={scene} sceneFrames={sceneFrames} />;
      break;
    case 'omni-clip':
      content = (
        <OmniClipScene
          scene={scene}
          sceneFrames={sceneFrames}
          usePosterFallback={useOmniPosterFallback}
        />
      );
      break;
    case 'three-scene':
      content = <ThreeStoryScene scene={scene} sceneFrames={sceneFrames} />;
      break;
  }

  return (
    <AbsoluteFill
      style={{
        opacity,
        transform: viralMotion ? `scale(${motionScale.toFixed(4)})` : undefined,
      }}
    >
      {content}
      {scene.proofOverlay ? <ArchivalProofOverlay overlay={scene.proofOverlay} /> : null}
    </AbsoluteFill>
  );
};

const HookBannerOverlay: React.FC<{ text: string }> = ({ text }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();

  // Pattern-interrupt banner stays visible for first 2.4s then snaps away cleanly
  const maxFrames = Math.round(fps * 2.4);
  if (frame > maxFrames) return null;

  const enter = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 240, mass: 0.55 },
  });
  const exit = interpolate(frame, [maxFrames - 8, maxFrames], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <div
      style={{
        position: 'absolute',
        top: layout.isVertical ? 264 : 184,
        left: layout.padX,
        right: layout.padX,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        opacity: Math.min(enter, exit),
        transform: `scale(${interpolate(enter, [0, 1], [0.88, 1])}) translateY(${interpolate(enter, [0, 1], [-18, 0])}px)`,
      }}
    >
      <div
        style={{
          padding: '14px 26px',
          borderRadius: 12,
          background: `${theme.accentAlert}E6`,
          border: `2px solid #FFFFFFCC`,
          boxShadow: `0 12px 36px ${theme.accentAlert}88, 0 4px 18px rgba(0,0,0,0.75)`,
          fontFamily: theme.fontDisplay,
          fontSize: layout.isVertical ? 34 : 30,
          fontWeight: 900,
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          color: '#FFFFFF',
          textAlign: 'center',
        }}
      >
        {text}
      </div>
    </div>
  );
};

function computeMusicVolumeAtFrame(
  f: number,
  fps: number,
  totalFrames: number,
  episode: EpisodeConfig
): number {
  const t = f / fps;
  const baseVol = episode.musicDucking?.enabled
    ? episode.musicDucking.normalVolume
    : (episode.musicVolume ?? 0.24);
  const duckedVol = episode.musicDucking?.enabled
    ? episode.musicDucking.duckedVolume
    : baseVol;

  // Seamless loops skip fade-out so music bridges cleanly back into frame 0
  const fadeInSec = episode.seamlessLoop ? 0.35 : 1.0;
  const fadeIn = interpolate(f, [0, fps * fadeInSec], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const fadeOut = episode.seamlessLoop
    ? 1
    : interpolate(f, [Math.max(0, totalFrames - fps * 2.2), totalFrames], [1, 0], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
  const edgeFade = fadeIn * fadeOut;

  if (!episode.musicDucking?.enabled || !episode.speechIntervals?.length) {
    return baseVol * edgeFade;
  }

  const ramp = episode.pacing === 'shorts' ? 0.2 : 0.35;
  let duckFactor = 0;
  for (const [start, end] of episode.speechIntervals) {
    if (t >= start - ramp && t <= end + ramp) {
      const enter = interpolate(t, [start - ramp, start], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
      const exit = interpolate(t, [end, end + ramp], [1, 0], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
      duckFactor = Math.max(duckFactor, Math.min(enter, exit));
    }
  }

  const vol = baseVol + (duckedVol - baseVol) * duckFactor;
  return vol * edgeFade;
}

const StoryToldVideoInner: React.FC<{
  episode: EpisodeConfig;
  useOmniPosterFallback?: boolean;
}> = ({ episode, useOmniPosterFallback = false }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const theme = useStoryTheme();
  const currentSec = frame / fps;

  const isShortsPacing = episode.pacing === 'shorts';
  const seamlessLoop = Boolean(episode.seamlessLoop);
  const viralMotion = Boolean(episode.viralMotion ?? isShortsPacing);

  const activeScene =
    episode.scenes.find(
      (s) =>
        currentSec >= (s.startSec ?? 0) &&
        currentSec < (s.endSec ?? Number.MAX_SAFE_INTEGER)
    ) || episode.scenes[episode.scenes.length - 1];

  const musicStartFrame = Math.round((episode.musicStartSec ?? 0) * fps);

  return (
    <AbsoluteFill style={{ backgroundColor: theme.bg }}>
      {/* Narration Track */}
      {episode.voiceoverSrc ? (
        <Audio src={staticFile(episode.voiceoverSrc)} volume={1.0} />
      ) : null}

      {/* Background Music / Snowfall Ambient Track with Smart Auto-Ducking */}
      {episode.musicSrc ? (
        <Audio
          src={staticFile(episode.musicSrc)}
          startFrom={musicStartFrame}
          volume={(f) => computeMusicVolumeAtFrame(f, fps, durationInFrames, episode)}
        />
      ) : null}

      {/* Per-Scene Authentic Archival Audio Clips */}
      {episode.scenes.map((scene) => {
        if (!scene.audioClip?.src) return null;
        const clipStartFrame = Math.round(
          ((scene.startSec ?? 0) + (scene.audioClip.playAtSceneSec ?? 0)) * fps
        );
        const clipDurFrames = Math.max(
          1,
          Math.round((scene.audioClip.durationSec ?? 4) * fps)
        );
        const trimFrom = Math.round((scene.audioClip.trimStartSec ?? 0) * fps);

        return (
          <Sequence
            key={`clip-${scene.id}`}
            from={clipStartFrame}
            durationInFrames={clipDurFrames}
            name={`Archival Audio (${scene.id})`}
          >
            <Audio
              src={staticFile(scene.audioClip.src)}
              startFrom={trimFrom}
              volume={scene.audioClip.volume ?? 0.95}
            />
          </Sequence>
        );
      })}

      {/* Per-Scene Viral SFX Layer (Impacts, Whooshes, Alarms, Risers, Splashes) */}
      {episode.scenes.map((scene) => {
        if (!scene.sfx || scene.sfx.length === 0) return null;
        return scene.sfx.map((cue, cIdx) => {
          const resolvedSrc = cue.src || (cue.type ? `audio/sfx/${cue.type}.wav` : '');
          if (!resolvedSrc) return null;
          const sfxStartFrame = Math.max(
            0,
            Math.round(((scene.startSec ?? 0) + (cue.atSceneSec ?? 0)) * fps)
          );
          return (
            <Sequence
              key={`sfx-${scene.id}-${cIdx}`}
              from={sfxStartFrame}
              durationInFrames={Math.round(fps * 2.5)}
              name={`SFX ${cue.type || 'custom'} (${scene.id})`}
            >
              <Audio src={staticFile(resolvedSrc)} volume={cue.volume ?? 0.45} />
            </Sequence>
          );
        });
      })}

      {/* Visual Scene Timeline */}
      {episode.scenes.map((scene, idx) => {
        const startFrame = Math.round((scene.startSec ?? 0) * fps);
        const endFrame = Math.round(
          (scene.endSec ?? (scene.startSec ?? 0) + (scene.durationSec ?? 5)) * fps
        );
        const sceneDurFrames = Math.max(1, endFrame - startFrame);

        return (
          <Sequence
            key={scene.id}
            from={startFrame}
            durationInFrames={sceneDurFrames}
            name={`${idx + 1}. ${scene.type} (${scene.id})`}
          >
            <SceneWrapper
              scene={scene}
              sceneFrames={sceneDurFrames}
              isFirst={idx === 0}
              isLast={idx === episode.scenes.length - 1}
              isShortsPacing={isShortsPacing}
              seamlessLoop={seamlessLoop}
              viralMotion={viralMotion}
              useOmniPosterFallback={useOmniPosterFallback}
            />
          </Sequence>
        );
      })}

      {/* Persistent Documentary HUD & Vignette */}
      <CinematicOverlay
        channelName={episode.channelName}
        badge={activeScene?.badge}
        hudStyle={episode.hudStyle}
        scenes={episode.scenes}
      />

      {/* Optional First-2-Second Pattern-Interrupt Hook Banner */}
      {episode.hookBanner ? <HookBannerOverlay text={episode.hookBanner} /> : null}

      {/* Auto-Synced Word-by-Word Kinetic Captions */}
      {episode.words && episode.words.length > 0 ? (
        theme.captionStyle === 'editorial-highlight' ? (
          <EditorialCaptions words={episode.words} />
        ) : (
          <KineticCaptions words={episode.words} />
        )
      ) : null}
    </AbsoluteFill>
  );
};

export const StoryToldVideo: React.FC<{
  episode: EpisodeConfig;
  useOmniPosterFallback?: boolean;
}> = ({ episode, useOmniPosterFallback = false }) => {
  return (
    <StoryThemeProvider
      preset={episode.themePreset || 'modern-radar'}
      accentOverride={episode.accentColor}
      captionStyleOverride={episode.captionStyle}
    >
      <StoryToldVideoInner
        episode={episode}
        useOmniPosterFallback={useOmniPosterFallback}
      />
    </StoryThemeProvider>
  );
};
