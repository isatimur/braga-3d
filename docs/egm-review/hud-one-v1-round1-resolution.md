# EGM round 1 — resolution log

**Target:** [`docs/specs/hud-one-v1.md`](../specs/hud-one-v1.md), now Rev. 2.
**Findings:** [`hud-one-v1-round1.md`](hud-one-v1-round1.md) (5 Blockers, 30 Majors, 21 Nits).
**Date:** 2026-11-30.

I checked each finding against the code on `feat/hud-integration` (bea9718)
before I fixed it. Bundle baselines come from a fresh `npx vite build` and
`gzip -9`.

## Counts

| Severity | Fixed | Contested |
| --- | --- | --- |
| Blocker | 5 | 0 |
| Major | 30 | 0 |
| Nit | 21 | 0 |

Two findings hold in full but have one sub-claim that the code does not
support. They are marked "FIXED, sub-claim contested".

## Defaults taken (owner: "don't ask, take defaults")

Each one is written into the spec's Open Questions, with its options.

*   D3 (changed): the guide has no key in walk. G (by `e.code`) opens it in
    map mode only, under `hud`. "/" is rejected.
*   D7 (changed): the pill leaves `tr`. The mark is one menu note, one
    footer per sheet, and a suffix on the learn mission's own lines (the
    learn-v1 rule, `learn-v1.md:100`).
*   D9 (new): "Go there" hides in walk mode. It stays in map mode.
*   D10 (new): no guide item in game mode.
*   D11 (new): the phrase book gets find words and the words of done word
    dailies, the same list as the Caderneta "Words" section.
*   G4 narrowed: guide and calendar sheets open from the walk menu and the
    map Menu; no sheet survives a mode change (`setMode`, `hud.js:582`).
    `SHEET_MODES` gets no entry.
*   Rev. 1 shell change 5 ("game-opened sheets wait", tappable "Show"
    toast) is dropped to Non-Goals.

## Blockers

| Id | Result | Where / why |
| --- | --- | --- |
| structural-1-1 | FIXED | New H2 "Risks & Mitigations" (R1–R14) with a rollback rule and a "Depends on" column per phase. Q9 and Q10 link to R9 and Phase 0. |
| design_critic-1-1 | FIXED | D9: "Go there" is drawn only in map mode (The calendar; CUJ 3; CUJ 6 covers the map path). `goThere` (`main.js:1272`) and `cal?.close` on walk entry (`main.js:1508`) stay; `main.js:2408` is in the Phase 4 file list. Gate states `calendar` and `map-calendar` assert both. |
| implementation_readiness-1-1 | FIXED, sub-claim contested | Content joins › Words: keys `f:<set>/<find>` and `w:<word id>`; `syncWords` adds them to the `known` Set that `createStore` holds; "level 1" is box 0, shown as "Box 1" (`learn.js:196`); display and audio from the fed `line`; dedupe by `pt`; CUJ 4 rewritten (the menu count is due cards, so it does not change). Caderneta Words without learn: no button. Contested sub-claim: `migrateSave` does not drop unknown keys; it keeps them (`learn-core.js:168-172`, "keys not in known stay"). |
| implementation_readiness-1-2 | FIXED | Pull, not push: `festas.words()` read through `store.read()`; learn pulls on start (backfill) and on a `main.js` nudge after `festa_find` (find) and `daily_done` (word), and when festas resolves. `main.js` is in Phase 5. Alternatives weighs push against pull. |
| codebase_details-1-1 | FIXED | Principle lists the real API (`open`, `close`, `say`, `status`, …). No sheet registry: `hud.open` takes any id. `SHEET_MODES` unchanged; G4 narrowed to match `setMode`. The `auto` option is dropped (Non-Goals). |

## Majors

| Id | Result | Where / why |
| --- | --- | --- |
| structural-1-2 | FIXED | Problem Statement: F1–F21 table with a phase per row. F19 is a Non-Goal with a reason; F14 is in Phase 3. |
| structural-1-3 | FIXED | G6 and D5: "one phrase book fed by two sources", used everywhere. |
| structural-1-4 | FIXED | Alternatives: D1 options, D4 "nothing", D5 two lists, D7 keep the pill, D8 tappable tags, `br` on a fine pointer, push vs pull, "/", "?", Shift+G, a free letter, a "+n" button, multi-mode `SHEET_MODES`, D9 options. |
| structural-1-5 | FIXED | CUJ 6 (map Menu › In the city on phone-p). G8 cites play-mobile-v1 §1.1 and `check-hud.mjs:89-150`. |
| design_critic-1-2 | FIXED | G1 narrowed to interactive nodes; `pointer-events: none` layers (`.social-root`, `.social-tags`, `.learn-root`) are allowed. Phase 0 adds the `outside` measure. |
| design_critic-1-3 | FIXED | G2 reworded to walk mode and the shown action; game mode sets no action (`game-hud.js`). F19 is a Non-Goal; F14 is in Phase 3 (menu max-height and scroll). |
| design_critic-1-4 | FIXED, sub-claim contested | D3: no guide key in walk; G by `e.code` in map only, `!e.defaultPrevented`. Keys table names each listener. Contested sub-claim: the "Гид (G)" titles (`guide.js:113`, `:117`) sit on the floating button (gone under `hud`) and the map tool, where G still works, so they stay true. |
| design_critic-1-5 | FIXED | Dropped to Non-Goals with the reason: the only automatic opener in walk is the festa card, after the player's own press. |
| design_critic-1-6 | FIXED | Shell change 6: `objectiveMore` defines "more" (other live kinds); the mark is a non-interactive span; the chip tap is the item's `onTap`, else `onMore`; `objective.onMore` wired by `festas.js`; Caderneta section `week`. Phase 7 gate asserts ≥ 44 px. |
| design_critic-1-7 | FIXED | Map mode: `onSheet` + `closeOthers`; `select`, `openRoute` and the search close the HUD sheet. Gate states `map-guide`, `map-calendar` open the Sé place card first. |
| design_critic-1-8 | FIXED | G7: phone-l baseline in Phase 0 (`phone-l` profile, report only), 5 % rule per phase, limit recorded in Phase 8. |
| implementation_readiness-1-3 | FIXED | `chipFor(a)` in `hud-core.js` with tests (Phase 1). |
| implementation_readiness-1-4 | FIXED | CUJ 1: 2 m, under `PICK_M = 2.5`. |
| implementation_readiness-1-5 | FIXED | The guide section: `main.js:2539` passes `hud` and `getMode`; menu item modes `['walk']`; the guide's Esc returns under `hud`; "Show on map" not drawn in walk; CSS scoped to `.guide-sheet`. |
| implementation_readiness-1-6 | FIXED | Phase 2: coverage per size through `sheetPass` (`check-hud.mjs:771`). |
| implementation_readiness-1-7 | FIXED | Phase 0 extends `--report`, `REPORT_STATES` and `GATE_STATES`; keeps port 8790 with its busy check; stub by `page.route` with the `api/guide.js:8` shape; F1–F9. |
| implementation_readiness-1-8 | FIXED | Phase 3 callers table (Left-handed in `hud.js:540`, `game-hud.js:247-248`, `walk.js:499`), default group `settings`, `order`, titles, icons, `menuModel(items, mode)`. |
| implementation_readiness-1-9 | FIXED | Shell change 3: `menu.note(key, text)`, one line, callers `learn` and `festas`, text in Strings. |
| implementation_readiness-1-10 | FIXED | Review mark section and shell change 7: `.hud-foot`, the shared string, the condition per sheet, one per sheet (Caderneta change named). |
| implementation_readiness-1-11 | FIXED | Content joins: injected `count`, `openFor`, `hasDate`, `openCalendar`, `openAt`, `openPhraseBook`, `hasPhraseBook`; several sets on one id are summed; quiet sets add nothing; no static `festas-store` import. |
| implementation_readiness-1-12 | FIXED | The calendar section: `src/calendar-ui.js`, dynamic import, `main.js:2408` passes `hud`; empty calendar: no tool, no item. |
| implementation_readiness-1-13 | FIXED | Social section: `social-avatars.js` builds `<div>` tags, no tab stop, no `onTag`; `onLayout` + `onSheet` + `ResizeObserver`; Chat icon SVG given. |
| implementation_readiness-1-14 | FIXED | Strings table (`src/locales/ui.js`, ru key → pt-PT, en). Exit label at `walk.js:469`. Reused keys cited. |
| implementation_readiness-1-15 | FIXED | Phase 5a: a time-boxed Q9 spike with three testable causes; the fix is Phase 6; content joins stay in Phase 5. |
| implementation_readiness-1-16 | FIXED | Budgets: baseline table and the gzip -9 command. |
| implementation_readiness-1-17 | FIXED | Phase gates: regression gate, the phase's own states, all-flags states in `--report` until Phase 8. |
| codebase_details-1-2 | FIXED | CUJ 2 lists which slots hide per `hud.css:260-264`; `tr` stays. |
| codebase_details-1-3 | FIXED | Keys table with real action ids and every listener (V, movement, Escape, game keys, social M and Enter); `keyClashes` signature and caller; the table is test data, not run-time enforcement. |
| codebase_details-1-4 | FIXED | Shell change 5: `action.set({ sheet })` and the `pickAction` rule, with tests (Phase 6). |
| codebase_details-1-5 | FIXED | Engine rule section: only generic options go into `hud.js`, `hud-core.js`, `hud.css`; the key table, group choices, footer text and sheet ids stay in features, `main.js` and the checks. |

## Nits

| Id | Result | Where / why |
| --- | --- | --- |
| structural-1-6 | FIXED | Headings renamed "Problem Statement" and "Proposed Architecture". |
| structural-1-7 | FIXED | F8 (pill) in Phase 3, F8 (footers) in Phase 5. |
| structural-1-8 | FIXED | Phase 0 expects F1–F9, as the audit. |
| structural-1-9 | FIXED | Each phase has one "Why" line. |
| structural-1-10 | FIXED | Order starts with Phase 0. |
| structural-1-11 | FIXED | Links in the header; lasting evidence in `docs/evidence/hud-one-v1/`; "audit §3.4" wording; the "3.4.5" reference is gone. |
| structural-1-12 | FIXED | Fence tagged `text`; group names in full. |
| structural-1-13 | FIXED | CUJ 1 "When" is a click on the chip or G; CUJ 3 "Given" is the find count it uses. |
| structural-1-14 | FIXED | Rev. 2 and a change log; the Edit/Write process note is gone; every rejection states its reason. |
| design_critic-1-9 | FIXED | Diagram says "one sheet". |
| design_critic-1-10 | FIXED | Guide and calendar sheet CSS scoped to `.guide-sheet` / `.calendar-sheet`; legacy rules unchanged. |
| design_critic-1-11 | FIXED | Review mark section: the suffix on the learn mission lines keeps the learn-v1 rule without the pill. |
| design_critic-1-12 | FIXED | "by author" dropped; each bullet states the trade-off. |
| implementation_readiness-1-18 | FIXED | Stamp book is `caderneta.js:47` only; `festas.js` calls only `menu.note`. |
| implementation_readiness-1-19 | FIXED | Phase 1 lists `festas.js:39`, `:262`, `main.js:140`, `:1535`. |
| implementation_readiness-1-20 | FIXED | Phase 8: profile `phone-l`, key `walk["phone-l"]`, record solo (`--record` refuses `--query`, `check-walk.mjs:62`), pasted by a person. |
| implementation_readiness-1-21 | FIXED | Phase 5 and Phase 6 write out each assertion. |
| implementation_readiness-1-22 | FIXED | Phase 0 gives the `feature_list.json` fields (as `braga-065`). |
| codebase_details-1-6 | FIXED | Overview lists missions, the balcony coder, learn, festas, social, the game; routes only as a Caderneta section. |
| codebase_details-1-7 | FIXED | F10 row names `ICONS['mission-talk']` and `social.js:275`. |
| codebase_details-1-8 | FIXED | Map mode: `#hud-sheets` is in the page in every mode (`hud.js:136`); the Caderneta opens from its tools button. |

## Found during resolution (not in the review)

*   The Caderneta chunk has 353 B headroom (5 647 of 6 000 B with
    `festas-store`). Added as R10; Phase 5 measures it.
*   Existing checks select `.fc-foot`, `.learn-footer` and
    `.calendar-unreviewed`. The spec keeps those classes and adds
    `.hud-foot`.
*   One footer per Caderneta sheet changes play-mobile-v2 §3.8 ("a footer
    closes every festas section"). The spec says so; the existing check
    (`f.length >= 1`) still holds.

## Not resolved

*   Q9 (the learn card scroll) is still open by design: Phase 5a finds the
    cause and writes Rev. 3.
*   Q10 (the real guide answer layout) needs an API key. Phase 0 uses a stub.
