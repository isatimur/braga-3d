// The review packet, the pure part (docs/learn-review.md).
// It walks data/learn.json for every line { pt, ... } and gives each a stable id.
// It applies a reviewer's answers as small text edits.
// So the diff shows only the review, and the hand layout stays.
// Used by scripts/learn-review-export.mjs and scripts/learn-review-import.mjs.
import { createHash } from 'node:crypto';

export const ANSWERS_FORMAT = 'braga-learn-review-v1';

// ---- a JSON parser that keeps the text span of every value
// node = { start, end, value, props?: [{ key, node }], items?: [node] }
export function scan(text) {
  let i = 0;
  const ws = () => { while (i < text.length && /\s/.test(text[i])) i++; };
  const bad = (m) => { throw new SyntaxError(`${m} at offset ${i}`); };
  const str = () => {
    let j = i + 1;
    while (j < text.length && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
    if (j >= text.length) bad('unterminated string');
    const s = JSON.parse(text.slice(i, j + 1));
    i = j + 1;
    return s;
  };
  const val = () => {
    ws();
    const start = i;
    const c = text[i];
    if (c === '{') {
      i++;
      const props = [];
      const value = {};
      const keys = new Set();
      ws();
      if (text[i] === '}') i++;
      else for (;;) {
        ws();
        if (text[i] !== '"') bad('expected a key');
        const key = str();
        if (keys.has(key)) bad(`duplicate key ${JSON.stringify(key)}`);
        keys.add(key);
        ws();
        if (text[i++] !== ':') bad('expected ":"');
        const node = val();
        props.push({ key, node });
        Object.defineProperty(value, key, { value: node.value, enumerable: true, writable: true, configurable: true });
        ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === '}') { i++; break; }
        bad('expected "," or "}"');
      }
      return { start, end: i, value, props };
    }
    if (c === '[') {
      i++;
      const items = [];
      ws();
      if (text[i] === ']') i++;
      else for (;;) {
        items.push(val());
        ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === ']') { i++; break; }
        bad('expected "," or "]"');
      }
      return { start, end: i, value: items.map((n) => n.value), items };
    }
    if (c === '"') { const value = str(); return { start, end: i, value }; }
    const m = /-?\d+(\.\d+)?([eE][+-]?\d+)?|true|false|null/y;
    m.lastIndex = i;
    const hit = m.exec(text);
    if (!hit) bad('unexpected token');
    i = m.lastIndex;
    return { start, end: i, value: JSON.parse(hit[0]) };
  };
  const root = val();
  ws();
  if (i !== text.length) bad('text after the value');
  return root;
}

// ---- the walk
const pad2 = (n) => String(n).padStart(2, '0');
const hh = (h) => `${pad2(h)}:00`;
const FIELD = {
  title: 'mission title', ask: 'mission request', goal: 'mission goal', done: 'mission thanks', giveup: 'give-up button',
  dropped: 'give-up reply', line: 'text', say: 'what the player says', reply: 'reply', note: 'teaching note',
  thanks_note: 'teaching note',
};

// who says it, where and when, from the path keys and the data around it
function context(segs, root) {
  const [top, ...rest] = segs;
  const field = segs[segs.length - 1];
  const c = { section: top, who: '', where: '', when: '', field: FIELD[field] || field };
  const e = root.errand || {};
  const learner = 'The player (a choice they can pick)';
  if (top === 'ui') {
    c.section = 'ui'; c.who = 'The app (a button or label)'; c.where = `Interface text "${rest[0]}"`; c.field = 'interface text';
  } else if (top === 'mission') {
    const m = root.mission || {};
    c.who = field === 'ask' || field === 'done' ? `${m.giver} (gives the mission)` : 'The app (mission text)';
    c.where = `Mission "${m.id}"${Array.isArray(m.stops) ? `, stops: ${m.stops.join(' then ')}` : ''}`;
  } else if (top === 'errand') {
    c.where = `Errand at "${e.speaker}"`;
    const [kind, id] = rest;
    if (kind === 'greet') {
      const g = (e.greet || []).find((x) => x.id === id) || {};
      c.who = e.speaker; c.field = 'greeting';
      if (Number.isFinite(g.from_h)) c.when = `greeting when the local time is ${hh(g.from_h)} to ${hh(g.to_h)}`;
    } else if (kind === 'choices') {
      const ch = (e.choices || []).find((x) => x.id === id) || {};
      c.who = field === 'reply' ? e.speaker : field === 'say' ? learner : 'The app (teaching note)';
      c.when = `choice "${id}" (${ch.kind})`;
    } else if (kind === 'thanks') {
      c.who = learner; c.when = `thanks option "${id}"`;
    } else if (kind === 'thanks_note') {
      c.who = 'The app (teaching note)'; c.field = 'teaching note';
    } else if (kind === 'farewell') {
      c.who = e.speaker; c.field = 'goodbye';
    }
  } else if (top === 'glossary') {
    const w = (root.glossary || []).find((x) => x.id === rest[0]) || {};
    c.who = 'Word card'; c.where = `Word list: ${w.article ? `${w.article} ` : ''}${w.word || rest[0]}`;
    c.field = field === 'note' ? 'teaching note' : 'word';
  } else if (top === 'phrases') {
    c.who = 'Phrase card (the player learns it)'; c.where = `Phrase "${rest[0]}"`; c.field = 'phrase';
  }
  return c;
}

// every object with a pt string, in file order: { id, path, node, line, ctx }.
// The id uses an array item's own id, not its index, so it survives a reorder.
export function walkSpans(rootNode) {
  const root = rootNode.value;
  const out = [];
  const seen = new Set();
  const go = (node, segs) => {
    if (node.items) {
      node.items.forEach((n, i) => go(n, [...segs, typeof n.value?.id === 'string' ? n.value.id : String(i)]));
    } else if (node.props) {
      if (typeof node.value.pt === 'string') {
        const id = segs.join('.');
        if (seen.has(id)) throw new Error(`duplicate line id ${id}`);
        seen.add(id);
        out.push({ id, node, line: node.value, ctx: context(segs, root) });
      }
      for (const { key, node: n } of node.props) if (key !== 'pt') go(n, [...segs, key]);
    }
  };
  go(rootNode, []);
  return out;
}

// plain data in, rows out (the tests and the export use this)
export const walkLines = (data) => walkSpans(scan(JSON.stringify(data))).map(({ id, line, ctx }) => ({ id, line, ctx }));

// a short fingerprint of the ids and pt texts: ties an answers file to its export
export const fingerprint = (rows) => createHash('sha256').update(rows.map((r) => `${r.id}\t${r.line.pt}`).join('\n')).digest('hex').slice(0, 12);

// rows for the review page
export function buildRows(data) {
  return walkLines(data).map(({ id, line, ctx }) => {
    const row = { id, section: ctx.section, who: ctx.who, where: ctx.where, when: ctx.when, field: ctx.field, pt: line.pt, en: line.en ?? '', ru: line.ru ?? '', reviewed: line.reviewed === true };
    if (line.deliberate_error) row.deliberate = { wrong: line.deliberate_error.wrong, right: line.deliberate_error.right };
    return row;
  });
}

// ---- answers
// answers = { format, answers: [{ id, original_pt, verdict: 'ok' | 'change', new_pt?, reason? }] }
// problems: unknown ids, stale originals (the pt moved on since the export), bad entries
// U+0000-U+001F (tab, line breaks), U+2028 and U+2029 never belong in one line
const CONTROL = /[\u0000-\u001f\u2028\u2029]/;
// the {name} tokens of a text, sorted, as one string
const placeholders = (s) => (s.match(/\{[^{}]*\}/g) || []).sort().join(' ');

export function checkAnswers(doc, rows) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const p = { unknown: [], stale: [], invalid: [] };
  const seen = new Set();
  const good = [];
  if (!doc || doc.format !== ANSWERS_FORMAT || !Array.isArray(doc.answers)) {
    p.invalid.push(`not a review answers file (format must be "${ANSWERS_FORMAT}" with an answers array)`);
    return { problems: p, answers: good };
  }
  for (const a of doc.answers) {
    const id = a?.id;
    if (typeof id !== 'string') { p.invalid.push(`an answer without an id: ${JSON.stringify(a)}`); continue; }
    const row = byId.get(id);
    if (!row) { p.unknown.push(id); continue; }
    if (seen.has(id)) { p.invalid.push(`${id}: answered twice`); continue; }
    seen.add(id);
    if (a.original_pt !== row.line.pt) { p.stale.push({ id, exported: a.original_pt, now: row.line.pt }); continue; }
    if (a.verdict === 'ok') { good.push({ id, verdict: 'ok' }); continue; }
    if (a.verdict === 'change') {
      if (typeof a.new_pt === 'string' && CONTROL.test(a.new_pt)) { p.invalid.push(`${id}: the corrected text has a control character (a line break or a tab)`); continue; }
      const next = typeof a.new_pt === 'string' ? a.new_pt.trim() : '';
      if (!next) { p.invalid.push(`${id}: "change" without a corrected text`); continue; }
      if (next === row.line.pt) { p.invalid.push(`${id}: "change" but the text is the same`); continue; }
      if (placeholders(next) !== placeholders(row.line.pt)) { p.invalid.push(`${id}: the {placeholders} differ from the original (${placeholders(row.line.pt) || 'none'})`); continue; }
      good.push({ id, verdict: 'change', new_pt: next, reason: typeof a.reason === 'string' ? a.reason.trim() : '' });
      continue;
    }
    p.invalid.push(`${id}: verdict must be "ok" or "change"`);
  }
  return { problems: p, answers: good };
}

export const hasProblems = (p) => p.unknown.length + p.stale.length + p.invalid.length > 0;

const entryText = (o) => `{ ${Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ')} }`;

// Apply checked answers to the file text.
// It edits only the touched lines (the pt text and the reviewed flag), the
// review header and review_log. So the hand layout stays.
// Returns { text, summary, status, problems, warnings, answers }.
// On problems the text is unchanged.
//
// status: the gate (src/learn.js) and the data tests know only 'not-reviewed'
// and 'reviewed'. 'reviewed' needs every line reviewed.
// A partial review keeps 'not-reviewed', so the public gate stays closed.
// Then the reviewer and the date go only into review_log entries.
// The last import that completes the set sets 'reviewed', the reviewer and the date.
export function applyAnswers(text, doc, { reviewer, today }) {
  const root = scan(text);
  const spans = walkSpans(root);
  const rows = spans.map(({ id, line }) => ({ id, line }));
  const { problems, answers } = checkAnswers(doc, rows);
  const summary = { ok: 0, changed: 0, total: spans.length, reviewed: 0, left: 0, log: [] };
  const warnings = [];
  if (!hasProblems(problems)) {
    const byId0 = new Map(spans.map((s) => [s.id, s]));
    for (const a of answers) {
      if (!byId0.get(a.id).node.props.some((q) => q.key === 'reviewed')) problems.invalid.push(`${a.id}: the line in the file has no "reviewed" key`);
    }
    if (!root.props?.some((q) => q.key === 'review')) problems.invalid.push('the file has no "review" key');
  }
  if (hasProblems(problems)) return { text, summary, status: null, problems, warnings, answers };
  if (doc.fingerprint && doc.fingerprint !== fingerprint(rows)) {
    warnings.push(`the answers file fingerprint ${doc.fingerprint} differs from the file now (${fingerprint(rows)}). The Portuguese changed since the export. Every line is still checked against its original text.`);
  }

  const byId = new Map(spans.map((s) => [s.id, s]));
  const edits = [];
  const replace = (node, to) => edits.push({ start: node.start, end: node.end, to });
  const prop = (node, key) => node.props.find((p) => p.key === key)?.node;
  const done = new Set(spans.filter((s) => s.line.reviewed === true).map((s) => s.id));
  for (const a of answers) {
    const { node, line } = byId.get(a.id);
    const flag = prop(node, 'reviewed');
    if (a.verdict === 'change') {
      replace(prop(node, 'pt'), JSON.stringify(a.new_pt));
      summary.changed++;
      summary.log.push({ id: a.id, old: line.pt, new: a.new_pt, reason: a.reason, reviewer, on: today });
    } else summary.ok++;
    if (flag.value !== true) replace(flag, 'true');
    done.add(a.id);
  }
  summary.reviewed = done.size;
  summary.left = spans.length - done.size;
  const status = summary.left === 0 ? 'reviewed' : 'not-reviewed';

  const top = new Map(root.props.map((p) => [p.key, p.node]));
  const rv = top.get('review');
  if (status === 'reviewed') replace(rv, entryText({ ...rv.value, status, reviewer, reviewed_on: today }));
  else if (rv.value.status !== status) replace(rv, entryText({ ...rv.value, status }));
  if (summary.log.length) {
    const old = top.get('review_log');
    const all = [...(old ? old.value : []), ...summary.log];
    const body = `[\n${all.map((e) => `    ${entryText(e)}`).join(',\n')}\n  ]`;
    if (old) replace(old, body);
    else {
      const comma = /^\s*,/.exec(text.slice(rv.end));
      if (comma) edits.push({ start: rv.end + comma[0].length, end: rv.end + comma[0].length, to: `\n  "review_log": ${body},` });
      else edits.push({ start: rv.end, end: rv.end, to: `,\n  "review_log": ${body}` });
    }
  }
  let out = text;
  for (const e of edits.sort((a, b) => b.start - a.start || b.end - a.end)) out = out.slice(0, e.start) + e.to + out.slice(e.end);
  return { text: out, summary, status, problems, warnings, answers };
}

// The check before a write (pure). Parses the new text again and compares it
// with the old text. Returns a list of error messages; an empty list means safe.
// - every pt is the same, except the answered Change ids (they equal new_pt)
// - the count of reviewed:true lines equals summary.reviewed
// - review.status equals the status
export function verifyApplied(oldText, newText, { answers, summary, status }) {
  const errs = [];
  let before;
  let after;
  try {
    before = walkSpans(scan(oldText));
    after = walkSpans(scan(newText));
    JSON.parse(newText);
  } catch (e) {
    return [`the new text does not parse: ${e.message}`];
  }
  if (before.length !== after.length) return [`line count changed: ${before.length} -> ${after.length}`];
  const changes = new Map(answers.filter((a) => a.verdict === 'change').map((a) => [a.id, a.new_pt]));
  before.forEach((b, i) => {
    const a = after[i];
    if (a.id !== b.id) { errs.push(`line order changed at ${b.id}`); return; }
    const want = changes.has(b.id) ? changes.get(b.id) : b.line.pt;
    if (a.line.pt !== want) errs.push(`${b.id}: pt is ${JSON.stringify(a.line.pt)}, expected ${JSON.stringify(want)}`);
  });
  const count = after.filter((s) => s.line.reviewed === true).length;
  if (count !== summary.reviewed) errs.push(`reviewed:true lines: ${count}, expected ${summary.reviewed}`);
  const got = JSON.parse(newText)?.review?.status;
  if (got !== status) errs.push(`review.status is ${JSON.stringify(got)}, expected ${JSON.stringify(status)}`);
  return errs;
}

// ---- the command line of the import script
// -> { answersPath, reviewer, dry, file } or { error }
export function parseArgs(argv, defaultFile) {
  const o = { answersPath: undefined, reviewer: undefined, dry: false, file: defaultFile };
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') o.dry = true;
    else if (a === '--reviewer' || a === '--file') {
      const v = argv[i + 1];
      if (v === undefined || v.startsWith('--')) return { error: `${a} needs a value` };
      i++;
      if (a === '--reviewer') o.reviewer = v.trim();
      else o.file = v;
    } else if (a.startsWith('--')) return { error: `unknown option ${a}` };
    else positional.push(a);
  }
  if (positional.length !== 1) return { error: positional.length ? 'give one answers file only' : 'give the answers file' };
  o.answersPath = positional[0];
  if (!o.reviewer) return { error: '--reviewer "<name>" is required' };
  if (o.reviewer.length > 80) return { error: 'the reviewer name is longer than 80 characters' };
  if (CONTROL.test(o.reviewer)) return { error: 'the reviewer name has a control character' };
  return o;
}

// a line diff (LCS) of two texts, as printable '- n: ...' and '+ n: ...' rows
export function lineDiff(a, b) {
  const x = a.split('\n');
  const y = b.split('\n');
  const dp = Array.from({ length: x.length + 1 }, () => new Int32Array(y.length + 1));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out = [];
  let i = 0;
  let j = 0;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) { i++; j++; }
    else if (i < x.length && (j >= y.length || dp[i + 1][j] >= dp[i][j + 1])) out.push(`- ${i + 1}: ${x[i++]}`);
    else out.push(`+ ${j + 1}: ${y[j++]}`);
  }
  return out;
}
