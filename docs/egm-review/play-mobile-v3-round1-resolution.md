# Resolution: play-mobile-v3, round 1

**Target:** `docs/specs/play-mobile-v3.md`, draft 1 → Rev. 2.
**Report:** `docs/egm-review/play-mobile-v3-round1.md` (3 Blockers, 57 Majors, 57 Nits; the status table's `design_critic` Nit count is corrected there from 14 to 15, total 57).
**Rule used:** each finding was checked against the code on `spec/play-v3` (= main `86efe4d`), then fixed in the spec or contested with code evidence. The owner said "don't ask": every new product default is a Decision row (D26–D36) with its options.

## Counts

| Severity | Total | Fixed | Contested |
|---|---|---|---|
| 🔴 Blocker | 3 | 3 | 0 |
| 🟡 Major | 57 | 56 | 1 |
| 🟢 Nit | 57 | 55 | 2 |
| **All** | **117** | **114** | **3** |

## Scope cut in Rev. 2 (narrow over new mechanism)

- The level-3 dog follow (D33). Every pet stays in its home circle.
- The turning big wheel (D28). It stands still in the merged site mesh, so `dress` sites stay at 2 / 4 calls.
- The cascata and the São João Baptista figure (D22), and the `sao-joao/ponte` site (only a "no sources" Wikipedia page backed it).
- Received martelinho taps as sorte points (D30); hammers "in the hand" (D31, a body-fixed shoulder point); children and elderly carriers (D17).
- The permanent 60 m pet quiet rule (D25): one rule, 40 m from a drawn quiet cortejo.
- 34 glossary entries with no bind source, a shared anchor or a festas `pt` line (D36); 3 colour words added. 95 new, 117 total. Categories `transportes` and `casa` dropped.
- The "sunset" light rule (D26): one fixed 17:30–08:00 window, no sun table.
- `dress` text (D34): no toast, no card in `dress`; the Natal entry line moved to `play3-walk.js` (Phase 4, ship-text).

## Code evidence used

- Scene clock: `traffic-model.js` `PRESET_HOUR` and `update()` (`st.hour = live ? clock.hour : PRESET_HOUR[getPreset()]`), `life.js` api `model`, `streetscape.js` `clockOf()` and `crowdAt(clk.ymd, clk.hour)`, `live.js` `now()` (wall, `?now=` or visit).
- Probe: `perf/budgets.json` `walk.probe` (`date`, `hash` `time=day&live=0`, `start`), `frame-budget.mjs` `waitWalk` (`page.clock.setFixedTime(new Date(probe.date))`), `check-walk.mjs` (`--record` refusals, start check).
- Lights: `landmarks.js` (`totalEmissiveRadiance += min(vColor.rgb * vEmit * 0.5, …)`, no night gate); `models/kit.js` `emit` option; `wayside.js` (Kit, `aLid` −1, `marks.material`).
- Positions (`planeM`): Praça–Avenida landmark points 186 m; Congregados–Avenida point 80 m; new `natal/avenida` at [41.55156, −8.42000] puts the nearest prop 96 m from the Congregados; Campo da Vinha garden centroid (`footprints.json`, way 287120520) 29 m from the Pópulo; Rua do Souto node [41.550651, −8.425402] (`roads.json` ways 22745037 / 654254882); Praça do Município centroid [41.551108, −8.427766] (`streetscape.json` way 32198178); walk start to the tree 544 m.
- Keys: `scripts/hud-core.test.mjs` `KEYS_HUD`, `NON_HUD = ['V', 'M', 'W', 'A', 'S', 'D']`; `game.js` KeyH / KeyC inside the game handler.
- Contracts: `caderneta.js` `installCaderneta` returns `{ open, model: () => last, dispose }`; `learn.js` `api = { update, dispose }`; `learn-core.js` `errands[id].passes`; `festas-core.js` `VISIT_M`, `PERSON_M`, `SACRED_M`; `main.js` `let visit`, learn created in the missions chunk on `/play`; `events.js` seven keys; `verify.mjs` skips a step when any `needs` file is missing.

## design_critic

| ID | Sev | Result | Where / why |
|---|---|---|---|
| design_critic-1-1 | 🟡 | FIXED | Budgets › The probe options (`--date`, `--time`, `--site`) and gate 3 (hard, six triples at the Praça, the Avenida and the Sé, at night). Clocks: `sceneClock`. A walk-start pair that is over a limit with no play3 keeps a hard bound of `baseline × 1.05 + cap`: play3 cannot fix the crowd, and the bound still fails any play3 draw over its exact cap. |
| design_critic-1-2 | 🟡 | FIXED | D28: the wheel stands still inside the site mesh. Budgets table states the caps are worst case. |
| design_critic-1-3 | 🟡 | FIXED | D32: `roles` with `n` / `n_lite`, Σ ≤ 24 / 12; rule 10; `cortejoCount`; cortejo budget 7 100 / 14 100. |
| design_critic-1-4 | 🟡 | FIXED | D31 and Part `dress` › `cortejo.js`: body-fixed points; works for shader and rigged walkers. Alternatives row. |
| design_critic-1-5 | 🟡 | FIXED | D17, Part `sorte`: only kinds 0 and 3 carry. |
| design_critic-1-6 | 🟡 | FIXED | Part `words`: `addProvider(fn) -> off`; Flag and wiring and Part `words`: on `/` there is no learn. |
| design_critic-1-7 | 🟡 | FIXED | D8, Words by category: no glossary entry may equal a festas `pt` line; `o bolo-rei` cut; `check-learn` asserts it. Mochila keys are `m:`. |
| design_critic-1-8 | 🟡 | FIXED | D25 one rule (no action, hearts or purr within 40 m of a drawn quiet cortejo); Part `pets` › Quiet; HUD hooks row; CUJ 10; Phase 10. |
| design_critic-1-9 | 🟡 | FIXED | D33: follow cut; `clampHome`, `COME_STOP_M`. |
| design_critic-1-10 | 🟡 | FIXED | Part `dress` › Field rules › `when`: range form, `start`/`end` aliases, wrap semantics; `lights` for "from sunset" (D26); tests in Phase 1. |
| design_critic-1-11 | 🟡 | FIXED | Part `words`: one anchor, one word (`check-learn`); the second words cut (D36). |
| design_critic-1-12 | 🟡 | FIXED | Part `words` bind table (source and owner per key); words with no source cut; `o pilarete` marked desktop only; `a trela` cut. |
| design_critic-1-13 | 🟡 | FIXED | D24, Clocks: `isVisit()` gates every play3 write; `?now=` rule stated. |
| design_critic-1-14 | 🟡 | FIXED | D30: only given taps count; night day `nightYmd` (08:00 boundary). |
| design_critic-1-15 | 🟡 | FIXED | Sources: `wiki-sao-joao` is P in `dressing.json` and backs no claim; the Parque da Ponte site is cut; the rusga claim uses `sj-brochuras`. |
| design_critic-1-16 | 🟡 | CONTESTED | The fixture does not fail: `NON_HUD` in `scripts/hud-core.test.mjs` is `['V', 'M', 'W', 'A', 'S', 'D']` (walk mode), and `game.js` reads KeyH / KeyC only in its own mode, where no HUD action exists. The spec now states the per-mode scope (D2, Keys rows), and Phase 3 adds C, H, B to `KEYS_HUD`. |
| design_critic-1-N1 | 🟢 | FIXED | Part `mochila`: no learn contract change; `main.js` joins `mochila.words()` into hud-one's `festasWords`; `m:` prefix; fed-key `byCat` rule. |
| design_critic-1-N2 | 🟢 | FIXED | CUJ 7: about 250 m with the new site position; phone shows one site. |
| design_critic-1-N3 | 🟢 | FIXED | `sitesNear` hysteresis with `SWAP_M` and unit tests. |
| design_critic-1-N4 | 🟢 | FIXED | CUJ 4 "Cidade · 1/19"; `cat` on all 22 old entries (Part `words`). |
| design_critic-1-N5 | 🟢 | FIXED | `learn.summary().errands`; Souvenirs `galao` row. |
| design_critic-1-N6 | 🟢 | FIXED | Phase 7: strokes on three distinct days. |
| design_critic-1-N7 | 🟢 | FIXED | Sources: `sj-programa` row; `fogo-encerramento` cites it. |
| design_critic-1-N8 | 🟢 | FIXED | Coat enums; residents table as `base / second / pattern`; colour and pattern words are glossary entries. |
| design_critic-1-N9 | 🟢 | FIXED | Part `pets`: compile at walk load; R6. |
| design_critic-1-N10 | 🟢 | FIXED | Saves: "the save never leaves the device"; events via `emit`; Analytics subsection. |
| design_critic-1-N11 | 🟢 | FIXED | HUD hooks `sorte-off` row: added and removed on window change. |
| design_critic-1-N12 | 🟢 | FIXED | D34, HUD hooks: `dress` shows no text; the entry line is Phase 4. |
| design_critic-1-N13 | 🟢 | FIXED | Shell additions: `shirt` writes `instanceColor` and flags `needsUpdate`. |
| design_critic-1-N14 | 🟢 | FIXED | Shell additions and Part `sorte`: rest is per slot. |
| design_critic-1-N15 | 🟢 | FIXED | Alternatives Considered: reuse `dogGeometry()` / `dogMaterial()`, with the trade-off. |

## structural

| ID | Sev | Result | Where / why |
|---|---|---|---|
| structural-1-1 | 🔴 | FIXED | D33: follow cut; Part `pets` behaviour; `clampHome` test in Phase 6. |
| structural-1-2 | 🔴 | FIXED | Saves schema `sorte.years[year] = { total, best }`; `sorteTap` updates `best`; badge reads `best >= 15`; Phase 2 tests. |
| structural-1-3 | 🔴 | FIXED | D25 and Part `pets` › Quiet now ban the action too; CUJ 10 and Phase 10 agree. |
| structural-1-4 | 🟡 | FIXED | Rollout gates renamed ship-look and ship-text; foreign ids qualified ("hud-one G7"). |
| structural-1-5 | 🟡 | FIXED | Dependencies paragraph and Depends-on column agree; Phase 6 depends on 5. |
| structural-1-6 | 🟡 | FIXED | D34; the entry line is owned by `play3-walk.js` (Phase 4). |
| structural-1-7 | 🟡 | FIXED | D28 (see design_critic-1-2). |
| structural-1-8 | 🟡 | FIXED | D32 (see design_critic-1-3). |
| structural-1-9 | 🟡 | FIXED | `when` range form; a full date needs the prop's `year`; example shows `year`. |
| structural-1-10 | 🟡 | FIXED | `points` rows `campo-da-vinha`, `praca-municipal`, `rua-do-souto` with coordinates and OSM ids; `semana-santa/centro` split into two sites with one anchor each. |
| structural-1-11 | 🟡 | FIXED | `sj-programa` source row. |
| structural-1-12 | 🟡 | FIXED | Pets `ui` keys (liked, purr, wag, shy, closer, level, days); `friends` moved to `ui.js`; coat enums; glossary coat words. |
| structural-1-13 | 🟡 | FIXED | One number everywhere: 95 new, 117 total (G3, Words, Phase 5); bolo-rei out; Cidade 1/19. |
| structural-1-14 | 🟡 | FIXED | One warn rule (`usual_from` − 60 days); `--strict` only in Phase 11 and in a phase that edits the warned set. |
| structural-1-15 | 🟢 | FIXED | Headings: Problem Statement, Proposed Architecture, Alternatives Considered. |
| structural-1-16 | 🟢 | FIXED | Alternatives Considered now comes before Risks. |
| structural-1-17 | 🟢 | FIXED | Change log and Review status sections. |
| structural-1-18 | 🟢 | FIXED | Relative links to the related specs. |
| structural-1-19 | 🟢 | FIXED | `sj-brochuras` one URL (other years become rows in Phase 0); `wiki-sao-joao` URL; bold only on status P. |
| structural-1-20 | 🟢 | FIXED | HUD hooks: Mochila and Martelinhos in pt / en / ru. |
| structural-1-21 | 🟢 | FIXED | Pet lines and `ui.js` rows are tables. |
| structural-1-22 | 🟢 | FIXED | Part `dress` › Field rules list `sound`, `near_ok`, `hours_basis`, `year`, `roles`; the example is the real Phase 1 file. |
| structural-1-23 | 🟢 | FIXED | Open questions now cross-reference the Decision taken. |
| structural-1-24 | 🟢 | FIXED | `people.js` `ND` cited by symbol. |
| structural-1-25 | 🟢 | FIXED | Chunk budget: `play3-fx` + `play3-audio`, CSS. |
| structural-1-26 | 🟢 | FIXED | Analytics subsection. |
| structural-1-27 | 🟢 | FIXED | Phase 4 lists `main.js`; Phase 11 state `dress-map`; Phase 5 row names 5a / 5b. |
| structural-1-28 | 🟢 | FIXED | Flag and wiring: `debug` is `window.__braga`. |

## implementation_readiness

| ID | Sev | Result | Where / why |
|---|---|---|---|
| implementation_readiness-1-1 | 🟡 | FIXED | See structural-1-2. |
| implementation_readiness-1-2 | 🟡 | FIXED | Phase 6 depends on 5; `petsErrors` ctx names `glossaryIds`. |
| implementation_readiness-1-3 | 🟡 | FIXED | `main.js` wiring listed in Phases 1, 4, 6, 7, 9, 10 with the options. |
| implementation_readiness-1-4 | 🟡 | FIXED | Factory signatures: `createDressing`, `createCortejo` (with `heightAt`, `project`), `createPets`, `createMartelinho`, `createPlay3Walk`, `createPlay3Fx`, `createPlay3Audio`; `quietNear` source and owner (Phase 10). |
| implementation_readiness-1-5 | 🟡 | FIXED | Phase 3 adds `caderneta.js` `buildModel()`; `installMochila` takes getters. |
| implementation_readiness-1-6 | 🟡 | FIXED | Part `words`: full learn api (`summary`, `meet`, `addProvider`, `onLook`; hud-one `syncWords`, `openBook`); no `wordSources`; `syncWords` triggers; CUJ 1 path (stroke → `meet`). |
| implementation_readiness-1-7 | 🟡 | FIXED | Bind table with a rank per key; every entry has a concrete bind or is cut; no "cut if no data". |
| implementation_readiness-1-8 | 🟡 | FIXED | `cat` assignment of the 22 old entries. |
| implementation_readiness-1-9 | 🟡 | FIXED | `summary().errands`. |
| implementation_readiness-1-10 | 🟡 | FIXED | Coat enums; residents rewritten. |
| implementation_readiness-1-11 | 🟡 | FIXED | Per-state leash: `clampHome` in every state; follow cut. |
| implementation_readiness-1-12 | 🟡 | FIXED | One quiet source (`dressing.quietNear`, a drawn quiet cortejo, 40 m to its figures); the 60 m rules measure to the landmark centre (`planeM`); no permanent pet rule. |
| implementation_readiness-1-13 | 🟡 | FIXED | `isVisit = () => !!visit` from `main.js`; D24. |
| implementation_readiness-1-14 | 🟡 | FIXED | Phase 7 test on three distinct days. |
| implementation_readiness-1-15 | 🟡 | FIXED | Wheel (D28), pools (D32), the night probe (`--time`, gate 3). |
| implementation_readiness-1-16 | 🟡 | FIXED | Points with coordinates; `monte-picoto` and `misericordia` added in Phases 8 and 10 from named OSM elements; avenida site moved east and measured; layout given as `dx` / `dz` per prop plus the placement rule. |
| implementation_readiness-1-17 | 🟡 | FIXED | Body-fixed points (D31); hop removed; `nightSeed = nightYmd`; cyclist is kind 4 and never carries; slot reuse documented. |
| implementation_readiness-1-18 | 🟡 | FIXED | One module `play3-audio.js` with its API, in Phases 7, 8, 9. |
| implementation_readiness-1-19 | 🟡 | FIXED | `play3-fx.js` owns the cloud (Phase 7), created lazily by `main.js` `getFx`. |
| implementation_readiness-1-20 | 🟡 | FIXED | See structural-1-6. |
| implementation_readiness-1-21 | 🟢 | FIXED | One count (95 / 117). |
| implementation_readiness-1-22 | 🟢 | FIXED | `extra` x / z in scene units. |
| implementation_readiness-1-23 | 🟢 | FIXED | Every breed `word` is `{ m, f }`. |
| implementation_readiness-1-24 | 🟢 | FIXED | Famous places: `name_pt` in pt and en, `name_ru` in ru. |
| implementation_readiness-1-25 | 🟢 | FIXED | `VISIT_M` imported from festas-core. |
| implementation_readiness-1-26 | 🟢 | FIXED | Status "Sorte n" = given taps of the current night day. |
| implementation_readiness-1-27 | 🟢 | FIXED | `needs: []`, with the reason. |
| implementation_readiness-1-28 | 🟢 | FIXED | `grant` rule for `years: false` items. |
| implementation_readiness-1-29 | 🟢 | FIXED | `ui.js` rows table with the owning phase; Phases 3, 4, 7, 9 list `locales/ui.js`. |
| implementation_readiness-1-30 | 🟢 | FIXED | Unknown parts dropped with a warning; `PLAY` not required. |
| implementation_readiness-1-31 | 🟢 | FIXED | D26: the set's `lights` hours on the scene clock; no atmosphere trigger. |

## codebase_details

| ID | Sev | Result | Where / why |
|---|---|---|---|
| codebase_details-1-1 | 🟡 | FIXED | D12, Clocks: `sceneClock` = `life.model` ymd + hour (the crowd's clock); `--time` and `--site` probe options. |
| codebase_details-1-2 | 🟡 | FIXED | See implementation_readiness-1-5. |
| codebase_details-1-3 | 🟡 | FIXED | No amendment to hud-one D5 needed: `main.js` joins Mochila words into `festasWords`; `m:` prefix; `byCat` rule for fed keys. |
| codebase_details-1-4 | 🟡 | FIXED | `summary().errands`. |
| codebase_details-1-5 | 🟡 | FIXED | D28. |
| codebase_details-1-6 | 🟡 | FIXED | `rua-do-souto` point from `roads.json`. |
| codebase_details-1-7 | 🟡 | FIXED | `when` range form (`to`), `lights` (D26). |
| codebase_details-1-8 | 🟡 | FIXED | Cascata cut (D22); v2 §3.10 unchanged for São João. D15 notes that a Look card is a card. |
| codebase_details-1-9 | 🟡 | FIXED | See structural-1-3. |
| codebase_details-1-10 | 🟡 | FIXED | Measured: the old avenida point is 80 m from the Congregados; the new site is 96 m from its nearest prop; the rusga loop lies east of lon −8.4204; Phase 1 test proves rule 9 on real data. |
| codebase_details-1-N1 | 🟢 | FIXED | Problem Statement: six furniture kinds plus terraces. |
| codebase_details-1-N2 | 🟢 | FIXED | See design_critic-1-N2. |
| codebase_details-1-N3 | 🟢 | FIXED | Words by category lists every festas find and word. |
| codebase_details-1-N4 | 🟢 | FIXED | Sources: the festas rows stay; the new rows sit beside them. |
| codebase_details-1-N5 | 🟢 | FIXED | `VISIT_M`, `PERSON_M`, `SACRED_M` imported. |
| codebase_details-1-N6 | 🟢 | CONTESTED | Kept `quiet: true`: `data/dressing.json` is a new file with its own schema, and a boolean on a set reads plainly. The field rules now say it is the same notion as festas `kind: 'quiet'`. No code path reads both files' field. |
| codebase_details-1-N7 | 🟢 | FIXED | `cortejo.js` sets `receiveShadow = false`. |
| codebase_details-1-N8 | 🟢 | FIXED | `people.near` reuses `locate(i)` (as `sampleWalkers()`), path `life.street.built.people`. |
| codebase_details-1-N9 | 🟢 | FIXED | D17 (see design_critic-1-5). |
| codebase_details-1-N10 | 🟢 | CONTESTED | Same evidence as design_critic-1-16: no clash, the fixture passes; the spec now states the per-mode scope. |
| codebase_details-1-N11 | 🟢 | FIXED | `needs: []`. |
| codebase_details-1-N12 | 🟢 | FIXED | `noindex` rows for `dressing.json` (Phase 1), `mochila.json` (Phase 2), `pets.json` (Phase 6). |
| codebase_details-1-N13 | 🟢 | FIXED | Assets: the 600 000 total cap and today's 536 565. |
| codebase_details-1-N14 | 🟢 | FIXED | `sj-programa` row. |
| codebase_details-1-N15 | 🟢 | FIXED | See structural-1-14. |
| codebase_details-1-N16 | 🟢 | FIXED | See design_critic-1-N8. |
| codebase_details-1-N17 | 🟢 | FIXED | Cidade 1/19 (`se`, `arco` get `cat: cidade`); learn null on `/` and before the first walk (Part `mochila`, Part `words`). Phase 5 makes `learn-look` drop `name` while `mark`. |

## Phases 0 and 1: what is now fixed in the spec

- Files, with the exact options passed by `main.js`.
- Points, site positions and every prop offset, from repo data; a mechanical placement rule for any prop that lands on a building cell.
- The `when` grammar with ranges and the midnight wrap, `lights` hours, the scene clock, all with named unit tests.
- Budget: per-site 1 call by day, 2 at night; phone 2, desktop 4; the probe at three festival sites at night with hard limits.
- No text in `dress`; no HUD, festas or learn dependency; ship-look may turn on `dress` after Phase 1.
