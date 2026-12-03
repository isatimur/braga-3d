// Phone map screen v2 (docs/specs/phone-app-v2.md, stage 1). At 600 px and under, the map
// screen has two homes for its controls: one bottom sheet (search, an action row, the
// Discover / Places / Routes switch) and one slim column of round buttons on the right.
// This module moves the real elements there, so every handler and id keeps working, and
// puts them back above 600 px, where desktop and tablet stay as they were. The look lives
// in src/phone-v2.css, under body.ph2.
import { t } from './i18n.js';

const MQ = '(max-width: 600px)';
const DETENTS = ['peek', 'half', 'full'];
const PEEK_PX = 182; // grabber, search, action row, switch; the home-indicator inset comes on top
const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, cls, attrs = {}) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};
const svg = (cls, d) => {
  const n = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  n.setAttribute('viewBox', '0 0 20 20');
  n.setAttribute('aria-hidden', 'true');
  n.setAttribute('class', `ph-ico ${cls}`);
  n.innerHTML = d;
  return n;
};
const ICONS = {
  sun: '<circle cx="10" cy="10" r="3.6" /><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4" />',
  walk: '<circle cx="11.2" cy="3.8" r="1.7" /><path d="M10.6 7 8.3 11.6l2.4 2 .8 4.2M8.3 11.6 6.4 17.4M10.6 7l3 2.4 2 .4M9.8 8.4 7 9.5l-.8 2.4" />',
  today: '<rect x="3" y="4.5" width="14" height="12.5" rx="2.2" /><path d="M3 8.6h14M7 2.8v3M13 2.8v3" />',
  offline: '<path d="M10 3.2v9.2M6.4 9l3.6 3.7L13.6 9M4 16.6h12" />',
  saved: '<path d="M4.2 10.4l4 4 7.6-8.4" />',
  more: '<circle cx="4.6" cy="10" r="1.3" /><circle cx="10" cy="10" r="1.3" /><circle cx="15.4" cy="10" r="1.3" />',
  layers: '<path d="M10 3 17 7l-7 4-7-4zM3.6 10.4 10 14l6.4-3.6M3.6 13.6 10 17.2l6.4-3.6" />',
  info: '<circle cx="10" cy="10" r="7.4" /><path d="M10 9v5M10 6.1v.1" />',
  star: '<path d="M10 2.6l2.2 4.6 5 .6-3.7 3.4 1 5L10 13.7 5.5 16.2l1-5L2.8 7.8l5-.6z" />',
};
const setText = (n, text) => { if (n.textContent !== text) n.textContent = text; };

export function installPhoneV2() {
  const mq = window.matchMedia(MQ);
  const body = document.body;
  const side = $('.side');
  const topbar = $('#topbar');
  if (!side || !topbar) return { active: false };
  if (new URLSearchParams(location.search).get('perf') === '1') body.classList.add('ph2-perf');

  const moved = []; // { node, marker } in the order they moved
  const parts = {}; // the elements this module makes
  let active = false;
  let detent = 'peek';
  let beforeSearch = 'peek';
  let offlineState = '';
  let observers = [];

  // the safe-area insets in px, read once from a probe
  let probe = null;
  const insets = () => {
    if (!probe) {
      probe = el('div');
      probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:var(--ph-t,0px) 0 var(--ph-b,0px) 0';
      body.append(probe);
    }
    const cs = getComputedStyle(probe);
    return { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 };
  };

  // ------------------------------------------------------------ elements it makes
  function build() {
    parts.col = el('div', 'ph-col', { role: 'group', 'aria-label': t('Карта') });
    parts.grab = el('div', 'ph-grab', { 'aria-hidden': 'true' });
    parts.actions = el('div', 'ph-actions', { role: 'group', 'aria-label': t('Режимы') });
    const action = (id, label, icon, targetId) => {
      const b = el('button', 'ph-act', { type: 'button', id });
      b.append(svg('ph-act-ico', icon), el('span', 'ph-act-label'));
      b.lastChild.textContent = label;
      b.dataset.target = targetId;
      return b;
    };
    parts.walk = action('ph-walk', t('Пешком'), ICONS.walk, 'walk-toggle');
    parts.walk.classList.add('is-main');
    parts.today = action('ph-today', t('Сегодня'), ICONS.today, 'calendar-toggle');
    parts.offline = action('ph-offline', t('Офлайн'), ICONS.offline, 'offline-open');
    parts.offlineIcon = parts.offline.querySelector('.ph-act-ico');
    parts.offlineLabel = parts.offline.querySelector('.ph-act-label');
    parts.actions.append(parts.walk, parts.today, parts.offline);
    parts.info = el('button', 'ph-info', { type: 'button', id: 'ph-info', 'aria-controls': 'attribution', 'aria-expanded': 'false', 'aria-label': t('Источники данных и лицензии') });
    parts.info.append(svg('ph-info-ico', ICONS.info));
    parts.scrim = el('div', 'ph-scrim', { id: 'ph-scrim', 'aria-hidden': 'true' });
    parts.sun = svg('ph-sun', ICONS.sun);
    parts.temp = el('span', 'ph-temp');
    parts.layersIco = svg('ph-layers-ico', ICONS.layers);
    parts.moreIco = svg('ph-more-ico', ICONS.more);
    parts.moreLabel = el('span', 'ph-act-label');
    parts.moreLabel.textContent = t('Ещё');
    parts.atmoLive = el('p', 'ph-atmo-live');
    parts.atmoLive.hidden = true;
    parts.questLink = el('button', 'ph-quest-link', { type: 'button', id: 'ph-quest' });
    parts.questLink.append(svg('ph-act-ico', ICONS.star), el('span', 'ph-act-label'));
    parts.questLink.lastChild.textContent = t('Исторические маршруты');
    // an action button presses the real control (a tool in the Menu, which stays in the
    // page). A toggle that is open closed itself on the pointerdown outside it: do not
    // reopen it.
    for (const b of [parts.walk, parts.today, parts.offline, parts.questLink]) {
      const target = () => document.getElementById(b === parts.questLink ? 'quest-toggle' : b.dataset.target);
      let wasOpen = false;
      b.addEventListener('pointerdown', () => { wasOpen = target()?.getAttribute('aria-expanded') === 'true'; }, true);
      b.addEventListener('click', () => {
        const tg = target();
        if (!tg || wasOpen) { wasOpen = false; return; }
        tg.click();
      });
    }
  }

  // ------------------------------------------------------------ moves
  function move(node, dest) {
    if (!node || moved.some((m) => m.node === node)) return;
    const marker = document.createComment('ph2');
    node.before(marker);
    moved.push({ node, marker });
    dest.append(node);
  }
  const COL_ORDER = ['#atmo-btn', '#cinema-toggle', '.ls-open', '#compass'];
  function tryMoves() {
    if (!active) return;
    const search = $('#search');
    if (search && !moved.some((m) => m.node === search)) {
      const marker = document.createComment('ph2');
      search.before(marker);
      moved.push({ node: search, marker });
      parts.actions.before(search);
    }
    for (const sel of COL_ORDER) move($(sel), parts.col);
    move($('#tools-toggle'), parts.actions);
    const grp = $('#tools-sheet .tools-group[data-group="offline"]');
    if (grp) move($('#offline-open'), grp);
    // the order of the column: time and weather, cinema, layers, compass
    const have = COL_ORDER.map((s) => $(s, parts.col)).filter(Boolean);
    if (have.some((n, i) => parts.col.children[i] !== n)) for (const n of have) parts.col.append(n);
    decorate();
    syncActions();
  }
  function restore() {
    while (moved.length) {
      const { node, marker } = moved.pop();
      marker.replaceWith(node);
    }
  }

  // sun and temperature in the time button, "More" in the menu toggle, a layers icon
  function decorate() {
    const atmo = $('#atmo-btn');
    if (atmo && !atmo.contains(parts.sun)) atmo.prepend(parts.sun, parts.temp);
    const ls = $('.ls-open');
    if (ls && !ls.contains(parts.layersIco)) {
      ls.setAttribute('aria-label', t('Слои'));
      ls.textContent = '';
      ls.append(parts.layersIco);
    }
    const tools = $('#tools-toggle');
    if (tools && !tools.contains(parts.moreIco)) {
      tools.append(parts.moreIco, parts.moreLabel);
      tools.classList.add('ph-act');
    }
    const cin = $('#cinema-toggle');
    if (cin && !cin.getAttribute('aria-label')) cin.setAttribute('aria-label', t('Кино'));
    if (!parts.atmoLive.isConnected) $('#atmo .atmo-head')?.after(parts.atmoLive);
    if (!parts.questLink.isConnected) $('#view-routes')?.prepend(parts.questLink);
  }
  function undecorate() {
    for (const n of [parts.sun, parts.temp, parts.moreIco, parts.moreLabel, parts.atmoLive, parts.questLink]) n.remove();
    $('#tools-toggle')?.classList.remove('ph-act');
    $('#atmo-btn')?.classList.remove('has-temp');
    const ls = $('.ls-open');
    if (ls && ls.contains(parts.layersIco)) {
      parts.layersIco.remove();
      ls.textContent = t('Слои');
      ls.removeAttribute('aria-label');
    }
    offlineState = '';
  }

  // ------------------------------------------------------------ live state of the controls
  function syncActions() {
    if (!active) return;
    const ready = window.__braga?.ready === true;
    for (const b of [parts.walk, parts.today, parts.offline]) {
      const exists = !!document.getElementById(b.dataset.target);
      if (b.disabled === exists) b.disabled = !exists;
      const hide = !exists && ready;
      if (b.hidden !== hide) b.hidden = hide;
    }
    // the pack: a tick when it is saved, a ring while it downloads
    const o = $('#offline-open');
    const st = o?.dataset.packState || 'idle';
    parts.offline.style.setProperty('--pct', o?.dataset.packPct || '0');
    if (st !== offlineState) {
      offlineState = st;
      parts.offline.dataset.state = st;
      parts.offlineIcon.innerHTML = st === 'saved' ? ICONS.saved : ICONS.offline;
      setText(parts.offlineLabel, st === 'saved' ? t('Сохранено') : t('Офлайн'));
    }
    // the temperature from the live badge; the same line goes into the time sheet
    const badge = $('#live-badge');
    let head = '';
    let text = '';
    if (badge && !badge.hidden) {
      const c = badge.cloneNode(true);
      c.querySelector('.badge-more')?.remove();
      const lines = [...c.querySelectorAll('.badge-line')].map((n) => n.textContent.trim());
      for (const n of c.querySelectorAll('.badge-line')) n.remove();
      head = c.textContent.replace(/\s+/g, ' ').trim();
      text = [head, ...lines].filter(Boolean).join('\n');
    }
    const m = head.match(/(-?\d+)\s*°/);
    setText(parts.temp, m ? `${m[1]}°` : '');
    const atmo = $('#atmo-btn');
    if (atmo && atmo.classList.contains('has-temp') !== !!m) atmo.classList.toggle('has-temp', !!m);
    setText(parts.atmoLive, text);
    if (parts.atmoLive.hidden !== !text) parts.atmoLive.hidden = !text;
  }

  // ------------------------------------------------------------ sheet detents
  const heights = () => {
    const { top, bottom } = insets();
    const vh = window.innerHeight;
    return { peek: PEEK_PX + bottom, half: Math.max(Math.round(vh * 0.5), PEEK_PX + bottom + 124), full: vh - top - 8 };
  };
  function setDetent(d) {
    if (!DETENTS.includes(d)) return;
    detent = d;
    side.dataset.detent = d;
    side.style.height = '';
    measure();
  }
  function wireDrag() {
    const g = parts.grab;
    let start = null;
    g.addEventListener('pointerdown', (e) => {
      if (!active) return;
      e.preventDefault(); // no text selection, no focus change while dragging
      g.setPointerCapture?.(e.pointerId);
      start = { y: e.clientY, h: side.getBoundingClientRect().height, t: performance.now(), moved: false };
      side.classList.add('is-dragging');
    });
    g.addEventListener('pointermove', (e) => {
      if (!start) return;
      const dy = e.clientY - start.y;
      if (Math.abs(dy) > 4) start.moved = true;
      const hs = heights();
      side.style.height = `${Math.round(Math.max(hs.peek, Math.min(hs.full, start.h - dy)))}px`;
    });
    const end = () => {
      if (!start) return;
      const s = start;
      start = null;
      side.classList.remove('is-dragging');
      if (!s.moved) return setDetent(detent === 'peek' ? 'half' : 'peek');
      const hs = heights();
      const h = side.getBoundingClientRect().height;
      const fast = Math.abs(h - s.h) / Math.max(1, performance.now() - s.t) > 0.4; // px per ms
      let pick = DETENTS.reduce((a, d) => (Math.abs(hs[d] - h) < Math.abs(hs[a] - h) ? d : a), 'peek');
      if (fast) {
        // a flick goes on to the next stop in its direction: up to the first one at or above, down to the first at or below
        const up = h > s.h;
        const stops = up ? DETENTS.filter((d) => hs[d] >= h - 1) : [...DETENTS].reverse().filter((d) => hs[d] <= h + 1);
        pick = stops[0] ?? pick;
        if (pick === detent) pick = DETENTS[Math.max(0, Math.min(2, DETENTS.indexOf(detent) + (up ? 1 : -1)))];
      }
      setDetent(pick);
    };
    g.addEventListener('pointerup', end);
    g.addEventListener('pointercancel', end);
  }

  // the height of whatever sits on the bottom edge (the sheet, or the docked place card):
  // the credit button, the scale, the load line and the toast stack above it
  function measure() {
    if (!active) return;
    const callout = $('#callout');
    // offsetHeight: the sheet and the card slide with a transform, which must not change the answer
    const card = body.classList.contains('is-callout') && callout && !callout.hidden ? callout : null;
    const bottom = card ? parseFloat(getComputedStyle(card).bottom) || 0 : 0;
    const h = `${Math.round(card && card.offsetHeight ? card.offsetHeight + bottom : side.offsetHeight)}px`;
    if (body.style.getPropertyValue('--ph-sheet-h') !== h) body.style.setProperty('--ph-sheet-h', h);
  }

  // ------------------------------------------------------------ one panel at a time
  const panels = {
    tools: { open: () => body.classList.contains('is-tools-open'), close: () => $('#tools-close')?.click() },
    atmo: { open: () => body.classList.contains('is-atmo-open'), close: () => $('#atmo-close')?.click() },
    layers: { open: () => body.classList.contains('is-layers-open'), close: () => $('#layers .atmo-close')?.click() },
    offline: { open: () => { const p = $('#offline-panel'); return !!p && !p.hidden; }, close: () => $('#offline-panel .pk-x')?.click() },
    calendar: { open: () => { const p = $('#calendar'); return !!p && !p.hidden; }, close: () => $('#calendar .calendar-close')?.click() },
    search: { open: () => body.classList.contains('is-search-open'), close: () => $('#search-close')?.click() },
  };
  const cards = {
    callout: { open: () => body.classList.contains('is-callout'), close: () => $('#callout-close')?.click() },
    detail: { open: () => { const d = $('#detail'); return !!d && !d.hidden && d.classList.contains('is-open'); }, close: () => $('#detail-close')?.click() },
  };
  let seen = new Set();
  let busy = false;
  function panelsChanged() {
    if (!active || busy) return;
    const now = new Set(Object.keys(panels).filter((k) => panels[k].open()));
    const fresh = [...now].filter((k) => !seen.has(k));
    if (fresh.length) {
      busy = true;
      const keep = fresh[fresh.length - 1];
      for (const k of [...now]) {
        if (k === keep) continue;
        panels[k].close();
        now.delete(k);
      }
      for (const c of Object.values(cards)) if (c.open()) c.close();
      busy = false;
    }
    seen = now;
    const scrim = ['tools', 'atmo', 'layers', 'offline', 'calendar'].some((k) => seen.has(k));
    body.classList.toggle('ph2-scrim', scrim);
    // the search takes the sheet to full height and gives it back
    const searching = body.classList.contains('ph2-searching');
    if (seen.has('search') && !searching) {
      body.classList.add('ph2-searching');
      beforeSearch = detent;
      setDetent('full');
    } else if (!seen.has('search') && searching) {
      body.classList.remove('ph2-searching');
      setDetent(beforeSearch === 'full' ? 'half' : beforeSearch);
    }
    // a place card: the sheet waits at peek behind it
    if (body.classList.contains('is-callout') && detent !== 'peek' && !seen.has('search')) setDetent('peek');
    measure();
  }
  const closeAll = () => { for (const p of Object.values(panels)) if (p.open()) p.close(); };

  // ------------------------------------------------------------ the credit popover
  const setInfo = (on) => {
    body.classList.toggle('ph2-info-open', on);
    parts.info.setAttribute('aria-expanded', String(on));
  };

  // ------------------------------------------------------------ enter and leave
  function watch(node, attrs, fn) {
    if (!node || node.dataset.phWatched) return;
    node.dataset.phWatched = '1';
    const o = new MutationObserver(fn);
    o.observe(node, { attributes: true, attributeFilter: attrs });
    observers.push(o);
  }
  function enter() {
    if (active) return;
    active = true;
    body.classList.add('ph2');
    side.dataset.detent = detent;
    side.prepend(parts.actions);
    side.prepend(parts.grab);
    topbar.append(parts.col);
    $('#app')?.append(parts.scrim, parts.info);
    seen = new Set();
    tryMoves();
    // late controls (the pack, the live badge, the layers pill) arrive after the first frame
    const mo = new MutationObserver(() => { tryMoves(); panelsChanged(); });
    mo.observe(topbar, { childList: true, subtree: true, characterData: true });
    const bo = new MutationObserver(() => { panelsChanged(); tryMoves(); });
    bo.observe(body, { attributes: true, attributeFilter: ['class'], childList: true });
    observers = [mo, bo];
    watch($('#offline-open'), ['data-pack-state', 'data-pack-pct'], syncActions);
    watch($('#offline-panel'), ['hidden'], panelsChanged);
    watch($('#calendar'), ['hidden'], panelsChanged);
    panelsChanged();
    syncActions();
    measure();
  }
  function leave() {
    if (!active) return;
    active = false;
    for (const o of observers) o.disconnect();
    observers = [];
    for (const n of document.querySelectorAll('[data-ph-watched]')) delete n.dataset.phWatched;
    body.classList.remove('ph2', 'ph2-scrim', 'ph2-searching', 'ph2-info-open');
    body.style.removeProperty('--ph-sheet-h');
    side.style.height = '';
    delete side.dataset.detent;
    undecorate();
    restore();
    for (const n of [parts.grab, parts.actions, parts.col, parts.scrim, parts.info]) n.remove();
  }

  // the pack code and its panel load after the first frame: pick them up when they exist
  const late = setInterval(() => {
    if (!active) return;
    watch($('#offline-open'), ['data-pack-state', 'data-pack-pct'], syncActions);
    watch($('#offline-panel'), ['hidden'], panelsChanged);
    watch($('#calendar'), ['hidden'], panelsChanged);
    tryMoves();
  }, 1500);

  build();
  wireDrag();
  // the segmented control takes the sheet from peek to half
  $('#side-switch')?.addEventListener('click', (e) => {
    if (active && e.target.closest('[role="tab"]') && detent === 'peek') setDetent('half');
  });
  parts.scrim.addEventListener('click', closeAll);
  parts.info.addEventListener('click', () => setInfo(!body.classList.contains('ph2-info-open')));
  document.addEventListener('pointerdown', (e) => {
    if (active && body.classList.contains('ph2-info-open') && !e.target.closest('#attribution, #ph-info')) setInfo(false);
  });
  window.addEventListener('resize', measure);
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(measure);
    ro.observe(side);
    const c = $('#callout');
    if (c) ro.observe(c);
  }
  const onChange = () => (mq.matches ? enter() : leave());
  mq.addEventListener?.('change', onChange);
  onChange();

  return {
    get active() { return active; },
    get detent() { return detent; },
    setDetent,
    destroy() { clearInterval(late); leave(); mq.removeEventListener?.('change', onChange); },
  };
}
