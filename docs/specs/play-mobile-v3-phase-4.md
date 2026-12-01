# Spec: Play mobile v3, Phase 4 — postcards and sights (`play3-walk.js`, `play3-fx.js`, the Natal entry line)

Status: **Rev. 2, after EGM round 1** (3 Blockers, 9 Majors and 22 Nits fixed or contested, [`play-mobile-v3-phase-4-round1-resolution.md`](../egm-review/play-mobile-v3-phase-4-round1-resolution.md); draft for its round 2). Per-phase review rule: Detailed Implementation › Per-phase review rule of [`play-mobile-v3.md`](play-mobile-v3.md) Rev. 5.1. Written 2026-12-01 on `spec/play-v3`. Feature id `braga-074` (next free), branch `feat/play3`. It builds on the accepted [`play-mobile-v3-phase-2.md`](play-mobile-v3-phase-2.md) and [`-phase-3.md`](play-mobile-v3-phase-3.md), both built on `main` (`68977d3`). Where this file and the parent's Phase 4 summary differ, this file wins; the pointers at the end say where.

The owner said "don't ask". Every open choice below takes a default and says so. The code-review graph has no index of this worktree (`get_impact_radius_tool` returned "target not indexed"), so the blast radius below comes from grep of the files named. Line numbers cite `main` `68977d3`; a symbol name is the stable key.

## Prerequisites

`git ls-files src/mochila.js src/mochila-store.js src/mochila-rules.js src/mochila-check.js src/dressing.js data/mochila.json data/dressing.json` lists all six, `node --test scripts/mochila.test.mjs` passes, and `npm run verify` passes. Facts of `main` that this spec relies on:

| Fact | Where |
|---|---|
| `visit(save, placeId, ymd) -> boolean` (true on the first visit), `setVisitGuard(isVisit)`, `store.update(fn)` returns `undefined` and writes nothing while the guard is true | `src/mochila-rules.js` `visit`, `src/mochila-store.js` `update` |
| `places[id]` is a Lisbon `ymd`; `mochilaModel` lists the landmarks it is given, then `doc.sights`, as `{ id, have, kind: 'landmark' \| 'sight', ymd }` and reads `sight.id` only. A save key that is in neither list is in no count | `src/mochila-core.js:99-100` (`const places`) |
| badge `passeante` counts every held place of the model; `conhece-braga` (`places-all`) counts landmarks only | `src/mochila-core.js` `badgesFor`, rules `places` and `places-all` (`:134-136`) |
| the Postais section lists `kind === 'landmark'` only, takes the name and photo from `landmark(id)`; `installMochila` holds `doc` in its closure; `sourceLink(d, sources, id)` (`sources?.find` over the array, `secure()` inside `link`, `host()` for the text) | `src/mochila.js` block `// 5. Postais` (`:210-232`), `sourceLink` (`:76`) |
| rule M14 fails on a non-empty `sights`; `mochilaErrors(doc, ctx)` has `ctx = { festasDoc, missionIds, dressingDoc }` | `src/mochila-check.js:105-106` |
| `data/mochila.json` has `ui.entry_natal` and `ui.visit_line` (12 `ui` keys, all Lines), `sources` as an array of three V rows, `sights: []` | `data/mochila.json` |
| `loadFestasDoc(...)` returns `{ doc, mark }` and `doc` is `null` on a fetch error or when the review gate refuses (`learnAllowed`: not `reviewed`, and no dev host or `unreviewed=1`); `festasDocLoad` is declared at `main.js:153` and set at `:1641`; the `MOCHILA` block loads the mochila doc at `:1645-1660` | `src/festas-store.js:11-27`, `src/main.js` |
| `main.js` has `sceneClock` (`:495`), `festasNow = () => new Date()` (`:173`, the wall clock), `festasEmit` (`:172`), `isVisit` only inline as `() => !!visit` (`:1656`), `reducedMotion` (`:55`, also true for `?reduced`), `LITE` (`:76`), `landmarks` (destructured from `loaded` at `:205`, already localized), `project` and `heightAt` (`:214`), `METRES_PER_UNIT` imported at `:8` and **no `M`** | `src/main.js` |
| the walk `onEnter` creates festas (`:1606`) and the dressing (`:1608`); `dressingLoad` is `null` unless `play3` holds `dress` | `src/main.js:1575-1609` |
| `debug.play3.draw` sums the dressing only; the frame loop calls `festas?.update(dt); dressing?.update(dt)`, and a `learn.update` throw is caught and the part disposed | `src/main.js:162-170`, `:2254-2256` |
| `dressing.state.sets` is `[]` until the first 1 s tick, and stays `[]` while `walk.state.lanes` is 0 | `src/dressing.js` `update`, `tick` |
| `festasEmit(name, d)` maps `d.find` to `stop` | `src/main.js:172` |
| the HUD toast line is a queue of cap 3 where a priority-1 line **replaces** the line on screen at once | `src/hud-core.js:15-49` (`createToastQueue`), `src/hud.js:177`, `:212` |
| festas' own 40 m "visit" check (`VISIT_M`, `dailyCheck('visit', …)`) is separate and stays | `src/festas.js:224-228` |
| the `/play` walk starts at `CITY.walk_districts[0].start` (41.55024, -8.42935), **1 m from the `arco-porta-nova` centre**; the other starts are the map target or the origin | `src/main.js:1763-1768`, `cities/braga.json` |
| `walk.teleport(x, z)` (false when blocked), `walk.free(x, z)`, `walk.freeNear(x, z, maxM)` take scene units; the collider is a global grid with no area limit; the walk `bounds` clamp is `terrain.bounds`, which holds all 36 places below | `src/walk.js:1020`, `:1084`, `:1089`, `src/walk-collide.js:99-103`, `data/terrain.json` `bbox` |
| `check-hud.mjs`: `PLAY3_STATES` (`:474`), `PLAY3_CLOCK` (`:2593`), `play3Open` (`:2597`, a `#walk` URL, no `__festasEv`), `runPlay3` (`:2675`, cells phone-p and desktop, language `en` only), `gatePlay3Off` (`:2688`, two passes), `newCtx(browser, sizeId, extra)` (`:340`, `reducedMotion: 'no-preference'` is set after `...extra`) | `scripts/check-hud.mjs` |
| the Phase 3 gate asserts 30 postcards, `moCount(lang, 2, 30)` and a row count; its seed holds `se-braga` and `arco-porta-nova` (`MOCHILA_SEED`, `:1679`), the two places that a `/play` walk start or a map-walk start stands in | `scripts/check-hud.mjs:1893`, `:1937`, `:1679` |

## Overview

Phase 4 gives the walker a postcard for each famous place. Every 0.5 s the walk tests the walker against the 30 landmark centres and the new `sights` points. The first time the walker comes within the radius (40 m for a landmark), the Mochila saves the place, a toast says "Postal novo: <name>", and a non-religious place gets a short burst of sparkles. The same chunk says the Natal line once on a walk entry when the Natal dressing is on. The shared `play3-fx.js` (one `Points` cloud) is built here because the burst needs it first. Six famous places that `landmarks.json` lacks become `sights`.

A new player gets the first postcard at once: the `/play` walk starts 1 m from the Arco da Porta Nova. This is a default (P4-D16).

## Goals and Non-Goals

### Goals

1. **G1** A postcard per landmark and per sight, granted once, at the radius, with one toast and one event `place_visit`.
2. **G2** Six sights with an OSM id and a V source each (Famous places).
3. **G3** The Postais section shows 30 landmarks and the sights.
4. **G4** `play3-fx.js` with `sparkles` and `firework`, 256 points, 1 call, 0 triangles.
5. **G5** The walk-entry Natal line, owned by `play3-walk.js`, once per walk entry, never without the tree that it names.
6. **G6** Nothing is written in a calendar visit; one line says so, once per walk entry.
7. **G7** Proof: the `postal` and `natal-entry` states, unit tests, the budgets and the chunk re-baseline.

### Non-Goals

- No model for a sight (D10). No Look word, no daily, no objective, no sound.
- No `looked(id)` (Phase 11 adds it), no `hearts` kind (Phase 7), no firework caller (Phase 8).
- No new save key and no new save field: `places` holds the ids already.
- No change to `walk.js`, `people.js`, `hud.js`, `festas*.js`, `dressing*.js` or a limit of `perf/budgets.json`.
- Badges and souvenir grants by Look stay in Phases 9 and 11. No toast for a badge here.

## Decisions (defaults)

The parent rows that bind: D10 (a postcard per landmark at 40 m; gaps become `sights` with no model), D24 (a visit writes nothing), D34 (the Natal line belongs to `play3-walk.js`), D35 (`play3-fx.js`).

| # | Question | Options |
|---|---|---|
| P4-D1 | Where `play3-walk` runs | **A lazy chunk created on the first walk entry when `play3` holds `mochila` and the mochila doc loaded and passed the review gate. It uses the doc that `MOCHILA` already loads: `main.js` keeps that `loadFestasDoc(...)` promise as `mochilaDocLoad` and both the install and the walk wait on it. No second fetch. The gate is the one of `loadFestasDoc`: `r.doc === null` when the doc is not `review.status === 'reviewed'` and the page has no `unreviewed=1` (dev host or param), so a doc that fails or is unreviewed gives no postcard and no line, as the Mochila gives no sheet.** / the walk loads its own copy (a second fetch and a second review gate that can disagree) / create it at boot (a map-mode tick that has nothing to test) |
| P4-D2 | Radius | **Landmarks: `VISIT_M` (40 m, `festas-core.js:17`). A sight may carry `r_m` from 10 to 40 (default 40). Three sights sit 39 to 42 m from a landmark, so they carry 20 or 25 m (Content); the other three are 60 m or more from every place. Distance is planar, in metres, from the walker (`walk.position / M`) to the point (`project(lat, lon) / M`).** / 40 m for all (the Misericórdia circle then overlaps the Sé circle: two postcards for one step) |
| P4-D3 | Tick and order | **0.5 s. At most one grant per tick: the nearest unheld place within its radius. A second place in range is granted on the next tick. The tick reads `walk.position` at the tick, so a teleport takes effect at the next tick, 0.5 s later at most.** / all in range at once (two toasts in one frame) |
| P4-D4 | Lines, spacing, a sheet open | **The save is written at once. A line (postcard, Natal, visit) goes to the module's own queue of 3. `flush` runs every frame and says the best line (rank: postcard 3, Natal 2, visit 1; same rank: the oldest) only when `hud.openId` is null and `LINE_GAP_MS` (3 400 ms) has passed since the last line said: the HUD queue replaces a line on screen at once for a priority-1 line, so two lines in one tick would show the first for no time. A fourth line drops the lowest rank, oldest first (itself when it is lower than all). A line of a past walk is dropped at the walk exit. Lines are said with `hud.say(text, { priority: 1, ms: 3200 })`. A festas line (priority 1) can still replace a line on screen: accepted, the postcard is in the Mochila anyway. The burst plays at once.** / write when the toast shows (a player who closes the tab has no postcard) / hand every line to `hud.say` (the second line erases the first) |
| P4-D5 | Burst | **A non-religious place only (`category !== 'religious'` for a landmark, `religious: false` for a sight). Kind `sparkles`, at the place centre, 6 m above the ground (`heightAt`), 1.4 s. A religious place gets the toast and no burst, and `getFx` is not called for it.** / burst everywhere (a church is not a prize) |
| P4-D6 | Calendar visit | **`isVisit()` true: no `store.update`, no burst, no `place_visit`. When the walker stands inside the radius of an unheld place, one line `ui.visit_line` is said, once per walk entry (a memory flag, not a save field). The Natal line is still said (it states a place, it writes nothing).** / say nothing in a visit (CUJ 11 and D24 want one line) / a postcard that does not save (a toast that lies) |
| P4-D7 | Natal entry line | **Said when, within `ENTRY_WINDOW_MS` (20 000 ms) of the street layer being in for this walk entry, `dressing()?.state.sets` holds `natal`. The window does not start at the creation of the chunk (that moves with the network) and not at `onEnter` (the dressing cannot show `sets` before `walk.state.lanes > 0`, `dressing.js` `update`, and a cold phone can take longer than the window to get there). It starts at the first 0.5 s tick of an entry that sees `walk.state.lanes > 0`, the dressing's own gate. A set that is not in `sets` 20 s after that is not coming, and the line is skipped (it is a courtesy line; the unit test pins `sets` arriving at 19.5 s and at 20.5 s). Once per entry (`main.js` counts the entries with `walkEntries`). It needs `dress` as well as `mochila`: with `play3=mochila` alone there is no dressing, so no line (it would name a tree that is not drawn). With `play3=dress` alone `play3-walk` does not exist (D34).** / read `data/dressing.json` and call `setsAt` in `play3-walk` (a second doc and `dressing-core` in a 2 000 B chunk) / a fixed 3 s delay (races the 1 s tick and the street layer) / a window from the chunk creation (a slow phone moves the window) |
| P4-D8 | Who owns the clock | **The wall clock for every write: `lisbonDay(wallNow()).ymd` (`festas-core.js:39`), where `wallNow` is `festasNow` of `main.js` (the parent's name `wallNow` does not exist in the code). The scene clock decides only the Natal line, through `dressing.state.sets`; `play3-walk` takes no `sceneClock`.** / the scene clock (a `?now=` link would award a postcard on a date that never was) |
| P4-D9 | Hearts | **Not in this phase.** Hearts need a heart sprite, so a second texture or an atlas shader, and no caller exists until Phase 7. `burst('hearts')` is added there. The pool, the API and `state` are final here.** / a pink round dot now (reads as a bug) / a second material (a second draw call, against the 1-call row) |
| P4-D10 | Sights in Postais | **They share the Postais section with the landmarks: 30 + N slots, `{have} из {total}` over both. The slot icon is `postcard`; the detail shows the name, the date and the source link (host text), and no photo (a sight has none).** / a section "Lugares" (an eighth section, and the Phase 3 gate counts seven) |
| P4-D11 | `passeante` and `conhece-braga` | **Unchanged in code. `passeante` (10 postcards) counts sights too. `conhece-braga` (every landmark postcard) stays on the 30 landmarks, so a sight never gates it. A save key in neither list is in no count (the model is built from the lists, `mochila-core.js:99-100`).** / sights gate it (a closed church would block the badge) |
| P4-D12 | Postal toast text and names | **`t('Новая открытка: {name}')`, a `ui.js` row (parent table). The visit line is `ui.visit_line` of the doc, the one home of that text (Phase 3 dropped its `ui.js` row). The name of a landmark is `l.name` of the localized `landmarks` array (`i18n.js:82`: pt `name_pt`, ru `name_ru`, en a locale override or `name_pt`), the same field the Postais slot reads (`mochila.js:214`). The name of a sight is `L(sight.name)`.** / a new `ui` key (M3 holds exactly 12) |
| P4-D13 | Sight id rule | **A sight id is kebab-case, unique, and never a landmark id (the save is keyed by one namespace).** / prefix `s:` (changes the key format of a shipped save shape) |
| P4-D14 | Unreviewed text | **The six sight names are Lines with `reviewed: false`. The doc review gate already covers them (`check:pt` reads `mochila.json`). No new gate.** |
| P4-D15 | Why not elsewhere | **Sights are not in `landmarks.json`: a landmark row carries a model, a free-licence photo and long text under `check:data`, and a sight has none of the three (D10). The check is not in `festas.js`: `mochila` must work with `play3=mochila` and no festas chunk logic, and `festas.js` has its own 40 m visit rule for the daily.** / put the six in `landmarks.json` (a model and a photo each) / a postcard hook in `festas.js` (two parts share one tick and one flag) |
| P4-D16 | A grant at the walk start | **Allowed. The `/play` walk starts 1 m from the Arco da Porta Nova, so the first walk of a new player says "Postal novo: Arco da Porta Nova" with sparkles within a second or two. It is a product default for the owner to confirm at ship-look.** / skip the grant in the first seconds of a walk (hides the first postcard, and the budget probe still sees a burst) |

## CUJs

1. **First visit to the Arco da Porta Nova (CUJ 6 of the parent, non-religious form).** The walker has no postcard. The `/play` walk starts 1 m from the arch, so the toast reads "Postal novo: Arco da Porta Nova" in the first seconds and sparkles rise above the arch for 1.4 s. `places['arco-porta-nova']` holds today. The Postais slot is held and its detail shows the photo. (From a map-walk start elsewhere the toast comes at 40 m.)
2. **The Sé (religious).** The walker leaves the arch for the Sé. At 45 m nothing happens. At 35 m, clear of the Misericórdia, the toast, the save, no burst.
3. **A sight.** The walker stands 20 m from the Casa dos Crivos. The toast reads "Postal novo: Casa dos Crivos". Sparkles. In the Mochila the slot opens with the name, the date and "visitbraga.travel".
4. **A second pass.** The walker comes back. No toast, no write, no event.
5. **A sheet is open.** The player opens the Mochila and the walker is moved into a radius. The save changes, the line waits. When the sheet closes, the line shows within 1 s (no line said in the 3.4 s before).
6. **A visit (CUJ 11).** With `play3=dress,mochila`: wall clock 30 November, "Go there" on Braga é Natal. The entry in `data/calendar.json` (`braga-e-natal`, 2026) puts the walker at the landmark `avenida-central`, visit time 2026-12-01T18:30, night, so the scene date is 1 December and the set `natal` is on. On entry the Natal line shows once. When the walker stands inside the radius of an unheld place (the start at the Avenida Central is usually inside it; the Sé later is), "Visita: o progresso não fica guardado" shows once per walk entry, after the Natal line when both wait. No postcard line, no save: `braga-mochila-v1` stays `null`. A second pass near the Sé adds no second line. After the visit ends and a normal walk starts, the Sé grants.
7. **Natal entry (G5).** `/play?play3=1&unreviewed=1` on 10 December: "Braga é Natal: a árvore está na Praça da República." shows once, after the Arco line when the save is empty. `play3=dress` alone: nothing. `play3=mochila` alone: no line, postcards still work. A walk exit and re-entry says it again once.
8. **Flag off.** No request for `play3-walk` or `play3-fx`, `__braga.play3` undefined.

## Contracts

### `play3-walk.js` (lazy chunk, no `three`)

```text
// src/play3-walk.js  imports: ./mochila-store.js (store, setVisitGuard), ./mochila-rules.js (visit), ./festas-core.js (lisbonDay, VISIT_M)
export const TICK_S = 0.5, ENTRY_WINDOW_MS = 20000, LINE_GAP_MS = 3400, QUEUE_MAX = 3, BURST_Y_M = 6;
export function nearestPlace(places, x, z, held) -> place | null      // pure
createPlay3Walk({ walk, hud, project, heightAt, landmarks, sights, ui, wallNow, isVisit,
                  dressing, getFx, onEvent, entry, nowMs, t, lang, M }) -> { update(dt), state, dispose() }
```

- Named arguments, all required except `sights` (default `[]`). `walk`, `hud`, `project`, `heightAt` are the objects of `main.js`; `landmarks` is the localized array (`l.id`, `l.lat`, `l.lon`, `l.category`, `l.name`); `sights` is `doc.sights`; `ui = { entry_natal, visit_line }` of the doc (Lines); `wallNow` returns a `Date` (`festasNow`); `isVisit` is `() => !!visit`; `dressing` is a getter `() => dressing` (the object of `createDressing` or null); `getFx` is `() => fx | null`; `onEvent` is `festasEmit`; `entry` is `() => walkEntries` (the count of walk entries; a change of the number is a new entry); `nowMs` is `() => performance.now()`; `t` is `i18n.t`; `lang` is `i18n.language`; `M` is world units per metre. `t`, `lang` and the two clocks come in as arguments so the file imports no DOM module and a node test can load it.
- **Order inside the body, so that nothing reads a name before it exists.** (1) `setVisitGuard(isVisit)` is the first statement (Phase 2 P2-D9, A-P10). (2) `const L = (l) => l[lang] || l.en || ''` and `const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''))`. (3) `places`. (4) `held`, the queue and the flags. (5) the functions.
- `places` is built once: for each landmark `{ id, x, z, r: VISIT_M, religious: l.category === 'religious', name: l.name }` and for each sight `{ id, x, z, r: s.r_m ?? VISIT_M, religious: s.religious, name: L(s.name) }`. `x, z` are metres: `project(lat, lon).x / M`, `.z / M` (a sight's `lat, lon` is `s.at`).
- `nearestPlace(places, x, z, held)`: the place with the smallest distance among those with `!held.has(id)` and `d <= r`; ties go to the lower index; no allocation; `null` when none.
- `held` is a `Set` of `Object.keys(store.read().places)` at create, and gets each granted id and each id that `visit` reports as already held. It is not re-read per tick.
- The module has no other write path than `store.update((s) => visit(s, id, ymd))`. There is no `try/catch` around it: `update` catches its own storage errors, and `main.js` guards the whole `update(dt)` call (below).
- Names of the loop (no `t` clash: `t` is the translator, the tick accumulator is `acc`):

```text
let acc = 0, seen = 0, laneAt = -1, entrySaid = false, visitSaid = false, nextAt = 0; const lines = [];
function say(text, rank) {                         // rank: 3 postcard, 2 Natal, 1 visit
  lines.push({ text, rank });
  if (lines.length > QUEUE_MAX) drop the entry with the lowest rank (the oldest of them; strict < keeps the oldest)
  state.queued = lines.length;
}
function flush() {                                 // every frame
  if (!lines.length || hud.openId || nowMs() < nextAt) return;
  pop the entry with the highest rank (the oldest of them);
  hud.say(text, { priority: 1, ms: 3200 }); nextAt = nowMs() + LINE_GAP_MS; state.queued = lines.length;
}
function update(dt) {
  if (!walk.active) { lines.length = 0; state.queued = 0; return; }
  if (entry() !== seen) { seen = entry(); laneAt = -1; entrySaid = false; visitSaid = false; }
  flush();
  acc += dt; if (acc < TICK_S) return; acc -= TICK_S;
  if (laneAt < 0 && walk.state?.lanes > 0) laneAt = nowMs();
  if (!entrySaid && laneAt >= 0 && nowMs() - laneAt <= ENTRY_WINDOW_MS && dressing()?.state.sets.includes('natal')) { entrySaid = true; state.entry++; say(L(ui.entry_natal), 2); }
  const p = nearestPlace(places, walk.position.x / M, walk.position.z / M, held); if (!p) return;
  if (isVisit()) { if (!visitSaid) { visitSaid = true; state.visitLine++; say(L(ui.visit_line), 1); } return; }
  const ok = store.update((s) => visit(s, p.id, lisbonDay(wallNow()).ymd));
  if (ok === false) held.add(p.id);                // held elsewhere (another tab): remember, no second write
  if (ok !== true) return;                         // undefined: the guard refused
  held.add(p.id); state.granted++;
  say(fill(t('Новая открытка: {name}'), { name: p.name }), 3);
  if (!p.religious) getFx()?.burst('sparkles', p.x * M, heightAt(p.x * M, p.z * M) + BURST_Y_M * M, p.z * M);
  onEvent('place_visit', { find: p.id });
}
```

- In a visit the Natal line uses the same `say`. `visitSaid` and `entrySaid` are memory flags, never saved (the save has `seen.visit`, which the visit guard would refuse anyway, and a flag per entry is the rule of D24 "one toast"). Natal (rank 2) is said before the visit line (rank 1) when both wait; a postcard (rank 3) comes before both.
- A grant happens while the walker teleports too (calendar "Go there" lands inside a radius: the postcard is real, the walker stands there), unless `isVisit()`.
- `state = { granted: 0, entry: 0, visitLine: 0, queued: 0 }`, read by the gate through `__braga.play3.walk`.
- `dispose()` clears the queue. The module never disposes itself.
- **Not in Phase 4:** `looked(id)`; the parent lists it for Phase 11, which adds it with the in-season souvenirs.

### `play3-fx.js` (lazy chunk, `three`)

```text
export const POOL = 256;
createPlay3Fx({ scene, reducedMotion, lite, unitsPerM }) -> { burst(kind, x, y, z) -> boolean, update(dt), state, dispose() }
```

| Kind | Points (desktop / `lite`) | Life | Speed, up (m/s) | Gravity (m/s²) | Colour |
|---|---|---|---|---|---|
| `sparkles` | 40 / 20 | 1.4 s | 3, 1.5 | -2.5 | `0xf2c14e` |
| `firework` | 64 / 32 | 2.2 s | 9, 0 | -3 | `0xffd36b` (Phase 8 may add a colour argument) |

- **Meaning of the columns.** A point starts with the velocity `dir * speed * (1 ± 0.3) + (0, up, 0)` in metres per second, where `dir` is a uniform random unit vector (`z = 2u - 1`, `phi = 2 pi v`). `update` does `vy += gravity * dt`, then `position += velocity * dt * unitsPerM`. Metres are converted once, at the add. A point has `age` and `life` (seconds); the `life` of the table is the same for the whole burst.
- **Objects.** One `THREE.Points` named `play3-fx`. Attributes `position` and `color` (both `Float32Array(POOL * 3)`, `DynamicDrawUsage`); the velocity (`Float32Array(POOL * 3)`), `age` and `life` (`Float32Array(POOL)`) stay outside the geometry. `PointsMaterial({ size: 0.3 * unitsPerM, sizeAttenuation: true, vertexColors: true, map: dot, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false })`. `frustumCulled = false`, `castShadow = receiveShadow = false`. `dot` is a 32 px `CanvasTexture` with a radial gradient: stops 0 `rgba(255,255,255,1)`, 0.4 `rgba(255,255,255,0.8)`, 1 `rgba(255,255,255,0)`, `colorSpace = SRGBColorSpace`.
- **Lazy object.** The mesh and the texture are created at the first accepted burst, not at `createPlay3Fx`. Under `reducedMotion` `burst` returns false, builds nothing and the scene never holds `play3-fx`; the fx object itself (no mesh) exists once `getFx()` ran.
- **`burst`.** Writes `n` points (`lite` halves it) at `(x, y, z)` (scene units). The pool is a ring: `slot = next; next = (next + 1) % POOL`, so a live point is overwritten only when the ring wraps, and it is then the oldest. 256 is a hard ceiling. Each point gets `age = 0`, `life` of the kind and its base colour (`new THREE.Color(hex)`). `burst` increments `state.bursts` and returns true.
- **`update(dt)`.** For every slot with `life > 0`: `age += dt`; at `age >= life` set `life = 0` and write the colour `0, 0, 0` (additive black draws nothing); else integrate as above and write the colour `base * (1 - age / life)^2` (a fade by dimming; there is no per-point alpha). `high` is the highest live slot plus one, or 0. Then `geometry.setDrawRange(0, high)`, `attributes.position.needsUpdate = attributes.color.needsUpdate = true` while `live > 0` or on the frame that `live` reaches 0, and `visible = live > 0`.
- `state = { live, bursts, draw, lite }`. `state.draw` is `{ calls: 1, tris: 0 }` while `visible` and `{ calls: 0, tris: 0 }` otherwise. `state.live` is the live count.
- `dispose()` removes the mesh and disposes the geometry, material and texture.

### `main.js` wiring

Edits, in order:

1. **`M`.** Add `const M = 1 / METRES_PER_UNIT; // world units per metre (as festas.js:22, walk.js:27, beam.js:7)` at module scope beside `const LITE` (`:76`). No other identifier `M` exists in the file (checked by grep).
2. **Declarations** in the play3 block (`:153-157`), before any use: `let mochilaDocLoad = null, play3Walk = null, play3WalkLoad = null, play3Fx = null, fxMod = null, walkEntries = 0;` and `const getFx = () => (fxMod ? (play3Fx ??= fxMod.createPlay3Fx({ scene, reducedMotion, lite: LITE, unitsPerM: M })) : null);` (`scene` is read at call time, after the walk entry). `mochilaDocLoad` is declared here and not at the `MOCHILA` block (`:1645`) because the walk `onEnter` closure (`:1575`) can run before that line when a `#walk` link starts the walk during boot.
3. **The doc promise.** In the `MOCHILA` block replace the inline `import('./festas-store.js').then((m) => m.loadFestasDoc({ ... }))` entry of `Promise.all` by the variable: `mochilaDocLoad = import('./festas-store.js').then((m) => m.loadFestasDoc({ url: assetUrl('data/mochila.json'), dev: import.meta.env.DEV === true, host: location.hostname, params }));` and put `mochilaDocLoad` in the array. The call and its arguments stay as they are; the name is new (`festasDocLoad` is the festas doc at `:153`, `:1641`). No behaviour change there.
4. **Walk `onEnter`**, as the last lines, after the dressing line (`:1608`), in this order: `walkEntries++;` then
   `if (MOCHILA && !play3WalkLoad) play3WalkLoad = Promise.all([mochilaDocLoad, import('./play3-walk.js'), import('./play3-fx.js'), dressingLoad]).then(([r, w, f]) => { fxMod = f; if (!r?.doc) return; play3Walk = w.createPlay3Walk({ walk, hud, project, heightAt, landmarks, sights: r.doc.sights, ui: r.doc.ui, wallNow: festasNow, isVisit: () => !!visit, dressing: () => dressing, getFx, onEvent: festasEmit, entry: () => walkEntries, nowMs: () => performance.now(), t, lang: language, M }); }).catch((e) => { play3Walk = null; console.warn('[braga] play3 walk off', e); });`
   `dressingLoad` is `null` or the promise that already ran `dressing = d`, so `dressing()` is set when `createPlay3Walk` runs (Promise.all takes `null` as a plain value; no `?? null`). `r.doc === null` is the unreviewed gate of P4-D1 (the same test as the install at `:1651`). A failure leaves the part off and the Mochila sheet unaffected.
5. **Frame loop**, after `dressing?.update(dt)` (`:2255`), guarded as `learn` is: `if (play3Walk) try { play3Walk.update(dt); } catch (e) { console.warn('[braga] play3 walk failed', e); try { play3Walk.dispose(); } catch { /* gone */ } play3Walk = null; }` and `play3Fx?.update(dt);` (a thrown `update` would stop every later frame step).
6. **`debug.play3`** gains `get walk() { return play3Walk; }` and `get fx() { return play3Fx; }`, and `draw` sums the dressing and `play3Fx?.state.draw` (calls and tris). This makes the `--expect-play3` poll wait out a live burst (the stable-three-polls rule).
7. Main entry: +1 000 B gzip at most (measured in Gates).

### `data/mochila.json` and the sight rules

A sight row: `{ id, name: Line, at: [lat, lon], osm: 'w160362963', r_m?, religious: bool, source: '<V source id>', quote: '<one quote of the page>' }`. `sources` (an array) gains `visitbraga-monumentos` and `visitbraga-crivos` (V, `read_on` the date of the builder's re-read, `quote`).

`mochila-check.js`: rule M14 is replaced by S1–S8; `ctx` gains `landmarks` (rows `id`, `lat`, `lon`) and `lat0` (S3 and S8 use `planeM`, which needs it). `check-play3.mjs` fills both in `checkMochila` (`:121-128`) the way `checkDressing` does (`loadLandmarks()` of `scripts/city-lib.mjs`, `CITY.origin.lat`); its pinned `summary` gains `sights: n`.

| Rule | Fails when |
|---|---|
| S1 | a sight `id` is not kebab-case, repeats, or is a landmark id |
| S2 | `name` is not a Line (and M3, M4 read it as a Line of the file) |
| S3 | `at` is not two finite numbers, or is more than 1 500 m from the `se-braga` centre (planar, `planeM`) |
| S4 | `osm` does not match `/^[nwr][1-9][0-9]*$/` |
| S5 | `source` is not the id of a `V` row of `sources`, or `quote` is empty |
| S6 | `r_m` is present and is not a number from 10 to 40; `religious` is not a boolean |
| S7 | the count is above 12 (Limits, Backpack) |
| S8 | two places (landmarks and sights) have centres less than 35 m apart |

M10 to M13 are untouched. `ICONS`/`doc.icons` need no new id (`postcard` exists).

### `mochila.js` (Postais)

Edit the block `// 5. Postais` (`src/mochila.js:210-232`): `places = model.places` (no `kind` filter). `installMochila` holds `doc` in its closure, so `const sight = (id) => doc.sights.find((s) => s.id === id)`. The name is `landmark(id)?.name` for a landmark and `L(sight(id).name)` for a sight. The photo block runs for a landmark with an image only. For a sight the detail calls `sourceLink(d, doc.sources, sight(id).source)` (`doc.sources` is an array; `sourceLink` finds the row, `link` applies the `secure()` rule and `host(url)` is the text). The grid column and slot rules are unchanged. The section header total is 30 + N. `mochila.js` grows by at most 400 B gzip.

### Saves, events, strings

- Writes: only `store.update((s) => visit(s, id, ymd))` from `createPlay3Walk`, after `setVisitGuard(isVisit)`. A source test asserts that `play3-walk.js` contains no `localStorage` and no `setItem` (the store is the one owner, A-P5 of Phase 2).
- Event `place_visit` (`events.js` header and `scripts/events.test.mjs`): `stop` = the place id; other keys null. Emitted once per grant, never in a visit.
- Strings: see Strings.

## Famous places

The owner asks for "really amazing and famous places". The 30 landmarks already hold the best known (Bom Jesus, Sameiro, Sé, Arco da Porta Nova, Theatro Circo, Torre de Menagem, Tibães, Biscainhos, Termas Romanas, Fonte do Ídolo and the rest of `data/landmarks.json`, checked 2026-12-01). The gap list is the official monuments page [visitbraga.travel/highlights/monumentos](https://visitbraga.travel/highlights/monumentos/) (read 2026-12-01 through a page summariser) minus `landmarks.json`, plus the places the repo already draws.

**Status rule (parent, Content).** V: the page was read and the claim stands on it. A Wikipedia page is V only without a "no sources" tag; a tag of partial sources moves it to P here. **The quotes below are V (pending re-read): a summariser gave them.** The builder reads each page again, copies the exact sentence into `quote`, and a row that fails leaves the data (parent R12). The OSM ids come from Nominatim (`nominatim.openstreetmap.org`, 2026-12-01) and from `cities/braga.json` and `data/pois.json`; five of them (`w160362963`, `w131237824`, `w108323630`, `w170679509`, `n7856839385`) are in no repo file, so the builder also opens each id on openstreetmap.org and checks that its centre lies within 60 m of `at` (a failing id leaves the data too).

Sights built in this phase (six). Coordinates are the OSM centre. "Nearest" is the nearest other place (landmark or sight) by `planeM`.

| id | Place | OSM | Centre (lat, lon) | `r_m` | Religious | Nearest | Source (V) and the claim it backs |
|---|---|---|---|---|---|---|---|
| `misericordia` | Igreja da Misericórdia | `w160362963` | 41.550344, -8.427013 | 20 | yes | `se-braga` 42 m | `visitbraga-monumentos`: "A Igreja da Misericórdia integra um dos mais consideráveis legados do período renascentista na cidade." |
| `terceiros` | Igreja dos Terceiros de São Francisco | `w131237824` | 41.551702, -8.424453 | 40 | yes | `torre-menagem` 60 m | `visitbraga-monumentos`: the chancel "decorada com azulejos azuis e brancos do século XVIII" |
| `sao-lazaro` | Igreja de São Lázaro | `w108323630` | 41.546532, -8.421502 | 40 | yes | `fonte-idolo` 219 m | `visitbraga-monumentos`: "O novo templo resultou de um projeto do arquiteto lisboeta José Maia dos Santos." |
| `teatro-romano` | Teatro Romano do Alto da Cividade | `w170679509` | 41.546462, -8.430059 | 25 | no | `termas-romanas` 39 m | `visitbraga-monumentos`: "Um achado raro e valioso no panorama arqueológico nacional." |
| `frigideiras-cantinho` | Ruínas Romanas das Frigideiras do Cantinho | `n1786148942` (the restaurant node, `data/pois.json`; the ruins lie inside) | 41.55009, -8.42518 | 20 | no | `coimbras` 41 m | `visitbraga-monumentos`: the remains "podem ser observados in situ, através de um pavimento em vidro" |
| `casa-crivos` | Casa dos Crivos | `n7856839385` | 41.55039, -8.42351 | 40 | no | `theatro-circo` 108 m | `visitbraga-crivos` (https://visitbraga.travel/highlights/espacos-culturais/casa-dos-crivos/): "É exemplar único de uma tipologia habitacional com atributos arquitetónicos dos séculos XVII e XVIII." The page marks it "Temporariamente encerrada": the postcard is for the outside, and the data states no opening |

The three reduced radii (20, 25, 20) are the sights within 42 m of a landmark; Terceiros, São Lázaro and Casa dos Crivos keep 40 m because no place lies within 60 m. S8 (35 m) guards the pairs; the "Nearest" column goes to the evidence, recomputed from the shipped data.

Considered and not built here:

| Place | OSM | Why not in Phase 4 | Later |
|---|---|---|---|
| Paço Arquiepiscopal / Largo do Paço | — | **Already a landmark.** `santa-barbara` is named "Jardim de Santa Bárbara e Antigo Paço Episcopal". The parent gap table is wrong here; a pointer corrects it | none |
| Igreja da Lapa | — | Listed by visitbraga; the `praca-republica` landmark holds "the Lapa front" | none |
| Capela da Glória, Capela de São Geraldo | — | Parts of the Sé model (parent) | none |
| Fonte do Pelicano | `w471758019` | Its Wikipedia page carries "cita fontes, mas que não cobrem todo o conteúdo": P, not V. The model exists (`cities/braga.json`) | a sight or landmark once an official source is read |
| Igreja de São Vicente | `w283614112` | The Wikipedia URL of `cities/braga.json` was unreadable (404 on the title tried): U | same |
| A Brasileira | `n1242340936` (POI) | No V source read | a sight with one |
| Domus da Escola Velha da Sé, Casa Romana do Ex-Albergue | none found | No OSM id (the rule S4 needs one); both are on the visitbraga page (V) | Bracara route |
| Mercado Municipal | none found | Nominatim returns another municipality (41.44, -8.30) | needs a verified id |
| Miradouro do Picoto | `w1446491781` (a footway) | 549 m from the nearest landmark; Phase 8 needs the fireworks point `monte-picoto` and adds the sight with it | Phase 8 |
| Cerca urbana medieval | — | A line, not a point (`walls.json` draws it) | a marked stretch |
| Mamoa de Lamas, Balneário Pré-Romano, Castro do Monte da Consolação, Sete Fontes, Falperra, Santa Marta | — | Outside the walk area (parent): not on the terrain grid or not walkable | — |

Counts: 30 landmarks + 6 sights = 36 postcards. Limits row Backpack: "30 landmarks and the sights" (S7 caps the sights at 12). All 36 centres lie inside `terrain.bounds`; the walk collider has no area limit, so every place is reachable by the walker (Bom Jesus, Sameiro, Tibães and the Gualtar campus are 2.8 to 4.9 km from the Sé: by a long walk, a ride or a "Go there").

## Strings

pt-PT is unreviewed (`reviewed: false`), en and ru are drafted by the builder.

| Where | pt-PT | en | ru |
|---|---|---|---|
| `ui.js` key `Новая открытка: {name}` | Postal novo: {name} | New postcard: {name} | Новая открытка: {name} |
| `ui.visit_line` (exists) | Visita: o progresso não fica guardado | Visit: progress is not saved | Визит: прогресс не сохраняется |
| `ui.entry_natal` (exists) | Braga é Natal: a árvore está na Praça da República. | Braga é Natal: the tree is in the Praça da República. | В Браге Рождество: ёлка на Праса-да-Република. |

Sight names (Line `{ pt, en, ru }`; en equals pt, proper nouns stay Portuguese as the place cards do):

| id | pt and en | ru |
|---|---|---|
| `misericordia` | Igreja da Misericórdia | Церковь Мизерикордия |
| `terceiros` | Igreja dos Terceiros de São Francisco | Церковь Терсейруш-де-Сан-Франсишку |
| `sao-lazaro` | Igreja de São Lázaro | Церковь Сан-Лазару |
| `teatro-romano` | Teatro Romano do Alto da Cividade | Римский театр Алту-да-Сивидаде |
| `frigideiras-cantinho` | Ruínas Romanas das Frigideiras do Cantinho | Римские руины Фригидейраш-ду-Кантиню |
| `casa-crivos` | Casa dos Crivos | Каза-душ-Кривуш |

The postcard toast is the only new `ui.js` row (the Phase 3 test of `ui.js` rows gains it). Toasts are priority 1, 3 200 ms, spaced by 3 400 ms (P4-D4). pt-PT review is the parent's ship-text gate: this phase adds text, so it ships at ship-text with Phases 2 and 3.

## Files (the write allowlist)

| File | Change | Why |
|---|---|---|
| `src/play3-walk.js` | new, lazy | `createPlay3Walk`, `nearestPlace` |
| `src/play3-fx.js` | new, lazy | `createPlay3Fx` |
| `src/main.js` | edit | `M`, the declarations, the doc promise, the entry count and lazy imports, `getFx`, `debug.play3` getters and `draw`, the guarded frame loop |
| `src/mochila.js` | edit | Postais lists sights |
| `src/mochila-check.js` | edit | M14 becomes S1 to S8, `ctx.landmarks`, `ctx.lat0` |
| `data/mochila.json` | edit | six `sights`, two `sources` rows |
| `src/locales/ui.js` | edit | the one row |
| `src/events.js`, `scripts/events.test.mjs` | edit | `place_visit` |
| `scripts/check-play3.mjs` | edit | pass `landmarks` and `lat0` into `checkMochila`, summary `sights` |
| `scripts/mochila.test.mjs` | edit | S1 to S8 cases (M14 case replaced), Postais source test, `ui.js` row, orphan id test |
| `scripts/play3-walk.test.mjs`, `scripts/play3-fx.test.mjs` | new | Gates 1 |
| `scripts/check-hud.mjs` | edit | the edit points below |
| `docs/specs/play-mobile-v3.md`, `docs/specs/play-mobile-v3-phase-3.md` | pointer lines | Pointers |
| `docs/evidence/play-mobile-v3/phase-4.json`, `shots/postal.*.png`, `phase-4-walk-<pair or triple>-<ref\|play3>.txt` | new, `git add -f` | proof |
| `src/EGM.md`, `feature_list.json`, `claude-progress.md` | edit | one entry `braga-074` |

This table is the write allowlist. Not touched: `src/walk.js`, `src/people.js`, `src/hud.js`, `src/dressing*.js`, `src/festas*.js`, `src/mochila-core.js`, `src/mochila-rules.js`, `src/mochila-store.js`, `perf/budgets.json`, `vite.config.js`, `vercel.json`, `public/sw.js`, `scripts/check-walk.mjs`.

`check-hud.mjs` edit points (symbols; line numbers are `main` `68977d3`):

| # | Symbol | Edit |
|---|---|---|
| 1 | `PLAY3_STATES` (`:474`) | add `'postal'`, `'natal-entry'` |
| 2 | `PLAY3_CLOCK` (`:2593`) | the four keys of the table below |
| 3 | `play3Open` (`:2597`) | before `goto`: `page.addInitScript` that fills `window.__festasEv` from `p3d:event` (as `:395-396`, `:1725-1726`). New sibling `play3OpenMap(sizeId, lang, tag, extra, stepId)`: the same context, clock and error capture, a URL without the `#walk` hash (`play?intro=0&lang=…&quality=…${extra}`), waits for `__braga.ready` only (a map page) |
| 4 | new helpers | `play3Places(page)`: in the page, the 30 rows of `data/landmarks.json` and the sights of `data/mochila.json` (passed in) as `{ id, x, z, r }` in metres (`B.project(lat, lon)` gives scene units; metres are units × `B.projection.metresPerUnit`, 4); `play3StandAt(page, id, d)` (the bearing helper below) |
| 5 | `runPlay3` (`:2675`) | the dispatch becomes `play3-off` → `gatePlay3Off`, `postal` → `gatePostal`, `natal-entry` → `gateNatalEntry`, else `gateDressNatal`. The cell filter: `play3-off` and `dress-natal` as today; `postal` and `natal-entry` run at (`phone-p`, `pt`), (`phone-p`, `en`), (`phone-p`, `ru`) and (`desktop`, `en`); steps marked "structure" run at `en` cells only, steps marked "phone-p en" at that cell only |
| 6 | `gatePlay3Off` (`:2688`) | pass 1 and pass 2: no request matching `/play3-(walk\|fx)/`, `getObjectByName('play3-fx') === undefined`; pass 2 also `__braga.play3.walk === null` and `__braga.play3.fx === null` |
| 7 | `:1893`, `:1937` | the postcard total reads `landmarks.length + MO_DOC.sights.length` (36); the row assertion becomes `p.rows === Math.ceil(n / exp[1])` (the old table 6, 8, 10, 8, 8 is `ceil(30 / columns)`; for 36 it is 8, 9, 12, 9, 9) |
| 8 | `MOCHILA_SEED` (`:1679`) | **unchanged**: it holds `se-braga` and `arco-porta-nova` (the `/play` start stands in the Arco radius; the Sé is the place of the map-mode Phase 3 state), so the Phase 3 states see no grant and their "[9] saves equal the seed" assertion keeps holding. A comment says why |

`PLAY3_CLOCK` and the steps that use each key (`play3Open` takes the key as `stepId`):

| Key | Page clock | `time=` | Used by |
|---|---|---|---|
| `postal` | `2026-10-14T12:00:00+01:00` | `day` | `postal` steps 1 to 8 (no festival: no blocker or dressing near the arch) |
| `natal-entry-1` | `2026-12-10T18:30:00+00:00` | `night` | `natal-entry` steps 1, 2, 3 and 4 (a Natal night; step 4 shows that `mochila` alone still says nothing) |
| `natal-entry-5` | `2026-05-13T12:00:00+01:00` | `night` | `natal-entry` step 5 |
| `natal-visit` | `2026-11-30T12:00:00+00:00` | none (`play3OpenMap`; the visit sets the scene time) | `natal-entry` step 6 |

## Gates

1. **Unit tests** (`npm test`).
   - `play3-walk.test.mjs`: `nearestPlace` (nearest, held skipped, own `r`, none in range, no allocation); the tick with fakes (`walk`, `hud`, `nowMs`, `entry`, `store` over a fake `localStorage`): a grant writes `places[id]` with the Lisbon day of `wallNow` (not of the scene), one `place_visit`, one toast, one grant per tick with two in range, `held` gets the id of an `ok === false` result (no second write); a religious place never calls `getFx`; a sight with `religious: false` calls it once with `'sparkles'`; `isVisit` true gives no write, no burst, no event and `visitLine === 1` after ten ticks; the guard refuses a direct `store.update` while `isVisit` is true; **lines**: `hud.say` is called only when `hud.openId` is null and `nowMs() >= nextAt` (two lines in one tick reach `hud.say` 3 400 ms apart, the postcard first, then Natal, then visit), a sheet open queues up to 3 lines and drops the lowest rank (the oldest of equals) at the fourth, the queue is empty after the walk exit; **Natal**: with a fake `walk.state.lanes` that turns 1 at 3 s, said once when `sets` gains `natal` at 19.5 s after that, not at 20.5 s, not while `lanes` is 0, not without `dressing`, again when `entry()` changes; a source test that the file has no `localStorage`, `setItem` or `three`; a source test that no identifier `t` is assigned (the translator is not shadowed).
   - `play3-fx.test.mjs`: `burst` counts (40 desktop, 20 `lite`), `state.bursts`, the ring cap at 256 after 7 bursts, `update` ages points to zero, writes a colour of 0 at the life, sets `setDrawRange(0, high)` and `state.draw` goes `{1,0}` to `{0,0}`, `reducedMotion` gives false and no mesh in the scene, the mesh is built at the first burst, `dispose` removes it.
   - `mochila.test.mjs`: S1 to S8 each fail on a fixture and pass on the shipped file; the shipped file holds 6 sights with an OSM id and a V source each; the model lists 36 places; `conhece-braga` ignores sights, `passeante` counts them; a save id that is in neither list is in no count; the `ui.js` row exists in pt, en, ru; Postais renders a sight slot (a jsdom-free check of the model and of the source of `mochila.js`: it calls `sourceLink(` with `doc.sources`).
   - `events.test.mjs`: `place_visit`.
2. `node scripts/check-play3.mjs` and `--strict` exit 0 and print `sights: 6`. `npm run check:pt` runs with the new Lines (local LanguageTool; the exceptions go to `data/lt-exceptions.json`).
3. **Gate states** (`node scripts/check-hud.mjs`, the cells of edit point 5), each step an `ok(...)` with the step id. Common rules:
   - **Start grant.** Every `postal` and `natal-entry` page that has `mochila` and an empty save starts at the Arco da Porta Nova (1 m from the centre) and grants `arco-porta-nova` on the first tick after the chunks arrive. The steps below use that on purpose (`postal` 1, 3) or wait it out (each later step first waits until `hud.state.toast` is empty).
   - **Reading the toast:** `window.__braga.hud.state.toast`. **Events:** `window.__festasEv` (edit point 3), filtered by `name === 'place_visit'`.
   - **Bearing helper `play3StandAt(page, id, d)`.** From the place centre X, try the bearings 0°, +30°, −30°, +60°, −60°, … 180° in this order, at distance d. A point P is taken when `walk.free(P)` is true and, for every other place Y, `dist(P, Y) > r_Y + 2` (clear of every other radius, so `nearestPlace` can only name X). None found is a fault that names the place, d and the bearings tried. The caller then teleports and the teleport must return true.

   `postal` (`/play?play3=mochila&hud=2&festas=1&learn=1&unreviewed=1`, clock `postal`, empty save, `quality` as `play3Url`):
   1. **Start grant, burst** (page A). Within 10 s of `ready`: the toast text equals the language row with the localized name (`Postal novo: Arco da Porta Nova`, en `New postcard: …`, ru `Новая открытка: …`; the name read from the Postais slot title or `data/locales`); `places['arco-porta-nova'] === 20261014`; `play3.walk.state.granted === 1`; one `place_visit` with `stop: 'arco-porta-nova'`. Poll on every frame (`waitForFunction`, `polling: 'raf'`) from `granted === 1`: `fx.state.draw` is `{ calls: 1, tris: 0 }`, `__braga.play3.draw.calls >= 1`, `fx.state.live <= 256`; at 2.2 s after it `fx.state.draw` is `{ 0, 0 }` and `getObjectByName('play3-fx').visible === false`.
   2. **The Sé, religious.** Wait until the toast is empty. At 45 m from the Sé centre (`play3StandAt`): after 1.2 s no toast, `places` has no `se-braga`, `granted` unchanged. At 35 m: the toast text equals the language row with `Sé de Braga` (ru `Новая открытка: …`), `places['se-braga'] === 20261014`, `fx.state.bursts` is unchanged (no burst for a religious place) and `fx.state.draw` is `{ 0, 0 }`.
   3. **Reduced motion** (page B, a new page load with `&reduced=1`, read at `main.js:55`; `newCtx` cannot override the media setting). The start grant gives the toast and the save; `fx.state.bursts === 0`, `fx.state.draw.calls === 0`, `getObjectByName('play3-fx') === undefined`.
   4. **A second pass** (page A). Move to 80 m from the Arco (`play3StandAt`), then to 35 m: no toast, `granted` unchanged. At the end of the page `place_visit` count equals `granted` (one per grant, a `p3d:event` listener through `__festasEv`).
   5. **A sight.** `casa-crivos` at 20 m: toast with the sight name in the language, `places['casa-crivos']`, burst (`fx.state.bursts` +1), event `stop: 'casa-crivos'`. `misericordia` honours `r_m` 20: at 25 m (`play3StandAt`, clear of the Sé radius by the helper rule) no toast; at 15 m the toast.
   6. **A sheet open.** `hud.open('mochila', …)`, move into a new radius: `places` changes at once, no toast text while `hud.openId === 'mochila'`; after `hud.close('mochila')` the toast shows within 1 s (the gate waited for 3.4 s of quiet first).
   7. **The sheet** (structure). B opens it; the Postais header shows `{held} из 36` for `held = Object.keys(places).length`; the `casa-crivos` slot detail has the name, the date and `a.mo-src` with text `visitbraga.travel`, and no `img`.
   8. **Reach all** (phone-p, `en` only; its own page load, clock `postal`, empty save, so the event count starts at 0). For each of the 36 places X, in file order: `P = walk.freeNear(X.x * M, X.z * M, r_X - 2)` (scene units; `null` is a fault listed in the evidence), `k` = the number of other places Y with `dist(P, Y) <= r_Y`, `walk.teleport(P)` must return true, then wait until `places[X.id]` is set with a timeout of `(k + 2) * 0.5 + 1` s. A neighbour's grant on the way is fine: the tick grants the nearest unheld place in range, X stays in range, so X comes within `k + 1` ticks. At the end `Object.keys(places).length === 36`, `place_visit` fired 36 times and `play3.walk.state.granted === 36`. The 36 includes the start grant. No place is left out in advance: the collider has no area limit and `terrain.bounds` holds all 36. If a far place (Bom Jesus, Sameiro, Tibães, `uminho-gualtar`, `estadio-braga`) fails (teleport false, `walk.active` false after the teleport, or no grant), the step fails and the evidence lists it; the owner then decides between a data cut and a map-mode grant.

   `natal-entry` (`&hud=2&festas=1&learn=1&play3=dress,mochila&unreviewed=1` unless a step says another flag):
   1. Clock `natal-entry-1` (empty save): within 25 s the toast equals `entry_natal` in the language (the Arco line may come first: the gate waits for the text, 3.4 s apart at most); `play3.walk.state.entry === 1`; at 30 s still 1.
   2. (structure) `walk.stop()`, wait for `!walk.active`, click `#walk-toggle`, wait for `walk.active` and `walk.state.lanes > 0`: the line shows again, `entry === 2` (the dressing keeps `sets` while the walk is off, so the line queues on the first tick).
   3. (structure) `&play3=dress` alone: `__braga.play3.walk === null`, no request for `play3-walk`, no toast with the line.
   4. (structure) `&play3=mochila` alone: after 22 s `entry === 0`, no toast with the line, a postcard step still grants (the Sé, `play3StandAt`).
   5. (structure) Clock `natal-entry-5` (13 May): after 22 s `entry === 0`.
   6. **The visit** (phone-p, `en` only; `play3OpenMap`, clock `natal-visit`, `play3=dress,mochila`). Start a recorder in the page that appends every distinct `hud.state.toast` text every 100 ms. The calendar click of `check-hud.mjs:2409-2416` (`#calendar-toggle`, `.calendar-item[data-id="braga-e-natal"][data-year="2026"]`, `#calendar-go`): the walk starts with `calendar.visit`; `walk.state.lanes > 0`. Within 25 s the recorder holds `entry_natal` exactly once and `state.entry === 1`. Then teleport 35 m from the Sé (`play3StandAt`): within 5 s `state.visitLine === 1` (the start at the Avenida Central may already have said it; the flag allows one per entry), the recorder holds the `visit_line` text exactly once and `entry_natal` before it, `braga-mochila-v1` and `braga-mochila-v1-bad` are `null` in `localStorage`, `state.granted === 0`. Move to 80 m and back to 35 m: `visitLine` still 1, no second text. Then `walk.stop()` (the visit ends) and a normal walk start by `#walk-toggle`; teleport 35 m from the Sé: `places['se-braga']` is held within 3 s.

   `play3-off` (rows added, edit point 6): requests, scene object, getters as listed.
4. **Budgets** (`perf/budgets.json` unchanged; no limit rises).
   - Gate 1: the `postal` steps 1 and 3 above read `fx.state.draw` against the row "shared burst: 1 call, 0 triangles, 256 points".
   - Gate 2, each with a reference run (`--query hud=2&festas=1&learn=1&unreviewed=1` and no `play3`): `p-day` (`--date 2026-05-13T12:00+01:00 --time day`, `--query play3=1&hud=2&festas=1&learn=1&unreviewed=1`, no `--expect-play3`) and `p-natal` (`--date 2026-12-10T18:30+00:00 --time night`, with `--expect-play3`). **Both runs start at the Arco, so the fresh profile takes the arch postcard and a burst in the first seconds after the walk chunks arrive.** `--expect-play3` waits for three equal `draw` reads one second apart, and `draw` now includes `fx`, so `p-natal` waits out the 1.4 s burst; the printed `play3 draw` must equal the Phase 3 line of the same run (`phase-3-walk-p-natal-play3.txt`: desktop 4 calls / 3 628 tris, phone 2 / 224), because `fx` is `{ 0, 0 }` once it settles. `p-day` has no poll: the burst starts at the first tick after the chunks arrive and ends 1.4 s later, and the sample starts after the governor freeze and `quietMs` (3 000 ms), so it normally falls before the sample. A burst inside the sample adds at most 1 call (0 triangles) to some frames; the builder repeats a failing `p-day` run once, and a repeat that fails only by that call is recorded in the evidence for the owner (no limit rises).
   - Gate 3, each with a reference run: `praca-republica` × `p-natal` and `avenida-central` × `p-natal` (`--site`). The poses of `perf/budgets.json` `walk.sites` lie about 81 m and about 46 m from the landmark centres (plane of `planeM`; the builder prints the numbers), so no postcard falls at the pose. The walker still starts at the Arco and takes its postcard and burst before the teleport; `--expect-play3` waits it out. The printed `play3 draw` equals the Phase 1 line of the same run (`phase-1-walk-praca-republica_p-natal-play3.txt`, `phase-1-walk-avenida-central_p-natal-play3.txt`). The São João pairs and `se-braga` × `p-enterro` are not run: Phase 4 changes nothing at those scenes (Phases 8 and 10 run them).
   - Command shape (the `--date` and `--time` of the table in the parent): `node scripts/check-walk.mjs --budget only --query "play3=1&hud=2&festas=1&learn=1&unreviewed=1" --expect-play3 --site praca-republica --date 2026-12-10T18:30+00:00 --time night | tee docs/evidence/play-mobile-v3/phase-4-walk-praca-republica_p-natal-play3.txt`, and the same without `play3=1` and `--expect-play3` for `-ref.txt`.
   - Phase gates 5 does not apply (no `walk.js` or `people.js` edit).
5. **Chunk re-baseline** (the shared chunk). `play3-walk.js` and `mochila.js` both import `mochila-store.js` and `mochila-core.js`, so the bundler moves them into a shared chunk and the measured size of `mochila.js` falls. The Phase 3 number (`mochila_chunk_built` 6 213 B, ceiling X 7 690 B, cap 8 463 B, `docs/evidence/play-mobile-v3/phase-3.json`) was one file. Rule:
   - Run `npm run build`. Read the built files in `dist/static` (A-P16). The file list is the set of request URLs of the `postal` page A (collected by `play3Open` as `P.urls`) that the `play3-off` pass 1 page (no flag) does not request; the gate writes the base names to `phase-4.json` `chunk_files`. `gzip -9 -c dist/static/<file> | wc -c` for each. A chunk that no-flag festas also requests (for example `festas-core`) counts nowhere.
   - Four sums go to `phase-4.json` `bytes_gzip_9`, classified by base name: **B** = the file whose name starts `play3-walk`; **D** = the file that starts `play3-fx`; **C** = the file that starts `mochila-rules`; **A** = every other such file (the sheet, `mochila-icons`, the shared core and store chunk, whatever name the bundler gives it). A is at most 8 463 (the Phase 3 cap); Phase 4 grows `mochila.js` by at most 400 B, and the evidence records A before and after the Phase 4 edits (a first build of the Phase 3 tree with the walk import stubbed, then the real one). B is at most 2 000. C is at most 1 101 (the Phase 2 ceiling). D is at most 1 500.
   - The sum A + B + C + D is printed as information (at most 13 064), not as a new limit. If B or D is over, the cut order is: the line queue (keep one slot), the `lite` branch of `burst`, the `firework` kind (Phase 8 adds it back). If A is over, the Phase 3 cut list of its Bytes rule applies first. The owner may restate a limit; the builder does not.
   - Main entry: `npm run build`, `gzip -9 -c` of the entry before and after: at most +1 000 B.
6. `npm run verify` passes.
7. Evidence in `docs/evidence/play-mobile-v3/phase-4.json` (including `reach_all`, the "Nearest" distances and `chunk_files`) and the screenshots (`postal.phone-p.en.png`: the toast over the Arco with sparkles; `postal.mochila.phone-p.pt.png`: Postais with held sights). Every screenshot is read (Read) before the report. All with `git add -f`.

## Risks

| # | Sev | Lik | Risk | Mitigation |
|---|---|---|---|---|
| P4-R1 | M | M | A sight centre is wrong (an OSM centroid of a church, a restaurant node for the ruins), so the postcard fires from the wrong street. | S3 and S8; the OSM re-check of Famous places; gate step 8 teleports to every place; the owner walks it at ship-look; a fix is a data edit (`at`, `r_m`). |
| P4-R2 | M | M | The visitbraga quotes are not on the page as written here (a summariser read them). | They are marked "V (pending re-read)"; the builder reads each page again, copies the exact text; a failing row leaves the data (parent R12). |
| P4-R3 | M | M | The `/play` start stands in the Arco radius, so a burst changes `draw` in the first seconds of a budget run. | `draw` includes `fx`; the stable-three-polls rule waits it out in `p-natal` and the site runs; for `p-day` see Gates 4 (one repeat, then the owner). |
| P4-R4 | L | M | A stale `held` set when the save changes in another tab. | `held` takes the id on an `ok === false` result, so the worst case is one extra `visit()` write per place and no toast. |
| P4-R5 | M | M | The two chunks that share the store change the Phase 3 byte number. | Gates, item 5: A, B, C, D measured, no limit raised. |
| P4-R6 | L | M | Sparkles under a low-end GPU. | 20 points on `lite`, one call, 1.4 s, additive, no depth write. |
| P4-R7 | M | L | The Natal line names a tree that the 1 s dressing tick has not built yet, or the line is skipped on a slow phone. | The line waits for `state.sets`, which means the set is on; the tree stands within the same tick (Phase 1 builds one site per tick). The window is 20 s from the street layer being in; a slower dressing skips a courtesy line. The owner checks at ship-look. |
| P4-R8 | L | L | Privacy: `place_visit` carries a place id. | `emit` sends nothing without a provider; no personal data (parent R15). |
| P4-R9 | M | M | The first walk of a new player shows a postcard line and the Natal line back to back, with the first-walk hint. | Lines are ranked and spaced 3.4 s apart; the owner confirms the start grant (P4-D16) at ship-look. |
| P4-R10 | M | L | A far place (4 km) behaves badly after a teleport (street layer, people). | Gate step 8 lists any place that fails; no code in this phase depends on the street layer at the place. |

## Deferred findings (parent table)

| Finding | How Phase 4 settles it |
|---|---|
| the `natal-entry` and `postal` states with `play3-fx` created here | Gates item 3: both states, with the cells, clocks (the key table) and steps written out |
| structural-5-7 (`play3-off` extension) | Gates item 3, `play3-off` rows; edit point 6 |
| structural-5-8 (ids) | Ids are used as the parent decodes them; none new |
| structural-5-11 (split very large cells) | The `postal` steps are numbered; the contracts use lists, not one cell |
| impl-4-3 (strings) | Strings: one table; Phase 4 adds one `ui.js` row and six Lines |
| structural-4-14 (one canonical table for `ui.js` rows) | Phase 3 owns it; Phase 4 adds one row there and says no other text |
| "the shared chunk re-baseline" (Phase 3 Bytes rule) | Gates item 5 |

## Pointers for the parent

One line each, added to `play-mobile-v3.md` when this spec is accepted (cited `C-P<n>`):

- C-P1: `createPlay3Walk` takes named arguments `{ walk, hud, project, heightAt, landmarks, sights, ui, wallNow, isVisit, dressing, getFx, onEvent, entry, nowMs, t, lang, M }`: `dressing` is a getter, no `store` (the module singleton), no `dressingDoc` and no `sceneClock` (the Natal line reads `dressing.state.sets`), and no `looked(id)` until Phase 11.
- C-P2: the Natal entry line needs `dress` with `mochila`; with `mochila` alone it does not show. Its window is 20 s from the first tick of the entry with `walk.state.lanes > 0`.
- C-P3: `play3-fx.js` ships `sparkles` and `firework` in Phase 4; `hearts` comes with Phase 7. `createPlay3Fx` also takes `unitsPerM`, and `burst` returns a boolean.
- C-P4: a sight row is `{ id, name, at, osm, r_m?, religious, source, quote }`; rules S1 to S8 replace M14; `ctx.landmarks` and `ctx.lat0`.
- C-P5: the Paço Arquiepiscopal is already the landmark `santa-barbara` (its name is "…e Antigo Paço Episcopal"); the gap table drops it. Fonte do Pelicano and Igreja de São Vicente stay out until a V source is read; the Misericórdia, Terceiros, São Lázaro, Teatro Romano, Frigideiras do Cantinho and Casa dos Crivos are the Phase 4 sights.
- C-P6: the Postais section shows landmarks and sights together (36); Phase 3's counts of 30 and its row count in `check-hud.mjs` change.
- C-P7: the `ui.js` row `Визит: прогресс не сохраняется` stays dropped (Phase 3 B-P3); the visit toast is `ui.visit_line`.
- C-P8: `place_visit` is emitted through `festasEmit` as `{ find: id }`.
- C-P9: the bytes of the `mochila` part are four numbers A to D (Gates item 5); `mochila` ≤ 6 000 B stays replaced by the Phase 3 cap.
- C-P10: the parent's `wallNow` is `festasNow` in `main.js`; `main.js` gains `const M = 1 / METRES_PER_UNIT` and the shared `getFx`; the toast lines of `play3-walk` are ranked and spaced 3.4 s (the HUD queue replaces a line at once for priority 1).
- C-P11: the `/play` walk starts 1 m from the Arco da Porta Nova, so a new player's first walk grants that postcard with a burst; budget runs and gates account for it.
