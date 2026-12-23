import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { S } from './geo.js';
import { t } from './i18n.js';

const HUB_Y = 22;
const R = 19;
const CABINS = 16;
const SPIN = 0.055;
const RIDE_SPIN = 0.09;
const REACH_M = 9;
const CABIN = 1.2;
const CABIN_DROP = 2.45;
const PAINT = [0xc8352b, 0xe9b12c, 0xf3efe6, 0x2a5fa8];
const TAU = Math.PI * 2;

function ringGeometry(lite) {
  const parts = [];
  const segs = lite ? 16 : 32;
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * TAU;
    const g = new THREE.BoxGeometry((TAU * R) / segs + 0.15, 0.3, 0.3);
    g.rotateZ(a + Math.PI / 2);
    g.translate(Math.cos(a) * R, Math.sin(a) * R, 0);
    for (const z of [-0.6, 0.6]) parts.push(g.clone().translate(0, 0, z));
  }
  const spokes = lite ? 8 : 16;
  for (let s = 0; s < spokes; s++) {
    const a = (s / spokes) * TAU;
    for (const z of [-0.6, 0.6]) {
      const g = new THREE.CylinderGeometry(0.09, 0.09, R, 6);
      g.translate(0, R / 2, 0);
      g.rotateZ(a - Math.PI / 2);
      g.translate(0, 0, z);
      parts.push(g);
    }
  }
  for (let i = 0; i < CABINS; i++) {
    const a = (i / CABINS) * TAU;
    const g = new THREE.CylinderGeometry(0.06, 0.06, 1.3, 6);
    g.rotateX(Math.PI / 2);
    g.translate(Math.cos(a) * R, Math.sin(a) * R, 0);
    parts.push(g);
  }
  return mergeGeometries(parts.map((g) => g.toNonIndexed()));
}

function cabinGeometry() {
  const box = (w, h, d, y) => new THREE.BoxGeometry(w, h, d).translate(0, y, 0).toNonIndexed();
  const post = (x, z) => new THREE.BoxGeometry(0.06, 1.3, 0.06).translate(x, -1.1, z).toNonIndexed();
  const c = CABIN / 2 - 0.03;
  const parts = [
    box(CABIN, 0.7, CABIN, -CABIN_DROP + 0.35),
    box(CABIN + 0.15, 0.1, CABIN + 0.15, -0.42),
    box(0.08, 0.4, 0.08, -0.2),
    post(-c, -c), post(c, -c), post(-c, c), post(c, c),
  ];
  return mergeGeometries(parts);
}

export function createFerris({ scene, dressing, walk, hud, lite = false, onEvent = () => {} }) {
  const group = new THREE.Group();
  group.name = 'ferris-ride';
  group.visible = false;
  scene.add(group);
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9c0c8, roughness: 0.4, metalness: 0.7 });
  const paint = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.1 });
  const glow = new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffc46b, emissiveIntensity: 1.6, roughness: 0.6 });
  const rotor = new THREE.Group();
  rotor.position.y = HUB_Y;
  group.add(rotor);
  const ringGeo = ringGeometry(lite);
  const ring = new THREE.Mesh(ringGeo, steel);
  ring.castShadow = true;
  rotor.add(ring);
  const rimGeo = new THREE.TorusGeometry(R + 0.2, 0.12, 6, lite ? 48 : 96);
  for (const z of [-0.75, 0.75]) {
    const rim = new THREE.Mesh(rimGeo, glow);
    rim.position.z = z;
    rotor.add(rim);
  }
  const bulbGeo = new THREE.SphereGeometry(0.16, 8, 6);
  const bulbs = new THREE.InstancedMesh(bulbGeo, glow, CABINS * 3);
  const m4 = new THREE.Matrix4();
  let b = 0;
  for (let i = 0; i < CABINS; i++) {
    const a = (i / CABINS) * TAU;
    for (const f of [1 / 3, 2 / 3, 1]) {
      m4.makeTranslation(Math.cos(a) * R * f, Math.sin(a) * R * f, 0.75);
      bulbs.setMatrixAt(b++, m4);
    }
  }
  rotor.add(bulbs);
  const cabinGeo = cabinGeometry();
  const cabins = new THREE.InstancedMesh(cabinGeo, paint, CABINS);
  cabins.castShadow = true;
  cabins.frustumCulled = false;
  const col = new THREE.Color();
  for (let i = 0; i < CABINS; i++) cabins.setColorAt(i, col.set(PAINT[i % PAINT.length]));
  group.add(cabins);

  let site = null;
  let angle = 0;
  let spin = SPIN;
  let riding = false;
  let seatIndex = 0;
  let checkClock = 0;
  const v = new THREE.Vector3();

  const cabinAngle = (i) => angle + (i / CABINS) * TAU;
  const hang = (i) => {
    const a = cabinAngle(i);
    return { x: Math.cos(a) * R, y: HUB_Y + Math.sin(a) * R };
  };

  function layout() {
    rotor.rotation.z = angle;
    for (let i = 0; i < CABINS; i++) {
      const h = hang(i);
      m4.makeTranslation(h.x, h.y, 0);
      cabins.setMatrixAt(i, m4);
    }
    cabins.instanceMatrix.needsUpdate = true;
  }

  function findSite() {
    const prop = dressing?.state?.props?.find((p) => p.kind === 'roda-gigante');
    const dress = scene.getObjectByName('dressing');
    if (!prop || !dress?.visible) return null;
    return { x: prop.x, y: prop.y, z: prop.z, ry: prop.ry ?? 0 };
  }

  function seatAt() {
    const h = hang(seatIndex);
    group.updateMatrixWorld();
    v.set(h.x, h.y - CABIN_DROP + 0.05, 0);
    group.localToWorld(v);
    const face = Math.PI - site.ry;
    return { x: v.x, z: v.z, y: v.y, face, view: face + 0.55 };
  }

  function lowest() {
    let best = 0, bestY = Infinity;
    for (let i = 0; i < CABINS; i++) {
      const y = hang(i).y;
      if (y < bestY) { bestY = y; best = i; }
    }
    return best;
  }

  function ride() {
    if (!site || riding || walk.riding || walk.seated) return false;
    seatIndex = lowest();
    const ok = walk.sit(() => seatAt(), () => {
      riding = false;
      group.updateMatrixWorld();
      v.set(0, 0, 5);
      group.localToWorld(v);
      return { x: v.x, z: v.z };
    });
    if (ok) {
      riding = true;
      onEvent('ferris_ride', {});
    }
    return ok;
  }

  function leave() {
    if (riding) walk.standUp();
  }

  function near() {
    if (!site || !walk.active) return false;
    const w = walk.state;
    return Math.hypot(w.x - site.x, w.z - site.z) / S < REACH_M;
  }

  const onKey = (e) => {
    if (hud || !walk.active || e.repeat || e.code !== 'KeyC' || e.target?.closest?.('input, textarea')) return;
    if (riding) leave();
    else if (near()) ride();
    else return;
    e.preventDefault();
  };
  window.addEventListener('keydown', onKey);

  function syncHud() {
    if (!hud) return;
    if (riding) hud.action.set({ id: 'ferris', label: t('Сойти'), kbd: 'C', priority: 60, onPress: () => leave() });
    else if (near() && !walk.riding && !walk.seated) hud.action.set({ id: 'ferris', label: t('Колесо'), kbd: 'C', priority: 26, onPress: () => ride() });
    else hud.action.clear('ferris');
  }

  return {
    update(dt) {
      checkClock -= dt;
      if (checkClock <= 0) {
        checkClock = 1;
        const next = findSite();
        if (!next && riding) leave();
        site = next;
        group.visible = !!site;
        if (site) {
          group.position.set(site.x, site.y, site.z);
          group.rotation.y = site.ry;
          group.scale.setScalar(S);
        }
      }
      if (riding && !walk.seated) riding = false;
      if (!site) {
        hud?.action.clear('ferris');
        return;
      }
      spin += ((riding ? RIDE_SPIN : SPIN) - spin) * Math.min(1, dt * 0.5);
      angle = (angle + spin * dt) % TAU;
      layout();
      syncHud();
    },
    ride,
    leave,
    get state() {
      return { site, riding, angle: +angle.toFixed(3), near: near(), seat: riding ? seatIndex : null };
    },
    dispose() {
      window.removeEventListener('keydown', onKey);
      scene.remove(group);
      for (const g of [ringGeo, rimGeo, bulbGeo, cabinGeo]) g.dispose();
      for (const m of [steel, paint, glow]) m.dispose();
    },
  };
}
