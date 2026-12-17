// Learning v1, production cards (docs/specs/learn-v1.md, "B5: typed answers"):
// the comparator and the feedback model. No DOM, no browser global, no import:
// Node imports this (scripts/learn-typing.test.mjs).
//
//   compareAnswer(input, accept) -> result { ok, kind, answer, ... }
//   feedback(result, T)          -> { ok, text, diff, answer }
//
// accept is the card's list of right answers; the first is the canonical one.
// T(key) returns a template of the UI language (data/learn.json ui.fb_*), with
// {name} holes. Nothing here knows a language.

// ---- text
const NOT_WORD = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;
// the words of a text, as typed (case and accents kept); the punctuation around a
// word goes, so the final ?/!/. and commas never count
export function words(s) {
  return String(s ?? '').normalize('NFC').replace(/[‘’]/g, "'").split(/\s+/u)
    .map((w) => w.replace(NOT_WORD, '')).filter(Boolean);
}
const lower = (w) => w.toLocaleLowerCase('pt-PT');
export const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '');
const key = (w) => lower(w);
const fkey = (w) => fold(lower(w));

// ---- accents: which mark is missing on a word
const MARKS = { '̃': 'til', '́': 'acute', '̀': 'grave', '̂': 'circ', '̧': 'cedil' };
// letters of a word as [base, 'marks'] pairs, in NFD
function letters(w) {
  const out = [];
  for (const ch of lower(w).normalize('NFD')) {
    if (/\p{M}/u.test(ch) && out.length) out[out.length - 1][1] += ch;
    else out.push([ch, '']);
  }
  return out;
}
// both words equal after folding: { missing: [mark names], wrong: bool }
function markDiff(right, given) {
  const a = letters(right), b = letters(given);
  const missing = [];
  let wrong = false;
  for (let i = 0; i < a.length; i++) {
    const r = a[i][1], g = b[i]?.[1] ?? '';
    if (r === g) continue;
    for (const m of r) if (!g.includes(m)) { if (g) wrong = true; else missing.push(MARKS[m] ?? 'other'); }
    for (const m of g) if (!r.includes(m)) wrong = true;
  }
  return { missing, wrong };
}

// ---- articles
const ARTICLES = {
  o: { def: true, f: false, pl: false }, a: { def: true, f: true, pl: false },
  os: { def: true, f: false, pl: true }, as: { def: true, f: true, pl: true },
  um: { def: false, f: false, pl: false }, uma: { def: false, f: true, pl: false },
  uns: { def: false, f: false, pl: true }, umas: { def: false, f: true, pl: true },
};
const isArticle = (w) => Object.hasOwn(ARTICLES, fkey(w));
// how two articles differ: 'definite' | 'gender' | 'number' | 'other'
export function articleClass(right, given) {
  const r = ARTICLES[fkey(right)], g = ARTICLES[fkey(given)];
  if (!r || !g) return 'other';
  if (r.def !== g.def) return 'definite';
  if (r.f !== g.f && r.pl === g.pl) return 'gender';
  if (r.pl !== g.pl && r.f === g.f) return 'number';
  return 'other';
}

// ---- distance
// Damerau-Levenshtein, the optimal-string-alignment form: an insert, a delete, a
// replace or a swap of two neighbours costs 1
export function distance(a, b) {
  const A = [...a], B = [...b];
  const d = Array.from({ length: A.length + 1 }, (_, i) => [i, ...Array(B.length).fill(0)]);
  for (let j = 1; j <= B.length; j++) d[0][j] = j;
  for (let i = 1; i <= A.length; i++) {
    for (let j = 1; j <= B.length; j++) {
      const c = A[i - 1] === B[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && A[i - 1] === B[j - 2] && A[i - 2] === B[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[A.length][B.length];
}
const TYPO_MIN_LETTERS = 5;

// ---- the word diff: longest common subsequence on folded words
// -> { you: [{ w, ok }], right: [{ w, ok }] }; ok: the word is in the common run
export function wordDiff(given, right) {
  const g = given.map(fkey), r = right.map(fkey);
  const n = g.length, m = r.length;
  const L = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = g[i] === r[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const you = given.map((w) => ({ w, ok: false })), rt = right.map((w) => ({ w, ok: false }));
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (g[i] === r[j]) { you[i].ok = true; rt[j].ok = true; i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) i++;
    else j++;
  }
  return { you, right: rt, common: L[0][0] };
}

// ---- one candidate against the input; null when the words are the same
const RANK = { accent: 1, hyphen: 2, article: 3, article_missing: 3, order: 4, typo: 5, extra: 6, missing: 6, wrong: 9 };
function diagnose(given, right) {
  const g = given.map(key), r = right.map(key);
  if (g.length === r.length && g.every((w, i) => w === r[i])) return { kind: 'exact' };
  const gf = given.map(fkey), rf = right.map(fkey);
  const same = gf.length === rf.length && gf.every((w, i) => w === rf[i]);
  if (same) {
    const marks = [];
    let wrong = false;
    for (let i = 0; i < right.length; i++) {
      if (key(given[i]) === key(right[i])) continue;
      const d = markDiff(right[i], given[i]);
      if (d.wrong || !d.missing.length) wrong = true;
      for (const m of d.missing) marks.push({ mark: m, word: right[i] });
    }
    return { kind: 'accent', marks, wrong };
  }
  if (gf.join('').replaceAll('-', '') === rf.join('').replaceAll('-', '')) return { kind: 'hyphen' };
  // a different article at the same place, the other words alike
  if (gf.length === rf.length) {
    const at = gf.map((w, i) => (w === rf[i] ? -1 : i)).filter((i) => i >= 0);
    if (at.length === 1 && isArticle(given[at[0]]) && isArticle(right[at[0]])) {
      const i = at[0];
      return { kind: 'article', right: right[i], given: given[i], noun: right[i + 1] ?? null, cls: articleClass(right[i], given[i]), gender: ARTICLES[fkey(right[i])].f ? 'f' : 'm' };
    }
  }
  // the article is left out
  if (gf.length === rf.length - 1) {
    for (let i = 0; i < rf.length; i++) {
      if (isArticle(right[i]) && rf.filter((_, k) => k !== i).every((w, k) => w === gf[k])) return { kind: 'article_missing', right: right[i], noun: right[i + 1] ?? null };
    }
  }
  // the same words in another order
  if (gf.length === rf.length && [...gf].sort().join(' ') === [...rf].sort().join(' ')) return { kind: 'order' };
  // one word with a small slip
  if (gf.length === rf.length) {
    const at = gf.map((w, i) => (w === rf[i] ? -1 : i)).filter((i) => i >= 0);
    if (at.length === 1) {
      const i = at[0];
      if ([...rf[i]].length >= TYPO_MIN_LETTERS && distance(gf[i], rf[i]) <= 1) return { kind: 'typo', word: right[i] };
    }
  }
  const diff = wordDiff(given, right);
  const extra = diff.you.filter((x) => !x.ok).map((x) => x.w);
  const missing = diff.right.filter((x) => !x.ok).map((x) => x.w);
  if (!missing.length && extra.length) return { kind: 'extra', extra };
  if (!extra.length && missing.length) return { kind: 'missing', missing };
  return { kind: 'wrong' };
}

// the closest diagnosis over the accept list; an exact hit anywhere wins
// -> { ok, kind, answer, canonical, ... } (answer: the accepted text it was closest to)
export function compareAnswer(input, accept) {
  const given = words(input);
  const list = (accept || []).filter((s) => typeof s === 'string' && words(s).length);
  const canonical = list[0] ?? '';
  if (!given.length) return { ok: false, kind: 'empty', answer: canonical, canonical, typed: given };
  let best = null;
  for (const text of list) {
    const right = words(text);
    const d = diagnose(given, right);
    if (d.kind === 'exact') return { ok: true, kind: 'exact', answer: text, canonical, alt: text !== canonical, typed: given, ...wordDiffPair(given, right) };
    const cand = { ok: false, ...d, answer: text, canonical, typed: given, ...wordDiffPair(given, right) };
    const rank = (d.kind === 'accent' && d.wrong ? 1.5 : RANK[d.kind]) * 100 - cand.diff.common;
    if (!best || rank < best.rank) best = { rank, cand };
  }
  return best ? best.cand : { ok: false, kind: 'wrong', answer: canonical, canonical, typed: given };
}
function wordDiffPair(given, right) {
  const diff = wordDiff(given, right);
  return { diff, rightWords: right };
}

// ---- feedback: the text in the UI language, built from templates
// the ui keys the templates live under (data/learn.json ui, checked by the unit test)
export const FEEDBACK_KEYS = [
  'type_it', 'type_label', 'type_check', 'type_chars', 'next', 'fb_empty', 'fb_correct', 'fb_correct_alt',
  'fb_accent_one', 'fb_accent_many', 'fb_accent_wrong', 'fb_hyphen',
  'fb_art_gender', 'fb_art_definite', 'fb_art_number', 'fb_art_other', 'fb_art_missing',
  'fb_order', 'fb_typo', 'fb_extra', 'fb_missing', 'fb_wrong',
  'fb_mark_entry', 'fb_def_yes', 'fb_def_no', 'fb_masc', 'fb_fem',
  'mark_til', 'mark_acute', 'mark_grave', 'mark_circ', 'mark_cedil',
];
const fill = (tpl, vars) => String(tpl ?? '').replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const list = (ws) => ws.map((w) => `«${w}»`).join(', ');

// -> { ok, text, diff, answer }; diff is { you, right } when the two lines help, else null
export function feedback(res, T) {
  const f = (k, v = {}) => fill(T(k), v);
  const showDiff = ['order', 'extra', 'missing', 'wrong'].includes(res.kind);
  const out = (text) => ({ ok: res.ok, text, diff: showDiff ? res.diff : null, answer: res.ok && !res.alt ? null : res.answer });
  switch (res.kind) {
    case 'empty': return out(f('fb_empty'));
    case 'exact': return out(res.alt ? f('fb_correct_alt', { answer: res.canonical }) : f('fb_correct'));
    case 'accent': {
      if (res.wrong || !res.marks.length) return out(f('fb_accent_wrong', { word: res.answer }));
      const entries = res.marks.map((m) => f('fb_mark_entry', { mark: T('mark_' + m.mark), word: m.word }));
      return out(f(entries.length === 1 ? 'fb_accent_one' : 'fb_accent_many', { marks: entries.join('; ') }));
    }
    case 'hyphen': return out(f('fb_hyphen'));
    case 'article': {
      const v = { right: res.right, given: res.given, noun: res.noun ?? '' };
      if (res.cls === 'gender' && res.noun) return out(f('fb_art_gender', { ...v, gender: f(res.gender === 'f' ? 'fb_fem' : 'fb_masc') }));
      if (res.cls === 'definite') return out(f('fb_art_definite', { ...v, def: f(ARTICLES[fkey(res.right)].def ? 'fb_def_yes' : 'fb_def_no') }));
      if (res.cls === 'number') return out(f('fb_art_number', v));
      return out(f('fb_art_other', v));
    }
    case 'article_missing': return out(f('fb_art_missing', { article: res.right, noun: res.noun ?? '' }));
    case 'order': return out(f('fb_order'));
    case 'typo': return out(f('fb_typo'));
    case 'extra': return out(f('fb_extra', { words: list(res.extra) }));
    case 'missing': return out(f('fb_missing', { words: list(res.missing) }));
    default: return out(f('fb_wrong'));
  }
}
