import * as THREE from 'three';
import { S } from './geo.js';
import { createPose } from './figure-pose.js';

export const NOTICE = 6 * S;
const ROOM = 0.9 * S;
const AHEAD = 3.4 * S;
const BEHIND = 0.5 * S;
const GREET = 4.2 * S;
const LOOK_LIMIT = 0.95;
const LOOK_BACK = 1.9;
const FACING = 0.45;
const NEARLY = 1e-6;
const WAVE_S = 2;
const SAME_PERSON_S = 90;
const NEXT_PERSON_S = 8;
const FRIENDLY = 3, OF = 5;

export const greetingAt = (hour) => (hour >= 5 && hour < 12 ? 'Доброе утро!' : hour >= 12 && hour < 20 ? 'Добрый день!' : 'Добрый вечер!');

export const roomAcross = (halfWidth, across, direction) => ({ min: -halfWidth - across * direction, max: halfWidth - across * direction });

export function sidestep(person, hero, before, { min, max }) {
  const dx = hero.x - person.x, dz = hero.z - person.z;
  const ahead = dx * person.hx + dz * person.hz;
  const right = dz * person.hx - dx * person.hz;
  if (ahead < -BEHIND || ahead > AHEAD || Math.abs(right) > ROOM) return 0;
  const side = Math.sign(before) || (right > 0 ? -1 : 1);
  const [first, second] = [side, -side].map((to) => {
    const shift = THREE.MathUtils.clamp(right + to * ROOM, min, max);
    return { shift, gap: (shift - right) * to };
  });
  return first.gap >= ROOM - NEARLY || first.gap >= second.gap ? first.shift : second.shift;
}

export function lookTurn(person, hero) {
  const turn = Math.atan2(hero.x - person.x, hero.z - person.z) - Math.atan2(person.hx, person.hz);
  const short = Math.atan2(Math.sin(turn), Math.cos(turn));
  return Math.abs(short) > LOOK_BACK ? 0 : THREE.MathUtils.clamp(short, -LOOK_LIMIT, LOOK_LIMIT);
}

export function createGreetings() {
  const greeted = new Map();
  let last = -Infinity, who = null;
  return {
    wave(key, seed, person, hero, now) {
      if (key === who) {
        const share = (now - last) / WAVE_S;
        if (share < 1) return Math.min(1, Math.sin(share * Math.PI) * 1.6);
        who = null;
      }
      const dx = hero.x - person.x, dz = hero.z - person.z, away = Math.hypot(dx, dz);
      const faces = dx * person.hx + dz * person.hz > FACING * away;
      if (seed % OF >= FRIENDLY || away > GREET || !faces) return 0;
      if (now - last < NEXT_PERSON_S || now - (greeted.get(key) ?? -Infinity) < SAME_PERSON_S) return 0;
      greeted.set(key, now);
      last = now;
      who = key;
      return 0;
    },
    isGreeting: (key, now) => key === who && now - last < WAVE_S,
  };
}

const HAND = new THREE.Vector3(-0.2, 0.3, 0.2);
const ELBOW_OUT = new THREE.Vector3(-1, -0.7, 0.1);

export function createNoticePose(root, model) {
  const limbs = createPose(model);
  const head = model.getObjectByName('Head'), arm = ['RightArm', 'RightForeArm'].map((name) => model.getObjectByName(name));
  if (!limbs || !head) return null;
  const turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const target = new THREE.Vector3(), pole = new THREE.Vector3(), raised = new THREE.Quaternion();
  const bones = [head, ...arm], own = bones.map((bone) => bone.quaternion.clone()), shown = own.map((q) => q.clone());
  let turned = 0;
  const undoLast = () => bones.forEach(({ quaternion }, i) => {
    if (quaternion.equals(shown[i])) quaternion.copy(own[i]);
    own[i].copy(quaternion);
  });
  const raiseHand = (wave, clock) => {
    root.updateWorldMatrix(true, true);
    target.copy(HAND);
    target.x += Math.sin(clock * 10) * 0.1;
    target.applyQuaternion(root.quaternion).multiplyScalar(root.scale.x).add(limbs.where('rightArm', 0, pole));
    limbs.reach('rightArm', target, pole.copy(ELBOW_OUT).applyQuaternion(root.quaternion).normalize());
    arm.forEach(({ quaternion }, i) => {
      raised.copy(quaternion);
      quaternion.copy(own[i + 1]).slerp(raised, wave);
    });
  };
  const place = new THREE.Vector3();
  return {
    reset() { turned = 0; },
    headY: () => head.getWorldPosition(place).y,
    apply(dt, look, wave, clock) {
      undoLast();
      turned += (look - turned) * (1 - Math.exp(-dt * 5));
      if (Math.abs(turned) > 0.005) head.quaternion.multiply(turn.setFromAxisAngle(up, turned));
      if (wave > 0) raiseHand(wave, clock);
      bones.forEach(({ quaternion }, i) => shown[i].copy(quaternion));
    },
  };
}
