#!/usr/bin/env python3
"""FIA null audit, step 5 -- aggregate NULL shares to state, county, ecodivision and H3 hexagon and write data/nulls_multi.json.
Geometry: Census cartographic boundaries 2020 (1:20m) for states and counties, Cleland ecodivisions (simplified), H3 res-4 cells.
Same category definitions (cats.py), same minimum of 30 records per unit."""
import base64, json, os
import geopandas as gpd, h3, numpy as np, pandas as pd, shapely
from cats import CATS

MINN = 30
G = {t: pd.read_csv(f"data/geo_{t}.csv", dtype={"hex": str, "div": str}) for t in ("plot", "cond", "tree")}
for t in G: G[t]["fips"] = G[t].st * 1000 + G[t].co

def rnd(g): return shapely.set_precision(g, 0.002)
def fc(gdf, keycol, names):
    feats = []
    for i, (k, g) in enumerate(zip(gdf[keycol], gdf.geometry)):
        if g is None or g.is_empty: continue
        feats.append({"type": "Feature", "id": i, "properties": {"i": i, "k": str(k)}, "geometry": json.loads(shapely.to_geojson(g))})
    return {"type": "FeatureCollection", "features": feats}

# ---- geometries and keys
st = gpd.read_file("data/geo/cb_2020_us_state_20m.zip"); st["key"] = st.STATEFP.astype(int); st["name"] = st.NAME
st["geometry"] = st.geometry.simplify(0.004).apply(rnd)
co = gpd.read_file("data/geo/cb_2020_us_county_20m.zip"); co["key"] = co.GEOID.astype(int); co["name"] = co.NAME + ", " + co.STUSPS
co["geometry"] = co.geometry.simplify(0.004).apply(rnd)
dv = gpd.read_file("../ecodivisions.geojson"); dv["key"] = dv.map_unit_symbol; dv["name"] = dv.map_unit_symbol + " " + dv.division_name
dv["geometry"] = dv.geometry.simplify(0.02).apply(lambda g: rnd(g.buffer(0)))
hexes = sorted(set().union(*[set(G[t].hex) for t in G]))
hx = gpd.GeoDataFrame({"key": hexes, "name": [f"H3 cell {i+1}" for i in range(len(hexes))]},
                      geometry=[shapely.Polygon([(x + 360 if (max(p[1] for p in h3.cell_to_boundary(h)) - min(p[1] for p in h3.cell_to_boundary(h))) > 180 and x < 0 else x, y) for y, x in h3.cell_to_boundary(h)]) for h in hexes], crs=4326)
LEVELS = {"state": (st, "st"), "county": (co, "fips"), "division": (dv, "div"), "hex": (hx, "hex")}

def pack(a):
    out = np.full(len(a), 65535, "<u2"); ok = ~np.isnan(a); out[ok] = np.clip(np.round(a[ok] * 100), 0, 10000).astype("<u2")
    return base64.b64encode(out.tobytes()).decode()

meta = []
for cid, t, label, desc, fields in CATS:
    d = G[t]; tot = {p: d[d.period == p] for p in (0, 1)}
    meta.append({"id": cid, "table": t, "label": label, "desc": desc, "fields": fields,
                 "nat": [float(100 * tot[p][fields].sum().sum() / (tot[p].n.sum() * len(fields))) for p in (0, 1)],
                 "natField": {f: [float(100 * tot[p][f].sum() / tot[p].n.sum()) for p in (0, 1)] for f in fields}})
out = {"cats": meta, "minN": MINN, "levels": {}}
for lname, (gdf, col) in LEVELS.items():
    gdf = gdf[gdf.geometry.notna() & ~gdf.geometry.is_empty].reset_index(drop=True)
    index = {k: i for i, k in enumerate(gdf.key)}; n = len(gdf)
    L = {"fc": fc(gdf, "key", None), "names": list(gdf.name), "bbox": [list(map(lambda v: round(v, 3), b)) for b in gdf.geometry.bounds.to_numpy()],
         "counts": {}, "vals": {}}
    agg = {}
    for t in G:
        d = G[t].loc[G[t][col].isin(index)]
        agg[t] = d.groupby([col, "period"]).sum(numeric_only=True)
        for p in (0, 1):
            cnt = np.zeros(n, np.int64)
            try:
                s = agg[t].xs(p, level="period")["n"]; cnt[[index[k] for k in s.index]] = s.to_numpy()
            except KeyError: pass
            L["counts"][f"{t}{p}"] = cnt.tolist()
    for cid, t, label, desc, fields in CATS:
        v = {"pooled": [], "perField": {f: [] for f in fields}}
        for p in (0, 1):
            s = agg[t].xs(p, level="period"); idx = np.array([index[k] for k in s.index]); nn = s["n"].to_numpy().astype(float)
            P = np.full(n, np.nan); P[idx] = np.where(nn >= MINN, 100 * s[fields].sum(axis=1).to_numpy() / (nn * len(fields)), np.nan); v["pooled"].append(pack(P))
            for f in fields:
                A = np.full(n, np.nan); A[idx] = np.where(nn >= MINN, 100 * s[f].to_numpy() / nn, np.nan); v["perField"][f].append(pack(A))
        L["vals"][cid] = v
    out["levels"][lname] = L
    print(lname, n, "units; with >=30 tree records:", int((np.array(L['counts']['tree1']) >= MINN).sum()), flush=True)
json.dump(out, open("data/nulls_multi.json", "w"), separators=(",", ":"))
print("data/nulls_multi.json", round(os.path.getsize("data/nulls_multi.json") / 1e6, 1), "MB")
