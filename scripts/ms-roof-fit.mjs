#!/usr/bin/env node
// Features and fit of the roof gate (docs/specs/ms-gates-v2.md, 6.4 and 6.6). Node, deterministic.
//
//   node scripts/ms-roof-fit.mjs --features [--sample f] [--labels f] [--cache dir] [--out f]
//       the 14 numbers of every sample row from the imagery cache -> docs/evidence/ms-gates-v2/roof-features.json
//   node scripts/ms-roof-fit.mjs --fit [--features f] [--model f] [--out f]
//       20 x 5-fold cross-validation, threshold at <= 2 clean drops, final fit on all training rows
//       -> scripts/ms-roof-model.json and docs/evidence/ms-gates-v2/roof-fit.json
// No date and no hash in either output: the same input gives the same bytes.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ROOT } from './city-lib.mjs';
import { CITY, toXY } from './geo-lib.mjs';
import { CELL_M, MARGIN_M, RES_M, MAX_AREA_M2, MAX_SPAN_M, FEATURES, cellOf, cellKey, inScope, parseCellKey, roofFeatures, roofScore, fitRoof, crossValidate, pickThreshold, dropMatrix, sortRows } from './ms-roof-lib.mjs';
import { orthoCacheDir, readIndex, makeCellLoader } from './ms-ortho-cache.mjs';

const argv = process.argv.slice(2);
const opt = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
};
const die = (m) => {
  console.error(m);
  process.exit(1);
};
const EV = join(ROOT, 'docs/evidence/ms-gates-v2');
const rd = (f) => JSON.parse(readFileSync(f, 'utf8'));
const wr = (f, v) => {
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v, null, 1) + '\n');
};

// ---------------------------------------------------------------- --features
function features() {
  const sample = rd(opt('sample', join(ROOT, 'docs/evidence/osm-buildings/sample.json')));
  const labels = new Map(rd(opt('labels', join(ROOT, 'docs/evidence/osm-buildings/overlay-labels.json'))).map((r) => [r.id, r]));
  const dir = orthoCacheDir(opt('cache'));
  const idx = readIndex(dir);
  if (!idx) die(`no imagery cache at ${dir}`);
  const load = makeCellLoader(dir, idx);
  const groups = new Map();
  const rows = [];
  for (const r of sample.rows) {
    const lab = labels.get(r.id);
    if (!lab) die(`row ${r.id} has no label`);
    const xy = r.ring.map(toXY);
    const row = { id: r.id, stratum: r.stratum, label: lab.label, kind: lab.kind ?? '', area_m2: r.area_m2, ring: r.ring, skip: null, f: null };
    rows.push(row);
    if (!inScope(xy)) {
      row.skip = 'scope';
      continue;
    }
    const { i, j } = cellOf(xy);
    const key = cellKey(i, j);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ row, xy });
  }
  const keys = [...groups.keys()].sort((a, b) => parseCellKey(a).i - parseCellKey(b).i || parseCellKey(a).j - parseCellKey(b).j);
  const missing = [];
  for (const key of keys) {
    const cell = load(key);
    if (!cell) {
      missing.push(key);
      continue;
    }
    for (const { row, xy } of groups.get(key)) {
      const f = roofFeatures(row.ring, xy, cell);
      if (!f) row.skip = 'empty';
      else row.f = f;
    }
  }
  if (missing.length) die(`${missing.length} cells missing in ${dir}: ${missing.join(' ')}\nrun: node scripts/fetch-ms-ortho.mjs --ids <sample file>`);
  const out = { v: 1, cell: { size: CELL_M, margin: MARGIN_M, res: RES_M }, rows: sortRows(rows) };
  const file = opt('out', join(EV, 'roof-features.json'));
  wr(file, JSON.stringify(out) + '\n');
  const n = (p) => out.rows.filter(p).length;
  console.log(`features: ${out.rows.length} rows, ${n((r) => r.f)} scored, ${n((r) => r.skip === 'scope')} out of scope, ${n((r) => r.skip === 'empty')} empty inside -> ${file}`);
}

// ---------------------------------------------------------------- --fit
const BUDGETS = [1, 2, 3, 5];
const CV = { repeats: 20, folds: 5, seed: 20261202, maxCleanLoss: 2 };

const kindKey = (r) => `${r.label}/${r.kind || 'other'}`;
// { key: { label: { drop, keep } } } for the rows of `list` (scores[r][i] aligned with list)
function split(list, scores, t, keyOf) {
  const out = {};
  for (const k of [...new Set(list.map(keyOf))].sort()) {
    const ix = list.map((r, i) => (keyOf(r) === k ? i : -1)).filter((i) => i >= 0);
    out[k] = dropMatrix(scores.map((s) => ix.map((i) => s[i])), ix.map((i) => list[i].label), t);
  }
  return out;
}

function fit() {
  const doc = rd(opt('features', join(EV, 'roof-features.json')));
  const all = sortRows(doc.rows);
  const train = all.filter((r) => r.f && ['false', 'building', 'offset'].includes(r.label)).map((r) => ({ ...r, y: r.label === 'false' ? 1 : 0 }));
  const unclear = all.filter((r) => r.f && r.label === 'unclear');
  const count = (list, k) => list.reduce((o, r) => ((o[r[k]] = (o[r[k]] ?? 0) + 1), o), {});
  const nPos = train.filter((r) => r.y).length;
  console.log(`fit: ${train.length} training rows (${nPos} false), ${unclear.length} unclear in scope`);
  const scores = crossValidate(train, CV);
  const labels = train.map((r) => r.label);
  const clean = labels.map((l) => l === 'building');
  const table = {};
  for (const b of BUDGETS) {
    const t = pickThreshold(scores, clean, b);
    const m = dropMatrix(scores, labels, t);
    table[b] = { t, drop: { false: m.false.drop, offset: m.offset.drop, building: m.building.drop } };
  }
  const threshold = table[CV.maxCleanLoss].t;
  const model = fitRoof(train);
  const oof = { threshold, matrix: dropMatrix(scores, labels, threshold), byKind: split(train, scores, threshold, kindKey), byStratum: split(train, scores, threshold, (r) => r.stratum) };
  // in-sample: the frozen model on the training rows and the unclear rows (one "repeat")
  const full = { ...model, city: CITY.id };
  const insRows = [...train, ...unclear];
  const ins = [insRows.map((r) => roofScore(full, r.f))];
  const inSample = { threshold, matrix: dropMatrix(ins, insRows.map((r) => r.label), threshold), byKind: split(insRows, ins, threshold, kindKey), byStratum: split(insRows, ins, threshold, (r) => r.stratum) };
  const labelsN = count(train, 'label');
  const fitInfo = { n: train.length, nPos, labels: { building: labelsN.building ?? 0, false: labelsN.false ?? 0, offset: labelsN.offset ?? 0 } };
  const outOfScope = count(all.filter((r) => r.skip === 'scope'), 'label');
  const report = {
    v: 1,
    features: FEATURES,
    fit: { ...fitInfo, outOfScope, unclearInScope: unclear.length, emptyInside: all.filter((r) => r.skip === 'empty').length },
    cv: { ...CV, threshold, table },
    oof,
    inSample,
  };
  const modelOut = {
    v: 1,
    city: CITY.id,
    rule: 'ground-only',
    features: model.features,
    mu: model.mu,
    sd: model.sd,
    w: model.w,
    b: model.b,
    threshold,
    maxAreaM2: MAX_AREA_M2,
    maxSpanM: MAX_SPAN_M,
    cell: { size: CELL_M, margin: MARGIN_M, res: RES_M },
    fit: { ...fitInfo, cv: { repeats: CV.repeats, folds: CV.folds, seed: CV.seed, maxCleanLoss: CV.maxCleanLoss, table: Object.fromEntries(BUDGETS.map((b) => [b, table[b].t])) } },
  };
  wr(opt('model', join(ROOT, 'scripts/ms-roof-model.json')), modelOut);
  wr(opt('out', join(EV, 'roof-fit.json')), report);
  const f1 = (v) => v.toFixed(1);
  console.log(`threshold ${threshold} (clean drops <= ${CV.maxCleanLoss} out of fold)`);
  for (const b of BUDGETS) console.log(`  budget ${b}: t ${table[b].t}, out-of-fold drops false ${f1(table[b].drop.false)}, offset ${f1(table[b].drop.offset)}, clean ${f1(table[b].drop.building)}`);
  for (const [name, m] of [['out of fold', oof.matrix], ['in sample', inSample.matrix]]) {
    console.log(`${name}: ${Object.entries(m).map(([l, v]) => `${l} drop ${f1(v.drop)} keep ${f1(v.keep)}`).join('; ')}`);
  }
  console.log(`out-of-fold false recall ${((oof.matrix.false.drop / fitInfo.labels.false) * 100).toFixed(1)} % (${f1(oof.matrix.false.drop)} of ${fitInfo.labels.false})`);
  console.log(`model -> ${opt('model', 'scripts/ms-roof-model.json')}`);
}

if (argv.includes('--fit')) fit(); // --fit may carry its own --features <file>
else if (argv.includes('--features')) features();
else die('use --features or --fit');
