import React, { useMemo } from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import manifestRaw from '../../data/fischer-aura-manifest.json';
import { ChessBoard3D } from './ChessBoard3D';

interface WordEvent {
  word: string;
  startSec: number;
  endSec: number;
}

interface Act1Seg {
  id: string;
  startSec: number;
  endSec: number;
  narration: string;
}

interface FischerManifest {
  id: string;
  fps: number;
  totalDurationSec: number;
  dropSec: number;
  songStartSec: number;
  masterAudioSrc: string;
  noMusicAudioSrc: string;
  act1Segments: Act1Seg[];
  words: WordEvent[];
  act2Beats: number[];
}

const MANIFEST = manifestRaw as unknown as FischerManifest;

interface AuraCutSpec {
  img: string;
  /** 'cinema-frame' preserves 100% of wide landscape photos (both players/full body) inside a glowing 35mm viewport! */
  framing: 'cinema-frame' | 'full-portrait';
  objPos: string;
  flashWord: string;
  subWord?: string;
  accent?: string;
  whipDir?: 'left' | 'right' | 'up' | 'down';
  mode?: 'photo' | 'chess-climax' | 'double-exposure' | 'outro';
  invertFlash?: boolean;
}

// 17 Beat-Synced Aura Edit Shots — WIDE 2-player & full-body photos use 'cinema-frame' so ZERO people get chopped!
const ACT2_CUTS: AuraCutSpec[] = [
  { img: 'archival/fischer/06-archive-b.jpg', framing: 'cinema-frame', objPos: '50% 45%', flashWord: '1972', subWord: 'MATCH OF THE CENTURY', accent: '#EF4444', whipDir: 'right', invertFlash: true },
  { img: 'archival/fischer/04-head-in-hands.jpg', framing: 'cinema-frame', objPos: '50% 40%', flashWord: 'ALONE', accent: '#F8FAFC', whipDir: 'left' },
  { img: 'archival/fischer/01-floor-stressed.jpg', framing: 'cinema-frame', objPos: '50% 50%', flashWord: '0 — 2', subWord: 'DOWN', accent: '#EF4444', whipDir: 'up' },
  { img: 'archival/fischer/05-archive-a.jpg', framing: 'cinema-frame', objPos: '50% 42%', flashWord: 'PRESSURE', accent: '#E4E4E7', whipDir: 'down' },
  { img: 'archival/fischer/03-intense-stare.jpg', framing: 'cinema-frame', objPos: '50% 38%', flashWord: '1. c4!!', subWord: 'THE IMPOSSIBLE MOVE', accent: '#FACC15', whipDir: 'right' },
  // Beat 5 (37.345s — "IT'S STRESS RELIEF FROM EVERYTHING!") -> Live Animated 3D Chessboard Endgame 41.Qf4!! Climax!
  { img: 'archival/fischer/06-archive-b.jpg', framing: 'cinema-frame', objPos: '50% 45%', flashWord: 'GAME 6', subWord: '41. Qf4!!', accent: '#FACC15', mode: 'chess-climax', invertFlash: true },
  { img: 'archival/fischer/06-archive-b.jpg', framing: 'cinema-frame', objPos: '50% 45%', flashWord: 'SYMPHONY', accent: '#F8FAFC', whipDir: 'left' },
  { img: 'archival/fischer/02-faceoff-wide.jpg', framing: 'cinema-frame', objPos: '50% 46%', flashWord: 'THE EMPIRE', subWord: '24 YEARS UNBROKEN', accent: '#EF4444', whipDir: 'right' },
  { img: 'archival/fischer/04-head-in-hands.jpg', framing: 'cinema-frame', objPos: '50% 40%', flashWord: 'FELL', accent: '#EF4444', whipDir: 'down', invertFlash: true },
  // Beat 9 (44.52s — 0.915 PEAK "TELL ME, TELL ME YOU LOVE ME!") -> Uncropped Double-Exposure Split!
  { img: 'archival/fischer/05-archive-a.jpg', framing: 'cinema-frame', objPos: '50% 42%', flashWord: 'EVEN THE KING', subWord: 'BORIS SPASSKY', accent: '#FACC15', mode: 'double-exposure', invertFlash: true },
  { img: 'archival/fischer/06-archive-b.jpg', framing: 'cinema-frame', objPos: '50% 45%', flashWord: 'STOOD UP', accent: '#F8FAFC', whipDir: 'up' },
  { img: 'archival/fischer/01-floor-stressed.jpg', framing: 'cinema-frame', objPos: '50% 50%', flashWord: 'AND APPLAUDED', accent: '#FACC15', whipDir: 'left' },
  { img: 'archival/fischer/03-intense-stare.jpg', framing: 'cinema-frame', objPos: '50% 38%', flashWord: '12½ — 8½', subWord: 'WORLD CHAMPION', accent: '#EF4444', whipDir: 'right' },
  { img: 'archival/fischer/02-faceoff-wide.jpg', framing: 'cinema-frame', objPos: '50% 46%', flashWord: 'THE GREATEST', accent: '#F8FAFC', whipDir: 'down', invertFlash: true },
  { img: 'archival/fischer/04-head-in-hands.jpg', framing: 'cinema-frame', objPos: '50% 40%', flashWord: 'VANISHED', subWord: 'NEVER DEFENDED THE CROWN', accent: '#E4E4E7', whipDir: 'left' },
  { img: 'archival/fischer/05-archive-a.jpg', framing: 'cinema-frame', objPos: '50% 42%', flashWord: 'OBSESSION', accent: '#EF4444', whipDir: 'up' },
  // Final signature outro (56.235s -> 58.70s)
  { img: 'archival/fischer/03-intense-stare.jpg', framing: 'cinema-frame', objPos: '50% 38%', flashWord: 'BOBBY FISCHER', subWord: '1943 — 2008', accent: '#F8FAFC', mode: 'outro' },
];

/**
 * Full-Width Uncropped Cinema Viewport for Wide B&W Archival Photos on 9:16 Vertical:
 * Shows 100% of the wide photograph (both players, chess clock, full body on floor — ZERO cut-off heads!)
 * floating over an atmospheric blurred darkroom backdrop with crisp 35mm border & RGB chromatic split!
 */
const CinemaPhotoStage: React.FC<{
  src: string;
  objPos?: string;
  scale: number;
  tx?: number;
  ty?: number;
  rot?: number;
  rgbSplit?: number;
  invert?: boolean;
  brightness?: number;
  overlayImg?: string;
  frameHeight?: number;
  marginTop?: number;
}> = ({
  src,
  objPos = '50% 45%',
  scale,
  tx = 0,
  ty = 0,
  rot = 0,
  rgbSplit = 0,
  invert = false,
  brightness = 0.94,
  overlayImg,
  frameHeight = 760,
  marginTop = -40,
}) => {
  const url = staticFile(src);
  const filterMain = invert
    ? 'grayscale(1) invert(1) contrast(1.55)'
    : `grayscale(1) contrast(1.30) brightness(${brightness})`;

  // Slight crop only on 03-intense-stare bottom credit bar via objectPosition/scale inside viewport
  const isStare = src.includes('03-intense-stare');
  const innerScale = isStare ? scale * 1.07 : scale;
  const innerPos = isStare ? '50% 32%' : objPos;

  return (
    <AbsoluteFill style={{ backgroundColor: '#040507', overflow: 'hidden', justifyContent: 'center', alignItems: 'center' }}>
      {/* Atmospheric Darkroom Blurred Full-Bleed Backdrop */}
      <Img
        src={url}
        style={{
          position: 'absolute',
          inset: -50,
          width: 'calc(100% + 100px)',
          height: 'calc(100% + 100px)',
          objectFit: 'cover',
          objectPosition: innerPos,
          filter: 'grayscale(1) blur(34px) contrast(1.2) brightness(0.28)',
          transform: 'scale(1.12)',
        }}
      />

      {/* Full-Width Aspect-Fitted 35mm Cinema Frame (ZERO inner black letterbox bars, ZERO side-cropping!) */}
      <div
        style={{
          width: '94%',
          maxHeight: frameHeight,
          marginTop,
          borderRadius: 16,
          overflow: 'hidden',
          position: 'relative',
          backgroundColor: '#07080A',
          border: '2px solid rgba(248, 250, 252, 0.28)',
          boxShadow: '0 34px 90px rgba(0, 0, 0, 0.94), 0 0 0 1px rgba(0,0,0,0.8)',
          transform: `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) rotate(${rot.toFixed(2)}deg)`,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        {/* Main Full-Width Uncropped Photo (height auto hugs exact photo aspect ratio cleanly!) */}
        <Img
          src={url}
          style={{
            width: '100%',
            height: 'auto',
            maxHeight: frameHeight,
            display: 'block',
            objectFit: 'cover',
            objectPosition: innerPos,
            filter: filterMain,
            transform: `scale(${innerScale.toFixed(4)})`,
          }}
        />

        {/* Optional Double-Exposure Layer */}
        {overlayImg ? (
          <Img
            src={staticFile(overlayImg)}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              objectPosition: '50% 32%',
              mixBlendMode: 'screen',
              opacity: 0.48,
              filter: 'grayscale(1) contrast(1.45) brightness(0.9)',
              transform: `scale(${(innerScale * 1.06).toFixed(4)})`,
            }}
          />
        ) : null}

        {/* True RGB Chromatic Split Layers on Beat Impacts */}
        {rgbSplit > 0.8 ? (
          <>
            <Img
              src={url}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: innerPos,
                transform: `translateX(${-rgbSplit.toFixed(1)}px) scale(${innerScale.toFixed(4)})`,
                opacity: 0.46,
                mixBlendMode: 'screen',
                filter: 'grayscale(1) sepia(1) hue-rotate(-50deg) saturate(5) contrast(1.4)',
              }}
            />
            <Img
              src={url}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: innerPos,
                transform: `translateX(${rgbSplit.toFixed(1)}px) scale(${innerScale.toFixed(4)})`,
                opacity: 0.46,
                mixBlendMode: 'screen',
                filter: 'grayscale(1) sepia(1) hue-rotate(155deg) saturate(5) contrast(1.4)',
              }}
            />
          </>
        ) : null}

        {/* Subtle Inner 35mm Edge Vignette */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            boxShadow: 'inset 0 0 60px rgba(0,0,0,0.65)',
            pointerEvents: 'none',
          }}
        />
      </div>
    </AbsoluteFill>
  );
};

const AuraBeatShot: React.FC<{
  spec: AuraCutSpec;
  localFrame: number;
  cutFrames: number;
}> = ({ spec, localFrame, cutFrames }) => {
  const { fps } = useVideoConfig();
  const safeFrames = Math.max(cutFrames, 1);
  const p = interpolate(localFrame, [0, safeFrames], [0, 1], { extrapolateRight: 'clamp' });

  // Tight velocity-ramped zoom that NEVER chops off the subjects (1.18 -> 1.02 + gentle drift!)
  const snap = spring({
    frame: localFrame,
    fps,
    config: { damping: 14, stiffness: 280, mass: 0.55 },
  });
  const baseScale = interpolate(snap, [0, 1], [1.20, 1.02]) + p * 0.05;

  const whipMag = interpolate(localFrame, [0, 8], [44, 0], { extrapolateRight: 'clamp' });
  const whipX = spec.whipDir === 'left' ? -whipMag : spec.whipDir === 'right' ? whipMag : 0;
  const whipY = spec.whipDir === 'up' ? -whipMag : spec.whipDir === 'down' ? whipMag : 0;
  const shake = localFrame < 9 ? Math.sin(localFrame * 4.5) * (1 - localFrame / 9) * 12 : 0;
  const rot = (spec.whipDir === 'left' ? -1 : 1) * interpolate(localFrame, [0, 8], [2.4, 0], { extrapolateRight: 'clamp' });

  const rgbSplit = interpolate(localFrame, [0, 8], [15, 0], { extrapolateRight: 'clamp' });
  const flashAlpha = interpolate(localFrame, [0, 2, 7], [0.82, 0.32, 0], { extrapolateRight: 'clamp' });
  const isNegativeFrame = Boolean(spec.invertFlash && localFrame < 2);

  if (spec.mode === 'chess-climax') {
    return (
      <AbsoluteFill style={{ backgroundColor: '#040507' }}>
        <Img
          src={staticFile(spec.img)}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            opacity: 0.22,
            filter: 'grayscale(1) blur(10px) contrast(1.3)',
          }}
        />
        <ChessBoard3D localFrame={localFrame} durationFrames={safeFrames} climaxOnly />
        {flashAlpha > 0 ? <AbsoluteFill style={{ backgroundColor: '#FFFFFF', opacity: flashAlpha * 0.55 }} /> : null}
      </AbsoluteFill>
    );
  }

  const outroFade =
    spec.mode === 'outro'
      ? interpolate(p, [0.55, 1.0], [1, 0.25], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
      : 1;

  return (
    <AbsoluteFill style={{ opacity: outroFade }}>
      <CinemaPhotoStage
        src={spec.img}
        objPos={spec.objPos}
        scale={baseScale}
        tx={whipX + shake}
        ty={whipY + shake * 0.5}
        rot={rot}
        rgbSplit={rgbSplit}
        invert={isNegativeFrame}
        overlayImg={spec.mode === 'double-exposure' ? 'archival/fischer/03-intense-stare.jpg' : undefined}
        frameHeight={760}
        marginTop={-70}
      />

      {spec.mode === 'double-exposure' ? (
        <AbsoluteFill
          style={{
            background: 'radial-gradient(circle at 50% 46%, rgba(239,68,68,0.22) 0%, rgba(0,0,0,0.45) 85%)',
            mixBlendMode: 'color',
            pointerEvents: 'none',
          }}
        />
      ) : null}

      {flashAlpha > 0 ? (
        <AbsoluteFill style={{ backgroundColor: '#FFFFFF', opacity: flashAlpha * 0.48, pointerEvents: 'none' }} />
      ) : null}
    </AbsoluteFill>
  );
};

const AuraEditorialSubtitles: React.FC<{ words: WordEvent[]; currentSec: number }> = ({
  words,
  currentSec,
}) => {
  const phrases = useMemo(() => {
    const out: { words: WordEvent[]; start: number; end: number }[] = [];
    let cur: WordEvent[] = [];
    for (const w of words) {
      const prev = cur[cur.length - 1];
      const gap = prev ? w.startSec - prev.endSec : 0;
      const stop = prev ? /[.!?—:]$/.test(prev.word) : false;
      const soft = prev ? /[,;]$/.test(prev.word) && cur.length >= 2 : false;
      if (cur.length > 0 && (cur.length >= 3 || gap > 0.42 || stop || soft)) {
        out.push({ words: cur, start: cur[0].startSec, end: cur[cur.length - 1].endSec });
        cur = [];
      }
      cur.push(w);
    }
    if (cur.length > 0) {
      out.push({ words: cur, start: cur[0].startSec, end: cur[cur.length - 1].endSec });
    }
    return out;
  }, [words]);

  const active = phrases.find((p) => currentSec >= p.start - 0.04 && currentSec <= p.end + 0.14);
  if (!active) return null;

  return (
    <div
      style={{
        position: 'absolute',
        left: 56,
        right: 56,
        bottom: 245,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        zIndex: 30,
      }}
    >
      <div
        style={{
          display: 'inline-flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          gap: '12px 24px',
          maxWidth: '94%',
        }}
      >
        {active.words.map((w, i) => {
          const isNow = currentSec >= w.startSec - 0.02 && currentSec <= w.endSec + 0.08;
          return (
            <span
              key={`${w.word}-${i}`}
              style={{
                fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
                fontSize: 54,
                fontWeight: 900,
                letterSpacing: '0.03em',
                textTransform: 'uppercase',
                color: isNow ? '#FACC15' : '#F8FAFC',
                textShadow: isNow
                  ? '0 0 28px rgba(250,204,21,0.75), 0 5px 0 rgba(0,0,0,0.95), 0 10px 26px rgba(0,0,0,0.95)'
                  : '0 4px 0 rgba(0,0,0,0.95), 0 10px 24px rgba(0,0,0,0.95)',
                transform: isNow ? 'translateY(-4px) scale(1.08)' : 'scale(1)',
                display: 'inline-block',
              }}
            >
              {w.word}
            </span>
          );
        })}
      </div>
    </div>
  );
};

export type FischerAuraEditProps = {
  noMusic?: boolean;
  /** Set false for a completely unbranded Personal Profile version (zero StoryTold branding anywhere!) */
  branded?: boolean;
};

export const FischerAuraEdit: React.FC<FischerAuraEditProps> = ({
  noMusic = false,
  branded = true,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentSec = frame / fps;
  const dropSec = MANIFEST.dropSec;
  const isAct2 = currentSec >= dropSec;

  const segs = MANIFEST.act1Segments;
  const s1 = segs[0];
  const s2 = segs[1];
  const s3 = segs[2];
  const s4 = segs[3];

  const beats = MANIFEST.act2Beats;
  let activeBeatIdx = 0;
  for (let i = 0; i < beats.length; i++) {
    if (currentSec >= beats[i]) activeBeatIdx = i;
  }
  const beatStartSec = beats[activeBeatIdx] ?? dropSec;
  const beatEndSec = beats[activeBeatIdx + 1] ?? MANIFEST.totalDurationSec;
  const beatLocalFrame = Math.max(0, Math.round((currentSec - beatStartSec) * fps));
  const beatDurFrames = Math.max(6, Math.round((beatEndSec - beatStartSec) * fps));
  const activeCutSpec = ACT2_CUTS[activeBeatIdx % ACT2_CUTS.length];

  const barPulse = isAct2
    ? interpolate(beatLocalFrame, [0, 7], [150, 128], { extrapolateRight: 'clamp' })
    : 118;

  const grainX = ((frame * 37) % 140) - 70;
  const grainY = ((frame * 53) % 140) - 70;

  const flashWordSpring = spring({
    frame: beatLocalFrame,
    fps,
    config: { damping: 14, stiffness: 300, mass: 0.5 },
  });

  // Exact local frame for the 3D Chessboard segment (fixes frozen-board bug!)
  const chessLocalFrame = Math.max(0, Math.round((currentSec - s3.startSec) * fps));
  const chessDurFrames = Math.max(1, Math.round((s4.startSec - s3.startSec) * fps));

  const outroSub =
    activeCutSpec.mode === 'outro'
      ? branded
        ? '1943 — 2008 • STORYTOLD'
        : '1943 — 2008 • REYKJAVIK 1972'
      : activeCutSpec.subWord;

  return (
    <AbsoluteFill style={{ backgroundColor: '#040507', overflow: 'hidden' }}>
      <Audio src={staticFile(noMusic ? MANIFEST.noMusicAudioSrc : MANIFEST.masterAudioSrc)} />

      {/* ==================== ACT 1: INTENSE NARRATED BUILDUP (0s -> 30.913s) ==================== */}
      {!isAct2 ? (
        <AbsoluteFill>
          {/* Segment 1: Cold War Opener — Uncropped 35mm Cinema Viewport */}
          {currentSec < s2.startSec ? (
            <AbsoluteFill>
              {currentSec < s1.startSec + (s1.endSec - s1.startSec) * 0.56 ? (
                <CinemaPhotoStage
                  src="archival/fischer/05-archive-a.jpg"
                  scale={interpolate(currentSec, [0, 6.0], [1.0, 1.09], { extrapolateRight: 'clamp' })}
                  frameHeight={740}
                  marginTop={40}
                />
              ) : (
                <CinemaPhotoStage
                  src="archival/fischer/02-faceoff-wide.jpg"
                  scale={interpolate(currentSec, [5.8, s2.startSec], [1.0, 1.09], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}
                  frameHeight={740}
                  marginTop={40}
                />
              )}

              <div
                style={{
                  position: 'absolute',
                  top: 158,
                  left: 54,
                  right: 54,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <div
                  style={{
                    padding: '8px 20px',
                    borderRadius: 999,
                    background: 'rgba(153, 27, 27, 0.88)',
                    border: '1px solid rgba(252, 165, 165, 0.65)',
                    fontFamily: 'SF Mono, Menlo, monospace',
                    fontSize: 18,
                    fontWeight: 900,
                    letterSpacing: '0.18em',
                    color: '#FFFFFF',
                  }}
                >
                  REYKJAVIK • 1972 • COLD WAR
                </div>
                <div
                  style={{
                    fontFamily: 'Georgia, Times New Roman, serif',
                    fontSize: 54,
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    color: '#F8FAFC',
                    textAlign: 'center',
                    textShadow: '0 8px 30px rgba(0,0,0,0.95)',
                  }}
                >
                  1 MAN VS. AN EMPIRE
                </div>
              </div>
            </AbsoluteFill>
          ) : null}

          {/* Segment 2: 0-2 Meltdown — Full Uncropped Floor Photo + Floating Head-in-Hands Card */}
          {currentSec >= s2.startSec && currentSec < s3.startSec ? (
            <AbsoluteFill>
              <CinemaPhotoStage
                src="archival/fischer/01-floor-stressed.jpg"
                scale={interpolate(currentSec, [s2.startSec, s3.startSec], [1.0, 1.09], { extrapolateRight: 'clamp' })}
                frameHeight={720}
                marginTop={65}
              />

              {/* Floating Parallax Head-in-Hands Photo Card */}
              {currentSec >= s2.startSec + 2.4 ? (
                <div
                  style={{
                    position: 'absolute',
                    top: 300,
                    right: 44,
                    width: 430,
                    height: 295,
                    borderRadius: 14,
                    overflow: 'hidden',
                    border: '2px solid rgba(248, 250, 252, 0.78)',
                    boxShadow: '0 28px 64px rgba(0,0,0,0.94), 0 0 36px rgba(239,68,68,0.28)',
                    transform: `rotate(-2.6deg) scale(${interpolate(
                      spring({
                        frame: Math.round((currentSec - (s2.startSec + 2.4)) * fps),
                        fps,
                        config: { damping: 14, stiffness: 220 },
                      }),
                      [0, 1],
                      [0.78, 1]
                    ).toFixed(4)})`,
                  }}
                >
                  <Img
                    src={staticFile('archival/fischer/04-head-in-hands.jpg')}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      objectPosition: '50% 34%',
                      filter: 'grayscale(1) contrast(1.34)',
                    }}
                  />
                </div>
              ) : null}

              {/* Minimalist Scoreboard HUD: 0 - 2 */}
              <div
                style={{
                  position: 'absolute',
                  top: 154,
                  left: 54,
                  right: 54,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '14px 24px',
                  borderRadius: 14,
                  background: 'rgba(15, 10, 12, 0.88)',
                  border: '1.5px solid rgba(239, 68, 68, 0.78)',
                }}
              >
                <div>
                  <div style={{ fontFamily: 'SF Mono, Menlo, monospace', fontSize: 16, color: '#FCA5A5', letterSpacing: '0.14em' }}>
                    GAME 2 FORFEITED
                  </div>
                  <div style={{ fontFamily: 'Inter, system-ui, sans-serif', fontSize: 28, fontWeight: 900, color: '#FFFFFF', marginTop: 2 }}>
                    FISCHER VS. SPASSKY
                  </div>
                </div>
                <div style={{ fontFamily: 'SF Mono, Menlo, monospace', fontSize: 52, fontWeight: 900, color: '#EF4444' }}>
                  0 — 2
                </div>
              </div>
            </AbsoluteFill>
          ) : null}

          {/* Segment 3: REAL LIVE-ANIMATED 3D CHESSBOARD (1.c4!! e6 2.Nf3 d5 3.d4! Nf6 -> 38.Qe7!!) */}
          {currentSec >= s3.startSec && currentSec < s4.startSec ? (
            <AbsoluteFill style={{ backgroundColor: '#040507' }}>
              <Img
                src={staticFile('archival/fischer/03-intense-stare.jpg')}
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  objectPosition: '76% 32%',
                  opacity: 0.20,
                  filter: 'grayscale(1) contrast(1.4)',
                }}
              />
              <ChessBoard3D localFrame={chessLocalFrame} durationFrames={chessDurFrames} />
            </AbsoluteFill>
          ) : null}

          {/* Segment 4: Final Chilling Breath Before the Beat Drop */}
          {currentSec >= s4.startSec ? (
            <AbsoluteFill style={{ backgroundColor: '#040507' }}>
              {currentSec < dropSec - 0.16 ? (
                <CinemaPhotoStage
                  src="archival/fischer/03-intense-stare.jpg"
                  scale={interpolate(currentSec, [s4.startSec, dropSec], [1.02, 1.16], { extrapolateRight: 'clamp' })}
                  frameHeight={780}
                  marginTop={0}
                  brightness={0.86}
                />
              ) : (
                <AbsoluteFill style={{ backgroundColor: '#000000' }} />
              )}
            </AbsoluteFill>
          ) : null}

          <AuraEditorialSubtitles words={MANIFEST.words} currentSec={currentSec} />
        </AbsoluteFill>
      ) : (
        /* ==================== ACT 2: BEAT-SYNCED PURE AURA EDIT MONTAGE (30.913s -> 58.70s) ==================== */
        <AbsoluteFill>
          <AuraBeatShot spec={activeCutSpec} localFrame={beatLocalFrame} cutFrames={beatDurFrames} />

          {/* Brutalist Beat-Synced Aura Flash Typography — cleanly below the uncropped cinema frame! */}
          <div
            style={{
              position: 'absolute',
              left: 44,
              right: 44,
              bottom: activeCutSpec.mode === 'outro' ? 235 : 225,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              pointerEvents: 'none',
              zIndex: 25,
              transform: `scale(${interpolate(flashWordSpring, [0, 1], [1.22, 1.0]).toFixed(4)})`,
              opacity: interpolate(flashWordSpring, [0, 0.35], [0, 1], { extrapolateRight: 'clamp' }),
            }}
          >
            <div
              style={{
                fontFamily: activeCutSpec.mode === 'outro' ? 'Georgia, Times New Roman, serif' : 'Inter, system-ui, sans-serif',
                fontSize: activeCutSpec.flashWord.length > 10 ? 82 : 108,
                fontWeight: 900,
                letterSpacing: activeCutSpec.mode === 'outro' ? '0.14em' : '0.04em',
                lineHeight: 0.96,
                textTransform: 'uppercase',
                color: activeCutSpec.accent ?? '#FFFFFF',
                textShadow: `0 0 42px ${(activeCutSpec.accent ?? '#FFFFFF')}88, 0 8px 30px rgba(0,0,0,0.98)`,
              }}
            >
              {activeCutSpec.flashWord}
            </div>
            {outroSub ? (
              <div
                style={{
                  marginTop: 14,
                  padding: '8px 20px',
                  borderRadius: 6,
                  background: 'rgba(9, 9, 11, 0.84)',
                  border: `1px solid ${(activeCutSpec.accent ?? '#FFFFFF')}66`,
                  fontFamily: 'SF Mono, Menlo, monospace',
                  fontSize: 22,
                  fontWeight: 800,
                  letterSpacing: '0.22em',
                  color: '#F4F4F5',
                  textTransform: 'uppercase',
                }}
              >
                {outroSub}
              </div>
            ) : null}
          </div>
        </AbsoluteFill>
      )}

      {/* Breathing 2.35:1 Cinema Letterbox Bars (StoryTold Branded vs. Completely Clean Personal Mode) */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: barPulse,
          backgroundColor: '#000000',
          zIndex: 40,
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: branded ? 'space-between' : 'center',
          padding: '0 44px 18px 44px',
        }}
      >
        {branded ? (
          <span style={{ fontFamily: 'SF Mono, Menlo, monospace', fontSize: 18, fontWeight: 800, letterSpacing: '0.24em', color: 'rgba(248,250,252,0.75)' }}>
            ● STORYTOLD
          </span>
        ) : null}
        <span style={{ fontFamily: 'SF Mono, Menlo, monospace', fontSize: 16, letterSpacing: '0.22em', color: isAct2 ? '#EF4444' : 'rgba(248,250,252,0.55)' }}>
          {isAct2 ? 'GAME 6 • 1972' : 'REYKJAVIK • 1972'}
        </span>
      </div>
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: barPulse,
          backgroundColor: '#000000',
          zIndex: 40,
        }}
      />

      {/* Subtle 35mm Analog Film Grain */}
      <div
        style={{
          position: 'absolute',
          inset: -100,
          backgroundImage:
            'radial-gradient(rgba(255,255,255,0.09) 1px, transparent 0), radial-gradient(rgba(255,255,255,0.06) 1px, transparent 0)',
          backgroundSize: '6px 6px, 9px 9px',
          backgroundPosition: `${grainX}px ${grainY}px, ${-grainX}px ${-grainY}px`,
          opacity: 0.22,
          pointerEvents: 'none',
          zIndex: 45,
        }}
      />

      {/* Razor-thin bottom progress line */}
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          height: 5,
          width: `${Math.min(100, (currentSec / MANIFEST.totalDurationSec) * 100)}%`,
          background: isAct2 ? 'linear-gradient(90deg, #EF4444, #FACC15)' : '#F8FAFC',
          zIndex: 50,
        }}
      />
    </AbsoluteFill>
  );
};
