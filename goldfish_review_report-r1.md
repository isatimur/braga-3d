# Goldfish Review Report (round 1)

**Target:** `docs/specs/osm-buildings-v1.md` (full file)

Reviewer tags: D = `egm-design`, I = `egm-implementation-readiness`, C = `egm-codebase-details`.

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-design` (feature-spec-standard) | completed |
| `egm-implementation-readiness` (implementation-readiness-standard) | completed |
| `egm-codebase-details` | completed |

Notes on coverage. D and I did not open the repo code, so they did not check code claims. C checked the code but not the OSM cache, so it could not check the S3 class counts against the cache. Owner decisions and the two default answers were not re-opened.

Severity count: 5 Blocker, 18 Major, 14 Nit (after deduplication).

## Blockers

### B1. Precedence claim is wrong - Blocker
* **Lens:** C
* **Lines:** 23 (also affects S1 safety check 4 and the S2 `ISO` neighbour set)
* **Issue:** The spec says "Precedence is landmark, traced, OSM, MS". `scripts/fetch-ms-buildings.mjs` lines 614-616 and 634-638 drop a traced outline that overlaps OSM or a landmark.
* **Fix:** Write "landmark and OSM > traced > MS". Re-check every rule that relies on the order.

### B2. Landmark cause in the S3 audit is a false premise - Blocker
* **Lens:** C
* **Lines:** 201, 208
* **Issue:** The spec says the audit does not count landmark outlines as drawn. `scripts/audit-osm.mjs` lines 135-144 add every landmark outline and part to `drawn`, and `drawnIdx` (line 200) uses all of it. Forum Braga (`data/footprints.json` line 15512) has an outline and parts, so that is not why it is a gap. The same holds for Termas Romanas and `bom-jesus`.
* **Fix:** State the cause as unknown. Add an investigation step first (likely: the outline covers under 50 % of the relation ring, or the multipolygon is matched per member). Do not "fix the audit" on this premise.

### B3. `applyExclusions` contract is undefined - Blocker
* **Lens:** I
* **Lines:** 53, 62-77, 91-94
* **Issue:** No signature or return shape. Tests expect `stale`, `osmHit`, `duplicate`. `marks` is never defined. The in-memory "dropped by a gate" list has no owner, no element shape, and no way to tell a gated outline from a moved one. The outline shape `P` and `P.xy` (frame, units) is not given.
* **Fix:** Give the exact signature and return shape, for example `applyExclusions(kept, entries, {osm, landmarks, dropped}) -> {kept, excluded, stale[{i, report, centroid, reason}], osmHit, duplicate}`. Define `marks` or drop it. Name the loops that push to `dropped` and its element shape. See also M12 (C: which drops the list covers).

### B4. Matching frame and ring I/O are undefined - Blocker
* **Lens:** I
* **Lines:** 56, 70-72
* **Issue:** Entries store `[lat, lon]` at 5 decimals (about 1 m). The match runs on IoU >= 0.8 and 2 m centroid distance. The spec does not name the lat/lon to metres projection or its origin. It does not say the data files are already 5-decimal. It does not define "contains the point", the tile file schema `ms-exclude-add.mjs` reads, or how it finds traced and OSM/landmark records (other files).
* **Fix:** Name the projection function and origin used on both sides. State that the copy is lossless. Define point-in-polygon with a boundary rule. List all input files for `ms-exclude-add.mjs`. Add a real-data round-trip test.

### B5. Crown gate thresholds are chosen at run time by an under-specified rule - Blocker
* **Lens:** I, D (findings 6, 7), C (item 6)
* **Lines:** 265-299, 367, 375
* **Issue:**
  * The grid (C, R, N) is left to the implementer, and the enforce constants are not in the plan.
  * "Lowest `id` hash" names no hash. "Stratified over districts" gives no allocation. "Loosest set" has no total order on a 3-axis grid.
  * Labels come from the starting set only (C 0.85, R 0.88, N 20). The hit rate of the other 35 sets is unmeasured, so "loosest set with rate >= 0.95" cannot be computed. Searching 36 sets on the same 40 labels also overfits.
  * With 40 labels, 0 losses gives a Wilson lower bound of about 91 %. A 0.95 hit rate cannot be shown. Two losses give about 83 %.
  * Three thresholds overlap (0.95 choose, 0.90 refuse, 5 % real sheds). The owner default is "report-only if real sheds are removed more than 5 % of the time". Step 3 says "enforce the strictest set" when no set reaches 0.95, which contradicts it.
* **Fix:**
  * Define a total order (for example by candidate count) and name the hash (for example FNV-1a of `id`).
  * Give a per-stratum allocation.
  * Label the loosest set in the grid (a superset) so every other set is a subset scored on the same labels. Or enforce only the starting set.
  * Use at least 100 labels, or require the lower Wilson bound >= 0.9. Say `unclear` is excluded from the ratio.
  * Use one rule: if the loss rate of the chosen set exceeds 5 %, ship report-only. Delete the 0.90 branch. Record the decision in a committed file (for example `crown-decision.json`).
  * Fix the grid text conflict (M8 below).

## Major

### M1. No Alternatives section - Major
* **Lens:** D
* **Lines:** whole document (feature-spec-standard, Alternatives Rule); 18, 25
* **Issue:** Only the chosen path is recorded. No rejected designs and no trade-offs.
* **Fix:** Add "Alternatives considered" with 3 to 4 options, each rejected on a concrete trade-off. Candidates: ring-match vs point or ID key; shape and isolation gate vs raster/NDVI test; tiered confidence vs hard drop; OSM-only ring. State owner decisions as constraints.

### M2. No Problem Statement or Non-Goals section - Major
* **Lens:** D
* **Lines:** 1-18
* **Issue:** Motivation (the issue 3 octagon, the believed false-outline count) is missing for a cold reader. Non-goals are one "Out of scope" line.
* **Fix:** Add 3 to 5 sentences of problem and evidence, and a short Non-Goals list with reasons.

### M3. No consolidated Risks and Mitigations section - Major
* **Lens:** D
* **Lines:** 27, 75, open question 1, 158
* **Issue:** Risks are scattered or missing:
  * (a) The exclusion list is public in `dist/`; "short and neutral" reasons are not enforced.
  * (b) Entries are fragile; an MS refresh makes them stale and the hard fail blocks the pipeline.
  * (c) A clean-checkout build cannot reproduce data from a gitignored 125 MB cache.
  * (d) The crown gate may remove real sheds.
  * (e) DGT imagery is from 2021, so new buildings go `unclear` and bias the rate.
* **Fix:** Add a Risks table (failure mode, impact, mitigation). Consider a warning in CI and a failure only on the explicit build for stale entries. Fold in the symlink default for the cache.

### M4. Labelling is weakly audited and depends on live WMS - Major
* **Lens:** D
* **Lines:** 154-160
* **Issue:** Ground truth is an LLM agent reading screenshots. The second pass checks only `false`, `unclear` and 25 random `building` rows, so missed false outlines labelled `building` are barely audited and the measured rate is biased low. There is no throttle, retry or offline fallback for 250 live image requests.
* **Fix:** Audit a larger or full `building` subset, or double-label all 250. Report agent-to-owner agreement. Add throttling, a retry plan, and a rule that blank panels are not labelled.

### M5. Statistics undercut the 2 % target as written - Major
* **Lens:** D, I (N1, M8)
* **Lines:** 8, 165-170, 296, 374
* **Issue:**
  * The pass rule (<= 2 % pooled, <= 3 % per stratum, 125 per stratum) is noisy. 3 of 125 is 2.4 %.
  * `unclear` is excluded from the denominator and may hide the important cases.
  * The "must not rise" check compares two noisy estimates and has no power.
  * "Pooled Wilson interval" and the pooled formula are undefined. Pooling weights use file counts that include core `dgt` records.
  * Goal says 2 %, rule says 3 % per stratum.
* **Fix:** Say the target is measured, not verified. Report the worst case with `unclear` counted as false. Replace "must not rise" with a paired comparison on the same outlines (reuse the baseline sample ids still present). Name the pooled method (sum of N_s p_s / sum N_s, and the interval method). Subtract traced core records from weights. State the per-stratum rule in section 1 or drop it.

### M6. Seed-stability claim is stronger than its proof - Major
* **Lens:** D, C (item 5)
* **Lines:** 24-25, 91-92, 307, 341
* **Issue:** "At most one facade re-rolls per removed record" is tested only on synthetic 1,000-record lists. Combined removals (exclusions, crown, new MS records) are not tested. `moved <= gone` is a manual check. Per-tile `stableOrder` results are not recorded today (only `c.coreOrder`, lines 829, 858), and line 307 does not list that change.
* **Fix:** Add a test that replays real before and after lists. Make `moved <= gone` a build-time assertion. Add the per-tile reporting to the S2 change list.

### M7. S3 counts do not reconcile - Major
* **Lens:** D (C found the 88 sum correct but unchecked against the cache)
* **Lines:** 197-208, 228, 377
* **Issue:** Rows and ids are mixed ("4 rows (3 ids)"). Line 203 gives 37 ids, line 377 says "all 40 roofs" plus 4 with `layer` tags. Test 2 ("byClass sums to the old 88") needs 28 gaps that `audit.json` (60 largest) cannot supply.
* **Fix:** One table counted by id. State that the 28 come only from a cache re-run. Quote the real final class counts in the S3 Done criteria.

### M8. Crown threshold table and grid disagree - Major
* **Lens:** C
* **Lines:** 275 vs 289
* **Issue:** N is {10, 15, 20, 30, 40} in one place and {10, 20, 30, 40} in the other.
* **Fix:** Align them (the grid size 3 x 3 x 4 = 36 implies four N values).

### M9. Exclusion match rule has a refresh and OSM-edit hole - Major
* **Lens:** D, C (item 7)
* **Lines:** 68-77, 85
* **Issue:**
  * A later OSM edit that covers an excluded MS outline turns into a build failure (line 74), although the outline would now be removed by the overlap rule anyway. Match-two-outlines and split cases are unhandled.
  * Test 2 is impossible with a small fixture: a 10 m square shifted 1.9 m has IoU about 0.68 and fails IoU. IoU is the binding rule below about 17 m width.
* **Fix:** If the MS outline is already gone by the overlap rule, treat the entry as stale and droppable, and fail only when it is still kept. Add a test. Use a fixture of 20 m or more for the "1.9 m passes" case and say IoU binds for small outlines.

### M10. Sample row ids are not stable identity - Major
* **Lens:** D, C (item 11)
* **Lines:** 134, 142
* **Issue:** Row ids use the facade-seed index, and `stableOrder` rule 4 moves records. Ids stay valid only for an unchanged build, so `labels.json` can stop mapping to outlines after exclusion or crown enforcement.
* **Fix:** Key labels by the stored ring (or quantised centroid). Mark the sample file as valid for one data revision.

### M11. Ring records cannot be told apart as traced vs MS - Major
* **Lens:** C
* **Lines:** 56, 131, 167, test 2
* **Issue:** The spec says ring records are `k: "ms"` and traced are `dgt`. Tile records have no `k`. `fetch-ms-buildings.mjs` line 861 writes `kinds.b = ['ms']`, so traced and MS look alike in the ring. The sample population, test 2 and `ms-exclude-add.mjs` all need this.
* **Fix:** Look up traced membership in `data/buildings-traced.json` by key.

### M12. `applyCrown` and `applyExclusions` cannot be imported from the build script - Major
* **Lens:** C, I (M2)
* **Lines:** 305, 319, 55, 279
* **Issue:** `fetch-ms-buildings.mjs` runs `fetchAll()` and `build()` at top level (lines 901-902), reads `process.argv`, and exits on `--dry-run`. Test 8 assumes an exported `applyCrown`. Insertion points are prose only. It is unclear which spatial index `ISO` uses and whether traced outlines are indexed by then. `--crown` parsing, `--why` and the `counts.crownShadow` / `counts.crown` shape are not defined. The dropped list needs to say which drop sites it covers (`clipStreet`, `inCorridor`, `centreBlob`, `onGround`, `dups`, `tracedDup`).
* **Fix:** Put both functions in `ms-gates.mjs` and say so. Give exact edit locations, the index used, CLI behaviour (invalid value exits 1) and the counts shape.

### M13. Landmark exclusion rules are described incorrectly - Major
* **Lens:** C
* **Lines:** 201, 214
* **Issue:** `fetch-buildings.mjs` lines 53-60 and 208-218 exclude every id in any landmark `osm_ids` (flag or not), and exclude by centroid-in-outline only for `exclude_outline` landmarks. The audit rule at 214 would miss the first group and `excludeOutlines`.
* **Fix:** Copy both rules exactly.

### M14. Crown shape metrics are under-defined - Major
* **Lens:** I
* **Lines:** 258-263
* **Issue:** Which simplifier makes the "1 m simplified ring"; does `P.xy` carry it; is the closing vertex counted (affects `V >= 6`, test 1 "V 8"); how holes and multi-ring outlines are treated; `ISO` for overlap or containment; which OSM and landmark files form the neighbour set; whether cross-tile neighbours count. `ISO` also protects ring sheds near sparse OSM coverage, so the hit rate may differ by stratum.
* **Fix:** Name the simplifier and vertex convention (no closing duplicate). Use outer ring only. Add `ISO = 0` for overlap or containment. Name the neighbour set. Report the hit rate per stratum (core, ring) and enforce per stratum if they differ.

### M15. S4 sample and sheet details are incomplete - Major
* **Lens:** I
* **Lines:** 129-142, 296
* **Issue:** Unknown derivation of `lat/lon/area_m2/h` from the tile schema; `ring` format; PRNG algorithm and input order; shuffle seed; what `--city braga` selects; `--from` input shape. The `--from` mode and the fresh post-enforce 250 would overwrite baseline `sample.json` and `labels.json`.
* **Fix:** Define each field. Use distinct output names or dirs (for example `sample-crown.json`) for later runs.

### M16. DGT fetch: who loads the images and the pixel mapping - Major
* **Lens:** I, C (item 10)
* **Lines:** 145-152
* **Issue:** The sentence "send the `USER_AGENT` from the script" has no effect when the browser loads images. The lat/lon to pixel mapping is not given, and the +-30 m window needs a `cos(lat)` factor for longitude. Failure and rate-limit behaviour is missing.
* **Fix:** Say the browser loads the images and drop the User-Agent sentence (or have the script download to a gitignored cache). Give the formulae. Add a retry rule.

### M17. Labelling schema and resolution are undefined - Major
* **Lens:** I
* **Lines:** 154-170
* **Issue:** No `labels.json` schema; no join and validation rules for `score`; no place to store pass-2 labels or the final owner label.
* **Fix:** Give the schema (`{n, label, kind, note}`), a pass-2 file, and the resolution rule.

### M18. S3 audit details and the fix change set are open - Major
* **Lens:** I
* **Lines:** 200-221
* **Issue:** "Half covered" has no measure. `reason` has no enum. `byClass` key names are inconsistent across line 199, 215 and 221. It is unclear whether outside-grid ids count in the class sum. The cause fix in `fetch-buildings.mjs` is conditional on an investigation, so the file list cannot be given. The "never draw under 4 m²" rule is unclear next to the 10 m² core ids.
* **Fix:** Give the exact `byClass` keys. Make the investigation a first step with a stated output, then a cause to change table. Define the coverage measure. Name input files and the id format for `schools.json` roofs.

### M19. File boundaries and PR allowlists are ambiguous - Major
* **Lens:** I, C (item 15)
* **Lines:** 3, 41, 43-56, 112-114, 216, 301-309, 362
* **Issue:** Several choices are left open ("`README.md` or `AGENTS.md`", "`audit-osm.test.mjs` or `osm-measure.test.mjs`", "README or script header"). `feature_list.json`, `claude-progress.md` and the `crown-shadow.json` evidence file are missing from the lists. `package.json` already runs `node --test scripts/*.test.mjs` (C verified), so new test files are picked up.
* **Fix:** Pick one file in each case. Give one table per stage with Create/Modify/Delete rows.

### M20. Gate order versus remainder pass is untested - Major
* **Lens:** D (item 13, rated Nit by D; raised to Major here because it can change seed stability)
* **Lines:** 279
* **Issue:** An outline that lost a duplicate test against a crown later survives when the crown is dropped. The remainder-pass interaction is not tested.
* **Fix:** Add a test with an MS outline that overlapped a dropped crown.

## Nits

* **N1** (D, C): Lines 98-99, 326: `git diff --stat` shows nothing for untracked or ignored files. Use `git diff --exit-code` plus `git status`, and compare against a baseline rebuild on main. Say the build has no timestamp field. Replace open question 1 with the decision and add the exact command `ln -s /Users/timur_isachenko/Dev/braga-3d/data/.cache data/.cache`.
* **N2** (I): Line 106: say how to pick a real MS outline for the manual proof (use `ms-exclude-add.mjs` on a given lat/lon) and add an OSM-hit step with an exit-code check.
* **N3** (I): Lines 103, 237, 338: read budgets 329 and 191 from `perf/budgets.json` instead of hard-coding them. (C confirmed they match today.)
* **N4** (I): Lines 54, 112: add the one-line doc file to the files table. Name the `moved` return field of `stableOrder` and the test helper signature.
* **N5** (C): Lines 20, 24: the street cut (`clipStreet`, lines 661-688) is not in the spec. Name the `counts` fields `streetCut`, `streetPieces`, `streetGone`, `roadCorridor`, `centreBlob`, `dupTraced`, `tracedDup`, `tracedOnGround`, `remainder*` for the per-reason diff.
* **N6** (C): Line 215: the 4 m² floor is in `fetch-tiles.mjs` (line 636). `fetch-buildings.mjs` uses `SMALL_M2` 25 m² beyond 2 km (line 18, size budget lines 548-551). Say both.
* **N7** (C): Line 75: an OSM refresh that absorbs an MS outline breaks the build until the entry is deleted. Say this is intended.
* **N8** (D): Line 56: "under 60 lines" for `ms-exclude-add.mjs` is a constraint with no reason. Drop it or justify it.
* **N9** (D): Line 3: the input brief is "not in git". Summarise its conclusions or link it.
* **N10** (D): Lines 3, 369: the third decision "grow the tile grid" is listed for the owner but has no section.
* **N11** (D): Lines 152, 188, 343-347: state DGT terms for bulk GetMap use. PR screenshots and the evidence dir republish imagery, so add the attribution line and fix "we publish no imagery".
* **N12** (D): Lines 24-25, 74: the "no tombstone needed" note gives no trade-off reason (covered by M1).
* **N13** (I, C): Mark each row of the S2 and S3 file tables as Create or Modify (C item 15, I M1).
* **N14** (C): Section 8 per-reason count diff relies on N5 names. Keep the two in step.

## Verified correct by `egm-codebase-details`

S1 gate order, `OVERLAP` 0.15 and `onGround` limits (200 m² open ground, 150 m² footway); `stableOrder` rule 4; facade seed `J.seed + i` (core seed 0x4d5300, per-tile seeds); `copy-runtime-data` ships all of `data/`; budgets 329 and 191; `check-walk --budget only` exists; `package.json` test glob; `USER_AGENT`, `Ortos2021-RGB` and the WMS URL shape match `trace-buildings.mjs`; Wilson interval numbers; ring `[lat, lon]` at 5 decimals matches `P.ll`.

---

# Resolution log (EGM resolver, Rev. 2)

Spec: `docs/specs/osm-buildings-v1.md` Rev. 2. Rule used: cut scope before adding machinery. Every "fixed" names the spec section. Evidence for B2 came from running `scripts/audit-osm.mjs` on the cache (symlink) and from throw-away replays of the cache and the shipped data.

## Blockers

| Id | Result | Resolution |
| --- | --- | --- |
| B1 | Fixed | Section 5: landmark and OSM win over traced (`tracedDup`); traced wins over MS. The ISO neighbour set (S2) includes traced. The exclusion list sees only `kept` (MS, traced), so it cannot touch OSM. |
| B2 | Fixed | The premise was false. The audit counts landmark outlines and parts. Real cause, S3: `fetch-buildings.mjs` drops a whole element when its id is in a landmark `osm_ids`, but the landmark outline and parts cover only some rings. Forum member way 159213380 (1 938 m²) and Termas member way 819854794 (77 m²) are real gaps; fix = ring-level id exclusion. Casa dos Capelães (270 m²) is a different cause: `bom-jesus` part 51 draws the 2026-09 shape (67 m²); the 2026-11 OSM way is bigger. No code fix; named in Non-goals and Risks. |
| B3 | Fixed | S1 "Shapes": exact signatures and return shapes for `applyExclusions`, `checkExclusions`, `outlineKey`, `outlineId`, `normRing`, `tracedKeys`, `decodeTile`. `marks` and the dropped list are gone (see M9). |
| B4 | Fixed | The match is now exact key equality (`outlineKey`), so no projection or IoU is needed to match. The copy is lossless (5 decimals, `q5`). Point-in-polygon for `ms-exclude-add.mjs` is `inPoly` of `open-space.mjs`; its input files are listed; test 8 is a real-data round trip. `toXY`/`toLL` are named where a projection is used (S2, S4). |
| B5 | Fixed | S2: one fixed rule, numbers in one table (`CROWN`). No grid. Label every flagged outline (28 today, at most 60). One threshold: real-shed rate (`building + unclear`) / labelled <= 5 % enforces, else report-only. Decision committed in `crown-decision.json`. Hash is `outlineId` (sha1). |

## Majors

| Id | Result | Resolution |
| --- | --- | --- |
| M1 | Fixed | Section 4, Alternatives table (OSM-only, constants, Overture, LiDAR/geoportal, tiers, match keys, tombstone). |
| M2 | Fixed | Section 1 Problem; Section 3 Non-goals with reasons. |
| M3 | Fixed | Section 12 Risks table. Stale entry stays a hard failure on purpose; no CI or `verify` step runs the MS build, so nothing else is blocked. Cache symlink command in Section 6. |
| M4 | Fixed | S4 "Labelling": a second reader labels all 250 cards, the owner reads every disagreement and every `false`; blank panel = `unclear/noimage`; lazy load and two retries. Agreement is printed. |
| M5 | Fixed | Target is a point estimate; the interval and `worst` (unclear counted as false) are printed. Pooled method named (`sum N_s rate_s / sum N_s`, Wilson on sum of n). Weights exclude traced. Per-stratum rule dropped (reported, not gated). "Must not rise" replaced by `--score --present` on the same ids. `unclear` always printed. |
| M6 | Fixed | S1: `moved <= gone` assertion in the build for the core and each tile, `c.ringOrder`, a real-data replay test (11), tests 9 and 10. |
| M7 | Fixed | S3: one table counted by id (86 ids, 88 rows because the cache holds two elements twice). Final class counts stated, before and after. |
| M8 | Fixed | Grid deleted; one rule, one table. |
| M9 | Contested in part | The IoU and centroid rule is gone, so the 1.9 m / IoU 0.68 test problem is gone. Exact key match. A later OSM edit that makes the MS outline a duplicate turns the entry stale and fails the build until a person deletes it. That is intended (N7). Failing only when the outline is still kept would need a list of gate-dropped outlines (the B3 machinery); the build is manual, so the cost of one deletion is lower than that code. |
| M10 | Fixed | Ids are `outlineId` (sha1 of the quantised ring, 12 hex). `sample.json` records the seed, the date and the git sha. |
| M11 | Fixed | A ring record is traced when its `outlineKey` is in `tracedKeys(data/buildings-traced.json)`. Core records have `k`. |
| M12 | Fixed | Both gates live in `ms-gates.mjs` (pure). Insertion points, indexes (`osmIdx`, `markIdx`, `tracedIdx`), CLI (`--crown`, invalid exits 1, `--crown-report`) and `counts` fields are given. Exclusion needs no dropped list. |
| M13 | Fixed | Section 5 copies both rules (whole-id exclusion for every landmark `osm_ids`; centroid-in-outline for `exclude_outline`). S3 changes only the first. |
| M14 | Fixed | S2: `P.ll` after the build's 1 m `simplifyRing`, open ring, outer ring only (MS has no holes), `V = ll.length`, `ISO = 0` on overlap or containment, neighbour set named, cross-tile counts. Per-stratum hit rate: the decision file reports it; no per-stratum enforcement (28 outlines). |
| M15 | Fixed | S4: every field defined, PRNG and draw order, `--city`, `--from` shape, `--tag` so baseline files are never overwritten. |
| M16 | Fixed | The browser loads the images; the User-Agent sentence is gone. Pixel formulas use `M_LAT`/`M_LON`. Retry rule given. |
| M17 | Fixed | `labels.json`, `labels2.json`, `resolved.json` shapes and the resolution rule; `--score` validation list. |
| M18 | Fixed | S3: exact `byClass` keys, `classifyGap` order and inputs, coverage measure is the audit's half-area test. The investigation is done, so the change set is a table. Outside-grid ids are a class in the sum. |
| M19 | Fixed | One file per case; one Create/Modify table per stage, including `claude-progress.md`, `feature_list.json`, evidence files. |
| M20 | Contested | A flagged crown that drops never enters `msIdx`, so it blocks nothing. That is structural, not a case for a unit test. The enforce PR shows `dupMs` and `dupOsm` before and after. |

## Nits

| Id | Result | Resolution |
| --- | --- | --- |
| N1 | Fixed | `git diff --exit-code` plus `git status --short data/`; a rebuild of main is byte-identical (run 2026-12-01); no timestamp in the build. Open question 1 became a decision with the exact `ln -s` command. |
| N2 | Fixed | S1 manual proof: one-liner for a point, an OSM-refusal step. |
| N3 | Fixed | Limits come from `perf/budgets.json`; no numbers in the spec. |
| N4 | Fixed | README row in S1; `moved` named in the stable-order tests and the helper `mk(n)` is given. |
| N5 | Fixed | The `counts` field names are listed in Section 5. |
| N6 | Fixed | S3 names both floors: 4 m² in `fetch-tiles.mjs`, 25 m² `SMALL_M2` only above 8 MB (the core file is 2.3 MB, so it never applies). |
| N7 | Fixed | Stated as intended in S1. |
| N8 | Fixed | The "under 60 lines" limit is gone. |
| N9 | Fixed | Sections 1 to 4 carry the brief's conclusions. |
| N10 | Fixed | Growing the tile grid is a Non-goal; the 13 outside-grid ids are a class. |
| N11 | Fixed | DGT line for screenshots; the sheet and the evidence folder hold no imagery. |
| N12 | Fixed | Tombstone trade-off is a row in Alternatives. |
| N13 | Fixed | Every file table has an Action column. |
| N14 | Fixed | The `counts` names are shared by Section 5 and Section 11. |

## Left open

- Casa dos Capelães (270 m² in OSM of 2026-11, 67 m² in the landmark part): needs a refresh of the build cache and `footprints.json`. Owner call.
- The crown rule flags only 28 of 82 319 outlines. S2 cannot move the 2 % target by itself. Whether it is worth a PR is the owner's call.
- The baseline false rate is unknown until S4 runs. If it is above 2 %, the next stage needs a new spec.
