# Natal dressing v2: the square as it really stands

* **Author:** Timur Isachenko
* **Date:** 2026-12-02
* **Status:** Rev. 2, draft for EGM review
* **Predecessor:** `docs/specs/natal-v2-reference.md` (owner photos, 2026-12-02); replaces the Rev. 1 sketch of `docs/specs/natal-v2.md`

## Overview

The Christmas dressing (`?play3=dress`, set `natal` in `data/dressing.json`) draws Braga é Natal in walk mode. The owner walked the real market on 2026-12-02 and sent 22 photos plus 18 screenshots of the municipal lighting-night post. This design brings the square to that layout: the tree on its red stage, the carousel by the Turismo building, the timber market gate, long chalet rows, festoon bulbs, a night light tunnel to the wheel, the nativity scene, reindeer by the Pai Natal house, and static drone-light shapes in the night sky.

## The Problem

What is wrong today, and why it matters:

- **Two props stand in the wrong place.**
  - The carousel stands on the Avenida Central promenade (`natal/avenida`, dx 4, dz 28). The real one stands on Praça da República, between the market gate and the Turismo building.
  - The Pai Natal house stands at the west end of the promenade. The real one stands in the north garden, beside the nativity scene.
- **Large items are missing.** The red round stage "BRAGA É NATAL" under the tree, the "MERCADO DE NATAL" gate, about 40 chalets (we draw 8), the bulb strings over the promenade, the night tunnel of light, the nativity scene and the reindeer are not drawn.
- **The night reads dark.** The baseline night screenshot (`.dream-loop/baseline-natal.png`) shows a dark square with a pale cone. The real night is bright, warm and busy. The dream-loop target (`.dream-loop/target.png`) shows the look goal.
- **Why it matters.** People who know the square recognise the dressing or they do not. A wrong place breaks the "this is my city" effect that the game and the language cards rely on, and the market is where most Natal word cards (Phase 5) will sit.

Counter-argument considered: the dressing only shows from late November to early January, so the effort pays for six weeks a year. Answer: the kinds are reusable (gate, festoons, tunnel, stage serve São João and other fairs), and the photos fix the layout once for every year the market keeps the same plan.

## Goals

1. Every item in the reference table stands where the photos show it. Judge each place by a screenshot from the same viewpoint as the photo.
2. New kinds: `palco-arvore`, `portico-mercado`, `festao`, `tunel-luz`, `presepio`, `rena`; stall boards and bows on `banca`.
3. Night: the bulbs, the tunnel and the drone shapes light up inside the set's `lights` window (17:30-08:00). Drones show 21:00-23:00 only.
4. Performance stays inside the walk budget with a fixed allowance: desktop at most +16 draw calls (293 now, limit 329), phone at most +10 (139 now, limit 191), at the poses `praca-republica` and `avenida-central` on a Natal night.
5. Every solid prop passes rules 16-18 of `src/dressing-check.js`.

## Non-Goals

- No sponsor names or logos (the wheel pennants and the real stall names carry brands). Stall boards use generic words.
- No moving rink: it stays at Praça do Município until the owner names its real place.
- No animated drone show, no fireworks, no sound, no crowd change.
- No São João or Semana Santa sets (Phase 8 and 10).
- No photo textures from the owner's or the municipal images.

## Open Questions

| Question | Default taken |
|---|---|
| Where is the real ice rink? | Keep Praça do Município (not in any photo). |
| Do the light sculptures along the promenade (night screenshots) need their own kind? | No; the tunnel and the festoons carry the night look. Revisit after the dream-loop rounds. |
| Does the Turismo building exist as a landmark model? | Check in the build; if it is only an OSM block, the carousel placement still uses its corner as the reference. |

## Critical User Journeys (CUJs)

### CUJ 1: Walk into the market at night
A player on `/play` on 15 December at 21:00 walks from the Arcada towards the tree. They see the tree lit on its red stage, the carousel lit gold to the right, the market gate ahead with bulbs over the promenade and the tunnel of light leading to the wheel. Drone shapes hang over the square.

### CUJ 2: Find the nativity scene by day
A player walks the promenade at noon, sees the chalets with red boards, turns into the north garden and finds the stable with the figures and sheep, and the Pai Natal house with reindeer beside it.

### CUJ 3: Phone on a slow line
The same walk on a phone (class S) keeps the frame budget: festoons at half the bulbs, no new draw call beyond the allowance, the scene loads after the core city (the dressing chunk is already lazy).

## Technical Plan (Architecture)

The dressing pipeline stays as it is:

```
data/dressing.json (set natal: sites -> props, lights, sky)
   -> dressing-core.js (setsAt, onProps, lightsOn, placement, levelBase)
   -> dressing.js (per shown site: Kit body mesh + Kit bulb mesh, lights toggle per tick)
   -> dressing-kit.js BUILD[kind](kit, bulbs, prop, opts)
dressing-check.js (rules 1-18) <- scripts/check-play3.mjs, npm test
```

Changes:

1. **New kinds as Kit builders.** Each new kind writes into the same two Kits per site (body and bulbs), so a site still costs two draw calls whatever it holds. This is how the +16/+10 allowance holds: new sites cost calls, new props in an existing site do not.
2. **Strings (`festao`, `tunel-luz`).** A string prop carries two pole points (`dx, dz` and `dx2, dz2`). The builder draws the poles in the body Kit and the catenary bulbs in the bulb Kit. `tunel-luz` adds a second, crossed catenary per bay. On lite, every second bulb (existing `keep()`).
3. **Sites.**
   - `natal/republica` gets the stage, the carousel and the gate.
   - `natal/avenida` gets the chalet rows, the festoons, the tunnel, the house, the nativity scene and the reindeer.
   - If one site's props span more than the site's view radius, split the promenade into two sites (`natal/avenida-oeste`, `natal/avenida-leste`) more than 60 m apart. This respects the one-slot-per-site rule and the 60 m swap rule on phones. That split costs 2 calls on each platform and is inside the allowance.
4. **Sky.** `sky` exists in the data but nothing draws it. A small `drawSky(set, entry)` in `dressing.js` builds one `THREE.Points` per shape from a point list in the data (`sky[i].points`, plane at 120 m), shown inside its own hour window. 2 shapes = 2 calls, night only.
5. **Solids.** Footprints come from `solid_r` / `solid_wd` on each data row, as today. Rules 16-18 then apply unchanged. A new rule 19 checks every string pole point off the carriageway.

## Alternatives Considered

### Alternative A: generated 3D models (Higgsfield / tripo) for the carousel, reindeer and nativity figures
Rejected by author: 0.8 credits left; generated GLBs add 0.5-1 MB each and their own draw calls (each GLB is at least one mesh per material), which breaks the phone allowance; the procedural kinds match the style of the other props.

### Alternative B: photo textures from the owner's photos on the chalets, gate and stage
Rejected by author: the photos carry third-party signage, brands and people; they would ship in the app.

### Alternative C: one site per item (gate site, carousel site, nativity site …)
Rejected by author: each site costs 2 draw calls and a phone shows one site per slot; seven extra sites would cost 14 calls and fight the 60 m swap rule.

## Non-Functional Requirements

- **Performance:** draw calls per Goal 4; triangles within the budgets file (desktop 3.36 M, phone 1.59 M); boot time unchanged (the dressing chunk loads after `interactive`).
- **Memory:** phone geometry released after upload (`src/cpu-release.js` applies to Kit meshes; check).
- **Bytes:** `data/dressing.json` grows by the new rows and the sky point lists; keep the sky lists under 8 KB gzip.
- **Accessibility and language:** no new UI text except the stall board words, which are Portuguese nouns already in or added to `data/learn.json` with `reviewed: false`.

### Additional Resources
- `docs/specs/natal-v2-reference.md`, `docs/specs/play-mobile-v3.md` (Part `dress`), `.dream-loop/target.png`, `.dream-loop/refs/` (gitignored).

### Future Improvements
- Light sculptures along the promenade; an animated drone sequence; the rink place once known; São João reuse of the gate, festoon and stage kinds.

## Detailed Implementation Plan

### Target Files to Create/Modify

#### 1. `src/dressing-kit-kinds.js` (Modify)
Add `palco-arvore`, `portico-mercado`, `festao`, `tunel-luz`, `presepio`, `rena` to `KINDS`. Why: node checks and `check-play3` read the kind list from here.

#### 2. `src/dressing-kit.js` (Modify)
Six builders in `BUILD`, each `(kit, bulbs, prop, { lite, drop })`:
- `palco-arvore`: red drum r 9, h 1.1, white band with "BRAGA É NATAL" through the existing label atlas, 5 steps south.
- `portico-mercado`: 12 x 7 m timber gable, 4 posts, garland tube on the rafters, red bow at the apex, red sign "MERCADO DE NATAL".
- `festao`: 2 poles h 6, bulbs every 0.8 m on a catenary, sag 0.6 m.
- `tunel-luz`: like `festao`, plus a crossed catenary per bay.
- `presepio`: 5 x 3 m open stable, straw floor, 8 capsule figures, 6 sheep, low railing with garland and red bows.
- `rena`: 2.2 m low-poly reindeer, white or brown (`prop.coat`).

Extend `banca` with the red name board (text from `prop.word`) and the red bow. Why: the new items and the stall look of the photos.

#### 3. `src/dressing.js` (Modify)
- Pass `dx2, dz2` through `placement` for the string kinds.
- Add `drawSky` for `set.sky`, with its own hour window from the data.
- Dispose the sky with the set.

Why: strings need two points; the sky is in the data but not drawn.

#### 4. `src/dressing-core.js` (Modify)
`placement` and `footprintPoints` learn the two-point string shape (poles only). `lightsOn` gets an optional per-item window for the sky. Why: the core stays the one place that turns data into positions.

#### 5. `src/dressing-check.js` (Modify)
- Schema rows for the new kinds: `dx2`/`dz2` required on strings, `coat` enum on `rena`, `word` on `banca` from a fixed list.
- New rule 19: every string pole stands off the carriageway (the same road mask as rule 16).
- `sky` rows: points within bounds, the window format.

Why: data errors must fail the build, not the scene.

#### 6. `data/dressing.json` (Modify)
- Rows per the Technical Plan: stage under the tree; the carousel moved to `natal/republica` and its row removed from `natal/avenida`; the gate; 24+ `banca` with words; festoons every 16 m; the tunnel from the gate to the wheel; the house moved beside the new `presepio`; 4 `rena`; 2 sky shapes.
- `solid_r` / `solid_wd` on every solid row.
- `_about` updated.

Positions are set with the placement probe and checked against rules 16-19 and the reference photos.

#### 7. `data/learn.json` (Modify)
Stall words (rabanadas, castanhas, Bolo-Rei, artesanato, doces) if absent, `reviewed: false`, the existing glossary shape. Why: the boards show Portuguese words that Phase 5 binds to Look cards.

#### 8. `scripts/dressing.test.mjs` (Modify)
- Each new builder returns bounded geometry with no NaN.
- The string catenary hits both poles.
- Rule 19 fixtures: a pole on a road fails, a pole on paving passes.
- The sky schema.
- The real data passes rules 1-19.

#### 9. `scripts/check-hud.mjs` (Modify)
`dress-natal`: at the praça pose on a Natal night, assert that the new kinds are in the scene (by mesh name or a `__braga.dressing.state.kinds` count) and that the drone points draw at 21:30 and not at 18:30.

#### 10. `scripts/check-play3.mjs` (Modify, if needed)
Read the new kinds from `KINDS`; no other change expected.

#### 11. `docs/specs/play-mobile-v3.md` (Modify)
List the v2 kinds and the sky under Part `dress`; note the carousel and house moves.

#### 12. `docs/specs/natal-v2.md` (Modify)
This document is the final copy.

### Verification Plan

1. `npm test`, `npm run verify`, `node scripts/check-play3.mjs --strict`.
2. `node scripts/check-walk.mjs --budget only --base <preview>`. Then the same with `--query "play3=dress&now=2026-12-15T21:00" --site praca-republica` and with `--site avenida-central`: calls within Goal 4.
3. `node scripts/check-hud.mjs --states dress-natal --sizes phone-p,desktop --langs en,pt,ru --json /tmp/hud.json`: OK.
4. Screenshots, day and night, each Read and compared side by side with the reference from the same viewpoint:

   | View | Reference photos |
   |---|---|
   | Tree on its stage | 58, 62 |
   | Carousel at the Turismo corner | 47, 48 |
   | Gate | 41 |
   | Promenade | 36, 39, 50 |
   | Nativity scene and house | 42, 51, 52 |
   | Night tunnel | municipal screenshot, layout only |

5. The night praça shot compared with `.dream-loop/target.png` (look goal, not a pixel match).
6. `node scripts/check-offline.mjs` and `node scripts/check-photo-slow.mjs`: unchanged.
