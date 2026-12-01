// The Caderneta (docs/specs/play-mobile-v2.md 3.7, 6.5): one book for every
// save on this device, in walk mode (HUD menu) and map mode (tools sheet).
// Sections: Festas (sets, finds, the set quiz), Tradições (cards), Missões,
// Percursos, Azulejo, Palavras, Esta semana. A lazy chunk, loaded only under ?festas=1.
// It reads every save on each open and writes only quiz results, through
// festas-store.js. Scores of different modes are never added together.
import { t, language } from './i18n.js';import { store } from './festas-store.js';
import { cadernetaModel, stampQuiz, quizOrder, lisbonDay, FINDS_PER_SET } from './festas-core.js';
import { MISSIONS, MISSIONS_SAVE } from './street-missions-data.js';
import { createQuestProgress, questSummary } from './quest-progress.js';
import { createGameProgress } from './game-progress.js';
import { onVoices, pickVoice, speak } from './speech.js';
import { versioned } from './version.js';
import './caderneta.css';

// Braga's data dir is data/ (festas are Braga only); no data.js or city.js
// import, which would move city.js into the main entry (spec 11.4)
const QUEST_URL = `${import.meta.env.BASE_URL}data/quest.json`;
const SECTIONS = ['festas', 'traditions', 'missions', 'routes', 'azulejo', 'words', 'week'];
const SEP = ' · ';
// a line in the UI language; ru may be empty (then en)
const L = (l) => (l ? (l[language] || l.en || '') : '');
// the gloss language: en in a pt UI (10.1)
const G = (l) => (l ? (language === 'ru' ? l.ru || l.en : l.en) || '' : '');
const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
const host = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

const BOOK_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 2.5h7.5a2 2 0 0 1 2 2v9H5a2 2 0 0 1-2-2z" /><path d="M3 11.5a2 2 0 0 1 2-2h7.5" /><circle cx="7.8" cy="5.6" r="1.4" /></svg>';

export function installCaderneta({ hud, city, mountTool, docLoad, now = () => new Date(), onEvent = () => {}, openPhraseBook = () => {}, hasPhraseBook = () => false }) {
  let voice = null;
  const offVoices = onVoices((vs) => { voice = pickVoice(vs, 'pt-PT'); });
  let questLoad = null;
  const loadQuest = () => (questLoad ??= fetch(versioned(QUEST_URL))
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null));
  let last = null;
  let gen = 0;

  // ---- entry points: the HUD menu in walk mode, the tools sheet in map mode
  const offMenu = hud.menu.add({ id: 'caderneta', label: t('Кадернета'), group: 'play', order: 10, icon: BOOK_SVG, modes: ['walk'], onPress: () => { open(); } });
  // the festas review mark (hud-one-v1, Review mark): one menu note
  Promise.resolve(docLoad).then((d) => {
    if (d?.mark) hud.menu.note('festas', t('Предпросмотр: часть текстов не проверена'));
  }).catch(() => {});
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'tool mode-btn';
  btn.id = 'caderneta-toggle';
  btn.title = t('Кадернета');
  btn.innerHTML = `${BOOK_SVG}<span class="mode-label"></span>`;
  btn.querySelector('.mode-label').textContent = t('Кадернета');
  mountTool(btn, 'modes', { closes: true });
  btn.addEventListener('click', () => { open(); });

  function readMissions() {
    try {
      const o = JSON.parse(localStorage.getItem(MISSIONS_SAVE) || '{}');
      return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
    } catch {
      return {};
    }
  }

  // docs, saves and the model, with no render and no hud call (the Mochila reads it too)
  async function load() {
    const [{ doc, mark }, quest] = await Promise.all([
      Promise.resolve(docLoad).then((d) => d || { doc: null, mark: false }).catch(() => ({ doc: null, mark: false })),
      loadQuest(),
    ]);
    const ymd = lisbonDay(now()).ymd; // the wall clock, never the scene clock (6.6)
    // a new quest and game reader each time: both cache their first read
    const qp = quest ? createQuestProgress(city, quest.legacy?.v2) : null;
    const routes = qp && Array.isArray(quest.routes) ? quest.routes.map((r) => ({ id: r.id, title: r.title, summary: questSummary(r.stops || [], qp.route(r.id)) })) : [];
    const model = cadernetaModel({ doc, save: store.read(), missions: MISSIONS, missionSave: readMissions(), routes, game: createGameProgress(city).state, ymd });
    return { doc, mark, model, routes, ymd };
  }
  // the model alone; null on a throw, so it never rejects. It leaves gen and last alone
  const buildModel = async () => { try { return (await load()).model; } catch { return null; } };

  async function open(section = null, id = null) {
    const my = ++gen;
    const r = await load();
    if (my !== gen) return; // a newer open won
    const { doc, mark, model, routes, ymd } = r;
    last = model;
    const body = render({ doc, mark, model, routes, ymd });
    hud.open('caderneta', body, { height: 'full', title: t('Кадернета'), focus: true });
    if (section && SECTIONS.includes(section)) {
      const sec = body.querySelector(`.cad-sec[data-sec="${section}"]`);
      const row = id ? sec?.querySelector(`.cad-row[data-id="${CSS.escape(id)}"]`) : null;
      if (row && row.getAttribute('aria-expanded') === 'false') row.click();
      (row || sec)?.scrollIntoView({ block: 'start' });
    }
  }

  // ---- the body
  function render({ doc, mark, model, routes, ymd }) {
    const root = el('div', 'cad');
    const sec = (name, title) => {
      const s = el('section', 'cad-sec');
      s.dataset.sec = name;
      s.append(el('h3', 'cad-h', title));
      root.append(s);
      return s;
    };
    // one footer per sheet (hud-one-v1, Review mark), at the end of the body
    const foot = (s) => { if (mark && doc) s.append(el('p', 'fc-foot hud-foot', t('Текст ещё не проверен носителем языка'))); };
    // an expanding row: button.cad-row[aria-expanded] and its div.cad-detail
    let n = 0;
    const row = (s, id, text, fillDetail) => {
      const b = el('button', 'cad-row', text);
      b.type = 'button';
      b.dataset.id = id;
      const d = el('div', 'cad-detail');
      d.id = `cad-d-${++n}`;
      d.hidden = true;
      b.setAttribute('aria-expanded', 'false');
      b.setAttribute('aria-controls', d.id);
      let built = false;
      b.addEventListener('click', () => {
        const openNow = b.getAttribute('aria-expanded') !== 'true';
        if (openNow && !built) { fillDetail(d); built = true; }
        b.setAttribute('aria-expanded', String(openNow));
        d.hidden = !openNow;
      });
      s.append(b, d);
      return b;
    };
    const line = (s, text) => s.append(el('p', 'cad-line', text));
    const source = (d, id) => {
      const src = doc.sources.find((x) => x.id === id);
      if (!src) return;
      const p = el('p', 'cad-src');
      p.append(document.createTextNode(`${t('Источник')}: `));
      const a = el('a', null, host(src.url));
      a.href = src.url;
      a.target = '_blank';
      a.rel = 'noopener';
      p.append(a);
      d.append(p);
    };
    const listen = (d, ...texts) => {
      if (!voice) return;
      const b = el('button', 'cad-btn fc-listen', t('Послушать'));
      b.type = 'button';
      // the pt word, then the pt sentence, in one utterance
      b.addEventListener('click', () => { speak(texts.filter(Boolean).join('. '), voice, 'pt-PT'); });
      d.append(b);
    };
    // pt first, then the gloss language (en in a pt UI, 10.1)
    const ptLine = (d, l, cls) => {
      d.append(el('p', `${cls} cad-pt`, l.pt));
      d.append(el('p', `${cls} cad-gl`, G(l)));
    };

    if (doc && model.festas) {
      // 1. Festas
      const s = sec('festas', t('Праздники'));
      for (const m of model.festas) {
        const set = doc.sets.find((x) => x.id === m.set);
        const parts = [`${L(set.title)} · ${m.found}/${FINDS_PER_SET}`, ...m.stamps.map((y) => fill(t('Штамп {year}'), { year: y }))];
        if (m.quiz) parts.push(m.quiz === 'gold' ? t('Золотой штамп') : t('Штамп'));
        row(s, m.set, parts.join(SEP), (d) => {
          for (const f of set.finds) {
            const found = m.finds.find((x) => x.id === f.id)?.found;
            const c = el('div', 'cad-find');
            if (found) {
              c.append(el('p', 'fc-word', `${f.word.pt}${SEP}${G(f.word)}`));
              ptLine(c, f.sentence, 'fc-text');
              source(c, f.source);
              listen(c, f.word.pt, f.sentence.pt);
            } else {
              c.classList.add('is-unfound');
              c.append(el('p', 'fc-word', '—'), el('p', 'fc-text', '—'));
            }
            d.append(c);
          }
          if (m.found >= FINDS_PER_SET && set.quiz) d.append(quizView(doc, set, ymd));
        });
      }
      // 2. Tradições
      const tr = sec('traditions', t('Традиции'));
      for (const c of model.traditions) {
        const card = doc.sets.find((x) => x.id === c.set).cards.find((x) => x.id === c.id);
        row(tr, c.id, L(card.title), (d) => {
          ptLine(d, card.text, 'fc-text');
          source(d, card.source);
          listen(d, card.title.pt, card.text.pt);
        });
      }
    }
    // 3. Missões
    const ms = sec('missions', t('Миссии'));
    for (const m of model.missions) {
      const def = MISSIONS.find((x) => x.id === m.id);
      line(ms, `${L(def.title)}${SEP}${m.best == null ? '—' : fill(t('Рекорд: {n}'), { n: m.best })}`);
    }
    // 4. Percursos
    const rs = sec('routes', t('Маршруты'));
    if (!model.routes.length) line(rs, '—');
    for (const r of model.routes) {
      const title = routes.find((x) => x.id === r.id)?.title;
      line(rs, [L(title) || r.id, `${r.done}/${r.total}`, fill(t('Золото: {n}'), { n: r.gold })].join(SEP));
    }
    // 5. Azulejo
    const az = sec('azulejo', t('Азулежу'));
    line(az, `${fill(t('Найдено: {n}'), { n: model.azulejo.found })}${SEP}${fill(t('Рекорд: {n}'), { n: model.azulejo.best })}`);
    // 6. Palavras
    if (doc && model.words) {
      const ws = sec('words', t('Слова'));
      if (!model.words.length) line(ws, '—');
      for (const id of model.words) {
        let w;
        if (id.includes('/')) {
          const [sid, fid] = id.split('/');
          w = doc.sets.find((x) => x.id === sid)?.finds.find((x) => x.id === fid)?.word;
        } else w = doc.words.find((x) => x.id === id)?.word;
        if (w) line(ws, `${w.pt}${SEP}${G(w)}`);
      }
      // the phrase book (walk mode, learn loaded): a sibling of the lines
      if (hasPhraseBook()) {
        const b = el('button', 'cad-btn cad-phrasebook', t('Разговорник'));
        b.type = 'button';
        b.addEventListener('click', () => { openPhraseBook(); });
        ws.append(b);
      }
    }
    // 7. Esta semana: today's task ("✓ " when done) or "—", then the count
    if (doc && model.week) {
      const wk = sec('week', t('Эта неделя'));
      const td = model.week.today;
      const e = td && doc.daily.find((x) => x.id === td.id);
      line(wk, e ? `${td.done ? '✓ ' : ''}${L(e.line)}` : '—');
      line(wk, fill(t('Дней на этой неделе: {n}'), { n: model.week.days }));
    }
    foot(root);
    return root;
  }

  // ---- the set quiz (3.4): options in quizOrder, one button[data-token] each
  function quizView(doc, set, ymd) {
    const quiz = set.quiz;
    const box = el('div', 'cad-quiz');
    box.append(el('p', 'cad-q cad-pt', quiz.question.pt));
    if (language !== 'pt') box.append(el('p', 'cad-q cad-gl', L(quiz.question)));
    const opts = el('div', 'quest-options');
    const status = el('p', 'cad-status');
    status.setAttribute('role', 'status');
    const btns = [];
    const paint = () => {
      const q = store.read().quiz[quiz.id] || { tries: [], stamp: null };
      for (const b of btns) {
        const tok = b.dataset.token;
        const tried = q.tries.includes(tok);
        b.disabled = !!q.stamp || tried;
        b.classList.toggle('is-right', !!q.stamp && tok === quiz.answer);
        b.classList.toggle('is-tried', tried && tok !== quiz.answer);
      }
      return q;
    };
    const done = (stamp) => {
      status.textContent = stamp === 'gold' ? t('Золотой штамп') : t('Штамп');
      const src = doc.sources.find((x) => x.id === quiz.source);
      if (src) {
        status.append(document.createTextNode(`${SEP}${t('Источник')}: `));
        const a = el('a', null, host(src.url));
        a.href = src.url;
        a.target = '_blank';
        a.rel = 'noopener';
        status.append(a);
      }
    };
    for (const tok of quizOrder(quiz, ymd)) {
      const o = quiz.options.find((x) => x.token === tok);
      const b = el('button', 'quest-option');
      b.type = 'button';
      b.dataset.token = tok;
      b.append(el('span', 'quest-option-text cad-pt', o.text.pt));
      if (language !== 'pt') b.append(el('span', 'quest-option-sub', L(o.text)));
      b.addEventListener('click', () => {
        const res = store.update((s) => stampQuiz(s, quiz, tok));
        const q = paint();
        if (res === 'wrong') status.textContent = t('Пока нет. Попробуйте другой ответ.');
        else if (res === 'gold' || res === 'plain') {
          done(res);
          onEvent('festa_set_done', { set: set.id, attempt: q.tries.length, type: res });
        }
      });
      btns.push(b);
      opts.append(b);
    }
    box.append(opts, status);
    const q = paint();
    if (q.stamp) done(q.stamp);
    return box;
  }

  return {
    open,
    model: () => last,
    buildModel,
    dispose() {
      offMenu();
      hud.menu.note('festas', null);
      offVoices();
      btn.remove();
      if (hud.openId === 'caderneta') hud.close('caderneta');
    },
  };
}
