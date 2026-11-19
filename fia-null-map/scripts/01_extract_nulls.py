#!/usr/bin/env python3
"""FIA null audit, step 1 -- count NULLs per column, per H3 cell (res 4, ~1,700 km2) and period, for the PLOT, COND and TREE tables of the FIADB
SQLite export (read-only, no database password).  Denominators are the records where a value is plausible at all:
  TREE  = live trees (STATUSCD = 1)      COND = forest conditions (COND_STATUS_CD = 1)      PLOT = sampled plots (PLOT_STATUS_CD 1 or 2)
Plot position = public (fuzzed) LAT/LON.  Period 0 = INVYR 2000-2009, period 1 = INVYR 2010 and later.  Writes data/nulls_{plot,cond,tree}.csv (wide)."""
import sqlite3, sys, time
import h3, pandas as pd

T0 = time.time()
c = sqlite3.connect("file:../SQLite_FIADB_ENTIRE/SQLite_FIADB_ENTIRE.db?mode=ro", uri=True)
pl = pd.read_sql("select CN as cn, LAT as lat, LON as lon, INVYR as invyr from plot where LAT is not null and INVYR>=2000 and (QA_STATUS=1 or QA_STATUS is null)", c)
pl["cn"] = pl.cn.astype(str)
pl["hex"] = [h3.latlng_to_cell(a, b, 4) for a, b in zip(pl.lat, pl.lon)]
pl["period"] = (pl.invyr >= 2010).astype(int)
c.execute("create temp table pm(cn text primary key, hex text, period int)")
c.executemany("insert into pm values (?,?,?)", list(zip(pl.cn, pl.hex, pl.period)))
print(f"[{time.time()-T0:.0f}s] plot map: {len(pl)} plots, {pl.hex.nunique()} cells", flush=True)
SPEC = {"plot": ("PLOT", "p.CN = pm.cn", "p.PLOT_STATUS_CD in (1,2)"),
        "cond": ("COND", "p.PLT_CN = pm.cn", "p.COND_STATUS_CD = 1"),
        "tree": ("TREE", "p.PLT_CN = pm.cn", "p.STATUSCD = 1")}
for k, (tbl, on, flt) in SPEC.items():
    cols = [r[1] for r in c.execute(f"pragma table_info({tbl})")]
    sel = ",".join(f"sum(case when p.{x} is null then 1 else 0 end) as n_{i}" for i, x in enumerate(cols))
    q = f"select pm.hex as hex, pm.period as period, count(*) as n, {sel} from {tbl} p join pm on {on} where {flt} group by pm.hex, pm.period"
    d = pd.read_sql(q, c)
    d.columns = ["hex", "period", "n"] + cols
    d.to_csv(f"data/nulls_{k}.csv", index=False)
    print(f"[{time.time()-T0:.0f}s] {k}: {len(d)} cell-periods, {int(d.n.sum())} records, {len(cols)} columns", flush=True)
