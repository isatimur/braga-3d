import * as THREE from 'three';

const LIMBS = {
  leftArm: ['LeftArm', 'LeftForeArm', 'LeftHand'],
  rightArm: ['RightArm', 'RightForeArm', 'RightHand'],
  leftLeg: ['LeftUpLeg', 'LeftLeg', 'LeftFoot'],
  rightLeg: ['RightUpLeg', 'RightLeg', 'RightFoot'],
};
const STRETCH = 0.995;

export function elbowPoint(root, target, pole, upper, lower, out) {
  const line = target.clone().sub(root);
  const long = Math.min((upper + lower) * STRETCH, Math.max(Math.abs(upper - lower) * 1.01, line.length()));
  line.normalize();
  const along = (upper * upper + long * long - lower * lower) / (2 * upper * long);
  const aside = Math.sqrt(Math.max(0, 1 - along * along));
  const bend = pole.clone().addScaledVector(line, -pole.dot(line));
  if (bend.lengthSq() < 1e-8) bend.set(line.y, -line.x, 0.01);
  bend.normalize();
  return out.copy(root).addScaledVector(line, upper * along).addScaledVector(bend, upper * aside);
}

function straightTurns(figureRoot, wanted) {
  let skeleton = null;
  figureRoot.traverse((o) => { if (o.isSkinnedMesh) skeleton ??= o.skeleton; });
  if (!skeleton) return [];
  const turnOf = (bone) => {
    const i = skeleton.bones.indexOf(bone);
    return i < 0 ? null : new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(skeleton.boneInverses[i].clone().invert()));
  };
  return wanted.flatMap((bone) => {
    const above = turnOf(bone.parent), own = turnOf(bone);
    return above && own ? [{ bone, rest: above.invert().multiply(own) }] : [];
  });
}

export function createPose(figureRoot) {
  const bones = {};
  figureRoot.traverse((o) => { if (o.isBone) bones[o.name.replace(/^.*[:_]/, '')] ??= o; });
  const limbs = Object.fromEntries(Object.entries(LIMBS).map(([name, chain]) => [name, chain.map((bone) => bones[bone])]));
  if (Object.values(limbs).flat().some((bone) => !bone)) return null;
  const straight = straightTurns(figureRoot, Object.entries(bones).filter(([name]) => /^(Spine|Neck|Head)/.test(name)).map(([, bone]) => bone));
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), elbow = new THREE.Vector3();
  const turn = new THREE.Quaternion(), world = new THREE.Quaternion(), above = new THREE.Quaternion();
  const aim = (bone, from, now, wanted) => {
    turn.setFromUnitVectors(now.clone().sub(from).normalize(), wanted.clone().sub(from).normalize());
    bone.getWorldQuaternion(world);
    bone.parent.getWorldQuaternion(above);
    bone.quaternion.copy(above.invert().multiply(turn).multiply(world));
    bone.updateWorldMatrix(false, true);
  };
  return {
    refresh: () => figureRoot.updateWorldMatrix(true, true),
    straighten(right) {
      for (const { bone, rest } of straight) bone.quaternion.copy(rest);
      figureRoot.updateWorldMatrix(true, true);
      limbs.leftArm[0].getWorldPosition(a);
      limbs.rightArm[0].getWorldPosition(b);
      if (bones.Hips) aim(bones.Hips, a, b, c.copy(a).add(right));
    },
    where: (name, joint, out) => limbs[name][joint].getWorldPosition(out),
    reach(name, target, pole) {
      const [upper, lower, end] = limbs[name];
      upper.getWorldPosition(a);
      lower.getWorldPosition(b);
      end.getWorldPosition(c);
      elbowPoint(a, target, pole, a.distanceTo(b), b.distanceTo(c), elbow);
      aim(upper, a, b, elbow);
      lower.getWorldPosition(b);
      end.getWorldPosition(c);
      aim(lower, b, c, target);
    },
  };
}
