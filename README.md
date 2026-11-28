# US weather board

**Live demo: [vazyvazy123.github.io/us-weather-board](https://vazyvazy123.github.io/us-weather-board/)** · runs in the browser on generated data

Twenty-four US cities' temperature markets on a made-up prediction-market exchange, drawn two ways. **Tiles** give each
city a pair of thermometer-like ladders, its high and its low for today or tomorrow: every 2° bracket as a bar as long as
its price, against what the city's weather station has read since local midnight, the temperature the market's prices
imply, and the forecast, with your positions and resting orders on the brackets and the rain at the foot. **Map** shows
the lower 48 in an Albers equal-area projection under a temperature field interpolated from about 300 stations, on one
fixed colour scale, with your money in each city as circles. Click any city for its last 30 hours, the market's
temperature as it moved, the forecast and both ladders. Everything on screen comes from a seeded generator; the page
makes no network requests.

![Tiles: each city's high and low brackets against its readings](docs/tiles.png)
![Map: the temperature field from about 300 stations, with your money by city](docs/map.png)
![City panel: the last 30 hours, the market's temperature and the brackets](docs/panel.png)

## Why it is interesting

- **An equal-area map from public-domain census data.** The lower 48 are the US Census state outlines, projected in an
  Albers equal-area conic (standard parallels 29.5° and 45.5°) by a build script and stored as TopoJSON-style arcs: every
  border between two states is kept once and walked forwards by one state and backwards by the other, so neighbours meet
  exactly and the coast and the borders can be stroked separately. The projection has a closed-form inverse, used to
  scatter stations evenly by area.
- **A fixed, perceptual temperature scale.** 0 °F is deep violet and 100 °F red on every view and every day, so a colour
  always means the same temperature. The anchor colours are joined in OKLab and temperature is laid along that path by
  arc length, so every degree is the same visible step; the scale is baked into a 1001-entry table (tenths of a degree).
- **Field interpolation drawn into an ImageData.** Station readings are blended into a grid of 4 px cells with a
  compactly supported Shepard kernel, w = (1 − d²/R²)² / (d² + s²): smooth, no seams where stations leave the
  neighbourhood, and only the 5 × 5 buckets (each R / 2 across) around a cell are searched, each row of buckets one run
  of memory. Only cells on or next to land are worked out. The
  cells become one pixel each in an ImageData, scaled up with smoothing and clipped to the land path; marching squares
  over the same grid give the lines every 10°.
- **The market-implied temperature from a bracket ladder.** Each bracket's price (mid of bid and offer, or the one side
  quoted) is a probability; spread evenly over the bracket's degrees, they form a distribution whose median is the
  temperature the market puts at even odds. The generator prices ladders the other way round: a day's high is the larger
  of what has been read so far and the warmest still to come, so as the day wears on the prices lean onto the reading.
- **Tiles drawn on canvas from a display list.** Each tile is laid out as a list of bars, lines, dots and labels before
  anything is drawn, so the layout is unit-tested: every label stays inside its tile and clear of every other at any
  size. One canvas paints all 24 tiles; an overlay canvas takes the pointer and rings the tile under it, so hovering never
  repaints the tiles.

## Running it

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck, then a static build in dist/ (relative paths: serve it from any sub-path)
npm run preview    # serve the build
npm test           # the unit tests
npm run typecheck
npm run outline    # rebuild src/map/usOutline.ts from the us-atlas states file
```

The address sets the starting state, so any view can be shared or captured:

| Parameter | Values | Default |
|-----------|--------|---------|
| `seed` | any whole number | `10` |
| `view` | `tiles`, `map` | `tiles` |
| `day` | `today`, `tomorrow` | `today` |
| `city` | a city's plain-name slug, e.g. `denver`, `new-york` | none |

Every control carries a `data-testid` (`view-tiles`, `view-map`, `day-today`, `day-tomorrow`, `panel-close`,
`city-<slug>`) for capture scripts. There is no live mode: the page draws once and again only when you change something.

## How it works

```
seed ──► generate()  ──► Snapshot (stations, city weather, ladders, rain markets, your book)
             │
             ├─► buildTiles(snapshot, day) ──► CityTile[] ──► tile layouts ──► one canvas
             │                                    │
             │                                    └──► map marks and labels ──┐
             └─► station readings ──► field grid ──► ImageData + isolines ────┴──► map canvas
```

- **The generator** (`src/demo`) picks a moment (any day of the year, mid-morning in the west to evening in the east) and
  a weather pattern: a climate from latitude, distance to the sea and a sketch of the ground's height; a daily cycle that
  follows the sun; a cold front sweeping east-south-east; and smooth drifting noise. It reads that field at about 300
  stations, follows each city's station every 20 minutes over the last 30 hours, forecasts each day's high and low with a
  smooth error, prices six 2° brackets and two tails around each forecast, a rain market per city and day, and places
  about 15 positions and 15 resting orders on random markets and sides. Entries are the market's own earlier price, give
  or take a few cents, so profit and loss follow from the prices.
- **The models** (`src/tiles/cityModel.ts`, `src/map/mapModel.ts`, `src/panel/dayChart.ts`) turn the snapshot into what
  each view shows. They are pure: no DOM, no canvas.
- **The painters** draw only when their inputs change: the tiles when the day or the size changes, the map's base (land,
  field, lines, borders) when the readings or the size change. Hover rings go on a separate overlay canvas.
- **Timing.** In development each paint's duration is kept on `window.__paints`; every call is guarded by
  `import.meta.env.DEV`, so the production build carries none of it. Measured at 1920 × 1080 in headless Microsoft Edge,
  switching the day 30 times: a tiles repaint (layout and drawing) takes about 2 ms (3 ms at worst) and a full map
  rebuild (field, base and marks) about 10 ms (18 ms at worst). Nothing is drawn while idle.

## Project layout

```
index.html
scripts/build-us-outline.mjs   the outline from us-atlas: projection, shared arcs, thinning
src/
  main.tsx                     the page
  styles.css
  app/urlState.ts              the address ⇄ the starting state
  demo/                        the seeded generator: cities, climate, stations, weather, markets, your book
  market/brackets.ts           bracket prices and spans, the implied temperature
  scale/                       the fixed temperature scale (OKLab) and the palette
  map/                         projection and outline, land mask, field and isolines, map marks and painting
  tiles/                       the city model, the tile grid, tile layout (display lists) and painting
  panel/dayChart.ts            the city panel's 30-hour chart
  text/words.ts                money, degrees, prices, hover labels
  ui/                          React components: the bar, the views, the panel, the key
test/                          Vitest, one file per area
docs/                          screenshots
```

## Tests

`npm test` runs over a hundred unit tests on the pure modules:

- the temperature scale: its ends, clamping, OKLab round trips and even perceptual steps;
- the projection and outline: the inverse, the fit, shared edges used by exactly the states they divide, rings that
  close, cities inside and the sea outside, the land mask against the exact outline;
- field interpolation: a gradient reproduced, empty cells out of reach, cells skipped on request, pixels, isolines;
- the implied temperature: symmetric, one-bracket and skewed ladders, unpriced brackets;
- the generator's invariants: the same seed gives the same snapshot; readings within sensor noise of the field;
  running high at or above running low and equal to the readings' extremes; prices in 1–99 with bids below offers; each
  ladder's mids summing to about 100¢; brackets below the running high (or above the running low) worth nothing; P&L
  equal to (mark − entry) × contracts; resting orders below their side's offer; Yes and No taken about equally;
- the tile grid and layout (labels inside and apart at several sizes), lines one pixel and text 12 px or more, hit
  testing; map labels clear of each other and of the circles; the words on screen; the address; local time across
  clock changes.

## Data

Everything is generated from the seed: the weather, the stations, the markets, the prices and your positions. The
exchange, its markets and its prices are made up. The state outlines come from [us-atlas](https://github.com/topojson/us-atlas)
(`states-10m.json`), which is derived from the US Census Bureau's cartographic boundary files, in the public domain.

## License

MIT. See [LICENSE](LICENSE).
