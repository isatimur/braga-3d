// The review page (docs/learn-review.md): one self-contained HTML file for a
// native pt-PT reviewer. Plain HTML, CSS and JS; no network; progress in
// localStorage; "Export answers" downloads the answers JSON that
// scripts/learn-review-import.mjs reads.
import { ANSWERS_FORMAT } from './learn-review-lib.mjs';

// JSON that is safe inside a <script> element
const safeJson = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

// These two functions run in the page and in the tests. They must stay
// self-contained: the page embeds their source text (Function.prototype.toString).
// a = the saved answers by id; { verdict, new_pt, reason }
// -> { out: answers in the file format, bad: ids of "change" answers that cannot be exported }
export function buildAnswers(rows, a) {
  const out = [];
  const bad = [];
  for (const r of rows) {
    const x = a[r.id];
    if (!x || !x.verdict) continue;
    if (x.verdict === 'ok') { out.push({ id: r.id, original_pt: r.pt, verdict: 'ok' }); continue; }
    const np = (x.new_pt || '').trim();
    if (!np || np === r.pt || /[\u0000-\u001f\u2028\u2029]/.test(np)) { bad.push(r.id); continue; }
    out.push({ id: r.id, original_pt: r.pt, verdict: 'change', new_pt: np, reason: (x.reason || '').trim() });
  }
  return { out, bad };
}
// a line the file already marks reviewed starts as OK, unless the reviewer answered it
export function seedReviewed(rows, a) {
  for (const r of rows) if (r.reviewed && !a[r.id]) a[r.id] = { verdict: 'ok' };
  return a;
}

const CLIENT = `
${buildAnswers.toString()}
${seedReviewed.toString()}
const D = JSON.parse(document.getElementById('data').textContent);
const KEY = 'braga-learn-review:' + D.fingerprint;
let S = {};
try { S = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { S = {}; }
S.a = seedReviewed(D.rows, S.a || {});
S.name = S.name || '';
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const list = document.getElementById('rows');
const cards = new Map();
const answered = () => D.rows.filter((r) => S.a[r.id] && S.a[r.id].verdict).length;
function applyFilter() {
  const f = document.getElementById('filter').value;
  for (const r of D.rows) {
    const v = (S.a[r.id] || {}).verdict || '';
    cards.get(r.id).hidden = (f === 'todo' && !!v) || (f === 'change' && v !== 'change') || (f === 'ok' && v !== 'ok');
  }
}
function progress() {
  const n = answered();
  document.getElementById('count').textContent = n + ' of ' + D.rows.length + ' lines answered';
  document.getElementById('bar').style.width = (100 * n / D.rows.length) + '%';
  applyFilter();
}
function paint(r, card) {
  const a = S.a[r.id] || {};
  card.dataset.verdict = a.verdict || '';
  card.querySelector('.fix').hidden = a.verdict !== 'change';
}
let section = '';
for (const r of D.rows) {
  if (r.section !== section) {
    section = r.section;
    const h = el('h2', 'sec');
    const parts = (D.sections[section] || section).split(' - ');
    const first = el('span', '', parts[0]); first.lang = 'pt-PT';
    h.append(first);
    if (parts.length > 1) h.append(document.createTextNode(' - ' + parts.slice(1).join(' - ')));
    list.append(h);
  }
  const card = el('article', 'row');
  card.id = r.id;
  const idRow = el('div', 'id', r.id);
  if (r.reviewed) idRow.append(document.createTextNode(' - '), Object.assign(el('span', '', 'já revista'), { lang: 'pt-PT' }), document.createTextNode(' / already reviewed (starts as OK)'));
  card.append(idRow);
  const meta = el('div', 'meta');
  for (const [k, v] of [['Who says it', r.who], ['Where', r.where], ['When', r.when], ['Kind', r.field]]) {
    if (!v) continue;
    const s = el('span'); s.append(el('b', '', k + ': '), document.createTextNode(v)); meta.append(s);
  }
  card.append(meta);
  const pt = el('p', 'pt', r.pt); pt.lang = 'pt-PT';
  card.append(pt);
  const tr = el('div', 'tr');
  tr.append(el('span', '', 'EN  ' + r.en), el('span', '', 'RU  ' + r.ru));
  card.append(tr);
  if (r.deliberate) card.append(el('p', 'warn', 'Deliberate mistake, on purpose: the app teaches "' + r.deliberate.right + '" by showing "' + r.deliberate.wrong + '". Mark OK if that is a real mistake a learner would make.'));
  const fix = el('div', 'fix');
  fix.hidden = true;
  const l1 = el('label', '', 'Corrected Portuguese (pt-PT)');
  const fixIn = el('textarea'); fixIn.rows = 2; fixIn.lang = 'pt-PT'; fixIn.value = (S.a[r.id] || {}).new_pt ?? r.pt;
  fixIn.addEventListener('input', () => { (S.a[r.id] = S.a[r.id] || {}).new_pt = fixIn.value; save(); });
  l1.append(fixIn);
  const l2 = el('label', '', 'Why (a short reason)');
  const why = el('input'); why.type = 'text'; why.value = (S.a[r.id] || {}).reason || '';
  why.addEventListener('input', () => { (S.a[r.id] = S.a[r.id] || {}).reason = why.value; save(); });
  l2.append(why);
  fix.append(l1, l2);
  const ctl = el('div', 'ctl');
  for (const [v, label] of [['ok', 'OK'], ['change', 'Change']]) {
    const lab = el('label', 'btn ' + v);
    const inp = el('input'); inp.type = 'radio'; inp.name = 'v-' + r.id; inp.value = v;
    inp.checked = (S.a[r.id] || {}).verdict === v;
    inp.addEventListener('change', () => {
      const a = S.a[r.id] = S.a[r.id] || {};
      a.verdict = v;
      if (v === 'change' && a.new_pt === undefined) { a.new_pt = r.pt; fixIn.value = r.pt; }
      save(); paint(r, card); progress();
    });
    lab.append(inp, document.createTextNode(' ' + label));
    ctl.append(lab);
  }
  const clear = el('button', 'link', 'clear'); clear.type = 'button';
  clear.addEventListener('click', () => { delete S.a[r.id]; card.querySelectorAll('input[type=radio]').forEach((i) => { i.checked = false; }); fixIn.value = r.pt; why.value = ''; save(); paint(r, card); progress(); });
  ctl.append(clear);
  card.append(ctl, fix);
  cards.set(r.id, card);
  list.append(card);
  paint(r, card);
}
const nm = document.getElementById('name');
nm.value = S.name;
nm.addEventListener('input', () => { S.name = nm.value; save(); });
document.getElementById('filter').addEventListener('change', applyFilter);
document.getElementById('export').addEventListener('click', () => {
  const { out, bad } = buildAnswers(D.rows, S.a);
  if (bad.length) {
    alert('These lines say "Change" but the Portuguese is empty, the same as before, or has a line break. Fix them, or press clear:\\n' + bad.join('\\n'));
    location.hash = bad[0];
    return;
  }
  const left = D.rows.length - out.length;
  if (left && !confirm(left + ' lines are not answered yet. Export what you have so far?')) return;
  const doc = { format: D.format, fingerprint: D.fingerprint, exported_on: D.exported_on, reviewer_hint: S.name.trim(), answers: out };
  const url = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }));
  const a = el('a'); a.href = url; a.download = 'learn-review-answers-' + new Date().toISOString().slice(0, 10) + '.json';
  document.body.append(a); a.click(); a.remove(); URL.revokeObjectURL(url);
});
document.getElementById('reset').addEventListener('click', () => {
  if (confirm('Delete all your answers on this page?')) { try { localStorage.removeItem(KEY); } catch {} location.reload(); }
});
progress();
`;

const CSS = `
:root{color-scheme:light}*{box-sizing:border-box}
body{font:16px/1.5 system-ui,sans-serif;margin:0;background:#f4f1ea;color:#1c1b19}
header{position:sticky;top:0;z-index:2;background:#fffdf8;border-bottom:1px solid #d8d2c4;padding:10px 16px}
header h1{font-size:18px;margin:0 0 4px}
.bar{height:6px;background:#e3ddcf;border-radius:3px;overflow:hidden;margin:6px 0}#bar{height:100%;width:0;background:#2e7d4f}
.top{display:flex;flex-wrap:wrap;gap:10px;align-items:center;font-size:14px}
main{max-width:860px;margin:0 auto;padding:12px 16px 80px}
.how{background:#fffdf8;border:1px solid #d8d2c4;border-radius:8px;padding:8px 14px;margin:12px 0;font-size:15px}
.sec{font-size:17px;margin:28px 0 6px;border-bottom:2px solid #1c1b19;padding-bottom:2px}
.row{background:#fffdf8;border:1px solid #d8d2c4;border-left:6px solid #d8d2c4;border-radius:8px;padding:10px 14px;margin:10px 0}
.row[data-verdict=ok]{border-left-color:#2e7d4f}.row[data-verdict=change]{border-left-color:#c2641b}
.id{font:12px ui-monospace,monospace;color:#7a7568}
.meta{display:flex;flex-wrap:wrap;gap:2px 16px;font-size:13px;color:#4a4639;margin:2px 0}
.pt{font-size:21px;margin:6px 0;font-weight:600}
.tr{display:grid;gap:2px;font-size:14px;color:#4a4639}
.warn{background:#fff2d6;border-radius:6px;padding:4px 8px;font-size:13px}
.ctl{display:flex;gap:10px;align-items:center;margin-top:8px}
.btn{border:2px solid #b9b2a2;border-radius:6px;padding:4px 14px;cursor:pointer;font-weight:600;background:#fff}
.btn:has(input:checked).ok{background:#2e7d4f;border-color:#2e7d4f;color:#fff}.btn:has(input:checked).change{background:#c2641b;border-color:#c2641b;color:#fff}
.link{background:none;border:0;color:#6a6556;text-decoration:underline;cursor:pointer}
.fix label{display:block;font-size:13px;margin-top:6px}.fix textarea,.fix input{display:block;width:100%;font:inherit;padding:6px;margin-top:2px}
[hidden]{display:none!important}
`;

export const SECTIONS = {
  ui: 'Interface - Interface',
  mission: 'Missão - Mission',
  errand: 'Recado na pastelaria - Errand at the pastry shop',
  glossary: 'Vocabulário - Word list',
  phrases: 'Frases - Phrases',
};

// rows: from buildRows; meta: { fingerprint, exported_on }
export function renderHtml(rows, meta) {
  const data = { format: ANSWERS_FORMAT, fingerprint: meta.fingerprint, exported_on: meta.exported_on, sections: SECTIONS, rows };
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Portuguese review (pt-PT) - Braga 3D</title>
<style>${CSS}</style></head><body>
<header>
<h1><span lang="pt-PT">Revisão do português (pt-PT)</span> <span style="font-weight:400">- Portuguese review, Braga 3D</span></h1>
<div class="top"><span id="count"></span>
<label>Your name <input id="name" type="text" size="18"></label>
<label>Show <select id="filter"><option value="all">all lines</option><option value="todo">not answered</option><option value="ok">OK</option><option value="change">to change</option></select></label>
<button id="export" type="button">Export answers</button> <button id="reset" type="button" class="link">start over</button></div>
<div class="bar"><div id="bar"></div></div>
</header>
<main>
<section class="how"><h2 style="font-size:16px;margin:4px 0"><span lang="pt-PT">Instruções</span> - how this works</h2>
<p>Thank you for reading this text. Every line below is Portuguese that learners will read in a map game of Braga. It should be European Portuguese (pt-PT, post-2009 spelling). For each line, press <b>OK</b> if it is correct, natural and polite for who says it. Press <b>Change</b> if not, then write the corrected line and a short reason. English and Russian are there only to show the meaning. Your answers are saved in this browser as you go, so you can close the page and come back. Press <b>Export answers</b> and send the file you get.</p></section>
<div id="rows"></div>
</main>
<script id="data" type="application/json">${safeJson(data)}</script>
<script>${CLIENT}</script>
</body></html>
`;
}
