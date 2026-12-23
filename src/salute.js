import * as THREE from 'three';

const ROCKETS_ALIVE = 6;
const LIFE_S = 2.1;
const SPEED_M = 9;
const DRAG = 1.5;
const FALL_M = 2.2;
const SPARK_M = 0.75;
const DARK_ENOUGH = 0.4;
const STEER = 0.3;
const VIEW = { lookUpM: 4.2, farther: 2.3 };

function sparkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const c = canvas.getContext('2d');
  const glow = c.createRadialGradient(16, 16, 0, 16, 16, 16);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.45, 'rgba(255,255,255,0.9)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = glow;
  c.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(canvas);
}

export function createSalute({ scene, metre, sparks, night }) {
  const total = sparks * ROCKETS_ALIVE;
  const position = new Float32Array(total * 3), colour = new Float32Array(total * 4), speed = new Float32Array(total * 3), left = new Float32Array(total);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 4));
  const material = new THREE.PointsMaterial({ size: SPARK_M * metre, map: sparkTexture(), vertexColors: true, transparent: true, depthWrite: false, fog: false, toneMapped: false });
  const points = new THREE.Points(geometry, material);
  points.name = 'salute';
  points.frustumCulled = false;
  points.visible = false;
  points.renderOrder = 30;
  scene.add(points);
  const tint = new THREE.Color();
  let next = 0;

  return {
    points,
    launch(x, y, z, hex) {
      material.blending = night() > DARK_ENOUGH ? THREE.AdditiveBlending : THREE.NormalBlending;
      tint.setHex(hex);
      for (let n = 0; n < sparks; n++) {
        const i = next++ % total;
        const up = 1 - (2 * (n + 0.5)) / sparks, flat = Math.sqrt(1 - up * up), turn = n * 2.39996;
        const pace = SPEED_M * metre * (0.85 + Math.random() * 0.3);
        position.set([x, y, z], i * 3);
        speed.set([Math.cos(turn) * flat * pace, up * pace, Math.sin(turn) * flat * pace], i * 3);
        colour.set([tint.r, tint.g, tint.b, 1], i * 4);
        left[i] = LIFE_S * (0.75 + Math.random() * 0.25);
      }
      points.visible = true;
    },
    update(dt) {
      if (!points.visible) return;
      const slow = Math.exp(-DRAG * dt);
      let alive = false;
      for (let i = 0; i < total; i++) {
        if (left[i] <= 0) continue;
        left[i] = Math.max(0, left[i] - dt);
        alive ||= left[i] > 0;
        for (let k = 0; k < 3; k++) {
          speed[i * 3 + k] *= slow;
          position[i * 3 + k] += speed[i * 3 + k] * dt;
        }
        speed[i * 3 + 1] -= FALL_M * metre * dt;
        colour[i * 4 + 3] = Math.min(1, (left[i] / LIFE_S) * 1.8);
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
      points.visible = alive;
    },
  };
}

export function watchSky(walk, target, seconds) {
  const { x, z } = walk.position;
  const { y } = walk.standAt(x, z), yaw = Math.atan2(target.x - x, z - target.z);
  let left = seconds;
  return walk.sit((dt) => {
    left -= dt;
    if (left <= 0) walk.standUp();
    return { x, y, z, face: yaw, view: yaw, pitch: 0.2 };
  }, () => ({ x, z }), {
    ...VIEW,
    input(right, ahead) { if (Math.hypot(right, ahead) > STEER) walk.standUp(); },
    jump() { walk.standUp(); },
    pose() {},
  });
}
