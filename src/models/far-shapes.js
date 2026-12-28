import { MAT } from './kit.js';

const FAR_PROFILES = {
  urn: [[0, 0], [0.2, 0], [0.12, 0.15], [0.3, 0.42], [0.1, 0.75], [0, 1]],
  finial: [[0, 0], [0.26, 0], [0.14, 0.18], [0.3, 0.42], [0.08, 0.7], [0, 1]],
  basin: [[0, 0], [0.26, 0], [0.2, 0.5], [0.9, 0.7], [0.92, 0.95]],
};
const FAR_ROBE = [[0.155, 0], [0.105, 0.56], [0.125, 0.75], [0, 0.84]];

function turned(kind) {
  return (k, { r, h, seg = 9, squash = 1 }, color, x, y, z) => {
    k.lathe(FAR_PROFILES[kind], 4, color, x, y, z, { sr: r, sh: h, sz: squash, flat: true });
    k.push({ x, y, z });
    k.carving('turned', { profile: kind, r, h, seg, squash, color });
    k.pop();
  };
}

export const farUrn = turned('urn');
export const farFinial = turned('finial');
export const farBasin = turned('basin');

export function farStatue(k, h, color, x, y, z, { ry = 0, pose, holds } = {}) {
  k.push({ x, y, z, ry });
  k.figure({ height: h, pose, color, holds });
  k.lathe(FAR_ROBE, 5, color, 0, 0, 0, { sr: h, sh: h, sz: 0.8, flat: true, mat: MAT.smooth });
  k.ico(h * 0.068, 0, color, 0, h * 0.9, h * 0.01, { mat: MAT.smooth });
  k.pop();
}

export function farArchedWindow(k, { w, h }, color, x, y, z) {
  k.box(w, h, 0.08, 'dark', x, y, z);
  k.push({ x, y, z });
  k.carving('archedWindow', { w, h, color });
  k.pop();
}

export function farArms(k, w, h, depth, color, x, y, z) {
  k.box(w * 0.8, h * 0.7, depth * 0.8, color, x, y + h * 0.12, z);
  k.push({ x, y, z });
  k.carving('arms', { w, h, depth, color });
  k.pop();
}
