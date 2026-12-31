import { language, t } from '../i18n.js';
import { createStore, dayNo } from '../learn-core.js';
import { onVoices, pickVoice, speak, stopSpeech } from '../speech.js';
import { button, el, line } from './dom.js';
import { wordRound } from './home-core.js';

const PT = 'pt-PT';

function collect({ phrases, glossary }) {
  const cards = new Map();
  for (const item of phrases) cards.set(`p:${item.id}`, item.line);
  for (const item of glossary) cards.set(`g:${item.id}`, item.line);
  return cards;
}

export function wordsPanel({ doc, mark, storage, now = Date.now }) {
  const cards = collect(doc);
  const today = dayNo(now());
  const store = createStore(storage, new Set(cards.keys()));
  const known = new Set(store.list().map(({ key }) => key));
  const addedToday = Object.values(store.data().items).filter(({ added }) => added === today).length;
  const round = wordRound({ due: store.due(today), known, addedToday, all: [...cards.keys()] });
  const panel = el('div', 'hm-words');
  let at = 0;
  let voice = null;
  let listen = null;
  const unwatch = onVoices((voices) => {
    voice = pickVoice(voices, PT);
    if (listen) listen.hidden = !voice;
  });

  const meaning = (texts) => (language === 'pt' ? texts.en : line(texts));
  const step = (focus) => {
    at++;
    draw(focus);
  };

  function draw(focus = false) {
    panel.replaceChildren();
    const warn = () => mark && panel.append(el('p', 'hm-mark', t('Текст ещё не проверен носителем языка')));
    if (at >= round.length) {
      const done = el('p', 'hm-done', line(known.size || round.length ? doc.ui.review_done : doc.ui.empty));
      done.tabIndex = -1;
      panel.append(done);
      warn();
      if (focus) done.focus({ preventScroll: true });
      return;
    }
    const { key, fresh } = round[at];
    const texts = cards.get(key);
    const portuguese = el('p', 'hm-pt', texts.pt);
    portuguese.lang = PT;
    listen = button('hm-listen', line(doc.ui.listen), () => speak(texts.pt, voice, PT));
    listen.hidden = !voice;
    const acts = el('div', 'hm-acts');
    const card = el('div', 'hm-card', [el('p', 'hm-count', `${at + 1} / ${round.length}`), el('p', 'hm-meaning', meaning(texts)), portuguese, listen]);
    const answer = (knew) => {
      store.answer(key, knew, today);
      step(true);
    };
    const reveal = () => {
      portuguese.hidden = false;
      listen.hidden = !voice;
      acts.replaceChildren(
        button('hm-soft', line(doc.ui.did_not), () => answer(false)),
        button('hm-strong', line(doc.ui.knew), () => answer(true)),
      );
      acts.lastChild.focus({ preventScroll: true });
    };
    if (fresh) {
      acts.append(button('hm-strong', line(doc.ui.next), () => {
        store.add(key, today);
        step(true);
      }));
    } else {
      portuguese.hidden = true;
      listen.hidden = true;
      acts.append(button('hm-strong', line(doc.ui.show), reveal));
    }
    panel.append(card, acts);
    warn();
    if (focus) acts.firstChild.focus({ preventScroll: true });
  }
  draw();
  const stop = () => {
    unwatch();
    stopSpeech();
  };
  return { panel, stop };
}
