import * as THREE from 'three';
import { lcg } from './stone-data.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const CARDS_AT_UNIT_AREA = 480;
const MIN_CARDS = 18;
const MAX_CARDS = 110;
const BARK_GREY = new THREE.Color(0x7a7468);
const TRUNK_SIDES = 7;
const TRUNK_FOOT = 0.25;
const OPAQUE_UV = [0.5, 0.5];

const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];

function emptyLayer() {
  return { position: [], normal: [], color: [], aCrown: [], aCenter: [], aLeafUv: [] };
}

function pushVertex(layer, position, normal, color, isLeaf, centre, uv) {
  layer.position.push(position.x, position.y, position.z);
  layer.normal.push(normal.x, normal.y, normal.z);
  layer.color.push(...color);
  layer.aCrown.push(isLeaf ? 1 : 0);
  layer.aCenter.push(...centre);
  layer.aLeafUv.push(...uv);
}

export function cardCount({ rx, ry }) {
  return Math.round(Math.min(MAX_CARDS, Math.max(MIN_CARDS, rx * (rx + ry) * CARDS_AT_UNIT_AREA)));
}

function addCrownLeaves(layer, crown, random) {
  const count = cardCount(crown);
  const half = Math.sqrt((crown.rx * (crown.rx + crown.ry) * 2) / count) * 0.92;
  const outward = new THREE.Vector3();
  const facing = new THREE.Vector3();
  const across = new THREE.Vector3();
  const up = new THREE.Vector3();
  const corner = new THREE.Vector3();
  const centre = new THREE.Vector3();
  const roll = new THREE.Quaternion();
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count;
    const ring = Math.sqrt(1 - y * y);
    const turn = i * GOLDEN_ANGLE + random() * 0.5;
    outward.set(Math.cos(turn) * ring, y, Math.sin(turn) * ring);
    const depth = 0.84 + random() * 0.24;
    centre.set(crown.cx + outward.x * crown.rx * depth, crown.cy + outward.y * crown.ry * depth, crown.cz + outward.z * crown.rx * depth);
    facing.set(outward.x + (random() - 0.5) * 0.9, outward.y + (random() - 0.3) * 0.9, outward.z + (random() - 0.5) * 0.9).normalize();
    across.set(facing.z, 0, -facing.x);
    if (across.lengthSq() < 1e-4) across.set(1, 0, 0);
    across.normalize();
    roll.setFromAxisAngle(facing, random() * Math.PI * 2);
    across.applyQuaternion(roll);
    up.crossVectors(facing, across);
    const size = half * (0.8 + random() * 0.45);
    const shade = (0.66 + 0.46 * (y * 0.5 + 0.5)) * (0.86 + random() * 0.28);
    const normal = { x: outward.x, y: outward.y * 0.8 + 0.25, z: outward.z };
    for (const [u, v] of CORNERS) {
      corner.copy(centre).addScaledVector(across, u * size).addScaledVector(up, v * size);
      pushVertex(layer, corner, normal, [shade, shade, shade], true, [crown.cx, crown.cy, crown.cz, crown.hue], [u * 0.5 + 0.5, v * 0.5 + 0.5]);
    }
  }
}

function addLimb(layer, from, to, r0, r1, bark, sides) {
  const axis = new THREE.Vector3().subVectors(to, from).normalize();
  const side = new THREE.Vector3(1, 0, 0).addScaledVector(axis, -axis.x).normalize();
  const other = new THREE.Vector3().crossVectors(axis, side);
  const ringPoint = (base, radius, angle) => {
    const normal = side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(other, Math.sin(angle));
    return { normal, position: base.clone().addScaledVector(normal, radius) };
  };
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const b = ((i + 1) / sides) * Math.PI * 2;
    const corners = [ringPoint(from, r0, b), ringPoint(from, r0, a), ringPoint(to, r1, a), ringPoint(from, r0, b), ringPoint(to, r1, a), ringPoint(to, r1, b)];
    for (const { position, normal } of corners) {
      pushVertex(layer, position, normal, [bark.r, bark.g, bark.b], false, [from.x, 0, from.z, -1], OPAQUE_UV);
    }
  }
}

function addTrunk(layer, trunk, crowns, bark) {
  const foot = new THREE.Vector3(trunk.x, -TRUNK_FOOT, trunk.z);
  const flare = new THREE.Vector3(trunk.x, trunk.height * 0.16, trunk.z);
  const fork = new THREE.Vector3(trunk.x, trunk.height * 0.62, trunk.z);
  addLimb(layer, foot, flare, trunk.radius * 1.75, trunk.radius * 1.12, bark, TRUNK_SIDES);
  addLimb(layer, flare, fork, trunk.radius * 1.12, trunk.radius * 0.92, bark, TRUNK_SIDES);
  for (const crown of crowns) {
    const reach = Math.hypot(crown.cx - trunk.x, crown.cz - trunk.z);
    if (reach > 0.4) continue;
    const tip = new THREE.Vector3(crown.cx, crown.cy, crown.cz);
    addLimb(layer, fork, tip, trunk.radius * 0.7, trunk.radius * 0.25, bark, 5);
  }
}

export function leafLayerGeometry({ crowns, trunks, bark, seed }) {
  const layer = emptyLayer();
  const random = lcg(seed);
  for (const crown of crowns) addCrownLeaves(layer, crown, random);
  const weathered = bark.clone().lerp(BARK_GREY, 0.55);
  for (const trunk of trunks) addTrunk(layer, trunk, crowns, weathered);
  const geometry = new THREE.BufferGeometry();
  const sizes = { position: 3, normal: 3, color: 3, aCrown: 1, aCenter: 4, aLeafUv: 2 };
  for (const [name, size] of Object.entries(sizes)) geometry.setAttribute(name, new THREE.Float32BufferAttribute(layer[name], size));
  geometry.computeBoundingSphere();
  return geometry;
}

export function drawLeafSprig(ctx, size, seed = 7) {
  const random = lcg(seed);
  ctx.clearRect(0, 0, size, size);
  for (let i = 0; i < 90; i++) {
    const away = Math.sqrt(random()) * size * 0.42;
    const turn = random() * Math.PI * 2;
    const tone = Math.round(150 + random() * 105);
    ctx.save();
    ctx.translate(size / 2 + Math.cos(turn) * away, size / 2 + Math.sin(turn) * away);
    ctx.rotate(turn + (random() - 0.5) * 1.6);
    ctx.fillStyle = `rgb(${tone},${tone},${tone})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, size * (0.045 + random() * 0.025), size * (0.022 + random() * 0.012), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = 'rgb(200,200,200)';
  ctx.fillRect(size * 0.47, size * 0.47, size * 0.06, size * 0.06);
}

export function leafSprigTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  drawLeafSprig(canvas.getContext('2d'), 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  return texture;
}

const LEAF_NEARNESS = /* glsl */ `
uniform float uLeafReach;
float leafNearness(vec4 rootView) {
  return 1.0 - smoothstep(uLeafReach * 0.6, uLeafReach * 0.95, length(rootView.xyz));
}
`;

export function shrinkCrownUnderLeaves(shader, reach) {
  shader.uniforms.uLeafReach = reach;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${LEAF_NEARNESS}`)
    .replace('#include <project_vertex>', `transformed = mix(transformed, aCenter.xyz, tCrown * 0.2 * leafNearness(modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)));
#include <project_vertex>`);
}

export function drawLeavesOnly(shader, { sprig, reach }) {
  shader.uniforms.uSprig = { value: sprig };
  shader.uniforms.uLeafReach = reach;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${LEAF_NEARNESS}\nattribute vec2 aLeafUv;\nvarying vec2 vLeafUv;\nvarying float vLeafKeep;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
vLeafUv = aLeafUv;`)
    .replace('#include <project_vertex>', `#include <project_vertex>
vLeafKeep = leafNearness(modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)) * mix(1.0, 1.0 - tBare * seasonW.w, aCrown);`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform sampler2D uSprig;\nvarying vec2 vLeafUv;\nvarying float vLeafKeep;')
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
    .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec4 sprig = texture2D(uSprig, vLeafUv);
  if (vCrown > 0.5 && sprig.a * vLeafKeep < 0.42) discard;
  if (vCrown <= 0.5 && vLeafKeep < 0.5) discard;
  float furrow = brgLeafN(vLeafP * vec3(7.0, 1.1, 7.0)) * 0.6 + brgLeafN(vLeafP * vec3(19.0, 3.0, 19.0)) * 0.4;
  diffuseColor.rgb *= mix(0.45 + 1.0 * furrow, 0.62 + 0.5 * sprig.r, vCrown);
}`);
}
