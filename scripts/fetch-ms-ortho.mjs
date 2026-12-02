#!/usr/bin/env node
// Imagery cache for the roof gate (docs/specs/ms-gates-v2.md, 6.1): DGT Ortofotos 2021, open WMS, CC BY 4.0.
//
//   node scripts/fetch-ms-ortho.mjs (--cells <file> | --ids <file>) [--limit N] [--delay MS] [--cache <dir>] [--dry-run]
//
//   --cells  the file written by `fetch-ms-buildings.mjs --build --roof-cells <file>` ({ cells: [{ key, n }] })
//   --ids    a sample file ({ rows: [{ ring }] }): the cells of its in-scope rows
//   cells go densest first; --limit N takes the first N.
// One request at a time, 250 ms between starts, back-off after an error, a generic User-Agent. A response
// counts only when it is a 1152 x 1152 palette PNG that decodes. Resumable: a cell whose file matches
// index.json is skipped. Exit 1 when a cell fails, or when 3 cells in a row fail (the service is unwell:
// stop and look, do not hammer it). The cache folder is gitignored: flag, then MS_ORTHO_CACHE, then
// data/.cache/ms-ortho. Nothing here is committed.
import { accessSync, constants, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statfsSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cityArg } from './city-lib.mjs';
import { USER_AGENT, toXY, wait } from './geo-lib.mjs';
import { readPngHeader, decodePng } from './png-lib.mjs';
import { WIN_PX, CELL_KEY_RE, cellOf, cellKey, inScope, parseCellKey, cellWmsUrl } from './ms-roof-lib.mjs';
import { sha1, orthoCacheDir, emptyIndex, readIndex, writeIndex, cellFile } from './ms-ortho-cache.mjs';

const args = process.argv.slice(2);
cityArg(args);
const val = (n) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : undefined;
};
const die = (m) => {
  console.error(m);
  process.exit(1);
};

const EST_MB = 1.07;
const GAP_MS = 250;
const BACKOFF_MS = [1000, 3000, 9000];
const TRIES = 3;
const STOP_AFTER_FAILS = 3;

function listCells() {
  const cellsFile = val('--cells');
  const idsFile = val('--ids');
  if (!cellsFile === !idsFile) die('give exactly one of --cells <file> or --ids <file>');
  if (cellsFile) {
    const doc = JSON.parse(readFileSync(cellsFile, 'utf8'));
    if (!Array.isArray(doc.cells)) die(`${cellsFile}: no cells[]`);
    for (const c of doc.cells) if (!CELL_KEY_RE.test(c.key)) die(`${cellsFile}: bad cell key ${c.key}`);
    return doc.cells.map((c) => ({ key: c.key, n: c.n }));
  }
  const doc = JSON.parse(readFileSync(idsFile, 'utf8'));
  const n = new Map();
  for (const r of doc.rows) {
    const xy = r.ring.map(toXY);
    if (!inScope(xy)) continue;
    const { i, j } = cellOf(xy);
    n.set(cellKey(i, j), (n.get(cellKey(i, j)) ?? 0) + 1);
  }
  return [...n.entries()]
    .map(([key, c]) => ({ key, n: c }))
    .sort((a, b) => b.n - a.n || parseCellKey(a.key).i - parseCellKey(b.key).i || parseCellKey(a.key).j - parseCellKey(b.key).j);
}

let cells = listCells();
const limit = val('--limit');
if (limit !== undefined) {
  if (!(+limit > 0)) die('--limit takes a number above 0');
  cells = cells.slice(0, +limit);
}
// --delay MS: a pause after each fetched cell (the DGT WMS refused us after
// about 100 cells sent back to back)
const delayMs = val('--delay') === undefined ? 0 : +val('--delay');
if (!(delayMs >= 0)) die('--delay takes milliseconds, 0 or more');
const dir = orthoCacheDir(val('--cache'));
const freeBytes = () => {
  mkdirSync(dir, { recursive: true });
  const s = statfsSync(dir);
  return s.bavail * s.bsize;
};

const idx0 = existsSync(join(dir, 'index.json')) ? readIndex(dir) : null;
const have = (key) => !!idx0?.files[key] && existsSync(cellFile(dir, key));
const todo = cells.filter((c) => !have(c.key));
const estBytes = todo.length * EST_MB * 1048576;
const free = freeBytes();
console.log(`cache ${dir}`);
console.log(`cells ${cells.length} (${todo.length} not in the index), estimate ${(estBytes / 1073741824).toFixed(2)} GB at ${EST_MB} MB a cell, free ${(free / 1073741824).toFixed(1)} GB`);
if (args.includes('--dry-run')) process.exit(0);
if (free < 2 * estBytes) die(`free space is under twice the estimate; stop before the first request`);
try {
  accessSync(dir, constants.W_OK);
} catch {
  die(`cache folder ${dir} is not writable`);
}

const idx = idx0 ?? emptyIndex();
// a PNG on disk that the index lacks: check and add it
for (const f of readdirSync(dir)) {
  const m = /^(-?\d+_-?\d+)\.png$/.exec(f);
  if (!m || idx.files[m[1]]) continue;
  try {
    const buf = readFileSync(join(dir, f));
    const h = readPngHeader(buf);
    if (h.w !== WIN_PX || h.h !== WIN_PX || h.depth !== 8 || h.colorType !== 3) throw new Error('wrong format');
    decodePng(buf);
    idx.files[m[1]] = { bytes: buf.length, sha1: sha1(buf) };
  } catch {
    unlinkSync(join(dir, f));
  }
}
for (const f of readdirSync(dir)) if (f.endsWith('.part')) unlinkSync(join(dir, f));

async function getCell(key) {
  const { i, j } = parseCellKey(key);
  const { url } = cellWmsUrl(i, j);
  let last = '';
  for (let t = 0; t < TRIES; t++) {
    if (t) await wait(BACKOFF_MS[t - 1]);
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(90000) });
      if (!res.ok) {
        last = `HTTP ${res.status}`;
        continue;
      }
      const type = res.headers.get('content-type') || '';
      const buf = Buffer.from(await res.arrayBuffer());
      if (!type.startsWith('image/png')) {
        last = `content type ${type}`;
        continue;
      }
      const h = readPngHeader(buf);
      if (h.w !== WIN_PX || h.h !== WIN_PX || h.depth !== 8 || h.colorType !== 3) throw new Error(`unexpected PNG ${h.w}x${h.h} depth ${h.depth} type ${h.colorType}`);
      decodePng(buf);
      return buf;
    } catch (e) {
      last = e.message;
    }
  }
  throw new Error(last);
}

const failed = [];
let done = 0;
let sinceSave = 0;
let fetchedBytes = 0;
let fetchedN = 0;
let rowFails = 0;
const save = () => {
  writeIndex(dir, idx);
  sinceSave = 0;
};
for (const c of cells) {
  done++;
  const rec = idx.files[c.key];
  const file = cellFile(dir, c.key);
  if (rec && existsSync(file) && sha1(readFileSync(file)) === rec.sha1) continue;
  try {
    const buf = await getCell(c.key);
    writeFileSync(file + '.part', buf);
    renameSync(file + '.part', file);
    idx.files[c.key] = { bytes: buf.length, sha1: sha1(buf) };
    fetchedBytes += buf.length;
    fetchedN++;
    rowFails = 0;
    console.log(`cell ${c.key} n ${c.n} ${buf.length} (${done}/${cells.length})`);
    if (++sinceSave >= 25) save();
    if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
  } catch (e) {
    failed.push({ key: c.key, why: e.message });
    rowFails++;
    console.log(`cell ${c.key} n ${c.n} FAILED ${e.message} (${done}/${cells.length})`);
    if (rowFails >= STOP_AFTER_FAILS) {
      console.log(`${rowFails} failed cells in a row: stopping, the service needs a rest`);
      break;
    }
  }
  await wait(GAP_MS);
}
save();
const total = Object.values(idx.files).reduce((s, f) => s + f.bytes, 0);
console.log(`fetched ${fetchedN} cells, mean ${fetchedN ? (fetchedBytes / fetchedN / 1048576).toFixed(2) : 0} MB, failed ${failed.length}; cache holds ${Object.keys(idx.files).length} cells, ${(total / 1048576).toFixed(0)} MB`);
if (failed.length) {
  for (const f of failed) console.log(`failed ${f.key}: ${f.why}`);
  process.exit(1);
}
