import { DurableObject } from 'cloudflare:workers';
import route from '../../src/corrida/route.json';
import { createTracker } from '../../src/corrida/tracker.js';
import { createTrail, freshPoints } from '../../src/corrida/trail.js';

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

export class Trail extends DurableObject {
  async load() {
    if (this.trail) return;
    this.heardAt = (await this.ctx.storage.get('heardAt')) ?? null;
    this.isStopped = (await this.ctx.storage.get('isStopped')) ?? false;
    this.startedAt = (await this.ctx.storage.get('startedAt')) ?? 0;
    this.trail = createTrail({ saved: await this.ctx.storage.get('state') });
  }

  async take(message) {
    await this.load();
    if (message.stop === true) {
      this.isStopped = true;
      await this.forget();
      await this.ctx.storage.put({ isStopped: true });
    } else if (message.start === true && this.isStopped) {
      this.isStopped = false;
      this.startedAt = Date.now() / 1000;
      await this.ctx.storage.put({ isStopped: false, startedAt: this.startedAt });
    }
    if (this.isStopped) return { stopped: true, kept: 0, last: null };
    const results = freshPoints(pointsFrom(message), Date.now() / 1000, this.startedAt).map((point) => this.trail.accept(point));
    const kept = results.filter((result) => result === 'kept').length;
    if (kept) this.heardAt = Date.now() / 1000;
    if (results.length) await this.ctx.storage.put({ state: this.trail.state, heardAt: this.heardAt });
    if (kept) await this.ctx.storage.setAlarm(Date.now() + KEPT_FOR_MS);
    return { stopped: false, kept, last: results.at(-1) ?? null };
  }

  async show(after) {
    await this.load();
    const { points } = this.trail.state;
    return { now: Date.now() / 1000, runner: this.env.RUNNER, heardAt: this.heardAt, from: points[0]?.[0] ?? null, points: points.filter(([t]) => t > after) };
  }

  async forget() {
    await this.ctx.storage.delete(['state', 'heardAt']);
    await this.ctx.storage.deleteAlarm();
    this.trail = createTrail();
    this.heardAt = null;
  }

  async alarm() {
    await this.load();
    await this.forget();
  }
}

export default {
  async fetch(request, env) {
    const headers = headersFor(request, env);
    const answer = (status, body) => new Response(JSON.stringify(body), { status, headers });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const { pathname, searchParams } = new URL(request.url);
    const run = env.RUN.get(env.RUN.idFromName(env.STARTS_AT));
    const trail = () => env.TRAIL.get(env.TRAIL.idFromName('free'));

    if (request.method === 'POST' && ['/send', '/free'].includes(pathname)) {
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
      const result = await (pathname === '/free' ? trail() : run).take(message);
      return answer(200, message._type ? [] : result);
    }
    if (request.method === 'GET' && pathname.startsWith('/run/')) {
      if (!(await sameSecret(pathname.slice(5), env.VIEW_ID))) return answer(404, { error: 'run' });
      return answer(200, await run.show(Number(searchParams.get('after')) || 0));
    }
    if (request.method === 'GET' && pathname.startsWith('/trail/')) {
      if (!(await sameSecret(pathname.slice(7), env.TRAIL_ID))) return answer(404, { error: 'trail' });
      return answer(200, await trail().show(Number(searchParams.get('after')) || 0));
    }
    return answer(404, { error: 'path' });
  },
};
