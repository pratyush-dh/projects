# Flights That Barely Cost Clock Time

An interactive aviation atlas of US domestic schedules: flights that take hours but barely move the clock,
or land before they left. September 2026, 367 airports, 6,073 one-way routes.

**Live demo:** https://pratyush-dh.github.io/projects/flight-clock/

![Screenshot](screenshot.jpg)

## Data and licences

- Flights: US Bureau of Transportation Statistics, Marketing Carrier On-Time Performance (public domain).
- Airports and runways: [OurAirports](https://ourairports.com/data/) (public domain).
- State outlines: [us-atlas](https://github.com/topojson/us-atlas), derived from US Census Bureau boundaries.
- Time zones: [timezone-boundary-builder](https://github.com/evansiroky/timezone-boundary-builder). `data/us_zones.geojson`
  is derived from OpenStreetMap data, (c) OpenStreetMap contributors, available under the
  [Open Database License](https://opendatacommons.org/licenses/odbl/).

The raw flight, airport and runway files are not in this repository; download links are below.

## 1. The basic idea

A flight has two different "durations":

| | Meaning | Example (ATL to BHM) |
|---|---|---|
| Elapsed time | Time that really passes | 51 min |
| Clock difference | Arrival clock reading minus departure clock reading | −9 min |
| Zone shift | The gap between the two, caused by time zones | −60 min |

**clock difference = elapsed time + zone shift**

The atlas finds the routes where this effect is striking and draws them.

## 2. Where the data comes from

| Data | Source | File in this project | Used for |
|---|---|---|---|
| Scheduled flights, Sept 2026 | US Bureau of Transportation Statistics (BTS), "Marketing Carrier On-Time Performance" | `data/bts/marketing_2026_09.csv` | Every route, time and airline |
| Airports | OurAirports `airports.csv` | `data/airports.csv` | Coordinates, names, elevation, links |
| Runways | OurAirports `runways.csv` | `data/runways.csv` | Runway count and longest runway |
| State outlines | `us-atlas` package (from US Census) | `data/states-10m.json` | The base map |
| Time zone boundaries | timezone-boundary-builder (from OpenStreetMap, ODbL licence: credit it if you publish) | `data/us_zones.geojson` | Zone colours and each airport's zone |

Download addresses:
- BTS: `https://transtats.bts.gov/PREZIP/On_Time_Marketing_Carrier_On_Time_Performance_Beginning_January_2018_<YEAR>_<MONTH>.zip`
- Airports and runways: `https://davidmegginson.github.io/ourairports-data/airports.csv` and `.../runways.csv`
- States: `https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json`
- Zones: `https://github.com/evansiroky/timezone-boundary-builder/releases/latest/download/timezones.geojson.zip`

**A lesson from this project:** BTS also publishes a "Reporting Carrier" file. We used it first, and it had no Endeavor Air flights, so ATL to GTR was missing. Use the **Marketing Carrier** file.

## 3. Data processing

All of this is in `flight_clock_map.py`. `main()` runs the steps in order.

| Step | Function | What happens |
|---|---|---|
| 1. Read | `read_flights` | Loads only the needed columns, drops code-share duplicates, builds a carrier label such as `DL/9E` (sold by Delta, flown by Endeavor) |
| 2. Match airports | `main` | Keeps flights whose two airports are in OurAirports |
| 3. Assign zones | `airport_zones` | Tests which time zone polygon contains each airport |
| 4. Compute clock times | `add_clock_times` | See below |
| 5. Quality check | `add_clock_times`, `main` | Compares the computed arrival with BTS's arrival; drops rows that disagree (35 of 630,177) |
| 6. Classify | `add_clock_times` | Labels each flight |
| 7. Summarise | `main`, `services` | One row per route; one entry per distinct timetable, with the dates it runs |
| 8. Airport facts | `airport_details` | Runways, departures by hour, airline counts |
| 9. Build | `build_html` | Pastes styles, scripts and data into one HTML file |

### Step 4, the important one

1. Take the departure date and local time at the origin.
2. Convert it to UTC using the origin's time zone name (for example `America/New_York`).
3. Add the scheduled elapsed minutes.
4. Convert the result into the destination's time zone.
5. Clock difference = arrival date and time minus departure date and time.

Never subtract the two clock readings or type in "UTC−5". Daylight saving time, Arizona and the Date Line would all break it.

### Step 6, the categories (checked in this order)

| Code | Rule | Count (route entries) |
|---|---|---|
| `past` | clock difference below 0 | 7 |
| `short` | elapsed 60 min or less | 212 |
| `zone` | clock difference 60 min or less | 369 |
| `other` | everything else | not counted |

A route can be in more than one category, because different flights on it have different schedules.

### Outputs
- `index.html`: the app
- `data/qualifying_routes.csv`
- `data/all_routes.csv`: all 6,073 one-way routes

## 4. How the app is put together

It is one HTML file with no server. Python builds it from `web/`:

| File | Job | Change it when you want to... |
|---|---|---|
| `index.html` | Page skeleton and title text | reword the masthead, change fonts |
| `styles.css` | Colours, fonts, layout, phone rules | restyle anything |
| `time.js` | Time zone arithmetic and formatting | change how times are written |
| `data.js` | Indexes the data, builds the discoveries | add or edit a discovery, add an airline name |
| `map.js` | Draws zones, states, routes, airports; zoom | change how the map looks or behaves |
| `panels.js` | HTML for the lists and detail panels | change what a panel shows |
| `main.js` | Remembers selections, handles clicks, search, theme | change what happens on interaction |

The libraries are D3 (drawing, map projection, zoom) and topojson-client (reads the state file). Both load from the internet, as do the fonts.

### The one pattern to understand

```
you click  ->  main.js changes `state`  ->  update()  ->  panels and map redraw from `state`
```

`state` holds the current discovery, airport, route, flight, date, zone, sort and filters. To add a feature, usually: add a value to `state`, change it on a click, and read it while drawing.

Clicks are handled in one place in `main.js`. A button only needs an attribute: `data-airport="ATL"`, `data-route="ATL-BHM"`, `data-collection="before"` or `data-zone="central"`.

## 5. Layout

```
+---------------------------------------------------------------+
|  edition note          TITLE (centred)            theme switch |
+--------------+----------------------------------+--------------+
| search       |  legend                    zoom  | details      |
| discoveries  |                                  | (appears     |
| route list   |             MAP                  |  only after  |
|              |                      GU    PR    |  a click)    |
|              |  time zone bar with live clocks  |              |
+--------------+----------------------------------+--------------+
```

- Column widths are `--side` and `--panel` at the top of `styles.css`.
- At 900 px and narrower (phones), the map goes on top and the list becomes a draggable bottom sheet. The details panel slides up over it. Phones also use one discovery menu, a Filters button, two lines per route, a Time zones button for the clocks, and fewer airports until you zoom in.
- The map is three layers: `#base` (states and zones), `#network` (a canvas for thousands of faint lines, which is fast), and `#over` (highlighted routes and airports you can click).
- The projection is Albers USA, which moves Alaska and Hawaii below the mainland. Guam and Puerto Rico get their own boxes.

## 6. Features

| Feature | How to use it | Where the code is |
|---|---|---|
| Discoveries | Click a heading in the left column | `collections` in `data.js` |
| Sorting | "Sort" menu above the list | `SORTS`, `order` in `panels.js` |
| Search | Type a code, city or name; `ATL GTR` finds a route; press `/` to jump there | `matches` in `main.js` |
| Airport view | Click a dot or search | `airportPage` in `panels.js` |
| Airport filters | Direction, frequency, clock-cheap only | `airportEntries` in `panels.js` |
| Direction and time diagram | In the airport view; each dot is a destination | `compass` in `panels.js` |
| Route view | Click a route or list entry | `routePage` in `panels.js` |
| Paired clocks and timeline | In the route view | `face`, `timeline` in `panels.js` |
| Flight and date choice | Menus in the route view | `times` in `panels.js` |
| Time zone filter | Click a zone in the bottom bar | `collectionEntries` in `panels.js` |
| Zoom and reset | Buttons, wheel, drag or pinch | `frame`, `zoom` in `map.js` |
| Light and dark | Switch at top right | `setTheme` in `main.js`, colours in `styles.css` |
| Close or go back | `Esc` or the Close link | `main.js` |
| Shareable view | The address bar records route, airport, view and theme | `syncHash` in `main.js` |

"Regular" or "weekly" means a route runs on at least 4 of the 30 days.

## 7. Making changes

### Rebuild after any edit

Put the BTS CSV in `data/bts/` (rename it `marketing_2026_09.csv`) and `airports.csv` and `runways.csv` in `data/`. Then:

```bash
python -m venv .venv
.venv/Scripts/python -m pip install numpy pandas tzdata      # macOS/Linux: .venv/bin/python
.venv/Scripts/python flight_clock_map.py --flights data/bts/marketing_2026_09.csv --airports data/airports.csv --runways data/runways.csv --states data/states-10m.json --zones data/us_zones.geojson --out index
```

Edit files in `web/`, never `index.html` in this folder's root, which the build overwrites.

### Try these

**Change the title.** Edit the `<h1>` in `web/index.html`.

**Change the accent colour.** In `web/styles.css`, edit `--verm:#cf4318` (light) and `--verm:#ff7a4a` (dark).

**Change a discovery's threshold.** In `web/data.js`, find `id:'still'`. Change `s.elapsed>=75` or `Math.abs(s.clock)<=20`, and update the `deck` sentence to match.

**Add a discovery.** In `web/data.js`, add this inside `collections`, just before the `hubs` line:

```js
  {id:'redeye',title:'Overnight departures',deck:'Leaving at 10 PM or later and landing the next day.',
   items:collect(s=>regular(s)&&s.dep>=2200&&s.dayShift===1,s=>s.dep,40)},
```

`collect(test, score, limit)` keeps timetables that pass `test`, takes one per route, and lists the lowest `score` first. Each timetable `s` has `flight`, `carrier`, `dep`, `arr` (as HHMM numbers), `elapsed`, `clock`, `dayShift` and `dates`.

**Add another month.** Download and unzip it into `data/bts/`, then list both files after `--flights`. The page grows by several megabytes per month, and "weekly" adjusts itself.

**Change the category rules.** They are written twice and must match: `add_clock_times` in the Python file and `category` in `web/data.js`.

### When something breaks
- Blank or stuck on "Plotting the atlas": press `F12`, open **Console**, and read the first red line. It is usually a missing comma or bracket.
- "Missing file": check the path in the command.

## 8. Limits to remember
- Scheduled times, not actual delays.
- US domestic flights from airlines in the BTS file only.
- One month of data, so seasonal routes may be missing.
- The curved lines are drawn for readability. They are not flight paths.
