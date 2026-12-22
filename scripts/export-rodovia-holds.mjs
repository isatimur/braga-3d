import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { Triangle, Vector3 } from 'three';

const source = process.argv[2] || join(homedir(), 'Dev/rodovia-3d');
const groups = JSON.parse(readFileSync(join(source, 'assets/facets.json')));
const PANEL_GROUPS = [0, 1];
const HOLD_GROUPS = [2, 3, 4, 5];
const round = (v, digits) => +v.toFixed(digits);

const panels = PANEL_GROUPS.flatMap((g) => groups[g].triangles.map((t) => new Triangle(new Vector3(t[0], t[1], t[2]), new Vector3(t[3], t[4], t[5]), new Vector3(t[6], t[7], t[8]))));

function solidsOf(triangles) {
  const parent = new Map();
  const find = (key) => {
    let k = key;
    while (parent.get(k) !== k) k = parent.get(k);
    return k;
  };
  for (const t of triangles) {
    const keys = [0, 3, 6].map((i) => t.slice(i, i + 3).map((v) => v.toFixed(3)).join());
    for (const k of keys) if (!parent.has(k)) parent.set(k, k);
    for (const k of keys) parent.set(find(k), find(keys[0]));
  }
  const solids = new Map();
  for (const k of parent.keys()) {
    const root = find(k);
    if (!solids.has(root)) solids.set(root, []);
    solids.get(root).push(k.split(',').map(Number));
  }
  return [...solids.values()];
}

function wallDirection(centre) {
  let nearest = Infinity;
  const point = new Vector3(), out = new Vector3();
  for (const panel of panels) {
    panel.closestPointToPoint(centre, point);
    const far = point.distanceTo(centre);
    if (far > 1e-4 && far < nearest) {
      nearest = far;
      out.subVectors(centre, point);
    }
  }
  const flat = Math.hypot(out.x, out.z);
  return { angle: Math.atan2(out.z, out.x), away: nearest, flat: flat / out.length() };
}

const holds = HOLD_GROUPS.flatMap((g) => solidsOf(groups[g].triangles)).map((points) => {
  const low = [0, 1, 2].map((k) => Math.min(...points.map((p) => p[k])));
  const high = [0, 1, 2].map((k) => Math.max(...points.map((p) => p[k])));
  const centre = new Vector3(...low.map((v, k) => (v + high[k]) / 2));
  const { angle, away, flat } = wallDirection(centre);
  return { centre, size: Math.max(...high.map((v, k) => v - low[k])), angle, away, flat };
}).sort((a, b) => a.centre.y - b.centre.y || a.centre.x - b.centre.x);

writeFileSync(new URL('../assets/rodovia/holds.json', import.meta.url), JSON.stringify(holds.map(({ centre, size, angle }) => [round(centre.x, 2), round(centre.y, 2), round(centre.z, 2), round(size, 2), round(angle, 2)])));
console.log(`${holds.length} holds`);
