// Network quality: one estimator, one class (docs/specs/mobile-app-v1.md,
// "Network adaptation"). The class is about bandwidth and latency. The device
// class (perf-classes.js) is about GPU and CPU. The two never mix.
//
//   class    meaning
//   offline  navigator.onLine is false
//   slow     about 3G: under 1.5 Mbps, or RTT over 400 ms, or saveData
//   medium   in between (also the answer while nothing is known yet)
//   fast     5 Mbps or more and RTT 250 ms or less
//
// Sources, in order:
//   1. navigator.connection (Chromium): effectiveType, downlink, rtt, saveData,
//      and its change event.
//   2. Resource Timing of our own requests (iOS Safari has no connection API):
//      throughput from transferSize over the time the body took, for
//      responses over 50 KB; RTT from requestStart to responseStart on small
//      ones. Workers report their own entries through addSample().
//   When both exist the measured values may lower the class: the connection API
//   is coarse and says "4g" on a throttled line too. A solid measurement may
//   raise it to medium, no further: Chromium at times holds a downlink near
//   1.5 Mbps on a line that carries 25.
// Both feed an EWMA, so the estimate follows the load as it goes on.
// ?net=offline|slow|medium|fast forces a class (tests, screenshots, support).

export const BIG_BYTES = 50 * 1024;
export const MIN_BODY_MS = 100;
const STALL_FAILS = 3; // network failures in a row that count as offline
const MIN_RTT_SAMPLES = 3; // a measured RTT counts after this many small responses
export const SLOW_MBPS = 1.5;
export const SLOW_RTT_MS = 400;
export const FAST_MBPS = 5;
const MEDIUM_MBPS = FAST_MBPS * 0.9;
export const FAST_RTT_MS = 250; // Chrome calls under 270 ms "4g"; a 165 ms line measures about 200
const ALPHA = 0.3; // EWMA weight of the newest sample
const UP = 1.2; // hysteresis: to move up a class the numbers must clear the line by 20 percent
const SLOW_TYPES = new Set(['slow-2g', '2g', '3g']);
const ORDER = { offline: 0, slow: 1, medium: 2, fast: 3 };

// Pure: numbers in, class out. `prev` is the class held until now (hysteresis).
export function classify({ online = true, saveData = false, downMbps = null, rttMs = null, effectiveType = '' } = {}, prev = null) {
  if (!online) return 'offline';
  if (saveData) return 'slow';
  const typeSlow = SLOW_TYPES.has(effectiveType);
  const has = (v) => v != null && Number.isFinite(v);
  const up = (cls) => prev != null && ORDER[prev] != null && ORDER[prev] < ORDER[cls];
  // slow: any one signal is enough (to leave slow, every signal must clear it by 20 percent)
  const k = prev === 'slow' ? UP : 1;
  if (typeSlow) return 'slow';
  if (has(downMbps) && downMbps < SLOW_MBPS * k) return 'slow';
  if (has(rttMs) && rttMs > SLOW_RTT_MS / k) return 'slow';
  // fast needs a bandwidth figure, or an RTT so short that the line must be good
  const kf = up('fast') ? UP : 1;
  if (has(downMbps)) {
    if (downMbps >= FAST_MBPS * kf && (!has(rttMs) || rttMs <= FAST_RTT_MS / kf)) return 'fast';
    return 'medium';
  }
  if (has(rttMs)) return rttMs <= 120 / kf ? 'fast' : 'medium';
  return effectiveType === '4g' ? 'fast' : 'medium';
}

// Pure: Resource Timing entries -> { downMbps, rttMs } for this batch (null where unknown).
// Skips cache hits and 304s (transferSize 0 or tiny) and cross-origin entries
// without Timing-Allow-Origin (transferSize 0, responseStart 0).
// Throughput: bytes of the big responses over the union of their body times,
// so several downloads in parallel are counted once on the line, not once each.
export function sampleEntries(entries) {
  const spans = [];
  let bytes = 0;
  const rtts = [];
  for (const e of entries || []) {
    if (!e || !(e.transferSize > 0) || !(e.responseStart > 0) || !(e.responseEnd >= e.responseStart)) continue;
    if (e.transferSize >= BIG_BYTES) {
      const d = e.responseEnd - e.responseStart;
      // a body that arrived within 100 ms came in one burst (it queued behind other
      // transfers, then landed whole): its speed says nothing about the line
      if (d >= MIN_BODY_MS) {
        spans.push([e.responseStart, e.responseEnd]);
        bytes += e.transferSize;
      }
    } else if (e.requestStart >= 0 && e.responseStart > e.requestStart) {
      rtts.push(e.responseStart - e.requestStart);
    }
  }
  let ms = 0;
  spans.sort((a, b) => a[0] - b[0]);
  let cur = null;
  for (const s of spans) {
    if (cur && s[0] <= cur[1]) cur[1] = Math.max(cur[1], s[1]);
    else {
      if (cur) ms += cur[1] - cur[0];
      cur = [s[0], s[1]];
    }
  }
  if (cur) ms += cur[1] - cur[0];
  const downMbps = ms > 0 ? (bytes * 8) / (ms / 1000) / 1e6 : null;
  rtts.sort((a, b) => a - b);
  // the lower quartile: the line's latency, not the queue behind other transfers
  // or one slow server think-time
  const rttMs = rtts.length ? rtts[Math.floor((rtts.length - 1) / 4)] : null;
  return { downMbps, rttMs, rttN: rtts.length, bytes, n: spans.length + rtts.length };
}

const ewma = (old, v) => (v == null ? old : old == null ? v : old + ALPHA * (v - old));

// win: { navigator, performance, addEventListener, location }; injected for tests.
export function createNetQuality({ nav = globalThis.navigator, perf = globalThis.performance, win = globalThis, search = globalThis.location?.search || '' } = {}) {
  const conn = nav?.connection || null;
  const forced = new URLSearchParams(search).get('net');
  const forcedCls = forced in ORDER ? forced : null;
  const listeners = new Set();
  const st = {
    online: nav?.onLine !== false,
    saveData: false,
    effectiveType: '',
    connType: '',
    connDown: null, // Mbps from navigator.connection
    connRtt: null,
    mDown: null, // measured, smoothed
    mRtt: null,
    mRttN: 0,
    streak: 0, // network failures in a row
    mBytes: 0, // bytes behind the measured throughput
    samples: 0,
    cls: 'medium',
    known: false,
    source: 'none', // connection | timing | both | probe | forced | none
  };
  // the default buffer holds 250 entries and then drops the rest; a long session needs more
  try {
    perf?.setResourceTimingBufferSize?.(1500);
  } catch {
    // not supported: the estimate uses what the buffer holds
  }
  let seen = 0; // resource entries already read
  let probed = false;

  const isOtherLine = (before, now) => !!before && !!now && before !== now;
  const isDrop = (before, now) => before != null && now != null && now < before / 2;
  function forgetMeasured() {
    st.mDown = null;
    st.mBytes = 0;
  }

  function readConn() {
    if (!conn) return;
    st.saveData = !!conn.saveData;
    st.effectiveType = conn.effectiveType || '';
    const type = conn.type || '';
    // downlink 0 and rtt 0 mean "no estimate yet" in Chromium
    const down = conn.downlink > 0 ? conn.downlink : null;
    if (isOtherLine(st.connType, type) || isDrop(st.connDown, down)) forgetMeasured();
    st.connType = type;
    st.connDown = down;
    st.connRtt = conn.rtt > 0 ? conn.rtt : null;
  }

  function evaluate() {
    const prev = st.cls;
    const hasConn = !!conn && (st.connDown != null || st.connRtt != null || !!st.effectiveType);
    const hasTime = st.mDown != null || st.mRttN >= MIN_RTT_SAMPLES;
    st.known = hasConn || hasTime || forcedCls != null;
    st.source = forcedCls ? 'forced' : hasConn && hasTime ? 'both' : hasConn ? 'connection' : hasTime ? (st.source === 'probe' ? 'probe' : 'timing') : 'none';
    let cls;
    if (forcedCls) cls = forcedCls;
    else {
      let down = st.connDown;
      let rtt = st.connRtt;
      // measured numbers lower the connection's, or raise it to medium; with no connection API
      // they stand alone. A measurement needs about 200 KB behind it before it may do either.
      const solid = st.mBytes >= 200 * 1024;
      if (st.mDown != null && (solid || !hasConn)) down = down == null ? st.mDown : Math.min(st.mDown, Math.max(down, MEDIUM_MBPS));
      if (st.mRtt != null && st.mRttN >= MIN_RTT_SAMPLES) rtt = rtt == null ? st.mRtt : Math.max(rtt, st.mRtt);
      cls = classify({ online: st.online && st.streak < STALL_FAILS, saveData: st.saveData, downMbps: down, rttMs: rtt, effectiveType: st.effectiveType }, prev);
    }
    if (cls !== prev) {
      st.cls = cls;
      for (const fn of listeners) {
        try {
          fn(cls, prev, api.snapshot());
        } catch {
          // a listener must not break the estimator
        }
      }
    }
    return st.cls;
  }

  // entries since the last call (main thread). Cheap: one slice and a loop.
  function sampleOwn() {
    if (!perf?.getEntriesByType) return;
    const all = perf.getEntriesByType('resource');
    if (all.length < seen) seen = 0; // the buffer was cleared
    const fresh = all.slice(seen);
    seen = all.length;
    if (fresh.length) addEntries(fresh);
  }

  function addEntries(entries) {
    const s = sampleEntries(entries);
    if (s.n) {
      st.samples += s.n;
      if (s.downMbps != null) {
        st.mDown = ewma(st.mDown, s.downMbps);
        st.mBytes += s.bytes;
      }
      st.mRtt = ewma(st.mRtt, s.rttMs);
      st.mRttN += s.rttN;
    }
    evaluate();
    return s;
  }

  // a worker or another thread reports { bytes, ms, rttMs } for one response
  function addSample({ bytes = 0, ms = 0, rttMs = null } = {}) {
    let any = false;
    if (bytes >= BIG_BYTES && ms > 1) {
      st.mDown = ewma(st.mDown, (bytes * 8) / (ms / 1000) / 1e6);
      st.mBytes += bytes;
      any = true;
    } else if (rttMs != null && rttMs > 0) {
      any = true;
    }
    if (rttMs != null && rttMs > 0) {
      st.mRtt = ewma(st.mRtt, rttMs);
      st.mRttN += MIN_RTT_SAMPLES; // a single caller-made sample (the probe) stands alone
    }
    if (any) st.samples++;
    evaluate();
  }

  function setOnline(on) {
    st.online = !!on;
    if (on) st.streak = 0;
    evaluate();
  }

  // navigator.onLine says "online" on a dead Wi-Fi or behind a captive portal, and a
  // page that loads offline can start with it true. Three network failures in a row
  // (no success between) count as offline; the next success, or an online event, ends it.
  function reportFetch(ok) {
    if (ok) st.streak = 0;
    else st.streak++;
    evaluate();
  }

  const api = {
    get cls() {
      return st.cls;
    },
    get known() {
      return st.known;
    },
    get saveData() {
      return st.saveData;
    },
    get online() {
      return st.online && st.streak < STALL_FAILS;
    },
    // Wi-Fi-like and not saving data: background prefetch is allowed. Hook for
    // the later offline pack; nothing starts it by itself.
    get prefetchOk() {
      if (st.cls !== 'fast' || st.saveData) return false;
      return st.connType ? st.connType === 'wifi' || st.connType === 'ethernet' : true;
    },
    // Read the entries since the last call and re-evaluate. Cheap: call it on a timer.
    update() {
      readConn();
      sampleOwn();
      return evaluate();
    },
    addEntries,
    addSample,
    setOnline,
    reportFetch,
    on(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    // After boot: if nothing is known, one small request to a file we ship
    // measures the RTT. Never runs when an estimate exists.
    async probeIfUnknown(url, fetchFn = globalThis.fetch) {
      api.update();
      if (st.known || probed || !st.online || !url || !fetchFn) return false;
      probed = true;
      try {
        const u = url + (url.includes('?') ? '&' : '?') + 'nq=' + Date.now();
        const t0 = perf.now();
        const res = await fetchFn(u, { cache: 'no-store' });
        await res.arrayBuffer();
        const dt = perf.now() - t0;
        st.source = 'probe';
        // the whole request-response time of a tiny file is about one RTT
        addSample({ rttMs: dt });
        api.update();
        return true;
      } catch {
        return false;
      }
    },
    snapshot() {
      const r = (v, d = 2) => (v == null ? null : +v.toFixed(d));
      return {
        cls: st.cls,
        known: st.known,
        source: st.source,
        online: st.online,
        saveData: st.saveData,
        effectiveType: st.effectiveType,
        type: st.connType,
        connection: { downlinkMbps: r(st.connDown), rttMs: r(st.connRtt, 0) },
        measured: { downMbps: r(st.mDown), rttMs: r(st.mRtt, 0), mb: r(st.mBytes / 1e6), samples: st.samples },
        prefetchOk: api.prefetchOk,
        forced: forcedCls,
      };
    },
  };

  readConn();
  conn?.addEventListener?.('change', () => api.update());
  win?.addEventListener?.('online', () => setOnline(true));
  win?.addEventListener?.('offline', () => setOnline(false));
  evaluate();
  return api;
}

// the one instance of the page
let shared = null;
export function getNet() {
  return (shared ||= createNetQuality());
}
