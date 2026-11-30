# Goldfish Review Report — round 2

**Target:** `docs/specs/hud-one-v1.md` (Rev. 2, lines 1-951)
**Mode:** REVIEW. **Date:** 2026-11-30.
**Settled list:** `hud-one-v1-round1-resolution.md`. It has no contested items, only two contested sub-claims (`migrateSave` keeps unknown keys, and the "Гид (G)" titles). No finding repeats either one, so no finding is settled. A finding that repeats a round-1 FIXED item is marked **REOPENED**: that fix failed or is not complete.

## Reviewer Status

| Reviewer | Persona | Standard | Status |
| --- | --- | --- | --- |
| `design_critic` | `agents/design_critic.md` | `feature-spec-standard.md` | completed |
| `structural` | `agents/structural.md` | `feature-spec-standard.md` | completed |
| `implementation_readiness` | `agents/implementation_readiness.md` | `implementation-readiness-standard.md` | completed |
| `codebase_details` | `agents/codebase_details.md` | none (about 150 references checked) | completed |

## Counts

| Severity | Count | Reopened round-1 fixes among them |
| --- | --- | --- |
| 🔴 Blocker | 1 | 1 |
| 🟡 Major | 24 | 11 |
| 🟢 Nit | 26 | 3 |

When two or more reviewers raised the same point, it is merged into one finding under one id, and the other lenses are listed as "Also".

---

## 🔴 Blockers

### design_critic-2-1 — The automatic `showOnMap` closes the guide after every place answer
*   **Lines:** 397-398, 432-437, 642 (R1), 759-761.
*   **Reopens:** design_critic-1-7 (map exclusion rule). The fix is not complete. It causes this fault.
*   **Discrepancy:** `ask()` calls `showOnMap()` by itself for the first action (`guide.js:373-374`). `showOnMap` calls `select(i)` (`guide.js:275`). Under the new rule, `select` calls `hud.close(hud.openId)` in map mode. So the guide sheet closes when the answer appears. The Phase 0 stub returns `fly_to se-braga`, so `map-guide` hits this on its first question. The gate line "opening the place card again closes the guide" (760-761) turns the fault into a rule.
*   **Rationale & Recommendation:** The main map-guide journey breaks. Say what an answer does in map mode under `hud`. Either `select` skips `hud.close` when the guide opened it, or the automatic `showOnMap` is dropped under `hud`. Add a gate assert: the guide sheet is still open after the stub answer.

---

## 🟡 Majors

### design_critic-2-2 — In walk, the guide still runs map code and sends map context
*   **Lines:** 191-199 (CUJ 2), 397-398.
*   **Also:** implementation_readiness (N3).
*   **Reopens:** implementation_readiness-1-5 (guide under walk), in part.
*   **Discrepancy:** The spec hides only the "Show on map" buttons in walk. The automatic `showOnMap` (`guide.js:374`) still calls `select(i)` (`main.js:1091-1107`): `cancelModeLoad`, `ui.callout.show`, `frameActive`, `setHash` all run during a walk. On narrow screens it closes the guide (`guide.js:277`). `context()` sends `rig.controls.target` and `getActive()` (`guide.js:230-235`), not the walker's position. The chips also come from `getActive()` (`guide.js:211-215`). Buttons drawn in map mode stay in the guide log and are still clickable after a switch to walk.
*   **Rationale & Recommendation:** Answers are about the wrong place, and the map state changes under the walk. Under `hud` with `getMode() === 'walk'`, guard `showOnMap` itself. Then either send the walker's position (an exception to the non-goal at 125, 371-373) or record the stale context as a Risk.

### design_critic-2-3 — The calendar sheet has no `onClose`, so the second tool tap does nothing
*   **Lines:** 414-417, 421.
*   **Discrepancy:** `hud.open('calendar', body, { height: 'peek', title })` has no `onClose`. `calendar.js` keeps its own `open` flag (`calendar.js:228` toggles on it; `:220` returns early when `!open`). A close by ×, Esc, the one-sheet rule (`hud.js:407`) or `setMode` (`hud.js:582`) leaves `open === true` and `aria-expanded="true"`.
*   **Rationale & Recommendation:** The user must tap twice to reopen. Pass an `onClose` that sets `open = false`, updates `aria-expanded` and clears `opener`, as the guide does. Gate it: close by ×, then one tap reopens.

### design_critic-2-4 — "A default visitor sees no change" is false for Phases 4 and 8
*   **Lines:** 39-41, 136-137, 404-410, 422, 634-636, 916-917.
*   **Discrepancy:** Phase 4 moves the calendar list and card into a lazy `calendar-ui.js` chunk for every visitor, with a new failure mode ("nothing opens, one warning"). Phase 8 edits legacy `src/style.css` (`.tool` ≥ 44 px on touch, the "Walk there" clip) with no `html[data-hud]` scope.
*   **Rationale & Recommendation:** Both changes reach users without `?hud=2`, and the rollback story depends on that claim. Scope the Phase 8 rules to `html[data-hud]` and keep the legacy calendar path eager, or rewrite the claims. Add a risk row for the legacy lazy load, gated by `check-calendar-ui.mjs` without `hud=2`.

### design_critic-2-5 — `keyClashes` sees only the actions live at that moment
*   **Lines:** 297-303, 739-740.
*   **Discrepancy:** `keyClashes` reads the live `actions` map. Actions are set and cleared by distance (`hud.js:272-284`), and `setMode` empties the map (`hud.js:585`). A festa token and a Look target are rarely live together, so a real clash passes.
*   **Rationale & Recommendation:** The guard misses the case it exists for. Keep a seen-set of every `kbd` owner since load, or make the static Keys table in `hud-core.test.mjs` the guard and call the run-time list a smoke check.

### design_critic-2-6 — Festas words can show in the phrase book with no review mark
*   **Lines:** 444-468, 493-516; Non-Goals 127-128.
*   **Also:** implementation_readiness (M7).
*   **Discrepancy:** Fed festas lines have `reviewed: false` (`data/festas.json:31`, `:78`). The learn footer depends only on learn's own `gate.mark` (`learn.js:118`). Once learn text passes review, unreviewed festas words show with no footer and no menu note.
*   **Rationale & Recommendation:** This breaks the pt-PT review rule the spec keeps (learn-v1). Show the footer when `gate.mark` is true or any shown fed line has `reviewed !== true`, or carry the festas `mark` into learn. Add a `learn.test.mjs` case.

### design_critic-2-7 — A found word that matches a glossary line never reaches the phrase book
*   **Lines:** 455-456, 846-847.
*   **Relates to:** implementation_readiness-1-1 (the "dedupe by `pt`" part of its fix).
*   **Discrepancy:** "A fed word whose `pt` equals a learn glossary or phrase line is skipped." "o museu" is both a festas find (`data/festas.json:90`) and a glossary line (`data/learn.json:124`). A player who finds it but never Looks at the museum gets no card.
*   **Rationale & Recommendation:** This is F7 again for that word. On a `pt` match, call `store.add(<existing g:/p: key>, today())` instead of skipping. Update the `syncWords` test.

### design_critic-2-8 — Calendar ids repeat across years; `openAt` and `hasDate` have no single target
*   **Lines:** 474-479, 480-488; Phase 5 gate.
*   **Also:** codebase_details (3).
*   **Reopens:** implementation_readiness-1-11 (content joins), in part.
*   **Discrepancy:** `semana-santa`, `sao-joao` and `braga-romana` each have one entry per year (`data/calendar.json:6-7, 42-43, 78-79, 114, 150, 182-183, 218-219`). `loadCalendar` (`calendar.js:22-50`) returns all of them; the list keys by id and year (`calendar.js:139-140`). `openAt(id)` does not say which year. The gate "opens sheet `calendar` at Braga Romana" does not either.
*   **Rationale & Recommendation:** Define the pick: the entry `listAt(now())` shows, else the next upcoming, else the latest. Say whether "Stamp book · n/total" is per year.

### structural-2-2 — The `chipFor` contract renders garbled
*   **Lines:** 294.
*   **Discrepancy:** The inline code holds a template literal with `` \` ``. CommonMark does not honour backslash escapes in code spans, so the span closes early and part of the contract falls out of code.
*   **Rationale & Recommendation:** This is the exact F2 contract. Use double-backtick delimiters or a ```` ```js ```` block.

### structural-2-3 — Only some phases name their report rows
*   **Lines:** 676-677 against 762, 800, 819, 908.
*   **Related:** implementation_readiness-2-1.
*   **Discrepancy:** Gate 4 says "the fault rows the phase names must reach zero". Only Phases 2, 3, 4 and 7 have a "Report rows to zero:" line. Phases 1, 5, 6 and 8 have none, though Phase 5 claims F7, F6 and F8 and Phase 6 claims F12.
*   **Rationale & Recommendation:** An implementer cannot tell "no rows" from an omission. Give every phase the line, with "none (gate states only)" where it applies.

### implementation_readiness-2-1 — The "report rows reach zero" gate cannot be enforced
*   **Lines:** 674-681, 762, 800-801, 819-820, 908, 923-925.
*   **Reopens:** implementation_readiness-1-17 (phase gates).
*   **Discrepancy:** `--report` always exits 0 and only writes JSON (`check-hud.mjs:273-279`). Nothing compares rows to zero. `guide`, `map-guide`, `calendar` and `map-calendar` are both report states (Phase 0) and gate states (Phases 2, 4). `gateUrl` (`:297-304`) has no preset. So "the six report states join GATE_STATES with the all preset" (Phase 8) gives one name two flag sets.
*   **Rationale & Recommendation:** Say how zero is asserted (for example `--expect-zero <state>` that exits 1) and which columns count (small, over, tiny, off, outside). Give the all-preset states their own names (for example `guide-all`) or a per-state preset in `gateUrl`.

### implementation_readiness-2-2 — The phone-l budget profile needs `frame-budget.mjs`, which no phase lists
*   **Lines:** 565-567, 710, 918-922.
*   **Also:** codebase_details (11).
*   **Reopens:** design_critic-1-8 and implementation_readiness-1-20 (phone-l baseline and record).
*   **Discrepancy:** `probeRun` reads `walk[profile].quality` (`check-walk.mjs:471`) and picks a context only for `phone` or desktop (`:484`). `judge` FAILs "budget not set" with no limits (`frame-budget.mjs:84-87`), so a report-only phone-l run FAILs. `computeLimits` loops only over `['desktop','phone']` (`frame-budget.mjs:112`). The probe loop is `check-walk.mjs:641`, not `:654` (`:654` is the record print loop; `:680` also needs the profile).
*   **Rationale & Recommendation:** Add `frame-budget.mjs` and its test to Phases 0 and 8. Define the info-only verdict when there are no limits, and the Pixel 7 landscape context (915×412). Cite `:641`, `:654`, `:680`.

### implementation_readiness-2-3 — No owner for the menu group titles and the "+n" string
*   **Lines:** 254-260, 266, 311-313, 333, 941-942, 948.
*   **Also:** design_critic (5).
*   **Reopens:** codebase_details-1-5 (engine rule), in part.
*   **Discrepancy:** `openMenu` must draw "Играть", "Город", "Настройки". `renderObjective` would call `t('Ещё целей: {n}')`. The engine rule says no string goes into `hud.js`, and the shell table only says callers pass their group.
*   **Rationale & Recommendation:** The rule and the plan contradict each other. Either pass titles in (`createHud({ menuGroups: { play: t('Играть'), … } })`, and the "+n" text from the caller), or accept `t()` keys in `hud.js` (as `t('Для левши')` does today) and amend the rule.

### implementation_readiness-2-4 — "The search open path" is undefined
*   **Lines:** 436-437, 748-749.
*   **Reopens:** design_critic-1-7 (map exclusion rule), in part.
*   **Discrepancy:** `createSearch` (`main.js:914-932`) has no open hook. The only nearby `onOpen` belongs to the panorama (`:946`). `src/search.js` is in no file list.
*   **Rationale & Recommendation:** Name the change (for example an `onOpen` option in `createSearch` that calls `hud.close(hud.openId)` in map mode) and add `src/search.js` to Phase 2. Or drop search from the rule.

### implementation_readiness-2-5 — Phase 3 breaks an existing check-hud assertion
*   **Lines:** 668, 790-791, 795-799.
*   **Discrepancy:** `check-hud.mjs:1086-1089` asserts "the 'not reviewed' pill sits in tr" for `learn`. D7 removes the pill under `hud`, so regression gate 2 fails.
*   **Rationale & Recommendation:** In Phase 3, replace that assertion with the `.hud-menu-note` and learn-mission suffix checks. Check whether `check-learn.mjs:249-250` runs with `hud=2`.

### implementation_readiness-2-6 — The `syncWords` unit tests cannot run where the plan puts them
*   **Lines:** 451-456, 844-847.
*   **Discrepancy:** `scripts/learn.test.mjs` imports only `learn-core.js` and `speech.js` (`:8-12`). `syncWords` is planned inside `createLearn` in `learn.js`, which is async, fetches `data/learn.json` (`learn.js:65-73`) and builds DOM.
*   **Rationale & Recommendation:** Put the pure part (for example `feedWords({ known, fed, store, lines, today, glossaryPts })`) in `learn-core.js`, export it, and add `learn-core.js` to Phase 5. Keep `syncWords` a thin wrapper.

### implementation_readiness-2-7 — The "+n" mark goes stale and has no removal step
*   **Lines:** 329-338, 897-901.
*   **Reopens:** design_critic-1-6 (objective "more" mark), in part.
*   **Discrepancy:** `renderObjective` returns early when the item and its text do not change (`hud.js:294`). If a set or daily item comes or goes while the mission stays picked, n changes but nothing redraws. The mission chip is the feature's own `el` (`street-missions.js:319`, `:461`). The spec does not say if the span goes in `tc` or in `it.el`, or that it is removed on redraw (`hud.js:296-303`).
*   **Rationale & Recommendation:** Add n to the early-return key. Append the span to `tc` after the item, and remove it at the top of `renderObjective`. Add a check-hud step: mission running, a set item appears, the mark updates.

### implementation_readiness-2-8 — Where the Caderneta "Dates" and "Phrase book" buttons go is not decided
*   **Lines:** 474-479, 835, 851-852.
*   **Discrepancy:** Set rows are `<button class="cad-row">` (`caderneta.js:103-120`), so a button cannot go inside. The gate "the bracara row 'Dates' opens sheet calendar" needs a selector.
*   **Rationale & Recommendation:** Name the element, class and position (for example `button.cad-btn.cad-dates[data-calendar]` at the top of `.cad-detail`). Do the same for "Phrase book".

### implementation_readiness-2-9 — `hasDate` can show a dead "Dates" button
*   **Lines:** 474-479.
*   **Also:** design_critic (13).
*   **Reopens:** implementation_readiness-1-11 (content joins), in part.
*   **Discrepancy:** `hasDate` resolves from `calendarLoad`. `cal` exists only after `deferLayers` builds life and seasons, and only when both exist (`main.js:2407-2408`). Before that, `cal?.openAt` does nothing.
*   **Rationale & Recommendation:** Make `hasDate` also require a mounted calendar (a `calReady` promise), or queue `openAt` until mount.

### implementation_readiness-2-10 — The calendar → Caderneta count has open edge cases and no signature
*   **Lines:** 480-489.
*   **Reopens:** implementation_readiness-1-11 (content joins), in part.
*   **Discrepancy:** `semana-santa` is a quiet set with a `calendar_id` (`data/festas.json:112`). The rule gives 0/0, so the card shows "Stamp book · 0/0". `count` needs the doc, which loads async (`docLoad`). `c?.count(id) ?? null` does not turn a Promise into null.
*   **Rationale & Recommendation:** Return null when total is 0. Declare `count` and `openFor` as `async`, and say how the card awaits them.

### implementation_readiness-2-11 — Phase 2 does not update how the `guide` state opens the guide
*   **Lines:** 694-696, 752-753.
*   **Discrepancy:** Phase 0's `guide` state opens "through today's floating button". Phase 2 removes that button under `hud` and reuses the state.
*   **Rationale & Recommendation:** In Phase 2, change `enter()` for `guide` to "⋯ › Ask the guide". Say how `map-guide` reaches the map Menu Guide tool on each size.

### implementation_readiness-2-12 — The `check-calendar-ui.mjs` plan under `hud=2` has no assertions
*   **Lines:** 812-813.
*   **Discrepancy:** "Run its states with and without hud=2" gives nothing to assert for `hud`. The script selects legacy panel nodes (for example `check-calendar-ui.mjs:205`). Under `hud` the panel head and close button are not built.
*   **Rationale & Recommendation:** List the `hud=2` assertions: sheet id `calendar`, no `.calendar-close`, Esc closes through the shell, "Go there" only in map, the footer class.

### codebase_details-2-1 — The phrase book shows "Level 1", not "Box 1"
*   **Lines:** 216-217 (CUJ 4), 463, 849-850 (Phase 5 gate).
*   **Reopens:** implementation_readiness-1-1. Its resolution says "shown as 'Box 1' (`learn.js:196`)". That claim is wrong.
*   **Discrepancy:** `learn.js:196` renders `` `${U('box')} ${it.box + 1}` ``. `data/learn.json:15` defines `box` as en "Level", pt "Nível", ru "Уровень".
*   **Rationale & Recommendation:** A gate written from the spec fails in all three languages. Write "Level 1", or have the gate read `U('box')`.

### codebase_details-2-2 — The social M listener matches `e.key`, not `e.code`; Keys table lines drift
*   **Lines:** 88-89, 357-361, 364-367.
*   **Also:** design_critic (10), implementation_readiness (N4).
*   **Reopens:** codebase_details-1-3 (Keys table with every listener), in part.
*   **Discrepancy:** The table header says "Key (`e.code`)" and lists KeyM at `social.js:1571`. `social.js:1572` matches `e.key === 'm' || e.key === 'M'`. On a ru layout KeyM gives "ь" and the mic does not toggle. `:1571` is the `getWalk()?.active` guard. Enter is at `:1579`, Escape at `:1576`.
*   **Rationale & Recommendation:** A check built from the table models this listener wrongly. Mark the row as `e.key`, or add "move social M to `e.code === 'KeyM'`" to Phase 1. Fix the line numbers.

### codebase_details-2-3 — The engine rule misstates what the forks receive
*   **Lines:** 254-260, 652 (R11).
*   **Also:** design_critic (5).
*   **Reopens:** codebase_details-1-5 (engine rule), in part.
*   **Discrepancy:** The spec says only `hud.js`, `hud-core.js` and `hud.css` are engine files, and that Braga knowledge is safe in features, `main.js` and the checks. `play-mobile-v1.md:77` (§1.3) says `sync-engine.sh` copies all of `src/` and `scripts/` except `check-walk.mjs`. So `main.js`, `guide.js`, `festas.js`, `calendar-ui.js` and `check-hud.mjs` (with the Braga key table) reach Porto and Guimarães. No gate or risk covers Guimarães under `?hud=2`.
*   **Rationale & Recommendation:** The rule may hold as a choice, but R11's mitigation rests on a wrong premise. Restate it as "no Braga data in the three shell files; other synced files carry city data through config". Add a Guimarães `?hud=2` smoke state, or a Non-Goal with a reason.

---

## 🟢 Nits

| Id | Lines | Discrepancy | Recommendation |
| --- | --- | --- | --- |
| design_critic-2-9 | 316-318 | `max-height: calc(var(--vvh, 100dvh) - top - 8px)` is not valid CSS; `top` is set inline from JS (`hud.js:505-507`). | Set `max-height` (or a custom property) in JS next to `top`. |
| design_critic-2-10 | 380-381, 389 | `hud.open(..., { focus: !coarse })` focuses the first focusable node (`hud.js:432-433`), now the voice toggle; `setOpen` also focuses `input` (`guide.js:160`). | Pass `focus: false` or `focus: input` (`hud.js:434` accepts an element). |
| design_critic-2-11 | 390, 414, 809-810 | CSS is scoped to `.calendar-sheet`, but `hud.open` gets `.calendar-body` and no step adds the class. | Say which node gets `.calendar-sheet`. |
| design_critic-2-12 | 339-342, 502-507 | Every footer is said to use the shared `t('Текст ещё не проверен носителем языка')`; the learn footer uses `U('not_reviewed')` (`learn.js:118`). Partial repeat of implementation_readiness-1-10 (**REOPENED**, in part). | Say whether learn switches strings or keeps its own. |
| structural-2-1 | 16-22 | "### Change log" sits under the H1 before any H2 and skips a level. Severity lowered from the reviewer's Major: it is cosmetic. | Make it `## Change log`, or move it into the metadata block. |
| structural-2-4 | 680-681 | Gate item 6 ("Phase 8 moves the six report states into GATE_STATES") is a Phase 8 task, not a gate. | Move it to Phase 8 (already at 923-925). |
| structural-2-5 | 739, 754-758 | Bracket numbers ([1], [2], [3], [11]) are not defined; they are the play-mobile-v1 §6.3 check numbers, and look like broken reference links. | Add one sentence with a link, or use the check names. |
| structural-2-6 | 929-932, 934-950 | "Order" comes after all nine phases; "Strings" is not a step but sits under Detailed Implementation. | Move Order before Phase 0; move Strings under Proposed Architecture or link it from Phase 3. |
| structural-2-7 | 139-179 | "Open Questions" holds mostly applied decisions (D1-D11) beside two open questions (Q9, Q10). | Retitle, or split into "Decisions (defaults)" and "Open technical questions". |
| implementation_readiness-2-13 | 414-416 | The calendar walk-menu item has no `label`; `menu.add` takes one (`hud.js:529`). Also: codebase_details (13). | Add `label: t('В городе')`. |
| implementation_readiness-2-14 | 697, 788-789, 814-818 | The walk `calendar` report state records "no entry" until Phase 3, but "In the city" joins the walk menu in Phase 4. | Say Phase 4. |
| implementation_readiness-2-15 | 320 | `<p class="hud-menu-note">` sits in a `role="menu"` popover (`hud.js:133`) with no role. | Give it `role="presentation"` or place it outside the menu role. |
| implementation_readiness-2-16 | 770 | The `menuModel` test "titles only with two or more groups" tests `openMenu`; `menuModel` returns only `[{group, items}]`. | Move the test to check-hud, or add a flag to the model. |
| implementation_readiness-2-17 | 318-325 | `menu.note` has no clear step, and the Caderneta note's timing is not given (`mark` is known after `docLoad`, `caderneta.js:69-70`). | Say learn and festas call `menu.note(key, null)` on dispose; say when caderneta sets its note. |
| implementation_readiness-2-18 | Phase 6 | The `action.set` equality check (`hud.js:274`) does not include `sheet`, so a changed `sheet` never redraws. | Add `sheet` to the check in Phase 6. |
| implementation_readiness-2-19 | 709, 675 | The G1 `outside` column is measured "in walk and game states", but the report list has no game state. | Add a game state or drop "game". |
| codebase_details-2-4 | 352-353 | `street-missions.js:426`, `:429` are listed as walk listeners under `hud`; `:437` attaches them only without `hud`. Also: implementation_readiness (N4). Part of codebase_details-1-3 (**REOPENED**, in part). | Drop them or mark "(legacy, no hud)". |
| codebase_details-2-5 | 363 | Game Escape is at `game.js:928`, not in `:936-952`; `MOVE_CODES` (`:957`) is missing. Part of codebase_details-1-3 (**REOPENED**, in part). | Cite `:928-957` and add the movement codes. |
| codebase_details-2-6 | 433 | `closeOthers` is at `main.js:1301`, not `:1303`. Also: design_critic, implementation_readiness. | Cite `:1301`. |
| codebase_details-2-7 | 237 | `main.js:1272-1283` cited as `goThere`; it is 1272-1281, and 1282-1288 is `beginVisit`. | Cite 1272-1288, or name both. |
| codebase_details-2-8 | 397 | "Show on map" buttons cited at `guide.js:272-277` (that is `showOnMap`); the buttons are at `:284-288`. Also: implementation_readiness (N3). | Cite `:284-288`. |
| codebase_details-2-9 | 781 | Calendar SVG cited at `calendar.js:100`; it is at `:99`. Also: implementation_readiness. | Cite `:99`. |
| codebase_details-2-10 | 339 | `.hud-foot` is "12 px, the style of `.fc-foot`", but `.fc .fc-foot` is 14 px italic (`festas.css:18`). | Pick one. |
| codebase_details-2-11 | 192, 544 | The bundle glob `dist/static/festas-*.js` also matches `festas-store-*.js`, so rows double-count the shared chunk (which holds `festas-store.js` and `festas-core.js`, `play-mobile-v2.md:630`). | Add one sentence on how to sum the rows. |
| codebase_details-2-12 | 714-716 | The `braga-066` fields copy `braga-065` but leave out its `notes` field (`feature_list.json:1344`). | Add `notes` or say it is optional. |
| codebase_details-2-13 | 566 | "The probe loop (`check-walk.mjs:654`)": merged into implementation_readiness-2-2. Listed here for the line fix only. | Cite `:641`. |

---

## Reopened round-1 fixes

| Round-1 id | Round-2 finding(s) | What failed |
| --- | --- | --- |
| design_critic-1-7 | design_critic-2-1 (Blocker), implementation_readiness-2-4 | The map exclusion rule closes the guide on its own answer; the search path is undefined. |
| implementation_readiness-1-1 | codebase_details-2-1; related design_critic-2-7 | "Box 1" is "Level 1"; the `pt` dedupe drops found words. |
| implementation_readiness-1-5 | design_critic-2-2 | The guide in walk still runs `showOnMap` and sends map context. |
| implementation_readiness-1-11 | design_critic-2-8, implementation_readiness-2-9, -2-10 | `openAt` target, `hasDate` readiness, `count` signature and 0/0. |
| implementation_readiness-1-17 | implementation_readiness-2-1 | "Rows reach zero" has no mechanism; the state names clash. |
| design_critic-1-8, implementation_readiness-1-20 | implementation_readiness-2-2 | phone-l needs `frame-budget.mjs`; the probe loop cite is wrong. |
| design_critic-1-6 | implementation_readiness-2-7 | The "+n" mark goes stale. |
| codebase_details-1-3 | codebase_details-2-2, -2-4, -2-5 | The Keys table: M uses `e.key`; listener lines are wrong. |
| codebase_details-1-5 | codebase_details-2-3, implementation_readiness-2-3 | The sync-boundary premise is wrong; shell strings have no owner. |
| implementation_readiness-1-10 | design_critic-2-12 | The learn footer does not use the shared string. |

## Settled

None. No finding repeats a contested sub-claim. `codebase_details` confirmed only the first: `migrateSave` keeps unknown keys. No reviewer raised the guide titles ("Гид (G)") again, so that sub-claim was not checked.
