#!/usr/bin/env python3
"""Build fia_sparse_counties.html from data/county_plots.csv (06) + Census 2020 boundaries, reusing the CSS of template.html."""
import json
import geopandas as gpd, pandas as pd, shapely
m = pd.read_csv("data/county_plots.csv")
co = gpd.read_file("data/geo/cb_2020_us_county_20m.zip"); co["fips"] = co.GEOID.astype(int)
co = co.merge(m[["fips", "n_all", "f_all", "n_base", "f_base", "merged"]], on="fips", how="left")
co["geometry"] = co.geometry.simplify(0.004).apply(lambda g: shapely.set_precision(g, 0.002))
co = co[co.geometry.notna() & ~co.geometry.is_empty].reset_index(drop=True)
st = gpd.read_file("data/geo/cb_2020_us_state_20m.zip"); st["geometry"] = st.geometry.simplify(0.004).apply(lambda g: shapely.set_precision(g, 0.002))
feat = lambda g, i: {"type": "Feature", "id": i, "properties": {"i": i}, "geometry": json.loads(shapely.to_geojson(g))}
D = {"fc": {"type": "FeatureCollection", "features": [feat(g, i) for i, g in enumerate(co.geometry)]},
     "states": {"type": "FeatureCollection", "features": [{"type": "Feature", "properties": {}, "geometry": json.loads(shapely.to_geojson(g))} for g in st.geometry]},
     "names": (co.NAME + ", " + co.STUSPS).tolist(), "st": co.STUSPS.tolist(), "stateNames": dict(zip(st.STUSPS, st.NAME)),
     "bbox": [[round(v, 3) for v in b] for b in co.geometry.bounds.to_numpy()], "fips": co.fips.tolist(),
     **{k: co[k].fillna(0).astype(int).tolist() for k in ("n_all", "f_all", "n_base", "f_base", "merged")}}
t = open("template.html", encoding="utf-8").read()
css = t[t.index("<style>") + 7:t.index("</style>")]
h = open("template_counties.html", encoding="utf-8").read().replace("/*CSS*/", css).replace("__DATA__", json.dumps(D, separators=(",", ":")).replace("</", "<" + chr(92) + "/"))
open("fia_sparse_counties.html", "w", encoding="utf-8").write(h)
print("counties", len(co), "size MB", round(len(h) / 1e6, 1))
