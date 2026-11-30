# Spec: HUD integration review (every flag on)

Status: review and proposal. No source change in this commit.
Branch `feat/hud-integration`, from `main` a61c30c. Date 2026-11-30.

## 0. Answer

No, not yet. Each feature fits HUD v2 on its own: the existing gate
passes (`check-hud --states walk-menu,learn,festas-find --sizes
phone-p,desktop --langs en`: `check-hud: OK (196 assertions)`). With every
flag on at once, the HUD is not one design. Two features break: the guide
(`?guide=1`) and the calendar ("In the city") never joined the HUD. One
cross-feature bug blocks a core action on desktop (F2). Festas, learn and
the calendar each tell part of the same festival and word story in their own
place and style.

The shell is sound. Slots, one sheet, one toast line and the action pick
work as specified. The fix is to route the last two features through the
shell, add menu sections, and set one rule per slot (section 3).

## 1. Method

- Build: `npx vite build` (Node 22.22.0), served with `npx vite preview
  --port 5551`. Social through `scripts/social-dev-server.mjs --port 8791
  --bots 3` (port 8787 untouched).
- Driver: `/tmp/hud-audit/audit.mjs` (Playwright core, ANGLE Metal). It
  copies the fault measure of `scripts/check-hud.mjs` (spec 1.1): targets
  under 44 px on touch, target overlaps over 4×4 px, text under 12 px,
  off-screen targets, opaque cover. It adds text cut off and the content
  of each slot. Results: `/tmp/hud-audit/audit.json`, `extra.json`,
  `run.log`.
- Flags (exact names from the code): `?intro=0&lang=en&hud=2&learn=1
  &festas=1&unreviewed=1&social=1&socialUrl=ws://localhost:8791&guide=1`.
  `learn` needs `/play` (`main.js:122`), so walk states run on
  `/play#walk`; map states on `/`.
- Clock pinned to Tue 2026-10-13 12:00 Lisbon (a festas window and the
  `word-feira` daily task). Saves seeded like `check-hud` `FESTAS_SEED`.
  iPhone insets as in check-hud.
- Sizes: phone-p 390×844, phone-l 844×390 (touch, DPR 2), desktop
  1440×900.
- States: map, map Menu, map calendar list and card, map guide, map place
  card, map Caderneta, walk (first and settled), walk menu, daily task
  objective and card, place chip and sheet, talk action and sheet, mission
  objective, festa token action and card, Caderneta (top and This week),
  learn Look, learn card, phrase book, chat column, chat sheet, People
  sheet, guide in walk, toast stack, game, ride. 108 screenshots in
  `/tmp/hud-audit/`; I read every one named below.
- Draw calls: `node scripts/check-walk.mjs --budget only --query
  'hud=2&learn=1&festas=1&unreviewed=1&guide=1&social=1' --social-bots 3`.
- No page errors in any run.

## 2. Findings

Severity: **critical** = a feature is unusable or blocks another;
**high** = a feature has no clear place, or two features fight for one
slot; **medium** = inconsistent or confusing, but usable; **low** = polish.
Screenshot paths are under `/tmp/hud-audit/`.

| # | Sev | Screen / size | What is wrong | Evidence |
|---|---|---|---|---|
| F1 | critical | walk, guide open / phone-p, phone-l | The guide panel lies **under** the HUD. `.guide` is `z-index: 3` (`guide.js:36`), `#hud` is 30. On phone-p the stick covers its input and question chips. The People button covers its Close (×). The place chip, Look and the eye sit on top. On phone-l, Chat covers "Read aloud" and the stick covers the input. Measure: 8 targets under 44 px, 5 overlaps, 62–64 % cover. | `walk-guide-open.phone-p.png`, `walk-guide-open.phone-l.png` |
| F2 | critical | walk, near a festa token / desktop | You cannot pick up a token with a mouse when `guide=1`. Under `guide=1`, festas drop the G key (`main.js:140`, `festas.js:262`: `kbd = null`). The key chip hides when `kbd` is null (`hud.js:254`). The context button is hidden on a fine-pointer desktop (`hud.css:75`). Festa-pick (priority 25) also outranks Look (10), so the "L · Look" chip goes too: `bc` shows only the place chip. | `festa-action.desktop.png` |
| F3 | high | all walk and map states / all sizes | The "Ask the guide" button floats outside the HUD (`document.body`, `guide.js:115`). In walk it sits mid-left and shows through every peek sheet as ghost text (daily card, place, talk, festa card, learn, People, game help). On the phone-p map Menu it covers "Stamp book" (1 258 px² overlap). On phone-l it covers "Modes / History" and two list chips. It has its own look: a 13 px label, `backdrop-filter` on phones (spec 3.11 bans that in HUD surfaces) and a serif "Guide" title. The guide also has two entries: this button and the Menu "Guide". | `walk-settled.phone-p.png`, `daily-card.phone-p.png`, `game.phone-p.png`, `map-tools.phone-p.png`, `map-tools.phone-l.png`, `walk-settled.desktop.png` |
| F4 | high | map, guide open / phone-p | The guide panel is translucent and opens over the Places list. Its question chips and input sit on top of the list chips and rows, and both are hard to read. 8 targets of 26–36 px (Read aloud 26 px, Close 28 px, chips 28 px, input 36 px). Footer text is 11 px. | `map-guide.phone-p.png` |
| F5 | high | walk menu / all sizes | The walk menu holds only "Left-handed, Stamp book, Phrase book · 0". "In the city" (calendar) and the guide have no walk entry; both live only in the map Menu (`calendar.js:101`, `guide.js:119`: `mountTool(…, 'modes')`), and `.instruments` / tools are hidden in walk. A walker who sees the daily task or a festival set cannot reach the dates without leaving the walk. | `walk-menu.phone-p.png`, `walk-menu.phone-l.png`, `walk-menu.desktop.png` |
| F6 | high | map Menu / all sizes | Two festival features sit side by side with two looks. "Stamp book" opens a dark HUD sheet. "In the city" opens a light legacy sheet. Both cover the same events (São João, the Holy Week processions, Sameiro, Braga Romana / Bracara) and neither links to the other. | `map-caderneta.phone-p.png`, `map-calendar.phone-p.png`, `map-calendar-card.phone-p.png` |
| F7 | medium | Caderneta, menu / all sizes | There are two word stores. The Caderneta "Words" lists the festas words ("a cidade", "a feira"), while the menu says "Phrase book · 0" (learn). Words a player learns from tokens and the daily task never reach the phrase book. After one Look, the phrase book holds "o candeeiro" only. | `caderneta-week.phone-p.png`, `walk-menu.phone-p.png`, `learn-book.phone-p.png` |
| F8 | medium | walk / all sizes | There are three "not reviewed" markers. (1) A red two-line pill "Not reviewed" in `tr` (learn, `learn.js:126`) shows over sheets it does not describe (Caderneta, Chat). (2) An italic footer in the festas, learn and Caderneta sheets (three times on one Caderneta). (3) A plain grey footer on the calendar card. The pill plus "⋯" is about 150 px wide on phone-p, over the spec's `tr` maximum of 104 px (play-mobile-v1 3.2). On phone-l, `tr` hides while a sheet is open, so the pill comes and goes. | `walk-settled.phone-p.png`, `caderneta.phone-p.png`, `chat-sheet.phone-p.png`, `map-calendar-card.phone-p.png` |
| F9 | medium | walk with social / phone-p, desktop | Social name tags (`.social-tag`, z 29, 22–24 px tall buttons) pass under the top row. "Cegonha Verde 70" sits behind the learn pill and the menu button (1 075 px² overlap) and is a 22 px tap target. On desktop a tag sits under the Caderneta panel. | `walk-settled.phone-p.png`, `walk-menu.phone-p.png`, `caderneta-week.desktop.png` |
| F10 | medium | walk near Dona Rosa / all sizes | One icon, two meanings. The Chat button (`rc`) and the Talk action (`br`, `ICONS['mission-talk']`) both show a speech bubble of the same shape, 120 px apart on phone-p. | `talk-action.phone-p.png` |
| F11 | medium | walk, mission running / all sizes | `tc` shows one objective: mission > daily > set (`hud-core.js` `KINDS`). Once a mission starts, the daily task and the set count vanish with no hint that they still exist. They are reachable only through Stamp book › This week. | `daily-objective.phone-p.png`, `mission-objective.phone-p.png` |
| F12 | medium | learn card / phone-p, phone-l | At phone-p peek the card opens scrolled: the word and its Listen button are hidden under the header, and only the bottom arc of Listen shows. The header repeats the word, a "Close" button repeats the header ×, and the word is set in a serif face where every other sheet uses Roboto Flex. Look stays on the context button while its own card is open. | `learn-card.phone-p.png`, `learn-card.phone-l.png`, `learn-book.phone-p.png` |
| F13 | medium | map place card / phone-p | "Walk there" is clipped at the card's right edge. "Ask the guide" floats just above the card. | `map-place.phone-p.png` |
| F14 | low | walk menu / phone-l | The menu popover covers the social column (4 overlaps, up to 1 128 px²). It is transient and in the top layer, so it works. But with 6–8 items (section 3) it will cover `rc` on every size. | `walk-menu.phone-l.png` |
| F15 | low | walk menu / all sizes | Menu items have no icon and no grouping. "Left-handed" (a setting) comes first and content follows. The `icon` field of `menu.add` is stored but never drawn (`hud.js:529-531`, `487-503`). | `walk-menu.phone-p.png` |
| F16 | low | walk / all sizes | The exit reads "Go up". It does not say where it goes (the map). | `walk-settled.phone-p.png` |
| F17 | low | chat sheet, People sheet / phone-p, phone-l | The phrase chip row runs off screen with no scroll hint ("Good evening!" at x 365, "Good afternoon!" at x 721). At People peek, "Invite a friend" sits below the fold (y 817 of 844). | `chat-sheet.phone-p.png`, `people-sheet.phone-p.png` |
| F18 | low | map Menu / phone-p, phone-l | Legacy `.tool` buttons are 30 px tall on touch (Time, Legend, Map layers, Share, Postcard, Effects) and the group titles are 10.5 px. Close is 34 px. This predates the HUD, but the map Menu is now the home of three new entries. | `map-tools.phone-p.png` |
| F19 | low | walk near a scooter and Dona Rosa / touch | Talk (40) outranks Ride (20). By the rules this is right, but on touch Ride cannot be reached until the walker moves away from her. | `ride-action.phone-p.png`, `ride.phone-p.png` |
| F20 | info | budget | Pass. Probe with every flag and 3 social bots: desktop p95 285 calls (limit 329, 87 %) and 3.03 M triangles (90 %); phone p95 170 (limit 191, 89 %) and 1.47 M (93 %). The audit's single frames, outside the probe: phone-l walk up to 199 calls with a sheet open and 209 on the phone-l map. No probe covers phone-l's class. | `check-walk` output in section 1 |
| F21 | info | bundle | The main entry is 415 152 B with `gzip -9` (`index-TAHWMbWc.js`); learn-v1 recorded 370 323 B on 2026-11-26. `social.js` (1 662 lines) and `calendar.js` are static imports of `main.js` (`:37`, `:39`), so they load without their flags. Lazy chunks (gzip -9): hud 6.2 kB js + 4.6 kB css; learn 4.0 + 2.1 kB core; festas 4.8 + 2.2 kB store (limit 12 kB); caderneta 3.4 kB (limit 6 kB); guide 6.6 kB. | `dist/static` |

What works with every flag on: the slot grid has no overlap between HUD
slots at any size. One sheet at a time, with `rc`, `bc` and `tr` hiding
by spec 3.6. The toast queue never stacked a second line. The action pick
followed its table (Talk > Pick up > Look). The game HUD is clean apart
from the guide button. Touch targets inside `#hud` and `#hud-sheets` were
all 44 px or more.

## 3. Proposed layout: one HUD

### 3.1 Principle

Every feature mounts through `hud` in walk and game mode: a slot node, a
menu item, a sheet, a toast, an action or an objective. No feature adds a
`position: fixed` node of its own to the page in those modes. In map mode
the legacy header and list stay, but feature panels (Caderneta, calendar,
guide) open as HUD sheets, so a feature looks the same in map and walk.

### 3.2 Slot map (walk)

| Slot | Owner | Holds |
|---|---|---|
| `tl` | walk | Exit, labelled "Map" (owner decision D1) |
| `tr` | hud | the "⋯" menu button only. The learn pill leaves `tr` (3.5) |
| `tc` | hud | one objective: mission > daily > set. When more than one objective is live, a small "+1" mark sits at the end of the chip, and a tap on the chip opens Stamp book › This week (D4) |
| `rc` | social | People, Chat (a new two-bubble icon, not Talk's), Mic |
| `bl` | walk | stick |
| `br` | hud | context button (one action) and the eye |
| `bc` | hud | toast > status > place chip. On a fine pointer, the key chip for the top action, **always**, also when the action has no key (it is then a button labelled with the action only) |
| banner | hud | mission titles, as today |
| sheet | hud | one at a time: mission, place, chat, people, coder, learn, festa-card, caderneta, **calendar** (new), **guide** (new) |

### 3.3 The menu ("⋯")

One list in three groups, each with an icon (draw the `icon` that
`menu.add` already takes). Hide a group that has no items. One line at
the top of the menu shows the preview state ("Preview: some texts are not
reviewed") when `unreviewed=1` or `learn` shows its pill.

| Group | Items (flag) | Opens |
|---|---|---|
| Play | Stamp book (festas) · Phrase book · N (learn) | sheet `caderneta`, sheet `learn` |
| City | In the city (always) · Ask the guide (guide) | sheet `calendar`, sheet `guide` |
| Settings | Left-handed · Sound (game) · Help (game) · Report (`report=1`) | toggles and sheets as today |

The map Menu keeps its own list (spec 3.2: "map mode has no HUD menu").
Its "Stamp book", "In the city" and "Guide" buttons open the same HUD
sheets as the walk menu.

### 3.4 Priority rules (one slot, many claimants)

1. **Fixed controls never move.** Exit, "⋯", the stick and the eye are
   never displaced or hidden by a feature; only the sheet rules of spec
   3.6 hide them.
2. **Context button**: `pickAction` as today. Mission-off 50, mission-talk
   40, coder-chat 30, festa-pick and festa-stamp 25, mission-ride 20,
   learn-look 10. Add: an action whose sheet is open drops out (Look while
   its card is open). Every action must be reachable on every pointer:
   touch through `br`, fine pointer through a key or the key chip.
3. **Objective (`tc`)**: mission > daily > set, as today, plus the "+1"
   mark. A calendar event never takes `tc`.
4. **Toast (`bc`)**: priority 2 for safety and connection loss, 1 for
   game results and festas, 0 for social and hints. At most 3 wait (as
   today).
5. **Sheet**: a sheet the player opens replaces the open one. A sheet the
   game opens by itself (the festa card after a pickup) opens only when no
   sheet is open; otherwise its title goes to a toast with a "show" tap.
6. **Keys**: one letter, one owner in walk mode. E Talk, F Ride/Off, G
   festas, L Look, T coder, M mic, Enter chat. The guide takes no single
   letter in walk mode. It opens from the menu, and a key, if the owner
   wants one, is "/" (D3).
7. **Review markers**: one style, one string, one place: a footer line at
   the end of each sheet whose text is unreviewed. No pill in a slot.

### 3.5 Visual rules

- One surface for every sheet in every mode: `--glass-strong`, Roboto
  Flex, gold accent (spec 3.12). This means the calendar, guide and learn
  word line move to these tokens. The learn word keeps its size, not its
  serif.
- No `backdrop-filter` on phone and tablet sheets (spec 3.11). The guide
  sheet complies.
- Icons: one per meaning. Chat gets its own; Talk keeps the bubble.
- Social name tags are not tap targets (`pointer-events: none`); People is
  where you mute, block or report. Tags whose box meets a HUD slot hide.
  The slot boxes are read on layout change, not in the frame loop (spec
  3.11).

### 3.6 Content joins (owner decisions D5, D6)

- Words: festas words found while `learn` is on enter the learn store at
  level 1. The Caderneta "Words" row opens the phrase book.
- Festivals: a Caderneta set or tradition row shows "Dates" when the
  calendar has a matching `calendar_id` (festas already keep it,
  `festas.js:204`). The calendar card shows the set count ("Stamp book ·
  1/5") when festas are on.

### 3.7 Budgets

- Draw calls: the HUD, menu and sheets are DOM and add none. Limits stay
  desktop ≤ 329 and phone ≤ 191 (`perf/budgets.json`). Every phase runs
  `check-walk --budget only` with and without the all-flags query.
- Bundle: the main entry grows by ≤ 1 kB per phase (play-mobile-v2 11.4).
  Festas ≤ 12 kB and Caderneta ≤ 6 kB (gzip, play-mobile-v2). The guide
  stays a lazy chunk; its sheet styles move into it, not into `hud.css`.
  The calendar panel UI becomes a lazy chunk when it moves into a sheet;
  `loadCalendar` (the data) stays in main because the crowd reads it.

## 4. Phases

Each phase is one agent, one commit, and passes `npm run verify`, `npm
test`, its check-hud gate at 4 sizes × 3 languages, and both budget runs.

| Phase | Change | check-hud gate |
|---|---|---|
| 0 | check-hud: a new `all` query preset (the flags of section 1, clock and seed as `festas-daily`) and states `walk-all`, `walk-menu-all`, `guide`, `calendar`. Report mode only; writes the baseline. No app change. | `--report --states walk-all,walk-menu-all,guide,calendar` runs and lists F1–F9 |
| 1 | F2: the key chip shows for every top action on a fine pointer, also without `kbd`. Festas keep G even with `guide=1`; the guide drops G in walk (D3). | `festas-find` with `&guide=1` at desktop: chip "G · Pick up", pickup works |
| 2 | F1, F3, F4: the guide mounts through `hud`. No FAB under the HUD; a menu item "Ask the guide" (walk, map); sheet `guide` (phone-p `full`, side panel elsewhere); HUD tokens, no `backdrop-filter`. | new state `guide`: no overlap, no target < 44 px, no node outside `#hud`/`#hud-sheets` in walk, cover ≤ 45 % at peek |
| 3 | F5, F15, F8: menu groups with icons; "In the city" in the walk menu; the learn pill leaves `tr`; one preview line in the menu. | `walk-menu-all`: items and groups per flag set, `tr` ≤ 104 px, menu targets ≥ 44 px |
| 4 | F6: the calendar list and card open as HUD sheet `calendar` in walk and map; HUD tokens; "Go there" closes the sheet and starts the visit. | new state `calendar` (map and walk): sheet open, footer once, no overlap |
| 5 | F7, F8, F12: words join the phrase book; Caderneta and calendar cross-links; one review footer style; the learn card opens at the top with the word visible. | `learn`, `caderneta`, `festas-daily` extended: the phrase book counts festas words; one `.fc-foot`-style footer per sheet |
| 6 | F9, F10, F11, F17: Chat icon; tags not tappable and hidden under slots; "+1" on `tc`; a chip scroll hint. | `chat` with bots: no tag over `tr`; `walk-all` with a mission: "+1" shows |
| 7 | F20, F16, F13, F18: a phone-l budget profile in `check-walk` (report first, then a limit by `--record`); exit label (D1); map place card and map Menu tap sizes. | `map`, `map-place` at phone-p and phone-l: no clip, `.tool` ≥ 44 px |

Phase order: 1 and 2 first (the two critical faults), then 3 and 4 (the
entry points), then content and polish.

## 5. Open decisions for the owner (default in bold)

| # | Question | Options | Default |
|---|---|---|---|
| D1 | Exit label in walk | "Go up" / **"Map"** / an icon only | **"Map"**: it names the place you go |
| D2 | Where the guide lives | a FAB / **a menu item and a sheet** / a fourth `rc` button | **menu + sheet**: the FAB fights every slot; `rc` is social's |
| D3 | Key G in walk with festas and guide both on | **festas keep G, the guide has none (or "/")** / the guide keeps G and festas get none | **festas keep G**: it is the action of the moment, and the guide is a menu tool |
| D4 | Hidden objectives while a mission runs | **"+1" mark, tap opens This week** / rotate the objectives every few seconds / nothing | **"+1"**: no motion, one tap away |
| D5 | Festas words and the phrase book | **one store (festas words feed learn when learn is on)** / two lists as today | **one store** |
| D6 | Calendar and Caderneta | **two entries, cross-linked** / merge both into one "Festas" sheet | **cross-link** now; a merge is a product change for v3 |
| D7 | The red "Not reviewed" pill | **remove it; menu line and per-sheet footers** / keep it in `tr` | **remove** |
| D8 | Social name tags | **not tappable** / tappable as today | **not tappable**: People does mute, block and report |

## 6. Noticed, not touched

- `social.js` and the calendar UI load in the main entry without their
  flags (F21). A lazy import would cut the main entry; this is outside the
  HUD scope.
- The main entry grew from 370 323 B to 415 152 B (gzip -9) since
  2026-11-26. I did not attribute the growth.
- phone-l: a single map frame drew 209 calls (no map budget exists).
- The legacy map list keeps rows past the bottom edge at phone-p (the
  "Archaeology" chip at x 383, a `.place` row at y 843). These are
  scroll content, not faults.
