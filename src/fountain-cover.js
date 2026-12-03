// The Natal stage stands over the Praça da República fountain (the owner's ask
// of 2026-12-02: the tree takes the fountain's place and its red drum covers
// the basin). While the dressing reports a cover (dressing.state.covers: a disc
// in scene units) over a fountain marker, this module collapses the triangles
// of that fountain in the landmark mesh (rim, water, jets, dome of spray) and
// tells life.js to stop the particle jet. Off again when the cover goes (walk
// exit, the set ends). Nothing is rebuilt: the collapsed triangles keep a
// backup of their vertices.
import { S } from './geo.js';

const MARGIN_M = 0.3; // the coping stands 0.06 m outside the basin outline
const FOUNTAIN = /^fountain-/;

// Collapse (rec.on) or restore the triangles of a non-indexed geometry whose centre is within r of (cx, cz), model-local units.
function collapse(geo, cx, cz, r, rec) {
  const pos = geo.attributes.position;
  const a = pos.array;
  if (geo.index || pos.itemSize !== 3) return; // the Kit merges to a non-indexed geometry; anything else is left alone
  if (!rec.saved) {
    rec.saved = [];
    for (let i = 0; i + 8 < a.length; i += 9) {
      const x = (a[i] + a[i + 3] + a[i + 6]) / 3, z = (a[i + 2] + a[i + 5] + a[i + 8]) / 3;
      if (Math.hypot(x - cx, z - cz) <= r) rec.saved.push([i, Array.from(a.subarray(i, i + 9))]);
    }
  }
  for (const [i, v] of rec.saved) {
    if (rec.on) for (let k = 3; k < 9; k++) a[i + k] = v[k % 3];
    else for (let k = 0; k < 9; k++) a[i + k] = v[k];
  }
  pos.needsUpdate = true;
}

// items: the landmark items (marks.items); onCover(on): the particle jet switch
export function createFountainCover({ items, onCover }) {
  const state = new Map(); // marker object -> { geo, on, saved }
  let last = null;
  return {
    sync(covers) {
      let any = false;
      for (const it of items) {
        const mesh = it.meshes?.[0];
        if (!mesh || !it.ready) continue;
        for (const o of it.points || []) {
          if (!FOUNTAIN.test(o.name)) continue;
          const wx = mesh.position.x + o.position.x, wz = mesh.position.z + o.position.z;
          const on = !!covers?.some((c) => Math.hypot(c.x - wx, c.z - wz) < c.r);
          any = any || (on && it.data.id === 'praca-republica');
          const geo = mesh.userData.lod?.full || mesh.geometry;
          let rec = state.get(o);
          if (!rec || rec.geo !== geo) { rec = { geo, on: false, saved: null }; state.set(o, rec); }
          if (rec.on === on) continue;
          rec.on = on;
          if (!on && !rec.saved) continue;
          collapse(geo, o.position.x, o.position.z, ((o.userData.r ?? 1) + MARGIN_M) * S, rec);
        }
      }
      if (any !== last) { last = any; onCover?.(any); }
    },
  };
}
