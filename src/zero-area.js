import * as THREE from 'three';

const SMALLEST = 1e-12;

export function dropZeroAreaTriangles(g) {
  if (g.index || g.userData.trimmed) return g;
  g.userData.trimmed = true;
  const P = g.attributes.position.array;
  const nT = Math.floor(P.length / 9);
  const keep = new Uint8Array(nT);
  let kept = 0;
  for (let t = 0; t < nT; t++) {
    const o = t * 9;
    const ux = P[o + 3] - P[o], uy = P[o + 4] - P[o + 1], uz = P[o + 5] - P[o + 2];
    const vx = P[o + 6] - P[o], vy = P[o + 7] - P[o + 1], vz = P[o + 8] - P[o + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * cx + cy * cy + cz * cz >= SMALLEST) {
      keep[t] = 1;
      kept++;
    }
  }
  if (kept === nT || Object.values(g.attributes).some((a) => a.isInterleavedBufferAttribute)) return g;
  for (const [name, a] of Object.entries(g.attributes)) {
    const k = a.itemSize * 3;
    const out = new a.array.constructor(kept * k);
    for (let t = 0, j = 0; t < nT; t++) {
      if (!keep[t]) continue;
      out.set(a.array.subarray(t * k, t * k + k), j);
      j += k;
    }
    g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize, a.normalized));
  }
  return g;
}
