import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';

export type TriestePosterThumbProps = {
  branded?: boolean;
};

/**
 * Bespoke Deep-Sea Cinema 9:16 Cover for Bathyscaphe Trieste (1960):
 * Original abyssal-depth composition — stormy Pacific surface dissolving into pitch-black Mariana Trench,
 * left-margin sonar depth ruler, and a massive forged-steel submarine porthole framing the real 1960 NOAA
 * portrait of Don Walsh & Jacques Piccard behind a razor-sharp spiderweb Plexiglas fracture.
 * Zero reused templates, zero callout circles, zero box borders.
 */
export const TriestePosterThumb: React.FC<TriestePosterThumbProps> = ({
  branded = true,
}) => {
  return (
    <AbsoluteFill
      style={{
        background: 'linear-gradient(180deg, #071923 0%, #04121A 34%, #020A10 68%, #010407 100%)',
        overflow: 'hidden',
        color: '#F0FDFA',
      }}
    >
      {/* Top Stormy Pacific Surface Bleed — Real Jan 23, 1960 Launch Photo Dissolving Into Abyss */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 740,
          overflow: 'hidden',
          WebkitMaskImage:
            'linear-gradient(to bottom, rgba(0,0,0,0.48) 0%, rgba(0,0,0,0.34) 48%, rgba(0,0,0,0.08) 80%, transparent 100%)',
          maskImage:
            'linear-gradient(to bottom, rgba(0,0,0,0.48) 0%, rgba(0,0,0,0.34) 48%, rgba(0,0,0,0.08) 80%, transparent 100%)',
        }}
      >
        <Img
          src={staticFile('archival/trieste/trieste-launch-1960.jpg')}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: '50% 42%',
            filter: 'grayscale(1) contrast(1.28) brightness(0.62)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(180deg, rgba(14, 116, 144, 0.28) 0%, rgba(2, 10, 16, 0.72) 100%)',
            mixBlendMode: 'multiply',
          }}
        />
      </div>

      {/* Subtle Abyssal Bioluminescent Teal Aura Behind the Cracked Porthole */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(circle at 50% 54%, rgba(20, 184, 166, 0.22) 0%, rgba(14, 116, 144, 0.10) 32%, rgba(1, 5, 8, 0) 64%)',
        }}
      />

      {/* Left Margin Delicate Sonar Depth Ruler (0 FT -> 35,814 FT) */}
      <svg
        viewBox="0 0 1080 1920"
        width="1080"
        height="1920"
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      >
        <line x1="54" y1="340" x2="54" y2="1620" stroke="rgba(45, 212, 191, 0.22)" strokeWidth="2" />
        {[
          { y: 360, label: '0 FT' },
          { y: 690, label: '12,500' },
          { y: 1090, label: '29,032' },
          { y: 1270, label: '30,000', alert: true },
          { y: 1580, label: '35,814' },
        ].map((tick, idx) => (
          <g key={idx}>
            <line
              x1="44"
              y1={tick.y}
              x2={tick.alert ? '82' : '68'}
              y2={tick.y}
              stroke={tick.alert ? '#F97316' : 'rgba(94, 234, 212, 0.45)'}
              strokeWidth={tick.alert ? '3' : '2'}
            />
            <text
              x="76"
              y={tick.y + 5}
              fill={tick.alert ? '#FDBA74' : 'rgba(153, 246, 228, 0.36)'}
              fontFamily="SF Mono, Menlo, monospace"
              fontSize="14"
              fontWeight={tick.alert ? '800' : '600'}
              letterSpacing="1.5"
            >
              {tick.label}
            </text>
          </g>
        ))}

        {/* Floating Subtle Abyssal Marine Snow */}
        {[
          [160, 480, 2.2],
          [920, 520, 2.8],
          [880, 740, 2.0],
          [190, 1280, 2.5],
          [910, 1340, 2.2],
          [840, 1560, 1.8],
          [240, 1610, 2.0],
          [950, 960, 2.6],
          [130, 880, 1.8],
        ].map(([cx, cy, r], i) => (
          <circle key={i} cx={cx} cy={cy} r={r} fill="#99F6E4" opacity="0.28" />
        ))}
      </svg>

      {/* Top Editorial Header Bar */}
      <div
        style={{
          position: 'absolute',
          top: 92,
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
                color: 'rgba(204, 251, 241, 0.72)',
              }}
            >
              ● STORYTOLD
            </span>
          ) : null}
          <span
            style={{
              fontFamily: 'SF Mono, Menlo, monospace',
              fontSize: 20,
              fontWeight: 700,
              letterSpacing: '0.26em',
              color: 'rgba(153, 246, 228, 0.68)',
            }}
          >
            MARIANA TRENCH • 1960
          </span>
        </div>
        <div
          style={{
            width: '100%',
            height: 1,
            background:
              'linear-gradient(90deg, transparent 0%, rgba(45, 212, 191, 0.34) 24%, rgba(45, 212, 191, 0.34) 76%, transparent 100%)',
          }}
        />
      </div>

      {/* Main Cinema Title Stack Above the Cracked Porthole */}
      <div
        style={{
          position: 'absolute',
          top: 192,
          left: 64,
          right: 64,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontFamily: 'SF Mono, Menlo, monospace',
            fontSize: 23,
            fontWeight: 800,
            letterSpacing: '0.32em',
            color: '#5EEAD4',
            marginBottom: 18,
            textShadow: '0 4px 20px rgba(0,0,0,0.9)',
          }}
        >
          35,814 FEET BENEATH THE PACIFIC
        </div>
        <div
          style={{
            fontFamily: 'Georgia, "Times New Roman", serif',
            fontSize: 122,
            fontWeight: 900,
            lineHeight: 0.94,
            letterSpacing: '0.06em',
            color: '#F8FAFC',
            textShadow: '0 14px 42px rgba(0, 0, 0, 0.96), 0 0 38px rgba(45, 212, 191, 0.22)',
          }}
        >
          SEVEN MILES
        </div>
        <div
          style={{
            fontFamily: 'Georgia, "Times New Roman", serif',
            fontSize: 112,
            fontWeight: 400,
            lineHeight: 1.0,
            letterSpacing: '0.34em',
            paddingLeft: '0.34em',
            marginTop: 10,
            color: '#CCFBF1',
            textShadow: '0 14px 40px rgba(0, 0, 0, 0.96), 0 0 32px rgba(56, 189, 248, 0.24)',
          }}
        >
          DOWN
        </div>
      </div>

      {/* HERO CENTERPIECE: Giant Forged-Steel Submarine Porthole + Real 1960 Crew Portrait + Spiderweb Fracture */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: 1015,
          transform: 'translate(-50%, -50%)',
          width: 740,
          height: 740,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* Outer Brushed Forged Steel Hull Ring + Rivets */}
        <svg
          viewBox="0 0 740 740"
          width="740"
          height="740"
          style={{ position: 'absolute', inset: 0 }}
        >
          <defs>
            <linearGradient id="hullSteel" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="45%" stopColor="#13222F" />
              <stop offset="100%" stopColor="#070E14" />
            </linearGradient>
            <radialGradient id="portholeGlow" cx="50%" cy="50%" r="50%">
              <stop offset="76%" stopColor="rgba(20, 184, 166, 0)" />
              <stop offset="94%" stopColor="rgba(45, 212, 191, 0.26)" />
              <stop offset="100%" stopColor="rgba(20, 184, 166, 0)" />
            </radialGradient>
          </defs>
          <circle cx="370" cy="370" r="365" fill="url(#portholeGlow)" />
          <circle cx="370" cy="370" r="340" fill="url(#hullSteel)" stroke="rgba(94, 234, 212, 0.34)" strokeWidth="3" />
          <circle cx="370" cy="370" r="284" fill="#040A0F" stroke="rgba(148, 163, 184, 0.45)" strokeWidth="4" />
          {Array.from({ length: 12 }, (_, i) => {
            const rad = (i * 30 * Math.PI) / 180;
            const bx = 370 + Math.cos(rad) * 312;
            const by = 370 + Math.sin(rad) * 312;
            return (
              <g key={i}>
                <circle cx={bx} cy={by} r="12" fill="#0F172A" stroke="rgba(148, 163, 184, 0.45)" strokeWidth="2.5" />
                <circle cx={bx - 3} cy={by - 3} r="3.5" fill="rgba(203, 213, 225, 0.38)" />
              </g>
            );
          })}
        </svg>

        {/* Circular Clipped Real 1960 NOAA Portrait of Don Walsh & Jacques Piccard Inside Trieste */}
        <div
          style={{
            position: 'relative',
            width: 544,
            height: 544,
            borderRadius: '50%',
            overflow: 'hidden',
            boxShadow: 'inset 0 0 80px rgba(0, 0, 0, 0.9), 0 0 42px rgba(20, 184, 166, 0.25)',
          }}
        >
          <Img
            src={staticFile('archival/trieste/trieste-piccard-walsh.jpg')}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              objectPosition: '50% 42%',
              transform: 'scale(1.12)',
              filter: 'grayscale(1) contrast(1.26) brightness(0.92)',
            }}
          />
          {/* Deep Sea Cyan-Teal Underwater Tint Wash Inside Viewport */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'radial-gradient(circle at 46% 40%, rgba(45, 212, 191, 0.14) 0%, rgba(6, 36, 48, 0.45) 68%, rgba(2, 8, 14, 0.88) 100%)',
              mixBlendMode: 'multiply',
            }}
          />
          {/* Curved Thick Plexiglas Specular Reflection */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'radial-gradient(ellipse 68% 36% at 34% 18%, rgba(224, 242, 254, 0.22) 0%, rgba(224, 242, 254, 0) 70%)',
            }}
          />

          {/* Razor-Sharp Spiderweb Plexiglas Fracture Across the Thick Viewport Glass */}
          <svg
            viewBox="0 0 544 544"
            width="544"
            height="544"
            style={{ position: 'absolute', inset: 0 }}
          >
            <defs>
              <filter id="crackGlow">
                <feGaussianBlur stdDeviation="3.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            {/* Subtle crimson-amber refractive stress flash at fracture origin */}
            <circle cx="386" cy="216" r="46" fill="rgba(249, 115, 22, 0.26)" />
            <circle cx="386" cy="216" r="14" fill="rgba(254, 240, 138, 0.55)" />

            {/* Deep dark refractive shadow behind glass fracture */}
            <g stroke="rgba(0,0,0,0.75)" strokeWidth="6" fill="none" strokeLinecap="round" transform="translate(2, 3)">
              <path d="M 386 216 L 260 148 L 118 112 M 386 216 L 498 118 M 386 216 L 528 286 M 386 216 L 348 368 L 288 518 M 386 216 L 214 294 L 46 356 M 386 216 L 418 32" />
            </g>

            {/* Primary glowing razor-sharp glass fracture lines */}
            <g filter="url(#crackGlow)" stroke="#F0FDFA" strokeWidth="3.8" fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path d="M 386 216 L 260 148 L 118 112" />
              <path d="M 386 216 L 498 118" />
              <path d="M 386 216 L 528 286" />
              <path d="M 386 216 L 348 368 L 288 518" />
              <path d="M 386 216 L 214 294 L 46 356" />
              <path d="M 386 216 L 418 32" />
            </g>

            {/* Secondary icy-cyan micro-fracture splinters */}
            <g stroke="#99F6E4" strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.88">
              <path d="M 260 148 L 298 62 M 260 148 L 190 218 M 348 368 L 464 398 M 214 294 L 244 416 M 446 164 L 494 214 M 322 182 L 348 258" />
              <path d="M 332 184 Q 390 156 442 198 Q 456 266 400 296 Q 332 308 308 248 Z" stroke="rgba(254, 215, 170, 0.72)" strokeWidth="2.2" />
            </g>
          </svg>
        </div>
      </div>

      {/* Bottom Dramatic Editorial Pull-Quote & Abyssal Credit */}
      <div
        style={{
          position: 'absolute',
          left: 72,
          right: 72,
          bottom: 132,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: 18,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div style={{ width: 72, height: 1, background: 'rgba(249, 115, 22, 0.55)' }} />
          <span
            style={{
              fontFamily: 'SF Mono, Menlo, monospace',
              fontSize: 28,
              fontWeight: 900,
              letterSpacing: '0.16em',
              color: '#F97316',
              textShadow: '0 0 26px rgba(249, 115, 22, 0.55)',
            }}
          >
            30,000 FT • 8 TONS / IN²
          </span>
          <div style={{ width: 72, height: 1, background: 'rgba(249, 115, 22, 0.55)' }} />
        </div>

        <div
          style={{
            fontFamily: 'Georgia, "Times New Roman", serif',
            fontStyle: 'italic',
            fontSize: 42,
            lineHeight: 1.25,
            color: '#F0FDFA',
            textShadow: '0 6px 26px rgba(0, 0, 0, 0.95)',
          }}
        >
          “Then the window cracked like a gunshot.”
        </div>

        <div
          style={{
            marginTop: 6,
            fontFamily: 'SF Mono, Menlo, monospace',
            fontSize: 19,
            fontWeight: 600,
            letterSpacing: '0.28em',
            color: 'rgba(153, 246, 228, 0.52)',
          }}
        >
          BATHYSCAPHE TRIESTE • CHALLENGER DEEP
        </div>
      </div>
    </AbsoluteFill>
  );
};
