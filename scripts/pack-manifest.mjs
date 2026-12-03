#!/usr/bin/env node
// The offline pack manifest (docs/specs/mobile-app-v1.md, "Offline pack").
// Run from the build (vite.config.js, closeBundle) or by hand:
//
//   node scripts/pack-manifest.mjs [dist-dir] [--data-v <hash>]
//
// Lists every file of the built site that the city needs offline, with size and
// content hash, split into packs:
//
//   core        page, bundles, icons, city config, core data, tile indexes, models
//   ring        the tiles around the centre (data/tiles, data/tiles-ms)
//   photos      the small photo variants (assets/img/*.sm.webp)
//   photosFull  the full photos (optional second download)
//
// The manifest is public/pack-manifest.json in dist. Its `version` is a hash of
// every path and content hash, so two builds with the same files have the same
// version. The hash of a file is the first 24 hex digits of its SHA-256: the
// service worker stores a file under that hash, so a file that did not change
// is never fetched twice, whatever the release.
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SCHEMA = 1;
export const MANIFEST_NAME = 'pack-manifest.json';
export const PACKS = ['core', 'ring', 'photos', 'photosFull'];

export const hashBytes = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 24);

// Files that never belong in a pack: the worker itself, crawler files, share
// pages, and build-only data.
const SKIP = [
  /^(sw\.js|sw-core\.js|404\.html|robots\.txt|sitemap\.xml|favicon\.ico)$/,
  new RegExp(`^${MANIFEST_NAME.replace('.', '\\.')}$`),
  /^(og|p|route)\//,
  /(^|\/)\./,
  /^data\/(?:[^/]+\/)?(new|overrides|traced|\.cache)\//,
  /^data\/(?:[^/]+\/)?(buildings-traced|lt-exceptions)\.json$/,
];
const RING = /^data\/(?:[^/]+\/)?tiles(?:-ms)?\/(?!index\.json$)[^/]+$/;

// The pack of a path under dist (posix, no leading slash); null = not in a pack.
export function classify(rel) {
  if (SKIP.some((re) => re.test(rel))) return null;
  if (RING.test(rel)) return 'ring';
  if (/^assets\/img\//.test(rel)) return /\.sm\.webp$/.test(rel) ? 'photos' : 'photosFull';
  if (/^(index\.html|manifest\.webmanifest|icons\/|static\/|cities\/|data\/|assets\/)/.test(rel)) return 'core';
  return null;
}

function walk(dir, root, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, root, out);
    else out.push(relative(root, p).split(sep).join('/'));
  }
  return out;
}

// version: a hash of every (path, hash) pair in pack order, so it moves when any
// file in any pack changes, and stays still when none does.
export function versionOf(packs) {
  const h = createHash('sha256');
  for (const name of PACKS) for (const [p, , fh] of packs[name]?.files || []) h.update(`${name}\0${p}\0${fh}\n`);
  return h.digest('hex').slice(0, 12);
}

export function buildPackManifest(dist, { dataV = '' } = {}) {
  const packs = Object.fromEntries(PACKS.map((n) => [n, { files: [], bytes: 0, count: 0 }]));
  for (const rel of walk(dist, dist)) {
    const pack = classify(rel);
    if (!pack) continue;
    const buf = readFileSync(join(dist, rel));
    const entry = [rel, buf.length, hashBytes(buf)];
    // a .gz file may reach the page unpacked (Content-Encoding: gzip): the fourth field is the hash of the unpacked bytes
    if (rel.endsWith('.gz')) {
      try { entry.push(hashBytes(gunzipSync(buf))); } catch { /* not gzip: no alt */ }
    }
    packs[pack].files.push(entry);
    packs[pack].bytes += buf.length;
    packs[pack].count++;
  }
  return { schema: SCHEMA, version: versionOf(packs), dataV, packs };
}

export function writePackManifest(dist, opts = {}) {
  const m = buildPackManifest(dist, opts);
  writeFileSync(join(dist, MANIFEST_NAME), JSON.stringify(m));
  return m;
}

export const mb = (n) => (n / 1e6).toFixed(1);

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--data-v');
  const dataV = i >= 0 ? args.splice(i, 2)[1] : '';
  const dist = resolve(args[0] || 'dist');
  const m = writePackManifest(dist, { dataV });
  console.log(`[pack-manifest] ${dist} version ${m.version}`);
  for (const n of PACKS) console.log(`  ${n.padEnd(10)} ${String(m.packs[n].count).padStart(5)} files ${mb(m.packs[n].bytes).padStart(6)} MB`);
}
