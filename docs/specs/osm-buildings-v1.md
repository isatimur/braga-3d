# OSM buildings v1: fewer false Microsoft outlines

Rev. 1, draft for EGM review. Date: 2026-12-01. Branch: feat/ms-gates (from main f0ae3a6).
Input: concepts_brief-osm-buildings.md (seven-lens brainstorm, not in git).

## 1. Goal and owner decisions

Goal: at most 2 % false MS outlines on a hand-labelled sample, with the ring kept.

Owner decisions (final):

1. Keep Microsoft (MS) outlines that pass the gates in the outer ring. No OSM-only switch.
2. Target: at most 2 % false MS outlines on a hand-labelled sample.
3. An exclusion may remove only an MS or traced outline. Never an OSM building.
4. DGT Ortofotos 2021 (CC BY 4.0, open WMS, already credited in data/CREDITS.md) may serve for manual spot checks and labelling. No geoportal. No LiDAR (needs an account).
5. The exclusion list is a JSON file in the repo. An owner report (GitHub issue, "[looks-wrong]" template) gets an entry in a normal commit with "Fixes #N". No automation. No in-app reporting change.

Out of scope: confidence tiers, building:part roofs, an in-app report link, an MS height cap, uids in the shipped data, a provenance sidecar.

## 2. What the code does today (checked against main f0ae3a6)

- `scripts/fetch-ms-buildings.mjs` `build()` filters MS candidates in this order: street cut, `inCorridor`, `centreBlob`, `onGround` (open ground <= 200 m², footway <= 150 m², from `scripts/open-space.mjs`), duplicates against landmarks, OSM, traced and MS (`OVERLAP` 0.15), then the remainder pass. Traced outlines join `kept` last.
- Precedence is landmark, traced, OSM, MS. There is no MS exclusion list. (OSM has `excludeIds` and `excludeOutlines` in `fetch-buildings.mjs`; leave them alone.)
- Facade seed: the index of a record in its file (`J.seed + i` in `src/buildings-ms.js`). `stableOrder` (`scripts/stable-order.mjs`) keeps places by key (the quantised ring). A vanished record leaves a place. A new record near it takes the place. Rule 4 closes a leftover place with the LAST record of the list. Only those records move. The last rebuild moved 100 core records.
- So a removal re-rolls at most one facade per removed record. No tombstone is needed. The brief overstated this risk. We add a test (S1) that pins it.
- `docs/evidence/osm-audit/audit.json` (force-added): 88 OSM buildings not drawn (68 core, 20 ring); 50 of them `building=roof`; the largest is Altice Forum `r19915703`.
- `data/` ships whole to `dist/` (`vite.config.js` `copy-runtime-data`). The new override file ships too. Keep its reasons short and neutral.

## 3. Order of work and PRs

One PR per stage. Do them in this order. Each stage can ship alone.

| Stage | Output | Map output changes? |
| --- | --- | --- |
| S1 | Exclusion list, empty at first | No |
| S4 | Labelling script, first 250-outline baseline | No |
| S3 | Audit fix, remaining gaps drawn | Yes, a few OSM buildings |
| S2 shadow | Crown gate in shadow mode, report only | No |
| S2 enforce | Crown gate on | Yes, fewer MS outlines |

S4 comes before S2 because S2 sets its thresholds from labels. Shared helper file: `scripts/ms-gates.mjs` (S1 creates it).

## 4. S1 Exclusion list

### Why
A person reports one false outline. One commit must remove it, with a trace to the issue, and a rebuild must not bring it back or silently keep a dead entry.

### Files

| File | Change |
| --- | --- |
| `data/overrides/buildings-exclude.json` (new) | The list. Starts as `{ "v": 1, "entries": [] }`. Reason: the open-ground rule already removes the issue 3 octagon (`docs/evidence/osm-audit/issue3-after.png`), so no live entry exists yet. |
| `scripts/ms-gates.mjs` (new, pure, no I/O) | `ringArea`, `centroid`, `iou(a, b)`, `matchesEntry(entry, P)`, `applyExclusions(list, entries, { osm, marks })`. |
| `scripts/ms-gates.test.mjs` (new) | Tests below. |
| `scripts/fetch-ms-buildings.mjs` | Read the file with `dataPath('overrides', 'buildings-exclude.json')` (missing file = no entries). Call `applyExclusions` on `kept` after the remainder pass and after traced outlines join, before "heights, split core / ring". Print `c.excluded`. Exit 1 on a stale entry or an OSM hit. |
| `scripts/ms-exclude-add.mjs` (new, under 60 lines) | `node scripts/ms-exclude-add.mjs <lat>,<lon>`: finds the drawn MS or traced outline that contains the point (`buildings-ms.json`, `tiles-ms/`) and PRINTS an entry. It never writes. If an OSM or landmark outline contains the point, it prints "OSM building: cannot exclude" and exits 1. |
| `scripts/stable-order.test.mjs` | Add the index-stability tests below. |
| `data/CREDITS.md` | No change (no new source). |

### Entry format

```json
{ "v": 1, "entries": [
  { "report": 3, "reason": "tree crown on a grass footway", "added": "2026-12-02",
    "ring": [[41.55001, -8.42001], [41.55002, -8.42002], [41.55003, -8.42001]] } ] }
```

`ring` is the outline as drawn, `[lat, lon]`, 5 decimals, copied from the data file. `report` is an integer issue number. `reason` is not empty. `added` is a date. The build checks the shape and fails with the entry index on any other shape.

### Rules

- Match: an entry matches an outline P when the distance between the two centroids is <= 2 m AND IoU(entry.ring, P.xy) >= 0.8. IoU uses a 0.25 m lattice over the union box (deterministic, no clipping library).
- Scope: `applyExclusions` sees only `kept` (MS, remainder and traced outlines). OSM and landmark outlines are never in that list, so they cannot be removed.
- Safety check: if an entry has IoU >= 0.8 with any OSM or landmark outline, the build fails with "entry N names an OSM building".
- Stale: an entry that matches no outline in `kept` fails the build (exit 1). The message lists the entry index, report number and centroid. It also says whether a gate dropped the outline now (then delete the entry) or the outline moved (then re-add it). To tell which, keep the list of outlines dropped by a gate in memory and test the entry against it.
- Two entries matching one outline: build fails (duplicate).
- Order: exclusion runs before `stableOrder`. No tombstone.

### Tests (`node --test`)

`ms-gates.test.mjs`:
1. `iou` of a ring with itself = 1; with a 1 m shifted copy of a 10 x 10 m square about 0.82; disjoint = 0.
2. A match at 1.9 m shift passes; at 2.1 m fails (centroid rule); IoU 0.79 fails.
3. A stale entry is returned in `stale` and none is removed.
4. An entry on an OSM outline returns an `osmHit`; the OSM list is unchanged.
5. A traced outline (`traced: true`) can be excluded.
6. Two entries on one outline return `duplicate`.
7. The real `data/overrides/buildings-exclude.json` parses and passes the shape check.

`stable-order.test.mjs`:
8. 1 000 records, remove one from the middle: `moved <= 1`, every other record keeps its index.
9. Remove k = 10 records: `moved <= k`, and the moved records are the last ones of the old list.

### Verification

```
npm test
node scripts/fetch-ms-buildings.mjs --build           # needs data/.cache/ms-raw/bbox.json; see Open question 1
git diff --stat data/buildings-ms.json data/tiles-ms  # must be empty with an empty list
npm run verify
node scripts/check-coverage.mjs
node scripts/check-roads.mjs
node scripts/check-walk.mjs --budget only             # desktop calls <= 329, phone calls <= 191
```

Manual proof with a fixture: add one real MS outline to the file, rebuild, confirm `counts.excluded = 1` and `coreOrder.moved <= 1`; then add a made-up entry and confirm exit 1 with "stale"; then revert both.

### Screenshots
None needed with an empty list. For the manual proof take one before and one after of the excluded outline (centre pose, 60 m). Read both.

### Done
- Tests 1 to 9 pass. `npm run verify` passes. Data files are byte-identical with an empty list.
- Stale and OSM-hit paths proved by a failing build, output pasted in the PR.
- AGENTS.md or `README.md` gets one line: how to add an entry ("Fixes #N").

## 5. S4 Labelled sample

### Why
Without a labelled sample the 2 % target has no meaning, and S2 has no ground truth.

### Files

| File | Change |
| --- | --- |
| `scripts/ms-label-sample.mjs` (new) | Draw the sample, write the sheet. Also score filled labels. |
| `scripts/ms-label-sample.test.mjs` (new) | Seed, split, Wilson interval, URL shape. |
| `docs/evidence/osm-buildings/` (new, force-add) | `sample.json`, `sheet.html`, `labels.json`, `score.json`. |

### Sample

- Population: records with `k: "ms"` in `data/buildings-ms.json` (core) and `data/tiles-ms/*.json` (ring). Traced (`dgt`) records are excluded: a person drew them.
- Size: 250 = 125 core + 125 ring, simple random without replacement inside each stratum.
- PRNG: mulberry32 seeded from `--seed` (default 20261201). The same seed and data give the same sample.
- Row id: `core:<index>` or `ring:<x>_<y>#<index>` (the index is the facade seed, so it is stable).
- A second mode, `--from <crown-shadow.json>` (used by S2), draws from a list of flagged outlines. Same sheet format. Stratum = `flagged`.

### Sheet

`node scripts/ms-label-sample.mjs --city braga [--seed N] [--n 250] [--out docs/evidence/osm-buildings]`

Writes:
1. `sample.json`: array of `{ n, id, stratum, lat, lon, area_m2, h, ring, ortho, label: null, kind: null, note: "" }`. `ortho` is the DGT URL below.
2. `sheet.html`: one card per outline, in shuffled order, no stratum and no height shown (blind labelling). Each card has two panels side by side: the orthophoto alone, and the same orthophoto with the outline as an inline SVG polygon. The card shows `n` and the area only.

DGT WMS GetMap URL per outline (the same layer and call shape as `scripts/trace-buildings.mjs`):

```
https://cartografia.dgterritorio.gov.pt/wms/ortos2021?service=WMS&version=1.3.0&request=GetMap
  &layers=Ortos2021-RGB&styles=&crs=EPSG:4326&bbox=<s>,<w>,<n>,<e>&width=480&height=480&format=image/png
```

The window is the outline centre +- 30 m (60 m square, 0.125 m per pixel; the source is 0.25 m, so 480 px is enough). In WMS 1.3.0 with EPSG:4326 the bbox order is lat,lon. The panel loads the image straight from the DGT server (no copy kept in the repo; we publish no imagery, as CREDITS.md says). Send the `USER_AGENT` of `geo-lib.mjs` from the script; the HTML page is for the labeller only and is not committed with image data.

### How the labelling is done

1. Serve or open `sheet.html` (`file://` works).
2. A labeller agent (Sonnet, `playwright-cli` skill) opens the sheet and screenshots 8 cards per image. It Reads every screenshot, then writes `label`, `kind` and `note` for each `n` into `labels.json`.
3. Labels: `building` (a roof is under at least half of the outline), `false` (no building: tree, shadow, paving, car park, pitch, water, field, vehicle), `unclear` (cloud, deep shadow, building built after 2021, cannot tell). `kind` for `false`: `tree`, `shadow`, `paving`, `field`, `other`. A merged blob that covers a building plus yard is `building` with `note: "blob"` (reported, not a false positive).
4. A second pass checks the labels: every `false`, every `unclear`, and 25 random `building` rows are re-read by the owner or by a second agent that sees only the cards, not the first labels. Disagreements go to the owner.
5. The owner can use the same URLs in a browser. No other imagery source is allowed (Decision 4).

### Score

`node scripts/ms-label-sample.mjs --score docs/evidence/osm-buildings/labels.json` prints and writes `score.json`:

- false rate = `false` / (`false` + `building`), per stratum, with the Wilson 95 % interval;
- the pooled rate weighted by stratum size (core and ring counts of the files);
- `unclear` count; counts by `kind`.

Reference intervals (Wilson 95 %): 0 errors in 250: upper 1.5 %. 1 in 250: upper 2.2 %. 5 in 250 (2.0 %): upper 4.6 %. 0 in 125: upper 3.0 %. So the sample cannot prove 2 % with confidence; it measures. Pass rule for this spec: point estimate <= 2 % pooled and <= 3 % in each stratum. The report always prints the interval. See Open question 2.

### Tests
1. Same seed gives the same ids; a different seed differs.
2. Split is 125 / 125; no `dgt` record is drawn; no duplicate id.
3. URL: bbox is `s,w,n,e` order; width and height 480; layer `Ortos2021-RGB`.
4. Wilson interval for (0, 250) = [0, 1.5 %] and (5, 250) = [0.9 %, 4.6 %] to 0.1 %.
5. `--score` rejects a label other than the three, and a missing `n`.

### Verification
```
npm test
node scripts/ms-label-sample.mjs --city braga            # writes sample.json + sheet.html
node scripts/ms-label-sample.mjs --score .../labels.json
```
Run it twice and diff `sample.json`: identical.

### Screenshots
Three sheet cards (one `building`, one `false`, one `unclear`) in the PR, plus the score output. Read each.

### Done
- `sample.json`, `sheet.html`, `labels.json`, `score.json` committed with force-add.
- Baseline false rate (before S2) is printed with its interval, per stratum.
- The re-read of S4 step 4 is done and its result noted in `score.json`.

## 6. S3 The 88 OSM buildings not drawn

### What I found (from the cache in the main checkout; top 60 gaps by area, 59 unique ids)

| Class | Count | Why it shows as a gap | Draw it? |
| --- | --- | --- | --- |
| Landmark replaces the OSM outline | 4 rows (3 ids): Altice Forum `r19915703` (a multipolygon relation, 1 938 m²), Termas Romanas `r11244034` (2 rings), Casa dos Capelães `w823903849` | `data/footprints.json` lists the id in `osm_ids` with `exclude_outline: true` (`forum-braga`, `termas-romanas`, `bom-jesus`). The landmark model draws it. The audit does not count landmark outlines as drawn. | Already drawn by the landmark. Fix the audit. Check the landmark renders. |
| Wayside prop | 4: `w159144795`, `w407006302`, `w823906102`, `w608324712` | `data/churches.json` `wayside` ways; `src/wayside.js` draws them; `fetch-buildings.mjs` skips them on purpose. | Already drawn. Fix the audit. |
| School covered yard | 37 `building=roof` ids | `data/schools.json` `roofs`; `src/schools.js` draws them on posts; `fetch-buildings.mjs` skips a `roof` inside a school site (`schoolRoofs`). | Already drawn. Fix the audit. |
| Outside the tile grid | 13 (8 at lat 41.630, 4 at lon -8.550, 1 at lon -8.3005) | The land cache covers the wide bbox. The tile grid ends at 41.63 / -8.54909 / -8.30091. These centroids fall just outside, and the tile builder keeps a building only in the tile of its vertex centroid. | No. Outside the map. Limit the audit to the tile grid. |
| Not explained | 2 core ids, 10 m² each: `w1580652119`, `w824386513` | Unknown. | Find the cause (below). |
| Not in audit.json | 28 gaps under 10 m² (the file keeps the 60 largest) | Unknown. Likely `badGeom` (a ring under 3 points after 1 m simplification) or the 8 MB size budget (`fetch-buildings.mjs` section 4: small buildings dropped outside 2 km when the file is too big). | Find the cause. |

So of the 88, about 58 of 60 listed are not real gaps. The real work is the audit, then a handful of tiny buildings.

### Files

| File | Change |
| --- | --- |
| `scripts/audit-osm.mjs` | In section b: count as drawn (1) every landmark outline/part plus any OSM id in a `footprints.json` `osm_ids` entry with `exclude_outline`, (2) `churches.json` wayside ways, (3) `schools.json` `roofs` ids. Ignore OSM buildings whose vertex centroid is outside `TILE_GRID.bbox`. Report each class under `b_coverage.byClass`. Keep `biggest` but raise the cap to all gaps (`--list` still limits the console). Add `reason` per gap. |
| `scripts/fetch-buildings.mjs` | Only if the 2 + 28 residual gaps come from a bug (not from `badGeom`, the size budget or a documented skip): fix the cause. If `badGeom` or the size budget: leave it and state it in the audit class `tooSmall`. A rule: never draw a ring under 4 m² (the ring builder's own floor, `fetch-tiles.mjs`). |
| `scripts/audit-osm.test.mjs` (new) or `osm-measure.test.mjs` | A class test with 3 fake gaps: landmark id, wayside id, school roof id, rim centroid. |
| `docs/evidence/osm-audit/audit.json` | Regenerate (`node scripts/audit-osm.mjs`). Force-add. |

### Rules
- A building is a gap only when no drawn thing covers half of it AND it is inside the tile grid AND no documented skip explains it.
- Documented skips: landmark replacement, wayside, school roof, rim. Each class is named in the report.
- Do not draw a school roof as a normal building (it would double with `src/schools.js`).
- Do not draw `building=roof` as a house. If one residual `roof` outside a school site is a real gap, `fetch-buildings.mjs` already maps `roof` to kind `roof` with height 3.5 m (`SMALL`); see why it is missing before changing anything.
- Altice Forum: confirm the `forum-braga` landmark renders in the app at 41.53962, -8.42463. If it does not, that is a landmark bug; list it under "Noticed, not touched" and tell the owner.

### Tests
1. The class test above.
2. The audit total after the fix: `gaps` equals the residual count; `byClass` sums to the old 88.

### Verification
```
node scripts/audit-osm.mjs --city braga        # compare gaps and byClass with the old 88
npm test
npm run verify
node scripts/check-coverage.mjs
node scripts/check-roads.mjs
node scripts/check-walk.mjs --budget only      # desktop <= 329, phone <= 191
```
If `fetch-buildings.mjs` changes: rebuild `buildings.json`, confirm only the intended ids appear (`git diff --stat`), and that `gaps` in the file stay stable. The OSM file is also a facade-seed file: its `gaps` mechanism handles skipped seeds, so the diff must not move other buildings. Check with the same moved-count idea (record order diff before and after).

### Screenshots
Altice Forum landmark (orbit, 150 m). One school roof site. One residual building before and after, if any is drawn. Read each.

### Done
- Every one of the 88 has a class and a reason in `audit.json`.
- Residual real gaps are drawn, or listed as intended skips with the reason.
- Budgets pass; a draw-call increase from a few small buildings is within the limits.

## 7. S2 Tree-crown and small isolated blob gate

### Why
Issue 3 was a 9 m octagon in a green. The open-ground rule catches blobs on mapped open ground. A crown in a private garden or a street verge has no open ground under it. The shape and the isolation still tell it from a house.

### Shape metric (exact)

Work in metres (`xy` from `toXY`). For an outline with area A and perimeter L:

- `C = 4 * PI * A / L^2` (Polsby-Popper compactness). Circle 1.00, regular octagon 0.95, square 0.79, 1:2 rectangle 0.70.
- `R = A / A_mbr`, where A_mbr is the area of the minimum-area bounding rectangle (rotating calipers over the convex hull; test the hull edge angles). Square or house rectangle about 0.90 to 1.00, regular octagon 0.83, circle 0.79.
- `E = long side / short side` of that rectangle.
- `D = long side` of that rectangle (largest width, m).
- `V` = vertex count of the 1 m simplified ring.
- `ISO` = the smallest distance from the outline to an OSM building, a landmark outline or a traced outline (edge to edge, min over vertex to edge both ways). Other MS outlines do not count: a crown inside an MS-only village has MS neighbours.

An outline is a crown candidate when ALL hold:

| Test | Start value | How it is set |
| --- | --- | --- |
| `A <= 150` m² (`CROWN_MAX_M2`) | 150 | Same cap as the footway rule. Fixed. |
| `D <= 14` m | 14 | Fixed. A crown wider than 14 m is not a single tree. |
| `C >= 0.85` | 0.85 | Shadow run, see below. |
| `R <= 0.88` | 0.88 | Shadow run. |
| `E <= 1.3` | 1.3 | Shadow run. |
| `V >= 6` | 6 | Fixed (a 4 or 5 vertex outline is a house corner set). |
| `ISO > N` m | 20 | Shadow run tries N in {10, 15, 20, 30, 40}. |

All values live as named constants in `scripts/ms-gates.mjs` (`CROWN`). The pure functions are `shapeMetrics(xy)` and `crownVerdict(metrics, iso, CROWN)`.

Where it runs in `fetch-ms-buildings.mjs`: in the main loop after every duplicate test passes (so it sees only outlines that would be drawn) and before `msIdx.add(P)`; and in the remainder pass beside `onGround(Q, 'remainder')`. It never runs on traced outlines (a person drew them) and never on OSM or landmarks. A dropped crown is not added to `msIdx`, so it blocks nothing.

### Modes

`--crown off|shadow|on` (default `shadow` in the first PR, `on` in the second).
- `shadow`: the outline stays; `counts.crownShadow` counts it; the build writes `docs/evidence/osm-buildings/crown-shadow.json`.
- `on`: the outline drops; `counts.crown` counts it; `--why` prints `crown <lat>,<lon> <area> m2 C R E ISO`.

### Shadow run (sets the thresholds)

`crown-shadow.json` holds, for each parameter set in a small grid (C in {0.80, 0.85, 0.90}, R in {0.85, 0.88, 0.92}, N in {10, 20, 30, 40}):
- the count of candidates, in total and per district (core and each ring tile `x_y`);
- up to 20 sample centres per district for the starting set: `{ id, lat, lon, area, C, R, E, D, V, ISO, ortho }`, chosen by lowest `id` hash (deterministic), `ortho` being the S4 URL.

Choosing the enforced set:
1. Run S4 in `--from crown-shadow.json` mode on the starting set: label at least 40 flagged outlines (stratified over districts).
2. A flagged outline labelled `false` (tree, shadow, paving, field) is a hit; one labelled `building` is a loss.
3. Enforce the loosest set whose hits / (hits + losses) >= 0.95. If no set reaches 0.95 with 40 labels, enforce the strictest set of the grid and report it. If even that is below 0.9, do not enforce; S2 ends as a report (see Open question 3).
4. Re-label a fresh 250 sample (S4) after enforcing; the pooled false rate must not rise.

The owner reviews a map or a list of the drops per district before the second PR (centres in `crown-shadow.json`).

### Files

| File | Change |
| --- | --- |
| `scripts/ms-gates.mjs` | Add `shapeMetrics`, `minAreaRect`, `edgeDistance`, `crownVerdict`, `CROWN`. |
| `scripts/ms-gates.test.mjs` | Tests below. |
| `scripts/fetch-ms-buildings.mjs` | The `--crown` flag, the gate in two places, the shadow report, new counts. Update the header comment (list the rule). |
| `docs/evidence/osm-buildings/crown-shadow.json` | New, force-add (shadow PR). |
| `README.md` or the script header | Document the rule and the constants. |

### Tests
1. Regular octagon 9 m across: C 0.94 to 0.96, R 0.82 to 0.84, E 1.0, V 8, candidate.
2. Circle (32 vertices) 8 m across: candidate.
3. 8 x 8 m square: C 0.785, R 1.0: not a candidate. 5 x 12 m house: not a candidate.
4. Rotated 45 degrees square: `minAreaRect` still gives R 1.0.
5. A candidate with an OSM building 15 m away and N = 20: not isolated, kept. At 25 m: dropped.
6. A candidate 12 m from a traced outline: counts as a neighbour.
7. Area 151 m² octagon: not a candidate (cap).
8. Mode `shadow` keeps the outline and counts it; mode `on` drops it (unit test on a small fake list through an exported `applyCrown`).
9. Traced outline of the same shape: never flagged.
10. Determinism: the same input gives the same sample centres.

### Verification
Shadow PR:
```
node scripts/fetch-ms-buildings.mjs --build --crown shadow     # data files byte-identical
git diff --stat data/buildings-ms.json data/tiles-ms           # empty
npm test && npm run verify
```
Enforce PR:
```
node scripts/fetch-ms-buildings.mjs --build --crown on
# paste counts: crown, openGround, footCrossed, coreOrder {kept, added, moved, gone}
npm test
npm run verify
node scripts/check-coverage.mjs        # re-baseline note: MS area per cell may fall; list cells that went from non-empty to empty
node scripts/check-roads.mjs
node scripts/check-walk.mjs --budget only   # desktop <= 329, phone <= 191 (removals cannot raise calls; report both numbers)
node scripts/audit-osm.mjs             # a_openGround numbers and drawn counts
```
Seed check: `coreOrder.moved <= coreOrder.gone`, and the same for each ring tile (print the per-tile max). A removal moves only the last records.

### Screenshots (enforce PR; Read each)
1. Centre, map view, before and after.
2. Issue 3 spot (octagon on the grass footway), before and after (reuse the pose of `issue3-before.png`).
3. A dense ring street, before and after (no real house lost).
4. One crown that the gate drops, before and after, with the orthophoto panel beside it.
5. One landmark (Sé) to prove no landmark change.

### Done
- Shadow PR: counts and sample centres per district committed; labelled hit rate printed.
- Enforce PR: thresholds chosen by the rule above; every drop has a `--why` line; the false rate on the fresh 250 sample is not above the S4 baseline and is <= 2 % pooled (see the pass rule); `moved <= gone`; budgets pass; no OSM, landmark or traced outline changed (`git diff` on those files is empty).

## 8. Common verification and evidence

Every stage, before "done":
- `npm test` and `npm run verify`, output pasted.
- `node scripts/check-coverage.mjs`, `node scripts/check-roads.mjs`.
- `node scripts/check-walk.mjs --budget only`: desktop calls <= 329 and phone calls <= 191. Do not change `perf/budgets.json`.
- Drive the real app for any visible change (`playwright-cli` skill) and Read each screenshot before reporting.
- Per-reason drop counts from the `counts` line, diffed against the output of main.
- Record evidence in `claude-progress.md` and `feature_list.json` as AGENTS.md requires. Do not hand-edit `data/*.json`; regenerate through the pipeline.
- Commit message: plain, with "Fixes #N" for an exclusion.

## 9. Decisions

Taken by the implementer: file and function names, the lattice size for IoU, the shadow grid, the report layout, `ms-exclude-add.mjs` as a print-only helper.

Brought to the owner: the sample size (Open question 2), whether to enforce S2 if the labels disagree (Open question 3), whether to draw rim buildings by growing the tile grid (default: no).

## 10. Open questions

1. Is `data/.cache/ms-raw/bbox.json` (the 125 MB MS cache) in the worktree or only the main checkout? The worktree had no `data/.cache`. `fetch-ms-buildings.mjs --build` and `audit-osm.mjs` need it. Use the main checkout cache by symlink (gitignored), or re-fetch.
2. A 250 sample cannot prove 2 % with 95 % confidence (5 errors in 250 is 2.0 % with an upper bound of 4.6 %). Accept "point estimate <= 2 %, interval reported", or raise the sample to 600 (0 errors in 600 has an upper bound of 0.6 %)? Default in this spec: 250, point estimate.
3. If the crown labels show the gate removes real small sheds more than 5 % of the time, the default is to ship the report only and leave exclusion entries to do the rest. Owner to confirm.
4. The 28 gaps under 10 m² are not in `audit.json` (the file keeps the 60 largest) and the cause of the 2 listed core ids is unknown from the code. S3 settles it by running the new audit.
5. Why the 4 `roof` ids with `layer` tags in the school list were not checked against site geometry: they match by id in `schools.json` `roofs`, so they count as drawn. Confirm `src/schools.js` draws all 40 `roofs` (stats print `roofs`) in the S3 screenshot.
