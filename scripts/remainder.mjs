// What is left of an outline after the buildings already drawn are cut out of
// it. A Microsoft outline often covers a whole row: the two houses OSM maps
// and the six it does not. Dropping the outline as a duplicate loses the six.
// remainderRings() returns the part of it that stands clear of every drawn
// building, as simple rings. Pure, metres in and out, no dependencies.
//
// Method: a 1 m raster of the outline, minus the blockers grown by `margin`
// (ML outlines sit 1-3 m off the OSM outline of the same house), opened by
// `open` (a strip narrower than twice that is a misfit, not a house), split
// into connected pieces; each piece is traced along its cell edges and
// simplified. A piece with a hole (a drawn building inside it) is cut at the
// hole, so no ring ever covers a blocker.

function fill(mask, W, H, x0, y0, cell, xy, value) {
  const n = xy.length;
  for (let j = 0; j < H; j++) {
    const y = y0 + (j + 0.5) * cell;
    const xs = [];
    for (let a = 0, b = n - 1; a < n; b = a++) {
      const [ax, ay] = xy[a];
      const [bx, by] = xy[b];
      if (ay > y !== by > y) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] - x0) / cell - 0.5));
      const i1 = Math.min(W - 1, Math.floor((xs[k + 1] - x0) / cell - 0.5));
      for (let i = i0; i <= i1; i++) mask[j * W + i] = value;
    }
  }
}

// one step of erosion (keep = 1) or dilation (keep = 0 grows the ones);
// `diag` uses the 8 neighbours, else 4: alternating them gives an octagon
function step(src, W, H, grow, diag) {
  const out = new Uint8Array(src.length);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const k = j * W + i;
      let any = false;
      let all = true;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (!diag && di && dj) continue;
          const ii = i + di;
          const jj = j + dj;
          const v = ii >= 0 && jj >= 0 && ii < W && jj < H ? src[jj * W + ii] : 0;
          if (v) any = true;
          else all = false;
        }
      }
      out[k] = grow ? (any ? 1 : 0) : all ? 1 : 0;
    }
  }
  return out;
}
function morph(src, W, H, r, grow) {
  let m = src;
  for (let s = 0; s < r; s++) m = step(m, W, H, grow, s % 2 === 1);
  return m;
}

// The outer boundary of the 4-connected piece `id` in `lab`, along the cell
// edges, counter-clockwise in grid coordinates (corner points).
function traceOuter(lab, W, H, id, si, sj) {
  const at = (i, j) => i >= 0 && j >= 0 && i < W && j < H && lab[j * W + i] === id;
  // start: the lowest-row, then leftmost cell; walk with the piece on the left
  const pts = [];
  let x = si;
  let y = sj;
  let dx = 1;
  let dy = 0;
  const x0 = x;
  const y0 = y;
  let guard = 4 * (W + 2) * (H + 2);
  do {
    pts.push([x, y]);
    // cells round the corner (x, y), relative to the heading
    const ahead = (ddx, ddy) => {
      // the cell left-ahead and right-ahead of an edge leaving (x, y) along (ddx, ddy)
      const lx = ddx === 1 ? x : ddx === -1 ? x - 1 : ddy === 1 ? x - 1 : x;
      const ly = ddy === 1 ? y : ddy === -1 ? y - 1 : ddx === 1 ? y : y - 1;
      const rx = ddx === 1 ? x : ddx === -1 ? x - 1 : ddy === 1 ? x : x - 1;
      const ry = ddy === 1 ? y : ddy === -1 ? y - 1 : ddx === 1 ? y - 1 : y;
      return [at(lx, ly), at(rx, ry)];
    };
    // prefer a left turn, then straight, then right: where two cells touch
    // only at a corner the walk stays with its own cell (4-connectivity)
    const turns = [
      [-dy, dx],
      [dx, dy],
      [dy, -dx],
      [-dx, -dy],
    ];
    let moved = false;
    for (const [tx, ty] of turns) {
      const [l, r] = ahead(tx, ty);
      if (l && !r) {
        dx = tx;
        dy = ty;
        x += dx;
        y += dy;
        moved = true;
        break;
      }
    }
    if (!moved) break;
  } while ((x !== x0 || y !== y0) && guard-- > 0);
  return pts;
}

function ringAreaXY(xy) {
  let a = 0;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) a += xy[j][0] * xy[i][1] - xy[i][0] * xy[j][1];
  return a / 2;
}

function segDist(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
function dp(pts, tol) {
  if (pts.length <= 2) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop();
    let max = 0;
    let idx = -1;
    for (let k = i + 1; k < j; k++) {
      const d = segDist(pts[k], pts[i], pts[j]);
      if (d > max) {
        max = d;
        idx = k;
      }
    }
    if (max > tol && idx > 0) {
      keep[idx] = 1;
      stack.push([i, idx], [idx, j]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}
// closed ring: split at the point farthest from the first, simplify both halves
function simplifyClosed(pts, tol) {
  if (pts.length <= 4) return pts.slice();
  let far = 0;
  let fd = -1;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]);
    if (d > fd) {
      fd = d;
      far = i;
    }
  }
  const a = dp(pts.slice(0, far + 1), tol);
  const b = dp([...pts.slice(far), pts[0]], tol);
  return [...a, ...b.slice(1, -1)];
}

/**
 * @param {number[][]} xy        the outline, metres
 * @param {number[][][]} blockers outlines already drawn, metres
 * @returns {number[][][]} rings in metres, each clear of every blocker
 */
export function remainderRings(xy, blockers, { cell = 1, margin = 2, open = 2, minArea = 100, minWidth = 5, tol = 1.2, snap = 1.5 } = {}) {
  let bx0 = Infinity;
  let by0 = Infinity;
  let bx1 = -Infinity;
  let by1 = -Infinity;
  for (const [x, y] of xy) {
    if (x < bx0) bx0 = x;
    if (x > bx1) bx1 = x;
    if (y < by0) by0 = y;
    if (y > by1) by1 = y;
  }
  const pad = margin + open + 2;
  const x0 = Math.floor(bx0 / cell) * cell - pad * cell;
  const y0 = Math.floor(by0 / cell) * cell - pad * cell;
  const W = Math.ceil((bx1 - x0) / cell) + pad;
  const H = Math.ceil((by1 - y0) / cell) + pad;
  if (W * H > 4e6) return [];
  const mask = new Uint8Array(W * H);
  fill(mask, W, H, x0, y0, cell, xy, 1);
  let block = new Uint8Array(W * H);
  for (const b of blockers) fill(block, W, H, x0, y0, cell, b, 1);
  block = morph(block, W, H, Math.round(margin / cell), true);
  let free = new Uint8Array(W * H);
  for (let k = 0; k < free.length; k++) free[k] = mask[k] && !block[k] ? 1 : 0;
  // opening: what survives an erosion, grown back, inside the free cells
  const r = Math.round(open / cell);
  const opened = morph(morph(free, W, H, r, false), W, H, r, true);
  for (let k = 0; k < free.length; k++) free[k] = free[k] && opened[k] ? 1 : 0;

  // a hole in a piece is a blocker standing inside it: cut a slot from the
  // hole to the outside (straight down), so the outer ring goes round it
  const outside = new Uint8Array(W * H);
  const stack = [];
  const seed = (i, j) => {
    const k = j * W + i;
    if (!free[k] && !outside[k]) {
      outside[k] = 1;
      stack.push(k);
    }
  };
  for (let i = 0; i < W; i++) {
    seed(i, 0);
    seed(i, H - 1);
  }
  for (let j = 0; j < H; j++) {
    seed(0, j);
    seed(W - 1, j);
  }
  const flood = () => {
    while (stack.length) {
      const k = stack.pop();
      const i = k % W;
      const j = (k - i) / W;
      if (i > 0) seed(i - 1, j);
      if (i < W - 1) seed(i + 1, j);
      if (j > 0) seed(i, j - 1);
      if (j < H - 1) seed(i, j + 1);
    }
  };
  flood();
  for (let j = 1; j < H - 1; j++) {
    for (let i = 1; i < W - 1; i++) {
      if (free[j * W + i] || outside[j * W + i]) continue;
      // an enclosed hole cell: open a 2-cell slot down to the outside
      for (let jj = j; jj >= 0 && !outside[jj * W + i]; jj--) {
        free[jj * W + i] = 0;
        if (i + 1 < W) free[jj * W + i + 1] = 0;
      }
      seed(i, j);
      for (let jj = j; jj >= 0; jj--) {
        seed(i, jj);
        if (i + 1 < W) seed(i + 1, jj);
      }
      flood();
    }
  }

  // pieces
  const lab = new Int32Array(W * H);
  const rings = [];
  let id = 0;
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const k0 = j * W + i;
      if (!free[k0] || lab[k0]) continue;
      id++;
      let n = 0;
      const st = [k0];
      lab[k0] = id;
      while (st.length) {
        const k = st.pop();
        n++;
        const ci = k % W;
        const cj = (k - ci) / W;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ii = ci + di;
          const jj = cj + dj;
          if (ii < 0 || jj < 0 || ii >= W || jj >= H) continue;
          const kk = jj * W + ii;
          if (free[kk] && !lab[kk]) {
            lab[kk] = id;
            st.push(kk);
          }
        }
      }
      if (n * cell * cell < minArea) continue;
      // (i, j) is the first cell in scan order: its lower-left corner is on the outer boundary
      const corners = traceOuter(lab, W, H, id, i, j);
      if (corners.length < 4) continue;
      let ring = simplifyClosed(corners.map(([cx, cy]) => [x0 + cx * cell, y0 + cy * cell]), tol);
      // snap to the outline's own corners, so a kept wall keeps its line
      ring = ring.map((p) => {
        let best = null;
        let bd = snap;
        for (const q of xy) {
          const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
          if (d < bd) {
            bd = d;
            best = q;
          }
        }
        return best ? [best[0], best[1]] : p;
      });
      ring = ring.filter((p, a) => {
        const q = ring[(a + 1) % ring.length];
        return p[0] !== q[0] || p[1] !== q[1];
      });
      if (ring.length < 3) continue;
      const a = Math.abs(ringAreaXY(ring));
      if (a < minArea) continue;
      // a long thin strip is the misfit between two outlines, not a house
      let per = 0;
      for (let q = 0; q < ring.length; q++) {
        const b = ring[(q + 1) % ring.length];
        per += Math.hypot(b[0] - ring[q][0], b[1] - ring[q][1]);
      }
      if ((2 * a) / per < minWidth / 2) continue;
      rings.push(ring);
    }
  }
  return rings;
}
