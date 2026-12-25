#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const at = process.argv.indexOf('--base');
const BASE = at > 0 ? process.argv[at + 1] : 'http://127.0.0.1:5571/';
const CORE = process.env.PLAYWRIGHT_CORE;
if (!CORE || !existsSync(CORE)) {
  console.log('set PLAYWRIGHT_CORE to playwright-core/index.mjs');
  process.exit(2);
}
const OUT = new URL('../data/castanhas.json', import.meta.url);
const { people } = JSON.parse(readFileSync(new URL('../data/locals.json', import.meta.url), 'utf8'));
const ABOUT = 'Ways a bicycle can take between the six neighbours, found on the drawn streets by scripts/make-castanhas-ways.mjs. Each way is a list of [lat, lon]. Do not edit; run the script again when a neighbour or a street moves.';
const { chromium } = await import(pathToFileURL(CORE).href);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await (await browser.newContext({ serviceWorkers: 'block' })).newPage();
await page.goto(`${BASE}?intro=0&lang=en#walk&time=day&weather=clear&live=0`);
await page.waitForFunction(() => window.__braga?.ready && window.__braga.walk?.active && window.__braga.walk.state.lanes > 0, null, { timeout: 60000 });
await page.evaluate(([lat, lon]) => {
  const { walk, project } = window.__braga;
  const { x, z } = project(lat, lon);
  const spot = walk.freeNear(x, z, 12);
  walk.teleport(spot.x, spot.z);
}, people[0].at);
await page.waitForTimeout(8000);

const ways = await page.evaluate((spots) => {
  const { walk, project } = window.__braga;
  const M = 0.25, CELL = 1.5 * M;
  const o = project(41.55, -8.42), n = project(41.551, -8.42), e = project(41.55, -8.419);
  const toLatLon = (x, z) => [41.55 + ((z - o.z) / (n.z - o.z)) * 0.001, -8.42 + ((x - o.x) / (e.x - o.x)) * 0.001];
  const ring = (r) => Array.from({ length: 8 }, (_, k) => [Math.cos((k * Math.PI) / 4) * r * M, Math.sin((k * Math.PI) / 4) * r * M]);
  const TIGHT = [[0, 0], ...ring(0.75)], WIDE = ring(2.6);
  const seen = new Map();
  const costAt = (i, j) => {
    const k = `${i},${j}`;
    if (!seen.has(k)) {
      const clear = (around) => around.every(([a, b]) => walk.free(i * CELL + a, j * CELL + b));
      seen.set(k, !clear(TIGHT) ? Infinity : clear(WIDE) ? 1 : 4);
    }
    return seen.get(k);
  };
  const find = (from, to) => {
    const goal = [to.x / CELL, to.z / CELL];
    const rest = ([i, j]) => Math.hypot(i - goal[0], j - goal[1]);
    const cost = new Map(), back = new Map(), done = new Set(), queue = [];
    const push = (f, cell) => { (queue[Math.floor(f * 2)] ??= []).push(cell); };
    const ci = Math.round(from.x / CELL), cj = Math.round(from.z / CELL);
    for (let i = ci - 4; i <= ci + 4; i++) for (let j = cj - 4; j <= cj + 4; j++) {
      if (costAt(i, j) === Infinity) continue;
      cost.set(`${i},${j}`, 0);
      push(rest([i, j]), [i, j]);
    }
    for (let f = 0; f < queue.length; f++) {
      while (queue[f]?.length) {
        const cell = queue[f].pop(), k = cell.join();
        if (done.has(k)) continue;
        done.add(k);
        if (rest(cell) * CELL < 4 * M) {
          const path = [];
          for (let step = k; step; step = back.get(step)) path.push(step.split(',').map((v) => +v * CELL));
          return path.reverse();
        }
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const next = [cell[0] + a, cell[1] + b], id = next.join();
          const total = cost.get(k) + Math.hypot(a, b) * costAt(...next);
          if (total >= (cost.get(id) ?? Infinity)) continue;
          cost.set(id, total);
          back.set(id, k);
          push(Math.max(f / 2, total + rest(next)), next);
        }
      }
    }
    return null;
  };
  const straight = ([ax, az], [bx, bz]) => {
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / (0.5 * M));
    for (let s = 0; s <= steps; s++) {
      const x = ax + ((bx - ax) * s) / steps, z = az + ((bz - az) * s) / steps;
      if (!TIGHT.every(([a, b]) => walk.free(x + a, z + b)) || !WIDE.every(([a, b]) => walk.free(x + a * 0.6, z + b * 0.6))) return false;
    }
    return true;
  };
  const pulled = (path) => {
    const out = [path[0]];
    for (let i = 0; i < path.length - 1;) {
      let far = i + 1;
      for (let j = i + 2; j < path.length && j < i + 40; j++) if (straight(path[i], path[j])) far = j;
      out.push(path[far]);
      i = far;
    }
    return out;
  };
  const found = {};
  spots.forEach((a, i) => spots.slice(i + 1).forEach((b) => {
    const path = find(project(...a.at), project(...b.at));
    found[`${a.id}-${b.id}`] = path && pulled(path).map(([x, z]) => toLatLon(x, z).map((v) => +v.toFixed(6)));
  }));
  return found;
}, people.map(({ id, at: spot }) => ({ id, at: spot })));
await browser.close();
const lost = Object.entries(ways).filter(([, way]) => !way).map(([id]) => id);
if (lost.length) {
  console.error(`no way for ${lost.join(', ')}`);
  process.exit(1);
}
const rows = Object.entries(ways).map(([id, way]) => `    ${JSON.stringify(id)}: ${JSON.stringify(way)}`).join(',\n');
writeFileSync(OUT, `{\n  "_about": ${JSON.stringify(ABOUT)},\n  "v": 1,\n  "ways": {\n${rows}\n  }\n}\n`);
console.log(`${Object.keys(ways).length} ways, ${Object.values(ways).flat().length} points`);
