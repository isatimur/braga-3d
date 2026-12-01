# Play v3 Phase 6: round 1 resolution (Rev. 1 to Rev. 2)

Target: `docs/specs/play-mobile-v3-phase-6.md`. Findings: `docs/egm-review/play-mobile-v3-phase-6-round1.md` (2 Blockers, 25 Majors, 12 Nits). Each finding was checked against the code on main and the data in this worktree. FIX means the spec changed. CONTEST means the finding does not hold, with evidence.

Result: 2 of 2 Blockers fixed. 25 of 25 Majors hold and are fixed (two with part of the finding contested). Of 12 Nits, 10 are fixed, 1 is fixed in part, 1 is contested. Nothing is left open in the spec. Two things need a person: the five moved pets (owner, P6-D14) and the first browser run of Gate 4 (the script is a geometry proxy for `walk.free`).

## What the placement script found

`scripts/place-pets.mjs` (new) places the 20 residents by checking the whole home circle, exactly, against 15 086 solid outlines (buildings, landmark outlines, walls, structures, water, passages, OSM trees, lamps, bollards, benches), 4 368 carriageway segments at drawn width, 14 solid props, 10 finds, 8 mission people and the other pets. Output: `docs/evidence/play-mobile-v3/phase-6-placement.json` and `.txt`.

- 20 of 20 placed. The recheck of the finished set has 0 errors. A rerun leaves the evidence file unchanged.
- Least clearances: solid outline 0.5 m, carriageway 1.3 m, mission person 15.8 m, find 9.6 m, prop 3.5 m, nearest pet 9.5 m, walk start 3.1 m.
- The Rev. 1 seeds were not all valid. Five anchors lie outside the walk area: Bom Jesus 4 202 m, Sameiro 4 868 m and Parque da Ponte 1 120 m from `ms_centre`, against the lane radius of 1 000 m on the phone (`streetscape.js:613`). Mel, Max, Trovão, Tigre and Faísca moved into the old town (Campo da Vinha, Torre de Menagem, Santa Cruz, Coimbras, Praça do Município).
- Perched cats: the data has no OSM bench within 120 m of Mimi or Nata and no wall of 0.7 to 1.5 m near Rua Dom Diogo de Sousa. Mimi and Nata sit on the ground. Lua sits on `benches[10]` (seat 0.40 m, not 0.45 m).
- Mimi moved 25 m from her seed and Salsicha 18 m, to clear buildings and furniture. No seed failed in the end.

## Blockers

| Id | Verdict | Resolution |
|---|---|---|
| implementation_readiness-1-1 | FIX | The script, the rules P1 to P10, the search (candidates, cost, tie-break), the projection, the world files and the yaw rule are in Placement. The 20 final `at`, `yaw_deg`, `perch_m` and the clearances are in two tables. The old "17 m, 9 m, 16 m" sentence is gone. Evidence committed. |
| implementation_readiness-1-2 | FIX | E9 is a notice while `glossaryIds` is null or `glossaryTotal < 117`, then an error. Verified: `data/learn.json` has 22 glossary entries and none of the 17 ids; `check-play3.mjs:132`–`:160` has the notice class. R10, the header, Gates 1 to 3 and pointer P6-P9 (Phases row "1; 5 for E9 only") agree. Gate 1 has fixtures for the three modes. |

## Majors

| Id | Verdict | Resolution |
|---|---|---|
| design_critic-1-1 (ctx sources) | FIX | `ctx` has five fields, each with source and unit (Data › `petsErrors`). Roads, bbox, start are inside `loadWorld` of the script, not `ctx`. A null `glossaryIds` is the notice case. |
| design_critic-1-2 (circle, not centre) | FIX | Rules P1 to P10 test the whole circle, exactly (distance minus radius). A circle is convex, so an amble chord needs no leg test; the exact test also cannot miss a thin wall between sample points (my first version sampled 25 points, and I replaced it). Gate 1(e,f) and Gate 4 step 5 run ambles and assert `walk.free` and containment. |
| design_critic-1-3 (floating perched cats) | FIX | Only Lua perches, on a real OSM bench, rule P10. Mimi and Nata are on the ground (P6-D15). Screenshot and `y` assertion in Gates 4 and 9. |
| design_critic-1-4 (gait, freeze, hysteresis) | FIX | `gait`, `y`, `seen`, `force` join the pet. `HIDE_M` 66 m, `PET_SWAP_M` 8 m, `resetPet` on leaving, no fade (3 px at 60 m). Gate 1(d,f). |
| design_critic-1-5 (far zones) | FIX | Verified by distance. P6-D14, rule P8 (900 m), goal G8, five pets moved. |
| design_critic-1-6 (alternatives) | FIX | New section "Alternatives weighed": GLB, crowd pool, sprites, CPU pose, baked pose, hand literals, run-time snap, unbounded time, amble cut. Each has a number or a code reference. |
| design_critic-1-7 (placement evidence) | FIX | Same as implementation_readiness-1-1. |
| design_critic-1-8 (baseline, frame time, `uPetTime`) | FIX | Gate 7: the baseline is cited from `phase-3-walk-p-day-*.txt` (phone 167 and 169 calls), a relative rule (+1 call, +144 × shown), a re-measure trigger, a stop rule under 3 calls of headroom. Frame cost: `cpuMs` at most 0.5 ms and `compileMs` recorded (stated as a tripwire set before measurement; headless cannot show GPU time). `uPetTime` wraps at 20π: every rate (0.7, 1.3, 2.4, 16) times 20π is a whole number of turns. Unit test in Gate 1(g). |
| implementation_readiness-1-3 (word columns) | FIX | Breed table has `word.m` / `word.f` from the parent's Pets table. The nine coat words are listed. All 17 ids are in the parent's `animais` category, so Phase 5 owns them. |
| implementation_readiness-1-4 (collar, shy, perch) | FIX | Columns `Collar`, `Shy`, `perch_m` in the resident table. Dogs have a collar, no cat does (E5). |
| implementation_readiness-1-5 (`mid-DDS`) | FIX | Mimi's seed is `arco-porta-nova` +91, +14: one real anchor. E10 reads `seed.anchor` against `ctx.anchors`. `zone` is now an id and `seed.anchor` the anchor. |
| implementation_readiness-1-6 (`ctx`) | FIX | Same as design_critic-1-1. `lat0` is 41.5503. |
| implementation_readiness-1-7 (getter vs object) | FIX | The finding holds: `mochilaModel` reads `petsDoc.residents` (`mochila-core.js:95`). The option is `petsDoc`, an object or null. `main.js` `loadPetsDoc` is the one loader; a slow or failed load gives null and no section. |
| implementation_readiness-1-8 (missing image, strings) | FIX, premise contested | Rev. 1 invented a CSS-mask tile with a "disc" fallback. The code already has `slot()` and `icon()` with an `img` `error` handler that falls back to a glyph (`mochila.js:47`). Amigos now reuses both. "0 / 20" is the existing `{have} из {total}` row; "?" is a literal; "Nível n" belongs to Phase 7 with the met look, stated as untested in Phase 6. |
| implementation_readiness-1-9 (`force`) | FIX | Typed patch, precedence (overrides replace `step` and `glide` targets, easing stays), lifetime (until `force(id, null)`), `rest` as a one-shot. Gate 1(h). |
| implementation_readiness-1-10 (`rnd`, `env`, slot, notice pose, naming, 0.5 s) | FIX | `rnd` is a per-pet seeded LCG; `env` is built per pet per tick with units; the quiet point is `(x × S, z × S)`; hidden pets reset; the slot is the list position and only the `iShape` / `iLook` / colour rows depend on it; the notice pose is the authored pose; the field is `perch_m` everywhere; the CUJ says 0.4 s (rate 3 per second gives 1/3 s). |
| implementation_readiness-1-11 (Gate 7 files) | FIX in part, CONTEST in part | Contested: `check-walk.mjs` needs no edit. `--expect-play3` exists (`:86`–`:88`) and reads `window.__braga.play3.draw` (`:576`–`:596`); the pair rows `p-day` and `p-natal` are the parent's Gates table (`play-mobile-v3.md:959`–`:960`), run as flags. Fixed: the `draw` getter is written out with null handling, and the Contracts table names these anchors. |
| implementation_readiness-1-12 (zone key, unit) | FIX | `zone` is an id; the zone table maps 13 ids to residents and a tour resident. Gate 4 states scene units and `perch_m × S` with a 0.01 tolerance. |
| codebase_details-1-1 (`undefined` vs null) | FIX | Verified: `debug.play3` exists whenever `play3.size > 0`; the getter returns the module variable (null). CUJ P6-7 and Gate 5 say "null or undefined" and assert `== null`. |
| codebase_details-1-2 (Mochila install) | FIX | Verified: `petsDoc: null` at `mochila.js:273`, no option on `installMochila`, `MOCHILA` needs `play3.has('mochila')` (`main.js:152`). The four changes (option, `SECTIONS`, `TITLES`, render block) are listed, with the `play3=mochila,pets` limit. `events.js` and `events.test.mjs` need no edit: the schema comment already says "the section id it scrolled to". |
| codebase_details-1-3 (Phase 3 gate) | FIX, scope narrowed | The Phase 3 states run `play3=mochila` (`check-hud.mjs:487`–`:489`), so "no `friends`" stays true there. `MO_SECS` (`:1850`) and `MO_HEAD` get a pets variant for `pets` or `play3=1`; Gate 4 step 7 checks both orders. |
| codebase_details-1-4 (`quietNear`) | FIX | Verified: no caller, `dressing.quietNear` absent. Phase 6 is the first caller and sets scene units (pointer P6-P9). `state.quiet` and Gate 4 step 1 prove the wiring answers false after the dressing loads. Only the stub tests a true answer, stated. |
| codebase_details-1-5 (E9 fails today) | FIX | Same as implementation_readiness-1-2. No Phase 6 runtime path reads `breed.word`, stated. |
| codebase_details-1-6 (Content self-contained) | FIX | Same as implementation_readiness-1-3. |
| codebase_details-1-7 (scope beyond parent) | FIX | I kept `amble`, `glide`, the walk cycle and `force`: cutting them would move untested code to Phase 7 (alternatives table). Pointer P6-P8 records the scope and defers the parent options `hud`, `store`, `learn`, `isVisit`, `wallNow`, `getFx`, `getAudio`, `ui` and `onEvent` to Phase 7. `createPets` now takes eight options. |

## Nits

| Id | Verdict | Resolution |
|---|---|---|
| design_critic-1-9 (notice when quiet turns true) | FIX | P6-D6 and `step`: the notice ends and the pet turns back; Gate 1(e). The stub-only coverage is stated. |
| design_critic-1-10 (normals, `force` gate) | FIX in part, CONTEST in part | The shading limit is recorded (vertex shader, R2, Gate 9). Contested: `force` is already reachable only through `window.__braga.play3.pets`, which needs a `play3` flag; no extra gate (P6-D12, R12). |
| design_critic-1-11 (header, ids, user value) | FIX | The header names the Phase 5 condition; every finding id has its meaning; a "Why" paragraph is in Overview. |
| design_critic-1-12 (`ui.js` order, ceiling) | CONTEST, one addition | Verified: the rows are `[pt, en]` (`ui.js:29`–`:30`), so `['Amigos', 'Friends']` is right. Added: Amigos is about 300 B (one block, no CSS), with a measure-first cut list. |
| implementation_readiness-1-13 (`headAt`, unused exports) | FIX | `headAt` is in the return shape with its formula. `nearest` is dropped (`within` serves `candidates`). The parent's constants are kept and justified (Phase 7 imports them; a test pins them). |
| implementation_readiness-1-14 (`POSE` tuning, baselines) | FIX | Only the `POSE` rows may change, with before and after in the evidence. Gate 8 names its baseline file (`phase-6-bytes-before.txt`). |
| implementation_readiness-1-15 (south `dz`, Riscas and Fiel) | FIX | "A negative `dz` is north" is in the Data text. Riscas (24 m north of the Sé point) and Fiel (26 m west) are in the evidence table. |
| codebase_details-1-8 (`makePool` range) | FIX | `:349`–`:365`. |
| codebase_details-1-9 (units) | FIX | Wiring › Units: `pets.js` converts at its edge; `walk.free`, `standAt`, `quietNear` and the Gate 4 `y` test use scene units. |
| codebase_details-1-10 (`hash01` import) | FIX | `pets-core.js` keeps a copy; the original would pull `festas-core.js` and `mochila-core.js` into the chunk. A test pins equal output; the no-storage source test now names `mochila-rules.js`. |
| codebase_details-1-11 (E10 wording) | FIX | E10 reads `seed.anchor`. |
| codebase_details-1-12 (`check-play3` imports) | FIX | Named: `petsErrors` from `src/pets-check.js` (node only, so the chunk stays small), `loadWorld` and `residentErrors` from `scripts/place-pets.mjs`; `lat0` 41.5503; the `roads.json` read and its cost (about 1 s). |

## Changes beyond the findings

- `petsErrors` moved out of `pets-core.js` into the node-only `src/pets-check.js` (P6-D16): it was shipping about 1 kB of rules to players.
- `FIND_M` and `PET_GAP_M` moved to the script (pointer P6-P10), because the placement rules own them.
- The CUJs were corrected where the data changed: Tareco "on a step" became "at the side of the street"; Mimi no longer sits on a sill; CUJ P6-6 needs `play3=mochila,pets`.
- Rev. 1 R4 (Sé cloister) and R8 (far zones, tour) are gone; the data now has no cloister seed and no far zone. R14 and R15 are new.

## Noticed, not touched

- `src/main.js:161` `quietNear` has no caller and carries an `eslint-disable`. Phase 6 becomes its first caller.
- The script cannot see `partSolids` of landmarks, raised buildings or the furniture that `streetscape.js` makes at run time. Gate 4 covers them in a browser; that run has not happened.
- `docs/specs/play-mobile-v3-phase-4.md` has uncommitted edits from another agent in this worktree. I did not touch it.
- `data/pets.json` does not exist yet. The builder writes it from the evidence file; Gate 1(c) pins the two.

## Unresolved

- The five moved pets change content the parent names (P6-D14, R15). I took the default because the owner said "don't ask". A person should confirm before ship-look.
- The frame-cost bound (0.5 ms) and the compile bound (400 ms) were set before any measurement. The build records the real values.
- The baseline of 167 to 169 phone calls is from `phase-3-walk-*` evidence of 2026-11-30 and 2026-12-01. Gate 7 re-measures it.
