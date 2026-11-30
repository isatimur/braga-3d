# Goldfish Review Report

**Target:** `docs/specs/play-mobile-v3-phase-3.md` (Rev. 4, whole file). Round 4. Linked spec: `docs/specs/play-mobile-v3-phase-2.md` (Rev. 4), reviewed in the same pass (see `play-mobile-v3-phase-2-round4.md`).

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `design_critic` | completed |
| `implementation_readiness` | completed |
| `codebase_details` | completed |

The reviewers did not run code. The `hash01` pins, the gzip figures and the Playwright gate values are unexecuted. All three confirmed about 60 line cites and the grid table (every cell recomputed) with no drift. The two specs agree on icon ids, `model.books`, `stamps`, the 12 `ui` keys, pointer owners and the X ceiling.

## Result

Unsettled in this file: 4 Majors, 17 Nits, 0 Blockers. Verdict: **not clean** (four unsettled Majors). No REOPENED flag: no finding repeats a FIXED item at the same scope.
Cross-spec findings appear in both round-4 files with the same text. Counts are per file.

Settled and not counted: the unlinked owner-chat attribution in P3-D9 (`design_critic-4-11`, first half). It repeats the contested part of `design_critic-2-4`. The second half (the unmeasured SVG size figures) is a new point and is kept as a Nit below.
Settled by owner decision and not raised: the measured byte ceiling X <= 8 463 B.

## Prioritized Findings (Blockers -> Major -> Nits)

### Visit guard omits Phase 11, a writer - Severity: Major
* **Reviewer Lens:** `implementation_readiness` (id `implementation_readiness-4-1`)
* **Affected Scope:** B lines 54, 139, 575; A lines 55, 57, 472, 484, 486; stand-in `mochila-rules.js:2`
* **Discrepancy Description:** B (line 54) says Look grants arrive in Phases 9 and 11. A's P2-D9, P2-R5 and Pointer 10 list only Phases 3, 4, 7 and 9 as guard installers. The stand-in header and P2-D11 say Phase 11 imports the writer rules. The Phase 11 installer has no named guard call, no source test and no visit-step assertion.
* **Rationale & Recommendation:** D24 holds only through the guard. Add Phase 11, or the installer that wires the Look grant, to the rule in both specs. Say who proves it.

### Gate 3 asserts on markup that is not pinned - Severity: Major
* **Reviewer Lens:** `implementation_readiness` (id `implementation_readiness-4-2`)
* **Affected Scope:** B lines 218, 222-237; Gate 3 steps 2, 3, 5, 7
* **Discrepancy Description:** Line 218 says only "`h3.mo-h` (title and count)". The count could be a child span or heading text. The Ouvir button, the source link, the date line, the Palavras block and the detail elements have no class or selector. Only `.mo-word`, `.mo-photo`, `.mo-visit`, `.mo-learn`, `.mo-nolearn` and `.mo-ring` are named.
* **Rationale & Recommendation:** Step 2 asserts titles with no wrap. Step 3 asserts "3 of 12", "6 of 10", "2 of 30", "0 of 10". Step 5 asserts the Ouvir button and the source link. The implementer must invent the markup and the gate author must guess it. Pin the heading, for example `h3.mo-h > span.mo-title + span.mo-count`. Pin the Ouvir, source-link and date-line selectors in the Markup paragraph.

### Press behaviour of `button.mo-learn` is unstated - Severity: Major
* **Reviewer Lens:** `implementation_readiness` (id `implementation_readiness-4-3`)
* **Affected Scope:** B lines 134-135, 218, 204-210 (Books table); Gate 3 step 7
* **Discrepancy Description:** The Palavras button is described only as "the button with the text `ui.open_book`". The spec does not say whether it calls `getLearn().openBook()`, how a `false` return is handled, or whether the sheet closes. The Books table specifies the Guia press fully but not this second entry point. No gate step presses it.
* **Rationale & Recommendation:** A wrong implementation would pass. State that it behaves like the Guia press: call `openBook()`, and on `false` show `ui.no_learn` in a `div.mo-detail` of the words section. Add a gate press.

### `mochila.css` values are left to the implementer - Severity: Major
* **Reviewer Lens:** `implementation_readiness` (id `implementation_readiness-4-4`)
* **Affected Scope:** B lines 222-237, 449 (Files row `src/mochila.css`)
* **Discrepancy Description:** Only minimums are given: 14 px text, 64 px slots, 40 px icon, 44 px links, and the grid template. Unspecified: the dashed outline width and colour, the dimmed-icon opacity, the corner-count position and size, the held and `aria-pressed` look, section spacing and heading style, the detail layout, `.mo-photo` sizing, and the badge and book caption style.
* **Rationale & Recommendation:** The standard asks the plan to pre-determine these choices. The 2 000 B CSS cap limits improvisation but does not fix the look. Give property values for `.mo-slot`, `.is-empty`, `.mo-h`, `.mo-detail` and `.mo-photo`, reusing the `--line`, `--text-2` and `--gold` tokens.

### Prerequisites cite Rev. 3 - Severity: Nit
* **Reviewer Lens:** `implementation_readiness`, `design_critic` (ids `implementation_readiness-4-5`, `design_critic-4-1`)
* **Affected Scope:** B lines 13, 26; A lines 9-11 (history); the headers of the three stand-in files
* **Discrepancy Description:** B says "the Phase 2 contract as of Rev. 3 of both specs" and "hold in Phase 2 Rev. 3". Both specs are Rev. 4. The stand-in headers also say Rev. 3.
* **Rationale & Recommendation:** The build-time name check must point at the current text. Say "Rev. 4". The Rev. 4 changes are the pinned `doc.books`, the icon rule in the adapter and the Gate 5 diff test.

### `finds[].icon` cut breaks the renderer - Severity: Nit
* **Reviewer Lens:** `implementation_readiness`, `design_critic`, `codebase_details` (ids `implementation_readiness-4-6` (1), `design_critic-4-6`, `codebase_details-4-3`)
* **Affected Scope:** B lines 20, 190, 355; A lines 52, 460
* **Discrepancy Description:** Both cut lists drop `finds[].icon` from the model. B's Prerequisites and Body table read `find.icon` from `model.finds`. B says in passing that the id comes "from `doc.finds`, key `<set>/<id>`", but not that the cut switches the renderer to the doc.
* **Rationale & Recommendation:** Taking the cut breaks B. Add one clause: after this cut Phase 3 looks the icon up by key in `doc.finds`.

### `assetUrl` is not declared inside `start()` - Severity: Nit
* **Reviewer Lens:** `codebase_details`, `design_critic` (ids `codebase_details-4-1`, `design_critic-4-4`)
* **Affected Scope:** B lines 127, 123; `src/main.js:33`
* **Discrepancy Description:** Line 127 says every name at the install site, including `assetUrl`, "is declared inside `start()`". `assetUrl` is a module-level import (`main.js:33`), and line 123 says so.
* **Rationale & Recommendation:** A wrong claim in a paragraph that proves scope. Drop `assetUrl` from the list.

### `-bad` copy writes inside a visit - Severity: Nit
* **Reviewer Lens:** `codebase_details`, `design_critic` (ids `codebase_details-4-2`, `design_critic-4-7`)
* **Affected Scope:** B lines 48, 164, 267; Gate 3 step 9; A lines 55, 59, 202
* **Discrepancy Description:** B says the sheet "writes nothing, not even seen" and "opening the sheet changes no save". The guard gates `update` only. `store.read()` copies a damaged value to `braga-mochila-v1-bad`, also in a visit. The source test bans only `localStorage`, `setItem` and `.update(` in `mochila.js`, so it cannot see this. Line 267 admits the side effect for the festas save only. Step 9 asserts `-bad` absent with a valid seed only.
* **Rationale & Recommendation:** State the exception in one qualifying sentence, or skip the copy while the guard is true.

### Parent column rule is contradicted and not in the pointers - Severity: Nit
* **Reviewer Lens:** `implementation_readiness`, `design_critic` (ids `implementation_readiness-4-6` (2), `design_critic-4-13`)
* **Affected Scope:** B lines 222-234, 573-575; parent `play-mobile-v3.md:537`
* **Discrepancy Description:** The parent says "Columns: 4 on phone-p, 6 on phone-l and tablet, 8 on desktop" and "an inline SVG icon and a count". B uses 5/3/4/4 with a peek row and images. Pointer 2 covers only the icon scheme.
* **Rationale & Recommendation:** The parent keeps a rule that B contradicts. Add the columns row to B's pointers.

### `SECTIONS` is used and never declared - Severity: Nit
* **Reviewer Lens:** `implementation_readiness` (id `implementation_readiness-4-6` (3))
* **Affected Scope:** B line 151; Body table
* **Discrepancy Description:** The `open()` pseudo-code uses `SECTIONS`. The seven ids exist only in the Body table.
* **Rationale & Recommendation:** Declare `const SECTIONS = ['books','souvenirs','finds','stamps','postcards','words','badges']`.

### Cut (4) and the stand-in measure disagree - Severity: Nit
* **Reviewer Lens:** `implementation_readiness`, `design_critic` (ids `implementation_readiness-4-7`, `design_critic-4-8`)
* **Affected Scope:** B lines 351-355, 544, 575; A lines 435, 445
* **Discrepancy Description:** The stand-in uses `export *`, which keeps `souvenirWords` and `normPt` (128 B). Phase 3 calls neither and tree-shakes them, so B's cut (4) ("`souvenirWords` is already Phase 5") frees nothing in this chunk. Gate 8 defines the chunk as core, store and sheet. X also counts `mochila-icons.js` (466 B). X's first term does not name the command.
* **Rationale & Recommendation:** X is conservative, which is harmless. Name the command and the contents once. Say the `souvenirWords` cut helps Phase 2's ceiling only, or drop it from B's list.

### Source-test regex skips no signature - Severity: Nit
* **Reviewer Lens:** `implementation_readiness` (id `implementation_readiness-4-8`)
* **Affected Scope:** B line 508 (Gate 1 b)
* **Discrepancy Description:** The test says `setVisitGuard(isVisit)` is the first statement after `export function installMochila(`. The signature is a multi-line destructured list, so the regex must skip it.
* **Rationale & Recommendation:** Give the regex, or say "the text after the first `) {` that follows the signature".

### Step 9 reads a key outside `SAVE_KEYS` - Severity: Nit
* **Reviewer Lens:** `implementation_readiness` (id `implementation_readiness-4-9`)
* **Affected Scope:** B line 477 (Gate 3 step 9); edit point 6; `check-hud.mjs:1607`
* **Discrepancy Description:** Step 9 asserts `braga-mochila-v1-bad` is absent. Edit point 6 appends only `braga-learn-v1` and `braga-mochila-v1` to `SAVE_KEYS`, so `readSaves` does not read the `-bad` key.
* **Rationale & Recommendation:** Say the step reads `localStorage.getItem('braga-mochila-v1-bad')` on its own.

### Pointer 4 does not name the `ui` keys - Severity: Nit
* **Reviewer Lens:** `design_critic` (id `design_critic-4-2`)
* **Affected Scope:** B lines 575 (Pointer 12), 577; A lines 484, 486; parent `play-mobile-v3.md:509`
* **Discrepancy Description:** B says Phase 2 owns the `ui` keys through "its Pointers 4 and 6". A's Pointer 4 does not name `ui.no_caderneta` or the 12-key `ui` object. The parent still lists 11 keys.
* **Rationale & Recommendation:** Add the `ui` keys to A's Pointer 4, or name them in B's Pointer 12 as owned by A.

### `icon_v` rule differs between specs - Severity: Nit
* **Reviewer Lens:** `design_critic` (id `design_critic-4-3`)
* **Affected Scope:** B lines 75, 322, 396; A lines 222, 484
* **Discrepancy Description:** B says the owner raises `icon_v` when they add or replace an image. A says "replaces". At the first arrival of images after missing files, a cached HTML 200 for the URL can survive at `?v=1` (HTTP cache or dev-server fallback; `sw.js:52` does not cache non-ok responses).
* **Rationale & Recommendation:** Use B's wording in A, which owns the pointer.

### `buildModel()` "never rejects" is asserted, not enforced - Severity: Nit
* **Reviewer Lens:** `design_critic`, `codebase_details` (id `design_critic-4-5`, and a smaller point of `codebase_details`)
* **Affected Scope:** B lines 145-156, 208, 254, 260-266
* **Discrepancy Description:** `open()` has `try/finally` and no `catch`. `load()` awaits two caught promises, then calls `store.read()`, `createQuestProgress`, `createGameProgress` and `cadernetaModel` unguarded. `questSummary` and `cadernetaModel` can throw on a malformed quest file. B line 208 lists "`buildModel()` gave null" as a case, but line 261 says the model is never null, so only the 4 000 ms timer yields null.
* **Rationale & Recommendation:** A throw becomes an unhandled rejection from a fire-and-forget `onPress`, and the sheet does nothing. Add `.catch(() => null)` inside the race so the "Caderneta did not load" path covers it. Remove the contradiction between lines 208 and 261.

### Budget model changes at Phase 4 - Severity: Nit
* **Reviewer Lens:** `design_critic` (id `design_critic-4-9`)
* **Affected Scope:** B lines 354, 544; A lines 57, 104, 445, 486
* **Discrepancy Description:** A second dynamic importer in Phase 4 makes the bundler hoist the core and store into a shared chunk. Nobody budgets it, and Phase 3's per-file measure stops matching Gate 8.
* **Rationale & Recommendation:** Add one sentence: X is measured at Phase 3's merge, and Phase 4 re-baselines the shared chunk.

### SVG cost figures are unmeasured - Severity: Nit (partly settled)
* **Reviewer Lens:** `design_critic` (id `design_critic-4-11`)
* **Affected Scope:** B lines 75 (P3-D9), 314-320
* **Discrepancy Description:** The SVG alternative cites "about 1 KB per icon" and "about 32 KB" as estimates. B insists on measure-first elsewhere, and its own `GLYPHS` module (six paths plus helpers) gzips to 466 B. The attribution-without-link half of this finding is settled (see Result) and is not counted.
* **Rationale & Recommendation:** Mark reason (1) as an owner instruction, not a technical rejection. Soften the figures or measure one multi-fill SVG icon.

### Image dedupe has no mechanism - Severity: Nit
* **Reviewer Lens:** `design_critic` (id `design_critic-4-12`)
* **Affected Scope:** B lines 220, 536 (Gate 3 step 11)
* **Discrepancy Description:** The gate asserts "no repeated URL" and "at most 32". `martelinho` appears in Lembranças and Achados, so two `img` elements share one URL. B says "requests each unique id once" with no mechanism (id-to-URL cache or shared preload). A failed image under an abort route is not reused from the memory cache.
* **Rationale & Recommendation:** This is a flake risk. Assert one request per unique id, or specify the dedupe.

### `wiki-sao-joao` is `V` in the data and `P` in the evidence - Severity: Nit
* **Reviewer Lens:** `codebase_details` (id `codebase_details-4-4`)
* **Affected Scope:** B line 201 and the find detail; A line 232; `data/festas.json:6`; `docs/evidence/play-mobile-v3/sources.md:16`
* **Discrepancy Description:** A drops any source row that is not `V`. B shows the source link from `festasDoc.sources`. For the five Sao Joao finds that source is `wiki-sao-joao`. `festas.json:6` marks it `V`. `sources.md:16` marks it `P` ("Este artigo nao cita fontes confiaveis"). The Mochila would link a source that the evidence file says backs no claim. The data already had this gap.
* **Rationale & Recommendation:** Add one line to B: the link shows whatever `festas.json` holds.

### "30 landmarks" is not guaranteed by the code - Severity: Nit
* **Reviewer Lens:** `codebase_details` (smaller point, no numbered id)
* **Affected Scope:** B lines 120, 180; `src/data.js:26-49`, `:265-277`
* **Discrepancy Description:** B states "30 localized rows". `cleanLandmarks` drops rows without finite coordinates, and a load failure substitutes placeholder landmarks. The 30 holds today.
* **Rationale & Recommendation:** Say "30 on the shipped data", or assert the count from the file.
