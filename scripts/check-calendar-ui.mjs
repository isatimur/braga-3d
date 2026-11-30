#!/usr/bin/env node
// The calendar in a browser (docs/specs/calendar.md, Test plan), on a
// desktop and a phone:
//   1  the festival crowd from data/calendar.json
//   2-9 in two time profiles, L (live mode, Braga's default) and P (a preset):
//      the state before, a plain walk (the live-mode exit fix), the list and
//      Esc, "Go there", no leak into the hash or storage, leaving the walk
//      ends the visit, a hashchange ends it, one panel at a time
//   10 no page errors and no shader errors
//
//   PLAYWRIGHT_CORE=<path>/playwright-core/index.mjs \
//     node scripts/check-calendar-ui.mjs [--base http://localhost:5471/] [--out dir]
//        [--viewports desktop,phone] [--profiles L,P] [--steps 1,2,...,10]
//        [--query hud=2]
//
// Needs a served build (npx vite preview). Exit 77 without PLAYWRIGHT_CORE.
// Screenshots go to --out; the builder views each one.
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  const v = i > 0 ? process.argv[i + 1] : undefined;
  return v === undefined || v.startsWith('--') ? d : v;
};
const BASE = arg('base', 'http://localhost:5471/').replace(/\/?$/, '/');
const OUT = arg('out', '');
const VIEWPORTS = arg('viewports', 'desktop,phone').split(',');
const PROFILES = arg('profiles', 'L,P').split(',');
const STEPS = new Set(arg('steps', '1,2,3,4,5,6,7,8,9,10').split(',').map(Number));
const CORE = process.env.PLAYWRIGHT_CORE;
if (!CORE || !existsSync(CORE)) {
  console.log('skip: set PLAYWRIGHT_CORE to playwright-core/index.mjs');
  process.exit(77);
}
const { chromium, devices } = await import(pathToFileURL(CORE).href);
if (OUT) mkdirSync(OUT, { recursive: true });

const fails = [];
const ok = (cond, msg) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!cond) fails.push(msg);
  return cond;
};
const near = (a, b) => Math.abs(a - b) < 0.005;
const launch = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const ctxOpts = (vp) => (vp === 'phone' ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 800 } });
const watch = (page, errors) => {
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => {
    if (m.type() === 'error' && /shader|WebGLProgram|GLSL/i.test(m.text())) errors.push(m.text().slice(0, 200));
  });
};
const shot = async (page, name) => {
  if (!OUT) return;
  const file = join(OUT, `${name}.jpg`);
  await page.screenshot({ path: file, type: 'jpeg', quality: 80 });
  console.log(`     screenshot ${file}`);
};
// Ready: the page, the street layer and the calendar
const ready = (page) =>
  page.waitForFunction(
    () => window.__braga?.ready === true && window.__braga.streetscape?.stats?.status === 'ready' && window.__braga.calendar?.entries?.length > 0,
    null,
    { timeout: 240000 },
  );

// ------------------------------------------------------------ step 1: the crowd
const CROWD_CASES = [
  { url: 'play?now=2026-06-23T21:00&intro=0&layers=standard#walk&live=0&time=sunset', crowd: 'festival-night', demand: 1.3 },
  { url: 'play?now=2026-06-22T21:00&intro=0&layers=standard#walk&live=0&time=sunset', crowd: null, demand: 0.87 },
  { url: 'play?now=2026-06-23T21:00&intro=0&layers=standard', crowd: 'festival-night', live: true },
];
async function stepCrowd(browser, vp) {
  for (const c of CROWD_CASES) {
    const ctx = await browser.newContext(ctxOpts(vp));
    const page = await ctx.newPage();
    const errors = [];
    watch(page, errors);
    await page.goto(BASE + c.url, { waitUntil: 'load' });
    await ready(page);
    // the traffic model ticks once a second: poll up to 2 s for the crowd
    await page.waitForFunction((w) => window.__braga.streetscape.stats.live.crowd === w && window.__braga.streetscape.stats.live.hour > 0, c.crowd, { timeout: 2000 }).catch(() => {});
    const live = await page.evaluate(() => ({ ...window.__braga.streetscape.stats.live, isLive: window.__braga.life?.live?.live }));
    const tag = `${vp} step 1 ${c.url}`;
    ok(live.crowd === c.crowd, `${tag}: crowd ${JSON.stringify(live.crowd)} (want ${JSON.stringify(c.crowd)})`);
    if (c.live) {
      ok(live.isLive === true, `${tag}: live mode on`);
      ok(live.hour >= 21 && live.hour < 21.5, `${tag}: crowd hour ${live.hour} in 21..21.5`);
    } else {
      ok(live.isLive === false, `${tag}: live mode off`);
      ok(near(live.demand, c.demand), `${tag}: demand ${live.demand} (want ${c.demand})`);
    }
    ok(errors.length === 0, `${tag}: no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
    await ctx.close();
  }
}

// ------------------------------------------------------------ steps 2-10: the list and the visit
// --query k=v joins the profile URLs (e.g. hud=2: the tool in HUD v2's map)
const QUERY = arg('query', '');
// with hud=2 the calendar is the HUD sheet (docs/specs/hud-one-v1.md, Phase 4)
const HUD = /(^|&)hud=2(&|$)/.test(QUERY);
const ROOT = HUD ? '#hud-sheets .calendar-sheet' : '#calendar';
const PROFILE_URL = {
  L: `?now=2026-11-27T12:00&intro=0&lang=pt&layers=standard${QUERY ? '&' + QUERY : ''}`,
  P: `?now=2026-11-27T12:00&intro=0&lang=pt&layers=standard${QUERY ? '&' + QUERY : ''}#live=0&time=sunset`,
};
// the scene state the visit must put back
const snapshot = (page) =>
  page.evaluate(() => {
    const B = window.__braga;
    const get = (k) => {
      try {
        return localStorage.getItem(k);
      } catch {
        return 'blocked';
      }
    };
    return {
      hash: location.hash,
      store: { season: get('braga-season'), time: get('braga-time'), live: get('braga-live') },
      season: B.season,
      time: B.time,
      atmo: B.atmosphere.time,
      live: B.life.live.live,
      now: B.life.live.now().getTime(),
      perf: performance.now(),
      day: new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(B.life.live.now()),
    };
  });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function stepsUi(browser, vp, profile) {
  const phone = vp === 'phone';
  const ctx = await browser.newContext(ctxOpts(vp));
  const page = await ctx.newPage();
  const errors = [];
  watch(page, errors);
  const tag = `${vp} ${profile}${QUERY ? ' ' + QUERY : ''}`;
  const openTool = async () => {
    await page.click('#tools-toggle');
    await page.click('#calendar-toggle');
    await page.waitForSelector(ROOT, { state: 'visible', timeout: 5000 });
  };
  const calOpen = () => page.evaluate((hud) => (hud ? window.__braga.hud.state.openId === 'calendar' : !document.getElementById('calendar').hidden), HUD);
  const leaveWalk = async () => {
    if (phone) await page.click('.walk-exit');
    else await page.keyboard.press('Escape');
    await page.waitForFunction(() => !window.__braga.walk?.active, null, { timeout: 15000 });
    await page.waitForTimeout(300);
  };
  const goNatal = async () => {
    await page.click('.calendar-item[data-id="braga-e-natal"][data-year="2026"]');
    await page.waitForSelector('#calendar-go', { timeout: 5000 });
    await page.click('#calendar-go');
    return page.waitForFunction(() => window.__braga.walk?.active && window.__braga.calendar.visit, null, { timeout: 90000 }).then(() => true, () => false);
  };
  const hidden = async () => !(await calOpen());
  try {
    // ---- 2 before
    await page.goto(BASE + PROFILE_URL[profile], { waitUntil: 'load' });
    await ready(page);
    await page.waitForSelector('#calendar-toggle', { state: 'attached', timeout: 30000 });
    await page.waitForTimeout(1500);
    const S0 = await snapshot(page);
    if (STEPS.has(2)) {
      ok(profile !== 'L' || S0.live === true, `${tag} step 2: live mode ${S0.live} (want ${profile === 'L'}), atmosphere ${S0.atmo}, hash ${S0.hash}`);
      if (profile === 'P') ok(S0.live === false && S0.atmo === 'sunset', `${tag} step 2: preset sunset, live off`);
    }

    // ---- 3 plain walk
    await page.click('#tools-toggle');
    await page.click('#walk-toggle');
    await page.waitForFunction(() => window.__braga.walk?.active, null, { timeout: 90000 });
    await page.waitForTimeout(500);
    const Hwalk = await page.evaluate(() => location.hash);
    await leaveWalk();
    const S1 = await snapshot(page);
    const H0 = S1.hash;
    if (STEPS.has(3)) {
      ok(same(S1.store, S0.store), `${tag} step 3: storage after a plain walk ${JSON.stringify(S1.store)} equals before`);
      ok(S1.atmo === S0.atmo && S1.live === S0.live, `${tag} step 3: atmosphere ${S1.atmo}, live ${S1.live} as before (${S0.atmo}, ${S0.live})`);
      console.log(`     Hwalk ${Hwalk}  H0 ${H0}`);
    }

    // ---- 4 list and Esc
    await openTool();
    // the sheet state (hud=2): openId, the tool's aria-expanded, no panel head
    const sheetSt = () => page.evaluate(() => ({
      openId: window.__braga.hud.state.openId,
      expanded: document.getElementById('calendar-toggle').getAttribute('aria-expanded'),
      head: document.querySelectorAll('#hud-sheets .calendar-head, #hud-sheets .calendar-close').length,
    }));
    if (HUD && STEPS.has(4) && profile === 'L') {
      const s = await sheetSt();
      ok(s.openId === 'calendar' && s.expanded === 'true', `${tag} step 4: the tool opens the sheet (openId ${s.openId}, aria-expanded ${s.expanded})`);
      ok(s.head === 0, `${tag} step 4: the sheet holds no .calendar-head and no .calendar-close (${s.head})`);
    }
    await page.keyboard.press('Escape');
    if (STEPS.has(4)) ok(await hidden(), `${tag} step 4: Esc closes the panel`);
    if (HUD && STEPS.has(4) && profile === 'L') {
      const s = await sheetSt();
      ok(s.openId === null && s.expanded === 'false', `${tag} step 4: Esc: openId ${s.openId}, aria-expanded ${s.expanded}`);
      await openTool();
      ok(await calOpen(), `${tag} step 4: one more tap on the tool opens it again (onClose)`);
      await page.click('#hud-sheets .hud-sheet-close');
      await page.waitForTimeout(250);
      const x = await sheetSt();
      ok(x.openId === null && x.expanded === 'false', `${tag} step 4: the sheet × closes it (openId ${x.openId}, aria-expanded ${x.expanded})`);
    }
    await openTool();
    if (HUD && STEPS.has(4) && profile === 'L') ok(await calOpen(), `${tag} step 4: after × the tool opens it again`);
    const list = await page.evaluate((root) => {
      const up = [...document.querySelectorAll(`${root} [data-group="upcoming"] .calendar-item`)].map((b) => `${b.dataset.id} ${b.dataset.year}`);
      const all = [...document.querySelectorAll(`${root} .calendar-item`)].map((b) => `${b.dataset.id} ${b.dataset.year}`);
      return { up, all, groups: [...document.querySelectorAll(`${root} .calendar-group h3`)].map((h) => h.textContent) };
    }, ROOT);
    if (STEPS.has(4)) {
      ok(list.up[0] === 'braga-e-natal 2026' && list.up[1] === 'semana-santa 2027', `${tag} step 4: "Em breve" starts with Natal 2026, then Semana Santa 2027 (${list.up.join(', ')})`);
      ok(!list.all.some((s) => /2026$/.test(s) && s !== 'braga-e-natal 2026'), `${tag} step 4: no ended 2026 entry (${list.all.join(', ')})`);
      ok(list.groups.includes('Em breve'), `${tag} step 4: pt group titles (${list.groups.join(', ')})`);
      await shot(page, `list.${vp}.${profile}`);
    }
    await page.click('.calendar-item[data-id="braga-e-natal"][data-year="2026"]');
    const card = await page.evaluate((root) => ({
      source: document.querySelector(`${root} .calendar-source`)?.textContent ?? '',
      href: document.querySelector(`${root} .calendar-source a`)?.href ?? '',
      go: !!document.getElementById('calendar-go'),
      footer: !!document.querySelector(`${root} .calendar-unreviewed`),
    }), ROOT);
    if (STEPS.has(4)) {
      ok(/natal\.braga\.pt/.test(card.source) && card.href.startsWith('https://natal.braga.pt'), `${tag} step 4: the Natal card names natal.braga.pt ("${card.source}")`);
      ok(card.go && card.footer, `${tag} step 4: the card has "Ir lá" and the "not reviewed" footer`);
      await shot(page, `card.${vp}.${profile}`);
    }

    // ---- 5 go
    await page.click('#calendar-go');
    const began = await page.waitForFunction(() => window.__braga.walk?.active && window.__braga.calendar.visit, null, { timeout: 90000 }).then(() => true, () => false);
    await page.waitForTimeout(1200);
    const v = await page.evaluate(() => {
      const B = window.__braga;
      const p = B.walk.position;
      const q = B.project(41.5517, -8.4208);
      return { d: Math.hypot(p.x - q.x, p.z - q.z) * B.projection.metresPerUnit, season: B.season, atmo: B.atmosphere.time, day: new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(B.life.live.now()) };
    });
    v.hidden = !(await calOpen());
    if (STEPS.has(5)) {
      ok(began, `${tag} step 5: "Ir lá" starts a walk and a visit`);
      ok(v.d <= 150, `${tag} step 5: the walker is ${v.d.toFixed(0)} m from the Avenida Central point (max 150)`);
      ok(v.season === 'winter' && v.atmo === 'night', `${tag} step 5: season ${v.season}, time ${v.atmo} (want winter, night)`);
      ok(v.day === '2026-12-01', `${tag} step 5: the scene date is ${v.day} (want 2026-12-01)`);
      ok(v.hidden, `${tag} step 5: the panel is closed`);
      await page.waitForTimeout(1500);
      await shot(page, `visit.${vp}.${profile}`);
    }

    // ---- 6 no leak
    await page.waitForTimeout(2000);
    const leak = await snapshot(page);
    if (STEPS.has(6)) {
      ok(leak.hash === Hwalk, `${tag} step 6: the hash ${leak.hash} equals a plain walk's ${Hwalk}`);
      ok(same(leak.store, S0.store), `${tag} step 6: storage ${JSON.stringify(leak.store)} equals before`);
    }

    // ---- 7 leaving the walk ends the visit
    await leaveWalk();
    const S2 = await snapshot(page);
    const visitGone = await page.evaluate(() => window.__braga.calendar.visit === null);
    if (STEPS.has(7)) {
      ok(visitGone, `${tag} step 7: no visit after the walk`);
      ok(S2.season === S0.season && S2.time === S0.time && S2.atmo === S0.atmo && S2.live === S0.live, `${tag} step 7: season ${S2.season}, __braga.time ${S2.time}, atmosphere ${S2.atmo}, live ${S2.live} as before (${S0.season}, ${S0.time}, ${S0.atmo}, ${S0.live})`);
      ok(S2.day === '2026-11-27', `${tag} step 7: the scene date is ${S2.day} again`);
      const want = S0.now + (S2.perf - S0.perf);
      ok(Math.abs(S2.now - want) <= 2000, `${tag} step 7: the clock is ${((S2.now - want) / 1000).toFixed(2)} s from its own run (max 2)`);
      ok(same(S2.store, S0.store), `${tag} step 7: storage ${JSON.stringify(S2.store)} equals before`);
      ok(S2.hash === H0, `${tag} step 7: the hash ${S2.hash} equals after a plain walk (${H0})`);
    }

    // ---- 8 a hashchange ends the visit
    if (STEPS.has(8)) {
      await openTool();
      const b8 = await goNatal();
      ok(b8, `${tag} step 8: a second visit begins`);
      await page.evaluate(() => {
        const q = new URLSearchParams(location.hash.slice(1));
        q.set('time', 'day');
        location.hash = q.toString();
      });
      await page.waitForTimeout(800);
      const h = await page.evaluate(() => ({ visit: window.__braga.calendar.visit, atmo: window.__braga.atmosphere.time, season: window.__braga.season, walk: !!window.__braga.walk?.active }));
      ok(h.visit === null && h.atmo === 'day' && h.season === S0.season, `${tag} step 8: the hashchange ends the visit (visit ${JSON.stringify(h.visit)}, time ${h.atmo}, season ${h.season})`);
      if (h.walk) await leaveWalk();
    }

    // ---- 9 one panel at a time
    if (STEPS.has(9)) {
      await openTool();
      await page.evaluate(() => { location.hash = 'place=se-braga'; });
      await page.waitForFunction(() => document.querySelector('.callout.is-open'), null, { timeout: 8000 }).catch(() => {});
      const a = { cal: !(await calOpen()), place: await page.evaluate(() => !!document.querySelector('.callout.is-open')) };
      ok(a.cal && a.place, `${tag} step 9: a place closes the panel (panel hidden ${a.cal}, place card ${a.place})`);
      await openTool();
      await page.waitForTimeout(400);
      const b = { cal: await calOpen(), place: await page.evaluate(() => !!document.querySelector('.callout.is-open')) };
      ok(b.cal && !b.place, `${tag} step 9: the panel closes the place card (panel shown ${b.cal}, place card ${b.place})`);
    }
  } catch (e) {
    ok(false, `${tag}: ${String(e).split('\n')[0]}`);
    await shot(page, `error.${vp}.${profile}`);
  }
  if (STEPS.has(10)) ok(errors.length === 0, `${tag} step 10: no page errors and no shader errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await ctx.close();
}

const browser = await launch();
try {
  for (const vp of VIEWPORTS) {
    if (STEPS.has(1)) await stepCrowd(browser, vp);
    if ([...STEPS].some((s) => s >= 2)) for (const p of PROFILES) await stepsUi(browser, vp, p);
  }
} finally {
  await browser.close();
}
console.log(fails.length ? `\n${fails.length} failed` : '\nall passed');
process.exit(fails.length ? 1 : 0);
