// Cities the social Worker serves (docs/specs/social-v1.md 11b). `mpu` is
// metres per world unit (src/geo.js METRES_PER_UNIT). `box` is a sanity box
// in world units, not the walkable area: the city's wide_bbox projected from
// the map origin and rounded out (Braga: cities/braga.json wide_bbox
// 41.47-41.63 N, 8.55-8.30 W, origin 41.5503 N, 8.42 W). North is -z.

export const CITIES = {
  braga: { id: 'braga', mpu: 4, box: { x0: -2750, x1: 2550, zN: -2250, zS: 2300 }, tower: { x: 307.327, z: -46.27 } },
};

export const inBox = (box, x, z) => x >= box.x0 && x <= box.x1 && z >= box.zN && z <= box.zS;
