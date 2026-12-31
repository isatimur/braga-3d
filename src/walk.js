// Walk mode (src/main.js startMode('walk')): the visitor stands in the street
// at eye height and walks.
//
//   W / S, ↑ / ↓   forward, back        A / D, ← / →   step left, right
//   Shift          run                   drag           look around
//   phone          the stick walks, a drag on the map looks around
//
// This file owns the camera while it is active: main.js calls update()
// instead of the orbit rig, and lowers its ground floor and near plane (EYE
// and NEAR below). The walker does not pass through buildings
// (walk-collide.js, on the outlines main.js hands over). The orbit target
// rides a few metres ahead of the walker, so the tiles, the crowd and the
// labels that follow "where the camera looks" keep working.
import * as THREE from 'three';
import { t } from './i18n.js';
import { fullGeometry } from './full-geometry.js';
import { loadPhoto } from './net-adapt.js';
import { METRES_PER_UNIT } from './geo.js';
import { createCollider, shapeHit } from './walk-collide.js';
import { createFigure } from './walk-figure.js';
import { prepareNight } from './walk-night.js';
import { yawToward } from './walk-aim.js';
import { loadCharacter } from './character-model.js';
import { createWardrobe, FIRST_HERO, openHeroStore } from './heroes-core.js';
import { onVoices, pickVoice, speak } from './speech.js';
import { createWalkAudio } from './walk-audio.js';
import { BOARD, crankTurn, steerBite, touchWall } from './rides-core.js';
import { createPadReader, isPadBusy, padMarks } from './gamepad.js';

const MAP_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';

const M = 1 / METRES_PER_UNIT; // world units per metre
export const EYE = 1.7 * M; // eye height above the ground
export const NEAR = 0.3 * M; // near plane while walking
const SPEED = 1.4 * M; // walk, units per second
const RUN = 4.2 * M;
const BODY = 0.3 * M; // body radius: a slim person fits between a bollard and a table
const FOV = 62; // the orbit camera's 38 degrees is a telephoto at eye level
const SOUND_AFTER_MS = 1200;
const LOOK_MOUSE = 0.0024;
const LOOK_TOUCH = 0.0032;
const LOOK_EASE = 20;
const PAD_TURN = 2.7;
const PAD_TILT = 1.7;
const PAD_ZOOM = 1.4;
const TIGHT_LEAVE = 1.3;
const PITCH = 1.25; // look up and down limit, radians
const AHEAD = 12 * M; // the orbit target rides this far ahead
const BACK = 4.6 * M; // third person: the camera's distance from the head
// the mouse wheel / trackpad scales the third-person distance; it starts a
// little closer than BACK
const ZOOM_MIN = 0.4, ZOOM_MAX = 1.6, ZOOM_START = 0.8;
const HEAD = 1.62 * M; // third person: the point the camera turns about
const TILT = 0.3; // third person: the camera sits this far above level, radians
const CLOSE = 1.6 * M; // third person: with less room than this the camera looks from the eyes
const PLACE_M = 25; // a place this near offers its card
// riding an e-scooter (mount / dismount): arcade handling, metres and seconds
const RIDE_BACK = 1.5 * M;
const RIDE_BRAKE = 7 * M;
const RIDE_DRAG = 0.3;
const HOUSE_REACH = 30 * M;
const STREET_ROOM = 1.2 * M;
const RIDE_BODY = 0.4 * M;
const RIDE_TILT = 0.2;
const GRAVITY = 9.8;
const JUMP_FOOT = 3.1;
const JUMP_BOARD = 3.6;
const STEP_EVERY = 0.75;
const RIDE_CAM = 6.5 * M; // the chase camera's distance

// distance from a point to an outline ([{x, z}]), world units
function outlineDistance(pts, x, z) {
  let best = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const ax = pts[j].x, az = pts[j].z;
    const dx = pts[i].x - ax, dz = pts[i].z - az;
    const len = dx * dx + dz * dz;
    const k = len > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len)) : 0;
    best = Math.min(best, Math.hypot(x - ax - dx * k, z - az - dz * k));
  }
  return best;
}

const KEYS = {
  KeyW: ['z', 1], ArrowUp: ['z', 1], KeyS: ['z', -1], ArrowDown: ['z', -1],
  KeyD: ['x', 1], ArrowRight: ['x', 1], KeyA: ['x', -1], ArrowLeft: ['x', -1],
};

// places: () => [{ i, name, x, z, outline }] (world units), read at start;
// onPlace(i): the visitor asked for that place's card (the mode has ended)
// street: () => the built street layer ({ lanes, spots }) or null
// onReport(): the "Fix the map" panel (src/report.js); with it the HUD shows
// a report button, without it none
// open: outlines free inside a building (the passages, src/passages.js)
// hud: the HUD v2 shell (src/hud.js, ?hud=2) or null. With it the walk HUD
// mounts into the slots, the place button becomes a chip that opens the
// place sheet (placeInfo(i) → { name, short, image, fallback } | null), the
// report button becomes a menu item, a drag past the stick ring runs, and
// the hint shows once per device as a toast. Without it: today's HUD.
export function createWalk({ camera, scene, rig, heightAt, dom, polys, open = null, houses = () => null, places = () => [], street = () => null, water = () => null, reducedMotion = false, night = () => 0, bounds = null, onEnter, onExit, onPlace, onReport, hud = null, placeInfo = null }) {
  // Open water blocks the walker, but not where a street, a sidewalk or a
  // paved square is drawn over it (a bridge, a quay).
  let wet = null;
  let wetRings = null;
  const wetAt = (x, z) => {
    const rings = water();
    if (rings !== wetRings) {
      wetRings = rings;
      wet = rings?.length ? createCollider(rings) : null;
    }
    return !!wet && wet.inside(x, z) && !pavedAt(x, z);
  };
  // Solid things put up at run time (addBlocker, play v3 dressing): circles
  // { x, z, r } and rectangles { x, z, w, d, ry } (ry: the three.js Y turn;
  // w along the local x, d along the local z). They join the collider through
  // the same hook as open water, grown by GROW = RIDE_BODY: `also` is tested
  // at the body centre only, so the growth stands in for the rim test, and a
  // scooter rider that touches the grown edge does not overlap the prop. The
  // array lives here, outside readStreet(), so a street rebuild keeps every
  // blocker: both createCollider calls get the same `also`.
  const GROW = RIDE_BODY;
  const blockers = [];
  const inBlocker = (x, z) => {
    for (const b of blockers) if (shapeHit(b, x, z, GROW)) return true;
    return false;
  };
  const also = (x, z) => wetAt(x, z) || inBlocker(x, z);
  let collider = createCollider(polys, 8, also, open, houses);
  let seatCount = 0;
  let solidCount = 0; // furniture obstacles in the collider
  // The street layer may arrive after this module, or be switched off. At
  // each start: seated people and their tables become obstacles, and the
  // walk lanes (where the crowd walks) say where a street is.
  // The paving sits above the terrain (about 0.6 m in Braga: kerbs and the
  // graded street). The walk lanes carry that surface height, so the walker
  // stands on the mean of the lane points around; with none within 8 m, on
  // the terrain plus the usual lift.
  const CELL = 2; // world units
  let laneGrid = null;
  let laneY = null;
  let lift = 0;
  function readLanes() {
    const lanes = street()?.lanes;
    if (!lanes?.X?.length || laneY === lanes.Y) return;
    laneY = lanes.Y;
    laneGrid = new Map();
    const lifts = [];
    for (let k = 0; k < lanes.X.length; k++) {
      const key = Math.floor(lanes.X[k] / CELL) * 65536 + Math.floor(lanes.Z[k] / CELL);
      let bucket = laneGrid.get(key);
      if (!bucket) laneGrid.set(key, (bucket = []));
      bucket.push(lanes.X[k], lanes.Z[k], lanes.Y[k]);
      if (k % 9 === 0) lifts.push(lanes.Y[k] - heightAt(lanes.X[k], lanes.Z[k]));
    }
    lifts.sort((a, b) => a - b);
    lift = Math.max(0, lifts[lifts.length >> 1] || 0);
  }
  // What the walker stands on is what is drawn: the top triangle under the
  // feet among the terrain, the town ground, the carriageways, the sidewalks
  // and the paved squares. The triangles within 1.2 km are indexed in 4 m
  // cells, and again when the walker nears the edge of that index. A surface
  // more than 0.6 m over the feet is not a step (a deck overhead, a wall).
  // The landmark models are surfaces too (a cathedral's porch and steps, a
  // square's paving, a garden's paths): without them the walker stood
  // waist-deep in the model's paving (the Sé porch, as in Porto).
  const WALKABLE = /^(ground|street-plate|sidewalks|street-(?!water|lamps)[a-z]+|calcada-squares|roundabout-islands|landmark-[a-z0-9-]+)$/;
  const SURF_R = 300; // world units
  const STEP_UP = 0.6 * M;
  // a model's floor may stand higher than a step over the street beside it
  // (the Sé porch: 0.5 m, its edge a plain plinth); the walker climbs it. A
  // roof or a vault overhead is higher than this.
  const CLIMB = 1.8 * M;
  const CLIMBS = /^landmark-/;
  let surf = null; // { tri: Float32Array, grid: Map, x, z, key }
  // Reading the surface walks every walkable triangle in the town (about
  // 0.3 s on a laptop). On the way, while the old index still covers the
  // walker, the new one is built a few milliseconds per frame (pumpSurface),
  // so the walk does not freeze. Only the first read and a jump (start,
  // teleport, or a walker near the edge of the old index) read it in one go.
  let job = null; // the index being built: a generator, see buildSurface
  const SLICE_MS = 3;
  const _sphere = new THREE.Sphere();
  function readSurface(x, z, now = true) {
    if (job && !now) return;
    const meshes = [];
    scene.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !WALKABLE.test(o.name) || !o.geometry?.attributes?.position) return;
      // a mesh far from the walker: not read at all
      const g = fullGeometry(o);
      if (!g.boundingSphere) g.computeBoundingSphere();
      o.updateWorldMatrix(true, false);
      _sphere.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
      if (Math.hypot(_sphere.center.x - x, _sphere.center.z - z) > SURF_R + _sphere.radius) return;
      meshes.push(o);
    });
    const key = meshes.map((o) => fullGeometry(o).uuid).join();
    const off = surf ? Math.hypot(x - surf.x, z - surf.z) : Infinity;
    if (surf && surf.key === key && off < SURF_R * 0.6) return;
    job = buildSurface(x, z, meshes, key);
    // the old index still holds 0.25 SURF_R past the walker: build in slices
    if (!now && off < SURF_R * 0.75) return;
    if (now !== 'in-slices') pumpSurface(Infinity);
  }
  function pumpSurface(ms = SLICE_MS) {
    if (!job) return;
    const t0 = performance.now();
    for (;;) {
      const r = job.next();
      if (r.done) {
        surf = r.value;
        job = null;
        return;
      }
      if (performance.now() - t0 > ms) return;
    }
  }
  function* buildSurface(x, z, meshes, key) {
    let tri = new Float32Array(9 * 8192);
    let nt = 0; // floats used in tri
    const paved = [];
    const terrainTri = [];
    const climb = [];
    const grid = new Map();
    let since = 0;
    for (const o of meshes) {
      const hard = o.name !== 'ground' && o.name !== 'street-plate' ? 1 : 0;
      const up = CLIMBS.test(o.name) ? 1 : 0;
      o.updateWorldMatrix(true, false);
      const e = o.matrixWorld.elements;
      // the ground's whole grid: walk mode draws only a window of it, coarser
      // outward (scene.js setWalkWindow), and the walker may land anywhere
      const drawn = fullGeometry(o);
      const p = drawn.attributes.position.array, ix = (drawn.userData.fullIndex ?? drawn.index)?.array;
      const n = ix ? ix.length : p.length / 3;
      const v = [0, 0, 0, 0, 0, 0, 0, 0, 0];
      for (let k = 0; k < n; k += 3) {
        if (++since >= 2048) {
          since = 0;
          yield;
        }
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (let c = 0; c < 3; c++) {
          const a = (ix ? ix[k + c] : k + c) * 3;
          const px = p[a], py = p[a + 1], pz = p[a + 2];
          const wx = e[0] * px + e[4] * py + e[8] * pz + e[12];
          const wz = e[2] * px + e[6] * py + e[10] * pz + e[14];
          v[c * 3] = wx;
          v[c * 3 + 1] = e[1] * px + e[5] * py + e[9] * pz + e[13];
          v[c * 3 + 2] = wz;
          if (wx < x0) x0 = wx;
          if (wx > x1) x1 = wx;
          if (wz < z0) z0 = wz;
          if (wz > z1) z1 = wz;
        }
        if (x1 < x - SURF_R || x0 > x + SURF_R || z1 < z - SURF_R || z0 > z + SURF_R) continue;
        // a wall or a kerb face has no area from above
        if (Math.abs((v[5] - v[8]) * (v[0] - v[6]) + (v[6] - v[3]) * (v[2] - v[8])) < 1e-9) continue;
        const at = nt;
        if (nt + 9 > tri.length) {
          const t = new Float32Array(tri.length * 2);
          t.set(tri);
          tri = t;
        }
        tri.set(v, nt);
        nt += 9;
        paved.push(hard);
        terrainTri.push(o.name === 'ground' ? 1 : 0);
        climb.push(up);
        for (let i = Math.floor(x0); i <= Math.floor(x1); i++) {
          for (let j = Math.floor(z0); j <= Math.floor(z1); j++) {
            const g = i * 65536 + j;
            let bucket = grid.get(g);
            if (!bucket) grid.set(g, (bucket = []));
            bucket.push(at);
          }
        }
      }
    }
    return nt ? { tri: tri.subarray(0, nt), paved, terrain: terrainTri, climb, grid, x, z, key } : null;
  }
  // a street, a sidewalk or a paved square is drawn at (x, z)
  function pavedAt(x, z) {
    const bucket = surf?.grid.get(Math.floor(x) * 65536 + Math.floor(z));
    if (!bucket) return false;
    const t = surf.tri;
    for (const a of bucket) {
      if (!surf.paved[a / 9]) continue;
      const x1 = t[a], z1 = t[a + 2], x2 = t[a + 3], z2 = t[a + 5], x3 = t[a + 6], z3 = t[a + 8];
      const den = (z2 - z3) * (x1 - x3) + (x3 - x2) * (z1 - z3);
      const u = ((z2 - z3) * (x - x3) + (x3 - x2) * (z - z3)) / den;
      const v = ((z3 - z1) * (x - x3) + (x1 - x3) * (z - z3)) / den;
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) return true;
    }
    return false;
  }
  // the drawn surface under (x, z): the highest one the walker can step on
  // from `from`; with none in reach, the lowest one above. The terrain is
  // never overhead: where a road was laid lower than the drawn hillside, the
  // walker stands on the hillside, not under it.
  function surfaceAt(x, z, from) {
    const bucket = surf?.grid.get(Math.floor(x) * 65536 + Math.floor(z));
    if (!bucket) return null;
    const t = surf.tri;
    let best = -Infinity, over = Infinity, land = -Infinity;
    for (const a of bucket) {
      const x1 = t[a], z1 = t[a + 2], x2 = t[a + 3], z2 = t[a + 5], x3 = t[a + 6], z3 = t[a + 8];
      const den = (z2 - z3) * (x1 - x3) + (x3 - x2) * (z1 - z3);
      const u = ((z2 - z3) * (x - x3) + (x3 - x2) * (z - z3)) / den;
      const v = ((z3 - z1) * (x - x3) + (x1 - x3) * (z - z3)) / den;
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      const y = u * t[a + 1] + v * t[a + 4] + (1 - u - v) * t[a + 7];
      if (surf.terrain[a / 9] && y > land) land = y;
      if (y <= from + (surf.climb[a / 9] ? CLIMB : STEP_UP)) { if (y > best) best = y; } else if (y < over) over = y;
    }
    const s = best > -Infinity ? best : over < Infinity ? over : null;
    return s == null || land > s ? (land > -Infinity ? land : s) : s;
  }
  let feetY = null; // the surface the walker stood on last
  let surfClock = 0;
  function ground(x, z) {
    const s = surfaceAt(x, z, feetY ?? laneGround(x, z));
    return s ?? laneGround(x, z);
  }
  function laneGround(x, z) {
    if (!laneGrid) return heightAt(x, z);
    const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
    let sum = 0, weight = 0;
    for (let i = ci - 1; i <= ci + 1; i++) {
      for (let j = cj - 1; j <= cj + 1; j++) {
        const bucket = laneGrid.get(i * 65536 + j);
        if (!bucket) continue;
        for (let k = 0; k < bucket.length; k += 3) {
          const d2 = (bucket[k] - x) ** 2 + (bucket[k + 1] - z) ** 2;
          if (d2 > CELL * CELL) continue;
          const w = 1 / (d2 + 0.02);
          sum += bucket[k + 2] * w;
          weight += w;
        }
      }
    }
    return weight > 0 ? sum / weight : heightAt(x, z) + lift;
  }
  // half sizes (metres) of the furniture a walker cannot pass through; an
  // umbrella is only its pole
  const SOLID = { tall: 0.2, lantern: 0.2, bench: 0.45, bollard: 0.15, table: 0.4, umbrella: 0.08, tree: 0.3 };
  // The street layer often arrives after the walk started (/play opens in
  // walk mode at once), so update() reads it again until it is in.
  let streetSeen = null;
  let streetSolids = []; // the furniture and seated people the collider holds beside `polys`
  function stepOut(reach, step = 0.1 * M, room = 0) {
    if (!active) return;
    const body = ride ? RIDE_BODY : BODY;
    if (!collider.blocked(pos.x, pos.z, body)) return;
    const free = (room > body && collider.freeNear(pos.x, pos.z, room, reach, step)) || collider.freeNear(pos.x, pos.z, body, reach, step);
    if (free) { pos.x = free.x; pos.z = free.z; }
  }
  let housesSeen = 0;
  function leaveNewHouse() {
    const count = houses()?.count ?? 0;
    if (count === housesSeen) return;
    housesSeen = count;
    stepOut(HOUSE_REACH, 0.25 * M, STREET_ROOM);
  }
  // Houses built after the walk started (main.js nearFirst): they join the
  // solids and the collider is made again. A walker who now stands in one
  // steps out of it.
  function addSolids(more) {
    if (!more?.length) return;
    for (const p of more) polys.push(p);
    collider = createCollider([...polys, ...streetSolids], 8, also, open, houses);
    stepOut(4 * M);
  }
  function readStreet() {
    readLanes();
    const built = street();
    if (built === streetSeen) return;
    streetSeen = built;
    const sp = built?.spots;
    const n = sp ? sp.x.length : 0;
    seatCount = n;
    const extra = [];
    const r = 0.3 * M; // the seated person and the chair; the gaps between tables stay open
    for (let k = 0; k < n; k++) {
      if (!sp.sit[k]) continue;
      const x = sp.x[k], z = sp.z[k];
      extra.push([[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]]);
    }
    // street furniture: a small square about each post, bench, table and tree
    const F = street()?.furniture || {};
    const before = extra.length;
    for (const [type, half] of Object.entries(SOLID)) {
      const a = F[type] || [];
      for (let k = 0; k < a.length; k += 6) {
        const x = a[k], z = a[k + 2], h = half * M * (a[k + 4] || 1);
        extra.push([[x - h, z - h], [x + h, z - h], [x + h, z + h], [x - h, z + h]]);
      }
    }
    solidCount = extra.length - before;
    streetSolids = extra;
    collider = createCollider([...polys, ...extra], 8, also, open, houses);
    // a walker who now stands in a new obstacle steps out of it
    stepOut(4 * M);
  }
  // People and vehicles are bodies too: the walker cannot stand inside one.
  // Their places come from the instance matrices the crowd and the traffic
  // draw this frame (the drawn ones, so what the walker sees is what stops
  // them). A person is a circle, a vehicle a capsule along its heading. The
  // walker is pushed out, but never into a wall.
  // give: the share of the overlap undone each frame. People give way (the
  // walker squeezes through a crowd, slowed a little); a vehicle does not.
  const MOVERS = [
    { name: 'people', half: 0, rad: 0.22 * M, give: 0.25 },
    { name: 'traffic', half: 1.5 * M, rad: 1.0 * M, give: 1 },
  ];
  let bumps = 0;
  let touching = false;
  function shove() {
    let px = pos.x, pz = pos.z;
    let hit = false;
    for (const mv of MOVERS) {
      if (mv.root === undefined || (mv.root && !mv.root.parent)) mv.root = scene.getObjectByName(mv.name) || undefined;
      const root = mv.root;
      if (!root || !root.visible) continue;
      const reach = mv.half + mv.rad + BODY;
      root.traverse((o) => {
        // a close passer-by drawn as a rigged model (crowd-models.js): one body
        const one = o.userData.crowdBody && o.visible;
        if (!one && (!o.isInstancedMesh || !o.visible || o.name === 'traffic-lights')) return;
        const e = one ? null : o.instanceMatrix.array;
        const count = one ? 1 : o.count;
        for (let k = 0, b = 0; k < count; k++, b += 16) {
          let cx = one ? o.position.x : e[b + 12], cz = one ? o.position.z : e[b + 14];
          if (Math.abs(cx - px) > reach || Math.abs(cz - pz) > reach) continue;
          if (mv.half > 0) {
            // +z of the vehicle is its travel direction
            let hx = e[b + 8], hz = e[b + 10];
            const hl = Math.hypot(hx, hz) || 1;
            hx /= hl;
            hz /= hl;
            const t = THREE.MathUtils.clamp((px - cx) * hx + (pz - cz) * hz, -mv.half, mv.half);
            cx += hx * t;
            cz += hz * t;
          }
          let dx = px - cx, dz = pz - cz;
          let d = Math.hypot(dx, dz);
          const min = mv.rad + BODY;
          if (d >= min) continue;
          if (d < 1e-4) { dx = Math.sin(yaw + 1.57); dz = -Math.cos(yaw + 1.57); d = 1; }
          px += (dx / d) * (min - d) * mv.give;
          pz += (dz / d) * (min - d) * mv.give;
          hit = true;
        }
      });
    }
    if (hit && !touching) bumps++;
    touching = hit;
    if (!hit || collider.blocked(px, pz, BODY)) return;
    pos.x = px;
    pos.z = pz;
  }
  // the free walk-lane point nearest to (x, z), within 600 m; null without lanes.
  // r: the room it needs all round (the start wants room for the camera behind)
  function laneNear(x, z, r = BODY) {
    const lanes = street()?.lanes;
    if (!lanes?.X?.length) return null;
    // Up to 600 m: the opening view looks at a point that is often a park or
    // a roof far from a pavement, and a walk that starts in a field is a bad
    // first step. Farther out the visitor chose that place: start there.
    let best = -1, bestD = (600 * M) ** 2;
    for (let k = 0; k < lanes.X.length; k++) {
      const d = (lanes.X[k] - x) ** 2 + (lanes.Z[k] - z) ** 2;
      if (d < bestD && !collider.blocked(lanes.X[k], lanes.Z[k], r)) { bestD = d; best = k; }
    }
    return best < 0 ? null : { x: lanes.X[best], z: lanes.Z[best] };
  }
  let figure = createFigure();
  figure.root.visible = false;
  scene.add(figure.root);
  // night: an emissive lift and a contact blob on whichever figure is current
  let nightFx = prepareNight(figure.root);
  // the textured walker replaces the simple figure once it has loaded
  const heroStore = openHeroStore();
  let heroWatcher = null;
  const wardrobe = createWardrobe({
    load: (hero) => loadCharacter(hero.url, hero.heightM, hero.clips),
    dress(hero) {
      hero.root.name = 'walk-figure';
      hero.root.visible = figure.root.visible;
      hero.root.position.copy(figure.root.position);
      hero.root.rotation.copy(figure.root.rotation);
      scene.remove(figure.root);
      nightFx.dispose();
      figure.dispose();
      scene.add(hero.root);
      figure = hero;
      nightFx = prepareNight(hero.root);
      heroWatcher?.();
    },
  });
  async function loadHero() {
    if (wardrobe.coming) return;
    const outcome = await wardrobe.wear(heroStore.read());
    if (outcome === 'failed' && !wardrobe.worn) await wardrobe.wear(FIRST_HERO);
  }
  async function chooseHero(hero) {
    const outcome = await wardrobe.wear(hero);
    if (outcome === 'worn') heroStore.write(hero.id);
    if (outcome === 'failed' && !wardrobe.worn) loadHero();
    return outcome;
  }
  let view = 'third'; // 'third' | 'first'
  let zoom = ZOOM_START; // wheel zoom, see ZOOM_MIN
  let back = BACK * zoom; // the camera's current distance, eased
  let faceYaw = 0; // where the figure faces
  let spots = [];
  let near = null; // the place within reach, or null
  let nearClock = 0;
  const pos = { x: 0, z: 0 };
  let yaw = 0; // 0 looks north (-z), positive turns east
  let pitch = 0;
  let eyeY = 0;
  let active = false;
  let fov0 = camera.fov;
  let walked = 0; // metres, for tests
  const held = new Set();
  // r: the drag length over the ring radius before the clamp, up to 1.5
  // (the touch run of HUD v2; read only with hud)
  const stick = { x: 0, z: 0, r: 0 };
  const vel = { x: 0, z: 0 };
  const _look = new THREE.Vector3();

  // ------------------------------------------------------------ HUD
  const root = document.createElement('div');
  root.className = 'walk-hud';
  root.hidden = true;
  root.innerHTML = `
    <button type="button" class="walk-exit">${hud ? t('Карта') : t('Наверх')}</button>
    <button type="button" class="walk-view" aria-pressed="false">${t('От первого лица')}</button>
    <button type="button" class="walk-place" hidden></button>
    ${onReport && !hud ? `<button type="button" class="walk-report">${t('Исправить карту')}</button>` : ''}
    <p class="walk-hint walk-hint-keys">${t('WASD — идти, мышь — смотреть, Shift — бегом, V — вид')}</p>
    <p class="walk-hint walk-hint-touch">${t('Стик — идти, проведите по экрану — смотреть')}</p>
    <div class="walk-stick" role="group" aria-label="${t('Направление шага')}"><span class="walk-stick-knob"></span></div>`;
  document.body.appendChild(root);
  root.querySelector('.walk-exit').addEventListener('click', () => stop());
  root.querySelector('.walk-report')?.addEventListener('click', () => onReport());
  const viewBtn = root.querySelector('.walk-view');
  const placeBtn = root.querySelector('.walk-place');
  const stickEl = root.querySelector('.walk-stick');
  const knob = root.querySelector('.walk-stick-knob');
  // HUD v2: the same nodes move into the slots (docs/specs/play-mobile-v1.md 3.2)
  let placeBody = null;
  let sayBtn = null;
  let ptVoice = null;
  const syncSay = () => {
    if (!sayBtn) return;
    const show = !!ptVoice && !!near && !!placeInfo?.(near.i)?.namePt;
    if (sayBtn.hidden === show) sayBtn.hidden = !show;
  };
  if (hud) {
    for (const p of root.querySelectorAll('.walk-hint')) p.remove();
    const mount = (slot, sel) => {
      const el = root.querySelector(sel);
      el.dataset.hudMode = 'walk';
      hud.slot(slot).appendChild(el);
      return el;
    };
    mount('tl', '.walk-exit');
    let offMapItem = null;
    const offerMap = () => {
      offMapItem?.();
      offMapItem = hud.input === 'pad' ? hud.menu.add({ id: 'map', label: t('Карта'), icon: MAP_SVG, group: 'play', order: 99, onPress: () => stop() }) : null;
    };
    offerMap();
    hud.onInput(offerMap);
    mount('br', '.walk-view');
    mount('bc', '.walk-place');
    mount('bl', '.walk-stick');
    // a speaker beside the place chip says the Portuguese name (Web Speech, pt-PT). It shows only
    // while a place is in reach and the device has a pt-PT voice.
    sayBtn = document.createElement('button');
    sayBtn.type = 'button';
    sayBtn.className = 'walk-place-say';
    sayBtn.hidden = true;
    sayBtn.dataset.hudMode = 'walk';
    sayBtn.setAttribute('aria-label', t('Услышать название'));
    sayBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    placeBtn.before(sayBtn);
    sayBtn.addEventListener('click', () => {
      const pt = near && placeInfo?.(near.i)?.namePt;
      if (pt && ptVoice) speak(pt, ptVoice, 'pt-PT');
    });
    onVoices((vs) => { ptVoice = pickVoice(vs, 'pt-PT'); syncSay(); });
    viewBtn.setAttribute('aria-label', t('От первого лица'));
    viewBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>';
    if (onReport) hud.menu.add({ id: 'report', label: t('Исправить карту'), group: 'settings', order: 30, modes: ['walk'], onPress: () => onReport() });
    if (placeInfo) {
      placeBody = document.createElement('div');
      placeBody.className = 'walk-place-body';
      placeBody.hidden = true;
      root.appendChild(placeBody);
    }
  }
  function setView(next) {
    view = next === 'first' ? 'first' : 'third';
    viewBtn.setAttribute('aria-pressed', String(view === 'first'));
    figure.root.visible = active && view === 'third';
    back = BODY; // the camera eases out from the head
  }
  viewBtn.addEventListener('click', () => setView(view === 'first' ? 'third' : 'first'));
  placeBtn.addEventListener('click', () => {
    const spot = near;
    if (!spot) return;
    if (placeBody) return void openPlace(spot.i);
    stop();
    onPlace?.(spot.i);
  });
  // HUD v2: the place sheet (spec 3.5); the walk goes on. It keeps the place
  // it opened for while the walker moves on.
  function openPlace(i) {
    const info = placeInfo(i);
    if (!info) return;
    placeBody.textContent = '';
    // the line and the button first, so a peek sheet shows them; the photo below
    if (info.short && !info.fallback) {
      const p = document.createElement('p');
      p.textContent = info.short;
      placeBody.appendChild(p);
    }
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'walk-place-map';
    go.textContent = t('Показать на карте');
    go.addEventListener('click', () => {
      stop();
      onPlace?.(i);
    });
    placeBody.appendChild(go);
    if (info.image) {
      const img = document.createElement('img');
      img.alt = '';
      img.loading = 'lazy';
      placeBody.appendChild(img);
      loadPhoto(img, info.image, { host: placeBody, quiet: true, label: t('Загрузить фото') });
    }
    placeBody.hidden = false;
    placeBody.dataset.place = String(i);
    hud.open('place', placeBody, {
      title: info.name,
      onClose: () => { placeBody.hidden = true; },
    });
  }
  let stickPointer = null;
  const setStick = (e) => {
    const rect = stickEl.getBoundingClientRect();
    const radius = Math.max(1, Math.min(rect.width, rect.height) * 0.34);
    let dx = (e.clientX - (rect.left + rect.width / 2)) / radius;
    let dy = (e.clientY - (rect.top + rect.height / 2)) / radius;
    const len = Math.hypot(dx, dy);
    stick.r = Math.min(1.5, len);
    if (hud) stickEl.classList.toggle('is-run', stick.r > 1);
    if (len > 1) { dx /= len; dy /= len; }
    if (Math.hypot(dx, dy) < 0.12) dx = dy = 0;
    stick.x = dx;
    stick.z = -dy;
    knob.style.transform = `translate(calc(-50% + ${dx * radius}px), calc(-50% + ${dy * radius}px))`;
  };
  const releaseStick = (e) => {
    if (e && e.pointerId !== stickPointer) return;
    stickPointer = null;
    stick.x = stick.z = stick.r = 0;
    knob.style.transform = '';
    if (hud) stickEl.classList.remove('is-run');
  };
  stickEl.addEventListener('pointerdown', (e) => {
    if (stickPointer != null) return;
    e.preventDefault();
    stickPointer = e.pointerId;
    try {
      stickEl.setPointerCapture(e.pointerId);
    } catch {
      // a pointer that is already gone (or a scripted one): the stick still works
    }
    setStick(e);
  });
  stickEl.addEventListener('pointermove', (e) => e.pointerId === stickPointer && setStick(e));
  stickEl.addEventListener('pointerup', releaseStick);
  stickEl.addEventListener('pointercancel', releaseStick);
  stickEl.addEventListener('lostpointercapture', releaseStick);

  const radioEl = document.createElement('div');
  radioEl.className = 'walk-radio';
  radioEl.dataset.hudMode = 'walk';
  radioEl.innerHTML = `
    <button type="button" class="walk-radio-power" aria-pressed="false" title="R">
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="8" width="18" height="12" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 8l9-5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="15.5" cy="14" r="2.6" fill="currentColor"/><path d="M6.5 12.5h4M6.5 15.5h4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
      <span class="walk-radio-label"></span>
    </button>
    <button type="button" class="walk-radio-next" title="N" aria-label="${t('Следующая станция')}">
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l8 6-8 6zM16 6h2v12h-2z" fill="currentColor"/></svg>
    </button>
    <button type="button" class="walk-sfx" aria-pressed="true" title="M" aria-label="${t('Звуки города')}">
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path class="walk-sfx-wave" d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
    </button>`;
  const radioPower = radioEl.querySelector('.walk-radio-power');
  const radioLabel = radioEl.querySelector('.walk-radio-label');
  const sfxBtn = radioEl.querySelector('.walk-sfx');
  const showRadio = (r) => {
    radioPower.setAttribute('aria-pressed', String(r.on));
    radioEl.dataset.state = r.state;
    const status = r.state === 'tuning' ? ` · ${t('настройка…')}` : r.state === 'error' ? ` · ${t('нет сигнала')}` : '';
    radioLabel.textContent = r.on ? `${r.station.name}${status}` : t('Радио');
    radioPower.setAttribute('aria-label', r.on ? `${t('Выключить радио')}: ${r.station.name}` : t('Включить радио'));
  };
  const audio = createWalkAudio({ onRadioChange: showRadio });
  for (const gesture of ['pointerup', 'click', 'keydown']) addEventListener(gesture, () => { if (active) audio.unlock(); }, { capture: true, passive: true });
  const showSfx = () => {
    sfxBtn.setAttribute('aria-pressed', String(!audio.sfxMuted));
    radioEl.dataset.sfx = audio.sfxMuted ? 'off' : 'on';
  };
  showRadio(audio.radio);
  showSfx();
  radioPower.addEventListener('click', () => audio.toggleRadio());
  radioEl.querySelector('.walk-radio-next').addEventListener('click', () => audio.nextStation());
  sfxBtn.addEventListener('click', () => { audio.unlock(); audio.setSfxMuted(!audio.sfxMuted); showSfx(); });
  if (hud) hud.slot('tl').appendChild(radioEl);
  else root.appendChild(radioEl);

  // ------------------------------------------------------------ look
  let lookPointer = null;
  let lookYaw = 0, lookPitch = 0;
  let tightView = false;
  const hop = { y: 0, v: 0 };
  let stepGap = 0;
  let lastX = 0, lastY = 0;
  const onDown = (e) => {
    if (!active || lookPointer != null) return;
    audio.unlock();
    lookPointer = e.pointerId;
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onMove = (e) => {
    if (!active || e.pointerId !== lookPointer) return;
    const gain = e.pointerType === 'mouse' ? LOOK_MOUSE : LOOK_TOUCH;
    lookYaw += (e.clientX - lastX) * gain;
    lookPitch -= (e.clientY - lastY) * gain;
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onUp = (e) => {
    if (e.pointerId === lookPointer) lookPointer = null;
  };
  dom.addEventListener('pointerdown', onDown);
  dom.addEventListener('wheel', (e) => {
    if (!active || view === 'first') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    zoom = THREE.MathUtils.clamp(zoom * Math.exp(e.deltaY * 0.0015), ZOOM_MIN, ZOOM_MAX);
  }, { passive: false, capture: true });
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);

  function pressJump() {
    if (seat?.hold) seat.hold.jump();
    else if (seat) standUp();
    else jump();
  }
  function letGo() {
    if (seat?.hold) seat.hold.letGo?.();
    else if (seat) standUp();
  }
  function playNextStation() {
    if (!audio.radio.on) audio.setRadio(true);
    else audio.nextStation();
  }
  function toggleSounds() {
    audio.setSfxMuted(!audio.sfxMuted);
    showSfx();
  }
  const switchView = () => setView(view === 'first' ? 'third' : 'first');

  const padReader = createPadReader();
  const PAD_IDLE = { x: 0, z: 0, run: 0, looking: false };
  let pad = PAD_IDLE;
  const padButtons = {
    cross: pressJump,
    circle: letGo,
    triangle: switchView,
    r3: () => {
      lookYaw = Math.atan2(Math.sin(faceYaw - yaw), Math.cos(faceYaw - yaw));
      lookPitch = -pitch;
    },
    up: () => audio.toggleRadio(),
    right: playNextStation,
    down: toggleSounds,
  };
  function readPad(dt) {
    const now = padReader.read();
    if (!now || now.lost) {
      if (now) {
        hud?.setPad(null);
        hud?.say(t('Геймпад отключён'), { priority: 3 });
      }
      pad = PAD_IDLE;
      return;
    }
    if (isPadBusy(now)) hud?.setPad(padMarks(now.playstation));
    if (now.joined) {
      hud?.say(now.playstation
        ? t('Геймпад: левый стик — идти, правый — смотреть, R2 — бегом, ✕ — прыжок, □ — действие, Options — меню')
        : t('Геймпад: левый стик — идти, правый — смотреть, RT — бегом, A — прыжок, X — действие, Menu — меню'), { ms: 9000, priority: 1 });
    }
    for (const name of now.pressed) {
      audio.unlock();
      if (!hud?.padPress(name)) padButtons[name]?.();
    }
    if (hud?.marks && hud.padFrame(now, dt)) {
      pad = PAD_IDLE;
      return;
    }
    const { look } = now;
    const looking = look.x !== 0 || look.y !== 0;
    lookYaw += look.x * Math.abs(look.x) * PAD_TURN * dt;
    lookPitch -= look.y * Math.abs(look.y) * PAD_TILT * dt;
    if (pad.looking && !looking && lookPointer == null) lookYaw = lookPitch = 0;
    if (now.zoom && view !== 'first') zoom = THREE.MathUtils.clamp(zoom * Math.exp(now.zoom * PAD_ZOOM * dt), ZOOM_MIN, ZOOM_MAX);
    pad = { x: now.move.x, z: -now.move.y, run: now.run, looking };
  }

  // ------------------------------------------------------------ keys
  // keyup is read here always, so a key never sticks; keydown comes from
  // the dispatcher in main.js (onKey), after the dialogs had their turn
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());
  function onKey(e) {
    if (!active) return false;
    if (e.key === 'Escape') {
      stop();
      return true;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    audio.unlock();
    if (e.code === 'Space') {
      e.preventDefault();
      if (e.repeat) return true;
      pressJump();
      return true;
    }
    if (e.code === 'KeyQ' && !e.repeat && seat?.hold?.letGo) {
      letGo();
      return true;
    }
    if (e.code === 'KeyR' && !e.repeat) {
      audio.toggleRadio();
      return true;
    }
    if (e.code === 'KeyN' && !e.repeat) {
      playNextStation();
      return true;
    }
    if (e.code === 'KeyM' && !e.repeat) {
      toggleSounds();
      return true;
    }
    if (e.code === 'KeyV' && !e.repeat) {
      switchView();
      return true;
    }
    if (KEYS[e.code] || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      held.add(e.code);
      e.preventDefault();
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------ mode
  // at: { x, z } world units; default: where the orbit camera looks
  function start(at = null, heading = null) {
    if (active) return true;
    const from = at || rig.controls.target;
    loadHero();
    readStreet();
    // a pavement or a pedestrian street first, 2 m from any wall; any free
    // ground otherwise
    const free = laneNear(from.x, from.z, 2 * M) || laneNear(from.x, from.z) || collider.freeNear(from.x, from.z, BODY);
    if (!free) return false; // no street within reach
    pos.x = free.x;
    pos.z = free.z;
    if (heading != null) yaw = heading;
    else if (at) {
      // a chosen place ("Walk here"): look at it from the lane; the view
      // target is no help, it is wherever the map camera happened to be
      yaw = yawToward(free.x, free.z, at.x, at.z, yaw, 3 * M);
    } else {
      const dx = rig.controls.target.x - camera.position.x;
      const dz = rig.controls.target.z - camera.position.z;
      yaw = Math.hypot(dx, dz) > 1e-6 ? Math.atan2(dx, -dz) : 0;
    }
    pitch = 0;
    lookYaw = lookPitch = 0;
    hop.y = hop.v = 0;
    stepGap = 0;
    audio.start();
    if (navigator.userActivation?.hasBeenActive) setTimeout(() => { if (active) audio.unlock(); }, SOUND_AFTER_MS);
    vel.x = vel.z = 0;
    walked = 0;
    held.clear();
    releaseStick();
    readSurface(pos.x, pos.z);
    surfClock = 2;
    feetY = null;
    feetY = ground(pos.x, pos.z);
    eyeY = feetY + EYE;
    rig.cancelFlight?.();
    rig.controls.enabled = false;
    fov0 = camera.fov;
    camera.fov = FOV;
    camera.updateProjectionMatrix();
    active = true;
    root.hidden = false;
    faceYaw = yaw;
    spots = places();
    near = null;
    nearClock = 0;
    placeBtn.hidden = true;
    syncSay();
    setView(view);
    onEnter?.();
    place(0);
    // HUD v2: the hint for the primary pointer, once per device (spec 3.5)
    if (hud && !hud.hintSeen) {
      const coarse = window.matchMedia('(pointer: coarse)').matches;
      hud.say(coarse ? t('Стик — идти, за кольцо — бегом, проведите по экрану — смотреть') : t('WASD — идти, мышь — смотреть, Shift — бегом, V — вид'), { ms: 8000 });
      hud.hintSeen = true;
    }
    return true;
  }

  // ------------------------------------------------------------ view inset
  // HUD v2 (spec 3.6): an open sheet covers an edge; the view shifts by half
  // of it, so the walker stays in the free part. Eased over 200 ms.
  const inset = { right: 0, bottom: 0, toR: 0, toB: 0 };
  function applyInset() {
    const r = dom.getBoundingClientRect();
    const W = Math.max(1, r.width), H = Math.max(1, r.height);
    if (inset.right === 0 && inset.bottom === 0) {
      if (camera.view?.enabled) camera.clearViewOffset();
      return;
    }
    camera.setViewOffset(W, H, inset.right / 2, inset.bottom / 2, W, H);
  }
  function stepInset(dt) {
    if (inset.right === inset.toR && inset.bottom === inset.toB) return;
    const k = reducedMotion || dt <= 0 ? 1 : Math.min(1, dt / 0.2);
    const ease = (a, b) => (Math.abs(b - a) < 0.5 || k >= 1 ? b : a + (b - a) * Math.max(k, 0.25));
    inset.right = ease(inset.right, inset.toR);
    inset.bottom = ease(inset.bottom, inset.toB);
    applyInset();
  }
  function setViewInset({ right = 0, bottom = 0 } = {}) {
    if (!active) return;
    inset.toR = right;
    inset.toB = bottom;
    // a phone-p full sheet hides the stick: it lets go, the walker stops
    if (hud?.state.height === 'full' && hud.layout === 'phone-p') releaseStick();
    if (reducedMotion) stepInset(1);
  }
  function clearInset() {
    inset.right = inset.bottom = inset.toR = inset.toB = 0;
    if (camera.view?.enabled) camera.clearViewOffset();
  }
  if (hud) window.addEventListener('resize', () => active && applyInset());

  function stop() {
    if (!active) return;
    standUp();
    dismount(); // the scooter stays parked where it stopped
    active = false;
    root.hidden = true;
    if (hud) clearInset();
    figure.root.visible = false;
    held.clear();
    releaseStick();
    lookPointer = null;
    lookYaw = lookPitch = 0;
    hop.y = hop.v = 0;
    audio.stop();
    audio.setRadio(false);
    camera.fov = fov0;
    camera.updateProjectionMatrix();
    rig.controls.enabled = true;
    // back up: 160 m behind and 110 m above the walker, looking at the spot
    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    const base = heightAt(pos.x, pos.z);
    const target = new THREE.Vector3(pos.x, base, pos.z);
    const up = new THREE.Vector3(pos.x - fx * 160 * M, base + 110 * M, pos.z - fz * 160 * M);
    rig.controls.target.copy(target);
    rig.flyTo(up, target, reducedMotion ? 0.01 : 1.4);
    onExit?.();
  }

  function place(dt) {
    feetY = ground(pos.x, pos.z);
    const want = feetY + EYE;
    // steps and kerbs ease in; a first frame snaps
    eyeY = dt > 0 ? eyeY + (want - eyeY) * Math.min(1, dt * 12) : want;
    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    camera.up.set(0, 1, 0);
    if (seat) eyeY = seat.y + EYE;
    const deck = ride ? ride.kind.deckM * ride.mesh.scale.y : 0;
    const feet = eyeY - EYE + deck;
    const lift = hop.y * M;
    const airborne = hop.y > 0;
    figure.root.position.set(pos.x, feet + lift, pos.z);
    figure.root.rotation.y = -faceYaw - (ride ? ride.kind.stance : 0);
    nightFx.apply(night());
    if (ride) {
      ride.mesh.rotation.order = 'YXZ';
      ride.mesh.position.set(pos.x, feet - deck + lift, pos.z);
      ride.mesh.rotation.y = -ride.heading;
      ride.mesh.rotation.x = airborne ? THREE.MathUtils.clamp(hop.v / JUMP_BOARD, -0.4, 1) * 0.4 : 0;
      ride.mesh.rotation.z = -ride.tilt;
      ride.kind.pose?.(figure.root, ride);
    }
    if (view === 'first') {
      const c = Math.cos(pitch);
      camera.position.set(pos.x, eyeY + lift * 0.7, pos.z);
      _look.set(pos.x + fx * c, eyeY + lift * 0.7 + Math.sin(pitch), pos.z + fz * c);
    } else {
      // the camera turns about the head: behind the walker, a little above
      // level; it comes closer when a house stands in the way
      const e = THREE.MathUtils.clamp(TILT - pitch, 0.02, 1.3);
      const ce = Math.cos(e), se = Math.sin(e);
      const far = (ride ? RIDE_CAM : BACK) * zoom * (seat?.hold?.farther ?? 1);
      let reach = far;
      for (let k = 1; k <= 12 && !seat; k++) {
        const d = (far * k) / 12;
        if (collider.blocked(pos.x - fx * ce * d, pos.z - fz * ce * d, BODY * 0.6)) {
          reach = Math.max(BODY, (far * (k - 1)) / 12);
          break;
        }
      }
      back = reach < back || dt <= 0 ? Math.min(back, reach) : back + (reach - back) * Math.min(1, dt * 4);
      if (dt <= 0) back = reach;
      const headY = feet + HEAD;
      // a wall right behind: no room for the camera, so it looks from the
      // eyes and the figure hides until there is room again
      tightView = back < CLOSE * (tightView ? TIGHT_LEAVE : 1);
      const tight = tightView;
      figure.root.visible = !tight;
      if (tight) {
        const c = Math.cos(pitch);
        camera.position.set(pos.x, eyeY, pos.z);
        _look.set(pos.x + fx * c, eyeY + Math.sin(pitch), pos.z + fz * c);
      } else {
        const cx = pos.x - fx * ce * back, cz = pos.z - fz * ce * back;
        camera.position.set(cx, Math.max(headY + se * back, ground(cx, cz) + 0.3), cz);
        _look.set(pos.x, feet + (1.3 + (seat?.hold?.lookUpM ?? 0)) * M, pos.z); // the chest: the whole figure stays in view
      }
    }
    camera.lookAt(_look);
    const ax = pos.x + fx * AHEAD, az = pos.z + fz * AHEAD;
    rig.controls.target.set(ax, heightAt(ax, az), az);
  }

  // ------------------------------------------------------------ ride
  // An e-scooter (street-missions.js hands over its mesh): W / S throttle and
  // brake, A / D steer, Shift boost. The camera chases from behind and turns
  // with the scooter. A wall stops it with a small bounce.
  let ride = null;
  let seat = null;
  function sit(at, leave, hold = null) {
    if (!active || ride || seat) return false;
    hop.y = hop.v = 0;
    vel.x = vel.z = 0;
    held.clear();
    seat = { at, leave, hold, y: feetY ?? 0 };
    setView('third');
    return true;
  }
  function standUp() {
    if (!seat) return false;
    const s = seat;
    seat = null;
    const out = s.leave?.();
    if (out) {
      const free = collider.freeNear(out.x, out.z, BODY, 4 * M, 0.2 * M) || out;
      pos.x = free.x;
      pos.z = free.z;
    }
    feetY = null;
    return true;
  }
  function mount(mesh, kind = BOARD) {
    if (!active || ride || seat) return false;
    ride = { mesh, kind, speed: 0, heading: -mesh.rotation.y, crank: 0, tilt: 0 };
    pos.x = mesh.position.x;
    pos.z = mesh.position.z;
    // parked before the street furniture arrived, it may stand in a table:
    // the ride starts from the nearest free ground
    if (collider.blocked(pos.x, pos.z, RIDE_BODY)) {
      const free = collider.freeNear(pos.x, pos.z, RIDE_BODY, 4 * M, 0.1 * M);
      if (free) { pos.x = free.x; pos.z = free.z; }
    }
    yaw = ride.heading;
    faceYaw = yaw;
    vel.x = vel.z = 0;
    setView('third');
    return true;
  }
  function dismount() {
    if (!ride) return null;
    const mesh = ride.mesh;
    ride = null;
    mesh.rotation.x = mesh.rotation.z = 0;
    figure.root.rotation.x = figure.root.rotation.z = 0;
    const shadow = figure.root.getObjectByName('walk-contact-blob');
    if (shadow) shadow.visible = true;
    mesh.position.y -= hop.y * M;
    hop.y = hop.v = 0;
    audio.stopRoll();
    // step off to the right, or anywhere free
    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    const side = collider.freeNear(pos.x - fz * 0.9 * M, pos.z + fx * 0.9 * M, BODY) || collider.freeNear(pos.x, pos.z, BODY);
    if (side) { pos.x = side.x; pos.z = side.z; }
    return mesh;
  }
  function rideStep(dt, ix, iz) {
    const boost = held.has('ShiftLeft') || held.has('ShiftRight') || pad.run > 0.5;
    const { kind } = ride, top = kind.maxMps * M, acc = kind.accMps2 * M;
    const max = boost ? kind.boostMps * M : top;
    let s = ride.speed;
    if (iz > 0.1) s += acc * iz * dt * (s < 0 ? 3 : 1);
    else if (iz < -0.1) s += (s > 0 ? -RIDE_BRAKE : -acc * 0.5) * -iz * dt;
    else s -= s * Math.min(1, RIDE_DRAG * dt);
    s = THREE.MathUtils.clamp(s, -RIDE_BACK, max);
    // steering bites with speed, and half as hard at a crawl; reversing turns the other way
    ride.heading += ix * kind.turn * dt * steerBite(s / M, kind.maxMps) * Math.sign(s || 1);
    const fx = Math.sin(ride.heading), fz = -Math.cos(ride.heading);
    const next = collider.move(pos.x, pos.z, fx * s * dt, fz * s * dt, RIDE_BODY);
    if (bounds) {
      next.x = THREE.MathUtils.clamp(next.x, bounds.x0, bounds.x1);
      next.z = THREE.MathUtils.clamp(next.z, Math.min(bounds.zN, bounds.zS), Math.max(bounds.zN, bounds.zS));
    }
    if (next.hit && Math.abs(s) > 2 * M) {
      const touch = touchWall({ speed: s, heading: ride.heading, wantX: fx * s * dt, wantZ: fz * s * dt, gotX: next.x - pos.x, gotZ: next.z - pos.z, dt });
      if (touch.bounced) {
        audio.land(true, Math.min(1, Math.abs(s) / top));
        padReader.rumble(Math.abs(s) / top);
      }
      s = touch.speed;
      ride.heading = touch.heading;
    }
    const stepM = Math.hypot(next.x - pos.x, next.z - pos.z) * METRES_PER_UNIT;
    walked += stepM;
    pos.x = next.x;
    pos.z = next.z;
    ride.speed = s;
    const pedalling = iz > 0.1;
    if (pedalling) ride.crank += crankTurn(stepM);
    const tilt = kind.hops ? 0 : ix * RIDE_TILT * Math.min(1, Math.abs(s) / top);
    ride.tilt += (tilt - ride.tilt) * Math.min(1, dt * 6);
    // the chase camera swings in behind the scooter; a drag still looks around
    if (lookPointer == null && !pad.looking) {
      const d = Math.atan2(Math.sin(ride.heading - yaw), Math.cos(ride.heading - yaw));
      yaw += d * Math.min(1, dt * 3);
      pitch += (-0.12 - pitch) * Math.min(1, dt * 2);
    }
    faceYaw = ride.heading;
    figure.step(0, dt);
    audio.rolling(s * METRES_PER_UNIT, hop.y > 0, dt, kind.sound, pedalling);
  }

  function jump() {
    if (!active || hop.y > 0 || hop.v > 0) return false;
    if (ride && !ride.kind.hops) {
      audio.ring();
      return false;
    }
    hop.v = ride ? JUMP_BOARD : JUMP_FOOT;
    audio.jump(!!ride);
    return true;
  }

  function stepHop(dt) {
    if (hop.y <= 0 && hop.v <= 0) return;
    hop.v -= GRAVITY * dt;
    hop.y += hop.v * dt;
    if (hop.y <= 0) {
      const impact = Math.min(1, -hop.v / 5);
      hop.y = 0;
      hop.v = 0;
      audio.land(!!ride, impact);
      padReader.rumble(impact * 0.5, 80);
    }
  }

  function easeLook(dt) {
    const k = reducedMotion || dt <= 0 ? 1 : 1 - Math.exp(-dt * LOOK_EASE);
    const dy = lookYaw * k, dp = lookPitch * k;
    yaw += dy;
    pitch = THREE.MathUtils.clamp(pitch + dp, -PITCH, PITCH);
    lookYaw -= dy;
    lookPitch = pitch <= -PITCH || pitch >= PITCH ? 0 : lookPitch - dp;
  }

  function update(dt) {
    if (!active) return false;
    leaveNewHouse();
    readPad(dt);
    if (!active) return false;
    easeLook(dt);
    stepHop(dt);
    audio.tick(dt);
    if (hud) stepInset(dt);
    let ix = stick.x + pad.x, iz = stick.z + pad.z;
    for (const code of held) {
      const k = KEYS[code];
      if (!k) continue;
      if (k[0] === 'x') ix += k[1];
      else iz += k[1];
    }
    const n = Math.hypot(ix, iz);
    if (n > 1) { ix /= n; iz /= n; }
    pumpSurface();
    if (seat) {
      if (n > 0.3 && !seat.hold) {
        standUp();
      } else {
        const { hold } = seat;
        hold?.input(ix, iz);
        const s = seat?.at(dt);
        if (!seat) {
          figure.step(0, dt);
          place(dt);
          return true;
        }
        pos.x = s.x;
        pos.z = s.z;
        seat.y = s.y;
        faceYaw = s.face;
        if (lookPointer == null && !pad.looking && lookYaw === 0) {
          const d = Math.atan2(Math.sin(s.view - yaw), Math.cos(s.view - yaw));
          yaw += d * Math.min(1, dt * 2.5);
          pitch += ((s.pitch ?? 0.12) - pitch) * Math.min(1, dt * 2);
        }
        figure.step(0, dt);
        place(dt);
        hold?.pose(figure.root);
        return true;
      }
    }
    if (ride) {
      rideStep(dt, ix, iz);
      surfClock -= dt;
      if (surfClock <= 0) {
        surfClock = 1;
        readStreet();
        readSurface(pos.x, pos.z, false);
      }
      place(dt);
      return true;
    }
    const shift = held.has('ShiftLeft') || held.has('ShiftRight');
    // HUD v2: past the stick ring the speed ramps from SPEED to RUN at 1.5
    // radii (spec 3.5); without hud, today's speed
    const touch = hud != null && stickPointer != null;
    const hurry = Math.max(pad.run, touch ? THREE.MathUtils.clamp((stick.r - 1) / 0.5, 0, 1) : 0);
    const speed = shift ? RUN : SPEED + (RUN - SPEED) * hurry;
    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    // forward (fx, fz); right (-fz, fx)
    const wx = (fx * iz - fz * ix) * speed;
    const wz = (fz * iz + fx * ix) * speed;
    const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 10);
    vel.x += (wx - vel.x) * k;
    vel.z += (wz - vel.z) * k;
    let stepM = 0;
    if (Math.abs(vel.x) + Math.abs(vel.z) > 1e-5) {
      let dx = vel.x * dt, dz = vel.z * dt;
      const next = collider.move(pos.x, pos.z, dx, dz, BODY);
      if (bounds) {
        next.x = THREE.MathUtils.clamp(next.x, bounds.x0, bounds.x1);
        next.z = THREE.MathUtils.clamp(next.z, Math.min(bounds.zN, bounds.zS), Math.max(bounds.zN, bounds.zS));
      }
      stepM = Math.hypot(next.x - pos.x, next.z - pos.z) * METRES_PER_UNIT;
      walked += stepM;
      if (next.hit) { vel.x *= 0.5; vel.z *= 0.5; }
      pos.x = next.x;
      pos.z = next.z;
    }
    shove();
    // the figure turns to where it walks; standing, it keeps its last heading
    if (n > 0.1 && stepM > 1e-4) {
      const want = Math.atan2(vel.x, -vel.z);
      const d = Math.atan2(Math.sin(want - faceYaw), Math.cos(want - faceYaw));
      faceYaw += d * Math.min(1, dt * 10);
    }
    const running = hud ? speed >= (SPEED + RUN) / 2 : speed === RUN;
    figure.step(stepM, dt, running);
    if (hop.y <= 0) {
      stepGap += stepM;
      if (stepGap >= STEP_EVERY * (running ? 1.3 : 1)) {
        stepGap = 0;
        audio.footstep(running);
      }
    }
    // the surface index follows the walker and what the scene has loaded
    surfClock -= dt;
    if (surfClock <= 0) {
      surfClock = 2;
      readStreet();
      readSurface(pos.x, pos.z, false);
    }
    // a place within reach offers its card (checked three times a second)
    nearClock -= dt;
    if (nearClock <= 0) {
      nearClock = 0.33;
      let best = null, bestD = PLACE_M * M;
      for (const s of spots) {
        if (Math.abs(s.x - pos.x) > 120 || Math.abs(s.z - pos.z) > 120) continue; // 480 m
        const d = s.outline ? (collider.inside(pos.x, pos.z) ? 0 : outlineDistance(s.outline, pos.x, pos.z)) : Math.hypot(s.x - pos.x, s.z - pos.z);
        if (d < bestD) { bestD = d; best = s; }
      }
      if (best !== near) {
        near = best;
        placeBtn.hidden = !near;
        if (near) placeBtn.textContent = placeBody ? `ⓘ ${near.name}` : `${near.name} ›`;
        syncSay();
      }
    }
    place(dt);
    return true;
  }

  return {
    start,
    stop,
    update,
    onKey,
    chooseHero,
    get rideMesh() {
      return ride?.mesh ?? null;
    },
    get facing() {
      return faceYaw;
    },
    onHero(watcher) {
      heroWatcher = watcher;
    },
    get heroComing() {
      return wardrobe.coming;
    },
    get hero() {
      return wardrobe.worn;
    },
    get active() {
      return active;
    },
    // tests and debugging
    get state() {
      return {
        x: +pos.x.toFixed(3), z: +pos.z.toFixed(3), yaw: +yaw.toFixed(3), pitch: +pitch.toFixed(3),
        eyeM: +((eyeY - ground(pos.x, pos.z)) * METRES_PER_UNIT).toFixed(2),
        liftM: +((ground(pos.x, pos.z) - heightAt(pos.x, pos.z)) * METRES_PER_UNIT).toFixed(2),
        walkedM: +walked.toFixed(1), inside: collider.inside(pos.x, pos.z), buildings: collider.count,
        view, near: near ? near.i : null, seats: seatCount, solids: solidCount, blockers: blockers.length, bumps, touching, lanes: street()?.lanes?.X?.length || 0,
        blocked: collider.blocked(pos.x, pos.z, BODY * 0.9),
        camM: +(Math.hypot(camera.position.x - pos.x, camera.position.z - pos.z) * METRES_PER_UNIT).toFixed(2),
        camInside: collider.inside(camera.position.x, camera.position.z),
        figure: figure.root.visible,
        speedM: +(Math.hypot(vel.x, vel.z) * METRES_PER_UNIT).toFixed(2),
        runZone: stick.r > 1,
      };
    },
    setView,
    setViewInset,
    // tests: the figure's chest in CSS px, or null when it is behind the camera
    screenPoint() {
      if (!active) return null;
      const feet = eyeY - EYE + (ride ? ride.kind.deckM * M : 0);
      const v = new THREE.Vector3(pos.x, feet + 1.3 * M, pos.z);
      camera.updateMatrixWorld();
      v.project(camera);
      if (v.z > 1) return null;
      const r = dom.getBoundingClientRect();
      return { x: Math.round(r.left + (v.x + 1) / 2 * r.width), y: Math.round(r.top + (1 - v.y) / 2 * r.height) };
    },
    // cheap, every frame (street-missions.js): where the walker is and faces
    // (forward is sin(yaw), -cos(yaw))
    get position() {
      return { x: pos.x, z: pos.z, yaw };
    },
    get feetY() {
      return feetY;
    },
    // can a body stand at (x, z), world units
    free(x, z) {
      return !collider.blocked(x, z, BODY);
    },
    // a solid circle { x, z, r } or rectangle { x, z, w, d, ry } (scene units)
    // the walker cannot enter; returns off() (docs/specs/play-mobile-v3.md,
    // Shell additions, walk.addBlocker). Order: push the shape, then, when
    // active and the walker stands inside it, search for a free point out to
    // the extent + 2 m (0.25 m steps); a point moves the walker, null splices
    // the shape out again and installs nothing (the prop stands with no
    // blocker; a walker is never trapped).
    addBlocker(shape) {
      const b = { ...shape };
      blockers.push(b);
      if (active && inBlocker(pos.x, pos.z)) {
        const E = (b.r != null ? b.r : Math.hypot(b.w, b.d) / 2) + GROW;
        const free = collider.freeNear(pos.x, pos.z, BODY, E + 2 * M, 0.25 * M);
        if (free) { pos.x = free.x; pos.z = free.z; }
        else {
          blockers.splice(blockers.indexOf(b), 1);
          return () => {};
        }
      }
      return () => {
        const i = blockers.indexOf(b);
        if (i >= 0) blockers.splice(i, 1);
      };
    },
    // tests only: the next readStreet() sees a "different" street object and
    // builds a new collider (a teleport never does that). The blocker-survival
    // test of the dress-natal gate uses it.
    rebuildStreet() {
      streetSeen = null;
      readStreet();
    },
    prepareGround(x, z) {
      if (active) return true;
      if (!job) {
        readStreet();
        readSurface(x, z, 'in-slices');
      }
      pumpSurface();
      return !job;
    },
    // where a person stands at (x, z) (street-missions.js): the drawn surface
    // a walker from the street reaches, and whether a drawn surface hangs
    // over it (a porch roof, a vault, an arch): a person under a roof waits
    // inside a building
    standAt(x, z) {
      const from = laneGround(x, z);
      const y = surfaceAt(x, z, from) ?? from;
      const bucket = surf?.grid.get(Math.floor(x) * 65536 + Math.floor(z));
      let roofed = false;
      if (bucket) {
        const t = surf.tri;
        for (const a of bucket) {
          const x1 = t[a], z1 = t[a + 2], x2 = t[a + 3], z2 = t[a + 5], x3 = t[a + 6], z3 = t[a + 8];
          const den = (z2 - z3) * (x1 - x3) + (x3 - x2) * (z1 - z3);
          const u = ((z2 - z3) * (x - x3) + (x3 - x2) * (z - z3)) / den;
          const v = ((z3 - z1) * (x - x3) + (x1 - x3) * (z - z3)) / den;
          if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
          if (u * t[a + 1] + v * t[a + 4] + (1 - u - v) * t[a + 7] > y + 2 * M) { roofed = true; break; }
        }
      }
      return { y, roofed };
    },
    // an e-scooter (street-missions.js): ride it, step off it
    mount,
    dismount,
    sit,
    letGo,
    standUp,
    get seated() {
      return !!seat;
    },
    jump,
    get audio() {
      return audio;
    },
    get hop() {
      return hop.y;
    },
    get riding() {
      return ride ? { kind: ride.kind.id, speedKmh: +((ride.speed / M) * 3.6).toFixed(1), heading: +ride.heading.toFixed(3) } : null;
    },
    // a free point for a body within maxM metres of (x, z), or null (social
    // "Go there", docs/specs/social-v1.md 7b)
    freeNear(x, z, maxM = 4) {
      return collider.freeNear(x, z, BODY, maxM * M, 0.25 * M);
    },
    // tests, and social "Go there": put the walker at a point (world units);
    // false when it is blocked. The walker arrives standing still.
    addSolids,
    teleport(x, z) {
      if (collider.blocked(x, z, BODY)) return false;
      pos.x = x;
      pos.z = z;
      vel.x = vel.z = 0;
      nearClock = 0;
      readSurface(x, z);
      feetY = null;
      feetY = ground(x, z);
      eyeY = feetY + EYE;
      return true;
    },
    // tests: the drawn bodies of a kind ('people', 'traffic') as [x, z] pairs
    bodies(name) {
      const out = [];
      scene.getObjectByName(name)?.traverse((o) => {
        if (o.userData.crowdBody && o.visible) out.push([o.position.x, o.position.z]);
        if (!o.isInstancedMesh || !o.visible || o.name === 'traffic-lights') return;
        const e = o.instanceMatrix.array;
        for (let k = 0; k < o.count; k++) out.push([e[k * 16 + 12], e[k * 16 + 14]]);
      });
      return out;
    },
    // tests: hold a direction without a keyboard ({x, z} in -1..1), turn
    setInput(x = 0, z = 0) {
      stick.x = x;
      stick.z = z;
    },
    turn(toYaw, toPitch = 0) {
      yaw = toYaw;
      pitch = toPitch;
      lookYaw = lookPitch = 0;
    },
  };
}
