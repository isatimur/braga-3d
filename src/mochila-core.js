// The Mochila core (docs/specs/play-mobile-v3-phase-2.md): save cleaning, the
// model, badges and the souvenir words. Pure: it imports nothing and reads no
// clock, no storage and no browser API. The writer rules are in mochila-rules.js,
// the one save in mochila-store.js.
export const SAVE_KEY = 'braga-mochila-v1', SAVE_VERSION = 1;
export const DAY_SORTE_MAX = 15, LEVEL_DAYS = [1, 3, 7], MILESTONES = [3, 7, 15];
export const CATS = ['rua', 'cidade', 'lojas', 'comida', 'animais', 'festa', 'natureza'];
export const emptyMochila = () => ({ v: 1, items: {}, pets: {}, places: {}, sorte: { off: false, day: null, years: {} }, seen: {} });

export const own = (o, k) => Object.hasOwn(o, k);
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const int = (n, lo, hi = Infinity) => Number.isInteger(n) && n >= lo && n <= hi;
export const yearOk = (y) => int(y, 2000, 2999);
function validYmd(n) {
  if (!int(n, 19000101, 29991231)) return false;
  const y = Math.floor(n / 10000), m = Math.floor(n / 100) % 100, d = n % 100;
  return m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
}

// ---- save cleaning, one field at a time
export function readMochilaSave(raw) {
  if (raw == null) return { save: emptyMochila(), bad: null };
  let o;
  try { o = JSON.parse(raw); } catch { o = null; }
  if (!isObj(o) || o.v !== SAVE_VERSION) return { save: emptyMochila(), bad: raw };
  const rows = (src, fn) => {
    const out = {};
    if (isObj(src)) for (const k of Object.keys(src)) {
      if (k === '__proto__') continue;
      const v = fn(src[k], k);
      if (v !== undefined) out[k] = v;
    }
    return out;
  };
  const s = emptyMochila();
  s.items = rows(o.items, (v) => {
    if (!isObj(v) || !validYmd(v.first)) return undefined;
    const years = Array.isArray(v.years) ? [...new Set(v.years.filter(yearOk))].sort((a, b) => a - b) : [];
    return years.length ? { first: v.first, years } : { first: v.first };
  });
  s.pets = rows(o.pets, (v) => (isObj(v) && int(v.d, 0) && int(v.n, 0) && validYmd(v.last) ? { d: v.d, last: v.last, n: Math.max(v.n, v.d) } : undefined));
  s.places = rows(o.places, (v) => (validYmd(v) ? v : undefined));
  if (isObj(o.sorte)) {
    const x = o.sorte;
    s.sorte.off = x.off === true;
    s.sorte.day = isObj(x.day) && validYmd(x.day.ymd) && int(x.day.n, 0, DAY_SORTE_MAX) ? { ymd: x.day.ymd, n: x.day.n } : null;
    s.sorte.years = rows(x.years, (v, k) => (/^\d{4}$/.test(k) && yearOk(+k) && isObj(v) && int(v.total, 0) && int(v.best, 0, DAY_SORTE_MAX) ? { total: v.total, best: v.best } : undefined));
  }
  if (isObj(o.seen)) for (const k of ['sorte', 'visit']) if (o.seen[k] === true) s.seen[k] = true;
  return { save: s, bad: null };
}

export const levelOf = (d) => (d >= 7 ? 3 : d >= 3 ? 2 : d >= 1 ? 1 : 0);

// the body of hud-one's normPt; learn-core.js may export its own later: keep them equal
export const normPt = (s) => s.trim().toLocaleLowerCase('pt-PT');

// ---- the model
const FROM = { mission: 'missions', errand: 'learn', game: 'game', 'festas-daily': 'festas' };

export function mochilaModel({ doc, save, caderneta, learn, petsDoc, festasDoc, landmarks }) {
  if (!doc) return null;
  const sv = save || emptyMochila(), cad = caderneta || null;
  const festas = (cad && cad.festas) || null;
  const missions = (cad && cad.missions) || [];
  const words = new Set((cad && cad.words) || []);
  const shards = (cad && cad.azulejo && cad.azulejo.found) || 0;
  const dailies = (festasDoc && festasDoc.daily) || [];
  const have = (r) => {
    switch (r.how) {
      case 'mission': return (missions.find((m) => m.id === r.mission) || {}).best != null;
      case 'errand': return ((learn && learn.errands && learn.errands[r.errand]) || {}).passes > 0;
      case 'game': return shards >= 1;
      case 'festas-daily': { const d = dailies.find((x) => x.id === r.daily); return !!d && words.has(d.ref); }
      default: return own(sv.items, r.id);
    }
  };
  const items = doc.items.map((r) => {
    const h = have(r), saved = r.how === 'look' || r.how === 'taps';
    const e = saved && own(sv.items, r.id) ? sv.items[r.id] : null;
    const years = (e && e.years) || [];
    return { id: r.id, have: h, n: !h ? 0 : saved && r.years ? Math.max(1, years.length) : 1, years, from: FROM[r.how] || 'save' };
  });
  const finds = doc.finds.map((f) => {
    const [set, id] = f.key.split('/');
    const s = festas && festas.find((x) => x.set === set);
    const x = s && s.finds.find((y) => y.id === id);
    return { set, id, have: !!x && x.found === true, icon: f.icon };
  });
  const stamps = cad ? {
    sets: (festas || []).map((s) => ({ set: s.set, quiz: s.quiz, years: s.stamps })),
    routes: (cad.routes || []).map((r) => ({ id: r.id, gold: r.gold, done: r.done, total: r.total })),
    shards,
  } : null;
  const friends = ((petsDoc && petsDoc.residents) || []).map((r) => {
    const p = own(sv.pets, r.id) ? sv.pets[r.id] : null;
    return { id: r.id, met: !!p && p.n >= 1, d: p ? p.d : 0, n: p ? p.n : 0, level: levelOf(p ? p.d : 0) };
  });
  const places = [...(landmarks || []).map((l) => [l.id, 'landmark']), ...(doc.sights || []).map((s) => [s.id, 'sight'])]
    .map(([id, kind]) => ({ id, have: own(sv.places, id), kind, ymd: own(sv.places, id) ? sv.places[id] : null }));
  const model = {
    books: doc.books.map((b) => {
      if (b.id === 'caderneta') return { id: b.id, avail: !!cad, count: 0 };
      if (b.id === 'guia') return { id: b.id, avail: !!learn, count: learn ? learn.due : 0 };
      return { id: b.id, avail: true, count: 0 };
    }),
    items, finds, stamps, friends, places,
    words: learn ? { total: learn.total, have: learn.have, due: learn.due, byCat: learn.byCat } : null,
    missions: { done: missions.filter((m) => m.best != null).length, total: missions.length },
    sorte: { off: sv.sorte.off, years: structuredClone(sv.sorte.years) },
    badges: [],
  };
  model.badges = badgesFor(model, doc);
  return model;
}

const yearsOf = (m, id) => (m.items.find((x) => x.id === id) || { years: [] }).years;

export function badgesFor(m, doc) {
  const out = [];
  for (const { id, rule: r } of doc.badges) {
    const add = (year, have) => out.push({ id: year == null ? id : id + '-' + year, family: id, year, have });
    if (r.kind === 'natal-year' || r.kind === 'sorte-year') {
      const ys = r.kind === 'natal-year'
        ? [...new Set(r.items.flatMap((i) => yearsOf(m, i)))].filter((y) => r.items.every((i) => yearsOf(m, i).includes(y)))
        : Object.keys(m.sorte.years).filter((y) => m.sorte.years[y].best >= r.n).map(Number);
      ys.sort((a, b) => a - b);
      if (ys.length) ys.forEach((y) => add(y, true)); else add(null, false);
      continue;
    }
    const f = m.friends, p = m.places;
    const rules = {
      'pets-met': () => f.filter((x) => x.met).length >= r.n,
      'pet-level': () => f.some((x) => x.level >= r.n),
      places: () => p.filter((x) => x.have).length >= r.n,
      'places-all': () => { const l = p.filter((x) => x.kind === 'landmark'); return l.length > 0 && l.every((x) => x.have); },
      words: () => m.words != null && m.words.have >= r.n,
      'stamps-all': () => !!m.stamps && m.stamps.sets.length > 0 && m.stamps.sets.every((s) => s.quiz !== null),
      'missions-all': () => m.missions.total > 0 && m.missions.done === m.missions.total,
    };
    add(null, !!(rules[r.kind] && rules[r.kind]()));
  }
  return out;
}

export function souvenirWords({ doc, model, festasDoc, glossaryPt }) {
  const seen = new Set(glossaryPt || []);
  for (const s of (festasDoc && festasDoc.sets) || []) for (const f of s.finds || []) seen.add(normPt(f.word.pt));
  for (const w of (festasDoc && festasDoc.words) || []) seen.add(normPt(w.word.pt));
  return doc.items
    .filter((r) => model.items.find((x) => x.id === r.id).have && !seen.has(normPt(r.word.pt)))
    .map((r) => ({ key: 'm:' + r.id, line: r.word }));
}
