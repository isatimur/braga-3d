#!/usr/bin/env node
import { existsSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const option = (name, fallback) => {
  const at = process.argv.indexOf(name);
  return at > 0 ? process.argv[at + 1] : fallback;
};
const BASE = option('--base', 'http://127.0.0.1:5571/');
const OUT = option('--out', 'output/check-voices');
const ONLY = option('--only', 'desktop,phone,missions').split(',');
const CORE = process.env.PLAYWRIGHT_CORE;
if (!CORE || !existsSync(CORE)) {
  console.log('skip: set PLAYWRIGHT_CORE to playwright-core/index.mjs');
  process.exit(77);
}
mkdirSync(OUT, { recursive: true });
const { chromium } = await import(pathToFileURL(CORE).href);
const failures = [];
const report = (good, text) => {
  console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`);
  if (!good) failures.push(text);
};
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });

async function open(path, viewport, extra = {}, wake = true) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block', ...extra });
  const page = await context.newPage();
  if (!wake) await page.addInitScript(() => Object.defineProperty(navigator, 'userActivation', { value: { hasBeenActive: false } }));
  const errors = [], asked = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('request', (r) => { if (/assets\/voices\//.test(r.url())) asked.push(r.url().match(/voices\/([\w-]+)/)[1]); });
  await page.goto(`${BASE}${path}`);
  await page.waitForFunction(() => window.__braga?.ready && window.__braga.walk?.active && window.__braga.voices, null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  if (wake && extra.hasTouch) await page.locator('.walk-stick').tap();
  else if (wake) await page.keyboard.press('KeyA');
  await page.evaluate(() => {
    window.__heard = [];
    const { voices } = window.__braga;
    setInterval(() => {
      const { plays, speaker, lines } = voices.state;
      const now = plays ? `${speaker}|${lines.join('|')}` : '';
      if (now && window.__heard.at(-1) !== now) window.__heard.push(now);
    }, 30);
  });
  return { page, errors, asked, close: () => context.close() };
}
const becomes = (page, test, what, ms = 12000) => page.waitForFunction(test, what, { timeout: ms }).then(() => true, () => false);
const says = (page, speaker, line = '') => becomes(page, ([who, words]) => window.__heard.some((one) => one.startsWith(`${who}|`) && one.includes(words)), [speaker, line]);
const forget = (page) => page.evaluate(() => { window.__heard.length = 0; });
const quiet = (page) => becomes(page, () => !window.__braga.voices.state.plays);
const silentAtOnce = (page) => becomes(page, () => !window.__braga.voices.state.plays && !window.__braga.voices.state.speaker, null, 400);
const speaksNow = (page) => becomes(page, () => window.__braga.voices.state.plays);
const beside = (page, { x, z }, metres = 2.2) => page.evaluate(([px, pz, m]) => {
  const { walk } = window.__braga;
  for (let turn = 0; turn < 8; turn++) {
    const angle = (turn * Math.PI) / 4;
    if (walk.teleport(px + (Math.sin(angle) * m) / 4, pz + (Math.cos(angle) * m) / 4)) return true;
  }
  return false;
}, [x, z, metres]);

async function neighbours(name, viewport, extra) {
  const { page, errors, asked, close } = await open('?intro=0&lang=en&time=day&live=0#walk', viewport, extra);
  await beside(page, await page.evaluate(() => {
    const { x, z } = window.__braga.project(41.551353, -8.425474);
    return { x, z };
  }), 12);
  report(await becomes(page, () => window.__braga.locals?.state.people.find((p) => p.id === 'avo').placed), `${name}: the neighbours are on the street`);
  report(await says(page, 'local-avo', 'Vem devagar'), `${name}: Avô Albino calls the visitor aloud`);
  for (const id of ['avo', 'castanhas', 'estudante', 'vizinha', 'bola', 'musica']) {
    await beside(page, await page.evaluate((who) => window.__braga.locals.state.people.find((p) => p.id === who), id));
    await becomes(page, (who) => window.__braga.locals.state.near === who, id);
    await forget(page);
    await page.evaluate((who) => window.__braga.locals.talkTo(who), id);
    report(await says(page, `local-${id}`), `${name}: ${id} speaks when the talk opens`);
    if (id === 'avo') {
      await page.locator('.lc-btn.is-main').first().click();
      report(await says(page, 'local-avo', 'Toma lá um ditado:|'), `${name}: a proverb follows the thanks`);
      await page.screenshot({ path: `${OUT}/${name}-talk.png` });
    }
    if (id === 'castanhas') {
      await page.locator('.lc-btn.is-main').first().click();
      await page.locator('.lc-nut').first().click();
      report(await says(page, 'local-castanhas', 'Ainda há 5'), `${name}: Fausto counts the chestnuts aloud`);
    }
    if (id === 'estudante') {
      await page.locator('.lc-btn.is-main').first().click();
      report(await says(page, 'local-estudante', '?'), `${name}: Duarte asks his question aloud`);
    }
    if (id === 'vizinha') {
      await page.locator('.lc-btn.is-main').first().click();
      await page.locator('.lc-stage .lc-btn').first().click();
      report(await says(page, 'local-vizinha', 'Segue a coluna de luz'), `${name}: Dona Lurdes tells the way aloud`);
    }
  }
  await page.evaluate(() => { window.__braga.locals.talkTo('musica'); });
  await page.keyboard.press('Escape');
  await page.evaluate(() => { window.__braga.locals.talkTo('musica'); });
  const spoke = await speaksNow(page);
  await page.keyboard.press('Escape');
  report(spoke && await silentAtOnce(page), `${name}: closing the talk ends the voice`);
  report(asked.length > 0 && !errors.length, `${name}: no page error${errors.length ? ` (${errors[0]})` : ''}`);
  return { page, close, asked };
}

async function switches({ page, close, asked }) {
  await page.locator('.hud-menu-btn, [aria-haspopup="menu"]').first().click();
  const item = page.getByRole('menuitemcheckbox', { name: 'Character voices' });
  report(await item.getAttribute('aria-checked') === 'true', 'the menu has the switch, and it is on');
  await page.screenshot({ path: `${OUT}/menu.png` });
  await item.click();
  const before = asked.length;
  await page.evaluate(() => window.__braga.locals.talkTo('musica'));
  await page.waitForTimeout(1200);
  const talks = await page.evaluate(() => window.__braga.locals.state.talking === 'musica');
  report(talks && asked.length === before && await quiet(page), 'off: a talk is silent and loads nothing');
  await page.keyboard.press('Escape');
  await close();
}

async function firstTap() {
  const { page, close } = await open('?intro=0&lang=en&time=day&live=0#walk', { width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, false);
  const sound = () => page.evaluate(() => window.__braga.walk.audio.context?.state ?? 'none');
  report(await sound() === 'none', 'first tap: no sound before it');
  await beside(page, await page.evaluate(() => {
    const { x, z } = window.__braga.project(41.551353, -8.425474);
    return { x, z };
  }));
  await becomes(page, () => window.__braga.locals?.state.near === 'avo');
  await page.locator('.hud-act').first().tap();
  report(await says(page, 'local-avo'), 'first tap: a tap on Talk alone is enough to hear Avô Albino');
  await close();
}

async function errand(page) {
  const at = (id) => page.evaluate((who) => window.__braga.missions.state.people.find((p) => p.id === who), id);
  const choose = (what) => page.locator(`.sm-btn[data-learn="${what}"]`).click();
  await beside(page, await at('musico'));
  await becomes(page, () => window.__braga.missions.state.near === 'musico');
  await page.evaluate(() => window.__braga.missions.talk('musico'));
  const spoke = await speaksNow(page);
  await page.locator('.sm-btn.sm-primary').click();
  report(spoke && await silentAtOnce(page), 'errand: Tiago stops when the visitor accepts');
  await forget(page);
  await beside(page, await at('pasteleira'));
  report(await says(page, 'mission-pasteleira', 'O que vai ser?'), 'errand: Dona Rosa greets at the counter');
  await choose('choice-impolite');
  report(await says(page, 'mission-pasteleira', 'Aqui pede-se por favor'), 'errand: she answers a rude order');
  await choose('try-again');
  await choose('choice-right');
  report(await says(page, 'mission-pasteleira', 'Aqui tem o seu galão'), 'errand: she serves a polite one');
  await choose('thanks-m');
  report(await says(page, 'mission-pasteleira', 'Até à próxima'), 'errand: she says goodbye');
  await choose('close');
  await beside(page, await at('musico'), 4.8);
  report(await says(page, 'mission-musico', 'fico a dever-te uma'), 'errand: Tiago thanks from the edge of his reach');
}

async function missions() {
  const { page, errors, close } = await open('play?intro=0&lang=en&time=day&live=0&net=slow#walk', { width: 1280, height: 800 });
  await becomes(page, () => window.__braga.missions?.state);
  for (const { id, x, z } of await page.evaluate(() => window.__braga.missions.state.people)) {
    await beside(page, { x, z });
    await becomes(page, (who) => window.__braga.missions.state.near === who, id);
    await forget(page);
    await page.evaluate((who) => window.__braga.missions.talk(who), id);
    report(await says(page, `mission-${id}`), `missions: ${id} speaks, on a slow line too`);
    if (id === 'pasteleira') {
      const levels = await page.evaluate(() => new Promise((done) => setTimeout(() => done(window.__braga.walk.audio.out.gain.value), 500)));
      report(levels < 0.4, `the street is lower while a person speaks (${levels.toFixed(2)})`);
      await page.screenshot({ path: `${OUT}/mission.png` });
    }
  }
  await page.keyboard.press('Escape');
  await errand(page);
  await page.keyboard.press('Escape');
  report(await silentAtOnce(page), 'missions: closing the talk ends the voice');
  report(await becomes(page, () => window.__braga.walk.audio.out.gain.value > 0.7), 'the street comes back after the voice');
  report(!errors.length, `missions: no page error${errors.length ? ` (${errors[0]})` : ''}`);
  await close();
}

try {
  if (ONLY.includes('desktop')) await switches(await neighbours('desktop', { width: 1280, height: 800 }));
  if (ONLY.includes('phone')) await (await neighbours('phone', { width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 })).close();
  if (ONLY.includes('phone')) await firstTap();
  if (ONLY.includes('missions')) await missions();
} finally {
  await browser.close();
}
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
