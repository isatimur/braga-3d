# MS gates v2: drop outlines that cover no roof

Rev. 3 — accepted after 2 EGM rounds. Ready to build. Date: 2026-12-02. Branch: spec/ms-gates-v2 (from main 2af7737).
Rev. 2 answered round 1 of the EGM review (`goldfish_review_report-r1.md`, resolution log at its end). Rev. 3 answers round 2 (`goldfish_review_report-r2.md`, resolution log at its end).
Builds on `docs/specs/osm-buildings-v1.md` (Rev. 3.1, Section 8, subsection "Overlay re-measure"). Read that first. This spec does not repeat its decisions.

## 1. Problem

The fair re-measure (250 MS outlines drawn on the DGT orthophoto, two independent readers, kappa 0.67, `docs/evidence/osm-buildings/overlay-score.json`) found:

| Class | n of 250 | Share |
| --- | --- | --- |
| clean building | 164 | 65.6 % (68 % of the 241 scored) |
| false (no roof under the outline) | 52 | 21.6 % [16.9, 27.2] of 241 |
| offset (a real roof, shifted beside the outline) | 25 | 10.4 % [7.1, 14.9] |
| unclear | 9 | left out |

False kinds: paving 19, other 13, tree 11, field 5, shadow 3, water 1. The gates of v1 (street cut, corridor, open ground, crown) cannot see these: every outline in the sample already passed them. This spec adds one gate that looks at the orthophoto. It targets the false outlines only.

## 2. Decisions

Owner decisions, final. The implementer does not reopen them.

1. Keep MS as the gap-filler. An exclusion never removes OSM, a landmark or a traced outline. DGT Ortofotos 2021 (CC BY 4.0, open WMS) may serve. No account, no LiDAR.
2. Ship one rule, R1 "ground-only": drop an MS outline whose orthophoto shows no roof. The offset rule (R2, drop an outline beside a real roof) is out of scope. This spec carries no R2 code, model or PR.
3. Accept a clean-building loss of about 1.2 % (2 of 164; bootstrap upper bound 3.1 %) to remove about 56 % of the false outlines.
4. A second labelled 250-row holdout, two readers, is required before `on` (Section 7).
5. Accept the facade re-roll of the ring buildings that a drop touches (about 12 700 records, Section 8).
6. Fetch the DGT cells densest first, politely, into a gitignored cache.
7. Accept the weak spot: grey paving and "other" ground (about 40 % caught).
8. The 2 % false target of v1 is out of reach for this rule. After R1 the expected false rate is 11 %, not 2 % (Section 8).
9. `on` is a per-city opt-in (`cities/<id>.json`, key `ms_roof`). A clean clone without the imagery cache builds identically to `off`: the gate is skipped and the log says so (6.5).

Taken by the implementer: file and function names; the feature list and the model form (Section 6); cell size and margin; the cache folder flags; remainder pieces are not tested (6.5); the gate runs before the duplicate tests (6.5).

Open questions for the owner: none. One choice to confirm (the `on` clean-loss bound, Section 3).

## 3. Goal and the one `on` criterion

Goal: remove at least 45 % of the false outlines at a clean loss of at most 2 of 164 (1.2 %), with at least 90 % of the dropped outlines wrong (false or offset). The "2 of 164" is the design target of the fit (6.4). The table below is the gate.

One criterion decides `on`. It is measured on the holdout (Section 7), with the frozen model, on the rows labelled false, offset or building (unclear rows are left out and printed). Sections 7 and 13 refer to this table and repeat no number.

| Measure | Pass |
| --- | --- |
| false recall = dropped false / false | point estimate at least 45 % and Wilson 95 % lower bound at least 30 % |
| clean loss = dropped building / building | point estimate at most 2.5 % and Wilson 95 % upper bound at most 6 % |
| "wrong" precision = dropped (false or offset) / dropped | point estimate at least 90 % |

Out-of-scope rows (6.1) are never dropped. They stay in every denominator as "kept". Wilson is `wilson` in `scripts/ms-label-lib.mjs`. With about 164 clean rows the clean bound means at most 3 dropped clean rows. It is looser than the 3.1 % of decision 3, because an unchanged rule would fail a 3.1 % bound about half of the time at n = 164. The owner confirms this bound when PR A lands.

PR A (the 250 labels, out of fold) stops and the gate stays report-only if the out-of-fold false recall is under 45 % (the out-of-fold drop count of the false row of the matrix in 6.4, divided by 52: under 23.4 drops), or the Node replay lands outside the margins of Section 8.

## 4. Non-goals

- Any rule for offset outlines (decision 2). The probe (Section 5) shows no safe snap and no OSM-neighbour rule.
- A new data source, an account, a LiDAR product.
- Changing OSM, landmark, traced or exclusion data.
- A deep-learning model. A 14-number logistic score is enough, and a person can read it.
- Moving the in-app map or the credits bar.

## 5. Feasibility probe (2026-12-02, expectations, not evidence)

Method. For each of the 250 sample rows (`docs/evidence/osm-buildings/sample.json`) the probe used a cached 480 px crop of the orthophoto (not in the repo), the final overlay label (Section 6.6) and the repo context data. The probe scripts are not in the repo and not part of the PR. The numbers below are expectations. The Node replay of Section 8 is the evidence, and the margins there say how far it may differ. Positive class = false. Offset rows are negatives in the fit. 241 rows are scored (9 unclear left out). Scores come from 20 repeats of 5-fold cross-validation, so every number is out of fold.

Scope of the probe (M3 of round 2). The probe did not record whether it fitted all 241 rows or only the rows that the gate tests (at most 300 m2, box at most 50 m; 6.1). Counted from `sample.json` with the one area formula of 6.1 (2026-12-02), the sample splits as follows:

| Label | In scope | Out of scope | Total |
| --- | --- | --- | --- |
| clean building | 133 | 31 | 164 |
| false | 52 | 0 | 52 |
| offset | 24 | 1 | 25 |
| unclear | 9 | 0 | 9 |

So the fit and the cross-validation use n = 209 rows (nPos = 52), not 241. 32 scored rows are out of scope (27 by area only, 5 by area and span, none by span only). They are kept by the gate and stay in the replay denominators. Every false row is in scope. All probe numbers below are therefore estimates: a probe that used the 32 large clean rows had an easier task (area separates large from small), so its recall may be optimistic. Section 8 widens the margins for this reason.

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
| 14 image and shape numbers (Section 6.3), 0.125 m crops | 0.96 | 56 % | 62 % | 63 % |
| same, 0.5 m per pixel (the production scale) | 0.96 | 56 % | 56 % | 56 % |
| OSM and shape context only | 0.89 | 27 % | 27 % | 31 % |

Pick: the 14 numbers at 0.5 m per pixel. A coarser grid than the crops loses no signal. Area alone does the work of the context set; imagery adds 25 points of recall.

R1 at the 0.5 m scale, threshold set to lose at most 2 clean outlines (out of fold; the probe's own counting rule, not recorded): drops 29 of 52 false (56 %), 6 of 25 offset, 2 of 164 clean; "wrong" precision 35/37 = 95 %, false precision 78 %. Bootstrap 95 % interval of the false recall at the fixed threshold [43 %, 70 %]; clean loss [0 %, 3.1 %]. The in-sample numbers at the same threshold are close (34 false, 3 offset, 1 clean), so the fit is not overfit. By kind (an R1-type model at 0.125 m): tree 12 of 13, other 9 of 20, paving 5 of 13, field 2 of 3, shadow 1 of 3. Paving and "other" (grey ground that looks like a flat roof) are the weak spots (decision 7).

Two probes explain why there is no offset rule (decision 2). Snap to the roof: each outline moved by up to 6 m in 0.5 m steps, keeping the shift that maximised the edge strength on the outline or the red-minus-green contrast inside against a 1.5 m ring. The median best shift is 5.3 m for clean outlines and 6.0 m for offset ones; the AUC of the shift as an offset detector is 0.57 to 0.62. A neighbouring roof or a shadow wins. Drop by OSM neighbour: offset outlines within 2 m of an OSM building: 0 of 25 (false 3, clean 1); within 30 m: 1 of 25.

## 6. Design

### 6.1 Imagery cache (build-time, gitignored)

Grid and scope constants live in `scripts/ms-roof-lib.mjs` and nowhere else: `CELL_M = 512`, `MARGIN_M = 32`, `RES_M = 0.5`, `WIN_PX = (CELL_M + 2 * MARGIN_M) / RES_M = 1152`, `MAX_AREA_M2 = 300`, `MAX_SPAN_M = 50`.

- Cells: 512 m squares of the `toXY` frame (metres from the city origin, x east, y north). `cellOf(xy) -> { i, j }` keys an outline by the centre of its bounding box: `i = floor(cx / 512)`, `j = floor(cy / 512)`. `cx`, `cy` come from `P.xy` (`P.ll.map(toXY)`), never from a centroid or from `lat`/`lon` of a sample row, so the build, the fetch tool and the fit agree at a cell edge. Keys may be negative (`-3_5.png`, `-3_-5.png`).
- Window of a cell: the square grown by 32 m on every side, 576 m, 1152 px. The pixel centre of `(px, py)` is `x = x0 + (px + 0.5) * 0.5`, `y = y1 - (py + 0.5) * 0.5`, with `x0 = i * 512 - 32` and `y1 = (j + 1) * 512 + 32`. `toXY` is linear in lat and lon, so the EPSG:4326 pixel grid of the server is the same grid. `toXY` uses `M_LAT = 111320` of `geo-lib.mjs`, so its "metre" is within 1 % of a ground metre (0.5 m is about 0.497 m on the ground, and the server downsample is about 2 x, not exactly 2 x). This is harmless: the cell edges, the pixels and the bands all use the same units.
- Scope (one rule, one formula). `inScope(xy)` in the lib returns true when `outlineArea(xy) <= MAX_AREA_M2` and the bounding box of `xy` is at most `MAX_SPAN_M` wide and `MAX_SPAN_M` high. `outlineArea(xy)` is the absolute shoelace area of `xy`. The build (`P.xy`), the fit (`ring.map(toXY)`), `--roof-cells` and `--ids` all call it. Nothing reads the rounded `area_m2` of a sample row. A traced outline is never in scope (`roofVerdict`, 6.5).
- Margin rule (every in-scope outline gets a verdict). The bbox centre is in the cell, and the box reaches at most 25 m from its centre. The ring adds 5 m and the gradient one pixel: 25 + 5 + 0.5 < 32. So the ring always lies in the window. The `null` "no verdict" of Rev. 1 is gone. A band that leaves the window throws `RangeError` (a bug, never a silent skip).
- Request (layer and call shape of `scripts/trace-buildings.mjs` and `ms-label-lib.mjs` `WMS`): `https://cartografia.dgterritorio.gov.pt/wms/ortos2021?service=WMS&version=1.3.0&request=GetMap&layers=Ortos2021-RGB&styles=&crs=EPSG:4326&bbox=<s>,<w>,<n>,<e>&width=1152&height=1152&format=image/png`. Width and height come from `WIN_PX`, the bbox from `toLL` of the window corners (test 3 checks both). The server limit is 4096 px (`MaxWidth` in its capabilities, 2026-12-02). The source is 25 cm, so 0.5 m is a 2 x downsample by the server.
- Format. `image/png` returns an 8-bit palette PNG (colour type 3). Measured 2026-12-02 on one central cell: 1.07 MB palette, 3.55 MB with `image/png; mode=24bit`. The CLI keeps the palette form. The palette is adaptive per image, so colours can drift between cells; the fit uses features of the production cache (Section 6.6), and the holdout checks the drift.
- Which cells: the cells of the in-scope outlines of `cand` in the build, the set the pre-pass of 6.5 scores. The build writes the list itself: `node scripts/fetch-ms-buildings.mjs --build --roof-cells <file>` writes `{ v: 1, cell, margin, res, outlines, cells: [{ key, n }] }` and exits 0 before any data write. `outlines` is the number of in-scope `cand` outlines. `cells` is sorted by `n` descending, ties by `(i, j)` numeric. The flag forces the pre-pass of 6.5 in scope-only mode, whatever `--roof` and `ms_roof` say. That mode reads no model and no imagery cache, so it works on a clean clone and before any model exists. The build exits 0 right after the file is written, before the cache-absent logic of 6.5. One source for the set, with one exception: the fetch tool does not re-derive it from the data, but `--ids <sample.json>` (an object with `rows[]`; each row needs `ring`, open `[[lat, lon], ...]`) reuses `cellOf` and `inScope` of the lib to list the cells of the in-scope rows only. Out-of-scope rows need no cell. The 250 labels give at most 218 cells (218 rows are in scope, Section 5; rows that share a cell share a file).
- Size and count. The cell count is printed by `--roof-cells` (expect 1 400 to 1 700; Rev. 1 counted 1 368 at 512 m for shipped outlines only). At 1.07 MB for a dense central cell, the whole set is at most about 1.6 GB, less in rural cells. The first 200-cell run prints the real mean; the PR states it and the total.
- CLI `scripts/fetch-ms-ortho.mjs (--cells <file> | --ids <file>) [--limit N] [--cache <dir>] [--dry-run]`. Densest first: cells in file order, `--limit N` takes the first N. A per-cell log line `cell <key> n <outlines> <bytes> (<done>/<total>)`. `--dry-run` prints count, estimated size (cells x 1.07 MB) and free disk space and fetches nothing. It aborts before the first request when free space (`fs.statfsSync`) is under twice the estimate.
- Politeness: 2 requests at a time, 250 ms between starts, `USER_AGENT` of `geo-lib.mjs`, 3 tries with back-off (1 s, 3 s, 9 s). A response counts only when the content type is `image/png`, the signature and IHDR are right (`readPngHeader`: 1152 x 1152, 8-bit, colour type 3) and `decodePng` succeeds (an HTTP 200 with an XML ServiceException fails here). Then `.part` is renamed. Resumable: a cell whose file exists and whose `sha1` matches `index.json` is skipped. A cell that fails 3 tries is listed and the CLI exits 1.
- Files, in the cache folder: `<i>_<j>.png` (exactly what the server returned) and `index.json` `{ v: 1, layer: "Ortos2021-RGB", cell: 512, margin: 32, res: 0.5, files: { "<i>_<j>": { bytes, sha1 } } }`. One process writes the index (tmp file, then rename) every 25 cells and at exit; at start a PNG that the index lacks is hashed and added. Every filename filter uses the cell-key pattern `^-?\d+_-?\d+$` (the minus sign is allowed in both parts, `-3_-5.png`). The build checks the `sha1` of every cell it decodes and throws on a mismatch.
- Cache folder (M2 of round 1). Default `cachePath('ms-ortho')` (`data/.cache/ms-ortho/`, gitignored by `.gitignore`, and not in `dist/`). `--cache <dir>` (fetch, fit) and `--roof-cache <dir>` (build) override it, and so does the environment variable `MS_ORTHO_CACHE`. Order, first wins: the flag, then `MS_ORTHO_CACHE`, then the default. (The replay reads no imagery, so it has no cache flag.) In a worktree `data/.cache` is a read-only symlink to the main checkout, so a worktree sets `MS_ORTHO_CACHE` to a writable folder outside the repo. The CLI exits 1 with a message when the folder is not writable. Nothing writes through the symlink.
- Licence: imagery is used at build time to classify outlines. It is not published. `data/CREDITS.md` gets one sentence (Section 9).

### 6.2 PNG decode (no dependency)

`scripts/png-lib.mjs`: `readPngHeader(buf) -> { w, h, depth, colorType, interlace }` (throws on a wrong signature or a short buffer) and `decodePng(buf) -> { w, h, rgb: Uint8Array }` with `node:zlib` `inflateSync`. It supports 8-bit, not interlaced, colour type 2 (RGB), 3 (palette, `PLTE`), 6 (RGBA, alpha ignored). It unfilters row types 0 to 4. It throws on anything else. The DGT cells are colour type 3.

### 6.3 Features (pure, `scripts/ms-roof-lib.mjs`)

Signature: `roofFeatures(ll, xy, cell) -> { exg_in, exg_d, red_in, red_d, sat_in, luma_in, grad_d, uni_in, dark_in, green_in, logA, C, E, V }`, or `null` when `inside` is empty (below).

- `ll`: the outline as `[[lat, lon], ...]` (the build's `P.ll`). `xy`: `ll.map(toXY)` (the build's `P.xy`). Both are inputs because `shapeMetrics` takes `ll` (`ms-gates.mjs:134`) and the pixel maths takes metres. `cell`: `{ rgb, w, h, x0, y1 }`, a decoded cell and its window corner.
- Imports: `inPoly` from `open-space.mjs` (exported, line 72); `shapeMetrics` from `ms-gates.mjs`; `mulberry32` from `ms-label-lib.mjs`.
- Pixels are 0.5 m squares. A pixel is `inside` when its centre is inside the polygon (`inPoly`). One dilation step is the 3 x 3 (Chebyshev) neighbourhood; `D_k` is `k` steps from `inside`.
- Empty `inside` (M4 of round 2). An outline of at least 12 m2 that is thin or diagonal can have no pixel centre inside it. Then `roofFeatures` returns `null`, and `roofVerdict` returns status `skip` with `reason: 'empty'` (6.5). The outline is kept and counted (`c.roofEmpty`). It is never scored, so no NaN can reach the `score >= threshold` test.
- `inner`: the pixels of `inside` whose 8 neighbours are all in `inside` (a 0.5 m erosion). When `inner` has fewer than 3 pixels, use `inside` in its place.
- `ring` = `D_10` minus `D_4`: the pixels 5 to 10 steps from `inside` (2.5 m to 5 m, square corners). Its pixels never touch `inside`. With a non-empty `inside` it is never empty (a dilation always grows). The probe used the same band.
- Per pixel: `luma = 0.299 R + 0.587 G + 0.114 B`; `max`, `min` of R, G, B; `sat = max > 0 ? (max - min) / max : 0`; `t = max(R + G + B, 1)`; `exg = (2 G - R - B) / t`; `red = (R - G) / t`; `grad = hypot(gx, gy)` with `gx = (luma[x + 1] - luma[x - 1]) / 2`, same for `gy`, one-sided at the cell edge.
- `x_in` is the mean of the per-pixel `x` over `inner`, for `x` in `exg`, `red`, `sat`, `luma`, `grad`. So `sat_in` is the mean of `sat` over `inner`, and `luma_in` the mean of `luma` over `inner`. `x_d = x_in - mean of x over ring`, for `exg`, `red`, `grad` (`exg_d`, `red_d`, `grad_d`). `uni_in` is the population standard deviation of `luma` over `inner`. `dark_in` is the share of `inner` with `luma < 70`. `green_in` is the share with `exg > 0.06`.
- `m = shapeMetrics(ll)`. `logA = ln(m.A)` (m2). `C = m.C`, `V = m.V`, `E = min(m.E, 20)` (`E` is `Infinity` when the short side is 0; 20 only caps `E`, and an in-scope outline of 50 m x 0.5 m has `E = 100`, so the cap is active for thin shapes).
- Rounding: `Math.round(v * 1e6) / 1e6` on every feature, and `-0` becomes `0`.
- The band `D_10` plus one pixel of gradient must lie in the window. In scope (6.1) it always does. If not, `roofFeatures` throws `RangeError`.

### 6.4 Model

`scripts/ms-roof-model.json` (committed, read by the build): `{ v: 1, city: "braga", rule: "ground-only", features: [14 names in the order of 6.3], mu: [14], sd: [14], w: [14], b, threshold, maxAreaM2: 300, maxSpanM: 50, cell: { size: 512, margin: 32, res: 0.5 }, fit: { n, nPos, labels: { building, false, offset }, cv: { repeats: 20, folds: 5, seed: 20261202, maxCleanLoss: 2, table: { "1": t, "2": t, "3": t, "5": t } } } }`. `maxAreaM2` and `maxSpanM` repeat `MAX_AREA_M2` and `MAX_SPAN_M` of the lib (6.1); the build uses the lib constants, and `checkRoofModel` throws when the model differs. `fit.n` and `fit.nPos` are counts of in-scope training rows, not of the 241 scored rows; `fit.labels` holds the in-scope count per label (the training rows). Expected on the 250 labels: `n` 209, `nPos` 52, `labels` `{ building: 133, false: 52, offset: 24 }` (Section 5). `table` maps each clean-loss budget to the threshold `t` of that budget (a number). Numbers have at most 6 decimals. No git hash, no date (the file must be byte-identical for the same input).

`score = 1 / (1 + exp(-(b + sum_k w_k * (x_k - mu_k) / sd_k)))`. The outline drops when `score >= threshold`.

Lib functions of the fit (pure; the shapes are fixed so that a test and the CLI agree). A training row is `{ id, f, y }`: `f` is the object of 14 named numbers, `y` is 1 for `false` and 0 for `building` and `offset`.

- `fitRoof(rows, { lambda: 1, iters: 25 }) -> { features, mu, sd, w, b }`.
- `crossValidate(rows, { repeats, folds, seed, lambda, iters }) -> scores`, `scores[r][i]` = the out-of-fold score of row `i` in repeat `r`; `rows` are sorted by `id`.
- `pickThreshold(scores, clean, maxCleanLoss) -> t`, where `clean[i]` is true for a `building` row. It throws when no `t` on the 0.001 grid gives `cleanDrops(t) <= maxCleanLoss`.
- `dropMatrix(scores, labels, t) -> { [label]: { drop, keep } }`, the out-of-fold matrix (below). `labels[i]` is the label of row `i`.
- `roofScore(model, f) -> number` in (0, 1).

Fit (`scripts/ms-roof-fit.mjs --fit`, Node, deterministic):

- Training rows: the rows with `inScope(ring.map(toXY))` (6.1) and label `false` (y = 1), `building` or `offset` (y = 0). `unclear` rows are left out, and so are out-of-scope rows (the gate never tests them). The replay keeps out-of-scope rows as "kept". Rows whose `inside` is empty (6.3) are left out of the fit as well and counted in `roof-fit.json` (expected 0).
- `mu`, `sd`: mean and population standard deviation of the training rows (`sd` of 0 becomes 1).
- Loss: the sum (not the mean) of the log-loss plus `(lambda / 2) * |w|^2`, `lambda = 1`. The intercept `b` is not penalised.
- Newton (IRLS): start at `w = 0`, `b = 0`; 25 full steps, no step halving, linear system by Gaussian elimination with partial pivoting. The fit throws when the last step is above 1e-6 in any coefficient.
- Cross-validation: 20 repeats of 5 folds. Repeat `r` shuffles the sorted in-scope ids (Fisher-Yates) with `mulberry32(20261202 + r)` and gives the row at shuffled position `p` fold `p % 5`. In each fold `mu`, `sd` and the weights come from the training part only. Each row is scored out of fold exactly once per repeat. The result is 20 out-of-fold score vectors.
- The out-of-fold matrix (M2 of round 2). The drop share of row `i` at threshold `t` is `s_i(t) = (1 / 20) * sum over r of 1[score(r, i) >= t]`. The cell of a label in the matrix is the sum of `s_i(t)` over the training rows of that label: "drop"; "keep" = the number of rows of the label minus "drop". Cells are fractional; print them with one decimal (`29.0`, `23.0`). Majority vote and a threshold on the mean score are not used. The `false`, `offset` and `building` rows are the training rows (in scope); no `unclear` row is in this matrix (it has no out-of-fold score), and no out-of-scope row (kept, in the replay only).
- Threshold: for each `t = k / 1000`, `k = 1..999`, `cleanDrops(t)` = the "drop" cell of `building` in the matrix above. This equals the mean over the 20 repeats of the number of `building` rows with out-of-fold score `>= t`. The threshold is the lowest `t` with `cleanDrops(t) <= 2`. The bound of 2 holds on this quantity (on the matrix), not in each repeat: one repeat can drop 3 or 4. The fit prints and stores the table for the budgets 1, 2, 3, 5. The same drop test `>=` serves the build and the replay.
- The stored `w`, `b`, `mu`, `sd` come from a fit on all training rows at the stored `threshold`. The in-sample clean drops of that fit may be above 2. They are printed and bounded by the margins of Section 8.
- `roof-fit.json` (no date, no hash, byte-identical for the same input): `{ v: 1, features: <the 14 names>, fit: { n, nPos, labels, outOfScope: { <label>: count }, unclearInScope, emptyInside }, cv: { repeats, folds, seed, maxCleanLoss, threshold, table: { "<budget>": { t, drop: { false, offset, building } } } }, oof: { threshold, matrix: { false: { drop, keep }, offset: { drop, keep }, building: { drop, keep } }, byKind: { "<label>/<kind>": { drop, keep } }, byStratum: { "<stratum>": { "<label>": { drop, keep } } } }, inSample: { threshold, matrix: <as oof, plus unclear>, byKind, byStratum } }`. The `table` entry of a budget holds its threshold and the out-of-fold drops of each label at it, so a reader sees what each budget buys. The replay (6.6) reads `oof` from this file.
- Why logistic and not a tree or a search over pairs: with 52 positives a tree overfits. The pair search of the probe found rules with 1 clean loss at 48 % recall that no one can defend out of sample.
- `checkRoofModel(model)` throws on a wrong feature order or count, a non-finite number, a missing `threshold`, a `cell` that differs from the lib constants, a `maxAreaM2` or `maxSpanM` that differs from `MAX_AREA_M2` or `MAX_SPAN_M`, or a `city` that differs from the build's city.

### 6.5 Build integration (`fetch-ms-buildings.mjs`)

Flags and defaults.

- `--roof off|shadow|on`. Default: `CITY.ms_roof` from `cities/<id>.json` when present, else `off`. `cities/braga.json` gets `"ms_roof": "on"` in PR B and not before. No other city has the key, so every other city (and `city.mjs` step `ms-buildings`, which passes no flag) builds as `off`. A bad value: message, exit 1.
- `--roof-model <file>` (default `scripts/ms-roof-model.json`), `--roof-cache <dir>` (6.1), `--roof-report <file>` (shadow only), `--roof-cells <file>` (6.1).
- `--roof-cells <file>` wins over every other roof flag and over the city config (M1 of round 2). It runs the pre-pass in scope-only mode: it reads no model and no cache, tests only `inScope` (6.1), writes the cell list, and exits 0 before the cache-absent logic, before the main loop and before any data write. It works with `--roof off`, with no `--roof` and with a clean clone.
- Mode `off` (without `--roof-cells`): no pre-pass, the model file and the cache are not read, and no roof count key is created, so the `counts` object equals the one of main.
- Cache absent (no `index.json` in the cache folder). Mode from the city config: log `roof gate skipped: no imagery cache at <dir>; this build equals --roof off` and run as `off`. Mode from an explicit `--roof` flag: exit 1 with the same message. A clean clone therefore builds like `off`, and says so.
- Cache present, cells missing: `shadow` keeps the outline and counts `c.roofNoImage`; `on` throws before any write with the number of missing cells, the first 20 keys and the commands of Section 11. No silent half result.

Placement (B5 of round 1). The verdict of an outline depends on that outline and the model only. It must not depend on any neighbour, and a dropped outline must not enter `msIdx` or `dups`. Two steps:

1. Pre-pass, after `cand` is final (after the street cut and the exclusion filter, the block that ends `cand.push(...pieces)`) and before the `was` sort. Every `cand` outline gets `P.roof` from `roofVerdict` (below). Outlines are grouped by `cellOf(P.xy)`; cells are visited sorted numerically by `(i, j)`; each cell is read, hash-checked and decoded once, one cell in memory (about 5 MB). Order cannot change a verdict. In `on`, if any outline has status `noimage`, the build throws here. In `--roof-cells` mode the pre-pass stops after the grouping: it writes its file and exits 0 before the decode (and before any model or cache read). The pre-pass also scores outlines that the main loop drops later (corridor, centre blob, ground tests). So `roofNoImage`, the missing-cell stop of `on` and the cell list include the cells of such outlines. This costs a few cells and keeps one rule for the set.
2. In the main loop, right after `if (onGround(P, 'ms')) continue;` and before the first `overlaps` test: `if (roofDrop(P)) continue;`. The closure counts, prints `--why`, adds the report row in `shadow`, and returns true only in `on` for status `drop`.

Why this is stable. The test runs on every outline that survived the corridor, centre and ground tests, before any duplicate test, like the S1 exclusion. In build 2 the outline that build 1 dropped is not written, so it sorts after its neighbours; it is still dropped at the same place before the duplicate test, so it cannot become `dupMs` and cannot spawn remainder pieces. Build 2 equals build 1.

`roofVerdict(P, model, getCell) -> { status, reason?, score?, f? }` is in the lib. `P = { ll, xy, traced? }`; the lib computes area and span from `xy` (`inScope`, 6.1), so no caller passes an area. `getCell(key)` returns a decoded cell or `null` (the build injects a loader; tests inject synthetic cells). `status`:

| status | when |
| --- | --- |
| `skip` | `P.traced` (`reason: 'traced'`), or not `inScope(P.xy)` (`reason: 'scope'`), or `roofFeatures` returns `null` because `inside` is empty (`reason: 'empty'`) |
| `noimage` | `getCell` returns `null` |
| `drop` | `score >= threshold` |
| `keep` | otherwise |

Other build facts (M3 of round 1).

- Every `cand` entry has `ll`, `xy`, `box`, `area`, `c`, `cLL` (`polyOf` plus lines 487-498; `clipStreet` sets the same on a street piece). The pre-pass runs after `clipStreet`, so street pieces are `cand` members and are tested.
- Remainder pieces are not tested. A piece comes from a duplicate outline that already passed the roof test (or was over the scope). Skipping them cuts an LRU, an on-demand decode and a second call site. The PR counts them (`remainder`) before and after. One latent edge: an exclusion entry tagged `remainder` (`excluded(Q, 'remainder')`) would be reported stale (and the build throws) if the roof gate drops the parent outline. Today the file has zero such entries. In PR B the owner re-reviews any `remainder` entry that exists by then.
- Counts, only when the mode is not `off`: `c.roofShadow` (would drop, `shadow`), `c.roof` (dropped, `on`), `c.roofOutOfScope` (`skip`, reason `scope`; a traced outline is never counted), `c.roofEmpty` (`skip`, reason `empty`; the outline is kept; expected 0 or a handful), `c.roofNoImage`. A complete cache gives `roofNoImage` 0. `roofVerdict` tests in this order: `traced`, `scope`, the cell lookup (`noimage`), `empty`, then the score. An out-of-scope outline needs no cell.
- `roofShadow` and `c.roof` of an `on` build differ. In `shadow` a flagged outline stays and blocks its neighbours; in `on` it is gone and a neighbour it covered may be drawn (or become a remainder source). The shadow report is a preview of the flagged set, not of the final records. Both counts include flagged outlines that a duplicate test would have dropped anyway, so the effect in the PR is the change in `core + ring` records between `off` and `on`, not `c.roof`.
- `--why`: `roof <lat>,<lon> <area> m2 score <s> <id> <tag>` (`tag` is `ms`).
- `--roof-report`: `{ model: { rule, threshold }, flagged: [{ id, stratum, lat, lon, area_m2, ring, score }] }` sorted by `id`. `id` is `outlineId(P.ll)`, `stratum` is `inCore(P.cLL) ? 'core' : 'ring'` (as the crown report does), `lat`/`lon` are `P.cLL`, `area_m2` is `P.area` rounded to 0.1. `ring` is `P.ll`, an open ring `[[lat, lon], ...]` as in the crown report. It is the format `ms-label-sample.mjs --from` reads.
- Cost: the pre-pass decodes every cell of `cand` once (1 400 to 1 700 palette PNGs of 1152 x 1152). The PR states the build time before and after.
- Stable-order log line. After the `violations` check (`fetch-ms-buildings.mjs:885-889`), the build prints `stable order: no violations (core <n>, tiles <m>)`. Today it only throws on a violation and prints nothing on success. The line goes to stdout, writes no data and creates no count key, so it does not touch the `--roof off` guard of Section 11.
- The header comment of the file lists the rule.

### 6.6 Inputs of the fit and the replay

- Sample: `docs/evidence/osm-buildings/sample.json`, an object with `rows[]` of `{ n, id, stratum, lat, lon, area_m2, ring, ortho }`; `ring` is the shipped `P.ll`, so `ring.map(toXY)` is the build's `P.xy`.
- Labels: `docs/evidence/osm-buildings/overlay-labels.json`, a new file written by `ms-overlay-score.mjs --score` (Section 9): `[{ id, stratum, label, kind }]`, `label` in `building | false | offset | unclear`. The final label is the entry of `overlay/resolved-overlay.json` when there is one, else `overlay/labels-A.json` (A and B agree on every row that is not disputed; the score step stops on an unresolved dispute). The shared label of v1 (`labels.json`) is not used. The score step validates these four labels itself; `LABELS` of `ms-label-lib.mjs:5` has no `offset`, so its validators are not pointed at overlay labels.
- Features: `docs/evidence/ms-gates-v2/roof-features.json`: `{ v: 1, cell, rows: [{ id, stratum, label, kind, area_m2, ring, skip, f }] }` sorted by `id`. `skip` is `null`, `'scope'` or `'empty'` (the same reasons as `roofVerdict`). `f` holds the 14 numbers, or is `null` when `skip` is set (an out-of-scope or empty row: kept; it counts in the replay as "kept"). `area_m2` is for reading only; scope is decided by `inScope(ring.map(toXY))` (6.1). A row in scope whose cell is missing in the cache stops the command with the list.
- Sample populations. The sample draws shipped records, and these include remainder pieces, which the build never tests (6.5). The fit and the replay score such rows as if the gate tested them. This is the same for the fit sample and the holdout, so the holdout measures the same thing the fit used. The PR states how many sample rows are pieces if it can tell.
- `scripts/ms-roof-fit.mjs --features [--sample <file>] [--labels <file>] [--cache <dir>] [--out <file>]`: defaults `docs/evidence/osm-buildings/sample.json`, `docs/evidence/osm-buildings/overlay-labels.json`, the cache of 6.1, `docs/evidence/ms-gates-v2/roof-features.json`.
- `scripts/ms-roof-fit.mjs --fit [--features <file>] [--model <file>] [--out <file>]`: defaults `roof-features.json`, `scripts/ms-roof-model.json`, `docs/evidence/ms-gates-v2/roof-fit.json` (the CV table, the out-of-fold matrix, the in-sample matrix).
- `scripts/ms-roof-replay.mjs [--holdout] [--features <file>] [--model <file>] [--fit-report <file>] [--out <file>]`: defaults `roof-features.json`, `scripts/ms-roof-model.json`, `docs/evidence/ms-gates-v2/roof-fit.json` (`--fit-report`, read for the out-of-fold matrix, not in `--holdout`), `docs/evidence/ms-gates-v2/roof-replay.json`. It applies the frozen model and prints the confusion matrix per label, per stratum and per kind (out-of-scope rows are "kept"), and the unclear rows. Without `--holdout` it prints the in-sample matrix next to the out-of-fold matrix of `roof-fit.json` and the check against the margins of Section 8, and prints no PASS or FAIL. With `--holdout` the matrix is a plain out-of-sample count of the frozen model (no `roof-fit.json` is read), and it prints the three measures of Section 3 with their intervals and PASS or FAIL. The flag is the only way the script knows a file is a holdout. Section 7 uses it for `roof-features-v2.json`.

## 7. Ship in three steps

1. PR A: cache, code, fit, report, `shadow` (no map change, no `on`). Output: `ms-roof-model.json` (frozen), the feature file, the fit, the replay, `roof-shadow.json`.
2. Holdout. The model is committed before the holdout is drawn; the PR lists both commits in that order. Rules: the readers never see a gate verdict; threshold, weights and the feature code stay frozen; the holdout is never used to refit or to tune. Sequence (evidence files keep the paths the label scripts write):
   1. `node scripts/ms-label-sample.mjs --tag v2 --seed 20261203 --exclude docs/evidence/osm-buildings/sample.json` draws 250 rows from the shipped MS outlines of main, minus the 250 of v1 (new `--exclude`; the seed differs from the CV seed). Writes `sample-v2.json` and `sheet-v2.html`. Run it while `data/` still equals main (before PR B; `git status --short data/` is empty). After PR B the shipped outlines are the gated ones and the draw would be a different population.
   2. `node scripts/ms-label-sample.mjs --fetch --tag v2` fetches the 480 px crops into `output/ortho-v2`.
   3. `PLAYWRIGHT_CORE=<path to playwright-core/index.mjs> node scripts/ms-overlay.mjs --tag v2` draws the overlay crops.
   4. Two independent readers label 50 images per agent (v1 Section 8 method) into `overlay/labels-A-v2.json` and `overlay/labels-B-v2.json`; the owner resolves disputes in `overlay/resolved-overlay-v2.json`.
   5. `node scripts/ms-overlay-score.mjs --merge --tag v2`, then `--score --tag v2` (writes `overlay-score-v2.json` and `overlay-labels-v2.json`; if the readers had no dispute, `resolved-overlay-v2.json` may be absent and reads as `[]`).
   6. `node scripts/fetch-ms-ortho.mjs --ids docs/evidence/osm-buildings/sample-v2.json`.
   7. `node scripts/ms-roof-fit.mjs --features --sample docs/evidence/osm-buildings/sample-v2.json --labels docs/evidence/osm-buildings/overlay-labels-v2.json --out docs/evidence/ms-gates-v2/roof-features-v2.json`.
   8. `node scripts/ms-roof-replay.mjs --holdout --features docs/evidence/ms-gates-v2/roof-features-v2.json --out docs/evidence/ms-gates-v2/roof-replay-v2.json`.
   Pass: the table of Section 3. Fail: the gate stays in `shadow`, PR B does not open, and the PR says so with the numbers. A refit on 500 rows would be a new spec.
3. PR B: add `"ms_roof": "on"` to `cities/braga.json`, rebuild, ship the data.

## 8. Replay on the 250 labels (expected numbers)

`node scripts/ms-roof-replay.mjs` (6.6) runs on `docs/evidence/ms-gates-v2/roof-features.json`: 250 rows of the 14 numbers (or `f: null` for the 32 out-of-scope rows) and the label; no imagery. `ms-roof-fit.mjs --fit` runs the cross-validation and writes the model. The plain replay applies the frozen model. A model fit on the 209 in-scope rows scores in-sample, so the replay prints the out-of-fold matrix (read from `roof-fit.json`, defined in 6.4: the sum over rows of the mean over 20 repeats of `1[score >= t]`, one decimal) next to it. The PASS and STOP rules of PR A use the out-of-fold matrix. The 2 of 164 is the design target of the threshold rule. This table, with its margins, is the check.

Expected, out of fold. This is an estimate, not a result (M3 of round 2). The numbers are the probe's (0.5 m). The probe did not record its scope (Section 5), and it counted drops by a rule that was not recorded; the Node features differ a little (the server's own 2 x downsample, the 0.5 m erosion, the Node maths). The scope-trained Node fit has 209 rows, so its recall can differ more than a same-scope replay would. The 164 clean rows are 133 in scope and 31 out of scope (never dropped).

| | R1 drop | R1 keep |
| --- | --- | --- |
| false (52, all in scope) | 29 (56 %) | 23 |
| offset (25; 24 in scope) | 6 | 19 |
| clean (164; 133 in scope) | 2 | 162 |

Margins (widened from +/- 4 and +/- 3 of Rev. 2 because the probe's scope is unknown and the in-scope fit has 209 rows, not 241): false drops within +/- 6 (23 to 35), offset drops within +/- 4 (2 to 10), clean drops at most 2.0 on the out-of-fold matrix (the threshold rule, by construction), at most 3 on the frozen in-sample replay. The low end of the false margin (23) sits at the STOP bound of Section 3 (23.4): a replay at the low edge of the margin already stops PR A. Unclear rows (9, all in scope; in-sample): R1 drops 3; they are left out of the rates and printed.

Effect on the measured rate, rate = share of false / (false + clean + offset), out of fold (estimate, same caveat; all 241 scored rows stay in the denominator, the 32 out-of-scope ones as kept):

| | false | offset | clean | denominator |
| --- | --- | --- | --- | --- |
| today | 21.6 % | 10.4 % | 68 % | 241 |
| after R1 | 11.3 % (23) | 9.3 % (19) | 79.4 % (162) | 204 |

Projection to the population (82 319 outlines; point estimates, wide intervals). R1 drops (29 + 6 + 2) / 241 = 15.4 % of the MS outlines: about 12 700 records. Of these about 9 900 are false (of about 17 800), about 2 050 offset and about 700 clean (of about 56 000; 1.2 %, bootstrap upper about 1 700). The interval on the false recall is wide (n = 52): the holdout (Section 7) is the real test. The PR reports the measured change in `core + ring` records.

## 9. Files

| Action | File | Change |
| --- | --- | --- |
| Create | `scripts/png-lib.mjs`, `scripts/png-lib.test.mjs` | Exports `readPngHeader`, `decodePng` (6.2) and tests. |
| Create | `scripts/ms-roof-lib.mjs`, `scripts/ms-roof-lib.test.mjs` | Exports: constants `CELL_M`, `MARGIN_M`, `RES_M`, `WIN_PX`, `MAX_AREA_M2`, `MAX_SPAN_M`; grid helpers `cellOf`, `cellKey`, `cellWindow` (window corners), `pixelXY` / `xyPixel` (pixel centre and back), `cellWmsUrl` (the WMS URL and bbox of 6.1); scope helpers `outlineArea`, `inScope`; `roofFeatures`, `roofScore`, `roofVerdict`; `fitRoof`, `crossValidate`, `pickThreshold`, `dropMatrix`; `checkRoofModel`. Shapes in 6.3 to 6.5. Pure: no I/O, no `fetch`. |
| Create | `scripts/fetch-ms-ortho.mjs` | Cache CLI (6.1). |
| Create | `scripts/ms-roof-fit.mjs` | `--features`, `--fit` (6.6). |
| Create | `scripts/ms-roof-replay.mjs` | Replay with `--holdout` (6.6, Section 8). |
| Create | `scripts/ms-roof-model.json` | Frozen model (6.4). |
| Modify | `scripts/fetch-ms-buildings.mjs` | Flags, pre-pass (scope-only mode for `--roof-cells`), `roofDrop` closure, one call site, counts (`roofShadow`, `roof`, `roofOutOfScope`, `roofEmpty`, `roofNoImage`), report, the log line `stable order: no violations (core <n>, tiles <m>)` after the `placeViolations` check, header comment (6.5). |
| Modify | `scripts/ms-overlay-score.mjs` | `--tag <name>` (suffix `-<name>` on every input and output file, as `ms-label-sample.mjs` does): reads `sample<sfx>.json`, `overlay/labels-A<sfx>.json`, `overlay/labels-B<sfx>.json`, `overlay/resolved-overlay<sfx>.json` (a missing resolved file reads as `[]`; the unresolved-dispute stop still applies); writes `overlay-score<sfx>.json` whose `sample` field is `sample<sfx>.json` (today the literal `'sample.json'`, line 39), and `overlay-labels<sfx>.json` (the per-row final labels). |
| Modify | `scripts/ms-label-sample.mjs` | `--exclude <sample.json>`: drop those ids from the population before the draw. |
| Modify (PR B) | `cities/braga.json` | `"ms_roof": "on"`. |
| Modify (PR A) | `cities/README.md` | One row in the key table, after `ms_centre` (line 35): `ms_roof` (`off`, `shadow` or `on`; `fetch-ms-buildings` roof gate; absent = `off`). |
| Modify | `data/CREDITS.md` | One sentence under "Microsoft building footprints": the Ortofotos 2021 (DGT, CC BY 4.0) classify the outlines at build time; no imagery is published. |
| Modify | `README.md` | One sentence (Russian, in "Здания Microsoft"): the roof gate, `--roof`, `fetch-ms-ortho.mjs`, `MS_ORTHO_CACHE`. |
| Modify | `scripts/EGM.md` | Script table rows (`fetch-ms-ortho.mjs`, `ms-roof-fit.mjs`, `ms-roof-replay.mjs`, new flags of `fetch-ms-buildings.mjs` and `ms-overlay-score.mjs`), the sentence on files that export symbols (`png-lib.mjs`, `ms-roof-lib.mjs`), the `fetch-ms-buildings.mjs` paragraph. |
| Modify | `claude-progress.md`, `feature_list.json` | A progress entry; a feature `ms-roof-gate` whose status stays `in_progress` until the holdout passes. |
| Create (force-add) | `docs/evidence/ms-gates-v2/roof-features.json`, `roof-fit.json`, `roof-replay.json`, `roof-shadow.json` (PR A); `roof-features-v2.json`, `roof-replay-v2.json` (holdout) | Evidence, no imagery. |
| Create (force-add) | `docs/evidence/osm-buildings/overlay-labels.json`; `sample-v2.json`, `sheet-v2.html`, `overlay/labels-A-v2.json`, `overlay/labels-B-v2.json`, `overlay/resolved-overlay-v2.json`, `overlay-score-v2.json`, `overlay-labels-v2.json` (holdout) | Written by the label scripts into their usual folder. |
| Modify (PR B) | `data/buildings-ms.json`, `data/tiles-ms/*.json` | Regenerated by the build. Never by hand. |
| Not modified | `perf/budgets.json`, `package.json`, `.gitignore` | `npm test` runs `node --test scripts/*.test.mjs` and picks up the new tests. `data/.cache/` and `output/` are already ignored. `docs/` is ignored, so every evidence file needs `git add -f`. |

The cache folder is created by the CLI and holds no tracked file.

## 10. Tests (`npm test`, `node --test`)

`png-lib.test.mjs`
1. A PNG built in the test (a tiny encoder with `deflateSync`) round-trips for colour types 2, 3 and 6, with a different filter on each row (0 to 4). `readPngHeader` reports the right size.
2. Interlaced, 16-bit, a wrong signature and a truncated file throw.

`ms-roof-lib.test.mjs`
3. Grid: pixel centre to `xy` to pixel is the identity (`pixelXY`, `xyPixel`); the window is 1152 px; the WMS URL of `cellWmsUrl` has `width=1152&height=1152`; the bbox of a window round-trips through `toXY`.
4. `cellOf`: keys by the bbox centre; negative keys work; an outline whose centroid and bbox centre fall in different cells gets the bbox centre cell.
5. Band: a 10 x 10 m square: `inside` is 400 px (+/- 8), `inner` is 18 x 18 = 324 px, `ring` has no pixel within 4 steps (2 m) of `inside` and none beyond 10 steps (5 m). An outline of 50 m x 5 m whose bbox centre lies 0.1 m inside the east edge of a cell gets features without a throw (it needs the margin); a polygon whose band leaves the window throws `RangeError`.
6. A synthetic cell: a green square on grey gives `exg_in > 0.1` and `green_in` 1; a terracotta square gives `red_in > 0.15` and `exg_in < 0`; a black cell gives finite numbers (no NaN from `sat`); `E` is finite for a zero-width outline.
7. `shapeMetrics` of v1 feeds `C`, `E`, `V`; `logA` of a 100 m2 square is `ln 100`; every feature has at most 6 decimals.
8. Fit: on separable synthetic data the weights are finite and the score splits the classes; the same input twice gives byte-identical JSON.
9. CV: the same seed gives the same folds; another seed differs; no row is in a train and a test fold at once.
10. Threshold rule: three clean rows with scores 0.80, 0.82, 0.84 and `maxCleanLoss: 2` give 0.801 (the lowest `t` on the 0.001 grid with at most 2 clean rows `>= t`); `>=` drops a row that scores exactly `t`. When every clean row scores 1 (so no `t` up to 0.999 gives at most 2 clean drops) and `maxCleanLoss: 2` with 3 clean rows, `pickThreshold` throws.
11. `checkRoofModel` rejects a wrong feature order, a NaN, a missing `threshold`, a different `cell`, a different `maxAreaM2`, a different `maxSpanM`.
12. `roofVerdict` with an injected `getCell`: 301 m2 is `skip` (`reason: 'scope'`) and asks `getCell` for nothing; a 51 m span is `skip`; a traced outline is `skip` (`reason: 'traced'`); a `null` cell is `noimage`; a green square is `drop` and a terracotta square is `keep` under a small synthetic model; the same call twice gives the same result.
13. Empty `inside` (M4 of round 2): a diagonal strip 0.3 m wide and 40 m long (12 m2, in scope) centred on the line `x - y = 0.25` m, in a cell whose pixel centres lie on odd multiples of 0.25 m (6.1), has no pixel centre inside it. `roofFeatures` returns `null` (no throw, no NaN); `roofVerdict` returns `{ status: 'skip', reason: 'empty' }`; the outline is kept. A strip of 1 or 2 inside pixels takes the `inside` fallback and returns finite numbers.
14. Scope: `inScope` is true at 300.0 m2 and 50.0 m x 50.0 m, false above either; `outlineArea` of a ring and of the same ring reversed is equal; `cellOf` and `inScope` give the same answer for the build's `P.xy` and for `ring.map(toXY)` of a sample row (the two entry points of 6.1).
15. Out-of-fold matrix: with a hand-made `scores` (2 repeats, 3 rows, a row that drops in one repeat of two) `dropMatrix` returns the fractional drop `0.5` for that row, the sum per label, and `keep = n - drop`; `cleanDrops` used by `pickThreshold` equals the "drop" cell of `building` in `dropMatrix` at the same `t`.

The `on` throw on missing cells, the cache-absent degrade, the `--roof-cells` exit and the order of the main loop live in `build()`, which runs `main` at import and cannot be tested in a unit test. Section 11 checks them with commands.

## 11. Verification

Setup (worktree): the symlinks of v1 Section 6, and `export MS_ORTHO_CACHE=<a writable folder outside the repo>`.

```
npm test
node scripts/ms-overlay-score.mjs --score                               # writes overlay-labels.json (overlay-score.json: at most `built` changes)
node scripts/fetch-ms-buildings.mjs --build --roof-cells output/ms-roof-cells.json    # scope-only pre-pass: no model, no cache, no data write, exit 0; prints the cell count
node scripts/fetch-ms-ortho.mjs --ids docs/evidence/osm-buildings/sample.json         # at most 218 cells (in-scope rows); prints the mean PNG size
node scripts/ms-roof-fit.mjs --features                                  # roof-features.json
node scripts/ms-roof-fit.mjs --fit                                       # model, roof-fit.json
node scripts/ms-roof-replay.mjs                                          # in-sample and out-of-fold matrix, compare with Section 8 (no PASS or FAIL)
node scripts/fetch-ms-ortho.mjs --cells output/ms-roof-cells.json --dry-run            # count, size (cells x 1.07 MB), free space
node scripts/fetch-ms-ortho.mjs --cells output/ms-roof-cells.json --limit 200          # densest 200 first; print the mean size
node scripts/fetch-ms-ortho.mjs --cells output/ms-roof-cells.json                      # the rest, resumable
```

`--roof-cells` check (PR A): the first command above must exit 0 on a clone with no cache and no model file (`MS_ORTHO_CACHE=/nonexistent`, `--roof-model /nonexistent`), write the list, and leave `git status --short data/` empty.

Regression guard (PR A). First `git status --short data/` is empty (the working data equals main). Then `--roof off` must not change the data or the counts.

```
node scripts/fetch-ms-buildings.mjs --build --roof off
git diff --exit-code -- data/buildings-ms.json data/tiles-ms ; git status --short data/
```

Paste the `counts` object of `--build` on main and after the change; they are equal under `--roof off`.

Shadow (PR A): `node scripts/fetch-ms-buildings.mjs --build --roof shadow --roof-report docs/evidence/ms-gates-v2/roof-shadow.json`, then the same `git diff --exit-code`. Paste `counts.roofShadow`, `roofOutOfScope`, `roofEmpty`, `roofNoImage` (0 on a complete cache) and the build time. The report holds about 10 000 to 14 000 rows (it also holds flagged duplicates, 6.5).

Degrade and stop (PR A, with `--roof on`; PR B also with the config):

```
MS_ORTHO_CACHE=/nonexistent node scripts/fetch-ms-buildings.mjs --build --roof on      # exit 1, "no imagery cache"
```

Then make a folder with an `index.json` and no cells, point `--roof-cache` at it, run `--build --roof on`: exit 1 before any write, with the missing-cells message. After PR B adds `ms_roof` to `cities/braga.json`: `MS_ORTHO_CACHE=/nonexistent node scripts/fetch-ms-buildings.mjs --build` logs "roof gate skipped" and `shasum` of the data equals the `--roof off` build.

Enforce (PR B):

```
node scripts/fetch-ms-buildings.mjs --build
shasum data/buildings-ms.json data/tiles-ms/*.json > /tmp/a.sha
node scripts/fetch-ms-buildings.mjs --build                              # rebuild twice
shasum data/buildings-ms.json data/tiles-ms/*.json > /tmp/b.sha ; diff /tmp/a.sha /tmp/b.sha     # empty
npm test && npm run verify
node scripts/check-coverage.mjs        # list cells that went from non-empty to empty
node scripts/check-roads.mjs
node scripts/check-walk.mjs --budget only        # desktop <= 329 calls, phone <= 191 calls; do not edit perf/budgets.json
node scripts/audit-osm.mjs
node scripts/ms-label-sample.mjs --score --present
```

Rebuild twice. The check is on records (the `shasum` of the files), and on counts. Build 1 prints `newCore`, `newRing` (may be above 0: a neighbour that a dropped outline un-blocked) and `coreOrder.gone`, `ringOrder.moved`. Build 2 must print `newCore 0, newRing 0, coreOrder.gone 0, ringOrder.moved 0` and leave the files unchanged. Paste both `counts`. This holds because the roof test runs before the duplicate tests (6.5).

Facade seeds (stable order). The seed of an MS building is its index in its file (v1 Section 5). `placeViolations` (`ms-gates.mjs:88`) checks, for the core and for every ring tile file, that a record keeps its place unless the place is freed by a drop, and the build throws before any write if not. A freed place is closed with the last record of the same file (`stable-order.mjs` rule 4). So in each file the number of re-rolled facades is at most the number of drops in that file. With about 12 700 drops the PR says: up to about 12 700 records re-roll (decision 5). It pastes `coreOrder`, `ringOrder` and the line `stable order: no violations (core <n>, tiles <m>)`, which the PR adds to the build (6.5). A build that has a violation prints no such line and throws. Rev. 1 had a second spot check of 20 ids; the build check already covers every record, so it is dropped.

Data files: `git diff --exit-code -- data/buildings.json data/footprints.json data/buildings-traced.json data/overrides` is empty (no OSM, landmark, traced or exclusion change). The `counts` object of the build at main versus after is diffed whole; the new roof keys are the only new keys and the changes to `dupMs`, `dupOsm`, `remainder`, `core`, `ring` are shown.

## 12. Screenshots (PR B; drive the real app with the `playwright-cli` skill; Read each)

1. The centre, map view, before and after.
2. A ring neighbourhood with many drops, before and after (the tile with the most flagged outlines in `roof-shadow.json`).
3. Three dropped outlines of the holdout (one tree, one paving, one offset), each next to its overlay crop from `output/ortho-overlay-v2/<id>.png`, with the line "Ortofotos 2021, DGT, CC BY 4.0".
4. Two kept outlines with a score just under the threshold (do they look like roofs?).
5. One landmark (Se): no change.
6. Phone viewport of the ring.

## 13. Done

PR A progress note (2026-12-02, branch feat/ms-roof-shadow): code, tests, `--roof off|shadow|on`, `--roof-cells`, fetch tool, fit and replay are built; `npm test` 634/634, `--roof off` leaves data and counts equal to main. `--roof-cells` found 82 739 in-scope outlines in 1 370 cells (about 1.5 GB). The imagery fetch is blocked: cartografia.dgterritorio.gov.pt timed out on connect from this machine (first calls failed, one curl worked, then none). The fit, the replay, the shadow report and the PASS or STOP call are open until the cache holds the 197 cells of `--ids` and the 1 370 cells of `--cells`.

PR A (cache, features, fit, frozen model, shadow):
- `npm test` passes. The `--ids` fetch of the 250 labels ran (at most 218 cells) and the mean size and the cell count of the full set are stated. `--roof-cells` ran on a clone with no cache and no model.
- The replay matches Section 8 within the margins (out-of-fold matrix, one decimal, defined in 6.4). If the out-of-fold false recall is under 45 %, or the replay is outside the margins, the PR says so and stops (the gate stays report-only).
- `--roof off` rebuild is byte-identical to main and its `counts` are equal. The shadow report is committed. `data/` is unchanged. The owner confirms the clean-loss bound of Section 3.

PR B (R1 on): the holdout is labelled by two readers and passes the table of Section 3 (`ms-roof-replay.mjs --holdout` prints PASS), with the frozen model committed before the sample. Rebuild twice is identical. The cache-absent degrade and the missing-cell stop ran. `placeViolations` is clean. `npm run verify`, `check-coverage`, `check-roads`, `check-walk --budget only` pass (desktop <= 329, phone <= 191 calls). Screenshots read. No OSM, landmark, traced file changed. The PR states the measured change in records (Section 8 expects about 12 700, 15 % of the MS outlines) and that up to that many facades re-roll.

## 14. Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| The model is fit on 209 in-scope rows (52 false) | Real recall differs from 56 % | Out-of-fold numbers, bootstrap interval, a frozen-model holdout before `on`, `shadow` first |
| The probe numbers of Section 5 and 8 may come from a different scope than the Node fit | The replay lands lower than 29 of 52 for a reason that is not a defect | Section 8 calls them an estimate and widens the margins (false +/- 6, offset +/- 4); the STOP rule uses the out-of-fold matrix of the Node fit, which is the real number |
| The labels are noisy (kappa 0.67, 47 rows owner-decided) | Threshold set on noisy rows | The loss budget is 2 clean rows; the holdout is labelled the same way and its result is stated with its interval |
| 2021 imagery | New houses read as no roof | The loss counts them as clean-lost; `unclear` rows are printed |
| Palette PNG colours vary per image | Feature drift between cells | The fit uses features of the production cache; the cache keeps the `sha1`; the holdout checks it. 24-bit PNG costs 3.3 x the disk (3.55 MB per cell) and is not used |
| WMS content changes | A rebuild differs | Features come from the cached PNG; `index.json` holds `sha1`; the build never fetches |
| A new MS refresh brings outlines in uncached cells | `--roof on` stops | By design: run `--roof-cells` and `fetch-ms-ortho.mjs`; `shadow` prints `roofNoImage` |
| A clean clone has no cache | A rebuild there drops nothing and differs from the committed data by about 12 700 records | Owner rule: the gate is skipped and logged ("this build equals --roof off"). An explicit `--roof on` fails instead |
| Another city | It has no model and no cache | `ms_roof` is a per-city key; only Braga sets it; `checkRoofModel` rejects another city |
| Build time and memory | Slower build | One cell in memory (about 5 MB); the PR states the time before and after |
| A dropped outline un-blocks a neighbour | A duplicate or remainder piece appears | Correct (same as the crown); the PR shows `dupMs`, `dupOsm`, `remainder` before and after |
| Coverage check lists emptier cells | `check-coverage` fails | Paste the list; the owner decides; the check is not weakened |
| Floating-point differences between machines | Byte difference | Features rounded to 6 decimals; same Node 22; rebuild-twice is run on one machine |
| Disk | About 1.6 GB of cache | `--dry-run` prints the estimate and the free space; the fetch aborts under twice the estimate |

## 15. Alternatives considered

| Option | Result | Why |
| --- | --- | --- |
| OSM-only, delete MS | Rejected | Owner decision (v1 Section 4). |
| Context only (area, shape, OSM land use, roads, distance to buildings) | Rejected as the main rule | Recall 27 to 31 % at the same loss (Section 5). Area is kept as one of the 14 numbers. |
| Greenness test alone | Rejected | Recall 25 to 37 %. |
| Tree or pair rules found by search | Rejected | Overfits 52 positives. |
| LiDAR height (DGT LiDAR 2024-25) | Rejected | Needs an account; best signal for flat paving. A later option if the owner opens an account. |
| An offset rule (drop, snap, OSM neighbour) | Out of scope (decision 2) | Snap: best shift 5 to 6 m for clean outlines too. OSM neighbour: 0 of 25 within 2 m. A drop leaves the real roof undrawn. |
| Overture as a second opinion | Rejected | Circular (v1 Section 4). |
| A neural roof segmenter | Rejected | A model and a runtime we cannot audit; no gain shown over 14 numbers on 250 labels. |
| Fetch one crop per outline | Rejected | 82 000 requests. |
| 256 m cells | Rejected | Same pixels in total with the 32 m margin, three times the requests. |
| Gate after the duplicate tests (like the crown) | Rejected | A written outline dropped in build 1 re-enters as a duplicate or a remainder source in build 2 (6.5). |
| Chosen | | 512 m cells at 0.5 m, 14 numbers, one logistic score, gate before the duplicate tests, shadow first. |

## 16. Noticed, not touched

- The crown gate (`crown`, after the duplicate tests) has the ordering exposure that 6.5 avoids. It is `shadow` by default, so it drops nothing today. Not verified in `on`; the roof gate does not change it.
- `CENTRE_R` has two values in `fetch-ms-buildings.mjs` (600 and 700), known and documented in `scripts/EGM.md`.
- The probe scripts of this spec stay in a gitignored `output/` of another worktree. They are not production code and not in the PR.
