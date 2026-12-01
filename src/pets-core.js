// Pure rules of the resident pets (docs/specs/play-mobile-v3-phase-6.md, Part
// `pets`): the tables of the shader, the shape map, the per-instance rows and
// the visible set. No three.js, no storage. Units: metres on the scene plane
// (x east, z south); pets.js converts to scene units.
export const SHOW_M = 60;
export const HIDE_M = 66;
export const CAP = 16;
export const CAP_LITE = 8;
export const PET_PERIOD = 20 * Math.PI;

export const POSES = ['stand', 'sit', 'lie', 'loaf'];
export const PATTERNS = ['plain', 'stripes', 'patches', 'tuxedo', 'calico', 'points', 'socks'];
export const COAT_HEX = { preto: '#25211f', branco: '#efeae0', cinzento: '#8a8d93', laranja: '#d4862e', castanho: '#7b5130', fulvo: '#c8a15f' };
export const COLLAR_HEX = '#b3392f';
const COATS = Object.keys(COAT_HEX);

// the 12 boxes: x0, x1, y0, y1, z0, z1, anchor (b body, g ground), group (T trunk, F front, FL, HL, Y tail)
export const PARTS = [
  [-0.10, 0.10, 0.25, 0.50, -0.30, 0.30, 'b', 'T'],
  [-0.07, 0.07, 0.38, 0.62, 0.20, 0.34, 'b', 'F'],
  [-0.08, 0.08, 0.50, 0.68, 0.32, 0.50, 'b', 'F'],
  [-0.04, 0.04, 0.52, 0.60, 0.50, 0.62, 'b', 'F'],
  [0.03, 0.075, 0.68, 0.80, 0.34, 0.38, 'b', 'F'],
  [-0.075, -0.03, 0.68, 0.80, 0.34, 0.38, 'b', 'F'],
  [0.03, 0.095, 0, 0.25, 0.16, 0.23, 'g', 'FL'],
  [-0.095, -0.03, 0, 0.25, 0.16, 0.23, 'g', 'FL'],
  [0.03, 0.095, 0, 0.25, -0.23, -0.16, 'g', 'HL'],
  [-0.095, -0.03, 0, 0.25, -0.23, -0.16, 'g', 'HL'],
  [-0.02, 0.02, 0.42, 0.50, -0.36, -0.30, 'b', 'Y'],
  [-0.02, 0.02, 0.42, 0.50, -0.46, -0.36, 'b', 'Y'],
];
// the idle pivots, reference metres before the shape transform
export const PIVOTS = { ear: [0.0525, 0.68, 0.36], tail: [0, 0.46, -0.30] };

// code: [size factor, droop 0..1]
export const EARS = [[1.0, 0.0], [1.45, 0.0], [1.0, 0.5], [1.0, 0.9], [0.75, 0.85], [1.4, 0.95]];
export const EAR_IDS = ['prick', 'prick-large', 'half', 'drop', 'drop-small', 'drop-long'];
// code: [lift -1..1, length factor]
export const TAILS = [[0.8, 1.0], [0.85, 1.5], [0.55, 1.0], [-0.8, 1.0], [-0.6, 1.0], [1.0, 1.0], [0.3, 0.45], [-0.2, 1.0]];
export const TAIL_IDS = ['up', 'long-up', 'sickle', 'down', 'hook', 'curl', 'short', 'otter'];
export const FUR_W = { short: 1.0, long: 1.12, curly: 1.08 };
// per pose: gap pitch head foreMin foreFold hind hindFold tailK tailYaw (tuned against Gate 7)
export const POSE = [
  [-1, 0.0, 0.0, 0.0, 0.0, -1, 0.0, 1.0, 0.0],
  [0.05, 0.5, -0.3, 0.12, 0.0, 0.12, 1.25, 0.4, 0.0],
  [0.02, 0.0, 0.1, 0.22, 1.45, 0.14, 1.35, 0.3, 0.35],
  [0.02, -0.04, 0.05, 0.05, 0.0, 0.05, 0.0, 0.0, 1.1],
];

export function hash01(i, seed) {
  const imul = Math.imul;
  let h = imul(seed ^ imul(i + 1, 0x9E3779B1), 0x85EBCA6B);
  h ^= h >>> 13;
  h = imul(h, 0xC2B2AE35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function shapeOf(breed) {
  const { h, len, leg, fur, snout, ears, tail } = breed.shape;
  const L = (0.25 * leg) / (1 - leg);
  const k = 4 * h * (1 - leg);
  return { k, fw: FUR_W[fur] ?? 1, L, ls: (len * h) / (k * 0.6), earsCode: EAR_IDS.indexOf(ears), tailCode: TAIL_IDS.indexOf(tail), snout };
}

// a core pet; it never changes x, z, yaw or pose
export function makePet(resident, index, breed, xM, zM) {
  return { id: resident.id, index, species: breed.species, x: xM, z: zM, yaw: (resident.yaw_deg * Math.PI) / 180, pose: POSES.indexOf(resident.pose), y: 0, slot: -1 };
}

// the per-instance rows of one pet; they depend on the pet and on nothing else
export function rowsOf(pet, doc) {
  const r = doc.residents[pet.index];
  const b = doc.breeds.find((x) => x.id === r.breed);
  const s = shapeOf(b);
  const second = r.coat.second ? COATS.indexOf(r.coat.second) : 6;
  return {
    shape: [s.L, s.ls, s.earsCode, s.tailCode],
    look: [second, PATTERNS.indexOf(r.coat.pattern) + 8 * (r.collar ? 1 : 0), s.snout, hash01(pet.index, 0x5e7e75)],
    pose: pet.pose,
    base: COAT_HEX[r.coat.base],
  };
}

// the visible set: carry-over to HIDE_M, new within SHOW_M, the nearest `cap`, sorted by index
export function shown(pets, walker, cap, current = []) {
  const d = (p) => Math.hypot(p.x - walker.x, p.z - walker.z);
  const had = new Set(current.map((c) => (typeof c === 'object' ? c.id : c)));
  const keep = pets.filter((p) => d(p) <= (had.has(p.id) ? HIDE_M : SHOW_M));
  const near = keep.length > cap ? keep.map((p) => [p, d(p)]).sort((a, b) => a[1] - b[1] || a[0].index - b[0].index).slice(0, cap).map((a) => a[0]) : keep;
  return near.sort((a, b) => a.index - b.index);
}

// the read-only rows of state.pets, scene units
export function mirror(pets, S) {
  return pets.map((p) => ({ id: p.id, x: p.x * S, y: p.y, z: p.z * S, pose: p.pose, slot: p.slot }));
}
