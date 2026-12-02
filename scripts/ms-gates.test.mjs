// node --test scripts/ms-gates.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { outlineKey, outlineId, makeExclusions, checkExclusions, decodeTile, classifyGap, idShapes, TINY_M2, crownCheck, shapeMetrics, isoDistance } from './ms-gates.mjs';
import { dataPath, toXY, toLL } from './geo-lib.mjs';

const ring = (d = 0) => [[41.55 + d, -8.42], [41.55 + d, -8.4199], [41.5501 + d, -8.4199], [41.5501 + d, -8.42]];
const entry = (r = ring(), over = {}) => ({ report: 1, reason: 'tree crown', added: '2026-12-01', ring: r, ...over });

test('1. outlineKey and outlineId', () => {
  assert.equal(outlineKey([[41.55001, -8.42001], [41.55002, -8.42]]), '4155001,-842001;4155002,-842000');
  const id = outlineId(ring());
  assert.match(id, /^[0-9a-f]{12}$/);
  assert.equal(id, outlineId(ring()));
  assert.notEqual(id, outlineId(ring(1e-5)));
});

test('2. isExcluded matches by key, returns the entry, leaves entries alone', () => {
  const e = entry();
  const copy = JSON.stringify(e);
  const ex = makeExclusions([e]);
  assert.equal(ex.isExcluded(ring()), e);
  assert.equal(ex.isExcluded(ring()), e);
  assert.equal(ex.isExcluded(ring(1e-5)), null);
  assert.equal(JSON.stringify(e), copy);
});

test('3. stale() lists entries that never matched', () => {
  const ex = makeExclusions([entry(), entry(ring(0.001), { report: 2 })]);
  assert.deepEqual(ex.stale(), [{ i: 0, report: 1 }, { i: 1, report: 2 }]);
  ex.isExcluded(ring());
  assert.deepEqual(ex.stale(), [{ i: 1, report: 2 }]);
});

test('4. two entries with one ring: the later is a duplicate', () => {
  const ex = makeExclusions([entry(), entry(ring(), { report: 7 })]);
  assert.deepEqual(ex.duplicate, [{ i: 1, report: 7 }]);
});

test('5. a piece of an outline is a valid target by its own key', () => {
  const big = [[41.55, -8.42], [41.55, -8.4198], [41.5502, -8.4198], [41.5502, -8.42]];
  const piece = [[41.55, -8.42], [41.55, -8.4199], [41.5502, -8.4199], [41.5502, -8.42]];
  const ex = makeExclusions([entry(piece)]);
  assert.ok(ex.isExcluded(piece));
  assert.equal(ex.isExcluded(big), null);
});

test('6. checkExclusions rejects bad shapes', () => {
  assert.deepEqual(checkExclusions({ v: 1, entries: [] }), []);
  const bad = (e, re) => assert.throws(() => checkExclusions({ v: 1, entries: [e] }), (err) => err.message.startsWith('entry 0:') && re.test(err.message));
  const { report, ...noReport } = entry();
  bad(noReport, /report/);
  bad(entry(ring(), { reason: '' }), /reason/);
  bad(entry(ring(), { reason: 'see http://x' }), /reason/);
  bad(entry(ring(), { reason: 'ask @someone' }), /reason/);
  bad(entry([[1, 1], [2, 2]]), /ring/);
  bad(entry([[41.123456, -8.1], [41.2, -8.1], [41.2, -8.2]]), /decimals/);
  bad(entry(ring(), { added: '2026-13-40' }), /added/);
  bad(entry(ring(), { added: '1 Dec 2026' }), /added/);
  bad({ ...entry(), extra: 1 }, /extra/);
});

test('7. the real exclusion file passes checkExclusions', () => {
  const p = dataPath('overrides', 'buildings-exclude.json');
  if (!existsSync(p)) return;
  checkExclusions(JSON.parse(readFileSync(p, 'utf8')));
});

test('8. round trip on real data: 40 rings are all excluded and none is stale', (t) => {
  const core = dataPath('buildings-ms.json');
  const dir = dataPath('tiles-ms');
  if (!existsSync(core) || !existsSync(dir)) return t.skip('no MS data');
  const rings = JSON.parse(readFileSync(core, 'utf8')).buildings.filter((b) => b.k === 'ms').slice(0, 20).map((b) => b.p);
  const f = readdirSync(dir).filter((x) => /^\d+_\d+\.json$/.test(x)).sort()[0];
  rings.push(...decodeTile(JSON.parse(readFileSync(join(dir, f), 'utf8'))).slice(0, 20).map((b) => b.p));
  assert.equal(rings.length, 40);
  const ex = makeExclusions(rings.map((r, i) => entry(r, { report: i + 1 })));
  assert.deepEqual(ex.duplicate, []);
  for (const r of rings) assert.ok(ex.isExcluded(r));
  assert.deepEqual(ex.stale(), []);
});

// model of the build loop: written first, then larger first; a candidate stays
// unless its box overlaps a kept one by 15 % or more
test('9. the filter before the duplicate tests is idempotent; removing after the loop is not', () => {
  const box = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
  const area = (b) => (b.x1 - b.x0) * (b.y1 - b.y0);
  const ov = (a, b) => {
    const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
    const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
    return w > 0 && h > 0 ? (w * h) / Math.min(area(a), area(b)) : 0;
  };
  const E = { key: 'E', b: box(2, 2, 4, 4) };
  const N = { key: 'N', b: box(0, 0, 10, 10) };
  const cands = [E, N];
  const draw = (cs, written, skip) => {
    const list = cs.filter((c) => !skip(c)).sort((p, q) => (written.has(q.key) - written.has(p.key)) || area(q.b) - area(p.b));
    const kept = [];
    for (const c of list) if (!kept.some((k) => ov(c.b, k.b) >= 0.15)) kept.push(c);
    return kept;
  };
  const keys = (l) => l.map((c) => c.key).sort().join();
  const build1 = draw(cands, new Set(['E']), (c) => c.key === 'E');
  const build2 = draw(cands, new Set(build1.map((c) => c.key)), (c) => c.key === 'E');
  assert.equal(keys(build1), 'N');
  assert.equal(keys(build2), keys(build1));
  // Rev. 2 order: draw first, remove E after
  const post = (w) => draw(cands, w, () => false).filter((c) => c.key !== 'E');
  const p1 = post(new Set(['E']));
  const p2 = post(new Set(p1.map((c) => c.key)));
  assert.notEqual(keys(p1), keys(p2));
});

// ---- S3 ----
test('S3-1. classifyGap: one gap per class and the test order', () => {
  const ctx = { grid: { s: 41.5, w: -8.5, n: 41.6, e: -8.4 }, wayside: new Set(['w1']), roofs: new Set(['w2']) };
  const inside = [41.55, -8.45];
  assert.equal(classifyGap({ id: 'w9', c: [41.7, -8.45], area: 500 }, ctx), 'outsideGrid');
  assert.equal(classifyGap({ id: 'w1', c: inside, area: 50 }, ctx), 'wayside');
  assert.equal(classifyGap({ id: 'w2', c: inside, area: 50 }, ctx), 'schoolRoof');
  assert.equal(classifyGap({ id: 'w9', c: inside, area: 11.9 }, ctx), 'tooSmall');
  assert.equal(classifyGap({ id: 'w9', c: inside, area: TINY_M2 }, ctx), 'real');
  assert.equal(classifyGap({ id: 'w1', c: inside, area: 9 }, ctx), 'wayside');
  assert.equal(classifyGap({ id: 'w1', c: [41.7, -8.45], area: 9 }, ctx), 'outsideGrid');
  assert.equal(classifyGap({ id: 'w9', c: [41.6, -8.45], area: 500 }, ctx), 'outsideGrid', 'half-open at n');
});

test('S3-2. idShapes', () => {
  const sq = (d) => [[41.55 + d, -8.42], [41.55 + d, -8.41], [41.56 + d, -8.41], [41.56 + d, -8.42]];
  const fp = {
    a: { osm_ids: ['w1'], outline: sq(0), parts: [{ pts: sq(1) }, { pts: sq(2), closed: false }] },
    b: { osm_ids: ['w2'], parts: [{ pts: sq(3), closed: false }] },
    c: { osm_ids: ['w3'], outline: sq(4) },
    d: { osm_ids: ['w3'], outline: sq(5) },
    e: { osm_ids: ['w4'], outline: sq(6) },
    f: { osm_ids: ['w4'], parts: [] },
    g: { name: 'no ids', outline: sq(7) },
  };
  const m = idShapes(fp, toXY);
  assert.equal(m.get('w1').length, 2);
  assert.equal(m.get('w2'), null);
  assert.equal(m.get('w3').length, 2);
  assert.equal(m.get('w4'), null);
  assert.equal(m.has('w5'), false);
});

// ---- S2 crown gate ----
const polyM = (n, rad, rot = 0, cx = 0, cy = 0) => Array.from({ length: n }, (_, i) => [cx + rad * Math.cos(rot + (2 * Math.PI * i) / n), cy + rad * Math.sin(rot + (2 * Math.PI * i) / n)]);
const llOf = (xy) => xy.map(toLL);
const boxM = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test('S2-1. a regular octagon 9 m across is a crown', () => {
  const oct = llOf(polyM(8, 4.5, Math.PI / 8));
  const r = crownCheck(oct, []);
  assert.ok(r.m.C >= 0.94 && r.m.C <= 0.96, `C ${r.m.C}`);
  assert.ok(r.m.R >= 0.82 && r.m.R <= 0.84, `R ${r.m.R}`);
  near(r.m.E, 1, 0.01);
  assert.equal(r.m.V, 8);
  assert.equal(r.flagged, true);
});

test('S2-2. a 32-gon 8 m across is flagged', () => {
  assert.equal(crownCheck(llOf(polyM(32, 4)), []).flagged, true);
});

test('S2-3. an 8 x 8 m square and a 5 x 12 m house are not flagged', () => {
  const sq = crownCheck(llOf(boxM(-4, -4, 4, 4)), []);
  near(sq.m.C, 0.785, 0.01);
  assert.equal(sq.flagged, false);
  assert.equal(crownCheck(llOf(boxM(-6, -2.5, 6, 2.5)), []).flagged, false);
});

test('S2-4. the square turned 45 degrees keeps R at 1', () => {
  near(shapeMetrics(llOf(polyM(4, 4 * Math.SQRT2, Math.PI / 2))).R, 1, 0.01);
});

test('S2-5. neighbours: 15 m not flagged, 25 m flagged, overlap and containment give 0', () => {
  const oct = llOf(polyM(8, 4.5, Math.PI / 8));
  const at = (d) => [{ xy: boxM(4.5 + d - 5, -5, 4.5 + d, 5) }];
  // octagon east edge at x 4.16 (apothem), neighbour west edge at 4.5 + d - 5 + ... build from the octagon edge
  const edge = 4.5 * Math.cos(Math.PI / 8);
  const n15 = [{ xy: boxM(edge + 15, -5, edge + 25, 5) }];
  const n25 = [{ xy: boxM(edge + 25, -5, edge + 35, 5) }];
  void at;
  const a = crownCheck(oct, n15);
  near(a.iso, 15, 0.3);
  assert.equal(a.flagged, false);
  const b = crownCheck(oct, n25);
  near(b.iso, 25, 0.3);
  assert.equal(b.flagged, true);
  assert.equal(isoDistance(oct.map(toXY), [{ xy: boxM(0, -2, 10, 2) }]), 0);
  assert.equal(isoDistance(oct.map(toXY), [{ xy: boxM(-20, -20, 20, 20) }]), 0);
});

test('S2-6. an octagon of 151 m2 is not flagged (cap)', () => {
  const rad = Math.sqrt(151 / (2 * Math.SQRT2));
  const r = crownCheck(llOf(polyM(8, rad, Math.PI / 8)), []);
  assert.ok(r.m.A > 150);
  assert.equal(r.flagged, false);
});

test('S2-7. the same input twice gives the same result', () => {
  const oct = llOf(polyM(8, 4.5, Math.PI / 8));
  assert.deepEqual(crownCheck(oct, []), crownCheck(oct, []));
});
