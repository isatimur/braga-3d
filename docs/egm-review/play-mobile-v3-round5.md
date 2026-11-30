# Goldfish Review Report: play-mobile-v3, round 5

**Target:** `docs/specs/play-mobile-v3.md` (Rev. 5, lines 1-1308)
**Standards:** `feature-spec-standard.md` (design_critic, structural); `implementation-readiness-standard.md` (implementation_readiness); none for codebase_details.
**Settled list used:** `play-mobile-v3-round{1,2,3,4}-resolution.md`.

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `design_critic` | completed |
| `structural` | completed |
| `implementation_readiness` | completed |
| `codebase_details` | completed |

## Counts

| | Raw | Merged as duplicate | Settled | Open |
|---|---|---|---|---|
| Blocker | 0 | 0 | 0 | 0 |
| Major | 13 | 2 | 4 | 7 |
| Nit | 30 | 3 | 1 | 26 |

**Clean round: NO** (7 open Majors; 2 REOPENED Nits plus 1 REOPENED Major).

Merges: implementation_readiness-5-10 and codebase_details-5-8 (precedence part) into structural-5-1; codebase_details-5-8 (Phase 11 part) into structural-5-3; implementation_readiness-5-12 into structural-5-2; codebase_details-5-1 into implementation_readiness-5-1; codebase_details-5-7 into structural-5-9 (settled).

## Open Blockers and Majors

### structural-5-1 - Major (also implementation_readiness-5-10, codebase_details-5-8) - NEW
* **Lines:** 1062-1064 against 218-597, 599-876, 1001-1013.
* **Discrepancy:** The per-phase review rule says Phases 2-11 are a plan and the phase spec wins. It does not say which other sections bind those phases: Parts `mochila`, `words`, `pets`, `sorte` (signatures, `hash01`, `QUIET_M`, chunk limits, the 144-triangle quadruped), Content, Budgets caps, Limits, D-rows. The rule also names round 4 findings only, not round 5 findings, as inputs.
* **Rationale:** A phase author cannot tell binding text from draft text. Add one sentence: which sections bind unless the phase review changes them, who records a change, and that round 5 findings on Phases 2-11 are inputs.

### structural-5-2 - Major (also implementation_readiness-5-12) - NEW
* **Lines:** 1064.
* **Discrepancy:** The loop runs "until it has no open Major (at most five rounds)". No outcome is stated if a Major is open after round 5.
* **Rationale:** A gate that can deadlock Phases 2-11 needs an exit (owner decides, phase is cut, or a recorded waiver). The file defines cut-offs elsewhere (9 000 B drop order, 2026-12-20, hero waiver).

### structural-5-3 - Major (also codebase_details-5-8) - NEW
* **Lines:** 1057-1058, 1197, 60-62, CUJ row 10.
* **Discrepancy:** Phase 11 "Depends on: all" and "everything above". Open question 3 says that without the owner's yes Phase 11 runs with `semana-santa` out of the data, so Phase 10 never ships. G1 (`dress-semana-santa`), CUJ 10, `play3-all` and `--strict` are unconditional.
* **Rationale:** Mark Phase 10, CUJ 10 and the G1 state as conditional on Open question 3. Say how Phase 11 and `--strict` run without them ("all except 10").

### implementation_readiness-5-1 - Major (also codebase_details-5-1) - REOPENED (implementation_readiness-4-12, FIXED in round 4) - TOUCHES PHASE 1
* **Lines:** 322, 326, 1139 (step 5), 1297 (item 2).
* **Discrepancy:** The blocker-survival test teleports 150 m "which makes `walk.js` rebuild the street layer" and "Phase 1 confirms the rebuild distance". `walk.js:319-351` `readStreet()` returns early when `built === streetSeen`. The collider is rebuilt only when `street()` returns a different object, once, when the street layer first appears (`streetscape.js:576`). `teleport` calls only `readSurface`. No distance trigger exists.
* **Effect:** The gate step passes without exercising a rebuild. A real race exists: `walk.state.lanes > 0` precedes the one rebuild by 1-2 s, and dressing waits only for `lanes > 0`, so a blocker can be installed before the rebuild.
* **Rationale:** Replace the premise with an explicit trigger (a test hook that swaps the `street()` object, or install then force `readStreet`). Drop the "rebuild distance" wording and evidence field.

### implementation_readiness-5-2 - Major - NEW - TOUCHES PHASE 0
* **Lines:** 925, 1087, 1093, 1229 (Appendix A item 7).
* **Discrepancy:** The pose rule needs `walk.free` (browser only) to find "the first free point, 1 m steps". Phase 0 changes no app code, has no `dressing.json`, and lists no script or procedure for the search. The `yaw` convention `atan2(dx, -dz)` appears only in Phase 1 step 2.
* **Rationale:** Name the tool: a committed script (for example `scripts/pose-search.mjs`) in the Phase 0 file list, or a manual `__braga.walk.free` loop with exact inputs. State the yaw convention in Phase 0.

### design_critic-5-3 - Major - NEW
* **Lines:** 313, 582-585, 592.
* **Discrepancy:** `people.near` iterates all `active` walkers via `locate(i)`. In `people.js:868-888` drawing is a separate stage (cap, frustum, radius culls, `place()` re-seat). A carrier can give or get from a walker that is not drawn (on `lite` the cap bites, so no visible hammer). Per-slot rest rules attach to a slot that can teleport to another person. Staying people are crowd spots and never carriers, and the spec does not say so.
* **Rationale:** Specify that `people.near` returns only walkers written to a pool this frame (or frustum-visible), the behaviour on `place()` (clear the slot rest), and that staying people never carry.

### design_critic-5-5 - Major - NEW - TOUCHES PHASE 1 (check-play3 warn rule lives in Phase 1) AND Phase 11
* **Lines:** 436, 826, 835, 1182.
* **Discrepancy:** "A quiet set with `hours_basis` also warns until the row's year equals the basis year" is ambiguous. `semana-santa` has `hours_basis: "2026 programme"` and a computed 2027 row. Read literally, it warns every day once a non-2026 row is next, ignoring the 60-day window. Phase 11 requires `check-play3 --strict`, which then passes only after a hand edit of `hours_basis`.
* **Rationale:** State which row is compared, whether the 60-day window applies, how `hours_basis` is cleared, and whether Phase 11 expects the warning to remain.

## Settled (no action)

| Id | Sev | Reason |
|---|---|---|
| design_critic-5-1 | Major | Asks `quietNear` to also use `windowsAt().quiet`. Repeats the round 1 recorded scope cut: "permanent 60 m pet quiet rule (D25): one rule, 40 m from a drawn quiet cortejo". |
| design_critic-5-2 | Major | Reference run over a limit fails the play3 gate. Round 2 accepted risk ("play3 gate there fails by design", baseline formula cut) and round 3 Unresolved list. |
| design_critic-5-4 | Major | Word reachability (road vs ambient rank, fireworks word). Same scope as design_critic-4-9, DEFERRED to Phase 5 (reachability of pet and place words). |
| implementation_readiness-5-11 | Major | `o gato` / `a gata` same pet bind. Same scope as design_critic-4-9 ("`pet` bind and the sex of the word"), DEFERRED to Phase 5. Note for the Phase 5 review: round 5 adds the one-anchor-one-word conflict as an input. |
| structural-5-9 (with codebase_details-5-7) | Nit | UI strings with no canonical table. structural-4-14, DEFERRED to Phase 3. The two live drifts (toast "Boa sorte! Sorte +1"; pets `{ m, f }` vs `{o}` placeholder) are inputs for the Phase 3 and Phase 7 reviews. |

## Nits (all open unless marked)

### design_critic
* **design_critic-5-6** - REOPENED (design_critic-4-3, FIXED). Lines 119, 607, 791-794, 1301 vs `data/calendar.json:323, 342`. The `natal-braga` row and D29 say the page backs no lit-streets sentence, but the calendar's `braga-e-natal` row cites natal.braga.pt and says "As luzes acendem-se na Avenida Central". The Avenida has stall and wheel bulbs but no street lights; the unsourced Souto has 13 garlands. Reconcile in Phase 0 (touches Phase 0).
* **design_critic-5-7** - Lines 63, 107, 292, 585. Incoming taps are on by default; the switch is in the menu and the item appears only when the window opens. The first received tap can come before any hint. Receive none until the player gives one, or show the toast first, or justify "consent".
* **design_critic-5-8** - Lines 311, 324, 462, 782. Placement checks centre and 8 outline points only. No corridor check: the 12x20 m rink, wheel, carousel and 10 stalls can sever a path. Add a path-width gate or record choke points at ship-look (touches Phase 1).
* **design_critic-5-9** - REOPENED (design_critic-4-4, FIXED). Lines 486, 1141. The 9 000 B limit rests on a self-described guess of 8.4 kB; the four cuts remove sourced props. Measure a stub of `dressing-kit` first; name which cuts are acceptable for Natal 2026 (touches Phase 1).
* **design_critic-5-10** - Lines 170, 802, 1188. At the walk start a phone shows only `natal/vinha`; tree 544 m and market about 480 m away. Ship-look can read as "almost no Christmas". Say where to walk (touches Phase 1 ship-look).
* **design_critic-5-11** - REOPENED (design_critic-4-1, FIXED, "orchestrator should confirm"). Lines 993, 1195, 614-615. R13 rests on an unlinked quote of the owner. Point to a recorded message or mark it pending confirmation. Second part, new: `wiki-semana-santa` is rated V while `wiki-sao-joao` is P; state the rule that separates them.

### structural
* **structural-5-4** - Lines 204-216. The "Needs phases" column mixes direct and transitive dependencies (CUJ 8 "8, 9"; CUJ 4 "5"; CUJ 10 "10"). State one convention.
* **structural-5-5** - Lines 172-176 against 1174, 109. CUJ 8 Given uses a dated 2027 `sao-joao` row; D19 says 2027 has no dates and the `sorte-tap` state runs on 2026-06-23. Mark as the 2027 form or write 2026.
* **structural-5-6** - Lines 1017, 997 against 1052. "One phase is one agent and one commit" but Phase 5 is 5a/5b. Say "two commits for Phase 5 when split".
* **structural-5-7** - Lines 1068-1077 against 1041. Phase summaries omit the `play3-off` extension required by Phase gates item 7 (Phases 2, 3, 4, 5, 6, 7, 9). Add a pointer or state it is implied.
* **structural-5-8** - Lines 1064, 1069, 1071, 1074. Ids `structural-4-14` and `design_critic-4-9` are opaque to a fresh reader; decode the persona prefixes once.
* **structural-5-10** - Lines 440-453, 332-334, 486, 341-343, 359. A table and paragraph at column 0 break a list; a colon at 332 is followed by prose; the chunk byte budget sits under Phase 1 kit builders instead of Budgets; `points[].osm` uses `way/287120520` while `on_way` uses `w22745037` (touches Phase 1 data text).
* **structural-5-11** - Lines 778, 993, 418, 1135, 1139. Very large cells and paragraphs (R13 about 3 000 characters; Placement step 4; `dressingErrors` ctx; `dress-natal` steps 1 and 5). Split them.
* Minor naming (fold into any edit): "Goals & Non-Goals" in the standard; "CUJ, phase and gate state" heading at 202; Appendix A bold lines instead of headings; `learn=1` at 1109 vs D1 "on `/play`".

### implementation_readiness
* **implementation_readiness-5-3** - Lines 323-324. Order of step-out and install is not stated. `freeNear` sees the shape only if it is already in `also`. Say: push the shape, run `freeNear`, splice out if null; say whether it runs only when `active` (touches Phase 1).
* **implementation_readiness-5-4** - Lines 475, 1103. Tree tiers are called "frustum" but `Kit.frustum` (`kit.js:360`) is four-sided; `Kit.cyl(rTop, rBot, h, seg, …)` takes top then bottom. Name the method per part (touches Phase 1).
* **implementation_readiness-5-5** - Line 480. Lite bulb layout of `roda-gigante`: which 8 of 16 spokes stay is unstated. Say "spokes 0, 2, 4, …" (touches Phase 1).
* **implementation_readiness-5-6** - Lines 467, 903, 454. "Outside walk mode the group is hidden and `draw` is zero" has no mechanism. Specify `walk.active`, hide vs dispose, blockers on `onExit` (touches Phase 1).
* **implementation_readiness-5-7** - Lines 457-459, 1135. "Mesh at the origin, scaled by `S`" vs `wayside.js:78` scaling the geometry. The bounding-sphere gate's unit (metres vs scene units) is unwritten (touches Phase 1).
* **implementation_readiness-5-8** - Lines 1122, 1259, 1037. Where the "phone-p and desktop, en only" skip lives is not stated; `runGate` loops `SIZE_IDS x LANGS x states`. Say `runPlay3` returns at once unless size and lang match (touches Phase 1).
* **implementation_readiness-5-9** - Lines 943, 1108, 1135, 1139. Evidence file name for a triple is undefined; `phase-1.json` keys `gap`, `hgap`, `byte_cuts`, lane counts, re-derived poses have no shapes (touches Phase 1).

### codebase_details
* **codebase_details-5-2** - Lines 526-541, 543, 690-692. The bind table says "no other kind is allowed", but omits `poi`, `furniture`, `landmark`, `terrace`, which all 22 shipped entries carry and new words reuse. A literal `check-learn` would reject shipped data (Phase 5).
* **codebase_details-5-3** - Lines 1069, 1150. `KEYS_HUD` and `NON_HUD` live in `scripts/hud-core.test.mjs:150-160`, not in `hud-core.js`. Fix both mentions (line 1150 is probably outside Phase 0-1; not checked).
* **codebase_details-5-4** - Line 850. "today's total is 536 565" is stale; `feature_list.json:1244` records 535 360 (2026-11-29).
* **codebase_details-5-5** - Lines 460, 475-481, 1215. Kit applies a baked default emission by palette id (`kit.js:72`, `gold` 0.42, `glass` 0.12). Phase 1 body parts using `gold` (star, ornaments, carousel pole, wheel hub) glow by day because the body mesh is not hour-gated. Pass `emit: 0` or note it (touches Phase 1).
* **codebase_details-5-6** - Line 890. "504 triangles each" for a cortejo figure is cited from nowhere; `createFigurePool` exposes `trianglesEach` (`people.js:385`). Cite it or record it in Phase 8 evidence.
* **codebase_details-5-9** - Lines 23, 1091. The spec says Phases 0-1 are "in progress as `braga-070` on `feat/play3-dress`". This worktree has no `braga-070` row and no play3 file. Say the state sits on the other branch (touches Phase 0-1 status text).

## Phase 0-1 touch list

Majors: implementation_readiness-5-1 / codebase_details-5-1 (REOPENED, Phase 1), implementation_readiness-5-2 (Phase 0), design_critic-5-5 (warn rule, Phase 1).
Nits: design_critic-5-6 (REOPENED, Phase 0), -5-8, -5-9 (REOPENED), -5-10, -5-11 (R13, REOPENED); structural-5-10; implementation_readiness-5-3 to -5-9; codebase_details-5-5, -5-9.
Not Phase 0-1: structural-5-1, -5-2, -5-3 (rule and Phase 11 text), design_critic-5-3, structural-5-4 to -5-8, -5-11.

## REOPENED

implementation_readiness-5-1 (Major, from implementation_readiness-4-12); design_critic-5-6 (Nit, from design_critic-4-3); design_critic-5-9 (Nit, from design_critic-4-4); design_critic-5-11 (Nit, from design_critic-4-1).
