#!/usr/bin/env python3
"""Turns an osmium GeoJSON-seq export of UK drop-off places into small area files.

Each file covers a quarter of a degree square, named "<i>_<j>.json" where
i = floor(lat * 4) and j = floor(lon * 4). Elements keep the shape the app already
reads from Overpass: {type, id, lat, lon, tags}. Only the tags the app uses are kept.

Usage: build-places.py places.geojsonseq out_dir
"""
import json, math, os, sys, datetime

KEEP = {"name", "operator", "opening_hours", "amenity", "shop", "social_facility", "recycling_type",
        "capacity", "socket:type2", "socket:type2_combo", "socket:chademo", "fee", "access", "emergency"}


def centre(geom):
    pts = []
    def walk(c):
        if isinstance(c[0], (int, float)):
            pts.append(c)
        else:
            for x in c:
                walk(x)
    walk(geom["coordinates"])
    if not pts:
        return None
    return sum(p[1] for p in pts) / len(pts), sum(p[0] for p in pts) / len(pts)


def main(src, out):
    tiles = {}
    with open(src, encoding="utf-8") as f:
        for line in f:
            line = line.strip().lstrip("\x1e")
            if not line:
                continue
            feat = json.loads(line)
            props = feat.get("properties") or {}
            c = centre(feat["geometry"])
            if not c:
                continue
            lat, lon = c
            tags = {k: v for k, v in props.items() if k in KEEP or (k.startswith("recycling:") and v == "yes")}
            el = {"type": props.get("@type", "node"), "id": props.get("@id", 0),
                  "lat": round(lat, 6), "lon": round(lon, 6), "tags": tags}
            key = f"{math.floor(lat * 4)}_{math.floor(lon * 4)}"
            tiles.setdefault(key, []).append(el)
    os.makedirs(os.path.join(out, "tiles"), exist_ok=True)
    for key, els in tiles.items():
        els.sort(key=lambda e: (e["type"], e["id"]))
        with open(os.path.join(out, "tiles", key + ".json"), "w", encoding="utf-8") as f:
            json.dump({"v": 1, "elements": els}, f, separators=(",", ":"), ensure_ascii=False)
    count = sum(len(v) for v in tiles.values())
    with open(os.path.join(out, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump({"v": 1, "tileDegrees": 0.25, "tiles": len(tiles), "places": count,
                   "built": datetime.date.today().isoformat(),
                   "source": "OpenStreetMap contributors, ODbL"}, f)
    print(f"{count} places in {len(tiles)} tiles")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
