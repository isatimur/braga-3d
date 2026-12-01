# Play v3, Phase 6: Pets in the scene

Rev. 1 (2026-12-01), draft for its own EGM review (parent: `docs/specs/play-mobile-v3.md` Rev. 5.1, Detailed Implementation › Per-phase review rule). Where this file and the parent differ, this file wins after the review. The parent gets one line per difference (Pointers at the end).

Build state: Phases 0–1 are on `feat/play3-dress`; Phases 2–3 are on main (`mochila`); Phases 4–5 are plans or in review. Phase 6 builds on Phases 1 and 5 only (parent Phases table: "1, 5"). Phase 6 shows pets. It has no stroke, no points, no card, no sound.

## Overview

Braga gets 20 resident pets: 10 cats and 10 dogs of 11 breeds, each with a name, a coat, a home spot and a home circle. A pet never leaves its circle. It never follows the player. All 20 share one `InstancedMesh`: a parametric quadruped of 12 boxes, 144 triangles, one draw call, no shadow. The vertex shader scales the body from the breed shape and plays the pose (stand, sit, lie, loaf), the idle motion and the walk cycle. The fragment shader paints the coat. The part is on with `?play3=pets` (it implies `dress`, parent D1).

The owner asked for "different dogs and cats". The content table (Content) gives seven Portuguese breeds, five city-cat coat families and ten distinct dog looks. This phase also settles the deferred finding `implementation_readiness-4-4`: the part table, the offsets, the pose formulas and the wag timing are written here as numbers.

## Goals

1. G1. `play3=pets` draws up to 8 pets (phone) or 16 (desktop) within 60 m of the walker: 1 call, at most 1 152 or 2 304 triangles.
2. G2. Every resident stands on `walk.free` ground, off the carriageway, clear of mission people, festas finds, dressing props and other pets (Placement).
3. G3. Each pet shows its authored pose, an idle motion, and (stand and sit pets only) a short amble inside its home circle with a walk cycle.
4. G4. Near a drawn quiet cortejo (D25) a pet stays still: it does not turn and does not amble.
5. G5. `data/pets.json` and `petsErrors` fix the schema that Phase 7 (stroke, friendship) reads without change.
6. G6. The Mochila gets its Amigos section: 20 silhouettes, all unmet (moved here from Phase 3, X-12).
7. G7. Phone limit stays under 191 calls (today's baseline 167–169, so the pets row leaves about 20 calls free).

## Non-Goals

- No stroke, no `pet-stroke` action, no hearts, no purr, no `pet-card`, no friendship level, no writes to `braga-mochila-v1` (Phase 7).
- No Look target on a pet and no `addProvider` call: `learn.meet` and the phrase-book words come with the card in Phase 7. `pets.candidates(pos)` exists and returns raw `{ pet, d }` for Phase 7 to map.
- No follow state, no `away`, `come`, `calm` or `greet` (D33; Phase 7).
- No collision body for a pet: the walker may overlap one (Risks R7). No `walk.addBlocker` call.
- No change to the crowd dogs (D23): `people.js` keeps `dogGeometry()` and `ND = lite ? 0 : …`.
- No imported model (D20): no GLB, no `crowd-models.js` clone.
- No real animals, no claim about a real animal. Residents are fictional. Zones name real places.

## Decisions (defaults taken; the owner said "don't ask")

| Id | Question | Default | Rejected |
|---|---|---|---|
| P6-D1 | Roster | **The 20 residents of the parent table keep their ids and names** (Phase 3 and Phase 7 key by id). Two coat changes for variety: `faisca` is `fulvo / branco / tuxedo`; `pipoca` is `preto / branco / patches`. | a new roster (breaks ids) |
| P6-D2 | Geometry | **One non-indexed geometry of 12 boxes, authored in reference metres, the scale `S` in the instance matrix.** | baking `S` as `people.js:268` does (the pose offsets would need `S` too) |
| P6-D3 | Where the shape lives | **Per-instance attributes `iShape`, `iAnim`, `iLook`, `instanceColor`; code tables `EARS` and `TAILS` and `POSE` in `pets-core.js`; the GLSL is built from those tables.** One place for every number. | packing two values in one float (ears) |
| P6-D4 | Amble | **Included.** A pet that stands or sits, has `perch_m` 0 and is not asleep walks a short leg inside its circle every 20–45 s. Without it the walk cycle would be dead code until Phase 7. | rest only |
| P6-D5 | Walker overlap | **No collision.** 20 blockers would enter every `rebuildStreet` test of Phase 1 and fight `freeNear`. | one 0.35 m blocker per pet |
| P6-D6 | Quiet rule in Phase 6 | **While `quietNear(x, z)` is true the pet does not notice and does not amble; an amble in progress stops.** The pet stays visible (D25). `quietNear` is the helper at `main.js:161`. | hide pets in quiet windows (D25) |
| P6-D7 | Tiers | **Phone (`lite`): 8 pets. Else 16. Same 144 triangles, same program.** Show radius 60 m on both. | fewer triangles on phone |
| P6-D8 | Reduced motion | **No amble, no notice turn, no idle or tail motion (`uPetTime` stays 0), pose changes snap.** | slow motion |
| P6-D9 | Look on pets | **Not in Phase 6.** | a Look card now (needs the pet card and `meet` rules) |
| P6-D10 | Amigos | **Ships here.** Twenty grey silhouettes with "?" and the count `0 / 20`. A met pet shows its coat (Phase 7 fills `friends[].met`). Art files are an owner step; a missing file draws a plain disc. | wait for Phase 7 |
| P6-D11 | Strings | **`pets.json` carries the seven `ui` rows of the parent now, unreviewed. Phase 6 renders none of them.** One new `ui.js` row: `Друзья`. | add strings in Phase 7 (the schema would change twice) |
| P6-D12 | Test hook | **`pets.force(id, { pose, walk, wag, yaw })`, test only, ships in the chunk** (as the parent accepts `pin()`, design_critic-4-11). It lets a gate photograph every pose. | wait for a pet to amble |
| P6-D13 | Pet height | **`y = walk.standAt(x, z).y + perch_m × S`, read each frame for a walking pet and at 4 Hz otherwise.** A resident point must not be `roofed`. | a fixed `y` from `heightAt` (wrong on steps) |

## Deferred findings settled

| Finding | Settled in |
|---|---|
| impl-4-4 (part table, offsets, poses, wag timing, `iLook` ids, `h` to `leg`/`len`) | Geometry, Shape map, Pose table, Motion, Coat paint |
| structural-5-7 (the `play3-off` extension) | Gates 5: `pets.json` and the `pets` mesh join the asserts of `play3-off`; no `pets` key in `debug.play3` when off |
| structural-5-8 (finding ids decoded) | Not applicable: this file names an id only with its meaning |
| structural-5-11 (split big cells) | Tables below hold one fact per cell; the part table has one row per box |
| D4, D20, D23, D33 | Decisions rows P6-D1 to P6-D5; Non-Goals |
| Phase 3 "Moved to Phase 6": Amigos section, `petsDoc`, `COAT_HEX`, cat and dog art and masks, the `Друзья` row | Mochila Amigos; Files |
| Phase 1 gate 2 note: `p-day` has no `--expect-play3` before Phase 6 | Gates 7: Phase 6 adds it |

## Critical user journeys

- **CUJ P6-1, first look.** Given `?play3=pets` (or `play3=1`) on `/play`, the page clock 2026-05-13, day. When the walk starts at the Arco da Porta Nova. Then within 3 s a brown tabby cat, Tareco, lies as a loaf on a step about 8 m ahead, and `play3.pets.state.shown >= 1`. The pet breathes. Its tail sways a little.
- **CUJ P6-2, a walk through town.** Given the walker goes from the Arco to the Sé. When it passes Mimi (calico, on a sill, 1.1 m up) and Bolinha (brown dog with white socks, lying). Then each is drawn at its place. A pet within 6 m turns its head and body to the walker (`notice`). It turns back when the walker is more than 8 m away.
- **CUJ P6-3, a walk cycle.** Given a standing pet (Pipoca, Faísca) and the walker more than 10 m away. When the rest timer ends. Then the pet rises, walks to a point inside its circle at 0.8 m/s, with legs in diagonal pairs, and settles. The walker comes within 6 m during the amble: the pet slows to a stop in 0.5 s and turns.
- **CUJ P6-4, a procession (rule only).** Given a stub `quietNear` that returns true. Then no pet turns and no pet ambles. (No quiet set exists before Phase 10: this runs as a unit test.)
- **CUJ P6-5, phone.** Given a phone profile. Then at most 8 pets draw, in 1 call; the walk-start frame stays under the limits of `perf/budgets.json`.
- **CUJ P6-6, Amigos.** Given the Mochila open on the Amigos section. Then 20 grey tiles show "?" and the count reads `0 / 20`.
- **CUJ P6-7, off.** Given no `play3` or `play3=dress`. Then no request for `pets.json`, no `pets` mesh, no Amigos section, `play3.pets` undefined.

## Contracts on built code (main)

The build must keep these. Lines are from main on 2026-12-01 and are a hint when the file has moved; the symbol is the anchor.

| Contract | Where | What Phase 6 relies on |
|---|---|---|
| Instanced quadruped pattern | `src/people.js:268` `dogGeometry`, `:309` `dogMaterial` | Non-indexed boxes with an `aPart` attribute, `MeshLambertMaterial` with `vertexColors`, `onBeforeCompile` replacing `#include <begin_vertex>`, `customProgramCacheKey`, a `rotX` helper. Pets copy the pattern and do not import it (D23). |
| Instance pool | `src/people.js:339`–`:365` `makePool` | `InstancedMesh`, `iAnim` and `iLook` as `InstancedBufferAttribute` with `DynamicDrawUsage`, `frustumCulled = false` (`:356`), `castShadow = false` (`:357`), `receiveShadow = true` (`:358`), `setColorAt(0, …)` before the first write (`:362`). |
| Crowd dogs stay | `src/people.js:729` | `ND = lite ? 0 : …`: phones draw no crowd dog. A phone with pets shows pets and no leashed dog (parent Risks). |
| Triangle count source | `src/people.js:375` `createFigurePool`, `:392` `trianglesEach` | The method to read a pool's triangles. Pets read `geometry.attributes.position.count / 3` (non-indexed). |
| Rigged crowd | `src/crowd-models.js:15` `PASSERS` | GLB walkers near the camera. Not used for pets (D20). |
| Kit | `src/models/kit.js:204` `class Kit`, `:74` `mulberry32`, `:872` `triangleCount` | Merges static parts into one geometry. Pets need a pose per instance, so they do not use `Kit` (no `kit.js` edit). |
| Walk ground | `src/walk.js:1020` `free(x, z)` | `!collider.blocked(x, z, BODY)`; the collider also counts open water and every `addBlocker` shape (`:113`). Units: scene units. `BODY` is 0.3 m (`:32`). |
| Surface and roof | `src/walk.js:1058` `standAt(x, z)` | Returns `{ y, roofed }` in scene units. |
| Teleport | `src/walk.js:1089` `teleport(x, z)` | Gate tours use it. |
| Walk active and street ready | `src/dressing.js:173`–`:181` | A part updates only while `walk.active` and `walk.state?.lanes > 0`; the group is hidden otherwise. Pets copy this gate. |
| Dressing solids | `src/dressing.js:190` `placement()` | Solid props in scene units: `{ x, z, r | w, d }`. The check-hud clearance test reads it. |
| Dressing data | `data/dressing.json` (`natal/republica` tree `solid_r` 7; `natal/avenida` stalls `solid_r` 1.8, huts 2.5, carousel 4.5, wheel 6) | The clearance rule below. `propAt` is `src/dressing-core.js:123`. |
| Quiet helper | `src/main.js:161` `quietNear` | Fails closed (true) until the dressing exists; `dressing.quietNear?.(x, z) ?? false` after. In metres or scene units: pets pass scene units, as the helper's callers do. |
| Dressing import | `src/main.js:1608` | Pets chain on `dressingLoad`, the same way (parent Flag and wiring). |
| Frame loop | `src/main.js:2255` | `pets?.update(dt)` goes right after `dressing?.update(dt)`. |
| `debug.play3` | `src/main.js:163`–`:171` | Add `get pets()`. `draw` must sum `dressing.state.draw` and `pets.state.draw`. |
| Distances | `src/festas-core.js:17` | `PERSON_M` 12, `SACRED_M` 60 (not used for pets, D25). `FIND_M` 6 and `PET_GAP_M` 4 are new in `pets-core.js`. |
| Quiet radius | `src/dressing-core.js:9` | `QUIET_M` 40, `SITE_NEAR_M` 350. |
| Mission people | `src/street-missions-data.js:9` `PEOPLE` | 8 people with `at: [lat, lon]`; `check-festas.mjs:57` already passes them as `ctx.people`. |
| Seeded hash | `src/mochila-rules.js:21` `hash01(i, seed)` | The pet look seed is `hash01(index, 0x5e7e75)`. Index is the resident's place in `residents`, not the slot. |
| Scale | `src/geo.js:12` | `S` (world units per metre) is 0.25. |
| Check files | `scripts/check-play3.mjs:133`–`:137` | `FILES` holds `'pets.json': null`; Phase 6 replaces `null` with `checkPets`. |
| Gate runner | `scripts/check-hud.mjs:474` `PLAY3_STATES`, `:2593` `PLAY3_CLOCK` | Phase 6 adds the state `pets-scene` and its clock row. |
| Budget file | `perf/budgets.json:13` | Phone: `calls` 191, `tris` 1 590 000, `minCalls` 79. Desktop: 329 calls, 3 360 000 tris. No limit changes. |
| Mochila | `src/mochila-core.js:95` `friends`, `:61` `mochilaModel`; `src/mochila.js:11` `SECTIONS`, `:273` (`petsDoc: null`) | The model already builds `friends` from `petsDoc.residents`. Phase 6 passes the doc and adds the section. |
| Store keys | `src/mochila-core.js:8` | `pets: {}` exists in the save. Phase 6 never writes it. |

## Data: `data/pets.json`

```text
{ _about, v: 1, review: { status: 'unreviewed' }, sources: [], fiction: true,
  palette: { preto, branco, cinzento, laranja, castanho, fulvo }   // hex strings: COAT_HEX
  ui: { liked, purr, wag, shy, closer, level, days },              // parent "Pet lines"; unrendered in Phase 6
  breeds: [ { id, species: 'cat'|'dog', label: Line, word: { m, f },
              shape: { h, len, leg, ears, tail, fur, snout } } ],
  residents: [ { id, name, sex: 'm'|'f', breed, coat: { base, second, pattern }, collar,
                 at: [lat, lon], zone, home_m, perch_m, yaw_deg, pose, shy, seed: { anchor, dx, dz } } ] }
```

- `Line` is `{ pt, en, ru, reviewed: false }`, as in `data/mochila.json`. `word.m` and `word.f` are glossary ids (Phase 5). A breed with one word repeats it.
- `shape`: `h` shoulder height in metres; `len` body length divided by `h`; `leg` leg length divided by `h`; `ears` one of `prick`, `prick-large`, `half`, `drop`, `drop-small`, `drop-long`; `tail` one of `up`, `long-up`, `sickle`, `down`, `hook`, `curl`, `short`, `otter`; `fur` is `short`, `long` or `curly`; `snout` is the snout length factor.
- Coat enums: `base` and `second` are `preto`, `branco`, `cinzento`, `laranja`, `castanho`, `fulvo`. `second` is null only for `plain`. `pattern` is `plain`, `stripes`, `patches`, `tuxedo`, `calico`, `points` or `socks`. `calico` paints `second` and `preto` patches on a `branco` base.
- `collar`: boolean. Every dog has `true`. A cat may have `true`. The collar is one red band on the neck (Coat paint).
- `at` is the final point after the snap rule. `seed` is the input of the rule (Placement). `zone` is a human label.
- `yaw_deg` uses the walk convention: 0 looks north (−z), forward is (sin yaw, −cos yaw). Default rule: face the nearest `foot` centreline. Model heading: `rotation.y = π − yaw` (as `dressing.js` `put`).
- `pose`: `stand`, `sit`, `lie` or `loaf`. `perch_m` is the feet height above the drawn ground (0 for all but `mimi` 1.1, `nata` 0.45, `lua` 0.45). A perched pet never ambles.
- `home_m` is the home circle radius in metres, 1 to 6.
- `vercel.json` gets `noindex` for `/data/pets.json`, as `dressing.json` has at `vercel.json:59`.

### `petsErrors(doc, ctx)` (in `pets-core.js`, run by `check-play3`)

`ctx = { people: [[lat, lon]], finds: [[lat, lon]], solids: [{ lat, lon, r }], start: [lat, lon], roads: …, glossaryIds, bbox }`. `check-play3` builds `solids` from `data/dressing.json` with `propAt` and `solid_r`; it reads `finds` from `data/festas.json` and `people` from `street-missions-data.js`.

| Rule | Check |
|---|---|
| E1 | `v` is 1; `fiction` is true; every `Line` has `pt` and `en` and `ru` |
| E2 | ids unique among residents and among breeds; every `breed` exists; at most 24 residents |
| E3 | coat enums; `second` null only for `plain`; `calico` needs `second` |
| E4 | breed `shape` in range: `h` 0.15–0.9, `leg` 0.3–0.7, `len` 0.9–1.9, `snout` 0.2–1.4, enums as above |
| E5 | every dog has `collar: true`; `pose` in the enum; `home_m` 1–6; `perch_m` 0–1.2; `yaw_deg` 0–359 |
| E6 | each `at` is at least `PERSON_M` (12 m) from every mission person, `FIND_M` (6 m) from every find, `PET_GAP_M` (4 m) from every other pet, 3 m from the walk start |
| E7 | each `at` is at least `solid.r + DRESS_GAP_M` (1.5 m) from every solid prop of every set, on or off |
| E8 | each `at` is inside `bbox`; at most 6 m from a `foot` feature of `data/roads.json`; at least 3 m from every `minor`, `secondary` and `primary` feature |
| E9 | every breed `word.m`, `word.f` and every coat word (the six colours; `tigrado`, `malhado`, `tricolor`) is in `glossaryIds` (needs Phase 5) |
| E10 | every `zone` seed anchor exists as a landmark id, a `dressing.json` point id or a `pois.json` id |

## `pets-core.js` (pure, no three.js)

```text
export const STROKE_M = 1.8, NOTICE_M = 6, SHOW_M = 60, SHY_SPEED = 3, SHY_M = 5, FIND_M = 6,
  PET_GAP_M = 4, COME_STOP_M = 1.2, PET_REST_S = 8;                 // the parent's seven; the last four are for Phase 7
export const DRESS_GAP_M = 1.5, AMBLE_FAR_M = 10, AMBLE_MIN_S = 20, AMBLE_MAX_S = 45,
  POSE_RATE = 1.5, TURN_RATE = 2.5, WALK_RATE = 3, CAP = 16, CAP_LITE = 8;
export const COAT_HEX, PARTS, POSE, EARS, TAILS, PATTERNS, FUR;   // the tables below
export function petsErrors(doc, ctx) -> string[]
export function shapeOf(breed) -> { k, fw, L, ls, ears, tail, snout }   // Shape map
export function step(pet, walker, dt, rnd, env) -> pet   // 4 Hz: decide state and targets
export function glide(pet, dt) -> pet                     // every frame: move, ease yaw, pose and walk weight
export function clampHome(pet, x, z) -> [x, z]
export function nearest(pets, walker) -> { pet, d } | null
export function shown(pets, walker, cap) -> pet[]         // within SHOW_M, nearest first, at most cap
```

Units: metres on the scene plane (`x / S`). `env = { free(x, z) -> bool, quiet: bool, reduced: bool }`. `walker = { x, z }`. A pet is `{ id, x, z, hx, hz, yaw, ay, pose, p, state, t, tx, tz, w, home_m, perch, amble }`; `hx, hz` is the home centre, `ay` the authored yaw, `p` the pose ladder position, `w` the walk weight.

- `step` states: `rest`, `notice`, `amble`. In `rest`: `t` counts down from a random 20–45 s. At zero, if `amble` is allowed, no quiet, the walker is farther than `AMBLE_FAR_M` (10 m) and a target passes, the state is `amble`. A target is a random point at radius 0.35–1.0 of `home_m` from the home centre. Both the target and the midpoint must be `env.free`. Three tries, else `t` = 8 s. In `amble` the pet walks at 0.5 m/s (cat) or 0.8 m/s (dog); it stops within 0.15 m of the target and returns to `rest`. A walker inside `NOTICE_M` or `env.quiet` stops it. `notice` starts when the walker is inside 6 m and not quiet and ends beyond 8 m: the yaw target faces the walker, then returns to `ay`. With `env.reduced` the state stays `rest`.
- `glide`: yaw eases at `TURN_RATE` rad/s; `p` eases toward the pose index of the target pose at `POSE_RATE` per second along the ladder (stand 0, sit 1, lie 2, loaf 3); `w` eases toward 1 while `amble`, else 0, at `WALK_RATE` per second; position moves along the heading at the amble speed times `w`. While `amble` the target pose is `stand`; the walk weight rises only when `p < 0.2`. On arrival the target pose is the authored pose. `clampHome` runs after every move.
- `clampHome(pet, x, z)`: the point inside the circle of `home_m` about the home centre, on the circle's edge when outside.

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

`pets.js` exports `petGeometry()` and builds it from `PARTS` (the same rows). The unit test counts 144 triangles and 12 parts. The geometry has no bounding sphere need (`frustumCulled = false`).

## Shape map (settles "the map from `h` to `leg` and `len`")

For a breed with `h`, `leg` (fraction `f`), `len`, `fur`, `snout`, `ears`, `tail`, `shapeOf` gives:

- `L = 0.25 × f / (1 − f)`: the leg length in reference metres. The standing height in reference metres is `L + 0.25`.
- `k = 4 × h × (1 − f)`: the uniform instance scale. Check: `k × (L + 0.25) = h`.
- `ls = len × h / (k × 0.60)`: the body length factor (1 is the reference 0.60 m).
- `fw`: the width factor of the matrix `x` scale: `short` 1.00, `long` 1.12, `curly` 1.08.
- The instance matrix is `compose(position, rotationY(π − yaw), scale(k × fw × S, k × S, k × S))`.
- `iShape = (L, ls, earsCode, tailCode)`. `iLook = (secondId, patternId + 8 × collar, snout, hash01(index, 0x5e7e75))`. `instanceColor` is the base colour.
- `iAnim = (gaitPhase, pose p, wag, walk w)`. Phase 6 writes `wag` as 0.

Check: Tareco (`h` 0.24, `leg` 0.55): `k` 0.432, `L` 0.306. Rafeiro do Alentejo (`h` 0.72, `leg` 0.50): `k` 1.44, `L` 0.25.

## Tables of the shader

`EARS` (code: size factor, droop 0..1): 0 `prick` 1.00, 0.00 · 1 `prick-large` 1.45, 0.00 · 2 `half` 1.00, 0.50 · 3 `drop` 1.00, 0.90 · 4 `drop-small` 0.75, 0.85 · 5 `drop-long` 1.40, 0.95.

`TAILS` (code: lift −1..1, tip curl in rad, length factor): 0 `up` 0.80, 0.0, 1.0 · 1 `long-up` 0.85, 0.3, 1.5 · 2 `sickle` 0.55, 1.2, 1.0 · 3 `down` −0.80, 0.0, 1.0 · 4 `hook` −0.60, 0.9, 1.0 · 5 `curl` 1.00, 1.6, 1.0 · 6 `short` 0.30, 0.0, 0.45 · 7 `otter` −0.20, 0.0, 1.0.

`POSE` rows, in ladder order. `gap` is the height of the body bottom above ground (−1 means `L`). `hind` is the hind leg length (−1 means `L`). Angles are radians; a positive pitch lifts the nose, a positive fold swings the foot forward. These are start values: a builder may tune them against the screenshots without a spec change, but the table stays in `pets-core.js` and the GLSL is built from it.

| `p` | Pose | gap | pitch | head | foreMin | foreFold | hind | hindFold | tailK | tailYaw |
|---|---|---|---|---|---|---|---|---|---|---|
| 0 | stand | −1 | 0.00 | 0.00 | 0.00 | 0.00 | −1 | 0.00 | 1.0 | 0.00 |
| 1 | sit | 0.05 | 0.50 | −0.30 | 0.12 | 0.00 | 0.12 | 1.25 | 0.4 | 0.00 |
| 2 | lie | 0.02 | 0.00 | 0.10 | 0.22 | 1.45 | 0.14 | 1.35 | 0.3 | 0.35 |
| 3 | loaf | 0.02 | −0.04 | 0.05 | 0.05 | 0.00 | 0.05 | 0.00 | 0.0 | 1.10 |

`PATTERNS` ids: `plain` 0, `stripes` 1, `patches` 2, `tuxedo` 3, `calico` 4, `points` 5, `socks` 6. A second-colour id is the index in `COAT_HEX` (0–5); 6 means none. `COAT_HEX`: `preto` `#25211f`, `branco` `#efeae0`, `cinzento` `#8a8d93`, `laranja` `#d4862e`, `castanho` `#7b5130`, `fulvo` `#c8a15f`. The collar is `#b3392f`. The material builds the GLSL palette from `new THREE.Color(hex)` so the shader holds linear values, like `instanceColor`.

## Vertex shader (the pose and motion formulas)

One program: `MeshLambertMaterial({ vertexColors: true })`, `customProgramCacheKey = () => 'pets-v1'`, `onBeforeCompile` replaces `#include <begin_vertex>` (as `people.js:309`). One uniform: `uPetTime` (seconds, frozen at 0 under reduced motion). Normals keep the rest orientation (as the crowd dog does). Let `v = position` in reference metres, `i = int(aPart)`, `ph = iLook.w × 6.2832`, `row = mix(POSE[i0], POSE[i0+1], f)` with `i0 = floor(min(p, 2.999))`, `f = p − i0`.

1. **Shape.** `ls`, `L` from `iShape`. Body-anchored parts: `v.y += L − 0.25`, `v.z *= ls`. Ground-anchored legs: `v.z *= ls`. Front parts (F): `v.z += 0.30 (ls − 1)`. Tail (Y): `v.z −= 0.30 (ls − 1)`. Snout: `v.z = 0.50 + (v.z − 0.50) × snout`. Ears: `v.y` scaled about 0.68 by the `EARS` size.
2. **Trunk.** `gapV = row.gap < 0 ? L : row.gap`; `drop = gapV − L`. Add `drop` to every body-anchored part. Add breath `0.005 sin(2.4 uPetTime + ph)` and the walk bob `0.012 w sin(2 gait)`.
3. **Head.** Rotate F parts about the neck base (`y = L + 0.13`, `z = 0.22 + 0.30 (ls − 1)`) by `row.head + 0.05 w sin(2 gait − 0.5)`. Ears: rotate about their base by `droop × 1.35` outward (the sign of `v.x`), plus the twitch `0.25 pow(max(0, sin(0.7 uPetTime + 5 ph)), 20)`.
4. **Pitch.** Rotate every body-anchored part except Y about the rump pivot `(0, L + drop, −0.30 ls)` by `row.pitch`: `y' = dy cos + dz sin`, `z' = dz cos − dy sin`.
5. **Legs.** Fore leg: `yTop = L + drop + 0.60 ls sin(row.pitch)`, length `lf = max(yTop, row.foreMin)`, `z −= 0.60 ls (1 − cos(row.pitch))`. Hind leg: length `lh = row.hind < 0 ? L : row.hind`, `yTop = L + drop`. For both: `v.y = v.y × len / 0.25 + yTop − len`, then rotate about the top by `fold + swing`. `fold` is `row.foreFold` or `row.hindFold`. `swing = 0.6 w sin(gait + φ)`, with `φ` 0 for parts 6 and 9 and π for parts 7 and 8.
6. **Tail.** Length factor from `TAILS`, applied to `v.z` about the root. Base pitch `0.15 + 1.1 × lift × row.tailK` (positive lifts the tip). The tip adds `curl × row.tailK`. Yaw about the root: `row.tailYaw + 0.18 sin(1.3 uPetTime + ph) (1 − w) + wag × 0.6 sin(16 uPetTime + ph)`. Cats use 0.25 in place of 0.18.
7. **Varyings.** `vLocal` (the reference position before step 1) and `vPart` (flat) go to the fragment shader.

Gait: the CPU adds `ω × dt` to `iAnim.x` only while `w > 0`. `ω = 7.5 / √h` (cat 15 rad/s, dog 9 rad/s). Wag: Phase 7 raises `iAnim.z` from 0 to 1 in 0.3 s, holds, and lowers it in 0.6 s; Phase 6 keeps 0. The idle terms use `uPetTime`, so they do not speed up while a pet walks.

## Fragment shader: the coat paint

Replace `#include <color_fragment>`: base colour is the `instanceColor`; `second` from the palette; `pat = int(iLook.y) & 7`; `collar = iLook.y >= 8`. Cell noise `h(c) = fract(sin(dot(c, vec3(12.9898, 78.233, 37.719)) + 91.7 seed) × 43758.5453)`.

| Pattern | Paint |
|---|---|
| plain | base everywhere |
| stripes | `second` where `sin(vLocal.z × 38 + vLocal.y × 4 + 6.28 seed) > 0.2` on body, legs, tail and head; not on ears |
| patches | `second` where `h(floor(vLocal × 9)) < 0.38` on all parts except snout and paws |
| tuxedo | `second` on snout, on the belly (`vLocal.y < 0.31` on the body), on the lower neck, and on paws (`vLocal.y < 0.12` on legs) |
| calico | base `branco`; `second` where `h < 0.28`; `preto` where `0.28 ≤ h < 0.5` (cells of 9) |
| points | `second` on ears, snout, legs below 0.15 and the tail tip |
| socks | `second` on legs below 0.12 and the tail tip |

The collar is a band on the neck (`vPart == 1` and `vLocal.y` in 0.44–0.48), colour `#b3392f`. Lambert lighting does the rest. No texture, no map.

## Placement (G2, R7)

The rule runs once, by a person or script, when the data is made. The runtime never moves a pet to fit.

1. Seed point: the anchor (a landmark, a `dressing.json` point or a `pois.json` entry) plus `dx` metres east and `dz` metres south (the seeds in Content).
2. Take the nearest `foot` feature point of `data/roads.json` within 30 m of the seed. Offset it 1 m toward the seed. Keep it only if it passes E6, E7 and E8 and is `walk.free` and not `roofed`.
3. Else take the next nearest point along the same feature in 2 m steps, up to 30 m. Else the seed fails: move the seed (a data-only commit).
4. Record the final `at`, the way id of the feature in the evidence file, and the distances (nearest person, find, solid prop, other pet).

The seeds of Content were checked on 2026-12-01 against the 8 people, 10 finds and the 12 solid props: the least distances were 17 m (person; Tareco and Avó Conceição), 9 m (find; Tareco and `bracara/cidade`), 16 m beyond the radius (prop; Bobi and the tree), and no pet pair under 4 m. The snap step (`walk.free`, `roofed`) still has to run in a browser.

## Wiring (`main.js`)

- After `dressingLoad` resolves with a dressing object and `play3.has('pets')`: `import('./pets.js')` and call `createPets({ scene, project, heightAt, walk, doc, lite: LITE, reducedMotion, quietNear, compile, onEvent })`. `compile` is `(obj) => renderer.compile(obj, camera)`. A failed import or doc load leaves the part off with one `console.warn` (as `dress`).
- `createPets` returns `{ update(dt), candidates(pos), force(id, patch), state, dispose() }`. `state = { shown, cap, draw: { calls, tris }, pets }`. `pets` is the list of live pet objects (read only).
- The mesh is named `pets`, in a group `pets`. It is hidden while the walk is off or the street is not ready. After the doc loads, the program compiles with the mesh visible for one call at `count = 1`, then the mesh hides (R1).
- `update(dt)`: every 0.25 s, `shown(...)`, write attributes for the shown pets (`iShape`, `iLook`, matrix, colour) and run `step`. Every frame: `glide` for shown pets, write `iAnim` and the matrix of the pets that moved, add `dt` to `uPetTime`. The y of a pet comes from `standAt` (P6-D13).
- `debug.play3` gains `get pets() { return pets; }` and the `draw` getter adds `pets.state.draw`. With `play3` off the key does not exist.
- `quietNear` is called with the pet's scene point; in Phase 6 it is false while no quiet set exists and true until the dressing loads (then the part would not be on).

## Mochila: Amigos (moved from Phase 3)

- `src/mochila.js`: add `'friends'` to `SECTIONS` after `'postcards'` and before `'words'`; pass `petsDoc: () => petsDoc` (a getter; `null` when the part is off, so the section is absent on `play3=mochila` alone); render the section from `model.friends` (already built, `mochila-core.js:95`).
- Tile: 64 px, `mask-image: url(assets/mochila/cat.webp | dog.webp?v=<icon_v>)`, `background` from the coat. Unmet: grey `#9aa0a6`, caption "?". Met: the coat as CSS (`plain` the base; `stripes` a `repeating-linear-gradient`; `patches` and `calico` two or three radial spots; `tuxedo` and `socks` a hard stop; `points` radial extremities), the name below, `Nível n`. Phase 6 shows only the unmet look.
- A missing image draws a 40 px disc of the same colour. The check rule of Phase 3 for icons (`cat`, `dog` ids exist in `doc.icons`) already counts them as "missing, notice".
- The Mochila reads, never writes. `petsDoc` is the parsed `pets.json`.
- Amigos code at most 800 B gzip; its CSS at most 500 B (inside `mochila.css`, within the 2 000 B rule).

## What Phase 7 needs from this phase

1. `step` and `glide` keep one `pet` object; Phase 7 adds the states `calm`, `greet`, `away`, `come` and their timers without changing the shape (`state`, `t`, `tx`, `tz`, `w` exist).
2. `iAnim.z` (wag) is wired and written 0; Phase 7 writes it.
3. `candidates(pos)` returns `[{ pet, d }]` for shown pets within 12 m, nearest first; Phase 7 maps it to the learn `extra` shape.
4. A pet exposes its centre height `0.6 × h` and its head point (`headAt(pet)`, metres) for the 36 px screen test of `walk.onTap` and for the hearts burst.
5. `petsDoc` getter and `COAT_HEX` are exported; the Amigos tiles already read `friends[].met`.
6. `force(id, patch)` stays for the `pet-stroke` and `pet-shy` states.
7. `env.quiet` is already in `step`; Phase 7 reuses it for hearts and purr (D25).
8. `clampHome` is tested for every state name; Phase 7 adds the new names to the test table.
9. The `ui` rows of the parent are in the data and checked; Phase 7 only renders them.

## Content: the 20 residents

Breeds (`shape` values; `leg` is a fraction of `h`):

| Breed id | Species | Label pt / en | `h` m | `len` | `leg` | `ears` | `tail` | `fur` | `snout` |
|---|---|---|---|---|---|---|---|---|---|
| `gato` | cat | o gato, a gata / cat | 0.24 | 1.15 | 0.55 | prick | long-up | short | 0.35 |
| `podengo` | dog | o podengo / Portuguese Podengo | 0.45 | 1.25 | 0.58 | prick-large | sickle | short | 1.10 |
| `castro-laboreiro` | dog | o cão de Castro Laboreiro / Castro Laboreiro dog | 0.58 | 1.20 | 0.50 | drop | down | short | 1.00 |
| `serra-da-estrela` | dog | o cão da Serra da Estrela / Estrela Mountain Dog | 0.68 | 1.25 | 0.46 | drop-small | hook | long | 0.90 |
| `cao-de-agua` | dog | o cão de água / Portuguese Water Dog | 0.52 | 1.15 | 0.50 | drop | curl | curly | 1.00 |
| `rafeiro-alentejo` | dog | o rafeiro do Alentejo / Alentejo Mastiff | 0.72 | 1.20 | 0.50 | drop | down | short | 0.95 |
| `perdigueiro` | dog | o perdigueiro / Portuguese Pointer | 0.54 | 1.20 | 0.52 | drop-long | short | short | 1.10 |
| `barbado` | dog | o barbado da Terceira / Barbado da Terceira | 0.52 | 1.15 | 0.50 | drop | curl | long | 1.00 |
| `teckel` | dog | o teckel / dachshund | 0.22 | 1.80 | 0.35 | drop-long | down | short | 1.10 |
| `labrador` | dog | o labrador / Labrador | 0.56 | 1.20 | 0.50 | drop | otter | short | 1.00 |
| `rafeiro` | dog | o rafeiro / mixed-breed dog | 0.40 | 1.20 | 0.52 | half | up | short | 0.90 |

Russian labels (unreviewed, drafted here): кошка и кот; португальский поденгу; собака из Кастро-Лабореиру; собака серра-да-Эштрела; португальская водяная собака; рафейру-ду-Алентежу; португальская легавая; барбаду-да-Терсейра; такса; лабрадор; дворняга.

Residents. `Hex` is base / second (palette above). `Seed` is the anchor and the east and south metres. Anchors are real: landmark ids from `data/landmarks.json`, point ids from `data/dressing.json`, `pois.json` ids for cafés (A Brasileira `n1242340936`, Café Vianna `n1250319473`, Lanchonete Santa Bárbara `n2639911103`). `mid-DDS` is the midpoint of `arco-porta-nova` and `se-braga` (Rua Dom Diogo de Sousa). The Sé cloister has no point in the data: Riscas and Fiel take `se-braga` and the snap rule decides the cloister side (R4).

| id | Name | Sex | Species, breed | Coat (base / second / pattern) | Hex | h m | Zone and seed | Pose | Home m | Shy |
|---|---|---|---|---|---|---|---|---|---|---|
| `tareco` | Tareco | m | cat, brown tabby | castanho / preto / stripes | #7b5130 / #25211f | 0.24 | Arco da Porta Nova, step: `arco-porta-nova` +8, +3 | loaf | 1.5 | no |
| `mimi` | Mimi | f | cat, calico | branco / laranja / calico | #efeae0 / #d4862e | 0.24 | Rua Dom Diogo de Sousa, sill 1.1 m: `mid-DDS` 0, +12 | sit | 1.0 | yes |
| `farrusco` | Farrusco | m | cat, black | preto / — / plain | #25211f | 0.24 | Rua do Souto, west: `rua-do-souto` −45, 0 | sit | 3 | no |
| `nata` | Nata | f | cat, white | branco / — / plain | #efeae0 | 0.24 | Rua do Souto, east, bench 0.45 m: `rua-do-souto` +35, 0 | sit | 1.0 | yes |
| `riscas` | Riscas | m | cat, grey tabby | cinzento / preto / stripes | #8a8d93 / #25211f | 0.24 | Sé, cloister side: `se-braga` 0, −25 | lie | 2 | no |
| `pantufa` | Pantufa | f | cat, tuxedo | preto / branco / tuxedo | #25211f / #efeae0 | 0.24 | Jardim de Santa Bárbara: `santa-barbara` −12, −10 | lie | 2 | no |
| `bolacha` | Bolacha | m | cat, ginger | laranja / — / plain | #d4862e | 0.24 | Café Vianna terrace, Praça da República: `n1250319473` 0, +8 | sit | 3 | no |
| `lua` | Lua | f | cat, colour-point | branco / castanho / points | #efeae0 / #7b5130 | 0.24 | Avenida Central garden, bench 0.45 m: `avenida-central` −15, +10 | sit | 1.0 | yes |
| `tigre` | Tigre | m | cat, orange tabby | laranja / castanho / stripes | #d4862e / #7b5130 | 0.24 | Parque da Ponte: `parque-ponte` +15, +10 | sit | 3 | no |
| `mel` | Mel | f | cat, orange and white | laranja / branco / patches | #d4862e / #efeae0 | 0.24 | Bom Jesus, the stairs: `bom-jesus` +10, +30 | sit | 2 | yes |
| `piloto` | Piloto | m | dog, Podengo | fulvo / branco / patches | #c8a15f / #efeae0 | 0.45 | A Brasileira terrace, Rua do Souto: `n1242340936` −10, +6 | sit | 3 | no |
| `bolinha` | Bolinha | f | dog, rafeiro | castanho / branco / socks | #7b5130 / #efeae0 | 0.40 | by the Arco da Porta Nova: `arco-porta-nova` −6, −8 | lie | 2 | no |
| `fiel` | Fiel | m | dog, Castro Laboreiro | castanho / preto / stripes | #7b5130 / #25211f | 0.58 | Sé, west front: `se-braga` −25, 0 | lie | 2 | no |
| `estrela` | Estrela | f | dog, Serra da Estrela | fulvo / — / plain | #c8a15f | 0.68 | Jardim de Santa Bárbara: `santa-barbara` +12, +12 | sit | 3 | no |
| `pipoca` | Pipoca | f | dog, water dog | preto / branco / patches | #25211f / #efeae0 | 0.52 | Avenida Central: `avenida-central` +18, −12 | stand | 5 | no |
| `bobi` | Bobi | m | dog, Rafeiro do Alentejo | branco / castanho / patches | #efeae0 / #7b5130 | 0.72 | Praça da República: `praca-republica` −12, +14 | lie | 2 | no |
| `faisca` | Faísca | m | dog, Pointer | fulvo / branco / tuxedo | #c8a15f / #efeae0 | 0.54 | Parque da Ponte: `parque-ponte` −20, −12 | stand | 5 | no |
| `salsicha` | Salsicha | f | dog, dachshund | castanho / — / plain | #7b5130 | 0.22 | by the Theatro Circo: `theatro-circo` −10, +14 | sit | 3 | no |
| `max` | Max | m | dog, Labrador | preto / — / plain | #25211f | 0.56 | Bom Jesus, top terrace: `bom-jesus` −8, −22 | sit | 3 | no |
| `trovao` | Trovão | m | dog, Barbado da Terceira | cinzento / — / plain | #8a8d93 | 0.52 | Sameiro: `sameiro` +12, +18 | lie | 2 | no |

Summary: 10 cats (brown tabby, calico, black, white, grey tabby, tuxedo, ginger, colour-point, orange tabby, orange and white), 10 dogs (7 Portuguese breeds, the Azorean barbado included, plus a mixed rafeiro, a teckel and a labrador). `shy` is data only in Phase 6. Amble is allowed for `stand` and `sit` pets with `perch_m` 0: Farrusco, Bolacha, Tigre, Mel, Piloto, Estrela, Pipoca, Faísca, Salsicha, Max (the cats Mimi, Nata and Lua are perched).
## Files (the write allowlist)

| Path | Action | Content |
|---|---|---|
| `src/pets-core.js` | new | constants, tables, `petsErrors`, `shapeOf`, `step`, `glide`, `clampHome`, `nearest`, `shown` |
| `src/pets.js` | new | `petGeometry`, material and shaders, `createPets`, `force`, `candidates`, `headAt` |
| `data/pets.json` | new | the schema and 20 residents above |
| `src/main.js` | edit | pets import after `dressingLoad`, `pets?.update(dt)` at `:2255`, `debug.play3` getter and `draw` sum, `petsDoc` getter for the Mochila |
| `src/mochila.js` | edit | `SECTIONS`, `petsDoc` getter, Amigos render |
| `src/mochila.css` | edit | Amigos tile (≤ 500 B) |
| `src/locales/ui.js` | edit | `'Друзья': ['Amigos', 'Friends']` |
| `scripts/pets.test.mjs` | new | unit tests (Gates) |
| `scripts/check-play3.mjs` | edit | `checkPets`, `'pets.json': checkPets` at `:136`, builds `ctx` |
| `scripts/check-hud.mjs` | edit | state `pets-scene`, `PLAY3_STATES` (`:474`), `PLAY3_CLOCK` (`:2593`), `gatePlay3Off` asserts, `--expect-play3` at `p-day` |
| `scripts/hud-core.test.mjs` | no edit | not needed (no new key in Phase 6) |
| `vercel.json` | edit | `noindex` for `/data/pets.json` |
| `perf/budgets.json` | no edit | limits unchanged |
| `assets/mochila/cat.webp`, `dog.webp`, `data/mochila.json` (`icon_v`) | owner step | art for the two silhouettes; `icon_v` raised in the same commit |
| `docs/evidence/play-mobile-v3/phase-6-*` | new (`git add -f`) | evidence |
| `feature_list.json`, `claude-progress.md` | edit | the feature row and the state note |

Not touched: `src/people.js`, `src/walk.js`, `src/dressing.js`, `src/models/kit.js`, `src/crowd-models.js`, `src/learn*.js`, `src/mochila-core.js`, `src/mochila-store.js`, `src/mochila-rules.js`.

## Strings (pt-PT, en, ru; unreviewed)

| Where | pt | en | ru |
|---|---|---|---|
| `ui.js` row (Mochila section title) | Amigos | Friends | Друзья |
| `pets.json` `ui`, seven rows | the parent table "Pet lines", copied unchanged | same | same |
| Breed labels | Content | Content | Content |

Phase 6 shows only the section title. The pet names and the labels appear on screen from Phase 7. `check:pt` runs over `pets.json` (the labels and the seven rows). The pt-PT reviewer signs `pets.json` at ship-text.

## Gates

Order: units, check, verify, scene state, budgets, screenshots. Each "done" carries the command and its output in `docs/evidence/play-mobile-v3/phase-6-*.txt`.

1. **Units.** `npm test`. `scripts/pets.test.mjs` runs: (a) `petGeometry()` has 12 parts, 432 vertices, 144 triangles, and `PARTS` has 12 rows; (b) `shapeOf` gives `k × (L + 0.25) = h` for all 11 breeds, within 1e-9; (c) each `petsErrors` rule E1–E10 with one failing fixture and the real data passing; (d) `shown`: cap 8 and 16, nearest first, nothing beyond 60 m; (e) `step`: `rest` to `amble` after the timer with a free target, no amble with `env.quiet`, no amble with the walker inside 10 m, no amble for `lie`, `loaf` or `perch_m > 0`, `notice` inside 6 m and release beyond 8 m, `env.reduced` keeps `rest`; (f) `glide` stays inside the circle for 10 000 random steps and `clampHome` returns the edge for an outside point; (g) `POSE`, `EARS`, `TAILS` rows are finite; (h) the source test: `pets-core.js` imports neither `three` nor `localStorage`, and neither file contains `setItem` or `.update(` (read only).
2. **Data check.** `node scripts/check-play3.mjs --strict` prints `pets.json: 20 residents, 11 breeds` and exits 0.
3. **Verify.** `npm run verify` passes.
4. **Scene state.** `node scripts/check-hud.mjs --base http://localhost:5471/ --states pets-scene --langs en` at the four gate sizes, clock 2026-05-13 day, query `play3=1&hud=2&festas=1&learn=1&unreviewed=1`. Steps: (1) at the walk start `play3.pets.state.shown >= 1` and `play3.pets.state.draw` equals `{ calls: 1, tris: 144 × shown }`; the mesh `pets` has `castShadow` false; no console error; (2) `cap` is 8 on the phone profile and 16 on desktop; (3) a tour: for each of ten zones (Arco, Sé, Souto, Santa Bárbara, Praça da República, Avenida, Theatro Circo, Parque da Ponte, Bom Jesus, Sameiro) call `walk.teleport` to the zone's first pet, wait for lanes, then for each resident within 60 m assert `walk.free(x, z)`, `standAt(x, z).roofed === false` and `|y − standAt.y − perch × S| < 0.05`; (4) a second clock, 2026-12-10 `night` (Natal on): the same tour at Praça da República and Avenida, and every resident passes the clearance test against `dressing.placement()` (distance ≥ `r + 1.5` m); (5) `force('pipoca', { walk: 1 })` makes the state `amble` look, the pose sheet via `force` for `stand`, `sit`, `lie`, `loaf` (screenshots); (6) the Amigos section: 20 tiles, 20 captions "?", count `0 / 20`, in en, pt and ru, at the four sizes, no overflow; (7) the `play3-off` asserts of Gate 5.
5. **`play3-off`.** With no flag or `play3=dress`: no request for `pets.json`, no object named `pets` in the scene, no `friends` section in the Mochila DOM, `window.__braga.play3.pets` undefined.
6. **Budgets, exact.** `play3.pets.state.draw` is at most `{ calls: 1, tris: 1 152 }` on `lite` and `{ calls: 1, tris: 2 304 }` else (parent Caps: 1 200 and 2 400).
7. **Budgets, absolute.** `node scripts/check-walk.mjs --budget only --query 'play3=1&hud=2&festas=1&learn=1&unreviewed=1' --expect-play3 --date <d> --time <t>` for `p-day` (`2026-05-13T12:00+01:00`, `day`; the first run with `--expect-play3` there), and for `p-natal` (`2026-12-10T18:30+00:00`, `night`); with `--site praca-republica` and `--site avenida-central` at `p-natal`. Each run also has a reference run (same options, query without `play3=`). Both profiles print a summary and no fault. The limits stay `perf/budgets.json`: phone 191 calls and 1 590 000 triangles; desktop 329 and 3 360 000. Today's phone baseline is 167–169 calls, so `p-day` with pets should read at most 170. At `p-natal` the dressing rows add (parent Caps: 2 phone calls), so about 172. A run over a limit is a finding, and the part does not ship until the scene fixes its count (parent Gates). The SJ and Enterro pairs run when Phases 8 and 10 exist.
8. **Bytes.** `npm run build`, then `gzip -9 -c <file> | wc -c` for each file of `dist/static` that the page requests with `play3=pets` and not with `play3=dress` (A-P16). `pets` chunk (core, pets) at most 7 000 B. Amigos code at most 800 B inside the `mochila` ceiling X of the Phase 3 spec. Main entry at most +1 000 B for this phase.
9. **Screenshots, read by the agent.** Playwright at the four sizes and day and night: Tareco at the start; Pantufa (lie), Mimi on the sill; three breeds (Estrela, Fiel, Pipoca) at 3 m; the pose sheet from step 4 (4 poses × cat and dog); the Amigos grid. The agent reads each file and records in the evidence what it saw (pose, coat, legs on the ground, no box floating).
10. **Existing gates unchanged.** The default `check-walk` run (no flags) still passes; `check-hud` default states pass; `check:social` passes (pets are not in the figure pool).

## Risks

| Id | Sev | Lik | Risk | Mitigation |
|---|---|---|---|---|
| R1 | M | M | The first shader compile stalls the first frame a pet is in view. | `compile` at walk load with the mesh shown once (Wiring). Evidence records the frame time of the first pet view. |
| R2 | M | M | A pose looks wrong (floating legs, a head inside the body). | `POSE` is a table; the pose sheet screenshots (Gates 4–5, 9) are read before done; tuning changes numbers only. |
| R3 | M | L | A later data change puts a pet inside a prop or on a road. | E6–E8 in `check-play3` (in `verify`) and the tour in `pets-scene`; the fix is a data-only commit. |
| R4 | M | M | The Sé cloister is not walkable ground, so Riscas lands outside it. | The seed is `se-braga`; the snap takes the nearest free `foot` point; the zone label says "Sé", not "cloister" in the player text (none shows in Phase 6). |
| R5 | L | L | Phone calls: 191 limit. | Pets add 1 call (baseline 167–169); gate 7 judges the absolute limit. |
| R6 | M | L | A pet stands under a roof (arch, porch) and its `y` is wrong. | E8 and the `roofed` test on every `at`; amble targets must be `walk.free`; the circle is at most 6 m. |
| R7 | M | H | The walker overlaps a pet (no collision, P6-D5). | Accepted for Phase 6. Phase 7's stroke stands the walker at 1.8 m; if the owner dislikes it at ship-look, one 0.3 m blocker per pet is the fix (a decision for Phase 7). |
| R8 | L | M | Far pets (Bom Jesus, Sameiro) cannot be checked from the start point. | The tour teleports to each zone (Gates 4). |
| R9 | M | M | The Mochila chunk ceiling X is exceeded by Amigos. | 800 B cut list: the `points` and `calico` CSS, then the tile ring. The Phase 3 measure-first rule decides. |
| R10 | M | M | Phase 5 is not merged, so the glossary ids of E9 do not exist. | Phase 6 starts after Phase 5 (parent Phases table). Until then E9 fails by design; no stub ids. |
| R11 | M | L | A public body reads an animal as a claim about a real animal or breed. | `fiction: true` in the data; no fact sentence; breed labels name breeds only; `sources` is empty on purpose. |
| R12 | L | M | `force` ships in production. | Counted in the 7 000 B; it only moves pet state and writes nothing. |
| R13 | M | M | 60 new unreviewed pt strings delay ship-text (parent R9). | Phase 6 shows one string (`Amigos`). The rest wait for the reviewer. |

## Pointers for the parent

One line each, to add to "Pointers from the phase specs" when this file is accepted.

- P6-P1: `step(pet, walker, dt, rnd, env)` has a fifth argument `env = { free, quiet, reduced }`; `glide(pet, dt)` runs every frame.
- P6-P2: `createPets` also takes `compile`; `createPets` returns `force(id, patch)` and `headAt`.
- P6-P3: `data/pets.json` residents add `zone`, `yaw_deg` and `seed`; the file adds `palette`, `fiction`; `shape` has `fur` and breeds `shape.ears` and `shape.tail` are enums that index `EARS` and `TAILS`.
- P6-P4: the quiet rule of Phase 6 is "no notice and no amble"; hearts and purr are Phase 7.
- P6-P5: `faisca` and `pipoca` change coats (P6-D1).
- P6-P6: Amigos ships in Phase 6 with all tiles unmet.
- P6-P7: the instance scale is `k = 4 h (1 − leg)` and the matrix carries `S` (not baked in the geometry).
