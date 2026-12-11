#!/usr/bin/env python3
"""Download Higgsfield keyframes/clips listed in scripts/yamaguchi/higgsfield_jobs.json into out/yamaguchi/."""
import json
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MAN = ROOT / "scripts/yamaguchi/higgsfield_jobs.json"


def main(kind: str = "all") -> None:
    jobs = json.loads(MAN.read_text())
    for section in ("keyframes", "clips", "thumbnails"):
        if kind not in ("all", section):
            continue
        dest = ROOT / "out/yamaguchi" / section
        dest.mkdir(parents=True, exist_ok=True)
        for shot, j in sorted(jobs.get(section, {}).items()):
            url = j.get("url")
            if not url:
                continue
            ext = Path(url).suffix
            p = dest / f"{shot}{ext}"
            idf = p.with_suffix(".id")
            if p.exists() and p.stat().st_size > 0 and idf.exists() and idf.read_text() == j["job_id"]:
                continue
            urllib.request.urlretrieve(url, p)
            p.with_suffix(".id").write_text(j["job_id"])
            print("got", p.relative_to(ROOT))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "all")
