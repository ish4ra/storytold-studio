"""Edit decision list for the Yamaguchi 1945 Short.

Every cut is anchored to a word in the paced voiceover (out/yamaguchi/words_paced.json),
so re-pacing the VO keeps picture and narration locked together.

Sources:
  Hxx   -> Higgsfield Cinema Studio 3.0 clip (5 s, 720x1280 @ 24 fps)  out/yamaguchi/clips/Hxx.mp4
  H10B  -> the Seedance 2.5 take from the A/B test (same keyframe as H10), reused as a separate shot
  P_*   -> procedural insert rendered by scripts/yamaguchi/inserts.py (washi-paper cards, map)
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WORDS = json.loads((ROOT / "out/yamaguchi/words_paced.json").read_text())

XF = 0.25        # cross-dissolve length (s)
CLIP_LEN = 5.0   # usable source length of a Higgsfield clip (s)


def W(word: str, n: int = 1, lead: float = 0.12) -> float:
    """Start time of the n-th occurrence of `word` (exact token incl. punctuation), minus a small lead."""
    hits = [w for w in WORDS if w["word"] == word]
    return round(max(0.0, hits[n - 1]["start"] - lead), 3)


def T(word: str, n: int = 1) -> float:
    """Exact start time of a word (no lead) — for effects that must hit on the syllable."""
    return W(word, n, 0.0)


END_TAIL = 5.0   # memorial / end card after the final word

# (start_time, source, src_in, options)
# options: xfade=True      0.25 s cross-dissolve INTO this cut (otherwise hard cut)
#          speed=0.8       playback speed (<1 = slow motion; consumes dur*speed of source)
#          zoom=(x, y, z)  punch-in: centre (0-1 of frame) and zoom factor
#          overlay=name    PNG from out/yamaguchi/overlays, optional ov_at=<absolute time>
#          whiteout=t      atomic flash: ramp to pure white at absolute time t and hold
#          from_white=d    start in pure white and fade to picture over d seconds
#          pop=t           short white pop (flash frame) at absolute time t
CUTS = [
    # --- ACT 1 · HIROSHIMA, warm summer morning
    (0.0,                     "H01", 0.00, {"overlay": "hook"}),
    (W("Mitsubishi"),         "H02", 0.00, {"speed": 0.8, "overlay": "label_name"}),
    (W("At", 1),              "P_HIRO", 0.0, {}),
    (W("he", 1),              "H03", 0.40, {}),
    (W("He", 1),              "H05", 0.00, {}),
    (W("two"),                "H04", 0.30, {}),
    (W("Then..."),            "H05", 2.20, {"whiteout": T("flash.") - 0.08}),
    # --- ACT 2 · the flash, ash and ember
    (W('"Like'),              "H07", 0.00, {"from_white": 1.1}),
    (W("He", 2),              "H06", 0.00, {"overlay": "label_km", "ov_at": T("3")}),
    (W("The", 1),             "H15", 0.00, {}),
    (W("the", 2),             "H08", 0.00, {"xfade": True}),
    # --- ACT 3 · night shelter, the overnight train
    (W("After"),              "H09", 0.00, {"xfade": True}),
    (W("he", 3),              "H10", 0.00, {}),
    (W("home..."),            "P_MAP", 0.0, {"xfade": True}),
    # --- ACT 4 · NAGASAKI, the office
    (W("August", 2),          "H11", 0.00, {"xfade": True, "overlay": "label_naga"}),
    (W("he", 4),              "H12", 0.00, {}),
    (W("one", 1),             "H07", 2.85, {}),                                   # memory of the cloud
    (W("His"),                "H12", 2.95, {"speed": 0.75}),                       # the boss laughs
    (W("How"),                "H12", 0.20, {"zoom": (0.30, 0.42, 1.45)}),          # silent reaction
    (W("11:02"),              "P_NAGA", 0.0, {}),                                  # held in near-silence, clock ticking
    (W("the", 3),             "H13", 0.00, {"speed": 0.95, "pop": T("white.")}),
    # --- ACT 5 · aftermath
    (W("And", 1),             "H10B", 0.40, {"from_white": 0.9}),
    (W("He", 5),              "H14", 0.00, {"xfade": True}),
    (W("Japan"),              "P_FACT", 0.0, {}),
    (W("He", 6),              "H14", 2.30, {"speed": 0.85}),
    (W("He", 7),              "H07", 2.90, {}),
    (W("twice."),             "H13", 3.40, {}),
    (W("Will"),               "H01", 1.20, {"xfade": True}),
    (WORDS[-1]["end"] + 0.6,  "P_END", 0.0, {"xfade": True}),
]

TOTAL = round(WORDS[-1]["end"] + 0.6 + END_TAIL, 3)


def timeline():
    """Yield dicts with start, dur and source info."""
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
        need = c["src_in"] + (c["dur"] + (XF if nxt.get("xfade") else 0)) * c.get("speed", 1.0)
        if c["src"].startswith("H") and need > CLIP_LEN + 0.03:
            flag = f"  <-- needs {need:.2f}s of source"
        print(f"{c['idx']:2d} {c['start']:6.2f} +{c['dur']:4.2f}  {c['src']:7s} in {c['src_in']:.2f}"
              f"{'  XF' if c.get('xfade') else ''}{flag}")
    print(f"cuts={len(tl)} total={TOTAL:.2f}s avg={TOTAL/len(tl):.2f}s")
