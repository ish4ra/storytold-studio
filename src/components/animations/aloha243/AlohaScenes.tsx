import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { getSafeLayout, useStoryTheme } from '../../../theme';

const WIND_STREAKS = Array.from({ length: 38 }, (_, i) => ({
  x: (i * 97 + 31) % 1000,
  y: 260 + ((i * 73) % 440),
  len: 55 + (i % 4) * 35,
  speed: 26 + (i % 5) * 9,
}));

const DEBRIS_SHARDS = Array.from({ length: 18 }, (_, i) => ({
  dx: 90 + (i * 53) % 420,
  dy: -160 - (i * 37) % 240,
  rot: (i * 41) % 360,
  size: 12 + (i % 4) * 8,
}));

/**
 * Scene 2: Hawaiian Islands Short-Hop Radar Route & 89,680 Pressurization Cycles Odometer
 */
export const AlohaRouteCyclesAnim: React.FC<{ sceneFrames: number }> = ({ sceneFrames }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();

  const p = interpolate(frame, [0, Math.max(sceneFrames, 1)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const cycles = Math.round(interpolate(p, [0.05, 0.85], [12000, 89680], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }));
  const planeT = interpolate(p, [0.05, 0.92], [0, 0.56], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const planeX = interpolate(planeT, [0, 1], [760, 210]);
  const planeY = interpolate(planeT, [0, 1], [720, 340]);

  return (
    <AbsoluteFill style={{ background: 'radial-gradient(circle at 50% 45%, #0D1B2A 0%, #04080F 80%)' }}>
      <svg viewBox="0 0 1000 1000" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
        {/* Tactical ocean radar grid rings */}
        {[180, 310, 440].map((r, i) => (
          <circle key={i} cx="500" cy="540" r={r} fill="none" stroke="#1E3A5F" strokeWidth="1.5" strokeDasharray="8 10" opacity="0.55" />
        ))}

        {/* Stylized Hawaiian Islands silhouettes: Big Island (Hilo), Maui (Kahului), Oahu (Honolulu) */}
        <g fill="#0F2937" stroke="#38BDF8" strokeWidth="2.5" opacity="0.9">
          {/* Big Island (Hilo) */}
          <path d="M 730 680 Q 795 660 825 710 Q 815 785 750 795 Q 695 765 730 680 Z" />
          {/* Maui (Kahului) */}
          <path d="M 520 550 Q 595 535 615 580 Q 570 620 515 595 Z" />
          {/* Oahu (Honolulu) */}
          <path d="M 195 315 Q 250 300 275 345 Q 245 385 185 365 Z" />
        </g>

        {/* Planned Flight Path Hilo -> Honolulu */}
        <line x1="760" y1="720" x2="210" y2="340" stroke="#38BDF8" strokeWidth="4" strokeDasharray="12 10" opacity="0.45" />
        <line x1="760" y1="720" x2={planeX} y2={planeY} stroke="#38BDF8" strokeWidth="6" strokeLinecap="round" />

        {/* Island Waypoint Markers */}
        <g fontFamily="SF Mono, Menlo, monospace" fontSize="20" fontWeight="700">
          <circle cx="760" cy="720" r="8" fill="#38BDF8" />
          <text x="760" y="832" textAnchor="middle" fill="#BAE6FD">HILO (DEP)</text>

          <circle cx="562" cy="575" r="8" fill="#F97316" />
          <text x="562" y="646" textAnchor="middle" fill="#FDBA74">MAUI (OGG)</text>

          <circle cx="210" cy="340" r="8" fill="#94A3B8" />
          <text x="210" y="292" textAnchor="middle" fill="#CBD5E1">HONOLULU (HNL)</text>
        </g>

        {/* Moving Aloha 243 Aircraft Blip */}
        <g transform={`translate(${planeX}, ${planeY}) rotate(-55)`}>
          <circle cx="0" cy="0" r={22 + Math.sin(frame * 0.25) * 6} fill="#38BDF8" opacity="0.22" />
          <polygon points="0,-24 18,16 0,8 -18,16" fill="#F8FAFC" stroke="#38BDF8" strokeWidth="2.5" />
        </g>
      </svg>

      {/* Top Flight Cycles Odometer HUD */}
      <div
        style={{
          position: 'absolute',
          left: layout.padX,
          right: layout.padX,
          top: layout.isVertical ? 148 : 102,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 14,
        }}
      >
        <div style={{ padding: '14px 18px', borderRadius: 12, background: theme.bgCard, border: `1px solid ${theme.borderSubtle}` }}>
          <div style={{ fontFamily: theme.fontMono, fontSize: 15, color: theme.textMuted }}>AIRCRAFT • N73711</div>
          <div style={{ fontFamily: theme.fontMono, fontSize: 22, fontWeight: 900, color: '#F8FAFC', marginTop: 4 }}>
            95 ON BOARD • 35 MIN
          </div>
        </div>
        <div style={{ padding: '14px 18px', borderRadius: 12, background: 'rgba(127, 29, 29, 0.55)', border: '1px solid #F97316' }}>
          <div style={{ fontFamily: theme.fontMono, fontSize: 15, color: '#FED7AA' }}>FLIGHT CYCLES</div>
          <div style={{ fontFamily: theme.fontMono, fontSize: 28, fontWeight: 900, color: '#FEF08A', marginTop: 2 }}>
            {cycles.toLocaleString('en-US')}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/**
 * Scene 3: 24,000 FT Explosive Decompression — 18 FT of Boeing 737 Roof Tears Off Into 300 MPH Wind
 */
export const AlohaBlowoutAnim: React.FC<{ sceneFrames: number }> = ({ sceneFrames }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();

  const p = interpolate(frame, [0, Math.max(sceneFrames, 1)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const blastFrame = Math.floor(sceneFrames * 0.24);
  const postBlast = Math.max(0, frame - blastFrame);
  const blown = frame >= blastFrame;

  const flashAlpha = blown ? interpolate(postBlast, [0, 3, 14], [0.9, 0.45, 0], { extrapolateRight: 'clamp' }) : 0;
  const shakeX = blown && postBlast < 36 ? Math.sin(postBlast * 4.2) * (1 - postBlast / 36) * 20 : 0;
  const shakeY = blown && postBlast < 36 ? Math.cos(postBlast * 3.5) * (1 - postBlast / 36) * 16 : 0;

  const roofLiftX = blown ? interpolate(postBlast, [0, 65], [0, 320], { extrapolateRight: 'clamp' }) : 0;
  const roofLiftY = blown ? interpolate(postBlast, [0, 65], [0, -290], { extrapolateRight: 'clamp' }) : 0;
  const roofSpin = blown ? postBlast * 3.8 : 0;

  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 44%, ${blown ? '#2A1215' : '#0C1E30'} 0%, #04070D 80%)` }}>
      <svg
        viewBox="0 0 1000 1000"
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid meet"
        style={{ transform: `translate(${shakeX}px, ${shakeY}px)` }}
      >
        {/* Blasting 300 MPH horizontal wind lines */}
        {WIND_STREAKS.map((w, i) => {
          const wx = (w.x + frame * (blown ? w.speed : w.speed * 0.45)) % 1200 - 100;
          return (
            <line
              key={i}
              x1={wx}
              y1={w.y}
              x2={wx + w.len}
              y2={w.y}
              stroke={blown ? '#93C5FD' : '#38BDF8'}
              strokeWidth={blown ? 2.5 : 1.5}
              opacity={blown ? 0.42 : 0.18}
            />
          );
        })}

        {/* Boeing 737-200 Side Cutaway */}
        <g transform="translate(500, 540)">
          {/* Rear intact fuselage + tail fin */}
          <polygon points="225,-65 360,-230 405,-230 355,-50" fill="#E2E8F0" stroke="#475569" strokeWidth="3" />
          <path d="M 110 -70 L 365 -60 Q 430 -50 430 0 Q 430 50 365 60 L 110 65 Z" fill="#CBD5E1" stroke="#475569" strokeWidth="3.5" />
          {/* Aloha orange/gold fuselage stripe on rear */}
          <rect x="110" y="-12" width="285" height="16" fill="#F97316" opacity="0.9" />

          {/* Lower intact floor/belly structure (nose to mid-cabin) */}
          <path d="M -395 10 Q -365 65 -250 65 L 115 65 L 115 8 L -395 8 Z" fill="#94A3B8" stroke="#475569" strokeWidth="3.5" />

          {/* Nose & Cockpit section */}
          <path d="M -395 10 Q -375 -65 -260 -70 L -190 -70 L -190 12 L -395 12 Z" fill="#E2E8F0" stroke="#475569" strokeWidth="3.5" />
          {/* Cockpit windshield */}
          <polygon points="-355,-26 -305,-54 -282,-54 -300,-22" fill="#0F172A" stroke="#38BDF8" strokeWidth="2" />

          {/* Exposed Forward Cabin Seats (Rows 1–6) visible once roof rips off! */}
          {[-160, -110, -60, -10, 40, 82].map((sx, idx) => (
            <g key={idx} transform={`translate(${sx}, 4)`}>
              <rect x="-12" y="-36" width="20" height="36" rx="4" fill="#1E293B" stroke="#94A3B8" strokeWidth="2" />
              <circle cx="0" cy="-42" r="9" fill="#FDE68A" />
            </g>
          ))}

          {/* 18-FOOT UPPER ROOF SECTION — Tears off and spins away at blastFrame! */}
          <g transform={`translate(${roofLiftX}, ${roofLiftY}) rotate(${roofSpin})`} opacity={blown ? interpolate(postBlast, [0, 70], [1, 0], { extrapolateRight: 'clamp' }) : 1}>
            <path d="M -190 -70 L 110 -70 L 110 8 L -190 8 Z" fill="#F1F5F9" stroke={blown ? '#EF4444' : '#475569'} strokeWidth="4" />
            <rect x="-190" y="-12" width="300" height="16" fill="#F97316" />
            {/* Glowing red fatigue crack right before blowout */}
            {!blown ? (
              <polyline
                points="-140,-58 -80,-55 -10,-62 55,-54 102,-60"
                fill="none"
                stroke="#EF4444"
                strokeWidth="5"
                opacity={0.4 + 0.6 * Math.abs(Math.sin(frame * 0.45))}
              />
            ) : null}
          </g>

          {/* Explosive decompression shockwave & flying aluminum debris */}
          {blown ? (
            <g>
              <circle
                cx="-40"
                cy="-40"
                r={interpolate(postBlast, [0, 26], [10, 260], { extrapolateRight: 'clamp' })}
                fill="none"
                stroke="#F8FAFC"
                strokeWidth="6"
                opacity={interpolate(postBlast, [0, 26], [0.85, 0], { extrapolateRight: 'clamp' })}
              />
              {DEBRIS_SHARDS.map((d, i) => {
                const tShard = Math.min(1, postBlast / 45);
                return (
                  <rect
                    key={i}
                    x={-40 + d.dx * tShard}
                    y={-30 + d.dy * tShard}
                    width={d.size}
                    height={d.size * 0.45}
                    fill="#E2E8F0"
                    transform={`rotate(${d.rot + postBlast * 8}, ${-40 + d.dx * tShard}, ${-30 + d.dy * tShard})`}
                    opacity={1 - tShard}
                  />
                );
              })}
            </g>
          ) : null}

          {/* Wing & Left Engine under wing */}
          <polygon points="-20,40 160,55 130,92 -35,68" fill="#64748B" stroke="#334155" strokeWidth="2.5" />
          <rect x="0" y="64" width="95" height="34" rx="10" fill="#334155" stroke="#94A3B8" strokeWidth="2.5" />
        </g>
      </svg>

      {flashAlpha > 0 ? <AbsoluteFill style={{ backgroundColor: '#FFFFFF', opacity: flashAlpha * 0.65 }} /> : null}

      {/* Top Decompression Telemetry HUD */}
      <div
        style={{
          position: 'absolute',
          left: layout.padX,
          right: layout.padX,
          top: layout.isVertical ? 148 : 102,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 14,
        }}
      >
        <div
          style={{
            padding: '14px 18px',
            borderRadius: 12,
            background: blown ? 'rgba(153, 27, 27, 0.72)' : theme.bgCard,
            border: `1px solid ${blown ? '#EF4444' : theme.borderSubtle}`,
          }}
        >
          <div style={{ fontFamily: theme.fontMono, fontSize: 15, color: blown ? '#FECACA' : theme.textMuted }}>CABIN STRUCTURE</div>
          <div style={{ fontFamily: theme.fontMono, fontSize: 22, fontWeight: 900, color: '#FFFFFF', marginTop: 4 }}>
            {blown ? '18 FT ROOF TORN OFF' : '24,000 FT • CRUISE'}
          </div>
        </div>
        <div style={{ padding: '14px 18px', borderRadius: 12, background: theme.bgCard, border: `1px solid ${blown ? '#38BDF8' : theme.borderSubtle}` }}>
          <div style={{ fontFamily: theme.fontMono, fontSize: 15, color: theme.textMuted }}>CABIN WIND</div>
          <div style={{ fontFamily: theme.fontMono, fontSize: 22, fontWeight: 900, color: blown ? '#7DD3FC' : '#34D399', marginTop: 4 }}>
            {blown ? '300 MPH • -45°C' : 'PRESSURIZED'}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/**
 * Scene 4: Row 5 Tragedy (Clarabelle Lansing) & Pilots Looking Back to See Open Blue Sky
 */
export const AlohaLansingCockpitAnim: React.FC<{ sceneFrames: number }> = ({ sceneFrames }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();

  const p = interpolate(frame, [0, Math.max(sceneFrames, 1)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const cardIn = spring({ frame: Math.max(0, frame - 8), fps, config: { damping: 16, stiffness: 180 } });

  return (
    <AbsoluteFill style={{ background: 'linear-gradient(180deg, #0E2A47 0%, #091526 52%, #05080F 100%)' }}>
      <svg viewBox="0 0 1000 1000" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
        {/* Open blue daytime Hawaiian sky directly above the roofless cabin! */}
        <rect x="80" y="250" width="840" height="270" rx="20" fill="url(#openSkyGrad)" opacity="0.88" />
        <defs>
          <linearGradient id="openSkyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0284C7" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.12" />
          </linearGradient>
        </defs>

        {/* Top-Down Open Cabin Floorplan Schematic (Rows 1-6) */}
        <g transform="translate(500, 580)">
          {/* Exposed cabin floor outline */}
          <rect x="-230" y="-200" width="460" height="430" rx="28" fill="#0F172A" stroke="#38BDF8" strokeWidth="3" strokeDasharray="10 8" />

          {/* Cockpit zone at top (door torn away!) */}
          <path d="M -185 -200 Q 0 -305 185 -200 Z" fill="#1E293B" stroke="#94A3B8" strokeWidth="3" />
          <text x="0" y="-232" textAnchor="middle" fill="#BAE6FD" fontFamily="SF Mono, Menlo, monospace" fontSize="20" fontWeight="800">
            COCKPIT • DOOR GONE
          </text>

          {/* 6 Passenger Rows (left 3 seats + right 3 seats, strapped in!) */}
          {[0, 1, 2, 3, 4, 5].map((row) => {
            const ry = -145 + row * 62;
            const isRow5 = row === 4;
            return (
              <g key={row}>
                {/* Left seats */}
                {[-170, -125, -80].map((sx, si) => (
                  <rect key={`l-${si}`} x={sx} y={ry} width="34" height="36" rx="6" fill="#1E293B" stroke="#34D399" strokeWidth="2" />
                ))}
                {/* Right seats */}
                {[46, 91, 136].map((sx, si) => (
                  <rect key={`r-${si}`} x={sx} y={ry} width="34" height="36" rx="6" fill="#1E293B" stroke="#34D399" strokeWidth="2" />
                ))}
                {/* Row label */}
                <text x="-208" y={ry + 24} textAnchor="end" fill={isRow5 ? '#FCA5A5' : '#64748B'} fontFamily="SF Mono, Menlo, monospace" fontSize="16" fontWeight="700">
                  R{row + 1}
                </text>
              </g>
            );
          })}

          {/* Row 5 Center Aisle Alert Marker — Clarabelle Lansing (Sole Fatality) */}
          <g transform="translate(0, 118)">
            <circle cx="0" cy="0" r={30 + Math.sin(frame * 0.25) * 6} fill="none" stroke="#EF4444" strokeWidth="4" />
            <circle cx="0" cy="0" r="12" fill="#EF4444" />
            <text x="0" y="56" textAnchor="middle" fill="#FCA5A5" fontFamily="SF Mono, Menlo, monospace" fontSize="18" fontWeight="900">
              ROW 5 • C.B. LANSING (LOST)
            </text>
          </g>
        </g>

        {/* Rushing wind across top sky */}
        {WIND_STREAKS.slice(0, 18).map((w, i) => (
          <line
            key={i}
            x1={(w.x + frame * 20) % 1000}
            y1={270 + (i % 6) * 34}
            x2={(w.x + frame * 20) % 1000 + 65}
            y2={270 + (i % 6) * 34}
            stroke="#E0F2FE"
            strokeWidth="2"
            opacity="0.35"
          />
        ))}
      </svg>

      {/* Top Cabin Status HUD */}
      <div
        style={{
          position: 'absolute',
          left: layout.padX,
          right: layout.padX,
          top: layout.isVertical ? 148 : 102,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 14,
          opacity: cardIn,
        }}
      >
        <div style={{ padding: '14px 18px', borderRadius: 12, background: 'rgba(6, 78, 59, 0.65)', border: '1px solid #34D399' }}>
          <div style={{ fontFamily: theme.fontMono, fontSize: 15, color: '#A7F3D0' }}>SEATED & BELTED</div>
          <div style={{ fontFamily: theme.fontMono, fontSize: 24, fontWeight: 900, color: '#FFFFFF', marginTop: 4 }}>
            94 HELD IN SEATS
          </div>
        </div>
        <div style={{ padding: '14px 18px', borderRadius: 12, background: 'rgba(127, 29, 29, 0.65)', border: '1px solid #EF4444' }}>
          <div style={{ fontFamily: theme.fontMono, fontSize: 15, color: '#FECACA' }}>COCKPIT VIEW BACK</div>
          <div style={{ fontFamily: theme.fontMono, fontSize: 22, fontWeight: 900, color: '#7DD3FC', marginTop: 4 }}>
            OPEN BLUE SKY
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/**
 * Scene 5: Drooping Nose Held by Buckled Floor Beams + Left Engine Failure + 13-Min Emergency Dive to Maui
 */
export const AlohaFloorBeamsAnim: React.FC<{ sceneFrames: number }> = ({ sceneFrames }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();

  const p = interpolate(frame, [0, Math.max(sceneFrames, 1)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const altFeet = Math.max(0, Math.round(interpolate(p, [0, 0.92], [24000, 1200], { extrapolateRight: 'clamp' })));
  const engFailed = p > 0.48;
  const noseDroop = interpolate(p, [0, 0.5], [4, 11], { extrapolateRight: 'clamp' });
  const vibY = Math.sin(frame * 1.9) * (engFailed ? 5 : 2.5);

  return (
    <AbsoluteFill style={{ background: 'radial-gradient(circle at 50% 48%, #1C1318 0%, #05080F 80%)' }}>
      <svg viewBox="0 0 1000 1000" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
        {/* Descending glideslope vector lines toward Kahului Runway */}
        <line x1="120" y1="360" x2="880" y2="790" stroke="#38BDF8" strokeWidth="2.5" strokeDasharray="10 10" opacity="0.4" />
        <rect x="690" y="785" width="240" height="16" rx="4" fill="#334155" stroke="#38BDF8" strokeWidth="2" />
        <text x="810" y="836" textAnchor="middle" fill="#7DD3FC" fontFamily="SF Mono, Menlo, monospace" fontSize="18" fontWeight="800">
          KAHULUI RUNWAY (OGG)
        </text>

        {/* Compromised Roofless Boeing 737 Descending on 1 Engine */}
        <g transform={`translate(470, ${530 + vibY}) rotate(8)`}>
          {/* Intact aft fuselage */}
          <path d="M 80 -55 L 300 -48 L 300 48 L 80 52 Z" fill="#CBD5E1" stroke="#475569" strokeWidth="3" />
          <polygon points="210,-52 315,-175 350,-175 305,-44" fill="#E2E8F0" stroke="#475569" strokeWidth="3" />

          {/* Glowing Stressed Lower Floor Beams Holding the Drooping Nose Together! */}
          <rect x="-155" y="18" width="240" height="32" rx="4" fill="#451A03" stroke="#F97316" strokeWidth="4" />
          <line x1="-150" y1="34" x2="80" y2="34" stroke="#FEF08A" strokeWidth="4" strokeDasharray="14 8" />
          <text x="-35" y="84" textAnchor="middle" fill="#FDBA74" fontFamily="SF Mono, Menlo, monospace" fontSize="17" fontWeight="800">
            BUCKLED FLOOR BEAMS
          </text>

          {/* Drooping Cockpit Nose Pivoting Downward */}
          <g transform={`translate(-155, 22) rotate(${-noseDroop})`}>
            <path d="M -185 8 Q -165 -60 -65 -68 L 0 -68 L 0 26 L -185 26 Z" fill="#E2E8F0" stroke="#EF4444" strokeWidth="3.5" />
            <polygon points="-150,-22 -106,-48 -84,-48 -102,-18" fill="#0F172A" stroke="#38BDF8" strokeWidth="2" />
          </g>

          {/* Left Engine #1 — Flaming Out / Smoking After Debris Ingestion */}
          <g transform="translate(20, 62)">
            <rect x="-35" y="-16" width="90" height="34" rx="10" fill={engFailed ? '#7F1D1D' : '#334155'} stroke={engFailed ? '#EF4444' : '#94A3B8'} strokeWidth="3" />
            {engFailed ? (
              <g>
                <circle cx="72" cy="2" r={22 + Math.sin(frame * 1.4) * 7} fill="#F97316" opacity="0.85" />
                <text x="15" y="48" textAnchor="middle" fill="#FCA5A5" fontFamily="SF Mono, Menlo, monospace" fontSize="17" fontWeight="900">
                  ENG #1 FAILED
                </text>
              </g>
            ) : null}
          </g>
        </g>
      </svg>

      {/* Top Emergency Descent Telemetry HUD */}
      <div
        style={{
          position: 'absolute',
          left: layout.padX,
          right: layout.padX,
          top: layout.isVertical ? 148 : 102,
          padding: '14px 20px',
          borderRadius: 14,
          background: engFailed ? 'rgba(127, 29, 29, 0.72)' : theme.bgCard,
          border: `2px solid ${engFailed ? '#EF4444' : '#F97316'}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div>
          <div style={{ fontFamily: theme.fontMono, fontSize: 15, color: '#FECACA', letterSpacing: '0.12em' }}>
            {engFailed ? '⚠ ENG #1 DEAD • NOSE GEAR LIGHT OFF' : 'EMERGENCY DESCENT • 13 MIN TO MAUI'}
          </div>
          <div style={{ fontFamily: theme.fontMono, fontSize: 19, fontWeight: 800, color: '#F8FAFC', marginTop: 4 }}>
            SCHORNSTHEIMER & TOMPKINS
          </div>
        </div>
        <div style={{ fontFamily: theme.fontMono, fontSize: 38, fontWeight: 900, color: '#FEF08A' }}>
          {altFeet.toLocaleString('en-US')} FT
        </div>
      </div>
    </AbsoluteFill>
  );
};
