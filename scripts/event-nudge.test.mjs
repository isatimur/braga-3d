import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nudgeEvent, nudgeKey, shouldNudge, markNudged } from '../src/event-nudge-core.js';

const natal = { id: 'braga-e-natal', year: 2026, start: '2026-12-01', end: '2027-01-10', place: { landmark: 'avenida-central' }, visit: { at: '2026-12-01T18:30', season: 'winter', time: 'night' } };
const noVisit = { id: 'feira', year: 2026, start: '2026-12-15', end: '2026-12-31', place: { landmark: 'se-braga' }, visit: null };
const memory = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};

test('a running festival with a visit is picked, outside its dates none', () => {
  assert.equal(nudgeEvent([natal], 20261221), natal);
  assert.equal(nudgeEvent([natal], 20270110), natal);
  assert.equal(nudgeEvent([natal], 20270111), null);
  assert.equal(nudgeEvent([natal], 20261130), null);
});

test('a running entry without a visit is skipped', () => {
  assert.equal(nudgeEvent([noVisit], 20261220), null);
  assert.equal(nudgeEvent([noVisit, natal], 20261220), natal);
  assert.equal(nudgeEvent(null, 20261220), null);
});

test('the key holds the city, the festival and its year', () => {
  assert.equal(nudgeKey('braga', natal), 'braga-nudge-braga-e-natal-2026');
});

test('the card shows once, and never on deep links, kiosks, /play or automated runs', () => {
  const storage = memory();
  const key = nudgeKey('braga', natal);
  assert.equal(shouldNudge({ storage, key }), true);
  assert.equal(shouldNudge({ storage, key, hash: '#walk' }), false);
  assert.equal(shouldNudge({ storage, key, kiosk: true }), false);
  assert.equal(shouldNudge({ storage, key, play: true }), false);
  assert.equal(shouldNudge({ storage, key, automated: true }), false);
  assert.equal(markNudged(storage, key, 1), true);
  assert.equal(shouldNudge({ storage, key }), false);
});

test('blocked storage never shows the card and reports the failed save', () => {
  const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
  assert.equal(shouldNudge({ storage: blocked, key: 'k' }), false);
  assert.equal(shouldNudge({ storage: null, key: 'k' }), false);
  assert.equal(markNudged(blocked, 'k'), false);
});
