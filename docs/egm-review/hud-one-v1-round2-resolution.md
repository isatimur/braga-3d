# EGM round 2 — resolution log

**Target:** [`docs/specs/hud-one-v1.md`](../specs/hud-one-v1.md), now Rev. 3.
**Findings:** [`hud-one-v1-round2.md`](hud-one-v1-round2.md) (1 Blocker, 24 Majors, 26 Nits; 10 round-1 fixes reopened).
**Earlier:** [`hud-one-v1-round1-resolution.md`](hud-one-v1-round1-resolution.md).
**Date:** 2026-11-30.

I checked each finding against the code on `feat/hud-integration` before I
fixed it. Every finding holds. Where a finding showed a feature is costly, I
cut the feature instead of adding mechanism.

## Counts

| Severity | Fixed | Contested |
| --- | --- | --- |
| Blocker | 1 | 0 |
| Major | 24 | 0 |
| Nit | 26 | 0 |

## Scope cut in Rev. 3

*   **Caderneta ↔ calendar cross-links** (the "Dates" button, the "Stamp
    book · n/total" button, `openAt`, `hasDate`, `count`, `openFor`). Four
    findings (design_critic-2-8, implementation_readiness-2-8 in part,
    -2-9, -2-10) showed four open contracts. Now a Non-Goal; D6 changed.
*   **Lazy `calendar-ui` chunk** (F21 calendar part). It moved the legacy
    calendar for every visitor (design_critic-2-4). The calendar stays a
    static import; its `hud` branch counts against +1 000 B.
*   **Phone-l draw-call probe** (F20). It needed `frame-budget.mjs` and
    five `check-walk.mjs` sites (implementation_readiness-2-2). All new UI
    is DOM. Now a Non-Goal; new default D13.
*   **The automatic "Show on map" under `hud`.** It closed the guide on its
    own answer (Blocker). Now off under `hud`; new default D12.
*   **`--preset all`.** Replaced by the `-all` state-name suffix, so no
    name has two flag sets.
*   **`festas.js` as a note owner.** `caderneta.js` alone owns the festas
    menu note (it mounts at boot under `FESTAS`).

## New defaults (owner: "don't ask, take defaults")

Each is in the spec's "Decisions (defaults) and Open Questions", with
options.

*   **D6 (changed):** two entries with the same HUD look; no cross-links
    in this version.
*   **D12 (new):** under `hud` the guide answer does not move the map; in
    map mode the "Show on map" button does, and the place card replaces
    the sheet; in walk there is no such button and the context is the
    walker's position.
*   **D13 (new):** the phone-l budget is out of scope; a walk-budget change
    adds it.
*   **Engine rule (amended):** the shell may call `t()` for its own chrome
    (group titles, "+n" announce), as `t('Для левши')` does today.

## Blocker

| Id | Result | Where / why |
| --- | --- | --- |
| design_critic-2-1 (reopens dc-1-7) | FIXED | The guide › Answers: `ask()` runs the automatic `showOnMap` (`guide.js:373-374`) only without `hud`. Map mode › the guide never calls `select` by itself. Phase 2 gate: after the stub answer `openId === 'guide'`, no `place=` in the hash, `#callout` hidden; in `map-guide` a click on "Show on map" closes the guide and shows the place card. The old gate line "opening the place card again closes the guide" is replaced. D12, R1, Alternatives. |

## Majors

| Id | Result | Where / why |
| --- | --- | --- |
| design_critic-2-2 (reopens ir-1-5) | FIXED | The guide: `showOnMap` returns `false` under `hud` unless map mode (stale buttons do nothing in walk); "Show on map" drawn only in map; `context()` in walk sends no `placeId` and `viewCentre` from `getWalkPos()` (`walk.js:1001`); suggestions use the "no place" set. Non-Goals names the exception. Phase 2 gate checks `__braga.guide.last.payload.context` against a new debug `unproject`. |
| design_critic-2-3 | FIXED | The calendar: one `onClose` bookkeeping function (`open = false`, `aria-expanded`, `opener = null`); `close()` runs it first, then `hud.close`, so no loop. CUJ 3 and both calendar gates: × then one tap opens again. |
| design_critic-2-4 | FIXED | Lazy calendar chunk cut (Non-Goals, Alternatives). Phase 8 `style.css` rules scoped to `html[data-hud]` (`hud.js:152`). Overview and Risks preamble say which shared files change and how; regression gate runs `check-calendar-ui.mjs` without `hud=2`. |
| design_critic-2-5 | FIXED | Shell change 2: `keyClashes(pairs)`; the static Keys table fixture in `hud-core.test.mjs` is the guard; the run-time `kbdSeen` Map (never cleared) is a smoke check. |
| design_critic-2-6 | FIXED | Review mark: pure `needsMark({ mark, keys, fed })` in `learn-core.js`; `footer(keys)` and `markNote()` use it; `learn.test.mjs` cases; R12. |
| design_critic-2-7 | FIXED | Content joins: `feedWords` adds the existing `g:`/`p:` key on a `pt` match ("o museu" → `g:museu`); test case. |
| design_critic-2-8 (reopens ir-1-11) | FIXED (scope cut) | `openAt` and the cross-links are a Non-Goal; the reason cites the per-year ids. |
| structural-2-2 | FIXED | `chipFor` is a ```` ```js ```` block. |
| structural-2-3 | FIXED | Every phase (0–8 and 5a) has a "Report rows to zero" line, "none" where it applies. |
| implementation_readiness-2-1 (reopens ir-1-17) | FIXED | Phase gates item 4: `--zero <states>` exits 1 on a non-empty `small`, `over`, `tiny`, `offscreen` or `outside`, or a `fail` or `skipped` row; `covered` is out (gate states judge it). The all-flags states are `*-all`; the suffix loads `ALL_QUERY` in report and gate mode. |
| implementation_readiness-2-2 (reopens dc-1-8, ir-1-20) | FIXED (scope cut) | Phone-l probe moved to Non-Goals with the `check-walk.mjs` (`:471`, `:484`, `:641`, `:654`, `:680`) and `frame-budget.mjs` (`:84-87`, `:112`) sites named; G7, R8, Budgets, Phase 0 and Phase 8 updated; D13. |
| implementation_readiness-2-3 (reopens cd-1-5) | FIXED | Engine rule amended: the shell owns the three group titles and the "+n" announce as `t()` keys; Strings table marks them as shell chrome. |
| implementation_readiness-2-4 (reopens dc-1-7) | FIXED | Map mode: `closeSheet` helper; `createSearch` gets `onOpen` (`search.js:120`), called in `open()` (`:345`); `src/search.js` in Phase 2. |
| implementation_readiness-2-5 | FIXED | Phase 3: replace the pill assertion in `gateLearn` (`check-hud.mjs:1086-1089`) with no badge in `tr`, one `.hud-menu-note`, and the mission suffix. `check-learn.mjs` runs without `hud=2` (`:126-127`), so it keeps its badge checks. |
| implementation_readiness-2-6 | FIXED | `feedWords`, `normPt`, `needsMark` in `learn-core.js` with code; `syncWords` is a thin wrapper; `learn-core.js` in Phase 5; tests use a real `createStore` on a memory stub. |
| implementation_readiness-2-7 (reopens dc-1-6) | FIXED | Shell change 6: n in the early-return key, `objShown.more`; one `moreEl` removed at the top of the redraw and appended to `tc` after the item, never inside `it.el`. Phase 7 gate injects and clears a set item and checks "+2" then "+1". |
| implementation_readiness-2-8 | FIXED | "Dates" cut (Non-Goal). "Phrase book" is `button.cad-phrasebook` after the last Words line, a sibling of `.cad-line`, not in a `.cad-row`; styled in `caderneta.css`; gate selector given. |
| implementation_readiness-2-9 (reopens ir-1-11) | FIXED (scope cut) | `hasDate` removed with the cross-links. |
| implementation_readiness-2-10 (reopens ir-1-11) | FIXED (scope cut) | `count` and `openFor` removed with the cross-links. |
| implementation_readiness-2-11 | FIXED | Phase 0 and Phase 2: `guide`/`guide-all` enter through "⋯" › "Ask the guide" after Phase 2; map Menu tools through `#tools-toggle` when visible, then the tool, on every size. |
| implementation_readiness-2-12 | FIXED | Phase 4: `HUD` constant from `--query`, root selector `#hud-sheets .calendar-sheet`, and seven assertions (open id, no legacy head, Esc, ×, reopen, "Go there" in map, footer, exclusion rule). |
| codebase_details-2-1 (reopens ir-1-1) | FIXED | "Level 1" / "Nível 1" / "Уровень 1" in CUJ 4, Content joins and the Phase 5 gate, which reads `LEARN_DATA.ui.box[lang]`. The round-1 resolution's "Box 1" was wrong. |
| codebase_details-2-2 (reopens cd-1-3) | FIXED | Phase 1 moves `social.js:1572` to `e.code === 'KeyM'`; Keys table lines fixed (M `:1572`, guard `:1571`, Enter `:1579`, Escape `:1576`). |
| codebase_details-2-3 (reopens cd-1-5) | FIXED | Engine rule restated from `play-mobile-v1.md:77`: every touched file syncs; no Braga data in the three shell files; other files hold Braga knowledge only behind city data or a flag. R11 rewritten. A Guimarães `?hud=2` gate is a Non-Goal with the reason: no `calendar.json`, `festas.json` or `learn.json` in `data/guimaraes/`. |

## Nits

| Id | Result | Where / why |
| --- | --- | --- |
| design_critic-2-9 | FIXED | `maxHeight` set in JS next to `top` (`hud.js:506`). |
| design_critic-2-10 | FIXED | `focus: coarse ? false : input`; `setOpen` skips its own `input.focus` under `hud`. |
| design_critic-2-11 | FIXED | `.calendar-body` (`calendar.js:115`) gets `calendar-sheet`; it is the node passed to `hud.open`. |
| design_critic-2-12 (reopens ir-1-10, in part) | FIXED | Learn keeps `U('not_reviewed')` (its data file, its review); the others use the shared `t()` string. Same ru text. |
| structural-2-1 | FIXED | `## Change log`. |
| structural-2-4 | FIXED | Gate item 6 removed; Phase 8 holds it. |
| structural-2-5 | FIXED | One sentence defines [1]–[11] as the play-mobile-v1 §6.3 checks (`check-hud.mjs:16-21`). |
| structural-2-6 | FIXED | Order moved before the phase gates. Strings stays a reference table, labelled "Used by Phases 2–5". |
| structural-2-7 | FIXED | Retitled "Decisions (defaults) and Open Questions"; intro says D1–D13 are applied, Q9 and Q10 are open. |
| implementation_readiness-2-13 | FIXED | `label: t('В городе')` and `onPress` on the calendar item. |
| implementation_readiness-2-14 | FIXED | "no entry until Phase 4". |
| implementation_readiness-2-15 | FIXED | `.hud-menu-note` gets `role="presentation"`, as the group titles. |
| implementation_readiness-2-16 | FIXED | The "two or more groups" test moves to check-hud `walk-menu`. |
| implementation_readiness-2-17 | FIXED | Callers clear notes in `dispose`; `caderneta.js` sets the festas note when `docLoad` resolves with `mark`. |
| implementation_readiness-2-18 | FIXED | Shell change 5 and Phase 6: `sheet` in the `action.set` equality check (`hud.js:274`). |
| implementation_readiness-2-19 | FIXED | G1: `outside` read on walk rows; Phase 8 adds the assertion to the `game` gate state. |
| codebase_details-2-4 (reopens cd-1-3, in part) | FIXED | E and F rows mark `street-missions.js:426`, `:429` as legacy, not attached under `hud` (`:437`). |
| codebase_details-2-5 (reopens cd-1-3, in part) | FIXED | Game keys cite `game.js:928-957` with `MOVE_CODES`. |
| codebase_details-2-6 | FIXED | `closeOthers` at `main.js:1301`. |
| codebase_details-2-7 | FIXED | CUJ 6: `goThere` `:1272-1281`, `beginVisit` `:1282-1288`. |
| codebase_details-2-8 | FIXED | Buttons at `guide.js:284-288`. |
| codebase_details-2-9 | FIXED | Calendar SVG at `calendar.js:99`. |
| codebase_details-2-10 | FIXED | `.hud-foot` is 14 px italic, `var(--text-2)`, as `.fc .fc-foot` (`festas.css:18`). |
| codebase_details-2-11 | FIXED | Budgets: one paragraph on the overlapping globs and how to sum the rows. |
| codebase_details-2-12 | FIXED | Phase 0 lists `notes` (`feature_list.json:1344`), may be empty. |
| codebase_details-2-13 | FIXED (scope cut) | The probe-loop line went with the phone-l probe. |

## Found during resolution (not in the review)

*   Under `hud`, the calendar's `show()` would still call `onOpen`
    (`closeOthers`) in walk, which closes the map place card and the search
    under a walk. The spec now skips `onOpen` under `hud`; the `onSheet`
    rule covers map mode.
*   The guide's walk menu item had no `onPress`. Added.
*   `check-calendar-ui.mjs` reads card nodes under `#calendar`
    (`:200-205`), which the sheet case moves out. The Phase 4 plan switches
    the root selector.
*   `__braga.guide.last.payload.context` already holds the sent context
    (`guide.js:370`), so Phase 2 needs no request capture in the stub.
*   The Q9 spike now writes Rev. 4, since this revision is Rev. 3.

## Noticed, not touched

*   The social M move to `e.code === 'KeyM'` fixes ru layouts but moves
    the mic key on AZERTY, where KeyM is the "," position. Social is behind
    `?social=1`, so I took it; the owner may prefer to match both.

## Not resolved

*   Q9 (the learn card scroll) stays open by design: Phase 5a finds the
    cause and writes Rev. 4.
*   Q10 (the real guide answer layout) needs an API key. Phase 0 uses a
    stub.
