# Resolution of EGM round 2: Phase 3 spec (Mochila sheet, key B, Caderneta `buildModel`)

Target: `docs/specs/play-mobile-v3-phase-3.md`, now Rev. 3. Findings: `docs/egm-review/play-mobile-v3-phase-3-round2.md`. Earlier: `docs/egm-review/play-mobile-v3-phase-3-round1-resolution.md`. Resolved 2026-11-30 on `spec/play-v3`. Only docs changed. Every finding was checked against the code on main `90ae44e` first. Phase 2 Rev. 3 was edited in the same pass so the two specs agree (see its resolution file).

Result: 1 Blocker FIXED. 10 Majors FIXED (one partly contested: the SVG row). 15 Nits addressed: 12 FIXED, 2 no action (accepted dependency, style note), 1 FIXED with a recorded trade-off. 2 findings were already settled and are not counted. Duplicates share one answer.

## Blocker

| Id | Result | Answer and evidence |
|---|---|---|
| design_critic-2-1 (= codebase_details-2-1), slot grid | FIXED | The reviewers were right. Computed from the real CSS: sheet width is `--panel-w` (`hud.css:15` `min(340px, 40vw)`, `:21` 288 px on `phone-l`, `:266-274`) and on `phone-p` the viewport minus 24 px (`:243-247`); border 1 px (`:215-224`), `box-sizing: border-box` (`style.css:36`), body padding 16 px (`:240`). Grid width W = sheet − 34: 332, 254, 294, 306 px at 390, 844, 820, 1440. The grid is `repeat(auto-fill, minmax(64px, 1fr))`, gap 8, so columns = `floor((W+8)/72)`: **4, 3, 4, 4**, slot widths 77.0, 79.3, 67.5, 70.5 px. Captioned grids (books, badges) use `minmax(88px, 1fr)`: **3, 2, 3, 3** columns, 105.3, 123.0, 92.7, 96.7 px. A 15 px scrollbar and a 320 px phone are in the note and still fit. `mochila.css` does not override `--panel-w` (it also moves the HUD slots, `hud.css:277-279`). Gate step 4 asserts these counts and widths. P3-R2 now says `phone-l` is 10 rows of 3. |

## Majors

| Id | Result | Answer and evidence |
|---|---|---|
| design_critic-2-2 (= codebase_details-2-2), `setVisitGuard` | FIXED | `installMochila` calls `setVisitGuard(isVisit)` as its first statement. A Phase 3 source test pins it (exactly one call, first in the body). The behavioural assertion ("`update` writes nothing in a visit") cannot be shown in Phase 3, which writes nothing; it moves to Phase 4's `postal` visit step, the first real writer, and Phases 4, 7 and 9 repeat the call in their installers. Phase 2 P2-D9 and pointer 10 say the same. `glossaryPt` and `normPt` are Phase 5 (this phase builds neither, P3-D7); the Prerequisites row and pointer 11 say so. |
| design_critic-2-3, replaced icon never reaches returning users | FIXED | Verified: `vercel.json:35-36` is `immutable`, `public/sw.js` is cache-first and `cache.match(request)` has no `ignoreSearch`, so the key includes the query. Chose `?v=<doc.icon_v>` (`icon_v` is new in `data/mochila.json`, rule M1). Versioned file names need a name table and renames; a `sw.js` `VERSION` bump drops the whole cache. `sw.js` and `vercel.json` do not change. The owner step says to raise `icon_v` with every replacement. Gate step 11 uses a regex for the URL (a glob does not match a query) and asserts the `?v=`. New risk P3-R10. |
| design_critic-2-4 (REOPENED vs X-10), SVG rejection | FIXED, partly contested | Conceded: "does not fit the budget" used a self-set cap. The verdict now rests on three other reasons: the owner asked for images, the look (one-path single-colour icons cannot draw a patterned tile or a layered glass), and the real cost (inline SVG is JS every opener downloads and cannot change without a code release). Contested: there is no link to attach. The attribution is the owner's own chat sentence, quoted exactly in P3-D9: "also u can use just for images te codex". |
| design_critic-2-5, disabled Caderneta reason | FIXED | New Line `ui.no_caderneta` in `data/mochila.json` (pt, en, ru; Phase 2 now has 12 `ui` keys, rule M3). `ui.open_caderneta` stays the label and `aria-label`. The 7-row `ui.js` test is unchanged (it counts `ui.js` rows, not data Lines). The disabled case has no gate state (the handle cannot be nulled from outside); it is a code review item plus the M3 presence check. |
| implementation_readiness-2-1, display-text sources | FIXED | A field map: a find's `word`, `sentence`, `anchor`, `source` come from `festasDoc.sets[].finds[]` (verified on the real file: `anchor` is a landmark id string; `source` is an id in `festasDoc.sources[]`, which has `url`); a set's title is `festasDoc.sets[].title` (a Line). |
| implementation_readiness-2-2, badge key | FIXED | `data-id` is `badge.id`; `icon`, `title`, `hint` come from `doc.badges.find(b => b.id === badge.family)`; the total in "of N" is `doc.badges.length` (10, pinned by M12). |
| implementation_readiness-2-3, Gate 3 counts | FIXED | The arithmetic is in step 3: souvenirs 3 (`pastel`, `martelinho`, `azulejo`; nine named as not held), finds 6 (5 + 1), postcards 2 of 30, badges 0 of 10 (each family named with why), stamps 6 slots by `data-id`: `sao-joao:quiz`, `sao-joao:2025`, `bracara:quiz`, `route:two-thousand-years`, `route:old-town-on-foot`, `shards` (2 + 1 + 2 + 1), 3 held. Verified against `festas.json` (two festive sets), `quest.json` routes, `landmarks.json` (30; `se-braga`, `arco-porta-nova` exist), `MISSIONS` (4). |
| implementation_readiness-2-4, books | FIXED | A "Books" table: book, `aria-disabled` when, press does, reason. Verified that `hud.open` closes the open sheet (`hud.js:404-420`), so no handler calls `hud.close`. Call forms: `caderneta.open()` and `getLearn().openBook()`. Disabled formulas: Caderneta `!model.books[0].avail`; Guia `!(model.books[1].avail && canBook())`; Mapa never, absent in map mode. |
| implementation_readiness-2-5 (REOPENED vs 1-4), imports | FIXED | The complete import list of `mochila.js` is in Contracts (`t, language, locale` from `i18n.js`; `onVoices, pickVoice, speak` from `speech.js`; `mochilaModel`; `store, setVisitGuard`; `GLYPHS, glyphFor, BAG_SVG`; the CSS), the modules it must not import, and the voice subscription. Checked: `locale` is exported by `i18n.js:15`. |
| implementation_readiness-2-6, runtime edge cases | FIXED | One rule each under `open()`: `dispose()` while pending sets `disposed` and `open()` re-checks it; `open()` on an open sheet rebuilds the body and reopens through `hud.open`; a late voice shows on the next press; a held postcard cannot lack a date (cleaning drops it), and the line is left out if it did; scroll is `scrollIntoView({ block: 'start' })` on `[data-sec]`. |

## Byte ceiling (the REOPENED item, both specs)

No more subtraction. Measured with `rolldown` 1.2.11 + `gzip -9`: Phase 2 stand-in core + store **2 576 B** (rules **847 B**, kept out of this chunk by Phase 2 P2-D11), `mochila-icons.js` as drafted **466 B**, the built `caderneta` chunk of main **3 468 B** (nearest comparable sheet), `caderneta.css` 929 B. The sum for this chunk is about 6 510 B, above the parent's 6 000 B. Phase 3 therefore has a measure-first rule: the builder writes a stub of the sheet (slot builder, one detail builder, the section loop), builds the real chunk, extrapolates, records `X` = (core + store + sheet + icons) × 1.3 before the full build, never above **8 463 B** (6 510 × 1.3). Cut list, in order: three glyphs not six, drop the corner count, text-only postcard detail, drop `finds[].icon` from the model. Over `X` after the cuts: stop and report. The 3 800 B allocation (an itemised guess) is deleted. The parent limit is flagged in pointer 9 and risk P3-R12.

## Nits

| Id | Result | Answer |
|---|---|---|
| design_critic-2-7, `busy` stall | FIXED | The await is raced against a 4 000 ms timer that yields null (the "Caderneta did not load" case); risk P3-R11. Not gated (needs a hung fetch). |
| design_critic-2-8 (= implementation_readiness-2-7, codebase_details-2-3; REOPENED vs 1-8), line drift | FIXED | Rechecked every line number on `90ae44e`: `SJ_FINDS` is `:1628` (was `:1636`); `gateUrl` joins at `:491`; `runFestas` goto `:1687`, waitPage `:1688`, state list `:1689-1697`. The table is anchored by symbol and says line numbers are hints. The `gatePlay3Off` edit and the `play3=dress` second pass now have code-level statements (`play3Open(…, extra, 'play3-off')`, `.hud-menu-btn`, `KeyB`, `hud.openId`). `runPlay3` runs `play3-off` at `phone-p` and `desktop` in `en` only, and the spec says so. |
| design_critic-2-9 | FIXED | Gate 8 measures the whole main entry: `main.js`, `hud.js`, `hud-core.js` and the 7 `ui.js` rows. The `events.js` header is a comment, which the minifier drops. |
| design_critic-2-10 | FIXED, accepted | DPR assumption stated (sharp at 2, slightly soft at 3). Raising the source to 120 px costs about 56 % more bytes against the 110 000 B cap, so it stays 96 px. |
| design_critic-2-11 | FIXED | A link on the photo license to `image_credit.source_url` when it is `https:`. |
| design_critic-2-12 | FIXED | Verified: `learn.js:429` `addExtra` can dispose learn while `main.js` keeps the object. `openBook` becomes `() => !disposed && (openBook(), true)` (`learn.js:95` has `disposed`); `false` makes the Guia press show `ui.no_learn`. P3-D11, the learn-state table, pointer 7. |
| design_critic-2-13 | FIXED | Two sentences of motivation at the start of the Overview. |
| design_critic-2 (unnumbered): second press, 44 px, `kbd` query | FIXED | A second press clears the detail; links and buttons in a detail are 44 px high; the `kbd` query rule is confirmed narrower on purpose (`hud.js:140-141` and `hud.css` use `pointer` or `any-pointer: coarse` for sizes and tap targets; the hint asks whether a letter key can be pressed). |
| implementation_readiness-2-8 | FIXED | The Gates 6 and 7 cross-reference is explained; the `gatePlay3Off` code edit is point 8 of the check-hud table (see above). |
| implementation_readiness-2-9 | NO ACTION | Accepted dependency: Phase 3 cannot be verified from this file alone. The Prerequisites table names every Phase 2 item and the check command. |
| implementation_readiness-2-10 | NO ACTION | The reviewer found the Shell table consistent. Style note only. |
| implementation_readiness-2-11 | FIXED | The fallback is named: three glyphs instead of six, first on the cut list; the `GLYPHS` paragraph says so. |
| codebase_details-2-5 | FIXED | The Markup section declares `button.mo-learn`, `p.mo-nolearn`, `.mo-word`, `.mo-photo`, `p.mo-visit`, and `.mo-ring` (Phase 5, absent). Step 7 asserts them. |
| codebase_details-2-6 | FIXED | `mochila-nodoc` pass B repeats `page.clock.setFixedTime` (`runFestas :1678`) and the `pageerror` listener (`:1674`); the init-script seed already covers every page of the context (`:1666`). |

Settled and not counted: `design_critic-2-6` and `codebase_details-2-4` (`ui.no_learn` shown on `/play` in map mode; repeats the CONTESTED `design_critic-1-4`).

## Scope cut or kept

- Kept out of this phase: any `--panel-w` override; a `sw.js` or `vercel.json` change; Amigos; word rings.
- Added (own decisions): `icon_v`; `ui.no_caderneta`; the guarded `openBook` return value (a boolean); the 4 000 ms timer in `open()`.
- Words changed in docs only. No source file changed.

## Open after round 2

- The `mochila` chunk ceiling rests on a comparable (the Caderneta chunk) and a stand-in, not on this phase's own code. The measure-first stub is the check.
- The parent limit of 6 000 B is flagged, not changed. The owner restates it or accepts X.
- The disabled-Caderneta reason has no gate state; it is covered by review and M3.
