# Goldfish Review Report

**Target:** `docs/specs/play-mobile-v3-phase-4.md` (Rev. 3, whole file). Round 3, Mode: REVIEW.

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `design_critic` (egm:egm-design, feature-spec-standard) | completed |
| `implementation_readiness` (egm:egm-implementation-readiness, implementation-readiness-standard) | completed |
| `codebase_details` (egm:egm-codebase-details, no standard) | completed |

All three were fresh instances. None failed, so none was retried.

## Totals

| | Blocker | Major | Nit |
| --- | --- | --- | --- |
| Reported (raw, 3 reviewers) | 0 | 8 | 23 |
| After merging overlaps | 0 | 8 | 17 |
| Settled (applied against the round 1 and 2 resolutions) | 0 | 1 | 0 |
| **Unsettled** | **0** | **7** | **17** |

**Clean: NO.** Seven Majors are unsettled. Three of them are REOPENED (they repeat a FIXED item).

The reviewers confirmed most Rev. 3 claims against code: hud-core queue rule, `walk.js:705-712`, `game-vfx` API, `festas.js` burst, no `M` in `main.js`, the Nearest distances (42, 60, 219, 39, 41, 108 m), the `check-hud.mjs` anchors, and the `braga-e-natal` calendar data.

## Settled findings

- **Far-place teleport is unproven (design_critic Major 2).** Settled. It repeats the CONTESTED part of `design_critic-1-3` at the same scope. The spec records it as P4-R10 and P4-R12 and lists it under Unresolved in both resolutions. No change needed. Note for the owner: the evidence run is still owed at build time.

## Prioritized Findings

### M-1: Priority-1 lines replace any priority-0 toast, not only the hint - Severity: Major - REOPENED (round 2 M1, FIXED)
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** P4-D4, C-P10, P4-R9, P4-D18; `src/main.js:1582`, `src/ui.js:535-538`, `src/social.js:568`, `src/hud-core.js:34`
* **Discrepancy Description:** The spec says a priority-1 line can replace only the priority-0 first-walk hint, and that P4-D18 prevents it. On walk entry `ui.setToastSink` routes every `ui.toast` to `hud.say` at priority 0, and `social.js:568` also says at priority 0. The strictly-higher rule lets a postcard, Natal or visit line replace any of them, for example the "no street nearby" toast (`main.js:1771`). P4-D18 protects only the hint.
* **Rationale & Recommendation:** Restate P4-D4, C-P10 and P4-R9: the line replaces any priority-0 toast on screen, and only the hint is protected because `hintSeen` makes its loss permanent. State whether the owner accepts this. The alternative is a hold for priority-0 toasts, which needs a source of truth the spec lacks. Fix the "never replaces" wording in P4-D4 as well.

### M-2: `play3StandAt` fallback goes the wrong way for "must grant" probes - Severity: Major - REOPENED (round 2 N9, FIXED)
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** Gates item 3 "Bearing helper"; check-hud edit point 4; `postal` steps 2, 5, 6; `natal-entry` steps 4, 6
* **Discrepancy Description:** Edit point 4 tries distances `d`, `d + 5`, `d + 10` and faults beyond `r + 20`. That is valid for "outside the radius" probes (45 m). For "must grant" probes (35 m from the Sé, r 40; 15 m from the Misericórdia, r 20) it moves the point out of range. The `r + 20` bound accepts a point at 55 m from the Sé, no grant happens, and the step fails with a misleading message. The "Bearing helper" paragraph lists bearings only, so the two texts disagree.
* **Rationale & Recommendation:** Give the helper a mode: `inside` tries `d`, `d - 5`, `d - 10` and never passes `r - 2`; `outside` tries `d`, `d + 5`, `d + 10`. State the fault rule for each mode. Make the paragraph and edit point 4 agree.

### M-3: CUJ 7 says the Natal line can go first, and the ranking rule forbids it - Severity: Major - REOPENED (round 2 N8, FIXED)
* **Reviewer Lens:** `implementation_readiness` (also `design_critic` Nit 3)
* **Affected Scope:** CUJ 7; P4-D4; the `update()` and `flush` pseudocode
* **Discrepancy Description:** CUJ 7 says "when the dressing is ready before the chunk, the Natal line goes first". The Natal `say(..., 2)` is pushed only on a tick after `laneAt` is set. The Arco grant (rank 3) lands on the first tick or earlier, and `flush` pops the highest rank. With an empty save at the Arco, the postcard always goes first. `natal-entry` step 1 already tolerates only that order.
* **Rationale & Recommendation:** Delete the parenthesis in CUJ 7. Add a unit case: a Natal line and a postcard queued in one tick come out postcard, then Natal.

### M-4: C-P3 and C-P10 leave parent text that still depends on Phase 4 `play3-fx` or `getFx` - Severity: Major
* **Reviewer Lens:** `design_critic` (also `codebase_details` Nit 7)
* **Affected Scope:** "Pointers for the parent" C-P3, P4-D17, P4-D9; parent `play-mobile-v3.md`
* **Discrepancy Description:** C-P3 lists D35, `:612`, `:915`, `:1033`, `:930`, `:1099`, `:1102`, `:1204`. Other parent text still assumes a shared `getFx().burst(kind, ...)` from Phase 4: `:135` (D35), `:249`, `:263`, `:484` (Phase 8 fireworks 120-200 m), `:593-594` (Phase 7 hearts), `:600`, `:1074` (Phase 4 dependency row), `:1078`, `:1085`, `:1115`. P4-D17 removes that API, so Phases 7, 8 and 9 stay dependent on a Phase 4 deliverable that no longer exists. `createGameVfx` has one glow texture, a horizontal speed `sp*7` m/s, gravity 22 and life at most 1.7 s, which does not fit a 120-200 m firework or a heart sprite. The scope cut in round 2 said the parent is not edited; this finding is about the pointer list, not that cut.
* **Rationale & Recommendation:** Extend C-P3 to name every line above. Say that Phases 7 and 8 now own their wrapper or module, its bytes and its budget row. Say that the Phase 9 sparkle reuses `play3Vfx` or that wrapper. Add one sentence to the Phase 8 and 9 dependency rows. Cite parent rows by name, not line (Nit 17).

### M-5: Two of three evidence screenshots have no step that takes them - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** Gates item 7; the allowlist; `postal` steps 1, 7
* **Discrepancy Description:** `postal.phone-p.en.png` (toast over the Arco) and `postal.mochila.phone-p.pt.png` (Postais with held sights) are in the allowlist and in Gates 7. No step says when, on which page, or with what state they are taken. Only step 9 shoots a PNG. The pt shot needs held sights, and the pt cell is not said to produce it.
* **Rationale & Recommendation:** Add the `page.screenshot` call, page, cell, timing and path to step 1 (en, toast showing) and step 7 (pt cell, Postais scrolled to the sights). Or drop both from the allowlist.

### M-6: `postal` step 7 is not executable as written ("B opens it") - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** Gates, `postal` step 7
* **Discrepancy Description:** "B" means page B (the reduced-motion page of step 3), chunk B (`play3-walk`) and the sheet in different places. Page B holds only the start-grant Arco postcard. The assertion needs a held `casa-crivos`, which only page A has after step 5.
* **Rationale & Recommendation:** Write "page A, after step 6". Name the cells: pt, en and ru for the count; en only for the `a.mo-src` assertion. Drop or rename the letter B.

### M-7: Gate helpers use identifiers and sources that do not exist in `check-hud.mjs` - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** check-hud edit points 4 and 7; `play3Places(page)`; `postal` step 1
* **Discrepancy Description:** `check-hud.mjs` has no `landmarks` variable (grep finds none) and loads only `MO_DOC`. Edit point 7 writes `landmarks.length + MO_DOC.sights.length`. `play3Places` takes "the 30 rows of data/landmarks.json ... passed in" with no loader. Step 1 reads the localized landmark name "from the Postais slot title or `data/locales`"; page A has not opened the sheet and `data/locales` is not a defined source.
* **Rationale & Recommendation:** Add an edit-point row that declares the landmarks constant (path, raw or localized shape). State how the expected toast name per language is computed, using the `i18n.js` rule (pt `name_pt`, ru `name_ru`, en locale override or `name_pt`).

### Nits (unsettled)

1. **First-walk hold margin and race (P4-D18).** `hintUntil` is taken at `onEnter`, but the hint's 8 000 ms starts at `hud.say` (`walk.js:710`), after `place(0)`. If the hint waits behind another priority-0 toast it starts later still. A line can then replace the hint a few ms to several seconds early. "Prevents" is too strong. Add a margin (+200 ms) or hold until `hud.state.toast` is not the hint. (`design_critic` 4, `implementation_readiness` N8, `codebase_details` N1)
2. **`play3Open` option and `play3OpenMap` seed (edit point 3).** `play3Open(sizeId, lang, tag, extra, stepId)` has no options parameter, yet the spec names `hint: 'fresh'`. Give it as a sixth `opts` parameter, list the keys exactly (`postal`, `natal-entry-1`, `natal-entry-5`, `natal-visit`), and say whether `play3OpenMap` seeds `braga-hud-v1` (step 6 of `natal-entry` meets the 8 s hold). (`implementation_readiness` N1, `codebase_details` N8, `design_critic` 8)
3. **`check-walk.mjs` header comment (`:15-17`)** still says the probe waits for `play3.draw.calls > 0`. Add it to the edit. (`implementation_readiness` N5, `codebase_details` N6)
4. **Stale "M1-M14" text** in `src/mochila-check.js:1`, `scripts/check-play3.mjs:120`, `src/EGM.md:304`. The "7 Mochila rows" test name becomes 8. Add them to the edits or accept the text. (`implementation_readiness`, `codebase_details` N5)
5. **`walk.free(P)` in step 8 and the helper text** conflicts with the fact table, where `free(x, z)` takes two numbers. (`implementation_readiness` N2)
6. **`play3-walk.test.mjs` is under-specified.** State that ticks fall at `laneAt + k * 500` for the 19.5 s and 20.5 s case. Give S1 and S7 fixture recipes with distinct points so S8 does not also fire (`only(rule, doc)` fails on any other rule). Say what happens when `se-braga` is missing from `ctx.landmarks` (S3, S8). (`implementation_readiness` N3)
7. **Gate 3 "no postcard falls at the pose"** is checked against the named landmark only (81 m, 46 m). Other places may lie within their radius (`nogueira-silva`, `congregados`, `praca-republica` near `avenida-central`). State as a precondition that the builder prints the distance to every place and none is at or below its radius. (`implementation_readiness` N4)
8. **Who writes `phase-4.json`.** No allowlisted script writes JSON. Say who writes it and give its keys (`bytes_gzip_9.{B,R,R0,R1}`, `chunk_files`, `reach_all`, `sights`, `nearest`). (`implementation_readiness` N6)
9. **P4-D7 Natal claims.** "natal/republica lies about 530 m" is about 550 m (552 m to the site, 545 m to the landmark); the conclusion (beyond `SITE_NEAR_M` 350) stands. "No tree stands yet" is loose: other Natal sites (`natal/vinha`, `natal/municipal`, `natal/souto`) may be near the start, so some props may already be drawn. (`codebase_details` N3, `implementation_readiness` N7)
10. **No Problem Statement section and no scalability statement** (standard). Add two sentences each: the user problem (nothing rewards walking to famous places; six official monuments are missing) and the scale (36-point scan every 0.5 s, allocation-free, at most 12 sights by S7). (`design_critic` 5)
11. **First-burst cost.** The `createGameVfx` instance (800-slot arrays, canvas glow texture, material) is created at the first accepted burst, 1-2 s into a first walk. This is a likely one-frame hitch on `lite` phones that the post-`quietMs` budget sample cannot see. Create it hidden when the chunk resolves, or warm with `renderer.compile`. (`design_critic` 6)
12. **R-versus-cap mixes layouts.** If the bundler moves `mochila-store` or `mochila-core` into a shared chunk, it counts in R and escapes the B <= 2 000 cap. Add a limit on R + B or on R1 - R0 plus B. (`design_critic` 7)
13. **"No-flag" wording.** The `play3-off` pass 1 page is `&hud=2&festas=1&learn=1`, so festas chunks are subtracted. Say "`festas=1`, no `play3`". (`design_critic` 8)
14. **Terceiros rationale.** It says no place lies within 60 m. Terceiros is 60.2 m from `torre-menagem` and both radii are 40 m, so the circles overlap by about 20 m. Say the overlap stays, as for the three reduced radii. (`codebase_details` N2)
15. **Frigideiras OSM node** `n1786148942` is "cafe" in one place and "restaurant" in the table. `data/pois.json` has `"kind":"cafe"`. Use one word. (`codebase_details` N4)
16. **Burst height uses terrain `heightAt`** (P4-D5, edit 2). On a raised lane (`walk.state.liftM`) the point can sit below the walker's feet. `walk.standAt(x, z).y` (used at `check-hud.mjs:2623`) matches the walker. (`codebase_details` N8)
17. **Parent line cites in C-P3 and C-P4** will shift when the same pointers edit the parent. Cite row or paragraph names (D35, "Shared modules", "Limits, Backpack"). (`design_critic` 9)

## REOPENED flags

- **M-1** (round 2 M1, FIXED): the "only the hint can be replaced" claim is still false.
- **M-2** (round 2 N9, FIXED): the stand-point fallback has the wrong direction for grant probes.
- **M-3** (round 2 N8, FIXED): CUJ 7 still states an order the algorithm cannot produce.

## Not run

None. The reviewers did not read all of `check-play3.mjs` and `perf/budgets.json` in full (`design_critic` grepped `budgets.json`), and `design_critic` sampled the parent with Grep. This is a coverage gap, not a failed review.
