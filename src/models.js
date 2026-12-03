// Procedural landmark models. DOM-free: node can import this file.
//
// buildModel(type, landmarkId, site) returns one merged, non-indexed
// BufferGeometry per landmark (attributes: position, normal, color, aEmit,
// aMat, aUv) plus userData.glass for transparent panes.
//
// Metric builders (builder.metric = true) draw at 1:1 in metres:
//   origin = centre of the OSM outline's box, y = 0 = the base (terrain
//   level at the site, see fit.js), local +z = the main front (the façade
//   faces +z), +x to the right of a viewer looking at that front.
// site = { footprint, dims }:
//   footprint: the OSM outline and parts already in this frame (fit.js
//     siteFrame()), with ground(x, z) = the visible terrain in metres
//     relative to the base, for sites that climb a slope;
//   dims: the record of data/dimensions.json for this landmark.
// A builder without .metric would be scaled uniformly by fit.js (legacy
// path, reported as LEGACY by scripts/check-fit.mjs); all 16 are metric.
import { Kit, PALETTE, MAT, triangleCount } from './models/kit.js';
// one file per landmark: { [id]: builder }, builder.metric = true
import bomJesus from './models/bomjesus.js';
import sameiro from './models/sameiro.js';
import se from './models/se.js';
import santaCruz from './models/santacruz.js';
import tibaes from './models/tibaes.js';
import arco from './models/arco.js';
import torre from './models/torre.js';
import raio from './models/raio.js';
import theatro from './models/theatro.js';
import biscainhos from './models/biscainhos.js';
import praca from './models/praca.js';
import avenida from './models/avenida.js';
import santaBarbara from './models/santabarbara.js';
import estadio from './models/estadio.js';
import termas from './models/termas.js';
import fonteIdolo from './models/fonteidolo.js';
import populo from './models/populo.js';
import ucp from './models/ucp.js';
import maio from './models/maio.js';
import parque from './models/parque.js';
import forum from './models/forum.js';
import leonardo from './models/leonardo.js';
import coimbras from './models/coimbras.js';
import congregados from './models/congregados.js';
import nogueira from './models/nogueira.js';
import saoMarcos from './models/saomarcos.js';
import uminho from './models/uminho.js';
import dmaria from './models/dmaria.js';
import frutuoso from './models/frutuoso.js';
import diogoSousa from './models/diogosousa.js';
// small modelled objects that are not landmarks (src/monuments.js)
import pelicano from './models/pelicano.js';
import saoVicente from './models/saovicente.js';
import turismo from './models/turismo.js';

const METRIC = { ...bomJesus, ...sameiro, ...se, ...santaCruz, ...tibaes, ...arco, ...torre, ...raio, ...theatro, ...biscainhos, ...praca, ...avenida, ...santaBarbara, ...estadio, ...termas, ...fonteIdolo, ...populo, ...ucp, ...maio, ...parque, ...forum, ...leonardo, ...coimbras, ...congregados, ...nogueira, ...saoMarcos, ...uminho, ...dmaria, ...frutuoso, ...diogoSousa };

export { PALETTE, MAT, triangleCount };

// Per landmark: model type, legacy target height (world units, used by the
// legacy path only), yaw (radians, legacy) and optional view: the bearing
// offset (radians, relative to the front) the camera prefers.
export const LANDMARK_SPECS = {
  'bom-jesus': { type: 'stairs-hill', h: 120, yaw: -Math.PI / 2 },
  sameiro: { type: 'basilica', h: 160, yaw: -1.2 },
  'se-braga': { type: 'cathedral', h: 68, yaw: -1.35 },
  'arco-porta-nova': { type: 'arch', h: 56, yaw: Math.PI / 2 },
  'santa-barbara': { type: 'garden', h: 44, yaw: Math.PI / 2 },
  'praca-republica': { type: 'plaza', h: 50, yaw: Math.PI / 2 },
  'theatro-circo': { type: 'theatre', h: 42, yaw: 1.35 },
  'palacio-raio': { type: 'palace', h: 36, yaw: 0.35 },
  'torre-menagem': { type: 'tower', h: 72, yaw: 0.2 },
  'santa-cruz': { type: 'church', h: 64, yaw: -1.25 },
  'estadio-braga': { type: 'stadium', h: 48, yaw: 0 },
  'termas-romanas': { type: 'ruins', h: 31, yaw: 0.3 },
  'fonte-idolo': { type: 'fountain', h: 10, yaw: 0.35 },
  tibaes: { type: 'monastery', h: 112, yaw: 0 },
  biscainhos: { type: 'museum', h: 40, yaw: 1.06 },
  'avenida-central': { type: 'avenue', h: 44, yaw: Math.PI / 2 },
  populo: { type: 'convent', h: 26, yaw: 0 },
  'ucp-braga': { type: 'campus', h: 26, yaw: 0 },
  'estadio-1-maio': { type: 'stadium-old', h: 30, yaw: 0 },
  'parque-ponte': { type: 'park', h: 10, yaw: 0 },
  'forum-braga': { type: 'forum', h: 14.5, yaw: 0 },
  'leonardo-da-vinci': { type: 'school-ldv', h: 14.5, yaw: 0 },
  coimbras: { type: 'chapel-manueline', h: 16, yaw: 0 },
  congregados: { type: 'basilica-twin', h: 32, yaw: 0 },
  'nogueira-silva': { type: 'house-museum', h: 13, yaw: 0 },
  'sao-marcos': { type: 'hospital-church', h: 20, yaw: 0 },
  'uminho-gualtar': { type: 'university', h: 19.2, yaw: 0 },
  'dmaria-ii': { type: 'school', h: 13, yaw: 0 },
  'sao-frutuoso': { type: 'visigothic', h: 9, yaw: 0 },
  'diogo-sousa': { type: 'museum-roman', h: 12.8, yaw: 0 },
};

const BUILDERS = { ...METRIC };

// Model type -> the landmark whose builder stands in for that type.
const TYPE_DEFAULT = Object.fromEntries(Object.entries(LANDMARK_SPECS).map(([id, s]) => [s.type, id]));

export const MODEL_TYPES = Object.keys(TYPE_DEFAULT);

// ------------------------------------------------------------ other cities
// Braga's builders above are the base set. Another city adds its own from
// src/models/index.<city>.js, which exports { builders, specs } in the
// same shapes as METRIC and LANDMARK_SPECS (its files live in
// src/models/<city>/). main.js and the check scripts call
// loadCityModels(CITY.id) before the first buildModel(). A landmark whose
// id has no builder falls back by model type, then to 'santa-cruz'.
export function registerModels({ builders = {}, specs = {}, monuments = {} } = {}) {
  Object.assign(BUILDERS, builders);
  Object.assign(MONUMENTS, monuments);
  Object.assign(LANDMARK_SPECS, specs);
  for (const [id, s] of Object.entries(specs)) {
    if (s?.type && !TYPE_DEFAULT[s.type] && builders[id]) {
      TYPE_DEFAULT[s.type] = id;
      MODEL_TYPES.push(s.type);
    }
  }
}

export async function loadCityModels(id) {
  if (!id || id === 'braga') return null;
  let mod;
  try {
    mod = await import(`./models/index.${id}.js`);
  } catch (e) {
    console.info(`[braga] no model registry for ${id} (src/models/index.${id}.js): landmarks use the type fallbacks`);
    return null;
  }
  registerModels(mod);
  return mod;
}

function resolve(type, landmarkId) {
  if (landmarkId && BUILDERS[landmarkId]) return landmarkId;
  if (TYPE_DEFAULT[type]) return TYPE_DEFAULT[type];
  return 'santa-cruz';
}

export function specFor(landmarkId, type) {
  return LANDMARK_SPECS[landmarkId] ?? LANDMARK_SPECS[resolve(type, landmarkId)] ?? { h: 50, yaw: 0 };
}

export function isMetric(type, landmarkId) {
  return !!BUILDERS[resolve(type, landmarkId)].metric;
}

// Fit rules a builder carries with it (builder.rule, see fit.js FIT_RULES).
export function builderRule(type, landmarkId) {
  return BUILDERS[resolve(type, landmarkId)].rule || {};
}

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

// site: { footprint, dims } (metric builders); legacy builders ignore it.
export function buildModel(type, landmarkId, site = null) {
  const id = resolve(type, landmarkId);
  const spec = LANDMARK_SPECS[id];
  const fn = BUILDERS[id];
  const k = new Kit(hash(id));
  let g;
  if (fn.metric) {
    fn(k, site);
    g = k.build();
    g.userData.metric = true;
  } else {
    fn(k);
    g = k.build(spec.h);
  }
  g.userData.type = spec.type;
  g.userData.builder = id;
  return g;
}

// ------------------------------------------------------------ monuments
// Small models that are not landmarks (cities/<id>.json monuments): a
// metric builder (metres, origin at the object's centre on the ground, +x
// east, +z south) with builder.outline(): the plan the walker and the
// crowd keep out of, in the same frame. Returns { geometry, outline } or
// null for an unknown id.
const MONUMENTS = { ...pelicano, ...saoVicente, ...turismo };

export function buildMonument(id) {
  const fn = MONUMENTS[id];
  if (!fn) return null;
  const k = new Kit(hash(id));
  fn(k);
  return { geometry: k.build(), outline: fn.outline?.() ?? [] };
}
