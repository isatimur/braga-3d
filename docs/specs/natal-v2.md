# Natal dressing v2: the square as it really stands

* **Author:** Timur Isachenko
* **Date:** 2026-12-02
* **Status:** Rev. 3, EGM round 1 resolved (5 Blockers, 9 Majors, Nits); ready for round 2
* **Predecessor:** `docs/specs/natal-v2-reference.md` (owner photos, 2026-12-02)
* **Report:** `goldfish_review_report-natal-v2-r1.md` (the resolution log is at its end)

## Changelog

| Rev. | Commit | What changed |
|---|---|---|
| 1 | `3c3e6be` | Sketch. |
| 2 | `d8fc6f5` | EGM template: CUJs, plan, alternatives, per-file plan. |
| 3 | this | Text on props, `prop.word`, the `learn.json` edit, the sky and the `tunel-luz` kind are cut. The site model is stated as the code has it, with one new site (`natal/mercado`). Strings and the gate are one mechanism (two-anchor props, rule 19). The stage is sized from the data. The baselines are measured. A placement table, a triangle table, a claim table, the test list, risks and three phases are added. |

## Overview

The Christmas dressing (`?play3=dress`, set `natal` in `data/dressing.json`) draws Braga é Natal in walk mode. The owner walked the real market on 2026-12-02 and sent 22 photos and 18 screenshots of the municipal lighting night. This design moves the dressing towards that layout: the tree on a red stage, the carousel and a timber market gate on the praça, long rows of red-trimmed chalets, strings of bulbs over the promenade and a night tunnel of crossed strings, the nativity scene, the Pai Natal house with its reindeer. All props are procedural. No prop carries text, a brand or a photo texture.

## The Problem

- **Two props stand in the wrong place.** The carousel stands on the promenade (`natal/avenida`, dx 4, dz 28). The real one stands on the praça beside the market gate. The Pai Natal house stands at the west end of the promenade. The real one stands in the north garden, next to the nativity scene.
- **Large items are missing.** The red stage under the tree, the market gate, most of the chalets (we draw 8 of about 40), the bulb strings, the tunnel, the nativity scene and the reindeer.
- **The night reads sparse.** The owner compared the night scene with the municipal screenshots. The look target is local only (`.dream-loop/`, gitignored). Each checkpoint below commits its own screenshots to `docs/evidence/play-mobile-v3/natal-v2/`.
- **Why it matters.** People who know the square recognise the dressing or they do not. The market is also where the Natal word cards (Phase 5) will sit.

Counter-argument: the dressing shows six weeks a year. Answer: the gate, festoon and stage kinds serve São João and other fairs, and the photos fix the layout for every year the market keeps its plan.

## Goals

1. Each item in the in-scope list (table below) stands where the placement table puts it. The owner judges each place against its photo at ship-look.
2. New kinds: `palco-arvore`, `portico-mercado`, `festao`, `presepio`, `rena`. The kind `banca` gains a red name board, a bow and a gable garland. All colour, no text.
3. At night the new bulbs light inside the set's `lights` window (17:30-08:00), through the existing lights mesh.
4. The `dress` caps of the Budgets table do not move: at most 4 calls on desktop and 2 on phone, at most 30 000 / 12 000 triangles per site. At the two probe poses the dressing adds **0** draw calls to the measured baseline (Baselines below).
5. Every solid prop and every solid pole passes rules 13, 14 and 16-18 of `src/dressing-check.js`, and the pet gap of `scripts/place-pets.mjs` (P5).

### In scope and out of scope (every item of the reference table)

| Item of `natal-v2-reference.md` | v2 |
|---|---|
| Tree on a red stage with steps | In: `palco-arvore`. The band carries no text. |
| Carousel on the praça | In: moved. |
| Carousel barriers, red ticket kiosk | Out. Future Improvements. |
| Market gate, garland, bow, red sign, potted pines | In: `portico-mercado`. The sign is a red board with no text. |
| Chalet rows | In: 22 chalets (8 kept, 14 new). Not the full 40. |
| Festoon strings, night tunnel | In: `festao`. The tunnel is six X pairs of `festao` (no `tunel-luz` kind). |
| Ferris wheel | In: stays where it is. Photo 41 shows it far down the axis; the data puts it 262 m beyond the gate. Night colours: out. |
| Nativity scene | In: `presepio`. |
| Pai Natal house (yellow front, bell, "SAÍDA", fence, red carpet, snowy pines) | In: moved, model unchanged. The sign, fence, carpet and pines are out. |
| Reindeer | In: `rena`, four. |
| Light and camera towers | Out. |
| Light sculptures, searchlights, artificial snow, drone show | Out. Non-Goals. |
| Arcada and Turismo lit | Out (a landmark relight, not dressing). |

## Non-Goals

- No text on any prop (no board word, no "BRAGA É NATAL", no "MERCADO DE NATAL", no "SAÍDA"). `dress` shows no text (D34 of `play-mobile-v3.md`); no label or atlas mechanism exists for Kit meshes (`src/models/kit.js`, `src/dressing.js` `mesh()` has no UV and no sampler). Stall words wait for Phase 5: it binds a word to the kind `banca` through `bind.decor` (Part `words`, "One binding path for props"). Rule 7 stays: a prop has no `word` field. v2 does not touch `data/learn.json`.
- No sky: no drone shapes, no searchlights, no snow. `sky` stays `[]`.
- No sponsor names or logos.
- No moving rink: it stays at the Praça do Município.
- No photo textures. The reference photos never ship, are never traced and never committed.
- No continuous 40-chalet market, no light sculptures, no tunnel all the way to the wheel.
- No São João or Semana Santa sets.

## Open Questions

| Question | Default taken |
|---|---|
| Where is the real ice rink? | Keep the Praça do Município. |
| Does the Turismo building exist as a model? | No. `data/landmarks.json` has no such landmark. The carousel place comes from free paved ground (placement table), not from the Turismo corner. |
| Is a moved prop still a claim? | No. Moved and new rows are `claim: false` (Claims below). The owner may overrule at ship-look. |
| Do stall words need data now? | No. They wait for Phase 5. |

## Critical User Journeys (CUJs)

The site model decides what a player sees. Facts from the code (`src/dressing-core.js` `sitesNear`, `src/dressing.js` `tick`):

- At most **2 sites** show on desktop and **1** on `lite` (phone). A site joins only within 350 m (`SITE_NEAR_M`) and drops beyond 450 m.
- A newcomer replaces the farthest shown site only when it is **60 m nearer** (`SWAP_M`). It is a swap hysteresis, not a size limit.
- One site builds per 1 s tick, synchronously, on the main thread.
- A site costs at most 2 draw calls (body, and lights at night). So `dress` costs at most 4 calls on desktop and 2 on phone, whatever the site count.

Sites after v2 and their distances (metres, computed from the data): `natal/republica` (tree) to `natal/mercado` 141; `natal/mercado` to `natal/avenida` 130; `natal/republica` to `natal/souto` 222; `natal/mercado` to `natal/souto` 362 (never joins there).

### CUJ 1: Walk into the market at night (desktop)
At 21:00 on 15 December the player starts at the Arcada. They see the tree lit on its red stage and the carousel lit gold. Near the tree the mercado site joins (the walker is 141 m from it and 222 m from the Souto, so it takes the Souto's slot). From the praça they see the gate 49 m east of the tree and, beyond it, the crossed strings over the first stalls. About 110 m past the gate, the `natal/avenida` site joins and the wheel appears. **The wheel is not visible from the praça**: its site is 271 m from the tree and the Souto is nearer.

### CUJ 2: Find the nativity scene by day
At noon the player walks the promenade under the strings, sees the chalet rows with red boards and, on the north side, the railing, the stable with its figures and sheep, and the Pai Natal house with four reindeer. All of it is in `natal/mercado`.

### CUJ 3: Phone
A phone shows the **nearest site only**. Walking east it shows: the stage, tree, carousel and gate (`natal/republica`) until about 45 m past the gate; then the strings, chalets and nativity scene (`natal/mercado`); from about 190 m past the gate, the wheel and its chalets (`natal/avenida`). Each change is one synchronous build (Risks R2). The gate disappears behind the walker; the tunnel appears as they enter it. Strings and chalets draw half their bulbs. No call is added.

## Technical Plan (Architecture)

```
data/dressing.json (set natal: sites -> props; lights)
   -> dressing-core.js (setsAt, onProps, lightsOn, propAt, sitesNear, levelBase)
   -> dressing.js (per shown site: body Kit mesh + bulb Kit mesh; blockers; lights toggle)
   -> dressing-kit.js BUILD[kind](body, bulbs, prop, { lite, drop, span })
dressing-check.js (rules 1-19) <- scripts/check-play3.mjs, scripts/dressing.test.mjs
```

### 1. New kinds are Kit builders
Each writes into the two Kits of its site. No new mesh, material, texture or call. Colours are `PALETTE` ids (red is `flowerRed`, timber is `earth`, straw is `sand`).

### 2. Two-anchor props (`festao`, `portico-mercado`)
A prop with `dx2`, `dz2` stands on two ground points. Rule 19 allows `dx2`/`dz2` on these two kinds only.

- **Frame.** `dx, dz` is anchor A. `dx2, dz2` is anchor B. Both are in the **site frame** of `propAt` (+z along `heading_deg`, +x to its right). `ry` must be 0 and is ignored.
- **Placement in `dressing.js` `build()`.** `a = put(site, prop)`. `b = project(...propAt(site, { dx: prop.dx2, dz: prop.dz2 }, LAT0))`. The Kit turn is `ry_kit = atan2(-(b.z - a.z), b.x - a.x)`, so local +x runs from A to B and local +z is the front. Each anchor takes its own ground: `levelBase(footprintPoints(shape, at).map(standAt))` gives `{ top, dropM }` per anchor (`shape` is the anchor's solid circle). The Kit origin is A at `y = yA`. The builder gets `{ lite, drop, span }`: `drop` is the skirt of anchor A (as today); `span = { len, dy, dropB }` with `len` the A-B distance in metres, `dy = (yB - yA) / S` and `dropB` the skirt of anchor B. Default for unit tests: `{ len: 18, dy: 0, dropB: 0 }`.
- **Poles are solid.** `solid_r` on the row is the radius of **each** anchor. `dressing.js` installs two blockers (`walk.addBlocker`) and `placement()` returns two entries. `state.props` holds two entries (A and B) with the same `kind`, so the base checks of `check-hud` (`worst`, `poke`, `skirt`, `kitY`) read each anchor without change. Wires and gate beams are not solid (they hang 2.7 m or more above the ground).
- **`festao`.** Two steel poles, 6.0 m above their own bases, each reaching 0.6 m (+ `drop`) below its base. One wire between the pole tops on a parabola, sag 0.6 m: `y(u) = 6 + dy*u - 4*0.6*u*(1-u)`, `u` from 0 to 1, 8 wire boxes (4 on `lite`). Bulbs: `n = 2*round(len / 1.6)` (always even), the j-th at `u = (j+0.5)/n`, 0.1 m below the wire. On `lite` the bulb is kept when `j` is even: exactly `n/2`. Span `len` is 4 to 20 m (rule 19), so `n` is at most 26.
- **Tunnel.** Six pairs of `festao` rows. Pair j has stations `z0` and `z0 + 7` (`z0 = -48 + 14 j`). Row A runs from the left pole at `z0` to the right pole at `z0 + 7`. Row B runs from the right pole at `z0` to the left pole at `z0 + 7`. The two wires cross in an X over the promenade, as in the municipal aerial shot (photo 58). Pairs do not share poles.
- **`portico-mercado`.** Anchors 12 m apart across the promenade (the gate is 12 m wide). Each end has two posts at local z of plus and minus 1.2 m, so `solid_r` is 1.6 at each anchor. Between the ends the walker passes freely. Truss faces at z of plus and minus 1.2 m: a gable of two rafters, a tie beam at 4.2 m and a king post, ridge at 7.0 m; garland tubes along the rafters (`foliageDark`); a red bow at each apex; a red board under each apex (`flowerRed`, no text); two potted pines on desktop. Bulbs: 16 on the garland (8 on `lite`).

### 3. `palco-arvore` (the stage)
A red drum of radius 8.2 m centred on the tree (same `dx, dz`), top at 0.4 m above the level base, with a white band (`white`) on its rim and two low steps on its +z side (`ry: 0`, facing the promenade). 24 bulbs on the rim (12 on `lite`).

- **Solid.** `solid_r` is 8.2. The tree keeps its own `solid_r` 7 (the two blockers share a centre; the stage is the outer one).
- **Why 8.2.** From the data: the fountain basin centre is 21.9 m from the tree centre and its rim is 9.5 m from its centre (`data/footprints.json`, `praca-republica` part `water`), so the stage edge is 4.2 m clear of the rim. The binding limit is rule 14: the nearest festas find (`martelinho`, São João) is 10.9 m from the tree centre, and a solid needs `PICK_M + extent` = 2.5 + 8.2 = 10.7 m. Margin 0.2 m. A larger stage fails rule 14. Rules 16-18 pass at radius 8.2 and also at 12 (computed with `scripts/dressing-world.mjs`).
- **Tree lift.** None. The tree and the stage share one level base (the ground under the square is flat: gap 0 in the Phase 1 evidence). The tree stands 0.4 m into the drum. Its plinth, the foot of the gate piers and the lowest 0.4 m of the lit doorway are hidden. The lowest gate bulb is at 0.5 m, above the drum top.
- **Check-hud step 2.** The walker now stops at 8.2 + 0.4 = 8.6 m from the centre. The accepted range changes from 7-8 m to 8-9 m.

### 4. Sites
| Site | Origin and heading | Holds |
|---|---|---|
| `natal/republica` | unchanged `[41.551283, -8.422872]`, 82 | tree, stage, carousel (moved), gate |
| `natal/mercado` (new) | `[41.551434, -8.421189]`, 82, anchor `avenida-central` (44 m) | 14 chalets, 12 tunnel strings, 2 festoons, nativity scene, house (moved), 4 reindeer |
| `natal/avenida` | unchanged `[41.5515978, -8.4196434]`, 82 | 8 chalets (kept), wheel (kept), 6 festoons |
| `natal/municipal`, `natal/souto`, `natal/porta-nova` | unchanged | unchanged |

`natal/mercado` is **appended** to `sites`, after `natal/porta-nova`: the indices `sites[1]` of existing tests stay valid, and `sitesNear` ties keep the document order. The new site stands 130 m from `natal/avenida` along the promenade axis (82 degrees). Its props span 110 m, so the culling sphere stays under 150 m. Nothing in `sitesNear`, `SITE_NEAR_M` or `SWAP_M` changes.

### 5. Claims and sources (rule 5, rule 9, rule 6)
- The `natal-braga` quote places the market, the house and the carousel on the Avenida Central. The photos place the carousel on the praça and the stalls in rows the quote does not state.
- Unchanged rows (tree, 8 chalets, wheel on `natal/avenida`) keep `claim: true`.
- **Every new or moved row is `claim: false`** and rests on `sources_for_streets` (`natal-braga`): the festival and its market exist. It never backs the look or the exact place. This also keeps rule 9 out of the way: the new stalls stand 41-46 m from the Congregados centre, under the 60 m limit that a `claim: true` row must keep.
- Moved: `carrossel` and `casa-pai-natal` change from `claim: true` to `claim: false`. Rows with a full date in `when.day` need `year` and `source` (rule 6), so every new row also carries `year: 2026` and `source: "natal-braga"`.
- `_about` of `data/dressing.json` says this, and its list of rules reads "rules 16-19".

## Placement table

Computed on 2026-12-02 with `scripts/dressing-world.mjs` (rules 16-18), the festas finds and mission people (rule 14), and the pet residents (P5). All 64 anchors and solids below pass. `dx` is to the right of the heading (south at 82 degrees), `dz` along it (east). Every new row except the stage has `claim: false`, `year: 2026`, `source: "natal-braga"` and `when: { day: { from: "start", to: "2027-01-06" } }` (the market window of the source). The stage has no `when`.

| Site | Kind | dx, dz (A) | dx2, dz2 (B) | ry | solid_r | Count and rule |
|---|---|---|---|---|---|---|
| republica | `palco-arvore` | 0, 0 | | 0 | 8.2 | 1 |
| republica | `carrossel` | 14, 39 | | 0 | 4.5 | 1, moved from avenida |
| republica | `portico-mercado` | -3, 49 | 9, 49 | 0 | 1.6 | 1, 12 m across at 49 m east of the tree |
| mercado | `banca` | +6 / -6, -42 to -6 | | -90 / +90 | 1.8 | 14: every 6 m on two rows, front to the axis |
| mercado | `festao` (tunnel) | -8.5, z0 and 8.5, z0 | 8.5, z0+7 and -8.5, z0+7 | 0 | 0.35 | 12: pairs j 0 to 5, `z0` = -48, -34, -20, -6, 8, 22 |
| mercado | `festao` | -8.5, z | 8.5, z | 0 | 0.35 | 2: `z` = 45, 61 |
| mercado | `presepio` | -21, 8 | | 90 | 4.0 | 1 |
| mercado | `casa-pai-natal` | -21, 22 | | 90 | 2.5 | 1, moved from avenida |
| mercado | `rena` | -16.5, 17.5 / 20.5 / 23.5 / 26.5 | | 90 | 0.9 | 4, `coat` white, brown, white, brown |
| avenida | `festao` | -8.5, z | 8.5, z | 0 | 0.35 | 6: `z` = -53, -37, -21, -5, 11, 27 |
| avenida | `carrossel`, `casa-pai-natal` | | | | | rows removed (moved) |

How the numbers were derived:
- **Axis.** The promenade axis is the line through the `natal/avenida` origin at 82 degrees. It passes within 3 m of the tree centre.
- **Gate.** 49 m east of the tree, where the tree rows leave 12 m free. A pavilion (OSM building `osm#7304`) stands 12 to 36 m east of the gate, on the south half of the promenade. Chalets and poles between 16 and 36 m east of the gate failed rule 18 on it, so the stalls and strings start after it (the `natal/mercado` origin is 92 m east of the gate).
- **Carousel.** A 9 m circle needs 5 m from each trunk of the three tree rows (v = -21, -6, +19 m from the axis near the praça). It sits between the rows, between the gate and the building line to the south.
- **Rows at 6 m, strings at 8.5 m.** Chalets stand at 6 m off the axis, as the existing 8 do (the Phase 1 placement and gap rules already passed there). Poles stand 2.5 m outside them.
- **North garden.** The free ground lies between the carriageway (about 33 m north of the axis) and a tree row (about 13 m north). The nativity scene, house and reindeer stand 16 to 25 m north.
- **Poses.** The poses of `perf/budgets.json` stay: `praca-republica` is 70 m south of the axis and `avenida-central` is on it at 55 m west of the `natal/avenida` origin. Rule 13 holds (the nearest new solid, a pole of the string at dz -53, is 8.7 m away). The pose tool runs again in v2b to confirm.
- **Resolution procedure** (when the data changes): the placement rule of `play-mobile-v3.md` (5 m steps along the heading, then across it, up to 30 m), run with the same probe (`scripts/dressing-world.mjs` plus the finds, people and pets). A row that fails stays out of the data and goes to `docs/evidence/play-mobile-v3/natal-v2/dropped.json`.

### Photo to feature map (committed in `natal-v2-reference.md`)
The photos are local. Their numbers are committed so a reviewer can ask for them. **Read** means a resolver looked at the image on 2026-12-02. **Rev. 2** means the number comes from Rev. 2 and was not re-read.

| Photo | Shows | Used for | Status |
|---|---|---|---|
| 41 | The gate seen from the praça, the wheel far down the axis, planters at the gate | Gate shape; wheel distance (about 270 m) | Read |
| 47 | Carousel on paved ground, barriers, red kiosk, Turismo behind | Carousel on the praça | Read |
| 50 | Nativity railing with garland and red bows (north side), chalet row on the south, strings overhead, wheel | Nativity scene side; strings | Read |
| 51 | Pai Natal house front, white and brown reindeer, picket fence, red skirt | House and reindeer | Read |
| 58 | Municipal night aerial: tree on a red stage with steps, carousel lit, a ladder of crossed strings to the wheel | Stage, tunnel X pairs | Read |
| 36, 39 | The Turismo building (entrance, tower). **Not the promenade** (Rev. 2 listed 36 there) | Layout only | Read |
| 42, 48, 52, 62 | Nativity (42, 52), carousel (48), tree stage (62) | | Rev. 2 |

## Budgets

### Baselines (measured 2026-12-02)
Command, once per pose, against `dist/` of `main` served by `vite preview` on port 5941 (killed afterwards):
`node scripts/check-walk.mjs --base http://localhost:5941/ --budget only --query "play3=dress" --expect-play3 --site <pose> --date 2026-12-10T18:30:00+00:00 --time night` (scene 10 December, 23.5 h: lights on). Limits from `perf/budgets.json`: desktop 329 calls and 3.36 M triangles, phone 191 and 1.59 M.

| Pose | Profile | Frame calls p95 | Frame triangles | `play3` calls | `play3` triangles | Shown sites |
|---|---|---|---|---|---|---|
| `praca-republica` | desktop | 195 | 1.89 M | 4 | 14 248 | republica + souto |
| `praca-republica` | phone | 78 | 0.66 M | 2 | 5 988 | republica |
| `avenida-central` | desktop | 200 | 2.03 M | 4 | 17 264 | avenida + republica |
| `avenida-central` | phone | 83 | 0.82 M | 2 | 3 260 | avenida |

The `play3` triangle numbers equal the sum of the measured per-kind triangles (below), so the model is exact. Rev. 2 quoted "293 now" and "139 now": no file or run gives them, and they are dropped. Cross-check: `docs/evidence/play-mobile-v3/phase-4-rev52-walk-*.txt` shows 191 and 200 on desktop with the same `play3` triangles. Phone numbers in that evidence are higher (100, 106): the served `dist/` is a different build. One run line reads `FAIL budget phone: scene is broken (calls p50 78 < floor 79)` at the `praca-republica` pose: the floor was set for the 13 May walk start, and the run is not ours to fix (Noticed, not touched).

### Calls
`dress` is capped by the number of shown sites, not by the number of sites in the data: at most 2 calls per site, 2 sites on desktop, 1 on phone. v2 adds no mesh, so **the delta at both poses is 0 calls** (desktop: republica + mercado replaces republica + souto at the praça pose; avenida + mercado replaces avenida + republica at the avenida pose). The owner allowance of +16 desktop and +10 phone stays as a ceiling and v2 uses none of it. The cap row `dress sites` (4 desktop, 2 phone, 60 000 and 12 000 triangles) does not change; `PLAY3_SITES_ROW` and `PLAY3_SITE_TRIS` in `check-hud.mjs` stay.

### Triangles per kind
Measured today with `Kit` (script in this review; primitives: box 12, `cyl` 12 sides 48, `cyl` 24 sides 96, `segment` 12, `ico` detail 0 20, bulb 8). Current builders are far under the Rev. 5 targets of `play-mobile-v3.md`. Caps below are for the unit-test `TABLE`: body desktop / lite, bulbs (octahedra) desktop / lite. A bulb is 8 triangles.

| Kind | Measured now, total, desktop / lite | New cap, body d / l | Bulbs d / l | Total cap d / l |
|---|---|---|---|---|
| `arvore-natal` | 11 804 / 5 988 | unchanged | | |
| `banca` | 384 / 228 | 330 / 200 (was 300 / 200) | 12 / 6 | 426 / 248 |
| `carrossel` | 884 / 572 | unchanged | | |
| `roda-gigante` | 1 424 / 784 | unchanged | | |
| `casa-pai-natal` | 80 / 80 | unchanged | | |
| `palco-arvore` | | 230 / 130 | 24 / 12 | 422 / 226 |
| `portico-mercado` | | 420 / 310 | 16 / 8 | 548 / 374 |
| `festao` (default span 18 m) | | 170 / 100 | 22 / 11 | 346 / 188 |
| `presepio` | | 900 / 540 | 12 / 6 | 996 / 588 |
| `rena` | | 130 / 84 | 0 | 130 / 84 |

Parts behind the caps (primitive costs above): stage = 2 `cyl` 24 + 2 steps; gate = 4 posts, 2 plates, 2 truss faces of 4 boxes, ridge, 4 garland tubes, 2 bows, 2 boards with bands, 2 potted pines (desktop only); `festao` = 2 `cyl` 8 sides and 8 wire boxes; nativity scene = floor, 4 posts, 2 roof boxes, 8 figures (cyl 6 sides + ico), 6 sheep (box + ico), 4 rails and 8 posts, a garland strip, 12 bulbs (half the figures and sheep, half the posts on `lite`); reindeer = 3 boxes for body, neck and head, 4 leg boxes reaching 0.6 m below the ground, 2 antlers (legs merged on `lite`). The banca body cap rises by 30 for the board (12), bow (24 in two boxes) and the garland on the gable.

Per site, desktop / lite, from the caps (limit 30 000 / 12 000):

| Site | Contents | Desktop | Lite |
|---|---|---|---|
| `natal/republica` | tree 11 804 / 5 988, stage 422 / 226, carousel 884 / 572, gate 548 / 374 | 13 658 | 7 160 |
| `natal/mercado` | 14 chalets 5 964 / 3 472, 12 tunnel strings 4 344 / 2 352, 2 festoons 692 / 376, nativity scene 996 / 588, house 80, 4 reindeer 520 / 336 | 12 596 | 7 204 |
| `natal/avenida` | 8 chalets 3 408 / 1 984, wheel 1 424 / 784, 6 festoons 2 076 / 1 128 | 6 908 | 3 896 |

At the praça pose desktop the `play3` triangles go from 14 248 to 26 254 (+12 006, +0.6 % of the 1.89 M frame). On phone from 5 988 to 7 160 (+1 172, +0.2 % of 0.66 M). At the avenida pose desktop from 17 264 to 19 504 (avenida + mercado), phone from 3 260 to 3 896. Every site stays at or under 46 % of the desktop cap and 60 % of the phone cap.

### Build time
Each site builds synchronously in one tick. The Phase 1 evidence (`phase-1.json`, M1 Max host, not a phone) shows about 2 ms per 1 000 lite triangles (avenida: 3 356 lite triangles, 8 ms). So `natal/mercado` on lite (7 204) should build in about 15 ms on the host; a class-S phone is several times slower. New gate: on the `phone-p` profile `state.buildMs` of every natal site is at most **40 ms** (twice the estimate; the number is a guard, the real value goes to the evidence).

### Bytes and memory
- Chunk: `dist/static/dressing-C9Dloo26.js` is 14 690 B raw and **6 290 B gzip -9** today (`gzip -9 -c`). The Phase 1 limit stays: **9 000 B** (the `dressing + kit + cortejo` cap of 14 000 B leaves the rest to Phase 8). v2 may add 2 710 B. After v2a the agent measures the chunk with the Chunk budgets command and extrapolates to v2c. If the projection passes 9 000 B the cuts go in this order: `rena`, the figures and sheep of `presepio`, the banca bow and garland, the potted pines. Each cut is written to the evidence.
- CPU geometry: `dressing.js` never calls `compactGeometry` or `releaseOnUpload` (`main.js` calls them for boot roots only). Kit geometry is non-indexed: **156 B per triangle** (measured). The worst phone case is one site of 7 204 triangles, about 1.1 MB; v2 adds at most 0.7 MB over today's `natal/avenida`. Releasing it is out of scope.

## Alternatives Considered

### A: generated models (Higgsfield, tripo)
Rejected. The credits are nearly spent, each GLB is at least one mesh per material (more calls than the dress caps allow), and they weigh 0.5-1 MB.

### B: photo textures
Rejected. The photos carry brands, signs and people. They would ship in the app.

### C: one site per item
Rejected. Not because each site costs calls (the caps hold whatever the count) but because of slot churn: two sites show on desktop and one on phone, a newcomer needs to be 60 m nearer, and each change is a synchronous build. Seven small sites would swap constantly.

### D: no new site (put everything in `natal/republica` and `natal/avenida`)
Rejected. At the praça `natal/avenida` is 271 m away and the Souto is 222 m away, so desktop shows republica + souto and never the avenida. A phone shows one site. The gate end of the market would never draw from the praça.

### E: lift `max` of `sitesNear` to 3 for the natal set
Rejected for v2. It changes the `sitesNear` contract and tests, and adds up to 2 calls. It is the way to show the wheel from the praça (Future Improvements).

### F: chalets as one instanced mesh
Rejected. It adds one draw call per site and a path the landmarks material may not support (instancing is unchecked). 22 merged chalets cost 3.4 k lite triangles and no call.

### G: text through a texture or glyph geometry
Rejected. A textured board needs a new material and a call per site; glyph geometry needs a font and `É`. D34 says `dress` shows no text.

## Non-Functional Requirements

- **Performance:** Budgets above. Boot time unchanged: the dressing chunk loads after `interactive`.
- **Accessibility and language:** no new text in the scene or the UI. No `data/learn.json` change, so `check:learn` and `check:pt` do not apply to v2.
- **Safety of the data:** `check:play3 --strict` fails the build on any bad row (rules 1-19).

## Risks and Limits

| # | Risk | Effect | Mitigation |
|---|---|---|---|
| R1 | The nearest find (`martelinho`) leaves 0.2 m of margin to the stage. | A move of the find fails rule 14. | The check runs in CI. Shrink the stage to 7.5 m (the tree gate then shows) and change the step-2 range. |
| R2 | Each site change is a synchronous build on the main thread. `buildMs` had no gate. | A hitch on a phone about 45 m and 190 m past the gate (CUJ 3). | The 40 ms guard (Build time). If it fails, split the largest site or build over two ticks (not in v2). |
| R3 | The chunk passes 9 000 B. | Phase 8 loses room. | Measure after v2a; cut order above. |
| R4 | 53 blockers at once on desktop near the praça and 69 at the avenida (was about 12). | Collider cost. | The collider reads one flat array per step; measure `walk` time at the avenida pose in v2b. |
| R5 | A moved prop was a claim. | Facts overstated. | New and moved rows are `claim: false` (Claims). |
| R6 | A pole stands where the ground slopes under it. | Floating or buried pole. | Each anchor levels on its own footprint; the skirt is 0.6 m; the `check-hud` base gates read both anchors. |
| R7 | Strings cross a poses' view. | A line across a probe shot. | The poses are re-derived and checked in v2b. |
| R8 | The wheel is invisible from the praça. | CUJ 1 is weaker than the photo. | Stated in CUJ 1. Future Improvements. |
| R9 | Pets: residents `pipoca` and `bobi` stand near the new solids. | Rule P5. | The table rows already keep 1.5 m from every home circle; `place-pets.mjs` runs in CI. |

## Future Improvements
- A sky layer: drone shapes (reindeer and sleigh, Santa, a title), searchlights, snow. It needs its own render design: a `Points` material, fog and depth rules, a place in `count()` and `state.sky`, new budget rows, a V source and a hud time pin. Reuse of the shared `play3-fx` cloud is the cheapest start.
- Text on props, after Phase 5 binds words by kind.
- Light sculptures, wheel night colours, carousel barriers and kiosk, house fence and snowy pines.
- A third shown site for the natal set (Alternative E) so the wheel shows from the praça.
- A continuous chalet market, probably instanced.
- Release CPU geometry of dressing meshes on phones.

## Detailed Implementation Plan

### Target files

| # | File | Change |
|---|---|---|
| 1 | `src/dressing-kit-kinds.js` | Add `palco-arvore`, `portico-mercado`, `festao`, `presepio`, `rena`. |
| 2 | `src/dressing-kit.js` | Five builders. Extend `banca` (board, bow, gable garland). `opts.span` for the two-anchor kinds, with the default of Technical Plan 2. `rena` reads `prop.coat` (`white` or `brown`, default `white`). |
| 3 | `src/dressing.js` | `build()`: two-anchor placement, per-anchor level base, two blockers, two `state.props` entries; `placement()` returns two entries per row. Header comment: still no text. |
| 4 | `src/dressing-core.js` | No new rule. Optionally one helper `anchorsOf(prop)` (A, and B when `dx2` is set). |
| 5 | `src/dressing-check.js` | Rule 19 (schema below). `propShape` becomes `propShapes` (one or two circles) for `placementViolations` and for `solids` (rules 13 and 14). `coat` enum on `rena`. Header "rules 1-19". |
| 6 | `data/dressing.json` | Rows of the Placement table; the new site; `_about`. |
| 7 | `scripts/dressing.test.mjs` | See Test edits. |
| 8 | `scripts/check-hud.mjs` | See Gate edits. |
| 9 | `scripts/place-pets.mjs` | P5 reads both anchors of a two-anchor row. |
| 10 | `perf/budgets.json` | Poses re-derived by the pose tool; limits unchanged. |
| 11 | `docs/specs/play-mobile-v3.md` | Part `dress`: kinds, table rows, rule 19, set `natal` table (five sites become six), the sky stays Phase 8. Correct two stale numbers of the Natal v2 look paragraph: the tree is 21.9 m from the fountain centre and 5.4 m clear of the rim (not 18 m and 1.7 m), and the site moved 8.7 m (not 5.9 m). Budgets: no row changes. |
| 12 | `docs/specs/natal-v2-reference.md` | Photo map; gaps table updated (no `tunel-luz`). |
| 13 | `docs/evidence/play-mobile-v3/natal-v2/` | Per checkpoint: tests, walk runs, hud json, screenshots, chunk bytes, `dropped.json`. |

`scripts/check-play3.mjs` needs **no change**: it imports `dressingErrors`, not `KINDS`, and reads `perf/budgets.json` poses. Its inputs change (new rows, rule 19), its code does not.

### Rule 19 (schema of two-anchor props)
`dx2` and `dz2` are numbers on a row of kind `festao` or `portico-mercado`, and on no other kind. `ry` is 0. The distance A-B is 4 to 20 m. Each anchor of a row with `solid_r` is a solid for rules 13, 14, 16, 17 and 18 and for P5. `coat`, when present, is `white` or `brown` and only on `rena`.

### Test edits (`scripts/dressing.test.mjs`)
- `TABLE` (L433-464): add the five rows and raise `banca` body desktop to 330. Builders are called as `BUILD[kind](body, bulbs, { kind, size }, { lite })`: the two-anchor builders must run with the default `span`.
- Bulb list (L464): `[0, 0, 0, 8, 12, 12, 16, 16, 22, 24, 48, 64, 536, 1200]` sorted. The "lite is half" check holds (all even).
- Skirt test (L~570): every new ground kind reaches -0.6 m (`festao` and the gate at both poles; `rena` through its legs).
- Slope test: add `palco-arvore`, `presepio`, `rena`; for two-anchor kinds, `dropB`.
- Data test (L409-423): sites `['natal/republica', 'natal/avenida', 'natal/municipal', 'natal/souto', 'natal/porta-nova', 'natal/mercado']`; the `every` check on `natal/avenida` props (`year 2026`, `when`) still holds; republica now holds tree, stage, carousel and gate, so `onProps(republica, NATAL, 20261210, 3) = [0]` (L190) becomes `[0, 1, 2, 3]`, and a new case at 20270107 gives `[0, 1]` (the carousel and the gate end with the market); `no "word"` stays.
- New: rule 19 fixtures (bad `ry`, `dx2` on a banca, span 3 m and 21 m, a missing `dz2`); a pole on a road fails rule 16, on a tree fails 17, in a building fails 18 (use the world mock of the rule 16-18 tests, about L584); two entries from `placement()` for a string; `coat`; the stage radius test against a find at 10.9 m; the real data passes rules 1-19.
- `scripts/pets.test.mjs` L258: `find(p => p.solid_r === 7)` still finds the tree (the stage is 8.2). No change expected; run it.

### Gate edits (`scripts/check-hud.mjs`, state `dress-natal`)
The path is `window.__braga.play3.dressing.state` (`props[].kind`, `sites`, `siteTris`, `buildMs`), not `__braga.dressing`. Mesh names are per site (`dress-<site id>`).
- Step 1 (L3620): desktop `draw.calls` 2 to 4 still holds; phone 2. No row of `PLAY3_SITES_ROW` or `PLAY3_SITE_TRIS` changes.
- Step 2 (L3653): the range 7-8 m becomes 8-9 m.
- Step 4 (L3680): the loop reads `sites` from the data, so `natal/mercado` is covered: shown, lights visible, `siteTris` under the cap, base gates. Add per site: the kinds in `state.props` equal the data's on-props (count by kind). Add on the `phone-p` profile: `buildMs <= 40`.
- Step 5 (L3724): the placement loop and the step-out test include every anchor (76 entries, 14 today, so 62 more `ok` lines); the step-out test covers the stage, tree, carousel, wheel, rink and the gate ends.
- Step 6 (L3813): the `market` shot stays at `natal/avenida`; add shots `gate` (from the praça, looking east), `tunnel` (from the first X pair) and `garden` (the nativity scene) from the poses of the placement table.
- L3606-3609 (`treeWaived`) and the "dress shows no text" assertion (L3411) need no change.
- L3521-3541 (pets): the 1.5 m gap now sees 76 solids; it must still pass (the table rows were checked against it).
- The new hour pin (21:30 drone check of Rev. 2) is gone with the sky.

### Other gates
`scripts/place-pets.mjs` and `data/pets.json`: no resident moves (checked: every table row keeps at least 1.5 m from every home circle). `docs/evidence/play-mobile-v3/phase-1.json` (read by the hud for `hero_waivers`) is unchanged.

## Phases and checkpoints
One session and one PR per phase.

### v2a: engine, stage, gate, carousel move
Code: the two-anchor mechanism (items 3, 4, 5, 9), builders `palco-arvore` and `portico-mercado`, kinds, tests. Data: stage, gate, carousel moved (the avenida row removed).
**Checkpoint A (all must pass):** `npm test`; `node scripts/check-play3.mjs --strict`; `check-hud --states dress-natal --sizes phone-p,desktop --langs en,pt,ru`; `check-walk` at both poses with delta 0 calls and the triangle numbers of the per-site table for republica; the chunk measured and extrapolated (R3); screenshots of the stage, the gate and the carousel read and compared with photos 41, 47, 58. If the extrapolation passes 9 000 B, cut now.

### v2b: chalets, festoons, tunnel
Code: `festao`, the banca extension. Data: the site `natal/mercado` (14 chalets, 12 tunnel strings, 2 festoons) and the 6 festoons of `natal/avenida`.
**Checkpoint B:** Checkpoint A again; the pose tool re-run (R7); `buildMs` on `phone-p` at most 40 ms; walk runs at both poses (delta 0 calls; praça desktop +12 006 triangles at most); screenshots at night of the tunnel and the chalet rows, compared with photos 50, 58.

### v2c: nativity scene, house move, reindeer
Code: `presepio`, `rena`. Data: the nativity scene, the house moved into `natal/mercado`, four reindeer; the house row leaves `natal/avenida`.
**Checkpoint C:** Checkpoint B again; `npm run verify`; the owner's ship-look on a phone (the places, the claim split, the missing wheel from the praça); `docs/specs/play-mobile-v3.md` and `natal-v2-reference.md` updated; `claude-progress.md` and `feature_list.json` updated.

## Verification Plan
1. `npm test`, `npm run verify`, `node scripts/check-play3.mjs --strict`.
2. Walk budget at each pose of the Baselines table, same command, with the new data: calls within the baseline (delta 0), triangles as the per-site table.
3. `node scripts/check-hud.mjs --states dress-natal --sizes phone-p,desktop --langs en,pt,ru --json /tmp/hud.json`.
4. Screenshots, day and night, each read and compared with the photo of the same view:

   | View | Photos |
   |---|---|
   | Tree on its stage, carousel | 58, 47 |
   | Gate and promenade east | 41 |
   | Tunnel, chalets, strings | 50, 58 |
   | Nativity scene, house, reindeer | 50, 51 |

5. `node scripts/check-offline.mjs` and `node scripts/check-photo-slow.mjs`: unchanged.
6. `node scripts/place-pets.mjs` check mode (P5) and `node --test scripts/pets.test.mjs`.
