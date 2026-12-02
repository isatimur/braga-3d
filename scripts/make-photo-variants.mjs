// Makes assets/img/<name>.sm.webp for every assets/img/*.jpg: 480 px wide, quality
// 70 and lower until the file is at most 60 KB. The variants are committed, like
// the originals. A source hash in assets/img/sm-manifest.json says which files are
// up to date, so a plain checkout (new mtimes) rebuilds nothing.
//
//   node scripts/make-photo-variants.mjs            make what is stale
//   node scripts/make-photo-variants.mjs --check    exit 1 when anything is stale
//   node scripts/make-photo-variants.mjs --force    make all
//
// Encoder: sharp when installed, else cwebp (brew install webp). With neither, the
// script warns and leaves the committed variants alone (--check still fails).
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { smallVariantUrl, SMALL_MAX_WIDTH, SMALL_MAX_BYTES } from '../src/photo-variant.js';

const ROOT = resolve(import.meta.dirname, '..');
const DIR = join(ROOT, 'assets/img');
const MANIFEST = join(DIR, 'sm-manifest.json');
const QUALITIES = [70, 62, 54, 46, 38, 30];
const args = new Set(process.argv.slice(2));

const sha = (p) => createHash('sha1').update(readFileSync(p)).digest('hex').slice(0, 16);
// bump when width, quality or encoder settings change: every file turns stale
const RECIPE = `w${SMALL_MAX_WIDTH}-q${QUALITIES[0]}-b${SMALL_MAX_BYTES}`;

async function getEncoder() {
  try {
    const { default: sharp } = await import('sharp');
    return {
      name: 'sharp',
      encode: (src, out, q) => sharp(src).rotate().resize({ width: SMALL_MAX_WIDTH, withoutEnlargement: true })
        .webp({ quality: q, effort: 6 }).toFile(out),
    };
  } catch { /* not installed */ }
  try {
    execFileSync('cwebp', ['-version'], { stdio: 'ignore' });
    return {
      name: 'cwebp',
      encode: async (src, out, q) => {
        // cwebp reads JPEG and ignores EXIF orientation: the sources carry none (checked 2026-12-02)
        execFileSync('cwebp', ['-quiet', '-q', String(q), '-m', '6', '-mt', '-resize', String(SMALL_MAX_WIDTH), '0', src, '-o', out]);
      },
    };
  } catch { /* not installed */ }
  return null;
}

const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {};
const sources = readdirSync(DIR).filter((f) => /\.jpe?g$/i.test(f)).sort();
const stale = sources.filter((f) => {
  const out = join(DIR, smallVariantUrl(f));
  return args.has('--force') || !existsSync(out) || manifest[f] !== `${RECIPE}:${sha(join(DIR, f))}`;
});

if (!stale.length) {
  console.log(`photo variants: ${sources.length} up to date`);
  process.exit(0);
}
if (args.has('--check')) {
  console.error(`photo variants: ${stale.length} stale or missing, run: node scripts/make-photo-variants.mjs\n  ${stale.slice(0, 8).join('\n  ')}`);
  process.exit(1);
}
const enc = await getEncoder();
if (!enc) {
  console.warn(`photo variants: ${stale.length} stale, but neither sharp nor cwebp is installed; keeping the committed files`);
  process.exit(0);
}

const tmp = mkdtempSync(join(tmpdir(), 'photo-sm-'));
let bytes = 0, over = 0;
try {
  for (const f of stale) {
    const src = join(DIR, f), out = join(DIR, smallVariantUrl(f)), t = join(tmp, 'o.webp');
    for (const q of QUALITIES) {
      await enc.encode(src, t, q);
      if (statSync(t).size <= SMALL_MAX_BYTES) break;
    }
    if (statSync(t).size > SMALL_MAX_BYTES) { over++; console.warn(`  over ${SMALL_MAX_BYTES} B at lowest quality: ${f} (${statSync(t).size} B)`); }
    copyFileSync(t, out);
    bytes += statSync(out).size;
    manifest[f] = `${RECIPE}:${sha(src)}`;
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
const sorted = Object.fromEntries(Object.entries(manifest).filter(([k]) => sources.includes(k)).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(MANIFEST, `${JSON.stringify(sorted, null, 1)}\n`);
console.log(`photo variants: made ${stale.length} with ${enc.name}, ${(bytes / 1048576).toFixed(2)} MB, ${over} over the cap`);
