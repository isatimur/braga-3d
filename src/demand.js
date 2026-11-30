// How many people are out in the streets, hour by hour (pure: no three, no
// DOM, so node imports it). people.js re-exports pedestrianDemand and
// DEMAND_MAX; streetscape.js calls pedestrianDemand once a frame.

// share of the peak, hour by hour (value at hh:30)
export const WEEKDAY = [0.2, 0.12, 0.06, 0.03, 0.03, 0.04, 0.08, 0.22, 0.42, 0.5, 0.58, 0.72, 0.96, 1, 0.78, 0.6, 0.62, 0.74, 0.86, 0.88, 0.8, 0.66, 0.46, 0.3];
export const WEEKEND = [0.32, 0.22, 0.12, 0.06, 0.03, 0.03, 0.05, 0.1, 0.2, 0.36, 0.55, 0.74, 0.92, 0.96, 0.82, 0.72, 0.74, 0.8, 0.86, 0.92, 0.9, 0.8, 0.64, 0.46];
// crowd curves by name; a peak window in data/calendar.json selects
// 'festival-night' (a festival night: the city is out all night)
export const CROWD_CURVES = {
  'festival-night': [1.25, 1.15, 0.95, 0.7, 0.42, 0.22, 0.12, 0.15, 0.3, 0.45, 0.6, 0.75, 0.95, 1, 0.9, 0.85, 0.95, 1.1, 1.25, 1.35, 1.45, 1.5, 1.5, 1.42],
};
export const lerpHour = (P, hour) => {
  const h = (((hour - 0.5) % 24) + 24) % 24;
  const i = Math.floor(h);
  return P[i] + (P[(i + 1) % 24] - P[i]) * (h - i);
};
// demand 0..1.5 (1: a normal lunch hour); ymd: the Lisbon date (20260623)
export function pedestrianDemand(hour, weekend, ymd = 0) {
  const md = ymd % 10000;
  // the festival: from the afternoon of the 23rd to the morning of the 24th
  if ((md === 623 && hour >= 12) || (md === 624 && hour < 8)) return lerpHour(CROWD_CURVES['festival-night'], hour);
  return lerpHour(weekend ? WEEKEND : WEEKDAY, hour);
}
export const DEMAND_MAX = 1.5;
