// src/net-quality.js: class thresholds and the estimator (docs/specs/mobile-app-v1.md, Network adaptation).
import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, sampleEntries, createNetQuality } from '../src/net-quality.js';

const entry = (bytes, startMs, bodyMs, rtt = 100) => ({ transferSize: bytes, requestStart: startMs, responseStart: startMs + rtt, responseEnd: startMs + rtt + bodyMs });
const fakeWin = () => {
  const h = {};
  return { addEventListener: (n, f) => (h[n] = f), fire: (n) => h[n]?.() };
};
const mkPerf = (list) => ({ getEntriesByType: () => list, now: () => 0 });

test('thresholds', () => {
  assert.equal(classify({ downMbps: 1.4, rttMs: 100 }), 'slow');
  assert.equal(classify({ downMbps: 10, rttMs: 450 }), 'slow');
  assert.equal(classify({ effectiveType: '3g' }), 'slow');
  assert.equal(classify({ downMbps: 3, rttMs: 150 }), 'medium');
  assert.equal(classify({ downMbps: 5, rttMs: 200 }), 'fast');
  assert.equal(classify({ downMbps: 9, rttMs: 165 }), 'fast');
  assert.equal(classify({ downMbps: 7, rttMs: 205 }), 'fast');
  assert.equal(classify({ downMbps: 50, rttMs: 300 }), 'medium');
  assert.equal(classify({}), 'medium', 'unknown is medium');
  assert.equal(classify({ downMbps: 50, rttMs: 20, saveData: true }), 'slow');
  assert.equal(classify({ downMbps: 50, rttMs: 20, saveData: true, online: false }), 'offline');
  assert.equal(classify({ online: false }), 'offline');
});

test('hysteresis: leaving slow needs 20 percent more', () => {
  assert.equal(classify({ downMbps: 1.6, rttMs: 100 }, 'slow'), 'slow');
  assert.equal(classify({ downMbps: 1.9, rttMs: 100 }, 'slow'), 'medium');
  assert.equal(classify({ downMbps: 5.5, rttMs: 100 }, 'medium'), 'medium');
  assert.equal(classify({ downMbps: 6.5, rttMs: 100 }, 'medium'), 'fast');
});

test('sampleEntries: throughput, RTT, cache hits and cross-origin entries', () => {
  // 1 MB over 1 s body time = 8 Mbps
  const s = sampleEntries([entry(1_000_000, 0, 1000), entry(2000, 0, 5, 80), entry(3000, 0, 5, 120), entry(4000, 0, 5, 300)]);
  assert.ok(Math.abs(s.downMbps - 8) < 0.01);
  assert.equal(s.rttMs, 80, 'lower quartile of the small responses');
  assert.equal(s.rttN, 3);
  // cache hit (0 bytes), 304 (small, no RTT meaning kept but harmless), cross-origin without TAO
  const none = sampleEntries([{ transferSize: 0, responseStart: 5, responseEnd: 9 }, { transferSize: 900_000, requestStart: 0, responseStart: 0, responseEnd: 0 }, null]);
  assert.equal(none.downMbps, null);
  assert.equal(none.rttMs, null);
  assert.equal(none.n, 0);
});

test('a body that landed in one burst says nothing about the line', () => {
  const s = sampleEntries([entry(80_000, 0, 5), entry(60_000, 0, 20)]);
  assert.equal(s.downMbps, null);
});

test('fewer than three small responses do not set an RTT class', () => {
  const net = createNetQuality({ nav: { onLine: true }, perf: mkPerf([entry(2000, 0, 5, 900), entry(2000, 0, 5, 900)]), win: fakeWin(), search: '' });
  net.update();
  assert.equal(net.known, false);
  assert.equal(net.cls, 'medium');
});

test('parallel downloads count once on the line', () => {
  // two 500 KB bodies overlap for the same second: the line carried 1 MB in 1 s
  const s = sampleEntries([entry(500_000, 0, 1000), entry(500_000, 0, 1000)]);
  assert.ok(Math.abs(s.downMbps - 8) < 0.01);
});

test('no connection API: the class comes from our own entries', () => {
  const list = [entry(300_000, 0, 4000, 700)]; // 0.6 Mbps
  const net = createNetQuality({ nav: { onLine: true }, perf: mkPerf(list), win: fakeWin(), search: '' });
  assert.equal(net.known, false);
  assert.equal(net.cls, 'medium');
  net.update();
  assert.equal(net.known, true);
  assert.equal(net.cls, 'slow');
  assert.equal(net.snapshot().source, 'timing');
  // the line gets better: EWMA follows, and hysteresis lets go of slow
  for (let i = 0; i < 12; i++) net.addEntries([entry(1_000_000, 0, 400, 60)]);
  assert.equal(net.cls, 'fast');
});

test('connection API present: used, measurements only lower it', () => {
  const conn = { effectiveType: '4g', downlink: 10, rtt: 50, saveData: false, addEventListener() {} };
  const net = createNetQuality({ nav: { onLine: true, connection: conn }, perf: mkPerf([]), win: fakeWin(), search: '' });
  assert.equal(net.cls, 'fast');
  assert.equal(net.snapshot().source, 'connection');
  // a throttled line behind a "4g" claim: 400 KB at 0.8 Mbps
  net.addEntries([entry(400_000, 0, 4000, 200)]);
  assert.equal(net.cls, 'slow');
  assert.equal(net.snapshot().source, 'both');
});

test('a solid measurement lifts a downlink that is too low to medium, not to fast', () => {
  const conn = { effectiveType: '4g', downlink: 1.45, rtt: 50, saveData: false, addEventListener() {} };
  const open = () => createNetQuality({ nav: { onLine: true, connection: conn }, perf: mkPerf([]), win: fakeWin(), search: '' });
  const good = open();
  assert.equal(good.cls, 'slow');
  good.addEntries([entry(120_000, 0, 120, 40)]);
  assert.equal(good.cls, 'slow');
  good.addEntries([entry(460_000, 0, 150, 40)]);
  assert.equal(good.cls, 'medium');
  const poor = open();
  poor.addEntries([entry(460_000, 0, 3000, 40)]);
  assert.equal(poor.cls, 'slow');
});

test('a good measurement does not outlive the line it was made on', () => {
  const change = (next) => {
    let cb;
    const conn = { effectiveType: '4g', downlink: 10, rtt: 50, type: 'wifi', saveData: false, addEventListener: (n, f) => (cb = f) };
    const net = createNetQuality({ nav: { onLine: true, connection: conn }, perf: mkPerf([]), win: fakeWin(), search: '' });
    net.addEntries([entry(460_000, 0, 150, 40)]);
    Object.assign(conn, next);
    cb();
    return net;
  };
  assert.equal(change({ downlink: 0.6 }).cls, 'slow');
  assert.equal(change({ type: 'cellular' }).snapshot().measured.downMbps, null);
  const kept = change({ downlink: 8 });
  assert.equal(kept.cls, 'fast');
  assert.ok(kept.snapshot().measured.downMbps > 20);
});

test('connection change event and saveData', () => {
  let cb;
  const conn = { effectiveType: '4g', downlink: 10, rtt: 50, saveData: false, addEventListener: (n, f) => (cb = f) };
  const net = createNetQuality({ nav: { onLine: true, connection: conn }, perf: mkPerf([]), win: fakeWin(), search: '' });
  const seen = [];
  net.on((c) => seen.push(c));
  conn.saveData = true;
  cb();
  assert.equal(net.cls, 'slow');
  assert.equal(net.prefetchOk, false);
  conn.saveData = false;
  conn.effectiveType = '3g';
  cb();
  assert.equal(net.cls, 'slow');
  conn.effectiveType = '4g';
  conn.downlink = 10;
  cb();
  assert.equal(net.cls, 'fast');
  assert.deepEqual(seen, ['slow', 'fast']);
});

test('offline and back online events', () => {
  const win = fakeWin();
  const net = createNetQuality({ nav: { onLine: true, connection: { effectiveType: '4g', downlink: 10, rtt: 50, addEventListener() {} } }, perf: mkPerf([]), win, search: '' });
  const seen = [];
  net.on((c, p) => seen.push(`${p}>${c}`));
  win.fire('offline');
  assert.equal(net.cls, 'offline');
  win.fire('online');
  assert.equal(net.cls, 'fast');
  assert.deepEqual(seen, ['fast>offline', 'offline>fast']);
  const off = createNetQuality({ nav: { onLine: false }, perf: mkPerf([]), win: fakeWin(), search: '' });
  assert.equal(off.cls, 'offline');
});

test('?net= forces a class', () => {
  const net = createNetQuality({ nav: { onLine: true }, perf: mkPerf([]), win: fakeWin(), search: '?net=slow' });
  assert.equal(net.cls, 'slow');
  assert.equal(net.known, true);
});

test('probe: only when unknown, one small request', async () => {
  let calls = 0;
  const fetchFn = async () => ((calls++), { arrayBuffer: async () => new ArrayBuffer(10) });
  let t = 0;
  const perf = { getEntriesByType: () => [], now: () => (t += 500) }; // 500 ms per read: RTT 500
  const net = createNetQuality({ nav: { onLine: true }, perf, win: fakeWin(), search: '' });
  assert.equal(await net.probeIfUnknown('/manifest.webmanifest', fetchFn), true);
  assert.equal(calls, 1);
  assert.equal(net.cls, 'slow');
  assert.equal(await net.probeIfUnknown('/manifest.webmanifest', fetchFn), false);
  assert.equal(calls, 1);
  const known = createNetQuality({ nav: { onLine: true, connection: { effectiveType: '4g', downlink: 10, rtt: 50, addEventListener() {} } }, perf: mkPerf([]), win: fakeWin(), search: '' });
  assert.equal(await known.probeIfUnknown('/x', fetchFn), false);
  assert.equal(calls, 1);
});
