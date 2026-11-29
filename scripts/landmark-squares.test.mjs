// One paving on a square (braga-061). streetscape.js drapes the city calçada
// (calcada-squares) on every OSM square and pedestrian area near the centre,
// at heightAt + RIBBON_LIFT - 0.012. A landmark model that stands on such a
// square must not draw a second paving there: not under the calçada or in
// its plane (z-fighting, the edges of one peek past the other) and not
// above it (the Largo do Pópulo: the model's slab followed the raw DEM,
// up to 5 m over the levelled square, with its trees and benches).
// Its beds, walks and benches may stand on the calçada (PAVE .. PAVE + 1 m);
// a model surface outside that band over more than 10 % of a square fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { createProjection, S } from '../src/geo.js';
import { fitLandmark, padFor, setDims } from '../src/fit.js';
import { loadCityModels } from '../src/models.js';
import { PAVE, insetBed } from '../src/models/populo.js';
import { inside } from '../src/models/geom.js';

const DATA = new URL('../data/', import.meta.url);
const load = (f) => JSON.parse(readFileSync(new URL(f, DATA), 'utf8'));
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');

test('PAVE is the calçada level that streetscape.js drapes', () => {
  const lift = +src('roads.js').match(/export const RIBBON_LIFT = ([\d.]+)/)[1];
  assert.match(src('streetscape.js'), /heightAt\(p\.x, p\.z\) \+ RIBBON_LIFT - 0\.012/);
  assert.ok(Math.abs(PAVE - (lift - 0.012) / S) < 1e-6, `PAVE ${PAVE} m, calçada ${(lift - 0.012) / S} m`);
});

test('insetBed keeps the Largo do Pópulo parterre inside the square, no folds', () => {
  // a square with a few-decimetre OSM kink and a narrow lobe, like w363504384
  const sq = [[0, 0], [80, 0], [80, 40], [56, 44], [58, 68], [0, 68], [-0.6, 60], [-5, 66], [-6, 58], [0, 57.6]];
  const bed = insetBed(sq, 9);
  assert.ok(bed.length >= 4);
  for (const [x, z] of bed) assert.ok(inside(sq, x, z), `bed corner ${x.toFixed(1)}, ${z.toFixed(1)} outside the square`);
});

const ready = ['landmarks.json', 'roads.json', 'footprints.json', 'terrain.json', 'streetscape.json', 'dimensions.json'].every((f) => existsSync(new URL(f, DATA)));

test('no landmark model draws a second paving on a city square', { skip: !ready && 'braga data missing' }, async () => {
  setDims(load('dimensions.json'));
  await loadCityModels('braga');
  const landmarks = load('landmarks.json');
  const roads = load('roads.json');
  const footprints = load('footprints.json');
  const doc = load('streetscape.json');
  const proj = createProjection(roads.origin, roads.bbox, landmarks, load('terrain.json'));
  const T = proj.terrain;
  const warn = console.warn;
  console.warn = () => {};
  const fits = landmarks.map((l) => fitLandmark(l, { project: proj.project, rawAt: T.rawAt, heightAt: T.heightAt, footprints }));
  console.warn = warn;
  for (const f of fits) if (!f.fallback) T.addPad(padFor(f));
  // the up-facing triangles of each model, world units
  const models = fits.filter((f) => !f.fallback && f.geometry).map((f) => {
    const a = f.geometry.attributes.position.array;
    const ix = f.geometry.index?.array;
    const n = ix ? ix.length : a.length / 3;
    const tris = [];
    const P = (i) => [a[i * 3] + f.pivot.x, a[i * 3 + 1] + f.pivot.y, a[i * 3 + 2] + f.pivot.z];
    for (let k = 0; k < n; k += 3) {
      const A = P(ix ? ix[k] : k), B = P(ix ? ix[k + 1] : k + 1), C = P(ix ? ix[k + 2] : k + 2);
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
      const vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const L = Math.hypot(nx, ny, nz);
      if (L < 1e-12 || ny / L < 0.9) continue; // facing up
      tris.push([A, B, C]);
    }
    // the building itself (its outline) stands on the square: not paving
    const own = (footprints[f.id]?.outline || []).map(([la, lo]) => proj.project(la, lo)).map((p) => [p.x, p.z]);
    return { id: f.id, box: f.box, tris, own };
  });
  const heightsAt = (m, x, z) => {
    const out = [];
    for (const [A, B, C] of m.tris) {
      if (x < Math.min(A[0], B[0], C[0]) || x > Math.max(A[0], B[0], C[0]) || z < Math.min(A[2], B[2], C[2]) || z > Math.max(A[2], B[2], C[2])) continue;
      const d = (B[2] - C[2]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[2] - C[2]);
      if (Math.abs(d) < 1e-12) continue;
      const l1 = ((B[2] - C[2]) * (x - C[0]) + (C[0] - B[0]) * (z - C[2])) / d;
      const l2 = ((C[2] - A[2]) * (x - C[0]) + (A[0] - C[0]) * (z - C[2])) / d;
      const l3 = 1 - l1 - l2;
      if (l1 < -1e-9 || l2 < -1e-9 || l3 < -1e-9) continue;
      out.push(l1 * A[1] + l2 * B[1] + l3 * C[1]);
    }
    return out;
  };
  // a square inside a landmark's outline is that landmark's floor: the
  // calçada lies on the model's paving there (Praça da República)
  const outlines = Object.values(footprints).filter((f) => f.outline?.length > 2).map((f) => f.outline);
  const pipLL = (ring, la, lo) => {
    let c = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j];
      if (a[0] > la !== b[0] > la && lo < ((b[1] - a[1]) * (la - a[0])) / (b[0] - a[0]) + a[1]) c = !c;
    }
    return c;
  };
  const SIDEWALK_R = 470; // roads.js: the calçada is drawn within this radius
  const bad = [];
  let checked = 0;
  for (const a of doc.areas || []) {
    if (!Array.isArray(a.r) || a.r.length < 3) continue;
    const poly = a.r.map(([la, lo]) => proj.project(la, lo));
    const cx = poly.reduce((s, p) => s + p.x, 0) / poly.length;
    const cz = poly.reduce((s, p) => s + p.z, 0) / poly.length;
    if (cx * cx + cz * cz > SIDEWALK_R * SIDEWALK_R) continue;
    const cla = a.r.reduce((s, q) => s + q[0], 0) / a.r.length;
    const clo = a.r.reduce((s, q) => s + q[1], 0) / a.r.length;
    if (outlines.some((o) => pipLL(o, cla, clo))) continue;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of poly) {
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      z0 = Math.min(z0, p.z);
      z1 = Math.max(z1, p.z);
    }
    const near = models.filter((m) => m.box.max.x > x0 && m.box.min.x < x1 && m.box.max.z > z0 && m.box.min.z < z1);
    if (!near.length) continue;
    const ring = poly.map((p) => [p.x, p.z]);
    for (const m of near) {
      let n = 0;
      let stray = 0;
      let worst = 0;
      for (let x = x0 + 0.25; x < x1; x += 0.5) {
        for (let z = z0 + 0.25; z < z1; z += 0.5) {
          if (!inside(ring, x, z)) continue;
          if (m.own.length > 2 && inside(m.own, x, z)) continue;
          n++;
          const g = T.heightAt(x, z);
          for (const y of heightsAt(m, x, z)) {
            const over = (y - g) / S; // metres over the drawn ground
            if (over < -1 || over > 6) continue;
            if (over < PAVE + 0.04 || over > PAVE + 1) {
              stray++;
              if (Math.abs(over - PAVE) > Math.abs(worst - PAVE)) worst = over;
              break;
            }
          }
        }
      }
      checked++;
      // a paving is a sheet over much of the square; a fountain or a ruin
      // standing on the calçada is a few per cent (Fonte dos Castelos on the
      // Largo do Paço: 4 %; the old Pópulo slab: 99 %)
      if (n && stray > Math.max(2, n * 0.1)) bad.push(`${m.id} on ${a.id} ${a.name || a.k}: ${stray}/${n} samples off the calçada, e.g. ${worst.toFixed(2)} m over the ground (calçada ${PAVE} m)`);
    }
  }
  assert.ok(checked > 0, 'no landmark stands on a city square: the check saw nothing');
  assert.deepEqual(bad, []);

  // A builder that drapes on footprint.ground must declare its pad
  // (rule.pad parts or box): the default pad comes after the build, so
  // footprint.ground is then the raw DEM, not the level ground you see
  // (the Pópulo square and the Nogueira da Silva garden floated up to 5-6 m).
  const dir = new URL('../src/models/', import.meta.url);
  const users = [];
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.js'))) {
    const s = readFileSync(new URL(f, dir), 'utf8');
    if (!/footprint\.ground\b/.test(s)) continue;
    const m = s.match(/export default \{([^}]*)\}/);
    if (!m) continue;
    for (const part of m[1].split(',')) {
      const id = part.split(':')[0].trim().replace(/['"]/g, '');
      if (id) users.push(id);
    }
  }
  assert.ok(users.includes('populo') && users.includes('nogueira-silva'), `builders on footprint.ground: ${users.join(', ')}`);
  const undeclared = fits.filter((f) => users.includes(f.id) && !f.fallback && !f.padLevel).map((f) => f.id);
  assert.deepEqual(undeclared, [], 'drapes on footprint.ground without a declared pad');
});
