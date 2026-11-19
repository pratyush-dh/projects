#!/usr/bin/env python3
"""Plots per county. A physical plot = (STATECD, UNITCD, COUNTYCD, PLOT). Counted when it has at least one SAMPLED visit
(PLOT_STATUS_CD 1 or 2) in INVYR 2000+ (production plots, QA_STATUS 1 or null). 'Forest plot' = at least one visit with PLOT_STATUS_CD = 1 (forest).
Two counts: all plots (every INTENSITY) and base grid only (INTENSITY = '1').  Writes data/county_plots.csv; county FIPS = STATECD*1000+COUNTYCD."""
import sqlite3
import pandas as pd, geopandas as gpd
c = sqlite3.connect("file:../SQLite_FIADB_ENTIRE/SQLite_FIADB_ENTIRE.db?mode=ro", uri=True)
d = pd.read_sql("""select STATECD st, COUNTYCD co, UNITCD un, PLOT pl, max(case when INTENSITY='1' then 1 else 0 end) base,
  max(case when PLOT_STATUS_CD=1 then 1 else 0 end) forest, count(*) visits
  from plot where INVYR>=2000 and PLOT_STATUS_CD in (1,2) and (QA_STATUS=1 or QA_STATUS is null) group by 1,2,3,4""", c)
d["fips"] = d.st * 1000 + d.co
g = d.groupby("fips").agg(n_all=("pl", "size"), f_all=("forest", "sum"),
                         n_base=("base", "sum"), f_base=("forest", lambda s: int((s[d.loc[s.index, "base"] == 1]).sum()))).reset_index()
# FIA county codes that changed or were merged before the Census 2020 file: renamed 1:1, or one old unit -> several 2020 counties (flagged merged)
REMAP = {12025: [12086], 46113: [46102], 2201: [2198], 2232: [2105, 2230], 2261: [2063, 2066], 2280: [2275, 2195]}
rows = []
for f, tg in REMAP.items():
    r = g[g.fips == f]
    for t in tg:
        if len(r): rows.append(r.iloc[0].to_dict() | {"fips": t, "merged": int(len(tg) > 1)})
g["merged"] = 0
g = pd.concat([g[~g.fips.isin(REMAP)], pd.DataFrame(rows)], ignore_index=True)
co = gpd.read_file("data/geo/cb_2020_us_county_20m.zip"); co["fips"] = co.GEOID.astype(int)
m = co[["fips", "NAME", "STUSPS"]].merge(g, on="fips", how="left").fillna({"n_all": 0, "f_all": 0, "n_base": 0, "f_base": 0, "merged": 0})
un = g[~g.fips.isin(co.fips)]
print("census counties", len(co), "| FIA counties with plots", len(g), "| FIA counties not in Census file:", un.fips.tolist()[:30], "plots in them:", int(un.n_all.sum()))
m.to_csv("data/county_plots.csv", index=False)
for lab, n, f in (("all plots", "n_all", "f_all"), ("base grid", "n_base", "f_base")):
    print(lab, {"no plots": int((m[n] == 0).sum()), "plots but no forest": int(((m[n] > 0) & (m[f] == 0)).sum()), "<10 plots": int((m[n] < 10).sum()), "<10 forest plots": int((m[f] < 10).sum())})
print(m[m.n_all == 0].STUSPS.value_counts().head(8).to_dict())
