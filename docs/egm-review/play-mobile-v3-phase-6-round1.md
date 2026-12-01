# Goldfish Review Report

**Target:** `/Users/timur_isachenko/Dev/braga-3d-wt-play3/docs/specs/play-mobile-v3-phase-6.md` (full file, Rev. 1). Mode: REVIEW, round 1.

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `design_critic` (egm:egm-design, feature-spec-standard) | completed |
| `implementation_readiness` (egm:egm-implementation-readiness, implementation-readiness-standard) | completed |
| `codebase_details` (egm:egm-codebase-details, no standard) | completed |

Counts (as reported, ids kept per reviewer): Blocker 2, Major 25, Nit 12. Clean: no (Blockers and Majors present).
Overlaps are marked "see also". After dedup the distinct root causes are about 18 Majors.

## Phase 5 dependency and E9 (all three reviewers agree)

- Phase 6 has no runtime read of Phase 5. Only the data word ids (`word`, `glossaryIds`) link to it, and only Phase 7 renders them.
- E9 can be a notice until Phase 5 lands, and it should be. `check-play3.mjs` (lines 132-160) already has a notice class: it prints `note:` and exits 0, even under `--strict`.
- The spec says the opposite. R10 (line 397) says "E9 fails by design", yet Gates 1(c), 2 and 3 (lines 372-375) need exit 0 and a passing `verify`. These cannot all hold before Phase 5 merges.
- Today `data/learn.json` has 22 glossary entries and none of the breed or coat ids (`gato`, `gata`, `cao`, `cadela`, `podengo`, `rafeiro`, six colours, `tigrado`, `malhado`, `tricolor`).
- Recommendation: E9 emits one notice naming the missing ids while `glossaryIds` is null or incomplete. It becomes an error once Phase 5 is merged (record the flip as a parent pointer). Change the header (line 5) and the Phases row to "1; 5 for E9 as an error". Add a Gate 1 fixture for both modes.

## Prioritized Findings

### Blocker

### implementation_readiness-1-1 - Severity: Blocker
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 106-126, 132-143, 252-259, 336-357
* **Discrepancy Description:** The spec gives only seeds (anchor, east and south metres). `data/pets.json` needs final `at: [lat, lon]`, `yaw_deg` and `perch` for 20 residents. The snap rule "still has to run in a browser" and runs "by a person or script". No script, command or file is named, and the Files table has no placement tool. The lat/lon to scene conversion, the `foot` geometry source, the search direction along a feature and the tie-break are unstated. The "17 m, 9 m, 16 m" distances (line 259) cannot be reproduced.
* **Rationale & Recommendation:** The data cannot be derived from the text. Add a placement script (for example `scripts/pets-place.mjs`) to the allowlist with inputs and outputs, or ship the 20 final values as literals. Fix the search direction and tie-break. (see also design_critic-1-7)

### implementation_readiness-1-2 - Severity: Blocker
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 372-375 against 397 (Gates 1c, 2, 3 against R10); also lines 130, 142
* **Discrepancy Description:** Gate 1(c) needs "the real data passing" E9, but the Phase 5 ids do not exist. The gates cannot be met before Phase 5 ships. `check-play3.mjs` has no glossary reader, and the source of `glossaryIds` is not stated.
* **Rationale & Recommendation:** See the Phase 5 section. Make E9 a notice until Phase 5 lands, name `data/learn.json` `glossary[].id` as the source, and add fixtures for `glossaryIds` null (notice) and present-but-missing (error). (see also codebase_details-1-5)

### Major

### design_critic-1-1 - Severity: Major
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 105-126, 130, 272, 343, 348
* **Discrepancy Description:** `ctx = { people, finds, solids, start, roads, glossaryIds, bbox }` is described only for `solids`, `finds` and `people`. The sources of `glossaryIds`, `start`, `roads` and `bbox`, and the handling of a missing `glossaryIds`, are not given.
* **Rationale & Recommendation:** Name each source (roads from `data/roads.json`, start from the walk start, bbox from the city config). Treat missing `glossaryIds` as the E9 notice case. (see also implementation_readiness-1-6)

### design_critic-1-2 - Severity: Major
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 138-141 (E6-E8) against 9, 15, 124, 164
* **Discrepancy Description:** E6-E8 validate only the home centre `at`. Pets amble anywhere within `home_m` (3 to 6 m), so the circle can cross a minor road, a prop edge, another pet's circle or a find. `walk.free` blocks water and blockers but is not shown to exclude the carriageway. The amble check tests only the target and midpoint, so a 5 m leg can cross a thin blocker. Gate 4 step 3 asserts positions only at start and rest.
* **Rationale & Recommendation:** Add `home_m` to the E6, E7 and E8 clearances, or require every amble target and leg sample (for example every 0.5 m) to be `free`, off the carriageway and not roofed. Add a unit test and a gate that runs ambles.

### design_critic-1-3 - Severity: Major
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 124, 314-332 (Mimi 1.1 m, Nata 0.45 m, Lua 0.45 m)
* **Discrepancy Description:** Three cats are perched on a "sill" or "bench" with `perch_m` > 0, but no support geometry is cited. `y` becomes `standAt.y + perch_m × S`. Without a real support they float. Gate 4 step 3 tests the formula, not the world.
* **Rationale & Recommendation:** Cite the support (building edge or bench id) for each perched resident, add an E-rule and a screenshot assertion, or cut `perch_m` or add a small solid.

### design_critic-1-4 - Severity: Major
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 162, 164-165, 266
* **Discrepancy Description:** The pet object has no gait-phase field, so gait may jump when instance slots reorder. `step` runs only for shown pets, so a pet leaving the 60 m radius freezes mid-amble and resumes stale. No hysteresis for entering or leaving the shown set or the cap, and no fade for pop-in.
* **Rationale & Recommendation:** Add `gait` to the `pet` shape now (Phase 7 is told the shape will not change). State freeze, reset and pop behaviour. Add hysteresis (for example show at 60 m, drop at 66 m). (see also implementation_readiness-1-10)

### design_critic-1-5 - Severity: Major
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 13, 103, 290-333, 376
* **Discrepancy Description:** Bom Jesus and Sameiro are 4-5 km outside the old town. The tour uses `walk.teleport`, but nothing shows the walk collider, `lanes` and `standAt` cover those places or that a player can walk there. Four of 20 residents may be dead content, and Amigos 0/20 promises friends the player cannot meet.
* **Rationale & Recommendation:** Cite street-data coverage per zone and state reachability, or move those residents.

### design_critic-1-6 - Severity: Major
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 35-49, 312, 336-345
* **Discrepancy Description:** The standard requires an evaluation of alternatives with concrete trade-offs. The "Rejected" column holds bare labels. Key alternatives are not weighed: per-pet skinned or GLB meshes against the parametric instanced shader, CPU pose against vertex-shader pose, reuse of the crowd-dog pool, pose table against baked pose geometry.
* **Rationale & Recommendation:** Add an Alternatives section with one concrete trade-off per option (triangles, bytes, draw calls, effort).

### design_critic-1-7 - Severity: Major
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 122, 259
* **Discrepancy Description:** Placement distances "checked on 2026-12-01" cite no evidence file or command. `at` values are "final after the snap rule", but the snap has not run, so the shipped coordinates do not exist.
* **Rationale & Recommendation:** Cite the evidence or mark the numbers "not yet verified". (see also implementation_readiness-1-1)

### design_critic-1-8 - Severity: Major
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 16, 168, 378-382
* **Discrepancy Description:** The phone margin (about 19 calls, Gate 7 "at most 170") rests on a baseline that Phases 2-5 can change; there is no re-measure trigger. The budget file has no frame-time limit for the first-frame compile (R1). `uPetTime` is an unbounded float32 and `sin(16 × uPetTime)` loses precision over hours.
* **Rationale & Recommendation:** Re-measure the baseline at implementation time. Wrap `uPetTime`. State how the first-frame compile is bounded.

### implementation_readiness-1-3 - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 118, 292-306
* **Discrepancy Description:** The breed table has no `word.m` or `word.f` column. The parent (line 663) names only `gato`, `castro-laboreiro`, `podengo`. The implementer must invent ids for 8 breeds.
* **Rationale & Recommendation:** Add the column. Default breeds without their own word to `{ m: "cao", f: "cadela" }`, and say which ids are Phase 5 additions. (see also codebase_details-1-6)

### implementation_readiness-1-4 - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 121, 312-334
* **Discrepancy Description:** No `collar` column. Cat collars are left open and the red band is visible. `shy` has no stated type, and `perch_m` appears only in prose.
* **Rationale & Recommendation:** Add `collar`, `shy` (boolean) and `perch_m` columns, or state "no cat has a collar".

### implementation_readiness-1-5 - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 121-122, 143, 254, 310, 315
* **Discrepancy Description:** `mid-DDS` (Mimi) is an invented midpoint, but `seed` is `{ anchor, dx, dz }` with one anchor, and E10 requires a real id. `zone` (a label) is conflated with the seed anchor. `ctx` does not supply the id sets E10 needs.
* **Rationale & Recommendation:** Add a `seed.from: [id, id]` form or give Mimi one anchor. Add `anchors` to `ctx`.

### implementation_readiness-1-6 - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 128-143, 130
* **Discrepancy Description:** `roads: …` is elided. The shape, unit and source of `bbox`, `start`, `solids` (`propAt`, `solid_r`) and the `roads.json` classes are not stated. Gate 1(c) cannot be written without a fixed `ctx`.
* **Rationale & Recommendation:** Fix the `ctx` schema with sources and units. (see also design_critic-1-1, codebase_details-1-12)

### implementation_readiness-1-7 - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 103, 263-264, 272, 343-344
* **Discrepancy Description:** The spec passes `petsDoc: () => petsDoc` (a getter), but `mochilaModel` reads `petsDoc.residents` as an object (`mochila-core.js:61`, `:95`), and `mochila-core.js` is untouched. A getter gives zero friends. Who fetches `pets.json`, the option name and the slow-load behaviour are unspecified.
* **Rationale & Recommendation:** Name the loader and the option, and say `mochila.js` calls the getter when it builds the model (`mochila.js:273`). (see also codebase_details-1-2)

### implementation_readiness-1-8 - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 264, 273-276, 365
* **Discrepancy Description:** "A missing image draws a 40 px disc" has no mechanism (CSS masks have no `onerror`). The strings "0 / 20", "?" and "Nível n" have no named rows or source. The met-state path is untested in Phase 6.
* **Rationale & Recommendation:** Pick a probe and its timing. State which strings are literals. Clarify the untested met path.

### implementation_readiness-1-9 - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 48, 264, 376 (step 5)
* **Discrepancy Description:** `force(id, patch)` keys `{ pose, walk, wag, yaw }` have no types or units. Precedence against `step`, `glide` and `POSE_RATE` easing, and the lifetime of an override, are undefined.
* **Rationale & Recommendation:** Define types, precedence and lifetime (for example until `force(id, null)`).

### implementation_readiness-1-10 - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 67, 98, 148-165, 266
* **Discrepancy Description:** `rnd` has no type or seed. `env` per pet per tick and the point passed to `quietNear` are unstated. Hidden-pet state and the shown-pet to instance-slot map are unspecified, though `hash01` uses the resident index. The `notice` target pose is missing. `perch` against `perch_m` naming differs. The CUJ says "stops in 0.5 s", but `WALK_RATE` 3 per second gives about 0.33 s.
* **Rationale & Recommendation:** Define each, and make the CUJ and `step` agree. (see also design_critic-1-4)

### implementation_readiness-1-11 - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 349, 379
* **Discrepancy Description:** Gate 7 runs `check-walk.mjs --expect-play3` at `p-day`. It passes only if the `draw` getter includes `pets.state.draw` and a pet is within 60 m at the start. `--expect-play3` belongs to `check-walk.mjs`, which is not in the allowlist. The file that defines the `p-day` and `p-natal` rows is unnamed, and the getter has no null handling.
* **Rationale & Recommendation:** Name the file, add `check-walk.mjs` to the allowlist if it changes, and specify the `draw` getter.

### implementation_readiness-1-12 - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 122, 314-334, 376 (step 3)
* **Discrepancy Description:** Gate 4 loops "ten zones" but `zone` is free text, with no zone key or mapping. Several residents' zones differ from the ten names. The `perch` assertion is in scene units while the data is in metres.
* **Rationale & Recommendation:** Add a zone id or mapping table and state the unit.

### codebase_details-1-1 - Severity: Major
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** lines 71, 267, 377
* **Discrepancy Description:** The spec says `play3.pets` is `undefined` under `play3=dress` and "the key does not exist" with `play3` off. In `main.js:162` `debug.play3` exists whenever `play3.size > 0`, and getters return the module `let` (null when off), so `get pets()` returns `null`. Gate 5 would fail or pass by accident.
* **Rationale & Recommendation:** Return `undefined` explicitly or assert `== null`. Correct the wording.

### codebase_details-1-2 - Severity: Major
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** lines 270-276, 343-344
* **Discrepancy Description:** `mochila.js:273` hard-codes `petsDoc: null`, and `installMochila` (`main.js:1653`) has no such option. Mochila installs only when `FESTAS && play3.has('mochila')` (`main.js:152`), so `play3=pets` alone has no Mochila or Amigos. The `TITLES` map (`mochila.js:12`) needs a `friends` key, and `mochila_open` emits `type: section` for known sections (`mochila.js:276-277`), which touches the `events.test.mjs` and `events.js` lists. The Files table lists none of these.
* **Rationale & Recommendation:** List all four changes and the `play3=pets` limit.

### codebase_details-1-3 - Severity: Major
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** lines 272, 376
* **Discrepancy Description:** The Phase 3 gate (`play-mobile-v3-phase-3.md:593`) asserts the section order with "no `friends`". Phase 6 breaks it whenever pets are on, and the spec neither updates it nor runs it with pets off.
* **Rationale & Recommendation:** Add a Files or Gates line changing the `check-hud.mjs` assert to "no `friends` unless pets on".

### codebase_details-1-4 - Severity: Major
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** lines 42, 91, 268
* **Discrepancy Description:** "Pets pass scene units, as the helper's callers do". But `quietNear` (`main.js:161`) has no caller (marked `eslint-disable no-unused-vars`), `dressing.quietNear` does not exist and `QUIET_M` has no consumer. The unit convention is undefined today. CUJ P6-4 tests only a stub.
* **Rationale & Recommendation:** State that Phase 6 sets the convention (scene units) for the future `dressing.quietNear`. Note nothing tests the `main.js` wiring.

### codebase_details-1-5 - Severity: Major
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** lines 130, 142, 374, 397
* **Discrepancy Description:** A real E9 fails on every breed and coat word today (22 glossary entries, none of the ids). R10 contradicts Gate 2. No Phase 6 runtime path reads `breed.word`.
* **Rationale & Recommendation:** See the Phase 5 section. A notice is workable with `check-play3.mjs:132-160`. Switch to an error with a `ctx.glossaryReady` flag or total >= 117. Soften the header (line 5) and Phases row.

### codebase_details-1-6 - Severity: Major
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** lines 108-121, 142, 292-306
* **Discrepancy Description:** The schema requires `breeds[].word {m, f}` and `ui` strings, but the Content table has no `word` column, and the coat words appear only in the E9 text. The Content table is not self-contained for E9, G5 and Gate 2 ("11 breeds").
* **Rationale & Recommendation:** Copy the parent words and list the coat words in the table. (see also implementation_readiness-1-3)

### codebase_details-1-7 - Severity: Major
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** lines 5, 9, 39-41, 164, 335
* **Discrepancy Description:** Parent Phase 6 (`play-mobile-v3.md:1212`) scopes only `rest` and `notice` and `clampHome`. The spec adds `amble`, a walk cycle, `glide`, `force`, Amigos, E1-E10 and the `PET_REST_S` reuse. Pointers P6-P1 to P6-P7 omit `amble`. The parent `createPets` options (`hud`, `store`, `learn`, `isVisit`, `wallNow`, `getFx`, `getAudio`, `ui`) are not stated as deferred.
* **Rationale & Recommendation:** Add a P6-P8 pointer for the added `amble` state and a line deferring the other options. Record the scope expansion against the parent.

### Nit

### design_critic-1-9 - Severity: Nit
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 42, 164, 268
* **Discrepancy Description:** An active `notice` has no defined transition when quiet turns true. `quietNear` fails closed until dressing exists (`main.js:161`), which is fine because pets load after `dressingLoad`. CUJ P6-4 uses a stub only.
* **Rationale & Recommendation:** Define the transition and note the stub-only coverage.

### design_critic-1-10 - Severity: Nit
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 220-222, 270
* **Discrepancy Description:** Normals keep the rest orientation, so lying and sitting pets are lit as standing, which sits oddly with R2. `force` ships to production (R12) with arbitrary patches.
* **Rationale & Recommendation:** Record the shading limit. Gate `force` behind the `play3` debug object.

### design_critic-1-11 - Severity: Nit
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 3, 5, 11, 51-61, 402-412
* **Discrepancy Description:** The header does not say Phase 6 can start with E9 as a notice. Lines 11 and 56 cite finding ids without their meaning. There is no short problem statement or user value for pets.
* **Rationale & Recommendation:** Spell out each deferred finding and add one or two sentences of user value.

### design_critic-1-12 - Severity: Nit
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 345-346, 372-376
* **Discrepancy Description:** The `ui.js` row `Друзья` / `Amigos` tuple order needs checking against the locale convention. The 800 B and 500 B caps depend on the Phase 3 ceiling X, which can shift.
* **Rationale & Recommendation:** Verify the tuple order. State the measure-first fallback.

### implementation_readiness-1-13 - Severity: Nit
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 264, 283, 341, 407
* **Discrepancy Description:** `headAt(pet)` is in Files, Phase 7 needs and P6-P2 but missing from the `createPets` return shape. `nearest` and `COME_STOP_M` are exported but unused.
* **Rationale & Recommendation:** Add `headAt` to the shape and drop or justify the unused exports.

### implementation_readiness-1-14 - Severity: Nit
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 209, 233, 276, 378
* **Discrepancy Description:** `POSE` tuning is allowed, but the allowlist does not say only the `POSE` row may change. Gate 8 limits (+1 000 B main, 7 000 B chunk) name no baseline file.
* **Rationale & Recommendation:** Limit tuning to the `POSE` row, record before and after values, and name the baseline.

### implementation_readiness-1-15 - Severity: Nit
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 122, 311, 335
* **Discrepancy Description:** Pantufa's `santa-barbara −12, −10` reads as north-west, and "south dz" can mislead. The evidence does not record where Riscas and Fiel land (Sé cloister not in the data, R4).
* **Rationale & Recommendation:** State that a negative `dz` is north and record the two placements.

### codebase_details-1-8 - Severity: Nit
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** lines 80, 365
* **Discrepancy Description:** `makePool` spans `people.js:349-365`, not 339-365. The inner anchors are right.
* **Rationale & Recommendation:** Fix the range.

### codebase_details-1-9 - Severity: Nit
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** lines 85, 162, 266, 376
* **Discrepancy Description:** `walk.free` and `standAt` take scene units (`METRES_PER_UNIT = 4`, `S` = 0.25), but `pets-core.js` and `env.free` work in metres. `BODY` is `0.3 * M`. Gate 4 step 3 passes `walk.free(x, z)` raw.
* **Rationale & Recommendation:** Say `pets.js` converts (`x*S`) when it builds `env.free` and calls `standAt` and `quietNear`.

### codebase_details-1-10 - Severity: Nit
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** lines 98, 340, 373(h)
* **Discrepancy Description:** `hash01` lives in `mochila-rules.js`, which imports `festas-core.js` and `mochila-core.js`. Importing it from `pets-core.js` pulls those into the chunk graph. The spec does not say where `hash01` comes from or whether the Gate 1(h) no-`setItem` test holds transitively (currently it does).
* **Rationale & Recommendation:** State the import path and confirm the budget and test.

### codebase_details-1-11 - Severity: Nit
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** lines 122, 143
* **Discrepancy Description:** E10 says "every `zone` seed anchor", but the field is `residents[].seed.anchor`. The anchor ids exist (`dressing.json:16`, three `pois.json` ids).
* **Rationale & Recommendation:** Reword E10. (see also implementation_readiness-1-5)

### codebase_details-1-12 - Severity: Nit
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** lines 130, 348
* **Discrepancy Description:** `check-play3.mjs` imports no `dressing-core.js` or `festas-core.js`. The `solids` builder needs `propAt` and a `lat0` that the spec does not give. `checkPets` must read the 1.7 MB single-line `roads.json` in node for E8.
* **Rationale & Recommendation:** Name the imports, `lat0` and the roads read.

## Verified without discrepancy (not findings)

- Geometry and scale arithmetic (12 boxes × 12 tris, 1,152 and 2,304 caps, `k` and `L` for Tareco and Rafeiro do Alentejo).
- Anchors in `people.js`, `walk.js`, `dressing.js`, `main.js`, `festas-core.js`, `dressing-core.js`, `mochila-core.js`, `check-play3.mjs`, `check-hud.mjs`, `perf/budgets.json`.
- Not verified by any reviewer: line 259 placement distances, the 167-169 phone call baseline, `roads.json` way ids, and some `people.js`, `walk.js`, `dressing.js` and `kit.js` line numbers.

## Verdict

Revise. Fix first: E9 as a notice (R10, Gates 1-3), the placement tool and final data (impl-1-1), the `ctx` schema, the Mochila wiring (getter, options, section lists, Phase 3 assert), the home-circle clearance and floating perched cats, and the pet state model.
