import { language, t } from './i18n.js';
import { BASS, BEAT_S, CLAPS, CLAPS_TO_WIN, CLAP_WINDOW_S, COUNT_IN, TUNE, clapsOnBeat, createKeepUps, fill, metCount, pitchOf } from './locals-core.js';
import { spoken, wayWords } from './voices-core.js';
import './locals.css';

const NUTS = 6;
const NUT_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c2 3 8 5 8 10a8 7.500 0 0 1-16 0c0-5 6-7 8-10z" fill="#7a3f1f"/><path d="M4.600 15.500c4 2 10.800 2 14.800 0a8 7 0 0 1-14.800 0z" fill="#d9b48a"/><path d="M9 9.500c-1.500 1-2.500 2.200-2.700 3.800" fill="none" stroke="#b9764a" stroke-width="1.500" stroke-linecap="round"/></svg>';
const LAST_TAP_MS = 600;
const TUNE_END_S= (COUNT_IN + CLAPS + 0.6) * BEAT_S;

export const text = (line, values) => fill(line?.[language] ?? line?.en ?? '', values);

const el = (tag, cls, content) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (content != null) node.textContent = content;
  return node;
};

function button(cls, label, press) {
  const node = el('button', `lc-btn ${cls}`.trim(), label);
  node.type = 'button';
  node.addEventListener('click', press);
  return node;
}

function quickButton(label, press) {
  const node = button('is-main is-big', label, (event) => { if (event.detail === 0) press(); });
  node.addEventListener('pointerdown', (event) => { if (event.button === 0) press(); });
  node.addEventListener('keydown', (event) => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    if (!event.repeat) press();
  });
  node.addEventListener('keyup', (event) => { if (event.key === ' ') event.preventDefault(); });
  return node;
}

export function createTalk({ doc, mark, store, sound, reducedMotion, tell, wayFrom, showWay, act, nextNeighbour, aloud }) {
  const { ui } = doc;
  let running = null;

  const tells = (say, line, values) => {
    say(text(line, values));
    aloud(spoken(line, values));
  };

  function clapGame(person, stage, say) {
    const { play } = person;
    const beats = el('div', 'lc-beats');
    beats.setAttribute('aria-hidden', 'true');
    const dots = Array.from({ length: COUNT_IN + CLAPS }, (_, k) => beats.appendChild(el('i', k < COUNT_IN ? 'is-rest' : '')));
    const taps = [];
    let now = 0, note = 0, bass = 0;
    const clap = quickButton(text(play.tap), () => {
      taps.push(now);
      sound.clap();
      const heard = now - sound.lateS(), k = Math.round(heard / BEAT_S);
      if (k >= COUNT_IN && Math.abs(heard - k * BEAT_S) <= CLAP_WINDOW_S) dots[k]?.classList.add('is-hit');
    });
    stage.append(beats, clap);
    say(text(play.listen));
    clap.focus({ preventScroll: true });
    return {
      busy: true,
      update(dt) {
        now += dt;
        while (note < TUNE.length && TUNE[note][0] * BEAT_S <= now) sound.pluck(pitchOf(TUNE[note++][1]), 0.42, 0.5);
        while (bass < BASS.length && bass * BEAT_S <= now) sound.pluck(pitchOf(BASS[bass++]), 0.6, 0.4);
        const heard = now - sound.lateS(), k = Math.floor(heard / BEAT_S);
        dots.forEach((dot, i) => dot.classList.toggle('is-now', i === k));
        if (heard < TUNE_END_S) return true;
        const n = clapsOnBeat(taps, sound.lateS());
        const won = n >= CLAPS_TO_WIN;
        tells(say, won ? play.win : play.again, { n, total: CLAPS });
        tell('claps', n);
        if (won) sound.win();
        return false;
      },
    };
  }

  function proverb(person, stage, say) {
    const { play } = person;
    const n = store.read().told % play.proverbs.length;
    store.update((save) => { save.told += 1; });
    const said = play.proverbs[n];
    act('crumbs');
    sound.crumbs();
    say(text(play.thanks));
    aloud(spoken(play.thanks), said.say);
    const words = el('p', 'lc-say', said.say);
    words.lang = 'pt-PT';
    stage.append(words, el('p', '', text(said)));
    return null;
  }

  function cone(person, stage, say, rest) {
    const { play } = person;
    let left = NUTS;
    act('cone');
    sound.win();
    tells(say, play.gift);
    const row = el('div', 'lc-row');
    for (let k = 1; k <= NUTS; k++) {
      const nut = button('lc-nut', null, () => {
        nut.disabled = true;
        left--;
        sound.crunch();
        tells(say, left ? play.eaten : play.done, { n: left });
        row.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
        if (left) return;
        stage.replaceChildren();
        rest();
      });
      nut.innerHTML = NUT_SVG;
      nut.setAttribute('aria-label', text(play.nut, { n: k }));
      row.append(nut);
    }
    stage.append(row);
    row.firstChild.focus({ preventScroll: true });
    return null;
  }

  function quiz(person, stage, say, rest) {
    const { play } = person;
    const question = play.questions[store.read().asked % play.questions.length];
    store.update((save) => { save.asked += 1; });
    tells(say, question.ask);
    const row = el('div', 'lc-row');
    question.choices.forEach((choice, k) => {
      row.append(button('', choice, () => {
        const right = k === question.answer;
        for (const other of row.children) other.disabled = true;
        row.children[question.answer].classList.add('is-right');
        tells(say, right ? play.right : play.wrong, { answer: question.choices[question.answer] });
        if (right) sound.win();
        else sound.miss();
        rest();
      }));
    });
    stage.append(row);
    row.firstChild.focus({ preventScroll: true });
    return null;
  }

  function directions(person, stage, say) {
    const { play } = person;
    tells(say, play.where);
    const row = el('div', 'lc-row');
    for (const place of play.places) {
      row.append(button('', text(place.name), () => {
        const way = wayFrom(place.landmark);
        if (!way) return;
        showWay(place, text(play.arrived, { place: text(place.name) }));
        say(`${text(place.gossip)} ${text(play.answer, { m: way.metres, side: text(ui[way.side]) })}`);
        aloud(spoken(place.gossip), wayWords(play, ui[way.side]));
        sound.note();
      }));
    }
    stage.append(row);
    row.firstChild.focus({ preventScroll: true });
    return null;
  }

  function keepUps(person, stage, say) {
    const { play } = person;
    const game = createKeepUps({ steady: reducedMotion });
    const flight = el('div', 'lc-flight');
    flight.setAttribute('aria-hidden', 'true');
    const dot = flight.appendChild(el('b'));
    let ready = false;
    const kick = quickButton(text(play.tap), () => {
      if (!game.tap()) return;
      sound.kick(game.count);
      say(text(play.count, { n: game.count }));
    });
    stage.append(flight, kick);
    say(text(play.how));
    kick.focus({ preventScroll: true });
    return {
      busy: true,
      get height() { return game.height; },
      update(dt) {
        game.update(dt);
        dot.style.transform = `translateY(${-Math.round(game.height * 54)}px)`;
        if (game.ready && !ready) sound.now();
        ready = game.ready;
        flight.classList.toggle('is-ready', ready);
        if (!game.over) return true;
        const n = game.count;
        const best = store.update((save) => { save.keepups = Math.max(save.keepups, n); }).keepups;
        const won = n >= play.goal;
        tells(say, won ? play.win : play.again, { n, best, goal: play.goal });
        tell('keepups', n);
        if (won) sound.win();
        else sound.miss();
        return false;
      },
    };
  }

  const PLAYS = { clap: clapGame, proverb, cone, quiz, way: directions, keepups: keepUps };

  function panel(person, first) {
    let line = first;
    const body = el('div', 'lc');
    const said = el('p', 'lc-line', text(person.lines[line]));
    said.setAttribute('role', 'status');
    const stage = el('div', 'lc-stage');
    const row = el('div', 'lc-row');
    const say = (words) => { said.textContent = words; };
    let restedAt = -Infinity;
    const unlessLastTap = (press) => () => { if (performance.now() - restedAt > LAST_TAP_MS) press(); };
    const start = button('is-main', text(person.play.start), unlessLastTap(() => {
      stage.replaceChildren();
      aloud();
      running = PLAYS[person.play.kind](person, stage, say, rest);
      row.hidden = !!running;
    }));
    const more = button('', text(ui.more), unlessLastTap(() => {
      line = (line + 1) % person.lines.length;
      stage.replaceChildren();
      tells(say, person.lines[line]);
    }));
    row.addEventListener('keydown', (event) => { if (event.repeat) event.preventDefault(); });
    function rest() {
      restedAt = performance.now();
      start.focus({ preventScroll: true });
    }
    row.append(start, more);
    body.append(el('p', 'lc-role', text(person.role)), said, stage, row);
    const n = metCount(store.read()), total = doc.people.length;
    const next = nextNeighbour();
    body.append(el('p', 'lc-foot', n >= total ? text(ui.all) : `${text(ui.met, { n, total })}. ${next ? text(ui.next, { name: text(next.person.name), m: next.metres, side: text(ui[next.side]) }) : ''}`));
    if (mark) body.append(el('p', 'lc-foot hud-foot', t('Текст ещё не проверен носителем языка')));
    return {
      body,
      finish() {
        stage.replaceChildren();
        row.hidden = false;
        rest();
      },
    };
  }

  let open = null;
  return {
    open(person, first) {
      running = null;
      open = panel(person, first);
      return open.body;
    },
    close() {
      running = null;
      open = null;
    },
    get busy() { return !!running?.busy; },
    get height() { return running?.height ?? null; },
    update(dt) {
      if (!running || running.update(dt)) return;
      running = null;
      open?.finish();
    },
  };
}
