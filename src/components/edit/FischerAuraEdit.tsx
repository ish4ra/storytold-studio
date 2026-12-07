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
  objPos: string;
  flashWord: string;
  subWord?: string;
  accent?: string;
  whipDir?: 'left' | 'right' | 'up' | 'down';
  mode?: 'photo' | 'chess-climax' | 'double-exposure' | 'outro';
  invertFlash?: boolean;
}

// 17 Beat-Synced Aura Edit Shots mapped 1:1 onto MANIFEST.act2Beats (30.913s -> 58.70s)
const ACT2_CUTS: AuraCutSpec[] = [
  { img: 'archival/fischer/06-archive-b.jpg', objPos: '58% 36%', flashWord: '1972', subWord: 'MATCH OF THE CENTURY', accent: '#EF4444', whipDir: 'right', invertFlash: true },
  { img: 'archival/fischer/04-head-in-hands.jpg', objPos: '56% 32%', flashWord: 'ALONE', accent: '#F8FAFC', whipDir: 'left' },
  { img: 'archival/fischer/01-floor-stressed.jpg', objPos: '44% 52%', flashWord: '0 — 2', subWord: 'DOWN', accent: '#EF4444', whipDir: 'up' },
  { img: 'archival/fischer/05-archive-a.jpg', objPos: '60% 34%', flashWord: 'PRESSURE', accent: '#E4E4E7', whipDir: 'down' },
  { img: 'archival/fischer/03-intense-stare.jpg', objPos: '78% 32%', flashWord: '1. c4', subWord: 'THE IMPOSSIBLE MOVE', accent: '#FACC15', whipDir: 'right' },
  // Beat 5 (37.345s — "IT'S STRESS RELIEF FROM EVERYTHING!") -> 3D Chessboard Climax!
  { img: 'archival/fischer/06-archive-b.jpg', objPos: '50% 40%', flashWord: 'GAME 6', subWord: '38. Qe7!!', accent: '#FACC15', mode: 'chess-climax', invertFlash: true },
  { img: 'archival/fischer/06-archive-b.jpg', objPos: '42% 52%', flashWord: 'SYMPHONY', accent: '#F8FAFC', whipDir: 'left' },
  { img: 'archival/fischer/02-faceoff-wide.jpg', objPos: '74% 34%', flashWord: 'THE EMPIRE', subWord: '24 YEARS UNBROKEN', accent: '#EF4444', whipDir: 'right' },
  { img: 'archival/fischer/04-head-in-hands.jpg', objPos: '52% 28%', flashWord: 'FELL', accent: '#EF4444', whipDir: 'down', invertFlash: true },
  // Beat 9 (44.52s — 0.915 PEAK "TELL ME, TELL ME YOU LOVE ME!") -> Double-Exposure Split!
  { img: 'archival/fischer/05-archive-a.jpg', objPos: '60% 34%', flashWord: 'EVEN THE KING', subWord: 'BORIS SPASSKY', accent: '#FACC15', mode: 'double-exposure', invertFlash: true },
  { img: 'archival/fischer/06-archive-b.jpg', objPos: '64% 36%', flashWord: 'STOOD UP', accent: '#F8FAFC', whipDir: 'up' },
  { img: 'archival/fischer/01-floor-stressed.jpg', objPos: '46% 52%', flashWord: 'AND APPLAUDED', accent: '#FACC15', whipDir: 'left' },
  { img: 'archival/fischer/03-intense-stare.jpg', objPos: '76% 32%', flashWord: '12½ — 8½', subWord: 'WORLD CHAMPION', accent: '#EF4444', whipDir: 'right' },
  { img: 'archival/fischer/02-faceoff-wide.jpg', objPos: '50% 42%', flashWord: 'THE GREATEST', accent: '#F8FAFC', whipDir: 'down', invertFlash: true },
  { img: 'archival/fischer/04-head-in-hands.jpg', objPos: '54% 32%', flashWord: 'VANISHED', subWord: 'NEVER DEFENDED THE CROWN', accent: '#E4E4E7', whipDir: 'left' },
  { img: 'archival/fischer/05-archive-a.jpg', objPos: '60% 34%', flashWord: 'OBSESSION', accent: '#EF4444', whipDir: 'up' },
  // Final signature outro (56.235s -> 58.70s)
  { img: 'archival/fischer/03-intense-stare.jpg', objPos: '76% 32%', flashWord: 'BOBBY FISCHER', subWord: '1943 — 2008 • STORYTOLD', accent: '#F8FAFC', mode: 'outro' },
];

/**
 * After-Effects-style Beat-Synced Photo Shot with:
 *  - Exponential velocity zoom ramp (1.42 -> 1.08 snap on beat)
 *  - Directional whip-pan impulse + camera shake
 *  - True RGB Chromatic Aberration Split on impact frames
 *  - Optional 2-frame negative/white flash frame
 */
const AuraBeatShot: React.FC<{
  spec: AuraCutSpec;
  localFrame: number;
  cutFrames: number;
}> = ({ spec, localFrame, cutFrames }) => {
  const { fps } = useVideoConfig();
  const safeFrames = Math.max(cutFrames, 1);
  const p = interpolate(localFrame, [0, safeFrames], [0, 1], { extrapolateRight: 'clamp' });

  // Velocity-ramped zoom punch: fast snap over first 7 frames, then cinematic push
  const snap = spring({
    frame: localFrame,
    fps,
    config: { damping: 14, stiffness: 280, mass: 0.55 },
  });
  const baseScale = interpolate(snap, [0, 1], [1.44, 1.12]) + p * 0.09;

  // Directional whip-pan kick decaying quickly
  const whipMag = interpolate(localFrame, [0, 8], [52, 0], { extrapolateRight: 'clamp' });
  const whipX = spec.whipDir === 'left' ? -whipMag : spec.whipDir === 'right' ? whipMag : 0;
  const whipY = spec.whipDir === 'up' ? -whipMag : spec.whipDir === 'down' ? whipMag : 0;

  // Impact micro-shake + subtle 3D tilt
  const shake = localFrame < 10 ? Math.sin(localFrame * 4.4) * (1 - localFrame / 10) * 14 : 0;
  const rot = (spec.whipDir === 'left' ? -1 : 1) * interpolate(localFrame, [0, 9], [3.2, 0], { extrapolateRight: 'clamp' });

  // RGB Chromatic Split offset decaying over first 8 frames
  const rgbSplit = interpolate(localFrame, [0, 8], [16, 0], { extrapolateRight: 'clamp' });
  const flashAlpha = interpolate(localFrame, [0, 2, 7], [0.85, 0.35, 0], { extrapolateRight: 'clamp' });
  const isNegativeFrame = Boolean(spec.invertFlash && localFrame < 2);

  const imgUrl = staticFile(spec.img);
  const imgStyle: React.CSSProperties = {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    objectPosition: spec.objPos,
    filter: isNegativeFrame
      ? 'grayscale(1) invert(1) contrast(1.6)'
      : 'grayscale(1) contrast(1.32) brightness(0.92)',
  };

  if (spec.mode === 'chess-climax') {
    return (
      <AbsoluteFill style={{ backgroundColor: '#050608' }}>
        <Img
          src={imgUrl}
          style={{
            ...imgStyle,
            position: 'absolute',
            inset: 0,
            opacity: 0.28,
            transform: `scale(${(baseScale * 1.05).toFixed(4)})`,
          }}
        />
        <ChessBoard3D durationFrames={safeFrames} climaxOnly />
        {flashAlpha > 0 ? <AbsoluteFill style={{ backgroundColor: '#FFFFFF', opacity: flashAlpha * 0.55 }} /> : null}
      </AbsoluteFill>
    );
  }

  if (spec.mode === 'double-exposure') {
    const img2 = staticFile('archival/fischer/03-intense-stare.jpg');
    return (
      <AbsoluteFill style={{ backgroundColor: '#050608', overflow: 'hidden' }}>
        <AbsoluteFill
          style={{
            transform: `translate(${(whipX + shake).toFixed(1)}px, ${(whipY + shake * 0.5).toFixed(1)}px) scale(${baseScale.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`,
          }}
        >
          <Img src={imgUrl} style={{ ...imgStyle, opacity: 0.85 }} />
          <Img
            src={img2}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              objectPosition: '76% 32%',
              mixBlendMode: 'screen',
              opacity: 0.52,
              filter: 'grayscale(1) contrast(1.45) brightness(0.85)',
              transform: `scale(${(1.06 + p * 0.1).toFixed(4)})`,
            }}
          />
          {/* Crimson aura wash */}
          <AbsoluteFill
            style={{
              background: 'radial-gradient(circle at 50% 45%, rgba(239,68,68,0.28) 0%, rgba(0,0,0,0.55) 85%)',
              mixBlendMode: 'color',
            }}
          />
        </AbsoluteFill>
        {flashAlpha > 0 ? <AbsoluteFill style={{ backgroundColor: '#FEF2F2', opacity: flashAlpha * 0.7 }} /> : null}
      </AbsoluteFill>
    );
  }

  const outroFade =
    spec.mode === 'outro'
      ? interpolate(p, [0.55, 1.0], [1, 0.18], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
      : 1;

  return (
    <AbsoluteFill style={{ backgroundColor: '#040507', overflow: 'hidden' }}>
      <AbsoluteFill
        style={{
          opacity: outroFade,
          transform: `translate(${(whipX + shake).toFixed(1)}px, ${(whipY + shake * 0.5).toFixed(1)}px) scale(${baseScale.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`,
        }}
      >
        {/* Base Silver-Halide High-Contrast B&W Layer */}
        <Img src={imgUrl} style={imgStyle} />

        {/* RGB Chromatic Split Layers on Impact Frames */}
        {rgbSplit > 0.8 ? (
          <>
            <Img
              src={imgUrl}
              style={{
                ...imgStyle,
                position: 'absolute',
                inset: 0,
                transform: `translateX(${-rgbSplit.toFixed(1)}px)`,
                opacity: 0.42,
                mixBlendMode: 'screen',
                filter: 'grayscale(1) sepia(1) hue-rotate(-50deg) saturate(5) contrast(1.4)',
              }}
            />
            <Img
              src={imgUrl}
              style={{
                ...imgStyle,
                position: 'absolute',
                inset: 0,
                transform: `translateX(${rgbSplit.toFixed(1)}px)`,
                opacity: 0.42,
                mixBlendMode: 'screen',
                filter: 'grayscale(1) sepia(1) hue-rotate(155deg) saturate(5) contrast(1.4)',
              }}
            />
          </>
        ) : null}
      </AbsoluteFill>

      {/* Darkroom dramatic vignette + subtle crimson rim glow */}
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(ellipse 80% 65% at 50% 45%, rgba(0,0,0,0.08) 0%, rgba(0,0,0,0.78) 88%)',
          pointerEvents: 'none',
        }}
      />

      {/* Crisp 2-frame 35mm Shutter Flash */}
      {flashAlpha > 0 ? (
        <AbsoluteFill style={{ backgroundColor: '#FFFFFF', opacity: flashAlpha * 0.52, pointerEvents: 'none' }} />
      ) : null}
    </AbsoluteFill>
  );
};

/**
 * Sleek High-Fashion Editorial Subtitles for Act 1 ONLY (crisp white + glowing crimson active word)
 */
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
        bottom: 310,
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

export const FischerAuraEdit: React.FC<{ noMusic?: boolean }> = ({ noMusic = false }) => {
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

  // Act 2 active beat cut lookup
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

  // Cinema 2.35:1 Letterbox bars breathing subtly on every Act 2 beat!
  const barPulse = isAct2
    ? interpolate(beatLocalFrame, [0, 7], [156, 134], { extrapolateRight: 'clamp' })
    : 120;

  // Animated 35mm darkroom film grain shift
  const grainX = ((frame * 37) % 140) - 70;
  const grainY = ((frame * 53) % 140) - 70;

  // Act 2 brutalist kinetic typography spring
  const flashWordSpring = spring({
    frame: beatLocalFrame,
    fps,
    config: { damping: 14, stiffness: 300, mass: 0.5 },
  });

  return (
    <AbsoluteFill style={{ backgroundColor: '#040507', overflow: 'hidden' }}>
      {/* Master Beat-Locked 2-Act Audio (or No-Music Voiceover+SFX version) */}
      <Audio src={staticFile(noMusic ? MANIFEST.noMusicAudioSrc : MANIFEST.masterAudioSrc)} />

      {/* ==================== ACT 1: INTENSE NARRATED BUILDUP (0s -> 30.913s) ==================== */}
      {!isAct2 ? (
        <AbsoluteFill>
          {/* Segment 1: Cold War Shadow Opener (05-archive-a -> 02-faceoff-wide) */}
          {currentSec < s2.startSec ? (
            <AbsoluteFill>
              {currentSec < s1.startSec + (s1.endSec - s1.startSec) * 0.58 ? (
                <AbsoluteFill
                  style={{
                    transform: `scale(${interpolate(currentSec, [0, 6.2], [1.06, 1.20], { extrapolateRight: 'clamp' }).toFixed(4)})`,
                  }}
                >
                  <Img
                    src={staticFile('archival/fischer/05-archive-a.jpg')}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      objectPosition: '60% 34%',
                      filter: 'grayscale(1) contrast(1.28) brightness(0.82)',
                    }}
                  />
                </AbsoluteFill>
              ) : (
                <AbsoluteFill
                  style={{
                    transform: `scale(${interpolate(currentSec, [6.0, s2.startSec], [1.14, 1.26], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }).toFixed(4)})`,
                  }}
                >
                  <Img
                    src={staticFile('archival/fischer/02-faceoff-wide.jpg')}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      objectPosition: '70% 36%',
                      filter: 'grayscale(1) contrast(1.25) brightness(0.84)',
                    }}
                  />
                </AbsoluteFill>
              )}

              {/* Volumetric Spotlight & Cold War Editorial Header */}
              <AbsoluteFill
                style={{
                  background:
                    'linear-gradient(180deg, rgba(4,5,7,0.88) 0%, rgba(4,5,7,0.18) 32%, rgba(4,5,7,0.22) 64%, rgba(4,5,7,0.92) 100%)',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  top: 168,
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
                    background: 'rgba(153, 27, 27, 0.85)',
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

          {/* Segment 2: 0-2 Meltdown — Floor Photo + Floating Parallax Head-in-Hands Card */}
          {currentSec >= s2.startSec && currentSec < s3.startSec ? (
            <AbsoluteFill>
              <AbsoluteFill
                style={{
                  transform: `scale(${interpolate(currentSec, [s2.startSec, s3.startSec], [1.06, 1.22], { extrapolateRight: 'clamp' }).toFixed(4)})`,
                }}
              >
                <Img
                  src={staticFile('archival/fischer/01-floor-stressed.jpg')}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    objectPosition: '46% 52%',
                    filter: 'grayscale(1) contrast(1.32) brightness(0.76)',
                  }}
                />
              </AbsoluteFill>

              {/* Floating Parallax Dark-Glass Portrait Card (Head in Hands) */}
              {currentSec >= s2.startSec + 2.4 ? (
                <div
                  style={{
                    position: 'absolute',
                    top: 320,
                    right: 46,
                    width: 420,
                    height: 310,
                    borderRadius: 14,
                    overflow: 'hidden',
                    border: '2px solid rgba(248, 250, 252, 0.72)',
                    boxShadow: '0 28px 64px rgba(0,0,0,0.92), 0 0 36px rgba(239,68,68,0.28)',
                    transform: `rotate(-3deg) scale(${interpolate(
                      spring({ frame: Math.round((currentSec - (s2.startSec + 2.4)) * fps), fps, config: { damping: 14, stiffness: 220 } }),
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
                      objectPosition: '56% 32%',
                      filter: 'grayscale(1) contrast(1.36)',
                    }}
                  />
                </div>
              ) : null}

              <AbsoluteFill
                style={{
                  background:
                    'linear-gradient(180deg, rgba(4,5,7,0.88) 0%, rgba(127,29,29,0.16) 45%, rgba(4,5,7,0.92) 100%)',
                }}
              />

              {/* Stark Minimalist Scoreboard HUD: 0 - 2 */}
              <div
                style={{
                  position: 'absolute',
                  top: 162,
                  left: 54,
                  right: 54,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '16px 26px',
                  borderRadius: 14,
                  background: 'rgba(15, 10, 12, 0.84)',
                  border: '1.5px solid rgba(239, 68, 68, 0.75)',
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
                <div style={{ fontFamily: 'SF Mono, Menlo, monospace', fontSize: 54, fontWeight: 900, color: '#EF4444' }}>
                  0 — 2
                </div>
              </div>
            </AbsoluteFill>
          ) : null}

          {/* Segment 3: ADVANCED 3D-PERSPECTIVE CHESSBOARD (Game 6: 1.c4 -> 20.e4 -> 38.Qe7!!) */}
          {currentSec >= s3.startSec && currentSec < s4.startSec ? (
            <AbsoluteFill style={{ backgroundColor: '#040507' }}>
              {/* Ghosted double-exposure of Fischer's intense stare behind the 3D board */}
              <Img
                src={staticFile('archival/fischer/03-intense-stare.jpg')}
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  objectPosition: '76% 32%',
                  opacity: 0.22,
                  filter: 'grayscale(1) contrast(1.4)',
                }}
              />
              <ChessBoard3D
                durationFrames={Math.round((s4.startSec - s3.startSec) * fps)}
              />
            </AbsoluteFill>
          ) : null}

          {/* Segment 4: Final Chilling Breath Before the Beat Drop */}
          {currentSec >= s4.startSec ? (
            <AbsoluteFill style={{ backgroundColor: '#040507' }}>
              {currentSec < dropSec - 0.16 ? (
                <AbsoluteFill
                  style={{
                    transform: `scale(${interpolate(currentSec, [s4.startSec, dropSec], [1.14, 1.38], { extrapolateRight: 'clamp' }).toFixed(4)})`,
                  }}
                >
                  <Img
                    src={staticFile('archival/fischer/03-intense-stare.jpg')}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      objectPosition: '76% 30%',
                      filter: 'grayscale(1) contrast(1.42) brightness(0.78)',
                    }}
                  />
                  <AbsoluteFill
                    style={{
                      background:
                        'radial-gradient(circle at 60% 35%, rgba(0,0,0,0.08) 0%, rgba(0,0,0,0.92) 78%)',
                    }}
                  />
                </AbsoluteFill>
              ) : (
                /* 5-frame pitch-black inhale right before the nuclear beat drop! */
                <AbsoluteFill style={{ backgroundColor: '#000000' }} />
              )}
            </AbsoluteFill>
          ) : null}

          {/* Act 1 Sleek Editorial Aura Subtitles */}
          <AuraEditorialSubtitles words={MANIFEST.words} currentSec={currentSec} />
        </AbsoluteFill>
      ) : (
        /* ==================== ACT 2: BEAT-SYNCED PURE AURA EDIT MONTAGE (30.913s -> 58.70s) ==================== */
        <AbsoluteFill>
          <AuraBeatShot
            spec={activeCutSpec}
            localFrame={beatLocalFrame}
            cutFrames={beatDurFrames}
          />

          {/* Brutalist Beat-Synced Aura Flash Typography */}
          <div
            style={{
              position: 'absolute',
              left: 44,
              right: 44,
              bottom: activeCutSpec.mode === 'outro' ? '44%' : 240,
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
                fontSize: activeCutSpec.flashWord.length > 10 ? 84 : 112,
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
            {activeCutSpec.subWord ? (
              <div
                style={{
                  marginTop: 14,
                  padding: '8px 20px',
                  borderRadius: 6,
                  background: 'rgba(9, 9, 11, 0.78)',
                  border: `1px solid ${(activeCutSpec.accent ?? '#FFFFFF')}66`,
                  fontFamily: 'SF Mono, Menlo, monospace',
                  fontSize: 22,
                  fontWeight: 800,
                  letterSpacing: '0.22em',
                  color: '#F4F4F5',
                  textTransform: 'uppercase',
                }}
              >
                {activeCutSpec.subWord}
              </div>
            ) : null}
          </div>
        </AbsoluteFill>
      )}

      {/* Breathing 2.35:1 Cinema Letterbox Bars */}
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
          justifyContent: 'space-between',
          padding: '0 44px 18px 44px',
        }}
      >
        <span style={{ fontFamily: 'SF Mono, Menlo, monospace', fontSize: 18, fontWeight: 800, letterSpacing: '0.24em', color: 'rgba(248,250,252,0.75)' }}>
          ● STORYTOLD
        </span>
        <span style={{ fontFamily: 'SF Mono, Menlo, monospace', fontSize: 16, letterSpacing: '0.18em', color: isAct2 ? '#EF4444' : 'rgba(248,250,252,0.5)' }}>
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

      {/* Subtle 35mm Analog Film Grain & Scanline Shimmer */}
      <div
        style={{
          position: 'absolute',
          inset: -100,
          backgroundImage:
            'radial-gradient(rgba(255,255,255,0.09) 1px, transparent 0), radial-gradient(rgba(255,255,255,0.06) 1px, transparent 0)',
          backgroundSize: '6px 6px, 9px 9px',
          backgroundPosition: `${grainX}px ${grainY}px, ${-grainX}px ${-grainY}px`,
          opacity: 0.24,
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
