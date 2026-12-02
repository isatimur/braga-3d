// Roof gate "ground-only" for the Microsoft outlines (docs/specs/ms-gates-v2.md).
// Pure: no file I/O, no fetch. The build, the cache CLI, the fit and the replay import this file.
// Grid and scope constants live here and nowhere else.
import { toXY, toLL, CITY } from './geo-lib.mjs';
import { inPoly } from './open-space.mjs';
import { shapeMetrics } from './ms-gates.mjs';
import { mulberry32 } from './ms-label-lib.mjs';

export const CELL_M = 512;
export const MARGIN_M = 32;
export const RES_M = 0.5;
export const WIN_PX = (CELL_M + 2 * MARGIN_M) / RES_M; // 1152
export const MAX_AREA_M2 = 300;
export const MAX_SPAN_M = 50;
export const LAYER = 'Ortos2021-RGB';
export const WMS_URL = 'https://cartografia.dgterritorio.gov.pt/wms/ortos2021';
export const CELL_KEY_RE = /^-?\d+_-?\d+$/;
export const FEATURES = ['exg_in', 'exg_d', 'red_in', 'red_d', 'sat_in', 'luma_in', 'grad_d', 'uni_in', 'dark_in', 'green_in', 'logA', 'C', 'E', 'V'];

const r6 = (v) => {
  const o = Math.round(v * 1e6) / 1e6;
  return o === 0 ? 0 : o;
};

// ------------------------------------------------------------ grid
export const cellKey = (i, j) => `${i}_${j}`;
export const parseCellKey = (key) => {
  if (!CELL_KEY_RE.test(key)) throw new Error(`bad cell key ${key}`);
  const [i, j] = key.split('_').map(Number);
  return { i, j };
};

function boxOfXY(xy) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of xy) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return { x0, y0, x1, y1 };
}

// the cell of an outline: the centre of its bounding box (xy = P.xy, metres from the city origin)
export function cellOf(xy) {
  const b = boxOfXY(xy);
  return { i: Math.floor((b.x0 + b.x1) / 2 / CELL_M), j: Math.floor((b.y0 + b.y1) / 2 / CELL_M) };
}

// window of a cell, grown by the margin: corners in metres
export function cellWindow(i, j) {
  return { x0: i * CELL_M - MARGIN_M, y0: j * CELL_M - MARGIN_M, x1: (i + 1) * CELL_M + MARGIN_M, y1: (j + 1) * CELL_M + MARGIN_M };
}

// pixel centre (px, py), row 0 at the top (north)
export function pixelXY(cell, px, py) {
  return [cell.x0 + (px + 0.5) * RES_M, cell.y1 - (py + 0.5) * RES_M];
}
// continuous pixel coordinates; a pixel centre maps to its integer index
export function xyPixel(cell, x, y) {
  return [(x - cell.x0) / RES_M - 0.5, (cell.y1 - y) / RES_M - 0.5];
}

export function cellWmsUrl(i, j) {
  const w = cellWindow(i, j);
  const [s, west] = toLL([w.x0, w.y0]);
  const [n, e] = toLL([w.x1, w.y1]);
  const f = (v) => v.toFixed(8);
  const bbox = `${f(s)},${f(west)},${f(n)},${f(e)}`;
  return { url: `${WMS_URL}?service=WMS&version=1.3.0&request=GetMap&layers=${LAYER}&styles=&crs=EPSG:4326&bbox=${bbox}&width=${WIN_PX}&height=${WIN_PX}&format=image/png`, bbox: { s, w: west, n, e } };
}

// ------------------------------------------------------------ scope
export function outlineArea(xy) {
  let a = 0;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) a += xy[j][0] * xy[i][1] - xy[i][0] * xy[j][1];
  return Math.abs(a / 2);
}
export function inScope(xy) {
  if (outlineArea(xy) > MAX_AREA_M2) return false;
  const b = boxOfXY(xy);
  return b.x1 - b.x0 <= MAX_SPAN_M && b.y1 - b.y0 <= MAX_SPAN_M;
}

// ------------------------------------------------------------ bands and features
const RING_NEAR = 4; // D_4 is excluded from the ring
const RING_FAR = 10;

// Pixel sets of an outline in a decoded cell: inside, inner (0.5 m erosion), ring (D_10 minus D_4).
// Pixel index = py * w + px. Returns null when no pixel centre lies inside the outline.
export function roofBands(xy, cell) {
  const w = cell.w;
  const h = cell.h;
  const b = boxOfXY(xy);
  const pxa = Math.max(0, Math.floor((b.x0 - cell.x0) / RES_M) - 1);
  const pxb = Math.min(w - 1, Math.ceil((b.x1 - cell.x0) / RES_M) + 1);
  const pya = Math.max(0, Math.floor((cell.y1 - b.y1) / RES_M) - 1);
  const pyb = Math.min(h - 1, Math.ceil((cell.y1 - b.y0) / RES_M) + 1);
  const inside = [];
  let ix0 = Infinity;
  let ix1 = -Infinity;
  let iy0 = Infinity;
  let iy1 = -Infinity;
  for (let py = pya; py <= pyb; py++) {
    for (let px = pxa; px <= pxb; px++) {
      const [x, y] = pixelXY(cell, px, py);
      if (!inPoly(x, y, xy)) continue;
      inside.push(py * w + px);
      if (px < ix0) ix0 = px;
      if (px > ix1) ix1 = px;
      if (py < iy0) iy0 = py;
      if (py > iy1) iy1 = py;
    }
  }
  if (!inside.length) return null;
  if (ix0 - RING_FAR < 0 || iy0 - RING_FAR < 0 || ix1 + RING_FAR > w - 1 || iy1 + RING_FAR > h - 1) throw new RangeError('roof band leaves the imagery window');
  const lx0 = ix0 - RING_FAR;
  const ly0 = iy0 - RING_FAR;
  const lw = ix1 - ix0 + 1 + 2 * RING_FAR;
  const lh = iy1 - iy0 + 1 + 2 * RING_FAR;
  const INF = 1e9;
  const dist = new Int32Array(lw * lh).fill(INF);
  for (const k of inside) dist[(Math.floor(k / w) - ly0) * lw + (k % w) - lx0] = 0;
  // chessboard distance, two passes with the 8-neighbourhood
  for (let y = 0; y < lh; y++) {
    for (let x = 0; x < lw; x++) {
      let d = dist[y * lw + x];
      if (x > 0 && dist[y * lw + x - 1] + 1 < d) d = dist[y * lw + x - 1] + 1;
      if (y > 0) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx >= 0 && xx < lw && dist[(y - 1) * lw + xx] + 1 < d) d = dist[(y - 1) * lw + xx] + 1;
        }
      }
      dist[y * lw + x] = d;
    }
  }
  for (let y = lh - 1; y >= 0; y--) {
    for (let x = lw - 1; x >= 0; x--) {
      let d = dist[y * lw + x];
      if (x < lw - 1 && dist[y * lw + x + 1] + 1 < d) d = dist[y * lw + x + 1] + 1;
      if (y < lh - 1) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx >= 0 && xx < lw && dist[(y + 1) * lw + xx] + 1 < d) d = dist[(y + 1) * lw + xx] + 1;
        }
      }
      dist[y * lw + x] = d;
    }
  }
  const ring = [];
  for (let y = 0; y < lh; y++) {
    for (let x = 0; x < lw; x++) {
      const d = dist[y * lw + x];
      if (d > RING_NEAR && d <= RING_FAR) ring.push((y + ly0) * w + x + lx0);
    }
  }
  const set = new Set(inside);
  const inner = inside.filter((k) => {
    const px = k % w;
    const py = (k - px) / w;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!set.has((py + dy) * w + px + dx)) return false;
    return true;
  });
  return { inside, inner: inner.length >= 3 ? inner : inside, ring };
}

// ll: [[lat, lon], ...]; xy = ll.map(toXY); cell = { rgb, w, h, x0, y1 }. Returns the 14 numbers or null.
export function roofFeatures(ll, xy, cell) {
  const bands = roofBands(xy, cell);
  if (!bands) return null;
  const { w, h, rgb } = cell;
  const lumaAt = (px, py) => {
    const k = (py * w + px) * 3;
    return 0.299 * rgb[k] + 0.587 * rgb[k + 1] + 0.114 * rgb[k + 2];
  };
  const pix = (k) => {
    const px = k % w;
    const py = (k - px) / w;
    const R = rgb[k * 3];
    const G = rgb[k * 3 + 1];
    const B = rgb[k * 3 + 2];
    const mx = Math.max(R, G, B);
    const mn = Math.min(R, G, B);
    const t = Math.max(R + G + B, 1);
    const l = lumaAt(px, py);
    const gx = px === 0 ? lumaAt(1, py) - l : px === w - 1 ? l - lumaAt(px - 1, py) : (lumaAt(px + 1, py) - lumaAt(px - 1, py)) / 2;
    const gy = py === 0 ? lumaAt(px, 1) - l : py === h - 1 ? l - lumaAt(px, py - 1) : (lumaAt(px, py + 1) - lumaAt(px, py - 1)) / 2;
    return { exg: (2 * G - R - B) / t, red: (R - G) / t, sat: mx > 0 ? (mx - mn) / mx : 0, luma: l, grad: Math.hypot(gx, gy) };
  };
  const mean = (list, key) => {
    let s = 0;
    for (const p of list) s += p[key];
    return s / list.length;
  };
  const inn = bands.inner.map(pix);
  const rng = bands.ring.map(pix);
  const exg_in = mean(inn, 'exg');
  const red_in = mean(inn, 'red');
  const grad_in = mean(inn, 'grad');
  const luma_in = mean(inn, 'luma');
  let v = 0;
  for (const p of inn) v += (p.luma - luma_in) ** 2;
  const m = shapeMetrics(ll);
  const out = {
    exg_in,
    exg_d: exg_in - mean(rng, 'exg'),
    red_in,
    red_d: red_in - mean(rng, 'red'),
    sat_in: mean(inn, 'sat'),
    luma_in,
    grad_d: grad_in - mean(rng, 'grad'),
    uni_in: Math.sqrt(v / inn.length),
    dark_in: inn.filter((p) => p.luma < 70).length / inn.length,
    green_in: inn.filter((p) => p.exg > 0.06).length / inn.length,
    logA: Math.log(m.A),
    C: m.C,
    E: Math.min(m.E, 20),
    V: m.V,
  };
  for (const k of FEATURES) out[k] = r6(out[k]);
  return out;
}

// ------------------------------------------------------------ model
export function roofScore(model, f) {
  let z = model.b;
  for (let k = 0; k < model.features.length; k++) z += (model.w[k] * (f[model.features[k]] - model.mu[k])) / model.sd[k];
  return 1 / (1 + Math.exp(-z));
}

export function checkRoofModel(model, city = CITY.id) {
  const bad = (m) => {
    throw new Error(`roof model: ${m}`);
  };
  if (!model || typeof model !== 'object') bad('not an object');
  if (!Array.isArray(model.features) || model.features.length !== FEATURES.length || model.features.some((n, i) => n !== FEATURES[i])) bad('wrong feature list or order');
  for (const key of ['mu', 'sd', 'w']) {
    if (!Array.isArray(model[key]) || model[key].length !== FEATURES.length || model[key].some((x) => !Number.isFinite(x))) bad(`${key} is not ${FEATURES.length} finite numbers`);
  }
  if (model.sd.some((x) => !(x > 0))) bad('sd must be above 0');
  if (!Number.isFinite(model.b)) bad('b is not finite');
  if (!Number.isFinite(model.threshold)) bad('threshold missing');
  const c = model.cell || {};
  if (c.size !== CELL_M || c.margin !== MARGIN_M || c.res !== RES_M) bad('cell differs from the lib constants');
  if (model.maxAreaM2 !== MAX_AREA_M2) bad('maxAreaM2 differs from MAX_AREA_M2');
  if (model.maxSpanM !== MAX_SPAN_M) bad('maxSpanM differs from MAX_SPAN_M');
  if (model.city !== city) bad(`city ${model.city} differs from ${city}`);
  return model;
}

// P = { ll, xy, traced? }. getCell(key) returns a decoded cell or null.
export function roofVerdict(P, model, getCell) {
  if (P.traced) return { status: 'skip', reason: 'traced' };
  if (!inScope(P.xy)) return { status: 'skip', reason: 'scope' };
  const { i, j } = cellOf(P.xy);
  const cell = getCell(cellKey(i, j));
  if (!cell) return { status: 'noimage' };
  const f = roofFeatures(P.ll, P.xy, cell);
  if (!f) return { status: 'skip', reason: 'empty' };
  const score = roofScore(model, f);
  return { status: score >= model.threshold ? 'drop' : 'keep', score, f };
}

// ------------------------------------------------------------ fit (rows: { id, f, y })
function solve(A, bvec) {
  const n = bvec.length;
  const M = A.map((r, i) => [...r, bvec[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) throw new Error('fit: singular system');
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / M[r][r];
  }
  return x;
}

export function fitRoof(rows, { lambda = 1, iters = 25, features = FEATURES } = {}) {
  const n = rows.length;
  const d = features.length;
  if (!n) throw new Error('fit: no rows');
  const mu = features.map((k) => rows.reduce((s, r) => s + r.f[k], 0) / n);
  const sd = features.map((k, j) => {
    const s = Math.sqrt(rows.reduce((a, r) => a + (r.f[k] - mu[j]) ** 2, 0) / n);
    return s > 0 ? s : 1;
  });
  const X = rows.map((r) => features.map((k, j) => (r.f[k] - mu[j]) / sd[j]));
  const y = rows.map((r) => r.y);
  const th = new Array(d + 1).fill(0); // w[0..d-1], b
  let last = Infinity;
  for (let it = 0; it < iters; it++) {
    const g = new Array(d + 1).fill(0);
    const H = Array.from({ length: d + 1 }, () => new Array(d + 1).fill(0));
    for (let i = 0; i < n; i++) {
      let z = th[d];
      for (let j = 0; j < d; j++) z += th[j] * X[i][j];
      const p = 1 / (1 + Math.exp(-z));
      const s = p * (1 - p);
      const xi = [...X[i], 1];
      for (let a = 0; a <= d; a++) {
        g[a] += (p - y[i]) * xi[a];
        for (let b2 = a; b2 <= d; b2++) H[a][b2] += s * xi[a] * xi[b2];
      }
    }
    for (let a = 0; a <= d; a++) for (let b2 = 0; b2 < a; b2++) H[a][b2] = H[b2][a];
    for (let j = 0; j < d; j++) {
      g[j] += lambda * th[j];
      H[j][j] += lambda;
    }
    const step = solve(H, g);
    last = 0;
    for (let a = 0; a <= d; a++) {
      th[a] -= step[a];
      last = Math.max(last, Math.abs(step[a]));
    }
  }
  if (!(last <= 1e-6)) throw new Error(`fit: Newton did not converge (last step ${last})`);
  return { features: [...features], mu: mu.map(r6), sd: sd.map(r6), w: th.slice(0, d).map(r6), b: r6(th[d]) };
}

export const sortRows = (rows) => [...rows].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

// Fold of every row, per repeat: folds[r][i] for the rows sorted by id.
export function cvFolds(n, { repeats = 20, folds = 5, seed = 20261202 } = {}) {
  const out = [];
  for (let r = 0; r < repeats; r++) {
    const rng = mulberry32(seed + r);
    const idx = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    const f = new Array(n);
    idx.forEach((row, p) => {
      f[row] = p % folds;
    });
    out.push(f);
  }
  return out;
}

// scores[r][i]: out-of-fold score of row i (rows sorted by id) in repeat r
export function crossValidate(rows, { repeats = 20, folds = 5, seed = 20261202, lambda = 1, iters = 25 } = {}) {
  const R = sortRows(rows);
  const fo = cvFolds(R.length, { repeats, folds, seed });
  return fo.map((f) => {
    const sc = new Array(R.length);
    for (let k = 0; k < folds; k++) {
      const model = fitRoof(R.filter((_, i) => f[i] !== k), { lambda, iters });
      R.forEach((row, i) => {
        if (f[i] === k) sc[i] = roofScore(model, row.f);
      });
    }
    return sc;
  });
}

// number of repeats in which row i scores at least t
const dropCount = (scores, i, t) => {
  let c = 0;
  for (const s of scores) if (s[i] >= t) c++;
  return c;
};

export function pickThreshold(scores, clean, maxCleanLoss) {
  const R = scores.length;
  for (let k = 1; k <= 999; k++) {
    const t = k / 1000;
    let n = 0;
    for (let i = 0; i < clean.length; i++) if (clean[i]) n += dropCount(scores, i, t);
    if (n / R <= maxCleanLoss + 1e-9) return t;
  }
  throw new Error(`pickThreshold: no threshold up to 0.999 keeps the clean drops at ${maxCleanLoss} or fewer`);
}

export function dropMatrix(scores, labels, t) {
  const R = scores.length;
  const sums = {};
  const ns = {};
  labels.forEach((lab, i) => {
    sums[lab] = (sums[lab] ?? 0) + dropCount(scores, i, t);
    ns[lab] = (ns[lab] ?? 0) + 1;
  });
  const out = {};
  for (const lab of Object.keys(ns).sort()) {
    const drop = sums[lab] / R;
    out[lab] = { drop: r6(drop), keep: r6(ns[lab] - drop) };
  }
  return out;
}

// the "drop" cell of the clean rows at t, the same quantity as pickThreshold tests
export function cleanDrops(scores, clean, t) {
  let n = 0;
  for (let i = 0; i < clean.length; i++) if (clean[i]) n += dropCount(scores, i, t);
  return n / scores.length;
}
