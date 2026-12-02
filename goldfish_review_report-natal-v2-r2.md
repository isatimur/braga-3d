# Goldfish Review Report (round 2)

**Target:** `/Users/timur_isachenko/Dev/braga-3d-wt-natal2/docs/specs/natal-v2.md` (Rev. 3, full file)

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-design` | completed |
| `egm-implementation-readiness` | completed |
| `egm-codebase-details` | completed |

Totals after dedup: 0 Blockers, 10 Majors, about 12 Nits.

## Majors

### M1. Tunnel triangle total is wrong and carries into later numbers - Major
* **Lens:** codebase-details (readiness M4 notes the same n=24 point)
* **Scope:** L224, L227, L344 (Checkpoint B)
* **Issue:** 12 tunnel strings at the spec's own `festao` cap (346 / 188) cost 4 152 / 2 256, not 4 344 / 2 352. Errors flow into `natal/mercado` (should be 12 404 / 7 108, not 12 596 / 7 204), the praça delta (+11 814, total 26 062), the avenida desktop figure (19 312) and Checkpoint B's "+12 006". "At or under 60 % of phone cap" is false as written (7 204/12 000 = 60.03 %); with the fix it is 59.2 %. Tunnel rows are 18.4 m, so n = 24 bulbs; the spec never says so.
* **Fix:** Recompute the tunnel row, mercado totals, both pose deltas and the Checkpoint B number. Or state why 362 / 196 per string was intended. Note n = 24.

### M2. `banca` and `palco-arvore` caps cannot hold the added parts - Major
* **Lens:** design M3, readiness M4
* **Scope:** L207, L211, L217, L223-224, L227
* **Issue:** Measured `banca`: 384 desktop (288 body + 96 bulbs), lite 228 (180 body + 48 bulbs). L217 raises the cap by 30, but board 12 + bow 24 = 36, plus an unquantified garland. Desktop needs at least 336 vs new cap 330. Lite needs 180 + 36+ vs body cap 200 (total 248); lite is unspecified. `palco-arvore` lite "2 cyl 24" = 192 triangles vs lite cap 130. `TABLE` (`dressing.test.mjs` L433) will fail. Site totals use 248 lite x 14, so any cap change moves them.
* **Fix:** Recompute caps from the real builder (for example desktop 340+, lite 220+), or say which parts lite drops, or that lite uses 12-side cylinders. Say whether board, bow and garland carry bulbs. Update site sums.

### M3. Walk gate cannot pass as written at Checkpoints A and B - Major
* **Lens:** design
* **Scope:** L196, L340, L344, L352 (Verification step 2)
* **Issue:** L196 admits the baseline already fails on phone at `praca-republica` (`calls p50 78 < floor 79`). Checkpoints say "all must pass". The baseline build also differs from the evidence build (78 vs 100 calls).
* **Fix:** Name that line as an expected pre-existing FAIL the checkpoint ignores, or lower `minCalls` in `perf/budgets.json` (item 10). State that "delta 0" compares before/after on the same build.

### M4. `perf/budgets.json` described two ways; pose-to-site distances not stated - Major
* **Lens:** readiness M7, codebase nit
* **Scope:** L167, L302 (item 10), R7 L273, Checkpoint B
* **Issue:** L167 says poses "stay"; item 10 says "re-derived"; R7 says re-run in v2b. The file's write status and pass criterion are unclear. The "delta 0 calls" claim at the praça pose rests on mercado displacing souto there, but only site-to-site distances are computed.
* **Fix:** State "unchanged unless rule 13 fails, then do X". Give pose-to-site distances, or have Checkpoint A verify the shown sites.

### M5. Existing tests break and are not listed in Test edits - Major
* **Lens:** codebase-details M2, readiness M1, M2
* **Scope:** L312-319
* **Issue:** Tests that read the real `DOC` go red:
  - `dressing.test.mjs` L392 (pose 9 m from tree must pass rule 13) fails once the stage needs 9.2 m.
  - L398 (find 10 m from tree passes rule 14) fails; needs 10.7 m.
  - L373 uses `presepio` as the invalid-kind example; it becomes valid after v2c.
  - L355-356 asserts `real > 90` over all `sites[1].props` including claim:false rows. Festoons at dz -53 drop the minimum to about 63 m (estimate, not computed).
* **Fix:** List all four edits. Move poses and finds (10 m and 11 m, or assert the stage error). Swap in a kind that will never exist. Say whether L355 filters to `claim === true`.

### M6. Test edits are not split by phase; phases cannot end green - Major
* **Lens:** readiness
* **Scope:** L312-319, L338-348
* **Issue:** `Object.keys(BUILD)` must equal KINDS with a `TABLE` row for each (test L452). The bulb multiset (L464) is exact. The site list (L412) is right only once `natal/mercado` exists. Item 1 adds all five kinds with no phase. The v2a rule 19 and placement tests have no named fixture kind.
* **Fix:** Give each phase its own KINDS, TABLE rows, bulb list and site list. Suggested: v2a palco + portico, bulbs `[0,0,8,12,16,16,24,48,64,536,1200]`; v2b adds festao; v2c adds presepio and rena. Name the v2a fixture kind (`portico-mercado` is the only two-anchor kind then).

### M7. Stage row claim undefined - Major
* **Lens:** design M2, codebase nit
* **Scope:** L138-140, L145
* **Issue:** L145 says "every new row except the stage has claim:false, year, source, when". Section 5 says every new or moved row is claim:false. `dressing-check.js` L241 errors unless `claim` is true or false. `claim:true` would need a V source and a rule 9 check.
* **Fix:** Write the stage row in full: `claim:false`, `source: "natal-braga"`, no `when`, no `year`.

### M8. Second-anchor `state.props` entry and check-hud edits not implementable - Major
* **Lens:** design M4, readiness M5, codebase M4
* **Scope:** L112-113, L325-326
* **Issue:**
  - The B entry's fields are undefined. It needs its own `x, z`, `y = yB`, `drop = dropB`. If it inherits the Kit's `y`, `worst <= 0.1` fails on slopes.
  - Step 4 ("kinds in `state.props` equal on-props, count by kind") breaks on two-anchor rows (2 entries each).
  - `play3Read` (check-hud L2930) returns `props: st.props.length`, a number, so "count by kind" needs an unlisted change.
  - The node side needs a fixed date (12 Dec 23:30) and an `onProps` call.
  - The step-out loop skips solids with `extent < 3` (check-hud L3765), so it skips the gate ends (r 1.6) and festao poles. It does cover `presepio` (4.0) and `bolo-rei` (4.1).
  * **Fix:** List the B entry fields. Count anchors (`1 + (dx2 != null)` per row). Add the `play3Read` change. State the date. Either lower the threshold to 1.5 (and list the edit) or drop the gate-ends claim and name the covered kinds. State that `buildMs` is read right after each site's build.

### M9. Screenshot shots have no poses - Major
* **Lens:** readiness
* **Scope:** L327
* **Issue:** `gate`, `tunnel` and `garden` come "from the poses of the placement table", but that table holds prop coordinates only.
* **Fix:** Give x, z, yaw, pitch and site per shot (for example `gate`: 12 m west of the gate, yaw east).

### M10. Geometry of new parts unspecified - Major
* **Lens:** readiness M8, design nit
* **Scope:** L112-119, L217
* **Issue:** No dimensions for the stage steps, presepio floor and railing against `solid_r` 4.0, rena body against r 0.9, banca board/bow/garland, or the gate bow and board. Rules 13, 14, 16-18 and the blockers see only `solid_r`, so overhang overlaps silently. The Kit "front" for a two-anchor row depends on A/B order; with A at dx -3 and B at dx 9 it faces west, toward the praça. Direction is unstated.
* **Fix:** Add a max-extent table per kind (<= `solid_r` or declared exempt), the step size (inside the 8.2 m circle; rule 14 has 0.2 m margin), and the gate front direction.

## Nits

* L139: "under the 60 m limit that a claim:true row must keep" reads backwards. Rule 9 checks only claim:true rows; claim:false bypasses it. Also the stall-to-Congregados distance is wrong: the church sits at about dx +33.5, dz -18.3, so stalls at (+-6, -18) are about 27 to 39 m away, not 41 to 46 m. State the real minimum, say a 27 m stall beside a religious landmark is intended, and confirm rule 18 against the basilica outline.
* L93 (CUJ 3): the republica to mercado swap on phone happens about 51 m past the gate, not 45. The tunnel is already entered at the swap (first X pair at 44-51 m). Avenida joins at about 116 m (CUJ 1 says 110). The 187 m wheel figure is correct.
* L87: on a cold start at the Arcada, `sitesNear` fills both slots with republica and mercado; the Souto never builds. "Takes the Souto's slot" is wrong for a cold start. CUJ 1's Arcada start has no distance.
* L230, L325: `state.buildMs` holds only the latest build and is measured on the M1 host (`phone-p` is only a viewport). Call the 40 ms guard a regression tripwire, valid for phone-p where one site shows.
* L196: "191 and 200 on desktop with the same play3 triangles" holds only at the praça pose. The avenida evidence shows 5 calls / 17 552 triangles (phone 3 / 3 548). The chunk size (14 690 B / 6 290 B gzip) could not be verified; there is no `dist/` in the worktree.
* L315-318: the skirt test is at L467-473, not "L~570" (that is the slope test). The skirt loop covers every KINDS entry with default span, so it needs no edit.
* L112: `levelBase(ys, S)` omits `S`.
* L114, L116: both tunnel X wires sag identically and meet at the same height at the crossing. Say it is intended or offset one by 0.1 m.
* L303 (item 11): "Part dress: kinds, table rows" gives no content for the new rows.
* L333 (item 9): `place-pets` "reads both anchors", but its L270-285 read only `dx`/`dz`. Name the line to change.
* Changelog: Rev. 3 has no commit hash.

## Verified correct (codebase-details, design)

`SITE_NEAR_M` 350, `SITE_FAR_M` 450, `SWAP_M` 60; `sitesNear` signature and swap rule; `levelBase`, `footprintPoints`, `propAt`; 1 s tick; `mesh()` has no UV; state path; rules 4, 7, 13, 14, 16-18; test line refs L190, L409-423, L433-464; 14-kind bulb list; `pets.test.mjs` L259; PALETTE ids; 64 new anchors, 76 total; blockers 53 (praça) and 69 (avenida); `siteAt` distances; both probe poses show the claimed sites after v2; pet gaps at least 1.5 m.

## Resolution log (EGM resolver, 2026-12-02, Rev. 3 to Rev. 4)

How the numbers were checked: throwaway scripts in `/tmp/natal-calc` (not committed) used the real `Kit`, `BUILD`, `sitesNear`, `dressingErrors` and `loadDressingWorld`. They measured the current kinds, expanded the v2 rows into a temporary copy of the data (every anchor its own solid) and ran rules 1-18 with the real world, the three probe poses, finds and people (0 errors), replayed the edited unit-test scenarios, and walked `sitesNear` along the promenade.

### Majors

| # | Resolution | Where in Rev. 4 |
|---|---|---|
| M1 | The cause was `n`: the tunnel rows are 18.39 m long, and 18.39 / 1.6 = 11.49 rounds to 11, so `n` = 22, not 24. The festao cap (346 / 188) stands; 12 tunnel rows cost 4 152 / 2 256. All dependent numbers recomputed: mercado, both poses, the checkpoint deltas, the percentages (59.9 % of the phone cap; the false "60 %" claim is now true). | Technical Plan 2 (`festao`, tunnel), Budgets (Triangles per kind, per site) |
| M2 | Caps taken from the parts. Measured `banca` body is 264 / 156 plus 24 triangles of lit panels in the lights mesh; the test counts the panels against the body cap. New parts: board 12, bow 24 (desktop only), garland 12. Caps 340 / 210 (total 436 / 258). `palco-arvore` lite uses 12-sided cylinders. `festao` lite uses 6-sided poles. `portico-mercado` lite cap 280 (parts 276); `presepio` 800 / 480; `rena` 110 / 84. Board, bow and garland carry no bulb. Site sums use the new caps. | Parts and extents (section 6), Triangles per kind |
| M3 | The one phone FAIL line (`scene is broken (calls p50 78 < floor 79)` at `praca-republica`) is named as expected and ignored; `minCalls` is not lowered (the limit belongs to the 13 May walk start, and the rule of the file asks for a phone measurement). "Delta 0" is defined as the `play3 draw` line equal to the baseline; the frame numbers are only gated by the limits. | Baselines, Calls, Phases and checkpoints |
| M4 | One description: `perf/budgets.json` is not edited. Poses and limits stay. Rule 13 passes on the full data (checked). If it fails later, re-derive the pose with `--pose-search` in its own commit. Pose-to-site distances and the shown sites at each pose are in a table (praça 75.0 / 143.9 / 265.1 / 236.4; avenida 216.2 / 75.0 / 55.0 / 436.2) and a v2b unit test runs `sitesNear` on the real data. R7 reworded. | Placement table ("Poses"), Calls, Target files item 10 |
| M5 | Every test that breaks is listed with line, cause, phase and new assertion: L392 (pose at +10 m, new fail case at +9 m), L398 (find at 11 m, new fail case at 10 m), L373 (`no-such-kind`), L190, L412, the kit table and bulb list. L355-356 does not break: the nearest anchor A of the avenida is a festoon pole at 104.2 m, not about 63 m (the estimate was wrong). Skirt test L467-473 needs no edit. | Test edits |
| M6 | Test edits split into v2a, v2b and v2c with their own `KINDS`, `TABLE` rows, bulb lists (`[0,0,8,12,16,16,24,48,64,536,1200]`, then with 22, then the 14-entry list), site list (v2b) and fixtures. The v2a rule 19 fixture is `portico-mercado`. | Test edits |
| M7 | The stage row and the gate row are written in full. Every new or moved row is `claim: false` with `source: "natal-braga"`; every row but the stage has `year` and `when`. | Placement table, Technical Plan 5 |
| M8 | B entry fields defined (own `x, z, y, dropM`). Step 4 counts anchors (`1 + (dx2 != null)`) from `onProps` at 12 December 23.5 h. `play3Read` gains `kinds` by site. `buildMs` is read right after `play3Shown`, gated on `phone-p` only. The step-out loop takes every solid of 3 m or more and the first of each other kind, so the gate ends and festoon poles are covered; no threshold change. | Technical Plan 2, Gate edits |
| M9 | Poses with site, x, z, yaw and pitch for `gate`, `tunnel` and `garden`, computed with the project plane and the yaw rule of `play-mobile-v3.md`. | Gate edits (step 6) |
| M10 | A Parts and extents table gives the size and reach of every new part against `solid_r` (palco steps 8.19 of 8.2, gate posts 1.41 of 1.6, platform 3.91 of 4.0, reindeer head 0.88 of 0.9). The stage drum is 7.8 m (visible) inside the 8.2 blocker. A unit test checks the reach. The gate front faces west, toward the praça; swap A and B to turn it. | Technical Plan 2 and 6 |

### Nits

| Nit | Resolution |
|---|---|
| L139: rule 9 reads backwards; stall distance wrong | Rewritten: rule 9 binds `claim: true` rows only. Measured: stalls 27.6 to 46.2 m, nearest pole 25.2 m, intended; rule 18 passes against the church outline (it is in the world). A row added to Open Questions. |
| L93 CUJ 3 numbers | Swap at 52 m past the gate; first X pair is entered; avenida at 187 m. CUJ 1: avenida joins at 117 m. Simulated with `sitesNear`. |
| L87 cold start | The start is the `praca-republica` landmark point with its distances (8.7, 149, 215 m); a cold start fills both slots with republica and mercado. |
| L230, L325 `buildMs` | Called a regression tripwire; host-measured; valid for `phone-p` where one site shows. |
| L196 evidence cross-check | Limited to the praça pose; the avenida evidence (5 calls, 17 552) is stated. Chunk size re-sourced to the main checkout `dist/`; Checkpoint A rebuilds and measures. |
| L315-318 skirt test line | L467-473, no edit. |
| L112 `levelBase` | `S` added. |
| L114, L116 X wires | Intended: thin boxes cross at one point; bulbs stay 0.3 m from the other wire. |
| L303 item 11 | Content named. |
| L333 item 9 | `place-pets.mjs` L277 named. |
| Changelog hash | Rev. 3 is `1504385`. |

### Left open

- The builders do not exist yet. Triangle caps and extents come from the specified parts and the measured primitive costs (box 12, `cyl` 4 per side, `ico` 20, cone 24), not from a built mesh. The v2a extent test and the `TABLE` test will confirm them; a miss means a cap moves, not a design change.
- The stage drum is 7.8 m with an 8.2 m blocker (steps must stay inside the circle; rule 14 allows no more). The 0.4 m apron is a look cost. The owner may prefer a smaller blocker (R1) at ship-look.
- Frame calls at a checkpoint include other layers. Only the `play3 draw` line is gated for delta 0.
- The phone floor FAIL at `praca-republica` stays (Noticed, not touched). It needs a phone measurement and a new `minCalls` in `perf/budgets.json`, outside v2.
- `state.buildMs` on a real phone is not measured.
- The screenshot poses are computed points before the `walk.freeNear` snap; the snapped point may move a few metres.
