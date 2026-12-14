import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { FilmGrain, TAURED, useTauredFonts, Vignette } from './tauredShared';

export type TauredPosterThumbProps = { branded: boolean };

/**
 * 9:16 cover for "The Man from Taured": the traveller holds the passport of a country no atlas shows.
 * One focal point (the gold TAURED foil beside his half-lit face), one line of copy in the dark headroom.
 */
export const TauredPosterThumb: React.FC<TauredPosterThumbProps> = ({ branded }) => {
  useTauredFonts();
  return (
    <AbsoluteFill style={{ backgroundColor: TAURED.ink }}>
      <Img
        src={staticFile('taured/stills/12-thumb-plate.jpg')}
        style={{
          position: 'absolute',
          left: -12,
          top: 96,
          width: 1104,
          height: 1952,
          objectFit: 'cover',
          filter: 'contrast(1.07) saturate(0.95) brightness(1.03)',
        }}
      />
      {/* keep the headroom truly black so type sits on clean negative space */}
      <AbsoluteFill
        style={{ background: 'linear-gradient(180deg, rgba(5,6,8,1) 0%, rgba(5,6,8,0.92) 18%, rgba(5,6,8,0) 31%)' }}
      />
      <Vignette strength={0.5} />
      <FilmGrain opacity={0.1} seedOffset={3} />

      <div style={{ position: 'absolute', top: 128, left: 0, right: 0, textAlign: 'center' }}>
        <div
          style={{
            fontFamily: TAURED.mono,
            fontSize: 26,
            letterSpacing: '0.26em',
            paddingLeft: '0.26em',
            color: 'rgba(210,176,106,0.9)',
          }}
        >
          HANEDA AIRPORT · TOKYO · 1954
        </div>
        <div
          style={{
            marginTop: 26,
            fontFamily: TAURED.serif,
            fontWeight: 500,
            fontSize: 104,
            lineHeight: 1.0,
            color: TAURED.cream,
            letterSpacing: '-0.005em',
            textShadow: '0 4px 30px rgba(0,0,0,0.9)',
          }}
        >
          His country
          <br />
          <span style={{ fontFamily: TAURED.serifItalic, fontStyle: 'italic', fontWeight: 500 }}>never existed.</span>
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
            fontFamily: TAURED.serif,
            color: 'rgba(239,230,210,0.78)',
            textShadow: '0 2px 14px rgba(0,0,0,0.95)',
          }}
        >
          <span style={{ fontWeight: 600, fontSize: 24, letterSpacing: '0.42em', color: 'rgba(210,176,106,0.85)' }}>
            STORYTOLD
          </span>
          <span style={{ fontSize: 24, margin: '0 16px', opacity: 0.6 }}>—</span>
          <span style={{ fontFamily: TAURED.serifItalic, fontStyle: 'italic', fontSize: 30 }}>Stories beyond the ordinary.</span>
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
