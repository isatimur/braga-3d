# Goldfish Review Report

**Target:** `docs/specs/play-mobile-v3-phase-2.md` (Rev. 4, whole file). Round 4. Linked spec: `docs/specs/play-mobile-v3-phase-3.md` (Rev. 4), reviewed in the same pass (see `play-mobile-v3-phase-3-round4.md`).

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `design_critic` | completed |
| `implementation_readiness` | completed |
| `codebase_details` | completed |

The reviewers did not run code. The `hash01` pins, the gzip figures and the Playwright gate values are unexecuted. All three confirmed about 60 line cites with no drift. The byte arithmetic (8 463, 9 468, 3 349, 1 101, 4 194) reconciles by hand.

## Result

Unsettled in this file: 1 Major, 7 Nits, 0 Blockers. Verdict: **not clean** (one unsettled Major). No REOPENED flag: no finding repeats a FIXED item at the same scope.
Cross-spec findings appear in both round-4 files with the same text. Counts are per file.

Settled by the owner decision and not raised: the measured byte ceiling X <= 8 463 B replaces the parent's 6 000 B.

## Prioritized Findings (Blockers -> Major -> Nits)

### Visit guard omits Phase 11, a writer - Severity: Major
* **Reviewer Lens:** `implementation_readiness` (id `implementation_readiness-4-1`)
* **Affected Scope:** A lines 55 (P2-D9), 57 (P2-D11), 472 (P2-R5), 484 (Pointer 10), 486; B lines 54, 139, 575; `docs/evidence/play-mobile-v3/phase-2-standin/mochila-rules.js:2`
* **Discrepancy Description:** P2-D9, P2-R5 and Pointer 10 name Phases 3, 4, 7 and 9 as the installers that call `setVisitGuard(isVisit)` first. P2-D11 and the stand-in header say Phases 4, 7, 9 and 11 import the writer rules. B (line 54) says Look grants arrive in Phases 9 and 11, and the parent's Phases table calls Phase 11 "Souvenirs". The Phase 11 `grant` installer has no named guard call, no source test and no visit-step assertion.
* **Rationale & Recommendation:** D24 (no write in a visit) holds only through the guard. A Phase 11 builder would decide this alone. Add Phase 11, or the installer that wires the Look grant, to P2-D9, P2-R5, Pointer 10 and the Owners paragraph. Say who proves it.

### `finds[].icon` cut breaks the Phase 3 renderer - Severity: Nit
* **Reviewer Lens:** `implementation_readiness`, `design_critic`, `codebase_details` (ids `implementation_readiness-4-6` (1), `design_critic-4-6`, `codebase_details-4-3`)
* **Affected Scope:** A lines 52, 460 (cut-list item 2); B lines 20, 190, 355
* **Discrepancy Description:** Both cut lists drop `finds[].icon` from the model. B's Prerequisites and Body table read `find.icon` from `model.finds`. Neither spec says that, after the cut, Phase 3 reads the icon by key from `doc.finds`.
* **Rationale & Recommendation:** Taking the cut breaks B. Add one clause: after this cut Phase 3 looks the icon up by key in `doc.finds`. State it once, in B, and point to it from A.

### `-bad` copy writes inside a visit - Severity: Nit
* **Reviewer Lens:** `codebase_details`, `design_critic` (ids `codebase_details-4-2`, `design_critic-4-7`)
* **Affected Scope:** A lines 55, 59 (D24), 202 (P2-D7); B lines 48, 164, 267; B Gate 3 step 9
* **Discrepancy Description:** The visit guard gates `update` only. `store.read()` copies a damaged value to `braga-mochila-v1-bad`, also in a visit. B says the sheet "writes nothing" and "opening the sheet changes no save". B line 267 admits the same side effect for the festas save, but not for the Mochila save. No test seeds a damaged save in a visit.
* **Rationale & Recommendation:** The "no write in a visit" claim has an unstated exception. State it in A and B, or skip the `-bad` copy while the guard is true.

### Cut (1) and the stand-in measure disagree - Severity: Nit
* **Reviewer Lens:** `implementation_readiness`, `design_critic` (ids `implementation_readiness-4-7`, `design_critic-4-8`)
* **Affected Scope:** A lines 435-460 (445); B lines 351-355, 544
* **Discrepancy Description:** The stand-in is measured with `export *`, which keeps `souvenirWords` and `normPt` (128 B). Phase 3 calls neither, and its real build tree-shakes them. Cut (1) saves 0 B in Phase 3's chunk. B's X first term does not name the command. Gate 8 defines the chunk as core, store and sheet, while X also counts `mochila-icons.js` (466 B).
* **Rationale & Recommendation:** The X figure is conservative, which is harmless. The cut list and the method are unclear. Say cut (1) helps Phase 2's own ceiling only. Name the measure command and the chunk contents once.

### `icon_v` rule differs between specs - Severity: Nit
* **Reviewer Lens:** `design_critic` (id `design_critic-4-3`)
* **Affected Scope:** A lines 222, 484 (Pointer 15); B lines 75, 322, 396
* **Discrepancy Description:** A says the owner raises `icon_v` "in the same commit that replaces any image". B says "adds or replaces any image".
* **Rationale & Recommendation:** The first arrival of an image after missing files is the case that matters. A browser or dev server that cached an HTML 200 for that URL keeps it at `?v=1`. Use B's wording in A, since A owns the pointer.

### Pointer 4 does not name the `ui` keys - Severity: Nit
* **Reviewer Lens:** `design_critic` (id `design_critic-4-2`)
* **Affected Scope:** A lines 484 (Pointer 4), 486; B lines 575 (Pointer 12), 577; parent `play-mobile-v3.md:509`
* **Discrepancy Description:** B says Phase 2 owns the `ui` keys through "its Pointers 4 and 6". A's Pointer 4 covers item `hint`, `icons`, `books`, `finds`. Pointer 6 is `stamps`. Neither names `ui.no_caderneta` or the 12-key `ui` object. The parent still lists 11 keys, and M3 enforces 12.
* **Rationale & Recommendation:** Only B's cross-reference tells the parent about the 12th key. Add the `ui` keys to A's Pointer 4.

### Budget model changes at Phase 4 - Severity: Nit
* **Reviewer Lens:** `design_critic` (id `design_critic-4-9`)
* **Affected Scope:** A lines 57 (P2-D11), 104, 445, 486; B lines 354, 544
* **Discrepancy Description:** When Phase 4 adds a second dynamic importer of the rules, store and core, the bundler hoists the core and store into a shared chunk. The specs say later phases "pay for the rules in their own chunks". Nobody budgets the shared chunk, and Phase 3's per-file measure stops matching Gate 8.
* **Rationale & Recommendation:** Add one sentence: X is measured at Phase 3's merge, and Phase 4 re-baselines the shared chunk.

### No Problem Statement - Severity: Nit
* **Reviewer Lens:** `design_critic` (id `design_critic-4-10`)
* **Affected Scope:** A lines 16-19
* **Discrepancy Description:** The Overview says what is built ("no UI") but not the problem. The developer-story CUJs stand in for it.
* **Rationale & Recommendation:** A fresh reader meets A without B. Add one sentence on why the model and rules land before any UI.
