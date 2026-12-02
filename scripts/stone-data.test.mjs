// The stone texture pixels are a pure function (src/stone-data.js): the worker
// and the main thread must give the same bytes, and the bytes must stay the
// ones the textures had before they moved out of textures.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { stoneData } from '../src/stone-data.js';

const sha = (a) => createHash('sha1').update(Buffer.from(a.buffer, a.byteOffset, a.byteLength)).digest('hex');

test('stone pixels are the same as when they were built in textures.js', () => {
  const d = stoneData(512);
  assert.equal(sha(d.detail), 'd5bf9b58d5cb89a8eda6c8c17db40c9486ff2fbc');
  assert.equal(sha(d.tone), '8eb64b56fff15a10e2e755537c613fb12d02a0bb');
  assert.equal(sha(d.normal), '17527d2c1673e529b97f85bc009f0354df902da8');
});

test('stone pixels are deterministic', () => {
  assert.equal(sha(stoneData(64).detail), sha(stoneData(64).detail));
});
