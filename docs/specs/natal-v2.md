# Natal dressing v2: the square as it really stands

* **Author:** Timur Isachenko
* **Date:** 2026-12-02
* **Status:** Rev. 4 — accepted after 2 EGM rounds (round 1: 5 Blockers, 9 Majors; round 2: 0 Blockers, 10 Majors; all resolved)
* **Predecessor:** `docs/specs/natal-v2-reference.md` (owner photos, 2026-12-02)
* **Reports:** `goldfish_review_report-natal-v2-r1.md` and `goldfish_review_report-natal-v2-r2.md` (the resolution log is at the end of each)

## Changelog

| Rev. | Commit | What changed |
|---|---|---|
| 1 | `3c3e6be` | Sketch. |
| 2 | `d8fc6f5` | EGM template: CUJs, plan, alternatives, per-file plan. |
| 3 | `1504385` | Text on props, `prop.word`, the `learn.json` edit, the sky and the `tunel-luz` kind are cut. The site model is stated as the code has it, with one new site (`natal/mercado`). Strings and the gate are one mechanism (two-anchor props, rule 19). The stage is sized from the data. The baselines are measured. A placement table, a triangle table, a claim table, the test list, risks and three phases are added. |
| 4 | this | Round 2. Triangle caps and site totals are recomputed from the parts of each builder (new Parts and extents table). The walk gate names its one expected FAIL and one `perf/budgets.json` rule, and lists pose-to-site distances. Every test that breaks is listed with its new assertion, split by phase so each phase ends green. The stage row, the second-anchor state entry, the check-hud counts, the step-out rule and the screenshot poses are written out. |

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
2. New kinds: `palco-arvore`, `portico-mercado`, `festao`, `presepio`, `rena`. The kind `banca` gains a red name board, a bow and a garland on its ridge. All colour, no text.
3. At night the new bulbs light inside the set's `lights` window (17:30-08:00), through the existing lights mesh.
4. The `dress` caps of the Budgets table do not move: at most 4 calls on desktop and 2 on phone, at most 30 000 / 12 000 triangles per site. At the two probe poses the dressing's own draw count (the `play3 draw` line of `check-walk`) equals the baseline: 4 calls on desktop and 2 on phone (Budgets, Calls).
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
- No edit of `perf/budgets.json` (Budgets, Calls).

## Open Questions

| Question | Default taken |
|---|---|
| Where is the real ice rink? | Keep the Praça do Município. |
| Does the Turismo building exist as a model? | No. `data/landmarks.json` has no such landmark. The carousel place comes from free paved ground (placement table), not from the Turismo corner. |
| Is a moved prop still a claim? | No. Moved and new rows are `claim: false` (Claims below). The owner may overrule at ship-look. |
| Do stall words need data now? | No. They wait for Phase 5. |
| Is a market that starts 25 m from the Congregados church acceptable? | Yes. It follows the real layout. Rule 9 binds `claim: true` rows only, and rules 16-18 pass against the church outline (Claims below). The owner may overrule at ship-look. |

## Critical User Journeys (CUJs)

The site model decides what a player sees. Facts from the code (`src/dressing-core.js` `sitesNear`, `src/dressing.js` `tick`):

- At most **2 sites** show on desktop and **1** on `lite` (phone). A site joins only within 350 m (`SITE_NEAR_M`) and drops beyond 450 m.
- A newcomer replaces the farthest shown site only when it is **60 m nearer** (`SWAP_M`). It is a swap hysteresis, not a size limit.
- One site builds per 1 s tick, synchronously, on the main thread.
- A site costs at most 2 draw calls (body, and lights at night). So `dress` costs at most 4 calls on desktop and 2 on phone, whatever the site count.

Sites after v2 and their distances (metres, computed from the data): `natal/republica` (tree) to `natal/mercado` 141; `natal/mercado` to `natal/avenida` 130; `natal/republica` to `natal/souto` 222; `natal/mercado` to `natal/souto` 362 (never joins there). The walks below were simulated with `sitesNear` on the real site origins, in 0.5 m steps along the promenade axis.

### CUJ 1: Walk into the market at night (desktop)
At 21:00 on 15 December the player starts on the praça at the `praca-republica` landmark point. That point is 8.7 m from the `natal/republica` origin, 149 m from `natal/mercado` and 215 m from the Souto. A cold start fills both slots with the two nearest sites, republica and mercado. The Souto never builds. The player sees the tree lit on its red stage and the carousel lit gold. The gate stands 49 m east of the tree and, beyond it, the crossed strings over the first stalls. About 117 m past the gate (166 m from the tree) the `natal/avenida` site replaces `natal/republica` and the wheel appears. **The wheel is not visible from the praça**: its site is 279 m from the start point, and the two nearest sites hold both slots.

### CUJ 2: Find the nativity scene by day
At noon the player walks the promenade under the strings, sees the chalet rows with red boards and, on the north side, the railing, the stable with its figures and sheep, and the Pai Natal house with four reindeer. All of it is in `natal/mercado`.

### CUJ 3: Phone
A phone shows the **nearest site only**. Walking east it shows: the stage, tree, carousel and gate (`natal/republica`) until 52 m past the gate; then the strings, chalets and nativity scene (`natal/mercado`); from 187 m past the gate, the wheel and its chalets (`natal/avenida`). Each change is one synchronous build (Risks R2). The first swap happens as the walker leaves the first X pair of the tunnel (the pair stands 44 to 51 m past the gate). The gate drops 3 m behind them, and the tunnel ahead is built at once: its strings pop in. Strings and chalets draw half their bulbs. No call is added.

## Technical Plan (Architecture)

```
data/dressing.json (set natal: sites -> props; lights)
   -> dressing-core.js (setsAt, onProps, lightsOn, propAt, sitesNear, levelBase)
   -> dressing.js (per shown site: body Kit mesh + bulb Kit mesh; blockers; lights toggle)
   -> dressing-kit.js BUILD[kind](body, bulbs, prop, { lite, drop, span })
dressing-check.js (rules 1-19) <- scripts/check-play3.mjs, scripts/dressing.test.mjs
```

### 1. New kinds are Kit builders
Each writes into the two Kits of its site. No new mesh, material, texture or call. Colours are `PALETTE` ids (red is `flowerRed`, timber is `earth`, straw is `sand`). No new body part uses `gold`, `glass` or `window`, so every body vertex keeps emit 0 (the test at L475 of `dressing.test.mjs`). Section 6 gives the parts and the reach of each kind.

### 2. Two-anchor props (`festao`, `portico-mercado`)
A prop with `dx2`, `dz2` stands on two ground points. Rule 19 allows `dx2`/`dz2` on these two kinds only.

- **Frame.** `dx, dz` is anchor A. `dx2, dz2` is anchor B. Both are in the **site frame** of `propAt` (+z along `heading_deg`, +x to its right). `ry` must be 0 and is ignored.
- **Placement in `dressing.js` `build()`.** For each anchor the code takes the drawn ground under its footprint, as it does today for one point:
  ```
  a = put(site, prop)                                        // { x, z } scene units
  b = project(...propAt(site, { dx: prop.dx2, dz: prop.dz2 }, LAT0))
  for each anchor i in [a, b]:
    shape_i = { x: i.x, z: i.z, r: prop.solid_r * S }
    { top: y_i, dropM: drop_i } = levelBase(footprintPoints(shape_i, i).map(([x, z]) => walk.standAt(x, z).y), S)
  span = { len: hypot(b.x - a.x, b.z - a.z) / S, dy: (y_B - y_A) / S, dropB: drop_B }   // metres
  Kit frame: origin (a.x / S, y_A / S, a.z / S), turn ry_kit = atan2(-(b.z - a.z), b.x - a.x)
  BUILD[kind](body, bulbs, prop, { lite, drop: drop_A, span })
  ```
  Local +x runs from A to B and local +z is the front. Default `span` for unit tests: `{ len: 18, dy: 0, dropB: 0 }`. A row without `dx2` gets no `span` and runs as today.
- **Front direction.** The front (+z) is the side the row faces. For a row where B has the larger `dx` than A, the line A to B runs to the right of the heading (south at heading 82) and the front faces back along the heading (west). The gate has A at dx -3 and B at dx 9, so its front faces west, toward the praça and the tree. To face the other way, swap A and B. `festao` is the same on both sides.
- **Poles are solid.** `solid_r` on the row is the radius of **each** anchor. `dressing.js` installs two blockers (`walk.addBlocker`, one per anchor) and `placement()` returns two entries, A then B, with the same `x, z` as the blockers.
- **Second-anchor state entry.** `state.props` holds two entries per two-anchor row, A then B, with the same `site` and `kind`:
  - A: `{ site, kind, x: a.x, z: a.z, y: y_A, dropM: drop_A }` (as today).
  - B: `{ site, kind, x: b.x, z: b.z, y: y_B, dropM: drop_B }`. B has its own ground height and skirt. It never reuses the Kit's `y` or `drop`; on a slope it would fail `worst <= 0.1`.

  The base gates of `check-hud` (`worst`, `poke`, `skirt`, `kitY`) read each anchor as before: `play3Read` finds the entry's circle in `placement()` by `site`, `kind`, `x`, `z`. Wires and gate beams are not solid (they hang 2.7 m or more above the ground).
- **`festao`.** Two steel poles, 6.0 m above their own bases, each reaching 0.6 m (+ its own skirt) below its base. One wire between the pole tops on a parabola, sag 0.6 m: `y(u) = 6 + dy*u - 4*0.6*u*(1-u)`, `u` from 0 to 1, 8 wire boxes (4 on `lite`). Bulbs: `n = 2*round(len / 1.6)` (always even), the j-th at `u = (j+0.5)/n`, 0.1 m below the wire. On `lite` the bulb is kept when `j` is even: exactly `n/2`. Span `len` is 4 to 20 m (rule 19), so `n` is at most 26. At 17 m (avenida and mercado strings) and 18.39 m (tunnel rows) `n` is 22: 17 / 1.6 = 10.6 and 18.39 / 1.6 = 11.49 both round to 11 and 18 / 1.6 = 11.25 gives 11.
- **Tunnel.** Six pairs of `festao` rows. Pair j has stations `z0` and `z0 + 7` (`z0 = -48 + 14 j`). Row A runs from the left pole at `z0` to the right pole at `z0 + 7`. Row B runs from the right pole at `z0` to the left pole at `z0 + 7`. Each row is 18.39 m long. The two wires cross in an X over the promenade, as in the municipal aerial shot (photo 58). They sag alike and meet at one point, 5.4 m up; two thin boxes that cross at a point do not fight for the same pixels, so this is intended. The nearest bulb of a row is 0.3 m from the other wire, more than the bulb radius of 0.2 m. Pairs do not share poles.
- **`portico-mercado`.** Anchors 12 m apart across the promenade (the gate is 12 m wide). Each end has two posts at local z of plus and minus 1.2 m, so `solid_r` is 1.6 at each anchor. Between the ends the walker passes freely. The truss stays level, 4.2 m above the base of A; the posts of B run from B's own base up to the same height. Details in section 6.

### 3. `palco-arvore` (the stage)
A red drum on the tree (same `dx, dz`), visible radius 7.8 m, top at 0.4 m above the level base, with a white band on its rim and two low steps on its +z side (`ry: 0`, facing the promenade). 24 bulbs on the rim (12 on `lite`). Walkers cannot step on it.

- **Solid.** `solid_r` is 8.2. The tree keeps its own `solid_r` 7 (the two blockers share a centre; the stage is the outer one). A walker stops with the body edge on the 8.2 circle, so the feet stop 0.4 m short of the drum edge (an apron of bare ground, filled by the steps on the +z side). Every visible part, the steps included, stays inside the 8.2 circle (section 6).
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

`natal/mercado` is **appended** to `sites`, after `natal/porta-nova`: the indices `sites[1]` of existing tests stay valid, and `sitesNear` ties keep the document order. Within `natal/republica` the order is tree (0), stage (1), carousel (2), gate (3), so the tests that read `props[0]` keep the tree. The new site stands 130 m from `natal/avenida` along the promenade axis (82 degrees). Its props span 110 m, so the culling sphere stays under 150 m. Nothing in `sitesNear`, `SITE_NEAR_M` or `SWAP_M` changes.

### 5. Claims and sources (rule 5, rule 9, rule 6)
- The `natal-braga` quote places the market, the house and the carousel on the Avenida Central. The photos place the carousel on the praça and the stalls in rows the quote does not state.
- Unchanged rows (tree, 8 chalets, wheel on `natal/avenida`) keep `claim: true`.
- **Every new or moved row is `claim: false`** with `source: "natal-braga"`, and rests on `sources_for_streets` (`natal-braga`): the festival and its market exist. It never backs the look or the exact place.
- **Rule 9 does not see these rows.** Rule 9 checks `claim: true` rows only; a `claim: false` row bypasses it. The market stands close to the Congregados church. Measured from the church centre on 2026-12-02: the stalls of `natal/mercado` are 27.6 to 46.2 m away, the nearest solid (a tunnel pole) is 25.2 m, and the nearest anchor A of `natal/avenida` is 104.2 m (a festoon pole at dz -53; 98.6 m counting anchor B). The nearest `claim: true` row is 131 m away. A stall 27 m from a church is intended: it is the real layout. Rules 16-18 give 0 violations for every anchor against the world of `scripts/dressing-world.mjs`, which holds the church outline.
- Moved: `carrossel` and `casa-pai-natal` change from `claim: true` to `claim: false`. Rows with a full date in `when.day` need `year` and `source` (rule 6), so every new dated row also carries `year: 2026`. The stage has no `when`, so it needs no `year`.
- `_about` of `data/dressing.json` says this, and its list of rules reads "rules 16-19".

### 6. Parts and extents of the new parts
Sizes are in metres in the Kit frame (origin on the ground, +z front, `box(w, h, d)`). Cylinders use 24 sides (12 on `lite`) unless stated. A `box` or `segment` is 12 triangles; a cylinder is 4 per side; an `ico` of detail 0 is 20; a cone of 12 sides is 24. **Reach** is the largest horizontal distance, from its own anchor, of any vertex lower than 2.5 m above the base. Parts above 2.5 m hang over the walker's head and are not blocked, so rules 13, 14 and 16-18 and the blockers need no more. The reach must be at most `solid_r` for every new kind. A unit test checks it (Test edits, v2a).

| Kind | `solid_r` | Parts (desktop; `lite` change in brackets) | Reach |
|---|---|---|---|
| `palco-arvore` | 8.2 | drum `cyl` r 7.8 from -0.6 (+drop) to 0.4, `flowerRed` (12 sides); rim band `cyl` r 7.82, y 0.26 to 0.42, `white` (12 sides); step 1: box 3.0 wide, top 0.15, z 7.7 to 8.05; step 2: box 3.0 wide, top 0.28, z 7.4 to 7.7; 24 bulbs at r 7.6, y 0.6 (12) | drum 7.8, band 7.82, step corner 8.19 |
| `portico-mercado` (per end, at x = 0 and x = 12) | 1.6 | 2 posts 0.4 x 4.8 (+drop) x 0.4 at z +-1.2, `earth`; 1 end beam 0.4 x 0.3 x 2.8 at y 4.2; 1 potted pine (pot `cyl` r 0.45, 6 sides, 0.5 high; cone r 0.75, 1.9 high, 12 sides; desktop only) | post corner 1.41, pine 0.75 |
| `portico-mercado` (the span) | | per face (z +-1.2): tie beam 12.8 long at y 4.2; 2 rafters from (-0.4, 4.2) to (6, 7.0) to (12.4, 4.2); king post 2.8 high at x 6; garland tubes (2 `segment`s 0.3 thick, `foliageDark`) along the rafters; bow (2 boxes 0.35 x 0.2 x 0.06 turned plus and minus 0.5 rad; 1 box on `lite`); red board 2.0 x 0.55 x 0.06 at y 5.0 to 5.55 with a `white` band 2.0 x 0.1 x 0.07 (no band on `lite`). One ridge purlin 0.2 x 0.2 x 2.6 at (6, 7.0). 16 bulbs, 4 per garland tube at `(j+0.5)/4` of its length (8) | rafter ends at 1.36; all else above 4.2 m or mid-span |
| `festao` (per pole) | 0.35 | `cyl` r 0.12 (top) and 0.16 (base), 8 sides (6 on `lite`), from -0.6 (+its skirt) to 6.0, `steel` | 0.16 |
| `festao` (the span) | | 8 wire boxes 0.04 thick, `iron` (4); `n` bulbs (`n/2`) | wire and bulbs above 5 m |
| `presepio` | 4.0 | platform box 6.0 x 5.0, from -0.6 (+drop) to 0.3, `sand`; 4 rails 0.08 square at y 1.0 on the platform edge, `wood`; 8 rail posts 0.1 x 1.1 x 0.1 (4 on `lite`); stable: 4 posts 0.2 x 2.6 x 0.2 at (+-1.6, +-0.9), roof of 2 `segment`s 0.3 thick (`sand`) peaking at 3.2; 8 figures (`cyl` r 0.2, 6 sides, 1.0 high, plus `ico` r 0.15; 4 on `lite`); 6 sheep (box 0.5 x 0.35 x 0.3 plus `ico` r 0.15; 3); garland strip 6.0 x 0.1 x 0.1 on the front rail (`foliageDark`); 12 bulbs on the front rail, every 0.5 m (6) | platform corner 3.91, rail posts 3.91 |
| `rena` | 0.9 | body 0.4 x 0.5 x 1.1 (z +-0.55) at y 0.6; neck box 0.18 square, z 0.5 to 0.68, y 1.0 to 1.5; head 0.18 x 0.2 x 0.32 at z 0.56 to 0.88; 4 legs 0.08 square at (+-0.14, +-0.4) from -0.6 (+drop) to 0.7 (2 wide legs on `lite`); 2 antlers (`segment`s) from (+-0.05, 1.5, 0.6) to (+-0.25, 1.9, 0.7). Coat: `white` or `earth` for the body, neck and head | head 0.88, antlers 0.74 |
| `banca` (added) | 1.8 | name board 1.6 x 0.4 x 0.06, `flowerRed`, y 3.05 to 3.45 on the ridge; bow: 2 boxes 0.35 x 0.2 x 0.06 at the ridge (not on `lite`); garland box 3.4 x 0.12 x 0.12, `foliageDark`, at the ridge. No new bulb | all above 3.0 m, inside the existing roof box (x within 1.7, z within 1.4 of the centre) |

The roof of the existing `banca` already reaches 2.17 m at its corners, past `solid_r` 1.8. v2 does not change that. The new `banca` parts add no reach.

## Placement table

Computed on 2026-12-02 with `scripts/dressing-world.mjs` (rules 16-18), the festas finds and mission people (rule 14), and the pet residents (P5). All 64 anchors and solids below pass. A second check on 2026-12-02 expanded every two-anchor row into its anchors on a temporary copy of the data and ran `dressingErrors` with the real world, the three probe poses, finds and people: 0 errors in rules 1-18. `dx` is to the right of the heading (south at 82 degrees), `dz` along it (east). Every new or moved row has `claim: false` and `source: "natal-braga"`. Every row except the stage also has `year: 2026` and `when: { day: { from: "start", to: "2027-01-06" } }` (the market window of the source). The stage has no `when`.

The stage row in full:
```json
{ "kind": "palco-arvore", "dx": 0, "dz": 0, "ry": 0, "solid_r": 8.2, "claim": false, "source": "natal-braga" }
```
The gate row in full (a two-anchor row):
```json
{ "kind": "portico-mercado", "dx": -3, "dz": 49, "dx2": 9, "dz2": 49, "ry": 0, "solid_r": 1.6, "claim": false, "source": "natal-braga", "year": 2026, "when": { "day": { "from": "start", "to": "2027-01-06" } } }
```

| Site | Kind | dx, dz (A) | dx2, dz2 (B) | ry | solid_r | Count and rule |
|---|---|---|---|---|---|---|
| republica | `palco-arvore` | 0, 0 | | 0 | 8.2 | 1 |
| republica | `carrossel` | 14, 39 | | 0 | 4.5 | 1, moved from avenida |
| republica | `portico-mercado` | -3, 49 | 9, 49 | 0 | 1.6 | 1, 12 m across at 49 m east of the tree; front faces west (the praça) |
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
- **North garden.** The free ground lies between the carriageway (about 33 m north of the axis) and a tree row (about 13 m north). The nativity scene, house and reindeer stand 16 to 25 m north. The nativity scene faces south (`ry` 90 turns the front to heading 172), toward the promenade.
- **Poses.** `perf/budgets.json` is **not edited**, and the poses stay: `praca-republica` is 70 m south of the axis and `avenida-central` is on it at 55 m west of the `natal/avenida` origin. Rule 13 holds on the full data (the check above); the nearest new solid to the avenida pose, a pole of the string at dz -53, is 8.7 m away. If a later data change breaks rule 13, re-derive the pose with `check-walk.mjs --pose-search`, edit `walk.sites` only, and say why in the `_doc` of that file, in its own commit. Limits never change (Budgets, Calls).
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

The `play3` triangle numbers equal the sum of the measured per-kind triangles (below), so the model is exact. Rev. 2 quoted "293 now" and "139 now": no file or run gives them, and they are dropped.

Cross-check with the committed evidence, `docs/evidence/play-mobile-v3/phase-4-rev52-walk-*.txt` (an older build). At the praça pose it shows 191 frame calls on desktop (ours 195) and the same `play3` triangles (14 248 and 5 988). At the avenida pose it shows 5 `play3` calls and 17 552 triangles on desktop (phone 3 and 3 548): one call and 288 triangles more than our baseline. Our baseline is the reference; the extra layer in the old build is not identified. Phone frame calls there are higher (100 and 106) for the same reason: the served `dist/` is a different build.

**One FAIL line is expected and ignored.** The baseline run prints `FAIL budget phone: scene is broken (calls p50 78 < floor 79)` at the `praca-republica` pose. The floor `minCalls` 79 of `perf/budgets.json` was set from the 13 May walk start, and the current `main` draws fewer calls. It was failing before v2, and fixing it is not part of v2 (Noticed, not touched). The checkpoints name this line; any other FAIL line fails them.

### Calls
`dress` is capped by the number of shown sites, not by the number of sites in the data: at most 2 calls per site, 2 sites on desktop, 1 on phone. v2 adds no mesh, so **the delta at both poses is 0 calls**. The owner allowance of +16 desktop and +10 phone stays as a ceiling and v2 uses none of it. The cap row `dress sites` (4 desktop, 2 phone, 60 000 and 12 000 triangles) does not change; `PLAY3_SITES_ROW` and `PLAY3_SITE_TRIS` in `check-hud.mjs` stay.

**What "delta 0" means.** The `play3 draw` line of `check-walk` (the dressing's own count) at the same pose and profile equals the baseline: 4 calls on desktop, 2 on phone, at both poses. The baseline ran on the `dist/` of `main` and a checkpoint runs on the `dist/` of the branch, with the same command, machine, date and time arguments. The two builds differ in the dressing chunk and data (the branch has no other change), so the `play3 draw` line compares like with like. The frame calls p95 carry other layers (the evidence builds differ by 22 calls on phone); they are read for the record and gated only by the `perf/budgets.json` limits.

**`perf/budgets.json` is not edited by v2** (poses and limits stay; Placement table, "Poses").

**Which sites show at each pose.** Distances in metres from the pose to each site origin (computed from `perf/budgets.json` and the site origins), and what `sitesNear` shows after the walk's teleport from the walk start (where `natal/porta-nova` and `natal/municipal` are shown):

| Pose | republica | mercado | avenida | souto | Desktop shows (baseline in brackets) | Phone shows |
|---|---|---|---|---|---|---|
| `praca-republica` | 75.0 | 143.9 | 265.1 | 236.4 | republica + mercado (republica + souto) | republica |
| `avenida-central` | 216.2 | 75.0 | 55.0 | 436.2 | avenida + mercado (avenida + republica) | avenida |

At the praça pose `natal/municipal` (436 m) stays shown, `natal/republica` joins the free slot, and `natal/mercado` (143.9 + 60 <= 436.4) replaces `natal/municipal`. At the avenida pose `natal/municipal` is 624 m away and drops, so both slots fill. The delta 0 holds because mercado displaces the Souto (praça) and the tree site (avenida), each of which cost 2 calls. A unit test runs `sitesNear` on the real data and checks this table (Test edits, v2b).

**Expected `play3 draw` per checkpoint** (desktop triangles, phone triangles; upper bounds from the caps below; calls are 4 and 2 at every pose):

| Checkpoint | `praca-republica` | `avenida-central` |
|---|---|---|
| Baseline | 14 248 / 5 988 | 17 264 / 3 260 |
| A (v2a) | 16 102 / 7 130 | 18 234 / 2 688 |
| B (v2b) | 24 606 / 7 130 | 18 016 / 4 056 |
| C (v2c) | 26 022 / 7 130 | 19 352 / 3 976 |

### Triangles per kind
Measured today with `Kit` (script in this review; primitives: box 12, `cyl` 12 sides 48, `cyl` 24 sides 96, `segment` 12, `ico` detail 0 20, bulb 8). Current builders are far under the Rev. 5 targets of `play-mobile-v3.md`. Caps below are for the unit-test `TABLE`: body desktop / lite, bulbs (octahedra) desktop / lite. A bulb is 8 triangles. The test compares `body + lights mesh` with `body cap + 8 x bulbs`, so the two lit panels of a `banca` (24 triangles, in the lights mesh) count against its body cap.

| Kind | Measured now, total, desktop / lite | New cap, body d / l (parts, from section 6) | Bulbs d / l | Total cap d / l |
|---|---|---|---|---|
| `arvore-natal` | 11 804 / 5 988 | unchanged | | |
| `banca` | 384 / 228 (body 264 / 156, lights mesh 120 / 72) | 340 / 210 (was 300 / 200); body + panels now 288 / 180, plus board 12, bow 24 (desktop only), garland 12 = 336 / 204 | 12 / 6 | 436 / 258 |
| `carrossel` | 884 / 572 | unchanged | | |
| `roda-gigante` | 1 424 / 784 | unchanged | | |
| `casa-pai-natal` | 80 / 80 | unchanged | | |
| `palco-arvore` | | 230 / 130 (216 / 120) | 24 / 12 | 422 / 226 |
| `portico-mercado` | | 420 / 280 (420 / 276) | 16 / 8 | 548 / 344 |
| `festao` (default span 18 m) | | 170 / 100 (160 / 96) | 22 / 11 | 346 / 188 |
| `presepio` | | 800 / 480 (784 / 464) | 12 / 6 | 896 / 528 |
| `rena` | | 110 / 84 (108 / 84) | 0 | 110 / 84 |

The `lite` cap of `palco-arvore` holds because its two cylinders have 12 sides (48 triangles each), not 24. The `lite` cap of `festao` holds because its poles have 6 sides (24 each). The `lite` banca drops the bow and keeps the board and the garland. Board, bow and garland carry no bulb.

Per site, desktop / lite, from the caps (limit 30 000 / 12 000):

| Site | Contents | Desktop | Lite |
|---|---|---|---|
| `natal/republica` | tree 11 804 / 5 988, stage 422 / 226, carousel 884 / 572, gate 548 / 344 | 13 658 | 7 130 |
| `natal/mercado` | 14 chalets 6 104 / 3 612, 12 tunnel strings 4 152 / 2 256, 2 festoons 692 / 376, nativity scene 896 / 528, house 80 / 80, 4 reindeer 440 / 336 | 12 364 | 7 188 |
| `natal/avenida` | 8 chalets 3 488 / 2 064, wheel 1 424 / 784, 6 festoons 2 076 / 1 128 | 6 988 | 3 976 |

At the praça pose desktop the `play3` triangles go from 14 248 to 26 022 (+11 774, +0.6 % of the 1.89 M frame). On phone from 5 988 to 7 130 (+1 142, +0.2 % of 0.66 M). At the avenida pose desktop from 17 264 to 19 352 (avenida + mercado, +2 088), phone from 3 260 to 3 976 (+716). The largest site is 13 658 on desktop (45.5 % of the cap) and 7 188 on phone (59.9 % of the cap).

### Build time
Each site builds synchronously in one tick. The Phase 1 evidence (`phase-1.json`, M1 Max host, not a phone) shows about 2 ms per 1 000 lite triangles (avenida: 3 356 lite triangles, 8 ms). So `natal/mercado` on lite (7 188) should build in about 15 ms on the host; a class-S phone is several times slower. `state.buildMs` holds only the latest build and is measured on the host, whatever the viewport (`phone-p` sets the viewport, not the CPU). New gate: on the `phone-p` profile, where one site shows, `state.buildMs` read right after each natal site shows is at most **40 ms** (about twice the estimate). It is a regression tripwire, not a phone measure; the real value goes to the evidence. On desktop the value is logged and not gated.

### Bytes and memory
- Chunk: `dist/static/dressing-C9Dloo26.js` of the main checkout (`~/Dev/braga-3d/dist/`; this worktree has no `dist/`) is 14 690 B raw and **6 290 B gzip -9** (`gzip -9 -c`), measured 2026-12-02. The Phase 1 limit stays: **9 000 B** (the `dressing + kit + cortejo` cap of 14 000 B leaves the rest to Phase 8). v2 may add 2 710 B. After v2a the agent builds the branch, measures the chunk with the Chunk budgets command and extrapolates to v2c. If the projection passes 9 000 B the cuts go in this order: `rena`, the figures and sheep of `presepio`, the banca bow and garland, the potted pines. Each cut is written to the evidence.
- CPU geometry: `dressing.js` never calls `compactGeometry` or `releaseOnUpload` (`main.js` calls them for boot roots only). Kit geometry is non-indexed: **156 B per triangle** (measured). The worst phone case is one site of 7 188 triangles, about 1.1 MB; v2 adds at most 0.6 MB over today's `natal/avenida`. Releasing it is out of scope.

## Alternatives Considered

### A: generated models (Higgsfield, tripo)
Rejected. The credits are nearly spent, each GLB is at least one mesh per material (more calls than the dress caps allow), and they weigh 0.5-1 MB.

### B: photo textures
Rejected. The photos carry brands, signs and people. They would ship in the app.

### C: one site per item
Rejected. Not because each site costs calls (the caps hold whatever the count) but because of slot churn: two sites show on desktop and one on phone, a newcomer needs to be 60 m nearer, and each change is a synchronous build. Seven small sites would swap constantly.

### D: no new site (put everything in `natal/republica` and `natal/avenida`)
Rejected. From the tree `natal/avenida` is 271 m away and the Souto is 222 m away, so desktop shows republica + souto and never the avenida. A phone shows one site. The gate end of the market would never draw from the praça.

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
| R2 | Each site change is a synchronous build on the main thread. `buildMs` had no gate. | A hitch on a phone about 52 m and 187 m past the gate (CUJ 3). | The 40 ms tripwire (Build time). If it fails, split the largest site or build over two ticks (not in v2). |
| R3 | The chunk passes 9 000 B. | Phase 8 loses room. | Measure after v2a; cut order above. |
| R4 | 53 blockers at once on desktop near the praça and 69 at the avenida (was about 12). | Collider cost. | The collider reads one flat array per step; measure `walk` time at the avenida pose in v2b. |
| R5 | A moved prop was a claim. | Facts overstated. | New and moved rows are `claim: false` (Claims). |
| R6 | A pole stands where the ground slopes under it. | Floating or buried pole. | Each anchor levels on its own footprint; the skirt is 0.6 m; the `check-hud` base gates read both anchors. |
| R7 | A string passes over a probe view. At the avenida pose the string at dz -53 hangs 2 m ahead of the walker and 6 m up. | A line across the `market` screenshot. | The poses stay (rule 13 passes). Checkpoint B reads the `market` shot at that pose. |
| R8 | The wheel is invisible from the praça. | CUJ 1 is weaker than the photo. | Stated in CUJ 1. Future Improvements. |
| R9 | Pets: residents `pipoca` and `bobi` stand near the new solids. | Rule P5. | The table rows already keep 1.5 m from every home circle; `place-pets.mjs` reads both anchors (item 9) and runs in CI. |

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
| 1 | `src/dressing-kit-kinds.js` | Add `palco-arvore`, `portico-mercado` (v2a), `festao` (v2b), `presepio`, `rena` (v2c). |
| 2 | `src/dressing-kit.js` | Five builders and the `banca` extension (v2b), by the parts of section 6. `opts.span` for the two-anchor kinds, with the default of Technical Plan 2. `rena` reads `prop.coat` (`white` or `brown`, default `white`). |
| 3 | `src/dressing.js` | `build()`: two-anchor placement, per-anchor level base, two blockers, two `state.props` entries (Technical Plan 2); `placement()` returns two entries per row. Header comment: still no text. |
| 4 | `src/dressing-core.js` | No new rule. Optionally one helper `anchorsOf(prop)` (A, and B when `dx2` is set). |
| 5 | `src/dressing-check.js` | Rule 19 (schema below). `propShape` becomes `propShapes` (one or two circles) for `placementViolations` (an id with the suffix `anchor B` for B) and for `solids` (rules 13 and 14). `coat` enum on `rena` (v2c). Header "rules 1-19". |
| 6 | `data/dressing.json` | Rows of the Placement table; the new site; `_about`. |
| 7 | `scripts/dressing.test.mjs` | See Test edits. |
| 8 | `scripts/check-hud.mjs` | See Gate edits. |
| 9 | `scripts/place-pets.mjs` | L277 (`if (ext > 0) props.push(...)`, inside the loop of L273-279) pushes a second entry for B when `p.dx2 != null`: `at: toM(...propAt(site, { dx: p.dx2, dz: p.dz2 }, LAT0))`, same `ext`. The loop reads only `dx`/`dz` today. |
| 10 | `perf/budgets.json` | No change (poses and limits stay; Placement table, "Poses"). |
| 11 | `docs/specs/play-mobile-v3.md` | Part `dress`: the five kind rows (name, circle, parts, bulb count, caps of Triangles per kind), the new rows of the set `natal` table (the Placement table of this spec, by site), rule 19, set `natal` table (five sites become six), the sky stays Phase 8. Correct two stale numbers of the Natal v2 look paragraph: the tree is 21.9 m from the fountain centre and 5.4 m clear of the rim (not 18 m and 1.7 m), and the site moved 8.7 m (not 5.9 m). Budgets: no row changes. |
| 12 | `docs/specs/natal-v2-reference.md` | Photo map; gaps table updated (no `tunel-luz`). |
| 13 | `docs/evidence/play-mobile-v3/natal-v2/` | Per checkpoint: tests, walk runs, hud json, screenshots, chunk bytes, `dropped.json`. |

`scripts/check-play3.mjs` needs **no change**: it imports `dressingErrors`, not `KINDS`, and reads `perf/budgets.json` poses. Its inputs change (new rows, rule 19), its code does not. `scripts/mochila.test.mjs` reads `data/dressing.json` (rule M10 needs `carrossel` and `casa-pai-natal` to stay in the set): they do. Run it; no edit expected.

### Rule 19 (schema of two-anchor props)
`dx2` and `dz2` are numbers on a row of kind `festao` or `portico-mercado`, and on no other kind. `ry` is 0. The distance A-B is 4 to 20 m. Each anchor of a row with `solid_r` is a solid for rules 13, 14, 16, 17 and 18 and for P5. `coat`, when present, is `white` or `brown` and only on `rena` (v2c).

### Rule 20 (large props stand on paving; added after the v2a screenshots)
The reviewer saw the carousel on a garden bed among trees. A prop of kind `carrossel`, `roda-gigante`, `pista-gelo`, `palco-arvore`, `bolo-rei-gigante`, `casa-pai-natal` or `portico-mercado` (each gate end) keeps at most 10 % of its footprint on an OSM `grass`, `garden`, `park` or `flowerbed` area of `data/nature.json` (a 0.5 m lattice over the footprint; `scripts/dressing-world.mjs` loads the rings as `world.green`). A `claim: true` row names a real thing at a real place, so it may stay on green ground with a non-empty `green_ok` reason (the wheel and the old house spot do). `green_ok` on any other row is an error. Before the fix five rows hit the rule: the carousel, both gate anchors, the house and the wheel.

Moves that followed: the carousel from (14, 39) to (17, 61), the gate from dz 49 to dz 61 (A at dx -7, B at dx 5), both the nearest open paving that passes rules 13, 14 and 16-20. The stage passed. The stage grew from solid_r 8.2 to 11.4 (drum 11.0 m) after the festas find `martelinho` moved 3.3 m (from 10.9 to 14.2 m from the tree), which rule 14 needs (2.5 + 11.4 = 13.9 m). The check-hud walk-into-the-tree step now starts 14 m out and accepts 11 to 12.5 m.

### Test edits (`scripts/dressing.test.mjs`), per phase
Each phase ends with `npm test` green. A phase adds only the kinds, rows and sites it ships.

**Tests that break, and the new assertion.** The line numbers are those of Rev. 3 (before v2).

| Test | Why it breaks | Phase | New assertion |
|---|---|---|---|
| Rule 13, L392: pose at `tree.x + 9` passes | The stage needs 8.2 + 1 = 9.2 m | v2a | The passing pose moves to `tree.x + 10`. New: a pose at `+ 9` gives `/^\[13\] pose bad is 9\.0 m from natal\/republica palco-arvore \(needs 9\.2 m\)/`. The L391 case at `+ 2` still matches its `arvore-natal` line. |
| Rule 14, L398: a find 10 m from the tree passes | The stage needs 2.5 + 8.2 = 10.7 m | v2a | The passing find moves to 11 m. New: a find at 10 m gives `/^\[14\] natal\/republica palco-arvore: 10\.0 m from a festas find \(needs 10\.7 m\)/`. The L397 case at 5 m and the person case still match their `arvore-natal` lines. |
| Rule 11, L373: `presepio` is the invalid kind | `presepio` is valid after v2c | v2a (once) | Use `no-such-kind`: `/^\[11\] site natal\/republica prop 0 \(no-such-kind\): kind is not in KINDS/`. |
| Natal table, L412: the site list | `natal/mercado` joins | v2b | `['natal/republica', 'natal/avenida', 'natal/municipal', 'natal/souto', 'natal/porta-nova', 'natal/mercado']`. |
| `onProps`, L190: `onProps(republica, NATAL, 20261210, 3)` is `[0]` | The stage, carousel and gate join the site | v2a | `[0, 1, 2, 3]`. New: `onProps(republica, NATAL, 20270107, 3)` is `[0, 1]` (the carousel and the gate end with the market window). |
| Kit table, L451-464: `Object.keys(BUILD)` equals `KINDS`; a `TABLE` row for each kind; the exact bulb list | New kinds | every phase | See "Per phase" below. |
| Rule 9, L355-356: `real > 90` over `sites[1].props` | **Does not break.** `real` reads anchors A only. After v2b the nearest is a festoon pole at 104.2 m (computed on the v2 rows; the Rev. 3 estimate of 63 m was wrong), still over 90. | none | No `claim` filter and no edit to the assertion. Update the comment at L354 from 96 m to 104 m. |
| Rule 9, L352-353: the site on the landmark point gives `[]`; 5 m nearer gives a `[9]` error | Does not break (run on the v2 rows: `[]`, and the `[9]` error on `banca`) | none | none |
| Skirt test, L467-473 | Loops over every `KINDS` entry with the default span: each new kind must reach -0.6 m and keep `lite` bulbs at half. | none | No edit. Builders must meet it (`rena` through its legs, `festao` and the gate at both ends). |
| Slope test, L570 | Lists kinds by name | per phase | Add the kinds of the phase to the list. For `festao` and `portico-mercado` also build with `span: { len: 12, dy: 0, dropB: 1.5 }` and assert that the minimum height drops by 1.5 m and the top stays. |

**v2a** (engine, `palco-arvore`, `portico-mercado`):
- `KINDS` and `BUILD` hold the 9 current kinds plus `palco-arvore` and `portico-mercado`. `TABLE` rows `[230, 130, 24, 12]` and `[420, 280, 16, 8]`. Bulb list `[0, 0, 8, 12, 16, 16, 24, 48, 64, 536, 1200]`. The "lite is half" check holds (24 and 16 are even).
- The edits of the table above for L392, L398, L373, L190.
- New, rule 19, with `portico-mercado` as the fixture (the only two-anchor kind in v2a): a bad `ry` (90); `dx2` and `dz2` on a `banca`; a span of 3 m and of 21 m; `dx2` without `dz2`. The valid gate row passes.
- New, placement: `propShapes` returns two circles for a gate row. A pole on a road fails rule 16, on a tree rule 17, in a building rule 18, using the world mock of the rule 16-18 tests (about L584), once per anchor (the id ends with `anchor B` for B).
- New, extents: for each new kind in `KINDS`, build with the default span; every vertex of the body and lights Kits lower than 2.5 m lies within `solid_r` of the nearest anchor (A at the Kit origin, B at local x = `len`). This test grows with each phase.
- New: the stage radius test (a find at 10.9 m passes; at 10.6 m fails with `needs 10.7 m`); the real data passes rules 1-19.
- `scripts/pets.test.mjs` L258-259: `find(p => p.solid_r === 7)` still finds the tree (the stage is 8.2). No change; run it.

**v2b** (`festao`, banca extension, `natal/mercado`, the avenida festoons):
- `KINDS` and `BUILD` add `festao`. `TABLE`: add `festao` `[170, 100, 22, 11]`; change `banca` to `[340, 210, 12, 6]`. Bulb list `[0, 0, 8, 12, 16, 16, 22, 24, 48, 64, 536, 1200]`.
- Site list of the Natal table test (row above). The `every` check on the `natal/avenida` props (`year 2026`, `when`) still holds: every festoon row carries both.
- Rule 19 fixtures also run on `festao`. A new fixture for the gate-less case: a `festao` span of 3 m fails.
- New: `sitesNear` on the real data. Use the site origins projected as the test's `project`, the poses of `perf/budgets.json` and the walk start `probe.start`. Start from the shown set the walk start gives, then at each pose assert the "Which sites show at each pose" table: desktop at `praca-republica` gives `natal/republica, natal/mercado`; at `avenida-central` `natal/avenida, natal/mercado`; with `max: 1` the nearest only.
- Extent and slope tests add `festao` and the extended `banca`.

**v2c** (`presepio`, `rena`, the house move):
- `KINDS` and `BUILD` add `presepio` and `rena`. `TABLE`: `[800, 480, 12, 6]` and `[110, 84, 0, 0]`. Bulb list `[0, 0, 0, 8, 12, 12, 16, 16, 22, 24, 48, 64, 536, 1200]`.
- Rule 19: `coat` on a `banca` fails; `white` and `brown` on `rena` pass; `coat: "red"` fails. A `rena` test reads both coats.
- Extent and slope tests add `presepio` and `rena`.

### Gate edits (`scripts/check-hud.mjs`, state `dress-natal`)
The path is `window.__braga.play3.dressing.state` (`props[].kind`, `sites`, `siteTris`, `buildMs`), not `__braga.dressing`. Mesh names are per site (`dress-<site id>`). Line numbers are those of Rev. 3.
- Step 1 (L3620): desktop `draw.calls` 2 to 4 still holds; phone 2. No row of `PLAY3_SITES_ROW` or `PLAY3_SITE_TRIS` changes.
- Step 2 (L3653): the range 7-8 m becomes 8-9 m (the stage stops the walker at 8.6 m).
- `play3Read` (L2888) returns `props: st.props.length`, a number, at L2930. Keep it for the log line and add `kinds`, the count by site and kind:
  ```js
  const kinds = {};
  for (const p of st.props) { const k = (kinds[p.site] ??= {}); k[p.kind] = (k[p.kind] || 0) + 1; }
  ```
  and return `kinds` with the rest.
- Step 4 (L3680): the loop reads `sites` from the data, so `natal/mercado` is covered: shown, lights visible, `siteTris` under the cap, base gates. The new checks:
  - **Count by kind.** The scene date of this step is 12 December, 23.5 h (`dress-natal-4`). The node side imports `onProps` from `src/dressing-core.js` (as `check-hud` imports `festas-core.js` at L2290), reads the `braga-e-natal` 2026 entry of `data/calendar.json`, and for each site builds `want[kind] = sum over onProps(site, entry, 20261212, 23.5) of 1 + (dx2 != null ? 1 : 0)`. A two-anchor row counts twice. The check is `st.kinds[site.id]` equals `want` (same keys, same counts).
  - **`buildMs`.** Read `state.buildMs` in the evaluate that follows `play3Shown` returns, before the 1 500 ms wait. Gate it at 40 ms on the `phone-p` profile (one shown site, so the value is that site's build). On desktop two sites build in turn; the value is logged and not gated.
- Step 5 (L3724): the placement loop includes every anchor (76 entries, 14 today, so 62 more `ok` lines). The step-out loop (L3765, `if (extent < 3) continue;`) skips solids under 3 m, which would skip the gate ends (1.6 m), the festoon poles (0.35 m), the chalets, the house and the reindeer. Replace it by: take every solid of 3 m or more, and the first entry of every other kind:
  ```js
  const seen = new Set();
  ... const big = extent >= 3; if (!big && seen.has(p.kind)) continue; seen.add(p.kind);
  ```
  This covers the stage, tree, carousel, wheel, rink, bolo-rei and nativity scene (extent 3 m or more), and one `banca`, `casa-pai-natal`, `portico-mercado` anchor, `festao` pole and `rena`. The `stepOut.length >= 4` gate stays and the message lists the kinds.
- Step 6 (L3813): the `market` shot stays at `natal/avenida`. Three shots join (poses before the `walk.freeNear(x, z, 10)` snap; `yaw = atan2(tx - x, -(tz - z))`, 0 looks north; scene units from `B.project` and the site frames):

  | Shot | Site (shown first) | x | z | yaw (rad) | pitch | Where |
  |---|---|---|---|---|---|---|
  | `gate` | `natal/republica` | -53.027 | -27.370 | 1.4312 | 0.15 | 22 m west of the gate (site dx 3, dz 27), looking east along the axis |
  | `tunnel` | `natal/mercado` | -38.627 | -29.399 | 1.4312 | 0.30 | 8 m before the first X pair (site dx 0, dz -56), looking east into the tunnel |
  | `garden` | `natal/mercado` | -24.903 | -32.338 | 0.5834 | 0.10 | on the promenade (site dx -4, dz 0), looking at the middle of the garden (site dx -21, dz 15, bearing 33 degrees) |

  The `gate` pose has the carousel (dx 14, dz 39) on the right of the view. In v2a the `tunnel` and `garden` shots are not taken (their site does not exist); v2b takes `tunnel`, v2c takes `garden`.
- L3606-3609 (`treeWaived`) and the "dress shows no text" assertion (L3411) need no change.
- L3521-3541 (pets): the 1.5 m gap now sees 76 solids; it must still pass (the table rows were checked against it).
- The new hour pin (21:30 drone check of Rev. 2) is gone with the sky.

### Other gates
`scripts/place-pets.mjs` and `data/pets.json`: no resident moves (checked: every table row keeps at least 1.5 m from every home circle). `docs/evidence/play-mobile-v3/phase-1.json` (read by the hud for `hero_waivers`) is unchanged.

## Phases and checkpoints
One session and one PR per phase. Every checkpoint runs the walk command of the Baselines at both poses and both profiles. **Passing means:** the `play3 draw` calls equal the baseline (4 and 2), the `play3 draw` triangles are at or under the table "Expected `play3 draw` per checkpoint", and the only FAIL line is the expected one: `FAIL budget phone: scene is broken (calls p50 N < floor 79)` at `praca-republica` (Baselines). Any other FAIL fails the checkpoint.

### v2a: engine, stage, gate, carousel move
Code: the two-anchor mechanism (items 3, 4, 5, 9), builders `palco-arvore` and `portico-mercado`, kinds, tests (v2a list). Data: stage, gate, carousel moved (the avenida row removed).
**Checkpoint A:** `npm test`; `node scripts/check-play3.mjs --strict`; `check-hud --states dress-natal --sizes phone-p,desktop --langs en,pt,ru`; the walk runs (passing means as above, column A of the table); the chunk built and measured, then extrapolated (R3); screenshots of the stage, the gate and the carousel (`tree`, `gate`, `tree-square`) read and compared with photos 41, 47, 58. If the extrapolation passes 9 000 B, cut now.

### v2b: chalets, festoons, tunnel
Code: `festao`, the banca extension, tests (v2b list). Data: the site `natal/mercado` (14 chalets, 12 tunnel strings, 2 festoons) and the 6 festoons of `natal/avenida`.
**Checkpoint B:** Checkpoint A again; `buildMs` on `phone-p` at most 40 ms; the walk runs (column B; praça desktop +10 358 triangles at most); `walk` time at the avenida pose (R4); screenshots at night of the tunnel, the chalet rows and the `market` pose (R7), compared with photos 50, 58.

### v2c: nativity scene, house move, reindeer
Code: `presepio`, `rena`, tests (v2c list). Data: the nativity scene, the house moved into `natal/mercado`, four reindeer; the house row leaves `natal/avenida`.
**Checkpoint C:** Checkpoint B again with column C (praça desktop +11 774 at most); `npm run verify`; the `garden` screenshot; the owner's ship-look on a phone (the places, the claim split, the missing wheel from the praça); `docs/specs/play-mobile-v3.md` and `natal-v2-reference.md` updated; `claude-progress.md` and `feature_list.json` updated.

## Verification Plan
1. `npm test`, `npm run verify`, `node scripts/check-play3.mjs --strict`.
2. Walk budget at each pose of the Baselines table, same command, with the new data: `play3 draw` calls equal the baseline (delta 0), triangles at or under the per-checkpoint table. The one expected FAIL line (phone, `praca-republica`, floor 79) is named and ignored.
3. `node scripts/check-hud.mjs --states dress-natal --sizes phone-p,desktop --langs en,pt,ru --json /tmp/hud.json`.
4. Screenshots, day and night, each read and compared with the photo of the same view:

   | View | Photos |
   |---|---|
   | Tree on its stage, carousel | 58, 47 |
   | Gate and promenade east | 41 |
   | Tunnel, chalets, strings | 50, 58 |
   | Nativity scene, house, reindeer | 50, 51 |

5. `node scripts/check-offline.mjs` and `node scripts/check-photo-slow.mjs`: unchanged.
6. `node scripts/place-pets.mjs` check mode (P5) and `node --test scripts/pets.test.mjs`; `node --test scripts/mochila.test.mjs`.

## Dream round (2026-12-03): the owner's asks of 2026-12-02

These asks override the placement table above where they differ.

| Ask | What the code does |
|---|---|
| The tree stands where the fountain is; the stage covers it | `arvore-natal` and `palco-arvore` of `natal/republica` stand at dx -12.66, dz -16.22 (the fountain centre). Both rows carry `over_fountain` (a reason string), a rule 18 waiver that skips the water part of the Praça landmark outline, for these two kinds only. `src/fountain-cover.js` collapses the triangles of the fountain model under the stage, and `life.js` stops the particle jet while `dressing.state.covers` holds a disc. |
| The gate stands closer to the tree | `portico-mercado` at dx -14..-2, dz 16 (32 m from the tree; it stood 77 m off). Eight stalls and five festoons now line the promenade between the gate and the market. |
| The Turismo building as in photos 37, 38, 47, 48 | `src/models/turismo.js`, a monument (`cities/braga.json`, id `turismo-braga`) on the corner of OSM building 7788: a round bay with two tiers of arched windows, the word on a curved frame, a curved canopy, a recessed entrance with blue doors, a clock tower with a flagpole, a granite ground floor with blue-framed shop windows, a long white wing and a darker brown wing. |
| The Ferris wheel closer, visible from the praça | The wheel joined `natal/republica` at dx 4, dz 180 (about 190 m from the tree; it stood 310 m off, in `natal/avenida`, a site that never shows from the praça on a phone). |
| Decorations and the night | A two-deck carousel with a striped canopy and lit strips; a red drum with a rail, steps and a lit side; ten glowing wire spheres on the tree; a garlanded gate with a large red bow; municipal red for the stage, gate and bows. Bulbs, the star and the spheres use emit 1, which the landmark shader now lifts to three times the clamp so the bloom pass (threshold 1.5) takes them. |

## Market on the paving (2026-12-22): the owner's ask of the same day

The owner's screenshot showed stalls on the lawn and in the middle of the walkway, and string poles in the grass. The rows of the placement table stood parallel to the site heading. The paved walkway of the Avenida Central is about 10 m wide and runs 4.7 degrees off that heading, so 35 of 50 string poles and 23 of 30 stalls stood on green ground.

| What | Where it stands now |
|---|---|
| 22 stalls of `natal/republica` and `natal/mercado` | In two rows, each with its back at the kerb and its front to the walkway (ry 95 and -85) |
| String poles | Between two stalls, 0.5 m inside the kerb. The two strings of the east lawn hang over the open square (mercado dz -72 and -61) |
| `tunel-luz` | On the axis of the walkway. The arches are 5.2 m wide (they were 6.4 m), so they clear the stall fronts |
| 8 stalls and 6 strings of `natal/avenida` | On the south pavement (dx 23.1, dz -2 to 54), with their backs to the lawn, more than 60 m from the Congregados church (rule 9) |

Rule 20 now also covers `banca` (at most 10 % of its footprint) and `festao` and `tunel-luz` (0 %). A stall is solid as its own rectangle of 3 by 2 m (it was a circle of 1.8 m, which reached over the kerb and lifted the stall). The table above is history; `data/dressing.json` is the source.

Budgets after the dream round: `natal/republica` 21 568 triangles on desktop (cap 30 000) and 11 384 on a phone (cap 12 000); the dressing chunk is 8 313 bytes gzip (cap 9 000). The per-kind rows in `scripts/dressing.test.mjs` grew for the tree, the stage and the gate. Place-pets moved Bolacha off the stage (`data/pets.json`, the evidence file).
