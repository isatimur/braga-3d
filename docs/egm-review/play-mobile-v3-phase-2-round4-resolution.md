# Resolution of EGM round 4: Phase 2 spec (Mochila core, store, data)

Target: `docs/specs/play-mobile-v3-phase-2.md`, now Rev. 5. Findings: `docs/egm-review/play-mobile-v3-phase-2-round4.md`. Earlier: `docs/egm-review/play-mobile-v3-phase-2-round1-resolution.md`, `-round2-resolution.md` and `-round3-resolution.md`. Resolved 2026-11-30 on `spec/play-v3`. Only docs changed: the two specs, the three stand-in headers (comments only) and the two round-4 resolutions. Every finding was checked against the code or the parent first. Phase 3 was edited in the same pass (see `play-mobile-v3-phase-3-round4-resolution.md`).

Result: 1 Major FIXED. 7 Nits FIXED. Nothing contested. Nothing left open.

## Major

| Id | Result | Answer and evidence |
|---|---|---|
| implementation_readiness-4-1 (cross-spec), the visit guard omits Phase 11 | FIXED | Verified against the parent: Phase 11's Look grant is `looked(id)` in `src/play3-walk.js` (`play-mobile-v3.md:1226`; the module is built in Phase 4, `:538`, and takes `isVisit`). So Phase 11 adds no installer of its own: the installer is the Phase 4 one (`createPlay3Walk`), whose first statement is `setVisitGuard(isVisit)`. P2-D9 now says that, says any other path Phase 11 adds that reaches `store.update` (for example the `onLook` wiring in `main.js`, `:563`) calls the guard first, and names the proof: the visit variant of the `dress-natal-item` step (the same Look in a visit gives no `natal-arvore`; the parent already has that text), which now also asserts `braga-mochila-v1` byte-equal and `-bad` absent. P2-R5, Pointer 10 and the Phase 3 install paragraph and Pointer 11 name Phases 3, 4, 7, 9 and 11. |

## Nits

| Id | Result | Answer |
|---|---|---|
| implementation_readiness-4-6 (1), design_critic-4-6, codebase_details-4-3 (`finds[].icon` cut) | FIXED | Chose the form that cannot break: Phase 3 reads each find's icon by key from `doc.finds` always (Phase 3 Prerequisites and Body table), never from `model.finds[i].icon`. Cut-list item 2 here says so, and points to Phase 3, which owns the text. |
| codebase_details-4-2, design_critic-4-7 (`-bad` copy in a visit) | FIXED, by skipping the copy | `read()` skips the `-bad` copy while the guard is true, and does not set the once-per-load flag, so the first read outside a visit still copies. P2-D7, P2-D9, the Store section, CUJ 7 and the store test list say so. The stand-in has no such check; on a copy it measures 2 582 B against 2 576 B for core and store (rolldown 1.2.11, `gzip -9`), inside the 30 % margin, so the ceilings keep their values. The stand-in header says so. The festas save keeps its `-bad` copy in a visit; Phase 3 says that is the festas store's, outside this rule. |
| implementation_readiness-4-7, design_critic-4-8 (cut (1) and the stand-in measure) | FIXED | A paragraph in Gates item 5 says what the one command measures (`export *`, so `souvenirWords` and `normPt` count, 128 B), and that Phase 3's Gate 8 measures the built chunk (core, store, `mochila.js`, `mochila-icons.js`). Cut (1) now says it helps this phase's own ceiling only and frees 0 B in Phase 3's chunk. |
| design_critic-4-3 (`icon_v` rule) | FIXED | A now says "adds or replaces any image" (the Icon cache paragraph and Pointer 15), with the reason: a cached HTML 200 at `?v=1` survives the first arrival of an image. |
| design_critic-4-2 (Pointer 4 and the `ui` keys) | FIXED | Pointer 4 lists the 12 keys and says the parent lists 11 (verified at `play-mobile-v3.md:509`; `no_caderneta` is the one it lacks) and that M3 enforces 12. Phase 3 Owners say Pointer 4 is the owner. |
| design_critic-4-9 (budget model at Phase 4) | FIXED | One paragraph in Gates item 5: X is fixed at Phase 3's merge; Phase 4 re-baselines the shared chunk in its own evidence. |
| design_critic-4-10 (no Problem Statement) | FIXED | The Overview opens with a problem paragraph: the rules a bug can ruin silently, so model, rules and save land first. |

## Noticed, not touched

- The stand-in `mochila-rules.js` measured 779 B when copied to `/tmp` and 847 B in place, with the same command. The cause is not known (probably path-dependent bundler output). The spec's figure (847 B, in place) stands; the build measures the real file in place.
- Nothing was run except the rolldown measure of the stand-in (before and after the header edit: 2 576 B and 847 B, unchanged), the `gzip -9` of the Phase 3 stylesheet block and a node test of the Gate 1 regex. The `hash01` pins and the Playwright gate values stay unexecuted, as in round 4.
