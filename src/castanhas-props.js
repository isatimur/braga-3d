import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { METRES_PER_UNIT } from './geo.js';

const M = 1 / METRES_PER_UNIT;
const ARROW = [[0, 0.7], [0.5, 0.08], [0.2, 0.08], [0.2, -0.46], [-0.2, -0.46], [-0.2, 0.08], [-0.5, 0.08]];
const ARROW_EDGE = [[0, 0.86], [0.72, -0.02], [0.3, -0.02], [0.3, -0.56], [-0.3, -0.56], [-0.3, -0.02], [-0.72, -0.02]];
const ARROW_TILT = THREE.MathUtils.degToRad(48);
const EMBER_SIZE_M = 1.7;
const EMBER_UP_M = 0.75;
const EMBER_FAR_M = 110;
const WOOD = 0x8a5a33, PAPER = 0xf0e6cf, NUT = 0x5a2f18;
const CRATE = { wide: 0.42, deep: 0.3, tall: 0.16, wall: 0.02 };
const CONES = [[-0.13, -0.06], [0.13, -0.06], [0, 0], [-0.13, 0.08], [0.13, 0.08]];
const SPOTS = {
  bicycle: [0.8, 0.52],
  ebike: [0.78, 0.5],
  scooter: [0.8, -0.62],
  board: [0.2, -0.42],
};
const UP = new THREE.Vector3(0, 1, 0);

const flatShape = (points, depth) => {
  const shape = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x * M, y * M))), { depth: depth * M, bevelEnabled: false });
  return shape.rotateX(-Math.PI / 2);
};

export function arrowMesh() {
  const layer = (points, depth, color, order) => {
    const mesh = new THREE.Mesh(flatShape(points, depth), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, toneMapped: false }));
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    return mesh;
  };
  const group = new THREE.Group();
  group.name = 'castanhas-arrow';
  group.scale.setScalar(0.8);
  group.add(layer(ARROW_EDGE, 0.02, 0x3a1808, 11), layer(ARROW, 0.06, 0xffa23a, 12));
  return group;
}

const turned = new THREE.Quaternion();
const across = new THREE.Vector3();

export function tiltToCamera(arrow, camera, heading) {
  across.setFromMatrixColumn(camera.matrixWorld, 0);
  arrow.quaternion.setFromAxisAngle(across, ARROW_TILT).multiply(turned.setFromAxisAngle(UP, -heading));
}

const painted = (geometry, color) => {
  const { r, g, b } = new THREE.Color(color);
  const count = geometry.attributes.position.count;
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).map((_, i) => [r, g, b][i % 3]), 3));
  return geometry;
};

function crateGeometry() {
  const { wide, deep, tall, wall } = CRATE;
  const board = (w, h, d, x, y, z) => painted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), WOOD);
  return mergeGeometries([
    board(wide, wall, deep, 0, wall / 2, 0),
    board(wide, tall, wall, 0, tall / 2, -deep / 2),
    board(wide, tall, wall, 0, tall / 2, deep / 2),
    board(wall, tall, deep, -wide / 2, tall / 2, 0),
    board(wall, tall, deep, wide / 2, tall / 2, 0),
  ]);
}

function coneGeometry() {
  const nuts = [[0, 0.02], [0.03, -0.015], [-0.03, -0.015]].map(([x, z]) => painted(new THREE.SphereGeometry(0.032, 8, 6).translate(x, 0.3, z), NUT));
  return mergeGeometries([painted(new THREE.ConeGeometry(0.07, 0.28, 12, 1).rotateX(Math.PI).translate(0, 0.16, 0), PAPER), ...nuts]);
}

export function crateMesh(most) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const group = new THREE.Group();
  group.name = 'castanhas-crate';
  const cones = new THREE.InstancedMesh(coneGeometry(), material, most);
  const place = new THREE.Matrix4();
  for (let i = 0; i < most; i++) cones.setMatrixAt(i, place.makeTranslation(CONES[i][0], 0.02, CONES[i][1]));
  cones.castShadow = true;
  group.add(new THREE.Mesh(crateGeometry(), material), cones);
  return {
    group,
    fill(count) {
      cones.count = count;
    },
    putOn(ride, kind) {
      const [y, z] = SPOTS[kind] ?? SPOTS.ebike;
      group.position.set(0, y, z);
      ride.add(group);
    },
  };
}

const EMBER_VERTEX = `
  attribute vec4 spot;
  uniform float uTime;
  varying vec2 vAt;
  varying float vLit;
  void main() {
    vAt = position.xy * 2.0;
    vec4 seen = viewMatrix * vec4(spot.xyz + vec3(0.0, sin(uTime * 2.2 + spot.x * 3.0) * ${(0.1 * M).toFixed(4)}, 0.0), 1.0);
    float beat = 0.88 + 0.12 * sin(uTime * 5.0 + spot.z * 5.0);
    vLit = spot.w * (1.0 - smoothstep(${(EMBER_FAR_M * 0.6 * M).toFixed(2)}, ${(EMBER_FAR_M * M).toFixed(2)}, -seen.z));
    seen.xy += position.xy * ${(EMBER_SIZE_M * M).toFixed(4)} * beat * step(0.001, vLit);
    gl_Position = projectionMatrix * seen;
  }`;
const EMBER_FRAGMENT = `
  varying vec2 vAt;
  varying float vLit;
  void main() {
    float far = length(vAt);
    float core = 1.0 - smoothstep(0.16, 0.36, far);
    float halo = pow(max(0.0, 1.0 - far), 1.5);
    vec3 color = mix(vec3(1.0, 0.27, 0.03), vec3(1.0, 0.86, 0.5), core);
    gl_FragColor = vec4(color, max(core, halo * 0.9) * vLit);
  }`;

export function emberCloud(places) {
  const geometry = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry(1, 1);
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.attributes.position);
  const spots = new THREE.InstancedBufferAttribute(new Float32Array(places.flatMap(({ x, y, z }) => [x, y + EMBER_UP_M * M, z, 1])), 4);
  geometry.setAttribute('spot', spots);
  geometry.instanceCount = places.length;
  const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 } }, vertexShader: EMBER_VERTEX, fragmentShader: EMBER_FRAGMENT });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'castanhas-embers';
  mesh.renderOrder = 6;
  mesh.frustumCulled = false;
  const lit = places.map(() => true);
  const set = (i, on) => {
    lit[i] = on;
    spots.setW(i, on ? 1 : 0);
    spots.needsUpdate = true;
  };
  return {
    mesh,
    light() {
      places.forEach((_, i) => set(i, true));
    },
    take({ x, z }, reach) {
      const i = places.findIndex((place, n) => lit[n] && Math.hypot(place.x - x, place.z - z) < reach);
      if (i < 0) return null;
      set(i, false);
      return places[i];
    },
    glow(dt) {
      material.uniforms.uTime.value += dt;
    },
  };
}
