# OSM buildings v1: fewer false Microsoft outlines

Rev. 2 (after EGM round 1). Date: 2026-12-01. Branch: feat/ms-gates (from main f0ae3a6).
Input: `concepts_brief-osm-buildings.md` (seven-lens brainstorm, not in git). Sections 1 to 4 carry its conclusions.

## 1. Problem

The map draws 82 319 Microsoft (MS) outlines beside 27 283 OSM buildings. An MS outline has no tags. A neural net found it in an aerial image, and its height is a size guess. Some outlines are not buildings. Issue 3 was a 9 m octagon, a tree crown on a grass footway, drawn 9.5 m tall. The open-ground rule (commit da92593) removes that case. The audit `docs/evidence/osm-audit/audit.json` still flags 127 non-OSM outlines on open ground or a footway: 25 and 102 stand above the build caps and stay drawn.

Today nobody can say how many outlines are false. A person who sees one has no way to remove it with a trace. Also, 88 OSM buildings read as "not drawn" in the audit. This spec adds four things: a way to remove one outline, a measured false rate, an honest account of the 88, and one more gate for tree crowns.

## 2. Decisions (owner, final)

1. Keep MS outlines that pass the gates, in the core and in the ring. No OSM-only switch.
2. Target: at most 2 % false MS outlines, as a point estimate on a sample of 250 outlines, with the interval reported. The sample measures the rate. It does not prove it.
3. An exclusion removes only an MS or traced outline. Never an OSM building.
4. DGT Ortofotos 2021 (CC BY 4.0, open WMS, credited in `data/CREDITS.md`) serve for manual checks and labelling only. No geoportal. No LiDAR (needs an account).
5. The exclusion list is a JSON file in the repo. An owner report (GitHub issue, "[looks-wrong]" template) gets an entry in a normal commit with "Fixes #N". No automation. No in-app reporting change.
6. If the crown gate removes real sheds more than 5 % of the time on the labels, it ships report-only.

## 3. Non-goals

- Confidence tiers and distance-based reveal. They need instanced meshes and a new look; the brief ranks them second.
- `building:part` roofs, an MS height cap, a provenance sidecar, uids in the shipped data. None is needed to remove an outline.
- An in-app report link or a crowd queue. GitHub issues and a reviewed commit are enough.
- A fresh OSM download. The core build cache (`data/.cache/buildings-r*c*.json`) is from 2026-09-28. The audit cache (`land-check-raw.json.gz`) is from 2026-11-29. This spec lists the effect (Casa dos Capelães, S3) and does not refresh the cache.
- Growing the tile grid. 13 OSM buildings stand just outside it. They stay undrawn.
- Reaching 2 % by new gates. S4 measures the rate. If the baseline is above 2 %, the owner decides the next stage.

## 4. Alternatives considered

| Option | Result | Why |
| --- | --- | --- |
| OSM-only, delete MS | Rejected | Deletes about 82 000 buildings. One false outline is no case against the source. Breaks the owner's earlier request. |
| Tune constants only (15 % overlap, size caps) | Rejected | Cheap, but cannot name or remove one known outline, and does not measure anything. |
| Overture as a second opinion | Rejected | `data/CREDITS.md` records that Overture holds no building that OSM and MS both lack here. Agreement with it is circular. |
| DGT LiDAR or a municipal geoportal | Rejected | LiDAR needs an account (`data/CREDITS.md`). The geoportal appears nowhere in the repo. Orthophotos are open and serve for manual checks. |
| Tiers (flat, low massing for doubtful outlines) | Deferred | Good second step. Out of scope here (Section 3). |
| Match an exclusion by point, by OSM id or by IoU | Rejected | MS has no id. A point can hit two outlines. IoU needs a projection, a tolerance and tests, and it hides a changed outline. Exact ring match is the same key `stableOrder` already uses. |
| Keep a tombstone slot for a removed outline | Rejected | `stableOrder` already closes a hole with the last record. A removal moves at most one record. See Section 5. |
| Chosen: exclusion list, labelled sample, audit fix, one crown gate | Chosen | Uses data and code in the repo. No new source. |

## 5. What the code does today (main f0ae3a6)

- `scripts/fetch-ms-buildings.mjs` `build()` tests an MS candidate in this order: street cut (`clipStreet`), `inCorridor`, `centreBlob`, `onGround` (open ground at most 200 m², footway at most 150 m², `scripts/open-space.mjs`), then duplicates against landmarks (`markIdx`), OSM (`osmIdx`), traced (`tracedIdx`) and MS (`msIdx`) with `OVERLAP` 0.15, then the remainder pass. Traced outlines join `kept` last (`for (const P of traced) kept.push(P)`).
- Precedence: landmark and OSM win over traced. A traced outline that overlaps OSM or a landmark is dropped at load (`counts.tracedDup`). Traced wins over MS. MS comes last.
- There is no MS exclusion list. OSM has two rules in `scripts/fetch-buildings.mjs`: every id in a landmark `osm_ids` is dropped whole (line 208, any landmark, flag or not); and with `exclude_outline`, an OSM ring whose centroid lies inside the landmark `outline` is dropped (line 218). Leave `excludeOutlines` alone.
- Facade seed: the index of a record in its file (`J.seed + i`, `src/buildings-ms.js`). `stableOrder` (`scripts/stable-order.mjs`) keeps a place by key (the quantised ring, `keyOf`). A vanished record leaves a place. A new record within 30 m takes it. A leftover place closes with the LAST record of the list (rule 4). Only those records move, and `moved <= gone`. A removal re-rolls at most one facade.
- Ring records in `data/tiles-ms/*.json` are `[h * 10, kind, ...deltas]` with `kind` always 0 (`kinds.b = ['ms']`). They do not say MS or traced. Core records have `k`: `ms` (15 839) or `dgt` (64, traced). The 64 traced outlines are all in the core. Traced outlines live in `data/buildings-traced.json` (`{ buildings: [{ p, h, ... }] }`).
- `data/` ships whole to `dist/` (`vite.config.js` `copy-runtime-data`). The exclusion file ships too.
- No CI job and no `npm run verify` step runs the MS build. A person runs it (`node scripts/city.mjs braga --only ms-buildings`).
- A rebuild at f0ae3a6 from the cache reproduces `data/buildings-ms.json` and `data/tiles-ms/` byte for byte (checked 2026-12-01, 17 s). The build writes no timestamp: `fetched` comes from the cache file.
- `counts` printed by the build, for the per-reason diff: `sliver, dupOsm, dupLandmark, dupMs, dupTraced, roadCorridor, centreBlob, centreKept, openGround, footCrossed, streetCut, streetPieces, streetGone, traced, tracedDup, tracedOnGround, remainderTwin, remainder, remainderFrom, remainderHa, newCore, newRing, core, ring, coreOrder`.

## 6. Order of work

One PR per stage, in this order. Each stage ships alone.

| Stage | Output | Map output changes? |
| --- | --- | --- |
| S1 | Exclusion list (empty), build assertion on seed moves | No |
| S4 | Labelled sample and baseline false rate | No |
| S3 | Audit classes and one OSM fix, so 3 rings get drawn | Yes, 3 to 4 OSM rings |
| S2 | Crown gate in shadow; enforced only if the labels allow | Shadow: no |

S4 comes before S2 because S2 reads labels. `scripts/ms-gates.mjs` (S1 creates it) holds the pure helpers of S1, S2 and S3. `scripts/ms-label-lib.mjs` (S4 creates it) holds the pure helpers of S4.

Setup for every stage (a worktree has no cache; `data/.cache/` is gitignored):

```
ln -s /Users/timur_isachenko/Dev/braga-3d/data/.cache data/.cache
```

## 7. S1 Exclusion list

### Why
A person reports one false outline. One commit must remove it, with a trace to the issue. A rebuild must not bring it back, and must not keep a dead entry in silence.

### Files

| Action | File | Change |
| --- | --- | --- |
| Create | `data/overrides/buildings-exclude.json` | `{ "v": 1, "entries": [] }`. It starts empty because the open-ground rule already removes the issue 3 octagon. |
| Create | `scripts/ms-gates.mjs` | Pure helpers (below). Imports only `./geo-lib.mjs` and `node:crypto`. No I/O. |
| Create | `scripts/ms-gates.test.mjs` | Tests 1 to 8. |
| Create | `scripts/ms-exclude-add.mjs` | Print-only helper (below). |
| Modify | `scripts/fetch-ms-buildings.mjs` | Import `outlineKey` (replace the local `keyOf`). Read the file and call `applyExclusions` (below). Add `c.excluded` and `c.ringOrder`. Assert `moved <= gone`. |
| Modify | `scripts/stable-order.test.mjs` | Tests 9 to 11. |
| Modify | `README.md` | One paragraph (Russian, as the file) in "Здания Microsoft": how to add an entry, "Fixes #N". |
| Modify | `scripts/EGM.md` | Name the two new modules that export symbols. |
| Modify | `claude-progress.md`, `feature_list.json` | Evidence, as AGENTS.md requires. |

### Shapes

A ring is `ll = [[lat, lon], ...]`: an open ring (no closing vertex), values at 5 decimals. This is `P.ll` in the build and `b.p` in the data files. `xy = ll.map(toXY)` is the same ring in metres (`toXY` of `scripts/geo-lib.mjs`, origin `ORIGIN` of the city config). S1 needs no `xy`.

`scripts/ms-gates.mjs` exports:

```js
q5(v)                      // Math.round(v * 1e5)
outlineKey(ll) -> string   // ll.map(([la, lo]) => `${q5(la)},${q5(lo)}`).join(';')   (the old keyOf)
outlineId(ll) -> string    // sha1(outlineKey(ll)) as hex, first 12 characters (48 bits)
normRing(p) -> ll          // round each point to 5 decimals, drop a closing duplicate and equal neighbours (the code of the traced block in build())
tracedKeys(doc) -> Set     // doc = data/buildings-traced.json; the outlineKey of normRing(b.p) for each building
decodeTile(t) -> [{ p: ll, h }]   // as decodeTile in fetch-ms-buildings.mjs: t.o = [lat0, lon0] in 1e-5 deg, rec = [h*10, kind, ...deltas]
checkExclusions(doc) -> entries   // throws Error('entry <i>: <what>') on a bad shape; returns doc.entries
applyExclusions(list, entries) -> { kept, excluded, stale, duplicate }
```

`checkExclusions` accepts `{ v: 1, entries: [{ report, reason, added, ring }] }` and nothing else. `report`: integer >= 1. `reason`: 1 to 80 characters, no "http", no "@" (the list ships to the public). `added`: `YYYY-MM-DD`. `ring`: at least 3 points, each `[lat, lon]` with at most 5 decimals (`Math.round(v * 1e5) / 1e5 === v`). An extra key is an error.

`applyExclusions(list, entries)`:
- `list`: any array of objects with an `ll`. In the build it is `kept` (MS, remainder and traced outlines). OSM and landmark outlines are not in `kept`, so no entry can remove them.
- A match is `outlineKey(item.ll) === outlineKey(entry.ring)`. Equal keys remove all items with that key.
- Returns `kept` (the list without the removed items, same order, same objects), `excluded` (`[{ item, i }]`), `stale` (`[{ i, report }]`: entries that no item matches), `duplicate` (`[{ i, report }]`: the later of two entries with one key). It does not change its inputs.

### Matching, and why it is exact

The entry `ring` is copied from the data file, so it is lossless: core records store `[lat, lon]` at 5 decimals, and a tile record decodes to `(o + delta) / 1e5`, which `q5` maps back to the same integers. The build keys its own rings with the same function. A ring that the pipeline changes (an MS refresh, a new street cut) gets a new key, and the entry goes stale. That is the signal we want. IoU or a centroid tolerance would keep a changed outline hidden.

### Insertion point in `build()`

1. At the top of `build()`: read `dataPath('overrides', 'buildings-exclude.json')` (a missing file means no entries), then `checkExclusions`.
2. After `for (const P of traced) kept.push(P);` and before `// heights, split core / ring`: `const ex = applyExclusions(kept, entries)`. If `ex.stale` or `ex.duplicate` is not empty, print each (entry index, report, first vertex) and throw. Nothing is written yet at this point, so the data files stay as they were. Else `kept.splice(0, kept.length, ...ex.kept)` and `c.excluded = ex.excluded.length`. With `--why`, print `excluded <lat>,<lon> <area> m2 report #N`.
3. After `coreSo` and each tile `so`: `if (so.moved > so.gone) throw new Error(...)`. Print `c.ringOrder = { tiles, moved, gone, maxMovedTile }` next to `c.coreOrder`.

Exclusion runs before `stableOrder`, so the removed place is closed by the rule above. A stale entry is a hard failure on purpose. If OSM later maps the house and the MS outline drops as a duplicate, the entry goes stale and the build fails until a person deletes it. The MS build is a manual step, so a failure blocks nobody else.

### `scripts/ms-exclude-add.mjs`

`node scripts/ms-exclude-add.mjs <lat>,<lon> --report <N> --reason "<text>"`. It never writes a file.
1. Read `data/buildings-ms.json` (core, records with `k` `ms` or `dgt`) and the ring tiles of `data/tiles-ms/index.json` whose `bbox` (`[s, w, n, e]`) holds the point; decode with `decodeTile`.
2. An outline "contains" the point when `inPoly(x, y, xy)` of `scripts/open-space.mjs` says so (even-odd rule; a point on the edge may go either way, so use a point inside). The point is `toXY([lat, lon])`.
3. For each MS or traced hit, print one entry (`added` = today). Two hits: print both and say so.
4. If no MS or traced outline contains the point, read `data/buildings.json`, the tiles of `data/tiles/index.json` and the outlines and closed parts of `data/footprints.json`. If one holds the point, print "OSM building: cannot exclude" and exit 1. Else print "no outline here" and exit 1.

### Tests (`node --test`)

`scripts/ms-gates.test.mjs`:
1. `outlineKey` gives `"4155001,-842001;..."`. `outlineId` is 12 hex characters, stable, and different for a ring shifted by 1e-5 degrees.
2. `applyExclusions` removes the item with the equal key, keeps the order and the other objects, and leaves its inputs unchanged.
3. An entry that no item matches is in `stale`, and nothing is removed.
4. Two entries with one ring: the later index is in `duplicate`.
5. An item with `traced: true` can be excluded.
6. `checkExclusions` rejects: a missing `report`, an empty `reason`, a `reason` with "http", a ring of 2 points, a 6-decimal value, a bad date, an extra key. Each message starts with `entry <i>:`. It accepts `{ v: 1, entries: [] }`.
7. The real `data/overrides/buildings-exclude.json` passes `checkExclusions`.
8. Round trip on real data: take 20 `k: "ms"` records of `data/buildings-ms.json` and 20 records of the first tile of `data/tiles-ms/` (through `decodeTile`). Build 40 entries from their rings. `excluded.length` is 40, `stale` is empty. (Skip with a message if the data is absent.)

`scripts/stable-order.test.mjs` (helper `mk(n)` = `[{ key: 'k' + i, x: i * 100, y: 0 }]`, so no record is within `near` = 30 of another):
9. 1 000 records, remove one from the middle: `moved <= 1`, and for every place except the hole, `next[order[i]].key === prev[i].key`.
10. Remove 10 seeded-random records: `moved <= 10`, and every moved place holds a record from the last 10 places of the old list.
11. Replay on real data: `prev` = the keys of `data/buildings-ms.json`; `next` = `prev` minus 25 seeded-random records plus 5 new records far away. `moved <= gone`, and each record that did not move keeps its place. (Skip if the data is absent.)

### Verification

```
ln -s /Users/timur_isachenko/Dev/braga-3d/data/.cache data/.cache   # once; gitignored
npm test
node scripts/fetch-ms-buildings.mjs --build
git diff --exit-code -- data/buildings-ms.json data/tiles-ms ; git status --short data/   # no diff, no new file
npm run verify
node scripts/check-coverage.mjs
node scripts/check-roads.mjs
node scripts/check-walk.mjs --budget only        # limits come from perf/budgets.json
```

Manual proof with a fixture (revert at the end):
1. Get a point inside a drawn MS outline: `node -e "import('./scripts/geo-lib.mjs').then(g=>{const b=JSON.parse(require('fs').readFileSync('data/buildings-ms.json')).buildings.find(x=>x.k==='ms');console.log(g.centroid(b.p).map(v=>v.toFixed(5)).join(','))})"`.
2. `node scripts/ms-exclude-add.mjs <that point> --report 1 --reason test` and paste the entry into the file. Rebuild: `counts.excluded = 1`, `coreOrder.moved <= 1`.
3. Add a made-up entry (a ring in the sea). Rebuild must exit 1 with "stale". Remove it.
4. Run `ms-exclude-add.mjs` on a point inside an OSM building that no MS outline covers: it must print "OSM building: cannot exclude" and exit 1.

### Screenshots
None with an empty list. For the manual proof take one before and one after of the excluded outline (centre pose, 60 m). Read both.

### Done
- Tests 1 to 11 pass. `npm run verify` passes. Data files are byte-identical with an empty list.
- The stale path and the OSM refusal are proved by output pasted in the PR.
- The README paragraph exists.

## 8. S4 Labelled sample

### Why
Without labels the 2 % target means nothing, and S2 has no ground truth.

### Files

| Action | File | Change |
| --- | --- | --- |
| Create | `scripts/ms-label-lib.mjs` | Pure helpers (below). |
| Create | `scripts/ms-label-lib.test.mjs` | Tests below. |
| Create | `scripts/ms-label-sample.mjs` | CLI: load the population, write the sheet, score labels. |
| Create | `docs/evidence/osm-buildings/` | `sample.json`, `sheet.html`, `labels.json`, `labels2.json`, `resolved.json`, `score.json` (force-add). |
| Modify | `claude-progress.md`, `feature_list.json` | Evidence. |

### Population and ids

- Population: every MS outline in the shipped data that a person did not draw. Core: `data/buildings-ms.json` records with `k: "ms"` (15 839). Ring: every record of `data/tiles-ms/*.json` (66 480) whose `outlineKey` is not in `tracedKeys(data/buildings-traced.json)` (today none). The ring record has no `k`, so the traced file is the only way to tell.
- Row id: `outlineId(ll)` (Section 7). It does not depend on the file index, so it survives a rebuild that moves records.
- `sample.json` is valid for one data revision. It holds `{ v: 1, seed, n, built, git, rows }`. `built` is the date and `git` the HEAD sha of the draw.

### Sample

- Size 250: 125 from the core stratum, 125 from the ring stratum.
- Draw (`drawSample(pop, n, seed)`): sort the stratum by `id` (string order); PRNG `mulberry32(seed)` (default seed 20261201); partial Fisher-Yates: for `k` from 0 to `n - 1`, `j = k + floor(rng() * (N - k))`, swap `k` and `j`; take the first `n`. Same seed and same data give the same sample. The draw order is the sheet order (blind, no sort by stratum).
- Row: `{ n, id, stratum, lat, lon, area_m2, ring, ortho }`. `lat, lon` is `centroid(ring)` and `area_m2` is `Math.abs(ringArea(ring))`, both of `geo-lib.mjs`. `ring` is `ll`. `ortho` is the URL below. `n` is the 1-based position.
- Later runs use `--tag <name>`: files become `sample-<name>.json`, `labels-<name>.json`, and so on. The baseline files are never overwritten.
- `--from <file>`: the file is `{ flagged: [{ id, stratum, lat, lon, area_m2, ring }] }` (S2 writes it). The rows are these records, in file order. Use it with `--tag crown`.
- `--city <id>` is the usual flag; paths come from `dataPath`.

### Sheet and imagery

`node scripts/ms-label-sample.mjs [--city braga] [--seed N] [--n 250] [--tag name] [--from file]` writes `sample.json` and `sheet.html`. The sheet has one card per row: `n` and the area only (no stratum, no height). Each card has two panels. Left: the orthophoto. Right: the same image with the outline as an SVG polygon.

The browser loads the images from the DGT server. The sheet embeds no imagery, and the repo keeps none. The URL for a row (same layer and call shape as `scripts/trace-buildings.mjs`):

```
https://cartografia.dgterritorio.gov.pt/wms/ortos2021?service=WMS&version=1.3.0&request=GetMap
  &layers=Ortos2021-RGB&styles=&crs=EPSG:4326&bbox=<s>,<w>,<n>,<e>&width=480&height=480&format=image/png
```

`dLat = 30 / M_LAT` and `dLon = 30 / M_LON` (both from `geo-lib.mjs`); `s = lat - dLat`, `n = lat + dLat`, `w = lon - dLon`, `e = lon + dLon`. This is a 60 m window at 0.125 m per pixel. In WMS 1.3.0 with EPSG:4326 the bbox order is lat, lon. The SVG point for a vertex is `x = (lon - w) / (e - w) * 480`, `y = (n - lat) / (n - s) * 480`. Both panels use one URL, so the browser asks DGT once per card (250 requests). The `<img>` has `loading="lazy"` and, on error, retries twice after 2 s and then shows "no image".

DGT terms: the data is CC BY 4.0. A PR screenshot of a card carries the line "Ortofotos 2021, DGT, CC BY 4.0". The evidence folder holds no imagery.

### Labelling

1. A labeller agent (Sonnet, `playwright-cli` skill) opens `sheet.html` (`file://`), screenshots 8 cards per image and Reads each screenshot. It writes `labels.json`: `[{ id, label, kind, note }]`, one row per sample row.
2. `label`: `building` (a roof lies under at least half of the outline), `false` (no building: tree, shadow, paving, car park, pitch, water, field, vehicle) or `unclear`. `kind`: for `false`, one of `tree, shadow, paving, field, other`; for `unclear`, one of `cloud, shadow, newbuild, noimage, other`; for `building`, empty. A blob that covers a building and its yard is `building` with `note: "blob"`. A panel with no image is `unclear` with `kind: "noimage"`. The 2021 images cannot show a newer house: that is `unclear/newbuild`.
3. A second reader (a fresh agent that sees only the sheet, not `labels.json`) labels all 250 cards into `labels2.json` in the same shape.
4. The owner reads every row where the two files differ, and every `false`, and writes the decision into `resolved.json`: `[{ id, label, kind }]`. The final label of a row is `resolved` if present, else the label both passes share.

### Score

`node scripts/ms-label-sample.mjs --score [--tag name] [--present]` reads `sample*.json`, `labels*.json`, `labels2*.json`, `resolved*.json`. It rejects a label outside the three, a missing or duplicate `id`, an `id` not in the sample, a `false` without `kind`, and a sample row with no final label. It writes `score.json` and prints:

- per stratum: `N` (population size), `n`, counts of `building`, `false`, `unclear`; `rate = false / (false + building)`; the Wilson 95 % interval of that rate; `worst = (false + unclear) / n`;
- pooled: `rate = sum(N_s * rate_s) / sum(N_s)` and `worst` the same way; the interval is the Wilson interval of the pooled rate with n = sum of the `n_s` (an approximation, since the strata weights differ; say so in the output);
- counts of `kind`; the agreement of the two passes (rows with equal labels / n); the number of `unclear` (always printed, never hidden in the rate);
- with `--present`: the same numbers over only the sample ids that still exist in the current data files, and a list of the ids that are gone. This is the check after S2 or after exclusions: no new labelling, and the same outlines on both sides.

Pass rule of this spec: the pooled `rate` is at most 2 %. The per-stratum numbers and `worst` are reported, not gated. Reference Wilson intervals: 0 errors in 250: upper 1.5 %. 5 in 250 (2.0 %): [0.9 %, 4.6 %]. 0 in 125: upper 3.0 %. The sample cannot prove 2 %. It measures.

### Tests (`ms-label-lib.test.mjs`)

1. The same seed gives the same ids; another seed differs. The draw does not depend on the input order.
2. The split is 125 / 125, with no duplicate id. A ring whose key is in `tracedKeys` is not in the population.
3. The URL: bbox order `s,w,n,e`, width and height 480, layer `Ortos2021-RGB`, `dLon` uses `M_LON`.
4. Wilson for (0, 250) is [0, 1.5 %] and for (5, 250) is [0.9 %, 4.6 %], to 0.1 %.
5. `--score` logic: rejects each bad input of the list above. `resolved` overrides a disagreement. `--present` drops a missing id and lists it.
6. The pooled rate for strata (N 15 839, rate 0.02) and (N 66 480, rate 0) is 0.0038 (to 4 decimals).

### Verification

```
npm test
node scripts/ms-label-sample.mjs --city braga            # sample.json + sheet.html
node scripts/ms-label-sample.mjs --city braga            # again: diff of sample.json is empty (the `built` date may differ only on another day)
node scripts/ms-label-sample.mjs --score
```

### Screenshots
Three sheet cards (one `building`, one `false`, one `unclear`) in the PR with the DGT line, and the score output. Read each.

### Done
- The six evidence files are committed (force-add).
- The baseline pooled rate, its interval, the per-stratum numbers, `worst`, the `unclear` count and the pass agreement are in `score.json` and in the PR.
- If the pooled rate is above 2 %, the PR says so and stops. The next stage is the owner's call.

## 9. S3 The 88 OSM buildings that read as not drawn

### What the audit finds, and why (replayed 2026-12-01 on f0ae3a6)

`node scripts/audit-osm.mjs` gives 88 gap rows. The cache holds two elements twice (`r11244034`, `w608324712`), so there are 86 distinct ids. Every id has one cause:

| Class | Ids | Cause | Draw it? |
| --- | --- | --- | --- |
| `schoolRoof` | 40 | `data/schools.json` `roofs`; `src/schools.js` draws each (`stats.roofs`) on a drawn site; all 40 sites are drawn (none is `lm` or a university). `fetch-buildings.mjs` skips a `building=roof` inside a school site. | No. Already drawn. |
| `wayside` | 7 | `data/churches.json` `wayside` entries with `way: 1`; `src/wayside.js` draws a prop at the first vertex. `fetch-buildings.mjs` skips them on purpose. | No. Already drawn. |
| `outsideGrid` | 13 | The vertex centroid lies outside the tile grid (8 at lat 41.630, 4 at lon -8.550, 1 at lon -8.3005). The tile builder keeps a building in the tile of its centroid. | No. Outside the map (Section 3). |
| `tooSmall` | 23 | All under 11 m². 17 are drawn: an OSM outline lies within 3 m, and the 1 m simplifier moved the ring so that the audit's half-area test misses it. 6 are not drawn: three have under 3 vertices after the simplifier (`badGeom` in `fetch-buildings.mjs`, `e.length < 6` in `fetch-tiles.mjs`) and three are under the 4 m² floor of `fetch-tiles.mjs`. | No. Below the MS sliver floor (12 m²). |
| `real` | 3 | See below. | Two yes. One no. |

The 3 `real` ids are the answer to the open question of Rev. 1 (the claim that the audit does not count landmark outlines was wrong: `audit-osm.mjs` lines 135 to 144 count every landmark outline and part). The audit is right. The cause is in `fetch-buildings.mjs`:

- `r19915703` Altice Forum (1 938 m²). The relation has three outer rings. `forum-braga` lists the relation in `osm_ids` with `exclude_outline: true`, so `fetch-buildings.mjs` drops the whole relation. The landmark outline and parts cover the two long rings (lat 41.5400 to 41.5419) and not the third ring, way 159213380 (4 vertices, centre 41.53962, -8.42463). Nothing draws it. A real gap.
- `r11244034` Termas Romanas (77 m²). The same cause: the second outer ring, way 819854794, lies outside the landmark outline. A real gap.
- `w823903849` Casa dos Capelães (270 m²). Not the same cause. `bom-jesus` part 51 draws it from an older shape: 67 m², and the build cache (2026-09-28) has the same 67 m² way. The audit cache (2026-11-29) has the way at 270 m² with a name. The part covers 1 % of the new ring. Something drawn stands there; the OSM way changed after the landmark part was made. No code fix here. A refresh of the build cache and of `footprints.json` would fix it. List it under "Noticed, not touched".

The same replay finds one more ring that the id rule drops without a landmark covering it: `w423244424` (ucp-braga, 799 m², `building=university`). MS draws over it today, so the audit shows no gap.

### Files

| Action | File | Change |
| --- | --- | --- |
| Modify | `scripts/audit-osm.mjs` | In section b: drop duplicate rows (key = id + first vertex). Give each gap a class by `classifyGap` (below). `b_coverage.byClass = { outsideGrid, wayside, schoolRoof, tooSmall, real }` counts distinct gaps. `b_coverage.gaps` = `byClass.real`; `b_coverage.rawGaps` = the sum (the old definition). `b_coverage.list` holds all gaps (not the top 60), each `{ id, c, area, building, name, class }`. `--list` still limits the console. |
| Modify | `scripts/ms-gates.mjs` | Add `TINY_M2 = 12` and `classifyGap`. |
| Modify | `scripts/ms-gates.test.mjs` | Test 1 below. |
| Modify | `scripts/fetch-buildings.mjs` | Ring-level id exclusion (below). |
| Modify | `docs/evidence/osm-audit/audit.json` | Regenerate (`node scripts/audit-osm.mjs`); force-add. |
| Modify | `data/buildings.json`, `data/buildings-ms.json`, `data/tiles-ms/` | Regenerate through the pipeline (`--only buildings`, then `--only ms-buildings`). Never edit by hand. |
| Modify | `claude-progress.md`, `feature_list.json` | Evidence. |

`classifyGap({ id, c, area }, ctx) -> 'outsideGrid' | 'wayside' | 'schoolRoof' | 'tooSmall' | 'real'`, with `ctx = { grid: { s, w, n, e }, wayside: Set, roofs: Set }`. `c` is `[lat, lon]` (the centroid, as the audit stores it), `area` in m². The tests run in this order: `c` outside `grid` (tile grid `TILE_GRID.bbox`); `id` in `wayside` (ids of `churches.json` `wayside` entries with `way`); `id` in `roofs` (ids of `schools.json` `roofs`); `area < TINY_M2`; else `real`.

### The `fetch-buildings.mjs` change

Today lines 53 to 60 and 208 drop an element whole when its id is in any landmark `osm_ids`. Change it to per ring:
- Build `idShapes: Map<id, xy[][]>`: for each landmark, its `outline` and every closed part (`closed !== false`), in metres (`toXY`). If a landmark has neither, map its ids to `null`.
- In the ring loop (after `const cxy = toXY(c)`): an id with `null` is dropped whole, as today. An id with shapes is dropped only when `pointInPoly(cxy, shape)` holds for one of them (the function at line 65). A ring in no shape goes on to the normal rules (`excludeOutlines`, wayside, school, and the rest).
- Facade seeds: iterate the elements of `idShapes` last. Today they take no seed, so moving them to the end changes no other `sd`. A re-included ring then takes the next seed at the end. No other record may change `sd` or `gaps`.

Keep `excludeOutlines` as it is (rule two of Section 5).

### Tests
1. `classifyGap`: one gap per class; order: a 9 m² id in `wayside` is `wayside`; a 9 m² id outside the grid is `outsideGrid`; a 9 m² id in none is `tooSmall`; 12 m² is `real`.
2. Before the `fetch-buildings.mjs` change, `node scripts/audit-osm.mjs` gives `rawGaps` 86 and `byClass` `{ outsideGrid: 13, wayside: 7, schoolRoof: 40, tooSmall: 23, real: 3 }`. After the change and a rebuild it gives `rawGaps` 84 and `real: 1` (only Casa dos Capelães remains). If a number differs, explain it in the PR.

### Verification

```
node scripts/audit-osm.mjs --city braga                       # compare byClass with the table
node scripts/city.mjs braga --only buildings                  # needs the Overpass cache; no network for a cached tile
node scripts/city.mjs braga --only ms-buildings
git diff --stat data/buildings.json data/buildings-ms.json data/tiles-ms
npm test && npm run verify
node scripts/check-coverage.mjs
node scripts/check-roads.mjs
node scripts/check-walk.mjs --budget only
```

Pass criteria for the rebuild: `data/buildings.json` gains only new records (the Forum ring, the Termas ring, and `w423244424` if the replay holds). The records keep their order, so every other `sd` and `gaps` are unchanged. `coreOrder.moved <= coreOrder.gone` and each tile too. The MS file loses at most the outline under `w423244424`. List every added record (id, centre, area) in the PR.

### Screenshots
The Forum ring at 41.53962, -8.42463 (orbit, 150 m), before and after. One school roof site with `stats.roofs` printed (40). One wayside prop. Read each.

### Done
- Every gap has a class in `audit.json`. `byClass` matches the table, or the PR explains the difference.
- The Forum and Termas rings are drawn; Casa dos Capelães is in "Noticed, not touched".
- No other record changed `sd`. Budgets pass.

## 10. S2 Tree-crown gate

### Why
The open-ground rule catches a blob on mapped open ground. A crown in a private garden or a street verge has no open ground under it. Its shape and its isolation still tell it from a house.

### The rule (one fixed rule)

`P.ll` is the ring after the 1 m `simplifyRing` of the build (an open ring, outer ring only; MS outlines here have no holes). For an outline with area A (m²), perimeter L (m):

- `C = 4 * PI * A / L^2` (Polsby-Popper). Circle 1.00, regular octagon 0.95, square 0.79, 1:2 rectangle 0.70.
- `{ long, short } = minAreaRect(ll)` of `geo-lib.mjs` (minimum-area rectangle). `D = long`. `E = long / short`. `R = A / (long * short)`. A square or a house is 0.9 to 1.0; a regular octagon 0.83; a circle 0.79.
- `V = ll.length`.
- `ISO`: the smallest distance in metres from the outline to an OSM building, a landmark outline or part, or a traced outline. Other MS outlines do not count. `ISO = 0` when a vertex of one lies inside the other. Else the smallest vertex-to-edge distance, both ways. No neighbour: `Infinity`.

An outline is a crown when all of these hold (`CROWN` in `ms-gates.mjs`; this table is the only place with the numbers):

| Test | Value |
| --- | --- |
| `A <= 150` m² | `maxAreaM2: 150` (the footway cap) |
| `D <= 14` m | `maxDiameterM: 14` |
| `C >= 0.85` | `minC: 0.85` |
| `R <= 0.88` | `maxR: 0.88` |
| `E <= 1.3` | `maxE: 1.3` |
| `V >= 6` | `minVertices: 6` |
| `ISO > 20` m | `minIsoM: 20` |

Measured on the shipped data (replay 2026-12-01): the rule flags 28 of 82 319 MS outlines (7 core, 21 ring). So S2 moves the false rate by at most 0.03 points. It is a precision tool, not the main lever for the 2 % target.

### Pure helpers (`ms-gates.mjs`)

```js
CROWN                                  // the constants above
shapeMetrics(ll) -> { A, L, C, R, E, D, V }          // A from ringArea, L from toXY, long/short from minAreaRect
isoDistance(xy, neighbours) -> number                // neighbours: [{ xy }]; inPoly from open-space.mjs for the containment test
crownCheck(ll, neighbours) -> { flagged, m, iso }    // cheap exit when A > maxAreaM2; flagged uses CROWN
```

### Where it runs in `build()`

A local closure `crown(P, tag)` stands next to `onGround`. It returns true when the outline must drop.
- It calls only for MS outlines. Never on traced outlines (a person drew them), never on OSM or landmarks.
- Neighbours: `[...osmIdx.query(b), ...markIdx.query(b), ...tracedIdx.query(b)]` with `b` = the outline box grown by `minIsoM`. The three indexes are global over the whole bbox, and all exist before the main loop, so a neighbour in another tile counts.
- Call sites: in the main loop, after the last duplicate test and before `msIdx.add(P)`; in the remainder pass, after `overlaps(Q, blockers)`. So only outlines that would be drawn are tested, and a dropped crown never blocks another outline.
- `--crown off|shadow|on` (an invalid value: message and exit 1). Default `shadow`. In `shadow` the outline stays and `c.crownShadow` counts it. In `on` the outline drops and `c.crown` counts it. With `--why`, print `crown <lat>,<lon> <area> m2 C R E D V ISO <id>`.
- `--crown-report <file>` (shadow only) writes `{ rule: CROWN, flagged: [{ id, stratum, lat, lon, area_m2, ring, C, R, E, D, V, ISO }] }`, where `stratum` is `core` or `ring` (`inCore(P.cLL)`). The shadow list holds exactly the outlines that the build draws.
- In `on` mode a neighbour that overlapped a crown by 15 % or more is no longer a duplicate of it and may survive. That is correct. The PR shows `dupMs` and `dupOsm` before and after.

### Labels and the decision (no grid search)

1. Run the shadow build with `--crown-report docs/evidence/osm-buildings/crown-shadow.json`.
2. Label every flagged outline with S4 (`--from crown-shadow.json --tag crown`), at most 60. If more than 60 are flagged, take the ones already in the baseline sample first (their labels exist), then the lowest `id`s. Same two passes and the same `resolved` rule.
3. Write `docs/evidence/osm-buildings/crown-decision.json`: `{ labelled, building, false, unclear, realShedRate, perStratum: { core: {...}, ring: {...} }, decision, date }`. `realShedRate = (building + unclear) / labelled`. An `unclear` outline counts as a real shed (a doubtful outline is not removed). `decision` is `enforce` when `realShedRate <= 0.05`, else `report-only`. With 28 labels one real shed gives 3.6 % and two give 7.1 %.
4. `report-only`: S2 ends with the shadow PR. The report stays; exclusion entries do the rest.
5. `enforce`: a second PR sets the default to `on`. The owner reads the list of drops first (`crown-shadow.json`).
6. After enforcing, run `--score --present`. No new labelling. The pooled rate on the baseline ids that still exist must not be above the baseline pooled rate. This compares the same outlines, so it has power that two fresh samples would lack.

### Files

| Action | File | Change |
| --- | --- | --- |
| Modify | `scripts/ms-gates.mjs` | Add `CROWN`, `shapeMetrics`, `isoDistance`, `crownCheck`. |
| Modify | `scripts/ms-gates.test.mjs` | Tests below. |
| Modify | `scripts/fetch-ms-buildings.mjs` | `--crown`, `--crown-report`, the closure and its two call sites, `c.crownShadow`, `c.crown`. Update the header comment (list the rule). |
| Create | `docs/evidence/osm-buildings/crown-shadow.json`, `sample-crown.json`, `labels-crown.json`, `labels2-crown.json`, `resolved-crown.json`, `crown-decision.json` | Evidence (force-add). |
| Modify | `README.md` | One sentence in "Здания Microsoft": the rule and `--crown`. |
| Modify | `claude-progress.md`, `feature_list.json` | Evidence. |

### Tests (`ms-gates.test.mjs`)
1. A regular octagon 9 m across (built in metres, converted with `toLL`): `C` 0.94 to 0.96, `R` 0.82 to 0.84, `E` 1.0, `V` 8; with no neighbour `crownCheck.flagged` is true.
2. A 32-gon 8 m across is flagged.
3. An 8 x 8 m square (`C` 0.785) and a 5 x 12 m house are not flagged.
4. The square turned 45 degrees: `R` stays 1.0.
5. Neighbours: an OSM-like square with its edge 15 m from the octagon: `iso` about 15, not flagged. At 25 m: flagged. An overlapping neighbour and a containing neighbour give `iso` 0.
6. An octagon of 151 m² is not flagged (cap).
7. The same input twice gives the same result.

### Verification
Shadow PR:
```
node scripts/fetch-ms-buildings.mjs --build --crown shadow --crown-report docs/evidence/osm-buildings/crown-shadow.json
git diff --exit-code -- data/buildings-ms.json data/tiles-ms ; git status --short data/
npm test && npm run verify
```
Enforce PR:
```
node scripts/fetch-ms-buildings.mjs --build --crown on
# paste counts: crown, excluded, openGround, footCrossed, dupMs, dupOsm, coreOrder, ringOrder
npm test && npm run verify
node scripts/check-coverage.mjs        # list cells that went from non-empty to empty
node scripts/check-roads.mjs
node scripts/check-walk.mjs --budget only
node scripts/audit-osm.mjs
node scripts/ms-label-sample.mjs --score --present
```
`git diff` on OSM, landmark and traced files is empty.

### Screenshots (enforce PR; Read each)
1. Centre, map view, before and after.
2. The issue 3 spot, before and after (pose of `issue3-before.png`).
3. One dropped crown, before and after, with its orthophoto card beside it (DGT line).
4. One landmark (Sé): no change.

### Done
- Shadow PR: `crown-shadow.json`, labels and `crown-decision.json` committed. The `unclear` count is in the PR.
- Enforce PR (only on `enforce`): the pooled rate on the present baseline ids is not above the baseline; `moved <= gone`; budgets pass; no OSM, landmark or traced file changed.

## 11. Common verification and evidence

Every stage, before "done":
- `npm test` and `npm run verify`, output pasted.
- `node scripts/check-coverage.mjs` and `node scripts/check-roads.mjs`.
- `node scripts/check-walk.mjs --budget only`: it reads the limits from `perf/budgets.json` and fails on a miss. Do not change that file.
- Data files: `git diff --exit-code -- <files>` and `git status --short data/` (a rebuild from the cache is byte-identical, Section 5). Per-reason drop counts from the `counts` line, diffed against a rebuild of main.
- Drive the real app for any visible change (`playwright-cli` skill) and Read each screenshot.
- Record evidence in `claude-progress.md` and `feature_list.json`. Do not hand-edit `data/*.json`; regenerate.
- Commit message: plain; "Fixes #N" for an exclusion.

## 12. Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| The exclusion list ships to the public (`dist/`) | A rude or private reason is public | `checkExclusions`: at most 80 characters, no "http", no "@". Reasons are neutral by convention. |
| An entry goes stale (MS refresh, new gate, OSM now maps the house) | The MS build fails | Intended. No silent return of a false outline. The build stops before it writes; a person deletes or re-adds the entry. Only the manual MS step runs it (no CI, no `verify`). |
| A clean checkout has no 125 MB MS cache | The data cannot be rebuilt there | Setup symlink (Section 6). The shipped data files are the source of truth for labels and entries. |
| The crown gate removes real sheds | A real small building disappears | One fixed rule, shadow first, all flagged outlines labelled, report-only above 5 % (Decision 6). Only 28 outlines are flagged today. |
| DGT images are from 2021 | New houses read `unclear` and the rate is biased | `unclear` is counted and printed; `worst` counts it as false. |
| One agent labels badly | The measured rate is off | A second reader labels all 250 cards; the owner reads every disagreement and every `false`. |
| The baseline rate is above 2 % | The target is missed | S4 reports it and stops. The owner picks the next stage. |
| Two OSM caches differ in age (Sep 28 and Nov 29) | The audit shows gaps that a refresh would close (Casa dos Capelães) | Named in S3. A refresh is out of scope. |

## 13. Decisions

Taken by the implementer: function and file names inside the tables above, the report layout, `ms-exclude-add.mjs` as a print-only helper, the HTML of the sheet.

Brought to the owner: what to do if the baseline pooled rate is above 2 %; whether to flip the crown default to `on` (only if the decision file says `enforce`); whether to refresh the build cache and `footprints.json` (Casa dos Capelães).
