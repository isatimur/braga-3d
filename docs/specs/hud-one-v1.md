# One HUD for every feature (braga-066)

*   **Author:** Timur Isachenko
*   **Status:** Draft
*   **Date:** 2026-11-30
*   **Predecessor:** `docs/specs/hud-integration.md` (audit, commit ffc0b61,
    21 findings F1–F21, 108 screenshots in `/tmp/hud-audit/`)
*   **Builds on:** `docs/specs/play-mobile-v1.md` Rev. 5.1 (HUD v2 shell),
    `docs/specs/play-mobile-v2.md` Rev. 5.1 (festas)

--------------------------------------------------------------------------------

## Overview

HUD v2 (`?hud=2`) is the play shell for walk and game mode. It owns named
slots (`tl`, `tr`, `tc`, `rc`, `bl`, `br`, `bc`), one sheet at a time, one
toast line, one context action and one objective. Six features joined it one
by one, each behind its own flag: learn, festas, social, missions, routes and
the azulejo game. Two features never joined: the guide (`?guide=1`) and the
calendar ("In the city", always on). Each feature passes its own check-hud
gate. With every flag on at once, the screen is not one design.

This design routes the last two features through the HUD shell, adds menu
groups, sets one owner for each slot, key and marker, and joins the two
word stores and the two festival views. It changes no 3D scene code.

## The Problem

The audit drove the real app with
`?hud=2&learn=1&festas=1&unreviewed=1&social=1&guide=1` at 390×844,
844×390 and 1440×900. It found:

*   **Two blocking faults.**
    *   F1: the guide panel (`z-index: 3`) lies under the HUD (`z-index: 30`).
        On a phone the stick covers its input and People covers its Close.
    *   F2: on a desktop with a mouse and `guide=1`, a player cannot pick up a
        festa token. Festas drop the G key when the guide is on
        (`main.js:140`). The key chip hides when an action has no key
        (`hud.js:254`). The context button is hidden on a fine pointer
        (`hud.css:75`). No path to the action is left.
*   **Features with no clear place.**
    *   F3: "Ask the guide" floats over the HUD in every mode. It covers
        "Stamp book" in the map Menu.
    *   F4: on a phone the map guide panel is see-through, over the Places list.
    *   F5: the walk menu holds only Left-handed, Stamp book and Phrase book.
        A walker cannot reach "In the city" or the guide without leaving the walk.
    *   F6: Stamp book and In the city cover the same festivals. They have two
        looks and no link between them.
*   **Inconsistency.**
    *   F7: two word stores. Festas words never reach the phrase book.
    *   F8: three "not reviewed" markers. The red pill makes `tr` 150 px wide;
        the limit is 104 px.
    *   F9: social name tags pass under the top row as 22 px tap targets.
    *   F10: Chat and Talk use the same icon.
    *   F11: a running mission hides the daily task and the set count with no hint.
    *   F12: the learn card opens scrolled, with the word hidden.

The cost of doing nothing: the guide is unusable on phones in walk mode, a
desktop player is stuck at a festa token, and the "learn about Braga" story
is split across three places that do not know each other.

## Goals

*   G1. Every feature in walk and game mode mounts through `hud`: a slot node,
    a menu item, a sheet, a toast, an action or an objective. No feature
    adds its own `position: fixed` node to the page in those modes.
*   G2. Every context action is reachable on every pointer: touch through
    `br`, mouse through the key chip in `bc`, keyboard through one key.
*   G3. One owner per slot, per key and per marker (section 3.4 of the
    audit). The check-hud gate checks these rules with every flag on.
*   G4. The guide and the calendar open as HUD sheets in walk **and** map
    mode, with the HUD surface tokens.
*   G5. The walk menu reaches every feature: groups Play, City, Settings.
*   G6. One word store and cross-links between the Caderneta and the calendar.
*   G7. No budget regresses. Desktop ≤ 329 draw calls and phone ≤ 191
    (`perf/budgets.json`). The main entry grows by ≤ 1 kB gzip per phase.
    Festas chunk ≤ 12 kB, Caderneta chunk ≤ 6 kB.
*   G8. With all flags on, check-hud passes at phone-p, phone-l, tablet and
    desktop in en, pt and ru, with zero faults by its fault measure.

## Non-Goals

*   Making HUD v2 the default (`hud_default`). That waits for the owner's
    phone test (play-mobile-v1 phase 4).
*   Redesigning the legacy map header and Places list. Only the map Menu
    entries for Stamp book, In the city and Guide change what they open.
    The map Menu tap sizes (F18) are polish in phase 7.
*   Merging the calendar and the Caderneta into one "Festas" sheet (D6). That
    is a product change for a later version.
*   New guide behaviour, answers or API changes. Only where it mounts.
*   Moving `social.js` out of the main entry (F21). It is noted, not in scope.
*   Lifting any feature flag. G2 review (native pt-PT) still gates festas and
    learn.

## Open Questions

The owner said "don't ask, take defaults". Each default below is applied in
this draft. The owner can change any of them before the build.

*   **D1 Exit label:** "Go up", **"Map"** (default), or an icon only.
*   **D2 Guide home:** a floating button, **a menu item and a sheet**
    (default), or a fourth `rc` button.
*   **D3 Key G with festas and guide both on:** **festas keep G; the guide
    has no letter in walk, "/" opens it** (default); or the guide keeps G.
*   **D4 Objectives hidden by a mission:** **a "+1" mark; a tap opens This
    week** (default); rotate; or nothing.
*   **D5 Words:** **one store; festas words feed the phrase book when learn
    is on** (default); or two lists.
*   **D6 Calendar and Caderneta:** **two entries, cross-linked** (default);
    or one merged sheet.
*   **D7 Red "Not reviewed" pill:** **remove; one menu line plus one footer
    per sheet** (default); or keep it.
*   **D8 Social name tags:** **not tappable** (default); or tappable.
*   **Q9 (technical, open):** the learn card opens scrolled at phone-p
    peek (F12). The audit saw it but did not find the cause. Phase 5 must
    find it before it fixes it.
*   **Q10 (technical, open):** the guide was never asked a real question in
    the audit (no API key). The answer layout inside the new sheet is
    unverified. Phase 2 uses a stubbed answer in check-hud.

## Critical User Journeys (CUJs)

### CUJ 1: Pick up a token on a desktop with a mouse

*   **Given**: desktop 1440×900, fine pointer, `?hud=2&festas=1&guide=1`,
    the walker 3 m from a festa token.
*   **When**: the player looks at the screen and clicks.
*   **Then**: `bc` shows the chip "G · Pick up". A click on the chip or the
    G key picks up the token. The festa card opens. The guide does not open.

### CUJ 2: Ask the guide while walking on a phone

*   **Given**: phone-p 390×844, walk mode, all flags on.
*   **When**: the player taps "⋯", then "Ask the guide" in the City group.
*   **Then**: the guide sheet opens in `#hud-sheets` at `full`. Its input,
    question chips and Close are all ≥ 44 px and no HUD slot covers them.
    `rc`, `bc` and `tr` hide by the sheet rules. Close returns to the walk.

### CUJ 3: From the daily task to the festival dates without leaving the walk

*   **Given**: phone-l 844×390, walk mode, the daily task in `tc`.
*   **When**: the player taps "⋯" › "In the city", then an event.
*   **Then**: the calendar sheet opens with HUD tokens. The event card shows
    "Stamp book · 1/5" when festas are on. "Go there" closes the sheet and
    starts the visit.

### CUJ 4: A word found in the street reaches the phrase book

*   **Given**: `learn=1&festas=1`, the phrase book shows "· 0".
*   **When**: the player picks up the token "a cidade".
*   **Then**: the menu shows "Phrase book · 1", and the phrase book lists
    "a cidade" at level 1. In the Caderneta, the Words row opens the phrase
    book.

### CUJ 5: A mission runs while the daily task is live

*   **Given**: the daily task is in `tc`; the player starts "Pastéis quentes".
*   **When**: the mission takes `tc`.
*   **Then**: the chip shows the mission and a "+1" mark. A tap on the mark
    opens Stamp book › This week. When the mission ends, the daily task
    comes back.

## Technical Plan (Architecture)

### Principle

`hud` is the only owner of screen space in walk and game mode. A feature
asks; the HUD decides. The shell already has the APIs for this: `slot`,
`menu.add`, `sheet.open`, `toast`, `action.set`, `objective.set`
(`src/hud.js`). The pure decisions (`pickAction`, objective pick, slot
visibility) live in `src/hud-core.js` and have unit tests. This design adds
three rules to `hud-core.js` and two new sheet kinds. It needs no new
shell concept.

```
 feature modules                     hud shell (src/hud.js)          screen
 ───────────────                     ──────────────────────          ──────
 guide.js     ──menu.add / sheet──▶  menu groups (Play/City/Set.) ──▶ tr "⋯"
 calendar.js  ──menu.add / sheet──▶  sheet stack (one open)       ──▶ #hud-sheets
 festas.js    ──action.set(kbd G)─▶  pickAction  (hud-core.js)   ──▶ br + bc key chip
 learn.js     ──action / sheet ───▶  objective pick + "+1"        ──▶ tc
 social.js    ──slot rc / toast ──▶  toast queue                  ──▶ bc
 caderneta.js ──sheet / links ────▶  review footer (one style)    ──▶ sheet foot
                     ▲
                     └── words: festas-store ──▶ learn store (D5)
```

### Changes to the shell

1.  **Key chip always shown on a fine pointer.** `hud.js` renders the chip
    for the top action even when `kbd` is null. It is then a button with the
    label only. This fixes F2 without depending on key ownership.
2.  **Key ownership table.** `hud-core.js` gets `KEYS = { E: talk, F:
    ride/off, G: festas, L: look, T: coder, M: mic, Enter: chat, '/': guide }`
    and `keyOwner(key, flags)`. `main.js` stops passing `keyG`; festas always
    take G; the guide listens to "/" in walk and to G only in map mode,
    where festas have no action.
3.  **Menu groups and icons.** `menu.add` gains `group: 'play' | 'city' |
    'settings'`. `hud.js` draws the stored `icon` (today stored, not drawn,
    `hud.js:529-531`) and a group title. Empty groups hide. A single
    `menu.note(text)` line at the top replaces the learn pill (D7).
4.  **Sheet kinds `guide` and `calendar`.** They have the same surface tokens
    as the other sheets (`--glass-strong`, Roboto Flex, gold accent, no
    `backdrop-filter` on touch). The guide is `full` on phone-p and a side
    panel elsewhere. The calendar is `peek`/`full`, like the Caderneta.
5.  **Game-opened sheets wait.** `sheet.open(kind, { auto: true })` opens only
    when no sheet is open. Otherwise it posts a toast with a "Show" tap
    (audit rule 3.4.5).
6.  **Objective "+1".** `objective` keeps its pick (mission > daily > set) and
    adds `more: n` when more kinds are live. The chip renders a "+n" mark. A
    tap opens `caderneta` at This week.
7.  **Review footer.** One helper, `hud.reviewFoot(sheetBody)`, adds one
    footer line per sheet. The festas, learn, caderneta and calendar sheets use
    it, and their own footers go.

### Map mode

The map keeps its legacy Menu (play-mobile-v1: "map mode has no HUD menu").
Its "Stamp book", "In the city" and "Guide" buttons call the same
`hud.sheet.open(...)` as the walk menu. When `hud=2` is on, `#hud-sheets`
mounts in map mode too, as the Caderneta does today. With `hud` off, the
guide and the calendar keep their legacy panels unchanged.

### Content joins

*   Words (D5): `festas-store.js` stays the single owner of the festas save.
    On a word pickup, `festas.js` emits `festa_word` with `{ pt, en, ru }`.
    `learn.js`, when loaded, adds the word to its own store at level 1. The
    two stores stay separate files with one feed, so neither module imports
    the other's save code.
*   Festivals (D6): the Caderneta row shows "Dates" when the set has a
    `calendar_id` that is in `calendar.json`; a tap opens the calendar sheet at
    that event. The calendar card reads the set count through the
    `festas-store.js` read API (no write).

### Social

Name tags get `pointer-events: none`. A tag hides when its box meets a
HUD slot box. Slot boxes are read on resize and on slot change, not in
the frame loop. Chat gets its own two-bubble icon.

### Budgets

All new UI is DOM: zero draw calls. The guide sheet styles move into the lazy
guide chunk. The calendar panel UI becomes a lazy chunk once it is a sheet.
`loadCalendar` (data) stays in main because the crowd reads it.

## Alternatives Considered

*   **Keep the guide as a floating button and raise its z-index above the
    HUD.** It fixes F1 only. It still fights every slot (F3), duplicates the
    Menu entry and breaks the "one sheet" rule. Rejected by author: it moves
    the overlap, it does not remove it.
*   **Give the guide a fourth `rc` button.** `rc` belongs to social, and on
    phone-l the column is already at its height limit. Rejected by author: a
    fourth button pushes Mic below the fold on phone-l.
*   **The guide keeps G; festas lose their key (D3 option b).** A token pickup
    is the action of the moment, and the guide is a tool you open on
    purpose. Rejected by author: it breaks the "one action, one key" habit
    of E/F/L.
*   **Merge the calendar and the Caderneta into one "Festas" sheet (D6
    option b).** It gives the clearest model, but it changes two shipped
    features, two save/data owners and the calendar's crowd demand path at
    once. Rejected by author for this version: cross-links give one path
    for less risk.
*   **Rotate objectives in `tc` every few seconds (D4 option b).** It adds
    motion in the player's line of sight, and the play-mobile-v1 motion rules
    keep the HUD still. Rejected by author.
*   **Move the HUD into one framework component tree (rewrite).** No
    framework is in the repo, and the current shell passes its gates.
    Rejected by author: cost with no fault fixed.

## Detailed Implementation

Each phase is one agent, one commit on `feat/hud-integration` (or a branch
from it). Each phase passes `npm test`, `npm run verify`, its check-hud gate
at phone-p, phone-l, tablet and desktop × en, pt, ru, and
`check-walk --budget only` with and without the all-flags query. Edits go
through Edit/Write only.

### Phase 0 — gate first (no app change)

*   `scripts/check-hud.mjs`: add query preset `all`
    (`hud=2&learn=1&festas=1&unreviewed=1&social=1&guide=1`, the festas clock
    and seed of `festas-daily`, a stub social server on a free port) and
    states `walk-all`, `walk-menu-all`, `guide`, `calendar`. Add a
    `--report` mode that lists faults without failing. Add a stub guide
    answer (Q10). Why: the gate must see F1–F11 before any fix.
*   `claude-progress.md`, `feature_list.json`: entry braga-066, phase 0, with
    the baseline fault counts.

### Phase 1 — F2 (critical)

*   `src/hud.js`: render the `bc` key chip for the top action on a fine
    pointer even when `kbd` is null; the chip is a button that calls
    `onPress`.
*   `src/hud-core.js`: `KEYS` table and `keyOwner()`. Why: one source of truth
    for keys.
*   `scripts/hud-core.test.mjs`: tests for `keyOwner` and for "every
    action has a pointer path".
*   `src/main.js`: drop `festasKeyG`; festas always get G.
*   `src/festas.js`: drop the `keyG` option; `kbd` is always `'G'`.
*   `src/guide.js`: in walk mode listen to "/" (D3); keep G in map mode.
*   `scripts/check-hud.mjs`: `festas-find` with `&guide=1` at desktop asserts
    the chip "G · Pick up" and a mouse pickup.

### Phase 2 — F1, F3, F4 (guide into the HUD)

*   `src/guide.js`: under `hud`, mount the guide as menu item (group
    `city`) and sheet `guide`. Do not create the floating button. Without
    `hud`, keep today's panel. Move its styles to HUD tokens and drop
    `backdrop-filter` on touch.
*   `src/hud.js`: register sheet kind `guide` (sizes per the Technical Plan).
*   `src/hud.css`: only shared sheet rules if needed. Guide-specific CSS goes
    in the lazy guide chunk.
*   `src/ui.js` / `src/i18n.js`: strings "Ask the guide" (en/pt/ru) if missing.
*   `scripts/check-hud.mjs`: state `guide`: no overlap, no target < 44 px,
    no node outside `#hud`/`#hud-sheets` in walk, cover ≤ 45 % at peek.

### Phase 3 — F5, F15, F8 (menu)

*   `src/hud.js`: `menu.add({ group })`, draw icons and group titles, hide
    empty groups, `menu.note()`.
*   `src/hud-core.js`: pure `menuModel(items, flags)` (order and grouping).
*   `scripts/hud-core.test.mjs`: tests for `menuModel`.
*   `src/learn.js`: remove the `tr` pill; call `menu.note()`; Phrase book in
    group `play`.
*   `src/festas.js` / `src/caderneta.js`: Stamp book in group `play`.
*   `src/calendar.js`: add "In the city" to the walk menu (group `city`).
*   `src/main.js`: Left-handed in group `settings`.
*   `scripts/check-hud.mjs`: `walk-menu-all`: groups per flag set, `tr` ≤
    104 px, menu targets ≥ 44 px.

### Phase 4 — F6 (calendar sheet)

*   `src/calendar.js`: under `hud`, open list and card as sheet `calendar` in
    walk and map. "Go there" closes the sheet and starts the visit. Split the
    panel UI into a lazy chunk; keep `loadCalendar` in main.
*   `src/calendar.css`: move to HUD tokens for the sheet case.
*   `src/hud.js`: register sheet kind `calendar`.
*   `scripts/check-calendar-ui.mjs`: run its states with `hud=2` as well.
*   `scripts/check-hud.mjs`: state `calendar` in map and walk.

### Phase 5 — F7, F8, F12 (content joins)

*   `src/festas.js`: emit `festa_word` on a word pickup.
*   `src/learn.js` / `src/learn-core.js`: accept fed words at level 1; dedupe
    by `pt`.
*   `scripts/learn.test.mjs`: feed and dedupe tests.
*   `src/caderneta.js`: Words row opens the phrase book; "Dates" link per
    set with a `calendar_id`.
*   `src/calendar.js`: show "Stamp book · n/5" via the `festas-store.js` read
    API.
*   `src/hud.js`: `reviewFoot()`. `src/festas.js`, `src/learn.js`,
    `src/caderneta.js`, `src/calendar.js`: use it and drop their own footers.
*   `src/learn.js` / `src/learn.css`: find Q9's cause; open the card at the
    top; drop the serif; drop the duplicate Close; Look drops out while its card
    is open (`pickAction` already supports `openId`).
*   `scripts/check-hud.mjs`: `learn`, `caderneta`, `festas-daily` extended.

### Phase 6 — F9, F10, F11, F17 (social and objective polish)

*   `src/social.js` / `src/social.css`: tags `pointer-events: none`; hide on
    slot overlap (boxes read on layout change); new Chat icon; chip-row scroll
    hint.
*   `src/hud-core.js`: objective `more` count. `src/hud.js`: "+n" mark and
    its tap.
*   `scripts/hud-core.test.mjs`: tests for `more`.
*   `scripts/check-hud.mjs`: `chat` with bots: no tag over `tr`;
    `walk-all` with a mission: "+1" shows.

### Phase 7 — F13, F16, F18, F20 (polish and budget)

*   `scripts/check-walk.mjs`, `perf/budgets.json`: a phone-l budget profile,
    report first, then a limit set by `--record`.
*   `src/main.js` / strings: exit label "Map" (D1).
*   `src/ui.js` / `src/style.css` (legacy map): map Menu `.tool` ≥ 44 px on
    touch; "Walk there" not clipped on the map place card.
*   `scripts/check-hud.mjs`: `map`, `map-place` at phone-p and phone-l.
*   `claude-progress.md`, `feature_list.json`: braga-066 passing.

### Order

Phases 1 and 2 first (the two critical faults), then 3 and 4 (entry points),
then 5–7. Phase 0 runs before all of them.
