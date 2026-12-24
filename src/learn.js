// Learning v1 (docs/specs/learn-v1.md, /play?learn=1): the café errand at
// Dona Rosa, the sign and object glossary, and the phrase book. A lazy chunk,
// browser only; main.js imports it with the missions chunk and creates it
// after the missions exist. All text comes from data/learn.json and goes into
// the DOM with textContent. The pure rules (gate, pick, store) live in
// learn-core.js, the voice rule in speech.js.
//
// Without the HUD (today's page) learn draws its own chip, book button, badge
// and panel in .learn-root and listens for L and Escape. With the HUD v2
// shell (hud, ?hud=2; play-mobile-v1.md 3.2, 3.5, 3.6) the chip is the
// `learn-look` action (L, priority 10), the panel is the `learn` sheet, the
// book is a HUD menu item and the review mark a menu note (hud-one-v1, D7:
// no badge in `tr`); learn has no key listener of its own.
import './learn.css';
// no import of data.js or traffic-model.js: either one made Rollup move
// city.js from a shared chunk into the main chunk (+1.4 kB gzip, over the
// 1 kB limit of success measure 6), so the two small helpers live here
import { language, t } from './i18n.js';
import { learnAllowed, greetFor, buildCandidates, byDistance, pickNearest, createStore, dayNo, feedWords, normPt, needsMark } from './learn-core.js';
import { pickVoice, onVoices, speak } from './speech.js';
import { compareAnswer, feedback } from './learn-typing.js';

// the keys under the typed answer, for desktop keyboards (a phone has its own)
const ACCENT_KEYS = ['ã', 'õ', 'á', 'é', 'í', 'ó', 'ú', 'â', 'ê', 'ô', 'à', 'ç'];

const LANG = 'pt-PT';
const SCAN_S = 0.25;
// data.js assetUrl: the file under the app base
const assetUrl = (path) => import.meta.env.BASE_URL + path;
// the phrase book's HUD menu icon (hud-one-v1, Phase 3)
const BOOK_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 2.5h7a1.5 1.5 0 0 1 1.5 1.5v9.5H5A1.5 1.5 0 0 1 3.5 12zM6 6h4M6 8.5h2.5"/></svg>';
// traffic-model.js lisbonClock(date).hour: the Lisbon hour, fractional (learn is Braga-only)
let hourFmt = null;
function lisbonHour(date) {
  hourFmt ||= new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', hourCycle: 'h23', hour: '2-digit', minute: '2-digit' });
  let h = 0, m = 0;
  for (const p of hourFmt.formatToParts(date)) {
    if (p.type === 'hour') h = +p.value;
    else if (p.type === 'minute') m = +p.value;
  }
  return h + m / 60;
}

// a line in the UI language; a gloss (the pt UI shows the English gloss,
// because the pt gloss is the word itself)
const L = (line) => (line ? line[language] ?? line.en : '');
const G = (line) => (line ? (language === 'pt' ? line.en : L(line)) : '');

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function btn(label, data, onClick, cls = 'learn-btn') {
  const b = el('button', cls, label);
  b.type = 'button';
  if (data) b.dataset.learn = data;
  b.addEventListener('click', onClick);
  return b;
}
function shuffle(a) {
  const out = a.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

async function loadData() {
  const signal = typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(5000) : undefined;
  const r = await fetch(assetUrl('data/learn.json'), { signal });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

export async function createLearn({ walk, missions, street, landmarks, now, textGate, debug, hud = null, festasWords = null }) {
  const data = await loadData();
  const gate = learnAllowed({ reviewed: data.review?.status === 'reviewed', ...textGate });
  if (!gate.start) {
    console.info('[braga] learn: not reviewed');
    return null;
  }
  const U = (k) => L(data.ui?.[k]);
  const E = data.errand;
  const glossary = data.glossary || [];
  const phrases = Object.fromEntries((data.phrases || []).map((p) => [p.id, p]));
  const entries = Object.fromEntries(glossary.map((g) => [g.id, g]));
  const known = new Set([...glossary.map((g) => 'g:' + g.id), ...Object.keys(phrases).map((id) => 'p:' + id)]);
  let storage = null;
  try { storage = window.localStorage; } catch { /* blocked */ }
  const store = createStore(storage, known);
  const today = () => dayNo(Date.now());
  const add = (key) => key && store.add(key, today()) && refreshBook();
  // festas words fed into the phrase book (hud-one-v1, Content joins): key -> line
  const fed = new Map();
  const ptKeys = new Map();
  for (const g of glossary) ptKeys.set(normPt(g.line.pt), 'g:' + g.id);
  for (const p of data.phrases || []) ptKeys.set(normPt(p.line.pt), 'p:' + p.id);
  const lineOf = (key) => fed.get(key) ?? (key.startsWith('p:') ? phrases[key.slice(2)]?.line : entries[key.slice(2)]?.line);
  const hintOf = (key) => (key.startsWith('p:') ? phrases[key.slice(2)]?.hint : null);

  let disposed = false;
  let detach = null;
  const offs = [];
  const coarse = matchMedia('(pointer: coarse)');

  // ---- DOM
  const root = el('div', 'learn-root');
  root.hidden = true;
  const chip = btn('', 'chip', () => current && openCard(current.id), 'learn-chip');
  chip.hidden = true;
  const book = btn('', 'book', () => openBook(), 'learn-book');
  const bookLabel = el('span', 'learn-book-label', U('book'));
  const dueEl = el('span', 'learn-due', '0');
  dueEl.dataset.learn = 'due';
  book.replaceChildren(bookLabel, document.createTextNode(' · '), dueEl);
  const badge = el('div', 'learn-badge', U('badge_unreviewed'));
  badge.hidden = !gate.mark;
  const panel = el('div', 'learn-panel');
  panel.setAttribute('role', 'dialog');
  panel.hidden = true;
  root.append(chip, book, badge, panel);
  document.body.appendChild(root);
  // the missions exist before learn: their prompt and dialogue, looked up once
  const smPrompt = document.querySelector('.sm-root .sm-prompt');
  const smDialog = document.querySelector('.sm-dialog');
  // the review footer (hud-one-v1, D7): keys are the lines on screen
  const footer = (keys) => (needsMark({ mark: gate.mark, keys, fed }) ? el('p', 'learn-footer hud-foot', U('not_reviewed')) : null);

  // HUD: no own chip, book button or badge; the book is a menu item and the
  // review mark a menu note (hud-one-v1, Review mark)
  let menuOff = null;
  if (hud) {
    chip.remove();
    book.remove();
    badge.remove();
  }
  // the menu note (a fed festas word that is not reviewed counts too)
  const markNote = () => hud?.menu.note('learn', needsMark({ mark: gate.mark, keys: [...fed.keys()], fed }) ? t('Предпросмотр: часть текстов не проверена') : null);

  // the answers a typed card accepts: the card's own list, else its line (the first is the canonical one)
  const acceptOf = (key) => {
    const own = key.startsWith('p:') ? phrases[key.slice(2)]?.accept : null;
    return Array.isArray(own) && own.length ? own : [lineOf(key)?.pt ?? ''];
  };

  // ---- speech: an exact pt-PT voice or none
  let voice = null; // set by onVoices below, once everything it redraws exists
  const speakBtn = (text, data) => {
    const b = btn(U('listen'), data, () => speak(text, voice, LANG), 'learn-btn learn-speak');
    b.hidden = !voice;
    return b;
  };

  // ---- the panel: the glossary card and the book
  let panelKind = null; // 'card' | 'book'
  let panelArg = null;
  let session = null; // { keys, i, shown }
  function showPanel(kind, arg, title) {
    // a new open, or another card or book: the shared sheet body keeps the
    // scrollTop of the sheet before it, which hid the word (hud-one-v1, Q9);
    // a redraw of the same card (a voice arrives) keeps the player's scroll
    const fresh = !hud || hud.openId !== 'learn' || panelKind !== kind || panelArg !== arg;
    panelKind = kind;
    panelArg = arg;
    panel.hidden = false;
    if (hud) {
      hud.open('learn', panel, { title, onClose: () => { panelKind = null; panel.hidden = true; session = null; } });
      if (fresh && panel.parentElement) panel.parentElement.scrollTop = 0;
    }
  }
  function hidePanel() {
    panelKind = null;
    session = null;
    panel.hidden = true;
    hud?.close('learn');
  }
  // under the HUD the sheet's × is the one close control (hud-one-v1, F12)
  const closeBtn = () => (hud ? null : btn(U('close'), 'panel-close', hidePanel, 'learn-btn learn-primary'));
  function openCard(id) {
    const g = entries[id];
    if (!g) return false;
    add('g:' + g.id);
    for (const p of g.phrases || []) add('p:' + p);
    const head = el('div', 'learn-word');
    head.append(el('span', 'learn-word-pt', g.line.pt), speakBtn(g.line.pt, 'speak'));
    const parts = [head, el('p', 'learn-gloss', G(g.line))];
    if (g.note) parts.push(el('p', 'learn-note', L(g.note)));
    for (const pid of g.phrases || []) {
      const p = phrases[pid];
      if (!p) continue;
      const row = el('div', 'learn-phrase');
      const txt = el('div', 'learn-phrase-text');
      txt.append(el('span', 'learn-phrase-pt', p.line.pt), el('span', 'learn-phrase-gloss', G(p.line)));
      row.append(txt, speakBtn(p.line.pt, 'speak-' + p.id));
      parts.push(row);
    }
    const close = closeBtn();
    if (close) {
      parts.push(el('div', 'learn-actions'));
      parts[parts.length - 1].append(close);
    }
    const f = footer(['g:' + id]);
    if (f) parts.push(f);
    panel.replaceChildren(...parts);
    showPanel('card', id, g.line.pt);
    return true;
  }
  function drawBook() {
    const n = store.dueCount(today());
    const parts = [el('h3', 'learn-title', U('book'))];
    const dueRow = el('p', 'learn-due-row');
    // data-learn="due" belongs to the book button's count (spec 3); this one has none
    const count = el('span', 'learn-count', String(n));
    dueRow.append(document.createTextNode(U('due') + ': '), count);
    parts.push(dueRow);
    const acts = el('div', 'learn-actions');
    if (n > 0) acts.append(btn(U('review'), 'review', startReview, 'learn-btn learn-primary'));
    else parts.push(el('p', 'learn-note', U('empty')));
    const close = closeBtn();
    if (close) acts.append(close);
    if (acts.children.length) parts.push(acts);
    const list = el('ul', 'learn-list');
    const items = store.list();
    for (const it of items) {
      const li = el('li', 'learn-item');
      li.append(el('span', 'learn-item-pt', lineOf(it.key)?.pt ?? it.key), el('span', 'learn-item-box', `${U('box')} ${it.box + 1}`));
      list.append(li);
    }
    if (list.children.length) parts.push(list);
    const f = footer(items.map((it) => it.key));
    if (f) parts.push(f);
    panel.replaceChildren(...parts);
  }
  function openBook() {
    session = null;
    refreshBook();
    drawBook();
    showPanel('book', null, U('book'));
  }
  function startReview() {
    session = { keys: store.due(today()), i: 0, shown: false };
    drawReview();
  }
  function drawReview() {
    if (!session) return;
    if (session.i >= session.keys.length) {
      const acts = el('div', 'learn-actions');
      const close = closeBtn();
      if (close) acts.append(close);
      panel.replaceChildren(el('h3', 'learn-title', U('book')), el('p', 'learn-note', U('review_done')), ...(close ? [acts] : []));
      const f = footer(session.keys);
      if (f) panel.append(f);
      session = null;
      refreshBook();
      return;
    }
    const key = session.keys[session.i];
    const line = lineOf(key);
    const card = el('div', 'learn-review');
    card.dataset.key = key;
    card.append(el('p', 'learn-gloss', G(line)));
    const hint = hintOf(key);
    if (hint) card.append(el('p', 'learn-note', L(hint)));
    const acts = el('div', 'learn-actions');
    if (!session.shown) {
      if (session.typing) card.append(typedForm(key, line));
      const toggle = btn(U('type_it'), 'type-toggle', () => { session.typing = !session.typing; drawReview(); }, 'learn-btn');
      toggle.setAttribute('aria-pressed', String(!!session.typing));
      acts.append(btn(U('show'), 'show', () => { session.shown = true; drawReview(); }, session.typing ? 'learn-btn' : 'learn-btn learn-primary'), toggle);
    } else {
      const shown = el('div', 'learn-word');
      shown.append(el('span', 'learn-word-pt', line?.pt ?? key), speakBtn(line?.pt ?? '', 'speak'));
      card.append(shown);
      const answer = (knew) => () => {
        store.answer(key, knew, today());
        session.i++;
        session.shown = false;
        drawReview();
      };
      acts.append(btn(U('knew'), 'knew', answer(true), 'learn-btn learn-primary'), btn(U('did_not'), 'did-not', answer(false)));
    }
    card.append(acts);
    panel.replaceChildren(el('h3', 'learn-title', U('book')), card);
    const f = footer([key]);
    if (f) panel.append(f);
    if (session.typing && !session.shown) card.querySelector('.learn-type-input')?.focus();
  }
  // the typed answer (spec B5): compare, score like "I knew it" / "I did not know",
  // and say why in the UI language. The feedback node exists before it has text,
  // so a screen reader announces the change.
  function typedForm(key, line) {
    const form = el('form', 'learn-type');
    form.noValidate = true;
    const label = el('label', 'learn-type-label', U('type_label'));
    const input = el('input', 'learn-type-input');
    input.id = 'learn-type-in';
    label.htmlFor = input.id;
    input.type = 'text';
    input.lang = 'pt-PT';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('autocapitalize', 'off');
    input.setAttribute('autocorrect', 'off');
    input.setAttribute('enterkeyhint', 'done');
    const keys = el('div', 'learn-type-keys');
    keys.setAttribute('role', 'group');
    keys.setAttribute('aria-label', U('type_chars'));
    for (const ch of ACCENT_KEYS) {
      const k = btn(ch, 'char-' + ch, () => {
        if (input.readOnly) return;
        const a = input.selectionStart ?? input.value.length, b = input.selectionEnd ?? a;
        input.setRangeText(ch, a, b, 'end');
        input.focus();
      }, 'learn-btn learn-key');
      k.addEventListener('mousedown', (e) => e.preventDefault()); // the input keeps focus
      keys.append(k);
    }
    const live = el('div', 'learn-type-live');
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');
    live.dataset.learn = 'feedback';
    const out = el('div', 'learn-type-out');
    const acts = el('div', 'learn-actions');
    const check = el('button', 'learn-btn learn-primary', U('type_check'));
    check.type = 'submit';
    check.dataset.learn = 'check';
    acts.append(check);
    let done = false;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (done) return;
      const res = compareAnswer(input.value, acceptOf(key));
      const fb = feedback(res, U);
      live.textContent = fb.text;
      live.className = 'learn-type-live ' + (res.kind === 'empty' ? '' : res.ok ? 'is-ok' : 'is-bad');
      live.dataset.result = res.kind === 'empty' ? 'empty' : res.ok ? 'right' : 'wrong';
      if (res.kind === 'empty') { input.focus(); return; }
      done = true;
      store.answer(key, res.ok, today());
      input.readOnly = true;
      keys.hidden = true;
      const outer = form.parentElement?.querySelector(':scope > .learn-actions');
      if (outer) outer.hidden = true; // the answer is in: no second one
      if (fb.diff) {
        const row = (label, words) => {
          const r = el('p', 'learn-diff-row');
          r.append(el('span', 'learn-diff-label', label + ': '));
          words.forEach((w, i) => { if (i) r.append(' '); r.append(el('span', w.ok ? 'learn-diff-ok' : 'learn-diff-bad', w.w)); });
          return r;
        };
        const diff = el('div', 'learn-diff');
        diff.dataset.learn = 'diff';
        diff.append(row(U('your_reply'), fb.diff.you), row(U('right_form'), fb.diff.right));
        out.append(diff);
      }
      if (fb.answer) {
        const shown = el('div', 'learn-word');
        shown.append(el('span', 'learn-word-pt', fb.answer), speakBtn(fb.answer, 'speak'));
        out.append(shown);
      }
      const next = btn(U('next'), 'next', () => { session.i++; session.shown = false; drawReview(); }, 'learn-btn learn-primary');
      check.replaceWith(next);
      next.focus();
    });
    form.append(label, input, keys, live, out, acts);
    return form;
  }
  // redraw the open panel (a voice arrived or went)
  function redraw() {
    if (disposed) return;
    if (session?.typing && !session.shown && panel.contains(document.activeElement)) return; // do not wipe a typed answer
    if (panelKind === 'card') openCard(panelArg);
    else if (panelKind === 'book') (session ? drawReview() : drawBook());
  }
  // the book's count: the legacy button, or the HUD menu item's label
  let shownDue = -1;
  function refreshBook() {
    const n = store.dueCount(today());
    if (n === shownDue) return;
    shownDue = n;
    dueEl.textContent = String(n);
    if (hud) {
      menuOff?.();
      menuOff = hud.menu.add({ id: 'learn-book', label: `${U('book')} · ${n}`, group: 'play', order: 20, icon: BOOK_ICON, modes: ['walk'], onPress: openBook });
    }
  }
  refreshBook();

  // ---- the errand at Dona Rosa (spec 4); its state per run
  let er = null; // { run, state, order, greet, choice, ctx }
  const mid = data.mission?.id;
  function open(person, ctx) {
    if (!er || er.run !== ctx.run) {
      const h = lisbonHour(now() ?? new Date());
      er = { run: ctx.run, state: 'choose', order: shuffle(E.choices), greet: greetFor(E.greet, h) || E.greet[0], choice: null, ctx };
    }
    er.ctx = ctx;
    drawErrand();
  }
  const sub = (line) => (language === 'pt' ? undefined : L(line));
  function cardOf(...nodes) {
    const c = el('div', 'learn-card');
    for (const n of nodes) if (n) c.append(n);
    const f = footer([]); // the errand shows only learn's own lines
    if (f) c.append(f);
    return c.childNodes.length ? c : null;
  }
  function fixRows(err) {
    const fix = el('div', 'learn-fix');
    const r1 = el('div', 'learn-fix-row'), r2 = el('div', 'learn-fix-row');
    r1.append(el('span', 'learn-fix-label', U('your_reply')), el('s', 'learn-fix-wrong', err.wrong));
    r2.append(el('span', 'learn-fix-label', U('right_form')), el('b', 'learn-fix-right', err.right));
    fix.append(r1, r2);
    return fix;
  }
  function pick(c) {
    store.tryKind(c.kind, mid);
    if (c.phrase) add('p:' + c.phrase);
    if (c.reply_phrase) add('p:' + c.reply_phrase);
    if (c.kind === 'right' && er.greet?.phrase) add('p:' + er.greet.phrase);
    er.choice = c;
    er.state = c.kind === 'right' ? 'right' : 'wrong';
    drawErrand();
  }
  function drawErrand() {
    if (!er?.ctx) return;
    const { ctx } = er;
    const c = er.choice;
    if (er.state === 'choose') {
      ctx.show({ text: er.greet.line.pt, sub: sub(er.greet.line), card: cardOf(), actions: er.order.map((ch) => ({ label: ch.say.pt, data: 'choice-' + ch.kind, onClick: () => pick(ch) })) });
    } else if (er.state === 'wrong') {
      const note = el('p', 'learn-note', L(c.note));
      const err = c.kind === 'error' ? c.say.deliberate_error : null;
      ctx.show({ text: c.reply.pt, sub: sub(c.reply), card: cardOf(note, err && fixRows(err)), actions: [{ label: U('try_again'), primary: true, data: 'try-again', onClick: () => { er.state = 'choose'; er.choice = null; drawErrand(); } }] });
    } else if (er.state === 'right') {
      ctx.show({ text: c.reply.pt, sub: sub(c.reply), card: cardOf(el('p', 'learn-note', L(c.note))), actions: E.thanks.map((th) => ({ label: th.say.pt, data: th.id, onClick: () => { add('p:' + th.phrase); er.state = 'farewell'; drawErrand(); } })) });
    } else if (er.state === 'farewell') {
      add('p:' + E.farewell.phrase);
      ctx.show({ text: E.farewell.line.pt, sub: sub(E.farewell.line), card: cardOf(el('p', 'learn-note', L(E.thanks_note))), actions: [{ label: U('close'), primary: true, data: 'close', onClick: () => ctx.done() }] });
    }
  }
  function pass() {
    store.pass(mid);
  }

  // ---- the glossary scan and the chip
  let current = null; // the picked candidate
  let drawn = [];
  let scanT = SCAN_S;
  const drawnOf = (built) => (built?.layers ? built.layers.filter((l) => l.mesh?.visible).map((l) => l.type) : []);
  function candidates() {
    const built = street();
    drawn = drawnOf(built);
    return buildCandidates({ glossary, built, drawn: new Set(drawn), landmarks: landmarks(), pos: walk.position });
  }
  const shown = (n) => !!n && !n.hidden && n.isConnected;
  function scan() {
    const riding = walk.riding;
    current = riding ? null : pickNearest(candidates(), walk.position);
    const g = current && entries[current.id];
    if (hud) {
      if (g) hud.action.set({ id: 'learn-look', label: t('Смотреть'), name: gate.mark ? '' : g.line.pt, kbd: 'L', priority: 10, sheet: 'learn', dist: Math.round(current.d * 10) / 10, onPress: () => current && openCard(current.id) });
      else hud.action.clear('learn-look');
      return;
    }
    // the chip only when no other bottom-centre prompt shows
    const place = document.querySelector('.walk-place');
    const show = !!g && !shown(smPrompt) && !shown(smDialog) && !shown(place);
    if (show) {
      const text = coarse.matches ? g.line.pt : `L · ${g.line.pt}`;
      if (chip.textContent !== text) chip.textContent = text;
    }
    chip.hidden = !show;
  }

  // ---- keys (no HUD): L opens the card while the chip shows; Escape closes the panel
  const onKey = (e) => {
    if (disposed || !walk.active) return;
    if (e.code === 'Escape' && !panel.hidden) {
      e.preventDefault();
      e.stopPropagation();
      hidePanel();
      return;
    }
    if (e.code !== 'KeyL' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target?.closest?.('input, textarea, select, [contenteditable]')) return;
    if (shown(smDialog) || chip.hidden || !current) return;
    e.preventDefault();
    openCard(current.id);
  };
  if (!hud) window.addEventListener('keydown', onKey, true);

  function dispose() {
    if (disposed) return;
    disposed = true;
    try { detach?.(); } catch { /* the missions' own fault */ }
    detach = null;
    if (!hud) window.removeEventListener('keydown', onKey, true);
    for (const off of offs.splice(0)) try { off(); } catch { /* gone */ }
    if (hud) {
      hud.close('learn');
      hud.action.clear('learn-look');
      menuOff?.();
      hud.menu.note('learn', null);
    }
    badge.remove();
    root.remove();
    if (debug.learn === dbg) debug.learn = null;
  }

  function update(dt) {
    if (disposed) return;
    if (!walk.active) {
      root.hidden = true;
      return;
    }
    root.hidden = false;
    // a mission dialogue takes the place of the panel (the HUD sheet does this by itself)
    if (!hud && !panel.hidden && shown(smDialog)) hidePanel();
    scanT += dt;
    if (scanT >= SCAN_S) {
      scanT = 0;
      scan();
      refreshBook(); // the day may have turned
    }
  }

  // pull the festas words into the store; redraw an open book (refreshBook
  // returns early when the due count is unchanged, and a fed card is due tomorrow)
  function syncWords() {
    if (disposed) return;
    if (feedWords({ words: festasWords?.() ?? [], known, fed, store, ptKeys, today: today() })) {
      refreshBook();
      if (panelKind === 'book' && !session) drawBook();
    }
    markNote();
  }
  // openBook answers true when it opened the book, false once the part is disposed
  const api = { update, dispose, syncWords, openBook: () => !disposed && (openBook(), true) };
  let dbg = null;
  try {
    offs.push(onVoices((vs) => {
      voice = pickVoice(vs, LANG);
      redraw();
    }));
    // the mission lines the player reads carry the review mark (hud-one-v1
    // D7). Under the HUD only: without it the legacy badge stays, and the
    // page without ?hud=2 does not change
    const m = structuredClone(data.mission);
    for (const line of [m.ask, m.done]) line.voice = line.pt;
    if (hud && gate.mark) for (const f of ['title', 'goal', 'ask', 'done', 'dropped'])
      for (const k of ['pt', 'en', 'ru']) if (typeof m[f]?.[k] === 'string') m[f][k] += ' · ' + data.ui.badge_unreviewed[k];
    detach = missions.addExtra(m, { open, pass }, () => dispose());
    debug.learn = dbg = {
      get state() {
        return { gate: 'start', mark: gate.mark, voice: voice?.lang ?? null, items: store.list().length, due: store.dueCount(today()), drawn: [...drawn] };
      },
      lookup: (id) => openCard(id),
      candidates: (radiusM) => byDistance(candidates(), walk.position).filter((c) => c.d <= radiusM).map(({ id, kind, type, x, z, d }) => ({ id, kind, type, x, z, d })),
      dayNo,
      store: () => store.data(),
      openBook,
    };
    syncWords(); // backfill: words found before, also while learn was off (calls markNote)
  } catch (e) {
    dispose();
    throw e;
  }
  return api;
}
