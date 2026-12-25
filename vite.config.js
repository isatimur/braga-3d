import { defineConfig } from 'vite';
import { cpSync, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { dropTrialData, withoutTrials } from './scripts/app-trials.mjs';
import { fitsHash } from './scripts/fits-hash.mjs';
import { networkHash } from './scripts/network-hash.mjs';
import { writePackManifest, classify, mb } from './scripts/pack-manifest.mjs';

// One content hash of data/ and cities/ (paths and bytes, never mtimes). The app
// adds it to every data URL as ?v=<hash> (src/version.js), so a data file is
// cached for good until the data changes, and the service worker can key its
// data cache on the URL. Dev builds skip it.
function dataVersion(root) {
  const h = createHash('sha1');
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const name of readdirSync(dir).sort()) {
      if (name === '.cache' || name.startsWith('.')) continue;
      const p = resolve(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else {
        h.update(p.slice(root.length));
        h.update(readFileSync(p));
      }
    }
  };
  walk(resolve(root, 'data'));
  walk(resolve(root, 'cities'));
  return h.digest('hex').slice(0, 10);
}

// In dev, Vite serves /data, /assets and /cities straight from the project
// root. For the build, copy them into dist/ when they exist. The bundle goes
// to dist/static so it never collides with assets/img from the data
// pipeline. cities/<id>.json is the per-city config src/city.js fetches;
// VITE_CITY=<id> at build time pins the city (one Vercel project per city).
const ROOT = import.meta.dirname;

// Exercise the same server handler locally; Vercel owns it in production.
function localNews() {
  return {
    name: 'local-news',
    configureServer(server) {
      server.middlewares.use('/api/news', async (req, res) => {
        const { default: handler } = await import('./api/news.js');
        const url = new URL(req.url, 'http://localhost');
        await handler({ method: req.method, query: Object.fromEntries(url.searchParams) }, {
          setHeader: (name, value) => res.setHeader(name, value),
          status(code) { res.statusCode = code; return this; },
          json(value) { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(value)); },
        });
      });
    },
  };
}

// City ids this deploy serves. Build: VITE_CITIES (comma list), else
// VITE_CITY, else braga. Dev: every cities/*.json, so forks can be tried
// locally. src/city.js and api/_city.js apply the same list.
function knownCities(mode) {
  const env = process.env.VITE_CITIES || process.env.VITE_CITY;
  if (env) return env.split(',').map((s) => s.trim()).filter(Boolean);
  if (mode === 'development' && existsSync(resolve(ROOT, 'cities'))) {
    return readdirSync(resolve(ROOT, 'cities')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
  }
  return ['braga'];
}

function copyRuntimeData(known, phone = false) {
  let outDir = 'dist';
  return {
    name: 'copy-runtime-data',
    apply: 'build',
    configResolved(cfg) {
      outDir = cfg.build.outDir;
    },
    closeBundle() {
      for (const dir of ['data', 'assets', 'cities']) {
        const src = resolve(ROOT, dir);
        if (!existsSync(src)) {
          console.warn(`[copy-runtime-data] ${dir}/ not found, skipped (app will use placeholders)`);
          continue;
        }
        cpSync(src, resolve(ROOT, outDir, dir), {
          recursive: true,
          dereference: true,
          // cities/ ships only the configs of the cities in this deploy.
          filter: (p) => {
            if (p.includes('/.cache')) return false;
            // the phone build (dist-phone/, the iOS app) carries the core pack only;
            // the ring tiles and the photos download in the app
            if (phone && statSync(p).isFile() && classify(`${dir}/${p.slice(src.length + 1)}`) !== 'core') return false;
            if (dir !== 'cities' || p === src) return true;
            return known.some((id) => p === resolve(src, `${id}.json`));
          },
        });
        console.log(`[copy-runtime-data] copied ${dir}/ -> ${outDir}/${dir}/`);
      }
      if (phone) dropTrialData(resolve(ROOT, outDir));
    },
  };
}

// After the copy: list what the city needs offline, with sizes and content
// hashes (scripts/pack-manifest.mjs). The page and the service worker read it.
function packManifest(dataV) {
  let outDir = 'dist';
  return {
    name: 'pack-manifest',
    apply: 'build',
    configResolved(cfg) {
      outDir = cfg.build.outDir;
    },
    closeBundle() {
      const m = writePackManifest(resolve(ROOT, outDir), { dataV });
      console.log(`[pack-manifest] ${m.version}: ` + Object.entries(m.packs).map(([n, p]) => `${n} ${mb(p.bytes)} MB`).join(', '));
    },
  };
}

export default defineConfig(({ mode }) => {
  const phone = mode === 'phone'; // npm run build:phone -> dist-phone/ for the native shell (braga-3d-app)
  const known = knownCities(mode);
  return {
    base: './',
    publicDir: 'public',
    // __FITS_V__: the hash the precomputed landmark fits must carry (src/fit-pre.js)
    define: { __KNOWN_CITIES__: JSON.stringify(known), __DATA_V__: JSON.stringify(mode === 'development' ? '' : dataVersion(ROOT)), __FITS_V__: JSON.stringify(fitsHash(ROOT)), __NET_V__: JSON.stringify(networkHash(ROOT)) },
    build: {
      rollupOptions: { input: { map: resolve(ROOT, 'index.html'), ...(known.includes('braga') && { mariaLuisa: resolve(ROOT, 'maria-luisa/index.html'), ...(!phone && { globe: resolve(ROOT, 'globe/index.html') }) }) } },
      assetsDir: 'static',
      outDir: phone ? 'dist-phone' : 'dist',
      chunkSizeWarningLimit: 1200,
    },
    plugins: [
      // the native shell draws the page under the status bar: ask for the insets (env(safe-area-inset-*))
      phone && { name: 'phone-viewport', transformIndexHtml: (html) => html.replace('initial-scale=1.0"', 'initial-scale=1.0, viewport-fit=cover"') },
      phone && withoutTrials(),
      copyRuntimeData(known, phone), packManifest(mode === 'development' ? '' : dataVersion(ROOT)), localNews()],
  };
});
