# Goldfish Review Report

**Target:** `docs/specs/play-mobile-v3-phase-4.md` (Rev. 2, 404 lines). Round 2. Code checked at `68977d3`.

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `design_critic` (`egm:egm-design`, feature-spec-standard) | completed |
| `implementation_readiness` (`egm:egm-implementation-readiness`, implementation-readiness-standard) | completed |
| `codebase_details` (`egm:egm-codebase-details`, no standard) | completed |

All three were fresh and told to read all GoldfishContext. Reviewers say they read the target in full. `design_critic` and `implementation_readiness` read the parent and Phase 2 and 3 specs only in part (targeted sections and greps) and `festas.js`, `beam.js`, `dressing-core.js`, `i18n.js` and `locales/ui.js` mostly by grep. `codebase_details` read all of it. No file in the context list was missing.

## Settled-list check

Source: `docs/egm-review/play-mobile-v3-phase-4-round1-resolution.md`. The one CONTESTED item (`design_critic-1-9`, orphan save ids) and the far-place no-area-cut contest (`design_critic-1-3` part c) were not repeated. The recorded scope cut (none) was not challenged. Nothing is settled away, so every finding below is unsettled.

Round 2 repeats the topic of several FIXED items. Each is flagged **REOPENED** with the round 1 id.

## Counts

Blocker 0. Major 13. Nit 20. REOPENED 5 (4 Majors, 1 Nit group).

`codebase_details` rated the HUD queue finding (M1) Blocker. The other two rated it Major. The synthesis records Major: the design still works and only the stated reason is false. The owner can raise it.

**Clean: NO.** Unsettled Majors remain.

## Prioritized Findings

### M1. P4-D4 rests on a false description of the HUD toast queue - Severity: Major - REOPENED (codebase_details-1-11, implementation_readiness-1-13, N-2)
* **Reviewer Lens:** `codebase_details`, `design_critic`, `implementation_readiness`
* **Affected Scope:** spec line 25 (Prerequisites row), P4-D4 (line 67), C-P10 (line 402), R9
* **Discrepancy Description:** `hud-core.js:34` is `if (priority > cur.priority) show(...)`. A priority-1 line replaces only a priority-0 line. Against a priority-1 line it queues (cap 3, drops lowest then oldest, `:38-47`). Festas lines (`festas.js:133`, `:298`) and play3 lines are both priority 1 and never replace each other. The claims "two lines in one tick show the first for no time", "the second line erases the first" and "a festas line can replace a line on screen" are false. The real effect is different. A priority-1 postcard erases the priority-0 first-walk controls hint (`walk.js:708-711`, 8 s, sets `hud.hintSeen`). With P4-D16 the Arco postcard replaces that hint in the first seconds and it never shows again. R9 does not say this.
* **Rationale & Recommendation:** Correct the three statements. Re-justify the own queue by rank order (postcard, Natal, visit), the sheet-open hold and spacing, or drop `LINE_GAP_MS` and use the HUD queue. State whether erasing the priority-0 hint is accepted, or give it a gap (for example `nextAt` about 8 s out on the first entry). A fresh implementer may otherwise simplify the queue away on the wrong premise.

### M2. G5 and R7 say the Natal line never appears without its tree - Severity: Major
* **Reviewer Lens:** `codebase_details`, `design_critic`, `implementation_readiness` (as nit)
* **Affected Scope:** G5 (line 46), P4-D7 (line 70), R7 (line 372), gate line 340
* **Discrepancy Description:** `dressing.state.sets` holding `natal` means only that the set is on (`dressing.js:146`). Sites build only within `SITE_NEAR_M` = 350 m (`dressing-core.js:9`) and at most one per tick (`dressing.js:164`). The tree site `natal/republica` is about 530-540 m from the `/play` Arco start. On a default Natal-night entry the line names the Praça and no tree is drawn. R7's "the tree stands within the same tick" is false.
* **Rationale & Recommendation:** Restate G5 and R7 as "the set is on" (the line points to a place, so it stays true). Or gate on `dressing.state.sites.includes('natal/republica')`, which changes the contract.

### M3. `postal` step 1 can miss the toast - Severity: Major
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** gate line 330; `check-hud.mjs:2600-2616`; edit point 3
* **Discrepancy Description:** `play3Open` waits for `walk.active`, `ready` and `lanes > 0`. The start grant fires on the first tick after the chunks load. The toast lasts 3.2 s (`ms: 3200`). The step asserts `hud.state.toast` "within 10 s of `ready`", so the toast may be gone. Only `natal-entry` step 6 has a recorder.
* **Rationale & Recommendation:** Install the `hud.state.toast` recorder in the edit point 3 init script and use it for every toast assertion.

### M4. `mochila-check.js` rules S1 to S8 leave choices open - Severity: Major
* **Reviewer Lens:** `implementation_readiness`, `codebase_details`, `design_critic` (nit)
* **Affected Scope:** spec lines 187-200, 321; `mochila-check.js:1-4`, `:22-28`; `mochila.test.mjs:495-509`
* **Discrepancy Description:** (a) The file header says "imports nothing"; S3 and S8 need `planeM` from `festas-core.js:46`. The spec does not say import or copy the constants. `dressing-check.js:7` imports it. (b) S2 says M3 and M4 read sight names as a Line, but `holders()` lists only `ui`, `items` and `badges`. No `holders` edit is listed. If added, an S2 fixture also raises M3 and the `only(rule, fixture)` test helper fails. If not added, M4 never checks sight names. (c) `ctx` gains `landmarks` and `lat0`. The spec does not say if a missing `ctx.landmarks` skips S1, S3, S8 or errors. The existing `CTX` in `mochila.test.mjs` lacks both, and the `festasDoc: null` case expects exactly one error.
* **Rationale & Recommendation:** Pin the planeM import and update the header. Say whether `holders` gains `sights[].name` and adjust the S2 test. State the missing-context rule and add `landmarks` and `lat0` to the test `CTX`.

### M5. The `--expect-play3` poll can settle before the dressing is built - Severity: Major - REOPENED (design_critic-1-12, implementation_readiness-1-16)
* **Reviewer Lens:** `codebase_details`, `implementation_readiness` (nit)
* **Affected Scope:** Gates item 4, P4-R3; `check-walk.mjs:582-593`
* **Discrepancy Description:** The poll waits for `play3.draw.calls > 0`, then three equal reads 1 s apart. Once `draw` includes `fx`, the start-grant burst (1 call, 1.4 s) satisfies the first wait. If the burst ends before the dressing's first build, `{0,0}` three times reads "settled" with nothing built. The claim that the three-poll rule waits it out holds only after the dressing has drawn. `check-walk.mjs` is outside the allowlist.
* **Rationale & Recommendation:** Add `check-walk.mjs` to the allowlist and wait on `play3.dressing.state.draw.calls > 0` or `sites.length > 0`. Or pin `dressing` separately in the expected line and say the printed-line equality check catches a false pass.

### M6. `mochilaDocLoad` early declaration has a wrong reason and a permanent-off failure - Severity: Major - REOPENED (codebase_details-1-10)
* **Reviewer Lens:** `design_critic`, `codebase_details` (nit), `implementation_readiness` (nit)
* **Affected Scope:** edit point 2 (line 174), line 177, P4-D1 (line 64); `main.js:153`, `:1638`, `:1645`, `:2620`
* **Discrepancy Description:** A `#walk` link runs through `applyHash()` at `main.js:2620`, after `:1645`, and `onEnter` runs only after an async chunk load. So the stated race cannot happen. A declaration does not assign anyway. If `mochilaDocLoad` were null at `onEnter`, `Promise.all([null, ...])` gives `r === null`, the part is not created and `play3WalkLoad` stays set, so there is no retry.
* **Rationale & Recommendation:** Fix the reason. Either make the load a memoised function called from both places, or say it cannot race. Add a gate step for a `#walk` boot link if the race is kept.

### M7. A failed cosmetic chunk disables the save-writing part - Severity: Major
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** line 177 (`Promise.all` with one `.catch`), P4-D1
* **Discrepancy Description:** `Promise.all([mochilaDocLoad, import('./play3-walk.js'), import('./play3-fx.js'), dressingLoad])` rejects if the 1.5 KB fx chunk fails (offline, stale cache, deploy skew). The `.catch` sets the part to null: no postcards, saves or toasts. `getFx` already tolerates a null `fxMod`. The part also waits for `dressingLoad` although `dressing` is passed as a getter.
* **Rationale & Recommendation:** Use `import('./play3-fx.js').catch(() => null)`. Do not await `dressingLoad`; the 20 s window covers a late dressing. Add a "fx chunk 404, postcard still saved" case. Also skip the fx fetch under reduced motion (nit N4).

### M8. The burst may be invisible at the 40 m trigger distance - Severity: Major
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** P4-D5 (line 68), fx contract (lines 156-165), gates lines 330 and 349
* **Discrepancy Description:** Points are 0.3 m with size attenuation, additive blending and default depth test. At 40 m on an 800 px viewport that is about 3 px. The sparkles rise a few metres above a town-centre place and buildings can occlude them. Day sky washes out gold. Only the Arco start grant (1 m) is screenshotted. Gates assert draw counts, not visibility. G1 and CUJs 2-3 present the burst as the prize.
* **Rationale & Recommendation:** Scale size by camera distance, spawn the burst nearer or in front of the camera, set `depthTest: false`, or enlarge the points. Add a screenshot read at 35 m by day.

### M9. The tick runs on clamped `dt` while windows run on wall time - Severity: Major
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** lines 87, 113, 128-130, 335, 337; P4-R6; `main.js:2247`
* **Discrepancy Description:** `main.js` clamps `dt` to 1/30 s. A "0.5 s" tick takes about 1.5 s of wall time at 10 fps and about 3 s at 5 fps. `ENTRY_WINDOW_MS`, `LINE_GAP_MS` and `nextAt` use `performance.now()`. Step 8's timeout `(k+2)*0.5+1` s and CUJ 5's "within 1 s" assume nominal cadence. Step 8 runs right after 3-5 km teleports, when streaming is slowest.
* **Rationale & Recommendation:** Drive the cadence from `nowMs()`, or state the clamped-time behaviour and widen the gate timeouts.

### M10. No rule when a sight fails the builder's re-read - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 216, 229, 247; gate lines 323, 337, 360; P4-R2
* **Discrepancy Description:** Quotes are "V (pending re-read)" and five OSM ids need a check. "A row that fails leaves the data" conflicts with hard-coded 6 sights, 36 postcards, `sights: 6`, `granted === 36`, the 36-place step and row counts 8/9/12/9/9. The line-216 list names four ids of five and omits `n1786148942`.
* **Rationale & Recommendation:** Say whether the builder stops and reports, or every count derives from the shipped file. List all five ids.

### M11. The write allowlist is incomplete or inexact - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** lines 272-292, 289, 323
* **Discrepancy Description:** Gate 2 sends LanguageTool exceptions to `data/lt-exceptions.json`, which is not listed. `docs/evidence/play-mobile-v3/sources.md` already has a `visitbraga-monumentos` row and the new sources add rows, but the update is not listed. Evidence rows use placeholders (`phase-4-walk-<pair or triple>-<ref|play3>.txt`, `shots/postal.*.png`); the exact names are knowable (8 walk files and 2 PNGs). `shots/` has no directory (check-hud writes to `/tmp/check-hud` by default). The `braga-074` entries in `src/EGM.md`, `feature_list.json` and `claude-progress.md` have no content spec.
* **Rationale & Recommendation:** List exact paths, add the missing files, create the `shots/` directory in the plan and say "follow the Phase 3 entry's shape".

### M12. The chunk byte accounting will not classify as written - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** Gates item 5 (lines 354-358); `mochila-rules.js`
* **Discrepancy Description:** C is "the file that starts `mochila-rules`" with a 1 101 B ceiling. After Phase 4 only `play3-walk.js` imports it, and only for `visit`. The bundler inlines it, so no such file exists and C is 0. The ceiling was measured for the whole file. The file list "request URLs the `play3-off` pass 1 page does not request" includes `data/mochila.json`, CSS and icon `.webp`, none of which are `gzip -9` chunks. "Phase 3 tree with the walk import stubbed" is unclear since Phase 3 has no walk import.
* **Rationale & Recommendation:** Say "C absent = 0 passes" and that the rules code counts inside B under the 2 000 B cap. Restrict the list to `.js` under `/static/`. Define A0 (unedited tree) and A1 (edited tree), with A1 minus A0 at most 400.

### M13. `createGameVfx` reuse is not discussed - Severity: Major
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** fx contract, P4-D15; `src/game-vfx.js`, `festas.js:66`
* **Discrepancy Description:** `createGameVfx` is already a pooled additive ring-buffer `Points` cloud (MAX 800, one draw call, glow texture, quadratic fade, `scale`). `festas.js` bursts 40 points of `0xf2c14e`, the colour and count of the new `sparkles`. `play3-fx.js` repeats it with a new pool, texture and shader. When `festas=1` a separate `festas-burst` draw exists, so "shared burst: 1 call" is not the only burst draw.
* **Rationale & Recommendation:** Add a "why not `createGameVfx`" row to P4-D15 (for example 256-point ceiling, kind table, age and life model, lazy mesh), or wrap it. Add one budget line on the festas burst draw.

## Nits

* **N1. D2 radius rationale (REOPENED, design_critic-1-2).** Reduced radii (20, 25, 20 m) do not remove overlap: 20+40 > 42, 25+40 > 39, 20+40 > 41, and Terceiros 40 m to Torre 40 m is 60 m. Say "reduces". One-per-tick handles it. (`design_critic`, `implementation_readiness`, `codebase_details`)
* **N2. Cite drift (REOPENED, implementation_readiness-1-10).** `play3Open` is `check-hud.mjs:2600` (`:2597` is a `PLAY3_CLOCK` row). `MOCHILA_SEED` is declared at `:1676` (`:1679` is its `places` row). Postais block is `mochila.js:210-235`. The "A-P5" pointer should be A-P10 and A-P14.
* **N3. Step 8 signatures.** `walk.teleport(P)` and `walk.free(P)` take `(x, z)`. `freeNear` returns `{x, z}` or null.
* **N4. OSM id claim (line 216).** `w160362963` and `w170679509` appear in `scripts/fetch-footprints.mjs` as excludes (so the church and Roman theatre are not collider buildings). The other three appear nowhere.
* **N5. Unreviewed text mark.** `loadFestasDoc` returns `mark`. `play3-walk` takes none, so unreviewed pt toast text shows unmarked while the sheet marks it. Add a one-line decision.
* **N6. Blocked storage.** Memory-only fallback means `held` is empty each load. Private-mode users get the Arco postcard and burst on every walk. P4-D16 does not say so.
* **N7. Event keys.** Line 209 "other keys null": `festasEmit` also fills `city` and `lang`.
* **N8. CUJ 7 ordering.** Rank orders only lines queued together. If lanes and dressing arrive before the chunk, the Natal line goes first. Soften.
* **N9. `play3StandAt` in the dense centre.** Sé 45 m and Misericórdia may leave no clear point; pin stand points or give a fallback.
* **N10. Frigideiras `osm` id.** `n1786148942` is the cafe POI in `pois.json`, not the ruins. Note it in the data.
* **N11. Phase 10 pointer.** Parent lines 770 and 855 add a `misericordia` dressing point with an OSM id for the same church. Link the two.
* **N12. Start-grant rule (lines 325, 339).** "Every `natal-entry` page with `mochila` and an empty save starts at the Arco" is false for step 6 (`natal-visit`, starts at the Avenida Central).
* **N13. Step 6 recorder.** "Every distinct text" is ambiguous. Write: append when the toast changes to a non-null value different from the last recorded.
* **N14. Step 7 count text.** `{held} из 36` is the Russian format; at `en` use `moCount(lang, held, 36)`.
* **N15. Gate 2 summary string.** Give the exact string (today `... ${doc.sources.length} sources`).
* **N16. `burst('hearts' | unknown)`.** Say it returns false and counts nothing.
* **N17. Postais edit.** For a sight, put `sourceLink` after the date line, only when held; `mochila.js:221` `if (!lm?.image) return;` would swallow it. The source test `mochila.test.mjs:579-584` forbids `localStorage`, `setItem` and `.update(` anywhere in `mochila.js`, comments included.
* **N18. `ui.js` row literal.** Write it in `[pt, en]` shape: `'Новая открытка: {name}': ['Postal novo: {name}', 'New postcard: {name}']`.
* **N19. S7 cap of 12.** The parent Limits row (`play-mobile-v3.md:1036`) does not carry it. Add a pointer or call it new. Say where each C-P line goes in the parent A-P list (near `:1247`) and Phase 3's table.
* **N20. `walk.state` cost.** It allocates and runs collider tests (`walk.js:986-999`); the tick reads it only until `laneAt` is set. Add a note so nobody "optimises" it.

## Verified by reviewers (no action)

Main.js, walk.js, walk-collide.js, festas, hud, mochila and check-hud line cites (other than N2); landmark count 30; 12 `ui` keys; `visit()` and `store.update` return values; all six "Nearest" distances (42, 60, 219, 39, 41, 108 m); `/play` start about 1 m from the Arco; budget poses about 81 m and 46 m from the landmark centres; all 36 places inside `terrain.json` bbox; no other `M` in `main.js`; Phase 3 and Phase 1 draw lines; byte figures; Natal 2026 calendar row; row counts 8/9/12/9/9; `MOCHILA_SEED` already holds `se-braga` and `arco-porta-nova`.

## Not verifiable here

`git ls-files`, `npm test`, `npm run verify`; OSM ids and visitbraga quotes (the spec marks the quotes pending re-read); built chunk sizes against the A, B, C and D limits.
