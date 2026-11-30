# Goldfish Review Report: play-mobile-v3, round 1

**Target:** `docs/specs/play-mobile-v3.md` (lines 1-753, draft 1)
**Mode:** REVIEW, round 1. The branch `spec/play-v3` was cut from main 86efe4d. hud-one phases 3-8 are not built yet, so the reviewers judged them as dependencies, not as errors.

## Reviewer Status

| Reviewer | Status | Standard | 🔴 | 🟡 | 🟢 |
| --- | --- | --- | --- | --- | --- |
| `design_critic` | completed | feature-spec-standard.md | 0 | 16 | 15 |
| `structural` | completed | feature-spec-standard.md | 3 | 11 | 14 |
| `implementation_readiness` | completed | implementation-readiness-standard.md | 0 | 20 | 11 |
| `codebase_details` | completed | none (code check) | 0 | 10 | 17 |
| **Total (raw)** | | | **3** | **57** | **57** |

Persona path notes: `design.md`, `codebase-details.md` and `implementation-readiness.md` do not exist. The reviewers used `agents/design_critic.md`, `agents/codebase_details.md` and `agents/implementation_readiness.md`.

Coverage notes:
- `design_critic` and `implementation_readiness` did not open `src/walk.js`, so `walk.js:375` (crowdBody) is unverified by them. `codebase_details` verified it.
- `structural` checked structure and internal consistency, and did only spot checks against the code.

Confirmed correct by two or more reviewers:
- `hud.js:578-580`, and the action priorities 40 / 25 / 20 / 10.
- `festas-core.js:305` `cadernetaModel`, and `people.js:719` `ND = lite ? 0`.
- 30 landmarks, 22 glossary entries, and 329 / 191 calls in `perf/budgets.json`.
- The Semana Santa end-3 / end-2 dates, and the sums of the budget table.

## Cross-reviewer themes (deduplicated)

Each theme lists the highest severity any reviewer gave it, then the matching finding ids.

| # | Theme | Max | Lines | Findings |
| --- | --- | --- | --- | --- |
| T1 | The pet-stroke quiet rule has two scopes. D25 and the pets section turn off only hearts and the purr. CUJ 10 and the Phase 10 gate also ban the `pet-stroke` action. | 🔴 | 95, 157, 368, 721 | structural-1-3, design_critic-1-8, codebase_details-1-9, implementation_readiness-1-12 |
| T2 | The level-3 dog follow (40 m) contradicts the home-circle rule (`home_m` ≤ 6) and the R8 spacing. | 🔴 | 363, 366, 646 | structural-1-1, design_critic-1-9, implementation_readiness-1-11 |
| T3 | The `sao-joao-<year>` badge cannot be derived. The save keeps only today's count and the yearly totals. | 🔴 | 220, 226, 379, 509 | structural-1-2, implementation_readiness-1-1 |
| T4 | The `roda-gigante` wheel adds a fifth desktop call over the 4-call `dress` sites cap. | 🟡 | 549, 610, 615 | structural-1-7, design_critic-1-2, implementation_readiness-1-15, codebase_details-1-5 |
| T5 | The cortejo figure counts (13 / 22 / ≤ 40) do not fit the pools (12 / 36). There is no `lite` thinning rule. | 🟡 | 301, 576-577, 611 | structural-1-8, design_critic-1-3, implementation_readiness-1-15 |
| T6 | Gate 2 probes the start point with `time=day`. The festival sites, the night lights and the lookNow clock are never hard-gated. | 🟡 | 199-203, 617, 629-632 | design_critic-1-1, codebase_details-1-1, implementation_readiness-1-15 |
| T7 | The `when.day` grammar cannot express ranges, "from sunset" or the midnight wrap. | 🟡 | 284, 554 | structural-1-9, design_critic-1-10, codebase_details-1-7 |
| T8 | The "Rua do Souto" and "Sé front" anchors are neither landmarks nor `points`. `monte-picoto` is missing. | 🟡 | 301, 552, 563, 575, 703 | structural-1-10, implementation_readiness-1-16, codebase_details-1-6 |
| T9 | The Congregados is about 80 m from the Avenida. The 60 m religious rule may reject the Avenida props and the rusga loop. | 🟡 | 301, 549, 560, 564 | codebase_details-1-10, implementation_readiness-1-16 |
| T10 | The `fogo-encerramento` row cites a calendar note, not a `sources` id. | 🟡 | 567 | structural-1-11, codebase_details-1-14, design_critic-1-N7 |
| T11 | The pets schema drifts: the `ui` keys, the coat words outside the 12 ids, and the coat words missing from the glossary. | 🟡 | 352, 428, 432-455, 467 | structural-1-12, implementation_readiness-1-10, design_critic-1-N8, codebase_details-1-16 |
| T12 | The word counts (120 vs 126, 142 vs 148, Cidade 1/25) disagree, and the 22 existing entries have no `cat`. | 🟡 | 42, 121, 459, 464, 711 | structural-1-13, implementation_readiness-1-8, implementation_readiness-1-21, design_critic-1-N4, codebase_details-1-17 |
| T13 | The `dress` "no text" claim is false. The walk-entry toast has no owning phase. | 🟡 | 23, 246, 599, 703, 729 | structural-1-6, implementation_readiness-1-20, design_critic-1-N12 |
| T14 | The `check:play3` warn and fail dates conflict, and `--strict` can block unrelated phases. | 🟡 | 64, 89, 579, 641, 679 | structural-1-14, codebase_details-1-15 |
| T15 | The Mochila cannot build `caderneta`, because the readers are private and `model()` is null before the first open. | 🟡 | 186-187, 334-336, 707 | implementation_readiness-1-5, codebase_details-1-2 |
| T16 | The learn contract is missing: `wordSources` vs hud-one `festasWords`, late providers, `openBook`, the card event, and the `m:` prefix. | 🟡 | 195, 337, 345, 347, 723 | implementation_readiness-1-6, design_critic-1-6, codebase_details-1-3, design_critic-1-N1 |
| T17 | The `galao` souvenir reads errand passes that `learn.summary()` does not expose. | 🟡 | 347, 487, 495 | implementation_readiness-1-9, codebase_details-1-4, design_critic-1-N5 |
| T18 | Many new words have binds outside the schema, or can never win `pickNearest`. | 🟡 | 343-345, 463-471 | implementation_readiness-1-7, design_critic-1-11, design_critic-1-12 |
| T19 | Visit mode ("write nothing") does not cover pets and postcards, or `?now=` without a visit. | 🟡 | 94, 163, 203 | implementation_readiness-1-13, design_critic-1-13 |
| T20 | Hammers and props "at the hand" cannot be placed. The arm swing runs in the shader, and close walkers are rigged models. | 🟡 | 257-258, 312, 375-380 | implementation_readiness-1-17, design_critic-1-4, design_critic-1-N14 |
| T21 | On `lite`, children are drawn as adults. This breaks the hammer and tap rule by kind. | 🟡 | 374 | design_critic-1-5, codebase_details-1-N9 |
| T22 | The Phase 7 "three days → level 2" test fails under D5 and `LEVEL_DAYS`. | 🟡 | 75, 322, 715 | implementation_readiness-1-14, design_critic-1-N6 |
| T23 | Phase dependencies and file lists are incomplete: 065/066, Phase 6 needs Phase 5, the `main.js` wiring, the audio module. | 🟡 | 674, 686-719 | structural-1-5, implementation_readiness-1-2, implementation_readiness-1-3, implementation_readiness-1-18, structural-1-27 |
| T24 | The KeyC and KeyH game-mode keys vs the hud-one key fixture rule. | 🟡 | 72, 260 | design_critic-1-16, codebase_details-1-N10 |

---

## Findings by reviewer

### design_critic

| ID | Sev | Lines | Discrepancy | Rationale / recommendation |
| --- | --- | --- | --- | --- |
| design_critic-1-1 | 🟡 | 46, 617, 629-632 | Gate 2 probes only the /play walk start near the Arco. The Praça is about 550 m away, beyond `SITE_FAR_M` 450, so the Natal and São João probes measure almost none of `dress`. Gate 3 is report-only, and line 632 lets a failing peak date drop to rule 3. `time=day` hides the night lights mesh. | G7 is not proven. Make gate 3 hard at the Praça, the Avenida and the Sé on festival dates. Drop or override `time=day` when `--date` is given. Do not demote failing dates. |
| design_critic-1-2 | 🟡 | 549, 610, 615, 628 | `roda-gigante` adds a desktop mesh over the exact 4-call sites cap that gate 1 asserts. | Count it (5 / 11), or rotate it inside the merged mesh. |
| design_critic-1-3 | 🟡 | 301, 564-565, 576-577, 611 | `figures` ≤ 40 vs pools of 12 / 36. Ecce Homo and Enterro have 22 figures, bombos has 13. There is no thinning rule. | Cap at the desktop pool size. Define the `lite` reduction with a unit test in `cortejoPose`. |
| design_critic-1-4 | 🟡 | 312, 375 | Props placed "at the hand" on the CPU, but the arm swing runs in the vertex shader (`people.js:323-331`). Walkers within 35 m are rigged GLBs (`people.js:27, 864-883`), which covers the 25 m hammer radius. | Attach props to a body-fixed point, or exclude carriers from the model path. `people.near` should report the model state. |
| design_critic-1-5 | 🟡 | 374 | On `lite`, every kind draws the adult build (`people.js:40, 467`), but `wkind` keeps child and elderly. Phone players see an adult with a hammer that cannot be tapped. | On `lite`, give hammers only to kinds 0 and 3, or tap by the drawn build. |
| design_critic-1-6 | 🟡 | 195, 337, 345 | `createLearn` exists only on /play, inside the missions chunk (`main.js:1532-1544`, `:122`). The dressing and pets chunks load independently. On `/`, pets have no `learn.meet`, so the CUJ 1 phrase-book outcome cannot happen. | Specify `learn.addProvider(fn) -> off`. State the `/` behaviour of pets and words. |
| design_critic-1-7 | 🟡 | 459, 466, 651 | Adding "o bolo-rei" to the glossary orphans `w:bolo-rei` (`festas.json:157`) and its Leitner box under hud-one `feedWords`. The same race applies to Mochila vs festas `f:` keys. | Migrate the shadowed fed-key box to the glossary key, or keep bolo-rei out of the glossary. |
| design_critic-1-8 | 🟡 | 95, 157, 368, 721 | CUJ 10 and the Phase 10 gate ban `pet-stroke` near a procession. D25 and line 368 turn off only hearts and the purr. Fiel and Riscas live by the Sé. | See T1. Add the action ban to pets, or relax the gate. |
| design_critic-1-9 | 🟡 | 363, 366, 646 | The level-3 dog follow (40 m) breaks the home circle and the R8 spacing. The pet carries its priority-15 action into mission zones. | Define a follow mode that suppresses the stroke near `PET_PERSON_M` / `PET_FIND_M`, or drop the follow. |
| design_critic-1-10 | 🟡 | 284, 554 | `when.day` names single days only. It cannot express "to 6 January", "17:30 the first day, sunset after", or the rusga midnight wrap. | Add `{from_day, to_day}` and `lights: "sunset"`. Define the wrap semantics with tests. |
| design_critic-1-11 | 🟡 | 344, 463-471 | `pickNearest` breaks ties by distance, then glossary order (`learn-core.js:111`). These pairs share an anchor: palácio / azulejo, santuário / escadaria, mosteiro / claustro, rua / calçada / passeio. Only the first word of each can show. | G3 is not met in practice. Add a rotation rule or distinct points, and a gate state that reaches each id. |
| design_critic-1-12 | 🟡 | 343, 463-471 | Binds outside the schema: passeio, passadeira, pilarete, ponte, túnel, passagem, muralha, rio, pombo, trela, táxi, prédio, folha. `trela` cannot be reached on `lite`. | List each bind kind with its source and owner, or cut the word. |
| design_critic-1-13 | 🟡 | 94, 163, 203 | `earn(calendarId)` detects a visit only for windowed items. Strokes and postcards would write during a visit, which contradicts D24 and CUJ 11. | Pass `isVisit: () => !!visit` (`main.js:444, 1284-1301`) to every part. Define writes under `?now=`. |
| design_critic-1-14 | 🟡 | 377, 379, 509 | Received taps (one per 20 s) count toward milestones. A player standing still earns the badge in about 5 min, against D9. The day resets at Lisbon midnight in the middle of the peak night. | Count only given taps. Key the day to the festival night. |
| design_critic-1-15 | 🟡 | 399, 562, 564 | `wiki-sao-joao` carries a "no sources" tag but is rated V, and it backs the rusga and Parque da Ponte props. | Against G8. Mark it P and back it with `sj-brochuras`, or add a sign-off rule. |
| design_critic-1-16 | 🟡 | 72, 260 | New C and H keys vs the hud-one rule "no action may take a key from the non-HUD rows" (`hud-one-v1.md:688-693`, `game.js:936-947`). There is no runtime clash (`hud.js:577`), but the fixture may fail. | State that the rows are scoped by mode, and amend the fixture in Phase 3. |
| design_critic-1-N1 | 🟢 | 337, 345 | `wordSources` changes the hud-one `festasWords` contract. | Record it as a dependency change. Prefix Mochila keys (`m:`). |
| design_critic-1-N2 | 🟢 | 139 | "250 m east": the Praça and the Avenida are about 185 m apart. On `lite`, the market is not drawn from the square. | Fix the distance and note the `lite` behaviour. |
| design_critic-1-N3 | 🟢 | 307, 548-549 | Two sites 185 m apart, with one site allowed on phones: walking between them swaps the 18 m tree in and out of view. | Add hysteresis, or give the tree its own light site. |
| design_critic-1-N4 | 🟢 | 121, 464, 711 | "Cidade · 1/25" vs 23 listed words. The existing entries have no `cat`. | See T12. |
| design_critic-1-N5 | 🟢 | 495 | `galao` pass not in `summary()` (`learn.js:326-328`). | See T17. |
| design_critic-1-N6 | 🟢 | 715 | Level 2 needs 3 distinct stroke days. | Specify the stroke days. |
| design_critic-1-N7 | 🟢 | 567 | `fogo-encerramento` source is not a `sources` row. | Add `sj-programa`. |
| design_critic-1-N8 | 🟢 | 428, 434-453, 467 | Resident coats fall outside the 12 ids. Five coat words are not glossary entries. | See T11. |
| design_critic-1-N9 | 🟢 | 364, 643 | The pets shader compiles on first show. R6 does not cover it. | Precompile during the walk load. |
| design_critic-1-N10 | 🟢 | 227 | "Nothing leaves the device", but the new events go to `p3d:event` (`events.js:1-6`). | Qualify the claim. Fix each event's payload. |
| design_critic-1-N11 | 🟢 | 239 | `menu.add` has no visibility predicate (`hud.js:536`). | Say that `sorte-off` is added and removed on window change. |
| design_critic-1-N12 | 🟢 | 23, 246, 703, 729 | The `dress` toast is text. | See T13. |
| design_critic-1-N13 | 🟢 | 257 | A per-figure `shirt` needs `instanceColor` update ranges (`people.js:375-380, 428-432`). | Specify the update. |
| design_critic-1-N14 | 🟢 | 374 | `hash(i, nightSeed)` keys a recycled slot (`people.js:874`), so the 60 s rest is per slot, not per person. | Document it. |
| design_critic-1-N15 | 🟢 | Alternatives | Missing alternative: reuse `dogGeometry()` / `dogMaterial()` (`people.js:261-304`) for the pets. | Add it with its trade-off. |

### structural

| ID | Sev | Lines | Discrepancy | Rationale / recommendation |
| --- | --- | --- | --- | --- |
| structural-1-1 | 🔴 | 363, 366 | The level-3 dog follow (40 m) vs "moves only on `walk.free` cells inside its home circle" with `home_m` ≤ 6. | An implementer cannot satisfy both rules. Drop the follow, or define a follow state with a leash, a free-cell rule and a Phase 7 test. |
| structural-1-2 | 🔴 | 220, 226, 379, 509 | The badge `sao-joao-<year>` is "derived, never stored", but `sorte.day {ymd, n}` and `sorte.years` lose the daily peak. | The badge is not derivable. Store `sorte.best: {year: n}`, or record it in `items`, and update the schema and the Phase 2 tests. |
| structural-1-3 | 🔴 | 95, 157, 368, 721 | D25 and line 368 turn off only hearts and the purr ("Pets stay"). CUJ 10 and the Phase 10 gate assert no `pet-stroke` within 40 m. | The gate fails an implementation that follows D25. Align them. |
| structural-1-4 | 🟡 | 41, 63, 91, 727-736 | "G2" names both a goal and the pt-PT reviewer gate. hud-one adds a third G namespace. | Rename the rollout gates (R-look, R-text). Qualify foreign ids. |
| structural-1-5 | 🟡 | 674, 686-699 | Line 674 says Phases 2-11 need 065 and 066. The Depends-on column lists them only for Phase 2. | Make the column and the text agree. |
| structural-1-6 | 🟡 | 23, 91, 246, 599, 703, 729 | `dress` "has no text", but a `dress` walk-entry toast exists with no owning phase. | Unreviewed text can go live at G-look. Assign the toast to a text-gated phase, or state that `dress` shows no toast. |
| structural-1-7 | 🟡 | 549, 607-615 | The wheel makes a 5th desktop call. The 10-call total is not the worst case. | See T4. |
| structural-1-8 | 🟡 | 301, 576-577, 611 | `figures` ≤ 40 vs a budget of 12 / 36. The authored cortejos have 13, about 22 and about 25 figures. | See T5. |
| structural-1-9 | 🟡 | 284, 551, 554 | The `when.day` grammar has no range form. Line 551 gives a full date without `year`. | Add a range form, with tests. Show `year: 2026`. |
| structural-1-10 | 🟡 | 272, 283-287, 301, 552, 563, 575, 703 | The anchors "Rua do Souto" and "Sé front" are not resolvable. One site has two anchors. | See T8. Add the points, one anchor per site. |
| structural-1-11 | 🟡 | 567 | The `fogo-encerramento` source is not a `sources` id. | Add a sources row, or drop the row. |
| structural-1-12 | 🟡 | 352, 428, 432-455, 467 | The `ui` schema misses `wag`, `level` and `days`, and `friends` has no text. The coats are not `{base, second, pattern}`. The coat words are not in the glossary. | See T11. |
| structural-1-13 | 🟡 | 42, 121, 459, 466 | G3 says 120 / 142, Content says 126 / 148. bolo-rei is double-counted. Cidade is 1/25 vs 23 listed. | Use one number in G3, Content and the Phase 5 gate. |
| structural-1-14 | 🟡 | 64, 89, 579, 641 | Three different `check:play3` warn rules, and `--strict` runs in every phase. | Define one warn and fail rule per set in Phase 0. |
| structural-1-15 | 🟢 | 25, 171, 653 | Heading names differ from the standard (Problem Statement, Proposed Architecture, Alternatives Considered). | Rename them. |
| structural-1-16 | 🟢 | 634, 653 | Risks comes before Alternatives. | Swap them. |
| structural-1-17 | 🟢 | top | No Change log or Review status section. | Add both. |
| structural-1-18 | 🟢 | 5, 7 | The related specs are not linked. | Use relative links. |
| structural-1-19 | 🟢 | 397, 399, 404 | Sources table: prose in a URL cell, `wiki-sao-joao` has no URL, inconsistent bold. | Give one URL per row. |
| structural-1-20 | 🟢 | 231, 238 | The Mochila and Martelinhos texts lack en and ru. | Give all three languages. |
| structural-1-21 | 🟢 | 455, 473, 599 | Pet lines and ui rows are run-on paragraphs. | Use tables (key, pt, en, ru). |
| structural-1-22 | 🟢 | 276, 301, 562, 579 | The `dressing.json` example lacks `sound`, `near_ok`, `hours_basis` and `year`. | Add them. |
| structural-1-23 | 🟢 | 65-95, 732-741 | Open questions 2, 4 and 8 restate D11, D14 and D19. | Cross-reference or merge. |
| structural-1-24 | 🟢 | 56 | `people.js:718`: `ND` is at line 719. | Cite the symbol, not the line. |
| structural-1-25 | 🟢 | 382-384, 717 | The chunk budget omits `play3-audio.js` and the CSS. | Add a row. |
| structural-1-26 | 🟢 | 707-719 | The analytics events appear only in the phase text. | Add an Analytics subsection. |
| structural-1-27 | 🟢 | 709, 711, 723 | Phase 4 omits `main.js`. Phase 11 has no gate state for map dressing. Phase 5a/5b has no table row. | Add the file, the state and the row. |
| structural-1-28 | 🟢 | 196-197, 628 | `debug.play3` is `__braga.play3` (`main.js:90`). | Say so once in the Flag section. |

### implementation_readiness

| ID | Sev | Lines | Discrepancy | Rationale / recommendation |
| --- | --- | --- | --- | --- |
| implementation_readiness-1-1 | 🟡 | 220, 226, 379, 509 | The `sao-joao-<year>` badge cannot be derived. | Add `sorte.best`, update it in `sorteTap`, and add a test. See T3. |
| implementation_readiness-1-2 | 🟡 | 363, 412-426, 694, 713 | `petsErrors` requires the breed words as glossary ids, but those entries arrive in Phase 5. Phase 6 depends only on Phase 0. | `--strict` fails. Make Phase 6 depend on Phase 5, or move the entries. |
| implementation_readiness-1-3 | 🟡 | 196, 339, 709, 713 | Phases 4 and 6 omit the `src/main.js` wiring (`play3Walk?.update`, the pets chunk). | Add `main.js` with the exact options. |
| implementation_readiness-1-4 | 🟡 | 306, 312, 336, 339, 352-380 | No factory signatures for pets, `martelinho.js` and `play3-walk.js`. `createCortejo` lacks `heightAt`. The `quietNear` source is unwired. | Give each module an exact `create…({…}) -> {…}`. |
| implementation_readiness-1-5 | 🟡 | 334, 336, 707 | The Caderneta readers are private (`caderneta.js:36-81, 287-296`), and `model()` is null before the first open. `learn` is created lazily (`main.js:1532-1544`). | Add a `caderneta.js` export to Phase 3. Pass getters. |
| implementation_readiness-1-6 | 🟡 | 336-347, 723 | Unspecified: `wordSources` vs `festasWords`, the `syncWords` triggers, `openPhraseBook` (the api is `{update, dispose}`, `learn.js:411`), the "card open event", and meet vs fed path in CUJ 1. | List the full learn api and the migration. |
| implementation_readiness-1-7 | 🟡 | 343-345, 463-471 | Many binds lie outside the ten keys. `rank` on glossary words does not exist (`learn-core.js:65-105`). "Cut if no data" leaves the scope open. | Give every entry a concrete bind and rank, or cut it. |
| implementation_readiness-1-8 | 🟡 | 121, 343, 464, 711 | The 22 existing entries get no `cat`. Cidade 1/25 needs `se` and `arco`. | Add an assignment table. |
| implementation_readiness-1-9 | 🟡 | 347, 495 | The `galao` souvenir needs errand passes. `summary()` has none (`learn-core.js:154, 246-248`). | Name the field. |
| implementation_readiness-1-10 | 🟡 | 352, 428, 432-453, 467 | Coats are free text, colour words are missing from the glossary, and the pattern enum is not fixed. | Fix the enum. Write each coat as `{base, second, pattern}`. |
| implementation_readiness-1-11 | 🟡 | 366 | Pet movement contradicts itself (`come` 4 m, follow 40 m vs `home_m` ≤ 6). | State the leash rule per state. |
| implementation_readiness-1-12 | 🟡 | 95, 157, 301, 368, 378 | Is the 60 m quiet rule permanent? (riscas, fiel, mel, max and trovao would never show hearts.) Which "quiet set", dressing or `windowsAt().quiet` (`festas-core.js:263-279`)? Is the distance measured to the centre or the outline? | Pick one source and one basis. |
| implementation_readiness-1-13 | 🟡 | 94, 163, 203 | Visits do not cover pets and postcards, or `?now=` (`live.js:293-301`). | Define `inVisit` from the `main.js` visit state (`:1551`). |
| implementation_readiness-1-14 | 🟡 | 75, 322, 715 | "Three days → level 2" fails with `LEVEL_DAYS = [1, 3, 7]`. | Specify strokes on three days. |
| implementation_readiness-1-15 | 🟡 | 549, 565, 576-577, 610-611, 629 | The wheel breaks the cap. The 22-figure cortejos exceed the phone pool of 12. The `time=day` probe never measures lights. | See T4, T5, T6. |
| implementation_readiness-1-16 | 🟡 | 301, 542, 549, 552, 560, 563-566, 575, 703, 717, 719 | Rua do Souto is not a point. `monte-picoto` is not added. The Congregados is about 80 m from the Avenida. Site layout is given only in words. | Add the points. Check the Avenida now. Give layout rules. |
| implementation_readiness-1-17 | 🟡 | 257-258, 375-376, 380 | The hand attach point is undefined (shader swing `people.js:414-418`, rigged `:879-883`). "Hop" has no API. `nightSeed` and the cyclist kind are undefined. Slots are reused (`:874`). | Define `people.near`, `handAt` or an offset, `hop(i)`, and the hash inputs. |
| implementation_readiness-1-18 | 🟡 | 86, 715-719 | "`game-audio.js` or `play3-audio.js`" leaves the file open. Phases 7 and 9 list no audio file. | Name one module and its API. Add it to Phases 7, 8 and 9. |
| implementation_readiness-1-19 | 🟡 | 313, 367, 613 | The shared play3 `Points` cloud has no owner. It sits in the dressing group, but `?play3=pets` must work alone. | Name one owner, a phase and an API. |
| implementation_readiness-1-20 | 🟡 | 21, 246, 599, 703 | The `dress` toast is text with no part or phase. | See T13. |
| implementation_readiness-1-21 | 🟢 | 42, 459 | 120 / 142 vs 126 / 148. | Align them. |
| implementation_readiness-1-22 | 🟢 | 344, 464 | No units for provider `extra` x/z (`pickNearest` uses scene units, `learn-core.js:110`). | State the units. |
| implementation_readiness-1-23 | 🟢 | 352, 415-424 | `word: {m, f}` vs single strings for some breeds. | Align them. |
| implementation_readiness-1-24 | 🟢 | 133 | Landmarks have no `name_en`. | Name the source of the English name. |
| implementation_readiness-1-25 | 🟢 | 322 | `VISIT_M` duplicates the festas-core export. | Import it or rename it. |
| implementation_readiness-1-26 | 🟢 | 145, 241, 719 | "Sorte n" is ambiguous (day, year or total). | Pick one. |
| implementation_readiness-1-27 | 🟢 | 701 | The `needs` file list is not given. | List the files. |
| implementation_readiness-1-28 | 🟢 | 499-504 | `grant()` behaviour for items without years is undefined. | Define it. |
| implementation_readiness-1-29 | 🟢 | 599 | No phase owns the `ui.js` rows. Phase 4 omits `locales/ui.js`. | Assign the rows per phase. |
| implementation_readiness-1-30 | 🟢 | 192 | Unknown `?play3=` parts, and whether PLAY is required (`main.js:122`), are unstated. | State both. |
| implementation_readiness-1-31 | 🟢 | 554 | Two Natal light triggers (clock vs atmosphere). | Say which one wins. |

### codebase_details

| ID | Sev | Lines | Discrepancy | Rationale / recommendation |
| --- | --- | --- | --- | --- |
| codebase_details-1-1 | 🟡 | 88, 199-203, 629 | `lookNow = life.live.now()` is wall time or `?now=` (`live.js:301`). The scene hour outside live mode is `PRESET_HOUR` (`traffic-model.js:28, 236`; `life.js:1222-1225`; `streetscape.js:1817`). The probe pins `time=day&live=0` (`perf/budgets.json:5`). | Lights and `when` read different clocks, and gate 2 never measures a lit night. Define lookNow as the scene clock. Add a `--hash` or `--time` option. |
| codebase_details-1-2 | 🟡 | 186-187, 334-336 | There is no code path to build `caderneta`: the readers are private (`caderneta.js:39-42, 58-78`), and `model()` is null before `open()` (`:79, 289`). No phase lists the file. | Add a `buildModel()` export in Phase 2 or 3. Pass a function. |
| codebase_details-1-3 | 🟡 | 337, 345, 715 | `wordSources` contradicts hud-one `festasWords` (`hud-one-v1.md:1040-1051`). There is no Mochila key prefix and no byCat rule for fed keys (`:987-990`). | Record it as an amendment to hud-one D5. Give the prefix and the rule. |
| codebase_details-1-4 | 🟡 | 347, 487, 495 | `galao` passes live in `errands.galao.passes` (`learn.js:275, 327`; `learn-core.js:246-249`), not in `summary()`. | Add `errands` to `summary()`, or a `passed(id)` method. |
| codebase_details-1-5 | 🟡 | 549, 610, 615 | natal/republica and natal/avenida are about 186 m apart, both inside 350 m. 2 + 2 + 1 = 5 calls vs a cap of 4. | See T4. |
| codebase_details-1-6 | 🟡 | 301, 552, 563, 575, 703 | "Rua do Souto" is not a landmark or point. The three sites fail `dressingErrors`. | Add a `rua-do-souto` point from `roads.json`, or allow road anchors. |
| codebase_details-1-7 | 🟡 | 284, 554 | `when.day` cannot say "to 6 January" or "from sunset". | Add `until` and `from: "sunset"`. |
| codebase_details-1-8 | 🟡 | 562, D15 | The cascata with a São João Baptista figure gets a Look card. This relaxes play-mobile-v2 §3.10 (`play-mobile-v2.md:177`). | Record it in D15 or a new Decision, or keep the cascata card-only. |
| codebase_details-1-9 | 🟡 | 95, 157, 368, 721 | Quiet scope: hearts only vs no stroke action. | See T1. |
| codebase_details-1-10 | 🟡 | 301, 549, 560, 564 | The Congregados is about 80 m from the avenida-central centre (`landmarks.json:1592-1593, 2805-2806`). The market, the arches and the rusga loop likely fall inside 60 m. Only the Parque da Ponte has `near_ok`. | Measure in Phase 0. Move the props, or add sourced `near_ok` entries. |
| codebase_details-1-N1 | 🟢 | 28 | "four kinds of street furniture": `learn.json` binds 6 kinds plus `terrace` (`:103, 147, 151-163`). | Fix the count. |
| codebase_details-1-N2 | 🟢 | 139 | 250 m vs about 186 m. | Fix the distance. |
| codebase_details-1-N3 | 🟢 | 459 | Only bolo-rei, luzes and elevador are festas `words` (`festas.json:144-162`). Feira, mercado, pudim, miliário and cidade are missing. | Correct the list. |
| codebase_details-1-N4 | 🟢 | 392-404 | `sj-cortejo`, `sj-cascatas` and `ss-brochure` already exist (`festas.json:7-9`). | Say whether the new rows replace them or sit beside them. |
| codebase_details-1-N5 | 🟢 | 322, 356 | VISIT_M, PET_PERSON_M and 60 m duplicate `festas-core.js:17`. | Import them. |
| codebase_details-1-N6 | 🟢 | 271, 301 | `quiet: true` vs festas `kind: 'quiet'` (`festas.json:112`). | Align the terms. |
| codebase_details-1-N7 | 🟢 | 312, 621 | `makePool` sets `receiveShadow = true` (`people.js:351`). | `cortejo.js` must reset it. |
| codebase_details-1-N8 | 🟢 | 258 | `sampleWalkers()` exists (`people.js:993-999`). The path to the crowd is `life.street.built.people` (`life.js:1341`). | State the wiring. |
| codebase_details-1-N9 | 🟢 | 374 | Kind 3 is "shopper". `lite` draws every kind as an adult. | See T21. |
| codebase_details-1-N10 | 🟢 | 72, 260 | KeyC and KeyH are game-mode keys (`game.js:936, 944`). There is no runtime clash (`hud.js:577`). | Note that the rule is scoped by mode. |
| codebase_details-1-N11 | 🟢 | 701 | `verify.mjs` `needs` means all files must exist (`verify.mjs:78`). | Use `needs: []`. |
| codebase_details-1-N12 | 🟢 | Phases 2, 4 | `/data/mochila.json` needs a vercel.json noindex row (`vercel.json:47-52`). | Add it. |
| codebase_details-1-N13 | 🟢 | 583 | check:models MAX_TOTAL is 600 000 (`count-tris.mjs:15`), and today's total is 536 565. Nine new models may exceed it. | Mention the total limit. |
| codebase_details-1-N14 | 🟢 | 567 | The calendar source note is not a `sources` id. | Add an `sj-programa` row (`calendar.json:213-214`). |
| codebase_details-1-N15 | 🟢 | 89, 641, 679 | The warn dates differ, and `--strict` runs every phase. | See T14. |
| codebase_details-1-N16 | 🟢 | 428, 432-453 | Resident coats fall outside the 12 ids. Only 6 colour words exist. | See T11. |
| codebase_details-1-N17 | 🟢 | 121, 210, 247, 487 | Cidade 1/25 needs `cat` on `se` and `arco`. learn-look always sets `name` (`learn.js:346`). `learn` is null in map mode before the first walk (`main.js:1532-1544`). | State all three. Fix the name in Phase 5. |

## Dependencies on unbuilt hud-one phases (not errors)

These are dependencies, not errors:
- Menu groups `play` and `settings`, and `menu.add` (line 238).
- `feedWords` (lines 337, 345).
- The "+n" mark (line 667).
- The calendar path "In the city › Go there" (CUJ 11).
- `.hud-foot` (line 247).
- Line 674 acknowledges them. See structural-1-5 for the mismatch in the phase table.
