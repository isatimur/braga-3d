#!/usr/bin/env node
// The pt-BR marker check and the register check (docs/specs/learn-v1.md 8),
// `npm run check:pt-markers`, and a step of `npm run verify`. No server.
//
//   - pt-BR markers: every line { pt } in data/learn.json, and in data/calendar.json,
//     data/festas.json, data/mochila.json, data/pets.json when they exist (the
//     same tree walk as check-pt.mjs), is matched against PTBR_RULES
//     (scripts/pt-markers.mjs). A hit fails, unless the line has
//     ptbr_ok: [{ rule, reason }] for that rule. A bad ptbr_ok entry fails too.
//   - Register (advisory, exit 0): each speaker keeps one form of address. The
//     data has no register field, so the check only prints the lines that mix
//     "tu" forms with "você / o senhor" forms, and each speaker who does.
//
// Exit: 0 pass; 1 a pt-BR marker, a bad ptbr_ok, a missing data/learn.json or no line seen.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PTBR_RULES, PT_FILES, PT_REQUIRED, findPtBr, excusedPtBr, badOptOuts, lines, mixedLine, mixedSpeakers } from './pt-markers.mjs';

const REPO = new URL('../', import.meta.url);

// who says which learn.json line: { speaker: [{ path, pt }] }
export function collectSpeakers(learn) {
  const speakers = {};
  const speak = (who, path, line) => {
    if (who && line && typeof line.pt === 'string') (speakers[who] ??= []).push({ path, pt: line.pt });
  };
  if (learn) {
    const m = learn.mission;
    for (const k of ['ask', 'done', 'dropped']) speak(m?.giver, `mission.${k}`, m?.[k]);
    const e = learn.errand;
    e?.greet?.forEach((g, i) => speak(e.speaker, `errand.greet[${i}].line`, g.line));
    e?.choices?.forEach((c, i) => speak(e.speaker, `errand.choices[${i}].reply`, c.reply));
    speak(e?.speaker, 'errand.farewell.line', e?.farewell?.line);
  }
  return speakers;
}

// the whole check on the files under root -> { seen, fails, advice, speakers }; prints through log
export function run({ root = REPO, files = PT_FILES, log = console.log } = {}) {
  const fails = [];
  let seen = 0;
  const docs = {};
  for (const name of files) {
    const url = new URL(name, root);
    if (!existsSync(url)) {
      if (name === PT_REQUIRED) fails.push(`${name} is missing`);
      else log(`no ${name}, skipped`);
      continue;
    }
    const doc = JSON.parse(readFileSync(url, 'utf8'));
    docs[name] = doc;
    for (const { path, line } of lines(doc, name)) {
      seen++;
      for (const msg of badOptOuts(line)) fails.push(`${path}: ${msg}`);
      for (const hit of findPtBr(line.pt)) {
        if (excusedPtBr(line, hit)) continue;
        fails.push(`${path}: pt-BR "${hit.text}" (${hit.rule}: ${hit.reason}; pt-PT: ${hit.pt}) in ${JSON.stringify(line.pt)}`);
      }
    }
  }
  if (seen === 0) fails.push('no pt line was checked');
  log(`${seen} lines checked against ${PTBR_RULES.length} pt-BR rules`);
  for (const f of fails) log(`FAIL ${f}`);

  // ---- register (advisory)
  const speakers = collectSpeakers(docs[PT_REQUIRED]);
  const advice = [];
  for (const [name, doc] of Object.entries(docs)) {
    for (const { path, line } of lines(doc, name)) {
      const r = mixedLine(line.pt);
      if (r) advice.push(`line mixes tu (${r.tu.join(', ')}) and formal (${r.formal.join(', ')}): ${path} ${JSON.stringify(line.pt)}`);
    }
  }
  for (const s of mixedSpeakers(speakers)) {
    advice.push(`speaker "${s.speaker}" mixes tu (${s.tu.join(', ')}) and formal (${s.formal.join(', ')})`);
  }
  log(`\nregister (advisory, ${Object.keys(speakers).length} speakers): ${advice.length ? `${advice.length} finding(s)` : 'no mixed lines or speakers'}`);
  for (const a of advice) log(`advise ${a}`);
  log(fails.length ? `\n${fails.length} FAILED` : '\ncheck:pt-markers: OK');
  return { seen, fails, advice, speakers };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  process.exit(run().fails.length ? 1 : 0);
}
