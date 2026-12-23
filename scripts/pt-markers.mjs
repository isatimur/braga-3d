// Pure helpers for the pt-BR marker check and the register check
// (docs/specs/learn-v1.md 8, scripts/check-pt-markers.mjs). No server, no I/O.
//
// pt-BR markers: a small list of clearly Brazilian forms. Each rule has an id,
// a pattern, a reason and the pt-PT form. It is a net for what LanguageTool
// misses, not a grammar check. "você" is NOT a marker: pt-PT uses it too.
// A line opts out with ptbr_ok: [{ rule, reason }] (the same idea as
// data/lt-exceptions.json: the rule id and a reason that is not empty).

// letters may carry accents, so \b is no use; "not next to a letter" instead
const L = '\\p{L}';
const word = (src) => new RegExp(`(?<!${L})(?:${src})(?!${L})`, 'giu');

// -ando/-endo/-indo/-ondo words that are not gerunds ("está lindo", "está quando?")
const NOT_GERUND = new Set([
  'quando', 'brando', 'bando', 'comando', 'nefando', 'execrando', 'venerando', 'memorando',
  'redondo', 'hediondo', 'lindo', 'findo', 'infindo',
  'tremendo', 'horrendo', 'estupendo', 'stupendo', 'remendo', 'dividendo',
]);
const ESTAR = 'estou|estás|está|estamos|estão|estava|estavas|estávamos|estavam|estive|esteve|estiveste|estivemos|estiveram|estarei|estará|estaremos|estarão|estaria|estariam|esteja|estejam|estejamos|estiver|estiverem|estivesse|estivessem|estar|estando';
const GERUND = new RegExp(`(?<!${L})(?:${ESTAR})\\s+(${L}+(?:ando|endo|ondo)|${L}*indo)(?!${L})`, 'giu');
// a name after estar ("estava Armando") is not a gerund; an ALL CAPS word still is
const isName = (w) => /^\p{Lu}/u.test(w) && w !== w.toUpperCase();

export const PTBR_RULES = [
  { id: 'estar-gerund', pattern: GERUND, skip: (m) => NOT_GERUND.has(m[1].toLowerCase()) || isName(m[1]), reason: 'estar + gerund is the Brazilian progressive', pt: 'estar a + infinitive ("estou a tocar")' },
  { id: 'onibus', pattern: word('[oô]nibus'), reason: 'Brazilian word for the bus', pt: 'autocarro' },
  { id: 'trem', pattern: word('trem|trens'), reason: 'Brazilian word for the train; pt-PT also has "trem de aterragem" (landing gear), so a line with that sense opts out with ptbr_ok { rule, reason }', pt: 'comboio' },
  { id: 'cafe-da-manha', pattern: word('caf[eé][\\s-]+da[\\s-]+manh[aã]'), reason: 'Brazilian phrase for breakfast', pt: 'pequeno-almoço' },
  { id: 'banheiro', pattern: word('banheiros?'), reason: 'Brazilian word for the bathroom; pt-PT also has "banheiro" for a lifeguard, so a line with that sense opts out with ptbr_ok { rule, reason }', pt: 'casa de banho' },
  { id: 'celular', pattern: word('celular(?:es)?'), reason: 'Brazilian word for the mobile phone; pt-PT also has the adjective "celular" ("membrana celular"), so a line with that sense opts out with ptbr_ok { rule, reason }', pt: 'telemóvel' },
  { id: 'geladeira', pattern: word('geladeiras?'), reason: 'Brazilian word for the fridge', pt: 'frigorífico' },
  { id: 'sorvete', pattern: word('sorvetes?'), reason: 'Brazilian word for ice cream; "sorvete" can also mean a sorbet in pt-PT, so a line with that sense opts out with ptbr_ok { rule, reason }', pt: 'gelado' },
  { id: 'suco', pattern: word('sucos?'), reason: 'Brazilian word for juice; pt-PT also has "suco gástrico" (gastric juice), so a line with that sense opts out with ptbr_ok { rule, reason }', pt: 'sumo' },
  { id: 'xicara', pattern: word('x[ií]caras?'), reason: 'Brazilian word for the cup', pt: 'chávena' },
  { id: 'carteira-de-motorista', pattern: word('carteira\\s+de\\s+motorista'), reason: 'Brazilian phrase for the driving licence', pt: 'carta de condução' },
];

// every pt-BR marker in one pt text -> [{ rule, text, index, reason, pt }]
export function findPtBr(pt, rules = PTBR_RULES) {
  const out = [];
  for (const r of rules) {
    for (const m of pt.matchAll(r.pattern)) {
      if (r.skip?.(m)) continue;
      out.push({ rule: r.id, text: m[0], index: m.index, reason: r.reason, pt: r.pt });
    }
  }
  return out;
}

// a marker is excused when the line has ptbr_ok with this rule id and a reason
export function excusedPtBr(line, hit) {
  const ok = line?.ptbr_ok;
  return Array.isArray(ok) && ok.some((e) => e && e.rule === hit.rule && typeof e.reason === 'string' && e.reason.trim() !== '');
}

// a ptbr_ok entry that names no rule of the list, or has no reason, is itself an error
export function badOptOuts(line, rules = PTBR_RULES) {
  const ok = line?.ptbr_ok;
  if (ok === undefined) return [];
  if (!Array.isArray(ok)) return ['ptbr_ok must be an array of { rule, reason }'];
  const ids = new Set(rules.map((r) => r.id));
  const bad = [];
  ok.forEach((e, i) => {
    if (!e || !ids.has(e.rule)) bad.push(`ptbr_ok[${i}]: unknown rule ${JSON.stringify(e?.rule)}`);
    else if (typeof e.reason !== 'string' || !e.reason.trim()) bad.push(`ptbr_ok[${i}]: rule ${e.rule} has no reason`);
  });
  return bad;
}

// the files both checks read; only learn.json must exist
export const PT_FILES = ['data/learn.json', 'data/calendar.json', 'data/festas.json', 'data/mochila.json', 'data/pets.json', 'data/locals.json'];
export const PT_REQUIRED = 'data/learn.json';

// a line that is a bare word or phrase, sent as "Isto é <pt>." by check-pt.mjs
export function isFramed(path) {
  return /^data\/learn\.json\.glossary\[\d+\]\.line$/.test(path)
    || /^data\/learn\.json\.ui\.mark_[a-z]+$/.test(path) // "o til (~)", used inside "falta {marks}"
    || /^data\/festas\.json\..*\.word$/.test(path)
    || /^data\/mochila\.json\.items\[\d+\]\.word$/.test(path)
    || /^data\/pets\.json\.breeds\[\d+\]\.label$/.test(path)
    || /^data\/locals\.json\.ui\.(ahead|right|behind|left)$/.test(path);
}

// every line { pt, ... } with its path, in file order
export function lines(node, path, out = []) {
  if (Array.isArray(node)) node.forEach((v, i) => lines(v, `${path}[${i}]`, out));
  else if (node && typeof node === 'object') {
    if (typeof node.pt === 'string') out.push({ path, line: node });
    for (const [k, v] of Object.entries(node)) if (k !== 'pt') lines(v, `${path}.${k}`, out);
  }
  return out;
}

// ---- register
// No register field exists in the data, so these are heuristics and the check
// only advises. "tu" forms: the pronoun, its clitic and possessives, and the
// common 2nd person verb forms. Formal forms: você, o senhor, a senhora, and
// the possessives seu/sua (third person, so formal toward one person).
const TU = word('tu|ti|contigo|teu|tua|teus|tuas|te|vais|queres|podes|tens|estás|sabes|fazes|és|precisas|vens|deves|gostas');
const FORMAL = word('você|vocês|o\\s+senhor|a\\s+senhora|os\\s+senhores|as\\s+senhoras|seu|sua|seus|suas|lhe|lhes');

export function registerOf(pt) {
  const tu = [...pt.matchAll(TU)].map((m) => m[0].toLowerCase());
  const formal = [...pt.matchAll(FORMAL)].map((m) => m[0].toLowerCase());
  return { tu, formal };
}

// one line that uses both -> { tu, formal }, else null
export function mixedLine(pt) {
  const r = registerOf(pt);
  return r.tu.length && r.formal.length ? r : null;
}

// speakers: { name: [{ path, pt }] } -> [{ speaker, tu: [paths], formal: [paths] }] for each speaker who uses both
export function mixedSpeakers(speakers) {
  const out = [];
  for (const [speaker, ls] of Object.entries(speakers)) {
    const tu = [];
    const formal = [];
    for (const { path, pt } of ls) {
      const r = registerOf(pt);
      if (r.tu.length) tu.push(path);
      if (r.formal.length) formal.push(path);
    }
    if (tu.length && formal.length) out.push({ speaker, tu, formal });
  }
  return out;
}
