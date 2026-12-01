# Play v3, Phase 6: Pets in the scene

Rev. 2 (2026-12-01), after EGM round 1 (2 Blockers, 25 Majors, 12 Nits: `docs/egm-review/play-mobile-v3-phase-6-round1.md`; the answer to each finding: `docs/egm-review/play-mobile-v3-phase-6-round1-resolution.md`). Parent: `docs/specs/play-mobile-v3.md` Rev. 5.1, Detailed Implementation › Per-phase review rule. Where this file and the parent differ, this file wins after the review. The parent gets one line per difference (Pointers at the end).

Rev. 2 in one paragraph. The 20 final points are computed, not promised: `scripts/place-pets.mjs` checks the whole home circle of each pet against buildings, walls, water, passages, carriageways at their drawn width, street furniture, props, finds, mission people and other pets, and its output is committed (Placement). Five pets moved from places 1.1 to 4.9 km outside the walk area into the old town. E9 (glossary words) is a notice until Phase 5 merges. The Mochila wiring, the `ctx` of the data check, the state model (hysteresis, reset, `force`), the time wrap of the shader, the word columns and the alternatives are written down.

Build state: Phases 0–1 are on `feat/play3-dress`; Phases 2–3 are on main (`mochila`); Phases 4–5 are plans or in review. Phase 6 builds on Phase 1 (the dressing, `quietNear`, the walk gate). It reads no Phase 5 code. Only the data check E9 needs Phase 5, and E9 is a notice until Phase 5 merges, then an error (E9, R10). Phase 6 shows pets. It has no stroke, no points, no card, no sound.

## Overview

Braga gets 20 resident pets: 10 cats and 10 dogs of 11 breeds, each with a name, a coat, a home point and a home circle. A pet never leaves its circle. It never follows the player. All 20 share one `InstancedMesh`: a parametric quadruped of 12 boxes, 144 triangles, one draw call, no shadow. The vertex shader scales the body from the breed shape and plays the pose (stand, sit, lie, loaf), the idle motion and the walk cycle. The fragment shader paints the coat. The part is on with `?play3=pets` (it implies `dress`, parent D1).

Why: the owner asked for "different dogs and cats". A player who stops at the Arco da Porta Nova finds a cat asleep in the street. The town feels lived in. Phase 7 turns these animals into friends. Phase 6 gives them bodies, places and manners, and it settles the deferred finding `implementation_readiness-4-4` (the pet shader written as numbers).

## Goals

1. G1. `play3=pets` draws up to 8 pets (phone) or 16 (desktop) within 60 m of the walker: 1 call, at most 1 152 or 2 304 triangles.
2. G2. Every resident's whole home circle lies on ground the scene can walk: clear of buildings, walls, water, passages, drawn carriageways, mission people, festas finds, dressing props and other pets (Placement, rules P1 to P10).
3. G3. Each pet shows its authored pose, an idle motion, and (stand and sit pets on the ground only) a short amble inside its circle with a walk cycle.
4. G4. Near a drawn quiet cortejo (D25) a pet stays still: it does not turn and does not amble.
5. G5. `data/pets.json` and `petsErrors` fix the schema that Phase 7 (stroke, friendship) reads without change.
6. G6. The Mochila gets its Amigos section: 20 unmet tiles (moved here from Phase 3).
7. G7. Phone limit stays under 191 calls (the measured baseline is 167 to 169, so the pets row leaves about 20 calls free).
8. G8. All 20 residents lie within 900 m of `ms_centre`, inside the 1 000 m radius of walk lanes on the phone tier (P8).

## Non-Goals

- No stroke, no `pet-stroke` action, no hearts, no purr, no `pet-card`, no friendship level, no writes to `braga-mochila-v1` (Phase 7).
- No Look target on a pet and no `addProvider` call: `learn.meet` and the phrase-book words come with the card in Phase 7. `candidates(pos)` exists and returns raw `{ pet, d }` for Phase 7 to map.
- No follow state, no `away`, `come`, `calm` or `greet` (D33; Phase 7).
- No collision body for a pet: the walker may overlap one (R7). No `walk.addBlocker` call.
- No change to the crowd dogs (D23): `people.js` keeps `dogGeometry()` and `ND = lite ? 0 : …`.
- No imported model (D20): no GLB, no `crowd-models.js` clone.
- No real animals, no claim about a real animal. Residents are fictional. Zones name real places.
- No `createPets` option beyond the eight of Wiring. The parent options `hud`, `store`, `learn`, `isVisit`, `wallNow`, `getFx`, `getAudio`, `ui` and `onEvent` belong to Phase 7 (pointer P6-P8).
- No text on screen except the Mochila section title `Друзья` (Strings).

## Decisions (defaults taken; the owner said "don't ask")

| Id | Question | Default | Rejected, and why |
|---|---|---|---|
| P6-D1 | Roster | **The 20 residents of the parent table keep their ids, names, breeds and coats.** Two coat changes for variety: `faisca` is `fulvo / branco / tuxedo`; `pipoca` is `preto / branco / patches`. Five residents change place (P6-D14); three change perch (P6-D15). | A new roster: Phase 3 and Phase 7 key by id. |
| P6-D2 | Geometry | **One non-indexed geometry of 12 boxes, in reference metres; the scale `S` sits in the instance matrix.** | Baking `S` as `people.js:268` does: the pose offsets would need `S` too. |
| P6-D3 | Where the shape lives | **Per-instance attributes `iShape`, `iAnim`, `iLook`, `instanceColor`; the tables `EARS`, `TAILS`, `POSE` in `pets-core.js`; the GLSL is built from those tables.** One place for every number. | Packing two values in one float (ears). |
| P6-D4 | Amble | **Included.** A pet that stands or sits, is on the ground and is awake walks a short leg inside its circle every 20 to 45 s. Phase 7 needs the walk cycle, `glide` and `clampHome` for `away` and `come`; building them there would put the risk in the larger phase. A circle is convex, and Placement proves the whole circle clear, so a chord of it needs no leg test. | Rest only: the walk cycle would be dead code until Phase 7. |
| P6-D5 | Walker overlap | **No collision.** 20 blockers would enter every `rebuildStreet` test of Phase 1 and fight `freeNear`. | One 0.35 m blocker per pet. |
| P6-D6 | Quiet rule | **While `quiet` is true the pet does not notice and does not amble. An amble in progress stops, and an active notice ends (the pet turns back to its authored yaw).** The pet stays visible (D25). | Hide pets in quiet windows (D25). |
| P6-D7 | Tiers | **Phone (`lite`): 8 pets. Else 16. Same 144 triangles, same program.** Show radius 60 m on both. | Fewer triangles on phone: the saving is 0.07 % of the phone limit. |
| P6-D8 | Reduced motion | **No amble, no notice turn, no idle or tail motion (`uPetTime` stays 0), pose changes snap.** | Slow motion. |
| P6-D9 | Look on pets | **Not in Phase 6.** | A Look card now: it needs the pet card and the `meet` rules. |
| P6-D10 | Amigos | **Ships here, unmet look only.** Twenty tiles from the existing `slot()` and `icon()` of `mochila.js`, caption "?", count "0 of 20" (the existing `{have} из {total}` row). The met look (a tile in the pet's coat colours, name, level) is Phase 7. A missing art file falls back to the glyph by the existing `img` `error` handler. | Wait for Phase 7. |
| P6-D11 | Strings | **`pets.json` carries the seven `ui` rows of the parent now, unreviewed. Phase 6 renders none of them.** One new `ui.js` row: `Друзья`. | Add strings in Phase 7: the schema would change twice. |
| P6-D12 | Test hook | **`pets.force(id, patch)`, typed in Wiring. It ships in the chunk** (the parent accepts `pin()` the same way, design_critic-4-11). It is reachable only through `window.__braga.play3.pets`, which exists only with a `play3` flag. | Wait for a pet to amble: a gate would take 45 s per pose. |
| P6-D13 | Pet height | **`y = walk.standAt(x, z).y + perch_m × S`, read each frame for a walking pet and at 4 Hz otherwise.** A resident point must not be `roofed`. | A fixed `y` from `heightAt`: wrong on steps. |
| P6-D14 | Where pets live | **Inside 900 m of `ms_centre`.** Streetscape builds walk lanes, people and furniture only within `R = lite ? 250 : 330` scene units of `ms_centre` (`streetscape.js:613`): 1 000 m on the phone, 1 320 m on desktop. Bom Jesus (4 202 m), Sameiro (4 868 m) and Parque da Ponte (1 120 m) lie outside the phone radius, so their five pets (Mel, Max, Trovão, Tigre, Faísca) move into the old town (Placement, table of zones). | Keep them: four to five of 20 pets would be dead content on the phone, and Amigos would promise friends the player cannot reach. |
| P6-D15 | Perched cats | **Only Lua perches, on a real OSM bench (`data/streetscape.json` `benches[10]`, seat top 0.40 m).** The data holds no bench within 120 m of Mimi or Nata and no low wall (0.7 to 1.5 m) within 150 m of Rua Dom Diogo de Sousa. So Mimi and Nata sit on the ground. A sill or a step is not data. | Keep a 1.1 m sill: it floats. Add a model: a new prop is out of scope. |
| P6-D16 | Where `petsErrors` lives | **`src/pets-check.js`, node only (as `dressing-check.js`). The placement rules live in `scripts/place-pets.mjs`, which `check-play3` imports.** The chunk ships neither. | `petsErrors` in `pets-core.js`: it would ship about 1 kB of rules to every player. |

## Alternatives weighed

| Question | Chosen | Alternative | Why not |
|---|---|---|---|
| How pets are drawn | **One instanced mesh of 12 boxes, pose in the vertex shader.** 1 call, 144 triangles each, 4 floats of pose per pet, no asset to ship. | A skinned GLB per breed. | A skinned mesh cannot be instanced: one draw per pet, so 8 to 16 calls against a phone headroom of about 21, plus 11 files to ship. D20 also forbids a model. The close view (3 m) would be better; the parent chose cost. |
| | | The crowd dog pool of `people.js`. | One build, no cat, no lie or loaf; `lite` draws no crowd dog (`people.js:729`). It would couple Phase 6 to `people.js`. D23 forbids it. |
| | | Billboard sprites. | No lying pose, wrong at the 3 m screenshots the gates read. |
| Where the pose is computed | **Vertex shader, from the `POSE` table and `iAnim`.** Zero CPU per pet, one draw. | CPU: 12 part instances per pet, a matrix each. | 192 matrices per frame for 16 pets (about 3 000 `compose` calls) and 12 × more instance data. Its one gain is that node can test it. |
| | | Baked pose geometry: 4 meshes. | 4 draws (+3 calls); a pose change pops, with no blend. |
| Where final points come from | **A script that checks the whole circle and commits its output.** | Literals picked by hand. | No evidence, no rerun when a building changes. |
| | | Snapping at run time. | Needs `walk.free` before the ground is ready, and moves pets between runs: the screenshots would not repeat. |
| How the shader keeps time | **`uPetTime` wraps at 20π s.** Every idle term has an exact period that divides it (Motion). | An unbounded float. | The wag term `sin(16 t)` loses precision after hours: a float32 at t = 10⁵ s (28 h) steps by 0.008 s, a phase error of 0.12 rad at 16 rad/s. |
| Amble | **In.** | Cut it. | Cutting it leaves `glide`, the walk cycle and `clampHome` for Phase 7 to build and test untested, in the phase with the stroke risk. |

## Deferred findings settled

| Finding | Settled in |
|---|---|
| implementation_readiness-4-4 (the pet shader as numbers: part table, offsets, poses, wag timing, `iLook` ids, the map from `h` to `leg` and `len`) | Geometry, Shape map, Tables of the shader, Vertex shader, Coat paint |
| structural-5-7 (extend the `play3-off` gate to the new part) | Gate 5: `pets.json` and the `pets` mesh join the asserts of `play3-off`; `play3.pets` is null or undefined when off |
| structural-5-8 (finding ids decoded) | This file names an id only with its meaning |
| structural-5-11 (split big cells) | One fact per cell; the part table has one row per box |
| D4, D20, D23, D33 | Decisions P6-D1 to P6-D5; Non-Goals |
| Phase 3 "Moved to Phase 6": Amigos section, `petsDoc`, `COAT_HEX`, cat and dog art, the `Друзья` row | Mochila: Amigos; Files. The art stays an owner step and the mask (the met tile in coat colours) moves to Phase 7 |
| Phase 1 gate 2 note: `p-day` has no `--expect-play3` before Phase 6 | Gate 7: Phase 6 adds it |

## Critical user journeys

- **CUJ P6-1, first look.** Given `?play3=pets` (or `play3=1`) on `/play`, the page clock 2026-05-13, day. When the walk starts at the Arco da Porta Nova. Then within 3 s a brown tabby cat, Tareco, lies as a loaf 8 m ahead at the side of the street, a brown dog with white socks, Bolinha, lies 5 m behind, and `play3.pets.state.shown >= 2`. The pets breathe. Tareco's tail sways a little.
- **CUJ P6-2, a walk through town.** Given the walker goes from the Arco to the Sé. When it passes Mimi (calico, sitting on the ground in Rua Dom Diogo de Sousa) and Fiel (brown dog, lying). Then each is drawn at its place. A pet within 6 m turns its head and body to the walker (`notice`). It turns back when the walker is more than 8 m away.
- **CUJ P6-3, a walk cycle.** Given a standing pet (Pipoca, Faísca) and the walker more than 10 m away. When the rest timer ends. Then the pet rises, walks to a point inside its circle at 0.8 m/s, with legs in diagonal pairs, and settles. The walker comes within 6 m during the amble: the walk weight falls to 0 in 0.4 s (rate 3 per second) and the pet turns to the walker.
- **CUJ P6-4, a procession (rule only).** Given `env.quiet` true (a stub). Then no pet turns and no pet ambles; a pet that was ambling or noticing stops. No quiet set exists before Phase 10: this runs as a unit test, and Gate 4 step 1 proves the wiring answers "not quiet" once the dressing exists.
- **CUJ P6-5, phone.** Given a phone profile. Then at most 8 pets draw, in 1 call; the walk-start frame stays under the limits of `perf/budgets.json`.
- **CUJ P6-6, Amigos.** Given `?play3=mochila,pets` (or `play3=1`) with the Mochila open on the Amigos section. Then 20 tiles show, each unmet with the caption "?", and the count reads "0 of 20" in en. (`play3=pets` alone installs no Mochila: `main.js:152`.)
- **CUJ P6-7, off.** Given no `play3` or `play3=dress`. Then no request for `pets.json`, no object named `pets` in the scene, no Amigos section, and `window.__braga.play3?.pets` is null or undefined (the key `play3` exists with `dress`, and its `pets` getter returns the module variable, null).

## Contracts on built code (main)

The build must keep these. Lines are from main on 2026-12-01 and are a hint when the file has moved; the symbol is the anchor.

| Contract | Where | What Phase 6 relies on |
|---|---|---|
| Instanced quadruped pattern | `src/people.js:268` `dogGeometry`, `:309` `dogMaterial` | Non-indexed boxes with an `aPart` attribute, `MeshLambertMaterial` with `vertexColors`, `onBeforeCompile` replacing `#include <begin_vertex>`, `customProgramCacheKey`, a `rotX` helper. Pets copy the pattern and do not import it (D23). |
| Instance pool | `src/people.js:349`–`:365` `makePool` | `InstancedMesh`, `iAnim` and `iLook` as `InstancedBufferAttribute` with `DynamicDrawUsage`, `frustumCulled = false`, `castShadow = false`, `receiveShadow = true`, `setColorAt(0, …)` before the first write. |
| Crowd dogs stay | `src/people.js:729` | `ND = lite ? 0 : …`: phones draw no crowd dog. A phone with pets shows pets and no leashed dog (parent Risks). |
| Triangle count source | `src/people.js:375` `createFigurePool`, `:392` `trianglesEach` | Pets read `geometry.attributes.position.count / 3` (non-indexed). |
| Walk ground | `src/walk.js:1020` `free(x, z)` | `!collider.blocked(x, z, BODY)`. The collider holds building outlines, walls, structures, open water, `addBlocker` shapes (`:108`) and street furniture (a small square about each lamp, bench, bollard, table and tree: `SOLID`, `:330`). Scene units. `BODY` is 0.3 m (`:32`). |
| Surface and roof | `src/walk.js:1058` `standAt(x, z)` | Returns `{ y, roofed }` in scene units. |
| Teleport | `src/walk.js:1089` `teleport(x, z)` | Gate tours use it (scene units). |
| Walk active and street ready | `src/dressing.js:173`–`:181` | A part updates only while `walk.active` and `walk.state?.lanes > 0`; the group is hidden otherwise. Pets copy this gate. |
| Dressing solids | `data/dressing.json` (`natal/republica` tree `solid_r` 7; `natal/avenida` stalls `solid_r` 1.8, huts 2.5, carousel 4.5, wheel 6; `natal/vinha` rink `solid_wd` [12, 20]; `natal/municipal` cake `solid_wd` [8, 2.2]; `natal/porta-nova` has no solid: the landmark outline blocks) | Rule P5. `propAt` is `src/dressing-core.js:123`. The extent is `solid_r`, or half the diagonal of `solid_wd`, as `dressing-check.js` computes it. |
| Quiet helper | `src/main.js:161` `quietNear` | Fails closed (true) until the dressing exists; `dressing.quietNear?.(x, z) ?? false` after. Today nothing calls it (`eslint-disable no-unused-vars`) and `dressing.quietNear` does not exist. **Phase 6 is its first caller and sets the unit: scene units.** `pets.js` calls `quietNear(pet.x * S, pet.z * S)`. Phase 7 builds `dressing.quietNear` on that unit (pointer P6-P9). |
| Dressing chain | `src/main.js:1608` | Pets chain on `dressingLoad`, the same way. |
| Frame loop | `src/main.js:2255` | `pets?.update(dt)` goes right after `dressing?.update(dt)`. |
| `debug.play3` | `src/main.js:162`–`:171` | The object exists whenever `play3.size > 0`; its getters return module variables (null when a part is off). Add `get pets()`; change `draw` (Wiring). |
| Play3 parts | `src/main.js:124`–`:130` | `PLAY3_PARTS` already lists `pets`; `pets` implies `dress`; `play3=1` is every part. `MOCHILA = FESTAS && play3.has('mochila')` (`:152`). |
| Distances | `src/festas-core.js:17` | `PERSON_M` 12, `SACRED_M` 60 (not used for pets, D25). `RULES.PERSON_M` in the script equals `PERSON_M` (a unit test pins it). |
| Quiet radius | `src/dressing-core.js:9` | `QUIET_M` 40, `SITE_NEAR_M` 350. |
| Mission people | `src/street-missions-data.js:9` `PEOPLE` | 8 people with `at: [lat, lon]`. |
| Seeded hash | `src/mochila-rules.js:21` `hash01(i, seed)` | `pets-core.js` keeps its own copy (6 lines). The original imports `festas-core.js` and `mochila-core.js`, which would join the chunk. A unit test pins the two outputs equal. The look seed is `hash01(index, 0x5e7e75)`; `index` is the resident's place in `residents`, not the slot. |
| Scale | `src/geo.js:12` | `S` is 0.25 world units per metre (`METRES_PER_UNIT` 4). |
| Lane radius | `src/streetscape.js:613` | `R = lite ? 250 : 330` scene units around `ms_centre` (`cities/braga.json`: `[41.5498, -8.427]`). |
| Check files | `scripts/check-play3.mjs:133`–`:137` | `FILES` holds `'pets.json': null`; Phase 6 replaces `null` with `checkPets`. The adapter shape is `{ errors, warnings, notices, summary }`; a notice prints `note:` and exits 0 even under `--strict`. |
| Gate runner | `scripts/check-hud.mjs:474` `PLAY3_STATES`, `:2593` `PLAY3_CLOCK`, `:1850` `MO_SECS` | Phase 6 adds the state `pets-scene` and its clock row, and a pets variant of `MO_SECS` and `MO_HEAD`. |
| Budget file | `perf/budgets.json:13` | Phone: `calls` 191, `tris` 1 590 000, `minCalls` 79. Desktop: 329 calls, 3 360 000 tris. No limit changes. It counts calls and triangles, never time. |
| Walk probe | `scripts/check-walk.mjs:86`–`:88`, `:576`–`:596` | `--expect-play3` waits until `window.__braga.play3.draw.calls > 0` and for three equal polls. No edit to `check-walk.mjs`. The pair rows `p-day` and `p-natal` are the parent's Gates table (`play-mobile-v3.md:959`–`:960`), run as `--date` and `--time` flags. |
| Mochila | `src/mochila-core.js:61` `mochilaModel`, `:95` `friends`; `src/mochila.js:11` `SECTIONS`, `:12` `TITLES`, `:27` `installMochila`, `:47` `icon`, `:273` `petsDoc: null`, `:276` | `mochilaModel` already builds `friends` from `petsDoc.residents` (an object). `icon(id)` already falls back to a glyph on image `error`. |
| Store keys | `src/mochila-core.js:8` | `pets: {}` exists in the save. Phase 6 never writes it. |

## Data: `data/pets.json`

```text
{ _about, v: 1, review: { status: 'unreviewed' }, sources: [], fiction: true,
  palette: { preto, branco, cinzento, laranja, castanho, fulvo }   // hex strings: COAT_HEX
  ui: { liked, purr, wag, shy, closer, level, days },              // parent "Pet lines"; unrendered in Phase 6
  breeds: [ { id, species: 'cat'|'dog', label: Line, word: { m, f },
              shape: { h, len, leg, ears, tail, fur, snout } } ],
  residents: [ { id, name, sex: 'm'|'f', breed, coat: { base, second, pattern }, collar: bool,
                 at: [lat, lon], zone, home_m, perch_m, yaw_deg, pose, shy: bool,
                 seed: { anchor, dx, dz } } ] }
```

- `Line` is `{ pt, en, ru, reviewed: false }`, as in `data/mochila.json`. `word.m` and `word.f` are glossary ids (Phase 5), by the resident's sex. A breed with one word repeats it.
- `shape`: `h` shoulder height in metres; `len` body length divided by `h`; `leg` leg length divided by `h`; `ears` one of `prick`, `prick-large`, `half`, `drop`, `drop-small`, `drop-long`; `tail` one of `up`, `long-up`, `sickle`, `down`, `hook`, `curl`, `short`, `otter`; `fur` is `short`, `long` or `curly`; `snout` is the snout length factor.
- Coat enums: `base` and `second` are `preto`, `branco`, `cinzento`, `laranja`, `castanho`, `fulvo`. `second` is null only for `plain`. `pattern` is `plain`, `stripes`, `patches`, `tuxedo`, `calico`, `points` or `socks`. `calico` paints `second` and `preto` patches on a `branco` base.
- `collar`: boolean. Every dog has `true`. No cat has one in Phase 6. The collar is one red band on the neck (Coat paint).
- `at` is the final point, written by `scripts/place-pets.mjs` (Placement). `seed` is the input of the script: `anchor` is one id (a landmark, a `dressing.json` point or a `pois.json` entry), `dx` metres east, `dz` metres south (a negative `dz` is north). A unit test pins `at` to the evidence file.
- `zone` is a zone id of the zone table (Placement). It carries no text. The label of a zone shows nowhere in Phase 6.
- `yaw_deg` uses the walk convention: 0 looks north (−z), forward is (sin yaw, −cos yaw). The script writes it. Model heading: `rotation.y = π − yaw` (as `dressing.js` `put`).
- `pose`: `stand`, `sit`, `lie` or `loaf`. `perch_m` is 0, or 0.40 (only `lua`: the bench seat). A perched pet never ambles.
- `home_m` is the home circle radius in metres, 1 to 6. A perched pet keeps `home_m` in the data (Phase 7 reads it), but the placement rules test its seat only (0.4 m).
- `vercel.json` gets `noindex` for `/data/pets.json`, as `dressing.json` has at `vercel.json:59`.
- Who loads it: `main.js` (Wiring). There is no review gate: Phase 6 shows no text from the file. The Mochila reads ids only.

### `petsErrors(doc, ctx)` (`src/pets-check.js`, node only, run by `check-play3`)

Returns `{ errors: string[], notices: string[] }`. The `ctx` has five fields, each with a source and a unit:

| Field | Source | Content |
|---|---|---|
| `anchors` | `data/landmarks.json` ids, `data/dressing.json` `points[].id`, `data/pois.json` `pois[].id` | `Set<string>` |
| `glossaryIds` | `data/learn.json` `glossary[].id` | `Set<string>`, or null when the file does not parse |
| `glossaryTotal` | `data/learn.json` `glossary.length` | number. Phase 5 is merged when it is at least 117 (the parent's 95 new entries plus today's 22) |
| `placement` | `residentErrors(loadWorld(), doc.residents)` from `scripts/place-pets.mjs` | `string[]`; each is an error of E6, E7 or E8 |
| `zones` | the zone table of Placement | `string[]` of 13 ids |

`scripts/check-play3.mjs` imports `petsErrors` from `../src/pets-check.js` and `loadWorld`, `residentErrors` from `./place-pets.mjs`. `loadWorld` reads `data/roads.json` (1.7 MB, one line), the three building files, footprints, walls, structures, nature, passages, streetscape, dressing and festas, and `cities/braga.json`; it takes about 1 s. `lat0` is 41.5503 (the origin of `roads.json`), as `dressing-check.js` uses.

| Rule | Check |
|---|---|
| E1 | `v` is 1; `fiction` is true; every `Line` has `pt`, `en` and `ru` |
| E2 | ids unique among residents and among breeds; every `breed` exists; at most 24 residents |
| E3 | coat enums; `second` null only for `plain`; `calico` needs `second` |
| E4 | breed `shape` in range: `h` 0.15–0.9, `leg` 0.3–0.7, `len` 0.9–1.9, `snout` 0.2–1.4, enums as above |
| E5 | every dog has `collar: true` and no cat has it; `pose` in the enum; `home_m` 1–6; `perch_m` 0 or 0.40; `yaw_deg` 0–359; `shy` boolean; `zone` in `ctx.zones` |
| E6 | placement P3, P4, P6, P7: mission people, finds, other pets, the walk start |
| E7 | placement P5: every solid prop of every set, on or off |
| E8 | placement P1, P2, P8, P9, P10: solid outlines, carriageways, the walk area, the street line, the bench of a perched pet |
| E9 | every breed `word.m`, `word.f` and every coat word (the six colours; `tigrado`, `malhado`, `tricolor`: 17 ids) is in `ctx.glossaryIds`. **Notice, not error, while `glossaryIds` is null or `glossaryTotal < 117`:** one `note:` line names the missing ids. **Error once `glossaryTotal >= 117`** and an id is missing |
| E10 | every `seed.anchor` is in `ctx.anchors` |

Today 17 of 17 ids are missing from `data/learn.json` (22 entries: `gato`, `gata`, `cao`, `cadela`, `podengo`, `cao-de-agua`, `perdigueiro`, `rafeiro`, six colours and three pattern words are all absent). All 17 are in the parent's `animais` category of Phase 5. Phase 5 adds them; if Phase 5 omits one, E9 fails when Phase 5 merges, and that is the signal to add it.

## `pets-core.js` (pure, no three.js, no storage)

```text
export const NOTICE_M = 6, NOTICE_OFF_M = 8, SHOW_M = 60, HIDE_M = 66, PET_SWAP_M = 8, CANDIDATE_M = 12,
  AMBLE_FAR_M = 10, AMBLE_MIN_S = 20, AMBLE_MAX_S = 45, AMBLE_RETRY_S = 8, SPEED_CAT = 0.5, SPEED_DOG = 0.8,
  POSE_RATE = 1.5, TURN_RATE = 2.5, WALK_RATE = 3, CAP = 16, CAP_LITE = 8, PET_PERIOD = 20 * Math.PI;
export const STROKE_M = 1.8, SHY_SPEED = 3, SHY_M = 5, COME_STOP_M = 1.2, PET_REST_S = 8;
                       // the parent's constants; unused in Phase 6, exported so Phase 7 imports them; a test pins them to the parent table
export const COAT_HEX, PARTS, POSE, EARS, TAILS, PATTERNS, FUR;   // the tables below
export function hash01(i, seed) -> number                         // a copy of mochila-rules.js
export function makeRng(seed) -> () => number                      // the 4-line LCG of people.js:345; one per pet, seeded from hash01
export function shapeOf(breed) -> { k, fw, L, ls, ears, tail, snout }   // Shape map
export function makePet(resident, index, hxM, hzM) -> pet          // metres
export function resetPet(pet, rnd) -> pet
export function step(pet, walker, dt, rnd, env) -> pet             // every 0.25 s
export function glide(pet, dt, reduced) -> pet                     // every frame
export function clampHome(pet, x, z) -> [x, z]
export function shown(pets, walker, cap, current) -> pet[]         // the visible set
export function within(pets, walker, m) -> [{ pet, d }]            // nearest first; candidates() uses it with CANDIDATE_M
```

Units: metres on the scene plane (`x_m = x_scene / S`). `walker = { x, z }` in metres. `rnd` is `() => [0, 1)`, the pet's own `makeRng(hash01(index, 0x5e7e75) × 2³² >>> 0)`: the same pet makes the same choices in every run. `pets.js` converts at its edge: `env.free = (x, z) => walk.free(x * S, z * S)`; `env.quiet = quietNear(pet.x * S, pet.z * S)`, built per pet at each 0.25 s tick; `env.reduced` is the `reducedMotion` option.

A pet is `{ id, index, species, x, z, hx, hz, yaw, ay, pose, p, state, t, tx, tz, w, gait, y, home_m, perch_m, seen, force }`. `hx, hz` is the home centre (metres), `ay` the authored yaw (radians), `pose` the authored pose name, `p` the pose ladder position (stand 0, sit 1, lie 2, loaf 3, fractional while easing), `w` the walk weight, `gait` the gait phase in radians (wrapped to 0–2π; it lives in the pet, so a slot change never jumps it), `y` the last scene-unit height written, `seen` whether the pet is in the visible set, `force` the override of `force()` or null.

States and rules (`step`, 4 Hz; `dt` 0.25):

- **rest.** `t` counts down. A walker inside `NOTICE_M` (6 m), with no quiet and no `reduced`, starts `notice`. At `t <= 0`: if the pet may amble (`pose` stand or sit, `perch_m` 0, no `reduced`), no quiet, and the walker is beyond `AMBLE_FAR_M` (10 m), pick up to three targets, each a random point at radius `home_m × (0.35 + 0.65 × rnd())`, angle `2π × rnd()`, about the home centre; the first that `env.free` accepts starts `amble`. If none is accepted, or the pet may not amble, `t = AMBLE_RETRY_S` (8 s). A new rest timer is `AMBLE_MIN_S + (AMBLE_MAX_S − AMBLE_MIN_S) × rnd()` (20–45 s).
- **amble.** The pet walks at `SPEED_CAT` or `SPEED_DOG`. A walker inside `NOTICE_M`, `env.quiet` or `env.reduced` ends it: the state is `notice` (walker near, no quiet) or `rest`. There is no leg test: the target is inside the home circle, the circle is convex, and Placement proves the whole circle clear (P1 to P5), so every chord of it is clear.
- **notice.** The yaw target faces the walker; the pose target stays the authored pose (a lying pet turns its head and body and stays lying). It ends when the walker is beyond `NOTICE_OFF_M` (8 m) or `env.quiet` turns true: the state is `rest`, the yaw target is `ay`, and `t` is a new rest timer.
- **Reduced motion.** The state stays `rest`.

`glide(pet, dt, reduced)`, every frame:

- Yaw eases to its target at `TURN_RATE` rad/s by the shortest turn. The target is `ay` in `rest`, the bearing to the walker in `notice`, the bearing to `(tx, tz)` in `amble`, and the `force.yaw` if set.
- `p` eases to the pose index of the target pose at `POSE_RATE` per second. The target is the authored pose; `stand` while `amble`; `force.pose` if set. `reduced` snaps `p` and yaw.
- `w` eases toward 1 while `amble` and `p < 0.2`, else toward 0, at `WALK_RATE` per second (full stop in 1/3 s). `force.walk` replaces the target.
- While `w > 0`, `gait += ω × w × dt`, wrapped at 2π; `ω = 7.5 / √h` (cat 15 rad/s, dog 9 rad/s). A pet moves along its heading by `speed × w × dt` only while `state === 'amble'` (a forced walk plays the cycle in place). `clampHome` runs after every move. The pet arrives when it is within `max(0.15, speed × dt)` of the target: the state is `rest`.
- `clampHome(pet, x, z)`: the point inside the circle of `home_m` about `(hx, hz)`; the point on the edge when `(x, z)` is outside.

`shown(pets, walker, cap, current)` is the visible set. Rules: (1) keep every pet of `current` with distance at most `HIDE_M` (66 m); (2) add pets within `SHOW_M` (60 m), nearest first, while there is room under `cap`; (3) a pet within `SHOW_M` that finds no room replaces the farthest kept pet when its distance plus `PET_SWAP_M` (8 m) is at most that pet's distance; (4) return the kept pets, nearest first. This is `sitesNear` (dressing) with a hide radius, so a pet at 63 m does not flicker. A pet needs no fade: at 60 m a 0.3 m cat is under 3 pixels.

`resetPet`: when a pet leaves the visible set (`seen` falls to false), the pet goes back to `rest` at its home centre with its authored yaw and pose, `w` 0, `gait` 0 and a new rest timer. It is out of sight, so the jump shows nothing, and no stale amble resumes. `step` and `glide` run only for visible pets. A `force` override survives a reset until `force(id, null)`.

Phase 7 adds `calm`, `greet`, `away` and `come` on this one object: `state`, `t`, `tx`, `tz` and `w` already exist.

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

`pets.js` exports `petGeometry()` and builds it from `PARTS` (the same rows). The unit test counts 144 triangles and 12 parts. The geometry has no bounding-sphere need (`frustumCulled = false`).

## Shape map (settles "the map from `h` to `leg` and `len`")

For a breed with `h`, `leg` (fraction `f`), `len`, `fur`, `snout`, `ears`, `tail`, `shapeOf` gives:

- `L = 0.25 × f / (1 − f)`: the leg length in reference metres. The standing height in reference metres is `L + 0.25`.
- `k = 4 × h × (1 − f)`: the uniform instance scale. Check: `k × (L + 0.25) = h`.
- `ls = len × h / (k × 0.60)`: the body length factor (1 is the reference 0.60 m).
- `fw`: the width factor of the matrix `x` scale: `short` 1.00, `long` 1.12, `curly` 1.08.
- The instance matrix is `compose(position, rotationY(π − yaw), scale(k × fw × S, k × S, k × S))`.
- `iShape = (L, ls, earsCode, tailCode)`. `iLook = (secondId, patternId + 8 × collar, snout, hash01(index, 0x5e7e75))`. `instanceColor` is the base colour.
- `iAnim = (gait, p, wag, w)`. Phase 6 writes `wag` as 0 (and the `force.wag` value, test only).

Check: Tareco (`h` 0.24, `leg` 0.55): `k` 0.432, `L` 0.306. Rafeiro do Alentejo (`h` 0.72, `leg` 0.50): `k` 1.44, `L` 0.25.

## Tables of the shader

`EARS` (code: size factor, droop 0..1): 0 `prick` 1.00, 0.00 · 1 `prick-large` 1.45, 0.00 · 2 `half` 1.00, 0.50 · 3 `drop` 1.00, 0.90 · 4 `drop-small` 0.75, 0.85 · 5 `drop-long` 1.40, 0.95.

`TAILS` (code: lift −1..1, tip curl in rad, length factor): 0 `up` 0.80, 0.0, 1.0 · 1 `long-up` 0.85, 0.3, 1.5 · 2 `sickle` 0.55, 1.2, 1.0 · 3 `down` −0.80, 0.0, 1.0 · 4 `hook` −0.60, 0.9, 1.0 · 5 `curl` 1.00, 1.6, 1.0 · 6 `short` 0.30, 0.0, 0.45 · 7 `otter` −0.20, 0.0, 1.0.

`POSE` rows, in ladder order. `gap` is the height of the body bottom above ground (−1 means `L`). `hind` is the hind leg length (−1 means `L`). Angles are radians; a positive pitch lifts the nose, a positive fold swings the foot forward. These are start values. The builder may tune the numbers of the `POSE` rows against the screenshots without a spec change, and only those rows (not `EARS`, `TAILS`, `PARTS` or a formula). The evidence records the table before and after. The table stays in `pets-core.js` and the GLSL is built from it.

| `p` | Pose | gap | pitch | head | foreMin | foreFold | hind | hindFold | tailK | tailYaw |
|---|---|---|---|---|---|---|---|---|---|---|
| 0 | stand | −1 | 0.00 | 0.00 | 0.00 | 0.00 | −1 | 0.00 | 1.0 | 0.00 |
| 1 | sit | 0.05 | 0.50 | −0.30 | 0.12 | 0.00 | 0.12 | 1.25 | 0.4 | 0.00 |
| 2 | lie | 0.02 | 0.00 | 0.10 | 0.22 | 1.45 | 0.14 | 1.35 | 0.3 | 0.35 |
| 3 | loaf | 0.02 | −0.04 | 0.05 | 0.05 | 0.00 | 0.05 | 0.00 | 0.0 | 1.10 |

`PATTERNS` ids: `plain` 0, `stripes` 1, `patches` 2, `tuxedo` 3, `calico` 4, `points` 5, `socks` 6. A second-colour id is the index in `COAT_HEX` (0–5); 6 means none. `COAT_HEX`: `preto` `#25211f`, `branco` `#efeae0`, `cinzento` `#8a8d93`, `laranja` `#d4862e`, `castanho` `#7b5130`, `fulvo` `#c8a15f`. The collar is `#b3392f`. The material builds the GLSL palette from `new THREE.Color(hex)` so the shader holds linear values, like `instanceColor`.

## Vertex shader (the pose and motion formulas)

One program: `MeshLambertMaterial({ vertexColors: true })`, `customProgramCacheKey = () => 'pets-v1'`, `onBeforeCompile` replaces `#include <begin_vertex>` (as `people.js:309`). One uniform: `uPetTime` (seconds, frozen at 0 under reduced motion). Normals keep the rest orientation (as the crowd dog does), so a lying or sitting pet is lit as if it stood: a known limit, accepted for 144 triangles at 3 m and checked in the screenshots (R2). Let `v = position` in reference metres, `i = int(aPart)`, `ph = iLook.w × 6.2832`, `row = mix(POSE[i0], POSE[i0+1], f)` with `i0 = floor(min(p, 2.999))`, `f = p − i0`.

1. **Shape.** `ls`, `L` from `iShape`. Body-anchored parts: `v.y += L − 0.25`, `v.z *= ls`. Ground-anchored legs: `v.z *= ls`. Front parts (F): `v.z += 0.30 (ls − 1)`. Tail (Y): `v.z −= 0.30 (ls − 1)`. Snout: `v.z = 0.50 + (v.z − 0.50) × snout`. Ears: `v.y` scaled about 0.68 by the `EARS` size.
2. **Trunk.** `gapV = row.gap < 0 ? L : row.gap`; `drop = gapV − L`. Add `drop` to every body-anchored part. Add breath `0.005 sin(2.4 uPetTime + ph)` and the walk bob `0.012 w sin(2 gait)`.
3. **Head.** Rotate F parts about the neck base (`y = L + 0.13`, `z = 0.22 + 0.30 (ls − 1)`) by `row.head + 0.05 w sin(2 gait − 0.5)`. Ears: rotate about their base by `droop × 1.35` outward (the sign of `v.x`), plus the twitch `0.25 pow(max(0, sin(0.7 uPetTime + 5 ph)), 20)`.
4. **Pitch.** Rotate every body-anchored part except Y about the rump pivot `(0, L + drop, −0.30 ls)` by `row.pitch`: `y' = dy cos + dz sin`, `z' = dz cos − dy sin`.
5. **Legs.** Fore leg: `yTop = L + drop + 0.60 ls sin(row.pitch)`, length `lf = max(yTop, row.foreMin)`, `z −= 0.60 ls (1 − cos(row.pitch))`. Hind leg: length `lh = row.hind < 0 ? L : row.hind`, `yTop = L + drop`. For both: `v.y = v.y × len / 0.25 + yTop − len`, then rotate about the top by `fold + swing`. `fold` is `row.foreFold` or `row.hindFold`. `swing = 0.6 w sin(gait + φ)`, with `φ` 0 for parts 6 and 9 and π for parts 7 and 8.
6. **Tail.** Length factor from `TAILS`, applied to `v.z` about the root. Base pitch `0.15 + 1.1 × lift × row.tailK` (positive lifts the tip). The tip adds `curl × row.tailK`. Yaw about the root: `row.tailYaw + 0.18 sin(1.3 uPetTime + ph) (1 − w) + wag × 0.6 sin(16 uPetTime + ph)`. Cats use 0.25 in place of 0.18.
7. **Varyings.** `vLocal` (the reference position before step 1) and `vPart` (flat) go to the fragment shader.

**Time wrap.** The idle terms use `uPetTime` with angular rates 0.7, 1.3, 2.4 and 16 rad/s. Each rate times `20π` s is a whole number of turns (14π, 26π, 48π, 320π). So `pets.js` sets `uPetTime = (uPetTime + dt) % PET_PERIOD` with `PET_PERIOD = 20π` (62.83 s) and no term jumps at the wrap. The largest argument is `16 × 62.83 ≈ 1 005` rad, where a float32 has a step of 6 × 10⁻⁵ rad: smooth. A unit test evaluates the four terms at `t` and `t + PET_PERIOD` and asserts equality within 1e-9. The gait phase wraps at 2π in the pet. The idle terms use `uPetTime`, so they do not speed up while a pet walks. Wag (Phase 7) raises `iAnim.z` from 0 to 1 in 0.3 s, holds, and lowers it in 0.6 s; Phase 6 keeps 0.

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

## Placement (G2, G8, R3, R7)

`data/pets.json` holds final points. A person or a script never moves a pet at run time. The points come from one command, and the build reuses it.

**Command.** `node scripts/place-pets.mjs` computes the 20 points from `SEEDS` (in the script), prints the table, and writes `docs/evidence/play-mobile-v3/phase-6-placement.json`; its stdout is committed as `phase-6-placement.txt`. `node scripts/place-pets.mjs --check` reads `data/pets.json`, runs the rules on every `at`, and exits 1 on a failure. `check-play3` calls the same rule functions (`residentErrors`). A rerun leaves the evidence file unchanged (Gate 2).

**Projection.** Metres on the scene plane, x east, z south, around the origin of `data/roads.json` (41.5503, −8.42): the projection of `src/geo.js`. `at` is `[lat, lon]` rounded to 6 places (0.1 m). The script tests the rounded point.

**World** (what the script reads; the counts are in the evidence): solid outlines — `buildings.json`, `buildings-ms.json`, `buildings-traced.json`; landmark outlines of `footprints.json`, except the open landmarks of `cities/braga.json` `walk_open_landmarks` (their pools only); free-standing walls (`walls.json`, thin rectangles); structures; the Fonte do Pelicano (a 6.5 m circle); open water (`nature.json`); passages through houses (`passages.json`, drawn width + 1 m); and the OSM trees, lamps, bollards and benches of `streetscape.json` as the squares of `walk.js` `SOLID`. The Arco da Porta Nova is solid whole for a pet (the walker passes between its piers; the passage is roofed). Carriageways — every `primary`, `secondary` and `minor` feature of `roads.json` that is not a tunnel, not `pedestrian` or `living_street`, and whose midpoint is outside the car-free circles of `cities/braga.json` `traffic.car_free`, at its drawn width (`road-network.js`: lanes × lane width + extra; 6 m for `pedestrian`). Street lines — footways, paths, steps, pedestrian and living streets, and every way inside a car-free circle.

**Rules.** A resident is a circle: `at` and radius `r = home_m` (`r = 0.4` m for a perched pet). A clearance is the distance from the centre to the thing, minus `r`; the test is exact and the whole circle is inside it.

| Rule | Check | Limit |
|---|---|---|
| P1 | solid outline (not for a perched pet: it sits on its bench) | 0.5 m (the walker's `BODY` 0.3 m, plus the pet) |
| P2 | carriageway centreline minus drawn half width | 1.0 m |
| P3 | mission person | 12 m (`PERSON_M`) |
| P4 | festas find | 6 m |
| P5 | extent of every solid prop of every set, on or off | 1.5 m |
| P6 | another circle, edge to edge | 4 m |
| P7 | the walk start (`walk_districts[0].start`) | 3 m |
| P8 | `ms_centre` distance plus `r` | at most 900 m |
| P9 | the centre to the nearest street line | at most 10 m |
| P10 | a perched pet stands on an OSM bench point of `streetscape.json` and `perch_m` is the seat height 0.40 m | exact (0.3 m) |

**Search.** In roster order, for each resident: the seed is the anchor plus `dx` east and `dz` south. Candidates are the integer-metre points within 45 m of the seed. A candidate passes when P1 to P9 pass against the residents already placed. The lowest cost wins: the distance to the seed plus 0.5 × the street distance beyond 4 m. A tie goes to the first candidate found, scanning from the north-west (x then z, rising). A perched resident takes the nearest OSM bench within 60 m of the seed that passes P2 to P9. No pet failed, so no seed needed a data-only change.

**Yaw.** The yaw faces the nearest street-line point within 60 m; a pet within 0.3 m of the line faces along it; a bench with a direction in the data gives that direction (bench 10 has none).

**What the script cannot see** (Gate 4 asserts these in a browser; a failing point goes back through the script as a data-only commit, after its blocker joins an `EXTRA_SOLIDS` list in the script): the walk collider's own landmark parts (`partSolids`), raised buildings and arcades (`roofed`), the furniture that `streetscape.js` adds at run time (square benches, lanterns every 20 m, café tables), and the terrain height. The script is a geometry proxy for `walk.free`, not a replacement.

**Result (2026-12-01).** 20 of 20 placed; the recheck of the finished set, each pet against all the others, has 0 errors. Zones: 13. Least clearances over all 20: solid outline 0.5 m (Max, Piloto), carriageway 1.3 m (Max), mission person 15.8 m (Tareco), find 9.6 m (Bobi), prop 3.5 m (Tigre, to the circle of the Natal rink), nearest other pet 9.5 m (Tareco and Bolinha), walk start 3.1 m (Bolinha), centre to street line at most 9.4 m (Bolacha), farthest from `ms_centre` 590 m (Lua). A negative-case run (a point inside a building, under the 28 m tree, 2 m from Dona Rosa, in Bom Jesus, a perched pet in the air) fails P1, P5, P3, P8 and P9, and P10.

### Zones

| Zone id | Place | Residents | Tour resident |
|---|---|---|---|
| `arco` | Arco da Porta Nova (the walk start) | `tareco`, `bolinha` | `tareco` |
| `dds` | Rua Dom Diogo de Sousa | `mimi` | `mimi` |
| `souto` | Rua do Souto | `farrusco`, `nata`, `piloto` | `farrusco` |
| `se` | Sé | `riscas`, `fiel` | `riscas` |
| `santa-barbara` | Jardim de Santa Bárbara | `pantufa`, `estrela` | `pantufa` |
| `republica` | Praça da República | `bolacha`, `bobi` | `bolacha` |
| `avenida` | Avenida Central | `lua`, `pipoca` | `pipoca` (Lua is on a bench; the bench blocks `walk.free`) |
| `theatro-circo` | Theatro Circo | `salsicha` | `salsicha` |
| `vinha` | Campo da Vinha | `tigre` | `tigre` |
| `municipio` | Praça do Município | `faisca` | `faisca` |
| `torre` | by the Torre de Menagem | `mel` | `mel` |
| `santa-cruz` | by Santa Cruz | `max` | `max` |
| `coimbras` | by the Capela dos Coimbras | `trovao` | `trovao` |

### Final points

Seeds are the input; `moved` is the distance the search moved the point. `at` is `[lat, lon]`. `perch_m` is 0 except Lua.

| id | Seed: anchor, east m, south m | `at` | `yaw_deg` | `home_m` | moved m |
|---|---|---|---|---|---|
| `tareco` | `arco-porta-nova`, +8, +3 | 41.550246, −8.429255 | 351 | 1.5 | 3.8 |
| `mimi` | `arco-porta-nova`, +91, +14 | 41.550074, −8.428546 | 262 | 1.0 | 25.2 |
| `farrusco` | `rua-do-souto`, −45, 0 | 41.550626, −8.425966 | 172 | 3 | 3.4 |
| `nata` | `rua-do-souto`, +35, 0 | 41.550689, −8.424981 | 352 | 1.0 | 4.2 |
| `riscas` | `se-braga`, 0, −25 | 41.550201, −8.427094 | 352 | 2 | 4.7 |
| `pantufa` | `santa-barbara`, −12, −10 | 41.551467, −8.426050 | 133 | 2 | 0.6 |
| `bolacha` | `n1250319473` (Café Vianna), 0, +8 | 41.551295, −8.423349 | 66 | 3 | 7.9 |
| `lua` | `avenida-central`, +34, −1 | 41.551710, −8.420390 (`benches[10]`) | 183 | 1.0 | 0.2 |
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

Clearances of each final point (metres, edge distances). "3+" and "8+" mean at least the search cap. `street` is the centre's distance to the nearest street line; `area` is the farthest reach from `ms_centre`.

| id | solid | road | person | find | prop | pet | start | street | area |
|---|---|---|---|---|---|---|---|---|---|
| `tareco` | 0.7 | 8+ | 15.8 | 10.8 | 157 | 9.5 | 6.4 | 0.5 | 196 |
| `mimi` | 0.6 | 8+ | 44.7 | 54.8 | 131 | 60 | 68 | 0.5 | 133 |
| `farrusco` | 0.6 | 8+ | 44.2 | 254 | 145 | 67 | 282 | 3.9 | 129 |
| `nata` | 1.1 | 8+ | 34.2 | 176 | 180 | 78 | 366 | 0.8 | 196 |
| `riscas` | 0.8 | 8+ | 20.6 | 174 | 105 | 36 | 186 | 2.3 | 47 |
| `pantufa` | 3+ | 8+ | 103 | 254 | 135 | 28 | 305 | 0.6 | 203 |
| `bolacha` | 1.2 | 8+ | 81.5 | 27.5 | 29.8 | 18 | 510 | 9.4 | 349 |
| `lua` | bench | 7.3 | 326 | 17.5 | 33.6 | 11 | 764 | 0.6 | 590 |
| `tigre` | 0.8 | 2.4 | 146 | 167 | 3.5 | 59 | 170 | 0.6 | 247 |
| `mel` | 0.8 | 8+ | 47.7 | 68.2 | 71.4 | 32 | 470 | 1.7 | 307 |
| `piloto` | 0.5 | 8+ | 29.4 | 71.8 | 75.6 | 32 | 470 | 1.2 | 299 |
| `bolinha` | 0.7 | 8+ | 15.9 | 18.4 | 166 | 9.5 | 3.1 | 1.4 | 209 |
| `fiel` | 1.0 | 8+ | 19.1 | 144 | 120 | 36 | 158 | 4.3 | 45 |
| `estrela` | 3+ | 8+ | 71.3 | 227 | 154 | 28 | 318 | 1.4 | 196 |
| `pipoca` | 3+ | 1.4 | 306 | 12.7 | 44.6 | 11 | 743 | 0.8 | 580 |
| `bobi` | 3+ | 8+ | 92.2 | 9.6 | 13.5 | 18 | 528 | 0.7 | 361 |
| `faisca` | 1.1 | 8+ | 88.1 | 150 | 21.2 | 59 | 150 | 5.5 | 182 |
| `salsicha` | 0.7 | 8+ | 192 | 15.8 | 198 | 122 | 563 | 5.2 | 369 |
| `max` | 0.5 | 1.3 | 147 | 143 | 222 | 45 | 437 | 2.4 | 242 |
| `trovao` | 3+ | 8+ | 117 | 183 | 213 | 45 | 398 | 0.5 | 202 |

Lua's seat is `benches[10]` of `data/streetscape.json` at 41.55171, −8.42039; its circle is 0.4 m and its solid clearance is its own bench (the bench square is one of the walker's solids, so `walk.free` is false there by design).

## Wiring (`main.js`)

- Declare `let pets = null, petsLoad = null, petsDocLoad = null;` near `dressing` (`main.js:156`). Add `const loadPetsDoc = () => (petsDocLoad ||= fetch(assetUrl('data/pets.json'), { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null));`. One fetch serves the Mochila and the part.
- After `dressingLoad` resolves with a dressing object and `play3.has('pets')`: `Promise.all([import('./pets.js'), loadPetsDoc()])`, then `createPets({ scene, project, walk, doc, lite: LITE, reducedMotion, quietNear, compile })`. `compile` is `(obj) => renderer.compile(obj, camera)`. A failed import, a failed doc load or a missing dressing leaves the part off with one `console.warn` (as `dress`).
- `createPets` returns `{ update(dt), candidates(pos), headAt(pet), force(id, patch), state, dispose() }`.
  - `candidates(pos)`: `pos = { x, z }` in scene units. Returns `[{ pet, d }]` for visible pets within `CANDIDATE_M` (12 m), nearest first, `d` in metres. Phase 7 maps it to the learn `extra` shape.
  - `headAt(pet)` returns `{ x, y, z }` in scene units: `x, z` are the pet's point plus `0.4 h` along its heading; `y` is the pet's drawn `y` plus `(perch_m + k × h) × S` with `k` 1.00 standing, 0.85 sitting, 0.40 lying or loafing. Phase 7 uses it for the 36 px tap test and the burst.
  - `force(id, patch)` returns true when the id is a resident, else false. `patch` is `{ pose?: 'stand'|'sit'|'lie'|'loaf', walk?: number 0..1, wag?: number 0..1, yaw?: number degrees (walk convention), rest?: number seconds }`, or null. `pose`, `walk`, `wag` and `yaw` are overrides: they replace the targets that `step` and `glide` choose, and the pet still eases to them at `POSE_RATE`, `WALK_RATE` and `TURN_RATE` (snaps under reduced motion). A forced pet runs no `step` (no amble, no notice). `walk > 0` plays the cycle in place and moves nothing. An override lasts until `force(id, null)`; it survives a reset and works on a pet that is not visible yet. `rest` is one-shot: it sets the rest timer, so `force('pipoca', { rest: 0 })` starts an amble at the next tick when the usual rules allow one.
  - `state = { shown, cap, draw: { calls, tris }, quiet, cpuMs, compileMs, pets }`. `draw` is `{ calls: 1, tris: 144 × shown }` while visible pets exist and the mesh shows, else `{ calls: 0, tris: 0 }`. `quiet` is the last `env.quiet` of the nearest visible pet (false when none). `cpuMs` is the mean of the last 60 `update` calls in `performance.now()` milliseconds. `compileMs` is the time of the first `compile`. `pets` is the list of live pet objects (read only).
- The mesh is named `pets`, in a group `pets`. It is hidden while the walk is off or the street is not ready (`dressing.js:173`–`:181`). After the doc loads, the program compiles with the mesh shown at `count = 1`, then the mesh hides (R1).
- `update(dt)`, every frame: advance `uPetTime` (wrapped at 20π; 0 under reduced motion); `glide` for visible pets; write `iAnim` and the matrix for all visible pets (at most 16: no moved-only test); read `standAt` for the pets with `w > 0`. Every 0.25 s: `shown(...)`; on a change of the set, write `iShape`, `iLook` and colour; `resetPet` for pets that left; build `env` per pet; run `step`. The y of every other visible pet comes from `standAt` at this tick. The slot of a pet is its place in the visible list; nothing but the `iShape`, `iLook` and colour rows depends on it.
- Units. `pets-core` works in metres. `pets.js` converts: scene = metres × `S`; `walk.free(x * S, z * S)`; `standAt(x * S, z * S)`; `quietNear(x * S, z * S)`; `project(lat, lon)` gives scene units once at load. The `y` assertion in Gate 4 is in scene units: `perch_m × S`.
- `debug.play3` gains `get pets() { return pets; }` (null while off), and `draw` becomes `{ calls: (d?.calls ?? 0) + (p?.calls ?? 0), tris: (d?.tris ?? 0) + (p?.tris ?? 0) }` with `d = dressing?.state.draw` and `p = pets?.state.draw`. With no `play3` flag the object `play3` does not exist.
- Quiet: `quietNear` is true until the dressing exists, and pets are created after it, so the first tick already sees `dressing.quietNear?.(x, z) ?? false`. In Phase 6 that is false everywhere (the Natal set has `quiet: false`; no quiet set exists before Phase 10). Nothing but the stub unit test (CUJ P6-4) exercises a true answer. Gate 4 step 1 proves the wiring: `play3.pets.state.quiet === false` once pets show.

## Mochila: Amigos (moved from Phase 3)

`play3=pets` alone installs no Mochila (`main.js:152`). Amigos needs `play3=mochila,pets` or `play3=1`. The changes:

- `main.js`: `mochilaLoad`'s `Promise.all` gains `play3.has('pets') ? loadPetsDoc() : null`; `installMochila` gets a new option `petsDoc` (the parsed document or null). A slow or failed fetch gives null, and the section is absent, not empty.
- `src/mochila.js`: `installMochila({ …, petsDoc })`; `mochilaModel({ …, petsDoc })` replaces `petsDoc: null` at `:273` (the option is an object, as `mochilaModel` expects: `petsDoc.residents`, `mochila-core.js:95`); `SECTIONS` gets `'friends'` after `'postcards'`; `TITLES` gets `friends: 'Друзья'`; `render()` gets one block after the postcards block: `if (model.friends.length)`, a `section('friends', { have, total })` and one `slot()` per friend.
- The slot reuses the existing helpers. Icon id `cat` or `dog` from the resident's breed species (`doc.icons` already lists both; a missing file falls back to the glyph through the `img` `error` handler of `icon()`, so a missing file needs no new mechanism). `held` is `friend.met`. Unmet: the caption "?" (a literal, no row), `aria-label` `Amigos · <ui.empty>` (the name does not show for an unmet pet), and the detail line is `ui.empty` from `data/mochila.json`. The count is the existing `{have} из {total}` row: "0 of 20" in en, "0 de 20" in pt, "0 из 20" in ru.
- The met look (the coat colours, the name, the level) is Phase 7. No Phase 6 test covers it: the unmet path is the whole of Phase 6.
- The Mochila reads, never writes. `badgesFor` reads `model.friends`; with 20 unmet friends the badge counts stay as Phase 3 gates them.
- `scripts/check-hud.mjs`: `MO_SECS` and `MO_HEAD` get a pets variant with `friends` between `postcards` and `words` (en "Friends", pt "Amigos", ru "Друзья"). The variant applies when the page query has `pets` or `play3=1`. The Phase 3 states run `play3=mochila` (`check-hud.mjs:487`–`:489`), so their assert "no `friends`" stays true and unchanged.
- `scripts/mochila.test.mjs:562`: the `ui.js` rows list gains `Друзья`.
- `events.js` and `events.test.mjs` need no change: `mochila_open` already carries "the section id it scrolled to", and `SECTIONS.includes(section)` now accepts `friends`. No Phase 6 caller passes it.
- Amigos code at most 800 B gzip (about 300 B expected: one block). No CSS: `.mo-slot.is-empty` and `.mo-cap` exist. If the measure of Phase 3 says the `mochila` ceiling is exceeded, the first cut is the `aria-label` variant.

## What Phase 7 needs from this phase

1. `step` and `glide` keep one `pet` object; Phase 7 adds `calm`, `greet`, `away`, `come` and their timers without changing the shape.
2. `iAnim.z` (wag) is wired and written 0 (or `force.wag`); Phase 7 writes it.
3. `candidates(pos)` returns `[{ pet, d }]` for visible pets within 12 m, nearest first.
4. `headAt(pet)` and the pet centre height `0.6 × h` serve the 36 px screen test of `walk.onTap` and the hearts burst.
5. `petsDoc` (the option), `COAT_HEX` and the 20 friends are in place; the Amigos tiles already read `friends[].met`.
6. `force(id, patch)` stays for the `pet-stroke` and `pet-shy` states.
7. `env.quiet` is already in `step`; Phase 7 reuses it for hearts and purr (D25), and builds `dressing.quietNear(x, z)` on scene units.
8. `clampHome` is tested for every state name; Phase 7 adds the new names to the test table.
9. The `ui` rows of the parent are in the data and checked; Phase 7 only renders them.
10. `pets-core.js` exports the parent's constants `STROKE_M`, `NOTICE_M`, `SHY_SPEED`, `SHY_M`, `COME_STOP_M`, `PET_REST_S` and `SHOW_M`. `FIND_M` and `PET_GAP_M` are in `scripts/place-pets.mjs` (pointer P6-P10).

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

| id | Name | Sex | Species, breed | Coat | `h` m | Zone | Pose | `home_m` | `perch_m` | Collar | Shy |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `tareco` | Tareco | m | cat, brown tabby | castanho / preto / stripes | 0.24 | `arco` | loaf | 1.5 | 0 | no | no |
| `mimi` | Mimi | f | cat, calico | branco / laranja / calico | 0.24 | `dds` | sit | 1.0 | 0 | no | yes |
| `farrusco` | Farrusco | m | cat, black | preto / — / plain | 0.24 | `souto` | sit | 3 | 0 | no | no |
| `nata` | Nata | f | cat, white | branco / — / plain | 0.24 | `souto` | sit | 1.0 | 0 | no | yes |
| `riscas` | Riscas | m | cat, grey tabby | cinzento / preto / stripes | 0.24 | `se` | lie | 2 | 0 | no | no |
| `pantufa` | Pantufa | f | cat, tuxedo | preto / branco / tuxedo | 0.24 | `santa-barbara` | lie | 2 | 0 | no | no |
| `bolacha` | Bolacha | m | cat, ginger | laranja / — / plain | 0.24 | `republica` | sit | 3 | 0 | no | no |
| `lua` | Lua | f | cat, colour-point | branco / castanho / points | 0.24 | `avenida` | sit | 1.0 | 0.40 | no | yes |
| `tigre` | Tigre | m | cat, orange tabby | laranja / castanho / stripes | 0.24 | `vinha` | sit | 3 | 0 | no | no |
| `mel` | Mel | f | cat, orange and white | laranja / branco / patches | 0.24 | `torre` | sit | 2 | 0 | no | yes |
| `piloto` | Piloto | m | dog, Podengo | fulvo / branco / patches | 0.45 | `souto` | sit | 3 | 0 | yes | no |
| `bolinha` | Bolinha | f | dog, rafeiro | castanho / branco / socks | 0.40 | `arco` | lie | 2 | 0 | yes | no |
| `fiel` | Fiel | m | dog, Castro Laboreiro | castanho / preto / stripes | 0.58 | `se` | lie | 2 | 0 | yes | no |
| `estrela` | Estrela | f | dog, Serra da Estrela | fulvo / — / plain | 0.68 | `santa-barbara` | sit | 3 | 0 | yes | no |
| `pipoca` | Pipoca | f | dog, water dog | preto / branco / patches | 0.52 | `avenida` | stand | 5 | 0 | yes | no |
| `bobi` | Bobi | m | dog, Rafeiro do Alentejo | branco / castanho / patches | 0.72 | `republica` | lie | 2 | 0 | yes | no |
| `faisca` | Faísca | m | dog, Pointer | fulvo / branco / tuxedo | 0.54 | `municipio` | stand | 5 | 0 | yes | no |
| `salsicha` | Salsicha | f | dog, dachshund | castanho / — / plain | 0.22 | `theatro-circo` | sit | 3 | 0 | yes | no |
| `max` | Max | m | dog, Labrador | preto / — / plain | 0.56 | `santa-cruz` | sit | 3 | 0 | yes | no |
| `trovao` | Trovão | m | dog, Barbado da Terceira | cinzento / — / plain | 0.52 | `coimbras` | lie | 2 | 0 | yes | no |

Summary: 10 cats (brown tabby, calico, black, white, grey tabby, tuxedo, ginger, colour-point, orange tabby, orange and white), 10 dogs (7 Portuguese breeds, the Azorean barbado included, plus a mixed rafeiro, a teckel and a labrador). `shy` is data only in Phase 6. Amble is allowed for the 12 `stand` or `sit` residents on the ground: Mimi, Farrusco, Nata, Bolacha, Tigre, Mel, Piloto, Estrela, Pipoca, Faísca, Salsicha, Max. Lua is perched and never ambles.

## Files (the write allowlist)

| Path | Action | Content |
|---|---|---|
| `src/pets-core.js` | new | constants, tables, `hash01`, `makeRng`, `shapeOf`, `makePet`, `resetPet`, `step`, `glide`, `clampHome`, `shown`, `within` |
| `src/pets.js` | new | `petGeometry`, material and shaders, `createPets`, `force`, `candidates`, `headAt` |
| `src/pets-check.js` | new | `petsErrors` (node only; the browser never requests it) |
| `data/pets.json` | new | the schema and the 20 residents above (`at`, `yaw_deg`, `perch_m` from the evidence file) |
| `scripts/place-pets.mjs` | new (this spec's Rev. 2 commit) | the placement rules and search; writes the evidence JSON only |
| `src/main.js` | edit | `loadPetsDoc`, pets import after `dressingLoad`, `pets?.update(dt)` at `:2255`, `debug.play3` getter and `draw` sum, `petsDoc` option to `installMochila` |
| `src/mochila.js` | edit | `petsDoc` option, `SECTIONS`, `TITLES`, Amigos block |
| `src/locales/ui.js` | edit | `'Друзья': ['Amigos', 'Friends']` (tuple order pt, en, as the neighbouring rows) |
| `scripts/pets.test.mjs` | new | unit tests (Gates) |
| `scripts/mochila.test.mjs` | edit | `Друзья` in the `ui.js` rows test (`:562`) |
| `scripts/check-play3.mjs` | edit | `checkPets`, `'pets.json': checkPets` at `:136` |
| `scripts/check-hud.mjs` | edit | state `pets-scene`, `PLAY3_STATES` (`:474`), `PLAY3_CLOCK` (`:2593`), `gatePlay3Off` asserts, `MO_SECS` and `MO_HEAD` pets variant, `--expect-play3` at `p-day` |
| `vercel.json` | edit | `noindex` for `/data/pets.json` |
| `perf/budgets.json`, `scripts/check-walk.mjs`, `src/mochila.css`, `src/mochila-core.js`, `src/events.js` | no edit | limits unchanged; `--expect-play3` already reads `play3.draw`; no CSS; the model already reads `petsDoc.residents`; the event is generic |
| `assets/mochila/cat.webp`, `dog.webp`, `data/mochila.json` (`icon_v`) | owner step | art for the two silhouettes; `icon_v` raised in the same commit; the glyph shows until then |
| `docs/evidence/play-mobile-v3/phase-6-*` | new (`git add -f`) | evidence (`phase-6-placement.json` and `.txt` exist from Rev. 2) |
| `feature_list.json`, `claude-progress.md` | edit | the feature row and the state note |

Not touched: `src/people.js`, `src/walk.js`, `src/dressing.js`, `src/models/kit.js`, `src/crowd-models.js`, `src/learn*.js`, `src/mochila-core.js`, `src/mochila-store.js`, `src/mochila-rules.js`.

## Strings (pt-PT, en, ru; unreviewed)

| Where | pt | en | ru |
|---|---|---|---|
| `ui.js` row (Mochila section title) | Amigos | Friends | Друзья |
| Amigos count | `{have} de {total}` (existing row) | `{have} of {total}` | `{have} из {total}` |
| Amigos caption | "?" (a literal) | same | same |
| Amigos detail | `ui.empty` of `mochila.json` (existing) | same | same |
| `pets.json` `ui`, seven rows | the parent table "Pet lines", copied unchanged | same | same |
| Breed labels | Content | Content | Content |

Phase 6 shows the section title, the count, "?" and the existing empty line. The pet names and the labels appear on screen from Phase 7. `check:pt` runs over `pets.json` (the labels and the seven rows). The pt-PT reviewer signs `pets.json` at ship-text.

## Gates

Order: units, check, verify, scene state, budgets, screenshots. Each "done" carries the command and its output in `docs/evidence/play-mobile-v3/phase-6-*.txt`.

1. **Units.** `npm test`. `scripts/pets.test.mjs` runs:
   - (a) `petGeometry()` has 12 parts, 432 vertices, 144 triangles; `PARTS` has 12 rows.
   - (b) `shapeOf` gives `k × (L + 0.25) = h` for all 11 breeds, within 1e-9.
   - (c) `petsErrors`: each of E1 to E10 with one failing fixture, and the real data passing. E9 in three modes: `glossaryIds` null (one notice, no error); `glossaryTotal` 22 with ids missing (one notice naming them); `glossaryTotal` 117 with one id missing (an error). `residentErrors` fails the five negative cases of Placement (in a building, under the tree, by a person, outside the walk area, a perched pet with no bench) with P1, P5, P3, P8 and P9, P10. `data/pets.json` `at`, `yaw_deg`, `perch_m` equal the evidence file for all 20.
   - (d) `shown`: cap 8 and 16, nearest first, nothing beyond 60 m for a new pet, a kept pet stays to 66 m, a pet at 63 m does not flicker over 100 random steps, a closer pet replaces the farthest only by `PET_SWAP_M`.
   - (e) `step`: `rest` to `amble` after the timer with a free target; no amble with `env.quiet`; none with the walker inside 10 m; none for `lie`, `loaf` or `perch_m > 0`; `notice` inside 6 m and release beyond 8 m; `env.quiet` turning true ends an active notice and an active amble; `env.reduced` keeps `rest`; three failed targets set `t` to 8 s; two runs with the same seed give the same targets.
   - (f) `glide`: stays inside the circle for 10 000 random steps; `clampHome` returns the edge for an outside point; a pet that arrives goes to `rest`; the walk weight falls from 1 to 0 in 0.4 s or less; `gait` stays in 0 to 2π; the pose index eases at `POSE_RATE`; `resetPet` returns the home centre and the authored pose.
   - (g) `POSE`, `EARS`, `TAILS` rows are finite; the four idle terms at `t` and `t + PET_PERIOD` agree within 1e-9; the parent's constants equal the parent table; `hash01` equals the one of `mochila-rules.js`; `RULES.PERSON_M` equals `PERSON_M` of `festas-core.js`.
   - (h) `force`: unknown id false; each key sets its override; `null` clears it; an override survives `resetPet`; `rest` is one-shot.
   - (i) Source tests: `pets-core.js` imports neither `three`, `mochila-rules.js` nor a storage object; neither `pets.js` nor `pets-core.js` contains `setItem`, `localStorage` or `.update(` (read only).
2. **Data check.** `node scripts/check-play3.mjs --strict` prints `pets.json: 20 residents, 11 breeds`, the line `note: pets words: 17 of 17 ids missing in data/learn.json (Phase 5 is not merged)` while Phase 5 is not merged, and exits 0. `node scripts/place-pets.mjs --check` prints `ok  20 residents pass P1-P10`. `node scripts/place-pets.mjs` then `git diff --exit-code docs/evidence/play-mobile-v3/phase-6-placement.json` prints nothing (the rerun is stable).
3. **Verify.** `npm run verify` passes.
4. **Scene state.** `node scripts/check-hud.mjs --base http://localhost:5471/ --states pets-scene --langs en` at the four gate sizes, clock 2026-05-13 day, query `play3=1&hud=2&festas=1&learn=1&unreviewed=1`. Steps:
   1. At the walk start `play3.pets.state.shown >= 2`; `play3.pets.state.draw` equals `{ calls: 1, tris: 144 × shown }`; the mesh `pets` has `castShadow` false; `play3.pets.state.quiet === false`; no console error.
   2. `cap` is 8 on the phone profile and 16 on desktop.
   3. A tour over the 13 zones of the zone table: for each, `walk.teleport(x, z)` to the tour resident's point (scene units, `at` through `project`), wait for lanes, then for each resident within 60 m: `walk.free(x, z)` true and `standAt(x, z).roofed === false`, except Lua, which instead asserts `|y − standAt.y − 0.40 × S| < 0.01`; for every other resident `|pet.y − standAt.y| < 0.01`. A failing resident goes back through the script (Placement, "What the script cannot see").
   4. A second clock, 2026-12-10 `night` (Natal on): the same tour at Praça da República and Avenida, and every resident passes the clearance test against `dressing.placement()` (distance ≥ extent + 1.5 m, edge of the circle).
   5. An amble run: for Pipoca and Faísca, with the walker teleported 15 m away, `force(id, { rest: 0 })`; within 2 s the state is `amble`; sample the pet every 0.25 s until the state returns to `rest`: every sample is `walk.free` and within `home_m` of its home centre.
   6. The pose sheet through `force`: `stand`, `sit`, `lie`, `loaf` for one cat and one dog (screenshots), and one `force(id, { walk: 1 })` frame.
   7. The Amigos section (`play3=1` includes `mochila`): 20 tiles (`.mo-slot` in `[data-sec="friends"]`), each unmet (`.is-empty`) with the caption "?", the count `0 of 20` in en, `0 de 20` in pt and `0 из 20` in ru, at the four sizes, no overflow; the section order is `books, souvenirs, finds, stamps, postcards, friends, words, badges`. With `play3=mochila` alone (the Phase 3 state) the order has no `friends`.
   8. The `play3-off` asserts of Gate 5.
5. **`play3-off`.** With no flag or `play3=dress`: no request for `pets.json`, no object named `pets` in the scene, no `friends` section in the Mochila DOM, and `window.__braga.play3?.pets` is null or undefined (assert `== null`).
6. **Budgets, exact.** `play3.pets.state.draw` is at most `{ calls: 1, tris: 1 152 }` on `lite` and `{ calls: 1, tris: 2 304 }` else (parent Caps: 1 200 and 2 400).
7. **Budgets, absolute, and relative.** `node scripts/check-walk.mjs --budget only --query 'play3=1&hud=2&festas=1&learn=1&unreviewed=1' --expect-play3 --date <d> --time <t>` for `p-day` (`2026-05-13T12:00+01:00`, `day`; the first run with `--expect-play3` there: pets draw at the start, so `play3.draw.calls > 0`), and for `p-natal` (`2026-12-10T18:30+00:00`, `night`); with `--site praca-republica` and `--site avenida-central` at `p-natal`. Each run has a reference run (same options, no `--query`). The limits stay `perf/budgets.json`: phone 191 calls and 1 590 000 triangles; desktop 329 and 3 360 000.
   - Baseline on 2026-12-01 (`docs/evidence/play-mobile-v3/phase-3-walk-p-day-ref.txt` and `-play3.txt`): `p-day` phone 167 calls (reference) and 169 (with `play3`), 1.49 M triangles (limit 1.59 M); desktop 282 and 284 calls, 3.03 M. `p-natal` phone 166 and 168 calls, desktop 260 and 264.
   - **Relative rule, the main one.** The pets run minus its reference run, in the same session, is exactly `+1` call and `+144 × pets.state.shown` triangles (read `shown` in the same run), plus whatever the earlier parts already added. A drift of the baseline cannot hide a pets cost.
   - **Re-measure trigger.** Before the build starts, and again before ship, run the reference runs. If a phase between now and then merged (Phases 2 to 5 may), or `perf/budgets.json` `walk` changed, the baseline in this text is stale: record the new one in the evidence. If the phone reference leaves fewer than 3 calls of headroom under 191, stop and report: that is a finding, and the part does not ship until the scene fixes its count (parent Gates).
   - Expected: `p-day` phone about 170 calls; at `p-natal` the dressing rows add about 2 more, so about 172.
   - **Frame cost.** The budget file counts calls and triangles, not time, and headless GL cannot show GPU time. Two CPU numbers are measured in the page and recorded: `pets.state.cpuMs` over 300 frames at the walk start must stay at most 0.5 ms on both profiles (about five times the expected cost; a tripwire set before any measurement; the build records the real value and may tighten it); `pets.state.compileMs` is recorded, and above 400 ms the build tries `renderer.compileAsync` before ship (R1).
   - The SJ and Enterro pairs run when Phases 8 and 10 exist.
8. **Bytes.** `npm run build`, then `gzip -9 -c <file> | wc -c` for each file of `dist/static` that the page requests with `play3=pets` and not with `play3=dress` (A-P16). The baseline is the same measure on the commit before the build starts, recorded in `docs/evidence/play-mobile-v3/phase-6-bytes-before.txt`. `pets` chunk (`pets.js` and `pets-core.js`) at most 7 000 B. Amigos code at most 800 B inside the `mochila` ceiling X of the Phase 3 spec (measure first; cut list: R9). Main entry at most +1 000 B for this phase.
9. **Screenshots, read by the agent.** Playwright at the four sizes and day and night: Tareco at the start; Pantufa (lie); Lua on her bench (the bench under the cat, no box floating); three breeds (Estrela, Fiel, Pipoca) at 3 m; the pose sheet from step 6 (4 poses × cat and dog); the Amigos grid. The agent reads each file and records in the evidence what it saw (pose, coat, legs on the ground, no box floating, shading of a lying pet).
10. **Existing gates unchanged.** The default `check-walk` run (no flags) still passes; `check-hud` default states and the Phase 3 `mochila` states pass; `check:social` passes (pets are not in the figure pool).

## Risks

| Id | Sev | Lik | Risk | Mitigation |
|---|---|---|---|---|
| R1 | M | M | The first shader compile stalls the first frame a pet is in view. | `compile` at walk load with the mesh shown once (Wiring). `state.compileMs` is recorded; above 400 ms the build tries `compileAsync` (Gate 7). |
| R2 | M | M | A pose looks wrong (floating legs, a head inside the body, a lying pet lit as if standing). | `POSE` is a table; the pose sheet screenshots (Gates 4 and 9) are read before done; tuning changes the `POSE` rows only. |
| R3 | M | L | A later data change puts a pet inside a prop or on a road. | E6 to E8 in `check-play3` (in `verify`), whole-circle; the tour in `pets-scene`; the fix is a data-only commit through the script. |
| R5 | L | L | Phone calls: 191 limit. | Pets add 1 call (baseline 167–169); Gate 7 judges the absolute and the relative limit. |
| R6 | M | L | A pet stands under a roof (arch, arcade) and its `y` is wrong. | The Arco outline and passages are solid for the script; the `roofed` test on every `at` in Gate 4; the circle is at most 5 m for the ambling pets. |
| R7 | M | H | The walker overlaps a pet (no collision, P6-D5). | Accepted for Phase 6. Phase 7's stroke stands the walker at 1.8 m; if the owner dislikes it at ship-look, one 0.3 m blocker per pet is the fix (a decision for Phase 7). |
| R9 | M | M | The Mochila chunk ceiling X is exceeded by Amigos. | About 300 B expected against 800 B; cut list: the `aria-label` variant. The Phase 3 measure-first rule decides. |
| R10 | M | M | Phase 5 is not merged, so the glossary ids of E9 do not exist. | E9 is one notice naming the missing ids until `glossaryTotal >= 117`, then an error. `check-play3` exits 0 under `--strict` with a notice. Phase 6 may merge before Phase 5. Phase 6 reads no Phase 5 code; no stub ids. |
| R11 | M | L | A public body reads an animal as a claim about a real animal or breed. | `fiction: true` in the data; no fact sentence; breed labels name breeds only; `sources` is empty on purpose. |
| R12 | L | M | `force` ships in production. | Counted in the 7 000 B; it only moves pet state and writes nothing; reachable only through `__braga.play3.pets`, which needs a `play3` flag. |
| R13 | M | M | 60 new unreviewed pt strings delay ship-text (parent R9). | Phase 6 shows one new string (`Amigos`). The rest wait for the reviewer. |
| R14 | L | M | A pet's circle holds a lamp, café table or square bench that `streetscape.js` places at run time and the script cannot see. | The ground check of Gate 4 (`walk.free` at every resident point); a pet that walks through a lamp is cosmetic; the fix is a data-only commit through the script. |
| R15 | L | M | Five residents moved from the owner's named places (Bom Jesus, Sameiro, Parque da Ponte). | P6-D14 gives the reason. The names and breeds stay. A later phase may add a far-zone pack with its own lanes. |

## Pointers for the parent

One line each, to add to "Pointers from the phase specs" when this file is accepted.

- P6-P1: `step(pet, walker, dt, rnd, env)` has a fifth argument `env = { free, quiet, reduced }`; `glide(pet, dt, reduced)` runs every frame; `shown(pets, walker, cap, current)` has a hide radius `HIDE_M` 66 m.
- P6-P2: `createPets` takes `{ scene, project, walk, doc, lite, reducedMotion, quietNear, compile }` and returns `{ update, candidates, headAt, force, state, dispose }`.
- P6-P3: `data/pets.json` residents add `zone` (an id), `yaw_deg`, `seed`; the file adds `palette`, `fiction`; `shape` has `fur`, and `shape.ears` and `shape.tail` are enums that index `EARS` and `TAILS`.
- P6-P4: the quiet rule of Phase 6 is "no notice and no amble"; hearts and purr are Phase 7.
- P6-P5: `faisca` and `pipoca` change coats (P6-D1).
- P6-P6: Amigos ships in Phase 6 with all tiles unmet; it needs `play3=mochila,pets`; the Mochila takes a `petsDoc` option.
- P6-P7: the instance scale is `k = 4 h (1 − leg)` and the matrix carries `S` (not baked in the geometry).
- P6-P8: scope beyond the parent's Phase 6 entry: the `amble` state, `glide`, the walk cycle, `force`, and Amigos (moved from Phase 3). The parent `createPets` options `hud`, `store`, `learn`, `isVisit`, `wallNow`, `getFx`, `getAudio`, `ui`, `onEvent` move to Phase 7.
- P6-P9: the Phases table row 6 reads "1; 5 for E9 only": E9 is a notice until Phase 5 merges, then an error. `quietNear(x, z)` takes scene units; `dressing.quietNear` (Phase 7) must too.
- P6-P10: `FIND_M` (6 m) and `PET_GAP_M` (4 m) live in `scripts/place-pets.mjs` (`RULES`), not in `pets-core.js`; the placement rules P1 to P10 replace the centre-point rules of the parent. Residents' `at` values are written by `node scripts/place-pets.mjs`. Five pets change place (P6-D14); `perch_m` is 0 except Lua's 0.40 (P6-D15); the parent's "sit on a sill", "on a bench", "on a step" poses for Mimi, Nata, Tareco, Riscas and Mel are dropped.
