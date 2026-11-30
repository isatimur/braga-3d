# Goldfish Review Report

**Target:** `docs/specs/play-mobile-v3-phase-3.md` (lines 1-309, full file). Round 1, Mode: REVIEW.

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `design_critic` | completed |
| `implementation_readiness` | completed |
| `codebase_details` | completed |

Counts: 2 Blocker, 21 Major, 23 Nit (46 findings, reviewer ids kept; overlaps cross-referenced). Clean: NO.

Overlaps: implementation_readiness-1-1 = codebase_details-1-2 (learn.openBook not on main). implementation_readiness-1-4 = codebase_details-1-3 (glossaryPt, store). implementation_readiness-1-6 = codebase_details-1-6 (load() sketch). design_critic-1-6 = implementation_readiness-1-2 (books detail line). design_critic-1-14 = implementation_readiness-1-15 (budget scope). design_critic-1-4 = implementation_readiness-1-10 (learn null cases).

## Blockers

### implementation_readiness-1-1 - Blocker (same as codebase_details-1-2)
* **Lines:** 82, 87, 88, 272, 290
* **Discrepancy:** The spec says `learn.openBook()` is a hud-one Phase 5 name "not on main". On main, `createLearn` returns `{ update, dispose }` (`learn.js:416`). `openBook` exists only on `debug.learn` (`learn.js:438`). The wiring `learn?.openBook?.()` is always undefined on main, so the Guia slot is always disabled. Gate step 6 branches on `debug.learn.openBook`, which is present on main, and expects `hud.openId === 'learn'`. The gate cannot pass. `learn.summary` is also absent on main.
* **Rationale:** Source `openBook` from `debug.learn?.openBook`, or make the gate test the same symbol the code detects. State that `summary` is absent on main, so the stand-in always applies.

### codebase_details-1-1 - Blocker
* **Lines:** 85, 90, 153
* **Discrepancy:** `onEvent` is `festasEmit` (`main.js:169`). It reads `d.find`, not `d.stop`. The `mochila_open` payload `{ stop: section }` is dropped and `stop` is always null. `events.js` line 27 documents `stop` as a landmark or find id.
* **Rationale:** Say whether to pass `{ find: section }`, add an emit wrapper, or extend `festasEmit`. Add a `mochila_open` entry to the `events.js` doc comment and fix the `events.test.mjs` case.

## Majors

### design_critic-1-1 - Major
* **Lines:** 41, 57, 63, 90
* **Discrepancy:** P3-D1 says B never replaces a mission dialogue. `menuKeyTarget` checks `openId` only at keypress. `open()` awaits `docLoad`, `festasDoc()` and `cadernetaModel()` before `hud.open('mochila')`. A mission sheet that opens meanwhile is closed by `hud.open` (`hud.js:412`). The menu item and the tools button have no guard.
* **Rationale:** Re-check `hud.openId` after the awaits. Add a gate step.

### design_critic-1-2 - Major
* **Lines:** 42, 72-85, 89
* **Discrepancy:** P3-D2 says a failed or unreviewed doc installs nothing. The Install bullet adds the menu item and button synchronously, with `docLoad` as a promise. The order is not stated. No gate row covers a missing or unreviewed doc.
* **Rationale:** State the order (await `docLoad`, then `menu.add`). Add a gate row.

### design_critic-1-3 - Major
* **Lines:** 86-91, 125
* **Discrepancy:** No render rule when `cadernetaModel()`, `festasDoc()` or the Caderneta chunk is null or failed. The books, stamps and finds bodies are undefined in that case.
* **Rationale:** This is the main degradation path. Specify each null source and add a gate or unit case.

### design_critic-1-4 - Major
* **Lines:** 59, 78, 125
* **Discrepancy:** `learn` exists only after the first walk entry. The no-learn line "Abre ... em /play" is shown while the user is already on /play, before the first walk.
* **Rationale:** Split "not on /play" from "not yet loaded", or make `learn` readable earlier.

### design_critic-1-5 - Major
* **Lines:** 24, 275
* **Discrepancy:** Gate step 9 compares raw saves after the walk settles (2 s). The live walk can legitimately write learn and festas keys. The Caderneta open also builds new readers.
* **Rationale:** Snapshot the keys right before and after only the open, close and press actions, with the walk paused, or list the keys the walk never touches.

### implementation_readiness-1-2 - Major
* **Lines:** 44, 109, 272
* **Discrepancy:** P3-D4 says books have no detail line. Line 109 gives every section one `div.mo-detail`. Step 6 requires a disabled Guia slot to show `ui.no_learn` as its detail. Where it shows, and what a press does, is unspecified. `aria-disabled` buttons still fire click.
* **Rationale:** Name the element and the press behaviour, including clearing other details.

### implementation_readiness-1-3 - Major
* **Lines:** 157, 277
* **Discrepancy:** Icons use `loading=lazy`, so off-screen images never fire `error`. Step 11 asserts every slot has an `svg` and no `img`. This fails or flakes on a scrolling sheet.
* **Rationale:** Scope the assertion to visible slots, force loading by scrolling, or choose another mechanism.

### implementation_readiness-1-4 - Major (same as codebase_details-1-3)
* **Lines:** 68-92
* **Discrepancy:** `store.read()` is used with no `store` option or import named. `glossaryPt` (a `Set` of `normPt`) has no source. Mode (walk or map) has no option, though step 4 uses `hud.state.mode`. `words()` is synchronous but `festasDoc` is a promise, and nothing says the doc is cached by `open()` or `refresh()`.
* **Rationale:** Add the options, name the imports, and say where each input comes from.

### implementation_readiness-1-5 - Major
* **Lines:** 89-90, 151
* **Discrepancy:** The `main.js` wiring is prose only. Open points: the `.then` body, where `docLoad` and the doc check live, install order against `cadernetaLoad`, the getter shape for `debug.play3.mochila`, and gating when `festasDocLoad` is undefined outside `if (FESTAS)`. `loadFestasDoc` resolves `{ doc: null }` instead of rejecting, so an explicit `r.doc` check is needed.
* **Rationale:** Give a code block for the entry. Say that `mochilaDocLoad` sits next to `festasDocLoad` (`main.js:1637`).

### implementation_readiness-1-6 - Major (same as codebase_details-1-6)
* **Lines:** 132-138
* **Discrepancy:** `load()` returns `{...} | null`, but the current `open()` has no null path. `last = r.model` has no null guard. The `gen` race check sits only in `open()`. The spec does not say that `load()` owns the `now()`, quest and game-state reads, or that its five fields are exactly the `render` arguments. A `buildModel` that outlasts an `open` is not cancelled. A midnight clock tick could fail the step 9 deep-equal.
* **Rationale:** Define the null case or drop `| null`. Say where `gen` is checked and where `ymd` is computed.

### implementation_readiness-1-7 - Major
* **Lines:** 144-147
* **Discrepancy:** The `onKey` change needs a restructure of `if (!a) return` (`hud.js:611-613`). `menu.add` destructures a fixed list, so `kbd` must be added to the destructure and the stored item. B while the menu is open is unspecified. `kbdSeen` entries are never cleared on dispose. `menuKeyTarget` runs only in walk mode, so the `modes` check is redundant.
* **Rationale:** Describe the exact insertion point and the `menu.add` change.

### implementation_readiness-1-8 - Major
* **Lines:** 157, 163, 207-208
* **Discrepancy:** Nine SVG glyphs must be authored under a 900 B gzip budget with no path data. The `glyphFor(id)` rule covers prefixes only. There is no rule for the 12 un-prefixed souvenir ids. How stamp, book and badge slots get `doc.icons` ids is not stated. Pet masks are not labelled as masks.
* **Rationale:** Give an explicit id-to-glyph mapping and state which model fields carry `icon`.

### codebase_details-1-2 - Major
* Duplicate of implementation_readiness-1-1. Lines 78, 82, 87, 272.

### codebase_details-1-3 - Major
* Duplicate of implementation_readiness-1-4. Line 91.

### codebase_details-1-4 - Major
* **Lines:** 163
* **Discrepancy:** The spec says stroke width 1.75, "the style of `hud.js` ICONS". `ICONS` use `stroke-width="2"`. Menu CSS (`hud.css:636`) sets 16 px at 1.4. The tools sheet (`style.css:260`) sets 12 px at 1.4.
* **Rationale:** State which width wins and that the CSS overrides apply to `BAG_SVG`.

### codebase_details-1-5 - Major
* **Lines:** 89, 124
* **Discrepancy:** The Caderneta calls `speak(texts.join('. '), voice, 'pt-PT')` with three arguments (`caderneta.js:144`). It gets `voice` via `onVoices`/`pickVoice` and unsubscribes with `offVoices` in `dispose()`. The spec gives two arguments and no subscription or cleanup.
* **Rationale:** Fix the arity and add the voices subscription and its cleanup to `dispose()`.

### codebase_details-1-6 - Major
* Duplicate of implementation_readiness-1-6. Lines 132-138.

### codebase_details-1-7 - Major
* **Lines:** 88, 247, 276
* **Discrepancy:** `festas.css:18` styles the footer only as `.fc .fc-foot`. `.mo` is not `.fc` or `.cad`, so `.fc-foot` is unstyled there. `mochila.css` lists no rule for it. It may miss the 14 px minimum in `check-hud` [3].
* **Rationale:** Add a `.mo .fc-foot` rule or inline style.

### codebase_details-1-8 - Major
* **Lines:** 254, 266, 280
* **Discrepancy:** The `check-hud.mjs` edits are named only as "states and rows". Needed edits: add `map-mochila` to the `gateUrl` map branch (line 490), add both states to `FESTAS_STATES` (466) and `FESTAS_CLOCK` (1615), add an `FESTAS_SEED` variant, dispatch in `runFestas` (1655), and add `braga-mochila-v1` to `SAVE_KEYS` (1607). Without the `gateUrl` edit, `map-mochila` gets the walk URL.
* **Rationale:** List each edit in the Files table.

### codebase_details-1-9 - Major
* **Lines:** 144-146, 149
* **Discrepancy:** `kbdSeen` is keyed by id and never cleared, so a removed menu item still counts. The `kbd.hud-menu-kbd` element is appended after the label (`hud.js:531`), and no layout rule (for example `margin-left: auto`) is given.
* **Rationale:** State both, and give a minimal CSS rule.

### codebase_details-1-10 - Major
* **Lines:** 87, 90, 101
* **Discrepancy:** `mochilaModel({ ..., learn, ... })` says "`learn` as above". Phase 2 reads `learn.errands` and `words.byCat`, which exist on the summary, not on the learn instance. A builder could pass the wrong object.
* **Rationale:** Pass `learnSummary` and name it so.

## Nits

* **design_critic-1-6** (lines 59, 109, 112, 272): books have "no detail line" yet get a `div.mo-detail`. Specify the disabled-book press handler.
* **design_critic-1-7** (lines 9, 13, 54, 107, 266): "eight sections" versus seven until Phase 6. "Cell" is undefined. The `{families earned} из 10` mapping to five badge icons is unclear.
* **design_critic-1-8** (lines 116-120): require https-only source links and `textContent` for doc text, or cite the Phase 2 check.
* **design_critic-1-9** (lines 46, 120, 293): the detail photo loads a full image per tap. P3-R4 evidence (step 12) does not measure network or decode cost. Use a request-count assertion.
* **design_critic-1-10** (lines 144-145): `.hud-menu-kbd` is hidden under `pointer: coarse`, so hybrid devices lose the hint. Key matching is by position, but the label shows a letter.
* **design_critic-1-11** (lines 90, 146): B while the menu is open, and a second B while `open()` is pending, are unspecified. The `gen` counter makes the newer call win, so a toggle-close never happens.
* **design_critic-1-12** (lines 39-50): rejected options in P3-D5, D6 and D9 have no trade-off. D9 overrides the parent on preference only. No risk row for the Caderneta `load()` refactor.
* **design_critic-1-13** (lines 11, 116-125, 212-237): `ui.` names both the doc object and `ui.js` rows. Rename one, for example `doc.ui`.
* **design_critic-1-14** (lines 151, 283): the +1 000 B budget names `hud.js` and `main.js` only. `hud-core.js` and `hud.css` are also edited. (Also implementation_readiness-1-15: raw or gzip is not stated.)
* **implementation_readiness-1-9** (lines 98-125): the `words` ring order, `byCat` entry shape, date locale mapping, `ui.level` rule and the stamps detail fields are unspecified. Sights are undefined until Phase 4.
* **implementation_readiness-1-10** (lines 87, 125, 273): "disabled and absent" contradicts itself. The case "learn present, no `openBook`" has no line. Step 7 has no concrete assertions.
* **implementation_readiness-1-11** (line 278): `debug.play3.draw` reads `dressing?.state.draw`. With `play3=mochila` alone it is always zero, so step 12 is vacuous.
* **implementation_readiness-1-12** (lines 248-257, 307-309): the Files table omits the parent spec, `hud-one-v1.md` Keys rows, `assets/mochila/`, the evidence JSON, and walk screenshots. The `mochila.css` loading method, the `.hud-menu-kbd` CSS and the layout-class attribute are not named.
* **implementation_readiness-1-13** (lines 147-149): the `KEYS_HUD` fixtures for C and H belong to Phases 7 and 9. Confirm this is intended.
* **implementation_readiness-1-14** (lines 165, 205-208): the VP8X canvas-size check gives no byte offsets or library. Do not add a dependency.
* **implementation_readiness-1-15** (line 283): see design_critic-1-14.
* **codebase_details-1-11** (line 78): `learn` also needs `LEARN` (`main.js:135`) and loads in the street-missions chunk. Say so.
* **codebase_details-1-12** (lines 116, 120): name the credit field `image_credit` (`author`, `license`, `source_url`). Confirm `name_en` exists.
* **codebase_details-1-13** (lines 90, 144, 151): say whether the Mochila owns a `menu.note`. Say that the debug getter returns null on failure.
* **codebase_details-1-14** (line 208): `check-play3.mjs` is per-doc. The icon rule needs filesystem reads and an orphan scan. `--strict` already exists, so P3-D9 means "used in Phase 11".
* **codebase_details-1-15** (line 43): `loadFestasDoc` logs "festas: no data", so a Mochila failure reads as a festas failure. Note it or add a `label`.
* **codebase_details-1-16** (lines 3, 11-13): "main `90ae44e`" is unconfirmed. "Changes no source file" should read "this spec file".
* **codebase_details-1-17** (lines 237, 256): `scripts/mochila.test.mjs` is "edit" but exists only after Phase 2 lands (marked `new` there). State the dependency.

## Verified correct (codebase_details)

`hud.menu.add` options, `hud.open/close/onSheet/openId`, `mountTool`; `installCaderneta` returns `{ open, model, dispose }`; menu orders 10 and 20; `loadFestasDoc` gate; `PLAY3_PARTS` and `PLAY3_MORE`; `let learn` at `main.js:899`; `landmarks.json` has 30 rows with `image` and `image_credit`; seeds match; 34-icon count adds up; reused `ui.js` rows exist and the 12 new keys are absent.

## Coverage notes

design_critic did not read the parent spec or `hud-one-v1.md`. implementation_readiness did not read `hud.css`, `festas.js` or the parent spec. codebase_details read `hud-one-v1.md` by grep only and did not read `hud.css`, `caderneta.css`, `festas.js` or the parent spec in depth.
