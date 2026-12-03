import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { classify, buildPackManifest, hashBytes, versionOf, PACKS } from './pack-manifest.mjs';

test('classify puts each path in one pack', () => {
  assert.equal(classify('index.html'), 'core');
  assert.equal(classify('static/index-abc.js'), 'core');
  assert.equal(classify('data/buildings.json'), 'core');
  assert.equal(classify('data/CREDITS.md'), 'core');
  assert.equal(classify('data/tiles/index.json'), 'core');
  assert.equal(classify('data/tiles-ms/index.json'), 'core');
  assert.equal(classify('data/tiles/3_4.json'), 'ring');
  assert.equal(classify('data/tiles-ms/3_4.json'), 'ring');
  assert.equal(classify('data/porto/tiles/3_4.json'), 'ring');
  assert.equal(classify('assets/img/se-braga.sm.webp'), 'photos');
  assert.equal(classify('assets/img/se-braga.jpg'), 'photosFull');
  assert.equal(classify('assets/characters/3d/heroi.glb'), 'core');
  assert.equal(classify('cities/braga.json'), 'core');
  assert.equal(classify('icons/icon-192.png'), 'core');
});

test('a .gz file carries the hash of its unpacked bytes as a fourth field', async () => {
  const { gzipSync } = await import('node:zlib');
  const dir = mkdtempSync(join(tmpdir(), 'pm-gz-'));
  try {
    mkdirSync(join(dir, 'data'), { recursive: true });
    writeFileSync(join(dir, 'data/b.bin.gz'), gzipSync(Buffer.from('hello')));
    const f = buildPackManifest(dir).packs.core.files.find((x) => x[0] === 'data/b.bin.gz');
    assert.equal(f[3], hashBytes(Buffer.from('hello')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('classify leaves out the worker, share pages and build-only data', () => {
  for (const p of ['sw.js', 'sw-core.js', 'pack-manifest.json', 'robots.txt', 'sitemap.xml', 'p/se.html', 'route/x.html', 'og/a.png', 'data/new/x.json', 'data/traced/a.json', 'data/overrides/b.json', 'data/lt-exceptions.json', 'data/buildings-traced.json', 'data/.cache/x', 'unknown/file.txt']) {
    assert.equal(classify(p), null, p);
  }
});

function site() {
  const d = mkdtempSync(join(tmpdir(), 'pack-'));
  const put = (p, s) => {
    mkdirSync(join(d, p, '..'), { recursive: true });
    writeFileSync(join(d, p), s);
  };
  put('index.html', '<html>');
  put('static/a.js', 'aaa');
  put('data/b.json', '{"b":1}');
  put('data/tiles/index.json', '[]');
  put('data/tiles/1_1.json', '{"t":1}');
  put('assets/img/x.jpg', 'jpegbytes');
  put('assets/img/x.sm.webp', 'webp');
  put('sw.js', 'worker');
  return { d, put };
}

test('the manifest lists size and hash per pack and counts them', () => {
  const { d } = site();
  try {
    const m = buildPackManifest(d, { dataV: 'abc' });
    assert.equal(m.schema, 1);
    assert.equal(m.dataV, 'abc');
    assert.deepEqual(Object.keys(m.packs), PACKS);
    assert.deepEqual(m.packs.core.files.map((f) => f[0]), ['data/b.json', 'data/tiles/index.json', 'index.html', 'static/a.js']);
    assert.deepEqual(m.packs.ring.files.map((f) => f[0]), ['data/tiles/1_1.json']);
    assert.deepEqual(m.packs.photos.files.map((f) => f[0]), ['assets/img/x.sm.webp']);
    assert.deepEqual(m.packs.photosFull.files.map((f) => f[0]), ['assets/img/x.jpg']);
    const b = m.packs.core.files.find((f) => f[0] === 'data/b.json');
    assert.equal(b[1], 7);
    assert.equal(b[2], hashBytes(Buffer.from('{"b":1}')));
    assert.equal(b[2].length, 24);
    for (const n of PACKS) {
      assert.equal(m.packs[n].count, m.packs[n].files.length);
      assert.equal(m.packs[n].bytes, m.packs[n].files.reduce((a, f) => a + f[1], 0));
    }
  } finally {
    rmSync(d, { recursive: true });
  }
});

test('the version holds for the same files and moves when one byte changes', () => {
  const { d, put } = site();
  try {
    const a = buildPackManifest(d).version;
    assert.equal(buildPackManifest(d).version, a);
    put('data/tiles/1_1.json', '{"t":2}');
    const b = buildPackManifest(d).version;
    assert.notEqual(a, b);
    put('sw.js', 'another worker'); // not in a pack: no new version
    assert.equal(buildPackManifest(d).version, b);
    assert.equal(versionOf({ core: { files: [] } }), versionOf({}));
  } finally {
    rmSync(d, { recursive: true });
  }
});
