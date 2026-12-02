# Natal dressing v2: the square as it really stands

Rev. 1, draft for EGM review. Author: Timur Isachenko. Date: 2026-12-02.
Input: `docs/specs/natal-v2-reference.md` (owner photos, 2026-12-02). Base: the Phase 1 dressing (`src/dressing*.js`, `data/dressing.json` set `natal`, rules 1-18 of `src/dressing-check.js`).

## 1. Problem

The owner walked the Christmas market and photographed it. The map has the tree, eight stalls, the carousel, the wheel, the Pai Natal house, the rink, the Bolo-Rei table, the Rua do Souto garlands and the Arco outline. The real square has more, and two props stand in the wrong place:

- The carousel stands on Praça da República beside the Turismo building, not on the Avenida Central promenade.
- The Pai Natal house stands beside a nativity scene in the north garden of the promenade, with reindeer and a fence.
- Missing: the red round stage under the tree, the "MERCADO DE NATAL" timber gate, long chalet rows, festoon bulb strings over the promenade, the night light tunnel to the wheel, the nativity scene, the reindeer.

## 2. Decisions (owner defaults; "don't ask, take defaults")

1. Match the layout of the photos, not their brands: no sponsor names, no logos. Stall boards carry generic Portuguese words (Rabanadas, Castanhas, Bolo-Rei, Artesanato, Doces).
2. The rink stays at Praça do Município until the owner names its real place.
3. Draw-call allowance for all of v2: desktop at most +16 calls (now 293, limit 329), phone at most +10 (now 139, limit 191), at the walk poses `praca-republica` and `avenida-central` with `play3=dress` and a Natal date. Lite (phone) drops the festoon bulbs to every second bulb, as `keep()` already does.
4. Every solid prop passes rules 16-18 (no carriageway, no trunk within the footprint plus 0.5 m, no building or landmark).
5. Reference photos never ship. Builders are procedural, like the Phase 1 kinds.

## 3. Non-goals

São João, Semana Santa, the drone show as an animation (only static drone-light shapes in `sky`, see 5.8), sound, a crowd change, the rink place.

## 4. Data changes (`data/dressing.json`, set `natal`)

| Site | Change |
|---|---|
| `natal/republica` | add `palco-arvore` under the tree (same centre); add `carrossel` (moved here) east-south-east of the tree, on paving, between the market gate and the Turismo corner; add `portico-mercado` at the west end of the promenade, facing the praça |
| `natal/avenida` | remove `carrossel`; extend `banca` to two rows of 12 along the promenade (every 8 m, both sides); move `casa-pai-natal` to the north garden beside the new `presepio`; add `rena` x4 by the house; keep `roda-gigante` at the east end |
| new strings | `festao` lines over the promenade (zig-zag between pole pairs, every 16 m), and `tunel-luz` (two crossed garlands over the walk axis, night only) from the gate to the wheel |
| `sky` | two static drone-light shapes for the night (a sleigh with a reindeer; the words "BRAGA É NATAL") above the praça, visible 21:00-23:00 |

Positions: the builder agent sets `dx`/`dz` with the existing placement probe and rules 16-18, and checks them against the reference photos from the same viewpoints (section 7). Anchors stay as they are.

## 5. New kinds (`src/dressing-kit-kinds.js`, builders in `src/dressing-kit.js`)

Each builder merges into the existing Kit batches (one mesh per material), like the Phase 1 kinds. Sizes in metres.

1. `palco-arvore`: red drum, radius 9, height 1.1, a white band with "BRAGA É NATAL" painted as a canvas texture shared with the existing label atlas, a flight of 5 steps on the south side. Solid.
2. `portico-mercado`: timber gable frame 12 wide, 7 high, 4 posts, pine garland (green tube) on the rafters, red bow at the apex, a red sign "MERCADO DE NATAL". Walk-through between the posts (solid only at the posts).
3. `banca` v2: add a red name board above the opening; names from a list of 6 in the data row (`word`, one of the decision-1 names). Garland on the gable already exists; add the red bow.
4. `festao`: a catenary of warm bulbs between two poles (height 6), bulb every 0.8 m (every 1.6 m on lite). Emissive only at night (`lights` window). Not solid; poles solid (radius 0.15).
5. `tunel-luz`: two crossed catenaries per bay over the walk axis, warm white, night only. Instanced bulbs. Not solid.
6. `presepio`: open timber stable 5 x 3, straw floor, simple figures (Maria, José, the child in a crib, an angel, three kings, a shepherd) as low-poly capsules with flat colours, six sheep. Solid at the stable posts only. Behind a low railing with a pine garland and red bows.
7. `rena`: a standing reindeer (white or brown), low poly, 2.2 m with antlers. Solid radius 0.6.
8. `sky` drone shapes: points on a plane at 120 m, 300 points per shape, warm white and blue, night window 21:00-23:00, one draw call per shape (Points).

## 6. Files

| File | Change |
|---|---|
| `src/dressing-kit-kinds.js` | add the 6 kinds |
| `src/dressing-kit.js` | 6 builders, `banca` board and bow |
| `src/dressing.js` | strings (`festao`, `tunel-luz`) placed from pole pairs; `sky` shapes |
| `src/dressing-check.js` | solid footprints for the new solid kinds (rule 16-18 inputs); a rule that every `festao`/`tunel-luz` pole stands off the carriageway |
| `data/dressing.json` | section 4 |
| `scripts/dressing.test.mjs` | builders return bounded geometry; new kinds in `KINDS`; the real data passes all rules |
| `scripts/check-hud.mjs` | `dress-natal` asserts the new kinds draw at the praça pose |
| `docs/specs/play-mobile-v3.md` | list the v2 kinds under Part `dress` |

## 7. Verification

- `npm test`, `npm run verify`, `node scripts/check-play3.mjs --strict`.
- `node scripts/check-walk.mjs --budget only --base <preview>` and the same with `--query "play3=dress&now=2026-12-15T21:00" --site praca-republica` and `--site avenida-central`: within decision 3.
- `check-hud --states dress-natal --sizes phone-p,desktop --langs en,pt,ru`: OK.
- Screenshots (Read each), day and night, compared side by side with the reference photos of the same viewpoint: the tree on its stage (ref 58, 62); the carousel and the Turismo corner (refs 47, 48); the market gate (ref 41); the promenade with chalets and festoons (refs 36, 39, 50); the presépio and the Pai Natal house (refs 42, 51, 52); the night tunnel to the wheel (municipal ref, layout only).
- The dream-loop target (`.dream-loop/target.png`) is the look goal for the night shot.

## 8. Done

All checks pass; draw calls within decision 3; every screenshot shows the item at the place the photos show; no logo or sponsor name in the scene.

## 9. Risks

| Risk | Answer |
|---|---|
| Draw calls over the allowance | merge into the existing Kit batches; instanced bulbs; lite halves bulbs |
| Positions guessed wrong | compare each screenshot with the reference from the same viewpoint before merge |
| Festoon poles on the road | the new pole rule in `dressing-check.js` |
| Phone memory | geometry released after upload on phones (`cpu-release.js`) |

## 10. Alternatives

- Generated 3D models (Higgsfield or similar) for the carousel and reindeer: rejected for now; 0.8 credits left, and procedural props match the existing style and budget.
- Photo textures from the owner's photos: rejected; they would ship third-party signage and people.
