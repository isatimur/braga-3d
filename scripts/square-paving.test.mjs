import test from 'node:test';
import assert from 'node:assert/strict';
import { CALCADA, besideSquares, calcadaPatternOf } from '../src/calcada-pattern.js';
import { withinReach } from '../src/polygon.js';

const L_SHAPE = [[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]].map(([x, z]) => ({ x, z }));

test('the square of the cathedral has its own paving, the other squares keep theirs', () => {
  assert.equal(calcadaPatternOf('Rossio da Sé', 'square'), CALCADA.slabs);
  assert.equal(calcadaPatternOf('Largo do Paço', 'square'), CALCADA.waves);
  for (const name of ['Praça da República', 'Avenida Central', 'Largo do Barão de São Martinho']) assert.equal(calcadaPatternOf(name, 'square'), CALCADA.plaza, name);
  assert.notEqual(calcadaPatternOf('Rua Avenida Central Norte', 'street'), CALCADA.plaza);
  assert.equal(calcadaPatternOf('Largo de Santa Cruz'), CALCADA.net);
  assert.equal(calcadaPatternOf('Rua do Souto'), CALCADA.street);
  assert.equal(calcadaPatternOf(undefined, 'square'), CALCADA.net);
  for (const name of ['Largo da Sé', 'Rossio da Serra', 'Rossio da Senhora da Hora', 'Rua Rossio da Sé Velha']) assert.notEqual(calcadaPatternOf(name, 'square'), CALCADA.slabs, name);
});

test('only a pavement beside the slab square takes its slabs', () => {
  const squares = [{ poly: L_SHAPE }];
  assert.equal(besideSquares(CALCADA.sidewalk, 11, 2, squares, 1.5), CALCADA.slabs);
  assert.equal(besideSquares(CALCADA.sidewalk, 40, 2, squares, 1.5), CALCADA.sidewalk);
  assert.equal(besideSquares(CALCADA.net, 11, 2, squares, 1.5), CALCADA.net);
  assert.equal(besideSquares(CALCADA.sidewalk, 11, 2, [], 1.5), CALCADA.sidewalk);
});

test('without a reach the paving ends at the outline of the square', () => {
  assert.ok(withinReach(L_SHAPE, 2, 8, 0));
  assert.ok(!withinReach(L_SHAPE, 8, 8, 0));
  assert.ok(!withinReach(L_SHAPE, -0.1, 5, 0));
});

test('with a reach the paving covers the strip around the outline, corners and the closing side included', () => {
  for (const [x, z] of [[-1, 5], [5, -1], [5, 5], [11, 2], [-1, -1]]) assert.ok(withinReach(L_SHAPE, x, z, 1.5), `${x}, ${z}`);
  for (const [x, z] of [[-2, 5], [7, 7], [11.2, -1.2], [12, 2]]) assert.ok(!withinReach(L_SHAPE, x, z, 1.5), `${x}, ${z}`);
});
