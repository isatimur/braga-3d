# OSM buildings v1: fewer false Microsoft outlines

Rev. 3.1 — accepted after 3 EGM rounds. Date: 2026-12-01. Branch: feat/ms-gates (from main f0ae3a6).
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
- A fresh OSM download. The core build cache (`data/.cache/buildings-r*c*.json`) is from 2026-09-28 and is older than the shipped `data/buildings.json` (Section 5). The audit cache (`land-check-raw.json.gz`) is from 2026-11-29. S3 builds from the audit cache (`--from-land`). It downloads nothing.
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
- Facade seed: the index of a record in its file (`J.seed + i`, `src/buildings-ms.js`). `stableOrder` (`scripts/stable-order.mjs`) keeps a place by key (the quantised ring, `keyOf`). A vanished record leaves a place. A new record within 30 m takes it. A leftover place closes with the LAST record of the list (rule 4). Only those records move. A removal re-rolls at most one facade.
- Ring records in `data/tiles-ms/*.json` are `[h * 10, kind, ...deltas]` with `kind` always 0 (`kinds.b = ['ms']`). They do not say MS or traced. Core records have `k`: `ms` (15 839) or `dgt` (64, traced). The 64 traced outlines are all in the core. Traced outlines live in `data/buildings-traced.json` (`{ buildings: [{ p, h, ... }] }`).
- `data/` ships whole to `dist/` (`vite.config.js` `copy-runtime-data`). The exclusion file ships too.
- No CI job and no `npm run verify` step runs the MS build. A person runs it (`node scripts/city.mjs braga --only ms-buildings`).
- A rebuild at f0ae3a6 from the cache reproduces `data/buildings-ms.json` and `data/tiles-ms/` byte for byte (checked 2026-12-01, 17 s, `git status --short data/` empty). The build writes no timestamp: `fetched` comes from the cache file.
- It does not reproduce `data/buildings.json`. The shipped file (17 567 buildings) comes from the OSM pull of 2026-11-28 (`claude-progress.md`, braga-047), and that pull is no longer in `data/.cache/`. `node scripts/fetch-buildings.mjs` on the stored September tiles (`buildings-r*c*.json`) writes 16 995 buildings: it loses 833 shipped records, adds 261, and moves every facade seed after the first change (replay 2026-12-01). The audit cache (`land-check-raw.json.gz`, 2026-11-29) holds the same 17 567 buildings, as the same records, but in another order (replay: set equal, 17 395 of 17 567 positions differ). `fetch-buildings.mjs` gives each record the seed `sd = seq++` in cache order, so the order of the cache decides every facade. S3 needs both fixes (section 9).
- `counts` printed by the build, for the per-reason diff, includes: `scanned, nearBbox, exactDupFiles, inBbox, degenerate, sliver, dupOsm, dupLandmark, dupMs, dupTraced, msHeight, roadCorridor, centreBlob, centreKept, openGround, footCrossed, streetCut, streetPieces, streetGone, traced, tracedDup, tracedOnGround, remainderTwin, remainder, remainderFrom, remainderHa, newCore, newRing, core, ring, coreOrder`. Diff the whole object, not a chosen subset.

## 6. Order of work

One PR per stage, in this order. Each stage ships alone.

| Stage | Output | Map output changes? |
| --- | --- | --- |
| S1 | Exclusion list (empty), build assertion on seed moves | No |
| S4 | Labelled sample and baseline false rate | No |
| S3 | Audit classes, stable facade seeds, one OSM fix, so 3 rings get drawn | Yes, 3 OSM rings (Forum, Termas, Casa dos Capelães) |
| S2 | Crown gate in shadow; enforced only if the labels allow | Shadow: no |

S4 comes before S2 because S2 reads labels. `scripts/ms-gates.mjs` (S1 creates it) holds the pure helpers of S1, S2 and S3. `scripts/ms-label-lib.mjs` (S4 creates it) holds the pure helpers of S4.

Setup for every stage (a worktree has no cache and no `node_modules`; both are gitignored):

```
ln -s /Users/timur_isachenko/Dev/braga-3d/data/.cache data/.cache
ln -s /Users/timur_isachenko/Dev/braga-3d/node_modules node_modules
```

The cache is shared by every worktree through the symlink. No stage writes into it, except the downloads that a stage names.

## 7. S1 Exclusion list

### Why
A person reports one false outline. One commit must remove it, with a trace to the issue. A rebuild must not bring it back, and must not keep a dead entry in silence.

### Files

| Action | File | Change |
| --- | --- | --- |
| Create | `data/overrides/buildings-exclude.json` | `{ "v": 1, "entries": [] }`. It starts empty because the open-ground rule already removes the issue 3 octagon. It is authored input (like `buildings-traced.json`), so the AGENTS.md rule against hand-editing generated geodata does not apply. |
| Create | `scripts/ms-gates.mjs` | Pure helpers (below). Imports `./geo-lib.mjs`, `node:crypto` and (from S2) `inPoly` of `./open-space.mjs`. `open-space.mjs` imports `node:fs`, does no I/O at load and does not import `ms-gates.mjs`, so there is no cycle. The helpers do no I/O. (The `geo-lib.mjs` and `city-lib.mjs` imports read `cities/<id>.json` and `argv` at load; that is the only I/O at import.) |
| Create | `scripts/ms-gates.test.mjs` | Tests 1 to 9. |
| Create | `scripts/ms-exclude-add.mjs` | Print-only helper (below). Imports `decodeTile` and `outlineKey` of `ms-gates.mjs` and `inPoly` of `open-space.mjs`. |
| Modify | `scripts/fetch-ms-buildings.mjs` | Import `outlineKey` and `decodeTile` from `ms-gates.mjs`. Delete the local `keyOf` in `build()` (about line 594; the one in `makeIndex`, about line 249, stays) and the local `decodeTile` (two copies would drift). Read the file, build `makeExclusions` and filter at four places (below). Add `c.excluded` and `c.ringOrder`. Assert that every kept place keeps its key (`placeViolations`). |
| Modify | `scripts/stable-order.test.mjs` | Tests 10 to 12. |
| Modify | `README.md` | One paragraph (Russian, as the file) in "Здания Microsoft": how to add an entry, "Fixes #N". |
| Modify | `scripts/EGM.md` | Name `ms-gates.mjs` as a module that exports symbols. Update the invariants: `ms-exclude-add.mjs`, the stale-entry throw, `placeViolations`. |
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
makeExclusions(entries) -> { isExcluded(ll) -> entry | null, duplicate, stale() }
placeViolations(prev, next, order) -> number[]   // places that must keep their key and do not (below)
```

`checkExclusions` accepts `{ v: 1, entries: [{ report, reason, added, ring }] }` and nothing else. `report`: integer >= 1. `reason`: 1 to 80 characters, no "http", no "@" (the list ships to the public). `added`: `YYYY-MM-DD`. `ring`: at least 3 points, each `[lat, lon]` with at most 5 decimals (`Math.round(v * 1e5) / 1e5 === v`). An extra key is an error.

`makeExclusions(entries)`:
- `isExcluded(ll)` returns the entry (truthy) when `outlineKey(ll) === outlineKey(entry.ring)`, else `null`. `--why` reads `entry.report`. Every call with a match counts a hit for that entry. Equal keys all match, so every item with that key is excluded. The build calls it with `P.ll` at the filter points below. OSM and landmark outlines never reach those points, so no entry can remove them.
- `duplicate` (`[{ i, report }]`): the later of two entries with one key. Computed at construction.
- `stale()` (`[{ i, report }]`): entries with no hit so far. The build calls it once, after the last filter point.
- No item list goes in and none comes out. The exclusion is a filter on candidates, not a removal from the result (see "Insertion points").

`placeViolations(prev, next, order)`: `prev` and `next` are the `[{ key }]` lists given to `stableOrder`, `order` its result. Keys can repeat: compare key multiplicity, so a duplicate key gives no false violation. It returns the places `i < min(prev.length, order.length)` whose old key is still in `next` but whose new record has another key. A place beyond `order.length` was a tail place whose record closed a hole (rule 4); it is not a violation. The build throws when the list is not empty. (The old `moved <= gone` test is true by construction of `stableOrder` and proves nothing.)

### Matching, and why it is exact

The entry `ring` is copied from the data file, so it is lossless: core records store `[lat, lon]` at 5 decimals, and a tile record decodes to `(o + delta) / 1e5`, which `q5` maps back to the same integers. The build keys its own rings with the same function. A ring that the pipeline changes (an MS refresh, a new street cut) gets a new key, and the entry goes stale. That is the signal we want. IoU or a centroid tolerance would keep a changed outline hidden.

Valid targets are all four kinds of shipped ring: an MS outline, a street-cut piece of one (`clipStreet`), a remainder piece, and a traced outline. Shipped rings come from all four. The key of a piece is the key of the piece, not of the outline it was cut from.

### Insertion points in `build()`

An excluded ring must act as if the source never had it. So the filter sits in front of every duplicate test, and an excluded ring never enters `msIdx`, `tracedIdx`, `dups` or `blockers`. It suppresses no neighbour.

1. At the top of `build()`: read `dataPath('overrides', 'buildings-exclude.json')` (a missing file means no entries), then `checkExclusions` and `const ex = makeExclusions(entries)`. If `ex.duplicate` is not empty, print each and throw.
2. Three filter points. At each, `if (ex.isExcluded(P.ll)) { c.excluded++; <why>; continue; }`:
   - candidates (the main loop): after `cand.flatMap(clipStreet)` (street-cut pieces included), before `for (const P of cand) P.was = ...` and the sort. In code: a loop over `pieces` that calls `ex.isExcluded(P.ll)` and keeps the rest (a `.filter` cannot count or print).
   - remainder pieces: in `for (const Q of clipStreet(Q0))`, after the size test and before `inCorridor(Q)`. The piece joins neither `msIdx` nor `kept`.
   - traced outlines: at load, after the ring is normalised and before `polyOf`, so it never reaches `tracedIdx` (where it would block an MS outline as `dupTraced`).
3. After `for (const P of traced) kept.push(P)` and before `// heights, split core / ring`: `const stale = ex.stale()`. If it is not empty, print each (entry index, report, first vertex) and throw. Nothing is written yet, so the data files stay as they were. A `--no-remainder` run makes an entry on a remainder piece stale and fails the build; that is intended. With `--why`, each hit prints `excluded <lat>,<lon> <area> m2 report #N`.
4. Write-after-check order. Compute `coreSo` and every tile `so` first. Run `placeViolations(prev, next, so.order)` on each and throw if any list is not empty. Only then write the core file (today near line 842) and the tiles (near line 858). Reorder the code so that no write comes before the last check; then "nothing written on failure" is true. Print `c.ringOrder = { tiles, moved }` next to `c.coreOrder`: `tiles` is the number of tile orders and `moved` the sum of their moved records.

A stale entry is a hard failure on purpose. An entry is stale when its ring is no longer a candidate (or a remainder or traced outline): an MS refresh, a changed street cut or a changed neighbour gives the ring another key. The build fails until a person deletes or re-adds the entry. The filter runs before the duplicate tests, so an entry whose ring OSM now covers still has a hit and stays harmless. The MS build is a manual step, so a failure blocks nobody else.

### Idempotence (rebuild twice)

The exclusion is a filter on the input, so build 2 sees the same candidates as build 1. They differ in one thing: `written`, the keys of the files that the previous build wrote. A design that removes the ring after the main loop is not idempotent. Replay 2026-12-01 on the shipped data, entry = a 23 m² MS outline that overlaps a 1 709 m² outline (`dupMs` today):

| Design | Build 1 | Build 2 |
| --- | --- | --- |
| Remove after the loop (Rev. 2) | removes the ring; the 1 709 m² twin stays a duplicate and stays out | the ring is not in `written`, so the larger twin sorts first and is drawn, and the ring is its duplicate: `posthoc removed 0`, one record differs from build 1 |
| Filter before the duplicate tests (this Rev.) | `excluded` 1; core 15 902 (baseline 15 903) | byte-identical to build 1: `buildings-ms.json` and all of `data/tiles-ms/` |

The reasoning is not a proof: a neighbour that build 1 drew newly is `was` in build 2 and sorts first. The proof is the double rebuild in "Verification" and the model test 9.

The neighbours of an excluded ring may appear (the twin above, and the pieces that the twin changes). That is intended. The PR lists the difference: records only in the before file and only in the after file (id, centre, area), for the core and for the tiles.

### `scripts/ms-exclude-add.mjs`

`node scripts/ms-exclude-add.mjs <lat>,<lon> --report <N> --reason "<text>"`. It never writes a file.
1. Read `data/buildings-ms.json` (core, records with `k` `ms` or `dgt`) and the ring tiles of `data/tiles-ms/index.json` whose `bbox` (`[s, w, n, e]`) holds the point; decode with `decodeTile`.
2. An outline "contains" the point when `inPoly(x, y, xy)` of `scripts/open-space.mjs` says so (even-odd rule; a point on the edge may go either way, so use a point inside). The point is `toXY([lat, lon])`.
3. For each MS or traced hit, print one JSON object on one line: `{"report":N,"reason":"...","added":"YYYY-MM-DD","ring":[[lat,lon],...]}` (`added` = today). The person pastes it into `entries`. Two hits: print both lines, then a note on stderr that two outlines hold the point.
4. If no MS or traced outline contains the point, read `data/buildings.json`, the tiles of `data/tiles/index.json` and the outlines and closed parts of `data/footprints.json`. If one holds the point, print "OSM building: cannot exclude" and exit 1. Else print "no outline here" and exit 1.

### Tests (`node --test`)

`scripts/ms-gates.test.mjs`:
1. `outlineKey` gives `"4155001,-842001;..."`. `outlineId` is 12 hex characters, stable, and different for a ring shifted by 1e-5 degrees.
2. `makeExclusions([e]).isExcluded(ll)` is true for a ring with the key of `e.ring` and false for another ring. It leaves the entries unchanged. A call with the same ring twice is true twice.
3. An entry that `isExcluded` never matched is in `stale()`. After a match it is not.
4. Two entries with one ring: the later index is in `duplicate`.
5. A piece of an outline is a valid target: a sub-ring with its own key (a street-cut or remainder piece of a larger outline) is excluded by its own key, and the larger outline is not.
6. `checkExclusions` rejects: a missing `report`, an empty `reason`, a `reason` with "http", a ring of 2 points, a 6-decimal value, a bad date, an extra key. Each message starts with `entry <i>:`. It accepts `{ v: 1, entries: [] }`.
7. The real `data/overrides/buildings-exclude.json` passes `checkExclusions`.
8. Round trip on real data: take 20 `k: "ms"` records of `data/buildings-ms.json` and 20 records of the first tile of `data/tiles-ms/` (through `decodeTile`). Build 40 entries from their rings. `isExcluded` is true for all 40 rings and `stale()` is empty. (Skip with a message if the data is absent.)
9. Model of the build loop (idempotence). The test file holds `draw(cands, written, isExcluded)`, which mimics the main loop: skip excluded candidates, sort written first then larger first, keep a candidate unless its box overlaps a kept one by 15 % or more. Candidates: E (small, inside) and N (a larger twin that covers E). Entry = E. `build1 = draw(cands, new Set([key(E)]), ex)` and `build2 = draw(cands, keysOf(build1), ex)` are equal (N drawn, E never). With the exclusion applied after `draw` (the Rev. 2 order) they differ. The model does not prove the real build. The double rebuild in "Verification" does.

`scripts/stable-order.test.mjs` (helper `mk(n)` = `[{ key: 'k' + i, x: i * 100, y: 0 }]`, so no record is within `near` = 30 of another). Each test expects `placeViolations(prev, next, order)` to be `[]`:
10. 1 000 records, remove one from the middle: `order.length` is 999 (the last place no longer exists; its record sits in the hole), and for every place except the hole, `next[order[i]].key === prev[i].key`. `placeViolations` returns the two places for an order that swaps two places whose keys are kept (for example 10 and 11).
11. Remove 10 seeded-random records: every place whose key is kept holds that key, and every record that moved came from the last 10 places of the old list.
12. Replay on real data: `prev` = the keys of `data/buildings-ms.json`; `next` = `prev` minus 25 seeded-random records plus 5 new records far away. `placeViolations` is `[]`. (Skip if the data is absent.)

### Verification

```
ln -s /Users/timur_isachenko/Dev/braga-3d/data/.cache data/.cache   # once; gitignored
ln -s /Users/timur_isachenko/Dev/braga-3d/node_modules node_modules   # once; gitignored
npm test
node scripts/fetch-ms-buildings.mjs --build
git diff --exit-code -- data/buildings-ms.json data/tiles-ms ; git status --short data/   # no diff; an untracked data/overrides/ shows as ?? until committed
npm run verify
node scripts/check-coverage.mjs
node scripts/check-roads.mjs
node scripts/check-walk.mjs --budget only        # limits come from perf/budgets.json
```

Manual proof with a fixture (revert at the end with `git checkout -- data/`):
1. Pick a record of `data/buildings-ms.json` with `k: "ms"` and take its centroid (`centroid` of `geo-lib.mjs`). The centroid of a concave outline can lie outside it. If `ms-exclude-add.mjs` prints "no outline here", take another record.
2. `node scripts/ms-exclude-add.mjs <that point> --report 1 --reason test` and paste the line into `entries`. Rebuild: `counts.excluded = 1`. Keep a copy of `data/buildings-ms.json` and `data/tiles-ms/` (build 1).
3. Rebuild again with no change. `cmp` the core file and `diff -r` the tile folder against build 1: both must be identical, and `counts` must be equal (including `excluded`). This is the idempotence proof. Paste the output.
4. Take an outline that is the only drawn neighbour of a larger one (a `dupMs` pair: print it with `--why` or find it in `counts`). Exclude the smaller. Do steps 2 and 3 again. Build 1 may differ from the baseline by the neighbours. List them (id, centre, area) for the core and for the tiles. Build 2 must equal build 1.
5. Add a made-up entry (a ring in the sea). Rebuild must exit 1 with "stale", and `data/` must stay as it was. Remove it.
6. Run `ms-exclude-add.mjs` on a point inside an OSM building that no MS outline covers: it must print "OSM building: cannot exclude" and exit 1.

### Screenshots
None with an empty list. For the manual proof take one before and one after of the excluded outline (centre pose, 60 m). Read both.

### Done
- Tests 1 to 12 pass. `npm run verify` passes. Data files are byte-identical with an empty list.
- The double rebuild (step 3, and step 4 for a neighbour case) is identical, with the output pasted in the PR.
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
| Create | `docs/evidence/osm-buildings/` | `sample.json`, `sheet.html`, `labels.json`, `labels2.json`, `labels3.json`, `resolved.json`, `score.json` (force-add). |
| Modify | `scripts/EGM.md` | Add `ms-label-lib.mjs` and the CLI. |
| Modify | `claude-progress.md`, `feature_list.json` | Evidence. |

### Population and ids

- Duplicate `outlineId`: two population records with one ring (a tile seam can repeat a ring) count once. Keep the first in file order. `pop` counts distinct ids, and a row id is unique in a sample.
- Population: every MS outline in the shipped data that a person did not draw. Core: `data/buildings-ms.json` records with `k: "ms"` (15 839). Ring: every record of `data/tiles-ms/*.json` (66 480) whose `outlineKey` is not in `tracedKeys(data/buildings-traced.json)` (today none). The ring record has no `k`, so the traced file is the only way to tell.
- Row id: `outlineId(ll)` (Section 7). It does not depend on the file index, so it survives a rebuild that moves records.
- `sample[-tag].json` is valid for one data revision. A drawn sample holds `{ v: 1, seed, n, built, git, pop: { core, ring }, rows }`. `built` is the date and `git` the HEAD sha of the draw. `pop` holds the stratum population sizes `N_s` at the draw; `--score` reads them from here and never recomputes them from current data. A `--from` sample holds `{ v: 1, from, n, built, git, rows }`: `from` is the input file name, and there is no `seed`.
- File names, exactly: `sample.json`, `sheet.html`, `labels.json`, `labels2.json`, `labels3.json`, `resolved.json`, `score.json`; with `--tag name`: `sample-name.json`, `sheet-name.html`, `labels-name.json`, `labels2-name.json`, `labels3-name.json`, `resolved-name.json`, `score-name.json`. No other pattern, so `--score` can never read the files of another tag.

### Sample

- Size 250, proportional allocation: `n_s = 250 * N_s / N` by largest remainder. Today (N 15 839 core, 66 480 ring, 82 319 total) that is 48 core and 202 ring. The sample is self-weighting, so the pooled estimate and its Wilson interval hold as for a simple random sample. The strata are still drawn and reported apart.
- Draw (`drawSample(pop, n, seed)`): sort the stratum by `id` (string order); PRNG `mulberry32(seed)` (default seed 20261201); partial Fisher-Yates: for `k` from 0 to `n - 1`, `j = k + floor(rng() * (N - k))`, swap `k` and `j`; take the first `n`. Same seed and same data give the same sample. The two stratum draws are then merged and shuffled with the same PRNG stream, so the row number does not reveal the stratum. The shuffled order is the sheet order.
- Row: `{ n, id, stratum, lat, lon, area_m2, ring, ortho }`. `lat, lon` is `centroid(ring)` and `area_m2` is `Math.abs(ringArea(ring))`, both of `geo-lib.mjs`. `ring` is `ll`. `ortho` is the URL below. `n` is the 1-based position.
- Later runs use `--tag <name>`: files become `sample-<name>.json`, `labels-<name>.json`, and so on. The baseline files are never overwritten.
- `--from <file>`: the file is `{ flagged: [{ id, stratum, lat, lon, area_m2, ring }] }` (S2 writes it). The rows are these records, in file order, all of them (a census: no draw, no seed). Use it with `--tag crown`. A `--from` run needs `--tag`; without one it exits 1, so it cannot overwrite the baseline files.
- `--city <id>` is the usual flag; paths come from `dataPath`.

### Sheet and imagery

`node scripts/ms-label-sample.mjs [--city braga] [--seed N] [--n 250] [--tag name] [--from file]` writes `sample.json` and `sheet.html`. The sheet has one card per row: `n` and the area only (no stratum, no height). Each card has two panels. Left: the orthophoto. Right: the same image with the outline as an SVG polygon.

The browser loads the images from the DGT server. The sheet embeds no imagery, and the repo keeps none. The URL for a row (same layer and call shape as `scripts/trace-buildings.mjs`):

```
https://cartografia.dgterritorio.gov.pt/wms/ortos2021?service=WMS&version=1.3.0&request=GetMap
  &layers=Ortos2021-RGB&styles=&crs=EPSG:4326&bbox=<s>,<w>,<n>,<e>&width=480&height=480&format=image/png
```

`dLat = 30 / M_LAT` and `dLon = 30 / M_LON` (both from `geo-lib.mjs`); `s = lat - dLat`, `n = lat + dLat`, `w = lon - dLon`, `e = lon + dLon`. This is a 60 m window over 480 pixels, so 0.125 m per requested pixel. The source imagery is 25 cm per pixel (`scripts/trace-buildings.mjs`, the `imagery` line), so the server upsamples it 2 times. A card shows no detail finer than 25 cm. In WMS 1.3.0 with EPSG:4326 the bbox order is lat, lon. The SVG point for a vertex is `x = (lon - w) / (e - w) * 480`, `y = (n - lat) / (n - s) * 480`. Both panels use one URL, so the browser asks DGT once per card (250 requests). The `<img>` has no `loading="lazy"`. On error it retries twice after 2 s and then shows "no image". The labeller waits until every card has `img.complete && naturalWidth > 0` or shows "no image", and aborts when more than 10 % of the cards show "no image".

DGT terms: the data is CC BY 4.0. A PR screenshot of a card carries the line "Ortofotos 2021, DGT, CC BY 4.0". The evidence folder holds no imagery.

### Labelling

1. A labeller agent (Sonnet, `playwright-cli` skill) opens `sheet.html` (`file://`), screenshots 8 cards per image and Reads each screenshot. It writes `labels.json`: `[{ id, label, kind, note }]`, one row per sample row.
2. `label`: `building` (a roof lies under at least half of the outline), `false` (no building: tree, shadow, paving, car park, pitch, water, field, vehicle) or `unclear`. `kind`: for `false`, one of `tree, shadow, paving, field, other`; for `unclear`, one of `cloud, shadow, newbuild, noimage, other`; for `building`, empty. A blob that covers a building and its yard is `building` with `note: "blob"`. A panel with no image is `unclear` with `kind: "noimage"`. The 2021 images cannot show a newer house: that is `unclear/newbuild`.
3. A second reader (a fresh agent that sees only the sheet, not `labels.json`) labels all 250 cards into `labels2.json` in the same shape.
4. A third pass guards against shared false negatives (both readers call a crown, shadow or paving `building`). A fresh agent re-reads every row that both files label `building` and whose `area_m2` is under 150, with the prompt "look for a reason this is not a building". It sees the card only. It writes `labels3.json` in the same shape, with the rows it re-read. No owner step.
5. The owner reads every row where passes differ (including a `labels3` row that is not `building`) and every `false`. `--score` prints that list (id, n, area, labels). The owner writes the decision into `resolved.json`: `[{ id, label, kind }]`. The final label of a row is `resolved` if present, else the label the passes share.

### Score

`node scripts/ms-label-sample.mjs --score [--tag name] [--present]` reads `sample[-tag].json`, `labels[-tag].json`, `labels2[-tag].json`, `labels3[-tag].json` (optional), `resolved[-tag].json` (exact names, above). The scan of current tiles skips `index.json`. It rejects a label outside the three, a missing or duplicate `id`, an `id` not in the sample, a `false` without `kind`, and a sample row with no final label. It writes `score.json` and prints:

- per stratum: `N` (population size), `n`, counts of `building`, `false`, `unclear`; `rate = false / (false + building)`; the Wilson 95 % interval of that rate; `worst = (false + unclear) / n`;
- pooled: `rate = sum(N_s * rate_s) / sum(N_s)` and `worst` the same way, with `N_s` from the header `pop`. With proportional allocation the sample is self-weighting, so the Wilson interval of the pooled rate with n = sum of the `n_s` is valid;
- counts of `kind`; the agreement of the two passes (rows with equal labels / n); the number of `unclear` (always printed, never hidden in the rate);
- with `--present`: the same numbers over only the sample ids that still exist in the current data files, and a list of the ids that are gone. Weight rule: keep the stored `N_s` and scale each by the share of its stratum's sample ids that are still present (`N_s * present_s / n_s`). This is the check after S2 or after exclusions: no new labelling, and the same outlines on both sides.

A `--from` sample (a census, `sample.from` is set) has no population `N_s` and no random draw. A pooled rate and a Wilson interval would mean nothing. For it, `--score` prints and writes only: `n`, the counts of `building`, `false` and `unclear` in total and per stratum, the counts of `kind`, and the agreement of the two passes. It prints no `rate`, `worst` or interval. `--present` works the same way (counts over the ids that still exist).

`--score --tag crown` also writes `docs/evidence/osm-buildings/crown-decision.json`, and no other run writes it. Fields: `labelled` (rows with a final label; the score step already rejects a row without one, so this is `n`), `building`, `false`, `unclear`, `realShedRate = (building + unclear) / labelled`, `perStratum: { core: { building, false, unclear }, ring: { building, false, unclear } }`, `decision` (`enforce` when `realShedRate <= 0.05`, else `report-only`), `date` (today, `YYYY-MM-DD`). Note that `realShedRate` is not the `rate` of the baseline (`false / (false + building)`): it counts an `unclear` outline as a real shed. The file is a proposal. The owner reads the list of flagged outlines before the crown gate is enforced (Decision 6).

Pass rule of this spec: the pooled `rate` is at most 2 %. The per-stratum numbers and `worst` are reported, not gated. Reference Wilson intervals (valid because the sample is proportional): 0 errors in 250: upper 1.5 %. 5 in 250 (2.0 %): [0.9 %, 4.6 %]. Per stratum: 0 in 48 (core) upper 7.4 %; 0 in 202 (ring) upper 1.9 %. The sample cannot prove 2 %. It measures.

### Tests (`ms-label-lib.test.mjs`)

1. The same seed gives the same ids; another seed differs. The draw does not depend on the input order.
2. The split is 48 / 202 (largest remainder), with no duplicate id; a duplicate ring counts once; the first 20 rows hold both strata. A ring whose key is in `tracedKeys` is not in the population.
3. The URL: bbox order `s,w,n,e`, width and height 480, layer `Ortos2021-RGB`, `dLon` uses `M_LON`.
4. Wilson for (0, 250) is [0, 1.5 %] and for (5, 250) is [0.9 %, 4.6 %], to 0.1 %.
5. `--score` logic: rejects each bad input of the list above. `resolved` overrides a disagreement. `--present` drops a missing id and lists it.
6. The pooled rate for strata (N 15 839, rate 0.02) and (N 66 480, rate 0) is 0.0038 (to 4 decimals).
7. A `from` sample: the score has counts, per-stratum counts, kinds and agreement, and no `rate`, `worst` or interval. With tag `crown`, `crown-decision.json` has the fields above. 28 rows with 1 `building` give `realShedRate` 0.036 and `decision` `enforce` (0.036 is at most 0.05). With 2 `building` rows it gives 0.071 and `report-only`. An `unclear` row counts like a `building` row. A `--from` run without `--tag` exits 1.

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

### Overlay re-measure (2026-12-02)

Why: the first pass (18.2 % false) used crops with no outline drawn, so the reader guessed which shape was meant, and one agent did all three passes.

Method. `node scripts/ms-overlay.mjs` (needs `PLAYWRIGHT_CORE`) draws the MS outline (2 px magenta, `svgPoint` formula) and every `data/buildings.json` outline in the crop (1 px cyan) onto each cached crop, into `output/ortho-overlay/` (gitignored). Two independent sonnet readers labelled all 250 overlays in a random order each (50 images per agent, because an agent that reads more than about 120 images loses the earlier ones; a first run with 250 per agent was discarded for that reason). Labels: `building`, `false`, `offset` (a real roof, shifted more than 3 m, or a copy of a cyan outline), `unclear`. The owner read every disagreement (`overlay/resolved-overlay.json`). `node scripts/ms-overlay-score.mjs --merge` lists them; `--score` writes `overlay-score.json`. Files: `docs/evidence/osm-buildings/overlay/labels-A.json`, `labels-B.json`, `resolved-overlay.json`, `overlay-score.json`.

Rate: `false / (false + building + offset)`; `unclear` is left out and printed.

Result (n 250; the readers agreed on 203 rows, kappa 0.67, 47 rows resolved by the owner):

| | n | building | false | offset | unclear | false rate (Wilson 95 %) | offset rate |
| --- | --- | --- | --- | --- | --- | --- | --- |
| pooled | 250 | 164 | 52 | 25 | 9 | 21.6 % [16.9, 27.2] | 10.4 % [7.1, 14.9] |
| core | 48 | | 11 | 5 | | 24.4 % [14.2, 38.7] | 11.1 % |
| ring | 202 | | 41 | 20 | | 20.9 % [15.8, 27.1] | 10.2 % |

Versus the first pass (18.2 %, [13.9, 23.4]): the false rate is higher, not lower. The intervals overlap. With the outline drawn, the reader no longer reads a nearby roof as the target, and an outline on a yard beside a house counts as false or offset. Unclear fell from 19 to 9 for the same reason. A further 10 % of the outlines sit on a real roof but in the wrong place, so only about 68 % of the outlines are clean. The cyan check showed roof lean of 1 to 4 m against the footprint, so the 3 m offset line is soft.

Limits: the readers agree at kappa 0.67 and the owner decided 47 rows, so each decision moves the rate by 0.4 points. The 2 % target stays out of reach by any reading.

## 9. S3 The 88 OSM buildings that read as not drawn

### What the audit finds, and why (replayed 2026-12-01 on f0ae3a6)

`node scripts/audit-osm.mjs` gives 88 gap rows (10 288 m²). The audit makes one row per outer ring of each element. The cache lists 84 elements twice (tile seams: 81 ways, 3 relations), and two of them are gap rows: `w608324712` and `r11244034`. Each pair is the same ring twice (same id, same geometry; replay of 2026-12-01). So the 88 rows are 86 distinct gaps (10 202 m²) whether the key is id plus first vertex or id plus the whole ring. A relation with several outer rings gives several rows with one id and different rings; those stay separate rows. Every gap has one cause:

| Class | Ids | Cause | Draw it? |
| --- | --- | --- | --- |
| `schoolRoof` | 40 | `data/schools.json` `roofs`; `src/schools.js` draws each (`stats.roofs`) on a drawn site; all 40 sites are drawn (none is `lm` or a university). `fetch-buildings.mjs` skips a `building=roof` inside a school site. | No. Already drawn. |
| `wayside` | 7 | `data/churches.json` `wayside` entries with `way: 1`; `src/wayside.js` draws a prop at the first vertex. `fetch-buildings.mjs` skips them on purpose. | No. Already drawn. |
| `outsideGrid` | 13 | The vertex centroid (the mean of the ring's vertices in metres: `centroidOf` in `audit-osm.mjs`, the same rule as the tile builder) lies outside the tile grid (8 at lat 41.630, 4 at lon -8.550, 1 at lon -8.3005). The tile builder keeps a building in the tile of its centroid. | No. Outside the map (Section 3). |
| `tooSmall` | 23 | All under 12 m² (`TINY_M2`; the largest is 11.9 m²). 17 are drawn: an OSM outline lies within 3 m, and the 1 m simplifier moved the ring so that the audit's half-area test misses it. 6 are not drawn: three have under 3 vertices after the simplifier (`badGeom` in `fetch-buildings.mjs`, `e.length < 6` in `fetch-tiles.mjs`) and three are under the 4 m² floor of `fetch-tiles.mjs`. | No. Below the MS sliver floor (12 m²). |
| `real` | 3 | See below. | Yes, all three. |

The 3 `real` ids are the answer to the open question of Rev. 1 (the claim that the audit does not count landmark outlines was wrong: `audit-osm.mjs` lines 135 to 144 count every landmark outline and part). The audit is right. The cause is in `fetch-buildings.mjs`:

- `r19915703` Altice Forum (1 938 m²; the `reincluded` line prints `centroid(ring)` of `geo-lib.mjs`, the area centroid, 41.53962, -8.42465; the mean of the four vertices is -8.42463). The relation has three outer rings. `forum-braga` lists the relation in `osm_ids` with `exclude_outline: true`, so `fetch-buildings.mjs` drops the whole relation. The landmark outline and parts cover the two long rings (lat 41.5400 to 41.5419) and not the third ring, way 159213380 (4 vertices). Nothing draws it. A real gap.
- `r11244034` Termas Romanas (77 m²). The same cause: the second outer ring, way 819854794, lies outside the landmark outline. A real gap.
- `w823903849` Casa dos Capelães (270 m²). `bom-jesus` lists the way in `osm_ids`, so the id rule drops it. The landmark part 51 draws an older shape of it: 67 m², and the September tiles have the same 67 m² way. The 2026-11-29 cache has the way at 270 m² with a name. The part covers 1 % of the new ring. So the per-ring rule below draws this way as well (its centre lies in no landmark shape), and the audit closes this gap. The stale part 51 stays where it is (see "Noticed, not touched"). With the September tiles (67 m²) the per-ring rule would not re-include it.

The earlier draft of this spec expected a fourth ring, `w423244424` (ucp-braga, 799 m²). The replay of 2026-12-01 refutes it: its centre (41.55473, -8.42087) lies in the `ucp-braga` outline and in its part 0, so the per-ring rule drops it, as today. The audit shows no gap there for the same reason.

Replay of the per-ring rule (a copy of `fetch-buildings.mjs`, throw-away, 2026-12-01): with the 2026-11-29 audit cache the rings that it re-includes are exactly `r19915703` (the ring of way 159213380, 1 938 m², centre 41.53962, -8.42465, 4 vertices), `r11244034` (the ring of way 819854794, 77 m², 6 vertices) and `w823903849` (270 m², 6 vertices). With the September tiles it re-includes the first two only. All 29 landmarks that carry `osm_ids` hold at least one closed shape, and no id is in two landmarks (706 distinct ids), so the open-part rule and the shared-id rule below have no case in today's data.

### Files

| Action | File | Change |
| --- | --- | --- |
| Modify | `scripts/audit-osm.mjs` | In section b: drop duplicate rows (key = id + the whole ring, first row kept). Give each gap a class by `classifyGap` (below). Keep `b_coverage.biggest` (top 60 by area, with `levels` and `height`; `--list` prints it) and add a `class` field to its rows. Add `b_coverage.byClass = { outsideGrid, wayside, schoolRoof, tooSmall, real }`. No `list` and no `rawGaps`. The other fields keep their names and count distinct gaps now (below). |
| Modify | `scripts/ms-gates.mjs` | Add `TINY_M2 = 12`, `classifyGap` and `idShapes`. |
| Modify | `scripts/ms-gates.test.mjs` | Tests S3-1 and S3-2 below. |
| Modify | `scripts/stable-order.mjs`, `scripts/stable-order.test.mjs` | Add `stableSeeds` and its tests S3-3 to S3-6 (below). |
| Modify | `scripts/fetch-buildings.mjs` | Commit 1: `--from-land`, `let all`, stable facade seeds. Commit 2: per-ring id exclusion and the `reincluded` counter (below). |
| Modify | `scripts/EGM.md` | Line 126 (whole-id `osm_ids` drop) becomes per-ring. Add `--from-land`, `stableSeeds`, `classifyGap`, `idShapes`. |
| Modify | `docs/evidence/osm-audit/audit.json` | Regenerate in commit 1 (`node scripts/audit-osm.mjs`; no data file changes); force-add. |
| Modify | `data/buildings.json`, `data/buildings.bin.gz` | Commit 2 only: `node scripts/fetch-buildings.mjs --from-land`, then `node scripts/pack-buildings.mjs`. `npm run verify` fails without the pack step (`packed buildings`). Never edit by hand. |
| Check | `data/buildings-ms.json`, `data/tiles-ms/`, `data/tiles/` | Expected byte-identical (below). Rebuild MS (`--only ms-buildings`) and read `git status --short data/`. `fetch-tiles.mjs` reads neither `buildings.json` nor `footprints.json`, so `data/tiles/` cannot change; do not rebuild it. |
| Modify | `claude-progress.md`, `feature_list.json` | Evidence. |

Audit fields after the change. `gaps`: distinct gaps (the old key counted rows; 88 becomes 86, a correction, not a new meaning). `gapM2`, `byTag`, `byAreaClass`, `byRegion`: over the distinct gaps (`gapM2` 10 288 becomes 10 202). `biggest`: unchanged, plus `class`. New: `byClass`; `byClass.real` is the number of gaps that no class explains. A reader of the committed `audit.json` sees these numbers move with no data change, so the PR says so.

`classifyGap({ id, c, area }, ctx) -> 'outsideGrid' | 'wayside' | 'schoolRoof' | 'tooSmall' | 'real'`, with `ctx = { grid: { s, w, n, e }, wayside: Set, roofs: Set }`. `c` is `[lat, lon]` (the centroid, as the audit stores it), `area` in m². The tests run in this order: `c` outside `grid` (tile grid `TILE_GRID.bbox`); `id` in `wayside` (ids of `churches.json` `wayside` entries with `way`); `id` in `roofs` (ids of `schools.json` `roofs`); `area < TINY_M2`; else `real`.

### The `fetch-buildings.mjs` change

Three changes, in this order. Two commits in the PR (below). Commit 1 holds `--from-land`, `stableSeeds`, `classifyGap`, `idShapes`, the `audit-osm.mjs` edits, tests S3-1 to S3-6 and the regenerated `audit.json`. It must not change any data file. Commit 2 holds the per-ring rule that uses `idShapes`, and the regenerated data files. (S3 ships: the owner said go. There is no extra gate.)

1. `--from-land`. `fetch-buildings.mjs` fills `byKey` from `cachePath('land-check-raw.json.gz')` instead of the nine `buildings-r*c*.json` files: every element with `tags.building` that has a node inside `BBOX` (a way's `geometry`, or the `geometry` of a relation member; the box is closed on all sides). It reads the cache and writes nothing to it. The elements keep the order of the file. Replay: this gives the 17 567 buildings of the shipped file, record for record (set equal). The flag is needed because the stored September tiles lose 833 shipped records (Section 5). Without the flag the script behaves as today.
2. Stable facade seeds (`stableSeeds` in `stable-order.mjs`, the same rule as `fetch-tiles.mjs` has by default: a building the written file has keeps its index). Change `const all` to `let all` (it is `const` today). Before `gapsOf`, read the written `data/buildings.json` (if it exists) and call `all = stableSeeds(prevDoc, all)`. Contract: `stableSeeds(prevDoc, recs, pOf = r => r.b.p) -> recs`, a new array sorted by seed, in which every record has `rec.sd` set (it overwrites the `seq++` seed that the loop gave). A record has the shape `{ b: { p }, sd, ... }`; `pOf` returns its ring. Without a `prevDoc` the records keep their `sd` and the order of the list. Rules:
   - `prevDoc` = `{ gaps, buildings: [{ p }] }`. The seed of written record `i` is `i` plus the gaps at or below it (the rule of `seedOf` in `src/buildings.js`).
   - For each record of `all` (in list order): when its `p` (JSON text) is in the written file, it takes that seed. Two records with one `p` take the seeds in file order. Else it is new.
   - New records take the seeds after the largest written seed, in list order.
   - The function sorts `all` by seed and returns it. Seeds that no record takes stay in `gaps` (`gapsOf` as today). A vanished record leaves a gap. A written record never changes its seed.
   Replay: on the shipped file and the audit cache, this makes `data/buildings.json` byte-identical (17 567 records kept, 0 new, `gaps` equal). Without it the same cache gives the same buildings in another order, and every facade moves.
3. Per-ring id exclusion. Today the element loop drops an element whole when its id is in any landmark `osm_ids`. Change it to per ring:
   - `idShapes(footprints, toXY) -> Map<id, xy[][] | null>` (pure, in `ms-gates.mjs`). For each landmark: its `outline` (3+ points) and every part with `pts` of 3+ points and `closed !== false` (the same set `audit-osm.mjs` draws), each in metres. Each id of its `osm_ids` gets these shapes. A landmark with no such shape (for example only open parts) maps its ids to `null`: they are dropped whole, as today. An id in several landmarks gets the shapes of all of them, concatenated; a `null` from any of them makes it `null`.
   - In the ring loop (after `const cxy = toXY(c)`): an id with `null` is dropped whole. An id with shapes is dropped when `pointInPoly(cxy, shape)` holds for one of them (the function at line 65 of `fetch-buildings.mjs`). Any other ring goes on to the normal rules (`excludeOutlines`, wayside, school, and the rest) and, if it passes them all, is a re-included ring.
   - `fetch-buildings.mjs` has no `counts` object. Add a counter `reincluded` next to `excludedById`, print it in the summary line (`excluded landmark ids N, ... re-included rings N`) and print one line per re-included ring: `reincluded <id> <lat>,<lon> <area> m2`. The lat, lon is `c = centroid(ring)` of `geo-lib.mjs` (the value the loop already computes).
- The rule also runs for the other cities hosted in `data/<id>/` (`fetch-buildings.mjs` is shared). It acts only where a landmark `osm_ids` id has a ring outside every landmark shape; S3 numbers are Braga only. `ms-gates.mjs`, the label scripts and `data/overrides/` reach the guimaraes and porto forks only through `sync-engine.sh` when someone runs it; nothing here syncs them.
- Tile queries took only `relation[type=multipolygon]`; `--from-land` keeps an element with `tags.building` and, for a relation, `type=multipolygon` (the replay showed no difference). The audit cache is `{ elements }`, read with `readReply` of `geo-lib.mjs`.
   - No iteration trick for the seeds. A re-included ring is a new record, so `stableSeeds` gives it a seed after the last written one.

Keep `excludeOutlines` as it is (rule two of Section 5).

### Tests
S3-1. `classifyGap`: one gap per class; order: a 9 m² id in `wayside` is `wayside`; a 9 m² id outside the grid is `outsideGrid`; a 9 m² id in none is `tooSmall`; 12 m² is `real`.
S3-2. `idShapes`: a landmark with an outline and one closed and one open part gives two shapes (outline and closed part). A landmark with only open parts gives `null` for its ids. An id in two landmarks gets both shape lists; an id that is `null` in one landmark is `null`.
S3-3. (Test records have the shape `{ b: { p }, sd }`; `prevDoc` is `{ gaps, buildings: [{ p }] }`.) `stableSeeds`, same set in another order: the result has the order and the seeds of the written file.
S3-4. A record that vanished leaves a gap; every other record keeps its seed.
S3-5. New records go after the largest written seed, in list order. Two records with one `p` take two written seeds in file order.
S3-6. Real data (skip if absent): `prevDoc` = `data/buildings.json`; `all` = its records shuffled with a seeded PRNG. The result is the file again, record for record.
S3-7. Audit numbers (not a unit test; a command with a fixed expectation). Before the per-ring change, `node scripts/audit-osm.mjs` gives `gaps` 86 and `byClass` `{ outsideGrid: 13, wayside: 7, schoolRoof: 40, tooSmall: 23, real: 3 }`. After the rebuild it gives `gaps` 83 and `real` 0 (the others unchanged; replay: 88 rows become 84, 86 distinct become 83, 10 202 m² become 7 917 m²). If a number differs, explain it in the PR.

### Verification

Setup: the two symlinks of Section 6.

Commit 1 (`--from-land`, `stableSeeds`, `classifyGap`, `idShapes`, the audit edits, tests S3-1 to S3-6; the per-ring rule not yet in `fetch-buildings.mjs`). It is the clean baseline:
```
npm test
node scripts/audit-osm.mjs --city braga                   # byClass must equal S3-7 "before"; commit audit.json
node scripts/fetch-buildings.mjs --from-land
node scripts/pack-buildings.mjs
node scripts/fetch-ms-buildings.mjs --build
git status --short data/            # empty
git diff --exit-code -- data/       # no output (data/overrides/ is untracked and shows as ?? until S1 is committed)
```
If this baseline is not empty, stop: the seed rule or the cache differs from the replay. The PR shows the output.

Commit 2 (the per-ring change):
```
node scripts/fetch-buildings.mjs --from-land | tee /tmp/fb.log   # the 'reincluded' counter and lines
node scripts/pack-buildings.mjs
node scripts/fetch-ms-buildings.mjs --build
git status --short data/
node scripts/audit-osm.mjs --city braga                       # after
npm test && npm run verify
node scripts/check-coverage.mjs
node scripts/check-roads.mjs
node scripts/check-walk.mjs --budget only
```

Pass criteria:
- The `reincluded` counter is 3 and the three lines are exactly `r19915703` (the Forum ring, 1 938 m², 41.53962,-8.42465), `r11244034` (the Termas ring, 77 m²) and `w823903849` (Casa dos Capelães, 270 m²). Any other id, or one missing, goes to the owner before anything else. Replay evidence of this set is in "What the audit finds".
- The PR holds an id diff of `data/buildings.json`: the records in the new file and not in the old one (none the other way), each with id (from the `reincluded` lines), centre, area and source landmark (`forum-braga`, `termas-romanas`, `bom-jesus`). The new records are the last three of the file. Every other record keeps its position and seed, and `gaps` is the same list: the commit 1 baseline proves it.
- `data/buildings.bin.gz` matches (`npm run verify`, `packed buildings`).
- MS and tile files. Replay on the three new rings: `data/buildings-ms.json` and all of `data/tiles-ms/` are byte-identical to the baseline and the whole `counts` object is equal (no `dupOsm`, `nearOf` or height change). The allowed bound, if a future cache differs: an MS outline that overlaps one of the new rings by 15 % or more leaves as `dupOsm`; an MS outline over 80 m² within 150 m of a new ring may change height through `nearOf`; nothing else may move. Any such change is listed in the PR (id, centre, area, reason) and explained. An unexplained MS change goes to the owner.
- `data/tiles/` shows no change in `git status`.

### Screenshots
The Forum ring at 41.53962, -8.42465 (orbit, 150 m), before and after. Casa dos Capelães (41.55506, -8.37800), before and after, with the landmark part beside it. One school roof site with `stats.roofs` printed (40). One wayside prop. Read each.

### Done
- Every gap has a class in `audit.json`. `byClass` matches S3-7, or the PR explains the difference.
- Commit 1 left every data file byte-identical. Commit 2 added exactly the three rings, as the last three records.
- The Forum, Termas and Casa dos Capelães rings are drawn. The stale part 51 is in "Noticed, not touched".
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
- `--crown-report <file>` (shadow only) writes `{ rule: CROWN, flagged: [{ id, stratum, lat, lon, area_m2, ring, C, R, E, D, V, ISO }] }`, where `stratum` is `core` or `ring` (`inCore(P.cLL)`). The shadow list holds every outline that reaches the crown test and is flagged: after the exclusion filter and after every duplicate test. A flagged outline that the ring-tile filter drops later (`x < 0 ... isCoreTile`, line 811) still appears; with `--crown on` it would go anyway, so the label step wastes at most a few cards.
- In `on` mode a neighbour that overlapped a crown by 15 % or more is no longer a duplicate of it and may survive. That is correct. The PR shows `dupMs` and `dupOsm` before and after.

### Labels and the decision (no grid search)

1. Run the shadow build with `--crown-report docs/evidence/osm-buildings/crown-shadow.json`.
2. Label every flagged outline with S4 (`node scripts/ms-label-sample.mjs --from docs/evidence/osm-buildings/crown-shadow.json --tag crown`), at most 60. All rows are labelled fresh: no label is copied from the baseline sample, so a flagged outline that is also in the baseline sample gets a second, independent label. If more than 60 are flagged, label the 60 lowest `id`s and say so in the PR. Same two passes and the same `resolved` rule. Files: `sample-crown.json`, `sheet-crown.html`, `labels-crown.json`, `labels2-crown.json`, `resolved-crown.json`.
3. `node scripts/ms-label-sample.mjs --score --tag crown` prints the counts of a census (no pooled rate, no interval; Section 8) and writes `score-crown.json` and `docs/evidence/osm-buildings/crown-decision.json`. Section 8 defines the fields and the formula. `realShedRate = (building + unclear) / labelled`. An `unclear` outline counts as a real shed (a doubtful outline is not removed). `decision` is `enforce` when `realShedRate <= 0.05`, else `report-only`. With 28 labels one real shed gives 3.6 % and two give 7.1 %.
4. `report-only`: S2 ends with the shadow PR. The report stays; exclusion entries do the rest.
5. `enforce`: a second PR sets the default to `on`. The owner reads the list of drops first (`crown-shadow.json`).
6. After enforcing, run `--score --present` as a sanity check only. The 28 flagged outlines hit the 250-row sample about 0.09 times, so the rate hardly moves. The effect comes from the crown census: the removed `false` and `building` rows, and the pooled-rate delta computed with the population `N` of the sample header.

### Files

| Action | File | Change |
| --- | --- | --- |
| Modify | `scripts/ms-gates.mjs` | Add `CROWN`, `shapeMetrics`, `isoDistance`, `crownCheck`. |
| Modify | `scripts/ms-gates.test.mjs` | Tests below. |
| Modify | `scripts/fetch-ms-buildings.mjs` | `--crown`, `--crown-report`, the closure and its two call sites, `c.crownShadow`, `c.crown`. Update the header comment (list the rule). |
| Create | `docs/evidence/osm-buildings/crown-shadow.json`, `sample-crown.json`, `sheet-crown.html`, `labels-crown.json`, `labels2-crown.json`, `resolved-crown.json`, `score-crown.json`, `crown-decision.json` | Evidence (force-add). `crown-decision.json` is written by `ms-label-sample.mjs --score --tag crown`. |
| Modify | `README.md` | One sentence in "Здания Microsoft": the rule and `--crown`. |
| Modify | `scripts/EGM.md` | Add `--crown` and `--crown-report`. |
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
- Enforce PR (only on `enforce`): the census effect is stated (removed `false` and `building` rows, pooled-rate delta); `placeViolations` is empty; budgets pass; no OSM, landmark or traced file changed.

## 11. Common verification and evidence

Every stage, before "done":
- `npm test` and `npm run verify`, output pasted.
- `node scripts/check-coverage.mjs` and `node scripts/check-roads.mjs`.
- `node scripts/check-walk.mjs --budget only`: it reads the limits from `perf/budgets.json` and fails on a miss. Do not change that file.
- Data files: `git diff --exit-code -- <files>` and `git status --short data/`. A rebuild of the MS files from the cache is byte-identical (Section 5). A rebuild of `data/buildings.json` is byte-identical only with the S3 flag and seed rule (`--from-land`, `stableSeeds`); before S3 do not rebuild it from the stored tiles. Per-reason drop counts: the whole `counts` object, diffed against a rebuild of main.
- Drive the real app for any visible change (`playwright-cli` skill) and Read each screenshot.
- Record evidence in `claude-progress.md` and `feature_list.json`. Do not hand-edit `data/*.json`; regenerate.
- Commit message: plain; "Fixes #N" for an exclusion.

## 12. Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| The exclusion list ships to the public (`dist/`) | A rude or private reason is public | `checkExclusions`: at most 80 characters, no "http", no "@". Reasons are neutral by convention. |
| An entry goes stale (MS refresh, a changed street cut or neighbour) | The MS build fails | Intended. No silent return of a false outline. The build stops before it writes; a person deletes or re-adds the entry. Only the manual MS step runs it (no CI, no `verify`). |
| A clean checkout has no 125 MB MS cache | The data cannot be rebuilt there | Setup symlink (Section 6). The shipped data files are the source of truth for labels and entries. |
| The crown gate removes real sheds | A real small building disappears | One fixed rule, shadow first, all flagged outlines labelled, report-only above 5 % (Decision 6). Only 28 outlines are flagged today. |
| DGT images are from 2021 | New houses read `unclear` and the rate is biased | `unclear` is counted and printed; `worst` counts it as false. |
| One agent labels badly | The measured rate is off | A second reader labels all 250 cards; a third pass re-reads every agreed `building` under 150 m²; the owner reads every disagreement and every `false`. |
| The baseline rate is above 2 % | The target is missed | S4 reports it and stops. The owner picks the next stage. |
| Two OSM caches differ in age (Sep 28 and Nov 29), and the shipped `buildings.json` matches neither file order | A rebuild from the stored tiles loses 833 buildings and moves every facade seed | S3 builds from the Nov 29 audit cache (`--from-land`) with `stableSeeds`, and proves a byte-identical baseline first (commit 1). |
| A new OSM cache changes which rings the per-ring rule re-includes | The PR list differs from the three expected rings | `counts.reincluded` and the id diff in the PR; any other ring goes to the owner. |
| An exclusion entry hides a neighbour's duplicate | The neighbour appears after the entry | Intended (an excluded ring suppresses nobody). The PR lists the records that appear. |

## 13. Decisions

Taken by the implementer: function and file names inside the tables above, the report layout, `ms-exclude-add.mjs` as a print-only helper, the HTML of the sheet.

Brought to the owner: what to do if the baseline pooled rate is above 2 %; whether to flip the crown default to `on` (only if the decision file says `enforce`). Settled by the owner: S3 ships its data change with `--from-land` and `stableSeeds`; the Casa dos Capelães ring is drawn beside the stale landmark part 51.

## 14. Noticed, not touched

- `bom-jesus` part 51 draws an older, 67 m² shape of Casa dos Capelães. After S3 the 270 m² OSM ring stands beside it (they overlap by 1 %). The part is generated (`footprints.json`); a refresh of the landmark data would replace it.
- `w823903849` is in the `bom-jesus` `osm_ids` (`footprints.json`). A refreshed cache can change the set of re-included rings; the PR list is the check.
- `fetch-terrain-glo30.mjs` reads `buildings.json` (it corrects a terrain node within 12 m of a building for the roof height of the DEM). S3 does not re-run it, so `terrain.json` does not know the three new rings. Also read by `fetch-structures.mjs`, `place-pets.mjs` and `passage-measure.mjs`: `npm run verify` is the check.
- The core cache `data/.cache/buildings-r*c*.json` (Sep 28) is older than the shipped `buildings.json` and the pull of 2026-11-28 is gone. Without `--from-land`, `node scripts/city.mjs braga --only buildings` would regress the data.
