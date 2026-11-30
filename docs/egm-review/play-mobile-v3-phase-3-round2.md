# Goldfish Review Report: play-mobile-v3 Phase 3, round 2

**Target:** `docs/specs/play-mobile-v3-phase-3.md` (Rev. 2, full file, 465 lines)
**Settled list:** `docs/egm-review/play-mobile-v3-phase-3-round1-resolution.md`
**Clean:** NO (1 unsettled Blocker, 10 unsettled Majors)

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `design_critic` | completed |
| `implementation_readiness` | completed |
| `codebase_details` | completed |

## Counts (after dedup and settled list)

| Severity | Open | Settled | REOPENED (included in Open) |
| --- | --- | --- | --- |
| Blocker | 1 | 0 | 0 |
| Major | 10 | 0 | 1 |
| Nit | 15 | 2 | 1 |

Duplicates: `codebase_details-2-1` = `design_critic-2-1`; `codebase_details-2-2` = `design_critic-2-2`; `design_critic-2-8` = `codebase_details-2-3` (and `implementation_readiness-2-7`).

## Blocker

### design_critic-2-1 (= codebase_details-2-1): slot grid cannot fit the HUD panel - Blocker
* **Reviewer Lens:** `design_critic`, `codebase_details`
* **Affected Scope:** lines 176, 421 (Gate 3 step 4), 444
* **Discrepancy:** The spec needs `.mo-slot` of at least 64 px with 6 columns on `phone-l` and `tablet`, and 8 on `desktop`. Gate step 4 asserts 4, 6, 6, 8 slots in the first row with no overflow. Outside `phone-p` the sheet is a panel of `--panel-w`: `hud.css:15` gives `min(340px, 40vw)` (328 px at 820 wide), `hud.css:21` gives 288 px on `phone-l`, and `hud.css:266-274` applies it. 6 x 64 = 384 px and 8 x 64 = 512 px do not fit.
* **Rationale:** The layout rule and the gate cannot both pass. Derive columns from the real panel width (about 4 at 288 to 340 px) or use `repeat(auto-fill, minmax(64px, 1fr))` and gate on the minimum size. Decide whether `mochila.css` may override `--panel-w`.

## Majors

### design_critic-2-2 (= codebase_details-2-2): `setVisitGuard` never wired - Major
* **Reviewer Lens:** `design_critic`, `codebase_details`
* **Affected Scope:** lines 11-14, 120, 137, 415, 462-464
* **Discrepancy:** Phase 2 (P2-D9, lines 49, 183, 187) says Phase 3 calls `setVisitGuard` once at install and that a Phase 3 gate step asserts `update` writes nothing during `isVisit()`. Phase 3 never mentions it. The `isVisit` option is not wired to the store, and no gate asserts it. The `.update(` source test would not forbid the call.
* **Rationale:** An unmet cross-spec contract leaves the guard open for Phases 4, 7 and 9. Add the call and a gate assertion, or move the duty to Phase 4 and amend Phase 2. A pointer line for `glossaryPt` and `normPt` is also missing.

### design_critic-2-3: replaced icon never reaches returning users - Major
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 257, 329
* **Discrepancy:** The spec says the owner can replace one icon alone. `/assets/` is unhashed, `vercel.json:35-36` sets `immutable`, and `public/sw.js:28` is cache-first. A same-named replaced `assets/mochila/<id>.webp` stays stale. The Risks table has no row for it.
* **Rationale:** Version the file names or use a query string through `assetUrl`, or bump the SW cache per revision. Add a risk row.

### design_critic-2-4: SVG rejection rests on a self-set budget; attribution unlinked - Major (REOPENED vs X-10)
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 69, 259, 288
* **Discrepancy:** "Does not fit the budget" uses the 3 800 B chunk cap that the spec sets itself. The costs differ (JS chunk bytes vs 32 requests). The "owner request in chat" attribution has no link. Round 1 marked X-10 FIXED with the attribution kept.
* **Rationale:** Justify on a real trade-off (look, actual cost) and link the source or drop the attribution. REOPENED: X-10 is recorded FIXED and the same trade-off table and attribution are challenged again.

### design_critic-2-5: disabled Caderneta book explains itself with the invitation - Major
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 64, 161, 193, 366
* **Discrepancy:** `ui.open_caderneta` is both the aria-label and action, and the "reason" shown when the Caderneta failed to load (CUJ 9, null-source rule). The reason invites the failed action.
* **Rationale:** Add a distinct reason string in pt, en and ru, or hide the book. Update the Phase 2 `ui` list and the 7-row `ui.js` test.

### implementation_readiness-2-1: display-text sources for finds and stamp sets not named - Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 157-166, 182-183
* **Discrepancy:** The find detail uses `word.pt` and `sentence.pt` "from `festasDoc`" with no lookup path. Stamp lines use `L(set.title)`, but `model.stamps.sets` entries are `{ set, quiz, years }` with no title. The `anchor` field shape is not stated.
* **Rationale:** The builder must guess the `festas.json` shape. Add a one-line field map.

### implementation_readiness-2-2: badge lookup key contradictory - Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 15-16, 159, 166
* **Discrepancy:** `data-id` is `badge.id` (for example `natal-2026`), the icon comes from `doc.badges.find(b => b.id === badge.family)`, and the contract row lists `badges[{ id, title, hint, icon }]` against model badges `{ id, family, year, have }`. It is unclear whether `title` and `hint` use `family` or `id`, and whether `doc.badges` has 10 rows or more, which drives "of 10".
* **Rationale:** Name the lookup key and the source of the total.

### implementation_readiness-2-3: Gate 3 expected counts not derivable - Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** line 420 (step 3)
* **Discrepancy:** "6 slots, 3 held", "badges 0 of 10", "postcards 2 of 30" need Phase 2 and `festas.json` to verify. (`codebase_details` confirmed the arithmetic holds against the seed.)
* **Rationale:** List the six stamp `data-id`s so the gate checks from this file alone.

### implementation_readiness-2-4: book click handlers and disabled formula not specified - Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 64, 130, 161
* **Discrepancy:** The spec does not say whether a book press calls `hud.close` first or relies on `hud.open` replacing the sheet. Call forms for `caderneta.open` and `learn.openBook` are missing. The final `aria-disabled` per book (`model.books[i].avail` plus the `canBook` override for Guia, Mapa dropped in map mode) is not in one place.
* **Rationale:** Add a three-line table: book, disabled when, action.

### implementation_readiness-2-5: `mochila.js` imports not listed - Major (REOPENED vs implementation_readiness-1-4)
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 32, 104, 120, 174, 178, 190
* **Discrepancy:** The text says "as the Caderneta does" and cites `locale` by line number only. Names for `t`, `language`, `onVoices`, `pickVoice`, `speak`, `mochilaModel`, `store`, `GLYPHS`, `glyphFor`, `BAG_SVG` and their modules are not listed, and the voice refresh is unspecified.
* **Rationale:** Round 1 recorded `implementation_readiness-1-4` FIXED (full option table, imports inside the chunk). This is a repeat at the same scope (the import list), so it stays REOPENED. Add an explicit import list to protect the 3 800 B budget.

### implementation_readiness-2-6: runtime edge cases left to the builder - Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 121-134, 178-185
* **Discrepancy:** Open: `dispose()` while `open()` is pending; behaviour of `open()` on an already open sheet (re-render, kept detail and scroll); a late `voice` for Ouvir; a null `ymd` on a held postcard; the scroll method for `open('postcards')`.
* **Rationale:** Cheap to settle in the spec.

### codebase_details-2-1: see design_critic-2-1 (Blocker above).

## Nits

* **design_critic-2-7** (lines 121-136, P3-D12): `busy` frees only in `finally` after `await caderneta.buildModel()`, which awaits an untimed `loadQuest()` fetch (`caderneta.js:40-42`). A stall leaves B, menu item and button dead. Add a timeout or supersede rule, plus a risk row.
* **design_critic-2-8** (= implementation_readiness-2-7, codebase_details-2-3) (lines 396-402): `SJ_FINDS` is at `check-hud.mjs:1628`, not `:1636`. `runFestas` and `gateUrl` numbers also drift. Anchor by symbol. REOPENED vs `codebase_details-1-8` (FIXED, eight edit points with line numbers): the same table, still wrong.
* **design_critic-2-9** (lines 223, 436): the 7 `ui.js` rows and the `events.js` header land in the main entry and are not in the +1 000 B allocation. Allocate them or say the whole entry is measured.
* **design_critic-2-10** (lines 174, 251): 96 px source at 40 CSS px gives 120 device px on DPR 3. State the DPR assumption or raise to 120 px.
* **design_critic-2-11** (line 185): photo credit omits `source_url`. Add a link under the https rule.
* **design_critic-2-12** (lines 102, 111): a disposed `learn` (via `addExtra`, `learn.js:429`) still has `openBook`, so Guia stays enabled. Guard on a disposed flag.
* **design_critic-2-13** (lines 24-32): Overview gives no problem statement or motivation. Add two sentences.
* **design_critic-2-unnumbered**: second press on the same slot undefined (line 172); links and Ouvir need a 44 px target (compare `caderneta.css:29`); the `kbd` hide rule uses `(hover: none) and (pointer: coarse)` while `hud.css` uses `pointer: coarse` or `any-pointer: coarse`. Confirm intent.
* **implementation_readiness-2-8** (lines 416, 434-435): cross-reference slip (Gates item 6 vs 7). The `gatePlay3Off` edit has no code-level statement. The `play3=dress` second pass is not located in code.
* **implementation_readiness-2-9** (lines 3, 9): the Phase 2 contract cannot be verified from this file alone. Accepted dependency.
* **implementation_readiness-2-10** (lines 213-215): Shell table is consistent. Style note on unused `match` only. No action.
* **implementation_readiness-2-11** (lines 286-288): "builder may redraw if one path" is a taste decision, and the 3 800 B figure is a hard gate. Name the fallback (trim `GLYPHS`).
* **codebase_details-2-5** (lines 172, 424): step 7 uses `.mo-ring` and `.mo-nolearn` but the Markup section declares no DOM for `words`. Declare the classes.
* **codebase_details-2-6** (lines 399, 433): `mochila-nodoc` pass B opens a second page. Say it must repeat the `page.clock.setFixedTime` pin and the `pageerror` listener (`check-hud.mjs:1678`).

## Settled (not counted as open)

* **design_critic-2-6** and **codebase_details-2-4** (Nits): `ui.no_learn` "Open the phrase book at /play" shown on `/play` in map mode or before the first walk. Repeats `design_critic-1-4`, recorded CONTESTED at the same scope. Settled.

## REOPENED flags

* `design_critic-2-4` (Major) vs X-10.
* `implementation_readiness-2-5` (Major) vs `implementation_readiness-1-4`.
* `design_critic-2-8` and duplicates (Nit) vs `codebase_details-1-8`.

## Verified correct by reviewers (no finding)

`learn.js` `:208`, `:272`, `:416`, `:438`; `hud.js` `items`, `kbdSeen`, `onKey`; `main.js` `:169`, `:1637-1638`; `loadFestasDoc` never rejects; `caderneta.js` `L`, `G`, `fill`; 34-id icon arithmetic; `MOCHILA_SEED` counts; `KeyB` free; read-only claims for `quest-progress`, `game-progress`, `store.read()`; `check-play3.mjs` `FILES` map and `--strict`.
