#!/usr/bin/env node
// Apply a reviewer's answers to data/learn.json (docs/learn-review.md).
//
//   npm run learn:review-import -- <answers.json> --reviewer "<name>" [--dry-run] [--file data/learn.json]
//
// OK sets reviewed: true. Change replaces the pt, sets reviewed: true and adds
// { id, old, new, reason, reviewer, on } to the top-level review_log.
// It refuses the whole file when an id is unknown or the original pt no longer
// matches (a stale export). It checks the new text before it writes, then
// writes a .tmp file and renames it over the file.
// Exit: 0 applied or dry run; 1 refused; 2 bad use.
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { applyAnswers, hasProblems, lineDiff, parseArgs, verifyApplied } from './learn-review-lib.mjs';

const USAGE = 'usage: learn-review-import <answers.json> --reviewer "<name>" [--dry-run] [--file data/learn.json]';
const opts = parseArgs(process.argv.slice(2), fileURLToPath(new URL('../data/learn.json', import.meta.url)));
if (opts.error) {
  console.log(`${opts.error}\n${USAGE}`);
  process.exit(2);
}
const { answersPath, reviewer, dry, file } = opts;

let text;
let doc;
try {
  text = readFileSync(file, 'utf8');
  doc = JSON.parse(readFileSync(answersPath, 'utf8'));
} catch (e) {
  console.log(`cannot read the input: ${e.message}\n${USAGE}`);
  process.exit(2);
}
const refuse = (lines) => {
  console.log(`REFUSED: nothing written (${answersPath})`);
  for (const l of lines) console.log(l);
  process.exit(1);
};

const today = new Date().toISOString().slice(0, 10);
let r;
try {
  r = applyAnswers(text, doc, { reviewer, today });
} catch (e) {
  refuse([`  the data file cannot be read: ${e.message}`]);
}

const p = r.problems;
if (hasProblems(p)) {
  refuse([
    ...p.unknown.map((id) => `  unknown id: ${id}`),
    ...p.stale.map((s) => `  stale (the pt changed since the export): ${s.id}\n    exported: ${s.exported}\n    now:      ${s.now}`),
    ...p.invalid.map((m) => `  invalid: ${m}`),
  ]);
}
const bad = verifyApplied(text, r.text, r);
if (bad.length) refuse(bad.map((m) => `  check failed: ${m}`));

const s = r.summary;
for (const w of r.warnings) console.log(`WARNING: ${w}`);
console.log(`${dry ? 'DRY RUN, nothing written. ' : ''}${s.ok} ok, ${s.changed} changed, ${s.reviewed} of ${s.total} lines reviewed, ${s.left} left.`);
console.log(`review.status -> ${r.status}${r.status === 'reviewed' ? '' : ' (the public gate stays closed until every line is reviewed)'}`);
for (const e of s.log) console.log(`  change ${e.id}: ${JSON.stringify(e.old)} -> ${JSON.stringify(e.new)}${e.reason ? ` (${e.reason})` : ''}`);
if (s.changed) console.log('  Check that the en and ru of each changed line still match the new pt.');
console.log('diff:');
for (const d of lineDiff(text, r.text)) console.log(`  ${d.length > 230 ? `${d.slice(0, 230)}...` : d}`);
if (!dry) {
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, r.text);
  renameSync(tmp, file);
  console.log(`wrote ${file}`);
}
