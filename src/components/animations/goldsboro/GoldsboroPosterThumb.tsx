import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';

export type GoldsboroPosterThumbProps = {
  branded?: boolean;
};

const RED = '#EF4444';
const HEAVY = '"Arial Black", "Helvetica Neue", Impact, "Liberation Sans", Arial, sans-serif';
const MONO = '"SF Mono", Menlo, "DejaVu Sans Mono", monospace';

/**
 * Bespoke 9:16 cover for "The Day America Almost Nuked Itself (Goldsboro, 1961)".
 * Hero: original Blender key art (scene02, f250) — a Mark 39 swaying under its ring-slot parachute in front of
 * the moon, falling toward a misty pine treeline. A crimson target ring locks onto the bomb; the real Sandia
 * MC-772 arm/safe switch photo sits on the dark farm field as the "one switch" proof card.
 */
export const GoldsboroPosterThumb: React.FC<GoldsboroPosterThumbProps> = ({ branded = true }) => {
  return (
    <AbsoluteFill style={{ backgroundColor: '#03060B', overflow: 'hidden', color: '#F8FAFC' }}>
      {/* Hero key art — pushed in so the chute + bomb own the centre of the frame */}
      <Img
        src={staticFile('blender/goldsboro1961/keyart/chute.png')}
        style={{
          position: 'absolute',
          width: 1080,
          height: 1920,
          objectFit: 'cover',
          transform: 'translate(70px, 150px) scale(1.32)',
          transformOrigin: '50% 30%',
          filter: 'contrast(1.12) saturate(0.9) brightness(0.92)',
        }}
      />

      {/* Cold top shade for the headline + deep floor for the proof card */}
      <AbsoluteFill
        style={{
          background:
            'linear-gradient(180deg, rgba(2,5,10,0.92) 0%, rgba(2,5,10,0.62) 20%, rgba(2,5,10,0.0) 38%, rgba(2,5,10,0.0) 62%, rgba(2,5,10,0.7) 76%, rgba(2,4,8,0.97) 100%)',
        }}
      />
      {/* Faint crimson bleed from below — danger rising from the field */}
      <AbsoluteFill
        style={{
          background: 'radial-gradient(ellipse 85% 32% at 50% 100%, rgba(239,68,68,0.22) 0%, rgba(239,68,68,0) 70%)',
        }}
      />

      {/* Date pill */}
      <div
        style={{
          position: 'absolute',
          top: 92,
          left: 0,
          right: 0,
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        <div
          style={{
            fontFamily: MONO,
            fontSize: 30,
            fontWeight: 700,
            letterSpacing: 5,
            padding: '12px 26px',
            borderRadius: 999,
            background: 'rgba(239,68,68,0.16)',
            border: `2px solid ${RED}`,
            color: '#FECACA',
          }}
        >
          JAN 24, 1961 • NORTH CAROLINA
        </div>
      </div>

      {/* Headline */}
      <div
        style={{
          position: 'absolute',
          top: 176,
          left: 40,
          right: 40,
          textAlign: 'center',
          fontFamily: HEAVY,
          fontWeight: 900,
          lineHeight: 0.92,
          textTransform: 'uppercase',
        }}
      >
        <div style={{ fontSize: 118, letterSpacing: -2, textShadow: '0 8px 28px rgba(0,0,0,0.85)' }}>
          2 Live H-Bombs
        </div>
        <div
          style={{
            fontSize: 104,
            letterSpacing: -2,
            color: RED,
            marginTop: 10,
            textShadow: '0 0 34px rgba(239,68,68,0.55), 0 8px 26px rgba(0,0,0,0.9)',
          }}
        >
          Fell on America
        </div>
      </div>

      {/* Target ring locked onto the falling bomb */}
      <div style={{ position: 'absolute', left: 502, top: 1056, width: 150, height: 150 }}>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            border: `5px solid ${RED}`,
            boxShadow: `0 0 26px rgba(239,68,68,0.75), inset 0 0 18px rgba(239,68,68,0.4)`,
          }}
        />
        {[0, 90, 180, 270].map((deg) => (
          <div
            key={deg}
            style={{
              position: 'absolute',
              left: 72,
              top: -22,
              width: 6,
              height: 30,
              background: RED,
              transformOrigin: '3px 97px',
              transform: `rotate(${deg}deg)`,
            }}
          />
        ))}
        <div
          style={{
            position: 'absolute',
            left: 170,
            top: 44,
            whiteSpace: 'nowrap',
            fontFamily: MONO,
            fontWeight: 800,
            fontSize: 30,
            letterSpacing: 2,
            color: '#FFF',
            background: 'rgba(127,29,29,0.92)',
            border: `2px solid ${RED}`,
            padding: '8px 14px',
          }}
        >
          250× HIROSHIMA
        </div>
      </div>

      {/* Proof card: the real MC-772 arm/safe switch */}
      <div
        style={{
          position: 'absolute',
          left: 70,
          bottom: 150,
          width: 300,
          padding: 14,
          background: '#E7E2D6',
          transform: 'rotate(-4deg)',
          boxShadow: '0 24px 60px rgba(0,0,0,0.8)',
        }}
      >
        <Img
          src={staticFile('archival/goldsboro1961/arm-safe-switch.jpg')}
          style={{ width: '100%', display: 'block', filter: 'contrast(1.08)' }}
        />
        <div
          style={{
            fontFamily: MONO,
            fontSize: 19,
            fontWeight: 700,
            color: '#1F2937',
            marginTop: 10,
            letterSpacing: 1,
          }}
        >
          REAL ARM/SAFE SWITCH
        </div>
      </div>

      {/* Payoff copy beside the card */}
      <div
        style={{
          position: 'absolute',
          left: 410,
          right: 50,
          bottom: 232,
          fontFamily: HEAVY,
          fontWeight: 900,
          textTransform: 'uppercase',
          lineHeight: 1.0,
        }}
      >
        <div style={{ fontFamily: MONO, fontSize: 30, fontWeight: 800, color: '#FCA5A5', letterSpacing: 2 }}>
          3 OF 4 SAFETIES FAILED
        </div>
        <div style={{ fontSize: 70, marginTop: 14, letterSpacing: -1 }}>
          1 switch
          <br />
          <span style={{ color: RED }}>saved us</span>
        </div>
      </div>

      {branded ? (
        <div
          style={{
            position: 'absolute',
            bottom: 58,
            left: 0,
            right: 0,
            textAlign: 'center',
            fontFamily: MONO,
            fontSize: 26,
            fontWeight: 800,
            letterSpacing: 10,
            color: 'rgba(248,250,252,0.62)',
          }}
        >
          STORYTOLD
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
