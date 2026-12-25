import { remainderRings } from './remainder.mjs';

export const ROWS = { reachM: 10, depthM: 15, wholeDepthM: 19, minDepthM: 5, minFrontM: 4.5, lotMinM: 5.5, lotMaxM: 9, jumpM: 3, stepM: 0.5, plotW: 11, plotD: 12, wedge: 0.5, rowReachM: 22, rowMates: 2 };

const CELL = 40;

export const boxOf = (xy) => {
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const [x, y] of xy) {
    box.x0 = Math.min(box.x0, x);
    box.y0 = Math.min(box.y0, y);
    box.x1 = Math.max(box.x1, x);
    box.y1 = Math.max(box.y1, y);
  }
  return box;
};

export const areaOf = (xy) => {
  let sum = 0;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) sum += xy[j][0] * xy[i][1] - xy[i][0] * xy[j][1];
  return sum / 2;
};

export const centreOf = (xy) => xy.reduce((sum, p) => [sum[0] + p[0] / xy.length, sum[1] + p[1] / xy.length], [0, 0]);

export function inside(x, y, xy) {
  let odd = false;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) {
    const [ax, ay] = xy[i];
    const [bx, by] = xy[j];
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) odd = !odd;
  }
  return odd;
}

export function shapeIndex() {
  const cells = new Map();
  const span = (box) => [Math.floor(box.x0 / CELL), Math.floor(box.x1 / CELL), Math.floor(box.y0 / CELL), Math.floor(box.y1 / CELL)];
  return {
    clear: () => cells.clear(),
    add(xy) {
      const shape = { xy, box: boxOf(xy) };
      const [i0, i1, j0, j1] = span(shape.box);
      for (let i = i0; i <= i1; i++) {
        for (let j = j0; j <= j1; j++) {
          const key = `${i},${j}`;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(shape);
        }
      }
    },
    covers(x, y) {
      const near = cells.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`) || [];
      return near.some(({ xy, box }) => x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1 && inside(x, y, xy));
    },
    within(box) {
      const found = new Set();
      const [i0, i1, j0, j1] = span(box);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const shape of cells.get(`${i},${j}`) || []) found.add(shape);
      return [...found].filter(({ box: b }) => b.x0 <= box.x1 && b.x1 >= box.x0 && b.y0 <= box.y1 && b.y1 >= box.y0).map(({ xy }) => xy);
    },
  };
}

export function seeded(x, y) {
  let state = (Math.imul(Math.round(x * 10), 73856093) ^ Math.imul(Math.round(y * 10), 19349663)) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function alongLine(xy) {
  const at = [0];
  for (let i = 1; i < xy.length; i++) at.push(at[i - 1] + Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]));
  const length = at[at.length - 1];
  const point = (s) => {
    let i = 1;
    while (i < xy.length - 1 && at[i] < s) i++;
    const t = (s - at[i - 1]) / (at[i] - at[i - 1] || 1);
    return [xy[i - 1][0] + t * (xy[i][0] - xy[i - 1][0]), xy[i - 1][1] + t * (xy[i][1] - xy[i - 1][1])];
  };
  const normal = (s) => {
    const a = point(Math.max(0, s - 4));
    const b = point(Math.min(length, s + 4));
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / d, (b[0] - a[0]) / d];
  };
  return { length, point, normal };
}

const quantile = (values, q) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * q))];

function lotEdges(from, to, random) {
  const widths = [];
  let sum = 0;
  while (sum < to - from) {
    const width = ROWS.lotMinM + random() * (ROWS.lotMaxM - ROWS.lotMinM);
    widths.push(width);
    sum += width;
  }
  if (widths.length > 1 && sum - (to - from) > widths[widths.length - 1] / 2) sum -= widths.pop();
  const scale = (to - from) / sum;
  const edges = [from];
  for (const width of widths) edges.push(edges[edges.length - 1] + width * scale);
  return edges;
}

function runsOf(rays) {
  const runs = [];
  let run = [];
  for (const ray of [...rays, null]) {
    const last = run[run.length - 1];
    if (ray && (!last || Math.abs(ray.front - last.front) < ROWS.jumpM)) {
      run.push(ray);
      continue;
    }
    if (run.length > 1) runs.push(run);
    run = ray ? [ray] : [];
  }
  return runs;
}

export function frontLots({ xy, half }, free) {
  const line = alongLine(xy);
  const lots = [];
  for (const side of [1, -1]) {
    const spot = (s, d) => {
      const p = line.point(s);
      const n = line.normal(s);
      return [p[0] + side * n[0] * d, p[1] + side * n[1] * d];
    };
    const rays = [];
    for (let s = 0; s <= line.length; s += ROWS.stepM) {
      let front = null;
      let back = null;
      for (let d = half; d <= half + ROWS.reachM + ROWS.wholeDepthM; d += ROWS.stepM) {
        if (free(...spot(s, d))) {
          front ??= d;
          back = d;
        } else if (front !== null || d > half + ROWS.reachM) break;
      }
      const deep = front !== null && back - front >= ROWS.minDepthM;
      rays.push(deep ? { s, front, back: back - front > ROWS.wholeDepthM - 1 ? front + ROWS.depthM : back } : null);
    }
    for (const run of runsOf(rays)) {
      const from = run[0].s;
      const to = run[run.length - 1].s;
      if (to - from < ROWS.minFrontM) continue;
      const edges = lotEdges(from, to, seeded(...spot(from, half)));
      for (let i = 1; i < edges.length; i++) {
        const own = run.filter(({ s }) => s >= edges[i - 1] && s <= edges[i]);
        if (!own.length) continue;
        const front = quantile(own.map((r) => r.front), 0.5);
        const back = quantile(own.map((r) => r.back), 0.35);
        if (back - front < ROWS.minDepthM) continue;
        lots.push([spot(edges[i - 1], front), spot(edges[i], front), spot(edges[i], back), spot(edges[i - 1], back)]);
      }
    }
  }
  return lots.filter((lot) => isConvex(lot) && !isWedge(lot));
}

const isWedge = ([a, b, c, d]) => {
  const front = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const back = Math.hypot(d[0] - c[0], d[1] - c[1]);
  return Math.min(front, back) < ROWS.wedge * Math.max(front, back);
};

export function isConvex(xy) {
  let sign = 0;
  for (let i = 0; i < xy.length; i++) {
    const [a, b, c] = [xy[i], xy[(i + 1) % xy.length], xy[(i + 2) % xy.length]];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) < 1e-9) continue;
    if (sign && Math.sign(cross) !== sign) return false;
    sign = Math.sign(cross);
  }
  return sign !== 0;
}

const turned = (xy, angle) => {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return xy.map(([x, y]) => [x * c - y * s, x * s + y * c]);
};

export function clipToBox(xy, box) {
  let ring = xy;
  const cut = (keep, cross) => {
    const out = [];
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      if (keep(p)) out.push(p);
      if (keep(p) !== keep(q)) out.push(cross(p, q));
    });
    ring = out;
  };
  const atX = (x) => (p, q) => [x, p[1] + ((x - p[0]) / (q[0] - p[0])) * (q[1] - p[1])];
  const atY = (y) => (p, q) => [p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0]), y];
  cut((p) => p[0] >= box.x0, atX(box.x0));
  cut((p) => p[0] <= box.x1, atX(box.x1));
  cut((p) => p[1] >= box.y0, atY(box.y0));
  cut((p) => p[1] <= box.y1, atY(box.y1));
  return ring;
}

const touching = (a, b) => a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0;

export function backBuildings(outline, blockers, bearing) {
  const rings = remainderRings(turned(outline, -bearing), blockers.map((b) => turned(b, -bearing)), { margin: 1, open: 2, minArea: 45, minWidth: 5, tol: 1.6, snap: 0 });
  return rings.map((ring) => turned(ring, bearing));
}

export function backPlots(outline, blockers, bearing, seed, reach) {
  const flat = turned(outline, -bearing);
  const walls = blockers.map((b) => turned(b, -bearing)).map((xy) => ({ xy, box: boxOf(xy) }));
  const [[cx, cy]] = turned([seed], -bearing).map((p) => p.map(Math.round));
  const plots = [];
  for (let x = cx - reach; x < cx + reach; x += ROWS.plotW) {
    for (let y = cy - reach; y < cy + reach; y += ROWS.plotD) {
      const box = { x0: x, y0: y, x1: x + ROWS.plotW, y1: y + ROWS.plotD };
      const piece = clipToBox(flat, box);
      if (piece.length < 3) continue;
      const near = walls.filter((wall) => touching(wall.box, box)).map(({ xy }) => xy);
      plots.push(...remainderRings(piece, near, { margin: 0, open: 2, minArea: 30, minWidth: 4.5, tol: 1.6, snap: 0 }));
    }
  }
  return plots.map((ring) => turned(ring, bearing));
}

export function inRows(lots) {
  const at = lots.map(centreOf);
  let left = lots.map((_, i) => i);
  for (;;) {
    const kept = left.filter((i) => left.filter((j) => j !== i && Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1]) <= ROWS.rowReachM).length >= ROWS.rowMates);
    if (kept.length === left.length) return left.map((i) => lots[i]);
    left = kept;
  }
}

export const isShade = ([r, g, b]) => 0.3 * r + 0.59 * g + 0.11 * b < 92 && r <= g + 4;

export function overlapShare(xy, covers) {
  const box = boxOf(xy);
  let all = 0;
  let hit = 0;
  for (let x = box.x0 + 0.5; x < box.x1; x++) {
    for (let y = box.y0 + 0.5; y < box.y1; y++) {
      if (!inside(x, y, xy)) continue;
      all++;
      if (covers(x, y)) hit++;
    }
  }
  return all ? hit / all : 1;
}
