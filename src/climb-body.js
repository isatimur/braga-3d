import * as THREE from 'three';
import { MOVE_S } from './rodovia-play-core.js';

export const HANDS_UP_M = 1.85;
const HANG_M = 1.62;
const STANCE_M = 0.17;
const FOOT_FIND_M = 0.6;
const FALL_G = 9.8;
const LOWER_MPS = 3.4;
export const OFF_WALL_M = 0.42;

export const smooth = (k) => k * k * (3 - 2 * k);
export const headingOf = (dx, dz) => Math.atan2(dx, -dz);
export const besideHold = (h, off = 0) => new THREE.Vector3(h.x + Math.cos(h.angle) * off, h.y, h.z + Math.sin(h.angle) * off);
const rightOf = (angle) => [Math.sin(angle), -Math.cos(angle)];

export function createClimbBody(holds, startId, world) {
  const start = holds[startId];
  const hands = { left: besideHold(start, 0.05), right: besideHold(start, 0.05) };
  const from = { left: hands.left.clone(), right: hands.right.clone() };
  const feet = { left: null, right: null };
  const anchor = besideHold(start);
  let angle = start.angle, lift = 0, speed = 0, mover = 'right';

  const footSpot = (side) => {
    const [rx, rz] = rightOf(angle);
    const want = new THREE.Vector3(anchor.x + rx * STANCE_M * side, anchor.y - HANG_M, anchor.z + rz * STANCE_M * side);
    let best = null, near = FOOT_FIND_M;
    for (const h of holds) {
      const far = Math.hypot(h.x - want.x, h.y - want.y, h.z - want.z);
      if (far < near) { near = far; best = h; }
    }
    if (best) return besideHold(best, 0.08);
    want.x += Math.cos(angle) * 0.22;
    want.z += Math.sin(angle) * 0.22;
    want.y = Math.max(0.08, want.y);
    return want;
  };
  const feetY = () => Math.max(0.02, anchor.y - HANDS_UP_M + lift);

  return {
    feetY,
    where: () => ({ x: anchor.x, y: anchor.y + lift, z: anchor.z, right: rightOf(angle) }),
    height: () => Math.max(0, anchor.y - HANDS_UP_M),
    face: () => headingOf(-Math.cos(angle), -Math.sin(angle)),
    reachFrom(old, target) {
      const [rx, rz] = rightOf(old.angle);
      const side = (target.x - old.x) * rx + (target.z - old.z) * rz;
      mover = Math.abs(side) > 0.25 ? (side > 0 ? 'right' : 'left') : mover === 'right' ? 'left' : 'right';
      from.left.copy(hands.left);
      from.right.copy(hands.right);
    },
    move(dt, target, moving) {
      if (moving > 0) {
        const k = smooth(1 - moving / MOVE_S);
        const goal = besideHold(target, 0.05), other = mover === 'left' ? 'right' : 'left';
        hands[mover].lerpVectors(from[mover], goal, k);
        hands[mover].x += Math.cos(target.angle) * Math.sin(k * Math.PI) * 0.12;
        hands[mover].z += Math.sin(target.angle) * Math.sin(k * Math.PI) * 0.12;
        if (hands[other].distanceTo(goal) > 0.95) hands[other].lerp(goal, Math.min(1, dt * 5));
      }
      const middle = hands.left.clone().lerp(hands.right, 0.5);
      middle.y = Math.max(hands.left.y, hands.right.y) * 0.7 + Math.min(hands.left.y, hands.right.y) * 0.3;
      const ease = 1 - Math.exp(-dt * 9);
      anchor.lerp(middle, ease);
      angle += Math.atan2(Math.sin(target.angle - angle), Math.cos(target.angle - angle)) * ease;
      for (const [name, side] of [['left', -1], ['right', 1]]) {
        const spot = footSpot(side);
        if (feet[name]) feet[name].lerp(spot, 1 - Math.exp(-dt * 7));
        else feet[name] = spot;
      }
    },
    drop(dt, falling) {
      speed = falling ? speed + FALL_G * dt : LOWER_MPS;
      lift -= speed * dt;
      return feetY() <= 0.03;
    },
    spot: (off) => ({ x: anchor.x + Math.cos(angle) * off, z: anchor.z + Math.sin(angle) * off }),
    place(falling = false) {
      const p = this.spot(OFF_WALL_M + (falling ? Math.min(0.8, -lift * 0.3) : 0));
      return world({ x: p.x, y: feetY(), z: p.z });
    },
    pose(pose, handsOnWall = true) {
      pose.refresh();
      const out = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      const down = new THREE.Vector3(0, -1, 0).addScaledVector(out, 0.9);
      const lowered = new THREE.Vector3(0, lift, 0);
      const [rx, rz] = rightOf(angle);
      for (const [name, side] of [['left', -1], ['right', 1]]) {
        const aside = new THREE.Vector3(rx * side, 0, rz * side);
        if (handsOnWall) pose.reach(`${name}Arm`, world(hands[name].clone().addScaledVector(aside, 0.06)), down.clone().add(aside));
        if (feet[name]) pose.reach(`${name}Leg`, world(feet[name].clone().add(lowered)), out.clone().multiplyScalar(-0.5).add(aside).setY(0.3));
      }
    },
  };
}
