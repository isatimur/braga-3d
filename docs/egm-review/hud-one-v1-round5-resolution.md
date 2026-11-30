# EGM round 5 — resolution log

**Target:** [`docs/specs/hud-one-v1.md`](../specs/hud-one-v1.md), now Rev. 5.1, accepted at the EGM cap (5 rounds).
**Findings:** [`hud-one-v1-round5.md`](hud-one-v1-round5.md) (1 Blocker, 5 Majors, 15 Nits; 5 reopened).
**Earlier:** [`hud-one-v1-round1-resolution.md`](hud-one-v1-round1-resolution.md), [`hud-one-v1-round2-resolution.md`](hud-one-v1-round2-resolution.md), [`hud-one-v1-round3-resolution.md`](hud-one-v1-round3-resolution.md), [`hud-one-v1-round4-resolution.md`](hud-one-v1-round4-resolution.md).
**Date:** 2026-11-30.

I checked each finding against the code on `feat/hud-integration` before I
fixed it. Every Blocker and Major holds. No finding is contested. This is
the last round: the owner's default is to accept at the cap, so the spec
is now Rev. 5.1 with a "Review status" section.

## Counts

| Severity | Fixed | Contested |
| --- | --- | --- |
| Blocker | 1 | 0 |
| Major | 5 | 0 |
| Nit | 15 | 0 |

## Defaults taken (owner: "don't ask, take defaults")

*   Blocker rule: the top-layer rule, not "hide `rc`". See below.
*   Scrollers: each sheet keeps its legacy scroller (`.guide-log`,
    `.calendar-body`), by CSS. The guide gets one extra JS line for the
    short-sheet case; the calendar needs no JS change.
*   `openCadMenu`: tap by a new `data-menu-id` attribute, not by text.

## Blocker

| Id | Result | Where / why |
| --- | --- | --- |
| implementation_readiness-5-1 (reopens design_critic-1-3) | FIXED | Changes to the shell 3, "The top-layer rule". Confirmed: the menu is right-aligned under `tr` (`hud.js:505-507`, `min-width: 200px`, `hud.css:611`) and Rev. 5 only capped its height, so it lies over `rc`; `measure` and `probe` have no occlusion test. The rule: `#hud-menu` is a top-layer popover; a tap inside its box reaches the menu, and a press outside closes it (`hud.js:525`), so a target under it cannot take a tap. Both overlap loops (`check-hud.mjs:105-111`, `:418-424`) skip a pair when exactly one target is inside `#hud-menu:popover-open`. `gateMenu` (Phase 3) proves the claim at every size: for each HUD target the menu box meets by more than 4×4 px, `elementFromPoint` at the centre of the shared box is inside `#hud-menu`. F14 row, G8, Phase 3 file list and its zero line updated. |

Why not "hide `rc` while the menu is open": the menu also reaches `br`
and, on phone-p, the right part of a tappable `tc` (row 2, full width). A
one-slot rule would leave `walk-menu-all` non-zero; a three-slot rule makes
the screen jump on every menu open. The top-layer rule covers every size
with one line in each loop and keeps the slots still. Recorded under
Alternatives Considered.

## Majors

| Id | Result | Where / why |
| --- | --- | --- |
| design_critic-5-1 (with implementation_readiness-5-3) | FIXED | The guide, CSS. Confirmed: `scrollDown()` writes `log.scrollTop` (`guide.js:252-254`), and Rev. 5 made the log `overflow: visible`. Now `.hud-sheet-body:has(> .guide-sheet)` is a flex column, `.guide-sheet` fills it, `.guide-log` is `flex: 1 1 0; min-height: 96px; overflow-y: auto`; the chips are one sideways row, so the form stays in view. For a short sheet (phone-p peek after a drag), `scrollDown()` also scrolls the sheet body under `hud` (`panel.parentElement`, null while detached). Phase 2 gate: after two stub answers, the log is `overflow-y: auto`, the last `.guide-a` meets the log box, and `.guide-input` lies inside the sheet body. |
| design_critic-5-2 (with implementation_readiness-5-3) | FIXED | The calendar, CSS. Confirmed: resets at `calendar.js:148`, `:207`; Rev. 5 made the body `overflow: visible`. Now `.hud-sheet-body:has(> .calendar-sheet)` is a flex column and `.calendar-sheet` is `flex: 1 1 0; min-height: 0; overflow-y: auto`, as legacy `calendar.css:42`. The resets work with no JS change; the Phase 4 file list says so. Gate (both calendar states, every size, phone-p at peek): scroll to the end, open the last item, `scrollTop === 0`, "Back to list" and the card `h3` inside the sheet box; "Back to list" resets to 0 again. |
| implementation_readiness-5-2 (reopens implementation_readiness-3-11) | FIXED | Phase 2 `map-guide`. Confirmed: `guide.js:286` uses the localized name (en "Braga Cathedral", `src/locales/en.js:20`; ru "Собор Браги", `data/landmarks.json:235`). The gate clicks the first `.guide-acts button` whose text starts with `SHOW_ON_MAP[lang]` (`src/locales/ui.js:270`). |
| codebase_details-5-1 (reopens design_critic-4-10) | FIXED | Changes to the shell 6 and Phase 7. Confirmed: `hud.css:186` sets 44 px on phone-l, `:179-181` 48 px elsewhere; `:178` (40 px) is the non-button `tc`. The claim is corrected and the redundant rule is dropped from the shell table and Phase 7; the "≥ 44 px on touch" gate check stays. |
| codebase_details-5-2 | FIXED | Phase 3 `check-hud.mjs`. Confirmed: `openCadMenu` taps `:nth-child(${i + 1})` (`:1341`). Phase 3 adds `data-menu-id` to each menu button (`openMenu`), and `openCadMenu` taps `#hud-menu [data-menu-id="caderneta"]` (the item id at `caderneta.js:47`). The other menu sites match by text (`:1094`, `:1295`, `:1410`) or take the last game item (`:1222`), which stays `game-help`. |

## Nits

| Id | Result | Where / why |
| --- | --- | --- |
| design_critic-5-3 | FIXED | Phase 5 test: the `known` Set is built as `createLearn` builds it and passed to a fresh `createStore` (`learn-core.js:191-205` only reads it). |
| implementation_readiness-5-4 | FIXED | Phase gates item 4: `--zero` lists are cumulative, with a per-phase table. |
| implementation_readiness-5-5 | FIXED | G3: `walk-menu-all` zero from Phase 3, `walk-all` from Phase 7. |
| implementation_readiness-5-6 | FIXED | Phase 0 expects F1–F8; F9 needs bots, which report mode does not start; `chat` proves the fix in Phase 7. |
| implementation_readiness-5-7 | FIXED | Exact rules for `.hud-menu-item` (flex), `.hud-menu-icon`, `.hud-menu-group` (12 px), `.hud-menu-note` (13 px) and `.hud-objective-more` (13 px, `--gold`). |
| implementation_readiness-5-8 | FIXED | F17 code anchored after `social.js:380` (`chat` at `:360`); `offLayout = hud.onLayout(edges)`, called in social's `dispose` (`:1642`). |
| implementation_readiness-5-9 | FIXED | The announce keeps `const prev = objShown` before `objShown = null` (`hud.js:303`) and names `same`. |
| implementation_readiness-5-10 | FIXED | Phase 6 names `#hud-sheets .learn-word-pt, #hud-sheets .learn-title { font-family: var(--sans); }` (serif today at `learn.css:37`, `:39`). |
| codebase_details-5-3 | FIXED | `hud.js:446`; `check-hud.mjs:392` (three sites); `caderneta.js:290-295`; `social-dev-server.mjs:325`. |
| codebase_details-5-4 (reopens structural-4-3) | FIXED | Order table, Phase 5 row: `main.js` (1, 2). |
| codebase_details-5-5 | FIXED | `.hud-foot` specificity list adds `#hud-sheets .fc-foot` (`caderneta.css:51`). |
| codebase_details-5-6 | FIXED | Social: "Today `createAvatars` always makes a `<button>` … Phase 7 makes it key on `onTag`". |
| structural-5-1 | FIXED | `'p:' + id` rewrapped onto one line. |
| structural-5-2 | FIXED | Change log Rev. 4: "R3 (name tags, D14) and R4 (the lazy calendar chunk)". |
| structural-5-3 (reopens structural-4-3) | FIXED | Order table, Phase 8: "0–7 (not 5a)". |

## Found during resolution (not in the review)

*   The menu overlap is not only with `rc`: the menu box also reaches `br`
    and, on phone-p, a tappable `tc`. This decided the Blocker rule.
*   The gate's `probe` [2] has the same pair loop as the report's
    `measure`, so `walk-menu-learn` would fail [2] too. The rule goes in
    both loops.
*   With 44 px chips that wrap, the guide's question chips alone could
    fill a phone-l panel. They become one sideways row under `hud`.

## Noticed, not touched

*   `design_draft.md` is still an untracked file in this worktree. Not
    committed.

## Not resolved

*   Q9 (the learn card scroll) stays open by design: Phase 5a writes
    Rev. 6.
*   Q10 (the real guide answer layout) needs the owner's API key.
*   structural-4-11 stays contested (round 4 log).
*   Not proven on paper: the top-layer rule, the two scrollers and the
    Phase 7 bot timing each rest on a gate assertion that runs only when
    its phase is built.
