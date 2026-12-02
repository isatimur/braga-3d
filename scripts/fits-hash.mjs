// The content hash of everything a landmark fit depends on (src/fit-pre.js):
// the data it reads, the model builders, the fit and the terrain code. The
// build (vite.config.js) injects it as __FITS_V__; scripts/precompute-fits.mjs
// writes it into data/landmark-fits.json. The app uses the file only when the
// two match. Paths and bytes, never mtimes.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const FILES = [
  'data/landmarks.json',
  'data/footprints.json',
  'data/terrain.json',
  'data/dimensions.json',
  'data/roads.json',
  'cities/braga.json',
  'src/fit.js',
  'src/fit-pre.js',
  'src/models.js',
  'src/geo.js',
  'src/terrain.js',
  // not package.json: its scripts change often and do not affect a fit; the
  // installed three.js version is hashed below
];
const DIRS = ['src/models'];

export function fitsHash(root) {
  const h = createHash('sha1');
  const take = (rel) => {
    const p = resolve(root, rel);
    if (!existsSync(p)) return;
    h.update(rel);
    h.update(readFileSync(p));
  };
  const walk = (rel) => {
    const dir = resolve(root, rel);
    if (!existsSync(dir)) return;
    for (const name of readdirSync(dir).sort()) {
      const r = join(rel, name);
      if (statSync(resolve(root, r)).isDirectory()) walk(r);
      // index.<city>.js is another city's model list (e.g. a local, gitignored
      // Guimarães fork): not a Braga fit input, and absent on CI
      else if (name.endsWith('.js') && !/^index\.[a-z-]+\.js$/.test(name)) take(r);
    }
  };
  for (const f of FILES) take(f);
  for (const d of DIRS) walk(d);
  // the installed three.js: the builders call its geometry classes
  const three = resolve(root, 'node_modules/three/package.json');
  if (existsSync(three)) h.update(JSON.parse(readFileSync(three, 'utf8')).version);
  return h.digest('hex').slice(0, 12);
}
