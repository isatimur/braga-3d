# Goldfish Review Report: round 5 (final), Phase 2

**Target:** `docs/specs/play-mobile-v3-phase-2.md` (Rev. 5), reviewed together with `docs/specs/play-mobile-v3-phase-3.md` (Rev. 5). Mode: REVIEW. Date: 2026-11-30.

No reviewer ran code. The three `hash01` pins, every gzip figure and the stand-in `-bad` delta were not re-measured. The ceiling arithmetic (X <= 8 463 B, 3 349 B, 1 101 B) was recomputed by hand and holds. Owner decision X <= 8 463 B is settled and not raised.

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `design_critic` (egm:egm-design) | completed |
| `implementation_readiness` (egm:egm-implementation-readiness) | completed |
| `codebase_details` (egm:egm-codebase-details) | completed |

## Counts (unsettled)

Blocker 0. Major 2. Nit 8. Settled repeats, not counted: 1 (listed at the end). REOPENED: none.

Clean: **no** (two unsettled Majors).

## Prioritized Findings

### P2-5-1 `palavras-100` looks unreachable - Severity: Major
* **Reviewer Lens:** `design_critic` (design_critic-5-1)
* **Affected Scope:** `play-mobile-v3-phase-2.md` L186-193 (badge table, `palavras-100` sentence); also Phase 3 L598 and the Phase 2 badge hint table.
* **Discrepancy Description:** The rule is `words.have >= 100`. The spec says the badge "cannot be true before Phase 5 ... stays false, which is correct". That wording implies it becomes reachable after Phase 5. On the data the specs plan, the learn pool is 22 glossary entries plus 13 phrases in `data/learn.json`. Phase 5 adds the 10 festas finds, the 6 `festas.json` `words[]` and the 10 souvenir words. That is about 61 items. The assumption: `words.have` counts all learn items and Phase 5 adds no other feed.
* **Rationale & Recommendation:** The hint "Aprende 100 palavras" promises a badge the product cannot award. State which phase or content takes the pool past 100, lower `n`, or record "unreachable by design until content X".

### P2-5-2 `souvenirWords` real-data test breaks in Phase 5 with no owner - Severity: Major
* **Reviewer Lens:** `implementation_readiness` (implementation_readiness-5-1)
* **Affected Scope:** `play-mobile-v3-phase-2.md` L56 (P2-D6, "of the 12 words exactly those two match ... so 10 remain") and L429 (Gate 1 `souvenirWords` case); Pointers 9 and 12.
* **Discrepancy Description:** The Gate 1 test runs on the real `festas.json` and the real `learn.json` glossary and asserts 10 entries. The parent (`play-mobile-v3.md:710-714`, Phase 5) adds `o galão`, `o pastel`, `a fartura`, `o manjerico`, `a árvore de Natal`, `o mercado de Natal` and `a pista de gelo` to the glossary. After Phase 5 the real-data result is about 3, so the Phase 2 test goes red. No pointer names who edits it. Phase 3 is unaffected.
* **Rationale & Recommendation:** The design (the caller passes `glossaryPt`) is sound. Run the case against a fixture glossary frozen at today's 22-entry shape, or state that Phase 5 owns the count change and add that to Pointer 9 or 12. Soften "10 remain" to "10 on today's data".

### P2-5-3 `sorte.years` key bound differs from the writers - Severity: Nit
* **Reviewer Lens:** `design_critic` (R-2), `codebase_details` (N-4), `implementation_readiness` (R-6)
* **Affected Scope:** L130 against L125, L143-144.
* **Discrepancy Description:** Cleaning keeps `sorte.years[y]` for any four-digit key. `sorteTap`, `grant` and `items.years` accept only 2000-2999 (`yearOk`). A hand-edited `"1999"` or `"0000"` survives and yields a badge `sao-joao-1999` that no writer can create. The stand-in agrees with L130.
* **Rationale & Recommendation:** Apply `yearOk(Number(y))` to the `sorte.years` row. Update the stand-in to match.

### P2-5-4 Non-Goals says Phase 3 "makes" icons - Severity: Nit
* **Reviewer Lens:** `design_critic` (R-3)
* **Affected Scope:** L41 against Phase 3 L60, L541.
* **Discrepancy Description:** A says Phase 3 "lists and makes" the icon images. Phase 3 only lists them. The owner makes them after Phase 3 passes.
* **Rationale & Recommendation:** Change A to "lists; the owner makes them later".

### P2-5-5 `finds[].icon` is dead on arrival; cut 3 breaks model claims - Severity: Nit
* **Reviewer Lens:** `design_critic` (R-6)
* **Affected Scope:** L159, L466 (cuts 2 and 3).
* **Discrepancy Description:** `finds[].icon` is in the model from day one. Phase 3 never reads it and no consumer is named, yet it is second on the cut list. Cut 3 (plain integer `years`) lets duplicates and unsorted years through. That breaks "years ascending" and `n = max(1, years.length)`.
* **Rationale & Recommendation:** Drop `finds[].icon` now. Make cut 3 say what it breaks, or dedupe in `badgesFor`.

### P2-5-6 `bolo-rei` hint omits the season - Severity: Nit
* **Reviewer Lens:** `design_critic` (R-7)
* **Affected Scope:** L377 (hint table).
* **Discrepancy Description:** The hint is "Faz a tarefa da palavra «bolo-rei» na Caderneta". In `festas.json` that daily word has `calendar_id: braga-e-natal` and exists only in the Natal window (2026-12-01 to 2027-01-10). The Natal and São João hints name the season.
* **Rationale & Recommendation:** Add "no Natal".

### P2-5-7 P2-D9 says "installer" for Phase 11 - Severity: Nit
* **Reviewer Lens:** `codebase_details` (N-8)
* **Affected Scope:** L59, L63.
* **Discrepancy Description:** P2-D9 says each installer calls `setVisitGuard`, then lists Phase 11, which has no installer. The Phase 11 paragraph resolves it (the grant runs in `createPlay3Walk`, the Phase 4 installer; parent `:538`), but the first sentence reads as a contradiction.
* **Rationale & Recommendation:** Add a one-clause pointer ("Phase 11 goes through the Phase 4 installer").

### P2-5-8 `ui.open_map` pt text differs from the existing row - Severity: Nit
* **Reviewer Lens:** `codebase_details` (N-3)
* **Affected Scope:** L299 against Phase 3 L520, L500; `src/locales/ui.js:275`.
* **Discrepancy Description:** `ui.open_map` pt is "Ver no mapa". The existing row for ru "Показать на карте" has pt "Mostrar no mapa". One ru source gets two pt renderings, while Phase 3 L500 says every string has one home.
* **Rationale & Recommendation:** Pick one pt text, or note the difference for the pt reviewer.

### P2-5-9 Build directory in the parent is stale - Severity: Nit
* **Reviewer Lens:** `codebase_details` (N-2), `implementation_readiness` (R-5)
* **Affected Scope:** L447, L450 (and Phase 3 L432-435); parent `play-mobile-v3.md:926`.
* **Discrepancy Description:** Both specs gzip files in `dist/static` and call it the parent's Chunk budgets command. The parent says `dist/assets/`. The code says `dist/static` (`vite.config.js:80`). The specs are right and carry no correction pointer. Other parent text the specs contradict (`:322`, `:1042` stale `hud.js:536` signature and learn `api`; `:535` `installMochila` options) has none either.
* **Rationale & Recommendation:** Add one pointer for the `dist/static` path and name one parent section where all pointers go.

### P2-5-10 Pointer numbers collide across the two specs - Severity: Nit
* **Reviewer Lens:** `implementation_readiness` (R-4, R-5)
* **Affected Scope:** L414, L488-493 (A Pointer 9 = `normPt`/`glossaryPt`; A Pointer 13 = the 6 000 B figure) against Phase 3 L435, L625, L643 ("Pointer 9" = the 6 000 B figure).
* **Discrepancy Description:** Unqualified "Pointer 9" means different things in the two lists. Both lists merge into the parent, with no insertion point named.
* **Rationale & Recommendation:** Qualify the citations (A-P13, B-P9) or renumber, and name the insertion point.

## Settled repeats (not counted)

* `design_critic` R-8 and `codebase_details` N-7: `ui.no_learn` ("Abre o guia de conversação em /play") shows on `/play` in map mode. This repeats CONTESTED `design_critic-1-4` (Phase 3 round 1). Same scope. Settled.
