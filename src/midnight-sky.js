import * as THREE from 'three';
import { seeded } from './midnight-core.js';

const DIGITS = {
  0: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
};
const DIGIT_WIDE = 6;
const DIGIT_TALL = 7;
export const RISE_S = 1.5;
const DARK_ENOUGH = 0.4;
const LOOKS = {
  peony: { life: 2.3, drag: 1.7, fall: 2.4, wide: 1.1, tails: 1, sparks: 1 },
  willow: { life: 4.2, drag: 1.15, fall: 3.4, wide: 0.95, tails: 1.6, sparks: 0.7 },
  ring: { life: 2.2, drag: 1.6, fall: 1.8, wide: 1.2, tails: 1, sparks: 0.6 },
  heart: { life: 2.9, drag: 2.2, fall: 1.2, wide: 1.25, tails: 1, sparks: 0.7 },
  palm: { life: 3.2, drag: 1.3, fall: 3.8, wide: 1.4, tails: 2, sparks: 0.4 },
  year: { life: 8.5, drag: 2.6, fall: 0.12, wide: 1.5, tails: 0, sparks: 0 },
};
const TAIL_GAP_S = 0.055;
const RISE_POINTS = 14;
const FLASH_M = 95;
const SPARK_M = 2.1;
const YEAR_SPARK_M = 7.5;
const GROWS_FROM_M = 200;
const GROWS_MOST = 20;

const VERTEX = `
attribute vec3 aVelocity;
attribute vec4 aLook;
attribute vec4 aColour;
attribute float aSeed;
uniform float uTime;
uniform float uMetre;
uniform float uPixels;
uniform float uGrown;
varying vec4 vColour;
void main() {
  float age = uTime - aLook.x;
  float life = aLook.y;
  vec3 at = position;
  float drag = aLook.z;
  float gone = max(age, 0.0);
  if (drag > 0.0) {
    at += aVelocity * (1.0 - exp(-drag * gone)) / drag;
    at.y -= aLook.w * uMetre * gone * gone / (1.0 + drag * gone);
  } else {
    float k = clamp(age / life, 0.0, 1.0);
    at += aVelocity * (1.0 - (1.0 - k) * (1.0 - k));
  }
  vec4 seen = modelViewMatrix * vec4(at, 1.0);
  gl_Position = projectionMatrix * seen;
  float left = 1.0 - age / life;
  bool alive = age >= 0.0 && left > 0.0;
  float twinkle = left < 0.45 ? 0.55 + 0.45 * sin(uTime * 34.0 + aSeed * 40.0) : 1.0;
  float shine = alive ? min(1.0, left * 1.9) * twinkle : 0.0;
  float size = aColour.a * uMetre * uGrown * uPixels / max(0.01, -seen.z);
  gl_PointSize = alive ? max(1.6, size) : 0.0;
  if (!alive) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  float white = aColour.a > 50.0 ? 0.0 : 0.75 * exp(-gone * 7.0);
  vec3 hot = mix(aColour.rgb, vec3(1.0), white);
  vColour = vec4(hot, shine);
}`;

const FRAGMENT = `
varying vec4 vColour;
uniform float uStrength;
void main() {
  float away = length(gl_PointCoord - 0.5) * 2.0;
  float glow = smoothstep(1.0, 0.0, away);
  gl_FragColor = vec4(vColour.rgb, vColour.a * glow * glow * uStrength);
  #include <colorspace_fragment>
}`;

const heartPoint = (turn) => [
  16 * Math.sin(turn) ** 3 / 16,
  (13 * Math.cos(turn) - 5 * Math.cos(2 * turn) - 2 * Math.cos(3 * turn) - Math.cos(4 * turn)) / 16,
  0,
];

export function digitPoints(text, stacked = false) {
  if (stacked) return [[text.slice(0, 2), 0.6], [text.slice(2), -0.6]].flatMap(([pair, up]) => digitPoints(pair).map(([x, y]) => [x, y + up, 0]));
  const points = [], half = (text.length * DIGIT_WIDE - 1) / 2;
  [...text].forEach((digit, place) => DIGITS[digit].forEach((row, r) => [...row].forEach((on, c) => {
    if (on === '1') points.push([(place * DIGIT_WIDE + c + 0.5 - half) / DIGIT_TALL, ((DIGIT_TALL - 1) / 2 - r) / DIGIT_TALL, 0]);
  })));
  return points;
}

function directions(shell, count, random, stacked) {
  if (shell.kind === 'year') return digitPoints(shell.text, stacked);
  if (shell.kind === 'heart') return Array.from({ length: count }, (_, n) => heartPoint((n / count) * Math.PI * 2));
  if (shell.kind === 'ring') {
    const tilt = (random() - 0.5) * 1.6;
    return Array.from({ length: count }, (_, n) => {
      const turn = (n / count) * Math.PI * 2;
      return [Math.cos(turn), Math.sin(turn) * Math.cos(tilt), Math.sin(turn) * Math.sin(tilt)];
    });
  }
  return Array.from({ length: count }, (_, n) => {
    const up = 1 - (2 * (n + 0.5)) / count, flat = Math.sqrt(1 - up * up), turn = n * 2.39996, pace = 0.82 + random() * 0.3;
    return [Math.cos(turn) * flat * pace, up * pace, Math.sin(turn) * flat * pace];
  });
}

export function shellPoints(shells, { sparks, tails, seed, stacked = false }) {
  const list = [];
  const random = seeded(seed);
  const tint = new THREE.Color();
  for (const shell of shells) {
    const look = LOOKS[shell.kind];
    const { r, g, b } = tint.setHex(shell.colour);
    const centre = [shell.x, shell.y, 0];
    for (let n = 0; n < RISE_POINTS; n++) list.push({ from: [shell.x * 0.8, 0, 0], speed: [shell.x * 0.2, shell.y, 0], look: [shell.at - RISE_S + n * 0.035, RISE_S, 0, 0], colour: [1, 0.78, 0.45, 1.5 * (1 - n / RISE_POINTS)] });
    list.push({ from: centre, speed: [0, 0, 0], look: [shell.at, 0.4, 1, 0], colour: [r * 0.34, g * 0.34, b * 0.34, FLASH_M] });
    for (const way of directions(shell, Math.max(12, Math.round(sparks * look.sparks)), random, stacked)) {
      const speed = way.map((k) => k * shell.size * look.wide * look.drag);
      const shown = Math.round(tails * look.tails);
      const life = look.life * (0.8 + random() * 0.2);
      for (let tail = 0; tail <= shown; tail++) {
        const fade = 1 - tail / (shown + 1);
        list.push({ from: centre, speed, look: [shell.at + tail * TAIL_GAP_S, life, look.drag, look.fall], colour: [r * fade, g * fade, b * fade, (shell.kind === 'year' ? YEAR_SPARK_M : SPARK_M) * (0.45 + 0.55 * fade)] });
      }
    }
  }
  return list;
}

export function createSky({ scene, camera, place, metre, sparks, tails, night, pixelsTall, onMap, stacked }) {
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uTime: { value: -1 }, uMetre: { value: metre }, uGrown: { value: 1 }, uPixels: { value: 1 }, uStrength: { value: 1 } },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const right = new THREE.Vector3(Math.cos(place.face), 0, Math.sin(place.face));
  const ahead = new THREE.Vector3(Math.sin(place.face), 0, -Math.cos(place.face));
  const meshes = new Set();

  const turned = ([x, y, z]) => [(right.x * x + ahead.x * z) * metre, y * metre, (right.z * x + ahead.z * z) * metre];
  function build(shells, seed) {
    const list = shellPoints(shells, { sparks, tails, seed, stacked: stacked() });
    const arrays = { position: [], aVelocity: [], aLook: [], aColour: [], aSeed: [] };
    for (const [n, { from, speed, look, colour }] of list.entries()) {
      const [x, y, z] = turned(from);
      arrays.position.push(x, y, z);
      arrays.aVelocity.push(...turned(speed));
      arrays.aLook.push(...look);
      arrays.aColour.push(...colour);
      arrays.aSeed.push((n * 0.618) % 1);
    }
    const geometry = new THREE.BufferGeometry();
    for (const [name, values] of Object.entries(arrays)) geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, name === 'aSeed' ? 1 : name === 'position' || name === 'aVelocity' ? 3 : 4));
    const mesh = new THREE.Points(geometry, material);
    mesh.name = 'midnight-sky';
    mesh.position.set(place.x, place.y, place.z);
    mesh.frustumCulled = false;
    mesh.renderOrder = 30;
    mesh.raycast = () => {};
    return mesh;
  }

  return {
    add(shells, seed = 1) {
      const mesh = build(shells, seed);
      mesh.userData.from = Math.min(...shells.map(({ at }) => at)) - RISE_S;
      mesh.userData.until = Math.max(...shells.map(({ at, kind }) => at + LOOKS[kind].life + 1));
      meshes.add(mesh);
      scene.add(mesh);
    },
    at(time) {
      const awayM = camera.position.distanceTo(place) / metre;
      const grown = onMap() ? Math.min(GROWS_MOST, Math.max(1, awayM / GROWS_FROM_M)) : 1;
      material.uniforms.uTime.value = time;
      material.uniforms.uGrown.value = grown;
      material.uniforms.uPixels.value = (pixelsTall() * camera.projectionMatrix.elements[5]) / 2;
      const dark = night() > DARK_ENOUGH;
      const blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
      if (material.blending !== blending) material.blending = blending;
      for (const mesh of meshes) {
        mesh.visible = time > mesh.userData.from && time < mesh.userData.until;
        mesh.scale.setScalar(grown);
      }
    },
    clear() {
      for (const mesh of meshes) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
      meshes.clear();
    },
    get points() { return [...meshes].filter((mesh) => mesh.visible).reduce((sum, mesh) => sum + mesh.geometry.attributes.position.count, 0); },
    dispose() {
      this.clear();
      material.dispose();
    },
  };
}
