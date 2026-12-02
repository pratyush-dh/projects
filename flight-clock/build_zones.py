#!/usr/bin/env python3
"""Build data/us_zones.geojson: one polygon per US time zone.

Input : timezone-boundary-builder "combined.json" (IANA zones, WGS84; data (c) OpenStreetMap
        contributors, ODbL).
Output: GeoJSON, simplified, rings wound clockwise as d3-geo expects. Polygons include
        territorial water; the map clips them to the US land outline.
Needs : shapely
"""
import argparse
import json
from pathlib import Path

from shapely import set_precision
from shapely.geometry import mapping, shape
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

GROUPS = {
    "eastern": ["America/New_York", "America/Detroit", "America/Kentucky/Louisville",
                "America/Kentucky/Monticello", "America/Indiana/Indianapolis",
                "America/Indiana/Vincennes", "America/Indiana/Winamac", "America/Indiana/Marengo",
                "America/Indiana/Petersburg", "America/Indiana/Vevay"],
    "central": ["America/Chicago", "America/Indiana/Tell_City", "America/Indiana/Knox",
                "America/Menominee", "America/North_Dakota/Center",
                "America/North_Dakota/New_Salem", "America/North_Dakota/Beulah"],
    "mountain": ["America/Denver", "America/Boise"],
    "arizona": ["America/Phoenix"],
    "pacific": ["America/Los_Angeles"],
    "alaska": ["America/Anchorage", "America/Juneau", "America/Sitka", "America/Metlakatla",
               "America/Yakutat", "America/Nome"],
    "aleutian": ["America/Adak"],
    "hawaii": ["Pacific/Honolulu"],
    "atlantic": ["America/Puerto_Rico", "America/St_Thomas"],
    "chamorro": ["Pacific/Guam", "Pacific/Saipan"],
}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--zones", required=True, type=Path)
    ap.add_argument("--out", required=True, type=Path)
    args = ap.parse_args()
    source = json.loads(args.zones.read_text(encoding="utf-8"))
    by_id = {f["properties"]["tzid"]: f["geometry"] for f in source["features"]}
    features = []
    for group, ids in GROUPS.items():
        missing = [i for i in ids if i not in by_id]
        if missing:
            print(f"{group}: not in source: {missing}")
        merged = unary_union([shape(by_id[i]).buffer(0) for i in ids if i in by_id])
        merged = set_precision(merged.simplify(0.012), 0.001)
        parts = getattr(merged, "geoms", [merged])
        parts = [orient(p, sign=-1.0) for p in parts if p.geom_type == "Polygon" and p.area > 1e-4]
        geometry = {"type": "MultiPolygon", "coordinates": [mapping(p)["coordinates"] for p in parts]}
        features.append({"type": "Feature", "properties": {"zone": group}, "geometry": geometry})
    args.out.write_text(json.dumps({"type": "FeatureCollection", "features": features},
                                   separators=(",", ":")), encoding="utf-8")
    print(f"{args.out}: {args.out.stat().st_size / 1024:,.0f} KB")


if __name__ == "__main__":
    main()
