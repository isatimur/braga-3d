import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { OPENING, SKIES } from '../src/home/home-core.js';

const OUT = resolve(import.meta.dirname, '../src/home/pictures');
const [base = 'http://localhost:4391/', only = SKIES.join(',')] = process.argv.slice(2);
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE).href);

const VIEW = { width: 640, height: 932 };
const HEIGHT = 1400;
const QUALITY = 0.72;
const CLOCK = { morning: '08:00', day: '14:00', sunset: '20:15', night: '23:00' };
const HIDE = '#app > :not(#scene), body > :not(#app) { visibility: hidden !important; }';

const encode = (page, png) => page.evaluate(async ([data, height, quality]) => {
  const image = new Image();
  image.src = `data:image/png;base64,${data}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.height = height;
  canvas.width = Math.round((image.width * height) / image.height);
  const pen = canvas.getContext('2d');
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/webp', quality).split(',')[1];
}, [png.toString('base64'), HEIGHT, QUALITY]);

async function shoot(sky) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=metal', '--mute-audio'] });
  try {
    const page = await (await browser.newContext({ viewport: VIEW, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage();
    await page.goto(`${base}?intro=0&lang=en&weather=clear&quality=ultra&now=2026-05-13T${CLOCK[sky]}:00#live=0&time=${sky}&season=summer`, { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__braga?.ready === true, null, { timeout: 90000 });
    await page.addStyleTag({ content: HIDE });
    await page.evaluate(({ eye, look }) => {
      const { rig, scene } = window.__braga;
      const point = rig.controls.target;
      scene.getObjectByName('pins').visible = false;
      rig.flyTo(point.clone().set(...eye), point.clone().set(...look), 0.05);
    }, OPENING);
    await page.waitForTimeout(6000);
    const picture = Buffer.from(await encode(page, await page.screenshot({ type: 'png' })), 'base64');
    writeFileSync(resolve(OUT, `${sky}.webp`), picture);
    console.log(sky, `${Math.round(picture.length / 1024)} KB`);
  } finally {
    await browser.close();
  }
}

mkdirSync(OUT, { recursive: true });
const wanted = only.split(',');
for (let i = 0; i < wanted.length; i += 2) await Promise.all(wanted.slice(i, i + 2).map(shoot));
