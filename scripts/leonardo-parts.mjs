// Colégio Leonardo da Vinci stands on two sites (braga-053). The sede is at
// Rua Conselheiro Bento Miguel 10, by the Largo de Infías roundabout (OSM
// node 2806164031, roundabout ways w239598122 and others); the polo is at
// Rua de Santa Margarida 75, across the street from Escola Secundária Sá de
// Miranda (OSM w108315658). Sources: colegioldvinci.com (home, sobre-nos,
// contactos; checked 2026-11-29), Correio do Minho 2016-09-16.
//
// braga-048 put a "polo house" 50 m behind the sede, on a Microsoft footprint
// that is not the school's (ms:3, its outbuilding ms:4, and a sketched garden
// east of it). This script:
//   1. drops those three parts from data/footprints.json and gives the two
//      Microsoft polygons back to data/buildings-ms.json as plain buildings
//      (height by the area class of scripts/fetch-ms-buildings.mjs);
//   2. adds the polo site, traced from aerial imagery (ESRI World Imagery z19,
//      reference only, 2026-11-29): the house with the hip roof (the school's
//      photos "Fachada do Polo" and the pitch seen from a roof), its box
//      garden on the street side, the synthetic-turf pitch north of the house,
//      the white block east of the pitch and the small wing south of the house;
//   3. drops the Microsoft blob that merged the polo house with its
//      neighbours (it overlaps the new parts; a --build of
//      fetch-ms-buildings.mjs drops it the same way).
// Idempotent. Run: node scripts/leonardo-parts.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const FP = 'data/footprints.json';
const MS = 'data/buildings-ms.json';
const fp = JSON.parse(readFileSync(FP, 'utf8'));
const ms = JSON.parse(readFileSync(MS, 'utf8'));
const site = fp['leonardo-da-vinci'];
if (!site) throw new Error('leonardo-da-vinci footprint not found');

const AERIAL = 'traced from aerial imagery (ESRI World Imagery z19, reference only, 2026-11-29)';
const POLO = [
  {
    tag: 'building',
    osm: null,
    synth: 'sketch:polo',
    source: `${AERIAL}; the school's photos of the polo front and garden (colegioldvinci.com, reference only)`,
    pts: [[41.55638, -8.41683], [41.55639, -8.41653], [41.55622, -8.41651], [41.55621, -8.41682]],
    closed: true,
    height_m: 14.5,
    height_source: 'estimate',
    name: 'Polo (Rua de Santa Margarida 75)',
  },
  {
    tag: 'garden',
    osm: null,
    synth: 'sketch:jardim-polo',
    source: `${AERIAL}; the box garden of the school's photo "polo-fachada-jardim"`,
    pts: [[41.556354, -8.417], [41.556354, -8.41685], [41.556214, -8.41685], [41.556214, -8.41714], [41.55632, -8.41714], [41.55632, -8.417]],
    closed: true,
    height_m: 0,
    height_source: 'flat',
    name: 'Jardim do polo',
  },
  {
    tag: 'pitch',
    osm: null,
    synth: 'sketch:campo-polo',
    source: `${AERIAL}; the school's photo "campus-campo-vista" (synthetic turf, futsal goals)`,
    pts: [[41.556523, -8.41702], [41.556523, -8.41671], [41.556402, -8.41671], [41.556402, -8.41702]],
    closed: true,
    height_m: 0,
    height_source: 'flat',
    name: 'Campo do polo',
  },
  {
    tag: 'building',
    osm: null,
    synth: 'sketch:bloco-polo',
    source: `${AERIAL}; the roof the school's photo "campus-campo-vista" was taken from`,
    pts: [[41.556591, -8.41667], [41.556591, -8.41651], [41.556418, -8.41651], [41.556418, -8.41667]],
    closed: true,
    height_m: 9.5,
    height_source: 'estimate',
    name: 'Bloco nascente do polo',
  },
  {
    tag: 'building',
    osm: null,
    synth: 'sketch:ala-sul-polo',
    source: AERIAL,
    pts: [[41.556214, -8.41678], [41.556214, -8.41672], [41.556093, -8.41672], [41.556093, -8.41678]],
    closed: true,
    height_m: 6,
    height_source: 'estimate',
    name: 'Ala sul do polo',
  },
];

// --- 1. the braga-048 parts on the wrong spot
const WRONG = /^(Polo \(casa de Santa Margarida\)|Anexo do polo|Jardim do polo)$/;
const back = [];
for (const p of site.parts) {
  if (!WRONG.test(p.name || '') || p.osm || !/^(ms|sketch):/.test(p.synth || '')) continue;
  if (p.synth.startsWith('ms:')) back.push(p.pts);
}
const polyArea = (pts) => {
  const lat0 = pts[0][0];
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [y0, x0] = pts[i];
    const [y1, x1] = pts[(i + 1) % pts.length];
    a += x0 * kx * y1 * 110574 - x1 * kx * y0 * 110574;
  }
  return Math.abs(a / 2);
};
const areaClass = (m2) => (m2 <= 80 ? 4 : m2 <= 200 ? 7 : m2 <= 600 ? 10 : 12);
const same = (a, b) => a.length === b.length && a.every((q, i) => q[0] === b[i][0] && q[1] === b[i][1]);
for (const pts of back) {
  if (ms.buildings.some((b) => same(b.p, pts))) continue;
  ms.buildings.push({ p: pts, h: areaClass(polyArea(pts)), k: 'ms' });
}
site.parts = site.parts.filter((p) => !WRONG.test(p.name || '') && !POLO.some((q) => q.name === p.name));

// --- 2. the polo site
site.parts.push(...POLO);
site.verify =
  'no wikidata; OSM has only the school node (amenity=school, ref 500616) at the sede. Two sites (colegioldvinci.com contactos): the sede at Rua Conselheiro Bento Miguel 10 by the Largo de Infías roundabout (outline and annex from Microsoft ML footprints), the polo at Rua de Santa Margarida 75 across the street from Escola Secundária Sá de Miranda (w108315658; house, garden, pitch and blocks traced from aerial imagery, reference only).';
site.height_note =
  'No published heights. The sede (Microsoft ML footprint, ML height 10.5 m) is an older tiled house on Rua Conselheiro Bento Miguel with two-storey school wings under white roofs behind it: about 10.5 m. The polo house on Rua de Santa Margarida has three tall storeys (school photo): eaves about 12 m, hip-roof ridge about 14.5 m.';

// --- 3. Microsoft buildings under the new parts
const inPoly = (pts, la, lo) => {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ai, oi] = pts[i];
    const [aj, oj] = pts[j];
    if (ai > la !== aj > la && lo < ((oj - oi) * (la - ai)) / (aj - ai) + oi) c = !c;
  }
  return c;
};
const centre = (pts) => pts.reduce((s, q) => [s[0] + q[0] / pts.length, s[1] + q[1] / pts.length], [0, 0]);
const before = ms.buildings.length;
ms.buildings = ms.buildings.filter((b) => {
  const [la, lo] = centre(b.p);
  return !POLO.some((q) => q.tag === 'building' && inPoly(q.pts, la, lo));
});

writeFileSync(FP, JSON.stringify(fp, null, 2) + '\n');
writeFileSync(MS, JSON.stringify(ms));
console.log(`leonardo-da-vinci parts: ${site.parts.map((p) => p.name).join(' | ')}`);
console.log(`buildings-ms: ${back.length} given back, ${before - ms.buildings.length} dropped under the polo, ${ms.buildings.length} total`);
