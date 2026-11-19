#!/usr/bin/env python3
"""FIA null audit, step 4 -- NULL counts for the categorised fields only, grouped by H3 cell x state x county x ecodivision x period,
so any geography can be aggregated afterwards. Ecodivision (Cleland) by point-in-polygon on the public plot coordinates.
Same denominators and filters as 01_extract_nulls.py.  Writes data/geo_{plot,cond,tree}.csv."""
import sqlite3, time
import geopandas as gpd, h3, pandas as pd
from cats import CATS

T0 = time.time()
c = sqlite3.connect("file:../SQLite_FIADB_ENTIRE/SQLite_FIADB_ENTIRE.db?mode=ro", uri=True)
pl = pd.read_sql("select CN as cn, STATECD as st, COUNTYCD as co, LAT as lat, LON as lon, INVYR as invyr from plot where LAT is not null and INVYR>=2000 and (QA_STATUS=1 or QA_STATUS is null)", c)
pl["cn"] = pl.cn.astype(str)
pl["hex"] = [h3.latlng_to_cell(a, b, 4) for a, b in zip(pl.lat, pl.lon)]
pl["period"] = (pl.invyr >= 2010).astype(int)
div = gpd.read_file("../ecodivisions.geojson")[["map_unit_symbol", "geometry"]]
pts = gpd.GeoDataFrame(pl[["cn"]], geometry=gpd.points_from_xy(pl.lon, pl.lat), crs=4326)
j = gpd.sjoin(pts, div, how="left", predicate="within").drop_duplicates("cn")
pl = pl.merge(j[["cn", "map_unit_symbol"]], on="cn", how="left").rename(columns={"map_unit_symbol": "div"})
pl["div"] = pl["div"].fillna("none")
print(f"[{time.time()-T0:.0f}s] plots {len(pl)}, with ecodivision {int((pl['div']!='none').sum())}", flush=True)
c.execute("create temp table pm(cn text primary key, hex text, st int, co int, div text, period int)")
c.executemany("insert into pm values (?,?,?,?,?,?)", list(zip(pl.cn, pl.hex, pl.st, pl.co, pl["div"], pl.period)))
SPEC = {"plot": ("PLOT", "p.CN = pm.cn", "p.PLOT_STATUS_CD in (1,2)"), "cond": ("COND", "p.PLT_CN = pm.cn", "p.COND_STATUS_CD = 1"), "tree": ("TREE", "p.PLT_CN = pm.cn", "p.STATUSCD = 1")}
for k, (tbl, on, flt) in SPEC.items():
    cols = sorted({f for cid, t, l, d, fs in CATS if t == k for f in fs})
    sel = ",".join(f"sum(case when p.{x} is null then 1 else 0 end) as {x}" for x in cols)
    d = pd.read_sql(f"select pm.hex as hex, pm.st as st, pm.co as co, pm.div as div, pm.period as period, count(*) as n, {sel} from {tbl} p join pm on {on} where {flt} group by 1,2,3,4,5", c)
    d.to_csv(f"data/geo_{k}.csv", index=False)
    print(f"[{time.time()-T0:.0f}s] {k}: {len(d)} groups, {int(d.n.sum())} records", flush=True)
