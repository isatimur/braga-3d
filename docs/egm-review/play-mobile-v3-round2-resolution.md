# Resolution: play-mobile-v3, round 2

**Target:** `docs/specs/play-mobile-v3.md`, Rev. 2 → Rev. 3.
**Report:** `docs/egm-review/play-mobile-v3-round2.md` (1 Blocker, 24 Majors, 25 Nits; 9 REOPENED).
**Rule used:** each finding was checked against the code on `spec/play-v3` (= main `86efe4d`), then fixed in the spec or contested with code evidence. The owner said "don't ask": every default is taken and written down.

## Phase 0–1 audit checklist

Phases 0–1 are built on `feat/play3-dress` from Rev. 2. Run these checks against that build. Each check names the file, the contract and how to test it. A failing check is a fix to make in that branch, with the Rev. 3 section in brackets.

**Phase 0**

1. `scripts/frame-budget.mjs` exports a pure `probeFor(probe, { date, time, site } = {}, sites = {}) -> { probe, fault }`; `check-walk.mjs` exports nothing new, and no test imports `check-walk.mjs` (`grep -n "check-walk" scripts/*.test.mjs` is empty). [Budgets › Probe options]
2. `node --test scripts/frame-budget.test.mjs` covers: no option gives a deep-equal copy; `time: 'night'` replaces `time=day` in the hash; `time: 'dusk'` is a fault; a known site sets `start`; `site: 'nowhere'` is a fault; `date` replaces `probe.date`, a bad date is a fault; the input probe is not changed. [Phase 0]
3. Refusals exit 2. Without `PLAYWRIGHT_CORE`, `node scripts/check-walk.mjs --record --date 2026-12-10T18:30+00:00` and `… --budget only --time dusk` exit 2 (not 77): these checks sit beside the `--record`/`--query` refusal, before the `PLAYWRIGHT_CORE` check. `… --budget only --site nowhere` exits 2 before any probe starts (the site list needs `perf/budgets.json`, so this check may run after the core check). [Phase 0; Probe options]
4. `--site` order in `probeRun`: `waitWalk`, then the festas token wait, then `walk.teleport(pose)` (a `false` return is a fault "pose <id> is blocked"), then `walk.turn(pose.yaw, 0)`, then the start check against the pose (2 m, 0.02 rad); the sampled view turns to `pose.yaw`. [Probe options]
5. No baseline machinery: no `baseline.json`, no `--runs`, `--json`, `--against` or `--cap`; `judge()` and `computeLimits()` are unchanged (`git diff main -- scripts/frame-budget.mjs` touches only `probeFor` and its helpers). [Gates]
6. `git diff main -- perf/budgets.json` adds only `walk.sites` (three poses `{ x, z, yaw }`); no limit changes. [Probe options]
7. The three poses follow the pose rule (P, bearing B, first `walk.free` point at least extent + 1 m from every solid prop, yaw toward T); the Phase 0 evidence records P, B, T and the result for each; rule 13 of `dressingErrors` passes on them. [Probe options; Part `dress` rule 13]
8. `scripts/check-play3.mjs` resolves the city through `scripts/city-lib.mjs`; `node scripts/check-play3.mjs --city guimaraes` prints "play3: no data" and exits 0. The Phase 0 version has the file loop only; the warn rule arrives in Phase 1. The verify step has `needs: []`. [Phase 0; D19]
9. `feature_list.json` `braga-067` cites "rev. 3". [Phase 0]
10. Evidence: `docs/evidence/play-mobile-v3/phase-0-walk-*.txt` holds three reference runs (no play3, no `--query`): the Natal pair `2026-12-10T18:30+00:00` night and the triples `praca-republica` and `avenida-central` at the same date and `--time night`, each with a summary line for desktop and phone. A run over a limit appears as a finding in `phase-0.json`. `sources.md` shows whether the bolo-rei sentence ("12 de dezembro, na Praça Municipal") was found on natal.braga.pt. [Phase 0; Sources]

**Phase 1: pure core and data**

11. `src/dressing-core.js` exports `addDays`, `setsAt`, `dayOn(day, entry, ymd, stamp)`, `whenOn`, `lightsOn(lights, entry, ymd, hour)`, `onProps`, `propAt`, `sitesNear`, `dressingErrors`. It imports `listAt`, `stampAt`, `stampNum`, `dateNum` from `calendar-core.js` and `SACRED_M`, `planeM` from `festas-core.js`. No integer date arithmetic outside `addDays`: `grep -nE "ymd ?[-+] ?[0-9]" src/dressing-core.js` finds nothing. [Pure core]
12. `addDays` uses `Date.UTC(y, m − 1, d + n)` and passes the six unit cases: 20261201 −1 → 20261130; 20270101 −1 → 20261231; 20261231 +1 → 20270101; 20240301 −1 → 20240229; 20230301 −1 → 20230228; 20270110 −4 → 20270106. [Pure core]
13. `peak` is an instant test on the real scene stamp `stampAt(sceneYmd, hour)` against `[stampNum(peak.from), stampNum(peak.to))`, never shifted by the wrap. Unit cases with the São João 2026 entry and `{ day: "peak", from: "21:00", to: "02:00" }`: 23 June 21:00 on; 24 June 01:00 on; 24 June 21:00 off; 22 June 23:00 off; 23 June 11:00 off. `peak` with `peak: null` is false. [Field rules › `when`]
14. `whenOn` tests every day form except `peak` on `addDays(ymd, −1)` in the wrapped hours; the 1st-of-month case (`{ day: "2026-11-30" }`, `year` 2026, 21:00–02:00, at 20261201 01:00) is on; `to: "00:00"` has no wrapped part. [Field rules; Phase 1 tests]
15. `lightsOn` with the Natal 2026 entry, 17:30–08:00: 20261210 at 13 off, 19 on, 23.5 on, 8.5 off; 20261201 at 2 off; 20261202 at 2 on. [D26]
16. `onProps` cases: avenida on 20270106 all props, on 20270107 none; municipal on 20261212 one, on 20261210 none. `dressing.js` passes `sitesNear` only sites with at least one on prop, drops a shown site that has none, and rebuilds a shown site when its on-prop index set changes. [Pure core; Browser part]
17. No empty merge: `dressing.js` never calls `build()` on a Kit with no parts; a site with no bulb among its on props has no lights mesh. [Browser part]
18. `dressingErrors` has a failing fixture for each rule 1–15; the real `data/dressing.json` gives `[]`; rule 9: `natal/vinha` passes only through `near_ok`, `natal/avenida` moved to the landmark point fails; rule 12: `natal/souto` moved 10 m north fails. [Phase 1 tests]
19. `data/dressing.json`: five sites as in the Set `natal` table; avenida props `{ "day": { "from": "start", "to": "2027-01-06" } }` with `year` 2026; municipal `{ "day": "2026-12-12" }` with `year` 2026; the rink `solid_wd: [12, 20]` (no `solid_r`); each garland `on_way` `w22745037` for `dz` < 0 and `w654254882` for `dz` ≥ 0; no `word`. [Seasonal dressing]

**Phase 1: browser part and walk**

20. `src/dressing-kit.js`: bulbs are `OctahedronGeometry(r, 0)` with `emit: 1` (8 triangles), not `ico`; every body builder has a 0.6 m skirt below `y = 0`; `lite` draws at most half the bulbs. A node test builds each Phase 1 kind (desktop and `lite`) and asserts the per-kind triangle table. [Browser part, table]
21. `src/dressing.js` places each prop at `walk.standAt(c.x, c.z).y` of its own `project(propAt(…))` point, not one height for the site; builds nothing until `walk.state.lanes > 0`; builds at most one site per 1 s tick, nearest first; fetches with `assetUrl('data/dressing.json')` from `./data.js`; reads the walker from `walk.position`. [Browser part]
22. `dressing.state` has `sets`, `sites`, `props: [{ site, kind, x, z, y }]`, `blockers`, `draw`, `siteTris`, `buildMs`, `lite`; `dressing.placement()` returns every solid prop of every set (on or not) without building. [Browser part]
23. `src/walk.js` `addBlocker(shape) -> off`: circle `{ x, z, r }` or rectangle `{ x, z, w, d, ry }`; both `createCollider` calls pass `also = (x, z) => wetAt(x, z) || inBlocker(x, z)` with shapes grown by `BODY`; a walker inside steps out by `collider.freeNear(pos.x, pos.z, BODY, 4 * M, 0.1 * M)`; `off()` removes the shape; `walk.state.blockers` is the count. `git diff main -- src/walk.js` shows no change inside `shove()`. [Shell additions]
24. `src/main.js`: `debug.play3` is assigned at boot only when `play3.size > 0`, with getters (`get dressing() { return dressing; }` and `get draw()`); `play3=dress` sets no `HUD2`, `FESTAS` or `LEARN`; an unknown part gives one `console.warn`; `dressing?.update(dt)` follows `festas?.update(dt)`; the lazy import has its own `catch`. [Flag and wiring]

**Phase 1: gates**

25. `scripts/check-hud.mjs` has `runPlay3(sizeId, lang, state, tag)` and `PLAY3_STATES = ['play3-off', 'dress-natal']` in `GATE_STATES`, dispatched like `runFestas`. Its URL has no `hud=2` and no fixed `HASH`: `play?intro=0&lang=<l>&quality=<low|ultra>…#walk&time=<t>&weather=clear&live=0`; `quality=low` on phone sizes, `ultra` on tablet and desktop; the clock is pinned per step before `goto`; poses come from `perf/budgets.json` `walk.sites`; the states run at `phone-p` and `desktop`, language `en`; the runner asserts `__braga.perfSystem.lite` first. [Phase 1]
26. `play3-off` asserts only structure: no request URL matches `/dressing/`; `window.__braga.play3 === undefined`; `__braga.scene.getObjectByName('dressing')` is undefined; `walk.state.blockers` is 0 or absent. No "±0 draw calls" assert remains (`grep -n "±0\|same draw" scripts/check-hud.mjs`). [Phase 1]
27. `dress-natal` runs the six steps of Phase 1, each a separate page load: night at the `praca-republica` pose (2 calls phone, ≤ 4 desktop, site triangles ≤ 12 000 / 30 000, named meshes with no shadow, lights visible, every prop base within 0.3 m of `walk.standAt`); the solid tree; day (lights hidden, 1 call phone); 2026-12-12 night, all five sites (municipal with no lights mesh, garland centres `walk.free`); 2026-05-13 (no set, zero draw, zero blockers, placement); screenshots read. [Phase 1]
28. The tree is solid: `walk.teleport(tree.x, tree.z)` returns false; after 3 s of `walk.setInput(0, 1)` from 6 m toward the tree, the distance to its centre is between 3.5 m and 4.5 m. [Phase 1 step 2]
29. Placement runs with no play3 blocker (`walk.state.blockers === 0` asserted first, clock 2026-05-13), on `dressing.placement()`, testing the centre and 8 outline points with `walk.free`. A failing prop moves its site along `heading_deg` (±5 … ±30 m), then `check-play3` passes again; a prop with no passing offset is removed from the data and listed in `phase-1.json` `dropped`. The lane-point counts per solid prop are in the evidence. [Seasonal dressing › Placement rule]
30. No build-time gate: `grep -n "buildMs" scripts/check-hud.mjs` shows only evidence writes, no `≤ 50` assert. [R6]
31. Gate 2 at the Natal pair and gate 3 at the two Natal triples run with `--query 'play3=dress'`, each beside a reference run with the same `--date`, `--time night`, `--site` and no `--query`; both outputs are saved by `tee`; every play3 run passes the absolute limits of `perf/budgets.json` (no formula, no tolerance). [Budgets › Gates]
32. Chunk bytes: `npm run build`, then `gzip -9 -c <file> | wc -c` over every JS file requested in `dress-natal` and not in `play3-off`; the sum is ≤ 9 000 B. [Budget of the chunks]
33. `vercel.json` has an `X-Robots-Tag: noindex` row for `/data/dressing.json`; `src/EGM.md` lists the new files; the full `node scripts/check-walk.mjs` and `node scripts/check-social.mjs` passed (Phase 1 touches `walk.js`). [Phase 1]
34. The warn rule (D19) lives in `check-play3.mjs` from Phase 1; `node scripts/check-play3.mjs` exits 0 on today's data, and `--strict` exits 0 too (no Natal warning before 2027-10-02). [D19; Part `dress`]

## Counts

| Severity | Total | Fixed | Contested |
|---|---|---|---|
| 🔴 Blocker | 1 | 1 | 0 |
| 🟡 Major | 24 | 24 | 0 |
| 🟢 Nit | 25 | 24 | 1 |
| **All** | **50** | **49** | **1** |

All 9 REOPENED findings are fixed.

## Scope cut in Rev. 3 (simpler mechanism over new tooling)

- The five-run baseline, `baseline.json` and the gate 3 formula `max(limit, ceil(baseline × 1.05) + cap)`. All gates use the absolute limits. One reference run per pair or triple, with the same flags minus `play3`, only explains a failure.
- Phase 0 reference runs cover Natal only (one pair, two triples); Phases 6, 8 and 10 run their own.
- The `buildMs ≤ 50` gate and the "±0 draw calls" gate. `buildMs` is evidence; `play3-off` is structural.
- Blockers in `shove()`. Solid props use the collider's `also` hook.
- A prop that cannot be placed within 30 m is dropped and logged, not argued over.
- Crowd lanes and nature trees inside props are accepted (R14), counted in the evidence.
- The play3 check-hud states run at two sizes and one language (`dress` has no text).

## Code evidence used

- Probe: `check-walk.mjs` (`n = RECORD ? walk.probe.runs : 1`; refusals before the `PLAYWRIGHT_CORE` check; start check 2 m / 0.02 rad; drift 0.5 m with one teleport back; top-level `await walkBudget()` and `process.exit`), `frame-budget.mjs` (`judge()` reads only `walk.desktop` / `walk.phone`; `computeLimits()` only under `--record`), `perf/budgets.json` (`probe.runs` 5, limits 329 / 191, 3.36 M / 1.59 M).
- Collider: `walk.js` `SOLID` and `readStreet()` (`extra` squares, `createCollider([...polys, ...extra], 8, wetAt, open)`, eject with `freeNear`), `shove()` (`give` 0.25 people, returns when `collider.blocked`), `free()` = `!collider.blocked(x, z, BODY)`, `teleport` refuses a blocked point, `standAt(x, z)` gives the drawn surface; `walk-collide.js` `blocked()` tests `also` at the centre and 8 rim points against outlines only; check-walk asserts `s.solids > 50` ("lamps, benches, tables and trees block the walker").
- Dates: `festas-core.js` `dayIndex` (`Date.UTC`), integer yyyymmdd; `calendar-core.js` `stampAt`, `stampNum`, `crowdAt` (the peak test), `listAt` (here, not in festas-core); Natal entries have `peak: null`.
- Kit: `kit.js` `ico(r, detail)` (20 triangles at 0), `add(geo, color, { emit })`, `build()` calls `mergeGeometries(this.parts)`; `wayside.js` `buildWayside` pushes each item at its own `heightAt`; `kit-holes.test.mjs` builds Kits in node.
- check-hud: `gateUrl` prepends `hud=2` and the fixed `HASH` `time=day&weather=clear&live=0`; unknown states exit 2 unless in `GATE_STATES`; `FESTAS_CLOCK` and `runFestas` pin the clock per state; `gateFestasOff` is a structural flag-off check.
- Lite: `main.js` `LITE = perf.lite`, `debug.perfSystem = perf`; check-walk's phone uses `quality=low`.
- Positions (`planeM`, `lat0` 41.5503): walk start to vinha 173.9 m, municipal 163.2 m, souto 332.0 m, tree 544.5 m. Rua do Souto ways `w22745037` and `w654254882` run at 81.5° and 81.7°; the 13 garland centres lie 0.0–0.6 m from them. On the real data, the closest solid-prop spacings are the tree to the `sao-joao/martelinho` find, 7.9 m (rule 14 needs 6.0), and the Casa do Pai Natal to `bracara/miliario`, 6.1 m (rule 14 needs 5.0).
- Docs: `calendar.md` and `walk-budget.md` exist only in `~/Dev/braga-3d/docs/specs/` (`.gitignore` line 6: `docs/`).
- Priorities: `balcony-coder.js` `coder-chat` 30; `street-missions.js` `mission-off` 50. Emissive: `landmarks.js:305` with `min(…, vec3(0.8))`.
- City keys: no script validates `cities/*.json` keys; only `main.js` reads `hud_default`, `festas_default`.

## Findings

### Blocker

| ID | Result | Where / why |
|---|---|---|
| implementation_readiness-2-1 | FIXED | Budgets › Gates: absolute limits only, judged by the unchanged `judge()`; no `baseline.json`, no formula, no new mode. Probe options: `probeFor` in `frame-budget.mjs` with its signature and faults. Phase 0 file list and `frame-budget.test.mjs` cases. Reference runs saved by `tee`, no hand copy. |

### Majors

| ID | Result | Where / why |
|---|---|---|
| design_critic-2-2 | FIXED | Budgets › Gates: the query `<Q>` is `play3=dress` in Phase 1 (implies nothing) and the full flag list from Phase 2; the reference run uses the same query minus `play3`. |
| design_critic-2-3 | FIXED | G7 and Gates: absolute limits, no allowance; line "178 of 191" now says it holds at the walk start by day and the festival-night room is measured by the reference runs; a reference run over a limit fails the play3 gate. |
| design_critic-2-4 | FIXED | Shell additions: `addBlocker` through the collider's `also` hook in both `createCollider` calls; nothing in `shove()`; walker centre ≥ `r + BODY`. Alternatives: rows for `shove()` and for collider outlines. |
| codebase_details-2-1 | FIXED | Placement rule: tested with no play3 blocker (2026-05-13, `blockers === 0`), on `placement()`; after 30 m the prop is dropped and logged; a moved site passes `dressingErrors` again. |
| design_critic-2-5 | FIXED | Browser part: each prop at `walk.standAt` of its own point (the `buildWayside` pattern); a 0.6 m skirt; gate step 1 asserts every prop base within 0.3 m. |
| design_critic-2-6 | FIXED | R6 and Phase 1: the build-time gate is removed (the phone profile is not a phone CPU); one site per tick bounds the cost; `buildMs` goes to the evidence. |
| design_critic-2-7 | FIXED | Phase 1 `play3-off` and CUJ 12: structural asserts only (no `/dressing/` request, `__braga.play3` undefined, no `dressing` object, no blocker). |
| design_critic-2-8 | FIXED | R13: schedule, conflict surface (`main.js` only), merge order and rebase owner, the approval basis, a cut-down order (republica, avenida, the rest) and a cut-off date 2026-12-20. Alternatives: rows for the out-of-order track and a separate probe script. |
| design_critic-2-9 | FIXED | Field rules › `when`: `peak` is an instant test on the real scene stamp, never wrapped; `peak: null` is false; not allowed as a range end; five pinned cases. `dayOn` takes the stamp. |
| codebase_details-2-3 | FIXED | `addDays` (`Date.UTC`) for all day arithmetic; six unit cases with month, year and leap ends; a 1st-of-month wrap test. |
| design_critic-2-10 | FIXED | Placement rule: `walk.free` already holds solid furniture (`SOLID`) and seats, so a placed prop clears them. Crowd lanes and nature trees are accepted in writing (R14), as the reviewer allowed, with lane counts in the evidence. |
| implementation_readiness-2-15 | FIXED | Prop field `on_way` and rule 12 (centre within 3 m of the way polyline); the souto garlands name their way; measured 0.0–0.6 m on real data; gate step 4 asserts each garland centre `walk.free`. |
| implementation_readiness-2-3 | FIXED | `probeFor` lives in `frame-budget.mjs` only, with signature and fault behaviour; check-walk prints the fault and exits 2. |
| implementation_readiness-2-4 | FIXED | Pose rule keeps extent + 1 m from every solid prop (rule 13 checks it); `addBlocker` ejects a walker inside by the `readStreet()` rule. |
| implementation_readiness-2-7 | FIXED | Phase 1: `runPlay3` with its URL builder (no `hud=2`, no fixed `HASH`), per-step clock, poses from `walk.sites`, no HUD asserts, `PLAY3_STATES` in `GATE_STATES`. |
| implementation_readiness-2-8 | FIXED | `runPlay3` pins `quality=low` on phones and `ultra` on desktop and asserts `__braga.perfSystem.lite`; "phone" means lite. |
| implementation_readiness-2-10 | FIXED | Flag and wiring: `debug.play3` with getters, assigned at boot only when `play3` is non-empty. |
| codebase_details-2-2 | FIXED | `onProps`; `sitesNear` gets only sites with an on prop; rebuild on a changed on-prop set; no empty Kit build; municipal has no lights mesh (1 call at any hour); the walk-start text fixed (vinha and souto; municipal and vinha on 12 December). |
| implementation_readiness-2-16 | FIXED | Part `dress`: the bulb is `OctahedronGeometry(r, 0)` (8 triangles); a per-kind triangle table for desktop and `lite`, per-site totals, and a node test per kind. |
| structural-2-1 | FIXED | The block is now a "schema excerpt", pointing to the Set `natal` table as the full data. |
| structural-2-2 | FIXED | D19 and Phase 0: the warn rule arrives in Phase 1; Phase 0 has the file loop only. |
| structural-2-3 | FIXED | Phases table: Phase 8 depends on 1, 7; Phase 10 on 3, 5, 7, 8; the Dependencies text names only Phases 0 and 1 as needing neither feature. |
| codebase_details-2-9 | FIXED | Header: the two files are local only in the main checkout (`docs/` is git-ignored), with the path; the broken links removed. |
| implementation_readiness-2-21 | FIXED | Part `mochila`: the full `ui` key list, one item row with every field and the `how` kinds, and the icon source (`src/mochila-icons.js`, hand-drawn inline SVG). |

### Nits

| ID | Result | Where / why |
|---|---|---|
| structural-2-4 | FIXED | Change log and Review status are H2. |
| structural-2-5 | FIXED | Budgets: H3 "Caps", "Probe options (Phase 0)", "Gates". |
| structural-2-6 | FIXED | Every phase has an H4. Phases 0–1 keep the Files / tests / gates lists; the sub-lists for Phases 2–11 wait for their own review round. |
| structural-2-9 | FIXED | Probe options `--date`: with `live=0` the pair's clock time fixes only the date and the wall clock. |
| structural-2-10 | FIXED | Sources: the bolo-rei sentence is in the `natal-braga` Backs cell; Phase 0 re-reads it or the site leaves (R12). |
| structural-2-11 (+ design_critic-2-15, implementation_readiness-2-6, codebase_details-2-14) | FIXED | `dressingErrors` ctx: check-play3 resolves the city through `city-lib.mjs`, exits 0 for other cities; `lat0` is `CITY.origin.lat` (= `roads.json` `origin`). |
| structural-2-12 | FIXED | The three pseudo-signature fences are `text`. |
| design_critic-2-12 | FIXED | Gate 3 no longer adds a cap; gate 1 asserts the rows of the parts built so far. |
| design_critic-2-13 (+ implementation_readiness-2-18) | FIXED | D26 and `lightsOn(lights, entry, ymd, hour)`: the wrap ties the lights to the evening before, so 1 December 00:00–08:00 is dark; the 10 January midnight edge is accepted in writing; unit cases. |
| design_critic-2-14 | CONTESTED | No garlands on the Avenida in Phase 1. "As luzes acendem-se na Avenida Central" is the blurb of our own `data/calendar.json`, not a quote of the `natal-braga` source read; the Avenida site is the densest (11 956 / 6 528 triangles), and its stalls, carousel and wheel already carry 232 bulbs. One data edit adds `grinalda` props later if the owner wants them at ship-look. |
| design_critic-2-16 | FIXED | Budget of the chunks: a part's bytes count every JS file it alone pulls, including a shared `festas-core` chunk. |
| design_critic-2-17a | FIXED | `solid_wd` rectangle blockers; the rink is `solid_wd: [12, 20]`. |
| design_critic-2-17b (+ codebase_details-2-18) | FIXED | `cortejo.js` renames its pool mesh `cortejo-figures`; figures are not walk bodies. |
| implementation_readiness-2-5 | FIXED | Probe options: the pose rule with P, B and T for each of the three poses. |
| implementation_readiness-2-17 | FIXED | Browser part: synchronous build on the tick, one site per tick, no idle callback; R6 matches. |
| implementation_readiness-2-19 | FIXED | Rule 14: `PICK_M + extent` from festas finds and `PERSON_M` from mission people; passes on real data (closest 7.9 m and 6.1 m against 6.0 m and 5.0 m). |
| implementation_readiness-2-20 | FIXED | `walk.position`, `assetUrl` from `./data.js`; no check validates city keys, so `play3_default` needs no check change. |
| implementation_readiness-2-22 | FIXED | Pets: a placement rule for resident `at`; Phase 11 `dress-map`: within `SITE_NEAR_M` of the camera focus. |
| implementation_readiness-2-23 | FIXED | Budget of the chunks names the command (`npm run build`, `gzip -9 -c <file> \| wc -c`). |
| codebase_details-2-10 | FIXED | 163 m (and souto 332 m). |
| codebase_details-2-11 | FIXED | The emissive line is quoted with its clamp `vec3(0.8)`. |
| codebase_details-2-15 | FIXED | Import block: `listAt`, `stampAt`, `stampNum`, `dateNum` from `calendar-core.js`; `SACRED_M`, `planeM` from `festas-core.js`. |
| codebase_details-2-16 | FIXED | D2: the HUD key handler is walk-only; an action may still render in game mode. |
| codebase_details-2-17 | FIXED | HUD hooks: `mission-off` 50 and `coder-chat` 30 in the priority list. |
| codebase_details-2-19 | FIXED | R11: `sync-engine.sh` lives in the forks; its `data/` rule is checked there. |

## Unresolved

None in the spec. Two things only a run can settle: whether a Natal reference run already exceeds a limit at a site (then the play3 gate there fails, by design), and whether the `also` hook cost is visible on a phone (the loop runs over at most a few dozen shapes per `blocked()` call).
