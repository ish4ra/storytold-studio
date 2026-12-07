import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

interface PieceDef {
  id: string;
  kind: 'K' | 'Q' | 'R' | 'B' | 'N' | 'P';
  side: 'w' | 'b';
  col: number; // 0..7 (a..h)
  row: number; // 0..7 (8..1 top-to-bottom)
}

interface ChessMoveAnim {
  pieceId: string;
  toCol: number;
  toRow: number;
  startFrac: number;
  endFrac: number;
  notation: string;
  subtitle: string;
  accent: string;
}

const INITIAL_PIECES: PieceDef[] = [
  // Black (Spassky) key pieces
  { id: 'bk', kind: 'K', side: 'b', col: 6, row: 0 }, // g8
  { id: 'bq', kind: 'Q', side: 'b', col: 3, row: 1 }, // d7
  { id: 'br1', kind: 'R', side: 'b', col: 4, row: 0 }, // e8
  { id: 'br2', kind: 'R', side: 'b', col: 2, row: 0 }, // c8
  { id: 'bb', kind: 'B', side: 'b', col: 4, row: 1 }, // e7
  { id: 'bp1', kind: 'P', side: 'b', col: 5, row: 1 },
  { id: 'bp2', kind: 'P', side: 'b', col: 6, row: 1 },
  { id: 'bp3', kind: 'P', side: 'b', col: 7, row: 2 },
  { id: 'bp4', kind: 'P', side: 'b', col: 3, row: 3 },
  // White (Fischer) attacking symphony pieces
  { id: 'wk', kind: 'K', side: 'w', col: 6, row: 7 }, // g1
  { id: 'wq', kind: 'Q', side: 'w', col: 5, row: 2 }, // f6 -> e7!!
  { id: 'wr1', kind: 'R', side: 'w', col: 5, row: 4 }, // f4
  { id: 'wb', kind: 'B', side: 'w', col: 3, row: 4 }, // d4
  { id: 'wp_c', kind: 'P', side: 'w', col: 2, row: 6 }, // c2 -> c4!!
  { id: 'wp_e', kind: 'P', side: 'w', col: 4, row: 5 }, // e3 -> e4!!
  { id: 'wp_g', kind: 'P', side: 'w', col: 6, row: 6 },
  { id: 'wp_h', kind: 'P', side: 'w', col: 7, row: 6 },
];

const GAME6_MOVES: ChessMoveAnim[] = [
  {
    pieceId: 'wp_c',
    toCol: 2,
    toRow: 4,
    startFrac: 0.14,
    endFrac: 0.25,
    notation: '1. c4!!',
    subtitle: 'ABANDONS 1.e4 — SHOCKS THE SOVIET CAMP',
    accent: '#FACC15',
  },
  {
    pieceId: 'wp_e',
    toCol: 4,
    toRow: 4,
    startFrac: 0.44,
    endFrac: 0.56,
    notation: '20. e4!!',
    subtitle: 'CENTER SHATTERED — PURE SYMPHONY',
    accent: '#38BDF8',
  },
  {
    pieceId: 'wq',
    toCol: 4,
    toRow: 1,
    startFrac: 0.74,
    endFrac: 0.86,
    notation: '38. Qe7!!',
    subtitle: 'CHECKMATE NET — SPASSKY RESIGNS',
    accent: '#EF4444',
  },
];

const PieceSvg: React.FC<{ kind: PieceDef['kind']; side: 'w' | 'b'; highlight?: boolean }> = ({
  kind,
  side,
  highlight,
}) => {
  const fill = side === 'w' ? '#F8FAFC' : '#111827';
  const stroke = highlight ? '#FACC15' : side === 'w' ? '#64748B' : '#EF4444';
  const sw = highlight ? 2.8 : 1.8;

  return (
    <svg viewBox="0 0 60 76" width="58" height="72" style={{ overflow: 'visible' }}>
      {/* Soft ground shadow on 3D board */}
      <ellipse cx="30" cy="68" rx="20" ry="7" fill="rgba(0,0,0,0.68)" />
      {kind === 'K' ? (
        <g fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <line x1="30" y1="4" x2="30" y2="17" strokeWidth="3.5" />
          <line x1="23" y1="10" x2="37" y2="10" strokeWidth="3.5" />
          <path d="M 18 22 C 18 15 42 15 42 22 L 38 38 L 44 58 L 16 58 L 22 38 Z" />
          <rect x="13" y="58" width="34" height="8" rx="3" />
        </g>
      ) : kind === 'Q' ? (
        <g fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <circle cx="14" cy="14" r="3.5" />
          <circle cx="30" cy="9" r="4" />
          <circle cx="46" cy="14" r="3.5" />
          <polygon points="15,18 22,36 30,14 38,36 45,18 42,58 18,58" />
          <rect x="13" y="58" width="34" height="8" rx="3" />
        </g>
      ) : kind === 'R' ? (
        <g fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <polygon points="16,18 22,18 22,24 27,24 27,18 33,18 33,24 38,24 38,18 44,18 42,30 40,58 20,58 18,30" />
          <rect x="14" y="58" width="32" height="8" rx="3" />
        </g>
      ) : kind === 'B' ? (
        <g fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <circle cx="30" cy="12" r="4" />
          <path d="M 22 28 C 22 18 38 18 38 28 L 35 42 L 42 58 L 18 58 L 25 42 Z" />
          <rect x="15" y="58" width="30" height="8" rx="3" />
        </g>
      ) : (
        <g fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <circle cx="30" cy="24" r="10" />
          <path d="M 22 35 L 38 35 L 42 58 L 18 58 Z" />
          <rect x="15" y="58" width="30" height="8" rx="3" />
        </g>
      )}
    </svg>
  );
};

/**
 * Advanced 3D-Perspective Dark Marble Chessboard animating Fischer's iconic 1972 Game 6 moves
 * (1.c4!! -> 20.e4!! -> 38.Qe7!!) with volumetric spotlight, glowing move trajectories,
 * impact ripples, and realistic elevated Staunton pieces.
 */
export const ChessBoard3D: React.FC<{
  durationFrames: number;
  climaxOnly?: boolean;
}> = ({ durationFrames, climaxOnly = false }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const safeDur = Math.max(durationFrames, 1);
  const p = climaxOnly
    ? interpolate(frame, [0, safeDur], [0.70, 0.98], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
    : interpolate(frame, [0, safeDur], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // Smooth orbital camera motion in 3D space
  const rotX = interpolate(p, [0, 1], [54, 46]);
  const rotZ = interpolate(p, [0, 1], [-18, -7]);
  const boardScale = climaxOnly
    ? interpolate(p, [0.7, 0.98], [1.22, 1.38])
    : interpolate(p, [0, 1], [1.02, 1.18]);

  // Determine currently active move callout & shockwave
  const activeMove =
    [...GAME6_MOVES].reverse().find((m) => p >= m.startFrac) || GAME6_MOVES[0];

  const moveImpactFrame = Math.floor(activeMove.endFrac * safeDur);
  const sinceImpact = climaxOnly ? frame : frame - moveImpactFrame;
  const hitShake =
    sinceImpact >= 0 && sinceImpact < 14
      ? Math.sin(sinceImpact * 4.5) * (1 - sinceImpact / 14) * 11
      : 0;

  const badgeSpring = spring({
    frame: Math.max(0, Math.round((p - activeMove.startFrac) * safeDur)),
    fps,
    config: { damping: 14, stiffness: 220, mass: 0.55 },
  });

  const SQ = 96; // 8 * 96 = 768px crisp board
  const BOARD_PX = SQ * 8;

  // Compute animated piece positions
  const renderedPieces = INITIAL_PIECES.map((piece) => {
    const mv = GAME6_MOVES.find((m) => m.pieceId === piece.id);
    let col = piece.col;
    let row = piece.row;
    let lift = 0;
    let isMoving = false;

    if (mv && p >= mv.startFrac) {
      const mp = interpolate(p, [mv.startFrac, mv.endFrac], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
      const eased = 1 - Math.pow(1 - mp, 3);
      col = interpolate(eased, [0, 1], [piece.col, mv.toCol]);
      row = interpolate(eased, [0, 1], [piece.row, mv.toRow]);
      lift = Math.sin(mp * Math.PI) * 58;
      isMoving = mp > 0 && mp < 1;
    }

    // Black bishop on e7 captured when 38.Qe7!! lands!
    const captured = piece.id === 'bb' && p >= 0.85;
    // Black king tilts subtly in resignation after 38.Qe7!!
    const resigned = piece.id === 'bk' && p >= 0.87;

    return { ...piece, col, row, lift, isMoving, captured, resigned };
  });

  return (
    <AbsoluteFill
      style={{
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
        transform: `translate(${hitShake}px, ${hitShake * 0.6}px)`,
      }}
    >
      {/* Volumetric overhead spotlight beam */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse 68% 48% at 50% 42%, rgba(250, 204, 21, 0.16) 0%, rgba(56, 189, 248, 0.08) 38%, rgba(4, 6, 10, 0.92) 82%)',
          pointerEvents: 'none',
        }}
      />

      {/* True 3D-Perspective Chessboard Plane */}
      <div
        style={{
          perspective: 1150,
          width: BOARD_PX,
          height: BOARD_PX,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          marginTop: 70,
        }}
      >
        <div
          style={{
            width: BOARD_PX,
            height: BOARD_PX,
            position: 'relative',
            transformStyle: 'preserve-3d',
            transform: `scale(${boardScale.toFixed(4)}) rotateX(${rotX.toFixed(2)}deg) rotateZ(${rotZ.toFixed(2)}deg)`,
            borderRadius: 14,
            border: '6px solid #27272A',
            boxShadow:
              '0 50px 120px rgba(0,0,0,0.95), 0 0 0 2px rgba(250,204,21,0.35), 0 0 65px rgba(239,68,68,0.22)',
            background: '#09090B',
          }}
        >
          {/* 64 Metallic Obsidian & Brushed Silver Squares */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(8, 1fr)',
              gridTemplateRows: 'repeat(8, 1fr)',
              width: '100%',
              height: '100%',
              borderRadius: 8,
              overflow: 'hidden',
            }}
          >
            {Array.from({ length: 64 }, (_, idx) => {
              const r = Math.floor(idx / 8);
              const c = idx % 8;
              const isLight = (r + c) % 2 === 0;
              const isTarget =
                p >= activeMove.startFrac &&
                c === activeMove.toCol &&
                r === activeMove.toRow;

              return (
                <div
                  key={idx}
                  style={{
                    background: isTarget
                      ? `${activeMove.accent}55`
                      : isLight
                        ? 'linear-gradient(135deg, #27272A 0%, #3F3F46 100%)'
                        : 'linear-gradient(135deg, #09090B 0%, #18181B 100%)',
                    boxShadow: isTarget ? `inset 0 0 24px ${activeMove.accent}` : undefined,
                    border: '0.5px solid rgba(255,255,255,0.04)',
                  }}
                />
              );
            })}
          </div>

          {/* Glowing Tactical Trajectory Arcs & Impact Ripples */}
          <svg
            viewBox={`0 0 ${BOARD_PX} ${BOARD_PX}`}
            width={BOARD_PX}
            height={BOARD_PX}
            style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
          >
            {GAME6_MOVES.map((mv) => {
              if (p < mv.startFrac) return null;
              const orig = INITIAL_PIECES.find((x) => x.id === mv.pieceId)!;
              const x1 = orig.col * SQ + SQ / 2;
              const y1 = orig.row * SQ + SQ / 2;
              const x2 = mv.toCol * SQ + SQ / 2;
              const y2 = mv.toRow * SQ + SQ / 2;
              const mp = interpolate(p, [mv.startFrac, mv.endFrac], [0, 1], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              });
              const rippleP = interpolate(p, [mv.endFrac, mv.endFrac + 0.14], [0, 1], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              });
              const isCurrent = mv.notation === activeMove.notation;
              return (
                <g key={mv.notation} opacity={isCurrent ? 0.95 : 0.35}>
                  <line
                    x1={x1}
                    y1={y1}
                    x2={interpolate(mp, [0, 1], [x1, x2])}
                    y2={interpolate(mp, [0, 1], [y1, y2])}
                    stroke={mv.accent}
                    strokeWidth="6"
                    strokeLinecap="round"
                  />
                  {p >= mv.endFrac && rippleP < 1 ? (
                    <circle
                      cx={x2}
                      cy={y2}
                      r={interpolate(rippleP, [0, 1], [18, 125])}
                      fill="none"
                      stroke={mv.accent}
                      strokeWidth="5"
                      opacity={1 - rippleP}
                    />
                  ) : null}
                </g>
              );
            })}
          </svg>

          {/* Elevated Staunton Chess Pieces standing upright off the 3D plane */}
          {renderedPieces.map((pc) => {
            if (pc.captured) return null;
            const px = pc.col * SQ + SQ / 2;
            const py = pc.row * SQ + SQ / 2;
            const isHero = pc.id === activeMove.pieceId && p >= activeMove.startFrac;
            return (
              <div
                key={pc.id}
                style={{
                  position: 'absolute',
                  left: px - 29,
                  top: py - 56 - pc.lift,
                  transform: `rotateZ(${-rotZ}deg) rotateX(${-rotX * 0.72}deg) ${pc.resigned ? 'rotate(38deg) translateY(12px)' : ''}`,
                  transformOrigin: 'center bottom',
                  filter: isHero ? `drop-shadow(0 0 18px ${activeMove.accent})` : 'drop-shadow(0 8px 12px rgba(0,0,0,0.9))',
                }}
              >
                <PieceSvg kind={pc.kind} side={pc.side} highlight={isHero} />
              </div>
            );
          })}
        </div>
      </div>

      {/* Crisp Floating Tactical Move Callout (Top Area) */}
      {!climaxOnly ? (
        <div
          style={{
            position: 'absolute',
            top: 175,
            left: 54,
            right: 54,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 10,
            opacity: badgeSpring,
            transform: `translateY(${interpolate(badgeSpring, [0, 1], [-18, 0])}px) scale(${interpolate(badgeSpring, [0, 1], [0.92, 1])})`,
          }}
        >
          <div
            style={{
              padding: '8px 20px',
              borderRadius: 999,
              background: 'rgba(9, 9, 11, 0.85)',
              border: `1.5px solid ${activeMove.accent}`,
              fontFamily: 'SF Mono, Menlo, monospace',
              fontSize: 19,
              fontWeight: 800,
              letterSpacing: '0.16em',
              color: activeMove.accent,
            }}
          >
            REYKJAVIK 1972 • GAME 6
          </div>
          <div
            style={{
              fontFamily: 'Inter, system-ui, sans-serif',
              fontSize: 82,
              fontWeight: 900,
              letterSpacing: '-0.02em',
              color: '#FFFFFF',
              textShadow: `0 0 36px ${activeMove.accent}88, 0 8px 28px rgba(0,0,0,0.95)`,
              lineHeight: 1,
            }}
          >
            {activeMove.notation}
          </div>
          <div
            style={{
              fontFamily: 'SF Mono, Menlo, monospace',
              fontSize: 20,
              fontWeight: 700,
              letterSpacing: '0.12em',
              color: '#E4E4E7',
              textAlign: 'center',
            }}
          >
            {activeMove.subtitle}
          </div>
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
