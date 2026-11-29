// Network hashes and invite codes (docs/specs/social-v1.md 2c, 4d, 11b).
// crypto.subtle and crypto.getRandomValues only, so the same file runs in
// Workers and in Node 22.

export const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'; // 31 letters, no i, l, o, 0, 1
export const CODE_RE = /^[a-hj-km-np-z2-9]{21}$/;
const MINUTE = 60_000;
const END_DIGITS = 5; // 31^5 minutes, about 54 years
// The end minute counts from 2026-01-01T00:00Z, not from 1970: minutes since
// 1970 passed 31^5 (28,629,151) in 2024, so 5 base-31 digits from the Unix
// epoch no longer hold a current time (a spec 4d gap, found in phase 1).
// From 2026 the 5 digits last until 2080.
export const CODE_EPOCH_MIN = Date.UTC(2026, 0, 1) / MINUTE;

const enc = new TextEncoder();

async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', typeof key === 'string' ? enc.encode(key) : key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(data)));
}

const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const chars = (bytes) => Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');

// The /24 of an IPv4 address, the /48 of an IPv6 one. "::ffff:1.2.3.4" is
// read as IPv4. Anything else is kept as it is (it is hashed anyway).
export function netPrefix(ip) {
  let s = String(ip || '').trim().toLowerCase();
  if (s.startsWith('::ffff:') && s.includes('.')) s = s.slice(7);
  const v4 = s.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/);
  if (v4) return `${v4[1]}.${v4[2]}.${v4[3]}.0/24`;
  if (s.includes(':')) {
    const [head, tail = ''] = s.split('::');
    const a = head ? head.split(':') : [];
    const b = s.includes('::') && tail ? tail.split(':') : [];
    const groups = s.includes('::') ? [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b] : a;
    return `${groups.slice(0, 3).map((g) => (parseInt(g, 16) || 0).toString(16)).join(':')}::/48`;
  }
  return s;
}

// net = HMAC(daySalt, prefix) cut to 16 hex characters, daySalt =
// HMAC(secret, 'YYYY-MM-DD' in UTC): one hash links connections within one
// UTC day only.
export async function netHash(secret, ip, nowMs) {
  const day = new Date(nowMs).toISOString().slice(0, 10);
  const salt = await hmac(secret, day);
  return hex(await hmac(salt, netPrefix(ip))).slice(0, 16);
}

function endChars(end) {
  let out = '';
  for (let i = 0; i < END_DIGITS; i++) {
    out = ALPHABET[end % 31] + out;
    end = Math.floor(end / 31);
  }
  return out;
}

// exp in ms from the 5 end characters of a code; no HMAC check (2b test hooks).
export function codeExp(code) {
  let end = 0;
  for (const c of String(code).slice(8, 8 + END_DIGITS)) end = end * 31 + ALPHABET.indexOf(c);
  return (CODE_EPOCH_MIN + end) * MINUTE;
}

// code = 8 random characters + the end minute in base 31 (5 characters) +
// 8 characters of HMAC(secret, random|end). end = ceil(now / 1 min) + ttlMin,
// written as minutes after CODE_EPOCH_MIN.
export async function mintInvite(secret, nowMs, ttlMin = 1440) {
  const end = Math.ceil(nowMs / MINUTE) + ttlMin;
  const rand = chars(crypto.getRandomValues(new Uint8Array(8)));
  const endS = endChars(end - CODE_EPOCH_MIN);
  const mac = chars((await hmac(secret, `${rand}|${endS}`)).slice(0, 8));
  return { code: rand + endS + mac, exp: end * MINUTE };
}

export async function checkInvite(secret, code, nowMs) {
  if (typeof code !== 'string' || !CODE_RE.test(code)) return { ok: false };
  const want = chars((await hmac(secret, `${code.slice(0, 8)}|${code.slice(8, 13)}`)).slice(0, 8));
  let diff = 0;
  for (let i = 0; i < 8; i++) diff |= want.charCodeAt(i) ^ code.charCodeAt(13 + i);
  if (diff !== 0) return { ok: false };
  const exp = codeExp(code);
  return nowMs < exp ? { ok: true, exp } : { ok: false };
}
