import React, { createContext, useContext, useMemo } from 'react';
import { AbsoluteFill, Audio, interpolate, Sequence, staticFile, useVideoConfig } from 'remotion';
import type { EpisodeConfig, EpisodeScene, WordTimestamp } from './types/episode';

/** Volcanic charcoal shared by the documentary plates, dips and 3D stages */
export const DOC_BG = '#0C0A09';
export const DOC_BONE = '#F1EADD';
export const DOC_CRIMSON = '#DC2626';

const DocContext = createContext(false);
const WordsContext = createContext<WordTimestamp[]>([]);

/** True while rendering an episode with `"pacing": "documentary"` (16:9 long-form look) */
export const useDocumentary = (): boolean => useContext(DocContext);

export const DocumentaryProvider: React.FC<{ active: boolean; children: React.ReactNode }> = ({ active, children }) => (
  <DocContext.Provider value={active}>{children}</DocContext.Provider>
);

/** Gives a scene its own narration, timed from the scene start */
export const SceneWordsProvider: React.FC<{ words?: WordTimestamp[]; scene: EpisodeScene; children: React.ReactNode }> = ({ words, scene, children }) => {
  const local = useMemo(() => {
    const a = scene.startSec ?? 0, b = scene.endSec ?? a;
    return (words ?? []).filter((w) => w.startSec >= a - 0.02 && w.startSec < b).map((w) => ({ word: w.word, startSec: w.startSec - a, endSec: w.endSec - a }));
  }, [words, scene]);
  return <WordsContext.Provider value={local}>{children}</WordsContext.Provider>;
};

const norm = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/**
 * Picture beats that follow the voice: `at('popped', 7)` is the second at which the narrator says "popped"
 * (`'lake#2'` = the second time), or the fallback when the word is not in this scene. A new take never breaks sync.
 */
export function useSpoken(): (word: string, fallback: number, offset?: number) => number {
  const words = useContext(WordsContext);
  return useMemo(
    () => (word, fallback, offset = 0) => {
      const [w, nth] = word.split('#');
      const hit = words.filter((x) => norm(x.word) === norm(w))[Number(nth ?? 1) - 1];
      return Math.max(0, (hit ? hit.startSec : fallback) + offset);
    },
    [words]
  );
}

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** The score holds its breath as a chapter card arrives: 1 = full, lower = quieter */
export function chapterBreath(t: number, scenes: EpisodeScene[]): number {
  let k = 1;
  for (const s of scenes) {
    if (s.type !== 'chapter-beat') continue;
    const at = s.startSec ?? 0;
    if (t > at - 1.6 && t < at + 1.4) k = Math.min(k, interpolate(t, [at - 1.6, at - 0.4, at + 0.2, at + 1.4], [1, 0.18, 0.18, 1], clamp));
  }
  return k;
}

/** `scene.ambience` beds. Neighbouring scenes with the same bed play as one uninterrupted loop. */
export const AmbienceBeds: React.FC<{ episode: EpisodeConfig }> = ({ episode }) => {
  const { fps } = useVideoConfig();
  const runs = useMemo(() => {
    const out: { type: string; from: number; to: number; keys: [number, number][] }[] = [];
    episode.scenes.forEach((s) => {
      const a = s.ambience, start = s.startSec ?? 0, end = s.endSec ?? start;
      if (!a) return;
      const vol = a.volume ?? 0.06, stop = a.stopAtSec === undefined ? end : Math.min(end, start + a.stopAtSec);
      const last = out[out.length - 1];
      if (last && last.type === a.type && Math.abs(last.to - start) < 0.01) last.keys.push([start + 0.8, vol], [stop - 0.05, vol]);
      else out.push({ type: a.type, from: start, to: stop, keys: [[start, 0], [start + 1.2, vol], [stop - 0.05, vol]] });
      out[out.length - 1].to = stop;
    });
    return out.map((r, i) => {
      // A `stopAtSec` bed ends dead; every other bed breathes out under the next scene
      const dead = episode.scenes.some((s) => s.ambience?.stopAtSec !== undefined && Math.abs((s.startSec ?? 0) + s.ambience.stopAtSec - r.to) < 0.01);
      const tail = dead ? 0.09 : 1.2;
      const keys = [...r.keys, [r.to + tail, 0] as [number, number]].filter((k, j, all) => j === 0 || k[0] > all[j - 1][0] + 0.001);
      return { ...r, id: i, end: r.to + tail, keys };
    });
  }, [episode.scenes]);
  return (
    <>
      {runs.map((r) => {
        const from = Math.round(r.from * fps);
        return (
          <Sequence key={r.id} from={from} durationInFrames={Math.max(1, Math.round(r.end * fps) - from)} name={`Ambience ${r.type}`}>
            <Audio
              src={staticFile(`audio/sfx/${r.type}.wav`)}
              loop
              loopVolumeCurveBehavior="extend"
              volume={(f) => interpolate((f + from) / fps, r.keys.map((k) => k[0]), r.keys.map((k) => k[1]), clamp)}
            />
          </Sequence>
        );
      })}
    </>
  );
};

/** Slow volcanic ash: soft specks sinking on closed-form paths, so every frame renders on its own */
export const VolcanicAsh: React.FC<{ frame: number; opacity?: number; count?: number }> = ({ frame, opacity = 1, count = 90 }) => {
  const { width, height, fps } = useVideoConfig();
  const t = frame / fps;
  const h = (i: number, k: number) => {
    const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  return (
    <AbsoluteFill style={{ opacity, overflow: 'hidden' }}>
      <svg width={width} height={height}>
        {Array.from({ length: count }, (_, i) => {
          const near = h(i, 1), speed = 0.012 + 0.035 * near;
          const y = ((h(i, 2) + t * speed) % 1.1) - 0.05, x = h(i, 3) + 0.018 * Math.sin(t * (0.3 + 0.5 * h(i, 4)) + i) + t * 0.004;
          const r = height * (0.0007 + 0.0022 * near * near);
          const ember = h(i, 5) > 0.95;
          return <circle key={i} cx={(((x % 1) + 1) % 1) * width} cy={y * height} r={r} fill={ember ? DOC_CRIMSON : DOC_BONE} opacity={(ember ? 0.55 : 0.10 + 0.22 * h(i, 6)) * Math.min(1, Math.min(y + 0.05, 1.05 - y) * 9)} />;
        })}
      </svg>
    </AbsoluteFill>
  );
};
