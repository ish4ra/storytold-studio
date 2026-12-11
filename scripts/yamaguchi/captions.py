#!/usr/bin/env python3
"""Word-by-word kinetic captions (ASS) for FFmpeg's `ass` filter.

Spec: Inter ExtraBold, 2-4 words per line, centred at 66% from top, 90 px side margins,
white text, active word in ember-amber #FFB300, 3 px black outline + soft drop shadow.
Output: out/yamaguchi/captions.ass
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
P = ROOT / "out/yamaguchi"
W, H = 1080, 1920
Y = int(H * 0.66)
FONT_SIZE = 68
MAX_PX = 880          # 1080 - 2 x 90 px safe margins, minus a little slack
_FONT = None
HL = r"&H00B3FF&"    # #FFB300 in ASS BGR
WHITE = r"&HFFFFFF&"


def ts(t: float) -> str:
    t = max(0.0, t)
    h, m = int(t // 3600), int(t % 3600 // 60)
    return f"{h}:{m:02d}:{t % 60:05.2f}"


# Spoken-number tokens merged into numerals for readability (timing spans all merged words).
MERGES: list = []   # numbers are already digits in this script ("1945", "8:15", "11:02 a.m.")


def display_tokens(words: list[dict]) -> list[dict]:
    out, i = [], 0
    while i < len(words):
        for src, rep in MERGES:
            if [w["word"] for w in words[i:i + len(src)]] == src:
                out.append({"word": rep, "start": words[i]["start"], "end": words[i + len(src) - 1]["end"]})
                i += len(src)
                break
        else:
            out.append(dict(words[i])); i += 1
    return out


def px(words: list[dict]) -> float:
    global _FONT
    if _FONT is None:
        from PIL import ImageFont
        _FONT = ImageFont.truetype("/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf", FONT_SIZE)
    txt = " ".join(clean(w["word"]) for w in words)
    return _FONT.getlength(txt) + len(txt)  # + ASS spacing 1


def _chunk(clause: list[dict]) -> list[list[dict]]:
    """Optimal split: 2-4 words per line, each line <= MAX_PX; fewest lines, then most balanced.
    Falls back to allowing 1-word lines only if no valid split exists."""
    from functools import lru_cache
    n = len(clause)

    def solve(min_words: int):
        @lru_cache(None)
        def best(i: int):
            if i == n:
                return (0, 0.0, ())
            out = None
            for k in range(min_words, 5):
                if i + k > n:
                    break
                w = px(clause[i:i + k])
                if w > MAX_PX and k > 1:
                    continue
                rest = best(i + k)
                if rest is None:
                    continue
                cand = (rest[0] + 1, max(rest[1], w), (k,) + rest[2])
                if out is None or cand[:2] < out[:2]:
                    out = cand
            return out
        return best(0)

    res = solve(2)
    if res is None:
        return None

    chunks, i = [], 0
    for k in res[2]:
        chunks.append(clause[i:i + k]); i += k
    return chunks


def group(words: list[dict]) -> list[list[dict]]:
    words = display_tokens(words)
    clauses, cur = [], []
    for w in words:
        cur.append(w)
        if re.search(r"[.,:?!][\"”]?$", w["word"]):
            clauses.append(cur); cur = []
    if cur:
        clauses.append(cur)
    # single-word clauses ("Hiroshima.", "Again.") lead into the next clause
    merged: list[list[dict]] = []
    carry: list[dict] = []
    for cl in clauses:
        cl = carry + cl; carry = []
        if len(cl) == 1 and merged and merged[-1][-1]["word"].endswith(":"):
            merged[-1] += cl; continue
        if (len(cl) == 1 and merged and not cl[0]["word"].endswith("...")
                and re.search(r"[.?!][\"”]?$", merged[-1][-1]["word"]) and cl[0]["word"].endswith(".")
                and not re.match(r"^\d", cl[0]["word"])):
            merged[-1] += cl; continue          # "And survives. Again." stays together
        if len(cl) == 1:
            carry = cl; continue
        merged.append(cl)
    if carry:
        merged[-1] += carry
    groups: list[list[dict]] = []
    i = 0
    while i < len(merged):
        cl = merged[i]
        ch = _chunk(cl)
        while ch is None and i + 1 < len(merged):   # no valid 2-4 word split: flow into next clause
            i += 1
            cl = cl + merged[i]
            ch = _chunk(cl)
        groups.extend(ch or [cl])
        i += 1
    return groups


def clean(word: str) -> str:
    return word.upper().replace("\\", "").replace('"', "")


def main() -> None:
    words = json.loads((P / "words_paced.json").read_text())
    groups = group(words)
    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,Inter ExtraBold,{FONT_SIZE},&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,0,0,0,0,100,100,1,0,1,3,0,5,90,90,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    ev = []
    for gi, g in enumerate(groups):
        g_start = g[0]["start"]
        nxt = groups[gi + 1][0]["start"] if gi + 1 < len(groups) else g[-1]["end"] + 0.6
        g_end = nxt if nxt - g[-1]["end"] < 0.5 else g[-1]["end"] + 0.25
        # soft drop shadow layer for the whole line
        plain = " ".join(clean(w["word"]) for w in g)
        ev.append(f"Dialogue: 0,{ts(g_start)},{ts(g_end)},Cap,,0,0,0,,"
                  f"{{\\pos({W // 2 + 4},{Y + 7})\\1c&H000000&\\3c&H000000&\\1a&H70&\\3a&H70&\\bord7\\blur9}}{plain}")
        for wi, w in enumerate(g):
            st = g_start if wi == 0 else w["start"]
            en = g[wi + 1]["start"] if wi + 1 < len(g) else g_end
            parts = []
            for wj, x in enumerate(g):
                col = HL if wj == wi else WHITE
                parts.append(f"{{\\1c{col}}}{clean(x['word'])}")
            ev.append(f"Dialogue: 1,{ts(st)},{ts(en)},Cap,,0,0,0,,{{\\pos({W // 2},{Y})\\blur0.6}}" + " ".join(parts))
    (P / "captions.ass").write_text(header + "\n".join(ev) + "\n", encoding="utf-8")
    print(f"captions: {len(groups)} lines, sizes {sorted(set(len(g) for g in groups))}")
    for g in groups[:12]:
        print("  ", " ".join(w["word"] for w in g))


if __name__ == "__main__":
    main()
