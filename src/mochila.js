// The Mochila sheet (docs/specs/play-mobile-v3-phase-3.md): one HUD sheet that shows
// every collection and an empty slot for each thing still to find. A lazy chunk,
// loaded only under ?play3=mochila. It reads the saves and writes none.
import { t, language, locale } from './i18n.js';
import { loadPhoto } from './net-adapt.js';
import { onVoices, pickVoice, speak } from './speech.js';
import { mochilaModel } from './mochila-core.js';
import { store, setVisitGuard } from './mochila-store.js';
import { GLYPHS, glyphFor, BAG_SVG } from './mochila-icons.js';
import './mochila.css';

const SECTIONS = ['books', 'souvenirs', 'finds', 'stamps', 'postcards', 'friends', 'words', 'badges'];
const TITLES = { books: 'Книги', souvenirs: 'Сувениры', finds: 'Находки', stamps: 'Штампы', postcards: 'Открытки', friends: 'Друзья', words: 'Слова', badges: 'Значки' };
const STAND_IN = { total: 0, have: 0, due: 0, byCat: {}, errands: {} };
const SVG = 'http://www.w3.org/2000/svg';
const L = (l) => (l ? (l[language] || l.en || '') : '');
const G = (l) => (l ? (language === 'ru' ? l.ru || l.en : l.en) || '' : '');
const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
const host = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
const secure = (url) => { try { return new URL(url).protocol === 'https:'; } catch { return false; } };
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

export function installMochila({
  hud, mountTool, doc, mark, festasDoc, caderneta, landmarks, getLearn, goMap, assetUrl, isVisit, onEvent, petsDoc = null, getPark = async () => null,
}) {
  setVisitGuard(isVisit);
  let voice = null, model = null, park = null, busy = false, disposed = false;
  const offVoices = onVoices((vs) => { voice = pickVoice(vs, 'pt-PT'); });
  const offMenu = hud.menu.add({ id: 'mochila', label: t('Рюкзак'), icon: BAG_SVG, group: 'play', order: 5, kbd: 'B', modes: ['walk'], onPress: () => { open(); } });
  const btn = el('button', 'tool mode-btn');
  btn.type = 'button';
  btn.id = 'mochila-toggle';
  btn.title = t('Рюкзак');
  btn.innerHTML = `${BAG_SVG}<span class="mode-label"></span>`;
  btn.querySelector('.mode-label').textContent = t('Рюкзак');
  mountTool(btn, 'modes', { closes: true });
  btn.addEventListener('click', () => { open(); });
  const walkBtn = el('button', 'hud-bag');
  walkBtn.type = 'button';
  walkBtn.dataset.hudMode = 'walk';
  walkBtn.title = t('Рюкзак');
  walkBtn.setAttribute('aria-label', t('Рюкзак'));
  walkBtn.innerHTML = BAG_SVG;
  walkBtn.addEventListener('click', () => { if (hud.openId === 'mochila') hud.close('mochila'); else open(); });
  hud.slot('tr').prepend(walkBtn);

  const canBook = () => hud.mode === 'walk' && typeof getLearn()?.openBook === 'function';
  const landmark = (id) => landmarks.find((l) => l.id === id);
  const festasFind = (set, id) => festasDoc?.sets.find((s) => s.id === set)?.finds.find((f) => f.id === id);

  function icon(id) {
    if (!doc.icons.includes(id)) return glyph(id);
    const img = el('img', 'mo-ic');
    img.width = img.height = 40;
    img.alt = '';
    img.decoding = 'async';
    img.addEventListener('error', () => img.replaceWith(glyph(id)), { once: true });
    img.src = `${assetUrl('assets/mochila/' + id + '.webp')}?v=${doc.icon_v}`;
    return img;
  }
  function glyph(id) {
    const s = document.createElementNS(SVG, 'svg'), p = document.createElementNS(SVG, 'path');
    s.setAttribute('class', 'mo-ic');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    for (const [k, v] of Object.entries({ fill: 'none', stroke: 'currentColor', 'stroke-width': 1.75, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) s.setAttribute(k, v);
    p.setAttribute('d', GLYPHS[glyphFor(id)]);
    s.append(p);
    return s;
  }
  const dateText = (ymd) => new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(Math.floor(ymd / 10000), Math.floor(ymd / 100) % 100 - 1, ymd % 100)));
  const link = (d, url, text) => {
    if (!secure(url)) return;
    const a = el('a', 'mo-src', text);
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener';
    d.append(a);
  };
  const sourceLink = (d, sources, id) => { const u = id && sources?.find((x) => x.id === id)?.url; if (u) link(d, u, host(u)); };
  const say = (d, ...texts) => {
    if (!voice) return;
    const b = el('button', 'mo-say', t('Послушать'));
    b.type = 'button';
    b.addEventListener('click', () => { speak(texts.filter(Boolean).join('. '), voice, 'pt-PT'); });
    d.append(b);
  };

  function render() {
    const root = el('div', 'mo');
    if (isVisit()) root.append(el('p', 'mo-visit', L(doc.ui.visit_line)));
    // one detail shows at a time, over the whole sheet
    const reset = () => {
      for (const x of root.querySelectorAll('.mo-detail')) x.replaceChildren();
      for (const x of root.querySelectorAll('.mo-slot[aria-pressed]')) x.setAttribute('aria-pressed', 'false');
    };
    const ui = doc.ui, empty = L(ui.empty);
    const section = (id, count, title = t(TITLES[id])) => {
      const s = el('section', 'mo-sec'), h = el('h3', 'mo-h', null);
      s.dataset.sec = id;
      h.append(el('span', 'mo-title', title));
      if (count) h.append(el('span', 'mo-count', fill(t('{have} из {total}'), count)));
      const d = el('div', 'mo-detail');
      d.setAttribute('role', 'status');
      s.append(h);
      root.append(s);
      return { s, d, grid: (cls) => { const u = el('ul', 'mo-grid' + (cls ? ' ' + cls : '')); s.append(u); return u; } };
    };
    // a slot: the first press shows its detail, a second press clears it
    const slot = (sec, ul, { id, ic, held, name, cap, n, fillDetail }) => {
      const li = el('li'), b = el('button', 'mo-slot' + (held ? '' : ' is-empty'));
      b.type = 'button';
      b.dataset.id = id;
      b.setAttribute('aria-label', held ? name : `${name} · ${empty}`);
      if (fillDetail) {
        b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', () => {
          const was = b.getAttribute('aria-pressed') === 'true';
          reset();
          if (was) return;
          b.setAttribute('aria-pressed', 'true');
          fillDetail(sec.d);
        });
      }
      b.append(icon(ic));
      if (n > 1) b.append(el('span', 'mo-n', String(n)));
      if (cap) b.append(el('span', 'mo-cap', cap));
      li.append(b);
      ul.append(li);
      return b;
    };
    const reason = (d, text) => { reset(); d.append(el('p', 'mo-reason', text)); };
    const tr = (d, ...ls) => { if (language !== 'pt') d.append(el('p', 'mo-tr', ls.map(G).filter(Boolean).join(' · '))); };
    const book = (id) => model.books.find((b) => b.id === id);
    const bookIcon = (id) => doc.books.find((b) => b.id === id)?.icon;
    const openLearn = (sec) => { if (!getLearn()?.openBook?.()) reason(sec.d, L(ui.no_learn)); };

    // 1. Livros
    {
      const sec = section('books'), ul = sec.grid('mo-books');
      const defs = {
        caderneta: { cap: t('Кадернета'), label: ui.open_caderneta, off: !book('caderneta')?.avail, why: ui.no_caderneta, go: () => caderneta.open() },
        guia: { cap: L(ui.open_book), label: ui.open_book, off: !(book('guia')?.avail && canBook()), why: ui.no_learn, go: () => openLearn(sec) },
        mapa: { cap: t('Карта'), label: ui.open_map, off: false, go: () => goMap() },
      };
      for (const { id } of model.books) {
        if (id === 'mapa' && hud.mode === 'map') continue;
        const x = defs[id];
        const b = slot(sec, ul, { id, ic: bookIcon(id), held: true, name: x.cap, cap: x.cap });
        b.classList.add('mo-book');
        b.title = L(x.label);
        if (x.off) b.setAttribute('aria-disabled', 'true');
        b.addEventListener('click', () => { if (x.off) reason(sec.d, L(x.why)); else x.go(); });
      }
      sec.s.append(sec.d);
    }
    // 2. Lembranças
    {
      const have = model.items.filter((i) => i.have).length, sec = section('souvenirs', { have, total: model.items.length }), ul = sec.grid();
      for (const it of model.items) {
        const row = doc.items.find((x) => x.id === it.id);
        slot(sec, ul, {
          id: it.id, ic: row.icon, held: it.have, name: row.word.pt, n: it.n,
          fillDetail: (d) => {
            if (!it.have) { d.append(el('p', 'mo-empty', empty), el('p', 'mo-hint', L(row.hint))); return; }
            d.append(el('p', 'mo-word', row.word.pt), el('p', 'mo-gloss', L(row.gloss)), el('p', 'mo-sent', row.sentence.pt));
            tr(d, row.sentence);
            if (it.years.length) d.append(el('p', 'mo-years', fill(L(ui.years), { list: it.years.join(', ') })));
            sourceLink(d, doc.sources, row.source);
            say(d, row.word.pt, row.sentence.pt);
          },
        });
      }
      sec.s.append(sec.d);
    }
    if (park) {
      const { gifts, ui: parkUi } = park.doc, held = park.save.gifts;
      const sec = section('park', { have: gifts.filter((g) => held[g.id]).length, total: gifts.length }, L(parkUi.title)), ul = sec.grid();
      for (const g of gifts) {
        slot(sec, ul, {
          id: g.id, ic: `park-${g.id}`, held: !!held[g.id], name: g.word.pt,
          fillDetail: (d) => {
            if (!held[g.id]) { d.append(el('p', 'mo-empty', empty), el('p', 'mo-hint', L(g.hint))); return; }
            d.append(el('p', 'mo-word', g.word.pt), el('p', 'mo-sent', g.sentence.pt));
            tr(d, g.word, g.sentence);
            d.append(el('p', 'mo-date', dateText(held[g.id])));
            say(d, g.word.pt, g.sentence.pt);
          },
        });
      }
      sec.s.append(sec.d);
    }
    // 3. Achados
    {
      const have = model.finds.filter((f) => f.have).length, sec = section('finds', { have, total: model.finds.length }), ul = sec.grid();
      for (const f of model.finds) {
        const key = `${f.set}/${f.id}`, row = festasFind(f.set, f.id);
        slot(sec, ul, {
          id: key, ic: doc.finds.find((x) => x.key === key)?.icon || 'find', held: f.have, name: row?.word.pt || key,
          fillDetail: (d) => {
            if (!f.have || !row) {
              d.append(el('p', 'mo-empty', empty));
              const place = landmark(row?.anchor)?.name;
              if (place) d.append(el('p', 'mo-where', fill(L(ui.where), { place })));
              return;
            }
            d.append(el('p', 'mo-word', row.word.pt), el('p', 'mo-sent', row.sentence.pt));
            tr(d, row.word, row.sentence);
            sourceLink(d, festasDoc.sources, row.source);
          },
        });
      }
      sec.s.append(sec.d);
    }
    // 4. Carimbos
    if (model.stamps) {
      const sec = section('stamps'), ul = sec.grid(), st = model.stamps;
      const add = (id, ic, held, text, value) => slot(sec, ul, {
        id, ic, held, name: text.replace('{v}', value),
        fillDetail: (d) => d.append(el('p', 'mo-line', text.replace('{v}', held ? value : '—'))),
      });
      for (const s of st.sets) {
        const title = L(festasDoc?.sets.find((x) => x.id === s.set)?.title) || s.set;
        add(`${s.set}:quiz`, 'stamp', s.quiz !== null, `${title} · {v}`, s.quiz === 'gold' ? t('Золотой штамп') : t('Штамп'));
        for (const y of s.years) add(`${s.set}:${y}`, 'stamp', true, '{v}', fill(t('Штамп {year}'), { year: y }));
      }
      for (const r of st.routes) add(`route:${r.id}`, 'stamp', r.gold > 0, `${r.done}/${r.total} · ${fill(t('Золото: {n}'), { n: '{v}' })}`, r.gold);
      add('shards', 'azulejo', st.shards > 0, fill(t('Найдено: {n}'), { n: '{v}' }), st.shards);
      sec.s.append(sec.d);
    }
    // 5. Postais
    {
      const places = model.places, sight = (id) => doc.sights.find((s) => s.id === id);
      const sec = section('postcards', { have: places.filter((p) => p.have).length, total: places.length }), ul = sec.grid();
      for (const p of places) {
        const lm = landmark(p.id), name = lm?.name || L(sight(p.id)?.name) || p.id;
        slot(sec, ul, {
          id: p.id, ic: 'postcard', held: p.have, name,
          fillDetail: (d) => {
            d.append(el('p', 'mo-word', name));
            if (!p.have) return;
            if (p.ymd) d.append(el('p', 'mo-date', dateText(p.ymd)));
            if (!lm) { sourceLink(d, doc.sources, sight(p.id)?.source); return; }
            if (!lm.image) return;
            const fig = el('figure', 'mo-photo'), img = el('img'), cap = el('figcaption'), c = lm.image_credit || {};
            img.alt = '';
            img.width = 240;
            img.loading = 'lazy';
            loadPhoto(img, assetUrl(lm.image), { host: fig, quiet: true, label: t('Загрузить фото') });
            cap.append(document.createTextNode(c.author ? `${c.author} · ` : ''));
            if (secure(c.source_url)) { const a = el('a', 'mo-src', c.license); a.href = c.source_url; a.target = '_blank'; a.rel = 'noopener'; cap.append(a); } else cap.append(document.createTextNode(c.license || ''));
            fig.append(img, cap);
            d.append(fig);
          },
        });
      }
      sec.s.append(sec.d);
    }
    // 6. Amigos: Phase 6 shows the unmet tiles only; the met look is Phase 7
    if (model.friends.length) {
      const sec = section('friends', { have: model.friends.filter((f) => f.met).length, total: model.friends.length }), ul = sec.grid();
      const speciesOf = (id) => petsDoc.breeds.find((b) => b.id === petsDoc.residents.find((x) => x.id === id).breed).species;
      const petLine = (row, n) => (row?.[language] ?? row?.en ?? '').replace('{n}', String(n));
      for (const f of model.friends) {
        const name = petsDoc.residents.find((x) => x.id === f.id)?.name ?? t(TITLES.friends);
        slot(sec, ul, {
          id: f.id, ic: speciesOf(f.id), held: f.met, name: f.met ? name : t(TITLES.friends), cap: f.met ? `♥ ${f.level}` : '?',
          fillDetail: (d) => {
            if (!f.met) return d.append(el('p', 'mo-empty', empty));
            d.append(el('p', 'mo-pet-level', petLine(petsDoc.ui?.level, f.level)), el('p', 'mo-pet-days', petLine(petsDoc.ui?.days, f.d)));
          },
        });
      }
      sec.s.append(sec.d);
    }
    // 7. Palavras
    {
      const sec = section('words');
      if (canBook()) {
        const b = el('button', 'mo-learn', L(ui.open_book));
        b.type = 'button';
        b.addEventListener('click', () => openLearn(sec));
        sec.s.append(b);
      } else sec.s.append(el('p', 'mo-nolearn', L(ui.no_learn)));
      sec.s.append(sec.d);
    }
    // 8. Emblemas
    {
      const fams = new Set(model.badges.filter((b) => b.have).map((b) => b.family)), sec = section('badges', { have: fams.size, total: doc.badges.length }), ul = sec.grid('mo-badges');
      for (const b of model.badges) {
        const row = doc.badges.find((x) => x.id === b.family), raw = L(row.title);
        const title = b.year == null ? raw.replace(' {year}', '') : fill(raw, { year: b.year });
        slot(sec, ul, {
          id: b.id, ic: row.icon, held: b.have, name: title, cap: title,
          fillDetail: (d) => d.append(el('p', 'mo-word', title), el('p', 'mo-hint', L(row.hint))),
        });
      }
      sec.s.append(sec.d);
    }
    if (mark) root.append(el('p', 'fc-foot', t('Текст ещё не проверен носителем языка')));
    return root;
  }

  async function open(section = null) {
    if (busy || disposed) return;
    busy = true;
    const before = hud.openId;
    try {
      // buildModel() never rejects, but a stalled quest fetch would hold the sheet: 4 s at most
      const cm = caderneta ? await Promise.race([caderneta.buildModel(), new Promise((r) => setTimeout(r, 4000, null))]) : null;
      if (disposed || (hud.openId && hud.openId !== before && hud.openId !== 'mochila')) return;
      park = await getPark().catch(() => null);
      if (disposed) return;
      const learn = getLearn();
      model =mochilaModel({ doc, save: store.read(), caderneta: cm, learn: learn ? (learn.summary?.() ?? STAND_IN) : null, petsDoc, festasDoc, landmarks });
      const body = render();
      hud.open('mochila', body, { height: 'full', title: t('Рюкзак'), focus: true });
      const known = SECTIONS.includes(section);
      onEvent('mochila_open', { type: known ? section : null });
      if (known) body.querySelector(`[data-sec="${section}"]`)?.scrollIntoView({ block: 'start' });
    } finally { busy = false; }
  }

  return {
    open,
    model: () => model,
    dispose() {
      disposed = true;
      offMenu();
      offVoices();
      btn.remove();
      walkBtn.remove();
      if (hud.openId === 'mochila') hud.close('mochila');
    },
  };
}
