#!/usr/bin/env python3
"""
StoryTold Studio — One-Command End-to-End Omni 1.2 Episode Producer
--------------------------------------------------------------------
Runs the entire production pipeline in ONE command (zero manual prompting):
  1. Batch-generates all missing Gemini Omni 1.2 Flash animated clips
     (via `gflow` using your $20 Google AI Pro Flow credits, OR Paid Tier Gemini API)
  2. Ensures procedural SFX + ElevenLabs/TTS voiceover + word-sync captions + music score
     are built and synced into `src/data/active-episode.json`
     (automatically skips TTS if already built for this episode to save credits!)
  3. Renders the final broadcast-ready MP4 via Remotion into `out/`

Usage:
  # Full production 9:16 Short using your $20 Google AI Pro Flow credits (180 credits @ 720p):
  python3 scripts/produce_omni_episode.py episodes/chernobyl-3-divers-omni.json --backend gflow --resolution 720p

  # Quick 360p draft pass (60 Flow credits) + render:
  python3 scripts/produce_omni_episode.py episodes/chernobyl-3-divers-omni.json --backend gflow --draft

  # Dry-run plan (0 spend):
  python3 scripts/produce_omni_episode.py episodes/chernobyl-3-divers-omni.json --dry-run
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBLIC_DIR = ROOT / "public"
OUT_DIR = ROOT / "out"
ACTIVE_JSON = ROOT / "src" / "data" / "active-episode.json"


def run_step(cmd: list[str], title: str) -> None:
    print(f"\n{'=' * 72}\n▶ {title}\n  $ {' '.join(cmd)}\n{'=' * 72}")
    res = subprocess.run(cmd, cwd=str(ROOT))
    if res.returncode != 0:
        raise SystemExit(f"\n❌ Step failed ({title}) with exit code {res.returncode}")


def active_audio_is_ready(episode_id: str) -> bool:
    if not ACTIVE_JSON.exists():
        return False
    try:
        active = json.loads(ACTIVE_JSON.read_text(encoding="utf-8"))
    except Exception:
        return False
    if active.get("id") != episode_id:
        return False
    vo = active.get("voiceoverSrc")
    music = active.get("musicSrc")
    return bool(vo and (PUBLIC_DIR / vo).exists() and music and (PUBLIC_DIR / music).exists())


def main() -> None:
    parser = argparse.ArgumentParser(
        description="One-command end-to-end StoryTold Omni 1.2 Flash video producer."
    )
    parser.add_argument("episode_json", type=Path, help="Path to episode JSON (e.g. episodes/chernobyl-3-divers-omni.json)")
    parser.add_argument("--backend", choices=["auto", "gflow", "api"], default="auto", help="Clip generator backend (default: auto)")
    parser.add_argument("--resolution", choices=["360p", "720p", "1080p", "4k"], default="720p", help="Omni clip resolution (default: 720p)")
    parser.add_argument("--draft", action="store_true", help="Use 360p draft clips (~3x fewer Flow credits / API cost)")
    parser.add_argument("--aspect", choices=["9:16", "16:9"], default="9:16", help="Output aspect ratio (default: 9:16)")
    parser.add_argument("--profile", default=None, help="[gflow] Named gflow auth profile")
    parser.add_argument("--project", default=None, help="[gflow] Existing Google Flow project ID")
    parser.add_argument("--browser-visibility", choices=["auto", "headless", "headed"], default=None, help="[gflow] Browser window visibility")
    parser.add_argument("--force-clips", action="store_true", help="Force regenerate Omni clips even if MP4s exist")
    parser.add_argument("--rebuild-audio", action="store_true", help="Force regenerate TTS voiceover & music even if already built")
    parser.add_argument("--skip-render", action="store_true", help="Stop after generating clips & audio (skip Remotion MP4 render)")
    parser.add_argument("--dry-run", action="store_true", help="Preview full pipeline & credit/cost estimate without running")
    args = parser.parse_args()

    episode_path = args.episode_json if args.episode_json.is_absolute() else (ROOT / args.episode_json)
    if not episode_path.exists():
        raise SystemExit(f"ERROR: Episode JSON not found: {episode_path}")

    episode = json.loads(episode_path.read_text(encoding="utf-8"))
    episode_id = episode.get("id", episode_path.stem)
    py = sys.executable

    # 1. Generate Omni 1.2 clips
    gen_cmd = [
        py,
        str(ROOT / "scripts" / "generate_omni_clips.py"),
        str(episode_path),
        "--backend",
        args.backend,
        "--resolution",
        "360p" if args.draft else args.resolution,
        "--aspect",
        args.aspect,
    ]
    if args.force_clips:
        gen_cmd.append("--force")
    if args.profile:
        gen_cmd.extend(["--profile", args.profile])
    if args.project:
        gen_cmd.extend(["--project", args.project])
    if args.browser_visibility:
        gen_cmd.extend(["--browser-visibility", args.browser_visibility])
    if args.dry_run:
        gen_cmd.append("--dry-run")

    run_step(gen_cmd, "Step 1/3 — Batch-generate Gemini Omni 1.2 Flash animated clips")
    if args.dry_run:
        print("ℹ️  Dry-run finished. Remove --dry-run to execute full 3-step production.")
        return

    # 2. Ensure SFX + Audio + Word-Synced Manifest
    sfx_dir = PUBLIC_DIR / "audio" / "sfx"
    if not sfx_dir.exists() or not any(sfx_dir.glob("*.wav")):
        run_step([py, str(ROOT / "scripts" / "sfx_generator.py")], "Step 2a/3 — Generate procedural broadcast SFX")

    if args.rebuild_audio or not active_audio_is_ready(episode_id):
        run_step(
            [py, str(ROOT / "scripts" / "build_episode.py"), str(episode_path)],
            "Step 2b/3 — Build voiceover, word-sync captions & music score",
        )
    else:
        print(
            f"\n⏭️  Step 2/3 — Voiceover & music already built for '{episode_id}' "
            "(skipping TTS to save credits; pass --rebuild-audio to regenerate)."
        )

    if args.skip_render:
        print("\n✅ Clips and audio ready! Run `npm run render:vertical` whenever you want to export the MP4.")
        return

    # 3. Render final MP4 via Remotion
    if not (ROOT / "node_modules").exists():
        npm_bin = shutil.which("npm.cmd") if os.name == "nt" else shutil.which("npm")
        run_step([npm_bin or "npm", "install"], "Step 3a/3 — Install Remotion dependencies")

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    comp_id = "StoryTold-Vertical" if args.aspect == "9:16" else "StoryTold-Landscape"
    suffix = "9x16" if args.aspect == "9:16" else "16x9"
    out_mp4 = OUT_DIR / f"{episode_id}-{suffix}.mp4"

    npx_bin = shutil.which("npx.cmd") if os.name == "nt" else shutil.which("npx")
    run_step(
        [npx_bin or "npx", "remotion", "render", "src/index.ts", comp_id, str(out_mp4)],
        f"Step 3/3 — Render final {args.aspect} MP4 via Remotion ({comp_id})",
    )

    size_mb = out_mp4.stat().st_size / (1024 * 1024) if out_mp4.exists() else 0.0
    print(f"\n🎉 DONE! Final StoryTold video ready at:\n   {out_mp4} ({size_mb:.2f} MB)\n")


if __name__ == "__main__":
    main()
