# Goldfish Review Report (round 1)

**Target:** `/Users/timur_isachenko/Dev/braga-3d/docs/specs/natal-v2.md` (Rev. 2, full file)

Owner decisions were respected and not re-opened: no brands or logos, rink stays at Praça do Município, draw-call allowance desktop +16 / phone +10, procedural props, no photo textures, reference photos never ship.

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-design` | completed |
| `egm-implementation-readiness` | completed |
| `egm-codebase-details` | completed |

Verdict: not implementation-ready. 5 Blockers, 9 Majors, plus Nits. All three reviewers agreed on B1 to B3. Baselines 293 and 139 (Goal 4) could not be found in any file the codebase reviewer searched.

## Blockers

### B1. Text on stage, gate and stall boards has no mechanism - Severity: Blocker
* **Reviewer Lens:** all three
* **Affected Scope:** L99, L111-123 (stage band "BRAGA É NATAL", gate "MERCADO DE NATAL", stall boards), Goal 2
* **Discrepancy:** The spec says text comes "through the existing label atlas". No such atlas exists for Kit meshes. `src/models/kit.js` has no text code. `dressing.js` `mesh()` uses the landmarks material, with no texture sampler and no UVs. The header of `dressing.js` says the chunk "shows no text". Part `dress` D34 and the check-hud "dress shows no text" assertion forbid it. A text texture would add a material and a draw call per site, which breaks the "2 calls per site" claim (L74).
* **Fix:** Choose one and cost it: (a) block-glyph geometry with a stated glyph set (including `É`) and a triangle count; (b) colour-only boards, no text; (c) one extra textured call charged to the allowance. Rewrite L99 and L111-123. Reconcile D34 and the check-hud assertion.

### B2. `prop.word` contradicts rule 7 and tests - Severity: Blocker
* **Reviewer Lens:** all three
* **Affected Scope:** L99, L123, L136-138, L143, L149-150
* **Discrepancy:** `dressing-check.js` L244 errors on `'word' in prop`. `dressing.test.mjs` L320-322 and L422 assert no `"word"` in the JSON. `play-mobile-v3.md` decision 10 and check item 20 bind words by kind through `bind.decor` (Part `words`). The spec reverses this without saying so. The new `learn.json` entries also meet `learn.summary().total === 117` (G3), D8 (no word shared with a festas word), "one anchor, one word", and the `cat` field. Phase 5 has not run. The `check:learn` and `check:pt` gates are absent from verification.
* **Fix:** Drop `word`. Use a non-text field (for example a `style` index), or amend rule 7, the tests, decision 10 and D8 on purpose. Move the `learn.json` change behind Phase 5, or list the fields and gates. Give the five-word list and which stall gets which.

### B3. Site model and phone coverage make layout, CUJ and allowance claims false - Severity: Blocker
* **Reviewer Lens:** codebase, design, readiness
* **Affected Scope:** L52, L57-58, L74-79, L91-92
* **Discrepancy:** `sitesNear` shows at most 2 sites on desktop and 1 on phone (`max: lite ? 1 : 2`), within 350 m. At the praça a phone shows only `natal/republica`. The tunnel, chalets, house, presépio, wheel and festoons sit in `natal/avenida`, about 270 m east, and never draw there. CUJ 1 and CUJ 3 fail on phone. On desktop, splitting avenida into oeste and leste gives three live sites, but only two show. The "60 m rule" is `SWAP_M`, a swap hysteresis, not a site size limit. "Site view radius" and "one-slot-per-site rule" do not exist. "Split costs 2 calls" is false: total dress calls are capped at 4 desktop and 2 phone whatever the site count. Alternative C ("14 calls") rests on the same false premise. Each swap is a synchronous Kit build, a hitch on phone, and `buildMs` has no gate.
* **Fix:** State the real model (max 2 and 1 sites, nearest first, 350 m). Place props so each CUJ view falls inside shown sites, or weaken CUJ 3 to "nearest site's content", or lift `max` for this set (change the `sitesNear` spec and tests). Decide split or not from a triangle table. If split, list site ids, `at`, anchors, headings. Add a phone `buildMs` limit. Restate Alternative C's real objection (slot churn).

### B4. Sky has no render design and breaks the draw-call gates - Severity: Blocker
* **Reviewer Lens:** readiness, codebase, design
* **Affected Scope:** L80, L133, L136-143, Goal 4
* **Discrepancy:** `state.draw` and `count()` cover only site meshes. `check-hud.mjs` L2773-2774 and L3620-3623 assert phone `calls === 2`, desktop 2 to 4, `st.sum === st.draw`, and tri caps (12000 phone / 60000 desktop total, 12000 / 30000 per site). Sky Points either enter the count and fail these asserts, or stay outside and make the +10 accounting wrong. Missing: material (landmarks material cannot draw Points), point size, colour, fog, depth write, frustum bound, "plane at 120 m" meaning (altitude or distance), orientation relative to `at` and heading, the two point lists (reindeer and sleigh, Santa face, "BRAGA É NATAL") and their authoring, point counts (the 8 KB gzip cap has no basis), and set on/off lifecycle and `group.visible`.
* **Fix:** Specify the full render design. Put sky in `count()` and add `state.sky`. Give the new values of `PLAY3_SITES_ROW` and `PLAY3_SITE_TRIS` and where they change (play-mobile-v3 Budgets). Amend the phone-2 and desktop 2-to-4 asserts in item 9. Consider reusing the shared Points cloud (`play3-fx`, one call) as an Alternative D.

### B5. Stage footprint conflicts with the tree, the fountain and rules 13, 14, 16-18 - Severity: Blocker
* **Reviewer Lens:** readiness, design, codebase
* **Affected Scope:** L28, L111-113, L116, L143
* **Discrepancy:** The stage is a red drum r 9, h 1.1, under a tree with `solid_r` 7. The spec does not say if the stage is solid. If solid at r 9, check-hud step 2 (L3649-3653, walker stops 7-8 m from the tree centre) fails, and the tree gate at z 6.6 sits inside the drum. If not solid, the walker walks through it. The `natal/republica` site was moved 6 m so the tree clears the fountain basin by about 1.4 m. A r 9 drum plus steps (to about 11.5 m) probably overlaps the basin (r 9.3 m) and fails rules 13, 14 and 16-18 (needs 11.5 m from the sao-joao find). The 1.1 m drum buries the tree gate and piers, since the tree builds from y 0. "5 steps south" is a world direction, but props use the site frame (heading 82 degrees).
* **Fix:** State solid or not, and `solid_r`. Compute clearance against the fountain and finds. Add a tree lift (`dy` or builder offset). Give steps as `ry`. Update the check-hud step-2 range.

## Majors

### M1. No triangle budget for the new kinds - Severity: Major
* **Reviewer Lens:** readiness, design, codebase
* **Affected Scope:** L96, L111-123, L142-147
* **Discrepancy:** The real binding limit is the per-site cap (30000 desktop, 12000 lite) and the `dress` sites row. Today's avenida is 11956 / 6528. The spec adds 24+ (or "about 40", L19) stalls, a house, presépio (8 figures, 6 sheep), 4 reindeer, festoons (bulbs every 0.8 m) and tunnel bulbs. The lite cap is at risk. `dressing.test.mjs` `TABLE` (L433-464) needs a row per new kind, asserts `lite.octa === desk.octa/2` (even bulbs), a 0.6 m skirt on every kind except `grinalda`, a sorted desktop `octa` list at L464, and calls builders with no `dx2/dz2`.
* **Fix:** Add a per-kind table (desktop, lite, bulbs, per-site total). Give the exact stall count. List the test edits. Give string builders defaults, a skirt or an exemption.

### M2. String props (`festao`, `tunel-luz`): frame, ground, solidity undefined - Severity: Major
* **Reviewer Lens:** codebase, readiness, design
* **Affected Scope:** L75, L118-119, L129-135, L137, L140
* **Discrepancy:** `dx2/dz2` frame is not stated (site frame or prop-local after `ry` and heading). `put()` and `levelBase` handle one footprint point, so a 40 m string on a slope floats or buries the second pole. `shapeOf` and `placement()` use only `solid_*`. Whether poles block is not stated. Rule 19 needs a pole radius and `world.overlap`, and `scripts/dressing-world.mjs` coverage is unverified. "Every second bulb" with 0.8 m spacing gives non-integer counts. "Tunnel from gate to wheel" is one prop or many bays, and may cross two sites.
* **Fix:** Define `dx2/dz2` as site-frame offsets with the rotation formula. Sample `walk.standAt` at both poles and pass `y2`. State pole radius and solid or not. Define bay length, prop count, bulb formula and the `lite` rule.

### M3. Sky data shape conflicts with the existing schema and rules 3, 5, 6 - Severity: Major
* **Reviewer Lens:** codebase, design, readiness
* **Affected Scope:** L80, L133, L136-143
* **Discrepancy:** Sky rows are `{ id, kind, at, when, year, source }`. Rule 3 needs `at` to be a landmark or point. Rule 5 needs a V source with a quote that backs the claim. Rule 6 needs `year` and `source` for a full date. The `natal-braga` quote says nothing about drones, and a municipal post screenshot is not a V source. The new `kind` value is not named (existing fixtures use `fireworks`). The `lightsOn` per-item window is redundant, since `whenOn` already handles `when.from/to` and the midnight wrap.
* **Fix:** Give a full example row (`kind`, `at`, `when`, `year`, `source`). Add a V source with a quote, or set `claim:false` if sky allows. Drop the `lightsOn` change.

### M4. `claim`, `source` and rules 9, 13, 14 for new and moved props - Severity: Major
* **Reviewer Lens:** all three
* **Affected Scope:** L142-143, L147
* **Discrepancy:** Rule 5 needs `claim` on every prop. The only source quote places the market, house and carousel on the Avenida Central. Moving the carousel to the praça and the house to the north garden contradicts a `claim:true` row. Rule 9 (60 m from sacred landmarks for `claim:true`) bears on the presépio, house and chalets near the Congregados or the Sé. Rule 13 (probe poses keep extent + 1 m) bears on a dense chalet row at the `avenida-central` pose. The spec lists only rules 16-19.
* **Fix:** State `claim` per kind. For moved props use `claim:false` on `sources_for_streets`, or add a V source. List rules 5, 9, 13, 14 in the placement step. Update `_about`.

### M5. No placement table, so Goal 1 cannot be built - Severity: Major
* **Reviewer Lens:** readiness, design
* **Affected Scope:** L27, L47, L143, L147, L176-185
* **Discrepancy:** No coordinates, counts, spacing, headings or `dx/dz` frame for the gate, carousel, stage, house, presépio, 4 `rena`, chalet rows, festoons or tunnel. Promenade width is undefined. "Set with the placement probe" is not a spec. The Turismo corner is "check in the build", yet the carousel position depends on it. Acceptance relies on gitignored photos in another worktree, and the photo numbers are not in `natal-v2-reference.md`.
* **Fix:** Add a placement table (kind, site, `dx`, `dz`, `ry`, `solid_r`, `claim`, `when`), or a generator rule (start, step, count, side). Resolve Turismo to a landmark id or lat/lon. Commit a photo-to-feature mapping.

### M6. Hud gates and tests the plan breaks are unlisted - Severity: Major
* **Reviewer Lens:** all three
* **Affected Scope:** L152-165
* **Discrepancy:** `__braga.dressing.state.kinds` does not exist. The real path is `window.__braga.play3.dressing.state`, with `props[].kind` and `sites`. Mesh names are per site (`dress-<site id>`), so "by mesh name" fails. The 21:30 drone check needs a new time pin (existing pins are 18:30 and 13:00) and a `state.sky` field. Breaking tests: `dressing.test.mjs` L185-190, L409-423 (five site ids, `year 2026`, no `"word"`), `check-hud.mjs` L3606-3609, L3813 (`natal/avenida`, `natal/republica`), the pets residents test (L3521), `pets.test.mjs` L258, `place-pets.mjs`, `data/pets.json`. `perf/budgets.json` poses may need rule 13 re-derivation. Item 10 says `check-play3.mjs` needs no change, but rule 19 and the sky schema change its inputs. The `check-walk.mjs` flags are unverified. Baselines 293 and 139 are not found, and poses and date are unnamed.
* **Fix:** Correct the API path. Add `state.sky` and the 21:30 pin. List every test and gate edit. Add `perf/budgets.json` and `docs/evidence/play-mobile-v3/` to the file list. Name baseline poses and measurement date.

### M7. Chunk bytes and CPU memory asserted without evidence - Severity: Major
* **Reviewer Lens:** design, readiness, codebase
* **Affected Scope:** L96-98
* **Discrepancy:** The `dressing + dressing-kit + cortejo` chunk cap is 14000 B gzip (Phase 1: 9000 B). Six builders, `drawSky`, string builders and a stable may breach it. "`cpu-release.js` applies to Kit meshes; check" is wrong: `main.js` calls `compactGeometry` and `releaseOnUpload` only on boot-time roots, and `dressing.js` never calls them.
* **Fix:** Give a byte budget. Decide if `mesh()` calls `releaseOnUpload` on lite, or state it is out of scope.

### M8. Scope dropped from the reference table - Severity: Major
* **Reviewer Lens:** readiness
* **Affected Scope:** L27, L28, L46
* **Discrepancy:** Goal 1 says "every item in the reference table", but the spec omits carousel barriers, the red kiosk, house fence, side pines, the "SAÍDA" sign, wheel night colours, light and camera towers, and potted pines at the gate. Open question 2 defaults to no light sculptures, while Goal 3 and CUJ 1 lean on the tunnel.
* **Fix:** List each as in or out. Add light sculptures to Non-Goals.

### M9. Missing Risks section, phasing and checkpoints - Severity: Major
* **Reviewer Lens:** design, readiness
* **Affected Scope:** whole file, L107-188
* **Discrepancy:** The feature-spec standard needs a Risks and Limits section. It is absent. The plan is 12 files in one batch with no testable checkpoints.
* **Fix:** Add Risks and Mitigations. Phase it: (1) kinds, builders, tests, triangle table; (2) data moves with rules 16-19; (3) new props and chalet rows; (4) strings; (5) sky; (6) lighting.

## Nits

* L74: "a site costs two calls whatever it holds" holds only at night. By day it is one call.
* L69: `dressing-check.js` header says "rules 1-15". Update it and `_about`.
* L111-113 and L162: `check-play3.mjs` imports `dressing-check.js`, not `KINDS` directly.
* L153-157: rule 19 fixtures need the world mock used by rule 16-18 tests (about L584).
* L5 "draft for EGM review" and item 12 "final copy" conflict. Add a Rev. 1 to Rev. 2 changelog.
* L112: tie "white band" and "steps" to palette ids and `ry`.
* L121: give exact `coat` enum values and a default.
* L132-133: `placement` appears twice. Name `put()`, `placement()` and `propAt`.
* L143, L19: "24+" and "about 40" stalls. Give one number.
* L149: "existing glossary shape" and "if absent" are vague. List fields (pt, en, ru, `reviewed`, `bind`).
* Problem section cites gitignored `.dream-loop/baseline-natal.png`. Cite committed evidence.
* Add an Alternative for chalets as one instanced mesh.

---

## Resolution log (EGM resolver, 2026-12-02, Rev. 2 to Rev. 3)

Owner decisions kept: no brands or logos, the rink stays at the Praça do Município, procedural props, no photo textures, reference photos never ship. Rule applied: cut scope, add no machinery. Evidence: a world probe on `scripts/dressing-world.mjs` (rules 16-18, 14, pets), Kit triangle counts, and two `check-walk` runs on 2026-12-02 against `dist/` of `main` (port 5941, killed after).

### Blockers

| # | Resolution | Where in Rev. 3 |
|---|---|---|
| B1 | Checked: no label, atlas or text mechanism exists for Kit meshes (`kit.js`, `dressing.js` `mesh()` has no UV or sampler; the leaf and nature atlases are foliage only). Text is cut. The stage band, the gate board and the stall boards carry colour only. D34 and the "dress shows no text" assertion stand. | Non-Goals, `palco-arvore`, `portico-mercado`, Alternative G |
| B2 | `prop.word` and the `learn.json` edit are cut. Rule 7, the tests and D34 stay as they are. Stall words wait for Phase 5 and `bind.decor: ['banca']`. | Non-Goals, Gate edits (no change) |
| B3 | Real model stated (max 2 and 1 sites, 350 m, 60 m swap hysteresis, one sync build per tick, 4 and 2 calls cap). Layout rebuilt around it: new site `natal/mercado` (appended), stage, carousel and gate in `natal/republica`, wheel stays in `natal/avenida`. CUJs rewritten to what each profile shows (the wheel is not visible from the praça). Calls recomputed from the real cost: delta 0. Baselines measured. Phone `buildMs` gate of 40 ms added. Alternative C restated (slot churn). New Alternatives D and E. | CUJs, Sites, Budgets, Alternatives C-E |
| B4 | The sky is cut to Future Improvements, with the render design it needs. No `PLAY3_SITES_ROW` change. | Non-Goals, Future Improvements |
| B5 | Stage is solid, `solid_r` 8.2, sized from the data: 21.9 m from the fountain centre (rim 9.5 m, edge 4.2 m clear), and rule 14 caps it at 10.9 - 2.5 = 8.4 m (the `martelinho` find). No tree lift: the tree stands 0.4 m in the drum; hidden parts listed. Steps use `ry: 0`. Check-hud step 2 range becomes 8-9 m. The Rev. 2 claim "tree clears the fountain by 1.4 m" was stale: the measured clearance is 5.4 m. | Technical Plan 3, Gate edits |

### Majors

| # | Resolution | Where |
|---|---|---|
| M1 | Per-kind cap table (body, bulbs, total, desktop and lite) from measured primitives; per-site totals (max 13 658 desktop, 7 204 lite); exact stall count 22; the `TABLE` and bulb-list edits. | Budgets, Test edits |
| M2 | Two-anchor props define `dx2/dz2` in the site frame, the Kit turn, per-anchor ground (`levelBase` per anchor, `span.dy`, `dropB`), non-solid wires, solid poles (`solid_r` per anchor, two blockers, two `state.props` entries), bay count, bulb formula `2*round(len/1.6)`, the `lite` rule and builder defaults. The tunnel is six X pairs of `festao`. | Technical Plan 2, Rule 19 |
| M3 | Moot: the sky is cut. | Future Improvements |
| M4 | `claim` per row: unchanged rows stay `true`; every new or moved row is `false` on `sources_for_streets`, with `year` and `source` for rule 6. Rules 5, 9, 13, 14 listed; rule 9 distances given (41-46 m from the Congregados). `_about` update listed. | Technical Plan 5, Placement table |
| M5 | Placement table with `dx, dz, dx2, dz2, ry, solid_r` for every row, derived from the data (64 anchors pass rules 16-18, 14 and the pet gap). Turismo resolved: no landmark, no use. Photo-to-feature map committed in `natal-v2-reference.md`; two Rev. 2 photo numbers corrected (36 and 39 show the Turismo). | Placement table, reference doc |
| M6 | API path corrected (`window.__braga.play3.dressing.state`). Every test and gate edit listed with line numbers; `state.sky` and the 21:30 pin removed with the sky. `check-play3.mjs` needs no code change (reason given). `place-pets.mjs` edit added. Poses and `perf/budgets.json` handled. | Gate edits, Test edits, Target files |
| M7 | Chunk measured: 6 290 B gzip today, limit 9 000 B kept, cut order given. CPU geometry measured at 156 B per triangle; release out of scope. | Budgets, Bytes and memory |
| M8 | Every reference item is marked in or out. Light sculptures added to Non-Goals. | In scope and out of scope |
| M9 | Risks and Limits added (R1-R9). Three phases with checkpoints A, B, C. | Risks, Phases |

### Nits

| Nit | Resolution |
|---|---|
| "two calls whatever it holds" | Now "at most 2 calls (lights only at night)". |
| `dressing-check.js` header "rules 1-15" | Item 5 and `_about` say "rules 1-19". |
| `check-play3.mjs` imports | The spec says it imports `dressingErrors` and needs no change. |
| Rule 19 fixtures need the world mock | Test edits name the mock (about L584). |
| Draft versus final copy | Status line and a Changelog (Rev. 1 to 3). |
| "white band", "steps" | Palette id `white`, `ry: 0`. |
| `coat` | `white` or `brown`, default `white`. |
| `placement` twice | The spec names `put()`, `placement()` and `propAt`. |
| "24+" and "about 40" | One number: 22 (8 kept, 14 new). "About 40" is the real market. |
| Glossary fields | No glossary change in v2. |
| Gitignored baseline PNG | Replaced by committed evidence and per-checkpoint screenshots. |
| Instanced chalets | Alternative F. |

### Left open

- The positions are computed from data and photos 41, 47, 50, 51, 58 that a resolver read. Photos 42, 48, 52 and 62 were not re-read. The owner judges the places at ship-look.
- The `martelinho` find leaves 0.2 m of margin for the stage (R1).
- `buildMs` on a real phone is not measured; the 40 ms guard is derived from host evidence.
- The phone run at the `praca-republica` pose fails the p50 floor (78 < 79) on the served `dist/`. The floor belongs to the 13 May walk start. Not touched.
- The measured baselines come from a `dist/` built on 2026-12-02 16:22 (a perf branch merge); the Phase 4 and Phase 6 evidence shows higher phone calls (100, 106). Re-measure on the build that ships.
