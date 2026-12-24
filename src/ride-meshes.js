import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { METRES_PER_UNIT } from './geo.js';
import { loadVehicle } from './vehicle-models.js';

export function scooterMesh() {
  const g = new THREE.Group();
  g.name = 'mission-scooter';
  const grip = 0x17181b, ply = 0xd8a25e, graphic = 0xc8452c, urethane = 0xf1e6c8, bushing = 0xe0b13a, steel = 0xb7bec6;
  const matteParts = [], steelParts = [];
  const placed = new THREE.Object3D();
  const add = (geo, colour, x, y, z, rx = 0, rz = 0) => {
    placed.position.set(x, y, z);
    placed.rotation.set(rx, 0, rz);
    placed.updateMatrix();
    geo.applyMatrix4(placed.matrix);
    const tint = new THREE.Color(colour);
    const count = geo.attributes.position.count;
    const rgb = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) tint.toArray(rgb, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    (colour === steel ? steelParts : matteParts).push(geo);
  };
  const DECK_Y = 0.105, HALF = 0.31, KICK = 0.12, TILT = 0.32;
  add(new THREE.BoxGeometry(0.205, 0.004, HALF * 2), grip, 0, DECK_Y + 0.008, 0);
  add(new THREE.BoxGeometry(0.205, 0.012, HALF * 2), ply, 0, DECK_Y, 0);
  add(new THREE.BoxGeometry(0.16, 0.002, HALF * 1.6), graphic, 0, DECK_Y - 0.007, 0);
  for (const s of [-1, 1]) {
    const zc = s * (HALF + Math.cos(TILT) * KICK * 0.5);
    const yc = DECK_Y + Math.sin(TILT) * KICK * 0.5;
    add(new THREE.BoxGeometry(0.205, 0.012, KICK), ply, 0, yc, zc, -s * TILT);
    add(new THREE.BoxGeometry(0.205, 0.004, KICK), grip, 0, yc + 0.008 * Math.cos(TILT), zc - s * 0.008 * Math.sin(TILT), -s * TILT);
    const tz = s * 0.22;
    add(new THREE.BoxGeometry(0.06, 0.012, 0.08), steel, 0, DECK_Y - 0.012, tz);
    add(new THREE.CylinderGeometry(0.018, 0.018, 0.025, 10), bushing, 0, DECK_Y - 0.03, tz);
    add(new THREE.BoxGeometry(0.17, 0.02, 0.03), steel, 0, 0.05, tz);
    add(new THREE.CylinderGeometry(0.005, 0.005, 0.2, 8), steel, 0, 0.028, tz, 0, Math.PI / 2);
    for (const x of [-0.095, 0.095]) add(new THREE.CylinderGeometry(0.028, 0.028, 0.034, 16), urethane, x, 0.028, tz, 0, Math.PI / 2);
  }
  for (const [parts, roughness, metalness] of [[matteParts, 0.6, 0], [steelParts, 0.3, 0.85]]) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness }));
    mesh.castShadow = true;
    g.add(mesh);
    for (const part of parts) part.dispose();
  }
  return g;
}

function paintedMesh(parts, roughness, metalness) {
  const painted = parts.map(({ geometry, colour }) => {
    const tint = new THREE.Color(colour), count = geometry.attributes.position.count, rgb = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) tint.toArray(rgb, i * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    return geometry;
  });
  const mesh = new THREE.Mesh(mergeGeometries(painted), new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness }));
  mesh.castShadow = true;
  for (const geometry of painted) geometry.dispose();
  return mesh;
}

export const KICK_SCOOTER = { deckY: 0.15, barY: 1.02, barZ: -0.44, barHalf: 0.23, footX: 0.05, footZ: 0.14 };

export function kickScooterMesh() {
  const { deckY, barY, barZ, barHalf } = KICK_SCOOTER;
  const BLACK = 0x1c1e22, RUBBER = 0x101113, RED = 0xc8302c, STEEL = 0xaab2ba, LAMP = 0xfff3d0;
  const matte = [], metal = [];
  const at = (list, geometry, colour, x, y, z, rx = 0, rz = 0) => {
    geometry.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(1, 1, 1)));
    list.push({ geometry, colour });
  };
  const wheelR = 0.11, frontZ = -0.53, backZ = 0.45, stemLong = Math.hypot(barY - 0.16, barZ - frontZ + 0.02);
  at(matte, new THREE.BoxGeometry(0.17, 0.05, 0.62), BLACK, 0, deckY - 0.03, 0.05);
  at(matte, new THREE.BoxGeometry(0.15, 0.006, 0.56), RUBBER, 0, deckY - 0.002, 0.05);
  at(matte, new THREE.BoxGeometry(0.176, 0.012, 0.6), RED, 0, deckY - 0.045, 0.05);
  at(matte, new THREE.BoxGeometry(0.06, 0.05, 0.24), BLACK, 0, deckY + 0.01, -0.36, 0.5);
  for (const z of [frontZ, backZ]) {
    at(matte, new THREE.TorusGeometry(wheelR - 0.025, 0.025, 10, 22), RUBBER, 0, wheelR, z, 0, 0);
    matte.at(-1).geometry.translate(0, -wheelR, -z).rotateY(Math.PI / 2).translate(0, wheelR, z);
    at(metal, new THREE.CylinderGeometry(wheelR - 0.04, wheelR - 0.04, 0.03, 18), STEEL, 0, wheelR, z, 0, Math.PI / 2);
  }
  at(matte, new THREE.BoxGeometry(0.07, 0.012, 0.2), BLACK, 0, wheelR * 2 + 0.015, backZ - 0.01, 0.18);
  at(matte, new THREE.CylinderGeometry(0.022, 0.026, stemLong, 12), BLACK, 0, (barY + 0.16) / 2, (barZ + frontZ) / 2, Math.atan2(barZ - frontZ, barY - 0.16));
  at(metal, new THREE.CylinderGeometry(0.012, 0.012, barHalf * 2, 10), STEEL, 0, barY, barZ, 0, Math.PI / 2);
  for (const side of [-1, 1]) at(matte, new THREE.CylinderGeometry(0.018, 0.018, 0.11, 10), RUBBER, side * (barHalf - 0.055), barY, barZ, 0, Math.PI / 2);
  at(matte, new THREE.SphereGeometry(0.03, 12, 8), LAMP, 0, barY - 0.08, barZ - 0.035);
  const group = new THREE.Group();
  group.name = 'ride-scooter';
  group.add(paintedMesh(matte, 0.6, 0), paintedMesh(metal, 0.3, 0.85));
  return group;
}

export async function cycleMesh(name) {
  const { geometry, map } = await loadVehicle(name);
  const bike = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0.15 }));
  bike.scale.setScalar(METRES_PER_UNIT);
  bike.rotation.y = Math.PI;
  bike.castShadow = true;
  const group = new THREE.Group();
  group.name = `ride-${name}`;
  group.add(bike);
  return group;
}
