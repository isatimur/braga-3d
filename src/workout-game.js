import * as THREE from 'three';
import { headingOf, HANDS_UP_M } from './climb-body.js';
import { ringTexture } from './crux-game.js';
import { createPose } from './figure-pose.js';
import { beatLength, createSet, REPS_TO_WIN, SET_S, starsFor, STATIONS, WORKOUTS } from './workout-core.js';

const GRIP_HALF_M = 0.27;
const WRIST_BELOW_M = 0.09;
const WRIST_ABOVE_M = 0.05;
const PULL_UP_M = 0.52;
const UNDER_BAR_M = 0.17;
const PLANK_UP = 0.66;
const PLANK_LOW = 0.9;
const PLANK_FEET_M = 1.2;
const PLANK_LIFT_M = 0.1;
const LEG_FRONT_M = 0.62;
const LEG_HIGH_M = 1.02;
const RING_M = 0.42;
const RING_WIDE = 1.9;
const RING_ASIDE_M = { pull: 0.75, push: 0, legs: 0.75 };
const RING_HIGH_M = { pull: 1.35, push: 1.85, legs: 1.35 };
const JUDGE_SHOWN_S = 0.35;
const CHEER_S = 1.8;
const COLORS = { ready: 0xffffff, clean: 0x6dff8a, rough: 0xffd84a, early: 0xff5a4a, missed: 0xff5a4a };
const VIEW_TURN = { pull: 0.45, push: -1.35, legs: 1.1 };

export function workoutGame(ctx, { level }) {
  const { world, zone, walk, text, lines, sound } = ctx;
  const S = zone.S;
  const kind = WORKOUTS[level];
  const { bar, ahead: [ax, az], foot } = STATIONS[level];
  const ahead = new THREE.Vector3(ax, 0, az), right = new THREE.Vector3(-az, 0, ax);
  const face = headingOf(ax, az), view = face + VIEW_TURN[kind];
  const aside = new THREE.Vector3(Math.cos(view), 0, Math.sin(view));
  const grip = new THREE.Vector3(...bar);
  const set = createSet();
  const { state } = set;
  const group = new THREE.Group();
  group.name = 'workout';
  const map = ringTexture();
  const ring = (order) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
    sprite.renderOrder = order;
    group.add(sprite);
    return sprite;
  };
  const target = ring(10), closing = ring(11);
  ctx.scene.add(group);
  let pose, root = null, shadow = null, finished = 0, told = false, tick = -1;

  const stand = () => {
    if (kind === 'push') return grip.clone().addScaledVector(ahead, -PLANK_FEET_M).setY(PLANK_LIFT_M);
    const p = grip.clone().addScaledVector(ahead, -UNDER_BAR_M);
    p.y = grip.y - HANDS_UP_M + (kind === 'pull' ? set.effort() * PULL_UP_M : 0);
    return p;
  };
  const press = () => {
    const did = set.press();
    if (did === 'clean') sound.pickup(state.chain);
    else if (did) sound.nudge();
    if (did === 'clean' && state.chain > 0 && state.chain % 5 === 0) ctx.note(text(lines.chain, { n: state.chain }));
  };

  function showRings() {
    const wait = set.toBeat(), length = beatLength(state.beat);
    const on = !state.over;
    target.visible = on;
    closing.visible = on && wait > 0 && wait < length;
    const at = world(grip.clone().addScaledVector(ahead, kind === 'push' ? -PLANK_FEET_M / 2 : 0).addScaledVector(aside, RING_ASIDE_M[kind]).setY(RING_HIGH_M[kind]));
    target.position.copy(at);
    closing.position.copy(at);
    const judged = state.judged && state.time - state.judgedAt < JUDGE_SHOWN_S;
    target.material.color.setHex(COLORS[judged ? state.judged : 'ready']);
    target.scale.setScalar(RING_M * S * (judged ? 1.12 : 1));
    closing.scale.setScalar(RING_M * S * (1 + Math.max(0, wait / length) * RING_WIDE));
    closing.material.opacity = 0.85;
  }
  function live(dt) {
    set.step(dt);
    if (!state.over && state.beat !== tick) {
      tick = state.beat;
      if (tick === 0) ctx.note(text(lines.ready));
    }
    if (!state.over) return;
    tell();
    finished += dt;
    if (finished > CHEER_S) ctx.end();
  }
  function tell() {
    if (told) return;
    told = true;
    off.remove();
    ctx.result({ won: state.reps >= REPS_TO_WIN, value: state.reps, stars: starsFor(state.reps) });
  }
  function letGo() {
    if (state.reps > 0) tell();
    ctx.end();
  }
  const off = document.createElement('button');
  off.type = 'button';
  off.className = 'rp-off';
  off.textContent = ctx.keys ? `Q · ${text(lines.off)}` : text(lines.off);
  off.addEventListener('click', letGo);
  ctx.buttons.append(off);

  function reachBar() {
    for (const [name, side] of [['left', -1], ['right', 1]]) {
      const hand = grip.clone().addScaledVector(right, side * GRIP_HALF_M);
      hand.y += kind === 'push' ? WRIST_ABOVE_M : -WRIST_BELOW_M;
      pose.reach(`${name}Arm`, world(hand), right.clone().multiplyScalar(side * 0.8).addScaledVector(ahead, -0.35).setY(-1));
    }
  }
  function plankLegs() {
    for (const [name, side] of [['left', -1], ['right', 1]]) pose.reach(`${name}Leg`, world(stand().addScaledVector(right, side * 0.1)), ahead.clone().setY(-1));
  }
  function hangLegs() {
    const body = stand(), up = kind === 'legs' ? set.effort() : 0;
    for (const [name, side] of [['left', -1], ['right', 1]]) {
      const loose = body.clone().addScaledVector(right, side * 0.09).addScaledVector(ahead, kind === 'pull' ? -0.22 : 0.04);
      loose.y += kind === 'pull' ? 0.2 : 0.1;
      const high = body.clone().addScaledVector(right, side * 0.09).addScaledVector(ahead, LEG_FRONT_M);
      high.y += LEG_HIGH_M;
      pose.reach(`${name}Leg`, world(loose.lerp(high, up)), ahead.clone().setY(0.4));
    }
  }
  const seat = {
    input() {},
    jump: press,
    letGo,
    farther: 1.15,
    lookUpM: kind === 'push' ? -0.5 : 0.35,
    pose(figure) {
      if (root !== figure) {
        root = figure;
        pose = createPose(figure);
        shadow = figure.getObjectByName('walk-contact-blob');
      }
      if (shadow) shadow.visible = false;
      if (kind === 'push') {
        root.rotation.order = 'YXZ';
        root.rotation.x = -(PLANK_UP + (PLANK_LOW - PLANK_UP) * set.effort());
        root.position.copy(world(stand()));
      }
      if (!pose) return;
      pose.straighten(right);
      pose.refresh();
      reachBar();
      if (kind === 'push') plankLegs();
      else hangLegs();
    },
  };
  const at = (dt) => {
    live(dt);
    showRings();
    const w = world(kind === 'push' ? stand().addScaledVector(ahead, PLANK_FEET_M / 2) : stand());
    return { x: w.x, y: w.y, z: w.z, face, view, pitch: 0.12 };
  };
  const dispose = () => {
    if (shadow) shadow.visible = true;
    if (root) {
      root.rotation.set(0, root.rotation.y, 0);
      root.rotation.order = 'XYZ';
    }
    off.remove();
    group.removeFromParent();
    map.dispose();
    for (const sprite of [target, closing]) sprite.material.dispose();
  };
  if (!walk.sit(at, ctx.leave, seat)) {
    dispose();
    return null;
  }
  return {
    state,
    set,
    press,
    statusFirst: true,
    action: () => (state.over ? null : { label: text(lines.go), press }),
    status: () => text(lines.status, { n: state.reps, grip: '▮'.repeat(Math.ceil(state.strength * 8)).padEnd(8, '▯'), time: Math.ceil(Math.max(0, SET_S - state.time)) }),
    exit: () => zone.toWorld(...foot),
    update() {},
    dispose,
  };
}
