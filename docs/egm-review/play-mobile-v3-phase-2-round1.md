# Goldfish Review Report

**Target:** `/Users/timur_isachenko/Dev/braga-3d-wt-play3/docs/specs/play-mobile-v3-phase-2.md` (lines 1-401, full file)

Mode: REVIEW, round 1. Overlapping findings are merged. Each finding lists every source id. Where reviewers disagreed on severity, the highest applies.

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `design_critic` | completed |
| `implementation_readiness` | completed |
| `codebase_details` | completed |

## Counts (after dedupe)

Blocker 3, Major 10, Nit 12. Clean: no (Blockers and Majors present).

## Prioritized Findings (Blockers -> Major -> Nits)

### F1. `normPt` does not exist - Severity: Blocker
* **Source ids:** codebase_details-1-1, design_critic-1-1, implementation_readiness-1-5, codebase_details-1-8
* **Affected Scope:** lines 28, 44 (P2-D6), 82, 85, 168, 371
* **Discrepancy Description:** The spec says `mochila-check.js` and the caller import `normPt` from `learn-core.js`. `learn-core.js` has no such export. A repo grep finds none. Non-Goals (line 28) forbid changes to `learn*.js`. `souvenirWords` compares normalised `pt` lines (festas data has "o Bolo-Rei", the spec has "o bolo-rei"), but its signature has no normaliser and the core may not import `learn-core.js`.
* **Rationale & Recommendation:** Define `normPt` (case and diacritic folding, article handling) in a listed module, or permit one additive export and lift the Non-Goal. Then say how the core receives it (a parameter, or pre-normalised sets).

### F2. 34 icon ids are not listed anywhere - Severity: Blocker
* **Source ids:** implementation_readiness-1-1
* **Affected Scope:** lines 188, 195, 214, 400
* **Discrepancy Description:** `doc.icons` must hold exactly 34 ids "listed in Phase 3". No Phase 3 spec lists them. The parent describes a different icon scheme (hand-drawn SVG keys), and pointer 8 overrides it. Only 29 ids derive from this file. Five are unnamed.
* **Rationale & Recommendation:** List all 34 ids here, name the extra 5, and say which scheme wins. M11 and the fixtures cannot be built otherwise.

### F3. The planned-set warn breaks `npm test` - Severity: Blocker
* **Source ids:** implementation_readiness-1-2, design_critic-1-2
* **Affected Scope:** lines 353, 358, 375, 376; `scripts/dressing.test.mjs:504-513`
* **Discrepancy Description:** `dressing.test.mjs` runs `check-play3.mjs --strict` at two dates and asserts exit 0. The permanent `fartura` warn makes `--strict` exit 1 until Phase 8. Gate 1 cannot pass. The test file is not in the Files table, so write-allowlist enforcement would block the fix.
* **Rationale & Recommendation:** Either add `scripts/dressing.test.mjs` to the Files table with the exact assertion changes, emit the warn as a non-strict notice, or defer it to Phase 8.

### F4. Return shape and wiring of the check are undefined - Severity: Major
* **Source ids:** codebase_details-1-3, implementation_readiness-1-3, design_critic-1-10, codebase_details-1-4
* **Affected Scope:** lines 216, 233, 353, 375
* **Discrepancy Description:** `mochilaErrors` returns `string[]` (parent), yet Gate 1 says it yields `[]` "with the warn". `check-play3.mjs` expects `{errors, warnings, notices, summary}` per check. No `mochilaWarnings` exists. The spec does not describe the adapter that replaces `'mochila.json': null` in `FILES` (lines 78-82) or build `ctx`. `ctx.landmarks` should come from `loadLandmarks()`, not `landmarks.json`. `missionIds` should come from `MISSIONS`. `ctx.glossary` and `ctx.landmarks` feed no rule M1-M14.
* **Rationale & Recommendation:** Add `mochilaWarnings` or return `{errors, warnings}`. Specify the adapter. Drop unused ctx fields or add the rules that use them.

### F5. Model field sources are unstated - Severity: Major
* **Source ids:** codebase_details-1-2, implementation_readiness-1-6, implementation_readiness-1-7, design_critic-1-6
* **Affected Scope:** lines 80, 130-137, 144-150, 372
* **Discrepancy Description:** The spec says `model.stamps = {sets, routes, shards}` "from caderneta". The real `cadernetaModel` (`festas-core.js:305-335`) returns `{festas, traditions, words, week, missions, routes, azulejo}`. `festas[i]` holds `stamps` (an array of years), `quiz` and `finds`. No `years` or `shards` exists. `friends[].met`, `missions.done`, `books[].count` and `items.n` have no rule. The `words`, `week` and `traditions` keys are null when the doc is null. The pets doc and landmarks input shapes are not given.
* **Rationale & Recommendation:** Add a source column. For example `years = festas[i].stamps`, `quiz = festas[i].quiz`, `shards = azulejo.found`. Define `met`, `done` and `count`. Add null-tolerance tests. Build fixtures from real `cadernetaModel` output.

### F6. `badgesFor` thresholds, order and shape are unspecified - Severity: Major
* **Source ids:** implementation_readiness-1-4, codebase_details-1-6, design_critic-1-8
* **Affected Scope:** lines 137, 138, 152-165
* **Discrepancy Description:** `badgesFor(model)` has no `doc`, yet thresholds live in each row's `rule` object. The spec does not say whether they are constants or read from data. Entry order and year order are unspecified. `sorte` is `{off, years}` at line 137 but `{years}` at line 162. `badges: badgesFor(model)` is self-referential.
* **Rationale & Recommendation:** Pin where thresholds live, the order, the year string-to-number conversion and the construction order. Make lines 137 and 162 agree.

### F7. Year in the Natal window straddles New Year - Severity: Major
* **Source ids:** design_critic-1-3
* **Affected Scope:** lines 58, 119, 161, 373
* **Discrepancy Description:** `grant(..., year)` uses a calendar year, but Braga é Natal runs 1 Dec 2026 to 10 Jan 2027. A tree look on 20 Dec and a stall on 3 Jan give `[2026]` and `[2027]`, so `natal-<y>` never fires across New Year.
* **Rationale & Recommendation:** Define `year` as the open calendar row's `year`. Add a straddle test.

### F8. Pet and sorte point rule allows clock abuse and contradicts itself - Severity: Major
* **Source ids:** design_critic-1-4, design_critic-1-9
* **Affected Scope:** lines 56, 115, 118, 366
* **Discrepancy Description:** `point = p.last !== ymd` with `last = ymd` gives a point on every alternating date. This defeats parent D5 (one point per pet per day). Line 115 says "never lowers a field" yet sets `last` to an earlier ymd. `nightYmd` revisits reset `n` and reopen the sorte cap.
* **Rationale & Recommendation:** Use `ymd > p.last` and `last = max(last, ymd)`, or record the trade-off and test it.

### F9. D24 (no write while visiting) has no structural guard - Severity: Major
* **Source ids:** design_critic-1-5
* **Affected Scope:** lines 48, 121, 391
* **Discrepancy Description:** Only caller convention enforces D24. The grep test covers the three new files, so a later second writer slips through.
* **Rationale & Recommendation:** Add a store-level guard, or add a Phase 4/7/9 gate that no `update` runs while `isVisit()` is true. Record the failure mode.

### F10. Size budget has no basis and no cut list - Severity: Major
* **Source ids:** design_critic-1-7
* **Affected Scope:** lines 23, 379
* **Discrepancy Description:** 2 200 B gzip has no measure-first step or ordered cuts, which parent Phase 1 mandates. The parent forbids raising limits.
* **Rationale & Recommendation:** Add a measure-first step and a cut order (for example move `souvenirWords` and `badgesFor` to the Phase 3 chunk).

### F11. esbuild gate and diff-stat criterion are wrong - Severity: Major
* **Source ids:** implementation_readiness-1-8, design_critic-1-11
* **Affected Scope:** lines 346-358, 360, 379
* **Discrepancy Description:** The command bundles the core and the store as two entries without `--splitting`. The core is duplicated, so the 2 200 B measure is inflated. "Only the three new files" in `src` contradicts the Files table (`src/EGM.md` edit, `mochila-check.js` as a fourth new file).
* **Rationale & Recommendation:** Give the exact command (`--splitting` or one entry). Reconcile the file count.

### F12. Pinned `hash01` values are unverified - Severity: Major
* **Source ids:** codebase_details-1-9, implementation_readiness-1-11, design_critic-1-12
* **Affected Scope:** lines 21, 117
* **Discrepancy Description:** The three values do not appear in the parent. Only the formula does (`play-mobile-v3.md:599`). No reviewer could run it. A wrong pin fails the test.
* **Rationale & Recommendation:** Require the builder to recompute them in Node from the parent formula. State that `seed` is an integer. Repeat the formula here. (Codebase_details rated Major, the others Nit. The highest applies.)

### F13. `errand` id `galao` has no stated basis - Severity: Major
* **Source ids:** codebase_details-1-5
* **Affected Scope:** lines 147, 212, 387
* **Discrepancy Description:** `learn.json` has an `errand` object with no id, plus a `mission` with id `galao`. `galao` is not in `MISSIONS` (`pasteis`, `corrida`, `guitarra`, `chave`). The errand id comes from the `errandId` argument in `learn-core.js`.
* **Rationale & Recommendation:** Cite where `errandId` is passed. State that `galao` is a learn mission, not a street mission.

### F14. Source rows for `natal-braga` and mochila sources unclear - Severity: Major
* **Source ids:** implementation_readiness-1-9
* **Affected Scope:** lines 185, 195
* **Discrepancy Description:** `sources.md` has `sj-n24` and `sj-farturas`. A `natal-braga` row was not found (one long row was omitted from the read). The parent puts `natal-braga` in `festas.json` `sources`.
* **Rationale & Recommendation:** Name the origin file for each of the three rows and the `quote` text to copy.

### F15. Nit: store and ymd edge cases
* **Source ids:** implementation_readiness-1-10, codebase_details-1-10, design_critic-1-13, design_critic-1-15
* **Affected Scope:** lines 98-119, 172-178, 336-346
* **Description:** State the behaviour when `items`, `pets` and similar are not objects, and for `__proto__` ids. State the initial `years[year]` value. The ymd check accepts 20261399. List the `badCopied` flag in the `resetStore` contract. Note that Phase 3 must load `mochila.json` itself (no loader in the store). Add the stale v1-over-v2 rollback risk.

### F16. Nit: `check-pt` and `check-hud` edits are underspecified
* **Source ids:** implementation_readiness-1-12
* **Affected Scope:** lines 354, 355, Gates 4 and 7
* **Description:** Give the new `check-pt` file entry and exact glossary regex. Fix the `\|` in the markdown cell. Give the new assertion message at `check-hud.mjs:2276`. Reconcile "one edit" with Gates 4 and 7.

### F17. Nit: M-rule wording
* **Source ids:** implementation_readiness-1-13, codebase_details-1-11
* **Affected Scope:** lines 206-233
* **Description:** M10 should say "any prop of any site" (`sets[].sites[].props[].kind`). M13 should say `kind === 'festive'`. M7 and M6 lack type and companion checks. Say how the fixtures derive from the real file.

### F18. Nit: unused `VISIT_M` re-export
* **Source ids:** codebase_details-1-7
* **Affected Scope:** lines 67, 68, 85
* **Description:** The core re-exports `VISIT_M` but uses none, which contradicts "imports none it does not use". Drop it or call it a Phase 4 hook.

### F19. Nit: `ui.entry_natal` states a fact without a source
* **Source ids:** design_critic-1-14
* **Affected Scope:** lines 239, 255
* **Description:** "A árvore está na Praça da República" contradicts "Lines state no fact". Note the exception and cite `natal-braga`.

### F20. Nit: smaller code-claim mismatches
* **Source ids:** codebase_details-1-4, codebase_details-1-10
* **Affected Scope:** lines 353, 172-178
* **Description:** Line 353 should say `loadLandmarks()` from `city-lib.mjs`, and should say it replaces the `'mochila.json': null` entry. Note that `update` writes nothing when `fn` throws.

## Claims checked and held
`nightYmd` examples, mission ids `pasteis`, `guitarra`, `chave`, the `word-bolo-rei` daily, the 5 + 5 finds, the 11 `ui` keys, `vercel.json` noindex rows, `check-hud.mjs` `gatePlay3Off`, the next id `braga-071`, and the store behaviour in `festas-store.js:30-81`.

## Limits
No reviewer could run code. `main.js`, `hud.js`, `caderneta.js` and `verify.mjs` were not fully read by every reviewer.
