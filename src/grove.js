import { lcg } from './stone-data.js';

export const CLUMP_FLOATS = 9;

export function insideRings(x, z, rings) {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i];
      const b = ring[j];
      if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
    }
  }
  return inside;
}

export function createSiteMask({ x0, z0, x1, z1 }, cell) {
  const cols = Math.max(1, Math.ceil((x1 - x0) / cell));
  const rows = Math.max(1, Math.ceil((z1 - z0) / cell));
  const taken = new Uint8Array(cols * rows);
  const col = (x) => Math.floor((x - x0) / cell);
  const row = (z) => Math.floor((z - z0) / cell);
  const mark = (x, z) => {
    const c = col(x);
    const r = row(z);
    if (c >= 0 && r >= 0 && c < cols && r < rows) taken[r * cols + c] = 1;
  };
  const eachCell = (minX, minZ, maxX, maxZ, visit) => {
    for (let r = Math.max(0, row(minZ)); r <= Math.min(rows - 1, row(maxZ)); r++) {
      for (let c = Math.max(0, col(minX)); c <= Math.min(cols - 1, col(maxX)); c++) {
        visit(x0 + (c + 0.5) * cell, z0 + (r + 0.5) * cell, r * cols + c);
      }
    }
  };

  function stampSegment(a, b, halfWidth) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lengthSq = dx * dx + dz * dz || 1;
    const reach = Math.max(halfWidth, cell * 0.71);
    eachCell(Math.min(a.x, b.x) - reach, Math.min(a.z, b.z) - reach, Math.max(a.x, b.x) + reach, Math.max(a.z, b.z) + reach, (x, z, i) => {
      const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / lengthSq));
      if (Math.hypot(x - a.x - dx * t, z - a.z - dz * t) <= reach) taken[i] = 1;
    });
  }

  function stampTriangle(ax, az, bx, bz, cx, cz) {
    mark(ax, az);
    mark(bx, bz);
    mark(cx, cz);
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(area) < 1e-9) return;
    eachCell(Math.min(ax, bx, cx), Math.min(az, bz, cz), Math.max(ax, bx, cx), Math.max(az, bz, cz), (x, z, i) => {
      const u = ((bx - x) * (cz - z) - (cx - x) * (bz - z)) / area;
      const v = ((cx - x) * (az - z) - (ax - x) * (cz - z)) / area;
      if (u >= 0 && v >= 0 && u + v <= 1) taken[i] = 1;
    });
  }

  return {
    stampLine(points, width) {
      for (let i = 1; i < points.length; i++) stampSegment(points[i - 1], points[i], width / 2);
    },
    stampPolygon(ring, margin = 0) {
      const xs = ring.map((p) => p.x);
      const zs = ring.map((p) => p.z);
      eachCell(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), (x, z, i) => {
        if (insideRings(x, z, [ring])) taken[i] = 1;
      });
      for (let i = 0; i < ring.length; i++) stampSegment(ring[i], ring[(i + 1) % ring.length], margin);
    },
    stampModel(positions, index, offset) {
      const corners = index ? index.length : positions.length / 3;
      const vertex = (i) => (index ? index[i] : i) * 3;
      for (let i = 0; i + 2 < corners; i += 3) {
        const a = vertex(i);
        const b = vertex(i + 1);
        const c = vertex(i + 2);
        stampTriangle(
          positions[a] + offset.x, positions[a + 2] + offset.z,
          positions[b] + offset.x, positions[b + 2] + offset.z,
          positions[c] + offset.x, positions[c + 2] + offset.z,
        );
      }
    },
    isFree(x, z, clearance = 0) {
      if (x - clearance < x0 || z - clearance < z0 || x + clearance > x1 || z + clearance > z1) return false;
      let free = true;
      eachCell(x - clearance, z - clearance, x + clearance, z + clearance, (cx, cz, i) => {
        if (taken[i] && Math.hypot(cx - x, cz - z) <= clearance + cell * 0.71) free = false;
      });
      return free;
    },
  };
}

function pickByShare(shares, total, roll) {
  let left = roll * total;
  for (const entry of shares) {
    left -= entry.share;
    if (left < 0) return entry;
  }
  return shares[shares.length - 1];
}

export function plantGrove({ mask, woods, centre, radius, spacing, cap, species, heightAt, seed = 1, unitsPerMetre }) {
  const random = lcg(seed);
  const total = species.reduce((sum, entry) => sum + entry.share, 0);
  const clumps = [];
  const steps = Math.floor(radius / spacing);
  for (let i = -steps; i <= steps; i++) {
    for (let j = -steps; j <= steps; j++) {
      const x = centre.x + (i + (random() - 0.5) * 0.8) * spacing;
      const z = centre.z + (j + (random() - 0.5) * 0.8) * spacing;
      const kind = pickByShare(species, total, random());
      const height = (kind.metres[0] + random() * (kind.metres[1] - kind.metres[0])) * unitsPerMetre;
      const looks = [random() * Math.PI * 2, random() * Math.PI * 2, random(), random()];
      const distance = Math.hypot(x - centre.x, z - centre.z);
      if (distance > radius) continue;
      if (!woods.some((rings) => insideRings(x, z, rings))) continue;
      if (!mask.isFree(x, z, height * kind.reach)) continue;
      clumps.push({ distance, row: [x, heightAt(x, z) - Math.min(0.35, height * 0.12), z, height, kind.id, ...looks] });
    }
  }
  clumps.sort((a, b) => a.distance - b.distance);
  return Float32Array.from(clumps.slice(0, cap).flatMap((clump) => clump.row));
}
