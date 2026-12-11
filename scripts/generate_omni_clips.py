#!/usr/bin/env python3
"""
StoryTold Studio — Gemini Omni 1.2 Flash Animated Clip Generator
-----------------------------------------------------------------
Batch-generates 3s–15s animated video clips directly from any StoryTold
episode JSON using either:
  1. `gflow` backend (Google Flow CLI — spends your $20/mo Google AI Pro / Ultra
     Flow credits directly on macOS/Windows/Linux, $0 extra API billing!)
  2. `api` backend (Official Gemini Interactions API via Paid Tier GEMINI_API_KEY)

Zero external Python dependencies required (Python stdlib only).

Quick Usage:
  # Preview clip plan + Flow credits & API cost estimate (no spend):
  python3 scripts/generate_omni_clips.py episodes/chernobyl-3-divers-omni.json --dry-run

  # Generate all missing clips using your Google AI Pro Flow credits (gflow-cli):
  python3 scripts/generate_omni_clips.py episodes/chernobyl-3-divers-omni.json --backend gflow --resolution 720p

  # Generate cheap 360p Flow drafts (60 credits total for 6 x 10s clips):
  python3 scripts/generate_omni_clips.py episodes/chernobyl-3-divers-omni.json --backend gflow --draft

  # Generate via Paid Tier Gemini API:
  python3 scripts/generate_omni_clips.py episodes/chernobyl-3-divers-omni.json --backend api --resolution 720p

  # Regenerate only one scene:
  python3 scripts/generate_omni_clips.py episodes/chernobyl-3-divers-omni.json --scene valve-turn-climax --force

  # Conversationally edit a clip (API backend, reuses stored interaction_id):
  python3 scripts/generate_omni_clips.py episodes/chernobyl-3-divers-omni.json \\
      --backend api --edit flashlight-blackout "Make the lantern flicker twice before dying."
"""

from __future__ import annotations

import argparse
import base64
import json
import mimetypes
import os
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

ROOT = Path(__file__).resolve().parent.parent
PUBLIC_DIR = ROOT / "public"

API_BASE = "https://generativelanguage.googleapis.com/v1beta"
INTERACTIONS_URL = f"{API_BASE}/interactions"
DEFAULT_API_MODEL = "gemini-omni-1.2-flash"
DEFAULT_GFLOW_MODEL = "omni-1.2-flash"

# Published Gemini API output pricing approximations (USD / second)
API_PRICE_PER_SEC: Dict[str, float] = {
    "360p": 0.023,
    "720p": 0.070,
    "1080p": 0.104,
    "4k": 0.209,
}


def estimate_flow_credits(duration_sec: int, resolution: str) -> int:
    """Estimate Google Flow credits for Omni 1.2 Flash (<=10s vs >10s pricing tiers)."""
    if resolution == "360p":
        per_sec = 1 if duration_sec <= 10 else 2
    else:
        per_sec = 3 if duration_sec <= 10 else 6
    return duration_sec * per_sec


def load_dotenv() -> None:
    """Load local .env file (gitignored) into os.environ without overwriting existing vars."""
    env_file = ROOT / ".env"
    if not env_file.exists():
        return
    for raw_line in env_file.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and val and not os.environ.get(key):
            os.environ[key] = val


def get_api_key() -> str:
    load_dotenv()
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not key:
        raise SystemExit(
            "ERROR: GEMINI_API_KEY is not set. Add a Paid Tier Google AI Studio key to your environment or .env,\n"
            "or run with `--backend gflow` to use your Google AI Pro Flow credits."
        )
    return key


def resolve_backend(requested: str) -> str:
    if requested in ("gflow", "api"):
        return requested
    if shutil.which("gflow"):
        return "gflow"
    return "api"


def load_manifest(manifest_path: Path) -> Dict[str, Any]:
    if manifest_path.exists():
        return json.loads(manifest_path.read_text(encoding="utf-8"))
    return {"model": DEFAULT_API_MODEL, "scenes": {}}


def save_manifest(manifest_path: Path, manifest: Dict[str, Any]) -> None:
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


# ---------------------------------------------------------------------------
# Backend 1: Google Flow CLI (`gflow-cli`) — $20 Google AI Pro / Ultra credits
# ---------------------------------------------------------------------------
def build_gflow_command(
    scene: Dict[str, Any],
    out_path: Path,
    duration_sec: int,
    resolution: str,
    aspect: str,
    model: str,
    profile: Optional[str],
    project: Optional[str],
    max_credits: Optional[int],
    browser_visibility: Optional[str],
) -> List[str]:
    omni = scene.get("omni") or {}
    prompt = str(omni.get("prompt", "")).strip()
    if not prompt:
        raise ValueError(f"Scene '{scene.get('id')}' is missing omni.prompt")

    gflow_res = "360p" if resolution == "360p" else "720p"
    first_frame = omni.get("firstFrameImage")
    refs = omni.get("referenceImages") or []

    if first_frame:
        frame_path = PUBLIC_DIR / first_frame
        if not frame_path.exists():
            raise FileNotFoundError(f"First-frame reference image not found: {frame_path}")
        cmd = [
            "gflow",
            "video",
            "i2v",
            "--initial-frame",
            str(frame_path),
            prompt,
        ]
    elif refs:
        cmd = ["gflow", "video", "r2v", prompt]
        for rel_ref in refs[:7]:
            ref_path = PUBLIC_DIR / rel_ref
            if not ref_path.exists():
                raise FileNotFoundError(f"Reference image not found: {ref_path}")
            cmd.extend(["--ref", str(ref_path)])
    else:
        cmd = ["gflow", "video", "t2v", prompt]

    cmd.extend(
        [
            "--model",
            model,
            "--duration",
            str(duration_sec),
            "--resolution",
            gflow_res,
            "--aspect",
            aspect,
            "--count",
            "1",
            "--out-file",
            str(out_path),
        ]
    )

    # Credit cap protects Google AI Pro balance (i2v & t2v accept --max-credits)
    if not (not first_frame and refs):
        cap = max_credits if max_credits is not None else (estimate_flow_credits(duration_sec, gflow_res) + 5)
        cmd.extend(["--max-credits", str(cap)])

    if profile:
        cmd.extend(["--profile", profile])
    if project:
        cmd.extend(["--project", project])
    if browser_visibility:
        cmd.extend(["--browser-visibility", browser_visibility])

    return cmd


def run_gflow_backend(
    selected: List[Dict[str, Any]],
    resolution: str,
    aspect: str,
    gflow_model: str,
    force: bool,
    profile: Optional[str],
    project: Optional[str],
    max_credits: Optional[int],
    browser_visibility: Optional[str],
    pause_sec: float,
    manifest: Dict[str, Any],
    manifest_path: Path,
) -> None:
    if not shutil.which("gflow"):
        raise SystemExit(
            "ERROR: `gflow` CLI is not installed on PATH.\n"
            "One-time setup on your Mac/PC (uses your $20 Google AI Pro Flow credits):\n"
            "  1) uv tool install gflow-cli   (or: pip install gflow-cli)\n"
            "  2) gflow auth login --browser chrome\n"
            "Then re-run this exact command!"
        )

    gflow_res = "360p" if resolution == "360p" else "720p"
    if resolution in ("1080p", "4k"):
        print(
            f"⚠️  Note: gflow generates Omni 1.2 Flash at 720p (Flow's native generation cap). "
            f"Remotion will scale smoothly into 1080x1920 during render."
        )

    total_est_credits = sum(
        estimate_flow_credits(max(3, min(15, int((s.get("omni") or {}).get("durationSec", 10)))), gflow_res)
        for s in selected
        if force or not (PUBLIC_DIR / s["src"]).exists()
    )
    print(
        f"\n🚀 [gflow backend] Generating up to {len(selected)} clip(s) on Google Flow "
        f"(model={gflow_model}, {aspect}, {gflow_res}, est. ~{total_est_credits} Flow credits)\n"
    )

    generated_count = 0
    for idx, sc in enumerate(selected, 1):
        scene_id = sc["id"]
        omni = sc.get("omni") or {}
        dur = max(3, min(15, int(omni.get("durationSec", 10))))
        out_path = PUBLIC_DIR / sc["src"]

        if out_path.exists() and not force:
            print(f"  [{idx}/{len(selected)}] ⏭️  Skipping '{scene_id}' (already exists at public/{sc['src']})")
            continue

        out_path.parent.mkdir(parents=True, exist_ok=True)
        cmd = build_gflow_command(
            scene=sc,
            out_path=out_path,
            duration_sec=dur,
            resolution=gflow_res,
            aspect=aspect,
            model=gflow_model,
            profile=profile,
            project=project,
            max_credits=max_credits,
            browser_visibility=browser_visibility,
        )

        est_c = estimate_flow_credits(dur, gflow_res)
        print(f"  [{idx}/{len(selected)}] 🎥 Generating '{scene_id}' ({dur}s, {gflow_res}, {aspect}, ~{est_c} credits)...")
        t0 = time.time()
        res = subprocess.run(cmd, cwd=str(ROOT))
        if res.returncode != 0 or not out_path.exists():
            raise SystemExit(
                f"\n❌ gflow failed on scene '{scene_id}' (exit={res.returncode}).\n"
                f"   Already-generated scenes are saved on disk; fix the issue and re-run to resume automatically."
            )

        elapsed = time.time() - t0
        nbytes = out_path.stat().st_size
        manifest["scenes"][scene_id] = {
            "backend": "gflow",
            "model": gflow_model,
            "src": sc["src"],
            "duration_sec": dur,
            "resolution": gflow_res,
            "aspect_ratio": aspect,
            "status": "downloaded",
            "estimated_flow_credits": est_c,
            "bytes": nbytes,
            "elapsed_sec": round(elapsed, 1),
        }
        save_manifest(manifest_path, manifest)
        generated_count += 1
        print(f"      ✅ Saved public/{sc['src']} ({nbytes / 1024 / 1024:.2f} MB in {elapsed:.1f}s)")

        if idx < len(selected) and pause_sec > 0:
            time.sleep(pause_sec)

    print(f"\n✨ gflow batch complete! Generated {generated_count} new clip(s). Manifest: {manifest_path.relative_to(ROOT)}\n")


# ---------------------------------------------------------------------------
# Backend 2: Official Gemini Interactions API (`GEMINI_API_KEY`, Paid Tier)
# ---------------------------------------------------------------------------
def http_json(
    url: str,
    api_key: str,
    payload: Optional[Dict[str, Any]] = None,
    method: Optional[str] = None,
    timeout: int = 300,
) -> Dict[str, Any]:
    headers = {"x-goog-api-key": api_key}
    data: Optional[bytes] = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(payload).encode("utf-8")
        method = method or "POST"
    else:
        method = method or "GET"

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw) if raw.strip() else {}
    except urllib.error.HTTPError as err:
        body = err.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {err.code} from {url}: {body[:1000]}") from err
    except urllib.error.URLError as err:
        raise RuntimeError(
            f"Network error contacting {url}: {err.reason}. "
            "Check that generativelanguage.googleapis.com is allowed in your environment network settings."
        ) from err


def encode_image_part(rel_path: str) -> Dict[str, Any]:
    img_path = PUBLIC_DIR / rel_path
    if not img_path.exists():
        raise FileNotFoundError(f"Reference image not found: {img_path}")
    mime_type, _ = mimetypes.guess_type(str(img_path))
    mime_type = mime_type or "image/png"
    b64 = base64.b64encode(img_path.read_bytes()).decode("ascii")
    return {"type": "image", "mime_type": mime_type, "data": b64}


def extract_video_artifact(obj: Any) -> Tuple[Optional[str], Optional[str], Optional[str]]:
    if isinstance(obj, dict):
        item_type = str(obj.get("type", "")).lower()
        mime = str(obj.get("mime_type") or obj.get("mimeType") or "").lower()
        if item_type == "video" or mime.startswith("video/"):
            uri = obj.get("uri") or obj.get("file_uri") or obj.get("fileUri")
            data = obj.get("data")
            if uri or data:
                return uri, data, mime or "video/mp4"
        for value in obj.values():
            uri, data, found_mime = extract_video_artifact(value)
            if uri or data:
                return uri, data, found_mime
    elif isinstance(obj, list):
        for item in obj:
            uri, data, found_mime = extract_video_artifact(item)
            if uri or data:
                return uri, data, found_mime
    return None, None, None


def extract_text_notes(obj: Any) -> List[str]:
    notes: List[str] = []
    if isinstance(obj, dict):
        if obj.get("type") == "text" and isinstance(obj.get("text"), str):
            notes.append(obj["text"].strip())
        for value in obj.values():
            notes.extend(extract_text_notes(value))
    elif isinstance(obj, list):
        for item in obj:
            notes.extend(extract_text_notes(item))
    return [n for n in notes if n]


def poll_interaction_until_done(
    interaction: Dict[str, Any],
    api_key: str,
    poll_interval: float = 5.0,
    max_wait_sec: int = 420,
) -> Dict[str, Any]:
    interaction_id = interaction.get("id")
    status = str(interaction.get("status", "")).lower()
    uri, data, _ = extract_video_artifact(interaction)
    if (uri or data) and status in ("", "completed", "succeeded", "done"):
        return interaction
    if not interaction_id:
        return interaction

    deadline = time.time() + max_wait_sec
    current = interaction
    while time.time() < deadline:
        status = str(current.get("status", "")).lower()
        if status in ("completed", "succeeded", "done"):
            return current
        if status in ("failed", "cancelled", "canceled", "error"):
            raise RuntimeError(f"Interaction {interaction_id} ended with status={status}: {json.dumps(current)[:800]}")
        print(f"    ⏳ Interaction {interaction_id} status={status or 'running'}... polling in {poll_interval:.0f}s")
        time.sleep(poll_interval)
        current = http_json(f"{INTERACTIONS_URL}/{interaction_id}", api_key=api_key, method="GET", timeout=120)
    raise TimeoutError(f"Timed out waiting for interaction {interaction_id} after {max_wait_sec}s")


def wait_for_file_active(file_uri: str, api_key: str, max_wait_sec: int = 180) -> None:
    if "/files/" not in file_uri:
        return
    parsed = urllib.parse.urlsplit(file_uri)
    meta_path = parsed.path.split(":download")[0]
    meta_url = urllib.parse.urlunsplit((parsed.scheme, parsed.netloc, meta_path, "", ""))

    deadline = time.time() + max_wait_sec
    while time.time() < deadline:
        try:
            meta = http_json(meta_url, api_key=api_key, method="GET", timeout=30)
        except RuntimeError:
            return
        state = str(meta.get("state", "")).upper()
        if state in ("ACTIVE", ""):
            return
        if state in ("FAILED", "ERROR"):
            raise RuntimeError(f"Generated file {file_uri} entered state={state}: {meta}")
        print(f"    ⏳ File processing (state={state})... waiting 3s")
        time.sleep(3)
    raise TimeoutError(f"File {file_uri} did not become ACTIVE within {max_wait_sec}s")


def download_video_to_path(
    uri: Optional[str],
    b64_data: Optional[str],
    out_path: Path,
    api_key: str,
) -> int:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = out_path.with_suffix(out_path.suffix + ".part")

    if b64_data:
        raw = base64.b64decode(b64_data)
        tmp_path.write_bytes(raw)
        tmp_path.replace(out_path)
        return len(raw)

    if not uri:
        raise RuntimeError("No video URI or base64 data found in Omni response.")

    wait_for_file_active(uri, api_key)
    download_url = uri
    if "alt=media" not in download_url:
        if "/files/" in download_url and ":download" not in download_url:
            sep = "&" if "?" in download_url else "?"
            download_url = f"{download_url}:download{sep}alt=media"
        else:
            sep = "&" if "?" in download_url else "?"
            download_url = f"{download_url}{sep}alt=media"

    req = urllib.request.Request(download_url, headers={"x-goog-api-key": api_key})
    with urllib.request.urlopen(req, timeout=300) as resp:
        data = resp.read()
    if len(data) < 1024:
        raise RuntimeError(f"Downloaded file looks unexpectedly small ({len(data)} bytes) from {download_url}")
    tmp_path.write_bytes(data)
    tmp_path.replace(out_path)
    return len(data)


def build_api_scene_input(scene: Dict[str, Any]) -> List[Dict[str, Any]]:
    omni = scene.get("omni") or {}
    parts: List[Dict[str, Any]] = []
    first_frame = omni.get("firstFrameImage")
    if first_frame:
        parts.append(encode_image_part(first_frame))
    for rel_ref in (omni.get("referenceImages") or [])[:6]:
        if rel_ref == first_frame:
            continue
        parts.append(encode_image_part(rel_ref))
    prompt_text = str(omni.get("prompt", "")).strip()
    if not prompt_text:
        raise ValueError(f"Scene '{scene.get('id')}' is missing omni.prompt")
    parts.append({"type": "text", "text": prompt_text})
    return parts


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Generate StoryTold animated video clips with Gemini Omni 1.2 Flash (gflow or Gemini API)."
    )
    parser.add_argument("episode_json", type=Path, help="Path to episode JSON (e.g. episodes/chernobyl-3-divers-omni.json)")
    parser.add_argument(
        "--backend",
        choices=["auto", "gflow", "api"],
        default="auto",
        help="Video backend: 'gflow' ($20 Google AI Pro Flow credits), 'api' (Paid Tier GEMINI_API_KEY), or 'auto' (default)",
    )
    parser.add_argument("--model", default=None, help="Override model ID (default: omni-1.2-flash for gflow, gemini-omni-1.2-flash for api)")
    parser.add_argument("--resolution", choices=["360p", "720p", "1080p", "4k"], default="720p", help="Output video resolution (default: 720p)")
    parser.add_argument("--draft", action="store_true", help="Shortcut for --resolution 360p (~3x cheaper draft pass)")
    parser.add_argument("--aspect", choices=["9:16", "16:9"], default="9:16", help="Output aspect ratio (default: 9:16)")
    parser.add_argument("--scene", help="Generate only a single scene ID")
    parser.add_argument("--force", action="store_true", help="Regenerate clips even if output MP4 already exists")
    parser.add_argument("--dry-run", action="store_true", help="Show scene plan, Flow credits, and API cost without generating")
    # gflow-specific flags
    parser.add_argument("--profile", default=None, help="[gflow] Named gflow auth profile")
    parser.add_argument("--project", default=None, help="[gflow] Existing Google Flow project ID to reuse across clips")
    parser.add_argument("--max-credits", type=int, default=None, help="[gflow] Hard credit cap per clip (auto-calculated if omitted)")
    parser.add_argument(
        "--browser-visibility",
        choices=["auto", "headless", "headed"],
        default=None,
        help="[gflow] Browser window policy (default: gflow config)",
    )
    parser.add_argument("--pause-sec", type=float, default=2.0, help="[gflow] Delay in seconds between clip submissions (default: 2.0)")
    # API-specific flags
    parser.add_argument("--edit", nargs=2, metavar=("SCENE_ID", "INSTRUCTION"), help="[api] Conversationally edit a stored scene clip")
    parser.add_argument("--upscale", nargs=2, metavar=("SCENE_ID", "RES"), help="[api] Upscale a stored scene clip (e.g. --upscale hook 1080p)")
    parser.add_argument("--resume", metavar="SCENE_ID", help="[api] Resume downloading a previously created interaction from manifest")
    args = parser.parse_args()

    resolution = "360p" if args.draft else args.resolution
    backend = resolve_backend(args.backend)
    episode_path = args.episode_json if args.episode_json.is_absolute() else (ROOT / args.episode_json)
    if not episode_path.exists():
        raise SystemExit(f"ERROR: Episode file not found: {episode_path}")

    episode = json.loads(episode_path.read_text(encoding="utf-8"))
    episode_id = episode.get("id", episode_path.stem)
    omni_scenes = [s for s in episode.get("scenes", []) if s.get("type") == "omni-clip"]
    if not omni_scenes:
        raise SystemExit(f"No 'omni-clip' scenes found in {episode_path}")

    selected = [s for s in omni_scenes if not args.scene or s["id"] == args.scene]
    if not selected:
        raise SystemExit(f"Scene ID '{args.scene}' not found among omni-clip scenes.")

    manifest_path = PUBLIC_DIR / "omni" / episode_id / ".omni-manifest.json"
    manifest = load_manifest(manifest_path)

    # 1. Dry-run summary (shows BOTH Google AI Pro Flow credits AND Gemini API USD cost)
    if args.dry_run:
        rate = API_PRICE_PER_SEC[resolution]
        total_sec = 0
        total_flow_720 = 0
        total_flow_360 = 0
        print(f"\n🎬 Gemini Omni 1.2 Flash Plan — {episode.get('title', episode_id)}")
        print(
            f"   Active Backend: {backend} | Aspect: {args.aspect} | Resolution: {resolution}\n"
        )
        for idx, sc in enumerate(selected, 1):
            omni = sc.get("omni") or {}
            dur = int(omni.get("durationSec", 10))
            total_sec += dur
            c720 = estimate_flow_credits(dur, "720p")
            c360 = estimate_flow_credits(dur, "360p")
            total_flow_720 += c720
            total_flow_360 += c360
            out_path = PUBLIC_DIR / sc["src"]
            status = "EXISTS" if out_path.exists() else "MISSING"
            mode_str = "i2v" if omni.get("firstFrameImage") else ("r2v" if omni.get("referenceImages") else "t2v")
            print(
                f"  {idx}. [{sc['id']}] {dur}s ({mode_str}) | Flow: {c720}cr (720p) / {c360}cr (360p) | {status} -> public/{sc['src']}"
            )
        print(f"\n   Total clip duration: {total_sec}s across {len(selected)} scene(s)")
        print(
            f"   Google AI Pro ($20/mo) Flow credits: ~{total_flow_720} credits (720p) | ~{total_flow_360} credits (360p draft)  [out of 1,000/mo]"
        )
        print(
            f"   Gemini Paid API estimate:            ~${total_sec * rate:.2f} USD ({resolution}) | ~${total_sec * API_PRICE_PER_SEC['360p']:.2f} USD (360p draft)\n"
        )
        return

    # 2. gflow backend (uses $20 Google AI Pro Flow credits)
    if backend == "gflow" and not (args.edit or args.upscale or args.resume):
        run_gflow_backend(
            selected=selected,
            resolution=resolution,
            aspect=args.aspect,
            gflow_model=args.model or DEFAULT_GFLOW_MODEL,
            force=args.force,
            profile=args.profile,
            project=args.project,
            max_credits=args.max_credits,
            browser_visibility=args.browser_visibility,
            pause_sec=args.pause_sec,
            manifest=manifest,
            manifest_path=manifest_path,
        )
        return

    # 3. Official Gemini Interactions API backend
    api_key = get_api_key()
    api_model = args.model or DEFAULT_API_MODEL

    if args.resume:
        scene_id = args.resume
        rec = manifest.get("scenes", {}).get(scene_id)
        if not rec or not rec.get("interaction_id"):
            raise SystemExit(f"No stored interaction_id found in {manifest_path} for scene '{scene_id}'")
        print(f"🔄 Resuming interaction {rec['interaction_id']} for scene '{scene_id}'...")
        interaction = http_json(f"{INTERACTIONS_URL}/{rec['interaction_id']}", api_key=api_key, method="GET")
        interaction = poll_interaction_until_done(interaction, api_key)
        uri, b64_data, _ = extract_video_artifact(interaction)
        out_path = PUBLIC_DIR / rec["src"]
        nbytes = download_video_to_path(uri, b64_data, out_path, api_key)
        print(f"   ✅ Saved {out_path} ({nbytes / 1024 / 1024:.2f} MB)")
        return

    if args.edit or args.upscale:
        if args.edit:
            scene_id, instruction = args.edit
            target_res = resolution
        else:
            scene_id, target_res = args.upscale
            instruction = f"Upscale this exact video to {target_res} while preserving every frame, motion, lighting, and audio detail."

        rec = manifest.get("scenes", {}).get(scene_id)
        if not rec or not rec.get("interaction_id"):
            raise SystemExit(f"Cannot edit/upscale '{scene_id}': no previous interaction_id found in {manifest_path}")
        scene_obj = next((s for s in omni_scenes if s["id"] == scene_id), None)
        if not scene_obj:
            raise SystemExit(f"Scene '{scene_id}' not found in {episode_path}")

        dur = int((scene_obj.get("omni") or {}).get("durationSec", 10))
        payload: Dict[str, Any] = {
            "model": api_model,
            "previous_interaction_id": rec["interaction_id"],
            "input": instruction,
            "response_format": {
                "type": "video",
                "delivery": "uri",
                "duration": f"{dur}s",
                "resolution": target_res,
                "aspect_ratio": args.aspect,
            },
            "store": True,
        }
        print(f"✏️  Sending follow-up turn for '{scene_id}' (prev={rec['interaction_id']}, res={target_res})...")
        interaction = http_json(INTERACTIONS_URL, api_key=api_key, payload=payload, timeout=360)
        new_id = interaction.get("id")
        if new_id:
            rec["interaction_id"] = new_id
            rec["resolution"] = target_res
            save_manifest(manifest_path, manifest)
        interaction = poll_interaction_until_done(interaction, api_key)
        uri, b64_data, _ = extract_video_artifact(interaction)
        out_path = PUBLIC_DIR / scene_obj["src"]
        nbytes = download_video_to_path(uri, b64_data, out_path, api_key)
        rec["status"] = "downloaded"
        rec["bytes"] = nbytes
        save_manifest(manifest_path, manifest)
        print(f"   ✅ Updated {out_path} ({nbytes / 1024 / 1024:.2f} MB) | interaction_id={new_id}")
        return

    rate = API_PRICE_PER_SEC[resolution]
    print(f"\n🚀 [api backend] Generating {len(selected)} clip(s) with {api_model} ({args.aspect}, {resolution}, ~${rate:.3f}/s)\n")
    for idx, sc in enumerate(selected, 1):
        scene_id = sc["id"]
        omni = sc.get("omni") or {}
        dur = max(3, min(15, int(omni.get("durationSec", 10))))
        out_path = PUBLIC_DIR / sc["src"]

        if out_path.exists() and not args.force:
            print(f"  [{idx}/{len(selected)}] ⏭️  Skipping '{scene_id}' (already exists at public/{sc['src']})")
            continue

        print(f"  [{idx}/{len(selected)}] 🎥 Generating '{scene_id}' ({dur}s, {resolution}, {args.aspect})...")
        input_parts = build_api_scene_input(sc)
        payload = {
            "model": api_model,
            "input": input_parts,
            "response_format": {
                "type": "video",
                "delivery": "uri",
                "duration": f"{dur}s",
                "resolution": resolution,
                "aspect_ratio": args.aspect,
            },
            "store": True,
        }

        t0 = time.time()
        interaction = http_json(INTERACTIONS_URL, api_key=api_key, payload=payload, timeout=360)
        interaction_id = interaction.get("id")
        manifest["scenes"][scene_id] = {
            "backend": "api",
            "interaction_id": interaction_id,
            "src": sc["src"],
            "duration_sec": dur,
            "resolution": resolution,
            "aspect_ratio": args.aspect,
            "status": interaction.get("status", "submitted"),
            "estimated_cost_usd": round(dur * rate, 3),
        }
        save_manifest(manifest_path, manifest)

        interaction = poll_interaction_until_done(interaction, api_key)
        uri, b64_data, _ = extract_video_artifact(interaction)
        if not uri and not b64_data:
            notes = extract_text_notes(interaction)
            raise RuntimeError(
                f"Scene '{scene_id}' completed without video output. Notes: {notes} | Raw: {json.dumps(interaction)[:600]}"
            )

        nbytes = download_video_to_path(uri, b64_data, out_path, api_key)
        elapsed = time.time() - t0
        manifest["scenes"][scene_id].update(
            {
                "status": "downloaded",
                "file_uri": uri,
                "bytes": nbytes,
                "elapsed_sec": round(elapsed, 1),
            }
        )
        save_manifest(manifest_path, manifest)
        print(
            f"      ✅ Saved public/{sc['src']} ({nbytes / 1024 / 1024:.2f} MB in {elapsed:.1f}s) | id={interaction_id}"
        )

    print(f"\n✨ Done! Recovery manifest saved to {manifest_path.relative_to(ROOT)}\n")


if __name__ == "__main__":
    main()
