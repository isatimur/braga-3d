#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { lisbonDay } from '../src/festas-core.js';
import { dailyRoute, holdLinks, readHolds, SAVE_KEY } from '../src/rodovia-play-core.js';

const arg = (key, fallback) => {
  const i = process.argv.indexOf(`--${key}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const BASE = arg('base', 'http://127.0.0.1:5571/');
const OUT = arg('out', '');
const PORT = Number(arg('port', '8791'));
const WRANGLER = process.argv.includes('--wrangler');
const CORE = process.env.PLAYWRIGHT_CORE;
if (!CORE || !existsSync(CORE)) {
  console.log('skip: set PLAYWRIGHT_CORE to playwright-core/index.mjs');
  process.exit(77);
}
const { chromium, devices } = await import(pathToFileURL(CORE).href);
if (OUT) mkdirSync(OUT, { recursive: true });

const HOLDS = readHolds(JSON.parse(readFileSync(new URL('../assets/rodovia/holds.json', import.meta.url))));
const ROUTE = dailyRoute(HOLDS, holdLinks(HOLDS), lisbonDay(new Date()).ymd);
const PHONE = JSON.parse(readFileSync(new URL('../perf/budgets.json', import.meta.url))).walk.phone;
const SPOTS = { fast: [-212, 203], slow: [-210, 204.5] };
const failures = [];
const report = (good, text) => {
  console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`);
  if (!good) failures.push(text);
};

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const nodeServer = (port) => [[here('./social-dev-server.mjs'), '--open-talk', '--port', String(port)], {}];
const wranglerServer = (port) => {
  const vars = { SOCIAL_ON: '1', OPEN_TALK: '1', TEST_HOOKS: '1', ALLOWED_ORIGINS: new URL(BASE).origin, SOCIAL_SECRET: 'a local test value' };
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLOUDFLARE_|CF_)/.test(k)));
  return [
    [here('../worker/node_modules/wrangler/bin/wrangler.js'), 'dev', '--local', '--port', String(port), '--inspector-port', String(port + 1000), '--persist-to', mkdtempSync(join(tmpdir(), 'rodovia-live-')), '--show-interactive-dev-session=false', ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])],
    { cwd: here('../worker'), env: { ...env, WRANGLER_SEND_METRICS: 'false' } },
  ];
};

async function startServer(port) {
  const [args, options] = (WRANGLER ? wranglerServer : nodeServer)(port);
  const server = spawn(process.execPath, args, { ...options, stdio: 'ignore', detached: true });
  const stop = () => {
    try {
      process.kill(-server.pid, 'SIGTERM');
    } catch {
      return;
    }
  };
  for (let i = 0; i < 100 && server.exitCode === null; i++) {
    const healthy = await fetch(`http://localhost:${port}/health`).then((r) => r.ok, () => false);
    if (healthy) return { kill: stop };
    await new Promise((done) => setTimeout(done, 200));
  }
  stop();
  throw new Error(`the social server on port ${port} did not start`);
}

function installTools() {
  const b = window.__braga;
  const KX = Math.cos((41.5503 * Math.PI) / 180) * 111320;
  const ox = (-8.40262 + 8.42) * KX, oz = -(41.55375 - 41.5503) * 110574;
  const pause = (ms) => new Promise((done) => setTimeout(done, ms));
  const until = async (test, seconds) => {
    const end = performance.now() + seconds * 1000;
    while (performance.now() < end) {
      if (test()) return true;
      await pause(16);
    }
    return false;
  };
  const read = new Set();
  new MutationObserver(() => { for (const el of document.querySelectorAll('#hud, .hud-banner, [class*="hud-"]')) if (el.textContent) read.add(el.textContent); })
    .observe(document.body, { childList: true, subtree: true, characterData: true });
  window.__live = {
    pause, until,
    reads: (text, wait) => until(() => [...read].some((line) => line.includes(text)), wait),
    place([x, z]) {
      const spot = b.walk.freeNear((ox + x) / 4, (oz + z) / 4, 4);
      return !!spot && b.walk.teleport(spot.x, spot.z);
    },
    async climbTo(path, waitMs) {
      const game = () => b.rodoviaPlay.game;
      if (!(await until(() => game()?.phase() === 'climb', 12))) return 'the climb did not start';
      for (const id of path) {
        await pause(waitMs);
        if (!(await until(() => !game() || game().state.moving === 0, 3)) || !game()) return `fell before hold ${id}`;
        if (!game().take(id)) return `hold ${id} was not taken`;
      }
      return (await until(() => game()?.state.over === 'top', 3)) ? 'top' : 'no top';
    },
  };
}

async function openFriend(browser, port, name, { phone = false, size = { width: 1280, height: 800 }, link = `${BASE}play?lang=en&rodovia=1&meet=parque&social=1` } = {}) {
  const context = await browser.newContext(phone ? { ...devices['Pixel 7'], serviceWorkers: 'block' } : { viewport: size, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (/games? off|no figure|shader|GLSL/i.test(m.text()) && m.type() !== 'info') errors.push(m.text().slice(0, 200)); });
  await page.addInitScript((key) => localStorage.removeItem(key), SAVE_KEY);
  const url = new URL(link);
  url.searchParams.set('intro', '0');
  url.searchParams.set('socialUrl', `ws://localhost:${port}`);
  url.hash = 'walk&time=day&weather=clear&live=0';
  await page.goto(url.href, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__braga?.rodoviaPlay && window.__braga.social?.live.open, null, { timeout: 90000 });
  await page.evaluate(installTools);
  const shot = async (what) => { if (OUT) await page.screenshot({ path: `${OUT}/${name}-${what}.png` }); };
  return { page, context, errors, name, shot };
}
async function standAtTower(friend, spot) {
  await friend.page.waitForTimeout(11000);
  await friend.page.evaluate((p) => window.__live.place(p), spot);
  await friend.page.waitForTimeout(1500);
}
async function pressPlay({ page }) {
  await page.waitForFunction(() => document.querySelector('.hud-act:not([hidden]), .hud-key:not([hidden])'), null, { timeout: 8000 });
  await page.evaluate(() => { window.__live.started = window.__braga.rodoviaPlay.start('climb'); });
}
async function leave(friends) {
  for (const { context, errors, name } of friends) {
    report(errors.length === 0, `${name}: no error on the page${errors.length ? ` (${errors.join(' | ')})` : ''}`);
    await context.close();
  }
}
const reads = ({ page }, text) => page.evaluate((t) => window.__live.reads(t, 3), text);
const seconds = (page, id) => page.evaluate((who) => window.__braga.rodoviaPlay.live.climbs.get(who)?.ms / 1000, id);

async function checkRace(browser, port) {
  const fast = await openFriend(browser, port, 'desktop');
  const invitation = await fast.page.evaluate(async () => {
    const { social } = window.__braga;
    social.send({ t: 'invite' });
    await window.__live.until(() => social.state.inviteUrl && social.live.open, 8);
    return social.state.inviteUrl;
  });
  report(/room=\w+/.test(invitation) && /meet=parque/.test(invitation), 'an invitation made in the park names the room and the park');
  const slow = await openFriend(browser, port, 'phone', { phone: true, link: invitation });
  const inPark = await Promise.all([fast, slow].map(({ page }) => page.evaluate(() => Math.hypot(window.__braga.walk.position.x - 307.3, window.__braga.walk.position.z + 46.3) * 4 < 40)));
  report(inPark.every(Boolean), 'the invitation brings both friends to the tower');
  await Promise.all([standAtTower(fast, SPOTS.fast), standAtTower(slow, SPOTS.slow)]);
  const ids = await Promise.all([fast, slow].map(({ page }) => page.evaluate(() => window.__braga.social.live.id)));
  await pressPlay(fast);
  await slow.page.waitForTimeout(2000);
  await slow.shot('invited');
  report(await reads(slow, 'Join the race'),'the friend on the ground is asked to join');
  await pressPlay(slow);
  await fast.page.waitForTimeout(3600);
  await Promise.all([fast.shot('countdown'), slow.shot('countdown')]);
  const starts = await Promise.all([fast, slow].map(({ page }) => page.evaluate(() => Date.now() + [...window.__braga.rodoviaPlay.live.climbs.values()].find((c) => c.id === window.__braga.social.live.id).startAt - performance.now())));
  report(Math.abs(starts[0] - starts[1]) < 150, `both friends start together (${Math.abs(starts[0] - starts[1]).toFixed(0)} ms apart)`);
  const path = ROUTE.path.slice(1);
  const climbs = [fast.page.evaluate(([p, w]) => window.__live.climbTo(p, w), [path, 350]), slow.page.evaluate(([p, w]) => window.__live.climbTo(p, w), [path, 750])];
  await fast.page.waitForTimeout(6500);
  await Promise.all([fast.shot('race'), slow.shot('race')]);
  const seen = await slow.page.evaluate(async (id) => {
    const c = window.__braga.rodoviaPlay.live.climbs.get(id);
    await window.__live.until(() => c.gone || (c.figure?.root.visible && c.body.height() > 0.5), 5);
    return { height: c.body.height(), figure: !!c.figure?.root.visible, posed: !!c.pose, tag: !!window.__braga.social.state.peers[id]?.tag };
  }, ids[0]);
  report(seen.height > 0.5 && seen.figure && seen.posed, `the friend is seen on the wall at ${seen.height.toFixed(1)} m, as a climbing figure`);
  const cost = await slow.page.evaluate(() => ({ calls: window.__braga.calls, tris: window.__braga.triangles }));
  report(cost.calls > 0 && cost.calls <= PHONE.calls && cost.tris <= PHONE.tris, `the race stays inside the phone limits (${cost.calls} of ${PHONE.calls} calls, ${(cost.tris / 1e6).toFixed(2)} of ${PHONE.tris / 1e6} M triangles)`);
  report((await climbs[0]) === 'top', `the faster friend: ${await climbs[0]}`);
  await fast.page.waitForTimeout(500);
  await Promise.all([fast.shot('won'), slow.shot('rival-top')]);
  report(await reads(fast, 'You won the race'), 'the winner reads "You won the race!"');
  report(await reads(slow, 'reached the top in'),'the other friend hears that the top is taken');
  report((await climbs[1]) === 'top', `the slower friend: ${await climbs[1]}`);
  await slow.page.waitForTimeout(500);
  await slow.shot('second');
  report(await reads(slow, 'Place 2 of 2'),'the second reads "Place 2 of 2"');
  const times = await Promise.all([fast, slow].map(({ page }) => Promise.all(ids.map((id) => seconds(page, id)))));
  report(JSON.stringify(times[0]) === JSON.stringify(times[1]) && times[0][0] < times[0][1], `both pages hold the same times (${times[0].join(' s and ')} s)`);
  const down = await Promise.all([fast, slow].map(({ page }) => page.evaluate(() => window.__live.until(() => !window.__braga.rodoviaPlay.game && !window.__braga.walk.seated && [...window.__braga.rodoviaPlay.live.climbs.values()].every((c) => c.gone), 10))));
  report(down.every(Boolean), 'both friends stand on the ground again');
  await leave([fast, slow]);
}

async function checkLostNetwork(browser, port, server) {
  const [alone, watcher] = await Promise.all(['lost', 'watcher'].map((name) => openFriend(browser, port, name, { size: { width: 720, height: 450 } })));
  await Promise.all([standAtTower(alone, SPOTS.fast), standAtTower(watcher, SPOTS.slow)]);
  await pressPlay(alone);
  const climb = alone.page.evaluate(([p, w]) => window.__live.climbTo(p, w), [ROUTE.path.slice(1), 600]);
  await alone.page.waitForFunction(() => window.__braga.rodoviaPlay.game?.state.trail.length > 4, null, { timeout: 25000 });
  const onWall = await watcher.page.evaluate(() => [...window.__braga.rodoviaPlay.live.climbs.values()].some((c) => !c.gone));
  report(onWall, 'the watcher on the ground sees the climb');
  await watcher.shot('watching');
  server.kill();
  await alone.page.waitForTimeout(1500);
  await alone.shot('lost');
  report(await reads(alone, 'Your climb goes on'),'the climber reads that the link is lost');
  report((await climb) === 'top', `the climb without a network: ${await climb}`);
  await alone.page.waitForTimeout(600);
  const save = await alone.page.evaluate(() => window.__braga.rodoviaPlay.save);
  report(save.best.climb > 0 && !!save.gifts.magnesio, `the lost climber keeps the time (${save.best.climb} s) and the gift`);
  report(await watcher.page.evaluate(() => [...window.__braga.rodoviaPlay.live.climbs.values()].every((c) => c.gone)), 'no friend stays frozen on the wall of the watcher');
  await alone.page.evaluate(() => window.__live.until(() => !window.__braga.rodoviaPlay.game && !window.__braga.walk.seated, 9));
  await alone.page.evaluate((p) => window.__live.place(p), SPOTS.fast);
  await alone.page.waitForTimeout(600);
  await pressPlay(alone);
  report(await alone.page.evaluate(() => window.__live.until(() => window.__braga.rodoviaPlay.game?.phase() === 'climb', 3)), 'with no server the next climb starts at once');
  await leave([alone, watcher]);
}

const servers = await Promise.all([startServer(PORT), startServer(PORT + 1)]);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  await Promise.all([
    checkRace(browser, PORT).catch((e) => report(false, `race: ${String(e).slice(0, 400)}`)),
    checkLostNetwork(browser, PORT + 1, servers[1]).catch((e) => report(false, `lost network: ${String(e).slice(0, 400)}`)),
  ]);
} finally {
  await browser.close();
  for (const server of servers) server.kill();
}
console.log(failures.length ? `${failures.length} failed` : 'all passed');
process.exit(failures.length ? 1 : 0);
