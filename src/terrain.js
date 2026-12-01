// Real terrain from data/terrain.json (EU-DEM 25 m via OpenTopoData,
// resampled to a regular lat/lon grid, rows south to north). DOM-free, so
// node scripts can import it.
//
// heightAt(x, z) is the one height function of the scene: world units,
// 0 at the terrain height of the projection origin (the city centre).
// It is the height of the drawn ground: the smoothed DEM with "pads" (flat
// or profiled patches under landmarks, so a stadium cut into a hillside or a
// church on a terrace stands on level ground), read on the triangles of the
// ground mesh. Roads, routes, buildings and landmarks all read this same
// function, so they lie on the ground you see. dataAt is the DEM read
// bilinearly with pads: the data value, for elevation figures.

export const VERTICAL_EXAGGERATION = 1.0;

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// Half width of the ground mesh, world units.
export const GROUND_HALF = 6000;

// Grid lines along one axis: `subOf(cell)` lines per DEM cell over the DEM,
// then coarser and coarser out to +-half, where the fog hides the edge.
function axisLines(a0, a1, cells, subOf, half) {
  const out = [];
  const cell = (a1 - a0) / cells;
  const first = cell / subOf(0);
  const last = cell / subOf(cells - 1);
  for (let s = first * 2, a = a0 - first * 2; a > -half; s *= 1.6, a -= s) out.unshift(a);
  out.unshift(-half);
  for (let c = 0; c < cells; c++) {
    const n = subOf(c);
    for (let k = 0; k < n; k++) out.push(a0 + (c + k / n) * cell);
  }
  out.push(a1);
  for (let s = last * 2, a = a1 + last * 2; a < half; s *= 1.6, a += s) out.push(a);
  out.push(half);
  return out;
}

// Grid lines plus dense lines every `step` over each [a, b] span (walk
// districts): ascending, without near duplicates.
function withDetail(lines, spans) {
  if (!spans.length) return lines;
  const all = lines.slice();
  for (const [a, b, step] of spans) for (let v = a; v <= b + 1e-9; v += step) all.push(v);
  all.sort((p, q) => p - q);
  const out = [all[0]];
  for (let i = 1; i < all.length; i++) if (all[i] - out[out.length - 1] > 1e-4) out.push(all[i]);
  return out;
}

// Index of the grid interval that holds v (arr ascending).
// A bucket table (4 buckets per node, kept on the array) gives the start
// index; the nodes are strictly ascending, so a short scan finishes the job.
// Same result as the binary search it replaces: heightAt is the hottest call
// of the boot (roads, buildings, nature, ground AO).
export function interval(arr, v) {
  const hi = arr.length - 2;
  if (v <= arr[0]) return 0;
  if (v >= arr[hi]) return hi;
  let lut = arr.__lut;
  if (!lut) {
    const n = arr.length;
    const k = 4 * n;
    const x0 = arr[0];
    const inv = k / (arr[n - 1] - x0);
    const tab = new Int32Array(k + 1);
    let i = 0;
    for (let b = 0; b <= k; b++) {
      const xb = x0 + b / inv;
      while (i < hi && arr[i + 1] <= xb) i++;
      tab[b] = i;
    }
    lut = arr.__lut = { x0, inv, tab };
  }
  let i = lut.tab[((v - lut.x0) * lut.inv) | 0];
  while (i < hi && arr[i + 1] <= v) i++;
  return i;
}

// data: parsed terrain.json or null (flat fallback).
// toMetres(lat, lon) -> {x, z} local metres (z = south); S: world units per metre.
export function createTerrain(data, toMetres, S, { exaggeration = VERTICAL_EXAGGERATION, scarp = null, walkDistricts = [] } = {}) {
  // Walk districts (cities/<id>.json walk_districts: s, w, n, e, stepM): the
  // ground mesh gets a grid line every stepM there, so the drawn ground (and
  // heightAt, which reads it) follows the smooth surface under each street
  // instead of 30 m facets. A paved town has no microrelief: it fades out
  // over FADE around each district.
  const districts = (walkDistricts || []).map((d) => {
    const a = toMetres(d.s, d.w);
    const b = toMetres(d.n, d.e);
    return { x0: Math.min(a.x, b.x) * S, x1: Math.max(a.x, b.x) * S, z0: Math.min(a.z, b.z) * S, z1: Math.max(a.z, b.z) * S, step: (d.stepM || 2) * S };
  });
  const FADE = 10; // world units (40 m)
  const paved = (x, z) => {
    let w = 1;
    for (const d of districts) {
      const dx = Math.max(d.x0 - x, 0, x - d.x1);
      const dz = Math.max(d.z0 - z, 0, z - d.z1);
      w = Math.min(w, Math.hypot(dx, dz) / FADE);
    }
    return smooth(w);
  };
  const ok = data && Array.isArray(data.heights) && data.cols > 1 && data.rows > 1 && data.heights.length === data.cols * data.rows;
  if (data && !ok) console.warn('[braga] terrain.json is malformed; using flat ground');

  const cols = ok ? data.cols : 2;
  const rows = ok ? data.rows : 2;
  const H = ok ? Float32Array.from(data.heights) : new Float32Array(4);
  // grid corners in metres: west/east x, south/north z (z grows to the south)
  const sw = ok ? toMetres(data.bbox.s, data.bbox.w) : { x: -1, z: 1 };
  const ne = ok ? toMetres(data.bbox.n, data.bbox.e) : { x: 1, z: -1 };
  const x0 = sw.x;
  const x1 = ne.x;
  const zS = sw.z;
  const zN = ne.z;

  // Mean height of the border cells: outside the grid the ground eases
  // toward it, so the clamped edge profile does not run out as ridges.
  let rim = 0;
  let rimN = 0;
  for (let c = 0; c < cols; c++) {
    rim += H[c] + H[(rows - 1) * cols + c];
    rimN += 2;
  }
  for (let r = 0; r < rows; r++) {
    rim += H[r * cols] + H[r * cols + cols - 1];
    rimN += 2;
  }
  rim /= rimN;
  const RIM_FADE_M = 2000;

  // Raw DEM height in metres above sea level, at local metres. Outside the
  // grid there is no data: the edge profile is averaged over a window that
  // widens with the distance (no ridges running out from the edge), then
  // eases toward the rim mean.
  function rawMetres(mx, mz) {
    const ox = mx < x0 ? x0 - mx : mx > x1 ? mx - x1 : 0;
    const oz = mz > zS ? mz - zS : mz < zN ? zN - mz : 0;
    if (!ox && !oz) return gridMetres(mx, mz);
    const d = Math.hypot(ox, oz);
    const cx = mx < x0 ? x0 : mx > x1 ? x1 : mx;
    const cz = mz > zS ? zS : mz < zN ? zN : mz;
    const w = d * 0.8;
    let h = 0;
    for (let k = -2; k <= 2; k++) {
      // spread along the edge the point lies beyond (both for corners)
      h += gridMetres(ox ? cx : cx + (k * w) / 2, oz ? cz : cz + (k * w) / 2);
    }
    h /= 5;
    return h + (rim - h) * smooth(d / RIM_FADE_M);
  }

  function gridMetres(mx, mz) {
    let fc = ((mx - x0) / (x1 - x0)) * (cols - 1);
    let fr = ((zS - mz) / (zS - zN)) * (rows - 1);
    fc = fc < 0 ? 0 : fc > cols - 1 ? cols - 1 : fc;
    fr = fr < 0 ? 0 : fr > rows - 1 ? rows - 1 : fr;
    const c0 = Math.min(cols - 2, Math.floor(fc));
    const r0 = Math.min(rows - 2, Math.floor(fr));
    const tc = fc - c0;
    const tr = fr - r0;
    const i = r0 * cols + c0;
    const a = H[i] + (H[i + 1] - H[i]) * tc;
    const b = H[i + cols] + (H[i + cols + 1] - H[i + cols]) * tc;
    return a + (b - a) * tr;
  }

  // Smooth counterpart of gridMetres for the rendered mesh: Catmull-Rom over
  // the 4 x 4 DEM neighbourhood, so it rounds cell edges and ridges while
  // passing exactly through every lattice sample. heightAt (bilinear) is left
  // untouched, so draped objects keep their datum.
  const nodeAt = (r, c) => {
    r = r < 0 ? 0 : r > rows - 1 ? rows - 1 : r;
    c = c < 0 ? 0 : c > cols - 1 ? cols - 1 : c;
    return H[r * cols + c];
  };
  const cr = (p0, p1, p2, p3, t) =>
    p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  function gridSmooth(mx, mz) {
    let fc = ((mx - x0) / (x1 - x0)) * (cols - 1);
    let fr = ((zS - mz) / (zS - zN)) * (rows - 1);
    fc = fc < 0 ? 0 : fc > cols - 1 ? cols - 1 : fc;
    fr = fr < 0 ? 0 : fr > rows - 1 ? rows - 1 : fr;
    const c0 = Math.min(cols - 2, Math.floor(fc));
    const r0 = Math.min(rows - 2, Math.floor(fr));
    const tc = fc - c0;
    const tr = fr - r0;
    const a = cr(nodeAt(r0 - 1, c0 - 1), nodeAt(r0 - 1, c0), nodeAt(r0 - 1, c0 + 1), nodeAt(r0 - 1, c0 + 2), tc);
    const b = cr(nodeAt(r0, c0 - 1), nodeAt(r0, c0), nodeAt(r0, c0 + 1), nodeAt(r0, c0 + 2), tc);
    const c = cr(nodeAt(r0 + 1, c0 - 1), nodeAt(r0 + 1, c0), nodeAt(r0 + 1, c0 + 1), nodeAt(r0 + 1, c0 + 2), tc);
    const d = cr(nodeAt(r0 + 2, c0 - 1), nodeAt(r0 + 2, c0), nodeAt(r0 + 2, c0 + 1), nodeAt(r0 + 2, c0 + 2), tc);
    return cr(a, b, c, d, tr);
  }

  // Same edge treatment as rawMetres, but over the smooth grid: outside the
  // DEM the rendered mesh keeps the windowed edge profile and the rim fade,
  // so the smooth and bilinear surfaces only part inside the data.
  function rawSmoothMetres(mx, mz) {
    const ox = mx < x0 ? x0 - mx : mx > x1 ? mx - x1 : 0;
    const oz = mz > zS ? mz - zS : mz < zN ? zN - mz : 0;
    if (!ox && !oz) return gridSmooth(mx, mz);
    const d = Math.hypot(ox, oz);
    const cx = mx < x0 ? x0 : mx > x1 ? x1 : mx;
    const cz = mz > zS ? zS : mz < zN ? zN : mz;
    const w = d * 0.8;
    let h = 0;
    for (let j = -2; j <= 2; j++) {
      h += gridSmooth(ox ? cx : cx + (j * w) / 2, oz ? cz : cz + (j * w) / 2);
    }
    h /= 5;
    return h + (rim - h) * smooth(d / RIM_FADE_M);
  }

  // Datum: the DEM height at the origin becomes y = 0.
  const datum = ok ? rawMetres(0, 0) : 0;
  const k = S * exaggeration;

  // Raw world height, no pads.
  const rawAt = (x, z) => (rawMetres(x / S, z / S) - datum) * k;
  // Smooth raw world height, no pads (the rendered mesh's base surface).
  const rawSmoothAt = (x, z) => (rawSmoothMetres(x / S, z / S) - datum) * k;

  // Pads, in world units. Each: centre (cx, cz), unit long axis (ux, uz),
  // half extents (hu along, hv across), falloff distance, and either a
  // constant height `y` or a profile `yAt(u, v, x, z)` in local pad coords.
  const pads = [];
  function addPad(p) {
    const pad = { ...p, r: Math.hypot(p.hu, p.hv) + p.fall };
    pads.push(pad);
    // heightAt reads the padded mesh again, but only where the pad reaches:
    // a node's height reads applyPads at the node and 8 units around it
    // (slopeOf), so a node farther than r + 9 from the centre keeps its
    // value. The rest of the city need not be sampled twice.
    if (meshH) {
      const { xs, zs } = groundAxes();
      const nx = xs.length;
      const reach = pad.r + 9;
      const r2 = reach * reach;
      const lower = (arr, v) => {
        let lo = 0;
        let hi = arr.length - 1;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (arr[mid] < v) lo = mid + 1;
          else hi = mid;
        }
        return lo;
      };
      const i0 = Math.max(0, lower(xs, pad.cx - reach) - 1);
      const i1 = Math.min(nx - 1, lower(xs, pad.cx + reach) + 1);
      const j0 = Math.max(0, lower(zs, pad.cz - reach) - 1);
      const j1 = Math.min(zs.length - 1, lower(zs, pad.cz + reach) + 1);
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const dx = xs[i] - pad.cx;
          const dz = zs[j] - pad.cz;
          if (dx * dx + dz * dz <= r2) meshH[j * nx + i] = NaN;
        }
      }
    }
    return pad;
  }

  // The landmark pad blend, shared by heightAt (the data datum) and the
  // rendered mesh, so a terraced landmark stays level on both.
  function applyPads(h, x, z) {
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      const dx = x - p.cx;
      const dz = z - p.cz;
      if (dx * dx + dz * dz > p.r * p.r) continue;
      const u = dx * p.ux + dz * p.uz;
      const v = -dx * p.uz + dz * p.ux;
      const ou = Math.abs(u) - p.hu;
      const ov = Math.abs(v) - p.hv;
      const d = Math.hypot(ou > 0 ? ou : 0, ov > 0 ? ov : 0);
      if (d >= p.fall) continue;
      const w = 1 - smooth(d / p.fall);
      const target = p.yAt ? p.yAt(u, v, x, z) : p.y;
      h += (target - h) * w;
    }
    return h;
  }

  // The DEM read bilinearly, with pads: the data value, not the drawn ground.
  function dataAt(x, z) {
    return applyPads(rawAt(x, z), x, z);
  }

  // Terrain extent in world units, for the ground mesh, the haze wall and
  // the fly-mode walls. The grid now reaches past the core to the streamed
  // tiles (data/tiles); `core` is the original 90 x 60 grid inside it: the
  // area of roads.json, buildings.json and nature.json. With an old core-only
  // file `core` equals `bounds`.
  const bounds = { x0: x0 * S, x1: x1 * S, zN: zN * S, zS: zS * S, cols, rows };
  let core = bounds;
  if (ok && data.core?.bbox) {
    const c = data.core;
    const csw = toMetres(c.bbox.s, c.bbox.w);
    const cne = toMetres(c.bbox.n, c.bbox.e);
    core = { x0: csw.x * S, x1: cne.x * S, zN: cne.z * S, zS: csw.z * S, cols: c.cols, rows: c.rows, c0: c.c0, r0: c.r0 };
  }

  // ---- rendered-mesh relief ----------------------------------------------
  // All of this displaces only the drawn ground, never heightAt. It is zero
  // on the DEM lattice nodes (so the samples keep their data value and the
  // shadow proxy stays exact) and inside the OSM core, where buildings and
  // roads drape to heightAt and must not be left in the air.

  // hash / value noise, deterministic in world coords so the tile worker
  // (src/tile-worker.js) builds the identical surface.
  const hash2 = (i, j) => {
    let n = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263)) | 0;
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return (n >>> 8) / 16777216;
  };
  const vnoise = (x, z) => {
    const i = Math.floor(x);
    const j = Math.floor(z);
    const tx = x - i;
    const tz = z - j;
    const sx = tx * tx * (3 - 2 * tx);
    const sz = tz * tz * (3 - 2 * tz);
    const a = hash2(i, j);
    const b = hash2(i + 1, j);
    const c = hash2(i, j + 1);
    const d = hash2(i + 1, j + 1);
    const ab = a + (b - a) * sx;
    const cd = c + (d - c) * sx;
    return ab + (cd - ab) * sz;
  };

  const cellX = (x1 - x0) / (cols - 1);
  const cellZ = (zS - zN) / (rows - 1);
  const rIn = (mx, mz) => (mx - x0) / cellX;
  const rInZ = (mx, mz) => (zS - mz) / cellZ;
  // 1 at a DEM cell centre, 0 on every lattice line: keeps the samples exact.
  const latticeWeight = (mx, mz) => {
    if (mx < x0 || mx > x1 || mz > zS || mz < zN) return 0;
    const fx = rIn(mx, mz) % 1;
    const fz = rInZ(mx, mz) % 1;
    return Math.sin(Math.PI * fx) * Math.sin(Math.PI * fz);
  };
  // hillside microrelief: a metre or two of coherent bumps, slope-scaled and
  // faded out across the built core so draped objects are never lifted.
  const CORE_FADE = 220; // world units
  const coreMask = (x, z) => {
    const dx = Math.max(core.x0 - x, x - core.x1, 0);
    const dz = Math.max(core.zN - z, z - core.zS, 0);
    return smooth(Math.hypot(dx, dz) / CORE_FADE);
  };
  const reliefNoise = (mx, mz) =>
    (vnoise(mx * 0.014, mz * 0.014) - 0.5) * 0.62 +
    (vnoise(mx * 0.031 + 13.7, mz * 0.031 - 7.3) - 0.5) * 0.28 +
    (vnoise(mx * 0.062 - 41.1, mz * 0.062 + 23.9) - 0.5) * 0.1;

  // Optional scarp: steep, rocky faces and a faint terrace staircase on high
  // ground (Guimarães' Penha). Off for Braga: pass { scarp: { minM, fadeM,
  // terraceM } } to createTerrain to turn it on for a city that has such a hill.
  function scarpAt(mx, mz, slope) {
    if (!scarp) return 0;
    const elev = rawSmoothMetres(mx, mz);
    const high = smooth((elev - scarp.minM) / scarp.fadeM);
    if (high <= 0) return 0;
    const rock = (vnoise(mx * 0.05 + 5.1, mz * 0.05 - 2.7) - 0.5) * 2.5;
    const terr = Math.round(elev / scarp.terraceM) * scarp.terraceM - elev;
    return (rock + terr * 0.7) * high * Math.min(1, slope * 4.5);
  }

  function slopeOf(at, x, z) {
    const d = 8;
    return Math.hypot((at(x + d, z) - at(x - d, z)) / (2 * d), (at(x, z + d) - at(x, z - d)) / (2 * d));
  }

  // Rendered height (world units): smooth base + pads, then microrelief and
  // Penha detail, both in metres.
  function groundMeshAt(x, z) {
    const base = applyPads(rawSmoothAt(x, z), x, z);
    const mx = x / S;
    const mz = z / S;
    const w = latticeWeight(mx, mz) * coreMask(x, z) * paved(x, z);
    if (w <= 0) return base;
    const slope = slopeOf((px, pz) => applyPads(rawSmoothAt(px, pz), px, pz), x, z);
    const sf = smooth((slope - 0.05) / 0.17);
    if (sf <= 0) return base;
    const micro = reliefNoise(mx, mz) * 2.0 * sf;
    return base + (micro + scarpAt(mx, mz, slope)) * w * k;
  }

  // Same, without pads: the tile worker's ground (streamed tiles have no pads).
  function groundMeshRawAt(x, z) {
    const base = rawSmoothAt(x, z);
    const mx = x / S;
    const mz = z / S;
    const w = latticeWeight(mx, mz) * coreMask(x, z) * paved(x, z);
    if (w <= 0) return base;
    const slope = slopeOf(rawSmoothAt, x, z);
    const sf = smooth((slope - 0.05) / 0.17);
    if (sf <= 0) return base;
    const micro = reliefNoise(mx, mz) * 2.0 * sf;
    return base + (micro + scarpAt(mx, mz, slope)) * w * k;
  }

  // The ground's grid lines (world units, both ascending): 4 x 4 quads per DEM
  // cell over the core, where the city stands and the draped lines need them;
  // one quad per cell over the rest of the DEM (the streamed surroundings,
  // src/tiles.js); coarser beyond. The tile worker drapes the streamed tiles
  // on exactly these triangles, so nothing floats or sinks.
  let axes = null;
  function groundAxes() {
    if (axes) return axes;
    const b = bounds;
    const c = core;
    const wide = c && c !== b && Number.isInteger(c.c0);
    // columns west to east; rows: z runs north to south, the DEM rows south to north
    const subX = wide ? (i) => (i >= c.c0 && i < c.c0 + c.cols - 1 ? 4 : 1) : () => 4;
    const subZ = wide ? (j) => {
      const r = b.rows - 2 - j; // the DEM cell row (its south node) of z cell j
      return r >= c.r0 && r < c.r0 + c.rows - 1 ? 4 : 1;
    } : () => 4;
    axes = {
      xs: withDetail(axisLines(b.x0, b.x1, b.cols - 1, subX, GROUND_HALF), districts.map((d) => [d.x0, d.x1, d.step])),
      zs: withDetail(axisLines(b.zN, b.zS, b.rows - 1, subZ, GROUND_HALF), districts.map((d) => [d.z0, d.z1, d.step])),
    };
    return axes;
  }

  // heightAt: the height of the drawn ground, read on the same triangles the
  // ground mesh draws (src/scene.js createGround: vertices at the grid lines,
  // each quad split along its (x1, z0)-(x0, z1) diagonal). A road, a house or
  // a walker placed at heightAt therefore lies on the ground you see, never
  // under it and never in the air. Vertex heights are filled on first use and
  // dropped when a pad is added.
  let meshH = null;
  function heightAt(x, z) {
    const { xs, zs } = groundAxes();
    const nx = xs.length;
    if (!meshH) meshH = new Float32Array(nx * zs.length).fill(NaN);
    const i = interval(xs, x);
    const j = interval(zs, z);
    const at = (ii, jj) => {
      const n = jj * nx + ii;
      let h = meshH[n];
      if (h !== h) h = meshH[n] = groundMeshAt(xs[ii], zs[jj]);
      return h;
    };
    let u = (x - xs[i]) / (xs[i + 1] - xs[i]);
    let v = (z - zs[j]) / (zs[j + 1] - zs[j]);
    u = u < 0 ? 0 : u > 1 ? 1 : u;
    v = v < 0 ? 0 : v > 1 ? 1 : v;
    const a = at(i, j);
    const b = at(i + 1, j);
    const c = at(i, j + 1);
    const d = at(i + 1, j + 1);
    if (u + v <= 1) return a + (b - a) * u + (c - a) * v;
    return d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }

  // Inside a walk district every paving layer (street ribbons, squares,
  // frontage, the town plate) drapes on heightAt at each vertex, at one shared
  // lift, so overlapping layers coincide instead of stepping. The test rides
  // on heightAt, which every builder already receives.
  heightAt.inWalkDistrict = (x, z) => districts.some((d) => x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1);

  // heightAt as it was before any pad: the ground a landmark model is fitted
  // on. A model built after the pads exist (the boot builds the far ones late)
  // must see the same ground as one built before, so the fit reads this. Own
  // cache, never dropped.
  let rawH = null;
  function heightAtNoPads(x, z) {
    const { xs, zs } = groundAxes();
    const nx = xs.length;
    if (!rawH) rawH = new Float32Array(nx * zs.length).fill(NaN);
    const i = interval(xs, x);
    const j = interval(zs, z);
    const at = (ii, jj) => {
      const n = jj * nx + ii;
      let h = rawH[n];
      if (h !== h) h = rawH[n] = groundMeshRawAt(xs[ii], zs[jj]);
      return h;
    };
    let u = (x - xs[i]) / (xs[i + 1] - xs[i]);
    let v = (z - zs[j]) / (zs[j + 1] - zs[j]);
    u = u < 0 ? 0 : u > 1 ? 1 : u;
    v = v < 0 ? 0 : v > 1 ? 1 : v;
    const a = at(i, j);
    const b = at(i + 1, j);
    const c = at(i, j + 1);
    const d = at(i + 1, j + 1);
    if (u + v <= 1) return a + (b - a) * u + (c - a) * v;
    return d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  heightAtNoPads.inWalkDistrict = heightAt.inWalkDistrict;

  return {
    ok,
    heightAt,
    heightAtNoPads,
    dataAt,
    groundAxes,
    rawAt,
    rawSmoothAt,
    groundMeshAt,
    groundMeshRawAt,
    rawMetres,
    addPad,
    pads,
    bounds,
    core,
    // the raw grid, for the tile worker (src/tile-worker.js), which drapes
    // the streamed tiles on the same ground
    grid: ok ? { bbox: data.bbox, cols, rows, heights: H, core: data.core || null } : null,
    walkDistricts: walkDistricts || [],
    datum,
    // metres above sea level at a world point (with pads)
    elevationAt: (x, z) => dataAt(x, z) / k + datum,
    minM: ok ? data.min_m : 0,
    maxM: ok ? data.max_m : 0,
    source: ok ? data.source : 'flat',
  };
}
