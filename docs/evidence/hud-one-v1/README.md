# hud-one-v1 evidence (braga-066)

Spec: `docs/specs/hud-one-v1.md` (Rev. 5.1). One section per phase.

## Phase 0 — baseline (2026-11-30)

No app change. `scripts/check-hud.mjs` gained the six all-flags report
states, the `outside` column (G1), `--zero`, `STATE_FLAGS`, the guide stub
and the map Menu helper. Build: `feat/hud-integration` 7e0dc4c (the app is
the same as bea9718), served by `npx vite preview --port 5561`.

### Files

- `phase-0.json`: `node scripts/check-hud.mjs --base http://localhost:5561/
  --report --states walk-all,walk-menu-all,guide-all,map-guide-all,calendar-all,map-calendar-all
  --json docs/evidence/hud-one-v1/phase-0.json`. 72 rows (6 states × 4 sizes
  × en, pt, ru), 0 failed to load, 12 skipped (`calendar-all`: no "In the
  city" item in the walk menu before Phase 4, which is F5).
- `phase-0-game.json`: `--report --states game --query 'hud=2&report=1'`.
  12 rows, 0 failed. The `outside` list is empty in every game row: no
  `game-hud.js` node is an interactive target there. This is the "no new
  outside target" baseline of G1 for Phase 8.

### Fault totals (entries, summed over 4 sizes × 3 languages)

| State | small | over | tiny | offscreen | outside |
| --- | --- | --- | --- | --- | --- |
| `walk-all` | 0 | 0 | 0 | 0 | 12 |
| `walk-menu-all` | 0 | 15 | 0 | 0 | 12 |
| `guide-all` | 0 | 15 | 9 | 6 | 105 |
| `calendar-all` | skipped (12 rows) | | | | |
| `map-guide-all` | 0 | 33 | 9 | 12 | — (map) |
| `map-calendar-all` | 24 | 89 | 0 | 20 | — (map) |

### Faults by finding

- F1 (guide panel under the HUD, small text): desktop `guide-all` and
  `map-guide-all` show the legacy panel with `.guide-foot`, `.guide-src`
  and its link at 11–11.5 px (`tiny`, 3 per row). On phones and the tablet
  the stub answer folds the panel (`showOnMap` on a narrow screen), so the
  panel is gone when the row is measured.
- F3 (the floating "Ask the guide" button over the HUD and the map Menu):
  `.guide-fab` in every walk row (`outside`), and `.guide-fab` overlaps
  the place list chips and the calendar card on phone-l and the tablet.
- D12 (an answer moves the map): in `guide-all` the stub answer runs
  `showOnMap` during the walk, so the Sé place card opens over the walk:
  its buttons (More details, 360°, Walk there, Save, Share, ×) are
  `outside` targets, overlap the walk view and social buttons, and two run
  off screen on phone-l.
- F4 (map guide on phones): the legacy panel on phone-l overlaps the
  Places list (`over` 6–14 per row in `map-guide-all` phone-l).
- F5 (no walk path to In the city): `calendar-all` is "state not reached"
  in all 12 rows.
- F6 (two looks): `map-calendar-all` shows the legacy calendar card: 24
  targets under 44 px on touch (`.calendar-close` 28 px, "Back to the
  list", the source link) and overlaps with the Places list.
- F14 (menu over `rc`): `walk-menu-all` phone-l, each menu item overlaps
  the social Chat and People buttons; phone-p, the menu overlaps the
  `tc` daily task chip. Phase 3 adds the top-layer rule.
- F2, F7, F8, F12: not geometry faults in these rows. F2 is gated by
  `festas-find-guide` (Phase 1). F9 cannot show: report mode starts the
  social server without bots, so no name tag is on screen.

### `outside` entries of the walk rows (G1) and their fixing phase

Every entry maps to a finding with a fixing phase, so Phase 0 does not
stop.

| Entry | Rows | Finding | Phase |
| --- | --- | --- | --- |
| `.guide-fab "Ask the guide"` | every walk row (`walk-all`, `walk-menu-all`, `guide-all` on phones and tablet) | F3 | 2 |
| `.guide-close`, `.guide-voice`, `.guide-input`, `.guide-mic`, `.guide-send`, a suggestion `button`, the source link `a` | `guide-all` desktop | F1 | 2 |
| `#callout` buttons: `.btn-primary` More details, `.btn-ghost` 360° and Walk there, `.discover-button` Save and Share, `.callout-close` | `guide-all` all sizes | D12 (the answer opens the place card during a walk) | 2 |

### Budgets

Bundle, gzip -9, the command of spec Budgets:

| File | B |
| --- | --- |
| `index-TAHWMbWc.js` | 415 152 |
| `index-DKvvW_WI.css` | 21 845 |
| `festas-BBb-_RgT.js` + `festas-store-yFJ4BZ4G.js` | 4 775 + 2 249 = 7 024 |
| `caderneta-CBeOCNyz.js` + `festas-store` | 3 398 + 2 249 = 5 647 |
| `guide-BybltHXG.js` | 6 636 |
| `learn-JYQz1_XK.js` + `learn-core-CmIMl6oL.js` | 3 967 + 2 091 |
| `hud-CYUXmToc.js` / `hud-CyCaqQjw.css` | 6 215 / 4 603 |

Draw calls (`node scripts/check-walk.mjs --budget only`):

| Run | desktop calls / tris | phone calls / tris |
| --- | --- | --- |
| no flags | 282 / 3.03 M (limit 329) | 167 / 1.47 M (limit 191) |
| `--query 'hud=2&learn=1&festas=1&unreviewed=1&social=1&guide=1' --social-bots 3` | 285 / 3.03 M | 170 / 1.47 M |

### Regression gate on this build

`check-hud.mjs` gate mode, default `GATE_STATES`, 4 sizes × en, pt, ru:
4140 ok plus `chat` 301 ok. Three timing fails under load (three browser
runs at once): `walk` phone-p en [8] run speed, `festas-find` tablet pt and
ru (the card close within 0.5 s). Each re-run alone: OK (18, 26
assertions).
