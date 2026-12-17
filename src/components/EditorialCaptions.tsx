import React, { useMemo } from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { WordTimestamp } from '../types/episode';
import { getSafeLayout, useStoryTheme } from '../theme';

/**
 * v4.0 'editorial-highlight' captions.
 * - Sentence-case, clean documentary type (no ALL CAPS shouting, no yellow highlighter bar)
 * - Phrases are chunked by sentence/clause and balanced so no caption card and no line
 *   ever consists of a single orphaned word
 * - Lines are broken explicitly (white-space: nowrap) for a balanced 1–2 line layout
 * - The spoken word receives a soft accent-tinted marker that sweeps in behind it
 */

interface Chunk {
  words: WordTimestamp[];
  lines: WordTimestamp[][];
  startSec: number;
  endSec: number;
}

const HARD_STOP = /[.!?]["')\]]?$/;
const SOFT_STOP = /[,;:—–]["')\]]?$/;
const MAX_WORDS = 6;
const MAX_CHARS = 34;
const LINE_SPLIT_CHARS = 24;
const MAX_GAP_SEC = 0.6;

const charLen = (ws: WordTimestamp[]) => ws.reduce((n, w) => n + w.word.length, 0) + Math.max(0, ws.length - 1);

function splitSentences(words: WordTimestamp[]): WordTimestamp[][] {
  const out: WordTimestamp[][] = [];
  let cur: WordTimestamp[] = [];
  words.forEach((w, i) => {
    const prev = words[i - 1];
    if (cur.length && prev && w.startSec - prev.endSec > MAX_GAP_SEC) {
      out.push(cur);
      cur = [];
    }
    cur.push(w);
    if (HARD_STOP.test(w.word)) {
      out.push(cur);
      cur = [];
    }
  });
  if (cur.length) out.push(cur);
  return out;
}

/** Split a sentence at commas when both sides keep at least 3 words. */
function splitClauses(sentence: WordTimestamp[]): WordTimestamp[][] {
  const out: WordTimestamp[][] = [];
  let cur: WordTimestamp[] = [];
  sentence.forEach((w, i) => {
    cur.push(w);
    const remaining = sentence.length - i - 1;
    if (SOFT_STOP.test(w.word) && cur.length >= 3 && remaining >= 3) {
      out.push(cur);
      cur = [];
    }
  });
  if (cur.length) out.push(cur);
  return out;
}

/** Evenly balanced chunks (never 1 word unless the clause itself is 1 word). */
function balance(clause: WordTimestamp[]): WordTimestamp[][] {
  const n = clause.length;
  const k = Math.max(1, Math.ceil(n / MAX_WORDS), Math.ceil(charLen(clause) / MAX_CHARS));
  const kk = Math.min(k, Math.max(1, Math.floor(n / 2)));
  const out: WordTimestamp[][] = [];
  let idx = 0;
  for (let c = 0; c < kk; c++) {
    const size = Math.round((n - idx) / (kk - c));
    out.push(clause.slice(idx, idx + size));
    idx += size;
  }
  return out;
}

function mergeOrphans(chunks: WordTimestamp[][]): WordTimestamp[][] {
  const out: WordTimestamp[][] = [];
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i];
    if (c.length === 1) {
      if (out.length && !HARD_STOP.test(out[out.length - 1][out[out.length - 1].length - 1].word)) {
        out[out.length - 1] = [...out[out.length - 1], ...c];
        continue;
      }
      if (i + 1 < chunks.length) {
        chunks[i + 1] = [...c, ...chunks[i + 1]];
        continue;
      }
      if (out.length) {
        out[out.length - 1] = [...out[out.length - 1], ...c];
        continue;
      }
    }
    out.push(c);
  }
  return out;
}

/** Break a chunk into 1–2 balanced lines; each line keeps ≥ 2 words. */
function toLines(ws: WordTimestamp[]): WordTimestamp[][] {
  if (ws.length < 4 || charLen(ws) <= LINE_SPLIT_CHARS) return [ws];
  let best = 2;
  let bestScore = Infinity;
  for (let i = 2; i <= ws.length - 2; i++) {
    const a = charLen(ws.slice(0, i));
    const b = charLen(ws.slice(i));
    const score = Math.abs(a - b) + (a < b ? 0 : 1.5);
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return [ws.slice(0, best), ws.slice(best)];
}

export function buildEditorialChunks(words: WordTimestamp[]): Chunk[] {
  const raw: WordTimestamp[][] = [];
  splitSentences(words).forEach((s) => splitClauses(s).forEach((c) => raw.push(...balance(c))));
  return mergeOrphans(raw).map((ws) => ({
    words: ws,
    lines: toLines(ws),
    startSec: ws[0].startSec,
    endSec: ws[ws.length - 1].endSec,
  }));
}

export const EditorialCaptions: React.FC<{ words: WordTimestamp[] }> = ({ words }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();
  const accent = theme.accentPrimary;
  const t = frame / fps;

  const chunks = useMemo(() => buildEditorialChunks(words), [words]);
  const idx = chunks.findIndex((c, i) => {
    const next = chunks[i + 1];
    const hold = next ? Math.min(c.endSec + 0.35, next.startSec - 0.02) : c.endSec + 0.4;
    return t >= c.startSec - 0.08 && t <= hold;
  });
  if (idx < 0) return null;
  const chunk = chunks[idx];

  const enter = spring({
    frame: Math.max(0, frame - Math.floor((chunk.startSec - 0.08) * fps)),
    fps,
    config: { damping: 20, stiffness: 210, mass: 0.6 },
  });
  const fontSize = layout.isVertical ? 56 : 46;
  const longest = Math.max(...chunk.lines.map((l) => charLen(l)));
  const fitScale = layout.isVertical ? Math.min(1, 24 / Math.max(longest, 1)) : 1;
  const size = Math.round(fontSize * Math.max(0.78, fitScale));

  return (
    <div
      style={{
        position: 'absolute',
        left: layout.padX,
        right: layout.padX,
        bottom: layout.captionBottom,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: Math.round(size * 0.16),
        pointerEvents: 'none',
        opacity: interpolate(enter, [0, 1], [0, 1]),
        transform: `translateY(${interpolate(enter, [0, 1], [12, 0])}px)`,
      }}
    >
      {chunk.lines.map((line, li) => (
        <div key={li} style={{ display: 'flex', gap: Math.round(size * 0.26), whiteSpace: 'nowrap' }}>
          {line.map((w, wi) => {
            const active = t >= w.startSec - 0.04 && t <= w.endSec + 0.06;
            const spoken = t > w.endSec + 0.06;
            const sweep = interpolate(t, [w.startSec - 0.04, w.startSec + 0.12], [0, 1], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            });
            return (
              <span
                key={`${w.startSec}-${wi}`}
                style={{
                  position: 'relative',
                  display: 'inline-block',
                  fontFamily: '"Inter Display", "Inter", system-ui, sans-serif',
                  fontSize: size,
                  fontWeight: 700,
                  letterSpacing: '-0.012em',
                  lineHeight: 1.18,
                  color: active ? '#FFFFFF' : spoken ? 'rgba(240,253,250,0.96)' : 'rgba(240,253,250,0.62)',
                  textShadow: '0 3px 14px rgba(0,0,0,0.9), 0 1px 3px rgba(0,0,0,0.9)',
                }}
              >
                {active ? (
                  <span
                    style={{
                      position: 'absolute',
                      left: -8,
                      right: -8,
                      top: '14%',
                      bottom: '6%',
                      borderRadius: 8,
                      background: `${accent}38`,
                      boxShadow: `0 0 22px ${accent}40, inset 0 -3px 0 ${accent}`,
                      transform: `scaleX(${sweep})`,
                      transformOrigin: 'left center',
                      zIndex: -1,
                    }}
                  />
                ) : null}
                {w.word}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
};
