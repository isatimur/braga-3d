// A printable QR and campaign-link sheet for a tourist office.
//
//   node scripts/qr-sheet.mjs                       # write public/qr/
//   node scripts/qr-sheet.mjs --check               # fail when public/qr/ is stale (verify runs this)
//   node scripts/qr-sheet.mjs --campaign btl-2027   # another utm_campaign
//   node scripts/qr-sheet.mjs --source qr --medium poster --site https://example.org
//
// Writes public/qr/index.html (A4 print layout, noindex) and one SVG per QR
// (public/qr/<place|route>-<id>.svg). Each card lists a landmark or a route
// of data/landmarks.json and data/routes.json: its name in pt and en, the
// link that opens that exact scene, and the QR code inline. No network calls.
//
// Links use the same forms as src/share.js shareLinks(): a place opens
// <site>/p/<id>/ (the static share page, which keeps the query and goes on to
// #place=<id>), a route opens <site>/?...#route=<id>. The query carries the
// utm_* tags that src/campaign.js reads at boot.
//
// QR: the `qrcode` package builds the module matrix (error correction M);
// this file writes the SVG itself, with a quiet zone of 4 modules.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import QRCode from 'qrcode';
import { campaignQuery, cleanTag } from '../src/campaign.js';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = resolve(ROOT, 'public/qr');
export const QUIET = 4;
const RED = '#E3001B'; // the Braga brand red, PRODUCT.md
const INK = '#1a1a1a';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ------------------------------------------------------------ links
export function deepLink(site, { place, route }, tags = {}) {
  if (!place && !route) throw new Error('deepLink needs a place or a route');
  const base = site.replace(/\/$/, '');
  const q = campaignQuery(tags);
  if (route) return `${base}/${q ? `?${q}` : ''}#route=${route}`;
  return `${base}/p/${place}/${q ? `?${q}` : ''}`;
}

// ------------------------------------------------------------ QR
// -> { size, get(row, col) } for the text, error correction M
export function qrModules(text) {
  return QRCode.create(text, { errorCorrectionLevel: 'M' }).modules;
}

// One <svg>: white square, dark modules as one path (one run per row), quiet zone of 4 modules.
export function qrSvg(text, { label = '' } = {}) {
  const m = qrModules(text);
  const n = m.size;
  const total = n + 2 * QUIET;
  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; ) {
      if (!m.get(r, c)) { c++; continue; }
      let w = 1;
      while (c + w < n && m.get(r, c + w)) w++;
      d += `M${c + QUIET} ${r + QUIET}h${w}v1h-${w}z`;
      c += w;
    }
  }
  const title = label ? `<title>${esc(label)}</title>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" role="img" shape-rendering="crispEdges">${title}<rect width="${total}" height="${total}" fill="#fff"/><path d="${d}" fill="${INK}"/></svg>`;
}

// ------------------------------------------------------------ cards
// -> [{ kind, id, pt, en, url, file }]
export function buildItems({ landmarks, routes, tr, site, tags }) {
  const items = [];
  for (const l of landmarks) {
    items.push({
      kind: 'place',
      id: l.id,
      pt: tr.pt.landmarks[l.id]?.name || l.name_pt || l.name_ru,
      en: tr.en.landmarks[l.id]?.name || l.name_pt || l.name_ru,
      url: deepLink(site, { place: l.id }, tags),
    });
  }
  for (const r of routes) {
    items.push({
      kind: 'route',
      id: r.id,
      pt: tr.pt.routes[r.id]?.name || r.name_ru,
      en: tr.en.routes[r.id]?.name || r.name_ru,
      url: deepLink(site, { route: r.id }, tags),
    });
  }
  return items.map((it) => ({ ...it, file: `${it.kind}-${it.id}.svg` }));
}

const KIND = { place: { pt: 'Lugar', en: 'Place' }, route: { pt: 'Percurso', en: 'Route' } };

function card(it) {
  const label = `${it.pt} / ${it.en}`;
  return `<article class="card">
  <div class="qr">${qrSvg(it.url, { label: `QR: ${label}` })}</div>
  <div class="info">
    <p class="kind">${KIND[it.kind].pt} · ${KIND[it.kind].en}</p>
    <h2>${esc(it.pt)}</h2>
    <p class="en">${esc(it.en)}</p>
    <p class="url"><a href="${esc(it.url)}">${esc(it.url.replace(/^https?:\/\//, ''))}</a></p>
  </div>
</article>`;
}

const CSS = `
*, *::before, *::after { box-sizing: border-box; }
body { margin: 0; color: #1a1a1a; background: #fff; font: 15px/1.4 system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
header { background: ${RED}; color: #fff; padding: 22px 28px; }
header h1 { margin: 0 0 4px; font-size: 28px; line-height: 1.1; }
header p { margin: 0; font-size: 15px; }
main { max-width: 1100px; margin: 0 auto; padding: 20px 28px 40px; }
.note { margin: 0 0 18px; color: #444; }
.sheet { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; }
h3.group { grid-column: 1 / -1; margin: 10px 0 0; padding-bottom: 4px; border-bottom: 3px solid ${RED}; font-size: 18px; }
.card { display: flex; gap: 14px; align-items: center; padding: 12px; border: 2px solid ${RED}; border-radius: 12px; background: #fff; break-inside: avoid; page-break-inside: avoid; }
.qr { flex: none; width: 128px; }
.qr svg { display: block; width: 100%; height: auto; }
.info { min-width: 0; }
.kind { margin: 0 0 2px; color: ${RED}; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
h2 { margin: 0; font-size: 17px; line-height: 1.2; }
.en { margin: 2px 0 6px; color: #444; }
.url { margin: 0; font-size: 10.5px; word-break: break-all; }
.url a { color: #1a1a1a; text-decoration: none; }
@media (max-width: 640px) { .sheet { grid-template-columns: 1fr; } }
@media print {
  @page { size: A4; margin: 12mm; }
  body { font-size: 11pt; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  header { padding: 10mm 8mm; }
  main { max-width: none; padding: 6mm 0 0; }
  /* columns, not grid: Chrome breaks grid rows early and leaves gaps */
  .sheet { display: block; column-count: 2; column-gap: 5mm; }
  h3.group { column-span: all; margin: 4mm 0 3mm; }
  .qr { width: 32mm; }
  .card { padding: 3mm; margin: 0 0 4mm; }
}
`;

export function renderSheet({ items, site, tags, cityName = 'Braga' }) {
  const host = site.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const campaign = campaignQuery(tags);
  const group = (kind, pt, en) => {
    const list = items.filter((i) => i.kind === kind);
    return list.length ? `<h3 class="group">${pt} · ${en}</h3>\n${list.map(card).join('\n')}` : '';
  };
  return `<!doctype html>
<html lang="pt-PT">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="robots" content="noindex, nofollow" />
<title>${esc(cityName)} 3D · QR · Posto de turismo / Tourist office</title>
<style>${CSS}</style>
</head>
<body>
<header>
  <h1>${esc(cityName)} em 3D · ${esc(cityName)} in 3D</h1>
  <p>Aponte a câmara do telemóvel ao código. · Point your phone camera at the code. · ${esc(host)}</p>
</header>
<main>
  <p class="note">${campaign ? `Campanha / Campaign: ${esc(campaign)}. ` : ''}Cada código abre o lugar ou o percurso exato no mapa 3D. · Each code opens that exact place or route in the 3D map.</p>
  <section class="sheet">
${group('place', 'Lugares', 'Places')}
${group('route', 'Percursos', 'Routes')}
  </section>
</main>
</body>
</html>
`;
}

// ------------------------------------------------------------ inputs and main
export async function loadInputs() {
  const read = (p) => JSON.parse(readFileSync(resolve(ROOT, p), 'utf8'));
  const locale = async (lang) => import(pathToFileURL(resolve(ROOT, `src/locales/${lang}.js`)).href);
  const city = read('cities/braga.json');
  return {
    landmarks: read('data/landmarks.json'),
    routes: read('data/routes.json').routes,
    tr: { pt: await locale('pt'), en: await locale('en') },
    site: city.domain,
    cityName: city.name?.pt || city.name?.en || (typeof city.name === 'string' ? city.name : city.id) || 'Braga',
  };
}

// ------------------------------------------------------------ CLI
export const DEFAULT_TAGS = { utm_source: 'qr', utm_medium: 'print', utm_campaign: 'braga-qr-sheet' };
const TAG_FLAGS = { '--source': 'utm_source', '--medium': 'utm_medium', '--campaign': 'utm_campaign' };

// -> { site: string|null, tags, check }. Throws an Error with a clear message on a bad flag.
export function parseArgs(argv) {
  const out = { site: null, tags: { ...DEFAULT_TAGS }, check: false };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === '--check') { out.check = true; continue; }
    if (flag !== '--site' && !(flag in TAG_FLAGS)) throw new Error(`unknown argument ${flag}`);
    const value = argv[++i];
    if (value === undefined || value.startsWith('--')) throw new Error(`${flag} needs a value`);
    if (flag === '--site') {
      let u;
      try { u = new URL(value); } catch { throw new Error(`--site "${value}" is not a URL`); }
      if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error(`--site must be http or https, got ${u.protocol}`);
      out.site = (u.origin + u.pathname).replace(/\/+$/, '');
    } else {
      const tag = cleanTag(value);
      if (!tag) throw new Error(`${flag} "${value}" is not a valid tag (letters, digits, _ - . and at most 40 characters)`);
      out.tags[TAG_FLAGS[flag]] = tag;
    }
  }
  return out;
}

// -> Map(file name -> content) of everything public/qr/ holds
export function buildFiles({ inputs, site, tags }) {
  const items = buildItems({ ...inputs, site, tags });
  const files = new Map();
  for (const it of items) files.set(it.file, `${qrSvg(it.url, { label: `${it.pt} / ${it.en}` })}\n`);
  files.set('index.html', renderSheet({ items, site, tags, cityName: inputs.cityName }));
  return { files, items };
}

// -> [message]: one line per file that differs from `files`
export function diffFiles(files, dir = OUT) {
  const problems = [];
  const have = existsSync(dir) ? new Set(readdirSync(dir)) : new Set();
  for (const [name, content] of files) {
    if (!have.has(name)) problems.push(`public/qr/${name} is missing`);
    else if (readFileSync(resolve(dir, name), 'utf8') !== content) problems.push(`public/qr/${name} differs from the generated output`);
  }
  for (const name of have) if (!files.has(name)) problems.push(`public/qr/${name} is not generated any more`);
  return problems;
}

async function main() {
  let args;
  try { args = parseArgs(process.argv.slice(2)); } catch (err) {
    console.error(`qr-sheet: ${err.message}`);
    process.exit(1);
  }
  const inputs = await loadInputs();
  const site = args.site ?? inputs.site;
  const { files, items } = buildFiles({ inputs, site, tags: args.tags });
  if (args.check) {
    const problems = diffFiles(files);
    if (problems.length) {
      for (const p of problems) console.error(`qr-sheet: ${p}`);
      console.error('qr-sheet: run npm run qr:sheet');
      process.exit(1);
    }
    console.log(`qr-sheet: public/qr/ is current (${files.size} files)`);
    return;
  }
  mkdirSync(OUT, { recursive: true });
  for (const [name, content] of files) writeFileSync(resolve(OUT, name), content);
  console.log(`wrote public/qr/index.html and ${items.length} SVGs (${campaignQuery(args.tags)})`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main();
