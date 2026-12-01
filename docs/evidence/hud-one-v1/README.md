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

## Phase 1 — F2 and keys (2026-11-30)

Build served by `npx vite preview --port 5562 --outDir /tmp/hud-dist-p1`.

- Gate state `festas-find-guide` (festas-find set-up plus `guide=1`), 4
  sizes × en, pt, ru: 99 ok. Desktop: the chip reads "G · Pick up" (pt
  "G · Apanhar", ru "G · Взять"), a mouse click on the chip writes
  `bracara/cidade`, G at `bracara/termas` writes it too, and
  `__braga.guide.open` stays false. Touch: `br` shows Pick up.
  `hud.state.keyClashes` is `[]` at the end.
- `check-social.mjs --port 8797 --steps d`: all passed; KeyM with key "ь"
  toggles the mic (`defaultPrevented` true), KeyN with key "m" does not.
- Regression gate (default `GATE_STATES`, now with `festas-find-guide`):
  phones 2440 ok, tablet + desktop 1937 ok, chat tablet + desktop 135 ok
  (phones' chat in the phones run). Fails under load, each OK alone:
  `talk` phone-l en and desktop en ([12] objective back in 636 / 739 ms),
  `festas-stamp` desktop pt (11 ok alone). `map-caderneta` tablet en and pt
  failed because the tap landed on the Menu sheet while it slid in; the
  check now waits for `.tools-sheet.is-open` and the 0.28 s slide
  (`openToolsSheet`); re-run OK (30).
- Report `phase-1.json` (no `--zero` rows in Phase 1): 72 rows, 0 failed,
  12 skipped (`calendar-all`). Totals: `walk-all` outside 12;
  `walk-menu-all` over 15, outside 12; `guide-all` over 17, tiny 9,
  offscreen 6, outside 111; `map-guide-all` over 33, tiny 9, offscreen 12;
  `map-calendar-all` small 24, over 89, offscreen 21. Same faults as
  Phase 0 (the guide still floats; Phase 2 moves it).
- Budgets: check-walk 282 / 167 calls, all flags + 3 bots 285 / 170.
  Bundle gzip: main `index-*.js` 415 160 B (+8), css 21 845 (+0), festas
  4 758 + 2 249, caderneta 3 394 + 2 249, guide 6 689, hud 6 386 / 4 603.
- Screenshot (read): `/tmp/hud-p1/festas-find-guide.desktop.en.png` (the
  chip "G · Pick up" in `bc`).

## Phase 2 — F1, F3, F4: the guide in the HUD (2026-11-30)

Build served by `npx vite preview --port 5563 --outDir /tmp/hud-dist-p2`.

- Gate states `guide` and `map-guide` (+ `festas-find-guide`,
  `map-caderneta` with the new G4 assertion), 4 sizes × en, pt, ru, on the
  final build: 990 ok. `guide` 345 ok, `map-guide` 345 ok.
- Regression gate, default `GATE_STATES` with `guide` and `map-guide`:
  tablet + desktop 2300 ok; phones 2657 ok and 2 fails, both [4] on
  phone-l en: the en question chip "Where can I have a coffee in the
  centre?" (285 px) was wider than the guide sheet body, so no sideways
  scroll could bring it inside the viewport. Fix: the chip takes
  `max-width: 100%` and wraps. Re-run on the fixed build: the 990 above.
  `chat` 301 ok.
- Report `phase-2.json --zero guide-all`: 72 rows, 0 failed, 12 skipped
  (`calendar-all`, Phase 4); `--zero: guide-all clean` (exit 0). Totals:
  `walk-all` 0 faults, outside 0 (the `.guide-fab` is gone); `walk-menu-all`
  over 15 (F14, Phase 3), outside 0; `guide-all` 0; `map-guide-all` over
  161, offscreen 2 (report-only, G8: the Places list and header targets
  under the opaque sheet); `map-calendar-all` small 24, over 73, offscreen
  2 (Phase 4).
- The report's `offscreen` column now scrolls a target inside a scrolling
  container into view first, as the gate's [4] does (the question row
  scrolls sideways by design). Without it every `guide-all` row listed the
  second question chip, scrolled out of the row, as off screen.
- Budgets: check-walk 282 / 167 calls, all flags + 3 bots 285 / 170.
  Bundle gzip: main `index-*.js` 415 258 B (+98 on Phase 1), css 21 845,
  festas 4 758 + 2 248, caderneta 3 396 + 2 248, guide 7 382, hud
  6 415 / 4 603.
- Screenshots (read): `/tmp/hud-p2-final/guide-answer.phone-p.pt.png`
  (walk, full sheet), `guide-answer.phone-l.en.png` (walk, right panel),
  `map-guide-answer.desktop.ru.png` (map, "Показать на карте: Собор
  Браги"), `festas-find-guide.desktop.en.png` (chip, no floating button).

## Phase 3 — F5, F15, F8 (pill), F14 (menu) (2026-11-30)

Build served by `npx vite preview --port 5601 --outDir /tmp/hud-dist-p3`.

- Gate states `walk-menu` (extended) and `walk-menu-learn` (new), 4 sizes
  × en, pt, ru: 440 ok. `walk-menu`: Left-handed alone, no title, no
  note. `walk-menu-learn`: note, Play [Stamp book, Phrase book · 0],
  Settings [Left-handed]; one `.hud-menu-note` in the UI language; `tr`
  48 px wide; items ≥ 44 px on touch; the menu inside the viewport on
  phone-l with the last item reachable; `elementFromPoint` over every HUD
  target under the open menu lands in `#hud-menu`.
- Regression gate (default `GATE_STATES` plus `walk-menu-learn`): 5572 ok,
  3 fails: `learn` phone-l en, pt, ru, [5] coverage 46.1–46.3 % > 45 %
  with the errand sheet. Cause: the D7 mark lengthens the start banner,
  whose text goes to the toast when the errand sheet opens; the toast
  wraps to three lines on phone-l. Only the check's teleport reaches this:
  a walk to Dona Rosa outlasts the banner and the toast. `gateLearn` now
  waits for the banner and the toast to end before it walks (an
  assertion, not a skip). Re-run `learn`, 4 sizes: 705 ok; on the final
  build `learn` + `walk-menu-learn` at phone-l and desktop: 426 ok.
- `check-learn.mjs` (no `hud=2`), final build: all passed (189 ok). The
  D7 suffix is applied only under `hud` (see deviations), so the legacy
  bar title stays as before.
- Report `phase-3.json --zero guide-all,walk-menu-all`: 72 rows, 0
  failed, 12 skipped (`calendar-all`, Phase 4); `--zero: guide-all,
  walk-menu-all clean`. Change on phase-2.json: `walk-menu-all` over 15 →
  0 (the top-layer rule); every other total the same (`map-guide-all`
  over 161, offscreen 2; `map-calendar-all` small 24, over 73, offscreen 2).
- Budgets: check-walk 282 / 167 calls, all flags + 3 bots 285 / 170.
  Bundle gzip: main `index-*.js` 415 358 B (+100 on Phase 2), css 21 845,
  festas 4 758 + 2 247, caderneta 3 469 + 2 247 = 5 716 (limit 6 000),
  guide 7 382, learn 4 250 + 2 091, hud 6 857 / 4 753.
- Deviations: (1) the D7 suffix runs under `hud` only (`if (hud &&
  gate.mark)`): the spec's code had no `hud` test, which changed the
  legacy bar and failed `check-learn.mjs:266`; the spec says check-learn
  needs no change. (2) `openGuide` in check-hud also taps by
  `data-menu-id` (`guide`): its `nth-child` had the same fault as
  `openCadMenu`. (3) The `gateLearn` wait above.
- Screenshot (read): `/tmp/hud-p3/walk-menu-learn.phone-p.pt.png`.

## Phase 4 — the calendar as a HUD sheet (2026-11-30)

- `phase-4.json`: the Phase 0 report command with `--zero
  guide-all,walk-menu-all,calendar-all` (exit 0). `calendar-all` is now
  measured (72 rows, 0 skipped) with zero faults. `map-calendar-all`
  (report-only): over 26, offscreen 2; `map-guide-all`: over 78, offscreen 2.
- Report fix: `measure` judges overlaps on boxes clipped by scrolling
  ancestors. Before it, a calendar row below the sheet's fold counted as
  overlapping the walk-view button on phone-p (3 rows). The gate's probe
  already clipped. Earlier phase JSON files keep their recorded values.
- Menu fix (engine, generic): the HUD menu `max-height` subtracts `--sa-b`.
  The Phase 4 City row made the learn menu six rows; on phone-l the last
  item then sat inside the bottom inset ([4] failed in en, pt, ru).
- Budgets: check-walk 282 / 167 calls; all flags + 3 bots all passed.
  Bundle gzip: main js 415 552, css 22 027 (+376 B on Phase 3), hud 6 870 /
  4 753.
- Screenshots (read): `/tmp/hud-p4c/calendar-card.phone-l.en.png`,
  `/tmp/hud-p4c/map-calendar-list.phone-p.pt.png`,
  `/tmp/hud-p4c/walk-menu-learn.phone-p.pt.png`,
  `/tmp/hud-p4c/walk-menu-learn.desktop.ru.png`.

## Phase 5 — F7, F8: the phrase book feed and one footer per sheet (2026-11-30)

- `phase-5.json`: the Phase 0 report command with `--zero
  guide-all,walk-menu-all,calendar-all` (exit 0, 72 rows, 0 failed to load).
- Gate states `festas-find-learn` and `caderneta-learn` (new), and `[F7]` /
  `[F8]` assertions in `caderneta`, `map-caderneta`, `festas-find`, `learn`
  (book and card) and `calendar`: one `.hud-foot` per sheet; no
  `.cad-phrasebook` without `learn=1` or in map mode.
- Regression gate (default `GATE_STATES`), run as four parallel size runs:
  phone-p 1 887 ok, phone-l 1 653, tablet 1 522, desktop 1 525. Failures,
  each re-run alone and OK: `chat` phone-p pt and ru and the `chat` state of
  the parallel tablet and desktop runs (port 8790 is single-use; chat re-run
  alone at phone-p, tablet, desktop: 227 ok), `talk` phone-l en [12] 742 ms
  (31 ok), `festas-find` tablet en 0.5 s (27 ok).
- Bundle gzip -9 (Phase 5 vs the same tree at `b62a63d`): main js 419 681
  (+101 B), css 22 027 (0); `caderneta` 3 550 + `festas-store` 2 251 =
  5 801 B (was 5 718; limit 6 000); `festas` 4 863 + 2 251 = 7 114 B (limit
  12 000); `learn` 4 443 (+192) + `learn-core` 2 314 (+223); `hud` css 4 772
  (+19). The Phase 4 main-js figure (415 552) is not comparable: the play3
  merge raised the base to 419 580.
- Budgets: check-walk `--budget only` desktop 282 calls, phone 167; with
  `hud=2&learn=1&festas=1&unreviewed=1&social=1&guide=1` and 3 bots, phone
  170; both runs all passed. check-learn all passed.
- Fix of a gap found on the way: `hud.css` had no `.hud-foot` rule (Changes
  to the shell 7); it now has the one rule of the spec.
- Screenshots (read): `/tmp/hudint-shots2/phrasebook-fed.phone-p.pt.png`,
  `/tmp/hudint-shots2/caderneta-phrasebook.desktop.ru.png`.

## Phase 5a — Q9 spike (2026-11-30)

No app change. See [`q9.md`](q9.md). Cause: the shared sheet body keeps the
`scrollTop` of the sheet before it. Spec Rev. 6.

## Phase 6 — F12: the learn card (2026-11-30)

- `phase-6.json`: the Phase 0 report command with `--zero
  guide-all,walk-menu-all,calendar-all` (exit 0, 72 rows, 0 failed to load).
- The fix (cause in `q9.md`): `learn.js` `showPanel` sets the sheet body's
  `scrollTop = 0` on a new open or a new card or book; a same-card redraw
  keeps the scroll. `action.set({ sheet })` and the `sheet` rule in
  `pickAction` (Look drops out while sheet `learn` is open); the word and
  title in `var(--sans)`; no body Close button under `hud` (the sheet × is
  the one close control).
- Gate state `learn`: `learnCardF12` right after the card opens (scrollTop 0,
  the word and Listen inside the visible body, no Cormorant or Georgia
  font, one `.hud-sheet-close`, no `[data-learn=panel-close]`, action not
  `learn-look`), and again after a scrolled book was closed (the Q9 repro).
  The card is closed with the sheet ×.
- Regression gate, four parallel size runs: phone-p 1 967 ok, phone-l
  1 608, tablet 1 533, desktop 1 550. Load fails, each re-run alone and OK:
  `talk` phone-p and phone-l [12] (78 ok), `mission` desktop and tablet [7]
  banner (29 ok), `walk` tablet [7] and `map-caderneta` tablet (37 ok),
  `festas-stamp` phone-l ru (11 ok), `dress-natal` desktop en (73 ok); `chat`
  phone-l, tablet, desktop run alone (209 ok).
- Bundle gzip -9: main js 419 680 (-1 B on Phase 5), css 22 027; `hud` js
  6 890 (+18); `learn` js 4 520 (+77), css 1 376 (+10); `caderneta` 3 551 +
  2 251 = 5 802.
- Budgets: check-walk `--budget only` desktop 282, phone 167; all flags + 3
  bots desktop 285, phone 170; both all passed. check-learn all passed.
- Screenshots (read): before `/tmp/q9-spike/BEFORE-fix-phone-p-en.png` (the
  word hidden, Listen cut at the top), after
  `/tmp/q9-spike/AFTER-fix-phone-p-en.png`.

## Phase 8 — F13, F16, F18 and the final gate (2026-12-01)

Spec Rev. 7: hud-one-v1 is complete. Served by `npx vite preview --port 5601`.

- F16: `walk.js` reads `t('Карта')` under `hud` (`t('Наверх')` without it).
  `gateWalk` asserts `#hud .walk-exit` is Map, Mapa, Карта.
- F18: on touch, map Menu tools and `#tools-close` are 44 px; group titles
  are 12 px. State `map` at phone-p and phone-l asserts it (15 tools, min 44).
- F13: `html[data-hud] .callout-acts { flex-wrap: wrap; }`; the phone-l
  duplicate is deleted; phone-p compass offset 200 -> 284 px so the taller
  card (218 px) does not cover it. State `map-place` asserts "Walk there"
  inside `#callout` and the buttons at 44 px.
- G1 (game): `gateGame` compares `outside` names with `phase-0-game.json`.
- Gate run, states `map,map-place,walk,game` x 4 sizes x en, pt, ru: 809 ok
  and 2 fails (phone-p en, pt `map-place`: close button over the compass).
  After the compass fix `map-place` alone: 99 ok, 0 FAIL.
- Final gate: `--report --states walk-all,walk-menu-all,guide-all,map-guide-all,calendar-all,map-calendar-all
  --json docs/evidence/hud-one-v1/phase-8.json --zero walk-all,walk-menu-all,guide-all,calendar-all`:
  72 rows, 0 failed to load, `--zero` clean, exit 0. Map `-all` rows are
  report-only (map-guide-all `over` 1-12, map-calendar-all `over` 1-3).
- Regression subset (phone-p, desktop x en, pt, ru: walk-menu, map-guide,
  map-calendar, guide, calendar, walk-place, mission): 1 032 ok, 0 FAIL.
  `chat` phone-p alone: 113 ok.
- Budgets: check-walk `--budget only` desktop 282, phone 167; all flags + 3
  bots phone 170; all passed. Bundle gzip -9: main js 420 302, css 22 130,
  hud js 7 301, hud css 4 840.
- Screenshots (read), copies in `phase-8/` (untracked, `docs/` is ignored):
  `walk.phone-p.pt.png`, `walk.desktop.ru.png`, `map-menu.phone-p.pt.png`,
  `map-place.phone-l.en.png`.
- Not done by this spec: `hud_default`. The owner's phone test comes first.
