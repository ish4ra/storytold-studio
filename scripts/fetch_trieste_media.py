#!/usr/bin/env python3
"""
Fetches 100% verified Public Domain archival photos & 16mm US Navy video footage
for the Bathyscaphe Trieste (1960) Mariana Trench episode into public/archival/trieste/.

Sources (all US Federal Government / Public Domain Mark 1.0 — zero copyright risk):
  - Photos (Wikimedia Commons API -> US Navy Naval History & Heritage Command / NOAA):
      * trieste-launch-1960.jpg   : USN 710619 (Jan 23, 1960 over Mariana Trench w/ USS Lewis)
      * trieste-piccard-walsh.jpg : NOAA Ship Collection ship3224 (Don Walsh & Jacques Piccard)
      * trieste-hoisted.jpg       : US Navy NH 96801 (Trieste hoisted showing 2m steel sphere)
      * trieste-beforedive.jpg    : US Navy pre-dive final inspection by Jacques Piccard
  - Real 16mm US Navy Footage (Internet Archive `cus_00003` — Public Domain Mark 1.0):
      * trieste-dive-1960.mp4     : Trimmed crisp H.264 clip of Bathyscaphe Trieste
"""

from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "archival" / "trieste"
UA = "StoryToldStudio/3.2 (https://github.com/ish4ra/storytold-studio)"

WIKIMEDIA_PHOTOS = {
    "trieste-launch-1960.jpg": (
        "File:Bathyscaphe Trieste with USS Lewis (DE-535) over the Marianas Trench on 23 January 1960 (USN 710619).jpg"
    ),
    "trieste-piccard-walsh.jpg": "File:Bathyscaphe Trieste Piccard-Walsh.jpg",
    "trieste-hoisted.jpg": "File:Bathyscaphe Trieste.jpg",
    "trieste-beforedive.jpg": "File:Bathyscaphe Trieste beforedive.jpg",
}

ARCHIVE_ITEM = "cus_00003"


def http_get_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def download_file(url: str, dest: Path) -> None:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=90) as resp, open(dest, "wb") as f:
        shutil.copyfileobj(resp, f)


def fetch_wikimedia_photos(force: bool = False) -> None:
    for out_name, wiki_title in WIKIMEDIA_PHOTOS.items():
        dest = OUT_DIR / out_name
        if dest.exists() and not force:
            print(f"  [skip] {out_name} already exists ({dest.stat().st_size // 1024} KB)")
            continue
        api_url = (
            "https://commons.wikimedia.org/w/api.php?"
            + urllib.parse.urlencode(
                {
                    "action": "query",
                    "titles": wiki_title,
                    "prop": "imageinfo",
                    "iiprop": "url|size",
                    "iiurlwidth": "1920",
                    "format": "json",
                }
            )
        )
        data = http_get_json(api_url)
        pages = data.get("query", {}).get("pages", {})
        page = next(iter(pages.values()), {})
        info = (page.get("imageinfo") or [{}])[0]
        # Prefer 1920px thumb for massive 10MB scans so Remotion renders fast & stays crisp
        img_url = info.get("thumburl") or info.get("url")
        if not img_url:
            raise RuntimeError(f"Could not resolve Wikimedia URL for {wiki_title}")
        print(f"  [download] {out_name} <- {img_url}")
        download_file(img_url, dest)
        print(f"  [ok] {out_name} ({dest.stat().st_size // 1024} KB)")


def find_ffmpeg() -> str | None:
    sys.path.insert(0, str(ROOT / "scripts"))
    try:
        from build_episode import find_ffmpeg as _find

        bin_path, _ = _find()
        if bin_path:
            return bin_path
    except Exception:
        pass
    return shutil.which("ffmpeg")


ARCHIVE_CLIPS = [
    ("trieste-dive-1960.mp4", 233.0, 16.5),
    ("trieste-inside-cabin.mp4", 250.5, 13.5),
    ("trieste-surface-1960.mp4", 223.0, 10.5),
]


def fetch_archive_video(force: bool = False) -> None:
    meta = http_get_json(f"https://archive.org/metadata/{ARCHIVE_ITEM}")
    files = meta.get("files", [])
    mp4_candidates = [
        f["name"]
        for f in files
        if f.get("name", "").lower().endswith(".mp4") and "ia" not in f.get("name", "").lower()
    ]
    if not mp4_candidates:
        mp4_candidates = [f["name"] for f in files if f.get("name", "").lower().endswith(".mp4")]
    if not mp4_candidates:
        raise RuntimeError(f"No MP4 found in Internet Archive item {ARCHIVE_ITEM}")

    # Prefer HD / highest quality H.264 MP4
    mp4_candidates.sort(key=lambda n: ("hd" not in n.lower(), len(n)))
    chosen = mp4_candidates[0]
    req = urllib.request.Request(
        f"https://archive.org/download/{ARCHIVE_ITEM}/{urllib.parse.quote(chosen)}",
        method="HEAD",
        headers={"User-Agent": UA},
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        remote_url = resp.geturl()
    print(f"  [archive] {ARCHIVE_ITEM} -> {chosen}")

    ffmpeg_bin = shutil.which("ffmpeg") or find_ffmpeg()
    if not ffmpeg_bin:
        raise RuntimeError("ffmpeg not found. Install ffmpeg or run `npm install` first.")

    for clip_name, start_sec, duration_sec in ARCHIVE_CLIPS:
        dest = OUT_DIR / clip_name
        if dest.exists() and not force:
            print(f"  [skip] {dest.name} already exists ({dest.stat().st_size // 1024} KB)")
            continue
        cmd = [
            ffmpeg_bin,
            "-y",
            "-ss",
            f"{start_sec:.2f}",
            "-i",
            remote_url,
            "-t",
            f"{duration_sec:.2f}",
            "-an",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-crf",
            "18",
            "-vf",
            "scale=1280:-2",
            "-r",
            "30",
            "-movflags",
            "+faststart",
            str(dest),
        ]
        print(f"  [ffmpeg] Extracting {clip_name} ({duration_sec:.1f}s @ {start_sec:.1f}s)...")
        subprocess.run(cmd, check=True)
        print(f"  [ok] {dest.name} ({dest.stat().st_size // 1024} KB)")


def main() -> None:
    parser = argparse.ArgumentParser(description="Download Public Domain Bathyscaphe Trieste media.")
    parser.add_argument("--force", action="store_true", help="Re-download existing files")
    parser.add_argument("--photos-only", action="store_true", help="Skip 16mm video extraction")
    args = parser.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    print(f"[Trieste Media] Target directory: {OUT_DIR}")
    fetch_wikimedia_photos(force=args.force)
    if not args.photos_only:
        fetch_archive_video(force=args.force)
    print("[Trieste Media] All Public Domain archival assets ready!")


if __name__ == "__main__":
    main()
