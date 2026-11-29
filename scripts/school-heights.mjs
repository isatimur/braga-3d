// School levels and default heights for buildings on a school site
// (scripts/fetch-schools.mjs, scripts/fetch-buildings.mjs). OSM tags most
// school blocks building=school or =yes with no height: the old defaults
// were 12 m (school) and 7 m (yes) whatever the school. These are storey
// counts of the Portuguese school types, 3.2 m a storey plus a parapet:
//   kg         jardim de infância, creche: one storey          4 m
//   primary    escola básica do 1.º ciclo (Plano dos Centenários
//              buildings and their successors): one or two storeys  6.5 m
//   basic      escola básica 2.º/3.º ciclo, colégio, externato,
//              escola profissional, conservatório: two storeys     7.5 m
//   secondary  escola secundária, liceu: three storeys         10.5 m
//   higher     university, college: three storeys              10.5 m
// A sports hall (building=sports_hall | sports_centre | gym, or a name with
// pavilhão / gimnodesportivo) is 9 m; sheds and the small kinds keep 3.5 m.
// A height or building:levels tag always wins (geo-lib.mjs tagHeight).

export function schoolLevel(t = {}) {
  const a = t.amenity;
  const n = (t.name || '').toLowerCase();
  if (a === 'university' || a === 'college') return 'higher';
  if (a === 'kindergarten') return 'kg';
  if (/secund[aá]ria|secondária|liceu/.test(n)) return 'secondary';
  if (/[23]\.?[ºo°]\s*(e\s*3\.?[ºo°]\s*)?ciclo/.test(n)) return 'basic';
  // "Escola Básica de <place>": the parish schools, 1.º ciclo (often with a
  // jardim de infância in the same building)
  if (/1\.?[ºo°]\s*ciclo|prim[aá]ria|escola b[aá]sica/.test(n)) return 'primary';
  if (/jardim de inf|jardim escola|infant[aá]rio|creche|pr[eé]-escolar/.test(n)) return 'kg';
  return 'basic';
}

// Single school buildings that the defaults draw wrong, from a free photo.
// h: wall height (m) when OSM has none; k: the building kind (public: the
// ring style's punched windows, granite plinth and cornice, not the school
// style's wide windows); wc: wall colour.
export const SCHOOL_OVERRIDES = {
  // Escola Secundária Sá de Miranda, the former Colégio do Espírito Santo,
  // rebuilt 1928-1933: three tall storeys of punched windows behind a
  // parapet, cream render between granite pilasters and bands
  // (commons.wikimedia.org/wiki/File:Escola_Sa_de_Miranda.JPG, CC BY-SA;
  // en.wikipedia.org/wiki/Escola_Secundária_Sá_de_Miranda: "a three-floor
  // facade reconstructed in the Nationalist style"). 13 m: 3 x 4 m + parapet.
  w276002401: { h: 13, k: 'public', wc: '#ddd3bd' },
  w384335094: { h: 13, k: 'public', wc: '#ddd3bd' },
};

export const LEVEL_H ={ kg: 4, primary: 6.5, basic: 7.5, secondary: 10.5, higher: 10.5 };
const SMALL = new Set(['garage', 'garages', 'shed', 'hut', 'carport', 'roof', 'kiosk', 'toilets', 'greenhouse', 'guardhouse', 'service', 'tent', 'construction']);
const HALL = new Set(['sports_hall', 'sports_centre', 'gym', 'gymnasium']);

// Default height (m) of a building without a height tag on a site of level ed.
export function schoolHeight(t = {}, ed, areaM2) {
  const b = t.building || 'yes';
  if (SMALL.has(b) || areaM2 < 40) return 3.5;
  const n = (t.name || '').toLowerCase();
  if (HALL.has(b) || /pavilh[aã]o|gimno|gin[aá]sio/.test(n)) return 9;
  if (b === 'kindergarten') return LEVEL_H.kg;
  if (b === 'house' || b === 'detached' || b === 'apartments' || b === 'residential') return null; // a house on the site: the house default
  return LEVEL_H[ed] ?? LEVEL_H.basic;
}
