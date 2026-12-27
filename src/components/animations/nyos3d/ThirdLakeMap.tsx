import React, { useMemo } from 'react';
import { AbsoluteFill, useVideoConfig } from 'remotion';
import { DOC_BG, DOC_CRIMSON, useSpoken, VolcanicAsh } from '../../../documentary';
import africa from './africaOutline.json';
import { ease, glide, MapLabel, useClock } from './docKit';
import type { NyosSceneProps } from './docKit';
import { mix } from './terrain';

/** Real positions of the three lakes known to hold gas like this: longitude, latitude */
const LAKES = [
  { name: 'Monoun', note: 'Cameroon', at: [10.587, 5.58], rise: -1 },
  { name: 'Nyos', note: 'Cameroon', at: [10.298, 6.438], rise: 1 },
  { name: 'Kivu', note: 'Rwanda and DR Congo', at: [29.1, -2.0], rise: 1 },
] as const;

/** Flat paper map of Africa, drawn as stacked cards. The camera settles between Cameroon and Kivu. */
export const DocThirdLake: React.FC<NyosSceneProps> = ({ sceneFrames }) => {
  const { t, dur } = useClock(sceneFrames);
  const { width: w, height: h } = useVideoConfig();
  const at = useSpoken();
  const paths = useMemo(() => {
    const d = (rings: number[][][]) => rings.map((r) => `M${r.map(([x, y]) => `${x},${-y}`).join('L')}Z`).join('');
    const c = africa.countries as unknown as Record<string, number[][][]>;
    return { land: Object.values(c).map(d).join(''), hosts: ['CMR', 'RWA', 'COD'].map((k) => d(c[k])) };
  }, []);
  const p = ease(-1.5, at('monoun', 4.2, 1.4), t), g = glide(t, dur);
  const span = mix(mix(74, 36, p), mix(74, 33.5, p), g), k = h / span;
  const cx = mix(17, 20.5, p) + 0.5 * g, cy = mix(-3, -1.0, p);
  const xy = (lon: number, lat: number): [number, number] => [w / 2 + (lon - cx) * k, h / 2 + (-lat - cy) * k];
  const pipes = at('monoun', 4.2), kivu = at('kivu', 9.0);
  const on = [ease(at('three', 0.4, 0.2), at('three', 0.4, 1.1), t), ease(at('three', 0.4, 0.5), at('three', 0.4, 1.4), t), ease(at('three', 0.4, 0.8), at('three', 0.4, 1.7), t)];
  const layer = (dy: number, fill: string, stroke?: string) => (
    <path d={paths.land} transform={`translate(0 ${dy})`} fill={fill} stroke={stroke ?? fill} strokeWidth={stroke ? 1.1 / k : 0.02} strokeLinejoin="round" />
  );
  return (
    <AbsoluteFill style={{ background: `radial-gradient(90% 80% at 50% 40%, #1B1613 0%, ${DOC_BG} 80%)` }}>
      <svg width={w} height={h} style={{ position: 'absolute' }}>
        <g transform={`translate(${w / 2 - cx * k} ${h / 2 - cy * k}) scale(${k})`}>
          <g opacity={0.55} transform="translate(0.5 0.9)">{layer(0, '#060504')}</g>
          {[0.42, 0.28, 0.14].map((y, i) => <g key={y}>{layer(y, ['#1E1916', '#29221E', '#352D27'][i])}</g>)}
          {layer(0, '#463C33', 'rgba(241,234,221,0.17)')}
          {paths.hosts.map((d, i) => <path key={i} d={d} fill="#6A5B4B" stroke="rgba(241,234,221,0.75)" strokeWidth={1.8 / k} strokeLinejoin="round" opacity={i === 0 ? on[0] : on[2]} />)}
        </g>
        {LAKES.map((l, i) => {
          const [x, y] = xy(l.at[0], l.at[1]), big = i === 2, hot = big ? ease(kivu - 0.4, kivu + 0.5, t) : 0, pulse = ((t - i * 0.4) / 2.2 + 1) % 1;
          return (
            <g key={l.name} opacity={on[i]}>
              <circle cx={x} cy={y} r={14 + pulse * (big ? mix(44, 130, hot) : 44)} fill="none" stroke={DOC_CRIMSON} strokeWidth={2.5} opacity={(1 - pulse) * (big ? 0.5 + 0.5 * hot : 0.6 * (1 - ease(pipes, pipes + 2, t)))} />
              <circle cx={x} cy={y} r={big ? mix(8, 15, hot) : 7} fill={!big && t > pipes + 1 ? '#F1EADD' : DOC_CRIMSON} />
            </g>
          );
        })}
      </svg>
      <VolcanicAsh frame={t * 30 + 7000} opacity={0.35} count={60} />
      {LAKES.map((l, i) => {
        const [x, y] = xy(l.at[0], l.at[1]);
        return l.rise > 0 ? (
          <MapLabel key={l.name} at={[x, y]} text={`Lake ${l.name}`} note={l.note} on={on[i]} rise={i === 2 ? 120 : 130} />
        ) : (
          <div key={l.name} style={{ position: 'absolute', left: x - 330, top: y + 34, width: 300, textAlign: 'right', opacity: on[i], fontFamily: '"Inter", "Helvetica Neue", sans-serif', color: '#F1EADD' }}>
            <div style={{ fontWeight: 600, fontSize: 34, lineHeight: 1.1 }}>Lake {l.name}</div>
            <div style={{ fontSize: 25, opacity: 0.72 }}>{l.note}</div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
