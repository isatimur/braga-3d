// Does a landmark model stand over a house? The plan of a landmark is the
// box of its model, and a box is larger than the model: the houses in its
// corners belong to the street, not to the landmark. modelCover() answers
// with the model's own triangles: the share of a house's ground plan that
// lies under model mass (a top at least MASS_M above the ground). Pure:
// arrays in, a number out; no three.js, so node tests and scripts use it.

export const MASS_M = 2.5; // lower than this is paving, steps, a wall base
// (at 0.5 the two houses beside Casa dos Coimbras, 30 % under its roof, come
// back and their roofs cut into the model's)
export const COVER_MIN = 0.25; // a house with this share under the model is the model's
// Outside the mask box (a model part beyond it: a chapel of Bom Jesus) a
// house is the model's only when most of it lies under the model.
export const DOUBLE_MIN = 0.5;

const inRect = (x, z, r) => {
  const dx = x - r.cx;
  const dz = z - r.cz;
  return Math.abs(dx * r.ux + dz * r.uz) <= r.hu && Math.abs(-dx * r.uz + dz * r.ux) <= r.hv;
};

// A house (ground plan pts [{x, z}], vertex mean cx, cz) against the plans
// of the landmark models. plan = { cx, cz, ux, uz, hu, hv [, cover, box] }:
// the mask box, modelCover() of the model, the model's whole box { x0, x1,
// z0, z1 }. Returns 1: the model draws this place, leave the house out;
// 2: in a mask box, but the model does not stand over it; 0: clear.
// A plan without cover masks its whole box (the rule before model-cover).
export function planMask(plans, cx, cz, pts) {
  let seen = 0;
  for (const r of plans) {
    if (!r) continue;
    if (inRect(cx, cz, r)) {
      if (!r.cover || r.cover(pts) >= COVER_MIN) return 1;
      seen = 2;
    } else if (r.cover && r.box && cx >= r.box.x0 && cx <= r.box.x1 && cz >= r.box.z0 && cz <= r.box.z1 && r.cover(pts) >= DOUBLE_MIN) return 1;
  }
  return seen;
}

const inPoly = (x, z, poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) c = !c;
  }
  return c;
};

// Up to about `max` points inside the polygon on a square lattice, plus the
// vertex mean when it lies inside. Never empty.
export function samplesIn(poly, max = 36) {
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  let cx = 0;
  let cz = 0;
  for (const p of poly) {
    if (p.x < x0) x0 = p.x;
    if (p.x > x1) x1 = p.x;
    if (p.z < z0) z0 = p.z;
    if (p.z > z1) z1 = p.z;
    cx += p.x / poly.length;
    cz += p.z / poly.length;
  }
  const step = Math.sqrt(Math.max(1e-9, (x1 - x0) * (z1 - z0)) / max);
  const out = [];
  for (let x = x0 + step / 2; x < x1; x += step) {
    for (let z = z0 + step / 2; z < z1; z += step) if (inPoly(x, z, poly)) out.push({ x, z });
  }
  if (!out.length || inPoly(cx, cz, poly)) out.push({ x: cx, z: cz });
  return out;
}

// positions: flat [x, y, z, ...] of the model, relative to `pivot` {x, y, z}
// (the same units as the house polygons); index: triangle indices or null.
// heightAt(x, z): the ground. massUp: MASS_M in those units.
// Returns cover(poly [{x, z}]) -> share 0..1 of the polygon under model mass.
export function modelCover(positions, index, pivot, heightAt, massUp) {
  const nTri = (index ? index.length : positions.length / 3) / 3;
  const vx = (t, k) => (index ? index[t * 3 + k] : t * 3 + k) * 3;
  const ups = (poly) => {
    const pts = samplesIn(poly);
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (const p of pts) {
      if (p.x < x0) x0 = p.x;
      if (p.x > x1) x1 = p.x;
      if (p.z < z0) z0 = p.z;
      if (p.z > z1) z1 = p.z;
    }
    x0 -= pivot.x;
    x1 -= pivot.x;
    z0 -= pivot.z;
    z1 -= pivot.z;
    const top = new Float64Array(pts.length).fill(-Infinity);
    for (let t = 0; t < nTri; t++) {
      const a = vx(t, 0);
      const b = vx(t, 1);
      const c = vx(t, 2);
      const ax = positions[a];
      const bx = positions[b];
      const cxx = positions[c];
      if ((ax < x0 && bx < x0 && cxx < x0) || (ax > x1 && bx > x1 && cxx > x1)) continue;
      const az = positions[a + 2];
      const bz = positions[b + 2];
      const czz = positions[c + 2];
      if ((az < z0 && bz < z0 && czz < z0) || (az > z1 && bz > z1 && czz > z1)) continue;
      const d = (bz - czz) * (ax - cxx) + (cxx - bx) * (az - czz);
      if (Math.abs(d) < 1e-12) continue; // a wall seen from above: no area
      for (let i = 0; i < pts.length; i++) {
        const x = pts[i].x - pivot.x;
        const z = pts[i].z - pivot.z;
        const l1 = ((bz - czz) * (x - cxx) + (cxx - bx) * (z - czz)) / d;
        const l2 = ((czz - az) * (x - cxx) + (ax - cxx) * (z - czz)) / d;
        const l3 = 1 - l1 - l2;
        if (l1 < 0 || l2 < 0 || l3 < 0) continue;
        const y = l1 * positions[a + 1] + l2 * positions[b + 1] + l3 * positions[c + 1];
        if (y > top[i]) top[i] = y;
      }
    }
    // the model's top over the ground at each sample (-Infinity: no model)
    return Array.from(top, (y, i) => pivot.y + y - heightAt(pts[i].x, pts[i].z));
  };
  const cover = (poly) => {
    const up = ups(poly);
    return up.filter((u) => u >= massUp).length / up.length;
  };
  cover.ups = ups; // checks print the heights
  return cover;
}
