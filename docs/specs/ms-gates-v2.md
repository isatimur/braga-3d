# MS gates v2: drop outlines that cover no roof

Rev. 1, draft for EGM review. Date: 2026-12-02. Branch: spec/ms-gates-v2 (from main 2af7737).
Builds on `docs/specs/osm-buildings-v1.md` (Rev. 3.1, Section 8 "Overlay re-measure"). Read that first. This spec does not repeat its decisions.

## 1. Problem

The fair re-measure (250 MS outlines drawn on the DGT orthophoto, two independent readers, kappa 0.67, `docs/evidence/osm-buildings/overlay-score.json`) found:

| Class | n of 250 | Share |
| --- | --- | --- |
| clean building | 164 | 65.6 % (68 % of the 241 scored) |
| false (no roof under the outline) | 52 | 21.6 % [16.9, 27.2] of 241 |
| offset (a real roof, shifted beside the outline) | 25 | 10.4 % [7.1, 14.9] |
| unclear | 9 | left out |

False kinds: paving 19, other 13, tree 11, field 5, shadow 3, water 1. The gates of v1 (street cut, corridor, open ground, crown) cannot see these: every outline in the sample already passed them. This spec adds one gate that looks at the orthophoto.

## 2. Decisions

In force (owner): keep MS as the gap-filler. An exclusion never removes OSM, a landmark or a traced outline. DGT Ortofotos 2021 (CC BY 4.0, open WMS) may serve. No account, no LiDAR. The owner said go.

Taken by the implementer: file and function names; the feature list and the model form (Section 6); cell size; report layout.

Brought to the owner (Section 15): whether to drop an offset outline; the real-building loss we accept; the second labelled sample.

## 3. Goal and rules

Two rules, smallest first. Each ships only after its numbers on the 250 labels (Sections 7 to 9).

- R1 ground-only: drop an MS outline whose orthophoto shows no roof.
- R2 offset: handle an outline beside a real roof.

Targets for R1 (measured out of fold, Section 9): remove at least 50 % of the false outlines; at most 2 of the 164 clean outlines (1.2 %); at least 90 % of the dropped outlines are wrong (false or offset). The target "60 % at 95 %" of the brief is not met by R1 alone; R2 meets 65 % at 96 % "wrong" precision, 74 % false precision (Section 9).

The 2 % false target of v1 stays out of reach: after R2 the expected false rate is 9 %, not 2 % (Section 9).

## 4. Non-goals

- A new data source, an account, a LiDAR product.
- Changing OSM, landmark, traced or exclusion data.
- A deep-learning model. A 14-number logistic score is enough, and a person can read it.
- Moving the in-app map or the credits bar.

## 5. Feasibility probe (2026-12-02, numbers drive the design)

Method. For each of the 250 sample rows I used the cached crop (`/Users/timur_isachenko/Dev/braga-3d-wt-label/output/ortho`, 480 px over 60 m), the final overlay label (`resolved-overlay.json`, else the shared reader label), and the context from the repo data. Scripts and outputs are in `output/` (gitignored, not part of the PR). Positive class = false. Scores come from 20 repeats of 5-fold cross-validation, so every number is out of fold. 241 rows are scored (the 9 unclear are left out).

Single signals (AUC, false vs clean; 0.5 is chance):

| Signal | AUC |
| --- | --- |
| area (small is false) | 0.91 |
| greenness inside (ExG) | 0.89 |
| red inside (terracotta, high is clean) | 0.84 |
| saturation inside | 0.74 |
| edge or texture inside and around | 0.59 to 0.63 |
| OSM open ground share, footway length (v1 rules) | 0.50 |
| distance to OSM building, OSM road | 0.45 to 0.50 |
| shape (C, E, V) | 0.47 to 0.60 |

The OSM context is blind here because v1 already removed what it can see. 249 of the 250 outlines have no OSM building within 30 m: the overlay "copy of a cyan outline" case is rare.

Sets of signals (logistic, out of fold), best recall of false at a fixed loss of clean outlines:

| Signal set | AUC | recall at clean loss 1 | at 2 | at 3 |
| --- | --- | --- | --- | --- |
| greenness only | 0.88 | 25 % | 29 % | 37 % |
| greenness + area | 0.95 | 40 % | 40 % | 48 % |
| greenness + red + area | 0.96 | 44 % | 46 % | 48 % |
| 14 image and shape numbers (Section 6), 0.125 m crops | 0.96 | 56 % | 62 % | 63 % |
| same, 0.5 m per pixel (the production scale) | 0.96 | 56 % | 56 % | 56 % |
| OSM and shape context only | 0.89 | 27 % | 27 % | 31 % |

Pick: the 14 numbers at 0.5 m per pixel. A coarser grid than the crops loses no signal. Area alone does the work of the context set; imagery adds 25 points of recall.

R1 (target false) and R2 (target false or offset) at the 0.5 m scale, threshold set to lose at most 2 clean outlines (out of fold):

| | drops false | drops offset | drops clean | "wrong" precision | false precision |
| --- | --- | --- | --- | --- | --- |
| R1 | 29 of 52 (56 %) | 6 of 25 | 2 of 164 | 35/37 = 95 % | 78 % |
| R2 | 34 of 52 (65 %) | 10 of 25 | 2 of 164 | 44/46 = 96 % | 74 % |

Bootstrap 95 % interval of the false recall at the fixed threshold: R1 [43 %, 70 %], R2 [52 %, 78 %]. Clean loss [0 %, 3.1 %]. In-sample numbers at the same threshold are close (R1 34, 3, 1; R2 34, 11, 2), so the fit is not overfit. Per stratum (R2): core 7 of 11 false dropped, ring 27 of 41. By kind (an R1-type model at 0.125 m): tree 12 of 13, other 9 of 20, paving 5 of 13, field 2 of 3, shadow 1 of 3. Paving and "other" (grey ground that looks like a flat roof) are the weak spots.

Snap to the roof, tested and rejected. I moved each outline by up to 6 m in 0.5 m steps and kept the shift that maximised (a) the edge strength on the outline or (b) the red-minus-green contrast inside against a 1.5 m ring. If the method worked, clean outlines would stay near 0 m and offset ones would move. The median best shift is 5.3 m for clean outlines (edge score 5.2 m) and 6.0 m for offset ones; AUC of the shift as an offset detector is 0.57 to 0.62. A neighbouring roof or a shadow wins. No safe snap with simple imagery. Not shipped.

Drop by OSM neighbour, tested and rejected. Offset outlines within 2 m of an OSM building: 0 of 25 (false 3, clean 1). Within 30 m: 1 of 25. No rule.

Hence R2 in this spec is a second fit of the same score, with the target "false or offset" (Section 8). It removes 4 more offset outlines than R1 at the same clean loss.

## 6. Design

### 6.1 Imagery cache (build-time, gitignored)

New CLI `scripts/fetch-ms-ortho.mjs` (like `fetch-ms-buildings.mjs`: fetch is a separate step, the build only reads the cache).

- Cells: 256 m squares of the `toXY` frame (metres from the city origin). `i = floor(x / 256)`, `j = floor(y / 256)`. The window of a cell is the square grown by 8 m on every side: 272 m, 544 x 544 px at 0.5 m per pixel (rounded: the pixel centre of `(px, py)` is `x = x0 + (px + 0.5) * 0.5`, `y = y1 - (py + 0.5) * 0.5`, `x0`, `y1` the window corner).
- Request (same layer and call shape as `scripts/trace-buildings.mjs` and Section 8 of v1): `https://cartografia.dgterritorio.gov.pt/wms/ortos2021?service=WMS&version=1.3.0&request=GetMap&layers=Ortos2021-RGB&styles=&crs=EPSG:4326&bbox=<s>,<w>,<n>,<e>&width=544&height=544&format=image/png`. The bbox comes from `toLL` of the window corners. The source is 25 cm, so 0.5 m is a 2 x downsample by the server. Server limit is 4096 px: no issue.
- Which cells: those that hold the centroid of a shipped MS outline (`data/buildings-ms.json` records with `k: "ms"` and every record of `data/tiles-ms/`). Today 4 359 cells (1 368 at 512 m). `--ids <file>` takes a list of sample ids and fetches only their cells (about 250 cells) for the fit.
- Files: `data/.cache/ms-ortho/<i>_<j>.png` (exactly what the server returned: an 8-bit palette PNG) and `data/.cache/ms-ortho/index.json` `{ v: 1, layer, cell: 256, margin: 8, res: 0.5, files: { "<i>_<j>": { bytes, sha1 } } }`. Size: the 480 px crops of the probe average 177 KB, so I estimate 0.5 to 1.2 GB for 4 359 cells. The first 250-cell run prints the real mean; the PR states it. `data/.cache/` is gitignored. The cache is not shipped, not in `dist/`.
- Politeness: 2 requests at a time, 250 ms apart, 3 tries with back-off, a `.part` file renamed on success, resumable (existing cells with a matching `sha1` are skipped). A tile that fails 3 times is listed and the CLI exits 1.
- Never write into the shared `data/.cache/` of the main checkout from a worktree except `ms-ortho/` (a new folder). The worktree symlinks `data/.cache`: this is the one allowed write, the folder is new, and it touches no existing cache file.
- Licence: imagery is used at build time to classify outlines. It is not published. `data/CREDITS.md` gets one sentence (Section 10).

### 6.2 PNG decode (no dependency)

`scripts/png-lib.mjs`: `decodePng(buf) -> { w, h, rgb: Uint8Array }` with `node:zlib` `inflateSync`. It supports 8-bit, not interlaced, colour type 2 (RGB), 3 (palette, `PLTE`), 6 (RGBA, alpha ignored). It unfilters row types 0 to 4. It throws on anything else. The DGT crops are colour type 3.

### 6.3 Features (pure, `scripts/ms-roof-lib.mjs`)

Input: the outline `xy` (metres, the build's `P.xy`, after the 1 m simplify), the decoded cell, the window corner. Pixels are 0.5 m squares. A pixel is inside when its centre is inside the polygon (`inPoly`).

- `inside`: pixels inside. `inner`: inside pixels whose 8 neighbours are all inside (a 0.5 m erosion). If `inner` has fewer than 3 pixels, use `inside`.
- `ring`: pixels within 5 px (2.5 m) of `inside` (Chebyshev, 10 steps of a 3 x 3 dilation of a 0.5 m pixel, grown 4 steps, subtracted): the band from 2 m to 5 m outside. Fixed as: `dilate(inside, 10) minus dilate(inside, 4)`, in pixel steps of 3 x 3. The probe used the same.
- Per pixel: `luma = 0.299 R + 0.587 G + 0.114 B`; `sat = (max - min) / max`; `t = max(R + G + B, 1)`; `exg = (2 G - R - B) / t`; `red = (R - G) / t`; `grad = hypot(gx, gy)` of the central difference of `luma` (one-sided at the cell edge).
- The 14 numbers: `exg_in, exg_d, red_in, red_d, sat_in, luma_in, grad_d, uni_in, dark_in, green_in, logA, C, E, V`. `x_in` is the mean of `x` over `inner`; `x_d = x_in - mean over ring`. `uni_in` is the population standard deviation of `luma` over `inner`. `dark_in` is the share of `inner` with `luma < 70`. `green_in` is the share with `exg > 0.06`. `logA = ln(area m2)`; `C, E, V` come from `shapeMetrics` of `ms-gates.mjs` (v1).
- A ring pixel off the cell window, or a polygon box off the window, makes the test return `null` (no verdict, the outline stays; `counts.roofSkipped`).
- Every feature is rounded to 6 decimals before scoring.

### 6.4 Model

`scripts/ms-roof-model.json` (committed, read by the build): `{ v: 1, rule: "r1" | "r2", target: "false" | "false+offset", features: [...14 names...], mu: [...], sd: [...], w: [...], b, threshold, maxAreaM2: 300, fit: { n, git, labels, cv: {...} } }`. Numbers have at most 6 decimals.

`score = 1 / (1 + exp(-(b + sum w_k * (x_k - mu_k) / sd_k)))`. Drop when `score >= threshold`.

- Fit (`scripts/ms-roof-fit.mjs`, Node, deterministic): L2 logistic regression (lambda 1, intercept free) by Newton steps, 25 iterations, no randomness. `mu, sd` are the training mean and standard deviation.
- `maxAreaM2: 300`: the largest false outline in the sample is 226 m2; 10 of 164 clean ones exceed 400 m2. The gate tests only outlines of 300 m2 or less.
- Threshold rule (the labels set it, no grid search by eye): CV score = the mean over 20 repeats of 5-fold CV (folds from `mulberry32(20261202)` over the sorted ids). The threshold is the lowest value, on a 0.001 grid, whose out-of-fold drops hit at most 2 clean rows (`maxCleanLoss: 2`). The fit step prints and stores the table for 1, 2, 3, 5.
- Why logistic and not a tree or a search over pairs: with 52 positives a tree overfits. The pair search of the probe found rules with 1 clean loss at 48 % recall that no one can defend out of sample.

### 6.5 Build integration (`fetch-ms-buildings.mjs`)

- New flags: `--roof off|shadow|on` (default `shadow`; bad value: message, exit 1), `--roof-report <file>` (shadow only), `--roof-model <file>` (default `scripts/ms-roof-model.json`).
- Pre-pass after `cand` is final and before the main loop: for every `cand` outline with `area <= maxAreaM2`, group by cell, sort cells by key, decode each cell once, store `P.roof = { score, f }` (or `null`). A remainder piece or street piece has no pre-pass entry: it is scored on demand with an LRU of 64 decoded cells (about 57 MB).
- Closure `roof(P, tag)` stands beside `crown`. It returns true when the outline must drop. Never for traced outlines. Call sites: the main loop right after `crown(P, 'ms')` and before `msIdx.add(P)`; the remainder pass after `crown(Q, 'remainder')`. So only an outline that would be drawn is judged, and a dropped outline never blocks another (the same rule as the crown).
- Mode `shadow`: the outline stays; `c.roofShadow` counts it. Mode `on`: it drops; `c.roof` counts it. Always: `c.roofSkipped` (area above the cap, or window edge), `c.roofNoImage` (cell not in cache).
- Missing cell: in `shadow` the outline stays and the count is printed; in `on` the build stops before any write with the list of cells ("run `node scripts/fetch-ms-ortho.mjs`"). No silent half result.
- `--why`: `roof <lat>,<lon> <area> m2 score <s> <id> <tag>`.
- `--roof-report`: `{ model: { rule, threshold }, flagged: [{ id, stratum, lat, lon, area_m2, ring, score }] }` sorted by id. Only outlines that reach the roof test and are flagged: after the exclusion list, every duplicate test, the crown.
- `--roof off` rebuilds the shipped files byte for byte (Section 12).
- Header comment of the file lists the rule.

## 7. R1 ground-only

Model target `false`. Ships in three steps.

1. Cache and code, `shadow` (PR A). No map change. Output: the feature file, the fit, the report.
2. Fresh sample (the check that the fit is not luck): draw 250 new rows with `node scripts/ms-label-sample.mjs --tag v2 --seed 20261202`, make the overlay crops (`ms-overlay.mjs --tag v2`), label them with two independent sonnet readers (50 images per agent, v1 Section 8 method), the owner resolves disagreements. Replay the frozen R1 model on it. Pass: false recall at least 45 %, clean loss at most 3 of the clean rows of the sample (about 1.8 %), "wrong" precision at least 90 %. If it fails: R1 stays in `shadow`.
3. `on` (PR B): change the default to `on` and rebuild.

## 8. R2 offset

Probe result (Section 5): snap and OSM-neighbour drop do not work. R2 is the same score, refit with target `false+offset` (the readers' label "offset" counts as positive).

- Effect over R1: +5 false and +4 offset outlines dropped at the same clean loss (2 of 164).
- Consequence to decide (Section 15): an offset outline sits on a real roof. Dropping it leaves that roof undrawn (a gap) in place of a box beside it. Readers called the box wrong: the shape does not match the roof. If the owner wants a gap-free map, R2 does not ship and R1 stays.
- R2 reuses all code of R1. PR C changes only `ms-roof-model.json` (and the evidence) and rebuilds. Its replay is on the same holdout of step 2 above (the labels already hold "offset").
- Pass for R2: it must beat R1 on the holdout by at least 3 more wrong outlines dropped at no more clean loss. Else R1 stays.

## 9. Replay on the 250 labels (expected numbers)

`node scripts/ms-roof-replay.mjs [--model file] [--fit]` (Section 10) runs on `docs/evidence/ms-gates-v2/roof-features.json` (250 rows of the 14 numbers and the label; no imagery; built by `--features` from the cache of the 250 cells). It prints the confusion matrix and writes `roof-replay.json`.

`--fit` runs the cross-validation and writes the model. The plain replay applies the frozen model. A frozen model fit on all 250 rows scores in-sample, so the replay prints the out-of-fold matrix next to it. The pass criteria use the out-of-fold matrix.

Expected, out of fold (probe, 0.5 m; the Node features must land within the stated margins; they differ a little: the server's own 2 x downsample, the 0.5 m erosion and the Node maths):

| | R1 drop | R1 keep | R2 drop | R2 keep |
| --- | --- | --- | --- | --- |
| false (52) | 29 (56 %) | 23 | 34 (65 %) | 18 |
| offset (25) | 6 | 19 | 10 | 15 |
| clean (164) | 2 | 162 | 2 | 162 |

Margins: false drops within +/- 4, offset within +/- 3, clean drops at most 2 by construction (the threshold rule), at most 3 on the frozen in-sample replay.
Per stratum (R2): core 7 of 11 false, 1 of 5 offset, 0 of 29 clean; ring 27 of 41, 9 of 20, 2 of 135.
Unclear rows (9, in-sample): R1 drops 3, R2 drops 4. They are left out of the rates and printed.

Effect on the measured rate, rate = false / (false + clean + offset), out of fold:

| | false | offset | clean | denominator |
| --- | --- | --- | --- | --- |
| today | 21.6 % | 10.4 % | 68 % | 241 |
| after R1 | 11.3 % (23) | 9.3 % (19) | 79.4 % (162) | 204 |
| after R2 | 9.2 % (18) | 7.7 % (15) | 83.1 % (162) | 195 |

Projection to the population (82 319 outlines; point estimates, wide intervals): false outlines about 17 800. R1 removes about 9 900, R2 about 11 600; R2 also removes about 3 400 offset outlines. Clean outlines lost: 2 of 164 is 1.2 % (bootstrap upper 3.1 %), about 700 outlines of about 56 000 (upper about 1 700). The map loses about 19 % of the MS outlines with R2, 12 % with R1. The interval on the false recall is wide (n = 52): the second sample (Section 7) is the real test.

## 10. Files

| Action | File | Change |
| --- | --- | --- |
| Create | `scripts/png-lib.mjs`, `scripts/png-lib.test.mjs` | PNG decode (6.2) and its tests. |
| Create | `scripts/ms-roof-lib.mjs`, `scripts/ms-roof-lib.test.mjs` | Cell maths, features, score, fit, CV, threshold rule, model check. Pure: no I/O, no `fetch`. |
| Create | `scripts/fetch-ms-ortho.mjs` | Cache CLI (6.1). |
| Create | `scripts/ms-roof-fit.mjs` | `--features` (cache to feature file), `--fit [--target false\|false+offset]` (CV, writes the model and `roof-fit.json`). |
| Create | `scripts/ms-roof-replay.mjs` | Replay and confusion matrix (Section 9). |
| Create | `scripts/ms-roof-model.json` | Frozen model. |
| Modify | `scripts/fetch-ms-buildings.mjs` | Flags, pre-pass, closure `roof`, two call sites, counts, report, header comment. |
| Create | `docs/evidence/ms-gates-v2/` | `roof-features.json`, `roof-fit.json`, `roof-replay.json`, `roof-shadow.json`; for the second sample `sample-v2.json`, `labels-v2*.json`, `overlay-v2/` labels and `score-v2.json` (force-add; no imagery). |
| Modify | `data/CREDITS.md` | One sentence under "Microsoft building footprints": the Ortofotos 2021 (DGT, CC BY 4.0) classify the outlines at build time; no imagery is published. |
| Modify | `README.md` | One sentence in "Здания Microsoft": the roof gate, `--roof`, `fetch-ms-ortho.mjs`. |
| Modify | `scripts/EGM.md` | New scripts and flags. |
| Modify | `claude-progress.md`, `feature_list.json` | Evidence. |
| Modify (PR B, C) | `data/buildings-ms.json`, `data/tiles-ms/*.json` | Regenerated by the build. Never by hand. |

`data/.cache/ms-ortho/` is created by the CLI. `.gitignore` already ignores `data/.cache/`.

## 11. Tests (`npm test`, `node --test`)

`png-lib.test.mjs`
1. A PNG built in the test (a tiny encoder with `deflateSync`) round-trips for colour types 2, 3 and 6, with a different filter on each row (0 to 4).
2. Interlaced, 16-bit and a truncated file throw.

`ms-roof-lib.test.mjs`
3. Pixel and metre round-trip: pixel centre to `xy` to pixel is the identity; the window of a cell is 544 px.
4. A 10 x 10 m square: `inside` is 400 px (+/- 8), `inner` is 18 x 18 = 324 px, `ring` has no pixel within 2 m of the edge and none beyond 5 m. A polygon whose ring leaves the window returns `null`.
5. A synthetic cell: a green square on grey gives `exg_in > 0.1` and `green_in` 1; a terracotta square gives `red_in > 0.15` and `exg_in < 0`.
6. `shapeMetrics` of v1 feeds `C, E, V`; `logA` of a 100 m2 square is `ln 100`.
7. Fit: on separable synthetic data the weights are finite and the score splits the classes; the same input twice gives byte-identical JSON.
8. CV: the same seed gives the same folds; another seed differs; no row is in a train and test fold at once.
9. Threshold rule: with scores built so that 3 clean rows lie above 0.8, `maxCleanLoss: 2` returns the lowest threshold with at most 2 clean rows above it; a tie goes to the higher threshold.
10. `checkRoofModel` rejects a wrong feature order, a NaN, a missing threshold.
11. The gate closure: an outline of 301 m2 is skipped; a missing cell is `roofNoImage` and, in `on`, throws before any write; a traced outline is never tested.

Build-level (a small synthetic city in a temp folder is too heavy here): the checks are the commands of Section 12.

## 12. Verification

Setup (worktree): the symlinks of v1 Section 6.

```
npm test
node scripts/fetch-ms-ortho.mjs --ids docs/evidence/osm-buildings/sample.json        # 250 cells; print the mean PNG size
node scripts/ms-roof-fit.mjs --features                                                # roof-features.json
node scripts/ms-roof-fit.mjs --fit --target false                                      # R1: model, roof-fit.json
node scripts/ms-roof-replay.mjs                                                        # confusion matrix, compare with Section 9
node scripts/fetch-ms-ortho.mjs                                                        # all 4 359 cells (PR A), print total size
```

Regression guard (PR A): `--roof off` must not change the data.

```
node scripts/fetch-ms-buildings.mjs --build --roof off
git diff --exit-code -- data/buildings-ms.json data/tiles-ms ; git status --short data/
```

Shadow (PR A): `node scripts/fetch-ms-buildings.mjs --build --roof shadow --roof-report docs/evidence/ms-gates-v2/roof-shadow.json`, then the same `git diff --exit-code`. The report holds about 10 000 to 14 000 rows; paste `counts.roofShadow`, `roofSkipped`, `roofNoImage`.

Enforce (PR B, and PR C with the R2 model):

```
node scripts/fetch-ms-buildings.mjs --build --roof on
shasum data/buildings-ms.json data/tiles-ms/*.json > /tmp/a.sha
node scripts/fetch-ms-buildings.mjs --build --roof on                 # rebuild twice
shasum data/buildings-ms.json data/tiles-ms/*.json > /tmp/b.sha ; diff /tmp/a.sha /tmp/b.sha     # empty
npm test && npm run verify
node scripts/check-coverage.mjs        # list cells that went from non-empty to empty
node scripts/check-roads.mjs
node scripts/check-walk.mjs --budget only        # desktop <= 329 calls, phone <= 191 calls; do not edit perf/budgets.json
node scripts/audit-osm.mjs
node scripts/ms-label-sample.mjs --score --present
```

Rebuild twice: the second build must print `newCore 0, newRing 0, coreOrder.gone 0, ringOrder.moved 0` and leave the files unchanged (the first build writes the drops, the second finds nothing new). Paste both `counts`.

Facade-seed stability (stable order). The seed of an MS building is its index in its file (v1 Section 5). A dropped record frees a place; `stableOrder` closes it with the last record of the list (rule 4). So a drop of N records re-rolls the facades of at most N records and no other. With R1 that is about 10 000 ring records: say so in the PR. The build already runs `placeViolations` and throws before any write; the PR pastes `coreOrder` and `ringOrder` and the line "stable order: no violations". A second check: a record that stays and is not one of the last N keeps its index (compare the index of 20 sampled ids before and after).

Data files: `git diff --exit-code -- data/buildings.json data/footprints.json data/buildings-traced.json data/overrides` is empty (no OSM, landmark, traced or exclusion change). The `counts` object of the build at main versus after, whole, diffed.

## 13. Screenshots (PR B and C; drive the real app with the `playwright-cli` skill; Read each)

1. The centre, map view, before and after.
2. A ring neighbourhood with many drops, before and after (the largest `roofShadow` tile).
3. Three dropped outlines (one tree, one paving, one offset) with their orthophoto cards beside them (line "Ortofotos 2021, DGT, CC BY 4.0").
4. Two kept outlines with a score just under the threshold (do they look like roofs?).
5. One landmark (Se): no change.
6. Phone viewport of the ring.

## 14. Done

PR A (cache, features, fit, shadow):
- `npm test` passes. The 250-cell fetch ran and the size is stated.
- The replay matches Section 9 within the margins. If out-of-fold false recall is under 45 %, or clean loss above 2 of 164, the PR says so and stops (the gate stays report-only).
- `--roof off` rebuild is byte-identical to main. The shadow report is committed. `data/` is unchanged.

PR B (R1 on): the second sample is labelled and passes (Section 7). Rebuild twice is identical. Facade-seed check passes. `npm run verify`, `check-coverage`, `check-roads`, `check-walk --budget only` pass (desktop <= 329, phone <= 191 calls). Screenshots read. No OSM, landmark, traced file changed. The PR lists population effects (Section 9) with the measured ones.

PR C (R2 on): the owner agreed to drop offset outlines (Section 15). It beats R1 on the holdout (Section 8). Same checks as PR B.

## 15. Open questions (for the owner)

1. Do we drop an offset outline (R2)? It removes a box beside a real roof and leaves that roof undrawn.
2. Do we accept losing about 1.2 % of the clean outlines (about 700; bootstrap upper bound 3.1 %) to remove 56 % (R1) or 65 % (R2) of the false ones?
3. Do we pay for the second labelled sample (250 rows, two readers, one owner pass)? Without it, the numbers are fit and tested on the same 250 rows, only cross-validated.
4. R1 re-rolls the facade of up to about 10 000 ring buildings (stable order closes each hole from the end). Accept?
5. The cache is about 0.5 to 1.2 GB and 4 359 requests to the open DGT WMS. Accept, or fetch only the cells with the most outlines first?
6. Grey paving and "other" ground are the weak spots (about 40 % caught). Accept, or ask for a later stage with a second signal?

## 16. Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| The model is fit on 250 rows (52 false) | Real recall differs from 56 % | Out-of-fold numbers, bootstrap interval, a second sample before `on`, `shadow` first |
| The labels are noisy (kappa 0.67, 47 rows owner-decided) | Threshold set on noisy rows | The loss budget is 2 clean rows; the second sample is labelled the same way and the result is stated with its interval |
| 2021 imagery | New houses read as no roof | The loss counts them as clean-lost; `unclear` rows are printed |
| Palette PNG colours vary per image | Feature drift between cells | The probe used palette crops and the fit uses production features; the cache keeps the file `sha1`; the second sample checks it |
| WMS content changes | A rebuild differs | Features come from the cached PNG; `index.json` holds `sha1`; the build never fetches |
| A new MS refresh brings outlines in uncached cells | `--roof on` stops | By design: run `fetch-ms-ortho.mjs`; `shadow` and `off` run without it |
| Build time and memory | Slower build | Pre-pass decodes each cell once; LRU of 64; measure and state in PR A |
| A dropped outline un-blocks a neighbour | A duplicate appears | Same as the crown: correct; the PR shows `dupMs`, `dupOsm` before and after |
| Coverage check lists emptier cells | `check-coverage` fails | Paste the list; the owner decides; the check is not weakened |
| Floating-point differences between machines | Byte difference | Features rounded to 6 decimals; same Node 22; rebuild-twice is run on one machine |

## 17. Alternatives considered

| Option | Result | Why |
| --- | --- | --- |
| OSM-only, delete MS | Rejected | Owner decision (v1 Section 4). |
| Context only (area, shape, OSM land use, roads, distance to buildings) | Rejected as the main rule | Recall 27 to 31 % at the same loss (Section 5). Area is kept as one of the 14 numbers. |
| Greenness test alone | Rejected | Recall 25 to 37 %. |
| Tree or pair rules found by search | Rejected | Overfits 52 positives. |
| LiDAR height (DGT LiDAR 2024-25) | Rejected | Needs an account; best signal for flat paving and offset. A later option if the owner opens an account. |
| Snap offset outlines to the roof | Rejected | Probe: best shift 5 to 6 m for clean outlines too (Section 5). |
| Drop offset outlines near OSM buildings | Rejected | 0 of 25 within 2 m. |
| Overture as a second opinion | Rejected | Circular (v1 Section 4). |
| A neural roof segmenter | Rejected | A model and a runtime we cannot audit; no gain shown over 14 numbers on 250 labels. |
| Fetch one crop per outline | Rejected | 82 000 requests. |
| Chosen | | Cell cache at 0.5 m, 14 numbers, one logistic score, shadow first. |

## 18. Noticed, not touched

- `output/` holds probe files of this spec (`probe-*.mjs`, `probe-*.py`, `probe-feat*.json`). Gitignored. They are not the production code.
- The `nearD` column of my context probe returned no value (a bug in the probe, found after the run); the OSM-neighbour result uses `iso` (v1 `isoDistance`), which worked.
- The in-sample and out-of-fold numbers come from a Python probe with my own filters. The Node features of Section 6.3 are the ones that count; Section 9 gives the margins.
