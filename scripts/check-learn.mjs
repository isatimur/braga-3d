#!/usr/bin/env node
// Learning v1 check (docs/specs/learn-v1.md, "Test plan") in a real browser.
//
//   node scripts/check-learn.mjs [--base http://localhost:5471/] [--out dir]
//        [--profile desktop|phone|small]
//
// Profiles: desktop 1280×800, phone (Pixel 7), small 360×740 touch; default
// all three. Every context runs in Europe/Lisbon with a ru-RU locale and no
// service worker (the preview is a production build: share.js registers
// public/sw.js, and page.route does not see what a service worker answers).
// An init script stubs the whole speech API with one pt-BR voice, so no real
// voice speaks and the tests can switch voices.
//
// Steps per profile (spec): desktop 1-9 and 11, phone 1-9, small 1, 2, 3, 4,
// 6, 10. 1 flag off; 2 fixed clock; 3 gate; 4 errand; 5 phrase book, day 0;
// 6 glossary and speech; 7 one day later, a review session; 8 the
// street-missions regression (pasteis to a pass without ?learn=1); 9 the
// glossary in en and pt; 10 no overlap at 360 px, day and night; 11 a slow
// data/learn.json. Steps 2-7 run in one page. The text assertions read
// data/learn.json from disk. Needs a served build (npm run build, npx vite
// preview) and playwright-core with a Chromium; without them it exits 77
// (skip). Env: PLAYWRIGHT_CORE. Does not run the walk budget.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// a value flag: the next token, unless it is the next flag
const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  const v = i > 0 ? process.argv[i + 1] : undefined;
  return v === undefined || v.startsWith('--') ? d : v;
};
const BASE = arg('base', 'http://localhost:5471/');
const OUT = arg('out', '');
const PROFILE = arg('profile', '');
const PROFILES = ['desktop', 'phone', 'small'];
if (PROFILE && !PROFILES.includes(PROFILE)) { console.log(`--profile must be one of ${PROFILES.join(', ')} (got ${PROFILE})`); process.exit(2); }
const CORE = process.env.PLAYWRIGHT_CORE;
if (!CORE || !existsSync(CORE)) {
  console.log('skip: set PLAYWRIGHT_CORE to playwright-core/index.mjs');
  process.exit(77);
}
const { chromium, devices } = await import(pathToFileURL(CORE).href);
if (OUT) mkdirSync(OUT, { recursive: true });

// the steps each profile runs (spec, "Steps")
const STEPS = { desktop: [1, 2, 3, 4, 5, 6, 7, 8, 9, 11], phone: [1, 2, 3, 4, 5, 6, 7, 8, 9], small: [1, 2, 3, 4, 6, 10] };
const HASH = 'time=day&weather=clear&live=0';
const DATA = JSON.parse(readFileSync(new URL('../data/learn.json', import.meta.url), 'utf8'));
const E = DATA.errand;
const T0 = Date.parse('2026-12-02T10:00:00Z'); // 10:00 in Lisbon
const DAY = 86400e3;

const fails = [];
const ok = (cond, msg) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!cond) fails.push(msg);
};
const launch = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const contextFor = (profile) => {
  const base = { timezoneId: 'Europe/Lisbon', locale: 'ru-RU', serviceWorkers: 'block' };
  if (profile === 'phone') return { ...devices['Pixel 7'], ...base };
  if (profile === 'small') return { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, ...base };
  return { viewport: { width: 1280, height: 800 }, ...base };
};
// page errors, and shader errors (three.js logs a shader that does not compile
// and throws nothing), as check-walk.mjs
const watch = (page, errors) => {
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => {
    if (m.type() === 'error' && /shader|WebGLProgram|GLSL/i.test(m.text())) errors.push(m.text().slice(0, 200));
  });
};
// the stub of the whole speech API (spec, "Init script"): a plain voice object is valid
const speechStub = () => {
  window.__voices = [{ lang: 'pt-BR', name: 'BR', voiceURI: 'BR', localService: true, default: false }];
  window.__spoken = [];
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.lang = ''; this.voice = null; } };
  if (!window.speechSynthesis) Object.defineProperty(window, 'speechSynthesis', { value: new EventTarget(), configurable: true });
  const synth = window.speechSynthesis;
  synth.getVoices = () => window.__voices;
  synth.speak = (u) => { window.__spoken.push({ text: u.text, lang: u.lang, voiceLang: u.voice?.lang ?? null }); };
  synth.cancel = () => {};
};
async function until(page, fn, a = null, ms = 5000) {
  try {
    await page.waitForFunction(fn, a, { timeout: ms, polling: 50 });
    return true;
  } catch {
    return false;
  }
}
async function shot(page, name) {
  if (OUT) await page.screenshot({ path: join(OUT, `${name}.jpg`), type: 'jpeg', quality: 80 });
}
// wait until the frame loop has drawn n more frames
async function frames(page, n) {
  const f0 = await page.evaluate(() => window.__braga.frames || 0);
  await page.waitForFunction((f) => (window.__braga.frames || 0) >= f, f0 + n, { timeout: 20000, polling: 30 });
}

// goNear(target, metres = 2, minM = metres - 1): target is a person id or a
// point { x, z } in world units. The 24 points on a circle of m metres, in
// order, until a teleport succeeds; if all are blocked, m - 0.1 down to minM.
// Never past `metres`, so a call within REACH_M stays within it.
async function goNear(page, target, metres = 2, minM = metres - 1) {
  const p = await page.evaluate(({ target, metres, minM }) => {
    const B = window.__braga;
    const c = typeof target === 'string' ? B.missions.state.people.find((q) => q.id === target) : target;
    if (!c) return null;
    for (let m = metres; m >= minM - 1e-9; m = +(m - 0.1).toFixed(3)) {
      const r = m / 4; // METRES_PER_UNIT
      for (let k = 0; k < 24; k++) {
        const a = (k * 15 * Math.PI) / 180;
        const px = c.x + r * Math.sin(a), pz = c.z - r * Math.cos(a);
        if (B.walk.teleport(px, pz)) return { x: px, z: pz, m };
      }
    }
    return null;
  }, { target, metres, minM });
  if (!p) throw new Error(`goNear(${typeof target === 'string' ? target : JSON.stringify(target)}, ${metres}): no free point in ${minM}-${metres} m`);
  await frames(page, 2);
  return p;
}

async function openPlay(page, query, hash = HASH) {
  await page.goto(`${BASE}play?intro=0&hud=1&${query}#walk&${hash}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__braga?.walk?.active, null, { timeout: 120000 });
  await page.waitForFunction(() => window.__braga?.ready === true, null, { timeout: 180000 });
  await page.waitForFunction(() => window.__braga?.missions, null, { timeout: 30000 });
  await frames(page, 10);
}

// step 8: the four missions keep their path; pasteis runs to a pass without ?learn=1
async function step8(browser, profile) {
  const tag = `${profile} 8`;
  const ctx = await browser.newContext(contextFor(profile));
  await ctx.addInitScript(speechStub);
  const page = await ctx.newPage();
  const errors = [];
  watch(page, errors);
  try {
    await openPlay(page, 'lang=ru');
    await goNear(page, 'pasteleira');
    await page.evaluate(() => { const m = window.__braga.missions; m.talk('pasteleira'); m.accept(); });
    const st = await page.evaluate(() => window.__braga.missions.state.run);
    ok(st?.id === 'pasteis' && st.left > 0 && st.waiting === false, `${tag}: pasteis runs, clock ${st?.left} s, not waiting`);
    // the clock text is drawn by the next update()
    ok(await until(page, () => { const c = document.querySelector('.sm-clock'); return !!c && !c.hidden && /\d:\d\d/.test(c.textContent); }, null, 3000), `${tag}: the clock shows`);
    await goNear(page, 'pescador');
    ok(await until(page, () => window.__braga.missions.state.run === null, null, 5000), `${tag}: the run ends at Sr. Joaquim`);
    const saved = await page.evaluate(() => window.__braga.missions.state.saved.pasteis);
    ok(saved > 0, `${tag}: pasteis passed, saved ${saved} points`);
    await shot(page, `step8-pass.${profile}`);
    ok(!(await page.evaluate(() => !!document.querySelector('.learn-root'))), `${tag}: no learn element without ?learn=1`);
  } catch (e) {
    ok(false, `${tag}: ${String(e.message || e).slice(0, 200)}`);
  }
  ok(errors.length === 0, `${tag}: no page or shader errors${errors.length ? ' — ' + errors.join(' | ') : ''}`);
  await ctx.close();
}

// ------------------------------------------------------------ helpers
// in the page: is this element shown (connected, no hidden ancestor, a box)
const visible = (page, sel) => page.evaluate((sel) => {
  const el = document.querySelector(sel);
  if (!el || !el.isConnected) return false;
  for (let p = el; p && p !== document; p = p.parentElement) {
    if (p.hidden) return false;
    const s = getComputedStyle(p);
    if (s.display === 'none' || s.visibility === 'hidden') return false;
  }
  const r = el.getBoundingClientRect();
  return r.width >= 1 && r.height >= 1;
}, sel);
const text = (page, sel) => page.evaluate((sel) => document.querySelector(sel)?.textContent ?? null, sel);
const run = (page) => page.evaluate(() => window.__braga.missions.state.run);
const click = async (page, sel) => {
  await page.locator(sel).first().click({ timeout: 5000 });
  await frames(page, 2);
};
async function openLearn(page, query) {
  await openPlay(page, query);
  const okLearn = await until(page, () => !!window.__braga.learn, null, 30000);
  if (!okLearn) throw new Error('__braga.learn did not appear in 30 s');
}

// step 1: without ?learn=1 nothing of learn is requested or built
async function step1(browser, profile) {
  const tag = `${profile} 1`;
  const ctx = await browser.newContext(contextFor(profile));
  await ctx.addInitScript(speechStub);
  const page = await ctx.newPage();
  const errors = [];
  watch(page, errors);
  const urls = [];
  page.on('request', (r) => urls.push(r.url()));
  try {
    await openPlay(page, 'lang=ru');
    await frames(page, 30);
    const hits = urls.filter((u) => /learn/i.test(u));
    ok(hits.length === 0, `${tag}: no request for learn.json or the learn chunk (${urls.length} requests)${hits.length ? ' — ' + hits.join(', ') : ''}`);
    ok(!(await page.evaluate(() => !!document.querySelector('.learn-root'))), `${tag}: no .learn-root`);
  } catch (e) {
    ok(false, `${tag}: ${String(e.message || e).slice(0, 200)}`);
  }
  ok(errors.length === 0, `${tag}: no page or shader errors${errors.length ? ' — ' + errors.join(' | ') : ''}`);
  await ctx.close();
}

// step 6 (and 9): the glossary card of farmacia, then speech with a pt-PT voice
async function glossary(page, tag, lang) {
  const gloss = { ru: 'аптека', en: 'pharmacy', pt: 'pharmacy' }[lang];
  await page.evaluate(() => window.__braga.learn.lookup('farmacia'));
  await frames(page, 2);
  const card = await text(page, '.learn-panel');
  ok(!!card && card.includes('a farmácia') && card.includes(gloss), `${tag}: the card shows "a farmácia" and "${gloss}"`);
  ok(!(await visible(page, '.learn-panel [data-learn="speak"]')) && (await page.evaluate(() => window.__spoken.length)) === 0, `${tag}: pt-BR only: no speak button, nothing spoken`);
  await page.evaluate(() => { window.__voices = [{ lang: 'pt-PT', name: 'PT' }]; speechSynthesis.dispatchEvent(new Event('voiceschanged')); });
  await click(page, '.learn-panel [data-learn="panel-close"]');
  ok(!(await visible(page, '.learn-panel')), `${tag}: Close hides the panel`);
  await page.evaluate(() => window.__braga.learn.lookup('farmacia'));
  await frames(page, 2);
  ok(await visible(page, '.learn-panel [data-learn="speak"]'), `${tag}: with a pt-PT voice the speak button shows`);
  await click(page, '.learn-panel [data-learn="speak"]');
  const spoken = await page.evaluate(() => window.__spoken);
  ok(spoken.length === 1 && spoken[0].lang === 'pt-PT' && spoken[0].voiceLang === 'pt-PT' && spoken[0].text === 'a farmácia', `${tag}: one utterance, lang and voice pt-PT (${JSON.stringify(spoken)})`);
  ok(await page.evaluate(() => !!window.__braga.learn.store().items['g:farmacia']), `${tag}: g:farmacia is in the phrase book`);
}

// steps 2-7 in one page (the small profile runs 2, 3, 4 and 6)
async function flow(browser, profile, steps) {
  const ctx = await browser.newContext(contextFor(profile));
  await ctx.addInitScript(speechStub);
  const page = await ctx.newPage();
  const errors = [];
  watch(page, errors);
  let tag = `${profile} 2`;
  try {
    // 2: a fixed clock; timers and requestAnimationFrame stay real
    await page.clock.setFixedTime(T0);
    await page.goto('about:blank');
    ok((await page.evaluate(() => Date.now())) === T0, `${tag}: Date.now() is T0 (2026-12-02 10:00 Lisbon)`);
    // 3: the gate on localhost gives start, with the mark
    tag = `${profile} 3`;
    await openLearn(page, 'lang=ru&learn=1');
    const st = await page.evaluate(() => window.__braga.learn.state);
    ok(st.mark === true && st.gate === 'start', `${tag}: learn starts with the mark (${JSON.stringify(st)})`);
    ok(await visible(page, '.learn-badge'), `${tag}: the "not reviewed" badge shows`);
    ok((await text(page, '.learn-badge')) === DATA.ui.badge_unreviewed.ru, `${tag}: the badge reads "${DATA.ui.badge_unreviewed.ru}"`);
    const f0 = await page.evaluate(() => window.__braga.frames);
    await page.waitForTimeout(2000);
    const f1 = await page.evaluate(() => window.__braga.frames);
    ok(f1 - f0 >= 10, `${tag}: frames run under the fixed clock (${f1 - f0} in 2 s)`);

    // 4: the errand
    tag = `${profile} 4`;
    const err = E.choices.find((c) => c.kind === 'error');
    const imp = E.choices.find((c) => c.kind === 'impolite');
    const greet = E.greet.find((g) => g.id === 'greet-morning');
    await goNear(page, 'musico');
    await page.evaluate(() => { const m = window.__braga.missions; m.talk('musico'); m.accept(); });
    await frames(page, 3);
    let r = await run(page);
    ok(r?.id === 'galao' && r.left === null, `${tag}: the galão errand runs untimed (${JSON.stringify(r)})`);
    ok((await text(page, '.sm-bar .sm-title')) === DATA.mission.title.ru && !(await visible(page, '.sm-clock')), `${tag}: the bar shows "${DATA.mission.title.ru}", no clock`);
    await goNear(page, 'pasteleira', 4.8, 4.6);
    ok(await until(page, () => { const d = document.querySelector('.sm-dialog'); return d && !d.hidden; }, null, 3000), `${tag}: the dialogue opens at 4.6-4.8 m`);
    ok((await text(page, '.sm-dialog .sm-text')) === greet.line.pt && (await text(page, '.sm-dialog .sm-sub')) === greet.line.ru, `${tag}: Dona Rosa greets "${greet.line.pt}" with the ru line under it`);
    r = await run(page);
    ok(r.waiting === true && r.beam === false, `${tag}: waiting, the stop beam hidden near her`);
    await page.waitForTimeout(1000);
    ok(await visible(page, '.sm-dialog'), `${tag}: still open after 1 s between 4.5 and 5 m`);
    ok(await visible(page, '.sm-dialog .learn-footer'), `${tag}: the "not reviewed" footer shows on the dialogue`);
    const labels = await page.evaluate(() => [...document.querySelectorAll('.sm-dialog [data-learn^="choice-"]')].map((b) => b.textContent));
    const want = E.choices.map((c) => c.say.pt).sort();
    ok(labels.length === 3 && JSON.stringify([...labels].sort()) === JSON.stringify(want), `${tag}: three replies, pt text only (${labels.join(' | ')})`);
    await click(page, '[data-learn="choice-error"]');
    const fix = await page.evaluate(() => ({ wrong: document.querySelector('.learn-fix-wrong')?.textContent, right: document.querySelector('.learn-fix-right')?.textContent, card: document.querySelector('.sm-dialog .sm-card')?.textContent }));
    ok(fix.wrong === err.say.deliberate_error.wrong && fix.right === err.say.deliberate_error.right && fix.card?.includes(err.note.ru), `${tag}: the error card shows "${fix.wrong}" → "${fix.right}" and the ru note`);
    await shot(page, `errand-error.${profile}`);
    // walk away and back
    await goNear(page, 'pasteleira', 10);
    await frames(page, 3);
    r = await run(page);
    ok(!(await visible(page, '.sm-dialog')) && r.waiting === true && r.beam === true, `${tag}: at 10 m the dialogue closes, the errand waits, the beam shows`);
    await goNear(page, 'pasteleira');
    ok(await until(page, () => { const d = document.querySelector('.sm-dialog'); return d && !d.hidden && !!d.querySelector('.learn-fix-wrong'); }, null, 3000), `${tag}: back at 2 m the dialogue reopens at the same error card`);
    await click(page, '[data-learn="try-again"]');
    await click(page, '[data-learn="choice-impolite"]');
    ok((await text(page, '.sm-dialog .sm-text')) === imp.reply.pt, `${tag}: the impolite reply "${imp.reply.pt}"`);
    await click(page, '[data-learn="try-again"]');
    await click(page, '[data-learn="choice-right"]');
    await click(page, '[data-learn="thanks-m"]');
    ok((await text(page, '.sm-dialog .sm-text')) === E.farewell.line.pt, `${tag}: the farewell "${E.farewell.line.pt}"`);
    await click(page, '[data-learn="close"]');
    r = await run(page);
    ok(r?.stop === 1 && r.waiting === false, `${tag}: Close moves the errand to Tiago (${JSON.stringify(r)})`);
    await goNear(page, 'musico');
    ok(await until(page, () => window.__braga.missions.state.run === null, null, 5000), `${tag}: the errand passes at Tiago`);
    const saved = await page.evaluate(() => window.__braga.missions.state.saved.galao);
    ok(saved === 200, `${tag}: saved ${saved} points (200, no time bonus)`);
    const errand = await page.evaluate(() => window.__braga.learn.store().errands.galao);
    ok(errand?.passes === 1 && JSON.stringify(errand.tries.slice(-3)) === '["error","impolite","right"]', `${tag}: the save holds 1 pass and the tries ${JSON.stringify(errand?.tries)}`);
    // give up a second run
    await page.evaluate(() => { const m = window.__braga.missions; m.talk('musico'); m.accept(); });
    await frames(page, 2);
    await page.evaluate(() => window.__braga.missions.talk('musico'));
    await frames(page, 2);
    await click(page, '[data-learn="giveup"]');
    const small = await text(page, '.sm-banner-small');
    ok((await run(page)) === null && !(await visible(page, '.sm-dialog')) && small === DATA.mission.dropped.ru, `${tag}: Give up ends the run, closes the dialogue, banner "${small}"`);
    ok(errors.length === 0, `${tag}: no page error${errors.length ? ' — ' + errors.join(' | ') : ''}`);

    const d0 = await page.evaluate(() => window.__braga.learn.dayNo(Date.now()));
    if (steps.includes(5)) {
      // 5: the phrase book, day 0
      tag = `${profile} 5`;
      const items = await page.evaluate(() => window.__braga.learn.store().items);
      const keys = Object.keys(items).sort();
      const wantKeys = ['p:ate-a-proxima', 'p:bom-dia', 'p:obrigado', 'p:queria-galao', 'p:repetir'];
      ok(JSON.stringify(keys) === JSON.stringify(wantKeys), `${tag}: the book holds ${keys.join(', ')}`);
      ok(keys.every((k) => items[k].box === 0 && items[k].due === d0 + 1), `${tag}: each at box 0, due day ${d0 + 1}`);
      await click(page, '[data-learn="book"]');
      ok((await text(page, '[data-learn="due"]')) === '0', `${tag}: the book shows 0 due today`);
      await shot(page, `book.${profile}`);
      await click(page, '.learn-panel [data-learn="panel-close"]');
    }
    // 6: the glossary card and speech
    tag = `${profile} 6`;
    await glossary(page, tag, 'ru');
    await shot(page, `glossary.${profile}`);
    await click(page, '.learn-panel [data-learn="panel-close"]');

    if (steps.includes(7)) {
      // 7: one day later, a review session
      tag = `${profile} 7`;
      await page.clock.setFixedTime(T0 + DAY);
      // a real reload: a goto that differs only in the hash would stay in the document
      await page.evaluate(() => { window.__before = true; });
      await page.reload({ waitUntil: 'load' });
      await page.waitForFunction(() => window.__braga?.walk?.active && window.__braga.ready === true && window.__braga.missions, null, { timeout: 180000 });
      ok(await until(page, () => !!window.__braga.learn, null, 30000) && !(await page.evaluate(() => window.__before)), `${tag}: the page reloaded and learn started again`);
      await frames(page, 10);
      ok((await page.evaluate(() => Date.now())) === T0 + DAY, `${tag}: Date.now() is T0 + 1 day after the reload`);
      await click(page, '[data-learn="book"]');
      const due = await text(page, '[data-learn="due"]');
      ok(due === '6', `${tag}: 6 due (${due})`);
      await click(page, '.learn-panel [data-learn="review"]');
      const order = [];
      for (let i = 0; i < 10; i++) {
        const key = await page.evaluate(() => document.querySelector('.learn-panel [data-key]')?.dataset.key ?? null);
        if (!key) break;
        order.push(key);
        await click(page, `.learn-panel [data-key="${key}"] [data-learn="show"]`);
        if (i === 0) await shot(page, `review.${profile}`);
        await click(page, `.learn-panel [data-key="${key}"] [data-learn="${key === 'g:farmacia' ? 'did-not' : 'knew'}"]`);
      }
      const wantOrder = ['g:farmacia', 'p:ate-a-proxima', 'p:bom-dia', 'p:obrigado', 'p:queria-galao', 'p:repetir'];
      ok(JSON.stringify(order) === JSON.stringify(wantOrder), `${tag}: the cards came in the order ${order.join(', ')}`);
      ok((await text(page, '.learn-panel')).includes(DATA.ui.review_done.ru), `${tag}: the session ends with "${DATA.ui.review_done.ru}"`);
      const items = await page.evaluate(() => window.__braga.learn.store().items);
      const q = items['p:queria-galao'], g = items['g:farmacia'];
      ok(q.box === 1 && q.due === d0 + 4, `${tag}: p:queria-galao box 1, due d0 + 4 (${JSON.stringify(q)})`);
      ok(g.box === 0 && g.due === d0 + 2 && g.lapses === 1, `${tag}: g:farmacia box 0, due d0 + 2, 1 lapse (${JSON.stringify(g)})`);
    }
  } catch (e) {
    ok(false, `${tag}: ${String(e.message || e).slice(0, 200)}`);
    await shot(page, `fail-${tag.replace(/\s+/g, '-')}`).catch(() => {});
  }
  ok(errors.length === 0, `${profile} 2-7: no page or shader errors${errors.length ? ' — ' + errors.join(' | ') : ''}`);
  await ctx.close();
}

// step 9: the glossary card in en and pt (the pt UI shows the English gloss)
async function step9(browser, profile) {
  for (const lang of ['en', 'pt']) {
    const tag = `${profile} 9 ${lang}`;
    const ctx = await browser.newContext(contextFor(profile));
    await ctx.addInitScript(speechStub);
    const page = await ctx.newPage();
    const errors = [];
    watch(page, errors);
    try {
      await openLearn(page, `lang=${lang}&learn=1`);
      await glossary(page, tag, lang);
      await shot(page, `glossary.${profile}.${lang}`);
    } catch (e) {
      ok(false, `${tag}: ${String(e.message || e).slice(0, 200)}`);
    }
    ok(errors.length === 0, `${tag}: no page or shader errors${errors.length ? ' — ' + errors.join(' | ') : ''}`);
    await ctx.close();
  }
}

// step 10: no overlap at 360 px, by day and at night, and with the errand open
const LISTED = ['.learn-chip', '.learn-book', '.learn-badge', '.sm-bar', '.sm-prompt', '.walk-exit', '.walk-view', '.walk-place', '.walk-hint', '.walk-stick'];
async function overlaps(page, extra = []) {
  return page.evaluate((sels) => {
    const vis = (el) => {
      for (let p = el; p && p !== document; p = p.parentElement) {
        if (p.hidden) return false;
        const s = getComputedStyle(p);
        if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false;
      }
      const r = el.getBoundingClientRect();
      return r.width >= 1 && r.height >= 1;
    };
    const boxes = [];
    for (const s of sels) for (const el of document.querySelectorAll(s)) if (vis(el)) boxes.push({ s, r: el.getBoundingClientRect() });
    const bad = [];
    for (const a of boxes) {
      if (!a.s.startsWith('.learn-')) continue;
      if (a.r.left < 0 || a.r.top < 0 || a.r.right > innerWidth || a.r.bottom > innerHeight) bad.push(`${a.s} outside the viewport`);
      for (const b of boxes) {
        if (a === b) continue;
        if (a.r.left < b.r.right && a.r.right > b.r.left && a.r.top < b.r.bottom && a.r.bottom > b.r.top) bad.push(`${a.s} × ${b.s}`);
      }
    }
    return { shown: boxes.map((b) => b.s), bad };
  }, [...LISTED, ...extra]);
}
async function step10(browser, profile) {
  for (const lang of ['ru', 'pt']) {
    let tag = `${profile} 10 ${lang}`;
    const ctx = await browser.newContext(contextFor(profile));
    await ctx.addInitScript(speechStub);
    const page = await ctx.newPage();
    const errors = [];
    watch(page, errors);
    try {
      await page.clock.setFixedTime(T0);
      // live mode (a weather= or time= key in the hash turns Braga's default
      // live mode off, live.js wantLive): setNow moves the sun at once. The
      // weather fetch gets a 503: no outside call, no real rain in the test.
      await page.route('**/api.open-meteo.com/**', (r) => r.fulfill({ status: 503, body: '' }));
      await openPlay(page, `lang=${lang}&learn=1`, 'live=1');
      ok(await until(page, () => !!window.__braga.learn, null, 30000), `${tag}: learn starts`);
      const any = () => window.__braga.learn.candidates(200).some((c) => c.kind === 'sign' || c.kind === 'furniture');
      ok(await until(page, any, null, 30000), `${tag}: a sign or furniture candidate within 200 m`);
      const day = await page.evaluate(() => ({ c: window.__braga.learn.candidates(200), drawn: window.__braga.learn.state.drawn }));
      const off = day.c.filter((c) => c.kind === 'furniture' && !day.drawn.includes(c.type));
      ok(off.length === 0, `${tag}: every furniture candidate is drawn (${day.drawn.join(', ')})`);
      ok(day.drawn.includes('umbrella'), `${tag}: ${day.drawn.includes('umbrella') ? 'parasols drawn by day' : 'no parasol in the day pass'}`);
      await page.evaluate((t) => window.__braga.life.live.setNow(t), T0 + 12 * 3600e3);
      await frames(page, 60);
      const night = await page.evaluate(() => ({ c: window.__braga.learn.candidates(200), drawn: window.__braga.learn.state.drawn }));
      ok(!night.drawn.includes('umbrella') && !night.c.some((c) => c.type === 'umbrella'), `${tag}: at 22:00 no parasol is drawn or a candidate (${night.drawn.join(', ')})`);
      await page.evaluate((t) => window.__braga.life.live.setNow(t), T0);
      await frames(page, 60);
      // walk to candidates until the chip shows
      // up to 20 of them, spread evenly over the ascending list: the nearest
      // 20 all lie by the Arco da Porta Nova, where .walk-place shows (a
      // deviation from the spec's first 20)
      const all = (await page.evaluate(() => window.__braga.learn.candidates(200))).filter((c) => c.kind === 'sign' || c.kind === 'furniture');
      const stride = Math.max(1, Math.floor(all.length / 20));
      const cands = all.filter((_, i) => i % stride === 0).slice(0, 20);
      let chip = false;
      for (const c of cands) {
        let p;
        try { p = await goNear(page, { x: c.x, z: c.z }, 3); } catch { continue; }
        await page.evaluate(({ c, p }) => window.__braga.walk.turn(Math.atan2(c.x - p.x, -(c.z - p.z))), { c, p });
        await frames(page, 30);
        if ((await visible(page, '.sm-prompt')) || (await visible(page, '.walk-place'))) continue;
        chip = await visible(page, '.learn-chip');
        if (chip) break;
      }
      ok(chip, `${tag}: the chip shows at a candidate`);
      let o = await overlaps(page);
      ok(o.bad.length === 0, `${tag}: no learn element overlaps the HUD or leaves the viewport (${o.shown.join(', ')})${o.bad.length ? ' — ' + o.bad.join('; ') : ''}`);
      await shot(page, `overlap-chip.${profile}.${lang}`);
      // with the errand dialogue open
      tag = `${profile} 10 ${lang} errand`;
      await goNear(page, 'musico');
      await page.evaluate(() => { const m = window.__braga.missions; m.talk('musico'); m.accept(); });
      await goNear(page, 'pasteleira', 4.8, 4.6);
      ok(await until(page, () => { const d = document.querySelector('.sm-dialog'); return d && !d.hidden; }, null, 3000), `${tag}: the errand dialogue is open`);
      await frames(page, 30);
      ok(!(await visible(page, '.learn-chip')) && !(await visible(page, '.learn-panel')), `${tag}: the chip and the panel are hidden`);
      o = await overlaps(page, ['.sm-dialog']);
      ok(o.bad.length === 0, `${tag}: no learn element overlaps the dialogue or the HUD (${o.shown.join(', ')})${o.bad.length ? ' — ' + o.bad.join('; ') : ''}`);
      await shot(page, `errand.${profile}.${lang}`);
    } catch (e) {
      ok(false, `${tag}: ${String(e.message || e).slice(0, 200)}`);
    }
    ok(errors.length === 0, `${profile} 10 ${lang}: no page or shader errors${errors.length ? ' — ' + errors.join(' | ') : ''}`);
    await ctx.close();
  }
}

// step 11: learn.json held for 8 s: the 5 s timeout fires, the missions run on
async function step11(browser, profile) {
  const tag = `${profile} 11`;
  const ctx = await browser.newContext(contextFor(profile));
  await ctx.addInitScript(speechStub);
  const page = await ctx.newPage();
  const errors = [];
  watch(page, errors);
  const warns = [];
  page.on('console', (m) => { if (m.type() === 'warning') warns.push(m.text()); });
  let released = false;
  await page.route('**/data/learn.json', async (r) => {
    await new Promise((done) => setTimeout(done, 8000));
    released = true;
    await r.continue().catch(() => {});
  });
  try {
    await page.goto(`${BASE}play?intro=0&lang=ru&learn=1#walk&${HASH}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__braga?.missions, null, { timeout: 180000 });
    const t0 = Date.now();
    while (!released && Date.now() - t0 < 60000) await new Promise((done) => setTimeout(done, 100));
    ok(released, `${tag}: the held learn.json was released after 8 s`);
    await page.waitForTimeout(1000);
    ok(await page.evaluate(() => !window.__braga.learn), `${tag}: __braga.learn is unset (the 5 s timeout fired first)`);
    const off = warns.filter((w) => w.startsWith('[braga] learn off'));
    ok(off.length === 1, `${tag}: one console warning "[braga] learn off" (${off.length})`);
    const people = await page.evaluate(() => window.__braga.missions.state.people.map((p) => p.id));
    ok(people.includes('pasteleira') && people.includes('musico'), `${tag}: the missions still list pasteleira and musico`);
  } catch (e) {
    ok(false, `${tag}: ${String(e.message || e).slice(0, 200)}`);
  }
  ok(errors.length === 0, `${tag}: no page or shader errors${errors.length ? ' — ' + errors.join(' | ') : ''}`);
  await ctx.close();
}

const ONLY = (arg('steps', '') || '').split(',').filter(Boolean).map(Number);
for (const profile of PROFILE ? [PROFILE] : PROFILES) {
  const steps = STEPS[profile].filter((n) => !ONLY.length || ONLY.includes(n));
  const browser = await launch();
  try {
    if (steps.includes(1)) await step1(browser, profile);
    if (steps.some((n) => n >= 2 && n <= 7)) await flow(browser, profile, steps);
    if (steps.includes(8)) await step8(browser, profile);
    if (steps.includes(9)) await step9(browser, profile);
    if (steps.includes(10)) await step10(browser, profile);
    if (steps.includes(11)) await step11(browser, profile);
  } finally {
    await browser.close();
  }
}
console.log(fails.length ? `\n${fails.length} FAILED` : '\nall passed');
process.exit(fails.length ? 1 : 0);
