import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createProjection } from '../src/geo.js';
import { fitLandmark, setDims } from '../src/fit.js';
import { completeFit, packBuilt } from '../src/fit-codec.js';
import { liteFit, packFit } from '../src/fit-pre.js';
import { createFitPool, poolSize, workerCity } from '../src/fit-pool.js';
import { dropZeroAreaTriangles } from '../src/zero-area.js';

const load = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function city() {
  setDims(load('data/dimensions.json'));
  const landmarks = load('data/landmarks.json');
  const { origin, bbox } = load('data/roads.json');
  const { project, terrain } = createProjection(origin, bbox, landmarks, { ...load('data/terrain.json'), walkDistricts: load('cities/braga.json').walk_districts });
  return { landmarks, context: { project, rawAt: terrain.rawAt, heightAt: terrain.heightAtNoPads, footprints: load('data/footprints.json') } };
}

const plain = (value) => JSON.parse(JSON.stringify(value, (key, item) => (key === 'uuid' || key === 'groundLine' || item?.isBufferGeometry ? undefined : item)));

function sameGeometry(got, want, name) {
  assert.deepEqual(Object.keys(got.attributes), Object.keys(want.attributes), name);
  for (const [key, { array, itemSize, normalized }] of Object.entries(want.attributes)) {
    const twin = got.attributes[key];
    assert.deepEqual([twin.itemSize, twin.normalized, twin.array.constructor], [itemSize, normalized, array.constructor], `${name} ${key}`);
    assert.ok(Buffer.from(twin.array.buffer, twin.array.byteOffset, twin.array.byteLength).equals(Buffer.from(array.buffer, array.byteOffset, array.byteLength)), `${name} ${key}`);
  }
  assert.deepEqual(plain(got.userData), plain(want.userData), name);
  assert.ok(got.boundingBox.equals(want.boundingBox), name);
}

test('a landmark built in a worker is the landmark built on the page', () => {
  const warn = console.warn;
  console.warn = () => {};
  const { landmarks, context } = city();
  for (const place of landmarks) {
    const want = fitLandmark(place, context);
    const got = completeFit(liteFit(place, context, packFit(want)), structuredClone(packBuilt(want).built));
    sameGeometry(got.geometry, want.geometry, place.id);
    assert.equal(!!got.glass, !!want.glass, place.id);
    if (want.glass) {
      sameGeometry(got.glass, want.glass, `${place.id} glass`);
      assert.equal(got.geometry.userData.glass, got.glass, place.id);
    }
    assert.equal(got.pieces.length, want.pieces.length, place.id);
    got.pieces.forEach((piece, i) => sameGeometry(piece.geometry, want.pieces[i].geometry, `${place.id} ${piece.name}`));
    assert.deepEqual(got.markers, want.markers, place.id);
    assert.deepEqual(plain(got.groups), plain(want.groups), place.id);
    assert.deepEqual(plain(packFit(got)), plain(packFit(want)), place.id);
    assert.equal(got.lite, undefined, place.id);
  }
  console.warn = warn;
});

test('the worker makes the same model from the message the page sends', async () => {
  const warn = console.warn;
  console.warn = () => {};
  const { landmarks, context } = city();
  const answers = [];
  globalThis.self = { postMessage: (message) => answers.push(structuredClone(message)) };
  await import('../src/fit-worker.js');
  const setUp = workerCity({ city: load('cities/braga.json'), dims: load('data/dimensions.json'), terrain: load('data/terrain.json'), footprints: load('data/footprints.json'), landmarks });
  self.onmessage({ data: { setUp: structuredClone(setUp) } });
  for (const [index, place] of landmarks.entries()) {
    self.onmessage({ data: { index } });
    const { built, error } = answers.pop();
    assert.equal(error, undefined, place.id);
    const want = fitLandmark(place, context);
    for (const { geometry } of [want, ...want.pieces]) dropZeroAreaTriangles(geometry);
    const got = completeFit(liteFit(place, context, packFit(want)), built);
    sameGeometry(got.geometry, want.geometry, place.id);
    got.pieces.forEach((piece, i) => sameGeometry(piece.geometry, want.pieces[i].geometry, `${place.id} ${piece.name}`));
  }
  self.onmessage({ data: { index: landmarks.length } });
  assert.ok(answers.pop().error);
  delete globalThis.self;
  console.warn = warn;
});

function fakeWorkers(answer) {
  const made = [];
  const start = () => {
    const worker = {
      asked: [],
      stopped: false,
      postMessage(message) {
        if (message.setUp) return;
        worker.asked.push(message.index);
        answer?.(worker, message.index);
      },
      terminate() {
        worker.stopped = true;
      },
    };
    made.push(worker);
    return worker;
  };
  return { made, start };
}

test('the pool hands out models in the order they were asked for, once each', async () => {
  const { made, start } = fakeWorkers();
  const pool = createFitPool({ setUp: {}, size: 2, start });
  const first = pool.build(7);
  assert.equal(pool.build(7), first);
  for (const index of [3, 5]) pool.build(index);
  assert.deepEqual(made.map(({ asked }) => asked), [[7], [3]]);
  made[1].onmessage({ data: { index: 3, built: 'three' } });
  assert.deepEqual(made.map(({ asked }) => asked), [[7], [3, 5]]);
  made[0].onmessage({ data: { index: 7, built: 'seven' } });
  assert.equal(await first, 'seven');
  assert.equal(await pool.build(3), 'three');
});

test('a model that fails, or a worker that dies, is an error and never a wait without end', async () => {
  const { made, start } = fakeWorkers();
  const pool = createFitPool({ setUp: {}, size: 1, start });
  const [broken, lost, queued] = [1, 2, 3].map(pool.build);
  made[0].onmessage({ data: { index: 1, error: 'bad roof' } });
  await assert.rejects(broken, /bad roof/);
  made[0].onerror({});
  await assert.rejects(lost, /stopped/);
  await assert.rejects(queued, /no landmark worker/);
  await assert.rejects(pool.build(4), /no landmark worker/);
  assert.ok(made[0].stopped);
});

test('a browser without workers fails at once, and a closed pool stops every worker', async () => {
  const none = createFitPool({ setUp: {}, size: 2, start: () => { throw new Error('no workers here'); } });
  await assert.rejects(none.build(0), /no landmark worker/);
  const { made, start } = fakeWorkers();
  const pool = createFitPool({ setUp: {}, size: 3, start });
  pool.close();
  await tick();
  assert.deepEqual(made.map(({ stopped }) => !!stopped), [true, true, true]);
});

test('the pool leaves cores for the page and the browser', () => {
  assert.deepEqual([undefined, 1, 2, 4, 6, 8, 32].map((cores) => poolSize(cores)), [2, 1, 1, 2, 4, 4, 4]);
});
