# Goldfish Review Report (Round 2)

**Target:** `/Users/timur_isachenko/Dev/braga-3d-wt-msgates/docs/specs/osm-buildings-v1.md` (Rev. 2, full file)

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-design` | completed (persona file `egm-design.md` absent; used `design_critic.md` and feature-spec-standard) |
| `egm-implementation-readiness` | completed |
| `egm-codebase-details` | completed |

Result: 0 Blockers, 5 Majors (after deduplication), several Nits. Settled items from round 1 were not re-opened.

## Prioritized Findings (Blockers -> Major -> Nits)

### M1. Exclusion is not idempotent across rebuilds - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-design` (both found it independently)
* **Affected Scope:** S1, lines 121-127, 137, 167-171, 177; Section 5 line 52. Code: `fetch-ms-buildings.mjs` ~594-606, 694-695, 729, 753.
* **Discrepancy Description:** `applyExclusions` runs after the main loop. The excluded outline still enters `msIdx`, so it still suppresses neighbours as `dupMs` and still blocks in the remainder pass. The `cand.sort` puts `written` outlines first. After build 1 the excluded ring is no longer in the output files, so in build 2 it loses `was` priority. A larger or overlapping twin (15 % or more) then sorts ahead, survives, and the excluded ring becomes a `dupMs`. The entry goes stale and the build hard-fails, or the twin appears (the false outline again). Output differs between build 1 and build 2. The manual proof rebuilds only once and cannot catch this. The "no diff on rebuild" guarantee holds only for an empty list. The crown gate (line 384) avoids the blocking behaviour, so S1 is also inconsistent with it.
* **Rationale & Recommendation:** Pick one behaviour and state it.
  * Option A (minimal, post-hoc design kept): add the exclusion entry keys (`outlineKey(e.ring)`) to `written`, so sort order is unchanged between builds. Say that the excluded outline still takes part in duplicate tests. Add a manual-proof step: rebuild twice, `git diff` empty and `counts` lines equal (including `excluded`). Add a unit test where `written` contains the entry keys.
  * Option B: filter excluded keys out of `cand`, remainder pieces and `traced` before any duplicate test, and count them as `written`. State that neighbours may reappear and the PR lists them via `dupMs` before and after.
  * Also state that remainder and street-cut pieces are valid exclusion targets (shipped rings come from them).

### M2. `--score` and `crown-decision.json` undefined for a `--from` sample - Severity: Major
* **Reviewer Lens:** `egm-implementation-readiness`
* **Affected Scope:** S4 lines 235-242; S2 lines 391-393.
* **Discrepancy Description:** The `--score` formulas need a stratum population `N_s` and a random draw. A `--tag crown` sample is a census (7 core and 21 ring flags). Pooled rate and Wilson interval are meaningless for it, and the spec does not say what is printed or where `N_s` comes from. Nothing says who writes `crown-decision.json`; `realShedRate = (building + unclear) / labelled` differs from `rate`, and `labelled`, `perStratum`, `date` have no source. The glob "`sample*.json`, `labels*.json`" (line 235) read literally matches every tag.
* **Rationale & Recommendation:** For a `--from` tag, `--score` prints only counts, per-stratum counts and agreement, with no pooled or Wilson block. State that `--score --tag crown` writes `crown-decision.json` using the stated formula, with `decision` computed from the 5 % rule and the owner still reading the list before enforcing. Replace the glob with exactly `sample[-tag].json` and `labels[-tag].json`. Also (design Nit 6): say how labels are reused from the baseline sample at line 392 (copy rows by hand) or label all flagged outlines fresh (at most 60).

### M3. S3 pass criteria unverifiable for extra re-included rings and for the MS output - Severity: Major
* **Reviewer Lens:** `egm-design`, `egm-codebase-details` (merged)
* **Affected Scope:** S3 lines 301, 306-311, 332.
* **Discrepancy Description:** The per-ring change applies to every id in every landmark `osm_ids`. Expected additions are Forum, Termas and `w423244424`, but the audit only sees rings no drawn outline half-covers, so rings covered by MS (as `w423244424` is) are invisible. A landmark with only open parts (`closed: false`) yields no shapes, so its extra rings would re-appear as duplicates of the drawn landmark. Precedence when one id appears in several landmarks is unspecified. Separately, adding three rings to `osmIdx` makes MS outlines overlapping them by 15 % or more drop as `dupOsm`, and changes `nearOf` (150 m OSM height mean, MS outlines over 80 m² with 3 or more neighbours; Forum ring is 1 938 m²). The claim "the MS file loses at most the outline under `w423244424`" will not hold. `data/tiles/` may also change if `w423244424` is outside the core bbox (`tiles` stage in `city.mjs`).
* **Rationale & Recommendation:**
  * Add `counts.reincluded` (or print the list) in `fetch-buildings.mjs`. Pass only when it equals {Forum ring, Termas ring, `w423244424`}. Require the PR to diff `data/buildings.json` ids before and after and list each added ring (id, centre, area, source landmark). Anything extra goes to the owner.
  * State that landmarks with only open parts stay `null` (dropped whole). For an id in several landmarks, concatenate shapes; `null` from any landmark means no shapes.
  * Define the expected MS diff: `dupOsm` removals listed with id, centre and area; height-only changes allowed within 150 m of the three rings for MS outlines over 80 m²; all else byte-identical. Run S1's byte-identity check on a pre-S3 rebuild first as a clean baseline.
  * Add `data/tiles/` to the file table conditionally, or tell the implementer to run `--only tiles` and check `git status`. State that the re-inclusion of `w423244424` is intended and appears in the PR list.

### M4. S3 audit dedupe may not give 86 - Severity: Major
* **Reviewer Lens:** `egm-codebase-details`
* **Affected Scope:** S3 lines 274, 296, 317. Code: `audit-osm.mjs` 207-210.
* **Discrepancy Description:** The audit pushes one row per outer ring of a relation, all with the same relation id. The spec dedupes by "id + first vertex". Two different outer rings of one relation have different first vertices and both survive. The 88 to 86 step, `rawGaps` 86 and test 2 hold only if `r11244034` and `w608324712` are the same ring twice in `land-check-raw.json.gz`. The reviewer could not decompress the cache to check.
* **Rationale & Recommendation:** State that the duplicates are the same ring twice (same geometry), and cite the replay as evidence if it already showed this. Otherwise dedupe by id plus a geometry key and state the expected row-level numbers.

### M5. `b_coverage.list` is not an existing field - Severity: Major
* **Reviewer Lens:** `egm-codebase-details`
* **Affected Scope:** S3 line 296. Code: `audit-osm.mjs` 232, 316, 318; `docs/evidence/osm-audit/audit.json`.
* **Discrepancy Description:** Today the audit has `B.biggest` (top 60, `{id, c, area, building, name, levels, height}`), used by the `--list` console output and present in the committed evidence file. The spec introduces `list` (all gaps, `{id, c, area, building, name, class}`) without saying whether `biggest` stays, and drops `levels` and `height`. Redefining `b_coverage.gaps` as `byClass.real` silently changes an existing key in a committed file. Console line uses `B.gaps` and `B.gapM2`.
* **Rationale & Recommendation:** State that `biggest` is kept (or replaced, with the console moved to `list`). Keep `levels` and `height`. Say what `gapM2` and `byRegion` count after the change, and note the meaning change of `gaps` in the evidence file.

## Nits

1. Lines 84 and 375 contradict: `ms-gates.mjs` "imports only `./geo-lib.mjs` and `node:crypto`, no I/O", but `isoDistance` uses `inPoly` from `open-space.mjs` (imports `node:fs`, no load-time I/O, no cycle). `ms-exclude-add.mjs` imports it too. Amend the import list, or copy a 10-line `inPoly`. (3 reviewers)
2. Line 124: `kept.splice(0, kept.length, ...ex.kept)` spreads about 82 000 arguments, fragile against the V8 argument limit. Use `kept.length = 0; for (const P of ex.kept) kept.push(P)`, or make `kept` a `let`.
3. Lines 125, 137, 150: the `moved <= gone` assertion is true by construction of `stableOrder`, so it cannot fire. Do not present it as a proof. Assert "every non-hole place keeps its key" instead, and say in test 9 that the last place no longer exists.
4. Line 105: say whether the build imports the new `decodeTile` from `ms-gates.mjs` or keeps its local copy (two copies drift).
5. Line 53: the `counts` list is partial (omits `msHeight`, `degenerate`, `inBbox`, `scanned`, `nearBbox`, `exactDupFiles`). Say "includes" or complete it.
6. Line 386: "exactly the outlines the build draws" is false if S1 removes one or the ring-tile filter at `fetch-ms-buildings.mjs` line 811 drops one. Say "outlines that reach the exclusion step", or filter after exclusion.
7. Line 168 uses `centroid(b.p)`, which can lie outside a concave outline; line 133 says use a point inside. Use the first vertex nudged toward the centroid, or check with `inPoly`.
8. Line 222: "0.125 m per pixel" is wrong. The source is 25 cm (`trace-buildings.mjs` line 104), upsampled 2x.
9. Line 309: the landmark part geometry field is `pts` (`audit-osm.mjs` line 141), with `closed !== false`. Name `pts`.
10. Lines 280-281: "vertex centroid" and "all under 11 m²" are loose. `classifyGap` uses the area-weighted xy centroid and `area < 12`.
11. Line 288: `w823903849` is in the `bom-jesus` `osm_ids` (`footprints.json` line 5037). After a cache refresh the per-ring rule could re-include it. Add a sentence to "Noticed, not touched".
12. Lines 129-135: the output format of `ms-exclude-add.mjs` is implied only. Say it prints one JSON object per hit (`report`, `reason`, `added`, `ring`).

## Confirmed accurate (no action)

Insertion points and `build()` order; stableOrder rules and tests 9-11; `outlineKey`/`decodeTile` equivalence; fetch-buildings lines 208/218 and seed mechanics; counts 15839 + 66480 = 82319; Wilson and pooled-rate reference numbers; WMS URL shape; geo-lib exports and signatures; Forum and Termas rings present in the Sep-28 cache. Reviewers could not run shell commands, so no replay was re-run.

## Round-2 resolution log (spec Rev. 3, 2026-12-01)

Replays ran on throw-away copies of `fetch-buildings.mjs`, `fetch-ms-buildings.mjs` and `audit-osm.mjs` (deleted afterwards). No generated data is committed; `git status --short data/` was empty after each run.

| ID | Status | Resolution | Evidence |
| --- | --- | --- | --- |
| M1 | Fixed (Option B) | S1 filters excluded keys at three points: candidates after `clipStreet`, remainder pieces, traced load. An excluded ring never enters `msIdx`, `tracedIdx`, `dups` or `blockers`. Street-cut and remainder pieces are named valid targets. `applyExclusions` is replaced by `makeExclusions` (`isExcluded`, `duplicate`, `stale()`). Manual proof gets a "rebuild twice, byte-identical" step (and a neighbour case). Unit test 9 models the loop. | Replay with an entry = a 23 m² outline that overlaps a 1 709 m² twin. Rev. 2 order (remove after the loop): build 2 differs from build 1 (`posthoc removed 0`, 1 record differs each way). Rev. 3 order (filter first): core and all of `data/tiles-ms/` byte-identical in build 1 and build 2. |
| M2 | Fixed | A `--from` sample is a census: `--score` prints counts, per-stratum counts, kinds and agreement only. `ms-label-sample.mjs --score --tag crown` writes `crown-decision.json`; fields and formula are listed. File names are exact (`sample[-tag].json` and so on). `--from` without `--tag` exits 1. Crown labels are made fresh (design nit 6). | Spec Sections 8 and 10. Test 7 of S4. |
| M3 | Fixed, and the replay changed the expected set | `counts.reincluded` and a printed line per ring. The PR needs an id diff. Open-part rule (`null`, dropped whole) and shared-id rule (concatenate, `null` wins) are stated and put in `idShapes` with tests. `data/tiles/` is in the file table as "check, cannot change" (`fetch-tiles.mjs` reads neither input). Two-commit baseline: commit 1 must leave all data byte-identical. | See the next block. |
| M4 | Confirmed, wording fixed | The two duplicates are the same ring twice (the cache lists 84 elements twice at tile seams). Dedupe key is id plus the whole ring. 88 rows give 86 distinct gaps for both keys. | Replay: `distinct id 86`, `id+first vertex 86`, `id+full geometry 86`; `w608324712` and `r11244034` each 2 rows, 1 geometry. |
| M5 | Fixed | `biggest` is kept with `levels` and `height` and gains `class`. `list` and `rawGaps` are dropped. `byClass` is new. `gaps` now counts distinct gaps (88 to 86) and the PR says so; `gapM2` 10 288 to 10 202; `byTag`, `byAreaClass`, `byRegion` follow. | `audit-osm.mjs` lines 232, 316, 318 read. Replay totals above. |
| N1 | Fixed | Import list names `open-space.mjs`; `ms-exclude-add.mjs` imports are listed. | `open-space.mjs` lines 16 to 18. |
| N2 | Fixed | No splice. The filter is `.filter(...)` on `pieces`. | Spec S1 insertion points. |
| N3 | Fixed | `moved <= gone` is gone everywhere. `placeViolations` asserts "every kept place keeps its key". Test 10 says the last place no longer exists. | Spec S1, S2 Done. |
| N4 | Fixed | The build imports `decodeTile` and `outlineKey`; both local copies are deleted. | Spec S1 table. |
| N5 | Fixed | The `counts` list says "includes" and is complete; diff the whole object. | Baseline `counts` printed 2026-12-01. |
| N6 | Fixed | The shadow list is "every outline that reaches the crown test and is flagged"; the ring-tile filter case is named. | Spec S2. |
| N7 | Fixed | Proof step 1 takes a centroid and says what to do if it lies outside ("no outline here"). | Spec S1. |
| N8 | Fixed | 0.125 m per requested pixel; the source is 25 cm, upsampled 2 times. | `trace-buildings.mjs` line 104. |
| N9 | Fixed | `idShapes` names `pts` and `closed !== false`. | `audit-osm.mjs` line 141. |
| N10 | Partly fixed | "Under 11 m²" was wrong: the largest is 11.9 m², so the text says under 12 m² (`TINY_M2`). "Vertex centroid" stays: `centroidOf` in `audit-osm.mjs` (line 59) is the vertex mean and `fetch-tiles.mjs` (comment, line 395) picks the tile by the vertex centroid. The review's "area-weighted centroid" does not match the code. | Replay: 36 rows under 12 m², maximum 11.91. |
| N11 | Changed | With the 2026-11-29 data `w823903849` is re-included by the per-ring rule, so it is no longer a gap that stays. The stale part 51 goes to "Noticed, not touched" (Section 14). | Replay below. |
| N12 | Fixed | `ms-exclude-add.mjs` prints one JSON object per hit: `{"report","reason","added","ring"}`. | Spec S1. |

### M3 replay: what the review expected, and what the code does

1. Expected set was {Forum ring, Termas ring, `w423244424`}. Replay of the per-ring rule on the 2026-11-29 audit cache re-includes `r19915703` (Forum ring, 1 938 m²), `r11244034` (Termas ring, 77 m²) and `w823903849` (Casa dos Capelães, 270 m²). It does not re-include `w423244424`: its centre (41.55473, -8.42087) lies in the `ucp-braga` outline and in part 0. With the September tiles it re-includes the first two only. The spec now requires the replay set, not the one in the task text.
2. New finding: the shipped `data/buildings.json` is not reproducible from the stored core cache. The September tiles give 16 995 buildings, not 17 567 (833 shipped records lost, 261 added). The 2026-11-28 pull of braga-047 is gone. The audit cache holds the same 17 567 buildings as the same records, but another order, so 17 395 of 17 567 positions differ and every facade seed moves. Fix in the spec: `--from-land` (build from the audit cache) plus `stableSeeds` (a written record keeps its seed). Replay: both together give a `buildings.json` byte-identical to the shipped file. With the per-ring rule on top, the file gains exactly the three rings as the last three records (17 570).
3. Also new: `data/buildings.bin.gz` changes with `buildings.json`. `npm run verify` checks it (`packed buildings`). The file table names `pack-buildings.mjs`. Replay: `--check` passes after packing the 17 570-building file.
4. MS and tiles diff with the three rings in `data/buildings.json`: `data/buildings-ms.json` and all of `data/tiles-ms/` byte-identical to the baseline, `counts` equal. The spec still defines the allowed bound (`dupOsm`, `nearOf`) for a different cache. `data/tiles/` cannot change.
5. Audit after: 88 rows become 84, 86 distinct become 83, 10 202 m² become 7 917 m², `real` 3 becomes 0. Rev. 2 said 84 and `real: 1`; both were wrong.

Open for the owner (also in spec Section 13): ship S3 with the two prerequisites, or cut S3 to the audit classes and leave the rings undrawn.
