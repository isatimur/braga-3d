# Resolution: play-mobile-v3 Phase 4, EGM round 1

Target: `docs/specs/play-mobile-v3-phase-4.md`, Rev. 1 to **Rev. 2**. Findings: `docs/egm-review/play-mobile-v3-phase-4-round1.md` (3 Blockers, 9 Majors and 22 Nits as entries; the report counts 3 + 11 + 24 ids because merged entries list every source id). Two reviewers skipped the parent and the Phase 2 and 3 specs, so every finding was checked against the code on `main` `68977d3` in this worktree first.

Totals: **34 entries: 33 FIXED, 1 CONTESTED** (`design_critic-1-9`). One FIXED row (`design_critic-1-12`) is fixed on a different cause: its premise is false and the real cause is worse. Two FIXED rows carry a partial contest or a refinement (`design_critic-1-3` group, `design_critic-1-4`). Six new findings, not in the report, are listed at the end and fixed.

## Scope cut

None. The phase keeps its six sights, `play3-walk.js`, `play3-fx.js` and the Natal line. Two things were narrowed:

- Gate step 9 left `postal` and became step 6 of `natal-entry` (it needs `dress`). Both states stay.
- The Natal window starts at the street layer being in, not at `onEnter` (see "Natal-entry window").

## Blockers

| Id | Result | Answer and evidence |
|---|---|---|
| codebase_details-1-1 (= implementation_readiness-1-3, design_critic-1-5) | FIXED | Verified. `main.js:8` imports `METRES_PER_UNIT` only; `grep -n "\bM\b" src/main.js` finds no identifier `M`. The constant is local in `festas.js:22`, `walk.js:27`, `beam.js:7`. Wiring edit 1 adds `const M = 1 / METRES_PER_UNIT` at module scope beside `LITE` (`:76`); no clash. `main.js` is already in the allowlist. |
| implementation_readiness-1-2 (= design_critic-1-1) | FIXED | Verified in the spec text: `t` was both the translator and the accumulator. The accumulator is `acc`; the entry flags are `seen`, `laneAt`, `entrySaid`, `visitSaid`, `nextAt`. A unit test asserts that no identifier `t` is assigned in the file. |
| implementation_readiness-1-1 | FIXED | Verified. `postal` runs `play3=mochila`, which has no dressing, so no Natal line (P4-D7). CUJ 6 and the visit step now run with `play3=dress,mochila`. The date puts `natal` in `sets`: `data/dressing.json` set `natal` has `calendar_id: braga-e-natal` and `setsAt` matches `listAt(...).current`; the entry runs 2026-12-01 to 2027-01-10 and the visit scene date is 1 December. The visit moved from `postal` step 9 to `natal-entry` step 6 (flags `play3=dress,mochila`, clock `natal-visit`). |

## Majors

| Id | Result | Answer and evidence |
|---|---|---|
| codebase_details-1-3 | FIXED | Verified at `data/calendar.json:332-340`: `place.landmark` is `avenida-central`, `visit.at` is `2026-12-01T18:30`, time `night`; `goThere` (`main.js:1331`) starts the walk at that landmark. CUJ 6 and the step are rewritten around that start. The step no longer needs to tell the two lines apart by place: it records every distinct toast text (100 ms recorder), expects `entry_natal` once and `visit_line` once with Natal first, then teleports to 35 m from the Sé and requires `visitLine === 1` (the flag allows one per entry, so a start inside the Avenida radius cannot double it). Order when both wait is now defined (ranks: postcard 3, Natal 2, visit 1; P4-D4). `play3Open` waits for `walk.active` on a `#walk` URL and does not fit: new `play3OpenMap` (edit point 3, Files table). |
| design_critic-1-3 (= implementation_readiness-1-8, codebase_details-1-4) | FIXED, partial contest | (a) Correct: one grant per tick, nearest first. Step 8 now takes `k` = the other places whose radius covers the point and waits `(k + 2) * 0.5 + 1` s for `places[X]`; a neighbour's grant is accepted. (b) The spiral is gone: `walk.freeNear(x, z, r - 2)` (`walk.js:1084`, bounded ring search) gives the point; `null` is a listed fault. (c) **Contested in part.** The reviewers assumed a limited collider area. `createCollider` is a global grid (`walk-collide.js:99-103`, `blocked` is true only inside a polygon); the walk clamp is `terrain.bounds`, and `data/terrain.json` `bbox` (s 41.465, w -8.5499, n 41.63, e -8.3001) holds all 30 landmarks (lon -8.4788 to -8.3695, lat 41.5389 to 41.5625) and the six sights. So no place is dropped in advance and none is "map-mode only". Bom Jesus, Sameiro, Tibães, `uminho-gualtar`, `estadio-braga` stay in step 8. A failing far place fails the step with a list. This is not proven in a browser (Uncertainties). |
| design_critic-1-2 | FIXED | Verified: Misericórdia is 42 m from the Sé (planar, repo coordinates), r 20. The bearing helper `play3StandAt` now requires `dist(P, Y) > r_Y + 2` for every other place Y, and `walk.free(P)`; it tries bearings 0, ±30 … 180 and faults with the list if none is free. The 45 m no-grant check and the 35 m grant check use it. |
| design_critic-1-4 | FIXED, refined | Verified: `entryT` ran from the first `update`, after a four-way `Promise.all`. A window "from walk entry" is still wrong: `dressing.update` returns while `walk.state.lanes` is 0 (`dressing.js`), so `sets` is `[]` on a cold phone for longer than any short window. The window is now 20 s from the first tick of the entry that sees `walk.state.lanes > 0`. `main.js` counts entries (`walkEntries`); the module resets its flags when the number changes. Unit cases pin `sets` at 19.5 s and 20.5 s after the lane tick, and `lanes` at 0. A slower dressing skips a courtesy line (P4-R7). |
| implementation_readiness-1-4 | FIXED | Verified: `doc.sources` is an array (`data/mochila.json`); `sourceLink` is at `mochila.js:76` and calls `link`, which applies `secure()` and `host()`. The spec now says `sourceLink(d, doc.sources, sight(id).source)`, with `const sight = (id) => doc.sights.find(...)` in the `installMochila` closure (`doc` is a parameter). A source test checks the call. |
| implementation_readiness-1-5 (= codebase_details-1-2) | FIXED | Verified: `festasDocLoad` exists (`main.js:153`, `:1641`); `wallNow` does not (`festasNow`, `:173`); `landmarks` is destructured at `:205`; `dressingLoad` is set one line before the walk line. The spec now lists every argument, the `MOCHILA` edit (`mochilaDocLoad` is a new name for the mochila doc promise), the order of the two `onEnter` lines, `wallNow: festasNow`, and shows the gate. **The unreviewed gate is `r.doc === null`**: `loadFestasDoc` returns `doc: null` when `learnAllowed` refuses (`festas-store.js:24-27`); the install already tests `r?.doc` (`main.js:1651`); no new field. The walk ignores `r.mark`. Per-language landmark name: `l.name` of the localized array (`i18n.js:82`: pt `name_pt`, ru `name_ru`, en a locale override or `name_pt`), the field `mochila.js:214` already reads. The reviewer's "name_pt / name_ru" expression would bypass the locale override, so it is not used. |
| implementation_readiness-1-6 | FIXED | `play3-fx` now has: the meaning of "speed, up" (velocity `dir * speed * (1 ± 0.3) + (0, up, 0)`, m/s, converted by `unitsPerM` at each step), `vertexColors: true`, attributes `position` and `color`, fade by dimming the additive colour (`base * (1 - age/life)^2`), "hide" = life 0 plus colour 0, `high` = highest live slot + 1, ring write order, the dot gradient stops, `state.bursts`. |
| implementation_readiness-1-7 | FIXED | Body order is fixed: `setVisitGuard`, then `L` and `fill`, then `places`, then `held`, queue and flags. `en` for a sight is `L(s.name)` = `s.name.en`; for a landmark it is `l.name` (see 1-5). |
| implementation_readiness-1-9 | FIXED | A key table maps each `PLAY3_CLOCK` key to its steps: `postal` (steps 1 to 8), `natal-entry-1` (1 to 4), `natal-entry-5` (5, renamed from `-4`), `natal-visit` (6, `play3OpenMap`). `play3Open` already takes the key as `stepId`. |

## Nits

| Id | Result | Answer |
|---|---|---|
| codebase_details-1-5, design_critic-1-6, implementation_readiness-1-11 | FIXED | Cites that moved are now symbols with the verified lines (`mochila-core.js:99-100`, `:134-136`). The Prerequisites header says lines cite `68977d3`. |
| codebase_details-1-6 | FIXED | `landmarks` destructure cited at `:205`. |
| codebase_details-1-7 | FIXED | "the circle then holds the Sé centre" replaced by "overlaps"; Misericórdia is 42 m from the Sé. |
| codebase_details-1-8 | FIXED | `check-play3.mjs` fills `ctx.landmarks` and `ctx.lat0` in `checkMochila` (`:121-128`) the way `checkDressing` does (`loadLandmarks()`, `:63`). `lat0` added: `planeM` needs it. |
| codebase_details-1-9 | FIXED | C-P1, C-P3, C-P10: arguments and returns that differ from `play-mobile-v3.md:541` and `:612` are listed (`unitsPerM`, boolean `burst`, `entry`, `nowMs`, `t`, `lang`, `M`, `heightAt`; no `store`, `dressingDoc`, `sceneClock`). |
| codebase_details-1-10 | FIXED | `mochilaDocLoad` is declared in the play3 block (`:153-157`), not at `:1645`, because a `#walk` link can run `onEnter` during boot. |
| codebase_details-1-11 | FIXED | P4-D4 says why the module has its own queue: the HUD queue (`hud-core.js:15-49`) replaces the line on screen for priority 1, and festas holds a single `pending`. |
| codebase_details-1-12 | FIXED | Five ids are in no repo file. The builder opens each on openstreetmap.org and checks the centre is within 60 m of `at`; a failing id leaves the data. Distances recomputed: Sé-Misericórdia 42, Termas-Teatro 39, Coimbras-Frigideiras 41 m; S8 (35 m) passes. |
| design_critic-1-7 | FIXED | Ranked queue: postcard 3, Natal 2, visit 1; overflow drops the lowest rank, oldest first. |
| design_critic-1-8 | FIXED | `held` also takes the id when `store.update` returns `false`, so the no-op rewrite happens at most once per place. P4-R4 reworded. |
| design_critic-1-9 | **CONTESTED** | `mochilaModel` builds `places` from the landmark list and `doc.sights` (`mochila-core.js:99-100`), and `badgesFor` reads `m.places` only. A save id in neither list is in no count and in no `passeante`. P4-D11 says so and `mochila.test.mjs` gains an orphan-id case (cheap proof, no code change). |
| design_critic-1-10 | FIXED | A "Nearest" column in the sights table: Terceiros 60 m, São Lázaro 219 m, Casa dos Crivos 108 m (computed with a plane at the origin latitude from `landmarks.json` and the sight centres). The three reduced radii are exactly the sights within 42 m. The evidence records the column from the shipped data. |
| design_critic-1-11 | FIXED | The quotes are labelled "V (pending re-read)". |
| design_critic-1-12 | **FIXED, different cause** | Premise false. The budget poses `praca-republica` and `avenida-central` (`perf/budgets.json` `walk.sites`) are about 81 m and 46 m from the landmark centres (plane, repo coordinates), not within 40 m. The real burst source is the `/play` start: `main.js:1763-1768` starts at `walk_districts[0].start`, 1 m from the Arco da Porta Nova. Every run (site runs too, before the teleport) takes the Arco postcard and a burst in the first seconds. Gates 4 now say that, how `--expect-play3` waits it out, the `p-day` window (burst ends before the sample after `quietMs`; one repeat; owner decides), and that `play3 draw` must equal the Phase 3 and Phase 1 lines. Seeding both places as held is not possible without a `check-walk.mjs` edit, which is outside the allowlist. |
| design_critic-1-13 | FIXED | P4-D15: sights stay out of `landmarks.json` (a landmark row carries a model, a free-licence photo and long text; D10) and the check stays out of `festas.js` (`mochila` must work without festas logic; festas has its own daily visit rule). |
| implementation_readiness-1-10 | FIXED | `check-hud.mjs` points cite symbols with the current lines: `PLAY3_STATES :474`, `PLAY3_CLOCK :2593`, `play3Open :2597`, `runPlay3 :2675`, `gatePlay3Off :2688`. |
| implementation_readiness-1-12 | FIXED | P4-D3: `walk.position` is read at the 0.5 s tick; a teleport takes effect at the next tick. |
| implementation_readiness-1-13 | FIXED | P4-D4: the queue says one line per 3 400 ms and never replaces one on screen; festas lines can, accepted. |
| implementation_readiness-1-14 | FIXED | No `try/catch` around `store.update` (it catches its own storage errors); `main.js` guards the whole `update(dt)` call and disposes the part on a throw, as `learn` is. |
| implementation_readiness-1-15 | FIXED | Same helper rule as 1-2: every probe is clear of every other radius (the 25 m Misericórdia check included). |
| implementation_readiness-1-16 | FIXED | The `p-natal` runs must print the Phase 3 and Phase 1 `play3 draw` lines of the same run (4 calls / 3 628 tris desktop, 2 / 224 phone at `p-natal`), since `fx` is `{ 0, 0 }` once settled. |
| implementation_readiness-1-17 | FIXED | The file list is the request URLs of `postal` page A minus those of the `play3-off` pass 1 page, written to `phase-4.json` `chunk_files`; classification by base name prefix (`play3-walk` B, `play3-fx` D, `mochila-rules` C, rest A). |

## New findings (found while verifying; not in the report)

| # | Finding | Fix |
|---|---|---|
| N-1 | The `/play` walk starts 1 m from the Arco (`main.js:1763-1768`, `cities/braga.json`). An empty save grants and bursts on the first tick. Steps 1 and 3 of `postal` ("45 m, then 35 m from the Arco") could not start from an empty save, and the religious step could not assert `fx === null` because the Arco had already created the fx object. | `postal` step 1 is the start grant; step 2 is the Sé with `fx.state.bursts` unchanged (new counter); step 3 reduced motion uses the start grant. P4-D16 states the product default (owner confirms at ship-look). The Phase 3 states stay green because `MOCHILA_SEED` already holds `arco-porta-nova` and `se-braga` (`check-hud.mjs:1679`); a comment pins it (edit point 8). |
| N-2 | The HUD toast queue replaces the line on screen for a priority-1 line at once (`hud-core.js:34-37`). A postcard and the Natal line (or the visit line) in one tick showed the first line for zero time. | Own queue with `LINE_GAP_MS` 3 400 and ranks (P4-D4). |
| N-3 | The Phase 3 row assertion `p.rows === rows` (6, 8, 10, 8, 8) is `ceil(30 / columns)`. It fails for 36. | `ceil(n / exp[1])`; 36 gives 8, 9, 12, 9, 9 (edit point 7). |
| N-4 | `newCtx(browser, sizeId, extra)` sets `reducedMotion: 'no-preference'` after `...extra`; `page.emulateMedia` before `goto` works but `&reduced=1` (`main.js:55`) is simpler. `play3Open` has no `__festasEv` listener, which step 8 and the event counts need. | `&reduced=1`; edit point 3 adds the init script. |
| N-5 | `sceneClock` was a `createPlay3Walk` argument that nothing read (P4-D8 says only `dressing.state.sets` uses the scene date). | Dropped (C-P1). |
| N-6 | A throw in `play3Walk.update` would stop every later frame step. | Guarded as `learn` is (wiring edit 5). |

## Decisions taken without the owner, and decisions for the owner

Taken (defaults, in the spec): the 20 s window from the street layer, the line queue with 3.4 s spacing, no area cut for far places, `walk.freeNear` in step 8, `&reduced=1`.

For the owner: **P4-D16**, the first walk of a new player grants the Arco postcard with sparkles within a second or two, because the `/play` start stands in the arch radius. It is a product behaviour. The alternative (no grant in the first seconds) hides the first postcard and does not remove the burst from budget probes.

## Unresolved

- Far-place teleport (4 to 5 km) is argued from code, not run. If a browser run shows a bad state, step 8 lists the place and the owner chooses between a data cut and a map-mode grant (P4-R10).
- The six visitbraga quotes and five OSM ids are still summariser and Nominatim data; the builder's re-read is a gate, not done here.
- `p-day` can still catch a burst in its sample on a very slow load; the rule is one repeat, then the owner (no limit rises).
