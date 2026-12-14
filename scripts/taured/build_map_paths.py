#!/usr/bin/env python3
"""
Builds the accurate vintage-map SVG paths for the Taured film's map scene from
Natural Earth 1:50m admin-0 countries (public domain, naturalearthdata.com).

Usage: python3 scripts/taured/build_map_paths.py path/to/ne_50m_admin_0_countries.geojson
Writes src/data/taured-map.json  (equirectangular, cos(43.5°)-corrected, 1 unit = 1 px at scale 1)
"""
import json, math, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LON0, LON1, LAT0, LAT1 = -11.0, 13.0, 35.0, 52.0
K = 100.0                       # units per degree latitude
COSL = math.cos(math.radians(43.5))
KEEP = ["France", "Spain", "Andorra", "Portugal", "Italy", "Switzerland", "Belgium", "Germany",
        "Luxembourg", "United Kingdom", "Morocco", "Algeria", "Netherlands", "Austria", "Monaco"]


def proj(lon, lat):
    return ((lon - LON0) * K * COSL, (LAT1 - lat) * K)


def ring_to_path(ring):
    pts = [proj(x, y) for x, y in ring]
    out, last = [], None
    for x, y in pts:
        p = (round(x, 1), round(y, 1))
        if p != last:
            out.append(p); last = p
    return "M" + "L".join(f"{x},{y}" for x, y in out) + "Z"


def main(src):
    d = json.load(open(src))
    countries = {}
    for f in d["features"]:
        name = f["properties"]["ADMIN"]
        if name not in KEEP:
            continue
        g = f["geometry"]
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        paths = []
        for poly in polys:
            ring = poly[0]
            xs = [p[0] for p in ring]; ys = [p[1] for p in ring]
            if max(xs) < LON0 - 2 or min(xs) > LON1 + 2 or max(ys) < LAT0 - 2 or min(ys) > LAT1 + 2:
                continue
            paths.append(ring_to_path(ring))
        countries[name] = " ".join(paths)
    ax, ay = proj(1.5218, 42.5063)  # Andorra la Vella
    W, H = proj(LON1, LAT0)
    out = {"source": "Natural Earth 1:50m admin-0 (public domain)", "width": round(W, 1), "height": round(H, 1),
           "andorra": {"x": round(ax, 1), "y": round(ay, 1)}, "countries": countries}
    (ROOT / "src" / "data" / "taured-map.json").write_text(json.dumps(out) + "\n")
    print("wrote taured-map.json", {k: len(v) for k, v in countries.items()}, out["andorra"], W, H)


if __name__ == "__main__":
    main(sys.argv[1])
