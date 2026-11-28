// Social v1 keys and forwarding (worker/src/keys.js, worker/src/forward.js),
// docs/specs/social-v1.md 2b, 2c, 4d and 12b.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { netHash, netPrefix, mintInvite, checkInvite, codeExp, CODE_RE, ALPHABET } from '../worker/src/keys.js';
import { forwardRequest } from '../worker/src/forward.js';

const SECRET = 'test-secret';
const NOW = Date.UTC(2026, 10, 28, 18, 4, 30);
const MIN = 60_000;

test('netPrefix: the /24 of IPv4, the /48 of IPv6, ::ffff: read as IPv4', () => {
  assert.equal(netPrefix('85.240.12.77'), '85.240.12.0/24');
  assert.equal(netPrefix('::ffff:85.240.12.77'), '85.240.12.0/24');
  assert.equal(netPrefix('2001:db8:abcd:12::1'), '2001:db8:abcd::/48');
  assert.equal(netPrefix('2001:db8::1'), '2001:db8:0::/48');
  assert.equal(netPrefix('::1'), '0:0:0::/48');
});

test('netHash: 16 hex, the same within a /24 and a day, different across days and networks', async () => {
  const a = await netHash(SECRET, '85.240.12.77', NOW);
  assert.match(a, /^[0-9a-f]{16}$/);
  assert.equal(await netHash(SECRET, '85.240.12.3', NOW + 3600_000), a);
  assert.notEqual(await netHash(SECRET, '85.240.13.77', NOW), a);
  assert.notEqual(await netHash(SECRET, '85.240.12.77', NOW + 86_400_000), a, 'the day salt changes');
  assert.notEqual(await netHash('other', '85.240.12.77', NOW), a);});

test('invite: mintInvite and checkInvite round-trip; the code shape', async () => {
  const { code, exp } = await mintInvite(SECRET, NOW);
  assert.match(code, CODE_RE);
  assert.equal(code.length, 21);
  assert.ok([...code].every((c) => ALPHABET.includes(c)));
  assert.deepEqual(await checkInvite(SECRET, code, NOW), { ok: true, exp });
  assert.deepEqual(await checkInvite('other', code, NOW), { ok: false });
});

test('invite: the exp minute rounds up, its 5 base-31 digits read back with codeExp; ttlMin 1 gives exp 1 to 2 minutes away', async () => {
  const { code, exp } = await mintInvite(SECRET, NOW);
  assert.equal(exp, (Math.ceil(NOW / MIN) + 1440) * MIN);
  assert.equal(codeExp(code), exp);
  const short = await mintInvite(SECRET, NOW, 1);
  assert.ok(short.exp - NOW > MIN && short.exp - NOW <= 2 * MIN, `${short.exp - NOW} ms`);
  const whole = Date.UTC(2026, 10, 28, 18, 4);
  const exact = await mintInvite(SECRET, whole, 1);
  assert.equal(exact.exp, whole + MIN, 'a whole minute stays');
  assert.equal(codeExp(exact.code), exact.exp);
});

test('invite: a changed character fails; an ended code fails; a malformed code fails', async () => {
  const { code, exp } = await mintInvite(SECRET, NOW, 1);
  for (const i of [0, 9, 20]) {
    const c = code[i] === 'a' ? 'b' : 'a';
    assert.deepEqual(await checkInvite(SECRET, code.slice(0, i) + c + code.slice(i + 1), NOW), { ok: false }, `char ${i}`);
  }
  assert.deepEqual(await checkInvite(SECRET, code, exp), { ok: false }, 'at exp');
  assert.deepEqual(await checkInvite(SECRET, code, exp - 1), { ok: true, exp });
  for (const bad of ['', 'short', code + 'a', code.toUpperCase(), code.slice(0, 20) + '1', null]) assert.deepEqual(await checkInvite(SECRET, bad, NOW), { ok: false });
});

test('forwardRequest drops client headers, keeps Upgrade, sets x-social-room everywhere and x-social-net on /ws', () => {
  const incoming = new Request('https://p3d-social.example.workers.dev/ws/braga', {
    headers: {
      Upgrade: 'websocket',
      Cookie: 'a=b',
      'CF-Connecting-IP': '85.240.12.77',
      'x-social-net': 'abc',
      'x-social-room': '{"city":"braga","kind":"invite","code":null,"exp":9e15}',
      Origin: 'https://braga-3d.com',
    },
  });
  const room = { city: 'braga', kind: 'open', code: null, exp: null };
  const ws = forwardRequest(incoming, { net: '0123456789abcdef', room, path: '/ws' });
  assert.equal(ws.url, 'https://room/ws');
  assert.equal(ws.method, 'GET');
  assert.equal(ws.headers.get('upgrade'), 'websocket');
  assert.equal(ws.headers.get('x-social-net'), '0123456789abcdef');
  assert.deepEqual(JSON.parse(ws.headers.get('x-social-room')), room);
  for (const h of ['cookie', 'cf-connecting-ip', 'origin']) assert.equal(ws.headers.get(h), null, h);
  assert.deepEqual([...ws.headers.keys()].sort(), ['upgrade', 'x-social-net', 'x-social-room']);

  const stats = forwardRequest(incoming, { net: 'x', room, path: '/stats' });
  assert.equal(stats.url, 'https://room/stats');
  assert.equal(stats.headers.get('x-social-net'), null);
  assert.deepEqual(JSON.parse(stats.headers.get('x-social-room')), room);

  const reboot = forwardRequest(new Request('https://w/test/reboot', { method: 'POST' }), { net: 'x', room: { city: 'braga', kind: 'invite', code: 'c', exp: 5 }, path: '/test/reboot' });
  assert.equal(reboot.method, 'POST');
  assert.equal(reboot.headers.get('upgrade'), null);
  assert.deepEqual(JSON.parse(reboot.headers.get('x-social-room')), { city: 'braga', kind: 'invite', code: 'c', exp: 5 });
});
