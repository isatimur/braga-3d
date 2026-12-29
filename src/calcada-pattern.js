import { pip, withinReach } from './polygon.js';

export const CALCADA = { waves: 1, net: 2, sidewalk: 3, street: 4, slabs: 5, plaza: 6 };

const SLAB_NAMES = /^Rossio da S[ée]$/i;
const PLAZA_NAMES = /^(Pra[çc]a da Rep[úu]blica|Avenida Central|Largo do Bar[ãa]o de S[ãa]o Martinho)$/i;
const WAVE_NAMES = /Largo do Pa[çc]o|Rossio|Pra[çc]a do Munic[íi]pio/i;
const SQUARE_NAMES = /^(Largo|Pra[çc]a|Praceta|Campo|Terreiro|Rossio|Adro|Avenida|Alameda)\b/i;

export function calcadaPatternOf(name = '', kind = 'street') {
  const label = name || '';
  if (SLAB_NAMES.test(label)) return CALCADA.slabs;
  if (PLAZA_NAMES.test(label)) return CALCADA.plaza;
  if (WAVE_NAMES.test(label)) return CALCADA.waves;
  if (kind === 'square' || SQUARE_NAMES.test(label)) return CALCADA.net;
  return CALCADA.street;
}

const GARDEN_REACH = 2;

export function gardenPaving(areas, gardens) {
  const squares = gardens.flatMap((garden) => garden.squares);
  const isDrawnBy = (area) => (poly) => pip(poly, area.cx, area.cz);
  const replaced = areas.filter((area) => !area.name && squares.some(isDrawnBy(area)));
  const kept = areas.filter((area) => !replaced.includes(area)).map((area) => {
    const inGarden = !area.name && gardens.some(({ outline }) => withinReach(outline, area.cx, area.cz, GARDEN_REACH));
    return inGarden ? { ...area, pat: CALCADA.plaza } : area;
  });
  return { kept, replaced, squares: squares.map((poly) => ({ name: '', kind: 'square', poly, pat: CALCADA.plaza, toOutline: true })) };
}

export function besideSquares(asked, x, z, slabSquares, reach) {
  const joins = asked === CALCADA.sidewalk && slabSquares.some(({ poly }) => withinReach(poly, x, z, reach));
  return joins ? CALCADA.slabs : asked;
}
