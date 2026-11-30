# Goldfish Review Report, round 3

**Target:** `docs/specs/play-mobile-v3.md` (Rev. 3, full file, 1039 lines)
**Settled list:** `play-mobile-v3-round1-resolution.md`, `play-mobile-v3-round2-resolution.md`.
**Clean round:** NO. 13 unsettled Majors, 0 Blockers.

## Reviewer Status

| Reviewer | Status | Blocker | Major | Nit |
| --- | --- | --- | --- | --- |
| `design_critic` | completed | 0 | 3 | 9 |
| `structural` | completed | 0 | 5 | 5 |
| `implementation_readiness` | completed | 0 | 6 | 6 |
| `codebase_details` | completed | 0 | 2 | 4 (one says "no action") |
| **Raw total** | | 0 | 16 | 24 |

After dedupe (two Major pairs merged, one Nit merged): 14 unique Majors, 23 unique Nits. One Major is SETTLED (design_critic-3-3). Unsettled: **0 Blockers, 13 Majors**, 23 Nits.
REOPENED: design_critic-3-1, structural-3-3.

## Majors (Blockers: none)

### M1. Phase 0 poses depend on Phase 1 data - Major - UNSETTLED
* **Reviewers:** `structural-3-1`, `implementation_readiness-3-1` (merged)
* **Lines:** 823, 924, 930, 903, 695, 372, 938-941, 959-962
* **Phase 0-1:** yes
* **Discrepancy:** Phase 0 picks the three `walk.sites` poses and runs the reference runs. The pose rule (rule 13) needs `data/dressing.json`, `propAt` and `dressingErrors`, which are Phase 1 deliverables. The Phase 1 placement rule (step 3) can move a site's `at` by up to 30 m or drop a prop. That makes the Phase 0 poses and evidence stale. `perf/budgets.json` is not in the Phase 1 file list.
* **Rationale:** Phase 0 depends on "-" but consumes Phase 1 output. Either Phase 0 records provisional poses and Phase 1 re-derives them (add `perf/budgets.json` to Phase 1), or the pose rule moves to Phase 1. Related to round-2 items implementation_readiness-2-4 and -2-5 (FIXED), but the ordering gap is new.

### M2. Build state of Phases 0-1 is unclear - Major - UNSETTLED
* **Reviewers:** `structural-3-2`, `codebase_details-3-1`, `design_critic-3-8` (Nit, merged)
* **Lines:** 5, 17, 21, 886-888, 916-966
* **Phase 0-1:** yes
* **Discrepancy:** Line 21 says Phases 0-1 are "built on `feat/play3-dress` from Rev. 2". Line 5 says no source file changed. The Phase 0 and 1 text reads as a from-scratch plan. This checkout has no `src/dressing*.js`, `check-play3.mjs`, `walk.addBlocker`, `probeFor`, `walk.sites` or `braga-067`. The only bridge is the round-2 audit checklist, which lives outside the spec.
* **Rationale:** A fresh reader cannot tell what is built and what is rework. State the build status once, name the branch and revision, and mark each Phase 0-1 item as built, changed or new.

### M3. `addBlocker` step-out reaches only 4 m - Major - REOPENED
* **Reviewer:** `design_critic-3-1`
* **Lines:** 288, 398, 401, 693-697
* **Phase 0-1:** yes (Phase 1)
* **Discrepancy:** `freeNear(pos.x, pos.z, BODY, 4 * M, 0.1 * M)` searches 4 m, and `walk.js:347-350` does nothing on null. Blockers are larger: tree 3.8 m, wheel 6.3 m grown, rink 12x20 m. A walker inside a footprint at walk entry or after a teleport has no free cell within 4 m, so `move()` blocks every step: soft-lock.
* **REOPENED:** repeats FIXED round-2 item implementation_readiness-2-4 ("addBlocker ejects a walker inside by the readStreet() rule"). The fix copied the 4 m radius, which is too small for these shapes.
* **Rationale:** Make the radius at least extent + 2 m with a teleport fallback, add a gate step that enters walk mode inside the rink and wheel, or hold the build until the walker is outside every blocker.

### M4. Dependencies column omits Phase 1 - Major - REOPENED
* **Reviewer:** `structural-3-3`
* **Lines:** 888, 901-914
* **Phase 0-1:** no
* **Discrepancy:** Phases 3, 4, 5, 6 and 7 consume Phase 1 output (the `play3` parse and `debug.play3` in `main.js`, `setsAt`, `dressingDoc`, `src/dressing.js`, `__braga.play3.draw`) but do not list Phase 1.
* **REOPENED:** repeats FIXED round-2 item structural-2-3 (dependency column and text agree).
* **Rationale:** The column is the build-order contract. Add 1 to the cells for Phases 3-7.

### M5. `play3-off` gate does not cover pets, mochila and sorte - Major - UNSETTLED
* **Reviewer:** `structural-3-4`
* **Lines:** 62, 195, 957, 969-1006
* **Phase 0-1:** partly (Phase 1 is scoped correctly)
* **Discrepancy:** G9 and CUJ 12 promise no request for `pets.json`, `dressing.json` or `mochila.json` and no new action with `play3` off. `play3-off` is scoped to the `dress` part only. No later phase extends it, and Phase 11 `play3-all` is a flag-on state.
* **Rationale:** The G9 measure is never fully realised. Name the phase that extends `play3-off` for each part, or add it to the Phase 11 file list.

### M6. Rejected Decisions options have no reason - Major - UNSETTLED
* **Reviewer:** `structural-3-5`
* **Lines:** 80-121 against 839-861
* **Phase 0-1:** partly (D1, D13, D19, D26, D29)
* **Discrepancy:** D1, D2, D4, D6, D9, D10, D13, D19, D21, D24, D26 list rejected options with no "because", and the Alternatives table does not cover them.
* **Rationale:** The standard asks for a concrete reason per rejection. Add a short reason or move the load-bearing ones into Alternatives.

### M7. Placement may drop a hero prop (tree, rink) - Major - UNSETTLED
* **Reviewer:** `design_critic-3-2`
* **Lines:** 696, 705, 823, 959-960
* **Phase 0-1:** yes (Phase 1)
* **Discrepancy:** Placement step 4 drops any failing prop after 30 m and "the phase does not fail for it". The pose target T, gate step 2, CUJ 7 and the Phase 4 entry line all assume the tree exists. The tree sits at the `praca-republica` landmark point, and `landmarks.json:559` has a big fountain in front of the Arcada. The point is never checked against the fountain, pool or water collider.
* **Rationale:** A dropped tree passes Phase 1 and delivers none of the December value. Fail the phase on a dropped hero prop, or allow a re-anchor. Check the tree point in Phase 0 and assert the tree is present. The general drop rule is a recorded round-2 scope cut ("dropped and logged, not argued over"); this finding is the hero-prop exception, so it stays open.

### M8. Gates 2 and 3 can pass on an empty scene - Major - UNSETTLED
* **Reviewer:** `implementation_readiness-3-2`
* **Lines:** 820-835, 396, 965 (check-walk.mjs 507-515, 540-548)
* **Phase 0-1:** yes
* **Discrepancy:** check-walk waits for `festas.state.tokens > 0` but has no wait or assert for play3. The chunk loads lazily and builds one site per 1 s tick. Desktop at the walk start needs two sites. After a `--site` teleport the site must also swap in through `sitesNear`. Gates 2 and 3 judge absolute limits that a missing site satisfies.
* **Rationale:** A green budget gate on an empty scene undermines G7. Add an `--expect` wait (sites or `draw.calls` with a timeout) and print `play3.draw` in the summary line.

### M9. Heading, `ry` and `propAt` conversions are unstated - Major - UNSETTLED
* **Reviewer:** `implementation_readiness-3-3`
* **Lines:** 322-323, 288, 347, 397, 401
* **Phase 0-1:** yes
* **Discrepancy:** No formula links `heading_deg` (compass), data `ry` (degrees, relative), Kit `ry` and blocker `ry` (radians, scene units). By the reviewer's arithmetic the Kit needs `ry_kit = pi - H` plus the prop's own `ry`. The meaning of `w` and `d` in `solid_wd` is unstated. `propAt` returns lat/lon "(planeM scale)", but `planeM` returns only a distance, and the inverse constants (111320*cos(lat0), 110574) are not named.
* **Rationale:** A sign error mirrors or rotates a site, and the `solid_r` and outline tests cannot detect it for the rectangle blocker. Give one formula for all three and a unit test at headings 0, 82 and 90.

### M10. `sitesNear` contract is underspecified - Major - UNSETTLED
* **Reviewer:** `implementation_readiness-3-4`
* **Lines:** 347, 354, 355, 953
* **Phase 0-1:** yes
* **Discrepancy:** Input is `[{ site, xm, zm }]` but the return type is `[site]`. `shownIds` has no type. "Nearer by SWAP_M" does not say whether the comparison is to the farthest or the nearest shown site, how ties are broken, or what happens beyond `SITE_FAR_M`.
* **Rationale:** The 70 m and 50 m swap tests depend on these choices. State the types and the swap rule as a short algorithm. Round-1 item design_critic-1-N3 (FIXED) added hysteresis; this is a new detail gap.

### M11. Gate pairs list clock hours that look like scene hours - Major - UNSETTLED
* **Reviewer:** `implementation_readiness-3-5`
* **Lines:** 820, 822-823, 920-922
* **Phase 0-1:** partly (Phase 0, check-walk)
* **Discrepancy:** `--date` sets only the wall clock. The scene hour comes from `PRESET_HOUR` through `--time`. Pairs such as 18:30, 18:00 and 21:45 read as scene hours but are not (for example `23:00+01:00` with `night` gives scene hour 23.5).
* **Rationale:** The evidence writer can be misled. List each pair as `--date` plus `--time` with the resulting scene hour.

### M12. `manjerico` has two earn paths but `how` allows one - Major - UNSETTLED
* **Reviewer:** `implementation_readiness-3-10`
* **Lines:** 413, 649, 970
* **Phase 0-1:** no (Phases 2 and 11)
* **Discrepancy:** `manjerico` is earned by 7 given taps or an in-season Look at `banca-sj`. The item row has one `how` of `mission`, `errand`, `game`, `look`, `taps` or `festas-daily`.
* **Rationale:** Allow `how` as an array or split the item. Update `mochilaErrors` and the `grant` tests.

### M13. CUJ 11 "Go there" does not exist on 2026-11-30 - Major - UNSETTLED
* **Reviewer:** `codebase_details-3-2`
* **Lines:** 185-189 (CUJ 11), Phase 9 `visit-no-save` line 998
* **Phase 0-1:** no (Phase 9)
* **Discrepancy:** The `sao-joao` 2026 row ended 2026-06-24, and the 2027 row is `to-verify` with `start`, `end` and `visit` null. `listAt` puts São João only in `toVerify`, and `calendar.js:181-184` draws "Go there" only when `dated && e.visit`. The Phase 9 test built from CUJ 11 cannot start from that UI path in November 2026. The Natal 2026 row works (`visit.at 2026-12-01T18:30`).
* **Rationale:** Use the Natal row or pin another date. Note that `beginVisit` calls `atmosphere.setTime('night')`, so the scene hour is `visit.at` (live on) or the preset hour (live off).

### Settled Major
* **design_critic-3-3 (gates use absolute limits calibrated by day; a festival night reference run may already exceed them)** - SETTLED. Repeats the recorded round-2 scope cut ("All gates use the absolute limits") and the accepted risk in round 2 "Unresolved" ("a Natal reference run already exceeds a limit at a site: the play3 gate there fails, by design"). Same scope, so no action. Lines 835-837, 879, 871, 799.

## Nits

| ID | Lines | Phase 0-1 | Discrepancy and fix |
| --- | --- | --- | --- |
| structural-3-6 | 861, 946, 892, 333, 318, 21 | yes | Citations name sections that are not headings ("Dependencies", "Pure core", "Field rules") or are external (audit checklist). Promote to headings or cite lines. |
| structural-3-7 | 9, 60, 827, 893-895 | yes | "gate" has four meanings (rollout gates, budget gates 1-3, numbered phase gates, check-hud gate states). Rename two. |
| structural-3-8 | 863-880 | partly | Risks has no security or privacy row (public `?play3`, `?now=`, `unreviewed=1` flags, localStorage tampering). Add one or state none. |
| structural-3-9 | 19-21, 5, 976-1006 | no | "Review status" repeats Status and Change log. Phases 4-11 are dense paragraphs while Phases 0-1 use Files / Tests / Gate. |
| structural-3-10 | 86-121 | no | Decisions table lacks a "Default" column. Some cells exceed 800 characters. |
| design_critic-3-4 | 105-106, 706, 111, 398 | yes | Avenida props end 2027-01-06, so the site goes dark 4 days before the window ends (10 Jan). Add a lights-only prop with no `when`, or accept in writing. |
| design_critic-3-5 | 708, 306 | yes | `natal/municipal` puts the bolo-rei at the square centroid (dx 0, dz 0), about 1 m N and 6 m W of the Fonte do Pelicano (`cities/braga.json:39-44`, outline in the collider, `main.js:380`). Placement is guaranteed to fail. Add an offset of at least 13 m. |
| design_critic-3-6 | 959, 962, 380 | yes | Height assert checks `standAt` at the prop centre only. Add the 8 outline points, or record relief per solid prop. |
| design_critic-3-7 | 333-376, 510 | yes | `dressingErrors` (node-only) rides in `dressing-core.js` inside the 9 000 B chunk budget. Split to `dressing-check.js`. |
| design_critic-3-9 | 336-337, 165 | yes | Natal row `heading_deg: 257` makes a "Go there" visit face west, away from the market. Edit the calendar row (about 77 degrees) or add `place.at`. |
| design_critic-3-10 | 546-590, 70, 62 | no (Phases 6-7) | 20 named pets stand at real places with no "invented residents" marker; G8 says no fact without a source. Add a Non-Goal or ui line. |
| design_critic-3-11 | 100, 183, 868 | no (Phase 10) | D15 relaxes v2 section 3.10 on "don't ask", which is a default. State that Phase 10 needs an explicit owner answer to Open question 3. |
| design_critic-3-12 | whole file | no | 1039 lines carry signatures and test lists. Move to a Phase 0-1 build brief. |
| implementation_readiness-3-6 | 959, 961, 962 | yes | `dress-natal` steps use `site.x/z` (not in `dressing.state`), an unnamed `freeNear` return shape, and no approach bearing for the tree walk. |
| implementation_readiness-3-7 | 959, 397 | yes | The `|y - standAt.y| <= 0.3` assert is tautological: `state.props[].y` is `standAt().y`. Compare with the lowest vertex or `heightAt`. |
| implementation_readiness-3-8 | 937-944, 929-930, 5 | yes | Phase 1 file list omits `perf/budgets.json`, `phase-1.json`, the `phase-1-walk-*` tee outputs and the `feature_list.json` change. Say `git add -f` for evidence (`docs/` is ignored). |
| implementation_readiness-3-9 | 393, 397, 401 | yes | `S` is used but never sourced. Add `import { S } from './geo.js'`. |
| implementation_readiness-3-11 | 472, 572 | no (Phase 6) | `perch_m` has no meaning or `y` rule. Define it as height above ground and give Mimi 1.1. |
| implementation_readiness-3-12 | 56, 612 | no (Phase 5) | G3 says "every one reachable" but `o pilarete` (bollard) is desktop only. Weaken G3 or exempt in `check-learn`. |
| codebase_details-3-3 | 288, 960 | yes | `RIDE_BODY = 0.4 * M` (`walk.js:53`) exceeds `BODY`; `also` tests the centre only. State it or grow by `max(BODY, RIDE_BODY)`. |
| codebase_details-3-4 | 358, 371 | yes | `ctx.ways` must concatenate `roads.json` features by `osm` (one way can have several `seg`). ID formats differ (`way/N`, `wN`, numeric). Both cited ways are `seg:0`, so Phase 1 data is safe. |
| codebase_details-3-5 | 921-923, 877 | yes | `frame-budget.mjs` and `.test.mjs` are engine-shared with the forks. Phase 0 makes them diverge until a sync. Extend R10 and R11. |
| codebase_details-3-6 | 5 | no | Reviewer says the `docs/` git-ignore note is accurate. No action. |

Merged: design_critic-3-8 into M2.

## Phase 0-1 summary

Touch Phase 0-1: M1, M2, M3 (REOPENED), M7, M8, M9, M10, M11. Partly: M5, M6. Not Phase 0-1: M4 (REOPENED), M12, M13. No Blocker touches Phase 0-1.

## Verified accurate (reviewers' spot checks)

Collider `also` hook (`walk.js:99,345`), `listAt`/`stampAt`/`peak` semantics, `PRESET_HOUR`, budget limits, `waitWalk` and `setFixedTime`, `verify.mjs` `needs: []`, `landmarks.js:305` clamp, word counts (95 / 117), triangle and call totals, `addDays` cases, and Natal site distances (174, 163, 332, 544 m). All match the code and data.
