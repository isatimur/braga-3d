#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { lisbonDay } from '../src/festas-core.js';
import { createClimb, dailyRoute, emptySave, holdLinks, readHolds, SAVE_KEY } from '../src/rodovia-play-core.js';
import { writeDuel } from '../src/scores-core.js';
import { installPad, padHands } from './fake-pad.mjs';

const arg = (key, fallback) => {
  const i = process.argv.indexOf(`--${key}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const BASE = arg('base', 'http://127.0.0.1:5590/');
const LIVE = arg('live', '');
const OUT = arg('out', '');
const CORE = process.env.PLAYWRIGHT_CORE;
if (!CORE || !existsSync(CORE)) {
  console.log('skip: set PLAYWRIGHT_CORE to playwright-core/index.mjs');
  process.exit(77);
}
const { chromium, devices } = await import(pathToFileURL(CORE).href);
if (OUT) mkdirSync(OUT, { recursive: true });

const TODAY = lisbonDay(new Date()).ymd;
const GAMES = ['climb', 'crux-easy crux-middle crux-hard', 'workout-pull workout-push workout-legs', 'skate', 'penalty', 'claps keepups', 'castanhas', 'passas'];
const failures = [];
const report = (good, text) => {
  console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`);
  if (!good) failures.push(text);
};
const becomes = (page, test, what, ms = 8000) => page.waitForFunction(test, what, { timeout: ms }).then(() => true, () => false);

function climbedToday() {
  const holds = readHolds(JSON.parse(readFileSync(new URL('../assets/rodovia/holds.json', import.meta.url), 'utf8')));
  const links = holdLinks(holds), route = dailyRoute(holds, links, TODAY);
  const climb = createClimb(holds, links, route);
  const wait = (s) => { for (let t = 0; t < s && !climb.state.over; t += 1 / 60) climb.step(1 / 60); };
  for (const id of route.path.slice(1)) {
    wait(1.3);
    climb.move(id);
  }
  wait(1);
  return { ymd: TODAY, time: +climb.state.time.toFixed(1), trail: climb.state.trail };
}

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
async function open(who, { phone = false, pad = false, query = '', address = '', save = null, lang = 'en' } = {}) {
  const context = await browser.newContext({ ...(phone ? devices['Pixel 7'] : { viewport: { width: 1280, height: 800 } }), serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.addInitScript(() => { delete Navigator.prototype.share; });
  await page.addInitScript(installPad, pad);
  if (save) await page.addInitScript(([key, value]) => { localStorage.getItem(key) || localStorage.setItem(key, value); }, [SAVE_KEY, JSON.stringify(save)]);
  const live = LIVE ? `&scoresUrl=${encodeURIComponent(LIVE)}` : '';
  await page.goto(address || `${BASE}play?intro=0&lang=${lang}${live}${query}#walk&time=day&weather=clear&live=0`);
  await page.waitForFunction(() => window.__braga?.ready && window.__braga.walk?.active && window.__braga.gamesMenu, null, { timeout: 90000 });
  const shot = async (name) => { if (OUT) await page.screenshot({ path: `${OUT}/${name}.png` }); };
  const close = async () => {
    report(!errors.length, `${who}: no page error${errors.length ? ` (${errors[0]})` : ''}`);
    await context.close();
  };
  return { who, page, shot, close, ...padHands(page) };
}
const openGames = (page) => page.evaluate(() => { if (window.__braga.hud.openId !== 'games') window.__braga.gamesMenu.open(); });
const board = (page, id) => page.locator(`.gb[data-board~="${id}"]`);
const rowsOf = (page, id) => page.locator(`[data-part="${id}"] tbody tr`).allInnerTexts().then((rows) => rows.map((row) => row.replace(/\s+/g, ' ').trim()));
async function unfold(page, id) {
  if (!(await board(page, id).evaluate((box) => box.open))) await board(page, id).locator('summary').click();
  await page.waitForSelector(`[data-part="${id}"] .gb-medals`);
}

async function checkAlone() {
  const me = await open('phone, no server', { phone: true, lang: 'ru', save: { ...emptySave(), best: { climb: 14, skate: 3200, penalty: null } } });
  const { page, who, shot } = me;
  await openGames(page);
  const found = await page.locator('.gb').evaluateAll((all) => all.map((box) => box.dataset.board));
  report(JSON.stringify(found) === JSON.stringify(GAMES), `${who}: a table under every game (${found.length})`);
  await unfold(page, 'skate');
  report((await rowsOf(page, 'skate')).join() === '1 Ты 3 200', `${who}: an old record is in the table (${(await rowsOf(page, 'skate')).join()})`);
  await page.waitForTimeout(300);
  await shot('alone-skate');
  await page.evaluate(() => { window.__braga.hud.close('games'); window.__braga.scoreBoards.tell('penalty', 4); });
  report(await becomes(page, () => /Пенальти. Рейтинг 70 из 100/.test(document.querySelector('#hud').innerText), null), `${who}: after the game the HUD tells the rating`);
  await shot('alone-told');
  await openGames(page);
  await unfold(page, 'penalty');
  await page.locator('[data-part="penalty"] [data-do="challenge"]').click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  const link = copied.match(/https?:\S+/)?.[0] ?? '';
  report(/Голы: 4 из 5/.test(copied) && link.includes(`duel=penalty_4_${TODAY}_`), `${who}: the challenge is in the clipboard`);
  await me.close();

  const friend = await open('friend with the link', { address: link.replace(/^https?:\/\/[^/]+\//, BASE) });
  report(await becomes(friend.page, () => /challenges you|desafia-te/.test(document.querySelector('.gm-met')?.textContent ?? ''), null, 15000), `${friend.who}: the sheet opens and says who challenges`);
  await friend.page.waitForTimeout(500);
  report(await friend.page.evaluate(() => document.activeElement.matches('.gb[data-board="penalty"] summary[aria-describedby="gm-met"]')), `${friend.who}: the keyboard is on the challenged game`);
  await friend.shot('friend-met');
  const rows = await rowsOf(friend.page, 'penalty');
  report(rows.length === 1 && /^1 \S+ \S+ \d\d 4 (today|hoje)$/i.test(rows[0]), `${friend.who}: the challenger is in the table (${rows.join()})`);
  report(!new URL(friend.page.url()).searchParams.has('duel'), `${friend.who}: the challenge leaves the address`);
  await friend.close();
}

async function checkPad() {
  const { page, who, press, shot, close } = await open('pad', { pad: true, save: { ...emptySave(), best: { climb: null, skate: 1600, penalty: null } } });
  await press('up');
  await openGames(page);
  let onTable = false;
  const way = [];
  for (let i = 0; i < 25 && !onTable; i++) {
    await press('down');
    way.push(await page.evaluate(() => document.activeElement.dataset.game ?? document.activeElement.closest('.gb')?.dataset.board ?? document.activeElement.className));
    onTable = await page.evaluate(() => !!document.activeElement.closest('.gb[data-board="skate"] summary'));
  }
  await press('cross');
  const opened = await becomes(page, () => document.querySelector('.gb[data-board="skate"]')?.open && !!document.querySelector('[data-part="skate"] tbody tr'), null);
  report(onTable && opened, `${who}: the d-pad reaches the table and the cross opens it (${way.join(' > ')})`);
  await press('down');
  report(await page.evaluate(() => !!document.activeElement.closest('[data-part="skate"]')), `${who}: the next step goes into the table`);
  await page.waitForTimeout(300);
  await shot('pad-skate');
  await close();
}

async function checkBadLink() {
  const { page, who, close } = await open('broken link', { query: '&duel=skate_900_x_<b>' });
  await page.waitForTimeout(1500);
  report(await page.evaluate(() => !window.__braga.hud.openId && !location.search.includes('duel')), `${who}: nothing opens and the address is clean`);
  await close();
}

async function checkAtTheSpot() {
  const { page, who, shot, close } = await open('at the penalty spot', { phone: true });
  await openGames(page);
  await page.locator('[data-game="penalty"]').first().click();
  await page.waitForFunction(() => window.__braga.rodoviaPlay, null, { timeout: 60000 });
  await becomes(page, () => !window.__braga.hud.openId && !document.querySelector('.hud-act')?.hidden, null, 20000);
  await page.waitForTimeout(1000);
  await page.evaluate(() => window.__braga.scoreBoards.tell('penalty', 4));
  report(await becomes(page, () => {
    const toast = document.querySelector('.hud-toast');
    return !toast.hidden && /Rating 70 of 100/.test(toast.textContent);
  }, null, 3000), `${who}: the rating shows over the invitation to play`);
  await shot('spot-told');
  await close();
}

async function checkOldClimb() {
  const { page, who, close } = await open('climb link of another day', { query: '&duel=climb_12.4_20261201_0_0_12' });
  report(await becomes(page, () => /route of another day/.test(document.querySelector('.gm-met')?.textContent ?? ''), null, 15000), `${who}: the page says that the route has changed`);
  await page.waitForSelector('[data-part="climb"] .gb-medals');
  report((await rowsOf(page, 'climb')).length === 0, `${who}: the old time is not in the table`);
  await close();
}

async function checkCity() {
  const ghost = climbedToday();
  const ana = await open('Ana, desktop', { save: { ...emptySave(), best: { climb: ghost.time, skate: 2000, penalty: 3 }, ghost } });
  const rui = await open('Rui, phone', { phone: true });
  await openGames(rui.page);
  await unfold(rui.page, 'skate');
  report(await becomes(rui.page, () => /Live/.test(document.querySelector('[data-part="skate"] .gb-live')?.textContent ?? ''), null), `${rui.who}: the city table is open without joining`);
  const before = (await rowsOf(rui.page, 'skate')).length;

  await openGames(ana.page);
  await unfold(ana.page, 'skate');
  await ana.page.locator('[data-part="skate"] [data-do="join"]').click();
  report(await becomes(ana.page, () => !!document.querySelector('[data-part="skate"] .is-you'), null), `${ana.who}: one tap joins, and the old record is in the city table`);
  report(await becomes(rui.page, (n) => document.querySelectorAll('[data-part="skate"] tbody tr').length === n + 1, before, 3000), `${rui.who}: Ana appears at once, with no reload`);
  await unfold(ana.page, 'climb');
  const climbed = await becomes(ana.page, () => !!document.querySelector('[data-part="climb"] .is-you'), null);
  report(climbed, `${ana.who}: the server accepts the climb of today (${(await rowsOf(ana.page, 'climb')).join('; ')})`);
  await ana.page.waitForTimeout(400);
  await ana.shot('city-desktop');

  await rui.page.locator('[data-part="skate"] [data-do="join"]').click();
  await rui.page.waitForTimeout(500);
  await rui.page.evaluate(() => window.__braga.scoreBoards.tell('skate', 2500));
  report(await becomes(rui.page, () => document.querySelector('[data-part="skate"] .is-you .gb-place')?.textContent === '1', null), `${rui.who}: a better line takes first place`);
  report(await becomes(ana.page, () => document.querySelector('[data-part="skate"] .is-you .gb-place')?.textContent === '2', null, 3000), `${ana.who}: Ana drops to second place at once`);
  report(await becomes(ana.page, () => /went ahead of you/.test(document.querySelector('#hud').innerText + document.body.innerText), null, 3000), `${ana.who}: the HUD says who went ahead`);
  await rui.page.waitForTimeout(500);
  await rui.shot('city-phone');
  await ana.shot('city-passed');

  await rui.page.waitForTimeout(2600);
  await rui.page.evaluate(() => window.__braga.scoreBoards.tell('penalty', 5));
  await unfold(rui.page, 'penalty');
  report(await becomes(rui.page, () => !!document.querySelector('[data-part="penalty"] .is-you'), null), `${rui.who}: a second game goes into the city table`);

  for (const { page, who } of [ana, rui]) {
    await page.locator('[data-part="skate"] [data-do="leave"]').click();
    report(await becomes(page, () => !localStorage.getItem('braga-scores-key') && !document.querySelector('.gb-live ~ table .is-you'), null), `${who}: one tap removes the player`);
  }
  report(await becomes(rui.page, (n) => document.querySelector('[data-part="skate"] .gb-live') && document.querySelectorAll('[data-part="skate"] tbody tr').length === n, before, 12000), `${rui.who}: the city table is as it was before`);
  await ana.close();
  await rui.close();
}

async function checkTwoTabs() {
  const first = await open('two tabs', { save: { ...emptySave(), best: { climb: null, skate: 2000, penalty: null } } });
  const { page, who, close } = first;
  const second = await page.context().newPage();
  await second.goto(page.url());
  await second.waitForFunction(() => window.__braga?.ready && window.__braga.gamesMenu, null, { timeout: 90000 });
  for (const tab of [page, second]) {
    await openGames(tab);
    await unfold(tab, 'skate');
    await becomes(tab, () => !!document.querySelector('[data-part="skate"] .gb-live'), null);
  }
  const before = (await rowsOf(page, 'skate')).length;
  const press = (tab, name) => tab.locator(`[data-part="skate"] [data-do="${name}"]`).click();
  const shows = (tab, name) => becomes(tab, (what) => !!document.querySelector(`[data-part="skate"] [data-do="${what}"]`), name);
  const counts = (tab, n) => becomes(tab, (want) => document.querySelectorAll('[data-part="skate"] tbody tr').length === want, n);
  await press(page, 'join');
  report(await shows(second, 'leave') && await counts(second, before + 1), `${who}: joining in one tab shows in the other`);
  await press(second, 'leave');
  report(await shows(page, 'join') && await counts(page, before), `${who}: leaving in the second tab removes the player`);
  await press(page, 'join');
  report(await shows(second, 'leave') && await counts(second, before + 1), `${who}: joining again gives one row, not two`);
  await page.waitForTimeout(1000);
  await press(page, 'leave');
  report(await shows(second, 'join') && await counts(second, before) && await counts(page, before), `${who}: nothing stays behind`);
  await close();
}

const tasks = LIVE ? [checkCity, checkTwoTabs] : [checkAlone, checkPad, checkBadLink, checkOldClimb, checkAtTheSpot];
for (const task of tasks) {
  try {
    await task();
  } catch (e) {
    report(false, `${task.name}: ${String(e).split('\n')[0]}`);
  }
}
await browser.close();
console.log(failures.length ? `${failures.length} failed` : 'all passed');
process.exit(failures.length ? 1 : 0);
