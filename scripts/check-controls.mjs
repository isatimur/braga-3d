#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { installPad, padHands } from './fake-pad.mjs';

const arg = (key, fallback) => {
  const i = process.argv.indexOf(`--${key}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const BASE = arg('base', 'http://127.0.0.1:5571/');
const OUT = arg('out', '');
const CORE = process.env.PLAYWRIGHT_CORE;
if (!CORE || !existsSync(CORE)) {
  console.log('skip: set PLAYWRIGHT_CORE to playwright-core/index.mjs');
  process.exit(77);
}
const { chromium, devices } = await import(pathToFileURL(CORE).href);
if (OUT) mkdirSync(OUT, { recursive: true });

const DOC = JSON.parse(readFileSync(new URL('../data/rodovia.json', import.meta.url), 'utf8'));
const GAMES = ['climb', 'crux-easy', 'workout-pull', 'skate', 'penalty'];
const LINES = { 'crux-easy': 'crux', 'workout-pull': 'workout' };
const MARKS = { act: '□', jump: '✕', off: '○' };
const HASH = 'time=day&weather=clear&live=0';
const failures = [];
const report = (good, text) => {
  console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`);
  if (!good) failures.push(text);
};
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });

async function open(path, { phone = false, pad = false, size = null } = {}) {
  const context = await browser.newContext({ ...(phone ? devices['Pixel 7'] : { viewport: { width: 1280, height: 800 } }), ...(size ? { viewport: size, screen: size } : {}), serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.addInitScript(installPad, pad);
  await page.goto(BASE + path);
  const shot = async (name) => { if (OUT) await page.screenshot({ path: `${OUT}/${name}.png` }); };
  const close = async (who) => {
    report(!errors.length, `${who}: no page error${errors.length ? ` (${errors[0]})` : ''}`);
    await context.close();
  };
  return { page, shot, close, ...padHands(page) };
}
async function ready(page, walk) {
  await page.waitForFunction((w) => window.__braga?.ready && (!w || window.__braga.walk?.active), walk, { timeout: 60000 });
  if (!walk) return;
  await page.evaluate(() => {
    const { walk: walker, project } = window.__braga;
    const park = project(41.55375, -8.40262);
    const spot = walker.freeNear(park.x - 53, park.z + 51, 8);
    walker.teleport(spot.x, spot.z);
  });
  await page.waitForFunction(() => window.__braga.rodoviaPlay, null, { timeout: 40000 });
}
const becomes = (page, test, what, ms = 6000) => page.waitForFunction(test, what, { timeout: ms }).then(() => true, () => false);

async function checkMap() {
  const who = 'map, pad';
  const { page, shot, close, sticks, button, frames, press } = await open(`?intro=0&lang=en#${HASH}`, { pad: true });
  await ready(page, false);
  report(await becomes(page, () => /Left stick — fly/.test(document.querySelector('.hint').textContent) && /✕ — walk/.test(document.querySelector('.hint-fly').textContent), null), `${who}: the hints name the pad buttons`);
  const view = () => page.evaluate(() => {
    const { camera, rig } = window.__braga;
    const { x, y, z } = camera.position, t = rig.controls.target;
    return { x, y, z, yaw: Math.atan2(x - t.x, z - t.z) };
  });
  await page.waitForTimeout(1500);
  const start = await view();
  await sticks([0, -1, 0, 0]);
  await page.waitForTimeout(700);
  await sticks([0, 0, 0, 0]);
  await page.waitForTimeout(600);
  const flown = await view();
  report(Math.hypot(flown.x - start.x, flown.z - start.z) > 20, `${who}: the left stick flies (${Math.hypot(flown.x - start.x, flown.z - start.z).toFixed(0)} units)`);
  await sticks([0, 0, 1, 0]);
  await page.waitForTimeout(500);
  await sticks([0, 0, 0, 0]);
  await frames(3);
  const turned = await view();
  report(Math.abs(turned.yaw - flown.yaw) > 0.3, `${who}: the right stick turns (${(turned.yaw - flown.yaw).toFixed(2)} rad)`);
  await button('r2', true);
  await page.waitForTimeout(600);
  await button('r2', false);
  await page.waitForTimeout(500);
  const risen = await view();
  report(risen.y > turned.y + 5, `${who}: R2 rises (${(risen.y - turned.y).toFixed(0)} units)`);
  const placeOpen = () => ['#detail', '#callout'].some((id) => document.querySelector(id).getClientRects().length > 0);
  await press('square');
  report(await becomes(page, placeOpen, null), `${who}: the square opens the nearest place`);
  await page.waitForTimeout(1200);
  await press('cross');
  report(await page.evaluate(() => document.activeElement.id) === 'callout-more', `${who}: the cross chooses the main button of the card`);
  await shot('map-place');
  await press('cross');
  report(await becomes(page, () => document.querySelector('#detail').getClientRects().length > 0, null), `${who}: the second press opens the details`);
  await page.waitForTimeout(600);
  await shot('map-details');
  const reading = () => page.evaluate(() => Math.max(...[...document.querySelectorAll('#detail, #detail *')].map((el) => el.scrollTop)));
  const eye = await view(), top = await reading();
  await sticks([0, 0, 0, 1]);
  await page.waitForTimeout(500);
  await sticks([0, 0, 0, 0]);
  await frames(3);
  report(await reading() > top + 50 && Math.abs((await view()).y - eye.y) < 1, `${who}: the right stick scrolls the details and leaves the camera alone (${await reading()} px)`);
  for (let i = 0; i < 3 && await page.evaluate(placeOpen); i++) {
    await press('circle');
    await page.waitForTimeout(500);
  }
  report(!(await page.evaluate(placeOpen)), `${who}: the circle closes it`);
  await press('options');
  report(await becomes(page, () => document.querySelector('#tools-sheet').classList.contains('is-open'), null), `${who}: Options opens the tools`);
  await press('down');
  report(await page.evaluate(() => document.querySelector('#tools-sheet').contains(document.activeElement)), `${who}: the pad moves inside the tools`);
  await shot('map-tools');
  await press('circle');
  report(await becomes(page, () => !document.querySelector('#tools-sheet').classList.contains('is-open'), null), `${who}: the circle closes the tools`);
  if (await becomes(page, () => !!document.querySelector('#games-toggle'), null, 20000)) {
    await press('triangle');
    report(await becomes(page, () => window.__braga.hud.openId === 'games', null), `${who}: the triangle opens the games`);
    await page.waitForTimeout(400);
    await shot('map-games');
    await press('circle');
    report(await becomes(page, () => !window.__braga.hud.openId, null), `${who}: the circle closes the games`);
  } else report(false, `${who}: the games button is on the map`);
  await press('cross');
  report(await becomes(page, () => !!window.__braga.walk?.active, null, 30000), `${who}: the cross goes down to the street`);
  await page.waitForTimeout(1500);
  await press('options');
  await page.evaluate(() => document.querySelector('.hud-menu-item[data-menu-id="map"]').focus());
  await button('cross', true);
  await page.waitForTimeout(1200);
  const mapAgain = await page.evaluate(() => !window.__braga.walk.active);
  await button('cross', false);
  await page.waitForTimeout(1200);
  report(mapAgain && await page.evaluate(() => !window.__braga.walk.active), `${who}: the menu of the walk leads back to the map, and the map stays`);
  await close(who);
}

async function checkMapPanels() {
  const who = 'map panels, pad';
  const { page, shot, close, button, press } = await open(`?intro=0&lang=en#${HASH}`, { pad: true });
  await ready(page, false);
  await page.waitForTimeout(1500);
  const menu = async (selector) => {
    await press('options');
    await page.waitForTimeout(300);
    await page.evaluate((s) => document.querySelector(s).focus(), selector);
    await press('cross');
    await page.waitForTimeout(500);
  };
  const height = () => page.evaluate(() => window.__braga.camera.position.y);
  const high = await height();
  await button('l2', true);
  await page.waitForTimeout(600);
  await button('l2', false);
  await page.waitForTimeout(500);
  report(await height() < high - 5, `${who}: L2 sinks (${(await height() - high).toFixed(0)} units)`);
  await menu('#atmo-open');
  const focus = () => page.evaluate(() => document.activeElement.dataset.atmo ?? document.activeElement.id);
  const first = await focus();
  await press('right');
  const second = await focus();
  report(!!second && first !== second && await page.locator('#atmo').isVisible(), `${who}: the pad moves inside the weather panel (${first} -> ${second})`);
  await shot('map-atmo');
  await press('cross');
  report(await page.evaluate(() => !window.__braga.walk?.active && document.activeElement.getAttribute('aria-pressed') === 'true'), `${who}: the cross chooses there and does not start the walk`);
  await press('circle');
  report(await becomes(page, () => document.querySelector('#atmo').hidden, null), `${who}: the circle closes the weather panel`);
  await press('square');
  await becomes(page, () => document.querySelector('#callout').getClientRects().length > 0, null);
  await page.waitForTimeout(500);
  const place = () => page.locator('#callout-title').textContent();
  const here = await place();
  await press('r1');
  await page.waitForTimeout(900);
  const next = await place();
  await press('l1');
  await page.waitForTimeout(900);
  report(next !== here && await place() === here, `${who}: R1 and L1 step through places (${here} -> ${next} -> back)`);
  await close(who);
}

async function checkStory() {
  const who = 'story, pad';
  const { page, close, press } = await open(`?intro=0&lang=en#story&${HASH}`, { pad: true });
  if (!await becomes(page, () => document.body.classList.contains('is-story'), null, 40000)) {
    report(false, `${who}: the story opens`);
    return close(who);
  }
  await page.waitForTimeout(1500);
  const chapter = () => page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('#story, #story *')].map((el) => el.scrollTop)));
  const start = await chapter();
  await press('down');
  await page.waitForTimeout(1500);
  report(await chapter() > start, `${who}: the pad turns the page (${start} -> ${await chapter()} px)`);
  await press('circle');
  report(await becomes(page, () => !document.body.classList.contains('is-story'), null), `${who}: the circle leaves the story`);
  await close(who);
}

async function checkPhoneMap() {
  const who = 'phone map, pad';
  const { page, shot, close, sticks, frames, press } = await open(`?intro=0&lang=en#${HASH}`, { phone: true, pad: true });
  await ready(page, false);
  report(await becomes(page, () => !document.querySelector('#toast').hidden && /△ — games/.test(document.querySelector('#toast').textContent), null), `${who}: a toast names the pad buttons`);
  await shot('phone-map');
  await press('cross');
  await page.waitForFunction(() => window.__braga.walk?.active, null, { timeout: 30000 });
  report(await page.evaluate(() => document.querySelector('#toast').hidden), `${who}: the greeting of the map does not follow to the street`);
  await press('up');
  const stick = () => page.locator('.walk-stick').isVisible();
  const withPad = await stick();
  await press('options');
  await frames(3);
  report(await page.locator('.hud-pad-hint').isVisible() && /✕ select · ○ back/.test(await page.locator('.hud-pad-hint').textContent()), `${who}: an open menu names its buttons`);
  const at = () => page.evaluate(() => [window.__braga.walk.position.x, window.__braga.walk.position.z]);
  const from = await at();
  await sticks([1, 0, 0, 0]);
  await page.waitForTimeout(700);
  await sticks([0, 0, 0, 0]);
  const to = await at();
  report(Math.hypot(to[0] - from[0], to[1] - from[1]) < 0.02, `${who}: the walker stands still while the menu is open`);
  await shot('phone-menu');
  await press('circle');
  await page.touchscreen.tap(200, 420);
  report(!withPad && await stick(), `${who}: the touch stick hides for the pad and a touch brings it back`);
  await page.evaluate(() => window.__braga.walk.stop());
  await page.waitForTimeout(2000);
  await press('square');
  await page.waitForTimeout(1500);
  await press('cross');
  await shot('phone-map-place');
  report(await page.evaluate(() => !!document.activeElement.closest('#callout, #detail')), `${who}: the pad reaches the card of a place`);
  await close(who);
}

async function checkRideBesidePerson(input) {
  const who = `scooter beside a person, ${input}`;
  const { page, shot, close, press } = await open(`play?intro=0&lang=en#walk&${HASH}`, { phone: input === 'touch', pad: input === 'pad' });
  await page.waitForFunction(() => window.__braga?.missions?.state.scooters.length, null, { timeout: 30000 });
  if (input === 'pad') await press('up');
  const both = () => {
    const { action, more } = window.__braga.hud.state;
    return action === 'mission-talk' && more.includes('mission-ride');
  };
  const stops = await page.evaluate(() => window.__braga.missions.state.scooters.length);
  let met = false;
  for (let i = 0; i < stops && !met; i++) {
    await page.evaluate((n) => {
      const { walk, missions } = window.__braga;
      const { x, z } = missions.state.scooters[n];
      walk.teleport(x, z);
    }, i);
    met = await becomes(page, both, null, 2500);
  }
  report(met, `${who}: "talk" and "get on" are offered together`);
  if (!met) return close(who);
  const ride = page.locator(input === 'touch' ? '.hud-act-more [data-id="mission-ride"]' : '.hud-key-more [data-id="mission-ride"]');
  report(await ride.isVisible() && await ride.evaluate((b) => {
    const box = b.getBoundingClientRect();
    return box.width >= 44 && box.height >= 40 && box.left >= 0 && box.right <= innerWidth && b.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
  }), `${who}: the ride has its own free button`);
  await shot(`ride-${input}`);
  if (input === 'pad') await press('down');
  else if (input === 'touch') await ride.tap();
  else await ride.click();
  report(await becomes(page, () => !!window.__braga.walk.riding, null), `${who}: it starts the ride`);
  report(await becomes(page, () => !window.__braga.hud.state.more.length && window.__braga.hud.state.action === 'mission-off', null), `${who}: on the scooter only "get off" is left`);
  await close(who);
}

async function checkSmallPhone(size) {
  const who = `three actions on ${size.width}x${size.height}`;
  const { page, shot, close } = await open(`play?intro=0&lang=en#walk&${HASH}`, { phone: true, size });
  await page.waitForFunction(() => window.__braga?.missions && window.__braga.walk?.active, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const outside = (hand) => page.evaluate(async (side) => {
    const { hud } = window.__braga;
    document.querySelector('#hud').dataset.hand = side;
    hud.objective.set({ id: 'probe', kind: 'mission', text: 'Take the pastry to the arch before the clock runs out' });
    const offer = () => {
      for (const [id, label, priority, kbd] of [['mission-talk', 'Talk', 40, 'E'], ['pet-stroke', 'Pet', 35, 'G'], ['mission-ride', 'Ride', 20, 'F']]) hud.action.set({ id, label, kbd, priority, onPress() {} });
    };
    offer();
    setInterval(offer, 16);
    const buttons = ['.hud-act', '[data-id="pet-stroke"].hud-act-small', '[data-id="mission-ride"].hud-act-small', '.walk-stick'];
    const wrong = buttons.filter((selector) => {
      const box = document.querySelector(selector)?.getBoundingClientRect();
      return !box || box.width < 44 || box.top < 0 || box.left < 0 || box.bottom > innerHeight || box.right > innerWidth;
    });
    const boxes = [...buttons, '.walk-exit'].map((selector) => document.querySelector(selector)?.getBoundingClientRect()).filter((box) => box?.width);
    const crossed = boxes.some((a, i) => boxes.some((b, j) => j > i && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom));
    return { wrong, crossed };
  }, hand);
  for (const hand of ['right', 'left']) {
    const { wrong, crossed } = await outside(hand);
    await shot(`small-${size.width}-${hand}`);
    report(!wrong.length && !crossed, `${who}, ${hand} hand: every button is on the screen and apart${wrong.length ? ` (${wrong.join(', ')})` : ''}`);
  }
  await close(who);
}

async function checkFocusReturns() {
  const who = 'focus, keys';
  const { page, close } = await open(`play?intro=0&lang=en#walk&${HASH}`);
  await page.waitForFunction(() => window.__braga?.missions && window.__braga.walk?.active, null, { timeout: 60000 });
  const back = await page.evaluate(() => {
    const { hud } = window.__braga, card = document.createElement('button');
    card.textContent = 'card';
    hud.action.set({ id: 'probe-main', label: 'Main', kbd: 'Z', priority: 45, onPress() {} });
    hud.action.set({ id: 'probe-card', label: 'Card', kbd: 'U', priority: 44, onPress: () => hud.open('probe', card, { title: 'Card', focus: true }) });
    const chip = document.querySelector('.hud-key-more [data-id="probe-card"]');
    chip.focus();
    chip.click();
    const inside = document.activeElement !== chip;
    hud.close('probe');
    return inside && document.activeElement === chip ? '' : `${inside}, ${document.activeElement.outerHTML.slice(0, 120)}`;
  });
  report(back === '', `${who}: closing a sheet returns to the button that opened it${back && ` (${back})`}`);
  await close(who);
}

const helpOf =(id, input) => {
  const lines = DOC.games[LINES[id] ?? id];
  const line = { pad: lines.helpPad, keys: lines.helpKeys, touch: lines.help }[input];
  return line.en.replace(/\{(\w+)\}/g, (_, key) => MARKS[key]);
};
const offOf = (id, input) => ({ pad: '○ · ', keys: 'Q · ', touch: '' })[input] + (DOC.games[LINES[id] ?? id].off ?? DOC.ui.stop).en;

async function checkGames(input) {
  const who = `games, ${input}`;
  const { page, shot, close, press } = await open(`?intro=0&lang=en#walk&${HASH}`, { phone: input === 'touch', pad: input === 'pad' });
  await ready(page, true);
  for (const id of GAMES) {
    await page.evaluate((game) => window.__braga.rodoviaPlay.visit(game), id);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const started = await page.evaluate((game) => window.__braga.rodoviaPlay.start(game), id);
    if (input === 'pad') await press('up');
    await page.waitForTimeout(700);
    const seen = await page.evaluate(() => {
      const off = document.querySelector('.rp-off'), toast = document.querySelector('.hud-toast'), box = off?.getBoundingClientRect();
      return {
        off: off && !off.hidden ? off.textContent : null, help: document.querySelector('.hud-objective-text')?.textContent, toast: toast.hidden ? null : toast.textContent,
        inside: !!box && box.left >= 0 && box.right <= innerWidth && box.height >= 44,
        free: !!box && document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) === off,
      };
    });
    report(started && seen.off === offOf(id, input) && seen.inside && seen.free, `${who}: "${id}" shows "${seen.off}"`);
    report(seen.help === helpOf(id, input), `${who}: "${id}" explains itself for this device: "${seen.help}"`);
    report(!/Look for the lights/.test(seen.toast ?? ''), `${who}: "${id}" is not covered by the park greeting`);
    await shot(`${input}-${id}`);
    if (id === 'climb' && input !== 'touch') {
      const from = await page.evaluate(() => window.__braga.rodoviaPlay.game.state.at);
      if (input === 'pad') await press('cross');
      else await page.keyboard.press('Space');
      report(await becomes(page, (was) => window.__braga.rodoviaPlay.game?.state.at !== was && !window.__braga.rodoviaPlay.game?.state.over, from), `${who}: the jump button grabs the hold above`);
    }
    if (input === 'pad') await press('circle');
    else if (input === 'keys') await page.keyboard.press('KeyQ');
    else await page.locator('.rp-off').tap();
    const out = await becomes(page, () => !window.__braga.rodoviaPlay.game && !window.__braga.walk.seated, null, 8000);
    report(out && !(await page.locator('.rp-off').count()), `${who}: "${id}" ends when the player wants`);
    if (!out) await page.evaluate(() => window.__braga.walk.standUp());
  }
  if (input === 'pad') {
    await page.evaluate(() => { window.__braga.rodoviaPlay.visit('penalty'); return window.__braga.rodoviaPlay.start('penalty'); });
    await press('up');
    await page.mouse.click(640, 300);
    await page.waitForTimeout(100);
    report(await page.locator('.rp-off').textContent() === offOf('penalty', 'keys'), `${who}: a click brings the keys back to the HUD`);
    await press('up');
    report(await page.locator('.rp-off').textContent() === offOf('penalty', 'pad'), `${who}: the next pad button brings the pad back`);
  }
  await close(who);
}

async function checkSkateKeeps() {
  const who = 'skate, keys';
  const { page, close } = await open(`?intro=0&lang=en#walk&${HASH}`);
  await ready(page, true);
  const { climbed, late } = await page.evaluate(async () => {
    const { walk, project, scene } = window.__braga;
    const height = () => scene.getObjectByName('walk-contact-blob').parent.position.y;
    const before = height(), hill = project(41.55473, -8.37720);
    const spot = walk.freeNear(hill.x, hill.z, 30);
    walk.teleport(spot.x, spot.z);
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const first = height();
    await new Promise((done) => setTimeout(done, 700));
    return { climbed: (height() - before) * 4, late: Math.abs(height() - first) * 4 };
  });
  report(climbed > 50 && late < 0.3, `${who}: the hero stands on the ground at once after a jump ${climbed.toFixed(0)} m up (${late.toFixed(2)} m late)`);
  await page.evaluate(() => { window.__braga.rodoviaPlay.visit('skate'); return window.__braga.rodoviaPlay.start('skate'); });
  await page.evaluate(() => { window.__braga.rodoviaPlay.game.state.best = 700; });
  await page.keyboard.press('KeyQ');
  report(await becomes(page, () => window.__braga.rodoviaPlay.save.best.skate === 700 && !window.__braga.rodoviaPlay.game, null, 12000), `${who}: leaving early keeps the line of 700 points`);
  await close(who);
}

async function checkCafe() {
  const who = 'café, pad';
  const { page, shot, close, sticks, press } = await open('maria-luisa/?lang=en&from=walk', { pad: true });
  await page.waitForSelector('#scene canvas', { timeout: 60000 });
  const hint = () => page.locator('#pad-hint').textContent();
  await press('up');
  report(/✕ go in/.test(await hint()) && await page.locator('#pad-hint').isVisible(), `${who}: the door shows the buttons`);
  await press('cross');
  report(await page.locator('#views').isVisible() && /right stick/.test(await hint()), `${who}: the cross goes in`);
  await page.waitForTimeout(2600);
  await sticks([1, 0, 0, 0]);
  await page.waitForTimeout(120);
  await sticks([0, 0, 0, 0]);
  report(await page.evaluate(() => location.hash) === '#window', `${who}: the stick changes the seat`);
  await page.waitForTimeout(2600);
  const picture = () => page.locator('#scene canvas').screenshot().then((b) => b.toString('base64'));
  const before = await picture();
  await sticks([0, 0, 1, 0]);
  await page.waitForTimeout(500);
  await sticks([0, 0, 0, 0]);
  await page.waitForTimeout(100);
  report(await picture() !== before, `${who}: the right stick looks around`);
  await shot('cafe');
  await press('circle');
  report(await page.evaluate(() => location.hash) === '#street', `${who}: the circle goes back to the door`);
  await page.waitForTimeout(3500);
  const left = page.waitForURL((url) => !url.pathname.includes('maria-luisa'), { timeout: 20000, waitUntil: 'commit' });
  await press('circle').catch(() => {});
  report(await left.then(() => true, () => false), `${who}: the circle at the door returns to the city`);
  await close(who);
}

const tasks = {
  map: checkMap, mapPanels: checkMapPanels, story: checkStory, phoneMap: checkPhoneMap, pad: () => checkGames('pad'), keys: () => checkGames('keys'), touch: () => checkGames('touch'), skate: checkSkateKeeps, rideKeys: () => checkRideBesidePerson('keys'), rideTouch: () => checkRideBesidePerson('touch'), ridePad: () => checkRideBesidePerson('pad'), smallP: () => checkSmallPhone({ width: 375, height: 553 }), smallL: () => checkSmallPhone({ width: 667, height: 331 }), focus: checkFocusReturns, cafe: checkCafe,
};
const waiting = arg('only', '') ? arg('only', '').split(',') : Object.keys(tasks);
await Promise.all([0, 1, 2].map(async () => {
  while (waiting.length) {
    const name = waiting.shift();
    await tasks[name]().catch((e) => report(false, `${name}: ${String(e).slice(0, 300)}`));
  }
}));
await browser.close();
console.log(failures.length ? `check-controls: ${failures.length} FAILED` : 'check-controls: all passed');
process.exit(failures.length ? 1 : 0);
