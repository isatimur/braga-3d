# Phone app v2: the map screen, walk HUD and first run

*   **Status:** Stage 1 built and merged (2026-12-03). Stage 1b (T1–T4) and stage 2 items W1–W2 built on `feat/phone-v2-red` (2026-12-03): the word chip of W2 is not built (no reviewed word source ships; see Build notes). W3–W5 and stage 3 planned.
*   **Why:** critique `.impeccable/critique/2026-12-03T15-46-41Z__braga-3d-com.md` (25/40). P0: the iOS status bar covers the search bar and the walk top buttons. P1: the map screen and the Menu are overloaded; the offline panel opens over a place card and sits three taps deep. P2: walk HUD has no brand; blank first frame. P3: tap targets under 44 px, text under 12 px.
*   **Product:** [`PRODUCT.md`](../../PRODUCT.md), principles 1–3.
*   **Scope:** phones only (`max-width: 600px`, or `pointer: coarse` and `max-width: 900px`, whichever the existing CSS uses for the phone layout). Desktop and tablet stay as they are.

## The idea

The city is the interface. On a phone the map fills the screen and every control lives in two places only:

1. **One bottom sheet** (the existing `.side` nav), the way a native maps app works. Its top row is the search field. Under it, a row of three large actions, then the content (Discover · Places · Routes as a segmented control).
2. **One slim column of round map buttons** on the right edge, under the safe area: time & weather, cinema, layers, and the compass at the bottom of the column.

The brand tile "B" stays top-left, small, as the only thing at the top. Nothing else sits in the top 40 % of the screen.

```
┌──────────────────────────┐  ← env(safe-area-inset-top)
│ [B]                 (☀14°)│  time & weather (opens the atmo sheet)
│                     (▶)  │  cinema
│        3D CITY      (◫)  │  layers
│                     (N)  │  compass
│                          │
│╭────────────────────────╮│
││ ⌕ Search Braga         ││  sheet: peek detent
││ [Walk] [Today] [Offline]│
││ Discover│Places│Routes  ││  half detent shows the content
│╰────────────────────────╯│  ← env(safe-area-inset-bottom)
└──────────────────────────┘
```

## Stage 1 (this build): the map screen

S1. **Safe areas.** The brand tile, the right map-button column and the sheet pad with `env(safe-area-inset-*)`. The viewport meta has `viewport-fit=cover` on phones (today it is added only under HUD v2). In the iOS simulator (iPhone 17 Pro) nothing overlaps the status bar or the home indicator.

S2. **Top of the screen.** On phones `#topbar` keeps only the brand tile. The search field moves to the top of the sheet (same element, same behaviour: tapping it opens the search panel, which takes the sheet to full height). `#now-btn`/`#atmo-btn` become one round button "☀ 14°" in the right column (the live temperature from the live badge; tap opens the existing atmo sheet; long-press or the atmo sheet's "Now" option returns to live time). `#cinema-toggle` becomes a round button in the column. The `⋯` (`#tools-toggle`) moves into the sheet's action row as "More".

S3. **Weather strip and load pill.** `#live-badge` (weather strip, "+1") is not shown on phones; its content lives in the atmo sheet's head. `#load-status` shows on phones only while loading or on an error, as a slim line at the top of the sheet; when loaded it hides. "Layers" becomes a round button in the column.

S4. **Sheet detents.** Three heights: peek (search + action row + segmented control, about 168 px plus the safe area), half (50 vh), full (top under the safe area). Drag the grabber or tap the segmented control to go to half; search focus goes to full. Default on first load: peek. A tap on a map place opens the place card as today and the sheet drops to peek. Reduced motion: no slide, instant change.

S5. **Action row.** Three 44 px buttons with icon + label: **Walk** (enters walk at the current view, the existing walk entry), **Today** (the "In the city" calendar / festas, the existing `In the city` entry), **Offline** ("Save Braga offline"; shows "Saved" with a tick when the pack is installed, a progress ring while downloading). A fourth small "More" button opens the tools sheet.

S6. **One panel at a time.** Opening any of: tools sheet, atmo sheet, offline panel, legend, search panel closes the place card (`callout`), the detail panel and any other of these, and shows a scrim (`rgba(10,14,30,.35)`) over the map that closes the panel on tap. The offline panel never draws over a place card again.

S7. **Menu (tools sheet) cleanup.** Order: Modes (History, Routes, Game, Walk; "History routes" and "In the city" go: History routes is a filter in Routes, In the city is the "Today" action) · Offline · Language · Map (Legend, Map layers) · Share (Share, Postcard) · Display (Effects, one Quality control). The duplicate quality row goes: keep the select, drop the "Quality: auto · 2x" text row on phones (it stays in `?perf=1`).

S8. **Small targets and text.** Every control in the map screen is at least 44 × 44 px on phones. "Walk here" in the Discover card becomes a secondary button, not a 14 px link. "Walk there" in the place card wraps to its own row, never clipped. Text in the map chrome is at least 12 px (compass letters included). The attribution line becomes an "ⓘ" button at the bottom-left of the map (above the sheet's peek), which opens a small popover with the same links; the licence text stays word for word.

S9. **Identity.** One chrome language on the map screen: the light azulejo surfaces (`--paper`-like light fill, navy text, azulejo blue accent, gold for the live dot only). Round buttons: 44 px, light fill, 1 px navy-tinted border, soft shadow. The sheet: light fill, 16 px top radius, grabber 36 × 5 px. No new fonts, no new colours outside the existing tokens.

### Not in stage 1

Desktop and tablet layouts; the walk HUD; the first-run intro and splash; the Portuguese names.

### Gates (stage 1)

- `npm test`, `npm run verify` green.
- `node scripts/check-hud.mjs --states map,walk,walk-menu --sizes phone-p,desktop --langs en,pt` passes; expectations that encode the old phone layout are updated in the same commit, each change named in the commit message.
- `node scripts/check-walk.mjs --budget only --base <url>` within budget (desktop ≤ 329, phone ≤ 191 calls).
- Screenshots at 390 × 844 (DPR 3): map at rest (peek), sheet at half, search open, place card open, tools sheet open, offline panel open, atmo open; in en and pt. Read each one.
- iOS simulator: `app/build-web.sh`, build, launch; screenshot the map at rest and with the sheet at half. Nothing under the status bar or the home indicator.

## Stage 1b: tab bar and Braga red (chosen 2026-12-03)

The owner asked for the best variant and for a redesign around Braga's red: the city brand (Ivity, January 2025, "Braga soa a futuro") uses PANTONE BRAGA 2347 C, #FF0000. Chosen: map variant **B** (native tab bar) and walk variant **D** (branded HUD with the word chip), in palette **"Braga red & white"**. Mock-ups: `docs/evidence/phone-v2-variants/B2-map-braga-red.png`, `D2-walk-braga-red.png` (gitignored; the targets, not shipped).

The city's bell logo and its typeface are the municipality's marks: never used. Only the colour.

Tokens (phones and desktop alike; the azulejo blue/navy UI colours go):

| Token | Value | Use |
| --- | --- | --- |
| `--braga-red` | #E3001B | primary buttons, selected tab, the tile "B" pattern, live dot, focus ring |
| `--braga-red-press` | #B80016 | pressed and hover of red controls |
| `--bordeaux` | #7A1830 | headings on light surfaces, the place-card frame |
| `--ink` | #1A1A1A | body text |
| `--paper` | #FFFFFF | sheets, cards |
| `--mist` | #F2EFEA | unselected controls, secondary buttons |
| `--granite` | #6F6A63 | secondary text and icons (4.9:1 on white) |
| `--charcoal-glass` | rgba(26,26,26,.78) | tab bar, HUD buttons over the street (with a 1.5 px `--braga-red` ring on round HUD buttons) |

White text on #E3001B is 4.6:1 (passes for 14 px+ bold and 16 px+); no red text under 14 px on white. The place-card scalloped frame and the tile "B" keep their shapes, recoloured red/bordeaux on white.

T1. **Tab bar** on phones (≤ 600 px), above the home indicator: Map · Walk · Today · Learn · Offline (icon + label, 44 px targets, charcoal glass, the selected tab a red pill). Map = today's map screen. Walk = enter walk. Today = the calendar/festas sheet. Learn = the learn/Caderneta sheet (word book; on the map it opens the same sheet the walk menu opens). Offline = the offline panel, with the "Saved ✓" state and the progress ring on the tab icon.
T2. **Map screen above the tab bar:** top row under the safe area: tile "B", the search pill (the real `#search`), the weather chip "☀ 14°" (the stage-1 atmo button). One floating card above the tab bar: the Discover "different place every day" card (photo, name, "Walk there"). Places and Routes open from search (the search panel gets two chips "Places" and "Routes" that open those lists in a sheet), and from the More menu. The stage-1 right column keeps Cinema, Layers and the compass; the "More" menu moves to the "B" tile (tap the tile).
T3. The stage-1 bottom sheet goes on phones; its content (Discover / Places / Routes lists) opens as a sheet from T2's entry points with the same detents.
T4. Desktop and tablet: tokens only (red/white instead of navy); layout unchanged.

Build notes (stage 1b, 2026-12-03):

*   Legacy token names (`--cob`, `--cob-d`, `--cob-l`, `--por`, `--ink-c`, `--mut`, `--line-c`) stay in `src/style.css` as aliases of the new tokens, so every old rule recolours at once. `--cob` and `--cob-d` are bordeaux (text and quiet accents); filled controls, selected states and focus rings use `--braga-red` by name.
*   The Learn tab shows only when `#caderneta-toggle` exists, which needs `festas=1` (Braga sets no `festas_default`). Without it the bar has four tabs.
*   The HUD One sheets (calendar, Caderneta) keep their dark charcoal look with gold headings; only the walk HUD buttons follow variant D.

## Stage 2: walk, game, first run

W1. `hud_default: true` and `play3_default` for Braga after the stage-2 gates pass (the owner's phone test remains advisable).
W2. The walk HUD follows variant D in Braga red: charcoal glass buttons with a thin `--braga-red` ring ("Map" pill top-left, "⋯" top-right, view bottom-right), the joystick knob red with a white tile star, the place pill at the bottom with a speaker button (says the Portuguese name, pt-PT), and a word chip under the status bar ("Palavra: o arco · the arch") fed by the learn store.
W3. Night: rim light on the hero so the silhouette reads against the street.
W4. Splash: the tile "B" with a progress line until `__braga.ready`, then a fade into the city (no blank terrain frame).
W5. First run (once, dismissible, stored in `localStorage`): three lines — Map · Walk · Offline — anchored to the real controls.

## Stage 3: learning on every screen

L1. Place cards and labels show the Portuguese name under the English one when they differ (e.g. "Republic Square" / "Praça da República"), with a speaker button that says it (Web Speech, pt-PT).
L2. The Discover card carries a word of the day from `data/learn.json`.
