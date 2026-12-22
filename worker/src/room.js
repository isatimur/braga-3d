// The room Durable Object `Room` (docs/specs/social-v1.md 2b, 2d, 6d, 6h, 11a).
//
// Glue only: the room logic is worker/src/room-core.js, unchanged. This file
// supplies the core's effects with the Cloudflare APIs:
//   - WebSockets with the hibernation API: ctx.acceptWebSocket(ws, [key]),
//     the connection state in the socket's attachment (fx.save), and boot()
//     after a wake: read `meta`, build the core, core.restore() with
//     ctx.getWebSockets() and their attachments;
//   - SQLite (synchronous): meta(city, kind, code, exp) in every room,
//     resume(k, id, name, until) and bans(net, until) in every room,
//     stats(day, ...) in the open room only;
//   - one setTimeout for the core's soonest due time (fx.timer, every due
//     time at most 10 s away), and one storage alarm for cleanup: it deletes
//     ended resume and bans rows and, in an invite room at exp, closes every
//     socket with 4011 and calls deleteAll(). The alarm calls no core method;
//   - TURN credentials from Cloudflare Realtime when the TURN secrets exist;
//     with TEST_HOOKS and no TURN secrets, { servers: [], policy: 'all' } (the
//     local check, 2b); else null (the client shows "Voice could not connect.");
//   - Telegram: the open room calls api/_telegram.js; an invite room posts the
//     text to its city's open-room DO (/report), which holds the budget.
//
// DO paths (the Worker sends them, built by forward.js): /ws, /stats,
// /report (POST, open room only), /test/reboot (POST) and /test/rows, the
// last two only when TEST_HOOKS is "1". Every path except /test/rows first
// writes `meta` when the row is missing. console.log lines carry counts and
// close codes only.

import { DurableObject } from 'cloudflare:workers';
import { createRoom, INVITE_CAP } from './room-core.js';
import { CITIES } from './cities.js';
import { mintInvite, ALPHABET } from './keys.js';
import { telegram as botApi } from '../../api/_telegram.js';
import { createClimbJudge } from './climb-judge.js';
import holdRows from '../../assets/rodovia/holds.json';

const judge = createClimbJudge(holdRows);

const DAY = 86_400_000;
const STAT_FIELDS = new Set(['peak', 'sessions', 'full', 'reports', 'report_fail', 'bans', 'invites']);
const TURN_TTL_S = 1800;
const TURN_TIMEOUT_MS = 5000;
const OPEN = 1; // WebSocket readyState

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));
const randomKey = () => Array.from(randomBytes(8), (b) => ALPHABET[b % ALPHABET.length]).join('');
const dayOf = (t) => new Date(t).toISOString().slice(0, 10);

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx;
    this.env = env;
    this.sql = ctx.storage.sql;
    this.core = null;
    this.meta = null;
    this.socks = new Map(); // key -> WebSocket, rebuilt by boot()
    this.timer = null;
    this.timerAt = Infinity;
    this.alarmAt = null;
    this.statDay = '';
    ctx.blockConcurrencyWhile(async () => {
      this.alarmAt = await ctx.storage.getAlarm();
      this.boot();
    });
  }

  // ---- SQLite ---------------------------------------------------------------

  hasTable(name) {
    return this.sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", name).toArray().length > 0;
  }

  // The tables exist only after the first meta write: deleteAll() at an
  // invite's exp drops them, and a read on an ended room must not throw
  // (round 5 Nit design_critic-5-2), so every reader checks hasTable first.
  migrate(kind) {
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (city TEXT NOT NULL, kind TEXT NOT NULL, code TEXT, exp INTEGER)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS resume (k TEXT PRIMARY KEY, id TEXT NOT NULL, name TEXT NOT NULL, until INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS bans (net TEXT PRIMARY KEY, until INTEGER NOT NULL)');
    if (kind === 'open') {
      this.sql.exec(
        'CREATE TABLE IF NOT EXISTS stats (day TEXT PRIMARY KEY, peak INTEGER NOT NULL DEFAULT 0, sessions INTEGER NOT NULL DEFAULT 0, full INTEGER NOT NULL DEFAULT 0, reports INTEGER NOT NULL DEFAULT 0, report_fail INTEGER NOT NULL DEFAULT 0, bans INTEGER NOT NULL DEFAULT 0, invites INTEGER NOT NULL DEFAULT 0)',
      );
    }
  }

  readMeta() {
    if (!this.hasTable('meta')) return null;
    const r = this.sql.exec('SELECT city, kind, code, exp FROM meta LIMIT 1').toArray()[0];
    return r ? { city: r.city, kind: r.kind, code: r.code ?? null, exp: r.exp ?? null } : null;
  }

  // From the Worker's x-social-room header; written once, never changed.
  writeMeta(header) {
    if (this.meta || this.readMeta()) {
      this.meta ??= this.readMeta();
      return;
    }
    let room;
    try {
      room = JSON.parse(header || 'null');
    } catch {
      room = null;
    }
    if (!room || !Object.hasOwn(CITIES, room.city) || (room.kind !== 'open' && room.kind !== 'invite')) return;
    const meta = { city: room.city, kind: room.kind, code: room.kind === 'invite' ? String(room.code) : null, exp: room.kind === 'invite' ? Number(room.exp) : null };
    if (meta.kind === 'invite' && !Number.isFinite(meta.exp)) return;
    this.migrate(meta.kind);
    this.sql.exec('INSERT INTO meta (city, kind, code, exp) VALUES (?, ?, ?, ?)', meta.city, meta.kind, meta.code, meta.exp);
    this.meta = meta;
    if (meta.kind === 'invite') this.alarmBy(meta.exp); // the room ends for everyone at exp (2d)
  }

  // Set or bring forward the cleanup alarm; in an invite room never past exp.
  alarmBy(t) {
    if (this.meta?.kind === 'invite') t = Math.min(t, this.meta.exp);
    if (this.alarmAt !== null && this.alarmAt <= t) return;
    this.alarmAt = t;
    this.ctx.storage.setAlarm(t).catch(() => {});
  }

  count(table) {
    return this.hasTable(table) ? this.sql.exec(`SELECT COUNT(*) AS n FROM ${table}`).one().n : 0;
  }

  // ---- the core -------------------------------------------------------------

  // Read meta, build the core, restore it from the open sockets. A DO with no
  // meta row builds no core.
  boot() {
    const meta = this.readMeta();
    this.meta = meta;
    if (!meta || !Object.hasOwn(CITIES, meta.city)) return;
    const env = this.env;
    const open = meta.kind === 'open';
    const openTalk = env.OPEN_TALK === '1';
    const cap = open ? Number.parseInt(env.OPEN_CAP, 10) || 160 : INVITE_CAP;
    this.core = createRoom({
      city: CITIES[meta.city],
      kind: meta.kind,
      cap,
      caps: open ? { text: openTalk, voice: openTalk } : { text: true, voice: true },
      exp: open ? null : meta.exp,
      now: Date.now,
      random: randomBytes,
      fx: this.effects(meta),
      version: env.VERSION || 'dev',
      judge: meta.city === 'braga' ? judge : null,
    });
    this.socks.clear();
    const list = [];
    for (const ws of this.ctx.getWebSockets()) {
      const key = this.ctx.getTags(ws)[0];
      if (!key) continue;
      this.socks.set(key, ws);
      if (ws.readyState !== OPEN) continue;
      let att = null;
      try {
        att = ws.deserializeAttachment();
      } catch {}
      list.push({ key, att });
    }
    this.core.restore(list);
  }

  ensureCore() {
    if (!this.core) this.boot();
    return this.core;
  }

  // Drop the core: clear its pending timeout first, so it never fires into
  // the next core.
  dropCore() {
    clearTimeout(this.timer);
    this.timer = null;
    this.timerAt = Infinity;
    this.core = null;
  }

  sock(key) {
    let ws = this.socks.get(key);
    if (!ws) {
      ws = this.ctx.getWebSockets(key)[0];
      if (ws) this.socks.set(key, ws);
    }
    return ws;
  }

  effects(meta) {
    const env = this.env;
    const open = meta.kind === 'open';
    const sql = this.sql;
    return {
      send: (key, msg) => {
        const ws = this.sock(key);
        if (!ws || ws.readyState !== OPEN) return;
        try {
          ws.send(JSON.stringify(msg));
        } catch {}
      },
      close: (key, code) => {
        const ws = this.sock(key);
        this.socks.delete(key);
        try {
          ws?.close(code, '');
        } catch {}
      },
      save: (key, att) => {
        try {
          this.sock(key)?.serializeAttachment(att);
        } catch (e) {
          console.log(JSON.stringify({ kind: 'save-failed', code: 0, n: 0 }));
        }
      },
      timer: (ms) => {
        const at = Date.now() + ms;
        if (at >= this.timerAt) return;
        clearTimeout(this.timer);
        this.timerAt = at;
        const core = this.core;
        this.timer = setTimeout(() => {
          this.timer = null;
          this.timerAt = Infinity;
          if (this.core && this.core === core) core.flush();
        }, ms);
      },
      banGet: (net) => {
        const r = sql.exec('SELECT until FROM bans WHERE net = ?', net).toArray()[0];
        if (!r) return 0;
        if (r.until <= Date.now()) {
          sql.exec('DELETE FROM bans WHERE net = ?', net);
          return 0;
        }
        return r.until;
      },
      banPut: (net, until) => {
        sql.exec('INSERT INTO bans (net, until) VALUES (?, ?) ON CONFLICT(net) DO UPDATE SET until = max(until, excluded.until)', net, until);
        this.alarmBy(until);
      },
      resumeGet: (k) => {
        const r = sql.exec('SELECT id, name, until FROM resume WHERE k = ?', k).toArray()[0];
        if (!r) return null;
        if (r.until <= Date.now()) {
          sql.exec('DELETE FROM resume WHERE k = ?', k);
          return null;
        }
        return { id: r.id, name: r.name, until: r.until };
      },
      resumePut: (k, rec) => {
        sql.exec('INSERT INTO resume (k, id, name, until) VALUES (?, ?, ?, ?) ON CONFLICT(k) DO UPDATE SET id = excluded.id, name = excluded.name, until = excluded.until', k, rec.id, rec.name, rec.until);
        this.alarmBy(rec.until);
      },
      stat: open
        ? (field, n) => {
            if (!STAT_FIELDS.has(field)) return;
            const t = Date.now();
            const day = dayOf(t);
            if (day !== this.statDay) {
              // the first write of a day keeps 90 days
              sql.exec('DELETE FROM stats WHERE day < ?', dayOf(t - 90 * DAY));
              this.statDay = day;
            }
            const set = field === 'peak' ? 'peak = max(peak, excluded.peak)' : `${field} = ${field} + excluded.${field}`;
            sql.exec(`INSERT INTO stats (day, ${field}) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET ${set}`, day, n);
          }
        : () => {},
      mintIce: () => this.mintIce(),
      mintInvite: () => mintInvite(env.SOCIAL_SECRET, Date.now(), Number.parseInt(env.INVITE_TTL_MIN, 10) || 1440),
      telegram: open ? (text) => this.sendTelegram(text) : (text) => this.relayToOpen(meta.city, text),
      log: (e) => {
        if (e.kind === 'welcome') return;
        console.log(JSON.stringify({ room: meta.kind, kind: e.kind, code: e.code, n: e.n }));
      },
    };
  }

  // TURN credentials (3b): Cloudflare Realtime TURN with a 30-minute TTL.
  async mintIce() {
    const env = this.env;
    if (env.TURN_KEY_ID && env.TURN_KEY_API_TOKEN) {
      try {
        const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.TURN_KEY_ID)}/credentials/generate-ice-servers`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, 'content-type': 'application/json' },
          body: JSON.stringify({ ttl: TURN_TTL_S }),
          signal: AbortSignal.timeout(TURN_TIMEOUT_MS),
        });
        if (!r.ok) throw new Error(String(r.status));
        const j = await r.json();
        const servers = Array.isArray(j?.iceServers) ? j.iceServers : j?.iceServers ? [j.iceServers] : [];
        if (!servers.length) throw new Error('no servers');
        return { servers, policy: 'relay' };
      } catch {
        console.log(JSON.stringify({ kind: 'turn-failed', code: 0, n: 0 }));
        return null;
      }
    }
    if (env.TEST_HOOKS === '1') return { servers: [], policy: 'all' };
    return null;
  }

  // The open room's Bot API call (6d): plain text, no parse_mode, previews off.
  async sendTelegram(text) {
    const env = this.env;
    if (env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) {
      try {
        await botApi(env.TELEGRAM_BOT_TOKEN, 'sendMessage', { chat_id: env.TELEGRAM_CHAT_ID, text, link_preview_options: { is_disabled: true } });
        return true;
      } catch {
        console.log(JSON.stringify({ kind: 'telegram-failed', code: 0, n: 0 }));
        return false;
      }
    }
    // The local check only (TEST_HOOKS, no Telegram secrets): the dev
    // server's stand-in, so step f can read the report from the log.
    if (env.TEST_HOOKS === '1') {
      console.log(`[report, Telegram stand-in]\n${text}`);
      return true;
    }
    return false;
  }

  // An invite room never calls Telegram: the city's open-room DO holds the
  // budget (6d). Any status but 200 with { sent: true }, or a failed fetch,
  // reads as false.
  async relayToOpen(city, text) {
    try {
      const stub = this.env.ROOM.get(this.env.ROOM.idFromName(city), { locationHint: 'weur' });
      const r = await stub.fetch('https://room/report', {
        method: 'POST',
        headers: { 'x-social-room': JSON.stringify({ city, kind: 'open', code: null, exp: null }) },
        body: text,
      });
      if (r.status !== 200) return false;
      const j = await r.json();
      return j?.sent === true;
    } catch {
      return false;
    }
  }

  // ---- fetch: the DO paths of 2b --------------------------------------------

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    const hooks = this.env.TEST_HOOKS === '1';
    if (path === '/test/rows') {
      if (!hooks) return json(404, { error: 'not found' });
      // reads only, so it can show an empty invite DO after exp
      return json(200, { meta: this.count('meta'), resume: this.count('resume'), bans: this.count('bans') });
    }
    this.writeMeta(request.headers.get('x-social-room'));
    if (path === '/ws') return this.connect(request);
    if (path === '/stats') {
      const rows = this.meta?.kind === 'open' && this.hasTable('stats') ? this.sql.exec('SELECT day, peak, sessions, full, reports, report_fail, bans, invites FROM stats ORDER BY day DESC LIMIT 90').toArray() : [];
      return json(200, { city: this.meta?.city ?? null, rows: rows.map((r) => ({ ...r })) });
    }
    if (path === '/report' && request.method === 'POST') {
      const core = this.ensureCore();
      if (!core || this.meta.kind !== 'open') return json(404, { error: 'not found' });
      const sent = await core.relayReport(await request.text());
      return json(200, { sent: sent === true });
    }
    if (path === '/test/reboot' && hooks && request.method === 'POST') {
      // the same path as a wake from hibernation, with the sockets still open
      this.dropCore();
      this.boot();
      return json(200, { ok: !!this.core, sockets: this.ctx.getWebSockets().length, n: this.core?.stats().n ?? 0 });
    }
    return json(404, { error: 'not found' });
  }

  connect(request) {
    if ((request.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') return new Response('upgrade required', { status: 426 });
    const core = this.ensureCore();
    const [client, server] = Object.values(new WebSocketPair());
    // an invite room after its exp (deleteAll), or a bad room header
    if (!core) {
      server.accept();
      server.close(4011, '');
      return new Response(null, { status: 101, webSocket: client });
    }
    const net = request.headers.get('x-social-net') || '';
    const verdict = core.admit({ net });
    if (!verdict.ok) {
      // a refused connection is accepted and closed at once with its code
      server.accept();
      server.close(verdict.code, '');
      return new Response(null, { status: 101, webSocket: client });
    }
    const key = randomKey();
    this.ctx.acceptWebSocket(server, [key]);
    this.socks.set(key, server);
    core.open(key, { net });
    return new Response(null, { status: 101, webSocket: client });
  }

  // ---- hibernatable WebSocket events -----------------------------------------

  webSocketMessage(ws, message) {
    const key = this.ctx.getTags(ws)[0];
    if (!this.core) {
      // no core: an invite DO after deleteAll at exp
      try {
        ws.close(4011, '');
      } catch {}
      return;
    }
    this.core.message(key, typeof message === 'string' ? message : null);
  }

  gone(ws, reply) {
    const key = this.ctx.getTags(ws)[0];
    this.socks.delete(key);
    if (!this.core) reply = 4011;
    // Answer the visitor's close frame: a hibernatable socket does not do it
    // by itself (seen in local wrangler dev: without it the browser's close
    // event never fired). An already closed socket throws; that is fine.
    if (reply) {
      try {
        ws.close(reply, '');
      } catch {}
    }
    if (this.core) this.core.closed(key);
  }

  webSocketClose(ws, code) {
    // echo the visitor's code when it may be sent (1000, 3000-4999); 1005
    // (no code), 1006 (abnormal) and the rest are answered with 1000
    this.gone(ws, code === 1000 || (code >= 3000 && code < 5000) ? code : 1000);
  }

  webSocketError(ws) {
    this.gone(ws);
  }

  // ---- the cleanup alarm (2d); it calls no core method ------------------------

  async alarm() {
    const now = Date.now();
    this.alarmAt = null;
    const meta = this.meta ?? this.readMeta();
    if (meta?.kind === 'invite' && now >= meta.exp) {
      for (const ws of this.ctx.getWebSockets()) {
        try {
          ws.close(4011, '');
        } catch {}
      }
      this.dropCore();
      this.meta = null;
      this.socks.clear();
      await this.ctx.storage.deleteAll();
      console.log(JSON.stringify({ room: 'invite', kind: 'ended', code: 4011, n: 0 }));
      return;
    }
    let next = Infinity;
    for (const table of ['resume', 'bans']) {
      if (!this.hasTable(table)) continue;
      this.sql.exec(`DELETE FROM ${table} WHERE until <= ?`, now);
      const r = this.sql.exec(`SELECT MIN(until) AS t FROM ${table}`).one();
      if (r.t !== null) next = Math.min(next, r.t);
    }
    if (meta?.kind === 'invite') next = Math.min(next, meta.exp);
    if (next < Infinity) {
      this.alarmAt = next;
      await this.ctx.storage.setAlarm(next);
    }
  }
}
