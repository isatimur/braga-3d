# Spec: Play mobile v3, Phase 2 — Mochila core, store, data

Status: **Rev. 5.1 — accepted at the EGM cap (5 rounds).** Round 5 (`docs/egm-review/play-mobile-v3-phase-2-round5.md`): 0 Blockers; Major P2-5-2 FIXED (the `souvenirWords` test uses a fixed fixture glossary); Major P2-5-1 CONTESTED (`palavras-100` is reachable after Phase 5, parent `:755`, 117 glossary entries; Phase 5 owns `n` if it ships fewer); Nit `open_map` pt now "Mostrar no mapa" (matches `ui.js:275`); the other round 5 Nits are open and go to the builder. Before that: **Rev. 5, after EGM round 4** (Detailed Implementation › Per-phase review rule of [`play-mobile-v3.md`](play-mobile-v3.md) Rev. 5.1). Written 2026-11-30 on `spec/play-v3` at main `90ae44e`. This spec file itself changes no source file; the build changes the files in "Files". Where it differs from the parent after the review, this file wins, and the builder adds the one-line pointers listed in "Pointers for the parent".

Ids from the parent carry its name ("parent D7"). Finding ids are `<reviewer>-<round>-<n>` (`impl` = implementation_readiness); the parent table says what each finding is. Round-1 findings are `F1` to `F20` in `docs/egm-review/play-mobile-v3-phase-2-round1.md`; `docs/egm-review/play-mobile-v3-phase-2-round1-resolution.md` says how each was settled. Round 2 is `docs/egm-review/play-mobile-v3-phase-2-round2.md`; its answers are in `docs/egm-review/play-mobile-v3-phase-2-round2-resolution.md`.

Round 3 is `docs/egm-review/play-mobile-v3-phase-2-round3.md`; its answers are in `docs/egm-review/play-mobile-v3-phase-2-round3-resolution.md`. Round 4 is `docs/egm-review/play-mobile-v3-phase-2-round4.md`; its answers are in `docs/egm-review/play-mobile-v3-phase-2-round4-resolution.md`.

Rev. 5 (2026-11-30): the visit-guard rule names Phase 11 (its Look grant runs in `createPlay3Walk`, and its visit variant of `dress-natal-item` proves the refusal); the store also skips the `-bad` copy while the guard is true, so "no write in a visit" has no exception for this save; after the `finds[].icon` cut Phase 3 still reads the icon by key from `doc.finds`; cut (1) is said to help this phase's own ceiling only; `icon_v` rises when an image is added or replaced; Pointer 4 names the 12 `ui` keys; the Overview has a problem statement; a note says Phase 4 re-baselines the shared chunk. The stand-in headers say Rev. 5.

Rev. 4 (2026-11-30): `doc.books` is pinned (exactly `caderneta`, `guia`, `mapa`, in that order, shape `{ id, icon }`, rule M5) and `model.books` follows it, so Phase 3 reads books by id; Phase 3 adds its icon rule inside the `checkMochila` adapter as notices and errors, never warnings, so `check-play3 --strict` and `scripts/dressing.test.mjs` stay green (the "does not change" claim below is qualified); the Gate 5 criterion is a diff test that can pass (`main.js:124` already holds `'mochila'`); the second `play3-off` pass is Phase 3's and has its own assert list; the 6 000 B figure is placed where the parent holds it; pointer owners are named; the cut list no longer names `books` icons.

Rev. 3 (2026-11-30): the byte ceilings are measured, not guessed: a stand-in of the planned core and store was built and gzipped with `rolldown` (Gates, item 5); the writer rules move to their own file `mochila-rules.js` so that Phase 3's chunk does not carry them (P2-D11); the visit guard is wired in each writer's install, and Phase 4's visit step proves it (P2-D9); a null `caderneta.festas` gives `stamps.sets` `[]`; `sorteTap` and `grant` define every return value and validate `year`; the Files table is the full write allowlist; `ui` gains `no_caderneta`; the file gains `icon_v` (cache version of the icon images); the other round-2 Nits are in the places named in the resolution file.

Rev. 2 (2026-11-30): F1 `normPt` is defined in `mochila-core.js`; F2 the 34 icon ids are listed here; F3 the planned-set message is a notice, so `--strict` stays green; F4 the check has three exports and an adapter; F5 every model field has a source; F6 `badgesFor(model, doc)` with pinned order; F7 a souvenir year is the festival season; F8 points need a strictly later day; F9 the store refuses writes in a visit; F10 and F11 a measure-first step with a `rolldown` command and a cut list; F12 the three `hash01` pins were recomputed in node and hold; F13 and F14 the errand id and the three source rows name their origin; F15 to F20 the Nits.

## Overview

Problem. The Mochila needs rules that a bug can ruin silently: one point per pet per day, a night that ends at 08:00, a souvenir per festival season, and no write at all in a visit. A UI cannot show a wrong count with confidence until those rules and the save are tested alone. So the model, the rules and the save land first, with no screen, and Phase 3 draws the sheet on top of code that already passes its tests.

Phase 2 builds the part `mochila` with no UI. It adds four things: the pure model and save cleaning (`mochila-core.js`), the pure writer rules (`mochila-rules.js`), the one save with its one owner (`mochila-store.js`), and the data file (`data/mochila.json`) with every pt-PT, en and ru line that Phases 2 and 3 show. It also adds the node-only content check (`mochila-check.js`) and the tests.

Nothing in `main.js`, `hud.js` or any lazy chunk imports these files in Phase 2. The player sees no change. Phase 3 puts the sheet on top.

## Goals and Non-Goals

### Goals

| # | Goal | Measure |
|---|---|---|
| G1 | One save, `braga-mochila-v1`, that survives bad JSON, a wrong version, blocked storage and a hand-edited value. | `scripts/mochila.test.mjs`, cases in Gates |
| G2 | One pure `mochilaModel` that reads the other saves and never parses them. | A test with every source `null` and one with full fixtures; the festas, learn, missions and game saves are inputs, never read |
| G3 | The rules of Carinho (D5), the night day (D30) and the year souvenir are code, tested, before any UI uses them. | Unit tests for `stroke`, `levelOf`, `nightYmd`, `sorteTap`, `grant`, `visit`, `hash01` |
| G4 | Every string of the Mochila and its slots exists in three languages, with a source or no fact. | `mochilaErrors` on `data/mochila.json` gives `[]` |
| G5 | The phase is cheap: core and store at most 3 349 B gzip, rules at most 1 101 B (the measured stand-in plus 30 %), and nothing in the main entry. | Gates item 5: the `rolldown` command, then the cut list |

### Non-Goals

- Any `emit` (`mochila_open` is Phase 3), DOM, CSS, menu item, key, tools button or sheet (Phase 3).
- Any change of `main.js`, `hud.js`, `caderneta.js`, `festas-core.js` or `learn*.js`.
- Icon images (Phase 3 lists and makes them). Phase 2 only names the icon ids.
- Postcard `sights` (Phase 4; the array stays empty), pets data (Phase 6), the learn `summary()` (Phase 5). The core takes each of them as a nullable input.
- A `seen` hint UI. The field exists in the save; Phases 4 and 9 set it.

## Decisions (defaults)

The owner said "don't ask". The default is in bold. Each decision names the parent rows it binds or changes.

| # | Question | Options |
|---|---|---|
| P2-D1 | Where `mochilaErrors` lives | **`src/mochila-check.js`, node-only, like `dressing-check.js`. The parent put it in `mochila-core.js`; a checker is dead weight in the browser chunk.** / in the core (every player downloads the checker; its bytes are not measured here) |
| P2-D2 | The `grant` argument | **`grant(save, item, ymd, year)` takes the data row, not the id, so the core needs no doc lookup. The parent passed `itemId`.** / the id plus a `doc` argument (the signature grows for nothing) |
| P2-D3 | What the model needs besides the saves | **`mochilaModel({ doc, save, caderneta, learn, petsDoc, festasDoc, landmarks })`. The parent's `ymd` is dropped: no rule in the model reads the date, and a date would invite a clock read.** / keep `ymd` (unused input) |
| P2-D4 | Badges | **Ten families. `natal` and `sao-joao` repeat per year, so `badgesFor` returns 8 fixed entries plus one entry per earned year of those two families (or one unearned entry each).** / one fixed row per year (the data would need a 2027 row before 2027 is real) |
| P2-D5 | Item rows | **Each item row adds `hint` (a Line: how to get it, shown on an empty slot) beside the parent's fields.** / reuse `empty` alone (the player sees an empty slot and no way to fill it) |
| P2-D6 | Souvenir words in the phrase book | **`souvenirWords` returns only a held souvenir whose `normPt` matches none of `festasDoc.sets[].finds[].word.pt`, `festasDoc.words[].word.pt` and `glossary[].line.pt` of `data/learn.json`. `martelinho` and `bolo-rei` already feed learn as festas words, so they are left out (parent D8, D36). Checked on the real data (2026-11-30): of the 12 words exactly those two match a festas line and none matches a glossary line, so 10 remain. `normPt` is defined in `mochila-core.js` with the body of hud-one's `normPt` (`s.trim().toLocaleLowerCase('pt-PT')`, cited at `hud-one-v1.md:1018`), because `learn-core.js` has no `normPt` on main and Non-Goals forbid changing it (F1). Phase 3 does not call `souvenirWords`; Phase 5 does, and builds `glossaryPt` there.** / feed all 12 (two boxes for one word) |
| P2-D7 | A future save version | **`v` other than 1 is `bad`: the raw text is copied to `braga-mochila-v1-bad` once per page load, and only when that key holds nothing (the first damaged text stays; a later one does not overwrite it), and never while the visit guard is true (P2-D9: a visit writes nothing, so the copy waits for the first read outside a visit; the damaged value stays in place until then). An empty save is used, as festas does. No downgrade, no guess.** / read a newer `v` read-only (a second code path nobody tests) |
| P2-D8 | Store shape | **A module singleton `store` with `read`, `update(fn)` and a test-only `resetStore()`, as `festas-store.js`. Every module of one chunk shares one memory copy when storage is blocked.** / a factory (two copies drift) |
| P2-D9 | Writes in a visit (parent D24) | **The store refuses them: `setVisitGuard(isVisit)` stores a function; while it returns true, `update` does not call `fn`, writes nothing and returns `undefined`, and `read` does not copy a damaged value to `-bad`. Where it is called: the first statement of each installer that can write: `installMochila` (Phase 3, `mochila.js`), then the installs of Phases 4, 7, 9 and 11, each with `setVisitGuard(isVisit)` (the call is idempotent: it replaces the stored function). **Phase 11** (the Look grant of the Natal and São João items) adds no installer of its own: its `grant` runs in `looked(id)` of `createPlay3Walk` (`src/play3-walk.js`, built in Phase 4; parent Phase 11 Files), so the installer is the Phase 4 one, whose first statement is the call. If Phase 11 adds another path that reaches `store.update` (for example the `onLook` wiring in `main.js`), that path calls `setVisitGuard(isVisit)` first as well. A writer's flag can be on without `play3=mochila`, so no installer may rely on another one having called it. This puts the rule in one place; a writer cannot skip it (F9). Who proves it: the Phase 3 source test pins the call in `mochila.js`; Phase 4's `postal` visit step (the first real writer) asserts that `update` writes nothing in a visit and pins the call in `createPlay3Walk`; Phases 7 and 9 repeat the call and the step; **Phase 11 proves the grant path in the visit variant of its `dress-natal-item` step** (parent Phase 11: the same Look in a visit gives no `natal-arvore`), which also asserts that `braga-mochila-v1` is byte-equal and that `braga-mochila-v1-bad` is absent.** / the caller checks `isVisit()` (every new writer must remember) |
| P2-D10 | The content check | **`mochila-check.js` exports `mochilaErrors(doc, ctx) -> string[]` and `mochilaNotices(doc, ctx) -> string[]`, as `dressing-check.js` does. A set that `dressing.json` does not hold yet is a notice, never a warning, so `check-play3 --strict` and `scripts/dressing.test.mjs` stay green (F3, F4).** / a warning (fails `--strict` until Phase 8; needs a test edit) |
| P2-D11 | Where the writer rules live | **`src/mochila-rules.js` holds `stroke`, `nightYmd`, `hash01`, `sorteTap`, `grant`, `visit` and `NIGHT_SHIFT_H`. `mochila-core.js` keeps the save cleaning, `levelOf`, the model, `badgesFor`, `normPt`, `souvenirWords` and the constants. Reason: the measured stand-in is 2 576 B for core and store and 847 B for the rules (Gates, item 5); Phase 3 needs only the first part, and Phases 4, 7, 9 and 11 pay for the second in their own chunks. The parent put all of it in `mochila-core.js`.** / one file (Phase 3's chunk carries 847 B that nothing in it calls) |

Parent rows that bind and are kept: D5 (one point per pet per Lisbon day; levels at 1, 3, 7 days), D6 and D7 (one new save, every other section a read-only view), D9 (souvenirs by doing), D24 (no write in a visit: the store guard of P2-D9 enforces it, `update` and the `-bad` copy alike, for this save; the core has no clock and no visit flag), D30 (night day, cap 15, given taps only).

## CUJs

Phase 2 has no player CUJ. These are the developer stories; the tests run them.

1. **First read.** Storage has no key. `store.read()` returns the empty save; `mochilaModel` with every source `null` returns empty sections, no throw.
2. **A damaged save.** Storage holds `{"v":2}`, or `{"v":1,"pets":{"tareco":{"d":"x"}}}`. The first is `bad` and is copied once; the second keeps every valid field and drops the bad entry.
3. **Two strokes in a day.** `stroke(save, 'tareco', 20261203)` gives `{ point: true, level: 1, levelUp: true }`; the same call again gives `{ point: false, level: 1, levelUp: false }` and `n` is 2.
4. **Across midnight.** `nightYmd` at 24 June 2027 01:00 (Lisbon) gives 20270623. Nine taps then count to one `sorte.day`.
5. **A souvenir in a second year.** `grant` with `years: true` returns true in 2026, false again in 2026, true in 2027; `years` is `[2026, 2027]`.
6. **Blocked storage.** `setItem` throws. `update` still returns `fn`'s result and the next `read` shows the change.
7. **A visit.** After `setVisitGuard(() => true)`, `update` does not call `fn` and storage is unchanged. A damaged save read in a visit gives the empty save and `braga-mochila-v1-bad` stays absent.
8. **A Christmas across New Year.** The three Natal souvenirs are granted on 20 December 2026, 3 January 2027 and 5 January 2027, each with `year` 2026 (the season of the calendar row). `badgesFor` gives `natal-2026` as earned.

## Contracts

### Files and constants

```text
// src/mochila-core.js  (pure; imports nothing; never a browser API). Phase 3's chunk carries it.
export const SAVE_KEY = 'braga-mochila-v1', SAVE_VERSION = 1;
export const DAY_SORTE_MAX = 15, LEVEL_DAYS = [1, 3, 7], MILESTONES = [3, 7, 15];
export const CATS = ['rua', 'cidade', 'lojas', 'comida', 'animais', 'festa', 'natureza'];
export const emptyMochila = () => ({ v: 1, items: {}, pets: {}, places: {}, sorte: { off: false, day: null, years: {} }, seen: {} });
export const own = (o, k) => Object.hasOwn(o, k), yearOk = (y) => Number.isInteger(y) && y >= 2000 && y <= 2999;   // two helpers the rules import
export function readMochilaSave(raw) -> { save, bad }
export function levelOf(d) -> 0 | 1 | 2 | 3
export function mochilaModel({ doc, save, caderneta, learn, petsDoc, festasDoc, landmarks }) -> model | null
export function badgesFor(model, doc) -> [{ id, family, year, have }]
export function normPt(s) -> string               // s.trim().toLocaleLowerCase('pt-PT'), the body of hud-one's normPt
export function souvenirWords({ doc, model, festasDoc, glossaryPt }) -> [{ key, line }]

// src/mochila-rules.js  (pure; the writer rules; only the phases that write the save import it)
import { lisbonDay } from './festas-core.js';
import { DAY_SORTE_MAX, MILESTONES, levelOf, own, yearOk } from './mochila-core.js';
export const NIGHT_SHIFT_H = 8;
export function stroke(save, petId, ymd) -> { point, level, levelUp }
export function nightYmd(date) -> ymd
export function hash01(i, seed) -> number
export function sorteTap(save, nightYmd, year) -> { gained, n, best, milestone }
export function grant(save, item, ymd, year) -> boolean
export function visit(save, placeId, ymd) -> boolean
```

The core imports nothing, so a chunk that holds only the core and the store does not pull `festas-core.js`. The rules import `lisbonDay` (a chunk that holds them is a festas chunk: the flag `festas=1` loads `festas-core.js` already, so those bytes count for no mochila part under the parent's Chunk budgets rule). The phases that need `VISIT_M`, `PERSON_M` or `SACRED_M` import them from `festas-core.js` themselves. `src/mochila-store.js` imports `SAVE_KEY`, `readMochilaSave`, `emptyMochila`. `src/mochila-check.js` (node-only) imports nothing: its rules hold their own constants. When hud-one Phase 5 later exports its own `normPt` from `learn-core.js`, the two bodies must stay equal: the test pins `normPt('o Bolo-Rei') === 'o bolo-rei'`.

### Save schema, version 1

```jsonc
{ "v": 1,
  "items":  { "martelinho": { "first": 20270623, "years": [2027] }, "fartura": { "first": 20260622 } },
  "pets":   { "tareco": { "d": 3, "last": 20261203, "n": 9 } },
  "places": { "se-braga": 20261201 },
  "sorte":  { "off": false, "day": { "ymd": 20270623, "n": 9 }, "years": { "2027": { "total": 12, "best": 9 } } },
  "seen":   { "sorte": true, "visit": true } }
```

`readMochilaSave(raw)` cleans one field at a time. `null` gives the empty save and `bad: null`. Unparsable text, a non-object, or `v !== 1` gives the empty save and `bad: raw`. A section (`items`, `pets`, `places`, `sorte`, `seen`) that is present and not a plain object counts as empty; the rest of the save is kept and `bad` stays `null`. A `valid ymd` is an integer from 19000101 to 29991231 whose month is 1 to 12 and whose day exists in that month (20261399 is not valid; 20240229 is). The id key `__proto__` is skipped in `items`, `pets` and `places`, and every read of an id (in `stroke`, `sorteTap`, `grant`, `visit` and the model) goes through `own(o, k)`, which is `Object.hasOwn`, so an id such as `constructor` never reads an inherited value.

| Field | Keep when | Else |
|---|---|---|
| `items[id]` | an object with `first` a valid `ymd`; `years`, when present, is the sorted unique integers from 2000 to 2999 of the input array, and is dropped when empty | drop the entry |
| `pets[id]` | `d`, `n` non-negative integers and `last` a valid `ymd`; `n` is raised to `d` when lower | drop the entry |
| `places[id]` | a valid `ymd` | drop the entry |
| `sorte.off` | `true` | `false` |
| `sorte.day` | `ymd` valid and `n` an integer from 0 to 15 | `null` |
| `sorte.years[y]` | `y` is four digits; `total` an integer ≥ 0; `best` an integer from 0 to 15 | drop the entry |
| `seen.sorte`, `seen.visit` | `true` | absent |

Unknown ids stay in `items`, `pets` and `places` (the data may change); the model ignores them. Unknown top-level keys are dropped. `v` stays 1: a later change that needs `v: 2` adds a `MIGRATE[1]` step ahead of the cleaning and its own tests; none exists now. A build rolled back after a `v: 2` build reads `v: 2` as `bad`, copies the text to `braga-mochila-v1-bad` when that key is empty, and its next `update` writes a `v: 1` save over it. The copy keeps the data; nothing restores it. If an older damaged text already sits in `-bad`, the `v: 2` text is not copied. Accepted (P2-R6).

### Pure rules

`levelOf` is in `mochila-core.js`; every other function below is in `mochila-rules.js`.

- `levelOf(d)`: 3 when `d >= 7`, 2 when `d >= 3`, 1 when `d >= 1`, else 0 (`LEVEL_DAYS`).
- `stroke(save, petId, ymd)`: `p = own(save.pets, petId) ? save.pets[petId] : { d: 0, last: 0, n: 0 }`; `point = ymd > p.last`; if `point`, `d += 1`; always `n += 1`; `last = Math.max(p.last, ymd)`; writes `save.pets[petId] = p`. Returns `{ point, level: levelOf(p.d), levelUp: levelOf(p.d) > levelOf(dBefore) }`. Never lowers a field. A `ymd` equal to or earlier than `last` gives no point (a clock moved back cannot farm points; parent D5 holds), and `last` stays. Trade-off, accepted: a clock moved forward gives one point and then blocks points until the real date passes that day. The save is local and has no ranking (F8).
- `nightYmd(date)`: `lisbonDay(new Date(+date − NIGHT_SHIFT_H · 3600000)).ymd`. Lisbon 24 June 01:00 gives 20270623; 24 June 09:00 gives 20270624.
- `hash01(i, seed)`: `seed` and `i` are integers. With `imul = Math.imul`: `h = imul(seed ^ imul(i + 1, 0x9E3779B1), 0x85EBCA6B); h ^= h >>> 13; h = imul(h, 0xC2B2AE35); h ^= h >>> 16; return (h >>> 0) / 4294967296` (parent Part `sorte`, `play-mobile-v3.md:599`). Pinned values, to 1e-9: `hash01(0, 20260623) = 0.3053499434608966`, `hash01(1, 20260623) = 0.7942745592445135`, `hash01(7, 20270623) = 0.6048219206277281`. These were recomputed in node from the formula above on 2026-11-30 and match. The values are in the test, not computed there.
- `sorteTap(save, night, year)`: a `year` that is not an integer from 2000 to 2999 (`yearOk`) returns `{ gained: false, n: day ? day.n : 0, best: 0, milestone: null }` and changes nothing. Else let `day = save.sorte.day`. If `day` is null or `night > day.ymd`, set `day = { ymd: night, n: 0 }`. If `night < day.ymd` (the clock moved back), the stored `day` stays and counts: moving the clock back never reopens the cap. **At the cap** (`day.n >= DAY_SORTE_MAX`) it returns `{ gained: false, n: day.n, best: own(save.sorte.years, year) ? save.sorte.years[year].best : 0, milestone: null }` and writes nothing: it does not create `years[year]`, so the year's entry may be absent (dropped by cleaning, or a `year` that differs from the stored night's year) and `best` is then 0. Else `n = day.n += 1`, `years[year]` is created as `{ total: 0, best: 0 }` when absent, `years[year].total += 1`, `years[year].best = max(best, n)`, `milestone = MILESTONES.includes(n) ? n : null` (each value is reached once per night day, since `n` only grows), and it returns `{ gained: true, n, best: years[year].best, milestone }`. `best` in every result is the year's best. Trade-off, accepted: a clock moved forward starts a new night day and holds the stored one until the real date passes it (F8). `year` is the festival season (see `grant`).
- `grant(save, item, ymd, year)`: false when `item.how` is not `look` or `taps`. A row with `years: true` keeps `{ first, years }`: true when `year` is new (sorted insert; `first` is set on the first grant); false, with no write, when `year` fails `yearOk` (the next read would drop a year outside 2000 to 2999). A row with `years: false` keeps `{ first }`: true only the first time; `year` is ignored. The existing entry is read with `own`. **`year` is the festival season, not the calendar year of the clock:** the caller passes the `year` of the open row of `data/calendar.json` `entries[]` (for example `braga-e-natal` with `year: 2026` runs 1 December 2026 to 10 January 2027, so a grant on 3 January 2027 passes 2026). The core does not read a date for it (F7). Same rule for `sorteTap` (São João is inside one calendar year, so the two agree there).
- `visit(save, placeId, ymd)`: true and `places[placeId] = ymd` when `own(save.places, placeId)` is false; false otherwise.
- No function of the core or the rules reads the clock or `isVisit`. The caller passes `lisbonDay(wallNow()).ymd` (a valid ymd; the rules do not check it). The rules only change the `save` they are given; the store decides whether that save is written (P2-D9, parent D24).

### Model

`mochilaModel` is null when `doc` is null. Every other input may be null. It never throws on a short or odd input. It builds every section below first, then sets `model.badges = badgesFor(model, doc)` last.

**Inputs.** `caderneta` is the return value of `cadernetaModel` in `src/festas-core.js:305` (Phase 3 `buildModel()`), whose real shape is `{ festas, traditions, words, week, missions, routes, azulejo }`: `festas` is `[{ set, found, stamps: [year, …], quiz: 'gold' | 'plain' | null, finds: [{ id, found }] }]` for the festive sets, or `null` when its doc is null; `missions` is `[{ id, best: number | null }]`; `routes` is `[{ id, done, total, gold }]`; `azulejo` is `{ found, best }`; `words` is an array of find keys `'<set>/<find>'` and word ids, or `null`. The model reads only `festas`, `missions`, `routes`, `azulejo` and `words`, and treats a `null` or missing value as empty. `learn` is `null` or the P2-R1 summary `{ total, have, due, byCat, errands }`. `landmarks` is an array of rows with `id` in file order (`loadLandmarks()` in node, the `landmarks` of `main.js` in the browser); only `id` is read. `petsDoc` is `null` or `{ residents: [{ id, … }], … }` (parent Part `pets`); only `residents[].id` is read. `festasDoc` is `null` or the `data/festas.json` doc; the model reads `daily[].{ id, ref }`, and `souvenirWords` reads `sets[].finds[].word.pt` and `words[].word.pt`. **A `caderneta` with `festas: null`** (its festas doc did not load; `festas-core.js:307-308` gives `festive = null` and so `festas = null`) is a set caderneta: `stamps` is then `{ sets: [], routes: caderneta.routes ?? [], shards }`, never `null`, and every `finds[].have` is false. `stamps` is `null` only when `caderneta` itself is null. The `caderneta-cheia` rule needs `stamps.sets.length > 0`, so it is false in both cases.

```text
model = {
  books:    [{ id: 'caderneta' | 'guia' | 'mapa', avail, count }],   // exactly three rows, in the order of `doc.books` (`caderneta`, `guia`, `mapa`; M5 pins that order), built by id and not by position; Phase 3 reads a book by id. caderneta: avail = caderneta != null; guia: avail = learn != null, count = learn.due; mapa: avail true; count is 0 for the other two
  items:    [{ id, have, n, years, from }],        // doc order; from: 'save' | 'missions' | 'learn' | 'game' | 'festas'
  finds:    [{ set, id, have, icon }],             // the 10 rows of doc.finds in doc order; have = the find's `found` in caderneta.festas, false when absent or when festas is null
  stamps:   { sets: [{ set, quiz, years }], routes: [{ id, gold, done, total }], shards },   // sets: caderneta.festas (quiz = its quiz, years = its stamps), [] when festas is null; routes: caderneta.routes ?? []; shards: caderneta.azulejo.found ?? 0; the whole value is null only when caderneta is null
  friends:  [{ id, met, d, n, level }],            // one per petsDoc.residents in doc order; [] when petsDoc is null; met = the save has the pet with n >= 1; d and n from the save or 0; level = levelOf(d)
  places:   [{ id, have, kind: 'landmark' | 'sight', ymd }],   // landmarks in file order, then doc.sights (the model reads `sight.id` only; Phase 4 defines the rest of a sight row); have = the save has the id (own); ymd = its value or null
  words:    learn ? { total, have, due, byCat } : null,        // the learn.summary() fields, copied
  missions: { done, total },                       // total = caderneta.missions.length, done = those with best != null; { 0, 0 } when null
  sorte:    { off, years: { "2027": { total, best } } },   // copied from the save; the sheet and badgesFor read it
  badges:   [{ id, family, year, have }]           // badgesFor(model, doc), set last
}
```

`have` by `how` (the `how` of an item row, one value each):

| `how` | `have` is true when | `n`, `years`, `from` |
|---|---|---|
| `mission` | `caderneta.missions.find(id === row.mission).best != null` | 1 or 0, `[]`, `missions` |
| `errand` | `learn?.errands?.[row.errand]?.passes > 0` | 1 or 0, `[]`, `learn` |
| `game` | `caderneta.azulejo.found >= 1` | 1 or 0, `[]`, `game` |
| `festas-daily` | the daily row `festasDoc.daily.find(id === row.daily)` has `ref` in `caderneta.words` | 1 or 0, `[]`, `festas` |
| `look`, `taps` | `own(save.items, id)` | `n`: when held, `max(1, years.length)` if the row has `years: true`, else 1; when not held, 0. `years`: the saved `years` or `[]`. `from`: `save` |

`badgesFor(model, doc)`: the thresholds are read from the `rule` object of each badge row in `doc.badges` (the data is their only home; the core has no threshold constant for badges). Entries follow the order of `doc.badges`; a year family expands in place, its years ascending. The fixed rules (M12 checks the data holds exactly these `rule` objects):

| Family | `rule` | have when |
|---|---|---|
| `amigo-dos-bichos` | `{ kind: 'pets-met', n: 5 }` | `friends.filter(met).length >= n` |
| `melhor-amigo` | `{ kind: 'pet-level', n: 3 }` | some friend has `level >= n` |
| `passeante` | `{ kind: 'places', n: 10 }` | `places.filter(have).length >= n` |
| `conhece-braga` | `{ kind: 'places-all' }` | every `kind: 'landmark'` place is `have` (sights do not count); false when there is no landmark place |
| `palavras-25`, `palavras-100` | `{ kind: 'words', n: 25 }` and `n: 100` | `words != null && words.have >= n` |
| `natal` | `{ kind: 'natal-year', items: ['natal-arvore', 'natal-mercado', 'natal-gelo'] }` | per year `y` (a number) held in the `years` of all the listed items: entry `natal-<y>` |
| `sao-joao` | `{ kind: 'sorte-year', n: 15 }` | per key `y` of `model.sorte.years` (converted with `Number`) whose `best >= n`: entry `sao-joao-<y>` |
| `caderneta-cheia` | `{ kind: 'stamps-all' }` | `stamps != null`, `stamps.sets.length > 0` and every `quiz !== null` |
| `todas-as-missoes` | `{ kind: 'missions-all' }` | `missions.total > 0 && missions.done === missions.total` |

A year family with no earned year gives one entry `{ id: 'natal', family: 'natal', year: null, have: false }`. Each earned year gives `{ id: 'natal-2026', family: 'natal', year: 2026, have: true }`. The year is the festival season (see `grant`). `palavras-100` cannot be true before Phase 5 (learn has 22 entries); it stays false, which is correct. It is reachable after Phase 5: the parent adds 95 glossary entries for 117 in all (`play-mobile-v3.md:755`, "of the 117 glossary entries"), plus phrases, finds and souvenir words. If Phase 5 ships fewer than 100 learnable words, Phase 5 lowers `n` in `data/mochila.json` and its badge strings (owner: Phase 5).

`souvenirWords({ doc, model, festasDoc, glossaryPt })`: for each item with `have` and `normPt(item.word.pt)` in none of the `normPt` of `festasDoc.sets[].finds[].word.pt` and `festasDoc.words[].word.pt` (the function normalises them itself) nor `glossaryPt`, `{ key: 'm:' + id, line: item.word }`. `glossaryPt` is a `Set` that the caller (Phase 5) builds with the core's `normPt` from `glossary[].line.pt` of `data/learn.json`; the core takes it as data and imports nothing from `learn-core.js`. A `null` `festasDoc` or `glossaryPt` counts as empty.

### Store

```text
// src/mochila-store.js  (browser and node; no Vite env)
export const store = { read() -> save, update(fn) -> fn's result | undefined }
export function setVisitGuard(isVisit)    // each installer that can write calls it first (P2-D9); isVisit: () => boolean
export function resetStore()              // tests only: clears the memory copy, `blocked`, the bad-copied flag and the guard
```

`read()` parses storage on every call. A bad value is copied to `braga-mochila-v1-bad` once per page load (a module flag, cleared by `resetStore`), only when that key holds nothing (`getItem` is null), and **only when the guard is not set or returns false**: in a visit `read()` returns the empty save for a bad value and writes nothing, and it does not set the flag, so the first read outside a visit still makes the copy. This closes the one write that the guard on `update` could not see; the festas save keeps its own `-bad` copy in a visit (Phase 3, "Read-only"), which is outside this rule because that save is not this store's. When storage throws, `blocked` is true and one memory copy serves the page. `update(fn)`: when the guard is set and returns true, it does not call `fn`, writes nothing and returns `undefined` (P2-D9). Otherwise it reads, calls `fn(save)`, writes, returns the result. If `fn` throws, nothing is written and the error goes up. **`undefined` means "refused" only if no `fn` returns `undefined`:** every writer's `fn` returns a boolean or an object (the rule result of `stroke`, `sorteTap`, `grant`, `visit`), and a test asserts that a refused call returns `undefined` while an accepted one with a `fn` returning `false` returns `false`. `write` failure sets `blocked` and keeps the memory copy. The module reads `globalThis.localStorage` at call time, so a node test can stub it. The store has no loader for `data/mochila.json`: Phase 3 loads it. Failure mode of the guard: if an installer forgets `setVisitGuard`, the guard is open. Phase 3's source test pins the call in `mochila.js`, and Phase 4's visit step asserts the refusal end to end (P2-D9).

### Data: `data/mochila.json`

```text
{ v: 1,
  review: { status: 'not-reviewed', reviewer: null, reviewed_on: null },
  icon_v: 1,                                                    // positive integer; the cache version of the icon images (see "Icon cache")
  sources: [ { id, url, status: 'V', read_on, quote } ],       // natal-braga, sj-n24, sj-farturas (see "Source rows")
  ui: { …12 Lines… },
  icons: [ '<icon id>', … ],                                    // the 34 ids of "Icon ids" below, in that order
  books: [ { id: 'caderneta', icon }, { id: 'guia', icon }, { id: 'mapa', icon } ],   // exactly three rows, in this order (M5)
  items: [ …12 rows… ],
  finds: [ { key: '<set>/<find>', icon } ],                      // 10 rows
  badges: [ …10 rows… ],
  sights: [] }                                                   // Phase 4
```

A Line is `{ pt, en, ru, reviewed: false }`. The file holds these Lines and no other: the 12 `ui` values, and per item `word`, `gloss`, `sentence`, `hint`, and per badge `title`, `hint`. `books`, `finds` and `sights` rows hold no Line.

**Icon cache.** `data/mochila.json` `icon_v` is the version of the whole icon set. Phase 3 requests each image as `assets/mochila/<id>.webp?v=<icon_v>`. `/assets/` is served `immutable` for a year (`vercel.json`) and the service worker is cache-first for it (`public/sw.js`, `CACHE_FIRST`), and its cache key includes the query string. So a replaced image reaches a returning user only under a new URL: the owner raises `icon_v` by one in the same commit that adds or replaces any image. The first arrival of an image after the files were missing is the case that matters: a browser or dev server may hold an HTML 200 for that URL, and only a new `?v=` replaces it. `sw.js` and `vercel.json` do not change. One bump refetches all 32 files once (at most 110 000 B), the price of the simplest rule.

**Source rows.** The builder does not re-read a page. Each row is `{ id, url, status: 'V', read_on: '2026-11-30', quote }` with these values:

| `id` | Origin | `url` | `quote` (one quote of the row, copied exactly) |
|---|---|---|---|
| `natal-braga` | `data/festas.json:20` (`sources[]`; it has no quote there) and the row in `docs/evidence/play-mobile-v3/sources.md:9` | `https://natal.braga.pt/` | `O Mercado de Natal e a Casa do Pai Natal ficam na Avenida Central, com o carrossel e a roda gigante; a árvore de Natal está na Praça da República e a pista de gelo no Campo da Vinha.` |
| `sj-n24` | `sources.md:11` only (not in `festas.json`) | `https://saojoaobraga.pt/2026/06/24/milhares-viveram-a-maior-noite-do-ano-sao-joao-de-braga-fez-se-entre-tradicao-musica-e-alhos-porros/` | `Por entre martelos, manjericos e alhos-porros, os bracarenses e visitantes percorreram as ruas da cidade` |
| `sj-farturas` | `sources.md:14` only | `https://saojoaobraga.pt/2026/06/22/churraria-yolanda-e-a-fartura-das-festas-de-sao-joao-de-braga-2026/` | `Este ano, estiveram a concurso doze roulotes de farturas.` |

If the builder finds a row's status in `sources.md` is not V, the row leaves the data and its items get `source: null`. The `natal-braga` quote is also the source of the one fact in `ui` (`entry_natal`, see Strings).

An item row: `{ id, word, gloss, sentence, hint, source, how, <companion>, years, icon }`. Companions: `mission` (a mission id), `errand` (the learn mission id `galao`), `daily` (a festas daily id), `set` and `prop_kind` (for `look`), `taps` (3 or 7). `years` is the `grant` rule. A badge row: `{ id, title, rule, hint, icon }`; `rule` is the object of the `badgesFor` table for that family; `hint` is the rule in words.

| Item | `how` and companion | `years` | `source` | `icon` |
|---|---|---|---|---|
| `pastel` | `mission`, `pasteis` | false | null | `pastel` |
| `galao` | `errand`, `galao` | false | null | `galao` |
| `guitarra` | `mission`, `guitarra` | false | null | `guitarra` |
| `chave` | `mission`, `chave` | false | null | `chave` |
| `azulejo` | `game` | false | null | `azulejo` |
| `martelinho` | `taps`, 3 | true | `sj-n24` | `martelinho` |
| `manjerico` | `taps`, 7 | true | `sj-n24` | `manjerico` |
| `fartura` | `look`, `sao-joao`, `roulote-farturas` | false | `sj-farturas` | `fartura` |
| `natal-arvore` | `look`, `natal`, `arvore-natal` | true | `natal-braga` | `natal-arvore` |
| `natal-mercado` | `look`, `natal`, `banca` | true | `natal-braga` | `natal-mercado` |
| `natal-gelo` | `look`, `natal`, `pista-gelo` | true | `natal-braga` | `natal-gelo` |
| `bolo-rei` | `festas-daily`, `word-bolo-rei` | false | null | `bolo-rei` |

The `fartura` row names a set and a kind (`sao-joao`, `roulote-farturas`) that `data/dressing.json` does not hold until Phase 8 (it holds only the set `natal` today, checked 2026-11-30); the check prints a notice and does not fail (rule M10, P2-D10). The `mission` ids `pasteis`, `guitarra`, `chave` are in `MISSIONS` of `street-missions-data.js` (`pasteis`, `corrida`, `guitarra`, `chave`). The `errand` id `galao` is **not** a street mission and not in `MISSIONS`. It is the id of the learn mission in `data/learn.json` `mission.id`, which `src/learn.js` passes as `errandId` (`const mid = data.mission?.id` at line 279; `store.tryKind(c.kind, mid)` at 305 and `store.pass(mid)` at 331), so the learn save holds `errands.galao.passes`. Phase 5's `summary().errands` must expose that key; if Phase 5 renames it, Phase 5 changes this one field.

Finds icons (`finds[].icon`): `sao-joao/alho-porro` → `find-alho-porro`; `sao-joao/martelinho` → `martelinho` (the same picture as the souvenir); `sao-joao/rusga` → `find-rusga`; `sao-joao/concertina` → `find-concertina`; `sao-joao/farnel` → `find-farnel`; `bracara/cidade` → `find-cidade`; `bracara/miliario` → `find-miliario`; `bracara/fonte` → `find-fonte`; `bracara/museu` → `find-museu`; `bracara/termas` → `find-termas`. Books: `caderneta` → `book-caderneta`, `guia` → `book-guia`, `mapa` → `book-mapa`. Badges: see the badge table.

**Icon ids.** The scheme is image icons (Phase 3 P3-D9, `assets/mochila/<id>.webp`); it replaces the parent's hand-drawn SVG keys. `doc.icons` holds exactly these 34 ids, in this order, the same list as the table of Phase 3 "Icons" (checked: 12 + 9 + 3 + 5 + 5 = 34):

- 12 souvenirs: `pastel`, `galao`, `guitarra`, `chave`, `azulejo`, `martelinho`, `manjerico`, `fartura`, `natal-arvore`, `natal-mercado`, `natal-gelo`, `bolo-rei`.
- 9 finds: `find-alho-porro`, `find-rusga`, `find-concertina`, `find-farnel`, `find-cidade`, `find-miliario`, `find-fonte`, `find-museu`, `find-termas` (the tenth find, `sao-joao/martelinho`, uses the souvenir id `martelinho`).
- 5 badges: `badge-bichos`, `badge-postais`, `badge-palavras`, `badge-festa`, `badge-livro`.
- 3 books: `book-caderneta`, `book-guia`, `book-mapa`.
- 5 for later phases, referenced by no Phase 2 row: `stamp`, `find`, `postcard`, `cat`, `dog` (the Phase 3 sheet's stamp, find and postcard slots; the Phase 6 pets).

`src/mochila-check.js` exports `mochilaErrors(doc, ctx) -> string[]` and `mochilaNotices(doc, ctx) -> string[]`, with `ctx = { festasDoc, missionIds, dressingDoc }`. Every rule below reads only these three; there is no `landmarks` or `glossary` field. The adapter lives in `scripts/check-play3.mjs` (see Files): it reads `festas.json` and `dressing.json` with its `readData`, imports `MISSIONS` from `street-missions-data.js` (the script imports only `PEOPLE` from that file today) and takes `missionIds` from `MISSIONS.map((m) => m.id)`, replaces the `'mochila.json': null` entry of `FILES` with `checkMochila`, and returns `{ errors: mochilaErrors(doc, ctx), warnings: [], notices: mochilaNotices(doc, ctx), summary }`. Phase 3 adds its icon rule inside this adapter by spreading the icon errors and notices into those two arrays; `warnings` stays `[]` and `summary` stays as pinned below, so nothing here changes for Phase 3. The `summary` string is exactly `` `${doc.items.length} items, ${doc.finds.length} finds, ${doc.badges.length} badges, ${doc.icons.length} icons, ${doc.sources.length} sources` ``, so the real file prints `12 items, 10 finds, 10 badges, 34 icons, 3 sources`. The existing loop prints a notice as `note: …` and exits 0, with and without `--strict`. **Null docs** (`readData` gives `null` for a missing file): `festasDoc` null gives one error `festas.json is missing` and the rules that read it (M7 `daily`, M13) are skipped; `dressingDoc` null makes M10 give a notice for every `look` item and no error; `missionIds` is never null. Rules, each with a failing fixture in the test. A fixture is `structuredClone` of the real `data/mochila.json` with one mutation, so each fixture fails exactly one rule:

| Rule | Fails when |
|---|---|
| M1 | `v !== 1`; `review` lacks `status`, `reviewer`, `reviewed_on`; `icon_v` is not a positive integer |
| M2 | a source row lacks `id`, an https `url`, `status` `V` or `P`, an ISO `read_on` or a non-empty `quote` |
| M3 | `ui` lacks one of the 12 keys, has another; or any Line of the file (the list under "Data") lacks `pt`, `en`, `ru` (non-empty strings) or `reviewed` (boolean) |
| M4 | for any Line of the file, the `{name}` placeholders differ between `pt`, `en` and `ru` |
| M5 | `items` is not exactly the 12 ids of the table, in its order, or an id is not kebab-case; or `books` is not exactly three rows `{ id, icon }` (no other key) whose ids are `caderneta`, `guia`, `mapa`, in that order |
| M6 | an item lacks `word`, `gloss`, `sentence` or `hint` as a Line; or `how` is not one of `mission`, `errand`, `game`, `look`, `taps`, `festas-daily`; or its companion fields (`mission`; `errand`; none; `set` with `prop_kind`; `taps`; `daily`) are missing, or an extra one is present |
| M7 | `mission` is not a non-empty string in `ctx.missionIds`; `errand` is not the string `galao`; `daily` is not a `festasDoc.daily` id; `taps` is not the number 3 or 7; `set` or `prop_kind` is not a non-empty string; `years` is not a boolean |
| M8 | `source` is not null or the id of a `V` row of `sources` (a `P` row never backs an item) |
| M9 | `word.pt` does not start with `o `, `a `, `os ` or `as ` (every item is a noun with its article) |
| M10 | for `look`: `set` is a set of `ctx.dressingDoc` and `prop_kind` is not the `kind` of any prop of any site of that set (`sets[].sites[].props[].kind`) → error. `set` is not in `dressingDoc` → no error; `mochilaNotices` gives one line per such item: `item fartura: set sao-joao is not in dressing.json yet (planned)`. |
| M11 | `icons` is not exactly the 34 ids of "Icon ids", in that order (this also catches a duplicate); the `icon` of an item, book, find or badge is not in `icons` |
| M12 | `badges` is not the 10 families of the `badgesFor` table in order, or a `rule` is not deep-equal to the object of that table; `title` of a year family lacks `{year}` |
| M13 | `finds` does not hold exactly the keys `<set>/<find>` of the sets with `kind === 'festive'` of `festasDoc`, in file order |
| M14 | `sights` is not empty (Phase 4 lifts this rule and adds the sight rules of the parent) |

Counts check the Limits row "Backpack": 3 books, 12 souvenirs, 10 finds, 10 badge families.

## Strings (pt-PT AO90 unreviewed, en, ru drafted by the builder)

All Lines carry `reviewed: false`. The pt lines are in the language a learner reads at A1. They state no fact (the parent rule: a word is not a fact), so `source` backs only the festival the item belongs to. **One exception:** `ui.entry_natal` says where the tree stands. Its fact is the third quote of `natal-braga` ("a árvore de Natal está na Praça da República"). A test asserts that the `quote` of the `natal-braga` source row contains `Praça da República`.

**`ui` keys.** Section titles and counts are `ui.js` rows in Phase 3, not keys here.

| Key | pt | en | ru |
|---|---|---|---|
| `no_learn` | Abre o guia de conversação em /play. | Open the phrase book at /play. | Открой разговорник на /play. |
| `open_book` | Guia de conversação | Phrase book | Разговорник |
| `open_caderneta` | Abrir a Caderneta | Open the stamp book | Открыть кадернету |
| `no_caderneta` | A Caderneta não abriu. Tenta mais tarde. | The stamp book did not load. Try again later. | Кадернета не загрузилась. Попробуй позже. |
| `open_map` | Mostrar no mapa | Show on the map | Показать на карте |
| `due` | {n} para rever | {n} to review | {n} повторить |
| `level` | Nível {n} | Level {n} | Уровень {n} |
| `years` | Anos: {list} | Years: {list} | Годы: {list} |
| `empty` | Ainda não tens isto. | You do not have this yet. | Этого у тебя пока нет. |
| `where` | Onde: {place} | Where: {place} | Где: {place} |
| `visit_line` | Visita: o progresso não fica guardado | Visit: progress is not saved | Визит: прогресс не сохраняется |
| `entry_natal` | Braga é Natal: a árvore está na Praça da República. | Braga é Natal: the tree is in the Praça da República. | В Браге Рождество: ёлка на Праса-да-Република. |

`open_book` has the same pt, en and ru text as `data/learn.json` `ui.book`. `no_caderneta` is the reason a disabled Caderneta book shows (Phase 3, P3-D4); `open_caderneta` stays its label and `aria-label`. The single home of each string is stated in the Phase 3 spec (canonical table).

**Item `word`** (the souvenir name; the pt line is the learn card line):

| Item | pt | en | ru |
|---|---|---|---|
| `pastel` | o pastel | pastry | пирожное |
| `galao` | o galão | milky coffee | кофе с молоком |
| `guitarra` | a guitarra | guitar | гитара |
| `chave` | a chave | key | ключ |
| `azulejo` | o azulejo | tile | азулежу (плитка) |
| `martelinho` | o martelinho | little hammer | молоточек |
| `manjerico` | o manjerico | basil pot | горшок с базиликом |
| `fartura` | a fartura | fried dough | фартура (жареное тесто) |
| `natal-arvore` | a árvore de Natal | Christmas tree | рождественская ёлка |
| `natal-mercado` | o mercado de Natal | Christmas market | рождественский рынок |
| `natal-gelo` | a pista de gelo | ice rink | каток |
| `bolo-rei` | o bolo-rei | king cake | болу-рей |

**Item `gloss`** (what it is):

| Item | pt | en | ru |
|---|---|---|---|
| `pastel` | Um bolo pequeno de pastelaria. | A small cake from a pastry shop. | Маленькое пирожное из пастелярии. |
| `galao` | Café com muito leite, num copo alto. | Coffee with a lot of milk, in a tall glass. | Кофе с большим количеством молока в высоком стакане. |
| `guitarra` | Um instrumento de cordas. | A string instrument. | Струнный инструмент. |
| `chave` | Serve para abrir uma porta. | It opens a door. | Ею открывают дверь. |
| `azulejo` | Uma peça de cerâmica pintada. | A piece of painted ceramic. | Расписанная керамическая плитка. |
| `martelinho` | Um martelo de brincar. | A toy hammer. | Игрушечный молоток. |
| `manjerico` | Uma planta pequena, num vaso. | A small plant in a pot. | Небольшое растение в горшке. |
| `fartura` | Massa frita, comprida, com açúcar. | Long fried dough with sugar. | Длинное жареное тесто с сахаром. |
| `natal-arvore` | Uma árvore com luzes, no Natal. | A tree with lights, at Christmas. | Дерево с огнями на Рождество. |
| `natal-mercado` | Bancas com coisas para o Natal. | Stalls with things for Christmas. | Прилавки с товарами к Рождеству. |
| `natal-gelo` | Um sítio para patinar no gelo. | A place to skate on ice. | Место, где катаются на коньках. |
| `bolo-rei` | Um bolo redondo de Natal, com fruta. | A round Christmas cake with fruit. | Круглый рождественский пирог с фруктами. |

**Item `sentence`** (one example; pt first, en and ru translate it):

| Item | pt | en | ru |
|---|---|---|---|
| `pastel` | Queria um pastel, por favor. | I would like a pastry, please. | Мне, пожалуйста, пирожное. |
| `galao` | Um galão e um pastel, por favor. | A milky coffee and a pastry, please. | Кофе с молоком и пирожное, пожалуйста. |
| `guitarra` | O músico toca guitarra. | The musician plays the guitar. | Музыкант играет на гитаре. |
| `chave` | Onde está a chave? | Where is the key? | Где ключ? |
| `azulejo` | Este azulejo é azul e branco. | This tile is blue and white. | Эта плитка сине-белая. |
| `martelinho` | Tenho um martelinho. | I have a little hammer. | У меня есть молоточек. |
| `manjerico` | O manjerico está no vaso. | The basil is in the pot. | Базилик стоит в горшке. |
| `fartura` | Uma fartura, por favor. | A fried dough, please. | Одну фартуру, пожалуйста. |
| `natal-arvore` | A árvore tem muitas luzes. | The tree has many lights. | На ёлке много огней. |
| `natal-mercado` | Vamos ao mercado de Natal. | Let us go to the Christmas market. | Пойдём на рождественский рынок. |
| `natal-gelo` | Quero patinar na pista de gelo. | I want to skate on the ice rink. | Хочу покататься на катке. |
| `bolo-rei` | O bolo-rei é doce. | The king cake is sweet. | Болу-рей сладкий. |

**Item `hint`** (how to get it; shown on an empty slot, with `ui.empty` above it):

| Item | pt | en | ru |
|---|---|---|---|
| `pastel` | Termina a missão da Dona Rosa. | Finish Dona Rosa's mission. | Пройди миссию доны Розы. |
| `galao` | Faz a tarefa da pastelaria no guia de conversação. | Do the pastry-shop task in the phrase book. | Выполни задание пастелярии в разговорнике. |
| `guitarra` | Termina a missão do Sr. Armando. | Finish Mr. Armando's mission. | Пройди миссию сеньора Армандо. |
| `chave` | Termina a missão da Avó Conceição. | Finish Grandma Conceição's mission. | Пройди миссию бабушки Консейсан. |
| `azulejo` | Encontra um azulejo no jogo. | Find a tile in the tile game. | Найди плитку в игре. |
| `martelinho` | Dá 3 toques numa noite de São João. | Give 3 taps on a São João night. | Сделай 3 касания в ночь Сан-Жуана. |
| `manjerico` | Dá 7 toques numa noite de São João. | Give 7 taps on a São João night. | Сделай 7 касаний в ночь Сан-Жуана. |
| `fartura` | Olha para a roulote das farturas, na festa de São João. | Look at the fartura van during São João. | Посмотри на фургон с фартурой в праздник Сан-Жуана. |
| `natal-arvore` | Olha para a árvore, no Natal. | Look at the tree at Christmas. | Посмотри на ёлку в дни Рождества. |
| `natal-mercado` | Olha para uma banca, no Natal. | Look at a stall at Christmas. | Посмотри на прилавок в дни Рождества. |
| `natal-gelo` | Olha para a pista, no Natal. | Look at the rink at Christmas. | Посмотри на каток в дни Рождества. |
| `bolo-rei` | Faz a tarefa da palavra «bolo-rei» na Caderneta. | Do the daily word task «bolo-rei» in the stamp book. | Выполни задание дня со словом «bolo-rei» в кадернете. |

**Badges** (`title` and `hint`; `{year}` is the year):

| Family | `title` pt / en / ru | `hint` pt / en / ru | Icon |
|---|---|---|---|
| `amigo-dos-bichos` | Amigo dos bichos / Friend of the animals / Друг животных | Conhece 5 bichos. / Meet 5 pets. / Познакомься с 5 питомцами. | `badge-bichos` |
| `melhor-amigo` | Melhor amigo / Best friend / Лучший друг | Um bicho no nível 3. / One pet at level 3. / Один питомец на уровне 3. | `badge-bichos` |
| `passeante` | Passeante / Walker / Гуляка | 10 postais. / 10 postcards. / 10 открыток. | `badge-postais` |
| `conhece-braga` | Conhece Braga / Knows Braga / Знаток Браги | Um postal de cada monumento. / A postcard of every landmark. / Открытка с каждой достопримечательностью. | `badge-postais` |
| `palavras-25` | 25 palavras / 25 words / 25 слов | Aprende 25 palavras. / Learn 25 words. / Выучи 25 слов. | `badge-palavras` |
| `palavras-100` | 100 palavras / 100 words / 100 слов | Aprende 100 palavras. / Learn 100 words. / Выучи 100 слов. | `badge-palavras` |
| `natal` | Natal {year} / Christmas {year} / Рождество {year} | As três lembranças do Natal. / The three Christmas souvenirs. / Три рождественских сувенира. | `badge-festa` |
| `sao-joao` | São João {year} / São João {year} / Сан-Жуан {year} | 15 toques numa noite. / 15 taps in one night. / 15 касаний за одну ночь. | `badge-festa` |
| `caderneta-cheia` | Caderneta cheia / Full stamp book / Полная кадернета | Um carimbo de cada festa. / A stamp of every festival. / Штамп каждого праздника. | `badge-livro` |
| `todas-as-missoes` | Todas as missões / All missions / Все миссии | Uma pontuação em cada missão. / A score in every mission. / Результат в каждой миссии. | `badge-livro` |

Words of the D17 rule hold: "toques", "taps", "касания"; never "bater", "hit", "бить".

## Files

In the table, `\|` stands for a plain `|` in the code.

| File | Change | Why |
|---|---|---|
| `src/mochila-core.js` | new | save cleaning, `levelOf`, the model, `badgesFor`, `normPt`, `souvenirWords` |
| `src/mochila-rules.js` | new | the writer rules (P2-D11) |
| `src/mochila-store.js` | new | one owner of `braga-mochila-v1` |
| `src/mochila-check.js` | new, node-only | `mochilaErrors` (P2-D1) |
| `data/mochila.json` | new | the lines and rows above; `icon_v: 1`; `sights: []` |
| `scripts/mochila.test.mjs` | new | unit tests (Gates) |
| `scripts/check-play3.mjs` | edit | add `checkMochila(doc)` and put it in `FILES` in place of `'mochila.json': null` (adapter in "Data: `data/mochila.json`"); notices print as `note:` and never fail `--strict` |
| `scripts/check-pt.mjs`, `data/lt-exceptions.json` | edit | in the `files` array (line 109) add `{ name: 'data/mochila.json', required: false }`; extend the `glossary` frame test with `\|\| /^data\/mochila\.json\.items\[\d+\]\.word$/.test(path)` so each item `word` goes in the frame "Isto é <pt>."; before sending, replace each `{name}` placeholder in `text` with `1`; exceptions in `lt-exceptions.json` each with a reason |
| `scripts/check-hud.mjs` | edit | in `gatePlay3Off` (line 2275) the regex becomes `/\/(dressing\|mochila)/` and the message at line 2276 reads `no request for dressing.json, mochila.json or a dressing or mochila chunk`. Gate 4 and Gate 7 are this one edit. |
| `vercel.json` | edit | `X-Robots-Tag: noindex` row for `/data/mochila.json`, as `learn.json` has |
| `src/EGM.md` | edit | list the four new `src/` files |
| `feature_list.json`, `claude-progress.md` | edit | `feature_list.json` gets one new entry with the next free id (read the file; `braga-071` today) and these fields, as `braga-070` has them: `id`, `priority` (the number of the id), `area: "walk"`, `title` ("Play v3 phase 2: Mochila core, store and data (no UI)"), `user_visible_behavior` ("None: no UI until Phase 3"), `status: "in-progress"`, `verification` (`npm test`; `npm run verify`; `node scripts/check-play3.mjs`; `node scripts/check-play3.mjs --strict`; the rolldown command of Gates item 5), `evidence` (one dated line with the test count, the byte counts and the `check-play3` output), `notes` (branch, the five `src/` files). `claude-progress.md` gets one dated paragraph. |
| `docs/specs/play-mobile-v3.md` | edit | the 15 one-line pointers of "Pointers for the parent" (docs commit; no code) |
| `docs/specs/play-mobile-v3-phase-3.md` | edit | its "Prerequisites" table, only if a name above changed in the build (the build fixes the table in the same commit) |
| `docs/evidence/play-mobile-v3/phase-2.json` | new, `git add -f` | the evidence of Gates item 6 |

This table is the full write allowlist of the build: no other path changes. The stand-in under `docs/evidence/play-mobile-v3/phase-2-standin/` already exists (it comes with this spec) and the build does not edit it. `scripts/dressing.test.mjs` does not change in Phase 2: `check-play3 --strict` exits 0 on its pinned dates (`:507`, `:512`) because the planned-set message is a notice. It does not change in Phase 3 either: Phase 3's icon rule reports a missing icon file as a notice and a bad file as an error, never as a warning (Phase 3, Icons, "check-play3 icon rule"), and it hooks into the `checkMochila` adapter below, so the adapter keeps `warnings: []`. No file under `src/` that `main.js` imports changes. The `src/` diff is exactly five files: `mochila-core.js`, `mochila-rules.js`, `mochila-store.js`, `mochila-check.js` and `EGM.md`.

## Gates

1. `npm test` passes with `scripts/mochila.test.mjs`. Cases:
   - `readMochilaSave`: `null`; bad JSON; `[]`; `{"v":2}`; each field of the cleaning table, one bad and one good case; unknown ids kept; unknown top-level key dropped; `n` raised to `d`; a section that is not an object (`"items": []`) is empty and `bad` is `null`; the ymd `20261399` is dropped and `20240229` kept; an id `__proto__` is dropped and `Object.prototype` is unchanged; an id `constructor` in `items`, `pets` and `places` is read as an own key, and a save without it gives no entry (see the `own` cases below).
   - `levelOf` at 0, 1, 2, 3, 6, 7, 8. `stroke`: a pet id `constructor` on an empty save gives `{ point: true, level: 1, levelUp: true }` and a real own entry (not the inherited function); first, repeat the same day, next day, third day gives level 2, seventh day gives level 3 and `levelUp` once at each step; an earlier `ymd` gives no point and leaves `last`, while `n` grows; alternating `20261203`, `20261204`, `20261203`, `20261204` gives 2 points, not 4.
   - `nightYmd`: Lisbon 2027-06-23 23:00, 2027-06-24 01:00, 2027-06-24 07:59 give 20270623; 2027-06-24 08:00 and 09:00 give 20270624. Winter (UTC+0) and summer (UTC+1) each once.
   - `hash01`: the three pinned values; the result is in [0, 1) for 1 000 inputs.
   - `sorteTap`: taps 1 to 16 on one night: `gained` true for 1 to 15, `milestone` 3, 7, 15 once each, tap 16 `gained: false`; a later `nightYmd` resets `n`; `best` keeps the maximum across two nights; `total` adds across nights; after 15 taps on night `20270624`, a tap with night `20270623` gives `gained: false` (an earlier night never reopens the cap). Return values: tap 15 is `{ gained: true, n: 15, best: 15, milestone: 15 }`; tap 16 is `{ gained: false, n: 15, best: 15, milestone: null }`; at the cap with `years[year]` absent (delete the entry, or pass a `year` other than the stored night's) it is `{ gained: false, n: 15, best: 0, milestone: null }` and `years[year]` is still absent afterwards; a `year` of 1999 or 3000 or `2026.5` gives `gained: false` and leaves the save deep-equal to its copy.
   - `grant`: `years: true` new, repeat, next year; `years: true` with `year` 1999 returns false and writes nothing; `years: false` first and second; an item id `constructor` with no saved entry is granted as new; a row with `how: 'mission'` returns false and writes nothing; the Natal straddle of CUJ 8 (three grants with `year` 2026 on 20261220, 20270103, 20270105) holds `years: [2026]` for each item.
   - `visit`: first true, second false; a place id `constructor` is true the first time. `normPt('o Bolo-Rei') === 'o bolo-rei'`. `souvenirWords` on the real `festas.json` and a fixed fixture glossary in the test file (the 22 `glossary[].line.pt` values of `data/learn.json` at main `90ae44e`, copied in, so Phase 5's new entries cannot change the result): `martelinho` and `bolo-rei` are left out; a held `pastel` is in; a not held item is out; with every item held the result has 10 entries.
   - `mochilaModel`: every source `null` (empty sections, `words: null`, `books.map((b) => b.id)` equals `['caderneta', 'guia', 'mapa']` and equals the ids of `doc.books`; the caderneta row's `avail` false and the mapa row's `avail` true, found by id, `stamps` null, `missions` `{ 0, 0 }`); a `caderneta` whose `festas`, `missions`, `routes`, `azulejo` and `words` are each `null` or missing; **festas null**: a `caderneta` from the real `cadernetaModel` called with `doc: null` gives `stamps` equal to `{ sets: [], routes: <its routes>, shards: <its azulejo.found> }` (not `null`), every `finds[].have` false, and the `caderneta-cheia` badge false; a doc whose `sights` is `[{ id: 'x' }]` gives one `places` row `{ id: 'x', kind: 'sight' }` after the landmarks; an item row `look` with `years: true` and a saved `years: [2026, 2027]` has `n: 2`, and a saved entry with no `years` has `n: 1`; full fixtures, where `caderneta` comes from the real `cadernetaModel` called with the real `data/festas.json`, `MISSIONS` and fixture saves, then edited (a mission best, a find, a stamp year, a quiz `gold`, a route with gold, an azulejo shard, a daily word, a learn errand pass, two pets, three places, learn summary); an unknown pet id in the save is not in `friends`; an unknown item id is not in `items`; a pet with `n: 0` is not `met`.
   - `badgesFor(model, doc)`: each of the 8 fixed families true and false at its `rule.n` and one below; the entry order is the order of `doc.badges`; `natal-2026` from the three items with 2026; two years give two entries in ascending order; `sao-joao-2027` from `best` 15 and not from 14 (the key `"2027"` becomes the number 2027); no year gives one unearned entry.
   - The store (node, a stub `localStorage`): read of an empty key; `update` persists; a `bad` value is copied once, not twice, and a `-bad` key that already holds a text is not overwritten by a later, different bad value (after `resetStore`); `setItem` throws on the first write (the memory copy serves the next `read`); `fn` throws (nothing written, the error goes up); with `setVisitGuard(() => true)`, `update` does not call `fn`, returns `undefined` and storage is unchanged; with that guard and a damaged value in `braga-mochila-v1`, `read()` returns the empty save and `braga-mochila-v1-bad` is absent, and after `setVisitGuard(() => false)` the next `read()` makes the copy once; with `() => false` it works and an `fn` that returns `false` gives `false` (not `undefined`); `setVisitGuard` called twice keeps the second function; `resetStore` clears the guard; a source test that `localStorage` appears in `mochila-store.js` and in none of `mochila-core.js`, `mochila-rules.js`, `mochila-check.js`.
   - `mochilaErrors` and `mochilaNotices`: one failing fixture per rule M1 to M14 (M10 with the error case and the notice case); the real `data/mochila.json` gives `mochilaErrors` `[]` and one notice, for `fartura`; the `natal-braga` quote contains `Praça da República`.
2. `npm run verify` passes. `node scripts/check-play3.mjs` prints `note: item fartura: set sao-joao is not in dressing.json yet (planned)` and exits 0; the same with `--strict` exits 0 (the message is a notice). `npm test` runs `scripts/dressing.test.mjs` unchanged and green. The note disappears by itself when Phase 8 adds the set.
3. `npm run check:pt` runs against a local LanguageTool server and passes, or the evidence records "no local server" (the script exits 2 without one, and `check:pt` is not in `verify`). Each exception in `lt-exceptions.json` has a reason.
4. `node scripts/check-hud.mjs` gate mode: the default states pass at four sizes and three languages; `play3-off` passes where it runs (`runPlay3` runs it at `phone-p` and `desktop` in `en` only and returns at once for the other cells). `play3-off` now also asserts that no request matches `/\/(dressing|mochila)/` (trivial in Phase 2; it guards Phases 3 on). The same regex is in the Files row, so the gate and the edit read alike. The regex applies to the one pass that `gatePlay3Off` runs on main (no `play3` flag). Phase 3 adds a second pass with `play3=dress`; the regex cannot hold there (the dressing data and chunk load by design), so that pass has its own assert list, owned by Phase 3 (Gates item 6 and point 8 of its `check-hud.mjs` edit points).
5. Budgets. No scene object, no draw call and no chunk of the main entry changes, so gate 1 and the walk gates (2 and 3) are unchanged by construction. The evidence records `git diff --name-only main -- src`, which lists exactly `src/EGM.md`, `src/mochila-check.js`, `src/mochila-core.js`, `src/mochila-rules.js` and `src/mochila-store.js`, and an empty `git diff main -- src/main.js src/hud.js` (neither file is in the Phase 2 diff). A grep for `mochila` in those two files cannot be empty: `src/main.js:124` already holds `PLAY3_PARTS = ['dress', 'mochila', …]`, and it is the only match on main `90ae44e`; if the evidence records a grep, it records that one hit and no other. `npm run build` main entry grows by 0 B (compare the gzip of the main entry file with the build of main `90ae44e`).

   **Chunk bytes: measured at build, against a measured stand-in.** A stand-in of the planned code was built on 2026-11-30 and measured with the project's bundler. It is `docs/evidence/play-mobile-v3/phase-2-standin/` (`mochila-core.js`, `mochila-rules.js`, `mochila-store.js`): a plain, un-golfed build of the contracts above, with the real import of `festas-core.js`. Its logic was run in node (the three `hash01` pins, the `sorteTap` return values, the `grant` years, the `__proto__` and `constructor` cases, the store guard and the `-bad` copy all behave as this spec says, except that the stand-in's `read()` does not skip the `-bad` copy while the guard is true: that one condition measures 2 582 B for core and store on a copy, 6 B more, and the ceilings keep their values). The data, the tests and the node-only checker are not in it. `rolldown` 1.2.11 (the bundler of Vite 8; esbuild is not a dependency of this repo, and `npx esbuild` would download it and give other bytes), `--format esm --minify --platform browser --external ./festas-core.js`, then `gzip -9`:

   | Part | gzip | minified | Ceiling (stand-in + 30 %) |
   |---|---|---|---|
   | core + store | 2 576 B | 5 435 B | **3 349 B** |
   | rules alone (`./mochila-core.js` external too) | 847 B | 1 572 B | **1 101 B** |
   | core + store + rules in one chunk | 3 226 B | 6 807 B | 4 194 B (if a later phase puts all three in one chunk) |
   | comparable, same command: `festas-store.js` | 716 B | 1 282 B | none |
   | comparable, built chunk in `dist/static` of main: `caderneta-*.js` | 3 468 B | 7 387 B | none |

   Core alone is 2 346 B and the store alone 442 B (core external). The ceilings above are limits of this phase, not allowances for Phase 3: its chunk ceiling `X` is capped at 8 463 B whatever these two measure (Phase 3, "Bytes"). The earlier ceiling of 2 200 B was the 6 000 B of the parent (Chunk budgets text, `play-mobile-v3.md:926`, and the phase rows `:1093-1094`; the Limits table has no such figure) minus a guess for Phase 3; the measure says the core and the store alone are more than that, so the guess is dropped (see P2-R7, P2-R8 and Pointers 13 and 14). The stand-in is a plain build; a builder who writes tighter code lands below the ceilings, and one who adds logic the contracts do not name lands above them and must cut.

   Nothing imports these files in Phase 2, so `npm run build` does not bundle them. The builder measures with the same command on the real files, after the core, the rules and the store are written and before the data and the tests are final. Run from a checkout that has `node_modules`: the worktree has none, so run `npm ci` first, or use the `rolldown` of the main checkout (`~/Dev/braga-3d/node_modules/.bin/rolldown`; it only reads the files it is given). The fallback path in either checkout is `node_modules/rolldown/bin/cli.mjs`.

   ```text
   S=$PWD/src        # for the stand-in: S=$PWD/docs/evidence/play-mobile-v3/phase-2-standin
   R=node_modules/.bin/rolldown
   printf "export * from '%s/mochila-core.js';\nexport * from '%s/mochila-store.js';\n" "$S" "$S" > /tmp/mochila-entry.js
   $R /tmp/mochila-entry.js --format esm --minify --platform browser --external ./festas-core.js --dir /tmp/mochila-size
   cat /tmp/mochila-size/*.js | gzip -9 | wc -c        # core + store; at most 3 349
   printf "export * from '%s/mochila-rules.js';\n" "$S" > /tmp/mochila-rules-entry.js
   $R /tmp/mochila-rules-entry.js --format esm --minify --platform browser --external ./festas-core.js --external ./mochila-core.js --dir /tmp/mochila-rules-size
   cat /tmp/mochila-rules-size/*.js | gzip -9 | wc -c  # rules alone; at most 1 101
   ```

   **What the two numbers measure, once.** The command above is the one measure. "Core + store" is the output of `export *` from the core and the store, so it counts every export, `souvenirWords` and `normPt` too (128 B). Phase 3's real chunk imports neither and the bundler drops them, so the measure is conservative for Phase 3. Phase 3's Gate 8 measures a different thing, the built `mochila` chunk (core, store, sheet and `mochila-icons.js`). **Later phases:** X is fixed at Phase 3's merge. When Phase 4 adds a second dynamic importer of the core and the store, the bundler may hoist them into a shared chunk; Phase 4 re-baselines that chunk in its own evidence, and Phase 3's per-file figure then stops matching a built chunk one for one.

   **The rule:** the two numbers are measured at build and recorded in the evidence even when they pass. Each must stay at or below its ceiling. **Cut list, in this order, when one is over:** (1) move `souvenirWords` and its tests to Phase 5, its only user (128 B, measured on the stand-in: core and store are 2 576 B with it and 2 448 B without it). **This cut helps the ceiling of this phase only:** it frees 0 B in Phase 3's chunk, which never imports `souvenirWords`; (2) drop `finds[].icon` from the model (the sheet reads it from `doc`; `model.books` has no icon field, so there is nothing to drop there). Phase 3 reads each find's icon by key from `doc.finds` whether or not this cut is taken (Phase 3, Prerequisites), so the cut breaks nothing there; (3) drop the sorted-unique cleaning of `items[].years` to "integers in range". If it is still over after the three cuts, **stop and report** the numbers to the orchestrator: the ceilings are not raised in this phase. `festas-core.js` (and its import `calendar-core.js`) sit in the shared chunk that `festas=1` already loads, so they count for no mochila part (parent Chunk budgets rule); the core does not import them at all.
6. Evidence `docs/evidence/play-mobile-v3/phase-2.json`: the test counts, the two byte counts, the `check-play3` output, the `check:pt` result. Added with `git add -f`.
7. `play3-off` grows by one row: the `mochila` request check (parent Phase gates item 7). Structural-5-7 is settled by this row.

## Risks

| # | Sev | Lik | Risk | Mitigation |
|---|---|---|---|---|
| P2-R1 | M | M | The `have` rule for `errand` needs `learn.summary().errands`, which Phase 5 builds. | `learn` is nullable; `galao` stays empty until Phase 5. The test uses a fixture of that shape, so Phase 5 builds to a fixed contract: `summary() -> { total, have, due, byCat: { <cat>: { have, total } }, errands: { <id>: { passes } } }`. |
| P2-R2 | M | M | A cleaning rule is too strict and drops a valid value (a year outside 2000 to 2999, `n` over 15). | Bounds come from the rules of the parent (D30 cap 15). Every dropped field has a test. A drop never writes: only the next `update` rewrites the save. |
| P2-R3 | L | M | The hand-written ru lines read poorly. | `reviewed: false`; the owner reads the ru lines at ship-text (parent Rollout). |
| P2-R4 | M | L | `check-pt` rejects a placeholder line. | Replace `{x}` before sending; if LanguageTool still flags a line, the exception has a reason. |
| P2-R5 | L | L | A second module writes the save, or a writer runs in a visit. | The only exports that write are `store.update` callers inside Phases 4, 7, 9 and 11, each with a rules function. A grep test in `mochila.test.mjs` asserts that `localStorage` appears only in `mochila-store.js` among the new files. The visit guard (P2-D9) refuses `update` in a visit whatever the caller does; each writer's installer calls `setVisitGuard(isVisit)` first; Phase 3's source test pins that call and Phase 4's visit step asserts the refusal; Phase 11's grant runs in `createPlay3Walk` (P2-D9) and its `dress-natal-item` visit variant asserts the refusal; Phases 4, 7, 9 and 11 add no second writer of the key. |
| P2-R6 | L | L | A rollback after a `v: 2` build loses the `v: 2` data from the live key. | The raw text is copied to `braga-mochila-v1-bad` before the overwrite, when that key is empty. No restore code (P2-D7). |
| P2-R7 | M | M | A measured ceiling is not met (core and store 3 349 B, rules 1 101 B). | Measure at build against the stand-in, then the cut list, then stop and report (Gates, item 5). The ceilings are never raised here. |
| P2-R8 | H | H | The parent figure `mochila` ≤ 6 000 B (Chunk budgets text and phase rows, not the Limits table) cannot hold the measured numbers: the core and the store alone are 2 576 B on the stand-in, and the comparable Caderneta chunk is 3 468 B, so a Phase 3 chunk of core, store, sheet and icon fallbacks is expected near 6 100 to 6 600 B. | The Phase 3 spec sets the `mochila` chunk ceiling by measure (its Gates, item 8) and lists the cut list; this phase records its own numbers and moves the rules out of that chunk (P2-D11). Pointer 13 asks the owner to restate the parent limit. |

## Deferred findings (parent table)

- **impl-4-3 (text):** settled. Every pt, en and ru line of Phases 2 and 3 is above or in the Phase 3 spec.
- **structural-5-7:** settled (Gates, item 7). **structural-5-8:** ids are decoded at the top of this file. **structural-5-11:** the cells of this file are one fact each; no cell holds a procedure.

## Pointers for the parent

One line each, added to `play-mobile-v3.md` when this spec is accepted: (1) `mochilaErrors` and `mochilaNotices` live in `src/mochila-check.js`; (2) `grant` takes the item row, and its `year` is the festival season (the `year` of the calendar row); (3) `mochilaModel` takes no `ymd`; (4) item rows have `hint`; the file has `icons`, `books`, `finds`; its `ui` object has 12 keys (`no_learn`, `open_book`, `open_caderneta`, `no_caderneta`, `open_map`, `due`, `level`, `years`, `empty`, `where`, `visit_line`, `entry_natal`; the parent lists 11 and lacks `no_caderneta`; rule M3 enforces the 12); (5) badges are ten families, year families repeat per year, and `badgesFor(model, doc)` reads thresholds from the data; (6) `model.stamps` is `{ sets, routes, shards }`; (7) the learn `summary()` contract of P2-R1; (8) item icons are images (Phase 3 spec), not hand-drawn SVG; (9) `normPt` is exported by `mochila-core.js`, and Phase 5 (not Phase 3) builds `glossaryPt` with it and calls `souvenirWords`; (10) the store refuses writes, the `-bad` copy included, while its visit guard is true; each installer that can write (Phases 3, 4, 7, 9 and 11; Phase 11's grant runs in `createPlay3Walk`) calls `setVisitGuard(isVisit)` first, Phase 3's source test pins the call, Phase 4's `postal` visit step asserts the refusal on the first real writer, and Phase 11's `dress-natal-item` visit variant asserts it for the grant; (11) a pet point needs a strictly later Lisbon day, and a night day never reopens once a later night is stored; (12) the Phase 5 learn `summary()` test runs the Phase 2 model test against the real `summary()` (the `errands.galao.passes` key of P2-R1); (13) the parent figure `mochila` ≤ 6 000 B (Chunk budgets text, `play-mobile-v3.md:926`; phase rows `:1093-1094`) is replaced by the measured ceilings of Phases 2 and 3 (P2-R8; the owner may restate the limit); (14) `mochila-core.js` keeps the model and the save cleaning, and the writer rules are in `mochila-rules.js` (P2-D11); the parent text "`mochila-core` rides in the chunk" means the core and the store; (15) `data/mochila.json` has `icon_v`, the cache version of the images, raised by the owner in the same commit that adds or replaces any icon image (the "Icons" bullet of Part `mochila`).

**Owners.** Each pointer has one owning spec, whose wording wins; the other spec lists the same fact as a cross-reference only (round 3). Phase 2 owns: 1 to 7, 9, 10 (the visit guard), 11, 12, 14, 15 (`icon_v`), and the shape of `doc.books` (exactly `caderneta`, `guia`, `mapa`, in that order; it belongs to pointer 4). Phase 3 owns: pointer 8 (icons are images; its own pointer 2 is the text) and pointer 13 (the 6 000 B figure; its own pointer 9 is the text, and it sets the ceiling `X`). Where Phase 2 says "see Phase 3" for these two, it is the cross-reference.
