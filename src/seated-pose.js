import * as THREE from 'three';
import { createPose } from './figure-pose.js';

export const SEAT_M = 0.43;
const SOFT_M = 0.085;
const BACK_M = 0.04;
const TOES_OUT = 0.14;
const TALK_EVERY_S = 9;
const TALK_FOR_S = 3.2;
const LOOK_AROUND = 0.32;
const NOD = 0.05;

const at = (x, y, z) => new THREE.Vector3(x, y, z);
const LEGS = [
  { limb: 'leftLeg', foot: 'LeftFoot', x: 0.13, z: 0.34, pole: at(0.1, 0.6, 1), out: TOES_OUT },
  { limb: 'rightLeg', foot: 'RightFoot', x: -0.13, z: 0.38, pole: at(-0.1, 0.6, 1), out: -TOES_OUT },
];
const REST = [
  ['leftArm', at(0.12, SEAT_M + 0.21, 0.15), at(1, -0.4, -0.4)],
  ['rightArm', at(-0.12, SEAT_M + 0.21, 0.17), at(-1, -0.4, -0.4)],
];
const TALK = [['rightArm', at(-0.2, SEAT_M + 0.52, 0.34), at(-1, -0.6, -0.2)]];
const UP = at(0, 1, 0);
const TALKING = ['RightArm', 'RightForeArm'];

export function talking(clock, seed) {
  const now = (clock + seed * 2.7) % TALK_EVERY_S;
  if (now > TALK_FOR_S) return 0;
  return Math.sin((now / TALK_FOR_S) * Math.PI) ** 0.5 * (0.85 + 0.15 * Math.sin(now * 7));
}

export function createSeatedPose(root, model) {
  root.updateWorldMatrix(true, true);
  const limbs = createPose(model);
  const hips = model.getObjectByName('Hips'), head = model.getObjectByName('Head');
  if (!limbs || !hips || !head) return null;
  const bones = [];
  model.traverse((o) => { if (o.isBone) bones.push(o); });
  const snapshot = () => ({ turns: bones.map((bone) => bone.quaternion.clone()), hips: hips.position.clone(), place: model.position.clone() });
  const restore = (pose) => {
    bones.forEach((bone, i) => bone.quaternion.copy(pose.turns[i]));
    hips.position.copy(pose.hips);
    model.position.copy(pose.place);
  };
  const inRoot = (bone) => root.worldToLocal(bone.getWorldPosition(at(0, 0, 0)));
  const rootTurn = root.getWorldQuaternion(new THREE.Quaternion());
  const feet = LEGS.map(({ foot: name, out }) => {
    const foot = model.getObjectByName(name), toe = foot.children.find((o) => o.isBone);
    const ankle = inRoot(foot), toes = toe ? inRoot(toe).sub(ankle) : at(0, 0, 1);
    const ahead = new THREE.Quaternion().setFromAxisAngle(UP, out - Math.atan2(toes.x, toes.z));
    const own = rootTurn.clone().invert().multiply(foot.getWorldQuaternion(new THREE.Quaternion()));
    return { foot, ankleM: ankle.y, flat: rootTurn.clone().multiply(ahead).multiply(own) };
  });
  const above = new THREE.Quaternion();
  const levelFeet = () => feet.forEach(({ foot, flat }) => {
    foot.quaternion.copy(foot.parent.getWorldQuaternion(above).invert().multiply(flat));
    foot.updateWorldMatrix(false, true);
  });
  const target = at(0, 0, 0), bend = at(0, 0, 0);
  const reach = (list) => {
    for (const [limb, place, pole] of list) limbs.reach(limb, root.localToWorld(target.copy(place)), bend.copy(pole).applyQuaternion(root.quaternion).normalize());
    levelFeet();
    return snapshot();
  };

  let standing = snapshot();
  limbs.straighten(at(-1, 0, 0).applyQuaternion(root.quaternion));
  const hip = root.worldToLocal(limbs.where('leftLeg', 0, at(0, 0, 0)).add(limbs.where('rightLeg', 0, at(0, 0, 0))).multiplyScalar(0.5));
  model.position.add(at(-hip.x, SEAT_M + SOFT_M - hip.y, -hip.z - BACK_M));
  limbs.refresh();
  const legs = LEGS.map(({ limb, x, z, pole }, i) => [limb, at(x, feet[i].ankleM, z), pole]);
  const rest = reach([...legs, ...REST]), talk = reach(TALK);
  restore(standing);

  const gesture = TALKING.map((name) => bones.indexOf(model.getObjectByName(name)));
  const look = new THREE.Quaternion(), tilt = new THREE.Euler();
  let seated = false;
  return {
    stand() {
      if (!seated) return;
      seated = false;
      restore(standing);
    },
    sit(clock, seed) {
      if (!seated) standing = snapshot();
      seated = true;
      restore(rest);
      const share = talking(clock, seed);
      for (const i of gesture) bones[i].quaternion.slerp(talk.turns[i], share);
      tilt.set(NOD * share * Math.sin(clock * 5), LOOK_AROUND * Math.sin(clock * 0.45 + seed), 0);
      head.quaternion.multiply(look.setFromEuler(tilt));
    },
  };
}
