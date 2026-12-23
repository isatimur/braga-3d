import test from 'node:test';
import assert from 'node:assert/strict';
import { createStickSteps, nextBox } from '../src/pad-panel.js';

const box = (left, top, width = 100, height = 40) => ({ left, top, width, height });
const GRID = [box(0, 0), box(110, 0), box(0, 50), box(110, 50), box(0, 100, 210)];

test('the pad moves to the neighbour in the pressed direction', () => {
  assert.equal(nextBox(GRID, 0, 'right'), 1);
  assert.equal(nextBox(GRID, 0, 'down'), 2);
  assert.equal(nextBox(GRID, 3, 'left'), 2);
  assert.equal(nextBox(GRID, 3, 'up'), 1);
  assert.equal(nextBox(GRID, 3, 'down'), 4);
});

test('the pad stays at the edge of a panel', () => {
  assert.equal(nextBox(GRID, 0, 'left'), -1);
  assert.equal(nextBox(GRID, 1, 'up'), -1);
  assert.equal(nextBox(GRID, 4, 'down'), -1);
});

test('down reaches a control that is not in the same column', () => {
  assert.equal(nextBox([box(200, 0), box(0, 80)], 0, 'down'), 1);
});

test('a held stick steps once, waits, then repeats', () => {
  const step = createStickSteps(), down = { x: 0, y: 1 };
  assert.equal(step(down, 0.016), 'down');
  assert.equal(step(down, 0.1), null);
  assert.equal(step(down, 0.3), 'down');
  assert.equal(step(down, 0.05), null);
  assert.equal(step(down, 0.1), 'down');
  assert.equal(step({ x: 0, y: 0 }, 0.016), null);
  assert.equal(step(down, 0.016), 'down');
});

test('a light push of the stick steps nowhere', () => {
  assert.equal(createStickSteps()({ x: 0.3, y: 0.2 }, 0.016), null);
});
