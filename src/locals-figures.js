import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { fitToHeight } from './character-model.js';
import { createFigure } from './walk-figure.js';
import { createPose } from './figure-pose.js';
import { METRES_PER_UNIT } from './geo.js';
import { nightMaterials } from './walk-night.js';

const M = 1 / METRES_PER_UNIT;
const DIR = 'assets/characters/3d/';
const TAU = Math.PI * 2;
const SEAT_M = 0.47;
const LOOK_LIMIT = 1.1;

const PEOPLE = {
  musica: { file: 'passante-1', tall: 1.66, look: { shirt: 0xb23a2c, trousers: 0x5a6136, hair: 0x3a2a1c }, solids: [{ x: 0, z: 0, r: 0.35 }] },
  avo: { file: 'passante-3', tall: 1.68, look: { shirt: 0x4a3428, hair: 0xd8d2c6 }, solids: [{ x: 0, z: 0.05, w: 1.7, d: 0.75 }] },
  castanhas: { file: 'passante-5', tall: 1.78, look: { shirt: 0x8d8f92, trousers: 0x1c1c20, skin: 0x6b4630, hair: 0x15110f }, solids: [{ x: 0, z: 0, r: 0.35 }, { x: 0, z: -0.85, w: 1.15, d: 0.8 }] },
  estudante: { file: 'passante-2', tall: 1.76, look: { shirt: 0x15161a, trousers: 0x15161a, hair: 0x1a1512 }, solids: [{ x: 0, z: 0, r: 0.4 }] },
  vizinha: { file: 'passante-4', tall: 1.58, look: { shirt: 0x4b1f33, hair: 0xc9c4bc }, solids: [{ x: 0, z: 0, r: 0.35 }] },
  bola: { file: 'passante-7', tall: 1.4, look: { shirt: 0x2f6b3c, trousers: 0x8a6f4d }, solids: [{ x: 0, z: 0, r: 0.35 }] },
};

function painter() {
  const parts = [];
  const place = new THREE.Object3D();
  return {
    add(geometry, colour, [x, y, z], [rx, ry, rz] = [0, 0, 0], [sx, sy, sz] = [1, 1, 1]) {
      place.position.set(x, y, z);
      place.rotation.set(rx, ry, rz);
      place.scale.set(sx, sy, sz);
      place.updateMatrix();
      const flat = geometry.index ? geometry.toNonIndexed() : geometry;
      flat.applyMatrix4(place.matrix);
      flat.deleteAttribute('uv');
      const count = flat.attributes.position.count;
      const rgb = new Float32Array(count * 3);
      const tints = Array.isArray(colour) ? colour.map((c) => new THREE.Color(c)) : [new THREE.Color(colour)];
      for (let i = 0; i < count; i++) tints[Math.floor(i / 3) % tints.length].toArray(rgb, i * 3);
      flat.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
      parts.push(flat);
    },
    geometry() {
      const merged = mergeGeometries(parts);
      for (const part of parts) part.dispose();
      return merged;
    },
    mesh(name) {
      const mesh = new THREE.Mesh(this.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }));
      mesh.name = `local-${name}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    },
  };
}

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const tube = (top, bottom, h, sides = 12, open = false) => new THREE.CylinderGeometry(top, bottom, h, sides, 1, open);
const ball = (r, detail = 1) => new THREE.IcosahedronGeometry(r, detail);

const WOOD = 0xb9793f, DARK_WOOD = 0x4d2f1c, BLACK = 0x17171a, STRING = 0xe9e2d0;

function cavaquinho() {
  const p = painter();
  const face = [Math.PI / 2, 0, 0];
  p.add(tube(0.105, 0.105, 0.062, 22), WOOD, [0, 0, 0], face);
  p.add(tube(0.08, 0.08, 0.062, 20), WOOD, [-0.13, 0, 0], face);
  p.add(tube(0.03, 0.03, 0.004, 16), BLACK, [-0.08, 0, -0.033], face);
  p.add(box(0.03, 0.055, 0.008), DARK_WOOD, [0.045, 0, -0.034]);
  p.add(box(0.27, 0.036, 0.022), DARK_WOOD, [-0.32, 0, -0.024]);
  p.add(box(0.085, 0.052, 0.02), DARK_WOOD, [-0.49, 0, -0.016]);
  for (const y of [-0.012, -0.004, 0.004, 0.012]) p.add(box(0.5, 0.0016, 0.0016), STRING, [-0.21, y, -0.038]);
  return p.mesh('cavaquinho');
}

function musicCase() {
  const p = painter();
  p.add(box(0.72, 0.07, 0.28), BLACK, [0.55, 0.035, -0.55], [0, 0.35, 0]);
  p.add(box(0.66, 0.012, 0.22), 0x8c2432, [0.55, 0.074, -0.55], [0, 0.35, 0]);
  p.add(box(0.72, 0.28, 0.05), BLACK, [0.6, 0.18, -0.4], [0.35, 0.35, 0]);
  for (const [x, z] of [[0.4, -0.5], [0.52, -0.6], [0.6, -0.5], [0.68, -0.62]]) p.add(tube(0.016, 0.016, 0.006, 8), 0xd9b04a, [x, 0.084, z]);
  return p.mesh('case');
}

function bench() {
  const p = painter();
  for (const z of [-0.2, -0.07, 0.06]) p.add(box(1.5, 0.035, 0.11), WOOD, [0, SEAT_M - 0.02, z + 0.08]);
  for (const y of [0.62, 0.78]) p.add(box(1.5, 0.11, 0.03), WOOD, [0, y, 0.31], [0.14, 0, 0]);
  for (const x of [-0.6, 0.6]) {
    p.add(box(0.06, SEAT_M - 0.03, 0.06), BLACK, [x, (SEAT_M - 0.03) / 2, -0.06]);
    p.add(box(0.06, 0.88, 0.05), BLACK, [x, 0.44, 0.33], [0.1, 0, 0]);
    p.add(box(0.05, 0.05, 0.42), BLACK, [x, SEAT_M - 0.06, 0.13]);
  }
  p.add(box(0.14, 0.16, 0.09), 0xc9a878, [0.42, SEAT_M + 0.08, 0.04], [0, 0.3, 0]);
  return p.mesh('bench');
}

function pigeonGeometry() {
  const p = painter();
  const GREY = 0x7f8794, DARK = 0x4a505c, NECK = 0x4f7a68;
  p.add(new THREE.SphereGeometry(0.075, 10, 7), GREY, [0, 0.13, 0], [0.25, 0, 0], [0.85, 0.85, 1.5]);
  p.add(box(0.07, 0.014, 0.12), DARK, [0, 0.1, 0.15], [0.2, 0, 0]);
  for (const x of [-0.056, 0.056]) p.add(new THREE.SphereGeometry(0.06, 7, 5), DARK, [x, 0.135, 0.035], [0.2, 0, 0], [0.3, 0.7, 1.5]);
  p.add(tube(0.028, 0.045, 0.09, 8), NECK, [0, 0.19, -0.085], [-0.35, 0, 0]);
  p.add(new THREE.SphereGeometry(0.036, 8, 6), GREY, [0, 0.245, -0.105]);
  p.add(new THREE.ConeGeometry(0.01, 0.035, 5), 0x2d2a28, [0, 0.24, -0.15], [-Math.PI / 2, 0, 0]);
  for (const x of [-0.025, 0.025]) p.add(tube(0.006, 0.006, 0.07, 4), 0xc4584a, [x, 0.035, 0]);
  return p.geometry();
}

function cart() {
  const p = painter();
  const RED = 0xa8322b, CREAM = 0xf0e3c8, IRON = 0x2b2b2e;
  p.add(box(1.05, 0.42, 0.6), RED, [0, 0.62, -0.85]);
  p.add(box(1.12, 0.04, 0.68), CREAM, [0, 0.85, -0.85]);
  p.add(box(0.9, 0.05, 0.01), CREAM, [0, 0.72, -1.156]);
  for (const x of [-0.56, 0.56]) {
    p.add(new THREE.TorusGeometry(0.26, 0.022, 6, 22), IRON, [x, 0.29, -0.85], [0, Math.PI / 2, 0]);
    for (let k = 0; k < 4; k++) p.add(box(0.016, 0.5, 0.02), IRON, [x, 0.29, -0.85], [(k * Math.PI) / 4, 0, 0]);
    p.add(tube(0.035, 0.035, 0.06, 10), IRON, [x, 0.29, -0.85], [0, 0, Math.PI / 2]);
  }
  p.add(box(0.05, 0.42, 0.05), IRON, [0.4, 0.21, -0.62]);
  p.add(tube(0.23, 0.19, 0.16, 20, true), IRON, [-0.2, 0.95, -0.85]);
  p.add(tube(0.21, 0.21, 0.01, 20), 0x4a1c10, [-0.2, 0.99, -0.85]);
  for (let k = 0; k < 17; k++) {
    const far = 0.045 * Math.sqrt(k), turn = k * 2.4;
    p.add(ball(0.032, 1), [0x5a2d17, 0x6b3a1e, 0x4a2412], [-0.2 + Math.cos(turn) * far, 1.01, -0.85 + Math.sin(turn) * far], [0, turn, 0], [1.1, 0.72, 0.95]);
  }
  for (let k = 0; k < 4; k++) p.add(new THREE.ConeGeometry(0.05, 0.17, 9, 1, true), CREAM, [0.24 + (k % 2) * 0.13, 0.95, -0.95 + Math.floor(k / 2) * 0.15], [Math.PI, 0, 0]);
  p.add(tube(0.016, 0.016, 1.75, 8), IRON, [0.46, 1.6, -0.85]);
  const shade = new THREE.ConeGeometry(0.98, 0.34, 12, 1, true);
  p.add(shade, [RED, CREAM], [0.2, 2.42, -0.8], [0, 0, 0.06]);
  return p.mesh('cart');
}

function apron() {
  const p = painter();
  const CLOTH = 0xe8dcc0;
  p.add(new THREE.CylinderGeometry(0.19, 0.24, 0.62, 14, 1, true, Math.PI - 1.15, 2.3), CLOTH, [0, 0.84, -0.03], [0, 0, 0], [1.02, 1, 0.92]);
  p.add(new THREE.CylinderGeometry(0.2, 0.2, 0.045, 24, 1, true), 0x7a2a24, [0, 1.12, -0.02], [0, 0, 0], [1.04, 1, 0.94]);
  return p.mesh('apron');
}

function cape() {
  const profile = [[0.085, 1.47], [0.14, 1.45], [0.215, 1.4], [0.25, 1.28], [0.265, 1.05], [0.3, 0.72], [0.34, 0.36]];
  const FOLDS = 11, OPEN = 0.95;
  const lathe = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 44, Math.PI + OPEN, TAU - OPEN * 2);
  const at = lathe.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i), z = at.getZ(i);
    const fold = 1 + Math.sin(Math.atan2(x, z) * FOLDS) * 0.055 * Math.min(1, Math.max(0, (1.3 - y) / 0.6));
    at.setXYZ(i, x * fold, y, z * fold * 0.8 + 0.015);
  }
  lathe.computeVertexNormals();
  const p = painter();
  p.add(lathe, 0x131318, [0, 0, 0]);
  return p.mesh('cape');
}

function folder() {
  const p = painter();
  p.add(box(0.23, 0.3, 0.03), 0x18181c, [0, 0, 0]);
  p.add(box(0.215, 0.285, 0.018), 0xf3efe4, [0, 0.004, 0]);
  ['#c8372d', '#2f62b5', '#e2b13c'].forEach((colour, k) => p.add(box(0.018, 0.16, 0.004), colour, [0.06 + k * 0.022, -0.2, -0.014], [0, 0, (k - 1) * 0.12]));
  return p.mesh('folder');
}

function broom() {
  const p = painter();
  p.add(tube(0.012, 0.012, 0.95, 8), WOOD, [0, 0.6, 0]);
  p.add(tube(0.03, 0.045, 0.08, 10), 0x8a2d2d, [0, 0.21, 0], [0, 0, 0], [1.6, 1, 0.8]);
  p.add(tube(0.05, 0.1, 0.19, 12), 0xd3b065, [0, 0.095, 0], [0, 0, 0], [1.6, 1, 0.6]);
  return p.mesh('broom');
}

function scarf() {
  const p = painter();
  const RED = 0xc8302c, WHITE = 0xf4efe6;
  for (let k = 0; k < 10; k++) p.add(new THREE.TorusGeometry(0.082, 0.03, 7, 4, TAU / 10), k % 2 ? RED : WHITE, [0, 1.07, 0.0], [Math.PI / 2 - 0.12, 0, (k * TAU) / 10], [1, 1.02, 1]);
  for (let k = 0; k < 5; k++) p.add(box(0.066, 0.058, 0.018), k % 2 ? WHITE : RED, [-0.045, 1.02 - k * 0.056, -0.112 - k * 0.002], [0.04, 0, 0.03]);
  return p.mesh('scarf');
}

function football() {
  const p = painter();
  const shape = ball(0.11, 3);
  const corners = [...new Set(Array.from({ length: 60 }, (_, i) => {
    const seed = new THREE.IcosahedronGeometry(1, 0).attributes.position;
    return [seed.getX(i), seed.getY(i), seed.getZ(i)].map((v) => v.toFixed(3)).join();
  }))].map((key) => new THREE.Vector3(...key.split(',').map(Number)));
  const at = shape.attributes.position, mid = new THREE.Vector3(), v = new THREE.Vector3();
  const colours = [];
  for (let i = 0; i < at.count; i += 3) {
    mid.set(0, 0, 0);
    for (let k = 0; k < 3; k++) mid.add(v.fromBufferAttribute(at, i + k));
    mid.normalize();
    colours.push(corners.some((c) => c.angleTo(mid) < 0.33) ? 0x1d1d22 : 0xf4f2ec);
  }
  p.add(shape, colours, [0, 0, 0]);
  return p.mesh('ball');
}

function steam() {
  const PUFFS = 7;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PUFFS * 3), 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(Float32Array.from({ length: PUFFS }, (_, i) => i / PUFFS), 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: 'attribute float aSeed; uniform float uTime; varying float vAge; void main() { vAge = fract(aSeed + uTime * 0.22); vec3 at = vec3(sin(aSeed * 40.0 + vAge * 4.0) * 0.07 * (0.4 + vAge), vAge * 0.8, cos(aSeed * 25.0 + vAge * 3.0) * 0.05); vec4 seen = modelViewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * seen; gl_PointSize = projectionMatrix[1][1] * (9.0 + 24.0 * vAge) / -seen.z; }',
    fragmentShader: 'varying float vAge; void main() { float far = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, far) * sin(vAge * 3.1416) * 0.3; gl_FragColor = vec4(vec3(0.93), a); }',
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'local-steam';
  points.frustumCulled = false;
  points.position.set(-0.2, 1.05, -0.85);
  return points;
}

const DYES = {
  blackSuit: `float cold = smoothstep(-0.02, 0.02, diffuseColor.b - diffuseColor.r + 0.03);
float dark = 1.0 - smoothstep(0.14, 0.24, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
diffuseColor.rgb *= mix(1.0, 0.22, cold * dark);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.333))), cold);`,
  redJacket: `float denim = smoothstep(0.1, 0.3, (diffuseColor.b - diffuseColor.r) / max(diffuseColor.b, 0.02));
float weave = dot(diffuseColor.rgb, vec3(0.333));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.9, 0.34, 0.24) * weave, denim);`,
};

function dye(root, name) {
  root.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    mesh.material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n${DYES[name]}`);
    };
    mesh.material.customProgramCacheKey = () => `local-${name}`;
  });
}

const at = (x, y, z) => new THREE.Vector3(x, y, z);

function centredOn(root, bone, mesh) {
  const spot = root.worldToLocal(bone.getWorldPosition(at(0, 0, 0)));
  mesh.position.x = spot.x;
  mesh.position.z = spot.z;
  return mesh;
}

const BUILD = {
  musica({ root }) {
    dye(root, 'redJacket');
    const small = cavaquinho();
    small.position.set(0.06, 1.03, -0.2);
    small.rotation.set(-0.12, 0.12, -0.32);
    root.add(small, musicCase());
    const stop = at(-0.36, 0.0, -0.01), strum = at(0.03, 0, -0.07);
    const hand = at(0, 0, 0);
    return ({ pose, clock, busy, still }) => {
      small.updateMatrix();
      const swing = still ? 0 : Math.sin(clock * TAU * (busy ? 3.57 : 1.79)) * (busy ? 0.05 : 0.03);
      const slide = still ? 0 : Math.sin(clock * 0.9) * 0.04;
      pose('leftArm', hand.set(stop.x + slide, stop.y - 0.035, stop.z + 0.03).applyMatrix4(small.matrix), at(-0.5, -1, 0.25));
      pose('rightArm', hand.set(strum.x + 0.05, strum.y + swing + 0.03, strum.z).applyMatrix4(small.matrix), at(0.8, -0.7, 0.4));    };
  },
  avo({ root, body, bone, lite }) {
    root.updateWorldMatrix(true, true);
    const hip = root.worldToLocal(bone('LeftUpLeg').getWorldPosition(at(0, 0, 0)));
    body.position.y = SEAT_M + 0.085 - hip.y;
    body.position.z = 0.02;
    body.rotation.order = 'YXZ';
    body.rotation.x = -0.16;
    root.add(bench());
    const count = lite ? 4 : 6;
    const flock = new THREE.InstancedMesh(pigeonGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), count);
    flock.name = 'local-pigeons';
    flock.castShadow = true;
    flock.frustumCulled = false;
    root.add(flock);
    const birds = Array.from({ length: count }, (_, i) => ({ far: 1.15 + (i % 3) * 0.34, turn: -1.05 + (i / (count - 1)) * 2.1, face: i * 1.9, seed: i * 0.37 }));
    const place = new THREE.Object3D();
    let feast = 0;
    return ({ pose, clock, dt, still, cue }) => {
      if (cue === 'crumbs') feast = 5;
      feast = Math.max(0, feast - dt);
      const throwing = still ? 0 : Math.max(0, Math.sin(clock * (feast ? 3.2 : 0.8)) - (feast ? 0 : 0.6)) * (feast ? 1 : 2.2);
      pose('leftLeg', at(-0.13, 0.09, -0.29), at(-0.1, 0.6, -1));
      pose('rightLeg', at(0.13, 0.09, -0.33), at(0.1, 0.6, -1));
      pose('leftArm', at(-0.12, SEAT_M + 0.17, -0.2), at(-1, -0.4, 0.4));
      pose('rightArm', at(0.17 + throwing * 0.06, SEAT_M + 0.2 + throwing * 0.17, -0.22 - throwing * 0.2), at(1, -0.5, 0.4));
      const near = Math.min(1, feast);
      birds.forEach((bird, i) => {
        const peck = still ? (i % 2) * 0.55 : Math.max(0, Math.sin(clock * (2.2 + near * 3) + bird.seed * 9)) ** 3 * 0.85;
        const hop = still || !near ? 0 : Math.abs(Math.sin(clock * 9 + bird.seed * 7)) * 0.05 * near;
        const far = bird.far - near * 0.32, turn = bird.turn + (still ? 0 : Math.sin(clock * 0.21 + bird.seed * 5) * 0.12);
        place.position.set(Math.sin(turn) * far, hop, -Math.cos(turn) * far - 0.1);
        const toFeast = Math.PI - turn;
        place.rotation.set(0, bird.face + (still ? 0 : Math.sin(clock * 0.3 + bird.seed * 11) * 0.8), 0);
        if (near) place.rotation.y += Math.atan2(Math.sin(toFeast - place.rotation.y), Math.cos(toFeast - place.rotation.y)) * near;
        place.rotation.order = 'YXZ';
        place.rotation.x = -peck;
        place.updateMatrix();
        flock.setMatrixAt(i, place.matrix);
      });
      flock.instanceMatrix.needsUpdate = true;
    };
  },
  castanhas({ root, bone }) {
    const smoke = steam();
    root.add(cart(), centredOn(root, bone('Spine'), apron()), smoke);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.19, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0xf0e3c8, side: THREE.DoubleSide }));
    cone.name = 'local-cone';
    cone.rotation.x = Math.PI;
    cone.visible = false;
    root.add(cone);
    let offering = 0;
    return ({ pose, clock, dt, still, cue }) => {
      if (cue === 'cone') offering = 4;
      offering = Math.max(0, offering - dt);
      const give = Math.min(1, offering, (4 - offering) * 2 + (still ? 1 : 0));
      const turn = still ? 0 : clock * 1.7;
      pose('rightArm', at(-0.02 + Math.cos(turn) * 0.05, 1.1, -0.62 + Math.sin(turn) * 0.05), at(1, -0.8, 0.5));
      pose('leftArm', at(-0.3, 0.93 + give * 0.36, -0.45 - give * 0.2), at(-1, -0.8, 0.5));
      cone.visible = give > 0.05;
      cone.position.set(-0.3, 0.93 + give * 0.4, -0.57 - give * 0.2);
      smoke.visible = !still;
      smoke.material.uniforms.uTime.value = clock;
    };
  },
  estudante({ root }) {
    dye(root, 'blackSuit');
    const papers = folder();
    papers.position.set(-0.02, 1.02, -0.215);
    papers.rotation.set(-0.12, 0, 0.08);
    root.add(cape(), papers);
    let hello = 0;
    return ({ pose, clock, dt, still, cue }) => {
      if (cue === 'hello') hello = 2.4;
      hello = Math.max(0, hello - dt);
      const up = Math.min(1, hello * 2);
      const wave = still ? 0 : Math.sin(clock * 11) * 0.07 * up;
      pose('leftArm', at(-0.1, 0.95, -0.22), at(-0.8, -1, 0.4));
      pose('rightArm', at(0.08 + up * 0.26 + wave, 0.94 + up * 0.62, -0.23 + up * 0.03), at(1, -1, 0.3));
    };
  },
  vizinha({ root }) {
    const brush = broom();
    root.add(brush);
    const low = at(0, 0.66, 0), high = at(0, 0.95, 0), hand = at(0, 0, 0);
    return ({ pose, clock, busy, still }) => {
      const sweep = still || busy ? 0 : Math.sin(clock * 1.9);
      brush.position.set(0.05 + sweep * 0.16, 0.01, -0.46 - Math.abs(sweep) * 0.03);
      brush.rotation.set(0.22, 0, 0.05 + sweep * 0.12);
      brush.updateMatrix();
      pose('rightArm', hand.copy(low).applyMatrix4(brush.matrix), at(1, -0.8, 0.5));
      pose('leftArm', hand.copy(high).applyMatrix4(brush.matrix), at(-1, -0.8, 0.5));
    };
  },
  bola({ root, bone }) {
    const toy = football();
    root.add(centredOn(root, bone('neck') ?? bone('Neck') ?? bone('Head'), scarf()), toy);
    return ({ pose, clock, still, height }) => {
      const idle = Math.abs(Math.sin(clock * 2.6));
      const up = height ?? (still ? 0 : idle);
      const lift = still && height == null ? 0 : (1 - Math.min(1, up * 3)) * 0.16;
      const resting = still && height == null;
      toy.position.set(0.11, resting ? 0.11 : 0.36 + up * (height == null ? 0.34 : 0.6),resting ? -0.36 : -0.37);
      toy.rotation.set(clock * (resting ? 0 : 2.4), 0, 0.4);
      if (!resting) pose('rightLeg', at(0.1, 0.08 + lift, -0.12 - lift * 0.9), at(0, 0.2, -1));
    };
  },
};

function trianglesOf(root) {
  let total = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    total += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
  });
  return Math.round(total);
}

export const solidsOf = (id) => PEOPLE[id].solids;

export function standInFor(id) {
  const figure = createFigure(PEOPLE[id].look);
  figure.root.name = `local-${id}`;
  const look = nightMaterials(figure.root);
  return { root: figure.root, triangles: trianglesOf(figure.root), update: (dt, { night = 0 } = {}) => look.apply(night), dispose: figure.dispose };
}

const loader = new GLTFLoader();
let idleLoad = null;
const loadIdle = () => {
  idleLoad ??= loader.loadAsync(`${DIR}heroi-idle.glb`)
    .then(({ animations: [clip] }) => new THREE.AnimationClip('local-idle', clip.duration, clip.tracks.filter((track) => track.name.endsWith('.quaternion'))))
    .catch((error) => {
      idleLoad = null;
      throw error;
    });
  return idleLoad;
};

function skinBox(model) {
  const all = new THREE.Box3();
  model.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    o.computeBoundingBox();
    all.union(o.boundingBox.clone().applyMatrix4(o.matrixWorld));
  });
  return all;
}

async function loadPerson(file, tall) {
  const [gltf, idle] = await Promise.all([loader.loadAsync(`${DIR}crowd/${file}.glb`), loadIdle()]);
  const model = fitToHeight(gltf.scene, tall);
  const body = new THREE.Group();
  body.rotation.y = Math.PI;
  body.add(model);
  const root = new THREE.Group();
  root.add(body);
  const bones = {};
  model.traverse((o) => { if (o.isBone) bones[o.name.replace(/^.*[:_]/, '')] ??= o; });
  root.updateWorldMatrix(true, true);
  const headAtRest = bones.Head.getWorldQuaternion(new THREE.Quaternion()).invert();
  const mixer = new THREE.AnimationMixer(model);
  mixer.clipAction(idle).play();
  mixer.update(0);
  root.updateWorldMatrix(true, true);
  model.position.y -= skinBox(model).min.y;
  const across = bones.RightArm.getWorldPosition(at(0, 0, 0)).sub(bones.LeftArm.getWorldPosition(at(0, 0, 0)));
  body.rotation.y += Math.atan2(across.z, across.x);
  root.scale.setScalar(M);
  return { root, body, bones, headAtRest, step: (dt) => mixer.update(dt), stop: () => mixer.stopAllAction() };
}

export async function buildLocal(id, { reducedMotion = false, lite = false } = {}) {
  const { file, tall } = PEOPLE[id];
  const person = await loadPerson(file, tall);
  const { root, body, bones } = person;
  root.name = `local-${id}`;
  root.updateWorldMatrix(true, true);
  const bone = (name) => bones[name];
  const limbs = createPose(root);
  if (!limbs) throw new Error(`no skeleton for ${id}`);
  const act = BUILD[id]({ root, body, bone, lite });
  if (lite) root.traverse((o) => { o.castShadow = false; });
  const look = nightMaterials(root);
  const target = at(0, 0, 0), bend = at(0, 0, 0), eyes = at(0, 0, 0);
  const world = new THREE.Quaternion(), above = new THREE.Quaternion(), turn = new THREE.Quaternion(), up = at(0, 1, 0);
  const pose = (limb, local, pole) => {
    root.localToWorld(target.copy(local));
    bend.copy(pole).applyQuaternion(root.quaternion).normalize();
    limbs.reach(limb, target, bend);
  };
  const head = bone('Head');
  const headAsAnimated = head.quaternion.clone();
  let glance = 0;
  const sideOf = (v) => Math.atan2(-v.x, -v.z);
  function lookAt(point, dt) {
    let wanted = 0;
    if (point) {
      const side = sideOf(root.worldToLocal(eyes.copy(point)));
      wanted = Math.abs(side) > 2 ? 0 : THREE.MathUtils.clamp(side, -LOOK_LIMIT, LOOK_LIMIT);
    }
    head.getWorldQuaternion(world);
    eyes.set(0, 0, -1).applyQuaternion(person.headAtRest).applyQuaternion(world).applyQuaternion(above.copy(root.quaternion).invert());
    glance += (wanted - sideOf(eyes) - glance) * (reducedMotion ? 1 : Math.min(1, dt * 4));
    head.parent.getWorldQuaternion(above);
    head.quaternion.copy(above.invert().multiply(turn.setFromAxisAngle(up, glance)).multiply(world));
    head.updateWorldMatrix(false, true);
  }
  let clock = 0;
  return {
    root,
    triangles: trianglesOf(root),
    update(dt, { busy = false, cue = null, height = null, visitor = null, night = 0 } = {}) {
      look.apply(night);
      clock += dt;
      head.quaternion.copy(headAsAnimated);
      person.step(reducedMotion ? 0 : dt);
      headAsAnimated.copy(head.quaternion);
      limbs.refresh();
      lookAt(visitor, dt);
      act({ pose, clock, dt, busy, cue, height, still: reducedMotion });
    },
    dispose() {
      person.stop();
      root.traverse((o) => {
        if (!o.isMesh && !o.isPoints) return;
        o.geometry.dispose();
        o.material.map?.dispose();
        o.material.dispose();
      });
    },
  };
}
