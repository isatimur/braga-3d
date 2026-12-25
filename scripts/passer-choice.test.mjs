import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leastFamiliar } from '../src/passer-choice.js';

const at = (m, x, z = 0) => ({ m, x, z });

test('a face nobody wears yet comes first', () => {
  assert.equal(leastFamiliar([0, 1, 3], 0, [at(0, 50), at(3, 90)], 0, 0), 1);
});

test('when every face is out, the new person takes the one worn farthest away', () => {
  assert.equal(leastFamiliar([0, 1, 3], 0, [at(0, 2), at(1, 9), at(3, 5)], 0, 0), 1);
});

test('the nearest wearer of a face counts, not the farthest', () => {
  assert.equal(leastFamiliar([0, 1], 0, [at(0, 1), at(0, 80), at(1, 6)], 0, 0), 1);
});

test('an empty street starts from the seed, so it does not always open with the same face', () => {
  assert.deepEqual([0, 1, 2, 3].map((seed) => leastFamiliar([4, 5, 6], seed, [], 0, 0)), [4, 5, 6, 4]);
});
