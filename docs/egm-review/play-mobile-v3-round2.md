# Goldfish Review Report: play-mobile-v3, round 2

**Target:** `docs/specs/play-mobile-v3.md` (Rev. 2, lines 1–950)
**Mode:** REVIEW, round 2. Fresh reviewers; none saw round 1.
**Settled list:** `docs/egm-review/play-mobile-v3-round1-resolution.md`. A finding is "settled" only if it repeats a CONTESTED item or a recorded scope cut or default at the same scope. A finding that repeats a FIXED item stays open and is marked **REOPENED**.

## Reviewer Status

| Reviewer | Status | Standard | Raw findings (B / M / N) |
| --- | --- | --- | --- |
| `design_critic` | completed | feature-spec-standard.md | 0 / 10 / 7 |
| `structural` | completed | feature-spec-standard.md | 0 / 3 / 10 |
| `implementation_readiness` | completed | implementation-readiness-standard.md | 1 / 13 / 9 |
| `codebase_details` | completed | none (code check) | 0 / 9 / 10 |

No reviewer failed, so no retries were needed.

## Result

| Severity | After dedup | Settled | Open | REOPENED (of open) |
| --- | --- | --- | --- | --- |
| 🔴 Blocker | 1 | 0 | 1 | 1 |
| 🟡 Major | 24 | 0 | 24 | 8 |
| 🟢 Nit | 25 | 0 | 25 | 0 |
| **All** | **50** | **0** | **50** | **9** |

**Clean round: no.** One open Blocker and 24 open Majors remain.

**Settled check.** No finding repeats a CONTESTED item (design_critic-1-16, codebase_details-1-N6, codebase_details-1-N10) or a recorded scope cut (D17, D22, D25, D26, D28, D30, D31, D33, D34, D36) at the same scope. Two findings are close but stay open:
- codebase_details-2-16 is about the D2 text that was added for the contested key-clash item. It disputes a new factual claim, not the contested conclusion.
- design_critic-2-13 is about lights on a set's first and last day. D26 cut the sun table, not this edge.

Open question 1 (Phases 0–1 run now as `braga-067`) is a default recorded in the spec. design_critic-2-8 does not reverse that default. It asks for a risk row and a fallback plan, so it stays open.

**Phase 0/1 tag.** `[P0]` and `[P1]` mark findings that touch Phase 0 or Phase 1. Those phases are being built now.

---

## 🔴 Blockers

### implementation_readiness-2-1: The baseline and gate 3 cannot run with the specified check-walk tooling — Blocker `[P0]` **REOPENED** (design_critic-1-1, implementation_readiness-1-15)
* **Reviewer Lens:** `implementation_readiness` (also `design_critic`-2-1, rated Major)
* **Affected Scope:** Lines 766–780, 856–857, 864–865
* **Discrepancy Description:** Phase 0 must record 11 pairs and triples × 2 profiles × "five runs each, p50 and p95" into `baseline.json`, and gate 3 judges against `max(limit, ceil(baseline × 1.05) + cap)`. Only `--record` repeats runs (`check-walk.mjs:642`, `n = RECORD ? walk.probe.runs : 1`), and the spec makes `--record` refuse `--date`, `--time` and `--site`. `judge()` (`frame-budget.mjs:65-94`) compares only against the fixed `walk.desktop` / `walk.phone` limits. Nothing writes machine-readable results, and nothing reads `baseline.json`.
* **Rationale & Recommendation:** As written, the Phase 0 gate means hand-copying console output from about 110 runs, and gate 3 has no implementation. Add `--runs N` and `--json <file>` (or a `--baseline` mode). Add `--against baseline.json --cap <calls,tris>` so the judge applies the gate 3 formula. Give the `baseline.json` schema. List these in the Phase 0 file list and in the `frame-budget.test.mjs` cases.

---

## 🟡 Majors

### design_critic-2-2: The baseline query and the gate query measure different scenes — Major `[P0][P1]` **REOPENED** (design_critic-1-1)
* **Reviewer Lens:** `design_critic` (also `implementation_readiness`-2-2, `codebase_details`-2-8)
* **Affected Scope:** Lines 85 (D1), 222, 777–780, 864, 896
* **Discrepancy Description:** The baseline is taken "with no play3". Gates 2 and 3 run `play3=1&unreviewed=1`, which by D1 also turns on `hud=2`, `festas=1` and, on `/play`, `learn=1`. Festas tokens alone add calls (282→284 on desktop, 167→169 on phone, per `claude-progress.md`). The play3 cap does not include these calls.
* **Rationale & Recommendation:** A play3 part can fail for calls it did not add, or festas noise can hide a real overrun. Record the baseline with `hud=2&festas=1&learn=1&unreviewed=1` (the gate query without play3), or gate Phase 1 with `play3=dress`, which implies nothing. Write both query strings.

### design_critic-2-3: G7 promises absolute limits, but gate 3 passes above them — Major `[P0][P1]` **REOPENED** (design_critic-1-1)
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** Lines 59 (G7), 757, 778–780
* **Discrepancy Description:** G7 says desktop ≤ 329 and phone ≤ 191 at the festival sites at night. Gate 3 passes at `max(limit, baseline × 1.05 + cap)`, so a phone already over 191 may take 8 more calls. The 5 % allowance for crowd noise is asserted, not measured. Line 757 ("178 of 191") assumes the walk-start baseline, not the festival-night one.
* **Rationale & Recommendation:** Either reword G7 to "play3 adds at most its cap over the measured baseline", or keep the hard limit and add a mitigation for nights over the limit (fewer sites or figures on `lite`). Derive the tolerance from the five-run spread that Phase 0 records.

### design_critic-2-4: `walk.addBlocker` inside `shove()` does not make props solid — Major `[P1]`
* **Reviewer Lens:** `design_critic` (also `codebase_details`-2-1, the `give` part)
* **Affected Scope:** Lines 287, 374, 890
* **Discrepancy Description:** `shove()` is a soft push: `give` 0.25 per frame (`walk.js:360`), skipped when the target is blocked (`walk.js:405`). Hard collision uses `collider.move` / `collider.blocked`, which also drive `teleport`, `free`, `freeNear` and the camera. The claim that `walk.free` is false inside a blocker does not hold: `free()` is `!collider.blocked(x, z, BODY)` (`walk.js:1005-1007`). A hard-solid path already exists: furniture `extra` polygons with a collider rebuild (`walk.js:335-350`). The Alternatives table does not mention it.
* **Rationale & Recommendation:** The walker can be pushed or teleported into the tree or a stall, so the gate "distance ≥ 3.5 − 0.3 m after 3 s" can fail or pass by accident. Put blockers in the collider: reuse `extra` with a rebuild, or add a circle list that both `blocked` and `move` read. State `give` and the minimum distance (`r` or `r + BODY`). Add this choice to Alternatives.

### codebase_details-2-1: The placement rule fails on the prop's own blocker — Major `[P1]` **REOPENED** (implementation_readiness-1-16)
* **Reviewer Lens:** `codebase_details` (also `implementation_readiness`-2-13)
* **Affected Scope:** Lines 287, 659, 811 (R7), 893
* **Discrepancy Description:** The placement rule and R7 need `walk.free` to be true at a solid prop's centre and rim. Line 893 runs the test with the site shown. If blockers make `walk.free` false (line 287), every solid prop fails. The spec also leaves open what happens after the 30 m limit (6 steps), and whether a moved site must pass rules 4 and 9 again.
* **Rationale & Recommendation:** Test against the collider only, or with that site's blockers off. If a site still fails at 30 m, fail the phase or name a fallback. Run `dressingErrors` again after any move.

### design_critic-2-5: One ground height for a whole site — Major `[P1]`
* **Reviewer Lens:** `design_critic` (also `implementation_readiness`-2-14)
* **Affected Scope:** Lines 371, 666, 669
* **Discrepancy Description:** A site is placed at `project(at)` with one `heightAt`. `natal/souto` spans 180 m (`dz` −90 to 90) and `natal/avenida` about 75–90 m. `buildWayside`, the pattern the spec cites, samples `heightAt` per item.
* **Rationale & Recommendation:** On a slope, garlands and stalls float or sink by metres, and only screenshots would show it. Push each prop at `y = heightAt(propAt) − heightAt(at)`, and add a gate that each prop base is within 0.3 m of the ground.

### design_critic-2-6: `buildMs ≤ 50` on the "phone profile" is not a phone measurement — Major `[P1]`
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** Lines 810 (R6), 894
* **Discrepancy Description:** The phone profile is Playwright `devices['Pixel 7']` on the desktop CPU, with no throttling (`check-walk.mjs:484`). The avenida build is one synchronous `mergeGeometries`.
* **Rationale & Recommendation:** The stall that R6 names is not measured. Throttle the CPU with CDP `Emulation.setCPUThrottlingRate` (for example 4×), build one prop per frame, or build at walk load. State which.

### design_critic-2-7: `play3-off` demands identical draw calls (±0) on a noisy scene — Major `[P1]`
* **Reviewer Lens:** `design_critic` (also `implementation_readiness`-2-9, `codebase_details`-2-6)
* **Affected Scope:** Line 885, against line 778
* **Discrepancy Description:** The gate asks for "the same draw calls as before (±0)". Line 778 grants 5 % for crowd noise, and check-walk judges p95 over sampled frames (`check-walk.mjs:548-570`). No stored number defines "before".
* **Rationale & Recommendation:** This gate will be flaky. Assert the flag-off rule structurally: no `dressing` group, no request for `dressing.json`, no dressing chunk, `__braga.play3` undefined. Or compare calls against a named run with a stated tolerance.

### design_critic-2-8: No schedule risk or fallback for running three features at once — Major `[P0][P1]`
* **Reviewer Lens:** `design_critic` (also `structural`-2-13, Nit)
* **Affected Scope:** Lines 36, 782–818, 824, 862, 930
* **Discrepancy Description:** The Natal window opens on 2026-12-01, the day after this review. Phases 0 and 1 are large: about 110 probe runs, 8 builders, `walk.js` changes and full check-walk and check-social runs. AGENTS.md says "one feature at a time", and braga-065 and braga-066 stay in progress. hud-one phases 3–8 rewrite `main.js` and `hud.js`, which Phase 1 also edits. Risks has no schedule or merge-conflict row. Alternatives has no row for the out-of-order track or for the probe design (for example, a separate probe script).
* **Rationale & Recommendation:** This does not reverse the Open question 1 default. Add a risk row with a cut-down plan: Phase 0 records only the Natal baselines, and Phase 1 ships the tree and market first. Add a cut-off date after which Natal waits for 2027. Name the `main.js` conflict surface and who rebases. Link the owner's approval for the AGENTS.md exception.

### design_critic-2-9: `dayOn('peak')` cannot be decided from a ymd — Major `[P1]` **REOPENED** (design_critic-1-10, structural-1-9)
* **Reviewer Lens:** `design_critic` (also `implementation_readiness`-2-12, `codebase_details`-2-4)
* **Affected Scope:** Lines 324, 336–337, 349, 879
* **Discrepancy Description:** Calendar `peak` is a minute range (`2026-06-23T12:00`–`2026-06-24T08:00`, `calendar.json:199-203`), and `crowdAt` tests `stampAt(ymd, hour)` (`calendar-core.js:49-57`). `dayOn(day, entry, ymd)` has no hour, yet the spec says "the stamp lies inside the entry's peak". The Phase 1 test "peak in and out" has no defined expected values. `peak == null` (Natal) is not stated either.
* **Rationale & Recommendation:** Define it. Either pass the hour and use `stampAt`, or define a day-level rule (any overlap, or the night day whose evening starts inside the peak). State that `peak` with a null peak returns false. Pin the 23 June 21:00 and 24 June 01:00 cases.

### codebase_details-2-3: `ymd − 1` on integer yyyymmdd dates gives invalid dates — Major `[P1]` **REOPENED** (design_critic-1-10)
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** Lines 325, 349, 880
* **Discrepancy Description:** Dates are integer yyyymmdd (`festas-core.js:3-4`, `traffic-model.js:67`). On the 1st of a month, `20270101 − 1 = 20270100`. The Natal window crosses both 1 December and 1 January.
* **Rationale & Recommendation:** Use `dayIndex` (`festas-core.js:31`) or a calendar-aware previous-day helper. Add a unit test on the 1st of a month.

### design_critic-2-10: Props clash with the crowd, garden trees and furniture — Major `[P1]`
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** Lines 659, 666, 669, 671
* **Discrepancy Description:** The placement rule checks only building and fountain cells (`walk.free`). Nothing checks `people.js` crowd lanes (walkers pass through stalls and the tree, in the Avenida's densest crowd), nature-layer trees, or non-solid furniture under the 25 m wheel and the stalls.
* **Rationale & Recommendation:** In the placement step, also test props against crowd-lane, tree and furniture points within the prop radius. Drop lane points inside blockers, or accept the clash in a written risk.

### implementation_readiness-2-15: Nothing keeps the Rua do Souto garlands in the street — Major `[P1]`
* **Reviewer Lens:** `implementation_readiness` (also `design_critic`-2-10, the garland part)
* **Affected Scope:** Line 669
* **Discrepancy Description:** 13 garlands lie on a straight line (±90 m at 82°) from one node. Each spans 8 m at 5 m height. They have no `solid_r`, so no rule tests them. If the street bends, they cut through facades.
* **Rationale & Recommendation:** Add a rule: both ends of each garland lie inside the `roads.json` way buffer (within half the street width), or place the garlands along the road polyline.

### implementation_readiness-2-3: `probeFor` cannot live in check-walk.mjs — Major `[P0]`
* **Reviewer Lens:** `implementation_readiness` (also `codebase_details`-2-7)
* **Affected Scope:** Line 857
* **Discrepancy Description:** check-walk.mjs runs code at the top level: it parses argv, calls `process.exit(2)` (lines 60-63), exits 77 without `PLAYWRIGHT_CORE` (64-66), and ends with `await walkBudget()` (682). `npm test` runs `node --test scripts/*.test.mjs`, so importing check-walk.mjs from the test would kill the test file.
* **Rationale & Recommendation:** Put `probeFor` in `frame-budget.mjs` only. Give its signature and its behaviour on an unknown site (throw, or return `{ fault }`).

### implementation_readiness-2-4: The site poses ignore Phase 1 blockers — Major `[P0][P1]`
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** Lines 287, 374, 772
* **Discrepancy Description:** Phase 0 picks the `praca-republica` pose "beside the tree site" before blockers exist. In Phase 1 the tree's blocker arrives up to 1 s after the teleport. A pose inside `solid_r` plus the body radius gets shoved, and check-walk's drift check (> 0.5 m, line 551) faults. `addBlocker` does not say what happens when the walker is already inside the circle.
* **Rationale & Recommendation:** Require each pose to be at least `max solid_r + 1 m` from every solid prop, and check it. Define `addBlocker` with the walker inside (eject, trap or ignore).

### implementation_readiness-2-7: check-hud cannot run `dress-natal` and `play3-off` as written — Major `[P1]`
* **Reviewer Lens:** `implementation_readiness` (also `codebase_details`-2-5)
* **Affected Scope:** Lines 867, 876, 885–894
* **Discrepancy Description:** `gateUrl` always prepends `hud=2` and the fixed hash `time=day&weather=clear&live=0` (`check-hud.mjs:95, 463-470`). The walk path asserts `__braga.hud` (line 513). Unknown states exit 2 unless they are in `GATE_STATES` (473). The page clock is set only for festas states (`FESTAS_CLOCK`, 1492, 1553). `dress-natal` needs `play3=dress`, no HUD, `time=night`, a pinned clock and a teleport.
* **Rationale & Recommendation:** Name a `runPlay3(sizeId, lang, state, tag)` runner, like `runFestas`, with its URL builder, its `setFixedTime` value and its pose source (`perf/budgets.json` `walk.sites`). State that it skips the HUD asserts.

### implementation_readiness-2-8: "On the phone" does not mean `lite` in check-hud — Major `[P1]`
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** Lines 888, 891, 894
* **Discrepancy Description:** The asserts "`draw.calls` is 2 on the phone" and "`buildMs` ≤ 50 on the phone profile" depend on `LITE`. check-hud's `phone-p` sets no `quality=`, so `LITE` comes from perf-class detection and may be false. check-walk's phone uses `quality=low`.
* **Rationale & Recommendation:** Add `quality=low` to the play3 states, or read lite from `__braga`, or define "phone" as the check-walk phone profile.

### implementation_readiness-2-10: `debug.play3` captures `dressing` before it exists, and is not conditional — Major `[P1]`
* **Reviewer Lens:** `implementation_readiness` (also `design_critic`-2-11, `codebase_details`-2-12, `structural`-2-7, all Nit)
* **Affected Scope:** Lines 226, 875, 885
* **Discrepancy Description:** `debug.play3 = { dressing, get draw() }` copies `dressing` when the object is made. The chunk loads later, so `__braga.play3.dressing.state`, which every gate reads, stays null. `play3-off` asserts `__braga.play3` is undefined, but the assignment has no condition.
* **Rationale & Recommendation:** Use `get dressing() { return dressing; }`. Assign `debug.play3` at boot, and only when the `play3` set is non-empty.

### codebase_details-2-2: Prop `when` is not applied to site choice, empty sites break, and shown sites never rebuild — Major `[P1]`
* **Reviewer Lens:** `codebase_details` (also `implementation_readiness`-2-11, `structural`-2-8)
* **Affected Scope:** Lines 348, 369–371, 666–673, 777, 893
* **Discrepancy Description:** `sitesNear(sites, posM, shownIds, { max })` takes no clock. `natal/municipal` has one prop, on only on 2026-12-12, and is 163 m from the walk start (vinha 174 m). So on 10 December desktop takes municipal and vinha, not "vinha and souto" (lines 671, 777), and a phone draws nothing. An empty body Kit calls `mergeGeometries([])` (`kit.js:795`), which fails. Municipal's lights Kit is always empty. The avenida props end on 2027-01-06, but a shown site never rebuilds.
* **Rationale & Recommendation:** Pass `sitesNear` only the sites with at least one prop where `whenOn` holds. Rebuild a site when its set of on props changes on the 1 s tick. Skip the lights mesh when there are no bulbs, and restate "1 call by day, 2 at night" for that case. Fix the line 671 and 777 text. Add unit and gate cases.

### implementation_readiness-2-16: No triangle budget per prop kind, and no bulb primitive — Major `[P1]`
* **Reviewer Lens:** `implementation_readiness` (also `codebase_details`-2-15, the Kit part)
* **Affected Scope:** Lines 369, 750
* **Discrepancy Description:** The phone cap is 12 000 triangles for one site. The densest site (avenida: 10 stalls, the house, the carousel, a 16-cabin wheel, about 116 bulbs) has no per-kind target. Kit has no octahedron method (`kit.js:262-289`). `ico(r, 0)` has 20 triangles, not 8.
* **Rationale & Recommendation:** Add a triangles-per-kind table for desktop and lite. Name the bulb primitive, for example `k.add(new OctahedronGeometry(r), color, { emit: 1 })` at 8 triangles.

### structural-2-1: "The Phase 1 file in full" shows one site of five — Major `[P1]`
* **Reviewer Lens:** `structural`
* **Affected Scope:** Lines 295–315, against 661, 669–671, 873
* **Discrepancy Description:** The block is called "in full" but holds only `natal/republica`. It declares three `points` and `sources_for_streets` that nothing in the block uses. The avenida `when` range and the municipal full date with `year` never appear.
* **Rationale & Recommendation:** A literal reader ships one site and fails the gate at line 893. Show all five sites, or rename the block "schema excerpt" and point to Seasonal dressing.

### structural-2-2: The warn rule is owned by two phases — Major `[P0][P1]` **REOPENED** (structural-1-14)
* **Reviewer Lens:** `structural` (also `codebase_details`-2-13, Nit)
* **Affected Scope:** Lines 103 (D19), 365, 859, 876
* **Discrepancy Description:** D19 puts the warn rule in Phase 0. Line 859 says Phase 0's `check-play3.mjs` "only has the file loop", and line 876 adds the warn rule in Phase 1.
* **Rationale & Recommendation:** Pick one phase. Change D19 to Phase 1, or move the rule into the Phase 0 file list.

### structural-2-3: The dependency table under-states Phases 8 and 10 — Major **REOPENED** (structural-1-5)
* **Reviewer Lens:** `structural`
* **Affected Scope:** Lines 824, 837–850, 911, 915
* **Discrepancy Description:** Line 824 says Phases 0, 1, 8 and 10 need neither 065 nor 066. Phase 8 edits `play3-audio.js` and calls `getFx().burst('firework')`, and both modules are created in Phase 7, which needs 065 and 066. Phase 10's gate asserts `hud.state.action`, Fiel's action and the Mochila, which need Phases 3, 5 and 7.
* **Rationale & Recommendation:** Set Phase 8 to "1, 7" and Phase 10 to "3, 5, 7, 8", and remove 8 and 10 from the "need neither" list. Or let Phase 8 create the fx and audio modules. This does not change Phases 0–1, but it changes the line 824 statement they rely on.

### codebase_details-2-9: Two cited input documents do not exist on this branch — Major **REOPENED** (structural-1-18)
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** Line 5
* **Discrepancy Description:** `calendar.md` and `walk-budget.md` are linked as read-only inputs. `docs/specs/` does not have them. `perf/budgets.json:2,4` and `main.js:1270` point to them too.
* **Rationale & Recommendation:** Check main at `86efe4d`. Fix the links or mark the files as absent.

### implementation_readiness-2-21: The `data/mochila.json` content is incomplete — Major (Phases 2–3)
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** Lines 382, 405, 407, 594–626
* **Discrepancy Description:** The `ui: { … Lines }` keys are not listed. Lines quoted in prose ("Abre o guia de conversação em /play.", the detail-line pieces) have no key. Item rows lack a full field list. The inline SVG icons for items, finds, badges and empty slots have no source.
* **Rationale & Recommendation:** Give the full key list and one item row with every field, and name an icon source.

---

## 🟢 Nits

| ID | Phase | Lines | Discrepancy | Recommendation |
| --- | --- | --- | --- | --- |
| structural-2-4 | — | 1, 11, 18 | "Change log" and "Review status" are H3s directly under the H1. | Make them H2s or group them under one H2. |
| structural-2-5 | `[P0]` | 741, 766, 774–778 | "#### The probe options" sits under an H2; gates 1–3 read as part of the probe options. | H3 "Caps", "Probe options (Phase 0)", "Gates". |
| structural-2-6 | — | 852–917 | Phases are bold paragraphs. Phases 2–11 are dense paragraphs, unlike 0–1, and have no anchors. | Give each phase an H4 with Files, Unit tests, Gate states, Budget gates, Done when. |
| structural-2-9 | `[P0][P1]` | 777, 886 | Gate 2's Natal pair shows 18:30, but with `live=0` the scene hour is the preset 23.5. | Note that the 18:30 sets only the date and wall clock. |
| structural-2-10 | `[P0][P1]` | 497, 668, 863 | The bolo-rei quote ("12 de dezembro, na Praça Municipal") is not in the `natal-braga` Backs cell, so the Phase 0 re-read misses it. | Add the quote to the cell. |
| structural-2-11 (+ design_critic-2-15, implementation_readiness-2-6, codebase_details-2-14) | `[P0]` | 351, 859, 861 | verify passes `--city`, but check-play3 hard-codes `data/…`. `ctx.lat0` has no named source. | State that check-play3 resolves the data directory from `--city` as check-festas does, and exits 0 for other cities. Name `roads.json` `origin` for `lat0`. |
| structural-2-12 | — | 332–345, 384–398, 444–453 | `js` fences hold `->` pseudo-signatures. | Label them `text`. |
| design_critic-2-12 | `[P0][P1]` | 778 | Gate 3 adds the total cap (8 / 10 calls) while only `dress` is built. | Cap = sum of the caps of the parts built so far. |
| design_critic-2-13 (+ implementation_readiness-2-18) | `[P1]` | 110, 309, 320, 372 | `lightsOn` has no day term: lights show 00:00–08:00 on 1 December, before the 17:30 opening, and stop at midnight on 10 January. Not the D26 sun-table cut. | Tie the lights wrap to the set window, or accept it in writing; add a unit case. |
| design_critic-2-14 | `[P1]` | 661–669 | The source says the lights go on along the Avenida Central; Phase 1 has only stall bulbs there. | Consider `grinalda` along the Avenida garden. |
| design_critic-2-16 | `[P1]` | 333, 386, 478 | `dressing-core` imports `festas-core.js` for two constants and `planeM`; whether the shared chunk counts toward "Phase 1 ≤ 9 000 B" is unclear. | Name the shared chunk in the budget or split out a small module. |
| design_critic-2-17a | `[P1]` | 667 | The `pista-gelo` slab is 20 × 12 m, but its blocker is a circle with `solid_r` 6. | Allow a rectangle or two circles, or say the slab is walkable. |
| design_critic-2-17b (+ codebase_details-2-18) | Phase 8 | 376 | `createFigurePool` names its mesh `social-figures` (`people.js:372-374`). The walker push ignores it, and check-social finds pools by that name (`check-social.mjs:486`). | Rename the cortejo mesh in `cortejo.js`, and state whether figures are bodies. |
| implementation_readiness-2-5 | `[P0]` | 772 | "The agent picks" the poses with only a prose description. | Give a rule: the nearest `walk.free` cell to point P on bearing B, facing the site. |
| implementation_readiness-2-17 | `[P1]` | 224, 371, 810 | R6 says "build the nearest site while the walk loads, others in an idle callback", but the chunk loads on walk entry and the API builds synchronously on the tick. | State which Phase 1 does. |
| implementation_readiness-2-19 | `[P1]` | 351–363 | No spacing rule between solid props and festas finds or mission people (pets have one). Phase 1 data passes. | Add `PICK_M + solid_r` and `PERSON_M` rules. |
| implementation_readiness-2-20 | `[P1]` | 370, 875, 897, 923 | The walker position getter, the `assetUrl` import and check-data acceptance of `play3_default` are not named. | Name them; add `cities/braga.json` to the Rollout file list. |
| implementation_readiness-2-22 | Phases 6, 11 | 535, 917 | Resident `at` values are "picked in Phase 6". The `dress-map` furniture distance has no value. | Give values or a rule. |
| implementation_readiness-2-23 | all | 478, 831 | "The bundle command of hud-one G7" is a set of limits, not a command. | Name the command (build, then gzip -9 of the named chunks). |
| codebase_details-2-10 | `[P1]` | 671 | Walk start to `natal/municipal` is 163 m by `planeM`, not 169 m. | Fix the number. |
| codebase_details-2-11 | `[P1]` | 372 | The emissive line is quoted without its clamp `vec3(0.8)` (`landmarks.js:305`). | Quote it in full; the clamp limits bulb brightness. |
| codebase_details-2-15 | `[P1]` | 206, 333 | `listAt` is in `calendar-core.js:64`, not festas-core. The import block omits `listAt` and `planeM`. | Fix the import block. |
| codebase_details-2-16 | — | 86 (D2) | HUD actions also render in game mode (`hud.js:250`); only the key handler is walk-only (`hud.js:577`). The conclusion holds. Not a repeat of contested design_critic-1-16. | Reword D2. |
| codebase_details-2-17 | — | 275 | The priority list leaves out `coder-chat` (30) and `mission-off` (50). | Add them. |
| codebase_details-2-19 | — | 814 (R11) | `sync-engine.sh` is not in this repo, so R11's claim cannot be checked here. | Say where it lives. |

---

## REOPENED (repeats of FIXED round-1 items)

| Round-2 ID | Sev | Reopens |
| --- | --- | --- |
| implementation_readiness-2-1 | 🔴 | design_critic-1-1, implementation_readiness-1-15 (probe and gate 3) |
| design_critic-2-2 | 🟡 | design_critic-1-1 (gate 3 baseline) |
| design_critic-2-3 | 🟡 | design_critic-1-1 (the `baseline × 1.05 + cap` bound) |
| codebase_details-2-1 | 🟡 | implementation_readiness-1-16 (placement rule) |
| design_critic-2-9 | 🟡 | design_critic-1-10, structural-1-9 (`when` grammar) |
| codebase_details-2-3 | 🟡 | design_critic-1-10 (wrap semantics) |
| structural-2-2 | 🟡 | structural-1-14 (warn rule) |
| structural-2-3 | 🟡 | structural-1-5 (Depends-on column) |
| codebase_details-2-9 | 🟡 | structural-1-18 (related-spec links) |

## What reviewers confirmed

The four lenses confirmed these claims against code and data:
- The Natal 2026 window (2026-12-01 to 2027-01-10, verified) and the dateless 2027 rows.
- The festas-core exports.
- `PRESET_HOUR` and the `life.model` clock.
- `main.js` symbols (`calendarLoad`, `marks.material`, `let visit`, `festas?.update(dt)`).
- The Kit `emit` option and `aLid`.
- No night gate on the emissive term.
- verify `needs` semantics.
- The point distances: vinha–Pópulo 29 m, Congregados 95–96 m, republica–avenida 250 m.
- The OSM ids.
- The budget figures.
- The 95 / 117 word counts.
- `braga-067` as the next free id.
- The required spec sections are all present.
