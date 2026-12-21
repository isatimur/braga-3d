import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [BASE = 'http://localhost:4173/', OUT = 'output/fx-lab'] = process.argv.slice(2);
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE).href);

const VARIANTS = [
  { id: 'base', lab: 'none', label: 'Old look (ACES + S-curve grade)' },
  { id: 'agx', lab: 'agx', label: 'AgX tone mapping' },
  { id: 'agx-punch', lab: 'agx,punch', label: 'AgX + scene-referred contrast' },
  { id: 'ao', lab: 'ao', label: 'Contact AO (GTAO, shade only)' },
  { id: 'grade', lab: 'grade', label: 'Gamut-limited vibrance grade' },
  { id: 'all', lab: 'agx,punch,ao,grade', label: 'All four' },
  { id: 'aces-ao', lab: 'ao,punch', label: 'ACES + contrast + AO' },
  { id: 'ao-debug', lab: 'ao-debug', label: 'AO factor only (debug)' },
];

const FIXED_HASH = 'weather=clear&live=0&season=summer';
const VIEWS = [
  { id: 'overview-sunset', path: '', hash: `time=sunset&${FIXED_HASH}` },
  { id: 'arco-sunset', path: '', hash: `place=arco-porta-nova&time=sunset&${FIXED_HASH}` },
  { id: 'street-praca-day', path: 'play', hash: `walk&time=day&${FIXED_HASH}`, walk: { x: -53.401, z: -9.565, yaw: -0.3663 } },
  { id: 'street-se-sunset', path: 'play', hash: `walk&time=sunset&${FIXED_HASH}`, walk: { landmark: 'se-braga' } },
];

const HIDE_UI = 'body *{visibility:hidden!important} #scene{visibility:visible!important}';

async function walkTo(page, walk) {
  return page.evaluate((w) => {
    const B = window.__braga;
    if (!w.landmark) {
      const ok = B.walk.teleport(w.x, w.z) !== false;
      B.walk.turn(w.yaw, 0);
      return ok;
    }
    const lm = B.landmarks.find((l) => l.id === w.landmark);
    for (let d = 14; d < 60; d += 2) {
      for (let a = 0; a < 12; a++) {
        const px = lm.x + Math.cos(a * 0.5236) * d * B.projection.S;
        const pz = lm.z + Math.sin(a * 0.5236) * d * B.projection.S;
        if (B.walk.teleport(px, pz) !== false) {
          B.walk.turn(Math.atan2(lm.x - px, -(lm.z - pz)), 0.12);
          return true;
        }
      }
    }
    return false;
  }, walk);
}

async function waitForArea(page) {
  await page.waitForFunction(() => /Area loaded/.test(document.body.innerText), null, { timeout: 90000, polling: 500 }).catch(() => console.log('no "Area loaded" chip, going on'));
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const results = [];

async function settle(page) {
  await page.evaluate(async () => {
    const B = window.__braga;
    const cam = () => B.camera?.position ? B.camera.position.toArray().join(',') : '';
    const t0 = performance.now();
    let last = cam();
    let stillSince = performance.now();
    while (performance.now() - t0 < 30000) {
      await new Promise((r) => setTimeout(r, 400));
      const now = cam();
      if (now !== last) stillSince = performance.now();
      last = now;
      const pending = B.tiles?.stats?.pending ?? 0;
      if (pending === 0 && performance.now() - stillSince > 2500 && performance.now() - t0 > 5000) break;
    }
  });
}

async function frameMs(page) {
  return page.evaluate(() => new Promise((resolve) => {
    const times = [];
    let prev = performance.now();
    function tick(now) {
      times.push(now - prev);
      prev = now;
      if (times.length < 120) requestAnimationFrame(tick);
      else {
        const sorted = times.slice(20).sort((a, b) => a - b);
        resolve({ median: sorted[Math.floor(sorted.length / 2)], p90: sorted[Math.floor(sorted.length * 0.9)] });
      }
    }
    requestAnimationFrame(tick);
  }));
}

for (const view of VIEWS) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  await page.clock.setFixedTime(new Date('2026-07-15T12:00:00+01:00'));
  await page.goto(`${BASE}${view.path}?intro=0&lang=en&fx=1&reduced#${view.hash}`, { waitUntil: 'commit' });
  await page.waitForFunction('window.__braga?.ready === true', null, { timeout: 300000, polling: 250 });
  if (view.walk) {
    await page.waitForFunction('(window.__braga.walk?.state?.lanes ?? 1) > 0', null, { timeout: 300000, polling: 250 });
    if (!(await walkTo(page, view.walk))) console.log(view.id, 'walk pose failed');
  } else {
    await waitForArea(page);
  }
  await settle(page);
  await page.addStyleTag({ content: HIDE_UI });
  const fxState = await page.evaluate(() => window.__braga.fx);
  for (const variant of VARIANTS) {
    const applied = await page.evaluate((lab) => window.__braga.fxLab(lab), variant.lab);
    await page.waitForTimeout(700);
    const timing = await frameMs(page);
    const file = `${view.id}--${variant.id}.png`;
    await page.screenshot({ path: join(OUT, file) });
    results.push({ view: view.id, variant: variant.id, lab: applied, file, ...timing });
    console.log(view.id, variant.id, `lab=${applied}`, `median ${timing.median.toFixed(1)} ms`, `p90 ${timing.p90.toFixed(1)} ms`);
  }
  console.log(view.id, 'fx', JSON.stringify(fxState), 'errors', JSON.stringify(errors.slice(0, 5)));
  await ctx.close();
}
await browser.close();

writeFileSync(join(OUT, 'results.json'), JSON.stringify(results, null, 2));

const byView = Object.groupBy(results, (r) => r.view);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const options = VARIANTS.map((v) => `<option value="${v.id}">${esc(v.label)}</option>`).join('');
const sections = Object.entries(byView).map(([view, rows]) => {
  const cost = rows.map((r) => `<li><b>${esc(VARIANTS.find((v) => v.id === r.variant).label)}</b>: median ${r.median.toFixed(1)} ms, p90 ${r.p90.toFixed(1)} ms</li>`).join('');
  return `<section data-view="${view}">
  <h2>${esc(view)}</h2>
  <div class="pick">A <select class="a">${options}</select> B <select class="b">${options}</select></div>
  <div class="ab"><img class="imgA" src="${view}--base.png" alt=""><div class="clip"><img class="imgB" src="${view}--all.png" alt=""></div><input type="range" min="0" max="100" value="50" aria-label="Split"></div>
  <ul class="cost">${cost}</ul>
</section>`;
}).join('\n');

writeFileSync(join(OUT, 'index.html'), `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>braga-3d realism lab: A/B</title>
<style>
body{margin:0;padding:24px;background:#111;color:#e8e4dc;font:15px/1.5 system-ui,sans-serif}
h1{font-size:22px;margin:0 0 4px}h2{font-size:17px;margin:32px 0 8px}
.pick{margin:0 0 8px}select{background:#222;color:inherit;border:1px solid #444;padding:4px;margin:0 12px 0 4px}
.ab{position:relative;max-width:1440px;aspect-ratio:1440/900}
.ab img{position:absolute;inset:0;width:100%;height:100%;display:block}
.clip{position:absolute;inset:0;clip-path:inset(0 0 0 50%)}
.ab input{position:absolute;left:0;right:0;bottom:8px;width:100%}
.cost{font-size:13px;color:#b8b2a8}
</style></head><body>
<h1>braga-3d realism lab</h1>
<p>Left of the split is A, right is B. Every shot comes from one page per view; only the lab switch changes between shots. Frame times come from a headless Chromium on this Mac, so read them as relative costs.</p>
${sections}
<script>
for (const s of document.querySelectorAll('section')) {
  const v = s.dataset.view, a = s.querySelector('.a'), b = s.querySelector('.b');
  const ia = s.querySelector('.imgA'), ib = s.querySelector('.imgB'), clip = s.querySelector('.clip');
  a.value = 'base'; b.value = 'all';
  a.onchange = () => ia.src = v + '--' + a.value + '.png';
  b.onchange = () => ib.src = v + '--' + b.value + '.png';
  s.querySelector('input').oninput = (e) => clip.style.clipPath = 'inset(0 0 0 ' + e.target.value + '%)';
}
</script></body></html>
`);
console.log('wrote', join(OUT, 'index.html'));
