import * as THREE from 'three';
import { headingOf, smooth } from './climb-body.js';
import { createCrux, cruxLayout, goldCount, LIMBS, STAR_TIME_S, START, steer, TOP_ROW } from './crux-core.js';
import { createPose } from './figure-pose.js';

export const ROUTE_COLORS = [0x35d6c8, 0x4aa8ff, 0xc58bff];
const GUIDED_LEVEL = 0;
const HOLD_COLORS = { regular: ROUTE_COLORS, red: 0xff3f4f, gold: 0xffc21c, clip: 0x9be65a, finish: 0xffffff };
const TAKEN_COLOR = 0x6f6547;
const HOLD_SIZE_M = [0.13, 0.085, 0.1];
const BIG_HOLD = { finish: 1.7, gold: 1.25 };
const OFF_WALL_M = 0.4;
const HIPS_M = 0.95;
const HIPS_UP = 0.5;
const HIPS_FREE_M = 0.12;
const WRIST_OUT_M = 0.13;
const WRIST_BELOW_M = 0.1;
const ANKLE_OUT_M = 0.12;
const ANKLE_ABOVE_M = 0.09;
const BODY_LEAN = 0.62;
const REACH_OUT = 0.22;
const WEAK_ENERGY = 25;
const TELL_S = 1.8;
const CAUGHT_S = 1.5;
const SWING_M = 0.75;
const CHEER_S = 1.5;
const LOWER_MPS = 3.4;
const MAX_RINGS = 8;
const TAP_PX = 60;
const OPEN_TAP_PX = 30;
const TAP_DRIFT_PX = 9;
const STICK_ON = 0.55;
const STICK_OFF = 0.25;
const REPEAT_S = 0.32;
const POSE_LIMBS = ['leftArm', 'rightArm', 'leftLeg', 'rightLeg'];
const EXIT_OUT_M = 0.6;

const steady = (rate, dt) => 1 - Math.exp(-rate * dt);
const colorOf = (type, level) => [].concat(HOLD_COLORS[type]).at(type === 'regular' ? level : 0);

export function createCruxWall(group, routes, world, S) {
  const layouts = routes.map((_, level) => cruxLayout(level));
  const mesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.55 }), layouts.flat().length);
  mesh.name = 'crux-holds';
  const first = layouts.map((_, level) => layouts.slice(0, level).flat().length);
  const at = new THREE.Matrix4(), turn = new THREE.Quaternion(), size = new THREE.Vector3(), color = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
  layouts.forEach((holds, level) => {
    const { angle } = routes[level];
    turn.setFromAxisAngle(UP, Math.PI / 2 - angle);
    for (const { id, type } of holds) {
      const [x, y, z] = routes[level].holds[id];
      const p = world({ x: x + Math.cos(angle) * 0.03, y, z: z + Math.sin(angle) * 0.03 });
      size.set(...HOLD_SIZE_M).multiplyScalar(S * (BIG_HOLD[type] ?? 1));
      mesh.setMatrixAt(first[level] + id, at.compose(p, turn, size));
      mesh.setColorAt(first[level] + id, color.setHex(colorOf(type, level)));
    }
  });
  mesh.computeBoundingSphere();
  group.add(mesh);
  return {
    mesh,
    showGold(level, taken) {
      for (const { id, type } of layouts[level]) if (type === 'gold') mesh.setColorAt(first[level] + id, color.setHex(taken.has(id) ? TAKEN_COLOR : HOLD_COLORS.gold));
      mesh.instanceColor.needsUpdate = true;
    },
    dispose() {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    },
  };
}

export function ringTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const c = canvas.getContext('2d');
  for (const [width, style] of [[16, 'rgba(10,12,16,0.55)'], [8, '#fff']]) {
    c.lineWidth = width;
    c.strokeStyle = style;
    c.beginPath();
    c.arc(48, 48, 36, 0, Math.PI * 2);
    c.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function cruxGame(ctx, { level, route, wall }) {
  const { world, zone, walk, text, lines, camera, dom, sound } = ctx;
  const S = zone.S;
  const crux = createCrux(level);
  const { state } = crux;
  const gold = goldCount(crux.holds);
  const out = new THREE.Vector3(Math.cos(route.angle), 0, Math.sin(route.angle));
  const right = new THREE.Vector3(out.z, 0, -out.x);
  const face = headingOf(-out.x, -out.z);
  const spotOf = (hold, off = 0) => new THREE.Vector3(...route.holds[hold.id]).addScaledVector(out, off);
  const tip = (limb, hold) => spotOf(hold, limb < 2 ? WRIST_OUT_M : ANKLE_OUT_M).add(new THREE.Vector3(0, limb < 2 ? -WRIST_BELOW_M : ANKLE_ABOVE_M, 0));

  const group = new THREE.Group();
  ctx.scene.add(group);
  const map = ringTexture();
  const rings = Array.from({ length: MAX_RINGS }, () => {
    const ring = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false, transparent: true, toneMapped: false, fog: false }));
    ring.renderOrder = 9;
    ring.visible = false;
    group.add(ring);
    return ring;
  });
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 6), new THREE.MeshStandardMaterial({ color: 0xff8a2a, roughness: 0.8 }));
  group.add(rope);
  const anchor = spotOf(crux.holds.at(-1), 0.45).add(new THREE.Vector3(0, 0.5, 0));

  const hands = LIMBS.map((_, limb) => tip(limb, crux.holds[START[limb] * 2 + (limb % 2)]));
  const hips = new THREE.Vector3();
  let cursor = null, held = Infinity, phase = 'climb', wait = 0, lowered = 0, clock = 0, pose, shadow = null, first = true;

  let told = null, weak = false;
  const tell = (line) => { told = { line, until: clock + TELL_S }; };
  const chosen = () => cursor ?? (level === GUIDED_LEVEL ? crux.hint() : null);
  const go = (move) => {
    if (phase !== 'climb' || !move) return false;
    const done = crux.move(move.limb, move.hold);
    if (!done) return false;
    cursor = null;
    if (done.gold) {
      wall.showGold(level, state.gold);
      sound.pickup(state.gold.size);
      tell(text(lines.gold, { n: state.gold.size, total: gold }));
    } else if (done.clip) {
      sound.ring(state.clips);
      tell(text(lines.clip));
    } else if (done.slip) {
      sound.nudge();
      tell(text(lines.slip));
    } else sound.scan(Math.min(1, move.hold.row / TOP_ROW));
    return true;
  };
  const press = () => {
    if (!go(chosen())) sound.nudge();
  };

  const letGo = () => {
    if (phase === 'climb' || phase === 'caught') phase = 'off';
  };

  const touches = new Map();
  const onDown = (e) => {
    if (e.button === 0) touches.set(e.pointerId, { x: e.clientX, y: e.clientY, drift: 0 });
  };
  const onMove = (e) => {
    const from = touches.get(e.pointerId);
    if (from) from.drift = Math.max(from.drift, Math.hypot(e.clientX - from.x, e.clientY - from.y));
  };
  const onCancel = (e) => touches.delete(e.pointerId);
  const holdAt = (x, y, holds, reach) => {
    const r = dom.getBoundingClientRect();
    let best = null, near = reach;
    for (const hold of holds) {
      const v = world(spotOf(hold)).project(camera);
      const far = Math.hypot(r.left + ((v.x + 1) / 2) * r.width - x, r.top + ((1 - v.y) / 2) * r.height - y);
      if (far >= near) continue;
      near = far;
      best = hold;
    }
    return best;
  };
  const onUp = (e) => {
    onMove(e);
    const tap = touches.get(e.pointerId);
    touches.delete(e.pointerId);
    if (!tap || tap.drift > TAP_DRIFT_PX || phase !== 'climb') return;
    const open = crux.moves();
    const hold = holdAt(e.clientX, e.clientY, open.map((move) => move.hold), OPEN_TAP_PX) ?? holdAt(e.clientX, e.clientY, crux.holds, TAP_PX);
    if (hold && !go(open.find((move) => move.hold === hold))) sound.nudge();
  };
  const pointers = { pointerdown: onDown, pointermove: onMove, pointerup: onUp, pointercancel: onCancel };
  for (const [name, on] of Object.entries(pointers)) dom.addEventListener(name, on);

  const off = document.createElement('button');
  off.type = 'button';
  off.className = 'rp-off';
  off.textContent = ctx.keys ? `Q · ${text(lines.off)}` : text(lines.off);
  off.addEventListener('click', letGo);
  ctx.buttons.append(off);

  function showRings() {
    const pick = phase === 'climb' ? chosen() : null;
    const open = phase === 'climb' ? crux.moves().map((move) => move.hold) : [];
    const list = pick ? [pick.hold, ...open.filter((hold) => hold !== pick.hold)] : open;
    rings.forEach((ring, i) => {
      ring.visible = i < list.length;
      if (!ring.visible) return;
      ring.position.copy(world(spotOf(list[i], 0.14)));
      const picked = pick && i === 0;
      ring.scale.setScalar((picked ? 0.46 + Math.sin(clock * 6) * 0.03 : 0.27) * S);
      ring.material.color.setHex(picked ? 0xfff27a : 0xffffff);
      ring.material.opacity = picked ? 1 : 0.55;
    });
  }

  function hang(dt) {
    const pick = phase === 'climb' ? chosen() : null;
    LIMBS.forEach((_, limb) => {
      const goal = tip(limb, crux.holdOf(limb));
      if (pick?.limb === limb) goal.lerp(tip(limb, pick.hold), REACH_OUT).addScaledVector(out, 0.07);
      hands[limb].lerp(goal, first ? 1 : steady(16, dt));
    });
    const top = hands[0].clone().lerp(hands[1], 0.5), low = hands[2].clone().lerp(hands[3], 0.5);
    const goal = low.clone().lerp(top, BODY_LEAN).addScaledVector(out, OFF_WALL_M);
    goal.y = low.y + HIPS_UP * (top.y - low.y) + HIPS_FREE_M;
    if (phase === 'caught') {
      const swing = Math.sin(Math.min(1, wait / CAUGHT_S) * Math.PI);
      goal.addScaledVector(out, swing * 0.5).addScaledVector(right, Math.sin(wait * 5) * 0.12 * swing);
      goal.y -= swing * SWING_M;
    }
    hips.lerp(goal, first ? 1 : steady(phase === 'caught' ? 14 : 9, dt));
    first = false;
  }

  function stretchRope() {
    const a = world(anchor), b = world(new THREE.Vector3(hips.x, hips.y - lowered + 0.1, hips.z).addScaledVector(out, 0.14));
    const line = a.clone().sub(b), long = line.length();
    rope.position.copy(b).addScaledVector(line, 0.5);
    rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), line.normalize());
    rope.scale.set(S, long, S);
  }

  function finish() {
    phase = state.phase;
    wait = 0;
    const won = state.phase === 'won';
    ctx.result({ won, value: won ? state.points : null, stars: crux.stars() });
  }
  function live(dt) {
    clock += dt;
    if (phase === 'climb') {
      crux.step(dt);
      if (state.energy < WEAK_ENERGY && !weak) sound.echo();
      weak = state.energy < WEAK_ENERGY;
      if (state.phase === 'caught') {
        phase = 'caught';
        wait = 0;
        cursor = null;
        sound.nudge();
        tell(text(lines.caught, { n: state.falls }));
      } else if (state.phase === 'won' || state.phase === 'lost') finish();
    } else if (phase === 'caught') {
      wait += dt;
      if (wait >= CAUGHT_S) {
        crux.hangOn();
        wall.showGold(level, state.gold);
        phase = 'climb';
      }
    } else {
      wait += dt;
      if (phase !== 'won' || wait > CHEER_S) lowered += LOWER_MPS * dt;
    }
    hang(dt);
    return hips.y - HIPS_M - lowered <= 0.02;
  }

  const seat = {
    input(x, z) {
      const push = Math.hypot(x, z);
      if (push < STICK_OFF) held = 0;
      if (push < STICK_ON || phase !== 'climb' || clock < held) return;
      held = clock + REPEAT_S;
      cursor = steer(crux, chosen(), Math.abs(x) > Math.abs(z) ? (x < 0 ? 'left' : 'right') : z > 0 ? 'up' : 'down');
    },
    jump: press,
    letGo,
    lookUpM: 0.7,
    farther: 1.5,
    pose(root) {
      shadow = root.getObjectByName('walk-contact-blob');
      if (shadow) shadow.visible = hips.y - HIPS_M - lowered < 0.1;
      if (pose === undefined || pose?.root !== root) {
        const made = createPose(root);
        pose = made && Object.assign(made, { root });
      }
      if (!pose || lowered > 0) return;
      pose.refresh();
      const free = phase === 'caught' ? smooth(Math.min(1, Math.sin(Math.min(1, wait / CAUGHT_S) * Math.PI) * 1.6)) : 0;
      POSE_LIMBS.forEach((name, limb) => {
        const side = limb % 2 ? 1 : -1, arm = limb < 2;
        const loose = hips.clone().addScaledVector(right, side * (arm ? 0.38 : 0.2)).addScaledVector(out, arm ? 0.1 : -0.12);
        loose.y += arm ? 0.72 : -0.72;
        const pole = right.clone().multiplyScalar(side * 0.9).addScaledVector(out, arm ? 0.7 : 0.35);
        pole.y = arm ? -0.9 : 0.5;
        pose.reach(name, world(hands[limb].clone().lerp(loose, free)), pole);
      });
    },
  };
  const at = (dt) => {
    const landed = live(dt);
    off.hidden = phase !== 'climb' && phase !== 'caught';
    showRings();
    stretchRope();
    const w = world({ x: hips.x, y: Math.max(0.02, hips.y - HIPS_M - lowered), z: hips.z });
    if (landed && lowered > 0) ctx.end();
    return { x: w.x, y: w.y, z: w.z, face, view: face + 0.28, pitch: 0.2 };
  };
  hang(0);
  first = true;
  const dispose = () => {
    if (shadow) shadow.visible = true;
    wall.showGold(level, new Set());
    for (const [name, on] of Object.entries(pointers)) dom.removeEventListener(name, on);
    off.remove();
    group.removeFromParent();
    map.dispose();
    for (const ring of rings) ring.material.dispose();
    rope.geometry.dispose();
    rope.material.dispose();
  };
  if (!walk.sit(at, ctx.leave, seat)) {
    dispose();
    return null;
  }
  return {
    state,
    crux,
    go,
    chosen,
    letGo,
    get statusFirst() { return phase === 'climb' || phase === 'caught'; },
    phase: () => phase,
    action: () => (phase === 'climb' && chosen() ? { label: text(lines.limbs[LIMBS[chosen().limb]]), press } : null),
    status() {
      const grip = '▮'.repeat(Math.ceil(state.energy / 12.5)).padEnd(8, '▯');
      if (told && clock < told.until) return text(lines.told, { grip, line: told.line });
      return text(lines.status, { grip, gold: state.gold.size, total: gold, time: Math.ceil(state.time), limit: STAR_TIME_S[level] });
    },
    exit: () => zone.toWorld(route.foot[0] + out.x * EXIT_OUT_M, route.foot[1] + out.z * EXIT_OUT_M),
    update() {},
    dispose,
  };
}
