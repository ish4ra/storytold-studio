#!/usr/bin/env python3
"""Download Higgsfield keyframes/clips listed in scripts/petrov/higgsfield_jobs.json into out/petrov/."""
import json
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MAN = ROOT / "scripts/petrov/higgsfield_jobs.json"


def main(kind: str = "all") -> None:
    jobs = json.loads(MAN.read_text())
    for section in ("keyframes", "clips"):
        if kind not in ("all", section):
            continue
        dest = ROOT / "out/petrov" / section
        dest.mkdir(parents=True, exist_ok=True)
        for shot, j in sorted(jobs.get(section, {}).items()):
            url = j.get("url")
            if not url:
                continue
            ext = Path(url).suffix
            p = dest / f"{shot}{ext}"
            if p.exists() and p.stat().st_size > 0 and p.stem + ext == p.name and j.get("job_id") in (p.with_suffix(".id").read_text() if p.with_suffix(".id").exists() else ""):
                continue
            urllib.request.urlretrieve(url, p)
            p.with_suffix(".id").write_text(j["job_id"])
            print("got", p.relative_to(ROOT))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "all")
