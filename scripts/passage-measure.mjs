// What src/buildings.js does with data/passages.json (src/passages.js), run
// on data/buildings.json in Node: how many passages cut through a drawn
// building, how many raised buildings stand on their raised floor. Shared by
// scripts/check-land.mjs and scripts/check-osm.mjs. Measure only.
import { existsSync, readFileSync } from 'node:fs';
import { ORIGIN, dataPath } from './geo-lib.mjs';
import { passagePlan, cutsOf, raisedOf } from '../src/passages.js';

export function passageTable() {
  if (!existsSync(dataPath('passages.json')) || !existsSync(dataPath('buildings.json'))) return null;
  const P = JSON.parse(readFileSync(dataPath('passages.json'), 'utf8'));
  const B = JSON.parse(readFileSync(dataPath('buildings.json'), 'utf8'));
  const kx = Math.cos((ORIGIN.lat * Math.PI) / 180) * 111320;
  const project = (lat, lon) => ({ x: ((lon - ORIGIN.lon) * kx) / 4, z: (-(lat - ORIGIN.lat) * 110574) / 4 });
  const plan = passagePlan(P, project);
  const out = {
    ways: P.passages.length,
    cutWays: 0,
    openings: 0,
    vaults: 0,
    buildings: 0,
    raised: P.raised.length,
    raisedDrawn: 0,
    gates: P.gates.map((g) => `${g.kind} ${g.name || g.id}${g.landmark ? ` (landmark ${g.landmark})` : ''}`).join('; '),
    cut: new Set(),
  };
  for (const b of B.buildings) {
    const pts = b.p.map((q) => project(q[0], q[1]));
    let a = 0, cx = 0, cz = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      a += p.x * q.z - q.x * p.z;
      cx += p.x / pts.length;
      cz += p.z / pts.length;
    }
    if (a < 0) pts.reverse();
    if (raisedOf(plan, pts, cx, cz) > 0) {
      out.raisedDrawn++;
      continue;
    }
    const holes = (b.in || []).map((r) => r.map((q) => project(q[0], q[1])));
    const c = cutsOf(plan, pts, holes);
    if (!c) continue;
    out.buildings++;
    out.openings += c.openings;
    out.vaults += c.vaults.length;
    for (const v of c.vaults) out.cut.add(v.way.id);
  }
  out.cutWays = out.cut.size;
  return out;
}
