#!/usr/bin/env python3
"""
StoryTold Studio — Backup Snapshot Utility
------------------------------------------
Creates a clean, versioned backup copy of core engine source files under
`backups/<date>_<label>/` before any major engine upgrade so previous versions
can always be compared or restored instantly.
"""

from __future__ import annotations

import json
import shutil
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKUPS_DIR = ROOT / "backups"

TRACKED_PATHS = [
    "src/StoryToldVideo.tsx",
    "src/Root.tsx",
    "src/theme.tsx",
    "src/types/episode.ts",
    "src/components/KineticCaptions.tsx",
    "src/components/CinematicOverlay.tsx",
    "src/components/scenes/ArchivalClipScene.tsx",
    "src/components/scenes/OmniClipScene.tsx",
    "src/components/scenes/IllustratedScene.tsx",
    "src/components/scenes/AnimatedStoryScene.tsx",
    "scripts/build_episode.py",
    "scripts/music_library.py",
    "README.md",
    "package.json",
]


def create_backup(label: str) -> Path:
    safe_label = "".join(c if c.isalnum() or c in "-_." else "-" for c in label).strip("-")
    if not safe_label:
        safe_label = "snapshot"
    stamp = datetime.now().strftime("%Y-%m-%d_%H%M")
    dest_dir = BACKUPS_DIR / f"{stamp}_{safe_label}"
    dest_dir.mkdir(parents=True, exist_ok=True)

    copied = []
    for rel in TRACKED_PATHS:
        src = ROOT / rel
        if src.exists():
            target = dest_dir / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, target)
            copied.append(rel)

    manifest = {
        "label": label,
        "createdAt": datetime.now().isoformat(),
        "files": copied,
    }
    (dest_dir / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"[StoryTold Backup] Saved {len(copied)} core files -> {dest_dir}")
    return dest_dir


if __name__ == "__main__":
    lbl = sys.argv[1] if len(sys.argv) > 1 else "manual-backup"
    create_backup(lbl)
