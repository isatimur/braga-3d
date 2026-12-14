import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { run, collectSpeakers } from './check-pt-markers.mjs';

const SCRIPT = new URL('./check-pt-markers.mjs', import.meta.url).pathname;
const learnUrl = new URL('../data/learn.json', import.meta.url);

// a repo root with the given data files, as a file URL
function fixture(files) {
  const dir = mkdtempSync(join(tmpdir(), 'pt-markers-'));
  mkdirSync(join(dir, 'data'));
  for (const [name, doc] of Object.entries(files)) writeFileSync(join(dir, 'data', name), JSON.stringify(doc));
  return pathToFileURL(`${dir}/`);
}
const quiet = () => {};

test('the real repo data passes: exit 0 and a non-zero line count', () => {
  const r = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const m = r.stdout.match(/^(\d+) lines checked/m);
  assert.ok(m && Number(m[1]) > 0, r.stdout);
});

test('a fixture with one bad line fails, and names the line', () => {
  const root = fixture({ 'learn.json': { a: { pt: 'O pequeno-almoço.' }, b: { pt: 'O trem parte.' } } });
  const out = run({ root, log: quiet });
  assert.equal(out.seen, 2);
  assert.equal(out.fails.length, 1);
  assert.match(out.fails[0], /data\/learn\.json\.b: pt-BR "trem"/);
});

test('an excused line passes; a bad ptbr_ok fails', () => {
  const ok = fixture({ 'learn.json': { a: { pt: 'Um trem de brinquedo.', ptbr_ok: [{ rule: 'trem', reason: 'toy' }] } } });
  assert.deepEqual(run({ root: ok, log: quiet }).fails, []);
  const bad = fixture({ 'learn.json': { a: { pt: 'Olá.', ptbr_ok: [{ rule: 'trem' }] } } });
  assert.equal(run({ root: bad, log: quiet }).fails.length, 1);
});

test('a missing data/learn.json fails; a missing optional file only skips', () => {
  const none = fixture({ 'calendar.json': { a: { pt: 'Olá.' } } });
  const out = run({ root: none, log: quiet });
  assert.ok(out.fails.some((f) => f.includes('data/learn.json is missing')), out.fails.join('\n'));
  const only = fixture({ 'learn.json': { a: { pt: 'Olá.' } } });
  assert.deepEqual(run({ root: only, log: quiet }).fails, []);
});

test('zero lines seen fails', () => {
  const root = fixture({ 'learn.json': { a: { en: 'Hello' } } });
  const out = run({ root, log: quiet });
  assert.equal(out.seen, 0);
  assert.ok(out.fails.some((f) => f.includes('no pt line')));
});

test('speaker collection finds speakers in the real learn.json', () => {
  const speakers = collectSpeakers(JSON.parse(readFileSync(learnUrl, 'utf8')));
  const names = Object.keys(speakers);
  assert.ok(names.length > 0, 'no speakers');
  for (const n of names) assert.ok(speakers[n].length > 0 && speakers[n].every((l) => l.path && l.pt), n);
  assert.deepEqual(collectSpeakers(undefined), {});
});
