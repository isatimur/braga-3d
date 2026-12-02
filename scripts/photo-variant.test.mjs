// src/photo-variant.js: the variant name and the photo choice per network class.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { smallVariantUrl, photoPlan, SMALL_MAX_BYTES } from '../src/photo-variant.js';
import { PROFILES } from '../src/net-adapt.js';

test('variant name sits next to the original', () => {
  assert.equal(smallVariantUrl('assets/img/se-braga.jpg'), 'assets/img/se-braga.sm.webp');
  assert.equal(smallVariantUrl('/assets/img/a-1.JPEG?v=3'), '/assets/img/a-1.sm.webp?v=3');
  assert.equal(smallVariantUrl('assets/img/a.png#x'), 'assets/img/a.sm.webp#x');
  assert.equal(smallVariantUrl('assets/img/a.webp'), null);
  assert.equal(smallVariantUrl(''), null);
  assert.equal(smallVariantUrl(null), null);
});

test('choice per network class', () => {
  const url = '/assets/img/se-braga.jpg';
  for (const cls of ['fast', 'medium', 'offline']) {
    assert.deepEqual(photoPlan(url, PROFILES[cls]), { mode: 'full', src: url, full: url }, cls);
  }
  assert.deepEqual(photoPlan(url, PROFILES.slow), { mode: 'small', src: '/assets/img/se-braga.sm.webp', full: url });
  // no variant name: the old tap-to-load rule
  assert.deepEqual(photoPlan('/x/a.webp', PROFILES.slow), { mode: 'tap', src: null, full: '/x/a.webp' });
});

test('every committed original has a variant within the size cap', () => {
  const dir = new URL('../assets/img/', import.meta.url).pathname;
  for (const f of readdirSync(dir).filter((n) => /\.jpg$/.test(n))) {
    const sm = join(dir, smallVariantUrl(f));
    assert.ok(existsSync(sm), `${f} has no .sm.webp`);
    assert.ok(statSync(sm).size <= SMALL_MAX_BYTES, `${sm} over the cap`);
  }
});

// loadPhoto: the one helper every landmark-photo consumer calls
import { readFileSync } from 'node:fs';
import { loadPhoto } from '../src/net-adapt.js';

function fakeDom() {
  const mk = () => {
    const n = { children: [], cls: new Set(), listeners: {}, attrs: {} };
    n.classList = { add: (c) => n.cls.add(c), remove: (c) => n.cls.delete(c) };
    n.addEventListener = (e, f) => { n.listeners[e] = f; };
    n.append = (c) => { n.children.push(c); c.parent = n; };
    n.remove = () => { if (n.parent) n.parent.children = n.parent.children.filter((x) => x !== n); };
    n.querySelector = () => null;
    n.removeAttribute = (a) => { delete n.attrs[a]; };
    n.getAttribute = (a) => n.attrs[a] ?? null;
    return n;
  };
  const img = mk();
  Object.defineProperty(img, 'src', { get: () => img.attrs.src, set: (v) => { img.attrs.src = v; } });
  globalThis.document = { createElement: mk };
  return { img, host: mk() };
}

test('loadPhoto: slow loads the small file and offers the original', () => {
  const { img, host } = fakeDom();
  const waits = loadPhoto(img, '/assets/img/a.jpg', { host, prof: PROFILES.slow });
  assert.equal(waits, false);
  assert.equal(img.src, '/assets/img/a.sm.webp');
  assert.equal(host.children.length, 1);
  host.children[0].listeners.click({ stopPropagation() {} });
  assert.equal(img.src, '/assets/img/a.jpg');
});

test('loadPhoto: quiet keeps the small file with no button', () => {
  const { img, host } = fakeDom();
  loadPhoto(img, '/assets/img/a.jpg', { host, prof: PROFILES.slow, quiet: true });
  assert.equal(img.src, '/assets/img/a.sm.webp');
  assert.equal(host.children.length, 0);
});

test('loadPhoto: medium and fast keep the original', () => {
  for (const cls of ['medium', 'fast']) {
    const { img, host } = fakeDom();
    loadPhoto(img, '/assets/img/a.jpg', { host, prof: PROFILES[cls], quiet: true });
    assert.equal(img.src, '/assets/img/a.jpg', cls);
    assert.equal(host.children.length, 0);
  }
});

test('landmark photo consumers go through loadPhoto', () => {
  const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  for (const f of ['ui.js', 'discovery.js', 'quest.js', 'mochila.js', 'tour.js', 'walk.js', 'main.js']) {
    assert.match(read(f), /loadPhoto\(/, `${f} must call loadPhoto`);
  }
  assert.doesNotMatch(read('discovery.js'), /img\.src\s*=/);
  assert.doesNotMatch(read('mochila.js'), /img\.src = assetUrl\(lm\.image\)/);
  assert.doesNotMatch(read('tour.js'), /photoImg\.src\s*=/);
});
