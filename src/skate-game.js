import * as THREE from 'three';
import { smooth } from './climb-body.js';
import { createPose } from './figure-pose.js';
import { createSession, createSkater, pressButton, TRICKS } from './skate-core.js';
import { swapAxes } from './skate-park.js';
import { scooterMesh } from './street-missions.js';

const UP = new THREE.Vector3(0, 1, 0);
const AHEAD = new THREE.Vector3(0, 0, -1);
const RIGHT = new THREE.Vector3(1, 0, 0);
const DECK_M = 0.115;
const ANKLE_M = 0.09;
const FEET_APART_M = 0.21;
const STANCE = 1.25;
const POP_S = 0.18;
const CHEER_S = 1.4;
const FALL_S = 1.25;
const CROUCH = { roll: 0.13, push: 0.08, air: 0.27, grind: 0.2, land: 0.34 };
const LAND_S = 0.35;
const CAMERA_FOLLOW = 7;
const BIG_LINE = 1000;

const steady = (rate, dt) => 1 - Math.exp(-rate * dt);

export function skateGame(ctx) {
  const { world, zone, walk, text, lines, sound } = ctx;
  const S = zone.S;
  const skater = createSkater();
  const session = createSession(skater);
  const { body } = skater;
  const { state } = session;
  const group = new THREE.Group();
  ctx.scene.add(group);
  const board = scooterMesh();
  board.scale.setScalar(S);
  group.add(board);

  const up = UP.clone();
  const boardTurn = new THREE.Quaternion(), tilt = new THREE.Quaternion(), more = new THREE.Quaternion(), upright = new THREE.Vector3();
  const boardAt = new THREE.Vector3();
  let ix = 0, iz = 0, pose, root = null, shadow = null, crouch = CROUCH.roll, sinceLand = 1, view = body.heading, cameraY = null, finished = 0, told = false, clock = 0;

  const names = (tricks) => tricks.map((x) => (x.id === 'spin' ? String(180 * x.amount) : text(lines.tricks[x.id]))).join(' + ');
  function hear(events) {
    for (const e of events) {
      if (e.id === 'jump') walk.audio.jump(true);
      else if (e.id === 'trick') sound.scan(0.7);
      else if (e.id === 'grind') sound.ring(2);
      else if (e.id === 'bump') walk.audio.land(true, 0.3);
      else if (e.id === 'land') {
        walk.audio.land(true, Math.min(1, e.impact / 7));
        sinceLand = 0;
        const { base, combo } = session.score();
        if (e.tricks.some((x) => x.id !== 'ollie')) ctx.note(`${names(e.tricks)} · ${base} × ${combo}`);
      } else if (e.id === 'fall') {
        walk.audio.land(false, 1);
        sound.nudge();
      } else if (e.id === 'dropped') ctx.note(text(lines.dropped, { n: e.points }));
      else if (e.id === 'banked') {
        ctx.note(text(e.record ? lines.record : lines.banked, { n: e.points }));
        if (e.points >= BIG_LINE) sound.chain();
        else sound.pickup(2);
      }
    }
  }

  function turnBoard(dt) {
    const [gx, gz] = swapAxes(...body.slope);
    if (body.mode !== 'air') up.lerp(upright.set(-gx, 1, -gz).normalize(), steady(16, dt)).normalize();
    else if (!body.vert) up.lerp(UP, steady(3, dt)).normalize();
    tilt.setFromUnitVectors(UP, up);
    const heading = body.heading + body.turned + body.spin + (body.rail?.across ? Math.PI / 2 : 0);
    boardTurn.copy(tilt).multiply(more.setFromAxisAngle(UP, -heading));
    board.quaternion.copy(boardTurn);
    if (body.mode === 'air' && !body.vert && body.air < POP_S * 2) board.quaternion.multiply(more.setFromAxisAngle(RIGHT, Math.sin((body.air / (POP_S * 2)) * Math.PI) * 0.5));
    if (body.trick && body.trick !== 'grab') {
      const k = smooth(1 - body.trickLeft / TRICKS[body.trick].seconds) * Math.PI * 2;
      if (body.trick === 'shove') board.quaternion.multiply(more.setFromAxisAngle(UP, k));
      else board.quaternion.multiply(more.setFromAxisAngle(AHEAD, body.trick === 'kickflip' ? -k : k));
    }
    boardAt.copy(world(body));
    board.position.copy(boardAt);
    if (body.mode === 'fall') {
      const away = Math.min(1, (FALL_S - body.fall) * 2.2);
      board.position.addScaledVector(new THREE.Vector3(Math.sin(body.heading + 0.9), 0, -Math.cos(body.heading + 0.9)), smooth(away) * 1.1 * S);
      board.position.y += Math.sin(away * Math.PI) * 0.25 * S;
      board.quaternion.multiply(more.setFromAxisAngle(AHEAD, smooth(away) * Math.PI));
      board.position.y += smooth(away) * 0.12 * S;
    }
  }

  const hipLeft = new THREE.Vector3(), hipRight = new THREE.Vector3(), aside = new THREE.Vector3();
  function squareHips(lean) {
    pose.refresh();
    pose.where('leftLeg', 0, hipLeft);
    pose.where('rightLeg', 0, hipRight);
    aside.copy(hipRight).sub(hipLeft).applyQuaternion(more.copy(root.quaternion).invert());
    root.quaternion.multiply(more.setFromAxisAngle(UP, Math.atan2(aside.z, aside.x)));
    pose.refresh();
    pose.where('leftLeg', 0, hipLeft);
    pose.where('rightLeg', 0, hipRight);
    aside.copy(hipLeft).add(hipRight).multiplyScalar(0.5).sub(boardAt);
    aside.addScaledVector(lean, -aside.dot(lean));
    root.position.sub(aside);
    pose.refresh();
  }

  function placeRider() {
    const dt = Math.min(0.05, clock);
    clock = 0;
    const flipping = body.trick && body.trick !== 'grab';
    const wanted = body.mode === 'air' ? CROUCH.air : body.mode === 'grind' ? CROUCH.grind : sinceLand < LAND_S ? CROUCH.land : iz > 0.3 && body.speed < 5 ? CROUCH.push : CROUCH.roll;
    crouch += (wanted - crouch) * steady(11, dt);
    const lean = upright.copy(UP).lerp(up, 0.8).normalize();
    root.quaternion.setFromUnitVectors(UP, lean).multiply(more.setFromAxisAngle(UP, -(body.heading + body.turned + body.spin + STANCE + (body.rail?.across ? Math.PI / 2 : 0))));
    root.position.copy(boardAt).addScaledVector(lean, (DECK_M - crouch) * S);
    if (body.mode === 'fall') {
      const down = smooth(Math.min(1, (FALL_S - body.fall) / 0.3)) * smooth(Math.min(1, body.fall / 0.45));
      root.quaternion.multiply(more.setFromAxisAngle(RIGHT, -down * 1.45));
      root.position.copy(boardAt).addScaledVector(UP, down * 0.16 * S);
      return;
    }
    if (!pose) return;
    const along = AHEAD.clone().applyQuaternion(boardTurn);
    const facing = AHEAD.clone().applyQuaternion(root.quaternion);
    const right = RIGHT.clone().applyQuaternion(root.quaternion);
    squareHips(lean);
    const knees = facing.clone().addScaledVector(lean, 0.35);
    const sole = boardAt.clone().addScaledVector(lean, (DECK_M + ANKLE_M + (flipping ? 0.16 : 0)) * S);
    const way = along.dot(right) > 0 ? 1 : -1;
    for (const [name, side] of [['left', -1], ['right', 1]]) {
      const outward = along.clone().multiplyScalar(way * side);
      pose.reach(`${name}Leg`, sole.clone().addScaledVector(outward, FEET_APART_M * S), knees.clone().addScaledVector(outward, 0.4));
      const grabs = body.trick === 'grab' && side > 0;
      const hand = grabs
        ? sole.clone().addScaledVector(facing, 0.12 * S).addScaledVector(outward, 0.05 * S)
        : root.position.clone().addScaledVector(lean, (body.mode === 'roll' ? 1.02 : 1.3) * S).addScaledVector(outward, (body.mode === 'roll' ? 0.42 : 0.56) * S).addScaledVector(facing, 0.16 * S);
      pose.reach(`${name}Arm`, hand, lean.clone().multiplyScalar(-1).addScaledVector(outward, 0.5));
    }
  }

  const press = () => {
    if (!state.over) pressButton(skater, ix, iz);
  };
  const letGo = () => {
    if (!state.over && (state.best || state.tricks.length)) state.left = 0;
    else ctx.end();
  };
  const seat = {
    input(x, z) {
      ix = x;
      iz = z;
    },
    jump: press,
    letGo,
    lookUpM: -0.1,
    farther: 1.35,
    pose(figure) {
      if (root !== figure) {
        root = figure;
        pose = createPose(figure);
        shadow = figure.getObjectByName('walk-contact-blob');
      }
      if (shadow) shadow.visible = body.mode !== 'air' && body.mode !== 'grind';
      placeRider();
    },
  };
  const at = (dt) => {
    clock += dt;
    sinceLand += dt;
    hear(session.step(dt, ix, iz));
    turnBoard(dt);
    walk.audio.rolling(state.over ? 0 : body.speed, body.mode !== 'roll', dt);
    if (body.mode !== 'air') view = body.heading;
    const y = world(body).y;
    cameraY = cameraY === null ? y : cameraY + (y - cameraY) * steady(CAMERA_FOLLOW, dt);
    const spot = zone.toWorld(body.x, body.z);
    if (state.over && !told) {
      told = true;
      ctx.result({ won: state.over === 'win', value: state.best || null, line: state.best ? { points: state.best, trail: state.bestTrail } : null });
    }
    if (told) {
      finished += dt;
      if (finished > CHEER_S) ctx.end();
    }
    return { x: spot.x, y: cameraY, z: spot.z, face: body.heading, view, pitch: 0.2 };
  };
  if (!walk.sit(at, ctx.leave, seat)) {
    group.removeFromParent();
    return null;
  }
  walk.turn(body.heading, -0.1);
  return {
    state,
    skater,
    session,
    press,
    finished: () => !!state.over,
    action: () => (state.over ? null : { label: text(body.mode === 'air' ? lines.trick : lines.jump), press }),
    status: () => {
      const { base, combo } = session.score();
      return text(lines.status, { points: base, combo, best: state.best, time: Math.ceil(state.left) });
    },
    exit: () => zone.toWorld(...ctx.home),
    update() {},
    dispose() {
      walk.audio.stopRoll();
      if (shadow) shadow.visible = true;
      if (root) root.rotation.set(0, root.rotation.y, 0);
      group.removeFromParent();
      board.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose();
      });
    },
  };
}
