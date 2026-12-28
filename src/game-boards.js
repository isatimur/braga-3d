import { lisbonDay } from './festas-core.js';
import { language, locale } from './i18n.js';
import { createStore } from './locals-core.js';
import { CRUX_ROUTES } from './rodovia-play-core.js';
import { LEAGUE, MEDALS, openScores, writeDuel } from './scores-core.js';
import { createScoresLive, KEY_NAME } from './scores-live.js';
import { WORKOUTS } from './workout-core.js';
import './game-boards.css';

const UNITS = { climb: 'seconds', skate: 'points', penalty: 'goals', claps: 'claps', keepups: 'touches', castanhas: 'points', passas: 'points', aneis: 'seconds' };
const SHOWN_AT_THE_SPOT = { priority: 3, ms: 3500 };
const BEST_FIRST = [...MEDALS].reverse();
const unitOf = (id) => UNITS[id] ?? (id.startsWith('crux-') ? 'points' : 'reps');
const el = (tag, cls, content) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (content != null) n.textContent = content;
  return n;
};
const text = (line, vars = {}) => (line[language] ?? line.en).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));

function olderBests(save) {
  const bests = { ...save.best, keepups: createStore([], () => globalThis.localStorage).read().keepups || null };
  CRUX_ROUTES.forEach((route, level) => { bests[`crux-${route}`] = save.crux[level]?.points || null; });
  WORKOUTS.forEach((route, level) => { bests[`workout-${route}`] = save.workout[level] || null; });
  return bests;
}

export function createBoards({ doc, readSave, now, hud, site, copy, url }) {
  const words = doc.boards;
  const scores = openScores({ today: () => lisbonDay(now()).ymd, older: () => olderBests(readSave()) });
  const live = createScoresLive({
    url,
    name: scores.name,
    today: scores.today,
    results: () => Object.keys(LEAGUE).flatMap(bestToSend),
    onChange: refresh,
    onKept(m) {
      scores.rename(m.name);
      if (m.record && m.game === lastPlayed) hud.say(text(words.city_place, { game: nameOf(m.game), n: m.place, total: m.players }), SHOWN_AT_THE_SPOT);
    },
    onFull: () => hud.say(text(words.full), SHOWN_AT_THE_SPOT),
    onPassed: (id, name) => hud.say(text(words.passed, { name, game: nameOf(id) }), SHOWN_AT_THE_SPOT),
    onForgotten: () => hud.say(text(words.left), { priority: 2, ms: 4000 }),
  });
  const views = new Map();
  let lastPlayed = null;
  const number = (n) => n.toLocaleString(locale, { maximumFractionDigits: 1 });
  const unit = (id) => (unitOf(id) === 'seconds' ? doc.ui.seconds : words.units[unitOf(id)]);
  const scoreOf = (id, n) => text(unit(id), { n: number(n) });
  const shortScore = (id, n) => (unitOf(id) === 'seconds' ? scoreOf(id, n) : number(n));

  function bestToSend(game) {
    if (LEAGUE[game].daily) {
      const { ghost } = readSave();
      return ghost?.ymd === scores.today() ? [{ game, n: ghost.time, ymd: ghost.ymd, trail: ghost.trail }] : [];
    }
    const { best } = scores.board(game);
    return best === null ? [] : [{ game, n: best }];
  }
  function nameOf(id) {
    if (words.names[id]) return text(words.names[id]);
    const [game, route] = id.split('-');
    const { name, routes } = doc.games[game];
    return route ? `${text(name)}: ${text(routes[route])}` : text(name);
  }
  function dayOf(ymd) {
    if (ymd === null) return '';
    if (ymd === scores.today()) return text(words.today);
    const date = new Date(Date.UTC(Math.floor(ymd / 10000), Math.floor(ymd / 100) % 100 - 1, ymd % 100));
    return date.toLocaleDateString(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  }
  function medalDot(medal) {
    const dot = el('i', `gb-dot${medal ? ` is-${medal}` : ''}`);
    dot.setAttribute('aria-hidden', 'true');
    return dot;
  }
  function button(cls, name, label, press) {
    const b = el('button', cls, label);
    b.type = 'button';
    b.dataset.do = name;
    b.addEventListener('click', press);
    return b;
  }

  async function challenge(id, run) {
    const link = `${site()}/play?duel=${writeDuel({ id, n: run.n, ymd: run.ymd ?? scores.today(), name: scores.name() })}`;
    const message = text(words.message, { game: nameOf(id), score: scoreOf(id, run.n) });
    if (navigator.share) {
      try {
        await navigator.share({ text: message, url: link });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    const copied = await copy(`${message} ${link}`);
    hud.say(text(copied ? words.copied : words.failed), { priority: 2, ms: 4000 });
  }
  function join() {
    live.join();
    hud.say(text(words.joined), { priority: 2, ms: 4000 });
    refresh(null);
  }

  function medals(id, best) {
    const list = el('ul', 'gb-medals');
    list.setAttribute('aria-label', text(words.medals));
    const { levels, lowWins } = LEAGUE[id];
    for (const medal of BEST_FIRST) {
      const level = levels[MEDALS.indexOf(medal)];
      const won = best !== null && (lowWins ? best <= level : best >= level);
      const item = el('li', won ? 'is-won' : '');
      item.append(medalDot(won ? medal : null), el('span', 'gb-medal', text(words[medal])), el('span', 'gb-level', `${won ? '✓ ' : ''}${shortScore(id, level)}`));
      list.append(item);
    }
    return list;
  }
  function table(id, rows, dated) {
    const t = el('table', 'gb-table');
    const top = el('tr');
    const columns = [['№', 'gb-place'], [text(words.player), ''], [text(words.result), 'gb-score'], ...(dated ? [[text(words.day), 'gb-day']] : [])];
    for (const [label, cls] of columns) {
      const th = el('th', cls, label);
      th.scope = 'col';
      top.append(th);
    }
    const head = el('thead');
    head.append(top);
    const body = el('tbody');
    for (const run of rows) {
      const row = el('tr', run.own ? 'is-you' : '');
      const name = el('td', '', run.own ? text(words.you) : run.name);
      if (!run.own) name.lang = 'pt-PT';
      row.append(el('td', 'gb-place', run.place), name, el('td', 'gb-score', shortScore(id, run.n)));
      if (dated) row.append(el('td', 'gb-day', dayOf(run.ymd)));
      body.append(row);
    }
    t.append(head, body);
    t.setAttribute('aria-label', nameOf(id));
    return t;
  }
  const lineOf = ({ rating, mine, rows }) => [text(words.rating, { n: rating }), mine && rows.some((run) => run.name) && text(words.place, { n: mine.place })].filter(Boolean).join(' · ');

  function cityView(id) {
    const board = live.state.boards[id];
    const isOld = !board || (LEAGUE[id].daily && board.day !== scores.today());
    const { rows, players } = isOld ? { rows: [], players: 0 } : board;
    const mine = live.mineIn(id), me = live.state.name;
    const shown = rows.map((row) => ({ ...row, own: row.name === me }));
    if (mine && !shown.some((row) => row.own)) shown.push({ ...mine, own: true });
    const parts = [el('p', 'gb-live', text(words.live, { n: players })), shown.length ? table(id, shown, false) : el('p', 'gb-note', text(words.city_empty))];
    if (!live.joined) return [...parts, button('gb-main', 'join', text(words.join), join), el('p', 'gb-note', text(words.join_how))];
    const standing = live.state.full ? text(words.full) : me ? text(words.known_as, { name: me }) : text(words.joined);
    return [...parts, el('p', 'gb-note', standing), button('gb-leave', 'leave', text(words.leave), live.forget)];
  }
  function ownView(id, { rows, mine }) {
    const parts = [rows.length ? table(id, rows.map((run) => ({ ...run, own: run.name === null })), true) : el('p', 'gb-note', text(words.empty))];
    if (mine) {
      const b = button('gb-main', 'challenge', text(words.challenge), () => challenge(id, mine));
      b.setAttribute('aria-label', `${text(words.challenge)}: ${nameOf(id)}`);
      parts.push(b);
    }
    return [...parts, el('p', 'gb-note', text(words.how))];
  }
  function tabs(id, view) {
    const row = el('div', 'gb-tabs');
    for (const name of ['city', 'mine']) {
      const b = button('gb-tab', name, text(words[name]), () => {
        views.set(id, name);
        refresh(id);
      });
      b.setAttribute('aria-pressed', String(name === view));
      row.append(b);
    }
    return row;
  }
  function fill(part) {
    const id = part.dataset.part;
    const found = scores.board(id);
    const view = live.state.open ? views.get(id) ?? 'city' : 'mine';
    const held = part.contains(document.activeElement) ? document.activeElement.dataset.do : null;
    part.replaceChildren(
      ...(part.dataset.titled ? [el('h4', 'gb-h', nameOf(id)), el('p', 'gb-line', lineOf(found))] : []),
      medals(id, found.best),
      ...(live.state.open ? [tabs(id, view)] : []),
      ...(LEAGUE[id].daily ? [el('p', 'gb-note', text(words.daily))] : []),
      ...(view === 'city' ? cityView(id) : ownView(id, found)),
    );
    if (held) (part.querySelector(`[data-do="${held}"]`) ?? part.querySelector('button'))?.focus({ preventScroll: true });
  }
  function sumUp(box) {
    const ids = box.dataset.board.split(' ');
    const found = ids.map((id) => scores.board(id));
    const dots = el('span', 'gb-dots');
    dots.append(...found.map(({ medal }) => medalDot(medal)));
    box.querySelector('.gb-sum').replaceChildren(dots, el('span', 'gb-line', ids.length > 1 || found[0].best === null ? text(words.title) : lineOf(found[0])));
  }
  function refresh(id) {
    for (const box of document.querySelectorAll('.gb')) sumUp(box);
    for (const part of document.querySelectorAll('.gb[open] .gb-part')) if (id === null || part.dataset.part === id) fill(part);
  }

  window.addEventListener('storage', ({ key }) => { if (key === KEY_NAME || key === null) live.keyChanged(); });
  live.finishLeaving();

  return {
    live,
    watch: live.watch,
    unwatch: live.unwatch,
    under(ids) {
      const box = el('details', 'gb');
      box.dataset.board = ids.join(' ');
      box.append(el('summary', 'gb-sum'));
      sumUp(box);
      for (const id of ids) {
        const part = el('section', 'gb-part');
        part.dataset.part = id;
        if (ids.length > 1) part.dataset.titled = 'yes';
        box.append(part);
      }
      box.addEventListener('toggle', () => { if (box.open) box.querySelectorAll('.gb-part').forEach(fill); });
      return box;
    },
    tell(id, n, ymd) {
      const found = scores.add(id, n, ymd);
      if (!found) return;
      hud.say(`${nameOf(id)}. ${lineOf(found)}`, SHOWN_AT_THE_SPOT);
      lastPlayed = id;
      refresh(id);
      live.played();
    },
    welcome(duel) {
      const met = scores.meet(duel);
      if (met === 'new') views.set(duel.id, 'mine');
      return text(met === 'new' ? words.met : words[met], { name: duel.name, game: nameOf(duel.id), score: scoreOf(duel.id, duel.n) });
    },
  };
}
