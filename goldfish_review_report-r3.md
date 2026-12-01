# Goldfish Review Report (round 3)

**Target:** `docs/specs/osm-buildings-v1.md` (Rev. 3), full file

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-design` | completed |
| `egm-implementation-readiness` | completed |
| `egm-codebase-details` | completed |

Totals: 0 Blocker, 7 Major (after dedupe), many Nits. Settled items were not re-opened. Verified by reviewers as matching code: line refs 65, 208, 218, 811, 135-144; geo-lib and open-space exports; `seedOf`; `stableOrder` rules; Wilson numbers; S3 count arithmetic (86 = 13+7+40+23+3).

## Prioritized Findings

### 1. `stableSeeds` has no contract - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-codebase-details` (also noted by `egm-design`)
* **Affected Scope:** lines 341, 357-362, 374-377, tests S3-3..S3-6
* **Discrepancy:** `all` holds `{ b: { p, ... }, sd, key, ... }`. The spec does not give the signature, say that it sets `rec.sd` (which `gapsOf` reads and throws on if out of order), or say that old `seq++` seeds are overwritten. `all` is `const` (fetch-buildings.mjs line 194), so a returned array is ignored. Tests have no record shape.
* **Fix:** Specify `stableSeeds(prevDoc, recs, pOf = r => r.b.p) -> recs sorted by seed, each with rec.sd set`. Change `const all` to `let` or splice. State the test record shape `{ b: { p }, sd }`.

### 2. S3 audit change has no commit - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-codebase-details`
* **Affected Scope:** lines 354, 378, 384-396
* **Discrepancy:** Commit 2 says to run the audit "before (at commit 1)" and expects `byClass` 86 / {13, 7, 40, 23, 3}. Only `--from-land` and `stableSeeds` are assigned to commit 1. `classifyGap`, `idShapes`, `audit-osm.mjs` edits and tests S3-1/S3-2 are in neither.
* **Fix:** Put them and the `audit.json` regeneration in commit 1 (no data file change). Add the audit run to commit-1 verification.

### 3. S3 ship-or-cut is still open in the body - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness`
* **Affected Scope:** lines 560, 64, 408-412
* **Discrepancy:** Section 13 asks the owner whether S3 ships its data change; S3 is written as final.
* **Fix:** State a default and a gate, e.g. "default: ship; owner confirms before commit 2".

### 4. S4 `--score` lacks population sizes - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness`
* **Affected Scope:** lines 234, 272-275, 290
* **Discrepancy:** `rate = sum(N_s * rate_s) / sum(N_s)` needs `N` per stratum. The sample header `{ v, seed, n, built, git, rows }` has none. Recomputing from current data contradicts "valid for one data revision" and leaves `--present` weights undefined. Duplicate `outlineId` handling is unstated (test 2 "no duplicate id").
* **Fix:** Add `pop: { core, ring }` to the header. For `--present`, state the weight rule (keep stored `N_s`, or scale by share of present ids). State duplicate-id handling.

### 5. S4 stratified design makes the pooled test and quoted intervals wrong - Severity: Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** lines 239, 272-273, 281, tests 4 and 6
* **Discrepancy:** Allocation is 125/125 but weights are 0.808 ring (66 480) and 0.192 core (15 839). One ring error moves the pooled rate about 0.65 points; 3 ring errors give 1.94 % (pass), 4 give 2.6 % (fail). Effective n is about 125-150. Line 281 ("0 errors in 250: upper 1.5 %", "5 in 250: [0.9, 4.6]") holds only for simple random sampling. The stratified 0-error bound is about 3 %.
* **Fix:** Either allocate proportionally (about 202 ring / 48 core) or draw a simple random sample of 250, or keep equal allocation and use a stratified interval (`sum W_s^2 p_s(1-p_s)/n_s`, or Wilson on effective n). Correct line 281. State how many ring errors flip pass to fail.

### 6. S4 labelling misses shared false negatives - Severity: Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** lines 263-266, risk row 550
* **Discrepancy:** Both passes use one model family. The owner reads only disagreements and `false` rows. A crown, shadow or paving that both call `building` is never seen, so the rate is biased low against a 5-in-250 target.
* **Fix:** Add an owner spot-check of a seeded subset (about 40) of agreed-`building` rows, or the owner reads every agreed `building` row under 150 m2. Report the miss rate and a corrected worst bound.

### 7. S2 enforce check 6 and its Done line are vacuous - Severity: Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** lines 478, 528
* **Discrepancy:** Expected overlap of the baseline sample with the 28 flagged outlines is about 250 x 28 / 82 319 = 0.09 rows. `--present` returns almost surely the same rows and rate. The claim "this has power two fresh samples would lack" is false.
* **Fix:** Call it a sanity check only. Take the effect from the crown census (removed `false` and `building` rows, pooled-rate delta with population N), or drop the Done condition.

## Nits

* **EGM.md stale (codebase-details Major-rated, downgraded: docs only; readiness raised it as a Nit):** `scripts/EGM.md` line 126 (whole-id `osm_ids` drop) turns false after S3. Lines 67/68 (CLI args) and 127 (invariants) miss `--from-land`, `--crown`, `--crown-report`, `ms-exclude-add.mjs`, `ms-label-sample.mjs`, the stale-entry throw, `placeViolations`. Line 12 ("only four files export symbols") is already stale. Add EGM.md to the S1, S2, S3, S4 Files tables. Reword S1 line 94 "the two new modules" to `ms-gates.mjs` (S1) and `ms-label-lib.mjs` (S4).
* Lines 111, 118, 136-140: `isExcluded` returns boolean but `--why` prints `report #N`; candidates bullet `.filter(P => !isExcluded(P))` cannot count or print and passes `P` where the helper takes `ll`. Return the entry or `null`; use a loop.
* Lines 140-141: `placeViolations` throw sits after the core file (line 842) and earlier tiles (line 858) are written, so "nothing written" is false. Compute all orders before any write. `ringOrder` fields `tiles`, `moved`, `gone`, `maxMovedTile` are undefined.
* Line 91: name which `keyOf` goes (the one in `build()` around line 594; `makeIndex` around line 249 stays).
* Lines 326 vs 332/409: Forum ring centre -8.42463 vs -8.42465. State which centroid prints it.
* Lines 366, 409: `counts.reincluded` has no home in `fetch-buildings.mjs` (no `counts` object). Name the counter and summary string.
* Line 356: `--from-land` cache is `{ elements }` (may carry `osm_base`); read with `readReply`. Tile queries took only `relation[type=multipolygon]`; add that filter or state the replay showed no difference.
* Line 350: `classifyGap` grid edge convention (closed or half-open; MS build uses `>= n`).
* Lines 151-152, 156: idempotence table says core 15 902 vs baseline 15 903 while line 156 says the twin may appear. State whether the twin is core or ring, drawn or not.
* Line 191: `git status --short data/` is non-empty while `data/overrides/` is untracked.
* Line 143: entries on remainder pieces go stale with `--no-remainder` and fail the build. Note it.
* Line 123: `placeViolations` with duplicate keys can give false violations. Compare key multiplicity.
* Lines 257, 263: `loading="lazy"` with agent screenshots has no readiness gate. Drop lazy or wait for `img.complete && naturalWidth>0`; abort above a `noimage` threshold.
* Line 240: merge and seed-shuffle the two stratum draws, else `n` reveals the stratum.
* Lines 232, 234, 298: exclude `index.json` from the tile scan. The stored HEAD `git` sha makes the rerun diff differ after any commit.
* Line 266: say how owner-review rows are listed (e.g. a diff list printed by `--score`).
* Line 456: `shapeMetrics` A must be `Math.abs(ringArea)`. Line 436: `ISO = 0` only when a vertex lies inside the other outline; edge-crossing outlines with no inside vertex give a positive distance.
* Line 244 vs Files table: S4 output directory conflicts with "paths come from `dataPath`". Test 12 needs `x`, `y` for the 5 far new records.
* Line 314: the audit makes one row per outer member way (audit-osm.mjs 209), not per joined ring; open split outer rings give bogus partial rows classed `real`. Reword.
* Line 18 Decision 5: `.github` has no issue template; say "issue titled `[looks-wrong] lat, lon`" (`api/_report-core.js` line 103).
* Line 87: `data/overrides/buildings-exclude.json` is authored input (like `buildings-traced.json`), so the AGENTS.md no-hand-edit rule does not apply. Say so.
* S3 per-ring rule also changes `fetch-buildings.mjs` for other hosted cities (`data/<id>/`); state the effect. Also state whether `ms-gates.mjs`, label scripts and `data/overrides/` sync to the guimaraes and porto forks via `sync-engine.sh`, and that S3 numbers are Braga-only.
* Line 140: "after the traced outlines are in" means after `for (const P of traced) kept.push(P)` (line 793). Cite it.
* Line 512: `check-coverage.mjs` only prints and writes gap cells; "cells that went non-empty to empty" needs a manual `--write` before/after diff.
* Line 88: `ms-gates.mjs` "no I/O" - its `geo-lib.mjs` and `city-lib.mjs` imports read `cities/<id>.json` and `argv` at load.
* Line 34: "breaks the owner's earlier request" has no link; link it or rewrite as a concrete trade-off.

## Round 3 resolution log (spec Rev. 3.1, accepted)

| # | Finding | Resolution |
| --- | --- | --- |
| 1 | `stableSeeds` contract | Signature `stableSeeds(prevDoc, recs, pOf = r => r.b.p) -> recs` sorted by seed, `rec.sd` set; `const all` becomes `let all`; test record shape stated (S3). |
| 2 | S3 audit change has no commit | `classifyGap`, `idShapes`, audit edits, tests S3-1/S3-2/S3-3..6 and the `audit.json` regeneration go into S3 commit 1; commit-1 verification runs the audit. |
| 3 | S3 ship-or-cut open | S3 ships (owner said go); no extra gate; Section 13 updated. |
| 4 | S4 population sizes | `pop: { core, ring }` in the sample header; `--present` weight rule `N_s * present_s / n_s`; duplicate `outlineId` counts once, first in file order. |
| 5 | Stratified design | Proportional allocation 48 core / 202 ring; sample is self-weighting; Wilson intervals valid; quoted numbers fixed (per stratum 0/48 upper 7.4 %, 0/202 upper 1.9 %); strata merged and shuffled; tests 2 and 6 updated. |
| 6 | Shared false negatives | Third pass by a fresh agent re-reads every agreed `building` under 150 m2 (`labels3.json`); no owner step; disagreements join the owner list. |
| 7 | S2 check 6 vacuous | Reworded as a sanity check; effect comes from the crown census; Done condition replaced. |

Nits fixed: EGM.md in all four Files tables; `isExcluded` returns `entry | null` and the candidate filter is a loop; compute all orders and run `placeViolations` before any write; `ringOrder` fields defined; `keyOf` named; Forum centre value (one value, prints from `centroid`); `reincluded` counter home and summary line; `--from-land` filters; `placeViolations` key multiplicity; `--no-remainder` stale note; lazy-load readiness gate; stratum shuffle; `index.json` skipped; `git status` note for untracked `data/overrides/`; `data/overrides` authored-input note; `ms-gates.mjs` import I/O note; other-city and fork effect of S3; line cite for the traced block.

Nits left as written (cosmetic or covered by tests at build time): `classifyGap` grid edge (build uses the same closed box as `fetch-buildings.mjs` BBOX rule), `shapeMetrics` abs area and `ISO = 0` wording (S2, not built now), S4 output directory wording, audit one-row-per-way wording, Decision 5 issue-title wording, `check-coverage` manual diff, line 34 trade-off wording.
