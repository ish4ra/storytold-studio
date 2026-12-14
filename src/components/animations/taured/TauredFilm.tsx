import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  interpolate,
  OffthreadVideo,
  Sequence,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import timelineRaw from '../../../data/taured-timeline.json';
import { TauredMap } from './TauredMap';
import { FilmGrain, TAURED, useTauredFonts, Vignette } from './tauredShared';

type Phrase = { text: string; start: number; end: number };
type Timeline = { speechEnd: number; phrases: Phrase[]; captions: Phrase[] };
const TL = timelineRaw as Timeline;
const ph = TL.phrases;

export const TAURED_FPS = 30;
export const TAURED_DURATION_SEC = 59.8;
const END_CARD_AT = 57.8;

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const ease = Easing.bezier(0.33, 0, 0.2, 1);

type Media =
  | { kind: 'video'; src: string; startFrom?: number; rate?: number }
  | { kind: 'still'; src: string };

type Move = {
  /** scale at shot start / end */
  s0: number;
  s1: number;
  /** focal point (0..1) the camera drifts toward */
  fx0?: number;
  fy0?: number;
  fx1?: number;
  fy1?: number;
};

type ShotDef = {
  id: string;
  from: number; // seconds
  to: number; // seconds
  media: Media;
  move: Move;
  fadeIn?: number; // seconds (dissolve from black or previous)
  fadeOut?: number; // seconds (to black)
  grade?: string;
  overlay?: React.ReactNode;
  render?: (localFrame: number, durFrames: number) => React.ReactNode;
};

const GRADE = 'contrast(1.06) saturate(0.9) brightness(1.02)';

/* ---------------------------------------------------------------------------------------------
 * Shot list — every boundary is derived from the narration timeline (src/data/taured-timeline.json)
 * so picture always lands on the spoken word.
 * ------------------------------------------------------------------------------------------- */
const SHOTS: ShotDef[] = [
  {
    id: 'hook-hands',
    from: 0,
    to: ph[1].start - 0.05,
    media: { kind: 'video', src: 'taured/clips/01-passport-hands.mp4', rate: 1 },
    move: { s0: 1.06, s1: 1.12, fx0: 0.55, fy0: 0.42, fx1: 0.62, fy1: 0.4 },
  },
  {
    id: 'hook-cover',
    from: ph[1].start - 0.05,
    to: ph[3].start - 0.12,
    media: { kind: 'still', src: 'taured/stills/02-passport-cover.jpg' },
    move: { s0: 1.0, s1: 1.13, fx0: 0.5, fy0: 0.42, fx1: 0.5, fy1: 0.33 },
    fadeOut: 0.45,
  },
  {
    id: 'haneda',
    from: ph[3].start - 0.12,
    to: ph[6].start - 0.08,
    media: { kind: 'video', src: 'taured/clips/03-haneda-arrival.mp4', rate: 0.78 },
    move: { s0: 1.02, s1: 1.07, fx0: 0.45, fy0: 0.6, fx1: 0.45, fy1: 0.62 },
    fadeIn: 0.7,
  },
  {
    id: 'customs-wide',
    from: ph[6].start - 0.08,
    to: ph[7].start - 0.02,
    media: { kind: 'still', src: 'taured/stills/04-customs-hall.jpg' },
    move: { s0: 1.04, s1: 1.12, fx0: 0.5, fy0: 0.5, fx1: 0.62, fy1: 0.48 },
  },
  {
    id: 'customs-officer',
    from: ph[7].start - 0.02,
    to: ph[8].start - 0.1,
    media: { kind: 'still', src: 'taured/stills/04-customs-hall.jpg' },
    move: { s0: 1.75, s1: 1.95, fx0: 0.66, fy0: 0.43, fx1: 0.68, fy1: 0.47 },
  },
  {
    id: 'taured-macro',
    from: ph[8].start - 0.1,
    to: ph[9].start - 0.18,
    media: { kind: 'still', src: 'taured/stills/02-passport-cover.jpg' },
    move: { s0: 2.55, s1: 2.25, fx0: 0.5, fy0: 0.275, fx1: 0.5, fy1: 0.278 },
  },
  {
    id: 'office',
    from: ph[9].start - 0.18,
    to: ph[11].start - 0.08,
    media: { kind: 'video', src: 'taured/clips/05-security-office.mp4', startFrom: 0.4, rate: 1 },
    move: { s0: 1.03, s1: 1.08, fx0: 0.42, fy0: 0.45, fx1: 0.42, fy1: 0.42 },
  },
  {
    id: 'finger-map',
    from: ph[11].start - 0.08,
    to: ph[12].start - 0.1,
    media: { kind: 'still', src: 'taured/stills/06-finger-map.jpg' },
    move: { s0: 1.05, s1: 1.2, fx0: 0.52, fy0: 0.5, fx1: 0.48, fy1: 0.56 },
  },
  {
    id: 'map',
    from: ph[12].start - 0.1,
    to: ph[15].start - 0.15,
    media: { kind: 'still', src: '' },
    move: { s0: 1, s1: 1 },
    render: (lf, dur) => (
      <TauredMap
        localFrame={lf}
        durFrames={dur}
        andorraAt={(ph[13].start - (ph[12].start - 0.1)) * TAURED_FPS}
        tauredAt={(ph[14].start - (ph[12].start - 0.1)) * TAURED_FPS}
      />
    ),
  },
  {
    id: 'portrait',
    from: ph[15].start - 0.15,
    to: ph[17].start - 0.12,
    media: { kind: 'video', src: 'taured/clips/07-traveler-portrait.mp4', startFrom: 1.55, rate: 1 },
    move: { s0: 1.02, s1: 1.06, fx0: 0.5, fy0: 0.36, fx1: 0.5, fy1: 0.34 },
  },
  {
    id: 'corridor',
    from: ph[17].start - 0.12,
    to: ph[20].start - 0.2,
    media: { kind: 'video', src: 'taured/clips/08-hotel-corridor.mp4', startFrom: 0.35, rate: 1 },
    move: { s0: 1.0, s1: 1.04, fx0: 0.5, fy0: 0.45, fx1: 0.5, fy1: 0.42 },
    grade: 'contrast(1.04) saturate(0.88) brightness(1.22)',
  },
  {
    id: 'empty-room',
    from: ph[20].start - 0.2,
    to: ph[22].start - 0.18,
    media: { kind: 'video', src: 'taured/clips/09-empty-room.mp4', rate: 0.92 },
    move: { s0: 1.0, s1: 1.05, fx0: 0.45, fy0: 0.5, fx1: 0.42, fy1: 0.48 },
    fadeIn: 0.55,
    grade: 'contrast(1.05) saturate(0.86) brightness(1.12)',
  },
  {
    id: 'drawer',
    from: ph[22].start - 0.18,
    to: ph[23].start - 0.1,
    media: { kind: 'still', src: 'taured/stills/10-empty-drawer.jpg' },
    move: { s0: 1.04, s1: 1.13, fx0: 0.48, fy0: 0.62, fx1: 0.45, fy1: 0.68 },
  },
  {
    id: 'archive',
    from: ph[23].start - 0.1,
    to: ph[24].start - 0.25,
    media: { kind: 'still', src: 'taured/stills/11-archive.jpg' },
    move: { s0: 1.03, s1: 1.12, fx0: 0.45, fy0: 0.62, fx1: 0.42, fy1: 0.7 },
    render: (lf) => <RecordsNote localFrame={lf} />,
  },
  {
    id: 'portrait-fade',
    from: ph[24].start - 0.25,
    to: ph[26].start - 0.12,
    media: { kind: 'still', src: 'taured/stills/07-traveler-portrait.jpg' },
    move: { s0: 1.08, s1: 1.2, fx0: 0.5, fy0: 0.36, fx1: 0.52, fy1: 0.33 },
    fadeIn: 0.45,
  },
  {
    id: 'cover-vanish',
    from: ph[26].start - 0.12,
    to: END_CARD_AT,
    media: { kind: 'still', src: 'taured/stills/02-passport-cover.jpg' },
    move: { s0: 1.16, s1: 1.04, fx0: 0.5, fy0: 0.36, fx1: 0.5, fy1: 0.4 },
    fadeIn: 0.45,
    fadeOut: 0.55,
  },
];

const ShotLayer: React.FC<{ shot: ShotDef; durFrames: number }> = ({ shot, durFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = interpolate(frame, [0, Math.max(1, durFrames - 1)], [0, 1], clamp);
  const e = ease(p);
  const { s0, s1, fx0 = 0.5, fy0 = 0.5, fx1 = fx0, fy1 = fy0 } = shot.move;
  const s = s0 + (s1 - s0) * e;
  const fx = fx0 + (fx1 - fx0) * e;
  const fy = fy0 + (fy1 - fy0) * e;
  // translate so focal point stays inside frame while scaled
  const tx = (0.5 - fx) * 1080 * (s - 1);
  const ty = (0.5 - fy) * 1920 * (s - 1);

  const fadeInF = (shot.fadeIn ?? 0) * fps;
  const fadeOutF = (shot.fadeOut ?? 0) * fps;
  let opacity = 1;
  if (fadeInF > 0) opacity *= interpolate(frame, [0, fadeInF], [0, 1], clamp);
  if (fadeOutF > 0) opacity *= interpolate(frame, [durFrames - fadeOutF, durFrames], [1, 0], clamp);

  // Final shot: the gold name slowly lifts off the leather and the lamp dims.
  const isVanish = shot.id === 'cover-vanish';
  const vanish = isVanish
    ? interpolate(frame, [0.55 * fps, ph[27].end * fps - (ph[26].start - 0.12) * fps + 0.1 * fps], [0, 1], {
        ...clamp,
        easing: Easing.inOut(Easing.quad),
      })
    : 0;
  // Portrait reprise slowly sinks into darkness ("was he never there at all?")
  const isFadePortrait = shot.id === 'portrait-fade';
  const sink = isFadePortrait ? interpolate(p, [0.15, 1], [1, 0.28], clamp) : 1;

  const grade = `${shot.grade ?? GRADE}${isFadePortrait ? ` brightness(${sink.toFixed(3)})` : ''}${
    isVanish ? ` brightness(${(1 - 0.32 * vanish).toFixed(3)})` : ''
  }`;
  const mediaStyle: React.CSSProperties = { width: '100%', height: '100%', objectFit: 'cover', filter: grade };

  // Hook cover: a slow specular sweep across the foil
  const sweepX = shot.id === 'hook-cover' ? interpolate(frame, [0.3 * fps, 2.2 * fps], [-40, 140], clamp) : null;

  return (
    <AbsoluteFill style={{ opacity, backgroundColor: TAURED.ink, overflow: 'hidden' }}>
      {shot.render && shot.id === 'map' ? (
        shot.render(frame, durFrames)
      ) : (
        <AbsoluteFill style={{ transform: `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${s.toFixed(4)})` }}>
          {shot.media.kind === 'video' ? (
            <OffthreadVideo
              src={staticFile(shot.media.src)}
              startFrom={Math.round((shot.media.startFrom ?? 0) * fps)}
              playbackRate={shot.media.rate ?? 1}
              muted
              style={mediaStyle}
            />
          ) : (
            <>
              <Img src={staticFile(shot.media.src)} style={mediaStyle} />
              {isVanish ? (
                <Img
                  src={staticFile('taured/stills/02b-passport-cover-blank.jpg')}
                  style={{ ...mediaStyle, position: 'absolute', inset: 0, opacity: vanish }}
                />
              ) : null}
            </>
          )}
          {sweepX !== null ? (
            <AbsoluteFill
              style={{
                mixBlendMode: 'soft-light',
                background: `linear-gradient(105deg, rgba(255,230,170,0) ${sweepX - 18}%, rgba(255,226,160,0.55) ${sweepX}%, rgba(255,230,170,0) ${
                  sweepX + 18
                }%)`,
              }}
            />
          ) : null}
        </AbsoluteFill>
      )}
      {shot.render && shot.id !== 'map' ? shot.render(frame, durFrames) : null}
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------------------ title card */
const TitleCard: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const inA = interpolate(t, [0.35, 1.5], [0, 1], { ...clamp, easing: ease });
  const out = interpolate(t, [4.9, 5.9], [1, 0], clamp);
  const kicker = interpolate(t, [0.9, 2.0], [0, 1], clamp) * out;
  const rule = interpolate(t, [1.2, 2.4], [0, 1], { ...clamp, easing: ease });
  const tracking = interpolate(t, [0.35, 5.9], [0.34, 0.42], clamp);
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <AbsoluteFill
        style={{
          background: 'linear-gradient(180deg, rgba(4,6,10,0.62) 0%, rgba(4,6,10,0.25) 30%, rgba(4,6,10,0) 48%)',
          opacity: out,
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: 300,
          left: 0,
          right: 0,
          textAlign: 'center',
          opacity: inA * out,
          transform: `translateY(${interpolate(inA, [0, 1], [10, 0])}px)`,
        }}
      >
        <div
          style={{
            fontFamily: TAURED.serif,
            fontWeight: 500,
            fontSize: 34,
            letterSpacing: '0.42em',
            color: TAURED.creamDim,
            paddingLeft: '0.42em',
          }}
        >
          THE MAN FROM
        </div>
        <div
          style={{
            fontFamily: TAURED.serif,
            fontWeight: 400,
            fontSize: 150,
            lineHeight: 1.05,
            letterSpacing: `${tracking}em`,
            paddingLeft: `${tracking}em`,
            color: TAURED.gold,
            textShadow: '0 0 28px rgba(210,176,106,0.18), 0 6px 30px rgba(0,0,0,0.85)',
          }}
        >
          TAURED
        </div>
        <div
          style={{
            margin: '18px auto 16px',
            width: 260 * rule,
            height: 1,
            background: `linear-gradient(90deg, rgba(210,176,106,0), ${TAURED.gold}, rgba(210,176,106,0))`,
          }}
        />
        <div
          style={{
            fontFamily: TAURED.mono,
            fontSize: 26,
            letterSpacing: '0.22em',
            color: 'rgba(239,230,210,0.86)',
            textShadow: '0 2px 10px rgba(0,0,0,0.9)',
            opacity: kicker,
            paddingLeft: '0.24em',
          }}
        >
          HANEDA AIRPORT · TOKYO · JULY 1954
        </div>
      </div>
      {/* period detail: vertical Japanese — "Haneda Airport · Shōwa 29 (1954), July" */}
      <div
        style={{
          position: 'absolute',
          right: 58,
          top: 1060,
          writingMode: 'vertical-rl',
          fontFamily: TAURED.mincho,
          fontSize: 27,
          letterSpacing: '0.32em',
          color: 'rgba(239,230,210,0.5)',
          opacity: kicker,
        }}
      >
        羽田空港　昭和二十九年七月
      </div>
    </AbsoluteFill>
  );
};

/* -------------------------------------------------------------- archive records note (typed) */
const RECORDS_LINES = ['EARLIEST KNOWN WRITTEN MENTION', 'OF THE STORY: A BOOK, 1981.'];
const RecordsNote: React.FC<{ localFrame: number }> = ({ localFrame }) => {
  const { fps } = useVideoConfig();
  // typed at ~75 characters a second so the line completes while the shot holds
  const charsShown = Math.max(0, Math.floor((localFrame - 0.2 * fps) * 2.5));
  let budget = charsShown;
  const fadeIn = interpolate(localFrame, [0.1 * fps, 0.4 * fps], [0, 1], clamp);
  return (
    <div
      style={{
        position: 'absolute',
        top: 300,
        left: 80,
        right: 80,
        textAlign: 'center',
        fontFamily: TAURED.mono,
        fontSize: 31,
        lineHeight: 1.6,
        letterSpacing: '0.1em',
        color: 'rgba(236, 226, 202, 0.9)',
        textShadow: '0 2px 14px rgba(0,0,0,0.95), 0 0 30px rgba(0,0,0,0.7)',
        opacity: fadeIn,
      }}
    >
      {RECORDS_LINES.map((line, i) => {
        const shown = line.slice(0, Math.max(0, budget));
        budget -= line.length;
        return (
          <div key={i} style={{ minHeight: 50, whiteSpace: 'pre' }}>
            {shown}
          </div>
        );
      })}
    </div>
  );
};

/* ------------------------------------------------------------------------ cinema subtitles */
const Captions: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const cap = TL.captions.find((c) => t >= c.start - 0.08 && t <= c.end + 0.32);
  if (!cap) return null;
  const a = interpolate(t, [cap.start - 0.08, cap.start + 0.1], [0, 1], clamp);
  const b = interpolate(t, [cap.end + 0.12, cap.end + 0.32], [1, 0], clamp);
  return (
    <div
      style={{
        position: 'absolute',
        left: 90,
        right: 90,
        bottom: 450,
        textAlign: 'center',
        opacity: a * b,
        fontFamily: TAURED.serif,
        fontWeight: 600,
        fontSize: 54,
        lineHeight: 1.18,
        color: TAURED.cream,
        textShadow: '0 2px 4px rgba(0,0,0,0.9), 0 0 22px rgba(0,0,0,0.75)',
        letterSpacing: '0.01em',
      }}
    >
      {cap.text}
    </div>
  );
};

/* ------------------------------------------------------------------------------- end card */
const EndCard: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const a = interpolate(t, [0.15, 0.95], [0, 1], { ...clamp, easing: ease });
  const b = interpolate(t, [0.55, 1.35], [0, 1], { ...clamp, easing: ease });
  return (
    <AbsoluteFill style={{ backgroundColor: TAURED.ink, alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ textAlign: 'center', transform: 'translateY(-60px)' }}>
        <div
          style={{
            fontFamily: TAURED.serif,
            fontWeight: 600,
            fontSize: 34,
            letterSpacing: '0.52em',
            paddingLeft: '0.52em',
            color: 'rgba(210,176,106,0.82)',
            opacity: a,
          }}
        >
          STORYTOLD
        </div>
        <div
          style={{
            margin: '22px auto',
            width: 70 * a,
            height: 1,
            background: 'rgba(210,176,106,0.55)',
          }}
        />
        <div
          style={{
            fontFamily: TAURED.serifItalic,
            fontStyle: 'italic',
            fontWeight: 400,
            fontSize: 52,
            color: 'rgba(239,230,210,0.9)',
            opacity: b,
          }}
        >
          Stories beyond the ordinary.
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------------------- the film */
export const TauredFilm: React.FC = () => {
  useTauredFonts();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // gentle gate weave — the frame never sits perfectly still, like projected film
  const weaveX = Math.sin(frame * 0.37) * 0.6 + Math.sin(frame * 0.11) * 0.4;
  const weaveY = Math.sin(frame * 0.23 + 1.2) * 0.7;
  const f = (s: number) => Math.round(s * fps);

  return (
    <AbsoluteFill style={{ backgroundColor: TAURED.ink }}>
      <AbsoluteFill style={{ transform: `translate(${weaveX.toFixed(2)}px, ${weaveY.toFixed(2)}px) scale(1.004)` }}>
        {SHOTS.map((shot) => {
          const from = f(shot.from);
          const dur = Math.max(1, f(shot.to) - from);
          return (
            <Sequence key={shot.id} from={from} durationInFrames={dur} layout="none">
              <ShotLayer shot={shot} durFrames={dur} />
            </Sequence>
          );
        })}
      </AbsoluteFill>

      <Vignette strength={0.58} />
      <FilmGrain opacity={0.12} />

      <Sequence from={f(ph[3].start - 0.12)} durationInFrames={f(6.2)} layout="none">
        <TitleCard />
      </Sequence>

      <Captions />

      <Sequence from={f(END_CARD_AT)} durationInFrames={f(TAURED_DURATION_SEC - END_CARD_AT) + 1} layout="none">
        <EndCard />
        <FilmGrain opacity={0.07} seedOffset={11} />
      </Sequence>

      <Audio src={staticFile('taured/audio/mix.wav')} />
    </AbsoluteFill>
  );
};
