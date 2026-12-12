"""Word-level .ass caption builder (karaoke-style active-word highlight, Shorts-safe placement).

Placement: centred at y = 1240 of 1920 (≈65%), clear of the bottom ~28% where Shorts / Reels /
TikTok put titles, descriptions and buttons, and inside a 900 px wide column that avoids the
right-hand action rail.
"""
from __future__ import annotations

import re
from pathlib import Path


def _ts(t: float) -> str:
    t = max(0.0, t)
    h = int(t // 3600)
    m = int(t % 3600 // 60)
    s = t % 60
    return f"{h}:{m:02d}:{s:05.2f}"


def _ass_color(hex_rgb: str, alpha: int = 0) -> str:
    h = hex_rgb.lstrip("#")
    r, g, b = h[0:2], h[2:4], h[4:6]
    return f"&H{alpha:02X}{b}{g}{r}".upper()


def chunk_words(words, max_words=3, max_chars=16, max_gap=0.45):
    chunks, cur = [], []
    for i, w in enumerate(words):
        if cur:
            text_len = sum(len(x["w"]) + 1 for x in cur) + len(w["w"])
            gap = w["s"] - cur[-1]["e"]
            prev_punct = re.search(r"[.,!?;:…—]$", cur[-1]["w"]) is not None
            if len(cur) >= max_words or text_len > max_chars or gap > max_gap or prev_punct:
                chunks.append(cur)
                cur = []
        cur.append(w)
    if cur:
        chunks.append(cur)
    return chunks


def build_ass(words, out_path, accent="#FFB020", base="#FFFFFF", font="Anton", size=92, y=1240,
              emphasis=(), emph_color=None, upper=True, end_time=None):
    """emphasis: set of lowercase stripped words that get the alt colour even when inactive."""
    emph_color = emph_color or accent
    hdr = f"""[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2
ScaledBorderAndShadow: yes
YCbCr Matrix: TV.709

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,{font},{size},{_ass_color(base)},{_ass_color(accent)},&H00000000,&H96000000,0,0,0,0,100,100,1.5,0,1,7,4,5,90,150,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines = []
    chunks = chunk_words(words)
    for ci, ch in enumerate(chunks):
        c_start = ch[0]["s"] - 0.04
        nxt = chunks[ci + 1][0]["s"] - 0.04 if ci + 1 < len(chunks) else (end_time or ch[-1]["e"] + 0.6)
        c_end = min(ch[-1]["e"] + 0.5, nxt)
        for wi, w in enumerate(ch):
            ws = c_start if wi == 0 else w["s"] - 0.03
            we = (ch[wi + 1]["s"] - 0.03) if wi + 1 < len(ch) else c_end
            parts = []
            for wj, x in enumerate(ch):
                txt = x["w"].upper() if upper else x["w"]
                txt = txt.replace("{", "(").replace("}", ")")
                key = re.sub(r"[^a-z0-9$]", "", x["w"].lower())
                if wj == wi:
                    parts.append(r"{\c" + _ass_color(accent) + r"\fscx112\fscy112}" + txt +
                                 r"{\c" + _ass_color(base) + r"\fscx100\fscy100}")
                elif key in emphasis:
                    parts.append(r"{\c" + _ass_color(emph_color) + "}" + txt + r"{\c" + _ass_color(base) + "}")
                else:
                    parts.append(txt)
            pop = r"\t(0,90,\fscx106\fscy106)\t(90,180,\fscx100\fscy100)" if wi == 0 else ""
            fade = r"\fad(60,0)" if wi == 0 else ""
            text = r"{\an5\pos(540," + str(y) + ")" + fade + pop + "}" + " ".join(parts)
            lines.append(f"Dialogue: 0,{_ts(ws)},{_ts(we)},Cap,,0,0,0,,{text}")
    Path(out_path).write_text(hdr + "\n".join(lines) + "\n", encoding="utf-8")
    return out_path
