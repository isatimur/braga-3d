import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { S } from './geo.js';
import { t } from './i18n.js';
import { loadPropModel } from './prop-models.js';
import { pickByDistance } from './prop-far.js';

const HORSE_MODEL = 'assets/props/carousel-horse.glb';
const HORSE_HEIGHT_M = 1.05;
const KIT_BACK_Y = 0.22;

const HORSES = 8;
const LOWER_R = 3.0;
const UPPER_R = 3.2;
const DECK_Y = 0.4;
const UPPER_Y = 3.68;
const SADDLE = 1.12;
const IDLE_SPIN = 0.32;
const RIDE_SPIN = 0.62;
const REACH_M = 7.5;
const HEAR_M = 45;
const TAU = Math.PI * 2;

const PAINT = [
  { coat: 0xf4efe6, mane: 0xc9a227, saddle: 0xb3261e },
  { coat: 0x5a3a24, mane: 0x1d1a17, saddle: 0x1f5fa8 },
  { coat: 0xe8d9b5, mane: 0x7a4a2a, saddle: 0x2f7d4a },
  { coat: 0x2b2b30, mane: 0xf2e3b3, saddle: 0xc9a227 },
];

function painted(geo, color, place) {
  const g = geo.toNonIndexed();
  place(g);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
}

function box(w, h, d, color, x, y, z, rx = 0) {
  return painted(new THREE.BoxGeometry(w, h, d), color, (g) => { g.rotateX(rx); g.translate(x, y, z); });
}

function horseGeometry({ coat, mane, saddle }, scale = 1) {
  const legs = [[-0.09, 0.32, 0.55], [0.09, 0.32, -0.45], [-0.09, -0.36, -0.5], [0.09, -0.36, 0.35]];
  const parts = [
    box(0.3, 0.34, 0.86, coat, 0, 0, 0),
    box(0.2, 0.46, 0.22, coat, 0, 0.3, 0.42, -0.55),
    box(0.17, 0.2, 0.36, coat, 0, 0.55, 0.62, 0.25),
    box(0.06, 0.38, 0.3, mane, 0, 0.38, 0.33, -0.55),
    box(0.33, 0.06, 0.34, saddle, 0, 0.19, -0.02),
    box(0.34, 0.12, 0.05, saddle, 0, 0.1, 0.16),
    box(0.08, 0.36, 0.08, mane, 0, -0.05, -0.5, 0.7),
    ...legs.map(([x, z, rx]) => box(0.07, 0.42, 0.08, coat, x, -0.33, z, rx)),
  ];
  const g = mergeGeometries(parts);
  g.scale(scale, scale, scale);
  return g;
}

const RIDE_BOUNDS = new THREE.Sphere(new THREE.Vector3(0, 2.6, 0), 8);
const HORSES_SEEN_M = 160;
const HORSES_FAR = 25 * S;

export function createCarousel({ scene, dressing, walk, hud, lite = false, onEvent = () => {} }) {
  const group = new THREE.Group();
  group.name = 'carousel-ride';
  group.visible = false;
  scene.add(group);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.05 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd8b04a, roughness: 0.3, metalness: 0.85 });
  const count = lite ? HORSES / 2 : HORSES;
  const horseGeos = PAINT.map((p) => horseGeometry(p));
  const horses = PAINT.map((_, k) => {
    const n = Math.ceil(count / PAINT.length) * 2;
    const m = new THREE.InstancedMesh(horseGeos[k], material, n);
    m.count = 0;
    m.castShadow = true;
    m.boundingSphere = RIDE_BOUNDS;
    group.add(m);
    return m;
  });
  let carved = null;
  loadPropModel(HORSE_MODEL, { heightM: HORSE_HEIGHT_M, withFar: true }).then((model) => {
    const mesh = new THREE.InstancedMesh(model.geometry, model.material, count * 2);
    mesh.count = 0;
    mesh.castShadow = true;
    mesh.boundingSphere = RIDE_BOUNDS;
    mesh.name = 'carousel-horses';
    group.add(mesh);
    for (const h of horses) { h.count = 0; h.visible = false; }
    carved = { mesh, near: model.geometry, far: model.far, lift: KIT_BACK_Y - model.backY };
    layout();
  }).catch((e) => console.warn('[braga] carousel horse model off', e));
  const poleGeo = new THREE.CylinderGeometry(0.035, 0.035, 1, 8);
  const poles = new THREE.InstancedMesh(poleGeo, gold, count * 2);
  poles.boundingSphere = RIDE_BOUNDS;
  group.add(poles);

  let site = null;
  let angle = 0;
  let spin = IDLE_SPIN;
  let riding = false;
  let seatIndex = 0;
  let checkClock = 0;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const v = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const small = new THREE.Vector3(0.85, 0.85, 0.85);
  const stretch = new THREE.Vector3();
  const bobOf = (i) => 0.16 * Math.sin(angle * 3 + i * 1.7);

  function slot(i, upper) {
    const a = angle + (i / count) * TAU + (upper ? TAU / count / 2 : 0);
    const r = upper ? UPPER_R : LOWER_R;
    return { a, x: Math.cos(a) * r, z: Math.sin(a) * r };
  }

  function layout() {
    const fill = horses.map(() => 0);
    let p = 0, c = 0;
    for (const upper of [false, true]) {
      for (let i = 0; i < count; i++) {
        const s = slot(i, upper);
        const bob = bobOf(i + (upper ? 4 : 0));
        const base = upper ? UPPER_Y : DECK_Y;
        const y = base + SADDLE - 0.2 + bob;
        q.setFromAxisAngle(up, -s.a);
        const scale = upper ? small : one;
        if (carved) {
          v.set(s.x, y + carved.lift * scale.y, s.z);
          m4.compose(v, q, scale);
          carved.mesh.setMatrixAt(c++, m4);
        } else {
          v.set(s.x, y, s.z);
          m4.compose(v, q, scale);
          const k = (i + (upper ? 1 : 0)) % PAINT.length;
          horses[k].setMatrixAt(fill[k]++, m4);
        }
        const top = upper ? 4.4 : UPPER_Y - 0.1;
        v.set(s.x, (base + top) / 2, s.z);
        stretch.set(1, top - base, 1);
        m4.compose(v, q.identity(), stretch);
        poles.setMatrixAt(p++, m4);
      }
    }
    horses.forEach((h, k) => { h.count = fill[k]; h.instanceMatrix.needsUpdate = true; });
    if (carved) {
      carved.mesh.count = c;
      carved.mesh.instanceMatrix.needsUpdate = true;
    }
    poles.count = p;
    poles.instanceMatrix.needsUpdate = true;
  }

  function findSite() {
    const prop = dressing?.state?.props?.find((p) => p.kind === 'carrossel');
    const dress = scene.getObjectByName('dressing');
    if (!prop || !dress?.visible) return null;
    return { x: prop.x, y: prop.y, z: prop.z };
  }

  function seatAt() {
    const s = slot(seatIndex, false);
    const wx = site.x + s.x * S, wz = site.z + s.z * S;
    const saddleY = site.y + (DECK_Y + SADDLE + bobOf(seatIndex)) * S;
    const tangent = Math.atan2(-Math.sin(s.a), -Math.cos(s.a));
    const inward = Math.atan2(-s.x, s.z);
    return { x: wx, z: wz, y: saddleY - 0.92 * S, face: tangent, view: inward + 0.5 };
  }

  function ride() {
    if (!site || riding || walk.riding) return false;
    const w = walk.state;
    let best = 0, bestD = Infinity;
    for (let i = 0; i < count; i++) {
      const s = slot(i, false);
      const d = Math.hypot(site.x + s.x * S - w.x, site.z + s.z * S - w.z);
      if (d < bestD) { bestD = d; best = i; }
    }
    seatIndex = best;
    const ok = walk.sit(() => seatAt(), () => {
      riding = false;
      const s = slot(seatIndex, false);
      const r = 5.8 / Math.hypot(s.x, s.z);
      return { x: site.x + s.x * r * S, z: site.z + s.z * r * S };
    });
    if (ok) {
      riding = true;
      onEvent('carousel_ride', {});
    }
    return ok;
  }

  function leave() {
    if (riding) walk.standUp();
  }

  const onKey = (e) => {
    if (!walk.active || e.repeat || e.code !== 'KeyC' || e.target?.closest?.('input, textarea')) return;
    if (document.querySelector('dialog[open]')) return;
    if (riding) leave();
    else if (near()) ride();
    else return;
    e.preventDefault();
  };
  if (!hud) window.addEventListener('keydown', onKey);

  function near() {
    if (!site || !walk.active) return false;
    const w = walk.state;
    return Math.hypot(w.x - site.x, w.z - site.z) / S < REACH_M;
  }

  function syncHud() {
    if (!hud) return;
    if (riding) hud.action.set({ id: 'carousel', label: t('Сойти'), kbd: 'C', priority: 60, onPress: () => leave() });
    else if (near() && !walk.riding) hud.action.set({ id: 'carousel', label: t('Карусель'), kbd: 'C', priority: 25, onPress: () => ride() });
    else hud.action.clear('carousel');
  }

  return {
    cull(camera) {
      if (group.visible && carved) pickByDistance(carved.mesh, carved, camera, group.position, HORSES_FAR);
    },
    update(dt) {
      checkClock -= dt;
      if (checkClock <= 0) {
        checkClock = 1;
        const next = findSite();
        if (!next && riding) leave();
        site = next;
        if (!site) group.visible = false;
        if (site) group.position.set(site.x, site.y, site.z);
        group.scale.setScalar(S);
      }
      if (riding && !walk.seated) riding = false;
      const audio = walk.audio;
      if (!site) {
        if (hud) hud.action.clear('carousel');
        audio?.setOrgan(0);
        return;
      }
      spin += ((riding ? RIDE_SPIN : IDLE_SPIN) - spin) * Math.min(1, dt * 0.8);
      angle = (angle + spin * dt) % (TAU * 100);
      const d = walk.active ? Math.hypot(walk.position.x - site.x, walk.position.z - site.z) / S : 0;
      group.visible = d < HORSES_SEEN_M;
      if (group.visible) layout();
      syncHud();
      if (!walk.active) {
        audio?.setOrgan(0);
        return;
      }
      audio?.setOrgan(riding ? 0.55 : Math.max(0, 1 - d / HEAR_M) ** 2 * 0.4);
    },
    ride,
    leave,
    get state() {
      return { site, riding, angle: +angle.toFixed(3), near: near() };
    },
    dispose() {
      window.removeEventListener('keydown', onKey);
      scene.remove(group);
      horseGeos.forEach((g) => g.dispose());
      carved?.mesh.dispose();
      poleGeo.dispose();
      material.dispose();
      gold.dispose();
    },
  };
}
