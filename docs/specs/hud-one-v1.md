# One HUD for every feature (braga-066)

*   **Author:** Timur Isachenko
*   **Status:** Rev. 7 — complete. Phases 0–8 are built and gated
    (2026-12-01). `hud_default` is still off for every city. See Review
    status.
*   **Date:** 2026-11-30 (Rev. 7: 2026-12-01)
*   **Predecessor:** [`docs/specs/hud-integration.md`](hud-integration.md)
    (audit, commit ffc0b61, findings F1–F21). The audit's screenshots in
    `/tmp/hud-audit/` do not last; Phase 0 writes the lasting baseline to
    `docs/evidence/hud-one-v1/`.
*   **Builds on:** [`play-mobile-v1.md`](play-mobile-v1.md) Rev. 5.1 (HUD v2
    shell), [`play-mobile-v2.md`](play-mobile-v2.md) Rev. 5.1 (festas),
    [`learn-v1.md`](learn-v1.md) (learn store and review mark).
*   **Review:** [`docs/egm-review/hud-one-v1-round1.md`](../egm-review/hud-one-v1-round1.md),
    resolved in [`hud-one-v1-round1-resolution.md`](../egm-review/hud-one-v1-round1-resolution.md);
    round 2 [`hud-one-v1-round2.md`](../egm-review/hud-one-v1-round2.md),
    resolved in [`hud-one-v1-round2-resolution.md`](../egm-review/hud-one-v1-round2-resolution.md);
    round 3 [`hud-one-v1-round3.md`](../egm-review/hud-one-v1-round3.md),
    resolved in [`hud-one-v1-round3-resolution.md`](../egm-review/hud-one-v1-round3-resolution.md);
    round 4 [`hud-one-v1-round4.md`](../egm-review/hud-one-v1-round4.md),
    resolved in [`hud-one-v1-round4-resolution.md`](../egm-review/hud-one-v1-round4-resolution.md);
    round 5 [`hud-one-v1-round5.md`](../egm-review/hud-one-v1-round5.md),
    resolved in [`hud-one-v1-round5-resolution.md`](../egm-review/hud-one-v1-round5-resolution.md).
*   **Citations:** the header links documents; the body cites code and
    docs as code spans, `file:line`.

## Change log

| Rev. | Date | Change |
| --- | --- | --- |
| 1 | 2026-11-30 | First draft from the audit. |
| 2 | 2026-11-30 | EGM round 1: the plan uses the real HUD API (`hud.open`, `hud.close`, `hud.say`, `SHEET_MODES`); no Braga table in the engine shell; the guide has no key in walk; the word feed fits the learn store and backfills; "Go there" hides in walk; F1–F21 defined; Risks & Mitigations; per-phase gates, bundle and phone-l baselines; Q9 is its own spike; nine phases. |
| 3 | 2026-11-30 | EGM round 2. Smaller scope: the Caderneta ↔ calendar cross-links, the lazy calendar chunk and the phone-l budget move to Non-Goals. The guide answer no longer moves the map under `hud`; in walk the guide sends the walker's position. Exact contracts for `feedWords`, the calendar `onClose`, the "+n" redraw, `--zero` and the `-all` report states. The shell may call `t()` for its own chrome. Keys table fixed (social M by `e.code`). |
| 4 | 2026-11-30 | EGM round 3. The report measure is scoped: `outside` only in walk and game rows, with the exemption list `OUTSIDE_EXEMPT`; map rows count faults inside `#hud-sheets` only. G4 names its panels (`LEGACY_PANELS`). Scope cut: social name tags no longer hide behind slots (D14), so risk R3 (name tags behind slots) goes. Exact bodies for the guide `setOpen` and the calendar sheet focus; every `check-calendar-ui.mjs` site for `hud=2`; named gate states with their flags, seed, clock and routing; a per-phase "Depends on" list; a menu icon contract; Phase 8 selectors and method. The Caderneta phrase book button shows in walk only. Risk rows R3 (name tags, D14) and R4 (the lazy calendar chunk, dropped in Rev. 3) are removed; the numbers R5–R14 stay. The Q9 spike now writes Rev. 5. |
| 5 | 2026-11-30 | EGM round 4. Under `hud` the guide panel is never in `<body>`: it lives only inside `#hud-sheets` while open (gate assertion in Phase 2). Map `-all` report rows are report-only and never join `--zero`; the `scope` argument of `measure` is gone. Map sheets are gated by narrow assertions over the HUD roots (`map-guide`, `map-calendar`, `map-caderneta`). Game mode: G1 becomes "no new `outside` target" against the Phase 0 list. The `chat` gate gets bots from the existing `social-dev-server.mjs --bots`; the bubble timing check is dropped. The `-all` states have exact `urlFor` and `enter` branches; Phase 8 gates the walk `-all` rows through `--report --zero`, not through `GATE_STATES`. "Depends on" is filled from the file lists (the chain is linear). Concrete sheet CSS for the guide and the calendar, after the Caderneta rules. F16 and F17 have contracts and checks. Phase 3 lists `game-hud.js` and `walk.js`. The Q9 spike now writes Rev. 6. |
| 5.1 | 2026-11-30 | EGM round 5, accepted at the cap. The open walk menu is a top-layer popover: an overlap between one of its items and a target outside it is not a fault (the top-layer rule in `measure` and `probe`), and `gateMenu` proves by `elementFromPoint` that the menu takes the tap. The guide log and the calendar body stay the scrollers inside their sheets (corrected CSS and two gate steps). The `map-guide` button text uses the localized landmark name. The redundant `tc` touch rule is dropped (`hud.css:186` has it). `openCadMenu` taps by `data-menu-id`. `--zero` lists are cumulative. Review status section added. |
| 6 | 2026-11-30 | Phase 5a result (Q9 closed). The learn card opens scrolled because the shared `.hud-sheet-body` keeps its `scrollTop` from the sheet before (the book, the Caderneta, the calendar, the guide) and `hud.open` never resets it; `hud.open` also returns early for the same sheet, so a second card keeps the offset too. Not the focus (a) and not the `:has` rule (c). Phase 6 resets the body scroll in `showPanel` on a new open or a new card; no `focus: false`. Evidence: `docs/evidence/hud-one-v1/q9.md`. |
| 7 | 2026-12-01 | Phase 8 built; hud-one-v1 is complete (section Completion). The phone-p compass offset under an open place card moves from 200 px to 284 px, because the wrapped "Walk there" row makes the card taller. What remains before `hud_default`: the owner's phone test. |

## Completion (Rev. 7, 2026-12-01)

hud-one-v1 is complete. Phase 8 (F13, F16, F18 and the final gate) is
built on `feat/hud-integration`. The final gate (Phase gates item 4) with
`--zero walk-all,walk-menu-all,guide-all,calendar-all` exits 0: 72 rows, 0
failed to load, the four walk rows clean at 4 sizes x en, pt, ru. The map
`-all` rows stay report-only (G8). Evidence: `docs/evidence/hud-one-v1/phase-8.json`
and `README.md` in the same folder.

Two edits differ from the Phase 8 text:

*   The desktop place card keeps Save and Share on the photo (commit
    126a1c6). D15 reads on top of it: `html[data-hud] .callout-acts {
    flex-wrap: wrap; }` wraps only the three text buttons. At phone-p
    "Walk there" now takes a second row, so the card grows to 218 px, and
    the phone-p `html[data-hud] body.is-callout .instruments` offset moves
    from 200 px to 284 px. Without it the compass sat under the card's
    close button (`[2]` overlap in `map-place`).
*   The legacy `html[data-hud='phone-l'] .callout-acts { flex-wrap: wrap; }`
    is deleted as planned. Its `.discover-card-actions` neighbour stays.

What remains before `hud_default` can be turned on for Braga: the owner
plays Braga on a phone with `?hud=2` (map, walk, guide, calendar, learn)
and signs off. Then one commit sets `"hud_default": true` in
`cities/braga.json` (play-mobile-v1 phase 4, G1 in section 6.1). This
spec does not set it.

## Review status

Rev. 7: Phase 8 done; see Completion above.

Rev. 5.1 is accepted at the EGM cap of 5 rounds (owner default). Round 5
had 1 Blocker, 5 Majors and 15 Nits; Rev. 5.1 fixes all of them
([`hud-one-v1-round5-resolution.md`](../egm-review/hud-one-v1-round5-resolution.md)).
What stays open:

*   Open Nits: none from round 5. One earlier Nit stays contested:
    structural-4-11 (the Strings section stays after Detailed
    Implementation; round 4 log).
*   Q9 (the scrolled learn card, F12): closed in Rev. 6. The cause is the
    shared sheet body's stale `scrollTop` (`docs/evidence/hud-one-v1/q9.md`).
*   Q10 (the real guide answer layout): open. It needs the owner's API
    key; until then the gates use the Phase 0 stub.
*   Not proven by the review, checked by the phases: the top-layer rule
    rests on `gateMenu`'s `elementFromPoint` assertion (Phase 3); the
    guide and calendar scrollers rest on their new gate steps (Phases 2
    and 4); the bots' loops bring a tag on screen within 10 s (Phase 7).

--------------------------------------------------------------------------------

## Overview

HUD v2 (`?hud=2`) is the play shell for walk and game mode. It owns named
slots (`tl`, `tr`, `tc`, `rc`, `bl`, `br`, `bc`), one sheet at a time, one
toast line, one context action and one objective. These features joined it
one by one, each behind its own flag: street missions, the balcony coder
(`coder-chat`, key T), learn, festas with the Caderneta, social and the
azulejo game. History routes show only as a Caderneta section. Two features
never joined: the guide (`?guide=1`) and the calendar ("In the city",
always on). Each feature passes its own check-hud gate. With every flag on
at once, the screen is not one design.

This design routes the last two features through the HUD shell, adds menu
groups, sets one owner for each slot, key and marker, and feeds the festas
words into the phrase book. It changes no 3D scene code. Everything stays
behind `?hud=2`: no city sets `hud_default` today (`cities/*.json`), so a
default visitor sees no change. Shared files (`calendar.js`, `search.js`,
`style.css`) change only inside a `hud` branch or an `html[data-hud]`
rule. The social M key change (Phase 1) sits behind `?social=1`.

## Problem Statement

The audit drove the real app with
`?hud=2&learn=1&festas=1&unreviewed=1&social=1&guide=1` at 390×844
(phone-p), 844×390 (phone-l) and 1440×900 (desktop). Its 21 findings, in
short (full rows: audit §2):

| # | Sev | Finding | Phase |
| --- | --- | --- | --- |
| F1 | critical | The guide panel (`z-index: 3`, `guide.js:36`) lies under `#hud` (z 30). On a phone the stick covers its input and People covers its Close. | 2 |
| F2 | critical | Desktop, mouse, `guide=1`: a festa token cannot be picked up. Festas drop G (`main.js:140`, `festas.js:262`), the key chip hides with no `kbd` (`hud.js:254`), `br` is hidden on a fine pointer (`hud.css:75`). | 1 |
| F3 | high | "Ask the guide" floats over the HUD in every mode (`guide.js:115`) and covers "Stamp book" in the map Menu. | 2 |
| F4 | high | Phone-p map: the guide panel is see-through over the Places list; 8 targets of 26–36 px; 11 px footer. | 2 |
| F5 | high | The walk menu holds only Left-handed, Stamp book and Phrase book. No walk path to "In the city" or the guide. | 3 |
| F6 | high | Stamp book and In the city cover the same festivals, with two looks and no link. | 4 (one look); the link is a Non-Goal |
| F7 | medium | Two word lists: festas words never reach the phrase book. | 5 |
| F8 | medium | Three "not reviewed" markers. The red pill makes `tr` about 150 px wide; the limit is 104 px. | 3 (pill), 5 (footers) |
| F9 | medium | Social name tags pass under the top row as 22 px tap targets. | 7 (not targets); hiding them is a Non-Goal |
| F10 | medium | `ICONS['mission-talk']` and the social Chat button (`social.js:275`) draw near-identical bubbles 120 px apart. | 7 |
| F11 | medium | A running mission hides the daily task and the set count with no hint. | 7 |
| F12 | medium | The learn card opens scrolled at phone-p peek; serif word; a duplicate Close; Look stays while its card is open. | 5a (cause), 6 (fix) |
| F13 | medium | Phone-p map place card: "Walk there" is clipped. | 8 |
| F14 | low | The walk menu popover covers `rc` on phone-l. | 3 (menu fits the viewport; the top-layer rule) |
| F15 | low | Menu items have no icon and no group; `icon` is stored, not drawn (`hud.js:529-531`). | 3 |
| F16 | low | The walk exit reads "Go up"; it does not say where it goes. | 8 |
| F17 | low | The chat phrase row runs off screen with no hint; "Invite a friend" sits below the fold at People peek. | 7 |
| F18 | low | Legacy map Menu `.tool` buttons are 30 px tall on touch. | 8 |
| F19 | low | On touch, Talk (40) outranks Ride (20); Ride cannot be reached near Dona Rosa. | Non-Goal |
| F20 | info | Budgets pass in the probe. No probe covers phone-l; single phone-l frames drew 199 (walk, sheet open) and 209 (map) calls. | Non-Goal |
| F21 | info | `social.js` and the calendar UI are static imports of `main.js`. Main entry 415 152 B gzip -9. | Non-Goal |

The cost of doing nothing: the guide is unusable on phones in walk mode, a
desktop player is stuck at a festa token, and the "learn about Braga" story
is split across three places that do not know each other.

## Goals

*   G1. In walk mode, every interactive node of a feature sits in
    `#hud`, `#hud-sheets`, the HUD menu popover (`#hud-menu`) or a
    `<dialog>`. A `position: fixed` layer with `pointer-events: none` may
    stay outside (today: `.social-root`, `.social-tags`, `.learn-root`).
    Measure: no visible target from the check-hud target query
    (`check-hud.mjs:102`) lies outside those four roots, except a target
    inside `OUTSIDE_EXEMPT = '.attribution, #labels'`: the ODbL data
    credit, visible in every mode by rule (`style.css:830-848`), and the
    map labels layer (`aria-hidden`, already skipped by the query). The
    `outside` report column measures it in walk rows (Phase 0). Game
    mode: this spec moves no game node (`game-hud.js:115` keeps its root
    in `<body>`), so the goal there is "no new outside target": the
    `game` gate state's `outside` list may not grow past the list Phase 0
    records (Phase 8). Map mode keeps the legacy map UI by design
    (Non-Goals), so map rows have no `outside`.
*   G2. In walk mode, the action that `pickAction` shows is reachable on
    every pointer: touch through `br`, mouse through the key chip in `bc`,
    keyboard through its `kbd` letter (matched by `e.code`, so it works on
    every keyboard layout). Game mode sets no context action today
    (`game-hud.js`), so G2 has nothing to cover there. Measure: the
    `festas-find-guide` gate state (Phase 1).
*   G3. One owner per slot, per key and per marker (audit §3.4). Measure:
    `keyClashes(table)` is empty in `hud-core.test.mjs` and
    `hud.state.keyClashes` is empty in `festas-find-guide` (keys); the
    `walk-menu-all` row is zero from Phase 3 and the `walk-all` row from
    Phase 7 (slots);
    one `.hud-foot` per sheet and one `.hud-menu-note` (markers, Phases 3
    and 5).
*   G4. The guide and the calendar open as HUD sheets, with the HUD surface
    tokens, from the walk menu and from the map Menu. In map mode a HUD
    sheet and a legacy map panel never show at once. "Legacy map panel"
    means exactly the panels that `closeOthers` closes (`main.js:1301`),
    as the selector list `LEGACY_PANELS = '#callout.is-open,
    #detail.is-open, #route-panel.is-open, #search.is-open'`. Not panels
    for this rule: the Places list (`.side`, always shown on desktop), the
    layers panel, the share and atmosphere popovers and the map Menu
    (`#tools-sheet`). The map-mode Caderneta (`caderneta.js:48-56`) is a
    HUD sheet already, so from Phase 2 the rule covers it too: opening it
    closes an open place card. That is a behaviour change to a shipped
    feature, behind `?hud=2&festas=1`. Measure: in the gate states
    `map-guide`, `map-calendar` and `map-caderneta`, with the Sé place
    card open first, while `__braga.hud.state.openId` is set,
    `document.querySelector(LEGACY_PANELS)` is null. No sheet survives a
    mode change (the rule of `setMode`, `hud.js:582`).
*   G5. The walk menu reaches every feature, in the groups Play, City and
    Settings. Measure: `walk-menu-learn` (Phase 3) and `calendar` (Phase
    4, the In the city item); `guide` (Phase 2, the Ask the guide item).
*   G6. One phrase book fed by two sources: learn's own lines and the
    festas words. The Caderneta's Words section opens the phrase book.
    Measure: `festas-find-learn` and `caderneta-learn` (Phase 5).
*   G7. No budget regresses (section Budgets):
    *   Draw calls: desktop ≤ 329 and phone ≤ 191 (`perf/budgets.json`),
        with and without the all-flags query. All new UI is DOM.
    *   Bundle (gzip -9): the main entry (`index-*.js` + `index-*.css`)
        grows by ≤ 1 000 B per phase. Festas chunk ≤ 12 000 B and
        Caderneta chunk ≤ 6 000 B, each with the shared `festas-store`
        chunk (play-mobile-v2 §11.4).
*   G8. In Phase 8, with all flags on, check-hud passes at phone-p,
    phone-l, tablet and desktop in en, pt and ru, with zero faults by the
    fault measure of play-mobile-v1 §1.1 (targets under 44 px on touch,
    overlaps over 4×4 px, text under 12 px, targets off screen;
    `check-hud.mjs:89-150`; overlaps under the top-layer rule of Changes
    to the shell 3) in the four walk `-all` rows: `walk-all`,
    `walk-menu-all`, `guide-all`, `calendar-all`.
    *   The map `-all` rows (`map-guide-all`, `map-calendar-all`) are
        report-only. They never join `--zero`, in any phase. The
        whole-page measure also counts the legacy map header, search and
        Places list (a Non-Goal), and a geometry measure cannot tell a
        legacy target under a sheet from a live one. Three earlier
        revisions tried to scope it; this one stops.
    *   Map sheets are gated instead by narrow assertions in the gate
        states `map-guide`, `map-calendar` and `map-caderneta`: the sheet
        is open; [1]–[4] of `common` over the HUD roots only (`#hud`,
        `#hud-sheets`, `#hud-menu`; `probe` with `page: false`,
        `check-hud.mjs:392`), so the sheet's own targets are ≥ 44 px on
        touch, its text is ≥ 12 px (sheet body ≥ 14 px), and no sheet
        target overlaps a HUD slot target; and `LEGACY_PANELS` is null
        (G4).
    *   The map Menu sizes have their own Phase 8 gate.

## Non-Goals

*   Making HUD v2 the default (`hud_default`). That waits for the owner's
    phone test (play-mobile-v1 phase 4).
*   Redesigning the legacy map header and Places list. Only the map Menu
    entries for Stamp book, In the city and Guide change what they open.
    The map Menu tap sizes (F18) are polish in Phase 8.
*   Merging the calendar and the Caderneta into one "Festas" sheet (D6). That
    is a product change for a later version.
*   New guide behaviour, answers or API changes. Only where it mounts. Two
    exceptions under `hud` (D12): the answer does not move the map by
    itself, and in walk the request context carries the walker's position.
    The request shape (`api/guide.js:4-6`; context keys checked against
    `CONTEXT_KEYS`, `:350`) does not change.
*   Moving `social.js` or the calendar UI out of the main entry (F21). A
    lazy calendar chunk changes the legacy path for every visitor and adds
    a failure mode. Both are noted, not in scope.
*   Cross-links between the Caderneta and the calendar (F6 link part, D6):
    a "Dates" button on a Caderneta set and a "Stamp book · n/total"
    button on a calendar card. Round 2 showed open cases: calendar ids
    repeat once per year (`data/calendar.json:6, 42, 78`), the Caderneta
    and its doc load async, quiet sets have a `calendar_id` and no finds
    (`data/festas.json:112`), and `cal` mounts late (`main.js:2407-2408`).
    A later version takes them up with the merged sheet question. This
    spec gives both sheets the HUD look (Phase 4).
*   A phone-l draw-call budget (F20). All new UI is DOM, so this spec adds
    no draw calls. A phone-l probe needs `check-walk.mjs` (profile and
    device context, `:471`, `:484`, `:641`, `:654`, `:680`) and
    `frame-budget.mjs` (`judge` fails with no limits, `:84-87`;
    `computeLimits` loops over desktop and phone only, `:112`). That is a
    walk-budget change of its own (D13).
*   A Guimarães or Porto `?hud=2` gate. The forks get the shell files and
    the feature files by `sync-engine.sh`. Guimarães has no
    `calendar.json`, `festas.json` or `learn.json` (`data/guimaraes/`), so
    the calendar, festas and learn paths do not mount there; the guide
    needs `?guide=1`. The fork owners smoke-test after their next sync
    (R11).
*   Lifting any feature flag. The native pt-PT review gate still holds for
    festas, learn and the new pt strings of this spec.
*   F19 (Ride under Talk on touch). `br` shows one action by design
    (play-mobile-v1 §3.5); Ride comes back when the walker steps away. A
    second action button is a pick-rule change for a later version.
*   A tappable "Show" toast for sheets the game opens by itself (Rev. 1
    shell change 5). The only automatic opener in walk is the festa card,
    and it follows the player's own pickup press, so it replaces the open
    sheet by the "player opens" rule. `hud.say` stays plain text.
*   Moving the legacy guide or calendar panel (without `hud`) to new
    tokens. Without `?hud=2` both stay as they are today.
*   Hiding social name tags where they pass behind a HUD slot or a sheet
    (Rev. 3, D14). Each tag also holds the remote player's chat bubble
    (`.social-bubble`, `role="status"`, `social-avatars.js:52`), so a
    hidden tag would drop a chat line, and the rule needs box caches and a
    `ResizeObserver`. Under `hud` the tags are no longer targets (D8), and
    their layer sits under `#hud` (z 29 against z 30, `social.css`), so the
    HUD stays on top. A later version can take up the look.
*   Moving game-mode nodes into the HUD roots. `game-hud.js` keeps its
    root, help card, finale, clue sheet and bursts in `<body>`
    (`game-hud.js:115`), and no audit finding is about game mode. G1
    holds game mode to "no new outside target" (Phase 8).
*   Map `-all` rows at zero (G8). They stay in the report as evidence.
*   A check-hud test that a bot's chat bubble shows. Bots speak on a
    30 s timer from a random start (`social-dev-server.mjs:299`, `:325`)
    and only within 30 m (`worker/src/room-core.js:21`), so the timing is
    not stable. Bubbles are covered by `check-social.mjs` step b; under
    `hud` the tag keeps its bubble child (Phase 7 asserts the node).

## Decisions (defaults) and Open Questions

The owner said "don't ask, take defaults". Each default below (D1–D15) is
applied in this draft. The owner can change any of them before the build.
Q9 and Q10 are the open technical questions. There is no Q1–Q8: the
audit's eight open points (audit §5, D1–D8) became the defaults D1–D8,
and Q9 and Q10 keep their Rev. 2 numbers so the review logs stay valid.

*   **D1 Exit label:** "Go up", **"Map"** (default), or an icon only.
    Applies under `hud` only; the legacy walk keeps "Go up".
*   **D2 Guide home:** a floating button, **a menu item and a sheet**
    (default), or a fourth `rc` button.
*   **D3 Guide key under `hud`:** **no key in walk; G (by `e.code`) opens
    it in map mode only** (default, Rev. 2); "/" (Rev. 1, now rejected:
    see Alternatives); or a free letter in walk, such as Q. Without `hud`
    the guide keeps G in every mode but intro, cinema and story, as today.
    Festas always keep G, also under `?guide=1`: this supersedes
    play-mobile-v2 §6.6 and §6.7 ("no festas key under `?guide=1`",
    `play-mobile-v2.md:81`, `:89`, `:97`, `:316`, `:331`, `:683`).
    `play-mobile-v2.md` stays unedited (a shipped spec is not
    rewritten; this D3 is the record). The `main.js:140` comment goes
    with its line in Phase 1.
*   **D4 Objectives hidden by a mission:** **a "+n" mark; a tap on a chip
    with no tap of its own opens Stamp book › This week** (default); rotate;
    or nothing.
*   **D5 Words:** **one phrase book fed by two sources; festas words enter
    it when learn runs, including words found before** (default); or two
    lists. Rev. 4: the Caderneta's "Phrase book" button shows in walk
    mode only, because the learn sheet is a walk sheet (default); or a
    map-mode phrase book too.
*   **D6 Calendar and Caderneta:** **two entries with the same HUD look;
    no cross-links in this version** (default, Rev. 3); two entries,
    cross-linked (Rev. 2); or one merged sheet. See Non-Goals.
*   **D7 Red "Not reviewed" pill:** **remove it from `tr`; the mark is one
    menu note line, one footer per sheet, and a short suffix on the learn
    mission's own lines** (default, Rev. 2); or keep the pill. Rev. 4: the
    suffix goes on the lines the player reads (title, goal, ask, done,
    dropped), not on the Give up button label (default).
*   **D8 Social name tags:** **not tappable under `hud`** (default); or
    tappable.
*   **D9 "Go there" in walk (new):** **hidden in walk; the card shows the
    dates, the blurb and the source; "Go there" stays in map mode**
    (default); or "Go there" ends this walk and starts the visit walk; or
    a teleport plus `beginVisit` inside the walk.
*   **D10 Guide in game mode (new):** **not offered** (default); or a game
    menu item.
*   **D11 Words source (new):** **find words and the words of done word
    dailies, the same list as the Caderneta "Words" section** (default);
    or find words only.
*   **D12 Guide answers under `hud` (new, Rev. 3):** **the answer does not
    call `showOnMap` by itself; in map mode the "Show on map" button does
    it and the place card replaces the guide sheet; in walk mode there is
    no such button and the context is the walker's position** (default);
    or the answer flies the map and closes the sheet (today's phone
    behaviour, `guide.js:277`); or the answer flies the map and the guide
    sheet stays beside the place card (breaks the one-panel rule, R1).
*   **D13 Phone-l budget (new, Rev. 3):** **out of scope; a walk-budget
    change adds the profile** (default); or a report-only phone-l probe in
    this spec (needs `frame-budget.mjs` changes, see Non-Goals).
*   **D14 Social name tags behind the HUD (new, Rev. 4):** **tags and
    their chat bubbles always show; the tag layer stays under `#hud`**
    (default; see Non-Goals); or hide the name and keep the bubble; or
    hide the tag and send its bubble to `hud.say`.
*   **D15 Place card buttons on a phone (new, Rev. 4):** **under `hud` the
    place card action row wraps, so "Walk there" moves to a second row
    inside the card** (default); or shorter labels; or an ellipsis.
*   **Q9 (technical, closed in Rev. 6):** the cause of the scrolled learn
    card (F12). Phase 5a found it: the shared sheet body keeps the
    `scrollTop` of the sheet before it, and `hud.open` never resets it. The
    fix is in Phase 6.
*   **Q10 (technical):** the guide was never asked a real question in the
    audit (no API key). Phase 0 stubs `/api/guide` in check-hud; the real
    answer layout waits for the owner's key.

## Critical User Journeys (CUJs)

### CUJ 1: Pick up a token on a desktop with a mouse

*   **Given**: desktop 1440×900, fine pointer, `?hud=2&festas=1&guide=1`,
    the walker 2 m from a festa token (`PICK_M = 2.5`, `festas-core.js:17`).
*   **When**: the player clicks the chip "G · Pick up" in `bc`, or presses G.
*   **Then**: the token is picked up and the festa card opens. The guide
    does not open.

### CUJ 2: Ask the guide while walking on a phone

*   **Given**: phone-p 390×844, walk mode, all flags on.
*   **When**: the player taps "⋯", then "Ask the guide" in the City group.
*   **Then**: the guide sheet opens in `#hud-sheets` at `full`. Its input,
    question chips and voice toggle are all ≥ 44 px, and no HUD slot covers
    them. `bc` and `rc` hide (any sheet, `hud.css:260-261`); `bl`, `br` and
    `tc` hide (full, `:262-264`); `tr` stays above the sheet. A question
    gets its answer in the sheet, and the sheet stays open: the map does
    not move, and the question is about where the walker stands (D12).
    The sheet's × or Esc returns to the walk.

### CUJ 3: From the walk to the festival dates

*   **Given**: phone-l 844×390, walk mode, `festas=1`.
*   **When**: the player taps "⋯" › "In the city", then the São João event.
*   **Then**: the calendar sheet opens with HUD tokens. The event card
    shows its dates, blurb and source; it shows no "Go there" in walk
    (D9). The sheet's × closes it, and one more tap on "⋯" › "In the
    city" opens it again.

### CUJ 4: A word found in the street reaches the phrase book

*   **Given**: `/play?hud=2&learn=1&festas=1&unreviewed=1`, walk mode, the
    phrase book holds no festas word.
*   **When**: the player picks up the token "a cidade" (`bracara/cidade`).
*   **Then**: the phrase book lists "a cidade" at "Level 1" (pt "Nível 1",
    ru "Уровень 1": Leitner box 0; `learn.js:196` shows `U('box')` and
    `box + 1`, and `data/learn.json:15` defines `box`). Under the book
    stays one "not reviewed" footer: here `unreviewed=1` makes
    `learnAllowed` set `gate.mark` (`learn.js:74`, `learn-core.js:24`),
    and `learn.js:118` reads it for the footer. Once learn's own text is
    reviewed, the fed line's
    `reviewed: false` keeps the footer through `needsMark` (Review mark).
    The menu count "Phrase book · N" counts
    cards due today, so it does not change: a new card is due tomorrow
    (`learn-core.js:218`). In the Caderneta, the Words section has a
    "Phrase book" button that opens the phrase book.

### CUJ 5: A mission runs while the daily task is live

*   **Given**: the daily task is in `tc`, and no festa set objective is
    live (no beam-target set within `ACTIVE_M = 400` m,
    `festas-core.js:17`, `festas.js:283-291`); the player starts "Pastéis
    quentes".
*   **When**: the mission takes `tc`.
*   **Then**: the mission chip shows a "+1" mark. The mission chip has no
    tap of its own, so a tap on it opens Stamp book › This week. When the
    mission ends, the daily task comes back without the mark. With a set
    objective live as well, the marks read "+2" and then "+1": n counts
    the other live kinds of the mode (`objectiveMore`).

### CUJ 6: In the city from the map Menu on a phone

*   **Given**: phone-p, map mode, `?hud=2`, the place card of the Sé open.
*   **When**: the player opens the map Menu and taps "In the city", then an
    event, then "Go there".
*   **Then**: the place card closes, and the calendar opens as a HUD sheet
    at peek with HUD tokens. "Go there" closes the sheet, starts the walk
    at the event place and begins the visit (as today: `goThere`,
    `main.js:1272-1281`, then `beginVisit`, `:1282-1288`).

## Proposed Architecture

### Principle

`hud` is the only owner of screen space in walk and game mode. A feature
asks; the HUD decides. The shell (`src/hud.js`, created by `createHud`)
already returns what the features need: `slot(name)`, `menu.add`,
`open(id, el, { height, title, onClose, focus })` (`hud.js:399`),
`close(id)` (`:436`), `say(text, { ms, priority })` (`:211`),
`status(key, value)`, `action.set/clear`, `objective.set/clear`,
`onLayout`, `onInset`, `setMode` and `state`. The pure rules live in
`src/hud-core.js` with unit tests (`scripts/hud-core.test.mjs`).

### Engine rule

`scripts/sync-engine.sh` in each fork copies all of `src/` and `scripts/`
(minus `check-walk.mjs`), `api/`, `index.html` and `vite.config.js`; it
does not copy `data/` or `cities/` (`play-mobile-v1.md:77`). So every file
this spec touches reaches Porto and Guimarães. The rule is:

*   No Braga data in the three shell files (`hud.js`, `hud-core.js`,
    `hud.css`): no feature name, key table or sheet id. This design adds
    only generic options there. A fork that passes no new option sees
    today's shell.
*   The shell may call `t()` for its own chrome, as it does today
    (`t('Для левши')`, `hud.js:542`). The shell uses four such keys: three
    new ones, the group titles `t('Играть')` and `t('Настройки')` and the
    announce `t('Ещё целей: {n}')`, plus the existing `t('Город')`
    (`src/locales/ui.js:193`) as the `city` group title. `Город` is also
    the landmark category "City", so the group title shares its
    translation with that category. `src/locales/ui.js` syncs with `src/`,
    so every fork has them.
*   Other synced files (`main.js`, `guide.js`, `festas.js`, `calendar.js`,
    `check-hud.mjs`) may hold Braga knowledge only where it already sits
    behind city data or a flag: the features mount only when their
    `data/<file>.json` exists or their flag is set. The Braga key table in
    `check-hud.mjs` is test data for Braga states.

| Shell addition | Kind | Who supplies the Braga data |
| --- | --- | --- |
| Key chip shown for every top action on a fine pointer | behaviour | — |
| `chipFor(action)`, `keyClashes(pairs)` | pure, `hud-core.js` | the key table is test data in `scripts/hud-core.test.mjs` and `check-hud.mjs` |
| `kbdSeen` (Map, `action.set` records `{ id, kbd }`), `state.keyClashes` | state | — |
| `menu.add({ group, order, icon })`, `menuModel(items, mode)`, `menu.note(key, text)` | option + pure | each caller passes its group, order, icon and note text; the shell owns the three group titles |
| Menu popover `maxHeight` set in JS, `overflow-y: auto`; `data-menu-id` on each item | behaviour + CSS | — |
| `onSheet(cb)` | event | `main.js` applies the map exclusion rule |
| `action.set({ sheet })`: an action drops out while that sheet is open | option + pure (`pickAction`) | `learn.js` passes `sheet: 'learn'` |
| `objective.onMore(cb)`, `objectiveMore(items, mode)`, `state.kinds`, Enter/Space on `tc` | event + pure + state | `festas.js` opens the Caderneta |
| `hud.css` classes: `.hud-menu-group`, `.hud-menu-note`, `.hud-menu-icon` (+ `svg`), `.hud-objective-more`, `.hud-foot` | CSS | each sheet passes its own footer text |

No sheet registry is added. `hud.open` takes any id. `SHEET_MODES`
(`hud.js:16`) gets no new entry: `guide`, `calendar` and `caderneta` are
not in it, so `setMode` closes them on every mode change. That is the rule
of G4.

The three columns below are independent lists, not rows: each arrow
says what a feature calls, each middle entry is a shell part, each right
entry is a place on screen.

```text
 feature modules                       hud shell (src/hud.js)            screen
 ───────────────                       ──────────────────────            ──────
 guide.js     ──menu.add / open ────▶  menu groups (play, city,       ──▶ tr "⋯"
 calendar.js  ──menu.add / open ────▶  settings); one sheet          ──▶ #hud-sheets
 festas.js    ──action.set(kbd G) ──▶  pickAction, chipFor           ──▶ br + bc key chip
 learn.js     ──action / open / note▶  objective pick + "+n"         ──▶ tc
 social.js    ──slot rc / say ──────▶  toast queue                   ──▶ bc
 caderneta.js ──open / .hud-foot ───▶  onSheet (map exclusion)       ──▶ sheet foot
                     ▲
                     └── words: festas.words() ──main.js──▶ learn.syncWords() (D5)
```

### Changes to the shell

1.  **Key chip on every top action (F2).** `renderAction` (`hud.js:248`)
    uses the new pure `chipFor(a)` from `hud-core.js`:

    ```js
    export const chipFor = (a) => ({ hidden: !a, text: a ? (a.kbd ? `${a.kbd} · ${a.label}` : a.label) : '' });
    ```

    The chip is already a button that calls `fire` (`hud.js:270`). CSS
    shows it on a fine pointer only (`hud.css:172-174`, unchanged).
2.  **Key clashes.** `keyClashes(pairs)` in `hud-core.js` takes
    `[{ id, kbd }]`, groups them by `kbd` and names an owner by the id
    prefix before the first `-` (`mission-talk` → `mission`). It returns
    `[{ kbd, owners }]` for every key with two or more owners. Live actions
    come and go by distance (`hud.js:272-284`) and `setMode` empties the
    map (`hud.js:585`), so the live map is not the input. The guard has
    two parts:
    *   The real guard is static: the Keys table below is a fixture in
        `scripts/hud-core.test.mjs`, and the test asserts
        `keyClashes(table)` is empty.
    *   A smoke check at run time: `action.set` also records `{ id, kbd }`
        in a `kbdSeen` Map keyed by id, which nothing clears (a few
        entries per page). `hud.state.keyClashes` returns
        `keyClashes([...kbdSeen.values()])`. check-hud asserts it is empty
        at the end of the `festas-find-guide` gate state (Phase 1), the
        state where festas and the guide both run.
    *   Neither part sees the guide. Its G is a raw `window` listener
        (`guide.js:187-200`), not an `action.set`, so `kbdSeen` never
        holds it. The real guard against a guide/festas clash on G (R2)
        is the `festas-find-guide` assertion that
        `__braga.guide.open` stays false after G.
3.  **Menu groups, icons and note (F5, F15, F8).**
    *   `menu.add({ id, label, icon = null, group = 'settings', order = 0,
        modes, checked, onPress })`. `group` is one of `'play'`, `'city'`,
        `'settings'`, generic names that any city can use.
    *   `menuModel(items, mode)` (pure) filters by mode, then sorts by group
        (`play`, `city`, `settings`), then `order`, then insertion. It
        returns `[{ group, items }]` without empty groups.
    *   `openMenu` (`hud.js:483`) draws a group title (`<p
        class="hud-menu-group" role="presentation">`) only when two or
        more groups have items. The titles are the shell's own strings:
        `play` → `t('Играть')`, `city` → `t('Город')`, `settings` →
        `t('Настройки')` (Engine rule). It draws `icon` (an SVG string from
        code, never user text) in a `<span class="hud-menu-icon"
        aria-hidden="true">` box before the label; an item with no icon
        gets an empty box, so labels line up.
    *   Icon contract. `icon` is a whole `<svg viewBox="0 0 16 16">`
        string, line art. `hud.css` draws it after the map Menu rule
        (`.tools-sheet .mode-btn svg`, `style.css:260`: 12 px,
        `stroke: var(--cob)`, no linecap), at 16 px and in
        `currentColor`, with round caps: `.hud-menu-icon`
        is a 20 × 20 px flex box, and `.hud-menu-icon svg { width: 16px;
        height: 16px; fill: none; stroke: currentColor; stroke-width: 1.4;
        stroke-linecap: round; stroke-linejoin: round; }`. A path that sets
        its own `fill` or `stroke` attribute keeps it (MIC's second path,
        `guide.js:26`). `CAL` and `BOOK_SVG` carry no paint today and get
        their look from these rules; MIC's first path draws as an outline,
        as in the map Menu.
    *   The other menu rules in `hud.css`, exactly (text ≥ 12 px, the HUD
        tokens):

        ```css
        .hud-menu-item { display: flex; align-items: center; gap: 10px; }
        .hud-menu-icon { flex: none; display: flex; align-items: center; justify-content: center; width: 20px; height: 20px; }
        .hud-menu-group { margin: 8px 14px 2px; font: 700 12px/1.2 var(--sans); letter-spacing: 0.08em; text-transform: uppercase; color: var(--text-2); }
        .hud-menu-note { margin: 2px 14px 6px; max-width: 240px; font: italic 400 13px/1.35 var(--sans); color: var(--text-2); }
        ```
    *   `openMenu` sets `menuEl.style.maxHeight` in JS next to
        `menuEl.style.top` (`hud.js:506`): the string
        `calc(var(--vvh, 100dvh) - <top + 8>px)`, with the number filled
        in. `hud.css` gives the popover `overflow-y: auto`. A long menu
        stays inside the viewport on phone-l (F14).
    *   The top-layer rule (F14, Rev. 5.1). The open menu still lies over
        the right column: `rc` (the social column), `br`, and on phone-p
        part of a tappable `tc`. That is by design, as for any drop-down
        menu. `#hud-menu` is a popover in the top layer, so every tap
        inside its box reaches the menu, and a press outside it closes
        the menu (`hud.js:525`). A target under the open menu cannot take
        a tap, so the overlap is not the fault that [2] guards against
        (two targets that compete for one tap). No slot hides while the
        menu is open. In `check-hud.mjs`, both overlap loops, `measure`
        (`:105-111`, the report) and `probe` (`:418-424`, the gate [2]),
        skip a pair when exactly one of the two targets is inside the
        open menu:

        ```js
        const inMenu = (el) => !!el.closest('#hud-menu:popover-open');
        // measure, in the pair loop next to the `contains` test (:108):
        if (inMenu(a) !== inMenu(b)) continue;
        // probe, in the pair loop next to the `contains` test (:420):
        if (inMenu(targets[i]) !== inMenu(targets[j])) continue;
        ```

        Two menu items that overlap each other still count, and every
        other column (`small`, `tiny`, `offscreen`, `outside`) is
        unchanged. The proof that the menu takes the tap is a gate
        assertion (Phase 3, `gateMenu`), not a geometry test.
    *   Each menu button gets `data-menu-id` = its item `id`
        (`b.dataset.menuId = it.id` in `openMenu`), so a check can pick
        an item without its text or its position among the group titles.
    *   `menu.note(key, text)` sets or clears (`text` null) one note per
        key. The menu shows one `<p class="hud-menu-note"
        role="presentation">` at the top with the first set text, the same
        pattern as the group titles. Several keys with the same text show
        one line. A caller clears its note in its own dispose.
4.  **`onSheet(cb)`.** The shell calls `cb(id)` after `open` and
    `cb(null)` after `close`. It returns an unsubscribe function, like
    `onInset`.
5.  **Action tied to a sheet (F12).** `action.set` takes `sheet = null`
    and stores it. The equality check in `action.set` (`hud.js:274`) also
    compares `sheet`, so a changed `sheet` redraws. `pickAction(actions,
    openId)` skips an action whose `sheet` equals `openId`. Tests: Look
    drops out with sheet `learn` open and comes back on close; the
    mission-sheet rule (`hud-core.js:81`) is unchanged.
6.  **Objective "+n" (F11).** `objectiveMore(items, mode)` (pure) counts
    the kinds of the mode (`KINDS`, `hud-core.js:91`) that have a live
    item, minus one for the picked kind. In `renderObjective`
    (`hud.js:292`):
    *   n is computed first, and the early return (`hud.js:294`) also
        compares it: `objShown?.item === it && it && objShown.text ===
        it.text && objShown.more === n`. `objShown` stores `more: n`.
        Every `objective.set` and `objective.clear` that changes the item
        map calls `renderObjective` (`set` returns early only when nothing
        changed, `hud.js:329`; `clear` only when the id is absent,
        `:335`), so n follows a set or daily item that comes or goes while
        the mission stays picked.
    *   One shell node `moreEl` (`<span class="hud-objective-more"
        aria-hidden="true">`) is made once. It is removed at the top of the
        redraw, next to `objText.remove()` (`hud.js:298`). After the item
        node goes into `tc` (`it.el` or `objText`), `moreEl` gets the text
        `+n` and is appended to `tc` when n > 0. It never goes inside
        `it.el`, which belongs to the feature (`street-missions.js:319`).
        Its style in `hud.css`: `#hud .hud-objective-more { flex: none;
        margin-left: 8px; font: 700 13px/1 var(--sans); color:
        var(--gold); }`.
    *   The live announce (`hud.js:324`). The redraw sets `objShown =
        null` (`hud.js:303`), so it first keeps the old value: `const prev
        = objShown;` right after the early return. Then `const same =
        prev?.item === it && prev.text === it.text;`. Let `more =
        t('Ещё целей: {n}').replace('{n}', String(n))`. When `!same` (the
        picked item or its text changes), the shell announces the item's text as today, plus
        `'. ' + more` when n > 0. When `same` (only n changed; the early
        return already caught "nothing changed"), it announces `more` alone when n > 0, and nothing when n
        drops to 0. So a set item that comes or goes does not repeat the
        mission line.
    *   Touch size: no new rule. A tappable `tc` is already 44 px on
        phone-l (`hud.css:186`) and 48 px on the other layouts
        (`:179-181`); the 40 px of `:178` applies only to a `tc` that is
        not a button. The Phase 7 gate keeps "the chip is ≥ 44 px on
        touch" as a regression check.
    *   The mark is not a second target. The chip's tap: the picked
        item's own `onTap` when it has one; else the `onMore` callback
        when n > 0. `tc` gets `role=button` in both cases
        (`hud.js:318-322`). `objective.onMore(cb)` sets the callback.
        Without it (no festas), n is still shown, and the chip stays
        non-interactive.
    *   Keyboard: wherever `tc` gets `role=button` and `tabIndex = 0`, it
        also gets `tc.onkeydown`: Enter or Space (`e.key === 'Enter' ||
        e.key === ' '`) calls `preventDefault()` and the same handler as
        `onclick`. `renderObjective` clears `tc.onkeydown` next to
        `tc.onclick = null`. Today's `onTap` chip has the same gap; this
        fixes both.
    *   `hud.state` gets `kinds`: the kinds of the live objective items of
        the mode, for the Phase 7 gate.
7.  **Review footer style (F8).** `hud.css` gets, exactly:
    `#hud-sheets .hud-sheet-body .hud-foot { margin: 12px 0 0;
    font: italic 400 14px/1.4 var(--sans); color: var(--text-2); }`,
    the look of `.fc .fc-foot` (`festas.css:18`). The selector has one
    id and two classes, so it beats `#hud-sheets .learn-footer`
    (`learn.css:70`, one id and one class, in a chunk that loads later)
    and two more rules: `.fc .fc-foot` (two classes) and
    `#hud-sheets .fc-foot` (`caderneta.css:51`, one id and one class).
    The calendar footer's
    `font-size: 13px !important` (`calendar.css:78`) is met by the
    calendar sheet rule (The calendar). The shell does not add footers;
    each sheet adds one, at the end of its body. Its text: the shared
    `t('Текст ещё не проверен носителем языка')`
    (`src/locales/ui.js:39`) for the festa card, the Caderneta and the
    calendar card; learn keeps its own `U('not_reviewed')`
    (`learn.js:118`, `data/learn.json:21`), because learn's strings live
    in its data file under its own review. The ru texts of the two
    strings are the same. The calendar card shows no footer in ru at all
    (`calendar.js:205`: `language !== 'ru'`), because its ru text is the
    source text.

### Keys

Walk mode under `hud`, after Phase 1. "HUD" means `action.set({ kbd })`,
matched by `e.code === 'Key' + kbd` (`hud.js:571`). This table is test
data in `check-hud.mjs` and `scripts/hud-core.test.mjs`, not shell code.
Every row matches by `e.code` after Phase 1, which moves the social M key
from `e.key` to `e.code` (today `social.js:1572` reads `e.key === 'm' ||
e.key === 'M'`, so a ru layout, where KeyM gives "ь", does not toggle the
mic).

| Key (`e.code`) | Owner | Listener |
| --- | --- | --- |
| KeyE | `mission-talk` | HUD (the legacy listener `street-missions.js:426` is not attached under `hud`, `:437`) |
| KeyF | `mission-ride`, `mission-off` | HUD (legacy `street-missions.js:429`, not attached under `hud`) |
| KeyG | `festa-pick`, `festa-stamp` | HUD |
| KeyL | `learn-look` | HUD |
| KeyT | `coder-chat` | HUD |
| KeyB | `mochila` (a menu item with `kbd`, `?play3=mochila`; `menuKeyTarget` in `hud-core.js`) | HUD |
| KeyV | first/third person | `walk.js:636` |
| KeyW/A/S/D, arrows, Shift | movement | `walk.js:640` |
| KeyM | social mic | `social.js:1572` (walk guard at `:1571`) |
| Enter | social chat | `social.js:1579` |
| Escape | menu, then sheet, then social panel, then walk exit | `hud.js:556`, `social.js:1576`, `walk.js:631` |

Game mode: Escape (`game.js:928`), H, M (mute), C, V, X, and the movement
codes `MOVE_CODES` (defined at `game.js:33`, read at `:957`); the game
sets no HUD action, and social's listener returns outside walk (`social.js:1571`). Map mode: G
opens the guide when `?guide=1` (`guide.js:198`). No action may take a key
from the non-HUD rows; the `hud-core.test.mjs` fixture and check-hud [11]
assert it.

### The guide (Phases 1–2)

Phase 1 adds the three options and the map-only G rule; Phase 2 adds the
rest.

*   `main.js:2539` passes three new options to `createGuide`: `hud`,
    `getMode: () => hud?.mode ?? 'map'` and `getWalkPos: () =>
    (walk?.active ? walk.position : null)` (`walk.js:1001`, `{ x, z, yaw }`
    in world units).
*   Without `hud`: no change at all (floating button, panel, G in every
    mode but intro, cinema and story).
*   Under `hud`:
    *   No floating button. The map tool button stays (`mountTool(…,
        'modes')`, map Menu). The walk menu gets `{ id: 'guide', group:
        'city', order: 20, label: t('Спросить гида'), icon: MIC, modes:
        ['walk'], onPress: () => setOpen(true) }` (D10: no game item).
    *   DOM under `hud`: `fab` is `null` (not built, not appended). The
        panel is `h('section', { class: 'guide-sheet', id: 'guide' })`,
        with no `role`, no `aria-labelledby` and no `hidden`, because the
        HUD sheet is the dialog and its head holds the title. `head`,
        `title` and `closeBtn` are not built; the voice toggle is the
        first child of the panel. The listeners on `fab` and `closeBtn`
        (`guide.js:169`, `:171`) attach only when the node exists.
    *   The panel is never in `<body>` under `hud`. The contract, the
        way the Caderneta does it (`caderneta.js:81`, its body is never
        appended):
        *   `document.body.append(panel)` (`guide.js:146`) runs only
            without `hud`. Under `hud` the panel is a detached node until
            `hud.open` moves it into `.hud-sheet-body`.
        *   `hud.open` then makes no anchor in the page:
            `el.parentNode?.insertBefore(anchor, el)` (`hud.js:410`) does
            nothing for a detached node. So `hud.close` takes the
            `o.el.remove()` branch (`hud.js:446`), and the panel leaves
            the document on every close: ×, Esc, the one-sheet rule,
            `setMode`.
        *   The tool's `aria-controls="guide"` is set only without
            `hud`. Under `hud` the tool keeps `aria-expanded` and has no
            `aria-controls`, because its target is absent while closed.
        *   Gate (Phase 2, `guide` and `map-guide`): after load, after ×
            and after Esc, `[...document.querySelectorAll('.guide-sheet,
            .guide-input, .guide-log')].length === 0`; while open there is
            exactly one `.guide-sheet` and it satisfies
            `.closest('#hud-sheets')`; `#guide-toggle` has no
            `aria-controls`.
    *   `setOpen` body (`guide.js:150-168`), both branches. Lines marked
        "as today" do not change:

        ```js
        function setOpen(on, { focus = true } = {}) {
          on = !!on;
          if (on === open) return;                                  // as today
          open = on;
          document.body.classList.toggle('is-guide-open', on);      // as today
          for (const b of [fab, tool]) b?.setAttribute('aria-expanded', String(on));
          if (on) {
            refreshSuggestions(true);                               // as today
            if (hud) {
              hud.open('guide', panel, { height: 'full', title: t('Гид'),
                focus: focus && !coarse ? input : false,
                onClose: () => setOpen(false, { focus: false }) });
            } else {                                                // as today
              panel.hidden = false;
              requestAnimationFrame(() => panel.classList.add('is-open'));
              if (focus) input.focus({ preventScroll: true });
            }
          } else {
            stopListening(true);                                    // as today
            if (canSpeak) speechSynthesis.cancel();                 // as today
            if (hud) hud.close('guide'); // the shell gives focus back to its opener
            else {                                                  // as today
              panel.classList.remove('is-open');
              panel.hidden = true;
              if (focus && (panel.contains(document.activeElement) || document.activeElement === document.body)) fab.focus({ preventScroll: true });
            }
          }
        }
        ```

        The `{ focus }` argument holds: `ask()` passes `focus: false`
        (`guide.js:356`), so no field takes focus; the tool passes
        `focus: !coarse`. `focus: input` focuses the question field, not
        the voice toggle that is first in the body (`hud.js:432-434`
        accepts an element). No loop: `open` is false before
        `hud.close`, so the `onClose` call from `hud.close` returns at
        the `on === open` line.
    *   Sizes: the shell's own. Phone-p opens at `full` (the handle snaps
        to peek); phone-l, tablet and desktop get the right panel
        (`hud.css:266-273`).
    *   CSS: these rules, appended to the guide's own CSS string
        (`guide.js:29`, the lazy chunk). They follow the Caderneta sheet
        (`caderneta.css:7-40`): the same opaque sheet, `--text`,
        `--text-2`, `--line`, `--gold` and `--sans` (`style.css:4-16`),
        targets of 44 px, and sheet-body text of 14 px or more, because
        check-hud [3] fails sheet-body text under 14 px (`smallBody`,
        `check-hud.mjs:457`). The legacy `.guide*` rules do not change;
        each override has one more class, so it wins.

        ```css
        .hud-sheet:has(.guide-sheet) { background: #1a1510; }
        .hud-sheet-body:has(> .guide-sheet) { display: flex; flex-direction: column; }
        .guide-sheet { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; gap: 8px; font: 400 15px/1.45 var(--sans); color: var(--text); }
        .guide-sheet .guide-voice { flex: none; align-self: flex-end; min-height: 44px; padding: 0 14px; font-size: 14px; border-radius: 22px; }
        .guide-sheet .guide-log { flex: 1 1 0; min-height: 96px; overflow-y: auto; overscroll-behavior: contain; padding: 0; }
        .guide-sheet .guide-intro, .guide-sheet .guide-wait, .guide-sheet .guide-a.is-note,
        .guide-sheet .guide-a .guide-dev, .guide-sheet .guide-a code, .guide-sheet .guide-src { font-size: 14px; }
        .guide-sheet .guide-msg { font-size: 15px; }
        .guide-sheet .guide-acts button, .guide-sheet .guide-acts a { display: inline-flex; align-items: center; min-height: 44px; padding: 0 14px; font-size: 14px; border-radius: 22px; }
        .guide-sheet .guide-src a { display: inline-block; min-height: 44px; line-height: 44px; }
        .guide-sheet .guide-sugg { padding: 0; gap: 8px; flex-wrap: nowrap; overflow-x: auto; overscroll-behavior: contain; }
        .guide-sheet .guide-sugg button { flex: none; white-space: nowrap; min-height: 44px; padding: 0 14px; font-size: 14px; border-radius: 22px; }
        .guide-sheet .guide-form { padding: 0; gap: 8px; }
        .guide-sheet .guide-input { height: 44px; font-size: 16px; border-radius: 22px; }
        .guide-sheet .guide-mic, .guide-sheet .guide-send { width: 44px; height: 44px; }
        .guide-sheet .guide-foot { padding: 0; font-size: 14px; color: var(--text-2); }
        ```

        One scroller (Rev. 5.1). `.guide-log` stays the scroller, as in
        the legacy panel (`guide.js:44`), so `scrollDown()`
        (`log.scrollTop = log.scrollHeight`, `guide.js:252-254`) keeps
        working. The sheet body becomes a flex column; `.guide-sheet`
        fills it; the log takes the free height and scrolls; the voice
        toggle, the question chips (one row that scrolls sideways), the
        form and the footer keep their own height, so the input stays in
        view under the log. When the sheet is too short for all of them
        (phone-p peek after a drag), the log keeps its 96 px floor and the
        rest overflows into the sheet body, which still scrolls
        (`hud.css:240`). For that case `scrollDown()` gains one line under
        `hud`, after its own: `const sb = panel.parentElement; if (hud &&
        sb) sb.scrollTop = sb.scrollHeight;`. While the sheet is closed the
        panel is detached, so `sb` is null and the line does nothing.
        The sheet is opaque (`#1a1510`, as `.hud-sheet:has(.cad)`) and
        has no `backdrop-filter` (F4: the Places list showed through).
        The sizes hold on every pointer, as in the Caderneta. The input
        stays at 16 px so iOS does not zoom on focus (the legacy
        `max-width: 900px` rule, `guide.js:76`).
    *   Keys: G only when `getMode() === 'map'` and `!e.defaultPrevented`.
        The guide's Esc branch (`guide.js:192`) is skipped under `hud`
        (its condition gains `!hud`), so it neither closes nor stops the
        event; the shell's Esc closes the sheet, and `onClose` runs
        `setOpen(false)`.
    *   Answers (D12). In `ask()` the automatic `showOnMap(a.placeId)`
        for the first action (`guide.js:373-374`) runs only without
        `hud`. Under `hud` the answer never moves the map or closes the
        sheet: the guide sheet stays open after every answer, in every
        mode. Without this, `showOnMap` → `select(i)` (`guide.js:275`) →
        the map exclusion rule would close the guide on its own answer.
    *   "Show on map" buttons (`guide.js:284-288`) are drawn only when
        `getMode() === 'map'`; the Google Maps link stays in every mode.
        In map mode a tap on the button runs `showOnMap`: `select(i)`
        closes the guide sheet (Map mode) and the place card takes over.
        That is the player's own choice, so it is the one-panel rule, not
        a fault.
    *   `showOnMap` itself returns `false` under `hud` when `getMode() !==
        'map'`. A button drawn in map mode stays in the log; after a
        switch to walk its tap does nothing, so no map code
        (`cancelModeLoad`, `ui.callout.show`, `frameActive`, `setHash`,
        `main.js:1091-1107`) runs during a walk.
    *   Context in walk. Under `hud` with `getMode() === 'walk'`,
        `context()` (`guide.js:230-235`) sends no `placeId`, and
        `viewCentre` is `unproject(p.x, p.z)` of `getWalkPos()`, not of
        `rig.controls.target`. `refreshSuggestions` (`guide.js:211-215`)
        uses the "no place" question set (as for `i < 0`). The fields and
        their meaning ("the point the visitor looks at") do not change, so
        `api/guide.js` does not change.
    *   Answer text stays `textContent` and links stay `https:` only
        (`guide.js:282`, `:294`).

### The calendar (Phase 4)

All changes sit in `src/calendar.js` (`mountCalendar`) and
`src/calendar.css`. The module stays a static import of `main.js` (F21 is a
Non-Goal), so the legacy path loads as today.

*   `main.js:2408` passes two new options into `mountCalendar`: `hud` and
    `getMode: () => hud?.mode ?? 'map'`. With no entries there is no tool
    and no menu item, as today: nothing to show.
*   Under `hud`:
    *   `body` (the `.calendar-body` node, `calendar.js:115`) also gets
        class `calendar-sheet`. That node is the one passed to
        `hud.open`, so the `.calendar-sheet` rules reach it inside
        `#hud-sheets`. The panel `section.calendar` and its head
        (`calendar-head`, `calendar-close`) stay hidden and unused.
    *   `show()` under `hud` (`calendar.js:211-218`): `open = true;
        btn.setAttribute('aria-expanded', 'true'); renderList();
        hud.open('calendar', body, { height: 'peek', title: t('В городе'),
        onClose, focus: fine.matches ? (body.querySelector('.calendar-item')
        ?? false) : false });`. It does not unhide the panel, and it does
        not call `onOpen` (today `closeOthers`): the map exclusion rule
        does that in map mode, and in walk there is nothing to close.
        `hud.open` owns focus; `show()` skips its own focus line (`:217`),
        whose fallback `closeBtn` is hidden under `hud`.
    *   `onClose` is one function that does the bookkeeping of `close()`:
        `if (!open) return; open = false; btn.setAttribute('aria-expanded',
        'false'); opener = null;`. The shell calls it on ×, on Esc, on the
        one-sheet rule (`hud.js:407`) and on `setMode` (`hud.js:582`). So
        the next tap on the tool or the menu item opens the sheet again.
    *   `close()` under `hud` runs the same bookkeeping first, then
        `hud.close('calendar')`. `hud.close` then calls `onClose`, which
        returns at once (`open` is already false). No loop.
    *   The calendar's own Esc listener (`calendar.js:231-239`) returns at
        once under `hud` (its condition gains `hud ||`), so it neither
        closes nor stops the event; the shell's Esc closes the sheet (R13).
    *   The walk menu item: `hud.menu.add({ id: 'calendar', label: t('В
        городе'), group: 'city', order: 10, icon: CAL, modes: ['walk'],
        onPress: () => (open ? close() : show()) })`. `CAL` is the tool's
        SVG string (`calendar.js:99`), moved into a `const`.
    *   CSS: these rules, at the end of `src/calendar.css` (after its
        `max-width: 900px` block, so they win on order where the
        specificity ties). Inside `#hud-sheets` the body has lost its
        `.calendar` parent, which set the porcelain tokens
        (`calendar.css:15-17`), so `--text` and the rest are the dark
        HUD values again. The rules follow the Caderneta
        (`caderneta.css:7-40`): rows as `.cad-row`, group titles as
        `.cad-h`, small buttons as `.cad-btn`.

        ```css
        .hud-sheet:has(.calendar-sheet) { background: #1a1510; }
        .hud-sheet-body:has(> .calendar-sheet) { display: flex; flex-direction: column; }
        .calendar-sheet { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 0 0 8px; font: 400 15px/1.45 var(--sans); color: var(--text); }
        .calendar-sheet .calendar-group h3 { margin: 12px 0 6px; font: 700 14px/1.2 var(--sans); letter-spacing: 0.08em; color: var(--gold); }
        .calendar-sheet .calendar-item { min-height: 44px; color: var(--text); background: rgba(240, 222, 192, 0.06); border-color: var(--line); }
        .calendar-sheet .calendar-item:hover { border-color: var(--gold); }
        .calendar-sheet .calendar-item-name { color: var(--text); }
        .calendar-sheet .calendar-item-date, .calendar-sheet .calendar-card-date { color: var(--text-2); }
        .calendar-sheet .calendar-card h3 { color: var(--gold); }
        .calendar-sheet .calendar-to-list { min-height: 44px; color: var(--text); background: transparent; border-color: var(--line); }
        .calendar-sheet .calendar-source, .calendar-sheet .calendar-unconfirmed, .calendar-sheet .calendar-unreviewed { font-size: 14px !important; color: var(--text-2); }
        .calendar-sheet .calendar-source a { color: var(--gold); }
        .calendar-sheet .calendar-unconfirmed { color: var(--gold) !important; }
        .calendar-sheet #calendar-go { min-height: 48px; color: #1a1510; background: var(--gold); }
        ```

        One scroller (Rev. 5.1). The `.calendar-body` node stays the
        scroller inside the sheet, as in the legacy panel
        (`calendar.css:42`): it fills the sheet body and scrolls on its
        own, so the sheet body has nothing to scroll. The two resets
        `body.scrollTop = 0` in `renderList()` (`calendar.js:148`) and
        `renderCard()` (`:207`) keep working with no JS change: a card
        opens at its top ("Back to list", the title, the dates), and
        "Back to list" opens the list at its top.

        The `!important` on the two `font-size`/`color` lines is needed
        because the legacy line `calendar.css:78-80` uses it; a more
        specific `!important` wins. The legacy `.calendar` rules do not
        change.
*   "Go there" (D9): drawn only when `getMode() === 'map'`. In map mode it
    calls `close({ focus: false })` (which closes the sheet), then
    `onGo(entry)` as today. `goThere` (`main.js:1272`) and the `cal?.close`
    calls in `select`, `openRoute`, on walk entry and on mode start
    (`main.js:1093`, `:1182`, `:1508`, `:1625`) do not change.
*   Without `hud`: today's panel, unchanged.

### Map mode (G4)

The map keeps its legacy Menu (play-mobile-v1: "map mode has no HUD menu").
`#hud-sheets` is already in the page in every mode under `?hud=2`
(`hud.js:136`), and the Caderneta already opens there from its tools button
(`caderneta.js:48-56`). The guide and calendar tools do the same. The
exclusion rule, in `main.js`:

*   `hud.onSheet((id) => { if (id && hud.mode === 'map') closeOthers(); })`.
    `closeOthers` (`main.js:1301`) closes the place card, the route and the
    search: the panels of `LEGACY_PANELS` (G4). Under `hud` it skips
    `guide?.setOpen(false)`: the one-sheet rule already closes the guide.
*   A legacy panel that opens closes the HUD sheet. One helper in
    `main.js`, a function declaration next to `closeOthers` so it is
    hoisted: `function closeSheet() { if (hud?.mode === 'map' &&
    hud.openId) hud.close(hud.openId); }`. (A `const` there would throw a
    TDZ error, because `createSearch` reads `onOpen: closeSheet` at
    `main.js:914`, before `:1301`.) It is called:
    *   in `select(i)` (`main.js:1091`), right after `cal?.close()`;
    *   in `openRoute(id)` (`:1179`), right after `cal?.close()`;
    *   from the search: `createSearch` (`src/search.js:120`) gets a new
        option `onOpen`, and `open()` (`search.js:345`) calls `onOpen?.()`
        after `isOpen = true`. `main.js:914` passes `onOpen: closeSheet`.
        Without `hud` the helper does nothing.
*   The guide never calls `select` by itself under `hud` (The guide, D12),
    so only the player's own act closes a HUD sheet: a tap on a place, a
    route, the search or "Show on map"; ArrowLeft or ArrowRight on the
    map (`step()`, `main.js:1776-1780`); or a hash change
    (`applyHash` → `select`, `main.js:1008`). The arrows must not reach
    `step()` while focus is inside the sheet: the map key handler's
    panel guard (`main.js:1758`, `t.closest?.('.search, .share-pop')`)
    gains `#hud-sheets`, so it reads `t.closest?.('.search, .share-pop,
    #hud-sheets')`. Esc still passes that guard, as today. Without `hud`
    there is no `#hud-sheets`, so nothing changes.
*   Mode change: `setMode` closes every HUD sheet (G4).

### Content joins

*   **Words (D5, D11).** `festas-store.js` stays the only owner of the
    festas save. Nothing is pushed; learn pulls.
    *   `festas.js` adds `words()` to the object it returns: `[{ key, line
        }]` for each found find (`key: 'f:<set>/<find>'`, `line: find.word`)
        and each word whose word daily is done (`key: 'w:<word id>'`, `line:
        word.word`). It reads `store.read()` and the doc, by the rule of
        `cadernetaModel(...).words` (`festas-core.js:313-320`). `line` is
        `{ pt, en, ru, reviewed }`, the shape of a learn line.
    *   The pure part is `feedWords` in `src/learn-core.js`, exported and
        unit-tested:

        ```js
        // words: [{ key, line }] (festas.words()); known: the Set createStore holds
        // (learn-core.js:205); fed: Map key -> line; ptKeys: Map normPt -> 'g:…' | 'p:…'
        // (learn's own lines); store: createStore(...). Returns the number of
        // changed words: a card added, or a fed key that (re)joined `known`.
        export function feedWords({ words, known, fed, store, ptKeys, today }) {
          let changed = 0;
          const seen = new Set(); // normPt values fed in this call
          for (const { key, line } of words) {
            if (!key || typeof line?.pt !== 'string') continue;
            const pt = normPt(line.pt);
            const own = ptKeys.get(pt);
            if (own) { if (store.add(own, today)) changed++; continue; } // one card per word
            if (seen.has(pt)) continue; // two festas sources, one word
            seen.add(pt);
            const fresh = !known.has(key);
            known.add(key);
            fed.set(key, line);
            if (store.add(key, today) || fresh) changed++;
          }
          return changed;
        }
        export const normPt = (s) => s.trim().toLocaleLowerCase('pt-PT');
        ```

        The count includes keys that rejoin `known`. After a reload, the
        stored `f:` keys are in the save but not in `known` until the first
        `syncWords`; there `store.add` returns false, and without the
        `fresh` test the count would be 0 and an open book would stay
        stale.

        A fed word whose `pt` equals a learn glossary or phrase line adds
        that line's own `g:`/`p:` key: "o museu" (`data/festas.json:90`)
        adds `g:museu` (`data/learn.json:123-124`), so a player who finds
        it gets the card without a Look at the museum. `add` is a no-op for
        a key already stored. Only the `g:` key is added: the entry's
        `p:` phrases follow only through a Look (`openCard`,
        `learn.js:157-158`). Two festas sources with the same `pt` (an
        `f:` find and a `w:` word) give one card: the first key in
        `words()` order wins, and `words()` lists finds before words.
        Limit, accepted: if the second key was stored by an earlier call,
        before the first was found, it stays in the save but is no longer
        in `known`, so it drops out of the book and the counts (an unknown
        key, `learn-core.js:168-172`); its box progress moves to nothing.
    *   `createLearn` gets `festasWords: () => festas?.words() ?? []` from
        `main.js` (null without `FESTAS`). It builds `ptKeys` once from
        `glossary` and `phrases` (`normPt(line.pt)` → `'g:' + id` or
        `'p:' + id`) and keeps `fed = new Map()`. `lineOf(key)` reads
        `fed.get(key)` first, then the `p:`/`g:` lookup (`learn.js:90`).
        `syncWords()` is a thin wrapper: `if (feedWords({ words:
        festasWords?.() ?? [], known, fed, store, ptKeys, today: today() }))
        { refreshBook(); if (panelKind === 'book' && !session) drawBook();
        }` then `markNote()` (Review mark). The explicit `drawBook()` is
        needed: `refreshBook` (`learn.js:261-270`) returns early when the
        due count does not change, and a fed card is due tomorrow, so it
        would not redraw an open book. `api` returns `syncWords`.
    *   Timing: learn calls `syncWords()` once at the end of `createLearn`
        (backfill: every word found before, also while learn was off).
        `main.js` calls `learn?.syncWords()` when festas resolves
        (`main.js:1535`) and from the festas `onEvent` after `festa_find`
        with `type: 'find'` (`festas.js:208`) and after `daily_done` with
        `type: 'word'` (`festas.js:108`). `festasEmit` (`main.js:141`)
        stays as it is, because the Caderneta shares it (`:1569`). The
        hook goes only into the `createFestas` call at `:1535`:
        `onEvent: (name, d) => { festasEmit(name, d); if ((name ===
        'festa_find' && d.type === 'find') || (name === 'daily_done' &&
        d.type === 'word')) learn?.syncWords(); }`. Whichever module loads
        last, the phrase book ends complete.
    *   Store: a new card is box 0, due tomorrow, shown as `${U('box')} 1`
        ("Level 1", "Nível 1", "Уровень 1"). Audio
        and review use `line.pt`, as for learn's own lines. `f:` and `w:`
        keys stay in `braga-learn-v1` when festas is off later:
        `migrateSave` keeps unknown keys (`learn-core.js:168-172`); they
        only leave the counts until the next `syncWords`.
    *   Learn's `api` returns `openBook` (today only in `debug.learn`).
*   **Caderneta → phrase book.** `installCaderneta` gets `openPhraseBook:
    () => learn?.openBook()` and `hasPhraseBook: () => !!learn &&
    hud.mode === 'walk'` from `main.js` (`:1569`). The mode test is
    needed: `learn` is made at the first walk entry (`main.js:1521-1531`)
    and lives on after the walk (`onExit`, `:1537-1546`, does not dispose
    of it; only an update error clears it, `:2166`), so `!!learn` alone
    stays true in map mode, where the map-mode Caderneta
    (`caderneta.js:48-56`) would open the walk sheet `learn` (D5).
    `render()` reads `hasPhraseBook()` on each `open()`, so a learn that
    loads later shows the button at the next open. When it is true, the
    Words section (`caderneta.js:203-216`) ends with
    `<button type="button" class="cad-btn cad-phrasebook">` (text
    `t('Разговорник')`) after its last word line. It is a sibling of the
    `.cad-line` rows, not inside a `button.cad-row`. Its click calls
    `openPhraseBook()`; the learn sheet replaces the Caderneta sheet (one
    sheet). When `hasPhraseBook()` is false (map mode, `/` instead of
    `/play`, `learn` off, or learn not loaded yet) the Words list stays as
    today. Style: the button also carries the existing class `cad-btn`
    (`caderneta.css`, 44 px, `--line`, 14 px), so `caderneta.css` adds
    no rule.
*   **Caderneta ↔ calendar.** Not in this version (Non-Goals, D6).

### Review mark (D7)

The learn-v1 rule (`learn-v1.md:100`): every unreviewed line on screen
carries the mark. Today the `tr` pill covers the learn mission's own lines,
which have no footer. Rev. 3:

*   Fed lines carry their own mark. Festas lines have `reviewed: false`
    (`data/festas.json:31`, `:78`) and festas runs only in preview, but
    learn's footer today depends only on `gate.mark` (`learn.js:118`). Once
    learn's own text passes review, a fed festas word would show with no
    mark. So `learn-core.js` gets a pure `needsMark({ mark, keys, fed })`:
    `mark || keys.some((k) => fed.has(k) && fed.get(k).reviewed !==
    true)`. `footer(keys)` in `learn.js` uses it. Its four callers and
    their keys:
    *   the card (`openCard`): `['g:' + id]`;
    *   the book (`drawBook`): the keys of `store.list()`;
    *   the review (`drawReview`, `learn.js:219-221`, `:250-251`): the
        shown card `[session.keys[session.i]]`; the done screen
        `session.keys` (read before `session = null`);
    *   the errand (`cardOf`, `:288`): `[]`, because the errand shows only
        learn's own lines, so `gate.mark` alone decides.

    `markNote()` sets the menu note from `needsMark({ mark: gate.mark,
    keys: [...fed.keys()], fed })`.
*   Under `hud`, `learn.js` does not mount the badge in `tr`
    (`learn.js:126`). It calls `badge.remove()` next to `chip.remove()`
    and `book.remove()` (`learn.js:123-124`), because the badge is first
    appended to `.learn-root` (`learn.js:113`) and would stay there,
    hidden today only by `root.hidden`. `markNote()` calls `hud.menu.note('learn', on ?
    t('Предпросмотр: часть текстов не проверена') : null)`, at the end of
    `createLearn` and after each `syncWords`. Learn's `dispose` calls
    `hud.menu.note('learn', null)`.
*   `caderneta.js` owns the festas note, because it mounts at boot under
    `FESTAS` (`main.js:1569`) and `festas.js` only in walk. At install it
    runs `Promise.resolve(docLoad).then((d) => { if (d?.mark)
    hud.menu.note('festas', t('Предпросмотр: часть текстов не проверена'));
    })`, and its `dispose` (`caderneta.js:290-295`) calls
    `hud.menu.note('festas', null)`. `festas.js` sets no note.
*   Each sheet with unreviewed text ends with one footer of class
    `hud-foot` (it keeps its old class too, Phase 5):
    festa card, Caderneta (one at the end, not one per section: the four
    `foot(s)` calls at `caderneta.js:174, 185, 215, 224` become one
    `foot(root)` before `return root`), learn card and book (today
    `.learn-footer`, `learn.js:118`), calendar card (today
    `.calendar-unreviewed`, `calendar.js:205`, with its own condition:
    language not ru and the entry not reviewed). For the Caderneta this
    replaces the play-mobile-v2 §3.8 rule "a footer closes every festas
    section" with one footer per sheet; the existing check
    (`check-hud.mjs:1346`, `f.length >= 1`) still holds.
*   The learn mission's lines that the player reads get a suffix while
    `gate.mark` is true (D7). The fields of `data.mission` are `{ pt, en,
    ru, reviewed }` objects (`data/learn.json`), and `street-missions.js`
    shows them through `L()`: `title` and `goal` in the bar and banner
    (`street-missions.js:317-320`), `ask` in the dialog (`:284`, `:300`),
    `done` as a dialog line of the last stop (`:335`), and `dropped` as
    the reason of the failed run (`:286`, `:370`). `giveup` is the
    Give up button label (`:286`) and gets no suffix. Before
    `missions.addExtra` (`learn.js:418`), `learn.js` makes a copy and
    applies, exactly:

    ```js
    const m = structuredClone(data.mission);
    if (gate.mark) for (const f of ['title', 'goal', 'ask', 'done', 'dropped'])
      for (const k of ['pt', 'en', 'ru']) if (typeof m[f]?.[k] === 'string') m[f][k] += ' · ' + data.ui.badge_unreviewed[k];
    ```

    No `street-missions.js` change.

### Social (Phase 7)

*   Under `hud`, `social.js` passes no `onTag` to `createAvatars`
    (`social.js:262`: `onTag: hud ? null : (id) => openPanel(id)`).
    Today `createAvatars` always makes a `<button>`
    (`social-avatars.js:48-53`). It gets no `hud` parameter; Phase 7
    makes it key on `onTag`: `document.createElement(onTag ? 'button' :
    'div')`, with `el.type = 'button'` and the click listener only when
    `onTag` is set. So each tag is a `<div>`, with no tab stop and no
    click listener (D8). `.social-tag` gets `pointer-events: none` in
    `html[data-hud] .social-tag`. The tag
    and its chat bubble keep showing as today, under `#hud` (D14; no hide
    rule, see Non-Goals). The tag is no longer a target, so it leaves the
    check-hud target query and the [1] and [2] faults of F9.
*   Chat icon (F10): `social.js:275` gets two bubbles:
    `<path d="M3 4.5h11v7H8l-3 3v-3H3z"/><path d="M17 8.5h4v7h-2v3l-3-3h-5v-2"/>`.
    Talk keeps `ICONS['mission-talk']`.
*   F17, the phrase row. `.social-phrases` scrolls sideways on phones
    (`social.css:314`). In `social.js`, after the node lookups and the
    `rc` move (after `:380`; `chat` is assigned at `:360`), under `hud`:

    ```js
    const ph = chat.querySelector('.social-phrases');
    const edges = () => {
      const can = ph.scrollWidth > ph.clientWidth + 1;
      ph.classList.toggle('is-scroll-start', can && ph.scrollLeft > 1);
      ph.classList.toggle('is-scroll-end', can && ph.scrollLeft + ph.clientWidth < ph.scrollWidth - 1);
    };
    ph.addEventListener('scroll', edges, { passive: true });
    offLayout = hud.onLayout(edges);
    ```

    `offLayout` is a `let` next to the other node variables (`chat`,
    `roomBtn`), `null` without `hud`. Social's `dispose`
    (`social.js:1642`) calls `offLayout?.()` next to
    `avatars?.dispose()`, so the shell keeps no listener of a disposed
    social (`onLayout` returns the unsubscribe, `hud.js:598-601`).

    `openSheet('chat')` (`social.js:513`) calls `edges()` after
    `hud.open`. `social.css` gets:

    ```css
    html[data-hud] .social-phrases.is-scroll-end { mask-image: linear-gradient(to right, #000 calc(100% - 24px), transparent); }
    html[data-hud] .social-phrases.is-scroll-start { mask-image: linear-gradient(to left, #000 calc(100% - 24px), transparent); }
    html[data-hud] .social-phrases.is-scroll-start.is-scroll-end { mask-image: linear-gradient(to right, transparent, #000 24px, #000 calc(100% - 24px), transparent); }
    ```

*   F17, "Invite a friend". Under `hud`, `social.js` moves the room
    button and its link line to the top of the People body, after the
    panel is built (`:365-366`): `roomBtn.parentElement.prepend(roomBtn,
    inviteEl)`. Without `hud` the order stays as today.

### Budgets

All new UI is DOM: zero draw calls. Baselines measured on
`feat/hud-integration` bea9718 (2026-11-30), `npx vite build`, Node 22:

| File (`dist/static/`) | gzip -9 (B) | Limit |
| --- | --- | --- |
| `index-*.js` | 415 152 | +1 000 per phase (with css) |
| `index-*.css` | 21 845 | (with js) |
| `festas-*.js` + `festas-store-*.js` | 4 775 + 2 249 = 7 024 | 12 000 |
| `caderneta-*.js` + `festas-store-*.js` | 3 398 + 2 249 = 5 647 | 6 000 |
| `guide-*.js` | 6 636 | — |
| `learn-*.js` + `learn-core-*.js` | 3 967 + 2 091 | — |
| `hud-*.js` / `hud-*.css` | 6 215 / 4 603 | — |

Command (each phase, after `npx vite build`):

```sh
for f in dist/static/index-*.js dist/static/index-*.css dist/static/festas-*.js \
  dist/static/caderneta-*.js dist/static/guide-*.js dist/static/learn-*.js \
  dist/static/hud-*.js dist/static/hud-*.css; do
  [ -f "$f" ] && printf '%s %s\n' "$(gzip -9 -c "$f" | wc -c | tr -d ' ')" "$f"
done
```

The glob `festas-*.js` also matches `festas-store-*.js` (the shared chunk
of `festas-store.js` and `festas-core.js`, `play-mobile-v2.md:630`), and
`learn-*.js` also matches `learn-core-*.js`. The loop prints one line per
file, so each chunk shows once. Sum the rows as the table does: the
festas row is `festas-<hash>.js` plus `festas-store-<hash>.js`; the
Caderneta row is `caderneta-<hash>.js` plus the same `festas-store` line.
Do not add a line twice.

The guide sheet styles stay in the lazy guide chunk. The calendar's sheet
code stays in the main entry (F21 is a Non-Goal) and counts against the
+1 000 B of Phase 4. Draw calls: `node scripts/check-walk.mjs --budget
only` and `node scripts/check-walk.mjs --budget only --query
'hud=2&learn=1&festas=1&unreviewed=1&social=1&guide=1' --social-bots 3`.
Phone-l has no probe (D13).

## Alternatives Considered

*   **Keep the guide as a floating button and raise its z-index above the
    HUD.** It fixes F1 only. It still fights every slot (F3), duplicates the
    Menu entry and breaks the "one sheet" rule. Rejected: it moves the
    overlap, it does not remove it.
*   **Give the guide a fourth `rc` button (D2).** `rc` belongs to social, and
    on phone-l the column is at its height limit. Rejected: a fourth button
    pushes Mic below the fold on phone-l.
*   **The guide keeps G; festas lose their key (D3).** A token pickup is the
    action of the moment, and the guide is a tool you open on purpose.
    Rejected: it breaks the "one action, one key" habit of E/F/L.
*   **"/" for the guide in walk (Rev. 1 D3).** On pt-PT and Russian PC
    layouts "/" needs Shift, and the guide's handler rejects Shift
    (`guide.js:198`). Firefox binds "/" to Quick Find. The HUD dispatch
    matches only `Key<letter>` codes (`hud.js:571`). Rejected.
*   **"?" or Shift+G for the guide.** "?" is shifted on every target layout
    and is not a `Key<letter>` code. Shift+G collides with Shift for running
    (`walk.js:640`). Rejected.
*   **A free letter (Q) for the guide in walk.** It works on every layout by
    `e.code`. Rejected for v1: the guide is not an action, so it needs a
    second key path beside the HUD dispatch; the menu is one tap away. Kept
    as a D3 option.
*   **Fix F2 by showing `br` on a fine pointer (undo `hud.css:75`).**
    Rejected: play-mobile-v1 §3.2 keeps the desktop corners clear for the
    mouse view drag; the key chip is the desktop path, and showing it for
    keyless actions is one rule in one place.
*   **Push words with an event (CustomEvent or a HUD bus).** A push loses
    every word picked up before learn loads or while learn is off, and a
    HUD bus puts feature events into the engine shell. Rejected: a pull
    from the festas save on load plus a `main.js` nudge on each find
    covers both and needs no bus.
*   **Two word lists (D5).** Rejected: F7 is the fault; the player learns
    one language, not two lists.
*   **Merge the calendar and the Caderneta into one "Festas" sheet (D6).**
    It gives the clearest model, but it changes two shipped features, two
    save/data owners and the calendar's crowd demand path at once.
    Rejected for this version.
*   **Cross-link the Caderneta and the calendar now (Rev. 2 D6).** It needs
    a year pick for ids that repeat per year, an async count with a 0/0
    case for quiet sets, a ready signal for the late `cal` mount, and a
    button inside expanding set rows. Rejected for this version: the cost
    is four new contracts for a link the player can make through the menu
    (both entries sit in the walk menu). Taken up with the merge question.
*   **A lazy `calendar-ui` chunk (Rev. 2, F21).** It saves main-entry
    bytes but moves the legacy calendar for every visitor and adds a
    "nothing opens" failure. Rejected: this spec keeps the default visitor
    untouched.
*   **Keep the automatic "Show on map" under `hud` and let `select` skip
    the sheet close when the guide opened it.** It needs a "who opened"
    flag in the exclusion rule and shows a HUD sheet beside the place card
    (R1). Rejected for D12.
*   **Rotate objectives in `tc` every few seconds (D4).** It adds motion in
    the player's line of sight, and the play-mobile-v1 motion rules keep the
    HUD still. Rejected.
*   **Nothing for hidden objectives (D4).** Rejected: F11 is a hint fault;
    a silent hide stays a fault.
*   **A separate "+n" button beside the chip.** It nests or crowds a second
    target in `tc` and needs 44 px on touch. Rejected: the mark is a hint,
    and the chip tap is the path.
*   **Keep the red pill (D7).** It keeps `tr` at about 150 px against the
    104 px limit (F8) and shows over sheets it does not describe. Rejected.
*   **"Go up" or an icon-only exit (D1).** "Go up" does not say where it
    goes (F16); an icon alone needs a learned meaning. Rejected for "Map".
*   **Tappable name tags (D8).** 22 px targets under the top row (F9), and
    People already does mute, block and report. Rejected.
*   **"Go there" from walk by leaving and re-entering the walk, or by a
    teleport (D9).** Both change the scene date under a walk that may
    already run a visit and need new `goThere` rules. Rejected for v1: the
    walker gets the dates; the visit stays a map action.
*   **A multi-mode `SHEET_MODES` so map sheets survive a mode change.** It
    adds a table change to an engine file, and a map sheet open over a walk
    start has no use. Rejected.
*   **A guide item in the game menu (D10).** The game is a timed flight
    with its own clue sheet; the guide answers about places on the
    ground, and its context has no game position. Rejected: no use in
    flight, and one more `getMode` branch in the guide.
*   **Find words only (D11).** The Caderneta's Words section already lists
    find words and done word-daily words (`festas-core.js:313-320`). Two
    rules for one list would show a word in the Caderneta that the phrase
    book lacks. Rejected.
*   **A report-only phone-l probe in this spec (D13).** It needs a phone-l
    profile in `check-walk.mjs` and limits in `frame-budget.mjs` (Non-Goals),
    and a number with no limit gates nothing. Rejected: this spec adds no
    draw calls, so the probe belongs to a walk-budget change.
*   **Hide the name tag, keep the bubble (D14).** It still needs the box
    test against slots and sheets that D14 removed (a `ResizeObserver`
    and box caches), and a bubble with no name does not say who spoke.
    Rejected.
*   **Hide the tag and send its bubble to `hud.say` (D14).** The toast
    line is one line for the whole HUD; chat from several players would
    push out mission and festas toasts, and the bubble loses its place
    in the scene. Rejected.
*   **Shorter labels on the place card (D15).** "Walk there" is already
    short; pt and ru labels are longer, and a third label set per
    language adds review work. Rejected.
*   **An ellipsis on the place card buttons (D15).** It hides the verb of
    the main action, and a clipped label still fails F13's "clipped".
    Rejected.
*   **A map-mode phrase book from the Caderneta (D5, Rev. 4).** The learn
    sheet is a walk sheet: `learn` exists only after the first walk entry
    (`main.js:1521-1531`), and its book reads walk state. Rejected: the
    button shows in walk only.
*   **The review suffix on the Give up label too (D7, Rev. 4).** Give up
    is a button label, not a line the player reads as content, and a
    longer label crowds the dialog buttons. Rejected.
*   **Scope the map report rows to `#hud-sheets` (Rev. 4).** Tried in
    Rev. 3 and Rev. 4; each time a reviewer found a legacy target under a
    sheet that geometry alone counts (`measure` has no occlusion test).
    Rejected: map `-all` rows are report-only, and map sheets get narrow
    gate assertions (G8).
*   **Stop Phase 0 on any game `outside` entry.** No audit finding is
    about game mode, and no phase of this spec owns `game-hud.js` beyond
    its two menu items. Rejected for "no new outside target" (G1).
*   **Hide `rc` while the walk menu is open (F14, Rev. 5.1).** The rule of
    the sheets (`hud.css:261`), with a `data-menu` flag. The menu is
    right-aligned under `tr` and reaches down to the viewport edge, so it
    also covers `br` and, on phone-p, the right part of a tappable `tc`.
    One hidden slot would not zero `walk-menu-all`; hiding three slots on
    every menu open makes the screen jump for a menu that a press outside
    closes. Rejected for the top-layer rule (Changes to the shell 3).
*   **Scroll the sheet body in place of the guide log and the calendar
    body (Rev. 5).** Rev. 5 set both to `overflow: visible`, so
    `scrollDown()` and the two calendar resets wrote to a node that does
    not scroll. Rejected in Rev. 5.1: each keeps its own scroller, as in
    the legacy panels.
*   **Move the HUD into one framework component tree (rewrite).** No
    framework is in the repo, and the current shell passes its gates.
    Rejected: cost with no fault fixed.

## Risks & Mitigations

Every phase is one commit behind `?hud=2` (and the feature flags). No city
sets `hud_default`, so a default visitor never runs the new code. The
shared files (`calendar.js`, `search.js`, `style.css`) change only inside a
`hud` branch or an `html[data-hud]` rule; the regression gate runs
`check-calendar-ui.mjs` without `hud=2` to prove the legacy path.

Rollback. A revert of phase P reverts every phase whose "Depends on"
list (Order) holds P, newest first, then P, then runs the gates of the
phase before P. Every code phase edits `check-hud.mjs`, so in practice
this is every later code phase: `git revert <8> … <P+1> <P>` in that
order applies cleanly. Reverting P alone, with later phases kept, needs
manual conflict resolution in the shared files (`check-hud.mjs`,
`hud.js`, `hud-core.js`, `main.js`, `learn.js`) and is not the plan.

The risk numbers skip R3 and R4: both rows were removed (Rev. 4 change
log), and the other numbers stay so that the review logs stay valid.

| # | Risk | Mitigation | Phase |
| --- | --- | --- | --- |
| R1 | A HUD sheet and a legacy map panel (`LEGACY_PANELS`, G4) show at once in map mode; or the rule closes a sheet the player did not leave. | The exclusion rule (Map mode); the guide answer never calls `select` under `hud` (D12). Gate states `map-guide` and `map-calendar` open with the Sé place card first and assert `document.querySelector(LEGACY_PANELS) === null` while the sheet is open; `map-guide` asserts the sheet stays open after the stub answer. | 2, 4 |
| R2 | The guide's G fires with a festa action in walk, or while typing. | G only in map under `hud`; `e.defaultPrevented` and field checks. The guard is the `festas-find-guide` assertion that `__braga.guide.open` stays false after G; `keyClashes` cannot see the guide's raw listener (Changes to the shell 2). | 1 |
| R5 | Words found while learn is off are lost. | Pull on every learn start (backfill); `migrateSave` keeps unknown keys. | 5 |
| R6 | Fed keys drop out of the phrase book counts until festas loads. | `syncWords` runs when festas resolves; the gap is the festas chunk load on walk entry. Accepted. | 5 |
| R7 | The guide sheet shows typed text and API answers (injection). | Text stays `textContent`; links stay `https:` only, `rel="noopener noreferrer"` (`guide.js:282-298`). Phase 2 review checks that no `innerHTML` takes answer or question text. | 2 |
| R8 | Phone-l draw calls rise unseen (no limit). | Accepted (D13): all new UI is DOM, so this spec adds no draw calls; the phone-l probe is a walk-budget change of its own. | — |
| R9 | Q9's cause is larger than one fix. | Spike 5a is time-boxed and changes no app code; the fix is its own phase. | 5a, 6 |
| R10 | The Caderneta chunk has 353 B headroom (5 647 of 6 000 B). | No cross-links (D6); the Caderneta adds one button (reusing `.cad-btn`), one note call and one footer in place of four. Phase 5 measures. Fallback over the limit: the festas note moves from `caderneta.js` to `main.js` next to `installCaderneta` (`main.js:1568-1569`, where `festasDocLoad` exists): `festasDocLoad.then((d) => { if (d?.mark) hud?.menu.note('festas', t('Предпросмотр: часть текстов не проверена')); })`; it then counts against the main entry's +1 000 B. Still over: Phase 5 stops and reports. | 5 |
| R11 | Forks get every changed file by `sync-engine.sh` (all of `src/` and `scripts/` but `check-walk.mjs`, `play-mobile-v1.md:77`), not only the shell. | No Braga data in the three shell files; the shell's new strings are `t()` keys in the synced `src/locales/ui.js`; the moved features mount only with their Braga data file or flag (Guimarães has none of `calendar.json`, `festas.json`, `learn.json`). With no `group`, a fork's menu is one untitled list as today. A note in each phase commit message for the fork owners; a fork smoke test is a Non-Goal. | 1–8 |
| R12 | Removing the pill hides the learn review mark (`learn-v1.md:100`); or a fed festas word shows with no mark once learn's own text is reviewed. | Menu note, one footer per sheet, suffix on the learn mission lines (D7); `needsMark` counts fed lines. `walk-menu-learn` and `gateLearn` assert the note and the suffix (Phase 3); the sheet states assert one `.hud-foot` (Phase 5); `learn.test.mjs` covers `needsMark`. | 3, 5 |
| R13 | Two Esc handlers act on one key press. | Listener order is not the guard: the shell (`hud.js:560`, `:566`) calls `stopPropagation`, not `stopImmediatePropagation`, and the shell, the guide (`guide.js:187`) and the calendar (`calendar.js:231`) are all capture listeners on `window`, so all three run. The guard is that under `hud` the guide's and the calendar's Esc branches return at once, and their `open` is already false after `onClose`. Phase 2 and Phase 4 gates press Esc once and assert one close and a reopen on the next tap. | 2, 4 |
| R14 | The audit gate states fail for faults a later phase fixes, or for legacy map faults no phase fixes. | All-flags states run only in `--report`; each phase gates only its own states (Phase gates) and zeroes only walk `-all` rows that it or an earlier phase fixes. Map `-all` rows never join `--zero` (`--zero` refuses them), so a legacy map fault never fails a phase. Map sheets are gated by narrow assertions over the HUD roots in `map-guide`, `map-calendar`, `map-caderneta` (G8). Bots join only the `chat` state, from Phase 7, when tags stop being targets. | all |

## Detailed Implementation

Each phase is one agent and one commit on `feat/hud-integration` (or a
branch from it).

### Order

Phase 0 first. Then Phases 1 and 2 (the two critical faults), then 3 and 4
(the entry points), then 5, 5a, 6, 7 and 8. The rollback rule (Risks &
Mitigations) reads the "Depends on" column.

The rule for the column: a phase depends on every earlier phase that
edits a file it edits, and on every phase whose feature it uses. Every
code phase edits `scripts/check-hud.mjs` (`GATE_STATES` and its own gate
functions), so the chain is linear. The "Shared files" column names the
other overlaps, from the phase file lists.

| Phase | Depends on | Shared files (besides `check-hud.mjs`) | Feature use |
| --- | --- | --- | --- |
| 0 | — | `feature_list.json`, `claude-progress.md` (with 8) | Gate only. |
| 1 | 0 | — | `festas-find-guide` uses the Phase 0 harness. |
| 2 | 0, 1 | `hud.js`, `guide.js`, `main.js` (1) | Phase 1 passes `hud`, `getMode`, `getWalkPos` to `createGuide`. |
| 3 | 0, 1, 2 | `hud.js`, `hud-core.js`, `hud-core.test.mjs` (1); `hud.js` (2) | The menu table holds the guide item of Phase 2. |
| 4 | 0–3 | `main.js` (1, 2) | `onSheet`, `closeSheet`, search `onOpen` (2); `menu.add` with `group` (3). |
| 5 | 0–4 | `festas.js`, `main.js` (1, 2); `learn.js`, `caderneta.js`, `locales/ui.js` (3); `calendar.js`, `main.js` (4) | `menu.note`, `markNote` (3); the calendar sheet (4). |
| 5a | 0 | none: it edits only this spec (Rev. 6) and `docs/evidence/hud-one-v1/q9.md` | The `learn` gate state and the Phase 0 harness. |
| 6 | 0–5, 5a | `learn.js` (3, 5); `hud.js`, `hud-core.js`, `hud-core.test.mjs` (1, 3) | The fix shape (5a); the `learn` gate's `.hud-foot` assertion (5). |
| 7 | 0–6 (not 5a) | `hud.js`, `hud-core.js`, `hud-core.test.mjs` (1, 3, 6); `hud.css` (3); `festas.js` (1, 5); `locales/ui.js` (3, 5); `social.js` (1) | `walk-all` zero needs the guide button gone (2) and the `tr` pill gone (3). |
| 8 | 0–7 (not 5a) | `walk.js` (3); `feature_list.json`, `claude-progress.md` (0) | The final gate runs every state. |

### Phase gates

Every phase passes all of these. Phases 1–7 never fail on a fault that a
later phase fixes. Numbers in brackets ([1]–[11]) are the check-hud
assertions of play-mobile-v1 §6.3, as listed in the header of
`scripts/check-hud.mjs` (`:16-21`): [1] tap size, [2] overlaps, [3] text
size, [11] keys.

1.  `npm test` and `npm run verify`.
2.  Regression: `node scripts/check-hud.mjs --base <served build>` in gate
    mode with the default `GATE_STATES` (`check-hud.mjs:296`) at phone-p,
    phone-l, tablet and desktop × en, pt, ru. No `--query`: the states
    keep their own flags. From Phase 4 on, also `check-calendar-ui.mjs`
    twice: without `--query` (the legacy calendar) and with `--query
    hud=2` (the calendar sheet, Phase 4).
3.  The phase's own gate states (listed per phase), same sizes and
    languages, must pass. A phase adds its states to `GATE_STATES`.
4.  Report, with the all-flags states. Their names end in `-all`:
    `walk-all`, `walk-menu-all`, `guide-all`, `map-guide-all`,
    `calendar-all`, `map-calendar-all`. They run only in report mode; a
    state name that ends in `-all` loads with `ALL_QUERY` (Phase 0) and
    ignores `--query`, so no name has two flag sets. Every gate state has
    one fixed flag set, listed in the gate state table (Phase 0).
    Command:

    ```sh
    node scripts/check-hud.mjs --report \
      --states walk-all,walk-menu-all,guide-all,map-guide-all,calendar-all,map-calendar-all \
      --json docs/evidence/hud-one-v1/phase-<n>.json [--zero <the phase's rows>]
    ```

    `--zero a,b` (Phase 0 adds it): after the JSON is written, the run
    exits 1 when any row of a listed state, at any size and language, has
    a non-empty `small`, `over`, `tiny`, `offscreen` or `outside`, or has
    `fail`, or is `skipped`. It prints each such row. `--zero` refuses a
    state whose name starts with `map` (exit 2): map `-all` rows are
    report-only (G8). `covered` does not count: the gate states judge
    coverage per size through `sheetPass`.
    Each phase names the rows it adds ("Report rows to zero"). The
    lists are cumulative: a phase's `--zero` list holds its own rows and
    every row an earlier phase added:

    | Phase | `--zero` list |
    | --- | --- |
    | 0, 1 | none |
    | 2 | `guide-all` |
    | 3 | `guide-all,walk-menu-all` |
    | 4, 5, 5a, 6 | `guide-all,walk-menu-all,calendar-all` |
    | 7, 8 | `walk-all,walk-menu-all,guide-all,calendar-all` |

5.  Budgets: both `check-walk --budget only` runs pass; the bundle command
    meets G7.

### Phase 0 — gate first (no app change)

Why: every later phase needs the faults measured before it fixes them.

*   `scripts/check-hud.mjs`:
    *   `const ALL_QUERY =
        'hud=2&learn=1&festas=1&unreviewed=1&social=1&guide=1&socialUrl=ws://localhost:8790'`.
        The `-all` states run in report mode only. Each one:
        *   loads with `ALL_QUERY` in place of `--query`, and counts as
            hud on (`const on = hudOn || state.endsWith('-all')`, next to
            `hudOn`, `:224`);
        *   starts the social server as the `chat` state does (fixed port
            `SOCIAL_PORT = 8790`, `:50`, with its busy check, `:192-196`;
            the report start at `:230` runs when `STATES` holds `chat` or
            any `-all` state). No bots in report mode;
        *   opens its own context, because report mode uses one context
            per size (`:237`) and cannot seed per state. It does what
            `runFestas` does: `newCtx`, then `addInitScript` with
            `FESTAS_SEED` (`:1310`; the seed script at `:1364-1368`), then
            `page.clock.setFixedTime` with the `festas-daily` clock
            (`:1319`; the call at `:1376`). There is no `--preset` flag.
    *   `urlFor` (`:79-86`) gains one branch before the others: a name
        ending in `-all` gives `` `${BASE}${q}#place=se-braga&${HASH}` ``
        when it starts with `map`, else `` `${BASE}play${q}#walk&${HASH}` ``,
        with `q = ?intro=0&lang=<lang>&` + `ALL_QUERY`.
    *   `enter` (`:159`) gains one branch per `-all` state. It returns
        `false` when the state cannot be reached, so the row is
        `{ skipped: 'state not reached' }` (`:253`), as for `ride`:
        *   `walk-all`: nothing; the settled walk.
        *   `walk-menu-all`: click `.hud-menu-btn` (as `gateMenu`, `:559`).
        *   `guide-all`: if `.guide-fab` is in the document (before
            Phase 2), click it; else click `.hud-menu-btn`, then the
            `#hud-menu [role^=menuitem]` whose text is
            `ASK_GUIDE[lang]` (`{ en: 'Ask the guide', pt: 'Perguntar ao
            guia', ru: 'Спросить гида' }`, `src/locales/ui.js:259`);
            false when neither exists. Then fill `.guide-input` with
            "O que é isto?", press Enter, and wait (8 s) for one `.guide-a`.
        *   `calendar-all`: click `.hud-menu-btn`, then the menu item with
            text `IN_CITY[lang]` (`{ en: 'In the city', pt: 'Na cidade',
            ru: 'В городе' }`, `:30`); false when it is absent (before
            Phase 4). Measured with the list shown.
        *   `map-guide-all` and `map-calendar-all`: wait (8 s) for
            `.callout.is-open` (the Sé place card), then the map Menu
            tool (below). `map-guide-all` then asks the stub question as
            `guide-all` does. `map-calendar-all` clicks the first
            `.calendar-item` and is measured with that card shown: one
            row, not two.
    *   `isWalkState` (`:87`) becomes `(s) => !s.startsWith('map') && s
        !== 'game'`, so every map state (`map-guide`, `map-calendar`,
        their `-all` forms) skips the 120 s walk wait (`:153`). Today's
        list already treats `map-caderneta` as a map state.
    *   Gate mode, map states. `gateUrl` (`:297-304`) sends `map-guide` and
        `map-calendar` to the `map-place` URL (`#place=se-braga`). In
        `runGate` the non-walk branch (`:336-339`) dispatches `game` to
        `gateGame`, `map-guide` to `gateMapGuide` (Phase 2),
        `map-calendar` to `gateMapCalendar` (Phase 4), and every other map
        state to `gateMap` as today. Probe roots, stated once:
        *   `map` and `map-place`: `common(…, { page: true })`, the whole
            `<body>` (`:392`), as today. Their legacy faults are what
            these states gate, and they pass today.
        *   `map-caderneta`, `map-guide`, `map-calendar`: `common(…)`
            with `page: false`, so `probe` reads only `#hud`,
            `#hud-sheets` and `#hud-menu` (`:392`), as `gateMapCaderneta`
            does today (`:1459`). Legacy map nodes are never in their
            target list.
    *   Gate states of this spec, one flag set each. A table
        `STATE_FLAGS` in `check-hud.mjs` holds the extra query; `gateUrl`
        appends it. "Festas context" means the state joins
        `FESTAS_STATES` and runs through `runFestas` with the seed and the
        clock named here.

        | State | Phase | Route | Extra query | Context |
        | --- | --- | --- | --- | --- |
        | `festas-find-guide` | 1 | walk | `guide=1` | festas, seed and clock of `festas-find` |
        | `guide` | 2 | walk | `guide=1` | plain |
        | `map-guide` | 2 | map, `#place=se-braga` | `guide=1` | plain |
        | `walk-menu-learn` | 3 | walk | `learn=1&festas=1&unreviewed=1` | plain |
        | `calendar` | 4 | walk | `now=2026-11-27T12:00` | plain |
        | `map-calendar` | 4 | map, `#place=se-braga` | `now=2026-11-27T12:00` | plain |
        | `festas-find-learn` | 5 | walk | `learn=1` | festas, seed and clock of `festas-find` |
        | `caderneta-learn` | 5 | walk | `learn=1` | festas, seed and clock of `caderneta` |
        | `mission-daily` | 7 | walk | — | festas, seed `{}` and clock of `festas-daily`; then the mission as the `mission` state starts it |

        `festas` states get `festas=1&unreviewed=1` from `gateUrl` as
        today. `calendar` and `map-calendar` pin the date the way
        `check-calendar-ui.mjs` does (`:104`), so the Natal 2026 entry is
        in the list. Waits: `runFestas` calls `waitPage(page, 'walk')`
        (`:1386`), which never waits for the missions. For
        `mission-daily` it calls `waitPage(page, 'talk')`, which adds the
        `__braga.missions` wait (`:156`). `caderneta-learn` and
        `festas-find-learn` wait up to 30 s for `__braga.learn` before
        their first step, because learn loads after the missions chunk
        (`main.js:1521-1531`).
    *   The six `-all` names join `REPORT_STATES` (`:65`) and run through
        `--report` (`:4-12`) with the `urlFor` and `enter` branches above.
    *   `--zero <states>` (Phase gates, item 4).
    *   How a state reaches a map Menu tool, on every size: click
        `#tools-toggle` when it is visible (phones: the tools sit in the
        Menu sheet), then the tool (`#guide-toggle`, `#calendar-toggle`).
    *   Guide stub: `page.route('**/api/guide', (r) => r.fulfill({ status:
        200, contentType: 'application/json', body: JSON.stringify({
        answer: 'A Sé de Braga é a catedral mais antiga de Portugal.',
        actions: [{ type: 'fly_to', placeId: 'se-braga', name: 'Sé de
        Braga', lat: 41.5503, lon: -8.4270 }], sources: [{ title: 'Sé de
        Braga', url: 'https://example.org/se' }] }) }))`, the reply shape
        of `api/guide.js:7-9`. It is installed before `goto` in `guide`,
        `map-guide`, `guide-all` and `map-guide-all`.
    *   The G1 measure. `measure` (`:90`) takes one object, because
        `page.evaluate` passes one argument: `measure({ touch, outside
        })`. Its one caller (`:258`) passes `{ touch: !!v.hasTouch,
        outside: !state.startsWith('map') }`. Every other column stays as
        today: the whole page. There is no `scope` argument.
        *   With `outside` true, a report column `outside` lists the
            targets of the query (`:102`) that are not inside `#hud`,
            `#hud-sheets`, `#hud-menu` or a `dialog`, and not exempt.
            `OUTSIDE_EXEMPT = '.attribution, #labels'` reuses what
            `measure` has: the query already drops `#labels` (`:102`),
            and `exempt` (`:103`) becomes `(el) =>
            !!el.closest(OUTSIDE_EXEMPT)`.
        *   With `outside` false (map rows), the column is `null`.

        Phase 0 lists every `outside` entry of its walk rows in the
        README. Each must map to a finding with a fixing phase. An entry
        that no phase fixes stops Phase 0: the spec gets a revision
        (move it, or add it to `OUTSIDE_EXEMPT` with a reason) before
        Phase 1.
    *   Phase 0 also records the `game` rows: `node scripts/check-hud.mjs
        --report --states game --query 'hud=2&report=1' --json
        docs/evidence/hud-one-v1/phase-0-game.json`. The query matches
        what `gateUrl` gives the `game` gate state (`:299`). This file is
        the "no new outside target" baseline of G1; Phase 8 compares
        against it. No game entry stops Phase 0 (Non-Goals).
*   `docs/evidence/hud-one-v1/phase-0.json` and a `README.md` there: the
    report, both draw-call runs and the bundle table. Expected faults in
    the report: F1–F8 (audit §4, Phase 0). F9 cannot show: report mode
    starts the social server without bots, so no name tag is on screen.
    The `chat` gate state with bots proves the F9 fix in Phase 7.
*   `feature_list.json`: entry `braga-066` with the fields of `braga-065`
    (`id`, `priority`, `area: "play"`, `title`, `user_visible_behavior`,
    `status: "in-progress"`, `verification`, `evidence`, and `notes`,
    `feature_list.json:1344`; `notes` may be an empty string).
    `claude-progress.md`: one session entry with the baseline numbers.
*   Report rows to zero: none (Phase 0 only records).

### Phase 1 — F2 and keys (critical)

Why: a desktop player must reach every action; one table for keys.

*   `src/hud-core.js`: `chipFor(a)` and `keyClashes(pairs)`.
*   `src/hud.js`: `renderAction` uses `chipFor`; `action.set` records
    `kbdSeen`; `state.keyClashes`.
*   `scripts/hud-core.test.mjs`: `chipFor` with and without `kbd`, and
    with no action; `keyClashes` on the Keys table fixture (no clash), on a
    clash fixture (`festa-pick` and `guide-x` on G), and on `mission-off` +
    `mission-ride` on F (one owner, no clash); no HUD row of the fixture
    uses a non-HUD key (V, M, W, A, S, D).
*   `src/festas.js`: drop the `keyG = true` parameter (`:39`); `const kbd =
    keyG ? 'G' : null` (`:262`) becomes `'G'`. This supersedes the
    `keyG` rule of play-mobile-v2 §6.6 and §6.7 (D3).
*   `src/main.js`: drop `festasKeyG` (`:140`, with its trailing comment)
    and `keyG: festasKeyG` (`:1535`); pass `hud`, `getMode` and
    `getWalkPos` to `createGuide` (`:2539`).
*   `src/guide.js`: accept `hud`, `getMode` and `getWalkPos`; under `hud`,
    G only when `getMode() === 'map'` and `!e.defaultPrevented`.
*   `src/social.js:1572`: match `e.code === 'KeyM'` in place of `e.key ===
    'm' || e.key === 'M'` (Keys). Social runs only with `?social=1`.
*   `scripts/check-social.mjs`, step d (voice near; its server runs with
    `--open-talk`, so the room allows voice and M acts): at the end of
    the step, with no dialog open and focus on `document.body`, page A
    dispatches `new KeyboardEvent('keydown', { code: 'KeyM', key: 'ь',
    bubbles: true, cancelable: true })` on `window` and asserts
    `defaultPrevented` is true (a ru-layout M reaches the mic toggle);
    then the same with `{ code: 'KeyN', key: 'm' }` and asserts it is
    false (a layout that puts "m" on another key does not). Each toggle
    the first event makes is undone by a second KeyM event. Phase 1 runs
    `node scripts/check-social.mjs --steps d`.
*   `scripts/check-hud.mjs`: gate state `festas-find-guide` (the
    `festas-find` set-up plus `guide=1`). Desktop: the chip reads "G · Pick
    up" in the UI language; a mouse click on the chip writes the find to
    `braga-festas-v1`; on a second token G does the same;
    `__braga.guide.open` stays false (not `.guide` hidden: from Phase 2
    the panel under `hud` is `.guide-sheet`). Touch sizes: `br` shows Pick
    up. [11] asserts
    `hud.state.keyClashes` is empty at the end of the state.
*   Report rows to zero: none (the gate state covers F2).

### Phase 2 — F1, F3, F4 (guide into the HUD)

Why: the guide is the last feature outside the shell in walk mode.

*   `src/hud.js`: `onSheet(cb)`.
*   `src/guide.js`: the guide section of Proposed Architecture, with its
    CSS block and the one `scrollDown()` line under `hud` (`:252-254`).
*   `src/main.js`: the map exclusion rule (`onSheet`, `closeOthers`,
    `closeSheet` in `select`, `openRoute` and the search `onOpen`); the
    map key guard gains `#hud-sheets` (`:1758`, Map mode).
*   `src/search.js`: the `onOpen` option (`:120`, called in `open()`,
    `:345`).
*   Strings: none new (`'Спросить гида'`, `'Гид'` exist,
    `src/locales/ui.js:259`).
*   `scripts/check-hud.mjs`: gate states `guide` and `map-guide` with
    `hud=2&guide=1` (their own flags; the all-flags runs are `guide-all`
    and `map-guide-all`). `guide` enters through "⋯" › "Ask the guide"
    (the floating button is gone under `hud`); `map-guide` through the map
    Menu (Phase 0: `#tools-toggle` when visible, then `#guide-toggle`).
    `map-guide` runs in `gateMapGuide`, with probe roots `#hud`,
    `#hud-sheets`, `#hud-menu` (`page: false`, Phase 0). Asserts in both:
    *   the guide panel is never in `<body>` (The guide, the panel
        contract): after load, `document.querySelectorAll('.guide-sheet,
        .guide-input, .guide-log').length === 0`; while open, exactly one
        `.guide-sheet`, inside `#hud-sheets`; after × and after Esc, zero
        again; `#guide-toggle` has no `aria-controls`.
    *   the sheet is open: `__braga.hud.state.openId === 'guide'`; [1]–[4]
        of `common` over the HUD roots: no target under 44 px on touch,
        no overlap, text ≥ 12 px and sheet body ≥ 14 px; no `.guide-fab`.
    *   Coverage by size, through `sheetPass` (`:771`): phone-p `full` has
        no coverage limit (no slot over it, [2]), phone-p peek after the
        handle snap and phone-l panel ≤ 45 %, tablet and desktop panel no
        limit (the grid pads, `hud.css:277-278`).
    *   One stub question (Phase 0 stub, `fly_to se-braga`). After the
        answer shows: `openId` is still `'guide'`; `location.hash` has no
        `place=`; `#callout` is hidden.
    *   One scroller (The guide, CSS), at every size with the sheet at
        its open height (phone-p `full`, the right panel elsewhere): ask
        the stub question a second time and wait for two `.guide-a`.
        Then `getComputedStyle(.guide-log).overflowY === 'auto'`; the
        box of the last `.guide-a` meets the box of `.guide-log` (the log
        scrolled to the newest reply); and the `.guide-input` box lies
        inside the `.hud-sheet-body` box (each edge within 1 px).
    *   `guide` (walk) also: the G1 measure is empty; no button whose text
        starts with `t('Показать на карте')` in the sheet; the sent
        context (`__braga.guide.last.payload.context`, kept today by
        `guide.js:370`) has no `placeId`, and its `viewCentre` is within
        0.0005° of `__braga.guide.unproject(s.x, s.z)` for `s =
        __braga.walk.state`. Phase 2 adds `unproject` to the guide's debug
        `api` (`guide.js:460`).
    *   `map-guide` also: the Sé place card is closed after the guide
        opens, and `document.querySelector(LEGACY_PANELS)` is null while
        `openId === 'guide'` (G4). The button label uses the localized
        landmark name, not the stub's `name` (`guide.js:286`: en "Braga
        Cathedral", `src/locales/en.js:20`; ru "Собор Браги",
        `data/landmarks.json:235`). So the gate clicks the first `.guide-acts
        button` whose text starts with `SHOW_ON_MAP[lang]` (`{ en: 'Show
        on the map', pt: 'Mostrar no mapa', ru: 'Показать на карте' }`,
        `src/locales/ui.js:270`). The click closes the guide (`openId ===
        null`) and shows the place card (`#callout` visible, hash has
        `place=se-braga`).
    *   Esc, in both: one press closes the sheet (`openId === null`,
        `__braga.guide.open === false`), and the next entry tap opens it
        again (R13).
    *   `map-guide`, arrows: with focus on the sheet's voice toggle,
        ArrowRight leaves `openId === 'guide'` and the hash unchanged.
*   `map-caderneta` (existing gate state, `gateMapCaderneta`) gains the
    G4 assertion, because the exclusion rule now covers it (G4): before
    the tools button, it sets `location.hash = 'place=se-braga'` and
    waits for `.callout.is-open`; after the Caderneta opens,
    `document.querySelector(LEGACY_PANELS)` is null.
*   Report rows to zero: `guide-all` (F1, F3). `map-guide-all` stays
    report-only (G8); F4 is gated by `map-guide`.

### Phase 3 — F5, F15, F8 (pill), F14 (menu)

Why: the walk menu becomes the one door to every feature.

*   `src/hud-core.js`: `menuModel(items, mode)`.
*   `scripts/hud-core.test.mjs`: grouping, order, insertion order on a
    tie, empty groups hidden, the default group `settings`, mode filter.
    (`menuModel` returns only `[{ group, items }]`; the "titles only with
    two or more groups" rule lives in `openMenu`, so check-hud tests it.)
    One fixture is the callers table below, as `{ id, group, order, modes
    }` rows; the test asserts: walk mode gives `play` [Stamp book, Phrase
    book], `city` [In the city, Ask the guide], `settings` [Left-handed,
    Fix the map]; game mode gives `settings` [Left-handed, Sound,
    Controls] (Left-handed has `modes: ['walk', 'game']`, `hud.js:543`).
*   `src/hud.js`: `menu.add({ group, order, icon })`, group titles (the
    shell's own `t()` keys), icons, max-height in JS and scroll,
    `menu.note(key, text)`, `data-menu-id` on each item. The built-in
    Left-handed item (`hud.js:540`) gets `group: 'settings', order: 10`.
*   `src/hud.css`: `.hud-menu-item` (flex), `.hud-menu-group`,
    `.hud-menu-note`, `.hud-menu-icon` and its `svg` rule, and
    `overflow-y: auto` on `.hud-menu` (the exact rules in Changes to the
    shell 3).
*   Callers and their groups:

    | Item | File | Group, order | Icon |
    | --- | --- | --- | --- |
    | Stamp book | `caderneta.js:47` | play, 10 | `BOOK_SVG` (`caderneta.js:34`) |
    | Phrase book · N | `learn.js:268` | play, 20 | new `BOOK_ICON` in `learn.js`: `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 2.5h7a1.5 1.5 0 0 1 1.5 1.5v9.5H5A1.5 1.5 0 0 1 3.5 12zM6 6h4M6 8.5h2.5"/></svg>` |
    | In the city | `calendar.js` (added in Phase 4, see note) | city, 10 | the calendar SVG (`calendar.js:99`) |
    | Ask the guide | `guide.js` (Phase 2) | city, 20 | `MIC` (`guide.js:26`) |
    | Left-handed | `hud.js:540` | settings, 10 | none |
    | Sound | `game-hud.js:247` (game) | settings, 20 | none |
    | Controls | `game-hud.js:248` (game) | settings, 30 | none |
    | Fix the map | `walk.js:499` (`report=1`) | settings, 30 | none |

    Note: "In the city" joins the walk menu in Phase 4, when the calendar
    can open as a sheet. Phase 3 asserts the groups without it.
*   `src/game-hud.js` (`:247-248`): `shell.menu.add({ id: 'game-sound',
    …, group: 'settings', order: 20 })` and `shell.menu.add({ id:
    'game-help', …, group: 'settings', order: 30 })`. Without these
    arguments both take `order = 0` and sort before Left-handed.
*   `src/walk.js` (`:499`): `hud.menu.add({ id: 'report', …, group:
    'settings', order: 30 })`.
*   `src/learn.js`: no badge in `tr` under `hud`; `markNote()` with
    `gate.mark` only (the fed part joins in Phase 5); `menu.note('learn',
    null)` in `dispose`; the suffix on the learn mission lines (D7, the
    exact transform in Review mark); the phrase book item passes `group:
    'play', order: 20, icon: BOOK_ICON`.
*   `src/caderneta.js`: the menu item (`:47`) passes `group: 'play',
    order: 10, icon: BOOK_SVG`; `menu.note('festas', …)` after `docLoad`
    resolves with `mark`; `menu.note('festas', null)` in `dispose` (Review
    mark). `festas.js` sets no note.
*   `src/locales/ui.js`: the Phase 3 rows of the Strings table. Each
    phase adds its own rows (Strings, column "Phase").
*   `scripts/check-hud.mjs`:
    *   gate state `walk-menu` extended and new gate state
        `walk-menu-learn` (`learn=1&festas=1&unreviewed=1`): group titles
        and items per flag set; titles drawn only when two or more groups
        have items (`walk-menu` with no feature flag: Left-handed alone,
        no title); `tr` box ≤ 104 px wide; menu items ≥ 44 px on touch;
        the menu box inside the viewport at phone-l (last item reachable
        by scroll); exactly one `.hud-menu-note`, whose text is
        `t('Предпросмотр: часть текстов не проверена')` in the UI
        language.
    *   The top-layer rule (Changes to the shell 3) in both overlap
        loops: `measure` (`:105-111`) and `probe` (`:418-424`).
    *   `gateMenu` (`:558`, runs for `walk-menu` and `walk-menu-learn`)
        proves the rule at every size, with the menu open: for every
        visible target of the HUD roots outside `#hud-menu` whose box
        meets the menu box by more than 4×4 px, `document.elementFromPoint`
        at the centre of the shared box returns a node inside
        `#hud-menu`. (This is the occlusion test that `measure` does not
        have.)
    *   `openCadMenu` (`:1336-1343`) taps by item, not by position:
        `` tapSel(G, '#hud-menu [data-menu-id="caderneta"]') `` in place
        of the `nth-child` selector at `:1341`. Today `nth-child` counts
        every child of `#hud-menu`; from Phase 3 the note and the group
        titles are children too, so with `festas=1&unreviewed=1` it hits
        the wrong node. The text check before it (`items.indexOf`,
        `:1339-1340`) stays. The other menu sites keep working: they
        match by text (`:1094`, `:1295`, `:1410`) or take the last item of
        the game menu (`:1222`), which stays `game-help` (settings, order
        30); the game menu has one group, so no title is drawn.
    *   `gateLearn` (`:1086-1089`): the assertion "the 'not reviewed' pill
        sits in tr" fails once the pill goes. Replace it with: no
        `.learn-badge` inside `#hud [data-slot=tr]`; the open menu has one
        `.hud-menu-note`; the learn mission's ask line (the dialog,
        `street-missions.js:284`) and its bar title end with ` · ` +
        `LEARN_DATA.ui.badge_unreviewed[lang]`; the Give up button label
        does not.
        `check-learn.mjs` needs no change: it runs without `hud=2`
        (`openPlay`, `:126-127`), where the legacy badge stays
        (`check-learn.mjs:249-250`).
*   Report rows to zero: `walk-menu-all` (F5 except the calendar, F8 pill,
    F14 under the top-layer rule, F15).

### Phase 4 — F6 (calendar sheet, one look)

Why: the calendar joins the shell.

*   `src/calendar.js`: the calendar section of Proposed Architecture
    (`hud` branch in `mountCalendar`, `onClose`, the menu item, "Go there"
    in map only). The class `hud-foot` on `.calendar-unreviewed` is Phase
    5. The scroll resets `body.scrollTop = 0` (`:148`, `:207`) stay as
    they are: the CSS keeps `.calendar-body` the scroller.
*   `src/calendar.css`: the `.calendar-sheet` rules of The calendar (CSS
    block), appended at the end of the file; the legacy `.calendar` rules
    do not change.
*   `src/main.js:2408`: pass `hud`, `getMode`; `cal.close` stays.
*   `scripts/check-calendar-ui.mjs`: it already takes `--query hud=2`
    (header, `:14`), and the query reaches both profile URLs (`:104-105`).
    Two constants: `HUD = /(^|&)hud=2(&|$)/.test(QUERY)` and `ROOT = HUD
    ? '#hud-sheets .calendar-sheet' : '#calendar'`, plus one helper
    `calOpen = () => page.evaluate((hud) => (hud ?
    window.__braga.hud.state.openId === 'calendar' :
    !document.getElementById('calendar').hidden), HUD)`. Every site that
    reads the legacy panel changes:
    *   `openTool` (`:139-143`): keeps the `#tools-toggle` click on every
        size (as today), then waits for `ROOT` visible in place of
        `#calendar:not([hidden])` (`:142`);
    *   `hidden()` (`:156`), used by step 4 (`:187`): `!(await calOpen())`;
    *   the list selectors (`:190-192`) and the card selectors
        (`:200-205`): `#calendar` becomes `ROOT`;
    *   step 5 (`:221`, `:228`) and step 9 (`:276`, `:280`): the
        `document.getElementById('calendar').hidden` reads become
        `calOpen()` (negated where the step wants "closed").

    Steps 2–10 run under `hud=2` as they are, with these sites. Step 9
    keeps `location.hash = 'place=se-braga'` to open the place card: the
    test drives the user-facing hash path on purpose, though
    `__braga.select` exists (`main.js:2533`). With `hud=2`, step 4 also
    asserts,
    on desktop and phone, profile L:
    *   after `openTool`, `__braga.hud.state.openId === 'calendar'` and
        `#calendar-toggle[aria-expanded="true"]`;
    *   the sheet holds no `.calendar-head` and no `.calendar-close`;
    *   Esc closes it (`openId === null`, `aria-expanded="false"`), and
        one more `openTool` opens it again (the `onClose` fix);
    *   the sheet × (`#hud-sheets .hud-sheet-close`) closes it the same
        way, and `openTool` opens it again;
    *   the Natal card has `#calendar-go` (map mode) and its footer
        `.calendar-unreviewed` (pt; from Phase 5 also `.hud-foot`).

    Without `hud=2` every step runs as today (regression gate item 2,
    first run). With `hud=2` it is the second run of gate item 2.
*   `scripts/check-hud.mjs`: gate states `calendar` and `map-calendar`
    (flags and routing in the Phase 0 table; the clock is pinned to
    2026-11-27, so the Natal 2026 entry, `braga-e-natal`, is in the list).
    *   `calendar` (walk): "⋯" › "In the city" › the Natal card:
        `openId === 'calendar'`; no `#calendar-go`; one
        `.calendar-unreviewed` in en and pt, none in ru
        (`calendar.js:205`); [1]–[4] of `common` (HUD roots); × then one
        menu tap opens it again.
    *   `map-calendar` (map, Sé place card open first; `gateMapCalendar`,
        probe roots `#hud`, `#hud-sheets`, `#hud-menu`): the map Menu
        tool (`#tools-toggle` when visible, then `#calendar-toggle`); the
        place card closes and `document.querySelector(LEGACY_PANELS)` is
        null while the sheet is open (G4); the sheet is at peek; [1]–[4]
        of `common` on the list and on the Natal card; "Go there" closes
        the sheet, starts the walk and the visit (`__braga.calendar.visit`
        set).
    *   Both: one Esc closes the sheet, and the next tap opens it again
        (R13).
    *   Both, one scroller (The calendar, CSS), at every size with the
        sheet at peek on phone-p: `getComputedStyle(.calendar-sheet)
        .overflowY === 'auto'`. Set the `.calendar-sheet` `scrollTop` to
        its `scrollHeight`, click the last `.calendar-item`, and assert:
        `scrollTop === 0`, and the `.calendar-to-list` and card `h3`
        boxes lie inside the `.calendar-sheet` box (each edge within
        1 px). Then click `.calendar-to-list` and assert `scrollTop ===
        0` again.
*   Report rows to zero: `calendar-all` (F5 calendar part, F6 look).
    `map-calendar-all` stays report-only (G8); `map-calendar` gates the
    map sheet.
*   Bundle: the main entry grows by the `hud` branch, within +1 000 B.

### Phase 5 — F7, F8 (footers)

Why: one word list, and one review footer per sheet.

*   `src/festas.js`: `words()`; `objective.onMore` is Phase 7.
*   `src/learn-core.js`: `feedWords`, `normPt` and `needsMark`, exported
    (Content joins, Review mark).
*   `src/learn.js`: `festasWords` option, `ptKeys`, `fed`, `lineOf` reads
    `fed` first, `syncWords()` and `openBook` in `api`, `footer(keys)` and
    `markNote()` through `needsMark`.
*   `src/main.js`: pass `festasWords` to `createLearn` (`:1525`); call
    `learn?.syncWords()` when festas resolves (`:1535`) and from the
    `onEvent` of the `createFestas` call only, after `festa_find` (`type:
    'find'`) and `daily_done` (`type: 'word'`), with `festasEmit`
    unchanged (Content joins); pass `openPhraseBook` and `hasPhraseBook`
    (with the walk-mode test) to `installCaderneta` (`:1569`).
*   `src/locales/ui.js`: the Phase 5 row of the Strings table
    (`Разговорник`).
*   `src/caderneta.js`: the `button.cad-btn.cad-phrasebook` at the end of
    Words; one `foot(root)` in place of the four section footers.
    `caderneta.css` does not change (the button reuses `.cad-btn`).
*   `src/calendar.js`: class `hud-foot` on the card footer.
*   Footers: each sheet footer adds the class `hud-foot` and keeps its old
    class, because checks select it: `.fc-foot` (`festas.js:189`,
    `check-hud.mjs:1345`, `:1530`), `.learn-footer` (`learn.js:118`,
    `check-learn.mjs:274`), `.calendar-unreviewed` (`calendar.js:205`,
    `check-calendar-ui.mjs:205`). The `.hud-foot` style wins in a sheet
    by specificity (Changes to the shell 7).
*   `scripts/learn.test.mjs` imports `feedWords`, `normPt`, `needsMark`
    from `../src/learn-core.js` (next to `createStore`, `:8-12`) and uses
    a real `createStore` on the file's existing `memStorage()` helper
    (`learn.test.mjs:159`, used with `createStore` at `:170`). Cases:
    *   a fed `f:` key joins `known`, is stored at box 0 due `today + 1`,
        and `feedWords` returns 1; a second call returns 0;
    *   reload: a new `known` Set, built as `createLearn` builds it
        (`createStore(storage, known)` only reads it,
        `learn-core.js:191-205`), passed to a fresh `createStore` over the
        same storage, the same feed: `store.add` returns false, the key
        rejoins `known`, and `feedWords` returns 1;
    *   a fed word with `pt` "o museu" adds `g:museu`, not its `f:` key,
        and leaves `fed` and `known` without the `f:` key;
    *   "O Museu " matches too (`normPt`);
    *   a word with no `line.pt` is skipped;
    *   an `f:` find and a `w:` word with the same `pt` give one stored
        key, the `f:` one;
    *   a save with `f:` keys and an empty feed keeps them in `data()` and
        leaves them out of `list()` (`migrateSave`, `learn-core.js:168-172`);
    *   `needsMark`: `mark` true → true; `mark` false and a fed key with
        `reviewed: false` → true; `mark` false and only learn keys →
        false; `mark` false and `keys` empty (the errand) → false.
*   `scripts/check-hud.mjs`: two new gate states (flags, seed, clock in
    the Phase 0 table) and extended ones. `festas-find` and `caderneta`
    keep their flags.
    *   `festas-find-learn`: after the pickup, `__braga.learn.state.items`
        grows by 1, and the book lists the word with the box text
        `${LEARN_DATA.ui.box[lang]} 1` ("Level 1", "Nível 1", "Уровень
        1") and one `.learn-footer`.
    *   `caderneta-learn` (walk): after `__braga.learn` exists (the Phase
        0 wait), the Caderneta opens; the Words section has one
        `.cad-phrasebook`; its click gives `openId === 'learn'`.
        `caderneta` (no `learn=1`) and `map-caderneta`: no
        `.cad-phrasebook`.
    *   The sheet states `caderneta`, `festas-find` (the card),
        `learn` and `calendar`: exactly one `.hud-foot`. Every one of
        these states runs unreviewed (`unreviewed=1` or a local host), so
        no state shows reviewed text; the reviewed case is covered by the
        `needsMark` unit cases. The `calendar` card in ru has no footer at
        all (`calendar.js:205`), so its ru rows assert zero.
*   Bundle: Caderneta ≤ 6 000 B with `festas-store` (R10).
*   Report rows to zero: none (the gate states cover F7 and F8).

### Phase 5a — Q9 spike (no app change, time-box 2 h)

Why: Q9's cause is unknown, so it gets its own step before the learn fix.

*   Reproduce with `check-hud --states learn --sizes phone-p --langs en`;
    read `__braga.hud.state` and the sheet body's `scrollTop` right after
    `hud.open('learn', …)` (`learn.js:145`).
*   Test three causes, one at a time: (a) `hud.open` focuses the first
    focusable of the body (`hud.js:432-433`), a button below the word;
    (b) the `.learn-panel` node keeps the `scrollTop` of the last book view;
    (c) the phone-p rule `.hud-sheet:has(.hud-sheet-body :focus)`
    (`hud.css:258`) changes the sheet height after the focus.
*   Output: the cause and the fix shape, written into this spec as Rev. 6
    (Phase 6 text), with the evidence in `docs/evidence/hud-one-v1/q9.md`.
    If the time-box ends with no cause, Phase 6 opens the card with
    `focus: false` and `scrollTop = 0`, and Q9 stays open. Today
    `showPanel` passes no `focus` (`learn.js:145`), so `hud.open` uses
    its default, which is true in walk (`hud.js:432`). The fallback
    therefore adds `focus: false` to the `hud.open('learn', …)` call at
    `learn.js:145` and sets the sheet body's `scrollTop = 0` right after
    it.
*   Report rows to zero: none (no app change).
*   **Result (Rev. 6, 2026-11-30).** Cause: the shared sheet body. See
    `docs/evidence/hud-one-v1/q9.md`. (a) the focus and (c) the `:has` rule
    leave `scrollTop` at 0; (b) in its wider form (the body keeps the
    `scrollTop` of the sheet before; 73 px of the book clamps to 39 px on a
    181 px card) hides the word (top -29 px). The `focus: false` fallback
    above is not used.

### Phase 6 — F12 (learn card)

Why: the learn card is the only sheet that opens with its content hidden.

*   `src/learn.js` (Rev. 6, from 5a): in `showPanel`, under `hud`, a new open
    or a changed card or book (`hud.openId !== 'learn'`, or `panelKind` or
    `panelArg` differs) sets `panel.parentElement.scrollTop = 0` right after
    `hud.open`. A redraw of the same card keeps the player's scroll.
    `hud.open`'s own reset for every sheet is not in this phase (engine,
    outside the file list).
*   `src/learn.js` / `src/learn.css`: the word in Roboto
    Flex at its current size (no serif): `#hud-sheets .learn-word-pt,
    #hud-sheets .learn-title { font-family: var(--sans); }` in
    `learn.css` (today `Cormorant Garamond` at `learn.css:37`, `:39`;
    `--sans` is Roboto Flex, `style.css:16`); drop the body's Close button
    (`closeBtn()`, the sheet × stays) under `hud`; `learn-look` passes
    `sheet: 'learn'`.
*   `src/hud-core.js`: the `sheet` rule in `pickAction`; `src/hud.js`:
    `action.set({ sheet })`, stored, and `sheet` added to the equality
    check (`hud.js:274`).
*   `scripts/hud-core.test.mjs`: the `sheet` rule tests.
*   `scripts/check-hud.mjs`: gate state `learn` extended: right after the
    card opens at phone-p peek, the word and Listen are inside the visible
    sheet body; no serif font on `.learn-*`; one close control; the action
    is not `learn-look` while sheet `learn` is open.
*   Report rows to zero: none (the `learn` gate state covers F12).

### Phase 7 — F9, F10, F11, F17 (social and objective)

Why: the last overlaps and the hidden objectives.

*   `src/social-avatars.js`, `src/social.js`, `src/social.css`: the Social
    section of Proposed Architecture.
*   `src/hud-core.js`: `objectiveMore(items, mode)`; `src/hud.js`: the "+n"
    mark and announce, `objective.onMore(cb)`, Enter and Space on `tc`,
    `state.kinds`; `src/hud.css`: `.hud-objective-more` (Changes to the
    shell 6). No `tc` touch rule: `hud.css:186` already sets 44 px.
*   `src/locales/ui.js`: the Phase 7 row of the Strings table (`Ещё
    целей: {n}`).
*   `src/festas.js`: `hud.objective.onMore(() => openCaderneta('week'))`.
*   `scripts/hud-core.test.mjs`: `objectiveMore` (mission + daily → 1;
    mission + daily + set → 2; daily alone → 0; two set items → 0).
*   `scripts/check-hud.mjs`, the `chat` gate state with bots. The bots
    are the existing mechanism of `check-walk.mjs --social-bots`
    (`check-walk.mjs:587-620`): `social-dev-server.mjs --bots N` runs N
    walkers in loops of 10–60 m around `walk.probe.start`
    (`perf/budgets.json`, `social-dev-server.mjs:15-17`). check-hud
    already spawns that server for `chat` (`startSocial`, `:191-201`):
    *   from Phase 7, `startSocial` in gate mode adds `'--bots', '3'` to
        its arguments (`:197`). Report mode starts it without bots, so
        the `-all` rows never see tags.
    *   `gateChat` (`:997`), after the connection opens: teleport to
        `walk.probe.start` (`__braga.walk.teleport(x, z)`,
        `__braga.walk.turn(yaw)`, as `check-walk.mjs:520` reads it), then
        wait up to 10 s for `__braga.social.state.shown > 0`.
    *   asserts: every `.social-tag` in the document is a `DIV`, has no
        `tabindex`, and keeps its `.social-bubble` child; no name from
        `page.evaluate(measure, { touch, outside: true }).targets` starts
        with `.social-tag`; the Chat icon path differs from
        `ICONS['mission-talk']`.
    *   F17: at phone-p and phone-l with the chat sheet open, when
        `.social-phrases` can scroll (`scrollWidth > clientWidth + 1`) it
        has `is-scroll-end` and not `is-scroll-start`; after `scrollLeft
        = scrollWidth` and one frame, `is-scroll-start` and not
        `is-scroll-end`. With People open, the first element child of
        `.social-people-panel .social-panel-body` is `.social-room`.
    *   A bot bubble is not timed here (Non-Goals).
*   New gate state `mission-daily` (Phase 0 table: festas daily seed and
    clock, then the mission). Let `S = hud.state.kinds.includes('set') ? 1
    : 0` (a set objective may be live, `festas.js:283-291`):
    *   while the mission runs, the chip shows exactly one
        `.hud-objective-more`, a child of `tc` and not of the mission's
        own node, with text `+${1 + S}`;
    *   when `S` is 0, the state injects a set item through
        `__braga.hud.objective.set({ id: 'check-set', kind: 'set', text:
        'x' })`, the mark reads "+2", and after
        `objective.clear('check-set')` it reads "+1" again;
    *   a tap, and on desktop Enter with `tc` focused, opens the Caderneta
        at This week; the chip is ≥ 44 px on touch;
    *   when the mission ends, the mark is gone when `S` is 0 and reads
        "+1" when `S` is 1.
*   Phase 7 addition (found in Phase 6, `docs/evidence/hud-one-v1/q9.md`):
    `hud.open` never reset the shared `.hud-sheet-body` scrollTop, so the
    Caderneta, the calendar, the guide and the festa card could open
    scrolled by the sheet before. `hud.js` (engine, generic): `open` sets
    `sheetBody.scrollTop = 0` when `openId !== id`, that is, when a
    different sheet opens or none was open. A same-id re-open or redraw
    keeps its place. Gate: in the `walk` state, three tall elements open
    through `hud.open`; the body scrolls to 120, a same-id redraw keeps
    it, a different id reads 0.
*   Report rows to zero: `walk-all` (all-flags regression). F9 is proven
    by `chat` with bots, F11 by `mission-daily`; `walk-all` runs with no
    bots and no mission, so it proves neither.

### Phase 8 — F13, F16, F18, final gate

Why: polish, and G8 as a gate.

*   `src/walk.js:469`: the exit reads `t('Карта')` under `hud` (D1); the
    legacy walk keeps `t('Наверх')`.
*   `src/style.css` (legacy map), every new rule scoped to
    `html[data-hud]` (set by `createHud`, `hud.js:152`, in every mode under
    `?hud=2`). "On touch" means the rule goes into the existing
    `@media (pointer: coarse)` block of `html[data-hud]` touch rules
    (`style.css:2318-2336`), the condition the earlier HUD touch fixes
    use and the check-hud touch sizes match. The rules:
    *   on touch, `html[data-hud] .tools-sheet .tool { min-height: 44px; }`
        (F18; today 30 px, `style.css:247-256`);
    *   on touch, `html[data-hud] .tools-close { width: 44px; height:
        44px; }` (F18; today 34 px, `style.css:242`);
    *   `html[data-hud] .tools-group-title { font-size: 12px; }` (F18;
        today 10.5 px, `style.css:245`);
    *   F13, method wrap (D15): `html[data-hud] .callout-acts { flex-wrap:
        wrap; }`, so `#callout-walk` ("Walk there", `index.html:235`)
        moves to a second row inside `#callout` in place of running past
        its edge. The place card buttons and its × are already 44 px on
        touch under `hud` (`style.css:2332-2334`). The phone-l rule
        `html[data-hud='phone-l'] .callout-acts { flex-wrap: wrap; }`
        (`style.css:2374`) is now redundant and is deleted; its
        neighbour for `.discover-card-actions` (`:2375`) stays.

    A default visitor sees no change.
*   `scripts/check-hud.mjs`: gate states `map` and `map-place` at phone-p
    and phone-l. `map`: click `#tools-toggle`, then every visible
    `.tools-sheet .tool` and `#tools-close` is ≥ 44 px tall, every visible
    `.tools-group-title` is ≥ 12 px. `map-place`: the `#callout-walk` box
    lies inside the `#callout` box (each edge within 0.5 px), and the
    place card buttons are ≥ 44 px tall.
*   `scripts/check-hud.mjs`, F16: the `walk` gate state (`gateWalk`,
    `:516`) asserts the text of `#hud .walk-exit` is `MAP[lang]` (`{ en:
    'Map', pt: 'Mapa', ru: 'Карта' }`, `src/locales/ui.js:204`). The
    legacy label (`t('Наверх')` without `hud`) is the unchanged `else`
    branch of the same line; check-hud never runs without `hud=2`, so
    the code review of Phase 8 checks it.
*   `scripts/check-hud.mjs`, game (G1 "no new outside target"): `gateGame`
    (`:1174`) runs `page.evaluate(measure, { touch, outside: true })` and
    asserts every `outside` name of the row is in the Phase 0 list of the
    same size and language (`docs/evidence/hud-one-v1/phase-0-game.json`,
    key `game.<size>.<lang>`).
*   The `-all` states do not join `GATE_STATES`. G8 is gated by the report
    command of Phase gates item 4 with `--zero
    walk-all,walk-menu-all,guide-all,calendar-all`: it exits 1 on any
    fault, so it is a gate without a second code path in `runGate`.
    `map-guide-all` and `map-calendar-all` run in the same command,
    report-only (G8).
*   `claude-progress.md`, `feature_list.json`: braga-066 passing, with the
    evidence paths.
*   Report rows to zero: the four walk `-all` states.

## Strings

Five new keys in `src/locales/ui.js` (format `'ru key': ['pt-PT',
'en']`). None of them exists today (checked against `src/locales/ui.js`
on this branch). Each phase adds the rows of its own column "Phase". The
pt-PT values join the native pt-PT review list.

| Key (ru) | pt-PT | en | Where | Phase |
| --- | --- | --- | --- | --- |
| `Играть` | Jogar | Play | menu group (shell) | 3 |
| `Настройки` | Definições | Settings | menu group (shell) | 3 |
| `Предпросмотр: часть текстов не проверена` | Pré-visualização: alguns textos não estão revistos | Preview: some texts are not reviewed | menu note (learn, Caderneta) | 3 |
| `Разговорник` | Guia de conversação | Phrase book | Caderneta Words button (same text as learn `book`, `data/learn.json:12`) | 5 |
| `Ещё целей: {n}` | Mais objetivos: {n} | More goals: {n} | "+n" announce (shell) | 7 |

`Играть`, `Настройки` and `Ещё целей: {n}` are the shell's own chrome
(Engine rule). Existing keys reused, with the phase that first uses them:
`Город` (City, `:193`, the `city` group title, Phase 3; it is also the
landmark category, so both share one translation), `Спросить гида` and
`Гид` (`:259`, Phase 2), `Показать на карте` (`:270`, Phase 2 gate),
`В городе` (`:30`, Phase 4), `Кадернета` (`:8`), `Текст ещё не проверен
носителем языка` (`:39`, Phase 5), `Карта` (Map, `:204`, Phase 8). Rev. 3
drops the Rev. 2 key `Даты` (no cross-links).
