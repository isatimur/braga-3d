# Resolution of EGM round 3: Phase 2 spec (Mochila core, store, data)

Target: `docs/specs/play-mobile-v3-phase-2.md`, now Rev. 4. Findings: `docs/egm-review/play-mobile-v3-phase-2-round3.md`. Earlier: `docs/egm-review/play-mobile-v3-phase-2-round1-resolution.md` and `docs/egm-review/play-mobile-v3-phase-2-round2-resolution.md`. Resolved 2026-11-30 on `spec/play-v3`. Only docs changed. Every finding was checked against the code first. Phase 3 was edited in the same pass (see `play-mobile-v3-phase-3-round3-resolution.md`, which holds the full evidence for the cross-spec findings).

Result: 1 Blocker FIXED. 4 Majors FIXED. 3 Nits FIXED. Nothing contested.

## Blocker

| Id | Result | Answer and evidence |
|---|---|---|
| implementation_readiness-3-2 (cross-spec), icon warn breaks `dressing.test.mjs` under `--strict` | FIXED (notice) | Verified: `scripts/dressing.test.mjs:507` and `:512` assert `check-play3 --strict` exits 0; `check-play3.mjs:114` exits 1 on any warning under `--strict`. Phase 3's icon rule now reports a missing file as a notice (exit 0, ignored by `--strict`) and a bad file as an error, so the test stays green and is not edited. Phase 11 turns the notice into a warning once all 34 files exist. This spec's sentence "`dressing.test.mjs` does not change" now says it holds in Phase 2 and in Phase 3, and why. The adapter text says Phase 3 spreads its icon errors and notices into the adapter's two arrays and `warnings` stays `[]`. |

## Majors

| Id | Result | Answer and evidence |
|---|---|---|
| codebase_details-3-2 (REOPENED vs round 1 F11), Gate 5 empty grep | FIXED | Verified: `src/main.js:124` is `const PLAY3_PARTS = ['dress', 'mochila', 'words', 'pets', 'sorte'];`, the only `mochila` match in `main.js` and `hud.js` at main `90ae44e`. The criterion is now `git diff main -- src/main.js src/hud.js` is empty (neither file is in the Phase 2 diff), and the text says a grep would show that one baseline hit and no other. |
| codebase_details-3-3 (cross-spec), `doc.books` | FIXED | Rule M5 pins `books`: exactly three rows `{ id, icon }`, no other key, ids `caderneta`, `guia`, `mapa`, in that order. The data sketch shows the three rows. The model section says `model.books` has three rows in that order, built by id. The model test asserts the ids equal `['caderneta', 'guia', 'mapa']` and the ids of `doc.books`, and reads `avail` by id. Phase 3 now looks books up by id, so it no longer depends on the order. |
| implementation_readiness-3-3 (cross-spec), icon-rule hook | FIXED | The call site is the `checkMochila` adapter of this spec. Phase 3 adds `iconIssues(doc, iconsDir)` and spreads its `errors` and `notices` into the adapter's arrays. `warnings` stays `[]`, `summary` stays as pinned here. A missing `assets/mochila/` is the empty set. Details and the exit-code path are in the Phase 3 resolution. |
| design_critic-3-2 (cross-spec), second `play3-off` pass | FIXED | Verified: on main `gatePlay3Off` (`check-hud.mjs:2271`) runs one pass; the second pass with `play3=dress` is added by Phase 3. Gate 4 now says this spec's regex edit applies to the one existing pass, and that the `dress` pass has its own assert list, owned by Phase 3 (a table with each assert for each pass). |

## Nits

| Id | Result | Answer |
|---|---|---|
| implementation_readiness-3-5, codebase_details-3-4, codebase_details-3-6 (pointer owners, figure location) | FIXED | An "Owners" paragraph after the pointers: Phase 2 owns 1 to 7, 9, 10, 11, 12, 14, 15 and the `doc.books` shape; Phase 3 owns 8 and 13 (its own 2 and 9 are the text). The 6 000 B figure is placed at `play-mobile-v3.md:926` and `:1093-1094`, not in the Limits table (`:1018-1032`), in the byte text, P2-R8 and pointer 13. |
| design_critic-3-6 (cut list `books` icons) | FIXED | Verified: `model.books` has no icon field. Cut-list item 2 drops only `finds[].icon`. |
| implementation_readiness-3-6 (X formula) | FIXED | One sentence after the byte table: these two ceilings are limits of this phase, not allowances for Phase 3, whose `X` is capped at 8 463 B. |

## Noticed, not touched

- Phase 2 pointer count: the Files row still says "15 one-line pointers". The owners paragraph adds no pointer, so the count holds.
