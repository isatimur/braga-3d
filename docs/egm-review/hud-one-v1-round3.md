# Goldfish Review Report — round 3

**Target:** `docs/specs/hud-one-v1.md` (Rev. 3, lines 1–1290)
**Mode:** REVIEW. **Date:** 2026-11-30.
**Settled lists:** `hud-one-v1-round1-resolution.md`, `hud-one-v1-round2-resolution.md`.

## Reviewer Status

| Reviewer | Status | Standard |
| --- | --- | --- |
| `design_critic` (egm-design) | completed | feature-spec-standard.md |
| `structural` (egm-structural) | completed | feature-spec-standard.md |
| `implementation_readiness` (egm-implementation-readiness) | completed | implementation-readiness-standard.md |
| `codebase_details` (egm-codebase-details) | completed | none (code check) |

Each reviewer ran once, fresh, without earlier reviews. No retries.

## Counts (after dedupe)

| Severity | Open | of which REOPENED | Settled |
| --- | --- | --- | --- |
| 🔴 Blocker | 1 | 1 | 0 |
| 🟡 Major | 15 | 7 | 0 |
| 🟢 Nit | 22 | 1 | 1 |

**Clean round: no.** One Blocker and 15 Majors are unsettled.

Merged findings keep the id of the lens with the higher severity or the
fuller report, and name the other lens under "Also".

## 🔴 Blockers

### implementation_readiness-3-1 — `--zero` cannot pass for map states — REOPENED (ir-2-1, ir-2-19)
*   **Lines:** 85-92, 902-921, 958-961, 1040, 1135, 1270.
*   **Also:** design_critic (Nit N7).
*   **Discrepancy:** `outside` "is computed in every row" (960). `--zero` fails a row with a non-empty `outside` in any listed state (915-918). Phases 2, 4 and 8 zero `map-guide-all`, `map-calendar-all` and the other `-all` states. In map mode the legacy header, search, Places list, `#tools-toggle` and the map Menu tools sit outside the four roots by design (Non-Goals). G1 itself covers only walk and game (85-92). The design critic adds that the report measure scans the whole page (`check-hud.mjs:102`, `:114`), so the legacy map faults that Phase 8 fixes also fail Phases 2 and 4, which contradicts R14. I checked lines 85-92 and 915-961: the claim holds.
*   **Rationale:** the gate of Phases 2, 4 and 8 can never pass. The round-2 fix (`--zero`, "G1 reads the walk rows") left the two rules out of line. Have `--zero` check `outside` on walk and game rows only, and scope the other columns for map rows to the HUD roots and the guide or calendar sheet. Or have Phase 0 prove that those rows hold no legacy-only entries.

## 🟡 Majors

### design_critic-3-1 — Phrase book button shows in map mode after a walk — REOPENED (ir-1-1, "without learn: no button")
*   **Lines:** 656-667; R12; Phase 5 at 1183-1185.
*   **Also:** codebase_details (Major 3).
*   **Discrepancy:** the spec says "without learn (map mode, …) the Words list stays as today". `learn` is created at the first walk entry (`main.js:1521-1531`). Walk exit does not dispose of it (`onExit`, `main.js:1537-1546`); only an update error clears it (`main.js:2166`). So `hasPhraseBook()` stays true in map mode. The map-mode Caderneta (`caderneta.js:48-56`) then shows the button, and a tap opens the walk sheet `learn` in map mode. That fires `onSheet` / `closeOthers`, a path no gate covers.
*   **Rationale:** the stated condition is false. Use `hasPhraseBook: () => !!learn && hud.mode === 'walk'`, or define and gate the map-mode learn sheet.

### design_critic-3-2 — G4 "never beside a legacy map panel" is not measurable
*   **Lines:** 100-103 (G4), 571-595 (Map mode), R1 at 861.
*   **Discrepancy:** the exclusion rule covers only what `closeOthers` closes (`main.js:1301-1306`): the place card or detail panel, the route and the search. It does not cover the Places list sidebar (`.side`, always shown on desktop), the layers panel, the share and atmosphere popovers (`ui.js:759`) or the legacy tools sheet. The gate assertion "one panel" has no definition of "panel".
*   **Rationale:** G4 is false on desktop as written, and the gate cannot test it. List the panels that count, exempt the sidebar and popovers, and give the gate a concrete selector list.

### design_critic-3-3 — Rollback rule points at an empty "Depends on" column — REOPENED (structural-1-1)
*   **Lines:** 850-857, 859-874, Order at 881-884.
*   **Also:** implementation_readiness (Nit N5).
*   **Discrepancy:** a revert "also reverts the later phases that depend on it (column 'Depends on')". That column is per risk, and only R3 fills it. Real phase links are missing: Phase 4 needs Phase 2 (`onSheet`, `closeSheet`, search `onOpen`) and Phase 3 (`menu.add` with `group`, `order`, `icon`); Phase 5 needs Phase 3 (`menu.note`, `markNote`) and Phase 4 (calendar `.hud-foot`); Phase 6 needs 5a; Phase 7 needs Phase 2; the Phase 3 menu table needs Phase 2's guide item.
*   **Rationale:** round 1 promised "a 'Depends on' column per phase". The rule cannot be followed. Put a per-phase dependency list in Order and point the rollback rule at it.

### design_critic-3-4 — Hiding a social tag also hides its chat bubble
*   **Lines:** 719-723 (Social, F9), R3.
*   **Discrepancy:** under `hud` a tag hides when its box meets a slot or sheet box. Each tag also holds the chat bubble (`.social-bubble`, `role="status"`, `social-avatars.js:52`). A hidden tag drops a remote player's chat line. Bubble text changes often, so "measured only when its text changes" means a layout read per bubble, with no cost given.
*   **Rationale:** chat content is lost, not only a name. Say what happens to bubbles (keep the bubble and hide the name, or route a hidden bubble to `hud.say`), state the cost, and add a `chat`-state assertion.

### structural-3-1 — Shell key count: four or three — REOPENED (ir-2-3)
*   **Lines:** 311-313 vs 1278-1290.
*   **Also:** design_critic (Nit N1).
*   **Discrepancy:** line 311 says "Rev. 3 adds four such keys", including `Город`. The Strings section lists `Город` as an existing key (`ui.js:193`, the landmark category "City"), and line 1286 names three shell keys. The design critic adds that the menu group title now shares its translation with a map category.
*   **Rationale:** the round-2 fix defined the shell's own `t()` keys, and the two sections now disagree. Say "three new keys plus the reused `Город`", and note the shared translation.

### structural-3-2 — Strings "Used by Phases 2–5" is wrong — REOPENED (structural-2-6)
*   **Lines:** 1275, 1077, 1011, 1154, 424, 1234, 1256.
*   **Discrepancy:** Phase 2 adds no strings (1011). `Разговорник` first appears in Phase 5 (1154), `Ещё целей: {n}` in Phase 7 (424, 1234) and `Карта` in Phase 8 (1256). Phase 3 (1077) says it adds "the new strings of the Strings table", so it is unclear whether Phase 3 lands every key or each phase adds its own.
*   **Rationale:** the round-2 label is false. Add a Phase column to the Strings table, or say that Phase 3 lands every key.

### implementation_readiness-3-2 — `outside` has no exemption list
*   **Lines:** 85-92, 958-961, 1029.
*   **Discrepancy:** `measure` exempts `.attribution` from `small`, `over` and `offscreen` (`check-hud.mjs:103`). The spec does not carry that over to `outside`. The data credit links (`.attribution a`, `style.css:833-858`) seem to stay visible in walk outside the four roots (not confirmed in a browser).
*   **Rationale:** if they are visible, the `guide` gate ("the G1 measure is empty") and the walk `-all` rows fail on every run. Name the exemptions (at least `.attribution`, `#labels`) or the exact selector.

### implementation_readiness-3-3 — Guide `setOpen` under `hud` is only partly specified
*   **Lines:** 476-494.
*   **Also:** codebase_details (Nit 7).
*   **Discrepancy:** "setOpen(true) calls hud.open(...)" does not say what stays of today's body. `panel.hidden = true` (`guide.js:121`) would give an empty sheet if nothing unhides it. `fab` is used at `guide.js:155` and `:166` but is not built under `hud`, so a null reference follows. The spec does not say whether the `is-guide-open` class, `refreshSuggestions(true)`, `stopListening(true)`, `speechSynthesis.cancel()` and the `{ focus }` argument still run. `ask()` passes `focus: false` (`:356`), but `focus: coarse ? false : input` ignores it. The panel's `role`, `id` and `aria-labelledby` lose their target once the `guide-title` head is not built.
*   **Rationale:** an implementer must guess the core open path. Give the `setOpen` body for both branches.

### implementation_readiness-3-4 — check-calendar-ui changes under `hud=2` are incomplete — REOPENED (ir-2-12)
*   **Lines:** 1110-1128, 897-899.
*   **Also:** codebase_details (Major 2).
*   **Discrepancy:** the spec swaps the root selector for the card checks (`:200-205`) and cites the header as `:13` (it is `:14`). Other sites read the legacy panel, which stays hidden under `hud`: `openTool` waits for `#calendar:not([hidden])` (`:142`, times out); `hidden()` (`:156`, `:187`), step 5 (`:221`, `:228`) and step 9 (`:276`, `:280`) read `#calendar.hidden`, always true, so the Esc check passes without testing; the list selectors (`:190-192`) return empty. `:140` clicks `#tools-toggle` on every size, not only on the phone. Line 1126 uses `__braga.select`, which does not exist; step 9 today sets `location.hash = 'place=se-braga'`. No gate command runs `check-calendar-ui.mjs --query hud=2`; gate item 2 runs it only without `hud=2`.
*   **Rationale:** the Phase 4 assertions would time out, pass falsely, or never run. List every site, say which steps run under `hud=2`, fix the select call, and add the `hud=2` run to the Phase 4 gate.

### implementation_readiness-3-5 — Gate-state definitions leave harness choices open — REOPENED (ir-2-1, in part)
*   **Lines:** 905-907, 993-998, 1129-1134, 1179-1188, 1242-1249.
*   **Discrepancy:** Phase 5 breaks the rule "no name has two flag sets": `caderneta` runs with and without `learn=1` (1183-1185), and `festas-find` gains `learn=1` on `/play` (1179). `gateUrl` (`check-hud.mjs:297-304`) needs URL, path and flags for `calendar`, `map-calendar`, `mission-daily` and `festas-find-guide`. The spec does not say whether they join `FESTAS_STATES`, which seed and clock `mission-daily` uses, or that the four map states must join the `isWalkState` exclusion (`:87`); without that, `waitPage` waits up to 120 s for a walk (`:153`). Report mode uses one browser context per size (`:237`), so per-state seeding and clock pinning (934-937) needs a path that is not specified.
*   **Rationale:** the round-2 `-all` rule is broken by a later phase, and the harness work is left to guesswork. Name the new states (for example `caderneta-learn`, `festas-find-learn`) and give their flags, seed, clock and walk/map routing.

### implementation_readiness-3-6 — Learn mission suffix is ambiguous
*   **Lines:** 708-712.
*   **Discrepancy:** `U('badge_unreviewed')` returns one language, but `data.mission` fields are `{pt, en, ru}` objects (`data/learn.json:31-36`). `goal` is shown but not listed; `giveup` is a button label. gateLearn asserts the exact ending.
*   **Rationale:** the transform must be exact. For example: for each F in the listed fields and each language k, `F[k] += ' · ' + data.ui.badge_unreviewed[k]`; and decide on `goal` and `giveup`.

### implementation_readiness-3-7 — `footer(keys)` covers two of four callers — REOPENED (dc-2-6)
*   **Lines:** 676-685.
*   **Also:** design_critic (Nit N3).
*   **Discrepancy:** only the card (one key) and the book (`store.list()` keys) are defined. The review flow (`learn.js:219-221`, `:250-251`) and the errand `cardOf` (`:288`) also call `footer()`. A review session can show fed `f:`/`w:` words, so once `gate.mark` is false they show with no mark.
*   **Rationale:** the round-2 `needsMark` contract is incomplete. Give the keys for review (for example `session.keys`) and the errand (for example `[]`), and add a test.

### implementation_readiness-3-8 — Phase 8 is not actionable
*   **Lines:** 1256-1267.
*   **Discrepancy:** "group titles ≥ 12 px" names no selector. "The place card keeps 'Walk there' inside its edge" names no element and no method (wrap, shrink, ellipsis). "≥ 44 px tall on touch" does not say media query or `html[data-hud-any=coarse]`. Audit F18 also lists Close at 34 px, not addressed. The `map` and `map-place` gate states never open the phone map Menu, so `.tool ≥ 44 px` cannot be measured on phones without a `#tools-toggle` step.
*   **Rationale:** an implementer cannot build or gate Phase 8 as written. Give selectors, the method, the touch condition, the Close size and the gate step.

### codebase_details-3-1 — CUJ 5 "+1" ignores the live set objective
*   **Lines:** 274-275 (CUJ 5), 1237-1249 (Phase 7 gate).
*   **Discrepancy:** `festas.js:283-291` sets a `festa-set` objective whenever a beam-target set is within `ACTIVE_M = 400` m (`festas-core.js:17`), which near the centre is usually true while the daily is live (`festas.js:233-235`). `pickObjective` ranks `['mission','daily','set']` (`hud-core.js:91`). By `objectiveMore`, a running mission shows "+2", and after it ends the daily shows "+1", not "without the mark". Phase 7 injects a set item by hand, which hides this.
*   **Rationale:** the CUJ promises behaviour the code will not give. State in the Given that no set objective is live, or rewrite the Then.

### codebase_details-3-2 — Reused menu icons have no style contract
*   **Lines:** 382-388, 1058-1063.
*   **Also:** implementation_readiness (Nit N1).
*   **Discrepancy:** `CAL` (`calendar.js:99`) and `BOOK_SVG` (`caderneta.js:34`) carry no `fill` or `stroke`; their look comes from CSS scoped to `.mode-btn svg` (`style.css:142`, `:260`, `:1088`). In `#hud-menu` the default black fill with no stroke draws solid shapes. `MIC` (`guide.js:26`) depends on the default fill for its first path. The phrase book icon is a bare `<path>` in 24-unit coordinates, while the others are full 16-unit `<svg>` strings. Phase 3 lists only "the icon box" for `hud.css`.
*   **Rationale:** the menu icons will render wrong. Give an icon contract (wrapper, fill, stroke, stroke-width, size per viewBox), or add the attributes to the strings.

## 🟢 Nits

| Id | Lines | Discrepancy and fix |
| --- | --- | --- |
| design_critic-3-5 | 614-633 | `feedWords` "one card per word" holds only against learn's own lines. Two festas sources with the same `pt` (an `f:` find and a `w:` word, or two sets) give two cards. A `g:` match adds only `g:<id>`, while `openCard` (`learn.js:157-158`) also adds its `p:` phrases. Dedupe fed keys by `normPt`, or state the limit and whether the phrases follow. |
| design_critic-3-6 | 183-185, 984-986 | Dropping `festasKeyG` reverses play-mobile-v2 §6.6/6.7 ("no key under `?guide=1`", `play-mobile-v2.md:81`, `:89`, `:97`, `:316`, `:331`, `:683`). Say this spec supersedes it. |
| design_critic-3-7 | 873 (R13) | "The shell's handler runs first" is not the guard. `hud.js:560`/`:566` calls `stopPropagation`, not `stopImmediatePropagation`, and all three are capture listeners on `window`, so the guide (`guide.js:187`) and calendar (`calendar.js:231`) still run. The real guard is their early return under `hud` and `open` already false after `onClose`. State that. |
| design_critic-3-8 | 425-430 | `tc` gets `role=button` and `tabIndex=0` but only `onclick` (`hud.js:318-322`). Enter and Space do nothing, so keyboard users cannot reach `onMore`. Add a keydown handler or record the gap. |
| structural-3-3 | 173, 216-221 | Open questions are Q9 and Q10, but Q1–Q8 appear nowhere (the audit §5 lists D1–D8). Renumber, or say where Q1–Q8 went. |
| structural-3-4 | 470, 986-990 | H3 "The guide (Phase 2)", but Phase 1 already passes `hud`, `getMode`, `getWalkPos` and adds the map-only G rule. Use "(Phases 1–2)". |
| structural-3-5 | 864 | R4 is a tombstone row. Move it to the Change log or a footnote. |
| structural-3-6 | 1127-1128 | "Without `hud=2` every step runs as today…" is indented so Markdown folds it into the previous sub-bullet. Add a blank line and indent it to the parent, or make it its own bullet. |
| structural-3-7 | 1273 | "Strings" is an H3 after Phase 8 but is not a phase. Make it its own H2 or move it before Order. |
| implementation_readiness-3-9 | 583-590 | `createSearch` runs at `main.js:914`, before `select` (`:1091`). If `const closeSheet` is declared below `:914`, `onOpen: closeSheet` throws a TDZ error. Give the declaration site, or use `onOpen: () => closeSheet()`. |
| implementation_readiness-3-10 | 373-374, 997-998 | Shell change 2 says check-hud asserts `keyClashes` empty "at the end of each walk state"; Phase 1 adds it only to `festas-find-guide`. Align them. |
| implementation_readiness-3-11 | 1037 | The en text is "Show on the map: Sé de Braga" (`ui.js:270`), not "Show on map: …". Use the `t('Показать на карте')` prefix, as line 1030 does. |
| implementation_readiness-3-12 | 424 | For the "+n" announce, say how `{n}` is filled and whether the text is appended to or replaces the `announce(...)` text (`hud.js:324`). |
| implementation_readiness-3-13 | 546-549 | Under `hud`, `show()` keeps its own focus line (`calendar.js:217`), which falls back to the hidden `closeBtn`. Say whether `hud.open` owns focus. |
| implementation_readiness-3-14 | 645-647 | `festasEmit` (`main.js:141`) is shared by festas and the Caderneta. Say where the `syncWords` hook goes. |
| implementation_readiness-3-15 | 719-723 | Name the file that owns the tag-hide logic (`social.js` or `social-avatars.js`) and that slot nodes come from `hud.slot(name)` for the seven names plus `#hud-sheets .hud-sheet`. |
| codebase_details-3-3 | 262 (CUJ 4) | The footer stays "because the fed line has `reviewed: false`", but the CUJ query has `unreviewed=1`, so `gate.mark` is already true (`learn.js:118`). The cause is wrong for this Given. |
| codebase_details-3-4 | 639-641 | `refreshBook` (`learn.js:261-270`) returns early when the due count does not change (a fed card is due tomorrow) and never redraws an open book. State it, or call `redraw()`. |
| codebase_details-3-5 | 414-417 | "Every `objective.set` and `objective.clear` already calls `renderObjective`" is not literal: `set` returns early with no change (`hud.js:329`), `clear` when the id is absent (`:335`). The conclusion holds; fix the sentence. |
| codebase_details-3-6 — REOPENED (cd-2-5) | 463-464 | `MOVE_CODES` is cited as `game.js:928-957`; it is defined at `game.js:33`, and `:957` only uses it. |
| codebase_details-3-7 | 179-182 (D3) | "G … opens it in map mode only, and only under `hud`" reads as if G never works without `hud`; lines 476-477 say legacy G works in every mode except intro, cinema and story. Scope D3 to the `hud` case. |
| codebase_details-3-8 | 434-438, 1186-1188 | "The ru text is the same" implies a ru footer, but the calendar card adds it only when `language !== 'ru'` (`calendar.js:205`; line 704 says so). Spell out the ru exception in the Phase 5 "exactly one `.hud-foot`" assertion. |

## Settled

| Id | Lines | Why settled |
| --- | --- | --- |
| implementation_readiness-3-16 (Nit) | 1210-1226 | Phase 6 depends on a Rev. 4 that does not exist yet. Q9 stays open by design in both resolution logs ("Phase 5a finds the cause and writes Rev. 4"), with the 5a fallback. Recorded scope, same scope. |

## Synthesizer notes

*   structural raised a Nit that it could not check the four review links at lines 13-16, since it could not read `docs/egm-review/`. I checked: all four files exist. Not a finding.
*   I checked the Blocker claim against lines 85-92 and 902-961; it holds.
*   codebase_details could not check, outside the given context: `data/festas.json:31, :78, :90, :112`; `data/learn.json:12, :15, :21, :123-124`; `data/calendar.json:6, 42, 78`; `api/guide.js:8`; `check-learn.mjs:126-127, :249-250, :274`; `learn.test.mjs:8-12`; `frame-budget.mjs:84-87, :112`; `feature_list.json:1344`; `learn-v1.md:100`; the bundle baselines (bea9718). It confirmed a long list of other citations (hud.js, guide.js, calendar.js, main.js, check-hud.mjs and more) as correct.
*   No CONTESTED items exist in either resolution log, so only recorded scope cuts and Non-Goals could settle a finding.
