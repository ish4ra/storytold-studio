import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { EpisodeConfig, EpisodeScene } from '../../types/episode';
import { getSceneKicker, getStageLabel, isKeyBeat, useHud } from '../../hud';
import { getSafeLayout, useStoryTheme } from '../../theme';
import { useDocumentary } from '../../documentary';
import { CinematicOverlay } from '../CinematicOverlay';
import { FilmGrain } from './FilmGrain';
import { Letterbox } from './Letterbox';

/** Scene types that render their own v4 `SceneHeadline` (badge is used as their kicker fallback). */
export const HEADLINE_SCENE_TYPES: ReadonlySet<EpisodeScene['type']> = new Set([
  'archival-clip',
  'omni-clip',
  'animated-scene',
  'illustrated-scene',
]);

const THIN_SANS = '"Inter", "SF Pro Display", "Helvetica Neue", system-ui, sans-serif';
const EDITORIAL_SERIF = '"Playfair Display", "Iowan Old Style", "Georgia", "Times New Roman", serif';
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/**
 * v4 persistent episode chrome. Replaces the always-on v3 pill stack with one of 5 visual
 * identities (see `src/hud.tsx`). Also owns the first-seconds hook treatment.
 */
export const HudChrome: React.FC<{
  episode: EpisodeConfig;
  activeScene?: EpisodeScene;
  sceneStartFrame: number;
}> = ({ episode, activeScene, sceneStartFrame }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();
  const hud = useHud();
  const isDoc = useDocumentary();
  const sceneFrame = Math.max(0, frame - sceneStartFrame);

  const hookFrames = Math.round(fps * 2.4);
  const hookActive = Boolean(episode.hookBanner) && frame <= hookFrames;

  // ---------------- Legacy tactical HUD: at most ONE top tag ----------------
  if (hud.id === 'tactical-hud') {
    const singleTag =
      (hookActive ? episode.hookBanner : undefined) ??
      activeScene?.badge ??
      getSceneKicker(activeScene) ??
      episode.channelName;
    return <CinematicOverlay channelName={episode.channelName} singleTag={singleTag} />;
  }

  // ---------------- v4 cinematic identities ----------------
  // Crisp 3D stage-label scenes stay clean: no sepia paper tone, no grain
  // sleepeat3d, time3d and demon3d are bright studios: grain and a dark vignette would only grey them
  const brightStage = activeScene?.type === 'animated-scene' && /^(sleepeat3d|time3d|demon3d)-/.test(activeScene.animationId);
  const cleanStage = brightStage || Boolean(getStageLabel(activeScene)) || (isDoc && activeScene?.type === 'animated-scene');
  // A stray vertical film scratch reads as a render glitch over the clean halfbrain3d / voice3d / truce3d / dogs3d stages
  const scratches = !isDoc && !(activeScene?.type === 'animated-scene' && /^(halfbrain3d|voice3d|truce3d|dogs3d)-/.test(activeScene.animationId));
  // voice3d scenes cut on matched cameras: the bars ease in once, then hold steady across cuts
  const matchCut = activeScene?.type === 'animated-scene' && activeScene.animationId.startsWith('voice3d-');
  // Documentary plates are pure type on charcoal: a vignette would only grey their left edge
  const plate = isDoc && !!activeScene && ['chapter-beat', 'timeline-stat', 'split-reveal'].includes(activeScene.type);
  const vignetteAlpha = plate || brightStage ? 0 : hud.vignette;
  const flashOn = hud.id === 'noir-cinema' && isKeyBeat(activeScene);
  const flash = flashOn ? interpolate(sceneFrame, [0, 3, 12], [0, 1, 0], clamp) : 0;

  const showBadgeLowerThird =
    hud.id === 'netflix-doc' &&
    activeScene?.badge &&
    !HEADLINE_SCENE_TYPES.has(activeScene.type) &&
    !hookActive;
  const badgeEnter = spring({
    frame: Math.max(0, sceneFrame - 6),
    fps,
    config: { damping: 22, stiffness: 140, mass: 0.7, overshootClamping: true },
  });
  const badgeFade = interpolate(sceneFrame, [Math.round(fps * 3.2), Math.round(fps * 3.8)], [1, 0], clamp);

  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {/* Soft cinematic vignette */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse at center, rgba(0,0,0,0) ${hud.id === 'noir-cinema' ? 34 : 48}%, rgba(0,0,0,${vignetteAlpha.toFixed(2)}) 100%)`,
        }}
      />

      {/* Warm paper tone (editorial) */}
      {hud.paperTone && !cleanStage ? (
        <AbsoluteFill style={{ background: 'rgba(214, 180, 128, 0.10)', mixBlendMode: 'soft-light' }} />
      ) : null}

      {cleanStage ? null : <FilmGrain strength={hud.grain} warm={hud.paperTone} scratches={scratches} />}

      {hud.letterbox ? <Letterbox sceneFrame={matchCut ? frame : sceneFrame} /> : null}

      {/* Noir key-beat red/amber edge flash */}
      {flash > 0 ? (
        <AbsoluteFill
          style={{
            boxShadow: `inset 0 0 ${Math.round(layout.isVertical ? 220 : 180)}px ${theme.accentAlert}`,
            opacity: flash * 0.75,
          }}
        />
      ) : null}

      {/* Ultra-subtle corner watermark */}
      {hud.watermark ? (
        <div
          style={{
            position: 'absolute',
            top: hud.letterbox && layout.isVertical ? height * 0.07 + 22 : layout.isVertical ? 72 : 34,
            right: layout.isVertical ? 48 : 56,
            fontFamily: THIN_SANS,
            fontSize: layout.isVertical ? 15 : 13,
            fontWeight: 600,
            letterSpacing: '0.38em',
            textTransform: 'uppercase',
            color: '#FFFFFF',
            opacity: 0.16,
          }}
        >
          {episode.channelName || 'STORYTOLD'}
        </div>
      ) : null}

      {/* Netflix-doc lower-third for scene types without their own headline */}
      {showBadgeLowerThird ? (
        <div
          style={{
            position: 'absolute',
            left: layout.padX,
            bottom: layout.isVertical ? layout.captionBottom + 250 : 150,
            opacity: Math.min(badgeEnter, badgeFade),
          }}
        >
          <div style={{ width: 96, height: 2, background: theme.accentPrimary, marginBottom: 12 }} />
          <div
            style={{
              fontFamily: THIN_SANS,
              fontSize: layout.isVertical ? 22 : 18,
              fontWeight: 400,
              letterSpacing: '0.22em',
              textTransform: 'uppercase',
              color: 'rgba(255,255,255,0.86)',
              textShadow: '0 2px 12px rgba(0,0,0,0.9)',
            }}
          >
            {activeScene?.badge}
          </div>
        </div>
      ) : null}

      {hookActive && episode.hookBanner ? <HookTitle text={episode.hookBanner} /> : null}
    </AbsoluteFill>
  );
};

/** First-2.4s hook treatment, styled per HUD identity (minimal-cinema shows nothing). */
const HookTitle: React.FC<{ text: string }> = ({ text }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();
  const hud = useHud();

  const maxFrames = Math.round(fps * 2.4);
  const enter = spring({ frame, fps, config: { damping: 24, stiffness: 150, mass: 0.7, overshootClamping: true } });
  const exit = interpolate(frame, [maxFrames - 10, maxFrames], [1, 0], clamp);
  const opacity = Math.min(enter, exit);
  // cold-open sits in the upper third; serif/noir hooks sit mid-frame so they never collide with
  // the scene's own top headline card / title
  const top =
    hud.hookStyle === 'cold-open'
      ? layout.isVertical
        ? height * 0.2
        : height * 0.18
      : layout.isVertical
        ? height * 0.4
        : height * 0.36;

  switch (hud.hookStyle) {
    case 'cold-open':
      return (
        <div style={{ position: 'absolute', top, left: layout.padX, right: layout.padX, textAlign: 'center', opacity }}>
          <div
            style={{
              fontFamily: THIN_SANS,
              fontSize: layout.isVertical ? 38 : 34,
              fontWeight: 300,
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
              color: '#FFFFFF',
              lineHeight: 1.3,
              textShadow: '0 2px 22px rgba(0,0,0,0.9)',
            }}
          >
            {text}
          </div>
          <div
            style={{
              margin: '16px auto 0',
              width: 90,
              height: 2,
              background: theme.accentPrimary,
              transform: `scaleX(${enter})`,
            }}
          />
        </div>
      );
    case 'serif-card':
      return (
        <div
          style={{
            position: 'absolute',
            top,
            left: layout.padX,
            right: layout.padX,
            display: 'flex',
            justifyContent: 'center',
            opacity,
            transform: `translateY(${interpolate(enter, [0, 1], [20, 0])}px) rotate(-0.8deg)`,
          }}
        >
          <div
            style={{
              background: '#F4EEE3',
              padding: layout.isVertical ? '22px 30px' : '18px 28px',
              borderLeft: `6px solid ${theme.accentAlert}`,
              boxShadow: '0 20px 44px rgba(0,0,0,0.6)',
              fontFamily: EDITORIAL_SERIF,
              fontSize: layout.isVertical ? 50 : 44,
              fontWeight: 800,
              lineHeight: 1.08,
              color: '#141210',
              textAlign: 'left',
              maxWidth: layout.isVertical ? '100%' : '60%',
            }}
          >
            {text}
          </div>
        </div>
      );
    case 'noir-caps':
      return (
        <div style={{ position: 'absolute', top, left: layout.padX, right: layout.padX, textAlign: 'center', opacity }}>
          <div
            style={{
              fontFamily: THIN_SANS,
              fontSize: layout.isVertical ? 34 : 30,
              fontWeight: 500,
              letterSpacing: '0.34em',
              textTransform: 'uppercase',
              color: '#F4F4F5',
              lineHeight: 1.45,
              textShadow: '0 2px 24px rgba(0,0,0,0.95)',
            }}
          >
            {text}
          </div>
          <div style={{ margin: '18px auto 0', width: 60, height: 3, background: theme.accentAlert }} />
        </div>
      );
    default:
      return null;
  }
};
