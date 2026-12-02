#!/usr/bin/env python3
"""Build "Flights That Barely Cost Clock Time", an atlas of US domestic schedules.

Inputs
  --flights : BTS "Marketing Carrier On-Time Performance" monthly CSV (unzipped)
  --airports: OurAirports airports.csv
  --runways : OurAirports runways.csv
  --states  : us-atlas states-10m.json (TopoJSON from US Census boundaries, WGS84)
  --zones   : us_zones.geojson from build_zones.py
Outputs: <out>.html (single file built from web/), <out>.csv (qualifying routes) and
<out>_all_routes.csv.

Method
  * Scheduled gate-to-gate times (CRS*); taxi is included.
  * Each departure is localised in the origin's IANA time zone on its flight date, the
    scheduled elapsed time is added in UTC, and the result is expressed in the
    destination's zone. "Clock difference" is arrival minus departure wall-clock date-time,
    so daylight saving time and date changes are handled by the tz database.
  * The computed arrival is compared with BTS CRSArrTime; rows that disagree are excluded.
  * Airport zone = polygon in us_zones.geojson containing it (else the nearest vertex).
  * Rows with missing times are dropped and counted. Directions are kept separate.
Needs: numpy, pandas, tzdata (on Windows).
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

COLS = ["FlightDate", "Origin", "Dest", "CRSDepTime", "CRSArrTime", "CRSElapsedTime"]
ZONES = {"hawaii": ("Hawaii", "Pacific/Honolulu"), "aleutian": ("Aleutian", "America/Adak"),
         "alaska": ("Alaska", "America/Anchorage"), "pacific": ("Pacific", "America/Los_Angeles"),
         "mountain": ("Mountain", "America/Denver"), "arizona": ("Arizona", "America/Phoenix"),
         "central": ("Central", "America/Chicago"), "eastern": ("Eastern", "America/New_York"),
         "atlantic": ("Atlantic", "America/Puerto_Rico"), "chamorro": ("Chamorro", "Pacific/Guam")}
WEB = Path(__file__).with_name("web")
SCRIPTS = ["time.js", "data.js", "map.js", "panels.js", "main.js"]


def read_flights(path: Path) -> pd.DataFrame:
    """Read a BTS on-time CSV, marketing-carrier (preferred) or reporting-carrier.

    The marketing-carrier file also lists regional partners (e.g. Endeavor for
    Delta) that can be absent from the reporting-carrier file.
    """
    wanted = {*COLS, "Operating_Airline", "IATA_Code_Marketing_Airline",
              "Flight_Number_Marketing_Airline", "Reporting_Airline",
              "Flight_Number_Reporting_Airline", "Duplicate"}
    d = pd.read_csv(path, usecols=lambda c: c.strip() in wanted, low_memory=False)
    d.columns = d.columns.str.strip()
    if "Operating_Airline" in d:
        d = d[d.Duplicate != "Y"]
        op, brand = d.Operating_Airline.str.strip(), d.IATA_Code_Marketing_Airline.str.strip()
        d = d.assign(carrier=brand.where(brand == op, brand + "/" + op),
                     flight=brand + " " + d.Flight_Number_Marketing_Airline.astype(str))
    else:
        print(f"Note: {path.name} is a reporting-carrier file; some regional flights may be missing")
        d = d.assign(carrier=d.Reporting_Airline,
                     flight=d.Reporting_Airline + " " + d.Flight_Number_Reporting_Airline.astype(str))
    return d[[*COLS, "carrier", "flight"]]


def hhmm_to_min(s: pd.Series) -> pd.Series:
    """Convert HHMM integers to minutes after midnight (2400 -> 0)."""
    v = s.astype(int)
    return ((v // 100) * 60 + v % 100) % 1440


def airport_zones(apt: pd.DataFrame, zones_path: Path) -> pd.Series:
    """Zone key for each airport (even-odd point-in-polygon on lon/lat)."""
    features = json.loads(zones_path.read_text(encoding="utf-8"))["features"]
    shapes = [(f["properties"]["zone"], [[np.asarray(r) for r in poly]
                                         for poly in f["geometry"]["coordinates"]])
              for f in features]

    def inside(x, y, ring):
        x1, y1, x2, y2 = ring[:-1, 0], ring[:-1, 1], ring[1:, 0], ring[1:, 1]
        cross = (y1 > y) != (y2 > y)
        xi = x1[cross] + (y - y1[cross]) * (x2[cross] - x1[cross]) / (y2[cross] - y1[cross])
        return np.count_nonzero(xi > x) % 2 == 1

    def find(x, y):
        for name, polys in shapes:
            for rings in polys:
                if sum(inside(x, y, r) for r in rings) % 2 == 1:
                    return name
        return min(shapes, key=lambda s: min(np.hypot(r[:, 0] - x, r[:, 1] - y).min()
                                             for p in s[1] for r in p))[0]

    return pd.Series([find(a.longitude_deg, a.latitude_deg) for a in apt.itertuples()], index=apt.index)


def add_clock_times(f: pd.DataFrame, zone: pd.Series) -> pd.DataFrame:
    """Add clock_min, day_shift, arr_ok and cat using date-aware time zone conversion."""
    f = f.dropna(subset=["CRSDepTime", "CRSArrTime", "CRSElapsedTime"]).reset_index(drop=True)
    tz = zone.map(lambda z: ZONES[z][1])
    date = pd.to_datetime(f.FlightDate)
    dep = date + pd.to_timedelta(hhmm_to_min(f.CRSDepTime), unit="min")
    utc = pd.Series(pd.NaT, index=f.index, dtype="datetime64[ns]")
    for name, i in f.groupby(f.Origin.map(tz)).groups.items():
        local = dep[i].dt.tz_localize(name, ambiguous=np.ones(len(i), bool), nonexistent="shift_forward")
        utc[i] = local.dt.tz_convert("UTC").dt.tz_localize(None)
    utc += pd.to_timedelta(f.CRSElapsedTime, unit="min")
    arr = pd.Series(pd.NaT, index=f.index, dtype="datetime64[ns]")
    for name, i in f.groupby(f.Dest.map(tz)).groups.items():
        arr[i] = utc[i].dt.tz_localize("UTC").dt.tz_convert(name).dt.tz_localize(None)
    f["clock_min"] = ((arr - dep).dt.total_seconds() // 60).astype(int)
    f["day_shift"] = (arr.dt.normalize() - date).dt.days.astype(int)
    f["arr_ok"] = (arr.dt.hour * 60 + arr.dt.minute) == hhmm_to_min(f.CRSArrTime)
    f["cat"] = np.select(
        [f.clock_min < 0, f.CRSElapsedTime <= 60, f.clock_min <= 60],
        ["past", "short", "zone"], default="")
    return f


def services(f: pd.DataFrame, dates: list) -> dict:
    """Distinct timetables per route, with the dates each one operates as a hex bit mask."""
    bit = f.FlightDate.map({d: i for i, d in enumerate(dates)})
    keys = ["Origin", "Dest", "flight", "carrier", "CRSDepTime", "CRSArrTime", "CRSElapsedTime",
            "clock_min", "day_shift"]
    grouped = f.assign(bit=bit).groupby(keys, sort=True).bit.agg(list)
    out: dict = {}
    for (o, d, flight, carrier, dep, arr, elapsed, clock, day), bits in grouped.items():
        mask = sum(1 << b for b in set(bits))
        out.setdefault(f"{o}-{d}", []).append(
            [flight, carrier, int(dep), int(arr), int(elapsed), int(clock), int(day), format(mask, "x")])
    return out


def airport_details(codes: list, apt: pd.DataFrame, runways: Path, f: pd.DataFrame,
                    zone: pd.Series) -> dict:
    """Static facts (OurAirports) plus scheduled departure patterns (BTS) per airport."""
    r = pd.read_csv(runways, usecols=["airport_ident", "length_ft", "closed"])
    r = r[r.closed != 1].groupby("airport_ident").length_ft.agg(["size", "max"])
    hour = (f.CRSDepTime.astype(int) // 100) % 24
    hours = pd.crosstab(f.Origin, hour).reindex(columns=range(24), fill_value=0)
    carriers = f.groupby(["Origin", "carrier"]).size()

    def text(v):
        return v if isinstance(v, str) else ""

    out = {}
    for c, a in apt.loc[codes].iterrows():
        region = text(a.iso_region).split("-")
        has_rwy = a.ident in r.index
        out[c] = {
            "lat": round(float(a.latitude_deg), 4), "lon": round(float(a.longitude_deg), 4),
            "name": a["name"], "city": text(a.municipality) or c, "zone": zone[c],
            "state": region[1] if region[0] == "US" else region[0],
            "icao": text(a.icao_code), "size": text(a["type"]).replace("_", " "),
            "elev": None if pd.isna(a.elevation_ft) else int(a.elevation_ft),
            "runways": int(r.loc[a.ident, "size"]) if has_rwy else None,
            "longest": int(r.loc[a.ident, "max"]) if has_rwy and pd.notna(r.loc[a.ident, "max"]) else None,
            "web": text(a.home_link), "wiki": text(a.wikipedia_link),
            "hours": hours.loc[c].tolist() if c in hours.index else [0] * 24,
            "carriers": carriers.loc[c].to_dict() if c in hours.index else {},
        }
    return out


def build_html(data: dict, states: Path, zones: Path) -> str:
    """Inline styles, scripts and data into one portable HTML file."""
    html = (WEB / "index.html").read_text(encoding="utf-8")
    script = "\n".join((WEB / n).read_text(encoding="utf-8") for n in SCRIPTS)
    html = html.replace("/*__CSS__*/", (WEB / "styles.css").read_text(encoding="utf-8"))
    html = html.replace("/*__JS__*/", script)
    html = html.replace("__DATA__", json.dumps(data, separators=(",", ":")).replace("<", "\\u003c"))
    html = html.replace("__STATES__", states.read_text(encoding="utf-8"))
    return html.replace("__ZONES__", zones.read_text(encoding="utf-8"))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--flights", nargs="+", required=True, type=Path)
    for name in ("airports", "runways", "states", "zones"):
        ap.add_argument(f"--{name}", required=True, type=Path)
    ap.add_argument("--out", default="flight_clock_map")
    args = ap.parse_args()
    for p in [*args.flights, args.airports, args.runways, args.states, args.zones]:
        if not p.exists():
            sys.exit(f"Missing file: {p}")

    apt = pd.read_csv(args.airports, usecols=["iata_code", "ident", "icao_code", "latitude_deg",
                                              "longitude_deg", "elevation_ft", "type", "name",
                                              "municipality", "iso_region", "home_link",
                                              "wikipedia_link"])
    apt = apt[apt.iata_code.notna() & (apt["type"] != "closed")].drop_duplicates("iata_code")
    apt = apt.set_index("iata_code")

    raw = pd.concat([read_flights(p) for p in args.flights], ignore_index=True)
    known = raw.Origin.isin(apt.index) & raw.Dest.isin(apt.index)
    codes = sorted(set(raw[known].Origin) | set(raw[known].Dest))
    zone = airport_zones(apt.loc[codes], args.zones)
    f = add_clock_times(raw[known], zone)
    print(f"{len(raw):,} rows; {(~known).sum():,} unknown airport; "
          f"{known.sum() - len(f):,} missing times")
    print(f"Computed arrival matches BTS CRSArrTime: {f.arr_ok.sum():,} of {len(f):,}")
    # A row whose departure, duration and arrival disagree is faulty at source: leave it out
    dropped = int((~f.arr_ok).sum())
    f = f[f.arr_ok]
    print(f"Excluded {dropped:,} rows whose scheduled times contradict each other")

    hit = f[f.cat != ""]
    qualifying = (hit.groupby(["Origin", "Dest", "cat"], as_index=False)
                  .agg(elapsed=("CRSElapsedTime", "median"), clock=("clock_min", "median"),
                       n=("clock_min", "size")))
    qualifying.to_csv(f"{args.out}.csv", index=False)
    print(qualifying.cat.value_counts().to_string())

    every = (f.groupby(["Origin", "Dest"], as_index=False)
             .agg(elapsed=("CRSElapsedTime", "median"), clock=("clock_min", "median"),
                  n=("clock_min", "size"), days=("FlightDate", "nunique"),
                  airlines=("carrier", lambda s: " ".join(sorted(s.unique())))))
    every.to_csv(f"{args.out}_all_routes.csv", index=False)
    codes = sorted(set(every.Origin) | set(every.Dest))
    print(f"{len(every):,} directed routes, {len(codes)} airports")

    dates = sorted(f.FlightDate.unique())
    months = pd.to_datetime(pd.Series(dates)).dt.to_period("M")
    first, last = months.min().strftime("%B %Y"), months.max().strftime("%B %Y")
    data = {"airports": airport_details(codes, apt, args.runways, f, zone),
            "routes": every.to_dict("records"), "services": services(f, dates),
            "dates": [str(d) for d in dates], "zones": ZONES,
            "excluded": dropped,
            "period": first if first == last else f"{first} to {last}"}
    Path(f"{args.out}.html").write_text(build_html(data, args.states, args.zones), encoding="utf-8")


if __name__ == "__main__":
    main()
