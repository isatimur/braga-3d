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
const DIR = resolve(arg('dir', 'dist'));
const PORT = Number(arg('port', '5722'));
const RATE = (Number(arg('mbps', '9')) * 1e6) / 8; // bytes per second
const RTT = Number(arg('rtt', '165'));
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.gz': 'application/octet-stream', '.bin': 'application/octet-stream', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.ico': 'image/x-icon', '.txt': 'text/plain', '.xml': 'application/xml' };
const GZIP = new Set(['.js', '.css', '.html', '.json', '.webmanifest', '.svg', '.glb', '.txt', '.xml']);
let stats = { bytes: 0, requests: 0, byExt: {} };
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
  if (url.pathname === '/__reset') { stats = { bytes: 0, requests: 0, byExt: {} }; return res.end('ok'); }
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
  res.setHeader('Cache-Control', /\/static\//.test(file) ? 'public, max-age=31536000, immutable' : 'no-cache');
  if (/\.gz$/.test(file)) res.setHeader('Cache-Control', 'no-cache');
  if (gz) res.setHeader('Content-Encoding', 'gzip');
  const src = createReadStream(file);
  const body = gz ? src.pipe(createGzip({ level: 6 })) : src;
  setTimeout(() => {
    body.on('data', (chunk) => {
      body.pause();
      stats.bytes += chunk.length;
      stats.byExt[ext || 'none'] = (stats.byExt[ext || 'none'] || 0) + chunk.length;
      setTimeout(() => {
        if (res.write(chunk)) body.resume();
        else res.once('drain', () => body.resume());
      }, pace(chunk.length));
    });
    body.on('end', () => res.end());
    body.on('error', () => res.end());
  }, RTT);
  res.on('close', () => body.destroy());
}).listen(PORT, () => console.log(`throttle-server ${DIR} on ${PORT}: ${RATE ? (RATE * 8) / 1e6 + ' Mbps' : 'no cap'}, rtt ${RTT} ms`));
