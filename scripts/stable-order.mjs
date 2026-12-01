// Keep a rebuilt list in the order of the list it replaces. The app seeds
// the look of a tile building (facade, roof) with its index in the tile
// (src/tile-worker.js: seedBase + i), so a refresh must not shift the
// buildings that did not change. Pure, no dependencies.
//
// stableOrder(prev, next, { near }) -> { order, kept, changed, added, moved, gone }
//   prev, next   [{ key, x, y }]: key is the geometry (equal key = the same
//                building), x/y a centre in any metric unit
//   order        order[i] = the index in `next` of the record that goes to
//                place i of the new list
// Rules, in this order:
//   1. a record whose key the old list has keeps that place;
//   2. a new record takes the place of a vanished one within `near` (a
//      redrawn outline: nearest first), then any other free place;
//   3. the rest of the new records go last;
//   4. free places left over (more gone than new) are closed with records
//      from the end of the list. Only these move.
export function stableOrder(prev, next, { near = 30 } = {}) {
  const places = new Map(); // key -> free old places with that key
  prev.forEach((p, i) => {
    const a = places.get(p.key);
    if (a) a.push(i);
    else places.set(p.key, [i]);
  });
  const at = new Array(prev.length).fill(-1);
  const rest = [];
  let kept = 0;
  next.forEach((n, j) => {
    const a = places.get(n.key);
    if (a?.length) {
      at[a.shift()] = j;
      kept++;
    } else rest.push(j);
  });
  const holes = [];
  for (let i = 0; i < at.length; i++) if (at[i] < 0) holes.push(i);
  const gone = holes.length;
  // 2a. redrawn outlines: the nearest pairs first
  const pairs = [];
  for (const j of rest) {
    for (const i of holes) {
      const d = Math.hypot(next[j].x - prev[i].x, next[j].y - prev[i].y);
      if (d <= near) pairs.push([d, i, j]);
    }
  }
  pairs.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  const placed = new Set();
  let changed = 0;
  for (const [, i, j] of pairs) {
    if (at[i] >= 0 || placed.has(j)) continue;
    at[i] = j;
    placed.add(j);
    changed++;
  }
  // 2b. any other free place, 3. the end
  const free = holes.filter((i) => at[i] < 0);
  let added = 0;
  for (const j of rest) {
    if (placed.has(j)) continue;
    added++;
    if (free.length) at[free.shift()] = j;
    else at.push(j);
  }
  // 4. close what is still free from the end
  let moved = 0;
  for (;;) {
    while (at.length && at.at(-1) < 0) at.pop();
    const i = at.indexOf(-1);
    if (i < 0) break;
    at[i] = at.pop();
    moved++;
  }
  return { order: at, kept, changed, added, moved, gone: gone - changed };
}

// Facade seeds of the OSM building file (fetch-buildings.mjs, src/buildings.js
// seedOf): a building the written file has keeps its seed, a new one takes a
// seed after the largest written one, in list order.
//
// stableSeeds(prevDoc, recs, pOf = r => r.b.p) -> recs
//   prevDoc  { gaps, buildings: [{ p }] }: the written file. The seed of
//            written record i is i plus the gaps at or below it.
//   recs     [{ b: { p }, sd, ... }] in list order
//   returns  a new array sorted by seed; every record has rec.sd set
// Records with one ring take the written seeds of that ring in file order.
// Without a prevDoc the records keep their sd and their order.
export function stableSeeds(prevDoc, recs, pOf = (r) => r.b.p) {
  if (!prevDoc?.buildings) return recs;
  const gaps = Array.isArray(prevDoc.gaps) ? prevDoc.gaps : [];
  const seeds = new Map(); // ring JSON -> written seeds, file order
  let gi = 0;
  let max = -1;
  prevDoc.buildings.forEach((b, i) => {
    while (gi < gaps.length && gaps[gi] <= i + gi) gi++;
    const sd = i + gi;
    const k = JSON.stringify(b.p);
    const a = seeds.get(k);
    if (a) a.push(sd);
    else seeds.set(k, [sd]);
    if (sd > max) max = sd;
  });
  const fresh = [];
  for (const r of recs) {
    const a = seeds.get(JSON.stringify(pOf(r)));
    if (a?.length) r.sd = a.shift();
    else fresh.push(r);
  }
  for (const r of fresh) r.sd = ++max;
  return [...recs].sort((a, b) => a.sd - b.sd);
}
