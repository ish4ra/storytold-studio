import React from 'react';
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { ArchivalCallout } from '../../types/episode';
import { useHud } from '../../hud';
import { getSafeLayout, useStoryTheme } from '../../theme';
import { useDocumentary } from '../../documentary';

export interface SceneHeadlineProps {
  /** Era stamp / location tag / eyebrow / badge */
  kicker?: string;
  /** Clean architectural stage label: replaces the editorial paper card with a hairline label */
  stageLabel?: string;
  /** Bright 3D stage: crisp dark edges on the stage label instead of a soft dark falloff */
  brightStage?: boolean;
  /** Topographic survey line (coordinates, elevation): draws the stage label as a small map stamp */
  survey?: string;
  title?: string;
  subtitle?: string;
  /** Legacy yellow highlighter headline (tactical) — rendered as an accent line in editorial */
  highlight?: string;
  sourceCredit?: string;
  isArchival?: boolean;
}

const EDITORIAL_SERIF = '"Playfair Display", "Iowan Old Style", "Georgia", "Times New Roman", serif';
const THIN_SANS = '"Inter", "SF Pro Display", "Helvetica Neue", system-ui, sans-serif';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/**
 * Shared v4 scene typography block. Renders the scene's kicker / title / subtitle / highlight /
 * source credit according to the active `hudStyle` profile — replacing the v3 stack of
 * era pill + source pill + title + yellow highlighter bar.
 */
export const SceneHeadline: React.FC<SceneHeadlineProps> = ({
  kicker,
  stageLabel,
  brightStage = false,
  survey,
  title,
  subtitle,
  highlight,
  sourceCredit,
  isArchival = false,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();
  const hud = useHud();
  const isDoc = useDocumentary();

  const enter = spring({
    frame: Math.max(0, frame - 6),
    fps,
    config: { damping: 22, stiffness: 140, mass: 0.7, overshootClamping: true },
  });

  const fadeAfter = (sec: number) =>
    interpolate(frame, [Math.round(fps * sec), Math.round(fps * (sec + 0.6))], [1, 0], clamp);

  const creditBottom = layout.isVertical ? layout.captionBottom + 196 : isDoc ? 226 : 26;

  // Small, quiet source credit used by every non-tactical style (archival only for netflix-doc)
  const quietCredit =
    sourceCredit && (isArchival || hud.sceneHeader !== 'lower-third') ? (
      <div
        style={{
          position: 'absolute',
          right: layout.padX,
          bottom: creditBottom,
          fontFamily: THIN_SANS,
          fontSize: layout.isVertical ? 15 : 13,
          fontWeight: 400,
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
          color: 'rgba(255,255,255,0.55)',
          textShadow: '0 1px 6px rgba(0,0,0,0.9)',
          opacity: enter,
          pointerEvents: 'none',
        }}
      >
        {sourceCredit}
      </div>
    ) : null;

  switch (hud.sceneHeader) {
    case 'none':
      return null;

    case 'lower-third': {
      if (!kicker && !title) return quietCredit;
      const ruleWipe = interpolate(frame, [8, 26], [0, 1], clamp);
      // Two-line documentary subtitles need the space under the lower third
      const opacity = Math.min(enter, fadeAfter(isDoc ? 5 : 3.4));
      return (
        <>
          <div
            style={{
              position: 'absolute',
              left: layout.padX,
              right: layout.padX,
              bottom: layout.isVertical ? layout.captionBottom + 250 : isDoc ? 226 : 150,
              opacity,
              transform: `translateX(${interpolate(enter, [0, 1], [-14, 0])}px)`,
              pointerEvents: 'none',
            }}
          >
            <div
              style={{
                width: layout.isVertical ? 120 : 96,
                height: 2,
                background: theme.accentPrimary,
                transformOrigin: 'left center',
                transform: `scaleX(${ruleWipe})`,
                marginBottom: 14,
              }}
            />
            {title ? (
              <div
                style={{
                  fontFamily: THIN_SANS,
                  fontSize: layout.isVertical ? 40 : 34,
                  fontWeight: 300,
                  letterSpacing: '0.01em',
                  color: '#FFFFFF',
                  lineHeight: 1.15,
                  textShadow: '0 2px 18px rgba(0,0,0,0.85)',
                  maxWidth: layout.isVertical ? '92%' : '55%',
                }}
              >
                {title}
              </div>
            ) : null}
            {kicker ? (
              <div
                style={{
                  marginTop: title ? 8 : 0,
                  fontFamily: THIN_SANS,
                  // A lone stage label has to stay legible on a phone
                  fontSize: stageLabel && !title ? (layout.isVertical ? 30 : isDoc ? 24 : 22) : layout.isVertical ? 20 : 17,
                  fontWeight: stageLabel && !title ? 600 : 500,
                  letterSpacing: isDoc ? '0.16em' : '0.24em',
                  textTransform: 'uppercase',
                  color: isDoc ? 'rgba(255,255,255,0.94)' : 'rgba(255,255,255,0.78)',
                  textShadow: isDoc ? '0 1px 3px rgba(0,0,0,0.95), 0 2px 16px rgba(0,0,0,0.9)' : '0 2px 12px rgba(0,0,0,0.9)',
                }}
              >
                {kicker}
              </div>
            ) : null}
          </div>
          {quietCredit}
        </>
      );
    }

    case 'editorial-card': {
      if (stageLabel && survey) return <SurveyStamp text={stageLabel} survey={survey} />;
      if (stageLabel) return <StageLabel text={stageLabel} bright={brightStage} />;
      if (!kicker && !title && !highlight) return quietCredit;
      const opacity = Math.min(enter, fadeAfter(4.2));
      return (
        <>
          <div
            style={{
              position: 'absolute',
              top: layout.isVertical ? 150 : 84,
              left: layout.padX,
              maxWidth: layout.isVertical ? '80%' : '46%',
              opacity,
              transform: `translateY(${interpolate(enter, [0, 1], [18, 0])}px) rotate(-0.6deg)`,
              pointerEvents: 'none',
            }}
          >
            <div
              style={{
                background: '#F4EEE3',
                padding: layout.isVertical ? '22px 28px 24px' : '18px 24px 20px',
                boxShadow: '0 18px 40px rgba(0,0,0,0.55), 0 2px 0 rgba(0,0,0,0.12)',
                borderLeft: `6px solid ${theme.accentAlert}`,
              }}
            >
              {kicker ? (
                <div
                  style={{
                    fontFamily: THIN_SANS,
                    fontSize: layout.isVertical ? 17 : 15,
                    fontWeight: 700,
                    letterSpacing: '0.2em',
                    textTransform: 'uppercase',
                    color: theme.accentAlert,
                    marginBottom: title ? 8 : 0,
                  }}
                >
                  {kicker}
                </div>
              ) : null}
              {title ? (
                <div
                  style={{
                    fontFamily: EDITORIAL_SERIF,
                    fontSize: layout.isVertical ? 46 : 40,
                    fontWeight: 800,
                    lineHeight: 1.08,
                    color: '#141210',
                    letterSpacing: '-0.01em',
                  }}
                >
                  {title}
                </div>
              ) : null}
              {highlight || subtitle ? (
                <div
                  style={{
                    marginTop: 10,
                    fontFamily: EDITORIAL_SERIF,
                    fontStyle: 'italic',
                    fontSize: layout.isVertical ? 24 : 21,
                    color: '#3A332B',
                    lineHeight: 1.25,
                  }}
                >
                  {highlight ?? subtitle}
                </div>
              ) : null}
            </div>
            {sourceCredit ? (
              <div
                style={{
                  marginTop: 8,
                  fontFamily: THIN_SANS,
                  fontSize: layout.isVertical ? 14 : 12,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  color: 'rgba(244,238,227,0.72)',
                  textShadow: '0 1px 6px rgba(0,0,0,0.9)',
                }}
              >
                {sourceCredit}
              </div>
            ) : null}
          </div>
        </>
      );
    }

    case 'noir-title': {
      if (!title && !kicker) return quietCredit;
      const opacity = Math.min(enter, fadeAfter(3.6));
      return (
        <>
          <div
            style={{
              position: 'absolute',
              top: layout.isVertical ? height * 0.07 + 70 : height * 0.16,
              left: layout.padX,
              right: layout.padX,
              textAlign: 'center',
              opacity,
              pointerEvents: 'none',
            }}
          >
            {kicker ? (
              <div
                style={{
                  fontFamily: THIN_SANS,
                  fontSize: layout.isVertical ? 16 : 14,
                  fontWeight: 600,
                  letterSpacing: '0.42em',
                  textTransform: 'uppercase',
                  color: theme.accentAlert,
                  marginBottom: 12,
                }}
              >
                {kicker}
              </div>
            ) : null}
            {title ? (
              <div
                style={{
                  fontFamily: THIN_SANS,
                  fontSize: layout.isVertical ? 30 : 28,
                  fontWeight: 300,
                  letterSpacing: '0.28em',
                  textTransform: 'uppercase',
                  color: '#F4F4F5',
                  lineHeight: 1.35,
                  textShadow: '0 2px 20px rgba(0,0,0,0.95)',
                }}
              >
                {title}
              </div>
            ) : null}
          </div>
          {quietCredit}
        </>
      );
    }

    case 'tactical':
    default: {
      const highlightSweep = interpolate(frame, [12, 30], [0, 1], clamp);
      return (
        <>
          {title || subtitle || highlight ? (
            <div
              style={{
                position: 'absolute',
                top: layout.isVertical ? 154 : 104,
                left: layout.padX,
                right: layout.padX,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                opacity: enter,
                transform: `translateY(${interpolate(enter, [0, 1], [-14, 0])}px)`,
                pointerEvents: 'none',
              }}
            >
              {title ? (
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
                  {title}
                </div>
              ) : null}
              {subtitle ? (
                <div
                  style={{
                    fontFamily: theme.fontBody,
                    fontSize: layout.isVertical ? 22 : 20,
                    color: '#CBD5E1',
                    textShadow: '0 4px 16px rgba(0,0,0,0.9)',
                  }}
                >
                  {subtitle}
                </div>
              ) : null}
              {highlight ? (
                <div
                  style={{
                    marginTop: 6,
                    alignSelf: 'flex-start',
                    position: 'relative',
                    overflow: 'hidden',
                    borderRadius: 6,
                  }}
                >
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
                      opacity: interpolate(highlightSweep, [0.1, 0.4], [0, 1], clamp),
                    }}
                  >
                    {highlight}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
          {sourceCredit ? (
            <div
              style={{
                position: 'absolute',
                left: layout.padX,
                bottom: creditBottom,
                fontFamily: theme.fontMono,
                fontSize: layout.isVertical ? 14 : 12,
                fontWeight: 600,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: 'rgba(203,213,225,0.78)',
                textShadow: '0 1px 8px rgba(0,0,0,0.95)',
                opacity: enter,
                pointerEvents: 'none',
              }}
            >
              {sourceCredit}
            </div>
          ) : null}
        </>
      );
    }
  }
};

/** "STAGE 01 • SHEET PILES": amber hairline + tracked caps. No pill, no card, no highlighter. */
const StageLabel: React.FC<{ text: string; bright?: boolean }> = ({ text, bright = false }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();
  const parts = text.split('•').map((part) => part.trim());
  const overline = parts.length > 1 ? parts[0] : undefined;
  const headline = parts.length > 1 ? parts.slice(1).join(' • ') : parts[0];
  const wipe = interpolate(frame, [4, 20], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const enter = interpolate(frame, [8, 22], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const shadow = bright ? '0 2px 10px rgba(11,17,32,0.55)' : '0 2px 14px rgba(4,9,16,0.9)';
  const edge: React.CSSProperties = bright ? { WebkitTextStroke: '7px #0B1120', paintOrder: 'stroke fill', strokeLinejoin: 'round' } : {};

  return (
    <div
      style={{
        position: 'absolute',
        top: layout.isVertical ? 172 : 76,
        left: layout.padX,
        display: 'flex',
        gap: layout.isVertical ? 22 : 18,
        pointerEvents: 'none',
      }}
    >
      {/* Soft, edgeless falloff so the label stays legible when geometry passes behind it */}
      {bright ? null : <div
        style={{
          position: 'absolute',
          inset: layout.isVertical ? '-130px -220px -110px -200px' : '-80px -180px -70px -180px',
          background:
            'radial-gradient(ellipse at 42% 50%, rgba(5,11,19,0.80) 0%, rgba(5,11,19,0.56) 38%, rgba(5,11,19,0) 72%)',
          opacity: enter,
        }}
      />}
      <div
        style={{
          position: 'relative',
          width: 4,
          background: theme.accentPrimary,
          transformOrigin: 'center top',
          transform: `scaleY(${wipe})`,
        }}
      />
      <div style={{ position: 'relative', opacity: enter, transform: `translateX(${interpolate(enter, [0, 1], [-12, 0])}px)` }}>
        {overline ? (
          <div
            style={{
              marginBottom: 6,
              fontFamily: THIN_SANS,
              fontSize: layout.isVertical ? 25 : 20,
              fontWeight: 600,
              letterSpacing: '0.26em',
              textTransform: 'uppercase',
              color: theme.accentPrimary,
              textShadow: shadow,
              ...edge,
            }}
          >
            {overline}
          </div>
        ) : null}
        <div
          style={{
            fontFamily: THIN_SANS,
            fontSize: layout.isVertical ? 42 : 34,
            fontWeight: 600,
            letterSpacing: '0.045em',
            textTransform: 'uppercase',
            color: '#FFFFFF',
            textShadow: shadow,
            ...edge,
          }}
        >
          {headline}
        </div>
      </div>
    </div>
  );
};

/** Focus ring callout over a detail in an archival / omni frame, styled by the HUD profile. */
export const FocusRing: React.FC<{ callout?: ArchivalCallout }> = ({ callout }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useStoryTheme();
  const hud = useHud();

  if (!callout || callout.x === undefined || callout.y === undefined || hud.focusRing === 'none') {
    return null;
  }

  const enter = spring({
    frame: Math.max(0, frame - 14),
    fps,
    config: { damping: 14, stiffness: 220, mass: 0.55 },
  });
  const radius = callout.radius ?? 76;
  const isTactical = hud.focusRing === 'tactical';

  return (
    <div
      style={{
        position: 'absolute',
        left: `${callout.x}%`,
        top: `${callout.y}%`,
        transform: `translate(-50%, -50%) scale(${interpolate(enter, [0, 1], [isTactical ? 1.45 : 1.15, 1])})`,
        opacity: enter * (isTactical ? 1 : 0.8),
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          width: radius * 2,
          height: radius * 2,
          borderRadius: '50%',
          border: isTactical ? `4px solid ${theme.accentAlert}` : '2px solid rgba(255,255,255,0.82)',
          boxShadow: isTactical
            ? `0 0 28px ${theme.accentAlert}CC, inset 0 0 18px ${theme.accentAlert}40`
            : '0 0 18px rgba(0,0,0,0.55)',
          transform: isTactical ? `scale(${1 + 0.04 * Math.sin(frame * 0.2)})` : undefined,
        }}
      />
      {isTactical && callout.label ? (
        <div
          style={{
            position: 'absolute',
            top: radius * 2 + 12,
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
          {callout.label}
        </div>
      ) : null}
    </div>
  );
};

/** Map-margin stamp: registration cross, one quiet label, coordinates. No pill, no card. */
const SurveyStamp: React.FC<{ text: string; survey: string }> = ({ text, survey }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();
  const big = layout.isVertical;
  const wipe = interpolate(frame, [2, 18], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const enter = interpolate(frame, [6, 20], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const shadow = '0 1px 3px rgba(12,10,9,0.85), 0 2px 18px rgba(12,10,9,0.8)';
  const arm = big ? 34 : 26;
  return (
    <>
    <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: big ? 420 : 220, background: 'linear-gradient(180deg, rgba(12,10,9,0.50) 0%, rgba(12,10,9,0.40) 45%, rgba(12,10,9,0) 100%)', opacity: enter, pointerEvents: 'none' }} />
    <div style={{ position: 'absolute', top: big ? 176 : 72, left: layout.padX, display: 'flex', gap: big ? 22 : 16, pointerEvents: 'none' }}>
      <div style={{ position: 'relative', width: arm, height: arm, marginTop: 2, filter: 'drop-shadow(0 1px 3px rgba(12,10,9,0.8))' }}>
        <div style={{ position: 'absolute', left: arm / 2 - 1.5, top: 0, width: 3, height: arm, background: theme.accentPrimary, transform: `scaleY(${wipe})` }} />
        <div style={{ position: 'absolute', top: arm / 2 - 1.5, left: 0, height: 3, width: arm, background: theme.accentPrimary, transform: `scaleX(${wipe})` }} />
      </div>
      <div style={{ position: 'relative', opacity: enter }}>
        <div style={{ fontFamily: THIN_SANS, fontSize: big ? 33 : 24, fontWeight: 600, letterSpacing: '0.14em', lineHeight: 1.15, color: '#F5F5F4', textShadow: shadow, whiteSpace: 'nowrap' }}>{text}</div>
        <div style={{ marginTop: big ? 9 : 6, fontFamily: '"JetBrains Mono", "SF Mono", "Menlo", monospace', fontSize: big ? 21 : 15, fontWeight: 600, letterSpacing: '0.06em', color: 'rgba(245,245,244,0.92)', textShadow: shadow, whiteSpace: 'pre' }}>{survey}</div>
      </div>
    </div>
    </>
  );
};
