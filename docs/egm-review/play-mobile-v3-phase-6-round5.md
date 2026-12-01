# Goldfish Review Report

**Target:** `docs/specs/play-mobile-v3-phase-6.md` (Rev. 5, whole file). Round 5, final, at the cap.

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `design_critic` | completed |
| `implementation_readiness` | completed |
| `codebase_details` | completed |

Counts after triage against the settled list (rounds 1 to 4 resolutions): 0 Blockers, 2 Majors, 15 Nits. Raw counts: design_critic 0/1/5, implementation_readiness 0/0/6, codebase_details 0/1/4. No finding repeats a CONTESTED item, a recorded scope cut, a default or an accepted risk. No finding repeats a FIXED item, so there are no REOPENED flags.

**Clean: no.** Two unsettled Majors remain.

## Prioritized Findings (Blockers -> Major -> Nits)

### M-A. Alternatives table never weighs "draw all 20, no show radius" - Severity: Major
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 60-72 (Alternatives weighed), G1 (line 21), `shown()` (line 217), P6-D6, Gate 1c and 1d, Gate 4 step 3.
* **Discrepancy Description**: Twenty pets in one `InstancedMesh` cost 1 call and 2 880 triangles, about 0.18 % of the phone limit. The show radius (60 m show, 66 m hide, carry-over list, cap, index sort, row rewrite) saves almost no GPU work. It carries a large share of the test surface: the Gate 4 bracket, the three near-radius pair pins, the "4 within 60 m" pin and the Gate 1d hysteresis tests. The table rejects other designs but not this one.
* **Rationale & Recommendation**: Add one row with the real reason (for example 20 `standAt` calls per tick against at most 16, or ground height beyond `laneGround` coverage). If no reason holds, drop `SHOW_M`, `HIDE_M` and the bracket tests and keep the cap as a safety limit. Scope note: the parent chose the show radius, so this may end as a one-row documented rejection.

### M-B. Amigos breaks the icon-count assert in `gateMochila` step [11] - Severity: Major
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** lines 482-491 (nine `check-hud.mjs` edits, "and no others"); `check-hud.mjs:2076`-`:2077`.
* **Discrepancy Description**: Step [11] asserts at most 32 unique icon URLs. `data/mochila.json` `icons` has 34 ids, and 32 `.webp` files exist (not `cat`, `dog`). Amigos requests `cat.webp` and `dog.webp` (the spec expects two failed requests), and `ICON_RE` counts aborted requests. The unique count can reach 34, so `mochila-pets` fails. The edit list does not touch this step.
* **Rationale & Recommendation**: Add a tenth edit: cap `32 + (pets ? 2 : 0)` or `MO_DOC.icons.length`. State the expected unique count for `mochila-pets`. Say whether the "every slot shows its glyph" check holds for the 20 friend tiles.

### Nits

1. **`gatePlay3Off` pass 2 has no pets assertion** (`design_critic`; lines 579, 632; `check-hud.mjs:2692`, `:2704-2711`). Gate 6 claims no `pets.json` and no chunk for `play3=dress`; the edit list does not assert it. Add to the Files row: no request matching `/pets/` and `play3.pets == null`.
2. **No night frame in the pose sheet** (`design_critic`; Gate 7, Gate 8 p-natal). V4 (not black unless `preto`) is judged by day only. Add one night frame (clock 2) of a pale pet (Nata or Bobi) and a dark one (Max).
3. **Gate 4 step 3 `y` assert is near circular** (`design_critic`; lines 622, 469). It compares against the same `standAt` that `pets.js` calls. State it is a plumbing check, or add an independent value for the Gate 7 shots.
4. **Amigos tiles are identical to a screen reader** (`design_critic`; line 479). Accept it, or use an ordinal label such as "Amigos 3 из 20".
5. **Four revision paragraphs precede the Overview** (`design_critic`; lines 3-9). Move lines 5-9 to an appendix and keep the pointer line.
6. **The "3 s after `lanes > 0`" clock is unmeasurable** (`implementation_readiness`; line 618, CUJ P6-1, R13). `play3Open` already waits for `lanes > 0` (`check-hud.mjs:2610-2612`). Start the clock at `page.goto`, or read a page-side `performance.now()` stamp.
7. **`S` is not among the `createPets` options** (`implementation_readiness`; lines 213-215, 470). Say `pets.js` imports `S` from `./geo.js` (`geo.js:12`).
8. **`state.draw` while the group is hidden** (`implementation_readiness`; line 467). Define `draw` as `{0, 0}` whenever `group.visible` is false; keep `shown` as the last tick value.
9. **Gate 7 V5 ratio units** (`implementation_readiness`; line 642). `m` is in device pixels at scale 2, `focal` in CSS pixels. `r` is 2 times too large. The verdict is unaffected. Divide `m` by the device scale.
10. **`check-hud.mjs` `pets-scene` plumbing** (`implementation_readiness`; line 579, Gate 4 steps 3-7). Make `runPlay3` an explicit three-way dispatch; say steps 1, 2, 3, 5, 6, 7 use clock `pets-scene-1` and step 4 uses `-2`; step 5 needs its own load with `ctxExtra`; step 7 reuses `play3Stand` (`:2617`).
11. **Default `check-hud` run gets slower** (`implementation_readiness`; `GATE_STATES` at `:475`). Say it is intended, or give a per-stop budget.
12. **`STATE_FLAGS` line wording** (`codebase_details`; line 482). Say "the object at `:477`, its mochila rows at `:487`-`:489`".
13. **Float32 ulp at the wrap** (`codebase_details`; line 326). The ulp for 128 to 256 is 2^-16 (about 1.5e-5), not 1e-5. The conclusion holds.
14. **Mimi distance from start** (`codebase_details`; line 644). The spec says 69.5 m; the data give 69.4 m. Align with line 413.
15. **Shape of the `ui` rows** (`codebase_details`; lines 151, 159, 186, 597). The parent has `{m, f}` rows (line 574) and `{o}` rows (line 692). Phase 6 says "copied unchanged" and defines `Line` as flat. State one shape, or defer to Phase 7 and say E1 ignores nested rows.

## Notes

- Reviewers confirmed, against code and data, the line references, the placement tables, the shape and ear algebra, the pair distances near 60 m, the three budget-pose `shown` counts and the Phase 3 baselines.
- implementation_readiness rated the spec "ready to build" (0 Blockers, 0 Majors).
- Round 5 is the cap. M-A and M-B stay open on paper.
