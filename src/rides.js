import * as THREE from 'three';
import { t } from './i18n.js';
import { METRES_PER_UNIT } from './geo.js';
import { createPose } from './figure-pose.js';
import { cycleMesh, KICK_SCOOTER, kickScooterMesh, scooterMesh } from './ride-meshes.js';
import { pedalAt, RIDES } from './rides-core.js';
import './rides.css';

const M = 1 / METRES_PER_UNIT;
const NEAR_M = 2.5;
const TICK_S = 0.25;
const ANKLE_M = 0.08;
const SEAT_M = 0.07;
const LEG_M = 0.8;
const drawn = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;
const ICONS = {
  board: drawn('M3 10c1.5 1.6 2.5 2 4 2h10c1.5 0 2.5-.4 4-2M8 15.5a1.5 1.5 0 1 0 .01 0M16 15.5a1.5 1.5 0 1 0 .01 0M8 12v3.5M16 12v3.5'),
  scooter: drawn('M15 3h3l2 14M6 17.5h9c0-3 2-5 4-5.5M5 16a2.5 2.5 0 1 0 .01 0M20 16a2.5 2.5 0 1 0 .01 0'),
  bicycle: drawn('M5.5 12a4 4 0 1 0 .01 0M18.5 12a4 4 0 1 0 .01 0M5.5 16 9 8h6.5l3 8M9 8l3 8h-6.5M12 16l4-8M7.5 6H10M15 5.5h2.5'),
  ebike: drawn('M5.5 13a3.5 3.5 0 1 0 .01 0M18.5 13a3.5 3.5 0 1 0 .01 0M5.5 16.5 8 11h2l2 5.5h2l3-9h2M6 8h4M12.5 3l-1.5 3h2.5L12 9'),
};

function rider(kind) {
  let root = null, pose = null;
  const hip = new THREE.Vector3(), other = new THREE.Vector3(), knee = new THREE.Vector3();
  const across = new THREE.Vector3(), up = new THREE.Vector3(), ahead = new THREE.Vector3();
  const legOf = () => {
    const long = pose.where('leftLeg', 0, hip).distanceTo(pose.where('leftLeg', 1, knee));
    return (long + knee.distanceTo(pose.where('leftLeg', 2, other))) * METRES_PER_UNIT;
  };
  return (figure, { mesh, crank }) => {
    if (root !== figure) {
      root = figure;
      pose = createPose(figure);
      if (pose) {
        pose.refresh();
        mesh.scale.setScalar(M * THREE.MathUtils.clamp(legOf() / LEG_M, 0.72, 1.06));
      }
    }
    if (!pose) return;
    const shadow = root.getObjectByName('walk-contact-blob');
    if (shadow) shadow.visible = false;
    mesh.updateWorldMatrix(true, false);
    const at = (x, y, z) => mesh.localToWorld(new THREE.Vector3(x, y, z));
    across.set(1, 0, 0).transformDirection(mesh.matrixWorld);
    up.set(0, 1, 0).transformDirection(mesh.matrixWorld);
    ahead.set(0, 0, -1).transformDirection(mesh.matrixWorld);
    root.rotation.order = 'YXZ';
    root.rotation.x = kind.saddle?.lean ?? 0;
    root.rotation.z = mesh.rotation.z;
    pose.refresh();
    pose.straighten(across);
    const feet = {}, bars = kind.saddle?.bars ?? [KICK_SCOOTER.barHalf - 0.05, KICK_SCOOTER.barY, KICK_SCOOTER.barZ];
    if (kind.saddle) {
      const [y, z] = kind.saddle.saddle;
      const middle = pose.where('leftLeg', 0, hip).add(pose.where('rightLeg', 0, other)).multiplyScalar(0.5);
      root.position.add(at(0, y, z).addScaledVector(up, SEAT_M * M).sub(middle));
      pose.refresh();
      for (const side of [-1, 1]) {
        const [py, pz] = pedalAt(kind.saddle, crank, side);
        feet[side] = at(side * 0.12, py + ANKLE_M, pz + 0.04);
      }
    } else {
      const { deckY, footX, footZ } = KICK_SCOOTER;
      for (const side of [-1, 1]) feet[side] = at(side * footX, deckY + ANKLE_M, 0.08 - side * footZ);
    }
    for (const side of [-1, 1]) {
      const name = side < 0 ? 'left' : 'right';
      pose.reach(`${name}Leg`, feet[side], ahead.clone().addScaledVector(up, 0.3).addScaledVector(across, side * 0.12));
      pose.reach(`${name}Arm`, at(side * bars[0], bars[1] + 0.03, bars[2] + 0.05), across.clone().multiplyScalar(side * 0.7).addScaledVector(up, -0.8));
    }
  };
}

const build = async (id) => {
  const mesh = id === 'board' ? scooterMesh() : id === 'scooter' ? kickScooterMesh() : await cycleMesh(id);
  mesh.scale.setScalar(M);
  return mesh;
};

export function installRides({ hud, walk, scene }) {
  const made = new Map();
  let parked = null, lastTap = 0, clock = 0, buttons = [], speedShown = true;
  const note = document.createElement('p');
  note.className = 'ride-note';
  note.setAttribute('role', 'status');
  const kindOf = (id) => ({ ...RIDES.find((kind) => kind.id === id), pose: id === 'board' ? null : rider(RIDES.find((kind) => kind.id === id)) });

  function getOff() {
    if (walk.riding) walk.dismount();
  }
  function putAway() {
    if (!parked) return;
    scene.remove(parked.mesh);
    parked = null;
  }
  async function take(id) {
    const tap = ++lastTap;
    if (!made.has(id)) {
      const building = build(id);
      made.set(id, building);
      building.catch(() => made.delete(id));
    }
    let mesh;
    try {
      mesh = await made.get(id);
    } catch {
      return tap === lastTap ? 'failed' : 'replaced';
    }
    if (tap !== lastTap || !walk.active) return 'replaced';
    if (walk.seated) return 'seated';
    getOff();
    putAway();
    const { x, z } = walk.position;
    mesh.position.set(x, walk.standAt(x, z).y, z);
    mesh.rotation.set(0, -walk.facing, 0);
    scene.add(mesh);
    parked = { id, mesh };
    if (!walk.mount(mesh, kindOf(id))) {
      putAway();
      return 'failed';
    }
    return 'riding';
  }
  const speedOf = ({ boostMps }) => t('до {n} км/ч').replace('{n}', Math.round(boostMps * 3.6));
  function mark() {
    const now = parked && walk.rideMesh === parked.mesh ? parked.id : null;
    for (const { id, button } of buttons) button.setAttribute('aria-pressed', String(id === now));
  }
  async function pick(id, button) {
    for (const b of buttons) b.button.removeAttribute('aria-busy');
    button.setAttribute('aria-busy', 'true');
    note.textContent = '';
    const outcome = await take(id);
    button.removeAttribute('aria-busy');
    mark();
    if (outcome === 'failed') note.textContent = t('Не удалось загрузить транспорт');
    if (outcome === 'seated') note.textContent = t('Сначала закончи игру');
    if (note.textContent) hud.say(note.textContent, { priority: 3, ms: 5000 });
    if (outcome === 'riding' && hud.openId === 'rides') hud.close('rides');
  }
  function open() {
    if (hud.openId === 'rides') {
      hud.close('rides');
      return;
    }
    const list = document.createElement('ul');
    list.className = 'ride-list';
    buttons = RIDES.map((kind) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ride-pick';
      button.dataset.ride = kind.id;
      button.innerHTML = `${ICONS[kind.id]}<span class="ride-name"></span><span class="ride-speed"></span>`;
      button.querySelector('.ride-name').textContent = t(kind.name);
      button.querySelector('.ride-speed').textContent = speedOf(kind);
      button.addEventListener('click', () => pick(kind.id, button));
      const item = document.createElement('li');
      item.append(button);
      list.append(item);
      return { id: kind.id, button };
    });
    mark();
    note.textContent = '';
    const panel = document.createElement('div');
    panel.append(note, list);
    hud.open('rides', panel, { height: 'full', title: t('Транспорт'), focus: true, onClose: () => { lastTap++; } });
  }
  const free = () => parked && walk.active && !walk.riding && !walk.seated && !hud.openId;
  function getOn() {
    if (free()) walk.mount(parked.mesh, kindOf(parked.id));
  }
  function update(dt) {
    clock -= dt;
    if (clock > 0) return;
    clock = TICK_S;
    if (parked) parked.mesh.visible = walk.active;
    const riding = walk.active ? walk.riding : null;
    if (riding && walk.rideMesh === parked?.mesh) {
      hud.action.set({ id: 'mission-off', label: t('Сойти'), kbd: 'F', priority: 50, onPress: getOff });
      hud.status('ride', speedShown ? `${Math.max(0, Math.round(riding.speedKmh))} km/h` : null);
    } else if (!riding) {
      hud.action.clear('mission-off');
      hud.status('ride', null);
    }
    const far = free() ?Math.hypot(parked.mesh.position.x - walk.position.x, parked.mesh.position.z - walk.position.z) / M : Infinity;
    if (far < NEAR_M) hud.action.set({ id: 'mission-own', label: t('Сесть'), name: t(RIDES.find(({ id }) => id === parked.id).name), kbd: 'F', priority: 38, dist: Math.round(far * 10) / 10, onPress: getOn });
    else hud.action.clear('mission-own');
  }
  hud.menu.add({ id: 'rides', label: t('Транспорт'), icon: ICONS.bicycle, group: 'play', order: 7, kbd: 'K', modes: ['walk'], onPress: open });
  function showSpeed(on) {
    speedShown = on;
    if (!on) hud.status('ride', null);
  }
  return { take, update, showSpeed, get speedShown() { return speedShown; } };
}
