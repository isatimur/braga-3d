# Goldfish Review Report (round 1)

**Target:** `/Users/timur_isachenko/Dev/braga-3d-wt-msv2/docs/specs/ms-gates-v2.md` (Rev. 1, full file)

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-implementation-readiness` | completed |
| `egm-design` | completed (did not open ms-gates.mjs, open-space.mjs, ms-overlay-lib.mjs, CREDITS.md, overlay-score.json) |
| `egm-codebase-details` | completed. Found no Blockers. Verified as correct: `crown()` 709-722, call at 762 before `msIdx.add` at 764, `crown(Q,'remainder')` 817, `SIMPLIFY_M = 1`, `placeViolations`, `stableOrder` rule 4 and counters, `shapeMetrics`, `mulberry32`, WMS layer, `budgets.json` (329/191), v1 section refs, the 250-row numbers and tables, the 57 MB LRU figure. |

Owner defaults respected: R1 only, R2 out, 1.2 % clean loss accepted, second 250-row holdout with two readers before `on`, densest-first DGT fetch, facade re-roll accepted, paving weak spot accepted, 2 % target out of reach.

## Blockers

### B1 Spec still contradicts the owner decisions - Blocker
* **Lenses:** readiness, design, codebase-details (nit)
* **Scope:** lines 3, 19-36, 90, 144-160, 161-187, 196, 284, 289, 291-298, 330
* **Issue:** Spec carries R2, PR C, "Brought to the owner", Section 15 open questions, a two-rule goal, draft status. Clean-loss bound disagrees: line 149 allows 3 rows (~1.8 %), line 34 allows 2 (1.2 %), line 284 stops PR A above 2.
* **Fix:** Rev. 2. Remove Section 8, PR C, R2 columns/rows (Sections 5, 9), `rule: "r2"`, `target: "false+offset"` (6.4), `--target` (line 196), R2 clause line 34. Section 15 becomes a "Decided" list. One numeric `on` criterion (false recall, clean-loss bound, "wrong" precision) reused in 7.2, 14, 16. Holdout rules: two readers, threshold and weights frozen before the holdout, no refit, stop condition on failure. State the 2 % target out of reach.

### B2 Fit inputs undefined; `--features` and `--fit` cannot be coded - Blocker
* **Lens:** readiness
* **Scope:** lines 5, 163, 196, 200, 232-236, 335 (Section 5)
* **Issue:** Labels read from outside the repo (`braga-3d-wt-label/output/...resolved-overlay.json`) "else the shared reader label". Repo has `docs/evidence/osm-buildings/overlay/resolved-overlay.json`; `overlay-score.json` points at `sample.json`. Undefined: source of truth and precedence, label-to-class map (false/offset/clean/unclear), polygon source (`sample.json` ring, `toXY`, 1 m simplify as `P.xy`), `roof-features.json` schema, CLIs of `ms-roof-fit.mjs` and `ms-roof-replay.mjs`, `--ids` file format (`sample.json` is an object with `rows[]`).
* **Fix:** Name label files and precedence; row schema `{id, stratum, label, kind?, area_m2, ring(ll), f:{14}}`; all CLIs with defaults.

### B3 Feature definition not implementable - Blocker
* **Lenses:** readiness, design, codebase-details
* **Scope:** lines 112-118, 217
* **Issue:** Line 115 says "within 5 px (2.5 m)" then "2 m to 5 m outside" then `dilate(10) minus dilate(4)`. 10 steps x 0.5 m = 5 m, 4 steps = 2 m; the prose is wrong (test 4 matches the formula). Chebyshev 3x3 dilation gives a square band. Two `inPoly`: `fetch-ms-buildings.mjs:207` (private) vs `open-space.mjs:72` (exported); `mulberry32` source (`ms-label-lib.mjs`) unstated. `shapeMetrics` takes `ll` (`ms-gates.mjs:134`), the feature input is `xy`; lib must take both. Return fields for C, E, V not named. `E` is `Infinity` when `short` is 0 (breaks 6-decimal rounding and JSON). `sat = (max-min)/max` unguarded at max 0; empty ring mean; border pixels; rounding undefined.
* **Fix:** Delete the "5 px (2.5 m)" clause; say ring = steps 5..10 of 3x3 dilation. Import `inPoly` from `open-space.mjs`; name `shapeMetrics` fields and the `ll` rebuild; guard `E` and `sat`; round as `Math.round(v*1e6)/1e6`.

### B4 Cell window margin too small: about 10 % of outlines get no verdict - Blocker
* **Lenses:** design, codebase-details (confirms)
* **Scope:** lines 98, 112, 118, 217, 249 (6.1, 6.3 `null` rule)
* **Issue:** Window is the 256 m cell plus 8 m; ring reaches 5 m, leaving 3 m. Outlines up to 300 m2 have half-extent 5-15 m, cells keyed by centroid, so roughly 10 % return `null` (`roofSkipped`) and are silently kept in `on`. About 25 of the 250 labelled rows lose features, so the Section 9 replay (n=250) cannot be met.
* **Fix:** Margin >= 5 m ring + max half-extent (24-32 m, 608-640 px), or per-outline window, or stitch neighbour cells. Test an outline straddling a cell edge. State expected `roofSkipped` share, require < 1 %.

### B5 Gate placement makes the second build differ from the first - Blocker
* **Lens:** design
* **Scope:** lines 136, 141, 265; code `fetch-ms-buildings.mjs` ~729
* **Issue:** `cand` sorts `was` first. Build 1: written outline D larger than neighbour N sorts first, is dropped by the roof test without entering `msIdx`/`dups`. Build 2: D is no longer written, sorts after N, overlaps N, becomes `dupMs`; the remainder pass can draw pieces of D, so ground returns and `newCore`/`newRing`/`coreOrder.gone` are non-zero. Same trap as v1 spec lines 147-152. "Second build finds nothing new" is likely false.
* **Fix:** Run the roof test as an input filter before the dup tests (right after `onGround(P,'ms')`), or make `was` ignore roof-dropped keys. Check rebuild-twice on records, not counts. State the extra decode cost.

## Majors

### M1 Cell set drawn from the wrong population; densest-first absent - Major
* **Lenses:** readiness, design, codebase-details
* **Scope:** lines 100-102, 135-138, 239
* **Issue:** Cells come from shipped outlines (`k:"ms"` plus tiles-ms), but the pre-pass scores every `cand` outline under the cap, including ones later dropped (corridor, dup, open ground), remainder pieces `Q` (785-817) and street pieces. `on` stops before any write on a missing cell, so it would fail on a complete 4 359-cell cache. The set also shrinks after PR B. "Every record of tiles-ms" includes traced ring records; `loadPopulation` in `ms-label-sample.mjs` excludes them. Densest-first order, `--limit N`, partial-cache behaviour absent. Also undefined: tile record shape and `k`, id-to-centroid (`ms-label-sample.mjs` uses `centroid(ll)`, build uses `centroidXY`; they can disagree at a cell edge), `index.json` atomic update with two workers, PNG signature check and `decodePng` smoke test before rename (HTTP 200 with XML ServiceException), negative cell keys (`-3_5.png`).
* **Fix:** Define the fetch set as cells of all post-bbox `cand` outlines (up to cap) plus remainder centroids and restate count and size, or score lazily at the call site and fail only for outlines that reach it. Sort cells by outline count desc (ties by key), `--limit N`, per-cell log. State `on` needs the full cache and what `shadow` prints on a partial one. Match `loadPopulation`.

### M2 Cache write rule - Major
* **Lenses:** readiness, design, codebase-details
* **Scope:** line 103
* **Issue:** `data/.cache` is a read-only symlink; the spec calls writing `ms-ortho/` "the one allowed write". AGENTS.md line 64 does not authorise a worktree writing 0.5-1.2 GB into the main checkout's cache; v1 line 76 permission is moot if the target is read-only.
* **Fix:** Add `--out <dir>`/`--roof-cache` honoured by build and fetch tool, name the real location (or say the CLI runs from the main checkout); exit 1 with a message if unwritable; get explicit owner OK if the default writes through the symlink.

### M3 Build integration under-specified - Major
* **Lens:** readiness
* **Scope:** lines 134-141, 269
* **Issue:** Confirm `P.xy`, `P.box`, `area`, `cLL` on remainder pieces (817) and street pieces (`clipStreet`, 699). In `shadow` a would-be-dropped outline still blocks neighbours, in `on` it does not, so `roofShadow` != `c.roof`; divergence unstated. `--roof-report` `ring` type ambiguous. `--roof off` must skip the pre-pass and not read `--roof-model`. New count keys differ from main by design. Cell sort numeric by `(i, j)`; LRU order must not affect output.
* **Fix:** State each.

### M4 Fit, threshold and training population open - Major
* **Lenses:** readiness, design, codebase-details (nit)
* **Scope:** lines 123-130, 163-165, 221-222, test 9
* **Issue:** Offset and unclear rows: negatives, excluded or reported only? Threshold "lowest with at most 2 clean rows" ambiguous over 20 repeats (mean, max, pooled mean score). L2 intercept scope, loss scaling, Newton step rule and iteration count, fold build and seeds from `mulberry32(20261202)`. Test 9 "tie goes to the higher threshold" vs "lowest value"; `>=` vs "above". In-sample loss may exceed the CV bound. `maxAreaM2: 300` rows in or out of fit. `fit.git` breaks the byte-identical model test (line 221).
* **Fix:** Fix each; apply the same rule in holdout replay; drop `git` from the model file.

### M5 Holdout procedure and tooling gaps - Major
* **Lenses:** readiness, design, codebase-details
* **Scope:** lines 149, 191-205, 200, 237, 295
* **Issue:** `scripts/ms-overlay-score.mjs` is hard-wired to `sample.json`, `overlay/labels-A.json`, `labels-B.json`, `resolved-overlay.json`; no `--tag`; writes only aggregates; `--merge`/`--score` live in the CLI not `ms-overlay-lib.mjs`; nothing exports per-row final labels (needed by line 163). `ms-label-sample.mjs --tag v2` writes `sample-v2.json`/`sheet-v2.html` to `docs/evidence/osm-buildings/`, not `docs/evidence/ms-gates-v2/` (line 200). Crops need `ms-label-sample.mjs --fetch --tag v2` (omitted); `ms-overlay.mjs --tag v2` needs `PLAYWRIGHT_CORE`. Line 200 names (`labels-v2*.json`, `overlay-v2/`) do not match script naming. No pass rule for point estimate vs interval (recall +/-13 points at n=250); "at most 3 clean rows" does not scale with class mix. Draw seed equals CV seed; v2 draw must exclude the 250 v1 ids (`--from` or filter). "sonnet readers" is a model choice.
* **Fix:** Add `Modify scripts/ms-overlay-score.mjs` (`--tag`, per-row labels, or move final-label logic into `ms-overlay-lib.mjs`). State real evidence paths and the v2 sequence: sample, fetch, overlay, label, merge/score, `fetch-ms-ortho --ids`, `--features`. One percentage bound with bootstrap upper bound; different seed.

### M6 R1 population numbers wrong - Major
* **Lenses:** design, codebase-details (nit)
* **Scope:** lines 187, 267, 294-296
* **Issue:** R1 drops (29+6+2)/241 = 15.4 %, about 12 700, not "12 %" / "about 10 000". 9 900 is false outlines only; offset ~2 050, clean loss ~700. R2's 19 % is right.
* **Fix:** State ~12 700 records, ~15 % of MS outlines, in PR text and Done list. Facade "not one of the last N" check per file (rule 4 closes holes per tile file and in the core file).

### M7 Facade check and rebuild-twice scripts - Major
* **Lens:** readiness
* **Scope:** lines 244-245, 265-267, 311
* **Issue:** Cite what `placeViolations` enforces (`stable-order.mjs:18`, `near = 30`). No script for the 20-id index comparison. Build 1 expected `newCore`/`newRing` missing. `git diff --exit-code` assumes data equals main before any change.
* **Fix:** Name script or one-liner; state build 1 and 2 counts; run the diff first.

### M8 Test 11 cannot be written as specified - Major
* **Lens:** codebase-details
* **Scope:** line 224
* **Issue:** The `roof` closure lives inside `build()` in `fetch-ms-buildings.mjs`, which runs `main` at import, reads argv and calls `process.exit`. The "pure, no I/O" `ms-roof-lib.test.mjs` cannot test the 301 m2 skip, `roofNoImage`, the throw in `on`, or the traced-outline skip.
* **Fix:** Move the decision into a lib function, e.g. `makeRoofGate({model, getCell, mode})` with the cell loader injected; the build only wires it. Or drop test 11 and rely on the shadow run. Name the exception and message `on` throws.

### M9 Default flip to `on` breaks other cities and clean clones - Major
* **Lens:** codebase-details
* **Scope:** lines 6.5, 12 (PR B default flip)
* **Issue:** The build and `city.mjs` step `ms-buildings` are multi-city (`--city`, `data/<id>/`); the model and cache are Braga-only. With `on` as default and a stop on a missing cell, the build breaks for guimaraes, a fresh clone, or any machine without a ~1 GB cache.
* **Fix:** State `on` applies to the Braga build only. For other cities, or when `ms-ortho/index.json` is absent, decide: degrade to `off` with a message, or fail by design. Record it as a decision.

### M10 File list vs allowlist standard - Major
* **Lens:** readiness
* **Scope:** lines 191-207
* **Issue:** Holdout names are patterns. `package.json` test glob unchecked. `.gitignore` claims for `data/.cache/` and `output/` unverified. `feature_list.json`, `claude-progress.md`, `README.md`, `scripts/EGM.md` entries unnamed. Perf budget file not listed as unmodified.
* **Fix:** Pin exact names and entries.

## Nits
* Lines 100-101: cell counts, 0.5-1.2 GB and 177 KB figures unverified; 544 px is 1.28x the 480 px probe (~227 KB each, ~1.0 GB). Palette PNG at 544 px unverified until first fetch.
* Line 99: `width=544&height=544` hard-coded; derive from `cell`, `margin`, `res` and test.
* Lines 4-5: "Rev. 3.1, Section 8"; v1 heading is "Overlay re-measure" (line 313).
* Lines 5, 18, 333, Section 18: probe provenance and other-worktree `output/` files are not reproducible from the repo; say what the PR does with them or drop.
* Section 13 screenshot 3: no command for ortho cards.
* Line 307: palette drift only checked on a second sample; consider a fixed RGB view in the fit.
* Line 116 `sat` guard (covered in B3).

## Round 1 resolution log (spec Rev. 2, 2026-12-02)

Status: F = fixed, C = contested with evidence. Section numbers are those of Rev. 2.

| ID | Status | Resolution |
| --- | --- | --- |
| B1 | F | R2, PR C, the offset rule, `rule: "r2"`, `--target` and Section 15 removed. Section 2 lists the owner decisions (R1 only, 1.2 % loss, holdout, facade re-roll, densest-first fetch, paving weak spot, 2 % out of reach, per-city `on`). One criterion table in Section 3 (false recall, clean-loss bound, "wrong" precision), reused in Sections 7 and 13. Holdout rules in Section 7: two readers, model committed before the draw, no refit, stop on failure. |
| B2 | F | Section 6.6 names the sample, the label files and their precedence (`resolved-overlay.json`, else `labels-A.json`), the class map (false = 1; building and offset = 0; unclear out), the polygon source (`sample.json` `ring` is `P.ll`; `ring.map(toXY)` is `P.xy`), the `roof-features.json` row schema and the CLIs with defaults. `--ids` takes a `sample.json`-shaped file. `ms-overlay-score.mjs --score` writes the per-row labels. |
| B3 | F | Section 6.3: ring = steps 5 to 10 of the 3 x 3 dilation (prose clause removed); `inPoly` from `open-space.mjs`; `mulberry32` from `ms-label-lib.mjs`; `roofFeatures(ll, xy, cell)` takes both inputs; `C`, `E`, `V`, `A` named; `E` capped at 20; `sat` guarded; empty ring impossible; border pixels throw `RangeError`; rounding `Math.round(v * 1e6) / 1e6`. |
| B4 | F | Cell 512 m, margin 32 m, window 1152 px, keyed by bbox centre. In-scope = area <= 300 m2 and span <= 50 m, so 25 + 5 + 0.5 < 32 and every in-scope outline gets a verdict. The `null` result is gone. Test 5 covers the cell edge. |
| B5 | F | Gate in the main loop right after `onGround`, before the duplicate tests; verdicts from a pre-pass that depends on the outline only. Section 6.5 explains why build 2 equals build 1. Section 11 checks records by `shasum`. Decode cost stated. |
| M1 | F | The build writes the cell list (`--roof-cells`) from its own `cand`; the fetch tool never re-derives it; densest first, `--limit`, per-cell log; PNG signature, IHDR and decode before rename; atomic index; negative keys; partial-cache behaviour for `shadow` and `on` stated. Traced ring records and the centroid mismatch no longer matter. |
| M2 | F | `--cache`, `--roof-cache`, `MS_ORTHO_CACHE`; a worktree sets a writable folder outside the repo; exit 1 if unwritable; nothing writes through the symlink; disk check before the fetch. |
| M3 | F | `P.xy`, `P.box`, `area`, `cLL` confirmed on street pieces; remainder pieces are not tested (cut); `roofShadow` vs `c.roof` divergence stated; report `ring` is `P.ll`; `off` skips pre-pass, model and cache and adds no count keys; cells sorted numerically; no LRU, so no order effect. |
| M4 | F | Section 6.4: training population, loss scaling, intercept unpenalised, Newton rule, 25 steps, fold build and seeds (`mulberry32(20261202 + r)`), threshold = lowest `t` with mean-over-repeats clean drops <= 2, `>=` everywhere, out-of-scope rows left out of the fit, `fit.git` dropped. Test 10 matches the rule. |
| M5 | F | `ms-overlay-score.mjs --tag` and per-row labels, `ms-label-sample.mjs --exclude`, real evidence paths, the full v2 sequence in Section 7, a different seed (20261203). Pass rule uses a point estimate and a Wilson bound for each measure. "Sonnet readers" replaced by "two independent readers". |
| M6 | F | R1 drops about 12 700 records (15.4 %); false 9 900, offset 2 050, clean 700 (Section 8). Facade check is per file (Section 11). |
| M7 | F, part C | Cites `placeViolations` (`ms-gates.mjs:88`); build 1 and build 2 counts stated; `git status` check before the regression guard. C: the 20-id index spot check is dropped; `placeViolations` already checks every record of the core and every tile and throws before any write (`ms-gates.mjs:88-112`). |
| M8 | F | `roofVerdict(P, model, getCell)` in the lib with injected loader; test 12 covers skip, noimage, drop, keep. The `on` throw, the cache-absent degrade and loop order are checked by commands (Section 11), because `build()` runs `main` at import. |
| M9 | F | `ms_roof` per-city key; default `off` for any city without it; cache absent from config: skip and log, output equals `off`; explicit flag with no cache: exit 1; model carries `city` and `checkRoofModel` checks it. Section 2 decision 9, Section 14 risks. |
| M10 | F | Section 9 pins exact names, the PR A and PR B split, the `EGM.md` places, `feature_list.json` entry, and the unmodified `perf/budgets.json`, `package.json`, `.gitignore`. Checked: `npm test` globs `scripts/*.test.mjs`; `.gitignore` has `data/.cache/` and `output/`; `docs/` is ignored, so force-add. |
| Nit: sizes | F | Measured 2026-12-02 on one central cell: 1152 x 1152 palette PNG is 1.07 MB; 24-bit is 3.55 MB. Total at most about 1.6 GB. |
| Nit: width/height | F | Derived from the grid constants; test 3. |
| Nit: v1 heading | F | "Section 8, subsection Overlay re-measure". |
| Nit: probe provenance | F | Section 5 says the probe numbers are expectations; the Node replay is the evidence; probe files are not in the PR (Section 16). |
| Nit: screenshot 3 | F | Uses the holdout overlay crops (`output/ortho-overlay-v2/<id>.png`); no new command. |
| Nit: palette drift | C | A fixed 24-bit view costs 3.3 x the disk (3.55 MB vs 1.07 MB per cell, measured). The fit uses production features and the holdout checks drift. Risk row updated. |
| Nit: `sat` guard | F | Covered in B3. |

