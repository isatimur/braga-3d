# EGM round 4 — resolution log

**Target:** [`docs/specs/hud-one-v1.md`](../specs/hud-one-v1.md), now Rev. 5.
**Findings:** [`hud-one-v1-round4.md`](hud-one-v1-round4.md) (1 Blocker, 10 Majors, 33 Nits; 7 reopened).
**Earlier:** [`hud-one-v1-round1-resolution.md`](hud-one-v1-round1-resolution.md), [`hud-one-v1-round2-resolution.md`](hud-one-v1-round2-resolution.md), [`hud-one-v1-round3-resolution.md`](hud-one-v1-round3-resolution.md).
**Date:** 2026-11-30.

I checked each finding against the code on `feat/hud-integration` before I
fixed it. Every Blocker and Major holds. One Nit is contested. Where a
problem has reopened more than once, I cut it rather than patch it again.

## Counts

| Severity | Fixed | Contested |
| --- | --- | --- |
| Blocker | 1 | 0 |
| Major | 10 | 0 |
| Nit | 33 | 1 |

The Nit table has 34 rows, one per id heading in the review; the
review's count of 33 merges two of them.

## Scope cut in Rev. 5

*   **Map `-all` rows are report-only.** The map-row measure reopened in
    rounds 2, 3 and 4. `measure` has no occlusion test, so no geometry
    scope can tell a legacy target under a sheet from a live one. Now
    `map-guide-all` and `map-calendar-all` never join `--zero` (`--zero`
    refuses names that start with `map`), and the `scope` argument is gone.
    Map sheets are gated by narrow assertions instead: `map-guide`,
    `map-calendar` and `map-caderneta` run `common` over the HUD roots only
    (`probe` with `page: false`, `check-hud.mjs:388`, as
    `gateMapCaderneta` does at `:1459`), plus `LEGACY_PANELS === null`.
*   **Game mode in G1** becomes "no new outside target" against a Phase 0
    baseline (`phase-0-game.json`). No finding is about game mode, and
    `game-hud.js:115` keeps its root in `<body>`. Moving game nodes is a
    Non-Goal.
*   **The bot bubble assertion** in `chat` is dropped. Bots speak on a
    30 s timer from a random start (`social-dev-server.mjs:299`, `:324`)
    and only within 30 m. `check-social.mjs` step b covers bubbles. Now a
    Non-Goal.
*   **`-all` states in gate mode.** They no longer join `GATE_STATES`.
    Phase 8 gates G8 through the report command with `--zero`, which
    already exits 1, so `runGate` needs no new branch for them.

## Defaults taken (owner: "don't ask, take defaults")

*   Blocker fix: option (a), the panel is never appended under `hud`, as
    the Caderneta does. The tool drops `aria-controls` under `hud`.
*   `style.css:2374` (the phone-l `.callout-acts` wrap) is deleted in
    Phase 8; the generic rule covers it.
*   The arrow keys stop at `#hud-sheets` through the existing map key
    guard (`main.js:1758`).
*   F17 is defined (edge classes and a mask), not cut.
*   R10 fallback: the festas menu note moves to `main.js`.

## Blocker

| Id | Result | Where / why |
| --- | --- | --- |
| design_critic-4-1 (also implementation_readiness-4-1) | FIXED | The guide › "The panel is never in `<body>` under `hud`": `document.body.append(panel)` (`guide.js:146`) runs only without `hud`; `hud.open` makes no anchor for a detached node (`hud.js:410`), so `hud.close` takes `o.el.remove()` (`:445`) on every close. The tool has no `aria-controls` under `hud`. Phase 2 gate: zero `.guide-sheet`, `.guide-input`, `.guide-log` after load, ×, Esc; exactly one `.guide-sheet` inside `#hud-sheets` while open. |

## Majors

| Id | Result | Where / why |
| --- | --- | --- |
| implementation_readiness-4-3 (also design_critic-4-4; reopens ir-1-8, cd-3-2) | FIXED | Phase 3 lists `game-hud.js:247-248` (`settings`, 20 and 30) and `walk.js:499` (`settings`, 30) with their arguments. A `menuModel` fixture built from the callers table, with the expected walk and game groups. Confirmed: both calls pass no `group` or `order` today. |
| design_critic-4-3 (reopens ir-3-1, ir-2-19 in part) | FIXED (scope cut) | G1 game part: "no new outside target". Phase 0 records `phase-0-game.json` with the same query `gateUrl` gives `game` (`hud=2&report=1`, `:299`); Phase 8's `gateGame` compares against it. No game entry can stop a phase. |
| structural-4-2 (reopens ir-3-1) | FIXED | Phase 0 "Gate mode, map states" states the probe roots once: `map`, `map-place` whole body (`page: true`, as today); `map-caderneta`, `map-guide`, `map-calendar` HUD roots (`page: false`). `gateUrl` and `runGate` dispatch named. `isWalkState` change noted as equal to today for `map-caderneta`. |
| implementation_readiness-4-2 (reopens ir-3-1) | FIXED (scope cut) | Map `-all` rows report-only (G8, Phase gates item 4, R14). The `over` pairing problem is gone with the `scope` argument. |
| structural-4-3 (also design_critic-4-8; reopens dc-3-3) | FIXED | Order: the rule ("every earlier phase that edits a file it edits") and a table with the shared files per phase. Every code phase edits `check-hud.mjs`, so the chain is linear: 6 ← 0–5, 5a; 7 ← 0–6. Rollback reverts later phases newest first; reverting one phase alone needs manual conflict work and is not the plan. |
| structural-4-4 (also implementation_readiness-4-6, -4-12) | FIXED | F17: the `edges()` code (`scrollWidth > clientWidth + 1`, `is-scroll-start`, `is-scroll-end`), three `mask-image` rules, and `roomBtn.parentElement.prepend(roomBtn, inviteEl)` under `hud`; Phase 7 `chat` asserts both. F16: the `walk` gate asserts `.walk-exit` text is `MAP[lang]`; the legacy branch is a code-review item, since check-hud never runs without `hud=2`. |
| design_critic-4-2 | FIXED | The existing mechanism is `social-dev-server.mjs --bots N` (used by `check-walk.mjs --social-bots`, `:587-620`); check-hud already spawns that server (`:197`). From Phase 7 `startSocial` adds `--bots 3` in gate mode only; `gateChat` teleports to `walk.probe.start` and waits for `state.shown > 0`. Tag assertions are structural (`DIV`, no `tabindex`, bubble child kept, not in the `measure` targets). The bubble timing check is a Non-Goal. Zero line relabelled: `walk-all` is regression only; F9 by `chat`, F11 by `mission-daily`. |
| implementation_readiness-4-4 (reopens ir-3-5 in part) | FIXED | Phase 0: `urlFor` branch for `-all` (map route with `#place=se-braga`); one `enter` branch per state; "no entry" is the existing `{ skipped: 'state not reached' }` (`:253`); `map-calendar-all` is one row with the first card shown; `guide-all` detects `.guide-fab` in the document; `measure({ touch, outside })` as one object; gate mode: `-all` states stay out of `GATE_STATES`, and Phase 8 gates through `--report --zero`. |
| implementation_readiness-4-5 | FIXED | Guide and calendar sheet CSS as exact rules, modelled on `caderneta.css:7-40` (opaque `#1a1510`, `--text`, `--text-2`, `--line`, `--gold`, 44 px targets). Found in the check: check-hud [3] fails sheet-body text under 14 px (`smallBody`, `check-hud.mjs:457`), so the spec's "≥ 12 px" was wrong for sheets; every override is now ≥ 14 px. The calendar body loses its porcelain tokens inside `#hud-sheets`, so the sheet rules set the dark ones; `!important` matches the legacy line `calendar.css:78-80`. |
| structural-4-1 | FIXED | Alternatives: entries for D10, D11, D13, D14 (two options), D15 (two options), the D5 and D7 Rev. 4 sub-decisions, the map-row scope (Rev. 3–4) and a game stop rule. |

## Nits

| Id | Result | Where / why |
| --- | --- | --- |
| codebase_details-4-1 (reopens ir-3-4) | FIXED | Phase 4: the hash path is on purpose; `__braga.select` exists (`main.js:2533`). |
| codebase_details-4-2 (also ir-4-11; reopens a round 3 change) | FIXED | `search.js:345` in Map mode and Phase 2. Round 3's move to `:344` was my error. |
| codebase_details-4-3 | FIXED | Review mark: `done` is a dialog line of the last stop (`street-missions.js:335`); `dropped` at `:286`, `:370`. |
| codebase_details-4-4 | FIXED | Non-Goals: request shape `api/guide.js:4-6`, `CONTEXT_KEYS` at `:350`; the stub cites the reply at `:7-9`. |
| codebase_details-4-5 | FIXED | CUJ 4: `learnAllowed` sets `gate.mark` (`learn.js:74`, `learn-core.js:24`); `:118` reads it. |
| codebase_details-4-6 | FIXED | Phase 0: seed script `:1364-1368`, clock `page.clock.setFixedTime` at `:1376`. |
| codebase_details-4-7 | FIXED | Icon contract: "after the map Menu rule (12 px, `--cob`, no linecap), at 16 px and `currentColor`". |
| codebase_details-4-8 | FIXED | Phase 8 deletes `style.css:2374`; `:2375` stays. |
| codebase_details-4-9 | FIXED | `OUTSIDE_EXEMPT` reuses the query's `#labels` skip (`:102`) and `exempt` (`:103`). |
| codebase_details-4-10 | FIXED | Phase 5 uses `memStorage()` (`learn.test.mjs:159`, `:170`). |
| codebase_details-4-11 | FIXED | `SOCIAL_PORT` at `:50`, busy check `:192-196`. |
| design_critic-4-5 | FIXED | Map mode: arrows (`main.js:1776-1780`) and `hashchange` (`:1008`) named as player acts; the map key guard (`:1758`) gains `#hud-sheets`; Phase 2 `map-guide` asserts ArrowRight inside the sheet keeps it open. |
| design_critic-4-6 | FIXED | G4 names the map-mode Caderneta as a behaviour change; Phase 2 adds the `LEGACY_PANELS` assertion to `map-caderneta`, with the Sé place card opened first. |
| design_critic-4-7 | FIXED | Shell change 2 and R2: the guide's G is a raw listener; the guard is `__braga.guide.open` staying false. |
| design_critic-4-9 | FIXED | Review mark: `badge.remove()` next to `chip.remove()` and `book.remove()` (`learn.js:123-124`). |
| design_critic-4-10 | FIXED | Shell change 6: a `tc[role=button]` touch rule at 44 px (`hud.css:178` is 40 px on phone-l); the announce says only "More goals: n" when only n changes, nothing when n drops to 0. |
| design_critic-4-11 | FIXED | R10 fallback: the festas note moves to `main.js` next to `festasDocLoad` (`main.js:1568-1569`). The phrase book button reuses `.cad-btn`, so `caderneta.css` does not grow. |
| implementation_readiness-4-7 | FIXED | Social: `createElement(onTag ? 'button' : 'div')`; `social.js:262` passes `onTag: hud ? null : …`. |
| implementation_readiness-4-8 | FIXED | `.hud-foot` selector is `#hud-sheets .hud-sheet-body .hud-foot` (one id, two classes), with the specificity reason. |
| implementation_readiness-4-9 | FIXED | `feedWords` counts a key that rejoins `known` (`fresh`); a reload test case added. |
| implementation_readiness-4-10 | FIXED | Phase 5: "none when reviewed" dropped; every state runs unreviewed; `needsMark` unit cases cover the reviewed case. |
| implementation_readiness-4-13 | FIXED | Phase 1: `check-social.mjs` step d (its server has `--open-talk`, so voice is on) dispatches `{ code: 'KeyM', key: 'ь' }` and expects `defaultPrevented`, and `{ code: 'KeyN', key: 'm' }` expects not. The `chat` state in check-hud cannot test it: its open room has no voice caps (`social-dev-server.mjs:171`). |
| implementation_readiness-4-14 | FIXED | Phase 0: `runFestas` calls `waitPage(page, 'talk')` for `mission-daily`, which adds the `__braga.missions` wait (`:156`). |
| implementation_readiness-4-15 | FIXED | Phase 0 and 5: `caderneta-learn` and `festas-find-learn` wait 30 s for `__braga.learn`. |
| implementation_readiness-4-16 | FIXED | D3: `play-mobile-v2.md` stays unedited; the `main.js:140` comment goes with its line in Phase 1. |
| implementation_readiness-4-17 | FIXED | Phase 5a fallback adds `focus: false` to `hud.open('learn', …)` at `learn.js:145` (today no `focus`, so walk focuses, `hud.js:432`). |
| structural-4-5 | FIXED | A note above the Risks table on the R3/R4 gap. |
| structural-4-6 | FIXED | G2, G3, G5 and G6 each have a "Measure:" line. |
| structural-4-7 | FIXED | A caption above the diagram: three independent lists. |
| structural-4-8 | FIXED | Shell table: `kbdSeen`/`state.keyClashes`, the menu `maxHeight` and scroll, and the `hud.css` classes. |
| structural-4-9 | FIXED (partly) | A citation convention in the header (links in the header, code spans in the body); the bare `play-mobile-v1.md:77` cites are now code spans. |
| structural-4-10 | FIXED | The long lines at the footer rule, the Keys game line and the Caderneta Words button are rewrapped. |
| structural-4-11 | CONTESTED | Strings stays after Detailed Implementation. It is a reference table that the phases cite by name ("the Phase 3 rows of the Strings table"), and moving it shifts every line cite that the four review logs hold. No reader loses anything: each phase names its own rows. |
| structural-4-12 | FIXED | R11 Phase column reads 1–8. |

## Found during resolution (not in the review)

*   check-hud [3] requires sheet-body text of 14 px or more
    (`check-hud.mjs:457`), not 12 px. The guide and calendar sheet rules
    now meet 14 px; G8's map-sheet line says so.
*   The calendar body loses the porcelain tokens of `.calendar`
    (`calendar.css:15-17`) inside `#hud-sheets`. Without the new sheet
    rules it would show white rows on dark glass.
*   The `chat` gate's open room has no voice (`social-dev-server.mjs:171`
    without `--open-talk`), so the KeyM test belongs in `check-social.mjs`.

## Noticed, not touched

*   `design_draft.md` is still an untracked file in this worktree. Not
    part of this round; not committed.

## Not resolved

*   Q9 (the learn card scroll) stays open by design: Phase 5a finds the
    cause and writes Rev. 6.
*   Q10 (the real guide answer layout) needs an API key. Phase 0 uses a
    stub.
*   Assumption to check in Phase 7: the bots' loops around
    `walk.probe.start` bring at least one tag on screen within 10 s at
    every size. If not, the wait fails, and Phase 7 moves the teleport
    point or the yaw; the tag assertions themselves are structural.
