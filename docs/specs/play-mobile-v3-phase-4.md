# Spec: Play mobile v3, Phase 4 — postcards and sights (`play3-walk.js`, `play3-fx.js`, the Natal entry line)

Status: **Rev. 1, draft for its own EGM review** (Detailed Implementation › Per-phase review rule of [`play-mobile-v3.md`](play-mobile-v3.md) Rev. 5.1). Written 2026-12-01 on `spec/play-v3`. Feature id `braga-074` (next free), branch `feat/play3`. It builds on the accepted [`play-mobile-v3-phase-2.md`](play-mobile-v3-phase-2.md) and [`-phase-3.md`](play-mobile-v3-phase-3.md), both built on `main` (`68977d3`). Where this file and the parent's Phase 4 summary differ, this file wins; the pointers at the end say where.

The owner said "don't ask". Every open choice below takes a default and says so. The code-review graph has no index of this worktree (`get_impact_radius_tool` returned "target not indexed"), so the blast radius below comes from grep of the files named.

## Prerequisites

`git ls-files src/mochila.js src/mochila-store.js src/mochila-rules.js src/mochila-check.js src/dressing.js data/mochila.json data/dressing.json` lists all six, `node --test scripts/mochila.test.mjs` passes, and `npm run verify` passes. Facts of `main` that this spec relies on:

| Fact | Where |
|---|---|
| `visit(save, placeId, ymd) -> boolean` (true on the first visit), `setVisitGuard(isVisit)`, `store.update(fn)` returns `undefined` and writes nothing while the guard is true | `src/mochila-rules.js:56`, `src/mochila-store.js:34-40` |
| `places[id]` is a Lisbon `ymd`; `mochilaModel` lists the landmarks, then `doc.sights`, as `{ id, have, kind: 'landmark' \| 'sight', ymd }` and reads `sight.id` only | `src/mochila-core.js:84-85` |
| badge `passeante` counts every held place; `conhece-braga` (`places-all`) counts landmarks only | `src/mochila-core.js:119-141` |
| the Postais section lists `kind === 'landmark'` only, takes the name and photo from `landmark(id)` | `src/mochila.js:212-216` |
| rule M14 fails on a non-empty `sights`; `mochilaErrors(doc, ctx)` has `ctx = { festasDoc, missionIds, dressingDoc }` | `src/mochila-check.js:105-106` |
| `data/mochila.json` has `ui.entry_natal` and `ui.visit_line` (12 `ui` keys, all Lines), `sources` of three V rows, `sights: []` | `data/mochila.json` |
| `main.js` loads the doc inside the `MOCHILA` block (`loadFestasDoc`), creates the dressing on the first walk entry (`dressingLoad`), and has `sceneClock`, `festasNow`, `festasEmit`, `isVisit` as `() => !!visit` | `src/main.js:152-175`, `:495-501`, `:1608`, `:1644-1658` |
| `debug.play3.draw` sums the dressing only; the frame loop calls `festas?.update(dt); dressing?.update(dt)` | `src/main.js:162-170`, `:2254-2255` |
| `dressing.state.sets` is `[]` until the first 1 s tick, and stays `[]` while `walk.state.lanes` is 0 | `src/dressing.js:142-146`, `:179-181` |
| `festasEmit(name, d)` maps `d.find` to `stop` | `src/main.js:172` |
| festas' own 40 m "visit" check (`VISIT_M`, `dailyCheck('visit', …)`) is separate and stays | `src/festas.js:224-228` |
| `check-hud.mjs`: `PLAY3_STATES`, `PLAY3_CLOCK`, `play3Open`, `runPlay3` (cells phone-p and desktop, language `en` only), `gatePlay3Off` with two passes | `scripts/check-hud.mjs:474`, `:2594-2679`, `:2688-2715` |
| the Phase 3 gate asserts 30 postcards and `moCount(lang, 2, 30)` | `scripts/check-hud.mjs:1893`, `:1937` |

## Overview

Phase 4 gives the walker a postcard for each famous place. Every 0.5 s the walk tests the walker against the 30 landmark centres and the new `sights` points. The first time the walker comes within the radius (40 m for a landmark), the Mochila saves the place, a toast says "Postal novo: <name>", and a non-religious place gets a short burst of sparkles. The same chunk says the Natal line once on a walk entry when the Natal dressing is on. The shared `play3-fx.js` (one `Points` cloud) is built here because the burst needs it first. Six famous places that `landmarks.json` lacks become `sights`.

## Goals and Non-Goals

### Goals

1. **G1** A postcard per landmark and per sight, granted once, at the radius, with one toast and one event `place_visit`.
2. **G2** Six sights with an OSM id and a V source each (Famous places).
3. **G3** The Postais section shows 30 landmarks and the sights.
4. **G4** `play3-fx.js` with `sparkles` and `firework`, 256 points, 1 call, 0 triangles.
5. **G5** The walk-entry Natal line, owned by `play3-walk.js`, once per walk entry, never without the tree that it names.
6. **G6** Nothing is written in a calendar visit; one line says so, once per visit.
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
| P4-D1 | Where `play3-walk` runs | **A lazy chunk created on the first walk entry when `play3` holds `mochila` and the mochila doc loaded and passed the review gate. It uses the doc that `MOCHILA` already loads: `main.js` keeps the `loadFestasDoc(...)` promise as `mochilaDocLoad` and both the install and the walk wait on it. No second fetch. A doc that fails or is unreviewed (no `unreviewed=1`) gives no postcard and no line, as the Mochila gives no sheet.** / the walk loads its own copy (a second fetch and a second review gate that can disagree) / create it at boot (a map-mode tick that has nothing to test) |
| P4-D2 | Radius | **Landmarks: `VISIT_M` (40 m, `festas-core.js:17`). A sight may carry `r_m` from 10 to 40 (default 40). Three sights sit 39 to 42 m from a landmark or another place, so they carry 20 or 25 m (Content). Distance is planar, in metres, from the walker (`walk.position / M`) to the point (`project(lat, lon) / M`).** / 40 m for all (the Misericórdia circle then holds the Sé centre: two postcards for one step) |
| P4-D3 | Tick and order | **0.5 s. At most one grant per tick: the nearest unheld place within its radius. A second place in range is granted on the next tick.** / all in range at once (two toasts in one frame) |
| P4-D4 | While a sheet is open | **The save is written at once. The toast waits in a queue of at most 3 lines and is said when `hud.openId` is null (the festas rule: never `say` while a sheet is open). A fourth line is dropped; the postcard is in the Mochila anyway. The burst plays at once.** / write when the toast shows (a player who closes the tab has no postcard) |
| P4-D5 | Burst | **A non-religious place only (`category !== 'religious'` for a landmark, `religious: false` for a sight). Kind `sparkles`, at the place centre, 6 m above the ground (`heightAt`), 1.4 s. A religious place gets the toast and no burst, and `getFx` is not called, so the cloud is never built for it.** / burst everywhere (a church is not a prize) |
| P4-D6 | Calendar visit | **`isVisit()` true: no `store.update`, no burst, no `place_visit`. When the walker stands inside the radius of an unheld place, one line `ui.visit_line` is said, once per walk entry (a memory flag, not a save field). The Natal line is still said (it states a place, it writes nothing).** / say nothing in a visit (CUJ 11 and D24 want one line) / a postcard that does not save (a toast that lies) |
| P4-D7 | Natal entry line | **Said when, within 10 s of the walk entry, `dressing?.state.sets` holds `natal`. Once per entry (the flag resets when `walk.active` turns false). It needs `dress` as well as `mochila`: with `play3=mochila` alone there is no dressing, so no line (it would name a tree that is not drawn). With `play3=dress` alone `play3-walk` does not exist (D34).** / read `data/dressing.json` and call `setsAt` in `play3-walk` (a second doc and `dressing-core` in a 2 000 B chunk) / a fixed 3 s delay (races the 1 s tick and the street layer) |
| P4-D8 | Who owns the clock | **The wall clock for every write: `lisbonDay(wallNow()).ymd` (`festas-core.js:39`). The scene clock decides only the Natal line, through `dressing.state.sets`.** / the scene clock (a `?now=` link would award a postcard on a date that never was) |
| P4-D9 | Hearts | **Not in this phase.** Hearts need a heart sprite, so a second texture or an atlas shader, and no caller exists until Phase 7. `burst('hearts')` is added there. The pool, the API and `state` are final here.** / a pink round dot now (reads as a bug) / a second material (a second draw call, against the 1-call row) |
| P4-D10 | Sights in Postais | **They share the Postais section with the landmarks: 30 + N slots, `{have} из {total}` over both. The slot icon is `postcard`; the detail shows the name, the date and the source link (host text), and no photo (a sight has none).** / a section "Lugares" (an eighth section, and the Phase 3 gate counts seven) |
| P4-D11 | `passeante` and `conhece-braga` | **Unchanged in code. `passeante` (10 postcards) counts sights too. `conhece-braga` (every landmark postcard) stays on the 30 landmarks, so a sight never gates it.** / sights gate it (a closed church would block the badge) |
| P4-D12 | Postal toast text | **`t('Новая открытка: {name}')`, a `ui.js` row (parent table). The visit line is `ui.visit_line` of the doc, the one home of that text (Phase 3 dropped its `ui.js` row). The name is the localized landmark `name` (`name_pt` in pt and en, `name_ru` in ru) or `L(sight.name)`.** / a new `ui` key (M3 holds exactly 12) |
| P4-D13 | Sight id rule | **A sight id is kebab-case, unique, and never a landmark id (the save is keyed by one namespace).** / prefix `s:` (changes the key format of a shipped save shape) |
| P4-D14 | Unreviewed text | **The six sight names are Lines with `reviewed: false`. The doc review gate already covers them (`check:pt` reads `mochila.json`). No new gate.** |

## CUJs

1. **First visit to the Arco da Porta Nova (CUJ 6 of the parent, non-religious form).** The walker has no postcard. At 45 m nothing happens. At 35 m the toast reads "Postal novo: Arco da Porta Nova". Sparkles rise above the arch for 1.4 s. `places['arco-porta-nova']` holds today. The Postais slot is held and its detail shows the photo.
2. **The Sé (religious).** Same walk. The toast, the save, no burst, no cloud.
3. **A sight.** The walker stands 20 m from the Casa dos Crivos. The toast reads "Postal novo: Casa dos Crivos". Sparkles. In the Mochila the slot opens with the name, the date and "visitbraga.travel".
4. **A second pass.** The walker comes back. No toast, no write, no event.
5. **A sheet is open.** The player opens the Mochila and the walker is moved into a radius. The save changes, the toast waits. When the sheet closes, the line shows within 1 s.
6. **A visit (CUJ 11).** "Go there" › Braga é Natal on 30 November. On entry the Natal line shows once. The walker passes the Sé: no postcard line, one "Visita: o progresso não fica guardado", once. `braga-mochila-v1` does not change.
7. **Natal entry (G5).** `/play?play3=1&unreviewed=1` on 10 December: "Braga é Natal: a árvore está na Praça da República." shows once. `play3=dress` alone: nothing. `play3=mochila` alone: no line, postcards still work. A walk exit and re-entry says it again once.
8. **Flag off.** No request for `play3-walk` or `play3-fx`, `__braga.play3` undefined.

## Contracts

### `play3-walk.js` (lazy chunk, no `three`)

```text
// src/play3-walk.js  imports: ./mochila-store.js (store, setVisitGuard), ./mochila-rules.js (visit), ./festas-core.js (lisbonDay)
export const TICK_S = 0.5, ENTRY_WINDOW_S = 10, QUEUE_MAX = 3, VISIT_R = 40, BURST_Y_M = 6;
export function nearestPlace(places, x, z, held) -> place | null      // pure
createPlay3Walk({ walk, hud, project, heightAt, landmarks, sights, ui, sceneClock, wallNow, isVisit,
                  dressing, getFx, onEvent, t, lang, M }) -> { update(dt), state, dispose() }
```

- `places` is built once: for each landmark `{ id, x, z, r: 40, religious: category === 'religious', name }` and for each sight `{ id, x, z, r: r_m ?? 40, religious, name: L(sight.name) }`. `x, z` are metres: `project(lat, lon).x / M`. `M` is the world units per metre (`1 / METRES_PER_UNIT`, as `festas.js:22`).
- `nearestPlace(places, x, z, held)`: the place with the smallest distance among those with `!held.has(id)` and `d <= r`; ties go to the lower index; no allocation; `null` when none.
- `ui = { entry_natal, visit_line }` (Lines), `t` is `i18n.t`, `lang` is `i18n.language`, passed in so the file imports no DOM module and a node test can load it. `L = (l) => l[lang] || l.en || ''`.
- `dressing` is a getter `() => dressing` (the object of `createDressing` or null). `getFx` is `() => fx | null`.
- The first statement is `setVisitGuard(isVisit)` (Phase 2 P2-D9, A-P10). The module has no other write path.
- `held` is a `Set` of ids from `store.read().places` (own keys) at create, and gets each granted id. It is not re-read per tick.
- `update(dt)`:

```text
if (!walk.active) { entered = false; visitSaid = false; return; }
if (!entered) { entered = true; entryT = 0; entrySaid = false; }
queueFlush();                                    // says the head line when hud.openId == null
t += dt; if (t < TICK_S) return; t -= TICK_S;
entryT += TICK_S;
if (!entrySaid && entryT <= ENTRY_WINDOW_S && dressing()?.state.sets.includes('natal')) { entrySaid = true; state.entry++; say(L(ui.entry_natal)); }
const p = nearestPlace(places, walk.position.x / M, walk.position.z / M, held); if (!p) return;
if (isVisit()) { if (!visitSaid) { visitSaid = true; state.visitLine++; say(L(ui.visit_line)); } return; }
const ok = store.update((s) => visit(s, p.id, lisbonDay(wallNow()).ymd));
if (ok !== true) return;                          // undefined: the guard refused, false: held elsewhere
held.add(p.id); state.granted++;
say(fill(t('Новая открытка: {name}'), { name: p.name }));
if (!p.religious) getFx()?.burst('sparkles', p.x * M, heightAt(p.x * M, p.z * M) + BURST_Y_M * M, p.z * M);
onEvent('place_visit', { find: p.id });
```

- `say(text)` pushes to the queue (max 3) when `hud.openId` is set, else calls `hud.say(text, { priority: 1, ms: 3200 })`. `queueFlush` pops one line when no sheet is open. `fill` replaces `{name}`.
- In a visit the Natal line uses the same `say`. `visitSaid` and `entrySaid` are memory flags, never saved (the save has `seen.visit`, which the visit guard would refuse anyway, and a flag per entry is the rule of D24 "one toast").
- A grant happens while the walker teleports too (calendar "Go there" lands inside a radius: the postcard is real, the walker stands there).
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
| `firework` | 64 / 32 | 2.2 s | 9, 0 | -3 | `0xffd36b` (Phase 8 may pass a colour) |

- One `THREE.Points` named `play3-fx` with a 256-point `Float32Array` for position, velocity, colour and age. `PointsMaterial`: `size 0.3 * unitsPerM`, `sizeAttenuation true`, `transparent`, `depthWrite false`, `blending AdditiveBlending`, `fog false`. `frustumCulled = false`, `castShadow = receiveShadow = false`. A round soft dot from a 32 px `CanvasTexture` built at the first burst.
- **Lazy object.** The mesh and the texture are created at the first accepted burst, not at `createPlay3Fx`. Under `reducedMotion` `burst` returns false, builds nothing and the scene never holds `play3-fx`.
- `burst`: writes `n` points at `(x, y, z)` with a random unit direction (a seeded `Math.random` is fine; no test pins the angles), speed spread ±30 %. The pool is a ring: when no free slot is left the oldest point is recycled, so 256 is a hard ceiling. `update(dt)` ages and moves only the live points, hides a point at its life, writes `geometry.setDrawRange(0, high)` and sets `visible = live > 0`.
- `state.draw` is `{ calls: 1, tris: 0 }` while a point lives and `{ calls: 0, tris: 0 }` otherwise. `state.live` is the live count.
- `dispose()` removes the mesh and disposes the geometry, material and texture.

### `main.js` wiring

- Keep the doc promise: `const mochilaDocLoad = MOCHILA ? import('./festas-store.js').then(m => m.loadFestasDoc({ ... })) : null;` and use it in the existing `Promise.all` of the install (no behaviour change there).
- Declare `let play3Walk = null, play3WalkLoad = null, play3Fx = null, fxMod = null;`. The shared helper from the parent: `const getFx = () => (fxMod ? (play3Fx ??= fxMod.createPlay3Fx({ scene, reducedMotion, lite: LITE, unitsPerM: M })) : null);`. `M` is the units-per-metre constant of `main.js` (`1 / METRES_PER_UNIT`, import at `main.js:8`).
- In the walk `onEnter`, beside the dressing line: `if (MOCHILA && !play3WalkLoad) play3WalkLoad = Promise.all([mochilaDocLoad, import('./play3-walk.js'), import('./play3-fx.js'), dressingLoad ?? null]).then(([r, w, f]) => { fxMod = f; if (!r?.doc) return; play3Walk = w.createPlay3Walk({ ... }); }).catch((e) => { play3Walk = null; console.warn('[braga] play3 walk off', e); });`. A failure leaves the part off and the Mochila sheet unaffected.
- `sights` is `r.doc.sights`; `landmarks` is the localized array of `main.js:202`. `dressing: () => dressing`. `onEvent: festasEmit` (so `place_visit` carries `{ find: id }`, mapped to `stop`).
- Frame loop after `dressing?.update(dt)`: `play3Walk?.update(dt); play3Fx?.update(dt);`.
- `debug.play3` gains `get walk() { return play3Walk; }`, `get fx() { return play3Fx; }`; `draw` sums the dressing and `play3Fx?.state.draw`. This makes the `--expect-play3` poll wait out a live burst (the stable-three-polls rule).
- Main entry: +1 000 B gzip at most (measured in Gates).

### `data/mochila.json` and the sight rules

A sight row: `{ id, name: Line, at: [lat, lon], osm: 'w160362963', r_m?, religious: bool, source: '<V source id>', quote: '<one quote of the page>' }`. `sources` gains `visitbraga-monumentos` and `visitbraga-crivos` (V, `read_on` the date of the builder's re-read, `quote`).

`mochila-check.js`: rule M14 is replaced by S1–S8; `ctx` gains `landmarks` (rows `id`, `lat`, `lon`); `check-play3.mjs` reads `data/landmarks.json` into it (its pinned `summary` gains `sights: n`).

| Rule | Fails when |
|---|---|
| S1 | a sight `id` is not kebab-case, repeats, or is a landmark id |
| S2 | `name` is not a Line (and M3, M4 read it as a Line of the file) |
| S3 | `at` is not two finite numbers, or is more than 1 500 m from the `se-braga` centre (planar, as `planeM`) |
| S4 | `osm` does not match `/^[nwr][1-9][0-9]*$/` |
| S5 | `source` is not the id of a `V` row of `sources`, or `quote` is empty |
| S6 | `r_m` is present and is not a number from 10 to 40; `religious` is not a boolean |
| S7 | the count is above 12 (Limits, Backpack) |
| S8 | two places (landmarks and sights) have centres less than 35 m apart |

M10 to M13 are untouched. `ICONS`/`doc.icons` need no new id (`postcard` exists).

### `mochila.js` (Postais)

Edit `src/mochila.js:212-216`: `places = model.places` (no `kind` filter); the name is `landmark(id)?.name` for a landmark and `L(sight.name)` for a sight (`doc.sights.find`). The photo block runs for a landmark with an image only. For a sight the detail adds `a.mo-src` with `href = doc.sources[source].url` (secure URL rule of the Phase 3 `secure()`), text `host(url)`. The grid column and slot rules are unchanged. The section header total is 30 + N. `mochila.js` grows by at most 400 B gzip.

### Saves, events, strings

- Writes: only `store.update((s) => visit(s, id, ymd))` from `createPlay3Walk`, after `setVisitGuard(isVisit)`. A source test asserts that `play3-walk.js` contains no `localStorage` and no `setItem` (the store is the one owner, A-P5 of Phase 2).
- Event `place_visit` (`events.js` header and `scripts/events.test.mjs`): `stop` = the place id; other keys null. Emitted once per grant, never in a visit.
- Strings: see Strings.

## Famous places

The owner asks for "really amazing and famous places". The 30 landmarks already hold the best known (Bom Jesus, Sameiro, Sé, Arco da Porta Nova, Theatro Circo, Torre de Menagem, Tibães, Biscainhos, Termas Romanas, Fonte do Ídolo and the rest of `data/landmarks.json`, checked 2026-12-01). The gap list is the official monuments page [visitbraga.travel/highlights/monumentos](https://visitbraga.travel/highlights/monumentos/) (V, read 2026-12-01) minus `landmarks.json`, plus the places the repo already draws.

**Status rule (parent, Content).** V: the page was read and the claim stands on it. A Wikipedia page is V only without a "no sources" tag; a tag of partial sources moves it to P here. OSM ids come from Nominatim (`nominatim.openstreetmap.org`, 2026-12-01) and from `cities/braga.json` and `data/pois.json`. The page text below was read through a page summariser; **the builder reads each page again, copies the exact sentence into `quote`, and a row that fails leaves the data (parent R12).**

Sights built in this phase (six). Coordinates are the OSM centre.

| id | Place | OSM | Centre (lat, lon) | `r_m` | Religious | Source (V) and the claim it backs |
|---|---|---|---|---|---|---|
| `misericordia` | Igreja da Misericórdia | `w160362963` | 41.550344, -8.427013 | 20 | yes | `visitbraga-monumentos`: "A Igreja da Misericórdia integra um dos mais consideráveis legados do período renascentista na cidade." It stands 42 m from the Sé centre |
| `terceiros` | Igreja dos Terceiros de São Francisco | `w131237824` | 41.551702, -8.424453 | 40 | yes | `visitbraga-monumentos`: the chancel "decorada com azulejos azuis e brancos do século XVIII" |
| `sao-lazaro` | Igreja de São Lázaro | `w108323630` | 41.546532, -8.421502 | 40 | yes | `visitbraga-monumentos`: "O novo templo resultou de um projeto do arquiteto lisboeta José Maia dos Santos." |
| `teatro-romano` | Teatro Romano do Alto da Cividade | `w170679509` | 41.546462, -8.430059 | 25 | no | `visitbraga-monumentos`: "Um achado raro e valioso no panorama arqueológico nacional." It stands 39 m from the Termas Romanas centre |
| `frigideiras-cantinho` | Ruínas Romanas das Frigideiras do Cantinho | `n1786148942` (the restaurant node, `data/pois.json`; the ruins lie inside) | 41.55009, -8.42518 | 20 | no | `visitbraga-monumentos`: the remains "podem ser observados in situ, através de um pavimento em vidro". It stands 41 m from the Coimbras centre |
| `casa-crivos` | Casa dos Crivos | `n7856839385` | 41.55039, -8.42351 | 40 | no | `visitbraga-crivos` (https://visitbraga.travel/highlights/espacos-culturais/casa-dos-crivos/): "É exemplar único de uma tipologia habitacional com atributos arquitetónicos dos séculos XVII e XVIII." The page marks it "Temporariamente encerrada": the postcard is for the outside, and the data states no opening |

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
| Mamoa de Lamas, Balneário Pré-Romano, Castro do Monte da Consolação, Sete Fontes, Falperra, Santa Marta | — | Outside the walk area (parent) | — |

Counts: 30 landmarks + 6 sights = 36 postcards. Limits row Backpack: "30 landmarks and the sights" (S7 caps the sights at 12).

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

The postcard toast is the only new `ui.js` row (the Phase 3 test of `ui.js` rows gains it). Toasts follow the festas rule (priority 1, 3 200 ms). pt-PT review is the parent's ship-text gate: this phase adds text, so it ships at ship-text with Phases 2 and 3.

## Files (the write allowlist)

| File | Change | Why |
|---|---|---|
| `src/play3-walk.js` | new, lazy | `createPlay3Walk`, `nearestPlace` |
| `src/play3-fx.js` | new, lazy | `createPlay3Fx` |
| `src/main.js` | edit | the doc promise, lazy imports on walk entry, `getFx`, `debug.play3` getters and `draw`, frame loop |
| `src/mochila.js` | edit | Postais lists sights |
| `src/mochila-check.js` | edit | M14 becomes S1 to S8, `ctx.landmarks` |
| `data/mochila.json` | edit | six `sights`, two `sources` rows |
| `src/locales/ui.js` | edit | the one row |
| `src/events.js`, `scripts/events.test.mjs` | edit | `place_visit` |
| `scripts/check-play3.mjs` | edit | pass `landmarks` into `checkMochila`, summary `sights` |
| `scripts/mochila.test.mjs` | edit | S1 to S8 cases (M14 case replaced), Postais source test, `ui.js` row |
| `scripts/play3-walk.test.mjs`, `scripts/play3-fx.test.mjs` | new | Gates 1 |
| `scripts/check-hud.mjs` | edit | `PLAY3_STATES`, `PLAY3_CLOCK`, `runPlay3` cells, `gatePostal`, `gateNatalEntry`, `gatePlay3Off` rows, the two Phase 3 counts of 30 |
| `docs/specs/play-mobile-v3.md`, `docs/specs/play-mobile-v3-phase-3.md` | pointer lines | Pointers |
| `docs/evidence/play-mobile-v3/phase-4.json`, `shots/postal.*.png`, `phase-4-walk-<pair or triple>-<ref\|play3>.txt` | new, `git add -f` | proof |
| `src/EGM.md`, `feature_list.json`, `claude-progress.md` | edit | one entry `braga-074` |

This table is the write allowlist. Not touched: `src/walk.js`, `src/people.js`, `src/hud.js`, `src/dressing*.js`, `src/festas*.js`, `src/mochila-core.js`, `src/mochila-rules.js`, `src/mochila-store.js`, `perf/budgets.json`, `vite.config.js`, `vercel.json`, `public/sw.js`.

`check-hud.mjs` edit points (symbols; line numbers are `main` `68977d3`):

| # | Symbol | Edit |
|---|---|---|
| 1 | `PLAY3_STATES` (`:474`) | add `'postal'`, `'natal-entry'` |
| 2 | `PLAY3_CLOCK` (`:2593`) | `postal`: `['2026-10-14T12:00:00+01:00', 'day']` (no festival, so no blocker or dressing near the Praça); `natal-entry-1`: `['2026-12-10T18:30:00+00:00', 'night']`; `natal-entry-4`: `['2026-05-13T12:00:00+01:00', 'night']`; `postal-visit`: `['2026-11-30T12:00:00+00:00', 'day']` |
| 3 | `runPlay3` (`:2675`) | the cell filter becomes: `play3-off` and `dress-natal` as today; `postal` and `natal-entry` run at (`phone-p`, `pt`), (`phone-p`, `en`), (`phone-p`, `ru`) and (`desktop`, `en`) |
| 4 | `gatePlay3Off` (`:2688`) | pass 1 and pass 2: no request matching `/play3-(walk\|fx)/`, `getObjectByName('play3-fx') === undefined`; pass 2 also `__braga.play3.walk === null` and `__braga.play3.fx === null` |
| 5 | `:1893`, `:1937` | the postcard total reads `landmarks.length + MO_DOC.sights.length` (36), the row count follows |

## Gates

1. **Unit tests** (`npm test`).
   - `play3-walk.test.mjs`: `nearestPlace` (nearest, held skipped, own `r`, none in range, no allocation); the tick with fakes: a grant writes `places[id]` with the Lisbon day of `wallNow` (not of `sceneClock`), one `place_visit`, one toast, one grant per tick with two in range; a religious place never calls `getFx`; a sight with `religious: false` calls it once with `'sparkles'`; `isVisit` true gives no write, no burst, no event and `visitLine === 1` after ten ticks; the guard (`setVisitGuard`) refuses a direct `store.update` while `isVisit` is true; a sheet open queues up to 3 lines and drops the fourth, and `hud.say` is called only when `hud.openId` is null; the Natal line: said once inside 10 s when `sets` gains `natal`, not after 10 s, not without `dressing`, again after `walk.active` goes false and true; a source test that the file has no `localStorage`, `setItem` or `three`.
   - `play3-fx.test.mjs`: `burst` counts (40 desktop, 20 `lite`), the ring cap at 256 after 7 bursts, `update` ages points to zero and `state.draw` goes `{1,0}` to `{0,0}`, `reducedMotion` gives false and no mesh in the scene, the mesh is built at the first burst, `dispose` removes it.
   - `mochila.test.mjs`: S1 to S8 each fail on a fixture and pass on the shipped file; the shipped file holds 6 sights with an OSM id and a V source each; the model lists 36 places; `conhece-braga` ignores sights, `passeante` counts them; the `ui.js` row exists in pt, en, ru; Postais renders a sight slot (a jsdom-free check of the model and of the source of `mochila.js`).
   - `events.test.mjs`: `place_visit`.
2. `node scripts/check-play3.mjs` and `--strict` exit 0 and print `sights: 6`. `npm run check:pt` runs with the new Lines (local LanguageTool; the exceptions go to `data/lt-exceptions.json`).
3. **Gate states** (`node scripts/check-hud.mjs`, the cells of edit point 3), each step an `ok(...)` with the step id:

   `postal` (`/play?play3=mochila&hud=2&festas=1&learn=1&unreviewed=1`, clock `postal`, empty save). A **bearing helper** finds a free point at distance d from a centre by `walk.free`, trying bearings 0°, ±30°, … until one is free (a fault if none).
   1. 45 m from the Sé centre: after 1.2 s no toast, `places` has no `se-braga`, `walk.state` unchanged. At 35 m: the toast text equals the language row (`Postal novo: Sé de Braga`, ru `Новая открытка: …`), `places['se-braga']` is 20261014, `__braga.play3.fx === null` (no burst for a religious place).
   2. Arco da Porta Nova at 35 m: toast; within 0.3 s `fx.state.draw` is `{ calls: 1, tris: 0 }` and `__braga.play3.draw.calls` includes it; at 2.2 s it is `{ 0, 0 }` and `getObjectByName('play3-fx').visible === false`; `fx.state.live <= 256`.
   3. Reduced motion (`page.emulateMedia({ reducedMotion: 'reduce' })` before `goto`; `main.js:55` reads it at load): the Arco gives the toast and the save, `fx.state.draw.calls === 0`, `getObjectByName('play3-fx') === undefined`.
   4. A second pass: move away to 80 m, return to 35 m: no toast, `play3.walk.state.granted` unchanged, one `place_visit` per grant in total (a `p3d:event` listener).
   5. A sight: `casa-crivos` at 20 m: toast with the sight name in the language, `places['casa-crivos']`, burst, event `stop: 'casa-crivos'`. `misericordia` honours `r_m` 20: at 25 m past the church, on the line from the Sé centre through the church centre (so over 40 m from the Sé), no toast; at 15 m, the toast.
   6. A sheet open: `hud.open('mochila', …)`, move into a new radius: `places` changes at once, no toast text while `hud.openId === 'mochila'`; after `hud.close('mochila')` the toast shows within 1 s.
   7. The sheet: B opens it; Postais header shows `{held} из 36`; the `casa-crivos` slot detail has the name, the date and `a.mo-src` with text `visitbraga.travel`, and no `img`.
   8. Reach all: for each of the 36 places find a free point within `r - 2` m of the centre (a spiral of 2 m steps over `walk.free`), teleport, wait one tick: at the end `Object.keys(places).length === 36` (the list of places with no free point goes to the evidence and fails the step) and `place_visit` fired 36 times. Run at `phone-p`, `en` only (the other cells run steps 1 to 7).
   9. `postal-visit` (a map-mode page, clock `postal-visit`; the calendar item click of `check-hud.mjs:2409-2416`, "Go there" on `braga-e-natal`): the walk starts; the Natal line shows once; teleport 35 m from the Sé: `ui.visit_line` shows once, `braga-mochila-v1` and `braga-mochila-v1-bad` are `null` in `localStorage`, `play3.walk.state.granted === 0`; a second pass near the Sé adds no second visit line. After the visit ends and a normal walk starts, the Sé grants.

   `natal-entry` (`&hud=2&festas=1&learn=1&play3=dress,mochila&unreviewed=1`):
   1. Clock `natal-entry-1`: within 10 s the toast equals `entry_natal` in the language; `play3.walk.state.entry === 1`; at 15 s still 1.
   2. `walk.stop()` and the walk start of `walk.js:697`: the line shows again, `entry === 2`.
   3. `&play3=dress` alone: `__braga.play3.walk === null`, no request for `play3-walk`, no toast.
   4. `&play3=mochila` alone: after 12 s `entry === 0`, no toast, a postcard step still grants (the Sé).
   5. Clock `natal-entry-4` (13 May): `entry === 0`.
   6. The visit form is step 9 of `postal`.

   `play3-off` (rows added, edit point 4): requests, scene object, getters as listed.
4. **Budgets** (`perf/budgets.json` unchanged; no limit rises).
   - Gate 1: the `postal` steps 2 and 3 above read `fx.state.draw` against the row "shared burst: 1 call, 0 triangles, 256 points".
   - Gate 2, each with a reference run (`--query hud=2&festas=1&learn=1&unreviewed=1` and no `play3`): `p-day` (`--date 2026-05-13T12:00+01:00 --time day`, `--query play3=1&hud=2&festas=1&learn=1&unreviewed=1`, no `--expect-play3`: nothing draws) and `p-natal` (`--date 2026-12-10T18:30+00:00 --time night`, with `--expect-play3`). Gate 3, each with a reference run: `praca-republica` × `p-natal` and `avenida-central` × `p-natal`. These two poses lie within 40 m of the landmarks `praca-republica` and `avenida-central` (civic and street, non-religious), so the fresh profile of the probe takes a postcard and a burst at the start; the `--expect-play3` poll waits for three equal `draw` reads one second apart, and `draw` now includes `fx`, so it waits out the 1.4 s burst. The São João pairs and `se-braga` × `p-enterro` are not run: Phase 4 changes nothing at those scenes (Phases 8 and 10 run them).
   - Command shape (the `--date` and `--time` of the table in the parent): `node scripts/check-walk.mjs --budget only --query "play3=1&hud=2&festas=1&learn=1&unreviewed=1" --expect-play3 --site praca-republica --date 2026-12-10T18:30+00:00 --time night | tee docs/evidence/play-mobile-v3/phase-4-walk-praca-republica_p-natal-play3.txt`, and the same without `play3=1` and `--expect-play3` for `-ref.txt`.
   - Phase gates 5 does not apply (no `walk.js` or `people.js` edit).
5. **Chunk re-baseline** (the shared chunk). `play3-walk.js` and `mochila.js` both import `mochila-store.js` and `mochila-core.js`, so the bundler moves them into a shared chunk and the measured size of `mochila.js` falls. The Phase 3 number (`mochila_chunk_built` 6 213 B, ceiling X 7 690 B, cap 8 463 B, `docs/evidence/play-mobile-v3/phase-3.json`) was one file. Rule:
   - Run `npm run build`. Read the built files in `dist/static` (A-P16). `gzip -9 -c dist/static/<file> | wc -c` for each file that the browser requests under `play3=mochila&hud=2&festas=1&learn=1&unreviewed=1` and not under no flag (the URL lists of `play3-off` pass 1 and of the `postal` state). A chunk that no-flag festas also requests (for example `festas-core`) counts nowhere.
   - Four sums go to `phase-4.json` `bytes_gzip_9`: **A** = every such file except `play3-walk`, `mochila-rules` and `play3-fx` (the sheet, `mochila-icons`, the shared core and store chunk): at most 8 463 (the Phase 3 cap); Phase 4 grows `mochila.js` by at most 400 B, and the evidence records A before and after the Phase 4 edits (a first build of the Phase 3 tree with the walk import stubbed, then the real one). **B** = `play3-walk.js` alone: at most 2 000. **C** = `mochila-rules.js`: at most 1 101 (the Phase 2 ceiling). **D** = `play3-fx.js`: at most 1 500.
   - The sum A + B + C + D is printed as information (at most 13 064), not as a new limit. If B or D is over, the cut order is: the visit-line queue (keep one slot), the `lite` branch of `burst`, the `firework` kind (Phase 8 adds it back). If A is over, the Phase 3 cut list of its Bytes rule applies first. The owner may restate a limit; the builder does not.
   - Main entry: `npm run build`, `gzip -9 -c` of the entry before and after: at most +1 000 B.
6. `npm run verify` passes.
7. Evidence in `docs/evidence/play-mobile-v3/phase-4.json` and the screenshots (`postal.phone-p.en.png`: the toast over the Arco with sparkles; `postal.mochila.phone-p.pt.png`: Postais with held sights). Every screenshot is read (Read) before the report. All with `git add -f`.

## Risks

| # | Sev | Lik | Risk | Mitigation |
|---|---|---|---|---|
| P4-R1 | M | M | A sight centre is wrong (an OSM centroid of a church, a restaurant node for the ruins), so the postcard fires from the wrong street. | S3 and S8; gate step 8 teleports to every place; the owner walks it at ship-look; a fix is a data edit (`at`, `r_m`). |
| P4-R2 | M | M | The visitbraga quotes are not on the page as written here (a summariser read them). | The builder reads each page again, copies the exact text; a failing row leaves the data (parent R12). |
| P4-R3 | M | L | The probe starts inside a radius, so a burst changes `draw` during the sample. | `draw` includes `fx`; the existing stable-three-polls rule waits it out; a reference run shows if the scene owns a failure. |
| P4-R4 | L | M | A stale `held` set when the save changes in another tab. | Accepted: the worst case is one repeated `visit()` that returns false, with no toast. |
| P4-R5 | M | M | The two chunks that share the store change the Phase 3 byte number. | Gates, item 5: A, B, C, D measured, no limit raised. |
| P4-R6 | L | M | Sparkles under a low-end GPU. | 20 points on `lite`, one call, 1.4 s, additive, no depth write. |
| P4-R7 | M | L | The Natal line names a tree that the 1 s dressing tick has not built yet. | The line waits for `state.sets`, which means the set is on; the tree stands within the same tick (Phase 1 builds one site per tick). The owner checks at ship-look. |
| P4-R8 | L | L | Privacy: `place_visit` carries a place id. | `emit` sends nothing without a provider; no personal data (parent R15). |

## Deferred findings (parent table)

| Finding | How Phase 4 settles it |
|---|---|
| the `natal-entry` and `postal` states with `play3-fx` created here | Gates item 3: both states, with the cells, clocks and steps written out |
| structural-5-7 (`play3-off` extension) | Gates item 3, `play3-off` rows; edit point 4 |
| structural-5-8 (ids) | Ids are used as the parent decodes them; none new |
| structural-5-11 (split very large cells) | The `postal` steps are numbered; the contracts use lists, not one cell |
| impl-4-3 (strings) | Strings: one table; Phase 4 adds one `ui.js` row and six Lines |
| structural-4-14 (one canonical table for `ui.js` rows) | Phase 3 owns it; Phase 4 adds one row there and says no other text |
| "the shared chunk re-baseline" (Phase 3 Bytes rule) | Gates item 5 |

## Pointers for the parent

One line each, added to `play-mobile-v3.md` when this spec is accepted (cited `C-P<n>`):

- C-P1: `createPlay3Walk` takes `dressing: () => dressing` and no `store` or `dressingDoc` (the store is the module singleton; the Natal line reads `dressing.state.sets`), and it has no `looked(id)` until Phase 11.
- C-P2: the Natal entry line needs `dress` with `mochila`; with `mochila` alone it does not show.
- C-P3: `play3-fx.js` ships `sparkles` and `firework` in Phase 4; `hearts` comes with Phase 7.
- C-P4: a sight row is `{ id, name, at, osm, r_m?, religious, source, quote }`; rules S1 to S8 replace M14; `ctx.landmarks`.
- C-P5: the Paço Arquiepiscopal is already the landmark `santa-barbara` (its name is "…e Antigo Paço Episcopal"); the gap table drops it. Fonte do Pelicano and Igreja de São Vicente stay out until a V source is read; the Misericórdia, Terceiros, São Lázaro, Teatro Romano, Frigideiras do Cantinho and Casa dos Crivos are the Phase 4 sights.
- C-P6: the Postais section shows landmarks and sights together (36); Phase 3's counts of 30 in `check-hud.mjs` change.
- C-P7: the `ui.js` row `Визит: прогресс не сохраняется` stays dropped (Phase 3 B-P3); the visit toast is `ui.visit_line`.
- C-P8: `place_visit` is emitted through `festasEmit` as `{ find: id }`.
- C-P9: the bytes of the `mochila` part are four numbers A to D (Gates item 5); `mochila` ≤ 6 000 B stays replaced by the Phase 3 cap.
