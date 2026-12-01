# Goldfish Review Report

**Target:** `/Users/timur_isachenko/Dev/braga-3d-wt-play3/docs/specs/play-mobile-v3-phase-4.md` (full file)
**Round:** 1. **Mode:** REVIEW. **Clean:** no (3 Blockers, 11 Majors).

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `design_critic` (feature-spec-standard) | completed |
| `implementation_readiness` (implementation-readiness-standard) | completed |
| `codebase_details` (no standard) | completed |

Coverage notes. `design_critic` did not read the parent spec, Phase 2 and 3 specs, `data/*.json`, `check-*.mjs` or `perf/budgets.json`. `implementation_readiness` did not read the parent or Phase 2 and 3 specs. It only grepped `check-hud.mjs`, `budgets.json`, `landmarks.json` and `dressing.json`. `codebase_details` ran no code or gate.

Severity differs between reviewers on some merged findings. The report keeps the highest. Each entry lists every source id.

## Prioritized Findings (Blockers -> Major -> Nits)

### The `M` constant does not exist in `main.js` - Severity: Blocker
* **IDs:** `codebase_details-1-1` (Blocker), `implementation_readiness-1-3` (Major), `design_critic-1-5` (Major)
* **Affected Scope:** lines 95, 148 (also 90-91)
* **Discrepancy Description:** The spec says `M` is the units-per-metre constant of `main.js` (`1 / METRES_PER_UNIT`, import at `main.js:8`). `main.js:8` imports only `METRES_PER_UNIT`. `const M = 1 / METRES_PER_UNIT` lives in `festas.js:22`, `beam.js:7` and `walk.js`. `getFx` (`unitsPerM: M`) and `createPlay3Walk({ M })` would throw a ReferenceError, or pass `undefined` and give NaN positions so no grant ever fires.
* **Rationale & Recommendation:** The spec presents this as current state. Add an explicit wiring line `const M = 1 / METRES_PER_UNIT` in `main.js`. Add that edit to the edit list.

### Identifier `t` is used for two things in `update` - Severity: Blocker
* **IDs:** `implementation_readiness-1-2` (Blocker), `design_critic-1-1` (Major)
* **Affected Scope:** lines 91, 97, 104-118 (accumulator at 107, call at 115)
* **Discrepancy Description:** The contract passes `i18n.t` as `t`. The pseudocode uses `t` as the tick accumulator (`t += dt; t -= TICK_S`). Line 115 then calls `t('Новая открытка: {name}')` on a number.
* **Rationale & Recommendation:** Code copied as written breaks. Rename the accumulator (`acc`). Rename `entryT` and `entrySaid` consistently.

### Gate step 9 and CUJ 6 contradict P4-D7 on the `dress` flag - Severity: Blocker
* **IDs:** `implementation_readiness-1-1`
* **Affected Scope:** lines 63, 79, 284, 293
* **Discrepancy Description:** The `postal` state URL is `play3=mochila` only. Step 9 and CUJ 6 expect the Natal line on entry in that state. P4-D7 says no `dress` means no dressing, so no Natal line. It is also unconfirmed that `postal-visit` (2026-11-30) has `natal` in `dressing.state.sets`.
* **Rationale & Recommendation:** State which flags step 9 runs with (probably `play3=dress,mochila`). State that the date puts `natal` in the sets.

### CUJ 6 and step 9 do not match the real Natal visit start - Severity: Major
* **IDs:** `codebase_details-1-3`
* **Affected Scope:** lines 79, 293 (and edit point 2)
* **Discrepancy Description:** The `braga-e-natal` "Go there" visit (`data/calendar.json:332-340`) places the walker at landmark `avenida-central`, `visit.at` 2026-12-01T18:30, night. The walker already stands in an unheld radius on entry. `visit_line` is said in the first ticks, with the Natal line. Step 9 expects Natal first, then `visit_line` at the Sé, and "no second visit line" afterwards. `visitSaid` is already true, so the step cannot tell the two apart. "The walker passes the Sé" is not how the visit starts. The scene date is 20261201 and the wall clock is 30 Nov. `play3Open` (`check-hud.mjs:2600-2616`) waits for `walk.active` on a `#walk` URL and does not fit the map-mode page in step 9. The Files table lists no new opener.
* **Rationale & Recommendation:** Rewrite CUJ 6 and step 9 around the real start. State what happens when the Natal line and `visit_line` land in the same tick. Add the new opener to the Files table.

### Step 8 "reach all 36" has no sound method - Severity: Major
* **IDs:** `design_critic-1-3`, `implementation_readiness-1-8`, `codebase_details-1-4`
* **Affected Scope:** lines 284-292
* **Discrepancy Description:** (a) A point within `r-2` of X can be nearer to a neighbour Y. Landmarks may be only 35 m apart with r=40. Under P4-D3 (one grant per tick, nearest first), the tick grants Y and X waits. "Wait one tick" gives false failures. (b) The spiral "2 m steps over `walk.free`" has no radius bound or stop rule. (c) `walk.teleport` and `walk.free` test only `collider.blocked` (`walk.js:1020, 1089`). Bom Jesus (about 4.5 km east), Sameiro, Tibães (about 5 km west), `estadio-braga` and `uminho-gualtar` lie far outside the central walk area. The street layer, lanes and colliders may not exist there. The parent says out-of-area sites are not in v3 (`play-mobile-v3.md:775`). The spec does not say how the walker reaches those postcards.
* **Rationale & Recommendation:** Poll `places[id]` until stable for N ticks, or with a timeout of at least 2 ticks per overlapping neighbour. Accept that a neighbour's grant is fine as long as every place is eventually granted. Bound the spiral. Verify that teleport and free work at 4 km, or limit step 8 and G1/G3 to reachable places.

### Step 1 probe at 35 m from the Sé can land on the Misericórdia - Severity: Major
* **IDs:** `design_critic-1-2`
* **Affected Scope:** lines 194, 284-285
* **Discrepancy Description:** The Misericórdia is 42 m from the Sé with r=20. The bearing helper needs only a free point. A point 35 m from the Sé toward the Misericórdia is about 7 m from the church. `nearestPlace` grants `misericordia` first and the toast names the wrong place. Step 1's assertions become bearing-dependent.
* **Rationale & Recommendation:** Require "farther than r from every other place" in the helper, and outside every other radius for the 45 m no-grant check. Or fix the bearing away from the church.

### Natal-entry window can be missed and does not match "10 s from walk entry" - Severity: Major
* **IDs:** `design_critic-1-4`
* **Affected Scope:** lines 63, 109, 123, Risk P4-R7
* **Discrepancy Description:** `entryT` starts at the first `update` after `play3Walk` exists, not at walk entry. It advances only on the 0.5 s tick. Creation waits on `Promise.all` of the mochila doc, two chunks and the dressing. If `dressing.state.sets` is still `[]` after 10 s, the line is silently never said. No gate covers the slow-chunk path.
* **Rationale & Recommendation:** State the real semantics (window starts at `play3Walk` creation). Widen the window or add a "sets settled" signal. Add fake-clock unit cases with `sets` arriving at 9.5 s and 10.5 s.

### `doc.sources[source].url` is wrong - Severity: Major
* **IDs:** `implementation_readiness-1-4`
* **Affected Scope:** line 176
* **Discrepancy Description:** `doc.sources` is an array (`data/mochila.json:5`). Existing code uses `sourceLink` (`mochila.js:76`) with `sources?.find((x) => x.id === id)?.url`, plus `secure()` and `host()`. The spec does not say how the Postais code reaches `doc`.
* **Rationale & Recommendation:** Say "call `sourceLink(d, doc.sources, sight.source)`". State how `doc.sights` reaches the section code.

### `main.js` wiring is under-specified - Severity: Major
* **IDs:** `implementation_readiness-1-5`, `codebase_details-1-2`
* **Affected Scope:** lines 90-91, 147-150
* **Discrepancy Description:** `mochilaDocLoad` is described as a new name for the `loadFestasDoc(...)` promise, but `festasDocLoad` already exists at `main.js:153`. The call args are elided (`{ ... }`). `wallNow` is not a `main.js` symbol: `main.js:173` defines `festasNow` (the parent names `wallNow` as a helper that does not exist). The "unreviewed" gate is never shown, and no field of the load result signals it. The `dressingLoad ?? null` entry in `Promise.all` reads before assignment unless the two `onEnter` lines are ordered. `landmarks` is cited at `main.js:202` but is destructured at `:205`. Landmark names use `name_pt` and `name_ru`, with `en` falling back to `name_pt`. Line 68 says only "localized landmark `name`".
* **Rationale & Recommendation:** List every `createPlay3Walk` argument (`walk`, `hud`, `project`, `heightAt`, `ui`, `t`, `lang`, `M`, `sceneClock`, `wallNow: festasNow`, `isVisit`, and so on). State which variable to rename or replace. Show the unreviewed check. Give the name expression per language.

### `play3-fx.js` effect cannot be built without open design choices - Severity: Major
* **IDs:** `implementation_readiness-1-6`
* **Affected Scope:** lines 131-141
* **Discrepancy Description:** "Speed, up (m/s)" values (`3, 1.5`; `9, 0`) are ambiguous. Per-point colour needs `vertexColors`, not stated. `PointsMaterial` has no per-point alpha, so fade means dimming additive colour, which is left open. "Hides a point at its life" is undefined. `high` for `setDrawRange` is undefined. The `CanvasTexture` gradient stops and the attribute names are missing.
* **Rationale & Recommendation:** Add one explicit update loop in pseudocode. Define each of these choices.

### `L` and landmark name expression undefined at build time - Severity: Major
* **IDs:** `implementation_readiness-1-7`
* **Affected Scope:** lines 95-97
* **Discrepancy Description:** `places` calls `L(sight.name)` at build time, but `L` is defined after `places` is built. The name expression for `en` is not given.
* **Rationale & Recommendation:** Define `L` before the build. Give the `en` expression.

### Clock keys do not map to gate steps - Severity: Major
* **IDs:** `implementation_readiness-1-9`
* **Affected Scope:** lines 269, 295-300
* **Discrepancy Description:** `PLAY3_CLOCK` has keys `natal-entry-1`, `natal-entry-4`, `postal`, `postal-visit`. The gate steps are numbered 1 to 6. `natal-entry-4` serves step 5 (13 May). Step 4 (`play3=mochila` alone) names no clock.
* **Rationale & Recommendation:** Give a key-to-step map. Say how `runPlay3` chooses a clock per step.

### Nits

* **`codebase_details-1-5`, `design_critic-1-6`, `implementation_readiness-1-11`** (lines 13-18): stale line cites. Places list is at `mochila-core.js:99-100` (not 84-85), the `places-all` badge at `:136`, and the range `119-141` ends at 142. Cite symbols, or confirm the commit.
* **`codebase_details-1-6`** (line 148): `landmarks` destructure is at `main.js:205`, not 202.
* **`codebase_details-1-7`** (line 58): "the Misericórdia circle then holds the Sé centre" is false. Centres are 42 m apart. The circles overlap only.
* **`codebase_details-1-8`** (line 159): reuse `loadLandmarks()` (`check-play3.mjs:63`) and its ctx with `category`. `checkMochila` is at `:121-128`.
* **`codebase_details-1-9`** (line 148, C-P lines 346-354): `unitsPerM` and a `burst` boolean return differ from the parent signature (`play-mobile-v3.md:612`). Add them to the C-P pointers.
* **`codebase_details-1-10`** (line 147): `mochilaDocLoad` is declared at `main.js:1645`, after the walk `onEnter` closure (`:1575`). State the assumption or declare `let` earlier.
* **`codebase_details-1-11`** (line 120): the 3-line `say` queue is new behaviour. `hud.js:212` has its own queue and `festas.js` uses a single `pending` line.
* **`codebase_details-1-12`** (lines 194-199): five OSM ids (`w160362963`, `w131237824`, `w108323630`, `w170679509`, `n7856839385`) are not in the repo and rest on Nominatim. Distances recomputed from repo coordinates hold. S8 passes.
* **`design_critic-1-7`** (line 60): the 3-line queue is shared by postcard, Natal and visit lines. A postcard toast can be dropped. Reserve slots or drop the oldest non-postcard line first.
* **`design_critic-1-8`** (line 100, P4-R4): `held` is never re-read. `store.update` rewrites the save on a no-op `false` (`mochila-store.js:34-37`). One extra write per place at most.
* **`design_critic-1-9`** (lines 66-67, D13): an orphan id in `places` still counts in `passeante`. The Postais count and the badge can disagree. Add a sentence or a test.
* **`design_critic-1-10`** (line 57, 194-199): the reduced radii cover three sights. Terceiros, São Lázaro and Casa dos Crivos at r=40 are not shown to be at least 40 m from any landmark. S8 enforces only 35 m. State minimum distances or tighten S8.
* **`design_critic-1-11`** (lines 186-199, P4-R2): quotes marked V came through a page summariser. Label "V (pending re-read)".
* **`design_critic-1-12`** (line 306): budget probes at `praca-republica` and `avenida-central` depend on waiting out the 1.4 s burst. Consider seeding both places as held.
* **`design_critic-1-13`** (Alternatives): add one line each on why sights are not in `landmarks.json` and why the check is not in `festas.js`.
* **`implementation_readiness-1-10`** (lines 24, 269-271): `check-hud.mjs` cites disagree (`:2594-2679`, `:2688-2715` vs `:2593`, `:2675`, `:2688`).
* **`implementation_readiness-1-12`** (line 122): say whether `walk.position` is read after a teleport in the same frame.
* **`implementation_readiness-1-13`** (lines 106, 109): say whether a queue flush may replace a toast still on screen (`hud.say` priority 1 overwrites).
* **`implementation_readiness-1-14`** (line 113): `ok !== true` also covers `store.update` throwing. Say whether the call is in try/catch.
* **`implementation_readiness-1-15`** (line 289): the 25 m no-toast check must also place the walker outside every other radius.
* **`implementation_readiness-1-16`** (line 306): state the expected `draw` difference for `p-natal` poses against the reference run.
* **`implementation_readiness-1-17`** (line 311): say how to find the shared chunk file name to hash for sums A and C.

## Counts

Distinct findings after merge: 3 Blockers, 11 Majors, 24 Nits.
