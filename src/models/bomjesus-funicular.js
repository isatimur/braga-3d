import { centroid, clean, edges } from './geom.js';

const MIDDLE_LINE = [[-30.5, 77.35], [-34.5, 147.45], [-35.3, 160.4], [-43.8, 313.9]];
const SAMPLE_M = 4;
const STEEPEST = 0.75;
const BED = { width: 6.2, depth: 3.4, clear: 1 };
const RAILS = [-2.2, -1, 1, 2.2];
const LOWER_HEIGHT = 6;
const BELL_SPOT = [-35.2, 78.4];
const FORECOURT = { reach: 5, footing: 9.5 };

export function bedLine(ground) {
  const level = (x, z) => Math.max(...[-4.6, -1.6, 1.6, 4.6].map((side) => ground(x + side, z))) + BED.clear;
  const line = [];
  for (let i = 1; i < MIDDLE_LINE.length; i++) {
    const [x0, z0] = MIDDLE_LINE[i - 1];
    const [x1, z1] = MIDDLE_LINE[i];
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / SAMPLE_M);
    for (let j = i === 1 ? 0 : 1; j <= n; j++) {
      const x = x0 + ((x1 - x0) * j) / n;
      const z = z0 + ((z1 - z0) * j) / n;
      const above = line.at(-1);
      const y = above ? Math.max(level(x, z), above[1] - STEEPEST * (z - above[2])) : level(x, z);
      line.push([x, y, z]);
    }
  }
  for (let i = line.length - 2; i >= 0; i--) line[i][1] = Math.max(line[i][1], line[i + 1][1]);
  return line;
}

export function withoutStraightPoints(line, tolerance) {
  const from = line[0];
  const to = line.at(-1);
  let worst = 0;
  let at = 0;
  for (let i = 1; i < line.length - 1; i++) {
    const t = (line[i][2] - from[2]) / (to[2] - from[2]);
    const off = Math.max(...[0, 1].map((axis) => Math.abs(line[i][axis] - from[axis] - (to[axis] - from[axis]) * t)));
    if (off > worst) [worst, at] = [off, i];
  }
  if (worst <= tolerance) return [from, to];
  return [...withoutStraightPoints(line.slice(0, at + 1), tolerance).slice(0, -1), ...withoutStraightPoints(line.slice(at), tolerance)];
}

const raised = ([x, y, z], side, up) => [x + side, y + up, z];

export function funicular(k, { ground, house, lowerStation }) {
  const path = withoutStraightPoints(bedLine(ground), 0.2);
  for (let i = 1; i < path.length; i++) {
    const steep = (path[i - 1][1] - path[i][1]) / (path[i][2] - path[i - 1][2]);
    const under = (-BED.depth / 2) * Math.hypot(1, steep);
    k.segment(raised(path[i - 1], 0, under), raised(path[i], 0, under), BED.width, BED.depth, 'graniteGrey', { ext: 1.6 });
    for (const side of RAILS) k.segment(raised(path[i - 1], side, 0.06), raised(path[i], side, 0.06), 0.12, 0.14, 'rust', { ext: 0.1 });
  }

  house([[-38.5, 68], [-25.5, 68], [-25.5, 76.5], [-38.5, 76.5]], 5.5, 'cream');
  const [bx, bz] = BELL_SPOT;
  k.push({ x: bx, y: ground(bx, bz), z: bz });
  k.carving('stationBell', {});
  k.pop();

  if (!lowerStation) return;
  const eaves = house(lowerStation.pts, LOWER_HEIGHT);
  const front = streetFront(lowerStation.pts);
  const step = Math.max(...[-0.36, 0, 0.36].map((across) => ground(front.x + across * front.width, front.z + 0.6)));
  k.push({ x: front.x, y: step, z: front.z, ry: front.ry });
  k.box(front.width, FORECOURT.footing, FORECOURT.reach, 'granite', 0, -FORECOURT.footing, FORECOURT.reach / 2);
  k.carving('lowerStation', { width: front.width, eaves: eaves - step });
  k.pop();
}

export function streetFront(outline) {
  const facing = edges(clean(outline, 0.6)).filter((e) => e.nz > 0.8);
  const furthest = Math.max(...facing.map((e) => e.mz));
  const walls = facing.filter((e) => furthest - e.mz < 2);
  const width = walls.reduce((sum, e) => sum + e.len, 0);
  const middle = (axis) => walls.reduce((sum, e) => sum + e[axis] * e.len, 0) / width;
  return { x: middle('mx'), z: middle('mz'), ry: walls[0].ry, width };
}

export const isLowerStation = (part) => {
  const [x, z] = centroid(part.pts);
  return part.tag === 'building' && z > 300 && x < -20;
};
