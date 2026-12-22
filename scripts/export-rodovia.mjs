import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { Matrix3, Matrix4, Quaternion, Vector3 } from 'three';
import { inOutline, OUTLINE } from '../src/rodovia-core.js';
import { createBuilder, fencePanels, fencePosts, plankFence } from '../src/rodovia-geometry.js';

const source = process.argv[2] || join(homedir(), 'Dev/rodovia-3d');
const out = new URL('../assets/rodovia/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });

const FENCE_END_M = 5.6;
const FENCE_SIDE_M = 2.4;
const GATE_M = 2.4;
const PLANK_STEP_M = 0.24;
const CELL_M = 0.5;
const BODY_LOW_M = 0.45;
const BODY_HIGH_M = 1.6;
const WET_DEPTH = 40;
const BRIDGE_HALF_M = 1.25;

const images = JSON.parse(execFileSync('python3', [new URL('export-rodovia-images.py', import.meta.url).pathname, source, out], { encoding: 'utf8' }));
const scene = JSON.parse(readFileSync(join(source, 'assets/scene.json')));

function readGlb(path) {
  const file = readFileSync(path);
  const jsonSize = file.readUInt32LE(12);
  const doc = JSON.parse(file.subarray(20, 20 + jsonSize));
  const bin = file.subarray(28 + jsonSize);
  const read = (index) => {
    const a = doc.accessors[index], view = doc.bufferViews[a.bufferView];
    const width = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const [size, get] = { 5126: [4, 'readFloatLE'], 5125: [4, 'readUInt32LE'], 5123: [2, 'readUInt16LE'], 5121: [1, 'readUInt8'] }[a.componentType];
    const stride = view.byteStride || size * width;
    const start = (view.byteOffset || 0) + (a.byteOffset || 0);
    const values = [];
    for (let i = 0; i < a.count; i++) for (let k = 0; k < width; k++) values.push(bin[get](start + i * stride + k * size));
    return values;
  };
  const part = createBuilder();
  const visit = (index, base) => {
    const node = doc.nodes[index];
    const local = node.matrix
      ? new Matrix4().fromArray(node.matrix)
      : new Matrix4().compose(new Vector3(...(node.translation || [0, 0, 0])), new Quaternion(...(node.rotation || [0, 0, 0, 1])), new Vector3(...(node.scale || [1, 1, 1])));
    const world = base.clone().multiply(local);
    const turn = new Matrix3().getNormalMatrix(world);
    const mirrored = world.determinant() < 0;
    if (node.mesh !== undefined) {
      for (const primitive of doc.meshes[node.mesh].primitives) {
        const p = read(primitive.attributes.POSITION);
        const n = read(primitive.attributes.NORMAL);
        const color = (doc.materials?.[primitive.material]?.pbrMetallicRoughness?.baseColorFactor || [1, 1, 1]).slice(0, 3);
        const first = part.count;
        for (let i = 0; i < p.length; i += 3) {
          part.vertex(new Vector3(p[i], p[i + 1], p[i + 2]).applyMatrix4(world).toArray(), new Vector3(n[i], n[i + 1], n[i + 2]).applyMatrix3(turn).normalize().toArray(), color);
        }
        const order = primitive.indices === undefined ? p.map((_, i) => i).slice(0, p.length / 3) : read(primitive.indices);
        for (let i = 0; i < order.length; i += 3) {
          const [a, b, c] = [order[i], order[i + 1], order[i + 2]].map((v) => first + v);
          part.indices.push(a, mirrored ? c : b, mirrored ? b : c);
        }
      }
    }
    for (const child of node.children || []) visit(child, world);
  };
  for (const root of doc.scenes[doc.scene || 0].nodes) visit(root, new Matrix4());
  return part;
}

function facets() {
  const part = createBuilder();
  for (const group of JSON.parse(readFileSync(join(source, 'assets/facets.json')))) {
    for (const t of group.triangles) {
      const [a, b, c] = [t.slice(0, 3), t.slice(3, 6), t.slice(6, 9)];
      const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const l = Math.hypot(...n) || 1;
      const first = part.count;
      for (const p of [a, b, c]) part.vertex(p, n.map((v) => v / l), group.colour);
      part.indices.push(first, first + 1, first + 2);
    }
  }
  return part;
}

const parts = { tower: facets() };
for (const file of readdirSync(join(source, 'assets/models'))) {
  const name = file.replace('.glb', '');
  if (name !== 'bridge_road') parts[name] = readGlb(join(source, 'assets/models', file));
}

const placements = [];
const place = (part, x, z, yaw = 0, more = {}) => placements.push({ part, x: +x.toFixed(3), z: +z.toFixed(3), yaw: +yaw.toFixed(4), ...more });
for (const name of ['structures', 'climbing', 'tower', 'workout', 'skatepark', 'pumptrack', 'playgrounds', 'riverside']) place(name, 0, 0);
place('canopy', 154, -45, 0.5);
place('canopy', -210.7, 240.2, 2.1, { sx: 0.72, sz: 0.72 });
place('canopy', -197, 247.5, -0.9, { sx: 0.66, sz: 0.66 });
place('ring', 3, 37);
const crossings = [[-0.2, 66.6, 3.6, 78.6], [-104.7, 184.7, -110.7, 170.9], [-195.4, 253.5, -184.8, 262.3], [-239, 306.1, -228, 316.2]];
for (const [ax, az, bx, bz] of crossings) place('bridge', (ax + bx) / 2, (az + bz) / 2, Math.atan2(-(bz - az), bx - ax), { y: 0.03, deck: true });
for (const [x, z] of scene.lamps) if (inOutline(x, z)) place('streetlamp', x, z);
scene.benches.forEach(([x, z], i) => {
  if (inOutline(x, z)) place('bench', x, z, i * 1.3);
});

const fences = [], nets = [], masts = [];
const pitches = scene.pitches.filter((p) => inOutline(p.x, p.z)).map((p) => {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  const at = (along, across) => [p.x + along * c - across * s, p.z + along * s + across * c];
  const facing = (along, across) => Math.atan2(along * c - across * s, along * s + across * c);
  const hl = p.l / 2, hw = p.w / 2;
  const net = (origin, turn, corners, w, h) => {
    const cy = Math.cos(turn), sy = Math.sin(turn);
    nets.push([corners.flatMap(([x, y, z]) => [origin[0] + x * cy + z * sy, y + 0.04, origin[1] - x * sy + z * cy]).map((v) => +v.toFixed(3)), +(w * 3).toFixed(2), +(h * 3).toFixed(2)]);
  };
  if (p.surface === 'artificial_turf') {
    const margin = p.l > 60 ? 3 : 1.4, small = p.l < 50;
    const [reach, foot, back, crown] = small ? [1.5, 1.1, 0.8, 2.05] : [3, 1.9, 1, 2.2];
    for (const side of [-1, 1]) {
      const spot = at(side * (hl - margin), 0), turn = facing(-side, 0), slack = crown - 0.1;
      place(small ? 'goal_small' : 'goal', spot[0], spot[1], turn, { y: 0.04 });
      net(spot, turn, [[-reach, 0, -foot], [reach, 0, -foot], [reach, slack, -back], [-reach, slack, -back]], reach * 2, 2.3);
      net(spot, turn, [[-reach, slack, -back], [reach, slack, -back], [reach, crown, 0], [-reach, crown, 0]], reach * 2, 1);
      for (const x of [-reach, reach]) net(spot, turn, [[x, 0, -foot], [x, 0, 0], [x, crown, 0], [x, slack, -back]], 1.6, 2.1);
    }
    const fl = hl + 1.4, fw = hw + 1.2;
    for (const side of [-1, 1]) {
      const run = (a, b, height) => fences.push([...at(...a), ...at(...b), height].map((v) => +v.toFixed(3)));
      run([side * fl, -fw], [side * fl, fw], FENCE_END_M);
      run([-fl, side * fw], [-GATE_M / 2, side * fw], FENCE_SIDE_M);
      run([GATE_M / 2, side * fw], [fl, side * fw], FENCE_SIDE_M);
    }
    for (const k of p.l > 90 ? [-0.36, 0.06, 0.36] : p.l > 60 ? [-0.3, 0.3] : []) {
      for (const side of [-1, 1]) {
        const spot = at(k * p.l, side * (hw + 2.1));
        place('mast', spot[0], spot[1], facing(0, -side));
        masts.push(spot.map((v) => +v.toFixed(2)));
      }
    }
  } else if (p.sport === 'basketball') {
    for (const side of [-1, 1]) {
      const spot = at(side * (hl - 2.4), 0);
      place('hoop', spot[0], spot[1], facing(-side, 0), { y: 0.03 });
    }
  } else if (p.sport === 'beachvolleyball') {
    const [a, b] = [at(0, -5), at(0, 5)];
    nets.push([[a[0], 1.45, a[1], b[0], 1.45, b[1], b[0], 2.43, b[1], a[0], 2.43, a[1]].map((v) => +v.toFixed(3)), 40, 4]);
  }
  return { id: p.id, sport: p.sport, sand: p.surface === 'sand', x: p.x, z: p.z, yaw: p.yaw, l: p.l, w: p.w, box: images.boxes[p.id].map((v) => +v.toFixed(5)) };
});

const planks = [];
for (const [cx, cz, radius, from, to] of [[154, -45, 13.8, 1.9, 4.1], [3, 37, 8, 0.4, 2.3]]) {
  const count = Math.floor(((to - from) * radius) / PLANK_STEP_M);
  for (let i = 0; i < count; i++) {
    const a = from + ((to - from) * i) / count;
    planks.push([cx + radius * Math.cos(a), cz + radius * Math.sin(a), a]);
  }
}
const [px, pz, qx, qz] = [127, -115.7, 152.8, -60.1];
const plankCount = Math.floor(Math.hypot(qx - px, qz - pz) / PLANK_STEP_M);
for (let i = 0; i < plankCount; i++) planks.push([px + ((qx - px) * i) / plankCount, pz + ((qz - pz) * i) / plankCount, Math.atan2(qz - pz, qx - px) - Math.PI / 2]);

const [gx0, gz0, gx1, gz1] = images.ground;
const columns = Math.ceil((gx1 - gx0) / CELL_M), rows = Math.ceil((gz1 - gz0) / CELL_M);
const solid = new Uint8Array(columns * rows);
const mark = (x, z, value = 1) => {
  const i = Math.floor((x - gx0) / CELL_M), j = Math.floor((z - gz0) / CELL_M);
  if (i >= 0 && j >= 0 && i < columns && j < rows) solid[j * columns + i] = value;
};

const wetProgram = 'import sys\nfrom PIL import Image\nsys.stdout.buffer.write(Image.open(sys.argv[1]).tobytes())';
const depth = execFileSync('python3', ['-c', wetProgram, join(out, 'depth.png')], { maxBuffer: 1 << 24 });
const [dw, dh] = images.depth;
const depthAt = (x, z) => {
  const i = Math.round(((x - gx0) / (gx1 - gx0)) * dw - 0.5), j = Math.round(((z - gz0) / (gz1 - gz0)) * dh - 0.5);
  return i < 0 || j < 0 || i >= dw || j >= dh ? 0 : depth[j * dw + i];
};
for (let j = 0; j < rows; j++) {
  for (let i = 0; i < columns; i++) {
    const x = gx0 + (i + 0.5) * CELL_M, z = gz0 + (j + 0.5) * CELL_M;
    if (inOutline(x, z) && depthAt(x, z) > WET_DEPTH) solid[j * columns + i] = 1;
  }
}
const standing = createBuilder();
for (const p of placements) standing.append(parts[p.part], p);
fencePanels(standing, fences);
plankFence(standing, planks);
for (let t = 0; t < standing.indices.length; t += 3) {
  const [a, b, c] = [0, 1, 2].map((k) => standing.positions.slice(standing.indices[t + k] * 3, standing.indices[t + k] * 3 + 3));
  if (Math.min(a[1], b[1], c[1]) > BODY_HIGH_M || Math.max(a[1], b[1], c[1]) < BODY_LOW_M) continue;
  const longest = Math.max(Math.hypot(...a.map((v, i) => v - b[i])), Math.hypot(...b.map((v, i) => v - c[i])), Math.hypot(...c.map((v, i) => v - a[i])));
  const steps = Math.min(400, Math.max(1, Math.ceil(longest / 0.2)));
  for (let i = 0; i <= steps; i++) {
    for (let j = 0; j <= steps - i; j++) {
      const u = i / steps, v = j / steps, w = 1 - u - v;
      const y = a[1] * w + b[1] * u + c[1] * v;
      if (y >= BODY_LOW_M && y <= BODY_HIGH_M) mark(a[0] * w + b[0] * u + c[0] * v, a[2] * w + b[2] * u + c[2] * v);
    }
  }
}

for (const [ax, az, bx, bz] of crossings) {
  const l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l;
  for (let u = -4; u <= l + 4; u += 0.2) for (let v = -BRIDGE_HALF_M; v <= BRIDGE_HALF_M; v += 0.1) mark(ax + ux * u - uz * v, az + uz * u + ux * v, 0);
}

const solids = [];
const left = solid.slice();
for (let j = 0; j < rows; j++) {
  for (let i = 0; i < columns; i++) {
    if (!left[j * columns + i]) continue;
    let w = 1, h = 1;
    while (i + w < columns && left[j * columns + i + w]) w++;
    const whole = () => {
      if (j + h >= rows) return false;
      for (let k = 0; k < w; k++) if (!left[(j + h) * columns + i + k]) return false;
      return true;
    };
    while (whole()) h++;
    for (let y = 0; y < h; y++) left.fill(0, (j + y) * columns + i, (j + y) * columns + i + w);
    solids.push([gx0 + i * CELL_M, gz0 + j * CELL_M, w * CELL_M, h * CELL_M]);
  }
}

const srgb = (v) => Math.round(Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)) * 255);
const index = {}, chunks = [];
let offset = 0;
for (const [name, part] of Object.entries(parts)) {
  const low = [0, 1, 2].map((k) => part.positions.reduce((m, v, i) => (i % 3 === k ? Math.min(m, v) : m), Infinity));
  const high = [0, 1, 2].map((k) => part.positions.reduce((m, v, i) => (i % 3 === k ? Math.max(m, v) : m), -Infinity));
  const step = low.map((v, k) => (high[k] - v) / 65535 || 1e-6);
  const seen = new Map(), records = [], order = [];
  for (const i of part.indices) {
    const position = [0, 1, 2].map((k) => Math.round((part.positions[i * 3 + k] - low[k]) / step[k]));
    const normal = [0, 1, 2].map((k) => Math.round(part.normals[i * 3 + k] * 127));
    const color = [0, 1, 2].map((k) => srgb(part.colors[i * 3 + k]));
    const key = [...position, ...normal, ...color].join();
    if (!seen.has(key)) {
      seen.set(key, records.length);
      records.push({ position, normal, color });
    }
    order.push(seen.get(key));
  }
  const buffer = Buffer.alloc(records.length * 12 + order.length * 4);
  records.forEach(({ position, normal, color }, i) => {
    position.forEach((v, k) => buffer.writeUInt16LE(v, i * 12 + k * 2));
    normal.forEach((v, k) => buffer.writeInt8(v, i * 12 + 6 + k));
    color.forEach((v, k) => buffer.writeUInt8(v, i * 12 + 9 + k));
  });
  order.forEach((v, i) => buffer.writeUInt32LE(v, records.length * 12 + i * 4));
  index[name] = { offset, vertices: records.length, indices: order.length, low, step };
  offset += buffer.length;
  chunks.push(buffer);
}
writeFileSync(join(out, 'parts.bin'), Buffer.concat(chunks));

const trees = scene.trees.filter(([x, z]) => inOutline(x, z)).map((t) => t.map((v) => +v.toFixed(3)));
const reeds = scene.reeds.filter(([x, z]) => inOutline(x, z));
const layout = {
  rects: { ground: images.ground, mirror: images.mirror },
  depthSize: images.depth,
  parts: index,
  placements,
  pitches,
  fences,
  nets,
  masts,
  planks: planks.map((p) => p.map((v) => +v.toFixed(3))),
  crossings,
  quay: scene.quay,
  trees,
  reeds,
  islands: scene.islands,
  solids,
};
writeFileSync(join(out, 'layout.json'), JSON.stringify(layout));
console.log({ parts: Object.keys(index).length, bytes: offset, triangles: standing.indices.length / 3, trees: trees.length, reeds: reeds.length, pitches: pitches.length, solids: solids.length, outline: OUTLINE.length });
