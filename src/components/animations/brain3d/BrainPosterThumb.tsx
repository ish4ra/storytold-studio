import React, { useEffect, useState } from 'react';
import { AbsoluteFill, continueRender, delayRender, staticFile, useVideoConfig } from 'remotion';
import { BRAIN_GOLD, ecgShape, getBrainCloud, getNeuralGraph, makeRng } from './brainData';
import {
  Brain3DStage,
  CameraState,
  Filaments,
  GlowOrb,
  GlowPoints,
  GlowRibbon,
  orbit,
  Vec3,
} from './Brain3DStage';

export type BrainPosterThumbProps = {
  /** Show the tiny STORYTOLD mark (default true) */
  branded?: boolean;
};

export const ANTON = 'StoryToldAnton';
const SANS = '"Inter Display", "Inter", "SF Pro Display", "Helvetica Neue", system-ui, sans-serif';

/** Loads the bundled OFL Anton display face before the still is captured */
export function useAntonFont(): boolean {
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender('Loading Anton display font'));
  useEffect(() => {
    const face = new FontFace(ANTON, `url(${staticFile('fonts/anton/anton-latin-400-normal.woff2')}) format('woff2')`);
    face
      .load()
      .then((loaded) => {
        (document.fonts as unknown as { add: (f: FontFace) => void }).add(loaded);
        setReady(true);
        continueRender(handle);
      })
      .catch(() => {
        setReady(true);
        continueRender(handle);
      });
  }, [handle]);
  return ready;
}

/** Gamma "eruption" sparks bursting out of the frontal lobe */
const ERUPTION = (() => {
  const rng = makeRng(4040);
  const n = 900;
  const pos = new Float32Array(n * 3);
  const rnd = new Float32Array(n);
  const origin: Vec3 = [0, 0.12, 0.55];
  for (let i = 0; i < n; i++) {
    // Forward/up-biased hemisphere of directions
    const u = rng() * 2 - 1;
    const th = rng() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    let dx = s * Math.cos(th);
    let dy = u;
    let dz = s * Math.sin(th);
    dz = Math.abs(dz) * 0.9 + 0.25;
    dy = dy * 0.9 + 0.15;
    const len = Math.hypot(dx, dy, dz);
    dx /= len;
    dy /= len;
    dz /= len;
    const r = 0.25 + Math.pow(rng(), 2.2) * 1.05;
    pos[i * 3] = origin[0] + dx * r * 0.8;
    pos[i * 3 + 1] = origin[1] + dy * r;
    pos[i * 3 + 2] = origin[2] + dz * r;
    rnd[i] = rng();
  }
  return { pos, rnd };
})();

/** Monitor trace: crimson beats -> dead flatline -> sudden golden gamma burst */
function heartTrace(
  x0: number,
  x1: number,
  y: number,
  z: number,
  amp = 0.42,
  n = 340
): { dead: Vec3[]; alive: Vec3[] } {
  const split = x0 + (x1 - x0) * 0.64;
  const dead: Vec3[] = [];
  const alive: Vec3[] = [];
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    let v = 0;
    if (x < x0 + (x1 - x0) * 0.3) {
      v = 0.95 * ecgShape((x - x0) / 0.3);
    } else if (x >= split) {
      const k = x - split;
      const env = Math.exp(-Math.pow((k - 0.36) / 0.24, 2));
      v = env * 0.9 * Math.sin(k * 82) * (0.75 + 0.25 * Math.sin(k * 13));
    }
    const p: Vec3 = [x, y + amp * v, z];
    if (x <= split) dead.push(p);
    if (x >= split) alive.push(p);
  }
  return { dead, alive };
}

/** Smooth bloom along a polyline: dense additive gaussian points (no faceted tube halos) */
const TraceGlow: React.FC<{ points: Vec3[]; color: string; size: number; strength: number }> = ({
  points,
  color,
  size,
  strength,
}) => {
  const data = React.useMemo(() => {
    const pos = new Float32Array(points.length * 3);
    points.forEach((p, i) => pos.set(p, i * 3));
    // aRand = 0.5 -> neutral size factor (0.55 + 0.5 * 0.9 = 1.0)
    return { pos, rnd: new Float32Array(points.length).fill(0.5) };
  }, [points]);
  return (
    <GlowPoints
      positions={data.pos}
      rand={data.rnd}
      uniforms={{ size, base: strength, cyan: color, gold: color, goldMix: 0, twinkle: 0, drift: 0 }}
    />
  );
};

export const BrainPosterThumb: React.FC<BrainPosterThumbProps> = ({ branded = true }) => {
  const fontReady = useAntonFont();
  const { width, height } = useVideoConfig();
  const vertical = height > width;
  const cloud = getBrainCloud();
  const graph = getNeuralGraph();

  // Lateral profile, frontal lobe on the right (timeline reads left -> right)
  const az = -1.36;
  const right: Vec3 = [Math.cos(az), 0, -Math.sin(az)];
  const shift = vertical ? 0 : -0.92;
  const target: Vec3 = [right[0] * shift, vertical ? -0.06 : -0.06, right[2] * shift];
  const camera: CameraState = {
    position: orbit(target, vertical ? 7.0 : 4.6, az, 0.14),
    target,
    fov: vertical ? 30 : 32,
  };
  const trace = vertical ? heartTrace(-0.86, 0.86, -0.5, 0.9, 0.3) : heartTrace(-1.02, 1.02, -0.66, 0.9);

  return (
    <AbsoluteFill style={{ backgroundColor: '#03060E', overflow: 'hidden' }}>
      <Brain3DStage camera={camera} nebula={0.8} wash={['rgba(251,191,36,0.40)', 0.14]}>
        {/* Cold, silent posterior cortex -> erupting golden frontal lobe */}
        <GlowPoints
          positions={cloud.positions}
          rand={cloud.rand}
          region={cloud.region}
          uniforms={{
            size: 0.021,
            base: 0.55,
            cyan: '#7CC8F2',
            goldMix: 0,
            waveZ: 0.62,
            waveWidth: 0.42,
            waveAmp: 0.85,
            hotPos: [0, 0.12, 0.5],
            hotRadius: 0.32,
            hotAmp: 0.35,
            regionGain: [1, 0.7, 0.16, 0.3],
            twinkle: 0.3,
            drift: 0,
          }}
        />
        <Filaments
          positions={graph.edgePositions}
          t={graph.edgeT}
          seed={graph.edgeSeed}
          uniforms={{
            ignite: 1,
            burst: 0.15,
            baseGlow: 0.0,
            pulseSpeed: 0.6,
            rippleCenter: [0, 0.1, 0.62],
            rippleR: 0.12,
            rippleWidth: 0.36,
            rippleAmp: 1.3,
            goldBias: 0.85,
            opacity: 0.9,
          }}
        />
        <GlowPoints
          positions={ERUPTION.pos}
          rand={ERUPTION.rnd}
          uniforms={{ size: 0.024, base: 0.75, goldMix: 0.92, twinkle: 0.45, drift: 0 }}
        />
        <GlowOrb position={[0, 0.12, 0.52]} color="#FFF4D6" radius={0.04} coreOpacity={0.35} intensity={1} />
        <group rotation={[0, az, 0]}>
          <TraceGlow points={trace.dead} color="#9FB4D8" size={0.2} strength={0.05} />
          <TraceGlow points={trace.dead.slice(0, 120)} color="#F43F5E" size={0.26} strength={0.11} />
          <TraceGlow points={trace.alive} color={BRAIN_GOLD} size={0.3} strength={0.09} />
          <GlowRibbon points={trace.dead} color="#E8EEF7" radius={0.0085} opacity={0.85} halo={0} />
          <GlowRibbon points={trace.dead.slice(0, 110)} color="#FB7185" radius={0.011} opacity={0.75} halo={0} />
          <GlowRibbon points={trace.alive} color="#FDE68A" radius={0.011} opacity={1} halo={0} />
        </group>
      </Brain3DStage>

      {/* Typographic hook */}
      {fontReady ? (
        vertical ? (
          <>
            <div style={{ position: 'absolute', top: 150, left: 0, right: 0, textAlign: 'center' }}>
              <div
                style={{
                  fontFamily: SANS,
                  fontWeight: 700,
                  fontSize: 34,
                  letterSpacing: '0.32em',
                  color: '#9BD4FF',
                  marginBottom: 26,
                  textShadow: '0 2px 18px rgba(0,0,0,0.9)',
                }}
              >
                RECORDED AT THE MOMENT OF DEATH
              </div>
              <div
                style={{
                  fontFamily: ANTON,
                  fontSize: 212,
                  lineHeight: 0.9,
                  color: '#F8FAFC',
                  letterSpacing: '0.005em',
                  textShadow: '0 10px 40px rgba(0,0,0,0.85)',
                }}
              >
                HIS HEART
                <br />
                STOPPED.
              </div>
            </div>
            <div style={{ position: 'absolute', bottom: 135, left: 0, right: 0, textAlign: 'center' }}>
              <div
                style={{
                  fontFamily: ANTON,
                  fontSize: 212,
                  lineHeight: 0.9,
                  color: BRAIN_GOLD,
                  textShadow:
                    '0 0 34px rgba(251,191,36,0.55), 0 0 90px rgba(251,191,36,0.35), 0 10px 40px rgba(0,0,0,0.9)',
                }}
              >
                HIS BRAIN
                <br />
                DIDN&rsquo;T.
              </div>
            </div>
          </>
        ) : (
          <div
            style={{
              position: 'absolute',
              left: 70,
              top: 0,
              bottom: 0,
              width: 640,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
            }}
          >
            <div
              style={{
                fontFamily: SANS,
                fontWeight: 700,
                fontSize: 19,
                letterSpacing: '0.26em',
                whiteSpace: 'nowrap',
                color: '#9BD4FF',
                marginBottom: 18,
              }}
            >
              RECORDED AT THE MOMENT OF DEATH
            </div>
            <div
              style={{
                fontFamily: ANTON,
                fontSize: 124,
                lineHeight: 0.92,
                color: '#F8FAFC',
                textShadow: '0 8px 30px rgba(0,0,0,0.85)',
              }}
            >
              HIS HEART STOPPED.
            </div>
            <div
              style={{
                fontFamily: ANTON,
                fontSize: 124,
                lineHeight: 0.92,
                marginTop: 14,
                color: BRAIN_GOLD,
                textShadow: '0 0 28px rgba(251,191,36,0.55), 0 0 70px rgba(251,191,36,0.3), 0 8px 30px rgba(0,0,0,0.9)',
              }}
            >
              HIS BRAIN DIDN&rsquo;T.
            </div>
          </div>
        )
      ) : null}

      {branded ? (
        <div
          style={{
            position: 'absolute',
            top: vertical ? 64 : 34,
            right: vertical ? 64 : 44,
            fontFamily: SANS,
            fontWeight: 600,
            fontSize: vertical ? 22 : 16,
            letterSpacing: '0.42em',
            color: 'rgba(248,250,252,0.45)',
          }}
        >
          STORYTOLD
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
