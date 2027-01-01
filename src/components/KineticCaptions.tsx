import React, { useEffect, useMemo, useState } from 'react';
import { continueRender, delayRender, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { CaptionStyle, WordTimestamp } from '../types/episode';
import { getSafeLayout, useStoryTheme } from '../theme';
import { useDocumentary } from '../documentary';

interface KineticCaptionsProps {
  words: WordTimestamp[];
  /** Scene cuts in seconds. Documentary subtitles never run across one. */
  cuts?: number[];
}

interface CaptionPhrase {
  words: WordTimestamp[];
  startSec: number;
  endSec: number;
}

const MAX_GAP_SEC = 0.55;

function groupIntoPhrases(words: WordTimestamp[], maxWords: number): CaptionPhrase[] {
  const phrases: CaptionPhrase[] = [];
  let current: WordTimestamp[] = [];

  for (const w of words) {
    const prev = current[current.length - 1];
    const gap = prev ? w.startSec - prev.endSec : 0;
    const prevHardStop = prev ? /[.!?—]$/.test(prev.word) : false;
    const prevSoftPause = prev ? /[,;:]$/.test(prev.word) && current.length >= 2 : false;

    if (
      current.length > 0 &&
      (current.length >= maxWords || gap > MAX_GAP_SEC || prevHardStop || prevSoftPause)
    ) {
      phrases.push({
        words: current,
        startSec: current[0].startSec,
        endSec: current[current.length - 1].endSec,
      });
      current = [];
    }
    current.push(w);
  }

  if (current.length > 0) {
    phrases.push({
      words: current,
      startSec: current[0].startSec,
      endSec: current[current.length - 1].endSec,
    });
  }

  return phrases;
}

/**
 * v4: never show a lone single-word caption. A 1-word phrase joins its previous
 * neighbour (if that stays within maxWords + 1), otherwise the next one.
 */
function mergeOrphans(phrases: CaptionPhrase[], maxWords: number): CaptionPhrase[] {
  const out: CaptionPhrase[] = phrases.map((p) => ({ ...p, words: [...p.words] }));
  let i = 0;
  while (i < out.length) {
    if (out[i].words.length === 1 && out.length > 1) {
      const prev = out[i - 1];
      const next = out[i + 1];
      const target =
        prev && prev.words.length + 1 <= maxWords + 1 ? prev : next ?? prev;
      if (target === prev) {
        prev.words.push(...out[i].words);
        prev.endSec = out[i].endSec;
      } else {
        next.words.unshift(...out[i].words);
        next.startSec = out[i].startSec;
      }
      out.splice(i, 1);
      continue;
    }
    i++;
  }
  return out;
}

/**
 * Split a phrase into display lines so no line ever holds a single orphan word:
 * one line if it fits, otherwise two balanced lines of >= 2 words each.
 */
function balanceLines<T extends { word: string }>(
  words: T[],
  fits: (chars: number) => boolean
): T[][] {
  const chars = (ws: T[]) => ws.reduce((n, w) => n + w.word.length, 0) + Math.max(0, ws.length - 1);
  if (words.length < 4 || fits(chars(words))) return [words];
  let best = 2;
  let bestDiff = Infinity;
  for (let k = 2; k <= words.length - 2; k++) {
    const diff = Math.abs(chars(words.slice(0, k)) - chars(words.slice(k)));
    if (diff < bestDiff) {
      bestDiff = diff;
      best = k;
    }
  }
  return [words.slice(0, best), words.slice(best)];
}

/** Spelled-out initialisms ("M R I", written that way for the narrator) are displayed as one word: "MRI" */
function mergeInitialisms(words: WordTimestamp[]): WordTimestamp[] {
  const out: WordTimestamp[] = [];
  for (let i = 0; i < words.length; ) {
    let j = i;
    while (j < words.length && /^[A-Z]$/.test(words[j].word)) j++;
    // The last letter may carry punctuation ("M R I.")
    if (j > i && j < words.length && /^[A-Z][.,?!;:]$/.test(words[j].word)) j++;
    if (j - i >= 3) {
      const run = words.slice(i, j);
      out.push({ ...run[0], word: run.map((w) => w.word).join(''), endSec: run[run.length - 1].endSec });
      i = j;
    } else {
      out.push(words[i++]);
    }
  }
  return out;
}

type V4CaptionStyle = 'cinema-serif' | 'bold-kinetic' | 'netflix-clean' | 'noir-minimal' | 'editorial-highlight';

const V4_STYLES: ReadonlySet<CaptionStyle> = new Set<CaptionStyle>([
  'cinema-serif',
  'bold-kinetic',
  'netflix-clean',
  'noir-minimal',
  'editorial-highlight',
]);

/**
 * Word-by-word kinetic captions. Legacy v3 styles (glass-pill, cinema-subtitle, bold-impact,
 * archival-bar, viral-pop) keep their original renderer; the 5 v4 styles use `V4Captions`.
 */
/** Bundled Playfair Display for `cinema-serif` with `captionPop`: frames wait for it, so it never falls back to a system serif */
let serifFace: Promise<unknown> | undefined;
const SerifFace: React.FC = () => {
  const [handle] = useState(() => delayRender('Loading Playfair Display'));
  useEffect(() => {
    serifFace ??= new FontFace('Playfair Display', `url(${staticFile('fonts/playfair-display/playfair-display-latin-800-normal.woff2')}) format('woff2')`, { weight: '800' })
      .load()
      .then((f) => (document.fonts as unknown as { add: (x: FontFace) => void }).add(f));
    serifFace.then(() => continueRender(handle));
  }, [handle]);
  return null;
};

export const KineticCaptions: React.FC<KineticCaptionsProps> = ({ words, cuts }) => {
  const theme = useStoryTheme();
  const isDoc = useDocumentary();
  if (isDoc && theme.captionStyle === 'cinema-subtitle') {
    return <DocSubtitles words={words} cuts={cuts} />;
  }
  if (V4_STYLES.has(theme.captionStyle)) {
    return (
      <>
        {theme.captionStyle === 'cinema-serif' && theme.captionPop ? <SerifFace /> : null}
        <V4Captions words={words} styleMode={theme.captionStyle as V4CaptionStyle} />
      </>
    );
  }
  return <LegacyKineticCaptions words={words} />;
};

/** Characters per subtitle line, the usual broadcast limit */
const SUB_LINE = 42;
const textLen = (ws: WordTimestamp[]) => ws.reduce((n, w) => n + w.word.length + 1, -1);

/**
 * Broadcast subtitles: whole sentences on one or two lines. Long sentences break at a comma where they can; very short
 * ones ("Nyos. Cha.") share a card, so no card ever holds a single word. No card crosses a scene cut (`cuts`, seconds).
 */
export function subtitleCards(words: WordTimestamp[], cuts: number[] = []): CaptionPhrase[] {
  const cutIn = (a: number, b: number) => cuts.find((c) => c > a - 0.02 && c <= b);
  const max = SUB_LINE * 2 - 4;
  const cards: WordTimestamp[][] = [];
  let cur: WordTimestamp[] = [];
  const flush = () => {
    if (!cur.length) return;
    const parts = Math.ceil(textLen(cur) / max);
    let rest = cur;
    for (let p = parts; p > 1; p--) {
      const want = textLen(rest) / p;
      let best = 2, cost = Infinity;
      for (let k = 2; k <= rest.length - 2; k++) {
        const head = textLen(rest.slice(0, k)), tail = textLen(rest.slice(k));
        if (head > max || (p === 2 && tail > max)) continue;
        const end = rest[k - 1].word;
        const c = Math.abs(head - want) - (/[,;:]$/.test(end) ? 22 : 0) + (/^(a|an|the|of|to|in|on|and|his|its|was|by)$/i.test(end) ? 14 : 0);
        if (c < cost) [best, cost] = [k, c];
      }
      cards.push(rest.slice(0, best));
      rest = rest.slice(best);
    }
    cards.push(rest);
    cur = [];
  };
  words.forEach((w, i) => {
    cur.push(w);
    const next = words[i + 1];
    if (!next || /[.!?]["'”’]?$/.test(w.word) && !/^(U\.S|Mr|Dr)\.$/.test(w.word) || next.startSec - w.endSec > 1.2) flush();
  });
  const out: WordTimestamp[][] = [];
  cards.forEach((c) => {
    const prev = out[out.length - 1];
    const near = prev && c[0].startSec - prev[prev.length - 1].endSec < 1.0 && cutIn(prev[prev.length - 1].endSec, c[0].startSec) === undefined;
    if (near && (c.length <= 2 || prev.length <= 1) && textLen(prev) + textLen(c) < max) prev.push(...c);
    else out.push([...c]);
  });
  return out.map((c, i) => {
    const next = out[i + 1], end = c[c.length - 1].endSec;
    // Hold through short gaps so the subtitle never flickers
    const hold = next ? Math.min(end + 0.7, next[0].startSec - 0.07) : end + 0.9;
    const start = c[0].startSec - 0.08;
    return { words: c, startSec: cutIn(start, c[0].startSec) ?? start, endSec: cutIn(end, hold) ?? Math.max(end, hold) };
  });
}

/** Two even lines, broken at a comma where possible and never inside a name or a date */
function subtitleLines(ws: WordTimestamp[], max: number): WordTimestamp[][] {
  if (textLen(ws) <= max) return [ws];
  let best: WordTimestamp[][] = balanceLines(ws, (n) => n <= max), cost = Infinity;
  for (let k = 1; k < ws.length; k++) {
    const a = ws.slice(0, k), b = ws.slice(k), la = textLen(a), lb = textLen(b);
    if (Math.max(la, lb) > max + 3) continue;
    const end = ws[k - 1].word, next = ws[k].word;
    let c = Math.abs(la - lb) + (la > lb ? 2 : 0);
    if (/[,;:.?]$/.test(end)) c -= 12;
    else if (/^[A-Z0-9]/.test(end) && /^[A-Z0-9]/.test(next)) c += 26;
    else if (/^[\d,]+$/.test(end)) c += 14;
    if (/^(a|an|the|of|to|in|on|at|and|his|its|was|by|for|from|is)$/i.test(end)) c += 9;
    if (c < cost) [best, cost] = [[a, b], c];
  }
  return best;
}

/** Clean 16:9 documentary subtitles: white, still, no word highlight */
const DocSubtitles: React.FC<KineticCaptionsProps> = ({ words, cuts }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const cards = useMemo(() => subtitleCards(words, cuts), [words, cuts]);
  const t = frame / fps;
  const card = cards.find((c) => t >= c.startSec && t < c.endSec);
  const scrim = <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: layout.isVertical ? layout.captionBottom + 200 : 250, background: 'linear-gradient(180deg, rgba(12,10,9,0) 0%, rgba(12,10,9,0.42) 45%, rgba(12,10,9,0.72) 100%)' }} />;
  if (!card) return scrim;
  const lines = subtitleLines(card.words, layout.isVertical ? 30 : SUB_LINE);
  const opacity = interpolate(t, [card.startSec, card.startSec + 0.1, card.endSec - 0.07, card.endSec], [0, 1, 1, 0], clampOpts);
  return (
    <>
    {/* Steady shade so white type reads over any picture */}
    {scrim}
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: layout.isVertical ? layout.captionBottom : 62, textAlign: 'center', opacity, pointerEvents: 'none' }}>
      {lines.map((l, i) => (
        <div
          key={i}
          style={{
            fontFamily: CLEAN_SANS, fontSize: 42, fontWeight: 500, lineHeight: 1.28, letterSpacing: '0.002em', color: '#F7F5F1', whiteSpace: 'nowrap',
            textShadow: '0 0 3px rgba(0,0,0,0.95), 0 2px 5px rgba(0,0,0,0.9), 0 0 22px rgba(0,0,0,0.65)',
          }}
        >
          {l.map((w) => w.word).join(' ')}
        </div>
      ))}
    </div>
    </>
  );
};

const LegacyKineticCaptions: React.FC<KineticCaptionsProps> = ({ words }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();
  const accentHex = theme.accentPrimary;
  const styleMode = theme.captionStyle;
  const currentSec = frame / fps;

  // Tighter 3-word chunks in viral-pop mode so captions change rapidly every ~0.8-1.2s
  const maxWords = styleMode === 'viral-pop' ? 3 : 4;
  const phrases = useMemo(() => groupIntoPhrases(words, maxWords), [words, maxWords]);
  const activePhrase = phrases.find(
    (p) => currentSec >= p.startSec - 0.06 && currentSec <= p.endSec + 0.18
  );

  if (!activePhrase) {
    return null;
  }

  const phraseStartFrame = Math.floor(activePhrase.startSec * fps);
  const enterProgress = spring({
    frame: Math.max(0, frame - phraseStartFrame),
    fps,
    config:
      styleMode === 'viral-pop'
        ? { damping: 12, stiffness: 320, mass: 0.45 }
        : { damping: 18, stiffness: 260, mass: 0.55 },
  });

  const translateY = interpolate(enterProgress, [0, 1], [styleMode === 'viral-pop' ? 20 : 14, 0]);
  const enterScale =
    styleMode === 'viral-pop' ? interpolate(enterProgress, [0, 1], [0.88, 1]) : 1;
  const opacity = interpolate(enterProgress, [0, 1], [0, 1]);

  const containerStyle: React.CSSProperties =
    styleMode === 'cinema-subtitle' || styleMode === 'viral-pop'
      ? {
          display: 'inline-flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          alignItems: 'baseline',
          gap: styleMode === 'viral-pop' ? '14px 28px' : '10px 18px',
          padding: '10px 20px',
          maxWidth: layout.isVertical ? '94%' : '76%',
        }
      : styleMode === 'archival-bar'
        ? {
            display: 'inline-flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            alignItems: 'baseline',
            gap: '8px 13px',
            padding: layout.isVertical ? '14px 26px' : '12px 26px',
            borderRadius: 4,
            background: 'rgba(10, 8, 6, 0.88)',
            borderTop: `2px solid ${accentHex}`,
            borderBottom: `1px solid ${theme.borderSubtle}`,
            maxWidth: layout.isVertical ? '94%' : '76%',
          }
        : styleMode === 'bold-impact'
          ? {
              display: 'inline-flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              alignItems: 'baseline',
              gap: '10px 16px',
              padding: '12px 22px',
              maxWidth: layout.isVertical ? '94%' : '78%',
            }
          : {
              display: 'inline-flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              alignItems: 'baseline',
              gap: '10px 16px',
              padding: layout.isVertical ? '18px 28px' : '14px 28px',
              borderRadius: 16,
              background: theme.bgCard,
              border: `1px solid ${theme.borderSubtle}`,
              boxShadow: '0 14px 40px rgba(0, 0, 0, 0.55)',
              maxWidth: layout.isVertical ? '94%' : '76%',
            };

  return (
    <div
      style={{
        position: 'absolute',
        left: layout.padX,
        right: layout.padX,
        bottom: layout.captionBottom,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        transform: `translateY(${translateY}px) scale(${enterScale})`,
        opacity,
      }}
    >
      <div style={containerStyle}>
        {activePhrase.words.map((w, i) => {
          const isActive = currentSec >= w.startSec - 0.03 && currentSec <= w.endSec + 0.08;
          const isSpoken = currentSec > w.endSec + 0.08;

          let wordScale = 1.0;
          if (isActive) {
            if (styleMode === 'viral-pop') {
              const wordPop = spring({
                frame: Math.max(0, frame - Math.floor(w.startSec * fps)),
                fps,
                config: { damping: 16, stiffness: 320, mass: 0.45 },
              });
              wordScale = interpolate(wordPop, [0, 1], [1.0, 1.09]);
            } else {
              wordScale = styleMode === 'bold-impact' ? 1.1 : 1.04;
            }
          }

          return (
            <span
              key={`${w.word}-${w.startSec}-${i}`}
              style={{
                fontFamily:
                  styleMode === 'archival-bar'
                    ? theme.fontMono
                    : styleMode === 'cinema-subtitle'
                      ? theme.fontDisplay
                      : theme.fontDisplay,
                fontSize:
                  styleMode === 'viral-pop'
                    ? layout.captionSize + 8
                    : styleMode === 'bold-impact'
                      ? layout.captionSize + 6
                      : styleMode === 'archival-bar'
                        ? layout.captionSize - 6
                        : layout.captionSize,
                fontWeight: styleMode === 'viral-pop' ? 900 : styleMode === 'cinema-subtitle' ? 700 : 800,
                textTransform:
                  styleMode === 'bold-impact' || styleMode === 'viral-pop' ? 'uppercase' : 'none',
                lineHeight: 1.16,
                letterSpacing:
                  styleMode === 'viral-pop' || styleMode === 'bold-impact' ? '0.02em' : '-0.01em',
                color: isActive
                  ? accentHex
                  : isSpoken
                    ? theme.textPrimary
                    : styleMode === 'cinema-subtitle' || styleMode === 'viral-pop'
                      ? 'rgba(250, 248, 245, 0.85)'
                      : 'rgba(248, 250, 252, 0.58)',
                textShadow:
                  styleMode === 'viral-pop'
                    ? isActive
                      ? `0 0 26px ${accentHex}AA, 0 4px 0 rgba(0,0,0,0.95), 0 8px 20px rgba(0,0,0,0.95)`
                      : '0 4px 0 rgba(0,0,0,0.95), 0 8px 18px rgba(0,0,0,0.92)'
                    : isActive
                      ? `0 0 22px ${accentHex}66, 0 4px 16px rgba(0,0,0,0.95)`
                      : '0 4px 16px rgba(0,0,0,0.96), 0 1px 4px rgba(0,0,0,0.95)',
                transform:
                  styleMode === 'viral-pop' && isActive
                    ? `translateY(-4px) scale(${wordScale})`
                    : `scale(${wordScale})`,
                padding: styleMode === 'viral-pop' ? '0 3px' : undefined,
                display: 'inline-block',
              }}
            >
              {w.word}
            </span>
          );
        })}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// v4.0 Caption Styles
// ---------------------------------------------------------------------------
interface V4CaptionSpec {
  maxWords: number;
  fontFamily: string;
  fontWeight: number;
  /** Added to layout.captionSize */
  sizeDelta: number;
  uppercase: boolean;
  letterSpacing: string;
  gap: string;
  /** Extra offset added to layout.captionBottom */
  bottomDelta: number;
}

const SERIF = '"Playfair Display", "Iowan Old Style", "Georgia", "Times New Roman", serif';
const CLEAN_SANS = '"Inter", "SF Pro Display", "Helvetica Neue", "Segoe UI", system-ui, sans-serif';
const CONDENSED =
  '"Bebas Neue", "Oswald", "Anton", "League Gothic", Impact, "Arial Narrow", "Roboto Condensed", sans-serif';

const V4_CAPTION_SPECS: Record<V4CaptionStyle, V4CaptionSpec> = {
  'cinema-serif': {
    maxWords: 5,
    fontFamily: SERIF,
    fontWeight: 600,
    sizeDelta: -2,
    uppercase: false,
    letterSpacing: '0.005em',
    gap: '6px 14px',
    bottomDelta: 0,
  },
  'bold-kinetic': {
    maxWords: 3,
    fontFamily: CONDENSED,
    fontWeight: 900,
    sizeDelta: 14,
    uppercase: true,
    letterSpacing: '0.01em',
    gap: '4px 18px',
    bottomDelta: 10,
  },
  'netflix-clean': {
    maxWords: 5,
    fontFamily: CLEAN_SANS,
    fontWeight: 500,
    sizeDelta: -8,
    uppercase: false,
    letterSpacing: '0',
    gap: '4px 11px',
    bottomDelta: -20,
  },
  'noir-minimal': {
    maxWords: 4,
    fontFamily: CLEAN_SANS,
    fontWeight: 600,
    sizeDelta: -14,
    uppercase: true,
    letterSpacing: '0.22em',
    gap: '10px 22px',
    bottomDelta: 0,
  },
  'editorial-highlight': {
    maxWords: 4,
    fontFamily: CLEAN_SANS,
    fontWeight: 700,
    sizeDelta: -4,
    uppercase: false,
    letterSpacing: '-0.005em',
    gap: '6px 2px',
    bottomDelta: 0,
  },
};

const clampOpts = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** 0→1→0 smooth activation level of a word (no springs = no bounce) */
function wordLevel(t: number, w: WordTimestamp, attack = 0.08, release = 0.1): number {
  const s = w.startSec;
  const e = Math.max(w.endSec, s + 0.02);
  return interpolate(t, [s - 0.04, s - 0.04 + attack, e, e + release], [0, 1, 1, 0], clampOpts);
}

/** noir-minimal: one keyword per phrase — a number-bearing word, else the longest 5+ letter word */
function pickKeywordIndex(phrase: CaptionPhrase): number {
  const clean = phrase.words.map((w) => w.word.replace(/[^\p{L}\p{N}]/gu, ''));
  const numeric = clean.findIndex((c) => /\d/.test(c));
  if (numeric >= 0) return numeric;
  let best = -1;
  let bestLen = 4;
  clean.forEach((c, i) => {
    if (c.length > bestLen) {
      best = i;
      bestLen = c.length;
    }
  });
  return best;
}

const V4Captions: React.FC<{ words: WordTimestamp[]; styleMode: V4CaptionStyle }> = ({ words, styleMode }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const layout = getSafeLayout(width, height);
  const theme = useStoryTheme();
  const spec = V4_CAPTION_SPECS[styleMode];
  const t = frame / fps;

  const phrases = useMemo(
    () => mergeOrphans(groupIntoPhrases(mergeInitialisms(words), spec.maxWords), spec.maxWords),
    [words, spec.maxWords]
  );
  const activePhrase = phrases.find((p) => t >= p.startSec - 0.06 && t <= p.endSec + 0.22);
  if (!activePhrase) return null;

  const enter = spring({
    frame: Math.max(0, frame - Math.floor(activePhrase.startSec * fps)),
    fps,
    config: { damping: 26, stiffness: 210, mass: 0.6, overshootClamping: true },
  });
  const exit = interpolate(t, [activePhrase.endSec + 0.1, activePhrase.endSec + 0.22], [1, 0], clampOpts);
  const opacity = Math.min(enter, exit);
  const translateY = interpolate(enter, [0, 1], [styleMode === 'cinema-serif' ? 10 : 8, 0]);

  const pop = styleMode === 'bold-kinetic' ? theme.captionPop : undefined;
  // cinema-serif on a bright stage: heavier bundled serif, crisp dark outline, stronger active word
  const serifPop = styleMode === 'cinema-serif' ? theme.captionPop : undefined;
  const baseFontSize = layout.captionSize + spec.sizeDelta + (pop ? 16 : serifPop ? 14 : 0);
  const keywordIdx = styleMode === 'noir-minimal' ? pickKeywordIndex(activePhrase) : -1;
  const accent = pop ?? theme.accentPrimary;
  const keywordColor = theme.accentOverridden ? theme.accentPrimary : theme.accentAlert;

  // Explicit balanced lines that never wrap, so no line ever holds a lone word
  // (short phrases shrink to fit one line instead of breaking 2+1)
  const balanced = true;
  // editorial-highlight pads every word for its pill: 12 px each side plus the 2 px gap
  const wordPad = styleMode === 'editorial-highlight' ? 26 : 0;
  const availWidth = (width - layout.padX * 2) * (layout.isVertical ? 0.92 : 0.74) - 32;
  const trackingEm = parseFloat(spec.letterSpacing) || 0;
  const charWidth = (size: number) => size * ((pop ? 0.52 : spec.uppercase ? 0.66 : 0.56) + trackingEm);
  const fitsAt = (size: number) => (chars: number, count = activePhrase.words.length) =>
    chars * charWidth(size) + count * wordPad <= availWidth;
  let fontSize = baseFontSize;
  let lines: WordTimestamp[][] = [activePhrase.words];
  if (balanced) {
    lines = balanceLines(activePhrase.words, fitsAt(baseFontSize));
    const lineChars = (ln: WordTimestamp[]) => ln.reduce((n, w) => n + w.word.length, 0) + ln.length - 1;
    while (fontSize > baseFontSize * 0.7 && !lines.every((ln) => fitsAt(fontSize)(lineChars(ln), ln.length))) fontSize -= 1;
  }

  const containerStyle: React.CSSProperties = {
    display: 'inline-flex',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'baseline',
    gap: spec.gap,
    maxWidth: layout.isVertical ? '92%' : '74%',
    padding: styleMode === 'netflix-clean' ? '18px 44px' : '8px 16px',
    background:
      styleMode === 'netflix-clean'
        ? 'radial-gradient(ellipse at center, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.34) 55%, rgba(0,0,0,0) 80%)'
        : undefined,
  };

  return (
    <div
      style={{
        position: 'absolute',
        left: layout.padX,
        right: layout.padX,
        bottom: layout.captionBottom + spec.bottomDelta + ((pop || serifPop) && layout.isVertical ? 75 : 0),
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        opacity,
        transform: `translateY(${translateY.toFixed(2)}px)`,
      }}
    >
      <div
        style={
          balanced
            ? { ...containerStyle, flexDirection: 'column', flexWrap: 'nowrap', alignItems: 'center' }
            : containerStyle
        }
      >
        {(balanced ? lines : [activePhrase.words]).map((lineWords, li, all) => {
          const offset = all.slice(0, li).reduce((n, ln) => n + ln.length, 0);
          const rendered = lineWords.map((w, j) => {
          const i = offset + j;
          // The pill hands over cleanly: never two highlighted words at once
          const level = styleMode === 'editorial-highlight' ? wordLevel(t, w, 0.06, 0.02) : wordLevel(t, w);
          const spoken = t > w.endSec + 0.1;
          const reached = spoken || level > 0;
          const base: React.CSSProperties = {
            fontFamily: spec.fontFamily,
            fontWeight: spec.fontWeight,
            fontSize,
            lineHeight: 1.18,
            letterSpacing: spec.letterSpacing,
            textTransform: spec.uppercase ? 'uppercase' : 'none',
            display: 'inline-block',
            position: 'relative',
          };
          const key = `${w.word}-${w.startSec}-${i}`;

          switch (styleMode) {
            case 'cinema-serif':
              if (serifPop)
                return (
                  <span
                    key={key}
                    style={{
                      ...base,
                      fontWeight: 800,
                      color: level > 0.5 ? serifPop : '#FEF3C7',
                      WebkitTextStroke: `${Math.round(fontSize * 0.15)}px #141A28`,
                      strokeLinejoin: 'round',
                      paintOrder: 'stroke fill',
                      textShadow: '0 5px 14px rgba(10,14,24,0.60)',
                    }}
                  >
                    {w.word}
                  </span>
                );
              return (
                <span
                  key={key}
                  style={{
                    ...base,
                    color: level > 0.5 ? '#E3C27A' : '#F3E9D8',
                    opacity: reached ? 1 : 0.74,
                    textShadow: `0 2px 14px rgba(0,0,0,0.85), 0 1px 3px rgba(0,0,0,0.9)${level > 0.5 ? ', 0 0 22px rgba(227,194,122,0.35)' : ''}`,
                  }}
                >
                  {w.word}
                </span>
              );
            case 'bold-kinetic':
              return (
                <span
                  key={key}
                  style={{
                    ...base,
                    fontStretch: 'condensed',
                    color: level > 0.5 ? accent : '#FFFFFF',
                    WebkitTextStroke: pop ? `${Math.round(fontSize * 0.17)}px #0B1120` : '3px #000000',
                    strokeLinejoin: pop ? 'round' : undefined,
                    paintOrder: 'stroke fill',
                    textShadow: `0 4px 12px rgba(0,0,0,0.75)${level > 0.3 ? `, 0 0 ${Math.round(18 * level)}px ${accent}66` : ''}`,
                    transform: `scale(${(1 + (theme.captionSteadyPop ? Math.min(0.08, 16 / (w.word.length * fontSize * 0.6)) : 0.08) * level).toFixed(4)})`,
                    transformOrigin: 'center bottom',
                  }}
                >
                  {w.word}
                </span>
              );
            case 'netflix-clean':
              return (
                <span
                  key={key}
                  style={{
                    ...base,
                    color: '#FFFFFF',
                    opacity: reached ? 1 : 0.86,
                    textShadow: '0 1px 4px rgba(0,0,0,0.65)',
                  }}
                >
                  {w.word}
                </span>
              );
            case 'noir-minimal':
              return (
                <span
                  key={key}
                  style={{
                    ...base,
                    color: i === keywordIdx ? keywordColor : '#F4F4F5',
                    opacity: reached ? 1 : 0.55,
                    textShadow: '0 2px 16px rgba(0,0,0,0.95)',
                  }}
                >
                  {w.word}
                </span>
              );
            case 'editorial-highlight':
            default:
              return (
                <span key={key} style={{ ...base, padding: '2px 12px', color: '#FFFFFF' }}>
                  <span
                    style={{
                      position: 'absolute',
                      inset: 0,
                      borderRadius: 12,
                      background: theme.captionPillAccent
                        ? `linear-gradient(180deg, ${accent}66 0%, ${accent}2E 100%), rgba(9, 16, 18, 0.80)`
                        : 'linear-gradient(180deg, rgba(58, 64, 78, 0.78) 0%, rgba(22, 26, 34, 0.82) 100%)',
                      backdropFilter: 'blur(12px)',
                      border: theme.captionPillAccent ? `2px solid ${accent}E6` : '1.5px solid rgba(255,255,255,0.30)',
                      boxShadow: theme.captionPillAccent
                        ? `0 10px 26px rgba(0,0,0,0.55), 0 0 22px ${accent}59, inset 0 1px 0 rgba(255,255,255,0.22)`
                        : '0 10px 26px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.18)',
                      opacity: level,
                      transform: `scale(${(0.9 + 0.1 * level).toFixed(4)})`,
                    }}
                  />
                  <span
                    style={{
                      position: 'relative',
                      textShadow: '0 2px 10px rgba(0,0,0,0.85)',
                      opacity: reached ? 1 : 0.8,
                    }}
                  >
                    {w.word}
                  </span>
                </span>
              );
          }
          });
          return balanced ? (
            <div
              key={`line-${li}`}
              style={{
                display: 'flex',
                flexWrap: 'nowrap',
                justifyContent: 'center',
                // bold-kinetic pops the active word (scale), so keep a font-relative gap that it can't eat
                gap: styleMode === 'bold-kinetic' ? `${Math.round(fontSize * (pop ? 0.34 : 0.4))}px` : serifPop ? `${Math.round(fontSize * 0.30)}px` : spec.gap.split(' ').pop(),
              }}
            >
              {rendered}
            </div>
          ) : (
            <React.Fragment key={`line-${li}`}>{rendered}</React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
