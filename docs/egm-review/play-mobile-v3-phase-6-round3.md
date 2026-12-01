# Goldfish Review Report

**Target:** `docs/specs/play-mobile-v3-phase-6.md` (Rev. 3, 624 lines). Round 3, Mode: REVIEW.

Scope note: the Rev. 3 cut (static pose and idle; amble, glide, step, force, blend, quiet moved to Phase 7) is a recorded scope decision. No reviewer counted it as a finding. Settled status below was applied against `play-mobile-v3-phase-6-round1-resolution.md` and `-round2-resolution.md`.

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `design_critic` | completed |
| `implementation_readiness` | completed |
| `codebase_details` | completed |

Note: `codebase_details` found no `.git` in the worktree, so it could not check the merge SHAs (`12372a2`, `f949bba`, `2f1fdf3`), the `git merge-base` claim or `9df0bb0`. `implementation_readiness` did not read `streetscape.js`, `people.js`, `walk-collide.js`, `kit.js`, `landmarks.js`, `check-pt.mjs` and most `data/*.json`. It took claims about them from the spec. The other two reviewers checked those files.

## Summary

| | Count |
| --- | --- |
| Blocker (unsettled) | 0 |
| Major (unsettled) | 8 (3 are REOPENED) |
| Major settled by a recorded decision | 2 |
| Nit | 24 (after deduplication) |

**Clean: NO.** Eight Majors are open. No Blocker.

## Prioritized Findings (Blockers -> Major -> Nits)

### Blockers

None.

### Majors (unsettled)

### Gate 4 step 3 contradicts the `shown()` hysteresis - Severity: Major
* **Reviewer Lens:** `design_critic`, `implementation_readiness`, `codebase_details` (all three agree)
* **Affected Scope:** lines 208, 564, 573 (Gate 4 step 3, `shown()`, Gate 1c)
* **Discrepancy Description**: Step 3 teleports through the residents and asserts `state.shown` equals the count of residents within 60 m. `shown()` keeps pets already shown out to 66 m (`HIDE_M`), and the list carries over between stops. Tareco and Mimi are 62.0 m apart, so after the Tareco to Mimi stop `shown` is 2 where the data count is 1. This fails deterministically at stop 2. Bobi to Piloto (63.2 m) falls in the same band. Mel to Bobi is 60.000 m, so `<` against `<=` and float rounding decide the result. The tour order and the projection used for the expectation are not stated.
* **Rationale & Recommendation**: Assert a bracket: every resident within 60 m minus a margin is shown, and none beyond 66 m plus a margin is. Or reset the list before each stop. Fix the tour order. Pin the band pairs in a Gate 1c unit test.

### Gate 7 camera geometry cannot give the stated 3 to 4 m - Severity: Major
* **Reviewer Lens:** `implementation_readiness` (M2), `design_critic` (M3, camera part)
* **Affected Scope:** lines 101, 103, 579 (CUJ P6-3, Gate 7)
* **Discrepancy Description**: The camera is 4.6 m behind the head (`walk.js:37`). The walker stands 1.6 to 2.6 m beyond the pet. Facing the pet, the camera is 6.2 to 7.2 m away. Facing away, it is 2.0 to 3.0 m away and the pet is behind the camera. The spec says 3 to 4 m. The walker yaw, pitch and body occlusion are not given. A related Nit: CUJ P6-1 says Bolinha is "5 m behind" the walker. She is 5.1 m behind, so about 0.5 m behind the camera and out of frame.
* **Rationale & Recommendation**: Name the camera pose directly, or give the walker offset, the `walk.turn(yaw, pitch)` values and the resulting distance. State what happens when the walker body hides the pet. Assert Bolinha through `state`, not through the frame.

### Gate 8 relative rule demands an exact `+1` call across two page loads - Severity: Major, REOPENED (round 2 B1, FIXED)
* **Reviewer Lens:** `design_critic` (M2)
* **Affected Scope:** line 584 (Gate 8), related to Gate 4 settle note
* **Discrepancy Description**: Round 2 B1 rewrote Gate 8 and was marked fixed. The new rule compares the `calls p50` of a pets run and a reference run and expects exactly +1. `perf/budgets.json` documents run-to-run variance, and traffic or crowd calls can differ between loads. The spec itself concedes that `--expect-play3` can settle before the pets arrive at `p-natal`, and the answer is "repeat the run". That is a manual retry on the gate that decides G6.
* **Rationale & Recommendation**: Make the exact assertion on the `info ... play3 draw` line (1 call, 144 x `shown` triangles). Treat the p50 delta as a tolerance band or as informational. Record a failed settle as "rerun", not "pass".

### Pre-compile assertion is ambiguous and can fail for unrelated reasons - Severity: Major, REOPENED (round 2 M9, FIXED)
* **Reviewer Lens:** `design_critic` (M5); `implementation_readiness` (Nits 2 and 3); `codebase_details` (N8)
* **Affected Scope:** lines 311, 431, 571 (Gate 4 step 1, R1)
* **Discrepancy Description**: Round 2 M9 specified `renderer.compile(scene, camera)` and a `pets-v1` program count, and was marked fixed. Three gaps remain. (1) The gate says the `renderer.info.programs` count "equals `state.programs` at the compile". That is the total of all programs. Crowd, dressing and shadow parts can add programs during 300 frames, so equality can fail with no pets cause. (2) The group is hidden while the street is not ready (line 431). The spec does not say that group and mesh are visible during the compile, and `compile` may skip invisible objects. (3) `compileMs` also includes unrelated programs.
* **Rationale & Recommendation**: Count only programs whose `cacheKey` contains `pets-v1`, before and after. State that group and mesh are visible during the call and restored after. Say what `compileMs` measures.

### Gate 5 and `check-hud.mjs` edits for the Amigos section are under-specified - Severity: Major, REOPENED (round 1 codebase_details-1-3 and round 2 M5, both FIXED)
* **Reviewer Lens:** `implementation_readiness` (M6), `codebase_details` (M3)
* **Affected Scope:** lines 445, 533, 577
* **Discrepancy Description**: The spec names `MO_SECS_PETS` only. `gateMochila` also compares titles by position with `MO_HEAD[lang][i]` (`check-hud.mjs:1933`), so a `MO_HEAD_PETS` is needed. It compares counts with an explicit `want` object (`:1937-1938`) that does not name `friends`. It takes only `G`, so the spec does not say how it learns that the state is `mochila-pets`. `MO_SECS` has other users (`:2150`). `moLayout` slot checks will now include 20 `?` tiles. The `n0 === nOpen && n0 === nShut` check on `scene.children.length` (`:1911`, `:2087`) is unsafe for `play3=mochila,pets`: `pets` implies `dress`, and both groups join the scene asynchronously after `n0` is read.
* **Rationale & Recommendation**: List each edit: `MO_SECS_PETS`, `MO_HEAD_PETS`, the state parameter, the `want` counts, the order assert, the `moLayout` run. Wait for `play3.pets` and `play3.dressing` before reading `n0`, or exempt both groups.

### Group and mesh share the name `pets`, so two gates test the wrong object - Severity: Major
* **Reviewer Lens:** `codebase_details` (M2)
* **Affected Scope:** lines 431, 571, 578, 579 (Gate 4 step 1, Gate 6, Gate 7)
* **Discrepancy Description**: `scene.getObjectByName('pets')` returns the group, found before its child. The assert "the mesh `pets` has `castShadow` false" reads the group, whose default `castShadow` is false, so it passes whatever the mesh does. The Gate 7 `mesh.visible = false` toggle may hit the group. The dressing group avoids this: its children are named `dress-<id>`.
* **Rationale & Recommendation**: Name the mesh `pets-mesh`. Fetch it through the group in the gates. Keep `getObjectByName('pets')` for the "absent when off" assert.

### `state.pets` and the core `pet` disagree on units and shape - Severity: Major
* **Reviewer Lens:** `implementation_readiness` (M4)
* **Affected Scope:** lines 206, 430, 432-433
* **Discrepancy Description**: Line 206 says a pet holds `x, z` in metres and `y` in scene units. Line 430 says `state.pets` holds `{ id, x, z, y, pose, slot }` in scene units. The spec does not say whether `state.pets` is the same object or a mapped copy, or whether `pose` is an index or a name. Gate 4 compares `pet.y` and `slot` from it. The walker position source for `shown()` is not named (`walk.position`, scene units, `/ S`).
* **Rationale & Recommendation**: Define `state.pets` as a read-only mirror `{ id, x, y, z, pose: index, slot }` in scene units. Name `walk.position` and the `/ S` conversion.

### The "fixed" shader steps depend on shape geometry that step 1 leaves open - Severity: Major
* **Reviewer Lens:** `implementation_readiness` (M1)
* **Affected Scope:** lines 54, 242, 250-252, 284-288 (P6-D13, shader steps)
* **Discrepancy Description**: P6-D13 leaves the pose and shape formulas to the builder, with Gate 7 as the judge. That is a recorded decision (round 2 M12). The finding is narrower. Steps 2 and 4 are stated as fixed, and their numbers need deterministic geometry that is not given. The reference leg is 0.25 m but `L` varies per breed (0.135 teckel, 0.306 cat). The spec does not say that the body, neck, head, ears and tail shift by `L - 0.25`, or that the legs stretch. It does not say how `ls` scales z for the neck, head, snout and the anchors. The fixed idle pivots are literals in unshifted coordinates: the ear pivot `(+-0.0525, 0.68, 0.36)` and the tail pivot `(0, 0.46, -0.30 ls)`. On a teckel the ear rotates about a point about 0.115 m off its box. The spec does not say whether the idle frame is pre-shape or post-shape. `EARS` droop and size, `TAILS` lift and length have no stated use. The tip curl is "may add" (line 252). The `-1` sentinel is only partly specified.
* **Rationale & Recommendation**: Add one fixed "shape transform" paragraph: y-shift by `L - 0.25`, leg stretch, z-scale by `ls`, ear size, snout length. State that the idle pivots are expressed after that transform. State the use of the `EARS` and `TAILS` factors. Decide the tip curl now. Keep the pose rows as the prototype.

### Majors settled by a recorded decision (not counted)

* **Gate 7 is a self-graded visual judgement of the largest risk (R2)** (`design_critic` M3, first part). This is P6-D13 and round 2 M12 (shader as a prototype with a human-read gate). Settled at the same scope. The camera arithmetic part of M3 is carried by the camera Major above. The suggested objective checks (side-on orthographic render, CPU mirror of the pose formulas) are an option for the owner, not a finding.
* **Pets sit on crowd lanes; 8 of 20 centres are within 1.0 m of a street line; R6 rated low** (`design_critic` M4). This is round 2 M14: accepted as a known visual risk (R6), with the count measured and committed. Settled. The reviewer's new point is that Tareco is the first pet in CUJ P6-1 and sits 0.5 m from a lane on the walker's path. The owner may want to re-rate R6. It does not reopen M14.

### Nits

1. **Gate 4 step 3 tour list** (`implementation_readiness`): the list that "covers all 20 ids" is asserted in a unit test, but would live in `check-hud.mjs`, which runs browsers on import. Put it in an importable module (`pets-check.js` or the script's `SEEDS` order).
2. **Ear twitch length** (`design_critic` N4, `codebase_details` M4): line 288 says "about 0.2 s every 9 s". With `pow(max(0, sin(0.7 t + 5 ph)), 20)` the pulse is above half peak for about 0.75 s and above 10 % for about 1.3 s. The 9 s period is right. The reviewer `codebase_details` rated this Major. I set it to Nit: it is a wrong number in prose, Gate 7 does not judge it, and it blocks no build step. Fix the text or raise the exponent.
3. **Metres projection for unit tests** (`implementation_readiness` M5, downgraded): Gate 1c needs metres for the three budget poses. The spec does not name `toM` from `place-pets.mjs`. `design_critic` checked that the script projection equals `src/geo.js`. Name `toM` and add a check that `project(lat, lon) x 4` matches `toM` within 0.05 m.
4. **Mimi `start` clearance** (`implementation_readiness`, `codebase_details`): line 403 says 68.5, the evidence (`phase-6-placement.txt`, tables 1 and 2) says 68.4.
5. **Amigos detail div** (`codebase_details` N1): the render block lacks `sec.s.append(sec.d)` (every other block has it, `mochila.js:151, 208, 234, 245, 258`). Without it `fillDetail` has nowhere to write.
6. **Wrong CSS class** (`codebase_details` N2): line 442 uses `mo-line` (the stamps class, `mochila.js:199`). The detail line uses `mo-empty` (`mochila.js:161, 181`; `check-hud.mjs:1962`).
7. **Reduced-motion helper** (`codebase_details` N9): Gate 4 step 5 needs a change to `play3Open`, which builds its own context through `newCtx` (`check-hud.mjs:2603`). The Files row does not list it.
8. **`quietNear` text and monuments** (`codebase_details` N4): the world list says one monument. `place-pets.mjs:156-159` makes a 6.5 m circle for each of two (`fonte-pelicano`, `sao-vicente`).
9. **Carriageway filter** (`codebase_details` N5): the script skips `cls.noCar` classes and ignores the `t.nocar` flag that `road-network.js:204` honours. Unclassed kinds use the `residential` width. State it or accept it as a conservative proxy.
10. **`yawToward` fallback** (`codebase_details` N6): returns 0 when no street line is within 60 m (`place-pets.mjs:322`). P9 makes this unreachable today. The Yaw paragraph (line 341) is silent.
11. **Parent pointer gaps** (`design_critic` N8, `codebase_details` N7): no pointer covers the 5 000 B chunk limit against 7 000 B in the parent (`play-mobile-v3.md:1101`), `home_m` 1 to 5 against "at most 6" (parent line 589), the screenshot gate over all 20 pets against "a cat and three breeds", and `iAnim` becoming `iPose`.
12. **Rev. 2 formulas live only in git** (`design_critic` N1): `9df0bb0` and the three merge hashes cannot be checked from the spec, and `codebase_details` could not check them either. Copy the start formulas into an evidence appendix.
13. **G4 against E5** (`design_critic` N2): G4 says Phase 7 reads the schema "without change". P6-D10 says Phase 7 may add a perch, and E5 rejects `perch_m`. Allow an optional `perch_m` now, or say Phase 7 relaxes E5.
14. **P6-D5 rejection overstated** (`design_critic` N5): only shown pets need blockers (2 to 4, cap 8 or 16), not 20. State the real costs: walker trapping at the start lane and fighting `freeNear`.
15. **E9 trigger** (`design_critic` N6): E9 flips on `glossaryTotal >= 117` only. If Phase 5 lands with another total, it stays a notice. Also flip it when any of the 17 ids is present or the `animais` category exists.
16. **Twenty unmet tiles ship until Phase 7** (`design_critic` N7): "0 of 20", identical `souvenir` glyphs, hints "Meet 5 pets". Say so in Risks and say what ships if Phase 7 slips.
17. **Unpinned claims** (`design_critic` N9): G1 "no more than 4 pets within 60 m" has no gate. `pets` implies `dress`, so pets-only players load the dressing chunk and `dressing.json`; state the byte cost. Deferred-table cells cite round 2 ids with the meaning only partly inline.
18. **Gate 4 step 4 extents** (`implementation_readiness` Nit 4): `dressing.placement()` returns `{ r, w, d, ry }`. State that `w` and `d` use half the diagonal and that the circle radius is `home_m`.
19. **Wait per stop** (`implementation_readiness` Nit 5): no wait duration after the teleport. `y` and `slot` need more than one 0.25 s tick plus lanes.
20. **Tie-break in `shown()`** (`implementation_readiness` Nit 6): no rule for equal distances over the cap. Add "lower index wins".
21. **`speciesOf` undefined** (`implementation_readiness` Nit 7, line 442): define it through `petsDoc.breeds` and `residents`.
22. **Evidence and edit rows** (`implementation_readiness` Nit 9): `data/lt-exceptions.json` edit is conditional ("no edit if no match"). The Gate 4, Gate 8 and `cpuMs` outputs have no `phase-6-*` filename. The `feature_list.json` and `claude-progress.md` row content is unspecified.
23. **V5 minimum** (`implementation_readiness` Nit 10): add a repeatable pass line for V5 (a lying pet is distinguishable from a sitting one at the same camera). Decide the tip curl (shared with the shader Major).
24. **`dressingLoad` and `pets-v1` count assertion** are covered in the compile Major above (not separate).

## REOPENED flags

1. Gate 8 relative `+1` rule: round 2 B1, FIXED, repeats in a new form (variance and settle race).
2. Pre-compile program count and visibility: round 2 M9, FIXED, repeats with total-programs equality and group visibility.
3. `gateMochila` and `check-hud.mjs` Amigos edits: round 1 codebase_details-1-3 and round 2 M5, both FIXED, repeat with the titles array, the `want` counts, the state parameter and the scene-children check.

## Not checked

The merge SHAs, the `git merge-base --is-ancestor` claim and commit `9df0bb0` could not be checked (no `.git` in the worktree). Nothing was run in a browser. All findings come from reading code, data and evidence.
