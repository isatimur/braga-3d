import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { S, createProjection } from '../src/geo.js';
import { fitLandmark, setDims } from '../src/fit.js';
import { loadCityModels } from '../src/models.js';
import { carveDetail, toWorldGeometry } from '../src/place-detail.js';
import { carvers } from '../src/places/se-braga.js';
import { AXIS, WEST } from '../src/models/se-parts.js';

const load = (file) => JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url), 'utf8'));
const pause = async () => {};

async function cathedral() {
  setDims(load('dimensions.json'));
  await loadCityModels('braga');
  const landmarks = load('landmarks.json');
  const roads = load('roads.json');
  const { project, terrain } = createProjection(roads.origin, roads.bbox, landmarks, load('terrain.json'));
  return fitLandmark(landmarks.find(({ id }) => id === 'se-braga'), { project, rawAt: terrain.rawAt, footprints: load('footprints.json') });
}
const { geometry, frame } = await cathedral();
const { figures, carvings } = geometry.userData;

test('every carving the cathedral records has a carver, and no carver is left without work', () => {
  assert.deepEqual([...new Set(carvings.map(({ kind }) => kind))].sort(), Object.keys(carvers).sort());
});

test('the close detail is whole and stays inside the outline of the far model', async () => {
  const carved = await carveDetail({ figures, carvings }, { sides: 18, carvers, pause });
  const values = carved.attributes.position.array;
  assert.ok(values.every(Number.isFinite));
  assert.ok(values.length / 9 < 160000, `${values.length / 9} triangles`);
  toWorldGeometry(carved, frame).computeBoundingBox();
  geometry.computeBoundingBox();
  for (const axis of ['x', 'y', 'z']) {
    assert.ok(carved.boundingBox.min[axis] >= geometry.boundingBox.min[axis] - S, `min ${axis}`);
    assert.ok(carved.boundingBox.max[axis] <= geometry.boundingBox.max[axis] + S, `max ${axis}`);
  }
});

test('the clock is on the north tower and the sundial on the south one, both on the front', () => {
  const placesOf = (wanted) => carvings.filter(({ kind }) => kind === wanted).map(({ matrix }) => ({ x: matrix.elements[12], z: matrix.elements[14] }));
  const [clocks, sundials] = [placesOf('stoneDial'), placesOf('sundial')];
  assert.deepEqual([clocks.length, sundials.length], [1, 1]);
  assert.ok(clocks[0].x < AXIS && AXIS < sundials[0].x);
  for (const { z } of [...clocks, ...sundials]) assert.ok(Math.abs(z - WEST) < 1.5, `z ${z}`);
});

test('two Madonnas with the child stand on the cathedral, and seven more statues on the porch', () => {
  assert.equal(figures.filter(({ holds }) => holds === 'child').length, 2);
  assert.equal(figures.length, 9);
});
