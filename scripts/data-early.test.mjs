// Stage 4: the boot builds the ground before roads.json arrives, on the city
// file's origin (src/main.js, earlyData). The origin must be the roads' own,
// or the early ground sits in another frame (the boot then reloads with
// ?early=0, but a build must not ship that).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const rel = (f) => new URL(`../${f}`, import.meta.url);

test('cities/braga.json origin equals data/roads.json origin', { skip: existsSync(rel('data/roads.json')) ? false : 'no braga data in this checkout' }, () => {
  const city = JSON.parse(readFileSync(rel('cities/braga.json'), 'utf8'));
  const roads = JSON.parse(readFileSync(rel('data/roads.json'), 'utf8'));
  assert.equal(city.origin.lat, roads.origin.lat);
  assert.equal(city.origin.lon, roads.origin.lon);
});
