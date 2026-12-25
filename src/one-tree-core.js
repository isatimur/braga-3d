export const ONE_TREE_ORIGIN = 'https://xmas-tree.online';
export const OWN_ROOM = 'braga';
export const FILL_ROOM = 'main';
export const IMG_BATCH = 65;
export const ORNAMENT_M = 1.35;
export const OUT_M = 0.62;
export const LOW_Y = 2.4;
export const HIGH_Y = 23.5;
const REPORT_TIMEOUT_MS = 9000;

export function apiOrigin(search) {
  const asked = new URLSearchParams(search).get('onetree');
  if (asked && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(asked)) return asked;
  return ONE_TREE_ORIGIN;
}

export function liveUrl(origin, room) {
  return `${origin.replace(/^http/, 'ws')}/api/live?room=${encodeURIComponent(room)}`;
}

export async function sendReport(origin, id, { send = fetch, timeoutMs = REPORT_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    await send(`${origin}/api/o/${encodeURIComponent(id)}/report`, { method: 'POST', mode: 'no-cors', credentials: 'omit', signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function hash32(text, seed) {
  let h = seed >>> 0;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 2654435761);
    h ^= h >>> 15;
  }
  h = Math.imul(h ^ (h >>> 13), 2246822507);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function hangPoint(id, coneR, top, { low = LOW_Y, high = HIGH_Y, out = OUT_M } = {}) {
  const u = hash32(id, 0x9e3779b9);
  const a = hash32(id, 0x85ebca6b) * Math.PI * 2;
  const areaBelow = (h) => 1 - (1 - h / top) ** 2;
  const f = areaBelow(low) + (areaBelow(high) - areaBelow(low)) * u;
  const y = top * (1 - Math.sqrt(1 - f));
  const r = coneR(y) + out;
  return { x: Math.cos(a) * r, y, z: Math.sin(a) * r, facing: Math.atan2(Math.cos(a), Math.sin(a)), phase: hash32(id, 0xc2b2ae35) * Math.PI * 2 };
}

export function layoutPoints(list, coneR, top, { gap = ORNAMENT_M * 0.95, tries = 12, ...band } = {}) {
  const placed = [];
  const out = new Map();
  const oldestFirst = [...list].sort((a, b) => (a.t - b.t) || (a.id < b.id ? -1 : 1));
  for (const o of oldestFirst) {
    let best = null, bestRoom = -1;
    for (let k = 0; k < tries; k++) {
      const p = hangPoint(k ? `${o.id}:${k}` : o.id, coneR, top, band);
      let room = Infinity;
      for (const q of placed) room = Math.min(room, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z));
      if (room >= gap) { best = p; break; }
      if (room > bestRoom) { bestRoom = room; best = p; }
    }
    placed.push(best);
    out.set(o.id, best);
  }
  return out;
}

export function pickOrnaments(own, fill, cap, reported = []) {
  const isOrnament = (it) => it && it.k === 'ornament' && typeof it.id === 'string';
  const seen = new Set(reported);
  const out = [];
  for (const [room, items] of [[OWN_ROOM, own], [FILL_ROOM, fill]]) {
    for (const it of items ?? []) {
      if (out.length >= cap) return out;
      if (!isOrnament(it) || seen.has(it.id)) continue;
      seen.add(it.id);
      out.push({ id: it.id, name: it.n || '', country: it.c || '', shape: it.sh || 'ball', t: it.t || 0, room });
    }
  }
  return out;
}

export function missingImages(list, have) {
  const ids = list.map((o) => o.id).filter((id) => !have.has(id));
  const batches = [];
  for (let i = 0; i < ids.length; i += IMG_BATCH) batches.push(ids.slice(i, i + IMG_BATCH));
  return batches;
}

export function arrivals(prev, next) {
  if (!prev) return [];
  const before = new Set(prev.map((o) => o.id));
  return next.filter((o) => o.room === OWN_ROOM && !before.has(o.id));
}

export function assignCells(list, cells, capacity) {
  const keep = new Set(list.map((o) => o.id));
  const next = new Map();
  const free = [];
  const used = new Set();
  for (const [id, cell] of cells) {
    if (keep.has(id)) { next.set(id, cell); used.add(cell); }
  }
  for (let c = 0; c < capacity; c++) if (!used.has(c)) free.push(c);
  const fresh = [];
  for (const o of list) {
    if (next.has(o.id) || !free.length) continue;
    const cell = free.shift();
    next.set(o.id, cell);
    fresh.push(o.id);
  }
  return { cells: next, fresh };
}
