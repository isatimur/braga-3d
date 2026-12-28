import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { S, createProjection } from '../src/geo.js';
import { fitLandmark, setDims } from '../src/fit.js';
import { loadCityModels } from '../src/models.js';
import { inside } from '../src/models/geom.js';
import { ARCADE, BEDS, BENCHES, FOUNTAIN, LEVELLED, LOWER, STEPS, TOPIARY, UPPER, WALL_Z, WAVE_COUNT, gardenLevel, patchesOf, plantsOf } from '../src/models/garden-plan.js';
import { seasonNow } from '../src/models/garden-carving.js';
import { PACO_FACES, holesOf } from '../src/models/paco.js';
import { courseStones } from '../src/models/stonework.js';
import { Kit, mulberry32 } from '../src/models/kit.js';
import { SIGNS, marksOf } from '../src/models/torre-marks.js';
import { BODY, CROWN, FACES, STAIR, VARA, holeOf, stonesOf } from '../src/models/torre-plan.js';
import { bloomScale, createBloom } from '../src/place-bloom.js';
import { markLights } from '../src/place-moments.js';
import { carveDetail, createPlaceDetails } from '../src/place-detail.js';
import { carvers as gardenCarvers } from '../src/places/santa-barbara.js';
import { carvers as towerCarvers } from '../src/places/torre-menagem.js';
import { WEATHER_UNIFORMS } from '../src/scene.js';
import { solidsOfFit } from '../src/wall-cuts.js';
import { createCollider } from '../src/walk-collide.js';

const load = (file) => JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url), 'utf8'));
setDims(load('dimensions.json'));
await loadCityModels('braga');
const landmarks = load('landmarks.json');
const roads = load('roads.json');
const projection = createProjection(roads.origin, roads.bbox, landmarks, load('terrain.json'));
const footprints = load('footprints.json');
const fitOf = (id) => fitLandmark(landmarks.find((landmark) => landmark.id === id), { project: projection.project, rawAt: projection.terrain.rawAt, footprints });
const garden = fitOf('santa-barbara');
const tower = fitOf('torre-menagem');

function floorsAt(geometry, x, z) {
  const { array } = geometry.attributes.position;
  const heights = [];
  for (let i = 0; i < array.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = array.subarray(i, i + 9);
    const area = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(area) < 1e-9) continue;
    const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / area;
    const v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / area;
    if (u >= 0 && v >= 0 && u + v <= 1) heights.push(u * ay + v * by + (1 - u - v) * cy);
  }
  return heights;
}

const localOf = (fit) => {
  const geometry = fit.geometry.clone();
  const { ex, ez } = fit.frame;
  const toLocal = new THREE.Matrix4().set(ex.x * S, 0, ez.x * S, 0, 0, S, 0, 0, ex.z * S, 0, ez.z * S, 0, 0, 0, 0, 1).invert();
  return geometry.applyMatrix4(toLocal);
};

const colliderOf = (fit) => createCollider(solidsOfFit({ rule: fit.rule, frame: { toWorldM: (x, z) => [x, z] } }, 1), 4);

const KEEP_CENTRE = [0, 1].map((axis) => {
  const values = tower.footprint.outline.map((point) => point[axis]);
  return (Math.min(...values) + Math.max(...values)) / 2;
});

function onFace(name, u, out) {
  const { turn } = FACES[name];
  const depth = BODY.half + out;
  return [u * Math.cos(turn) + depth * Math.sin(turn), depth * Math.cos(turn) - u * Math.sin(turn)];
}

function stairRoute() {
  const lane = BODY.half + STAIR.out * 0.4;
  const route = [];
  for (let z = STAIR.foot; z < lane; z += 0.1) route.push([-lane, z]);
  for (let x = -lane; x < -1.1; x += 0.1) route.push([x, lane]);
  return route;
}

function eyeOn(geometries) {
  const meshes = geometries.map((geometry) => new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()));
  return (from, towards) => new THREE.Raycaster(new THREE.Vector3(...from), new THREE.Vector3(...towards)).intersectObjects(meshes)[0]?.point;
}

test('every flower bed lies in the garden, clear of the fountain and of the other beds', () => {
  const { outline } = garden.footprint;
  for (const bed of BEDS) {
    const ring = bed.points ?? Array.from({ length: 16 }, (_, i) => [bed.at[0] + Math.cos((i / 8) * Math.PI) * bed.r, bed.at[1] + Math.sin((i / 8) * Math.PI) * bed.r]);
    for (const [x, z] of ring) {
      if (bed.y === UPPER) assert.ok(inside(outline, x, z), `bed ${bed.index} at ${x},${z}`);
      assert.ok(Math.hypot(x - FOUNTAIN[0], z - FOUNTAIN[1]) > 4.5, `bed ${bed.index} touches the fountain steps`);
      for (const other of BEDS) if (other !== bed && other.points) assert.ok(!inside(other.points, x, z), `beds ${bed.index} and ${other.index}`);
    }
  }
});

test('every plant grows inside its own bed and every colour band has plants', () => {
  for (const bed of BEDS) {
    const plants = plantsOf(bed, 0.44);
    for (const { x, z } of plants) assert.ok(bed.at ? Math.hypot(x - bed.at[0], z - bed.at[1]) < bed.r : inside(bed.points, x, z));
    assert.equal(new Set(plants.map(({ band }) => band)).size, patchesOf(bed).length, `bed ${bed.index}`);
  }
});

test('benches and clipped trees leave the paths around the fountain open', () => {
  for (const { at } of [...BENCHES, ...TOPIARY]) assert.ok(Math.hypot(at[0] - FOUNTAIN[0], at[1] - FOUNTAIN[1]) > 4.8);
});

test('the ground stays under the drawn garden on both levels', () => {
  for (let x = LEVELLED.x0; x <= LEVELLED.x1; x += 2) {
    for (let z = LEVELLED.z0; z <= LEVELLED.z1; z += 2) assert.ok(gardenLevel(x, z) <= (z > WALL_Z ? UPPER : LOWER) - 0.55);
  }
});

test('the garden floor has no hole and the steps join its two levels', () => {
  const model = localOf(garden);
  const top = (x, z) => Math.max(...floorsAt(model, x, z));
  for (const [x, z] of [[-0.6, 12], [8, -2], [-9, -2], [19.4, 0], [-19, -10]]) assert.ok(Math.abs(top(x, z) - UPPER) < 0.05, `${x},${z}: ${top(x, z)}`);
  const middle = (STEPS.x0 + STEPS.x1) / 2;
  let last = top(middle, WALL_Z - STEPS.run - 0.4);
  assert.ok(Math.abs(last - LOWER) < 0.05);
  for (let z = WALL_Z - STEPS.run - 0.3; z < WALL_Z + 0.5; z += 0.1) {
    const here = top(middle, z);
    assert.ok(here - last < 0.35 && here > last - 0.02, `step at ${z.toFixed(1)}: ${last} to ${here}`);
    last = here;
  }
  assert.ok(Math.abs(last - UPPER) < 0.05);
});

test('four arches stand on the five mapped piers and a visitor passes between them', () => {
  const piers = garden.footprint.part('ruins').pts;
  assert.equal(piers.length, 5);
  const model = localOf(garden);
  piers.slice(1).forEach(([x, z], i) => {
    const heights = floorsAt(model, (x + piers[i][0]) / 2, (z + piers[i][1]) / 2);
    const vault = heights.filter((y) => y > LOWER + 1);
    assert.ok(vault.length && Math.abs(Math.min(...vault) - (LOWER + ARCADE.crown)) < 0.12, `arch ${i}: ${vault}`);
  });
});

test('the retaining wall and the piers stop a visitor and the steps let them through', () => {
  const collider = colliderOf(garden);
  for (const [x, z] of garden.footprint.part('ruins').pts) assert.ok(collider.move(x, z - 1.5, 0, 3, 0.3).hit, `pier at ${x},${z}`);
  const across = (x) => !collider.move(x, WALL_Z - 1.4, 0, 2.2, 0.3).hit;
  assert.ok(!across(0));
  assert.ok(!across(-15));
  assert.ok(across((STEPS.x0 + STEPS.x1) / 2));
  assert.ok(!across(22.3));
});

test('a visitor walks round the clipped trees and not over them', () => {
  const collider = colliderOf(garden);
  for (const { at: [x, z] } of TOPIARY) assert.ok(collider.move(x, z - 1.5, 0, 3, 0.3).hit, `tree at ${x},${z}`);
});

test('the strongest season chooses the flowers', () => {
  assert.equal(seasonNow({ x: 1, y: 0, z: 0, w: 0 }), 'spring');
  assert.equal(seasonNow({ x: 0, y: 0.4, z: 0.6, w: 0 }), 'autumn');
  assert.equal(seasonNow({ x: 0, y: 0, z: 0, w: 1 }), 'winter');
});

test('the flowers wait for the visitor and open outwards from the fountain', () => {
  const meshes = [0, 2].map((wave) => Object.assign(new THREE.Object3D(), { userData: { wave, base: 1.5 } }));
  const bloom = createBloom({ meshes, reducedMotion: false });
  bloom.update(80, 1, true);
  assert.ok(meshes.every(({ scale }) => scale.y < 0.2));
  for (let i = 0; i < 9; i++) {
    bloom.update(10, 0.1, true);
    for (const { scale, position } of meshes) assert.ok(Math.abs(position.y + 1.5 * S * scale.y - 1.5 * S) < 1e-9, 'the soil line moves');
  }
  assert.ok(meshes[0].scale.y > 0.7 && meshes[1].scale.y < 0.2);
  for (let i = 0; i < 40; i++) bloom.update(90, 0.1, true);
  assert.ok(bloom.settled);
  for (const { scale, position } of meshes) {
    assert.ok(Math.abs(scale.y - 1) < 1e-9);
    assert.ok(Math.abs(position.y) < 1e-9);
  }
  for (let t = 0; t < 6; t += 0.05) assert.ok(bloomScale(t, 1) > 0);
});

const oneFlower = (options = {}) => {
  const mesh = Object.assign(new THREE.Object3D(), { userData: { wave: 0, base: 1.5 } });
  const bloom = createBloom({ meshes: [mesh], reducedMotion: false, ...options });
  const pass = (metres, walking) => {
    for (let i = 0; i < 40; i++) bloom.update(metres, 0.1, walking);
    return mesh.scale.y;
  };
  return { mesh, bloom, pass };
};

test('on the map the flowers open at once; a walk closes them until the visitor comes near', () => {
  const { mesh, bloom, pass } = oneFlower();
  assert.equal(pass(110, false), 1);
  assert.ok(pass(60, true) < 0.2);
  assert.equal(pass(25, true), 1);
  assert.equal(pass(60, true), 1);
  assert.equal(pass(60, false), 1);
  bloom.update(10, 0.01, true);
  assert.equal(mesh.scale.y, 1, 'a walk that starts at the fountain keeps the flowers open');
});

test('flowers that were open grow again from any distance, but a new walk closes them', () => {
  const { pass } = oneFlower({ awake: true });
  assert.equal(pass(60, true), 1);
  assert.equal(pass(60, false), 1);
  assert.ok(pass(60, true) < 0.2);
});

test('with reduced motion the flowers stand open from the start and stay open', () => {
  const { mesh, bloom, pass } = oneFlower({ reducedMotion: true });
  assert.ok(bloom.settled);
  assert.equal(mesh.scale.y, 1);
  pass(60, false);
  assert.equal(pass(60, true), 1);
});

test('each wave of flowers has one base height, so it grows out of its own soil', () => {
  for (let wave = 0; wave < WAVE_COUNT; wave++) assert.equal(new Set(BEDS.filter((bed) => bed.wave === wave).map(({ y }) => y)).size, 1, `wave ${wave}`);
});

for (const [id, fit, carvers] of [['santa-barbara', garden, gardenCarvers], ['torre-menagem', tower, towerCarvers]]) {
  test(`every near detail of ${id} is carved, finite and close to the model`, async () => {
    const { figures, carvings } = fit.geometry.userData;
    const carved = await carveDetail({ figures, carvings }, { sides: 9, carvers, pause: async () => {} });
    const far = new THREE.Box3().setFromBufferAttribute(localOf(fit).attributes.position).expandByScalar(0.6);
    for (const geometry of [carved, ...carved.userData.pieces.map((piece) => piece.geometry)]) {
      assert.ok(geometry.attributes.position.array.every(Number.isFinite));
      assert.ok(far.containsBox(new THREE.Box3().setFromBufferAttribute(geometry.attributes.position)));
    }
  });
}

function visit(id, fit, { lite = false, reducedMotion = false } = {}) {
  const holder = new THREE.Object3D();
  holder.position.copy(fit.pivot);
  const item = { data: { id }, index: 4, ready: true, movers: [], fit, meshes: [holder] };
  const debug = {};
  const nature = { woods: [], placeCap: 0, setPlaceTrees() {} };
  const places = createPlaceDetails({ items: [item], material: new THREE.MeshBasicMaterial(), nature, heightAt: () => 0, project: () => ({ x: 0, z: 0 }), buildings: [], roads: [], lite, reducedMotion, debug });
  globalThis.requestAnimationFrame ??= (run) => setTimeout(run, 0);
  const until = async (eye, done) => {
    for (let i = 0; i < 2000 && !done(); i++) {
      places.update(eye, 0.1, true);
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
    assert.ok(done());
  };
  const eyeAt = (x, z) => {
    const { ex, ez } = fit.frame;
    return new THREE.Vector3((x * ex.x + z * ez.x) * S, 3 * S, (x * ex.z + z * ez.z) * S).add(fit.pivot);
  };
  return { holder, debug, until, eyeAt, centre: eyeAt(...FOUNTAIN) };
}

test('the flowers wait for a walker at the edge of the garden, also through a change of season', async () => {
  const season = WEATHER_UNIFORMS.seasonW.value;
  const before = { ...season };
  try {
    const { holder, until, eyeAt } = visit('santa-barbara', garden);
    const loaded = () => holder.children.length === WAVE_COUNT + 1;
    const scales = () => holder.children.slice(1).map(({ scale }) => scale.y);
    let steps = 0;
    await until(eyeAt(FOUNTAIN[0], FOUNTAIN[1] + 45), () => loaded() && steps++ > 60);
    assert.ok(scales().every((scale) => scale < 0.2));
    const [old] = holder.children;
    Object.assign(season, { x: 0, y: 0, z: 0, w: 1 });
    steps = 0;
    await until(eyeAt(FOUNTAIN[0], FOUNTAIN[1] + 45), () => !holder.children.includes(old) && steps++ > 60);
    assert.ok(scales().every((scale) => scale < 0.2));
    await until(eyeAt(FOUNTAIN[0], FOUNTAIN[1] + 24), () => scales().every((scale) => scale === 1));
  } finally {
    Object.assign(season, before);
  }
});

test('the flowers follow a change of season while the visitor stays', async () => {
  const season = WEATHER_UNIFORMS.seasonW.value;
  const before = { ...season };
  try {
    Object.assign(season, { x: 1, y: 0, z: 0, w: 0 });
    const { holder, debug, until, centre } = visit('santa-barbara', garden);
    const redOf = () => {
      const { array } = holder.children.find(({ name }) => name === 'flowers-santa-barbara').geometry.attributes.color;
      return array.reduce((sum, value, i) => (i % 3 ? sum : sum + value), 0) / array.length;
    };
    await until(centre, () => holder.children.length === WAVE_COUNT + 1);
    const inSpring = redOf();
    const [old] = holder.children;
    Object.assign(season, { x: 0, w: 1 });
    await until(centre, () => !holder.children.includes(old));
    assert.equal(holder.children.length, WAVE_COUNT + 1);
    assert.ok(Math.abs(redOf() - inSpring) > 0.005);
    assert.equal(debug.places.carving, 'santa-barbara');
    const open = () => holder.children.length === WAVE_COUNT + 1 && holder.children.every(({ scale }) => scale.y === 1);
    await until(centre, open);
    const [winter] = holder.children;
    Object.assign(season, { w: 0, z: 1 });
    await until(garden.box.max.clone().add(new THREE.Vector3(60 * S, 0, 0)), () => !holder.children.includes(winter) && open());
  } finally {
    Object.assign(season, before);
  }
});

for (const [id, fit] of [['santa-barbara', garden], ['torre-menagem', tower]]) {
  test(`a phone draws the things that ${id} asks the visitor to find`, async () => {
    const { holder, debug, until, centre } = visit(id, fit, { lite: true });
    await until(centre, () => holder.children.length === 1);
    assert.ok(debug.places.tris > 500 && debug.places.tris < 12000, `${debug.places.tris} triangles`);
  });
}

test('with reduced motion the garden arrives in full flower', async () => {
  const { holder, until, centre } = visit('santa-barbara', garden, { reducedMotion: true });
  await until(centre, () => holder.children.length === WAVE_COUNT + 1);
  assert.ok(holder.children.every(({ scale }) => scale.y === 1));
});

test('a visit to the garden adds the flower waves and leaving frees them all', async () => {
  const { holder, until, centre } = visit('santa-barbara', garden);
  await until(centre, () => holder.children.length === WAVE_COUNT + 1);
  const flowers = holder.children.filter(({ name }) => name === 'flowers-santa-barbara');
  assert.equal(flowers.length, WAVE_COUNT);
  await until(centre, () => flowers.every(({ scale }) => scale.y === 1));
  let freed = 0;
  for (const { geometry } of holder.children) geometry.addEventListener('dispose', () => { freed++; });
  await until(centre.clone().add(new THREE.Vector3(400, 0, 0)), () => holder.children.length === 0);
  assert.equal(freed, WAVE_COUNT + 1);
});

test('no stone of the palace or of the keep covers a window or a door', () => {
  const clear = (stones, holes) => {
    for (const { u, y, w, h } of stones) {
      for (const hole of holes) assert.ok(u + w / 2 <= hole.u - hole.half + 1e-6 || u - w / 2 >= hole.u + hole.half - 1e-6 || y + h <= hole.y0 + 1e-6 || y >= hole.y1 - 1e-6);
    }
  };
  for (const [name, { openings }] of Object.entries(FACES)) clear(stonesOf(name), openings.map(holeOf));
  for (const face of PACO_FACES) clear(courseStones({ from: -face.half, to: face.half, y0: 0, y1: face.top, courses: 20, holes: holesOf(face), rnd: mulberry32(1) }), holesOf(face));
});

test('the keep carries the 533 surveyed marks, each on its own stone', () => {
  const counts = Object.fromEntries(Object.keys(FACES).map((name) => [name, marksOf(name).length]));
  assert.deepEqual(counts, { south: 163, east: 104, north: 95, west: 171 });
  for (const name of Object.keys(FACES)) assert.equal(new Set(marksOf(name).map(({ u, y }) => `${u.toFixed(3)},${y.toFixed(3)}`)).size, counts[name]);
});

test('the stair of the keep climbs to the door without a gap', () => {
  const model = localOf(tower);
  const [cx, cz] = KEEP_CENTRE;
  const route = stairRoute();
  let last = 0;
  for (const [x, z] of route) {
    const floors = floorsAt(model, cx + x, cz + z).filter((y) => y < last + 0.6);
    const here = Math.max(...floors);
    assert.ok(here > last - 0.05, `gap at ${x.toFixed(1)},${z.toFixed(1)}: ${last} to ${here}`);
    last = here;
  }
  assert.ok(Math.abs(last - STAIR.door) < 0.25, `the stair ends at ${last}`);
  const door = FACES.east.openings.find(({ kind }) => kind === 'door');
  const [x, z] = onFace('east', door.u, STAIR.out / 2);
  assert.ok(Math.hypot(x - route.at(-1)[0], z - route.at(-1)[1]) < 1, `the door is at ${x},${z}`);
});

test('the keep stops a visitor and leaves the foot of its stair open', () => {
  const [cx, cz] = KEEP_CENTRE;
  const collider = colliderOf(tower);
  for (const name of Object.keys(FACES)) {
    const [x, z] = onFace(name, 0, 2.5);
    assert.ok(collider.move(cx + x, cz + z, -Math.sign(Math.round(x)) * 4, -Math.sign(Math.round(z)) * 4, 0.3).hit, name);
  }
  const route = stairRoute();
  const [fromX, fromZ] = [route[0][0], route[0][1] - 1.5];
  assert.ok(!collider.move(cx + fromX, cz + fromZ, 0, 4, 0.3).hit);
});

test('the garden and the keep are open to a visitor on foot', () => {
  const city = JSON.parse(readFileSync(new URL('../cities/braga.json', import.meta.url), 'utf8'));
  for (const id of ['santa-barbara', 'torre-menagem']) assert.ok(city.walk_open_landmarks.includes(id), id);
});

test('from far away the garden shows its fountains, its flowers and the battlements of both buildings', () => {
  const model = localOf(garden);
  const { markers } = garden.geometry.userData;
  assert.equal(markers.length, 2);
  for (const [x, z] of markers.map(({ pos }) => (Array.isArray(pos) ? [pos[0], pos[2]] : [pos.x, pos.z]))) assert.ok(Math.max(...floorsAt(model, x, z)) > 3, `fountain at ${x},${z}`);
  const seen = eyeOn([model]);
  for (const bed of BEDS.filter(({ points }) => points)) {
    const middles = patchesOf(bed).flatMap(({ quads }) => quads.map(([a, , c]) => [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]));
    assert.ok(middles.some(([x, z]) => Math.abs(seen([x, 9, z], [0, -1, 0])?.y - bed.y - 0.2) < 0.01), `bed ${bed.index}`);
  }
  for (const { index, edge, top } of PACO_FACES) {
    const along = Array.from({ length: 101 }, (_, i) => ((i + 0.5) / 101 - 0.5) * edge.len);
    const teeth = along.filter((u) => floorsAt(model, edge.mx + edge.ex * u - edge.nx * 0.28, edge.mz + edge.ez * u - edge.nz * 0.28).some((y) => y > top + 0.8 && y < top + 1.8));
    assert.ok(teeth.length > 20 && teeth.length < 80, `palace face ${index}: ${teeth.length} of 101`);
  }
  const keep = localOf(tower);
  const [cx, cz] = KEEP_CENTRE;
  for (const [name, { merlons }] of Object.entries(FACES)) {
    for (const u of merlons) {
      const [x, z] = onFace(name, u, -0.2);
      assert.ok(Math.max(...floorsAt(keep, cx + x, cz + z)) > CROWN.top + 0.5, `merlon ${name} ${u}`);
    }
  }
});

function carvedAlone(carver, data) {
  const kit = new Kit(1);
  const outOfSight = -90;
  kit.box(0.1, 0.1, 0.1, 'granite', 0, outOfSight, outOfSight);
  carver(kit, data);
  const built = kit.build();
  return [built, ...(built.userData.pieces ?? []).map(({ geometry }) => geometry)];
}

test('the marks and the measure lie on the stones of the keep, turned to the visitor', () => {
  for (const name of Object.keys(FACES)) {
    const stones = carvedAlone(towerCarvers.courses, { name, from: 0, to: 30 });
    const ofStones = eyeOn(stones);
    const seen = eyeOn([...stones, ...carvedAlone(towerCarvers.masonMarks, { name })]);
    for (const { sign, size, turn, u, y } of marksOf(name).slice(0, 25)) {
      const [[ax, ay], [bx, by]] = SIGNS[sign][0];
      const [a, b] = [((ax + bx) / 2) * size, ((ay + by) / 2) * size];
      const at = [u + a * Math.cos(turn) - b * Math.sin(turn), y + a * Math.sin(turn) + b * Math.cos(turn), 3];
      const stone = ofStones(at, [0, 0, -1]).z;
      assert.ok(stone > 0.05, `stone at ${stone}`);
      assert.ok(seen(at, [0, 0, -1]).z > stone, `${name}: mark under its stone`);
    }
  }
  assert.ok(Math.abs(VARA.y - 5) < 0.3);
  assert.ok(eyeOn(carvedAlone(towerCarvers.vara, { length: VARA.length }))([0, 0, 3], [0, 0, -1]).z > 0.088);
});

test('the near stones of the palace cover its walls and leave the windows free', () => {
  for (const face of PACO_FACES) {
    const seen = eyeOn([...carvedAlone(gardenCarvers.pacoStones, { face: face.index }), ...carvedAlone(gardenCarvers.cushionStones, { face: face.index })]);
    for (const { u, y, h } of face.openings) assert.equal(seen([u, y + h / 2, 3], [0, 0, -1]), undefined, `face ${face.index}, opening at ${u}`);
    const spots = Array.from({ length: 60 }, (_, i) => [(((i * 0.618) % 1) - 0.5) * (face.half * 2 - 1.6), 0.6 + (i / 60) * (face.top - 2)]);
    const covered = spots.filter(([u, y]) => seen([u, y, 3], [0, 0, -1])?.z > 0.02);
    assert.ok(covered.length > 36, `face ${face.index}: ${covered.length} of 60`);
  }
});

test('before the flowers open, green of the season already covers the beds', () => {
  for (let wave = 0; wave < WAVE_COUNT; wave++) {
    const seen = eyeOn(carvedAlone(gardenCarvers.flowers, { wave }).slice(0, 1));
    for (const bed of BEDS.filter((one) => one.wave === wave && one.points)) {
      for (const { quads } of patchesOf(bed)) {
        for (const [a, , c] of quads) assert.ok(seen([(a[0] + c[0]) / 2, 9, (a[1] + c[1]) / 2], [0, -1, 0])?.y > bed.y + 0.2, `bed ${bed.index}`);
      }
    }
  }
});

test('the light over the marks stays outside the walls and stands still with reduced motion', () => {
  for (let seconds = 0; seconds < 40; seconds += 1.7) {
    markLights(seconds, false).forEach(({ at: [x, , z] }, i) => {
      const { turn } = FACES[['south', 'west'][i]];
      assert.ok(x * Math.sin(turn) + z * Math.cos(turn) > BODY.half + 0.5, `lamp ${i} at ${x},${z}`);
    });
  }
  assert.deepEqual(markLights(3, true), markLights(11, true));
});
