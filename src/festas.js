// Festas in walk mode (docs/specs/play-mobile-v2.md 3, 6.6): festa tokens at
// real places, a beam over the nearest, a one-tap pickup (Apanhar, key G),
// a burst, the festa-card sheet with a pt-PT word and a sourced fact, the
// seasonal stamp (Carimbar) in a set's festival window, the Tarefa do dia
// (`daily` objective) and the `set` objective. A lazy chunk, loaded on the
// first walk under ?festas=1.
//
// Every core position is metres (festas-core.js); the scene is world units:
// metres to world is x * M, world to metres x / M (M = units per metre).
// The clock is the wall clock (now), never the scene clock: a calendar
// visit moves the scene to the event day for the whole walk.
import * as THREE from 'three';
import { t, language } from './i18n.js';import { METRES_PER_UNIT } from './geo.js';
import { beam as makeBeam } from './beam.js';
import { createGameVfx } from './game-vfx.js';
import { store } from './festas-store.js';
import { lisbonDay, windowsAt, weekDays, cadernetaModel, PICK_M, ACTIVE_M, VISIT_M, FINDS_PER_SET } from './festas-core.js';
import { points, beamTarget, pickUp, dailyFor, markDaily } from './festas-walk.js';
import { onVoices, pickVoice, speak } from './speech.js';
import './festas.css';

const M = 1 / METRES_PER_UNIT; // world units per metre
const CAP = 12; // token instances (rule 4.2.6)
const TOKEN_TRIS = 96, BEAM_TRIS = 56;
const CARD_CLOSE_M = 20;
const TICK = 0.25;
const SEP = ' · ';
const L = (l) => (l ? l[language] || l.en || '' : '');
const G = (l) => (l ? (language === 'ru' ? l.ru || l.en : l.en) || '' : '');
const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
const host = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

export async function createFestas({ scene, walk, hud, project, landmarks = [], now = () => new Date(), docLoad, calendar, play = false, reducedMotion = false, onEvent = () => {}, openCaderneta = () => {}, debug = null }) {
  const { doc, mark } = (await docLoad) || { doc: null, mark: false };
  if (!doc || !hud) return null;
  let entries = null; // until the calendar resolves, update does nothing (3.5)
  Promise.resolve(calendar).then((e) => { entries = Array.isArray(e) ? e : []; }, () => { entries = []; });

  const xy = (lat, lon) => { const p = project(lat, lon); return { x: p.x / M, z: p.z / M }; };
  const setOf = (id) => doc.sets.find((s) => s.id === id);
  const findOf = (setId, id) => setOf(setId)?.finds.find((f) => f.id === id);

  // ---- scene: one group with tokens, beam and burst; no shadows
  const group = new THREE.Group();
  group.name = 'festas';
  group.visible = false;
  scene.add(group);
  const geo = new THREE.CylinderGeometry(0.35 * M, 0.35 * M, 0.06 * M, 24);
  geo.rotateX(Math.PI / 2); // a medal standing upright
  const tokens = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xf2c14e }), CAP);
  tokens.name = 'festas-tokens';
  tokens.count = 0;
  tokens.frustumCulled = false;
  tokens.castShadow = tokens.receiveShadow = false;
  group.add(tokens);
  const beam = makeBeam(0xff7ac8, 0.8, 12);
  beam.name = 'festas-beam';
  beam.visible = false;
  group.add(beam);
  const vfx = createGameVfx({ scene: group, scale: M });
  vfx.points.name = 'festas-burst';
  vfx.points.castShadow = vfx.points.receiveShadow = false;

  let voice = null;
  const offVoices = onVoices((vs) => { voice = pickVoice(vs, 'pt-PT'); });

  const state = { gate: true, mark, quiet: true, open: [], tokens: 0, points: [], beam: null, action: null, today: null, draw: { calls: 0, tris: 0 } };
  let tickT = TICK;
  let clock = 0;
  let placed = []; // [{ pt, wx, wy, wz }]
  let placedKey = '';
  let win = { quiet: true, open: new Map() };
  let ymd = 0;
  let card = null; // { kind, key, x, z } of the open festa-card
  let pending = ''; // the newest feedback line waiting for no sheet (3.8)
  let played = null; // the set of the last pickup: the objective keeps it (not the next set)
  let doneLeft = 0; // seconds the done daily still shows (summed dt, 3.6)
  let weekday = 0;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);

  function clearHud() {
    hud.action.clear('festa-pick');
    hud.action.clear('festa-stamp');
    hud.objective.clear('festa-set');
    hud.objective.clear('festa-daily');
    state.action = null;
  }

  // ---- the Tarefa do dia (3.6)
  const todayEntry = () => {
    const td = store.read().today;
    return td && td.ymd === ymd && td.id ? doc.daily.find((d) => d.id === td.id) || null : null;
  };
  // done when kind and ref match today's task: line, event, 4 s of "✓"
  function dailyCheck(kind, ref) {
    const e = todayEntry();
    if (!e || e.kind !== kind || e.ref !== ref) return;
    if (!store.update((s) => markDaily(s, ymd))) return;
    doneLeft = 4;
    const n = weekDays(store.read(), ymd);
    feedback(`${t('Задание выполнено')}${SEP}${fill(t('Дней на этой неделе: {n}'), { n })}`);
    onEvent('daily_done', { daily: e.id, type: e.kind });
    tickT = TICK;
  }
  // the objective tap: a word opens its card (that is the task); the rest
  // open the Caderneta at Esta semana
  const dailyTap = () => {
    const e = todayEntry();
    if (e?.kind === 'word') openCard('word', e.ref);
    else openCaderneta('week');
  };
  // the "+n" mark on a mission chip (hud-one-v1, F11) opens the same week view
  hud.objective.onMore(() => openCaderneta('week'));
  const onMission = (ev) => {
    const d = ev.detail;
    if (d?.name === 'mission_pass' && entries) dailyCheck('mission', d.route);
  };
  window.addEventListener('p3d:event', onMission);

  // ---- the feedback line: the open card's note, else held until no sheet
  function feedback(line) {
    if (!line) return;
    if (hud.openId === 'festa-card' && card) {
      const note = document.querySelector('#hud-sheets .fc-note');
      if (note) note.textContent = note.textContent ? `${note.textContent}${SEP}${line}` : line;
      return;
    }
    if (hud.openId) pending = line;
    else hud.say(line, { priority: 1, ms: 3200 });
  }

  // ---- the festa-card (3.1, 3.8)
  function openCard(kind, id, note = '') {
    let word, sentence, source, title, setId = null, at = null;
    if (kind === 'find') {
      const [sid, fid] = id.split('/');
      const f = findOf(sid, fid);
      if (!f) return;
      ({ word, sentence, source } = f);
      title = f.word.pt;
      setId = sid;
      at = xy(f.at[0], f.at[1]);
    } else {
      const w = doc.words.find((x) => x.id === id);
      if (!w) return;
      ({ word, sentence, source } = w);
      title = w.word.pt;
    }
    const body = el('div', 'fc');
    // the note (feedback line) sits under the word: a peek sheet on phone-p
    // shows only its top, and the note must be on screen (3.8)
    const n = el('p', 'fc-note', note);
    n.setAttribute('role', 'status');
    body.append(el('p', 'fc-word', `${word.pt}${SEP}${G(word)}`), n);
    body.append(el('p', 'fc-text', sentence.pt), el('p', 'fc-text fc-gl', G(sentence)));
    const src = doc.sources.find((s) => s.id === source);
    if (src) {
      const p = el('p', 'fc-src', `${t('Источник')}: `);
      const a = el('a', null, host(src.url));
      a.href = src.url;
      a.target = '_blank';
      a.rel = 'noopener';
      p.append(a);
      body.append(p);
    }
    const row = el('div', 'fc-acts');
    if (setId) {
      const set = setOf(setId);
      const save = store.read();
      const found = set.finds.filter((f) => Number.isInteger(save.finds[`${setId}/${f.id}`])).length;
      if (found >= FINDS_PER_SET && set.quiz && !save.quiz[set.quiz.id]?.stamp) {
        const b = el('button', 'fc-btn fc-answer', t('Ответить'));
        b.type = 'button';
        b.addEventListener('click', () => { openCaderneta('festas', setId); });
        row.append(b);
      }
    }
    if (voice) {
      const b = el('button', 'fc-btn fc-listen', t('Послушать'));
      b.type = 'button';
      b.addEventListener('click', () => { speak(`${word.pt}. ${sentence.pt}`, voice, 'pt-PT'); });
      row.append(b);
    }
    if (row.childNodes.length) body.append(row);
    if (mark) body.append(el('p', 'fc-foot hud-foot', t('Текст ещё не проверен носителем языка')));
    const mine = { kind, key: id, x: at?.x ?? null, z: at?.z ?? null };
    // hud.open closes an open card first (its onClose), so set card after it
    hud.open('festa-card', body, { height: 'peek', title, focus: false, onClose: () => { if (card === mine) card = null; } });
    card = mine;
    if (kind === 'word') dailyCheck('word', id);
  }

  // ---- a pickup or a stamp at a point (3.1-3.3)
  function press(pt) {
    const set = setOf(pt.set);
    const res = store.update((s) => pickUp(s, set, pt.find, ymd, win));
    if (!res.found && !res.stamped) return;
    const p = placed.find((x) => x.pt.set === pt.set && x.pt.find === pt.find);
    if (p && !reducedMotion) vfx.burst(p.wx, p.wy, p.wz, { count: 40, color: 0xf2c14e });
    const year = win.open.get(set.calendar_id)?.year;
    const note = res.stamped ? `${L(set.title)}${SEP}${fill(t('Штамп {year}'), { year })}` : '';
    played = pt.set;
    openCard('find', `${pt.set}/${pt.find}`, note);
    if (res.found) onEvent('festa_find', { set: pt.set, find: pt.find, type: 'find' });
    if (res.stamped) onEvent('festa_find', { set: pt.set, find: pt.find, type: 'stamp' });
    if (res.found) dailyCheck('find', `${pt.set}/${pt.find}`);
    tickT = TICK; // rebuild at once
  }

  function tick() {
    ({ ymd, weekday } = lisbonDay(now()));
    win = windowsAt(doc, entries, ymd);
    state.quiet = win.quiet;
    state.open = [...win.open.keys()];
    // a new Lisbon day: pick and store today's task (3.6)
    if (store.read().today?.ymd !== ymd) {
      store.update((s) => { s.today = { ymd, id: dailyFor(doc, s, { ymd, weekday, win, play })?.id ?? null, done: false }; });
      doneLeft = 0;
    }
    const pos = { x: walk.position.x / M, z: walk.position.z / M };
    const today = todayEntry();
    if (today?.kind === 'visit') {
      const lm = landmarks.find((l) => l.id === today.ref);
      if (lm) { const p = xy(lm.lat, lm.lon); if (Math.hypot(p.x - pos.x, p.z - pos.z) <= VISIT_M) dailyCheck('visit', lm.id); }
    }
    const save = store.read();
    state.today = save.today;
    const done = !!save.today?.done;
    if (today && (!done || doneLeft > 0)) {
      const head = mark ? t('Задание дня') : L(today.line);
      hud.objective.set({ id: 'festa-daily', kind: 'daily', text: done ? `✓ ${head}` : head, onTap: dailyTap });
    } else hud.objective.clear('festa-daily');
    const all = win.quiet ? [] : points(doc, save, win, xy);
    const near = all.filter((p) => Math.hypot(p.x - pos.x, p.z - pos.z) <= ACTIVE_M);
    state.points = near;
    // tokens: rebuild when the set of points changes
    const key = near.map((p) => `${p.set}/${p.find}:${p.kind}`).join();
    if (key !== placedKey) {
      placedKey = key;
      placed = near.slice(0, CAP).map((pt) => {
        const wx = pt.x * M, wz = pt.z * M;
        const s = walk.standAt(wx, wz);
        return { pt, wx, wy: (Number.isFinite(s?.y) ? s.y : 0) + 1.2 * M, wz };
      });
      tokens.count = placed.length;
    }
    state.tokens = tokens.count;
    // after a pickup the beam prefers that set while it has a point in range
    const mine = played ? near.filter((p) => p.set === played) : [];
    const target = beamTarget(mine.length ? mine : near, pos);
    state.beam = target;
    // the context action: the nearest point within PICK_M (plane distance)
    let best = null, bd = Infinity;
    if (!walk.riding) for (const p of near) {
      const d = Math.hypot(p.x - pos.x, p.z - pos.z);
      if (d <= PICK_M && d < bd) { best = p; bd = d; }
    }
    const kbd = 'G';
    const found = best && Number.isInteger(save.finds[`${best.set}/${best.find}`]);
    if (best && !found) {
      hud.action.clear('festa-stamp');
      const f = findOf(best.set, best.find);
      hud.action.set({ id: 'festa-pick', label: t('Взять'), name: mark ? '' : f.word.pt, kbd, priority: 25, dist: bd, onPress: () => press(best) });
      state.action = 'festa-pick';
    } else if (best && best.kind === 'stamp') {
      hud.action.clear('festa-pick');
      hud.action.set({ id: 'festa-stamp', label: t('Отметить'), name: mark ? '' : L(setOf(best.set).title), kbd, priority: 25, dist: bd, onPress: () => press(best) });
      state.action = 'festa-stamp';
    } else {
      hud.action.clear('festa-pick');
      hud.action.clear('festa-stamp');
      state.action = null;
    }
    // the set objective: the set of the last pickup while it has a point
    // left (or its card is open), so the count does not jump to the next
    // set ("Achados · 0/5" right after a find); else the beam target's set.
    // Nothing beyond ACTIVE_M, unless the card is open.
    const held = !!played && card?.kind === 'find' && card.key.startsWith(`${played}/`);
    const sid = held || (target && all.some((p) => p.set === played)) ? played : target?.set;
    if (sid) {
      const set = setOf(sid);
      const n = set.finds.filter((f) => Number.isInteger(save.finds[`${set.id}/${f.id}`])).length;
      const head = mark ? t('Находки') : L(set.title);
      const year = win.open.get(set.calendar_id)?.year;
      const text = target?.set === sid && target.kind === 'stamp' ? `${head}${SEP}${fill(t('Штамп {year}'), { year })}` : `${head}${SEP}${n}/${FINDS_PER_SET}`;
      hud.objective.set({ id: 'festa-set', kind: 'set', text, onTap: setTap(set.id) });
    } else hud.objective.clear('festa-set');
    // card closes: 20 m from a find card's point, or a Talk or Ride in range
    if (hud.openId === 'festa-card' && card) {
      const far = card.x != null && Math.hypot(card.x - pos.x, card.z - pos.z) > CARD_CLOSE_M;
      if (far || String(hud.state.action || '').startsWith('mission-')) hud.close('festa-card');
    }
    if (pending && !hud.openId) {
      hud.say(pending, { priority: 1, ms: 3200 });
      pending = '';
    }
  }
  const taps = new Map();
  const setTap = (id) => {
    if (!taps.has(id)) taps.set(id, () => openCaderneta('festas', id));
    return taps.get(id);
  };

  function update(dt) {
    if (!entries) return;
    if (!walk.active) {
      if (group.visible) { group.visible = false; clearHud(); }
      state.draw = { calls: 0, tris: 0 };
      return;
    }
    group.visible = true;
    clock += dt;
    if (doneLeft > 0 && (doneLeft -= dt) <= 0) tickT = TICK; // clear the done task now
    tickT += dt;
    if (tickT >= TICK) { tickT = 0; tick(); }
    // tokens spin and bob (not under reduced motion)
    const spin = reducedMotion ? 0 : clock;
    const bob = reducedMotion ? 0 : Math.sin(clock * 0.8 * Math.PI * 2) * 0.1 * M;
    placed.forEach((p, i) => {
      q.setFromAxisAngle(up, spin);
      v3.set(p.wx, p.wy + bob, p.wz);
      m4.compose(v3, q, one);
      tokens.setMatrixAt(i, m4);
    });
    tokens.instanceMatrix.needsUpdate = placed.length > 0;
    tokens.visible = tokens.count > 0;
    // beam over the target: 0.55 at 16 m, 0 at 6 m
    const tg = state.beam;
    if (tg) {
      const d = Math.hypot(tg.x - walk.position.x / M, tg.z - walk.position.z / M);
      const a = 0.55 * Math.min(1, Math.max(0, (d - 6) / 10));
      beam.material.uniforms.uAlpha.value = a;
      beam.material.uniforms.uTime.value += dt;
      const p = placed.find((x) => x.pt === tg) || { wx: tg.x * M, wz: tg.z * M, wy: (walk.standAt(tg.x * M, tg.z * M)?.y ?? 0) };
      beam.position.set(p.wx, p.wy - 1.2 * M, p.wz);
      beam.visible = a > 0;
    } else beam.visible = false;
    vfx.update(dt);
    const calls = (tokens.visible && tokens.count > 0 ? 1 : 0) + (beam.visible ? 1 : 0) + (vfx.points.visible ? 1 : 0);
    state.draw = { calls, tris: TOKEN_TRIS * (tokens.visible ? tokens.count : 0) + (beam.visible ? BEAM_TRIS : 0) };
  }

  const handle = {
    update,
    openCard: (kind, id) => openCard(kind, id),
    // the phrase book feed (hud-one-v1, Content joins): [{ key, line }], found
    // finds first, then words whose daily is done; the rule of cadernetaModel
    words() {
      const out = [];
      for (const w of cadernetaModel({ doc, save: store.read() }).words || []) {
        if (w.includes('/')) {
          const [sid, fid] = w.split('/');
          const f = findOf(sid, fid);
          if (f) out.push({ key: 'f:' + w, line: f.word });
        } else {
          const x = doc.words.find((y) => y.id === w);
          if (x) out.push({ key: 'w:' + w, line: x.word });
        }
      }
      return out;
    },
    state,
    feedback,
    // tests: the three scene objects (castShadow, visible)
    objects: { group, tokens, beam, burst: vfx.points },
    dispose() {
      clearHud();
      offVoices();
      window.removeEventListener('p3d:event', onMission);
      if (hud.openId === 'festa-card') hud.close('festa-card');
      scene.remove(group);
      geo.dispose();
    },
  };
  if (debug) debug.festas = handle;
  return handle;
}
