// App Store screenshots of the phone build: 6.9" iPhone, 1320 x 2868 (440 x 956 points at 3x).
//   PLAYWRIGHT_CORE=.../playwright-core/index.mjs node app/store-shots.mjs http://localhost:5731/ app/store
// Walk scenes use the frame of the Praça da República site (natal/republica in data/dressing.json):
// origin [41.551283, -8.422872], heading 82 deg, dx and dz in metres. `tree` stands `dist` m from the
// tree at bearing `bear` and faces it; `pos`/`face` stand at a point and face another. ONLY=<name> runs one.
import { pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE).href);
const [BASE, DIR = 'app/store'] = process.argv.slice(2);
mkdirSync(DIR, { recursive: true });

const NATAL = { time: 'night', clock: '2026-12-15T19:30:00+00:00', qs: '&play3=dress&now=2026-12-15T19:30' };
const DAY = { time: 'day', clock: '2026-05-13T17:30:00+01:00', qs: '' };
const SCENES = [
  { name: 'natal-night', ...NATAL, tree: { dist: 40, bear: 60 } },
  { name: 'tunnel-night', ...NATAL, pos: [-10, 40], face: [-6, 170] },
  { name: 'praca-day', ...DAY, tree: { dist: 40, bear: 300 } },
  { name: 'map-day', ...DAY, map: true },
];
const ONLY = process.env.ONLY;

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist'] });
let n = 0;
for (const s of SCENES) {
  n++;
  if (ONLY && s.name !== ONLY) continue;
  const ctx = await browser.newContext({ viewport: { width: 440, height: 956 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await page.clock.setFixedTime(new Date(s.clock));
  const url = s.map
    ? `${BASE}?intro=0&lang=en#time=${s.time}&weather=clear&live=0`
    : `${BASE}play?intro=0&lang=en${s.qs}#walk&time=${s.time}&weather=clear&live=0`;
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction('window.__braga?.ready === true', null, { timeout: 300000, polling: 200 });
  if (!s.map) {
    await page.waitForFunction('(window.__braga.walk.state?.lanes ?? 1) > 0', null, { timeout: 300000, polling: 200 });
    const r = await page.evaluate((s) => {
      const B = window.__braga, h = 82 * Math.PI / 180, S = 1 / B.projection.metresPerUnit;
      const site = ([dx, dz]) => {
        const east = dz * Math.sin(h) + dx * Math.cos(h), north = dz * Math.cos(h) - dx * Math.sin(h);
        return B.project(41.551283 + north / 110574, -8.422872 + east / (Math.cos(41.551283 * Math.PI / 180) * 111320));
      };
      const look = (a, f) => B.walk.turn(Math.atan2(f.x - a.x, -(f.z - a.z)), 0.1);
      if (s.tree) {
        const t = site([-12.66, -16.22]), a = s.tree.bear * Math.PI / 180;
        for (let d = s.tree.dist; d < s.tree.dist + 20; d += 2) {
          const p = { x: t.x + Math.sin(a) * d * S, z: t.z - Math.cos(a) * d * S };
          if (B.walk.teleport(p.x, p.z) !== false) { look(p, t); return d; }
        }
        return 'refused';
      }
      const p = site(s.pos), f = site(s.face);
      const ok = B.walk.teleport(p.x, p.z);
      look(p, f);
      return ok === false ? 'refused' : 'ok';
    }, s);
    console.log(s.name, 'stand', r);
  }
  await page.evaluate(async () => { const B = window.__braga; const t = performance.now(); while (performance.now() - t < 20000) { await new Promise((r) => setTimeout(r, 500)); if ((B.tiles?.stats?.pending ?? 0) === 0 && performance.now() - t > 6000) break; } });
  const out = `${DIR}/${n}-${s.name}.png`;
  await page.screenshot({ path: out });
  console.log(out, 'errors', JSON.stringify(errs));
  await ctx.close();
}
await browser.close();
