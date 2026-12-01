import test from 'node:test';
import assert from 'node:assert/strict';
import { interval } from '../src/terrain.js';

// the binary search the bucket table replaced
function reference(arr, v) {
  let lo = 0;
  let hi = arr.length - 2;
  if (v <= arr[0]) return 0;
  if (v >= arr[hi]) return hi;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (arr[mid] <= v) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

test('interval matches the binary search on uneven axes', () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  for (const n of [3, 10, 200, 1500]) {
    // coarse spacing with dense runs (walk districts)
    const arr = [-1000];
    while (arr.length < n) arr.push(arr[arr.length - 1] + (rnd() < 0.3 ? 0.5 + rnd() : 20 + 40 * rnd()));
    for (let k = 0; k < 20000; k++) {
      const v = arr[0] - 50 + rnd() * (arr[n - 1] - arr[0] + 100);
      assert.equal(interval(arr, v), reference(arr, v));
    }
    for (const v of arr) assert.equal(interval(arr, v), reference(arr, v)); // exactly on a node
  }
});
