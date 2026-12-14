#!/usr/bin/env node
// Write the review page for a native pt-PT reviewer (docs/learn-review.md).
//
//   npm run learn:review-export [-- --out output/learn-review/2026-12-14.html]
//
// One self-contained HTML file, outside public/ (output/ is gitignored).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRows, fingerprint, walkLines } from './learn-review-lib.mjs';
import { renderHtml } from './learn-review-page.mjs';

const root = new URL('../', import.meta.url);
const args = process.argv.slice(2);
const at = args.indexOf('--out');
const today = new Date().toISOString().slice(0, 10);
const out = resolve(at >= 0 ? args[at + 1] : fileURLToPath(new URL(`output/learn-review/${today}.html`, root)));

const data = JSON.parse(readFileSync(new URL('data/learn.json', root), 'utf8'));
const rows = buildRows(data);
const fp = fingerprint(walkLines(data));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, renderHtml(rows, { fingerprint: fp, exported_on: today }));
console.log(`learn-review-export: ${rows.length} lines (fingerprint ${fp}) -> ${out}`);
