import React from 'react';
import { AbsoluteFill, Easing, interpolate } from 'remotion';
import mapRaw from '../../../data/taured-map.json';
import { TAURED } from './tauredShared';

type MapData = { width: number; height: number; andorra: { x: number; y: number }; countries: Record<string, string> };
const MAP = mapRaw as MapData;

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const FPS = 30;

/** Equirectangular helpers matching scripts/taured/build_map_paths.py (LON -11..13, LAT 35..52). */
const LON0 = -11;
const LAT1 = 52;
const UX = MAP.width / 24; // map units per degree of longitude
const UY = 100; // map units per degree of latitude
const lonX = (lon: number) => (lon - LON0) * UX;
const latY = (lat: number) => (LAT1 - lat) * UY;

const PAPER = '#D9C9A6';
const SEA = '#B9AE93';
const INK = '#4A3A28';
const RED_INK = '#8E2A20';

/**
 * The 1954 office map — dramatised, drawn from public-domain Natural Earth borders.
 * Camera falls from Western Europe into the Pyrenees; Andorra is ringed in red ink and
 * a pencilled "Taured?" appears where the traveller insisted his country should be.
 */
export const TauredMap: React.FC<{ localFrame: number; durFrames: number; andorraAt: number; tauredAt: number }> = ({
  localFrame: f,
  andorraAt,
  tauredAt,
}) => {
  const zoomT = interpolate(f, [0.15 * FPS, 1.55 * FPS], [0, 1], { ...clamp, easing: Easing.bezier(0.55, 0, 0.25, 1) });
  const drift = interpolate(f, [1.55 * FPS, 5 * FPS], [0, 1], clamp);
  // log-space zoom feels like a constant-speed fall
  const sA = 0.95;
  const sB = 4.0;
  const scale = Math.exp(Math.log(sA) + (Math.log(sB) - Math.log(sA)) * zoomT) * (1 + 0.08 * drift);
  const cx = 800 + (MAP.andorra.x - 800) * zoomT;
  const cy = 850 + (MAP.andorra.y + 6 - 850) * zoomT;
  const k = scale * (1920 / 1700);
  const transform = `translate(540 960) scale(${k.toFixed(5)}) translate(${(-cx).toFixed(3)} ${(-cy).toFixed(3)})`;

  const wideLabels = interpolate(zoomT, [0, 0.45], [1, 0], clamp);
  const zoomLabels = interpolate(zoomT, [0.7, 1], [0, 1], clamp);
  const ring = interpolate(f, [andorraAt - 2, andorraAt + 14], [0, 1], { ...clamp, easing: Easing.out(Easing.quad) });
  const andorraLabel = interpolate(f, [andorraAt + 4, andorraAt + 14], [0, 1], clamp);
  const pencil = interpolate(f, [tauredAt - 3, tauredAt + 18], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const fadeIn = interpolate(f, [0, 6], [0, 1], clamp);

  const meridians = Array.from({ length: 25 }, (_, i) => LON0 + i);
  const parallels = Array.from({ length: 18 }, (_, i) => 35 + i);

  const countryFill = (name: string) => {
    if (name === 'France') return '#D3BF95';
    if (name === 'Spain') return '#D8C49E';
    if (name === 'Andorra') return '#C9A87A';
    return PAPER;
  };

  return (
    <AbsoluteFill style={{ backgroundColor: SEA, opacity: fadeIn }}>
      <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: 'absolute', inset: 0 }}>
        <defs>
          <filter id="taured-ink-bleed" x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale="1.6" />
          </filter>
        </defs>
        <rect x={0} y={0} width={1080} height={1920} fill={SEA} />
        <g transform={transform}>
          {/* graticule — 1° lines in faded printer's blue-grey */}
          {meridians.map((lon) => (
            <line
              key={`m${lon}`}
              x1={lonX(lon)}
              x2={lonX(lon)}
              y1={-400}
              y2={MAP.height + 400}
              stroke="rgba(70,72,78,0.22)"
              strokeWidth={0.8}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {parallels.map((lat) => (
            <line
              key={`p${lat}`}
              y1={latY(lat)}
              y2={latY(lat)}
              x1={-400}
              x2={MAP.width + 400}
              stroke="rgba(70,72,78,0.22)"
              strokeWidth={0.8}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <g filter="url(#taured-ink-bleed)">
            {Object.entries(MAP.countries).map(([name, d]) => (
              <path
                key={name}
                d={d}
                fill={countryFill(name)}
                stroke={INK}
                strokeWidth={name === 'Andorra' ? 1.6 : 1.25}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </g>

          {/* wide-shot labels */}
          <g opacity={wideLabels} fontFamily={TAURED.serif} fill="rgba(60,44,28,0.78)" textAnchor="middle">
            <text x={979} y={550} fontSize={58} letterSpacing={26} fontWeight={600}>
              FRANCE
            </text>
            <text x={529} y={1180} fontSize={58} letterSpacing={26} fontWeight={600}>
              SPAIN
            </text>
          </g>
          {/* close-up labels */}
          <g opacity={zoomLabels} fontFamily={TAURED.serif} fill="rgba(60,44,28,0.8)" textAnchor="middle">
            <text x={872} y={872} fontSize={19} letterSpacing={9} fontWeight={600}>
              FRANCE
            </text>
            <text x={846} y={1040} fontSize={19} letterSpacing={9} fontWeight={600}>
              SPAIN
            </text>
            <text x={lonX(-1)} y={latY(42.9)} fontSize={7.5} letterSpacing={3} fontStyle="italic" fontFamily={TAURED.serifItalic} fill="rgba(60,44,28,0.6)">
              Pyrenees
            </text>
          </g>

          {/* Andorra — red ink ring + label */}
          <g transform={`translate(${MAP.andorra.x} ${MAP.andorra.y}) rotate(-8)`}>
            <path
              d="M -2 -27 C 22 -30, 38 -14, 36 2 C 34 20, 14 30, -4 28 C -26 26, -38 10, -35 -6 C -32 -22, -14 -30, 6 -28"
              fill="none"
              stroke={RED_INK}
              strokeWidth={0.62}
              strokeLinecap="round"
              pathLength={1}
              strokeDasharray="1 1"
              strokeDashoffset={1 - ring}
              opacity={0.88}
            />
          </g>
          <text
            x={MAP.andorra.x}
            y={MAP.andorra.y + 46}
            textAnchor="middle"
            fontFamily={TAURED.serif}
            fontWeight={700}
            fontSize={11}
            letterSpacing={4.5}
            fill={RED_INK}
            opacity={andorraLabel * 0.92}
          >
            ANDORRA
          </text>

          {/* pencilled query */}
          <text
            x={MAP.andorra.x + 40}
            y={MAP.andorra.y - 36}
            fontFamily={TAURED.serifItalic}
            fontStyle="italic"
            fontSize={17}
            fill="rgba(48,46,44,0.8)"
            transform={`rotate(-7 ${MAP.andorra.x + 40} ${MAP.andorra.y - 36})`}
            opacity={pencil}
          >
            Taured?
          </text>
        </g>
      </svg>
      {/* desk-lamp falloff and paper tone */}
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(ellipse 70% 55% at 52% 47%, rgba(255,226,170,0.16) 0%, rgba(30,20,10,0) 55%, rgba(12,8,4,0.55) 100%)',
          mixBlendMode: 'multiply',
        }}
      />
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse 60% 45% at 52% 47%, rgba(255,214,150,0.12), rgba(0,0,0,0) 70%)' }} />
    </AbsoluteFill>
  );
};
