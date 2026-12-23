// The content hash of everything the precomputed tunnel cuttings depend on
// (src/network-pre.js): everything a landmark fit depends on (the pads under
// the landmarks shape the ground the network sits on: scripts/fits-hash.mjs
// covers roads.json, terrain.json, landmarks.json, cities/braga.json, the
// terrain and fit code, three.js) plus the network code. Paths and bytes, never
// mtimes, never gitignored files. The build (vite.config.js) injects it as
// __NET_V__.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fitsHash } from './fits-hash.mjs';

const FILES = ['src/road-network.js', 'src/tunnel-cuts.js', 'src/network-pre.js', 'src/rodovia-core.js'];

export function networkHash(root) {
  const h = createHash('sha1');
  h.update(fitsHash(root));
  for (const rel of FILES) {
    const p = resolve(root, rel);
    if (!existsSync(p)) continue;
    h.update(rel);
    h.update(readFileSync(p));
  }
  return h.digest('hex').slice(0, 12);
}
