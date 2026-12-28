import { withinReach } from './polygon.js';

export const CALCADA = { waves: 1, net: 2, sidewalk: 3, street: 4, slabs: 5 };

const SLAB_NAMES = /^Rossio da S[ée]$/i;
const WAVE_NAMES = /Pra[çc]a da Rep[úu]blica|Avenida Central|Largo do Pa[çc]o|Rossio|Pra[çc]a do Munic[íi]pio/i;
const SQUARE_NAMES = /^(Largo|Pra[çc]a|Praceta|Campo|Terreiro|Rossio|Adro|Avenida|Alameda)\b/i;

export function calcadaPatternOf(name = '', kind = 'street') {
  const label = name || '';
  if (SLAB_NAMES.test(label)) return CALCADA.slabs;
  if (WAVE_NAMES.test(label)) return CALCADA.waves;
  if (kind === 'square' || SQUARE_NAMES.test(label)) return CALCADA.net;
  return CALCADA.street;
}

export function besideSquares(asked, x, z, slabSquares, reach) {
  const joins = asked === CALCADA.sidewalk && slabSquares.some(({ poly }) => withinReach(poly, x, z, reach));
  return joins ? CALCADA.slabs : asked;
}
