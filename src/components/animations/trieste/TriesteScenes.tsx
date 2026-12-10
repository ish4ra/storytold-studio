import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { getSafeLayout, useStoryTheme } from '../../../theme';

const MARINE_SNOW = Array.from({ length: 42 }, (_, i) => ({
  x: (i * 89 + 47) % 1000,
  y: (i * 137 + 23) % 1000,
  r: 1.6 + (i % 4) * 1.1,
  speed: 0.7 + (i % 5) * 0.35,
  alpha: 0.22 + (i % 4) * 0.14,
}));

const PRESSURE_ARROWS = [
  { angle: 0 },
  { angle: 30 },
  { angle: 60 },
  { angle: 90 },
  { angle: 120 },
  { angle: 150 },
  { angle: 180 },
  { angle: 210 },
  { angle: 240 },
  { angle: 270 },
  { angle: 300 },
  { angle: 330 },
];

/**
 * Scene 2: Vertical Ocean Depth Scale — Plunging Past Titanic & Inverted Mount Everest to 35,814 FT
 * Designed with bright high-contrast sonar teal/cyan/amber graphics for instant mobile readability.
 */
export const TriesteTrenchScaleAnim: React.FC<{ sceneFrames: number }> = ({ sceneFrames }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();

  const p = interpolate(frame, [0, Math.max(sceneFrames, 1)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const depthFt = Math.round(
    interpolate(p, [0.02, 0.92], [1200, 35814], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    })
  );
  const psi = Math.round(depthFt * 0.445);

  // Bathyscaphe descends smoothly down the trench axis from y=175 to y=855
  const subY = interpolate(p, [0.02, 0.92], [175, 855], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const subDriftX = Math.sin(frame * 0.08) * 6;

  // Depth-zone gradient shifts from sunlit teal-blue into deep abyssal cyan-black
  const surfaceGlow = interpolate(p, [0, 0.65], [0.55, 0.08], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const everestHighlight = interpolate(p, [0.58, 0.72], [0.45, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const bottomHighlight = interpolate(p, [0.8, 0.94], [0.35, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        background: `linear-gradient(180deg, rgba(14, 116, 144, ${surfaceGlow}) 0%, #06212E 28%, #031118 68%, #02080C 100%)`,
      }}
    >
      <svg viewBox="0 0 1000 1000" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id="everestGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0.06" />
          </linearGradient>
          <linearGradient id="trenchWall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0E3444" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#041219" stopOpacity="0.98" />
          </linearGradient>
          <radialGradient id="subLamp" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#14B8A6" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Drifting deep-sea particles scrolling upward as camera plunges */}
        {MARINE_SNOW.map((d, i) => {
          const y = ((d.y - frame * (2.6 + d.speed * 1.4)) % 1000 + 1000) % 1000;
          return <circle key={i} cx={d.x} cy={y} r={d.r} fill="#99F6E4" opacity={d.alpha} />;
        })}

        {/* Ocean Surface Wave Line */}
        <path
          d="M 0 135 Q 250 118 500 135 T 1000 135 L 1000 0 L 0 0 Z"
          fill="#0C4A6E"
          opacity="0.32"
        />
        <line x1="0" y1="135" x2="1000" y2="135" stroke="#38BDF8" strokeWidth="3" opacity="0.7" />

        {/* Steep V-shaped Mariana Trench Walls */}
        <path
          d="M 0 210 L 145 270 L 210 520 L 285 780 L 345 910 L 0 960 Z"
          fill="url(#trenchWall)"
          stroke="#14B8A6"
          strokeWidth="2.5"
          opacity="0.88"
        />
        <path
          d="M 1000 210 L 855 270 L 790 520 L 715 780 L 655 910 L 1000 960 Z"
          fill="url(#trenchWall)"
          stroke="#14B8A6"
          strokeWidth="2.5"
          opacity="0.88"
        />

        {/* Inverted Mount Everest Silhouette (29,032 FT hanging from surface!) */}
        <g opacity={everestHighlight}>
          <polygon
            points="210,135 455,135 332,720"
            fill="url(#everestGrad)"
            stroke="#38BDF8"
            strokeWidth="3"
            strokeDasharray="10 6"
          />
          {/* Snow-cap tip flipped upside down at 29,032 FT */}
          <polygon points="308,615 356,615 332,720" fill="#E0F2FE" opacity="0.55" />
          <line x1="250" y1="720" x2="770" y2="720" stroke="#38BDF8" strokeWidth="2.5" strokeDasharray="8 8" />
          <rect x="530" y="688" width="320" height="44" rx="8" fill="#082F49" stroke="#38BDF8" strokeWidth="2" />
          <text
            x="690"
            y="717"
            textAnchor="middle"
            fill="#E0F2FE"
            fontFamily="SF Mono, Menlo, monospace"
            fontSize="21"
            fontWeight="900"
          >
            MT. EVEREST • 29,032 FT
          </text>
        </g>

        {/* Titanic Reference Marker (12,500 FT) */}
        <g opacity="0.82">
          <line x1="230" y1="385" x2="770" y2="385" stroke="#5EEAD4" strokeWidth="2" strokeDasharray="6 8" opacity="0.6" />
          <rect x="550" y="354" width="285" height="40" rx="8" fill="rgba(7, 24, 32, 0.9)" stroke="#14B8A6" strokeWidth="1.8" />
          <text
            x="692"
            y="381"
            textAnchor="middle"
            fill="#99F6E4"
            fontFamily="SF Mono, Menlo, monospace"
            fontSize="20"
            fontWeight="800"
          >
            TITANIC • 12,500 FT
          </text>
        </g>

        {/* Challenger Deep Bottom Marker (35,814 FT — 6,782 FT DEEPER than Everest!) */}
        <g opacity={bottomHighlight}>
          <line x1="290" y1="885" x2="710" y2="885" stroke="#F97316" strokeWidth="4" />
          <rect x="275" y="898" width="450" height="50" rx="10" fill="rgba(124, 45, 18, 0.92)" stroke="#FDBA74" strokeWidth="2.5" />
          <text
            x="500"
            y="931"
            textAnchor="middle"
            fill="#FEF08A"
            fontFamily="SF Mono, Menlo, monospace"
            fontSize="23"
            fontWeight="900"
          >
            CHALLENGER DEEP • 35,814 FT
          </text>
        </g>

        {/* Vertical Descent Track Line */}
        <line x1="500" y1="140" x2="500" y2={subY} stroke="#14B8A6" strokeWidth="4" strokeDasharray="10 8" opacity="0.7" />

        {/* Bathyscaphe Trieste Miniature Vessel (Float + Tiny 2-Meter Steel Sphere Beneath) */}
        <g transform={`translate(${500 + subDriftX}, ${subY})`}>
          <circle cx="0" cy="24" r="76" fill="url(#subLamp)" />
          {/* Gasoline Buoyancy Float */}
          <rect x="-52" y="-22" width="104" height="24" rx="12" fill="#E2E8F0" stroke="#14B8A6" strokeWidth="2.5" />
          {/* Conning Tower */}
          <rect x="-12" y="-36" width="24" height="16" rx="4" fill="#CBD5E1" stroke="#38BDF8" strokeWidth="2" />
          {/* Tiny 2-Meter Steel Crew Sphere */}
          <circle cx="0" cy="14" r="14" fill="#0F172A" stroke="#FACC15" strokeWidth="3.5" />
          <circle cx="6" cy="14" r="4" fill="#FEF08A" />
        </g>
      </svg>

      {/* Top Bright Telemetry HUD */}
      <div
        style={{
          position: 'absolute',
          left: layout.padX,
          right: layout.padX,
          top: layout.isVertical ? 148 : 96,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 14,
        }}
      >
        <div
          style={{
            padding: '14px 18px',
            borderRadius: 12,
            background: 'rgba(6, 26, 36, 0.9)',
            border: '2px solid rgba(20, 184, 166, 0.7)',
            boxShadow: '0 10px 28px rgba(0,0,0,0.6)',
          }}
        >
          <div style={{ fontFamily: theme.fontMono, fontSize: 15, fontWeight: 700, color: '#99F6E4' }}>
            LIVE DEPTH • MARIANA TRENCH
          </div>
          <div style={{ fontFamily: theme.fontMono, fontSize: 30, fontWeight: 900, color: '#F0FDFA', marginTop: 2 }}>
            {depthFt.toLocaleString('en-US')} FT
          </div>
        </div>
        <div
          style={{
            padding: '14px 18px',
            borderRadius: 12,
            background: psi > 12000 ? 'rgba(124, 45, 18, 0.85)' : 'rgba(6, 26, 36, 0.9)',
            border: `2px solid ${psi > 12000 ? '#F97316' : 'rgba(56, 189, 248, 0.65)'}`,
            boxShadow: '0 10px 28px rgba(0,0,0,0.6)',
          }}
        >
          <div style={{ fontFamily: theme.fontMono, fontSize: 15, fontWeight: 700, color: '#FED7AA' }}>
            HULL PRESSURE
          </div>
          <div style={{ fontFamily: theme.fontMono, fontSize: 30, fontWeight: 900, color: '#FEF08A', marginTop: 2 }}>
            {psi.toLocaleString('en-US')} PSI
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/**
 * Scene 4: 30,000 FT Climax — Conical Plexiglas Viewport Fractures Under 8 Tons Per Square Inch
 */
export const TriesteWindowCrackAnim: React.FC<{ sceneFrames: number }> = ({ sceneFrames }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();

  const crackFrame = Math.floor(sceneFrames * 0.265);
  const cracked = frame >= crackFrame;
  const postCrack = Math.max(0, frame - crackFrame);

  // Sharp rifle-shot impact shake & flash right on crackFrame
  const shakeX = cracked && postCrack < 34 ? Math.sin(postCrack * 4.8) * (1 - postCrack / 34) * 24 : 0;
  const shakeY = cracked && postCrack < 34 ? Math.cos(postCrack * 3.9) * (1 - postCrack / 34) * 18 : 0;
  const flashAlpha = cracked ? interpolate(postCrack, [0, 3, 12], [0.85, 0.38, 0], { extrapolateRight: 'clamp' }) : 0;

  const crackReveal = cracked
    ? interpolate(postCrack, [0, 10], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
    : 0;

  const sealBadgeEnter = spring({
    frame: Math.max(0, postCrack - 28),
    fps,
    config: { damping: 14, stiffness: 200, mass: 0.6 },
  });

  const pressurePulse = 1 + 0.08 * Math.sin(frame * 0.26);

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 50% 48%, ${cracked ? '#2C1214' : '#092B38'} 0%, #02080C 78%)`,
      }}
    >
      <svg
        viewBox="0 0 1000 1000"
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid meet"
        style={{ transform: `translate(${shakeX}px, ${shakeY}px)` }}
      >
        <defs>
          <radialGradient id="viewportGlass" cx="45%" cy="42%" r="58%">
            <stop offset="0%" stopColor={cracked ? '#67E8F9' : '#38BDF8'} stopOpacity="0.45" />
            <stop offset="65%" stopColor="#0C4A6E" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#041521" stopOpacity="0.98" />
          </radialGradient>
          <linearGradient id="steelBezel" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#475569" />
            <stop offset="50%" stopColor="#1E293B" />
            <stop offset="100%" stopColor="#0F172A" />
          </linearGradient>
        </defs>

        {/* Crushing 16,000 PSI Pressure Arrows Converging Inward on the Steel Sphere */}
        {PRESSURE_ARROWS.map(({ angle }, idx) => {
          const rad = (angle * Math.PI) / 180;
          const distOuter = 435 - (cracked ? 16 : 0) * Math.sin(frame * 0.22 + idx);
          const distInner = 338;
          const x1 = 500 + Math.cos(rad) * distOuter;
          const y1 = 510 + Math.sin(rad) * distOuter;
          const x2 = 500 + Math.cos(rad) * distInner;
          const y2 = 510 + Math.sin(rad) * distInner;
          const color = cracked ? '#F97316' : '#38BDF8';
          return (
            <g key={idx} opacity={cracked ? 0.92 : 0.62}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth="6" strokeLinecap="round" />
              <circle cx={x2} cy={y2} r={5 * pressurePulse} fill={cracked ? '#FEF08A' : '#BAE6FD'} />
            </g>
          );
        })}

        {/* 5-Inch Thick Krupp Forged Steel Pressure Sphere Frame */}
        <circle cx="500" cy="510" r="308" fill="url(#steelBezel)" stroke={cracked ? '#EF4444' : '#14B8A6'} strokeWidth="8" />
        {/* Heavy Perimeter Steel Bolts */}
        {Array.from({ length: 16 }, (_, i) => {
          const a = (i * 22.5 * Math.PI) / 180;
          return (
            <circle
              key={i}
              cx={500 + Math.cos(a) * 268}
              cy={510 + Math.sin(a) * 268}
              r="11"
              fill="#64748B"
              stroke="#0F172A"
              strokeWidth="3"
            />
          );
        })}

        {/* Conical Plexiglas Viewport Window */}
        <circle cx="500" cy="510" r="222" fill="#0B1320" stroke="#94A3B8" strokeWidth="6" />
        <circle cx="500" cy="510" r="196" fill="url(#viewportGlass)" stroke="#7DD3FC" strokeWidth="3" />

        {/* Subtle Underwater Sonar Light Glint Inside Viewport */}
        <ellipse cx="445" cy="445" rx="68" ry="26" transform="rotate(-32 445 445)" fill="#E0F2FE" opacity="0.22" />

        {/* Violent Spiderweb Fracture Across Outer Plexiglas Pane */}
        {cracked ? (
          <g opacity={crackReveal} strokeLinecap="round" strokeLinejoin="round">
            {/* Outer glowing impact halo */}
            <circle cx="535" cy="485" r="26" fill="#EF4444" opacity="0.35" />
            {/* Main primary fracture lines */}
            <path
              d="M 535 485 L 430 410 L 352 382 M 535 485 L 642 390 L 686 364 M 535 485 L 670 545 L 694 568 M 535 485 L 490 618 L 458 696 M 535 485 L 385 556 L 315 588 M 535 485 L 555 322"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="6"
            />
            <path
              d="M 535 485 L 430 410 L 352 382 M 535 485 L 642 390 L 686 364 M 535 485 L 670 545 L 694 568 M 535 485 L 490 618 L 458 696 M 535 485 L 385 556 L 315 588 M 535 485 L 555 322"
              fill="none"
              stroke="#FCA5A5"
              strokeWidth="2.5"
            />
            {/* Secondary spiderweb branches */}
            <path
              d="M 430 410 L 456 346 M 430 410 L 368 470 M 642 390 L 605 462 M 490 618 L 578 634 M 385 556 L 418 640 M 598 512 L 626 604"
              fill="none"
              stroke="#E0F2FE"
              strokeWidth="3.2"
              opacity="0.92"
            />
            {/* Concentric stress ring fracture */}
            <path
              d="M 465 440 Q 535 415 595 450 Q 618 520 568 566 Q 492 586 452 530 Z"
              fill="none"
              stroke="#FEF08A"
              strokeWidth="2.8"
              opacity="0.78"
            />
          </g>
        ) : null}

        {/* Bottom Viewport Label */}
        <text
          x="500"
          y="870"
          textAnchor="middle"
          fill={cracked ? '#FCA5A5' : '#99F6E4'}
          fontFamily="SF Mono, Menlo, monospace"
          fontSize="26"
          fontWeight="900"
          letterSpacing="3"
        >
          {cracked ? '⚠ OUTER PLEXIGLAS PANE FRACTURED' : 'CONICAL PLEXIGLAS VIEWPORT • 30,000 FT'}
        </text>
      </svg>

      {/* Top Crisis Alert HUD */}
      <div
        style={{
          position: 'absolute',
          left: layout.padX,
          right: layout.padX,
          top: layout.isVertical ? 148 : 96,
          display: 'flex',
          justifyContent: 'space-between',
          gap: 14,
        }}
      >
        <div
          style={{
            flex: 1,
            padding: '14px 18px',
            borderRadius: 12,
            background: cracked ? 'rgba(153, 27, 27, 0.9)' : 'rgba(6, 26, 36, 0.88)',
            border: `2px solid ${cracked ? '#FCA5A5' : '#14B8A6'}`,
            boxShadow: cracked ? '0 0 32px rgba(239,68,68,0.65)' : '0 10px 26px rgba(0,0,0,0.55)',
          }}
        >
          <div style={{ fontFamily: theme.fontMono, fontSize: 15, fontWeight: 800, color: '#FECACA' }}>
            {cracked ? '● HULL ALERT • 30,000 FT' : 'DEPTH • DESCENT'}
          </div>
          <div style={{ fontFamily: theme.fontMono, fontSize: 28, fontWeight: 900, color: '#FFFFFF', marginTop: 2 }}>
            8 TONS / SQ INCH
          </div>
        </div>
      </div>

      {/* Physics Survival Callout: Pressure Wedged Conical Window Tighter */}
      {cracked && sealBadgeEnter > 0.05 ? (
        <div
          style={{
            position: 'absolute',
            left: layout.padX,
            right: layout.padX,
            bottom: layout.isVertical ? 360 : 190,
            display: 'flex',
            justifyContent: 'center',
            opacity: sealBadgeEnter,
            transform: `scale(${interpolate(sealBadgeEnter, [0, 1], [0.85, 1])})`,
          }}
        >
          <div
            style={{
              padding: '12px 24px',
              borderRadius: 12,
              background: 'rgba(6, 28, 38, 0.94)',
              border: '2px solid #2DD4BF',
              fontFamily: theme.fontMono,
              fontSize: 22,
              fontWeight: 900,
              color: '#99F6E4',
              letterSpacing: '0.06em',
              boxShadow: '0 14px 36px rgba(0,0,0,0.85)',
            }}
          >
            INNER CONICAL SEAL HELD — NO IMPLOSION
          </div>
        </div>
      ) : null}

      {flashAlpha > 0 ? (
        <AbsoluteFill style={{ backgroundColor: '#FFFFFF', opacity: flashAlpha, pointerEvents: 'none' }} />
      ) : null}
    </AbsoluteFill>
  );
};

/**
 * Scene 5: Touchdown at 35,814 FT Challenger Deep — Twin Floodlights & Living Creature in the Abyss
 */
export const TriesteSeabedGlowAnim: React.FC<{ sceneFrames: number }> = ({ sceneFrames }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();

  const p = interpolate(frame, [0, Math.max(sceneFrames, 1)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Vessel settles softly onto the seabed silt
  const vesselY = interpolate(p, [0, 0.35], [290, 445], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const siltOpacity = interpolate(p, [0.24, 0.48, 0.85], [0, 0.65, 0.32], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Mysterious pale deep-sea creature glides through the floodlight beam!
  const creatureX = interpolate(p, [0.32, 0.96], [230, 815], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const creatureY = 720 + Math.sin(frame * 0.16) * 18;
  const creatureAlpha = interpolate(p, [0.32, 0.46, 0.9, 1], [0, 1, 1, 0.6], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const lampFlicker = 0.88 + 0.12 * Math.sin(frame * 0.35);

  return (
    <AbsoluteFill
      style={{
        background: 'radial-gradient(circle at 50% 62%, #082732 0%, #030C11 65%, #010508 100%)',
      }}
    >
      <svg viewBox="0 0 1000 1000" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id="floodBeam" x1="0" y1="0" x2="0.4" y2="1">
            <stop offset="0%" stopColor="#FEF08A" stopOpacity={0.55 * lampFlicker} />
            <stop offset="55%" stopColor="#2DD4BF" stopOpacity={0.22 * lampFlicker} />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="seabedGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1E293B" />
            <stop offset="100%" stopColor="#090D12" />
          </linearGradient>
        </defs>

        {/* Floating Abyssal Particles */}
        {MARINE_SNOW.map((d, i) => {
          const x = (d.x + Math.sin(frame * 0.03 + i) * 18 + 1000) % 1000;
          const y = (d.y + frame * 0.35) % 900;
          return <circle key={i} cx={x} cy={y} r={d.r} fill="#CCFBF1" opacity={d.alpha * 0.85} />;
        })}

        {/* Challenger Deep Ocean Floor ("Snuff-colored" diatomaceous ooze) */}
        <path
          d="M 0 785 Q 240 755 500 778 T 1000 765 L 1000 1000 L 0 1000 Z"
          fill="url(#seabedGrad)"
          stroke="#14B8A6"
          strokeWidth="2.5"
          opacity="0.95"
        />

        {/* Kicked-Up Silt Cloud on Touchdown */}
        <g opacity={siltOpacity}>
          <ellipse cx="470" cy="778" rx={140 + p * 85} ry={34 + p * 18} fill="#94A3B8" opacity="0.28" />
          <ellipse cx="560" cy="766" rx={110 + p * 70} ry={28 + p * 14} fill="#CBD5E1" opacity="0.22" />
        </g>

        {/* Bathyscaphe Trieste Settling Above the Seabed + Twin Floodlights */}
        <g transform={`translate(455, ${vesselY})`}>
          {/* Twin Mercury-Vapor Floodlight Cones Piercing Pitch-Black Water */}
          <polygon points="48,78 -135,345 190,345" fill="url(#floodBeam)" />
          <polygon points="72,78 95,345 415,345" fill="url(#floodBeam)" />

          {/* Main 50-Foot White Gasoline Float Hull */}
          <rect x="-185" y="-56" width="370" height="84" rx="42" fill="#E2E8F0" stroke="#38BDF8" strokeWidth="3.5" />
          <line x1="-140" y1="-14" x2="140" y2="-14" stroke="#64748B" strokeWidth="2.5" opacity="0.65" />
          <text
            x="0"
            y="-4"
            textAnchor="middle"
            fill="#0F172A"
            fontFamily="SF Mono, Menlo, monospace"
            fontSize="24"
            fontWeight="900"
            letterSpacing="6"
          >
            TRIESTE • USN
          </text>
          {/* Conning Tower */}
          <rect x="-32" y="-102" width="64" height="48" rx="8" fill="#CBD5E1" stroke="#14B8A6" strokeWidth="3" />

          {/* Suspended 2-Meter Steel Crew Sphere Underneath */}
          <circle cx="25" cy="64" r="46" fill="#0F172A" stroke="#2DD4BF" strokeWidth="5" />
          {/* Glowing Cracked Viewport */}
          <circle cx="52" cy="66" r="15" fill="#FEF08A" stroke="#F97316" strokeWidth="3" />
          <path d="M 46 60 L 58 72 M 57 59 L 47 71" stroke="#DC2626" strokeWidth="2.2" />
        </g>

        {/* Pale Deep-Sea Creature Gliding Through the Floodlight Cone */}
        <g transform={`translate(${creatureX}, ${creatureY})`} opacity={creatureAlpha}>
          <ellipse cx="0" cy="0" rx="54" ry="16" fill="#E0F2FE" opacity="0.88" />
          <path
            d={`M -52 0 Q -76 ${Math.sin(frame * 0.45) * 14} -96 ${Math.cos(frame * 0.45) * 10} L -72 0 Z`}
            fill="#99F6E4"
            opacity="0.85"
          />
          <circle cx="34" cy="-4" r="3.5" fill="#0F172A" />
          {/* Sonar target bracket around living creature */}
          <rect
            x="-106"
            y="-34"
            width="172"
            height="68"
            rx="10"
            fill="none"
            stroke="#FACC15"
            strokeWidth="2.5"
            strokeDasharray="10 6"
          />
          <text
            x="-20"
            y="-46"
            textAnchor="middle"
            fill="#FEF08A"
            fontFamily="SF Mono, Menlo, monospace"
            fontSize="19"
            fontWeight="900"
          >
            LIVING CREATURE SPOTTED
          </text>
        </g>
      </svg>

      {/* Top Record-Depth Milestone HUD */}
      <div
        style={{
          position: 'absolute',
          left: layout.padX,
          right: layout.padX,
          top: layout.isVertical ? 148 : 96,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 14,
        }}
      >
        <div
          style={{
            padding: '14px 18px',
            borderRadius: 12,
            background: 'rgba(6, 26, 36, 0.9)',
            border: '2px solid #2DD4BF',
          }}
        >
          <div style={{ fontFamily: theme.fontMono, fontSize: 15, fontWeight: 700, color: '#99F6E4' }}>
            1:06 PM • TOUCHDOWN
          </div>
          <div style={{ fontFamily: theme.fontMono, fontSize: 28, fontWeight: 900, color: '#F0FDFA', marginTop: 2 }}>
            35,814 FT DEEP
          </div>
        </div>
        <div
          style={{
            padding: '14px 18px',
            borderRadius: 12,
            background: 'rgba(6, 26, 36, 0.9)',
            border: '2px solid rgba(56, 189, 248, 0.65)',
          }}
        >
          <div style={{ fontFamily: theme.fontMono, fontSize: 15, fontWeight: 700, color: '#BAE6FD' }}>
            CABIN TEMP • STAY
          </div>
          <div style={{ fontFamily: theme.fontMono, fontSize: 28, fontWeight: 900, color: '#FEF08A', marginTop: 2 }}>
            45°F • 20 MIN
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
