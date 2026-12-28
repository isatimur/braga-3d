import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { Kit } from '../src/models/kit.js';
import { carveDetail, createNearestSlot, createPlaceDetails, growGrove, toWorldGeometry } from '../src/place-detail.js';
import { carvers } from '../src/models/bomjesus-carving.js';
import { farStatue, farUrn } from '../src/models/far-shapes.js';
import { grove as bomJesusGrove } from '../src/places/bom-jesus.js';
import { insideRings } from '../src/grove.js';

globalThis.requestAnimationFrame ??= (run) => setTimeout(run, 0);

const place = (id, at, ready = true) => ({ data: { id }, at, ready });

function slotOf(items, open) {
  const log = [];
  const slot = createNearestSlot({
    items,
    range: { show: 100, hide: 150 },
    metresTo: (item, eye) => Math.abs(item.at - eye),
    open: open ?? (async (item) => {
      log.push(`open ${item.data.id}`);
      return { close: () => log.push(`close ${item.data.id}`) };
    }),
  });
  return { slot, log };
}

test('a place opens when near, stays between the two distances and closes when far', async () => {
  const { slot, log } = slotOf([place('a', 0)]);
  await slot.update(120);
  assert.equal(slot.shown, null);
  await slot.update(90);
  assert.equal(slot.shown, 'a');
  await slot.update(140);
  assert.equal(slot.shown, 'a');
  await slot.update(160);
  assert.equal(slot.shown, null);
  assert.deepEqual(log, ['open a', 'close a']);
});

test('a clearly nearer place takes over, a slightly nearer one does not', async () => {
  const { slot, log } = slotOf([place('a', 0), place('b', 100)]);
  await slot.update(10);
  await slot.update(52);
  assert.equal(slot.shown, 'a');
  await slot.update(80);
  assert.equal(slot.shown, 'b');
  assert.deepEqual(log, ['open a', 'open b', 'close a']);
});

test('a place that fails to open is left out and a place without a model waits', async () => {
  let tries = 0;
  const late = place('late', 0, false);
  const { slot } = slotOf([place('broken', 0), late], async (item) => {
    if (item.data.id === 'broken') {
      tries++;
      throw new Error('no file');
    }
    return { close() {} };
  });
  const warn = console.warn;
  console.warn = () => {};
  await slot.update(0);
  await slot.update(0);
  console.warn = warn;
  assert.equal(tries, 1);
  assert.equal(slot.shown, null);
  late.ready = true;
  await slot.update(0);
  assert.equal(slot.shown, 'late');
});

test('a place that failed gets a new try after the visitor has been away', async () => {
  let tries = 0;
  const { slot } = slotOf([place('a', 0)], async () => {
    tries++;
    if (tries === 1) throw new Error('offline');
    return { close() {} };
  });
  const warn = console.warn;
  console.warn = () => {};
  for (const eye of [0, 120, 0]) await slot.update(eye);
  console.warn = warn;
  assert.equal(tries, 1);
  for (const eye of [200, 0]) await slot.update(eye);
  assert.equal(slot.shown, 'a');
});

test('a place that has gone stale is opened again before the old one closes, and a failure stops the tries', async () => {
  const log = [];
  let stale = false;
  let offline = false;
  const { slot } = slotOf([place('a', 0)], async () => {
    log.push('open');
    if (offline) throw new Error('offline');
    const bornStale = stale;
    return { close: () => log.push('close'), isStale: () => stale !== bornStale };
  });
  await slot.update(0);
  await slot.update(0);
  assert.deepEqual(log, ['open']);
  stale = true;
  await slot.update(0);
  await slot.update(0);
  assert.deepEqual(log, ['open', 'open', 'close']);
  [stale, offline] = [false, true];
  const warn = console.warn;
  console.warn = () => {};
  await slot.update(0);
  await slot.update(0);
  console.warn = warn;
  assert.deepEqual(log, ['open', 'open', 'close', 'open']);
  assert.equal(slot.shown, 'a');
});

test('a place still loading is not opened twice and closes when the visitor has left', async () => {
  const log = [];
  let loaded;
  const { slot } = slotOf([place('a', 0)], (item) => {
    log.push(`open ${item.data.id}`);
    return new Promise((resolve) => { loaded = () => resolve({ close: () => log.push('close') }); });
  });
  const opening = slot.update(0);
  slot.update(0);
  slot.update(500);
  loaded();
  await opening;
  await slot.update(500);
  assert.deepEqual(log, ['open a', 'close']);
  assert.equal(slot.shown, null);
});

test('only a statue made for carving is carved: the thicker plain one would show through', () => {
  const kit = new Kit(1);
  kit.statue(1.8, 'granite', 0, 0, 0, { pose: 'raise' });
  assert.equal(kit.build().userData.figures?.length ?? 0, 0);
});

test('carving gives the frame back between shapes', async () => {
  let pauses = 0;
  const slow = () => { const until = performance.now() + 6; while (performance.now() < until); };
  const kit = new Kit(1);
  for (let i = 0; i < 3; i++) kit.carving('slow', {});
  await carveDetail({ figures: [], carvings: kit.carvings }, { sides: 9, carvers: { slow: (k) => { slow(); k.box(1, 1, 1, 'granite'); } }, pause: async () => { pauses++; } });
  assert.equal(pauses, 3);
});

function assertCovers(carved, plain, slack) {
  carved.computeBoundingBox();
  for (const axis of ['x', 'y', 'z']) {
    assert.ok(carved.boundingBox.min[axis] <= plain.boundingBox.min[axis] + slack, `min ${axis}`);
    assert.ok(carved.boundingBox.max[axis] >= plain.boundingBox.max[axis] - slack, `max ${axis}`);
  }
}

test('the carved urn and statue stand where the far ones stand and hide them', async () => {
  for (const draw of [
    (kit) => farUrn(kit, { r: 1.5, h: 1.5 }, 'granite', 1, 3, 0),
    (kit) => farStatue(kit, 2, 'granite', 1, 3, 0, { pose: 'hold' }),
  ]) {
    const kit = new Kit(1);
    kit.push({ x: 5, z: 2, ry: 1 });
    draw(kit);
    kit.pop();
    const plain = kit.build();
    assertCovers(await carveDetail(plain.userData, { sides: 18, carvers }), plain, 0.06);
  }
});

test('every carving of the Bom Jesus model has a carver', async () => {
  const kinds = new Set();
  const models = new URL('../src/models/', import.meta.url);
  const files = (await readdir(models)).filter((file) => /^(bomjesus.*|far-shapes)\.js$/.test(file));
  for (const file of files) {
    const source = await readFile(new URL(file, models), 'utf8');
    for (const [, kind] of source.matchAll(/(?:\.carving\(|carved\(k, )'(\w+)'/g)) kinds.add(kind);
  }
  assert.ok(kinds.size >= 15,[...kinds].join());
  for (const kind of kinds) assert.equal(typeof carvers[kind], 'function', kind);
});

test('local metres turn into world units along the frame axes', () => {
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([4, 8, 0, 0, 0, 4, 0, 0, 0], 3));
  toWorldGeometry(geometry, { ex: { x: 0, z: 1 }, ez: { x: -1, z: 0 } });
  assert.deepEqual([...geometry.attributes.position.array].map((v) => v + 0), [0, 2, 1, -1, 0, 0, 0, 0, 0]);
});

const WOOD = [{ x: -60, z: 0 }, { x: 60, z: 0 }, { x: 60, z: 110 }, { x: -60, z: 110 }];
const PIVOT = { x: 3, z: 5 };
const HOUSE = [{ x: 30, z: 60 }, { x: 42, z: 60 }, { x: 42, z: 72 }, { x: 30, z: 72 }];
const inModel = (x, z) => x > -40 && z > 60 && x + 40 + (z - 60) < 15;

function hillside() {
  const corners = [-40, 0, 60, -25, 0, 60, -40, 0, 75].map((v, i) => v - [PIVOT.x, 0, PIVOT.z][i % 3]);
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  return {
    data: { id: 'bom-jesus' },
    index: 7,
    ready: true,
    meshes: [new THREE.Object3D()],
    movers: [],
    fit: {
      frame: { toWorldM: (x, z) => [x, z], ex: { x: 1, z: 0 }, ez: { x: 0, z: 1 } },
      pivot: PIVOT,
      geometry,
      box: new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 4, 1)),
    },
  };
}

const ground = {
  buildings: [HOUSE],
  roads: [{ kind: 'secondary', pts: [[-60, 80], [60, 80]] }],
  project: (x, z) => ({ x, z }),
  heightAt: () => 0,
};

const bomJesusTrees = (cap) => growGrove({ item: hillside(), grove: bomJesusGrove, woods: [[WOOD]], ...ground, cap });

test('the gardens and the wood share one limit and the gardens keep their trees', () => {
  const [all, few] = [bomJesusTrees(1200), bomJesusTrees(200)];
  assert.equal(few.length / 9, 200);
  const spots = new Set();
  for (let i = 0; i < few.length; i += 9) spots.add(`${few[i]},${few[i + 2]}`);
  const gardens = bomJesusGrove.gardens.map((ring) => ring.map(([x, z]) => ({ x: x / 4, z: z / 4 })));
  for (let i = 0; i < all.length; i += 9) {
    if (gardens.some((ring) => insideRings(all[i], all[i + 2], [ring]))) assert.ok(spots.has(`${all[i]},${all[i + 2]}`));
  }
});

for (const lite of [false, true]) {
  test(`a visit adds the trees and the carving and leaving takes them away${lite ? ' (light mode)' : ''}`, async () => {
    const item = hillside();
    const kit = new Kit(1);
    farStatue(kit, 2, 'granite', 0, 0, 0, { pose: 'hold' });
    farUrn(kit, { r: 1.5, h: 1.5 }, 'granite', 1, 3, 0);
    item.fit.geometry.userData = kit.build().userData;
    const planted = [];
    const debug = {};
    const nature = { woods: [[WOOD]], placeCap: 300, setPlaceTrees: (lists) => planted.push(lists.reduce((sum, trees) => sum + trees.length / 9, 0)) };
    const places = createPlaceDetails({ items: [item], material: new THREE.MeshBasicMaterial(), nature, ...ground, lite, debug });
    const goTo = async (x, done) => {
      for (let i = 0; i < 200 && !done(); i++) {
        places.update(new THREE.Vector3(x, 0, 0));
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      assert.ok(done());
    };
    const [holder] = item.meshes;
    const here = () => holder.children.length === 1 && debug.places.woods === 'bom-jesus';
    const gone = () => holder.children.length === 0 && debug.places.woods === null;
    await goTo(0, here);
    const [mesh] = holder.children;
    assert.ok(mesh.geometry.attributes.aLid.array.every((id) => id === 7));
    assert.ok(lite ? debug.places.tris < 900 : debug.places.tris > 900, `${debug.places.tris} triangles`);
    let freed = false;
    mesh.geometry.addEventListener('dispose', () => { freed = true; });
    await goTo(1000, gone);
    assert.ok(freed);
    await goTo(0, here);
    assert.deepEqual(planted, [300, 0, 300]);
  });
}

test('the Bom Jesus grove keeps off the model, a house, the road and the open view', () => {
  const wood = WOOD;
  const trees = bomJesusTrees(1200);
  assert.ok(trees.length / 9 > 300, `${trees.length / 9} trees`);
  const gardens = bomJesusGrove.gardens.map((ring) => ring.map(([x, z]) => ({ x: x / 4, z: z / 4 })));
  const inGarden = (x, z) => gardens.some((ring) => insideRings(x, z, [ring]));
  const spots = new Set();
  for (let i = 0; i < trees.length; i += 9) {
    const [x, z] = [trees[i], trees[i + 2]];
    spots.add(`${x},${z}`);
    assert.ok(insideRings(x, z, [wood]) || inGarden(x, z));
    assert.ok(!inModel(x, z), 'in the model');
    assert.ok(!insideRings(x, z, [HOUSE]), 'in the house');
    assert.ok(Math.abs(z - 80) > 1.25, 'on the road');
    assert.ok(!(Math.abs(x) < 2 && z > 40 && z < 57), 'in the view up the stair');
  }
  assert.equal(spots.size, trees.length / 9, 'one tree per spot');
  assert.ok(inGarden(trees[0], trees[2]), 'the garden trees come first');
});
