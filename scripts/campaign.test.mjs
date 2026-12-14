// src/campaign.js and its use in src/events.js and src/analytics.js: utm_* tags on product events.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAMPAIGN_KEYS, campaignQuery, cleanTag, initCampaign, readCampaign, stripCampaign } from '../src/campaign.js';

test('cleanTag, table-driven', () => {
  const cases = [
    ['qr', 'qr'],
    ['Print', 'Print'], // uppercase kept
    ['  qr  ', 'qr'], // surrounding whitespace trimmed
    ['a-b_c.d', 'a-b_c.d'],
    ['a'.repeat(40), 'a'.repeat(40)],
    ['a'.repeat(41), null],
    ['café', null], // unicode dropped
    ['a b', null], // inner space
    ['a\nb', null], // inner newline
    ['a+b', null], // plus
    ['a%20b', null],
    ['maria@example.com', null],
    ['https://x.y', null],
    ['', null],
    ['   ', null],
    [null, null],
    [undefined, null],
  ];
  for (const [input, want] of cases) assert.equal(cleanTag(input), want, JSON.stringify(input));
});

test('readCampaign, table-driven', () => {
  const cases = [
    ['?utm_source=qr&utm_medium=print&utm_campaign=btl-2027&foo=1', { utm_source: 'qr', utm_medium: 'print', utm_campaign: 'btl-2027' }],
    ['utm_source=qr', { utm_source: 'qr' }], // no "?" prefix
    ['?utm_source=a&utm_source=b', { utm_source: 'a' }], // first duplicate wins
    ['?utm_source=Qr', { utm_source: 'Qr' }],
    ['?utm_source=%20qr%20', { utm_source: 'qr' }],
    ['?utm_source=a%20b', {}],
    ['?utm_source=a+b', {}], // "+" decodes to a space
    ['?utm_source=a%0Ab', {}],
    ['?utm_source=caf%C3%A9&utm_medium=print', { utm_medium: 'print' }],
    ['?utm_campaign=' + 'a'.repeat(40), { utm_campaign: 'a'.repeat(40) }],
    ['?utm_campaign=' + 'a'.repeat(41), {}],
    ['?utm_term=x&utm_content=y', {}],
    ['?utm_source=maria@example.com&utm_medium=a%20b&utm_campaign=https://x.y', {}],
    ['', {}],
  ];
  for (const [search, want] of cases) assert.deepEqual(readCampaign(search), want, search);
});

test('campaignQuery writes valid tags in key order', () => {
  assert.equal(campaignQuery({ utm_campaign: 'x', utm_source: 'qr', utm_medium: 'print', other: 'y' }), 'utm_source=qr&utm_medium=print&utm_campaign=x');
  assert.equal(campaignQuery({ utm_source: 'a b' }), '');
  assert.equal(campaignQuery(), '');
});

test('stripCampaign removes the three utm keys and keeps the rest', () => {
  const cases = [
    ['https://braga-3d.com/p/se-braga/?utm_source=qr&utm_medium=print&utm_campaign=c', 'https://braga-3d.com/p/se-braga/'],
    ['https://braga-3d.com/?utm_source=qr&lang=pt&utm_campaign=c#place=se-braga&t=1', 'https://braga-3d.com/?lang=pt#place=se-braga&t=1'],
    ['https://braga-3d.com/?utm_term=keep&utm_source=qr', 'https://braga-3d.com/?utm_term=keep'],
    ['https://braga-3d.com/?intro=0#route=x', 'https://braga-3d.com/?intro=0#route=x'],
    ['/p/se-braga/?utm_source=qr&a=1#h', '/p/se-braga/?a=1#h'],
    ['/play?utm_source=qr', '/play'],
    ['/?utm_source=a&utm_source=b', '/'], // duplicates all go
  ];
  for (const [input, want] of cases) assert.equal(stripCampaign(input), want, input);
});

function fakeWindow(url) {
  const u = new URL(url);
  const calls = [];
  return {
    calls,
    location: { search: u.search, pathname: u.pathname, hash: u.hash },
    history: { state: { s: 1 }, replaceState: (...a) => calls.push(a) },
  };
}

test('initCampaign hands the tags over and cleans the address bar', () => {
  const win = fakeWindow('https://braga-3d.com/p/se-braga/?utm_source=qr&utm_medium=print&utm_campaign=braga-qr-sheet&x=1#a=b');
  let got;
  const tags = initCampaign(win, (t) => { got = t; });
  assert.deepEqual(got, { utm_source: 'qr', utm_medium: 'print', utm_campaign: 'braga-qr-sheet' });
  assert.deepEqual(tags, got);
  assert.deepEqual(win.calls, [[{ s: 1 }, '', '/p/se-braga/?x=1#a=b']]);
});

test('initCampaign leaves a URL without a campaign alone, and still calls the setter', () => {
  const win = fakeWindow('https://braga-3d.com/?intro=0#place=se-braga');
  let got = 'unset';
  initCampaign(win, (t) => { got = t; });
  assert.deepEqual(got, {});
  assert.deepEqual(win.calls, []);
});

test('initCampaign still strips a tag that fails validation', () => {
  const win = fakeWindow('https://braga-3d.com/?utm_source=a%20b');
  let got;
  initCampaign(win, (t) => { got = t; });
  assert.deepEqual(got, {});
  assert.deepEqual(win.calls, [[{ s: 1 }, '', '/']]);
});

test('emit adds the campaign keys after setCampaign, and the seven keys without it', async () => {
  globalThis.window = new EventTarget();
  const { emit, setCampaign, EVENT } = await import('../src/events.js');
  const got = [];
  window.addEventListener(EVENT, (e) => got.push(e.detail));
  emit('city_opened');
  setCampaign(readCampaign('?utm_source=qr&utm_medium=print&utm_campaign=btl&utm_term=drop'));
  emit('landmark_selected', { city: 'braga', stop: 'se-braga', lang: 'pt' });
  setCampaign({});
  emit('city_opened');
  assert.equal(Object.keys(got[0]).length, 7);
  assert.deepEqual(got[1], { name: 'landmark_selected', city: 'braga', route: null, stop: 'se-braga', attempt: null, type: null, lang: 'pt', utm_source: 'qr', utm_medium: 'print', utm_campaign: 'btl' });
  assert.equal(Object.keys(got[2]).length, 7);
  delete globalThis.window;
});

test('setCampaign keeps only the three validated utm keys and cannot override name', async () => {
  globalThis.window = new EventTarget();
  const { emit, setCampaign, EVENT } = await import('../src/events.js');
  const got = [];
  window.addEventListener(EVENT, (e) => got.push(e.detail));
  setCampaign({ name: 'x', city: 'evil', lang: 'xx', utm_source: 'qr', utm_medium: 'a b', utm_term: 'no' });
  emit('city_opened', { city: 'braga' });
  assert.equal(got[0].name, 'city_opened');
  assert.equal(got[0].city, 'braga');
  assert.equal(got[0].lang, null);
  assert.equal(got[0].utm_source, 'qr');
  assert.ok(!('utm_medium' in got[0]), 'an invalid tag is dropped');
  assert.ok(!('utm_term' in got[0]));
  setCampaign({});
  delete globalThis.window;
});

test('events.js repeats the campaign.js tag rule: both accept and reject the same values', async () => {
  globalThis.window = new EventTarget();
  const { setCampaign } = await import('../src/events.js');
  for (const v of ['qr', 'Print', ' x ', 'a'.repeat(40), 'a'.repeat(41), 'café', 'a b', 'a\nb', 'a+b', '', 'x@y.z']) {
    const got = setCampaign({ utm_source: v }).utm_source ?? null;
    assert.equal(got, cleanTag(v), JSON.stringify(v));
  }
  assert.deepEqual(CAMPAIGN_KEYS, ['utm_source', 'utm_medium', 'utm_campaign']);
  for (const k of CAMPAIGN_KEYS) assert.equal(setCampaign({ [k]: 'v' })[k], 'v');
  setCampaign({});
  delete globalThis.window;
});

test('eventData forwards all three utm keys and drops nulls', async () => {
  const { eventData } = await import('../src/analytics.js');
  assert.deepEqual(
    eventData({ name: 'x', city: 'braga', stop: null, route: null, utm_source: 'qr', utm_medium: 'print', utm_campaign: 'c' }),
    { city: 'braga', utm_source: 'qr', utm_medium: 'print', utm_campaign: 'c' },
  );
  assert.deepEqual(eventData({ name: 'x', utm_source: null, utm_medium: undefined }), {});
});
