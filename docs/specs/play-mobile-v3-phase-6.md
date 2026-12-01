# Play v3, Phase 6: Pets in the scene

**Rev. 5.1 — accepted at the EGM cap (5 rounds).** Round 5 (`docs/egm-review/play-mobile-v3-phase-6-round5.md`): 0 Blockers; Major M-A FIXED (Alternatives row for the show radius, kept as an owner default); Major M-B FIXED (check-hud edit 10: icon URL cap `32 + (pets ? 2 : 0)`); the 15 Nits go to the builder. Before that: Rev. 5 (2026-12-01), after EGM round 4 (0 Blockers, 2 Majors, 17 Nits: `docs/egm-review/play-mobile-v3-phase-6-round4.md`; the answer to each finding: `docs/egm-review/play-mobile-v3-phase-6-round4-resolution.md`). Round 3: `docs/egm-review/play-mobile-v3-phase-6-round3-resolution.md`. Round 2: `docs/egm-review/play-mobile-v3-phase-6-round2-resolution.md`. Round 1: `docs/egm-review/play-mobile-v3-phase-6-round1-resolution.md`. Parent: `docs/specs/play-mobile-v3.md` Rev. 5.1, Detailed Implementation › Per-phase review rule. Where this file and the parent differ, this file wins after the review. The parent gets one line per difference (Pointers at the end).

Rev. 3 in one paragraph. Round 2 kept finding holes in mechanisms that cannot be settled on paper: the amble, the glide, the step state machine, the pose blend and `force()`. Rev. 3 cuts them. Phase 6 draws 20 pets in place, each in one fixed pose from the data (stand, sit, lie, loaf), with a cheap idle in the vertex shader (breathing, a tail sway, an ear twitch). A pet does not walk, turn, notice or react. Everything that moves a pet goes to Phase 7 (Deferred to Phase 7), with the round 2 findings as inputs. The shader is a build-time prototype with a screenshot gate per pose and species (Gate 7), not a set of formulas on paper. The 20 placed points, the data schema, the Amigos tiles and the budget gate stay.

Rev. 4 in one paragraph. Round 3 found no Blocker. It found gates that cannot pass as written, and a shader step that leaned on open geometry. Rev. 4 fixes the gates against the code. The tour checks a bracket, not a count (Gate 4 step 3). The pose sheet uses a first-person camera with a formula (Gate 7). The budget gate compares medians of three loads (Gate 8). The compile gate counts `pets-v1` programs only. The Amigos edits of `check-hud.mjs` are listed one by one. The group and the mesh have two names. `state.pets` has one shape and one unit. The shape transform of the shader is fixed, with the idle pivots in its coordinates (Shape transform).

Rev. 5 in one paragraph. Round 4 found no Blocker and two Majors. Rev. 5 stops the relative budget rule for good: Gate 8 judges absolute limits only, at every pets pose, and the reference arm and the measured delta are an `info` line. A deterministic cap check replaces the delta: the pets draw is exactly 1 call when any pet shows, read from `play3.pets.state.draw`. The ear pivot is stated once, in shaped coordinates, with a worked teckel example, and Gate 1h tests the ears. Reduced motion freezes the idle at an exact neutral rest, the same for every seed. The Nits fix wrong line references, the projection note, the owner of `state.pets`, and the wording of several gates.

Build state: Phases 0 and 1 are on main (checked 2026-12-01: `git merge-base --is-ancestor feat/play3-dress main` is true; the merges are `12372a2`, `f949bba` and `2f1fdf3`; `git cat-file -t` finds all three). Phases 2 and 3 are on main (`mochila`). Phases 4 and 5 are plans or in review. Phase 6 reads no Phase 4 or Phase 5 code. Only the data check E9 needs Phase 5, and E9 is a notice until Phase 5 merges, then an error (E9, R8). Phase 6 shows pets. It has no stroke, no points, no card, no sound.

## Overview

Braga gets 20 resident pets: 10 cats and 10 dogs of 11 breeds, each with a name, a coat, a place and a pose. A pet stays at its place. All 20 share one `InstancedMesh`: a parametric quadruped of 12 boxes, 144 triangles, one draw call, no shadow. The vertex shader scales the body from the breed shape, puts the parts in the pose, and adds the idle. The fragment shader paints the coat. The part is on with `?play3=pets` (it implies `dress`, parent D1).

Why: the owner asked for "different dogs and cats". A player who stops at the Arco da Porta Nova finds a cat asleep in the street. The town feels lived in. Phase 6 gives the animals bodies and places. Phase 7 gives them manners and makes them friends.

## Goals

1. G1. `play3=pets` draws up to 8 pets (phone) or 16 (desktop) within 60 m of the walker: at most 1 call and `144 × shown` triangles. With these 20 places no pet centre has more than 4 pets within 60 m, so the cap never binds today (Gate 1c pins the count).
2. G2. The place of every resident, and its home circle, lie clear of every solid the script reads: buildings, walls, water, passages, drawn carriageways, mission people, festas finds, dressing props and other pets (Placement, rules P1 to P9). The browser tour checks the centre point only (Gate 4); the circle is the contract of Phase 7.
3. G3. Each pet shows its authored pose, its yaw, its coat and an idle (breath, tail sway, ear twitch). Gate 7 photographs every pose of both species.
4. G4. `data/pets.json` and `petsErrors` fix the schema that Phase 7 reads. Phase 7 may add an optional `perch_m` and relaxes rule E5 (which rejects it today) in the same change (P6-D10).
5. G5. The Mochila gets its Amigos section: 20 unmet tiles (moved here from Phase 3).
6. G6. Phone limit stays under 191 calls, desktop under 329, at poses where pets draw (Gate 8).
7. G7. All 20 residents lie within 900 m of `ms_centre`, inside the 1 000 m radius of walk lanes on the phone tier (P8).

## Non-Goals

- No movement of a pet: no amble, no glide, no turn to the walker, no notice, no state machine, no pose change at run time, no `force()` (Phase 7).
- No quiet rule: pets do not react to a cortejo, so `quietNear` still has no caller (Phase 7; D25).
- No stroke, no `pet-stroke` action, no hearts, no purr, no `pet-card`, no friendship level, no writes to `braga-mochila-v1` (Phase 7).
- No Look target on a pet and no `addProvider` call; no `candidates` and no `headAt` (Phase 7).
- No collision body for a pet: the walker may overlap one (R5). No `walk.addBlocker` call.
- No change to the crowd dogs (D23): `people.js` keeps `dogGeometry()` and `ND = lite ? 0 : …`.
- No imported model (D20): no GLB, no `crowd-models.js` clone.
- No real animals, no claim about a real animal. Residents are fictional. Zones name real places.
- No `createPets` option beyond the seven of Wiring.
- Text on screen: only the Amigos section title `Друзья`, the count, the caption "?" and the existing empty line `ui.empty`. No pet name or label shows (Strings).

## Decisions (defaults taken; the owner said "don't ask")

| Id | Question | Default | Rejected, and why |
|---|---|---|---|
| P6-D1 | Roster | **The 20 residents of the parent table keep their ids, names, breeds and coats.** Two coat changes for variety: `faisca` is `fulvo / branco / tuxedo`; `pipoca` is `preto / branco / patches`. Five residents change place (P6-D9); Lua loses her perch (P6-D10). | A new roster: Phase 3 and Phase 7 key by id. |
| P6-D2 | Geometry | **One non-indexed geometry of 12 boxes, in reference metres; the scale `S` sits in the instance matrix.** | Baking `S` as `people.js:268` does: pose offsets would need `S` too. |
| P6-D3 | Per-instance data | **Attributes `iShape`, `iLook`, `iPose` and `instanceColor`; the tables `EARS`, `TAILS`, `POSE`, `COAT_HEX` in `pets-core.js`.** All rows of all visible pets are rewritten together whenever the visible list changes. | Packing two values in one float. |
| P6-D4 | Motion | **Static pose, idle in the shader only.** The pose is `iPose`, an integer index; no blend, no CPU motion. The pose is a property of the data, so a gate can photograph each one. | An amble, notice and `force` in Phase 6: round 2 found nine open Majors in them (Deferred to Phase 7). |
| P6-D5 | Walker overlap | **No collision.** Only the shown pets need a blocker (2 to 4 today, at most 8 or 16), but the set changes as the walker moves, so each change would rebuild blockers through `addBlocker` and enter every `rebuildStreet` test of Phase 1. Two costs are real: a blocker at Tareco (0.5 m from a street line, 6.4 m from the start) can trap the walker on the start lane, and a blocker fights `freeNear`. | One 0.35 m blocker per pet. |
| P6-D6 | Tiers | **Phone (`lite`): 8 pets. Else 16. Same 144 triangles, same program.** Show radius 60 m, hide radius 66 m. | Fewer triangles on phone: the saving is 0.07 % of the phone limit. |
| P6-D7 | Reduced motion | **`uPetTime` stays 0 and the uniform `uPetIdle` is 0, so the idle phase `ph` is 0 for every pet.** All three idle terms are then exactly 0 (`sin 0 = 0`): no breath, no sway, no twitch, and no pet holds a seed-dependent offset. The pose stays. | Freezing at `t = 0` alone: `ph` comes from the seed, so some tails and ears would sit off-axis. Slow motion. |
| P6-D8 | Look, Amigos, strings | **No Look on pets. Amigos ships here with the unmet look only (Mochila: Amigos). `pets.json` carries the seven `ui` rows of the parent now, unreviewed; Phase 6 renders none of them. One new `ui.js` row: `Друзья`.** | A Look card now: it needs the pet card and the `meet` rules. Strings in Phase 7: the schema would change twice. |
| P6-D9 | Where pets live | **Inside 900 m of `ms_centre`.** Streetscape builds walk lanes, people and furniture only within `R = lite ? 250 : 330` scene units of `ms_centre` (`streetscape.js:613`): 1 000 m on the phone, 1 320 m on desktop. Bom Jesus (4 202 m), Sameiro (4 868 m) and Parque da Ponte (1 120 m) lie outside the phone radius, so their five pets (Mel, Max, Trovão, Tigre, Faísca) move into the old town (Placement, Zones). | Keep them: five of 20 pets would be dead content on the phone. |
| P6-D10 | No perch | **No pet perches in Phase 6. Lua sits on the ground.** Verified in code: `streetscape.js:1625` keeps only `tall`, `lantern`, `table` and `umbrella` on the phone (`lite`), so no bench is drawn there, although the walk collider holds its square (`walk.js:330`, the collider reads the furniture lists, not the meshes). A cat on a bench would sit on nothing. The data has no bench within 120 m of Mimi or Nata and no low wall near Rua Dom Diogo de Sousa either. The seat of a drawn bench spans 0.37 to 0.43 m (`streetscape.js:499`–`:505`, `boxG` offsets by `h / 2`); Phase 7 may add a perch with that range and a drawn-bench test. `perch_m` is not in the data. | Perch Lua and drop the bench when it is not drawn: two different pets on two tiers. |
| P6-D11 | Pet height | **`y = walk.standAt(x, z).y`, read at every 0.25 s tick for visible pets.** A resident point must not be `roofed`. | A fixed `y` from `heightAt`: wrong on steps. |
| P6-D12 | Where `petsErrors` lives | **`src/pets-check.js`, node only (as `dressing-check.js`). The placement rules live in `scripts/place-pets.mjs`, which `check-play3` imports.** The chunk ships neither. | `petsErrors` in `pets-core.js`: it would ship about 1 kB of rules to every player. |
| P6-D13 | The shader | **A prototype in two parts. Fixed here: the structure, the tables, the shape transform, the idle formulas with their pivots, and the paint contract. The builder's: the pose formulas (and the paint thresholds that follow them). A screenshot gate per pose and species decides (Rendering, Gate 7).** | Full pose formulas on paper: two review rounds could not settle them. |

## Alternatives weighed

| Question | Chosen | Alternative | Why not |
|---|---|---|---|
| Show radius (`SHOW_M` / `HIDE_M`) | Draw only pets within the show radius, with hysteresis | Draw all 20 residents always, cap only (round 5 M-A) | The triangle cost of all 20 is small (about 0.18 % of the phone limit), but the radius is kept because Phase 7's `within()` (stroke, notice) uses the same near set, a pet 600 m away is under one pixel, and the per-tick instance writes stay bounded to the near set on phones. Accepted cost: the bracket and pair-pin tests (Gate 4 step 3, Gate 1c, 1d). Recorded as an owner default; if the radius causes trouble in the build, dropping it is a data-only change (`SHOW_M = HIDE_M = Infinity`). |
| How pets are drawn | **One instanced mesh of 12 boxes, pose in the vertex shader.** 1 call, 144 triangles each, no asset to ship. | A skinned GLB per breed. | A skinned mesh cannot be instanced: one draw per pet, so 8 to 16 calls against a phone headroom of about 21, plus 11 files. D20 also forbids a model. The close view would be better; the parent chose cost. |
| | | The crowd dog pool of `people.js`. | One build, no cat, no lie or loaf; `lite` draws no crowd dog (`people.js:729`). D23 forbids it. |
| | | Billboard sprites. | No lying pose; wrong at the 3 m screenshots the gates read. |
| Where the pose is computed | **Vertex shader, from the `POSE` table and `iPose`.** Zero CPU per pet per frame. | CPU: 12 part instances per pet, a matrix each. | 192 matrices per frame for 16 pets and 12 × more instance data. |
| | | Baked pose geometry: 4 meshes. | 4 draws (+3 calls). Not needed: a pose never changes at run time, so the shader table costs nothing. |
| Where final points come from | **A script that checks the whole circle and commits its output.** | Literals picked by hand. | No evidence, no rerun when a building changes. |
| | | Snapping at run time. | Needs `walk.free` before the ground is ready; the screenshots would not repeat. |
| How the shader keeps time | **`uPetTime` wraps at 20π s.** Each idle rate (0.7, 1.3, 2.4 rad/s) times 20π is a whole number of turns. | An unbounded float. | `sin(2.4 t)` loses precision after hours: a float32 at t = 10⁵ s steps by 0.008 s. |
| Visible order | **Sorted by resident index.** The list changes only when the set changes. | Nearest first. | The order would change as the walker moves and slot rows would go stale (round 2, M2). |

## Deferred to Phase 7

Round 2 findings about mechanisms that Phase 6 no longer has are not settled here. They are inputs for the Phase 7 spec. The Rev. 2 text of each mechanism is in git (`9df0bb0`, `docs/specs/play-mobile-v3-phase-6.md`).

| Moved item | Round 2 findings that Phase 7 must settle |
|---|---|
| Amble (a short walk inside the home circle, a walk cycle) | M1: the claim "the circle is clear, so a chord needs no leg test" fails for run-time furniture (square benches, lanterns every 20 m, café tables, `partSolids`); add a chord test (`env.free` at 3 or 4 points) or list the run-time solids. Gate 4 step 5 must be a notice or a chord test. Nits: `omega = 7.5 / √h` is 9 rad/s only for large dogs; foot slide has no gate; a notice mid-amble. |
| The `step` state machine (`rest`, `amble`, `notice`) | M3: a transition table (state, event, new state, `t`, side effects): does `t` count down in `notice` and `amble`; what `tx`, `tz` become on `amble → notice`; what a displaced pet keeps until a reset. |
| `force(id, patch)` | M4: "forced" means any of `pose`, `walk`, `wag`, `yaw`; a `rest`-only patch leaves `pet.force` null. |
| Pose blend between poses | M8: resolve the `-1` sentinel per row before the mix (`mix(-1, 0.05, f)` pops at f about 0.95); add a mid-transition frame (p = 0.5) to the pose gate. |
| Slot order | M2: `shown()` returned pets nearest first; the shape, look and colour rows were written only on a set change. Phase 6 sorts by resident index and rewrites all rows on a list change; Phase 7 keeps that rule or keeps a stable slot map, with a unit test. |
| Notice and the quiet rule | `quietNear` has no caller and no `dressing.quietNear` (`main.js:158`–`:161`). Phase 7 is its first caller and sets the unit: scene units. |
| `candidates(pos)`, `headAt(pet)`, `within` | The 12 m candidate list and the head point for the 36 px tap test; they need the pose to be final. |
| Crowd and traffic overlap for pets that move | Phase 6 accepts the overlap for static pets (R6). |
| The `ui.level` row of `mochila.json`, the met look of Amigos | Phase 3 reserved it for the pets; it shows with the met tile. |
| Parent constants `STROKE_M`, `NOTICE_M`, `SHY_SPEED`, `SHY_M`, `COME_STOP_M`, `PET_REST_S` | Phase 7 adds them to `pets-core.js` with a pin test against the parent table. |

## Deferred findings settled

| Finding | Settled in |
|---|---|
| implementation_readiness-4-4 (the pet shader as numbers) | Narrowed: the tables (`EARS`, `TAILS`, `POSE`, `PARTS`), the idle formulas and the paint contract are numbers; the pose formulas are a prototype with a screenshot gate (P6-D13, Rendering, Gate 7). |
| structural-5-7 (extend the `play3-off` gate to the new part) | Gate 6: `pets.json` and the `pets` mesh join the asserts of `play3-off` |
| structural-5-8 (finding ids decoded) | This file names an id only with its meaning |
| structural-5-11 (split big cells) | One fact per cell; the part table has one row per box |
| D4, D20, D23, D33 | Decisions P6-D1 to P6-D5; Non-Goals |
| Phase 3 "Moved to Phase 6": Amigos section, `petsDoc`, `COAT_HEX`, cat and dog art, the `Друзья` row | Mochila: Amigos; Files. The art stays an owner step; the met tile moves to Phase 7 |
| Phase 1 gate 2 note: `p-day` has no `--expect-play3` before Phase 6 | Gate 8: Phase 6 adds it |

## Critical user journeys

- **CUJ P6-1, first look.** Given `?play3=pets` (or `play3=1`) on `/play`, the page clock 2026-05-13, day. When the walk starts at the Arco da Porta Nova. Then, within 3 s of `walk.state.lanes > 0`, a brown tabby cat, Tareco, lies as a loaf 7.9 m ahead on the line of the path, a brown dog with white socks, Bolinha, lies 5.1 m behind the walker (behind the third-person camera too, so out of frame: the gate reads her through `state`, not the picture), and `play3.pets.state.shown >= 2`. The pets breathe. Tareco's tail sways a little. (3 s is a localhost bound for the load chain of Wiring; it says nothing about a network.)
- **CUJ P6-2, a walk through town.** Given the walker goes from the Arco to the Sé. When it passes Mimi (calico, sitting on the ground in Rua Dom Diogo de Sousa) and Fiel (brown dog, lying). Then each is drawn at its place in its pose. A pet does not turn to the walker.
- **CUJ P6-3, every pose.** Given the six pose cells: cat sit, cat lie, cat loaf, dog sit, dog lie, dog stand. When a screenshot is taken from a first-person camera 3 to 4 m from the pet (Gate 7 gives the pose). Then the paws touch the ground, the head sits on the neck, the tail sits on the rump, and the coat shows its colours (Gate 7).
- **CUJ P6-4, phone.** Given a phone profile. Then at most 8 pets draw, in 1 call; the walk-start frame stays under the limits of `perf/budgets.json`.
- **CUJ P6-5, Amigos.** Given `?play3=mochila,pets&unreviewed=1` (or `play3=1&unreviewed=1`) with the Mochila open on the Amigos section. Then 20 tiles show, each unmet with the caption "?", and the count reads "0 of 20" in en. (`play3=pets` alone installs no Mochila: `main.js:152`.)
- **CUJ P6-6, off.** Given no `play3` or `play3=dress`. Then no request for `pets.json`, no object named `pets` in the scene, no Amigos section, and `window.__braga.play3?.pets` is null or undefined (the key `play3` exists with `dress`, and its `pets` getter returns the module variable, null).
- **CUJ P6-7, reduced motion.** Given reduced motion. Then `play3.pets.state.time` stays 0, `play3.pets.state.idle` is 0, and the pets keep their pose with no idle offset: every tail is on-axis and every ear is at its droop for every seed.

## Contracts on built code (main)

The build must keep these. Lines are from main on 2026-12-01 and are a hint when the file has moved; the symbol is the anchor. Phase 1 (`feat/play3-dress`) is merged into main, so every row below is on main now.

| Contract | Where | What Phase 6 relies on |
|---|---|---|
| Instanced quadruped pattern | `src/people.js:268` `dogGeometry`, `:309` `dogMaterial`, `:349`–`:365` `makePool` | Non-indexed boxes with an `aPart` attribute, `onBeforeCompile` replacing `#include <begin_vertex>`, `customProgramCacheKey`, `InstancedBufferAttribute` with `DynamicDrawUsage`, `frustumCulled = false`, `castShadow = false`, `receiveShadow = true`, `setColorAt(0, …)` before the first write. Pets copy the pattern and do not import it (D23). The crowd dog uses `vertexColors: true` on a geometry with no `color` attribute; pets do not copy that (Rendering). |
| Crowd dogs stay | `src/people.js:729` | `ND = lite ? 0 : …`: phones draw no crowd dog. A phone with pets shows pets and no leashed dog (parent Risks). |
| Walk ground | `src/walk.js:1020` `free(x, z)` | `!collider.blocked(x, z, BODY)`. The collider holds building outlines, walls, structures, open water, `addBlocker` shapes (`:108`) and the furniture lists (`SOLID`, `:330`: a small square about each lamp, bench, bollard, table and tree; the lists, not the meshes). Scene units. `BODY` is 0.3 m (`:32`). |
| Surface and roof | `src/walk.js:1058` `standAt(x, z)` | Returns `{ y, roofed }` in scene units. |
| Teleport | `src/walk.js:1089` `teleport(x, z)` | Gate tours use it (scene units); it returns whether the walker moved. |
| Walker position and camera | `src/walk.js:1016` `position`, `:1001` `setView`, `:1115` `turn`, `:28`–`:42` camera constants (`FOV` at `:33`, `TILT` at `:42`), `:777`–`:822` `place`; `src/main.js:1621` `debug.walk` | `walk.position` is `{ x, z, yaw }` in scene units and is cheap; it is the walker source of `shown()` and of Gate 4 (`walk.state` builds collider tests: read it once per 0.25 s tick for `lanes`, never per frame). Yaw: forward is (sin yaw, −cos yaw); `turn(yaw, pitch)`, positive pitch looks up. First person (`setView('first')`): the camera stands at the walker, `EYE` 1.7 m above the ground, and the figure is hidden. Third person: the camera sits `BACK × zoom` = 4.6 m × 0.8 = 3.68 m from the head (zoom starts at 0.8 and the wheel changes it), 0.3 rad above level, so 3.52 m behind the walker on the ground, and it looks at the walker's chest, not at a pet. |
| Phone furniture | `src/streetscape.js:1625` `KEEP` | `lite` draws `tall`, `lantern`, `table`, `umbrella` only. No bench, bollard or tree mesh on the phone (P6-D10). |
| Walk active and street ready | `src/dressing.js:173`–`:181` | The dressing hides its group only when `walk.active` is false; when `walk.state?.lanes` is 0 it returns and leaves the group as it was, and sets `visible = true` only after that check. Pets use the same `active` and `lanes` guard, and **also hide the group while `lanes` is 0** (a new rule, not the dressing's). |
| Dressing solids | `data/dressing.json` (`natal/republica` tree `solid_r` 7; `natal/avenida` stalls `solid_r` 1.8, huts 2.5, carousel 4.5, wheel 6; `natal/vinha` rink `solid_wd` [12, 20]; `natal/municipal` cake `solid_wd` [8, 2.2]; `natal/porta-nova` has no solid: the landmark outline blocks) | Rule P5. `propAt` is `src/dressing-core.js:123`. The extent is `solid_r`, or half the diagonal of `solid_wd`, as `dressing-check.js` computes it. |
| Pet chain | `src/main.js:1575` walk `onEnter`, `:1608` the dressing chain | Pets start in the same `onEnter`, beside the dressing, not after it (Wiring). `onEnter` can run more than once, so the chain has a `!petsLoad` guard. |
| Quiet helper | `src/main.js:158`–`:161` `quietNear` | No caller, `eslint-disable no-unused-vars`. Phase 6 does not call it and leaves the line as it is. |
| Frame loop | `src/main.js:2255` | `pets?.update(dt)` goes right after `dressing?.update(dt)`. |
| `debug.play3` | `src/main.js:162`–`:171` | The object exists whenever `play3.size > 0`; its getters return module variables (null when a part is off). Add `get pets()`; change `draw` (Wiring). `debug.renderer` (`:226`) is the renderer; `renderer.info.programs` is the program list. |
| Play3 parts | `src/main.js:124`–`:130` | `PLAY3_PARTS` already lists `pets`; `pets` implies `dress` (`:129`; Phase 6 does not read the dressing, the implication stays); `play3=1` is every part. `MOCHILA = FESTAS && play3.has('mochila')` (`:152`). |
| Distances | `src/festas-core.js:17` | `PERSON_M` 12. `RULES.PERSON_M` in the script equals it (a unit test pins them). |
| Mission people | `src/street-missions-data.js:9` `PEOPLE` | 8 people with `at: [lat, lon]`. |
| Seeded hash | `src/mochila-rules.js:21` `hash01(i, seed)` | `pets-core.js` keeps its own copy (the 8-line function). The original imports `festas-core.js` and `mochila-core.js`, which would join the chunk. A unit test pins the two outputs equal. The look seed is `hash01(index, 0x5e7e75)`; `index` is the resident's place in `residents`. |
| Scale | `src/geo.js:12` | `S` is 0.25 world units per metre (`METRES_PER_UNIT` 4). |
| Lane radius | `src/streetscape.js:613` | `R = lite ? 250 : 330` scene units around `ms_centre` (`cities/braga.json`: `[41.5498, -8.427]`). |
| three r186 colour path | `three/src/renderers/webgl/WebGLProgram.js:488`, `:613`; `ShaderChunk/color_pars_fragment.glsl.js` | `attribute vec3 instanceColor` exists only when `mesh.instanceColor` is not null at compile time. The fragment declares `varying vec4 vColor` only under `USE_COLOR`; `instanceColor` alone does not reach the fragment. Pets use their own varying (Rendering). |
| Check files | `scripts/check-play3.mjs:133`–`:137` | `FILES` holds `'pets.json': null`; Phase 6 replaces `null` with `checkPets`. The adapter shape is `{ errors, warnings, notices, summary }`; the line printed is `ok  pets.json: <n> warning(s); <summary>`; a notice prints `note:` and exits 0 even under `--strict`. `checkPets(doc, { today })` builds its own `ctx`. |
| Gate runner | `scripts/check-hud.mjs:467` `FESTAS_STATES`, `:474` `PLAY3_STATES`, `:2593` `PLAY3_CLOCK`, `:2675` `runPlay3`, `:1850` `MO_SECS` | `runPlay3` returns at once unless the size is `phone-p` or `desktop` and the language is `en`: this fits a scene state with no text (Gate 4). The Amigos text state runs through the Mochila states instead (Gate 5). |
| Budget file | `perf/budgets.json:13` | Phone: `calls` 191, `tris` 1 590 000, `minCalls` 79. Desktop: 329 calls, 3 360 000 tris. No limit changes. It counts calls and triangles, never time. `walk.sites` holds `praca-republica`, `avenida-central`, `se-braga`. |
| Walk probe | `scripts/check-walk.mjs:86`–`:88`, `:552`–`:560`, `:576`–`:596` | `--expect-play3` waits until `window.__braga.play3.draw.calls > 0` and for three equal polls; `--site` stands at a pose of `walk.sites`. No edit to `check-walk.mjs`. The pair rows `p-day` and `p-natal` are the parent's Gates table (`play-mobile-v3.md:959`–`:960`), run as `--date` and `--time` flags. |
| Mochila | `src/mochila-core.js:61` `mochilaModel`, `:95` `friends`; `src/mochila.js:11` `SECTIONS`, `:12` `TITLES`, `:27` `installMochila`, `:47` `icon`, `:106` `slot`, `:273` `petsDoc: null`, `:1646` `mochilaLoad` in `main.js` | `mochilaModel` already builds `friends` from `petsDoc.residents` (an object). `icon(id)` falls back to a glyph on image error; `glyphFor('cat'` or `'dog')` falls through to the `souvenir` glyph (`mochila-icons.js:15`). |
| Store keys | `src/mochila-core.js:8` | `pets: {}` exists in the save. Phase 6 never writes it. |

## Data: `data/pets.json`

```text
{ _about, v: 1, review: { status: 'unreviewed' }, sources: [], fiction: true,
  palette: { preto, branco, cinzento, laranja, castanho, fulvo }   // hex strings: COAT_HEX
  ui: { liked, purr, wag, shy, closer, level, days },              // parent "Pet lines"; unrendered in Phase 6
  breeds: [ { id, species: 'cat'|'dog', label: Line, word: { m, f },
              shape: { h, len, leg, ears, tail, fur, snout } } ],
  residents: [ { id, name, sex: 'm'|'f', breed, coat: { base, second, pattern }, collar: bool,
                 at: [lat, lon], zone, home_m, yaw_deg, pose, shy: bool,
                 seed: { anchor, dx, dz } } ] }
```

- `Line` is `{ pt, en, ru, reviewed: false }`, as in `data/mochila.json`. `word.m` and `word.f` are glossary ids (Phase 5), by the resident's sex. A breed with one word repeats it.
- `shape`: `h` shoulder height in metres; `len` body length divided by `h`; `leg` leg length divided by `h`; `ears` one of `prick`, `prick-large`, `half`, `drop`, `drop-small`, `drop-long`; `tail` one of `up`, `long-up`, `sickle`, `down`, `hook`, `curl`, `short`, `otter`; `fur` is `short`, `long` or `curly`; `snout` is the snout length factor.
- Coat enums: `base` and `second` are `preto`, `branco`, `cinzento`, `laranja`, `castanho`, `fulvo`. `second` is null only for `plain`. `pattern` is `plain`, `stripes`, `patches`, `tuxedo`, `calico`, `points` or `socks`. `calico` paints `second` and `preto` patches on a `branco` base.
- `collar`: boolean. Every dog has `true`. No cat has one. The collar is one red band on the neck (Rendering).
- `at` is the final point and `yaw_deg` its heading. **`scripts/place-pets.mjs` writes the evidence file only** (`docs/evidence/play-mobile-v3/phase-6-placement.json`); it never writes `data/pets.json`. **The builder writes `data/pets.json`**: it copies `at` and `yaw_deg` from the evidence into the residents (build step 2). A unit test pins `at` and `yaw_deg` to the evidence file. `seed` is the input of the script: `anchor` is one id (a landmark, a `dressing.json` point or a `pois.json` entry), `dx` metres east, `dz` metres south (a negative `dz` is north). A unit test pins `seed`, `home_m` and `zone` to `SEEDS` of the script, and `palette` to `COAT_HEX`.
- `zone` is a zone id of the zone table (Placement). It carries no text.
- `yaw_deg` uses the walk convention: 0 looks north (−z), forward is (sin yaw, −cos yaw). Model heading: `rotation.y = π − yaw` (as `dressing.js` `put`).
- `pose`: `stand`, `sit`, `lie` or `loaf`. `home_m` is the home circle radius in metres, 1 to 5. Phase 6 never moves a pet inside it; the placement rules test the whole circle so that Phase 7 can.
- `vercel.json` gets `noindex` for `/data/pets.json`, as `dressing.json` has at `vercel.json:59`.
- Who loads it: `main.js` (Wiring). There is no review gate: Phase 6 shows no text from the file. The Mochila reads ids only.

### `petsErrors(doc, ctx)` (`src/pets-check.js`, node only, run by `check-play3`)

Returns `{ errors: string[], notices: string[] }`. `checkPets(doc, { today })` in `check-play3.mjs` builds the `ctx` itself (the adapter receives only `{ today }`) and returns `{ errors, warnings: [], notices, summary: '20 residents, 11 breeds' }`. The `ctx` has five fields, each with a source and a unit:

| Field | Source | Content |
|---|---|---|
| `anchors` | `data/landmarks.json` ids, `data/dressing.json` `points[].id`, `data/pois.json` `pois[].id` | `Set<string>` |
| `glossaryIds` | `data/learn.json` `glossary[].id` | `Set<string>`, or null when the file does not parse |
| `glossaryTotal` | `data/learn.json` `glossary.length` | number. Phase 5 is merged when it is at least `PHASE5_TOTAL` (117: the parent's 95 new entries plus today's 22), or when any of the 17 ids is in `glossaryIds` (E9). `PHASE5_TOTAL` is a named constant at the top of `src/pets-check.js`; the Phase 5 merge owns it and deletes the notice branch of E9 in the same change, so E9 is then an unconditional error. An unrelated glossary growth that crosses 117 makes E9 an error early; the message names the constant (`glossary has N entries (>= PHASE5_TOTAL in src/pets-check.js)`) |
| `placement` | `residentErrors(loadWorld(), doc.residents)` from `scripts/place-pets.mjs` | `string[]`; each is `<id>: P<n> …`. `petsErrors` sorts them by the rule number: P3, P4, P6, P7 are E6; P5 is E7; P1, P2, P8, P9 are E8 |
| `zones` | the zone table of Placement | `string[]` of 13 ids |

`check-play3.mjs` imports `petsErrors` from `../src/pets-check.js` and `loadWorld`, `residentErrors` from `./place-pets.mjs`. `loadWorld` reads `data/roads.json` (1.7 MB, one line), the three building files, footprints, walls, structures, nature, passages, streetscape, dressing, festas, landmarks, pois, `src/street-missions-data.js` and `cities/braga.json`; it takes about 1 s. `lat0` is 41.5503 (the origin of `roads.json`), as `dressing-check.js` uses.

| Rule | Check |
|---|---|
| E1 | `v` is 1; `fiction` is true; every `Line` has `pt`, `en` and `ru` |
| E2 | ids unique among residents and among breeds; every `breed` exists; at most 24 residents |
| E3 | coat enums; `second` null only for `plain`; `calico` needs `second` |
| E4 | breed `shape` in range: `h` 0.15–0.9, `leg` 0.3–0.7, `len` 0.9–1.9, `snout` 0.2–1.4, enums as above |
| E5 | every dog has `collar: true` and no cat has it; `pose` in the enum; `home_m` 1–5; `yaw_deg` 0–359; `shy` boolean; `zone` in `ctx.zones`; no `perch_m` key |
| E6 | placement P3, P4, P6, P7: mission people, finds, other pets, the walk start |
| E7 | placement P5: every solid prop of every set, on or off |
| E8 | placement P1, P2, P8, P9: solid outlines, carriageways, the walk area, the street line |
| E9 | every breed `word.m`, `word.f` and every coat word (the six colours; `tigrado`, `malhado`, `tricolor`: 17 ids) is in `ctx.glossaryIds`. **Notice, not error, while `glossaryIds` is null, or `glossaryTotal < 117` and none of the 17 ids is present:** one `note:` line names the missing ids (`note: pets words: 17 of 17 ids missing in data/learn.json (Phase 5 is not merged)`; for a null set `note: pets words: data/learn.json did not parse, E9 not run`). **Error once `glossaryTotal >= 117` or at least one of the 17 ids is present** (a partial merge, or a Phase 5 with another total), and an id is missing |
| E10 | every `seed.anchor` is in `ctx.anchors` |

Today 17 of 17 ids are missing from `data/learn.json` (22 entries). All 17 are in the parent's `animais` category of Phase 5. If Phase 5 omits one, E9 fails when Phase 5 merges, and that is the signal to add it.

## `pets-core.js` (pure, no three.js, no storage)

```text
export const SHOW_M = 60, HIDE_M = 66, CAP = 16, CAP_LITE = 8, PET_PERIOD = 20 * Math.PI;
export const COAT_HEX, PARTS, POSE, EARS, TAILS, PATTERNS, POSES;   // the tables below; POSES = ['stand','sit','lie','loaf']
export const PIVOTS = { ear: [0.0525, 0.68, 0.36], tail: [0, 0.46, -0.30] };   // reference metres, before the shape transform (Shape transform)
export function hash01(i, seed) -> number                           // a copy of mochila-rules.js
export function shapeOf(breed) -> { k, fw, L, ls, earsCode, tailCode, snout }
export function makePet(resident, index, breed, xM, zM) -> pet     // metres
export function rowsOf(pet, doc) -> { shape: [L, ls, ears, tail], look: [second, pattern + 8 × collar, snout, seed], pose, base: hex }
export function shown(pets, walker, cap, current) -> pet[]         // the visible set, sorted by index
export function mirror(pets, S) -> [{ id, x, y, z, pose, slot }]    // the state.pets rows in scene units (below); the getter of createPets calls it
```

Units: metres on the scene plane (`x_m = x_scene / S`). `walker = { x, z }` in metres: `pets.js` reads `walk.position` (scene units, `{ x, z, yaw }`) and divides `x` and `z` by `S`. A core pet is `{ id, index, species, x, z, yaw, pose, y, slot }`: `x, z` the place in metres, `yaw` the heading in radians (`yaw_deg` in radians), `pose` the index in `POSES` (0 to 3), `y` the last height written, in scene units, `slot` the position in the visible list or −1. A pet never changes `x`, `z`, `yaw` or `pose`. The metres of a resident come from `at` through `project(lat, lon)` divided by `S`, which equals `toM(lat, lon)` of `place-pets.mjs` (both use the origin 41.5503, −8.42; `x` is `(lon − lon0) × cos(41.5503°) × 111 320`, so one degree of longitude is about 83 309 m, and `z` is `−(lat − lat0) × 110 574`: `src/geo.js:23`–`:25`, `scripts/place-pets.mjs:55`; a mirror written with 111 320 m per degree in `x` is 25 % wrong; Gate 1c checks within 0.05 m).

**`state.pets`** is a read-only mirror for gates, built by `mirror(pets)` of `pets-core.js` (the `state.pets` getter of `createPets` calls `mirror(pets, S)`, which multiplies `x` and `z` by `S`; Gate 1e tests its shape): a getter that returns a fresh array of the 20 residents in roster order, each `{ id, x, y, z, pose, slot }` with `x` and `z` in **scene units** (metres × `S`), `y` the core `y` (scene units), `pose` the **index** in `POSES` (a gate reads the name as `POSES[pose]`), and `slot` as in the core pet (−1 when not shown). It is not the core pet object; no code writes through it. Every height or distance a gate compares from `state.pets` is in scene units, so a gate compares with `standAt(...).y` and with `walk.position` directly and converts to metres (× 4) only for a distance in metres.

`shown(pets, walker, cap, current)`: (1) keep every pet of `current` within `HIDE_M` (66 m) of the walker now; (2) add every other pet within `SHOW_M` (60 m); (3) when more than `cap` remain, keep the `cap` nearest, and when two are at an equal distance the lower `index` wins; (4) return them sorted by `index`. A pet at 63 m does not flicker. The comparison is `<=` for both radii. The list carries over between ticks, so after a jump (a teleport) a pet that was shown stays while it lies within 66 m of the new position, and a pet that was not shown appears only within 60 m. A gate therefore tests a bracket, not a count (Gate 4 step 3). The order depends on the set only, so the rows of a pet depend on the list and on nothing else. A pet needs no fade: at 60 m a 0.3 m cat is under 3 pixels.

`rowsOf(pet, doc)` gives the per-instance rows of one pet; it reads the breed shape and the coat. `pets.js` copies them into the typed arrays.

## Geometry: the 12 boxes (P6-D2)

Reference model: the pet has a leg length of 0.25 m, a body 0.60 m long, 0.20 m wide, 0.25 m deep. +z is the head, +y is up, the origin is on the ground under the body centre. Each box is 6 faces × 2 triangles = 12 triangles, written as 36 vertices with `aPart` and a face normal. Total 144 triangles, 432 vertices. The group column is used by the shader: T trunk, F front, FL fore leg, HL hind leg, Y tail.

| `aPart` | Part | x range | y range | z range | Anchor | Group |
|---|---|---|---|---|---|---|
| 0 | body | −0.10..0.10 | 0.25..0.50 | −0.30..0.30 | body | T |
| 1 | neck | −0.07..0.07 | 0.38..0.62 | 0.20..0.34 | body | F |
| 2 | head | −0.08..0.08 | 0.50..0.68 | 0.32..0.50 | body | F |
| 3 | snout | −0.04..0.04 | 0.52..0.60 | 0.50..0.62 | body | F |
| 4 | ear left | 0.03..0.075 | 0.68..0.80 | 0.34..0.38 | body | F |
| 5 | ear right | −0.075..−0.03 | 0.68..0.80 | 0.34..0.38 | body | F |
| 6 | fore leg left | 0.03..0.095 | 0..0.25 | 0.16..0.23 | ground | FL |
| 7 | fore leg right | −0.095..−0.03 | 0..0.25 | 0.16..0.23 | ground | FL |
| 8 | hind leg left | 0.03..0.095 | 0..0.25 | −0.23..−0.16 | ground | HL |
| 9 | hind leg right | −0.095..−0.03 | 0..0.25 | −0.23..−0.16 | ground | HL |
| 10 | tail root | −0.02..0.02 | 0.42..0.50 | −0.36..−0.30 | body | Y |
| 11 | tail tip | −0.02..0.02 | 0.42..0.50 | −0.46..−0.36 | body | Y |

`pets.js` exports `petGeometry()` and builds it from `PARTS` (the same rows). The unit test counts 144 triangles and 12 parts. Triangles per pet come from `geometry.attributes.position.count / 3`. The geometry has no bounding-sphere need (`frustumCulled = false`).

## Shape map

For a breed with `h`, `leg` (fraction `f`), `len`, `fur`, `snout`, `ears`, `tail`, `shapeOf` gives:

- `L = 0.25 × f / (1 − f)`: the leg length in reference metres. The standing height in reference metres is `L + 0.25`.
- `k = 4 × h × (1 − f)`: the uniform instance scale. Check: `k × (L + 0.25) = h`.
- `ls = len × h / (k × 0.60)`: the body length factor (1 is the reference 0.60 m).
- `fw`: the width factor of the matrix `x` scale: `short` 1.00, `long` 1.12, `curly` 1.08.
- The instance matrix is `compose(position, rotationY(π − yaw), scale(k × fw × S, k × S, k × S))`, with `position = (x × S, y, z × S)`.
- `iShape = (L, ls, earsCode, tailCode)`. `iLook = (secondId, patternId + 8 × collar, snout, hash01(index, 0x5e7e75))`. `iPose = pose index`. `instanceColor` is the base colour.
- **Buffer layout.** `cap = lite ? CAP_LITE : CAP` (8 or 16). `new THREE.InstancedMesh(geometry, material, cap)`. `iShape` and `iLook`: `InstancedBufferAttribute(new Float32Array(cap × 4), 4)`. `iPose`: `InstancedBufferAttribute(new Float32Array(cap), 1)`. `DynamicDrawUsage` on all five buffers (`iShape`, `iLook`, `iPose`, `instanceMatrix`, `instanceColor`). `instanceColor` exists after `setColorAt(0, …)` (Material and colour path) and is `cap × 3` floats.

Check: Tareco (`h` 0.24, `leg` 0.55): `k` 0.432, `L` 0.306. Rafeiro do Alentejo (`h` 0.72, `leg` 0.50): `k` 1.44, `L` 0.25. Teckel (`h` 0.22, `leg` 0.35, `len` 1.80): `k` 0.572, `L` 0.135, `ls` 1.154.

### Shape transform (fixed; step 1 of the vertex shader)

The idle step reads pivots, so the coordinates of the pivots must be fixed. Step 1 is therefore not a prototype. It maps each rest vertex `(x, y, z)` of the table above to a shaped vertex, in reference metres. Let `dL = L − 0.25` and `dz = 0.30 × (ls − 1)`. `size` and `droop` come from `EARS[earsCode]`, `length` from `TAILS[tailCode]`, `snout` from `iLook.z`.

| Parts | y | z | Note |
|---|---|---|---|
| 0 body | `y + dL` | `z × ls` | the body bottom is at `L`, the top at `L + 0.25` |
| 1 neck, 2 head | `y + dL` | `z + dz` | rigid: the head keeps its size |
| 3 snout | `y + dL` | `0.50 + (z − 0.50) × snout + dz` | `snout` 1.00 is the reference box |
| 4, 5 ears | `y`, in two steps (see "The ear, once" below) | `z`, in two steps | **Step A, about the unshifted `PIVOTS.ear` (rest coordinates, `x` signed by `sgn`):** scale the box about it by `size` on all three axes, then roll about it by `sgn × droop × 1.35` rad. **Step B:** add `dL` to `y` and `dz` to `z`, once. No other shift. |
| 6 to 9 legs | `y × (L / 0.25)` | `z × ls` | the leg stretches from the ground; `x` is unchanged |
| 10 tail root | `y + dL` | `z − dz` | the root's front face stays on the rump at `−0.30 ls` |
| 11 tail tip | `y + dL` | `−0.36 + (z + 0.36) × length − dz` | the tip box scales along z about the root's rear face |

`sgn` is `sign(x)` of the ear (the left ear, `x > 0`, has `sgn = +1`). Two rotation helpers fix every sign in this spec. A **roll** by `a` about a pivot `(px, py)` in the x–y plane: `x' = px + (x − px) cos a + (y − py) sin a`, `y' = py + (y − py) cos a − (x − px) sin a`; a point above the pivot moves toward `+x` when `a > 0`. A **yaw** by `a` about a pivot `(px, pz)` in the x–z plane: `x' = px + (x − px) cos a − (z − pz) sin a`, `z' = pz + (z − pz) cos a + (x − px) sin a`; a point behind the pivot (`z < pz`) moves toward `+x` when `a > 0`.

**The idle pivots, in the coordinates after this transform and before the pose** (the idle runs between the shape and the pose, so the pose moves the pivots with their parts):

- Ear pivot: `Pe = (sgn × 0.0525, 0.68 + dL, 0.36 + dz)`. `PIVOTS.ear` holds the unshifted `(0.0525, 0.68, 0.36)`: the base centre of the ear box. **Which one is used where:** the shape step (table row 4, 5) uses the **unshifted** `PIVOTS.ear` (with `x` signed), then adds `(0, dL, dz)`. The idle step works on the vertices that step already shifted, so it rolls about the **shifted** `Pe`. Both are one point: `Pe = PIVOTS.ear (signed) + (0, dL, dz)`. The ear base centre is on `PIVOTS.ear` before step B and on `Pe` after it; a roll about its own pivot does not move that point, so the base centre sits on `Pe` after the shape step and stays there under the idle roll.
- Tail pivot: `Pt = (0, 0.46 + dL, −0.30 × ls)`. `PIVOTS.tail` holds `(0, 0.46, −0.30)`: the centre of the root's front face. Rev. 3 gave `(0, 0.46, −0.30 ls)`, which left `y` unshifted: on a teckel (`dL` = −0.115) the pivot sat 0.115 m above the root.

**The ear, once (worked example: teckel, `h` 0.22, `leg` 0.35, `len` 1.80, `drop-long`).** `L` = 0.25 × 0.35 / 0.65 = 0.1346; `dL` = 0.1346 − 0.25 = −0.1154; `ls` = 1.154; `dz` = 0.30 × 0.154 = 0.0462. `drop-long` is size 1.40, droop 0.95, so the roll is 0.95 × 1.35 = 1.2825 rad. The left ear (`sgn` = +1) has the rest box x 0.03 to 0.075, y 0.68 to 0.80, z 0.34 to 0.38; `PIVOTS.ear` is (0.0525, 0.68, 0.36). Step A: the top centre of the box, (0.0525, 0.80, 0.36), is 0.12 above the pivot; scaled by 1.40 it is 0.168 above it; rolled by 1.2825 rad it goes to x = 0.0525 + 0.168 × sin 1.2825 = 0.2136 and y = 0.68 + 0.168 × cos 1.2825 = 0.7278 (z stays 0.36). Step B adds (0, −0.1154, 0.0462): the top centre ends at (0.2136, 0.6124, 0.4062). The base centre is untouched by step A and ends at (0.0525, 0.5646, 0.4062) = `Pe`; the head top on a teckel is at y = 0.68 + dL = 0.5646, so the base centre sits on the head top. A builder who rolls about `Pe` on the unshifted vertices, or adds `(0, dL, dz)` a second time, moves the base centre off the head top; Gate 1h catches both.

A unit test (Gate 1h) pins the two `PIVOTS` rows to the boxes of `PARTS` and evaluates the table above on the rest vertices for all 11 breeds: body bottom at `L`, body top at `L + 0.25`, leg tops at `L`, foot at 0, the head box on the neck box, the tail root's front face at `−0.30 ls`, and for both ears the base centre at `Pe` (for every breed, all six ear codes) and on the head top. The test uses its own JavaScript mirror of the table (not shipped); Gate 7 (V1 to V3) judges the GLSL.

## Rendering (a build-time prototype, P6-D13)

### Tables (numbers; the unit test checks they are finite)

`EARS` (code: size factor, droop 0..1): 0 `prick` 1.00, 0.00 · 1 `prick-large` 1.45, 0.00 · 2 `half` 1.00, 0.50 · 3 `drop` 1.00, 0.90 · 4 `drop-small` 0.75, 0.85 · 5 `drop-long` 1.40, 0.95. Use: `size` scales the ear box in the shape transform; `droop` rolls the ear outward by `droop × 1.35` rad in the shape transform (both in Shape transform).

`TAILS` (code: lift −1..1, length factor): 0 `up` 0.80, 1.0 · 1 `long-up` 0.85, 1.5 · 2 `sickle` 0.55, 1.0 · 3 `down` −0.80, 1.0 · 4 `hook` −0.60, 1.0 · 5 `curl` 1.00, 1.0 · 6 `short` 0.30, 0.45 · 7 `otter` −0.20, 1.0. Use: `length` scales the tip box along z in the shape transform; `lift` is read by the pose step (the tail pitch is `0.15 + 1.1 × lift × tailK`, a start value of the prototype; positive lifts the tip). **There is no tip curl in Phase 6**: `sickle`, `hook` and `curl` differ from `up` by `lift` only. A curl column is a Phase 7 option.

`POSE` rows, one per pose (index: stand 0, sit 1, lie 2, loaf 3). The row is the shader's whole input about the pose. `gap` is the height of the body bottom above ground (−1 means `L`). `hind` is the hind leg length (−1 means `L`). Angles are radians; a positive pitch lifts the nose, a positive fold swings the foot forward. These are start values. **The builder tunes these numbers, and the pose formulas that read them, against the screenshots of Gate 7.** The evidence records the table before and after. A pose is chosen by an integer index, so no row is ever mixed with another, and the `-1` sentinel is read as a plain test per row.

| Index | Pose | gap | pitch | head | foreMin | foreFold | hind | hindFold | tailK | tailYaw |
|---|---|---|---|---|---|---|---|---|---|---|
| 0 | stand | −1 | 0.00 | 0.00 | 0.00 | 0.00 | −1 | 0.00 | 1.0 | 0.00 |
| 1 | sit | 0.05 | 0.50 | −0.30 | 0.12 | 0.00 | 0.12 | 1.25 | 0.4 | 0.00 |
| 2 | lie | 0.02 | 0.00 | 0.10 | 0.22 | 1.45 | 0.14 | 1.35 | 0.3 | 0.35 |
| 3 | loaf | 0.02 | −0.04 | 0.05 | 0.05 | 0.00 | 0.05 | 0.00 | 0.0 | 1.10 |

`PATTERNS` ids: `plain` 0, `stripes` 1, `patches` 2, `tuxedo` 3, `calico` 4, `points` 5, `socks` 6. A second-colour id is the index in `COAT_HEX` (0–5); 6 means none. `COAT_HEX`: `preto` `#25211f`, `branco` `#efeae0`, `cinzento` `#8a8d93`, `laranja` `#d4862e`, `castanho` `#7b5130`, `fulvo` `#c8a15f`. The collar is `#b3392f`. The material builds the GLSL palette from `new THREE.Color(hex)` so the shader holds linear values, like `instanceColor`.

### Material and colour path (fixed)

- `new THREE.MeshLambertMaterial({ color: 0xffffff })`. **No `vertexColors`**: the geometry has no `color` attribute, and an unbound attribute reads 0 (black).
- `mesh.setColorAt(0, new THREE.Color(1, 1, 1))` before the first render, so three defines `USE_INSTANCING_COLOR` and declares `attribute vec3 instanceColor`. The base colour of a pet is its `instanceColor`, set in linear space from `COAT_HEX[base]`.
- three declares `vColor` in the fragment only under `USE_COLOR`, so the pets do not use it. The vertex shader copies the colour into its own varying: `vBase = instanceColor`.
- `customProgramCacheKey = () => 'pets-v1'`; `onBeforeCompile` replaces `#include <begin_vertex>` (vertex) and `#include <color_fragment>` (fragment); the uniforms are `uPetTime` and `uPetIdle`.
- `mesh.castShadow = false`, `mesh.receiveShadow = true`, `frustumCulled = false`. Normals keep the rest orientation (as the crowd dog does), so a lying pet is lit as if it stood: a known limit, checked in Gate 7 (R2).

### Varyings

| Varying | Type | Value | Used for |
|---|---|---|---|
| `vBase` | `vec3` | `instanceColor` | base colour |
| `vLook` | `vec4` | `iLook` (`second id`, `pattern + 8 × collar`, `snout`, `seed`) | second colour, pattern, collar flag, seed; decoded with `floor(v + 0.5)` |
| `vLocal` | `vec3` | `position` before any change (reference metres) | pattern cells and bands |
| `vPart` | `float` | `aPart` | which part a fragment is on |

### Vertex shader (what is fixed, what is the prototype)

The order is fixed: (1) the shape transform of Shape transform (fixed); (2) the idle rotations, about the pivots of Shape transform; (3) the pose, from `POSE[int(iPose)]`, which moves parts rigidly so that the idle stays attached; (4) the breath offset; (5) the instance matrix. Steps 1, 2 and 4 are fixed. Step 3 is the prototype: Rev. 2 had a first set of pose formulas that the builder may start from or replace. Their text is copied into `docs/evidence/play-mobile-v3/phase-6-rev2-shader.md` (also `git show 9df0bb0`); Gate 7 judges the result, not the formulas. With `ph = uPetIdle × iLook.w × 6.2832` (`uPetIdle` is a float uniform: 1, and 0 under reduced motion) and `t = uPetTime`, in reference metres, with the roll and yaw helpers of Shape transform:

- **Breath.** Add `0.005 × sin(2.4 t + ph)` to `y` of every part of groups T, F and Y (not the legs).
- **Tail sway.** Yaw parts 10 and 11 about `Pt` by `0.18 × sin(1.3 t + ph)` for a dog and `0.25 × sin(1.3 t + ph)` for a cat. A positive angle swings the tip towards +x. The angle is the same for both parts, so the two boxes stay joined.
- **Ear twitch.** Roll parts 4 and 5 about `Pe` by `sgn × 0.25 × pow(max(0, sin(0.7 t + 5 ph)), 20)`: the tips tilt outward (on top of the droop roll of the shape transform). The period is 2π / 0.7 = 9.0 s. The twitch stays above half its peak for about 0.75 s and above a tenth of it for about 1.3 s.
- Nothing else moves in time. There is no wag, no walk bob and no head motion.

**Time wrap.** The three idle rates are 0.7, 1.3 and 2.4 rad/s. Each rate times `20π` s is a whole number of turns (14π, 26π, 48π). So `pets.js` sets `uPetTime = (uPetTime + dt) % PET_PERIOD` with `PET_PERIOD = 20π` (62.83 s) and no term jumps at the wrap. The largest argument is `2.4 × 62.83 ≈ 151` rad, where a float32 has a step of 1 × 10⁻⁵ rad: smooth. A unit test evaluates the three terms at `t` and `t + PET_PERIOD` and asserts equality within 1e-9. **Reduced motion.** `uPetTime` stays 0 and `uPetIdle` is 0, so `ph` is 0 and `t` is 0 for every pet: breath `0.005 sin 0`, sway `0.18 sin 0` or `0.25 sin 0`, and twitch `0.25 × pow(max(0, sin 0), 20)` are all exactly 0. The pets stand in the neutral rest of their pose, the same for every seed (P6-D7). `state.idle` reads `uPetIdle`.

### Fragment shader: the coat paint (the contract)

Replace `#include <color_fragment>` with `diffuseColor.rgb = paint(vBase, vLook, vLocal, vPart)`. The second colour is the palette entry `second`; `pat = int(floor(vLook.y + 0.5)) & 7`; `collar = vLook.y >= 7.5`. Cell noise `h(c) = fract(sin(dot(c, vec3(12.9898, 78.233, 37.719)) + 91.7 seed) × 43758.5453)`.

| Pattern | Paint |
|---|---|
| plain | base everywhere |
| stripes | `second` where `sin(vLocal.z × 38 + vLocal.y × 4 + 6.28 seed) > 0.2` on body, legs, tail and head; not on ears |
| patches | `second` where `h(floor(vLocal × 9)) < 0.38` on all parts except snout and paws |
| tuxedo | `second` on snout, on the belly (`vLocal.y < 0.31` on the body), on the lower neck, and on paws (`vLocal.y < 0.12` on legs) |
| calico | base `branco`; `second` where `h < 0.28`; `preto` where `0.28 ≤ h < 0.5` (cells of 9) |
| points | `second` on ears, snout, legs below 0.15 and the tail tip |
| socks | `second` on legs below 0.12 and the tail tip |

The collar is a band on the neck (`vPart == 1` and `vLocal.y` in 0.44–0.48), colour `#b3392f`. Lambert lighting does the rest. No texture, no map. The thresholds (the 0.31 belly line, the 0.12 paw line, the neck band) are start values for the prototype too: they follow the pose formulas, and Gate 7 reads them.

### Program compile

After the doc loads and the mesh is built, `createPets` shows the group and the mesh (`group.visible = true`, `mesh.visible = true`, `mesh.count = 1`), calls the `compile` option, then restores the three values it saved (hidden, count 0). The scene is in the scene graph already: `createPets` adds the group first. `compile` is `() => { renderer.compile(scene, camera); return renderer.info.programs.filter((p) => p.cacheKey.includes('pets-v1')).length; }`: the **real scene**, so the program gets the scene's lights and fog and is the program the draw uses (a compile of the pets group alone has no lights, and the first draw would build a second program). `state.programs` is the number it returns: the count of `pets-v1` programs only, and never the total (crowd, dressing and shadow parts add other programs while the walk runs). Visibility: in three r186 `compile` visits every mesh of the scene with `scene.traverse` and gathers lights with `traverseVisible` (`WebGLRenderer.js:1408`, `:1460`), so an invisible mesh compiles today. The spec shows the group and the mesh anyway, so that a later three version cannot skip them. **The call is scene-wide:** `renderer.compile(scene, camera)` builds every pending program of the scene, not only the pets program, so the stall at walk entry falls on every `play3=pets` player and carries the cost of the other pending programs (R1). `createPets` times the call: `state.compileMs` is the duration of the whole `renderer.compile(scene, camera)` call, including any other program of the scene that is not built yet. It is an upper bound of the pets share and is not the cost of the pets program alone. The evidence also records `renderer.info.programs.length` before and after the call, so a reader sees how many other programs the call built. Gate 4 step 1 checks that exactly one program whose `cacheKey` contains `pets-v1` exists after the compile, and still exactly one after 300 frames with pets in view, on the day clock (a light count that changes at night is a legal second program and is not asserted). The program key also depends on shadow and light state, and `onEnter` sets the shadow cadence (`atmosphere.setShadowEvery(2)`, `main.js:1586`) while the governor can change the shadow level; so the gate freezes the governor as `frame-budget.mjs` `freezeGovernor` does (stub `perfSystem.gov.feed`, `setGovernorLevel(0)`) before it counts, and records the governor level beside each count. A second program that appears with an unchanged governor level is R1; one that appears after a level change is not. If a second one appears, the compile call is dropped and the first-frame compile is accepted (R1); the evidence then records the first-frame long task instead.

## Placement (G2, G7, R3, R5)

`data/pets.json` holds final points. A person or a script never moves a pet at run time. The points come from one command, and the build reuses it.

**Command.** `node scripts/place-pets.mjs` computes the 20 points from `SEEDS` (in the script), prints two tables (the placement-time clearances, and the **recheck table**: each pet against all the others, which is the clearance table below), and writes `docs/evidence/play-mobile-v3/phase-6-placement.json`; its stdout is committed as `phase-6-placement.txt` (relative paths only; floats rounded to 3 places, so a rerun on another platform leaves the file unchanged). `node scripts/place-pets.mjs --check` reads `data/pets.json`, runs the rules on every `at`, and exits 1 on a failure. `check-play3` calls the same rule functions (`residentErrors`). **The script writes the evidence only; the builder copies `at` and `yaw_deg` into `data/pets.json`.** A rerun leaves the evidence file unchanged (Gate 2).

**Projection.** Metres on the scene plane, x east, z south, around the origin of `data/roads.json` (41.5503, −8.42): the projection of `src/geo.js`. `at` is `[lat, lon]` rounded to 6 places (0.1 m). The script tests the rounded point.

**World** (what the script reads; the counts are in the evidence): solid outlines: `buildings.json`, `buildings-ms.json`, `buildings-traced.json`; landmark outlines of `footprints.json`, except the open landmarks of `cities/braga.json` `walk_open_landmarks` (their pools only); free-standing walls (`walls.json`, thin rectangles); structures; the two monuments of `cities/braga.json` (`fonte-pelicano` and `sao-vicente`: a 6.5 m circle each; the evidence counts 2); open water (`nature.json`); passages through houses (`passages.json`: a corridor of the drawn width plus 2 m, one metre each side); the OSM trees, lamps, bollards and benches of `streetscape.json` and its 20 `rows` points as the squares of `walk.js` `SOLID` (the script does not model `umbrella`, `tall`, `lantern` or `table`: they come from run time); and the `EXTRA_SOLIDS` list. The Arco da Porta Nova is solid whole for a pet (the walker passes between its piers; the passage is roofed). Carriageways: every `primary`, `secondary` and `minor` feature of `roads.json` that is not a tunnel, not `pedestrian` or `living_street`, and whose midpoint is outside the car-free circles of `cities/braga.json` `traffic.car_free`, at its drawn width (`road-network.js`: lanes × lane width + extra; 6 m for `pedestrian`; a kind with no class uses the `residential` width). The filter skips `cls.noCar` classes and does not read the `t.nocar` flag that `road-network.js:204` honours, so a way with that flag still counts as a carriageway. That only adds clearance: the filter is a conservative proxy. Street lines: footways, paths, steps (not `service` ways), pedestrian and living streets, and every minor way inside a car-free circle.

**`EXTRA_SOLIDS`** (defined in the script, empty today): a list of `{ id, at: [lat, lon], half | r, why }`, a square or a circle that joins the solid outlines before any rule runs. It is the path for what the script cannot see. A browser failure of Gate 4 step 3 adds an entry, then the script reruns (the search moves the pet), and the evidence and `data/pets.json` go in one commit. `--check` and `check-play3` read the same list, so a later pet inside it fails E8.

**Rules.** A resident is a circle: `at` and radius `r = home_m`. A clearance is the distance from the centre to the thing, minus `r`; the test is exact and the whole circle is inside it.

| Rule | Check | Limit |
|---|---|---|
| P1 | solid outline | 0.5 m (the walker's `BODY` 0.3 m, plus the pet) |
| P2 | carriageway centreline minus drawn half width | 1.0 m |
| P3 | mission person | 12 m (`PERSON_M`) |
| P4 | festas find | 6 m |
| P5 | extent of every solid prop of every set, on or off | 1.5 m |
| P6 | another circle, edge to edge | 4 m |
| P7 | the walk start (`walk_districts[0].start`) | 3 m |
| P8 | `ms_centre` distance plus `r` | at most 900 m |
| P9 | the centre to the nearest street line | at most 10 m |

**Search.** In roster order, for each resident: the seed is the anchor plus `dx` east and `dz` south. Candidates are the integer-metre points within 45 m of the seed. A candidate passes when P1 to P9 pass against the residents already placed. The lowest cost wins: the distance to the seed plus 0.5 × the street distance beyond 4 m. A tie goes to the first candidate found, scanning from the north-west (x then z, rising). No pet failed, so no seed needed a data-only change.

**Yaw.** The yaw faces the nearest street-line point within 60 m; a pet within 0.3 m of the line faces along it. With no street line within 60 m `yawToward` returns 0 (`place-pets.mjs:322`). Rule P9 (a street line within 10 m) makes that case unreachable for a placed pet.

**What the script cannot see** (Gate 4 checks the centre point in a browser; a failing point goes back through the script as a data-only commit, after its blocker joins `EXTRA_SOLIDS`): the walk collider's own landmark parts (`partSolids`), raised buildings and arcades (`roofed`), the furniture that `streetscape.js` adds at run time (square benches, lanterns every 20 m, café tables), and the terrain height. The script is a geometry proxy for `walk.free`, not a replacement. For a static pet this matters at the centre point only; for the circle it is a Phase 7 input (Deferred to Phase 7, M1).

**Crowd and traffic.** Carriageways keep 1 m of clearance (P2), so no car lane crosses a pet. The crowd walks the street lines (up to 1 500 walkers on desktop), and 8 of the 20 centres lie within 1.0 m of a street line (Tareco, Mimi, Nata, Pantufa, Tigre, Pipoca, Bobi, Trovão; the count is in the evidence, `lane_within_1m`). Walkers pass through those pets. This is accepted as a known visual risk for static pets (R6), as the parent accepts it for props. The measure is in the evidence.

**Result (2026-12-01).** 20 of 20 placed; the recheck of the finished set, each pet against all the others, has 0 errors. Zones: 13. Least clearances over all 20 (table below): solid outline 0.5 m (Piloto, Max), carriageway 1.3 m (Max), mission person 15.8 m (Tareco), find 9.6 m (Bobi), prop 3.5 m (Tigre, to the circle of the Natal rink), nearest other pet 9.3 m (Lua and Pipoca), walk start 3.1 m (Bolinha), centre to street line at most 9.4 m (Bolacha), farthest from `ms_centre` 589 m (Lua). Four negative fixtures (a point inside a building, under the 28 m tree, 2 m from Dona Rosa, in Bom Jesus) fail P1, P5, P3 and P8 respectively; each also fails other rules (a point in a building fails P8 and P9 too), and the unit test asserts only that each fixture's own rule appears.

### Zones

| Zone id | Place | Residents |
|---|---|---|
| `arco` | Arco da Porta Nova (the walk start) | `tareco`, `bolinha` |
| `dds` | Rua Dom Diogo de Sousa | `mimi` |
| `souto` | Rua do Souto | `farrusco`, `nata`, `piloto` |
| `se` | Sé | `riscas`, `fiel` |
| `santa-barbara` | Jardim de Santa Bárbara | `pantufa`, `estrela` |
| `republica` | Praça da República | `bolacha`, `bobi` |
| `avenida` | Avenida Central | `lua`, `pipoca` |
| `theatro-circo` | Theatro Circo | `salsicha` |
| `vinha` | Campo da Vinha | `tigre` |
| `municipio` | Praça do Município | `faisca` |
| `torre` | by the Torre de Menagem | `mel` |
| `santa-cruz` | by Santa Cruz | `max` |
| `coimbras` | by the Capela dos Coimbras | `trovao` |

The Gate 4 tour visits **every resident** (all 20), not one per zone, in the order of `data/pets.json` `residents` (equal to the `SEEDS` order of the script; the tour list is that array, so it needs no module of its own). A unit test asserts that the 20 ids are unique and that the order equals `SEEDS`.

**Pairs near the show radius** (centre to centre, metres, from `phase-6-placement.json`; the tour expectation of Gate 4 step 3 comes from these). Pairs between 59.9 m and 66.1 m: `mel`–`bobi` 59.98, `tareco`–`mimi` 62.05, `piloto`–`bobi` 63.20. No pair lies in 50 to 59.9 m except `bolacha`–`piloto` 57.67 and `max`–`trovao` 50.16 (both shown together by design). The next pairs beyond 66.1 m are `tigre`–`faisca` 67.41 and `farrusco`–`estrela` 73.23. Gate 1c pins this list: the set of pairs inside [59.9, 66.1] equals the three above.

### Final points

Seeds are the input; `moved` is the distance the search moved the point. `at` is `[lat, lon]`. The builder copies `at` and `yaw_deg` from `phase-6-placement.json`.

| id | Seed: anchor, east m, south m | `at` | `yaw_deg` | `home_m` | moved m |
|---|---|---|---|---|---|
| `tareco` | `arco-porta-nova`, +8, +3 | 41.550246, −8.429255 | 351 | 1.5 | 3.8 |
| `mimi` | `arco-porta-nova`, +91, +14 | 41.550074, −8.428546 | 262 | 1 | 25.2 |
| `farrusco` | `rua-do-souto`, −45, 0 | 41.550626, −8.425966 | 172 | 3 | 3.4 |
| `nata` | `rua-do-souto`, +35, 0 | 41.550689, −8.424981 | 352 | 1 | 4.2 |
| `riscas` | `se-braga`, 0, −25 | 41.550201, −8.427094 | 352 | 2 | 4.7 |
| `pantufa` | `santa-barbara`, −12, −10 | 41.551467, −8.426050 | 133 | 2 | 0.6 |
| `bolacha` | `n1250319473` (Café Vianna), 0, +8 | 41.551295, −8.423349 | 66 | 3 | 7.9 |
| `lua` | `avenida-central`, +34, −1 | 41.551693, −8.420408 | 3 | 1 | 2.2 |
| `tigre` | `campo-da-vinha`, +15, +10 | 41.551675, −8.428534 | 331 | 3 | 3.5 |
| `mel` | `torre-menagem`, +10, +30 | 41.551186, −8.423829 | 238 | 2 | 11.8 |
| `piloto` | `n1242340936` (A Brasileira), −10, +6 | 41.550861, −8.423733 | 349 | 3 | 9.1 |
| `bolinha` | `arco-porta-nova`, −6, −8 | 41.550246, −8.429411 | 172 | 2 | 7.3 |
| `fiel` | `se-braga`, −25, 0 | 41.549974, −8.427466 | 256 | 2 | 1.5 |
| `estrela` | `santa-barbara`, +12, +12 | 41.551268, −8.425750 | 24 | 3 | 0.6 |
| `pipoca` | `avenida-central`, +18, −12 | 41.551720, −8.420588 | 183 | 5 | 9.8 |
| `bobi` | `praca-republica`, −12, +14 | 41.551186, −8.423109 | 301 | 2 | 0.5 |
| `faisca` | `praca-municipal`, −20, −12 | 41.551213, −8.428006 | 121 | 5 | 0.4 |
| `salsicha` | `theatro-circo`, −10, +14 | 41.549414, −8.422641 | 154 | 3 | 18.1 |
| `max` | `santa-cruz`, −8, −22 | 41.549432, −8.424177 | 302 | 3 | 15.1 |
| `trovao` | `coimbras`, +12, +18 | 41.549757, −8.424597 | 12 | 2 | 0.1 |

Lua moved 2.2 m from her Rev. 2 point: she no longer sits on `benches[10]` (P6-D10), so her circle is 1.0 m and the search found the ground point above. Every other point is unchanged.

Clearances of each final point: the **recheck table** of `phase-6-placement.txt` (table 2: each pet against all the others; the placement-time column of table 1 differs for `pet`). Metres, edge distances. "3+" and "8+" mean at least the search cap. `street` is the centre's distance to the nearest street line; `area` is the farthest reach from `ms_centre`, rounded to 1 m here (the evidence has one decimal). Checked against `phase-6-placement.txt` table 2 on 2026-12-01: every cell agrees within rounding.

| id | solid | road | person | find | prop | pet | start | street | area |
|---|---|---|---|---|---|---|---|---|---|
| `tareco` | 0.7 | 8+ | 15.8 | 10.8 | 157.2 | 9.5 | 6.4 | 0.5 | 196 |
| `mimi` | 0.6 | 8+ | 44.7 | 54.8 | 130.5 | 59.6 | 68.4 | 0.5 | 133 |
| `farrusco` | 0.6 | 8+ | 44.2 | 254.1 | 144.5 | 67.2 | 282.1 | 3.9 | 129 |
| `nata` | 1.1 | 8+ | 34.2 | 175.7 | 179.6 | 78.4 | 366.3 | 0.8 | 196 |
| `riscas` | 0.8 | 8+ | 20.6 | 174.4 | 105.0 | 35.9 | 186.0 | 2.3 | 47 |
| `pantufa` | 3+ | 8+ | 103.3 | 254.2 | 134.5 | 28.3 | 304.6 | 0.6 | 203 |
| `bolacha` | 1.2 | 8+ | 81.5 | 27.5 | 29.8 | 18.3 | 510.4 | 9.4 | 349 |
| `lua` | 0.8 | 8+ | 323.2 | 14.8 | 33.5 | 9.3 | 761.1 | 1.4 | 589 |
| `tigre` | 0.8 | 2.4 | 145.9 | 166.9 | 3.5 | 59.4 | 169.6 | 0.6 | 247 |
| `mel` | 0.8 | 8+ | 47.7 | 68.2 | 71.4 | 31.8 | 469.7 | 1.7 | 307 |
| `piloto` | 0.5 | 8+ | 29.4 | 71.8 | 75.6 | 31.8 | 470.0 | 1.2 | 299 |
| `bolinha` | 0.7 | 8+ | 15.9 | 18.4 | 166.0 | 9.5 | 3.1 | 1.4 | 209 |
| `fiel` | 1.0 | 8+ | 19.1 | 144.4 | 120.4 | 35.9 | 157.7 | 4.3 | 45 |
| `estrela` | 3+ | 8+ | 71.3 | 227.0 | 153.8 | 28.3 | 317.7 | 1.4 | 196 |
| `pipoca` | 3+ | 1.4 | 305.9 | 12.7 | 44.6 | 9.3 | 743.1 | 0.8 | 580 |
| `bobi` | 3+ | 8+ | 92.2 | 9.6 | 13.5 | 18.3 | 528.3 | 0.7 | 361 |
| `faisca` | 1.1 | 8+ | 88.1 | 150.4 | 21.2 | 59.4 | 150.3 | 5.5 | 182 |
| `salsicha` | 0.7 | 8+ | 192.3 | 15.8 | 197.6 | 122.0 | 563.3 | 5.2 | 369 |
| `max` | 0.5 | 1.3 | 147.3 | 143.4 | 221.8 | 45.2 | 437.1 | 2.4 | 242 |
| `trovao` | 3+ | 8+ | 117.3 | 182.5 | 212.6 | 45.2 | 397.6 | 0.5 | 202 |

The `pet` column is the minimum over all other pets. Farrusco's nearest is Estrela at 67.2 m (Nata, at 78.4 m, is the nearest of Nata's own column, not of Farrusco's).

## Wiring (`main.js`)

- Declare `let pets = null, petsLoad = null, petsDocLoad = null;` next to `dressing` (`main.js:157`). Add `const loadPetsDoc = () => (petsDocLoad ||= fetch(assetUrl('data/pets.json'), { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null));`. One fetch serves the Mochila and the part.
- **Load chain.** In the walk `onEnter` (`main.js:1575`), beside the dressing chain (`:1608`), not after it: `if (play3.has('pets') && !petsLoad) petsLoad = Promise.all([import('./pets.js'), loadPetsDoc()]).then(([m, doc]) => { if (!doc) throw new Error('no pets.json'); pets = m.createPets({ scene, project, walk, doc, lite: LITE, reducedMotion, compile }); }).catch((e) => { console.warn('[braga] play3 pets off', e); });`. The `!petsLoad` guard is needed because `onEnter` runs on every walk entry. The chunk and the doc do not depend on the dressing (`quietNear` is not called), so both start at walk entry, in parallel with it. `compile` is `() => { renderer.compile(scene, camera); return renderer.info.programs.filter((p) => p.cacheKey.includes('pets-v1')).length; }` (Program compile). A failed import or doc load leaves the part off with one `console.warn` (as `dress`). The `dressingLoad` promise resolves to `undefined` (`.then((d) => { dressing = d; })`), so nothing may read its value; Phase 6 does not wait for it. The `eslint-disable` at `:160` stays: Phase 6 does not call `quietNear`.
- `createPets` returns `{ update(dt), state, dispose() }`.
  - `state = { shown, cap, draw: { calls, tris }, cpuMs, compileMs, programs, time, idle, pets }`. `draw` is `{ calls: 1, tris: 144 × shown }` while visible pets exist and the mesh shows, else `{ calls: 0, tris: 0 }`. `cpuMs` is the mean of the last 60 `update` calls in `performance.now()` milliseconds. `compileMs` is the time of the first `compile` call (Program compile). `programs` is the value `compile` returned: the count of `pets-v1` programs. `time` is `uPetTime`. `idle` is `uPetIdle` (1, or 0 under reduced motion). `pets` is the mirror of the 20 residents, built by `mirror(pets, S)` of `pets-core.js` (`{ id, x, y, z, pose, slot }`, scene units, `pose` an index, read only).
- **Two names.** The group is named `pets`. The mesh inside it is named `pets-mesh` (the dressing group does the same: its children are `dress-<id>`). `scene.getObjectByName('pets')` returns the group and is the "absent when off" test. A gate that reads the mesh calls `scene.getObjectByName('pets-mesh')`. The group is hidden while the walk is off or the street is not ready (the `active` and `lanes` guard of `dressing.js:173`–`:181`; the dressing leaves its group as it was while `lanes` is 0, pets hide it). The code sets `group.visible` on every `update` (the dressing does so too, after its `lanes` check) from a cached flag, `group.visible = walk.active && ready`, where `ready` is `walk.state.lanes > 0` as read at the last 0.25 s tick (the tick is the only place that reads `walk.state`, so the flag carries between ticks), and sets `mesh.visible` only when the visible count changes between 0 and more than 0 (so a gate may switch `pets-mesh.visible` off for a frame without `update` switching it on again).
- `update(dt)`, every frame: return early (and hide the group) when `walk.active` is false; advance `uPetTime` (wrapped at 20π; 0 under reduced motion). Every 0.25 s (the first tick runs at once): read `walk.state.lanes` into `ready`; when it is 0, stop (the group is hidden by the flag above, from this frame on); else `shown(...)` with the walker from `walk.position`; read `standAt` for every visible pet and write its matrix (at most 16 `compose` calls). `walk.state` builds collider tests, so the code reads it once per tick and never per frame. **When the id list of the visible set changes, write `iShape`, `iLook`, `iPose` and the colour of every visible pet, not only the new ones**, set `mesh.count` and the `needsUpdate` flags. The rows of a pet depend on the pet and on its slot in the list only.
- Units. `pets-core` works in metres. `pets.js` converts: scene = metres × `S`; `standAt(x * S, z * S)`; `project(lat, lon)` gives scene units once at load (the metres are that value divided by `S`); the walker is `walk.position` divided by `S`. `state.pets` is in scene units (Core). The `y` assertion in Gate 4 is in scene units.
- `debug.play3` gains `get pets() { return pets; }` (null while off), and `draw` becomes `{ calls: (d?.calls ?? 0) + (p?.calls ?? 0), tris: (d?.tris ?? 0) + (p?.tris ?? 0) }` with `d = dressing?.state.draw` and `p = pets?.state.draw`. With no `play3` flag the object `play3` does not exist.

## Mochila: Amigos (moved from Phase 3)

`play3=pets` alone installs no Mochila (`main.js:152`). Amigos needs `play3=mochila,pets` or `play3=1`. The changes:

- `main.js`: `mochilaLoad`'s `Promise.all` (`:1646`) gains a fifth element, `play3.has('pets') ? Promise.race([loadPetsDoc(), new Promise((r) => setTimeout(() => r(null), 3000))]) : null`, and the `.then(([r, fd, cad, m]) …` destructure gains `pd`. A stalled fetch delays the sheet by at most 3 s, then the section is absent in this session; a failed fetch gives null at once. `installMochila` gets a new option `petsDoc: pd` (the parsed document or null).
- `src/mochila.js`: `installMochila({ …, petsDoc })`; `mochilaModel({ …, petsDoc })` replaces `petsDoc: null` at `:273` (an object, as `mochilaModel` expects: `petsDoc.residents`, `mochila-core.js:95`); `SECTIONS` gets `'friends'` after `'postcards'`; `TITLES` gets `friends: 'Друзья'`; `render()` gets one block after the postcards block: `if (model.friends.length)`, a `section('friends', { have: model.friends.filter((f) => f.met).length, total: model.friends.length })`, `ul = sec.grid()`, one `slot()` per friend, and `sec.s.append(sec.d)` as the last line (every other block ends with it, `mochila.js:151`, `:208`, `:234`, `:245`, `:258`; without it `fillDetail` has nowhere to write).
- The slot call: `slot(sec, ul, { id: f.id, ic: speciesOf(f.id), held: f.met, name: t(TITLES.friends), cap: '?', fillDetail: (d) => d.append(el('p', 'mo-empty', empty)) })`. The detail line uses the class `mo-empty`, as the empty detail of the souvenirs (`mochila.js:161`, `:181`; `check-hud.mjs:1962` reads it); `mo-line` is the class of the stamps. `speciesOf` is `(id) => { const r = petsDoc.residents.find((x) => x.id === id); return petsDoc.breeds.find((b) => b.id === r.breed).species; }`: `cat` or `dog`. `name` is the section title, so the aria-label is `Amigos · <ui.empty>` and no pet name shows. `held` is `friend.met`. The detail line is `ui.empty` of `data/mochila.json`. The icons `cat` and `dog` are in `doc.icons`; their `.webp` files are an owner step. Until then the `img` `error` handler falls back to `glyph(id)`, and `glyphFor` returns the `souvenir` glyph for both: 20 identical tiles. This is accepted and recorded; no change to `mochila-icons.js`. The count is the existing `{have} из {total}` row: "0 of 20" in en, "0 de 20" in pt, "0 из 20" in ru.
- The met look (the coat colours, the name, the level, `mochila.json` `ui.level`) is Phase 7. No Phase 6 test covers it: the unmet path is the whole of Phase 6.
- The Mochila reads, never writes. `badgesFor` reads `model.friends`; with 20 unmet friends the badge counts stay as Phase 3 gates them.
- `scripts/check-hud.mjs`: a new state `mochila-pets` (Gate 5). The edits are these, and no others (line numbers are of main on 2026-12-01). The Phase 3 states run `play3=mochila` (`:487`–`:489`), so their assert "no `friends`" stays true and unchanged: `MO_SECS`, `MO_HEAD` and `MO_DOC` keep their values, and `gateMochilaNoDoc` (`:2150`, which compares with `MO_SECS`) is not touched.
  1. `FESTAS_STATES` (`:467`) gains `'mochila-pets'`. `isWalkState` is true for it; `newCtx` already blocks service workers for any state matching `/mochila/` (`:1712`).
  2. `STATE_FLAGS` (`:487`–`:489`) gains `'mochila-pets': 'play3=mochila,pets'`. `gateUrl` adds `festas=1&unreviewed=1` for every `FESTAS_STATES` member (`:492`).
  3. `FESTAS_CLOCK` (`:1659`) gains `'mochila-pets'` with the value of `mochila`; the seed table (`:1721`) gains `'mochila-pets': MOCHILA_SEED`.
  4. New constants: `MO_SECS_PETS = ['books', 'souvenirs', 'finds', 'stamps', 'postcards', 'friends', 'words', 'badges']` and `MO_HEAD_PETS`, the titles of `MO_HEAD` with the sixth added: en `Friends`, pt `Amigos`, ru `Друзья` (`MO_HEAD_PETS[lang][5]`). `gateMochilaNoDoc` and every other reader of `MO_SECS` keep the old list.
  5. The dispatch (`:1758`) gains `if (state === 'mochila-pets') await gateMochila(G, true);` and the function becomes `gateMochila(G, pets = false)`. `gateMochila` takes only `G`, so the boolean is how it learns the state.
  6. Step [2] of `gateMochila` (`:1932`–`:1933`, order and titles by position) compares with `pets ? MO_SECS_PETS : MO_SECS` and `pets ? MO_HEAD_PETS : MO_HEAD`.
  7. Step [3] (`:1937`–`:1938`): the `want` object gains `friends: moCount(lang, 0, 20)` when `pets`; the check compares only the keys of `want`, so in the Phase 3 state a new assert `cnt.friends === undefined` is added. A new line (pets only): every one of the 20 slots of `[data-sec="friends"]` is `.is-empty` and carries the caption "?", the `data-id` list equals the ids of `data/pets.json` in roster order, and each `aria-label` equals `MO_HEAD_PETS[lang][5] + ' · ' + moLine(MO_DOC.ui.empty, lang)`. Opening the detail of one friend slot shows a `.mo-empty` line equal to `ui.empty`.
  8. `moLayout` (`:1881`) becomes `moLayout(G, height, pets)`, and both calls (`:1946`, `:1951`) pass `pets`. When `pets`, it reads `moGridRead(page, 'friends')` and asserts `f.n === 20`, `f.row === exp[1]`, `near(f.w, exp[2])` (the friends grid is a plain `.mo-grid` like the postcards) and `f.rows === Math.ceil(20 / exp[1])`. The closing aggregate (`small`, `cap`, `hscroll` over every `.mo-slot` and `.mo-cap`) now includes the 20 friend tiles and needs no edit: a tile is at least 64 px and its caption is one character.
  9. Step [12] (`:2084`–`:2087`, the scene graph is unchanged) stops comparing `scene.children.length`. When `pets`, `gateMochila` first waits until `window.__braga.play3.pets` and `window.__braga.play3.dressing` are both non-null (30 s), because `pets` implies `dress` and both groups join the scene after the walk starts, and only then reads the names. It reads `names = () => scene.children.map((o) => o.name || o.type).sort()` three times: before (`names0`, in place of `n0` at `:1911`), with the sheet open, and after it closes. The assert: `names(open)` equals `names(shut)`, every name of `names0` is in `names(shut)`, and every extra name of `names(shut)` is `pets` or `dressing` (the extras list must be empty when `pets` is false). A group that joins late no longer fails the check, and a stray scene object still does.
  10. Step [11] (`:2076`–`:2077`, unique icon URLs) changes its cap from 32 to `32 + (pets ? 2 : 0)`: with Amigos shown, `cat.webp` and `dog.webp` are requested too (they may 404 until the art lands, which the existing fallback-glyph assert covers). Round 5 M-B.
- `scripts/mochila.test.mjs:560`: the title "the 7 Mochila rows" becomes "the 8 Mochila rows", and the rows list gains `Друзья` after `{have} из {total}` (so `rows.slice(1, 6)` is unchanged).
- `events.js` and `events.test.mjs` need no change: `mochila_open` already carries "the section id it scrolled to", and `SECTIONS.includes(section)` now accepts `friends`. No Phase 6 caller passes it.
- Amigos code at most 800 B gzip (about 300 B expected: one block). No CSS: `.mo-slot.is-empty`, `.mo-cap` exist. If the measure of Phase 3 says the `mochila` ceiling is exceeded, the first cut is the `aria-label` variant.

## What Phase 7 needs from this phase

1. `pets-core.js` keeps one `pet` object; Phase 7 adds state, timers and targets without changing the shape.
2. `data/pets.json` (the schema, 20 residents, `home_m`, `shy`, `seed`, the `ui` rows), `COAT_HEX` and the 20 friends are in place; the Amigos tiles already read `friends[].met`.
3. The home circles are proven clear of the script's solids, so Phase 7 can let a pet amble inside one once it settles the run-time solids (Deferred to Phase 7, M1).
4. The pose table, the idle and the coat paint are final by Gate 7; Phase 7 adds a pose change on top (M8).
5. `uPetTime` and the instance rows exist; Phase 7 adds a wag row to the vertex shader.

## Content: the 20 residents

Breeds (`shape` values; `leg` is a fraction of `h`). `word.m` / `word.f` are glossary ids from the parent's Pets table (Phase 5 adds them; `cao` and `cadela` are the generic dog words).

| Breed id | Species | Label pt / en | `word.m` / `word.f` | `h` m | `len` | `leg` | `ears` | `tail` | `fur` | `snout` |
|---|---|---|---|---|---|---|---|---|---|---|
| `gato` | cat | o gato, a gata / cat | `gato` / `gata` | 0.24 | 1.15 | 0.55 | prick | long-up | short | 0.35 |
| `podengo` | dog | o podengo / Portuguese Podengo | `podengo` / `podengo` | 0.45 | 1.25 | 0.58 | prick-large | sickle | short | 1.10 |
| `castro-laboreiro` | dog | o cão de Castro Laboreiro / Castro Laboreiro dog | `cao` / `cadela` | 0.58 | 1.20 | 0.50 | drop | down | short | 1.00 |
| `serra-da-estrela` | dog | o cão da Serra da Estrela / Estrela Mountain Dog | `cao` / `cadela` | 0.68 | 1.25 | 0.46 | drop-small | hook | long | 0.90 |
| `cao-de-agua` | dog | o cão de água / Portuguese Water Dog | `cao-de-agua` / `cao-de-agua` | 0.52 | 1.15 | 0.50 | drop | curl | curly | 1.00 |
| `rafeiro-alentejo` | dog | o rafeiro do Alentejo / Alentejo Mastiff | `cao` / `cadela` | 0.72 | 1.20 | 0.50 | drop | down | short | 0.95 |
| `perdigueiro` | dog | o perdigueiro / Portuguese Pointer | `perdigueiro` / `perdigueiro` | 0.54 | 1.20 | 0.52 | drop-long | short | short | 1.10 |
| `barbado` | dog | o barbado da Terceira / Barbado da Terceira | `cao` / `cadela` | 0.52 | 1.15 | 0.50 | drop | curl | long | 1.00 |
| `teckel` | dog | o teckel / dachshund | `cao` / `cadela` | 0.22 | 1.80 | 0.35 | drop-long | down | short | 1.10 |
| `labrador` | dog | o labrador / Labrador | `cao` / `cadela` | 0.56 | 1.20 | 0.50 | drop | otter | short | 1.00 |
| `rafeiro` | dog | o rafeiro / mixed-breed dog | `rafeiro` / `rafeiro` | 0.40 | 1.20 | 0.52 | half | up | short | 0.90 |

Coat words (colours `preto`, `branco`, `cinzento`, `laranja`, `castanho`, `fulvo`; `stripes` → `tigrado`, `patches` → `malhado`, `calico` → `tricolor`) are the other nine of the 17 ids of E9. Russian labels (unreviewed, drafted here): кошка и кот; португальский поденгу; собака из Кастро-Лабореиру; собака серра-да-Эштрела; португальская водяная собака; рафейру-ду-Алентежу; португальская легавая; барбаду-да-Терсейра; такса; лабрадор; дворняга.

Residents. Coat is `base / second / pattern`; the hex values are the palette above. Zone ids, seeds and final points: Placement.

| id | Name | Sex | Species, breed | Coat | `h` m | Zone | Pose | `home_m` | Collar | Shy |
|---|---|---|---|---|---|---|---|---|---|---|
| `tareco` | Tareco | m | cat, brown tabby | castanho / preto / stripes | 0.24 | `arco` | loaf | 1.5 | no | no |
| `mimi` | Mimi | f | cat, calico | branco / laranja / calico | 0.24 | `dds` | sit | 1.0 | no | yes |
| `farrusco` | Farrusco | m | cat, black | preto / — / plain | 0.24 | `souto` | sit | 3 | no | no |
| `nata` | Nata | f | cat, white | branco / — / plain | 0.24 | `souto` | sit | 1.0 | no | yes |
| `riscas` | Riscas | m | cat, grey tabby | cinzento / preto / stripes | 0.24 | `se` | lie | 2 | no | no |
| `pantufa` | Pantufa | f | cat, tuxedo | preto / branco / tuxedo | 0.24 | `santa-barbara` | lie | 2 | no | no |
| `bolacha` | Bolacha | m | cat, ginger | laranja / — / plain | 0.24 | `republica` | sit | 3 | no | no |
| `lua` | Lua | f | cat, colour-point | branco / castanho / points | 0.24 | `avenida` | sit | 1.0 | no | yes |
| `tigre` | Tigre | m | cat, orange tabby | laranja / castanho / stripes | 0.24 | `vinha` | sit | 3 | no | no |
| `mel` | Mel | f | cat, orange and white | laranja / branco / patches | 0.24 | `torre` | sit | 2 | no | yes |
| `piloto` | Piloto | m | dog, Podengo | fulvo / branco / patches | 0.45 | `souto` | sit | 3 | yes | no |
| `bolinha` | Bolinha | f | dog, rafeiro | castanho / branco / socks | 0.40 | `arco` | lie | 2 | yes | no |
| `fiel` | Fiel | m | dog, Castro Laboreiro | castanho / preto / stripes | 0.58 | `se` | lie | 2 | yes | no |
| `estrela` | Estrela | f | dog, Serra da Estrela | fulvo / — / plain | 0.68 | `santa-barbara` | sit | 3 | yes | no |
| `pipoca` | Pipoca | f | dog, water dog | preto / branco / patches | 0.52 | `avenida` | stand | 5 | yes | no |
| `bobi` | Bobi | m | dog, Rafeiro do Alentejo | branco / castanho / patches | 0.72 | `republica` | lie | 2 | yes | no |
| `faisca` | Faísca | m | dog, Pointer | fulvo / branco / tuxedo | 0.54 | `municipio` | stand | 5 | yes | no |
| `salsicha` | Salsicha | f | dog, dachshund | castanho / — / plain | 0.22 | `theatro-circo` | sit | 3 | yes | no |
| `max` | Max | m | dog, Labrador | preto / — / plain | 0.56 | `santa-cruz` | sit | 3 | yes | no |
| `trovao` | Trovão | m | dog, Barbado da Terceira | cinzento / — / plain | 0.52 | `coimbras` | lie | 2 | yes | no |

Summary: 10 cats (brown tabby, calico, black, white, grey tabby, tuxedo, ginger, colour-point, orange tabby, orange and white), 10 dogs (7 Portuguese breeds, the Azorean barbado included, plus a mixed rafeiro, a teckel and a labrador). `shy` is data only in Phase 6. The poses fill six cells: **cat sit** (Mimi, Farrusco, Nata, Bolacha, Lua, Tigre, Mel), **cat lie** (Riscas, Pantufa), **cat loaf** (Tareco), **dog sit** (Piloto, Estrela, Salsicha, Max), **dog lie** (Bolinha, Fiel, Bobi, Trovão), **dog stand** (Pipoca, Faísca). There is no cat stand and no dog loaf. Gate 7 photographs all 20.

## Build order (each step leaves the tree buildable)

| Step | Work | Checkpoint (all must pass before the next step) |
|---|---|---|
| C0 | Re-measure the reference runs (Gate 8: the two `p-natal` reference cells, three loads each, and one load per `p-day` cell without `--expect-play3`, for headroom only) and the bytes before (`phase-6-bytes-before.txt`). Stop if the phone reference median leaves fewer than 3 calls under 191. | the reference evidence files exist |
| C1 | `src/pets-core.js` and `scripts/pets.test.mjs` (Gate 1 a, b, d, e, f, g, h). No `data/pets.json` yet. | `npm test` |
| C2 | `data/pets.json` (copy `at` and `yaw_deg` from the evidence), `src/pets-check.js`, `checkPets` in `check-play3.mjs`, the `check-pt.mjs` row, `vercel.json` `noindex`; Gate 1 c. | `npm test`; Gate 2: `check-play3 --strict` and `place-pets --check` |
| C3 | `src/pets.js` and the `main.js` wiring, with the start `POSE` values and the first coat paint; compile; `debug.play3` changes. | `npm run build`; Gate 4 steps 1, 2 and 3 on a served build; Gate 6 |
| C4 | The prototype loop: tune `POSE`, the pose formulas and the paint thresholds against screenshots until the pose sheet passes. | Gate 7 (read by the agent, recorded) |
| C5 | Amigos: `mochila.js`, `ui.js`, `main.js` fifth element, `mochila.test.mjs`, `check-hud` state `mochila-pets`. | `npm test`; Gate 5 |
| C6 | Budgets, bytes, existing gates, `feature_list.json`, `claude-progress.md`, evidence. | Gates 3, 8, 9, 10 |

## Files (the write allowlist)

| Path | Action | Content |
|---|---|---|
| `src/pets-core.js` | new | constants, tables, `PIVOTS`, `hash01`, `shapeOf`, `makePet`, `rowsOf`, `shown`, `mirror` |
| `src/pets.js` | new | `petGeometry`, material and shaders, `createPets` |
| `src/pets-check.js` | new | `petsErrors` and the constant `PHASE5_TOTAL` (node only; the browser never requests it) |
| `data/pets.json` | new | the schema and the 20 residents above (`at`, `yaw_deg` copied by the builder from the evidence file) |
| `scripts/place-pets.mjs` | edited in this spec's Rev. 3 commit | the placement rules P1 to P9, `EXTRA_SOLIDS`, the search, `recheck`, `--check`; writes the evidence JSON only and prints two tables |
| `src/main.js` | edit | `loadPetsDoc`, the pets chain in `onEnter`, `pets?.update(dt)` at `:2255`, `debug.play3` getter and `draw` sum, the fifth `Promise.all` element and the `petsDoc` option |
| `src/mochila.js` | edit | `petsDoc` option, `SECTIONS`, `TITLES`, Amigos block |
| `src/locales/ui.js` | edit | `'Друзья': ['Amigos', 'Friends']` (tuple order pt, en, as the neighbouring rows) |
| `scripts/pets.test.mjs` | new | unit tests (Gate 1) |
| `scripts/mochila.test.mjs` | edit | title and `Друзья` in the `ui.js` rows test (`:560`) |
| `scripts/check-play3.mjs` | edit | `checkPets`, `'pets.json': checkPets` at `:136` |
| `scripts/check-pt.mjs`, `data/lt-exceptions.json` | edit | a `files` row `{ name: 'data/pets.json', required: false }` (`:109`); an exception row (rule, text, reason) only if LanguageTool reports a match on a `{o}` line (no match, no edit to `lt-exceptions.json`) |
| `scripts/check-hud.mjs` | edit | `pets-scene` (new `PLAY3_STATES` member, `PLAY3_CLOCK` rows, the `runPlay3` dispatch, `gatePetsScene`, `gatePlay3Off` asserts); `mochila-pets` and the nine Amigos edits of Mochila: Amigos (`MO_SECS_PETS`, `MO_HEAD_PETS`, `gateMochila(G, pets)`, `moLayout(G, height, pets)`, the name-based scene check); `play3Open(sizeId, lang, tag, extra, stepId, ctxExtra = {})` passes `ctxExtra` to `newCtx` (Gate 4 step 5 needs `{ reducedMotion: 'reduce' }`); `newCtx` (`:340`) takes `reducedMotion: extra.reducedMotion ?? 'no-preference'`, because today it sets `'no-preference'` after the spread and would override `extra` |
| `vercel.json` | edit | `noindex` for `/data/pets.json` |
| `docs/specs/play-mobile-v3.md` | edit after acceptance | the pointer lines below |
| `perf/budgets.json`, `scripts/check-walk.mjs`, `src/mochila.css`, `src/mochila-core.js`, `src/mochila-icons.js`, `src/events.js` | no edit | limits unchanged; `--expect-play3` already reads `play3.draw`; no CSS; the model already reads `petsDoc.residents`; the glyph fallback is accepted; the event is generic |
| `assets/mochila/cat.webp`, `dog.webp`, `data/mochila.json` (`icon_v`) | owner step | art for the two silhouettes; `icon_v` raised in the same commit; the glyph shows until then |
| `docs/evidence/play-mobile-v3/phase-6-*` | new (`git add -f`) | the files below. `phase-6-placement.json` and `.txt` exist from Rev. 2 and are refreshed in Rev. 3; `phase-6-rev2-shader.md` is the copy of the Rev. 2 pose formulas (Rev. 4). Builder outputs: `phase-6-units.txt` (Gate 1), `phase-6-check-play3.txt` (Gate 2), `phase-6-verify.txt` (Gate 3), `phase-6-scene.txt` (Gate 4: the tour table, the times, `compileMs`, `cpuMs`, the program counts), `phase-6-amigos.txt` (Gate 5), `phase-6-off.txt` (Gate 6), `phase-6-pose-sheet.md` and `phase-6-pose-*.png` (Gate 7), `phase-6-walk-<cell>-<arm>-<n>.txt` (Gate 8: cell `p-day-start`, `p-day-se-braga`, `p-natal-start`, `p-natal-avenida`; arm `pets` for all four cells, `ref` for the two `p-natal` cells and, for headroom only, load 1 of the two `p-day` cells; load `n` 1 to 3), `phase-6-budget-info.txt` (Gate 8: the info lines), `phase-6-bytes-before.txt` and `phase-6-bytes.txt` (Gate 9), `phase-6-check-pt.txt` |
| `feature_list.json`, `claude-progress.md` | edit | `feature_list.json`: one new row in the shape of `braga-070` (`id` the next free `braga-NNN`, `priority`, `area` `walk`, `title` "Play v3 Phase 6: static pets and the Amigos tiles (docs/specs/play-mobile-v3-phase-6.md)", `user_visible_behavior` the text of CUJ P6-1 and P6-5, `status` `in-progress` until every gate passes and `passing` after (the legend of the file), `verification` the Gate commands, `evidence` the evidence names, `notes` the branch), and `last_updated` raised. `claude-progress.md`: one entry with the date, the gates run, the evidence names, the open items (art for `cat.webp` and `dog.webp`; Phase 7 inputs) |

Not touched: `src/people.js`, `src/walk.js`, `src/dressing.js`, `src/streetscape.js`, `src/models/kit.js`, `src/crowd-models.js`, `src/learn*.js`, `src/mochila-core.js`, `src/mochila-store.js`, `src/mochila-rules.js`.

## Strings (pt-PT, en, ru; unreviewed)

| Where | pt | en | ru |
|---|---|---|---|
| `ui.js` row (Mochila section title) | Amigos | Friends | Друзья |
| Amigos count | `{have} de {total}` (existing row) | `{have} of {total}` | `{have} из {total}` |
| Amigos caption | "?" (a literal) | same | same |
| Amigos detail | `ui.empty` of `mochila.json` (existing) | same | same |
| `pets.json` `ui`, seven rows | the parent table "Pet lines", copied unchanged | same | same |
| Breed labels | Content | Content | Content |

Phase 6 shows the section title, the count, "?" and the existing empty line. The pet names and the labels appear on screen from Phase 7. **`check:pt` covers `pets.json`** once the row is added to `files` in `scripts/check-pt.mjs` (`:109`; today the list is `learn`, `calendar`, `festas`, `mochila`): `lines()` collects every object with a string `pt` (the breed labels and the seven `ui` rows), and the line `text.replace(/\{[a-z]+\}/g, '1')` already sends `{o}`, `{name}` and `{n}` as the number 1. A match on those lines needs a row in `data/lt-exceptions.json` with a reason. `check:pt` needs a local LanguageTool and is not in `verify`; the build records its output, or the line "LanguageTool not available", in `phase-6-check-pt.txt`. The pt-PT reviewer signs `pets.json` at ship-text.

## Gates

Order: units, check, verify, scene state, Amigos, off, pose sheet, budgets, bytes, existing gates. Each "done" carries the command and its output in `docs/evidence/play-mobile-v3/phase-6-*.txt`.

1. **Units.** `npm test`. `scripts/pets.test.mjs` runs:
   - (a) `petGeometry()` has 12 parts, 432 vertices, 144 triangles; `PARTS` has 12 rows.
   - (b) `shapeOf` gives `k × (L + 0.25) = h` for all 11 breeds, within 1e-9.
   - (c) `petsErrors`: each of E1 to E10 with one failing fixture, and the real data passing. E9 in four modes: `glossaryIds` null (one notice, no error); `glossaryTotal` 22 with none of the 17 ids present (one notice naming them); `glossaryTotal` 117 with one id missing (an error); `glossaryTotal` 22 with 16 of the 17 ids present (an error). `residentErrors` fails four negative fixtures (in a building, under the tree, by a person, in Bom Jesus): each result contains its own rule id (P1, P5, P3, P8); other ids may appear. The `placement` strings sort to E6, E7 or E8 by rule number. A resident inside an `EXTRA_SOLIDS` entry fails P1. `data/pets.json` `at` and `yaw_deg` equal the evidence file for all 20; `seed`, `home_m`, `zone` equal `SEEDS`; `palette` equals `COAT_HEX`. The Gate 4 tour list (the order of `data/pets.json` `residents`) holds 20 unique ids and equals the `SEEDS` order. The metres of each resident, computed with `toM` of `place-pets.mjs`, equal `project(lat, lon) × 4` of `createProjection` (`src/geo.js`, origin of `cities/braga.json`) within 0.05 m. The set of resident pairs whose centre distance lies in [59.9, 66.1] m equals `mel`–`bobi`, `tareco`–`mimi` and `piloto`–`bobi` (Zones). No resident has more than 4 residents (itself included) within 60 m. The three poses of the budget gate each give `shown(pets, walker, 16, []).length === 2`: the walk start (`perf/budgets.json` `walk.probe.start`) and the sites `avenida-central` and `se-braga` of `walk.sites` (the third site, `praca-republica`, is not used); the pose `x` and `z` are scene units, and the walker in metres is that value × 4.
   - (d) `shown`: cap 8 and 16 (with 20 synthetic pets); the result is sorted by `index`; nothing beyond 60 m for a new pet; a kept pet stays to 66 m; a pet at 63 m does not flicker over 100 random steps; over the cap the nearest are kept, and an equal distance goes to the lower index. The carry case with the real positions: walker at Mimi with `current` = [Tareco] gives both; with `current` = [] gives Mimi only (62.05 m is inside the hysteresis band).
   - (e) `makePet` and `rowsOf`: position in metres, `yaw` in radians from `yaw_deg`, pose index from the name, species from the breed; `rowsOf` gives equal rows for the same pet in any list order (slot independence) and the `iLook` fields of Shape map; the coat ids map `second` null to 6. `mirror(pets, S)` returns 20 rows of `{ id, x, y, z, pose, slot }` in roster order, `x` and `z` equal to the core metres × `S`, `pose` an index, and a fresh array on every call.
   - (f) The three idle terms at `t` and `t + PET_PERIOD` agree within 1e-9; with `t = 0` and `uPetIdle = 0` (so `ph = 0`) all three terms are exactly 0 for any seed; `POSE`, `EARS`, `TAILS`, `PARTS` rows are finite and have the stated lengths; `hash01` equals the one of `mochila-rules.js`; `RULES.PERSON_M` equals `PERSON_M` of `festas-core.js`.
   - (g) Source tests: `pets-core.js` imports neither `three`, `mochila-rules.js` nor a storage object; neither `pets.js` nor `pets-core.js` contains `setItem`, `localStorage` or `quietNear`.
   - (h) The shape transform: `PIVOTS.ear` is the base centre of the ear box and `PIVOTS.tail` the centre of the tail root's front face of `PARTS`, within 1e-9. A JavaScript mirror of the Shape transform table (in the test file, not shipped) maps the rest vertices for all 11 breeds: body bottom at `L`, body top at `L + 0.25`, leg tops at `L`, feet at 0, the head box on the neck box, the tail root's front face at `−0.30 ls`, within 1e-9. **Ears (CPU assertions):** for both ears of all 11 breeds, the mirror of step A then step B puts the ear base centre at `Pe = PIVOTS.ear (signed) + (0, dL, dz)` within 1e-9 (a second `(0, dL, dz)` shift, or a roll about `Pe` on unshifted vertices, fails this); that `y` equals the head top, `0.68 + dL`, and its `x` and `z` lie inside the head box's `x` and `z` ranges; and with droop 0 the shaped ear box is the rest box scaled by `size` about its base centre. The worked teckel numbers of Shape transform are one fixture: base centre (0.0525, 0.5646, 0.4062), left ear top centre (0.2136, 0.6124, 0.4062), within 1e-3. A roll of the base centre about `Pe` by any idle angle leaves it on `Pe`. The roll and yaw helpers move a point above the pivot (roll) and a point behind it (yaw) toward `+x` for a positive angle.
2. **Data check.** `node scripts/check-play3.mjs --strict` prints `ok  pets.json: 0 warning(s); 20 residents, 11 breeds`, the line `note: pets words: 17 of 17 ids missing in data/learn.json (Phase 5 is not merged)` while Phase 5 is not merged, and exits 0. `node scripts/place-pets.mjs --check` prints `ok  20 residents pass P1-P9`. `node scripts/place-pets.mjs` then `git diff --exit-code docs/evidence/play-mobile-v3/phase-6-placement.json` prints nothing (the rerun is stable).
3. **Verify.** `npm run verify` passes.
4. **Scene state `pets-scene`.** `node scripts/check-hud.mjs --base http://localhost:5471/ --states pets-scene --langs en`. Pets show no text, so the state runs through the existing filter of `runPlay3` (`phone-p` and `desktop`, language `en`; the other cells return at once). Query `play3=1&hud=2&festas=1&learn=1&unreviewed=1`. `PLAY3_CLOCK` gets two rows: `pets-scene-1` (2026-05-13T12:00+01:00, `day`) and `pets-scene-2` (2026-12-10T18:30+00:00, `night`, Natal on). `runPlay3` dispatches `pets-scene` to a new `gatePetsScene`. `gatePlay3Off` gets the asserts of Gate 6. Steps:
   1. At the walk start (clock 1): `play3.pets.state.shown >= 2` within 3 s after `walk.state.lanes > 0` (record the time); `play3.pets.state.draw` equals `{ calls: 1, tris: 144 × shown }`; the **mesh** has `castShadow` false and `receiveShadow` true, read as `scene.getObjectByName('pets-mesh')` (the group `pets` is another object, and its `castShadow` says nothing about the mesh); no `pageerror` (`check-hud.mjs` collects `pageerror` only, `:2606`; a failed request or a `console.warn` is not counted, so the two failed image requests for the missing `assets/mochila/cat.webp` and `dog.webp` in the Amigos state of Gate 5 are expected and are not errors until the art lands). Programs (with the governor frozen, Program compile): count the entries of `renderer.info.programs` whose `cacheKey` includes `pets-v1` (the total of all programs is never compared). The count is exactly 1 at the first visible frame, `state.programs === 1`, and the count is still exactly 1 after 300 frames (R1). Record `compileMs` and the total program count before and after the compile call (the evidence of Program compile).
   2. `state.cap` is 8 on the phone profile and 16 on desktop.
   3. A tour of all 20 residents, in the order of `data/pets.json` `residents`. The metres of a resident are `project(lat, lon)` divided by `S`. For each stop: `walk.teleport(x, z)` to its point (scene units); poll every 100 ms, at most 3 s, until `walk.state.lanes > 0` and `state.pets[i].slot >= 0` (the tick is 0.25 s, so the pet appears within 0.25 to 0.5 s); then wait two more ticks (0.5 s), so that `y` has been written; then assert:
      - `walk.teleport(x, z)` returned true (it refuses exactly the points where `walk.free` is false, `walk.js:1090`, so a separate `walk.free` assert would be the same test) and `standAt(x, z).roofed === false`. The walker then stands on the pet: that is by design (R5);
      - `state.pets[i].slot >= 0`, and `|state.pets[i].y − standAt(x, z).y| < 0.01` (scene units);
      - **the draw count, deterministic:** `state.draw.calls === (state.shown > 0 ? 1 : 0)` and `state.draw.tris === 144 × state.shown` at every stop (the per-feature cap of Gate 8);
      - **the show bracket**, with `d` the centre distance in metres from `walk.position / S` to each resident: every resident with `d <= 59.9` (`SHOW_M` minus 0.1 m) has `slot >= 0`; every resident with `d > 66.1` (`HIDE_M` plus 0.1 m) has `slot === −1`; and `state.shown` is at least the count with `d <= 59.9`, at most the count with `d <= 66.1`, and at most `state.cap`. The 0.1 m margins cover the rounding of `at` (0.1 m), the projection (under 0.05 m) and a float tie. A resident with `d` in (59.9, 66.1] may be shown or not: `shown()` keeps the pets of the previous stop out to 66 m and adds new ones only within 60 m, so the tour order decides it, and the gate does not. The three pairs in that band are in Zones (`mel`–`bobi`, `tareco`–`mimi`, `piloto`–`bobi`); Gate 1c pins them. Example: at the Mimi stop (after Tareco) `shown` is 2 (Tareco carried at 62.05 m), the bracket is 1 to 2, and both pass.

      A failing resident goes back through the script (Placement, `EXTRA_SOLIDS`). A bracket failure is a failure of `shown()` or of the data, never a reason to widen the margins.
   4. Clock 2 (Natal on): the step 3 asserts for the residents of `republica` and `avenida` (Bolacha, Bobi, Lua, Pipoca). Every one of the 20 residents passes the clearance test against `dressing.placement()`: for each entry, `placement()` returns `{ site, kind, x, z, r, w, d, ry }` in scene units, `r` for a circle and `null` for a rectangle, `w` and `d` the full width and depth of a rectangle and `null` for a circle (`dressing.js:198`; a test is `r != null`, never `r !== undefined`); the extent is `r` when `r != null`, else `hypot(w, d) / 2` (half the diagonal, as `dressing-check.js` computes it); the circle radius of the resident is `home_m`; the test is `distance(centre, prop) × 4 − extent × 4 − home_m ≥ 1.5` in metres.
   5. Reduced motion: `play3Open` gets the context extra `{ reducedMotion: 'reduce' }` (Files: `check-hud.mjs`), and `state.time` reads 0 twice, one second apart and `state.idle` reads 0; in the default context the two `time` reads differ and `state.idle` is 1.
   6. The `play3-off` asserts of Gate 6.
   7. **Draw cap at the budget poses (the per-feature cap of Gate 8), on `phone-p` and `desktop`, clock 1.** The poses are the three of Gate 8: `perf/budgets.json` `walk.probe.start`, and `walk.sites['avenida-central']` and `walk.sites['se-braga']` (`{ x, z, yaw }` in scene units; the gate reads the file). For each, in that order: `walk.teleport(x, z)` (true), `walk.turn(yaw, 0)`, poll until `walk.state.lanes > 0` and `state.shown > 0` (100 ms, at most 3 s), wait two more ticks; then assert `state.shown >= 2`, `state.shown <= state.cap`, `state.draw` equals `{ calls: 1, tris: 144 × state.shown }`. One draw call however many pets show: no median, no timing, no crowd in the number. Output: `phase-6-scene.txt`.
5. **Amigos (`mochila-pets`).** The state, and every edit of `check-hud.mjs` that it needs, are listed in Mochila: Amigos (ten edits). It runs through the existing loops at the four gate sizes in en, pt and ru, with `gateMochila(G, true)`: 20 tiles (`.mo-slot` in `[data-sec="friends"]`), each unmet (`.is-empty`) with the caption "?", the count `0 of 20` in en, `0 de 20` in pt and `0 из 20` in ru, no overflow; the section order is `books, souvenirs, finds, stamps, postcards, friends, words, badges`. With `play3=mochila` alone (the Phase 3 state) the order has no `friends`.
6. **`play3-off`.** With no flag or `play3=dress`: no request for `pets.json` or a pets chunk (the `bad` regex of `gatePlay3Off` gains `pets`), `scene.getObjectByName('pets')` and `scene.getObjectByName('pets-mesh')` are both absent (the group and the mesh), no `friends` section in the Mochila DOM, and `window.__braga.play3?.pets` is null or undefined (assert `== null`).
7. **Pose sheet, read by the agent (the shader gate).** Playwright, desktop size, day. For **every** resident (20), in the order of the data, with the camera pose below, take a screenshot.

   **Camera pose (first person; the formula).** The third-person camera cannot frame a pet at 3 to 4 m. It sits `BACK × zoom` = 4.6 m × 0.8 = 3.68 m from the head (0.3 rad above level, so 3.52 m behind the walker on the ground), and it looks at the walker's chest. A walker who stands 1.6 to 2.6 m beyond a pet leaves the camera 5.1 to 6.1 m from it; a pet 3 to 4 m from the camera on the view axis stands inside the walker's body. The gate uses `walk.setView('first')` (the figure is hidden, the camera is the walker's eye at 1.7 m, `walk.state.camM` is 0). With the pet's scene position `P = (state.pets[i].x, state.pets[i].z)`, its heading `ψ = yaw_deg × π / 180`, a distance `d` in metres and an angle `β` off its heading (the viewer stands front-quarter on the pet):
   - `u = (sin(ψ + β), −cos(ψ + β))` (the direction from the pet to the viewer, walk convention);
   - the walker point `W = P + d × S × u` (scene units, `S` = 0.25);
   - the walker yaw `ψ + β + π` (forward is `−u`, so the walker faces the pet);
   - the pitch `−atan(dy / d)` with `dy = 1.7 + (standAt(W).y − pet.y) / S − 0.5 × h` in metres, `h` the breed's shoulder height: the middle of the pet is at the centre of the frame (positive pitch looks up);
   - `walk.teleport(W.x, W.z)`, then `walk.turn(yaw, pitch)`; wait 1 s (the eye height eases at 12 per second and the first tick must have run).

   The first candidate `(d, β)` of the list that passes is used: (3.5 m, +40°), (3.5, −40°), (3.0, +40°), (3.0, −40°), (4.0, +40°), (4.0, −40°), (3.5, +70°), (3.5, −70°). A candidate passes when `teleport` returns true and `walk.free` is true at every 0.5 m along the line from `W` to 0.5 m before `P` (a step of `0.5 × S` = 0.125 scene units; `W`, `P` and `debug.camera.position` are scene units, and every metre figure below is the scene distance × 4; the collider holds the buildings, the walls and the furniture, so the sight line is clear of them; a passer-by is not in it and may still cross the frame, and the shot is then taken again). The sheet records the candidate. When none passes, that pet fails the gate and the sheet says why. Before each shot the gate asserts: `walk.state.view === 'first'`; the horizontal distance from `debug.camera.position` to `P`, times 4, lies in [2.9, 4.1] m; the body centre `(P.x, pet.y + 0.5 × h × S, P.z)` projects inside the middle half of the frame (`new camera.position.constructor(x, y, z).project(camera)`, both NDC values within ±0.5); the pet's `slot` is at least 0. The shot is clipped to a 400 × 400 CSS-pixel box around the projected centre, at device scale 2. Also phone-p for the six representatives: Mimi (cat sit), Riscas (cat lie), Tareco (cat loaf), Piloto (dog sit), Fiel (dog lie), Pipoca (dog stand). The agent reads every screenshot with Read and records in `phase-6-pose-sheet.md`, per pet: pose, species, coat as drawn against the data, and a pass or fail for each of five checks: (V1) every paw touches the ground and no box floats or sinks; (V2) the head sits on the neck and the ears on the head; (V3) the tail sits on the rump; (V4) the coat shows the data colours and the pattern (not black unless the coat is `preto`); (V5) the pet reads as a cat or a dog, and a lying or loaf pet is distinguishable from a sitting one at the same camera. The gate fails when one of the six cells has no screenshot or any check is a fail. **The repeatable V5 line.** For each pet the gate takes one more frame with `scene.getObjectByName('pets-mesh').visible = false` (`update` does not write `mesh.visible` while the count stays above 0, Wiring), waits two frames, and restores it. The pixels that differ between the two frames inside the clip (summed channel difference above 48) form the pet's mask; the gate takes the largest connected region and records its height in pixels, `m`. The size-free ratio is `r = m × d / (focal × h)`, with `focal = (viewport height / 2) / tan(31°)` in pixels (the vertical field of view is 62°, `walk.js:33`) and `d`, `h` in metres. The V5 pass line: per species, the largest `r` of the lie and loaf pets is below the smallest `r` of the sit and stand pets. `r` also moves with how oblique the camera is (the candidates run from +40° to ±70°), so the sheet records the margin per species, `min r (sit, stand) / max r (lie, loaf)`, and the candidate `β` of each pet. A margin below 1.10 is marked narrow: it still passes the line, and the agent compares the two frames of the narrow pair by eye before V5 is signed. An empty mask (the pet does not draw) fails V1 for that pet. The sheet records every `r`, the threshold and the `POSE` table before and after tuning. Nothing else in the vertex shader is gated on paper.
8. **Budgets (B1).** **Only absolute limits pass or fail.** Phone: at most 191 calls and 1 590 000 triangles. Desktop: at most 329 calls and 3 360 000 triangles. Both tiers also keep the floors of `perf/budgets.json` (`minCalls`; unchanged file). They are judged on every load, at every pose where pets draw. A relative band between a pets arm and a reference arm is **not a gate**: rounds 2 to 4 reopened it three times, because crowd and traffic calls differ between page loads and because the two arms settled for different times. The reference arm and the measured delta are an `info` line in the evidence and have no pass or fail. The pets' own cost is gated by a cap check that has no noise (below).
   - **Poses (all `shown = 2`, pinned by Gate 1 c).** The walk start (`walk.probe.start`; Tareco 7.9 m, Bolinha 5.1 m), `--site avenida-central` (Lua 20.4 m, Pipoca 32.2 m), `--site se-braga` (Fiel 2.4 m, Riscas 37.7 m). Mimi (69.5 m from the start) is out of range there. `praca-republica` is not used for pets: no pet is within 60 m of it (Bobi 75 m), so `shown` is 0 there and nothing could be measured.
   - **Runs.** `node scripts/check-walk.mjs --budget only --query '<q>' [--site <id>] --date <d> --time <t>`, for `p-day` (`2026-05-13T12:00+01:00`, `day`) at the start and at `se-braga`, and `p-natal` (`2026-12-10T18:30+00:00`, `night`) at the start and at `avenida-central`. The **pets arm** has `<q>` = `play3=1&hud=2&festas=1&learn=1&unreviewed=1` and `--expect-play3`, in all four cells, three loads per cell: 12 invocations. The **reference arm** (info only) has `<q>` = `play3=dress,mochila,words,sorte&hud=2&festas=1&learn=1&unreviewed=1` (the same parts minus `pets`) and **the same flags, `--expect-play3` included, so it settles the same way**. It runs at the two `p-natal` cells only, three loads each: 6 invocations. It cannot run at `p-day`: in May the dressing draws nothing, so `--expect-play3` would fault with "play3 drew nothing in 15 s", and a reference without the flag would settle for less time than the pets arm, the confound of round 4. At `p-day` the reference is zero by construction and the info line says "ref: none". Each invocation prints a desktop line and a phone line, so one invocation measures both tiers. The stdout goes to `phase-6-walk-<cell>-<arm>-<n>.txt` (cell `p-day-start`, `p-day-se-braga`, `p-natal-start`, `p-natal-avenida`; arm `pets` or `ref`; `n` 1 to 3). Within a load the budget line has `p50 = p95 = max` (the governor is frozen and the scene is still). Different loads differ by a call or two, because crowd and traffic calls differ between page loads (`perf/budgets.json` documents the variance); the absolute rule is judged on every load, so no median is needed.
   - **Absolute rule (the gate).** Every pets load of every cell, on both tiers, is within the limits and the floors of the file: `check-walk` exits 0. One miss fails the gate. There is no median, no band and no rerun. Headroom, so that a reader sees how far the limits are: phone `p-day` is 167 calls without `play3` and 169 with `play3=1` (limit 191, so 22 calls of headroom at the start before the pets), `p-natal` 168 (23 calls); desktop `p-day` 284 (limit 329, 45 calls) and `p-natal` 264 (65 calls). The pets add 1 call (the cap check), so a verdict flips only if the base moved, which C0 and the re-measure trigger catch.
   - **Cap check (per feature, deterministic).** The pets draw is exactly **1 call** when any pet shows, and `144 × shown` triangles (288 at these three poses); with `shown` 0 it is 0 calls and 0 triangles. The gate reads it from `play3.pets.state.draw`, in the browser state `pets-scene`: Gate 4 step 3 at every stop of the tour and Gate 4 step 7 at the three poses, on both profiles. It has no timing, no median and no crowd in it. Any other value fails the gate. This replaces the delta as the proof that the pets cost one call.
   - **Info line (no pass or fail).** `phase-6-budget-info.txt` records, per cell and tier, the median `calls p50` of the three pets loads, the median of the three reference loads (or "none" at `p-day`), their difference, and the `info … play3 draw N calls, M triangles` line of every load (the settled dressing plus pets draw). For each pets load it also records whether the line holds the pets (the reference line plus 1 call and 288 triangles; at `p-day`, 1 call and 288). `--expect-play3` settles on any draw, so a `p-natal` pets load can settle before the pets arrive; it then measures a scene without pets. It is marked in the info line. It is not a failure and not a reason to repeat: the cap check, not this line, proves the pets cost. Triangles: the `p50` triangle figure of the budget line has two decimals in millions and cannot show 288; it is judged against the absolute limit only.
   - Baseline on 2026-12-01 (`docs/evidence/play-mobile-v3/phase-3-walk-p-day-*.txt`, `phase-3-walk-p-natal-*.txt`; these runs have no `--site` and no pets): `p-day` phone 167 calls (no `play3`) and 169 (with `play3=1`), 1.49 M triangles; desktop 282 and 284 calls. `p-natal` phone 166 and 168, desktop 260 and 264. Expected with pets: `p-day` about 170 phone and 285 desktop, `p-natal` about 169 phone and 265 desktop.
   - **Re-measure trigger.** Before the build starts (C0), and again before ship, run the reference arm: three loads at each `p-natal` cell with `--expect-play3`, and one load at each `p-day` cell without it (nothing draws in May; these two loads are a headroom baseline, no delta is taken from them). If a phase between now and then merged (Phases 2 to 5 may), the base commit changed, or `perf/budgets.json` `walk` changed, the baseline in this text is stale: record the new one in the evidence. If the median of the phone reference loads leaves fewer than 3 calls of headroom under 191, stop and report: that is a finding, and the part does not ship until the scene fixes its count (parent Gates).
   - **Frame cost.** The budget file counts calls and triangles, not time, and headless GL cannot show GPU time. Two CPU numbers are measured in the page and recorded: `pets.state.cpuMs` over 300 frames at the walk start must stay at most 0.5 ms on both profiles (a tripwire set before any measurement; the build records the real value and may tighten it); `pets.state.compileMs` is recorded (it times the whole `renderer.compile(scene, camera)` call, so it is an upper bound of the pets share; the evidence also holds the program totals before and after), and above 400 ms the build tries `renderer.compileAsync` before ship (R1).
   - The SJ and Enterro pairs run when Phases 8 and 10 exist.
9. **Bytes.** `npm run build`, then `gzip -9 -c <file> | wc -c` for each file of `dist/static` that the page requests with `play3=pets` and not with `play3=dress`. The baseline is the same measure on the commit before the build starts, recorded in `docs/evidence/play-mobile-v3/phase-6-bytes-before.txt`. `pets` chunk (`pets.js` and `pets-core.js`) at most **5 000 B**; the estimate, before any measurement, is about 3 500 B (geometry and tables 1 kB, shader strings 1.6 kB, core 0.4 kB, `createPets` 0.5 kB). Cut list: merge the `points` and `socks` patterns; drop the ear droop sizes to two. Amigos code at most 800 B inside the `mochila` ceiling X of the Phase 3 spec (measure first; cut list: R7). Main entry at most +1 000 B for this phase. **`pets` implies `dress`** (`main.js:129`), so a pets-only player also loads the dressing chunk and `data/dressing.json`. Those files are on the `play3=dress` side of the measure above and are not counted in the 5 000 B. Their size on the sources is about 7 900 B gzip (`src/dressing.js` and `src/dressing-core.js` 6 400 B, `data/dressing.json` 1 500 B, before minify and bundling); the build records the real figure next to the table.
10. **Existing gates unchanged.** The default `check-walk` run (no flags) still passes; `check-hud` default states and the Phase 3 `mochila` states pass; `check:social` passes (pets are not in the figure pool).

## Risks

| Id | Sev | Lik | Risk | Mitigation |
|---|---|---|---|---|
| R1 | M | M | The compile builds a different program than the draw, or the first compile stalls the first frame a pet is in view. The compile call is scene-wide: `renderer.compile(scene, camera)` builds every pending program of the scene (`scene.traverse`, r186), so the stall hits every `play3=pets` player at walk entry and includes other parts' programs. | `renderer.compile(scene, camera)` with the real scene, with the group and the mesh shown for the call (Program compile). Gate 4 step 1 counts the `pets-v1` programs only (never the total), with the governor frozen, after the compile and after 300 frames; a second program with an unchanged governor level drops the compile call and accepts the first-frame compile. `compileMs` is recorded (the whole call, an upper bound); above 400 ms the build tries `compileAsync`. |
| R2 | M | M | A pose looks wrong (floating legs, a head inside the body, a lying pet lit as if standing, a black coat). | The shader is a prototype with a screenshot gate per pose and species (Gate 7, V1 to V5), and the build step C4 loops until it passes. The base colour path is fixed (Material and colour path). |
| R3 | M | L | A later data change puts a pet inside a prop or on a road. | E6 to E8 in `check-play3` (in `verify`), whole-circle; the tour in `pets-scene`; the fix is a data-only commit through the script. |
| R4 | L | L | Phone calls: 191 limit. | Pets add 1 call (baseline 168 to 169): the cap check of Gate 8 proves one draw call from `play3.pets.state.draw`, and Gate 8 judges the absolute limit on every load. The measured delta is an `info` line only. |
| R5 | M | H | The walker overlaps a pet (no collision, P6-D5). | Accepted for Phase 6. Phase 7's stroke stands the walker at 1.8 m; if the owner dislikes it at ship-look, one 0.3 m blocker per pet is the fix (a decision for Phase 7). |
| R6 | L | H | The crowd walks through pets: 8 of 20 centres lie within 1.0 m of a street line and the crowd lanes follow those lines (up to 1 500 walkers on desktop). Cars do not: P2 keeps 1 m of carriageway clearance. | Accepted as a known visual risk for static pets. The count is in the evidence (`lane_within_1m`). Phase 7 revisits it for pets that move. |
| R7 | M | M | The Mochila chunk ceiling X is exceeded by Amigos. | About 300 B expected against 800 B; cut list: the `aria-label` variant. The Phase 3 measure-first rule decides. |
| R8 | M | M | Phase 5 is not merged, so the glossary ids of E9 do not exist. | E9 is one notice naming the missing ids until `glossaryTotal >= 117` or any of the 17 ids is present, then an error. `check-play3` exits 0 under `--strict` with a notice. Phase 6 may merge before Phase 5. Phase 6 reads no Phase 5 code; no stub ids. |
| R9 | M | L | A public body reads an animal as a claim about a real animal or breed. | `fiction: true` in the data; no fact sentence; breed labels name breeds only; `sources` is empty on purpose. |
| R10 | M | M | 60 new unreviewed pt strings delay ship-text (parent R9). | Phase 6 shows one new string (`Amigos`). The rest wait for the reviewer; `check:pt` covers them. |
| R11 | L | M | A pet's centre holds a lamp, café table or square bench that `streetscape.js` places at run time and the script cannot see. | The ground check of Gate 4 step 3 (`walk.teleport` to every resident point returns true, which is the `walk.free` test); the fix is `EXTRA_SOLIDS` and a data-only commit. |
| R12 | L | L | Five residents moved from the owner's named places (Bom Jesus, Sameiro, Parque da Ponte). | P6-D9 gives the reason. The names and breeds stay. A later phase may add a far-zone pack with its own lanes. |
| R13 | L | M | The pets load later than the first frame of the walk. | The chunk and the doc start at walk entry in parallel with the dressing. Gate 4 step 1 asserts `shown >= 2` within 3 s of `lanes > 0` and records the time. |
| R14 | M | H | Twenty unmet tiles ship until Phase 7 and show nothing to do: "0 of 20", 20 identical `souvenir` glyphs until the art arrives, the caption "?"; and the pet badges of Phase 3 (`pets-met`, hint "Meet 5 pets", `data/mochila.json:219`–`:220`) promise a meeting that Phase 6 cannot give. | Phase 6 ships behind `play3=pets` only. If Phase 7 slips, the flag stays off by default and nothing reaches a player (the flag list is explicit, D1). The owner decides before any default-on: either Phase 7 lands first, or the Amigos section stays hidden (`petsDoc` null) until it does. The glyph art (`cat.webp`, `dog.webp`) is an owner step. |

## Pointers for the parent

One line each, to add to "Pointers from the phase specs" when this file is accepted.

- P6-P1: Phase 6 stops at static pets. `createPets` takes `{ scene, project, walk, doc, lite, reducedMotion, compile }` (the parent also had `heightAt`, `hud`, `store`, `learn`, `isVisit`, `wallNow`, `getFx`, `getAudio`, `ui`, `onEvent`) and returns `{ update, state, dispose }` (the parent also had `nearest`, `candidates`, `headAt`, `force`). The amble, `glide`, `step`, notice, `force`, `candidates`, `headAt` and the quiet rule move to Phase 7.
- P6-P2: the parent gate `shown >= 1` is `>= 2` here (the walk start has two pets). `state` is `{ shown, cap, draw, cpuMs, compileMs, programs, time, idle, pets }` against the parent's `{ shown, draw }`. The parent's `pets` row of the Phases table (`play-mobile-v3.md:1101`, "1 200 / 2 400 triangles", 150 per pet) becomes `144 × shown` triangles: 1 152 at the phone cap of 8 and 2 304 at the desktop cap of 16.
- P6-P3: `data/pets.json` residents add `zone` (an id), `yaw_deg`, `seed`; the file adds `palette`, `fiction`; `shape` has `fur`, and `shape.ears` and `shape.tail` are enums that index `EARS` and `TAILS`. There is no `perch_m`.
- P6-P4: `faisca` and `pipoca` change coats (P6-D1).
- P6-P5: Amigos ships in Phase 6 with all tiles unmet; it needs `play3=mochila,pets`; the Mochila takes a `petsDoc` option.
- P6-P6: the instance scale is `k = 4 h (1 − leg)` and the matrix carries `S` (not baked in the geometry).
- P6-P7: the Phases table row 6 reads "1; 5 for E9 only": Phase 1 is on main, and E9 is a notice until Phase 5 merges, then an error.
- P6-P8: `FIND_M` (6 m) and `PET_GAP_M` (4 m) live in `scripts/place-pets.mjs` (`RULES`), not in `pets-core.js`; the placement rules P1 to P9 replace the centre-point rules of the parent. The parent's `PERSON_M` is not imported by `pets-core.js`. Residents' `at` and `yaw_deg` are copied by the builder from the evidence of `node scripts/place-pets.mjs`. Five pets change place (P6-D9). The parent's "sit on a sill", "on a bench", "on a step" poses for Mimi, Nata, Tareco, Riscas, Mel and Lua are dropped: the data holds no sill, a bench is not drawn on the phone, and every pet sits on the ground (P6-D10).
- P6-P9: `petsErrors` lives in node-only `src/pets-check.js` and returns `{ errors, notices }`; its `ctx` has five fields (`anchors`, `glossaryIds`, `glossaryTotal`, `placement`, `zones`). The parent said every resident point is `walk.free`; that holds for all 20.
- P6-P10: `quietNear(x, z)` still has no caller after Phase 6; its unit (scene units) is Phase 7's decision.
- P6-P11: the `pets` chunk ceiling is 5 000 B here against 7 000 B in the Phases table (`play-mobile-v3.md:1101`); this file wins. The parent's `home_m` ≤ 6 (`:589`, `:592`) is 1 to 5 here (E5). The parent's pets screenshot gate names a few pets; Gate 7 photographs all 20, from a first-person camera. The parent's per-instance `iAnim` (phase, pose blend, wag, walk) is `iPose` (an integer pose index) here: no blend and no wag until Phase 7.
- P6-P12: G4 of the parent says Phase 7 reads the schema without change. Here Phase 7 may add an optional `perch_m` and then relaxes rule E5, which rejects that key today.
- P6-P13: `state.pets` is the read-only mirror `{ id, x, y, z, pose, slot }` in scene units with `pose` an index; the group is named `pets` and the mesh `pets-mesh`; `state.programs` counts `pets-v1` programs only; `mirror(pets, S)` of `pets-core.js` builds the rows.
