# Goldfish Review Report, round 2

**Target:** `docs/specs/play-mobile-v3-phase-2.md` (full file, Rev. 2)
**Settled list applied:** `docs/egm-review/play-mobile-v3-phase-2-round1-resolution.md`

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `design_critic` (egm:egm-design, feature-spec-standard) | completed |
| `implementation_readiness` (egm:egm-implementation-readiness, implementation-readiness-standard) | completed |
| `codebase_details` (egm:egm-codebase-details, no standard) | completed |

## Summary

- Blockers: 0.
- Majors: 5 unsettled (1 REOPENED).
- Nits: 17 open (2 REOPENED), plus 2 findings settled and not counted.
- Clean: NO (5 unsettled Majors).
- Reviewers could not run node. Nobody recomputed the three `hash01` pins (round 1 F12, CONTESTED, not repeated).
- The reviewers checked many code claims and found them true: `cadernetaModel` shape, `learn.js` lines 279/305/331, `check-play3` notices and `--strict`, `check-hud` 2275-2276, `check-pt` 109, `braga-e-natal` rows, `sources.md` quotes, icon count 34, `braga-071` free.

## Prioritized Findings

### design_critic-2-1 - Severity: Major - REOPENED (round 1 F10, FIXED)
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 41, 410-418, 432 (P2-R7), Gate 5 (line 24)
* **Discrepancy Description:** The 2 200 B ceiling is still a subtraction (6 000 B minus a guessed 3 800 B). The only calibration is `festas-store.js` at 716 B. The core adds `badgesFor`, `mochilaModel`, `souvenirWords`, `normPt`, `sorteTap`, `hash01` and the store guard. The cut list saves maybe 300-400 B. If the limit is still missed, the rule is "stop and record", with no recovery path for Phase 3's budget.
* **Rationale & Recommendation:** Round 1 F10 added measure-first and a cut list, but not a number or a fallback. Measure with the rolldown command now and write the number into the spec. Name one explicit fallback (for example, move budget in the parent). Related: `codebase_details-2-4`.

### implementation_readiness-2-1 - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 3, 373-389, 419, 439-441
* **Discrepancy Description:** The "Files" table is not a complete write allowlist. The spec also requires 11 pointers in `docs/specs/play-mobile-v3.md`, the evidence file `docs/evidence/play-mobile-v3/phase-2.json` (`git add -f`), and a reconcile of Phase 3's table of Phase 2 names. None of these is in the table.
* **Rationale & Recommendation:** A builder cannot tell which paths it may touch. Add each path as `edit` or `new`, or say the pointers go in a separate docs commit outside the allowlist.

### implementation_readiness-2-2 - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 49, 187, 430, 441 (pointers 9, 10); `play-mobile-v3-phase-3.md` lines 14, 22
* **Discrepancy Description:** Phase 2 binds Phase 3 to call `setVisitGuard(isVisit)` at install, assert that `update` writes nothing in a visit, and build `glossaryPt` with `normPt`. The Phase 3 spec has no match for `setVisitGuard`, `glossaryPt` or `normPt`. Phase 3 line 14 says "`store.read()` only". The failure-mode mitigation (line 187) points at a gate step that does not exist.
* **Rationale & Recommendation:** Round 1 recorded this as open and asked round 2 to check it. It still disagrees. Either list the Phase 3 edit in "Files" or state these as open asks to Phase 3.

### implementation_readiness-2-4 - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** line 124 (`sorteTap`)
* **Discrepancy Description:** At the cap `sorteTap` returns `{ gained: false, n, best, milestone: null }`, but `n` and `best` are undefined. `years[year]` may not exist (entry dropped by cleaning, or `year` differs from the stored day's year).
* **Rationale & Recommendation:** State `n = day.n` and `best = save.sorte.years[year]?.best ?? 0`. Say that the cap path does not create `years[year]`. Add a test.

### codebase_details-2-1 - Severity: Major
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** lines 131, 133, 140; `play-mobile-v3-phase-3.md:22`; `festas-core.js:307-308`
* **Discrepancy Description:** `cadernetaModel` returns `festas: null` when the festas doc is null. The spec says `stamps` is null only "when caderneta is null". It does not say what `stamps` is when caderneta is set and `festas` is null. Phase 3 asks for `stamps.sets` to be `[]` then. The `caderneta-cheia` row guards `sets.length > 0`, so `sets` must be an array.
* **Rationale & Recommendation:** The Phase 2 to Phase 3 contract is open on this case. Pin it in the model block and add a Gates case "festas null".

### design_critic-2-2 - Severity: Nit - SETTLED (round 1 F8, recorded trade-off)
* **Affected Scope:** lines 121, 124
* **Discrepancy Description:** A wrong forward clock blocks pet points and `sorteTap` until the date catches up. Round 1 F8 recorded forward clock jumps as an accepted trade-off at the same scope. Not counted. (The missing Risks row is a wording point only.)

### design_critic-2-3 - Severity: Nit
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 116, 187
* **Discrepancy Description:** The `-bad` copy "once" rule is a per-page-load flag. Before an `update` overwrites the bad value, each reload copies again.
* **Rationale & Recommendation:** The reviewer rated this Major and claimed data loss on a second, different bad value. The recopy writes the same value, so loss needs a changed bad value. Downgraded to Nit. Do not overwrite an existing `-bad` key, or compare the raw text.

### design_critic-2-4 - Severity: Nit (merges `implementation_readiness-2-5`, `codebase_details-2-2`)
* **Reviewer Lens:** `design_critic`, `implementation_readiness`, `codebase_details`
* **Affected Scope:** lines 109-110
* **Discrepancy Description:** The `pets[id]` row and the `places[id]` row are fused on one line (`drop the entry || places[id] | ...`). Rendered, `places[id]` loses its own row. The raw text still has both rules.
* **Rationale & Recommendation:** Split into two lines. Design critic rated it Major, the other two Nit. Nit, because the fix is one newline.

### design_critic-2-5 - Severity: Nit
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 125, 187
* **Discrepancy Description:** `grant` and `sorteTap` take `year` unvalidated. Read-side cleaning drops years outside 2000-2999 and non-four-digit `sorte.years` keys. A bad `year` writes data the next read drops.
* **Rationale & Recommendation:** Validate in `grant` or add a test that the caller passes an in-range year.

### design_critic-2-7 - Severity: Nit
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 233, 426 (P2-R1), 441
* **Discrepancy Description:** The `galao` errand depends on Phase 5's `summary().errands` key. Nothing in this phase fails if Phase 5 diverges, and the Phase 5 pointer list does not mention it.
* **Rationale & Recommendation:** Add a Phase 5 pointer: run the Phase 2 model test against the real `summary()`.

### design_critic-2-8 - Severity: Nit (merges `implementation_readiness-2-10`)
* **Reviewer Lens:** `design_critic`, `implementation_readiness`
* **Affected Scope:** lines 383-384, 389, 407, 420
* **Discrepancy Description:** Gate 4 says "no request matches `/mochila/`". The `check-hud` edit uses `/\/(dressing|mochila)/`. The `\|` escape is explained after the table that uses it.
* **Rationale & Recommendation:** Use one wording. Move the explanation before the table.

### design_critic-2-9 - Severity: Nit
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** line 3 against lines 5-7
* **Discrepancy Description:** The header says "changes no source file", but the Files table edits six existing files and one JSON.
* **Rationale & Recommendation:** Say the spec file itself changes none.

### design_critic-2-6 - Severity: Nit - SETTLED (round 1 F1, FIXED with citation)
* **Affected Scope:** lines 41, 88, 92 (also `implementation_readiness-2-12`)
* **Discrepancy Description:** The reviewers say "hud-one's `normPt`" has no source in `src/`. The spec already cites `hud-one-v1.md:1018` (codebase_details confirmed the body equals it). Round 1 F1 chose a local `normPt`. Not counted.

### implementation_readiness-2-3 - Severity: Nit - REOPENED (round 1 F15, FIXED)
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 105, 121, 124, 126
* **Discrepancy Description:** The spec says "every read of an id uses `Object.hasOwn`", but `stroke` reads `save.pets[petId] ?? {...}`. A `petId` of `constructor` returns an inherited object. `visit` and `grant` have the same gap. Tests cover only the cleaning step.
* **Rationale & Recommendation:** The reviewer rated this Major. Ids come from repo data, not from user input, so downgraded to Nit. Use `Object.hasOwn` in `stroke`, `grant` and `visit`, with one test each.

### implementation_readiness-2-6 - Severity: Nit
* **Affected Scope:** line 138
* **Discrepancy Description:** For `look` and `taps` items `n` is "`years.length` or 1" with no condition.
* **Rationale & Recommendation:** Say `years.length` when the row has `years: true`, else 1.

### implementation_readiness-2-7 - Severity: Nit
* **Affected Scope:** lines 142, 262
* **Discrepancy Description:** `places` includes `doc.sights` rows, but `sights` is empty and the row shape is undefined.
* **Rationale & Recommendation:** State `sight.id`, with a fixture test.

### implementation_readiness-2-8 - Severity: Nit
* **Affected Scope:** lines 249-255, 260
* **Discrepancy Description:** M3 (Line shape) and M4 (placeholders) name only `ui` and items. Lines in `books`, `finds`, badge `title` and `hint` have no shape rule.
* **Rationale & Recommendation:** State that M3 and M4 apply to every Line in the file.

### implementation_readiness-2-9 - Severity: Nit
* **Affected Scope:** lines 183, 49
* **Discrepancy Description:** `update` returns `undefined` both when the guard refuses and when `fn` returns `undefined`.
* **Rationale & Recommendation:** Say this is fine because writers return booleans, or add `isRefused()`.

### implementation_readiness-2-11 - Severity: Nit
* **Affected Scope:** lines 382, 387
* **Discrepancy Description:** The `feature_list.json` entry fields and the `checkMochila` `summary` string are not given.
* **Rationale & Recommendation:** Pin both.

### implementation_readiness-2-13 - Severity: Nit - REOPENED (round 1 F11, FIXED)
* **Affected Scope:** lines 410-418
* **Discrepancy Description:** `node_modules` does not exist in the `braga-3d-wt-play3` worktree, so the rolldown command fails without an install. (It exists in the main repo; round 1 verified it there.)
* **Rationale & Recommendation:** Add "after `npm ci`" and a fallback path under `node_modules/rolldown`. If cut items 2 and 3 change contracts, Phase 3 must follow.

### codebase_details-2-3 - Severity: Nit
* **Affected Scope:** lines 46, 176
* **Discrepancy Description:** "festas find and word `pt` lines" is ambiguous. Finds and words have `word.pt` and `sentence.pt`. The glossary uses `glossary[].line.pt`.
* **Rationale & Recommendation:** Name `finds[].word.pt`, `words[].word.pt` and `glossary[].line.pt`.

### codebase_details-2-4 - Severity: Nit - REOPENED (round 1 F10, FIXED, in part)
* **Affected Scope:** lines 41, 408-418
* **Discrepancy Description:** The core imports `festas-core.js` for `lisbonDay`. If the `mochila` chunk loads without the `caderneta` chunk, all of `festas-core.js` comes along. `festas-core.js:36-40` shows the repo already counts this cost. The `--external` flag hides it from the 2 200 B number.
* **Rationale & Recommendation:** Say it in P2-R7. Related: `design_critic-2-1`.

### codebase_details-2-5 - Severity: Nit
* **Affected Scope:** lines 245, M7, M10, M13
* **Discrepancy Description:** `readData` returns `null` for a missing file, so `ctx.festasDoc` and `ctx.dressingDoc` can be `null`. The adapter and rules do not say what happens. `check-play3.mjs` imports only `PEOPLE` from `street-missions-data.js`, not `MISSIONS`.
* **Rationale & Recommendation:** State the null-doc outcome (error or skip). Say that the check imports `MISSIONS`.

### codebase_details-2-6 - Severity: Nit - merged
Merged into `codebase_details-2-4` and `implementation_readiness-2-13` (rolldown install and core cost).

## REOPENED flags

- `design_critic-2-1` (Major): round 1 F10, byte ceiling.
- `implementation_readiness-2-3` (Nit): round 1 F15, prototype-key ids.
- `implementation_readiness-2-13` (Nit): round 1 F11, rolldown command.
- `codebase_details-2-4` (Nit): round 1 F10, core import cost.
