import { LITRES_PER_RING, PEOPLE_PER_RING, RINGS_FULL } from './funicular-car.js';

export const RING_EVERY_S = 0.8;
const FEWEST_RINGS = 2;

export function ringsOf(departure) {
  const mixed = Math.imul(departure + 1, 2654435761) >>> 0;
  return FEWEST_RINGS + (mixed % (RINGS_FULL - FEWEST_RINGS + 1));
}

export const loadOf = (rings) => ({ people: rings * PEOPLE_PER_RING, litres: rings * LITRES_PER_RING });

export function createRinger(times) {
  let last = null;
  return (time) => {
    const now = bellPhase(time, times);
    const before = last;
    last = now;
    const sameStop = before?.departure === now.departure;
    if (!before || !now.rung || (sameStop && before.rung === now.rung)) return null;
    return now.waiting || sameStop ? now : null;
  };
}

export function bellPhase(time, { trip, dwell }) {
  const leg = trip + dwell;
  const departure = Math.floor(time / leg);
  const since = time - departure * leg;
  const rings = ringsOf(departure);
  const first = dwell - rings * RING_EVERY_S;
  const rung = since < first ? 0 : Math.min(rings, 1 + Math.floor((since - first) / RING_EVERY_S));
  return { departure, rings, rung: since >= dwell ? rings : rung, waiting: since < dwell };
}
