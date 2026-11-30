# Resolution of EGM round 2: Phase 2 spec (Mochila core, store, data)

Target: `docs/specs/play-mobile-v3-phase-2.md`, now Rev. 3. Findings: `docs/egm-review/play-mobile-v3-phase-2-round2.md`. Earlier: `docs/egm-review/play-mobile-v3-phase-2-round1-resolution.md`. Resolved 2026-11-30 on `spec/play-v3`. Only docs changed; the stand-in files under `docs/evidence/play-mobile-v3/phase-2-standin/` are new evidence, not source.

Result: 5 Majors, all FIXED. 17 Nits, all FIXED (merged ids share one answer). 2 findings were already settled and are not counted. No CONTESTED row. Phase 3 Rev. 3 was edited in the same pass so the two specs agree.

## Measured byte numbers (the REOPENED item)

The old ceiling of 2 200 B was a subtraction from the parent's 6 000 B. It is gone. I wrote a plain, un-golfed stand-in of the planned code from the contracts (`docs/evidence/play-mobile-v3/phase-2-standin/mochila-core.js`, `mochila-rules.js`, `mochila-store.js`, with the real `./festas-core.js` import left external). I ran its logic in node: the three `hash01` pins match, `sorteTap` and `grant` give the values the spec states, `__proto__` and `constructor` ids are safe, the store guard and the `-bad` copy work. I then bundled it with `rolldown` 1.2.11 (the bundler of Vite 8), `--format esm --minify --platform browser --external ./festas-core.js`, and ran `gzip -9`:

| Part | gzip | minified | Ceiling (stand-in + 30 %) |
|---|---|---|---|
| core + store | 2 576 B | 5 435 B | 3 349 B |
| rules alone | 847 B | 1 572 B | 1 101 B |
| all three in one chunk | 3 226 B | 6 807 B | 4 194 B |
| core alone / store alone | 2 346 B / 442 B | | |
| comparable `festas-store.js`, same command | 716 B | 1 282 B | |
| comparable built `caderneta` chunk (main `dist/static`) | 3 468 B | 7 387 B | |

The cut list is kept and ordered: `souvenirWords` first (measured at 128 B), then model icons, then the `years` cleaning. After the cuts: stop and report. The core and the store alone are 2 576 B, so the parent's 6 000 B limit for the whole `mochila` chunk cannot hold a Phase 3 sheet. Phase 2 records this as P2-R8 and pointer 13. The fallback the reviewer asked for is named: the Phase 3 spec sets its own measured ceiling (8 463 B), and the writer rules move out of that chunk (see design_critic-2-1 below).

## Majors

| Id | Result | Answer and evidence |
|---|---|---|
| design_critic-2-1 (REOPENED, byte ceiling) | FIXED | Measured, not guessed (table above). Gate 5 now has the exact commands for the real files, a path for a checkout without `node_modules` (`npm ci`, or the main checkout's `rolldown`, or `node_modules/rolldown/bin/cli.mjs`), the three ceilings, the cut list, and "stop and report". A recovery path exists: new P2-D11 moves `stroke`, `nightYmd`, `hash01`, `sorteTap`, `grant`, `visit` into `src/mochila-rules.js`, which keeps 847 B out of Phase 3's chunk; P2-R8 and pointer 13 flag the parent limit. The core no longer imports `festas-core.js`. |
| implementation_readiness-2-1 | FIXED | The Files table is the full write allowlist: it now lists `docs/specs/play-mobile-v3.md` (15 pointers), `docs/specs/play-mobile-v3-phase-3.md` (Prerequisites table, only if a name changed), `docs/evidence/play-mobile-v3/phase-2.json` (`git add -f`), `src/mochila-rules.js`, and the `feature_list.json` fields. It says the stand-in folder already exists and is not edited by the build. The `src/` diff is exactly five files. |
| implementation_readiness-2-2 | FIXED | Both specs now agree. `setVisitGuard(isVisit)` is the first statement of each installer that can write: `installMochila` (Phase 3), and the installs of Phases 4, 7 and 9 (idempotent; a writer's flag can be on without `play3=mochila`). Phase 3 pins the call with a source test; the behavioural refusal assertion moves to Phase 4's `postal` visit step, the first real writer (Phase 3 writes nothing, so a Phase 3 gate cannot show a refused write). `glossaryPt` and `normPt` are Phase 5 work: Phase 3 does not call `souvenirWords` (its P3-D7). Pointers 9 and 10 are rewritten; Phase 3 pointer 11 says the same. |
| implementation_readiness-2-4 | FIXED | `sorteTap` at the cap returns `{ gained: false, n: day.n, best: own(years, year) ? years[year].best : 0, milestone: null }` and does not create `years[year]`. An invalid `year` (`yearOk`: integer 2000-2999) returns `gained: false` and changes nothing. Gate 1 lists the exact return objects, the missing-entry case and the bad-year cases. I ran these in node on the stand-in. |
| codebase_details-2-1 | FIXED | Checked `festas-core.js:307-308`: `festive = doc ? … : null; festas = festive && …`, so `festas` is null with a null doc. The model now gives `stamps = { sets: [], routes: caderneta.routes ?? [], shards }` when `caderneta` is set and `festas` is null, and `stamps` is null only when `caderneta` is null; every `finds[].have` is false. A Gates case "festas null" calls the real `cadernetaModel` with `doc: null`. Phase 3's Prerequisites fact (a) is rewritten to match. I ran the case in node on the stand-in. |

## Nits

| Id | Result | Answer |
|---|---|---|
| design_critic-2-3 | FIXED | Simpler than comparing text: the `-bad` copy is written only when `-bad` holds nothing (the first damaged text stays). P2-D7, Store, P2-R6 and a Gates case say so. Trade-off recorded: a later, different bad text is not copied. |
| design_critic-2-4 (= implementation_readiness-2-5, codebase_details-2-2) | FIXED | The `pets[id]` and `places[id]` rows are two lines. |
| design_critic-2-5 | FIXED | `grant` (years rows) and `sorteTap` validate `year` with `yearOk`; Gates cases for 1999, 3000 and 2026.5. |
| design_critic-2-7 | FIXED | Pointer 12: the Phase 5 learn `summary()` test runs the Phase 2 model test against the real `summary()` (`errands.galao.passes`). |
| design_critic-2-8 (= implementation_readiness-2-10) | FIXED | One regex everywhere, `/\/(dressing\|mochila)/`. The `\|` note is before the Files table. Also corrected a wrong claim: `runPlay3` runs `play3-off` at `phone-p` and `desktop` in `en` only (`check-hud.mjs:2258-2260`), not "four sizes and three languages". |
| design_critic-2-9 | FIXED | Header: "This spec file itself changes no source file; the build changes the files in Files." |
| implementation_readiness-2-3 | FIXED | Reviewer called the gap real; ids come from repo data, so it stays a Nit. `own(o, k)` (`Object.hasOwn`) is used in `stroke`, `sorteTap`, `grant`, `visit` and the model; one `constructor` case per function in Gates 1. |
| implementation_readiness-2-6 | FIXED | `n` for `look` and `taps`: held, `max(1, years.length)` when the row has `years: true`, else 1; not held, 0. |
| implementation_readiness-2-7 | FIXED | The model reads `sight.id` only; a fixture `sights: [{ id: 'x' }]` test. |
| implementation_readiness-2-8 | FIXED | M3 and M4 apply to every Line of the file; the Line list is written under Data (12 `ui` values, item `word`, `gloss`, `sentence`, `hint`, badge `title`, `hint`). |
| implementation_readiness-2-9 | FIXED | Rule stated: no `fn` returns `undefined`, so `undefined` means "refused"; a test asserts a refused call gives `undefined` and an `fn` returning `false` gives `false`. |
| implementation_readiness-2-11 | FIXED | The `feature_list.json` fields are listed (as `braga-070` has them) and the `checkMochila` summary string is pinned (`12 items, 10 finds, 10 badges, 34 icons, 3 sources`). |
| implementation_readiness-2-13 | FIXED | See design_critic-2-1: `npm ci` or the main checkout's `rolldown`, and the fallback path. |
| codebase_details-2-3 | FIXED | Paths named: `festasDoc.sets[].finds[].word.pt`, `festasDoc.words[].word.pt`, `glossary[].line.pt` (verified on the real files). |
| codebase_details-2-4 | FIXED | Verified in the built chunks: `lisbonDay` lives in the shared `festas-store` chunk that `festas=1` loads. The core no longer imports `festas-core.js`; the rules do, in chunks that already have it. Both facts are in Contracts and Gate 5. |
| codebase_details-2-5 | FIXED | Null `festasDoc` gives one error and skips M7 `daily` and M13; null `dressingDoc` gives a notice per `look` item; the adapter imports `MISSIONS`. |
| codebase_details-2-6 | FIXED | Merged into the two answers above. |

Settled and not counted: `design_critic-2-2` (forward clock, round 1 F8) and `design_critic-2-6` (hud-one `normPt` cite, round 1 F1). I added the `hud-one-v1.md:1018` cite to P2-D6 anyway.

## New in Rev. 3 (own decisions, not from a finding)

- **`icon_v`** in `data/mochila.json` (rule M1: positive integer), the cache version of the icon images (answer to Phase 3 design_critic-2-3). The simplest fit for `public/sw.js`: cache-first and keyed by full URL, so `?v=<icon_v>` is a new URL. `sw.js` and `vercel.json` do not change.
- **`ui.no_caderneta`**: a 12th `ui` Line, so a disabled Caderneta book does not invite the failed action (Phase 3 design_critic-2-5).
- **`src/mochila-rules.js`** (P2-D11), with the numbers above.

## Scope narrowed or kept

- No change to `festas-core.js`, `learn-core.js`, `sw.js`, `vercel.json` (beyond the existing noindex row), or `dressing.test.mjs`.
- No new check API. No behavioural gate for the guard in Phase 3 (it would test nothing).

## Open after round 2

- The stand-in is a plain build. A real build may land lower (tighter code) or higher (extra logic); the ceilings carry +30 %.
- The parent limit of 6 000 B for the `mochila` chunk is flagged, not changed. The owner decides whether to restate it (P2-R8, pointer 13).
