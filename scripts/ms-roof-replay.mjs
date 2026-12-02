#!/usr/bin/env node
// Replay of the frozen roof model on labelled rows (docs/specs/ms-gates-v2.md, 6.6, Sections 3 and 8). No imagery.
//
//   node scripts/ms-roof-replay.mjs [--holdout] [--features f] [--model f] [--fit-report f] [--out f]
//
// Without --holdout: the in-sample matrix of the frozen model next to the out-of-fold matrix of roof-fit.json,
// and the check against the margins of Section 8 (no PASS or FAIL). Out-of-scope and empty rows count as "kept".
// With --holdout: a plain out-of-sample count of the frozen model, the three measures of Section 3 and PASS or FAIL.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ROOT } from './city-lib.mjs';
import { checkRoofModel, roofScore, sortRows } from './ms-roof-lib.mjs';
import { wilson } from './ms-label-lib.mjs';

const argv = process.argv.slice(2);
const opt = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
};
const HOLDOUT = argv.includes('--holdout');
const EV = join(ROOT, 'docs/evidence/ms-gates-v2');
const rd = (f) => JSON.parse(readFileSync(f, 'utf8'));
const doc = rd(opt('features', join(EV, HOLDOUT ? 'roof-features-v2.json' : 'roof-features.json')));
const model = checkRoofModel(rd(opt('model', join(ROOT, 'scripts/ms-roof-model.json'))));
const rows = sortRows(doc.rows).map((r) => ({ ...r, drop: !!r.f && roofScore(model, r.f) >= model.threshold }));
const f1 = (v) => v.toFixed(1);
const pct = (v) => (v * 100).toFixed(1) + ' %';

const matrix = (list) => {
  const m = {};
  for (const r of list) {
    const c = (m[r.label] ??= { drop: 0, keep: 0 });
    c[r.drop ? 'drop' : 'keep']++;
  }
  return Object.fromEntries(Object.keys(m).sort().map((k) => [k, m[k]]));
};
const by = (keyOf) => {
  const out = {};
  for (const k of [...new Set(rows.map(keyOf))].sort()) out[k] = matrix(rows.filter((r) => keyOf(r) === k));
  return out;
};
const line = (m) => Object.entries(m).map(([l, v]) => `${l} drop ${f1(v.drop)} keep ${f1(v.keep)}`).join('; ');
const m = matrix(rows);
const out = { v: 1, mode: HOLDOUT ? 'holdout' : 'in-sample', rule: model.rule, threshold: model.threshold, rows: rows.length, outOfScope: rows.filter((r) => r.skip === 'scope').length, emptyInside: rows.filter((r) => r.skip === 'empty').length, matrix: m, byStratum: by((r) => r.stratum), byKind: by((r) => `${r.label}/${r.kind || 'other'}`) };

console.log(`${HOLDOUT ? 'holdout' : 'in-sample'}: ${rows.length} rows, ${out.outOfScope} out of scope (kept), ${out.emptyInside} empty (kept), threshold ${model.threshold}`);
console.log(`matrix: ${line(m)}`);
for (const [s, v] of Object.entries(out.byStratum)) console.log(`  ${s}: ${line(v)}`);
for (const [k, v] of Object.entries(out.byKind)) if (/^(false|offset)\//.test(k)) console.log(`  ${k}: drop ${f1(v[k.split('/')[0]].drop)} keep ${f1(v[k.split('/')[0]].keep)}`);

if (HOLDOUT) {
  const n = (l) => (m[l] ? m[l].drop + m[l].keep : 0);
  const dropped = (l) => m[l]?.drop ?? 0;
  const falseN = n('false');
  const cleanN = n('building');
  const nDrop = Object.values(m).reduce((s, v) => s + v.drop, 0);
  const wrong = dropped('false') + dropped('offset');
  const recall = falseN ? dropped('false') / falseN : 0;
  const rw = wilson(dropped('false'), falseN);
  const loss = cleanN ? dropped('building') / cleanN : 0;
  const lw = wilson(dropped('building'), cleanN);
  const prec = nDrop ? wrong / nDrop : 0;
  const ok = { recall: recall >= 0.45 && rw[0] >= 0.3, loss: loss <= 0.025 && lw[1] <= 0.06, precision: prec >= 0.9 };
  console.log(`false recall ${dropped('false')}/${falseN} = ${pct(recall)}, Wilson [${pct(rw[0])}, ${pct(rw[1])}] (need >= 45 % and lower >= 30 %): ${ok.recall ? 'ok' : 'fail'}`);
  console.log(`clean loss ${dropped('building')}/${cleanN} = ${pct(loss)}, Wilson [${pct(lw[0])}, ${pct(lw[1])}] (need <= 2.5 % and upper <= 6 %): ${ok.loss ? 'ok' : 'fail'}`);
  console.log(`wrong precision ${wrong}/${nDrop} = ${pct(prec)} (need >= 90 %): ${ok.precision ? 'ok' : 'fail'}`);
  const pass = ok.recall && ok.loss && ok.precision;
  console.log(pass ? 'PASS' : 'FAIL');
  Object.assign(out, { measures: { recall, recallWilson: rw, loss, lossWilson: lw, precision: prec }, pass });
} else {
  const fit = rd(opt('fit-report', join(EV, 'roof-fit.json')));
  const oof = fit.oof.matrix;
  console.log(`out of fold (roof-fit.json, threshold ${fit.oof.threshold}): ${line(oof)}`);
  const unclear = rows.filter((r) => r.label === 'unclear');
  console.log(`unclear (left out of the rates): ${unclear.length} rows, ${unclear.filter((r) => r.drop).length} dropped`);
  const checks = [
    ['false drops out of fold within 23 to 35 (Section 8: 29 +/- 6)', oof.false.drop >= 23 && oof.false.drop <= 35],
    ['offset drops out of fold within 2 to 10 (6 +/- 4)', oof.offset.drop >= 2 && oof.offset.drop <= 10],
    ['clean drops out of fold at most 2.0', oof.building.drop <= 2 + 1e-9],
    ['clean drops in sample at most 3', (m.building?.drop ?? 0) <= 3],
  ];
  for (const [t, ok] of checks) console.log(`  ${ok ? 'inside' : 'OUTSIDE'}: ${t}`);
  const falseN = (oof.false.drop + oof.false.keep) || 1;
  const recall = oof.false.drop / falseN;
  console.log(`STOP rule (out-of-fold false recall under 45 %, i.e. under 23.4 of 52): recall ${pct(recall)} (${f1(oof.false.drop)} of ${f1(falseN)}) -> ${recall < 0.45 ? 'STOP, report-only' : 'continue'}`);
  Object.assign(out, { oof, margins: checks.map(([t, ok]) => ({ check: t, inside: ok })), unclear: { n: unclear.length, dropped: unclear.filter((r) => r.drop).length }, outOfFoldFalseRecall: recall, stop: recall < 0.45 || checks.some(([, ok]) => !ok) });
}
const file = opt('out', join(EV, HOLDOUT ? 'roof-replay-v2.json' : 'roof-replay.json'));
mkdirSync(dirname(file), { recursive: true });
writeFileSync(file, JSON.stringify(out, null, 1) + '\n');
