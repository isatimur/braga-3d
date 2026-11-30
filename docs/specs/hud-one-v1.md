# One HUD for every feature (braga-066)

*   **Author:** Timur Isachenko
*   **Status:** Draft, Rev. 2
*   **Date:** 2026-11-30
*   **Predecessor:** [`docs/specs/hud-integration.md`](hud-integration.md)
    (audit, commit ffc0b61, findings F1–F21). The audit's screenshots in
    `/tmp/hud-audit/` do not last; Phase 0 writes the lasting baseline to
    `docs/evidence/hud-one-v1/`.
*   **Builds on:** [`play-mobile-v1.md`](play-mobile-v1.md) Rev. 5.1 (HUD v2
    shell), [`play-mobile-v2.md`](play-mobile-v2.md) Rev. 5.1 (festas),
    [`learn-v1.md`](learn-v1.md) (learn store and review mark).
*   **Review:** [`docs/egm-review/hud-one-v1-round1.md`](../egm-review/hud-one-v1-round1.md),
    resolved in [`hud-one-v1-round1-resolution.md`](../egm-review/hud-one-v1-round1-resolution.md).

### Change log

| Rev. | Date | Change |
| --- | --- | --- |
| 1 | 2026-11-30 | First draft from the audit. |
| 2 | 2026-11-30 | EGM round 1: the plan uses the real HUD API (`hud.open`, `hud.close`, `hud.say`, `SHEET_MODES`); no Braga table in the engine shell; the guide has no key in walk; the word feed fits the learn store and backfills; "Go there" hides in walk; F1–F21 defined; Risks & Mitigations; per-phase gates, bundle and phone-l baselines; Q9 is its own spike; nine phases. |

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
groups, sets one owner for each slot, key and marker, feeds the festas words
into the phrase book and links the two festival views. It changes no 3D
scene code. Everything stays behind `?hud=2`: no city sets `hud_default`
today (`cities/*.json`), so a default visitor sees no change.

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
| F6 | high | Stamp book and In the city cover the same festivals, with two looks and no link. | 4, 5 |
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
| F20 | info | Budgets pass in the probe. No probe covers phone-l; single phone-l frames drew 199 (walk, sheet open) and 209 (map) calls. | 0 (report), 8 (limit) |
| F21 | info | `social.js` and the calendar UI are static imports of `main.js`. Main entry 415 152 B gzip -9. | 4 (calendar only); social is a Non-Goal |

The cost of doing nothing: the guide is unusable on phones in walk mode, a
desktop player is stuck at a festa token, and the "learn about Braga" story
is split across three places that do not know each other.

## Goals

*   G1. In walk and game mode, every interactive node of a feature sits in
    `#hud`, `#hud-sheets`, the HUD menu popover or a `<dialog>`. A
    `position: fixed` layer with `pointer-events: none` may stay outside
    (today: `.social-root`, `.social-tags`, `.learn-root`). Measure: no
    visible target from the check-hud target query (`check-hud.mjs:102`)
    lies outside those four roots.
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
    festas words. The Caderneta and the calendar link to each other.
*   G7. No budget regresses (section Budgets):
    *   Draw calls: desktop ≤ 329 and phone ≤ 191 (`perf/budgets.json`),
        with and without the `all` query. Phone-l has no limit yet: each
        phase stays within 5 % of the Phase 0 phone-l baseline; Phase 8
        records a limit.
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
*   New guide behaviour, answers or API changes. Only where it mounts.
*   Moving `social.js` out of the main entry (F21). It is noted, not in scope.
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

## Open Questions

The owner said "don't ask, take defaults". Each default below is applied in
this draft. The owner can change any of them before the build.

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
*   **D6 Calendar and Caderneta:** **two entries, cross-linked** (default);
    or one merged sheet.
*   **D7 Red "Not reviewed" pill:** **remove it from `tr`; the mark is one
    menu note line, one footer per sheet, and a short suffix on the learn
    mission's own lines** (default, Rev. 2); or keep the pill.
*   **D8 Social name tags:** **not tappable under `hud`** (default); or
    tappable.
*   **D9 "Go there" in walk (new):** **hidden in walk; the card shows the
    dates and the Stamp book link; "Go there" stays in map mode**
    (default); or "Go there" ends this walk and starts the visit walk; or
    a teleport plus `beginVisit` inside the walk.
*   **D10 Guide in game mode (new):** **not offered** (default); or a game
    menu item.
*   **D11 Words source (new):** **find words and the words of done word
    dailies, the same list as the Caderneta "Words" section** (default);
    or find words only.
*   **Q9 (technical):** the cause of the scrolled learn card (F12). Phase 5a
    is a time-boxed spike; its result goes back into this spec as Rev. 3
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
    `tc` hide (full, `:262-264`); `tr` stays above the sheet. The sheet's ×
    or Esc returns to the walk.

### CUJ 3: From the walk to the festival dates

*   **Given**: phone-l 844×390, walk mode, `festas=1`, the player has 1 of
    5 São João finds.
*   **When**: the player taps "⋯" › "In the city", then the São João event.
*   **Then**: the calendar sheet opens with HUD tokens. The event card
    shows its dates and a "Stamp book · 1/5" button; it shows no "Go
    there" in walk (D9). A tap on "Stamp book · 1/5" opens the Caderneta
    at the São João set.

### CUJ 4: A word found in the street reaches the phrase book

*   **Given**: `/play?hud=2&learn=1&festas=1&unreviewed=1`, walk mode, the
    phrase book holds no festas word.
*   **When**: the player picks up the token "a cidade" (`bracara/cidade`).
*   **Then**: the phrase book lists "a cidade" at "Box 1" (Leitner box 0,
    `learn.js:196` shows `box + 1`). The menu count "Phrase book · N" counts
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
    at the event place and begins the visit (as today, `main.js:1272-1283`).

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

`hud.js`, `hud-core.js` and `hud.css` are engine files.
`scripts/sync-engine.sh` in each fork copies them (play-mobile-v1 §3.13).
So this design adds only generic options to the shell. No feature name, key
table, string or sheet id goes into these three files. Braga's knowledge
sits in the feature modules, in `main.js` (which already wires the
features) and in the check scripts. A fork that passes no new option sees
today's shell.

| Shell addition | Kind | Who supplies the Braga data |
| --- | --- | --- |
| Key chip shown for every top action on a fine pointer | behaviour | — |
| `chipFor(action)`, `keyClashes(actions)` | pure, `hud-core.js` | the key table is test data in `scripts/hud-core.test.mjs` and `check-hud.mjs` |
| `menu.add({ group, order, icon })`, `menuModel(items, mode)`, `menu.note(key, text)` | option + pure | each caller passes its group, order, icon and text |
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
 calendar-ui.js ─menu.add / open ───▶  settings); one sheet          ──▶ #hud-sheets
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
    `{ hidden: !a, text: a.kbd ? \`${a.kbd} · ${a.label}\` : a.label }`. The
    chip is already a button that calls `fire` (`hud.js:270`). CSS shows it
    on a fine pointer only (`hud.css:172-174`, unchanged).
2.  **Key clashes.** `keyClashes(actions)` in `hud-core.js` groups the
    registered actions by `kbd`. An owner is the id prefix before the first
    `-` (`mission-talk` → `mission`). It returns `[{ kbd, owners }]` for
    every key with two or more owners. `hud.state.keyClashes` exposes it.
    The shell enforces nothing at run time; check-hud asserts the list is
    empty, and a check-hud table lists the keys that other listeners own
    (section Keys).
3.  **Menu groups, icons and note (F5, F15, F8).**
    *   `menu.add({ id, label, icon = null, group = 'settings', order = 0,
        modes, checked, onPress })`. `group` is one of `'play'`, `'city'`,
        `'settings'`, generic names that any city can use.
    *   `menuModel(items, mode)` (pure) filters by mode, then sorts by group
        (`play`, `city`, `settings`), then `order`, then insertion. It
        returns `[{ group, items }]` without empty groups.
    *   `openMenu` (`hud.js:483`) draws a group title (`<p
        class="hud-menu-group" role="presentation">`) only when two or
        more groups have items. It draws `icon` (an SVG string from code,
        never user text) in a 20 px box before the label; an item with no
        icon gets an empty box, so labels line up.
    *   The popover gets `max-height: calc(var(--vvh, 100dvh) - top - 8px)`
        and `overflow-y: auto`, so a long menu stays inside the viewport on
        phone-l (F14).
    *   `menu.note(key, text)` sets or clears (`text` null) one note per
        key. The menu shows one `<p class="hud-menu-note">` at the top with
        the first set text. Several keys with the same text show one line.
4.  **`onSheet(cb)`.** The shell calls `cb(id)` after `open` and
    `cb(null)` after `close`. It returns an unsubscribe function, like
    `onInset`.
5.  **Action tied to a sheet (F12).** `action.set` takes `sheet = null`.
    `pickAction(actions, openId)` skips an action whose `sheet` equals
    `openId`. Tests: Look drops out with sheet `learn` open and comes back
    on close; the mission-sheet rule (`hud-core.js:81`) is unchanged.
6.  **Objective "+n" (F11).** `objectiveMore(items, mode)` (pure) counts
    the kinds of the mode (`KINDS`, `hud-core.js:91`) that have a live
    item, minus one for the picked kind. `renderObjective` appends `<span
    class="hud-objective-more" aria-hidden="true">+n</span>` to the chip
    when n > 0 and adds `t('Ещё целей: {n}')` to the live announce. The
    mark is not a second target. The chip's tap: the picked item's own
    `onTap` when it has one; else the `onMore` callback when n > 0. `tc`
    gets `role=button` in both cases (`hud.js:318-322`). `objective.onMore(cb)`
    sets the callback. Without it (no festas), n is still shown, and the
    chip stays non-interactive.
7.  **Review footer style (F8).** `hud.css` gets `.hud-foot` (12 px, the
    style of `.fc-foot`). The shell does not add footers; each sheet adds
    one, at the end of its body, with the shared string `t('Текст ещё не
    проверен носителем языка')`.

### Keys

Walk mode, after Phase 1. "HUD" means `action.set({ kbd })`, matched by
`e.code === 'Key' + kbd` (`hud.js:571`). This table is test data in
`check-hud.mjs` and `scripts/hud-core.test.mjs`, not shell code.

| Key (`e.code`) | Owner | Listener |
| --- | --- | --- |
| KeyE | `mission-talk` | HUD; `street-missions.js:426` |
| KeyF | `mission-ride`, `mission-off` | HUD; `street-missions.js:429` |
| KeyG | `festa-pick`, `festa-stamp` | HUD |
| KeyL | `learn-look` | HUD |
| KeyT | `coder-chat` | HUD |
| KeyV | first/third person | `walk.js:636` |
| KeyW/A/S/D, arrows, Shift | movement | `walk.js:640` |
| KeyM | social mic | `social.js:1571` |
| Enter | social chat | `social.js:1578` |
| Escape | menu, then sheet, then social panel, then walk exit | `hud.js:556`, `social.js:1576`, `walk.js:631` |

Game mode: H, M (mute), C, V, X and Escape (`game.js:936-952`); the game
sets no HUD action, and social's M listener runs only in walk
(`social.js:1571`). Map mode: G opens the guide when `?guide=1`
(`guide.js:198`). No action may take a key from the non-HUD rows; check-hud
asserts it.

### The guide (Phase 2)

*   `main.js:2539` passes `hud` and `getMode: () => hud?.mode ?? 'map'` to
    `createGuide`.
*   Without `hud`: no change at all (floating button, panel, G in every
    mode but intro, cinema and story).
*   Under `hud`:
    *   No floating button. The map tool button stays (`mountTool(…,
        'modes')`, map Menu). The walk menu gets `{ id: 'guide', group:
        'city', order: 20, label: t('Спросить гида'), icon: MIC, modes:
        ['walk'] }` (D10: no game item).
    *   `setOpen(true)` calls `hud.open('guide', panel, { height: 'full',
        title: t('Гид'), focus: !coarse, onClose: () => setOpen(false) })`.
        `setOpen(false)` calls `hud.close('guide')`. Both are idempotent
        (`setOpen` returns when the state does not change, `guide.js:152`).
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
    *   "Show on map" buttons (`guide.js:272-277`) are not drawn when
        `getMode() === 'walk'`; the Google Maps link stays.
    *   Answer text stays `textContent` and links stay `https:` only
        (`guide.js:282`, `:294`).

### The calendar (Phase 4)

*   New file `src/calendar-ui.js`: the list, the card and `import
    './calendar.css'`. `src/calendar.js` keeps `loadCalendar`,
    `calendarCrowdAt` (the crowd reads them, `main.js:2395`) and a small
    `mountCalendar` that mounts the tools button and the walk menu item
    and loads `calendar-ui.js` with `import()` on the first open. If the
    import fails: one `console.warn`, nothing opens, and the next tap tries
    again.
*   `main.js:2408` passes `hud`, `getMode`, `stamps` and `openStampBook`
    (Phase 5) into `mountCalendar`. With no entries there is no tool and no
    menu item, as today: nothing to show.
*   Under `hud`: the list and card open as `hud.open('calendar', body, {
    height: 'peek', title: t('В городе') })`. The walk menu item is `{ id:
    'calendar', group: 'city', order: 10, icon: CAL, modes: ['walk'] }`.
    The panel's own head and Esc handler are not used; the shell's are.
*   "Go there" (D9): drawn only when `getMode() === 'map'`. In map mode it
    calls `hud.close('calendar')`, then `onGo(entry)` as today. `goThere`
    (`main.js:1272`) and the `cal?.close` on walk entry (`main.js:1508`)
    do not change; `close` in the sheet case calls `hud.close('calendar')`.
*   Without `hud`: today's panel, unchanged.

### Map mode (G4)

The map keeps its legacy Menu (play-mobile-v1: "map mode has no HUD menu").
`#hud-sheets` is already in the page in every mode under `?hud=2`
(`hud.js:136`), and the Caderneta already opens there from its tools button
(`caderneta.js:48-56`). The guide and calendar tools do the same. The
exclusion rule, in `main.js`:

*   `hud.onSheet((id) => { if (id && hud.mode === 'map') closeOthers(); })`.
    `closeOthers` (`main.js:1303`) closes the place card, the route and the
    search. Under `hud` it skips `guide?.setOpen(false)`: the one-sheet rule
    already closes the guide.
*   `select(i)` (`main.js:1091`), `openRoute(id)` (`:1179`) and the search
    open path call `hud.close(hud.openId)` first when `hud.mode === 'map'`.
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
    *   `createLearn` gets `festasWords: () => festas?.words() ?? []` from
        `main.js` (null without `FESTAS`) and returns `syncWords()`.
        `syncWords` adds each key to `known` (the Set that `createStore`
        holds, `learn-core.js:205`), keeps `line` in a `fed` map for
        `lineOf`, and calls `store.add(key, today())`. `add` is a no-op for
        a key already stored. A fed word whose `pt` equals the `pt` of a
        learn glossary or phrase line is skipped (one card per word).
    *   Timing: learn calls `syncWords()` once at the end of `createLearn`
        (backfill: every word found before, also while learn was off).
        `main.js` calls `learn?.syncWords()` when festas resolves
        (`main.js:1535`) and from the festas `onEvent` after `festa_find`
        with `type: 'find'` and after `daily_done` with `type: 'word'`.
        Whichever module loads last, the phrase book ends complete.
    *   Store: a new card is box 0, due tomorrow, shown as "Box 1". Audio
        and review use `line.pt`, as for learn's own lines. `f:` and `w:`
        keys stay in `braga-learn-v1` when festas is off later:
        `migrateSave` keeps unknown keys (`learn-core.js:168-172`); they
        only leave the counts until the next `syncWords`.
    *   Learn's `api` returns `openBook` (today only in `debug.learn`).
*   **Caderneta → phrase book.** `installCaderneta` gets `openPhraseBook:
    () => learn?.openBook()` and `hasPhraseBook: () => !!learn` from
    `main.js`. The Words section draws a "Phrase book" button only when
    `hasPhraseBook()` is true. Without learn (map mode, `/` instead of
    `/play`, `learn` off) the Words list stays as today.
*   **Caderneta → calendar (D6).** `installCaderneta` gets `hasDate:
    (calendarId) => calendarLoad.then((es) => es.some((e) => e.id ===
    calendarId))` and `openCalendar: (calendarId) => cal?.openAt(calendarId)`.
    A festive set row with a `calendar_id` that `hasDate` confirms shows a
    "Dates" button. `calendar.js` gets `openAt(id)`: it opens the sheet at
    that event's card, or the list when the id is not in the list.
*   **Calendar → Caderneta.** The Caderneta's returned API gets
    `count(calendarId)`: the finds found and the finds in total over every
    festive set with that `calendar_id` (quiet sets have no finds and add
    nothing), or null when no set has it. `main.js` passes `stamps: FESTAS
    ? (id) => cadernetaLoad.then((c) => c?.count(id) ?? null) : null` and
    `openStampBook: (id) => cadernetaLoad.then((c) => c?.openFor(id))` to
    the calendar. `openFor(id)` opens the Caderneta at the first set with
    that `calendar_id` (`open('festas', setId)`, `caderneta.js:67`). The
    card shows `${t('Кадернета')} · ${found}/${total}` as a button. No
    static import of `festas-store.js` reaches the main entry.

### Review mark (D7)

The learn-v1 rule (`learn-v1.md:100`): every unreviewed line on screen
carries the mark. Today the `tr` pill covers the learn mission's own lines,
which have no footer. Rev. 2:

*   Under `hud`, `learn.js` does not mount the badge in `tr`
    (`learn.js:126`). It calls `hud.menu.note('learn', gate.mark ?
    t('Предпросмотр: часть текстов не проверена') : null)`. `festas.js` and
    `caderneta.js` call `menu.note('festas', …)` with the same text when
    `mark` is true.
*   Each sheet with unreviewed text ends with one footer of class
    `hud-foot` (it keeps its old class too, Phase 5):
    festa card, Caderneta (one at the end, not one per section,
    `caderneta.js:174, 185, 215, 224`), learn card and book (today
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
  dist/static/calendar-ui-*.js dist/static/hud-*.js dist/static/hud-*.css; do
  [ -f "$f" ] && printf '%s %s\n' "$(gzip -9 -c "$f" | wc -c | tr -d ' ')" "$f"
done
```

The guide sheet styles stay in the lazy guide chunk. The calendar UI
becomes the lazy `calendar-ui` chunk in Phase 4, so the main entry shrinks
there. Draw calls: `node scripts/check-walk.mjs --budget only` and
`node scripts/check-walk.mjs --budget only --query
'hud=2&learn=1&festas=1&unreviewed=1&social=1&guide=1' --social-bots 3`.
Phase 0 adds a `phone-l` profile (Pixel 7 in landscape, 915×412, quality
`low`) to the probe loop (`check-walk.mjs:654`). Without `walk["phone-l"]`
in `perf/budgets.json` it prints its p95 as `info` and never FAILs.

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
    Rejected for this version: cross-links give one path for less risk.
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
sets `hud_default`, so a default visitor never runs the new code. Rollback
for any phase: `git revert <phase commit>`, then the gates of the phase
before. A revert also reverts the later phases that depend on it (column
"Depends on").

| # | Risk | Mitigation | Phase | Depends on |
| --- | --- | --- | --- | --- |
| R1 | A HUD sheet and a legacy map panel (place card, route, search) show at once in map mode. | The exclusion rule (Map mode); gate states `map-guide` and `map-calendar` open with the Sé place card first and assert one panel. | 2, 4 | — |
| R2 | The guide's G fires with a festa action in walk, or while typing. | G only in map under `hud`; `e.defaultPrevented` and field checks; `festas-find-guide` gate state asserts the guide stays closed. | 1 | — |
| R3 | Name tags hide on stale slot boxes, or show over a slot after a sheet change. | Boxes refresh on `onLayout`, `onSheet` and a `ResizeObserver`; worst case is today's look (a tag shows). The `chat` state asserts no tag over `tr` or the sheet. | 7 | 2 (`onSheet`) |
| R4 | The lazy calendar UI fails to load; the crowd loses its data. | `loadCalendar` and `calendarCrowdAt` stay in main; a failed import only leaves the button inert, with one warning. | 4 | — |
| R5 | Words found while learn is off are lost. | Pull on every learn start (backfill); `migrateSave` keeps unknown keys. | 5 | — |
| R6 | Fed keys drop out of the phrase book counts until festas loads. | `syncWords` runs when festas resolves; the gap is the festas chunk load on walk entry. Accepted. | 5 | — |
| R7 | The guide sheet shows typed text and API answers (injection). | Text stays `textContent`; links stay `https:` only, `rel="noopener noreferrer"` (`guide.js:282-298`). Phase 2 review checks that no `innerHTML` takes answer or question text. | 2 | — |
| R8 | Phone-l draw calls rise unseen (no limit). | Phase 0 baseline; each phase within 5 %; Phase 8 records a limit. All new UI is DOM. | 0, 8 | — |
| R9 | Q9's cause is larger than one fix. | Spike 5a is time-boxed and changes no app code; the fix is its own phase. | 5a, 6 | — |
| R10 | The Caderneta chunk has 353 B headroom (5 647 of 6 000 B). | The cross-link logic sits in `main.js` and the calendar chunk; the Caderneta adds two buttons. Phase 5 measures; over the limit, it stops and reports. | 5 | 4 |
| R11 | Forks get the new shell options by `sync-engine.sh`. | Only generic options; with no `group`, a fork's menu is one untitled list as today. Note in the phase 3 commit message for the fork owners. | 1–7 | — |
| R12 | Removing the pill hides the learn review mark (`learn-v1.md:100`). | Menu note, one footer per sheet, suffix on the learn mission lines (D7). `walk-all` asserts the mark on each. | 3, 5 | — |
| R13 | Two Esc handlers act on one key press. | Under `hud` the guide and calendar skip their own Esc; the shell's handler runs first (registered at `createHud`). | 2, 4 | — |
| R14 | The audit gate states fail for faults a later phase fixes. | All-flags states stay in `--report` until Phase 8; each phase gates only its own states (Phase gates). | all | — |

## Detailed Implementation

Each phase is one agent and one commit on `feat/hud-integration` (or a
branch from it).

### Phase gates

Every phase passes all of these. Phases 1–7 never fail on a fault that a
later phase fixes.

1.  `npm test` and `npm run verify`.
2.  Regression: `node scripts/check-hud.mjs --base <served build>` in gate
    mode with the default `GATE_STATES` (`check-hud.mjs:296`) at phone-p,
    phone-l, tablet and desktop × en, pt, ru. No `--query`: the states
    keep their own flags.
3.  The phase's own gate states (listed per phase), same sizes and
    languages, must pass. A phase adds its states to `GATE_STATES`.
4.  Report: `node scripts/check-hud.mjs --report --preset all --states
    walk-all,walk-menu-all,guide,map-guide,calendar,map-calendar --json
    docs/evidence/hud-one-v1/phase-<n>.json`. It must run, and the fault
    rows the phase names must reach zero. Other rows only report.
5.  Budgets: both `check-walk --budget only` runs pass; the phone-l `info`
    p95 stays within 5 % of Phase 0's; the bundle command meets G7.
6.  Phase 8 moves the six report states into `GATE_STATES`. From then on
    G8 is a gate.

### Phase 0 — gate first (no app change)

Why: every later phase needs the faults measured before it fixes them.

*   `scripts/check-hud.mjs`:
    *   `--preset all` sets the query
        `hud=2&learn=1&festas=1&unreviewed=1&social=1&guide=1&socialUrl=ws://localhost:8790`,
        starts the social server as the `chat` state does (fixed port
        8790 with its busy check, `:28-29`, `:190-204`), pins the
        `festas-daily` clock (`:1319`) and seeds `FESTAS_SEED` (`:1310`).
    *   New report states, run through `--report` (`:4-12`) and
        `REPORT_STATES` (`:65`): `walk-all` (settled walk), `walk-menu-all`
        (menu open), `guide` (walk, opened through today's floating
        button, one stub question), `map-guide` (map Menu › Guide, with the
        Sé place card open first), `calendar` (walk: records "no entry"
        until Phase 3), `map-calendar` (map Menu › In the city, list and
        first card, Sé place card open first).
    *   Guide stub: `page.route('**/api/guide', (r) => r.fulfill({ status:
        200, contentType: 'application/json', body: JSON.stringify({
        answer: 'A Sé de Braga é a catedral mais antiga de Portugal.',
        actions: [{ type: 'fly_to', placeId: 'se-braga', name: 'Sé de
        Braga', lat: 41.5503, lon: -8.4270 }], sources: [{ title: 'Sé de
        Braga', url: 'https://example.org/se' }] }) }))`, the shape of
        `api/guide.js:8`.
    *   The G1 measure: a report column `outside` lists visible targets
        (the query at `:102`) not inside `#hud`, `#hud-sheets`, `#hud-menu`
        or a `dialog`, in walk and game states.
*   `scripts/check-walk.mjs`: the `phone-l` profile (Budgets), report only.
*   `docs/evidence/hud-one-v1/phase-0.json` and a `README.md` there: the
    report, both draw-call runs with the phone-l row, and the bundle table.
    Expected faults in the report: F1–F9 (audit §4, Phase 0).
*   `feature_list.json`: entry `braga-066` with the fields of `braga-065`
    (`id`, `priority`, `area: "play"`, `title`, `user_visible_behavior`,
    `status: "in-progress"`, `verification`, `evidence`).
    `claude-progress.md`: one session entry with the baseline numbers.

### Phase 1 — F2 and keys (critical)

Why: a desktop player must reach every action; one table for keys.

*   `src/hud-core.js`: `chipFor(a)` and `keyClashes(actions)`.
*   `src/hud.js`: `renderAction` uses `chipFor`; `state.keyClashes`.
*   `scripts/hud-core.test.mjs`: `chipFor` with and without `kbd`;
    `keyClashes` on the Braga table (no clash), on a clash fixture
    (`festa-pick` and `guide-x` on G), and on `mission-off` +
    `mission-ride` on F (one owner, no clash).
*   `src/festas.js`: drop the `keyG = true` parameter (`:39`); `const kbd =
    keyG ? 'G' : null` (`:262`) becomes `'G'`.
*   `src/main.js`: drop `festasKeyG` (`:140`) and `keyG: festasKeyG`
    (`:1535`); pass `hud` and `getMode` to `createGuide` (`:2539`).
*   `src/guide.js`: accept `hud` and `getMode`; under `hud`, G only when
    `getMode() === 'map'` and `!e.defaultPrevented`.
*   `scripts/check-hud.mjs`: gate state `festas-find-guide` (the
    `festas-find` set-up plus `guide=1`). Desktop: the chip reads "G · Pick
    up" in the UI language; a mouse click on the chip writes the find to
    `braga-festas-v1`; on a second token G does the same; `.guide` stays
    hidden. Touch sizes: `br` shows Pick up. [11] asserts `keyClashes` is
    empty and no action takes a non-HUD key of the Keys table.

### Phase 2 — F1, F3, F4 (guide into the HUD)

Why: the guide is the last feature outside the shell in walk mode.

*   `src/hud.js`: `onSheet(cb)`.
*   `src/guide.js`: the guide section of Proposed Architecture.
*   `src/main.js`: the map exclusion rule (`onSheet`, `closeOthers`,
    `select`, `openRoute`, search).
*   Strings: none new (`'Спросить гида'`, `'Гид'` exist,
    `src/locales/ui.js:259`).
*   `scripts/check-hud.mjs`: gate states `guide` and `map-guide` (from
    Phase 0, now gated without the all preset: `hud=2&guide=1`). Asserts:
    the sheet is open with id `guide`; [1] no target under 44 px on touch;
    [2] no overlap; [3] text ≥ 12 px; no `.guide-fab`; the G1 measure is
    empty in walk. Coverage by size, through `sheetPass` (`:771`):
    phone-p `full` has no coverage limit (no slot over it, [2]), phone-p
    peek after the handle snap and phone-l panel ≤ 45 %, tablet and desktop
    panel no limit (the grid pads, `hud.css:277-278`). `map-guide`: the
    place card is closed after the guide opens, and opening the place card
    again closes the guide.
*   Report rows to zero: `guide` and `map-guide` (F1, F3, F4).

### Phase 3 — F5, F15, F8 (pill), F14 (menu)

Why: the walk menu becomes the one door to every feature.

*   `src/hud-core.js`: `menuModel(items, mode)`.
*   `scripts/hud-core.test.mjs`: grouping, order, empty groups hidden,
    titles only with two or more groups, the default group `settings`.
*   `src/hud.js`: `menu.add({ group, order, icon })`, group titles, icons,
    max-height and scroll, `menu.note(key, text)`. The built-in
    Left-handed item (`hud.js:540`) gets `group: 'settings', order: 10`.
*   `src/hud.css`: `.hud-menu-group`, `.hud-menu-note`, the icon box.
*   Callers and their groups:

    | Item | File | Group, order | Icon |
    | --- | --- | --- | --- |
    | Stamp book | `caderneta.js:47` | play, 10 | `BOOK_SVG` (`caderneta.js:34`) |
    | Phrase book · N | `learn.js:268` | play, 20 | new: `<path d="M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM9 9h6M9 13h4"/>` |
    | In the city | `calendar.js` (added in Phase 4, see note) | city, 10 | the calendar SVG (`calendar.js:100`) |
    | Ask the guide | `guide.js` (Phase 2) | city, 20 | `MIC` (`guide.js:26`) |
    | Left-handed | `hud.js:540` | settings, 10 | none |
    | Sound | `game-hud.js:247` (game) | settings, 20 | none |
    | Controls | `game-hud.js:248` (game) | settings, 30 | none |
    | Fix the map | `walk.js:499` (`report=1`) | settings, 30 | none |

    Note: "In the city" joins the walk menu in Phase 4, when the calendar
    can open as a sheet. Phase 3 asserts the groups without it.
*   `src/learn.js`: no badge in `tr` under `hud`; `menu.note('learn', …)`;
    the suffix on the learn mission lines (D7).
*   `src/festas.js`, `src/caderneta.js`: `menu.note('festas', …)` when
    `mark`.
*   `src/locales/ui.js`: the new strings of the Strings table.
*   `scripts/check-hud.mjs`: gate state `walk-menu` extended and new gate
    state `walk-menu-learn` (`learn=1&festas=1&unreviewed=1`): group titles
    and items per flag set; `tr` box ≤ 104 px wide; menu items ≥ 44 px on
    touch; the menu box inside the viewport at phone-l (last item reachable
    by scroll); one `.hud-menu-note`.
*   Report rows to zero: `walk-menu-all` (F5 except the calendar, F8 pill,
    F15).

### Phase 4 — F6 (calendar sheet), F21 (calendar part)

Why: the calendar joins the shell and leaves the main entry.

*   `src/calendar-ui.js` (new) and `src/calendar.js`: the calendar section
    of Proposed Architecture; `openAt(id)`.
*   `src/calendar.css`: rules for the sheet case scoped to
    `.calendar-sheet`; the legacy `.calendar` rules do not change.
*   `src/main.js:2408`: pass `hud`, `getMode`; `cal.close` stays.
*   `scripts/check-calendar-ui.mjs`: run its states with and without
    `hud=2`.
*   `scripts/check-hud.mjs`: gate states `calendar` (walk menu › In the
    city › São João: sheet open, no "Go there", one footer when the text
    is unreviewed, no overlap) and `map-calendar` (map: place card closes,
    sheet at peek, "Go there" starts the walk and the visit:
    `__braga.calendar.visit` set).
*   Report rows to zero: `calendar`, `map-calendar` (F5 calendar part, F6
    look).
*   Bundle: the main entry should shrink; `calendar-ui-*.js` is new.

### Phase 5 — F7, F6 (links), F8 (footers)

Why: one word list and one path between the two festival views.

*   `src/festas.js`: `words()`; `objective.onMore` is Phase 7.
*   `src/learn.js`: `festasWords` option, `syncWords()`, `fed` lines,
    `openBook` in `api`.
*   `src/main.js`: pass `festasWords` to `createLearn` (`:1525`); call
    `learn?.syncWords()` when festas resolves and from the festas
    `onEvent`; pass `openPhraseBook`, `hasPhraseBook`, `hasDate`,
    `openCalendar` to `installCaderneta` (`:1569`); pass `stamps`,
    `openStampBook` to `mountCalendar`.
*   `src/caderneta.js`: "Phrase book" button in Words; "Dates" button per
    set; `count(id)`, `openFor(id)`; one `.hud-foot` at the end.
*   `src/calendar-ui.js`: the "Stamp book · n/5" button; class `hud-foot`
    on the footer.
*   Footers: each sheet footer adds the class `hud-foot` and keeps its old
    class, because checks select it: `.fc-foot` (`festas.js:189`,
    `check-hud.mjs:1345`, `:1530`), `.learn-footer` (`learn.js:118`,
    `check-learn.mjs:274`), `.calendar-unreviewed` (`calendar.js:205`,
    `check-calendar-ui.mjs:205`). The `.hud-foot` style wins in a sheet.
*   `scripts/learn.test.mjs`: `syncWords` with a stub store: a fed key
    joins `known` and is stored at box 0; a second call adds nothing; a fed
    `pt` equal to a glossary `pt` is skipped; a save with `f:` keys and no
    feed keeps them in `data()` and leaves them out of `list()`.
*   `scripts/check-hud.mjs`: gate states extended. `festas-find` with
    `learn=1` on `/play`: after the pickup, `__braga.learn.state.items`
    grows by 1 and the book lists the word at "Box 1". `caderneta` with
    `learn=1`: the Words "Phrase book" button opens sheet `learn`; the
    bracara row "Dates" opens sheet `calendar` at Braga Romana. `calendar`:
    "Stamp book · n/5" with n from the seed opens the Caderneta. Every
    sheet state: exactly one `.hud-foot` when the text is unreviewed, none
    when it is reviewed.
*   Bundle: Caderneta ≤ 6 000 B with `festas-store` (R10).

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
*   Output: the cause and the fix shape, written into this spec as Rev. 3
    (Phase 6 text), with the evidence in `docs/evidence/hud-one-v1/q9.md`.
    If the time-box ends with no cause, Phase 6 opens the card with
    `focus: false` and `scrollTop = 0`, and Q9 stays open.

### Phase 6 — F12 (learn card)

Why: the learn card is the only sheet that opens with its content hidden.

*   `src/learn.js` / `src/learn.css`: the fix from 5a; the word in Roboto
    Flex at its current size (no serif); drop the body's Close button
    (`closeBtn()`, the sheet × stays) under `hud`; `learn-look` passes
    `sheet: 'learn'`.
*   `src/hud-core.js`: the `sheet` rule in `pickAction`; `src/hud.js`:
    `action.set({ sheet })`.
*   `scripts/hud-core.test.mjs`: the `sheet` rule tests.
*   `scripts/check-hud.mjs`: gate state `learn` extended: right after the
    card opens at phone-p peek, the word and Listen are inside the visible
    sheet body; no serif font on `.learn-*`; one close control; the action
    is not `learn-look` while sheet `learn` is open.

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
    "+1"; a tap opens the Caderneta at This week; the chip is ≥ 44 px on
    touch.
*   Report rows to zero: `walk-all` (F9, F11).

### Phase 8 — F13, F16, F18, F20, final gate

Why: polish, the phone-l limit and G8 as a gate.

*   `src/walk.js:469`: the exit reads `t('Карта')` under `hud` (D1); the
    legacy walk keeps `t('Наверх')`.
*   `src/style.css` (legacy map): `.tool` ≥ 44 px tall on touch; group
    titles ≥ 12 px; the map place card keeps "Walk there" inside its edge.
*   `scripts/check-walk.mjs`: `--record` runs the `phone-l` profile too
    (solo: `--record` refuses `--query`, `:62`) and prints
    `walk["phone-l"]`; a person pastes it into `perf/budgets.json` (the
    file's rule: no code writes it). `walkBudget` then judges phone-l like
    the other two.
*   `scripts/check-hud.mjs`: gate states `map` and `map-place` at phone-p
    and phone-l: no clip, `.tool` ≥ 44 px; the six report states join
    `GATE_STATES` with the all preset.
*   `claude-progress.md`, `feature_list.json`: braga-066 passing, with the
    evidence paths.

### Order

Phase 0 first. Then Phases 1 and 2 (the two critical faults), then 3 and 4
(the entry points), then 5, 5a, 6, 7 and 8.

### Strings

New keys in `src/locales/ui.js` (format `'ru key': ['pt-PT', 'en']`). The
pt-PT values join the native pt-PT review list.

| Key (ru) | pt-PT | en | Where |
| --- | --- | --- | --- |
| `Играть` | Jogar | Play | menu group |
| `Настройки` | Definições | Settings | menu group |
| `Предпросмотр: часть текстов не проверена` | Pré-visualização: alguns textos não estão revistos | Preview: some texts are not reviewed | menu note |
| `Даты` | Datas | Dates | Caderneta set row |
| `Разговорник` | Guia de conversação | Phrase book | Caderneta Words button (same text as learn `book`) |
| `Ещё целей: {n}` | Mais objetivos: {n} | More goals: {n} | "+n" announce |

Existing keys reused: `Город` (City, `:193`), `Карта` (Map, `:204`),
`Спросить гида` and `Гид` (`:259`), `В городе` (`:30`), `Кадернета`
(`:8`), `Текст ещё не проверен носителем языка` (`:39`).
