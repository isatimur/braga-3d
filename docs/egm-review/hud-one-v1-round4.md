# Goldfish Review Report — round 4

**Target:** `docs/specs/hud-one-v1.md` (Rev. 4, lines 1–1612, full file)
**Mode:** REVIEW. **Date:** 2026-11-30.
**Settled list:** `hud-one-v1-round{1,2,3}-resolution.md`. The synthesizer applied it after collection. The reviewers did not see it.

## Reviewer Status

| Reviewer | Status | Standard |
| --- | --- | --- |
| `design_critic` (egm-design) | completed | feature-spec-standard.md |
| `structural` (egm-structural) | completed | feature-spec-standard.md |
| `implementation_readiness` (egm-implementation-readiness) | completed | implementation-readiness-standard.md |
| `codebase_details` (egm-codebase-details) | completed | none (code check) |

## Counts (after deduplication)

| Severity | Count | Reopened |
| --- | --- | --- |
| 🔴 Blocker | 1 | 0 |
| 🟡 Major | 10 | 5 |
| 🟢 Nit | 33 | 2 |

**Settled by the resolution logs:** none. No finding repeats a CONTESTED item. No finding repeats a recorded scope cut, Non-Goal or owner default at the same scope. (D14, the Non-Goal on social tag hiding, does not cover the bot-harness gap in design_critic-4-2. That finding is about test setup, not tag hiding.)

**Clean round:** **NO.** There is 1 unsettled Blocker and there are 10 unsettled Majors.

**Severity change:** codebase_details reported codebase_details-4-1 as a Blocker. The synthesizer moved it to Nit. The step it describes is correct. Only the parenthetical reason is false, and one line fixes it. It is still REOPENED.

---

## 🔴 Blocker

### design_critic-4-1 (also implementation_readiness-4-1): the guide panel stays in `<body>` under `hud`
* **Lines:** 565–573 (DOM under `hud`), 554–614 (`setOpen`), G1 88–100.
* **Discrepancy:**
  * Under `hud` the panel is `section.guide-sheet#guide` with no `hidden` attribute.
  * The spec does not say to drop `document.body.append(panel)` (`guide.js:146`).
  * `hud.close` swaps the node back to its anchor in `<body>` (`hud.js:409-410`, `:445`).
  * No legacy CSS hides it, because the node no longer has the `.guide` class.
  * Result: the log, suggestion chips, input, mic and send buttons are tab stops and possibly visible outside every HUD root. This happens from page load and again after every close.
* **Rationale:** This breaks G1's `outside` measure and `guide-all`, and it shows stray UI. The calendar escapes this because its body goes back into a hidden `section.calendar`.
* **Recommendation:** Write one choice into the `setOpen` body:
  * (a) under `hud`, never append the panel, so `hud.open` makes no anchor and `close` calls `el.remove()`, as the Caderneta does; or
  * (b) toggle `panel.hidden` in both branches; or
  * (c) hide `.guide-sheet` outside `#hud-sheets`.
  
  Also:
  * Handle the dangling `#guide-toggle[aria-controls="guide"]`.
  * Add a Phase 2 assertion: with the guide closed, there is no `.guide-sheet` and no `.guide-input` outside `#hud-sheets`.

---

## 🟡 Major

### implementation_readiness-4-3 (also design_critic-4-4): Phase 3 file list omits `game-hud.js` and `walk.js` — REOPENED (implementation_readiness-1-8, codebase_details-3-2)
* **Lines:** 1293–1328 (Phase 3 file list), table rows 1304–1316.
* **Discrepancy:**
  * The callers table gives these menu items:
    * Sound, `game-hud.js:247`, settings 20.
    * Controls, `game-hud.js:248`, settings 30.
    * Fix the map, `walk.js:499`, settings 30.
  * Phase 3 lists neither file.
  * Left untouched, the three items take `order = 0` and sort before Left-handed (10).
* **Rationale:** This contradicts the table and the Phase 3 check "group titles and items per flag set". It also breaks the standard's write allowlist. The round 1 and round 3 fixes put the callers into the table but not into the phase's files.
* **Recommendation:** Add both files to Phase 3 with their exact `group` and `order` arguments, or change the table to the defaults. Add a `menuModel` fixture built from the real table.

### design_critic-4-3: Phase 8 `game` `outside` gate has no owning phase — REOPENED (implementation_readiness-3-1, implementation_readiness-2-19, in part)
* **Lines:** 1193–1199 (Phase 0 stop rule), 1583–1584 (Phase 8 `game` assertion), G1 99–100.
* **Discrepancy:**
  * The Phase 0 stop rule maps only walk-row `outside` entries to fixing phases. The `game` row is only "recorded".
  * Phase 8 then gates `outside` on `game`.
  * `game-hud.js` keeps nodes in `document.body` (`:115`): finale, help, clue sheet and bursts.
* **Rationale:** Phase 8 can fail on a fault that no phase owns, after seven phases have shipped.
* **Recommendation:** Apply the stop rule to the `game` row. Before Phase 1, map each entry to a phase or put it in `OUTSIDE_EXEMPT` with a reason.

### structural-4-2: map gate states — the `probe` scope is unstated — REOPENED (implementation_readiness-3-1)
* **Lines:** 1180–1191 (Phase 0 G1 measure), 1260–1262, 1277–1279 (Phase 2 gate), 1050 (R14), 1581–1583 (Phase 8), 1135 (`isWalkState`).
* **Discrepancy:**
  * The "map rows count only faults inside `#hud-sheets`" rule is defined for the report function `measure` (`check-hud.mjs:90`) only.
  * Gate assertions [1]–[3] run through `probe` (`:378`). For map states, `gateMap` calls it with `page: true`, which means `document.body` (`:1160`).
  * The `isWalkState` change also moves `map-caderneta` into the new scope.
* **Rationale:** R14's promise holds only in report mode.
* **Recommendation:** State the `probe` root for `map-guide`, `map-calendar`, the `map-*-all` rows and the existing `map`, `map-place` and `map-caderneta` states.

### implementation_readiness-4-2: map `over` pairs a HUD sheet with the legacy targets under it — REOPENED (implementation_readiness-3-1)
* **Lines:** 1184–1191, 1106–1113 (`--zero`), 1287, 1414 (Phase 2 and 4 zero lists), 1050 (R14).
* **Discrepancy:**
  * `over` counts a pair "when either node is inside `#hud-sheets`".
  * `measure` checks geometry only, with no occlusion test.
  * phone-p: the peek sheet sits over the Places list `.place` buttons.
  * desktop, tablet and phone-l: the sheet × likely overlaps `#tools-toggle`, `#cinema-toggle` and `#atmo-btn`.
* **Rationale:** `map-guide-all` and `map-calendar-all` must be zero in Phases 2 and 4, but no phase moves the legacy UI. R14 is false for `over`.
* **Recommendation:** Count `over` only when both nodes are inside `#hud-sheets`, or skip legacy nodes that `elementFromPoint` shows as covered. Then restate R14.

### structural-4-3 (also design_critic-4-8): the "Depends on" table misses file overlap, so rollback breaks — REOPENED (design_critic-3-3)
* **Lines:** 1063–1074 (Order, Depends on), 1028–1035 (rollback rule).
* **Discrepancy:**
  * Phase 6 depends only on 5a.
  * Phase 6 edits `learn.js` and the `learn` gate state, which Phase 5 also changes (`.hud-foot` assertion at line 1473).
  * Other files are edited across many phases:
    * `check-hud.mjs` `GATE_STATES`: every phase.
    * `hud.js`: Phases 1, 2, 3, 6 and 7.
    * `learn.js`: Phases 3, 5 and 6.
* **Rationale:** The rollback rule would revert Phase 5 and keep Phase 6. That gives conflicts or a broken `learn` gate.
* **Recommendation:** Add 5 to Phase 6's dependencies. Check 7 against 6. State that a revert may need manual conflict resolution in the shared files.

### structural-4-4 (also implementation_readiness-4-6, implementation_readiness-4-12): F16 and F17 are undefined or have no check
* **Lines:** 905–907 (F17), 1516–1548 (Phase 7), 1554–1555, 1575–1584 (Phase 8, F16).
* **Discrepancy:**
  * F17, the chat-row fade: "a 24 px fade … while it can scroll". The spec gives:
    * no overflow-detection JS;
    * no edge class;
    * no gradient;
    * no selector or DOM step for moving "Invite a friend" to the top of People.
  * F17 has no Phase 7 assertion.
  * F16, the exit label "Map": no Phase 8 check that it reads `t('Карта')` under `hud` and `t('Наверх')` without it.
* **Rationale:** Every other F-number in the phase headings has a named check. These two fixes are neither defined nor verified.
* **Recommendation:**
  * Give the overflow rule, for example `scrollWidth > clientWidth + 1` toggling `.is-scroll-start` and `.is-scroll-end`, plus the mask and the insertion point.
  * Add one check-hud assertion each, or mark F16 and F17 "manual".

### design_critic-4-2: Phase 7 `chat` "with 3 bots" cannot run in check-hud
* **Lines:** 1530–1533 (Phase 7 `chat`), 1548 (`walk-all` to zero for F9), 1124–1134 (`ALL_QUERY`).
* **Discrepancy:**
  * `check-hud.mjs` only spawns `social-dev-server.mjs` (`:197`). Bots exist only in `check-walk.mjs` (`--social-bots`, `startBots`, `:587-594`).
  * The `-all` states run one page at a time, so no `.social-tag` ever appears.
  * As a result:
    * the Phase 7 tag and bubble assertions cannot run;
    * zeroing `walk-all` for F9 passes trivially;
    * F11 is not a fault the measure detects.
* **Rationale:** These gates pass whether or not the fix works.
* **Recommendation:**
  * Specify the bot harness: extract `startBots` into a shared module, or join a second page. Give the count, the positions and the bubble trigger.
  * Relabel the zero line: F11 goes to `mission-daily`, F9 to `chat` with bots.

### implementation_readiness-4-4: the six `-all` states are sketched, not specified — REOPENED (implementation_readiness-3-5, in part)
* **Lines:** 1093–1098, 1160–1168, 1180–1192, 1579–1584.
* **Discrepancy:**
  * Report mode:
    * `urlFor` (`check-hud.mjs:79-86`) sends `map-guide-all` and `map-calendar-all` to `/play#walk`. They need a map route with `#place=se-braga`.
    * `calendar-all` "records 'no entry'", but rows have no such state.
    * `map-calendar-all` "list and first card": is that one row or two?
    * `guide-all` changes its entry path at Phase 2, and the spec does not say how the code detects which path to use.
    * `measure` gains a `scope` argument, but `page.evaluate` passes one argument, so it needs an object such as `{ touch, scope }`.
  * Gate mode (Phase 8): `runGate` has no gate function for these states.
* **Rationale:** The implementer must invent these branches. That breaks the Zero-Decision Rule.
* **Recommendation:** Name the `urlFor` and `enter` branches, the row field for "no entry", the row count, the entry-path test and the gate assertions (`--zero` through `measure`, `probe`, or both).

### implementation_readiness-4-5: guide and calendar sheet CSS given as outcomes only
* **Lines:** 618–621 (guide sheet CSS), 1361–1362 (calendar.css), G4 108.
* **Discrepancy:**
  * The spec says "HUD tokens, no backdrop-filter, ≥ 44 px, ≥ 12 px" but names no tokens, selectors or values.
  * Many legacy sizes must be overridden:
    * `.guide-mic` and `.guide-send`: 36 px.
    * `.guide-sugg button` and `.guide-acts`: 12 px.
    * `.guide-foot`: 11 px.
    * `.guide-src`: 11.5 px.
    * the calendar list and card sizes.
* **Rationale:** The implementer must choose the tokens and values. That breaks the Zero-Decision Rule.
* **Recommendation:** Name the tokens (`--glass-strong`, `--line`, `--text`, `--text-2`, `--tap`) and list the override selectors with their values, as Phase 8 does.

### structural-4-1: Alternatives give no reason for rejecting several D10–D15 options
* **Lines:** 949–1024 (Alternatives) against 232–257 (D9–D15).
* **Discrepancy:** The following options have no rejection rationale:
  * D10: a game-mode guide item.
  * D11: "find words only".
  * D13: a report-only phone-l probe (beyond the Non-Goal scope reason).
  * D14: "hide the name, keep the bubble" and "send the bubble to `hud.say`".
  * D15: "shorter labels" and "an ellipsis".
  * The Rev. 4 sub-decisions in D5 and D7 have only one-clause reasons.
* **Rationale:** The standard's Alternatives Rule requires a reason for every viable option. Round 1 (structural-1-4) covered the decisions of that time. These options came later.
* **Recommendation:** Add an entry for each, or add a pointer to where each rationale lives.

---

## 🟢 Nits

### codebase_details-4-1: `__braga.select` exists — REOPENED (implementation_readiness-3-4)
* **Lines:** 1382–1383.
* **Discrepancy:** "(there is no `__braga.select`)" is false. `main.js:2533` assigns `select` to `debug`, which is `window.__braga` (`main.js:90`).
* **Rationale:** The step-9 choice (a hash route) is still right. Only the stated reason is false. The reviewer said Blocker; the synthesizer made it a Nit because the fix is one line and nothing in the behaviour changes.
* **Recommendation:** Drop the parenthetical, or give the real reason: the test drives the user-facing hash path on purpose.

### codebase_details-4-2 (also implementation_readiness-4-11): `search.js` `open()` is at `:345` — REOPENED (the round 3 "found during resolution" change)
* **Lines:** 720–722, 1250–1251.
* **Discrepancy:** `function open()` is at `search.js:345`, and `isOpen = true` is at `:347`. The round 3 resolution moved the citation from `:345` to `:344` in error. Both reviewers confirm `:345`.
* **Recommendation:** Restore `:345`.

### codebase_details-4-3
* **Lines:** 880–881.
* **Discrepancy:** `:286` and `:370` show only `dropped`. `done` renders at `street-missions.js:335` as a mission dialog line, not as a toast.
* **Recommendation:** Cite `:335` and call it a dialog line.

### codebase_details-4-4
* **Lines:** 152.
* **Discrepancy:** `api/guide.js:8` is the response shape. The request shape is at about `:3-6` (validation `CONTEXT_KEYS` at `:350`).
* **Recommendation:** Point line 152 at the request lines.

### codebase_details-4-5
* **Lines:** 304–305.
* **Discrepancy:** `learn.js:118` only reads `gate.mark`. The mark is set by `learnAllowed` at `learn.js:74` (`learn-core.js:24`).
* **Recommendation:** Cite `learn.js:74` and `learn-core.js:24` for "sets"; keep `:118` for the footer.

### codebase_details-4-6
* **Lines:** 1131–1134.
* **Discrepancy:** `runFestas` pins the clock with `page.clock.setFixedTime` at `check-hud.mjs:1376`, not inside `addInitScript` (`:1364-1368`).
* **Recommendation:** Cite `:1376` for the clock.

### codebase_details-4-7
* **Lines:** 443–448.
* **Discrepancy:** The map Menu rule (`style.css:260`) is 12 px with `stroke: var(--cob)` and no linecap. The spec's rule is 16 px, `currentColor` and round, so "as the map Menu does" overstates the match.
* **Recommendation:** Say "after the map Menu rule, at 16 px and `currentColor`".

### codebase_details-4-8
* **Lines:** 1568–1572.
* **Discrepancy:** `html[data-hud='phone-l'] .callout-acts { flex-wrap: wrap; }` already exists (`style.css:2374-2375`). The new generic rule makes it redundant.
* **Recommendation:** Decide whether to keep or remove the phone-l rule.

### codebase_details-4-9 (reuse)
* **Lines:** 1180–1191.
* **Discrepancy:** `measure` already exempts `.attribution` (`check-hud.mjs:103`), and its query skips `#labels` (`:102`, `:397`).
* **Recommendation:** Say that `OUTSIDE_EXEMPT` extends or reuses `exempt`.

### codebase_details-4-10 (reuse)
* **Lines:** 1445–1448.
* **Discrepancy:** `scripts/learn.test.mjs` already has `memStorage()`, used with `createStore` at `:170`.
* **Recommendation:** Name that helper instead of a new stub.

### codebase_details-4-11
* **Lines:** 1130.
* **Discrepancy:** `:28-29` is a header comment. `SOCIAL_PORT = 8790` is at `check-hud.mjs:50`, and the busy check is at `:192-196`.
* **Recommendation:** Fix the citations.

### design_critic-4-5
* **Lines:** 724–726.
* **Discrepancy:** Other paths call `select` and so close a HUD sheet:
  * map ArrowLeft and ArrowRight → `step()` (`main.js:1776-1780`), even when focus is inside the sheet;
  * `hashchange` → `applyHash` (`main.js:1008`).
* **Recommendation:** State these paths, or keep the arrow keys from reaching `step` while focus is inside `#hud-sheets`.

### design_critic-4-6
* **Lines:** 708–711, G4 108–119.
* **Discrepancy:** `onSheet` → `closeOthers` also runs for the existing map-mode Caderneta (`caderneta.js:48-56`). That is a behaviour change to a shipped feature, and the spec does not mention it.
* **Recommendation:** Name the Caderneta in G4 and add the `LEGACY_PANELS` assertion to `map-caderneta`.

### design_critic-4-7
* **Lines:** 422–427.
* **Discrepancy:** The guide's G is a raw `window` listener, so `kbdSeen` and `keyClashes` cannot see the guide/festas clash. R2's real guard is "`__braga.guide.open` stays false".
* **Recommendation:** Say so.

### design_critic-4-9
* **Lines:** 854.
* **Discrepancy:** The badge is first appended to `.learn-root` (`learn.js:113`). Today it stays hidden only because of `root.hidden`.
* **Recommendation:** Call `badge.remove()` under `hud`, as the spec does for `chip` and `book`.

### design_critic-4-10
* **Lines:** 484–498, 1545.
* **Discrepancy:** Two gaps:
  * No `tc` minimum-size rule backs the ≥ 44 px gate.
  * Every change in n re-announces the mission line.
* **Recommendation:** Add the touch rule in Phase 7. Announce only when the picked item changes, or only the "More goals" part.

### design_critic-4-11
* **Lines:** 1046 (R10), 1477.
* **Discrepancy:** The Caderneta chunk has 353 B of headroom, and "stops and reports" names no fallback.
* **Recommendation:** Name the fallback ahead of time.

### implementation_readiness-4-7
* **Lines:** 896–898.
* **Discrepancy:** `createAvatars` has no `hud` parameter.
* **Recommendation:** State the condition, for example `onTag ? 'button' : 'div'`, or add a new option.

### implementation_readiness-4-8
* **Lines:** 507–509, 1440–1444.
* **Discrepancy:** A bare `.hud-foot` loses on specificity to `#hud-sheets .learn-footer` (`learn.css:70`) and to `.fc .fc-foot`.
* **Recommendation:** Use `#hud-sheets .hud-foot`.

### implementation_readiness-4-9
* **Lines:** 746–761, 783–789.
* **Discrepancy:** On reload, fed keys rejoin `known` but `store.add` returns false. `added` is then 0, so an open book stays stale.
* **Recommendation:** Return a "changed" flag that also counts `known` additions.

### implementation_readiness-4-10
* **Lines:** 1473–1476.
* **Discrepancy:** No state produces reviewed text, so "none when it is reviewed" cannot be reached.
* **Recommendation:** Drop it, or name a state.

### implementation_readiness-4-13
* **Lines:** 1230–1231.
* **Discrepancy:** No test covers the KeyM change.
* **Recommendation:** Add a ru-layout keydown `{ code: 'KeyM', key: 'ь' }` in `chat`.

### implementation_readiness-4-14
* **Lines:** 1154.
* **Discrepancy:** `mission-daily` runs through `runFestas` → `waitPage(page, 'walk')`, which never waits for `__braga.missions` (`check-hud.mjs:156`).
* **Recommendation:** Add the wait.

### implementation_readiness-4-15
* **Lines:** 816–818, 1469–1471.
* **Discrepancy:** Learn loads late (`main.js:1525-1531`). `caderneta-learn` must wait for `__braga.learn` before it opens the Caderneta.
* **Recommendation:** State the wait.

### implementation_readiness-4-16
* **Lines:** 211–213, 1222–1224.
* **Discrepancy:** "Supersedes play-mobile-v2 §6.6/§6.7", but no phase edits that doc or the `main.js:140` comment.
* **Recommendation:** List the edits, or say the doc and comment stay unedited.

### implementation_readiness-4-17
* **Lines:** 258–260, 1480–1514.
* **Discrepancy:** `showPanel` passes no `focus` today. The Q9 fallback must add `focus: false` to the `hud.open` call at `learn.js:145`.
* **Recommendation:** Add it to the fallback.

### structural-4-5
* **Lines:** 1037–1050.
* **Discrepancy:** The Risks table jumps from R2 to R5. Only the change log says why.
* **Recommendation:** Add a one-line note above the table.

### structural-4-6
* **Lines:** 86–138.
* **Discrepancy:** G2, G3, G5 and G6 have no "Measure:" line, unlike G1, G4 and G8.
* **Recommendation:** Add a measure, or point to the gate state.

### structural-4-7
* **Lines:** 388–399.
* **Discrepancy:** The rows of the data-flow diagram do not align (`learn.js` beside "+n", `caderneta.js` beside `onSheet`, `social.js` beside the toast queue).
* **Recommendation:** Realign the rows, or caption the columns as independent lists.

### structural-4-8
* **Lines:** 373–381 against 403–517.
* **Discrepancy:** The shell addition table omits:
  * `keyClashes` and `kbdSeen`;
  * the menu `maxHeight` and scroll change;
  * the new `hud.css` classes.
* **Recommendation:** List them.

### structural-4-9
* **Lines:** 6, 10–12, 352, 935, 1047, 1048.
* **Discrepancy:** Link and citation styles are mixed (full paths, bare names, code spans).
* **Recommendation:** Pick one style.

### structural-4-10
* **Lines:** 511, 543, 818, 1103, 307–308, 803–804, 851.
* **Discrepancy:** Some lines run long and some breaks are odd.

### structural-4-11
* **Lines:** 1590–1612.
* **Discrepancy:** Strings sits after Detailed Implementation.
* **Recommendation:** Consider moving it under Proposed Architecture.

### structural-4-12
* **Lines:** 1047 (R11).
* **Discrepancy:** Phase 8 also changes synced files, so the Phase column should read 1–8.
