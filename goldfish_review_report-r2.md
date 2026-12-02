# Goldfish Review Report (Round 2)

**Target:** `/Users/timur_isachenko/Dev/braga-3d-wt-msv2/docs/specs/ms-gates-v2.md` (Rev. 2, full file)

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-design` | completed |
| `egm-implementation-readiness` | completed |
| `egm-codebase-details` | completed |

Result: 0 Blockers, 4 Majors (after dedup), 11 Nits. Citations into the code (`shapeMetrics`, `placeViolations`, `inPoly`, insertion points at lines 701/728/741, `stable-order.mjs` rules, budgets 329/191, Section 8 and Section 3 arithmetic) were checked by the reviewers and hold.

## Prioritized Findings

### M1. `--roof-cells` cannot run in the mode the spec uses it in - Severity: Major
* **Reviewer Lens:** `egm-design`, `egm-codebase-details`
* **Affected Scope:** lines 109, 158-166, 289-290, 295, 309 (Section 11 command)
* **Discrepancy:** The cell list is written by the pre-pass (line 166). Mode `off` runs no pre-pass (line 160), and `off` is the default in PR A. The Section 11 command `--build --roof-cells output/ms-roof-cells.json` passes no `--roof`, so no list is written. After PR B a clean clone has no cache and degrades to `off`, so the list needed to build the cache is never produced. Exit point relative to the cache-absent logic is unspecified. The scope limits `maxAreaM2` / `maxSpanM` live only in the model file (line 138), which does not exist before the fit, and the fit needs the imagery the list is meant to fetch.
* **Fix:** State that `--roof-cells` forces the pre-pass in scope-only mode regardless of `--roof` and config, reads no model or cache, writes the file, and exits 0 before the cache-absent logic. Put `MAX_AREA_M2` and `MAX_SPAN_M` in `ms-roof-lib.mjs` next to `CELL_M`; `checkRoofModel` verifies the model carries the same values. `--ids` applies the same scope filter.

### M2. The out-of-fold "matrix" is undefined with 20 repeats - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-design`
* **Affected Scope:** lines 52, 148-150, 198, 217-227, 353
* **Discrepancy:** Each row has 20 out-of-fold scores. The spec never says how they become one drop/keep cell. Section 8 and the PR A STOP rule use integers (29/23, 6/19, 2/162; "under 45 %"; margins +-4, +-3). Mean indicator, thresholded mean score and majority vote give different numbers. "At most 2 clean drops by construction" holds only on the mean over repeats; a single repeat can drop 3-4. The contents of `roof-fit.json` and the `table` entries are also undefined.
* **Fix:** State one rule, for example cell count = sum over rows of the mean over 20 repeats of `1[score >= t]`, printed with one decimal, or threshold each row's mean OOF score. Say the clean-drop bound holds on that quantity. List the fields stored in `roof-fit.json`, and what `table: {"1": t, ...}` holds. Compute the probe's "29 of 52" the same way.

### M3. Section 8 expected table is not tied to the training scope - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-design`
* **Affected Scope:** lines 62-94, 144, 195, 223-227
* **Discrepancy:** Fit and CV use in-scope rows only (<= 300 m2, <= 50 m). `sample.json` has about 32 rows above 300 m2 by area alone (more by span), mostly clean, so about 215 or fewer training rows remain, not 241. Section 8 quotes the 52/25/164 split of all 241 rows and does not say whether the probe was scoped. A faithful scope-trained Node replay may fall outside the margins and trip STOP for a reason that is not a defect.
* **Fix:** State in-scope n, nPos and the per-label out-of-scope counts. Say whether the probe applied the scope; if not, re-derive the table with the scope or relabel it "all 241 rows, out-of-scope kept" and widen the margins with a reason. State that `fit.n` / `fit.nPos` are in-scope counts.

### M4. Empty `inside` has no rule; NaN silently becomes "keep" - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-design` (Nit), `egm-codebase-details` (Nit)
* **Affected Scope:** lines 126-134, 272-273
* **Discrepancy:** A pixel is inside when its centre lies in the polygon. An outline of >= 12 m2 that is very thin or diagonal can have zero inside pixels. The text covers fewer than 3 (use `inside`) but not zero. Then `D_k`, `ring` and `inner` are empty, the means are NaN, "ring is never empty" is false, and `NaN >= threshold` is false, so the outline is silently kept and rounding yields NaN.
* **Fix:** Define it: status `skip` with a counted status row (or use the pixel nearest the centroid). Add a test.

### Nits
1. Lines 336, 356: the evidence line "stable order: no violations" does not exist. The build only throws "stable order broken, nothing written" (`fetch-ms-buildings.mjs:885-889`). Add a `console.log` to the 6.5 changes, or reword to "no throw".
2. Lines 249, 208, 39 and `ms-overlay-score.mjs:30`: with `--tag`, the written `sample` field must be `sample-<tag>.json`, and a missing `resolved-overlay-<tag>.json` must read as `[]`. Otherwise the holdout run crashes with no disputes. Put both in the Files table.
3. Lines 144, 193, 109: scope uses `area_m2` (rounded `ringArea`) in the fit and `Math.abs(area(P.xy))` in the build. Name one formula (recompute from `ring.map(toXY)`); say whether `--ids` lists cells of out-of-scope rows. "About 250 cells" is an upper bound.
4. Line 109: "the fetch tool never re-derives" the cell contradicts `--ids`; name it as the one exception reusing `cellOf` and the scope filter.
5. Line 131: `sat_in` and `luma_in` are not defined as means over `inner`. Line 138: `fit.labels` undefined. `fitRoof`, `crossValidate`, `pickThreshold`, `roofScore` lack row/argument shapes.
6. Line 149: no rule when no `t` in 0.001..0.999 gives `cleanDrops <= 2`; say it throws.
7. Line 132: "20 is above any outline in scope" is false (50 m x 0.5 m gives E = 100); reword to "caps E".
8. Lines 105, 107: `toXY` uses geo-lib `M_LAT = 111320`, so 0.5 m is about 0.4966 m on the ground and the server downsample about 1.99x. Harmless and consistent; add one clause.
9. Line 114: state that `--cache` / `--roof-cache` wins over `MS_ORTHO_CACHE` (line 317 relies on it). Lines 270, 243: name the WMS URL/bbox builder, window pixel-to-xy helper and `readPngHeader` in the Section 9 `ms-roof-lib` export list. Line 187: state report `id` = `outlineId(P.ll)`, `stratum` = `inCore(P.cLL)`.
10. Lines 185, 166: the pre-pass also scores outlines the main loop later drops (corridor, centre-blob, ground), so `roofNoImage` and the cell list include them; add a half-sentence. Lines 815, 832: a stale `remainder` exclusion entry would throw if the roof gate drops its parent (latent, zero entries today); note the owner re-reviews them in PR B.
11. Line 198: the replay prints PASS/FAIL "for a holdout" with no way to know it is a holdout; add `--holdout` or refuse. Lines 40, 52 vs 8: say the 2/164 is the design target and the table is the gate. Lines 142-148, 194: holdout/v1 populations include remainder pieces the build never tests. Lines 204-205: the holdout draw must run with `data/` equal to main (before PR B); allow the minus sign in cell-key filename regexes (`-3_-5.png`). Line 111: define `--dry-run` "estimated size" (cells x 1.07 MB). Line 194: `LABELS` in `ms-label-lib.mjs:5` has no `offset`; do not point its validators at overlay labels. Line 6: add `ms_roof` to the Files table (`cities/README.md` line 35 key table).

## Resolution Log (Round 2, spec Rev. 3)

Result: 0 Blockers, 0 Majors, 0 Nit groups left open. The spec is marked "Rev. 3 — accepted after 2 EGM rounds".

| Finding | Status | Where in the spec | What changed |
| --- | --- | --- | --- |
| M1 `--roof-cells` cannot run | Fixed | 6.1 (constants, "Which cells"), 6.3, 6.4 (`checkRoofModel`), 6.5 (flags, pre-pass), 9, 10, 11, 13 | The flag forces a scope-only pre-pass that reads no model and no cache, writes the list and exits 0 before the cache-absent logic, on any mode. `MAX_AREA_M2` and `MAX_SPAN_M` live in `ms-roof-lib.mjs`; `inScope(xy)` and `outlineArea(xy)` are the one filter and the one area formula; `checkRoofModel` rejects a model with other values; `--ids` uses the same filter. Section 11 adds a check on a clone with no cache and no model. |
| M2 out-of-fold matrix undefined | Fixed | 3 (STOP rule), 6.4, 8, 10 test 15 | One rule: cell = sum over rows of the mean over 20 repeats of `1[score >= t]`, one decimal. `cleanDrops(t)` is the "drop" cell of `building`, so the bound of 2 holds on the matrix, not per repeat. `roof-fit.json` fields and the `table` entries are listed. STOP in counts: under 23.4 false drops. |
| M3 Section 8 not tied to scope | Fixed (estimate, margins widened) | 5 (new scope table), 6.4 (`fit.n`), 8, 14 | Counted from `sample.json` with the one area formula: in scope 133 building, 52 false, 24 offset, 9 unclear (n = 209 scored, nPos = 52); out of scope 31 building, 1 offset, 0 false, 0 unclear (27 by area only, 5 by area and span). The probe's scope was not recorded and the probe features are not in the repo, so the Section 8 table cannot be re-derived: it is relabelled an estimate, and the margins widen to false +/- 6 and offset +/- 4 (reason: unknown probe scope, 209 training rows). A risk row is added. |
| M4 empty `inside` | Fixed | 6.3, 6.5, 10 test 13 | `roofFeatures` returns `null`; `roofVerdict` returns `skip` with `reason: 'empty'`; counted in `c.roofEmpty`, kept. The `inner` fallback now reads "fewer than 3 pixels in `inner`". Test: a 0.3 m x 40 m diagonal strip centred on `x - y = 0.25` m has no pixel centre inside. |
| Nit 1 evidence line | Fixed | 6.5, 9, 11 | The build gets a log line `stable order: no violations (core <n>, tiles <m>)`. |
| Nit 2 `--tag` | Fixed | 9, 7 step 5 | `sample` field is `sample<sfx>.json`; missing `resolved-overlay<sfx>.json` reads as `[]`. |
| Nit 3 one area formula | Fixed | 6.1, 6.6 | `outlineArea(xy)` from `ring.map(toXY)`; `--ids` lists in-scope rows only; the count is at most 218. |
| Nit 4 `--ids` exception | Fixed | 6.1 | Named as the one exception. |
| Nit 5 definitions and shapes | Fixed | 6.3, 6.4 | `sat_in`, `luma_in` defined; `fit.labels` defined; shapes of `fitRoof`, `crossValidate`, `pickThreshold`, `dropMatrix`, `roofScore`. |
| Nit 6 no threshold | Fixed | 6.4, 10 test 10 | `pickThreshold` throws. |
| Nit 7 `E` cap | Fixed | 6.3 | "20 only caps `E`" with the 50 m x 0.5 m example. |
| Nit 8 `M_LAT` | Fixed | 6.1 | One clause: units within 1 % of ground metres. |
| Nit 9 cache precedence, exports, report fields | Fixed | 6.1, 6.5, 9 | Flag, then `MS_ORTHO_CACHE`, then default. Export names listed (`cellWmsUrl`, `cellWindow`, `pixelXY`, `xyPixel`; `readPngHeader` under `png-lib`). Report `id`, `stratum` named. |
| Nit 10 pre-pass superset, stale `remainder` | Fixed | 6.5 | Both noted. |
| Nit 11 holdout flag, 2/164, populations, regexes, dry-run, `LABELS`, `ms_roof` row | Fixed | 3, 6.1, 6.6, 7, 8, 9 | `--holdout` on the replay (no PASS or FAIL without it); 2/164 is the design target, the table is the gate; remainder pieces in the sample populations are noted; holdout draw with `data/` equal to main; key pattern `^-?\d+_-?\d+$`; dry-run size = cells x 1.07 MB; `LABELS` not used for overlay labels; `ms_roof` row added for `cities/README.md`. |

Open after round 2: none. The Section 8 recall numbers stay an estimate by design: the Node fit and the holdout replace them. The fit CLI and the model are not built yet.
