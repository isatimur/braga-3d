import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateRawSync, crc32 } from 'node:zlib';
import { writeZip } from './zip-lib.mjs';
import { buildZip, inSite, zipEntries, START_COMMAND, START_BAT, README, ROOT_DIR } from './pack-zip.mjs';

// read a zip back through its central directory
function readZip(path) {
  const b = readFileSync(path);
  const eocd = b.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const n = b.readUInt16LE(eocd + 10);
  let p = b.readUInt32LE(eocd + 16);
  const out = new Map();
  for (let i = 0; i < n; i++) {
    const method = b.readUInt16LE(p + 10);
    const crc = b.readUInt32LE(p + 16);
    const csize = b.readUInt32LE(p + 20);
    const nameLen = b.readUInt16LE(p + 28);
    const extra = b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
    const attr = b.readUInt32LE(p + 38) >>> 16;
    const off = b.readUInt32LE(p + 42);
    const name = b.toString('utf8', p + 46, p + 46 + nameLen);
    const lh = off + 30 + b.readUInt16LE(off + 26) + b.readUInt16LE(off + 28);
    const raw = b.subarray(lh, lh + csize);
    const data = method === 8 ? inflateRawSync(raw) : raw;
    assert.equal(crc32(data), crc, name);
    out.set(name, { data, mode: attr & 0o777 });
    p += 46 + nameLen + extra;
  }
  return out;
}

function tmp() {
  return mkdtempSync(join(tmpdir(), 'pz-'));
}

test('zip-lib round-trips text, binary and empty files and keeps unix modes', () => {
  const d = tmp();
  try {
    const bin = Buffer.from(Array.from({ length: 5000 }, (_, i) => (i * 7919) % 251));
    const r = writeZip(join(d, 'a.zip'), [
      { name: 'x/run.sh', data: Buffer.from('#!/bin/sh\n'.repeat(500)), mode: 0o755 },
      { name: 'x/b.bin', data: bin },
      { name: 'x/empty', data: Buffer.alloc(0) },
      { name: 'x/ünï.txt', data: Buffer.from('hi') },
    ]);
    assert.equal(r.count, 4);
    const z = readZip(join(d, 'a.zip'));
    assert.deepEqual([...z.keys()], ['x/run.sh', 'x/b.bin', 'x/empty', 'x/ünï.txt']);
    assert.equal(z.get('x/run.sh').mode, 0o755);
    assert.equal(z.get('x/b.bin').mode, 0o644);
    assert.ok(z.get('x/b.bin').data.equals(bin));
    assert.equal(z.get('x/empty').data.length, 0);
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
});

test('the site holds the pack files and leaves out share pages and the worker', () => {
  for (const p of ['index.html', 'static/a.js', 'data/buildings.json', 'assets/img/a.jpg', 'cities/braga.json', 'favicon.ico', 'privacy.html', 'sw.js', 'sw-core.js']) assert.ok(inSite(p), p);
  for (const p of ['og/a.jpg', 'p/se.html', 'route/en', 'qr/index.html', 'sitemap.xml', 'pack-manifest.json', 'braga-3d-offline.zip', '.DS_Store']) assert.ok(!inSite(p), p);
});

test('the launchers prefer python3, fall back to npx serve, and use a free port', () => {
  assert.match(START_COMMAND, /^#!\/bin\/bash/);
  assert.ok(START_COMMAND.indexOf('python3 -m http.server') < START_COMMAND.indexOf('npx --yes serve'));
  assert.match(START_COMMAND, /bind\(\('127\.0\.0\.1', 0\)\)/);
  assert.match(START_BAT, /\r\n/);
  assert.ok(START_BAT.indexOf('http.server') < START_BAT.indexOf('npx --yes serve'));
  assert.doesNotMatch(START_BAT.replace(/\r\n/g, ''), /[^\r]\n/);
  for (const text of [START_COMMAND, START_BAT, README]) assert.doesNotMatch(text, /8787|5323/);
  assert.match(README, /start\.command/);
  assert.match(README, /start\.bat/);
});

test('buildZip packs a build under one folder, launcher beside site/', () => {
  const d = tmp();
  try {
    const dist = join(d, 'dist');
    for (const [p, s] of [['index.html', '<html>'], ['static/a.js', 'x'], ['data/b.json', '{}'], ['og/a.jpg', 'no'], ['sitemap.xml', 'no']]) {
      mkdirSync(join(dist, p, '..'), { recursive: true });
      writeFileSync(join(dist, p), s);
    }
    const out = join(d, 'out.zip');
    buildZip(dist, out);
    const z = readZip(out);
    assert.deepEqual(
      [...z.keys()].sort(),
      [`${ROOT_DIR}/README.txt`, `${ROOT_DIR}/site/data/b.json`, `${ROOT_DIR}/site/index.html`, `${ROOT_DIR}/site/static/a.js`, `${ROOT_DIR}/start.bat`, `${ROOT_DIR}/start.command`].sort(),
    );
    assert.equal(z.get(`${ROOT_DIR}/start.command`).mode, 0o755);
    assert.equal(z.get(`${ROOT_DIR}/site/index.html`).data.toString(), '<html>');
    try {
      execFileSync('unzip', ['-tq', out], { stdio: 'pipe' });
    } catch (e) {
      if (e.code !== 'ENOENT') throw e; // no unzip on this machine: the read-back above is the check
    }
    assert.throws(() => buildZip(join(d, 'nowhere'), out), /npm run build/);
    assert.ok([...zipEntries(dist)].length === 6);
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
});
