# One HUD for every feature (braga-066)

*   **Author:** Timur Isachenko
*   **Status:** Draft, Rev. 3
*   **Date:** 2026-11-30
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
    resolved in [`hud-one-v1-round2-resolution.md`](../egm-review/hud-one-v1-round2-resolution.md).

## Change log

| Rev. | Date | Change |
| --- | --- | --- |
| 1 | 2026-11-30 | First draft from the audit. |
| 2 | 2026-11-30 | EGM round 1: the plan uses the real HUD API (`hud.open`, `hud.close`, `hud.say`, `SHEET_MODES`); no Braga table in the engine shell; the guide has no key in walk; the word feed fits the learn store and backfills; "Go there" hides in walk; F1–F21 defined; Risks & Mitigations; per-phase gates, bundle and phone-l baselines; Q9 is its own spike; nine phases. |
| 3 | 2026-11-30 | EGM round 2. Smaller scope: the Caderneta ↔ calendar cross-links, the lazy calendar chunk and the phone-l budget move to Non-Goals. The guide answer no longer moves the map under `hud`; in walk the guide sends the walker's position. Exact contracts for `feedWords`, the calendar `onClose`, the "+n" redraw, `--zero` and the `-all` report states. The shell may call `t()` for its own chrome. Keys table fixed (social M by `e.code`). |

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
| F9 | medium | Social name tags pass under the top row as 22 px tap targets. | 7 |
| F10 | medium | `ICONS['mission-talk']` and the social Chat button (`social.js:275`) draw near-identical bubbles 120 px apart. | 7 |
| F11 | medium | A running mission hides the daily task and the set count with no hint. | 7 |
| F12 | medium | The learn card opens scrolled at phone-p peek; serif word; a duplicate Close; Look stays while its card is open. | 5a (cause), 6 (fix) |
| F13 | medium | Phone-p map place card: "Walk there" is clipped. | 8 |
| F14 | low | The walk menu popover covers `rc` on phone-l. | 3 (menu fits the viewport) |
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

*   G1. In walk and game mode, every interactive node of a feature sits in
    `#hud`, `#hud-sheets`, the HUD menu popover or a `<dialog>`. A
    `position: fixed` layer with `pointer-events: none` may stay outside
    (today: `.social-root`, `.social-tags`, `.learn-root`). Measure: no
    visible target from the check-hud target query (`check-hud.mjs:102`)
    lies outside those four roots. The `outside` report column measures it
    in the walk report states; Phase 8 adds the same assertion to the
    `game` gate state.
*   G2. In walk mode, the action that `pickAction` shows is reachable on
    every pointer: touch through `br`, mouse through the key chip in `bc`,
    keyboard through its `kbd` letter (matched by `e.code`, so it works on
    every keyboard layout). Game mode sets no context action today
    (`game-hud.js`), so G2 has nothing to cover there.
*   G3. One owner per slot, per key and per marker (audit §3.4). The
    check-hud gate checks these rules with every flag on.
*   G4. The guide and the calendar open as HUD sheets, with the HUD surface
    tokens, from the walk menu and from the map Menu. A HUD sheet never
    lies beside or over a legacy map panel. No sheet survives a mode change
    (the rule of `setMode`, `hud.js:582`).
*   G5. The walk menu reaches every feature, in the groups Play, City and
    Settings.
*   G6. One phrase book fed by two sources: learn's own lines and the
    festas words. The Caderneta's Words section opens the phrase book.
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
    overlaps over 4×4 px, text under 12 px, targets off screen, coverage
    over the limit; `check-hud.mjs:89-150`).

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
    The request shape (`api/guide.js:8`) does not change.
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

## Decisions (defaults) and Open Questions

The owner said "don't ask, take defaults". Each default below (D1–D13) is
applied in this draft. The owner can change any of them before the build.
Q9 and Q10 are the open technical questions.

*   **D1 Exit label:** "Go up", **"Map"** (default), or an icon only.
    Applies under `hud` only; the legacy walk keeps "Go up".
*   **D2 Guide home:** a floating button, **a menu item and a sheet**
    (default), or a fourth `rc` button.
*   **D3 Guide key:** **no key in walk; G (by `e.code`) opens it in map
    mode only, and only under `hud`** (default, Rev. 2); "/" (Rev. 1, now
    rejected: see Alternatives); or a free letter in walk, such as Q.
    Festas always keep G.
*   **D4 Objectives hidden by a mission:** **a "+n" mark; a tap on a chip
    with no tap of its own opens Stamp book › This week** (default); rotate;
    or nothing.
*   **D5 Words:** **one phrase book fed by two sources; festas words enter
    it when learn runs, including words found before** (default); or two
    lists.
*   **D6 Calendar and Caderneta:** **two entries with the same HUD look;
    no cross-links in this version** (default, Rev. 3); two entries,
    cross-linked (Rev. 2); or one merged sheet. See Non-Goals.
*   **D7 Red "Not reviewed" pill:** **remove it from `tr`; the mark is one
    menu note line, one footer per sheet, and a short suffix on the learn
    mission's own lines** (default, Rev. 2); or keep the pill.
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
*   **Q9 (technical):** the cause of the scrolled learn card (F12). Phase 5a
    is a time-boxed spike; its result goes back into this spec as Rev. 4
    before Phase 6.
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
    stays one "not reviewed" footer, because the fed line has
    `reviewed: false`. The menu count "Phrase book · N" counts
    cards due today, so it does not change: a new card is due tomorrow
    (`learn-core.js:218`). In the Caderneta, the Words section has a
    "Phrase book" button that opens the phrase book.

### CUJ 5: A mission runs while the daily task is live

*   **Given**: the daily task is in `tc`; the player starts "Pastéis quentes".
*   **When**: the mission takes `tc`.
*   **Then**: the mission chip shows a "+1" mark. The mission chip has no
    tap of its own, so a tap on it opens Stamp book › This week. When the
    mission ends, the daily task comes back without the mark.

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
does not copy `data/` or `cities/` (play-mobile-v1.md:77). So every file
this spec touches reaches Porto and Guimarães. The rule is:

*   No Braga data in the three shell files (`hud.js`, `hud-core.js`,
    `hud.css`): no feature name, key table or sheet id. This design adds
    only generic options there. A fork that passes no new option sees
    today's shell.
*   The shell may call `t()` for its own chrome, as it does today
    (`t('Для левши')`, `hud.js:542`). Rev. 3 adds four such keys: the group
    titles `t('Играть')`, `t('Город')`, `t('Настройки')` and the announce
    `t('Ещё целей: {n}')`. `src/locales/ui.js` syncs with `src/`, so every
    fork has them.
*   Other synced files (`main.js`, `guide.js`, `festas.js`, `calendar.js`,
    `check-hud.mjs`) may hold Braga knowledge only where it already sits
    behind city data or a flag: the features mount only when their
    `data/<file>.json` exists or their flag is set. The Braga key table in
    `check-hud.mjs` is test data for Braga states.

| Shell addition | Kind | Who supplies the Braga data |
| --- | --- | --- |
| Key chip shown for every top action on a fine pointer | behaviour | — |
| `chipFor(action)`, `keyClashes(pairs)` | pure, `hud-core.js` | the key table is test data in `scripts/hud-core.test.mjs` and `check-hud.mjs` |
| `menu.add({ group, order, icon })`, `menuModel(items, mode)`, `menu.note(key, text)` | option + pure | each caller passes its group, order, icon and note text; the shell owns the three group titles |
| `onSheet(cb)` | event | `main.js` applies the map exclusion rule |
| `action.set({ sheet })`: an action drops out while that sheet is open | option + pure (`pickAction`) | `learn.js` passes `sheet: 'learn'` |
| `objective.onMore(cb)`, `objectiveMore(items, mode)` | event + pure | `festas.js` opens the Caderneta |
| `.hud-foot` (one review footer style) | CSS class | each sheet passes its own text |

No sheet registry is added. `hud.open` takes any id. `SHEET_MODES`
(`hud.js:16`) gets no new entry: `guide`, `calendar` and `caderneta` are
not in it, so `setMode` closes them on every mode change. That is the rule
of G4.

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
        at the end of each walk state.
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
        code, never user text) in a 20 px box before the label; an item
        with no icon gets an empty box, so labels line up.
    *   `openMenu` sets `menuEl.style.maxHeight` in JS next to
        `menuEl.style.top` (`hud.js:506`): the string
        `calc(var(--vvh, 100dvh) - <top + 8>px)`, with the number filled
        in. `hud.css` gives the popover `overflow-y: auto`. A long menu
        stays inside the viewport on phone-l (F14).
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
        it.text && objShown.more === n`. `objShown` stores `more: n`. Every
        `objective.set` and `objective.clear` already calls
        `renderObjective`, so n follows a set or daily item that comes or
        goes while the mission stays picked.
    *   One shell node `moreEl` (`<span class="hud-objective-more"
        aria-hidden="true">`) is made once. It is removed at the top of the
        redraw, next to `objText.remove()` (`hud.js:298`). After the item
        node goes into `tc` (`it.el` or `objText`), `moreEl` gets the text
        `+n` and is appended to `tc` when n > 0. It never goes inside
        `it.el`, which belongs to the feature (`street-missions.js:319`).
    *   The live announce gets `t('Ещё целей: {n}')` when n > 0.
    *   The mark is not a second target. The chip's tap: the picked
        item's own `onTap` when it has one; else the `onMore` callback
        when n > 0. `tc` gets `role=button` in both cases
        (`hud.js:318-322`). `objective.onMore(cb)` sets the callback.
        Without it (no festas), n is still shown, and the chip stays
        non-interactive.
7.  **Review footer style (F8).** `hud.css` gets `.hud-foot`: 14 px,
    italic, `var(--text-2)`, the look of `.fc .fc-foot`
    (`festas.css:18`). The shell does not add footers; each sheet adds one,
    at the end of its body. Its text: the shared `t('Текст ещё не проверен
    носителем языка')` (`src/locales/ui.js:39`) for the festa card, the Caderneta and
    the calendar card; learn keeps its own `U('not_reviewed')`
    (`learn.js:118`, `data/learn.json:21`), because learn's strings live
    in its data file under its own review. The ru text is the same.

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
| KeyV | first/third person | `walk.js:636` |
| KeyW/A/S/D, arrows, Shift | movement | `walk.js:640` |
| KeyM | social mic | `social.js:1572` (walk guard at `:1571`) |
| Enter | social chat | `social.js:1579` |
| Escape | menu, then sheet, then social panel, then walk exit | `hud.js:556`, `social.js:1576`, `walk.js:631` |

Game mode: Escape (`game.js:928`), H, M (mute), C, V, X, and the movement
codes `MOVE_CODES` (`game.js:928-957`); the game sets no HUD action, and
social's listener returns outside walk (`social.js:1571`). Map mode: G
opens the guide when `?guide=1` (`guide.js:198`). No action may take a key
from the non-HUD rows; the `hud-core.test.mjs` fixture and check-hud [11]
assert it.

### The guide (Phase 2)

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
    *   `setOpen(true)` calls `hud.open('guide', panel, { height: 'full',
        title: t('Гид'), focus: coarse ? false : input, onClose: () =>
        setOpen(false) })`. `focus: input` focuses the question field, not
        the voice toggle that is now first in the body (`hud.js:432-434`
        accepts an element); `setOpen` does not call `input.focus` again
        under `hud`. `setOpen(false)` calls `hud.close('guide')`. Both are
        idempotent (`setOpen` returns when the state does not change,
        `guide.js:152`).
    *   Sizes: the shell's own. Phone-p opens at `full` (the handle snaps
        to peek); phone-l, tablet and desktop get the right panel
        (`hud.css:266-273`).
    *   The panel root gets class `guide-sheet`, not `guide glass`. The
        guide's head (serif title, ×) is not built; the sheet head has the
        title and ×. The voice toggle moves to the top of the body.
    *   CSS: new rules scoped to `.guide-sheet` in the guide's own CSS
        string (`guide.js:29`, the lazy chunk): HUD tokens, no
        `backdrop-filter`, targets ≥ 44 px on touch, text ≥ 12 px. The
        legacy `.guide*` rules do not change.
    *   Keys: G only when `getMode() === 'map'` and `!e.defaultPrevented`.
        The guide's Esc branch (`guide.js:192`) returns; the shell's Esc
        closes the sheet, and `onClose` runs `setOpen(false)`.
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
    *   `show()` calls `hud.open('calendar', body, { height: 'peek', title:
        t('В городе'), onClose })` instead of unhiding the panel. It does
        not call `onOpen` (today `closeOthers`): the map exclusion rule
        does that in map mode, and in walk there is nothing to close.
    *   `onClose` is one function that does the bookkeeping of `close()`:
        `if (!open) return; open = false; btn.setAttribute('aria-expanded',
        'false'); opener = null;`. The shell calls it on ×, on Esc, on the
        one-sheet rule (`hud.js:407`) and on `setMode` (`hud.js:582`). So
        the next tap on the tool or the menu item opens the sheet again.
    *   `close()` under `hud` runs the same bookkeeping first, then
        `hud.close('calendar')`. `hud.close` then calls `onClose`, which
        returns at once (`open` is already false). No loop.
    *   The calendar's own Esc listener (`calendar.js:231-239`) returns at
        once under `hud`; the shell's Esc closes the sheet (R13).
    *   The walk menu item: `hud.menu.add({ id: 'calendar', label: t('В
        городе'), group: 'city', order: 10, icon: CAL, modes: ['walk'],
        onPress: () => (open ? close() : show()) })`. `CAL` is the tool's
        SVG string (`calendar.js:99`), moved into a `const`.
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
    search. Under `hud` it skips `guide?.setOpen(false)`: the one-sheet rule
    already closes the guide.
*   A legacy panel that opens closes the HUD sheet. One helper in
    `main.js`: `const closeSheet = () => { if (hud?.mode === 'map' &&
    hud.openId) hud.close(hud.openId); };`. It is called:
    *   in `select(i)` (`main.js:1091`), right after `cal?.close()`;
    *   in `openRoute(id)` (`:1179`), right after `cal?.close()`;
    *   from the search: `createSearch` (`src/search.js:120`) gets a new
        option `onOpen`, and `open()` (`search.js:345`) calls `onOpen?.()`
        after `isOpen = true`. `main.js:914` passes `onOpen: closeSheet`.
        Without `hud` the helper does nothing.
*   The guide never calls `select` by itself under `hud` (The guide, D12),
    so only the player's own tap on a place, a route, the search or "Show
    on map" closes a HUD sheet.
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
        // (learn's own lines); store: createStore(...). Returns the number of cards added.
        export function feedWords({ words, known, fed, store, ptKeys, today }) {
          let added = 0;
          for (const { key, line } of words) {
            if (!key || typeof line?.pt !== 'string') continue;
            const own = ptKeys.get(normPt(line.pt));
            if (own) { if (store.add(own, today)) added++; continue; } // one card per word
            known.add(key);
            fed.set(key, line);
            if (store.add(key, today)) added++;
          }
          return added;
        }
        export const normPt = (s) => s.trim().toLocaleLowerCase('pt-PT');
        ```

        A fed word whose `pt` equals a learn glossary or phrase line adds
        that line's own `g:`/`p:` key: "o museu" (`data/festas.json:90`)
        adds `g:museu` (`data/learn.json:123-124`), so a player who finds
        it gets the card without a Look at the museum. `add` is a no-op for
        a key already stored.
    *   `createLearn` gets `festasWords: () => festas?.words() ?? []` from
        `main.js` (null without `FESTAS`). It builds `ptKeys` once from
        `glossary` and `phrases` (`normPt(line.pt)` → `'g:' + id` or `'p:'
        + id`) and keeps `fed = new Map()`. `lineOf(key)` reads
        `fed.get(key)` first, then the `p:`/`g:` lookup (`learn.js:90`).
        `syncWords()` is a thin wrapper: `if (feedWords({ words:
        festasWords?.() ?? [], known, fed, store, ptKeys, today: today() }))
        refreshBook();` then `markNote()` (Review mark). `api` returns
        `syncWords`.
    *   Timing: learn calls `syncWords()` once at the end of `createLearn`
        (backfill: every word found before, also while learn was off).
        `main.js` calls `learn?.syncWords()` when festas resolves
        (`main.js:1535`) and from the festas `onEvent` after `festa_find`
        with `type: 'find'` and after `daily_done` with `type: 'word'`.
        Whichever module loads last, the phrase book ends complete.
    *   Store: a new card is box 0, due tomorrow, shown as `${U('box')} 1`
        ("Level 1", "Nível 1", "Уровень 1"). Audio
        and review use `line.pt`, as for learn's own lines. `f:` and `w:`
        keys stay in `braga-learn-v1` when festas is off later:
        `migrateSave` keeps unknown keys (`learn-core.js:168-172`); they
        only leave the counts until the next `syncWords`.
    *   Learn's `api` returns `openBook` (today only in `debug.learn`).
*   **Caderneta → phrase book.** `installCaderneta` gets `openPhraseBook:
    () => learn?.openBook()` and `hasPhraseBook: () => !!learn` from
    `main.js` (`:1569`). `render()` reads `hasPhraseBook()` on each
    `open()`, so a learn that loads later shows the button at the next
    open. When it is true, the Words section (`caderneta.js:203-216`)
    ends with `<button type="button" class="cad-phrasebook">` (text
    `t('Разговорник')`) after its last word line. It is a sibling of the
    `.cad-line` rows, not inside a `button.cad-row`. Its click calls
    `openPhraseBook()`; the learn sheet replaces the Caderneta sheet (one
    sheet). Without learn (map mode, `/` instead of `/play`, `learn` off)
    the Words list stays as today. The style goes into `caderneta.css`:
    44 px tall on touch, HUD tokens.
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
    true)`. `footer(keys)` in `learn.js` uses it: the card passes its one
    key, the book passes the keys of `store.list()`. `markNote()` sets the
    menu note from `needsMark({ mark: gate.mark, keys: [...fed.keys()],
    fed })`.
*   Under `hud`, `learn.js` does not mount the badge in `tr`
    (`learn.js:126`). `markNote()` calls `hud.menu.note('learn', on ?
    t('Предпросмотр: часть текстов не проверена') : null)`, at the end of
    `createLearn` and after each `syncWords`. Learn's `dispose` calls
    `hud.menu.note('learn', null)`.
*   `caderneta.js` owns the festas note, because it mounts at boot under
    `FESTAS` (`main.js:1569`) and `festas.js` only in walk. At install it
    runs `Promise.resolve(docLoad).then((d) => { if (d?.mark)
    hud.menu.note('festas', t('Предпросмотр: часть текстов не проверена'));
    })`, and its `dispose` (`caderneta.js:288-294`) calls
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
*   The learn mission's lines that go through the toast and the mission bar
    (ask, done, giveup, dropped, the bar title) get the suffix ` · ` +
    `U('badge_unreviewed')` while `gate.mark` is true. `learn.js` adds it to
    its own copy of `data.mission` before `missions.addExtra`; no
    `street-missions.js` change.

### Social (Phase 7)

*   Under `hud`, `social-avatars.js:48` builds each tag as a `<div>` (not a
    `<button>`), with no tab stop and no click listener (D8); `social.js`
    passes no `onTag`. `.social-tag` gets `pointer-events: none`.
*   A tag hides when its box meets a HUD slot box or the open sheet box.
    The boxes are cached and read again on `hud.onLayout`, on
    `hud.onSheet`, and from one `ResizeObserver` on the seven slot nodes
    and `.hud-sheet`. A tag's own size is measured only when its text
    changes. The frame loop only compares cached rectangles.
*   Chat icon (F10): `social.js:275` gets two bubbles:
    `<path d="M3 4.5h11v7H8l-3 3v-3H3z"/><path d="M17 8.5h4v7h-2v3l-3-3h-5v-2"/>`.
    Talk keeps `ICONS['mission-talk']`.
*   F17: the chat phrase row gets a 24 px fade at its scroll edge
    (`mask-image`) while it can scroll; "Invite a friend" moves to the top
    of the People body.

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
*   **Move the HUD into one framework component tree (rewrite).** No
    framework is in the repo, and the current shell passes its gates.
    Rejected: cost with no fault fixed.

## Risks & Mitigations

Every phase is one commit behind `?hud=2` (and the feature flags). No city
sets `hud_default`, so a default visitor never runs the new code. The
shared files (`calendar.js`, `search.js`, `style.css`) change only inside a
`hud` branch or an `html[data-hud]` rule; the regression gate runs
`check-calendar-ui.mjs` without `hud=2` to prove the legacy path. Rollback
for any phase: `git revert <phase commit>`, then the gates of the phase
before. A revert also reverts the later phases that depend on it (column
"Depends on").

| # | Risk | Mitigation | Phase | Depends on |
| --- | --- | --- | --- | --- |
| R1 | A HUD sheet and a legacy map panel (place card, route, search) show at once in map mode; or the rule closes a sheet the player did not leave. | The exclusion rule (Map mode); the guide answer never calls `select` under `hud` (D12). Gate states `map-guide` and `map-calendar` open with the Sé place card first and assert one panel; `map-guide` asserts the sheet stays open after the stub answer. | 2, 4 | — |
| R2 | The guide's G fires with a festa action in walk, or while typing. | G only in map under `hud`; `e.defaultPrevented` and field checks; `festas-find-guide` gate state asserts the guide stays closed. | 1 | — |
| R3 | Name tags hide on stale slot boxes, or show over a slot after a sheet change. | Boxes refresh on `onLayout`, `onSheet` and a `ResizeObserver`; worst case is today's look (a tag shows). The `chat` state asserts no tag over `tr` or the sheet. | 7 | 2 (`onSheet`) |
| R4 | Dropped in Rev. 3: no lazy calendar chunk (F21 is a Non-Goal). | — | — | — |
| R5 | Words found while learn is off are lost. | Pull on every learn start (backfill); `migrateSave` keeps unknown keys. | 5 | — |
| R6 | Fed keys drop out of the phrase book counts until festas loads. | `syncWords` runs when festas resolves; the gap is the festas chunk load on walk entry. Accepted. | 5 | — |
| R7 | The guide sheet shows typed text and API answers (injection). | Text stays `textContent`; links stay `https:` only, `rel="noopener noreferrer"` (`guide.js:282-298`). Phase 2 review checks that no `innerHTML` takes answer or question text. | 2 | — |
| R8 | Phone-l draw calls rise unseen (no limit). | Accepted (D13): all new UI is DOM, so this spec adds no draw calls; the phone-l probe is a walk-budget change of its own. | — | — |
| R9 | Q9's cause is larger than one fix. | Spike 5a is time-boxed and changes no app code; the fix is its own phase. | 5a, 6 | — |
| R10 | The Caderneta chunk has 353 B headroom (5 647 of 6 000 B). | No cross-links (D6); the Caderneta adds one button, one note call and one footer in place of four. Phase 5 measures; over the limit, it stops and reports. | 5 | — |
| R11 | Forks get every changed file by `sync-engine.sh` (all of `src/` and `scripts/` but `check-walk.mjs`, play-mobile-v1.md:77), not only the shell. | No Braga data in the three shell files; the shell's new strings are `t()` keys in the synced `src/locales/ui.js`; the moved features mount only with their Braga data file or flag (Guimarães has none of `calendar.json`, `festas.json`, `learn.json`). With no `group`, a fork's menu is one untitled list as today. A note in each phase commit message for the fork owners; a fork smoke test is a Non-Goal. | 1–7 | — |
| R12 | Removing the pill hides the learn review mark (`learn-v1.md:100`); or a fed festas word shows with no mark once learn's own text is reviewed. | Menu note, one footer per sheet, suffix on the learn mission lines (D7); `needsMark` counts fed lines. `walk-menu-learn` and `gateLearn` assert the note and the suffix (Phase 3); the sheet states assert one `.hud-foot` (Phase 5); `learn.test.mjs` covers `needsMark`. | 3, 5 | — |
| R13 | Two Esc handlers act on one key press. | Under `hud` the guide and calendar skip their own Esc; the shell's handler runs first (registered at `createHud`). | 2, 4 | — |
| R14 | The audit gate states fail for faults a later phase fixes. | All-flags states stay in `--report` until Phase 8; each phase gates only its own states (Phase gates). | all | — |

## Detailed Implementation

Each phase is one agent and one commit on `feat/hud-integration` (or a
branch from it).

### Order

Phase 0 first. Then Phases 1 and 2 (the two critical faults), then 3 and 4
(the entry points), then 5, 5a, 6, 7 and 8.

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
    without `hud=2` (the legacy calendar).
3.  The phase's own gate states (listed per phase), same sizes and
    languages, must pass. A phase adds its states to `GATE_STATES`.
4.  Report, with the all-flags states. Their names end in `-all`:
    `walk-all`, `walk-menu-all`, `guide-all`, `map-guide-all`,
    `calendar-all`, `map-calendar-all`. A state name that ends in `-all`
    loads with `ALL_QUERY` (Phase 0) in report and gate mode, so no name
    has two flag sets. The plain names `guide`, `map-guide`, `calendar`
    and `map-calendar` are gate states with their own flags. Command:

    ```sh
    node scripts/check-hud.mjs --report \
      --states walk-all,walk-menu-all,guide-all,map-guide-all,calendar-all,map-calendar-all \
      --json docs/evidence/hud-one-v1/phase-<n>.json [--zero <the phase's rows>]
    ```

    `--zero a,b` (Phase 0 adds it): after the JSON is written, the run
    exits 1 when any row of a listed state, at any size and language, has
    a non-empty `small`, `over`, `tiny`, `offscreen` or `outside`, or has
    `fail`, or is `skipped`. It prints each such row. `covered` does not
    count: the gate states judge coverage per size through `sheetPass`.
    Each phase names its `--zero` list ("Report rows to zero"); "none"
    means the command runs without `--zero`.
5.  Budgets: both `check-walk --budget only` runs pass; the bundle command
    meets G7.

### Phase 0 — gate first (no app change)

Why: every later phase needs the faults measured before it fixes them.

*   `scripts/check-hud.mjs`:
    *   `const ALL_QUERY =
        'hud=2&learn=1&festas=1&unreviewed=1&social=1&guide=1&socialUrl=ws://localhost:8790'`.
        A state whose name ends in `-all` loads with it (in `gateUrl`,
        `:297-304`, and in the report URL), counts as `hudOn`, starts the
        social server as the `chat` state does (fixed port 8790 with its
        busy check, `:28-29`, `:190-204`), pins the `festas-daily` clock
        (`:1319`) and seeds `FESTAS_SEED` (`:1310`). There is no
        `--preset` flag.
    *   New report states, run through `--report` (`:4-12`) and
        `REPORT_STATES` (`:65`): `walk-all` (settled walk),
        `walk-menu-all` (menu open), `guide-all` (walk; until Phase 2
        opened through today's floating button `.guide-fab`, from Phase 2
        through "⋯" › "Ask the guide"; one stub question),
        `map-guide-all` (map Menu › Guide, with the Sé place card open
        first), `calendar-all` (walk: records "no entry" until Phase 4
        adds the menu item), `map-calendar-all` (map Menu › In the city,
        list and first card, Sé place card open first).
    *   `--zero <states>` (Phase gates, item 4).
    *   How a state reaches a map Menu tool, on every size: click
        `#tools-toggle` when it is visible (phones: the tools sit in the
        Menu sheet), then the tool (`#guide-toggle`, `#calendar-toggle`).
    *   Guide stub: `page.route('**/api/guide', (r) => r.fulfill({ status:
        200, contentType: 'application/json', body: JSON.stringify({
        answer: 'A Sé de Braga é a catedral mais antiga de Portugal.',
        actions: [{ type: 'fly_to', placeId: 'se-braga', name: 'Sé de
        Braga', lat: 41.5503, lon: -8.4270 }], sources: [{ title: 'Sé de
        Braga', url: 'https://example.org/se' }] }) }))`, the shape of
        `api/guide.js:8`.
    *   The G1 measure: a report column `outside` lists visible targets
        (the query at `:102`) not inside `#hud`, `#hud-sheets`, `#hud-menu`
        or a `dialog`. It is computed in every row; G1 reads the walk
        rows.
*   `docs/evidence/hud-one-v1/phase-0.json` and a `README.md` there: the
    report, both draw-call runs and the bundle table. Expected faults in
    the report: F1–F9 (audit §4, Phase 0).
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
    keyG ? 'G' : null` (`:262`) becomes `'G'`.
*   `src/main.js`: drop `festasKeyG` (`:140`) and `keyG: festasKeyG`
    (`:1535`); pass `hud`, `getMode` and `getWalkPos` to `createGuide`
    (`:2539`).
*   `src/guide.js`: accept `hud`, `getMode` and `getWalkPos`; under `hud`,
    G only when `getMode() === 'map'` and `!e.defaultPrevented`.
*   `src/social.js:1572`: match `e.code === 'KeyM'` in place of `e.key ===
    'm' || e.key === 'M'` (Keys). Social runs only with `?social=1`.
*   `scripts/check-hud.mjs`: gate state `festas-find-guide` (the
    `festas-find` set-up plus `guide=1`). Desktop: the chip reads "G · Pick
    up" in the UI language; a mouse click on the chip writes the find to
    `braga-festas-v1`; on a second token G does the same; `.guide` stays
    hidden. Touch sizes: `br` shows Pick up. [11] asserts
    `hud.state.keyClashes` is empty at the end of the state.
*   Report rows to zero: none (the gate state covers F2).

### Phase 2 — F1, F3, F4 (guide into the HUD)

Why: the guide is the last feature outside the shell in walk mode.

*   `src/hud.js`: `onSheet(cb)`.
*   `src/guide.js`: the guide section of Proposed Architecture.
*   `src/main.js`: the map exclusion rule (`onSheet`, `closeOthers`,
    `closeSheet` in `select`, `openRoute` and the search `onOpen`).
*   `src/search.js`: the `onOpen` option (`:120`, called in `open()`,
    `:345`).
*   Strings: none new (`'Спросить гида'`, `'Гид'` exist,
    `src/locales/ui.js:259`).
*   `scripts/check-hud.mjs`: gate states `guide` and `map-guide` with
    `hud=2&guide=1` (their own flags; the all-flags runs are `guide-all`
    and `map-guide-all`). `guide` enters through "⋯" › "Ask the guide"
    (the floating button is gone under `hud`); `map-guide` through the map
    Menu (Phase 0: `#tools-toggle` when visible, then `#guide-toggle`).
    Asserts in both:
    *   the sheet is open: `__braga.hud.state.openId === 'guide'`; [1] no
        target under 44 px on touch; [2] no overlap; [3] text ≥ 12 px; no
        `.guide-fab`.
    *   Coverage by size, through `sheetPass` (`:771`): phone-p `full` has
        no coverage limit (no slot over it, [2]), phone-p peek after the
        handle snap and phone-l panel ≤ 45 %, tablet and desktop panel no
        limit (the grid pads, `hud.css:277-278`).
    *   One stub question (Phase 0 stub, `fly_to se-braga`). After the
        answer shows: `openId` is still `'guide'`; `location.hash` has no
        `place=`; `#callout` is hidden.
    *   `guide` (walk) also: the G1 measure is empty; no button whose text
        starts with `t('Показать на карте')` in the sheet; the sent
        context (`__braga.guide.last.payload.context`, kept today by
        `guide.js:370`) has no `placeId`, and its `viewCentre` is within
        0.0005° of `__braga.guide.unproject(s.x, s.z)` for `s =
        __braga.walk.state`. Phase 2 adds `unproject` to the guide's debug
        `api` (`guide.js:460`).
    *   `map-guide` also: the Sé place card is closed after the guide
        opens (`#callout` hidden). A click on "Show on map: Sé de Braga"
        closes the guide (`openId === null`) and shows the place card
        (`#callout` visible, hash has `place=se-braga`).
*   Report rows to zero: `guide-all` and `map-guide-all` (F1, F3, F4).

### Phase 3 — F5, F15, F8 (pill), F14 (menu)

Why: the walk menu becomes the one door to every feature.

*   `src/hud-core.js`: `menuModel(items, mode)`.
*   `scripts/hud-core.test.mjs`: grouping, order, insertion order on a
    tie, empty groups hidden, the default group `settings`, mode filter.
    (`menuModel` returns only `[{ group, items }]`; the "titles only with
    two or more groups" rule lives in `openMenu`, so check-hud tests it.)
*   `src/hud.js`: `menu.add({ group, order, icon })`, group titles (the
    shell's own `t()` keys), icons, max-height in JS and scroll,
    `menu.note(key, text)`. The built-in Left-handed item (`hud.js:540`)
    gets `group: 'settings', order: 10`.
*   `src/hud.css`: `.hud-menu-group`, `.hud-menu-note`, the icon box.
*   Callers and their groups:

    | Item | File | Group, order | Icon |
    | --- | --- | --- | --- |
    | Stamp book | `caderneta.js:47` | play, 10 | `BOOK_SVG` (`caderneta.js:34`) |
    | Phrase book · N | `learn.js:268` | play, 20 | new: `<path d="M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM9 9h6M9 13h4"/>` |
    | In the city | `calendar.js` (added in Phase 4, see note) | city, 10 | the calendar SVG (`calendar.js:99`) |
    | Ask the guide | `guide.js` (Phase 2) | city, 20 | `MIC` (`guide.js:26`) |
    | Left-handed | `hud.js:540` | settings, 10 | none |
    | Sound | `game-hud.js:247` (game) | settings, 20 | none |
    | Controls | `game-hud.js:248` (game) | settings, 30 | none |
    | Fix the map | `walk.js:499` (`report=1`) | settings, 30 | none |

    Note: "In the city" joins the walk menu in Phase 4, when the calendar
    can open as a sheet. Phase 3 asserts the groups without it.
*   `src/learn.js`: no badge in `tr` under `hud`; `markNote()` with
    `gate.mark` only (the fed part joins in Phase 5); `menu.note('learn',
    null)` in `dispose`; the suffix on the learn mission lines (D7).
*   `src/caderneta.js`: `menu.note('festas', …)` after `docLoad` resolves
    with `mark`; `menu.note('festas', null)` in `dispose` (Review mark).
    `festas.js` sets no note.
*   `src/locales/ui.js`: the new strings of the Strings table.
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
    *   `gateLearn` (`:1086-1089`): the assertion "the 'not reviewed' pill
        sits in tr" fails once the pill goes. Replace it with: no
        `.learn-badge` inside `#hud [data-slot=tr]`; the open menu has one
        `.hud-menu-note`; the learn mission's ask line (toast or mission
        bar) ends with ` · ` + `LEARN_DATA.ui.badge_unreviewed[lang]`.
        `check-learn.mjs` needs no change: it runs without `hud=2`
        (`openPlay`, `:126-127`), where the legacy badge stays
        (`check-learn.mjs:249-250`).
*   Report rows to zero: `walk-menu-all` (F5 except the calendar, F8 pill,
    F15).

### Phase 4 — F6 (calendar sheet, one look)

Why: the calendar joins the shell.

*   `src/calendar.js`: the calendar section of Proposed Architecture
    (`hud` branch in `mountCalendar`, `onClose`, the menu item, "Go there"
    in map only). The class `hud-foot` on `.calendar-unreviewed` is Phase
    5.
*   `src/calendar.css`: rules for the sheet case scoped to
    `.calendar-sheet`; the legacy `.calendar` rules do not change.
*   `src/main.js:2408`: pass `hud`, `getMode`; `cal.close` stays.
*   `scripts/check-calendar-ui.mjs`: it already takes `--query hud=2`
    (header, `:13`). A constant `HUD = /(^|&)hud=2(&|$)/.test(QUERY)`
    picks the root selector: `#calendar` without it, `#hud-sheets
    .calendar-sheet` with it (today the card checks read `#calendar …`,
    `:200-205`). With `hud=2`, on desktop and phone, profile L:
    *   a click on `#calendar-toggle` (after `#tools-toggle` on the phone)
        gives `__braga.hud.state.openId === 'calendar'` and
        `#calendar-toggle[aria-expanded="true"]`;
    *   the sheet holds no `.calendar-head` and no `.calendar-close`;
    *   Esc closes it (`openId === null`, `aria-expanded="false"`), and one
        more click on the tool opens it again (the `onClose` fix);
    *   the sheet × closes it the same way;
    *   the Natal card has `#calendar-go` (map mode) and its footer
        `.calendar-unreviewed` (from Phase 5 also `.hud-foot`);
    *   "Go there" closes the sheet and starts the walk, as step 5 does
        today;
    *   opening the Sé place card (`__braga.select`) closes the sheet
        (exclusion rule).
    Without `hud=2` every step runs as today (regression gate item 2).
*   `scripts/check-hud.mjs`: gate states `calendar` (walk menu › In the
    city › São João: `openId === 'calendar'`, no `#calendar-go`, one
    `.calendar-unreviewed` when the text is unreviewed, no overlap; × then
    one menu tap opens it again) and `map-calendar` (map: place card
    closes, sheet at peek, "Go there" starts the walk and the visit:
    `__braga.calendar.visit` set).
*   Report rows to zero: `calendar-all`, `map-calendar-all` (F5 calendar
    part, F6 look).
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
    festas `onEvent` after `festa_find` (`type: 'find'`) and `daily_done`
    (`type: 'word'`); pass `openPhraseBook` and `hasPhraseBook` to
    `installCaderneta` (`:1569`).
*   `src/caderneta.js`, `src/caderneta.css`: the `button.cad-phrasebook`
    at the end of Words; one `foot(root)` in place of the four section
    footers.
*   `src/calendar.js`: class `hud-foot` on the card footer.
*   Footers: each sheet footer adds the class `hud-foot` and keeps its old
    class, because checks select it: `.fc-foot` (`festas.js:189`,
    `check-hud.mjs:1345`, `:1530`), `.learn-footer` (`learn.js:118`,
    `check-learn.mjs:274`), `.calendar-unreviewed` (`calendar.js:205`,
    `check-calendar-ui.mjs:205`). The `.hud-foot` style wins in a sheet.
*   `scripts/learn.test.mjs` imports `feedWords`, `normPt`, `needsMark`
    from `../src/learn-core.js` (next to `createStore`, `:8-12`) and uses
    a real `createStore` on a memory storage stub (`{ getItem, setItem }`
    over a Map). Cases:
    *   a fed `f:` key joins `known`, is stored at box 0 due `today + 1`,
        and `feedWords` returns 1; a second call returns 0;
    *   a fed word with `pt` "o museu" adds `g:museu`, not its `f:` key,
        and leaves `fed` and `known` without the `f:` key;
    *   "O Museu " matches too (`normPt`);
    *   a word with no `line.pt` is skipped;
    *   a save with `f:` keys and an empty feed keeps them in `data()` and
        leaves them out of `list()` (`migrateSave`, `learn-core.js:168-172`);
    *   `needsMark`: `mark` true → true; `mark` false and a fed key with
        `reviewed: false` → true; `mark` false and only learn keys →
        false.
*   `scripts/check-hud.mjs`: gate states extended.
    *   `festas-find` with `learn=1` on `/play`: after the pickup,
        `__braga.learn.state.items` grows by 1, and the book lists the
        word with the box text `${LEARN_DATA.ui.box[lang]} 1` ("Level 1",
        "Nível 1", "Уровень 1") and one `.learn-footer`.
    *   `caderneta` with `learn=1`: the Words section has one
        `.cad-phrasebook`; its click gives `openId === 'learn'`. Without
        `learn=1`: no `.cad-phrasebook`.
    *   Every sheet state (`caderneta`, `festas-find` card, `learn`,
        `calendar`): exactly one `.hud-foot` when the text is unreviewed,
        none when it is reviewed.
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
*   Output: the cause and the fix shape, written into this spec as Rev. 4
    (Phase 6 text), with the evidence in `docs/evidence/hud-one-v1/q9.md`.
    If the time-box ends with no cause, Phase 6 opens the card with
    `focus: false` and `scrollTop = 0`, and Q9 stays open.
*   Report rows to zero: none (no app change).

### Phase 6 — F12 (learn card)

Why: the learn card is the only sheet that opens with its content hidden.

*   `src/learn.js` / `src/learn.css`: the fix from 5a; the word in Roboto
    Flex at its current size (no serif); drop the body's Close button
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
    mark, `objective.onMore(cb)`; `src/hud.css`: `.hud-objective-more`.
*   `src/festas.js`: `hud.objective.onMore(() => openCaderneta('week'))`.
*   `scripts/hud-core.test.mjs`: `objectiveMore` (mission + daily → 1;
    mission + daily + set → 2; daily alone → 0; two set items → 0).
*   `scripts/check-hud.mjs`: gate state `chat` with 3 bots: no tag box
    meets `tr`, `rc` or the sheet; no `.social-tag` is focusable; the Chat
    icon path differs from `ICONS['mission-talk']`. New gate state
    `mission-daily` (festas daily seed, then the mission): the chip shows
    exactly one `.hud-objective-more` with text "+1", as a child of `tc`
    and not of the mission's own node; then the state injects a set item
    through `__braga.hud.objective.set({ id: 'check-set', kind: 'set',
    text: 'x' })` while the mission runs, and the mark reads "+2"; after
    `objective.clear('check-set')` it reads "+1" again; a tap opens the
    Caderneta at This week; the chip is ≥ 44 px on touch; when the
    mission ends, no `.hud-objective-more` is left.
*   Report rows to zero: `walk-all` (F9, F11).

### Phase 8 — F13, F16, F18, final gate

Why: polish, and G8 as a gate.

*   `src/walk.js:469`: the exit reads `t('Карта')` under `hud` (D1); the
    legacy walk keeps `t('Наверх')`.
*   `src/style.css` (legacy map), every new rule scoped to
    `html[data-hud]` (set by `createHud`, `hud.js:152`, in every mode under
    `?hud=2`): `.tool` ≥ 44 px tall on touch; group titles ≥ 12 px; the
    map place card keeps "Walk there" inside its edge. A default visitor
    sees no change.
*   `scripts/check-hud.mjs`: gate states `map` and `map-place` at phone-p
    and phone-l: no clip, `.tool` ≥ 44 px. The six `-all` report states
    join `GATE_STATES`; their names load them with `ALL_QUERY` (Phase
    gates, item 4). From then on G8 is a gate. The `game` gate state gets
    the G1 `outside` assertion (empty).
*   `claude-progress.md`, `feature_list.json`: braga-066 passing, with the
    evidence paths.
*   Report rows to zero: all six `-all` states (they are now gate states
    too).

### Strings

Used by Phases 2–5. New keys in `src/locales/ui.js` (format `'ru key':
['pt-PT', 'en']`). The pt-PT values join the native pt-PT review list.

| Key (ru) | pt-PT | en | Where |
| --- | --- | --- | --- |
| `Играть` | Jogar | Play | menu group |
| `Настройки` | Definições | Settings | menu group |
| `Предпросмотр: часть текстов не проверена` | Pré-visualização: alguns textos não estão revistos | Preview: some texts are not reviewed | menu note |
| `Разговорник` | Guia de conversação | Phrase book | Caderneta Words button (same text as learn `book`, `data/learn.json:12`) |
| `Ещё целей: {n}` | Mais objetivos: {n} | More goals: {n} | "+n" announce (shell) |

`Играть`, `Настройки` and `Ещё целей: {n}` are the shell's own chrome
(Engine rule). Existing keys reused: `Город` (City, `:193`, the `city`
group title), `Карта` (Map, `:204`), `Спросить гида` and `Гид` (`:259`),
`В городе` (`:30`), `Кадернета` (`:8`), `Текст ещё не проверен носителем
языка` (`:39`). Rev. 3 drops the Rev. 2 key `Даты` (no cross-links).
