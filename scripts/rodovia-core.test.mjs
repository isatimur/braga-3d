import test from 'node:test';
import assert from 'node:assert/strict';
import { ORIGIN, OUTLINE, floorAt, inOutline, createZone, clearCity, clearStreetscape } from '../src/rodovia-core.js';
import { SPECIES, growTree, leafPlaces } from '../src/rodovia-trees.js';

const segmentGap = (p, [a, b]) => {
  const d = b.map((v, i) => v - a[i]), r = p.map((v, i) => v - a[i]);
  const k = Math.min(1, Math.max(0, r.reduce((s, v, i) => s + v * d[i], 0) / d.reduce((s, v) => s + v * v, 0)));
  return Math.hypot(...r.map((v, i) => v - d[i] * k));
};

test('no leaf floats: every leaf card hangs on a twig, and no crown touches the ground', () => {
  for (const kind of SPECIES) {
    for (const seed of [11, 222, 3333]) {
      const tree = growTree(kind, seed);
      const wood = [...tree.twigs, ...tree.strands];
      const places = leafPlaces(tree, seed);
      assert.ok(places.length > 60, `${kind} has ${places.length} leaf cards`);
      for (const { centre } of places) assert.ok(wood.some((s) => segmentGap(centre, s) < 0.9), `${kind} ${centre}`);
      if (kind !== 'bush') assert.ok(places.every(({ centre }) => centre[1] > 0.4), kind);
    }
  }
});

const S = 1 / 4;
const KX = Math.cos((41.5503 * Math.PI) / 180) * 111320;
const KZ = 110574;
const project = (lat, lon) => ({ x: (lon + 8.42) * KX * S, z: -(lat - 41.5503) * KZ * S });
const geo = (mx, mz) => [ORIGIN.lat - mz / KZ, ORIGIN.lon + mx / KX];
const zone = createZone(project, S);

test('the outline holds every game spot and leaves the streets out', () => {
  for (const [name, x, z] of [['tower', -218.6, 196.4], ['skate', -251, 250], ['pond', 60, 50], ['pavilion', -6, 9], ['big pitch', -100, 60], ['canopy', 154, -45], ['west canopy', -197, 247]]) {
    assert.ok(inOutline(x, z), name);
  }
  for (const [name, x, z] of [['avenue', -20, -70], ['south houses', 0, 180], ['west houses', -205, 150], ['city centre', -1400, 380]]) {
    assert.ok(!inOutline(x, z), name);
  }
});

test('park and world positions turn into each other', () => {
  const w = zone.toWorld(-218.6, 196.4);
  const p = zone.toPark(w.x, w.z);
  assert.ok(Math.hypot(p.x + 218.6, p.z - 196.4) < 1e-6);
  assert.ok(zone.contains(w.x, w.z));
  assert.equal(zone.distanceM(w.x, w.z), 0);
  const far = zone.toWorld(-163, -200);
  assert.ok(zone.distanceM(far.x, far.z) > 100);
});

test('the pad levels the ground just under the park floor', () => {
  const { pad } = zone;
  for (const [mx, mz] of OUTLINE) {
    const w = zone.toWorld(mx, mz);
    const dx = w.x - pad.cx, dz = w.z - pad.cz;
    const u = dx * pad.ux + dz * pad.uz, v = -dx * pad.uz + dz * pad.ux;
    assert.ok(Math.abs(u) <= pad.hu + 1e-6 && Math.abs(v) <= pad.hv + 1e-6, `corner ${mx},${mz} is on the pad`);
    assert.ok(Math.abs(pad.yAt(u, v, w.x, w.z) / S - (floorAt(mx, mz) - 0.1)) < 1e-6);
  }
});

test('the floor falls less than one metre in a hundred', () => {
  assert.ok(Math.hypot(floorAt(1, 0) - floorAt(0, 0), floorAt(0, 1) - floorAt(0, 0)) < 0.01);
});

function city() {
  const square = (x, z, r = 5) => [geo(x - r, z - r), geo(x + r, z - r), geo(x + r, z + r), geo(x - r, z + r)];
  return {
    roads: {
      origin: { lat: 41.5503, lon: -8.42 },
      features: [
        { kind: 'foot', id: 'inside path', pts: [geo(-60, 90), geo(-20, 60)] },
        { kind: 'minor', id: 'round square', pts: [geo(-215, 238), geo(-208, 244)] },
        { kind: 'foot', id: 'outside path', pts: [geo(0, 180), geo(20, 190)] },
        { kind: 'minor', id: 'west bridge', pts: [geo(-160, 45), geo(-107, 178), geo(-90, 200)] },
        { kind: 'water', id: 'river', pts: [geo(300, -67), geo(222, -63), geo(155, -3), geo(1, 72), geo(-104, 171), geo(-229, 303), geo(-294, 377), geo(-357, 479)] },
      ],
    },
    nature: {
      areas: [
        { k: 'water', id: 'pond', r: [square(80, 45, 12)] },
        { k: 'grass', id: 'lawn', r: [square(-60, 95)] },
        { k: 'park', id: 'other park', r: [square(-500, -300)] },
      ],
      lines: [{ k: 'river', id: 'rio', w: 12, p: [geo(300, -67), geo(222, -63), geo(155, -3), geo(1, 72), geo(-229, 303), geo(-294, 377), geo(-357, 479)] }],
    },
    streetscape: {
      areas: [{ id: 'plaza', k: 'pedestrian', r: square(-212, 240) }, { id: 'far plaza', k: 'square', r: square(-900, 200) }],
      squares: [],
      trees: [geo(-60, 90), geo(0, 180)],
      rows: [[geo(-60, 100), geo(-50, 100)], [geo(0, 180), geo(9, 180)]],
      lamps: [geo(-60, 90), geo(0, 180)],
      benches: [geo(-60, 90)],
      bollards: [],
    },
    buildings: { gaps: [1], buildings: [{ p: square(-6, 9), h: 5 }, { p: square(0, 180), h: 9 }] },
    walls: { origin: { lat: 41.5503, lon: -8.42 }, kinds: ['wall'], walls: [] },
    structures: { origin: { lat: 41.5503, lon: -8.42 }, kinds: ['mast'], items: [] },
  };
}

test('the city clears the park and keeps its streets', () => {
  const before = city();
  const frozen = JSON.stringify(before);
  const after = clearCity(before, zone, project);
  assert.equal(JSON.stringify(before), frozen);
  const ids = after.roads.features.filter((f) => f.kind !== 'water').map((f) => f.id);
  assert.deepEqual(ids, ['outside path', 'west bridge']);
  assert.equal(after.roads.features.find((f) => f.id === 'west bridge').pts.length, 3);
  assert.deepEqual(after.nature.areas.map((a) => a.id), ['other park']);
  const street = clearStreetscape(before.streetscape, zone, project);
  assert.equal(JSON.stringify(before), frozen);
  assert.deepEqual(street.areas.map((a) => a.id), ['far plaza']);
  assert.equal(street.trees.length, 1);
  assert.equal(street.rows.length, 1);
  assert.equal(street.lamps.length, 1);
  assert.equal(street.benches.length, 0);
  assert.equal(after.buildings, before.buildings);
  assert.equal(zone.outline.length, OUTLINE.length);
});

test('the river stops at both ends of the park', () => {
  const after = clearCity(city(), zone, project);
  const pieces = after.nature.lines.map((l) => l.p);
  assert.equal(pieces.length, 2);
  const inside = pieces.flat().filter(([lat, lon]) => {
    const w = project(lat, lon);
    return zone.contains(w.x, w.z);
  });
  assert.equal(inside.length, 0);
  assert.equal(after.roads.features.filter((f) => f.kind === 'water').length, 2);
});

test('missing layers stay missing', () => {
  const after = clearCity({ roads: { features: [] }, buildings: null }, zone, project);
  assert.equal(after.nature, undefined);
  assert.deepEqual(after.roads.features, []);
});
