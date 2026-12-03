# Phone app v2: the map screen, walk HUD and first run

*   **Status:** Stage 1 in build (2026-12-03). Stages 2–3 planned.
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

## Stage 2: walk, game, first run

W1. `hud_default: true` and `play3_default` for Braga after the stage-2 gates pass (the owner's phone test remains advisable).
W2. The walk HUD takes the azulejo identity: the dark glass stays for legibility over the street, with the azulejo blue ring on the round buttons and the tile "B" pattern in the menu header.
W3. Night: rim light on the hero so the silhouette reads against the street.
W4. Splash: the tile "B" with a progress line until `__braga.ready`, then a fade into the city (no blank terrain frame).
W5. First run (once, dismissible, stored in `localStorage`): three lines — Map · Walk · Offline — anchored to the real controls.

## Stage 3: learning on every screen

L1. Place cards and labels show the Portuguese name under the English one when they differ (e.g. "Republic Square" / "Praça da República"), with a speaker button that says it (Web Speech, pt-PT).
L2. The Discover card carries a word of the day from `data/learn.json`.
