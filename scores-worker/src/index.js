import { DurableObject } from 'cloudflare:workers';
import holdRows from '../../assets/rodovia/holds.json';
import { createClimbJudge } from '../../worker/src/climb-judge.js';
import { createDesk, createLeague, placeOf } from './league.js';

const CITIES = new Set(['braga']);
const MOST_PAGES = { place: 40, network: 120, city: 1000 };
const SILENT_MS = 10_000;
const MOST_CHARACTERS = 24_000;
const DAY_MS = 86_400_000;
const AFTER_MIDNIGHT_MS = 60_000;
const startOfDay = () => Math.floor(Date.now() / DAY_MS) * DAY_MS;
const text = (status, body) => new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });
const origins = (env) => String(env.ALLOWED_ORIGINS ?? '').split(',').map((origin) => origin.trim()).filter(Boolean);

async function sameSecret(given, wanted) {
  if (!given || !wanted) return false;
  const digest = (value) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return crypto.subtle.timingSafeEqual(await digest(given), await digest(wanted));
}

function closeQuietly(socket, code, reason) {
  try {
    socket.close(code, reason);
  } catch {
    return;
  }
}

function sendQuietly(socket, message) {
  try {
    socket.send(JSON.stringify(message));
  } catch {
    return;
  }
}

function leavesAsSilent(socket) {
  const seat = socket.deserializeAttachment();
  if (seat?.greeted || Date.now() - (seat?.since ?? 0) < SILENT_MS) return false;
  closeQuietly(socket, 1008, 'silent');
  return true;
}

export class Scores extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.turn = Promise.resolve();
    this.league = createLeague({ sql: (query, ...values) => ctx.storage.sql.exec(query, ...values).toArray(), judge: createClimbJudge(holdRows) });
    this.desk = createDesk({
      league: this.league,
      everyone: () => ctx.getWebSockets(),
      seatOf: (socket) => socket.deserializeAttachment(),
      setSeat: (socket, seat) => socket.serializeAttachment(seat),
      send: sendQuietly,
    });
  }

  wakeTomorrow() {
    return this.ctx.storage.setAlarm(startOfDay() + DAY_MS + AFTER_MIDNIGHT_MS);
  }

  async alarm() {
    this.league.openDay();
    for (const socket of this.ctx.getWebSockets()) if ((socket.deserializeAttachment()?.since ?? 0) < startOfDay()) closeQuietly(socket, 1012, 'new day');
    await this.wakeTomorrow();
  }

  async fetch(request) {
    if (request.method === 'DELETE') {
      const changes = this.league.ban(new URL(request.url).searchParams.get('name') ?? '');
      if (!changes) return text(404, 'no such player');
      changes.forEach(this.desk.announce);
      return text(200, 'removed');
    }
    if ((await this.ctx.storage.getAlarm()) === null) await this.wakeTomorrow();
    const origin = await this.league.originOf(request.headers.get('X-Address'));
    const seats = this.ctx.getWebSockets().filter((socket) => !leavesAsSilent(socket)).map((socket) => socket.deserializeAttachment()?.origin);
    if (seats.length >= MOST_PAGES.city) return text(503, 'full');
    if (['place', 'network'].some((kind) => seats.filter((seat) => seat?.[kind] === origin[kind]).length >= MOST_PAGES[kind])) return text(429, 'too many pages');
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ player: null, at: 0, origin, since: Date.now() });
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(socket, raw) {
    this.turn = this.turn.then(() => this.take(socket, raw)).catch((e) => {
      console.error('message failed', e.message);
      closeQuietly(socket, 1011, 'try again');
    });
    return this.turn;
  }

  async take(socket, raw) {
    if (typeof raw !== 'string' || raw.length > MOST_CHARACTERS) {
      closeQuietly(socket, 1009, 'too long');
      return;
    }
    const seat = await this.desk.hear(socket, socket.deserializeAttachment(), raw);
    if (seat) socket.serializeAttachment(seat);
    else closeQuietly(socket, 1008, 'too many messages');
  }

  webSocketClose(socket, code) {
    closeQuietly(socket, code === 1005 || code === 1006 ? 1000 : code, 'bye');
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/health') return text(200, 'ok');
    const [, city, room, ...rest] = url.pathname.split('/');
    if (!CITIES.has(city) || rest.length) return text(404, 'not found');
    const scores = env.SCORES.get(env.SCORES.idFromName(city), { locationHint: 'weur' });
    if (room === 'players' && request.method === 'DELETE') {
      const given = (request.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
      return (await sameSecret(given, env.ADMIN_TOKEN)) ? scores.fetch(request) : text(401, 'unauthorized');
    }
    if (room !== 'live') return text(404, 'not found');
    if (request.method !== 'GET' || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return text(426, 'upgrade required');
    if (!origins(env).includes(request.headers.get('Origin') ?? '')) return text(403, 'forbidden');
    const address = request.headers.get('CF-Connecting-IP') ?? 'local';
    const { success } = await env.CONNECTS.limit({ key: placeOf(address) });
    if (!success) return text(429, 'too many connections');
    return scores.fetch(new Request(request.url, { headers: { Upgrade: 'websocket', 'X-Address': address } }));
  },
};
