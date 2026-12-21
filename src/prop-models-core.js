import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const KEPT_ATTRIBUTES = ['position', 'normal', 'uv'];
const HEAD_SHARE = 0.04;
const BACK_BAND = 0.06;

export function asFloat(attribute) {
  const { count, itemSize } = attribute;
  const values = new Float32Array(count * itemSize);
  for (let i = 0; i < count; i++) for (let c = 0; c < itemSize; c++) values[i * itemSize + c] = attribute.getComponent(i, c);
  return new THREE.BufferAttribute(values, itemSize);
}

export function bakedGeometry(root) {
  root.updateMatrixWorld(true);
  const parts = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = new THREE.BufferGeometry();
    for (const name of KEPT_ATTRIBUTES) if (o.geometry.attributes[name]) g.setAttribute(name, asFloat(o.geometry.attributes[name]));
    if (o.geometry.index) g.setIndex(o.geometry.index.clone());
    g.applyMatrix4(o.matrixWorld);
    parts.push(g.index ? g.toNonIndexed() : g);
  });
  return parts.length === 1 ? parts[0] : mergeGeometries(parts);
}

export function turnHeadToFront(geometry) {
  geometry.computeBoundingBox();
  const centre = geometry.boundingBox.getCenter(new THREE.Vector3());
  const pos = geometry.attributes.position;
  const order = Array.from({ length: pos.count }, (_, i) => i).sort((a, b) => pos.getY(b) - pos.getY(a));
  const top = order.slice(0, Math.max(1, Math.floor(pos.count * HEAD_SHARE)));
  let x = 0, z = 0;
  for (const i of top) { x += pos.getX(i) - centre.x; z += pos.getZ(i) - centre.z; }
  geometry.rotateY(-Math.atan2(x, z));
  return geometry;
}

const ALIGN_STEPS = 90;

function footprintArea(pos, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * c + pos.getZ(i) * s, z = -pos.getX(i) * s + pos.getZ(i) * c;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return (maxX - minX) * (maxZ - minZ);
}

export function squareToAxes(geometry, quarterTurns = 0) {
  const pos = geometry.attributes.position;
  let best = 0, bestArea = Infinity;
  for (let k = 0; k < ALIGN_STEPS; k++) {
    const angle = (k / ALIGN_STEPS - 0.5) * (Math.PI / 2);
    const area = footprintArea(pos, angle);
    if (area < bestArea) { bestArea = area; best = angle; }
  }
  geometry.rotateY(best + quarterTurns * (Math.PI / 2));
  return geometry;
}

export function fitFootprint(geometry, widthM, depthM = Infinity) {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const centre = box.getCenter(new THREE.Vector3());
  const scale = Math.min(widthM / (box.max.x - box.min.x), depthM / (box.max.z - box.min.z));
  geometry.translate(-centre.x, -box.min.y, -centre.z);
  geometry.scale(scale, scale, scale);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function standOnGround(geometry, heightM) {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const centre = box.getCenter(new THREE.Vector3());
  const scale = heightM / (box.max.y - box.min.y);
  geometry.translate(-centre.x, -box.min.y, -centre.z);
  geometry.scale(scale, scale, scale);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function backTopY(geometry) {
  geometry.computeBoundingBox();
  const pos = geometry.attributes.position;
  const box = geometry.boundingBox;
  const band = (box.max.z - box.min.z) * BACK_BAND;
  const midZ = (box.max.z + box.min.z) / 2;
  let top = 0;
  for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getZ(i) - midZ) < band && pos.getY(i) > top) top = pos.getY(i);
  return top;
}
