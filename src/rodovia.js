import * as THREE from 'three';
import { assetUrl } from './data.js';
import { netFetch } from './net-adapt.js';
import { OUTLINE, floorAt, inOutline } from './rodovia-core.js';
import { createBuilder, fencePanels, fencePosts, plankFence, quayWall, randomFrom } from './rodovia-geometry.js';
import { SPECIES, treeModel } from './rodovia-trees.js';
import { createSurfaces, WATER_LEVEL_M } from './rodovia-surface.js';

const DIR = 'assets/rodovia/';
const DEPTH_M = 2.7;
const INSIDE_PX = 1024;
const GROUND_LIFTED = new Set(['streetlamp', 'bench']);
const LAWN_EYE_M = 12;
const LAWN_BLADE_SCALE = 0.2;
const FLOOR_CELL_M = 0.25;
const FLOOR_TOP_M = 0.3;
const LAMP_REACH_M = 17;
const TINTS =[[0.11, 0.17, 0.035], [0.17, 0.2, 0.04], [0.32, 0.27, 0.045], [0.42, 0.22, 0.035], [0.34, 0.1, 0.03]];
const TINT_SHARE = [38, 65, 82, 94, 101];
const RESORT_M = 4;
const HIDE_M = 1400;

const nextTask = () => new Promise((done) => setTimeout(done, 0));

async function getJson(name) {
  const response = await netFetch(assetUrl(DIR + name));
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  return response.json();
}
async function getBytes(name) {
  const response = await netFetch(assetUrl(DIR + name));
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  return response.arrayBuffer();
}

function readParts(bytes, index) {
  const parts = {};
  for (const [name, { offset, vertices, indices, low, step }] of Object.entries(index)) {
    const view = new DataView(bytes, offset, vertices * 12);
    const positions = new Float32Array(vertices * 3), normals = new Float32Array(vertices * 3), colors = new Float32Array(vertices * 3);
    for (let i = 0; i < vertices; i++) {
      for (let k = 0; k < 3; k++) {
        positions[i * 3 + k] = low[k] + view.getUint16(i * 12 + k * 2, true) * step[k];
        normals[i * 3 + k] = view.getInt8(i * 12 + 6 + k) / 127;
        const c = view.getUint8(i * 12 + 9 + k) / 255;
        colors[i * 3 + k] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      }
    }
    parts[name] = { positions, normals, colors, indices: new Uint32Array(bytes.slice(offset + vertices * 12, offset + vertices * 12 + indices * 4)) };
  }
  return parts;
}

function toGeometry(b, { uv = null, colors = true } = {}) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.positions), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(b.normals), 3));
  if (colors) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(b.colors), 3));
  if (uv) g.setAttribute(uv, new THREE.BufferAttribute(new Float32Array(b.uvs), 2));
  g.setIndex(b.indices.length > 65535 || b.count > 65535 ? new THREE.BufferAttribute(new Uint32Array(b.indices), 1) : new THREE.BufferAttribute(new Uint16Array(b.indices), 1));
  return g;
}

function splitByPlace(b) {
  const zones = [createBuilder(), createBuilder(), createBuilder()];
  const maps = zones.map(() => new Map());
  for (let t = 0; t < b.indices.length; t += 3) {
    const x = (b.positions[b.indices[t] * 3] + b.positions[b.indices[t + 1] * 3] + b.positions[b.indices[t + 2] * 3]) / 3;
    const n = x < -165 ? 0 : x < 20 ? 1 : 2;
    for (let k = 0; k < 3; k++) {
      const i = b.indices[t + k];
      let at = maps[n].get(i);
      if (at === undefined) {
        at = zones[n].vertex(b.positions.slice(i * 3, i * 3 + 3), b.normals.slice(i * 3, i * 3 + 3), b.colors.slice(i * 3, i * 3 + 3));
        maps[n].set(i, at);
      }
      zones[n].indices.push(at);
    }
  }
  return zones;
}

function insideTexture([x0, z0, x1, z1]) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = INSIDE_PX;
  const c = canvas.getContext('2d');
  c.fillStyle = '#000';
  c.fillRect(0, 0, INSIDE_PX, INSIDE_PX);
  c.fillStyle = '#fff';
  c.beginPath();
  OUTLINE.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo'](((x - x0) / (x1 - x0)) * INSIDE_PX, ((z - z0) / (z1 - z0)) * INSIDE_PX));
  c.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

function lampTexture([x0, z0, x1, z1], lamps) {
  const W = 512, H = 512, light = new Uint8Array(W * H);
  const metresX = (x1 - x0) / W, metresZ = (z1 - z0) / H;
  for (const { x, z } of lamps) {
    const ci = (x - x0) / metresX, cj = (z - z0) / metresZ;
    const ri = Math.ceil(LAMP_REACH_M / metresX), rj = Math.ceil(LAMP_REACH_M / metresZ);
    for (let j = Math.max(0, Math.floor(cj) - rj); j <= Math.min(H - 1, cj + rj); j++) {
      for (let i = Math.max(0, Math.floor(ci) - ri); i <= Math.min(W - 1, ci + ri); i++) {
        const far = Math.hypot((i + 0.5 - ci) * metresX, (j + 0.5 - cj) * metresZ) / LAMP_REACH_M;
        const glow = Math.max(0, 1 - far) ** 2;
        light[j * W + i] = Math.min(255, light[j * W + i] + glow * 255);
      }
    }
  }
  const texture = new THREE.DataTexture(light, W, H, THREE.RedFormat);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function lampHeads(lamps, masts) {
  const b = createBuilder();
  const face = (p, corners) => {
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    b.flatQuad(corners.map(([x, y, z]) => [p.x + x * c + z * s, y, p.z - x * s + z * c]), [1, 1, 1]);
  };
  for (const p of lamps) face(p, [[-0.52, 5.13, -0.09], [0.52, 5.13, -0.09], [0.52, 5.13, 0.09], [-0.52, 5.13, 0.09]]);
  for (const p of masts) {
    for (const x of [-0.9, 0, 0.9]) {
      for (const y of [0, 1.1]) face(p, [[x - 0.28, y + 14.95, 0.5], [x - 0.28, y + 14.83, 0.23], [x + 0.28, y + 14.83, 0.23], [x + 0.28, y + 14.95, 0.5]]);
    }
  }
  return toGeometry(b, { colors: false });
}

function depthReader(image, [w, h], [x0, z0, x1, z1]) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  c.drawImage(image, 0, 0);
  const data = c.getImageData(0, 0, w, h).data;
  const at = (i, j) => data[(Math.min(h - 1, Math.max(0, j)) * w + Math.min(w - 1, Math.max(0, i))) * 4] / 255;
  return (x, z) => {
    const u = ((x - x0) / (x1 - x0)) * w - 0.5, v = ((z - z0) / (z1 - z0)) * h - 0.5;
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    return -DEPTH_M * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b);
  };
}

function groundGeometry(heightAt, [x0, z0, x1, z1], step) {
  const nx = Math.ceil((x1 - x0) / step) + 1, nz = Math.ceil((z1 - z0) / step) + 1;
  const ids = new Int32Array(nx * nz).fill(-1);
  const positions = [], normals = [], uvs = [], indices = [];
  const id = (i, j) => {
    const k = j * nx + i;
    if (ids[k] < 0) {
      const x = x0 + i * step, z = z0 + j * step;
      ids[k] = positions.length / 3;
      positions.push(x, heightAt(x, z), z);
      const n = new THREE.Vector3(heightAt(x - 0.7, z) - heightAt(x + 0.7, z), 1.4, heightAt(x, z - 0.7) - heightAt(x, z + 0.7)).normalize();
      normals.push(n.x, n.y, n.z);
      uvs.push((x - x0) / (x1 - x0), (z - z0) / (z1 - z0));
    }
    return ids[k];
  };
  for (let j = 0; j + 1 < nz; j++) {
    for (let i = 0; i + 1 < nx; i++) {
      const x = x0 + i * step, z = z0 + j * step;
      const touches = [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]].some(([a, b]) => inOutline(x + a * step, z + b * step));
      if (!touches) continue;
      const a = id(i, j), b = id(i + 1, j), c = id(i, j + 1), d = id(i + 1, j + 1);
      indices.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  return g;
}

function pitchGeometry(pitches) {
  const b = createBuilder(), sand = [];
  pitches.forEach((p, n) => {
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw), hl = p.l / 2, hw = p.w / 2, y = 0.03 + n * 0.002;
    const at = (u, v) => [p.x + u * c - v * s, y, p.z + u * s + v * c];
    const [u0, v0, u1, v1] = p.box;
    b.quad([at(-hl, hw), at(hl, hw), at(hl, -hw), at(-hl, -hw)], [0, 1, 0], [1, 1, 1], [[u0, v1], [u1, v1], [u1, v0], [u0, v0]]);
    for (let i = 0; i < 4; i++) sand.push(p.sand ? 1 : 0);
  });
  const g = toGeometry(b, { uv: 'uv', colors: false });
  g.setAttribute('aSand', new THREE.Float32BufferAttribute(sand, 1));
  return g;
}

function riverEnds(b, heightAt) {
  OUTLINE.forEach(([ax, az], i) => {
    const [bx, bz] = OUTLINE[(i + 1) % OUTLINE.length];
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az));
    for (let k = 0; k < steps; k++) {
      const p = [ax + ((bx - ax) * k) / steps, az + ((bz - az) * k) / steps];
      const q = [ax + ((bx - ax) * (k + 1)) / steps, az + ((bz - az) * (k + 1)) / steps];
      const low = Math.min(heightAt(...p), heightAt(...q));
      if (low > -0.12) continue;
      b.flatQuad([[p[0], low - 0.2, p[1]], [q[0], low - 0.2, q[1]], [q[0], 0.12, q[1]], [p[0], 0.12, p[1]]], [0.2, 0.18, 0.15], [[k, 0], [k + 1, 0], [k + 1, 2.8], [k, 2.8]]);
    }
  });
}

function bladeClump(seed, blades, dark, light, spread) {
  const b = createBuilder(), random = randomFrom(seed);
  for (let i = 0; i < blades; i++) {
    const a = random.between(0, Math.PI * 2), out = [Math.cos(a), 0, Math.sin(a)];
    const wide = random.between(0.014, 0.03), h = random.between(0.6, 1.25), r = random.between(0, spread), lean = random.between(0.25, 0.6);
    const base = [out[0] * r, 0, out[2] * r], side = [-out[2] * wide, 0, out[0] * wide];
    const at = (y, o, k) => [base[0] + out[0] * o + side[0] * k, y, base[2] + out[2] * o + side[2] * k];
    const n = [out[0] * 0.4, 0.9, out[2] * 0.4];
    const first = b.vertex(at(0, 0, -1), n, dark);
    b.vertex(at(0, 0, 1), n, dark);
    b.vertex(at(h * 0.62, h * 0.1, 1), n, light);
    b.vertex(at(h * 0.62, h * 0.1, -1), n, light);
    b.vertex(at(h, h * lean, 0), n, light);
    b.indices.push(first, first + 1, first + 2, first, first + 2, first + 3, first + 3, first + 2, first + 4);
  }
  return toGeometry(b);
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const matrixOf = (x, y, z, yaw, sx, sy = sx) => _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(_up, yaw), _s.set(sx, sy, sx));

function scatter(geometry, material, spots, name) {
  const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
  spots.forEach(([x, y, z, yaw, s, sy], i) => mesh.setMatrixAt(i, matrixOf(x, y, z, yaw, s, sy)));
  mesh.name = name;
  mesh.computeBoundingSphere();
  mesh.receiveShadow = true;
  return mesh;
}

function thinFloors({ positions, normals, indices }) {
  const cells = new Set();
  const cellOf = (x, z) => Math.floor(x / FLOOR_CELL_M) * 65536 + Math.floor(z / FLOOR_CELL_M);
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => Array.from(positions.slice(indices[t + k] * 3, indices[t + k] * 3 + 3)));
    if (normals[indices[t] * 3 + 1] < 0.9 || Math.max(a[1], b[1], c[1]) > FLOOR_TOP_M) continue;
    const longest = Math.max(Math.hypot(a[0] - b[0], a[2] - b[2]), Math.hypot(b[0] - c[0], b[2] - c[2]), Math.hypot(c[0] - a[0], c[2] - a[2]));
    const steps = Math.ceil((longest / FLOOR_CELL_M) * 1.5);
    for (let i = 0; i <= steps; i++) {
      for (let j = 0; j <= steps - i; j++) {
        const u = i / steps, v = j / steps, w = 1 - u - v;
        cells.add(cellOf(a[0] * w + b[0] * u + c[0] * v, a[2] * w + b[2] * u + c[2] * v));
      }
    }
  }
  return (x, z) => cells.has(cellOf(x, z));
}

function createLawn(material, layout, heightAt, floored, radius, cell, blades) {
  const reach = Math.ceil(radius / cell), most = Math.ceil(Math.PI * (reach + 1) ** 2);
  const mesh = new THREE.InstancedMesh(bladeClump(2718, blades, [1, 1, 1], [1, 1, 1], (cell * 0.75) / LAWN_BLADE_SCALE), material, most);
  mesh.name = 'rodovia-lawn';
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  const chance = (i, j, k) => {
    const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const onPitch = (x, z) => layout.pitches.some((p) => {
    const dx = x - p.x, dz = z - p.z, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    return Math.abs(dx * c + dz * s) < p.l / 2 + 0.3 && Math.abs(dz * c - dx * s) < p.w / 2 + 0.3;
  });
  let last = null;
  return {
    mesh,
    follow(eye) {
      if (last && Math.hypot(eye.x - last[0], eye.z - last[1]) < radius * 0.1) return;
      last = [eye.x, eye.z];
      const ci = Math.round(eye.x / cell), cj = Math.round(eye.z / cell);
      let count = 0;
      for (let i = ci - reach; i <= ci + reach; i++) {
        for (let j = cj - reach; j <= cj + reach; j++) {
          if ((i - ci) ** 2 + (j - cj) ** 2 > reach * reach) continue;
          const x = (i + chance(i, j, 1)) * cell, z = (j + chance(i, j, 2)) * cell;
          if (!inOutline(x, z) || onPitch(x, z) || floored(x, z)) continue;
          const y = heightAt(x, z);
          if (y < -1.3) continue;
          mesh.setMatrixAt(count++, matrixOf(x, y - 0.01, z, chance(i, j, 3) * 6.28, LAWN_BLADE_SCALE, 0.05 + chance(i, j, 4) ** 2 * 0.06));
        }
      }
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

function bankSpots(heightAt, layout, count, low, high) {
  const random = randomFrom(3131), spots = [];
  const [x0, z0, x1, z1] = layout.rects.ground;
  for (let tries = 0; spots.length < count && tries < count * 400; tries++) {
    const x = random.between(x0, x1), z = random.between(z0, z1);
    const y = heightAt(x, z);
    if (y > high || y < low || !inOutline(x, z)) continue;
    const nearQuay = layout.quay.some(([qx, qz], i) => {
      const n = layout.quay[i + 1];
      if (!n) return false;
      const k = Math.min(1, Math.max(0, ((x - qx) * (n[0] - qx) + (z - qz) * (n[1] - qz)) / ((n[0] - qx) ** 2 + (n[1] - qz) ** 2)));
      return Math.hypot(x - qx - (n[0] - qx) * k, z - qz - (n[1] - qz) * k) < 2.4;
    });
    const onBridge = layout.crossings.some(([ax, az, bx, bz]) => {
      const l = Math.hypot(bx - ax, bz - az), u = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l, v = ((z - az) * (bx - ax) - (x - ax) * (bz - az)) / l;
      return u > -5 && u < l + 5 && Math.abs(v) < 2.6;
    });
    if (!nearQuay && !onBridge) spots.push([x, y, z, random.between(0, 6.28), random()]);
  }
  return spots;
}

function litterGeometry(trees, heightAt, share) {
  const b = createBuilder(), random = randomFrom(808);
  for (const [x, z, kind, scale, roll] of trees) {
    const reach = [2.6, 5, 5.4][kind] * scale;
    const tint = TINTS[TINT_SHARE.findIndex((t) => Math.floor(roll * 100) < t)];
    for (let i = 0; i < 46 * share; i++) {
      const a = random.between(0, 6.28), r = reach * Math.sqrt(random()) * 1.15, s = random.between(0.05, 0.11), t = random.between(0, 6.28);
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, y = heightAt(px, pz);
      if (y < WATER_LEVEL_M || !inOutline(px, pz)) continue;
      const c = Math.cos(t) * s, d = Math.sin(t) * s, tone = random.between(0.6, 1.5);
      const lift = y + 0.045;
      b.quad([[px - c, lift, pz - d], [px + d, lift + 0.02, pz - c], [px + c, lift, pz + d], [px - d, lift + 0.015, pz + c]], [0, 1, 0], tint.map((v) => v * tone + 0.02));
    }
  }
  return toGeometry(b);
}

function createTrees(layout, heightAt, surfaces, { lite, bushes }) {
  const variants = lite ? 1 : 2, nearM = lite ? 26 : 62;
  const group = new THREE.Group();
  const stands = [...layout.trees.map(([x, z, kind, scale, roll]) => ({ x, z, kind, scale, roll })), ...bushes.map(([x, , z, , roll]) => ({ x, z, kind: 3, scale: 0.7 + roll * 0.8, roll }))];
  const sets = [];
  SPECIES.forEach((name, kind) => {
    for (let v = 0; v < variants; v++) {
      const members = stands.filter((t) => t.kind === kind && Math.floor(t.roll * 997) % variants === v);
      if (!members.length) continue;
      const model = treeModel(name, 7919 * (kind * 3 + v + 3), { lite });
      const make = (part, material, leafy) => {
        const geometry = toGeometry(model[part], { uv: 'uv' });
        const mesh = new THREE.InstancedMesh(geometry, material, members.length);
        mesh.name = `rodovia-${name}-${part}`;
        mesh.castShadow = part !== 'far' || !lite;
        mesh.receiveShadow = part === 'wood';
        mesh.frustumCulled = false;
        if (leafy) geometry.setAttribute('aLeaf', new THREE.InstancedBufferAttribute(new Float32Array(members.length * 4), 4));
        group.add(mesh);
        return mesh;
      };
      for (const t of members) {
        t.matrix = matrixOf(t.x, heightAt(t.x, t.z) - 0.05, t.z, t.roll * 6.28, t.scale, t.scale * (0.9 + t.roll * 0.22)).clone();
        const share = Math.floor(t.roll * 100);
        t.leaf = [...(kind === 3 ? TINTS[share % 2] : TINTS[TINT_SHARE.findIndex((n) => share < n)]), t.roll];
      }
      const set = { members, near: make('near', surfaces.leaf, true), far: make('far', surfaces.leaf, true) };
      if (kind !== 3) {
        const trunks = make('wood', surfaces.bark, false);
        members.forEach((t, i) => trunks.setMatrixAt(i, t.matrix));
        trunks.computeBoundingSphere();
        trunks.frustumCulled = true;
      }
      sets.push(set);
    }
  });
  let sorted = null;
  const sort = (eye) => {
    if (sorted && Math.hypot(sorted.x - eye.x, sorted.z - eye.z) < RESORT_M && Math.abs(sorted.y - eye.y) < 20) return;
    sorted = eye.clone();
    for (const { members, near, far } of sets) {
      const counts = { near: 0, far: 0 };
      for (const t of members) {
        const close = Math.hypot(t.x - eye.x, t.z - eye.z, eye.y - 6) < nearM;
        const mesh = close ? near : far, key = close ? 'near' : 'far';
        mesh.setMatrixAt(counts[key], t.matrix);
        mesh.geometry.attributes.aLeaf.setXYZW(counts[key], ...t.leaf);
        counts[key]++;
      }
      for (const [mesh, key] of [[near, 'near'], [far, 'far']]) {
        mesh.count = counts[key];
        mesh.visible = counts[key] > 0;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.geometry.attributes.aLeaf.needsUpdate = true;
      }
    }
  };
  return { group, sort };
}

export async function createRodovia({ scene, zone, ground, atmosphere, lite = false }) {
  const loader = new THREE.TextureLoader();
  const picture = (name, { color = true, repeat = false } = {}) => loader.loadAsync(assetUrl(DIR + name)).then((t) => {
    t.flipY = false;
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = lite ? 2 : 8;
    return t;
  });
  const [layout, bytes, tGround, tPitches, tLeaf, tMesh, tMirror, tMirrorHeight, tDepth] = await Promise.all([
    getJson('layout.json'), getBytes('parts.bin'), picture('ground.jpg'), picture('pitches.png'), picture('leaf.png'),
    picture('mesh.png', { repeat: true }), picture('mirror.jpg'), picture('mirror-height.png', { color: false }), picture('depth.png', { color: false }),
  ]);
  for (const t of [tMirror, tMirrorHeight]) {
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
  }
  const rect = layout.rects.ground;
  const heightAt = depthReader(tDepth.image, layout.depthSize, rect);
  tDepth.dispose();
  const tInside = insideTexture(rect);
  const lamps = layout.placements.filter((p) => p.part === 'streetlamp'), masts = layout.placements.filter((p) => p.part === 'mast');
  const shared = {
    uTime: { value: 0 },
    uNight: { value: 0 },
    uEye: { value: new THREE.Vector3() },
    uSunView: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color(1, 1, 1) },
    uRect: { value: new THREE.Vector4(...rect) },
    uLampRect: { value: new THREE.Vector4(...rect) },
    uLawnRadius: { value: lite ? 7 : 11 },
    uMirrorRect: { value: new THREE.Vector4(...layout.rects.mirror) },
    tInside: { value: tInside },
    tLamps: { value: lampTexture(rect, lamps) },
    tGround: { value: tGround },
    tPitches: { value: tPitches },
    tLeaf: { value: tLeaf },
    tMesh: { value: tMesh },
    tMirror: { value: tMirror },
    tMirrorHeight: { value: tMirrorHeight },
  };
  const surfaces = createSurfaces(shared, { lite });
  const group = new THREE.Group();
  group.name = 'rodovia';
  const { S, origin } = zone;
  const zero = floorAt(0, 0);
  group.matrixAutoUpdate = false;
  group.matrix.set(S, 0, 0, origin.x, (floorAt(1, 0) - zero) * S, S, (floorAt(0, 1) - zero) * S, zero * S, 0, 0, S, origin.z, 0, 0, 0, 1);
  const put = (geometry, material, name, { cast = false, receive = true } = {}) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    group.add(mesh);
    return mesh;
  };

  put(groundGeometry(heightAt, rect, lite ? 3 : 2), surfaces.ground, 'landmark-rodovia-ground');
  put(pitchGeometry(layout.pitches), surfaces.pitch, 'landmark-rodovia-pitches');
  await nextTask();

  const parts = readParts(bytes, layout.parts);
  const still = createBuilder(), decks = createBuilder();
  for (const p of layout.placements) {
    const y = (p.y || 0) + (GROUND_LIFTED.has(p.part) ? heightAt(p.x, p.z) : 0);
    (p.deck ? decks : still).append(parts[p.part], { ...p, y });
  }
  await nextTask();
  fencePosts(still, layout.fences, lite ? 3 : 5);
  plankFence(still, layout.planks);
  splitByPlace(still).forEach((b, i) => put(toGeometry(b), surfaces.solid, `rodovia-solid-${i}`, { cast: true }));
  put(toGeometry(decks), surfaces.solid, 'landmark-rodovia-decks', { cast: true });
  put(lampHeads(lamps, masts), surfaces.lamp, 'rodovia-lamps', { receive: false });
  await nextTask();

  const panels = createBuilder(), netting = createBuilder();
  fencePanels(panels, layout.fences);
  for (const [c, w, h] of layout.nets) netting.flatQuad([c.slice(0, 3), c.slice(3, 6), c.slice(6, 9), c.slice(9, 12)], [1, 1, 1], [[0, 0], [w, 0], [w, h], [0, h]]);
  put(toGeometry(panels, { uv: 'uv', colors: false }), surfaces.fence, 'rodovia-fences', { receive: false });
  put(toGeometry(netting, { uv: 'uv', colors: false }), surfaces.net, 'rodovia-nets', { receive: false });

  const stone = createBuilder();
  quayWall(stone, layout.quay);
  riverEnds(stone, heightAt);
  put(toGeometry(stone, { uv: 'aRun' }), surfaces.quay, 'rodovia-quay');
  const pond = new THREE.PlaneGeometry(rect[2] - rect[0], rect[3] - rect[1]).rotateX(-Math.PI / 2).translate((rect[0] + rect[2]) / 2, WATER_LEVEL_M, (rect[1] + rect[3]) / 2);
  put(pond, surfaces.water, 'rodovia-water', { receive: false });
  await nextTask();

  const random = randomFrom(515);
  const reeds = layout.reeds.filter((_, i) => !lite || i % 2 === 0).map(([x, z, tall, roll]) => [x, WATER_LEVEL_M - 0.1, z, roll * 6.28, 0.8 + roll * 0.4, tall]);
  for (const [x, z, radius] of layout.islands) {
    for (let i = 0; i < radius * radius * 3; i++) {
      const a = random.between(0, 6.28), r = radius * Math.sqrt(random());
      reeds.push([x + Math.cos(a) * r * 1.4, WATER_LEVEL_M - 0.05, z + Math.sin(a) * r * 0.8, a, 1.3, random.between(0.3, 0.6)]);
    }
  }
  group.add(scatter(bladeClump(9091, lite ? 6 : 11, [0.03, 0.055, 0.012], [0.12, 0.2, 0.04], 0.32), surfaces.blades, reeds, 'rodovia-reeds'));
  const bank = bankSpots(heightAt, layout, lite ? 700 : 2600, -1.6, -0.12);
  const tufts = bank.map(([x, y, z, yaw, roll]) => [x, y - 0.03, z, yaw, 1 + roll * 0.5, 0.3 + roll * roll * 0.65]);
  group.add(scatter(bladeClump(414, lite ? 6 : 12, [0.045, 0.06, 0.015], [0.2, 0.22, 0.06], 0.36), surfaces.blades, tufts, 'rodovia-grass'));
  put(litterGeometry(layout.trees, heightAt, lite ? 0.35 : 1), surfaces.litter, 'rodovia-litter');
  await nextTask();

  const lawn = createLawn(surfaces.lawn, layout, heightAt, thinFloors(still), shared.uLawnRadius.value, 0.24, lite ? 8 : 12);
  group.add(lawn.mesh);

  const bushes = bank.filter(([, y], i) => i % (lite ? 26 : 34) === 0 && y > -1.1);
  const trees = createTrees(layout, heightAt, surfaces, { lite, bushes });
  group.add(trees.group);

  group.updateMatrixWorld(true);
  scene.add(group);
  ground.userData.setCut({ texture: tInside, origin, S, rect });

  const inverse = group.matrixWorld.clone().invert();
  const eye = shared.uEye.value;
  return {
    group,
    layout,
    floorY: zero * S,
    solids: layout.solids.map(([x, z, w, d]) => [[x, z], [x + w, z], [x + w, z + d], [x, z + d]].map(([px, pz]) => zone.toWorld(px, pz))),
    update(dt, camera) {
      group.visible = zone.distanceM(camera.position.x, camera.position.z) < HIDE_M;
      if (!group.visible) return;
      shared.uTime.value = (shared.uTime.value + dt) % 3600;
      shared.uNight.value = atmosphere.night;
      eye.copy(camera.position).applyMatrix4(inverse);
      shared.uSunView.value.copy(atmosphere.sunDir).transformDirection(camera.matrixWorldInverse);
      shared.uSunColor.value.copy(atmosphere.sun.color).multiplyScalar(Math.min(1.6, atmosphere.sun.intensity * 0.3) * (1 - atmosphere.night));
      lawn.mesh.visible = eye.y < LAWN_EYE_M;
      if (lawn.mesh.visible) lawn.follow(eye);
      trees.sort(eye);
    },
  };
}
