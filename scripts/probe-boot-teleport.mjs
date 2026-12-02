#!/usr/bin/env node
// A "Go there" teleport in the first seconds after interactive (phone profile,
// CPU 4x, Fast 4G, served build). The far city (models, houses, road detail,
// ground AO) is still arriving. For each target: teleport at interactive and
// again once `ready`; both must succeed, the walker must not stand inside a
// solid, and the surface under the feet (liftM) must agree within 0.3 m.
//
//   node scripts/probe-boot-teleport.mjs [--base http://localhost:5861/] [--cpu 4]
// Needs PLAYWRIGHT_CORE. Exit 1 on a fault.
import { pathToFileURL } from 'node:url';

const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d;
};
const BASE = arg('base', 'http://localhost:5861/');
const CPU = Number(arg('cpu', '4'));
const TARGETS = [
  { id: 'praca-republica', x: -53.401, z: -9.565 },
  { id: 'avenida-central', x: -6.186, z: -33.974 },
  { id: 'arco-porta-nova', landmark: 'arco-porta-nova' },
];
const { chromium, devices } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE).href);
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 15 Pro'], deviceScaleFactor: 3 });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.goto(`${BASE}play?intro=0&lang=en#walk&time=day&weather=clear&live=0`, { waitUntil: 'commit' });
await page.waitForFunction(() => window.__braga?.timing?.interactive && window.__braga?.walk?.active === true, null, { timeout: 300000, polling: 100 });

const go = (t) =>
  page.evaluate((t) => {
    const B = window.__braga;
    let { x, z } = t;
    if (t.landmark) {
      const lm = B.landmarks.find((l) => l.id === t.landmark);
      const S = B.projection.S;
      for (let d = 6; d < 40; d += 2) {
        for (let a = 0; a < 12; a++) {
          const px = lm.x + Math.cos(a * 0.5236) * d * S;
          const pz = lm.z + Math.sin(a * 0.5236) * d * S;
          if (B.walk.free(px, pz)) return { ok: B.walk.teleport(px, pz), s: B.walk.state, late: B.timing.farDone ?? null, x: px, z: pz };
        }
      }
      return { ok: false, s: null };
    }
    return { ok: B.walk.teleport(x, z), s: B.walk.state, late: B.timing.farDone ?? null, x, z };
  }, t);
const settle = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 400)))));

const early = [];
for (const t of TARGETS) {
  early.push(await go(t));
  await settle();
  early[early.length - 1].s2 = await page.evaluate(() => window.__braga.walk.state);
}
await page.waitForFunction(() => window.__braga.ready === true, null, { timeout: 300000, polling: 200 });
await settle();
const late = [];
for (const t of TARGETS) {
  late.push(await go(t));
  await settle();
  late[late.length - 1].s2 = await page.evaluate(() => window.__braga.walk.state);
}
let bad = 0;
TARGETS.forEach((t, i) => {
  const e = early[i];
  const l = late[i];
  const faults = [];
  if (!e.ok) faults.push('early teleport refused');
  if (!l.ok) faults.push('late teleport refused');
  if (e.s2?.inside) faults.push('early: standing inside a solid');
  if (l.s2?.inside) faults.push('late: standing inside a solid');
  if (e.s2 && l.s2 && Math.abs(e.s2.liftM - l.s2.liftM) > 0.3) faults.push(`liftM early ${e.s2.liftM} vs late ${l.s2.liftM}`);
  console.log(`${t.id}: early ok=${e.ok} lift=${e.s2?.liftM} inside=${e.s2?.inside} blocked=${e.s2?.blocked} | late ok=${l.ok} lift=${l.s2?.liftM} inside=${l.s2?.inside} blocked=${l.s2?.blocked}${faults.length ? ` FAULT ${faults.join('; ')}` : ''}`);
  bad += faults.length;
});
if (errors.length) {
  console.log('page errors:', errors);
  bad++;
}
console.log(bad ? `FAIL (${bad})` : 'OK');
await browser.close();
process.exit(bad ? 1 : 0);
