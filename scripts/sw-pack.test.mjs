import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/sw-core.js';

const c = globalThis.swCore;
const enc = (s) => new TextEncoder().encode(s);
const O = 'https://braga-3d.com/';

// a manifest of real bytes, so the engine checks real hashes
async function manifestOf(files) {
  const packs = {};
  const bodies = {};
  for (const [pack, path, text] of files) {
    const bytes = enc(text);
    const hash = await c.hashOfBytes(bytes);
    (packs[pack] ||= { files: [], bytes: 0, count: 0 });
    packs[pack].files.push([path, bytes.length, hash]);
    packs[pack].bytes += bytes.length;
    packs[pack].count++;
    bodies[path] = bytes;
  }
  return { manifest: { schema: 1, version: 'v1', dataV: 'dv1', packs }, bodies };
}
const ok = (bytes) => new Response(bytes);

test('contentTypeOf answers from the extension', () => {
  assert.equal(c.contentTypeOf('data/a.json'), 'application/json');
  assert.equal(c.contentTypeOf('data/a.json?v=1'), 'application/json');
  assert.equal(c.contentTypeOf('assets/x.glb'), 'model/gltf-binary');
  assert.equal(c.contentTypeOf('assets/img/a.sm.webp'), 'image/webp');
  assert.equal(c.contentTypeOf('data/buildings.bin.gz'), 'application/gzip');
  assert.equal(c.contentTypeOf('x.unknown'), 'application/octet-stream');
});

test('planDownload skips cached hashes and fetches one file per hash', async () => {
  const { manifest } = await manifestOf([
    ['core', 'data/a.json', 'AAAA'],
    ['core', 'data/b.json', 'BBBB'],
    ['ring', 'data/tiles/1.json', 'AAAA'], // same bytes as a.json
    ['ring', 'data/tiles/2.json', 'CCCC'],
  ]);
  const all = c.planDownload(manifest, ['core', 'ring'], new Set());
  assert.equal(all.count, 3);
  assert.equal(all.totalCount, 4);
  assert.equal(all.bytes, 12);
  const a = manifest.packs.core.files[0][2];
  const part = c.planDownload(manifest, ['core', 'ring'], new Set([a]));
  assert.deepEqual(part.todo.map((f) => f.path), ['data/b.json', 'data/tiles/2.json']);
  const none = c.planDownload(manifest, ['core', 'ring'], new Set(manifest.packs.core.files.concat(manifest.packs.ring.files).map((f) => f[2])));
  assert.equal(none.count, 0);
  assert.equal(c.sizeOf(manifest, ['core']).bytes, 8);
});

test('a new release plans only the changed files', async () => {
  const v1 = await manifestOf([['core', 'a.json', 'one'], ['core', 'b.json', 'two'], ['ring', 't/1.json', 'tile']]);
  const v2 = await manifestOf([['core', 'a.json', 'one'], ['core', 'b.json', 'TWO!'], ['ring', 't/1.json', 'tile']]);
  const have = new Set(c.filesOf(v1.manifest, ['core', 'ring']).map((f) => f.hash));
  const plan = c.planDownload(v2.manifest, ['core', 'ring'], have);
  assert.deepEqual(plan.todo.map((f) => f.path), ['b.json']);
});

test('state: nextState, packHashFor, withoutPacks, orphanHashes', async () => {
  const { manifest } = await manifestOf([['core', 'data/a.json', 'AAAA'], ['core', 'static/x.js', 'XXXX'], ['ring', 'data/tiles/1.json', 'TTTT']]);
  const s1 = c.nextState(null, manifest, ['core']);
  assert.deepEqual(s1.installed, ['core']);
  assert.equal(s1.dataV, 'dv1');
  assert.equal(c.packHashFor(s1, 'data/tiles/1.json', null), null); // ring not installed
  const s2 = c.nextState(s1, manifest, ['ring']);
  assert.deepEqual(s2.installed, ['core', 'ring']);
  const ha = manifest.packs.core.files[0][2];
  assert.equal(c.packHashFor(s2, 'data/a.json', 'dv1'), ha);
  assert.equal(c.packHashFor(s2, 'data/a.json', null), ha);
  // data of a newer release must not be answered with the old pack
  assert.equal(c.packHashFor(s2, 'data/a.json', 'dv2'), null);
  // static and assets carry no ?v=: the pack answers
  assert.ok(c.packHashFor(s2, 'static/x.js', 'whatever'));
  assert.equal(c.packHashFor(null, 'data/a.json', null), null);
  const s3 = c.withoutPacks(s2, ['ring']);
  assert.deepEqual(s3.installed, ['core']);
  assert.equal(c.packHashFor(s3, 'data/tiles/1.json', null), null);
  assert.ok(c.packHashFor(s3, 'data/a.json', null));
  assert.equal(c.withoutPacks(s3, ['core']), null);
  assert.deepEqual(c.orphanHashes(['old', ha, '_state'], s3), ['old']);
});

test('runDownload stores every file, checks hashes and reports progress up to the total', async () => {
  const { manifest, bodies } = await manifestOf([['core', 'a', 'hello'], ['core', 'b', 'world!!'], ['ring', 'c', 'tile-bytes']]);
  const have = new Set();
  const plan = c.planDownload(manifest, ['core', 'ring'], have);
  const stored = new Map();
  const seen = [];
  const out = await c.runDownload({
    todo: plan.todo,
    concurrency: 2,
    fetchFile: async (f) => ok(bodies[f.path]),
    store: async (f, bytes) => stored.set(f.hash, bytes),
    onProgress: (p) => seen.push(p.bytes),
  });
  assert.equal(out.complete, true);
  assert.equal(stored.size, 3);
  assert.equal(seen.at(-1), plan.bytes);
  assert.deepEqual(seen, [...seen].sort((a, b) => a - b));
});

test('resume: a paused run keeps its files and the next run fetches only the rest', async () => {
  const files = [];
  for (let i = 0; i < 8; i++) files.push(['ring', `t/${i}.json`, `tile number ${i} ${'x'.repeat(i)}`]);
  const { manifest, bodies } = await manifestOf(files);
  const stored = new Map();
  const ctl = new AbortController();
  const fetched = [];
  const run = (signal, limit) =>
    c.runDownload({
      todo: c.planDownload(manifest, ['ring'], new Set(stored.keys())).todo,
      concurrency: 1,
      signal,
      fetchFile: async (f) => {
        fetched.push(f.path);
        return ok(bodies[f.path]);
      },
      store: async (f, bytes) => {
        stored.set(f.hash, bytes);
        if (limit && stored.size >= limit) ctl.abort();
      },
    });
  const first = await run(ctl.signal, 3);
  assert.equal(first.aborted, true);
  assert.equal(first.complete, false);
  assert.ok(stored.size >= 3 && stored.size < 8, `stored ${stored.size}`);
  const before = fetched.length;
  const second = await run(undefined, 0);
  assert.equal(second.complete, true);
  assert.equal(stored.size, 8);
  assert.equal(fetched.length - before, 8 - first.done, 'only the missing files came back');
});

test('a wrong hash is fetched again with attempt 1, then counted as failed', async () => {
  const { manifest, bodies } = await manifestOf([['core', 'a', 'good bytes']]);
  const plan = c.planDownload(manifest, ['core'], new Set());
  const attempts = [];
  const stored = new Map();
  let out = await c.runDownload({
    todo: plan.todo,
    fetchFile: async (f, attempt) => {
      attempts.push(attempt);
      return ok(attempt === 0 ? enc('stale CDN copy') : bodies[f.path]);
    },
    store: async (f, b) => stored.set(f.hash, b),
  });
  assert.deepEqual(attempts, [0, 1]);
  assert.equal(out.complete, true);
  out = await c.runDownload({ todo: plan.todo, retries: 1, fetchFile: async () => ok(enc('always wrong')), store: async () => {} });
  assert.equal(out.complete, false);
  assert.equal(out.failed.length, 1);
  assert.match(out.failed[0].error, /hash mismatch/);
});

test('three failures in a row stop the run: a dead line loses nothing', async () => {
  const { manifest } = await manifestOf(Array.from({ length: 10 }, (_, i) => ['ring', `t/${i}`, `tile ${i}`]));
  const plan = c.planDownload(manifest, ['ring'], new Set());
  let calls = 0;
  const out = await c.runDownload({
    todo: plan.todo,
    concurrency: 1,
    retries: 0,
    fetchFile: async () => {
      calls++;
      throw new TypeError('Failed to fetch');
    },
    store: async () => {},
  });
  assert.equal(out.dead, true);
  assert.equal(out.complete, false);
  assert.equal(calls, 3);
});

// A minimal Cache stand-in for the cache-backed helpers.
function fakeCache() {
  const m = new Map();
  return {
    put: async (k, r) => m.set(typeof k === 'string' ? k : k.url, r),
    match: async (k) => m.get(typeof k === 'string' ? k : k.url)?.clone(),
    delete: async (k) => m.delete(typeof k === 'string' ? k : k.url),
    keys: async () => [...m.keys()].map((url) => ({ url })),
  };
}

test('the pack cache stores files under their hash with a type, and keeps state apart', async () => {
  const cache = fakeCache();
  const { manifest, bodies } = await manifestOf([['core', 'data/a.json', '{"a":1}']]);
  const f = c.filesOf(manifest, ['core'])[0];
  await c.storeFile(cache, O, f, bodies['data/a.json']);
  const hit = await cache.match(c.packKey(O, f.hash));
  assert.equal(hit.headers.get('content-type'), 'application/json');
  assert.deepEqual(await hit.json(), { a: 1 });
  assert.equal(await c.readState(cache, O), null);
  await c.writeState(cache, O, c.nextState(null, manifest, ['core']));
  assert.equal((await c.readState(cache, O)).version, 'v1');
  assert.deepEqual((await c.cachedHashes(cache, O)).sort(), ['_state', f.hash].sort());
  await c.writeState(cache, O, null);
  assert.equal(await c.readState(cache, O), null);
});
