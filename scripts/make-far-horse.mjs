import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { bakedGeometry } from '../src/prop-models-core.js';
import { farUrl } from '../src/prop-far.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const HORSE = 'assets/props/carousel-horse.glb';
const SHARE = 0.25;
const SAME_POINT = 1e-4;
const NORMAL_WEIGHT = 0.1;
const UV_WEIGHT = 4;
const WEIGHTS = [NORMAL_WEIGHT, NORMAL_WEIGHT, NORMAL_WEIGHT, UV_WEIGHT, UV_WEIGHT];

export async function modelGeometry(url) {
  const file = readFileSync(resolve(ROOT, url));
  const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.length);
  const loader = new GLTFLoader().register(() => ({ name: 'no-pictures', loadTexture: async () => new THREE.Texture() }));
  const { scene } = await loader.parseAsync(bytes, '');
  return bakedGeometry(scene);
}

function unitSize(geometry) {
  const copy = geometry.clone();
  copy.computeBoundingSphere();
  const { center, radius } = copy.boundingSphere;
  return copy.translate(-center.x, -center.y, -center.z).scale(1 / radius, 1 / radius, 1 / radius);
}

export async function farWords(geometry) {
  await MeshoptSimplifier.ready;
  const merged = mergeVertices(unitSize(geometry), SAME_POINT);
  const { position, normal, uv } = merged.attributes;
  const corners = new Uint32Array(merged.index.array);
  const firstCorner = new Uint32Array(position.count);
  for (let i = corners.length - 1; i >= 0; i--) firstCorner[corners[i]] = i;
  const look = new Float32Array(position.count * WEIGHTS.length);
  for (let i = 0; i < position.count; i++) look.set([normal.getX(i), normal.getY(i), normal.getZ(i), uv.getX(i), uv.getY(i)], i * WEIGHTS.length);
  const target = Math.floor(corners.length * SHARE / 3) * 3;
  const [index] = MeshoptSimplifier.simplifyWithAttributes(corners, position.array, 3, look, WEIGHTS.length, WEIGHTS, null, target, 1, ['Permissive']);
  return Uint16Array.from([corners.length, ...Array.from(index, (i) => firstCorner[i])]);
}

async function main() {
  const words = Buffer.from((await farWords(await modelGeometry(HORSE))).buffer);
  const file = resolve(ROOT, farUrl(HORSE));
  const fresh = existsSync(file) && readFileSync(file).equals(words);
  writeFileSync(file, words);
  console.log(`${fresh ? 'same' : 'new'} ${farUrl(HORSE)} ${(words.length / 2 - 1) / 3} triangles, ${(words.length / 1024).toFixed(1)} KB`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
