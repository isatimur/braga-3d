# Goldfish Review Report, round 3

**Target:** `docs/specs/play-mobile-v3-phase-2.md` (Rev. 3), checked together with `docs/specs/play-mobile-v3-phase-3.md` (Rev. 3). Cross-spec findings appear in both round-3 reports.

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `design_critic` (standard: feature-spec-standard) | completed |
| `implementation_readiness` (standard: implementation-readiness-standard) | completed |
| `codebase_details` (no standard) | completed |

Settled lists applied: Phase 2 and Phase 3 round 1 and 2 resolutions. Owner decision (X <= 8 463 B replaces the parent's 6 000 B) not reported.

**Counts for this spec:** 1 Blocker, 4 Major, 3 Nit. 0 settled in this spec. **Clean: no.**
REOPENED: `codebase_details-3-2` (repeat of Phase 2 round 1 F11, FIXED).

Reviewers agree A and B match on: 12 `ui` keys (B uses 9), 34 icon ids and 32 images, 10 badge families, `setVisitGuard` wiring, `icon_v`, byte arithmetic (2 576 x 1.3 = 3 349; 847 x 1.3 = 1 101; (2 576 + 3 468 + 466) x 1.3 = 8 463), file ownership.

## Prioritized Findings

### Icon warn breaks `dressing.test.mjs` under `--strict` (cross-spec) - Severity: Blocker
* **Reviewer Lens:** `implementation_readiness-3-2`
* **Affected Scope:** A line 410 (says `dressing.test.mjs` "does not change", `--strict` exits 0); B lines 73 (P3-D9), 393-404 (icon rule), 432-455 (Files allowlist), 480-481 (Gates 1-2)
* **Discrepancy Description:** `scripts/dressing.test.mjs:507` and `:512` run `check-play3.mjs --strict` and assert exit 0 (dates 2027-10-01 and 2026-11-30). B line 404 makes a missing-icon file a warn that `--strict` turns into exit 1. Until the 32 images exist, those two assertions fail, and Gate 1 needs `npm test` green. B's Files table (the full write allowlist) does not list `dressing.test.mjs`. A's claim holds for Phase 2 only. (Verified by the synthesizer in `dressing.test.mjs` and B line 404.)
* **Rationale & Recommendation:** Decide it in the spec. Make the missing-file case a notice until Phase 11 (as A's M10 does), or add the test to B's Files with new assertions. Qualify A line 410 as "Phase 2 only".

### Gate 5 "empty grep of `mochila`" cannot pass on main - Severity: Major - REOPENED
* **Reviewer Lens:** `codebase_details-3-2`, `design_critic-3-3`
* **Affected Scope:** A line 429 (Gates item 5)
* **Discrepancy Description:** The gate records "an empty `grep -n mochila src/main.js src/hud.js`". `src/main.js:124` already holds `PLAY3_PARTS = ['dress', 'mochila', ...]`.
* **Rationale & Recommendation:** REOPENED against round 1 F11, whose fix wrote this diff criterion. Say "no new match; the one baseline hit is `PLAY3_PARTS`", or compare the count with main's count of 1.

### `doc.books` has no rule; B indexes it by position - Severity: Major (cross-spec)
* **Reviewer Lens:** `codebase_details-3-3`
* **Affected Scope:** A lines 209, 262-278 (model, M1-M14); B lines 186, 202-208
* **Discrepancy Description:** A says "3 books" and lists `id: 'caderneta' | 'guia' | 'mapa'`, but no rule M1-M14 pins the three ids, their order, or the shape. A's model section does not say `model.books` follows `doc.books` order. B reads `model.books[0]` as Caderneta and `[1]` as Guia.
* **Rationale & Recommendation:** Add a rule (exact ids and order) and state the model order in A, or have B look books up by id.

### Icon-rule hook into `check-play3.mjs` unspecified (cross-spec) - Severity: Major
* **Reviewer Lens:** `implementation_readiness-3-3`
* **Affected Scope:** B lines 393, 404; A adapter (`checkMochila` returns `warnings: []` and a pinned `summary`)
* **Discrepancy Description:** B says the icon rule "runs after the `mochila.json` check". The script's `FILES` loop (`check-play3.mjs:85-109`) takes `{ errors, warnings, notices, summary }` from each checker. It is undecided whether the rule folds into A's adapter or runs after the loop, how its warns reach `warnCount` for `--strict`, and whether a missing `assets/mochila/` is an error or an empty set. A's pinned `summary` string constrains the choice.
* **Rationale & Recommendation:** State the call site and the warn path. Keep A's `summary` as written, or change both specs.

### Second `play3-off` pass cannot repeat the same asserts (cross-spec) - Severity: Major
* **Reviewer Lens:** `design_critic-3-2`
* **Affected Scope:** A lines 402, 428 (regex `/\/(dressing|mochila)/`); B lines 468, 504 (Gate 6)
* **Discrepancy Description:** With `&play3=dress` the dressing data and chunk load by design, so A's regex fails. The assert `window.__braga.play3 === undefined` (`check-hud.mjs:2277`) also fails, because `debug.play3` exists when `play3.size > 0` (`main.js:160`). B says the second pass runs "the same four asserts".
* **Rationale & Recommendation:** Name the mochila-only asserts for the dress pass (no `/\/mochila/` request, `#mochila-toggle` null, no menu item, KeyB opens nothing). Say which existing asserts are skipped.

### Pointers duplicate across the two specs, and the 6 000 B figure is named wrongly - Severity: Nit
* **Reviewer Lens:** `implementation_readiness-3-5`, `codebase_details-3-4`, `codebase_details-3-6`
* **Affected Scope:** A lines 471, 480 (pointers 8, 10, 13); B lines 346, 349, 524, 536 (pointers 2, 9, 11)
* **Discrepancy Description:** A and B both add parent pointers for icons as images, the visit guard and the limit. Nothing says which file owns each, or whose wording wins. Both call the figure the parent "Limits row"; the 6 000 B text sits in the Chunk budgets text (`play-mobile-v3.md:926`) and phase rows 1093-1094, not in the Limits table (1018-1032).
* **Rationale & Recommendation:** Name one owner per pointer and the real parent locations.

### Cut-list item "drop `books` icons" saves nothing - Severity: Nit
* **Reviewer Lens:** `design_critic-3-6`
* **Affected Scope:** A line 456 (cut-list item 2); B line 350 (item 4)
* **Discrepancy Description:** `model.books` is `{id, avail, count}` with no icon field, in the contract and in the stand-in.
* **Rationale & Recommendation:** Drop `books` from the cut, or state the saving.

### X formula can exceed its cap - Severity: Nit
* **Reviewer Lens:** `implementation_readiness-3-6`
* **Affected Scope:** A (ceiling 3 349 B for core + store); B line 349
* **Discrepancy Description:** The real core + store may reach 3 349 B. With the Caderneta stand-in, X could compute to about 9 468 B, above the 8 463 B cap, so the cap silently shrinks the sheet's share.
* **Rationale & Recommendation:** Add one line saying the 3 349 B ceiling is not a free allowance.

## Settled (not counted)

None in this spec. See the Phase 3 report for two settled repeats.
