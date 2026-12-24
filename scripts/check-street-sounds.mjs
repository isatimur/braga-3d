#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { SOUNDS } from '../src/street-sounds-core.js';

const at = process.argv.indexOf('--base');
const BASE = at > 0 ? process.argv[at + 1] : 'http://127.0.0.1:5571/';
const CORE = process.env.PLAYWRIGHT_CORE;
if (!CORE || !existsSync(CORE)) {
  console.log('skip: set PLAYWRIGHT_CORE to playwright-core/index.mjs');
  process.exit(77);
}
const { chromium } = await import(pathToFileURL(CORE).href);
const failures = [];
const report = (good, text) => {
  console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`);
  if (!good) failures.push(text);
};
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' })).newPage();
const errors = [], asked = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
page.on('request', (r) => { if (/assets\/sounds\//.test(r.url())) asked.push(r.url().match(/sounds\/(\w+)/)[1]); });
const becomes = (test, what, ms = 15000) => page.waitForFunction(test, what, { timeout: ms }).then(() => true, () => false);
const plays = (id) => becomes((want) => window.__braga.streetSounds.state[want].plays && window.__braga.streetSounds.state[want].level > 0.02 && window.__braga.streetSounds.state[want].gain > 0.02, id);
const quiet = (id) => becomes((want) => window.__braga.streetSounds.state[want].gain < 0.01, id);
const goTo = ([lat, lon], reach = 12) => page.evaluate(([a, b, r]) => {
  const { walk, project } = window.__braga;
  const place = project(a, b);
  const spot = walk.freeNear(place.x, place.z, r) ?? place;
  walk.teleport(spot.x, spot.z);
}, [lat, lon, reach]);

try {
  await page.goto(`${BASE}?intro=0&lang=en#walk&time=day&weather=clear&live=0`);
  await page.waitForFunction(() => window.__braga?.ready && window.__braga.walk?.active && window.__braga.streetSounds, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  report(!asked.length, 'nothing is loaded before the first key or tap');
  await page.keyboard.press('KeyA');
  await goTo([41.551371, -8.4259]);
  report(await plays('fountain'), 'the fountain of Santa Bárbara is heard beside it');
  const samples = await page.evaluate(() => {
    const { context, out } = window.__braga.walk.audio;
    const ear = context.createAnalyser();
    out.connect(ear);
    const wave = new Float32Array(ear.fftSize);
    return new Promise((done) => setTimeout(() => {
      ear.getFloatTimeDomainData(wave);
      done(Math.max(...wave.map(Math.abs)));
    }, 500));
  });
  report(samples > 0.003 && samples < 0.9, `the signal is real and does not clip (peak ${samples.toFixed(3)})`);
  await goTo([41.5490233, -8.4212293]);
  report(await plays('cafe'), 'a café terrace is heard at its door');
  const stall = await becomes(() => window.__braga.play3?.dressing?.state.props.some(({ kind }) => kind === 'banca'), null, 4000);
  if (stall) {
    await goTo([41.551434, -8.421189]);
    report(await plays('market'), 'the Christmas market is heard between its stalls');
  } else console.log('skip the Christmas market: no stalls today');
  await goTo([41.551688, -8.423041]);
  report(await plays('traffic'), 'traffic is heard at the road north of Praça da República');
  await page.keyboard.press('KeyM');
  const muted = await page.evaluate(() => window.__braga.walk.audio.sfxMuted);
  report(muted && await becomes(() => Object.values(window.__braga.streetSounds.state).every(({ plays: on }) => !on), null), 'the sound switch stops them all');
  await page.keyboard.press('KeyM');
  report(await plays('traffic'), 'and brings them back');
  report(asked.length === new Set(asked).size, `each file is loaded once (${asked.join(', ')} of ${Object.keys(SOUNDS).length})`);
  await page.evaluate(() => window.__braga.walk.stop());
  report(await quiet('traffic') && await becomes(() => Object.values(window.__braga.streetSounds.state).every(({ plays: on }) => !on), null), 'leaving the walk is silent');
  report(!errors.length, `no page error${errors.length ? ` (${errors[0]})` : ''}`);
} finally {
  await browser.close();
}
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
