# Rodovia Park (stage 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** With `?rodovia=1`, a player walks from the Braga streets into the real Parque da Rodovia, on desktop and phone.

**Architecture:** An export script turns the outputs of `~/Dev/rodovia-3d` into small files in `assets/rodovia/`. At start, a pure module levels the ground under the park to one gentle slope and takes the city's own paths, trees and water out of the park outline. When the viewer comes near, a lazy module builds the park as one group with that same slope.

**Tech Stack:** three.js 0.186 (WebGL), Vite 8, Node test runner, Python with Pillow for baked images.

**Spec:** `docs/specs/rodovia-games-v1.md`

## Global Constraints

- Without `?rodovia=1` nothing changes: no request, no draw call, same ground.
- `perf/budgets.json` does not go up. Phone: 191 draw calls, 1.59 million triangles.
- The park downloads at most 4 MB, and only near the park.
- Reference photos, the film and city logos never ship.
- No comments in new code. No new dependency.
- `npm run verify` passes.

## Decisions

- Park metres to world: `x = originX + mx * S`, `z = originZ + mz * S`; origin 41.55375, -8.40262, projected by the city.
- The park floor is a plane: height in metres = `0.00619 * mx - 0.00104 * mz - 12.04`, fitted to the city terrain (mean error 1.5 m). The whole park group tilts with it, so pitches and models need no draping, and the river runs downhill.
- One terrain pad levels the ground to 0.1 m under that plane. The city ground shader leaves out the park outline once the park is drawn, so the river can lie below it.
- City streets, houses outside the outline and terrain stay the city's.
- All still objects merge into three meshes (west, middle, east) with vertex colours.

## Review Focus

1. The park files fail to load: the lawn stays, walking works, one console warning. (Task 3)
2. The player starts walking inside the park before it loads: they must not end inside a wall. (Task 6)
3. A street crosses the outline by the west bridge: it must stay whole. (Task 1)
4. The river: the player must not walk into it, but must cross every bridge. (Task 6)
5. Night, rain and winter: the park must follow the city's light and not glow. (Task 7)

---

### Task 1: Zone rules

**Files:** Create `src/rodovia-core.js`; Test `scripts/rodovia-core.test.mjs`

**Produces:** `ORIGIN`, `OUTLINE` (metres, `[x, z][]`), `floorAt(mx, mz) -> metres`, `inOutline(mx, mz) -> boolean`, `createZone(project, S) -> { toWorld(mx, mz), toPark(x, z), contains(x, z), pad, distanceM(x, z) }`, `clearCity(loaded, { inside(lat, lon) }) -> loaded` (a copy; the input is untouched)

- [ ] Tests: each game spot (tower -218.6,196.4; skate -251,250; pond 60,50; pavilion -6,9) is inside; the city centre and the north avenue (-20,-70) are outside; the pad gives `floorAt - 0.1` at the outline corners; `clearCity` removes a footway inside, keeps a tertiary street that crosses, trims rivers to the part outside, drops inside trees, lamps, benches, squares and green areas, and returns buildings outside unchanged.
- [ ] Run `node --test scripts/rodovia-core.test.mjs`, see it fail, implement, see it pass.

### Task 2: Export

**Files:** Create `scripts/export-rodovia.mjs`, `scripts/export-rodovia-images.py`, `assets/rodovia/*`; Test `scripts/rodovia-assets.test.mjs`

**Produces:** `parts.bin` + `parts.json` (`{ parts: { name: { vertices, indices, positionOffset, ... } } }`), `layout.json` (placements, trees, reeds, quay, pitches with atlas boxes, lamps, benches, solids), `ground.jpg`, `mirror.png`, `leaf.png`, `pitches.png`

- [ ] Tests: total size at most 4 MB; every placement names an existing part; every tree is inside the outline and outside the water; 11 pitches have boxes inside the atlas; no file name contains a photo reference.

### Task 3: Ground and still objects

**Files:** Create `src/rodovia.js`, `src/rodovia-geometry.js`, `src/rodovia-surface.js`; Modify `src/main.js` (flag, pad, clear, load, update), `src/scene.js` (cut-out uniform)

**Produces:** `createRodovia({ scene, zone, ground, lite, atmosphere }) -> { update(dt, viewer), ready, floorY, dispose }`

- [ ] Same-camera screenshots: air, climbing, skate, pitch. A missing file keeps the lawn.

### Task 4: River

**Files:** Create `src/rodovia-water.js`

- [ ] Water with baked reflections, quay, reeds, tall grass, bushes and fallen leaves on the banks. Screenshots: river, bridge.

### Task 5: Trees

**Files:** Create `src/rodovia-trees.js`; Test in `scripts/rodovia-core.test.mjs`

- [ ] Poplar, broadleaf and willow with gaps and light through the leaves; two detail levels as instances. Test: every leaf card lies within 0.9 m of a twig, so no leaf floats. Screenshots: river, park walk.

### Task 6: Walking

**Files:** Modify `src/walk.js` (accept ground meshes named `landmark-rodovia-*`, already allowed by its pattern), `src/rodovia.js` (solids to `walk.addSolids`); Create `scripts/check-rodovia.mjs`

- [ ] The check walks from the avenue to the tower, crosses the pond bridge, and fails to enter the river, the tower and a fence.

### Task 7: Limits and proof

- [ ] Measure draw calls and triangles on phone and desktop inside the park. Shots by day, golden hour, night and rain. `npm test` and `npm run verify`. A phone-size touch run.
- [ ] Update `feature_list.json` and `claude-progress.md`.
