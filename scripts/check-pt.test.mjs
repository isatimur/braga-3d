import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

const SCRIPT = new URL('./check-pt.mjs', import.meta.url).pathname;
const runWith = (LT_URL) => spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8', env: { ...process.env, LT_URL }, timeout: 30000 });

test('an unreachable local server exits 2 and prints the install steps', () => {
  const r = runWith('http://127.0.0.1:1');
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stdout, /not reachable/);
});

test('a non-local host is refused with exit 2, before any request', () => {
  for (const url of ['http://example.com:8081', 'http://10.0.0.5:8081', 'not a url']) {
    const r = runWith(url);
    assert.equal(r.status, 2, `${url}: ${r.stdout}${r.stderr}`);
    assert.match(r.stdout, /refused: not local/, url);
  }
});
