import test from 'node:test';
import assert from 'node:assert/strict';
import { toXY, toLL } from './geo-lib.mjs';
import { shapeMetrics } from './ms-gates.mjs';
import {
  CELL_M, MARGIN_M, RES_M, WIN_PX, FEATURES, cellOf, cellKey, cellWindow, pixelXY, xyPixel, cellWmsUrl, outlineArea, inScope,
  roofBands, roofFeatures, roofScore, roofVerdict, fitRoof, crossValidate, cvFolds, pickThreshold, dropMatrix, cleanDrops, checkRoofModel,
} from './ms-roof-lib.mjs';

// A synthetic cell: 1152 x 1152 grey, window of cell (0, 0).
function makeCell(i = 0, j = 0, bg = [128, 128, 128]) {
  const w = cellWindow(i, j);
  const rgb = new Uint8Array(WIN_PX * WIN_PX * 3);
  for (let k = 0; k < WIN_PX * WIN_PX; k++) rgb.set(bg, k * 3);
  return { rgb, w: WIN_PX, h: WIN_PX, x0: w.x0, y1: w.y1 };
}
// paint the pixels whose centre lies in the xy box
function paint(cell, box, col) {
  for (let py = 0; py < cell.h; py++) {
    for (let px = 0; px < cell.w; px++) {
      const [x, y] = pixelXY(cell, px, py);
      if (x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3]) cell.rgb.set(col, (py * cell.w + px) * 3);
    }
  }
}
const square = (cx, cy, s) => [[cx - s / 2, cy - s / 2], [cx + s / 2, cy - s / 2], [cx + s / 2, cy + s / 2], [cx - s / 2, cy + s / 2]];
const llOf = (xy) => xy.map(toLL);
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

test('grid: pixel centre round trip, window size, WMS url, bbox round trip', () => {
  assert.equal(WIN_PX, 1152);
  assert.equal(WIN_PX, (CELL_M + 2 * MARGIN_M) / RES_M);
  const cell = { ...cellWindow(-3, 5), x0: cellWindow(-3, 5).x0, y1: cellWindow(-3, 5).y1 };
  for (const [px, py] of [[0, 0], [1151, 1151], [500, 77]]) {
    const [x, y] = pixelXY(cell, px, py);
    const [qx, qy] = xyPixel(cell, x, y);
    assert.ok(Math.abs(qx - px) < 1e-9 && Math.abs(qy - py) < 1e-9);
  }
  const { url, bbox } = cellWmsUrl(-3, 5);
  assert.match(url, /width=1152&height=1152/);
  assert.match(url, /layers=Ortos2021-RGB/);
  const w = cellWindow(-3, 5);
  const [x0, y0] = toXY([bbox.s, bbox.w]);
  const [x1, y1] = toXY([bbox.n, bbox.e]);
  for (const [a, b] of [[x0, w.x0], [y0, w.y0], [x1, w.x1], [y1, w.y1]]) assert.ok(Math.abs(a - b) < 0.01);
  assert.equal(w.x1 - w.x0, 576);
});

test('cellOf keys by the bbox centre and accepts negative keys', () => {
  assert.deepEqual(cellOf(square(100, 100, 10)), { i: 0, j: 0 });
  assert.deepEqual(cellOf(square(-100, -900, 10)), { i: -1, j: -2 });
  assert.equal(cellKey(-3, -5), '-3_-5');
  // an L shape: the centroid sits in cell 0, the bbox centre in cell 1
  const L = [[0, 0], [600, 0], [600, 10], [10, 10], [10, 40], [0, 40]];
  assert.deepEqual(cellOf(L), { i: 0, j: 0 });
  const L2 = [[400, 0], [700, 0], [700, 5], [400, 5]];
  assert.equal(cellOf(L2).i, 1);
});

test('bands of a 10 x 10 m square; the margin lets an edge outline through; a band out of the window throws', () => {
  const cell = makeCell();
  const xy = square(100.1, 100.1, 10);
  const b = roofBands(xy, cell);
  assert.ok(Math.abs(b.inside.length - 400) <= 8, `inside ${b.inside.length}`);
  assert.equal(b.inner.length, 324);
  const set = new Set(b.inside);
  const dist = (k) => {
    const px = k % cell.w;
    const py = (k - px) / cell.w;
    let best = Infinity;
    for (const s of set) {
      const sx = s % cell.w;
      best = Math.min(best, Math.max(Math.abs(sx - px), Math.abs((s - sx) / cell.w - py)));
    }
    return best;
  };
  const ds = b.ring.map(dist);
  assert.ok(Math.min(...ds) >= 5 && Math.max(...ds) <= 10);
  // 50 x 5 m, bbox centre 0.1 m inside the east edge of cell 0
  const long = [[486.9, 250], [536.9, 250], [536.9, 255], [486.9, 255]];
  assert.equal(cellOf(long).i, 0);
  assert.ok(roofFeatures(llOf(long), long, cell));
  const out = square(540, 100, 10); // ring would reach 550, past the window (544)
  assert.throws(() => roofBands(out, cell), RangeError);
});

test('features on synthetic cells', () => {
  const cell = makeCell();
  paint(cell, [90, 90, 110, 110], [40, 160, 40]);
  const xy = square(100, 100, 12);
  const f = roofFeatures(llOf(xy), xy, cell);
  assert.ok(f.exg_in > 0.1 && f.green_in === 1, JSON.stringify(f));
  const cell2 = makeCell();
  paint(cell2, [90, 90, 110, 110], [190, 90, 60]);
  const f2 = roofFeatures(llOf(xy), xy, cell2);
  assert.ok(f2.red_in > 0.15 && f2.exg_in < 0, JSON.stringify(f2));
  const black = makeCell(0, 0, [0, 0, 0]);
  const f3 = roofFeatures(llOf(xy), xy, black);
  for (const k of FEATURES) assert.ok(Number.isFinite(f3[k]), k);
  assert.equal(f3.sat_in, 0);
  const thin = [[100, 100], [140, 100], [140, 100], [100, 100.01]];
  const f4 = roofFeatures(llOf(thin), thin, cell);
  assert.ok(f4 === null || Number.isFinite(f4.E));
});

test('shape numbers come from shapeMetrics; logA is ln of the area; six decimals', () => {
  const cell = makeCell();
  const xy = square(100, 100, 10);
  const ll = llOf(xy);
  const f = roofFeatures(ll, xy, cell);
  const m = shapeMetrics(ll);
  assert.equal(f.C, Math.round(m.C * 1e6) / 1e6);
  assert.equal(f.V, m.V);
  assert.ok(Math.abs(f.logA - Math.log(100)) < 0.01);
  for (const k of FEATURES) assert.ok(Math.abs(f[k] * 1e6 - Math.round(f[k] * 1e6)) < 1e-6, k);
});

function synth(n = 60) {
  const rows = [];
  for (let i = 0; i < n; i++) {
    const y = i % 3 === 0 ? 1 : 0;
    const f = Object.fromEntries(FEATURES.map((k) => [k, 0]));
    f.exg_in = (y ? 0.3 : -0.2) + ((i * 7) % 11) / 100;
    f.logA = 4 + ((i * 5) % 13) / 10;
    rows.push({ id: `r${String(i).padStart(3, '0')}`, f, y });
  }
  return rows;
}

test('fit: finite weights, separation, byte-identical twice', () => {
  const rows = synth();
  const a = fitRoof(rows);
  assert.ok([...a.w, a.b, ...a.mu, ...a.sd].every(Number.isFinite));
  const model = { ...a, city: 'braga' };
  const pos = rows.filter((r) => r.y).map((r) => roofScore(model, r.f));
  const neg = rows.filter((r) => !r.y).map((r) => roofScore(model, r.f));
  assert.ok(Math.min(...pos) > Math.max(...neg));
  assert.equal(JSON.stringify(fitRoof(rows)), JSON.stringify(a));
});

test('cv: same seed same folds, another seed differs, no row in train and test at once', () => {
  const a = cvFolds(50, { repeats: 3, folds: 5, seed: 7 });
  assert.deepEqual(cvFolds(50, { repeats: 3, folds: 5, seed: 7 }), a);
  assert.notDeepEqual(cvFolds(50, { repeats: 3, folds: 5, seed: 8 }), a);
  for (const f of a) for (let k = 0; k < 5; k++) assert.equal(f.filter((x) => x === k).length, 10);
  const rows = synth(40);
  const s = crossValidate(rows, { repeats: 2, folds: 5, seed: 3 });
  assert.equal(s.length, 2);
  assert.ok(s.every((r) => r.length === 40 && r.every((v) => v > 0 && v < 1)));
  assert.deepEqual(crossValidate(rows, { repeats: 2, folds: 5, seed: 3 }), s);
});

test('threshold rule', () => {
  const scores = [[0.8, 0.82, 0.84]];
  assert.equal(pickThreshold(scores, [true, true, true], 2), 0.801);
  assert.equal(pickThreshold([[0.8]], [true], 0), 0.801);
  assert.equal(pickThreshold([[0.5]], [true], 1), 0.001); // 1 drop is within the budget
  assert.equal(dropMatrix([[0.8]], ['building'], 0.8).building.drop, 1); // >= drops a row that scores exactly t
  assert.throws(() => pickThreshold([[1, 1, 1]], [true, true, true], 2), /no threshold/);
});

test('checkRoofModel', () => {
  const ok = { v: 1, city: 'braga', features: [...FEATURES], mu: FEATURES.map(() => 0), sd: FEATURES.map(() => 1), w: FEATURES.map(() => 0), b: 0, threshold: 0.5, maxAreaM2: 300, maxSpanM: 50, cell: { size: 512, margin: 32, res: 0.5 } };
  assert.ok(checkRoofModel(ok, 'braga'));
  const bad = (patch) => assert.throws(() => checkRoofModel({ ...ok, ...patch }, 'braga'));
  bad({ features: [...FEATURES].reverse() });
  bad({ features: FEATURES.slice(1) });
  bad({ w: FEATURES.map((_, i) => (i ? 0 : NaN)) });
  bad({ threshold: undefined });
  bad({ cell: { size: 256, margin: 32, res: 0.5 } });
  bad({ maxAreaM2: 301 });
  bad({ maxSpanM: 51 });
  bad({ city: 'porto' });
});

const smallModel = () => ({ ...fitRoof(synth()), city: 'braga', threshold: 0.5, features: [...FEATURES], mu: FEATURES.map(() => 0), sd: FEATURES.map(() => 1), w: FEATURES.map((k) => (k === 'exg_in' ? 10 : 0)), b: 0 });

test('roofVerdict', () => {
  const model = smallModel();
  let asked = 0;
  const cell = makeCell();
  paint(cell, [90, 90, 110, 110], [40, 160, 40]);
  paint(cell, [190, 190, 210, 210], [190, 90, 60]);
  const get = (k) => (asked++, k === '0_0' ? cell : null);
  const big = square(100, 100, 18); // 324 m2
  assert.deepEqual(roofVerdict({ ll: llOf(big), xy: big }, model, get), { status: 'skip', reason: 'scope' });
  const span = [[100, 100], [152, 100], [152, 106], [100, 106]]; // 312 m2 and 52 m
  assert.equal(roofVerdict({ ll: llOf(span), xy: span }, model, get).reason, 'scope');
  const wide = [[100, 100], [151, 100], [151, 105], [100, 105]]; // 255 m2, span 51
  assert.equal(roofVerdict({ ll: llOf(wide), xy: wide }, model, get).reason, 'scope');
  assert.equal(asked, 0);
  const g = square(100, 100, 12);
  assert.equal(roofVerdict({ ll: llOf(g), xy: g, traced: true }, model, get).reason, 'traced');
  const v = roofVerdict({ ll: llOf(g), xy: g }, model, get);
  assert.equal(v.status, 'drop');
  assert.deepEqual(roofVerdict({ ll: llOf(g), xy: g }, model, get), v);
  const t = square(200, 200, 12);
  assert.equal(roofVerdict({ ll: llOf(t), xy: t }, model, get).status, 'keep');
  const far = square(900, 100, 12);
  assert.equal(roofVerdict({ ll: llOf(far), xy: far }, model, get).status, 'noimage');
});

test('empty inside: a thin diagonal strip is skipped, 1 or 2 inside pixels use the fallback', () => {
  const model = smallModel();
  const cell = makeCell();
  const u = [Math.SQRT1_2, Math.SQRT1_2];
  const n = [Math.SQRT1_2, -Math.SQRT1_2];
  const c0 = [100.25, 100];
  const strip = [[-20, -0.15], [20, -0.15], [20, 0.15], [-20, 0.15]].map(([a, b]) => [c0[0] + a * u[0] + b * n[0], c0[1] + a * u[1] + b * n[1]]);
  assert.ok(Math.abs(outlineArea(strip) - 12) < 1e-9 && inScope(strip));
  assert.equal(roofFeatures(llOf(strip), strip, cell), null);
  assert.deepEqual(roofVerdict({ ll: llOf(strip), xy: strip }, model, () => cell), { status: 'skip', reason: 'empty' });
  // a strip 0.5 m wide holds one row of pixels
  const thin = [[100, 100], [101, 100], [101, 100.5], [100, 100.5]];
  const f = roofFeatures(llOf(thin), thin, cell);
  assert.ok(f && Object.values(f).every(Number.isFinite));
});

test('scope: the limits, ring order, one entry for the build and the sample', () => {
  const rect = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]];
  assert.ok(inScope(rect(50, 6)));
  assert.ok(!inScope(rect(50.01, 5)));
  assert.ok(!inScope(rect(20, 15.01)));
  assert.ok(inScope(rect(20, 15)));
  const r = rect(12, 12);
  assert.equal(outlineArea(r), outlineArea([...r].reverse()));
  const ll = [[41.55, -8.42], [41.55, -8.4199], [41.5501, -8.4199], [41.5501, -8.42]];
  assert.deepEqual(cellOf(ll.map(toXY)), cellOf(ll.map((p) => toXY(p))));
  assert.equal(inScope(ll.map(toXY)), inScope(ll.map(toXY)));
});

test('out-of-fold matrix', () => {
  const scores = [[0.9, 0.1, 0.1], [0.1, 0.1, 0.1]];
  const labels = ['false', 'building', 'building'];
  const m = dropMatrix(scores, labels, 0.5);
  assert.deepEqual(m.false, { drop: 0.5, keep: 0.5 });
  assert.deepEqual(m.building, { drop: 0, keep: 2 });
  const sc = [[0.9, 0.9, 0.1], [0.1, 0.6, 0.1]];
  const clean = [false, true, true];
  const lab = ['false', 'building', 'building'];
  for (const t of [0.05, 0.5, 0.7]) assert.equal(cleanDrops(sc, clean, t), dropMatrix(sc, lab, t).building.drop);
});
