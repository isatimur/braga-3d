import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const DEV_SERVER = process.env.BRAGA_URL || 'http://localhost:5173';
const OUT = join(import.meta.dirname, '..', 'assets', 'characters', 'portraits');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
page.on('pageerror', (e) => console.error(e.message));
await page.goto(`${DEV_SERVER}/scripts/hero-portraits.html`);
await page.waitForFunction(() => document.title === 'ready', null, { timeout: 90000 });
mkdirSync(OUT, { recursive: true });
for (const [id, picture] of Object.entries(await page.evaluate(() => window.portraits))) {
  const bytes = Buffer.from(picture.split(',')[1], 'base64');
  writeFileSync(join(OUT, `${id}.webp`), bytes);
  console.log(`${id} ${bytes.length} bytes`);
}
await browser.close();
