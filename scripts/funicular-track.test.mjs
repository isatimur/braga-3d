import test from 'node:test';
import assert from 'node:assert/strict';
import { bedLine, streetFront, withoutStraightPoints } from '../src/models/bomjesus-funicular.js';

const terrace = (x, z) => (z < 85 ? 0 : z < 98 ? -(z - 85) : -13 - (z - 98) * 0.35);
const bump = (x, z) => terrace(x, z) + (z > 200 && z < 215 ? 6 : 0);

for (const [name, ground] of [['a steep terrace edge', terrace], ['a bump in the ground', bump]]) {
  test(`the track clears ${name} and only falls`, () => {
    const line = bedLine(ground);
    line.forEach(([x, y, z], i) => {
      assert.ok(y >= ground(x, z) + 0.9, `under the ground at z ${z}`);
      if (i) assert.ok(y <= line[i - 1][1], `climbs at z ${z}`);
    });
  });
}

test('the simplified track stays within the tolerance of every sample', () => {
  const line = bedLine(terrace);
  const path = withoutStraightPoints(line, 0.2);
  assert.ok(path.length < line.length / 4);
  assert.deepEqual([path[0], path.at(-1)], [line[0], line.at(-1)]);
  for (const [, y, z] of line) {
    const next = path.findIndex((point) => point[2] >= z);
    const [a, b] = [path[Math.max(0, next - 1)], path[next]];
    const t = b[2] === a[2] ? 0 : (z - a[2]) / (b[2] - a[2]);
    assert.ok(Math.abs(a[1] + (b[1] - a[1]) * t - y) <= 0.2 + 1e-9);
  }
});

test('a point in the middle of the street wall does not halve the station front', () => {
  const front = streetFront([[-10, 0], [10, 0], [10, 8], [0, 8.2], [-10, 8]]);
  assert.ok(Math.abs(front.width - 20) < 0.1);
  assert.ok(Math.abs(front.x) < 0.01);
});
