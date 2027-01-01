import React, { useMemo } from 'react';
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
import { StoryThemeProvider, useStoryTheme } from './theme';
import { resolveHudStyle, useHud } from './hud';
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
import { ArchivalProofOverlay } from './components/ArchivalProofOverlay';
import { KineticCaptions } from './components/KineticCaptions';
import { AmbienceBeds, chapterBreath, DOC_BG, DocumentaryProvider, SceneWordsProvider } from './documentary';
import { HudChrome } from './components/hud/HudChrome';

const SceneWrapper: React.FC<{
  scene: EpisodeScene;
  sceneFrames: number;
  isFirst: boolean;
  isLast: boolean;
  isShortsPacing: boolean;
  seamlessLoop: boolean;
  viralMotion: boolean;
  /** documentary pacing: dissolve only where a chapter card meets the story, hard cut everywhere else */
  docCut?: { in: boolean; out: boolean };
  useOmniPosterFallback?: boolean;
}> = ({
  scene,
  sceneFrames,
  isFirst,
  isLast,
  isShortsPacing,
  seamlessLoop,
  viralMotion,
  docCut,
  useOmniPosterFallback = false,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Snappier 5-frame crossfade for viral Shorts vs 12-frame cinematic dissolve for long-form
  const transFrames = isShortsPacing ? 5 : docCut ? 16 : 12;
  // voice3d scenes match cameras across their cuts, vault3d, sleepeat3d, time3d and demon3d scenes hard cut on the beat: no dip to black
  const matchCut = scene.type === 'animated-scene' && /^(voice3d|vault3d|sleepeat3d|time3d|demon3d)-/.test(scene.animationId);

  // The bright studios hold their last frame instead of greying out under the closing question
  const holdEnd = scene.type === 'animated-scene' && /^(sleepeat3d|time3d|demon3d)-/.test(scene.animationId);

  const fadeIn = isFirst || matchCut || docCut?.in
    ? 1
    : interpolate(frame, [0, transFrames], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });

  const fadeOut =
    (isLast && (seamlessLoop || holdEnd)) || (!isLast && (matchCut || docCut?.out))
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
  const edgeFade = fadeIn * fadeOut * (episode.pacing === 'documentary' ? chapterBreath(t, episode.scenes) : 1);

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
  audioOnly?: boolean;
}> = ({ episode, useOmniPosterFallback = false, audioOnly = false }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const theme = useStoryTheme();
  const hud = useHud();
  const currentSec = frame / fps;

  const sceneCuts = useMemo(() => episode.scenes.map((s) => s.startSec ?? 0), [episode.scenes]);

  // Pure WebGL episodes (brain3d-* / sleep3d-* / voice3d-*) carry exact art-directed light colors:
  // keep the HUD's contrast grade but never desaturate them.
  const isWebGlEpisode = episode.scenes.every(
    (s) => s.type === 'animated-scene' && /^(brain3d|sleep3d|voice3d|dogs3d|sleepeat3d|time3d|demon3d)-/.test(s.animationId)
  );
  const sceneFilter =
    isWebGlEpisode && hud.sceneFilter
      ? hud.sceneFilter.replace(/saturate\([^)]*\)\s*/g, '').trim() || undefined
      : hud.sceneFilter;

  const isShortsPacing = episode.pacing === 'shorts';
  const isDoc = episode.pacing === 'documentary';
  const seamlessLoop = Boolean(episode.seamlessLoop);
  const viralMotion = Boolean(episode.viralMotion ?? isShortsPacing);

  const activeScene =
    episode.scenes.find(
      (s) =>
        currentSec >= (s.startSec ?? 0) &&
        currentSec < (s.endSec ?? Number.MAX_SAFE_INTEGER)
    ) || episode.scenes[episode.scenes.length - 1];

  const musicStartFrame = Math.round((episode.musicStartSec ?? 0) * fps);

  // truce3d fades dip to its own frozen midnight, not the theme's warm brown
  const isTruce = episode.scenes.every((s) => s.type === 'animated-scene' && s.animationId.startsWith('truce3d-'));

  // nyos3d dips to its own volcanic charcoal
  const isNyos = episode.scenes.every((s) => s.type === 'animated-scene' && s.animationId.startsWith('nyos3d-'));

  // dogs3d dips to its own twilight navy
  const isDogs = episode.scenes.every((s) => s.type === 'animated-scene' && s.animationId.startsWith('dogs3d-'));

  // sleepeat3d stays in its bright studio: slate, never black
  const isSleepEat = episode.scenes.every((s) => s.type === 'animated-scene' && s.animationId.startsWith('sleepeat3d-'));

  // time3d stays in its sunlit studio: warm slate, never black
  const isTime = episode.scenes.every((s) => s.type === 'animated-scene' && s.animationId.startsWith('time3d-'));

  // demon3d stays in its floodlit lab: clinical slate, never black
  const isDemon = episode.scenes.every((s) => s.type === 'animated-scene' && s.animationId.startsWith('demon3d-'));

  return (
    <AbsoluteFill style={{ backgroundColor: isDemon ? '#18202C' : isTime ? '#3B4559' : isSleepEat ? '#334155' : isDogs ? '#070B14' : isTruce ? '#060B14' : isNyos || isDoc ? DOC_BG : theme.bg }}>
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

      {/* Quiet looping beds (scene.ambience) */}
      <AmbienceBeds episode={episode} />

      {audioOnly ? null : (
      <>
      {/* Visual Scene Timeline (noir-cinema grades the whole scene layer) */}
      <AbsoluteFill style={{ filter: sceneFilter }}>
        {episode.scenes.map((scene, idx) => {
          const startFrame = Math.round((scene.startSec ?? 0) * fps);
          const endFrame = Math.round(
            (scene.endSec ?? (scene.startSec ?? 0) + (scene.durationSec ?? 5)) * fps
          );
          // The composition can round one frame longer than its last scene; sleepeat3d, time3d and demon3d never fade, so they must fill it
          const sceneDurFrames = Math.max(1, ((isSleepEat || isTime || isDemon) && idx === episode.scenes.length - 1 ? Math.max(endFrame, durationInFrames) : endFrame) - startFrame);

          return (
            <Sequence
              key={scene.id}
              from={startFrame}
              durationInFrames={sceneDurFrames}
              name={`${idx + 1}. ${scene.type} (${scene.id})`}
            >
              <SceneWordsProvider words={episode.words} scene={scene}>
                <SceneWrapper
                  scene={scene}
                  sceneFrames={sceneDurFrames}
                  isFirst={idx === 0}
                  isLast={idx === episode.scenes.length - 1}
                  isShortsPacing={isShortsPacing}
                  seamlessLoop={seamlessLoop}
                  viralMotion={viralMotion}
                  docCut={
                    isDoc
                      ? {
                          in: scene.type !== 'chapter-beat' && episode.scenes[idx - 1]?.type !== 'chapter-beat',
                          out: scene.type !== 'chapter-beat' && episode.scenes[idx + 1]?.type !== 'chapter-beat',
                        }
                      : undefined
                  }
                  useOmniPosterFallback={useOmniPosterFallback}
                />
              </SceneWordsProvider>
            </Sequence>
          );
        })}
      </AbsoluteFill>

      {/* v4 Persistent HUD Chrome (hudStyle identity) + First-Seconds Hook Treatment */}
      <HudChrome
        episode={episode}
        activeScene={activeScene}
        sceneStartFrame={Math.round((activeScene?.startSec ?? 0) * fps)}
      />

      {/* Auto-Synced Word-by-Word Kinetic Captions */}
      {episode.words && episode.words.length > 0 ? (
        <KineticCaptions words={episode.words} cuts={sceneCuts} />
      ) : null}
      </>
      )}
    </AbsoluteFill>
  );
};

export const StoryToldVideo: React.FC<{
  episode: EpisodeConfig;
  useOmniPosterFallback?: boolean;
  /** Mix the soundtrack without mounting a single scene (scripts/render_chunks.mjs) */
  audioOnly?: boolean;
}> = ({ episode, useOmniPosterFallback = false, audioOnly = false }) => {
  return (
    <StoryThemeProvider
      preset={episode.themePreset || 'modern-radar'}
      accentOverride={episode.accentColor}
      captionStyleOverride={episode.captionStyle}
      captionPillAccent={episode.captionPillAccent}
      captionPop={episode.captionPop}
      captionSteadyPop={episode.captionSteadyPop}
      hudStyle={resolveHudStyle(episode)}
    >
      <DocumentaryProvider active={episode.pacing === 'documentary'}>
        <StoryToldVideoInner
          episode={episode}
          useOmniPosterFallback={useOmniPosterFallback}
          audioOnly={audioOnly}
        />
      </DocumentaryProvider>
    </StoryThemeProvider>
  );
};
