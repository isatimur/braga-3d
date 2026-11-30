# Resolution: play-mobile-v3, round 3

**Target:** `docs/specs/play-mobile-v3.md`, Rev. 3 → Rev. 4.
**Report:** `docs/egm-review/play-mobile-v3-round3.md` (0 Blockers, 13 unsettled Majors, 23 Nits; one Major settled).
**Rule used:** each finding was checked against the code and data on `spec/play-v3` (= main `86efe4d`), then fixed in the spec or contested with evidence. The owner said "don't ask": every default is taken and written down.

## Phase 0–1 delta (Rev. 3 → Rev. 4)

Phases 0–1 are in progress as `braga-070` on `feat/play3-dress`. Run the round 2 audit checklist first, then apply these changes. Each item names the Rev. 4 section.

**Phase 0**

1. `perf/budgets.json` `walk.sites` holds three **provisional** poses. Phase 0 applies the pose rule to the props of the Set `natal` table as written (no placement and no `data/dressing.json` yet). The Phase 0 reference runs start from them and stay in the evidence as the pre-placement record. [Probe options; Phase 0] (M1)
2. The `feature_list.json` row is `braga-070` and cites "rev. 4". [Phase 0] (M2)
3. The reference runs are named by pair and triple id (`p-natal`; `praca-republica` × `p-natal`; `avenida-central` × `p-natal`) and use `--date 2026-12-10T18:30+00:00 --time night` (scene hour 23.5). [Gates; Phase 0] (M11)
4. Evidence files are added with `git add -f` (`docs/` is ignored). [Phase gates 6]

**Phase 1**

5. **Split.** `dressingErrors` moves from `src/dressing-core.js` to the new node-only `src/dressing-check.js`. `dressing-core.js` imports `calendar-core.js` only (no `festas-core`). `check-play3.mjs` and `dressing.test.mjs` import `dressingErrors` from `dressing-check.js`. [Pure core; Phase 1 files] (design_critic-3-7)
6. **Frames.** `propAt` names `M_LAT = 110574` and `M_LON = 111320`. The Kit `ry` is `π − (H + ry)·π/180`, and `dressing.js` passes it to `k.push` and to the rectangle blocker. New tests at headings 0, 82 and 90 for `propAt`, a `planeM` round trip, and `shapeHit` on the 12 × 20 m rink. [Frames] (M9)
7. **`walk.addBlocker`.** Grow by `GROW = RIDE_BODY` (0.4 m), not `BODY`. The step-out is `collider.freeNear(pos.x, pos.z, BODY, E + 2 * M, 0.25 * M)` with `E` the extent plus `GROW`. A null result installs nothing and returns a no-op `off`. The hit test is the pure `shapeHit(shape, x, z, grow)` in `src/walk-collide.js`, with cases in `scripts/walk-collide.test.mjs`. The tree stops at 3.9 m. [Shell additions] (M3; codebase_details-3-3)
8. **`sitesNear`.** Follow the four-step algorithm of Pure core. Added tests: a tie keeps input order; a site beyond 350 m never joins; a shown site is kept at 400 m and dropped at 460 m. [Pure core; Phase 1 tests] (M10)
9. **`dressing.state.siteAt`**: `{ [site id]: { x, z } }` for every site in the data, on or not. [Browser part] (implementation_readiness-3-6)
10. **`scripts/check-walk.mjs --expect-play3`**: after the start check, wait for `__braga.play3.draw.calls > 0` (15 s), then for `draw` to hold over three 1 s polls; fault `budget: play3 drew nothing in 15 s`; print `info <profile>: play3 draw …`. `--record` refuses it; it needs `play3=` in `--query`. [Probe options] (M8)
11. **Poses re-derived.** After placement, Phase 1 re-derives the three poses by the same rule on the final data, updates `perf/budgets.json` `walk.sites`, writes the old and new poses with P, B and T in `phase-1.json`, and runs its gates 2 and 3 and their reference runs from the new poses. New files in the Phase 1 list: `perf/budgets.json`, `phase-1.json`, the `phase-1-walk-*` tee outputs, `feature_list.json`. [Probe options; Phase 1] (M1; implementation_readiness-3-8)
12. **Data.** `natal/municipal` `bolo-rei-gigante` is at `dx` 8, `dz` 0 (it was 0, 0, on top of the Fonte do Pelicano). [Set `natal`] (design_critic-3-5)
13. **Hero props.** The `arvore-natal` and the `pista-gelo` are never dropped. If no offset within 30 m passes, search ±60 m along and across the heading; if none passes, Phase 1 fails. The gate asserts the tree is in `state.props` and `dropped` holds neither prop. [Placement rule; dress-natal steps 1 and 5] (M7)
14. **Gate state `dress-natal`.** Step 1: heights use a fresh `walk.standAt` and the mesh bounding box (not the recorded `y`), and the evidence records the `standAt` spread over each solid prop's centre and outline (over 0.6 m fails). Step 2: the approach point is 6 m from the tree on compass 262°, via `walk.freeNear` (returns `{ x, z }` or null), and the yaw is `atan2(dx, −dz)`. Step 4: sites are reached through `state.siteAt`. Step 5: a step-out test calls `walk.addBlocker` on each solid prop of 3 m or more with the walker at its centre. [Phase 1] (design_critic-3-6; implementation_readiness-3-6, -3-7; M3)
15. **Gates 2 and 3** run with `--expect-play3`, name the pairs `p-natal` etc., and give `--date` plus `--time` explicitly. [Gates] (M11)
16. `ctx.ways[osm]` concatenates `pts` of every `roads.json` feature with that `osm` (`wN`), in `seg` order. [dressingErrors] (codebase_details-3-4)

## Counts

| Severity | Total | Fixed | Contested |
|---|---|---|---|
| Blocker | 0 | 0 | 0 |
| Major (unsettled) | 13 | 13 | 0 |
| Nit | 23 | 20 | 2 (1 more: no action asked) |
| **All** | **36** | **33** | **2** |

The settled Major (design_critic-3-3) stays settled. Both REOPENED findings (design_critic-3-1, structural-3-3) are fixed.

## Scope cut in Rev. 4 (narrower over new mechanism)

- `manjerico` has one earn path (7 given taps). The "Look at a `banca-sj` stall" path is cut, so no array-valued `how` and no change to `mochilaErrors` or `grant`.
- No scene wait in `judge()`: `--expect-play3` is one wait in `check-walk.mjs`, beside the festas wait. `judge()` and `computeLimits()` stay unchanged.
- No per-prop hero flag in the data. Two named kinds (`arvore-natal`, `pista-gelo`) get the wider search.
- No rename of "gate" (about 60 uses): one terms line instead.
- No Default column in Decisions, no move of signatures to a build brief.
- `readStreet()` keeps its 4 m step-out. Only `addBlocker` gets the longer reach.
- `play3-off` grows by a rule in the phase gates, not by a new check in a later phase's own list.

## Code evidence used

- `walk.js:32,53`: `BODY` 0.3 m, `RIDE_BODY` 0.4 m. `walk.js:347-350`: the step-out is `freeNear(…, BODY, 4 * M, 0.1 * M)` and does nothing on null. `walk.js:825-826`: the ride uses `RIDE_BODY`. `walk.js:1038-1046`: `walk.freeNear(x, z, maxM)` returns `{ x, z }` or null; `teleport` refuses a blocked point. `walk-collide.js` `blocked`: `also` at the centre only, the rim only against outlines.
- `geo.js`: x east, z south, `S` 0.25, constants 111320 and 110574 (private). `kit.js` `composeM`: three.js Euler, so `ry` turns local +z to `(sin ry, cos ry)` in (x, z). Derived: `ry_kit = π − H`. The builder's `dressing-core.js` `propAt` (read only, in the other worktree) already matches the Frames formula.
- `check-walk.mjs:507-515`: the festas wait is the model for `--expect-play3`. Lines 60-63: refusals before the core check.
- Fountain of the Praça: way `w132951673` in `data/footprints.json`, centre about 14.2 m from the landmark point (41.55131, −8.42297), basin radius about 9.3 m. Tree edge at 10.7 m: 1.4 m clear.
- Pelicano: `cities/braga.json` monument, 5.8 m west and 1.0 m south of the `w32198178` square centroid (the report says "1 m N"; z grows south, so it is south). Basin: circle 4.55 m with lobes to about 6.0 m. At `dx` 8 the cake is 13.9 m from the fountain centre and inside the square polygon. No festas find within 60 m and no religious landmark within 120 m of the new point.
- `calendar.json`: `braga-e-natal` 2026 starts 2026-12-01, `visit.at 2026-12-01T18:30`, `place.heading_deg` 257. `listAt` puts it in `upcoming` on 2026-11-30. `sao-joao` 2026 ended 2026-06-24 and 2027 is `to-verify` with null dates. `main.js` `goThere`/`beginVisit`: `modeTime(v.time)` sets the `night` preset.

## Findings

### Majors

| ID | Result | Where / why |
|---|---|---|
| M1 (`structural-3-1`, `implementation_readiness-3-1`) | FIXED | Probe options: the pose rule is provisional in Phase 0 and Phase 1 re-derives after placement and updates `perf/budgets.json` `walk.sites` (as the builder was told). Phase 0 and Phase 1 file lists, Phase 1 Budgets line. Delta 1, 11. |
| M2 (`structural-3-2`, `codebase_details-3-1`, `design_critic-3-8`) | FIXED | Header (status line) and Review status: Phases 0–1 are in progress as `braga-070` on `feat/play3-dress`, started from Rev. 2, nothing of Phases 2–11 built; the checklist and the delta say what changed. `braga-067` is replaced everywhere (Feature id, R13, Phase 0 `feature_list.json`). The "no source file changed" line says the spec changes none. |
| M3 (`design_critic-3-1`, REOPENED) | FIXED | Verified: `walk.js:347-350` does nothing on null, and the wheel (6.3 m) and the rink (12 × 20 m) exceed 4 m. Shell additions: step-out radius extent + 2 m, no install on null, grow by `RIDE_BODY`. Phase 1 `dress-natal` step 5: step-out test inside each large solid prop. |
| M4 (`structural-3-3`, REOPENED) | FIXED | Phases table: Phase 1 listed for Phases 2, 3, 4, 5, 6, 7, 10 (8 already had it). Dependencies (now a heading) says the column lists direct dependencies and names what each phase uses from Phase 1. |
| M5 (`structural-3-4`) | FIXED | Phase gates item 7: each phase that adds a data file, chunk, action, menu item, status or scene object extends `play3-off`, with the phase named for each part. CUJ 12 points to it. |
| M6 (`structural-3-5`) | FIXED | Decisions: a reason in brackets for the rejected options of D1, D2, D4, D6, D9, D10, D13, D19, D21, D24 and D26. D21, D13 and D1 were the ones with none. |
| M7 (`design_critic-3-2`) | FIXED | Placement rule step 4: hero props (`arvore-natal`, `pista-gelo`) are never dropped; a wider search; the phase fails if none passes. `dress-natal` steps 1 and 5 assert the tree and an empty hero `dropped`. The fountain point was checked: the tree point is 14.2 m from the fountain centre, clear by about 1.4 m, so the check is expected to pass at offset 0. The general drop rule stays (round-2 scope cut). |
| M8 (`implementation_readiness-3-2`) | FIXED | Probe options: `--expect-play3`, the wait and the fault; the `play3 draw` info line. Gates 2 and 3 pass it. Phase 1 files and Budgets line. |
| M9 (`implementation_readiness-3-3`) | FIXED | New "Frames: heading, `ry`, `propAt`" block: one table, the `propAt` formula, `ry_kit = π − (H + ry)`, the meaning of `w` and `d`, named constants, and tests at 0, 82 and 90 (including `shapeHit`). Formulas checked by hand: at `H` 0 and 90 the rink hits 9.9 m along the heading and not 6.5 m across; at 82 it hits the point 9.9 m along the heading. |
| M10 (`implementation_readiness-3-4`) | FIXED | Pure core: types (`posM: { x, z }`, `shownIds: [id]`, returns `site` objects) and a four-step algorithm (tie, drop beyond `SITE_FAR_M`, join within `SITE_NEAR_M`, swap against the farthest kept site). Phase 1 tests extended. |
| M11 (`implementation_readiness-3-5`) | FIXED | Gates: a table of five pairs with `--date`, `--time`, the scene date and the scene hour (13, 23.5, 19, 23.5, 23.5), and a line that the clock time in `--date` is not the scene hour. Triples use the pair ids. Each hour sits inside its set's window (Natal lights from 17:30; bombos 17:00–20:00; peak 21:00–02:00; Enterro 21:30–00:00). |
| M12 (`implementation_readiness-3-10`) | FIXED | Souvenirs: `manjerico` is earned by 7 given taps only (`how: taps`). The Look path is cut. |
| M13 (`codebase_details-3-2`) | FIXED | Verified in `calendar.json` and `listAt`. CUJ 11 now uses the Natal row (listed as upcoming, with a visit; scene date 2026-12-01). Phase 9 `visit-no-save` keeps the São João form with the page clock at `2026-06-22T12:00+01:00`, when the 2026 row is current and the wall-clock window is open, so only the visit stops the write. The note on `beginVisit` and the scene hour is in CUJ 11. |

### Settled Major

| ID | Result | Why |
|---|---|---|
| design_critic-3-3 | SETTLED (no action) | Same scope as the recorded round-2 cut and accepted risk. |

### Nits

| ID | Result | Where / why |
|---|---|---|
| structural-3-6 | FIXED | Headings added: Dependencies, Field rules, Pure core, Browser part (and Frames). The audit checklist is cited by file path in Review status. |
| structural-3-7 | FIXED (terms line) | A sentence beside the rollout-gate line names the four uses of "gate". No rename: it would touch about 60 lines for no change in meaning. |
| structural-3-8 | FIXED | New risk R15 (public flags, `?now=`, `unreviewed=1`, localStorage). |
| structural-3-9 | FIXED (first part) | Review status no longer repeats Status or the Change log. The dense Phases 4–11 paragraphs stay: round 2 settled that their sub-lists wait for their own review round (structural-2-6). |
| structural-3-10 | CONTESTED | The Decisions table states its convention ("The default is in bold"). A Default column means a rewrite of 36 long rows with no new fact. Round 2 and round 3 found no wrong default from the layout. |
| design_critic-3-4 | FIXED | Set `natal`: the dark days 7–10 January are accepted in writing, with the reason (the source dates the market to 6 January). |
| design_critic-3-5 | FIXED | Verified (Pelicano 5.8 m west, 1 m south of the centroid; lobes to 6.0 m). `bolo-rei-gigante` moves to `dx` 8. Rules 9 and 14 re-checked on the new point. |
| design_critic-3-6 | FIXED | `dress-natal` step 1 records the `standAt` spread over centre and 8 outline points per solid prop; a spread over 0.6 m (the skirt) fails. |
| design_critic-3-7 | FIXED | `dressing-check.js`, node-only (Delta 5). |
| design_critic-3-9 | FIXED | Phase 11 files: one value in `data/calendar.json`, `heading_deg` 257 to 77. Not earlier: nothing before Phase 11 tests the facing. |
| design_critic-3-10 | FIXED | Non-Goals: the 20 residents are invented characters, and no card says they live there. |
| design_critic-3-11 | FIXED | D15, Open question 3 and the head of Phase 10: Phase 10 waits for an explicit yes. This is the one place "don't ask" does not release a default, because it relaxes a rule the owner wrote. No other phase waits. |
| design_critic-3-12 | CONTESTED | The signatures and test lists are what Phases 0–1 are built from, and the builder reads this file. A second brief would be a second copy to keep in step. The file grew by about 50 lines this round, all contract text. |
| implementation_readiness-3-6 | FIXED | `state.siteAt`, the `walk.freeNear` return shape, and the approach bearing (compass 262°) in `dress-natal` steps 2 and 4. |
| implementation_readiness-3-7 | FIXED | Step 1 uses a fresh `standAt` call and compares the mesh bounding box with the stated heights. |
| implementation_readiness-3-8 | FIXED | Phase 1 files: `perf/budgets.json`, `phase-1.json`, the tee outputs, `feature_list.json`; `git add -f` in Phase gates 6 and in Phases 0 and 1. |
| implementation_readiness-3-9 | FIXED | Browser part names `import { S } from './geo.js'`. |
| implementation_readiness-3-11 | FIXED | Pets data: `perch_m` is the height of the feet above the drawn ground in metres; `mimi` 1.1, `nata` and `lua` 0.45, others 0. |
| implementation_readiness-3-12 | FIXED | G3 says `o pilarete` is desktop only and that `check-learn` exempts it from the phone run. |
| codebase_details-3-3 | FIXED | Verified (`RIDE_BODY` 0.4 m, `walk.js:53,825`). `addBlocker` grows by `GROW = RIDE_BODY`. |
| codebase_details-3-4 | FIXED | Verified (`roads.json` ids are `wN`, `seg` per feature). `ctx.ways` concatenates by `osm` in `seg` order. |
| codebase_details-3-5 | FIXED | R10 and R11 name `frame-budget.mjs`, its test and `perf/budgets.json` as engine-shared, the divergence from Phase 0 to the sync, and the fork fault for `--site`. Phase 0 files line says the same. |
| codebase_details-3-6 | NO ACTION | The reviewer says the note is accurate. |

## Unresolved

Four things only a run can settle:

- Whether `walk.free` blocks the Praça fountain basin: `wetAt` does not block water under a drawn paving, and the basin lies in the paved square. The spec relies on the measured 1.4 m clearance, and `phase-1.json` records the distance.
- Whether the three 1 s polls in `--expect-play3` are enough for a desktop to build its second site on every run. If not, the poll count is the one number to raise.
- Whether the re-derived Phase 1 poses move far enough from the provisional ones to change a reference run. The two sets of runs stay apart on purpose.
- Whether a Natal reference run already exceeds a limit at a site (round 2, accepted: the play3 gate there fails by design).
