# Spec: Play mobile v3, Phase 3 — the Mochila sheet, key B, menu entry, Caderneta `buildModel()`

Status: **Rev. 1, draft for its own EGM review** (Detailed Implementation › Per-phase review rule of [`play-mobile-v3.md`](play-mobile-v3.md) Rev. 5.1). Written 2026-11-30 on `spec/play-v3` at main `90ae44e`. Builds on [`play-mobile-v3-phase-2.md`](play-mobile-v3-phase-2.md) (the core, the store, `data/mochila.json`). This file changes no source file. Where it differs from the parent after the review, this file wins; the pointers are at the end.

Finding ids are `<reviewer>-<round>-<n>`; the parent table says what each finding is.

## Overview

Phase 3 puts the backpack on screen. A new HUD sheet, `mochila`, shows eight sections (Livros, Lembranças, Achados, Carimbos, Amigos, Postais, Palavras, Emblemas). In walk mode the player opens it with key B or with "⋯" › Mochila (group Play, before the Caderneta). In map mode a tools button opens it. The sheet reads every collection and writes nothing.

The phase also adds `buildModel()` to the Caderneta, so the Mochila reads the festas, missions, quest and game saves through the Caderneta's own readers. It adds a key option to `menu.add`, the one canonical string table of the Mochila, and the icon manifest (34 image icons, made later, each with a fallback glyph).

The part is behind `?play3=mochila` (or `play3=1`). It needs `hud=2` and `festas=1`, which the flag implies (parent D1). Without the flag nothing loads.

## Goals and Non-Goals

### Goals

| # | Goal | Measure |
|---|---|---|
| G1 | One sheet shows every collection and its empty slots. | Gate states `mochila` (12 cells) and `map-mochila` (12 cells) |
| G2 | Key B opens and closes the sheet on a keyboard; the menu entry and the tools button do the same on touch. | The same states; `hud-core.test.mjs` for the pure key rule |
| G3 | Counts equal the saves, and opening the sheet changes no save. | Byte-equality assert on six keys |
| G4 | Each string has one home, in three languages. | The canonical table below; `mochilaErrors` and a `ui.js` test |
| G5 | The sheet works with no image file and with no learn. | Fallback glyphs; the `no_learn` line; gate step with the icons blocked |

### Non-Goals

- Postcard toast, sights, the burst (Phase 4). Pets and the card (Phases 6, 7). Souvenir grants by Look and tap (Phases 9, 11).
- `action.set({ icon })` (parent Shell additions). Its first user is `pet-stroke` in Phase 7, so it moves there (P3-D8).
- Joining `mochila.words()` to learn's `festasWords` (P3-D7; Phase 5 does it).
- Generating the 34 icon images. This file lists them and says how they are made; the owner runs that step.
- Any change of a save, of `festas-core.js`, of `learn*.js` or of the scene.

## Decisions (defaults)

The owner said "don't ask". The default is in bold. D-rows of the parent that bind: D2 (keys), D6 (the Mochila is the hub; the Caderneta stays and is the first book), D7 (one new save, other sections read-only), D21 (the sheet shows text, so it ships at ship-text).

| # | Question | Options |
|---|---|---|
| P3-D1 | Key B | **`menu.add({ kbd })`. In walk mode a key press runs `menuKeyTarget(items, mode, code, openId)` (new, pure, in `hud-core.js`). It returns the item whose `kbd` matches, whose `modes` include the mode, and only when no sheet is open or the open sheet has the item's own id. When the open sheet is the item's own, the key closes it. Any other open sheet blocks the key, so B never replaces a mission dialogue.** / B always opens (a mission dialogue would vanish) / a new action (B is not a context action) |
| P3-D2 | Where the Mochila installs | **In `main.js` inside `if (FESTAS)` after the Caderneta line, when `play3.has('mochila')`. It needs the Caderneta, so `MOCHILA = FESTAS && play3.has('mochila')`. If `data/mochila.json` fails or is not reviewed without `unreviewed=1`, nothing installs: no menu item, no tools button.** / install at boot with no doc (an empty sheet) |
| P3-D3 | Doc load | **Reuse `loadFestasDoc` from `festas-store.js` with the `mochila.json` URL. It already does the fetch and the review gate (`learnAllowed`). No new loader.** / a copy of the gate (a second place to fix) |
| P3-D4 | Book slots | **One tap does the action: Caderneta opens the Caderneta sheet (one sheet at a time), Guia opens the phrase book, Mapa leaves the walk. No detail line, as CUJ 5 says. `mapa` is absent in map mode. `guia` is disabled and shows `no_learn` when learn is off or has no `openBook`.** / select first, then a button (two taps for a shortcut) |
| P3-D5 | Photos | **Postcards show the `postcard` icon in the slot and the landmark photo only in the detail, one image at a time, with its credit (author, licence). 30 photos in a grid would load about 30 files of 100 KB or more.** / photos as slot art |
| P3-D6 | Empty slots | **A dashed outline and the dimmed icon, so the player sees what to look for. The item name is not shown, except as the slot's `aria-label` and in the detail on tap.** / a question mark (hides the goal) |
| P3-D7 | `words()` and learn | **Built and unit-tested (Phase 2 `souvenirWords`), not wired. `learn` takes `festasWords` and `syncWords()` from hud-one Phase 5 (branch `feat/hud-integration`), and its `feedWords` may accept only the `f:` and `w:` prefixes. Phase 5 edits `learn-core.js` and adds `m:` there, so Phase 5 does the join.** / join now (a change of `learn-core.js` outside Phase 3) |
| P3-D8 | `action.set({ icon })` | **Moves to Phase 7.** / keep in Phase 3 (dead code for four phases) |
| P3-D9 | Image icons | **34 transparent WebP files, 96 px, in `assets/mochila/<id>.webp`, loaded lazily. A missing or failed file draws a fallback glyph. A missing file is a warn in `check-play3`, not a build error; `--strict` (Phase 11) fails on it. This replaces the parent's "hand-drawn SVG, no image file".** / hand-drawn SVG only (the owner asked for images) |
| P3-D10 | Section Amigos before Phase 6 | **Hidden while `petsDoc` is null (no `pets.json`). It appears with Phase 6. CUJ 5 lists it; until Phase 6 the sheet has seven sections.** / twenty empty slots with no names |

## CUJs

1. **Open the backpack (CUJ 5 of the parent).** Phone 390×844, `/play?play3=mochila&unreviewed=1`, walk mode, seeded saves. The player taps "⋯" › Mochila. The sheet opens full height with sections Livros, Lembranças, Achados, Carimbos, Postais, Palavras, Emblemas, in that order. Held slots are bright. Empty slots have a dashed outline.
2. **A held souvenir.** The player taps `pastel`. The slot has `aria-pressed="true"`. Under the grid: "o pastel", the gloss, one sentence with its translation, Ouvir. A tap on `guitarra` (empty) shows "Ainda não tens isto." and "Termina a missão do Sr. Armando."
3. **A book.** The player taps the Caderneta book. The Mochila closes and the Caderneta opens. B on a keyboard, with the Caderneta open, does nothing.
4. **Key B.** Desktop, nothing open. B opens the sheet; B again closes it; Esc closes it; B inside a text field does nothing; B with the mission dialogue open does nothing.
5. **Map mode.** `/`, map mode, a place card open. The tools button "Mochila" opens the sheet and the place card closes (hud-one G4). The Mapa book is absent.
6. **No learn.** On `/` (no learn), Palavras shows "Abre o guia de conversação em /play." and no button; the Guia book is disabled.
7. **No image.** Every `assets/mochila/*.webp` request fails. Each slot shows its category glyph. No error is thrown.
8. **A visit.** In a calendar visit the sheet shows `ui.visit_line` under the head ("Visita: o progresso não fica guardado"). Phase 4 proves this in its `postal` visit step, since a visit needs the calendar.

## Contracts

### `installMochila` (`src/mochila.js`, lazy chunk)

```text
installMochila({ hud, city, mountTool, docLoad, festasDoc, landmarks, learn, petsDoc, cadernetaModel,
                 openCaderneta, openPhraseBook, goMap, iconUrl, wallNow, isVisit, onEvent })
  -> { open(section?), refresh(), model(), words(), dispose() }
```

| Option | Type | Value from `main.js` |
|---|---|---|
| `docLoad` | promise `{ doc, mark }` | `loadFestasDoc({ url: assetUrl('data/mochila.json'), … })` |
| `festasDoc` | `() => promise` | the festas doc: `() => festasDocLoad.then((r) => r?.doc ?? null)` |
| `landmarks` | array | the `landmarks` of `main.js` (30 rows of `data/landmarks.json`) |
| `learn` | `() => learn \| null` | `() => learn` (`main.js` `let learn`; it exists only on `/play` after the first walk entry) |
| `petsDoc` | `() => doc \| null` | `() => null` until Phase 6 |
| `cadernetaModel` | `() => promise` | `() => cadernetaLoad.then((c) => c?.buildModel?.() ?? null)` |
| `openCaderneta` | `() => promise` | `() => cadernetaLoad.then((c) => c?.open())` |
| `openPhraseBook` | `() => void` | `() => learn?.openBook?.()` |
| `goMap` | `() => void` | `() => { if (walk?.active) walk.stop(); }` |
| `iconUrl` | `(id) => string` | `(id) => assetUrl('assets/mochila/' + id + '.webp')` |
| `wallNow`, `isVisit`, `onEvent` | as in the parent | `wallNow`, `() => !!visit`, `festasEmit` |

- **hud-one API it needs, by exact name.** On main today (checked): `hud.menu.add({ id, label, icon, group, order, modes, checked, onPress })`, `hud.open(id, el, { height, title, focus })`, `hud.close(id)`, `hud.onSheet(cb)`, `hud.openId`, `mountTool(btn, 'modes', { closes: true })`. From hud-one Phase 5 (feature branch, not on main): `learn.openBook()` and, for Phase 5 only, `createLearn({ festasWords })` and `learn.syncWords()`. Phase 3 needs none of the Phase 5 names to build or pass: it feature-detects `typeof learn?.openBook === 'function'`. `learn.summary` is a v3 Phase 5 name; Phase 3 uses `learn.summary?.() ?? STAND_IN` with `STAND_IN = { total: 0, have: 0, due: 0, byCat: {}, errands: {} }` (the Phase 2 contract, P2-R1) when `learn` is present, and `null` when it is not. A stand-in with `total: 0` hides the category rings and keeps the Guia book.
- The footer class: the festas code on main writes `p.fc-foot` (see `festas.js`, `caderneta.js`). The Mochila appends one `p.fc-foot` with the row `Текст ещё не проверен носителем языка` at the end of the body when `mark` is true. If hud-one Phase 5 renames the class to `hud-foot` before this phase is built, the builder uses the name that `festas.js` uses on the integrated main.
- **Install.** Adds the menu item `{ id: 'mochila', label: t('Рюкзак'), icon: BAG_SVG, group: 'play', order: 5, kbd: 'B', modes: ['walk'], onPress: () => open() }`. The Caderneta item has order 10 and the phrase-book item order 20, so Mochila is first in the group. Builds the tools button `button#mochila-toggle.tool.mode-btn` (title and label `t('Рюкзак')`, the `BAG_SVG` icon) and mounts it as the Caderneta does. `dispose()` removes both, closes the sheet if open.
- **`open(section = null)`.** A `gen` counter as the Caderneta has (`my = ++gen`; a newer call wins). Awaits `docLoad`, `festasDoc()` and `cadernetaModel()`, then builds `mochilaModel({ doc, save: store.read(), caderneta, learn, petsDoc, festasDoc, landmarks })` (Phase 2) with `learn` as above. Renders the body, then `hud.open('mochila', body, { height: 'full', title: t('Рюкзак'), focus: true })`, then `onEvent('mochila_open', { stop: section })`. `section` is one of the eight ids; it scrolls that `section` into view. No `SHEET_MODES` entry, so the sheet closes on a mode change, as the Caderneta does.
- `refresh()` builds and caches the model without rendering (for `words()`); `model()` returns the last model or null; `words()` returns `souvenirWords({ doc, model, festasDoc, glossaryPt })` from the cached model, or `[]` (P3-D7).
- The sheet writes nothing, not even `seen`. `store` is used with `read()` only.

### Body (DOM)

One `div.mo` with these children in order (Amigos only when `friends.length > 0`):

| `data-sec` | Title (ui.js row) | Slots | Count text |
|---|---|---|---|
| `books` | Книги | 3 books: Caderneta, Guia (a `due` badge when `count > 0`), Mapa (walk only) | none |
| `souvenirs` | Сувениры | 12 `items`, doc order | `{have} из {total}` |
| `finds` | Находки | 10 `finds`, festas order | `{have} из {total}` |
| `stamps` | Штампы | per festive set: quiz stamp, then one slot per stamp year; per route: gold; azulejo shards | none |
| `friends` | Друзья | one per resident | `{met} из {total}` |
| `postcards` | Открытки | 30 landmarks in file order, then sights | `{have} из {total}` |
| `words` | Слова | 7 rings, then one button | `{have} из {total}` of learn |
| `badges` | Значки | 8 fixed entries and the year entries | `{families earned} из 10` |

- Markup: `section.mo-sec[data-sec]` with `h3.mo-h` (title and count); `ul.mo-grid` of `li > button.mo-slot[data-id][aria-pressed]`; one `div.mo-detail[role="status"]` per section, after the grid, empty until a slot is pressed. A press clears the detail of every other section, so one detail shows at a time. Books use `ul.mo-books` with `button.mo-slot.mo-book`, which has a visible caption (14 px). Rings are `li.mo-ring` (not buttons).
- A slot is at least 64 × 64 CSS px. Columns by layout class: 4 on `phone-p`, 6 on `phone-l` and `tablet`, 8 on `desktop`. Every text in the sheet is 14 px or more.
- A slot has `aria-label` = the item's `word.pt` (or the pet name, or the landmark name) plus the state: held, or the `empty` line. A held slot also shows `n` (a corner count) when `n > 1`. An empty slot has class `is-empty`.
- Detail content:

| Section | Held | Empty |
|---|---|---|
| `souvenirs` | `word.pt` (`.mo-word`), `gloss` in the UI language, `sentence.pt` and, when the UI language is not pt, its translation, `ui.years` when `years` is not empty (`list` = the years joined by ", "), the source host as a link (`rel="noopener"`), Ouvir | `ui.empty`, then `hint` |
| `finds` | the festas find `word.pt` and `sentence.pt` (from `festasDoc`), its source link | `ui.empty`, then `ui.where` with `place` = the landmark name of the find's `anchor` when that id is a landmark, else nothing |
| `stamps` | one line: `Штамп` / `Золотой штамп` / `Штамп {year}` / `Золото: {n}` / `Азулежу`, `Найдено: {n}` | the same line with `—` |
| `friends` | the pet name, the breed `label`, `ui.level` | `ui.empty` |
| `postcards` | the name (`name_pt`; `name_ru` in ru), the visit date (`Intl.DateTimeFormat(locale, { dateStyle: 'long' })` of the saved ymd), the landmark photo (`landmarks.image`, `loading="lazy"`, 240 px wide) with `figcaption` = author and licence | the name, then `ui.where` with the landmark name only if it is not the title; the `postcard` icon dimmed |
| `badges` | `title` (`{year}` filled), `hint` | `title`, `hint` |

- Language rule, as the Caderneta: the pt text is always shown first; the translation is `G` (en in a pt or en UI, ru in a ru UI); explanations are in the UI language (`L`).
- Ouvir calls `speak(text, voice)` from `speech.js` with the pt-PT voice, as the Caderneta does; the button is absent when no voice exists.
- Palavras: with `words` null and `learn` null, the line `ui.no_learn` and no button. With `words.total > 0`, seven rings (category title from the rows below, a conic ring filled `have / total`, and `have/total` as text) and the button `ui.open_book` (disabled and absent when `openBook` is missing). With `words.total === 0` (stand-in), only the button. The `ui.due` line shows under the button when `words.due > 0`.
- Under the head, `p.mo-visit` holds `ui.visit_line` when `isVisit()` is true.

### `caderneta.js`: `buildModel()`

Today `open()` does everything: it loads the doc and the quest, reads the saves, calls `cadernetaModel`, renders. Phase 3 splits the first part out.

```text
async function load() -> { doc, mark, model, routes, ymd } | null     // the body of open() up to cadernetaModel(…)
buildModel = async () => (await load())?.model ?? null                // no render, no hud call, does not touch `gen`
open(section, id): const my = ++gen; const r = await load(); if (my !== gen) return; last = r.model; render …
```

`installCaderneta` returns `{ open, model, buildModel, dispose }`. `open()` behaves exactly as today: the Caderneta gate states (`caderneta`, `map-caderneta`) pass unchanged. `buildModel` leaves `last` as it is. The step in `mochila` asserts `await __braga.caderneta.buildModel()` deep-equals `__braga.caderneta.model()` after a Caderneta open with the same saves.

### Shell: `hud.js` and `hud-core.js`

| Change | Where | Rule |
|---|---|---|
| `menu.add({ …, kbd })` stores `kbd`; `kbdSeen.set(id, { id, kbd })`, so `keyClashes` sees it | `hud.js` `menu.add` | the owner of a key is the id prefix before the first `-`; `mochila` has no `-` |
| `menuItem(it)` appends `kbd.hud-menu-kbd` with the letter when `it.kbd` is set | `hud.js` | CSS hides it under `@media (pointer: coarse)` |
| `onKey`: after the action match finds none, `const mi = menuKeyTarget(items, mode, e.code, openId)`; if `mi`: `openId === mi.id ? close(openId) : mi.onPress?.()`, `e.preventDefault()` | `hud.js` | actions keep priority (no action uses B); `isField` and the `dialog[open]` guards stay |
| `export function menuKeyTarget(items, mode, code, openId) -> item \| null` | `hud-core.js` | `it.kbd && code === 'Key' + it.kbd && (it.modes ?? ['walk']).includes(mode) && (openId == null \|\| openId === it.id)`; first match in insertion order |

`scripts/hud-core.test.mjs`: `KEYS_HUD` gains `{ id: 'pet-stroke', kbd: 'C' }`, `{ id: 'sorte-tap', kbd: 'H' }`, `{ id: 'mochila', kbd: 'B' }` (the fixtures live there, not in `hud-core.js`); `NON_HUD` is unchanged (D2). New cases for `menuKeyTarget`: no match; walk match; a map-only item in walk (null); another sheet open (null); the item's own sheet open (the item); two items, first wins. The "no HUD row uses a non-HUD key" and "no clash" tests pass with the new rows.

`main.js` (+1 000 B at most for the entry): `const MOCHILA = FESTAS && play3.has('mochila')`; after the Caderneta line, `mochilaLoad = MOCHILA ? import('./mochila.js').then(...) : null` with its own `catch` that leaves the part off and logs `console.warn('[braga] mochila off', e)`; `debug.play3.mochila` is the getter of the parent. No frame-loop line: the sheet needs no `update`.

`events.js`: `mochila_open` (`stop` = the section id or null) in the header list, and a case in `scripts/events.test.mjs`.

### Icons

Each icon is a transparent WebP, **96 × 96 px** (hard cap 128 px), stored in `assets/mochila/<id>.webp`, served as a static file and requested only when its slot is on screen (`img[loading=lazy][decoding=async]`, `width`/`height` 40, `alt=""`; the slot button carries the name). Source art is made with the Codex image skill (`codex-gpt-image-2-5-flare`, transparent PNG, 1024 px), then resized to 96 px and saved as WebP with alpha. Nothing is generated by this spec.

**One style for all.** Flat vector icon. One object, centred, filling about 80% of the canvas, three-quarter view where natural. Solid fills, no gradients, no texture, no glow, no drop shadow. A uniform outline about 5% of the height in warm cream `#f1e8da` (the HUD `--text`). Palette: cream `#f1e8da`, gold `#e0a948` (the HUD `--gold`), terracotta `#c8553d`, deep teal `#2f7f86`, leaf green `#6f9a4a`, and one dark `#2a2118` for small details. No text, no letters, no numbers, no border or frame. Transparent background. Each icon reads at 40 CSS px on the opaque sheet `#1a1510`. A shared prompt prefix carries this paragraph; each prompt adds only the subject.

**Budget.** Per file: target 3 000 B, hard cap 4 500 B. All 34 files: at most 110 000 B. Requested on demand, never on the walk path.

**Fallback.** `src/mochila-icons.js` holds `GLYPHS` (inline 24 × 24 SVG, one `path`, `stroke="currentColor"`, `fill="none"`, stroke width 1.75, the style of `hud.js` `ICONS`) for the kinds `souvenir`, `find`, `stamp`, `badge`, `book`, `postcard`, `cat`, `dog`, `bag`, and the function `glyphFor(id)` that maps an icon id to its kind (by the prefixes and the table below). On `img` `error`, or when `doc.icons` lacks the id, the slot swaps the `img` for the glyph. The glyph is at most 900 B gzip in total. `BAG_SVG` (menu and tools button) is the `bag` glyph at 16 × 16.

**Pets.** `cat` and `dog` are single-colour white silhouettes (sitting, side view, no inner detail) used as CSS masks: `mask-image: url(...)` on a `span` whose `background` is the coat colour `base`, with the `second` colour as a 2 px inset ring. `COAT_HEX` in `mochila-icons.js`: `preto #2b2b2e`, `branco #f1ece2`, `cinzento #8c9199`, `laranja #d9822b`, `castanho #7a4f2c`, `fulvo #c9a063`. Phase 6 imports the same table. An unmet pet draws the silhouette in `#6b6258`.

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
| `stamp` | a round rubber stamp seal | stamp |
| `find` | a round token with a star | find |
| `postcard` | a blank postcard with a postmark circle | postcard |
| `cat` | a sitting cat silhouette, side view | cat |
| `dog` | a sitting dog silhouette, side view | dog |

The ids are exactly the `icons` array of `data/mochila.json` (Phase 2). The `find-*` subjects follow the word of each find in `data/festas.json`; the builder checks that file and fixes a subject that does not match its word.

**How the owner runs it** (one agent, after Phase 3 passes; not part of the build gate): for each id, one skill call with the shared prefix plus the subject; check the alpha channel (the skill does); resize to 96 px with Lanczos and write WebP quality 82 with alpha, by a one-off script kept outside the repo; build a contact sheet of all 34 on `#1a1510` and on `#ffffff`; `Read` the sheet and each file that looks wrong; replace weak ones. Commit the files with the manifest check below green.

**`check-play3.mjs` icon rule** (new, with this phase). For each id of `doc.icons`: the file `assets/mochila/<id>.webp` is missing: warn (one line with the count and the first five ids). The file exists but is not a WebP with an alpha chunk (`RIFF`, `WEBP`, `VP8X` with the alpha flag), or its canvas is over 128 px in either side, or it is over 4 500 B, or the sum is over 110 000 B: error. A file in `assets/mochila/` that is not in `doc.icons`: error.

## Strings (the one canonical table)

This is the single table of every Mochila string for Phases 3 and later. A string has one home: **data** (`data/mochila.json`, a Line with `reviewed`) for text that an item, badge or slot owns or that has a placeholder and a pt review; **ui.js** for chrome (titles, counts, the menu). Phase 2 lists every data Line. The parent's `ui.js` row table stays the text source for the rows of Phases 4, 7 and 9 and is not repeated here. Three conflicts of the parent are settled:

- The parent had three lists (Phase 3 row table, HUD hooks, CUJs). The table below replaces the Phase 3 rows. Inline strings in HUD hooks and CUJs are examples, not sources.
- `Открыть` / "Abrir" is dropped (nothing uses it). The `ui.js` row `Визит: прогресс не сохраняется` of Phase 4 is dropped: the one home of that text is `data/mochila.json` `ui.visit_line` (Phase 2), used by the sheet here and by the toast in Phase 4.
- structural-5-9: the Phase 9 toast "Boa sorte! Sorte +1" becomes **"Sorte +1"**, the row `Удача +1` of the parent table. The action label "Sorte!" already says the wish. CUJ 8 reads "Sorte +1" at the pointer step.

New `ui.js` rows (ru key → pt-PT, en). pt-PT is unreviewed:

| ru key | pt-PT | en | Used for |
|---|---|---|---|
| Рюкзак | Mochila | Backpack | menu item, tools button, sheet title |
| Книги | Livros | Books | section title |
| Сувениры | Lembranças | Souvenirs | section title |
| Штампы | Carimbos | Stamps | section title |
| Друзья | Amigos | Friends | section title |
| Открытки | Postais | Postcards | section title |
| Значки | Emblemas | Badges | section title |
| {have} из {total} | {have} de {total} | {have} of {total} | the count after a title |
| Улица | Rua | Street | word ring (`rua`) |
| Магазины | Lojas | Shops | word ring (`lojas`) |
| Еда | Comida | Food | word ring (`comida`) |
| Животные | Animais | Animals | word ring (`animais`) |

Existing rows reused with no change: `Кадернета`, `Находки`, `Слова`, `Карта`, `Золото: {n}`, `Штамп {year}`, `Золотой штамп`, `Штамп`, `Азулежу`, `Найдено: {n}`, `Послушать` (Ouvir), `Источник`, `Город` (ring `cidade`), `Праздники` (ring `festa`), `Природа` (ring `natureza`), `Текст ещё не проверен носителем языка`. Book captions: Caderneta = `Кадернета`; Guia = `ui.open_book`; Mapa = `Карта`. `title` and `aria-label` of the Caderneta and Mapa books are `ui.open_caderneta` and `ui.open_map`.

Every `ui.js` key needs its ru source in the file and pt-PT and en values; a test in `scripts/mochila.test.mjs` loads `src/locales/ui.js` and asserts the 12 new keys exist with non-empty pt and en and equal `{…}` placeholders. All 8 section titles in each language are at most 12 characters (the heading line does not wrap on `phone-p` at 390 px: asserted in the gate state).

The word rings have 7 categories and 7 titles: the 4 new rows and 3 reused rows above.

## Files

| File | Change | Why |
|---|---|---|
| `src/mochila.js` | new, lazy chunk | `installMochila`, render |
| `src/mochila-icons.js` | new | `GLYPHS`, `glyphFor`, `COAT_HEX`, `BAG_SVG` |
| `src/mochila.css` | new | grid, slots, detail, rings; ≤ 2 000 B gzip; opaque sheet `.hud-sheet:has(.mo) { background: #1a1510 }` as `.cad` has |
| `src/caderneta.js` | edit | `load()`, `buildModel()` |
| `src/hud.js`, `src/hud-core.js`, `src/hud.css` | edit | `kbd` on `menu.add`, `menuKeyTarget`, `.hud-menu-kbd` |
| `scripts/hud-core.test.mjs` | edit | fixtures and `menuKeyTarget` cases |
| `src/main.js` | edit | `MOCHILA`, the lazy install, `debug.play3.mochila` getter |
| `src/locales/ui.js` | edit | the 12 rows |
| `src/events.js`, `scripts/events.test.mjs` | edit | `mochila_open` |
| `scripts/check-hud.mjs` | edit | states `mochila`, `map-mochila`; `play3-off` rows |
| `scripts/check-play3.mjs` | edit | the icon rule |
| `scripts/mochila.test.mjs` | edit | the `ui.js` rows test |
| `assets/mochila/*.webp` | later, by the owner step | 34 icons |
| `src/EGM.md`, `feature_list.json`, `claude-progress.md` | edit | files, id, evidence |

The unfinished hud-one work does not block this list: it needs `menu.add({ group, order })` (on main) and nothing from Phase 5.

## Gates

1. `npm test` passes: `hud-core.test.mjs` (the new cases), `events.test.mjs`, the `ui.js` rows test. `npm run verify` passes.
2. `node scripts/check-play3.mjs` passes (the icon warn prints while the files are absent).
3. **`mochila` (check-hud).** Joins `FESTAS_STATES`, so it runs through `runFestas` at four sizes and three languages. URL `play?intro=0&lang=<l>&hud=2&play3=mochila&unreviewed=1#walk…`; `STATE_FLAGS.mochila = 'play3=mochila'`. Clock `2026-10-14T12:00:00+01:00`. Seed: `FESTAS_SEED` (missions `pasteis` 450; quest gold stamp; game found 2, best 1200) plus `braga-festas-v1` with the five `sao-joao` finds and the `bracara/cidade` find, one stamp year, and `braga-mochila-v1` `{ v: 1, items: { martelinho: { first: 20260623, years: [2026] } }, places: { 'se-braga': 20261001, 'arco-porta-nova': 20261001 } }`. Steps, each an `ok()`:
   1. Open: key B on desktop, "⋯" then `[data-menu-id="mochila"]` on touch sizes. `hud.openId === 'mochila'`, the sheet height is full, the title is the language's `Рюкзак`. On desktop the menu item shows the letter B.
   2. Sections in order `books, souvenirs, finds, stamps, postcards, words, badges` (no `friends`); headings are the language's titles with no wrap on `phone-p`.
   3. Counts equal the seeds: souvenirs 3 of 12 (`pastel` by the mission, `martelinho`, and `azulejo` by the game shards), finds 6 of 10, postcards 2 of 30; the held slots lack `is-empty`; the others have it.
   4. Layout: every `.mo-slot` is at least 64 × 64; the first row of `postcards` holds 4, 6, 6, 8 slots at `phone-p`, `phone-l`, `tablet`, `desktop`; no slot or caption overflows; the existing sheet-text assert ([3]: 14 px+) passes.
   5. Detail: press `pastel` (held): `aria-pressed="true"`, the detail holds `o pastel`, the gloss in the language, the sentence, the Ouvir button only if a voice exists; press `guitarra` (empty): `ui.empty` and the `hint` in the language, and the `pastel` detail is cleared.
   6. Books: press the Caderneta book: `hud.openId === 'caderneta'` and `.mo` is gone; reopen the Mochila; press Guia: with `debug.learn.openBook` present, `hud.openId === 'learn'`; without it the slot has `aria-disabled="true"` and its detail is `ui.no_learn`. Mapa press in walk leaves the walk (`walk.active` false) in a last sub-step.
   7. Words: with learn on (`play`), the ring section or the button-only form shows; the `due` line shows only when `due > 0`.
   8. Keys (desktop): B closes the open sheet; B opens it again; Esc closes; with a text field focused (a test `<input>` appended to the body) B does nothing; with `hud.open('mission', …)` open B does nothing.
   9. Saves: the raw strings of `braga-festas-v1`, `braga-learn-v1`, `braga-street-missions-v1`, `braga-quests-braga`, `braga-game-braga`, `braga-mochila-v1` read after the walk settles (2 s) equal their values after all steps above; `braga-mochila-v1-bad` does not exist. `await __braga.caderneta.buildModel()` deep-equals `__braga.caderneta.model()` after a Caderneta open.
   10. Footer: with `unreviewed=1`, one `.fc-foot` is the last child of `.mo`.
   11. Images: a route that aborts `**/assets/mochila/*.webp` leaves every slot with a glyph (`svg` child, no broken `img`) and no page error; without the route, a missing file (Phase 3 has none yet) gives the same result, so this step passes before the images exist.
   12. `debug.play3.draw` has the same `{ calls, tris }` before the open and after the close.
   13. `common()` (the shared sheet asserts), no page error, a screenshot `mochila.<size>.<lang>` that the agent `Read`s.
4. **`map-mochila`.** Joins `FESTAS_STATES`; `gateUrl` builds the map URL as for `map-caderneta` (`?intro=0&lang=<l>&…&play3=mochila`). Opens `place=se-braga` first, then the tools button `#mochila-toggle` (the tools sheet first on `phone-p`, as `openToolsSheet` does): `hud.openId === 'mochila'`, `hud.state.mode === 'map'`, `LEGACY_PANELS` finds nothing (hud-one G4), the `books` section has two slots (no Mapa), walk entry (`#walk-toggle`) closes the sheet. Screenshot read by the agent.
5. **`play3-off`** (Phase 1 state) gains rows (Phase gates item 7): no request matches `/mochila/` (data file, chunk, image); `document.getElementById('mochila-toggle')` is null; with the menu open, no `[data-menu-id="mochila"]`; B opens nothing. A second pass with `?hud=2&festas=1&learn=1` and `play3=dress` does the same (the part is not in the list).
6. `node scripts/check-hud.mjs` gate mode, the default states at four sizes and three languages, passes unchanged (this phase edits `hud.js`, which every HUD state uses).
7. **Budgets.** Gate 1: the sheet is DOM, 0 calls and 0 triangles (step 12). Gate 2 at `p-day` (13 May, day) with `--query 'play3=mochila&hud=2&festas=1&learn=1&unreviewed=1'`, no `--expect-play3` (no part draws on that day, parent Gates), and at `p-natal` with `--query 'play3=1&hud=2&festas=1&learn=1&unreviewed=1' --expect-play3`; each with its reference run (the same without `play3`), saved with `tee` as `phase-3-walk-<pair>-<ref|play3>.txt`. All against the absolute limits. The full `check-walk` and `check-social` are not needed (no `walk.js` or `people.js` change). Chunk bytes by the parent command: `mochila` chunk (core, store and sheet, not CSS) ≤ 6 000 B, `mochila.js` plus `mochila-icons.js` ≤ 3 800 B (Phase 2 used ≤ 2 200 B); `mochila.css` ≤ 2 000 B; main entry +1 000 B at most over main `90ae44e` (`hud.js` and `main.js` together).
8. Evidence `docs/evidence/play-mobile-v3/phase-3.json` (test counts, bytes, the `mochila` cell results, the `phase-3-walk-*` files, the screenshots read) and `git add -f`.

## Risks

| # | Sev | Lik | Risk | Mitigation |
|---|---|---|---|---|
| P3-R1 | M | M | hud-one Phase 5 is not merged, so `openBook` is missing. | Feature detect; the Guia book is disabled and shows `no_learn`; gate step 6 has both branches. |
| P3-R2 | M | M | The sheet is long on a phone (30 postcards = 8 rows of 4). | Full height scroll, one detail at a time, counts in the headings; a later phase may collapse sections. Accepted for Phase 3. |
| P3-R3 | M | M | The 34 images arrive late or look mixed. | Fallback glyphs; warn not error; `--strict` at Phase 11; the owner reads the contact sheet at ship-look. |
| P3-R4 | L | M | Opening the sheet loads many images. | `loading="lazy"`; at most 110 000 B for all 34; never on the walk path; step 12 shows no draw change. |
| P3-R5 | M | L | `kbd` in the menu changes key handling for every HUD state. | The rule is one pure function with tests; actions keep priority; the default gate states run unchanged (Gates, item 6). |
| P3-R6 | M | L | `buildModel()` and `open()` race (the Caderneta's `gen`). | `buildModel` never touches `gen` or `last`; the step compares the two models. |
| P3-R7 | L | M | pt-PT text is unreviewed. | Every Line is `reviewed: false`; without `unreviewed=1` the doc is not shown (P3-D2); ship-text signs `mochila.json` (parent Rollout). |

## Deferred findings (parent table)

- **structural-4-14:** settled, one canonical table (Strings).
- **impl-4-3:** settled in Phases 2 and 3; no draft rule remains for the Mochila.
- **structural-5-9:** settled for the Mochila (Strings); the Phase 7 `{ m, f }` case stays with Phase 7.
- **`menu.add` options after 066/3:** `group` and `order` are on main; Phase 3 adds only `kbd` (P3-D1).
- **`KEYS_HUD` and `NON_HUD`:** edited in `scripts/hud-core.test.mjs`; `hud-core.js` gains only `menuKeyTarget`.
- **structural-5-7:** the `play3-off` rows are in Gates, item 5. **structural-5-8:** ids are decoded at the top. **structural-5-11:** cells hold one fact; the gate steps are a list.

## Pointers for the parent and for hud-one

(1) Parent Phase 3 files: `action.set({ icon })` moves to Phase 7; `hud-core.js` gains `menuKeyTarget`. (2) The parent "Icons" bullet of Part `mochila` (hand-drawn SVG, no image file) is replaced by P3-D9 and the Icons section here. (3) The Phase 4 `ui.js` row `Визит: прогресс не сохраняется` is dropped. (4) CUJ 8 and the HUD hooks toast read "Sorte +1". (5) CUJ 5 lists Amigos from Phase 6. (6) `hud-one-v1.md` Keys table gains the rows C (`pet-stroke`), H (`sorte-tap`) and B (menu `mochila`).
