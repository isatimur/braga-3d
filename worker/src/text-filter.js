// The free-text filter of social v1 (docs/specs/social-v1.md 6b, 11b). Pure:
// the Worker, the dev server and the tests import it as is.
//
// One message has four forms:
//   delivered    NFC, control characters to a space, format characters
//                (bidi, zero-width) removed, spaces collapsed, trimmed.
//                Receivers get this form.
//   light(s)     the delivered form in NFKC and lower case.
//   digits(s)    light(s) with o -> 0, i -> 1, l -> 1 (the phone rule only).
//   normalise(s) light(s) without diacritics, leetspeak read as letters,
//                runs of 3 or more equal letters cut to 2 (the word rule).
//
// CONTROL and FORMAT are global regexes, so they go to String.replace only,
// never to .test (a /g regex keeps lastIndex between calls).
import { CONTROL, FORMAT, LINK, MENTION } from '../../api/_coder-core.js';
import blocklist from './blocklist.js';

export const MAX_TEXT = 140; // code points of the delivered form

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's' };
// combining diacritics, U+0300 to U+036F (built from code points so the
// source holds no invisible characters)
const DIACRITICS = new RegExp(`[${String.fromCharCode(0x300)}-${String.fromCharCode(0x36f)}]`, 'g');
const SEP =/[^\p{L}\p{N}]+/u;
const SQUASH = /[\s._-]+/g;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]{2,}/;
// 7 or more digits with only spaces, dots, dashes and parentheses between
const PHONE = /\d(?:[\s.()-]*\d){6,}/g;

export function delivered(raw) {
  return String(raw)
    .normalize('NFC')
    .replace(CONTROL, ' ')
    .replace(FORMAT, '')
    .replace(/\s+/gu, ' ')
    .trim();
}

export function light(s) {
  return String(s).normalize('NFKC').toLowerCase();
}

export function digits(s) {
  return light(s).replace(/[oil]/g, (c) => (c === 'o' ? '0' : '1'));
}

export function normalise(s) {
  return light(s)
    .normalize('NFD')
    .replace(DIACRITICS, '')
    .replace(/[013457@$]/g, (c) => LEET[c])
    .replace(/(\p{L})\1{2,}/gu, '$1$1');
}

// The phone rule reads digits(s) with two guards, so words do not read as
// numbers: an o, i or l maps to a digit only where no other letter touches
// it ("9l2 345 67o" maps, "is" and "oi" do not), and a run counts only when
// at least 3 of its characters are real digits. Without them "oi oi oi oi"
// and "123456 is six" read as 7+ digits. Both strings have the length of
// light(s) (every map is one character to one character).
const LONE_OIL = /(?<!\p{L})[oil](?!\p{L})/gu;
function phoneIn(l) {
  if (/\d(?:[\s.()-]*\d){6,}/.test(l)) return true;
  const d = l.replace(LONE_OIL, (c) => (c === 'o' ? '0' : '1'));
  for (const m of d.matchAll(PHONE)) {
    const real = l.slice(m.index, m.index + m[0].length).replace(/\D/g, '').length;
    if (real >= 3) return true;
  }
  return false;
}

function wordIn(n, lists) {
  const tokens = n.split(SEP).filter(Boolean);
  const set = new Set(tokens);
  const line = ` ${tokens.join(' ')} `;
  const squashed = n.replace(SQUASH, '');
  for (const lang of Object.keys(lists)) {
    for (const { w, strict } of lists[lang]) {
      if (w.includes(' ') ? line.includes(` ${w} `) : set.has(w)) return true;
      if (strict && squashed.includes(w)) return true;
    }
  }
  return false;
}

// -> { ok: true, text } | { ok: false, reason: 'empty' | 'long' | 'link' | 'contact' | 'word' }
// An e-mail address is refused as 'link': MENTION (@name) matches it first
// (EGM round 5, codebase_details-5-2). The sender sees the same notice.
export function filterText(raw, lists = blocklist) {
  if (typeof raw !== 'string') return { ok: false, reason: 'empty' };
  const text = delivered(raw);
  if (!text) return { ok: false, reason: 'empty' };
  if ([...text].length > MAX_TEXT) return { ok: false, reason: 'long' };
  const l = light(text);
  if (LINK.test(l) || MENTION.test(l)) return { ok: false, reason: 'link' };
  const d = digits(text);
  if (EMAIL.test(l) || EMAIL.test(d) || phoneIn(l)) return { ok: false, reason: 'contact' };
  if (wordIn(normalise(text), lists)) return { ok: false, reason: 'word' };
  return { ok: true, text };
}
