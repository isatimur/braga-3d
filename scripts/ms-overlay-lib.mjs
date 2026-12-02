// Pure helpers of the overlay crops (docs/specs/osm-buildings-v1.md, Section 8, "Overlay re-measure").
import { svgPoint, windowOf } from './ms-label-lib.mjs';

// Pixel [x, y] of a [lat, lon] vertex in the 480 px crop of a row centred on (lat, lon).
// Same formula as the sheet (svgPoint).
export const toPixel = (v, lat, lon) => svgPoint(v, lat, lon);

// Cohen's kappa of two label arrays of equal length.
export function kappa(a, b) {
  const n = a.length;
  const cats = [...new Set([...a, ...b])];
  const po = a.filter((x, i) => x === b[i]).length / n;
  const pe = cats.reduce((s, c) => s + (a.filter((x) => x === c).length / n) * (b.filter((x) => x === c).length / n), 0);
  return pe === 1 ? 1 : (po - pe) / (1 - pe);
}

// Rates over rows [{ stratum, label }]: false / (false + building + offset), offset likewise, unclear left out.
export function overlayRates(rows, wilson) {
  const c = (rs) => {
    const k = { building: 0, false: 0, offset: 0, unclear: 0 };
    for (const r of rs) k[r.label]++;
    const d = k.false + k.building + k.offset;
    return { n: rs.length, ...k, denom: d, false_rate: k.false / d, false_wilson: wilson(k.false, d), offset_rate: k.offset / d, offset_wilson: wilson(k.offset, d) };
  };
  const out = { pooled: c(rows), strata: {} };
  for (const s of [...new Set(rows.map((r) => r.stratum))].sort()) out.strata[s] = c(rows.filter((r) => r.stratum === s));
  return out;
}

// True when any vertex of the ring falls inside the crop window, with a margin in px.
export function ringTouchesCrop(ring, lat, lon, margin = 0) {
  const b = windowOf(lat, lon);
  void b;
  return ring.some((v) => {
    const [x, y] = toPixel(v, lat, lon);
    return x >= -margin && x <= 480 + margin && y >= -margin && y <= 480 + margin;
  });
}

// Pixel polygons of every OSM ring that touches the crop. `rings` is an array of [[lat, lon], ...].
export function osmPolygons(rings, lat, lon) {
  return rings.filter((r) => ringTouchesCrop(r, lat, lon)).map((r) => r.map((v) => toPixel(v, lat, lon)));
}
