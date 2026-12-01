# Resolution: play-mobile-v3 Phase 4, EGM round 2

Target: `docs/specs/play-mobile-v3-phase-4.md`, Rev. 2 to **Rev. 3**. Findings: `docs/egm-review/play-mobile-v3-phase-4-round2.md` (0 Blockers, 13 Majors, 20 Nits; 5 REOPENED). Every finding was checked against the code on `main` `68977d3` in this worktree before the fix.

Totals: **33 entries: 33 FIXED, 0 CONTESTED.** Four carry a partial contest or a refinement (M8, M12, N16, N19). Four new findings, not in the report, are listed at the end and fixed.

## Scope cut

One cut, taken because the reviewers' own M13 shows the work already exists: **`src/play3-fx.js` is dropped**, with its pool of 256, its kind table (`sparkles`, `firework`), its `play3-fx.test.mjs` and its byte row D. The postcard burst reuses `createGameVfx` (`src/game-vfx.js`). The phase keeps its sights, `play3-walk.js` and the Natal line. Two things narrowed besides:

- The Natal line claim is cut to "the set is on" (M2).
- Byte accounting falls from four sums (A to D) to two (B and R); `mochila-rules` has no file of its own (M12).

The parent still says `play3-fx.js` in D35 and its byte and Limits rows. The spec's pointer C-P3 lists each parent line to narrow; the parent is not edited here (the pointers land when the spec is accepted).

## Majors

| Id | Result | Answer and evidence |
|---|---|---|
| M1 (REOPENED) | FIXED | Verified at `hud-core.js:34`: `if (priority > cur.priority)`. Equal priorities queue (cap 3, `:38-47`); `tick` shows the highest priority then the oldest (`:54-65`). The three false statements are corrected in the Prerequisites row, P4-D4 and C-P10. The own queue is kept and re-justified: (a) the HUD shows equal priorities in arrival order, so lines handed over together cannot be ranked; (b) the HUD has no hold for an open sheet; (c) one line per 3 400 ms keeps the rank in the module's hands. The spec says it is not a guard against a replace and names the cheaper option (drop the queue) with its price. The real effect the reviewers found is real: `walk.js:707-712` says the first-walk hint with the default priority 0 and sets `hintSeen`, so a priority-1 postcard line replaces it for good. **Decision (P4-D18):** the postcard, Natal and visit lines wait until the hint's 8 s are over; the save and the burst do not wait. `main.js` sets `walkEntry.hintUntil` in `onEnter` (it runs before the hint, `walk.js:705-711`, so `hintSeen` is still false). Cost: on the first walk of a device the toast comes up to 8 s after the sparkles. The gate checks the order (`postal` step 1, page A, `hint: 'fresh'`); other pages seed `hintSeen`. R9 and C-P10 rewritten. |
| M2 | FIXED (claim dropped) | Verified: `dressing.js:146` puts the set in `sets` on the date alone; sites build within `SITE_NEAR_M` 350 m (`dressing-core.js:9`), one per tick (`:164`); the tree site is about 530 m from the start. G5, P4-D7, R7, CUJ 7 and C-P2 now say "the set is on". The line names the Praça and sends the walker there. Gating on `state.sites` was the other option; it would silence the line exactly where it is useful (the walker is far from the tree), so it was not taken. |
| M3 | FIXED | A toast recorder in the `play3Open` init script (edit point 3): 50 ms interval, appends on every change to a non-null value. Every toast assertion of `postal` and `natal-entry` reads it (`play3Recorded`). The 50 ms step (not 100) is because two lines are 200 ms apart. Step 6 of `natal-entry` uses the same recorder instead of its own. |
| M4 | FIXED | (a) The header becomes "imports `planeM` from `festas-core.js` and nothing else", as `dressing-check.js:7` does. (b) **`holders` is not edited**: S2 checks the Line shape of `sights[i].name` itself, so a bad name raises one `S2` and no `M3`, and `only('S2', …)` holds; a name has no placeholder, so M4 has nothing to compare. (c) A missing or non-array `ctx.landmarks`, or a non-finite `ctx.lat0`, is one error `S1: the check context lacks landmarks or lat0` (fails closed; S3 and S8 skip). `mochila.test.mjs` `CTX` gains both; the `festasDoc: null` case still gives exactly one error; a new case covers the context error. |
| M5 (REOPENED) | FIXED | Verified at `check-walk.mjs:582-593`: the first wait reads `play3.draw.calls > 0`, which the start-grant burst now satisfies before the dressing is built. `check-walk.mjs` joins the allowlist and the first wait reads `play3.dressing.state.draw.calls > 0` (fault text updated); the three-equal-reads loop stays on `play3.draw`, so a live burst keeps it waiting. The spec states why (old meaning kept). |
| M6 (REOPENED) | FIXED | Reviewer is right: `applyHash()` (`main.js:2620`) runs after the `MOCHILA` block (`:1645`), and `onEnter` runs after an async chunk load, so the race named in Rev. 2 cannot happen. The reason is replaced: one declaration beside `festasDocLoad`, because two places use it. A guard stays: `MOCHILA && mochilaDocLoad`, so a null never reaches `Promise.all` and never leaves `play3WalkLoad` set with the part dead. |
| M7 | FIXED | `import('./game-vfx.js').catch(() => null)` (null under reduced motion too, N4 of the report's text): a failed chunk leaves `vfxMod` null, `burstAt` returns false, and the postcard is saved and said. `dressingLoad` is not awaited (`dressing` is a getter; the 20 s window covers a late dressing). Unit case: `burst` returns false, the grant still saves, speaks and emits. A failed doc or a failed `play3-walk` chunk still turns the part off until reload (stated; same as the dressing). |
| M8 | FIXED, partial contest | Verified by arithmetic: a 0.9 m point (`game-vfx.js:41`, size × `scale`) at 40 m is about 9 px on an 800 px buffer (size × height / 2 ÷ distance); the festas pickup works because the walker stands on the token. **Fix:** the burst spawns in front of the walker (2 m along `(sin yaw, -cos yaw)`, 1.4 m up), about 6.6 m from the third-person camera (`walk.js:37`, `BACK` 4.6 m) and about 55 px per point. The distance to the place no longer matters. Gates: `postal` step 1 asserts that the centroid of the first burst, projected through `__braga.camera`, is in view and within 12 m of the camera; new step 9 teleports to 35 m from the first non-religious landmark with nothing within 120 m, by day, and screenshots the live burst (`postal.burst.phone-p.en.png`, read before the report). **Contested:** `depthTest: false` is not taken. `game-vfx.js` is shared with the game and festas and is not edited, and sparkles through a wall would be wrong. New risk P4-R11: points that fly toward the camera. |
| M9 | FIXED | Verified: `main.js` clamps `dt` to 1/30. The tick now runs on `nowMs()` (`TICK_MS` 500, `update()` takes no `dt`); every window of the module is wall time. Gate rule "Time": every timeout is wall time with at least 4 s margin; step 8 is `(k + 2) * 0.5 + 5` s; CUJ 5 says "on the next frame"; step 6 allows 3 s. `Date` is frozen by `setFixedTime`, so the gate uses `performance.now()` only (said in edit point 3). Unit case: at 200 ms frames the tick fires every third frame. |
| M10 | FIXED | New P4-D19: a failed row leaves the file and the sights table and nothing else changes (no radius depends on another sight); N is `doc.sights.length`; every count in tests, gates and evidence derives from it (`30 + N`, `granted === 30 + N`, row counts `ceil(n / columns)`); `check-play3` prints `, ${N} sights`. S7 caps at 12, no floor. The OSM paragraph lists all six ids and says where each stands (three in no repo file, two only as `fetch-footprints.mjs` excludes, one the POI node). |
| M11 | FIXED | Allowlist rebuilt: `data/lt-exceptions.json` (only if `check:pt` flags), `scripts/check-walk.mjs`, `docs/evidence/play-mobile-v3/sources.md` (a `visitbraga-crivos` row; the monumentos row gains the re-read date), exact evidence names (`phase-4.json`, three PNGs, eight `phase-4-walk-<name>.txt` in the names of Phases 1 and 3), and "in the shape of the `braga-073` entries" for `EGM.md`, `feature_list.json`, `claude-progress.md`. `shots/` already exists (verified). `play3-fx.js` and its test leave the table. |
| M12 | FIXED, refined | Rule rewritten on the measured request list: `.js` under `/static/` that the `postal` page requests and the `play3-off` pass 1 page does not (data, CSS, `.webp` are out). Two sums: B (`play3-walk*`) and R (the rest). `mochila-rules` is inlined into B (only `play3-walk.js` imports it), so C is 0 and its 1 101 B ceiling is dropped. R0 is built from a clean checkout of `68977d3` in a temporary worktree in the same session; R1 − R0 at most 400. **Refined:** the reviewer asked for A0 and A1; the spec keeps both under the names R0 and R1, and says the layout is measured and not assumed (the bundler may or may not make a shared store chunk). No build was run here (see Uncertainties). `game-vfx` counts nowhere: festas imports it and the `play3-off` page loads festas. |
| M13 | FIXED (reuse) | Checked `game-vfx.js`: pooled ring of 800, one additive `Points`, glow map, quadratic fade, hidden while idle (`points.visible = false`, `update` returns when idle), `scale` for metres; `festas.js:203` bursts 40 points of `0xf2c14e`, the old `sparkles` count and colour. Fit: `burst(x, y, z, { count, color })` is all the walk needs. Not provided and not needed now: a `lite` rule (one line in `main.js`: 20 or 40), a reduced-motion rule (the caller gates it, as festas does), `dispose` (festas has none either), a state object (the walk counts `bursts`; the gate reads `points.visible`). New P4-D17 states the loss (ring 800 not 256; hearts need a sprite; fireworks need speeds it does not expose, fixed horizontal `sp * 7`) and leaves those to Phases 7 and 8. The budget line: the festas burst keeps its own call, counted in `festas.state.draw`; `play3.draw` carries `play3-burst` only. Dropped: `play3-fx.js`, its test, byte row D, `getFx`, `fxMod`, `debug.play3.fx`. `debug.play3` gains `burst` (the `Points`) and `draw` adds its visible flag. |

## Nits

| Id | Result | Answer |
|---|---|---|
| N1 | FIXED | P4-D2 says "reduces", with the three sums (20 + 40 > 42, 25 + 40 > 39, 20 + 40 > 41); one grant per tick handles the rest. |
| N2 | FIXED | `play3Open` `:2600`, `MOCHILA_SEED` declared at `:1676` (all cites in the spec, the edit-point table and the Prerequisites), Postais `:210-235`, "A-P5" replaced by A-P10 and A-P14. |
| N3 | FIXED | Step 8 uses `walk.teleport(P.x, P.z)`; the Prerequisites row says `freeNear` returns `{ x, z }` or `null` and the three calls take numbers. |
| N4 | FIXED | The OSM paragraph: `w160362963` and `w170679509` appear in `scripts/fetch-footprints.mjs` as excludes (checked by grep); three ids appear nowhere. |
| N5 | FIXED (accepted) | P4-D14: the module takes no `mark`; in production an unreviewed doc gives no walk part at all, so unmarked text shows only under `unreviewed=1` or on a dev host. |
| N6 | FIXED (accepted) | P4-D16: blocked storage falls back to memory, so a private-mode player gets the Arco postcard and burst each walk. |
| N7 | FIXED | Events line: `route`, `attempt`, `type` null; `city` and `lang` filled by `festasEmit`. |
| N8 | FIXED | CUJ 7: "after the Arco line when both wait together; when the dressing is ready before the chunk, the Natal line goes first". |
| N9 | FIXED | `play3StandAt` tries `d`, `d + 5`, `d + 10`, bearings first at each; a point beyond `r + 20` is a fault naming place, distances and bearings. |
| N10 | FIXED | The OSM paragraph and the table state that `n1786148942` is the cafe node, not the ruins; the data row carries no extra field. |
| N11 | FIXED | The OSM paragraph links the Phase 10 `misericordia` dressing point (parent `:770`, `:855`) to the sight: same id, same church; Phase 10 reuses the sight's id and OSM way. |
| N12 | FIXED | The start-grant rule excepts `natal-entry` step 6 (calendar start at the Avenida Central). |
| N13 | FIXED | The recorder rule is "append on every change to a non-null value" (null to text, or text to another text). |
| N14 | FIXED | Step 7 uses `moCount(lang, held, 30 + N)`; the `{held} из {total}` form is named as the `ru` text only. |
| N15 | FIXED | Gate 2 gives the string: the existing summary plus `` `, ${doc.sights.length} sights` ``. |
| N16 | FIXED (moot) | There is no `burst(kind, …)` any more. `burst` is `(x, y, z) => boolean`; false means "no burst made" and counts nothing. |
| N17 | FIXED | The Postais edit puts `sourceLink` before the `if (!lm?.image) return;` for a non-landmark, after the date and the held check; the spec cites the `:579-584` source test and forbids `.update(` in `mochila.js`, comments included. |
| N18 | FIXED | The `ui.js` row is written out in `[pt, en]` shape beside `src/locales/ui.js:17-18`. |
| N19 | FIXED (part) | S7's cap is called new and C-P4 adds it to the parent Limits row (`:1036`). The pointer header says where the C-P lines go (after the A-P lines at `play-mobile-v3.md:1236-1253`) and C-P6 also goes to Phase 3. Phase 3's table is not rewritten here. |
| N20 | FIXED | P4-D7 notes that `walk.state` allocates and runs collider tests (`walk.js:986-999`), is read only until `laneAt` is set, and must not move into the frame. |

## New findings (found while fixing; not in the report)

| # | Finding | Fix |
|---|---|---|
| R2-1 | The Postais source-test reading in N17 also covers comments of `mochila.js`; Rev. 3's edit text used none. | Stated in the Postais section. |
| R2-2 | The gate's first-walk hint adds 8 s to every fresh page; Rev. 2 timeouts (10 s, 25 s, 5 s, 3 s) would fail on page A. | All pages but `postal` page A seed `braga-hud-v1` with `hintSeen: true`; timeouts widened; page A asserts the hint order. |
| R2-3 | `ENTRY_WINDOW_MS`, `LINE_GAP_MS` and `nextAt` were wall time while the tick was frame time: two clocks in one module. | One clock: `nowMs()` (M9). |
| R2-4 | Game-vfx points can fly toward the third-person camera. | Risk P4-R11 and the step 9 screenshot; `BURST_AHEAD_M` is one constant. |

## Decisions taken without the owner, and decisions for the owner

Taken (defaults, in the spec): reuse `createGameVfx` and drop `play3-fx.js`; burst in front of the walker; hold lines until the first-walk hint is over; drop the Natal tree claim; wall-time tick; derive every count from the shipped sights.

For the owner:

1. **P4-D18**, the hint hold. On the first walk of a device the sparkles come at once and the postcard toast up to 8 s later. The alternative (the toast replaces the controls hint for good) was rejected.
2. **P4-D16** (unchanged): the first walk grants the Arco postcard.
3. **P4-D4**: the own line queue stays. If the owner prefers the plain HUD queue, the module loses `lines`, `flush` and `nextAt` and the sheet-open hold.
4. **P4-D17** touches the parent: D35, the byte rows and the "256 points" row narrow to the reuse when the pointers land.

## Unresolved

- No build was run: the chunk layout (does the bundler make a shared store chunk, is `mochila-rules` inlined, is `game-vfx` a shared chunk) is argued from the import graph, and the spec's rule is written to hold for either layout.
- The burst's look is argued from `game-vfx.js` numbers (point size in pixels, speeds, fade), not seen. Step 9 and the P4-R11 note are the proof, at build time.
- The six visitbraga quotes and six OSM ids are still summariser and Nominatim data; the builder's re-read is a gate (P4-D19 says what a failure does).
- Far-place teleport (4 to 5 km) is still argued from code (P4-R12).
