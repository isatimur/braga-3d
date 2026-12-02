// The imagery cache of the roof gate (docs/specs/ms-gates-v2.md, 6.1): folder choice, index and cell loading.
// Shared by the fetch tool, the fit and the build. The folder is gitignored and holds no tracked file.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { cachePath } from './geo-lib.mjs';
import { decodePng } from './png-lib.mjs';
import { CELL_M, MARGIN_M, RES_M, LAYER, CELL_KEY_RE } from './ms-roof-lib.mjs';
import { cellWindow, parseCellKey } from './ms-roof-lib.mjs';

export const sha1 = (buf) => createHash('sha1').update(buf).digest('hex');

// The flag, then MS_ORTHO_CACHE, then data/.cache/ms-ortho.
export const orthoCacheDir = (flag, env = process.env) => flag || env.MS_ORTHO_CACHE || cachePath('ms-ortho');

export const emptyIndex = () => ({ v: 1, layer: LAYER, cell: CELL_M, margin: MARGIN_M, res: RES_M, files: {} });

export function readIndex(dir) {
  const file = join(dir, 'index.json');
  if (!existsSync(file)) return null;
  const idx = JSON.parse(readFileSync(file, 'utf8'));
  if (idx.v !== 1 || idx.cell !== CELL_M || idx.margin !== MARGIN_M || idx.res !== RES_M) throw new Error(`${file}: index of another grid`);
  return idx;
}

export function writeIndex(dir, idx) {
  const file = join(dir, 'index.json');
  const sorted = { ...idx, files: Object.fromEntries(Object.keys(idx.files).sort().map((k) => [k, idx.files[k]])) };
  writeFileSync(file + '.tmp', JSON.stringify(sorted, null, 1) + '\n');
  renameSync(file + '.tmp', file);
}

export const cellFile = (dir, key) => {
  if (!CELL_KEY_RE.test(key)) throw new Error(`bad cell key ${key}`);
  return join(dir, `${key}.png`);
};

// A loader for the build and the fit: reads the cell, checks its sha1 against the index, decodes it.
// Returns null when the index lacks the cell or the file is gone. Throws on a hash mismatch.
export function makeCellLoader(dir, idx) {
  return (key) => {
    const rec = idx.files[key];
    const file = cellFile(dir, key);
    if (!rec || !existsSync(file)) return null;
    const buf = readFileSync(file);
    if (sha1(buf) !== rec.sha1) throw new Error(`${file}: sha1 differs from index.json; delete the cell and fetch it again`);
    const png = decodePng(buf);
    const { i, j } = parseCellKey(key);
    const w = cellWindow(i, j);
    return { rgb: png.rgb, w: png.w, h: png.h, x0: w.x0, y1: w.y1 };
  };
}
