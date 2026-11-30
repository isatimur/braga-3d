# Resolution: play-mobile-v3, round 5 (the cap)

**Target:** `docs/specs/play-mobile-v3.md`, Rev. 5 → **Rev. 5.1 — accepted at the EGM cap (5 rounds)**.
**Report:** `docs/egm-review/play-mobile-v3-round5.md` (0 Blockers, 7 open Majors, 26 Nits; 4 Majors and 1 Nit settled).
**Rule used:** each finding was checked against the code on this branch (`spec/play-v3`, main `86efe4d`), then fixed in the spec, settled, or listed as open. Round 5 is the cap. The owner's default is to accept at the cap after this fix. The spec is marked accepted, and its "Review status" lists the open Nits and the deferred per-phase items. Only Edit and Write touched files; no source file changed.

## Counts

| Severity | Open at round 5 | FIXED | Open at acceptance |
|---|---|---|---|
| Blocker | 0 | 0 | 0 |
| Major | 7 | 7 | 0 |
| Nit | 26 | 21 fixed or fixed in part | 5: structural-5-11 (open); design_critic-5-7, structural-5-7, codebase_details-5-2, -5-6 (deferred to phase reviews). structural-5-10 and the minor naming items are fixed in part, with the rest listed below |

The 4 settled Majors and 1 settled Nit get no action (see the report). Two of them (design_critic-5-1, -5-2) repeat scope decisions of rounds 1 and 2; the spec's Review status says so.

## Majors

| ID | Result | What changed |
|---|---|---|
| structural-5-1 | FIXED | The per-phase review rule now says what binds every phase from 2 to 11 (Decisions, Non-Goals, Flag and wiring, Clocks, Saves, HUD hooks, the Part signatures and constants, Budgets, Limits), what is draft (phase summaries, Risks, the `ui.js` row table), and gives a table of the Parts, Content tables, Budgets and Limits rows, and D-rows that each of Phases 2–11 checks first. Finding ids are decoded once. Every deferred finding of rounds 1 to 5 is an input to the phase review; the table lists them (rounds 1 to 3 deferred nothing). |
| structural-5-2 | FIXED | "Outcome at the cap of a phase review": accept at the cap as "Rev. X.1 — accepted at the EGM cap (5 rounds)", with open findings in the phase spec's Review status, as for this file. Two limits: a Blocker is never accepted at the cap (the owner decides); an open Major that would raise a budget limit, drop a Non-Goal or relax a rule the owner wrote (D15) is cut, not accepted. |
| structural-5-3 | FIXED | Phase 10 is marked conditional in the Phases table, G1, CUJ 10 and the CUJ table. Phase 11 depends on "1 to 9, and 10 only if it ran"; a paragraph "Phase 11 without Phase 10" says what leaves `play3-all`, the budget pair `p-enterro`, the `se-braga` triple, and `--strict`. Open question 3 points to it. |
| implementation_readiness-5-1 (REOPENED) | FIXED | Verified: `walk.js:321-323` rebuilds only when `street()` returns a new object, and `teleport` never calls `readStreet()` (the test was vacuous). The race is real but benign: `readStreet()` runs on a 2 s tick (`walk.js:939`) and `state.lanes` reads `street()` live, so a blocker installed in the gap is in the first collider (same `also` closure) and stays in the second. The "150 m teleport" claim and the "rebuild distance" evidence are dropped. New test: a test-only `walk.rebuildStreet()` (`streetSeen = null; readStreet();`); install a blocker, force the rebuild, assert it still blocks; a mutation check (remove `inBlocker` from the second `createCollider`) must fail the test. This is the smallest sound option: one method, no behaviour change in production. |
| implementation_readiness-5-2 | FIXED | Phase 0 names the pose tool: `node scripts/check-walk.mjs --pose-search <input.json>`, a browser step using `__braga.project` and `__braga.walk.free` (both exist: `main.js:185`, `walk.js:1005`). Input and output files, the 1 m step up to 200 m, and the yaw convention `atan2(tx − x, −(tz − z))` (`walk.js:665`) are stated. Appendix A item 7 and the Phase 0 file list follow. |
| design_critic-5-3 | FIXED | `people.near` returns only drawn, moving walkers: the draw loop stamps `drawn[i]` in the `n++` branches; the staying-people loop never stamps. Carrier status is a pure function of the slot (`hash01(i, nightSeed)`, unchanged by a re-seat); the rest and "not the same slot twice" key on `(i, gen)`, and `place(i)` adds 1 to `gen[i]`. Phase 9 file list and gate state carry a node test. Verified against `people.js:868-888`. |
| design_critic-5-5 | FIXED | One warn rule: `n ≤ 60` days before the next `usual_from` and no dated row (a `computed` row has dates) of that year. The `hours_basis` line is a notice, printed in the same window, never a warn; `--strict` does not fail on it, so Phase 11 is satisfiable with no hand edit. It clears only when someone reads the programme of that year and edits `hours_basis`. Four fixture tests on pinned dates (2027-10-01/02; 2027-01-10 and 2027-02-01 for the quiet fixture). Appendix A item 36 follows. |

## Nits fixed (Phase 0–1 first)

| ID | Result |
|---|---|
| design_critic-5-6 (REOPENED) | FIXED. The calendar row cites natal.braga.pt for lights on the Avenida Central (`data/calendar.json:323, 342`). D29 and the Sources row now say the page may back Avenida lights, not the Souto; Phase 0 records the sentence. |
| design_critic-5-8 | FIXED as an owner check. Path width is not gated (R14); the owner walks the avenida site and the rink at ship-look and names any choke point. |
| design_critic-5-9 (REOPENED) | FIXED. Phase 1 measures a stub of `dressing-kit` (the two largest builders) first; all four cuts are acceptable; cuts 1 and 2 remove sourced props and head the owner's list. |
| design_critic-5-10 | FIXED. The ship-look note says where to walk (the walk start shows only `natal/vinha`). |
| design_critic-5-11 (REOPENED) | FIXED. R13 is marked "pending the owner's confirmation" (no message is linked in this repo). The Sources "Status rule" separates V from P (`wiki-semana-santa` V, `wiki-sao-joao` P) and tells Phase 0 to re-check the tags. |
| structural-5-4, -5-5 | FIXED. One convention for "Needs phases" (direct use); CUJ 8 is marked as the 2027 form, with the 2026 form that the gate runs. |
| structural-5-6 | FIXED. "Two commits for Phase 5 when it splits." |
| structural-5-8 | FIXED. Ids are decoded once in the per-phase rule. |
| structural-5-10 | FIXED in part. The two `osm` id forms are stated (`way/N` for points, `wN` for `on_way`). Not moved: the list and column-0 breaks, the chunk byte budget location. |
| implementation_readiness-5-3 | FIXED. Step-out order: push, `freeNear` (only when `active` and inside), splice out on null. |
| implementation_readiness-5-4 | FIXED. Verified `kit.js:267` (`cyl(rTop, rBot, …)`) and `kit.js:360` (`frustum` is four-sided). Tiers use `Kit.cyl`. |
| implementation_readiness-5-5 | FIXED. Wheel `lite`: ring boxes and spokes 0, 2, 4 …; 32 bulbs. |
| implementation_readiness-5-6 | FIXED. `group.visible = walk.active` (`walk.js:967`); hidden, not disposed; blockers stay; `onExit` unused. |
| implementation_readiness-5-7 | FIXED. Verified `wayside.js:78` (`g.scale(S, S, S)`). Geometry is scaled after `build()`, the mesh stays at the origin, and the sphere gate is in scene units (25 and 37.5). |
| implementation_readiness-5-8 | FIXED. `runPlay3` returns at once unless size and language match. |
| implementation_readiness-5-9 | FIXED. Triple evidence names; `phase-1.json` key shapes. |
| codebase_details-5-3 | FIXED. `KEYS_HUD` and `NON_HUD` live in `scripts/hud-core.test.mjs` (verified lines 150–160); the review table and the Phase 3 file list say so. |
| codebase_details-5-4 | FIXED. 535 360 (`feature_list.json`), room about 64 000. |
| codebase_details-5-5 | FIXED. Verified `kit.js:72` (`EMIT` gold 0.42, glass 0.12). Body parts in `gold` or `glass` take `emit: 0`. |
| codebase_details-5-9 | FIXED. Review status says the build sits on `feat/play3-dress`; this branch has no `braga-070` row. |

## Open at acceptance

- structural-5-11 (very large cells), structural-5-10 in part, the minor naming items.
- Deferred to the phase reviews (the spec's per-phase table lists each): design_critic-5-4, implementation_readiness-5-11, codebase_details-5-2 (Phase 5); structural-5-9 (Phases 3, 7, 9); design_critic-5-7 (Phase 9); codebase_details-5-6 and structural-5-5 (Phase 8); structural-5-7, -5-8, -5-11 (all); the round 4 items (impl-4-3, -4-4, -4-5, -4-6, structural-4-14, design_critic-4-9, -4-11, -4-12).

## Phase 0–1 delta (Rev. 5 → 5.1)

The same list sits in the spec, Appendix B.

1. Blocker survival test: `walk.rebuildStreet()` and a mutation check; the "150 m teleport" and "rebuild distance" are gone. (Appendix A 25, 30)
2. Step-out order: push, `freeNear`, splice. (25)
3. Pose tool: `check-walk.mjs --pose-search`, with input and output files and the yaw convention. (7)
4. Warn rule and the `hours_basis` notice (not a warn; `--strict` ignores it); four fixture tests. (36)
5. Kit builders: `Kit.cyl`, `emit: 0` on `gold` and `glass` body parts, wheel `lite` layout, geometry scale and the sphere gate in scene units, `group.visible = walk.active`. (21, 22, 30)
6. Chunk budget: measure a stub first; the cuts are all acceptable; cuts 1 and 2 head the owner's list. (34)
7. Smaller: `runPlay3` skip, `phase-1.json` key shapes, triple evidence names, `osm` forms, Phase 0 re-reads (Avenida lights, Wikipedia tags), ship-look walk note, path width as an owner check, R13 pending confirmation. (10, 28, 33)

## Unresolved

Things only a run or the owner can settle:

- Whether the owner confirms the R13 reading of "don't ask, take defaults" (now marked pending).
- Whether natal.braga.pt holds the Avenida lights sentence that the calendar row cites (Phase 0), and whether either Wikipedia page carries a "no sources" tag.
- The real gzip size of the Phase 1 chunk (the stub measure comes first).
- Whether the mutation check fails as expected on the real `walk.js` (Phase 1).
- The owner's yes to Open question 3 (decides whether Phase 10 and the "all except 10" form apply).
