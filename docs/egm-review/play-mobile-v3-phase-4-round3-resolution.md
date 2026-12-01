# Resolution: play-mobile-v3 Phase 4, EGM round 3

Target: `docs/specs/play-mobile-v3-phase-4.md`, Rev. 3 to **Rev. 4**. Findings: `docs/egm-review/play-mobile-v3-phase-4-round3.md` (0 Blockers, 7 Majors, 17 Nits; 3 REOPENED). Every finding was checked against the code in this worktree (`spec/play-v3`, code of `main` `68977d3`) before the fix. Spec edits only; no source file changed.

Totals: **24 entries (7 Majors, 17 Nits): 24 FIXED, 0 CONTESTED.** One carries a partial contest (N11). One more Major (design_critic 2, far-place teleport) was marked Settled by the report and is not touched. Eight new findings, not in the report, are listed at the end and fixed.

## The three REOPENED, settled by one decision each

**M-1 (HUD queue): the module's own queue is dropped. Every line goes through `hud.say(text, { ms: 3200 })` at priority 0.** Verified in code:

- `hud-core.js:34`: `if (priority > cur.priority)` replaces the toast on screen only for a strictly higher priority. So a priority-0 line replaces nothing and queues behind an equal one (cap 3, `:38-47`; `tick` shows the highest priority, then the oldest).
- Priority-0 sources in code: the first-walk hint (`walk.js:710`); every `ui.toast` while the walk sink is on (`main.js:1582` sets `ui.setToastSink((msg, o) => hud.say(msg, o))`, `ui.js:535-538`; the calls in `main.js:987`, `:995`, `:1134`, `:1411`, `:1676`, `:1743`, `:1771` "no street nearby", `:1777`, `:1794`, `:1815`, `:2630`, and `calendar.js`, `discovery.js`, `share.js`); `social.js:568`.
- Priority-1 sources (the replacers): festas (`festas.js:133`, `:298`) and the HUD banner text moved to the toast (`hud.js:360`, `:413`).

Why this and not "priority 1 and list the casualties": priority 1 would replace the hint (lost for good through `hintSeen`) and the six `ui.toast` sources above, and would still need a queue and a hold to be safe. Rev. 3 spent about 40 lines of code and four gate rows (`lines`, `flush`, `nextAt`, rank, `hintUntil`) guarding a replace that priority 0 never does. With priority 0 the hint is protected by the HUD rule itself (P4-D18 shrinks to a consequence, no code).

What it costs, stated in P4-D4 and risk P4-R13, all accepted: (1) a festas line or a banner replaces our line on screen, and the line is lost (the postcard stays saved and in the Mochila); (2) a fourth waiting line drops the oldest waiting one; (3) no hold for an open sheet, the line shows below the sheet as the HUD's own banner text does (`hud.js:359-361`); (4) arrival order, no rank; `hud.js` never clears its queue, so a line can show after a quick walk exit (checked: no `queue.clear` call).

Matching edits: P4-D4 and P4-D18 rewritten; Prerequisites HUD row rewritten with the priority sources above; Contracts lose `LINE_GAP_MS`, `QUEUE_MAX`, `lines`, `say`, `flush`, `nextAt`, `state.queued`, `entry().hintUntil`; `main.js` wiring loses `walkEntry.hintUntil` (`walkEntries` is a number; `entry: () => walkEntries`); Strings, risk P4-R9, C-P1 and C-P10 follow; new risk P4-R13. Gate step 1 still asserts the hint first and the postcard 7 800 ms or more after it (the HUD shows a queued line at the instant the hint expires); step 6 now asserts the line is said while the sheet is open (it pins "no hold"). No CUJ or gate row says "wait", "hold", "ranked" or "3.4 s" any more (grep for `hintUntil`, `LINE_GAP`, `QUEUE`, `flush`, `rank`, `3 400`, `3.4 s`, `priority: 1` finds only the sentences that reject them).

**M-2 (`play3StandAt`): defined by search order, with a must-grant guarantee proven on the real data.** The Rev. 3 fallback (`d`, `d + 5`, `d + 10`) was right for "outside" probes and wrong for "must grant" probes, and the helper paragraph and edit point 4 disagreed. Now one definition, in a new node-only file `scripts/play3-stand.mjs` (pure, imports nothing): `standCandidates(places, id, d, mode)`.

- Bearings, in order: 0, +30, -30, ... +150, -150, 180 (12).
- Mode `'in'` (must grant): distances `d`, `r - 2`, `r / 2`, never above `r - 2`; `d > r - 2` throws. Mode `'out'` (must not grant): `d`, `d + 5`, `d + 10`, only outward; `d <= r + 2` throws. The old `r + 20` bound is gone (it made the 80 m probe of step 4 impossible).
- A candidate must also be clear of every other radius by 2 m.
- `check-hud.mjs` takes the first candidate that `walk.free(x * M, z * M)` accepts, teleports (must return true) and turns to face the place. One fault rule for both modes, naming place, mode, `d`, clear count and tried count.
- **Guarantee:** `play3-walk.test.mjs` builds `places` from the real files and asserts, for every place, at least 6 candidates in each mode and, for each candidate, `nearestPlace(...).id === X.id` (`'in'`) or `null` (`'out'`); plus the gates' own probes by name. So only the collider can refuse, and then the fault says so.
- Evidence I ran while fixing (ad hoc script in `/tmp`, not part of the repo; plane of `planeM`, 30 landmarks and the six sights of the spec's table, since `data/mochila.json` has no sights yet): all 36 places have candidates for `d = min(35, r - 5)` `'in'` (fewest 14) and `d = r + 5` `'out'` (fewest 21); Sé 35 `'in'` 28, Sé 45 `'out'` 30, Misericórdia 15 `'in'` 18 and 25 `'out'` 24, Casa dos Crivos 20 `'in'` 20, Arco 35 `'in'` 32. The Rev. 3 spec was right that the dense centre is tight (Sé and Misericórdia are 41.8 m apart), but the search order solves it.

**M-3 (CUJ 7 against the ranking rule): one source of truth, and the rule changed, not the CUJ patched.** With no ranking there is one rule (P4-D4, Contracts): arrival order, and in one tick the Natal step runs before the place step, so Natal precedes a postcard or visit line of that tick. CUJ 6 and CUJ 7 now say exactly that and nothing else; CUJ 7 explains why the Arco line normally comes first (the grant is at the first tick; `sets` holds `natal` only after the dressing's own 1 s tick after `lanes > 0`). `natal-entry` step 1 asserts no order; the unit test pins the in-tick order (Natal, then postcard; Natal, then visit; visit on tick 1 then Natal on tick 5).

## Majors

| Id | Result | Answer and evidence |
|---|---|---|
| M-1 (REOPENED) | FIXED | See above. |
| M-2 (REOPENED) | FIXED | See above. |
| M-3 (REOPENED) | FIXED | See above. |
| M-4 (parent text still on `play3-fx` / `getFx`) | FIXED | Grep of `docs/specs/play-mobile-v3.md` for `play3-fx`, `getFx`, `fxMod`, `createPlay3Fx`, `play3Fx` gave the reviewer's lines and more: the `debug.play3` getter `fx`, the Phase 7 `Files:` line ("`getFx` exists since Phase 4"), the Phase 0 to 1 notes line (`play3-fx.js` and `getFx` move to Phase 4), the Budgets text that names `play3-fx` chunks. C-P3 now lists every one **by name, not line** (Nit 17 too) and says what each becomes: Phase 4 delivers `createGameVfx` through `main.js` (`burstAt`) and nothing named `getFx`; Phases 7 (hearts need a sprite) and 8 (fireworks need a height and speeds `createGameVfx` does not give: fixed horizontal `sp * 7`, gravity 22, life at most 1.7 s) each own their wrapper or module, bytes and budget row; Phase 9 reuses `play3Vfx` or that wrapper; Phases 8 and 9 dependency rows gain one sentence. `play-mobile-v3-phase-6.md` P6-P1 only says "the parent also had `getFx`", so it needs no pointer. The parent is still not edited. |
| M-5 (screenshots without a step) | FIXED | `postal.phone-p.en.png`: `postal` step 1, cell (phone-p, en), `until` the live toast equals the postcard text, then `play3Shot` at once (the toast lasts 3.2 s). `postal.burst.phone-p.en.png`: step 9 (unchanged, now through `play3Shot`). `postal.mochila.phone-p.pt.png`: step 7 (6), cell (phone-p, pt), `casa-crivos` detail open, Postais scrolled into view. Gates item 7 names the step of each. New helper `play3Shot` because `shot()` (`check-hud.mjs:720`) writes to `SHOTS` (`/tmp/check-hud`), not to the evidence directory. |
| M-6 (step 7 "B opens it") | FIXED | Step 7 now says page A after step 6 and the letter B is gone. Exact calls: `moOpen(page)` (`:1868`), `moUp(page)` (`:1869`), `.mo-count` text against `moCount(lang, held, LANDMARKS.length + N)`, `moGridRead(page, 'postcards').n`, `page.locator('.mo-slot[data-id="casa-crivos"]')` click, `.mo-word`, `.mo-date` (the `Intl` formula of `:1985`), no `img`; `a.mo-src` text, `href`, `target`, `rel` at `en` cells only; the shot at (phone-p, pt) only. `held` is read from `braga-mochila-v1` in the page. |
| M-7 (identifiers that do not exist) | FIXED | A new Prerequisites row lists the identifiers the steps use, each with its `check-hud.mjs` line (`ROOT :45`, imports `:40-43`, `ok :573`, `shot :720`, `until :1010`, `MO_DOC :1848`, `moCount :1856`, `moLine :1857`, `MO_LOCALE :1859`, `moOpen :1868`, `moUp :1869`, `moGridRead :1872`, `play3Url :2588`, `play3Open :2600`, `play3Stand :2617`, `play3NoMochila :2718`; `__festasEv` at `:395-396`, `:1725-1726`). Edit point 4 defines everything new: `LANDMARKS` (raw `data/landmarks.json`), `LOC` (`src/locales/en.js` and `pt.js`, `landmarks` export, same pattern as the `await import` at `:92` and `:2158`), `PLAY3_POSTAL`, `play3Name(id, lang)` (the `i18n.js:77-83` rule: `tr?.name` first, then `name_pt` / `name_ru`), `play3Places`, `play3StandAt`, `play3Recorded`, `play3Shot`. Edit point 7 reads `LANDMARKS.length`. The old "name from the Postais slot title or `data/locales`" is gone. |

## Nits

| Id | Result | Answer |
|---|---|---|
| N1 (hold margin and race) | FIXED (moot) | There is no hold now (M-1). The race it described (the hint's 8 s start at `hud.say`, not at `onEnter`) cannot matter: the queue shows our line when the hint expires. |
| N2 (`play3Open` option, `play3OpenMap` seed) | FIXED | `play3Open(sizeId, lang, tag, extra, stepId, opts = {})`, one key `hint: 'fresh'`; the four `stepId` keys named (`postal`, `natal-entry-1`, `natal-entry-5`, `natal-visit`); `play3OpenMap` has the same init script and the same seed (step 6 of `natal-entry` passes no opts, so it has no hint). Seed shape cited at `hud-core.js:152-163`. |
| N3 (`check-walk.mjs` header comment) | FIXED | Added to the Files row (`:15-17`). |
| N4 (stale "M1-M14", "7 Mochila rows") | FIXED | Added to the Files rows: `mochila-check.js` lines 1 and 3, `check-play3.mjs:120`, `src/EGM.md:304`; the test name at `mochila.test.mjs:560` becomes "8 Mochila rows". |
| N5 (`walk.free(P)`) | FIXED | The helper text now says `walk.free(x * M, z * M)` and `walk.teleport(x * M, z * M)`; the Prerequisites row already had two-number signatures. |
| N6 (`play3-walk.test.mjs` under-specified) | FIXED | Natal: ticks fall at `laneAt + k * 500` with `laneAt = 3 000`; `sets` at `laneAt + 19 200` is said at `+19 500`, at `+20 200` is not (Rev. 3's 19.5 and 20.5 sat on the tick boundaries). S1/S7/S8/S3 fixture recipes through `freePoint(k)` (50 m grid around `se-braga`, 60 m clear of every place) so `only(rule, doc)` fails on no other rule. A `ctx.landmarks` without `se-braga` is the same one S1 context error; two new test cases. |
| N7 (poses and other places in range) | FIXED | Precondition added: the builder prints the distance from each pose to every place, none at or below its radius. I computed it (plane of `planeM`; reproduces the 81 m and 46 m of the report): `praca-republica` pose, nearest other `casa-crivos` 84 m of 40; `avenida-central` pose, nearest other `congregados` 99 m of 40. A failing pose is a fault. |
| N8 (who writes `phase-4.json`) | FIXED | The builder, with the Write tool, from `PLAY3_EVIDENCE <key> <json>` lines that `gatePostal` prints and the byte commands; keys listed in the Files row. |
| N9 (P4-D7 numbers and "no tree yet") | FIXED | About 550 m (545 to the landmark, 552 to the site). Also checked `data/dressing.json`: four of six Natal sites lie within 350 m of the start (`porta-nova` about 0 m, `municipal` about 165, `vinha` about 180, `souto` about 330), so props do stand; only the Praça tree and the Avenida do not. The claim is now "the Praça tree is not drawn". |
| N10 (Problem Statement, scalability) | FIXED | Two short sections added after the Overview. The scalability text says `nearestPlace` allocates nothing and the tick's one allocation is the `walk.position` object (`walk.js:1017`). |
| N11 (first-burst cost) | FIXED, partial contest | `ensureVfx()` runs when the chunks resolve, so the 800-slot arrays, the canvas glow map and the material are created off the first burst, while the hint is on screen. **Contested:** a `renderer.compile` warm-up. The cloud is `visible = false` while idle, and three.js does not compile the program of an invisible object, so a warm call would not do what the finding wants; a real warm needs one visible frame. The stock additive points material compile at the first visible frame is accepted (one frame) and listed for ship-look. |
| N12 (R versus cap) | FIXED | New limit `(R1 + B) - R0` at most 2 400, layout-independent; B, R and R1 - R0 stay. If the sum passes and B alone fails only because the bundler put a copy of the store in B, the builder reports B, B minus the store, and the sum, and stops for the owner. (The sum is implied by the separate caps; its use is to make that one case visible and decidable.) |
| N13 ("no-flag" wording) | FIXED | "`&hud=2&festas=1&learn=1`: festas on, no `play3`", both places. |
| N14 (Terceiros rationale) | FIXED | Nearest `torre-menagem` 60.2 m, both 40 m, overlap about 20 m, said plainly; one grant per tick and the helper handle it. |
| N15 (cafe or restaurant) | FIXED | "cafe" everywhere (`data/pois.json` `"kind":"cafe"`). |
| N16 (burst height) | FIXED | `walk.standAt(bx, bz).y + 1.4 * M` (`walk.js:1058`: the drawn surface, so a raised lane too); `heightAt` leaves the module's arguments; the unit test uses a fake `standAt` that no terrain function would match. It allocates (`{ y, roofed }`), read at a burst only. |
| N17 (parent line cites) | FIXED | C-P3, C-P4 and the pointer header cite rows, paragraphs and headings by name. |

## Found while fixing (not in the report)

| # | Finding | Fix |
|---|---|---|
| R3-1 | `postal` step 1 polled for the burst after `play3Open` returned. The grant comes at the first tick after the chunks arrive, which can be before `ready` and `lanes > 0`, and a burst lives under 2 s, so the poll can miss it. | A `requestAnimationFrame` sampler in the init script writes `window.__burstRec` (`at`, `calls`, `bursts`, centroid NDC, `distM`, `endAt`) on the first visible frame; step 1 asserts on it, step 3 asserts it is null, step 9 re-arms it. |
| R3-2 | Step 2 expected `Sé de Braga` in every language. `src/locales/en.js` names it `Braga Cathedral`. P4-D12's name rule also missed `pt.js`. | `play3Name` follows `i18n.js:77-83`; P4-D12 states the rule and the Sé example. |
| R3-3 | `natal-entry` step 6 asserted `entry_natal` before `visit_line`. At the Avenida Central start the visit line is said at the first tick, before `sets` holds `natal`. (Rev. 3 had the same order for the same reason.) | No order asserted; CUJ 6 says either order can occur. |
| R3-4 | `shot()` writes to `SHOTS`, not to the evidence directory. | `play3Shot`. |
| R3-5 | The `r + 20` fault bound made the 80 m probe (step 4) impossible. | Dropped for `'out'` (moving outward only proves more). |
| R3-6 | Step 6 of `postal` read `hud.open('mochila', …)`, which needs an element; the Mochila opens through `moOpen`. | `moOpen`, `moUp`, `Escape` and `until(hud.openId === null)` (the way of `check-hud.mjs:2401-2402`). |
| R3-7 | Step 9 named page A "after step 6", but step 7 runs between. | "after step 7". |
| R3-8 | C-P3 missed parent places (see M-4). | Added. |

## Decisions taken without the owner, and decisions for the owner

Taken (defaults, in the spec): priority 0 and no own queue; Natal before the place line in one tick; `scripts/play3-stand.mjs` as the one stand-point definition; `ensureVfx` at chunk resolution; the sum limit of N12.

For the owner:

1. **P4-D4, the price of priority 0.** A festas line or a banner can replace a postcard toast on screen, and the toast can sit under an open Mochila. If that is not acceptable, the alternative is Rev. 3's own queue (more code) or a hold that needs a source of truth for "a priority-0 toast is on screen" that the HUD does not give.
2. **P4-D16** (unchanged): the first walk grants the Arco postcard.
3. **N12:** if the bundler puts a copy of the store in `play3-walk`, whether the 2 000 B parent row counts it.
4. **C-P3:** the parent still names `play3-fx` and `getFx` in the places listed; the pointers land when the spec is accepted.

## Unresolved

- Nothing ran in a browser and no build was run. The chunk layout, the burst's look and the sampler's code are argued from code.
- The stand-point numbers (14 and 21 candidates at the least) come from an ad hoc script on the plane of `planeM` with the sights of the spec's table. The unit test of the spec proves them on the shipped file at build time; a builder-dropped sight changes N only.
- Far-place teleport (4 to 5 km) is still argued from code (P4-R12, Settled by the report).
- The six visitbraga quotes and six OSM ids are still summariser and Nominatim data; the builder's re-read is a gate (P4-D19).
- The `__burstRec` sampler uses `camera.position.constructor` to make a `Vector3`; that is true for three.js and unverified in this worktree's `main.js` (the camera is a `PerspectiveCamera`, `main.js:228`).
