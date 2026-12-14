// scripts/qr-sheet.mjs: links, committed QR files, sheet content, CLI flags.
//
// The QR check decodes the COMMITTED public/qr/*.svg files with jsQR (a dev
// dependency): the test reads each path back into pixels and decodes them.
// That proves the files a printer gets hold the link, not only that the
// generator's in-memory data does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import jsQR from 'jsqr';
import { DEFAULT_TAGS, QUIET, buildFiles, buildItems, deepLink, diffFiles, loadInputs, parseArgs, qrSvg, renderSheet } from './qr-sheet.mjs';

const SCALE = 6;
const QR_DIR = new URL('../public/qr/', import.meta.url);

function decode(svg) {
  const total = Number(/viewBox="0 0 (\d+) \d+"/.exec(svg)[1]);
  const px = total * SCALE;
  const data = new Uint8ClampedArray(px * px * 4).fill(255); // white
  const path = /<path d="([^"]+)"/.exec(svg)[1];
  for (const [, x, y, w] of path.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
    for (let yy = Number(y) * SCALE; yy < (Number(y) + 1) * SCALE; yy++) {
      for (let xx = Number(x) * SCALE; xx < (Number(x) + Number(w)) * SCALE; xx++) {
        const i = (yy * px + xx) * 4;
        data[i] = data[i + 1] = data[i + 2] = 0;
      }
    }
  }
  return jsQR(data, px, px)?.data ?? null;
}

const attr = (s) => s.replace(/&/g, '&amp;');
const TAGS = { utm_source: 'qr', utm_medium: 'print', utm_campaign: 'test-2027' };

test('deepLink matches the share.js forms and carries the tags', () => {
  assert.equal(deepLink('https://braga-3d.com', { place: 'se-braga' }), 'https://braga-3d.com/p/se-braga/');
  assert.equal(deepLink('https://braga-3d.com/', { place: 'se-braga' }, TAGS), 'https://braga-3d.com/p/se-braga/?utm_source=qr&utm_medium=print&utm_campaign=test-2027');
  assert.equal(deepLink('https://braga-3d.com', { route: 'classic-day' }, TAGS), 'https://braga-3d.com/?utm_source=qr&utm_medium=print&utm_campaign=test-2027#route=classic-day');
  assert.equal(deepLink('https://braga-3d.com', { route: 'classic-day' }), 'https://braga-3d.com/#route=classic-day');
});

test('deepLink throws on an item with neither place nor route', () => {
  assert.throws(() => deepLink('https://braga-3d.com', {}, TAGS), /place or a route/);
  assert.throws(() => deepLink('https://braga-3d.com', { place: '', route: undefined }), /place or a route/);
});

test('every committed SVG decodes to its link with the default tags, with one path and no image', async () => {
  const inputs = await loadInputs();
  const items = buildItems({ ...inputs, site: inputs.site, tags: DEFAULT_TAGS });
  const onDisk = readdirSync(QR_DIR).filter((f) => f.endsWith('.svg')).sort();
  assert.deepEqual(onDisk, items.map((i) => i.file).sort(), 'public/qr/ holds exactly one SVG per item');
  for (const it of items) {
    const svg = readFileSync(new URL(it.file, QR_DIR), 'utf8');
    assert.equal((svg.match(/<path\b/g) || []).length, 1, `${it.file}: one path`);
    assert.ok(!/<image\b/i.test(svg), `${it.file}: no image`);
    const xs = [...svg.matchAll(/M(\d+) (\d+)h(\d+)/g)];
    const total = Number(/viewBox="0 0 (\d+)/.exec(svg)[1]);
    assert.ok(xs.every(([, x, y, w]) => Number(x) >= QUIET && Number(y) >= QUIET && Number(x) + Number(w) <= total - QUIET), `${it.file}: quiet zone of ${QUIET} modules`);
    assert.equal(decode(svg), it.url, it.file);
  }
});

test('the sheet lists every landmark and route, noindex, brand red, one href per item', async () => {
  const inputs = await loadInputs();
  const items = buildItems({ ...inputs, site: inputs.site, tags: TAGS });
  assert.equal(items.length, inputs.landmarks.length + inputs.routes.length);
  assert.ok(items.every((i) => i.url.startsWith(inputs.site)));
  const html = renderSheet({ items, site: inputs.site, tags: TAGS });
  assert.match(html, /<meta name="robots" content="noindex/);
  assert.match(html, /#E3001B/);
  assert.equal((html.match(/<article class="card">/g) || []).length, items.length);
  assert.match(html, /break-inside: avoid/);
  assert.match(html, /@page \{ size: A4/);
  for (const it of items) assert.ok(html.includes(`href="${attr(it.url)}"`), `href for ${it.file}`);
});

test('the committed sheet has an href for every item with the default tags', async () => {
  const inputs = await loadInputs();
  const items = buildItems({ ...inputs, site: inputs.site, tags: DEFAULT_TAGS });
  const html = readFileSync(new URL('index.html', QR_DIR), 'utf8');
  for (const it of items) assert.ok(html.includes(`href="${attr(it.url)}"`), `href for ${it.file}`);
});

test('renderSheet escapes a name with markup', () => {
  const item = { kind: 'place', id: 'x', pt: '<b>"A&B"</b>', en: '<b>"A&B"</b>', url: 'https://e.org/p/x/?utm_source=qr&utm_medium=print', file: 'place-x.svg' };
  const html = renderSheet({ items: [item], site: 'https://e.org', tags: TAGS, cityName: '<i>City</i>' });
  assert.ok(!html.includes('<b>'), 'no raw <b>');
  assert.ok(!html.includes('<i>City'), 'city name escaped');
  assert.ok(html.includes('&lt;b&gt;&quot;A&amp;B&quot;&lt;/b&gt;'));
  assert.ok(html.includes('href="https://e.org/p/x/?utm_source=qr&amp;utm_medium=print"'));
});

test('items have unique ids and file names, and non-empty pt and en names', async () => {
  const inputs = await loadInputs();
  const items = buildItems({ ...inputs, site: inputs.site, tags: DEFAULT_TAGS });
  assert.equal(new Set(items.map((i) => i.file)).size, items.length, 'unique file names');
  assert.equal(new Set(items.map((i) => `${i.kind}:${i.id}`)).size, items.length, 'unique kind and id');
  for (const it of items) {
    assert.ok(typeof it.pt === 'string' && it.pt.trim(), `${it.file}: pt name`);
    assert.ok(typeof it.en === 'string' && it.en.trim(), `${it.file}: en name`);
  }
});

test('parseArgs: defaults, valid flags, and clear failures', () => {
  assert.deepEqual(parseArgs([]), { site: null, tags: DEFAULT_TAGS, check: false });
  assert.equal(parseArgs(['--check']).check, true);
  const a = parseArgs(['--source', 'qr2', '--medium', 'poster', '--campaign', 'btl-2027', '--site', 'https://example.org/']);
  assert.deepEqual(a.tags, { utm_source: 'qr2', utm_medium: 'poster', utm_campaign: 'btl-2027' });
  assert.equal(a.site, 'https://example.org');
  assert.equal(parseArgs(['--site', 'http://localhost:5173///']).site, 'http://localhost:5173');
  assert.equal(parseArgs(['--site', 'https://example.org/base/']).site, 'https://example.org/base');
  for (const flag of ['--source', '--medium', '--campaign']) {
    assert.throws(() => parseArgs([flag, 'a b']), new RegExp(`${flag} "a b" is not a valid tag`));
    assert.throws(() => parseArgs([flag, 'maria@example.com']), /not a valid tag/);
    assert.throws(() => parseArgs([flag, 'a'.repeat(41)]), /not a valid tag/);
    assert.throws(() => parseArgs([flag]), /needs a value/);
  }
  assert.throws(() => parseArgs(['--site', 'not a url']), /not a URL/);
  assert.throws(() => parseArgs(['--site', 'ftp://example.org']), /http or https/);
  assert.throws(() => parseArgs(['--site', 'javascript:alert(1)']), /http or https/);
  assert.throws(() => parseArgs(['--nope']), /unknown argument/);
});

test('the CLI exits non-zero with a message on a bad tag', async () => {
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync(process.execPath, [new URL('./qr-sheet.mjs', import.meta.url).pathname, '--source', 'a b'], { encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /--source "a b" is not a valid tag/);
});

test('diffFiles names a missing, a changed and an extra file', async () => {
  const inputs = await loadInputs();
  const { files } = buildFiles({ inputs, site: inputs.site, tags: DEFAULT_TAGS });
  assert.deepEqual(diffFiles(files), [], 'the committed public/qr/ is current');
  const dir = mkdtempSync(join(tmpdir(), 'qr-'));
  try {
    for (const [name, content] of files) writeFileSync(join(dir, name), content);
    assert.deepEqual(diffFiles(files, dir), []);
    writeFileSync(join(dir, 'place-se-braga.svg'), 'changed');
    writeFileSync(join(dir, 'extra.svg'), 'x');
    rmSync(join(dir, 'index.html'));
    const problems = diffFiles(files, dir);
    assert.ok(problems.some((p) => p.includes('place-se-braga.svg') && /differs/.test(p)));
    assert.ok(problems.some((p) => p.includes('extra.svg') && /not generated/.test(p)));
    assert.ok(problems.some((p) => p.includes('index.html') && /missing/.test(p)));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the /p/<id>/ share page redirect keeps location.search', () => {
  const html = readFileSync(new URL('../public/p/se-braga/index.html', import.meta.url), 'utf8');
  assert.match(html, /location\.replace\('\/' \+ location\.search \+ '#place=se-braga'/);
});

test('qrSvg writes one path and no image', () => {
  const svg = qrSvg('https://example.org/', { label: 'x' });
  assert.equal((svg.match(/<path\b/g) || []).length, 1);
  assert.ok(!/<image\b/.test(svg));
});
