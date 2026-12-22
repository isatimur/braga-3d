import * as THREE from 'three';
import { createPose } from './figure-pose.js';
import { createFigure } from './walk-figure.js';
import {
  createClimb, createLine, createPenalty, dailyLine, dailyRoute, ghostAt, GOAL_HALF_M, GOAL_TOP_M, LINE_START, MOVE_S, PENALTY_GOAL, RING_R_M, SHOTS,
} from './rodovia-play-core.js';

const HANDS_UP_M = 1.85;
const OFF_WALL_M = 0.42;
const HANG_M = 1.62;
const STANCE_M = 0.17;
const FOOT_FIND_M = 0.6;
const FALL_G = 9.8;
const LOWER_MPS = 3.4;
const CHEER_S = 1.4;
const STICK_ON = 0.55;
const STICK_OFF = 0.25;
const TAP_PX = 56;
const TAP_DRIFT_PX = 9;
const BALL_R_M = 0.15;
const SPOT_M = 9;
const FLY_S = 0.55;
const RESULT_S = 1.7;
const COLORS = { rest: 0x7dffa1, hold: 0xffd76a, high: 0xffc531, ring: 0x46d6ff, later: 0x9fb4bd, aim: 0xffe27a };

const smooth = (k) => k * k * (3 - 2 * k);
const headingOf = (dx, dz) => Math.atan2(dx, -dz);

function arrowSprite(turn) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const c = canvas.getContext('2d');
  c.translate(48, 48);
  c.lineWidth = 7;
  c.strokeStyle = '#fff';
  c.fillStyle = 'rgba(18,16,12,0.62)';
  c.beginPath();
  c.arc(0, 0, 40, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.rotate(turn);
  c.lineWidth = 9;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(0, 20);
  c.lineTo(0, -18);
  c.moveTo(-15, -4);
  c.lineTo(0, -20);
  c.lineTo(15, -4);
  c.stroke();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false, transparent: true, toneMapped: false, fog: false }));
  sprite.renderOrder = 9;
  return sprite;
}

function disposeTree(root) {
  root.removeFromParent();
  root.traverse((o) => {
    o.geometry?.dispose();
    for (const m of [].concat(o.material || [])) {
      m.map?.dispose();
      m.dispose();
    }
  });
}

function ghostFigure(S) {
  const figure = createFigure();
  figure.root.scale.setScalar(S);
  figure.root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false;
    o.material.dispose();
    o.material = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.22, depthWrite: false });
  });
  return figure;
}

export function climbGame(ctx) {
  const { world, zone, walk, holds, links, ymd, text, camera, dom, sound } = ctx;
  const S = zone.S;
  const route = dailyRoute(holds, links, ymd);
  if (!route) return null;
  const climb = createClimb(holds, links, route);
  const { state } = climb;
  const group = new THREE.Group();
  ctx.scene.add(group);
  const arrows = { left: arrowSprite(-Math.PI / 2), up: arrowSprite(0), right: arrowSprite(Math.PI / 2) };
  for (const a of Object.values(arrows)) group.add(a);
  const ghost = ctx.ghost?.ymd === ymd ? ghostFigure(S) : null;
  if (ghost) group.add(ghost.root);

  const point = (h, off = 0) => new THREE.Vector3(h.x + Math.cos(h.angle) * off, h.y, h.z + Math.sin(h.angle) * off);
  const start = holds[route.start];
  const hands = { left: point(start, 0.05), right: point(start, 0.05) };
  const from = { left: hands.left.clone(), right: hands.right.clone() };
  const feet = { left: null, right: null };
  const body = { anchor: point(start), angle: start.angle, lift: 0 };
  let mover = 'right', armed = false, phase = 'climb', wait = 0, speed = 0, pose, clock = 0, shadow = null;

  const rightOf = (angle) => [Math.sin(angle), -Math.cos(angle)];
  const footSpot = (side) => {
    const [rx, rz] = rightOf(body.angle);
    const want = new THREE.Vector3(body.anchor.x + rx * STANCE_M * side, body.anchor.y - HANG_M, body.anchor.z + rz * STANCE_M * side);
    let best = null, near = FOOT_FIND_M;
    for (const h of holds) {
      const far = Math.hypot(h.x - want.x, h.y - want.y, h.z - want.z);
      if (far < near) { near = far; best = h; }
    }
    if (best) return point(best, 0.08);
    want.x += Math.cos(body.angle) * 0.22;
    want.z += Math.sin(body.angle) * 0.22;
    want.y = Math.max(0.08, want.y);
    return want;
  };
  const take = (id) => {
    if (id === null || id === undefined || phase !== 'climb') return false;
    const target = holds[id], old = holds[state.at];
    if (!climb.move(id)) return false;
    const [rx, rz] = rightOf(old.angle);
    const side = (target.x - old.x) * rx + (target.z - old.z) * rz;
    mover = Math.abs(side) > 0.25 ? (side > 0 ? 'right' : 'left') : mover === 'right' ? 'left' : 'right';
    from.left.copy(hands.left);
    from.right.copy(hands.right);
    sound.scan(Math.min(1, target.y / 9));
    return true;
  };
  const tapFrom = { x: 0, y: 0 };
  const onDown = (e) => { tapFrom.x = e.clientX; tapFrom.y = e.clientY; };
  const onUp = (e) => {
    if (Math.hypot(e.clientX - tapFrom.x, e.clientY - tapFrom.y) > TAP_DRIFT_PX) return;
    const r = dom.getBoundingClientRect(), options = climb.options();
    let best = null, near = TAP_PX;
    for (const [way, arrow] of Object.entries(arrows)) {
      if (!arrow.visible) continue;
      const v = arrow.position.clone().project(camera);
      const far = Math.hypot(r.left + ((v.x + 1) / 2) * r.width - e.clientX, r.top + ((1 - v.y) / 2) * r.height - e.clientY);
      if (far < near) { near = far; best = options[way]; }
    }
    take(best);
  };
  dom.addEventListener('pointerdown', onDown);
  dom.addEventListener('pointerup', onUp);

  const showArrows = () => {
    const options = climb.options();
    for (const [way, arrow] of Object.entries(arrows)) {
      const id = phase === 'climb' && state.moving === 0 ? options[way] : null;
      arrow.visible = id !== null;
      if (id === null) continue;
      arrow.position.copy(world(point(holds[id], 0.16)));
      arrow.scale.setScalar((0.34 + Math.sin(clock * 5) * 0.02) * S);
      arrow.material.color.setHex(route.rests.has(id) ? COLORS.rest : COLORS.hold);
    }
  };
  const moveBody = (dt) => {
    const target = holds[state.at];
    if (state.moving > 0) {
      const k = smooth(1 - state.moving / MOVE_S);
      const goal = point(target, 0.05), other = mover === 'left' ? 'right' : 'left';
      hands[mover].lerpVectors(from[mover], goal, k);
      hands[mover].x += Math.cos(target.angle) * Math.sin(k * Math.PI) * 0.12;
      hands[mover].z += Math.sin(target.angle) * Math.sin(k * Math.PI) * 0.12;
      if (hands[other].distanceTo(goal) > 0.95) hands[other].lerp(goal, Math.min(1, dt * 5));
    }
    const middle = hands.left.clone().lerp(hands.right, 0.5);
    middle.y = Math.max(hands.left.y, hands.right.y) * 0.7 + Math.min(hands.left.y, hands.right.y) * 0.3;
    const ease = 1 - Math.exp(-dt * 9);
    body.anchor.lerp(middle, ease);
    body.angle += Math.atan2(Math.sin(target.angle - body.angle), Math.cos(target.angle - body.angle)) * ease;
    for (const [name, side] of [['left', -1], ['right', 1]]) {
      const spot = footSpot(side);
      if (feet[name]) feet[name].lerp(spot, 1 - Math.exp(-dt * 7));
      else feet[name] = spot;
    }
  };
  const step = (dt) => {
    clock += dt;
    const climbing = phase === 'climb';
    if (climbing) climb.step(dt);
    if (climbing && state.over === 'top') {
      phase = 'cheer';
      ctx.result({ won: true, value: +state.time.toFixed(1), trail: state.trail });
    } else if (climbing && state.over === 'fall') {
      phase = 'fall';
      ctx.result({ won: false });
    }
    if (phase === 'climb' || phase === 'cheer') moveBody(dt);
    if (phase === 'cheer') {
      wait += dt;
      if (wait > CHEER_S) phase = 'lower';
    }
    if (phase === 'fall') speed += FALL_G * dt;
    if (phase === 'lower') speed = LOWER_MPS;
    if (phase === 'fall' || phase === 'lower') body.lift -= speed * dt;
  };
  const feetY = () => Math.max(0.02, body.anchor.y - HANDS_UP_M + body.lift);
  const spot = (off) => ({ x: body.anchor.x + Math.cos(body.angle) * off, z: body.anchor.z + Math.sin(body.angle) * off });
  const placeGhost = () => {
    if (!ghost) return;
    const g = ghostAt(ctx.ghost.trail, state.time);
    const a = holds[g.from], b = holds[g.to];
    ghost.root.visible = !!a && !!b && phase === 'climb';
    if (!ghost.root.visible) return;
    const p = point(a, OFF_WALL_M).lerp(point(b, OFF_WALL_M), smooth(g.k));
    p.y = Math.max(0, p.y - HANDS_UP_M);
    ghost.root.position.copy(world(p));
    ghost.root.rotation.y = -headingOf(-Math.cos(b.angle), -Math.sin(b.angle));
  };

  const seat = {
    input(x, z) {
      const push = Math.hypot(x, z);
      if (push < STICK_OFF) armed = true;
      if (push < STICK_ON || !armed || state.moving > 0) return;
      const way = z > 0 && z >= Math.abs(x) * 0.7 ? 'up' : Math.abs(x) > 0.4 ? (x < 0 ? 'left' : 'right') : null;
      if (!way) return;
      if (!take(climb.options()[way])) {
        armed = false;
        sound.nudge();
      }
    },
    jump: () => climb.letGo(),
    lookUpM: 0.75,
    farther: 1.4,
    pose(root) {
      shadow = root.getObjectByName('walk-contact-blob');
      if (shadow) shadow.visible = feetY() < 0.1;
      if (pose === undefined || pose?.root !== root) {
        const made = createPose(root);
        pose = made && Object.assign(made, { root });
      }
      if (!pose || phase === 'fall') return;
      pose.refresh();
      const out = new THREE.Vector3(Math.cos(body.angle), 0, Math.sin(body.angle));
      const down = new THREE.Vector3(0, -1, 0).addScaledVector(out, 0.9);
      const drop = new THREE.Vector3(0, body.lift, 0);
      for (const name of ['left', 'right']) {
        const [rx, rz] = rightOf(body.angle), side = name === 'left' ? -1 : 1;
        const aside = new THREE.Vector3(rx * side, 0, rz * side);
        if (phase !== 'lower') pose.reach(`${name}Arm`, world(hands[name].clone().addScaledVector(aside, 0.06)), down.clone().add(aside));
        if (feet[name]) pose.reach(`${name}Leg`, world(feet[name].clone().add(drop)), out.clone().multiplyScalar(-0.5).add(aside).setY(0.3));
      }
    },
  };
  const at = (dt) => {
    step(dt);
    const y = feetY(), p = spot(OFF_WALL_M + (phase === 'fall' ? Math.min(0.8, -body.lift * 0.3) : 0));
    const w = world({ x: p.x, y, z: p.z });
    if ((phase === 'fall' || phase === 'lower') && y <= 0.03) ctx.end();
    const face = headingOf(-Math.cos(body.angle), -Math.sin(body.angle));
    showArrows();
    placeGhost();
    return { x: w.x, y: w.y, z: w.z, face, view: face, pitch: 0.24 };
  };
  if (!walk.sit(at, ctx.leave, seat)) {
    disposeTree(group);
    return null;
  }
  return {
    state,
    climb,
    take,
    phase: () => phase,
    action: () => (phase === 'climb' && climb.options().up !== null ? { label: text(ctx.lines.act), press: () => take(climb.options().up) } : null),
    status: () => text(ctx.lines.status, { grip: '▮'.repeat(Math.ceil(state.grip * 8)).padEnd(8, '▯'), height: Math.max(0, body.anchor.y - HANDS_UP_M).toFixed(1), time: state.time.toFixed(0) }),
    exit: () => { const p = spot(1.5); return zone.toWorld(p.x, p.z); },
    update() {},
    dispose() {
      if (shadow) shadow.visible = true;
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointerup', onUp);
      disposeTree(group);
    },
  };
}

export async function lineGame(ctx) {
  const { world, zone, walk, ymd, text, sound } = ctx;
  const { scooterMesh } = await import('./street-missions.js');
  const S = zone.S;
  const rings = dailyLine(ymd);
  const line = createLine(rings);
  const group = new THREE.Group();
  ctx.scene.add(group);
  const board = scooterMesh();
  board.scale.setScalar(S);
  const [sx, sz] = LINE_START;
  const home = walk.freeNear(...Object.values(zone.toWorld(sx, sz)), 4) || zone.toWorld(sx, sz);
  board.position.set(home.x, zone.floorY(sx, sz), home.z);
  board.rotation.y = -headingOf(rings[0].x - sx, rings[0].z - sz);
  group.add(board);
  const ringMesh = () => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(RING_R_M, 0.085, 10, 40), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false }));
    m.scale.setScalar(S);
    group.add(m);
    return m;
  };
  const shown = [ringMesh(), ringMesh()];
  let clock = 0, over = false, shownFor = -1;
  const showRings = () => {
    shown.forEach((m, k) => {
      const i = line.state.next + k, ring = rings[i];
      m.visible = !!ring && !line.state.over;
      if (!m.visible) return;
      const before = i ? rings[i - 1] : { x: sx, z: sz }, after = rings[i + 1] || ring;
      m.position.copy(world({ x: ring.x, y: ring.high ? 2.3 : 1.62, z: ring.z }));
      m.rotation.y = Math.atan2(after.x - before.x, after.z - before.z);
      m.material.color.setHex(ring.high ? COLORS.high : k ? COLORS.later : COLORS.ring);
      m.material.opacity = k ? 0.35 : 0.95;
    });
  };
  if (!walk.mount(board)) {
    disposeTree(group);
    return null;
  }
  return {
    state: line.state,
    rings,
    action: () => ({ label: text(ctx.lines.jump), press: () => walk.jump() }),
    status: () => text(ctx.lines.status, { n: Math.min(line.state.next + 1, rings.length), total: rings.length, points: line.state.points, combo: line.state.combo, time: Math.ceil(line.state.left) }),
    update(dt) {
      if (over) return;
      if (!walk.riding) {
        over = true;
        ctx.end();
        return;
      }
      clock += dt;
      const p = zone.toPark(walk.position.x, walk.position.z);
      const hit = line.step(dt, p.x, p.z, walk.hop);
      if (hit) sound.ring(line.state.combo + (hit.high ? 3 : 0));
      if (shownFor !== line.state.next) {
        shownFor = line.state.next;
        showRings();
      }
      shown[0].scale.setScalar(S * (1 + Math.sin(clock * 5) * 0.03));
      if (!line.state.over) return;
      over = true;
      ctx.result({ won: line.state.over === 'win', value: line.state.points });
      ctx.end();
    },
    dispose() {
      if (walk.riding) walk.dismount();
      disposeTree(group);
    },
  };
}

function ballMesh(S) {
  const g = new THREE.IcosahedronGeometry(BALL_R_M, 4);
  const spots = new THREE.IcosahedronGeometry(1, 0).attributes.position;
  const colors = new Float32Array(g.attributes.position.count * 3);
  const v = new THREE.Vector3(), s = new THREE.Vector3();
  for (let i = 0; i < g.attributes.position.count; i++) {
    v.fromBufferAttribute(g.attributes.position, i).normalize();
    let near = -1;
    for (let k = 0; k < spots.count; k++) near = Math.max(near, v.dot(s.fromBufferAttribute(spots, k).normalize()));
    colors.fill(near > 0.93 ? 0.02 : 0.9, i * 3, i * 3 + 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const ball = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }));
  ball.castShadow = true;
  ball.scale.setScalar(S);
  return ball;
}

export function penaltyGame(ctx) {
  const { world, zone, walk, text, sound } = ctx;
  const S = zone.S;
  const { x: gx, z: gz, yaw } = PENALTY_GOAL;
  const nx = Math.sin(yaw), nz = Math.cos(yaw);
  const rx = nz, rz = -nx;
  const place = (side, y, out) => world({ x: gx + rx * side + nx * out, y, z: gz + rz * side + nz * out });
  const game = createPenalty(Math.random);
  const { state } = game;
  const group = new THREE.Group();
  ctx.scene.add(group);
  const ball = ballMesh(S);
  const keeper = createFigure({ shirt: 0x2fa36b, trousers: 0x16181c });
  keeper.root.rotation.order = 'YXZ';
  const aim = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.25, 32), new THREE.MeshBasicMaterial({ color: COLORS.aim, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  aim.scale.setScalar(S);
  aim.renderOrder = 9;
  aim.rotation.y = yaw;
  group.add(ball, keeper.root, aim);
  const face = headingOf(-nx, -nz);
  const restBall = place(0, BALL_R_M, SPOT_M);
  let told = false, clock = 0, pose, finished = 0;

  const press = () => {
    const did = game.press();
    if (did === 'side') sound.scan(0.4);
    if (did === 'shot') {
      told = false;
      sound.nudge();
    }
  };
  const showKeeper = (dt) => {
    const k = state.phase === 'fly' ? smooth(Math.min(1, state.time / FLY_S)) : 0;
    const sway = state.phase === 'fly' ? 0 : Math.sin(clock * 2.6) * 0.3;
    keeper.root.position.copy(place(state.dive * 1.35 * k + sway, state.dive ? Math.sin(k * Math.PI * 0.8) * 0.45 : 0, 0.35));
    keeper.root.rotation.y = -headingOf(nx, nz);
    keeper.root.rotation.z = state.dive * k * 1.15;
    keeper.step(state.phase === 'fly' ? 0 : Math.abs(Math.cos(clock * 2.6)) * 0.4 * dt, dt);
  };
  const showBall = () => {
    if (state.phase !== 'fly') {
      ball.position.copy(restBall);
      return;
    }
    const k = Math.min(1, state.time / FLY_S);
    const saved = state.result === 'saved', stop = saved ? 0.55 : state.result === 'goal' ? -0.7 : -2.2;
    const y = Math.max(BALL_R_M, state.height * GOAL_TOP_M);
    const target = place(state.side * GOAL_HALF_M, y, stop);
    ball.position.lerpVectors(restBall, target, k);
    ball.position.y += Math.sin(k * Math.PI) * 0.35 * S;
    if (state.time > FLY_S) {
      const t = state.time - FLY_S;
      const back = saved ? place(state.side * GOAL_HALF_M * 1.15, 0, stop + t * 2.6) : target.clone();
      ball.position.x = back.x;
      ball.position.z = back.z;
      ball.position.y = Math.max(world({ x: gx, y: BALL_R_M, z: gz }).y, target.y - 0.5 * FALL_G * t * t * S);
    }
    ball.rotation.x = -state.time * 14;
  };
  const step = (dt) => {
    clock += dt;
    game.step(dt);
    const p = game.aim();
    aim.visible = state.phase !== 'fly' && !state.over;
    aim.position.copy(place(p.side * GOAL_HALF_M, state.phase === 'side' ? 0.3 : Math.max(0.2, p.height * GOAL_TOP_M), 0.12));
    showKeeper(dt);
    showBall();
    if (state.phase === 'fly' && state.time > FLY_S && !told) {
      told = true;
      ctx.note(text(ctx.lines[state.result === 'saved' ? 'saved' : state.result]));
      if (state.result === 'goal') sound.pickup(state.goals);
      else sound.nudge();
    }
    if (state.phase === 'fly' && state.time > RESULT_S && !state.over) {
      game.again();
      if (state.over) ctx.result({ won: state.over === 'win', value: state.goals });
    }
    if (state.over) {
      finished += dt;
      if (finished > CHEER_S) ctx.end();
    }
  };
  const stand = place(-0.75, 0, SPOT_M + 0.9);
  const at = (dt) => {
    step(dt);
    return { x: stand.x, y: stand.y, z: stand.z, face, view: face, pitch: 0.1 };
  };
  const seat = {
    input() {},
    jump: press,
    pose(root) {
      if (state.phase !== 'fly' || state.time > 0.4) return;
      if (pose === undefined || pose?.root !== root) {
        const made = createPose(root);
        pose = made && Object.assign(made, { root });
      }
      if (!pose) return;
      pose.refresh();
      const k = state.time / 0.4;
      pose.reach('rightLeg', place(-0.55, 0.15 + k * 0.55, SPOT_M + 0.9 - Math.sin(k * Math.PI) * 0.75), new THREE.Vector3(-nx, 0.3, -nz));
    },
  };
  if (!walk.sit(at, ctx.leave, seat)) {
    disposeTree(group);
    return null;
  }
  return {
    state,
    press,
    action: () => (state.phase === 'fly' || state.over ? null : { label: text(state.phase === 'side' ? ctx.lines.aim : ctx.lines.shoot), press }),
    status: () => text(ctx.lines.status, { n: Math.min(SHOTS, state.shot + (state.phase === 'fly' ? 0 : 1)), total: SHOTS, goals: state.goals }),
    exit: () => stand,
    update() {},
    dispose: () => disposeTree(group),
  };
}
