"""Edit decision list for the Petrov 1983 Short.

Every cut is anchored to a word in the paced voiceover (out/petrov/words_paced.json),
so re-pacing the VO keeps picture and narration locked together.

Sources:
  Hxx  -> Higgsfield Cinema Studio 3.0 clip (5 s, 720x1280) out/petrov/clips/Hxx.mp4
  P_*  -> procedural insert rendered by scripts/petrov/inserts.py (amber CRT / document graphics)
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WORDS = json.loads((ROOT / "out/petrov/words_paced.json").read_text())

XF = 0.25  # cross-dissolve length (s)


def W(word: str, n: int = 1, lead: float = 0.12) -> float:
    """Start time of the n-th occurrence of `word` (exact token incl. punctuation), minus a small lead."""
    hits = [w for w in WORDS if w["word"] == word]
    return round(max(0.0, hits[n - 1]["start"] - lead), 3)


END_TAIL = 3.2  # end card length after the final word

# (start_time, source, src_in, options)
# options: xfade=True -> 0.25 s cross-dissolve INTO this cut (otherwise hard cut)
#          reverse=True, glitch=True, overlay=<name>, label=(title, subtitle)
CUTS = [
    (0.0,                    "H08", 0.20, {"overlay": "date"}),
    (W("The", 1),            "H02", 0.00, {}),
    (W("Weeks"),             "P_KAL", 0.0, {"xfade": True}),
    (W("Korean"),            "P_KALMAP", 0.0, {}),
    (W("Two"),               "P_269", 0.0, {}),
    (W("Both"),              "H07", 0.00, {}),
    (W("Serpukhov-15."),     "H01", 0.00, {"xfade": True, "label": ("SERPUKHOV-15", "Early-warning bunker · near Moscow")}),
    (W("Lieutenant"),        "H03", 0.30, {"label": ("LT. COL. STANISLAV PETROV", "Duty officer · age 44")}),
    (W("watching"),          "H04", 0.00, {}),
    (W("Just"),              "H10", 0.00, {}),
    (W("alarm.", 1, 0.25),   "H05", 0.30, {}),
    (W("missile.", 1),       "H07", 2.00, {}),
    (W("Then", 1),           "P_COUNT", 0.0, {}),
    (W("The", 2, 0.25),      "H06", 0.60, {"overlay": "start"}),
    (W("Protocol"),          "H02", 1.60, {}),
    (W("And", 1),            "H05", 1.20, {}),
    (W("He", 1, 0.35),       "H08", 2.30, {}),
    (W("The", 3),            "H09", 0.00, {}),
    (W("But"),               "H03", 3.35, {}),
    (W("Ground"),            "H11", 0.00, {"overlay": "nocontact"}),
    (W("The", 4),            "H04", 0.20, {"reverse": True, "glitch": True}),
    (W("And", 2),            "H11", 2.30, {}),
    (W("why"),               "P_FIVE", 0.0, {}),
    (W("A", 5),              "P_HUNDREDS", 0.0, {}),
    (W("So"),                "H09", 2.50, {"xfade": True}),
    (W("He", 2, 0.05),       "P_REPORT", 0.0, {}),
    (W("Then", 2),           "H10", 1.75, {"xfade": True}),
    (W("Nothing", 1, 0.05),  "H13", 0.00, {"xfade": True}),
    (W("Sunlight"),          "H12", 0.20, {"xfade": True}),
    (W("had"),               "P_SUN", 0.0, {}),
    (W("There"),             "H13", 2.30, {"xfade": True}),
    (W("He", 4),             "P_REPRIMAND", 0.0, {}),
    (W("and", 2),            "P_SECRET", 0.0, {}),
    (W("One", 2),            "H14", 0.00, {"xfade": True}),
    (W("How"),               "H12", 1.80, {"xfade": True}),
    (WORDS[-1]["end"] + 0.55, "P_END", 0.0, {"xfade": True}),
]

TOTAL = round(WORDS[-1]["end"] + 0.55 + END_TAIL, 3)


def timeline():
    """Yield dicts with start, dur and source info; validates source lengths."""
    out = []
    for i, (st, src, sin, opt) in enumerate(CUTS):
        en = CUTS[i + 1][0] if i + 1 < len(CUTS) else TOTAL
        out.append({"idx": i + 1, "start": st, "dur": round(en - st, 3), "src": src, "src_in": sin, **opt})
    return out


if __name__ == "__main__":
    tl = timeline()
    for c in tl:
        flag = ""
        nxt = tl[c["idx"]] if c["idx"] < len(tl) else {}
        if c["src"].startswith("H") and c["src_in"] + c["dur"] + (XF if nxt.get("xfade") else 0) > 5.0:
            flag = "  <-- exceeds 5s source"
        print(f"{c['idx']:2d} {c['start']:6.2f} +{c['dur']:4.2f}  {c['src']:9s} in {c['src_in']:.2f}{'  XF' if c.get('xfade') else ''}{flag}")
    print(f"cuts={len(tl)} total={TOTAL:.2f}s avg={TOTAL/len(tl):.2f}s")
