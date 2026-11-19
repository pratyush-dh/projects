#!/usr/bin/env python3
"""FIA null audit, step 2 -- group fields into categories, compute per-cell null shares, write data/nulls.json for the map.
Only fields that SHOULD be populated for every record in the denominator are used (fields that are null by design -- regional extras,
fields conditional on a code, site-tree-only age -- are left out, so a null is a genuine gap).  Share = nulls / records, in %.
A cell needs at least 30 records of the table to be shown."""
import base64, json
import numpy as np, pandas as pd, h3

from cats import CATS
data = {}
N = {}
for t in ("plot", "cond", "tree"):
    d = pd.read_csv(f"data/nulls_{t}.csv", dtype={"hex": str}); data[t] = d
hexes = sorted(set().union(*[set(d.hex) for d in data.values()]))
hi = {h: i for i, h in enumerate(hexes)}
H = len(hexes)
print("cells", H)
# geometry
feats = []
for h in hexes:
    ring = [(lng, lat) for lat, lng in h3.cell_to_boundary(h)]
    if max(x for x, _ in ring) - min(x for x, _ in ring) > 180:
        ring = [(x + 360 if x < 0 else x, y) for x, y in ring]
    ring.append(ring[0])
    ll = h3.cell_to_latlng(h)
    feats.append({"type": "Feature", "id": hi[h], "properties": {"i": hi[h]}, "geometry": {"type": "Polygon", "coordinates": [ring]}})
centers = [h3.cell_to_latlng(h) for h in hexes]
MINN = 30
def pack(a):
    """uint16 little-endian, hundredths of a percent (0-10000); 65535 = too few records"""
    out = np.full(len(a), 65535, "<u2"); ok = ~np.isnan(a); out[ok] = np.clip(np.round(a[ok] * 100), 0, 10000).astype("<u2")
    return base64.b64encode(out.tobytes()).decode()
cats, fieldvals, counts = [], {}, {}
for t in data:
    for p in (0, 1):
        n = np.zeros(H, np.int64); s = data[t][data[t].period == p]
        n[[hi[h] for h in s.hex]] = s.n.to_numpy(); counts[f"{t}{p}"] = n.tolist()
nat = {}
for cid, t, label, desc, fields in CATS:
    d = data[t]; cols = [f for f in fields if f in d.columns]
    miss = set(fields) - set(cols)
    assert not miss, miss
    fv = {}
    pooled = {}
    for p in (0, 1):
        s = d[d.period == p]; idx = np.array([hi[h] for h in s.hex]); n = s.n.to_numpy().astype(float)
        P = np.full(H, np.nan); P[idx] = np.where(n >= MINN, 100 * s[cols].sum(axis=1).to_numpy() / (n * len(cols)), np.nan)
        pooled[p] = pack(P)
        for f in cols:
            A = np.full(H, np.nan); A[idx] = np.where(n >= MINN, 100 * s[f].to_numpy() / n, np.nan); fv.setdefault(f, {})[p] = pack(A)
        nat[(cid, p)] = float(100 * s[cols].sum().sum() / (s.n.sum() * len(cols)))
    natf = {f: [float(100 * d[d.period == p][f].sum() / d[d.period == p].n.sum()) for p in (0, 1)] for f in cols}
    cats.append({"id": cid, "table": t, "label": label, "desc": desc, "fields": cols, "pooled": pooled, "perField": fv, "nat": [nat[(cid, 0)], nat[(cid, 1)]], "natField": natf})
    print(cid, [round(nat[(cid, p)], 2) for p in (0, 1)], {f: [round(x, 1) for x in v] for f, v in natf.items()})
json.dump({"hexes": {"type": "FeatureCollection", "features": feats}, "centers": centers, "counts": counts, "cats": cats,
           "minN": MINN, "note": "Share of records with a NULL value, %. Plot position is the public (fuzzed) coordinate."}, open("data/nulls.json", "w"), separators=(",", ":"))
import os; print("data/nulls.json", round(os.path.getsize("data/nulls.json") / 1e6, 1), "MB")
