import * as THREE from 'three';
import route from './route.json';

const SMOOTH_POINTS = 1;
const YAW_POINTS = 2;
const LANE_M = 0.8;
const RIBBON_M = 0.7;
const RIBBON_STEP_M = 4;
const RIBBON_NEAR_M = 6;
const RIBBON_FAR_M = 90;

function smoothed(values, reach) {
  return values.map((_, i) => {
    let sum = 0;
    let count = 0;
    for (let k = Math.max(0, i - reach); k <= Math.min(values.length - 1, i + reach); k++) {
      sum += values[k];
      count++;
    }
    return sum / count;
  });
}

function unwrap(angles) {
  const out = [angles[0]];
  for (let i = 1; i < angles.length; i++) {
    let step = angles[i] - angles[i - 1];
    step -= Math.round(step / (2 * Math.PI)) * 2 * Math.PI;
    out.push(out[i - 1] + step);
  }
  return out;
}

export function createCourse({ project, heightAt, metre, startSign, finishSign, km: unit }) {
  const raw = route.points.map(([lat, lon]) => project(lat, lon));
  const xs = smoothed(raw.map((p) => p.x), SMOOTH_POINTS);
  const zs = smoothed(raw.map((p) => p.z), SMOOTH_POINTS);
  const last = raw.length - 1;
  const yaws = smoothed(unwrap(raw.map((_, i) => {
    const a = raw[Math.max(0, i - 1)];
    const b = raw[Math.min(last, i + 1)];
    return Math.hypot(b.x - a.x, b.z - a.z) > 1e-3 ? Math.atan2(b.x - a.x, b.z - a.z) : Math.atan2(b.x - raw[i].x, b.z - raw[i].z);
  })), YAW_POINTS);
  const length = last * route.step_m;

  function sample(distance) {
    const at = THREE.MathUtils.clamp(distance / route.step_m, 0, last);
    const i = Math.min(last - 1, Math.floor(at));
    const k = at - i;
    const yaw = THREE.MathUtils.lerp(yaws[i], yaws[i + 1], k);
    const x = THREE.MathUtils.lerp(xs[i], xs[i + 1], k) - Math.cos(yaw) * LANE_M * metre;
    const z = THREE.MathUtils.lerp(zs[i], zs[i + 1], k) + Math.sin(yaw) * LANE_M * metre;
    return { x, z, y: heightAt(x, z), yaw };
  }

  function ribbon() {
    const positions = [];
    const index = [];
    const count = Math.floor(length / RIBBON_STEP_M);
    for (let i = 0; i <= count; i++) {
      const p = sample((i * length) / count);
      for (const side of [-1, 1]) {
        const x = p.x + Math.cos(p.yaw) * side * RIBBON_M * 0.5 * metre;
        const z = p.z - Math.sin(p.yaw) * side * RIBBON_M * 0.5 * metre;
        positions.push(x, heightAt(x, z) + 0.15 * metre, z);
      }
      if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(index);
    const material = new THREE.MeshBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, depthTest: false, fog: false });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    return mesh;
  }

  function sign(text, colour = '#ff5a1f') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const pen = canvas.getContext('2d');
    pen.fillStyle = colour;
    pen.beginPath();
    pen.roundRect(4, 4, 248, 120, 28);
    pen.fill();
    pen.fillStyle = '#14192b';
    pen.font = '700 72px system-ui, sans-serif';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillText(text, 128, 68, 220);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: true, depthTest: false, fog: false }));
    sprite.renderOrder = 6;
    return sprite;
  }

  const group = new THREE.Group();
  group.name = 'corrida';
  const line = ribbon();
  group.add(line);
  const signs = [];
  for (let km = 0; km <= 10; km++) {
    const p = sample(Math.min(length, km * 1000));
    const board = sign(km === 0 ? startSign : km === 10 ? finishSign : `${km} ${unit}`);
    board.position.set(p.x, p.y + 5 * metre, p.z);
    group.add(board);
    signs.push(board);
  }

  const dot = new THREE.Mesh(
    new THREE.SphereGeometry(4 * metre, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, fog: false }),
  );
  dot.renderOrder = 8;
  dot.visible = false;
  group.add(dot);
  let nameBoard = null;

  return {
    group,
    setRunner(name) {
      dot.visible = !!name;
      if (nameBoard) {
        group.remove(nameBoard);
        nameBoard.material.map.dispose();
        nameBoard.material.dispose();
        nameBoard = null;
      }
      if (!name) return;
      nameBoard = sign(name, '#ffffff');
      nameBoard.renderOrder = 9;
      nameBoard.scale.set(40 * metre, 20 * metre, 1);
      group.add(nameBoard);
    },
    moveRunner(distance) {
      if (!dot.visible) return;
      const p = sample(distance);
      dot.position.set(p.x, p.y + 4 * metre, p.z);
      nameBoard.position.set(p.x, p.y + 24 * metre, p.z);
    },
    length,
    sample,
    scaleSigns(metres) {
      for (const board of signs) board.scale.set(metres * metre, metres * 0.5 * metre, 1);
    },
    showAhead(distance) {
      const first = Math.floor((distance + RIBBON_NEAR_M) / RIBBON_STEP_M);
      line.geometry.setDrawRange(first * 6, ((RIBBON_FAR_M - RIBBON_NEAR_M) / RIBBON_STEP_M) * 6);
      signs.forEach((board, km) => {
        const ahead = km * 1000 - distance;
        board.visible = ahead > 4 && ahead < 220;
      });
    },
    showAll() {
      line.geometry.setDrawRange(0, Infinity);
      for (const board of signs) board.visible = true;
    },
    setWidth(metres) {
      const positions = line.geometry.attributes.position;
      const count = Math.floor(length / RIBBON_STEP_M);
      for (let i = 0; i <= count; i++) {
        const p = sample((i * length) / count);
        [-1, 1].forEach((side, k) => {
          const x = p.x + Math.cos(p.yaw) * side * metres * 0.5 * metre;
          const z = p.z - Math.sin(p.yaw) * side * metres * 0.5 * metre;
          positions.setXYZ(2 * i + k, x, heightAt(x, z) + 0.15 * metre, z);
        });
      }
      positions.needsUpdate = true;
    },
    heights: raw.map((p) => heightAt(p.x, p.z) / metre),
  };
}
