// The content rules M1-M13 and S1-S8 of data/mochila.json (docs/specs/play-mobile-v3-phase-2.md, -phase-4.md).
// Node only: scripts/check-play3.mjs and scripts/mochila.test.mjs import it; the browser
// never requests it. It imports `planeM` from festas-core.js and nothing else, so its rules hold their own constants.
// ctx = { festasDoc, missionIds, dressingDoc, landmarks, lat0 }; a null doc skips the rules that read it.
import { planeM } from './festas-core.js';
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const str = (s) => typeof s === 'string' && s.trim() !== '';
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ITEMS = ['pastel', 'galao', 'guitarra', 'chave', 'azulejo', 'martelinho', 'manjerico', 'fartura', 'natal-arvore', 'natal-mercado', 'natal-gelo', 'bolo-rei'];
const UI = ['no_learn', 'open_book', 'open_caderneta', 'no_caderneta', 'open_map', 'due', 'level', 'years', 'empty', 'where', 'visit_line', 'entry_natal'];
const ICONS = [...ITEMS, 'find-alho-porro', 'find-rusga', 'find-concertina', 'find-farnel', 'find-cidade', 'find-miliario', 'find-fonte', 'find-museu', 'find-termas',
  'badge-bichos', 'badge-postais', 'badge-palavras', 'badge-festa', 'badge-livro', 'book-caderneta', 'book-guia', 'book-mapa', 'stamp', 'find', 'postcard', 'cat', 'dog'];
const BOOKS = ['caderneta', 'guia', 'mapa'];
const HOW = { mission: ['mission'], errand: ['errand'], game: [], look: ['set', 'prop_kind'], taps: ['taps'], 'festas-daily': ['daily'] };
const BASE = ['id', 'word', 'gloss', 'sentence', 'hint', 'source', 'how', 'years', 'icon'];
const BADGES = [
  ['amigo-dos-bichos', { kind: 'pets-met', n: 5 }], ['melhor-amigo', { kind: 'pet-level', n: 3 }], ['passeante', { kind: 'places', n: 10 }],
  ['conhece-braga', { kind: 'places-all' }], ['palavras-25', { kind: 'words', n: 25 }], ['palavras-100', { kind: 'words', n: 100 }],
  ['natal', { kind: 'natal-year', items: ['natal-arvore', 'natal-mercado', 'natal-gelo'] }], ['sao-joao', { kind: 'sorte-year', n: 15 }],
  ['caderneta-cheia', { kind: 'stamps-all' }], ['todas-as-missoes', { kind: 'missions-all' }],
];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const holders = (doc) => {
  const out = Object.entries(isObj(doc.ui) ? doc.ui : {}).map(([k, v]) => [`ui.${k}`, v]);
  // a missing item Line is M6; M3 judges the Lines that are there
  (Array.isArray(doc.items) ? doc.items : []).forEach((r, i) => ['word', 'gloss', 'sentence', 'hint'].forEach((k) => { if (r?.[k] !== undefined) out.push([`items[${i}].${k}`, r[k]]); }));
  (Array.isArray(doc.badges) ? doc.badges : []).forEach((r, i) => ['title', 'hint'].forEach((k) => out.push([`badges[${i}].${k}`, r?.[k]])));
  return out;
};
const places = (s) => (typeof s === 'string' ? (s.match(/\{[a-z]+\}/g) || []).sort() : []);

export function mochilaErrors(doc, ctx = {}) {
  const e = [];
  const { festasDoc = null, missionIds = [], dressingDoc = null } = ctx;
  const items = Array.isArray(doc.items) ? doc.items : [];
  const sources = Array.isArray(doc.sources) ? doc.sources : [];
  // M1
  if (doc.v !== 1) e.push('M1: v is not 1');
  if (!isObj(doc.review) || !['status', 'reviewer', 'reviewed_on'].every((k) => k in doc.review)) e.push('M1: review lacks status, reviewer or reviewed_on');
  if (!Number.isInteger(doc.icon_v) || doc.icon_v < 1) e.push('M1: icon_v is not a positive integer');
  // M2
  sources.forEach((s, i) => {
    if (!isObj(s) || !str(s.id) || !/^https:\/\//.test(s.url || '') || !['V', 'P'].includes(s.status) || !/^\d{4}-\d{2}-\d{2}$/.test(s.read_on || '') || !str(s.quote)) e.push(`M2: sources[${i}] needs id, https url, status V or P, ISO read_on and quote`);
  });
  // M3 and M4
  const ui = isObj(doc.ui) ? doc.ui : {};
  for (const k of UI) if (!(k in ui)) e.push(`M3: ui lacks ${k}`);
  for (const k of Object.keys(ui)) if (!UI.includes(k)) e.push(`M3: ui has the extra key ${k}`);
  for (const [path, l] of holders(doc)) {
    if (!isObj(l) || !['pt', 'en', 'ru'].every((k) => str(l[k])) || typeof l.reviewed !== 'boolean') { e.push(`M3: ${path} is not a Line (pt, en, ru, reviewed)`); continue; }
    if (!same(places(l.pt), places(l.en)) || !same(places(l.pt), places(l.ru))) e.push(`M4: ${path} placeholders differ between pt, en and ru`);
  }
  // M5
  if (!same(items.map((r) => r?.id), ITEMS) || items.some((r) => !KEBAB.test(r?.id || ''))) e.push('M5: items are not the 12 ids in order, or an id is not kebab-case');
  const books = Array.isArray(doc.books) ? doc.books : [];
  if (!same(books.map((b) => b?.id), BOOKS) || books.some((b) => !isObj(b) || !same(Object.keys(b).sort(), ['icon', 'id']))) e.push('M5: books are not exactly caderneta, guia, mapa as { id, icon }');
  const okSource = new Set(sources.filter((s) => s?.status === 'V').map((s) => s.id));
  items.forEach((r, i) => {
    const at = `items[${i}] ${r?.id}`;
    if (!isObj(r)) return;
    // M6
    const comp = HOW[r.how];
    if (!comp) e.push(`M6: ${at} has how ${r.how}`);
    else {
      const allowed = [...BASE, ...comp];
      for (const k of comp) if (!(k in r)) e.push(`M6: ${at} lacks ${k}`);
      for (const k of Object.keys(r)) if (!allowed.includes(k)) e.push(`M6: ${at} has the extra field ${k}`);
    }
    for (const k of ['word', 'gloss', 'sentence', 'hint']) if (r[k] === undefined) e.push(`M6: ${at} lacks ${k} as a Line`);
    // M7
    // a missing companion is M6 alone; M7 judges the value of one that is there
    if (r.how === 'mission' && 'mission' in r && !(str(r.mission) && missionIds.includes(r.mission))) e.push(`M7: ${at} mission is not a mission id`);
    if (r.how === 'errand' && 'errand' in r && r.errand !== 'galao') e.push(`M7: ${at} errand is not galao`);
    if (r.how === 'festas-daily' && 'daily' in r && festasDoc && !(festasDoc.daily || []).some((d) => d.id === r.daily)) e.push(`M7: ${at} daily is not a festas daily id`);
    if (r.how === 'taps' && 'taps' in r && ![3, 7].includes(r.taps)) e.push(`M7: ${at} taps is not 3 or 7`);
    if (r.how === 'look' && ('set' in r || 'prop_kind' in r) && !(str(r.set) && str(r.prop_kind))) e.push(`M7: ${at} set or prop_kind is empty`);
    if (typeof r.years !== 'boolean') e.push(`M7: ${at} years is not a boolean`);
    // M8
    if (r.source !== null && !okSource.has(r.source)) e.push(`M8: ${at} source is not null or a V source`);
    // M9
    if (!/^(o|a|os|as) /.test(r.word?.pt || '')) e.push(`M9: ${at} word.pt has no article`);
    // M10
    if (r.how === 'look') {
      const set = (dressingDoc?.sets || []).find((s) => s.id === r.set);
      if (set) {
        const kinds = (set.sites || []).flatMap((s) => (s.props || []).map((p) => p.kind));
        if (!kinds.includes(r.prop_kind)) e.push(`M10: ${at} prop_kind ${r.prop_kind} is not a prop of set ${r.set}`);
      }
    }
  });
  // M11
  if (!same(doc.icons, ICONS)) e.push('M11: icons are not the 34 ids in order');
  const icons = new Set(Array.isArray(doc.icons) ? doc.icons : []);
  const iconOf = [...items.map((r) => ['items', r]), ...books.map((r) => ['books', r]), ...(Array.isArray(doc.finds) ? doc.finds : []).map((r) => ['finds', r]), ...(Array.isArray(doc.badges) ? doc.badges : []).map((r) => ['badges', r])];
  for (const [n, r] of iconOf) if (!icons.has(r?.icon)) e.push(`M11: ${n} row ${r?.id ?? r?.key} icon ${r?.icon} is not in icons`);
  // M12
  const badges = Array.isArray(doc.badges) ? doc.badges : [];
  if (!same(badges.map((b) => b?.id), BADGES.map((b) => b[0])) || BADGES.some(([, rule], i) => !same(badges[i]?.rule, rule))) e.push('M12: badges are not the 10 families with their rules');
  for (const b of badges) if (['natal', 'sao-joao'].includes(b?.id) && !(b.title?.pt || '').includes('{year}')) e.push(`M12: badge ${b.id} title lacks {year}`);
  // M13
  if (!festasDoc) e.push('festas.json is missing');
  else {
    const want = (festasDoc.sets || []).filter((s) => s.kind === 'festive').flatMap((s) => (s.finds || []).map((f) => `${s.id}/${f.id}`));
    if (!same((Array.isArray(doc.finds) ? doc.finds : []).map((f) => f?.key), want)) e.push('M13: finds are not the festive set finds of festas.json, in order');
  }
  // S0 to S8: the sights (the rules of docs/specs/play-mobile-v3-phase-4.md)
  const lms = Array.isArray(ctx.landmarks) ? ctx.landmarks : null;
  const home = lms?.find((l) => l?.id === 'se-braga');
  const ctxOk = !!home && Number.isFinite(ctx.lat0);
  if (!ctxOk) e.push('S0: the check context lacks landmarks, se-braga or lat0');
  if (!Array.isArray(doc.sights)) e.push('S2: sights is not an array');
  const sights = Array.isArray(doc.sights) ? doc.sights : [];
  if (sights.length > 12) e.push(`S7: ${sights.length} sights, over the cap of 12`);
  const seenIds = new Set();
  const vIds = new Set(sources.filter((s) => s?.status === 'V').map((s) => s.id));
  sights.forEach((s, i) => {
    const w = `sights[${i}]`;
    if (typeof s?.id !== 'string' || !KEBAB.test(s.id) || seenIds.has(s.id) || (lms || []).some((l) => l?.id === s.id)) e.push(`S1: ${w} id is not kebab-case, repeats, or is a landmark id`);
    seenIds.add(s?.id);
    const n = s?.name;
    if (!isObj(n) || !['pt', 'en', 'ru'].every((k) => str(n[k])) || typeof n.reviewed !== 'boolean') e.push(`S2: ${w} name is not a Line`);
    const ok = Array.isArray(s?.at) && s.at.length === 2 && s.at.every(Number.isFinite);
    if (!ok) e.push(`S3: ${w} at is not two finite numbers`);
    else if (ctxOk && planeM([home.lat, home.lon], s.at, ctx.lat0) > 1500) e.push(`S3: ${w} is more than 1500 m from se-braga`);
    if (typeof s?.osm !== 'string' || !/^[nwr][1-9][0-9]*$/.test(s.osm)) e.push(`S4: ${w} osm is not n, w or r and an id`);
    if (!vIds.has(s?.source) || !str(s?.quote)) e.push(`S5: ${w} source is not a V row of sources, or quote is empty`);
    if ((s?.r_m !== undefined && !(typeof s.r_m === 'number' && s.r_m >= 10 && s.r_m <= 40)) || typeof s?.religious !== 'boolean') e.push(`S6: ${w} r_m is not 10 to 40, or religious is not a boolean`);
  });
  // S9: landmark_r_m, the grant radius of a landmark whose centre lies inside a large footprint (Rev. 5.2)
  if (doc.landmark_r_m !== undefined) {
    const m = doc.landmark_r_m;
    if (!isObj(m)) e.push('S9: landmark_r_m is not an object');
    else for (const [id, r] of Object.entries(m)) if ((ctxOk && !lms.some((l) => l?.id === id)) || !(typeof r === 'number' && r >= 40 && r <= 700)) e.push(`S9: landmark_r_m ${id} is not a landmark id with a radius from 40 to 700`);
  }
  if (ctxOk) {
    const pts = [...lms.map((l) => ({ id: l.id, p: [l.lat, l.lon] })), ...sights.filter((s) => Array.isArray(s?.at) && s.at.every(Number.isFinite)).map((s) => ({ id: s.id, p: s.at }))];
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        if (planeM(pts[i].p, pts[j].p, ctx.lat0) < 35) e.push(`S8: ${pts[i].id} and ${pts[j].id} are less than 35 m apart`);
      }
    }
  }
  return e;
}

export function mochilaNotices(doc, ctx = {}) {
  const out = [];
  for (const r of Array.isArray(doc.items) ? doc.items : []) {
    if (r?.how !== 'look') continue;
    if (!(ctx.dressingDoc?.sets || []).some((s) => s.id === r.set)) out.push(`item ${r.id}: set ${r.set} is not in dressing.json yet (planned)`);
  }
  return out;
}
