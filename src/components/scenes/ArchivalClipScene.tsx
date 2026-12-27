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
import { ArchivalClipScene as ArchivalClipSceneData, ArchivalFitMode } from '../../types/episode';
import { useDocumentary } from '../../documentary';
import { getSafeLayout } from '../../theme';
import { useHud } from '../../hud';
import { FocusRing, SceneHeadline } from '../hud/SceneHeadline';
import { FilmGrain } from '../hud/FilmGrain';
import { LightLeak } from '../hud/LightLeak';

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

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** Shared archival media element (photo or real public-domain video) used by every framing mode. */
const ArchivalMedia: React.FC<{
  scene: ArchivalClipSceneData;
  filterCss: string;
  style?: React.CSSProperties;
  /** Blurred backdrop copy: always muted */
  backdrop?: boolean;
}> = ({ scene, filterCss, style, backdrop = false }) => {
  const { fps } = useVideoConfig();
  const src = staticFile(scene.src);
  const mediaStyle: React.CSSProperties = {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    filter: filterCss,
    ...style,
  };
  if (scene.mediaType === 'video') {
    const muted = backdrop || (scene.muted ?? true);
    return (
      <OffthreadVideo
        src={src}
        startFrom={Math.max(0, Math.round((scene.trimStartSec ?? 0) * fps))}
        playbackRate={scene.playbackRate ?? 1}
        muted={muted}
        volume={muted ? 0 : (scene.volume ?? 0.35)}
        style={mediaStyle}
      />
    );
  }
  return <Img src={src} style={mediaStyle} />;
};

/** Blurred, dimmed full-cover backdrop so non-matching aspect ratios never leave a black void. */
const BlurredBackdrop: React.FC<{ scene: ArchivalClipSceneData; filterCss: string; brightness?: number }> = ({
  scene,
  filterCss,
  brightness = 0.34,
}) => (
  <ArchivalMedia
    scene={scene}
    filterCss={`${filterCss} blur(28px) brightness(${brightness})`}
    backdrop
    style={{
      position: 'absolute',
      inset: -40,
      width: 'calc(100% + 80px)',
      height: 'calc(100% + 80px)',
      transform: 'scale(1.12)',
    }}
  />
);

/**
 * Hybrid Documentary Scene for authentic archival photos & real public-domain video clips.
 *
 * v4 framing modes (`fitMode`, defaulted by `hudStyle` when omitted):
 *  - full-bleed-kenburns: edge-to-edge slow zoom/pan + 16mm grain + caption-safe vignette
 *  - parallax-float: large 88%-width editorial plate with 3D tilt/float, soft shadow & light leak
 *  - dossier-frame / cover: legacy v3 framing (tactical-hud)
 */
export const ArchivalClipScene: React.FC<{
  scene: ArchivalClipSceneData;
  sceneFrames: number;
}> = ({ scene, sceneFrames }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const hud = useHud();
  const isDoc = useDocumentary();

  const isPhoto = scene.mediaType === 'photo';
  const progress = interpolate(frame, [0, Math.max(sceneFrames, 1)], [0, 1], clamp);
  const filterCss = getFilterCss(scene.filterMode);

  const fit: ArchivalFitMode =
    scene.fitMode ??
    (hud.archivalDefaultFit === 'legacy'
      ? layout.isVertical && isPhoto
        ? 'dossier-frame'
        : 'cover'
      : hud.archivalDefaultFit);

  const isTactical = hud.id === 'tactical-hud';
  const showFlash = scene.cameraFlash ?? (isTactical && isPhoto);
  const flashOpacity = showFlash ? interpolate(frame, [0, 2, 7], [0.75, 0.35, 0], clamp) : 0;

  const motion = scene.motion ?? 'zoom-in';

  let body: React.ReactNode;

  if (fit === 'full-bleed-kenburns') {
    // Slow, wide Ken Burns + sub-pixel 16mm gate weave
    let scale = 1.06;
    let tx = 0;
    let ty = 0;
    if (isPhoto) {
      if (motion === 'zoom-out') {
        scale = interpolate(progress, [0, 1], [1.2, 1.06]);
        ty = interpolate(progress, [0, 1], [-10, 8]);
      } else if (motion === 'pan-right') {
        scale = 1.16;
        tx = interpolate(progress, [0, 1], [-42, 42]);
      } else if (motion === 'pan-left') {
        scale = 1.16;
        tx = interpolate(progress, [0, 1], [42, -42]);
      } else {
        scale = interpolate(progress, [0, 1], [1.06, 1.2]);
        ty = interpolate(progress, [0, 1], [10, -14]);
      }
    } else {
      scale = interpolate(progress, [0, 1], [1.02, 1.08]);
    }
    tx += Math.sin(frame * 1.7) * 0.5;
    ty += Math.cos(frame * 2.3) * 0.5;

    body = (
      <>
        <AbsoluteFill
          style={{ transform: `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${scale.toFixed(4)})` }}
        >
          <ArchivalMedia scene={scene} filterCss={filterCss} />
        </AbsoluteFill>
        {/* Caption-safe dark gradient vignette: light top fade, strong bottom ~45% */}
        <AbsoluteFill
          style={{
            background:
              'linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.0) 18%, rgba(0,0,0,0.0) 52%, rgba(0,0,0,0.55) 74%, rgba(0,0,0,0.9) 100%)',
          }}
        />
        <AbsoluteFill
          style={{ background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,0.5) 100%)' }}
        />
        <FilmGrain strength={Math.max(0, 0.55 - hud.grain)} />
      </>
    );
  } else if (fit === 'parallax-float') {
    const t = frame / fps;
    const enter = spring({
      frame,
      fps,
      config: { damping: 24, stiffness: 110, mass: 0.9, overshootClamping: true },
    });
    // Documentary plates hang almost still
    const calm = isDoc ? 0.3 : 1;
    const rotY = Math.sin(t * 0.35) * 2.6 * calm;
    const rotX = Math.cos(t * 0.27) * 1.8 * calm;
    const floatY = Math.sin(t * 0.5) * 10 * calm;
    const innerScale = isPhoto
      ? interpolate(progress, [0, 1], motion === 'zoom-out' ? [1.14, 1.04] : [1.04, 1.14])
      : interpolate(progress, [0, 1], [1.0, 1.05]);
    const innerTx =
      isPhoto && motion === 'pan-right'
        ? interpolate(progress, [0, 1], [-24, 24])
        : isPhoto && motion === 'pan-left'
          ? interpolate(progress, [0, 1], [24, -24])
          : 0;

    // Documentary: close to the photo's own shape and size, above the caption line and the subtitles
    const docWide = isDoc && !layout.isVertical;
    const plateW = layout.isVertical ? width * 0.88 : docWide ? height * 1.05 : width * 0.8;
    const plateH = layout.isVertical ? height * 0.58 : docWide ? height * 0.69 : height * 0.76;
    const plateTop = layout.isVertical ? height * 0.15 : docWide ? height * 0.055 : height * 0.1;

    body = (
      <>
        <BlurredBackdrop scene={scene} filterCss={filterCss} brightness={0.3} />
        <AbsoluteFill style={{ background: 'radial-gradient(ellipse at center, rgba(0,0,0,0.1) 30%, rgba(0,0,0,0.6) 100%)' }} />
        <div
          style={{
            position: 'absolute',
            left: (width - plateW) / 2,
            top: plateTop,
            width: plateW,
            height: plateH,
            perspective: 1600,
          }}
        >
          <div
            style={{
              width: '100%',
              height: '100%',
              position: 'relative',
              overflow: 'hidden',
              borderRadius: 4,
              border: '1px solid rgba(255,255,255,0.16)',
              backgroundColor: '#0A0C10',
              boxShadow: '0 50px 110px rgba(0,0,0,0.75), 0 12px 30px rgba(0,0,0,0.5)',
              opacity: enter,
              transform: `translateY(${(floatY + interpolate(enter, [0, 1], [30, 0])).toFixed(2)}px) rotateX(${rotX.toFixed(3)}deg) rotateY(${rotY.toFixed(3)}deg) scale(${interpolate(enter, [0, 1], [0.96, 1]).toFixed(4)})`,
            }}
          >
            <ArchivalMedia
              scene={scene}
              filterCss={filterCss}
              style={{ transform: `translateX(${innerTx.toFixed(1)}px) scale(${innerScale.toFixed(4)})` }}
            />
            {isDoc ? null : <LightLeak intensity={0.24} seed={scene.id.length} />}
            <AbsoluteFill style={{ boxShadow: 'inset 0 0 80px rgba(0,0,0,0.45)' }} />
          </div>
        </div>
        {/* Bottom caption-safe fade */}
        <AbsoluteFill
          style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0) 70%, rgba(0,0,0,0.65) 100%)' }}
        />
      </>
    );
  } else {
    // ---------------- Legacy v3 framing: dossier-frame / cover ----------------
    let scale = 1.04;
    let tx = 0;
    let ty = 0;
    if (isPhoto) {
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
    const useDossierFrame = fit === 'dossier-frame';

    body = (
      <>
        {isPhoto || useDossierFrame ? <BlurredBackdrop scene={scene} filterCss={filterCss} /> : null}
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
              <ArchivalMedia
                scene={scene}
                filterCss={filterCss}
                style={{
                  transform: isPhoto
                    ? `translate(${(tx * 0.6).toFixed(1)}px, ${(ty * 0.6).toFixed(1)}px) scale(${scale.toFixed(4)})`
                    : `scale(${scale.toFixed(4)})`,
                }}
              />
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
            <ArchivalMedia scene={scene} filterCss={filterCss} />
          </AbsoluteFill>
        )}
        <AbsoluteFill
          style={{
            background:
              'linear-gradient(180deg, rgba(4,7,11,0.82) 0%, rgba(4,7,11,0.18) 28%, rgba(4,7,11,0.14) 64%, rgba(4,7,11,0.88) 100%)',
          }}
        />
      </>
    );
  }

  return (
    <AbsoluteFill style={{ backgroundColor: '#05070A', overflow: 'hidden' }}>
      {body}

      {/* Subtle documentary film-frame corner brackets (legacy tactical identity only) */}
      {isTactical ? (
        <div
          style={{
            position: 'absolute',
            inset: layout.isVertical ? '138px 34px 230px 34px' : '92px 48px 150px 48px',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: 12,
            pointerEvents: 'none',
          }}
        />
      ) : null}

      <SceneHeadline
        kicker={scene.eraLabel ?? scene.badge}
        title={scene.title}
        subtitle={scene.subtitle}
        highlight={scene.callout?.highlightHeadline}
        sourceCredit={scene.sourceCredit}
        isArchival
      />

      <FocusRing callout={scene.callout} />

      {flashOpacity > 0 ? (
        <AbsoluteFill style={{ backgroundColor: '#FFFFFF', opacity: flashOpacity, pointerEvents: 'none' }} />
      ) : null}
    </AbsoluteFill>
  );
};
