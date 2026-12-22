#!/usr/bin/env node
// Local social server (docs/specs/social-v1.md 12a): Node http + ws around the
// same pure room core the Durable Object runs (worker/src/room-core.js), with
// keys.js, forward.js and a fixed secret. No vendor account, no Origin check.
//
//   node scripts/social-dev-server.mjs [--port 8787] [--bots N] [--cap 160]
//                                      [--open-talk] [--invite-ttl-min 1440]
//
// Routes (2b): GET /health -> ok; GET /stats?city=braga with
// "Authorization: Bearer dev"; GET /ws/<city> (the open room) and
// /ws/<city>/<code> (an invite room). ICE is { servers: [], policy: 'all' }
// (both pages are on one machine, 3b); reports print to stdout. It prints
// "ready" when it listens and exits 1 when the port is busy.
//
// --bots N adds N walkers that walk loops of radius 10-60 m around
// walk.probe.start (perf/budgets.json). They run in this process, straight
// through the core (each from its own network hash), so the load line shows
// the core's cost; every frame to a bot is still JSON-stringified, as the DO
// glue does. With bots the server prints a load line every 10 s.

import http from 'node:http';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { createRoom, INVITE_CAP } from '../worker/src/room-core.js';
import { CITIES } from '../worker/src/cities.js';
import { netHash, mintInvite, checkInvite, CODE_RE } from '../worker/src/keys.js';
import { forwardRequest } from '../worker/src/forward.js';
import { PHRASES } from '../worker/src/phrases.js';
import { createClimbJudge } from '../worker/src/climb-judge.js';

const judge = createClimbJudge(JSON.parse(readFileSync(new URL('../assets/rodovia/holds.json', import.meta.url), 'utf8')));

const SECRET = 'social-dev-server: a fixed local value, not a secret';
const STATS_TOKEN = 'dev';
const DAY = 86_400_000;

// The in-memory twin of the open room's SQLite `stats` table (6h): 'peak'
// keeps the larger value, every other field adds; the first write of a day
// drops rows older than 90 days.
export function memoryStats(now = Date.now) {
  const rows = new Map();
  const blank = (day) => ({ day, peak: 0, sessions: 0, full: 0, reports: 0, report_fail: 0, bans: 0, invites: 0 });
  return {
    stat(field, n) {
      const t = now();
      const day = new Date(t).toISOString().slice(0, 10);
      if (!rows.has(day)) {
        const cut = new Date(t - 90 * DAY).toISOString().slice(0, 10);
        for (const d of rows.keys()) if (d < cut) rows.delete(d);
        rows.set(day, blank(day));
      }
      const r = rows.get(day);
      if (!(field in r) || field === 'day') return;
      if (field === 'peak') r.peak = Math.max(r.peak, n);
      else r[field] += n;
    },
    rows: () => [...rows.values()].sort((a, b) => b.day.localeCompare(a.day)).slice(0, 90),
  };
}

function parseArgs(argv) {
  const o = { port: 8787, bots: 0, cap: 160, openTalk: false, inviteTtlMin: 1440 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const num = () => {
      const v = Number(argv[++i]);
      if (!Number.isInteger(v) || v < 0) throw new Error(`${a} needs a whole number`);
      return v;
    };
    if (a === '--port') o.port = num();
    else if (a === '--bots') o.bots = num();
    else if (a === '--cap') o.cap = num();
    else if (a === '--invite-ttl-min') o.inviteTtlMin = num();
    else if (a === '--open-talk') o.openTalk = true;
    else throw new Error(`unknown flag ${a}`);
  }
  return o;
}

const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));
const randomKey = () => Array.from(randomBytes(8), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(e.message);
    process.exit(2);
  }
  const quiet = opts.bots > 0;
  const stats = memoryStats();
  const rooms = new Map(); // DO name -> room
  const codes = {}; // close and refuse codes, counted
  const traffic = { in: 0, out: 0, bytesOut: 0 };

  function getRoom(meta) {
    const name = meta.kind === 'open' ? meta.city : `${meta.city}~${meta.code}`;
    let r = rooms.get(name);
    if (r) return r;
    r = { name, meta, sockets: new Map(), bots: new Map(), bans: new Map(), resumes: new Map(), atts: new Map(), timerAt: Infinity, handle: null };
    const open = meta.kind === 'open';
    const fx = {
      send(key, msg) {
        const s = JSON.stringify(msg);
        traffic.out += 1;
        traffic.bytesOut += s.length;
        const ws = r.sockets.get(key);
        if (ws) {
          if (ws.readyState === 1) ws.send(s);
        } else r.bots.get(key)?.recv(msg);
      },
      close(key, code) {
        const ws = r.sockets.get(key);
        r.sockets.delete(key);
        r.atts.delete(key);
        if (ws) ws.close(code);
        const bot = r.bots.get(key);
        if (bot) {
          r.bots.delete(key);
          bot.alive = false;
        }
      },
      save(key, att) {
        r.atts.set(key, JSON.stringify(att)); // serializeAttachment's cost
      },
      timer(ms) {
        const at = Date.now() + ms;
        if (at >= r.timerAt) return;
        clearTimeout(r.handle);
        r.timerAt = at;
        r.handle = setTimeout(() => {
          r.timerAt = Infinity;
          r.handle = null;
          if (rooms.get(name) === r) r.core.flush();
        }, ms);
      },
      banGet(net) {
        const until = r.bans.get(net) || 0;
        if (until && until <= Date.now()) r.bans.delete(net);
        return until > Date.now() ? until : 0;
      },
      banPut: (net, until) => r.bans.set(net, until),
      resumeGet(k) {
        const rec = r.resumes.get(k);
        if (!rec) return null;
        if (rec.until <= Date.now()) {
          r.resumes.delete(k);
          return null;
        }
        return { ...rec };
      },
      resumePut: (k, rec) => r.resumes.set(k, { ...rec }),
      stat: open ? stats.stat : () => {},
      mintIce: () => Promise.resolve({ servers: [], policy: 'all' }),
      mintInvite: () => mintInvite(SECRET, Date.now(), opts.inviteTtlMin),
      telegram: open
        ? (text) => {
            console.log(`[report, Telegram stand-in]\n${text}`);
            return Promise.resolve(true);
          }
        : (text) => getRoom({ city: meta.city, kind: 'open', code: null, exp: null }).core.relayReport(text),
      log(e) {
        if (e.kind === 'welcome') return;
        codes[e.code] = (codes[e.code] || 0) + 1;
        if (!quiet) console.log(JSON.stringify({ room: open ? 'open' : 'invite', ...e }));
      },
    };
    r.core = createRoom({
      city: CITIES[meta.city],
      kind: meta.kind,
      cap: open ? opts.cap : INVITE_CAP,
      caps: open ? { text: opts.openTalk, voice: opts.openTalk } : { text: true, voice: true },
      exp: meta.exp,
      now: Date.now,
      random: randomBytes,
      fx,
      version: 'dev',
      judge: meta.city === 'braga' ? judge : null,
    });
    if (!open) {
      // the DO's exp alarm (2d): close every socket with 4011 and drop the room
      r.expTimer = setTimeout(() => {
        rooms.delete(name);
        clearTimeout(r.handle);
        for (const ws of r.sockets.values()) ws.close(4011);
        r.sockets.clear();
      }, Math.max(0, meta.exp - Date.now()));
    }
    rooms.set(name, r);
    return r;
  }

  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const reply = (status, body, type = 'text/plain') => {
      res.writeHead(status, { 'content-type': type, 'access-control-allow-origin': '*' });
      res.end(body);
    };
    if (req.method === 'GET' && url.pathname === '/health') return reply(200, 'ok');
    if (req.method === 'GET' && url.pathname === '/stats') {
      if (req.headers.authorization !== `Bearer ${STATS_TOKEN}`) return reply(401, 'unauthorized');
      const city = url.searchParams.get('city') || 'braga';
      if (!CITIES[city]) return reply(404, 'not found');
      return reply(200, JSON.stringify({ city, rows: stats.rows() }), 'application/json');
    }
    if (/^\/ws\//.test(url.pathname)) return reply(426, 'upgrade required');
    return reply(404, 'not found');
  });

  server.on('upgrade', async (req, socket, head) => {
    const refuse = (status, text) => {
      socket.end(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    };
    const accept = (fn) => wss.handleUpgrade(req, socket, head, fn);
    try {
      const url = new URL(req.url, 'http://localhost');
      const m = url.pathname.match(/^\/ws\/([a-z][a-z-]{1,39})(?:\/([^/]+))?$/);
      if (req.method !== 'GET' || String(req.headers.upgrade).toLowerCase() !== 'websocket') return refuse(426, 'Upgrade Required');
      if (!m || !CITIES[m[1]] || (m[2] !== undefined && !CODE_RE.test(m[2]))) return refuse(404, 'Not Found');
      const city = m[1];
      const code = m[2] ?? null;
      let room = { city, kind: 'open', code: null, exp: null };
      if (code) {
        const ok = await checkInvite(SECRET, code, Date.now());
        if (!ok.ok) return accept((ws) => ws.close(4011));
        room = { city, kind: 'invite', code, exp: ok.exp };
      }
      const ip = String(req.socket.remoteAddress || '127.0.0.1').replace(/^::ffff:/, '');
      const net = await netHash(SECRET, ip, Date.now());
      // the Worker -> DO hop: only the forwarded headers carry identity
      const incoming = new Request(`http://localhost${req.url}`, { headers: Object.entries(req.headers).filter(([, v]) => typeof v === 'string') });
      const fwd = forwardRequest(incoming, { net, room, path: '/ws' });
      const meta = JSON.parse(fwd.headers.get('x-social-room'));
      const fnet = fwd.headers.get('x-social-net');
      if (meta.kind === 'invite' && rooms.get(`${meta.city}~${meta.code}`) === undefined && meta.exp <= Date.now()) return accept((ws) => ws.close(4011));
      const r = getRoom(meta);
      const verdict = r.core.admit({ net: fnet });
      accept((ws) => {
        if (!verdict.ok) return ws.close(verdict.code);
        if (rooms.get(r.name) !== r) return ws.close(4011);
        const key = randomKey();
        r.sockets.set(key, ws);
        r.core.open(key, { net: fnet });
        traffic.in += 1;
        ws.on('message', (data, isBinary) => {
          traffic.in += 1;
          if (r.sockets.get(key) === ws) r.core.message(key, isBinary ? null : data.toString());
        });
        const gone = () => {
          if (r.sockets.get(key) !== ws) return;
          r.sockets.delete(key);
          r.atts.delete(key);
          if (rooms.get(r.name) === r) r.core.closed(key);
        };
        ws.on('close', gone);
        ws.on('error', gone);
      });
    } catch (e) {
      console.error('upgrade failed:', e.message);
      socket.destroy();
    }
  });

  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') console.error(`port ${opts.port} is busy`);
    else console.error(e.message);
    process.exit(1);
  });

  server.listen(opts.port, () => {
    console.log(`ready ws://localhost:${opts.port} (cap ${opts.cap}, open talk ${opts.openTalk ? 'on' : 'off'}, invite ttl ${opts.inviteTtlMin} min)`);
    if (opts.bots) startBots(opts.bots);
  });

  // ---- bots ----------------------------------------------------------------

  async function startBots(n) {
    const probe = JSON.parse(readFileSync(new URL('../perf/budgets.json', import.meta.url), 'utf8')).walk.probe.start;
    const city = CITIES.braga;
    const r = getRoom({ city: 'braga', kind: 'open', code: null, exp: null });
    const bots = [];
    let refused = 0;
    for (let i = 0; i < n; i++) {
      // one /24 per bot, so the per-network caps do not stop them
      const net = await netHash(SECRET, `10.${(i >> 8) & 255}.${i & 255}.7`, Date.now());
      const verdict = r.core.admit({ net });
      if (!verdict.ok) {
        refused += 1;
        codes[`bot-${verdict.code}`] = (codes[`bot-${verdict.code}`] || 0) + 1;
        continue;
      }
      const [b0, b1, b2] = randomBytes(3);
      const bot = {
        key: `bot${i}`,
        alive: true,
        radius: 10 + (b0 / 255) * 50, // metres
        theta: (b1 / 255) * 2 * Math.PI,
        dir: b2 & 1 ? 1 : -1,
        sayAt: Date.now() + 5000 + (b2 / 255) * 30_000,
        recv() {},
      };
      r.bots.set(bot.key, bot);
      r.core.open(bot.key, { net });
      r.core.message(bot.key, JSON.stringify({ v: 1, t: 'hello', city: 'braga', room: null, lang: 'en', resume: null, view: 24, blocks: [], ack16: false }));
      bots.push(bot);
    }
    const phrases = Object.keys(PHRASES);
    console.log(`bots: ${bots.length} in the open room, ${refused} refused (${Object.entries(codes).filter(([k]) => k.startsWith('bot-')).map(([k, v]) => `${k.slice(4)} x${v}`).join(', ') || 'none'})`);
    // 4 poses a second per bot, spread over 5 slots of 50 ms
    let slot = 0;
    setInterval(() => {
      slot = (slot + 1) % 5;
      const now = Date.now();
      for (let i = slot; i < bots.length; i += 5) {
        const b = bots[i];
        if (!b.alive) continue;
        b.theta += (b.dir * 1.4 * 0.25) / b.radius; // 1.4 m/s
        const x = probe.x + (b.radius / city.mpu) * Math.cos(b.theta);
        const z = probe.z + (b.radius / city.mpu) * Math.sin(b.theta);
        // walk yaw: 0 looks north (-z), forward is (sin yaw, -cos yaw)
        const yaw = Math.atan2(-Math.sin(b.theta) * b.dir, -Math.cos(b.theta) * b.dir);
        traffic.in += 1;
        r.core.message(b.key, JSON.stringify({ t: 'p', x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, yaw: Math.round(yaw * 100) / 100, ride: 0 }));
        if (now >= b.sayAt) {
          b.sayAt = now + 30_000;
          traffic.in += 1;
          r.core.message(b.key, JSON.stringify({ t: 'say', phrase: phrases[i % phrases.length] }));
        }
      }
    }, 50);
    // the load line
    let cpu = process.cpuUsage();
    let wall = performance.now();
    let last = { ...traffic };
    setInterval(() => {
      const c = process.cpuUsage(cpu);
      const w = performance.now() - wall;
      const mem = process.memoryUsage();
      const s = r.core.stats();
      const rate = (k) => Math.round(((traffic[k] - last[k]) * 1000) / w);
      console.log(
        `load n=${s.n} cells=${s.cells} cpu=${(((c.user + c.system) / 1000 / w) * 100).toFixed(1)}% rss=${(mem.rss / 2 ** 20).toFixed(1)}MB heap=${(mem.heapUsed / 2 ** 20).toFixed(1)}MB in=${rate('in')}/s out=${rate('out')}/s outKB=${Math.round(rate('bytesOut') / 1024)}/s codes=${JSON.stringify(codes)}`,
      );
      cpu = process.cpuUsage();
      wall = performance.now();
      last = { ...traffic };
    }, 10_000);
  }

  const stop = () => {
    for (const r of rooms.values()) for (const ws of r.sockets.values()) ws.close(1001);
    server.close();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
