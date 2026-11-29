// School levels, default heights (scripts/school-heights.mjs) and the pitch
// helpers of src/schools.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { schoolLevel, schoolHeight, LEVEL_H } from './school-heights.mjs';
import { minRect, pitchColor } from '../src/schools.js';

test('schoolLevel reads the Portuguese school types from the name', () => {
  assert.equal(schoolLevel({ amenity: 'school', name: 'Escola Secundária Sá de Miranda' }), 'secondary');
  assert.equal(schoolLevel({ amenity: 'school', name: 'Escola Secondária de Alberto Sampaio' }), 'secondary');
  assert.equal(schoolLevel({ amenity: 'school', name: 'Escola Básica do 2º e 3º Ciclo André Soares' }), 'basic');
  assert.equal(schoolLevel({ amenity: 'school', name: 'Escola Básica do 1º Ciclo e Jardim de Infância do Fujacal' }), 'primary');
  assert.equal(schoolLevel({ amenity: 'school', name: 'Escola Básica de São Lázaro' }), 'primary');
  assert.equal(schoolLevel({ amenity: 'school', name: 'Jardim Escola João de Deus' }), 'kg');
  assert.equal(schoolLevel({ amenity: 'kindergarten', name: 'Creche de Braga' }), 'kg');
  assert.equal(schoolLevel({ amenity: 'school', name: 'Colégio Teresiano' }), 'basic');
  assert.equal(schoolLevel({ amenity: 'university', name: 'Universidade do Minho' }), 'higher');
  assert.equal(schoolLevel({ amenity: 'school' }), 'basic');
});

test('schoolHeight: halls, sheds, houses and the level default', () => {
  assert.equal(schoolHeight({ building: 'school' }, 'secondary', 1200), LEVEL_H.secondary);
  assert.equal(schoolHeight({ building: 'yes' }, 'primary', 400), LEVEL_H.primary);
  assert.equal(schoolHeight({ building: 'sports_hall' }, 'basic', 900), 9);
  assert.equal(schoolHeight({ building: 'yes', name: 'Pavilhão Gimnodesportivo' }, 'basic', 900), 9);
  assert.equal(schoolHeight({ building: 'shed' }, 'basic', 80), 3.5);
  assert.equal(schoolHeight({ building: 'yes' }, 'basic', 20), 3.5);
  assert.equal(schoolHeight({ building: 'house' }, 'basic', 120), null);
});

test('minRect finds the long axis of a turned rectangle', () => {
  const a = Math.PI / 6;
  const pts = [[-20, -10], [20, -10], [20, 10], [-20, 10]].map(([x, z]) => [x * Math.cos(a) - z * Math.sin(a) + 5, x * Math.sin(a) + z * Math.cos(a) - 3]);
  const R = minRect(pts);
  assert.ok(Math.abs(R.hl - 20) < 1e-6 && Math.abs(R.hw - 10) < 1e-6);
  assert.ok(Math.abs(R.cx - 5) < 1e-6 && Math.abs(R.cz + 3) < 1e-6);
  assert.ok(Math.abs(Math.abs(R.ux * Math.cos(a) + R.uz * Math.sin(a)) - 1) < 1e-6);
  assert.ok(Math.abs(R.fill - 1) < 1e-9);
});

test('pitchColor follows the surface, then the sport', () => {
  const turf = pitchColor({ id: 'w1', k: 'pitch', sport: 'soccer' });
  assert.equal(pitchColor({ id: 'w2', k: 'pitch', surf: 'artificial_turf' }), turf);
  assert.equal(pitchColor({ id: 'w3', k: 'pitch', surf: 'tartan', sport: 'soccer' }), pitchColor({ id: 'w4', k: 'track' }));
  assert.notEqual(pitchColor({ id: 'w5', k: 'pitch', sport: 'basketball', surf: 'asphalt' }), turf);
});
