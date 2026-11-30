# Goldfish Review Report, round 4

**Target:** `docs/specs/play-mobile-v3.md` (Rev. 4, lines 1-1085)
**Settled list used:** `play-mobile-v3-round{1,2,3}-resolution.md`.
**Clean round:** NO (22 open Majors).

## Reviewer Status

| Reviewer | Status | Blocker | Major (raw) | Nit (raw) |
| --- | --- | --- | --- | --- |
| `design_critic` | completed | 0 | 7 | 7 |
| `structural` | completed | 0 | 6 | 9 |
| `implementation_readiness` | completed | 0 | 10 | 10 |
| `codebase_details` | completed | 0 | 3 | 4 |

Raw total: 0 Blockers, 26 Majors, 30 Nits.
After triage: 0 Blockers, 22 open Majors, 22 open Nits. Settled: 3 Majors, 3 Nits. Merged duplicates: 1 Major, 5 Nits (noted in the findings).

Legend: REOPENED = repeats a FIXED item; kept open. SETTLED = repeats a CONTESTED item or recorded scope cut / default / accepted risk at the same scope. P01 = touches Phase 0-1.

## Majors (open)

### structural-4-2 - Major - REOPENED (round 3 M6)
* **Lines:** 88-123, claim at 18
* **Discrepancy:** Line 18 says every rejected Decision option has a reason. No reason for D3, D5, D7, D15 ("cards only", "march and choir audio"), D16, D17, D22, D25. M6 fixed only D1, D2, D4, D6, D9, D10, D13, D19, D21, D24, D26.
* **Rationale:** Alternatives Rule of the standard. Add reasons or drop the claim. (The Default-column layout is SETTLED, structural-3-10.)

### structural-4-3 - Major - P01
* **Lines:** 290 (also 734, 639-643, 732-735)
* **Discrepancy:** The `walk.addBlocker` table cell holds about 2 000 characters of normative algorithm (`shapeHit`, step-out, null path).
* **Rationale:** Move to a `#### walk.addBlocker` subsection; leave a one-line row. Same for the long cells at the other lines.

### structural-4-4 - Major - REOPENED (round 3 M4, round 2 structural-2-3)
* **Lines:** 466, 540, 1022-1024, 1034-1036
* **Discrepancy:** Phase 4 uses `getFx` and a burst at the Arco da Porta Nova (gate `postal`). `play3-fx.js` is created in Phase 7. Phase 4 depends only on 1, 3.
* **Rationale:** Add Phase 7 to Phase 4, or drop the burst from Phase 4 and its gate.

### structural-4-5 - Major - REOPENED (round 3 M4)
* **Lines:** 930, 955
* **Discrepancy:** Line 930 says every phase from 2 on lists Phase 1. Phase 9 lists "3, 8" only, yet uses `debug.play3`, `check-play3`, `runPlay3`, `play3-off`. It also uses `getFx`, `getAudio`, `squeak` (Phase 7, via 8) and `learn.meet` (Phase 5). Merged: design_critic-4-8.
* **Rationale:** List Phase 1 (and the real direct dependencies) or fix the sentence.

### structural-4-6 - Major
* **Lines:** 903-920
* **Discrepancy:** The Risks table has no severity, likelihood or failure-mode column. Scaling limits (24 residents, site count, pool sizes) are implicit.
* **Rationale:** Risks & Limits section of the standard. Add the columns or a short Limits list.

### design_critic-4-1 - Major - REOPENED (round 2 design_critic-2-8) - P01
* **Lines:** 918 (R13), 930, 1065, 3
* **Discrepancy:** R13 takes "don't ask" and Open question 1 as owner approval for a second and third concurrent feature (braga-070 beside in-progress 065, 066). The spec refuses the same logic for D15 (l.102, 1067).
* **Rationale:** "don't ask" does not release a process rule. Record an explicit owner yes, or park 065/066. A builder may read this as sanctioned.

### design_critic-4-2 - Major - REOPENED (round 3 M2, structural-3-6) - P01
* **Lines:** 5, 18, 22
* **Discrepancy:** Phase 0-1 are "in progress" from Rev. 2. The contract needs the round-2 checklist and round-3 delta, which live in git-ignored resolution files. `calendar.md` and `walk-budget.md` are local-only. Merged: implementation_readiness-4-18.
* **Rationale:** Fresh-reader test fails. Fold the delta into the Phase 0-1 text; state which facts the local-only docs supply (or "none").

### design_critic-4-3 - Major - P01
* **Lines:** 116 (D29), 313, 555, 567, 735, 761
* **Discrepancy:** `natal/souto` (13 garlands on Rua do Souto) cites `natal-braga` as the source for "the streets are lit". The quotes (l.304, 555) cover dates, market, tree, rink only. `sj-luz` and `wiki-semana-santa` are generic.
* **Rationale:** G8: no fact without a read source. Add the quote to `natal-braga`, or drop the site until Phase 0 finds one. At minimum make `check:play3` require the quote text for `sources_for_streets`.

### design_critic-4-4 - Major - REOPENED (round 3 M7) - P01
* **Lines:** 722, 1005 (step 5), 1009, 536, 918
* **Discrepancy:** A hero prop with no placement within +/-60 m fails Phase 1 and the "owner decides". No fallback position. The 9 000 B chunk limit has no estimate and no drop order. The cut-off is 2026-12-20. Merged: implementation_readiness-4-8, -4-15 (byte fallback).
* **Rationale:** One gate failure can cost Natal 2026. Pre-decide a fallback point (inside the square, or the programme's own place) and a prop drop order for bytes. Consider splitting 1a (non-solid) and 1b (collider).

### design_critic-4-5 - Major
* **Lines:** 230, 112, 519, 530, 1036
* **Discrepancy:** `quietNear = dressing?.quietNear?.(x,z) ?? false`. With `?play3=pets,sorte` or before the lazy chunk loads, the quiet rule returns false. Martelinho also checks "a quiet set is on"; pets use `quietNear` alone.
* **Rationale:** The Non-Goal "no pet hearts near a procession" holds only if `dress` is present. Make quiet a pure `setsAt` check in `dressing-core`, or let `pets` imply `dress`.

### design_critic-4-6 - Major
* **Lines:** 267-269, 278-279, 526
* **Discrepancy:** `pet-stroke` and `sorte-tap` (priority 15) outrank `learn-look` (10). On a phone there is one context button, so Look is unreachable near a pet or a carrier in the cone.
* **Rationale:** Look is the path for words and Natal souvenirs. Add a phone gate step (pet or carrier plus Look target), and a second Look path (`walk.onTap`) or an alternation rule.

### implementation_readiness-4-1 - Major - P01
* **Lines:** 406-419, 732, 290
* **Discrepancy:** Each Phase 1 prop kind is one prose line with a triangle ceiling. No palette, part sizes or bulb layout (tree 240 bulbs, garland 16). `roda-gigante` `solid_r` 6 (l.732) vs 6.3 m (l.290) vs 25 m (l.419).
* **Rationale:** The implementer designs every model. Add a per-kind table (dimensions, Kit colour ids, bulb rule) and fix the wheel footprint.

### implementation_readiness-4-2 - Major
* **Lines:** 325, 481, 643
* **Discrepancy:** Two bind mechanisms: `bind.decor` by kind and a per-prop `word`. "decor `banca` in a `natal` site" has no schema slot (`banca-sj` is another kind). `check-learn` and `dressing.candidates` behaviour for this is unstated.
* **Rationale:** State one rule and one example `learn.json` entry with `bind`.

### implementation_readiness-4-3 - Major
* **Lines:** 438-440, 634-650, 1028
* **Discrepancy:** Only pt word and en gloss are given for 95 entries. Gloss lines, sentences, notes, ru text, 12 souvenir rows, 10 badges and most `ui` strings are not authored. A `note` stating a fact needs a source (l.650).
* **Rationale:** Provide the text or set the rule (sentences null in draft; ru is a literal translation).

### implementation_readiness-4-4 - Major
* **Lines:** 514
* **Discrepancy:** Pet shader: "12 boxes, `aPart`, `iShape`, pose" has no part table, offsets, pose transforms (sit, lie, loaf, stand), wag timing, `iLook` ids, or `h` to `leg`/`len` map.
* **Rationale:** A custom shader cannot be written without design choices. Add a per-part table and pose formulas.

### implementation_readiness-4-5 - Major
* **Lines:** 369, 430, 750-764
* **Discrepancy:** Cortejo routes are prose ("200 m loop east of lon -8.4204"). `cortejoPose` stream semantics (entry/exit, loop, spacing, `speed_ms` with `n`, `on`) are undefined.
* **Rationale:** Give coordinates or a derivation rule recorded in evidence (as Phase 1 does for sites), plus the pose and spacing formula.

### implementation_readiness-4-6 - Major
* **Lines:** 526
* **Discrepancy:** `hash(i, nightSeed) < share` leaves the hash and `nightSeed` type undefined. Gates assert who carries.
* **Rationale:** Name the function and the seed type.

### implementation_readiness-4-7 - Major - P01
* **Lines:** 1002
* **Discrepancy:** `PLAY3_CLOCK` is the per-step pinned clock but its values are never listed.
* **Rationale:** Add the step to ISO instant and `time=` map.

### implementation_readiness-4-9 - Major - P01
* **Lines:** 422-424
* **Discrepancy:** New build and rebuild each take one per tick, but the order between them is not given. Missing: `dispose()` must not touch the shared `marks.material`; `frustumCulled` and bounding sphere for a merged mesh built about the origin.
* **Rationale:** The implementer would decide these alone.

### codebase_details-4-1 - Major
* **Lines:** 272-273, 283-294, 287
* **Discrepancy:** Menu items use `group` and `order`. `src/hud.js:536` `menu.add` has `{ id, label, icon, modes, checked, onPress }` only. They arrive with hud-one Phase 3; the Shell additions list only `menu.add({ kbd })`. `caderneta.js:47` adds its item ungrouped.
* **Rationale:** State the dependency on hud-one Phase 3 (`group`, `order`, `menuModel`).

### codebase_details-4-2 - Major
* **Lines:** 463, 490-492, 662
* **Discrepancy:** `learn.js:411` `api = { update, dispose }`; `openBook` is only on debug (l.427). No `summary`, `meet`, `addProvider`, `festasWords` option. Phases 2-6 and the Mochila `Palavras` section hard-depend on hud-one phases 3-8.
* **Rationale:** The Dependencies section should list `syncWords`, `festasWords`, `openBook` and `menu group/order` with phase numbers. (Related: round 1 implementation_readiness-1-6, contract text exists; the gap is the dependency list.)

### codebase_details-4-3 - Major - P01
* **Lines:** 406, 417-419, 727-737
* **Discrepancy:** `cities/braga.json` `walk_districts[0]` spans s 41.4996, n 41.5511, w -8.4305, e -8.4258. `natal/republica` (-8.42297), `natal/avenida` (-8.42000) and `natal/vinha` (lat 41.5517) lie outside; `municipal` is on the n edge. `terrain.js:69-79`: 30 m facets with a 40 m fade there. The only slope answer is the 0.6 m skirt.
* **Rationale:** State the assumption. Make the Phase 1 gate record the gap between prop base `y` and `heightAt` at all five sites.

## Nits (open)

| ID | Lines | Note |
| --- | --- | --- |
| structural-4-7 (REOPENED, round 3 structural-3-9) | 5, 11-22 | Status repeated in Status paragraph, Change log and Review status; process tallies in the spec body. Keep one block. |
| structural-4-8 | 24-38 | Overview before Problem Statement; rationale paragraph at l.38. |
| structural-4-9 | 51-80 | Goals and Non-Goals are two H2s; the standard has one block. |
| structural-4-10 | 534, 809 | Chunk budget sits under Architecture, not Budgets. |
| structural-4-11 | 715-766 | Placement rule and Set blocks are bold-labelled, not headed; cross-refs like "Seasonal dressing > Set `natal`" do not resolve. Use `####`. |
| structural-4-13 (REOPENED, round 2 codebase_details-2-9; merged implementation_readiness-4-18 nit part) | 5, 22, 883 | Brace glob for resolution paths; `calendar.md` and `walk-budget.md` dangling; "finding F7 of the HUD audit" has no reference; spec IDs unlinked. P01 (inputs). |
| structural-4-14 | 436-440, 654, 663, 783-807 | `ui.js` rows defined three times. One canonical table. |
| structural-4-15 (merged implementation_readiness-4-13) | 127-197, 1003 | No CUJ to phase to gate state table (CUJ 7 needs 1, 5, 11). |
| design_critic-4-9 | 479, 489, 589 | `pet` bind lists `[breed ids]` but the word depends on sex; state how `check-learn` proves reachability (`cadela` needs female residents). |
| design_critic-4-10 (P01) | 419, 569 | 18 m tree, 240 bulbs: no proportion check against the square. |
| design_critic-4-11 (P01) | 1040 | Test-only `pin()` clock override ships in the production `dressing.js` chunk. Gate it out or count it in 9 000 B. |
| design_critic-4-12 (merged codebase_details-4-7) (P01) | 289 | `walk.onTap` does not say how it avoids stealing taps from look-drag, ride or person-select; name the hook point in `walk.js`; add a walk test. |
| implementation_readiness-4-11 (P01) | 290, 986, 423, 1005 | `M` undefined; state `M` = `S` handling and scene units x 4. |
| implementation_readiness-4-12 (P01) | 290, `walk.js:345-348` | State that blockers survive the `readStreet()` rebuild and scooter ride into a blocker. |
| implementation_readiness-4-14 (P01) | 1003, 229 | `debug.play3` must never be created empty (`main.js:90`). |
| implementation_readiness-4-16 (P01) | 967, `perf/budgets.json` | Give a one-line schema for `walk.sites`. |
| implementation_readiness-4-17 | 1052 | Name the calendar check run after the heading edit (`scripts/check-calendar.mjs`, unconfirmed). |
| implementation_readiness-4-19 | 89 | D2: cite `game.js:936`, `:944` for H and C. |
| implementation_readiness-4-20 (P01) | 1005 step 2 | `walk.setInput(0, 1)` for 3 s assumes about 1.4 m/s; state it or lengthen. |
| codebase_details-4-4 (P01) | 838 | Wording: code is `if (BUDGET !== 'off') await walkBudget();` then `process.exit` (`check-walk.mjs:682-684`). |
| codebase_details-4-5 (REOPENED, round 2 codebase_details-2-17) | 278 | Priority list omits `festa-stamp` (25, `festas.js:271`; key G shared with pick). |
| codebase_details-4-6 | 2, 294 | Give the path `scripts/hud-core.test.mjs`. |

(design_critic-4-8, implementation_readiness-4-13, -4-15, -4-18, codebase_details-4-7 are merged above; the Nit table keeps 22 rows.)

Note: implementation_readiness-4-10 (Phases 2-11 are summaries; per-file edits missing, for example `hud-core.js` has no keys table, `people.js` set-options naming, Phase 9 `hud.js menu.add`) is SETTLED below for the "summaries" part. The three concrete mismatches stay as hints for the Phase 3, 8, 9 rounds.

## Settled (no action)

| ID | Sev | Why |
| --- | --- | --- |
| structural-4-1 | Major | Plan-not-spec, long file, test fixtures in the spec: repeats CONTESTED design_critic-3-12 (builder reads this file; a second brief is a second copy) and the round-3 "contract text" decision. Same scope. |
| design_critic-4-7 | Major | No build-time (`buildMs`) gate on phone: repeats the round-2 scope cut and accepted risk (design_critic-2-6, R6). Same scope. The "split build" idea is already named in R6. |
| implementation_readiness-4-10 | Major | Phases 2-11 are summaries: repeats the round-2 decision that the sub-lists wait for their own review round (structural-2-6). Same scope. |
| structural-4-12 | Nit | "Gate" column versus the terms line: repeats the round-3 terms-line decision (structural-3-7). |
| design_critic-4-13 | Nit | Last-evening lights lost after midnight on 11 January: accepted in writing (design_critic-2-13). |
| design_critic-4-14 | Nit | Natal "Go there" heading deferred to Phase 11: repeats design_critic-3-9 (FIXED with reason; nothing earlier tests facing). Same scope. |

## REOPENED flags

structural-4-2, structural-4-4, structural-4-5, design_critic-4-1, design_critic-4-2, design_critic-4-4 (with implementation_readiness-4-8), nits structural-4-7, structural-4-13, codebase_details-4-5.

## Touch Phase 0-1 (P01)

Majors: structural-4-3, design_critic-4-1, -4-2, -4-3, -4-4, implementation_readiness-4-1, -4-7, -4-9, codebase_details-4-3.
Nits: structural-4-13, design_critic-4-10, -4-11, -4-12, implementation_readiness-4-11, -4-12, -4-14, -4-16, -4-20, codebase_details-4-4.
