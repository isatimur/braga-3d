# Resolution: play-mobile-v3, round 4

**Target:** `docs/specs/play-mobile-v3.md`, Rev. 4 → Rev. 5.
**Report:** `docs/egm-review/play-mobile-v3-round4.md` (0 Blockers, 22 open Majors, 22 open Nits; 3 Majors and 3 Nits settled).
**Rule used:** each finding was checked against the code and data on `spec/play-v3` (= main `86efe4d`), then fixed in the spec, contested with evidence, or deferred to the review of the phase it belongs to. The owner said "don't ask, take defaults" and "use all resources"; every default is taken and written down.
**Strategy of this round:** converge. Phases 0–1 are the contract and are fixed concretely. Phases 2–11 are a plan: each gets its own short spec and its own EGM review before it is built (Detailed Implementation › Per-phase review rule), and the round 4 findings on those phases are inputs to those reviews.

## Counts

| Severity | Total | FIXED | CONTESTED | DEFERRED to a phase review |
|---|---|---|---|---|
| Blocker | 0 | 0 | 0 | 0 |
| Major (open) | 22 | 19 | 0 | 3 |
| Nit (open) | 22 | 18 | 1 | 3 |
| **All** | **44** | **37** | **1** | **6** |

The 3 settled Majors (structural-4-1, design_critic-4-7, implementation_readiness-4-10) and the 3 settled Nits (structural-4-12, design_critic-4-13, -4-14) get no action. Two sub-parts of fixed Majors are contested (design_critic-4-4: a 1a/1b split of Phase 1; design_critic-4-6: a second Look path); they are named in the table.

## Phase 0–1 changes (Rev. 4 → Rev. 5)

The same list sits in the spec, Appendix B. Appendix A is the full audit checklist in its Rev. 5 state.

1. **Appendices.** The Phase 0–1 audit checklist (36 checks) and the changes by revision (Rev. 2→3, 3→4, 4→5) are now in the spec. The contract no longer depends on git-ignored resolution files. The local-only `calendar.md` and `walk-budget.md` supply nothing to the spec (stated in the Status paragraph). (design_critic-4-2, structural-4-13)
2. **`walk.addBlocker`** moves from a 2 000-character table cell to its own subsection with units (`M`, scene units), the eight steps, the survival of blockers over a `readStreet()` rebuild and the scooter ride. The Natal table cells with long notes point to a notes list (A1, M1, S1). (structural-4-3, implementation_readiness-4-11, -4-12)
3. **`PLAY3_CLOCK`** is a table: step → ISO instant → `time=` → scene date and hour. (implementation_readiness-4-7)
4. **Kit builders.** A per-kind table gives the footprint, the model in metres, the `PALETTE` ids and the bulb layout (tree 240 bulbs on a helix of 10 turns, garland 16 on the sag, and so on). One wheel footprint: a 6 m circle (pads at ±5 m, the farthest corner 5.75 m); the 25 m is the ring height (24.5 m), and the ring is 2.7 m or higher outside the circle. (implementation_readiness-4-1)
5. **Chunk limit.** Phase 1 has an estimate (about 8.4 kB) and a drop order of four cuts (the municipal site and cake; the Casa do Pai Natal; the carousel detail; the wheel cabins and spokes). The limit stays 9 000 B; if all four cuts fail, the phase stops and reports. (design_critic-4-4)
6. **Hero fallback.** A hero prop with no placement within ±60 m is waived for its site and listed in `hero_waivers`; Phase 1 passes and the other four sites ship. A hero prop missing with no entry fails the phase. (design_critic-4-4)
7. **Tick order, dispose, culling.** Leave, then rebuild first, then one new site; at most one build per tick. Dispose never touches `marks.material`. `computeBoundingSphere()` after each build, `frustumCulled` stays true, and a gate asserts the sphere (centre within 100 m of `siteAt`, radius under 150 m). (implementation_readiness-4-9)
8. **Ground gap.** The Placement rule states that all five sites lie on or outside `walk_districts[0]` (municipal on the north edge, souto about 33 m inside the fade, vinha about 70 m, republica about 240 m, avenida about 480 m from it). The gate records `gap` (`standAt`) and `hgap` (`heightAt`) for every solid prop at all five sites, and a value over the 0.6 m skirt moves the site like a failed placement. (codebase_details-4-3)
9. **Rua do Souto source.** `natal-braga` backs the festival and its dates, not lit streets. D29, the Sources row, the Set `natal` table and the Field rules say so. `sources_for_streets` needs a non-empty `quote` (`dressingErrors` rule 5 gains the check). Phase 0 searches the page again. The data row is unchanged. (design_critic-4-3)
10. **No `word` field on a prop.** Binding is by kind through `bind.decor`; `dressingErrors` rule 7 now rejects a `word` field; `ctx.glossaryIds` leaves the dressing check; an example `learn.json` entry is in Part `words`. (implementation_readiness-4-2)
11. **Flag parse.** `pets` and `sorte` add `dress` (D1). (design_critic-4-5)
12. **Smaller.** `walk.sites` schema; `SPEED` 1.4 m/s in the tree step with a 6 s fallback; wording of `check-walk.mjs:682-684`; the proportion screenshot of the tree (`TREE_H` is a look choice); `scripts/hud-core.test.mjs` and `scripts/check-calendar.mjs` named.

Not Phase 0–1: `play3-fx.js` and `getFx` move from Phase 7 to Phase 4; the Depends-on table is rebuilt; Risks gain Sev and Lik; Limits list; reasons for eight Decisions; the CUJ table; quiet rule fails closed.

## Deferred to per-phase reviews

| Phase | Findings |
|---|---|
| 2 | implementation_readiness-4-3 (souvenir rows, badges, `ui` strings; a draft rule is in Content) |
| 3 | structural-4-14 (one canonical `ui.js` table); implementation_readiness-4-3 (Mochila strings) |
| 5 | implementation_readiness-4-3 (95 glossary lines, 9 phrases); design_critic-4-9 (`pet` bind and the sex of the word; `cadela` reachability); the example entry of implementation_readiness-4-2 is checked here |
| 6 | implementation_readiness-4-4 (pet shader: part table, pose transforms, wag, `iLook`, `h` map) |
| 7 | implementation_readiness-4-4 (poses in play); design_critic-4-12 (`walk.onTap` hook point and a walk test) |
| 8 | implementation_readiness-4-5 (cortejo routes, `cortejoPose` stream); design_critic-4-11 (`pin()` in the production chunk; counted in the 14 000 B meanwhile) |
| 9 | implementation_readiness-4-6 (hash and seed are named now; the review checks the gates) |
| 10 | implementation_readiness-4-5 (the two procession routes); D15 and Open question 3 |

## Findings

### Majors

| ID | Result | Where / why |
|---|---|---|
| structural-4-2 | FIXED | D3, D5, D7, D15, D16, D17, D22 and D25 each have a reason for the rejected options (bracketed text in Decisions). D2 also cites `game.js:944` and `:936`. |
| structural-4-3 | FIXED | `walk.addBlocker` subsection; Natal table notes A1, M1, S1. The Words-by-category rows stay as table rows: they are data, not algorithm. |
| structural-4-4 | FIXED | `play3-fx.js`, `getFx` and the `play3Fx?.update` line move to Phase 4 (the Arco da Porta Nova burst in `postal`). Phase 7 loses them. The shared-modules text, chunk budget (fx ≤ 1 500 B), Phase 4 and Phase 7 file lists, and `play3-off` item 7 follow. |
| structural-4-5 | FIXED | Phase 9 lists 1, 3, 4, 5, 7, 8 with the reason for each (the reviewer named 1, 5, 7; 3, 4 and 8 are also direct uses). Phase 7 gains 4; Phase 8 lists 1, 4, 7. The sentence "every phase from 2 lists Phase 1" now holds. |
| structural-4-6 | FIXED | Risks have Sev and Lik columns (the Risk column is the failure mode). A Limits table names residents, sites, calls, figures, hammers, burst points, route length, chunk bytes and backpack slots, each with where it is checked. |
| design_critic-4-1 | FIXED (recorded, with fallback) | R13 and Open question 1 record the owner's words ("don't ask, take defaults", "use all resources") as the approval, state that it is a reading of general words and why D15 differs (a content rule on a religious subject), and give the fallback: park `feat/play3-dress` unmerged, nothing changes on `main` (`play3_default` stays absent). I cannot obtain an explicit yes in this run; the orchestrator should confirm the reading with the owner. |
| design_critic-4-2 | FIXED | Appendices A and B; Status and Review status rewritten; the local-only documents are stated to supply nothing. |
| design_critic-4-3 | FIXED | Narrowed (Delta 9): D29, Sources, Field rules, the table, Open question 7. Phase 0 searches natal.braga.pt for a lit-streets sentence. Rule 5: a source row needs a non-empty `quote`. |
| design_critic-4-4 | FIXED, 1a/1b split CONTESTED | Hero fallback, byte estimate and drop order (Delta 5, 6). The split is not made: "one phase, one commit" is the spec rule, and R13 gives a cheaper fallback (ship with `walk.addBlocker?.()` absent if only the blocker work is late). |
| design_critic-4-5 | FIXED | `pets` and `sorte` imply `dress`; both parts are created only after the dressing resolves and stay off if it fails; `quietNear` is true until the dressing exists (fail closed); `dressing.quietNear` arrives in Phase 7 (false while no quiet set) and gets the real rule in Phase 10. Option "make quiet a pure `setsAt` check" was not taken: the rule needs sites and routes, which the dressing holds. |
| design_critic-4-6 | FIXED, second Look path CONTESTED | A "Look on a phone" rule in HUD hooks: ranges make one step back enough; `PET_REST_S` = 8 s after a stroke and the 60 s carrier rest return the button to Look; Phase 7 and 9 gate states run a phone step. A `walk.onTap` Look path is not added: Look targets come from the cone, not the screen, and the path needs a new learn call. |
| implementation_readiness-4-1 | FIXED | Phase 1 kit builders table (Delta 4). |
| implementation_readiness-4-2 | FIXED (rule); example checked at Phase 5 | One path: by kind, `bind.decor`; no `word` field on props; `banca` is the kind of `natal` only. Example `learn.json` entry added. The `check-learn` proof is an input to the Phase 5 review. |
| implementation_readiness-4-3 | DEFERRED to Phase 2 and Phase 5 | A draft rule is in Content (null sentences, null notes without a source, literal `ru`, `reviewed: false`). The text itself is authored in the two phase specs. |
| implementation_readiness-4-4 | DEFERRED to Phase 6 (poses: Phase 7) | The shader table needs design choices that belong to the Phase 6 spec. |
| implementation_readiness-4-5 | DEFERRED to Phase 8 (the two processions: Phase 10) | Routes need evidence from the data; Phase 8 and 10 specs author them. |
| implementation_readiness-4-6 | FIXED | `hash01(i, seed)` is named with its body in Part `sorte` and `mochila-core`; `nightSeed` is an integer yyyymmdd of the scene's night day. The Phase 9 review checks the gates. |
| implementation_readiness-4-7 | FIXED | `PLAY3_CLOCK` table. |
| implementation_readiness-4-9 | FIXED | Tick order, dispose rules, culling (Delta 7). |
| codebase_details-4-1 | FIXED | Shell additions: a row that says `menu.add({ group, order })` and `menuModel` come from hud-one Phase 3 (`hud.js:536` takes no `group`; `caderneta.js:47` adds its item ungrouped). Dependencies table. |
| codebase_details-4-2 | FIXED | Dependencies: a table of the APIs with the phase that adds each (`syncWords`, `openBook`, `festasWords`, `mark` footer: hud-one Phase 5; `group`, `order`, `menuModel`: hud-one Phase 3; `summary`, `meet`, `addProvider`, `onLook`: v3 Phase 5; `buildModel`: v3 Phase 3). The Phases table gains a "Needs from other features" column. Verified: `learn.js:411` `api = { update, dispose }`, `openBook` on debug only. |
| codebase_details-4-3 | FIXED | Delta 8. Correction to the report: `walk_districts[0]` has `s` 41.5496 (the report says 41.4996); the five sites are still all on or outside the edge. |

### Nits

| ID | Result | Where / why |
|---|---|---|
| structural-4-7 | FIXED | Status paragraph holds no round tallies; Review status is the one block; the change log keeps the history. |
| structural-4-8 | CONTESTED | The Overview names the five parts that the Problem Statement and Goals use; moving it breaks no reading and gains nothing. |
| structural-4-9 | FIXED | One H2 "Goals and Non-Goals" with two H3. |
| structural-4-10 | FIXED | "Chunk budgets" moved from Architecture to Budgets; references renamed. |
| structural-4-11 | FIXED | `####` headings: Placement rule, Set `natal`, Set `sao-joao`, Set `semana-santa`. |
| structural-4-13 | FIXED | Explicit file names for the rounds; the local-only documents supply nothing; F7 links `hud-one-v1.md`; Appendix A and B hold the inputs. Spec ids stay unlinked except hud-one F7 (a link per mention would add noise). |
| structural-4-14 | DEFERRED to Phase 3 | The three `ui.js` row lists are reconciled where Phase 3 authors the Mochila strings. |
| structural-4-15 | FIXED | "CUJ, phase and gate state" table; the missing Natal visit step goes into the Phase 11 `play3-all` state. |
| design_critic-4-9 | DEFERRED to Phase 5 | |
| design_critic-4-10 | FIXED | `TREE_H` 18 m is a look choice (no source gives a height; the U list says so); one screenshot from the square's edge with the Arcada; one constant to change. |
| design_critic-4-11 | FIXED (counted); input to Phase 8 | `pin()` ships in the chunk and counts in the 14 000 B. |
| design_critic-4-12 | DEFERRED to Phase 7 | `walk.js` pointer code is read at that review. |
| implementation_readiness-4-11 | FIXED | Units paragraph of `walk.addBlocker`. |
| implementation_readiness-4-12 | FIXED | Blockers survive `readStreet()`; the ride uses the same collider. Test: a 150 m teleport away and back (the rebuild distance is confirmed in Phase 1, written in `phase-1.json`). |
| implementation_readiness-4-14 | FIXED | `debug.play3` is assigned inside `if (play3.size)`; never `{}`; Appendix A item 26. |
| implementation_readiness-4-16 | FIXED | `walk.sites` schema line. |
| implementation_readiness-4-17 | FIXED | `scripts/check-calendar.mjs` exists (verified) and runs after the Phase 11 heading edit. |
| implementation_readiness-4-19 | FIXED | D2 cites `game.js:936` (H) and `:944` (C), verified. |
| implementation_readiness-4-20 | FIXED | `SPEED` = 1.4 m/s (`walk.js:30`); 3 s is 4.2 m for 2.1 m needed; 6 s fallback. |
| codebase_details-4-4 | FIXED | Wording as in `check-walk.mjs:682-684`, verified. |
| codebase_details-4-5 | FIXED | `festa-stamp` (25, `festas.js:271`, key G shared with pick) is in the priority list. |
| codebase_details-4-6 | FIXED | `scripts/hud-core.test.mjs`. |

## Code evidence used

- `src/hud.js:536`: `add({ id, label, icon = null, modes = ['walk'], checked = null, onPress })`; no `group`, `order` or `kbd`. `src/learn.js:411`: `const api = { update, dispose }`; `openBook` at `:427` is on the debug object.
- `docs/specs/hud-one-v1.md`: Phase 3 adds `menu.add({ group, order })` and `menuModel` (lines 512–516); Phase 5 is "F7, F8 (footers)" and holds `syncWords`, `festasWords` and `openBook` (lines 1020–1075, 1936).
- `src/walk.js:27-32,53`: `M = 1 / METRES_PER_UNIT`, `SPEED = 1.4 * M`, `BODY = 0.3 * M`, `RIDE_BODY = 0.4 * M`. `walk.js:347-350`: the step-out is `freeNear(…, BODY, 4 * M, 0.1 * M)`. `src/geo.js:11-12`: `METRES_PER_UNIT = 4`, `S = 0.25`.
- `src/models/kit.js:14-55`: the `PALETTE` ids used in the kit table; `EMIT` weights `gold` 0.42, `window` 0.85, `glass` 0.12 (so windows use `glass` and bulbs set `emit: 1` themselves).
- `cities/braga.json` `walk_districts[0]`: s 41.5496, n 41.5511, w −8.4305, e −8.4258, `stepM` 2. `src/terrain.js:62-82`: the district grid line every `stepM`; `FADE` 10 units = 40 m.
- `scripts/check-walk.mjs:682-684`: `if (BUDGET !== 'off') await walkBudget();`, the summary line, `process.exit(…)`.
- `src/game.js:936` (`KeyH`), `:944` (`KeyC`); `src/festas.js:271` (`festa-stamp`, priority 25); `src/main.js:90` (`const debug = (window.__braga = …)`); `scripts/check-calendar.mjs`, `scripts/hud-core.test.mjs` exist.
- `data/learn.json` `glossary[0]`: `{ id, article, word, line: { pt, en, ru, reviewed }, note, bind, … }` (the shape of the example entry).

## Unresolved

Things only a run or the owner can settle:

- Whether the owner accepts the R13 reading ("don't ask, take defaults" and "use all resources" as the yes to a second concurrent feature). The fallback is written.
- The real gzip size of the Phase 1 chunk (the 8.4 kB figure is a guess), and whether the four cuts are enough.
- Whether `walk.standAt` outside the walk district equals `heightAt` of the 30 m facets, and whether any of the five sites exceeds the 0.6 m skirt (`gap`, `hgap` in Phase 1).
- The distance at which `walk.js` rebuilds the street layer (the 150 m teleport in the rebuild test is a guess that Phase 1 confirms).
- Whether natal.braga.pt holds a sentence about lit streets (Phase 0).
