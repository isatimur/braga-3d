# Spec: Play mobile v1 (`?hud=2`; festas outline)

Owner request, 2026-11-29, word for word: "mobile first also for web and mobile improve UX HUD and also continue providing more game like approaches and also learning about braga traditions feira festivals and felizes and so on!!!!". Earlier goals that stay active: the best HUD for game play; the hero can move in every space a game needs; the street game teaches Portuguese and other languages, traditions and Braga events, with grammatically correct text.

Status: revision 5.1, 2026-11-29, accepted at the cap after EGM round 5 (`docs/egm-review/play-mobile-v1-round5.md`, resolutions in `play-mobile-v1-round1-resolution.md` to `play-mobile-v1-round5-resolution.md`; open items for the implementer are listed in the round 5 resolution). Roadmap: this spec replaces item 6 ("HUD v2 in Braga", `docs/plan-next-program-2026-11-27.md:23`, planned as `specs/hud-v2.md`) and outlines item 12 ("Festas"). Section 2.3 states the departure.

**Scope.** This spec has two parts.
- **Part A** (sections 0–11) is the HUD v2 shell, phases 0–4. It is the build spec, and it is complete: reviewers audit it in full.
- **Part B** (at the end) is an outline of the festas game loop: the Caderneta, Achados, the daily task, cards and quizzes, and the review gate. It keeps the goals, the sourced tradition facts and the decisions taken so far, but no interfaces. `docs/specs/play-mobile-v2.md` specifies it before any Part B code is built. Reviewers check Part B for wrong facts only, not for interface completeness.

## Change log

| Rev. | Date | Change |
|---|---|---|
| 1 | 2026-11-29 | First draft. |
| 2 | 2026-11-29 | Round 1: 4 Blockers, 32 Majors and 28 Nits fixed. New sections for goals, interfaces, files, alternatives, risks and measures. Slot geometry, a context-button registry, the touch run ramp, game HUD slots, the Caderneta and all festas content written out with sources. |
| 3 | 2026-11-29 | Round 2: 27 Majors fixed, 1 contested; 33 Nits fixed. Grid areas per layout class. `tablet` is touch only; key letters follow the pointer. Walking inside the stick ring is today's code. Mode changes, the mission sheet lifecycle and `--vvh` stated. |
| 4 | 2026-11-29 | Round 3: 22 Majors and 25 Nits fixed. 8 px row gap and `align-self` per slot. Sheets have two heights and a scrolling body. A banner during a sheet becomes a toast. `hud.open` strips `role` from the panel it holds. A menu table per mode. `HUD_DEFAULT` reads the city config. Several festas cuts. |
| 5 | 2026-11-29 | Round 4: scope cut. Part A is the HUD shell (phases 0–3, and G1 as phase 4, formerly phase 7). The game loop (formerly phases 4–6, sections 4–6 and the festas parts of 7–12) moves to Part B, an outline for `play-mobile-v2.md`. 21 Majors fixed, 9 deferred to v2, none contested; 19 Nits fixed, 10 deferred. Tablet shares the top row; worked tablet and phone-l game layouts (3.2). The HUD menu is a popover (3.2). Owners re-assert actions and objectives on each scan tick (3.5). Mission actions keep today's guards, and only mission actions fire while the mission sheet is open (3.5). Place sheet content named (3.5). Sheet `onClose` per owner; the owner's hide path calls `close` (3.6). `hud.open` ends a live banner and strips nested dialog roles; `focus` follows the mode (3.6, 3.9). Report menu item in phase 1, only with `?report=1`. `HUD_DEFAULT` computed in `start()` (4.4). Coverage limits recomputed per social state (6.3). Budget figures from `feature_list.json:1172`. Two festas lines no longer state future events as past (B.5). |
| 5.1 | 2026-11-29 | Round 5: accepted at the cap (5 rounds); Majors per round 36, 28, 22, 30, 16. 16 Majors fixed; 31 Nits fixed, 3 open. Game lift buttons move to `br` on phones, so phone-p game fits 390 px; `.game-go` leaves `tc` on phones (3.2, 3.4). Mode scope for slot children and menu items (3.2, 3.3). Game objective and status set in `show()`; `status` takes a node (3.6, 4.3). Sheet `title`; finale and help close paths; social sheet order and classes (3.6, 4.3). Run ramp behind the flag (3.5). phone-l side panel 288 px, limit back to 45 % (6.3). String table (3.15). |

## 0. Decision summary

Section 1 states the problem. This table states the answer.

| Question | Decision | Section |
|---|---|---|
| Layout | One HUD shell (`src/hud.js`, `src/hud-core.js`, `src/hud.css`) with seven slots in a CSS grid, a banner layer and a sheet layer. Four layout classes: phone portrait, phone landscape, tablet, desktop. Every walk-mode and game-mode piece mounts into a slot. No module keeps its own fixed pixel offsets under the flag. | 3.1–3.4 |
| Touch play | A round context button bottom-right, fed by a registry with priorities (Off, Talk, Ride, Look when learn exists). Walk as today inside the stick ring; drag past the ring to run, as a continuous ramp. A HUD menu holds rare actions. Key letters show only with a fine primary pointer. | 3.5 |
| Panels | One sheet open at a time, a non-modal `<section role="dialog">`. Bottom sheet above the control row on a phone in portrait; right panel elsewhere. One toast line and one status line. The banner never covers the objective, a button or a sheet. | 3.6 |
| Rollout | `?hud=2`; default on through `cities/braga.json` `hud_default` after the checks pass and the owner tries it on a phone. | 6.1 |
| Budget | The HUD is DOM only and adds no draw call. `check-walk --budget only` passes with and without `?hud=2`. No limit in `perf/budgets.json` is raised. | 3.11, 6.3 |
| Game loop, traditions, language | Part B (outline): Caderneta, Achados (two sets), one daily task, sourced tradition cards. Specified in `play-mobile-v2.md`. | Part B |

## 1. Problem and current state

### 1.1 Method

`/tmp/play-spec/shoot.mjs` (Playwright core, ANGLE Metal, the flags of `scripts/check-walk.mjs:88`) drove `https://braga-3d.com` (bundle `index-xnbs_aHq.js`, 2026-11-29) in four contexts: phone portrait 390×844 and phone landscape 844×390 (`isMobile`, `hasTouch`, DPR 2), tablet 820×1180 (touch, DPR 2), desktop 1440×900. Modes: map, place card, game (`#game`), walk (`/play#walk`), mission (Dona Rosa's errand accepted), talk (walker 3 m from Dona Rosa, dialogue open) and chat (`/play?social=1`). Languages: en everywhere, pt on phone portrait. For each shot the script lists visible interactive targets under 44×44 CSS px (touch contexts only), target overlaps over 4×4 px, text under 12 px, targets outside the viewport, and the share of the screen under opaque fixed panels (10 px grid). I read every screenshot named below.

The evidence is in `/tmp`, outside the repo. Phase 0 commits the script as `scripts/check-hud.mjs` and archives the fault JSON and the screenshots named in 1.2 under `docs/evidence/play-mobile-v1/` (same file names). From phase 0 on, cite those repo paths.

### 1.2 Measured faults

| # | Fault | Evidence |
|---|---|---|
| F1 | **Landscape stacks three layers on the walker.** During a mission at 844×390 the mission bar (`.sm-bar`, top 74 px), the banner (`.sm-banner`, top 34 %) and the place button (`.walk-place`, `bottom: 200px` on a coarse pointer) all sit in the centre band, over each other and over the hero. | `phone-landscape-mission.png`; `src/street-missions.css:25-28, 34`; `src/style.css:2264-2266` |
| F2 | **The talk dialogue overlaps the stick and hides the walker on a landscape phone.** `.sm-dialog` is 620×176 px at 844×390, centred, over the hero, and over the stick (z-index 40 over 30). Its buttons are 39 px tall. | `phone-landscape-talk.png`; `faults-phone-portrait_phone-landscape.json` |
| F3 | **Touch players get keyboard prompts and cannot run.** The prompt is a tap target (`<button class="sm-prompt">`, `street-missions.js:262`, click at :367-370), but it reads "E · Talk: Dona Rosa", "F · Ride the scooter" and "23 km/h · F · get off" on a phone (`street-missions.js:126-127, 433-439`). The coder prompt reads "T · Talk to the coder" (`balcony-coder.js:756`). Speed is `RUN` only while Shift is held (`walk.js:788`); the scooter boost also needs Shift (`walk.js:734`). The bottom-right quarter has no control when no prompt shows. | `phone-portrait-talk-prompt.png`, `phone-portrait-walk.png`, `tablet-walk.png` |
| F4 | **The game HUD is too small to touch and overlaps the compass.** Action buttons are 95×30 and 95×28 px, "Exit" is 41×24 px, "To the shard" is 31 px tall; five labels are 10 px. The compass overlaps "?" (1180 px²) at 390×844 and "Echo" and "♪" at 844×390. The action buttons show key letters (C, V, X) on touch. | `phone-portrait-game.png`, `phone-landscape-game.png`; `src/game-hud.js:65-71` |
| F5 | **Map mode on a phone: small targets, small text, half the view covered.** Header buttons are 42 px tall (`style.css:1029`), the time drop-down is 24 px wide, filter chips are 26 px tall, list rows 35 px; `.hbtn-label` and `.place-tag` (`style.css:445`) are 10.5 px. Panels cover 42 % at 390×844 and 43 % at 844×390. The "Loading this area" pill sits over landmark labels. | `phone-portrait-map.png`, `phone-landscape-map.png`; `faults-phone-portrait.json` |
| F6 | **Landscape place card hides the list tabs.** At 844×390 the card covers 47 % of the screen, and the Discover / Places / Routes tabs go off screen and overlap the attribution links. Card buttons are 36 px tall; the close button is 28×28 px. | `phone-landscape-place.png`, `phone-portrait-place.png` |
| F7 | **A tap near the stick ends the walk.** The place button sits 200 px above the bottom, next to the stick. Its handler calls `stop()` and then opens the map card (`walk.js:480-485`, `main.js:1391`). | `phone-portrait-walk.png` |
| F8 | **Safe-area rules are dead code on iOS.** The viewport meta has no `viewport-fit=cover` (`index.html:5`), so WebKit sets every `env(safe-area-inset-*)` to 0. 18 lines of `src/style.css` use it. | `faults-*.json` key `viewportMeta` |
| F9 | **Four HUD visual systems and four z-index values.** Walk HUD: z 30 (`style.css:2221`), Roboto Flex on dark glass (`style.css:2229, 2243`). Missions: `'IBM Plex Sans'`, which `index.html:68` never loads, so it falls back to `system-ui` (`street-missions.css:2`, z 40). Game: cobalt tiles (`style.css:1671`, z 4). Coder: a terminal look (`balcony-coder.css:12`, z 60; `.bc-prompt` z 30 at :3). Social: z 30 (`social.css:6`), `.social-tags` z 29 (`social.css:240`). | source lines |
| F10 | **Progress is invisible** (Part B answers it). Mission points show once in a banner (`street-missions.js:338`) and are saved under `braga-street-missions-v1`; route stamps live under `braga-quests-braga`; azulejo shards under `braga-game-braga`. No screen shows them together. | `street-missions.js:38`, `quest-progress.js:30-31`, `game-progress.js:6` |

Measured but acceptable: desktop walk, mission and chat (3–5 % covered, no faults, `desktop-mission.png`); tablet walk (`tablet-walk.png`). The attribution links are 11 px tall on every device (ODbL credit; section 11).

### 1.3 Code facts the design builds on

- Walk HUD DOM: `walk.js:458-468` (exit, view, place, report, two hints, stick). The report button is built only when `onReport` is set (`walk.js:465`, wired at :471). `main.js:1392` sets `onReport` only when `installReport` returns a handle, and that needs `?report=1` (`report.js:9-11, 35`). `report.js` owns a native `<dialog>` (`report.js:37`). The stick ring radius is 0.34 × the stick width; a drag beyond it clamps to length 1; then `stick.x`, `stick.z` lie in −1..1 with a 0.12 dead zone (`walk.js:489-500`). `update` adds the keys to the stick, clamps the sum to length 1 (`walk.js:767-775`) and picks the speed (`walk.js:788`). Velocity = input × speed (`walk.js:791-792`). `walk.state` is a getter (`walk.js:854`), read by `check-walk.mjs` and `check-social.mjs`. The velocity eases with `1 - exp(-10 dt)`, instant only under reduced motion (`walk.js:793`). `walk.free(x, z)` tells a free point (`walk.js:874`).
- Constants: `SPEED = 1.4 m/s`, `RUN = 4.2 m/s`, stored in world units (`1.4 * M`, `walk.js:27, 30-31`); `RIDE_MAX` 8.5, `RIDE_BOOST` 11 m/s (`walk.js:46-47`). The gait takes a run flag: `figure.step(stepM, dt, speed === RUN)` (`walk.js:817`).
- Place button: `walk.js:480-485` calls `stop()`, then `onPlace(spot.i)`. `main.js:1388-1391` passes `places()` from `marks.items` with index `i` and `onPlace: (i) => select(i)`, which shows `landmarks[i]`, a landmark localised by `localizeLandmark` (`i18n.js:70-74`: `name`, `short`, `image`, and `textFallback` when a non-ru UI falls back to Russian text). The map card loads the photo with `assetUrl(l.image)` (`ui.js:813`).
- Missions load only on `/play`, inside the walk `onEnter`, once, through the `missionsLoad` promise (`main.js:1403-1407`). Their `onEvent` forwards to `emit(name, { city: CITY.id, route: data.id, lang: language })` (`main.js:1405`). The frame loop calls `walk?.update`, `missions?.update`, `social?.update`, `coder?.update` and caps `dt` at 1/30 s (`main.js:2010-2018`). `installSocial` runs at `main.js:835`, inside `start()`.
- Missions DOM: `say()`, `start()`, `showBanner()` and the run loop find their inner nodes through `$ = root.querySelector` (`street-missions.js:270`; uses at :282-286, :325-326, :350-351, :454-457). E needs `near && !talking && !walk.riding` (`:374`); the prompts show Talk and Ride only when `!talking` (`:434, 437`); `near` is null while riding (`:421`). A run survives walk exit: `update` returns early while `!walk.active` (`:386-392`). On a pass, `end(true)` shows the banner and then calls `say()` (`:338-340`). The "next stop" banner lasts 1.4 s (`:461`).
- Key routing today: the page dispatcher (`main.js:1604-1613`) skips `defaultPrevented` events, any `dialog[open]`, text fields and open header panels, then sends every key to `walk.onKey` while walking (Escape ends the walk). Missions have their own `window` keydown listener for E, F and Escape (`street-missions.js:371-384`), which also skips `dialog[open]`. Social's `window` listener runs before the dispatcher while walking: Enter opens the chat (not on a focused button or link), Escape closes a social panel, M toggles the mic (`social.js:1511-1532`). The coder's T listener checks `isOpen()` but not `defaultPrevented`; its panel handler stops propagation, closes on Escape and keeps Tab inside its own buttons and input (`balcony-coder.js:762-768, 957-969`).
- Owner hide paths: social `closePanel()` (`social.js:499-505`) calls `show(null)`, which clears `open` and `is-social-sheet` (`:476-481`). Coder `hide()` (`balcony-coder.js:987-993`) stops polling, removes `bc-open` and restores focus. Game help has two hide functions: the local `const hideHelp` (`game-hud.js:228-231`, run by "Понятно" and the backdrop click, :232-235) and the method `hideHelp()` (:316-319); `helpOpen` reads `!helpEl.hidden` (:320). The finale hides by a local `hide` with a 500 ms fade (:368-371), run by a 7 s timer (:373) and a one-time click (:374), and by the method `hideFinale()` (:376-379). The whole-HUD `hide()` (:249-256) runs on game exit.
- `social.js` writes `--vvh` on `<html>` on every visual-viewport resize and toggles `.is-short` and `.is-tiny` from `min(0.6 × innerHeight, vvh − 186)` (`social.js:456-469`).
- The game HUD is one DOM tree built by `createGameHud` (`game-hud.js:8-381`, template :13-101: the `.game-top` wrapper at :14, `role="dialog"` on the child `.game-help-card` at :73, `.game-exit` at :100), created by `game.js:72`, where it is named `hud`. `createGame` runs at `main.js:1262`; the game's `onEnter` and `onExit` are at `main.js:1280-1281`, the walk's at `main.js:1396, 1410`. The touch game stick has no boost; Shift sets it (`fly.js:59`). The fly keys ignore keys whose target is inside `dialog`, `[role="dialog"]` or `[popover]` (`fly.js:35`).
- `CITY` is `{ id, loaded: false }` until `loadCity()` fills it (`city.js:37, 67`); `city.js:8-10` asks every module to read it lazily. `main.js:2391-2398` awaits `loadCity()`, then calls `start()`. Inside `start()`, `city` is the `buildBuildings` result (`main.js:299`), and `language` is the import from `i18n.js` (`main.js:1`).
- The map compass (`#compass` in `.instruments`, `index.html:339-354`) shows in walk and game mode today. `.attribution` sits at the bottom-right corner, z 3 (`style.css:833-848`).
- `src/events.js` emits `p3d:event` with seven fixed keys (`events.js:8-24`; meanings at :17-24, `type` at :22-23). Review finding B7 keeps it the analytics bus (`docs/egm-review/next-program-round1-resolution.md:8`).
- `ui.toast(msg, ms = 2600)` (`ui.js:533`).
- Learn v1 (`docs/specs/learn-v1.md`, revision 4, round 5 open, `docs/egm-review/learn-v1-round5.md:14`) is reviewed but not accepted and not built: `src/learn*.js` does not exist (checked 2026-11-29). Its pieces join the HUD only when it exists (3.5, 3.6).
- Walk budget (`perf/budgets.json`): desktop 329 calls, 3.36 M triangles; phone 191 calls, 1.59 M. Last measured (2026-11-29, `feature_list.json:1172`, braga-058): desktop 284 / 3.03 M, phone 164 / 1.47 M. Headroom: desktop 45 calls and 330 k triangles; phone 27 calls and 120 k triangles. The budget probe pins the date (`probe.date` 2026-05-13, `perf/budgets.json:5`).
- Engine sync: the forks' `scripts/sync-engine.sh` (Porto `:23-24`, Guimarães) copies `src/`, `scripts/` (minus `check-walk.mjs`), `api/`, `index.html` and `vite.config.js` from Braga; `data/` and `cities/` are not copied. This repo also builds Guimarães (`cities/guimaraes.json`).
- `feature_list.json`: braga-056 (social v1 phase 6) is `in_progress` (`feature_list.json:1110`); braga-058 is the newest entry, so braga-059 is the next free id.

## 2. Goals and non-goals

### 2.1 Goals

| # | Goal | Measure (section 9) | Row of section 0 |
|---|---|---|---|
| G1 | A phone player can walk, run, talk, ride and read with thumbs only, and no key letter shows on touch. | M1, M3, M4, M9 | Touch play |
| G2 | No HUD piece covers the walker, the stick, another target or a button, at four sizes and three languages. | M1, M2 | Layout, Panels |
| G3 | One visual system: one font, one surface, one tap size, one z-order. | M1 (sizes), 3.12 | Layout |
| G6 | Nothing gets slower: the walk budget holds, and with the flag off play is unchanged (the one addition is the `walk_start` event with `type: 'legacy'`, 6.2). | M5, M8 | Budget, Rollout |

G4 (all progress in one place) and G5 (true, sourced tradition facts and a pt-PT word per find) belong to Part B (B.1).

### 2.2 Non-goals (Part A)

- Everything in Part B: the Caderneta, Achados, the daily task, festas cards and quizzes, the review gate.
- New movement verbs: jump, climb, stairs. They belong to roadmap item 5 (walk reach).
- Notifications, purchases, streak loss. Leaderboards came later (`docs/specs/scores-v1.md`).
- A larger ODbL credit line (section 11).
- HUD v2 in the forks: the engine files sync with the flag off (3.13).
- Map-mode layout changes beyond F5 and F6 target and text sizes.

### 2.3 Departures from the roadmap and from review decisions

- **New shell, not an extension of `game-hud.js`.** Roadmap row 6 says "extends `game-hud.js`", and the next-program round-1 resolution (M12–M14) repeats it. This spec builds `hud.js` instead, because `game-hud.js` exists only in game mode and owns none of the walk, mission, social or coder DOM (7, row A). The game HUD becomes one client of the shell. Phase 0 updates roadmap row 6 to point to this file and adds item 12.
- **"Centre third free of HUD panels" (M13).** The rule holds with no sheet open: assertion 9 of 6.3 checks it. While a sheet is open, a phone-l panel enters the centre third; `setViewInset` (3.6) moves the walker out from under it, and assertion 6 checks the walker stays visible. The exception is a phone-p `full` sheet: there the walker stops and no inset applies (3.6). This revision supersedes M13 for the sheet-open state only.

## 3. Mobile-first HUD

### 3.1 Layout classes

`hud.js` sets `document.documentElement.dataset.hud` from `layoutFor(m)` (4.1) and updates it on every `matchMedia` change and on `resize`:

| Class | Rule (first match wins) | Reference size |
|---|---|---|
| `phone-p` | primary pointer coarse, portrait, width ≤ 600 px | 390×844 |
| `phone-l` | primary pointer coarse, landscape, height ≤ 500 px | 844×390 |
| `tablet` | primary pointer coarse | 820×1180, 1180×820 |
| `desktop` | everything else (a fine primary pointer, at any width) | 1440×900 |

`m` = `{ coarse: matchMedia('(pointer: coarse)').matches, anyCoarse: matchMedia('(any-pointer: coarse)').matches, portrait: innerHeight >= innerWidth, w: innerWidth, h: innerHeight }`. In `desktop`, the stick and the `br` buttons show when `anyCoarse` is true (a touch laptop or an iPad with a trackpad). Layout CSS reads only `[data-hud=…]`. Key letters follow the pointer, not the class: `<kbd>` and the key chip show only under `@media (pointer: fine)`, so an iPad with a keyboard shows none (noted for the owner test). The class also feeds the `walk_start` event (6.2).

### 3.2 Slots and geometry

`#hud` is `position: fixed; inset: 0; pointer-events: none`, a CSS grid with columns `auto minmax(0, 1fr) auto`. Each slot is a flex stack with `pointer-events: auto` on its children only. Insets: `--sa-t`, `--sa-r`, `--sa-b`, `--sa-l`, each `env(safe-area-inset-*, 0px)`. The grid padding is `calc(var(--g) + var(--sa-*))` per side, with `--g: 12px`. `column-gap: 12px`, `row-gap: 8px`. Inside a slot stack the gap is 8 px. Tap size `--tap`: 48 px on a coarse pointer, 40 px on a fine one; nothing under 44 px on touch. Rows and areas:

- `phone-p`: rows `auto auto 1fr auto auto`; areas `"tl . tr" "tc tc tc" ". . rc" "bc bc bc" "bl . br"`.
- `phone-l`, `tablet`, `desktop`: rows `auto 1fr auto`; areas `"tl tc tr" ". . rc" "bl bc br"`.
- `#hud[data-hand=left]` swaps `bl` and `br` in each areas string (`"br . bl"`, `"br bc bl"`); `rc` stays right.

`align-self`: `start` for `tl`, `tr` and phone-p `tc`; `center` for `rc` (in its `1fr` row) and for `tc` in the shared top row; `end` for `bl`, `bc` and `br`. `justify-self`: `end` for `tr`, `rc` and `br`; `center` for `tc` and `bc` where they have a max width (tablet, desktop). The `br` stack is a column with `align-items: center` (phone-p, tablet, desktop) and a row with `align-items: center` (phone-l). A side column is as wide as its widest slot, and `tc` and `bc` take what the side columns leave. The banner is not a grid cell: it is a fixed layer (z 45), and `slot('banner')` returns that layer.

Walk-mode sizes. Each cell reads "position; size" (banner row: "position; text size"). Game mode changes `tr`, `br` and `bl` (3.4).

| Slot | Holds | phone-p | phone-l | tablet | desktop |
|---|---|---|---|---|---|
| `tl` | Exit ("Go up", game "Exit"), label ellipsis | top-left; max 96 × 48 px | top-left; max 96 × 48 px | top-left; max 96 × 48 px | top-left; max 96 × 40 px |
| `tr` | the HUD menu button "⋯"; the learn "not reviewed" pill when learn shows it; in game mode the score chip (3.4). Under the flag `.instruments` (the map compass) hides in walk and game mode (`hud.css`) | top-right row; max 104 × 48 px | top-right row; max 104 × 48 px | top-right row; max 104 × 48 px | top-right row; max 88 × 40 px |
| `tc` | the objective (3.7) | own row under the top row; full width × 2 lines (48 px) | top row, middle column; free width × 1 line (40 px) | top row, middle column, centred; max 520 px × 2 lines (48 px) | top row, middle column, centred; max 560 px × 2 lines (48 px) |
| `rc` | social column (People, Chat, Mic) | right edge, vertical centre; 48 px wide | right edge, vertical centre; 48 px wide | right edge, vertical centre; 48 px wide | right edge, vertical centre; 40 px wide |
| `bl` | stick (walk, game); on tablet and desktop also the game lift buttons | bottom-left; 128 px | bottom-left; 112 px | bottom-left; 136 px | bottom-left, only when `anyCoarse`; 136 px |
| `br` | context button and the secondary button (the first-person view toggle, walk mode only; not in the menu) | bottom-right; 72 px, 48 px above it | bottom-right; 64 px, 48 px left of it | bottom-right; 72 px, 48 px above it | only when `anyCoarse`; 72 px, 48 px above it |
| `bc` | one item at a time: a toast while one shows, else the status line, else the place chip; on a fine pointer the key chip (a button, "E · Talk") sits beside it | own row above the stick row; full width × 44 px | bottom row, middle column; free width × 40 px | bottom row, middle column, centred; max 560 px × 44 px | bottom row, middle column, centred; max 560 px × 40 px |
| `banner` | transient title (mission start, mission pass); at most as wide as the `tc` column, so it never meets `tr` or `rc` | top 30 %, below `tc`; text 24 px | top 22 %; `clamp(24px, 5vh, 36px)` | top 30 %; text 28 px | top 30 %; text 32 px |

Worked geometry with iPhone insets and social on (CSS px, x left to right, y top to bottom):

- **phone-p 390×844, walk** (insets top 59, bottom 34): `tl` x 12–108, y 71–119; `tr` x 274–378, y 71–119; `tc` x 12–378, y 127–175; `rc` x 330–378, y 317–477 (row y 183–610); `bl` x 12–140, y 670–798; `br` context x 306–378, y 726–798, secondary x 318–366, y 670–718 (stack 72 + 8 + 48 = 128 px, the bottom row); `bc` x 12–378, y 618–662.
- **phone-l 844×390, walk** (insets left and right 59, bottom 21): `tl` x 71–167, y 12–60; `tr` x 669–773, y 12–60; `tc` x 195–641 (446 px), y 16–56; `rc` x 725–773, y 73–233 (row y 68–237); `bl` x 71–183, y 245–357; `br` context x 709–773, y 293–357, secondary x 653–701, y 301–349; `bc` x 195–641 (446 px), y 317–357.
- **tablet 820×1180, walk** (no insets): columns 136 px (x 12–148) and 104 px (x 704–808); `tl` x 12–108, y 12–60; `tr` x 704–808, y 12–60; `tc` x 166–686 (520 px, centred in x 160–692), y 12–60; `rc` x 760–808, y 466–626 (row y 68–1024); `bl` x 12–148, y 1032–1168; `br` context x 736–808, y 1096–1168, secondary x 748–796, y 1040–1088; `bc` x 160–692 (532 px), y 1124–1168.
- **phone-l 844×390, game** (insets as above; no `rc`, no secondary button): columns 112 px (x 71–183) and 176 px (x 597–773); `tl` Exit x 71–167, y 12–60; `tr` chip and menu x 597–773 (120 + 8 + 48), y 12–60; `bl` stick x 71–183, y 245–357; `br` x 609–773 (52 + 8 + 104): the lift column x 609–661 (two 52 px buttons, y 245–297 and 305–357) and a 2×2 grid of 48 px (Go, Echo / Overview, Orbit) x 669–773, y 249–353; `tc` x 195–585 (390 px), y 16–56; `bc` x 195–585, y 317–357.
- **phone-p 390×844, game** (insets as phone-p walk; no `rc`, no secondary button): columns 128 px (x 12–140) and 176 px (x 202–378); `tl` Exit x 12–108, y 71–119; `tr` chip and menu x 202–378, y 71–119; `tc` x 12–378, y 127–175 (arrow and distance; a button); `bl` stick x 12–140, y 670–798; `br` x 214–378: lift column x 214–266 (y 686–738, 746–798), grid x 274–378, y 690–794; `bc` x 12–378, y 618–662. Width 12 + 128 + 12 + 38 + 12 + 176 + 12 = 390. Left-handed: columns 164 and 176 px, 2 px spare.

No two targets meet in these five layouts, and none lies in the centre third (x 33–67 %, y 33–67 %). Assertions 2 and 9 (6.3) check these and every other layout and mode, phone-p game included. `.attribution` stays at the bottom-right corner, inside the bottom inset under `br`, below `#hud` (z 3); it is exempt from assertions 1 and 2 (section 11).

Thumb rules: frequent actions sit in the bottom 40 % of the screen; the right thumb gets the context button, the left thumb the stick. Rare actions (exit, menu) sit at the top. The menu item "Left-handed" sets `#hud[data-hand=left]` (save in 3.14). Map mode has no HUD menu; it keeps today's Menu.

**The HUD menu.** "⋯" is a 48 px button with `aria-haspopup="menu"` and `aria-expanded`. A press opens a popover list (`popover="manual"`, `role="menu"`). A shown popover sits in the top layer, above the sheets and the banner, so it has no z-index; on open `hud.js` places it under the button, right-aligned to it, from the button's `getBoundingClientRect()`. Each item is a `role="menuitem"` button of `--tap` height; an item with `checked` is a `role="menuitemcheckbox"` whose `aria-checked` is read from `checked()` on each open. The menu shows only the items whose `modes` include the current mode (4.2). The menu is not a sheet: the open sheet stays open. On open, the first item takes focus; Up and Down move the focus; Tab and Shift+Tab close the menu. It closes on an item press (before the item's action runs), on Escape (3.9), on a `pointerdown` outside it, on `setMode` and on a second press of "⋯". Close returns focus to "⋯", except when the item opens a sheet (the sheet takes focus by 3.9). Its items are targets for assertions 1, 2 and 4 (state `walk-menu`). It is transient, so assertion 5 does not count it.

| Menu item | Modes | Owner, phase | Action |
|---|---|---|---|
| Report | walk, only when `onReport` is set (`?report=1`, 1.3) | `walk.js`, phase 1 | today's `onReport` (`walk.js:471`) |
| Left-handed | walk, game | `hud.js`, phase 1 | toggles `hand`; `checked: () => hand === 'left'` |
| Phrase book | walk, when learn exists | `learn.js` | learn's book button |
| Sound, Help | game | `game-hud.js`, phase 3 | today's Mute (`checked`: sound on); the `game-help` sheet |

Walk mode has no Sound or Help item. Part B adds a Caderneta item.

### 3.3 What shows in each mode

| Mode | Shows | Hidden |
|---|---|---|
| Map | the header and list sheet as today, with F5 and F6 fixed by CSS (3.10) | the `#hud` slots |
| Walk | `tl`, `tr`, `tc` when an objective exists, `bl`, `br` (secondary always; context button only when an action is registered), `bc` | map header, list, labels (as today, `style.css:2210-2219`); `.instruments` |
| Game | the slots of 3.4 | the separate `.game-actions` column; `.instruments` |
| Chat (`?social=1`) | walk set + `rc`; chat and People panels open as sheets (3.6) | as Walk |

An open sheet hides slots by the rules of 3.6 ("Shape"), in every mode. `main.js` calls `hud.setMode` on each mode change (4.4). `setMode` closes the menu, closes the open sheet when its "Opens in" column (3.6) lacks the new mode, and clears every action, objective and status key. Owners re-assert their keys on each scan tick (3.5), so a key whose condition still holds returns within 250 ms (for example, a running mission's objective on the next walk). The game has no tick: `game-hud.js` sets its objective and the flight status in `show()`, which runs after the game's `onEnter` (`game.js:620, 666`), and the scan status in `setScan` (4.3). Nothing clears them until the next `setMode`.

**Mode scope.** Walk and game pieces share `tl`, `bl` and `br`, and both HUDs persist once built (`main.js:1258-1262, 1366-1419`), so a module root's `hidden` flag no longer hides its mounted children. Every node an owner appends to a slot carries `data-hud-mode="walk"` or `"game"`; `setMode` writes `#hud[data-mode]`, and `hud.css` hides a node whose `data-hud-mode` differs from it. A node without the attribute (the "⋯" button) shows in every mode.

### 3.4 Game HUD placement

Every element of `createGameHud` (`game-hud.js:13-101`) has one place. Under the flag `createGameHud` takes the shell as `shell` (inside `game.js`, `hud` stays the game HUD) and mounts the existing nodes into slots; the classes stay, so game logic does not change. "Phones" means phone-p and phone-l.

| Element | Slot and size |
|---|---|
| `.game-top` (wrapper, `game-hud.js:14`) | none: its children mount into slots; the empty wrapper stays hidden |
| `.game-exit` (`game-hud.js:100`) | `tl`, the Exit of 3.2 |
| `.game-score`, `.game-level` | `tr`, one chip of max 120 × 48 px left of the menu. Phones: score, level number, the shard count ("3 / 6") and the combo ("×3", only when over 1). Tablet, desktop: score and level, plus `.game-level-track`, `.game-discovery`, `.game-best` |
| `.game-combo` | phones: inside the chip (above); tablet, desktop: `tr` stack under the chip, only when the combo is over 1 |
| `.game-panel` | phones: hidden (its count is in the chip); tablet, desktop: `tl` stack under Exit, the six tiles and the count |
| `.game-mission` (arrow, clue, distance) | `tc`, objective kind `game` (3.7). Phones: arrow and distance, and a tap opens `game-clue`. Tablet, desktop: arrow, clue and distance; no tap |
| `.game-go` ("To the shard") | phones: moved out of `.game-mission` into the `br` grid at mount (`shell` path only), so `tc` holds no button inside its button; tablet, desktop: stays inside `tc`, `--tap` tall, where `tc` is no button |
| `.game-actions` Orbit, Overview, Echo | `br`, round icons of `--tap` with labels in `aria-label`: a 2×2 grid with `.game-go` (phones), a column of three (tablet, desktop) |
| `.game-scan` | `bc` status line, mounted as a node: bar and text, 12 px or more |
| `.game-flight` | `bc` status line when no scan runs, mounted as a node: speed and altitude on phones, all fields elsewhere |
| Mute, Help | the `tr` HUD menu |
| `.game-help` | sheet `game-help`, height `peek`: touch rows only (stick, and a new lift row "↑ ↓" with the existing key 'вверх / вниз') on a coarse pointer, key rows only on a fine one |
| `.game-touch-controls` | stick in `bl`. Lift buttons (52 px each, in a column): phones in `br`, left of the grid; tablet, desktop in `bl` beside the stick, only when `anyCoarse` on desktop |
| `.game-banner` | `hud.banner(big, '', { s: 2.6 })`, today's 2.6 s (`game-hud.js:352-361`) |
| `.game-finale` | sheet `game-finale`, height `full` |
| `.game-bursts` | stays where it is: decorative, `pointer-events: none`, no slot |

The game boost stays on Shift; v1 adds no touch boost. All `<kbd>` letters and the "(C)" parts of titles show only on a fine primary pointer (3.1; titles come from `t()` keys without the letter otherwise).

### 3.5 Touch controls

- **Context button** (`br`) and **keys.** Modules register actions with `hud.action.set(a)` (4.2). `set` is idempotent by `id`: a second call with the same `id` updates the fields, keeps the place, and writes no DOM when nothing changed. Each owner calls `set` on each scan tick (at most 4 times a second; for missions and the coder, whose `update` runs every frame, a 0.25 s accumulator in `update`) while its condition in the table holds, with the current `dist`, and calls `clear(id)` when the condition turns false and on dispose. `setMode` clears all (3.3), and the next tick restores what still holds. The button shows the action picked by `pickAction` (4.1): the highest `priority`, then the smallest `dist`, then the newest. While the `mission` sheet is open, `pickAction` considers `mission-*` actions only, so L or T cannot replace the dialogue (`learn-v1.md:268`). The button is a circle with the action's icon (inline SVG in `hud.js`, one per id: Off an arrow stepping down, Talk a speech bubble, Ride a scooter, Look a magnifier; the secondary button an eye) over its label (3.15): one word of at most 8 characters in every language, 12 px. The label plus the `name` ("Talk: Dona Rosa") is its `aria-label` and goes to `#hud-live`. The secondary button shows an eye icon and has an `aria-label`. A key fires the action that `pickAction` gives among those whose `kbd` matches `e.code === 'Key' + kbd` (a Russian layout works; a repeat or a key with Ctrl, Meta or Alt is ignored), so desktop E and F both keep working. On a fine pointer the top action also shows as the key chip in `bc`, a button that fires it.

  | id | Owner | Condition (today's guards kept, 1.3) | Label (name) | kbd | priority |
  |---|---|---|---|---|---|
  | `mission-off` | missions | riding | "Off" | F | 50 |
  | `mission-talk` | missions | a person within 4.5 m, not talking, not riding | "Talk" (Dona Rosa) | E | 40 |
  | `coder-chat` | coder | at the balcony, coder panel closed | "Talk" (the coder) | T | 30 |
  | `mission-ride` | missions | a scooter within 2.5 m, not talking, not riding (new: today F also mounts while talking, `street-missions.js:362-365`; intended) | "Ride" | F | 20 |
  | `learn-look` | learn chip (when learn exists) | the chip shows | "Look" (the glossary word) | L | 10 |

  Priority 35 stays free for Part B. While riding, the speed ("23 km/h") goes to the `bc` status line through `hud.status('ride', text)`; the Off action is the button. Under the flag, missions never build or show `.sm-prompt` and the coder never builds `.bc-prompt`: the context button is the only target for these actions. Missions remove their own E and F listener, the coder removes its T listener, and learn removes its `KeyL` listener and its capture-phase Escape listener (`learn-v1.md:268`; the HUD routes the keys, so one press fires once).
- **Run on touch (past the ring).** `setStick` also stores `stick.r`, the drag length over the ring radius before the clamp, capped at 1.5 (`walk.js:492-496`). In `update`: `speed = shift ? RUN : touch ? SPEED + (RUN − SPEED) × clamp((stick.r − 1) / 0.5, 0, 1) : SPEED`, with `touch = hud != null && stickPointer != null`. The ramp, the gold border and the new run flag exist only under the flag; with the flag off, speed and gait are today's (owner decision 16). Inside the ring (`stick.r ≤ 1`) that is `SPEED`, so walking is today's code (velocity = input × `SPEED`; 0.7 m/s at half push). Past the ring the input has length 1, so velocity = direction × speed, rising with no jump to `RUN` at 1.5 radii. The run zone is half a ring radius of travel: 22 px on the phone-p stick, 19 px on phone-l. The knob stays at the clamp radius (0.34 × the stick width); the stick's visible border (0.5 × the width) turns gold while `stick.r > 1`, and the run zone ends near that border. `figure.step` gets `speed ≥ (SPEED + RUN) / 2` as its run flag. Reduced motion does not change speed.
- **Scooter.** No touch boost in v1: the boost stays on Shift (`walk.js:734`), so a touch rider tops out at `RIDE_MAX` (8.5 m/s).
- **Place chip and place sheet.** When `near` is set (as today), the place button becomes a chip "ⓘ <name>" in `bc`. A tap opens the `place` sheet. `walk.js` renders it from a new option `placeInfo(i) → { name, short, image, fallback } | null`. `main.js` builds it from `landmarks[i]` (1.3): `name`; `short` as the one line; `image` as `assetUrl(image)` or null; `fallback` = `textFallback`. Fallbacks: no image, no photo; no `short`, or `fallback` true, no line. The sheet always shows the name and the button "Show on the map", which calls today's `stop()` + `onPlace(i)` (owner decision 2). The open sheet keeps the place it opened for while the walker moves; the chip follows `near`. Without `placeInfo` (flag off), the chip is today's button.
- **Hint.** Under the flag the hint for the primary pointer (the keys hint, or the new touch hint that names the run, 3.15) shows once, as one `bc` toast of 8 s at the first walk per device. `hintSeen` in `braga-hud-v1` records it. The flag off keeps today's hints.
- **Report.** Under the flag `walk.js` does not build `.walk-report`. When `onReport` is set, it adds the Report menu item in phase 1. The report stays a native `<dialog>` (`report.js`), outside `hud.open`, so today's key handling holds while it is open.

### 3.6 Sheets, toasts and the banner

- **One sheet.** `hud.open(id, el, { height, title, onClose, focus })` first ends a live banner (see Banner) and closes the open sheet (its `onClose` runs). `open` moves `el` into the sheet and leaves a comment node in its place. `close(id)` moves `el` back, clears `openId`, then calls `onClose` once. `close` of a sheet that is not open does nothing. So each owner's hide path calls `hud.close(id)`, and the `onClose` that runs that hide path does not recurse. The sheet container is a `<section role="dialog" aria-modal="false" aria-labelledby>` (its header title) in `#hud-sheets`, never a `<dialog>`, so the key dispatchers (`main.js:1606`, `street-missions.js:373`) keep working. `#hud-sheets` is `pointer-events: none`; only the open sheet takes pointer events. `open` removes `role` and `aria-modal` from `el` and from every `[role=dialog]` inside it, and `close` puts them back. This covers `.sm-dialog`, the coder panel (`balcony-coder.js:920-921`), the social panels (`social.js:282, 297`) and the game help card inside `.game-help` (`game-hud.js:73`). Assertion 3 checks that no `[role=dialog]` sits inside another.

  | Sheet id | Owner | `el` | Height (phone-p) | Opens in | `title` (header) | `onClose` (the owner's hide path, which also calls `hud.close`) |
  |---|---|---|---|---|---|---|
  | `mission` | missions | `.sm-dialog` | `peek` | walk | the speaker's name | `talking = null; dialog.hidden = true` (today's `hush` state) |
  | `chat`, `people` | social | the chat panel, the People panel | `full`, `peek` | walk | 'Чат', 'Люди рядом' | `closePanel()` (`social.js:499`) |
  | `place` | walk | the place body | `peek` | walk | the place name | hides the place body |
  | `coder` | coder | the coder panel | `full` | walk | the `#bc-title` text | `hide()` (`balcony-coder.js:987`): polling stops, `bc-open` goes |
  | `learn` | learn (when learn exists) | `.learn-panel` | `peek` | walk | learn's panel title | learn's panel hide |
  | `game-help` | game HUD | `.game-help` | `peek` | game | 'Как играть' | `hideHelp()` (`game-hud.js:316-319`), so `helpOpen` is false |
  | `game-finale` | game HUD | `.game-finale` | `full` | game | 'Панно собрано!' | `hideFinale()` (`game-hud.js:376-379`) |
  | `game-clue` | game HUD | `.game-clue-sheet`, a new `<div>` built by `createGameHud` with the clue label and a copy of the clue text, updated in `setClue` | `peek` | game | 'Подсказка' | hides `.game-clue-sheet` |

  The sheet header shows `title`, and `aria-labelledby` points to it. Under `#hud-sheets`, `hud.css` hides the owner's own header title and header close: `.social-panel-head`, `#bc-title` and `.bc-close`, `.game-help-title`. Closing actions at the end of the content stay ("Понятно", the mission dialogue's Close action). Part B adds its own sheets with the same rules.
- **Shape.** Every sheet has a header with the 48 px Close button and a body that scrolls (`overflow-y: auto`); there are two heights only. phone-p: a bottom sheet. `peek` is `min(30dvh, 220px)` tall and sits **above** the bottom control row (its bottom edge 8 px above the top of `br`, y 662 at 390×844, so it spans y 442–662); `bc` and `rc` hide while it is open, and the stick and the context button stay. `full` is 85 dvh, covers the control row, and hides the stick, `br`, `tc`, `bc` and `rc`; `tl` and `tr` stay above it. The stick is released, so the walker stops, and no view inset applies (the walker may sit under the sheet). The drag handle snaps between the two heights. phone-l, tablet, desktop: a right panel, full height inside the insets: 288 px wide on phone-l (inside the 45 % limit of assertion 5; `.sm-face` shows 64 px wide there), `min(340px, 40vw)` on tablet and desktop. The panel never covers a slot: while it is open, the grid's right padding grows by the panel width, so `tr`, `rc` and `br` move left of it (tablet, desktop) and `tc` and `bc` shrink. In phone-l there is no room for that, so `tr`, `rc` and `br` hide while a panel is open, and `tc` and `bc` shrink to end 12 px left of it (panel x 497–785, `tc` and `bc` x 195–485 at 844×390); the panel header holds Close, and the stick stays. A rider closes the panel to reach Off.
- **The walker stays visible** (phone-p `peek` and side panels). `hud` computes the covered edge of the open sheet (`{ right, bottom }` in CSS px; `{ 0, 0 }` at `full`) and calls the `onInset` listeners. `main.js` wires `hud.onInset((r) => walk?.setViewInset(r))`. `walk.setViewInset` does nothing while `!walk.active`, because the game shares the camera (`main.js:1262-1264`); otherwise it calls `camera.setViewOffset(W, H, r.right / 2, r.bottom / 2, W, H)` with `W`, `H` the canvas CSS size, eases the offset over 200 ms (instant under reduced motion), reapplies it on `resize`, and calls `camera.clearViewOffset()` at walk end. The offset is in CSS px, so a DPR change from the governor does not affect it. The inset updates on snap, not during a drag. No new draw call. Phase 1 makes the culling proxies copy `camera.view` with the matrices (today they do not: `walls.js:176-182`, `schools.js:320-326`) and makes the postcard capture clear the offset while it renders (`share.js:324-333`).
- **Keyboard and the visual viewport.** When a text field inside a sheet has focus (chat), the sheet's max height is `calc(var(--vvh, 100dvh) - var(--sa-t) - 8px)`. `hud.js` writes `--vvh` from `visualViewport.height` under the flag. `installSocial` with `hud` stops writing `--vvh` (`social.js:456-469`). It keeps its `.is-short` and `.is-tiny` thresholds, but takes `sheet` from the open sheet body's `clientHeight` instead of `min(0.6 × innerHeight, vvh − 186)`. It reads it in its visual-viewport `resize` handler, in a `hud.onInset` listener and right after its own `hud.open` (never in the frame loop). With no social sheet open, both classes are off.
- **One toast line.** `hud.say(text, { ms = 2600, priority = 0 })` writes to `bc` and to `#hud-live` (`aria-live="polite"`). One `setTimeout` runs to the `until` of the current toast and then calls the queue's `tick`. While `bc` hides (a phone-p sheet), toasts still go to `#hud-live` and run through the queue; a toast still due shows when `bc` returns. A higher priority replaces a lower one at once; the replaced toast is dropped. At most 3 wait. When a fourth arrives, the queue drops the waiting toast with the lowest priority, the oldest first; a new toast lower than all three waiting ones is dropped itself. `ui.toast` and the social toasts go through it in walk mode. In game mode `ui.toast` keeps the map toast (accepted: the game calls it rarely).
- **Status line.** `hud.status(key, value | null)` holds one persistent line (ride speed, game flight or scan); `bc` shows it whenever no toast shows. `hud.status(key, value, { first: true })` keeps the line above toasts of priority below 3 (the climbing routes use it for the strength). `value` is text (set with `textContent`) or a node, mounted like a sheet body (moved, a comment node left in its place, moved back on clear). The newest key wins; `null` clears that key, and the newest remaining key shows.
- **Banner.** `hud.banner(big, small, { s = 2.2, kind = '' })` shows when no sheet is open. While a sheet is open it calls `say(text, { priority: 1 })` instead, with `text` = `big · small` (or `big` when `small` is empty). When `hud.open` runs while a banner shows, the banner ends at once and the same `text` goes to `say`, so the "+N points" of a pass always reach the toast. So a banner never shows with a sheet, in either order (a mission pass shows the banner, then opens the dialogue, `street-missions.js:338-340`). Banners do not queue: a new one replaces the one on screen. It sits below `tc` and above `bc`, never over a button or a sheet (assertion 7). `kind` sets the colour (`ok`, `fail`, as `street-missions.js:347-349`). Mission pass and fail banners get 2.2 s instead of today's 3.5 s and 3 s (the start banner is already 2.2 s, `street-missions.js:327`): an intended change, because the banner now sits in the play area of a small screen. The "next stop" banner keeps its 1.4 s. No scale animation under reduced motion.

### 3.7 The objective (`tc`)

Modules call `hud.objective.set({ id, kind, text, el, order, onTap })` and `hud.objective.clear(id)`, with the re-assert rule of 3.5. `el` mounts the owner's node into `tc` (moved like a sheet body); else `text` goes in with `textContent`. `tc` shows one objective, picked by `pickObjective(items, mode)` (4.1): only the kinds of the current mode, then kind order, then `order` ascending.

1. `mission` (walk): a running street mission. `el` is `.sm-bar` (title, goal, arrow and distance, clock; hurry adds "!"). `onTap` is null. On phone-l `tc` is one line: arrow, distance and clock first, the goal takes the rest with an ellipsis, the title hides.
2. `game` (game): `.game-mission`. `onTap` opens `game-clue` on phones; null elsewhere.

Part B adds kinds after `game`. With `onTap` null, `tc` is a plain region, not a button, so assertion 1 does not apply to it. With `onTap` set, `tc` is a button and a target.

### 3.8 Safe areas

- Phase 1 adds `viewport-fit=cover` at run time when the HUD is on (`meta.content += ', viewport-fit=cover'` inside `start()`, right after `HUD2` is computed, before the first paint of the HUD; the one relayout it causes is accepted, 7 row J). The attribution and the map place card get no safe-area padding in phase 1. In the same phase, `html[data-hud]` rules give the map header `padding-top: var(--sa-t)` and the list sheet `padding-bottom: var(--sa-b)`, so the map is right under the flag from phase 1 on. Phase 4 moves the meta into `index.html:5` for the app page and removes the run-time append from `main.js`, so the value is not doubled. The static `/p/*` and `/route/*` pages (`scripts/route-pages.mjs:82`) and `public/404.html:5` keep their own viewport meta.
- The test overrides the variables on `:root` with iPhone values (portrait top 59, bottom 34; landscape left and right 59, bottom 21), because Playwright cannot emulate a notch.

### 3.9 Reduced motion and accessibility

- With `prefers-reduced-motion: reduce` (`main.js:53`): no banner scale or slide, no sheet slide (instant), no view-offset ease, no screen shake (none exists; none is added).
- Targets 44×44 px or more on touch (WCAG 2.2 SC 2.5.5, level AAA; SC 2.5.8, AA, asks 24 px).
- Text: 14 px or more in sheets, 12 px or more for labels and units. Contrast 4.5:1 or more on `--glass-strong`.
- Every icon button has an accessible name from `t()`.
- `#hud-live` repeats prompts, objective changes and banner text once.
- No meaning by colour alone: the mission distance keeps the arrow and the number; the hurry state adds "!" to the clock.
- **Keys.** `hud.js` adds one `window` keydown listener in the capture phase. Order of handling:
  1. `hud` (capture): every branch skips any `dialog[open]` (the report). Escape closes the menu if it is open; else, with a sheet open, it calls `close` on the sheet. In both of these branches it then calls `preventDefault()` and `stopPropagation()`, so the coder panel's own Escape and social's Escape never run under the flag (the sheet's `onClose` runs their hide paths). A key that matches the `kbd` of an action fires it (walk active, no text field focused, 3.5), then `preventDefault()`.
  2. social (bubble, added before the dispatcher): it skips `defaultPrevented`. Enter opens the chat sheet unless a button or link has focus; M toggles the mic. Unchanged under the flag.
  3. the page dispatcher (`main.js:1604`, bubble): it skips `defaultPrevented`. W A S D, arrows and Shift reach `walk.onKey` with a sheet open, so the walker can move at `peek` (intended).
  4. missions: under the flag they add no key listener (Escape while talking reaches the `hud` handler first, step 1).

  The coder panel's Tab trap stays, and so does its `stopPropagation()` on every key (`balcony-coder.js:958`): while focus is in the coder panel, W A S D type text and the walker does not move (intended). The trap cycles only the panel's own buttons and input, so Tab does not reach the sheet's Close button; Escape and a tap still close it (accepted). Learn and the coder have no key listener of their own for L, T and Escape under the flag (3.5).
- **Focus.** `focus` is `true`, `false` or an element; the default is `true` in walk mode and `false` in game and map mode. `true` focuses the first focusable element inside `el`, not the header Close (so the mission dialogue focuses its first action, as `say()` does today, and social passes its input). An element focuses that element. On close, focus returns to the opener when `document.activeElement` is still inside the closed sheet or on `body` after `onClose` (so the coder's own focus restore wins). With `focus: false` the fly keys keep W A S D, Q and E while focus stays outside the sheet: they ignore keys and reset held keys only inside `[role="dialog"]` (`fly.js:35, 130, 161-162`), so the drone flies with `game-clue` open until the player focuses a sheet control. Escape with no sheet and no menu open still ends the walk.

### 3.10 Map mode (F5, F6)

Under `html[data-hud]` with a coarse pointer: `.hbtn` and `.mode-btn` min-height `var(--tap)`; `.hbtn-label` 12 px; the time drop-down min-width and min-height 44 px; `.chip` min-height 44 px; `.place` (list row) min-height 44 px; `.place-tag` 12 px; `.side-switch [role='tab']` min-height 44 px; the place-card buttons 44 px and the card close 44×44 px; the list sheet peek 30 dvh on phones; the loading pill moves into the header row. In phone-l the place card is a right panel `min(340px, 40vw)` wide, so the tabs stay on screen. Phase 0's report lists every map element under 44 px or 12 px by selector; phase 3 fixes every listed one and no other.

### 3.11 Performance limits

- The HUD is DOM. Text updates run at most 10 times a second; movement uses `transform` only; no layout read inside the frame loop.
- No `backdrop-filter` in `#hud` or `#hud-sheets` on `phone-p`, `phone-l` and `tablet` (`style.css` uses it 24 times; `.glass` blurs 16 px, `style.css:55`): HUD surfaces use `--glass-strong`.
- The walk budget holds: `node scripts/check-walk.mjs --budget only` passes with and without `--query "hud=2"` on both profiles. The HUD adds no draw call, so the absolute limits are the gate. No limit in `perf/budgets.json` is raised.

### 3.12 Visual tokens

`hud.css` defines the HUD tokens once and reuses `src/style.css` `:root` colours: surface `--glass-strong`, text `--text`, accent `--gold`, font `--sans` (Roboto Flex, loaded). Missions, coder prompt, social and learn pieces take these tokens when mounted in a slot. The game keeps its cobalt palette inside its own pieces, on the same slots and sizes. One z-order: `#hud` z 30, `#hud-sheets` z 40, banner z 45; the HUD menu popover and the report `<dialog>` sit in the top layer, above all.

### 3.13 Forks

- `hud.js`, `hud-core.js` and `hud.css` are engine files. `scripts/sync-engine.sh` copies them to the forks, and this repo builds Guimarães too (1.3). The default reads the city config, `CITY.hud_default === true`, inside `start()` (4.4). Phase 4 sets `"hud_default": true` in `cities/braga.json` only; `cities/` is not synced, so every other city gets the HUD only with `?hud=2`. G1 for another city is a separate decision.
- The key `braga-hud-v1` keeps the `braga-` prefix in every fork, like `braga-street-missions-v1` today.

### 3.14 Save: `braga-hud-v1`

`{ v: 1, hand: 'right' | 'left', hintSeen: boolean }`. Read by `readHudSave(raw)` (4.1): bad JSON or a wrong `v` gives the defaults (`right`, `false`). Blocked storage: memory for the page. Nothing leaves the device.

### 3.15 Strings (`src/locales/ui.js`)

New rows, Russian key → pt-PT, en (the format of `ui.js`); the phase that first shows a row adds it. Action labels stay within 8 characters in every language. A native pt-PT check of these rows is part of the owner phone test (M9).

| Russian key | pt-PT | en | Where |
|---|---|---|---|
| Говорить | Falar | Talk | `mission-talk`, `coder-chat` label |
| Сойти | Descer | Off | `mission-off` label |
| Сесть | Montar | Ride | `mission-ride` label |
| Смотреть | Ver | Look | `learn-look` label |
| Другие действия | Mais ações | More actions | "⋯" `aria-label` |
| Для левши | Modo canhoto | Left-handed | menu item |
| Звук | Som | Sound | game menu item (Mute) |
| Стик — идти, за кольцо — бегом, проведите по экрану — смотреть | Joystick para andar, arraste para lá do anel para correr, deslize para olhar | Stick to walk, drag past the ring to run, swipe to look | touch hint (3.5) |

Reused keys (line in `ui.js`): 'Исправить карту' (:281, Report item), 'Управление' (:69, Help item), 'От первого лица' (:16, secondary button), 'Показать на карте' (:223, place sheet button), 'Закрыть' (:123, sheet Close), 'Как играть', 'Панно собрано!', 'Подсказка' (:68, :44, :37, game sheet titles), 'вверх / вниз' (:72, lift help row), and 'Облёт цели', 'Весь город', 'Эхо' (:54, :57, :59, game titles without the letter). The context button's `aria-label` is `label: name` and needs no key.

## 4. Interfaces

Signatures are JSDoc-style text. `→` means "returns".

### 4.1 `src/hud-core.js` (pure, no DOM; phase 1)

```text
export const LAYOUTS = ['phone-p', 'phone-l', 'tablet', 'desktop']
export function layoutFor({ coarse, anyCoarse, portrait, w, h }) → LAYOUTS[i]        // table of 3.1
export function createToastQueue({ cap = 3 } = {}) → {
  push({ text, ms, priority }, nowMs) → 'shown' | 'queued' | 'dropped',
  current() → { text, ms, priority, until } | null,
  tick(nowMs) → current() after expiry,
  clear(),
}                                                   // drop rule of 3.6; hud.js drives tick with one setTimeout
export function pickAction(actions, openId = null) → action | null
//  priority desc, dist asc, seq desc; openId === 'mission' keeps only ids that start with 'mission-'
export function pickObjective(items, mode) → item | null // kinds of mode only (3.7), kind order, then order asc
export function readHudSave(raw) → { v: 1, hand: 'right' | 'left', hintSeen: boolean }
export function sheetInset(layout, height, { top, left, vw, vh }) → { right, bottom }  // CSS px
//  top, left: the open sheet's getBoundingClientRect(); vw, vh: the viewport. phone-p peek → { 0, vh − top };
//  side panel → { vw − left, 0 }; phone-p full or no sheet → { 0, 0 }
```

### 4.2 `src/hud.js` (phase 1)

Phase 1 builds all of this API, sheets and menu included (the `place` sheet and the Report item need them). Later phases add only CSS for the pieces they mount.

```text
// created by main.js inside start() when HUD2 is true (4.4); null otherwise
export function createHud({ reducedMotion, storage = localStorage, root = document.body }) → {
  layout,                                    // current class
  onLayout(cb) → off,
  slot(name) → HTMLElement,                  // 'tl' 'tr' 'tc' 'rc' 'bl' 'br' 'bc'; 'banner' gives the fixed banner layer
  menu: { add({ id, label, icon, modes, checked = null, onPress }) → remove, close() },  // popover of 3.2
  open(id, el, { height = 'peek' | 'full', title, onClose, focus = mode === 'walk' }), close(id), openId,  // 3.6, 3.9
  onInset(cb) → off,                         // cb({ right, bottom }) on open, snap, close, layout change
  say(text, { ms = 2600, priority = 0 } = {}),
  status(key, text | Node | null),           // a Node mounts like a sheet body (3.6)
  banner(big, small, { s = 2.2, kind = '' } = {}),
  action: { set({ id, label, name = '', kbd, priority, dist = 0, onPress }), clear(id) },   // icon by id (3.5)
  objective: { set({ id, kind: 'mission' | 'game', text = '', el = null, order = 0, onTap = null }), clear(id) },
  setMode(mode),                             // 'map' | 'walk' | 'game'; closes and clears as in 3.3
  hand,                                      // 'right' | 'left'
  state,                                     // tests: { layout, mode, openId, height, menuOpen, action, objective, toast, status }
  dispose(),
}
```

All text goes in with `textContent`; no HUD code uses `innerHTML` with module text.

### 4.3 Modules that take `hud` (phases 1–3)

Each takes an optional `hud`. Without it, it behaves as today.

```text
// src/walk.js (phase 1): new options and methods
createWalk({ ..., hud = null, placeInfo = null })  // placeInfo(i) → { name, short, image, fallback } | null (3.5)
walk.setViewInset({ right = 0, bottom = 0 })       // 3.6; no-op while !walk.active
walk.screenPoint() → { x, y } | null               // the figure's chest in CSS px (tests)
walk.state                                         // getter (walk.js:854); adds speedM, runZone
//  speedM = Math.hypot(vel.x, vel.z) * METRES_PER_UNIT (m/s); runZone = stick.r > 1
//  with hud: the run ramp of 3.5; slot nodes carry data-hud-mode="walk" (3.3)
//  with hud and onReport: hud.menu.add({ id: 'report', modes: ['walk'], ... }); no .walk-report node

// src/street-missions.js (phase 2)
createStreetMissions({ scene, walk, project, heightAt, heading, onEvent, hud = null })
//  at creation, before any move: cache every inner node (.sm-face, .sm-name, .sm-role, .sm-text, .sm-actions,
//    .sm-title, .sm-goal, .sm-dist, .sm-clock, .sm-banner-big, .sm-banner-small); no root lookup after that
//  with hud, on each 4 Hz tick (0.25 s accumulator in update): actions mission-talk / mission-ride / mission-off
//    by the table of 3.5; status 'ride'; objective { id: 'mission', kind: 'mission', el: bar } while a run exists
//  banner via hud.banner(..., { kind }); no keydown listener at all; .sm-prompt never built; hurry adds "!" to .sm-clock
//  say(): as today, then if hud.openId !== 'mission': hud.open('mission', dialog, { title: name, onClose: () => { talking = null; dialog.hidden = true; } })
//    a pass that auto-opens the dialogue closes an open chat or coder sheet (accepted: the panel node moves back, so a
//    half-typed message stays in its input)
//  hush(): as today, then hud.close('mission')        // close runs onClose once; no recursion (3.6)
//  accept: hush() first, then hud.banner(...), so the start banner shows with no sheet open

// src/social.js (phase 2)
installSocial({ city, scene, camera, getWalk, language, lite, hud = null })
//  with hud: column into slot('rc'); openPanel and openChat call, in this order: hud.open(kind, el, ...), then
//    show(kind), then focus. So a People → Chat switch first runs closePanel() for People (open is still 'people').
//  hud.open('people', el, { title, onClose: closePanel }) and hud.open('chat', el, { height: 'full', title,
//    focus: state.caps.text ? input : the first .social-chip, onClose: closePanel }); closePanel() calls hud.close(open)
//    before show(null)
//  show() does not toggle body.is-social-sheet; social.css scopes its coarse-pointer .social-panel geometry, the
//    :has(.sm-dialog) rule and the is-social-sheet rules (social.css:298-325) to html:not([data-hud])
//  toasts via hud.say; no --vvh write; .is-short and .is-tiny from the sheet body height (3.6)

// src/balcony-coder.js (phase 2): option hud; action coder-chat (kbd T); no own T listener; .bc-prompt never built;
//  panel via hud.open('coder', el, { height: 'full', title, focus: input, onClose: hide }); hide() calls hud.close('coder')

// src/ui.js (phase 2): ui.setToastSink(fn | null). While a sink is set, ui.toast(msg, ms) calls fn(msg, { ms }).
//  main.js sets hud.say as the sink on walk start and clears it on walk end.

// src/game-hud.js (phase 3)
createGameHud({ onExit, onGo, onAction, onFlight, shell = null })   // placement of 3.4
//  slot nodes carry data-hud-mode="game"; phones: .game-go and the lift buttons are appended to slot('br') (3.4)
//  show(): after root.hidden = false, shell.objective.set({ id: 'game', kind: 'game', el: .game-mission,
//    onTap: phones ? open game-clue : null }) and shell.status('game-flight', .game-flight)
//  setClue(): updates .game-clue-sheet too; setScan(ratio): shell.status('game-scan', ratio == null ? null : .game-scan)
//    when it turns on or off; setFlight(): writes its nodes as today (the node is already mounted)
//  showHelp(): shell.open('game-help', helpEl, { title, onClose: () => api.hideHelp() }); both hideHelp functions
//    (local :228, method :316) call shell.close('game-help')
//  finale(): shell.open('game-finale', finale, { height: 'full', title, onClose: () => api.hideFinale() }); the local
//    hide (:368, run by the 7 s timer and the click) calls shell.close('game-finale') after its 500 ms fade
// src/game.js (phase 3): createGame({ ..., shell = null }); passes shell to createGameHud (game.js:72)
```

### 4.4 `main.js` wiring (phases 1–4)

```text
const params = new URLSearchParams(location.search)          // module top: needs no city
// inside start(), which runs after loadCity() resolved (main.js:2391-2398), before installSocial (main.js:835):
const HUD_DEFAULT = CITY.hud_default === true                // cities/<id>.json; phase 4 sets it for braga only (3.13)
const HUD2 = params.get('hud') === '2' || (HUD_DEFAULT && params.get('hud') !== '1')
const hud = HUD2 ? createHud({ reducedMotion }) : null; debug.hud = hud
// phase 1: viewport-fit right after HUD2 (3.8); walk gets hud and placeInfo; hud.onInset((r) => walk?.setViewInset(r))
//          placeInfo = (i) => { const l = landmarks[i]; return l ? { name: l.name, short: l.short || '',
//                       image: l.image ? assetUrl(l.image) : null, fallback: !!l.textFallback } : null; }
// phase 1: walk onEnter (main.js:1396): hud?.setMode('walk');
//          emit('walk_start', { city: CITY.id, type: hud?.layout ?? 'legacy', lang: language })
// phase 1: walk onExit (main.js:1410) and game onExit (main.js:1281): hud?.setMode('map')
// phase 2: missions, social, coder get hud
// phase 3: createGame({ ..., shell: hud }) (main.js:1262); game onEnter (main.js:1280): hud?.setMode('game')
// phase 4: "hud_default": true in cities/braga.json; viewport-fit in index.html; the run-time append removed
```

## 5. Files changed

| File | Kind | Phase | Change |
|---|---|---|---|
| `scripts/check-hud.mjs` | new | 0–4 | Playwright check (6.3). Report mode in phase 0, gate mode from phase 1. Like `check-walk.mjs`, it needs a running page, so `verify.mjs` does not run it; each phase records its output in `claude-progress.md` |
| `docs/evidence/play-mobile-v1/` | new | 0 | the fault JSON and the screenshots of 1.2, from `/tmp/play-spec/` |
| `docs/plan-next-program-2026-11-27.md` | edit | 0 | row 6 points to this spec; new row 12 "Festas" (Part B, `play-mobile-v2.md`) |
| `feature_list.json`, `claude-progress.md` | edit | every | feature entries (6.5), evidence |
| `src/hud-core.js` | new | 1 | 4.1 |
| `src/hud.js`, `src/hud.css` | new | 1 (CSS also 2, 3) | 4.2; slots, menu, sheet layer, toast, status, banner, actions, objective, keys, `braga-hud-v1` |
| `scripts/hud-core.test.mjs` | new | 1 | 6.3 unit tests |
| `src/main.js` | edit | 1, 2, 3, 4 | 4.4 |
| `cities/braga.json`, `cities/README.md` | edit | 4 | `"hud_default": true` (Braga only); the key documented, default off |
| `src/walk.js` | edit | 1 | slot mount path; `stick.r` and the run ramp (under `hud` only); place chip and `place` sheet; `setViewInset`; `screenPoint`; `speedM`, `runZone` in the `state` getter; hint rule; Report menu item |
| `src/walls.js`, `src/schools.js`, `src/share.js` | edit | 1 | proxies copy `camera.view`; the capture clears the view offset (3.6) |
| `src/style.css` | edit | 1, 3 | header and list-sheet safe-area padding under `html[data-hud]` (1); F5, F6 rules of 3.10 (3) |
| `src/street-missions.js`, `src/street-missions.css` | edit | 2 | 4.3; font token instead of IBM Plex Sans (owner decision 10) |
| `src/social.js`, `src/social.css` | edit | 2 | 4.3 |
| `src/balcony-coder.js`, `src/balcony-coder.css` | edit | 2 | 4.3 |
| `src/ui.js` | edit | 2 | `setToastSink` |
| `src/learn.js` | edit | 2 or when learn merges, whichever is later | chip, panel, book button, pill under `hud` (3.2, 3.5, 3.6) |
| `src/game.js`, `src/game-hud.js` | edit | 3 | 3.4, 4.3 |
| `src/report.js` | none | — | stays a native `<dialog>`; only the walk button moves into the menu (walk.js) |
| `package.json` | edit | 0 | `"check:hud": "node scripts/check-hud.mjs"`. `npm test` already globs `scripts/*.test.mjs` |
| `src/events.js` | edit | 1 | header comment: `walk_start` and its `type` |
| `src/locales/ui.js` | edit | 1–3 | the new rows of 3.15, each phase its own |
| `src/EGM.md` | edit | 1 | side-effect registry: `braga-hud-v1`, `window.__braga.hud`, flags `hud=2`, `hud=1` |
| `index.html` | edit | 4 | `viewport-fit=cover` in the app page's meta (`index.html:5`) |
| `AGENTS.md` | none | — | no new command needs a line there |

## 6. Rollout, analytics, tests, phases

### 6.1 Flags and gates

| Gate | HUD |
|---|---|
| G0 | `?hud=2` on any host; off = today's HUD |
| G1 | `"hud_default": true` in `cities/braga.json` when `check-hud`, the budget and the all-flags run pass and the owner played on a phone; `?hud=1` keeps the old HUD for one release |
| G2 | delete the old fixed offsets and `?hud=1` |

**State on 2026-12-01 (hud-one-v1 complete, braga-066).** The automated half of G1 is met: `check-hud` gate mode, the walk `-all` rows at zero faults, the budgets. One item remains before `"hud_default": true` goes into `cities/braga.json`: the owner plays Braga on a phone with `?hud=2` and signs off. Nobody has set `hud_default`; a default visitor still gets the legacy HUD. After the sign-off, one commit sets the key (phase 4 of this spec) and `?hud=1` keeps the old HUD for one release.

### 6.2 Analytics event (`src/events.js`)

`walk_start`, emitted in the walk `onEnter` (4.4), with `type` = the layout class, or `'legacy'` without the HUD, and `lang`. It is telemetry, so it fits B7. The seven keys stay; the `events.js` header documents `type` on `walk_start` (today `type` is the quest task type, `events.js:22-23`). The layout class adds a 2-bit device signal; it is coarse and needed to measure the HUD. Nothing is counted until the owner turns on Web Analytics (roadmap decision 3).

### 6.3 Tests and exact checks

- **Unit (`npm test`, so `npm run verify`):** `scripts/hud-core.test.mjs`: `layoutFor` for each row of 3.1, including a fine pointer at 500 px wide (`desktop`) and a landscape phone 520 px tall (`tablet`); the toast queue order, the drop rule, and a replaced toast that is dropped; `pickAction` ties (priority, then dist, then newest; same-id `set` keeps its place) and `openId: 'mission'` (only `mission-*` ids); `pickObjective` order and its mode filter; `readHudSave` with bad JSON; toast `tick` drops an expired toast and shows the next; `sheetInset` for phone-p `peek` (bottom 402 at 390×844), phone-p `full` (`{0,0}`), a phone-l panel (right 347: 288 px plus the 59 px inset) and no sheet.
- **Browser: `node scripts/check-hud.mjs --base <url> [--report] [--states a,b,…]`.** Exit 77 without `PLAYWRIGHT_CORE` (pattern of `check-walk.mjs`). `--report` (phase 0): runs every state, prints one table row per state and size (targets under 44 px, overlaps, text under 12 px, off-screen targets, coverage), writes `docs/evidence/play-mobile-v1/baseline.json`, exits 0. Gate mode (default from phase 1): runs the states named by `--states` (each phase lists its own in 6.4) with `?hud=2`, exits 1 on any failed assertion. Sizes 390×844, 844×390 (touch, DPR 2), 820×1180 (touch), 1440×900; languages en, pt, ru; insets overridden as in 3.8; `timezoneId: 'Europe/Lisbon'`. States: `map`, `map-place` (the F6 card), `walk`, `walk-menu` (menu open), `walk-place` (the `place` sheet), `talk`, `mission` (banner up), `mission-pass` (banner, then the dialogue sheet), `ride`, `game`, `chat` (with `npm run social:dev`), `learn` (`&learn=1`, only when learn exists; skipped with a note otherwise). Each walk state with a sheet (`walk-place`, `talk`, `mission-pass`, `chat`) runs with no sheet and with its sheet open: on phone-p at `peek` and at `full`, at other sizes as a side panel. Before the owner module of a piece exists, the script injects an objective, a toast or a banner through `__braga.hud` (`objective.set`, `say`, `banner`).
- **check-hud assertions:**
  1. touch: every visible interactive target in `#hud`, `#hud-sheets`, the HUD menu and map mode is 44×44 px or more (the attribution links are exempt, section 11);
  2. no two targets overlap by more than 4×4 px, sheet and menu states included (the attribution links are exempt);
  3. no visible text under 12 px; sheet body text 14 px or more; no `[role=dialog]` inside another;
  4. every target lies inside the viewport minus the insets (a target in a scrolling sheet body is scrolled into view first);
  5. coverage, walk with no sheet, with an objective and a toast shown. "Opaque" means every box of a visible `#hud` element whose computed background alpha is 0.5 or more, plus the stick box (counted whole, as the worst case); the menu and the banner are transient and not counted. Limits, social off / social on: phone-p 21 % / 24 %; phone-l 20 % / 23 %; tablet 10 % / 10 %; desktop 5 % / 5 %. These are the box sums of 3.2 with a full-width `bc` (phone-p 20.4 / 22.7 %, phone-l 19.5 / 21.8 %, tablet 8.7 / 9.5 %, desktop 4.4 / 4.8 %), rounded up (today 14 / 14 / 5 / 3 %; coverage rises by design). With a sheet open: phone-p `peek` at most 45 % (box sum 41.6 %); a phone-l side panel at most 45 % (box sum 44.5 %: panel 288 × 369, `tl`, the stick, `tc` and `bc` at 290 × 40);
  6. `walk.screenPoint()` is not under an opaque panel and not under the stick in `walk`, `mission`, `talk` and `walk-place`, with no sheet, at `peek` and with a side panel; a phone-p sheet at `full` is exempt (the walker stops, 3.6) (F1, F2); in `game` with `game-help` open, `camera.view` is null or not enabled;
  7. the banner rectangle does not meet `tc`, `tr`, `rc`, `br`, `bl`, `bc` or the open sheet; in `mission-pass` the banner has ended when the sheet opens, and the toast holds its text and the "+N" points;
  8. touch: no visible text in `#hud` matches `/\b[A-Z] · /` and no `kbd` is visible, in walk and game (F3, F4); after a drag held for 1.5 s from a start point and heading where `walk.free` holds for 7 m ahead (1.5 s × 4.2 m/s = 6.3 m; a wall hit halves the velocity, `walk.js:806`), `walk.state.speedM` is 0.7 ± 0.1 at half the ring radius, 1.4 ± 0.1 at the ring, and ≥ 0.8 × 4.2 at 1.5 radii. The test reads the speed, not the distance, so a headless run below 30 fps (where `main.js:2010` caps `dt`) still passes: even at 10 fps the velocity ease reaches 99 % of its target in 1.5 s;
  9. walk and game with no sheet: no opaque HUD element in the centre third (2.3); the banner is exempt (transient, 2.2 s);
  10. the place chip opens the `place` sheet and `walk.active` stays true (F7); "Show on the map" ends the walk and opens the map card;
  11. keys: with the `mission` sheet open, Escape closes it and `walk.active` stays true; with the menu open, Escape closes the menu and `walk.active` stays true; W moves the walker with a sheet at `peek`, and so does a touch drag on the stick with People open at `peek`; Enter on a focused sheet button presses it and does not open the chat; one L or T press opens its target once; with the `mission` sheet open, L does nothing; after close, Escape ends the walk; with a sheet and the report open, Escape closes the report and the sheet stays; in game mode with `game-clue` open and focus outside it, W moves the drone;
  12. lifecycle: under the flag `is-social-sheet` is never set; a People → Chat switch leaves the chat panel visible and focused; Escape on `coder` leaves no `bc-open` class; Escape on `game-help`, and a press on "Понятно", give `helpOpen` false and `openId` null; `openId` is null about 7.5 s after the finale; in `talk`, a second `say()` with the sheet open updates the text and logs no page error; a walk exit and re-entry during a running mission shows the mission objective again within 0.5 s; after a second game entry, `hud.state.objective.kind === 'game'`; walk after a game shows no `data-hud-mode="game"` node, and game after a walk no `"walk"` node, nor the Report item.
- **Screenshots:** check-hud saves one per state and size; the builder reads each before reporting.
- **Budget:** `node scripts/check-walk.mjs --budget only` with and without `--query "hud=2"`, both profiles. Before G1, one all-flags run: `--query "hud=2&learn=1&social=1"` (flags that do not exist yet are left out) passes the absolute limits.
- **Flag off:** `node scripts/check-walk.mjs` and `npm run check:social` pass unchanged without the flag.

### 6.4 Phases (one agent and one commit each; `npm run verify` passes after each)

| Phase | Work | check-hud states (gate) | Size | Depends on |
|---|---|---|---|---|
| 0 | `check-hud.mjs --report`; evidence archive; baseline in `claude-progress.md`; roadmap rows | report only | small | braga-056 closed (6.5) |
| 1 | `hud-core.js`, `hud.js`, `hud.css`; walk HUD into slots; menu with Left-handed and Report; context button; ramp run; place chip and sheet; `setViewInset`; viewport-fit and header padding; `walk_start` | `walk` (objective, toast and banner injected), `walk-menu`, `walk-place` | large | 0 |
| 2 | missions, social, coder, learn (if merged) into slots and their sheets; toast sink | + `talk`, `mission`, `mission-pass`, `ride`, `chat`, `learn` | large | 1; rebases on social v1 phase 6 |
| 3 | game HUD into slots (F4); map mode (F5, F6) | + `map`, `map-place`, `game` (all states) | medium | 2 |
| 4 | G1: `"hud_default": true` in `cities/braga.json`; viewport-fit in `index.html`, run-time append removed from `main.js`. Checks: `/play` in Braga without a flag gives a non-null `__braga.hud`; `/play?hud=1` gives null; `/play?city=guimaraes` without `?hud=2` gives null, run on the dev server or a `VITE_CITIES=braga,guimaraes` build (other builds fall back to Braga, `city.js:16-31`), after checking that the Guimarães config loaded | all | small | 3, owner phone test |

Merge order: phases 0–3 do not need roadmap items 4, 5 and 7 (owner decision 1). Phase 2 rebases on social v1 phase 6 (braga-056), because both edit `social.js`.

### 6.5 Features and ids

AGENTS.md:25 asks for one feature at a time. Two features here:

1. **HUD v2** (phases 0–3): the next free id at phase 0 (braga-059 expected). It closes as "passing behind `?hud=2`" after phase 3.
2. **HUD default on** (phase 4): its own small id, when the owner's phone test is recorded.

Festas (Part B) gets its own spec and id after the HUD feature closes. braga-056 (social v1 phase 6) is `in_progress`. It must close (passing, or parked with a note in `claude-progress.md`) before HUD phase 0 starts.

## 7. Alternatives considered

| Row | Decision | Chosen | Rejected, and why |
|---|---|---|---|
| A | HUD architecture | A new shell (`hud.js`) with slots that every mode's pieces mount into | (1) **Extend `game-hud.js`** (roadmap row 6): it exists only in game mode, is built by `game.js:72` when the game starts, and owns none of the walk, mission, social or coder DOM; extending it would load game code in walk mode and make one game file own every mode. (2) **Per-module CSS fixes and a z-index map**: cheapest, but F1, F2 and F7 come from modules that do not know each other; nothing would own "one sheet", "one toast" or the context button, and every new module would bring its own offsets again. |
| B | Layout detection | Four classes from the primary pointer, orientation and size; key letters follow the pointer | (1) **Width media queries only**: a touch tablet at 1180 px would get the desktop layout with no stick. (2) **Container queries**: the HUD fills the viewport, so a container query equals a viewport query and adds nothing. (3) Rev. 2's **narrow-window arm** (a fine pointer under 720 px is `tablet`): it gave a mouse user a stick and no key letters. |
| C | Touch run | A continuous ramp from `SPEED` at the stick ring to `RUN` at 1.5 radii | (1) **A run toggle button**: one more target in the crowded `br` cluster, and a mode the player must remember. (2) **Double-tap the stick to run**: hidden, and conflicts with the stick's first touch. (3) **Auto-run after 2 s at full push**: a delay the player cannot see. (4) Rev. 1's **step at 0.85**: a jolt on every push. (5) Rev. 2's **ramp inside the ring**: 6 px of thumb travel, so every full push ran. |
| D | Panels | One non-modal sheet at a time | (1) **Stacked sheets**: on a 390 px phone two sheets hide the walker and need their own back stack. (2) **Modal `<dialog>`**: blocks the walk keys through the existing `dialog[open]` skips, so the walker could not move at `peek`. |
| E | Action lifecycle | Owners re-assert on each 4 Hz tick (level-triggered); `set` is idempotent | **A `hud.onMode(cb)` signal**: every owner must then also track mode changes, and a missed signal loses a key until the next edge. |
| — | (rows F–H moved to Part B in Rev. 5) | | |
| I | Mission font | Roboto Flex (`--sans`, already loaded) | **Load IBM Plex Sans**: one more font file on `/play` for a font the rest of the HUD does not use (proposed default; owner decision 10 is open). |
| J | `viewport-fit=cover` before G1 | At start under the HUD, with header and list-sheet padding in phase 1 | (1) **Toggle it on walk enter and exit**: a page relayout on iOS at each switch. (2) **Only in `index.html` at G1**: the safe-area rules stay dead in every flagged test until G1. |

## 8. Risks, mitigations and rollback

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Two HUD paths double the CSS for a while | high | low | the `hud` argument keeps the paths apart; G2 deletes the old one; check-hud and the flag-off checks run both until then |
| A layout class is wrong (touch laptop with a fine primary pointer, iPad with a trackpad, foldable, landscape phone over 500 px tall) | medium | medium | the `anyCoarse` stick and the pointer-keyed key letters of 3.1; unit tests for the edge rows; no manual override in v1, noted for the owner test |
| Keys break: a sheet swallows walk keys, or Escape ends the walk instead of closing the sheet or the menu | medium | high | non-modal sheets; one capture-phase handler with the order of 3.9; assertion 11 |
| An owner keeps a stale open state after the HUD closes its sheet | medium | medium | `onClose` per sheet runs the owner's hide path (3.6); assertion 12 |
| Storage blocked (`braga-hud-v1`) | low | low | guarded read and write, memory for the page (3.14) |
| Untrusted text in the DOM | low | high | `textContent` only in the HUD |
| `setViewOffset` jitter during a sheet drag, or disagreement with the LOD and culling | low | low | the inset changes on snap only, with a 200 ms ease; phase 1 makes the culling proxies copy `camera.view` and the postcard clear it (3.6); check-hud logs draw calls with a sheet open (report only) |
| Budget headroom on phones (27 calls) is shared with learn, calendar, social and Part B | medium | medium | the HUD adds no call; the all-flags run before G1; Part B sets its own delta limit |
| Social v1 and phase 2 both edit `social.js` | high | low | phase 2 rebases on braga-056 and reruns `check:social` |
| Many DOM writes on a slow phone | low | medium | text at most 10 Hz, idempotent `set` with no write when unchanged, `transform` only, no layout reads in the frame loop (3.11) |

**Rollback.** Before G1: remove `?hud=2`; nothing else changes, because every module keeps its old path. After G1: `?hud=1` restores the old HUD for one release; `hud_default` is one key in `cities/braga.json`, and a revert of the phase 4 commit restores G0, `index.html` included.

## 9. Testable success measures

| # | Measure | How |
|---|---|---|
| M1 | Every check-hud assertion of 6.3 passes for every state, 4 sizes × 3 languages | `node scripts/check-hud.mjs --base <url>` exit 0, output in `claude-progress.md` |
| M2 | The walker stays visible in every walk state with and without a sheet | assertion 6 |
| M3 | No key letter shows on touch in walk or game | assertion 8 |
| M4 | Touch walk keeps today's speeds inside the ring; touch run reaches at least 0.8 × RUN at 1.5 radii | assertion 8 |
| M5 | Absolute walk budget limits hold with and without the flag | `check-walk --budget only` |
| M8 | Flag off: `check-walk` and `check:social` unchanged | 6.3 |
| M9 | The owner plays the walk, a mission and a ride on a phone, and holds walk speed on the way to Dona Rosa; one pass or fail per item | `claude-progress.md` entry before phase 4 |

Goal to observe after G1, not a gate (only with Web Analytics on): the median walk length on touch does not fall. M6 and M7 belong to Part B.

## 10. Open owner decisions (Part A)

Numbers are kept from Rev. 4. Decisions 5–8, 11, 12 and 14 concern Part B (B.7).

1. **Order.** Build HUD phases 0–3 now, before roadmap items 4, 5 and 7, though the roadmap puts item 6 after 4 and 5? Default: yes.
2. **Place chip.** In walk mode, open a place info sheet and stay in the walk (default), or keep today's "the walk ends, the card opens"?
3. **Hand.** Context button on the right with a "Left-handed" mirror in the HUD menu (default)?
4. **viewport-fit=cover** for the app page at G1 (the map header gets safe-area padding from phase 1)? Default: yes.
9. **Analytics.** The `walk_start` event in `events.js`, and turn on Vercel Web Analytics (roadmap decision 3) to measure the HUD?
10. **Fonts.** Missions move from the unloaded IBM Plex Sans to Roboto Flex (default), or load IBM Plex Sans?
13. **Departure from the roadmap.** A new HUD shell in this spec instead of `specs/hud-v2.md` extending `game-hud.js` (2.3, 7 row A)? Default: yes.
15. **braga-056 first.** Close or park social v1 phase 6 before HUD phase 0 (default), as AGENTS.md asks?
16. **Touch speed.** Walk as today inside the stick ring and run by dragging past it (default, 3.5); the game drone and the scooter get no touch boost in v1? Recorded in Rev. 5.1: the ramp exists only under `?hud=2`, so the flag off keeps today's touch speed.

## 11. Noticed, not touched

- The ODbL attribution links are 11 px tall on every device, and at 844×390 they overlap the list tabs of an open place card (`phone-landscape-place.png`). A larger credit line is a licence-text change, outside this spec.
- At Dona Rosa's table the third-person camera passes through the parasol and the walker overlaps a seated figure (`phone-portrait-talk-prompt.png`).
- `docs/specs/calendar.md` section 5 starts Semana Santa 2027 on 21 March (Palm Sunday); the 2026 programme began on the Saturday before Palm Sunday (Trasladação, 28 March 2026), so 2027 may start on 20 March.
- `docs/specs/calendar.md` blurbs do not mention that the 2026 ice rink is at Campo da Vinha, not Largo do Pópulo; any later card must not place it at the Pópulo.
- `src/share.js:301` asks `document.fonts` for `'IBM Plex Sans'`, which no page loads (`index.html:68`).
- The pt walk hint reads "Manípulo para andar, deslize para olhar"; roadmap item 10's pass over existing pt text should check "manípulo" for a touch stick.
- `src/EGM.md` has no row for `braga-street-missions-v1`.
- `docs/specs/learn-v1.md` cites `src/main.js:1514` and `:1312-1316`; today the dispatcher is at `main.js:1604` and the missions loader at `:1403-1407`.

---

# Part B — outline, to be specified in play-mobile-v2 before build

This part is not a build spec. It records goals, sourced facts and decisions taken in Rev. 1–4 so that `docs/specs/play-mobile-v2.md` starts from them. It has no interfaces. Reviewers check it for wrong facts only. Nothing here may be built from this file.

## B.1 Goals and principles

- **G4.** The player sees all progress in one place (the Caderneta).
- **G5.** The walk teaches true, sourced facts about Braga traditions, and a pt-PT word with its article per find.
- Build on what exists: walk mode, street missions, history routes, the azulejo game, the calendar and learn specs.
- Every reward teaches something true: a word, a place, a date with a source.
- No dark patterns: no streak loss, no countdown to a reward, no notifications, no purchases. Leaderboards came later (`docs/specs/scores-v1.md`).
- Real places, real dates. A seasonal stamp exists only during a dated festival window from `data/calendar.json`.
- Respect: religious events and the religious parts of mixed feasts get reading cards, never tokens, points, bursts or jokes (B.5, respect rules).

## B.2 Decisions taken (carry into v2)

- **Scope.** Three things only: the Caderneta (a stamp book that reads every existing save and writes none, in walk and map mode, with or without festas); Achados (two festive sets of 5 finds at real places, `sao-joao` and `bracara`, and two quiet sets with cards only, `semana-santa` and `romarias`); one Tarefa do dia (daily task) with a weekly day count, no streak.
- **Caderneta sections.** Festas, Tradições, Missões (`braga-street-missions-v1`), Rotas (`braga-quests-<city>` through `migrateProgress`, so v2 and round-1 players see their stamps), Azulejo (`braga-game-<city>`), Palavras, Esta semana. Scores of different modes are never added together. No learn counts in v1. Card and word rows expand in place; no card sheet in map mode.
- **Finds.** At most 12 in the file. Each within 120 m of its landmark anchor, at least 30 m from every other find, at least 60 m from every `religious` landmark and every `avoid` point. `bracara/cidade` lies within 60 m of the walk start (the budget probe point). Finds outside the walk district need no reach check: a walk starts where the map looks (`walk.js:580-587`, `main.js:1531-1535`).
- **Look and budget.** One `InstancedMesh` medallion for all tokens, no per-token icon, no second look for found tokens; one beam from the mission `beam()` (module-private today, `street-missions.js:135`; v2 exports or moves it); the find burst reuses `game-vfx.js`. Limit: +3 draw calls and +5 k triangles as a delta against the same run without festas.
- **Calendar.** Windows come from `listAt(entries, ymd).current` of the calendar spec. A missing `data/calendar.json` counts as a quiet window (fail closed). While a quiet set's window is current, festive tokens hide and `find` daily tasks are skipped. Seasonal daily entries are done once per year.
- **Text.** The learn-v1 line schema `{ pt, en, ru, reviewed }`; pt-PT, AO90; `npm run check:pt`; a native pt-PT reviewer signs the file before festas go public; unreviewed text only under the learn-v1 review gate with a "not reviewed" mark. Speech only with an exact pt-PT voice (`pickVoice`).
- **Store and saves.** Content in a new `data/festas.json` (Braga only; `data/` is not synced to forks). Save `braga-festas-v1` (finds, quiz tries, quiz stamps, seasonal years, words, days, all by Lisbon `yyyymmdd`), with `braga-festas-v1-bad` for a broken save. Nothing leaves the device.
- **No phrase-book link in v1.** Learn knows only `p:` and `g:` keys (`learn-v1.md:151`), and its handle has only `update` and `dispose` (`learn-v1.md:186-188`).
- **Proposed analytics.** `festa_find`, `festa_set_done`, `daily_done`, reusing the seven keys of `events.js`.
- **Dependencies.** Learn v1 and the calendar merged (both have open round-5 findings); the HUD feature closed.
- **Alternatives settled.** Game-loop scope: not items 1–9 of B.4 (too much to source at once), not the Caderneta alone (no reason to walk). Habit form: a weekly day count, not a daily streak (loss aversion). Content store: not inside `data/learn.json` (a learn re-review would block festas) and not inside `data/calendar.json` (finds are not dated; B7 keeps content apart). Quiz UI: a small renderer, not `quest.js` (its renderer is internal to `createQuest`).
- **Cut** in Rev. 3 and 4: touch boosts for the drone and the scooter; per-token icons; outlines for found tokens; "Volta em" labels; card sheets in map mode; the Caderneta's learn counts.

## B.3 Open questions for v2 (round 4 findings deferred)

v2 must answer each of these before build:

- `structural-4-3`, `design_critic-4-5`: a set finished in an earlier year must still offer an action and feedback for its seasonal stamp.
- `implementation_readiness-4-2`: the stamp decision needs the set's `calendar_id`; a repeat find keeps its date.
- `implementation_readiness-4-4`: the beam rule between sets, and whether the 400 m radius applies.
- `implementation_readiness-4-5`: a result and feedback for a wrong quiz answer (as `quest-progress.js:190`).
- `implementation_readiness-4-6` (Part B kinds): text template and tap target for `set`, `visit`, `mission`, `find` and `daily` objectives.
- `implementation_readiness-4-8`: the review gate needs `dev` and `host` and returns a mark; say where the mark renders.
- `design_critic-4-13`: the mission person 24 m from the walk start outranks a nearby pickup; space finds from mission people and scooters, or give pickup its own key.
- `codebase_details-4-4`: the budget probe pins `probe.date` 2026-05-13, so a festas delta never runs on the real date; check-hud needs a fixed clock outside quiet windows.
- `design_critic-4-9`: a +3 call delta sits inside run-to-run noise (walk-budget.md:274); name the statistic or count festas draws directly.
- `structural-4-5`: the `elevador` word has no daily entry, so no player meets it.
- Round 4 Nits on festas: `structural-4-9`, `-4-15`, `-4-17`; `implementation_readiness-4-13`, `-4-14`; `design_critic-4-18`, `-4-19`, `-4-20`; `codebase_details-4-12`, `-4-13`.

## B.4 Later (not v1)

1. **Postais** (photo hunt): frame a landmark from a named spot; the shot goes into the Caderneta as a postcard, kept on the device.
2. **Feira de terça**: a market errand at the weekly fair with the learn-v1 three-reply dialogue.
3. **Rusga**: a rhythm walk along the Cortejo das Rusgas route on São João night.
4. **Braga é Natal**: switch on the Avenida lights; find the Bolo-Rei.
5. **Enterro da Gata**: follow the Cortejo Académico route (neutral text on student customs).
6. **Escadório do Bom Jesus**: count the flights of the stairway (needs roadmap item 5), quiet tone.
7. **Eras walk**: a Roman street layer of Bracara Augusta in the walk district.
8. **Achados a dois**: two walkers in an invite room share a set (social v1 rooms).
9. **Noite Branca**: a night route between the stages.
10. **Phrase-book link**: finds feed the learn-v1 phrase book, and the Caderneta shows learn's counts.

## B.5 Traditions content

### "felizes"

No Braga event named "Felizes" exists (search, 2026-11-29). I read the word as **"festas"** (festivities), the word the rest of the sentence points to ("traditions feira festivals"), and possibly a slip for **"feiras"** (fairs). "Festas Felizes" is also a common pt-PT season greeting ("Happy Holidays"); Braga's Christmas brand is "Braga é Natal". Owner decision 5 confirms.

### Traditions, dates and sources

Status: **V** = read on an official or Wikipedia page (date given); **P** = press or a non-official listing only; **U** = from a search snippet only, or not found on the cited page: to verify. Dates belong in `data/calendar.json` (calendar spec, section 5); this table is the source check, not a second store. A card never states a U fact, and a card fact needs a full URL in the URL list.

Calendar facts (`calendar.md:370-381`, checked 2026-11-29): the 2027 `sao-joao`, `braga-romana`, `noite-branca` and `braga-e-natal` entries are `to-verify` with null dates, so `listAt` never puts them under `current`. Only `braga-e-natal` 2026 (1 Dec 2026 – 10 Jan 2027) and `semana-santa` 2027 have dates ahead of today.

| Tradition (pt-PT) | Date rule; 2026 / 2027 | Places | Signature words | Status, source |
|---|---|---|---|---|
| São João de Braga | Fixed; peak night 23–24 June; 24 June is the municipal holiday. 2026: 17–24 June. 2027: programme not out | Parque da Ponte (Capela de S. João da Ponte), Avenida da Liberdade, Largo de S. João do Souto, Praça da República, Avenida Central, Campo das Hortas | alho-porro, martelinhos, rusgas, Cortejo das Rusgas, concertina, farnel, Dança do Rei David, cascatas sanjoaninas | V (2026-11-29): pt.wikipedia "Festa de São João em Braga" (peak night; martelinhos and alho-porro; rusgas walked from the villages with their farnel, playing concertina and cavaquinho; the Cortejo das Rusgas today; Capela de S. João da Ponte; Avenida da Liberdade; Rei David photo caption). The article carries a "no reliable sources" tag, so the reviewer checks each line. V: saojoaobraga.pt (Concurso de Cascatas Sanjoaninas 2026). P: webraga.pt 2026 programme, diariodominho.pt 24 Jun 2026 (Barraquinhas das Freguesias, Cortejo at Campo das Hortas 23 June 22:00, fireworks 24 June 23:30). U: gigantones e cabeçudos, the custom of tapping heads with the leek, martelinhos that whistle, manjerico, the June 2025 inventory application |
| Semana Santa de Braga | Moveable, ends on Easter Sunday. 2026: 29 Mar–5 Apr (Easter 5 Apr). 2027: Easter 28 Mar, so Ecce Homo Thu 25 Mar, Enterro Fri 26 Mar (computed) | Sé (Enterro do Senhor, Good Friday 21:30), Igreja da Misericórdia (Ecce Homo, Maundy Thursday 21:30, since 1513), Santa Cruz, São Paulo | farricocos, fogaréus, matracas, Procissão do Enterro do Senhor | V: semanasantabraga.com 2026 brochure; pt.wikipedia "Semana Santa de Braga". National intangible heritage inventory since 2022 (P: Observador). **Not UNESCO**; no filed candidacy found |
| Braga Romana – Reviver Bracara Augusta | Late May, set each year. 2026: XXII edition, 20–24 May | Rossio da Sé, Praça do Município, Largo de S. João do Souto (stages: U) | Mercado Romano, Bracara Augusta | V: bragaromana.cm-braga.pt (theme; foundation "final do século I a.C."); P: publico.pt. pt.wikipedia gives 15–13 a.C. in the text and 16 a.C. in the infobox. Use "no final do século I a.C." |
| Bracara Augusta heritage | All year | Termas romanas de Maximinos (Alto da Cividade), Fonte do Ídolo, Museu D. Diogo de Sousa, Avenida Central (former Campo de Sant'Ana) | as termas, a fonte, o miliário, o museu | V (2026-11-29): pt.wikipedia "Termas romanas de Maximinos" (ruins uncovered by excavations in 1977; Monumento Nacional since 1986); pt.wikipedia "Fonte do Ídolo" (inscriptions and figures carved in a granite outcrop, possibly 1st century, Rua do Raio); pt.wikipedia "Museu de Arqueologia Dom Diogo de Sousa" (created 28 March 1918; "melhor colecção de miliários de toda a Europa"; Diogo de Sousa placed milestones in the Campo de Sant'Ana, now Avenida Central) |
| Noite Branca | First weekend of September (pattern). 2026: 4–6 Sep | Praça Municipal, Avenida Central; museums open late | noite, palco, museu | P: bragatv.pt, observador.pt. cm-braga.pt refuses automated reads: official date U |
| Feira semanal | Every Tuesday morning | Forum Braga car park (moved there 29 Sep 2026: U) | a feira, a banca, o preço | V: visitbraga.travel "Feira Semanal de Braga" |
| Praça – Mercado Municipal | Tue–Fri 7–17 h, Sat 7–14 h; closed Sun and Mon | Praça do Comércio | o mercado, a praça | V: praca.cm-braga.pt/horarios |
| Feira do Livro | Not held in 2026; to return to the centre in 2027 | Avenida Central (earlier editions: U) | o livro | P: diariodominho.pt 9 Sep 2026 (URL not recorded) |
| Braga é Natal | 2026: 1 Dec–10 Jan 2027; lights on 1 Dec 17:30 (programme) | Avenida Central (Mercado de Natal, Casa do Pai Natal, roda gigante), Praça da República (árvore), Campo da Vinha (pista de gelo), Praça Municipal (Bolo-Rei gigante, 12 Dec, programme) | o Natal, o Bolo-Rei, as luzes | V: natal.braga.pt (the 2026 programme, read 2026-11-29, before the events) |
| Enterro da Gata | Early May, AAUM. 2026: 4–16 May | Gualtar (Câmara Ardente), railway station → Largo do Paço (Velório, Serenatas), Sameiro (Missa de Finalistas), Rua D. Pedro V and Avenida Central (Cortejo Académico, 13 May), Forum Braga ("Gatódromo") | serenata, cortejo, traje académico | V: pt.wikipedia "Enterro da Gata"; uminho.pt event 67630. The "gata" stands for academic failure. Praxe and traje: U; neutral wording only |
| Romarias: Bom Jesus do Monte | July celebrations; UNESCO World Heritage since 7 Jul 2019 | escadório (Pórtico, Cinco Sentidos, Três Virtudes), basilica (Carlos Amarante, 1784–1811), Elevador (25 Mar 1882, water counterweight, 274 m) | escadório, romaria, elevador | V: pt.wikipedia "Santuário do Bom Jesus do Monte", "Elevador do Bom Jesus"; bomjesus.pt (URL not recorded) |
| Romarias: Sameiro | Peregrinação Arquidiocesana, first Sunday of June (2026: 7 Jun; 2027: 6 Jun, computed); Imaculada Conceição, 8 Dec | Santuário do Sameiro | peregrinação, santuário | V: santuariodosameiro.pt. P: bragatv.pt (URL not recorded). Third Sunday of August: U |
| Gastronomia | All year | — | bacalhau à Braga (à Narcisa), pudim Abade de Priscos, tíbias, frigideiras, papas de sarrabulho, arroz pica no chão, vinho verde | V: pt.wikipedia "Pudim Abade de Priscos"; tastebraga.com. V without a recorded URL: en.wikipedia "Bacalhau à Narcisa", pt.wikipedia "Vinho Verde". P: webraga.pt (doçaria). Frigideiras do Cantinho since 1796: U |

Out of scope: São Bento da Porta Aberta is in Terras de Bouro, not Braga (V: turismo.cm-terrasdebouro.pt). Titles for cards: European Youth Capital 2012 (V), European Best Destination 2021 (V), Capital Portuguesa da Cultura 2025, "Braga 25" (V: braga25.pt).

### URLs read

- https://pt.wikipedia.org/wiki/Festa_de_S%C3%A3o_Jo%C3%A3o_em_Braga (re-read 2026-11-29)
- https://saojoaobraga.pt/ (re-read 2026-11-29)
- https://pt.wikipedia.org/wiki/Semana_Santa_de_Braga
- https://semanasantabraga.com/wp-content/uploads/2026/02/Brochura_SemanaSantaBraga2026_Web.pdf
- https://bragaromana.cm-braga.pt/
- https://pt.wikipedia.org/wiki/Bracara_Augusta
- https://pt.wikipedia.org/wiki/Termas_romanas_de_Maximinos (2026-11-29)
- https://pt.wikipedia.org/wiki/Fonte_do_%C3%8Ddolo (2026-11-29)
- https://pt.wikipedia.org/wiki/Museu_de_Arqueologia_Dom_Diogo_de_Sousa (2026-11-29)
- https://visitbraga.travel/en/highlights/comercio-local/feira-semanal-de-braga/
- https://praca.cm-braga.pt/horarios/
- https://natal.braga.pt/
- https://pt.wikipedia.org/wiki/Enterro_da_Gata
- https://www.uminho.pt/PT/siga-a-uminho/Paginas/Detalhe-do-evento.aspx?Codigo=67630
- https://pt.wikipedia.org/wiki/Santu%C3%A1rio_do_Bom_Jesus_do_Monte
- https://pt.wikipedia.org/wiki/Elevador_do_Bom_Jesus
- https://santuariodosameiro.pt/
- https://pt.wikipedia.org/wiki/Pudim_Abade_de_Priscos
- https://tastebraga.com/en/the-5-dishes-you-really-must-try-in-braga/
- https://braga25.pt/en/b25-welcome/
- Press, hosts only (URLs not recorded; no card uses them): webraga.pt, diariodominho.pt, bragatv.pt, publico.pt, observador.pt, bomjesus.pt.

### How the content feeds the game

| Tradition | v1 | Later (B.4) |
|---|---|---|
| São João | festive set `sao-joao` (popular customs only), its cards (Rei David, cascatas), seasonal stamp, daily tasks in the window | Rusga rhythm walk |
| Braga Romana and Bracara Augusta | festive set `bracara`, seasonal stamp in the Braga Romana window | Eras walk |
| Semana Santa | quiet set `semana-santa` (cards); its window hides festive tokens | — |
| Bom Jesus, Sameiro | quiet set `romarias` (cards); the Elevador word card | Escadório count (quiet) |
| Feira semanal, Mercado | `word` daily tasks (a feira on Tuesdays, o mercado) | Feira de terça errand |
| Braga é Natal | `word` daily tasks in the window (o Bolo-Rei, as luzes) | lights and Bolo-Rei |
| Enterro da Gata, Noite Branca | calendar card only. Noite Branca already has calendar entries (`calendar.md:378-379`); only Enterro da Gata needs a new entry (owner decision 11) | routes |
| Gastronomy | `word` daily task (o pudim) | café errand of learn-v1 (galão), more errands |

### Draft content (pt and en for the reviewer)

The `at` points and the `ru` lines are not set yet; v2 states how they are set and checked.

**Set `sao-joao`** (festive, `calendar_id: sao-joao`; every fact V, source pt.wikipedia "Festa de São João em Braga", unless noted):

| Find id | Anchor | Word | Gloss (en) | Sentence (pt) | Sentence (en) |
|---|---|---|---|---|---|
| `alho-porro` | `avenida-central` | o alho-porro | leek | Na noite de São João, milhares de pessoas enchem as ruas com martelinhos e alho-porro. | On São João night, thousands of people fill the streets with little hammers and leeks. |
| `martelinho` | `praca-republica` | o martelinho | little hammer | O ponto alto do São João é a noite de 23 para 24 de junho. | The high point of São João is the night of 23 to 24 June. |
| `rusga` | `arco-porta-nova` | a rusga | folk group | Hoje, o Cortejo das Rusgas sai na noite de São João. | Today the Cortejo das Rusgas parades on São João night. |
| `concertina` | `theatro-circo` | a concertina | accordion | Pelo caminho, os grupos das aldeias tocavam concertina e cavaquinho. | On the way, the village groups played the accordion and the cavaquinho. |
| `farnel` | `parque-ponte` | o farnel | packed meal | Os grupos das aldeias iam a pé até à Ponte com o seu farnel. | The village groups walked to the Ponte with their packed meals. |

Cards:
- `rei-david`: "A Dança do Rei David" / "The King David Dance"; "A Dança do Rei David sai no dia de São João." / "The King David Dance goes out on São João day."
- `cascatas`: "Concurso de cascatas" / "The cascatas contest"; "Em 2026, houve um concurso de cascatas sanjoaninas em Braga." / "In 2026, Braga held a contest of São João cascatas." (V: saojoaobraga.pt; the contest took place in June 2026)

Quiz `sao-joao-noite` (`multiple_choice`): "Em que noite é o ponto alto do São João de Braga?" / "Which night is the high point of São João de Braga?"; options `junho` "De 23 para 24 de junho" / "From 23 to 24 June" (answer), `dezembro` "De 24 para 25 de dezembro" / "From 24 to 25 December", `agosto` "De 14 para 15 de agosto" / "From 14 to 15 August".

**Set `bracara`** (festive, `calendar_id: braga-romana`):

| Find id | Anchor | Word | Gloss (en) | Sentence (pt) | Sentence (en) | Source |
|---|---|---|---|---|---|---|
| `cidade` | `arco-porta-nova` (within 60 m of the walk start) | a cidade | city | Bracara Augusta foi fundada no final do século I a.C. | Bracara Augusta was founded at the end of the 1st century BC. | bragaromana.cm-braga.pt |
| `miliario` | `avenida-central` | o miliário | milestone | D. Diogo de Sousa pôs miliários no Campo de Sant'Ana, a atual Avenida Central. | Archbishop Diogo de Sousa set milestones in the Campo de Sant'Ana, today's Avenida Central. | pt.wikipedia "Museu de Arqueologia Dom Diogo de Sousa" |
| `fonte` | `fonte-idolo` | a fonte | fountain | A Fonte do Ídolo tem figuras esculpidas num afloramento de granito. | The Fonte do Ídolo has figures carved into a granite outcrop. | pt.wikipedia "Fonte do Ídolo" |
| `museu` | `diogo-sousa` | o museu | museum | O museu de arqueologia de Braga foi criado em 1918. | Braga's archaeology museum was founded in 1918. | pt.wikipedia "Museu de Arqueologia Dom Diogo de Sousa" |
| `termas` | `termas-romanas` | as termas | baths | Em 1977, escavações puseram a descoberto as termas romanas. | In 1977, excavations uncovered the Roman baths. | pt.wikipedia "Termas romanas de Maximinos" |

Quiz `bracara-fundacao` (`multiple_choice`): "Quando foi fundada Bracara Augusta?" / "When was Bracara Augusta founded?"; options `fim-seculo-i-ac` "No final do século I a.C." / "At the end of the 1st century BC" (answer), `seculo-xv` "No século XV" / "In the 15th century", `seculo-xix` "No século XIX" / "In the 19th century". Source: bragaromana.cm-braga.pt.

**Quiet set `semana-santa`** (`calendar_id: semana-santa`, cards only; V: semanasantabraga.com 2026 brochure):
- `enterro`: "A Procissão do Enterro do Senhor" / "The Procession of the Burial of the Lord"; "Na Sexta-feira Santa, a Procissão do Enterro do Senhor sai da Sé." / "On Good Friday, the Procession of the Burial of the Lord leaves the cathedral."
- `ecce-homo`: "A Procissão do Ecce Homo" / "The Ecce Homo Procession"; "A Procissão do Ecce Homo sai na Quinta-feira Santa e existe desde 1513." / "The Ecce Homo procession goes out on Maundy Thursday and dates from 1513."

**Quiet set `romarias`** (`calendar_id: null`, cards only):
- `bom-jesus`: "O Bom Jesus do Monte" / "Bom Jesus do Monte"; "O Bom Jesus do Monte é Património Mundial da UNESCO desde 2019." / "Bom Jesus do Monte has been a UNESCO World Heritage Site since 2019." (V: pt.wikipedia "Santuário do Bom Jesus do Monte")
- `sameiro`: "O Sameiro" / "Sameiro"; "A Peregrinação Arquidiocesana ao Sameiro é no primeiro domingo de junho." / "The archdiocesan pilgrimage to Sameiro is on the first Sunday of June." (V: santuariodosameiro.pt)

**Words:**

| id | Word | Gloss | calendar_id | Sentence (pt) | Sentence (en) | Source |
|---|---|---|---|---|---|---|
| `feira` | a feira | market | null | Há feira semanal em Braga todas as terças de manhã. | Braga has a weekly market every Tuesday morning. | visitbraga.travel |
| `mercado` | o mercado | market hall | null | O Mercado Municipal fecha ao domingo e à segunda-feira. | The municipal market is closed on Sunday and Monday. | praca.cm-braga.pt/horarios |
| `pudim` | o pudim | pudding | null | O pudim Abade de Priscos é um doce de Braga. | The Abade de Priscos pudding is a sweet from Braga. | pt.wikipedia "Pudim Abade de Priscos" |
| `elevador` | o elevador | funicular | null | O Elevador do Bom Jesus funciona com um contrapeso de água. | The Bom Jesus funicular works with a water counterweight. | pt.wikipedia "Elevador do Bom Jesus" |
| `bolo-rei` | o Bolo-Rei | king cake | braga-e-natal | O programa de 2026 tem um Bolo-Rei gigante na Praça Municipal, a 12 de dezembro. | The 2026 programme has a giant king cake in the Praça Municipal on 12 December. | natal.braga.pt |
| `luzes` | as luzes | lights | braga-e-natal | Em 2026, as luzes de Natal acendem-se a 1 de dezembro. | In 2026, the Christmas lights come on on 1 December. | natal.braga.pt |

The two `braga-e-natal` sentences describe the published 2026 programme. Re-verify them, and reword them in the past tense, after the events and before any later window.

**Daily pool** (14 entries with `calendar_id: null`, 4 seasonal):

| id | kind | ref | calendar_id | weekday | Line (pt) | Line (en) |
|---|---|---|---|---|---|---|
| `visit-fonte-idolo` | visit | fonte-idolo | null | null | Hoje: visita a Fonte do Ídolo. | Today: visit the Fonte do Ídolo. |
| `visit-termas` | visit | termas-romanas | null | null | Hoje: visita as termas romanas. | Today: visit the Roman baths. |
| `visit-museu` | visit | diogo-sousa | null | null | Hoje: passa pelo Museu D. Diogo de Sousa. | Today: pass by the D. Diogo de Sousa Museum. |
| `visit-porta-nova` | visit | arco-porta-nova | null | null | Hoje: passa pelo Arco da Porta Nova. | Today: pass under the Arco da Porta Nova. |
| `visit-republica` | visit | praca-republica | null | null | Hoje: vai à Praça da República. | Today: go to the Praça da República. |
| `visit-theatro` | visit | theatro-circo | null | null | Hoje: vai ao Theatro Circo. | Today: go to the Theatro Circo. |
| `mission-pasteis` | mission | pasteis | null | null | Hoje: ajuda a Dona Rosa. | Today: help Dona Rosa. |
| `mission-guitarra` | mission | guitarra | null | null | Hoje: ajuda o Sr. Armando. | Today: help Sr. Armando. |
| `mission-chave` | mission | chave | null | null | Hoje: ajuda a Avó Conceição. | Today: help Avó Conceição. |
| `word-feira` | word | feira | null | 2 | Hoje é terça: aprende «a feira». | It is Tuesday: learn «a feira». |
| `word-mercado` | word | mercado | null | null | Hoje: aprende «o mercado». | Today: learn «o mercado». |
| `word-pudim` | word | pudim | null | null | Hoje: aprende «o pudim». | Today: learn «o pudim». |
| `find-cidade` | find | bracara/cidade | null | null | Hoje: encontra «a cidade» perto da Porta Nova. | Today: find «a cidade» near the Porta Nova. |
| `find-fonte` | find | bracara/fonte | null | null | Hoje: encontra «a fonte» na Rua do Raio. | Today: find «a fonte» on Rua do Raio. |
| `find-alho-porro` | find | sao-joao/alho-porro | sao-joao | null | Hoje: encontra «o alho-porro» na Avenida Central. | Today: find «o alho-porro» on the Avenida Central. |
| `find-farnel` | find | sao-joao/farnel | sao-joao | null | Hoje: encontra «o farnel» no Parque da Ponte. | Today: find «o farnel» in the Parque da Ponte. |
| `word-bolo-rei` | word | bolo-rei | braga-e-natal | null | Hoje: aprende «o Bolo-Rei». | Today: learn «o Bolo-Rei». |
| `word-luzes` | word | luzes | braga-e-natal | null | Hoje: aprende «as luzes». | Today: learn «as luzes». |

### Respect rules

- Semana Santa, romarias, processions and Masses: quiet sets. Cards only; no tokens, no points, no burst, no sound cue, no daily task that asks the walker to "collect" anything religious.
- **Mixed feasts.** São João is a religious feast with popular customs. Tokens and words come only from the popular customs (leek, little hammers, rusgas, music, the packed meal). The religious parts (the Dança do Rei David, the cascatas with saints, the chapel) are reading cards.
- **Sacred places.** No token within 60 m of a `religious` landmark or an `avoid` point (the Capela de S. João da Ponte is one). That is why no find anchors `se-braga` (Rev. 1 had two).
- No caricature of farricocos, students or clergy. Student customs in neutral words: praxe "varies and is voluntary".

## B.6 Language hooks (reuse learn-v1)

- One schema (learn-v1 lines and review block); festas add `sentence`, `source_url`, `verified_on` and `cards`, and have no `bind`, `phrases` or `cognate`.
- One voice rule (`pickVoice`, pt-PT only), one review gate (`learnAllowed` with the festas `review.status`), one grammar gate (`npm run check:pt` with `data/festas.json` as an input; single words in the frame `Isto é <pt>.`).
- Cards show pt first, then the gloss in en or ru; in a pt UI the gloss is en.
- Learn pieces under the HUD are Part A (3.2, 3.5, 3.6).

## B.7 Open owner decisions (Part B)

5. **"felizes".** Read as "festas" (and "feiras")? Default: yes.
6. **pt-PT reviewer** (roadmap decision 1): festas cannot go public without one.
7. **Streak form.** A weekly day count with no loss message (default), or a daily streak?
8. **Religious events.** Cards only, no game mechanics, also for the religious parts of São João (default)?
11. **Calendar entries.** Add Enterro da Gata, Sameiro (first Sunday of June) and the weekly fair to `data/calendar.json` through the calendar spec?
12. **v1 sets.** São João and Bracara Augusta (default), or swap one for Braga é Natal? Natal's only dated window (1 Dec 2026 – 10 Jan 2027) ends before festas can ship.
14. **Phrase-book link.** Leave it out of v1 (default), or make learn v1 add a key namespace for festas words?
