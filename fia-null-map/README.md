# FIA null map and sparse-county map

Two interactive maps of **where the USDA Forest Inventory and Analysis (FIA) database has gaps**, built from the
public FIADB 9.5 export (plot, condition and tree tables, inventory years 2000 onward).

| Page | What it shows |
|---|---|
| [`index.html`](index.html) · [live](https://pratyush-dh.github.io/projects/fia-null-map/) | Share of NULL values by field category (tree height, diameter, crown, biomass and carbon, species and class, site productivity, stand structure, forest type, disturbance, terrain and ownership, non-tree carbon, plot design). Four geographies (states, counties, Cleland ecodivisions, ~1,700 km² H3 hexagons), two periods (2000-09, 2010 on), a ranking of the worst units, and a per-cell inspector. |
| [`counties.html`](counties.html) · [live](https://pratyush-dh.github.io/projects/fia-null-map/counties.html) | US counties with **no plot at all**, **plots but none forest**, or **fewer than N plots** (N is a slider, default 10), for all plots or the base grid only. |

![Null map, light](media/null-map-light.png)
![Null map, dark](media/null-map-dark.png)
![Sparse counties, light](media/sparse-counties-light.png)
![Sparse counties, dark](media/sparse-counties-dark.png)

Both pages are single self-contained HTML files (data inline), with light, dark and auto themes, keyboard shortcuts
(`L` layers, `Esc` close, `[` and `]` collapse), and a shareable URL state. The basemap tiles, MapLibre GL JS and
fonts load from the internet.

## Results

- Nationally the missing share is small for the core measurements (tree height 1.9% in 2000-09 and 0.1% from 2010,
  crown 4.0% and 0.2%, biomass and carbon 4.3% and 0.1%), but site productivity is missing for about 19% of forest
  conditions in both periods.
- With N = 10 and all plots counted, **214 of 3,221 counties** are flagged: 46 have no sampled plot, 108 have plots but
  no forest plot, 60 have a forest plot but fewer than 10 plots. Virginia (33 independent cities), Kansas, Nebraska,
  the Dakotas and the Puerto Rico municipios account for most of them.

## Definitions

- **NULL share** = records with a NULL value / records, for fields that should be filled for every record in the
  denominator. Denominators: live trees (`TREE.STATUSCD = 1`), forest conditions (`COND_STATUS_CD = 1`), sampled plots
  (`PLOT_STATUS_CD` 1 or 2). Production plots only, `INVYR >= 2000`. A unit needs at least 30 records to be shown.
- Fields that are empty **by design** are left out (damage detail that exists only when there is damage, decay class of
  dead trees, regional extras, site-tree ages, road and water distance, which are forest-plot only). Cubic-foot volume
  is not mapped because it is NULL for 100% of trees under 5 in. DBH, so it would only measure the sapling share. Part of the
  site-productivity gap is structural (site index is not collected on every condition).
- **Plot** (county map) = a physical location (state, unit, county, plot number) with at least one sampled visit since
  2000. **Forest plot** = at least one visit where forest was found.
- Plot coordinates are the public, fuzzed ones. That is irrelevant at the unit sizes used here.

## Caveats

- FIA county codes follow older boundaries. Miami-Dade and Oglala Lakota were remapped; four old Alaska units that were
  split into several boroughs show the old unit's counts on each part (flagged in the inspector). Pacific territories are
  not in the Census boundary file.
- Few plots in a county is not an error: FIA's sample is designed for state and regional estimates.

## Rebuild

Scripts are in [`scripts/`](scripts/). They read the FIADB SQLite export (no database needed). From `scripts/`, with the
export at `../SQLite_FIADB_ENTIRE/SQLite_FIADB_ENTIRE.db`, the Cleland ecodivision polygons at `../ecodivisions.geojson`
(USFS EDW EcomapSections, "Divisions" layer) and the Census 2020 1:20m state and county boundary zips in `data/geo/`:

```
pip install -r ../requirements.txt
python 01_extract_nulls.py      # NULL counts per H3 cell (about 10 min, the tree table dominates)
python 04_extract_geo.py        # same fields by hexagon x state x county x ecodivision
python 05_build_multi.py        # aggregate and write data/nulls_multi.json
python 03_build_html.py         # -> fia_null_map.html (published as index.html)
python 06_county_plot_counts.py # plots per county
python 07_build_counties.py     # -> fia_sparse_counties.html (published as counties.html)
```

`cats.py` defines the field categories; edit it and rerun `05` and `03` to change them.

## Credits and data

FIADB 9.5, USDA Forest Service FIA program (public). County and state boundaries: US Census Bureau cartographic boundary
files 2020. Ecodivisions: USFS Cleland ecoregion Divisions. Hexagons: Uber H3. Basemaps: CARTO (OpenStreetMap
contributors) and Esri World Imagery. Map engine: MapLibre GL JS.
