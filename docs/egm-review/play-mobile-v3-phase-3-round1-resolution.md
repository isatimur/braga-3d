# Resolution: play-mobile-v3 Phase 3, EGM round 1

Target: `docs/specs/play-mobile-v3-phase-3.md`, Rev. 1 to **Rev. 2**. Findings: `docs/egm-review/play-mobile-v3-phase-3-round1.md` (2 Blockers, 21 Majors, 23 Nits) plus the second reviewer pass `X-1` to `X-12`. Every finding was checked against the code on main `90ae44e` first.

Totals: 58 ids. **57 FIXED, 1 CONTESTED** (`design_critic-1-4`). Three FIXED rows carry a partial contest (`design_critic-1-10`, `X-3`, `implementation_readiness-1-11`). Duplicates are marked "= id" and share the answer.

## Scope cut (to keep the phase testable and small)

- Word rings, the `due` badge and line, `words()`, `refresh()`, the four ring-title `ui.js` rows: moved to Phase 5 (`learn.summary` does not exist on main).
- Amigos section, `petsDoc`, `COAT_HEX`, cat and dog art and masks, the `Друзья` row: moved to Phase 6. `cat` and `dog` stay in `doc.icons` (Phase 2), so 32 images now, 34 ids.
- `KEYS_HUD` rows C and H: moved to Phases 7 and 9. Phase 3 adds only B.
- `ui.js` rows: 12 down to 7. Icon fallback: nine glyphs down to six one-path glyphs plus `BAG_SVG`.
- `loading="lazy"` on slot icons dropped (it made the image gate untestable).

## Blockers

| Id | Result | Answer and evidence |
|---|---|---|
| implementation_readiness-1-1 (= codebase_details-1-2) | FIXED | `openBook` exists at `learn.js:208` and is used by the menu item (`:272`), but `createLearn` returns `const api = { update, dispose }` (`learn.js:416`); only `debug.learn` has `openBook` (`:438`). `learn.summary` is absent. New P3-D11: add `openBook` to the returned object (one word in `learn.js`). The stand-in always applies today (said in the spec). The no-`openBook` branch is the same predicate as the no-learn branch and is gated in `map-mochila`. |
| codebase_details-1-1 | FIXED | `festasEmit` (`main.js:169`) maps `d.set` to `route`, `d.find` to `stop`, `d.type` to `type`. `mochila_open` now carries the section in `type`. `events.js` header and `events.test.mjs` case named; gate checks `window.__festasEv`. |

## Majors

| Id | Result | Answer and evidence |
|---|---|---|
| design_critic-1-1 | FIXED | P3-D12: `before = hud.openId` read first, re-checked after the one await; `busy` guard. Gate step 8 runs the race in one `page.evaluate`. |
| design_critic-1-2 | FIXED | P3-D2 and the `main.js` block: the install waits for `r?.doc`; the item and the button are added inside `installMochila`. New state `mochila-nodoc`. |
| design_critic-1-3 | FIXED | "Null sources" rule; the `stamps` section is left out when the model has none; `mochila-nodoc` pass B (festas doc 404). Relies on Phase 2 Rev. 2 treating a null `caderneta.festas` as empty (checked in its "Inputs"). |
| design_critic-1-4 | **CONTESTED** | The phrase book opens only in walk mode on `/play` (`learn-book` has `modes: ['walk']`, `learn.js:272`; learn loads at the first walk entry, `main.js:1598`). "Open the phrase book at /play" is therefore true in every state where learn is absent, including `/play` before the first walk. Splitting it needs a new string in Phase 2's data. Added the learn-state table instead; Guia is enabled only in walk mode. |
| design_critic-1-5 | FIXED | Step 9 now follows the Caderneta precedent (`check-hud.mjs:1746`: three raw saves and the festas finds, stamps, quiz projection). `braga-learn-v1` and festas `daily`, `today`, `days` are not compared (the walk may write them). Read-only proof for the Mochila is a source test (no `localStorage`, `setItem`, `.update(`). |
| implementation_readiness-1-2 | FIXED | P3-D4: enabled book has no detail; a disabled book (`aria-disabled`, click handler runs) shows its reason in the books `div.mo-detail` and clears the other details. |
| implementation_readiness-1-3 | FIXED | Dropped `loading="lazy"` for slot icons (all ids load once, at most 32 files and 110 000 B, on open only). Step 11 waits until `.mo img` is gone and counts requests. The landmark photo stays lazy and is one at a time. |
| implementation_readiness-1-4 (= codebase_details-1-3) | FIXED | Full option table. `store` and `mochilaModel` are imported inside the chunk. Mode is `hud.mode`. `glossaryPt`, `words()` and `refresh()` are not built in Phase 3 (P3-D7, moved to Phase 5). |
| implementation_readiness-1-5 | FIXED | Exact `main.js` block given: `Promise.all([loadFestasDoc(mochila.json), festasDocLoad, cadernetaLoad, import('./mochila.js')])`, explicit `r?.doc` test, `.then` and `.catch`; `let mochila, mochilaLoad` next to `festasDocLoad` (`main.js:152`); getter shape. |
| implementation_readiness-1-6 (= codebase_details-1-6) | FIXED | `load()` always returns an object (no `| null`); owns the awaits, `now()`, `ymd`, readers, `store.read()`, `cadernetaModel` call; five fields equal the `render` arguments; `gen` stays in `open()`. Verified read-only (`quest-progress.js:155`, `game-progress.js:30` only read). Clock pinned in the gate (X-11). |
| implementation_readiness-1-7 (= X-5) | FIXED | Shell table rows 1 to 5: `menu.add` destructure and stored item, `kbdSeen` set and delete, `menuItem` `kbd` element, exact `onKey` replacement after `if (!a)`, import line. Menu-open rule: `closeMenu()` then toggle. |
| implementation_readiness-1-8 | FIXED | `glyphFor` fully defined (prefix rules plus a table; unknown ids give `souvenir`); per-section table names the icon-id source for each model field; six one-path glyphs given. |
| codebase_details-1-2 | FIXED | = implementation_readiness-1-1. |
| codebase_details-1-3 | FIXED | = implementation_readiness-1-4. |
| codebase_details-1-4 | FIXED | The claim "style of `hud.js` ICONS" removed. `ICONS` is a 16 px grid (stroke 2, CSS 1.4). Slot glyphs are their own style (24 grid, 1.75). `BAG_SVG` has no stroke attributes; `hud.css:636` and `style.css:260` style it. |
| codebase_details-1-5 | FIXED | Ouvir is `speak(text, voice, 'pt-PT')` (`caderneta.js:144`); `onVoices`/`pickVoice` subscription and `offVoices` in `dispose()`. |
| codebase_details-1-6 | FIXED | = implementation_readiness-1-6. |
| codebase_details-1-7 | FIXED | `.mo .fc-foot` rule in `mochila.css` (14 px). Facts: `festas.css:18` styles only `.fc .fc-foot`; `caderneta.css:51` has `#hud-sheets .fc-foot`. Gate step 10 checks 14 px. |
| codebase_details-1-8 (= X-8) | FIXED | Eight edit points listed in a table with line numbers. `map-mochila` goes to the `#place=se-braga` branch (the step opens the Sé card first), not the `map-caderneta` line. |
| codebase_details-1-9 | FIXED | `kbdSeen.delete(id)` in the remover; CSS `.hud-menu-kbd { margin-left: auto; … }`. |
| codebase_details-1-10 | FIXED | The Prerequisites table says the Phase 2 input `learn` is the summary; Phase 3 names it `learnSummary` and builds it from `learn.summary?.() ?? STAND_IN`. |

## Nits

| Id | Result | Answer |
|---|---|---|
| design_critic-1-6 | FIXED | = implementation_readiness-1-2. |
| design_critic-1-7 | FIXED | Seven sections until Phase 6; "cell" defined (one size and one language); badge rule: a visible title caption, because ten families share five icons; count = families with an earned entry. |
| design_critic-1-8 | FIXED | All doc text by `textContent`; links only when `new URL(url).protocol === 'https:'`; cites Phase 2 rule M2. |
| design_critic-1-9 | FIXED | Step 5 asserts one photo at a time and at most one new `assets/img/*` request per press; step 11 counts icon requests. |
| design_critic-1-10 | FIXED, partly contested | The hint now hides only under `(hover: none) and (pointer: coarse)`, so hybrid devices keep it. Key matching stays by `e.code` (position): the action chips do the same; not changed. |
| design_critic-1-11 | FIXED | B with the menu open: `closeMenu()` then toggle. A second call while pending is ignored (`busy`, P3-D12). |
| design_critic-1-12 | FIXED | Trade-offs added to P3-D5, D6, D9; new P3-D11, D12; risks P3-R8 (the `load()` split) and P3-R9. |
| design_critic-1-13 | FIXED | Notation paragraph: `ui.<k>` is `doc.ui.<k>` of `mochila.json`; `t(…)` is `ui.js`. |
| design_critic-1-14 | FIXED | Budget names `main.js`, `hud.js`, `hud-core.js` (gzip, +1 000 B over the recorded baseline) and the CSS asset (+300 B). |
| implementation_readiness-1-9 | FIXED | Rings deferred; date by `Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' })` of the parsed ymd; `ui.level` moved to Phase 6; stamps detail fields in the section table; sights absent. |
| implementation_readiness-1-10 | FIXED | Learn-state table (two rows, no "disabled and absent"); step 7 has one expected branch (stand-in: enabled button, no ring, no line). |
| implementation_readiness-1-11 | FIXED, partly contested | Confirmed: `debug.play3.draw` reads `dressing?.state.draw` (`main.js:164`) and is zero for `play3=mochila` alone. Step 12 now compares `scene.children.length`. The real draw budget stays in Gates, item 8. |
| implementation_readiness-1-12 | FIXED | Files table adds the parent and `hud-one-v1.md` pointer edits, `assets/mochila/`, the evidence JSON and screenshots, `learn.js`; `mochila.css` loads by `import` in `mochila.js`; `html[data-hud]` is the layout attribute (`hud.js:153`). |
| implementation_readiness-1-13 | FIXED | Phase 3 adds only the B row; C and H move to Phases 7 and 9. |
| implementation_readiness-1-14 | FIXED | The icon rule gives byte offsets for `VP8X` and `VP8L`; no dependency (`fs` only). |
| implementation_readiness-1-15 | FIXED | = design_critic-1-14. |
| codebase_details-1-11 | FIXED | Spec says learn needs `LEARN` (`main.js:135`) and loads with the missions chunk on the first walk entry (`:1598`). |
| codebase_details-1-12 | FIXED | Verified: `landmarks.json` has `name_pt`, `name_ru`, no `name_en`; the `landmarks` of `main.js` hold a localized `name` (`i18n.js:70`) and keep `image` and `image_credit` (`author`, `license`, `source_url`). The spec uses `name`, `image`, `image_credit`. |
| codebase_details-1-13 | FIXED | The Mochila owns no `menu.note`; `debug.play3.mochila` is null when off, before load, with no doc, or on failure. |
| codebase_details-1-14 | FIXED | The icon rule is a separate function with `fs` reads and an orphan scan. `--strict` already exists (`check-play3.mjs:6, 31`); P3-D9 says so. |
| codebase_details-1-15 | FIXED | `loadFestasDoc` logs `festas: no data`; the install adds `console.info('[braga] mochila: no doc')`. |
| codebase_details-1-16 | FIXED | Header: source tree is main `90ae44e` (`git merge-base` confirms it is an ancestor; `main` now sits at `044e8e6`, the specs); "this spec file changes no other file". |
| codebase_details-1-17 | FIXED | New "Prerequisites" block: `mochila.test.mjs` exists after Phase 2; the Files row says "edit (new in Phase 2)". |

## Second reviewer pass

| Id | Result | Answer |
|---|---|---|
| X-1 (Blocker) | FIXED | "Prerequisites" block: a table of each Phase 2 module path, the export it imports, the `data/mochila.json` keys, the model fields, and the check command. Two asks to Phase 2 listed. |
| X-2 (Blocker) | FIXED | Per-section table: model field path, `data-id` rule, icon-id source, held predicate, aria name. Find id to icon id comes from `doc.finds` (Phase 2) built from `data/festas.json`. Sights absent in Phase 3. Badges: five icons for ten families, so a visible title caption. Stamps rule stated. |
| X-3 | FIXED, partly contested | Claim corrected (see the Blockers row). Contested only the "stub": `learn` is a closure variable in `main.js`, so the gate cannot stub it; the no-`openBook` branch is gated in `map-mochila`. Rings deferred to Phase 5; step 7 has one expected branch. |
| X-4 | FIXED | Exact `.then` body given; `debug.play3.mochila` is the handle or null; state `mochila-nodoc` ("doc null: no item, no button"). |
| X-5 | FIXED | Shell table rows 1 to 5; B with the menu open: close the menu first; gate step 8. |
| X-6 | FIXED | = codebase_details-1-1. |
| X-7 | FIXED | The real clock is `festasNow` (`main.js:170`); the sheet needs none. `learn`, `walk`, `visit`, `landmarks` are in `start()` scope before `:1638`. |
| X-8 | FIXED | Eight edit points with line numbers; `MOCHILA_SEED` as a constant with exact keys; `learn=1` is implied by `play3=mochila` (`PLAY3_MORE`, `main.js:130-135`). |
| X-9 | FIXED | Notation paragraph; `{list}`, `{place}` defined; `{level}` removed (`ui.level` uses `{n}`, Phase 6); ymd parse and `assetUrl` for the photo (passed in, not imported). |
| X-10 | FIXED | Trade-off table (32 files, atlas, inline SVG; service worker is cache-first for `/assets/`); attribution kept as "owner request in chat, 2026-11-30"; six glyph paths and `glyphFor`; byte allocation for 3 800 B; WebP check accepts `VP8X` with alpha (byte 20, `0x10`) and `VP8L`. |
| X-11 | FIXED | Read-only verified in code (see implementation_readiness-1-6); equality asserted only after an `open()` with a pinned clock; "saves change between calls" case added to step 9. |
| X-12 | FIXED | Amigos, pets, `COAT_HEX`, cat and dog art moved to Phase 6. |

## Unresolved (for the orchestrator, across specs)

1. **Phase 2 dependencies.** Checked against Phase 2 Rev. 2 (`c223d24`): it treats a null `caderneta.festas` as empty, `stamps.shards` is `caderneta.azulejo.found`, and `doc.icons` is the same 34 ids in the same order (M11). Phase 3 relies on all three; a later Phase 2 change must keep them. Not yet verified: the exact `stamps.sets` value when `festas` is null (the text says "empty"; Phase 3 renders `[]` either way).
2. **Source change in `learn.js`.** One word (`openBook` on the returned object). It reverses the Rev. 1 non-goal; the Phase 5 resolver should know.
3. **Accepted gaps.** Route slots show counts without route titles (titles live in the Caderneta). The `no_learn` line is reused for "learn not loaded yet" (contested above).
