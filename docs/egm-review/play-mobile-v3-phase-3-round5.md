# Goldfish Review Report: round 5 (final), Phase 3

**Target:** `docs/specs/play-mobile-v3-phase-3.md` (Rev. 5), reviewed together with `docs/specs/play-mobile-v3-phase-2.md` (Rev. 5). Mode: REVIEW. Date: 2026-11-30.

No reviewer ran code. The three `hash01` pins, every gzip figure and the 1 025 B CSS figure were not re-measured. The ceiling arithmetic and the grid arithmetic (column counts and slot widths at every size) were recomputed by hand and hold. Owner decision X <= 8 463 B is settled and not raised. The two specs agree on every shared name, signature, count and pointer.

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `design_critic` (egm:egm-design) | completed |
| `implementation_readiness` (egm:egm-implementation-readiness) | completed |
| `codebase_details` (egm:egm-codebase-details) | completed |

## Counts (unsettled)

Blocker 0. Major 0. Nit 12. Settled repeats, not counted: 1 (listed at the end). REOPENED: none.

Clean: **yes** (no unsettled Blocker or Major). One Phase 2 Major touches this spec by cross-reference only (P3-5-12).

## Prioritized Findings

### P3-5-1 Prerequisites and `check-play3` anchor - Severity: Nit
* **Reviewer Lens:** `design_critic` (R-5), `codebase_details` (N-1, N-6), `implementation_readiness` (R-10)
* **Affected Scope:** L15 (Prerequisites), L481 (check-play3 icon rule).
* **Discrepancy Description:** The `git ls-files` check lists five Phase 2 files and omits `src/mochila-check.js`, which the adapter calls through `mochilaErrors` and `mochilaNotices`. L481 says "`FILES`, lines 85-109". On main `FILES` is `check-play3.mjs:78-82` (`'mochila.json': null` at 80); the loop is 85-109. The default `iconsDir` ("`assets/mochila` under the repo root") has no pinned expression; the script has only `dataPath()` and `new URL('../…', import.meta.url)` at line 51.
* **Rationale & Recommendation:** Add the file to the check, fix the cite to 78-82, and pin the expression (for example `new URL('../assets/mochila', import.meta.url).pathname`) so `--icons` and `dressing.test.mjs` agree.

### P3-5-2 Russian accessible names lack the visible label - Severity: Nit
* **Reviewer Lens:** `design_critic` (R-4)
* **Affected Scope:** L191, L520 with the Phase 2 `ui` strings.
* **Discrepancy Description:** Visible captions are `Кадернета` and `Карта`. The aria-labels are "Открыть кадернету" and "Показать на карте". In ru the accessible name does not contain the visible label (WCAG 2.5.3). pt and en are fine.
* **Rationale & Recommendation:** Use a ru aria-label that contains the caption, or use the caption as the name.

### P3-5-3 `aria-pressed` on book slots; `span.mo-n` scope - Severity: Nit
* **Reviewer Lens:** `codebase_details` (N-5), `implementation_readiness` (R-8)
* **Affected Scope:** L191, L215, L231-234 (pinned markup), L280; Gate 3 step 5.
* **Discrepancy Description:** The markup puts `[aria-pressed]` on every `button.mo-slot`, books included. A book navigates and is not a toggle, so `aria-pressed` stays "false" and misleads assistive tech. `span.mo-n` appears "only when n > 1", but only souvenirs have an `n`.
* **Rationale & Recommendation:** Limit `aria-pressed` to souvenir, find, stamp, postcard and badge slots, in the markup and in step 5. Say `span.mo-n` is souvenir-only.

### P3-5-4 `ui.open_map` pt text differs from the existing row - Severity: Nit
* **Reviewer Lens:** `codebase_details` (N-3)
* **Affected Scope:** L520, L500; `src/locales/ui.js:275`.
* **Discrepancy Description:** `ui.open_map` pt is "Ver no mapa". The existing row for ru "Показать на карте" has pt "Mostrar no mapa". L500 says every string has one home.
* **Rationale & Recommendation:** Pick one pt text, or note it for the pt reviewer.

### P3-5-5 Build directory in the parent is stale - Severity: Nit
* **Reviewer Lens:** `codebase_details` (N-2), `implementation_readiness` (R-5)
* **Affected Scope:** L432, L434, L435; parent `play-mobile-v3.md:926`.
* **Discrepancy Description:** The spec gzips `dist/static` (`vite.config.js:80`). The parent says `dist/assets/`. No pointer carries the correction.
* **Rationale & Recommendation:** Add one pointer for the `dist/static` path.

### P3-5-6 Pointer numbers collide; no parent insertion point - Severity: Nit
* **Reviewer Lens:** `implementation_readiness` (R-4, R-5)
* **Affected Scope:** L435, L543, L625, L643, L654-658 against Phase 2 L449, L490.
* **Discrepancy Description:** B's "Pointer 9" is the 6 000 B figure. A's Pointer 9 is `normPt`/`glossaryPt`, and A's 6 000 B figure is Pointer 13. Neither spec names where in the parent the 15 pointers go.
* **Rationale & Recommendation:** Qualify the citations (B-P9, A-P13) or renumber. Name one parent section.

### P3-5-7 `SAVE_KEYS` wording in step 9 contradicts edit point 6 - Severity: Nit
* **Reviewer Lens:** `implementation_readiness` (R-2)
* **Affected Scope:** L558 (edit point 6), L615 (Gate 3 step 9).
* **Discrepancy Description:** Point 6 appends both `braga-learn-v1` and `braga-mochila-v1`. Step 9 says `SAVE_KEYS` "holds only `braga-mochila-v1`" and `braga-learn-v1` is not compared, so the learn key is read and never asserted. The `slice(0, 3)` check (`check-hud.mjs:1746`) is unaffected.
* **Rationale & Recommendation:** Drop the learn key or say why it is there. Reword "only" to "holds `braga-mochila-v1` but not `-bad`".

### P3-5-8 Empty-postcard `p.mo-where` condition is undefined - Severity: Nit
* **Reviewer Lens:** `implementation_readiness` (R-3)
* **Affected Scope:** L254, L288.
* **Discrepancy Description:** The line shows "only if it differs from the title (so no line today)". "The title" is undefined; the only candidate, `landmark.name`, is also the place value. The outcome is already no line.
* **Rationale & Recommendation:** Say "an empty postcard renders no `p.mo-where` in Phase 3". Delete "empty postcard when it applies" from the L254 row.

### P3-5-9 Source test can trip on comments - Severity: Nit
* **Reviewer Lens:** `implementation_readiness` (R-7)
* **Affected Scope:** L141, L167, L589.
* **Discrepancy Description:** The test greps `mochila.js` and `mochila-icons.js` for `localStorage`, `setItem` and `.update(`. The prose uses "store.update" and "localStorage". A builder who copies it into a comment fails the test.
* **Rationale & Recommendation:** Add one sentence: the files carry none of those strings, comments included.

### P3-5-10 Reused-strings list names unused rows - Severity: Nit
* **Reviewer Lens:** `implementation_readiness` (R-9)
* **Affected Scope:** L520.
* **Discrepancy Description:** "Existing rows reused" lists `Источник` and `Азулежу`. No element in the Body, Detail or Books tables uses either. The source link text is the host, and the shard slot uses `Найдено: {n}`.
* **Rationale & Recommendation:** Remove both, or say where each is used.

### P3-5-11 `onKey` anchor and quoted text - Severity: Nit
* **Reviewer Lens:** `implementation_readiness` (R-11)
* **Affected Scope:** L357 (Shell row 3).
* **Discrepancy Description:** The row anchors at `onKey (:594)`. The replaced statements are `hud.js:612-615`, on four lines. The quoted string is a one-line join.
* **Rationale & Recommendation:** Say "lines 612-615".

### P3-5-12 `palavras-100` hint, cross-reference to Phase 2 - Severity: Nit
* **Reviewer Lens:** `design_critic` (R-1, scope on this spec)
* **Affected Scope:** L598.
* **Discrepancy Description:** The badge text here follows Phase 2, where the badge looks unreachable (P2-5-1, Major). This spec only echoes it.
* **Rationale & Recommendation:** Resolve in Phase 2. Update L598 to match. No separate change here.

## Settled repeats (not counted)

* `design_critic` R-8 and `codebase_details` N-7 (L137-139, P3-D4): `ui.no_learn` shows on `/play` in map mode. This repeats CONTESTED `design_critic-1-4`. Same scope. Settled.
