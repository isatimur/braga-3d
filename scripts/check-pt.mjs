#!/usr/bin/env node
// The pt-PT grammar gate (docs/specs/learn-v1.md 8), `npm run check:pt`.
//
// Sends the pt of every line (an object with a pt key) in data/learn.json, and
// in data/calendar.json and data/festas.json when they exist, to a LanguageTool server on this
// machine (LT_URL, default http://127.0.0.1:8081; any other host is refused,
// so no text leaves the machine). language=pt-PT, default rules.
//
//   - Two canary lines first (pt-BR, pre-AO90): each must get a match, or the
//     server does not check pt-PT AO90 (exit 1).
//   - An unmarked line with a match fails, unless data/lt-exceptions.json has
//     the same rule id and the exact matched text, with a reason.
//   - A deliberate_error line needs a match that covers `wrong` (coversWrong),
//     with the recorded rule once `rule` is set; its other matches count as
//     unmarked. The right form is sent too, in the glossary frame, and must pass.
//   - lt_ignore spans are masked with ltMask first; a span that is not in the
//     line as a whole span fails.
//   - A glossary line, and a festas word line, goes in the frame "Isto é <pt>." (a lower-case article
//     does not trip the sentence-start rule); a match outside <pt> fails.
//
// Exit: 0 pass; 1 hits or a failed canary; 2 no local server or a non-local
// LT_URL. Not in npm run verify (it needs Java or Docker). Install and start
// steps: printed when the server cannot be reached.
import { existsSync, readFileSync } from 'node:fs';
import { ltMask, coversWrong } from '../src/learn-core.js';

const root = new URL('../', import.meta.url);
const LT_URL = process.env.LT_URL || 'http://127.0.0.1:8081';
const CANARIES = [
  { text: 'Estou tocando no ônibus.', why: 'pt-BR' },
  { text: 'A resposta está correcta.', why: 'pre-AO90 spelling' },
];
const FRAME = 'Isto é ';

let host;
try {
  host = new URL(LT_URL).hostname;
} catch {
  console.log(`refused: not local (LT_URL ${LT_URL} is not a URL)`);
  process.exit(2);
}
if (!['127.0.0.1', 'localhost', '[::1]'].includes(host)) {
  console.log(`refused: not local (${host})`);
  process.exit(2);
}

const INSTALL = `LanguageTool server not reachable at ${LT_URL}. Install once (check df -h ~ first; the zip is about 250 MB):
  mkdir -p ~/.cache/languagetool
  curl -fL -o ~/.cache/languagetool/lt.zip https://languagetool.org/download/LanguageTool-stable.zip
  unzip -q ~/.cache/languagetool/lt.zip -d ~/.cache/languagetool
  mv ~/.cache/languagetool/LanguageTool-*/ ~/.cache/languagetool/current
  rm ~/.cache/languagetool/lt.zip
Start (localhost only):
  java -cp ~/.cache/languagetool/current/languagetool-server.jar org.languagetool.server.HTTPServer --port 8081`;

let version = null;
async function check(text) {
  let r;
  try {
    r = await fetch(new URL('/v2/check', LT_URL), {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ language: 'pt-PT', text }),
    });
  } catch {
    console.log(INSTALL);
    process.exit(2);
  }
  if (!r.ok) {
    console.log(`LanguageTool answered HTTP ${r.status} for ${JSON.stringify(text)}`);
    process.exit(2);
  }
  const j = await r.json();
  version ??= `${j.software?.name ?? 'LanguageTool'} ${j.software?.version ?? '?'} (${j.software?.buildDate ?? 'no build date'})`;
  return (j.matches || []).map((m) => ({ offset: m.offset, length: m.length, rule: m.rule?.id ?? '?', message: m.message, text: text.slice(m.offset, m.offset + m.length) }));
}

// every line { pt, ... } with its path, in file order
function lines(node, path, out = []) {
  if (Array.isArray(node)) node.forEach((v, i) => lines(v, `${path}[${i}]`, out));
  else if (node && typeof node === 'object') {
    if (typeof node.pt === 'string') out.push({ path, line: node });
    for (const [k, v] of Object.entries(node)) if (k !== 'pt') lines(v, `${path}.${k}`, out);
  }
  return out;
}

const exceptions = JSON.parse(readFileSync(new URL('data/lt-exceptions.json', root), 'utf8'));
const excused = (m) => exceptions.some((e) => e.rule === m.rule && e.text === m.text && typeof e.reason === 'string' && e.reason.trim());
const fails = [];
const fail = (msg) => {
  console.log(`FAIL ${msg}`);
  fails.push(msg);
};
const show = (m) => `${m.rule} "${m.text}" (${m.message})`;

// ---- canaries
for (const c of CANARIES) {
  const ms = await check(c.text);
  console.log(`${ms.length ? 'ok  ' : 'FAIL'} canary (${c.why}) ${JSON.stringify(c.text)}: ${ms.map((m) => m.rule).join(', ') || 'no match'}`);
  if (!ms.length) {
    console.log('server does not check pt-PT AO90');
    process.exit(1);
  }
}
console.log(`server ${LT_URL}, ${version}`);

// ---- data
const files = [{ name: 'data/learn.json', required: true }, { name: 'data/calendar.json', required: false }, { name: 'data/festas.json', required: false }, { name: 'data/mochila.json', required: false }, { name: 'data/pets.json', required: false }];
let sent = 0;
for (const f of files) {
  const url = new URL(f.name, root);
  if (!existsSync(url)) {
    if (f.required) fail(`${f.name} is missing`);
    else console.log(`no ${f.name}, skipped`);
    continue;
  }
  const doc = JSON.parse(readFileSync(url, 'utf8'));
  for (const { path, line } of lines(doc, f.name)) {
    const pt = line.pt;
    // glossary lines and festas word lines ("o farnel") go in the frame
    const glossary = /^data\/learn\.json\.glossary\[\d+\]\.line$/.test(path) || /^data\/festas\.json\..*\.word$/.test(path) || /^data\/mochila\.json\.items\[\d+\]\.word$/.test(path);
    const de = line.deliberate_error;
    // lt_ignore: each span whole, then masked
    let text = pt;
    for (const s of line.lt_ignore || []) {
      if (ltMask(pt, [s]) === pt) fail(`${path}: lt_ignore span ${JSON.stringify(s)} is not in the line as a whole span`);
    }
    if (line.lt_ignore?.length) text = ltMask(pt, line.lt_ignore);
    text = text.replace(/\{[a-z]+\}/g, '1'); // a {name} placeholder is sent as a number (data/mochila.json)
    const framed = glossary ? `${FRAME}${text}.` : text;
    const start = glossary ? FRAME.length : 0;
    const ms = await check(framed);
    sent++;
    let caught = false;
    for (const m of ms) {
      const inside = m.offset >= start && m.offset + m.length <= start + text.length;
      if (glossary && !inside) {
        fail(`${path}: frame error ${show(m)} in ${JSON.stringify(framed)}`);
        continue;
      }
      const local = { offset: m.offset - start, length: m.length };
      if (de && coversWrong(local, pt, de.wrong)) {
        console.log(`info ${path}: deliberate error ${JSON.stringify(de.wrong)} caught by rule ${m.rule}${de.rule ? '' : ' (record it in deliberate_error.rule)'}`);
        if (!de.rule || de.rule === m.rule) caught = true;
        continue;
      }
      if (!excused(m)) fail(`${path}: ${show(m)} in ${JSON.stringify(pt)}`);
    }
    if (de && !caught) fail(`${path}: deliberate error not caught: use the fallback error${de.rule ? ` (recorded rule ${de.rule})` : ''}`);
    if (de) {
      // the right form must itself pass
      const right = `${FRAME}${de.right}.`;
      const rm = await check(right);
      sent++;
      for (const m of rm) if (!excused(m)) fail(`${path}.deliberate_error.right: ${show(m)} in ${JSON.stringify(right)}`);
    }
  }
}
console.log(`${sent} texts sent`);
console.log(fails.length ? `\n${fails.length} FAILED` : '\ncheck:pt: OK');
process.exit(fails.length ? 1 : 0);
