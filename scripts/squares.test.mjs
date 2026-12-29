import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { WALTZ, createBandstandWaltz } from '../src/bandstand-waltz.js';
import { CALCADA, gardenPaving } from '../src/calcada-pattern.js';
import { fitLandmark, setDims } from '../src/fit.js';
import { S, createProjection } from '../src/geo.js';
import { loadCityModels } from '../src/models.js';
import { ARCADA, CENTRE, LAPA, PARASOLS, STREET, TERRACE_Z, WHALE } from '../src/models/praca-plan.js';
import { ARMS, BANDSTAND, BASINS, BENCHES, CAFE, EAST_SQUARES, GARDEN_LAMPS, LAWN_Y, PAPAL, SEAT_WALL, SHRUBS, TREES, WALK_LAMPS, armPaving } from '../src/models/avenida-plan.js';
import { cutAcross } from '../src/models/cut-across.js';
import { area, inside } from '../src/models/geom.js';
import { Kit } from '../src/models/kit.js';
import { SPECIES, crownShape } from '../src/models/park-trees.js';
import { createPlaceMoments } from '../src/place-moments.js';
import { metresToBox, metresToOutline } from '../src/subject-distance.js';
import { pavedGardens, solidsOfFit, terracesOfFits } from '../src/wall-cuts.js';
import { createCollider } from '../src/walk-collide.js';

registerHooks({
  load(url, context, next) {
    const loaded = next(url, context);
    if (!url.includes('/src/')) return loaded;
    return { ...loaded, source: String(loaded.source).replaceAll('import.meta.glob(', 'Object(').replaceAll('import.meta.env', '({})') };
  },
});
const { surfaceHeights } = await import('../src/life.js');
const { PLACES, createNearestSlot, createPlaceDetails } = await import('../src/place-detail.js');
const { buildRoads, clipQuads } = await import('../src/roads.js');
const { landmarkFloors } = await import('../src/streetscape.js');

const load = (file) => JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url), 'utf8'));
setDims(load('dimensions.json'));
await loadCityModels('braga');
const landmarks = load('landmarks.json');
const roads = load('roads.json');
const projection = createProjection(roads.origin, roads.bbox, landmarks, load('terrain.json'));
const footprints = load('footprints.json');
const fitOf = (id) => fitLandmark(landmarks.find((landmark) => landmark.id === id), { project: projection.project, rawAt: projection.terrain.rawAt, footprints });
const avenue = fitOf('avenida-central');
const praca = fitOf('praca-republica');
const church = fitOf('congregados');

const localOf = (fit) => {
  const { ex, ez } = fit.frame;
  return fit.geometry.clone().applyMatrix4(new THREE.Matrix4().set(ex.x * S, 0, ez.x * S, 0, 0, S, 0, 0, ex.z * S, 0, ez.z * S, 0, 0, 0, 0, 1).invert());
};

function eyeOn(geometry) {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  return (from, towards) => new THREE.Raycaster(new THREE.Vector3(...from), new THREE.Vector3(...towards)).intersectObject(mesh).map(({ point }) => point);
}

const avenueModel = localOf(avenue);
const seenOnAvenue = eyeOn(avenueModel);
const heightsAt = (x, z) => seenOnAvenue([x, 60, z], [0, -1, 0]).map(({ y }) => y);
const world = ({ x, z }) => ({ x, z });
const middleOf = (ring) => ring.reduce(([sx, sz], [x, z]) => [sx + x / ring.length, sz + z / ring.length], [0, 0]);
const collider = createCollider(solidsOfFit({ rule: avenue.rule, frame: { toWorldM: (x, z) => [x, z] } }, 1), 4);

const SQUARE = [[0, 0], [10, 0], [10, 10], [0, 10]];

test('a cut divides a lawn in two parts that together keep its whole area', () => {
  for (const ring of [SQUARE, SQUARE.slice().reverse(), [...SQUARE.slice(2), ...SQUARE.slice(0, 2)]]) {
    for (const line of [[[-1, 4], [11, 4]], [[4, 12], [5, 5], [7, 5], [7, -2]]]) {
      const parts = cutAcross(ring, line);
      const areas = parts.map((part) => Math.abs(area(part)));
      assert.ok(Math.abs(areas[0] + areas[1] - 100) < 1e-9, `${areas}`);
      assert.ok(Math.min(...areas) > 20);
      assert.ok(!parts.some((part) => inside(part, ...line[0])));
    }
  }
  assert.throws(() => cutAcross(SQUARE, [[2, 2], [5, 5]]));
});

test('the paved arms and squares of the avenue have no lawn and no kerb across them', () => {
  for (const arm of ARMS) {
    const [from, to] = [[arm.west, arm.east].map((side) => side[0]), [arm.west, arm.east].map((side) => side.at(-1))].map(middleOf);
    for (let share = 0; share <= 1; share += 0.02) {
      const [x, z] = [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
      if (!inside(armPaving(arm), x, z)) continue;
      assert.deepEqual(heightsAt(x, z).filter((y) => y > -0.4 && y < 1.5), [], `${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
  }
  for (const arm of ARMS) for (const side of [arm.west, arm.east]) for (const [i, [bx, bz]] of side.slice(1).entries()) {
    const [ax, az] = side[i];
    const long = Math.hypot(bx - ax, bz - az);
    const across = [-(bz - az) / long, (bx - ax) / long].map((step) => step * 0.5);
    const [x, z] = [[1, 1], [-1, -1]].map((way) => [(ax + bx) / 2 + across[0] * way[0], (az + bz) / 2 + across[1] * way[1]]).find((at) => inside(armPaving(arm), ...at));
    assert.deepEqual(heightsAt(x, z).filter((y) => y > -0.4 && y < 1.5), [], `edge ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
  for (const square of EAST_SQUARES) assert.deepEqual(heightsAt(...middleOf(square)).filter((y) => y > -0.4 && y < 1.5), []);
  assert.ok(heightsAt(25, -64).some((y) => Math.abs(y - LAWN_Y) < 0.05), 'the lawn beside the north arm');
});

test('the church stands level with its forecourt and with the avenue', () => {
  assert.ok(church.baseM - avenue.baseM < 0 && church.baseM - avenue.baseM > -0.7, `${church.baseM} beside ${avenue.baseM}`);
});

test('nothing solid stands on the paved arms, in the basins or in the café', () => {
  const things = [...TREES.map(({ x, z }) => [x, z]), ...SHRUBS, ...WALK_LAMPS, ...GARDEN_LAMPS, ...BENCHES];
  const kept = [...ARMS.map(armPaving), ...EAST_SQUARES, CAFE.outline, ...Object.values(BASINS).map(({ x0, x1, z0, z1 }) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]])];
  for (const [x, z] of things) for (const ring of kept) assert.ok(!inside(ring, x, z), `${x}, ${z}`);
});

test('every crown stays above the head of a visitor and outside the bandstand', () => {
  const down = Array.from({ length: 200 }, (_, i) => new THREE.Vector3().setFromSphericalCoords(1, Math.acos(1 - (2 * (i + 0.5)) / 200), i * 2.4).toArray());
  for (const tree of TREES.filter(({ kind }) => SPECIES[kind])) {
    const { centre, reach } = crownShape(tree);
    for (const direction of down) {
      const [dx, dy, dz] = reach(direction);
      const [x, y, z] = [centre[0] + dx, centre[1] + dy, centre[2] + dz];
      assert.ok(LAWN_Y + y > 2.3, `${tree.kind} at ${tree.x}, ${tree.z}: ${y.toFixed(2)}`);
      assert.ok(Math.hypot(x - BANDSTAND.at[0], z - BANDSTAND.at[1]) > BANDSTAND.roof, `${tree.kind} at ${tree.x}, ${tree.z} reaches the bandstand`);
    }
  }
});

test('the stair of the bandstand is open and its other sides are closed', () => {
  const at = (angle, r) => [BANDSTAND.at[0] + Math.sin(angle) * r, BANDSTAND.at[1] + Math.cos(angle) * r];
  const walkIn = (angle) => {
    const [x, z] = at(angle, 7);
    return collider.move(x, z, -Math.sin(angle) * 5, -Math.cos(angle) * 5, 0.3).hit;
  };
  assert.ok(!walkIn(BANDSTAND.stairTurn));
  for (const turn of [0.7, 1.6, Math.PI, 4.4, 5.4]) assert.ok(walkIn(BANDSTAND.stairTurn + turn), `${turn}`);
  let last = 0;
  for (let r = BANDSTAND.podium + BANDSTAND.stairRun; r > 1; r -= 0.1) {
    const y = Math.max(...heightsAt(...at(BANDSTAND.stairTurn, r)).filter((one) => one < last + 0.75));
    assert.ok(y > last - 0.35, `gap at ${r.toFixed(1)}: ${last} to ${y}`);
    last = Math.max(last, y);
  }
  assert.ok(Math.abs(last - BANDSTAND.floor) < 0.2, `${last}`);
  const inward = [-Math.sin(BANDSTAND.stairTurn), 0, -Math.cos(BANDSTAND.stairTurn)];
  const [x, z] = at(BANDSTAND.stairTurn, 5);
  const railOnTheWay = seenOnAvenue([x, BANDSTAND.floor + 0.6, z], inward).filter((point) => Math.hypot(point.x - x, point.z - z) < 4);
  assert.equal(railOnTheWay.length, 0);
});

test('the basins, the café, the plants, the lamps and the walls stop a visitor', () => {
  for (const { x0, x1, z0, z1 } of Object.values(BASINS)) {
    const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
    for (const [from, step] of [[[x0 - 1.5, z], [4, 0]], [[x1 + 1.5, z], [-4, 0]], [[x, z0 - 1.5], [0, 4]], [[x, z1 + 1.5], [0, -4]]]) assert.ok(collider.move(...from, ...step, 0.3).hit, `basin ${from}`);
  }
  for (const [dx, dz] of [[16, 0], [-16, 0], [0, 16], [0, -16]]) assert.ok(collider.move(...middleOf(CAFE.outline), dx, dz, 0.3).hit, `café ${dx}, ${dz}`);
  for (const [x, z] of [...TREES.map((tree) => [tree.x, tree.z]), ...SHRUBS, ...WALK_LAMPS, ...GARDEN_LAMPS]) assert.ok(collider.blocked(x, z, 0.3), `${x}, ${z}`);
  for (const [from, to] of [PAPAL.wall, PAPAL.farWall, [[SEAT_WALL.x, SEAT_WALL.z0], [SEAT_WALL.x, SEAT_WALL.z1]]]) {
    const [x, z] = middleOf([from, to]);
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [dx, dz] = [(to[1] - from[1]) / long, (from[0] - to[0]) / long];
    assert.ok(collider.move(x - dx * 1.5, z - dz * 1.5, dx * 3, dz * 3, 0.3).hit, `wall at ${x}, ${z}`);
  }
});

test('the monuments, the café and the water basins stand in the drawn avenue', () => {
  const monuments = avenue.footprint.partsOf('monument');
  assert.ok(monuments.length >= 3);
  for (const { name, pts: [[x, z]] } of monuments.filter((one) => /Roby|Grande Guerra|Ondina/.test(one.name))) assert.ok(Math.max(...heightsAt(x, z)) > 1.9, name);
  const [cx, cz] = CAFE.drum.at;
  assert.ok(Math.max(...heightsAt(cx, cz)) > 5);
  for (const { x0, x1, z0, z1 } of Object.values(BASINS)) {
    const [middleX, middleZ] = [(x0 + x1) / 2, (z0 + z1) / 2];
    const water = Math.max(...heightsAt(middleX + 4.4, middleZ + 4.4));
    const rim = Math.max(...heightsAt(middleX, z0 + 0.2));
    assert.ok(Number.isFinite(water) && water < LAWN_Y, `water at ${water}`);
    assert.ok(Number.isFinite(rim) && rim > water + 0.2, `rim at ${rim} over water at ${water}`);
  }
});

test('the bandstand carries its roof and a lyre on top', () => {
  const [x, z] = BANDSTAND.at;
  const eave = Math.max(...heightsAt(x + BANDSTAND.roof - 1, z));
  const top = Math.max(...Array.from({ length: 21 }, (_, i) => heightsAt(x, z + (i - 10) * 0.03)).flat());
  assert.ok(eave > BANDSTAND.floor + 2.5, `roof at ${eave}`);
  assert.ok(top > eave + 1.3, `lyre at ${top}`);
});

test('the Lapa church stands in the middle of the Arcada with three open arches', () => {
  const seen = eyeOn(localOf(praca));
  const towards = [0, 0, -1];
  for (const { x } of LAPA.doors) {
    const [behindArch] = seen([CENTRE + x, STREET + 3, ARCADA.front + 1.4], towards);
    assert.ok(behindArch.z < ARCADA.front - 1.5, `arch at ${x} is shut at ${behindArch.z}`);
  }
  const front = [0, 0.2, 0.4, 0.6].flatMap((ahead) => seen([CENTRE, 60, ARCADA.front + ahead], [0, -1, 0]).map(({ y }) => y));
  assert.ok(Math.max(...front) > STREET + LAPA.eaves + LAPA.gable * 0.9, `gable at ${Math.max(...front)}`);
});

test('the arches of the Arcada are open, and the whale and the parasols stand before it', () => {
  const seen = eyeOn(localOf(praca));
  const top = (x, z) => Math.max(...seen([x, 60, z], [0, -1, 0]).map(({ y }) => y));
  const { bays, pitch, front, gallery, centres } = ARCADA;
  for (const centre of Object.values(centres)) {
    for (let i = 0; i < bays; i++) {
      const x = centre + (i + 0.5 - bays / 2) * pitch;
      const [first] = seen([x, STREET + 3, front + 1.4], [0, 0, -1]);
      assert.ok(first.z < front - gallery + 0.6, `bay at ${x.toFixed(1)} is shut at ${first.z.toFixed(1)}`);
    }
  }
  assert.ok(top(...WHALE.at) > STREET + 1.5);
  for (const { xs } of Object.values(PARASOLS)) for (const x of xs) assert.ok(top(x, TERRACE_Z) > STREET + 2.4, `parasol ${x}`);
});

test('the three stone hills reach their planned height and stop a visitor', () => {
  for (const { base, tip, h } of PAPAL.spikes) {
    const [x, z] = middleOf([...base, tip]).map((value, axis) => value + PAPAL.at[axis]);
    assert.ok(collider.move(x - 8, z, 7.5, 0, 0.3).hit);
    assert.ok(Math.max(...heightsAt(PAPAL.at[0] + tip[0] * 0.98 + middleOf(base)[0] * 0.02, PAPAL.at[1] + tip[1] * 0.98 + middleOf(base)[1] * 0.02)) > h * 0.85);
  }
});

test('the squares of the garden replace their copies from the map and keep the named squares', () => {
  const garden = { outline: [[0, 0], [100, 0], [100, 100], [0, 100]].map(([x, z]) => ({ x, z })), squares: [[[10, 10], [30, 10], [30, 30], [10, 30]].map(([x, z]) => ({ x, z }))] };
  const copy = { osm: 'copy', name: '', cx: 20, cz: 20, pat: CALCADA.net };
  const path = { osm: 'path', name: '', cx: 60, cz: 60, pat: CALCADA.net };
  const named = { osm: 'named', name: 'Largo', cx: 21, cz: 21, pat: CALCADA.net };
  const far = { osm: 'far', name: '', cx: 160, cz: 60, pat: CALCADA.net };
  const { kept, replaced, squares } = gardenPaving([copy, path, named, far], [garden]);
  assert.deepEqual(replaced, [copy]);
  assert.deepEqual(kept.map(({ osm, pat }) => [osm, pat]), [['path', CALCADA.plaza], ['named', CALCADA.net], ['far', CALCADA.net]]);
  assert.deepEqual(squares.map(({ pat, toOutline }) => [pat, toOutline]), [[CALCADA.plaza, true]]);
  assert.equal(path.pat, CALCADA.net);
  assert.deepEqual(gardenPaving([far], []), { kept: [far], replaced: [], squares: [] });
});

test('the map copies of the squares are found in the real data', () => {
  const [garden] = pavedGardens([avenue], [avenue.footprint.outline.map((at) => avenue.frame.toWorldM(...at)).map(([x, z]) => ({ x: x * S, z: z * S }))], S);
  const mapped = load('streetscape.json').areas.map((one) => {
    const poly = one.r.map(([lat, lon]) => projection.project(lat, lon)).map(world);
    return { osm: one.id, name: one.name ?? '', cx: poly.reduce((sum, { x }) => sum + x, 0) / poly.length, cz: poly.reduce((sum, { z }) => sum + z, 0) / poly.length };
  });
  const { replaced } = gardenPaving(mapped, [garden]);
  assert.deepEqual(replaced.map(({ osm }) => osm).sort(), ['w1301012048', 'w509880268', 'w899925240']);
  for (const { osm } of replaced) assert.ok(roads.features.some((feature) => feature.osm === osm && feature.t.hw === 'pedestrian'), osm);
});

test('a folded ribbon has no surface left', () => {
  const ribbon = Float32Array.from([0, 1, 0, 0, 1, 2, 9, 1, 2, 9, 1, 0]);
  assert.equal(clipQuads(ribbon, 0, 1, () => true), 1);
  assert.equal(ribbon[0], ribbon[9]);
  assert.equal(ribbon[3], ribbon[6]);
});

test('only the named pedestrian streets fold away', () => {
  const [gone, stays] = ['w899925240', roads.features.find((one) => one.t.hw === 'pedestrian' && one.t.name === 'Rua do Souto').osm];
  const features = roads.features.filter(({ osm }) => osm === gone || osm === stays);
  const surfaceOf = (folded) => {
    const { group } = buildRoads({ ...roads, features }, projection.project, () => 0);
    if (folded) group.userData.foldPedestrian(new Set(folded));
    const areas = [];
    group.traverse((mesh) => {
      if (!/^street-/.test(mesh.name) || !mesh.geometry) return;
      const at = mesh.geometry.attributes.position.array;
      for (let i = 0; i < at.length; i += 12) areas.push(Math.abs((at[i + 6] - at[i]) * (at[i + 11] - at[i + 5]) - (at[i + 8] - at[i + 2]) * (at[i + 9] - at[i + 3])) / 2);
    });
    return areas.reduce((sum, one) => sum + one, 0);
  };
  const [all, one, none] = [surfaceOf(), surfaceOf([gone]), surfaceOf([gone, stays])];
  assert.ok(one > 0 && one < all, `${one} of ${all}`);
  assert.equal(none, 0);
});

test('the terraces lie in front of the arcade, in world units', () => {
  const [none, [terrace]] = terracesOfFits([avenue, praca], S);
  assert.deepEqual(none, []);
  const { ex, ez, O } = praca.frame;
  for (const { x, z } of terrace) {
    const [dx, dz] = [x / S - O.x, z / S - O.z];
    assert.ok(dx * ez.x + dz * ez.z > ARCADA.front && dx * ez.x + dz * ez.z < ARCADA.front + 9);
    assert.ok(Math.abs(dx * ex.x + dz * ex.z) < 82);
  }
});

const plate = (x0, x1, y) => {
  const geometry = new THREE.PlaneGeometry(x1 - x0, 20).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, 0);
  geometry.computeBoundingBox();
  return geometry;
};

test('the paving runs on under the parasols, but nobody walks there', () => {
  const [floor, roof] = [new THREE.Mesh(plate(-10, 10, 0.1)), new THREE.Mesh(plate(4, 10, 0.8))];
  const poly = [[-10, -10], [10, -10], [10, 10], [-10, 10]].map(([x, z]) => ({ x, z }));
  const terrace = [[3, -10], [10, -10], [10, 10], [3, 10]].map(([x, z]) => ({ x, z }));
  const setup = { items: [{ index: 0, data: { id: 'square' }, meshes: [floor, roof] }], outlines: [poly], heightAt: () => 0, surfaceHeights, near: () => true };
  const paved = ({ floors: [{ Y, nx, STEP, x0 }] }, x) => Number.isFinite(Y[20 * nx + Math.round((x - x0) / STEP)]);
  const without = landmarkFloors(setup);
  const covered = landmarkFloors({ ...setup, terraces: [[terrace]] });
  assert.ok(paved(without, 0) && !paved(without, 7));
  assert.ok(paved(covered, 0) && paved(covered, 7));
  assert.ok(Number.isFinite(covered.at(0, 0)));
  assert.ok(Number.isNaN(covered.at(7, 0)));
});

test('the ground is read from the full model while its light copy is on screen', () => {
  const mesh = new THREE.Mesh(plate(0, 1, 5));
  assert.ok(Number.isNaN(surfaceHeights(mesh, [6], [0], [-1], [9])[0]));
  mesh.userData.lod = { full: plate(-10, 10, 2) };
  assert.equal(surfaceHeights(mesh, [6], [0], [-1], [9])[0], 2);
});

test('the distance to an outline is zero inside and counts to the nearest wall outside', () => {
  const frame = { outline: SQUARE, O: { x: 100, z: 50 }, ex: { x: 0, z: 1 }, ez: { x: -1, z: 0 } };
  const metres = (x, z) => metresToOutline({ fit: { frame } }, { x: (100 - z) * S, z: (50 + x) * S });
  assert.equal(metres(4, 4), 0);
  assert.ok(Math.abs(metres(4, 13) - 3) < 1e-9);
  assert.ok(Math.abs(metres(-3, -4) - 5) < 1e-9);
});

const detailed = Object.keys(PLACES).map((id) => ({ ready: true, data: { id }, fit: fitOf(id) }));

async function openedAt(item, metres, metresFrom) {
  const slot = createNearestSlot({ items: detailed, range: { show: 140, hide: 200 }, metresTo: metresToBox, metresFrom, open: async () => ({ close() {} }) });
  const centre = item.fit.frameBox.getCenter(new THREE.Vector3());
  const { viewBearing: turn } = item.fit;
  const eye = centre.clone().add(new THREE.Vector3(Math.sin(turn) * 0.94, 0.34, Math.cos(turn) * 0.94).multiplyScalar(metres * S));
  await slot.update(eye, metresFrom === metresToBox ? eye : centre);
  return slot.shown;
}

test('the place you look at gets the close detail, also when the camera is over its neighbour', async () => {
  for (const item of detailed) for (const metres of [20, 60, 100]) assert.equal(await openedAt(item, metres, metresToOutline), item.data.id, `${metres} m`);
  const keep = detailed.find(({ data }) => data.id === 'torre-menagem');
  assert.equal(await openedAt(keep, 60, metresToBox), 'praca-republica', 'boxes alone give the keep away to the square');
});

function keepSeenFromTheSquare() {
  const items = ['praca-republica', 'torre-menagem'].map((id, index) => {
    const { fit } = detailed.find(({ data }) => data.id === id);
    const holder = new THREE.Object3D();
    holder.position.copy(fit.pivot);
    return { ready: true, data: { id }, index, movers: [], fit, meshes: [holder] };
  });
  const keep = items[1].fit.frameBox.getCenter(new THREE.Vector3());
  const square = items[0].fit.frameBox.getCenter(new THREE.Vector3());
  const eye = keep.clone().add(square.sub(keep).setY(0).setLength(40 * S)).setY(keep.y + 25 * S);
  return { items, eye, keep };
}

test('the lamps go to the keep when a visitor over the square looks at it', () => {
  const { items, eye, keep } = keepSeenFromTheSquare();
  const glow = { uGlowAt: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uGlowColor: { value: [new THREE.Vector3(), new THREE.Vector3()] } };
  const show = createPlaceMoments({ items, glow, getWalk: () => null, say() {}, t: String });
  const [KEEP_REACH, ARCADE_REACH] = [4.2, 17].map((metres) => metres * S);
  show.update(eye, 0.1, 1, keep);
  assert.ok(Math.abs(glow.uGlowAt.value[0].w - KEEP_REACH) < 1e-9, `${glow.uGlowAt.value[0].w / S}`);
  show.update(eye, 0.1, 1);
  assert.ok(Math.abs(glow.uGlowAt.value[0].w - ARCADE_REACH) < 1e-9, `${glow.uGlowAt.value[0].w / S}`);
});

test('the close detail goes to the keep when a visitor over the square looks at it', async () => {
  globalThis.requestAnimationFrame ??= (run) => setTimeout(run, 0);
  const { items, eye, keep } = keepSeenFromTheSquare();
  const opened = async (focus) => {
    const debug = {};
    const places = createPlaceDetails({ items, material: new THREE.MeshBasicMaterial(), nature: { woods: [], placeCap: 0, setPlaceTrees() {} }, heightAt: () => 0, project: () => ({ x: 0, z: 0 }), buildings: [], roads: [], lite: true, reducedMotion: true, debug });
    for (let i = 0; i < 2000 && !debug.places.carving; i++) {
      places.update(eye, 0.1, false, focus);
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
    return debug.places.carving;
  };
  assert.equal(await opened(keep), 'torre-menagem');
  assert.equal(await opened(eye), 'praca-republica');
});

test('every carved detail belongs to the place that is chosen when a visitor looks at it', () => {
  for (const item of detailed) {
    for (const { kind, matrix } of item.fit.geometry.userData.carvings ?? []) {
      const [wx, wz] = item.fit.frame.toWorldM(matrix.elements[12], matrix.elements[14]);
      const at = { x: wx * S, z: wz * S };
      for (const other of detailed) if (other !== item) assert.ok(metresToOutline(item, at) < metresToOutline(other, at), `${kind} of ${item.data.id} goes to ${other.data.id}`);
    }
  }
});

test('the bandstand takes the close detail back from the square around it', async () => {
  const [square, avenueItem] = ['praca-republica', 'avenida-central'].map((id) => detailed.find(({ data }) => data.id === id));
  const slot = createNearestSlot({ items: [square, avenueItem], range: { show: 140, hide: 200 }, metresTo: metresToBox, metresFrom: metresToOutline, open: async () => ({ close() {} }) });
  const worldAt = (item, x, z) => {
    const [wx, wz] = item.fit.frame.toWorldM(x, z);
    return new THREE.Vector3(wx * S, item.fit.pivot.y, wz * S);
  };
  const stops = [[worldAt(square, ...WHALE.at), 'praca-republica'], [worldAt(avenueItem, ...BANDSTAND.at), 'avenida-central'], [worldAt(square, ...WHALE.at), 'praca-republica']];
  for (const [at, id] of stops) {
    await slot.update(at);
    assert.equal(slot.shown, id);
  }
});

test('a walker beside the castle keep is at the keep, not on the square', () => {
  const keep = detailed.find(({ data }) => data.id === 'torre-menagem');
  for (const [x, z] of keep.fit.frame.outline) {
    const [wx, wz] = keep.fit.frame.toWorldM(x * 1.4, z * 1.4);
    const at = { x: wx * S, z: wz * S };
    for (const other of detailed) if (other !== keep) assert.ok(metresToOutline(keep, at) < metresToOutline(other, at), other.data.id);
  }
});

const TURNED = { ex: { x: 0.6, z: 0.8 }, ez: { x: -0.8, z: 0.6 } };
const AVENUE_X = 30;

function squaresVisit({ at: [along, across] = [0, 0], up = 0, active = true, muted = false } = {}) {
  const place = (id, x) => ({ ready: true, data: { id }, fit: { frame: TURNED, box: new THREE.Box3(new THREE.Vector3(x, 0, 0), new THREE.Vector3(x, 0, 0)) }, meshes: [{ position: new THREE.Vector3(5, 2, 7) }] });
  const { context, out } = radio();
  const stand = ([a, c]) => ({ x: 5 + (a * TURNED.ex.x + c * TURNED.ez.x) * S, z: 7 + (a * TURNED.ex.z + c * TURNED.ez.z) * S });
  const walk = { active, position: stand([along, across]), feetY: 2 + up * S, audio: { context, out, sfxMuted: muted } };
  const said = [];
  const glow = { uGlowAt: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uGlowColor: { value: [new THREE.Vector3(), new THREE.Vector3()] } };
  const show = createPlaceMoments({ items: [place('avenida-central', AVENUE_X), place('praca-republica', 0)], glow, getWalk: () => walk, say: (line) => said.push(line), t: String });
  const lookFrom = (x, night) => {
    show.update(new THREE.Vector3(x, 0, 0), 0.1, night);
    return { reach: glow.uGlowAt.value[0].w, power: glow.uGlowColor.value.reduce((sum, { x: r, y: g, z: b }) => sum + r + g + b, 0) };
  };
  return { context, walk, lookFrom, said, lamps: glow.uGlowAt.value };
}

test('a visitor hears the three things to find once, in the square they walk in', () => {
  for (const { x, at, found } of [{ x: 0, at: [20, -60], found: /кита/ }, { x: AVENUE_X, at: [0, 20], found: /лиру/ }]) {
    const { lookFrom, said, walk } = squaresVisit({ at });
    lookFrom(x, 0);
    lookFrom(x, 0);
    assert.equal(said.length, 1);
    assert.match(said[0], found);
    const flying = squaresVisit({ at, active: false });
    flying.lookFrom(x, 0);
    assert.equal(flying.said.length, 0);
    assert.ok(walk.active);
  }
});

test('the lamps of the arcade hang in its gallery, one in each wing', () => {
  const { lookFrom, lamps } = squaresVisit();
  lookFrom(0, 1);
  for (const [i, centre] of Object.values(ARCADA.centres).entries()) {
    const [dx, dz] = [(lamps[i].x - 5) / S, (lamps[i].z - 7) / S];
    const [along, across] = [dx * TURNED.ex.x + dz * TURNED.ex.z, dx * TURNED.ez.x + dz * TURNED.ez.z];
    assert.ok(Math.abs(along - centre) < 1e-6, `${along}`);
    assert.ok(across < ARCADA.front && across > ARCADA.front - ARCADA.gallery, `${across}`);
    assert.ok((lamps[i].y - 2) / S > STREET + 2.5);
  }
});

test('only a visitor up on the bandstand starts the waltz, and it ends with the walk', () => {
  const played = (visit) => {
    const visitor = squaresVisit(visit);
    visitor.lookFrom(AVENUE_X, 0);
    return visitor.context.started;
  };
  const [x, z] = BANDSTAND.at;
  assert.ok(played({ at: [x, z], up: BANDSTAND.floor }) > 0);
  assert.equal(played({ at: [x, z], up: 0.48 }), 0);
  assert.equal(played({ at: [x, z + 7], up: BANDSTAND.floor }), 0);
  assert.equal(played({ at: [x, -z], up: BANDSTAND.floor }), 0);
  assert.equal(played({ at: [x, z], up: BANDSTAND.floor, muted: true }), 0);
  assert.equal(played({ at: [x, z], up: BANDSTAND.floor, active: false }), 0);

  const visitor = squaresVisit({ at: [x, z], up: BANDSTAND.floor });
  visitor.lookFrom(AVENUE_X, 0);
  visitor.walk.active = false;
  visitor.lookFrom(AVENUE_X, 0);
  const { started } = visitor.context;
  visitor.context.currentTime = 1;
  visitor.lookFrom(AVENUE_X, 0);
  assert.equal(visitor.context.started, started);
});

test('the arcade glows at night, also for a visitor nearer to the avenue, and goes out far away', () => {
  const { lookFrom } = squaresVisit();
  assert.equal(lookFrom(0, 0).power, 0);
  assert.ok(lookFrom(0, 1).power > lookFrom(0, 0.5).power);
  assert.ok(lookFrom(AVENUE_X * 0.8, 1).power > 0);
  assert.deepEqual(lookFrom(1000, 1), { reach: 0, power: 0 });
});

function carvedAlone(carver, data) {
  const kit = new Kit(1);
  kit.box(0.1, 0.1, 0.1, 'granite', 0, -90, -90);
  carver(kit, data);
  return kit.build().attributes.position;
}

test('every close detail of both places is drawn by its own carver', async () => {
  for (const fit of [avenue, praca]) {
    const { carvers } = await PLACES[fit.id]();
    const asked = fit.geometry.userData.carvings;
    assert.ok(asked.length > 3, fit.id);
    for (const kind of new Set(asked.map((one) => one.kind))) {
      assert.equal(typeof carvers[kind], 'function', `${fit.id}: ${kind}`);
      const { array, count } = carvedAlone(carvers[kind], asked.find((one) => one.kind === kind).data);
      assert.ok(count > 40, `${fit.id}: ${kind} has ${count} vertices`);
      assert.ok(array.every(Number.isFinite), `${fit.id}: ${kind}`);
    }
  }
});

function radio() {
  const node = () => ({ gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime(value) { context.loudness = value; } }, frequency: {}, connect(next) { this.next = next; return next; }, disconnect() {}, start() { context.voices.push(this); context.started++; }, stop() {} });
  const context = { currentTime: 0, state: 'running', started: 0, voices: [], createGain: node, createOscillator: node, createBiquadFilter: node };
  return { context, out: node(), muted: false };
}

test('every note of the waltz reaches the sound output of the walk', () => {
  const outlet = radio();
  createBandstandWaltz(() => outlet).update(true, 0);
  const lastOf = (node) => (node.next ? lastOf(node.next) : node);
  assert.ok(outlet.context.voices.length > 0);
  for (const voice of outlet.context.voices) assert.equal(lastOf(voice), outlet.out);
});

test('the waltz stops when the visitor mutes the sound', () => {
  const outlet = radio();
  const waltz = createBandstandWaltz(() => outlet);
  waltz.update(true, 0);
  assert.ok(waltz.playing);
  outlet.muted = true;
  waltz.update(true, 0);
  assert.ok(!waltz.playing);
  assert.equal(outlet.context.loudness, 0);
});

test('every bar of the waltz has three beats', () => {
  assert.equal(WALTZ.length, 16);
  for (const [i, [, ...tune]] of WALTZ.entries()) assert.equal(tune.reduce((sum, [, beats]) => sum + beats, 0), 3, `bar ${i + 1}`);
});

test('the waltz starts on the stage, plays on beside it and stops far away', () => {
  const outlet = radio();
  const waltz = createBandstandWaltz(() => outlet);
  waltz.update(false, 5);
  assert.ok(!waltz.playing);
  waltz.update(true, 0);
  assert.ok(waltz.playing && outlet.context.started > 0);
  waltz.update(false, 5);
  const beside = outlet.context.loudness;
  waltz.update(false, 30);
  assert.ok(waltz.playing && outlet.context.loudness < beside);
  waltz.update(false, 60);
  assert.ok(!waltz.playing);
  assert.equal(outlet.context.loudness, 0);
});

test('after a hidden tab the waltz goes on from its next bar, not with all the missed ones', () => {
  const outlet = radio();
  const waltz = createBandstandWaltz(() => outlet);
  waltz.update(true, 0);
  const opening = outlet.context.started;
  outlet.context.currentTime = 20;
  waltz.update(true, 0);
  const caughtUp = outlet.context.started - opening;
  assert.ok(caughtUp > 0 && caughtUp <= opening + 3, `${caughtUp} notes at once`);
});

test('the waltz ends after its two rounds and waits for a new visit to the stage', () => {
  const outlet = radio();
  const waltz = createBandstandWaltz(() => outlet);
  for (let i = 0; i < 4000 && (i === 0 || waltz.playing); i++) {
    outlet.context.currentTime += 0.05;
    waltz.update(true, 0);
  }
  assert.ok(!waltz.playing);
  assert.ok(Math.abs(outlet.context.currentTime - 2 * WALTZ.length * 3 * 0.36) < 1, `${outlet.context.currentTime} s`);
  waltz.update(true, 0);
  assert.ok(!waltz.playing);
  waltz.update(false, 6);
  waltz.update(true, 0);
  assert.ok(waltz.playing);
});

test('a muted visitor hears no waltz', () => {
  const outlet = { ...radio(), muted: true };
  const waltz = createBandstandWaltz(() => outlet);
  waltz.update(true, 0);
  assert.ok(!waltz.playing);
  assert.equal(outlet.context.started, 0);
});
