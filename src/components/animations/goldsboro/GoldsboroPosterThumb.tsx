import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';

export type GoldsboroPosterThumbProps = {
  branded?: boolean;
};

const RED = '#FF2A2A';
const HEAVY = '"Arial Black", "Inter Display", "Helvetica Neue", Impact, Arial, sans-serif';
const MONO = '"SF Mono", "JetBrains Mono", Menlo, "DejaVu Sans Mono", monospace';

// Where the bomb sits on the 1080x1920 canvas after the hero transform below.
const BOMB_X = 540;
const BOMB_Y = 878;

/**
 * Bespoke 9:16 cover for "The Day America Almost Nuked Itself (Goldsboro, 1961)".
 * Hard / aura / clean: one cold, crushed-black image (Blender key art, scene02 f250), one crimson aura around the
 * falling Mark 39, one headline block. Nothing else.
 */
export const GoldsboroPosterThumb: React.FC<GoldsboroPosterThumbProps> = ({ branded = true }) => {
  return (
    <AbsoluteFill style={{ backgroundColor: '#010205', overflow: 'hidden', color: '#FFFFFF' }}>
      {/* Hero: chute + bomb centred, graded cold and hard */}
      <Img
        src={staticFile('blender/goldsboro1961/keyart/chute.png')}
        style={{
          position: 'absolute',
          width: 1080,
          height: 1920,
          objectFit: 'cover',
          transformOrigin: '540px 768px',
          transform: 'translate(31px, -36px) scale(1.25)',
          filter: 'grayscale(0.5) contrast(1.6) brightness(0.52)',
        }}
      />

      {/* Cold teal tint in the shadows */}
      <AbsoluteFill style={{ background: 'rgba(40,90,140,0.55)', mixBlendMode: 'multiply' }} />

      {/* Crimson aura: wide bloom + hot core behind the bomb */}
      <AbsoluteFill
        style={{
          mixBlendMode: 'screen',
          background: `radial-gradient(circle 520px at ${BOMB_X}px ${BOMB_Y}px, rgba(255,42,42,0.55) 0%, rgba(200,20,20,0.24) 38%, rgba(120,0,0,0) 72%)`,
        }}
      />
      <AbsoluteFill
        style={{
          mixBlendMode: 'screen',
          background: `radial-gradient(circle 150px at ${BOMB_X}px ${BOMB_Y}px, rgba(255,120,90,0.75) 0%, rgba(255,42,42,0.35) 40%, rgba(255,42,42,0) 100%)`,
        }}
      />
      {/* Red light falling onto the treeline below the bomb */}
      <AbsoluteFill
        style={{
          mixBlendMode: 'screen',
          background: `radial-gradient(ellipse 620px 220px at ${BOMB_X}px 1290px, rgba(255,42,42,0.22) 0%, rgba(255,42,42,0) 100%)`,
        }}
      />

      {/* Vignette + floor for the headline */}
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(ellipse 78% 62% at 50% 44%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.78) 100%)',
        }}
      />
      <AbsoluteFill
        style={{
          background:
            'linear-gradient(180deg, rgba(1,2,5,0.7) 0%, rgba(1,2,5,0) 14%, rgba(1,2,5,0) 60%, rgba(1,2,5,0.88) 74%, #010205 88%)',
        }}
      />

      {/* Tactical lock brackets on the bomb */}
      <div style={{ position: 'absolute', left: BOMB_X - 70, top: BOMB_Y - 92, width: 140, height: 184 }}>
        {[
          { left: 0, top: 0, borderLeft: true, borderTop: true },
          { right: 0, top: 0, borderRight: true, borderTop: true },
          { left: 0, bottom: 0, borderLeft: true, borderBottom: true },
          { right: 0, bottom: 0, borderRight: true, borderBottom: true },
        ].map(({ borderLeft, borderRight, borderTop, borderBottom, ...pos }, i) => (
          <div
            key={i}
            style={{
              position: 'absolute',
              width: 34,
              height: 34,
              ...pos,
              borderLeft: borderLeft ? `5px solid ${RED}` : undefined,
              borderRight: borderRight ? `5px solid ${RED}` : undefined,
              borderTop: borderTop ? `5px solid ${RED}` : undefined,
              borderBottom: borderBottom ? `5px solid ${RED}` : undefined,
              filter: `drop-shadow(0 0 10px ${RED})`,
            }}
          />
        ))}
      </div>

      {/* Top tag */}
      <div
        style={{
          position: 'absolute',
          top: 104,
          left: 0,
          right: 0,
          textAlign: 'center',
          fontFamily: MONO,
          fontSize: 32,
          fontWeight: 800,
          letterSpacing: 12,
          color: 'rgba(255,255,255,0.78)',
        }}
      >
        NORTH CAROLINA · 1961
      </div>

      {/* Headline block */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: branded ? 190 : 150,
          textAlign: 'center',
          fontFamily: HEAVY,
          fontWeight: 900,
          textTransform: 'uppercase',
        }}
      >
        <div
          style={{
            fontFamily: MONO,
            fontSize: 38,
            fontWeight: 800,
            letterSpacing: 6,
            color: RED,
            textShadow: `0 0 18px rgba(255,42,42,0.7)`,
          }}
        >
          3 OF 4 SAFETIES FAILED
        </div>
        <div
          style={{
            fontSize: 198,
            lineHeight: 0.95,
            letterSpacing: -8,
            whiteSpace: 'nowrap',
            marginTop: 18,
            textShadow: '0 0 40px rgba(255,42,42,0.55), 0 0 110px rgba(255,42,42,0.35), 0 10px 30px rgba(0,0,0,0.9)',
          }}
        >
          1&nbsp;Switch
        </div>
        <div
          style={{
            fontSize: 112,
            lineHeight: 1,
            letterSpacing: -4,
            marginTop: 8,
            color: RED,
            textShadow: '0 0 30px rgba(255,42,42,0.6), 0 8px 24px rgba(0,0,0,0.9)',
          }}
        >
          Saved America
        </div>
      </div>

      {branded ? (
        <div
          style={{
            position: 'absolute',
            bottom: 70,
            left: 0,
            right: 0,
            textAlign: 'center',
            fontFamily: MONO,
            fontSize: 24,
            fontWeight: 800,
            letterSpacing: 12,
            color: 'rgba(255,255,255,0.45)',
          }}
        >
          STORYTOLD
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
