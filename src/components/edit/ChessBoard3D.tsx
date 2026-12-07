import React from 'react';
import { AbsoluteFill, interpolate, spring, useVideoConfig } from 'remotion';

interface PieceDef {
  id: string;
  kind: 'K' | 'Q' | 'R' | 'B' | 'N' | 'P';
  side: 'w' | 'b';
  col: number; // 0..7 (a..h)
  row: number; // 0..7 (8..1 top-to-bottom)
}

interface ChessMoveStep {
  pieceId: string;
  fromCol: number;
  fromRow: number;
  toCol: number;
  toRow: number;
  startFrac: number;
  endFrac: number;
  notation: string;
  subtitle: string;
  accent: string;
  isKnight?: boolean;
  capturesId?: string;
}

// Complete authentic 32-piece Chess Starting Position (Game 6: Fischer White vs. Spassky Black)
const STARTING_PIECES: PieceDef[] = [
  // Black back rank (row 0 = rank 8)
  { id: 'br_a', kind: 'R', side: 'b', col: 0, row: 0 },
  { id: 'bn_b', kind: 'N', side: 'b', col: 1, row: 0 },
  { id: 'bb_c', kind: 'B', side: 'b', col: 2, row: 0 },
  { id: 'bq', kind: 'Q', side: 'b', col: 3, row: 0 },
  { id: 'bk', kind: 'K', side: 'b', col: 4, row: 0 },
  { id: 'bb_f', kind: 'B', side: 'b', col: 5, row: 0 },
  { id: 'bn_g', kind: 'N', side: 'b', col: 6, row: 0 },
  { id: 'br_h', kind: 'R', side: 'b', col: 7, row: 0 },
  // Black pawns (row 1 = rank 7)
  ...Array.from({ length: 8 }, (_, c) => ({
    id: `bp_${c}`,
    kind: 'P' as const,
    side: 'b' as const,
    col: c,
    row: 1,
  })),
  // White pawns (row 6 = rank 2)
  ...Array.from({ length: 8 }, (_, c) => ({
    id: `wp_${c}`,
    kind: 'P' as const,
    side: 'w' as const,
    col: c,
    row: 6,
  })),
  // White back rank (row 7 = rank 1)
  { id: 'wr_a', kind: 'R', side: 'w', col: 0, row: 7 },
  { id: 'wn_b', kind: 'N', side: 'w', col: 1, row: 7 },
  { id: 'wb_c', kind: 'B', side: 'w', col: 2, row: 7 },
  { id: 'wq', kind: 'Q', side: 'w', col: 3, row: 7 },
  { id: 'wk', kind: 'K', side: 'w', col: 4, row: 7 },
  { id: 'wb_f', kind: 'B', side: 'w', col: 5, row: 7 },
  { id: 'wn_g', kind: 'N', side: 'w', col: 6, row: 7 },
  { id: 'wr_h', kind: 'R', side: 'w', col: 7, row: 7 },
];

// Real Historical Game 6 Opening Moves (Reykjavik 1972: 1.c4 e6 2.Nf3 d5 3.d4 Nf6 4.Nc3 Be7 5.Bg5!!)
// 100% chess-legal, 100% historically verbatim, zero square collisions.
const GAME6_OPENING: ChessMoveStep[] = [
  {
    pieceId: 'wp_2', // c2 -> c4!!
    fromCol: 2,
    fromRow: 6,
    toCol: 2,
    toRow: 4,
    startFrac: 0.04,
    endFrac: 0.13,
    notation: '1. c4!!',
    subtitle: 'ABANDONS 1.e4 — SHOCKS THE SOVIET CAMP',
    accent: '#FACC15',
  },
  {
    pieceId: 'bp_4', // e7 -> e6
    fromCol: 4,
    fromRow: 1,
    toCol: 4,
    toRow: 2,
    startFrac: 0.16,
    endFrac: 0.23,
    notation: '1... e6',
    subtitle: 'SPASSKY RESPONDS',
    accent: '#94A3B8',
  },
  {
    pieceId: 'wn_g', // g1 -> f3 (true Knight arc jump!)
    fromCol: 6,
    fromRow: 7,
    toCol: 5,
    toRow: 5,
    startFrac: 0.26,
    endFrac: 0.35,
    notation: '2. Nf3',
    subtitle: 'BUILDING THE SYMPHONY',
    accent: '#38BDF8',
    isKnight: true,
  },
  {
    pieceId: 'bp_3', // d7 -> d5
    fromCol: 3,
    fromRow: 1,
    toCol: 3,
    toRow: 3,
    startFrac: 0.38,
    endFrac: 0.45,
    notation: '2... d5',
    subtitle: 'QUEEN’S GAMBIT DECLINED',
    accent: '#94A3B8',
  },
  {
    pieceId: 'wp_3', // d2 -> d4!
    fromCol: 3,
    fromRow: 6,
    toCol: 3,
    toRow: 4,
    startFrac: 0.48,
    endFrac: 0.56,
    notation: '3. d4!',
    subtitle: 'USING SPASSKY’S OWN WEAPON',
    accent: '#FACC15',
  },
  {
    pieceId: 'bn_g', // g8 -> f6 (true Knight arc jump!)
    fromCol: 6,
    fromRow: 0,
    toCol: 5,
    toRow: 2,
    startFrac: 0.59,
    endFrac: 0.66,
    notation: '3... Nf6',
    subtitle: 'THE TENSION RISES',
    accent: '#94A3B8',
    isKnight: true,
  },
  {
    pieceId: 'wn_b', // b1 -> c3! (true Knight arc jump!)
    fromCol: 1,
    fromRow: 7,
    toCol: 2,
    toRow: 5,
    startFrac: 0.69,
    endFrac: 0.77,
    notation: '4. Nc3!',
    subtitle: 'CONTROLLING THE CENTER',
    accent: '#38BDF8',
    isKnight: true,
  },
  {
    pieceId: 'bb_f', // f8 -> e7 (vacated by 1...e6)
    fromCol: 5,
    fromRow: 0,
    toCol: 4,
    toRow: 1,
    startFrac: 0.79,
    endFrac: 0.85,
    notation: '4... Be7',
    subtitle: 'DEFENDING THE KING',
    accent: '#94A3B8',
  },
  {
    pieceId: 'wb_c', // c1 -> g5!! (diagonal c1-d2-e3-f4-g5 fully open!)
    fromCol: 2,
    fromRow: 7,
    toCol: 6,
    toRow: 3,
    startFrac: 0.87,
    endFrac: 0.96,
    notation: '5. Bg5!!',
    subtitle: 'IMMORTAL SYMPHONY — LOCKING SPASSKY DOWN',
    accent: '#EF4444',
  },
];

// Authentic Game 6 Endgame Position after 40...Kh8 (just before Fischer's decisive 41.Qf4!! 1-0)
const GAME6_ENDGAME_PIECES: PieceDef[] = [
  // Black remaining pieces
  { id: 'bk', kind: 'K', side: 'b', col: 7, row: 0 }, // Kh8
  { id: 'bq', kind: 'Q', side: 'b', col: 4, row: 0 }, // Qe8
  { id: 'br_a', kind: 'R', side: 'b', col: 3, row: 0 }, // Rd8
  { id: 'bp_a', kind: 'P', side: 'b', col: 0, row: 3 }, // a5
  { id: 'bp_b', kind: 'P', side: 'b', col: 1, row: 2 }, // b6
  { id: 'bp_f', kind: 'P', side: 'b', col: 5, row: 3 }, // f5
  { id: 'bp_h', kind: 'P', side: 'b', col: 7, row: 2 }, // h6
  // White remaining pieces
  { id: 'wk', kind: 'K', side: 'w', col: 7, row: 6 }, // Kh2
  { id: 'wq', kind: 'Q', side: 'w', col: 4, row: 4 }, // Qe4 -> slides to f4!
  { id: 'wr_f', kind: 'R', side: 'w', col: 5, row: 2 }, // Rf6
  { id: 'wb_c', kind: 'B', side: 'w', col: 2, row: 4 }, // Bc4
  { id: 'wp_a', kind: 'P', side: 'w', col: 0, row: 4 }, // a4
  { id: 'wp_b', kind: 'P', side: 'w', col: 1, row: 5 }, // b3
  { id: 'wp_g', kind: 'P', side: 'w', col: 6, row: 5 }, // g3
  { id: 'wp_h', kind: 'P', side: 'w', col: 7, row: 5 }, // h3
];

const GAME6_CLIMAX: ChessMoveStep[] = [
  {
    pieceId: 'wq', // Legal rank slide e4 -> f4!! (1-0, Spassky resigns and applauds)
    fromCol: 4,
    fromRow: 4,
    toCol: 5,
    toRow: 4,
    startFrac: 0.14,
    endFrac: 0.56,
    notation: '41. Qf4!!',
    subtitle: 'SPASSKY RESIGNS — AND APPLAUDS',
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
  const sw = highlight ? 2.8 : 1.7;

  return (
    <svg viewBox="0 0 60 76" width="46" height="58" style={{ overflow: 'visible' }}>
      <ellipse cx="30" cy="68" rx="19" ry="6.5" fill="rgba(0,0,0,0.7)" />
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
      ) : kind === 'N' ? (
        <g fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <path d="M 19 58 L 22 40 L 16 32 L 24 18 L 34 14 L 44 22 L 40 31 L 34 31 L 41 44 L 42 58 Z" />
          <circle cx="28" cy="23" r="2.2" fill={side === 'w' ? '#0F172A' : '#F8FAFC'} stroke="none" />
          <rect x="14" y="58" width="32" height="8" rx="3" />
        </g>
      ) : (
        <g fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <circle cx="30" cy="25" r="9.5" />
          <path d="M 22 36 L 38 36 L 41 58 L 19 58 Z" />
          <rect x="15" y="58" width="30" height="8" rx="3" />
        </g>
      )}
    </svg>
  );
};

/**
 * True 3D-Perspective Animated Chessboard driven explicitly by `localFrame` (0..durationFrames):
 * - Act 1 (`climaxOnly = false`): 9 verbatim legal Game 6 opening moves (1.c4 e6 2.Nf3 d5 3.d4 Nf6 4.Nc3 Be7 5.Bg5!!).
 * - Act 2 (`climaxOnly = true`): Authentic sparse Game 6 Move 41 endgame (`41.Qf4!!`, 1-0 Spassky resigns).
 */
export const ChessBoard3D: React.FC<{
  localFrame: number;
  durationFrames: number;
  climaxOnly?: boolean;
}> = ({ localFrame, durationFrames, climaxOnly = false }) => {
  const { fps } = useVideoConfig();
  const safeDur = Math.max(durationFrames, 1);

  const p = interpolate(localFrame, [0, safeDur], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const basePieces = climaxOnly ? GAME6_ENDGAME_PIECES : STARTING_PIECES;
  const sequence = climaxOnly ? GAME6_CLIMAX : GAME6_OPENING;

  // Safe centered orbital camera sweep — ALL 4 corners & h1 Rook stay comfortably inside 1080px!
  const rotX = interpolate(p, [0, 1], [50, 42]);
  const rotZ = interpolate(p, [0, 1], [-11, -3]);
  const boardScale = climaxOnly
    ? interpolate(p, [0, 1], [0.98, 1.08])
    : interpolate(p, [0, 1], [0.92, 1.01]);

  // Active move currently playing or just landed
  const activeMove =
    [...sequence].reverse().find((m) => p >= m.startFrac) || sequence[0];

  // Impact camera shake right when the active move slams onto its square
  const impactFrame = Math.round(activeMove.endFrac * safeDur);
  const sinceImpact = localFrame - impactFrame;
  const hitShake =
    sinceImpact >= 0 && sinceImpact < 10
      ? Math.sin(sinceImpact * 4.8) * (1 - sinceImpact / 10) * 9
      : 0;

  const badgeSpring = spring({
    frame: Math.max(0, Math.round((p - activeMove.startFrac) * safeDur)),
    fps,
    config: { damping: 14, stiffness: 260, mass: 0.5 },
  });

  const SQ = 80;
  const BOARD_PX = SQ * 8;

  // Compute every piece's live animated 3D coordinates!
  const renderedPieces = basePieces.map((piece) => {
    let col = piece.col;
    let row = piece.row;
    let lift = 0;
    let isMoving = false;
    let captured = false;

    for (const mv of sequence) {
      if (mv.capturesId === piece.id && p >= mv.endFrac) {
        captured = true;
      }
      if (mv.pieceId === piece.id && p >= mv.startFrac) {
        const mp = interpolate(p, [mv.startFrac, mv.endFrac], [0, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        });
        const eased = 1 - Math.pow(1 - mp, 3);
        col = interpolate(eased, [0, 1], [mv.fromCol, mv.toCol]);
        row = interpolate(eased, [0, 1], [mv.fromRow, mv.toRow]);
        lift = Math.sin(mp * Math.PI) * (mv.isKnight ? 88 : 56);
        isMoving = mp > 0 && mp < 1;
      }
    }

    const resigned = climaxOnly && piece.id === 'bk' && p >= activeMove.endFrac;
    return { ...piece, col, row, lift, isMoving, captured, resigned };
  });

  // Only draw glowing trajectory trail for the CURRENT active move (clean, never cluttered!)
  const activeMp = interpolate(p, [activeMove.startFrac, activeMove.endFrac], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const rippleP = interpolate(p, [activeMove.endFrac, activeMove.endFrac + 0.11], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const x1 = activeMove.fromCol * SQ + SQ / 2;
  const y1 = activeMove.fromRow * SQ + SQ / 2;
  const x2 = activeMove.toCol * SQ + SQ / 2;
  const y2 = activeMove.toRow * SQ + SQ / 2;
  const curX = interpolate(activeMp, [0, 1], [x1, x2]);
  const curY = interpolate(activeMp, [0, 1], [y1, y2]);
  // Curved Bezier control point for Knight leaps so the trail arcs gracefully around neighboring pawns
  const ctrlX = x1 + (x2 - x1) * 0.18 + (x2 >= x1 ? 34 : -34);
  const ctrlY = (y1 + y2) / 2;

  return (
    <AbsoluteFill
      style={{
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
        transform: `translate(${hitShake.toFixed(1)}px, ${(hitShake * 0.5).toFixed(1)}px)`,
      }}
    >
      {/* Volumetric overhead spotlight beam */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse 68% 48% at 50% 44%, rgba(250, 204, 21, 0.16) 0%, rgba(56, 189, 248, 0.08) 38%, rgba(4, 6, 10, 0.92) 82%)',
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
          marginTop: 95,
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
              '0 50px 120px rgba(0,0,0,0.95), 0 0 0 2px rgba(250,204,21,0.35), 0 0 65px rgba(239,68,68,0.2)',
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
              const isOrigin =
                p >= activeMove.startFrac && c === activeMove.fromCol && r === activeMove.fromRow;
              const isTarget =
                p >= activeMove.startFrac && c === activeMove.toCol && r === activeMove.toRow;

              return (
                <div
                  key={idx}
                  style={{
                    background: isTarget
                      ? `${activeMove.accent}66`
                      : isOrigin
                        ? `${activeMove.accent}2A`
                        : isLight
                          ? 'linear-gradient(135deg, #2A2A30 0%, #44444E 100%)'
                          : 'linear-gradient(135deg, #09090B 0%, #18181B 100%)',
                    boxShadow: isTarget ? `inset 0 0 26px ${activeMove.accent}` : undefined,
                    border: '0.5px solid rgba(255,255,255,0.05)',
                  }}
                />
              );
            })}
          </div>

          {/* Crisp Animated Move Trail (flat on board surface, beneath elevated pieces) + Landing Shockwave */}
          {p >= activeMove.startFrac ? (
            <svg
              viewBox={`0 0 ${BOARD_PX} ${BOARD_PX}`}
              width={BOARD_PX}
              height={BOARD_PX}
              style={{
                position: 'absolute',
                inset: 0,
                pointerEvents: 'none',
                zIndex: 2,
                transform: 'translateZ(1px)',
              }}
            >
              {activeMove.isKnight ? (
                <path
                  d={`M ${x1} ${y1} Q ${ctrlX} ${ctrlY} ${x2} ${y2}`}
                  fill="none"
                  stroke={activeMove.accent}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray="12 10"
                  opacity={interpolate(activeMp, [0, 0.25, 1], [0.25, 0.85, 0.85])}
                />
              ) : (
                <line
                  x1={x1}
                  y1={y1}
                  x2={curX}
                  y2={curY}
                  stroke={activeMove.accent}
                  strokeWidth="6"
                  strokeLinecap="round"
                  opacity="0.88"
                />
              )}
              {p >= activeMove.endFrac && rippleP < 1 ? (
                <circle
                  cx={x2}
                  cy={y2}
                  r={interpolate(rippleP, [0, 1], [16, 112])}
                  fill="none"
                  stroke={activeMove.accent}
                  strokeWidth="4.5"
                  opacity={1 - rippleP}
                />
              ) : null}
            </svg>
          ) : null}

          {/* All Elevated Staunton Pieces */}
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
                  left: px - 23,
                  top: py - 44 - pc.lift,
                  zIndex: 20 + Math.round(pc.row * 10) + (pc.isMoving ? 100 : 0),
                  transform: `translateZ(6px) rotateZ(${-rotZ}deg) rotateX(${-rotX * 0.72}deg) ${
                    pc.resigned ? 'rotate(44deg) translateY(12px)' : ''
                  }`,
                  transformOrigin: 'center bottom',
                  filter: isHero
                    ? `drop-shadow(0 0 18px ${activeMove.accent})`
                    : 'drop-shadow(0 8px 10px rgba(0,0,0,0.92))',
                }}
              >
                <PieceSvg kind={pc.kind} side={pc.side} highlight={isHero} />
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Move Notation HUD (updates cleanly on every real move!) */}
      {!climaxOnly ? (
        <div
          style={{
            position: 'absolute',
            top: 170,
            left: 54,
            right: 54,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 10,
            opacity: badgeSpring,
            transform: `translateY(${interpolate(badgeSpring, [0, 1], [-16, 0])}px) scale(${interpolate(badgeSpring, [0, 1], [0.92, 1])})`,
          }}
        >
          <div
            style={{
              padding: '8px 20px',
              borderRadius: 999,
              background: 'rgba(9, 9, 11, 0.88)',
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
              fontSize: 86,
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
