import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldShowGuide, markGuideSeen, flagKey, moveStep, STEPS } from '../src/first-run-core.js';
import { placeBehind, walkAddress, walkPlace, walkRequest, yawToward } from '../src/walk-aim.js';
import { nightLift, NIGHT_LIFT_MAX } from '../src/walk-night.js';
import { messages } from '../src/locales/ui.js';

const store = (seed = {}) => {
  const m = new Map(Object.entries(seed));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
};

test('guide shows on a plain first visit', () => {
  assert.equal(shouldShowGuide({ storage: store(), cityId: 'braga' }), true);
});

test('guide never shows again after it is marked seen', () => {
  const s = store();
  assert.equal(markGuideSeen(s, 'braga', 5), true);
  assert.equal(s.m.get(flagKey('braga')), '5');
  assert.equal(shouldShowGuide({ storage: s, cityId: 'braga' }), false);
  assert.equal(shouldShowGuide({ storage: s, cityId: 'porto' }), true); // per city
});

test('guide skips deep links, kiosks, play pages, scripted browsers and blocked storage', () => {
  const base = { storage: store(), cityId: 'braga' };
  assert.equal(shouldShowGuide({ ...base, hash: '#place=x' }), false);
  assert.equal(shouldShowGuide({ ...base, kiosk: true }), false);
  assert.equal(shouldShowGuide({ ...base, play: true }), false);
  assert.equal(shouldShowGuide({ ...base, automated: true }), false);
  assert.equal(shouldShowGuide({ storage: null, cityId: 'braga' }), false);
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.equal(shouldShowGuide({ storage: broken, cityId: 'braga' }), false);
  assert.equal(markGuideSeen(broken, 'braga'), false);
});

test('steps move and clamp', () => {
  assert.equal(STEPS.length, 3);
  assert.equal(moveStep(0, -1), 0);
  assert.equal(moveStep(0, 1), 1);
  assert.equal(moveStep(2, 1), 2);
});

test('every guide string has pt and en', () => {
  const keys = ['Добро пожаловать в Брагу', 'Шаг {n} из {total}', 'Дальше', 'Назад', 'Пропустить', 'Начать'];
  for (const s of STEPS) keys.push(s.title, s.body.desktop, s.body.phone);
  for (const k of keys) {
    assert.ok(messages[k]?.[0] && messages[k]?.[1], `missing translation: ${k}`);
  }
});

test('yawToward: north is 0, east is +90 degrees, near points use the fallback', () => {
  assert.equal(yawToward(0, 0, 0, -10, 9), 0);
  assert.ok(Math.abs(yawToward(0, 0, 10, 0, 9) - Math.PI / 2) < 1e-9);
  assert.equal(yawToward(0, 0, 0.1, 0.1, 9, 1), 9);
});

test('walkRequest projects a place and rejects one without coordinates', () => {
  const project = (lat, lon) => ({ x: lon * 2, z: -lat });
  assert.deepEqual(walkRequest({ lat: 41.55, lon: -8.42 }, project), { at: { x: -16.84, z: -41.55 }, faceTarget: true });
  assert.equal(walkRequest({ lat: 'x', lon: 1 }, project), null);
  assert.equal(walkRequest(null, project), null);
});

test('an invite address carries the place, and only a place inside the city counts', () => {
  const box = { s: 41.52, w: -8.49, n: 41.575, e: -8.36 };
  const address = walkAddress({ lat: 41.550701, lon: -8.422703 }, -Math.PI / 2);
  assert.equal(address, 'walk=41.55070,-8.42270,270');
  assert.equal(walkAddress({ lat: 41.550701, lon: -8.422703 }, 8 * Math.PI - 1e-4), 'walk=41.55070,-8.42270,0');
  assert.deepEqual(walkPlace(new URLSearchParams(address).get('walk'), box), { lat: 41.5507, lon: -8.4227, heading: 1.5 * Math.PI });
  for (const wrong of ['', null, 'maria-luisa', '41.5507', '10.0,10.0,0', '41.5507,-8.4227', '41.5507,-8.4227,3,4', 'NaN,NaN,NaN']) assert.equal(walkPlace(wrong, box), null, String(wrong));
  assert.equal(walkPlace('41.55070,-8.42270,0', undefined), null);
});

test('placeBehind steps back from where the walker looks', () => {
  assert.deepEqual(placeBehind({ x: 5, z: 5, yaw: 0 }, 2), { x: 5, z: 7 });
  const east = placeBehind({ x: 5, z: 5, yaw: Math.PI / 2 }, 2);
  assert.ok(Math.abs(east.x - 3) < 1e-9 && Math.abs(east.z - 5) < 1e-9);
});

test('nightLift is 0 by day, max at night, monotonic and safe on bad input', () => {
  assert.equal(nightLift(0), 0);
  assert.equal(nightLift(1), NIGHT_LIFT_MAX);
  assert.ok(nightLift(0.3) < nightLift(0.6));
  assert.equal(nightLift(NaN), 0);
  assert.equal(nightLift(7), NIGHT_LIFT_MAX);
});
