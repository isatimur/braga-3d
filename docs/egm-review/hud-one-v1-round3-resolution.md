# EGM round 3 — resolution log

**Target:** [`docs/specs/hud-one-v1.md`](../specs/hud-one-v1.md), now Rev. 4.
**Findings:** [`hud-one-v1-round3.md`](hud-one-v1-round3.md) (1 Blocker, 15 Majors, 22 Nits; 8 reopened).
**Earlier:** [`hud-one-v1-round1-resolution.md`](hud-one-v1-round1-resolution.md), [`hud-one-v1-round2-resolution.md`](hud-one-v1-round2-resolution.md).
**Date:** 2026-11-30.

I checked each finding against the code on `feat/hud-integration` before I
fixed it. Every finding holds; none is contested. Where a rule was hard to
check, I narrowed it to what the code can check, or cut it.

## Counts

| Severity | Fixed | Contested |
| --- | --- | --- |
| Blocker | 1 | 0 |
| Major | 15 | 0 |
| Nit | 22 | 0 |

implementation_readiness-3-16 (Nit) was settled by the review and stays
settled: Q9's spike now writes Rev. 5, since this revision is Rev. 4.

## Scope cut in Rev. 4

*   **Social name tags hide behind slots and sheets** (Rev. 3, Social).
    Each tag holds the remote player's chat bubble
    (`social-avatars.js:52`), so a hidden tag drops a chat line
    (design_critic-3-4), and the rule needed box caches, a
    `ResizeObserver` and an owner (implementation_readiness-3-15). Now a
    Non-Goal; new default D14. Under `hud` the tags are still not targets
    (D8), and their layer sits under `#hud` (z 29, `social.css:240`).
    Risk R3 goes with it; Phase 7 no longer depends on `onSheet`.
*   **Map rows of the report measure.** The legacy map header, search and
    Places list are a Non-Goal, so map rows now count only faults inside
    `#hud-sheets` and have no `outside` column.

## New defaults (owner: "don't ask, take defaults")

Each is in the spec's "Decisions (defaults) and Open Questions", with
options.

*   **D5 (amended):** the Caderneta's "Phrase book" button shows in walk
    mode only.
*   **D7 (amended):** the review suffix goes on the learn mission's title,
    goal, ask, done and dropped lines, not on the Give up button label.
*   **D14 (new):** social name tags and their chat bubbles always show;
    the layer stays under `#hud`.
*   **D15 (new):** under `hud` the place card action row wraps, so "Walk
    there" moves to a second row inside the card.

## Blocker

| Id | Result | Where / why |
| --- | --- | --- |
| implementation_readiness-3-1 (reopens ir-2-1, ir-2-19) | FIXED | G1, G8, Phase gates item 4, Phase 0 "G1 measure", R14. `measure` takes a `scope`: walk and game rows read the whole page and compute `outside`; map rows (name starts with `map`) count `small`, `tiny`, `offscreen` only inside `#hud-sheets`, `over` when either node is inside, and `outside` is `null`. `--zero` checks `outside` on walk and game rows only. Exemptions: `OUTSIDE_EXEMPT = '.attribution, #labels'`. Phase 0 must map every walk `outside` entry to a fixing phase, or stop for a revision. |

## Majors

| Id | Result | Where / why |
| --- | --- | --- |
| design_critic-3-1 (reopens ir-1-1) | FIXED | Content joins › Caderneta → phrase book: `hasPhraseBook: () => !!learn && hud.mode === 'walk'`, with the cause (`main.js:1521-1531`, `onExit` `:1537-1546` keeps `learn`, `:2166`). D5 amended. Phase 5 gate: `caderneta` and `map-caderneta` show no `.cad-phrasebook`. |
| design_critic-3-2 | FIXED (narrowed) | G4 now covers exactly what `closeOthers` closes: `LEGACY_PANELS = '#callout.is-open, #detail.is-open, #route-panel.is-open, #search.is-open'`. The Places list `.side`, the layers panel, the share and atmosphere popovers and `#tools-sheet` are named as not panels. The measure is `document.querySelector(LEGACY_PANELS) === null` while `openId` is set, in `map-guide` and `map-calendar`; R1 uses it. |
| design_critic-3-3 (reopens structural-1-1) | FIXED | Order: a per-phase "Depends on" table (1←0; 2←0,1; 3←2; 4←2,3; 5←3,4; 5a←0; 6←5a; 7←2,3; 8←0–7) with the reason per row. The rollback rule reads it; the per-risk column is gone. |
| design_critic-3-4 | FIXED (scope cut) | Tag hiding is a Non-Goal (D14), so no bubble is lost and no layout read runs. The `chat` gate asserts no `.social-tag` is a button, focusable or in the target query, and that a bot bubble shows. |
| structural-3-1 (reopens ir-2-3) | FIXED | Engine rule: "three new keys plus the existing `Город`", with the shared-translation note; Strings repeats it. |
| structural-3-2 (reopens structural-2-6) | FIXED | Strings is a reference with a "Phase" column (3, 3, 3, 5, 7); reused keys name their first phase. Phases 3, 5 and 7 each list their own `ui.js` rows. |
| implementation_readiness-3-2 | FIXED | G1 and Phase 0: `OUTSIDE_EXEMPT = '.attribution, #labels'`. Confirmed in code: `.attribution` is visible in every mode (`style.css:830-848`, no walk rule hides it); `#labels` is `aria-hidden` and already skipped. |
| implementation_readiness-3-3 | FIXED | The guide: the `setOpen` body for both branches as code, with "as today" lines marked; `fab` is `null` under `hud` and its and `closeBtn`'s listeners attach only when the node exists; `is-guide-open`, `refreshSuggestions(true)`, `stopListening(true)` and `speechSynthesis.cancel()` still run; `focus: focus && !coarse ? input : false`, so `ask()`'s `focus: false` holds; the panel keeps `id="guide"` and drops `role` and `aria-labelledby`. |
| implementation_readiness-3-4 (reopens ir-2-12) | FIXED | Phase 4: `ROOT` and `calOpen()`; every site named (`:139-143`, `:142`, `:156`, `:187`, `:190-192`, `:200-205`, `:221`, `:228`, `:276`, `:280`); header `:14`; `#tools-toggle` on every size as today; step 9 keeps `location.hash = 'place=se-braga'` (no `__braga.select`); Steps 2–10 run under `hud=2`. Phase gates item 2 runs `check-calendar-ui.mjs` twice from Phase 4: without `--query` and with `--query hud=2`. |
| implementation_readiness-3-5 (reopens ir-2-1, in part) | FIXED | Phase 0: a gate state table (`STATE_FLAGS`) with route, extra query and context for `festas-find-guide`, `guide`, `map-guide`, `walk-menu-learn`, `calendar`, `map-calendar`, `festas-find-learn`, `caderneta-learn`, `mission-daily`. New names replace `festas-find` and `caderneta` with `learn=1`, so no name has two flag sets. `isWalkState` becomes "not `map…`, not `game`". `-all` states open their own context in report mode too, as `runFestas` does. |
| implementation_readiness-3-6 | FIXED | Review mark: the exact transform as code over `['title', 'goal', 'ask', 'done', 'dropped']` × `['pt', 'en', 'ru']` with `data.ui.badge_unreviewed[k]`; `goal` included; `giveup` excluded (a button label); the `street-missions.js` display sites cited. D7 amended. |
| implementation_readiness-3-7 (reopens dc-2-6) | FIXED | Review mark: four callers and their keys: card `['g:' + id]`, book `store.list()`, review `[session.keys[session.i]]` and the done screen `session.keys`, errand `[]`. `learn.test.mjs` adds the empty-keys case. |
| implementation_readiness-3-8 | FIXED | Phase 8: rules with selectors (`.tools-sheet .tool`, `.tools-close`, `.tools-group-title`, `.callout-acts`, `#callout-walk`); method wrap (D15); "on touch" is the existing `@media (pointer: coarse)` block of `html[data-hud]` rules (`style.css:2318-2336`); Close 34 → 44 px; the `map` gate clicks `#tools-toggle` first; `map-place` checks the `#callout-walk` box inside `#callout`. |
| codebase_details-3-1 | FIXED | CUJ 5 Given: no set objective live; the Then adds the "+2 then +1" case. Phase 7 gate reads `S` from a new `hud.state.kinds` and expects `+${1 + S}`; it injects `check-set` only when `S` is 0. |
| codebase_details-3-2 | FIXED | Changes to the shell 3: an icon contract (`.hud-menu-icon` 20 px box; `svg` 16 px, `fill: none`, `stroke: currentColor`, `stroke-width: 1.4`, the look of `.tools-sheet .mode-btn svg`, `style.css:260`). The phrase book icon is now a whole 16-unit `<svg>` string (`BOOK_ICON`). Phase 3 lists the `hud.css` rules and each caller's `group`, `order`, `icon`. |

## Nits

| Id | Result | Where / why |
| --- | --- | --- |
| design_critic-3-5 | FIXED | `feedWords` dedupes by `normPt` inside a call (`seen`); the first key in `words()` order wins; the limit for keys stored by an earlier call is stated; phrases follow only through a Look. Test case added. |
| design_critic-3-6 | FIXED | D3 and Phase 1 say this spec supersedes play-mobile-v2 §6.6 and §6.7 on `keyG`, with the six line cites. |
| design_critic-3-7 | FIXED | R13 rewritten: `stopPropagation`, not `stopImmediatePropagation`; all three are capture listeners on `window`; the guard is the early return under `hud` and `open` false after `onClose`. Phase 2 and 4 gates press Esc once. |
| design_critic-3-8 | FIXED | Shell change 6: `tc.onkeydown` for Enter and Space wherever `tc` gets `role=button`; cleared with `onclick`. Phase 7 gate presses Enter. |
| structural-3-3 | FIXED | Decisions intro: no Q1–Q8; the audit's eight points became D1–D8; Q9 and Q10 keep their numbers. |
| structural-3-4 | FIXED | Heading "The guide (Phases 1–2)" with a line on which phase adds what. |
| structural-3-5 | FIXED | R4 and R3 rows removed; the Change log (Rev. 4) records both. |
| structural-3-6 | FIXED | The "Without `hud=2`" line is its own paragraph after a blank line. |
| structural-3-7 | FIXED | `## Strings` is an H2. |
| implementation_readiness-3-9 | FIXED | Map mode: `closeSheet` is a function declaration (hoisted), with the TDZ reason (`main.js:914` before `:1301`). |
| implementation_readiness-3-10 | FIXED | Shell change 2: `keyClashes` is asserted at the end of `festas-find-guide`, as Phase 1 says. |
| implementation_readiness-3-11 | FIXED | Phase 2: the button text is `` `${t('Показать на карте')}: Sé de Braga` `` (en "Show on the map: …", `guide.js:286`). |
| implementation_readiness-3-12 | FIXED | Shell change 6: the announce appends `'. ' + t('Ещё целей: {n}').replace('{n}', String(n))` when n > 0. |
| implementation_readiness-3-13 | FIXED | The calendar: `show()` under `hud` passes `focus` to `hud.open` and skips its own focus line (`calendar.js:217`). |
| implementation_readiness-3-14 | FIXED | Content joins and Phase 5: the `syncWords` hook goes into the `createFestas` `onEvent` at `main.js:1535`; `festasEmit` stays, because the Caderneta shares it. |
| implementation_readiness-3-15 | FIXED (scope cut) | No tag-hide logic remains (D14). |
| codebase_details-3-3 | FIXED | CUJ 4: the footer stays because `unreviewed=1` sets `gate.mark`; `needsMark` keeps it once learn's text is reviewed. |
| codebase_details-3-4 | FIXED | `syncWords` calls `drawBook()` when the book is open, since `refreshBook` returns early on an unchanged due count. |
| codebase_details-3-5 | FIXED | Shell change 6: the sentence now says `set` and `clear` call `renderObjective` when the map changes, with the two early returns cited. |
| codebase_details-3-6 (reopens cd-2-5) | FIXED | Keys: `MOVE_CODES` defined at `game.js:33`, read at `:957`. |
| codebase_details-3-7 | FIXED | D3 scoped to `hud`; the legacy G rule stated beside it. |
| codebase_details-3-8 | FIXED | Shell change 7 and Phase 5: the calendar card has no footer in ru (`calendar.js:205`); the Phase 5 gate asserts zero in ru for `calendar`. |

## Found during resolution (not in the review)

*   The Phase 1 gate checked "`.guide` stays hidden". From Phase 2 the
    panel under `hud` is `.guide-sheet`, so the regression run would pass
    without testing. It now reads `__braga.guide.open === false`.
*   Under `hud` the place card buttons and × are already 44 px on touch
    (`style.css:2332-2334`). Phase 8 needs only the wrap for F13; the
    finding's "Close at 34 px" is the map Menu × (`.tools-close`,
    `style.css:242`), now fixed in Phase 8.
*   The calendar gate states used São João, a June entry, with no pinned
    date. They now pin `now=2026-11-27T12:00` as `check-calendar-ui.mjs`
    does and use the Natal 2026 card.
*   `search.js` `open()` is at `:344`, not `:345`.
*   `hud.close` already returns focus to the opener (`hud.js:454-455`), so
    the guide's `fab.focus` path stays legacy-only.

## Noticed, not touched

*   `design_draft.md` is an untracked file in this worktree. It is not
    part of this round; I did not commit it.
*   Today's `onTap` objective chip (`hud.js:318-322`) already lacks
    Enter and Space. Phase 7 fixes it with the "+n" chip; no code changed
    in this round.

## Not resolved

*   Q9 (the learn card scroll) stays open by design: Phase 5a finds the
    cause and writes Rev. 5.
*   Q10 (the real guide answer layout) needs an API key. Phase 0 uses a
    stub.
