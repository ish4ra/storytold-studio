import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';

export type FischerPosterThumbProps = {
  branded?: boolean;
};

/**
 * Bespoke A24 / Prestige Documentary 9:16 Cover for Bobby Fischer (1972):
 * Full-bleed edge-to-edge Double-Exposure Ghost darkroom portrait (05-archive-a + ghost 03-intense-stare)
 * seamlessly feathered into obsidian black with pure cinema serif typography — zero templates, zero callout circles.
 */
export const FischerPosterThumb: React.FC<FischerPosterThumbProps> = ({
  branded = true,
}) => {
  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#050506',
        overflow: 'hidden',
        color: '#F5F0E6',
      }}
    >
      {/* Subtle warm darkroom atmospheric glow behind the portrait */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse 85% 48% at 52% 48%, rgba(140, 32, 24, 0.24) 0%, rgba(30, 18, 14, 0.12) 48%, rgba(5, 5, 6, 1) 86%)',
        }}
      />

      {/* Full-Bleed Edge-to-Edge Double-Exposure Ghost Portrait (seamlessly melted top & bottom — NO box/border!) */}
      <div
        style={{
          position: 'absolute',
          top: 430,
          left: 0,
          right: 0,
          height: 920,
          overflow: 'hidden',
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.65) 10%, #000 22%, #000 76%, rgba(0,0,0,0.6) 89%, transparent 100%)',
          maskImage:
            'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.65) 10%, #000 22%, #000 76%, rgba(0,0,0,0.6) 89%, transparent 100%)',
        }}
      >
        {/* Base Layer: Fischer Hands-Over-Face + Spassky */}
        <Img
          src={staticFile('archival/fischer/05-archive-a.jpg')}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: '54% 44%',
            filter: 'grayscale(1) contrast(1.36) brightness(0.92) sepia(0.14)',
          }}
        />

        {/* Ghost Double-Exposure Layer: Fischer's Intense Stare Behind Himself */}
        <Img
          src={staticFile('archival/fischer/03-intense-stare.jpg')}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: '50% 30%',
            transform: 'scale(1.06)',
            mixBlendMode: 'screen',
            opacity: 0.50,
            filter: 'grayscale(1) contrast(1.48) brightness(0.90) sepia(0.18)',
          }}
        />

        {/* Warm Crimson-Sepia Darkroom Color Wash + Soft Edge Vignette */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'radial-gradient(ellipse 72% 65% at 54% 46%, rgba(185, 58, 36, 0.14) 0%, rgba(0, 0, 0, 0.58) 100%)',
            mixBlendMode: 'multiply',
          }}
        />
      </div>

      {/* Top Editorial Brand & Dateline Header */}
      <div
        style={{
          position: 'absolute',
          top: 96,
          left: 68,
          right: 68,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 18,
        }}
      >
        <div
          style={{
            width: '100%',
            display: 'flex',
            justifyContent: branded ? 'space-between' : 'center',
            alignItems: 'center',
          }}
        >
          {branded ? (
            <span
              style={{
                fontFamily: 'SF Mono, Menlo, monospace',
                fontSize: 20,
                fontWeight: 700,
                letterSpacing: '0.32em',
                color: 'rgba(245, 240, 230, 0.72)',
              }}
            >
              ● STORYTOLD
            </span>
          ) : null}
          <span
            style={{
              fontFamily: 'SF Mono, Menlo, monospace',
              fontSize: 20,
              fontWeight: 600,
              letterSpacing: '0.28em',
              color: 'rgba(214, 184, 130, 0.84)',
            }}
          >
            REYKJAVIK • 1972
          </span>
        </div>

        {/* Hairline Magazine Rule */}
        <div
          style={{
            width: '100%',
            height: 1,
            background:
              'linear-gradient(90deg, transparent 0%, rgba(245,240,230,0.28) 20%, rgba(245,240,230,0.28) 80%, transparent 100%)',
          }}
        />
      </div>

      {/* Main Cinema Serif Poster Title (upper third, seamlessly over darkroom black) */}
      <div
        style={{
          position: 'absolute',
          top: 192,
          left: 56,
          right: 56,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontFamily: 'SF Mono, Menlo, monospace',
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: '0.38em',
            color: '#C8A97E',
            textTransform: 'uppercase',
            marginBottom: 16,
          }}
        >
          1 MAN VS. AN EMPIRE
        </div>

        <div
          style={{
            fontFamily: 'Baskerville, Didot, Georgia, Times New Roman, serif',
            fontSize: 132,
            fontWeight: 700,
            lineHeight: 0.90,
            letterSpacing: '0.06em',
            color: '#F8F4EC',
            textShadow: '0 14px 48px rgba(0, 0, 0, 0.96)',
          }}
        >
          BOBBY
        </div>
        <div
          style={{
            fontFamily: 'Baskerville, Didot, Georgia, Times New Roman, serif',
            fontSize: 126,
            fontWeight: 400,
            lineHeight: 0.96,
            letterSpacing: '0.14em',
            color: '#EDE5D6',
            marginTop: 4,
            textShadow: '0 14px 48px rgba(0, 0, 0, 0.96)',
          }}
        >
          FISCHER
        </div>
      </div>

      {/* Lower-Third Minimal Chess Signature & Italic Quote (cleanly above Shorts/Reels UI safe zone) */}
      <div
        style={{
          position: 'absolute',
          bottom: 270,
          left: 72,
          right: 72,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: 18,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 22,
          }}
        >
          <div style={{ width: 64, height: 1, backgroundColor: 'rgba(200, 169, 126, 0.55)' }} />
          <span
            style={{
              fontFamily: 'Baskerville, Georgia, serif',
              fontSize: 42,
              fontWeight: 700,
              letterSpacing: '0.12em',
              color: '#D9483B',
              textShadow: '0 0 28px rgba(217, 72, 59, 0.45)',
            }}
          >
            1. c4!!
          </span>
          <div style={{ width: 64, height: 1, backgroundColor: 'rgba(200, 169, 126, 0.55)' }} />
        </div>

        <div
          style={{
            fontFamily: 'Baskerville, Georgia, Times New Roman, serif',
            fontStyle: 'italic',
            fontSize: 38,
            fontWeight: 400,
            letterSpacing: '0.02em',
            color: 'rgba(245, 240, 230, 0.88)',
            textShadow: '0 6px 24px rgba(0,0,0,0.95)',
          }}
        >
          “Even the King stood up and applauded.”
        </div>

        <div
          style={{
            fontFamily: 'SF Mono, Menlo, monospace',
            fontSize: 18,
            letterSpacing: '0.32em',
            color: 'rgba(245, 240, 230, 0.45)',
            marginTop: 6,
          }}
        >
          GAME 6 • WORLD CHESS CHAMPIONSHIP
        </div>
      </div>

      {/* Subtle 35mm Analog Film Grain Across Entire Poster */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage:
            'radial-gradient(rgba(255,255,255,0.08) 1px, transparent 0), radial-gradient(rgba(255,255,255,0.05) 1px, transparent 0)',
          backgroundSize: '5px 5px, 8px 8px',
          opacity: 0.30,
          pointerEvents: 'none',
        }}
      />
    </AbsoluteFill>
  );
};
