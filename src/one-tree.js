import * as THREE from 'three';
import { S } from './geo.js';
import { t } from './i18n.js';
import { TREE_TOP, treeConeR } from './dressing-kit.js';
import { apiOrigin, liveUrl, hangPoint, layoutPoints, pickOrnaments, missingImages, arrivals, assignCells, OWN_ROOM, FILL_ROOM, ORNAMENT_M } from './one-tree-core.js';

const REACH_M = 18;
const NEAR_NET_M = 700;
const HIDDEN_CLOSE_MS = 120000;
const SAFETY_MS = 5 * 60000;
const POLL_FALLBACK_MS = 45000;
const STATUS_EVERY_MS = 3000;
const STATUS_GIVE_UP_MS = 4 * 60000;
const GLOW_S = 9;
const FETCH_TIMEOUT_MS = 9000;
const MINE_KEY = 'braga-onetree-mine';
const REPORTED_KEY = 'braga-onetree-reported';
const REPORTED_MAX = 200;

async function getJson(url) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctl.signal, credentials: 'omit' });
    if (!res.ok) throw new Error(`${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image'));
    img.src = src;
  });
}

function readMine() {
  try { return JSON.parse(localStorage.getItem(MINE_KEY) || '[]').filter((m) => m && typeof m.id === 'string'); } catch { return []; }
}

function writeMine(list) {
  try { localStorage.setItem(MINE_KEY, JSON.stringify(list.slice(-20))); } catch { return; }
}

function readReported() {
  try { return JSON.parse(localStorage.getItem(REPORTED_KEY) || '[]').filter((id) => typeof id === 'string'); } catch { return []; }
}

function writeReported(list) {
  try { localStorage.setItem(REPORTED_KEY, JSON.stringify(list.slice(-REPORTED_MAX))); } catch { return; }
}

function ornamentMaterial(texture, cellScale) {
  const uniforms = { uTime: { value: 0 }, uCellScale: { value: cellScale } };
  const material = new THREE.MeshBasicMaterial({ map: texture, alphaTest: 0.45, color: 0xe6e6e6, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aCell;\nattribute float aPhase;\nuniform float uTime;\nuniform float uCellScale;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = vMapUv * uCellScale + aCell;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat swayA = sin(uTime * 1.15 + aPhase) * 0.075;\nfloat swayC = cos(swayA), swayS = sin(swayA);\ntransformed.xy = vec2(swayC * transformed.x - swayS * transformed.y, swayS * transformed.x + swayC * transformed.y);');
  };
  material.customProgramCacheKey = () => 'one-tree-ornament';
  return { material, uniforms };
}

export function createOneTree({ scene, dressing, walk, hud, lite = false, toast = () => {}, getViewer, onEvent = () => {} }) {
  const origin = apiOrigin(location.search);
  const atlasPx = lite ? 1024 : 2048;
  const cellPx = 128;
  const perRow = atlasPx / cellPx;
  const capacity = Math.min(lite ? 64 : 160, perRow * perRow);
  const cellScale = cellPx / atlasPx;

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = atlasPx;
  const g = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const { material, uniforms } = ornamentMaterial(texture, cellScale);

  const geometry = new THREE.PlaneGeometry(ORNAMENT_M, ORNAMENT_M);
  geometry.translate(0, -ORNAMENT_M / 2, 0);
  const cellAttr = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
  const phaseAttr = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
  geometry.setAttribute('aCell', cellAttr);
  geometry.setAttribute('aPhase', phaseAttr);
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.name = 'one-tree-ornaments';
  mesh.count = 0;
  mesh.frustumCulled = false;
  const group = new THREE.Group();
  group.name = 'one-tree';
  group.visible = false;
  group.add(mesh);
  scene.add(group);

  const images = new Map();
  let cells = new Map();
  let shown = null;
  let order = [];
  let site = null;
  let active = false;
  let socket = null;
  let socketFails = 0;
  let pollTimer = 0;
  let safetyTimer = 0;
  let idleSince = 0;
  let refetching = null;
  let refetchAgain = false;
  let frozen = false;
  let checkClock = 0;
  let clock = 0;
  let pad = null;
  let padOpen = false;
  const glow = new Map();
  const watching = new Map();
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const at = new THREE.Vector3();
  const scale = new THREE.Vector3();
  let points = new Map();
  let reported = readReported();

  function cellOrigin(cell) {
    const col = cell % perRow, row = Math.floor(cell / perRow);
    return { x: col * cellPx, y: row * cellPx, u: col * cellScale, v: 1 - (row + 1) * cellScale };
  }

  function paintCell(cell, img) {
    const o = cellOrigin(cell);
    g.clearRect(o.x, o.y, cellPx, cellPx);
    g.drawImage(img, o.x + 3, o.y + 3, cellPx - 6, cellPx - 6);
  }

  function pointOf(id) {
    return points.get(id) ?? hangPoint(id, treeConeR, TREE_TOP);
  }

  function matrixFor(id, i) {
    const p = pointOf(id);
    const pulse = glow.has(id) ? 1 + 0.35 * Math.max(0, Math.sin(Math.min(1, glow.get(id) / GLOW_S) * Math.PI * 6)) : 1;
    q.setFromAxisAngle(up, p.facing);
    at.set(p.x, p.y, p.z);
    scale.setScalar(pulse);
    m4.compose(at, q, scale);
    mesh.setMatrixAt(i, m4);
  }

  function layout() {
    const list = (shown ?? []).filter((o) => images.has(o.id) && cells.has(o.id));
    list.forEach((o, i) => {
      matrixFor(o.id, i);
      const c = cellOrigin(cells.get(o.id));
      cellAttr.setXY(i, c.u, c.v);
      phaseAttr.setX(i, pointOf(o.id).phase);
    });
    mesh.count = list.length;
    mesh.instanceMatrix.needsUpdate = true;
    cellAttr.needsUpdate = true;
    phaseAttr.needsUpdate = true;
    order = list.map((o) => o.id);
  }

  async function fetchImages(list) {
    let changed = false;
    for (const ids of missingImages(list, images)) {
      let body;
      try { body = await getJson(`${origin}/api/imgs?ids=${ids.join(',')}`); } catch { continue; }
      await Promise.all(Object.entries(body).map(async ([id, src]) => {
        if (typeof src !== 'string' || !src.startsWith('data:image/')) return;
        try { images.set(id, await loadImage(src)); changed = true; } catch { return; }
      }));
    }
    return changed;
  }

  async function refetch() {
    if (refetching) { refetchAgain = true; return refetching; }
    refetching = (async () => {
      const [own, fill] = await Promise.all([
        getJson(`${origin}/api/tree?room=${OWN_ROOM}`).catch(() => null),
        getJson(`${origin}/api/tree?room=${FILL_ROOM}`).catch(() => null),
      ]);
      if (!own && !fill) return;
      frozen = !!(own?.frozen || own?.paused);
      const next = pickOrnaments(own?.items, fill?.items, capacity, reported);
      const news = arrivals(shown, next);
      await fetchImages(next);
      const assigned = assignCells(next.filter((o) => images.has(o.id)), cells, capacity);
      cells = assigned.cells;
      for (const id of assigned.fresh) paintCell(cells.get(id), images.get(id));
      if (assigned.fresh.length) texture.needsUpdate = true;
      shown = next;
      points = layoutPoints(next.filter((o) => images.has(o.id)), treeConeR, TREE_TOP);
      layout();
      const mine = new Set(readMine().map((m) => m.id));
      for (const o of news) {
        glow.set(o.id, 0);
        if (!mine.has(o.id)) toast(`${o.name || t('Кто-то')}: ${t('новая игрушка на ёлке')}`, 3200);
      }
    })().finally(() => {
      refetching = null;
      if (refetchAgain) { refetchAgain = false; refetch(); }
    });
    return refetching;
  }

  function openSocket() {
    if (socket || !active || typeof WebSocket === 'undefined') return;
    let opened = false;
    try { socket = new WebSocket(liveUrl(origin, OWN_ROOM)); } catch { socket = null; return; }
    socket.onopen = () => { opened = true; socketFails = 0; };
    socket.onmessage = (e) => {
      try { if (JSON.parse(e.data).t === 'changed') setTimeout(() => refetch(), Math.random() * 2000); } catch { return; }
    };
    socket.onclose = () => {
      socket = null;
      if (!active) return;
      if (!opened) socketFails++;
      if (socketFails < 4) setTimeout(openSocket, 1000 * 2 ** socketFails);
    };
  }

  function start() {
    if (active) return;
    active = true;
    refetch();
    openSocket();
    pollTimer = setInterval(() => { if (!socket || socket.readyState !== 1) refetch(); }, POLL_FALLBACK_MS);
    safetyTimer = setInterval(() => { if (!document.hidden) refetch(); }, SAFETY_MS);
    onEvent('onetree_open', {});
  }

  function stop() {
    if (!active) return;
    active = false;
    clearInterval(pollTimer);
    clearInterval(safetyTimer);
    const s = socket;
    socket = null;
    try { s?.close(); } catch { return; }
  }

  function findSite() {
    const prop = dressing?.state?.props?.find((p) => p.kind === 'arvore-natal');
    const dress = scene.getObjectByName('dressing');
    if (!prop || !dress?.visible) return null;
    return { x: prop.x, y: prop.y, z: prop.z };
  }

  function distanceM() {
    const v = getViewer?.();
    if (!site || !v) return Infinity;
    return Math.hypot(v.x - site.x, v.z - site.z) / S;
  }

  function near() {
    if (!site || !walk?.active || walk.riding || walk.seated) return false;
    const w = walk.state;
    return Math.hypot(w.x - site.x, w.z - site.z) / S < REACH_M;
  }

  async function openPad() {
    if (padOpen) return;
    padOpen = true;
    try {
      if (frozen) {
        if (reportable().length) await reportOne({ closed: true });
        else toast(t('Ёлка закрыта до следующего Рождества'), 4000);
        return;
      }
      pad ??= await import('./one-tree-pad.js');
      const done = await pad.openOrnamentPad({ origin, room: OWN_ROOM, toast });
      if (done?.report) await reportOne();
      else if (done) watch(done);
    } catch (e) {
      console.warn('[braga] one tree pad failed', e);
      toast(t('Не удалось отправить игрушку'), 4000);
    } finally {
      padOpen = false;
    }
  }

  const reportable = () => (shown ?? []).filter((o) => images.has(o.id)).map(({ id, name }) => ({ id, name, src: images.get(id).src }));

  async function reportOne({ closed = false } = {}) {
    const ornaments = reportable();
    if (!ornaments.length) { toast(t('Игрушки ещё загружаются, попробуйте чуть позже'), 4000); return; }
    const { openReportDialog } = await import('./one-tree-report.js');
    const id = await openReportDialog({ origin, ornaments, toast, closed });
    if (!id) return;
    reported = [...reported, id];
    writeReported(reported);
    shown = shown.filter((o) => o.id !== id);
    layout();
    refetch();
  }

  function watch({ id, token }) {
    writeMine([...readMine(), { id, token, t: Date.now() }]);
    onEvent('onetree_sent', {});
    toast(t('Игрушку проверяют…'), 4000);
    const t0 = Date.now();
    const tick = async () => {
      watching.delete(id);
      if (Date.now() - t0 > STATUS_GIVE_UP_MS) return;
      let st = null;
      try { st = await getJson(`${origin}/api/o/${id}`); } catch { st = null; }
      if (st?.status === 'ok') {
        await refetch();
        glow.set(id, 0);
        toast(t('Ваша игрушка висит на ёлке!'), 5000);
        onEvent('onetree_hung', {});
        return;
      }
      if (st?.status === 'gone') { toast(t('Игрушка не прошла проверку'), 5000); return; }
      watching.set(id, setTimeout(tick, STATUS_EVERY_MS));
    };
    watching.set(id, setTimeout(tick, STATUS_EVERY_MS));
  }

  function syncHud() {
    if (!hud) return;
    if (near() && !padOpen) hud.action.set({ id: 'onetree', label: t('Игрушка'), kbd: 'O', priority: 24, onPress: () => openPad() });
    else hud.action.clear('onetree');
  }

  const onKey = (e) => {
    if (!walk?.active || e.repeat || e.code !== 'KeyO' || e.target?.closest?.('input, textarea')) return;
    if (document.querySelector('dialog[open]') || !near()) return;
    e.preventDefault();
    openPad();
  };
  if (!hud) window.addEventListener('keydown', onKey);

  const onVisibility = () => {
    if (document.hidden) idleSince = performance.now();
  };
  document.addEventListener('visibilitychange', onVisibility);

  return {
    update(dt) {
      clock += dt;
      uniforms.uTime.value = clock;
      if (glow.size) {
        for (const [id, s] of glow) {
          const next = s + dt;
          if (next > GLOW_S) glow.delete(id);
          else glow.set(id, next);
          const i = order.indexOf(id);
          if (i >= 0) { matrixFor(id, i); mesh.instanceMatrix.needsUpdate = true; }
        }
      }
      checkClock -= dt;
      if (checkClock > 0) return;
      checkClock = 0.5;
      site = findSite();
      group.visible = !!site;
      if (site) {
        group.position.set(site.x, site.y, site.z);
        group.scale.setScalar(S);
      }
      const wanted = !!site && distanceM() < NEAR_NET_M && !document.hidden;
      if (wanted) { idleSince = 0; start(); }
      else if (active) {
        idleSince ||= performance.now();
        if (performance.now() - idleSince > HIDDEN_CLOSE_MS) stop();
      }
      if (!site) { hud?.action.clear('onetree'); return; }
      syncHud();
    },
    openPad,
    refetch,
    get state() {
      return { site: !!site, active, socket: !!socket && socket.readyState === 1, shown: mesh.count, capacity, near: near(), frozen, origin };
    },
    dispose() {
      stop();
      for (const timer of watching.values()) clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVisibility);
      hud?.action.clear('onetree');
      scene.remove(group);
      mesh.dispose();
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
