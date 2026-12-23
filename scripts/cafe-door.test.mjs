import test from 'node:test';
import assert from 'node:assert/strict';
import { createCafeDoor, DOOR_REACH_M } from '../src/cafe-door.js';
import { cafeHref, cameThroughTheDoor, doorAddress, streetHash } from '../src/maria-luisa/link.js';

const METRE = 0.25;

function street({ spot = { x: 0, z: 2 }, lands = true } = {}) {
  const log = [];
  const shown = new Map();
  const walk = {
    active: true, riding: false, seated: false, position: { x: 0, z: 2 },
    dismount() { log.push('get off'); walk.riding = false; },
    standUp() { log.push('stand up'); walk.seated = false; },
    freeNear: () => spot,
    teleport(x, z) { log.push(['go', x, z]); return lands; },
    turn(yaw) { log.push(['turn', yaw]); },
  };
  const hud = { action: { set: (a) => shown.set(a.id, a), clear: (id) => { log.push('clear'); shown.delete(id); } } };
  const door = createCafeDoor({ at: { x: 0, z: 0 }, name: 'Maria Luísa', language: 'ru', walk, hud, metre: METRE, open: () => log.push('open') });
  return { door, walk, log, shown };
}

test('the button shows within reach of the door and opens the café', () => {
  const { door, walk, log, shown } = street();
  walk.position = { x: 0, z: (DOOR_REACH_M - 0.1) * METRE };
  door.update();
  assert.equal(shown.get('cafe-door').label, 'Войти');
  shown.get('cafe-door').onPress();
  assert.deepEqual(log, ['open']);
  walk.position = { x: 0, z: (DOOR_REACH_M + 0.1) * METRE };
  door.update();
  door.update();
  assert.equal(shown.size, 0);
  assert.deepEqual(log, ['open', 'clear']);
});

test('no button off the walk, on a ride or on a bench', () => {
  for (const state of [{ active: false }, { riding: true }, { seated: true }]) {
    const { door, walk, shown } = street();
    door.update();
    assert.equal(shown.size, 1);
    Object.assign(walk, state);
    door.update();
    assert.equal(shown.size, 0, JSON.stringify(state));
  }
});

test('a visit gets off the ride and faces the door', () => {
  const { door, walk, log } = street();
  walk.riding = true;
  assert.equal(door.visit(), true);
  assert.deepEqual(log, ['get off', ['go', 0, 2], ['turn', 0]]);
});

test('with no free place at the door the visitor stays on the ride', () => {
  const { door, walk, log } = street({ spot: null });
  walk.riding = true;
  assert.equal(door.visit(), false);
  assert.deepEqual(log, []);
  assert.equal(street({ lands: false }).door.visit(), false);
});

test('the café sends the visitor back to where they came from', () => {
  assert.equal(cafeHref('ru', false, true), '/maria-luisa/?lang=ru&from=walk');
  assert.equal(cafeHref('ru', true, true), '/maria-luisa/index.html?lang=ru&from=walk');
  assert.equal(streetHash('?lang=ru&from=walk'), 'walk=maria-luisa');
  assert.equal(streetHash('?lang=ru'), 'place=maria-luisa');
  assert.equal(streetHash('?from=elsewhere'), 'place=maria-luisa');
});

test('the address of the door keeps the page, the room and the light, but not the meeting in the park', () => {
  assert.equal(doorAddress({ pathname: '/play', search: '?room=abc&meet=parque' }, 'walk&time=night'), '/play?room=abc#walk=maria-luisa&time=night');
  assert.equal(doorAddress({ pathname: '/', search: '' }, 'walk'), '/#walk=maria-luisa');
});

test('the way out goes back in history only when the visitor came through the door', () => {
  const place = { search: '?lang=ru&from=walk', origin: 'https://braga-3d.com' };
  assert.equal(cameThroughTheDoor(place, 'https://braga-3d.com/play', 2), true);
  assert.equal(cameThroughTheDoor(place, 'https://braga-3d.com/play', 1), false);
  assert.equal(cameThroughTheDoor(place, 'https://braga-3d.com.example/', 2), false);
  assert.equal(cameThroughTheDoor(place, '', 2), false);
  assert.equal(cameThroughTheDoor({ ...place, search: '?lang=ru' }, 'https://braga-3d.com/', 2), false);
});
