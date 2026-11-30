# Goldfish Review Report, round 3

**Target:** `docs/specs/play-mobile-v3-phase-3.md` (Rev. 3), checked together with `docs/specs/play-mobile-v3-phase-2.md` (Rev. 3). Cross-spec findings appear in both round-3 reports.

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `design_critic` (standard: feature-spec-standard) | completed |
| `implementation_readiness` (standard: implementation-readiness-standard) | completed |
| `codebase_details` (no standard) | completed |

Settled lists applied: Phase 2 and Phase 3 round 1 and 2 resolutions. Owner decision (X <= 8 463 B replaces the parent's 6 000 B) not reported.

**Counts for this spec:** 2 Blocker, 3 Major, 8 Nit. 2 repeats settled (not counted). **Clean: no.**
REOPENED: the phone-p grid-width Blocker (repeat of Phase 3 round 2 `design_critic-2-1`, FIXED).

## Prioritized Findings

### phone-p sheet width is wrong, so the pinned grid numbers are wrong - Severity: Blocker - REOPENED
* **Reviewer Lens:** `implementation_readiness-3-1`, `codebase_details-3-1`, `design_critic-3-1`
* **Affected Scope:** lines 220-231 (grid table), 491 (Gate 3 step 4), 514 (P3-R2)
* **Discrepancy Description:** B derives phone-p as viewport minus 24 = 366 px (`hud.css:243-247`). The Mochila opens with `height: 'full'`, and `hud.css:249` (`.hud-sheet[data-height='full'] { ... left: 0; right: 0; ... }`, verified by the synthesizer) overrides the side margins. The sheet is 390 px, so W = 356. Plain slots: 5 columns at 64.8 px, not 4 at 77.0 px. Captioned slots: 3 columns at 113.3 px, not 105.3. P3-R2 "8 rows of 4" becomes 6 rows of 5. The 320 px note changes too (W = 286; 4 plain columns at 65.5 px, 3 captioned at 90 px). The phone-l (288), tablet (328) and desktop (340) rows are correct.
* **Rationale & Recommendation:** REOPENED against the round-2 grid Blocker. Gate step 4 fails on its own numbers at the first run. Re-derive the phone-p row from `data-height='full'` and update the table, step 4 and P3-R2.

### Icon warn breaks `dressing.test.mjs` under `--strict` (cross-spec) - Severity: Blocker
* **Reviewer Lens:** `implementation_readiness-3-2`
* **Affected Scope:** lines 73 (P3-D9), 393-404 (icon rule), 432-455 (Files allowlist), 480-481 (Gates 1-2); A line 410
* **Discrepancy Description:** `scripts/dressing.test.mjs:507` and `:512` run `check-play3.mjs --strict` and assert exit 0. Line 404 makes a missing icon file a warn that `--strict` turns into exit 1. Until the 32 images exist, those assertions fail, and Gate 1 needs `npm test` green. The Files table (the full write allowlist) omits `dressing.test.mjs`. (Verified by the synthesizer.)
* **Rationale & Recommendation:** Make the missing-file case a notice until Phase 11, or add the test to Files with new assertions. Qualify A line 410 as "Phase 2 only".

### Icon-rule hook into `check-play3.mjs` unspecified (cross-spec) - Severity: Major
* **Reviewer Lens:** `implementation_readiness-3-3`
* **Affected Scope:** lines 393, 404; A adapter and pinned `summary`
* **Discrepancy Description:** The rule "runs after the `mochila.json` check", but the `FILES` loop (`check-play3.mjs:85-109`) takes `{ errors, warnings, notices, summary }` per checker. Undecided: fold into A's adapter or run after the loop; how its warns reach `warnCount`; whether a missing `assets/mochila/` is an error or an empty set.
* **Rationale & Recommendation:** State the call site and the warn path. Keep A's `summary` as written, or change both specs.

### Second `play3-off` pass cannot repeat the same asserts (cross-spec) - Severity: Major
* **Reviewer Lens:** `design_critic-3-2`
* **Affected Scope:** lines 468 (check-hud row 8), 504 (Gate 6); A lines 402, 428
* **Discrepancy Description:** Under `&play3=dress` the dressing data and chunk load by design, so the regex `/\/(dressing|mochila)/` fails. `window.__braga.play3 === undefined` (`check-hud.mjs:2277`) also fails, since `debug.play3` exists when `play3.size > 0` (`main.js:160`). B says "the same four asserts".
* **Rationale & Recommendation:** Name the mochila-only asserts for the dress pass and say which existing asserts are skipped.

### `doc.books` has no rule; B indexes it by position (cross-spec) - Severity: Major
* **Reviewer Lens:** `codebase_details-3-3`
* **Affected Scope:** lines 186, 202-208; A lines 209, 262-278
* **Discrepancy Description:** B reads `model.books[0]` (Caderneta) and `[1]` (Guia). No Phase 2 rule M1-M14 pins the three ids, their order or the shape, and A's model section does not say `model.books` follows `doc.books` order.
* **Rationale & Recommendation:** Add the rule in A, or look books up by id in B.

### `festasEmit` mapping described incompletely - Severity: Nit
* **Reviewer Lens:** `implementation_readiness-3-4`, `codebase_details-3-5`
* **Affected Scope:** line 166
* **Discrepancy Description:** `main.js:169` also maps `d.daily` to `route` (`d.set ?? d.daily`) and `d.attempt` to `attempt`. The `mochila_open` assertions still hold.
* **Rationale & Recommendation:** Fix the wording.

### Pointers duplicate across the two specs; 6 000 B location misnamed (cross-spec) - Severity: Nit
* **Reviewer Lens:** `implementation_readiness-3-5`, `codebase_details-3-4`, `codebase_details-3-6`
* **Affected Scope:** lines 346, 349, 524, 536-541 (pointers 2, 9, 11); A pointers 8, 10, 13
* **Discrepancy Description:** Both specs add parent pointers for the same facts, with different numbering. The 6 000 B text is in the Chunk budgets text (`play-mobile-v3.md:926`) and rows 1093-1094, not in a "Limits row".
* **Rationale & Recommendation:** Name one owner per pointer and the real locations.

### X formula can exceed its cap (cross-spec) - Severity: Nit
* **Reviewer Lens:** `implementation_readiness-3-6`
* **Affected Scope:** line 349
* **Discrepancy Description:** With A's 3 349 B core + store ceiling, X could compute to about 9 468 B, above 8 463 B.
* **Rationale & Recommendation:** Add one line: the cap shrinks the sheet's share; the 3 349 B ceiling is not a free allowance.

### Stale `ui.open_caderneta` in "Null sources" - Severity: Nit
* **Reviewer Lens:** `design_critic-3-4`
* **Affected Scope:** line 249
* **Discrepancy Description:** The text says a disabled Caderneta press shows `ui.open_caderneta`. P3-D4, the Books table, Gate 3 step 6 and pointer 12 say `ui.no_caderneta`.
* **Rationale & Recommendation:** Change to `ui.no_caderneta`.

### `mochila_open` carrying the section in `type` is missing from the pointer list - Severity: Nit
* **Reviewer Lens:** `design_critic-3-5`
* **Affected Scope:** lines 164-166, 535-537; parent `play-mobile-v3.md:614`
* **Discrepancy Description:** The parent says the section travels in `stop`. B uses `type`, with `route` and `stop` null. No pointer in A or B records this difference.
* **Rationale & Recommendation:** Add a pointer line.

### Cut-list item naming `books` icons saves nothing (cross-spec) - Severity: Nit
* **Reviewer Lens:** `design_critic-3-6`
* **Affected Scope:** line 350; A line 456
* **Discrepancy Description:** `model.books` has no icon field. B's item 4 (`finds[].icon`) is correct; A's item 2 is not.
* **Rationale & Recommendation:** Fix A, or state the saving.

### Files allowlist omits evidence files written by the gates - Severity: Nit
* **Reviewer Lens:** `design_critic-3-7`
* **Affected Scope:** lines 450-455 versus 506-507
* **Discrepancy Description:** The table lists `phase-3.json` and `shots/mochila.*.png`. Gate 8 also writes `phase-3-walk-<pair>-<ref|play3>.txt`, and Gate 4 writes `map-mochila` screenshots.
* **Rationale & Recommendation:** Add the paths, or say they sit under `docs/evidence/`.

### `sw.js` line cite is off - Severity: Nit
* **Reviewer Lens:** `design_critic-3-8` (part b)
* **Affected Scope:** line 317
* **Discrepancy Description:** `cacheFirst` is at `sw.js:47-54`, not `44-51`. The claim holds: no `ignoreSearch` on the cache-first path.
* **Rationale & Recommendation:** Fix the cite or anchor it by symbol.

## Settled (not counted)

* `design_critic-3-8` (a): `ui.no_learn` text on `/play` in map mode. Repeats CONTESTED `design_critic-1-4` at the same scope.
* `design_critic-3-8` (c): owner-chat attribution without a link in P3-D9. Repeats the contested part of `design_critic-2-4` at the same scope.
