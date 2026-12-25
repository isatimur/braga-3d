export const UNKNOWN = 255;
const EDGE_PX = 1.4;
const FEWEST_PX = 5;
const GREENEST = 0.45;
const LUMA = [0.2126, 0.7152, 0.0722];
const toLinear = (v) => (v <= 10.31475 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const toSrgb = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055));
const LINEAR = Float64Array.from({ length: 256 }, (_, v) => toLinear(v));
export const luma = (c) => c[0] * LUMA[0] + c[1] * LUMA[1] + c[2] * LUMA[2];
export const toHex = (c) => `#${c.map((v) => toSrgb(v).toString(16).padStart(2, '0')).join('')}`;
export const fromHex = (h) => [1, 3, 5].map((i) => LINEAR[parseInt(h.slice(i, i + 2), 16)]);

const pointInPoly = ([x, y], ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
};

const edgeDistance = (p, ring) => {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]));
  }
  return best;
};

const isLeaf = ([r, g, b]) => g > r * 1.04 && g > b * 1.06;

export function roofColour(ring, pixel) {
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  const all = [];
  const deep = [];
  for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
    for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) {
      const centre = [x + 0.5, y + 0.5];
      if (!pointInPoly(centre, ring)) continue;
      const rgb = pixel(x, y);
      if (!rgb) continue;
      all.push(rgb);
      if (edgeDistance(centre, ring) >= EDGE_PX) deep.push(rgb);
    }
  }
  const seen = deep.length >= FEWEST_PX ? deep : all;
  if (seen.length < FEWEST_PX) return null;
  const roof = seen.filter((c) => !isLeaf(c));
  if (roof.length < seen.length * (1 - GREENEST) || roof.length < FEWEST_PX) return null;
  const linear = roof.map((c) => c.map((v) => LINEAR[v])).sort((a, b) => luma(a) - luma(b));
  const sunlit = linear.slice(Math.floor(linear.length * 0.4), Math.ceil(linear.length * 0.9));
  return [0, 1, 2].map((k) => sunlit.reduce((sum, c) => sum + c[k], 0) / sunlit.length);
}

export function hazeOf(histograms, share = 0.01) {
  return histograms.map((h) => {
    const wanted = h.reduce((a, b) => a + b, 0) * share;
    let seen = 0;
    return LINEAR[h.findIndex((n) => (seen += n) >= wanted)];
  });
}

const isTile = ([r, g, b]) => r > g * 1.5 && r > b * 1.7;
export function exposureTo(colours, tileLuma) {
  const tiles = colours.filter((c) => c && isTile(c)).map(luma).sort((a, b) => a - b);
  return tiles.length ? tileLuma / tiles[tiles.length >> 1] : 1;
}

const TILE_CHROMA = 2.1;
const DEEP_SHADE = 0.02;
const LEAST_OF_GREY = 0.35;
const unit = (v) => Math.max(0, Math.min(1, v));
export function asTileOrGrey(c) {
  const grey = luma(c);
  if (grey < DEEP_SHADE) return null;
  const warmth = unit((c[0] / Math.max(c[1], 1e-6) - 1.1) / 0.5);
  const lowest = Math.min(...c);
  const most = lowest < grey ? Math.max(1, (grey * (1 - LEAST_OF_GREY)) / (grey - lowest)) : 1;
  const chroma = Math.min(most, 1 + (TILE_CHROMA - 1) * warmth);
  return c.map((v) => unit(grey + (v - grey) * chroma));
}

const perceived = (c) => c.map((v) => Math.cbrt(v));
const apart = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const nearest = (c, centres) => {
  let best = 0;
  for (let i = 1; i < centres.length; i++) if (apart(c, centres[i]) < apart(c, centres[best])) best = i;
  return best;
};

export function makePalette(colours, size, rounds = 24) {
  const points = colours.map(perceived);
  const centres = [points[0]];
  const away = points.map((p) => apart(p, centres[0]));
  while (centres.length < size) {
    let far = 0;
    for (let i = 1; i < points.length; i++) if (away[i] > away[far]) far = i;
    if (away[far] === 0) break;
    centres.push(points[far]);
    points.forEach((p, i) => { away[i] = Math.min(away[i], apart(p, points[far])); });
  }
  for (let r = 0; r < rounds; r++) {
    const sums = centres.map(() => [0, 0, 0, 0]);
    for (const p of points) {
      const s = sums[nearest(p, centres)];
      s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++;
    }
    sums.forEach((s, i) => { if (s[3]) centres[i] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
  }
  return centres.map((c) => toHex(c.map((v) => v ** 3)));
}

export function encodeRoofs(colours, palette) {
  const centres = palette.map((h) => perceived(fromHex(h)));
  return Buffer.from(colours.map((c) => (c ? nearest(perceived(c), centres) : UNKNOWN))).toString('base64');
}
