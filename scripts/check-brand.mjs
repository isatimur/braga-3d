#!/usr/bin/env node
// Brand block check: cities/<id>.json "brand" has the required keys, #rrggbb
// colours and a readable primary / on-primary pair (WCAG 4.5:1). Cities
// without a brand block are skipped with a note (they fall back to the CSS
// defaults).
// Usage: node scripts/check-brand.mjs [--city braga | --all | --file <path>]
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateBrand, contrastRatio } from '../src/brand.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};

// Checks one config file. Returns the number of errors; -1 when the file is missing.
function checkFile(file, label) {
  if (!existsSync(file)) {
    console.error(`check-brand: ${label} not found`);
    return -1;
  }
  const cfg = JSON.parse(readFileSync(file, 'utf8'));
  if (!cfg.brand) {
    console.log(`check-brand: ${label} has no brand block (CSS defaults apply)`);
    return 0;
  }
  const errors = validateBrand(cfg.brand);
  if (errors.length) {
    for (const e of errors) console.error(`  ${e}`);
    console.error(`check-brand: ${label} FAILED (${errors.length})`);
    return errors.length;
  }
  const c = cfg.brand.colors;
  console.log(`check-brand: ${label} OK (primary on on_primary ${contrastRatio(c.primary, c.on_primary).toFixed(2)}:1)`);
  return 0;
}

let failed = false;
if (process.argv.includes('--all')) {
  const dir = resolve(ROOT, 'cities');
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) {
    if (checkFile(resolve(dir, f), basename(f, '.json'))) failed = true;
  }
} else if (arg('--file')) {
  const file = resolve(arg('--file'));
  if (checkFile(file, basename(file))) failed = true;
} else {
  const city = arg('--city') || 'braga';
  if (checkFile(resolve(ROOT, 'cities', `${city}.json`), city)) failed = true;
}
process.exit(failed ? 1 : 0);
