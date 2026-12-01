// node /tmp/s1-shot.mjs BASE LABEL OUTDIR [desktop]
import { pathToFileURL } from 'node:url';
const { chromium, devices } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE).href);
const [BASE, LABEL, OUT, MODE] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const ctx = MODE === 'desktop'
  ? await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
  : await browser.newContext({ ...devices['iPhone 15 Pro'], deviceScaleFactor: 3 });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.clock.setFixedTime(new Date('2026-05-13T12:00:00+01:00'));
await page.goto(`${BASE}play?intro=0&lang=en#walk&time=day&weather=clear&live=0`, { waitUntil: 'commit' });
await page.waitForFunction('window.__braga?.ready === true', null, { timeout: 300000, polling: 200 });
await page.waitForFunction('(window.__braga.walk.state?.lanes ?? 1) > 0', null, { timeout: 300000, polling: 200 });
const POSES = MODE === 'desktop' ? [{ id: 'start', start: true }] : [
  { id: 'start', start: true },
  { id: 'praca', x: -53.401, z: -9.565, yaw: -0.3663 },
  { id: 'arco', landmark: 'arco-porta-nova' },
];
for (const p of POSES) {
  if (!p.start) {
    const ok = await page.evaluate(({ p }) => {
      const B = window.__braga;
      if (p.landmark) {
        const lm = B.landmarks.find((l) => l.id === p.landmark);
        const pt = { x: lm.x, z: lm.z };
        for (let d = 6; d < 40; d += 2) for (let a = 0; a < 12; a++) {
          const px = pt.x + Math.cos(a * 0.5236) * d * B.projection.S, pz = pt.z + Math.sin(a * 0.5236) * d * B.projection.S;
          if (B.walk.teleport(px, pz) !== false) { B.walk.turn(Math.atan2(pt.x - px, -(pt.z - pz)), 0); return true; }
        }
        return false;
      }
      const r = B.walk.teleport(p.x, p.z); B.walk.turn(p.yaw, 0); return r !== false;
    }, { p });
    if (!ok) console.log('pose fail', p.id);
  }
  await page.evaluate(async () => { const B = window.__braga; const t = performance.now(); while (performance.now() - t < 20000) { await new Promise((r) => setTimeout(r, 500)); if ((B.tiles?.stats?.pending ?? 0) === 0 && performance.now() - t > 4000) break; } });
  const f = `${OUT}/stage1-${LABEL}-${MODE === 'desktop' ? 'desktop-' : ''}${p.id}.png`;
  await page.screenshot({ path: f });
  console.log(f);
}
console.log('phoneGeoMs', await page.evaluate(() => window.__braga.phoneGeoMs), 'errors', JSON.stringify(errs));
await browser.close();
