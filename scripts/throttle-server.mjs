#!/usr/bin/env node
// Static server for a built dist/ with a shared bandwidth cap, a per-request
// latency, gzip for text types, and exact wire counters. Workers are
// throttled too (CDP throttling only covers the page target).
//
//   node scripts/throttle-server.mjs [--dir dist] [--port 5722] [--mbps 9] [--rtt 165]
//
// GET /__stats returns { bytes, requests, byExt } since the last GET /__reset.
// --mbps 0 turns the cap off.
import { createServer } from 'node:http';
import { createReadStream, statSync, existsSync } from 'node:fs';
import { createGzip } from 'node:zlib';
import { join, extname, resolve, normalize } from 'node:path';

const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  return i > 0 ? process.argv[i + 1] : d;
};
// --profile sets the cap and latency of a named line; --mbps and --rtt still win.
//   3g 1 Mbps, 300 ms | fast4g 9 Mbps, 165 ms | wifi 30 Mbps, 20 ms | none no cap, no delay
// (offline is not a server profile: the probe uses context.setOffline)
export const PROFILES = { '3g': { mbps: 1, rtt: 300 }, fast4g: { mbps: 9, rtt: 165 }, wifi: { mbps: 30, rtt: 20 }, none: { mbps: 0, rtt: 0 } };
const PROFILE = PROFILES[arg('profile', 'fast4g')] || PROFILES.fast4g;
const DIR = resolve(arg('dir', 'dist'));
const PORT = Number(arg('port', '5722'));
const RATE = (Number(arg('mbps', String(PROFILE.mbps))) * 1e6) / 8; // bytes per second
const RTT = Number(arg('rtt', String(PROFILE.rtt)));
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.gz': 'application/octet-stream', '.bin': 'application/octet-stream', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.ico': 'image/x-icon', '.txt': 'text/plain', '.xml': 'application/xml' };
const GZIP = new Set(['.js', '.css', '.html', '.json', '.webmanifest', '.svg', '.glb', '.txt', '.xml']);
let stats = { bytes: 0, requests: 0, byExt: {}, files: {} };
let freeAt = 0; // shared line: when the next byte may leave

// delay a chunk so the shared line never exceeds RATE
const pace = (n) => {
  if (!RATE) return 0;
  const now = Date.now();
  const start = Math.max(now, freeAt);
  freeAt = start + (n / RATE) * 1000;
  return freeAt - now;
};

createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/__stats') return res.end(JSON.stringify(stats));
  if (url.pathname === '/__reset') { stats = { bytes: 0, requests: 0, byExt: {}, files: {} }; return res.end('ok'); }
  let path = normalize(decodeURIComponent(url.pathname));
  let file = join(DIR, path);
  if (!file.startsWith(DIR)) { res.statusCode = 403; return res.end(); }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  // a route without a file ending (/play) gets the shell, as the host rewrites do
  if (!existsSync(file) && !extname(file)) file = join(DIR, 'index.html');
  if (!existsSync(file)) { res.statusCode = 404; return res.end('not found'); }
  const ext = extname(file).toLowerCase();
  stats.requests++;
  const gz = GZIP.has(ext) && /gzip/.test(req.headers['accept-encoding'] || '');
  res.setHeader('Content-Type', TYPES[ext] || 'application/octet-stream');
  // as vercel.json: hashed bundles and photos are immutable; a data file asked
  // for with ?v=<hash> is immutable too (its URL changes with its content)
  res.setHeader('Cache-Control', /\/(static|assets)\//.test(file) || url.searchParams.has('v') ? 'public, max-age=31536000, immutable' : 'no-cache');
  if (/\.gz$/.test(file)) res.setHeader('Cache-Control', 'no-cache');
  if (gz) res.setHeader('Content-Encoding', 'gzip');
  const src = createReadStream(file);
  const body = gz ? src.pipe(createGzip({ level: 6 })) : src;
  res.on('close', () => body.destroy());
  // Async iteration keeps the order and ends the response after the last
  // chunk (pause/resume on a gzip stream dropped the tail of large files).
  (async () => {
    await new Promise((r) => setTimeout(r, RTT));
    try {
      for await (const chunk of body) {
        stats.bytes += chunk.length;
        stats.byExt[ext || 'none'] = (stats.byExt[ext || 'none'] || 0) + chunk.length;
        stats.files[url.pathname] = (stats.files[url.pathname] || 0) + chunk.length;
        const wait = pace(chunk.length);
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        if (res.destroyed) return;
        if (!res.write(chunk)) await new Promise((r) => res.once('drain', r));
      }
    } catch {
      // the client left or the file failed: end below
    }
    res.end();
  })();
}).listen(PORT, () => console.log(`throttle-server ${DIR} on ${PORT}: ${RATE ? (RATE * 8) / 1e6 + ' Mbps' : 'no cap'}, rtt ${RTT} ms`));
