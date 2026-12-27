import { DurableObject } from 'cloudflare:workers';
import route from '../../src/corrida/route.json';
import { createTracker } from '../../src/corrida/tracker.js';

const MOST_CHARACTERS = 64_000;
const MOST_POINTS = 400;
const KEPT_FOR_MS = 86_400_000;
const seconds = (iso) => Date.parse(iso) / 1000;

function headersFor(request, env) {
  const origin = request.headers.get('origin');
  const allowed = String(env.ALLOWED_ORIGINS).split(',');
  return {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    vary: 'origin',
    ...(allowed.includes(origin) ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS' } : {}),
  };
}

async function sameSecret(given, wanted) {
  if (!given || !wanted) return false;
  const digest = (value) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return crypto.subtle.timingSafeEqual(await digest(given), await digest(wanted));
}

function keyFrom(request) {
  const [kind, value = ''] = (request.headers.get('authorization') ?? '').split(' ');
  if (kind === 'Bearer') return value;
  if (kind !== 'Basic') return null;
  try {
    return atob(value).split(':').slice(1).join(':');
  } catch {
    return null;
  }
}

function pointsFrom(message) {
  if (message?._type === 'location') return [{ t: message.tst, lat: message.lat, lon: message.lon, acc: message.acc }];
  return Array.isArray(message?.points) ? message.points.slice(-MOST_POINTS) : [];
}

export class Run extends DurableObject {
  async load() {
    const { OPENS_AT, STARTS_AT, CLOSES_AT } = this.env;
    this.times ??= { opens: seconds(OPENS_AT), starts: seconds(STARTS_AT), closes: seconds(CLOSES_AT) };
    if (this.tracker) return;
    const saved = await this.ctx.storage.get('state');
    this.heardAt = (await this.ctx.storage.get('heardAt')) ?? null;
    this.tracker = createTracker({ points: route.points, stepM: route.step_m, startsAt: this.times.starts, saved });
  }

  async take(message) {
    await this.load();
    const now = Date.now() / 1000;
    if (now < this.times.opens || now > this.times.closes) return { open: false, opensAt: this.times.opens, over: now > this.times.closes };
    const { state } = this.tracker;
    if (message.stop === true && now >= this.times.starts) this.tracker.stop();
    const points = pointsFrom(message).filter((point) => point?.t <= now + 60).sort((a, b) => a.t - b.t);
    const results = points.map((point) => this.tracker.accept(point));
    this.tracker.settle(now);
    if (points.length && !state.finished) this.heardAt = now;
    await this.ctx.storage.put({ state, heardAt: this.heardAt });
    if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(this.times.closes * 1000 + KEPT_FOR_MS);
    return { open: true, last: results.at(-1) ?? null, d: state.d, finished: state.finished };
  }

  async show(after) {
    await this.load();
    const { state } = this.tracker;
    if (this.tracker.settle(Date.now() / 1000)) await this.ctx.storage.put({ state });
    return {
      now: Date.now() / 1000,
      runner: this.env.RUNNER,
      startsAt: this.times.starts,
      closesAt: this.times.closes,
      heardAt: this.heardAt,
      finished: state.finished,
      samples: state.samples.filter(([t]) => t > after),
    };
  }

  async alarm() {
    await this.ctx.storage.deleteAll();
    this.tracker = null;
  }
}

export default {
  async fetch(request, env) {
    const headers = headersFor(request, env);
    const answer = (status, body) => new Response(JSON.stringify(body), { status, headers });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const { pathname, searchParams } = new URL(request.url);
    const run = env.RUN.get(env.RUN.idFromName(env.STARTS_AT));

    if (request.method === 'POST' && pathname === '/send') {
      if (!(await sameSecret(keyFrom(request), env.RUN_KEY))) return answer(401, { error: 'key' });
      const body = await request.text();
      if (body.length > MOST_CHARACTERS) return answer(413, { error: 'size' });
      let message;
      try {
        message = JSON.parse(body);
      } catch {
        return answer(400, { error: 'json' });
      }
      if (!message || typeof message !== 'object') return answer(400, { error: 'json' });
      const result = await run.take(message);
      return answer(200, message._type ? [] : result);
    }
    if (request.method === 'GET' && pathname.startsWith('/run/')) {
      if (!(await sameSecret(pathname.slice(5), env.VIEW_ID))) return answer(404, { error: 'run' });
      return answer(200, await run.show(Number(searchParams.get('after')) || 0));
    }
    return answer(404, { error: 'path' });
  },
};
