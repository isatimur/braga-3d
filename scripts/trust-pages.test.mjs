// Tests for the trust pages (About, Privacy, Accessibility): public/about,
// public/privacy.html, public/accessibility, public/trust.
//
// The "no placeholders" test fails on purpose while the owner details on the
// About page are not filled in. The PR must not merge until it passes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const { pickLang, supportTarget, SUPPORT_IDS, STORAGE_KEY } = await import(pathToFileURL(join(ROOT, 'public/trust/lang.js')).href);

const PAGES = { about: 'public/about/index.html', privacy: 'public/privacy.html', accessibility: 'public/accessibility/index.html' };
const LANGS = { pt: 'pt-PT', en: 'en', ru: 'ru' };
const sectionsOf = (html) => [...html.matchAll(/<section lang="([^"]+)" data-l="([^"]+)">([\s\S]*?)<\/section>/g)]
  .map((m) => ({ lang: m[1], l: m[2], body: m[3] }));

// ---- A8: no placeholder text on the About page ----------------------------
test('About page has no owner placeholders left', () => {
  const about = read(PAGES.about);
  const left = ['[a preencher]', '[to be filled in]', '[будет заполнено]', 'OWNER: fill in'].filter((p) => about.includes(p));
  assert.deepEqual(left, [], 'fill in the operator details in public/about/index.html');
});

// ---- A11: structure of the three pages -----------------------------------
for (const [name, file] of Object.entries(PAGES)) {
  test(`${name}: pt, en and ru sections with matching lang`, () => {
    const secs = sectionsOf(read(file));
    assert.deepEqual(secs.map((s) => [s.l, s.lang]).sort(), Object.entries(LANGS).sort());
  });

  test(`${name}: same number of h2 headings in every language`, () => {
    const counts = sectionsOf(read(file)).map((s) => (s.body.match(/<h2[\s>]/g) || []).length);
    assert.equal(new Set(counts).size, 1, `h2 counts differ: ${counts}`);
    assert.ok(counts[0] > 0);
  });

  test(`${name}: same set of external links in every language`, () => {
    const sets = sectionsOf(read(file)).map((s) => [...new Set([...s.body.matchAll(/href="(https?:[^"]+)"/g)].map((m) => m[1]))].sort());
    for (const s of sets) assert.deepEqual(s, sets[0]);
  });

  test(`${name}: loads the language script as a module`, () => {
    assert.match(read(file), /<script type="module" src="\/trust\/trust\.js"><\/script>/);
  });
}

test('privacy: hreflang alternates match the other two pages', () => {
  const alt = (f) => [...read(f).matchAll(/hreflang="([^"]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(alt(PAGES.privacy), alt(PAGES.about));
  assert.deepEqual(alt(PAGES.privacy), alt(PAGES.accessibility));
});

// ---- A1: the Support URL /privacy#support works in every language ---------
test('privacy: each language has its support heading id', () => {
  for (const s of sectionsOf(read(PAGES.privacy))) {
    assert.match(s.body, new RegExp(`<h2 id="${SUPPORT_IDS[s.l]}">`), `${s.l} support heading`);
  }
});

test('supportTarget: any support hash leads to the chosen language heading', () => {
  for (const hash of ['#support', '#apoio', '#podderzhka']) {
    for (const lang of ['pt', 'en', 'ru']) assert.equal(supportTarget(hash, lang), SUPPORT_IDS[lang]);
  }
  assert.equal(supportTarget('#other', 'pt'), null);
  assert.equal(supportTarget('', 'en'), null);
  assert.equal(supportTarget(undefined, 'ru'), null);
});

// ---- A12 and A20: the language choice ------------------------------------
test('pickLang: query, saved, browser, default', () => {
  assert.equal(pickLang('en', 'ru', ['pt']), 'en', 'query wins');
  assert.equal(pickLang('xx', 'ru', ['pt']), 'ru', 'invalid query falls to saved');
  assert.equal(pickLang(null, 'xx', ['en-GB']), 'en', 'invalid saved falls to browser');
  assert.equal(pickLang(null, null, ['de', 'pt-BR']), 'pt', 'pt-BR is pt');
  assert.equal(pickLang(null, null, ['ru-RU']), 'ru', 'ru-RU is ru');
  assert.equal(pickLang(null, null, ['EN-us']), 'en', 'case does not matter');
  assert.equal(pickLang(null, null, []), 'pt', 'nothing gives pt');
  assert.equal(pickLang(undefined, undefined, undefined), 'pt');
  assert.equal(pickLang('de', null, ['fr']), 'pt');
});

test('lang.js storage key matches the one in src/i18n.js', () => {
  const m = read('src/i18n.js').match(/getItem\('([^']+)'\)/);
  assert.ok(m, 'src/i18n.js reads the saved language');
  assert.equal(STORAGE_KEY, m[1]);
});

test('trust.js uses const/let and arrow functions, no var', () => {
  for (const f of ['public/trust/trust.js', 'public/trust/lang.js']) {
    const code = read(f).replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(code, /\bvar\b/, `${f} uses var`);
    assert.doesNotMatch(code, /\bfunction\b/, `${f} uses function`);
  }
});

// ---- A11: in-app links to the trust pages ---------------------------------
const index = read('index.html');
const attribution = index.match(/<footer class="attribution" id="attribution">([\s\S]*?)<\/footer>/)?.[1] || '';
const trustLinks = [...attribution.matchAll(/<a href="(\/(?:about|privacy|accessibility)[^"]*)"([^>]*)>([^<]+)<\/a>/g)]
  .map((m) => ({ href: m[1], attrs: m[2], label: m[3] }));

test('index.html #attribution links to the three trust pages as explicit files', () => {
  assert.equal(trustLinks.length, 3);
  for (const l of trustLinks) {
    assert.match(l.href, /\.html$/, `${l.href} must name a file, not rely on directory-index resolution`);
    assert.ok(existsSync(join(ROOT, 'public', l.href)), `public${l.href} exists`);
    assert.match(l.attrs, /target="_blank"/);
    assert.match(l.attrs, /rel="noopener"/);
  }
});

test('the three link labels have pt and en in src/locales/ui.js', async () => {
  const { messages } = await import(pathToFileURL(join(ROOT, 'src/locales/ui.js')).href);
  for (const l of trustLinks) {
    assert.ok(Array.isArray(messages[l.label]), `${l.label} has a locale entry`);
    assert.ok(messages[l.label][0] && messages[l.label][1], `${l.label} has pt and en`);
  }
});

// ---- A15: the two hint regions have distinct names ------------------------
test('the two hint regions have distinct, translated names', async () => {
  const names = [...index.matchAll(/<p class="hint[^"]*" role="region" aria-label="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(names.length, 2);
  assert.notEqual(names[0], names[1]);
  const { messages } = await import(pathToFileURL(join(ROOT, 'src/locales/ui.js')).href);
  for (const n of names) assert.ok(messages[n]?.[0] && messages[n]?.[1], `${n} has pt and en`);
});

// ---- A13: loader progress bar ---------------------------------------------
test('index.html has one progressbar and no button inside it', () => {
  assert.equal((index.match(/role="progressbar"/g) || []).length, 1);
  const open = index.match(/<div[^>]*role="progressbar"[^>]*>/);
  assert.match(open[0], /id="loader-track"/);
  let depth = 1;
  let i = open.index + open[0].length;
  const tag = /<(\/?)div\b/g;
  tag.lastIndex = i;
  let m = tag.exec(index);
  for (depth += m[1] ? -1 : 1; depth > 0; depth += m[1] ? -1 : 1) m = tag.exec(index);
  const inner = index.slice(i, m.index);
  assert.doesNotMatch(inner, /<button/);
});

test('createLoader sets aria-valuenow on the track, not on the root', () => {
  const src = read('src/ui.js');
  const code = src.match(/export function createLoader\(\) \{[\s\S]*?\n\}\n/)[0].replace('export ', '');
  const el = (name) => ({ name, attrs: {}, style: {}, textContent: '', classes: new Set(),
    setAttribute(k, v) { this.attrs[k] = v; }, classList: { add: (c) => el.last.classes.add(c) }, remove() {} });
  const build = (withTrack) => {
    const nodes = { '#loader': el('root'), '#loader-bar': el('bar'), '#loader-text': el('text') };
    if (withTrack) nodes['#loader-track'] = el('track');
    const make = new Function('$', 'setTimeout', `${code}\nreturn createLoader();`);
    return { nodes, loader: make((s) => nodes[s] ?? null, () => {}) };
  };
  const a = build(true);
  a.loader.set(0.456, 'Loading');
  assert.equal(a.nodes['#loader-track'].attrs['aria-valuenow'], '46');
  assert.equal(a.nodes['#loader'].attrs['aria-valuenow'], undefined);
  assert.equal(a.nodes['#loader-bar'].style.transform, 'scaleX(0.456)');
  assert.equal(a.nodes['#loader-text'].textContent, 'Loading');
  const b = build(false); // no track in the page: fall back to the root, do not throw
  b.loader.set(1);
  assert.equal(b.nodes['#loader'].attrs['aria-valuenow'], '100');
});

// ---- A14: check-a11y exits 2 on an unknown page ---------------------------
test('check-a11y exits 2 and names an unknown --pages value', () => {
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts/check-a11y.mjs'), '--pages', 'nope'], { encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /unknown page: nope/);
});

// ---- A9: every outside host the app calls is on the privacy page ----------
// Allowlist: hosts the app may name that the privacy page need not list.
// A host not here must appear in public/privacy.html (a leading "www." is ignored).
const ALLOW = {
  // our own sites and namespaces
  'braga-3d.com': 'self',
  'portugal-3d.com': 'sister site, plain link back to the globe',
  'www.w3.org': 'XML namespace string, no request',
  'schema.org': 'JSON-LD vocabulary string, no request',
  // placeholders and test hosts, never a real request
  'localhost': 'base for URL parsing',
  'x': 'base for URL parsing',
  'pack.braga.invalid': 'reserved .invalid scope name of the native shell, no request leaves the device',
  'demo.example.com': 'reserved example domain in the dev-only ?brand=demo palette (src/brand-demo.js), no request',
  // plain links the visitor taps (the privacy page says outside sites open only on tap)
  'www.google.com': 'Google Maps directions link',
  'www.openstreetmap.org': 'copyright and note links',
  'commons.wikimedia.org': 'photo credit links',
  'pt.wikipedia.org': 'placeholder source link',
  'www.se-braga.pt': 'placeholder source link',
  'whc.unesco.org': 'placeholder source link',
  'theatrocirco.com': 'programme link',
  'goodcup.coffee': 'source link of the Maria Luísa café, no request',
  'github.com': 'issue link',
  'www.dgterritorio.gov.pt': 'credit link',
  'spacedata.copernicus.eu': 'credit link',
  'www.tub.pt': 'named in a comment only',
  // server-side sources: the browser talks to braga-3d.com only. Privacy page:
  // "Live data" (aircraft, flight routes, news come from public sources through braga-3d.com)
  'api.adsb.lol': 'aircraft, server-side (api/adsb.js)',
  'opendata.adsb.fi': 'aircraft, server-side (api/adsb.js)',
  'opensky-network.org': 'aircraft, server-side (api/adsb.js)',
  'vrs-standing-data.adsb.lol': 'flight routes, server-side (api/route.js)',
  'adsb.im': 'flight routes, server-side (api/route.js)',
  'api.adsbdb.com': 'flight routes, server-side (api/route.js)',
  'globe.adsb.lol': 'plain link to the aircraft page',
  'ominho.pt': 'local news feed, server-side (api/news.js), and a source link',
  // server-side services the privacy page names by company
  'api.anthropic.com': 'guide, server-side; the page names Anthropic',
  'api.telegram.org': 'reports and window chat, server-side; the page names Telegram',
};
const MENTION = { 'api.anthropic.com': 'Anthropic', 'api.telegram.org': 'Telegram' };

const walk = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  if (statSync(p).isDirectory()) return n === 'locales' ? [] : walk(p);
  return p.endsWith('.js') ? [p] : [];
});

test('every outside host the app loads or calls is allowlisted or on the privacy page', () => {
  const files = [...walk(join(ROOT, 'src')), ...walk(join(ROOT, 'api')), join(ROOT, 'index.html')];
  const plainLink = /<a\s|\.href\s*=|\blink\(|\bhref:/;
  const hosts = new Map();
  for (const f of files) {
    for (const raw of readFileSync(f, 'utf8').split('\n')) {
      const line = raw.replace(/\s\/\/\s.*$/, '');
      if (/^\s*(\/\/|\*|\/\*|<!--)/.test(line) || plainLink.test(line)) continue;
      for (const m of line.matchAll(/https?:\/\/([A-Za-z0-9.-]+)/g)) {
        if (!hosts.has(m[1])) hosts.set(m[1], relative(ROOT, f));
      }
    }
  }
  const privacy = read(PAGES.privacy);
  const missing = [...hosts].filter(([h]) => !(h in ALLOW) && !privacy.includes(h.replace(/^www\./, '')));
  assert.deepEqual(missing, [], 'add the host to public/privacy.html (all three languages) or to ALLOW with a reason');
  for (const [h, word] of Object.entries(MENTION)) {
    assert.ok(privacy.includes(word), `privacy page names ${word} (${h})`);
  }
  // the allowlist must not rot: every entry is still used somewhere
  const everything = files.map((f) => readFileSync(f, 'utf8')).join('\n');
  const stale = Object.keys(ALLOW).filter((h) => !everything.includes(`//${h}`));
  assert.deepEqual(stale, [], 'remove allowlist entries that no file uses');
});
