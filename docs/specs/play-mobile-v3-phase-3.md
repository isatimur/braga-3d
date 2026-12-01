# Spec: Play mobile v3, Phase 3 — the Mochila sheet, key B, menu entry, Caderneta `buildModel()`

Status: **Rev. 5.1 — accepted: EGM round 5 clean (0 Blockers, 0 Majors; 12 Nits open for the builder, see `docs/egm-review/play-mobile-v3-phase-3-round5.md`).** Before that: **Rev. 5, EGM round 4 resolved** (findings and answers in [`docs/egm-review/play-mobile-v3-phase-3-round1-resolution.md`](../egm-review/play-mobile-v3-phase-3-round1-resolution.md), [`docs/egm-review/play-mobile-v3-phase-3-round2-resolution.md`](../egm-review/play-mobile-v3-phase-3-round2-resolution.md), [`docs/egm-review/play-mobile-v3-phase-3-round3-resolution.md`](../egm-review/play-mobile-v3-phase-3-round3-resolution.md) and [`docs/egm-review/play-mobile-v3-phase-3-round4-resolution.md`](../egm-review/play-mobile-v3-phase-3-round4-resolution.md); Detailed Implementation › Per-phase review rule of [`play-mobile-v3.md`](play-mobile-v3.md) Rev. 5.1). Written 2026-11-30 on `spec/play-v3`. The source tree it describes is main `90ae44e` (the specs sit above it). This spec file changes no other file; the build changes the files in "Files". Builds on [`play-mobile-v3-phase-2.md`](play-mobile-v3-phase-2.md) (the core, the rules, the store, `data/mochila.json`). Where this file differs from the parent after the review, this file wins; the pointers are at the end.

Finding ids are `<reviewer>-<round>-<n>`; `X-<n>` is the second reviewer pass. The parent table says what each finding is.

Rev. 5 (2026-11-30): the sheet markup is pinned (the element and class of every heading, count, detail line, button and link; Gate 3 uses those selectors); the Palavras button `button.mo-learn` has a stated press and a gate step; `src/mochila.css` has concrete values (a stylesheet block of about 1 KB gzip); the visit-guard rule names Phase 11; the sheet reads each find's icon from `doc.finds`, so the `finds[].icon` cut of Phase 2 breaks nothing; `buildModel()` catches a throw and returns null, which the "Caderneta did not load" path covers; the Prerequisites cite Rev. 5; the `-bad` copy is skipped in a visit (Phase 2 P2-D9); the image gate counts unique URLs; the cut-list note and the Phase 4 re-baseline are stated; `SECTIONS` is declared; the Gate 1 regex and the Gate 3 step 9 read are written out; the parent's column rule joins the pointers.

Rev. 4 (2026-11-30): the `phone-p` grid is re-derived from the real full-height sheet (390 px wide, `hud.css:249`; 366 px only at peek), with columns and slot widths per layout and per height, and Gate 3 step 4 asserts them (peek too); a missing icon file is a notice, so `check-play3 --strict` and `scripts/dressing.test.mjs` stay green, and the hook into `check-play3.mjs` is written out (call site, return values, the `--icons` option, tests); the second `play3-off` pass has its own assert list; the Books table looks books up by id; the nits (`festasEmit` mapping, `ui.no_caderneta`, `sw.js` cite, `mochila_open` in `type`, evidence paths, pointer owners, the X cap) are fixed.

Rev. 3 (2026-11-30): the slot grid is computed from the real sheet widths (a 4, 3, 4, 4 column row at the four gate sizes); `installMochila` calls `setVisitGuard(isVisit)` first and a source test pins it; the byte ceiling is a measure-first rule, not a subtraction, and the parent limit is flagged; a replaced icon reaches returning users through `?v=<icon_v>`; the disabled Caderneta book has its own reason line; the book table, the `mochila.js` import list, the display-text sources, the badge lookup key and the runtime edge cases are written out; Gate 3's counts are derived in the file.

## Prerequisites

Phase 3 starts only when Phase 2 is built and merged. Check: `git ls-files src/mochila-core.js src/mochila-rules.js src/mochila-store.js src/mochila-check.js data/mochila.json scripts/mochila.test.mjs` lists all six (`mochila-check.js` is the file the `checkMochila` adapter calls; the default `iconsDir` is `new URL('../assets/mochila', import.meta.url).pathname`; `FILES` is `check-play3.mjs:78-82` on main), and `node --test scripts/mochila.test.mjs` passes. The names below are the Phase 2 contract as of Rev. 5 of both specs (Rev. 4 pinned `doc.books`, the icon rule in the `checkMochila` adapter and the Gate 5 diff test; Rev. 5 adds the `-bad` skip in a visit and the Phase 11 guard rule). If the Phase 2 text changes a name, the builder follows the final Phase 2 text and fixes this table in the same commit (the Files table lists this spec as an edit for that reason).

| Phase 2 item | What Phase 3 uses | Where |
|---|---|---|
| `src/mochila-core.js` | `mochilaModel({ doc, save, caderneta, learn, petsDoc, festasDoc, landmarks })`. The input named `learn` is the learn **summary** (`{ total, have, due, byCat, errands }`) or null, never the learn instance. Phase 3 names it `learnSummary` in its own code. Phase 3 does not import `mochila-rules.js` (the writer rules, P2-D11) and does not call `souvenirWords` or `normPt` (Phase 5 does). | `mochila.js` |
| `src/mochila-store.js` | `store.read()` and `setVisitGuard(isVisit)`. Phase 3 never calls `store.update`. | `mochila.js` |
| `data/mochila.json` | `review.status`; `icon_v`; `icons`; `books[{ id, icon }]`; `items[{ id, word, gloss, sentence, hint, source, icon, years }]`; `finds[{ key, icon }]`; `badges[{ id, title, hint, icon }]`; `sources[{ id, url }]`; `ui.{ no_learn, no_caderneta, open_book, open_caderneta, open_map, years, empty, where, visit_line }`. The keys `ui.due` (Phase 5), `ui.level` (Phase 6) and `ui.entry_natal` (Phase 4) are not used here. | `mochila.js` |
| model fields | `books[{ id, avail, count }]` (exactly three rows in the order `caderneta`, `guia`, `mapa`, read here by id; Phase 2 M5 pins `doc.books` and the order), `items[{ id, have, n, years, from }]`, `finds[{ set, id, have, icon }]` (Phase 3 reads `set`, `id` and `have` only. **It takes the icon by key from `doc.finds`**, `doc.finds.find((f) => f.key === set + '/' + id)?.icon`, never from `find.icon`, so Phase 2's cut of `finds[].icon` from the model, if taken, changes nothing here), `stamps` (null only when `caderneta` is null; else `{ sets: [{ set, quiz, years }], routes: [{ id, gold, done, total }], shards }` with `shards` a number and `sets` an array, `[]` when the festas doc did not load), `places[{ id, have, kind, ymd }]`, `words`, `badges[{ id, family, year, have }]`. | per-section table below |
| `scripts/mochila.test.mjs` | exists after Phase 2; Phase 3 appends cases (new in Phase 2, "edit" here). | Files |
| `scripts/check-play3.mjs` | Phase 2 made it read `mochila.json` through the `checkMochila` adapter (`warnings: []`, a pinned `summary`); Phase 3 adds the icon rule inside that adapter and the `--icons` option. | Files |
| `scripts/check-hud.mjs` `gatePlay3Off` | Phase 2 changed the regex to `/\/(dressing\|mochila)/`; Phase 3 adds rows. | Gates |
| `vercel.json`, `check-pt` | Phase 2 did both; no Phase 3 edit. | none |

Two Phase 2 facts that this spec relies on (both hold in Phase 2 Rev. 5; a later change must keep them): (a) `mochilaModel` with a `caderneta` whose `festas` is null (a festas doc that failed to load) gives `stamps = { sets: [], routes, shards }`, never null, and no call throws (Phase 2 "Inputs"; `festas-core.js:307-308` is the real shape); `stamps.shards` is the number `caderneta.azulejo.found`; (b) `doc.icons` holds the 34 ids of the table below in that order, including `cat` and `dog`, which Phase 6 draws (X-12).

## Overview

A walker in Braga collects things in five places: the Caderneta, the phrase book, missions, the tile game and the festivals. Nothing shows them together, so a player cannot see what is left to find or why to walk on. Phase 3 gives the player one sheet that shows every collection, with an empty slot for each thing still to find, and writes nothing.

Phase 3 puts the backpack on screen. A new HUD sheet, `mochila`, shows seven sections (Livros, Lembranças, Achados, Carimbos, Postais, Palavras, Emblemas). Amigos joins in Phase 6. In walk mode the player opens it with key B or with "⋯" › Mochila (group Play, before the Caderneta). In map mode a tools button opens it. The sheet reads every collection and writes nothing.

The phase also adds `buildModel()` to the Caderneta, so the Mochila reads the festas, missions, quest and game saves through the Caderneta's own readers. It adds a key option to `menu.add`, the one canonical string table of the Mochila, and the icon manifest (32 image icons made later, each with a fallback glyph; `cat` and `dog` wait for Phase 6).

The part is behind `?play3=mochila` (or `play3=1`). It needs `hud=2` and `festas=1`, which the flag implies (parent D1; `main.js:129-135, 151`). On `/play` the flag also turns learn on (`LEARN`, `main.js:135`). Without the flag nothing loads.

**Notation.** `ui.<k>` is `doc.ui.<k>` of `data/mochila.json`, a Line shown with `L()`. `t('…')` is a ru-keyed row of `src/locales/ui.js`. `L(line)` is the line in the UI language (en when empty); `G(line)` is the gloss language (en in a pt or en UI, ru in a ru UI). `fill(s, vars)` replaces `{name}` placeholders. `mochila.js` holds its own copies of `el`, `L`, `G`, `fill` and `host`; it does not import them from `caderneta.js` (that would pull the whole Caderneta chunk into this one).

## Goals and Non-Goals

### Goals

| # | Goal | Measure |
|---|---|---|
| G1 | One sheet shows every collection and its empty slots. | Gate states `mochila` and `map-mochila` (12 cells each: 4 sizes × 3 languages) |
| G2 | Key B opens and closes the sheet on a keyboard; the menu entry and the tools button do the same on touch. | The same states; `hud-core.test.mjs` for the pure key rule |
| G3 | Counts equal the saves, and opening the sheet changes no save. | Projection equality on the Caderneta precedent keys; `braga-mochila-v1` absent; a source test that `mochila.js` cannot write |
| G4 | Each string has one home, in three languages. | The canonical table below; `mochilaErrors` and a `ui.js` test |
| G5 | The sheet works with no image file, with no learn and with a failed festas doc. | Fallback glyphs; the `no_learn` line; gate steps 11 and the `mochila-nodoc` state |

### Non-Goals

- Postcard toast, sights, the burst (Phase 4). Souvenir grants by Look and tap (Phases 9, 11).
- **Moved to Phase 5:** the word rings, the `due` badge and line, `words()`, `refresh()`, the join of `souvenirWords` to learn (P3-D7), and the four ring-title `ui.js` rows. Reason: `learn.summary` does not exist on main, so none of it can run or be tested today (X-3).
- **Moved to Phase 6:** the Amigos section, `petsDoc`, `COAT_HEX`, the cat and dog art and masks, the `Друзья` row (X-12). **Moved to Phases 7 and 9:** the `pet-stroke` C and `sorte-tap` H rows of `KEYS_HUD` (the Phase 3 test adds only B).
- `action.set({ icon })` (Phase 7, P3-D8).
- Generating the 32 icon images. This file lists them and says how they are made; the owner runs that step.
- Any change of a save, of `festas-core.js`, of `learn-core.js` or of the scene. The one change in `learn.js` is the word `openBook` added to the object it returns (P3-D11).

## Decisions (defaults)

The owner said "don't ask". The default is in bold. D-rows of the parent that bind: D2 (keys), D6 (the Mochila is the hub; the Caderneta stays and is the first book), D7 (one new save, other sections read-only), D21 (the sheet shows text, so it ships at ship-text).

| # | Question | Options |
|---|---|---|
| P3-D1 | Key B | **`menu.add({ kbd })`. In walk mode a key press runs `menuKeyTarget(items, mode, code, openId)` (new, pure, in `hud-core.js`). It returns the item whose `kbd` matches, whose `modes` include the mode, and only when no sheet is open or the open sheet has the item's own id. When the open sheet is the item's own, the key closes it. Any other open sheet blocks the key, so B never replaces a mission dialogue. With the "⋯" menu open, B closes the menu first, then does the same.** / B always opens (a mission dialogue would vanish) / a new action (B is not a context action) |
| P3-D2 | Where the Mochila installs | **In `main.js`, after the Caderneta line, when `MOCHILA = FESTAS && play3.has('mochila')`. The install waits for the doc (`r?.doc`), the festas doc and the Caderneta handle, then adds the menu item and the tools button. A missing, failed or unreviewed `data/mochila.json` installs nothing: no menu item, no tools button.** / install at boot with no doc (an empty sheet) |
| P3-D3 | Doc load | **Reuse `loadFestasDoc` from `festas-store.js` with the `mochila.json` URL. It does the fetch and the review gate (`learnAllowed`). No new loader. It logs `festas: no data`, so the Mochila adds its own `console.info('[braga] mochila: no doc')` when `r.doc` is null.** / a copy of the gate (a second place to fix) |
| P3-D4 | Book slots | **One tap does the action (the table "Books" below gives the three): the action opens the other sheet, because `hud.open` closes the open sheet first (`hud.js:404-420`), so no handler calls `hud.close`. An enabled book shows no detail. A disabled book (`aria-disabled="true"`, still focusable, its click handler runs) shows its reason in the books section's `div.mo-detail`: `ui.no_learn` for Guia, `ui.no_caderneta` for a Caderneta that did not load (its own line, so the reason never invites the failed action: `ui.open_caderneta` stays the label and `aria-label`). `mapa` is absent in map mode.** / select first, then a button (two taps for a shortcut) |
| P3-D5 | Photos | **Postcards show the `postcard` icon in the slot and the landmark photo only in the detail, one image at a time, with its credit. 30 photos in a grid would load about 30 files of 100 KB or more.** / photos as slot art (30 requests on open) |
| P3-D6 | Empty slots | **A dashed outline and the dimmed icon, so the player sees what to look for. The item name is not shown, except as the slot's `aria-label` and in the detail on tap.** / a question mark (hides the goal; a player cannot tell what to look for) |
| P3-D7 | `words()` and learn | **Not built in Phase 3.** Phase 2 has `souvenirWords` and its tests. Phase 5 wires it: `learn` takes `festasWords` and `syncWords()` from hud-one Phase 5, its `feedWords` may accept only `f:` and `w:`, so Phase 5 adds `m:` in `learn-core.js`, adds `words()` to the Mochila and builds the glossary set. / build `words()` now (dead code, and a sync API over a promise doc) |
| P3-D8 | `action.set({ icon })` | **Moves to Phase 7.** / keep in Phase 3 (dead code for four phases) |
| P3-D9 | Image icons | **32 transparent WebP files, 96 px, in `assets/mochila/<id>.webp`, requested as `…webp?v=<doc.icon_v>` (see "Icon cache" in Icons and the trade-off table). A missing or failed file draws a fallback glyph. A missing file is a **notice** in `check-play3` until Phase 11: it prints `note:`, exits 0 and `--strict` does not fail on it (so `scripts/dressing.test.mjs:507,512` stay green and are not edited); a file that exists and is wrong is an error. Phase 11 turns the notice into a warning when all 34 files exist (Icon rule below). This replaces the parent's "hand-drawn SVG, no image file". Origin: the owner wrote in chat on 2026-11-30: "also u can use just for images te codex" (the built-in Codex image generation, the skill `codex-gpt-image-2-5-flare`). The chat has no link; the sentence is quoted here.** / hand-drawn SVG only |
| P3-D10 | Section Amigos | **Not in Phase 3. The sheet has seven sections; Phase 6 adds Amigos with `petsDoc`.** / a hidden section behind a null `petsDoc` (dead code until Phase 6) |
| P3-D11 | How the Mochila reaches `openBook` | **Add `openBook` to the object `createLearn` returns (`learn.js:416`, `const api = { update, dispose }` becomes `{ update, dispose, openBook: () => !disposed && (openBook(), true) }`). It returns `true` when it opened the book and `false` when the learn part is disposed (`learn.js:429`: `addExtra` can dispose it while `main.js` still holds the object; the `disposed` flag is `learn.js:95`), so the Guia press shows `ui.no_learn` instead of doing nothing. The function exists at `learn.js:208` and the menu item `learn-book` already calls it (`:272`); only `debug.learn` exposes it today (`:438`).** / read `window.__braga.learn.openBook` (production code on a debug handle) / leave Guia disabled until Phase 5 (a dead book) |
| P3-D12 | While `open()` waits | **`open()` ignores a call while one is pending (`busy`), and drops its result when another sheet opened meanwhile. The wait has a ceiling: `buildModel()` awaits `loadQuest()`, an untimed fetch (`caderneta.js:40-42`), so the await is raced against a 4 000 ms timer that yields `null` (the "Caderneta did not load" case; so is a null from the `catch` of `buildModel()`), and `busy` is free after at most that time.** / newer call wins, as the Caderneta does (a second B would never close the sheet) |

## CUJs

1. **Open the backpack (CUJ 5 of the parent).** Phone 390×844, `/play?play3=mochila&unreviewed=1`, walk mode, seeded saves. The player taps "⋯" › Mochila. The sheet opens full height with sections Livros, Lembranças, Achados, Carimbos, Postais, Palavras, Emblemas, in that order. Held slots are bright. Empty slots have a dashed outline.
2. **A held souvenir.** The player taps `pastel`. The slot has `aria-pressed="true"`. Under the grid: "o pastel", the gloss, one sentence with its translation, Ouvir. A tap on `guitarra` (empty) shows "Ainda não tens isto." and "Termina a missão do Sr. Armando."
3. **A book.** The player taps the Caderneta book. The Mochila closes and the Caderneta opens. B on a keyboard, with the Caderneta open, does nothing.
4. **Key B.** Desktop, nothing open. B opens the sheet; B again closes it; Esc closes it; B inside a text field does nothing; B with the mission dialogue open does nothing; B with the "⋯" menu open closes the menu and opens the sheet.
5. **Map mode.** `/`, map mode, a place card open. The tools button "Mochila" opens the sheet and the place card closes (hud-one G4). The Mapa book is absent.
6. **No learn.** On `/` (no learn), Palavras shows "Abre o guia de conversação em /play." and no button; the Guia book is disabled and, pressed, shows that line.
7. **No image.** Every `assets/mochila/*.webp` request fails. Each slot shows its fallback glyph. No error is thrown.
8. **A visit.** In a calendar visit the sheet shows `ui.visit_line` under the head ("Visita: o progresso não fica guardado"). Phase 4 proves this in its `postal` visit step, since a visit needs the calendar.
9. **A failed doc.** `data/mochila.json` fails: no menu item and no tools button. `data/festas.json` fails: the sheet opens, Achados are all empty, Carimbos shows only the route and shard slots.

## Contracts

### `installMochila` (`src/mochila.js`, lazy chunk)

```text
installMochila({ hud, mountTool, doc, mark, festasDoc, caderneta, landmarks, getLearn, goMap,
                 assetUrl, isVisit, onEvent })
  -> { open(section?), model(), dispose() }
```

**`mochila.js` imports, complete** (all inside the lazy chunk; nothing here is imported by `main.js`):

```js
import { t, language, locale } from './i18n.js';              // t(ru key), UI language, the locale string for dates
import { onVoices, pickVoice, speak } from './speech.js';     // as caderneta.js
import { mochilaModel } from './mochila-core.js';
import { store, setVisitGuard } from './mochila-store.js';
import { GLYPHS, glyphFor, BAG_SVG } from './mochila-icons.js';
import './mochila.css';
```

No other import. `el`, `L`, `G`, `fill`, `host` are local copies (see Notation); `assetUrl` comes in as an option; `lisbonDay`, `festas-core.js`, `data.js`, `city.js` and `learn-core.js` are not imported (each would move code into the chunk or the main entry). `installMochila` ends with `const offVoices = onVoices((vs) => { voice = pickVoice(vs, 'pt-PT'); });` (as `caderneta.js` does), and `dispose()` calls `offVoices()`.

| Option | Type | Value from `main.js` |
|---|---|---|
| `doc`, `mark` | the resolved `{ doc, mark }` of `loadFestasDoc` for `data/mochila.json` | `r.doc`, `r.mark` (`doc` is never null here) |
| `festasDoc` | festas doc or null | `fd?.doc ?? null` (`fd` is the resolved `festasDocLoad`) |
| `caderneta` | the Caderneta handle or null | the resolved `cadernetaLoad` (`.catch(() => null)` already, `main.js:1638`) |
| `landmarks` | array | the `landmarks` of `main.js:202`: 30 localized rows on the shipped data (`cleanLandmarks`, `data.js:26-49`, drops a row without finite coordinates, and a load failure substitutes placeholders, so the count is a fact of today's file, not a guarantee); the fields used are `id`, `name` (localized by `localizeLandmark`, `i18n.js:70`), `image`, `image_credit` |
| `getLearn` | `() => learn \| null` | `() => learn` (the `let learn` of `main.js:899`; it exists only on `/play`, after the first walk entry loads the learn chunk, `main.js:1598`) |
| `goMap` | `() => void` | `() => { if (walk?.active) walk.stop(); }` |
| `assetUrl` | `(path) => string` | `assetUrl`, the module-level import of `main.js:33` (`data.js:10`); not imported in the chunk, which would pull `data.js` in |
| `isVisit` | `() => bool` | `() => !!visit` (`main.js:498`) |
| `onEvent` | `(name, d) => void` | `festasEmit` (`main.js:169`); see "Event" |

Every name used at the install site except `assetUrl` (`learn`, `walk`, `visit`, `landmarks`, `festasEmit`, `festasNow`) is declared inside `start()` (`main.js:102`) before line 1638, so the install site sees them (X-7). `assetUrl` is the module-level import above, visible everywhere in the file. The sheet reads no clock (it writes nothing and shows saved dates), so there is no `now` option; the clock of the app is `festasNow` (`main.js:170`, `new Date()`, the wall clock) and Phase 4 passes it.

- **hud-one API it needs, by exact name, all on main (checked):** `hud.menu.add({ id, label, icon, group, order, modes, checked, onPress })` (Phase 3 adds `kbd`), `hud.open(id, el, { height, title, focus })`, `hud.close(id)`, `hud.openId`, `hud.mode`, `mountTool(btn, 'modes', { closes: true })`. `learn.openBook` is on main (`learn.js:208`) but not on the returned object until P3-D11. `learn.summary` is **absent on main**: the Phase 5 name is not built, so `learnSummary = learn ? (learn.summary?.() ?? STAND_IN) : null` always takes the stand-in `STAND_IN = { total: 0, have: 0, due: 0, byCat: {}, errands: {} }` (the Phase 2 contract, P2-R1) today.
- **Learn states** (one predicate, `canBook = hud.mode === 'walk' && typeof getLearn()?.openBook === 'function'`):

| State | Where it occurs | Guia book | Palavras |
|---|---|---|---|
| learn present, walk mode | `/play` with `play3=mochila`, after the first walk entry | enabled; press runs `learn.openBook()`; when it returns `false` (a disposed learn, P3-D11) the press shows `ui.no_learn` | the button `button.mo-learn` with the text `ui.open_book` (enabled), no ring, no line. **Press:** it does what the Guia book does: `getLearn().openBook()`. On `true` the phrase book opens through `hud.open('learn', …)`, which closes the open sheet first (`hud.js:404-420`, `learn.js:149`), so the Mochila sheet closes and no handler calls `hud.close`. On `false` (a disposed learn, P3-D11) the press shows `ui.no_learn` in a `p.mo-reason` inside the words section's `div.mo-detail` and does nothing else. |
| learn absent or map mode | `/`, or `/play` before the first walk entry, or `/play` in map mode | disabled; press shows `ui.no_learn` in the books detail | the line `p.mo-nolearn` with `ui.no_learn`, no button |

  `ui.no_learn` ("open the phrase book at /play") is true in both rows of the second state: the phrase book opens only in walk mode on `/play` (`learn-book` has `modes: ['walk']`, `learn.js:272`). So no "not yet loaded" line is needed (design_critic-1-4).
- The footer class: the festas code on main writes `p.fc-foot` (`festas.js:189`, `caderneta.js:104`). The Mochila appends one `p.fc-foot` with `t('Текст ещё не проверен носителем языка')` as the last child of `div.mo` when `mark` is true. `mochila.css` carries its own `.mo .fc-foot` rule (14 px, italic, `var(--text-2)`), because `festas.css:18` styles it only under `.fc`, and the `#hud-sheets .fc-foot` rule lives in `caderneta.css:51`.
- **Install.** The first statement of `installMochila` is `setVisitGuard(isVisit)` (Phase 2 P2-D9: the store refuses every write while `isVisit()` is true; the Phase 3 sheet never writes, so the call is for the writers of Phases 4, 7, 9 and 11, whose own installers repeat it, because their flags can be on without `play3=mochila`; Phase 11's Look grant runs in `createPlay3Walk`, the Phase 4 installer, and Phase 2 P2-D9 says where each call lives and who proves it). It is called once per install and `dispose()` does not clear it. Phase 3 pins it with a source test (Gates, item 1); the behavioural assertion that `update` writes nothing in a visit moves to Phase 4's `postal` visit step, the first real writer, and Phase 11 proves the grant path in the visit variant of `dress-natal-item` (Phase 2 P2-D9). Because the guard is set before the sheet's first `store.read()`, a damaged Mochila save read in a visit is not copied to `-bad` either (Phase 2, Store). Then it adds the menu item `{ id: 'mochila', label: t('Рюкзак'), icon: BAG_SVG, group: 'play', order: 5, kbd: 'B', modes: ['walk'], onPress: () => open() }`. The Caderneta item has order 10 and the learn item order 20, so Mochila is first in the group even though it installs later. Builds the tools button `button#mochila-toggle.tool.mode-btn` (`title` and label `t('Рюкзак')`, the `BAG_SVG` icon), mounted as the Caderneta does. The Mochila owns no `menu.note` (the Caderneta owns the `festas` note). It subscribes to `onVoices` (`pickVoice(vs, 'pt-PT')`) as the Caderneta does. `dispose()` removes both entries, unsubscribes from `offVoices`, closes the sheet if open.
- **`open(section = null)`.**

```text
const SECTIONS = ['books', 'souvenirs', 'finds', 'stamps', 'postcards', 'words', 'badges'];   // the Body table, in order
if (busy || disposed) return; busy = true; const before = hud.openId;
try {
  const cm = caderneta ? await Promise.race([caderneta.buildModel(), new Promise((r) => setTimeout(r, 4000, null))]) : null;   // the only await
  if (disposed) return;                                                                // dispose() ran while waiting
  if (hud.openId && hud.openId !== before && hud.openId !== 'mochila') return;   // another sheet won
  learn = getLearn(); learnSummary = learn ? (learn.summary?.() ?? STAND_IN) : null;
  model = mochilaModel({ doc, save: store.read(), caderneta: cm, learn: learnSummary, petsDoc: null, festasDoc, landmarks });
  render body; hud.open('mochila', body, { height: 'full', title: t('Рюкзак'), focus: true });
  onEvent('mochila_open', { type: SECTIONS.includes(section) ? section : null });
  scroll the section into view: body.querySelector('[data-sec="' + section + '"]')?.scrollIntoView({ block: 'start' })   // when section is a valid id; else the body stays at the top
} finally { busy = false; }
```

  No `SHEET_MODES` entry, so the sheet closes on a mode change, as the Caderneta does (`hud.js` `setMode`). `buildModel()` never rejects: it wraps `load()` in a `try/catch` and returns null on a throw (see "`caderneta.js`: `buildModel()`"), so a malformed quest file cannot become an unhandled rejection from the fire-and-forget `onPress`. A null result, from a caught throw or from the 4 000 ms timer, is the one "Caderneta did not load" case. `mochilaModel` and `store.read()` do not throw (Phase 2: the model never throws on odd input; `read()` catches a storage error).

  **Runtime edge cases (one rule each).**
  - *`dispose()` while `open()` waits:* `dispose()` sets `disposed = true`; `open()` re-checks it after the await and returns without touching `hud` (the `finally` frees `busy`). A `disposed` install ignores every later `open()`.
  - *`open()` on an open Mochila* (B is closed by the key rule, so this is `open('postcards')` from the debug handle or a later phase): the body is rebuilt from a fresh model, every detail is cleared, `hud.open` receives a new element and so closes and reopens the sheet, and the section scrolls to the top or to the section asked for. The emit fires again.
  - *A voice that arrives late* (`onVoices`): the variable `voice` changes; a detail already on screen keeps its buttons as they are; the next press builds its detail with the current `voice`, so Ouvir appears from then on. Not re-rendered.
  - *A held postcard with no date:* cannot occur (the cleaning step drops a `places` entry without a valid `ymd`, so `have` implies a date); if `ymd` is null the date line is left out.
  - *The model changes while the sheet is open:* it does not. The model is built once per `open()`; nothing refreshes it.
- `model()` returns the last model or null. The sheet writes nothing, not even `seen`: `store` is used with `read()` only. One exception, outside a visit: `read()` makes the one-time `-bad` copy of a damaged Mochila save (Phase 2, Store); in a visit it does not (the guard is set), so "no write in a visit" has no exception for this save. The festas save keeps its `-bad` copy in a visit (see "Read-only" below), which is outside this rule. A seeded valid save never triggers either copy. A test asserts that `src/mochila.js` and `src/mochila-icons.js` contain none of `localStorage`, `setItem`, `.update(`.

### Event

`onEvent` is `festasEmit` (`main.js:169`): it maps `d.set ?? d.daily` to `route`, `d.find` to `stop`, `d.attempt` to `attempt`, `d.type` to `type`, and adds `city` and `lang`; other keys are dropped. The section id is not a place or a find, so `mochila_open` carries it in **`type`**: `onEvent('mochila_open', { type: section })`, `route` and `stop` null. `events.js` gains in its header list: `'mochila_open'  the Mochila sheet opens (?play3=mochila; type = the section id it scrolled to, or null)`, and `scripts/events.test.mjs` gains a case: `emit('mochila_open', { type: 'postcards' })` gives `type: 'postcards'` and null `route`, `stop`. The gate checks the mapping through `window.__festasEv` (steps 1 and 6).

### Body (DOM)

One `div.mo` with these children in order:

| `data-sec` | Title (ui.js row) | Slots | Count text |
|---|---|---|---|
| `books` | Книги | 3 books: Caderneta, Guia, Mapa (walk only) | none |
| `souvenirs` | Сувениры | 12 `items`, doc order | `{have} из {total}` |
| `finds` | Находки | 10 `finds`, festas order | `{have} из {total}` |
| `stamps` | Штампы | the slots of the stamps rule below | none |
| `postcards` | Открытки | the landmarks in file order, 30 on the shipped data (sights: Phase 4) | `{have} из {total}` |
| `words` | Слова | the learn button or the `no_learn` line | none |
| `badges` | Значки | the entries of `model.badges` | `{families earned} из {doc.badges.length}` (10 today; Phase 2 rule M12 pins the 10 families; "families earned" = the families with at least one entry that is `have`) |

**Per-section rules** (X-2). Icon ids come from `doc.icons` through the field named; a slot whose id is not in `doc.icons`, or whose file fails, draws the glyph of `glyphFor(id)`.

| Section | Model field | `data-id` | Icon id | Held when | Aria label (name) |
|---|---|---|---|---|---|
| `books` | `model.books`, rendered in its order (Phase 2 pins it: `caderneta`, `guia`, `mapa`, M5); code reads a book by id: `book(id) = model.books.find((b) => b.id === id)` | `book.id` (`caderneta`, `guia`, `mapa`) | `doc.books.find(b => b.id === id).icon` (`book-caderneta`, `book-guia`, `book-mapa`) | not a collection: `avail` false means disabled (and Guia needs `canBook`) | `ui.open_caderneta`, `ui.open_book`, `ui.open_map` |
| `souvenirs` | `model.items[i]` | `item.id` | `doc.items.find(...).icon` | `have` | `word.pt` |
| `finds` | `model.finds[i]` | `<set>/<id>` | `doc.finds.find((f) => f.key === set + '/' + id)?.icon` (the festas find id to icon id table of Phase 2, `sao-joao/alho-porro` to `find-alho-porro`, `sao-joao/martelinho` to `martelinho`, …; never `model.finds[i].icon`, see Prerequisites); the generic `find` when no row or no `icon` | `have` | the find's `word.pt` from `festasDoc`, else the key |
| `stamps` | `model.stamps` | see below | `stamp` for stamp and route slots; `azulejo` for the shard slot | see below | the detail line |
| `postcards` | `model.places[i]` (`kind: 'landmark'`; sights are absent in Phase 3, `doc.sights` is `[]`) | `place.id` | the fixed id `postcard` for held and empty slots | `have` | `landmark.name` |
| `badges` | `model.badges[i]` | `badge.id` (`natal-2026`, `natal`, …; unique, one per entry) | **Lookup key: `badge.family`.** The row is `row = doc.badges.find(b => b.id === badge.family)`, and `row.icon`, `row.title` and `row.hint` come from it, never from `badge.id` (a year entry `natal-2026` has no row of its own). Ten families share five icons (`badge-bichos`, `-postais`, `-palavras`, `-festa`, `-livro`), so a badge slot shows its **title as a visible caption** (14 px, up to two lines), as books do | `have` | `title` |

**Field map for the display text** (all from `festasDoc`, the `data/festas.json` doc; each lookup is by id and guards for a missing row, which then shows the key as its name):

| Needed | Path |
|---|---|
| a find's name, sentence | `festasDoc.sets.find(s => s.id === find.set).finds.find(f => f.id === find.id)` gives `.word` and `.sentence` (Lines with `pt`, `en`, `ru`) |
| a find's place | the same row's `.anchor`, a landmark id (all ten anchors are landmarks); the name is `landmark.name` of `landmarks.find(l => l.id === anchor)` |
| a find's source link | the same row's `.source`, an id of `festasDoc.sources[]` (`{ id, url, … }`): `festasDoc.sources.find(x => x.id === source).url`. The link shows whatever `data/festas.json` holds. For the five São João finds that source is `wiki-sao-joao`, which `festas.json:6` marks `V` and `docs/evidence/play-mobile-v3/sources.md:16` marks `P` (the page says it cites no reliable sources). That gap is in the data, not in the sheet; the owner decides at ship-text whether to change the row. |
| a stamp set's title | `festasDoc.sets.find(s => s.id === set.set).title` (a Line; `L(title)`) |

**Books** (one table for the three press handlers and the disabled rule; `canBook()` is `hud.mode === 'walk' && typeof getLearn()?.openBook === 'function'`):

| Book | `aria-disabled` is true when | Press does | Reason shown when disabled |
|---|---|---|---|
| `caderneta` | `!book('caderneta').avail` (the handle is null, or `buildModel()` gave null or timed out) | `caderneta.open()` (no argument); `hud.open` closes the Mochila | `ui.no_caderneta` |
| `guia` | `!(book('guia').avail && canBook())` | `getLearn().openBook()`; when it returns `false` the press shows the reason | `ui.no_learn` |
| `mapa` | never; the slot is absent when `hud.mode === 'map'` | `goMap()` (`walk.stop()`, which ends the walk and so closes the sheet on the mode change) | none |

The Palavras button `button.mo-learn` is a second entry to the same `openBook()`; its press rule is in the learn-states table above (it closes the sheet by replacing it, and shows `ui.no_learn` on `false`). `book(id)` is a local helper of `mochila.js`; a missing row (it cannot occur after M5) counts as `avail` false. A disabled book keeps `tabindex` and its click handler; the handler shows the reason in the books `div.mo-detail` (clearing the other details) and does nothing else. An enabled book's press leaves the detail empty.

- **Stamps rule.** Per festive set of `model.stamps.sets` (festas: `sao-joao`, `bracara`): one slot `data-id="<set>:quiz"` (held when `quiz !== null`), then one held slot `data-id="<set>:<year>"` per year of `years`. Per `model.stamps.routes[i]`: one slot `data-id="route:<id>"`, held when `gold > 0`. One slot `data-id="shards"`, held when `shards > 0`. Route titles are in the Caderneta only; the slot shows counts (accepted). `model.stamps` null (no Caderneta): the section is left out.
- Badge title: `title` with `{year}` filled by `badge.year`; when `year` is null the text ` {year}` is removed (`Natal`, `São João`), so no clock is read.
- The `finds` and `stamps` sections need no festas doc to render: with `festasDoc` null every find is empty and `stamps.sets` is `[]` (Phase 2 "Inputs": a null `festas` is empty; the renderer also reads `stamps?.sets ?? []`).

**Markup (pinned).** The renderer builds exactly this tree. The stylesheet and Gate 3 use these selectors and no others.

```text
div.mo
  p.mo-visit                         only when isVisit() is true; first child
  section.mo-sec[data-sec=<id>]      seven, in SECTIONS order
    h3.mo-h
      span.mo-title                  the section title (the ui.js row, in the UI language)
      span.mo-count                  the count text `{have} из {total}` filled; absent in books, stamps and words
    ul.mo-grid                       books: ul.mo-grid.mo-books; badges: ul.mo-grid.mo-badges; absent in words
      li > button.mo-slot[data-id][aria-pressed][aria-label]
            (.is-empty when not held; .mo-book on a book; aria-disabled="true" on a disabled book)
            img.mo-ic | svg.mo-ic    the icon; the svg replaces the img on error
            span.mo-n                the corner count, only when n > 1
            span.mo-cap              the visible caption, books and badges only
    div.mo-detail[role="status"]     one per section, after the grid (in words, after the button or line); empty until pressed
  p.fc-foot                          last child, only when mark is true
```

The words section holds, in place of the grid, `button.mo-learn` (learn present, walk mode) or `p.mo-nolearn` (otherwise), then its `div.mo-detail`. There is no `.mo-ring` in Phase 3 (Phase 5).

The detail holds only these children, each a `p` unless noted. A press clears the detail of every other section, so one detail shows at a time.

| Selector | Content | Where |
|---|---|---|
| `p.mo-word` | the name (`word.pt`; a badge `title`) | held souvenir, held find, badge |
| `p.mo-gloss` | `gloss` via `L` | souvenir |
| `p.mo-sent` | `sentence.pt` | souvenir, find |
| `p.mo-tr` | `G(sentence)`, only when the UI language is not pt | souvenir, find |
| `p.mo-years` | `ui.years` filled | held souvenir with years |
| `p.mo-date` | the visit date, the formatted text of "Detail content" | held postcard |
| `p.mo-empty` | `ui.empty` | empty souvenir or find |
| `p.mo-hint` | `hint` via `L` (a badge: held or empty) | empty souvenir, badge |
| `p.mo-where` | `ui.where` filled | empty find, empty postcard when it applies |
| `p.mo-line` | the one stamps line | stamps |
| `p.mo-reason` | `ui.no_learn` or `ui.no_caderneta` | disabled book, `button.mo-learn` on `false` |
| `a.mo-src` | the source link (and the photo license link) | held souvenir with a source, held find, postcard credit |
| `button.mo-say` | Ouvir (`t('Послушать')`); absent when `voice` is null | held souvenir |
| `figure.mo-photo` > `img` + `figcaption` | the landmark photo, one at a time | held postcard |

**Image dedupe (what is promised).** The sheet builds one `img` per slot. A repeated id (`martelinho` is a souvenir and a find) gives two `img` with one URL. The browser may serve the second from its memory cache or fetch it twice; the spec asserts only on unique URLs (Gate 3 step 11), and the 110 000 B cap counts unique files.

**Icon element.** `img.mo-ic[width=40][height=40][alt=""][decoding=async]` with `src = assetUrl('assets/mochila/' + id + '.webp') + '?v=' + doc.icon_v` (see "Icon cache" in Icons). There is no `loading="lazy"`: a lazy image that is off screen never fires `error`, so a gate cannot tell a missing file from an unseen one (implementation_readiness-1-3). The sheet asks for at most 32 unique URLs (at most 110 000 B, only when the sheet opens, never on the walk path; see "Image dedupe" above). On `error`, the `img` is replaced by `svg.mo-ic` from `GLYPHS[glyphFor(id)]`.

- **Slot grid (derived from the real sheet widths; Blockers design_critic-2-1 and implementation_readiness-3-1).** Outside `phone-p` the sheet is the hud-one panel, not a free-width area. Its width is `--panel-w` (`hud.css:15`: `min(340px, 40vw)`; `hud.css:21`: 288 px on `phone-l`; `hud.css:266-274` applies it); it has one width at every height. On `phone-p` the width depends on the sheet height. At **peek** the sheet has the side margins of `hud.css:243-247`: the viewport minus `2 × var(--g)` (12 px), so 366 px at 390. At **full** the rule `hud.css:249` (`.hud-sheet[data-height='full'] { … left: 0; right: 0; … }`) removes the margins: the sheet is the whole viewport width, 390 px at 390. The Mochila opens with `height: 'full'`, so full is its normal width; the drag handle can snap it to peek (`hud.js:470-478`, a drag of 24 px or more), so both widths are real and both are gated. The safe-area insets do not change either width on `phone-p` (the gate sets `l` and `r` to 0, and full ignores them). `.hud-sheet` has a 1 px border (`hud.css:215-224`), `* { box-sizing: border-box }` (`style.css:36`), and `.hud-sheet-body` has 16 px side padding (`hud.css:240`). So the grid width is `sheet − 2 − 32`. `mochila.css` does **not** override `--panel-w` (it also moves the HUD slots, `hud.css:277-279`); the grid fits the panel.

  The grid is `display: grid; gap: 8px; grid-template-columns: repeat(auto-fill, minmax(64px, 1fr))`. Columns = `floor((W + 8) / 72)`; slot width = `(W − 8 · (c − 1)) / c`. Captioned grids (`.mo-books`, `.mo-badges`) use `minmax(88px, 1fr)`, so a 14 px caption of up to two lines fits: columns = `floor((W + 8) / 96)`, the caption has `overflow-wrap: anywhere` and 2 px side padding. At the four gate sizes (`check-hud.mjs` `SIZES`: 390, 844, 820 and 1440 px wide; the insets of `INSETS` move the sheet and do not change its width) and, at `phone-p`, the two sheet heights:

  | Layout | Viewport | Sheet width | Grid width W | Plain slots: columns, slot width | Captioned slots: columns, slot width |
  |---|---|---|---|---|---|
  | `phone-p`, full (the default) | 390 | 390 (`hud.css:249`) | 356 | **5**, 64.8 px | **3**, 113.3 px |
  | `phone-p`, peek (after a drag down) | 390 | 390 − 24 = 366 | 332 | 4, 77.0 px | 3, 105.3 px |
  | `phone-l` | 844 × 390 | 288 | 254 | 3, 79.3 px | 2, 123.0 px |
  | `tablet` | 820 | min(340, 0.4 · 820 = 328) = 328 | 294 | 4, 67.5 px | 3, 92.7 px |
  | `desktop` | 1440 | min(340, 576) = 340 | 306 | 4, 70.5 px | 3, 96.7 px |

  Check of the new row: five 64 px slots and four 8 px gaps take 352 px, and W is 356, so the fifth column fits (a sixth would need 424). `floor((356 + 8) / 72)` = 5 and `floor((356 + 8) / 96)` = 3. The 30 postcards are 6 rows of 5 at full, 8 rows of 4 at peek, 10 rows of 3 on `phone-l` and 8 rows of 4 on `tablet` and `desktop`.

  A desktop browser with a 15 px classic scrollbar gives W = 291: still 4 plain columns (66.8 px) and 3 captioned (91.7 px); the gate runs with hidden scrollbars. A 320 px phone gives, at full, W = 286: 4 plain columns (65.5 px) and 3 captioned (90 px); at peek, W = 262: 3 plain columns (82 px) and 2 captioned. A slot is at least 64 × 64 CSS px (`min-height: 64px`; captioned slots grow with the caption). Every text in the sheet is 14 px or more. The slot icon is 40 CSS px, centred.
- A slot has `aria-label` = the name (last column above) plus the state: held, or the `ui.empty` line. A held slot also shows `n` (a corner count) when `n > 1`. An empty slot has class `is-empty`. A second press on the slot that is already pressed clears its detail and sets `aria-pressed="false"`. Links and buttons in a detail (`a`, Ouvir, `button.mo-learn`) are at least 44 px high (`min-height: 44px`, as `.cad-btn` in `caderneta.css:30`).
- Detail content (`ymd` of a save is an integer such as 20261001; date text = `new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)))`, `locale` from `i18n.js:15`):

| Section | Held | Empty |
|---|---|---|
| `souvenirs` | `word.pt` (`.mo-word`), `gloss` via `L` (the UI language), `sentence.pt` and, when the UI language is not pt, `G(sentence)`, `ui.years` with `{list}` = the years joined by ", " when `years` is not empty, the source host as a link when `source` is not null (the `sources` row `url`, only when it is `https:`; `rel="noopener"`, `target="_blank"`), Ouvir | `ui.empty`, then `hint` via `L` |
| `finds` | the festas find's `word.pt` and `sentence.pt` (path in the field map above), `G` of both when the UI language is not pt, its source link as above (from the find row's `source` and `festasDoc.sources`) | `ui.empty`, then `ui.where` with `{place}` = `landmark.name` of the find's `anchor` when that id is a landmark (all ten anchors are), else no line |
| `stamps` | one line: set stamp slots `<L(set title)> · Штамп` (`t('Штамп')`; for a quiz slot `t('Золотой штамп')` when `quiz === 'gold'`, `t('Штамп')` when `'plain'`) or `Штамп {year}`; route slots `<done>/<total> · Золото: {n}` (`n` = `gold`); shard slot `Найдено: {n}` (`n` = `shards`) | the same line with `—` for the value |
| `postcards` | `landmark.name`, the visit date, the landmark photo (`img` with `src = assetUrl(landmark.image)`, `loading="lazy"`, width 240) with `figcaption` = `image_credit.author` and `image_credit.license`, and, when `image_credit.source_url` is an `https:` URL, a link on the license text to it (same rule as a source link); at most one photo in the section at a time | the name, then `ui.where` with `{place}` = the name only if it differs from the title (so no line today), the `postcard` icon dimmed |
| `badges` | `title`, `hint` via `L` | `title`, `hint` |

- All doc text goes in by `textContent`. Source links are built with `a.href` only when `new URL(url).protocol === 'https:'` (Phase 2 rule M2 already demands an https url); other values draw no link.
- Language rule, as the Caderneta: the pt text is always shown first; the translation is `G`; explanations are in the UI language (`L`).
- Ouvir calls `speak([word.pt, sentence.pt].join('. '), voice, 'pt-PT')` (three arguments, as `caderneta.js:144`); the button is absent when `voice` is null.
- Palavras: see the learn-state table above. No ring, no count, no `due` line in Phase 3.
- Under the head, `p.mo-visit` holds `ui.visit_line` when `isVisit()` is true.
- **Icon sharpness.** The icon source size (96 px) shows at 40 CSS px: sharp at device pixel ratio 2 (the gate), slightly soft at 3 (120 device px from 96). Accepted; raising the source to 120 px would cost about 56 % more bytes against the 110 000 B cap.
- **Null sources.** `caderneta` null or `buildModel()` null: the Caderneta book is disabled (its press shows `ui.no_caderneta`; `ui.open_caderneta` stays its label), `stamps` is left out, and finds and the mission, game and daily souvenirs are empty. `festasDoc` null: see above. `learn` null: the table above. None of these throws.

**Stylesheet (`src/mochila.css`, concrete values).** The tokens are those of `caderneta.css` and `style.css:6-27`: `--line` (`rgba(240,222,192,0.14)`), `--text` `#f1e8da`, `--text-2` `#c9bba5`, `--text-3` `#9d9180`, `--gold` `#e0a948`, `--gold-soft` `rgba(224,169,72,0.16)`, `--sans`. The choices that the review asked to pin: an empty slot has a **1.5 px dashed `var(--text-3)`** outline, a transparent fill and its icon at **opacity 0.35** (the caption of a book or badge keeps full opacity); a pressed slot has a `var(--gold)` border and a `var(--gold-soft)` fill; a disabled book has opacity 0.55; the grid gap is 8 px (the arithmetic of the grid table); a section ends with 14 px of margin; a heading is 14 px bold, uppercase, `var(--gold)`, with the count right-aligned in `var(--text-2)`; the corner count sits 2 px from the top and 6 px from the right of the slot, 14 px bold gold; the detail is a block with a 2 px `var(--gold-soft)` left border and 12 px of left padding, with the name at 17 px bold gold, the sentence and lines at 15 px and the gloss, translation, hint, years, date and where lines at 14 px `var(--text-2)`; a photo is at most 240 px wide and as wide as its detail, with a 14 px credit line. The block below is the whole file. It is 2 734 B raw and 1 025 B gzip as written (measured with `gzip -9` on 2026-11-30; the Caderneta CSS is 1 258 B gzip as written and 929 B built), so the 2 000 B cap holds with room.

```css
.hud-sheet:has(.mo) { background: #1a1510; }
.mo { font: 400 15px/1.45 var(--sans); color: var(--text); padding-bottom: 8px; }
.mo-sec { margin: 0 0 14px; }
.mo-h { display: flex; align-items: baseline; gap: 8px; margin: 12px 0 6px; font: 700 14px/1.2 var(--sans); letter-spacing: 0.08em; text-transform: uppercase; color: var(--gold); }
.mo-count { margin-left: auto; font-weight: 500; letter-spacing: 0; text-transform: none; color: var(--text-2); }
.mo-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(64px, 1fr)); gap: 8px; margin: 0; padding: 0; list-style: none; }
.mo-books, .mo-badges { grid-template-columns: repeat(auto-fill, minmax(88px, 1fr)); }
.mo-slot {
  position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; width: 100%; min-height: 64px; padding: 8px 2px;
  font: 500 14px/1.2 var(--sans); color: var(--text); background: rgba(240, 222, 192, 0.06); border: 1px solid var(--line); border-radius: 10px; cursor: pointer;
}
.mo-slot[aria-pressed='true'] { background: var(--gold-soft); border-color: var(--gold); }
.mo-slot.is-empty { background: transparent; border: 1.5px dashed var(--text-3); }
.mo-slot.is-empty .mo-ic { opacity: 0.35; }
.mo-slot[aria-disabled='true'] { opacity: 0.55; }
.mo-ic { flex: none; width: 40px; height: 40px; color: var(--text-2); }
.mo-cap { padding: 0 2px; text-align: center; overflow-wrap: anywhere; }
.mo-n { position: absolute; top: 2px; right: 6px; font: 700 14px/1 var(--sans); color: var(--gold); }
.mo-detail { margin: 8px 0 0; padding: 4px 12px 8px; border-left: 2px solid var(--gold-soft); }
.mo-detail:empty { display: none; }
.mo-detail p { margin: 0 0 4px; }
.mo-word { font: 700 17px/1.25 var(--sans); color: var(--gold); }
.mo-gloss, .mo-tr, .mo-hint, .mo-years, .mo-date, .mo-where, .mo-nolearn { font-size: 14px; color: var(--text-2); }
.mo a { display: inline-block; min-height: 44px; line-height: 44px; color: var(--gold); text-decoration: underline; text-underline-offset: 2px; }
.mo-say, .mo-learn { min-height: 44px; margin: 6px 0 0; padding: 8px 14px; font: 600 14px/1 var(--sans); color: var(--text); background: transparent; border: 1px solid var(--line); border-radius: 10px; cursor: pointer; }
.mo-photo { margin: 6px 0 0; }
.mo-photo img { display: block; width: 100%; max-width: 240px; height: auto; border-radius: 8px; }
.mo-photo figcaption { margin: 4px 0 0; font-size: 14px; color: var(--text-2); }
.mo-visit { margin: 8px 0 0; font-size: 14px; color: var(--gold); }
.mo .fc-foot { margin: 8px 0 0; font-size: 14px; font-style: italic; color: var(--text-2); }
```

The block is a first draft in the same sense as `GLYPHS`: the builder may change a value for looks if the pinned numbers hold (slot 64 px minimum, 14 px text, 44 px links and buttons, the grid template, the gap) and the CSS stays inside 2 000 B gzip. No `--panel-w` override.

### `caderneta.js`: `buildModel()`

Today `open()` does everything: it loads the doc and the quest, reads the saves, calls `cadernetaModel`, renders (`caderneta.js:71-93`). Phase 3 splits the first part out.

```text
async function load() -> { doc, mark, model, routes, ymd }   // an object when it returns; doc may be null, model never; it may throw (a malformed quest file)
buildModel = async () => { try { return (await load()).model; } catch { return null; } }   // no render, no hud call, does not touch `gen` or `last`; null on a throw, so it never rejects
open(section, id): const my = ++gen; const r = await load(); if (my !== gen) return; last = r.model; render …
```

- `load()` owns, in this order: the awaits of `docLoad` and `loadQuest()` (both already caught), `now()` and `ymd = lisbonDay(now()).ymd`, `createQuestProgress` and `createGameProgress` (new each call, as today), `readMissions()`, `store.read()`, and the `cadernetaModel(…)` call. Its five fields are exactly the arguments `render` takes today. The `gen` check stays in `open()`.
- **Null model.** `buildModel()` is the only caller that can see a throw of `load()` (`questSummary` or `cadernetaModel` on a malformed quest file), because `open()` keeps today's behaviour. The `catch` turns it into null, the sheet's "Caderneta did not load" case, so `open()` of the Mochila never leaves an unhandled rejection. The `model` field of `load()` is never null; the null of `buildModel()` comes only from the `catch` and, in the Mochila, from the 4 000 ms timer. Not gated (a malformed quest file is not a gate fixture); a code-review item like P3-R11.
- **Read-only (verified).** `store.read()` writes only the one-time `-bad` copy of a damaged festas save (the same as `open()` today; this one is in a visit too, and it is the festas store's, outside the Mochila rule of Phase 2 P2-D9); `createQuestProgress(...).state` and `createGameProgress(...).state` only read (`quest-progress.js:155`, `game-progress.js:30`); `readMissions()` uses `getItem`. So `buildModel()` writes no save.
- `installCaderneta` returns `{ open, model, buildModel, dispose }`. `open()` behaves as today: the gate states `caderneta` and `map-caderneta` pass unchanged. A clock tick at midnight can change `ymd` between two calls; the gate pins the clock (`page.clock.setFixedTime`, as `runFestas` does), and it asserts equality only after a Caderneta `open()` (below).

### Shell: `hud.js` and `hud-core.js`

| # | File and place | Exact edit |
|---|---|---|
| 1 | `hud.js` `menu.add` (`:562`) | add `kbd = null` to the destructured options and to `it`: `const it = { id, label, icon, group, order, modes, checked, kbd, onPress }; if (kbd) kbdSeen.set(id, { id, kbd });`. The returned remover also runs `if (kbd) kbdSeen.delete(id);`, so a removed item no longer counts for `keyClashes`. `kbdSeen` (`:274`) is declared before `menu`; the owner of a key is the id prefix before the first `-` (`mochila` has none). |
| 2 | `hud.js` `menuItem(it)` (`:520`) | after `b.append(ic, document.createTextNode(it.label));` add `if (it.kbd) { const k = document.createElement('kbd'); k.className = 'hud-menu-kbd'; k.textContent = it.kbd; k.setAttribute('aria-hidden', 'true'); b.append(k); }` |
| 3 | `hud.js` `onKey` (`:594`) | replace `const a = pickAction(match, openId); if (!a) return; a.onPress?.(); e.preventDefault();` with `const a = pickAction(match, openId); if (a) { a.onPress?.(); e.preventDefault(); return; } const mi = menuKeyTarget(items, mode, e.code, openId); if (!mi) return; closeMenu(); if (openId === mi.id) close(openId); else mi.onPress?.(); e.preventDefault();`. The guards above stay (`dialog[open]`, `mode !== 'walk'`, `e.repeat`, modifier keys, `isField`). Actions keep priority (no action uses B). `closeMenu()` returns at once when the menu is shut, and returns focus to the "⋯" button when it was open, so the sheet's `opener` is that button. |
| 4 | `hud-core.js` | `export function menuKeyTarget(items, mode, code, openId) -> item \| null`: `it.kbd && code === 'Key' + it.kbd && (it.modes ?? ['walk']).includes(mode) && (openId == null \|\| openId === it.id)`; first match in insertion order. `onKey` only calls it in walk mode, so the `modes` test never fails there; it keeps the function correct on its own. Add the import in `hud.js:11`. |
| 5 | `hud.css` | `.hud-menu-kbd { margin-left: auto; padding: 0 6px; border: 1px solid var(--line); border-radius: 4px; font: inherit; color: var(--text-2); }` and `@media (hover: none) and (pointer: coarse) { .hud-menu-kbd { display: none; } }`. The hint hides only on pure touch devices (hybrid devices keep it). This rule is narrower than the `pointer: coarse` or `any-pointer: coarse` tests of `hud.js:140-141` and `hud.css:17, 124, 540, 595`, which pick sizes and tap targets: the hint asks whether a letter key can be pressed, so a tablet with a keyboard keeps it. Intent confirmed. Key matching is by `e.code` (position), so on a non-QWERTY layout the letter may differ from the printed key: the same as the action chips. |

`scripts/hud-core.test.mjs`: `KEYS_HUD` gains `{ id: 'mochila', kbd: 'B' }` (the fixtures live there, not in `hud-core.js`); `NON_HUD` is unchanged (D2). New cases for `menuKeyTarget`: no match; walk match; a map-only item in walk (null); another sheet open (null); the item's own sheet open (the item); two items, first wins. The "no HUD row uses a non-HUD key" and "no clash" tests pass with the new row.

### `main.js`

`main.js` (+1 000 B gzip at most, with `hud.js` and `hud-core.js`; see Gates, item 8). Near `main.js:152` declare `let mochila = null, mochilaLoad = null;`. Add `const MOCHILA = FESTAS && play3.has('mochila');` after `FESTAS`. In the `debug.play3` object (`main.js:161`, it exists because `play3.size > 0`) add `get mochila() { return mochila; }`: the handle `{ open, model, dispose }`, or **null** before the load ends, when the part is off, when the doc is missing, or when the load failed. After the Caderneta lines (`main.js:1638`), inside `if (FESTAS)`:

```js
if (MOCHILA) {
  mochilaLoad = Promise.all([
    import('./festas-store.js').then((m) => m.loadFestasDoc({ url: assetUrl('data/mochila.json'), dev: import.meta.env.DEV === true, host: location.hostname, params })),
    festasDocLoad,
    cadernetaLoad,
    import('./mochila.js'),
  ]).then(([r, fd, cad, m]) => {
    if (!r?.doc) { console.info('[braga] mochila: no doc'); return null; }
    return m.installMochila({
      hud, mountTool, doc: r.doc, mark: r.mark, festasDoc: fd?.doc ?? null, caderneta: cad, landmarks,
      getLearn: () => learn, goMap: () => { if (walk?.active) walk.stop(); },
      assetUrl, isVisit: () => !!visit, onEvent: festasEmit,
    });
  }).then((m) => { mochila = m; }).catch((e) => { mochila = null; console.warn('[braga] mochila off', e); });
}
```

`loadFestasDoc` never rejects (it returns `{ doc: null }`), so the explicit `r?.doc` test is the failure path. `mochilaDocLoad` is not a separate variable: the doc is fetched inside this chain, so a page without the flag never requests it. The menu item and the tools button exist only after `installMochila` returns, so a failed or unreviewed doc leaves neither. No frame-loop line: the sheet needs no `update`.

`src/learn.js`: `const api = { update, dispose, openBook: () => !disposed && (openBook(), true) };` (P3-D11).

`events.js`: see "Event".

### Icons

Each icon is a transparent WebP, **96 × 96 px** (hard cap 128 px), stored in `assets/mochila/<id>.webp`. Source art is made with the Codex image skill (`codex-gpt-image-2-5-flare`, transparent PNG, 1024 px), then resized to 96 px and saved as WebP with alpha. Nothing is generated by this spec.

**Trade-off: 32 files, one atlas, or inline SVG** (X-10, design_critic-2-4). Three reasons favour images, and none of them is a budget this spec sets for itself. (1) The owner asked for images (P3-D9, quoted there). This is an owner instruction, not a technical rejection of SVG. (2) Look: the subjects are multi-colour flat objects (a tile with a pattern, a glass with two layers of coffee and milk, a tart in a paper case). A one-path stroke icon in one colour cannot draw them; each subject would need several fills, and ten of them need small details. (3) Real cost: an inline SVG is JS in the `mochila` chunk that every opener downloads and parses before the sheet shows, and it cannot be replaced without a code release; an image arrives only when the sheet opens, is cached by the browser and the service worker, and is replaced by a data commit. The size of the SVG option is **not measured**. The only measured figure is the six-path `GLYPHS` module with its helpers, 466 B gzip, for single-colour strokes; a multi-fill icon has more paths and attributes. The figures here ("about 1 KB per icon", about 32 KB) are estimates for that case, and the decision does not rest on them: reasons (1) to (3) stand if an icon costs 0.4 KB.

| Option | Requests | Bytes | Offline and cache | Verdict |
|---|---|---|---|---|
| 32 WebP files (chosen) | at most 32 on the first open, one per unique id; 1 for 30 postcards | at most 110 000 B | `/assets/` is served immutable and the service worker is cache-first for `/assets/` (`public/sw.js`, `CACHE_FIRST`), so the second open is free and works offline; no precache list to edit; a replaced file needs a new URL (Icon cache below) | the owner can replace one icon alone; a missing one falls back alone |
| One atlas (6 × 6 grid of 96 px, about 100 KB) | 1 | about the same | one file, but all-or-nothing: one weak icon means a new atlas and a new cache entry | needs CSS sprite offsets and a slicing tool; no partial arrival |
| Inline SVG (hand-drawn) | 0 | not measured; an estimate of about 1 KB per multi-fill icon in the chunk, so about 32 KB | in the chunk | one colour, one path: cannot draw the subjects; every icon change is a code release |

**Icon cache.** `/assets/` is `Cache-Control: public, max-age=31536000, immutable` (`vercel.json:35-36`), and `public/sw.js` answers it cache-first, keyed by the full URL including the query (`cache.match(request)` has no `ignoreSearch`, in `cacheFirst`, `sw.js:47-54`). A replaced file under the same URL would stay stale for a returning user. So every icon `src` is `assets/mochila/<id>.webp?v=<doc.icon_v>` (`icon_v` is the integer in `data/mochila.json`, Phase 2 rule M1), and the owner raises `icon_v` by one in the same commit that replaces any image. The static file server ignores the query. One bump refetches all 32 files once (at most 110 000 B), which is the price of the simplest rule; the old entries stay in the service-worker cache (about 3 KB each) until `VERSION` in `sw.js` changes for another reason. The choice over the alternatives: versioned file names would need a name table in the data and a rename of every file; a service-worker `VERSION` bump drops the whole cache, models included. `sw.js` and `vercel.json` do not change.

**One style for all.** Flat vector icon. One object, centred, filling about 80% of the canvas, three-quarter view where natural. Solid fills, no gradients, no texture, no glow, no drop shadow. A uniform outline about 5% of the height in warm cream `#f1e8da` (the HUD `--text`). Palette: cream `#f1e8da`, gold `#e0a948` (the HUD `--gold`), terracotta `#c8553d`, deep teal `#2f7f86`, leaf green `#6f9a4a`, and one dark `#2a2118` for small details. No text, no letters, no numbers, no border or frame. Transparent background. Each icon reads at 40 CSS px on the opaque sheet `#1a1510`. A shared prompt prefix carries this paragraph; each prompt adds only the subject.

**Budget.** Per file: target 3 000 B, hard cap 4 500 B. All files: at most 110 000 B (32 files at the target is 96 000 B).

**Fallback (`src/mochila-icons.js`).**

```js
export const GLYPHS = {   // 24 × 24, one path each; the svg element carries
  // fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"
  souvenir: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5l-5.4 3 1.2-6-4.5-4.2 6.1-.7z',  // a star
  find:     'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v8M8 12h8',                       // a token with a plus
  stamp:    'M8 14h8l1 4H7zM5 18h14v2H5zM10 14v-3a2 2 0 1 1 4 0v3',                       // a rubber stamp
  badge:    'M12 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM8.5 15 7 21l5-2.5 5 2.5-1.5-6',        // a medal
  book:     'M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h10',             // a book
  postcard: 'M3 6h18v12H3zM3 7l9 6 9-6',                                                  // a postcard
};
export function glyphFor(id) {
  if (id.startsWith('find')) return 'find';          // find, find-alho-porro, …
  if (id.startsWith('badge-')) return 'badge';
  if (id.startsWith('book-')) return 'book';
  return { stamp: 'stamp', postcard: 'postcard' }[id] ?? 'souvenir';   // the 12 souvenir ids, `martelinho` (also a find icon), `cat`, `dog`, and any unknown id
}
export const BAG_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6h8l.7 8H3.3zM6 6V4.8a2 2 0 0 1 4 0V6" /></svg>';
```

The paths above are the first draft (the module as written measures 466 B gzip); the builder may redraw them for looks if each stays one path and the chunk stays inside the ceiling of "Bytes" below; if redrawing costs bytes, the first cut is to draw three glyphs, not six. `BAG_SVG` carries no stroke attributes, as `BOOK_SVG` in `caderneta.js` does: the menu CSS (`hud.css:636`, 16 px, stroke 1.4) and the tools CSS (`style.css:260`, 12 px, stroke 1.4) draw it. The slot glyphs are their own style (stroke 1.75 on a 24 grid at 40 px), not the style of `hud.js` `ICONS` (a 16 px grid, stroke 2 and 1.4 by CSS). A test asserts that every id of `doc.icons` gives a key of `GLYPHS` through `glyphFor`.

**Bytes: measure at build; the ceiling follows from measured numbers.** The parent says the whole `mochila` chunk is at most 6 000 B gzip (the Chunk budgets text, `play-mobile-v3.md:926`, and the Phase 2 and 3 rows of its phase table, `:1093-1094`; the Limits table holds only the Backpack counts). Measured on 2026-11-30 with `rolldown 1.2.11 --minify --platform browser` and `gzip -9` (command in Phase 2, Gates item 5): the Phase 2 stand-in for the core and the store is **2 576 B**; `mochila-icons.js` as drafted above is **466 B**; the nearest comparable, the built `caderneta` chunk of main (a sheet with sections, details and a quiz, `dist/static/caderneta-*.js`), is **3 468 B**. The sum of the first and third is 6 044 B before the icons module, so the 6 000 B of the parent cannot be met by a sheet as rich as the Caderneta. The earlier 3 800 B for `mochila.js` plus `mochila-icons.js` was a subtraction from 6 000 B and an itemised guess; both are dropped. The rule instead:

1. **Measure first.** Before the full sheet, the builder writes `mochila.js` with the slot builder, the detail builder for `souvenirs` and the section loop only, builds the real chunk (`npm run build`, then `gzip -9 -c` of the `mochila-*.js` file in `dist/static`, the Chunk budgets command), and extrapolates to seven sections. The figure goes to `phase-3.json` before the rest is built.
2. **Ceiling.** `X` = (the Phase 2 core and store, measured on the real files) + (the extrapolated sheet) + (`mochila-icons.js`, measured), all times 1.3, written into `phase-3.json` before the full build. With today's numbers and the Caderneta as the stand-in for the sheet it is (2 576 + 3 468 + 466) × 1.3 = **8 463 B**. That is the hard ceiling of the `mochila` chunk (JS only; CSS has its own 2 000 B; the rules file of Phase 2 is not in this chunk), replacing the parent's 6 000 B until the owner restates the Limits row (Pointer 9). The builder's own stub figure replaces the Caderneta figure in `X`; `X` never goes above 8 463 B. The cap binds first: Phase 2's 3 349 B ceiling for core and store is a limit for that phase, not an allowance for this one. If the real core and store measure 3 349 B, the formula gives about 9 468 B ((3 349 + 3 468 + 466) × 1.3 ≈ 9 468 B before the stub replaces the Caderneta figure), and the cap of 8 463 B takes the sheet's share down, not the core's. **What each number measures.** The first term of `X` comes from the Phase 2 command (Phase 2, Gates item 5), which bundles `export *` of the core and the store and so also counts `souvenirWords` and `normPt` (128 B) that this chunk never imports: the term is conservative, which is harmless. Gate 8 measures a different thing, the built `mochila` chunk: the core, the store, `mochila.js` and `mochila-icons.js` (466 B), tree-shaken, JS only. **Later phases.** `X` is fixed at Phase 3's merge. When Phase 4 adds a second dynamic importer of the core and the store, the bundler may hoist them into a shared chunk; Phase 4 re-baselines that chunk in its own evidence, and the per-file figure of this phase no longer matches a built chunk one for one.
3. **Cut list, in this order, when the built chunk is over the ceiling:** (1) `GLYPHS` from six paths to three (`souvenir`, `find`, `book`; `glyphFor` maps `stamp`, `postcard` and `badge-*` to `souvenir`); (2) drop the corner count `n`; (3) the postcard photo detail becomes text only (name, date; no `img`, no credit link); (4) drop `finds[].icon` from the model (Phase 2 cut-list item 2; the sheet already reads the icon from `doc.finds`, so nothing here changes). The `souvenirWords` cut of Phase 2 is not on this list: this chunk does not import it and the bundler drops it, so moving it frees 0 B here; it helps Phase 2's own ceiling only. If the chunk is still over, **stop and report** the numbers; the ceiling is not raised in this phase.

| Id | Subject | Kind (fallback) |
|---|---|---|
| `pastel` | one custard tart (pastel de nata) in a paper case, three-quarter top view | souvenir |
| `galao` | a tall glass of milky coffee, coffee at the bottom, milk on top | souvenir |
| `guitarra` | a pear-shaped Portuguese guitar, no strings detail | souvenir |
| `chave` | an old iron key with a round ring head | souvenir |
| `azulejo` | one square blue-and-white tile with a simple flower pattern | souvenir |
| `martelinho` | a small toy squeaky hammer, round head, short handle (also the find `sao-joao/martelinho`) | souvenir |
| `manjerico` | a small basil plant with round leaves in a terracotta pot | souvenir |
| `fartura` | a long ridged fried-dough stick dusted with sugar | souvenir |
| `natal-arvore` | a Christmas tree with round baubles and a star | souvenir |
| `natal-mercado` | a small market stall with a striped roof and a lantern | souvenir |
| `natal-gelo` | one ice skate on a small patch of ice | souvenir |
| `bolo-rei` | a ring-shaped king cake with candied fruit and nuts | souvenir |
| `find-alho-porro` | a leek | find |
| `find-rusga` | a bass drum (bombo) with one drumstick | find |
| `find-concertina` | a small concertina | find |
| `find-farnel` | a cloth bundle with a loaf of bread (a packed meal) | find |
| `find-cidade` | a small city gate with a round arch | find |
| `find-miliario` | a Roman milestone column | find |
| `find-fonte` | a stone fountain with a water spout | find |
| `find-museu` | a small museum building with four columns | find |
| `find-termas` | a stone bath with rising steam | find |
| `badge-bichos` | a round medal with a paw print | badge |
| `badge-postais` | a round medal with a postcard and a stamp | badge |
| `badge-palavras` | a round medal with a speech bubble holding three dots | badge |
| `badge-festa` | a round medal with a firework burst | badge |
| `badge-livro` | a round medal with an open book | badge |
| `book-caderneta` | a small notebook with a ribbon bookmark | book |
| `book-guia` | a small phrase book with a speech bubble on the cover | book |
| `book-mapa` | a folded map with a pin | book |
| `stamp` | a round rubber stamp seal (every stamp and route slot) | stamp |
| `find` | a round token with a star (the find slot whose `icon` is missing) | find |
| `postcard` | a blank postcard with a postmark circle (every postcard slot) | postcard |
| `cat` | **Phase 6.** A sitting cat silhouette, side view. In `doc.icons` from Phase 2; its image and the mask rule come with the pets. | (souvenir glyph until then) |
| `dog` | **Phase 6.** A sitting dog silhouette, side view. As `cat`. | (souvenir glyph until then) |

That is 34 ids: 12 souvenirs, 9 finds, 5 badges, 3 books, `stamp`, `find`, `postcard`, `cat`, `dog`. The ids are exactly the `icons` array of `data/mochila.json` (Phase 2); Phase 3 makes the first 32 images. The `find-*` subjects follow the word of each find in `data/festas.json`; the builder checks that file and fixes a subject that does not match its word.

**How the owner runs it** (one agent, after Phase 3 passes; not part of the build gate): for each of the 32 ids, one skill call with the shared prefix plus the subject; check the alpha channel (the skill does); resize to 96 px with Lanczos and write WebP quality 82 with alpha, by a one-off script kept outside the repo; build a contact sheet of all 32 on `#1a1510` and on `#ffffff`; `Read` the sheet and each file that looks wrong; replace weak ones. Raise `icon_v` in `data/mochila.json` by one in the same commit that adds or replaces any image (Icon cache). Commit the files with the manifest check below green.

**`check-play3.mjs` icon rule** (new, with this phase; reads the directory with `fs`, no dependency).

*Where it hooks in.* The loop of `check-play3.mjs` (`FILES`, lines 85-109) takes `{ errors, warnings, notices, summary }` from one checker per data file, prints `ERROR`, `WARN ` and `note:` lines, counts `errors` and `warnings`, and exits 1 on any error, or on any warning under `--strict` (`:114`). Phase 2 puts the adapter `checkMochila(doc)` in `FILES` under `'mochila.json'`. Phase 3 changes that adapter only: it adds `const icons = iconIssues(doc, iconsDir)` (a new function in the same script) and returns `{ errors: [...mochilaErrors(doc, ctx), ...icons.errors], warnings: [], notices: [...mochilaNotices(doc, ctx), ...icons.notices], summary }`. The `summary` string stays exactly as Phase 2 pins it (the icon lines are notices, not part of the summary), and `warnings` stays `[]`, so `warnCount` is not touched. Reasons: the rule needs `doc.icons`, which the adapter holds; no second loop or exit path is added; a notice reaches the exit code as nothing (`exit 0`, also under `--strict`), an error as 1. `iconsDir` is `assets/mochila` under the repo root, or the value of the new option `--icons <dir>` (parsed like `--today`, `check-play3.mjs:25-26`, plus the usage line at `:6`; the option exists so that `scripts/mochila.test.mjs` can point the script at a temp directory of fixtures, as `dressing.test.mjs` points it at pinned dates with `--today`). A missing directory is the empty set: every id is missing, no error.

*What it reports.* For each id of `doc.icons`: the file `<iconsDir>/<id>.webp` is missing: **one notice line** for all of them, `icons: N of 34 files missing in assets/mochila (first five: …)`; `cat` and `dog` are in that count until Phase 6. The notice is a notice and not a warning because `scripts/dressing.test.mjs:507` and `:512` run `check-play3 --strict` on pinned dates and assert exit 0, and the 32 images do not exist when this phase merges; a warning would fail them under `--strict` and `npm test` would go red (round-3 Blocker). That test is not edited and is not in the Files table. **Phase 11** moves the one line from `notices` to `warnings` (the call site returns `warnings: icons.warnings`) after the owner step and Phase 6 have put all 34 files in place, so that `--strict` then fails on a lost file; with no file missing the test stays green. The file exists and fails any of these: error. The first 30 bytes are read:

| Check | Bytes (little-endian) | Fails when |
|---|---|---|
| container | 0-3 `RIFF`, 8-11 `WEBP` | not both |
| format | 12-15 | none of `VP8X`, `VP8L` (plain `VP8 ` has no alpha) |
| `VP8X` alpha | byte 20, flag `0x10` | flag clear |
| `VP8X` canvas | width - 1 in bytes 24-26, height - 1 in bytes 27-29 (24 bits each) | width or height over 128 |
| `VP8L` canvas and alpha | byte 20 is `0x2F`; width - 1 = `b21 \| (b22 & 0x3F) << 8`; height - 1 = `(b22 >> 6) \| b23 << 2 \| (b24 & 0x0F) << 10`; alpha hint = `(b24 >> 4) & 1` | width or height over 128, or the hint is 0 |
| size | file length | over 4 500 B, or the sum of all files over 110 000 B |

A file in `assets/mochila/` that is not in `doc.icons`: error. `--strict` ignores the notice; Phase 11 runs `--strict` after it has turned the notice into a warning.

*Tests* (`scripts/mochila.test.mjs`, spawning `node scripts/check-play3.mjs --icons <tmp> --today 2026-11-30 --strict`, the way `dressing.test.mjs:505-508` spawns it; the bytes of a fixture are written by the test, 30 bytes of header plus padding): (1) no directory: exit 0 and a `note:` line holding `34 of 34`; (2) a valid `VP8X` file with the alpha flag, 96 × 96, for one id: exit 0 and `33 of 34`; (3) a file with no `RIFF`: exit 1; (4) a plain `VP8 ` file: exit 1; (5) `VP8X` with the alpha flag clear: exit 1; (6) `VP8X` 129 × 96: exit 1; (7) a valid `VP8L` file with the alpha hint 0: exit 1; (8) a valid file named `stray.webp`: exit 1; (9) a valid file over 4 500 B: exit 1. Each of the failing cases fails one check.

## Strings (the one canonical table)

This is the single table of every Mochila string for Phases 3 and later. A string has one home: **data** (`data/mochila.json`, a Line with `reviewed`) for text that an item, badge or slot owns or that has a placeholder and a pt review; **ui.js** for chrome (titles, counts, the menu). Phase 2 lists every data Line. The parent's `ui.js` row table stays the text source for the rows of Phases 4, 7 and 9 and is not repeated here. Three conflicts of the parent are settled:

- The parent had three lists (Phase 3 row table, HUD hooks, CUJs). The table below replaces the Phase 3 rows. Inline strings in HUD hooks and CUJs are examples, not sources.
- `Открыть` / "Abrir" is dropped (nothing uses it). The `ui.js` row `Визит: прогресс не сохраняется` of Phase 4 is dropped: the one home of that text is `data/mochila.json` `ui.visit_line` (Phase 2), used by the sheet here and by the toast in Phase 4.
- structural-5-9: the Phase 9 toast "Boa sorte! Sorte +1" becomes **"Sorte +1"**, the row `Удача +1` of the parent table. The action label "Sorte!" already says the wish. CUJ 8 reads "Sorte +1" at the pointer step.

New `ui.js` rows (ru key to pt-PT, en). pt-PT is unreviewed:

| ru key | pt-PT | en | Used for |
|---|---|---|---|
| Рюкзак | Mochila | Backpack | menu item, tools button, sheet title |
| Книги | Livros | Books | section title |
| Сувениры | Lembranças | Souvenirs | section title |
| Штампы | Carimbos | Stamps | section title |
| Открытки | Postais | Postcards | section title |
| Значки | Emblemas | Badges | section title |
| {have} из {total} | {have} de {total} | {have} of {total} | the count after a title |

Phase 5 adds the four ring rows (`Улица`, `Магазины`, `Еда`, `Животные`); Phase 6 adds `Друзья` (Amigos).

Existing rows reused with no change: `Кадернета`, `Находки`, `Слова`, `Карта`, `Золото: {n}`, `Штамп {year}`, `Золотой штамп`, `Штамп`, `Азулежу`, `Найдено: {n}`, `Послушать` (Ouvir), `Источник`, `Текст ещё не проверен носителем языка`. Book captions: Caderneta = `Кадернета`; Guia = `ui.open_book`; Mapa = `Карта`. `title` and `aria-label` of the Caderneta and Mapa books are `ui.open_caderneta` and `ui.open_map`.

Every `ui.js` key needs its ru source in the file and pt-PT and en values; a test in `scripts/mochila.test.mjs` loads `src/locales/ui.js` and asserts the 7 new keys exist with non-empty pt and en and equal `{…}` placeholders. All 7 section titles in each language are at most 12 characters (the heading line does not wrap on `phone-p` at 390 px: asserted in the gate state).

## Files

| File | Change | Why |
|---|---|---|
| `src/mochila.js` | new, lazy chunk | `installMochila`, render; the imports listed in Contracts; `import './mochila.css'` at its top, as `caderneta.js` does, so Vite loads the CSS with the chunk |
| `src/mochila-icons.js` | new | `GLYPHS`, `glyphFor`, `BAG_SVG` |
| `src/mochila.css` | new | the stylesheet block of Body ("Stylesheet", concrete values; grid, slots, detail, books, badges, `.mo .fc-foot`); at most 2 000 B gzip (the block is 1 025 B as written); opaque sheet `.hud-sheet:has(.mo) { background: #1a1510 }` as `.cad` has; no `--panel-w` override |
| `src/caderneta.js` | edit | `load()`, `buildModel()` |
| `src/learn.js` | edit | one property: `openBook` on the returned object (P3-D11) |
| `src/hud.js`, `src/hud-core.js`, `src/hud.css` | edit | the five rows of the Shell table |
| `scripts/hud-core.test.mjs` | edit | the `mochila` B row and `menuKeyTarget` cases |
| `src/main.js` | edit | `MOCHILA`, the `.then` install, `debug.play3.mochila` getter |
| `src/locales/ui.js` | edit | the 7 rows |
| `src/events.js`, `scripts/events.test.mjs` | edit | `mochila_open` (header list and case) |
| `scripts/check-hud.mjs` | edit | the edit points below |
| `scripts/check-play3.mjs` | edit | `iconIssues(doc, iconsDir)`, the call in the `checkMochila` adapter, the `--icons <dir>` option and its usage line (Icons, "check-play3 icon rule"); `scripts/dressing.test.mjs` is not edited |
| `scripts/mochila.test.mjs` | edit (new in Phase 2) | the `ui.js` rows test; `glyphFor` over `doc.icons`; the source tests (read-only, and the one `setVisitGuard(isVisit)` call); the nine icon-rule cases |
| `assets/mochila/*.webp`, `data/mochila.json` (`icon_v` only) | later, by the owner step | 32 icons; `icon_v` raised in the same commit |
| `docs/evidence/play-mobile-v3/phase-3.json`, `docs/evidence/play-mobile-v3/shots/mochila.*.png`, `docs/evidence/play-mobile-v3/shots/map-mochila.*.png`, `docs/evidence/play-mobile-v3/phase-3-walk-<pair>-ref.txt` and `…-play3.txt` | new, `git add -f` | evidence (Gates, items 3, 4, 8 and 9); `<pair>` is `p-day` or `p-natal` |
| `docs/specs/play-mobile-v3.md`, `docs/specs/hud-one-v1.md` | one-line pointer edits | the pointers at the end of this file (docs commit; no code) |
| `docs/specs/play-mobile-v3-phase-3.md` | edit | its "Prerequisites" table, only if Phase 2 changed a name in the build |
| `src/EGM.md`, `feature_list.json`, `claude-progress.md` | edit | `src/EGM.md` lists `mochila.js`, `mochila-icons.js`, `mochila.css`; `feature_list.json` gets one new entry with the next free id, in the fields of the Phase 2 Files row; `claude-progress.md` one dated paragraph |

This table is the full write allowlist of the build; no other path changes. Not touched: `public/sw.js`, `vercel.json`, `src/mochila-core.js`, `src/mochila-rules.js`, `src/mochila-store.js`, `data/mochila.json` (except the owner's `icon_v`).

`scripts/check-hud.mjs` edit points (X-8, design_critic-2-8). The anchor is the **symbol**; the line numbers are main `90ae44e`, rechecked on 2026-11-30, and only a hint if the file has moved:

| # | Where | Edit |
|---|---|---|
| 1 | `FESTAS_STATES` (`:466`) | add `'mochila', 'map-mochila', 'mochila-nodoc'`; this adds `festas=1&unreviewed=1` in `gateUrl` and routes the states to `runFestas` (`:516`). `GATE_STATES` spreads `FESTAS_STATES`, so it needs no edit. `isWalkState` (`:108`) gives walk to `mochila` and `mochila-nodoc`, map to `map-mochila` (prefix `map`) |
| 2 | `STATE_FLAGS` (`:476`) | `mochila: 'play3=mochila'`, `'map-mochila': 'play3=mochila'`, `'mochila-nodoc': 'play3=mochila'`. `learn=1` needs no flag: `play3=mochila` makes `PLAY3_MORE` true, and `LEARN` is true on `/play` (`main.js:135`); on `/` there is no learn (the no-learn branch) |
| 3 | `gateUrl` (`:491`) | add `state === 'map-mochila'` to the condition of the line that appends `#place=se-braga&${HASH}` (`map-place`, `map-guide`, `map-calendar`), not to the `map-caderneta` line (`:490`): the step opens the place card first |
| 4 | `FESTAS_CLOCK` (`:1615`) | `mochila`, `'map-mochila'`, `'mochila-nodoc'`: `'2026-10-14T12:00:00+01:00'` |
| 5 | seeds | after `SJ_FINDS` (`:1628`) add the constant below, and in `runFestas`'s `seed` table (`:1659`) map the three states to it |
| 6 | `SAVE_KEYS` (`:1607`) | append `'braga-learn-v1'` and `'braga-mochila-v1'` after the four keys (the Caderneta check uses `slice(0, 3)` and `braga-festas-v1` by name, so it is unaffected) |
| 7 | `runFestas` (`:1655`): the `page.goto` (`:1687`) and the `waitPage` (`:1688`) with the `if (state === …)` list after it (`:1689-1697`) | before `page.goto`: `if (state === 'mochila-nodoc') await page.route('**/data/mochila.json', (r) => r.fulfill({ status: 404, body: '' }));`; after `waitPage`, in that list: `if (state === 'mochila') await gateMochila(G); if (state === 'map-mochila') await gateMapMochila(G); if (state === 'mochila-nodoc') await gateMochilaNoDoc(G);` |
| 8 | `gatePlay3Off` (`:2271`) | inside it, after the existing `bad` check (`:2275-2276`, edited by Phase 2): `ok(await P.page.evaluate(() => document.getElementById('mochila-toggle') === null), …)`; click `.hud-menu-btn` (as `check-hud.mjs:785` does) and assert no `[data-menu-id="mochila"]`; press `KeyB` and assert `window.__braga.hud.openId` is null. The `play3=dress` second pass is a second `play3Open(sizeId, lang, tag + ' dress', '&hud=2&festas=1&learn=1&play3=dress', 'play3-off')` call in the same function (`play3Open` takes the extra query as its fourth argument; the first pass passes `'&hud=2&festas=1&learn=1'`), **with its own assert list** (below), not the first pass's. `runPlay3` runs `play3-off` at `phone-p` and `desktop` in `en` only. |

**The two passes of `gatePlay3Off`, assert by assert** (`dress` is on in pass 2 by design, so its dressing data, chunk and scene object are expected there):

| Assert | Pass 1 (no `play3`) | Pass 2 (`play3=dress`) |
|---|---|---|
| requests matching `/\/(dressing\|mochila)/` (Phase 2 edit) | none | skipped (replaced by the next two rows) |
| a request matching `/\/dressing/` | not asserted | at least one, waited for up to 10 s (proves the flag took effect) |
| requests matching `/\/mochila/` (data, chunk, image) | none (covered by the first row) | none |
| `window.__braga.play3` | `undefined` (`check-hud.mjs:2277`) | skipped (it is an object: `debug.play3` exists when `play3.size > 0`, `main.js:160`) |
| `window.__braga.play3.mochila` | not asserted | `null` (the getter, part off) |
| `getObjectByName('dressing')` is `undefined`; `walk.state.blockers` is 0 or absent | asserted | skipped (the part draws) |
| `document.getElementById('mochila-toggle')` | `null` | `null` |
| the "⋯" menu holds `[data-menu-id="mochila"]` | no | no |
| key `KeyB` | `hud.openId` stays `null` | `hud.openId` stays `null` |
| no page error | asserted | asserted |

In the table, `\|` stands for a plain `|` in the code.

```js
const MOCHILA_SEED = {
  ...FESTAS_SEED,   // missions pasteis 450; quest gold stamp 'termas-romanas'; game found s1 and s2, best 1200
  'braga-festas-v1': { v: 1, finds: { ...SJ_FINDS, 'bracara/cidade': 20261010 }, stamps: { 'sao-joao': [2025] } },
  'braga-mochila-v1': { v: 1, items: { martelinho: { first: 20260623, years: [2026] } }, places: { 'se-braga': 20261001, 'arco-porta-nova': 20261001 } },
};
```

## Gates

1. `npm test` passes: `hud-core.test.mjs` (the new cases), `events.test.mjs`, `mochila.test.mjs` (the `ui.js` rows test, `glyphFor` over `doc.icons`, the nine icon-rule cases of Icons, and two source tests of `src/mochila.js` and `src/mochila-icons.js`: (a) read-only: neither contains `localStorage`, `setItem` or `.update(`; (b) the visit guard is wired: `mochila.js` contains exactly one `setVisitGuard(isVisit)`, and it is the first statement of the `installMochila` body, and `mochila.js` does not import `mochila-rules.js`). The regex for the first part: `/export function installMochila\(\{[^}]*\}\)\s*\{\s*setVisitGuard\(isVisit\);/`. The signature is a multi-line destructured list of the options in the table above; it has no default values and so no inner `}`, which is what lets `[^}]*` span it. A later signature with a default `{}` must change the regex in the same commit. `npm run verify` passes.
2. `node scripts/check-play3.mjs` and `node scripts/check-play3.mjs --strict` both exit 0 while the images are absent, and print one `note: icons: 34 of 34 files missing in assets/mochila (first five: pastel, galao, guitarra, chave, azulejo)` line (the notice, not a warning). `npm test` runs `scripts/dressing.test.mjs` unchanged and green (its two `--strict` assertions, `:507` and `:512`, stay at exit 0). The output goes to `phase-3.json`.
3. **`mochila` (check-hud).** One of the `FESTAS_STATES`, so it runs through `runFestas` at four sizes and three languages (a *cell* is one size and one language). URL `play?intro=0&lang=<l>&hud=2&festas=1&unreviewed=1&play3=mochila#walk…`. Clock `2026-10-14T12:00:00+01:00`. Seed: `MOCHILA_SEED`. The gate waits for `window.__braga.walk.active`, `window.__braga.learn` (set by `learn.js` one microtask before `main.js` stores `learn`) and `window.__braga.play3.mochila` to be an object. Steps, each an `ok()`:
   1. Open: key B on desktop, "⋯" then `[data-menu-id="mochila"]` on touch sizes. `hud.openId === 'mochila'`, the sheet height is full, the title is the language's `Рюкзак`. On desktop `[data-menu-id="mochila"] kbd.hud-menu-kbd` has the text `B` and is visible; on touch it is hidden. `window.__festasEv` holds one `mochila_open` with `type` null, `route` null, `stop` null.
   2. Sections in order `books, souvenirs, finds, stamps, postcards, words, badges` (the `data-sec` of `.mo > section.mo-sec`; no `friends`); each `h3.mo-h > span.mo-title` has the language's title text; with no wrap on `phone-p`: when the section has a `span.mo-count`, the `.mo-title` and the `.mo-count` have the same `offsetTop`, and `h3.mo-h` is one line high (`getBoundingClientRect().height` is at most 1.5 × its computed `line-height`).
   3. Counts equal the seeds (`MOCHILA_SEED`, below). Each count is read as the text of `[data-sec="<id>"] .mo-count`, which is `ui.js` `{have} из {total}` filled in the language (en `3 of 12`, pt `3 de 12`, ru `3 из 12`); the sections `books`, `stamps` and `words` have no `.mo-count`, and the gate asserts that. Held slots are counted as `[data-sec="<id>"] .mo-slot:not(.is-empty)`. The arithmetic, so the step can be checked from this file:
      - **souvenirs 3 of 12:** `pastel` (`how: mission`, `pasteis`; the seed gives `pasteis: 450`, so `best != null`), `martelinho` (`how: taps`; `own(items, 'martelinho')` from the mochila save) and `azulejo` (`how: game`; `braga-game-braga` holds `found: { s1, s2 }`, so `azulejo.found = 2 >= 1`). Not held: `galao` (no learn errand pass), `guitarra`, `chave` (no mission best), `manjerico`, `fartura`, `natal-arvore`, `natal-mercado`, `natal-gelo` (not in the save), `bolo-rei` (daily `word-bolo-rei` has `ref` `bolo-rei`, not in `caderneta.words`). 12 − 9 = 3.
      - **finds 6 of 10:** the five `SJ_FINDS` (`sao-joao/alho-porro`, `martelinho`, `rusga`, `concertina`, `farnel`) plus `bracara/cidade`; the other four `bracara` finds are absent.
      - **postcards 2 of 30:** `data/landmarks.json` has 30 landmarks; the save holds `se-braga` and `arco-porta-nova`.
      - **badges 0 of {doc.badges.length} = 10:** `amigo-dos-bichos`, `melhor-amigo` (no pets, `petsDoc` null), `passeante` (2 places < 10), `conhece-braga` (2 of 30), `palavras-25`, `palavras-100` (stand-in summary: `have` 0), `natal` (no `natal-*` item held), `sao-joao` (no `sorte.years`), `caderneta-cheia` (both quizzes null), `todas-as-missoes` (1 of 4 missions done). No family has a `have` entry: 0 of 10.
      - **stamps, 6 slots, in this order by `data-id`:** `sao-joao:quiz` (empty, no quiz result), `sao-joao:2025` (held, `stamps: { 'sao-joao': [2025] }`), `bracara:quiz` (empty), `route:two-thousand-years` (held: the quest save has a `gold` stamp, so `gold = 1`), `route:old-town-on-foot` (empty, `gold = 0`; the two route ids are `data/quest.json` `routes[].id`), `shards` (held, 2 > 0). That is 2 quiz + 1 year + 2 routes + 1 shards = 6; held = 3 (`sao-joao:2025`, `route:two-thousand-years`, `shards`). The held slots lack `is-empty`; the others have it.
   4. Layout, from the table in Body (grid width W; columns = `floor((W + 8) / 72)` plain, `floor((W + 8) / 96)` captioned). The sheet opens at full height. In the page, at each cell: the first row of a grid is the slots that share the first slot's `offsetTop`, and a slot width is its `getBoundingClientRect().width`. Expected (width ±1 px; the sheet width is asserted too, `.hud-sheet` `getBoundingClientRect().width`):

      | Layout and height | Sheet | Postcards (plain): first row, slot width | Badges and books (captioned): first row, slot width |
      |---|---|---|---|
      | `phone-p`, full | 390 | **5**, 64.8 | **3**, 113.3 |
      | `phone-p`, peek | 366 | 4, 77.0 | 3, 105.3 |
      | `phone-l` | 288 | 3, 79.3 | 2, 123.0 |
      | `tablet` | 328 | 4, 67.5 | 3, 92.7 |
      | `desktop` | 340 | 4, 70.5 | 3, 96.7 |

      The books grid has three books in walk mode, so its first row holds the three at every layout except `phone-l` (2). At `phone-p` the step runs twice: first at full (right after the open), then `snap(page, false)` (the handle helper of `check-hud.mjs:1040`) and a 450 ms wait, `hud.state.height === 'peek'`, the peek row of the table; the last action of step 4 is `snap(page, true)` back to full, so steps 5 to 14 run at full. The rows of `postcards`: 6 at full, 8 at peek on `phone-p`; 10 on `phone-l`; 8 on `tablet` and `desktop` (30 slots). Every `.mo-slot` is at least 64 × 64 (`getBoundingClientRect`); no slot or caption overflows (`scrollWidth <= clientWidth` for each caption, and the grid has no horizontal scroll: `.hud-sheet-body.scrollWidth <= clientWidth`); the existing sheet-text assert ([3]: 14 px+) passes. The gate runs with hidden scrollbars (Playwright headless); the 15 px scrollbar case is in the table's note.
   5. Detail (selectors of the Markup table): press `pastel` (held): `aria-pressed="true"`, `[data-sec="souvenirs"] .mo-detail` holds `p.mo-word` with the text `o pastel`, `p.mo-gloss` with the gloss in the language, `p.mo-sent` with the pt sentence, `p.mo-tr` only when the language is not pt, and `button.mo-say` only when `pickVoice` found a voice (headless Chromium may have none, so the gate does not require the button; when it is present it is at least 44 px high), and no `a.mo-src` (`pastel` has `source: null`). Press `martelinho` (held, `source: 'sj-n24'`, `years: [2026]`): `p.mo-years` is `ui.years` filled with `2026`, and one `a.mo-src` whose `href` is the `sj-n24` url of `mochila.json`, `target="_blank"`, `rel` containing `noopener`, at least 44 px high. Press `guitarra` (empty): `p.mo-empty` holds `ui.empty`, `p.mo-hint` holds the hint in the language, and the `pastel` detail is cleared. Press the postcard `se-braga`: `[data-sec="postcards"] p.mo-date` holds the date `new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(Date.UTC(2026, 9, 1))` (computed in the page), and `figure.mo-photo` holds one `img` and a `figcaption`; press `arco-porta-nova`: still one `figure.mo-photo img` in the section, and the requests for `assets/img/*` rose by at most one per press. A second press on `pastel` clears its detail and sets `aria-pressed="false"`.
   6. Books (the table "Books" in Body): press the Caderneta book: `hud.openId === 'caderneta'` and `.mo` is gone; reopen the Mochila (`window.__braga.play3.mochila.open('postcards')`: one more `mochila_open` with `type === 'postcards'`); press Guia: it is enabled (not `aria-disabled`), `hud.openId === 'learn'` and `.mo` is gone (the phrase book replaced the sheet through `hud.open`); the sheet is closed at the end of this step. The no-`openBook` branch is the same predicate as the no-learn branch; the learn object is a closure variable that the gate cannot stub, so that branch is proved in `map-mochila` (learn absent). The disabled Caderneta case (`ui.no_caderneta`) has no gate state (the Caderneta handle cannot be made null from outside); it is a code review item and a `ui.no_caderneta` presence check in `mochilaErrors` (M3).
   7. Words: reopen the sheet with `window.__braga.play3.mochila.open('words')` (one more `mochila_open`, `type === 'words'`). `[data-sec="words"]` holds one enabled `button.mo-learn` with the text `ui.open_book` of the language, no `.mo-ring`, no `p.mo-nolearn` (learn present, stand-in summary), and the Guia book shows no count. **Press `button.mo-learn`:** `hud.openId === 'learn'` and `.mo` is gone, as for the Guia book in step 6 (the press called `learn.openBook()`, which returned `true`; the `false` branch, `p.mo-reason` with `ui.no_learn`, needs a disposed learn that the gate cannot make, so it is the code-review half of step 6's no-`openBook` note). Then reopen with `open()` (one more `mochila_open`, `type` null) so that steps 8 to 14 run on an open sheet.
   8. Keys (desktop): B closes the open sheet; B opens it again; Esc closes it; B with the "⋯" menu open closes the menu (`hud.state.menuOpen` false) and opens the sheet; with a text field focused (a test `<input>` appended to the body) B does nothing; with `hud.open('mission', div)` open B does nothing. Race: in one `page.evaluate`, call `play3.mochila.open()` and then `hud.open('mission', div, {})` synchronously; after the load settles, `hud.openId === 'mission'` and `.mo` is absent.
   9. Saves: with the walk running, the reads taken before step 1 and after step 8 satisfy the Caderneta precedent (`check-hud.mjs:1746`): `braga-street-missions-v1`, `braga-quests-braga` and `braga-game-braga` are byte-equal, and the finds, stamps and quiz of `braga-festas-v1` are equal; `braga-mochila-v1` is equal to its seed; `localStorage.getItem('braga-mochila-v1-bad')` is null (read by the step on its own: `SAVE_KEYS` holds only `braga-mochila-v1`, so `readSaves` does not return this key). The seed is valid, so this step does not cover a damaged save; that case is the unit test of Phase 2 (a damaged save read in a visit leaves `-bad` absent). `braga-learn-v1` and the festas `daily`, `today`, `days` fields are not compared, because the live walk may write them (design_critic-1-5); the read-only proof for the Mochila itself is the source test of Gates 1. `buildModel`: after a Caderneta `open()` (clock pinned), `await __braga.caderneta.buildModel()` deep-equals `__braga.caderneta.model()`; then `localStorage.setItem('braga-game-braga', …)` with a third shard: `buildModel()` shows `azulejo.found === 3` while `model()` still shows 2 (it did not touch `last`); a second `open()` makes them equal again.
   10. Footer: with `unreviewed=1`, one `.fc-foot` is the last child of `.mo`, 14 px or more.
   11. Images: a route that aborts every URL matching the regular expression `/\/assets\/mochila\/[^/]+\.webp(\?v=\d+)?$/` (a glob such as `**/assets/mochila/*.webp` does not match a URL with a query) leaves every `.mo-slot` with an `svg.mo-ic` child and no `.mo img.mo-ic` (the gate waits until `.mo img.mo-ic` is gone; the postcard photo `figure.mo-photo img` is not an icon and is not pressed in this step) and no page error; without the route, a missing file (Phase 3 has none yet; the dev server answers with a non-image) gives the same result, so this step passes before the images exist. The set of unique URLs among the requests that match that expression has at most 32 entries, and each ends in `?v=` plus the `icon_v` of the doc. A repeated URL is allowed (the same id on two slots; see "Image dedupe" in Body), so the step has no flake risk from a failed image that the memory cache does not reuse.
   12. The scene graph is unchanged: `__braga.scene.children.length` is equal before the open, with the sheet open, and after the close. (`debug.play3.draw` reads `dressing?.state.draw` and is always zero with `play3=mochila` alone, so it proves nothing here; the draw budget is Gates, item 8.)
   13. `common()` (the shared sheet asserts), no page error, a screenshot `mochila.<size>.<lang>` that the agent `Read`s.
   14. Last action: press the Mapa book: `walk.active` is false and `hud.state.mode === 'map'`.
4. **`map-mochila`.** One of the `FESTAS_STATES`; URL `?intro=0&lang=<l>&hud=2&festas=1&unreviewed=1&play3=mochila#place=se-braga&…`, seeded as `mochila`. Waits for the Sé card, then the tools button `#mochila-toggle` (the tools sheet first on `phone-p`, as `openToolsSheet` does): `hud.openId === 'mochila'`, `hud.state.mode === 'map'`, `LEGACY_PANELS` finds nothing (hud-one G4), the `books` section has two slots (no Mapa), Guia is `aria-disabled="true"` and its press shows `ui.no_learn` in the books detail, `[data-sec="words"]` holds the `ui.no_learn` line and no button, walk entry (`#walk-toggle`) closes the sheet. Screenshot read by the agent.
5. **`mochila-nodoc`** (new). Two passes in one cell, same seed. Pass A: `page.route('**/data/mochila.json', 404)`: `window.__braga.play3.mochila` is null, `#mochila-toggle` is null, with the menu open there is no `[data-menu-id="mochila"]`, B opens nothing (`hud.openId` stays null), the Caderneta item still shows, no page error. Pass B (a second page in the same context, `**/data/festas.json` answered 404; it repeats what the first page set up: `page.clock.setFixedTime` to the cell clock (`runFestas`, `:1678`), the `page.on('pageerror', …)` listener (`:1674`), and the init-script seed (`:1666`); `ctx.addInitScript` already covers every page of the context, so only the clock and the listener are per page): the part installs, the sheet opens, the sections are `books, souvenirs, finds, stamps, postcards, words, badges`, finds has 0 held, no page error. The unreviewed gate is the one of `loadFestasDoc`, tested with festas.
6. **`play3-off`** (Phase 1 state) gains rows (parent Phase gates item 7; the code edit is point 8 of the check-hud table): no request matches `/\/(dressing|mochila)/` (data file, chunk, image; the Phase 2 edit already holds this regex); `document.getElementById('mochila-toggle')` is null; with the menu open, no `[data-menu-id="mochila"]`; B opens nothing. A second pass with `?hud=2&festas=1&learn=1` and `play3=dress` (the mochila part is not in the list) runs its own list, in the table under point 8 of the `check-hud.mjs` edit points: dressing requests and `window.__braga.play3` are expected, `window.__braga.play3.mochila` is `null`, and the four mochila asserts hold. This state runs at `phone-p` and `desktop` in `en` only (`runPlay3`).
7. `node scripts/check-hud.mjs` gate mode, the default states at four sizes and three languages, passes unchanged (this phase edits `hud.js`, which every HUD state uses). This is the parent's Phase gate item 7 "default states unchanged"; Gate 6 above is its `play3-off` row.
8. **Budgets.** Gate 1: the sheet is DOM; step 12 shows no scene change. Gate 2 at `p-day` (13 May, day) with `--query 'play3=mochila&hud=2&festas=1&learn=1&unreviewed=1'`, no `--expect-play3` (no part draws on that day, parent Gates), and at `p-natal` with `--query 'play3=1&hud=2&festas=1&learn=1&unreviewed=1' --expect-play3`; each with its reference run (the same without `play3`), saved with `tee` as `phase-3-walk-<pair>-<ref|play3>.txt`. All against the absolute limits. The full `check-walk` and `check-social` are not needed (no `walk.js` or `people.js` change). Chunk bytes by the parent command (`npm run build`, then `gzip -9 -c` per file of `dist/static`): **the `mochila` chunk** (core, store, `mochila.js` and `mochila-icons.js`; not CSS, not the Phase 2 rules file) **at most X**, the ceiling that the measure-first rule of "Bytes" in Icons computes and records before the full build, and never above 8 463 B (the parent's 6 000 B is flagged in Pointer 9); the built number goes to `phase-3.json` with the cut list steps used; **if it is over X after the cut list, stop and report**. `mochila.css` at most 2 000 B (the Caderneta CSS is 929 B, measured). **The main JS entry at most 1 000 B over the build of main `90ae44e`**, measured as the whole entry file(s): everything that lands in it, which is `main.js`, `hud.js`, `hud-core.js` and **the 7 new `ui.js` rows** together (the `events.js` header is a comment and the minifier drops it; the baseline is recorded in the evidence). The main CSS asset at most 300 B over (the `hud.css` rows).
9. Evidence `docs/evidence/play-mobile-v3/phase-3.json` (test counts, bytes, the `mochila`, `map-mochila` and `mochila-nodoc` cell results, the `phase-3-walk-*` files, the screenshots read) and `git add -f`.

## Risks

| # | Sev | Lik | Risk | Mitigation |
|---|---|---|---|---|
| P3-R1 | M | L | The Phase 5 branch changes the object `createLearn` returns, and the one-word edit conflicts. | The edit is one token on one line; Phase 5 keeps `openBook` in the object. Gate step 6 fails loudly if it is lost. |
| P3-R2 | M | M | The sheet is long on a phone (30 postcards = 6 rows of 5 on `phone-p` at full height, 8 rows of 4 at peek, 10 rows of 3 on `phone-l` and 8 rows of 4 on `tablet` and `desktop`; the `phone-l` panel is only 254 px of grid wide, and the sheet may not change `--panel-w`). | Full height scroll, one detail at a time, counts in the headings; a later phase may collapse sections. Accepted for Phase 3. |
| P3-R3 | M | M | The 32 images arrive late or look mixed. | Fallback glyphs; a missing file is a notice, not an error; Phase 11 makes it a warning and runs `--strict`; the owner reads the contact sheet at ship-look. |
| P3-R4 | L | M | Opening the sheet loads up to 32 images at once. | At most 110 000 B for all; at most 32 unique URLs; cache-first in the service worker; never on the walk path; gate step 11 counts unique URLs. |
| P3-R5 | M | L | `kbd` in the menu changes key handling for every HUD state. | The rule is one pure function with tests; actions keep priority; the default gate states run unchanged (Gates, item 7). |
| P3-R6 | M | L | `buildModel()` and `open()` race (the Caderneta's `gen`). | `buildModel` never touches `gen` or `last`; step 9 compares the two models and checks a changed save. |
| P3-R7 | L | M | pt-PT text is unreviewed. | Every Line is `reviewed: false`; without `unreviewed=1` the doc is not shown (P3-D2); ship-text signs `mochila.json` (parent Rollout). |
| P3-R8 | M | L | The `load()` split changes the Caderneta `open()`. | `open()` keeps the `gen` check and the render; the `caderneta` and `map-caderneta` states run unchanged (Gates, item 7); the diff is a move, not a rewrite. |
| P3-R9 | L | M | A sheet (mission dialogue) opens while `open()` waits. | `before` is read first and checked after the await; `busy` ignores a second call; gate step 8 runs the race. |
| P3-R10 | M | M | A replaced icon never reaches a returning user (immutable cache, cache-first service worker, same URL). | Every icon `src` carries `?v=<icon_v>`; the owner raises `icon_v` with every replacement (Icons, "Icon cache"); gate step 11 asserts the query on every request; Phase 2 rule M1 asserts `icon_v` is a positive integer. A forgotten bump is the remaining failure: the owner step says it, and no gate can know a file changed. |
| P3-R11 | L | L | `loadQuest()` stalls and `open()` stays pending (the `busy` guard then ignores B). | The await is raced against a 4 000 ms timer (P3-D12); the sheet then opens with the Caderneta book disabled (`ui.no_caderneta`). Not gated (the stall needs a hung fetch); reviewed in code. |
| P3-R12 | H | H | The parent limit of 6 000 B for the `mochila` chunk is below the measured numbers (core and store 2 576 B on the stand-in, the comparable Caderneta chunk 3 468 B). | Measure-first rule and cut list in "Bytes" (Icons); the hard ceiling is X, at most 8 463 B, stated in Pointer 9; the writer rules are in their own file (Phase 2 P2-D11) so they stay out of this chunk; stop and report if the built chunk is over X after the cuts. The owner restates the parent Limits row. |

## Deferred findings (parent table)

- **structural-4-14:** settled, one canonical table (Strings).
- **impl-4-3:** settled in Phases 2 and 3; no draft rule remains for the Mochila.
- **structural-5-9:** settled for the Mochila (Strings); the Phase 7 `{ m, f }` case stays with Phase 7.
- **`menu.add` options after 066/3:** `group` and `order` are on main; Phase 3 adds only `kbd` (P3-D1).
- **`KEYS_HUD` and `NON_HUD`:** edited in `scripts/hud-core.test.mjs` (Phase 3 adds the B row only); `hud-core.js` gains only `menuKeyTarget`.
- **structural-5-7:** the `play3-off` rows are in Gates, item 6. **structural-5-8:** ids are decoded at the top. **structural-5-11:** cells hold one fact; the gate steps are a list.

## Pointers for the parent and for hud-one

(1) Parent Phase 3 files: `action.set({ icon })` moves to Phase 7; `hud-core.js` gains `menuKeyTarget`; `KEYS_HUD` gains only the B row in Phase 3 (C and H come with Phases 7 and 9). (2) The parent "Icons" bullet of Part `mochila` (hand-drawn SVG, no image file) is replaced by P3-D9 and the Icons section here. (3) The Phase 4 `ui.js` row `Визит: прогресс не сохраняется` is dropped. (4) CUJ 8 and the HUD hooks toast read "Sorte +1". (5) CUJ 5 and the parent "eight sections" read seven sections until Phase 6 (Amigos); the word rings and the `due` badge arrive in Phase 5. (6) `hud-one-v1.md` Keys table gains the row B (menu `mochila`); the rows C (`pet-stroke`) and H (`sorte-tap`) come with Phases 7 and 9. (7) `learn.js` returns `openBook: () => !disposed && (openBook(), true)` (P3-D11); hud-one Phase 5 keeps it. (8) The parent Part `mochila` bullets for `installMochila` and `words()` (`play-mobile-v3.md:535-536`) and the dependency row at `:1047` name Phase 3 for the `words()` feed and `openPhraseBook`: Phase 3 builds neither; the option list of this file replaces the parent signature (`getLearn`, `caderneta`, resolved `doc`), and Phase 5 builds `words()`. (9) The parent figure `mochila` ≤ 6 000 B (Chunk budgets text, `play-mobile-v3.md:926`; phase rows `:1093-1094`; not the Limits table) is replaced by the measured rule of "Bytes" in Icons (hard ceiling X, at most 8 463 B for the chunk of core, store, sheet and icons; Phase 2's ceilings are 3 349 B for core and store and 1 101 B for the rules, which Phases 4, 7, 9 and 11 pay in their own chunks); the owner may restate the figure. (10) Icon `src` carries `?v=<icon_v>`; `data/mochila.json` has `icon_v`; the owner raises it with every icon replacement. (11) The visit guard: `installMochila` calls `setVisitGuard(isVisit)` first and a source test pins it; the behavioural assertion that `update` writes nothing in a visit is Phase 4's `postal` visit step, and Phase 11's grant (in `createPlay3Walk`) is proved by the visit variant of `dress-natal-item` (Phase 2 P2-D9 and Pointer 10); in a visit the store also skips the `-bad` copy; Phase 3 builds no `glossaryPt` and calls no `souvenirWords` or `normPt` (Phase 5). (12) `data/mochila.json` `ui` has 12 keys (`no_caderneta` is new in Phase 2 Rev. 3) and the disabled Caderneta book shows it. (13) The parent says the section of `mochila_open` travels in `stop` (`play-mobile-v3.md:614`); here it travels in `type`, with `route` and `stop` null, because `festasEmit` maps `d.find` to `stop` and a section is not a find (see "Event"). (14) A missing icon file is a notice in `check-play3` until Phase 11, which turns it into a warning after all 34 files exist (Icons); `scripts/dressing.test.mjs` is not edited. (15) The parent Part `mochila` DOM bullet (`play-mobile-v3.md:537`: "an inline SVG icon and a count"; "Columns: 4 on phone-p, 6 on phone-l and tablet, 8 on desktop") is replaced by the grid of Body: image icons with a fallback glyph, and 5 (full) or 4 (peek) columns on `phone-p`, 3 on `phone-l`, 4 on `tablet` and `desktop`, with 3, 3, 2, 3 and 3 captioned columns; the markup is the pinned tree of Body.

**Owners.** Each pointer has one owning spec, whose wording wins; the other spec lists it as a cross-reference only. Phase 3 owns: 1 to 9, 13, 14 and 15 (the shell, the sheet, the icon scheme, the check rule, the chunk ceiling `X` and the column rule). Phase 2 owns 10, 11 and 12 (the `icon_v` field, its Pointer 15; the visit guard, its Pointer 10; the 12 `ui` keys and the other data shapes, its Pointer 4, and the `stamps` shape, its Pointer 6); the three here are cross-references. The icons-as-images pointer is Phase 3 pointer 2 (Phase 2 pointer 8 is a cross-reference). The 6 000 B figure is Phase 3 pointer 9 (Phase 2 pointer 13 is a cross-reference).
- C-P6 (Phase 4): the Postais section lists the 30 landmarks and the sights (30 + N); `play-mobile-v3-phase-4.md` wins where this file states 30 postcards or its row count.
