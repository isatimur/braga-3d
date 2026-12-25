import test from 'node:test';
import assert from 'node:assert/strict';
import { apiOrigin, liveUrl, hangPoint, layoutPoints, pickOrnaments, missingImages, arrivals, assignCells, sendReport, ONE_TREE_ORIGIN, LOW_Y, HIGH_Y, IMG_BATCH, OUT_M, ORNAMENT_M } from '../src/one-tree-core.js';

const TOP = 27.2;
const coneR = (y) => 6.5 * Math.pow(1 - y / TOP, 0.8);
const orn = (id, extra = {}) => ({ id, k: 'ornament', n: '', c: 'PT', sh: 'ball', t: 1, ...extra });

test('apiOrigin: production unless a localhost origin is asked for', () => {
  assert.equal(apiOrigin(''), ONE_TREE_ORIGIN);
  assert.equal(apiOrigin('?onetree=http://localhost:8799'), 'http://localhost:8799');
  assert.equal(apiOrigin('?onetree=https://evil.example'), ONE_TREE_ORIGIN);
  assert.equal(liveUrl('https://xmas-tree.online', 'braga'), 'wss://xmas-tree.online/api/live?room=braga');
  assert.equal(liveUrl('http://localhost:8799', 'braga'), 'ws://localhost:8799/api/live?room=braga');
});

test('hangPoint: stable, on the cone surface, within the hanging band, facing out', () => {
  for (let i = 0; i < 400; i++) {
    const id = `orn-${i}-abcdef`;
    const p = hangPoint(id, coneR, TOP);
    assert.deepEqual(hangPoint(id, coneR, TOP), p);
    assert.ok(p.y >= LOW_Y - 1e-9 && p.y <= HIGH_Y + 1e-9, `y ${p.y}`);
    assert.ok(Math.abs(Math.hypot(p.x, p.z) - (coneR(p.y) + OUT_M)) < 1e-9);
    const nx = Math.sin(p.facing), nz = Math.cos(p.facing);
    assert.ok((nx * p.x + nz * p.z) / Math.hypot(p.x, p.z) > 0.999, 'faces away from the trunk');
  }
});

test('hangPoint: more ornaments low on the cone, where it is wide', () => {
  let low = 0;
  const n = 2000;
  for (let i = 0; i < n; i++) if (hangPoint(`id-${i}-xxxxxx`, coneR, TOP).y < (LOW_Y + HIGH_Y) / 2) low++;
  assert.ok(low / n > 0.6, `low share ${low / n}`);
});

test('layoutPoints: a new ornament leaves the older ones where they hang', () => {
  const list = Array.from({ length: 80 }, (_, i) => ({ id: `orn-${i}-qwerty`, t: 1000 + i }));
  const a = layoutPoints(list, coneR, TOP);
  const b = layoutPoints([...list, { id: 'newest-001', t: 99999 }], coneR, TOP);
  for (const o of list) assert.deepEqual(b.get(o.id), a.get(o.id));
  assert.ok(b.has('newest-001'));
});

test('layoutPoints: 80 ornaments keep almost all of them a full ornament apart', () => {
  const list = Array.from({ length: 80 }, (_, i) => ({ id: `orn-${i}-asdfgh`, t: i }));
  const pts = [...layoutPoints(list, coneR, TOP).values()];
  let close = 0;
  for (let i = 0; i < pts.length; i++) {
    let near = Infinity;
    for (let j = 0; j < pts.length; j++) if (i !== j) near = Math.min(near, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y, pts[i].z - pts[j].z));
    if (near < ORNAMENT_M * 0.95) close++;
  }
  assert.ok(close <= 4, `${close} ornaments overlap`);
});

test('pickOrnaments: Braga first, then the world tree, no repeats, ornaments only, capped', () => {
  const own = [orn('braga-0001'), orn('shared-001'), { id: 'walker-001', k: 'walker' }];
  const fill = [orn('shared-001'), orn('world-0001'), orn('world-0002'), orn('world-0003')];
  const out = pickOrnaments(own, fill, 4);
  assert.deepEqual(out.map((o) => [o.id, o.room]), [['braga-0001', 'braga'], ['shared-001', 'braga'], ['world-0001', 'main'], ['world-0002', 'main']]);
  assert.deepEqual(pickOrnaments(null, undefined, 10), []);
  assert.deepEqual(pickOrnaments(own, fill, 3, ['shared-001']).map((o) => o.id), ['braga-0001', 'world-0001', 'world-0002'], 'a reported ornament goes and another takes its place');
});

test('missingImages: only ids without an image, in batches the API takes', () => {
  const list = Array.from({ length: 140 }, (_, i) => ({ id: `id-${i}-zzzzzz` }));
  const have = new Set(['id-0-zzzzzz', 'id-1-zzzzzz']);
  const batches = missingImages(list, have);
  assert.equal(batches.flat().length, 138);
  assert.ok(batches.every((b) => b.length <= IMG_BATCH));
  assert.ok(!batches.flat().includes('id-0-zzzzzz'));
});

test('arrivals: new Braga ornaments after the first load only', () => {
  const a = [{ id: 'a', room: 'braga' }];
  const b = [{ id: 'a', room: 'braga' }, { id: 'b', room: 'braga' }, { id: 'c', room: 'main' }];
  assert.deepEqual(arrivals(null, b), []);
  assert.deepEqual(arrivals(a, b).map((o) => o.id), ['b']);
});

test('assignCells: an ornament keeps its atlas cell, freed cells are reused, capacity holds', () => {
  const first = assignCells([{ id: 'a' }, { id: 'b' }], new Map(), 3);
  assert.deepEqual([...first.cells], [['a', 0], ['b', 1]]);
  assert.deepEqual(first.fresh, ['a', 'b']);
  const second = assignCells([{ id: 'b' }, { id: 'c' }, { id: 'd' }, { id: 'e' }], first.cells, 3);
  assert.equal(second.cells.get('b'), 1);
  assert.deepEqual(second.fresh, ['c', 'd']);
  assert.ok(!second.cells.has('a'));
  assert.ok(!second.cells.has('e'));
  assert.equal(new Set(second.cells.values()).size, second.cells.size);
});

test('sendReport: one POST for the ornament, also on iOS 15 where AbortSignal.timeout is missing', async (t) => {
  const { timeout } = AbortSignal;
  AbortSignal.timeout = undefined;
  t.after(() => { AbortSignal.timeout = timeout; });
  const calls = [];
  await sendReport('https://tree.example', 'a-1', { send: async (url, init) => { calls.push([url, init.method, init.mode]); } });
  assert.deepEqual(calls, [['https://tree.example/api/o/a-1/report', 'POST', 'no-cors']]);
});

test('sendReport: a silent server ends in an error, not in a wait without end', async () => {
  const silent = (url, { signal }) => new Promise((_, reject) => { signal.addEventListener('abort', () => reject(signal.reason)); });
  await assert.rejects(sendReport('https://tree.example', 'a-1', { send: silent, timeoutMs: 10 }));
});
