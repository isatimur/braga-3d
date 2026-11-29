// The social v1 Worker p3d-social (docs/specs/social-v1.md 2b, 2c, 2f).
//
// Routes, first match wins:
//   GET  /health                       -> ok
//   GET  /stats?city=<city>            -> the open room's stats rows; needs
//                                         Authorization: Bearer <STATS_TOKEN>;
//                                         does not read SOCIAL_ON
//   /test/reboot, /test/rows           -> only when TEST_HOOKS is "1" (the
//                                         wrangler-mode check), else 404
//   GET  /ws/<city>                    -> the open-room DO "<city>"
//   GET  /ws/<city>/<code>             -> the invite-room DO "<city>~<code>"
//   anything else                      -> 404
//
// /ws checks, first match wins: method and Upgrade (426) -> SOCIAL_ON (503)
// -> Origin in ALLOWED_ORIGINS (403) -> city and code format (404) -> invite
// code valid and not ended (a socket closed at once with 4011) -> network
// hash -> forward to the DO with forwardRequest (identity headers built
// here, never copied from the visitor). No IP address goes past this file.

import { CITIES } from './cities.js';
import { netHash, checkInvite, codeExp, CODE_RE } from './keys.js';
import { forwardRequest } from './forward.js';

export { Room } from './room.js';

// Every room DO sits in western Europe, near Braga's walkers, whoever
// reaches it first (round 5 Nit design_critic-5-5). Local dev ignores it.
// (The main module may export only handlers and DO classes: workerd refuses
// any other export, so these stay private.)
const LOCATION = 'weur';
const roomStub =(env, name) => env.ROOM.get(env.ROOM.idFromName(name), { locationHint: LOCATION });

const text = (status, body) => new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });

// A WebSocket accepted and closed at once with `code`, so a browser client
// can read the reason (a refused upgrade only shows as 1006).
function closedSocket(code) {
  const [client, server] = Object.values(new WebSocketPair());
  server.accept();
  server.close(code, '');
  return new Response(null, { status: 101, webSocket: client });
}

// Constant time for equal lengths: both sides hashed to 32 bytes first.
async function sameSecret(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([a, b].map((s) => crypto.subtle.digest('SHA-256', enc.encode(s))));
  const u = new Uint8Array(x);
  const v = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < u.length; i++) diff |= u[i] ^ v[i];
  return diff === 0;
}

const origins = (env) => String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
const openRoom = (city) => ({ city, kind: 'open', code: null, exp: null });

async function stats(request, env, url) {
  if (request.method !== 'GET') return text(405, 'method not allowed');
  const auth = request.headers.get('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!(await sameSecret(token, env.STATS_TOKEN))) return text(401, 'unauthorized');
  const city = url.searchParams.get('city') || 'braga';
  if (!Object.hasOwn(CITIES, city)) return text(404, 'not found');
  return roomStub(env, city).fetch(forwardRequest(request, { net: null, room: openRoom(city), path: '/stats' }));
}

// Test hooks (2b): the Worker checks the city and the code format only, not
// checkInvite, so an ended code still reaches its DO; exp comes from codeExp.
function testHook(request, env, url) {
  const name = url.pathname.slice('/test/'.length);
  const method = { reboot: 'POST', rows: 'GET' }[name];
  if (!method || request.method !== method) return text(404, 'not found');
  const city = url.searchParams.get('city') || 'braga';
  const code = url.searchParams.get('code');
  if (!Object.hasOwn(CITIES, city) || (code !== null && !CODE_RE.test(code))) return text(404, 'not found');
  const room = code ? { city, kind: 'invite', code, exp: codeExp(code) } : openRoom(city);
  const doName = code ? `${city}~${code}` : city;
  return roomStub(env, doName).fetch(forwardRequest(request, { net: null, room, path: `/test/${name}` }));
}

async function ws(request, env, m) {
  if (request.method !== 'GET' || (request.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') return text(426, 'upgrade required');
  if (env.SOCIAL_ON !== '1' || !env.SOCIAL_SECRET) return text(503, 'social is off');
  if (!origins(env).includes(request.headers.get('Origin') || '')) return text(403, 'forbidden');
  const city = m[1];
  const code = m[2] ?? null;
  if (!Object.hasOwn(CITIES, city) || (code !== null && !CODE_RE.test(code))) return text(404, 'not found');
  const now = Date.now();
  let room = openRoom(city);
  if (code) {
    const ok = await checkInvite(env.SOCIAL_SECRET, code, now);
    if (!ok.ok) return closedSocket(4011);
    room = { city, kind: 'invite', code, exp: ok.exp };
  }
  // 2c: the /24 or /48 of the visitor, hashed with the day's salt. Some
  // local wrangler dev runs set no CF-Connecting-IP: then 127.0.0.1.
  const ip = request.headers.get('CF-Connecting-IP') || '127.0.0.1';
  const net = await netHash(env.SOCIAL_SECRET, ip, now);
  return roomStub(env, code ? `${city}~${code}` : city).fetch(forwardRequest(request, { net, room, path: '/ws' }));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === '/health') return request.method === 'GET' ? text(200, 'ok') : text(405, 'method not allowed');
    if (path === '/stats') return stats(request, env, url);
    if (path.startsWith('/test/')) return env.TEST_HOOKS === '1' ? testHook(request, env, url) : text(404, 'not found');
    const m = path.match(/^\/ws\/([^/]+)(?:\/([^/]+))?$/);
    if (m) return ws(request, env, m);
    return text(404, 'not found');
  },
};
