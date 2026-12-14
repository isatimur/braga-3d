import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateBrand, contrastRatio, luminance, brandVars, brandName, applyBrand } from '../src/brand.js';

const good = () => ({
  name: { pt: 'Teste', en: 'Test', ru: 'Тест' },
  colors: { primary: '#0b7a75', primary_press: '#085c58', on_primary: '#ffffff', accent: '#124e5f' },
  logo: { type: 'builtin', mark: 'T' },
});

test('contrast: black on white is 21:1, same colour is 1:1', () => {
  assert.equal(luminance('#ffffff'), 1);
  assert.ok(Math.abs(contrastRatio('#000000', '#ffffff') - 21) < 1e-9);
  assert.equal(contrastRatio('#e3001b', '#e3001b'), 1);
});

test('contrast: Braga red with white passes 4.5:1', () => {
  assert.ok(contrastRatio('#e3001b', '#ffffff') >= 4.5);
});

test('a complete block is valid', () => {
  assert.deepEqual(validateBrand(good()), []);
});

test('the Braga config brand block is valid', () => {
  const cfg = JSON.parse(readFileSync(new URL('../cities/braga.json', import.meta.url), 'utf8'));
  assert.deepEqual(validateBrand(cfg.brand), []);
});

test('missing block, name, colours and logo are reported', () => {
  assert.deepEqual(validateBrand(undefined), ['brand: missing']);
  const b = good();
  delete b.name.ru;
  delete b.colors.accent;
  delete b.logo;
  const errors = validateBrand(b);
  assert.ok(errors.some((e) => e.includes('brand.name.ru')));
  assert.ok(errors.some((e) => e.includes('brand.colors.accent: required')));
  assert.ok(errors.some((e) => e.includes('brand.logo: required')));
});

test('bad hex formats are reported', () => {
  for (const bad of ['red', '#fff', '#12345g', 'e3001b', '#e3001b80']) {
    const b = good();
    b.colors.primary = bad;
    assert.ok(validateBrand(b).some((e) => e.includes('brand.colors.primary')), bad);
  }
});

test('low contrast of on_primary on primary fails alone', () => {
  const b = good();
  b.colors.primary = '#f2efea';
  const errors = validateBrand(b);
  assert.equal(errors.length, 1);
  assert.ok(errors[0].includes('on primary'));
});

test('low contrast of on_primary on primary_press fails alone', () => {
  const b = good();
  b.colors.primary_press = '#f2efea';
  const errors = validateBrand(b);
  assert.equal(errors.length, 1);
  assert.ok(errors[0].includes('on primary_press'));
});

test('contrast boundary near 4.5:1', () => {
  // #767676 on white is 4.54:1 (pass); #777777 is 4.48:1 (fail).
  const pass = good();
  pass.colors.primary = '#767676';
  assert.deepEqual(validateBrand(pass), []);
  const fail = good();
  fail.colors.primary = '#777777';
  assert.equal(validateBrand(fail).length, 1);
});

test('white text on deep and accent needs 4.5:1', () => {
  for (const k of ['deep', 'accent']) {
    const b = good();
    b.colors[k] = '#f2efea';
    assert.ok(validateBrand(b).some((e) => e.includes(`white text on ${k}`)), k);
  }
  const ok = good();
  ok.colors.deep = '#521424';
  assert.deepEqual(validateBrand(ok), []);
});

test('logo.src rejects protocol-relative, other schemes and breakout characters', () => {
  const bad = ['//evil.com/x.svg', 'javascript:alert(1)', 'data:image/svg+xml,x', '/a"b.svg', "/a'b.svg", '/a)b.svg', '/a(b.svg', '/a b.svg', '/a\tb.svg', '/a\\b.svg', '/a<b>.svg', 'http://x.pt/a.svg', 'logo.svg', undefined];
  for (const src of bad) {
    const b = good();
    b.logo = { type: 'image', src };
    assert.ok(validateBrand(b).some((e) => e.includes('brand.logo.src')), String(src));
  }
  for (const src of ['/brand/logo.svg', 'https://cdn.example.pt/logo.svg']) {
    const b = good();
    b.logo = { type: 'image', src };
    assert.deepEqual(validateBrand(b), [], src);
  }
});

test('domain must be https host without a path', () => {
  for (const d of ['http://x.pt', 'https://x.pt/', 'x.pt', 'https://x.pt/a']) {
    const b = good();
    b.domain = d;
    assert.ok(validateBrand(b).some((e) => e.includes('brand.domain')), d);
  }
});

test('bad hex on optional colours is reported', () => {
  for (const k of ['deep', 'highlight', 'paper', 'mist']) {
    const b = good();
    b.colors[k] = 'teal';
    assert.ok(validateBrand(b).some((e) => e.includes(`brand.colors.${k}`)), k);
  }
});

test('missing colors object, long logo mark and non-array links are reported', () => {
  const a = good();
  delete a.colors;
  assert.ok(validateBrand(a).some((e) => e.includes('brand.colors: required')));
  const m = good();
  m.logo.mark = 'ABC';
  assert.ok(validateBrand(m).some((e) => e.includes('brand.logo.mark')));
  const l = good();
  l.links = 'https://x.pt';
  assert.ok(validateBrand(l).some((e) => e.includes('brand.links: must be a list')));
});

test('brandVars gives deep, paper and mist; an invalid primary gives an empty rgb', () => {
  const v = brandVars({ ...good(), colors: { ...good().colors, deep: '#521424', paper: '#ffffff', mist: '#f2efea' } });
  assert.equal(v['--brand-deep-rgb'], '82, 20, 36');
  assert.equal(v['--brand-paper'], '#ffffff');
  assert.equal(v['--brand-mist'], '#f2efea');
  assert.equal(brandVars({ colors: { primary: 'nope' } })['--brand-primary-rgb'], '');
  assert.deepEqual(brandVars(undefined), {});
});

// A minimal fake DOM: just what applyBrand touches.
function fakeDocument() {
  const props = {};
  const meta = { content: 'x', setAttribute(k, v) { this[k] = v; } };
  const mark = { textContent: 'B' };
  const credits = {
    children: [],
    append(...n) { this.children.push(...n); },
  };
  const doc = {
    documentElement: { style: { setProperty: (k, v) => { props[k] = v; } } },
    querySelector: (sel) => ({ 'meta[name="theme-color"]': meta, '.brand-tile > span': mark }[sel] || null),
    getElementById: (id) => (id === 'attribution' ? credits : null),
    createElement: () => ({ textContent: '' }),
  };
  return { doc, props, meta, mark, credits };
}

async function withDocument(doc, fn) {
  const prev = globalThis.document;
  if (doc) globalThis.document = doc;
  else delete globalThis.document;
  try { return await fn(); } finally { if (prev === undefined) delete globalThis.document; else globalThis.document = prev; }
}

test('applyBrand sets CSS vars, theme-color, tile mark and https links', async () => {
  const f = fakeDocument();
  const brand = {
    ...good(),
    logo: { type: 'builtin', mark: 'T' },
    links: [
      { href: 'https://a.pt', label: { pt: 'A pt', en: 'A en', ru: 'A ru' } },
      { href: 'https://b.pt', label: { pt: '', en: 'B en', ru: 'B ru' } },
      { href: 'javascript:alert(1)', label: { pt: 'X', en: 'X', ru: 'X' } },
    ],
  };
  await withDocument(f.doc, () => applyBrand(brand, 'pt'));
  assert.equal(f.props['--brand-primary'], '#0b7a75');
  assert.equal(f.meta.content, '#0b7a75');
  assert.equal(f.mark.textContent, 'T');
  const anchors = f.credits.children.filter((n) => typeof n === 'object');
  assert.equal(anchors.length, 2);
  assert.equal(anchors[0].href, 'https://a.pt');
  assert.equal(anchors[0].target, '_blank');
  assert.equal(anchors[0].rel, 'noopener noreferrer');
  assert.equal(anchors[0].textContent, 'A pt');
  assert.equal(anchors[1].textContent, 'B en');
});

test('applyBrand clears the mark text for an image logo', async () => {
  const f = fakeDocument();
  await withDocument(f.doc, () => applyBrand({ ...good(), logo: { type: 'image', src: '/b.svg' } }, 'en'));
  assert.equal(f.mark.textContent, '');
  assert.equal(f.props['--brand-logo'], 'url("/b.svg")');
});

test('applyBrand is a no-op without a brand or a document', async () => {
  const f = fakeDocument();
  await withDocument(f.doc, () => applyBrand(undefined, 'en'));
  assert.deepEqual(f.props, {});
  assert.equal(f.meta.content, 'x');
  await withDocument(null, () => applyBrand(good(), 'en'));
});

// CLI: scripts/check-brand.mjs
const CLI = fileURLToPath(new URL('./check-brand.mjs', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
function tmpConfig(cfg) {
  const dir = mkdtempSync(join(tmpdir(), 'brand-'));
  const file = join(dir, 'city.json');
  writeFileSync(file, JSON.stringify(cfg));
  return file;
}

test('CLI: exit 0 for a city with no brand block', () => {
  const r = run('--file', tmpConfig({ id: 'x' }));
  assert.equal(r.status, 0);
  assert.ok(r.stdout.includes('no brand block'));
});

test('CLI: exit 0 for a valid block', () => {
  assert.equal(run('--file', tmpConfig({ brand: good() })).status, 0);
});

test('CLI: exit 1 on validation errors', () => {
  const b = good();
  delete b.name.ru;
  const r = run('--file', tmpConfig({ brand: b }));
  assert.equal(r.status, 1);
  assert.ok(r.stderr.includes('brand.name.ru'));
});

test('CLI: exit 1 on a missing city file', () => {
  assert.equal(run('--city', 'no-such-city').status, 1);
  assert.equal(run('--file', '/no/such/file.json').status, 1);
});

test('CLI: --all passes for the shipped cities', () => {
  assert.equal(run('--all').status, 0);
});

test('unknown colour key and bad logo type fail', () => {
  const b = good();
  b.colors.neon = '#00ff00';
  b.logo = { type: 'svg' };
  const errors = validateBrand(b);
  assert.ok(errors.some((e) => e.includes('unknown key')));
  assert.ok(errors.some((e) => e.includes('brand.logo.type')));
});

test('links need https and labels in every language', () => {
  const b = good();
  b.links = [{ href: 'http://x.pt', label: { pt: 'a', en: 'b' } }];
  const errors = validateBrand(b);
  assert.ok(errors.some((e) => e.includes('links[0].href')));
  assert.ok(errors.some((e) => e.includes('links[0].label.ru')));
});

test('brandVars gives the rgb triplet and image logo; brandName falls back', () => {
  const v = brandVars({ ...good(), colors: { ...good().colors, highlight: '#5fd1c8' }, logo: { type: 'image', src: '/b.svg' } });
  assert.equal(v['--brand-primary-rgb'], '11, 122, 117');
  assert.equal(v['--brand-highlight-rgb'], '95, 209, 200');
  assert.equal(v['--brand-logo'], 'url("/b.svg")');
  assert.equal(brandName(good(), 'ru'), 'Тест');
  assert.equal(brandName(undefined, 'pt', 'Porto'), 'Porto');
});
