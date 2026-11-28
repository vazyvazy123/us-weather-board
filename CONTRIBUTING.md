# Contributing

This is a small demo: React, TypeScript and Canvas 2D, with no server and no network requests.

## Setup

```sh
npm install
npm run dev        # then open the address it prints
```

Node 20 or later. CI runs Node 22.

## Before a pull request

Run these three checks. CI runs them too, after a dependency audit.

```sh
npm run typecheck
npm test
npm run build
```

If you change `scripts/build-us-outline.mjs`, regenerate the map outline with `npm run outline` and commit the
updated `src/map/usOutline.ts`.

## Code style

- Keep files small and cohesive: 200 to 400 lines is typical, 800 at most. Keep functions short and use early returns.
- Keep pure modules (the projection, the field and its isolines, the temperature scale, bracket prices, the tile layout,
  the generator) apart from the painters in `src/map/mapPaint.ts`, `src/tiles/tilesPaint.ts` and the canvas helpers.
  React holds only the page shell and the controls.
- Give every pure module a test file in `test/`. `npm test` runs them.
- Comments say what the code does now and why: invariants, units, coordinate systems, rendering tricks and performance
  reasons. Leave out dates, history ("used to", "now replaces"), ticket or review ids, TODOs and personal notes.
- Data comes only from the seeded generator in `src/demo/`. Do not add real data, copied fixtures or network requests.
- Names and words on screen are plain English. A colour has one meaning.
- Honour `prefers-reduced-motion`. Buttons are `<button>`s with labels, and the canvas has an `aria-label`.

## Pull requests

Keep a change to one topic, describe what changed and why, and say which checks you ran.

## Reporting a bug

Open an issue with the bug report template. Include the browser and its version, your operating system, the address
from the browser's address bar (it holds the seed, the view, the day and the city), the steps you took, what you
expected and what happened. A screenshot or a short recording helps.
