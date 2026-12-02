// Pure helpers of the S4 labelled sample (docs/specs/osm-buildings-v1.md, Section 8).
// No file I/O. The CLI (ms-label-sample.mjs) loads the data and writes the files.
import { M_LAT, M_LON } from './geo-lib.mjs';

export const LABELS = ['building', 'false', 'unclear'];
export const FALSE_KINDS = ['tree', 'shadow', 'paving', 'field', 'other'];
export const UNCLEAR_KINDS = ['cloud', 'shadow', 'newbuild', 'noimage', 'other'];
export const DEFAULT_SEED = 20261201;
export const WMS = 'https://cartografia.dgterritorio.gov.pt/wms/ortos2021';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Largest remainder: n split in proportion to the sizes (object name -> size).
export function allocate(sizes, n) {
  const names = Object.keys(sizes).sort();
  const total = names.reduce((s, k) => s + sizes[k], 0);
  const out = {};
  const rem = [];
  let used = 0;
  for (const k of names) {
    const q = (n * sizes[k]) / total;
    out[k] = Math.floor(q);
    used += out[k];
    rem.push([k, q - out[k]]);
  }
  rem.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  for (let i = 0; used < n; i++, used++) out[rem[i % rem.length][0]]++;
  return out;
}

// Keep the first record of each id.
export function dedupe(records) {
  const seen = new Set();
  return records.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
}

// pop = { core: [{ id, ...}], ring: [...] }. Returns the rows (shuffled) without n/ortho.
export function drawSample(pop, n, seed = DEFAULT_SEED) {
  const rng = mulberry32(seed);
  const strata = Object.keys(pop).sort();
  const alloc = allocate(Object.fromEntries(strata.map((s) => [s, pop[s].length])), n);
  const rows = [];
  for (const s of strata) {
    const a = [...pop[s]].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
    for (let k = 0; k < alloc[s]; k++) {
      const j = k + Math.floor(rng() * (a.length - k));
      [a[k], a[j]] = [a[j], a[k]];
      rows.push({ ...a[k], stratum: s });
    }
  }
  for (let i = rows.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [rows[i], rows[j]] = [rows[j], rows[i]];
  }
  return rows;
}

export function windowOf(lat, lon, halfM = 30) {
  const dLat = halfM / M_LAT;
  const dLon = halfM / M_LON;
  return { s: lat - dLat, n: lat + dLat, w: lon - dLon, e: lon + dLon };
}

export function orthoUrl(lat, lon) {
  const b = windowOf(lat, lon);
  return `${WMS}?service=WMS&version=1.3.0&request=GetMap&layers=Ortos2021-RGB&styles=&crs=EPSG:4326&bbox=${b.s},${b.w},${b.n},${b.e}&width=480&height=480&format=image/png`;
}

// SVG point of a [lat, lon] vertex in the 480 px window.
export function svgPoint([la, lo], lat, lon) {
  const b = windowOf(lat, lon);
  return [((lo - b.w) / (b.e - b.w)) * 480, ((b.n - la) / (b.n - b.s)) * 480];
}

export function wilson(k, n, z = 1.959964) {
  if (!n) return [0, 1];
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

export function pooledRate(strata) {
  const N = strata.reduce((s, x) => s + x.N, 0);
  return strata.reduce((s, x) => s + x.N * x.rate, 0) / N;
}

const fail = (m) => { throw new Error(m); };

function checkLabelFile(name, list, ids, requireAll) {
  const seen = new Set();
  for (const r of list) {
    if (!LABELS.includes(r.label)) fail(`${name}: bad label "${r.label}" for ${r.id}`);
    if (!ids.has(r.id)) fail(`${name}: id ${r.id} is not in the sample`);
    if (seen.has(r.id)) fail(`${name}: duplicate id ${r.id}`);
    seen.add(r.id);
    if (r.label === 'false' && !r.kind) fail(`${name}: false without kind for ${r.id}`);
  }
  if (requireAll) for (const id of ids) if (!seen.has(id)) fail(`${name}: missing id ${id}`);
}

const byId = (list = []) => new Map(list.map((r) => [r.id, r]));

// The final label of a row: resolved, else the label the passes share.
export function finalLabels(sample, labels, labels2, labels3 = [], resolved = []) {
  const ids = new Set(sample.rows.map((r) => r.id));
  checkLabelFile('labels', labels, ids, true);
  // Pass 2 may re-read a subset: every false/unclear row plus a random 25 buildings.
  checkLabelFile('labels2', labels2, ids, false);
  checkLabelFile('labels3', labels3, ids, false);
  checkLabelFile('resolved', resolved, ids, false);
  const a = byId(labels), b = byId(labels2), c = byId(labels3), r = byId(resolved);
  const out = new Map();
  const review = [];
  for (const row of sample.rows) {
    const x = a.get(row.id), y = b.get(row.id), z = c.get(row.id);
    const agree = (!y || x.label === y.label) && (!z || z.label === x.label);
    if (!agree || x.label === 'false') review.push({ id: row.id, n: row.n, area_m2: row.area_m2, labels: [x.label, y?.label, z?.label].filter(Boolean) });
    const fin = r.get(row.id) || (agree ? x : null);
    if (!fin) fail(`no final label for ${row.id} (row ${row.n}): passes differ and resolved has no entry`);
    out.set(row.id, { label: fin.label, kind: fin.kind || '' });
  }
  const both = sample.rows.filter((row) => b.has(row.id));
  const agreement = both.length ? both.filter((row) => a.get(row.id).label === b.get(row.id).label).length / both.length : 0;
  return { final: out, review, agreement };
}

const count = (rows, final) => {
  const o = { building: 0, false: 0, unclear: 0 };
  for (const r of rows) o[final.get(r.id).label]++;
  return o;
};

// Score a sample. present: Set of ids still in the data (optional).
export function score(sample, labels, labels2, labels3, resolved, { present = null, tag = '', today = new Date().toISOString().slice(0, 10) } = {}) {
  const { final, review, agreement } = finalLabels(sample, labels, labels2, labels3, resolved);
  let rows = sample.rows;
  let gone = [];
  if (present) {
    gone = rows.filter((r) => !present.has(r.id)).map((r) => r.id);
    rows = rows.filter((r) => present.has(r.id));
  }
  const strata = {};
  for (const s of [...new Set(sample.rows.map((r) => r.stratum))].sort()) {
    const sr = rows.filter((r) => r.stratum === s);
    const c = count(sr, final);
    strata[s] = { n: sr.length, ...c };
  }
  const kinds = {};
  for (const r of rows) {
    const f = final.get(r.id);
    if (f.label !== 'building') kinds[`${f.label}/${f.kind}`] = (kinds[`${f.label}/${f.kind}`] || 0) + 1;
  }
  const total = count(rows, final);
  const out = { n: rows.length, ...total, strata, kinds, agreement, unclear: total.unclear, review, gone };
  if (sample.from) {
    out.census = true;
    if (tag === 'crown') {
      const labelled = rows.length;
      const rs = labelled ? (total.building + total.unclear) / labelled : 0;
      out.decision = {
        labelled, building: total.building, false: total.false, unclear: total.unclear,
        realShedRate: Math.round(rs * 1e4) / 1e4,
        perStratum: {
          core: pick(strata.core), ring: pick(strata.ring),
        },
        decision: rs <= 0.05 ? 'enforce' : 'report-only',
        date: today,
      };
    }
    return out;
  }
  const sts = [];
  for (const [s, v] of Object.entries(strata)) {
    const N = present ? (sample.pop[s] * v.n) / sample.rows.filter((r) => r.stratum === s).length : sample.pop[s];
    const den = v.false + v.building;
    const rate = den ? v.false / den : 0;
    v.N = N;
    v.rate = rate;
    v.wilson = wilson(v.false, den);
    v.worst = v.n ? (v.false + v.unclear) / v.n : 0;
    sts.push({ N, rate });
  }
  const nAll = Object.values(strata).reduce((s, v) => s + v.n, 0);
  const NAll = sts.reduce((s, x) => s + x.N, 0);
  const pr = pooledRate(sts);
  out.pooled = {
    rate: pr,
    // Wilson of the pooled rate: n_eff = sum of the n_s, k = rate * n (self-weighting sample).
    wilson: wilson(pr * nAll, nAll),
    worst: Object.values(strata).reduce((s, v, i) => s + sts[i].N * v.worst, 0) / NAll,
    n: nAll,
  };
  return out;
}

const pick = (s = { building: 0, false: 0, unclear: 0 }) => ({ building: s.building, false: s.false, unclear: s.unclear });
