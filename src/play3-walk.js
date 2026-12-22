// Phase 4 of play mobile v3 (docs/specs/play-mobile-v3-phase-4.md): the postcard tick of the walk.
// A lazy chunk, loaded under ?play3=mochila. Every 0.5 s of wall time it tests the walker against
// the landmark centres and the sights; the first time the walker is in range the Mochila saves the
// place, one line is said, one event is sent and (for a place that is not religious) one burst
// plays ahead of the walker. It also says the Natal line once per walk entry. No three, no DOM.
import { store, setVisitGuard } from './mochila-store.js';
import { visit } from './mochila-rules.js';
import { lisbonDay, VISIT_M } from './festas-core.js';

export const TICK_MS = 500, ENTRY_WINDOW_MS = 20000, LINE_MS = 3200, BURST_AHEAD_M = 4, BURST_Y_M = 2.8;

// the nearest place the walker holds no postcard of and stands in the radius of; no allocation
export function nearestPlace(places, x, z, held) {
  let best = null, bd = Infinity;
  for (let i = 0; i < places.length; i++) {
    const p = places[i];
    if (held.has(p.id)) continue;
    const d = Math.hypot(p.x - x, p.z - z);
    if (d <= p.r && d < bd) { best = p; bd = d; }
  }
  return best;
}

export function createPlay3Walk({ walk, hud, project, landmarks, sights = [], landmarkR = {}, ui, wallNow, isVisit, dressing, burst, onEvent, entry, nowMs, t, lang, M, mark = false }) {
  setVisitGuard(isVisit);
  const withMark = (line) => (mark ? `${line} · ${t('Не проверено')}` : line);
  const L = (l) => l[lang] || l.en || '';
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
  const places = [];
  for (const l of landmarks) {
    const q = project(l.lat, l.lon);
    places.push({ id: l.id, x: q.x / M, z: q.z / M, r: landmarkR[l.id] ?? VISIT_M, religious: l.category === 'religious', name: l.name });
  }
  for (const s of sights) {
    const q = project(s.at[0], s.at[1]);
    places.push({ id: s.id, x: q.x / M, z: q.z / M, r: s.r_m ?? VISIT_M, religious: s.religious, name: withMark(L(s.name)) });
  }
  const held = new Set(Object.keys(store.read().places));
  const SAY = { ms: LINE_MS }; // no rank key: the lines queue behind the others and replace none (P4-D4)
  const state = { granted: 0, bursts: 0, entry: 0, visitLine: 0 };
  let nextTick = 0, seen = 0, laneAt = -1, entrySaid = false, visitSaid = false;

  function update() { // no dt: every clock here is wall time (P4-D3)
    if (!walk.active) return;
    if (entry() !== seen) { seen = entry(); laneAt = -1; entrySaid = false; visitSaid = false; nextTick = 0; }
    const now = nowMs();
    if (now < nextTick) return;
    nextTick = now + TICK_MS;
    // cheap tests first; walk.state allocates (P4-D7)
    if (laneAt < 0 && dressing() && !entrySaid && walk.state?.lanes > 0) laneAt = now;
    // 1. the Natal step comes first: the one ordering rule (P4-D4) is arrival order, and in one tick Natal, then the place line
    if (!entrySaid && laneAt >= 0 && now - laneAt <= ENTRY_WINDOW_MS && dressing()?.state.sets.includes('natal')) {
      entrySaid = true;
      state.entry++;
      hud.say(withMark(L(ui.entry_natal)), SAY);
    }
    // 2. the place step
    const pos = walk.position;
    const p = nearestPlace(places, pos.x / M, pos.z / M, held);
    if (!p) return;
    if (isVisit()) {
      if (!visitSaid) { visitSaid = true; state.visitLine++; hud.say(withMark(L(ui.visit_line)), SAY); }
      return;
    }
    const ok = store.update((s) => visit(s, p.id, lisbonDay(wallNow()).ymd));
    if (ok === false) held.add(p.id); // held elsewhere (another tab): remember, no second write
    if (ok !== true) return; // undefined: the guard refused
    held.add(p.id);
    state.granted++;
    hud.say(fill(t('Новая открытка: {name}'), { name: p.name }), SAY);
    onEvent('place_visit', { find: p.id }); // before the burst: the event never depends on the sparkles (P4-D1)
    if (!p.religious) { // ahead of the walker, above the head, not at the place (P4-D5)
      const bx = pos.x + Math.sin(pos.yaw) * BURST_AHEAD_M * M, bz = pos.z - Math.cos(pos.yaw) * BURST_AHEAD_M * M;
      if (burst(bx, walk.standAt(pos.x, pos.z).y + BURST_Y_M * M, bz, pos.yaw)) state.bursts++; // y from the walker's own feet
    }
  }

  return { update, state, dispose() { /* nothing to release: no queue, no listener, no timer */ } };
}
