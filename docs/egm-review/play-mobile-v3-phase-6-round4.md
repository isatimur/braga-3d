# Goldfish Review Report

**Target:** `docs/specs/play-mobile-v3-phase-6.md` (Rev. 4, lines 1-683). Round 4.

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `design_critic` | completed |
| `implementation_readiness` | completed |
| `codebase_details` | completed |

Settled list applied: `play-mobile-v3-phase-6-round{1,2,3}-resolution.md`. The reviewers also read it. No finding below repeats a CONTESTED item or a recorded scope cut, default or accepted risk. Two findings touch FIXED items and are flagged.

**Counts (unsettled):** 0 Blockers, 2 Majors, 17 Nits (18 reported, one duplicate merged). **Clean: no** (2 unsettled Majors).

## Prioritized Findings (Blockers -> Major -> Nits)

### Gate 8 relative band is asymmetric against its own noise; p-day arms are not like-for-like - Severity: Major - REOPENED
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** Gate 8, lines 637-640 (P6-D6 / round 2 B1, round 3 M3)
* **Discrepancy Description**: The true pets delta is +1 call. The spec says loads differ by "a call or two". The rule passes only if median(pets) minus median(ref) lies in [0, +2], with no rerun, because "pets only add". That holds in code and not in the measurement: the measured delta is +1 plus the difference of two noisy medians of three. A swing of -1 or -2 fails a correct build. The p-day arms also differ by more than the pets. The reference has no `--expect-play3`, while the pets arm has it. In `check-walk.mjs:579-595` that flag adds a first-draw wait and at least 3 s of settle, up to 60 s. Only the pets arm gets that time, so "the delta isolates the pets" (L637) is false at the two p-day cells (start, `se-braga`).
* **Rationale & Recommendation**: REOPENED: Gate 8 relative rule, FIXED in round 2 B1 and round 3 M3. This round finds a new defect in the same rule (the lower bound and the settle confound). Make the band symmetric around +1 (for example [-1, +3]), or drop the median delta and judge the absolute limits plus the exact `info play3 draw` rule, which has no noise. Give the p-day reference an equal settle, or state the confound and widen p-day. State the phone headroom at p-day (167 baseline, 191 limit), so the absolute rule stays the real gate. A gate that cannot be rerun costs 24 invocations per attempt.

### Ear row of the shape transform is ambiguous about which pivot it uses - Severity: Major - related to round 3 M8 (judged not a strict repeat)
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 261, 268-270, 273 (Shape transform), Gate 1h
* **Discrepancy Description**: The table row for parts 4 and 5 says scale and roll "about the pivot `Pe` below", then "`y + dL` and `z + dz`". `Pe` is `(sgn x 0.0525, 0.68 + dL, 0.36 + dz)`, already shifted. A reader can scale and roll about the shifted `Pe` and then add `dL` and `dz`, which shifts the ear twice (0.115 m too high on a teckel). Line 270 says `PIVOTS.ear` is unshifted, but the row does not say which one the shape step uses. Gate 1h's CPU mirror checks body, legs, head and tail, not the ears, so only Gate 7 screenshots would catch it.
* **Rationale & Recommendation**: Round 3 M8 fixed the unshifted pivot `y`. This gap is a different defect in the same section (ear row wording and an untested part), so I did not mark it REOPENED. The caller may treat it as one. Write: "scale and roll about the unshifted `PIVOTS.ear` (sign applied to x), then add `dL` and `dz`; the shifted `Pe` is for the idle step only". Add a Gate 1h ear assertion: the ear base centre lands at the shifted `Pe` for all 11 breeds, and the ear box bottom stays on the head top.

### Reduced motion freezes the idle at a seed-dependent non-neutral phase - Severity: Nit
* **Reviewer Lens:** `design_critic`, `implementation_readiness` (merged)
* **Affected Scope:** lines 50 (P6-D7), 109, 315-320
* **Discrepancy Description**: With `uPetTime` at 0 the idle terms are not zero. Breath is 0.005 sin(ph). Tail sway is 0.18 or 0.25 times sin(ph). The ear twitch is 0.25 times `pow(max(0, sin(5 ph)), 20)`. Some pets hold an ear up to 0.25 rad off and tails sit off-axis. P6-D7 says "no twitch".
* **Rationale & Recommendation**: Multiply the idle by a uniform (`uPetIdle`, 0 under reduced motion), or reword to "the idle freezes at its phase-0 offsets", or accept it in writing.

### Gate 4 step 1 "exactly one `pets-v1` program" is exposed to governor and shadow state - Severity: Nit
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 340, 612, 652 (R1)
* **Discrepancy Description**: The program key includes shadow and light state. `walkProfile.apply()` and `atmosphere.setShadowEvery(2)` run in `onEnter`, and the governor can change shadow level. The spec blames a second program only on night lights or R1. A shadow or governor change would be misread as R1, and R1's fix would not cure it.
* **Rationale & Recommendation**: Freeze the governor for the assert (as `check-walk` does) or record governor and shadow state beside the program counts.

### Gate 4 step 3 `walk.free(x, z)` assert duplicates `teleport` - Severity: Nit
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** line 615 (`walk.js:1020`, `:1090`)
* **Discrepancy Description**: `teleport` returns false when `collider.blocked(x, z, BODY)` is true, and `free` is `!collider.blocked(...)`. The two asserts are one test.
* **Rationale & Recommendation**: Keep one. A useful extra test is `walk.free` at the home-circle edge points, or a note that the walker stands on the pet by design (R5).

### E9 threshold of 117 is brittle - Severity: Nit
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 176, 192, R8
* **Discrepancy Description**: `glossaryTotal >= 117` assumes 22 plus exactly 95 entries. An unrelated glossary change can flip E9 to an error, and `check-play3 --strict` is in `verify`. A Phase 5 with no ids and a total under 117 never fails.
* **Rationale & Recommendation**: Trigger on id presence plus a Phase 5 marker once one exists, or name the owner of the constant. (Round 3 nit 15 already fixed the trigger in part; this is the residual.)

### "No console error" is ambiguous against the harness and the missing art - Severity: Nit
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** line 612; Gate 5 `mochila-pets`
* **Discrepancy Description**: `check-hud.mjs` collects only `pageerror`. `assets/mochila/cat.webp` and `dog.webp` do not exist, so the `mochila-pets` state makes two expected failed image requests that hit the glyph fallback.
* **Rationale & Recommendation**: Say "no `pageerror`" and note the two expected failed requests until the art lands.

### V5 pass line has no margin and depends on camera angle - Severity: Nit
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** line 634 (Gate 7)
* **Discrepancy Description**: The r ratio per species has no stated margin. The result depends on camera obliqueness (+40 or +70 degree candidates) as well as pose, so a small-margin pair can false-fail.
* **Rationale & Recommendation**: Record the margin and say whether a narrow pass counts, or fix one beta for the V5 frames.

### Gate 7 camera-distance and `walk.free` units are mixed - Severity: Nit
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 632, 634
* **Discrepancy Description**: `P` and `debug.camera.position` are in scene units. The asserts "[2.9, 4.1] m" and "`walk.free` every 0.5 m" never say to convert with x4 and /4.
* **Rationale & Recommendation**: State "distance x 4 in metres" and "step 0.5 x S scene units".

### Where `state.pets` is built is unassigned - Severity: Nit
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 200-212, 461
* **Discrepancy Description**: Line 212 says the mirror is "defined in `pets-core.js`", but the export list (200-207) has no function that builds it.
* **Rationale & Recommendation**: Name it (for example `mirror(pets)`) in the export list and Gate 1, or say it is a getter in `createPets`.

### Per-instance attribute layout is only implied - Severity: Nit
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** line 117
* **Discrepancy Description**: `iShape` (vec4), `iLook` (vec4), `iPose` (float), the capacity `cap` and `DynamicDrawUsage` are not stated. The spec only says to copy the `makePool` pattern.
* **Rationale & Recommendation**: Add one line with item sizes, `InstancedMesh(..., cap)` and the usage on all buffers, including `instanceColor` and the matrix.

### Group visibility between 0.25 s ticks is underspecified - Severity: Nit
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 462-463
* **Discrepancy Description**: `group.visible` is written every `update`, yet `walk.state.lanes` is read only every 0.25 s. The spec does not say to cache the result between ticks.
* **Rationale & Recommendation**: Keep a `ready` flag from the last tick and set `group.visible = walk.active && ready` each frame.

### Pose-site wording in Gate 1c and Gate 8 is imprecise - Severity: Nit
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** line 603 against `perf/budgets.json`
* **Discrepancy Description**: The spec says "three pose-site poses of the budgets walk". `walk.sites` holds `praca-republica`, `avenida-central` and `se-braga`. The start is `walk.probe.start`.
* **Rationale & Recommendation**: Reword as "`probe.start` and the sites `avenida-central` and `se-braga`", with x and z times 4 for metres.

### The compile call is scene-wide - Severity: Nit
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 340, 643, R1
* **Discrepancy Description**: `renderer.compile(scene, camera)` uses `scene.traverse` (r186), so it builds every pending program, and the stall hits all `play3=pets` players at walk entry. The 400 ms trigger bounds it.
* **Rationale & Recommendation**: Name that side effect in R1.

### Wrong line references for `FOV` and the camera constants - Severity: Nit
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** lines 122, 634
* **Discrepancy Description**: `FOV = 62` is at `walk.js:33`, not `:34` (that is `LOOK`). The range `:28`-`:41` misses `TILT` at `:42`, which the "0.3 rad above level" claim uses.
* **Rationale & Recommendation**: Cite `:33` and `:28`-`:42`.

### Wrong line reference for `FESTAS_CLOCK` - Severity: Nit
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** line 479 (Gate 5 edit 3)
* **Discrepancy Description**: The declaration is at `check-hud.mjs:1659`, not `:1665`. `MOCHILA_SEED` is at `:1676`.
* **Rationale & Recommendation**: Cite `:1659`.

### "As the dressing does" is not what `dressing.js` does - Severity: Nit
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** lines 124, 462-463 against `dressing.js:173`-`:181`
* **Discrepancy Description**: The dressing hides its group only when `walk.active` is false. When `lanes` is 0 it returns, and sets `visible = true` only after that check. The pets design hides the group while `lanes` is 0, which is a new rule.
* **Rationale & Recommendation**: Reword the contract row: "same active and lanes guard; pets also hide the group while `lanes` is 0".

### Projection note omits the `cos(lat0)` factor - Severity: Nit
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** line 210 (`geo.js:23`-`:25`, `place-pets.mjs:55`)
* **Discrepancy Description**: The spec says "111 320 and 110 574 m per degree". The code scales lon by `cos(lat0) x 111 320` (about 83.3 km per degree at 41.55 degrees). A Gate 1c mirror written from the text is wrong in x by about 25%.
* **Rationale & Recommendation**: Add "lon scaled by cos(41.5503 degrees)" or cite `geo.js:23`-`:25`.

### No parent pointer for the per-pet triangle count - Severity: Nit
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** Pointers, lines 667-683, against `play-mobile-v3.md:1101`
* **Discrepancy Description**: The parent's row 6 says "1 200 / 2 400 triangles" (150 per pet). Phase 6 uses 144 per pet (1 152 and 2 304 at the caps). P6-P11 records the chunk ceiling only.
* **Rationale & Recommendation**: Add a clause to P6-P2 or P6-P11 that the row becomes `144 x shown`.

### `placement()` returns `r: null` for rectangles - Severity: Nit
* **Reviewer Lens:** `codebase_details` (observation)
* **Affected Scope:** Gate 4 step 4 (`dressing.js:198`)
* **Discrepancy Description**: The step says to use `hypot(w, d) / 2` for rectangles. A builder who tests `r !== undefined` gets null and fails.
* **Rationale & Recommendation**: Say "test `r != null`".

## Checked and sound (all three lenses)

Code anchors in `main.js`, `walk.js`, `dressing.js`, `people.js`, `streetscape.js`, `mochila*.js`, `check-hud.mjs`, `check-play3.mjs`, `check-pt.mjs`, `check-walk.mjs`, `place-pets.mjs` and three r186 (`compile`, `cacheKey`, `USE_INSTANCING_COLOR`) match the spec apart from the line references above. Hand recomputation of the start, `avenida-central` and `se-braga` distances, the shape maths, the twitch timing and the time wrap agree with the spec. The 20-resident table and the evidence clearances agree with `phase-6-placement.txt`.
