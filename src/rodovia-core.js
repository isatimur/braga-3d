export const ORIGIN = { lat: 41.55375, lon: -8.40262 };

export const OUTLINE = [
  [-163, 38], [-156, 33], [124, -121], [131, -119], [135, -116], [176, -42], [184, -29], [187, -20],
  [163, 2], [142, 30], [101, 52], [30, 76], [-4, 100], [-25, 131], [-50, 152], [-88, 176], [-118, 209],
  [-150, 238], [-182, 270], [-212, 302], [-237, 330], [-256, 312], [-263, 272], [-272, 232], [-260, 226],
  [-258, 196], [-238, 186], [-128, 138], [-124, 134], [-161, 52],
];

const SLOPE_X = 0.00619;
const SLOPE_Z = -0.00104;
const FLOOR_M = -12.04;
const PAD_DROP_M = 0.1;
const PAD_MARGIN_M = 4;
const PAD_FALL_M = 60;
const CUT_STEP_M = 2;

export const floorAt = (mx, mz) => SLOPE_X * mx + SLOPE_Z * mz + FLOOR_M;

export function insidePolygon(polygon, x, z) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, zi] = polygon[i], [xj, zj] = polygon[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export const inOutline = (mx, mz) => insidePolygon(OUTLINE, mx, mz);

function edgeDistance(polygon, x, z) {
  let best = Infinity;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, az] = polygon[j], [bx, bz] = polygon[i];
    const dx = bx - ax, dz = bz - az;
    const k = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * k, z - az - dz * k));
  }
  return best;
}

export function createZone(project, S) {
  const o = project(ORIGIN.lat, ORIGIN.lon);
  const toWorld = (mx, mz) => ({ x: o.x + mx * S, z: o.z + mz * S });
  const toPark = (x, z) => ({ x: (x - o.x) / S, z: (z - o.z) / S });

  const along = Math.atan2(-154, 280);
  const ux = Math.cos(along), uz = Math.sin(along);
  const us = OUTLINE.map(([x, z]) => x * ux + z * uz);
  const vs = OUTLINE.map(([x, z]) => -x * uz + z * ux);
  const u0 = Math.min(...us) - PAD_MARGIN_M, u1 = Math.max(...us) + PAD_MARGIN_M;
  const v0 = Math.min(...vs) - PAD_MARGIN_M, v1 = Math.max(...vs) + PAD_MARGIN_M;
  const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  const centre = toWorld(cu * ux - cv * uz, cu * uz + cv * ux);

  return {
    origin: o,
    S,
    toWorld,
    toPark,
    outline: OUTLINE.map(([x, z]) => toWorld(x, z)),
    floorY: (mx, mz) => floorAt(mx, mz) * S,
    contains: (x, z) => {
      const p = toPark(x, z);
      return inOutline(p.x, p.z);
    },
    distanceM: (x, z) => {
      const p = toPark(x, z);
      return inOutline(p.x, p.z) ? 0 : edgeDistance(OUTLINE, p.x, p.z);
    },
    pad: {
      cx: centre.x,
      cz: centre.z,
      ux,
      uz,
      hu: ((u1 - u0) / 2) * S,
      hv: ((v1 - v0) / 2) * S,
      fall: PAD_FALL_M * S,
      yAt: (u, v, x, z) => {
        const p = toPark(x, z);
        return (floorAt(p.x, p.z) - PAD_DROP_M) * S;
      },
    },
  };
}

function outsidePieces(points, inside, metresBetween) {
  const pieces = [];
  let piece = [];
  const close = () => {
    if (piece.length > 1) pieces.push(piece);
    piece = [];
  };
  points.forEach((point, i) => {
    if (i) {
      const from = points[i - 1];
      const steps = Math.max(1, Math.ceil(metresBetween(from, point) / CUT_STEP_M));
      let was = inside(from);
      let last = from;
      for (let k = 1; k < steps; k++) {
        const at = [from[0] + ((point[0] - from[0]) * k) / steps, from[1] + ((point[1] - from[1]) * k) / steps];
        const now = inside(at);
        if (now && !was) {
          piece.push(last);
          close();
        } else if (!now && was) piece.push(at);
        was = now;
        last = at;
      }
      if (inside(point) && !was) {
        piece.push(last);
        close();
      }
    }
    if (!inside(point)) piece.push(point);
  });
  close();
  return pieces;
}

function decodeWall(record, origin) {
  const points = [];
  let x = 0, y = 0;
  for (let i = 3; i + 1 < record.length; i += 2) {
    x += record[i];
    y += record[i + 1];
    points.push([origin.lat + y / 1e6, origin.lon + x / 1e6]);
  }
  return points;
}

function zoneTests(zone, project) {
  const inside = ([lat, lon]) => {
    const w = project(lat, lon);
    return zone.contains(w.x, w.z);
  };
  return {
    inside,
    outside: (point) => !inside(point),
    mostlyInside: (points) => points.filter(inside).length * 2 >= points.length,
    middleInside: (ring) => inside([0, 1].map((k) => ring.reduce((sum, p) => sum + p[k], 0) / ring.length)),
  };
}

export function clearStreetscape(street, zone, project) {
  const { outside, mostlyInside, middleInside } = zoneTests(zone, project);
  const out = { ...street };
  if (street.areas) out.areas = street.areas.filter((a) => !middleInside(a.r));
  if (street.rows) out.rows = street.rows.filter((row) => !mostlyInside(row));
  for (const kind of ['trees', 'lamps', 'benches', 'bollards']) if (street[kind]) out[kind] = street[kind].filter(outside);
  return out;
}

export function clearCity(loaded, zone, project) {
  const { inside, outside, mostlyInside, middleInside } = zoneTests(zone, project);
  const metresBetween = (a, b) => {
    const p = project(a[0], a[1]), q = project(b[0], b[1]);
    return Math.hypot(p.x - q.x, p.z - q.z) / zone.S;
  };
  const out = { ...loaded };

  if (loaded.roads) {
    const features = loaded.roads.features.flatMap((f) => {
      if (f.kind === 'foot') return mostlyInside(f.pts) ? [] : [f];
      if (f.kind !== 'water') return f.pts.every(inside) ? [] : [f];
      if (!f.pts.some(inside)) return [f];
      return outsidePieces(f.pts, inside, metresBetween).map((pts) => ({ ...f, pts, j: undefined }));
    });
    out.roads = { ...loaded.roads, features };
  }
  if (loaded.nature) {
    out.nature = {
      ...loaded.nature,
      areas: (loaded.nature.areas || []).filter((a) => !middleInside(a.r[0])),
      lines: (loaded.nature.lines || []).flatMap((l) => (l.p.some(inside) ? outsidePieces(l.p, inside, metresBetween).map((p) => ({ ...l, p })) : [l])),
    };
  }
  if (loaded.walls?.walls) {
    out.walls = { ...loaded.walls, walls: loaded.walls.walls.filter((w) => !mostlyInside(decodeWall(w, loaded.walls.origin))) };
  }
  if (loaded.structures?.items) {
    const o = loaded.structures.origin;
    out.structures = { ...loaded.structures, items: loaded.structures.items.filter(([, dlat, dlon]) => outside([o.lat + dlat / 1e6, o.lon + dlon / 1e6])) };
  }
  return out;
}
