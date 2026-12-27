import { placeAt } from './tracker.js';

const SERVER = 'https://braga-corrida.isatimur-it.workers.dev';
const LOCAL_HOSTS = ['localhost', '127.0.0.1'];
const ASK_EVERY_MS = 10_000;
const DELAY_S = 15;
const QUIET_S = 90;

export function serverUrl({ hostname, search }) {
  return LOCAL_HOSTS.includes(hostname) ? new URLSearchParams(search).get('corridaUrl') ?? SERVER : SERVER;
}

export function createLive(id) {
  const base = serverUrl(location);
  let info = null;
  let samples = [];
  let shift = 0;
  let failed = false;
  let missing = false;

  async function ask() {
    const after = samples.at(-1)?.[0] ?? 0;
    try {
      const reply = await fetch(`${base}/run/${encodeURIComponent(id)}?after=${after}`);
      missing = reply.status === 404;
      if (!reply.ok) throw new Error(String(reply.status));
      const news = await reply.json();
      if (info && news.now < info.now) return;
      const newest = samples.at(-1)?.[0] ?? 0;
      shift = news.now - Date.now() / 1000;
      samples = samples.concat(news.samples.filter(([t]) => t > newest));
      info = news;
      failed = false;
    } catch {
      failed = true;
    }
  }

  const now = () => Date.now() / 1000 + shift;
  function status() {
    if (!info && missing) return 'missing';
    if (!info) return failed ? 'offline' : 'loading';
    if (info.finished) return 'finished';
    if (now() < info.startsAt) return 'before';
    if (now() > info.closesAt) return 'over';
    if (!info.heardAt) return 'waiting';
    return now() - info.heardAt > QUIET_S ? 'quiet' : 'live';
  }

  ask();
  const timer = setInterval(() => {
    if (document.hidden || ['finished', 'over'].includes(status())) return;
    ask();
  }, ASK_EVERY_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) ask(); });

  return {
    status,
    get runner() { return info?.runner ?? ''; },
    get startsAt() { return info?.startsAt ?? 0; },
    get heardAgo() { return info?.heardAt ? Math.max(0, now() - info.heardAt) : null; },
    get elapsed() {
      if (!info) return 0;
      const end = info.finished ? samples.at(-1)?.[0] ?? info.startsAt : now() - DELAY_S;
      return Math.max(0, end - info.startsAt);
    },
    get untilStart() { return info ? Math.max(0, info.startsAt - now()) : 0; },
    get distance() { return info ? info.finished ? samples.at(-1)?.[1] ?? 0 : placeAt(samples, info.startsAt, now() - DELAY_S) : 0; },
    stop: () => clearInterval(timer),
  };
}
