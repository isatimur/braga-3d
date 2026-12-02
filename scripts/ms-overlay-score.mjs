#!/usr/bin/env node
// Merge and score the overlay labels (docs/specs/osm-buildings-v1.md, Section 8, "Overlay re-measure").
//   node scripts/ms-overlay-score.mjs --merge   kappa of overlay/labels-A.json and labels-B.json, list of disagreements
//   node scripts/ms-overlay-score.mjs --score   final labels (resolved-overlay.json wins, else the shared label)
//                                               -> docs/evidence/osm-buildings/overlay-score.json and overlay-labels.json
//   --tag <name> adds the suffix -<name> to every input and output file (sample-v2.json, overlay/labels-A-v2.json, ...).
//   A missing resolved file reads as []; the unresolved-dispute stop still applies.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './city-lib.mjs';
import { wilson } from './ms-label-lib.mjs';
import { kappa, overlayRates } from './ms-overlay-lib.mjs';

const EV = join(ROOT, 'docs/evidence/osm-buildings');
const tagAt = process.argv.indexOf('--tag');
const sfx = tagAt >= 0 && process.argv[tagAt + 1] ? `-${process.argv[tagAt + 1]}` : '';
const read = (f) => JSON.parse(readFileSync(join(EV, f), 'utf8'));
const readOr = (f, d) => (existsSync(join(EV, f)) ? read(f) : d);
const OVERLAY_LABELS = ['building', 'false', 'offset', 'unclear'];
const sample = read(`sample${sfx}.json`);
const A = new Map(read(`overlay/labels-A${sfx}.json`).map((r) => [r.id, r]));
const B = new Map(read(`overlay/labels-B${sfx}.json`).map((r) => [r.id, r]));
for (const r of sample.rows) if (!A.has(r.id) || !B.has(r.id)) { console.error(`row ${r.id} missing in A or B`); process.exit(1); }

const la = sample.rows.map((r) => A.get(r.id).label);
const lb = sample.rows.map((r) => B.get(r.id).label);
const agree = la.filter((x, i) => x === lb[i]).length;
const k = kappa(la, lb);
const dis = sample.rows.filter((r) => A.get(r.id).label !== B.get(r.id).label);
const pct = (v) => (v * 100).toFixed(1) + ' %';

if (process.argv.includes('--merge')) {
  console.log(`agreement ${agree}/${sample.rows.length} (${pct(agree / sample.rows.length)}), kappa ${k.toFixed(3)}; ${dis.length} disagreements`);
  for (const r of dis) console.log(`${r.id} n${r.n} ${A.get(r.id).label}/${B.get(r.id).label}`);
} else if (process.argv.includes('--score')) {
  const res = new Map(readOr(`overlay/resolved-overlay${sfx}.json`, []).map((r) => [r.id, r]));
  for (const r of dis) if (!res.has(r.id)) { console.error(`disagreement ${r.id} is not resolved`); process.exit(1); }
  const rows = sample.rows.map((r) => {
    const f = res.get(r.id) ?? A.get(r.id);
    return { id: r.id, stratum: r.stratum, label: f.label, kind: f.kind ?? '' };
  });
  for (const r of rows) if (!OVERLAY_LABELS.includes(r.label)) { console.error(`row ${r.id}: label "${r.label}" is not one of ${OVERLAY_LABELS.join(', ')}`); process.exit(1); }
  const rates = overlayRates(rows, wilson);
  const kinds = {};
  for (const r of rows) if (r.label === 'false' || r.label === 'offset') { const key = `${r.label}/${r.kind || 'other'}`; kinds[key] = (kinds[key] ?? 0) + 1; }
  const out = { v: 1, built: new Date().toISOString().slice(0, 10), sample: `sample${sfx}.json`, n: rows.length, readers: { agreement: agree / rows.length, agree, kappa: k, disagreements: dis.length }, ...rates, kinds };
  writeFileSync(join(EV, `overlay-score${sfx}.json`), JSON.stringify(out, null, 1) + '\n');
  writeFileSync(join(EV, `overlay-labels${sfx}.json`), JSON.stringify(rows, null, 1) + '\n');
  const p = rates.pooled;
  console.log(`pooled: building ${p.building}, false ${p.false}, offset ${p.offset}, unclear ${p.unclear}`);
  console.log(`false ${pct(p.false_rate)} Wilson [${pct(p.false_wilson[0])}, ${pct(p.false_wilson[1])}]; offset ${pct(p.offset_rate)} [${pct(p.offset_wilson[0])}, ${pct(p.offset_wilson[1])}]`);
  for (const [s, v] of Object.entries(rates.strata)) console.log(`${s}: n ${v.n}, false ${v.false} -> ${pct(v.false_rate)} [${pct(v.false_wilson[0])}, ${pct(v.false_wilson[1])}], offset ${v.offset} -> ${pct(v.offset_rate)}`);
  console.log('kinds', JSON.stringify(kinds));
} else {
  console.error('use --merge or --score');
  process.exit(1);
}
