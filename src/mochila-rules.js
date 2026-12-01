// The Mochila writer rules (docs/specs/play-mobile-v3-phase-2.md, P2-D11). Pure:
// no clock, no visit flag, no storage. The caller passes the day and the save;
// the store decides whether the changed save is written.
import { lisbonDay } from './festas-core.js';
import { DAY_SORTE_MAX, MILESTONES, levelOf, own, yearOk } from './mochila-core.js';

export const NIGHT_SHIFT_H = 8;

export function stroke(save, petId, ymd) {
  const p = own(save.pets, petId) ? save.pets[petId] : { d: 0, last: 0, n: 0 };
  const before = p.d, point = ymd > p.last;
  if (point) p.d += 1;
  p.n += 1;
  p.last = Math.max(p.last, ymd);
  save.pets[petId] = p;
  return { point, level: levelOf(p.d), levelUp: levelOf(p.d) > levelOf(before) };
}

export const nightYmd = (date) => lisbonDay(new Date(+date - NIGHT_SHIFT_H * 3600000)).ymd;

export function hash01(i, seed) {
  const imul = Math.imul;
  let h = imul(seed ^ imul(i + 1, 0x9E3779B1), 0x85EBCA6B);
  h ^= h >>> 13;
  h = imul(h, 0xC2B2AE35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function sorteTap(save, night, year) {
  const s = save.sorte;
  if (!yearOk(year)) return { gained: false, n: s.day ? s.day.n : 0, best: 0, milestone: null };
  if (!s.day || night > s.day.ymd) s.day = { ymd: night, n: 0 };
  const d = s.day;
  if (d.n >= DAY_SORTE_MAX) return { gained: false, n: d.n, best: own(s.years, year) ? s.years[year].best : 0, milestone: null };
  d.n += 1;
  const y = own(s.years, year) ? s.years[year] : (s.years[year] = { total: 0, best: 0 });
  y.total += 1;
  y.best = Math.max(y.best, d.n);
  return { gained: true, n: d.n, best: y.best, milestone: MILESTONES.includes(d.n) ? d.n : null };
}

export function grant(save, item, ymd, year) {
  if (item.how !== 'look' && item.how !== 'taps') return false;
  const e = own(save.items, item.id) ? save.items[item.id] : null;
  if (!item.years) {
    if (e) return false;
    save.items[item.id] = { first: ymd };
    return true;
  }
  if (!yearOk(year) || (e && e.years && e.years.includes(year))) return false;
  save.items[item.id] = { first: e ? e.first : ymd, years: [...(e && e.years ? e.years : []), year].sort((a, b) => a - b) };
  return true;
}

export function visit(save, placeId, ymd) {
  if (own(save.places, placeId)) return false;
  save.places[placeId] = ymd;
  return true;
}
