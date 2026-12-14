# Route editor (stage 1)

A tourist office builds a route in the browser. There is no login and no server. The draft stays in the browser; the office exports a file.

## Open it

Add `?edit=route` to the map address, for example `/?edit=route` on the site you run (or `/?edit=route&lang=en`). The editor panel opens on the right. Use `?lang=pt` or `?lang=en` for the panel language.

## Build a route

1. Click a landmark on the map, or click the ground near one (within 150 m). The landmark becomes the next stop. You can also pick a place in the list "Add a stop".
2. Choose a text language (PT, EN or ES). Write the title, subtitle and description. Write a text for each stop. A dot on a tab means that language has text.
3. Set the minutes at each stop, the line colour and the start time. The editor works out stop times, distances and the duration.
4. Put the stops in order. Drag a stop by its handle, or use the up and down buttons. The buttons work with the keyboard.
5. Press "Show on the map" to see the line. Press "Preview in 3D" to fly along the route. The map redraws the line after each change.

Legs between stops are straight lines on foot. The editor does not route along streets yet.

## Save and share

- The draft saves in this browser on each change. Clearing the site data removes it.
- "Export JSON" downloads `routes.json`. The file has the same format as `data/routes.json`. Export stops and lists the problems if a route is not ready (for example, fewer than two stops).
- "Import JSON" reads a file in the same format. The editor adds its routes to the list. It rejects a bad file and says which field is wrong. It never runs anything from the file.

## Format notes

- The source text goes in the `*_ru` fields. The editor fills them with the first text it finds (pt, then en, then es). A file imported from `data/routes.json` keeps its Russian text.
- The pt, en and es text goes in an extra `translations` object on each route, in the shape of the `routes` entries in `src/locales/<lang>.js`. The app reads it first: for its own language, a route's `translations` text wins over the locale file and over the `*_ru` text, field by field (title, subtitle, duration, description, stop and leg texts). An empty field falls back to the locale file. The app shows pt, en and ru. It has no es language; the editor stores the es text for later.
- To get the text into the app, put the exported `routes.json` in the city's data folder (`data/routes.json` for Braga) and commit it. The `docs/` folder is in `.gitignore`, so add this page with `git add -f docs/route-editor.md` if you change it.
- A stop may carry a `day` number, as in the `two-days` route. The editor keeps it.

## For developers

- `src/route-edit-core.js` holds the pure logic: model, reorder, validator, import and export. `scripts/route-edit-core.test.mjs` tests it.
- `src/route-tr.js` merges a route's `translations` into the locale entry. `src/data.js` calls it.
- `scripts/check-routes.mjs` runs the same validator on `<data dir>/routes.json`, or on `--file <path>`. It is the superset of the route rules in `check-data.mjs`; check-data wants exactly 3 routes, this script allows 1 to 50. `npm run verify` calls it.
- `src/route-editor.js` and `src/route-editor.css` hold the panel. They load only when `?edit=route` is present.
- Stage 2 (hosted, with login) is not built.
