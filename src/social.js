// Walk together, phase 2 "Presence" (docs/specs/social-v1.md 7a, 9, 11d,
// 11e): other visitors in walk mode, live, through the room server
// (worker/src/room-core.js behind the p3d-social Worker, or
// scripts/social-dev-server.mjs locally).
//
// Gate: only with ?social=1 and a server URL (11d). Without it installSocial()
// returns null: no socket, no DOM, no draw call. With it, nothing happens
// until the first walk start: then the social root joins the page after the
// walk HUD, the figure pool joins the scene, and the socket opens.
//
// This file: the connection and its lifecycle (11d), the presence store and
// its interpolation (9b), the pose sender (9a), the column with the People
// button and the count line, and the minimal People panel (the names, the
// count line, "Try again", the privacy line). Chat, row actions and invite
// flows are phase 3, the mic phase 4.
import { t } from './i18n.js';
import { createAvatars } from './social-avatars.js';
import './social.css';

const V = 1;
const STORE = 'braga-social-v1';
const CODE_RE = /^[a-hj-km-np-z2-9]{21}$/;
const BACKOFF = [1, 2, 4, 8, 16, 30]; // s, then stop (about 1 minute)
const WELCOME_MS = 5000;
const LINGER_MS = 30000;
const HIDDEN_MS = 30000;
const HIDDEN_CLOSE_MS = 5 * 60000;
const SEND_MS = 250; // 4 Hz
const KEEPALIVE_MS = 60000;
const DELAY_MS = 350; // render time behind the server clock (9b)
const EXTRA_MS = 250; // extrapolate at most this, then hold
const SNAP_M = 10;
const TOAST_MS = 4500;

const LINE = {
  off: 'Совместная прогулка сейчас недоступна.',
  full: 'Сейчас здесь слишком много людей. Вы гуляете один.',
  ended: 'Приглашение больше не действует.',
  removed: 'Вас убрали из комнаты.',
};
const DIRS = { n: 'север', ne: 'северо-восток', e: 'восток', se: 'юго-восток', s: 'юг', sw: 'юго-запад', w: 'запад', nw: 'северо-запад' };
const PRIVACY = 'Совместная прогулка показывает вашего героя, случайное имя и то, что вы говорите людям рядом. Мы не храним чат и голос. Если на вас пожалуются, автор карты получит ваши последние строки чата. Чтобы останавливать нарушения, мы храним закодированный адрес вашей сети, пока вы на связи, и не больше часа после. Связать его с адресом можем только мы, с нашим ключом.';

const LOCAL = new Set(['localhost', '127.0.0.1']);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const r2 = (n) => Math.round(n * 100) / 100;
const shortArc = (a, b, k) => {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * k;
};

// the server URL (11d): null when the gate is closed
export function socialUrl(search, host, city) {
  const q = new URLSearchParams(search);
  if (q.get('social') !== '1') return null;
  const prod = city?.social?.url || null;
  if (!LOCAL.has(host)) return prod;
  const o = q.get('socialUrl');
  if (o === 'prod') return prod;
  if (o && /^ws:\/\/(localhost|127\.0\.0\.1):\d{2,5}$/.test(o)) return o;
  return 'ws://localhost:8787';
}

function readStore() {
  try {
    const s = JSON.parse(sessionStorage.getItem(STORE) || '{}');
    return { resume: s.resume && typeof s.resume === 'object' ? s.resume : {}, ack16: s.ack16 === true, muted: Array.isArray(s.muted) ? s.muted : [], blocked: Array.isArray(s.blocked) ? s.blocked : [] };
  } catch {
    return { resume: {}, ack16: false, muted: [], blocked: [] };
  }
}

// city: CITY (cities/<id>.json); scene, camera: three.js; getWalk(): the walk
// mode or null; language: 'ru' | 'pt' | 'en'; lite: the perf class.
export function installSocial({ city, scene, camera, getWalk, language, lite }) {
  const base = socialUrl(location.search, location.hostname, city);
  if (!base) return null;
  const q = new URLSearchParams(location.search);
  const noStats = q.get('stats') === '0';
  let room = CODE_RE.test(q.get('room') || '') ? q.get('room') : null;
  const store = readStore();
  const save = () => {
    try {
      sessionStorage.setItem(STORE, JSON.stringify(store));
    } catch {
      /* storage may be blocked */
    }
  };

  const state = {
    conn: 'idle',
    code: null,
    url: null,
    room,
    id: null,
    name: null,
    caps: { text: false, voice: false },
    view: lite ? 16 : 24,
    inviteUrl: null,
    n: 0,
    near: null,
    mic: 'off',
    track: null,
    notices: [],
  };

  let ws = null;
  let mine = null; // the socket I am closing (its close starts no retry)
  let welcomed = false;
  let mpu = city?.social?.mpu || 4;
  let tries = 0; // attempts in this backoff series
  let retryT = 0;
  let welcomeT = 0;
  let lingerT = 0;
  let hiddenT = 0;
  let hiddenCloseT = 0;
  let stopped = false; // a series ended: only "Try again" connects
  let canRetry = false; // the panel offers "Try again"
  let dead = false; // 4004 in the open room, 4008, another v: none this session
  let once4001 = false;
  let once4029 = false;
  let autoNext = false; // connect at the next walk start or visible tab (4012, my own close)
  let line = null; // the panel's status line (a key of LINE)
  let toastT = 0;
  let wasActive = false;
  let isHidden = document.visibilityState === 'hidden';

  // presence store: id -> { name, voice, ring: [{ at, x, z, yaw, ride }], ... }
  const peers = new Map();
  const offsets = [];
  let offset = null; // server ms - performance.now(), the smallest of the last 20

  // pose sender
  let last = null; // { x, z, yaw, ride, at }
  let lastMoveAt = 0;

  // ---- DOM, made at the first walk start (7a)
  let root = null;
  let col = null;
  let peopleBtn = null;
  let badge = null;
  let countEl = null;
  let toast = null;
  let panel = null;
  let listEl = null;
  let panelCount = null;
  let panelLine = null;
  let retryBtn = null;
  let avatars = null;
  let panelOpen = false;
  let focusId = null;

  function build() {
    if (root) return;
    avatars = createAvatars({ scene, camera, lite, mpu, onTag: (id) => openPanel(id) });
    state.view = Math.min(lite ? 16 : 24, avatars.cap);
    root = document.createElement('div');
    root.className = 'social-root';
    root.innerHTML = `
      <div class="social-col" role="group" aria-label="${esc(t('Гулять вместе'))}" hidden>
        <button type="button" class="social-btn social-people" aria-expanded="false" aria-controls="social-people-panel" title="${esc(t('Люди рядом'))}" aria-label="${esc(t('Люди рядом'))}">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3.2 19c.6-3.4 2.9-5.4 5.8-5.4s5.2 2 5.8 5.4"/><circle cx="16.6" cy="9.2" r="2.5"/><path d="M15.4 13.7c2.6-.2 4.6 1.5 5.3 4.6"/></svg>
          <span class="social-badge" hidden></span>
        </button>
      </div>
      <p class="social-count" hidden></p>
      <p class="social-toast" role="status" hidden></p>
      <section class="social-panel" id="social-people-panel" role="dialog" aria-modal="false" aria-labelledby="social-people-title" hidden>
        <header class="social-panel-head">
          <h2 id="social-people-title">${esc(t('Люди рядом'))}</h2>
          <button type="button" class="social-close">${esc(t('Закрыть'))}</button>
        </header>
        <div class="social-panel-body">
          <p class="social-panel-count"></p>
          <ul class="social-list"></ul>
          <p class="social-line" hidden></p>
          <button type="button" class="social-retry" hidden>${esc(t('Попробовать снова'))}</button>
          <p class="social-privacy">${esc(t(PRIVACY))}</p>
        </div>
      </section>`;
    document.body.appendChild(root);
    document.body.classList.add('is-social');
    const $ = (s) => root.querySelector(s);
    col = $('.social-col');
    peopleBtn = $('.social-people');
    badge = $('.social-badge');
    countEl = $('.social-count');
    toast = $('.social-toast');
    panel = $('.social-panel');
    listEl = $('.social-list');
    panelCount = $('.social-panel-count');
    panelLine = $('.social-line');
    retryBtn = $('.social-retry');
    peopleBtn.addEventListener('click', () => (panelOpen ? closePanel() : openPanel()));
    $('.social-close').addEventListener('click', () => closePanel());
    retryBtn.addEventListener('click', () => tryAgain());
    const vv = window.visualViewport;
    const setVvh = () => document.documentElement.style.setProperty('--vvh', `${Math.round(vv ? vv.height : window.innerHeight)}px`);
    setVvh();
    (vv || window).addEventListener('resize', setVvh);
  }

  const phone = () => matchMedia('(pointer: coarse), (max-width: 600px)').matches;

  function openPanel(id = null) {
    if (!root) return;
    focusId = id;
    panelOpen = true;
    panel.hidden = false;
    peopleBtn.setAttribute('aria-expanded', 'true');
    document.body.classList.toggle('is-social-sheet', phone());
    renderHud();
    if (id) listEl.querySelector(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' });
  }
  function closePanel() {
    if (!root || !panelOpen) return;
    panelOpen = false;
    focusId = null;
    panel.hidden = true;
    peopleBtn.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('is-social-sheet');
    renderHud();
  }

  function countText() {
    let s = t('Сейчас гуляют: {n}').replace('{n}', String(state.n));
    if (state.near && DIRS[state.near.dir]) {
      s += ` · ${t('ближайший — в {m} м, {dir}').replace('{m}', String(state.near.m)).replace('{dir}', t(DIRS[state.near.dir]))}`;
    }
    return s;
  }

  function showToast(key) {
    if (!root) build();
    toast.textContent = t(LINE[key]);
    toast.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(() => {
      toast.hidden = true;
    }, TOAST_MS);
  }

  // the column, the badge and the count line follow the state (7a)
  function renderHud() {
    if (!root) return;
    const active = !!getWalk()?.active;
    const open = state.conn === 'open';
    const failed = !open && !!line && (stopped || dead);
    const show = active && (open || failed);
    col.hidden = !show;
    if (!show && panelOpen) closePanel();
    root.classList.toggle('is-failed', failed);
    const others = peers.size;
    badge.hidden = !open || others === 0;
    badge.textContent = String(others);
    countEl.hidden = !show || !open || panelOpen;
    if (open) countEl.textContent = countText();
    if (panelOpen) renderPanel();
  }

  function renderPanel() {
    if (!panel || panel.hidden) return;
    const open = state.conn === 'open';
    panelCount.hidden = !open;
    if (open) panelCount.textContent = countText();
    const me = getWalk()?.position;
    const rows = [];
    for (const [id, p] of peers) {
      const d = me && p.cx != null ? Math.round(Math.hypot(p.cx - me.x, p.cz - me.z) * mpu) : null;
      rows.push({ id, name: p.name, d });
    }
    rows.sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9));
    const html = rows.map((r) => `<li class="social-row${r.id === focusId ? ' is-focus' : ''}" data-id="${esc(r.id)}"><span class="social-row-name">${esc(r.name)}</span>${r.d != null ? `<span class="social-row-d">${r.d} m</span>` : ''}</li>`).join('');
    if (listEl.dataset.html !== html) {
      listEl.innerHTML = html;
      listEl.dataset.html = html;
    }
    listEl.hidden = !open || rows.length === 0;
    panelLine.hidden = !line || open;
    if (line) panelLine.textContent = t(LINE[line]);
    retryBtn.hidden = open || !canRetry;
  }

  // ---- connection
  const roomKey = () => room || 'open';
  const urlFor = () => `${base}/ws/${encodeURIComponent(city.id)}${room ? `/${room}` : ''}`;

  function clearTimers() {
    clearTimeout(retryT);
    clearTimeout(welcomeT);
    retryT = welcomeT = 0;
  }

  function connect() {
    clearTimers();
    if (dead) return;
    stopped = false;
    canRetry = false;
    autoNext = false;
    welcomed = false;
    state.conn = 'connecting';
    state.url = urlFor();
    state.room = room;
    let sock;
    try {
      sock = new WebSocket(state.url);
    } catch {
      failed(null);
      return;
    }
    ws = sock;
    sock.onopen = () => {
      if (ws !== sock) return;
      const hello = { v: V, t: 'hello', city: city.id, room, lang: language, resume: store.resume[roomKey()] || null, view: state.view, blocks: store.blocked.slice(0, 20), ack16: store.ack16 };
      if (noStats) hello.stats = false;
      sock.send(JSON.stringify(hello));
    };
    sock.onmessage = (ev) => {
      if (ws !== sock || typeof ev.data !== 'string') return;
      let m;
      try {
        m = JSON.parse(ev.data);
      } catch {
        return;
      }
      onMessage(m);
    };
    sock.onclose = (ev) => {
      if (mine === sock) {
        mine = null;
        return;
      }
      if (ws !== sock) return;
      ws = null;
      onClosed(ev.code);
    };
    // a refused upgrade gives error, then close 1006 (11d): the close decides
    sock.onerror = () => {};
    // open but no welcome within 5 s: the same failure as a refusal
    welcomeT = setTimeout(() => {
      if (ws !== sock || welcomed) return;
      closeMine(1000);
      failed(null);
    }, WELCOME_MS);
  }

  // I close the socket: no retry follows
  function closeMine(code = 1000) {
    const sock = ws;
    ws = null;
    clearTimeout(welcomeT);
    if (!sock) return;
    mine = sock;
    try {
      sock.close(code);
    } catch {
      /* already closed */
    }
  }

  function teardown() {
    // phase 4: voice teardown (3g) joins here
    peers.clear();
    offsets.length = 0;
    offset = null;
    last = null;
    avatars?.clear();
  }

  function retryIn(s) {
    clearTimeout(retryT);
    retryT = setTimeout(() => {
      retryT = 0;
      if (!getWalk()?.active || isHidden) {
        autoNext = true;
        return;
      }
      connect();
    }, s * 1000);
  }

  function backoff() {
    if (tries >= BACKOFF.length) {
      stopped = true;
      canRetry = true;
      if (!line) line = 'off';
      renderHud();
      return;
    }
    retryIn(BACKOFF[tries]);
    tries += 1;
  }

  // a failure before welcome: refused, unreachable, or no welcome in 5 s
  function failed(code) {
    teardown();
    state.conn = 'closed';
    state.code = code;
    if (tries === 0) showToast('off');
    line = 'off';
    backoff();
    renderHud();
  }

  function switchTo(next, key) {
    teardown();
    showToast(key);
    line = key;
    room = next;
    const url = new URL(location.href);
    url.searchParams.delete('room');
    history.replaceState(history.state, '', url);
    state.conn = 'switching';
    tries = 0;
    connect();
  }

  function onClosed(code) {
    clearTimeout(welcomeT);
    const had = welcomed;
    welcomed = false;
    state.code = code;
    if (code === 4011 && room) return switchTo(null, 'ended');
    if (code === 4004 && room) return switchTo(null, 'removed');
    teardown();
    state.conn = 'closed';
    if (code === 4003) {
      line = 'full';
      stopped = true;
      canRetry = true;
      showToast('full');
    } else if (code === 4004 || code === 4008) {
      line = 'off';
      dead = true;
      showToast('off');
    } else if (code === 4001) {
      if (!once4001) {
        once4001 = true;
        retryIn(2);
      } else {
        line = 'off';
        stopped = true;
        canRetry = true;
      }
    } else if (code === 4012) {
      autoNext = true;
    } else if (code === 4029) {
      line = 'off';
      showToast('off');
      if (!once4029) {
        once4029 = true;
        retryIn(60);
      } else {
        stopped = true;
        canRetry = true;
      }
    } else if (!had) {
      // refused before open, or closed before welcome
      if (tries === 0) showToast('off');
      line = 'off';
      backoff();
    } else {
      // network, deploy, restart, or any other code: backoff, silent
      tries = 0;
      backoff();
    }
    renderHud();
  }

  function tryAgain() {
    if (dead) return;
    tries = 0;
    once4001 = once4029 = false;
    line = null;
    closeMine(1000);
    connect();
    renderHud();
  }

  function send(msg) {
    if (ws && ws.readyState === 1 && welcomed) ws.send(JSON.stringify(msg));
  }

  // ---- messages
  function snap(p, at, x, z, yaw, ride) {
    const ring = p.ring;
    ring.push({ at, x, z, yaw, ride });
    if (ring.length > 4) ring.shift();
  }

  function onMessage(m) {
    switch (m.t) {
      case 'welcome': {
        if (m.v !== V) {
          closeMine(1000);
          teardown();
          state.conn = 'closed';
          line = 'off';
          dead = true;
          showToast('off');
          renderHud();
          return;
        }
        clearTimeout(welcomeT);
        welcomed = true;
        tries = 0;
        once4001 = false;
        stopped = false;
        canRetry = false;
        line = null;
        state.id = m.id;
        state.name = m.name;
        state.caps = { text: !!m.caps?.text, voice: !!m.caps?.voice };
        if (Number.isFinite(m.mpu) && m.mpu > 0) mpu = m.mpu;
        state.n = m.count?.n ?? 0;
        state.near = m.count?.near ?? null;
        store.resume[roomKey()] = m.resume;
        save();
        peers.clear();
        if (getWalk()?.active && !isHidden) {
          state.conn = 'open';
          sendPose(true);
        } else {
          state.conn = 'lingering';
          startLinger();
        }
        renderHud();
        return;
      }
      case 'join': {
        if (typeof m.id !== 'string') return;
        const p = peers.get(m.id) || { name: '', voice: false, ring: [], cx: null, cz: null, cyaw: 0, ride: 0, y: null, yx: null, yz: null, speed: 0 };
        p.name = String(m.name || '');
        p.voice = !!m.voice;
        p.ring = [];
        // no server time comes with join: it holds until the next ps
        snap(p, offset != null ? performance.now() + offset - DELAY_MS : -Infinity, +m.x, +m.z, +m.yaw, m.ride ? 1 : 0);
        p.cx = +m.x;
        p.cz = +m.z;
        p.cyaw = +m.yaw;
        peers.set(m.id, p);
        renderHud();
        return;
      }
      case 'leave':
        if (peers.delete(m.id)) renderHud();
        return;
      case 'mic': {
        const p = peers.get(m.id);
        if (p) p.voice = !!m.on;
        return;
      }
      case 'ps': {
        if (!Array.isArray(m.list) || !Number.isFinite(m.at)) return;
        offsets.push(m.at - performance.now());
        if (offsets.length > 20) offsets.shift();
        offset = Math.min(...offsets);
        const seen = m.full ? new Set() : null;
        for (const e of m.list) {
          if (!Array.isArray(e)) continue;
          const [id, x, z, yaw, ride] = e;
          seen?.add(id);
          const p = peers.get(id);
          if (!p) continue;
          // a join snapshot waits for the first server time
          if (p.ring.length === 1 && p.ring[0].at === -Infinity) p.ring[0].at = m.at - SEND_MS;
          snap(p, m.at, +x, +z, +yaw, ride ? 1 : 0);
        }
        if (seen) {
          for (const id of [...peers.keys()]) if (!seen.has(id)) peers.delete(id);
          renderHud();
        }
        return;
      }
      case 'count':
        state.n = m.n ?? state.n;
        state.near = m.near ?? null;
        renderHud();
        return;
      case 'notice':
        state.notices.push(String(m.code));
        if (state.notices.length > 10) state.notices.shift();
        return;
      default:
        // said, ice, pair, unpair, sig, invite: phases 3 and 4
        return;
    }
  }

  // ---- pose sender (9a)
  function sendPose(force) {
    const w = getWalk();
    if (!w?.active || state.conn !== 'open') return;
    const p = w.position;
    const ride = w.riding ? 1 : 0;
    const now = performance.now();
    const cur = { x: r2(p.x), z: r2(p.z), yaw: r2(p.yaw), ride };
    if (!force && last) {
      const moved = Math.hypot(cur.x - last.x, cur.z - last.z) * mpu > 0.05 || Math.abs(shortArc(0, cur.yaw - last.yaw, 1)) > 0.05 || ride !== last.ride;
      const differs = cur.x !== last.x || cur.z !== last.z || cur.yaw !== last.yaw;
      if (moved) lastMoveAt = now;
      const due = now - last.at >= SEND_MS;
      // moving: 4 Hz; stopped: one final pose; still: one every 60 s
      if (!((moved && due) || (differs && due && now - lastMoveAt >= SEND_MS) || now - last.at >= KEEPALIVE_MS)) return;
    }
    send({ t: 'p', ...cur });
    last = { ...cur, at: now };
  }

  // ---- interpolation (9b)
  function sample(p, rt) {
    const ring = p.ring;
    const n = ring.length;
    if (!n) return;
    let a = ring[0], b = null;
    if (rt <= a.at || n === 1) {
      set(p, a, 0);
      return;
    }
    for (let i = 1; i < n; i++) {
      if (ring[i].at >= rt) {
        a = ring[i - 1];
        b = ring[i];
        break;
      }
    }
    if (!b) {
      // past the newest: extrapolate at most 250 ms, then hold
      const s1 = ring[n - 1], s0 = ring[n - 2];
      const span = s1.at - s0.at;
      const far = Math.hypot(s1.x - s0.x, s1.z - s0.z) * mpu > SNAP_M;
      if (span <= 0 || far || !Number.isFinite(span)) {
        set(p, s1, 0);
        return;
      }
      const k = Math.min(rt - s1.at, EXTRA_MS) / span;
      const speed = rt - s1.at < EXTRA_MS ? (Math.hypot(s1.x - s0.x, s1.z - s0.z) * mpu) / (span / 1000) : 0;
      p.cx = s1.x + (s1.x - s0.x) * k;
      p.cz = s1.z + (s1.z - s0.z) * k;
      p.cyaw = shortArc(s0.yaw, s1.yaw, 1 + k);
      p.ride = s1.ride;
      p.speed = speed;
      return;
    }
    const span = b.at - a.at;
    if (!Number.isFinite(span) || span <= 0 || Math.hypot(b.x - a.x, b.z - a.z) * mpu > SNAP_M) {
      // a jump over 10 m snaps, no slide through buildings
      set(p, rt >= b.at ? b : a, 0);
      return;
    }
    const k = (rt - a.at) / span;
    p.cx = a.x + (b.x - a.x) * k;
    p.cz = a.z + (b.z - a.z) * k;
    p.cyaw = shortArc(a.yaw, b.yaw, k);
    p.ride = b.ride;
    p.speed = (Math.hypot(b.x - a.x, b.z - a.z) * mpu) / (span / 1000);
  }
  function set(p, s, speed) {
    p.cx = s.x;
    p.cz = s.z;
    p.cyaw = s.yaw;
    p.ride = s.ride;
    p.speed = speed;
  }

  const drawList = [];
  function drawPeers(dt, w) {
    if (!avatars) return;
    const rt = offset != null ? performance.now() + offset - DELAY_MS : Infinity;
    drawList.length = 0;
    for (const [id, p] of peers) {
      sample(p, rt);
      // feet on the drawn ground (9b); the height is cached per 10 cm
      if (p.y == null || Math.abs(p.cx - p.yx) + Math.abs(p.cz - p.yz) > 0.025) {
        p.y = w.standAt(p.cx, p.cz).y;
        p.yx = p.cx;
        p.yz = p.cz;
      }
      drawList.push({ id, name: p.name, voice: p.voice, x: p.cx, y: p.y, z: p.cz, yaw: p.cyaw, speedMs: Math.min(p.speed, 12) });
    }
    const tagged = avatars.sync(drawList, w.position, dt);
    for (const [id, p] of peers) p.tag = tagged.has(id);
  }

  // ---- lifecycle (11d)
  function startLinger() {
    clearTimeout(lingerT);
    lingerT = setTimeout(() => {
      lingerT = 0;
      if (state.conn !== 'lingering') return;
      closeMine(1000);
      teardown();
      state.conn = 'idle';
      autoNext = true;
    }, LINGER_MS);
  }

  function onWalkStart() {
    build();
    avatars.setVisible(true);
    clearTimeout(lingerT);
    if (ws && welcomed && (state.conn === 'lingering' || state.conn === 'hidden')) {
      state.conn = 'open';
      last = null;
      sendPose(true);
    } else if (!ws && !retryT && (state.conn === 'idle' || autoNext)) {
      tries = 0;
      connect();
    }
    renderHud();
  }

  function onWalkEnd() {
    closePanel();
    avatars?.setVisible(false);
    if (state.conn === 'open') {
      state.conn = 'lingering';
      startLinger();
    }
    renderHud();
  }

  function onVisibility() {
    isHidden = document.visibilityState === 'hidden';
    clearTimeout(hiddenT);
    clearTimeout(hiddenCloseT);
    if (isHidden) {
      hiddenT = setTimeout(() => {
        if (state.conn !== 'open' && state.conn !== 'lingering') return;
        // phase 4: voice teardown (3g) here; the socket stays
        clearTimeout(lingerT);
        state.conn = 'hidden';
        renderHud();
      }, HIDDEN_MS);
      hiddenCloseT = setTimeout(() => {
        if (state.conn !== 'hidden') return;
        closeMine(1000);
        teardown();
        state.conn = 'idle';
        autoNext = true;
      }, HIDDEN_CLOSE_MS);
      return;
    }
    const active = !!getWalk()?.active;
    if (state.conn === 'hidden') {
      if (active) {
        state.conn = 'open';
        last = null;
        sendPose(true);
      } else {
        state.conn = 'lingering';
        startLinger();
      }
    } else if (active && !ws && !retryT && (state.conn === 'idle' || autoNext)) {
      connect();
    }
    renderHud();
  }
  document.addEventListener('visibilitychange', onVisibility);

  // keys (7a): this listener is added before main.js's dispatcher, so it
  // sees each key first. Phase 2 handles Escape with a panel open.
  const onKey = (e) => {
    if (e.defaultPrevented || document.querySelector('dialog[open]')) return;
    const el = document.activeElement;
    if (el && (el.matches?.('input, textarea, select') || el.isContentEditable)) return;
    if (!getWalk()?.active) return;
    if (e.key === 'Escape' && panelOpen) {
      closePanel();
      e.preventDefault();
    }
  };
  window.addEventListener('keydown', onKey);

  let hudClock = 0;
  function update(dt) {
    const w = getWalk();
    const active = !!w?.active;
    if (active !== wasActive) {
      wasActive = active;
      if (active) onWalkStart();
      else onWalkEnd();
    }
    if (!active || state.conn !== 'open') return;
    sendPose(false);
    drawPeers(dt, w);
    // the panel's distances and the count line, a few times a second
    hudClock += dt;
    if (hudClock > 0.5) {
      hudClock = 0;
      if (panelOpen) renderPanel();
    }
  }

  return {
    update,
    get state() {
      const out = {};
      for (const [id, p] of peers) out[id] = { name: p.name, x: p.cx, z: p.cz, yaw: p.cyaw, ride: p.ride, tier: 'figure', tag: !!p.tag, voice: null };
      return { ...state, room, caps: { ...state.caps }, near: state.near && { ...state.near }, notices: [...state.notices], peers: out, line: line && LINE[line], shown: avatars?.shown ?? 0 };
    },
    send,
    openPanel,
    closePanel,
    dispose() {
      clearTimers();
      clearTimeout(lingerT);
      clearTimeout(hiddenT);
      clearTimeout(hiddenCloseT);
      clearTimeout(toastT);
      closeMine(1000);
      teardown();
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVisibility);
      avatars?.dispose();
      root?.remove();
      document.body.classList.remove('is-social', 'is-social-sheet');
    },
  };
}
