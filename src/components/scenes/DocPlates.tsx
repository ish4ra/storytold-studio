import React from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { ChapterBeatScene, SplitRevealScene, StatMetric, TimelineStatScene } from '../../types/episode';
import { DOC_BG, DOC_BONE, DOC_CRIMSON, useSpoken, VolcanicAsh } from '../../documentary';
import { getSafeLayout } from '../../theme';
import { usePlayfair } from '../animations/halfbrain3d/HalfBrainStage';

/**
 * Documentary plates (`"pacing": "documentary"`): editorial serif, hairlines and slow volcanic ash. Bone and crimson only,
 * no cards, no pills. The lower quarter always stays free for the subtitles.
 */
const SERIF = '"Playfair Display", Georgia, "Times New Roman", serif';
const SANS = '"Inter", "Helvetica Neue", system-ui, sans-serif';
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const ease = { ...clamp, easing: Easing.bezier(0.16, 1, 0.3, 1) } as const;
const DIM = 'rgba(241,234,221,0.62)';
const tone = (a?: string): string => (a === 'crimson' ? DOC_CRIMSON : DOC_BONE);

const Plate: React.FC<{ frame: number; ash?: number; children: React.ReactNode }> = ({ frame, ash = 1, children }) => (
  <AbsoluteFill style={{ background: `radial-gradient(120% 90% at 50% 118%, #3A1A14 0%, #1A1210 44%, ${DOC_BG} 78%)`, overflow: 'hidden' }}>
    {/* Far, slow layer under a nearer one */}
    <VolcanicAsh frame={Math.round(frame * 0.6) + 9000} opacity={0.6 * ash} count={150} />
    <VolcanicAsh frame={frame} opacity={Math.min(1, 1.25 * ash)} count={120} />
    {children}
  </AbsoluteFill>
);

export const DocChapter: React.FC<{ scene: ChapterBeatScene }> = ({ scene }) => {
  usePlayfair();
  const frame = useCurrentFrame();
  const { width, height, fps, durationInFrames } = useVideoConfig();
  const { isVertical: v, padX } = getSafeLayout(width, height);
  void durationInFrames;
  const rise = (from: number, px = 26) => ({
    opacity: interpolate(frame, [from, from + 20], [0, 1], clamp),
    transform: `translateY(${interpolate(frame, [from, from + 34], [px, 0], ease).toFixed(2)}px)`,
  });
  const drift = 1 + 0.012 * (frame / fps);
  if (!scene.chapterNumber) {
    // Main title of the film
    return (
      <Plate frame={frame + 400}>
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: `0 ${padX}px`, transform: `scale(${drift.toFixed(4)})` }}>
          <div style={{ ...rise(6, 18), fontFamily: SERIF, fontWeight: 800, fontSize: v ? 104 : 128, lineHeight: 1.04, letterSpacing: '-0.012em', color: DOC_BONE, maxWidth: v ? 900 : 1300 }}>{scene.title}</div>
          <div style={{ width: interpolate(frame, [26, 70], [0, 220], ease), height: 3, background: DOC_CRIMSON, margin: '40px 0 34px' }} />
          <div style={{ ...rise(34, 12), fontFamily: SANS, fontWeight: 400, fontSize: v ? 32 : 30, letterSpacing: '0.02em', lineHeight: 1.4, color: DIM, maxWidth: v ? 760 : 1200 }}>{scene.statement}</div>
        </AbsoluteFill>
      </Plate>
    );
  }
  const numeral = v ? 620 : 760;
  return (
    <Plate frame={frame + Number(scene.chapterNumber) * 977}>
      <AbsoluteFill style={{ flexDirection: v ? 'column' : 'row', alignItems: 'center', justifyContent: 'center', gap: v ? 10 : 90, padding: `0 ${padX}px`, transform: `scale(${drift.toFixed(4)})` }}>
        <div
          style={{
            fontFamily: SERIF, fontWeight: 900, fontSize: numeral, lineHeight: 0.8, fontVariantNumeric: 'lining-nums', fontFeatureSettings: '"lnum" 1',
            color: DOC_CRIMSON, opacity: interpolate(frame, [2, 26], [0, 1], clamp), transform: `translateY(${interpolate(frame, [2, 60], [34, 0], ease).toFixed(2)}px)`, marginTop: v ? 0 : -numeral * 0.12,
          }}
        >
          {scene.chapterNumber}
        </div>
        <div style={{ width: v ? '100%' : 860, textAlign: v ? 'center' : 'left' }}>
          <div style={{ height: 2, width: v ? 260 : interpolate(frame, [12, 58], [0, 860], ease), margin: v ? '0 auto 40px' : '0 0 40px', background: 'rgba(241,234,221,0.34)' }} />
          <div style={{ ...rise(14), fontFamily: SERIF, fontWeight: 800, fontSize: v ? 86 : 98, lineHeight: 1.06, letterSpacing: '-0.01em', color: DOC_BONE }}>{scene.title}</div>
          <div style={{ ...rise(26, 14), marginTop: 30, fontFamily: SANS, fontWeight: 400, fontSize: v ? 32 : 31, letterSpacing: '0.01em', color: DIM }}>{scene.statement}</div>
        </div>
      </AbsoluteFill>
    </Plate>
  );
};

/** The word the narrator uses for a figure: 1746 -> "1,746", 2000000 -> "million" */
const spokenAs = (m: StatMetric): string => (m.value >= 1e6 ? 'million' : m.value.toLocaleString('en-US'));

export const DocStats: React.FC<{ scene: TimelineStatScene }> = ({ scene }) => {
  usePlayfair();
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const { isVertical: v, padX } = getSafeLayout(width, height);
  const at = useSpoken();
  const n = scene.metrics.length;
  return (
    <Plate frame={frame + 3100} ash={0.8}>
      <AbsoluteFill style={{ padding: `0 ${padX}px`, justifyContent: 'center', paddingBottom: v ? 420 : 150 }}>
        <div style={{ opacity: interpolate(frame, [0, 16], [0, 1], clamp), fontFamily: SERIF, fontWeight: 800, fontSize: v ? 72 : 62, color: DOC_BONE, letterSpacing: '-0.01em' }}>{scene.headline}</div>
        {scene.subtitle ? <div style={{ opacity: interpolate(frame, [6, 22], [0, 1], clamp), marginTop: 10, fontFamily: SANS, fontSize: 28, color: DIM }}>{scene.subtitle}</div> : null}
        <div style={{ display: 'flex', flexDirection: v ? 'column' : 'row', marginTop: v ? 70 : 76, gap: v ? 60 : 0 }}>
          {scene.metrics.map((m, i) => {
            const from = Math.round((at(spokenAs(m), 0.6 + i * 1.6) - 0.25) * fps);
            const p = interpolate(frame, [from, from + 30], [0, 1], ease);
            const big = m.value >= 1e6 ? `${(m.value * p) / 1e6 >= 0.05 ? Math.max(0.1, Math.round((m.value * p) / 1e5) / 10) : 0} million` : Math.round(m.value * p).toLocaleString('en-US');
            const size = v ? 150 : n > 2 ? 124 : 190;
            return (
              <div key={i} style={{ flex: m.value >= 1e6 ? 1.35 : 1, paddingLeft: v || i === 0 ? 0 : 48, marginRight: v ? 0 : 48, position: 'relative', opacity: interpolate(frame, [from, from + 10], [0, 1], clamp) }}>
                <div style={{ position: 'absolute', left: v || i === 0 ? 0 : 48, right: 0, top: 0, height: 2, transformOrigin: 'left', transform: `scaleX(${p})`, background: tone(m.accent), opacity: 0.8 }} />
                <div style={{ minHeight: 34, marginTop: 26, fontFamily: SANS, fontSize: 26, color: DIM }}>{(m.prefix ?? '').trim()}</div>
                <div style={{ fontFamily: SERIF, fontWeight: 800, fontSize: size, lineHeight: 1.05, fontFeatureSettings: '"lnum" 1, "tnum" 1', letterSpacing: '-0.02em', color: tone(m.accent), whiteSpace: 'nowrap' }}>{big}{m.suffix ?? ''}</div>
                <div style={{ marginTop: 14, fontFamily: SANS, fontWeight: 500, fontSize: 29, color: DOC_BONE }}>{m.label}</div>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </Plate>
  );
};

export const DocSplit: React.FC<{ scene: SplitRevealScene }> = ({ scene }) => {
  usePlayfair();
  const frame = useCurrentFrame();
  const { width, height, fps, durationInFrames } = useVideoConfig();
  const { isVertical: v, padX } = getSafeLayout(width, height);
  const at = useSpoken();
  const turn = at('push', (durationInFrames / fps) * 0.55, -1.2);
  const side = (from: number, tag: string, title: string, points: string[], accent: string | undefined, words: [string, number][]) => (
    <div style={{ flex: 1, opacity: interpolate(frame, [from, from + 22], [0, 1], clamp), transform: `translateY(${interpolate(frame, [from, from + 40], [24, 0], ease).toFixed(2)}px)` }}>
      <div style={{ height: 3, width: interpolate(frame, [from, from + 44], [0, 120], ease), background: tone(accent) }} />
      <div style={{ marginTop: 28, fontFamily: SANS, fontWeight: 500, fontSize: 26, color: DIM }}>{tag}</div>
      <div style={{ marginTop: 10, fontFamily: SERIF, fontWeight: 800, fontSize: v ? 62 : 66, lineHeight: 1.08, letterSpacing: '-0.01em', color: tone(accent) }}>{title}</div>
      {points.map((p, i) => {
        const s = Math.round(at(words[i]?.[0] ?? '', words[i]?.[1] ?? 1, -0.3) * fps);
        return (
          <div key={p} style={{ marginTop: i ? 18 : 34, paddingTop: 18, borderTop: '1px solid rgba(241,234,221,0.20)', fontFamily: SANS, fontWeight: 400, fontSize: 32, lineHeight: 1.35, color: DOC_BONE, opacity: interpolate(frame, [s, s + 18], [0, 1], clamp) }}>{p}</div>
        );
      })}
    </div>
  );
  return (
    <Plate frame={frame + 5200} ash={0.7}>
      <AbsoluteFill style={{ padding: `0 ${padX + (v ? 0 : 40)}px`, justifyContent: 'center', paddingBottom: v ? 420 : 170 }}>
        <div style={{ fontFamily: SERIF, fontWeight: 800, fontSize: v ? 72 : 76, letterSpacing: '-0.01em', color: DOC_BONE, opacity: interpolate(frame, [0, 16], [0, 1], clamp), marginBottom: 64 }}>{scene.headline}</div>
        <div style={{ display: 'flex', flexDirection: v ? 'column' : 'row', gap: v ? 70 : 110 }}>
          {side(Math.round(at('evidence', 2.2, -0.2) * fps), scene.leftTag, scene.leftTitle, scene.leftPoints, scene.leftAccent, [['measurable', 5.5], ['halfway', 9]])}
          {side(Math.round(turn * fps), scene.rightTag, scene.rightTitle, scene.rightPoints, scene.rightAccent, [['outside', turn + 2], ['magma', turn + 4]])}
        </div>
      </AbsoluteFill>
    </Plate>
  );
};
