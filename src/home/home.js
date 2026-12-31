import { language, locale, t } from '../i18n.js';
import { CITY, dataPath, loadCity as loadCityConfig } from '../city.js';
import { listAt } from '../calendar-core.js';
import { CITY_GAMES, describeGames, FESTIVE_GAME, GAME_ICONS, GAMES_SVG, PARK_GAMES } from '../game-list.js';
import { learnAllowed } from '../learn-core.js';
import { versioned } from '../version.js';
import { button, el, icon, line } from './dom.js';
import { handoff } from './handoff.js';
import {
  greeting, lisbonHour, progressOf, readLast, saveLast, skyAt, skyLayers, skyName, SKIES, startAddress, sunHours,
} from './home-core.js';
import { wordsPanel } from './words.js';
import morning from './pictures/morning.webp';
import day from './pictures/day.webp';
import sunset from './pictures/sunset.webp';
import night from './pictures/night.webp';
import './home.css';

const PICTURES = { morning, day, sunset, night };
const SKY_WORDS = { morning: 'утро', day: 'день', sunset: 'закат', night: 'ночь' };
const SKY_HOURS = { morning: 8, day: 14, sunset: 19, night: 22 };
const LANGUAGES = [['pt', 'PT'], ['en', 'EN'], ['ru', 'RU']];
const GIVE_UP_MS = 90000;
const FADE_MS = 900;
const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" /></svg>`;
const WALK_SVG = svg('M13.4 3a2 2 0 1 0 .01 0M12.6 8.6 10 14l3 2.4 1 5M10 14l-2.4 6.600M12.600 8.600l3.800 2.800 2.400.4M11.800 10.200 8.400 11.400l-1 2.800');
const MAP_SVG = svg('M3.500 6.500 8.700 4.300l6.600 2.400 5.200-2.200v13l-5.200 2.200-6.600-2.400-5.200 2.200zM8.700 4.300v13M15.300 6.700v13');
const LEARN_SVG = svg('M12 6.500C10.300 5 7.400 4.600 3.600 4.800v13c3.800-.2 6.700.2 8.400 1.700 1.700-1.500 4.600-1.900 8.400-1.700v-13C16.600 4.600 13.700 5 12 6.500zM12 6.500v13');
const GO_SVG = svg('M8 5.500v13l10.500-6.500z');

const safeStorage = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};
const readJson = async (path) => {
  const reply = await fetch(versioned(import.meta.env.BASE_URL + path));
  if (!reply.ok) throw new Error(`${path}: HTTP ${reply.status}`);
  return reply.json();
};
const quietly = (promise) => promise.catch((e) => {
  console.warn('[braga] home data', e);
  return null;
});

export function openHome({ loadCity, now = () => new Date() }) {
  const storage = safeStorage();
  const app = document.getElementById('app');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hour = lisbonHour(now());
  let sky = skyAt(hour, sunHours(now()));
  let skyMoved = false;
  let leaving = false;
  let sheet = null;

  app.inert = true;
  document.documentElement.lang = locale;
  document.title = t(document.title);
  document.body.classList.add('has-home');

  const root = el('main', 'hm');
  root.id = 'home';
  const scene = el('div', 'hm-scene');
  scene.setAttribute('aria-hidden', 'true');
  const layers = SKIES.map(() => {
    const image = el('img', 'hm-sky');
    image.alt = '';
    image.decoding = 'async';
    return image;
  });
  const skies = SKIES.map((name, i) => {
    const node = el('div', 'hm-layer', [layers[i], el('div', 'hm-tint')]);
    node.dataset.sky = name;
    return node;
  });
  scene.append(...skies, el('div', 'hm-shade'));

  function loadSky(i) {
    if (!layers[i].getAttribute('src')) layers[i].src = PICTURES[SKIES[i]];
  }
  function paintSky() {
    const opacities = skyLayers(sky);
    const top = opacities.filter((value) => value > 0).length - 1;
    layers.forEach((_, i) => {
      skies[i].style.opacity = opacities[i];
      if (i === top || (i === top - 1 && opacities[top] < 1)) loadSky(i);
    });
    root.style.setProperty('--sun', sky);
    root.dataset.sky = skyName(sky);
  }

  const sun = el('input', 'hm-sun');
  sun.type = 'range';
  sun.min = 0;
  sun.max = 100;
  sun.setAttribute('aria-label', t('Время суток'));
  const tellSky = () => sun.setAttribute('aria-valuetext', t(SKY_WORDS[skyName(sky)]));
  sun.addEventListener('input', () => {
    sky = sun.value / 100;
    skyMoved = true;
    root.classList.add('is-sun-moved');
    layers.forEach((_, i) => loadSky(i));
    paintSky();
    tellSky();
    title.textContent = t(greeting(SKY_HOURS[skyName(sky)]));
  });
  sun.value = Math.round(sky * 100);
  tellSky();
  const arc = el('div', 'hm-arc');
  arc.innerHTML = '<svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path d="M2 28Q50 -20 98 28" /></svg><span class="hm-sunball" aria-hidden="true"></span>';
  arc.append(sun);

  const languages = el('div', 'hm-languages');
  languages.setAttribute('role', 'group');
  languages.setAttribute('aria-label', t('Язык'));
  for (const [id, label] of LANGUAGES) {
    const pick = button('hm-language', label, () => {
      if (id === language) return;
      try {
        storage?.setItem('braga-language', id);
      } catch {
        console.info('[braga] the language is not saved');
      }
      const next = new URL(location.href);
      next.searchParams.set('lang', id);
      location.assign(next);
    });
    pick.setAttribute('aria-pressed', String(id === language));
    languages.append(pick);
  }
  const top = el('header', 'hm-top', [el('span', 'hm-tile', [el('span', '', 'B')]), languages]);
  const title = el('h1', 'hm-title', t(greeting(hour)));
  const event = button('hm-event', '', () => openSheet('today'));
  event.hidden = true;

  const door = (kind, markup, name, about, press) => {
    const node = button(`hm-door hm-door-${kind}`, [icon(markup), el('span', 'hm-door-name', name), el('span', 'hm-door-about', about)], press);
    node.dataset.door = kind;
    return node;
  };
  const doors = el('nav', 'hm-doors', [
    door('play', GAMES_SVG, t('Играть'), t('Скалолазание, скейт, забеги и поиск'), () => openSheet('play')),
    door('walk', WALK_SVG, t('Пешком'), t('По старому городу'), () => leave({ kind: 'walk' })),
    door('map', MAP_SVG, t('Карта'), t('Весь город в 3D'), () => leave({ kind: 'map' })),
    door('learn', LEARN_SVG, t('Учить'), t('Пять фраз на сегодня'), () => openSheet('learn')),
  ]);
  doors.setAttribute('aria-label', t('Навигация'));
  const again = el('div', 'hm-again');
  const foot = el('div', 'hm-foot', [again, doors]);

  const status = el('div', 'hm-status');
  status.setAttribute('role', 'status');
  const statusText = el('p', 'hm-status-text');
  const bar = el('span', 'hm-status-bar');
  status.append(statusText, el('span', 'hm-status-track', [bar]));

  const hello = el('div', 'hm-hello', [title, event]);
  root.append(scene, top, hello, arc, foot, status);
  document.body.append(root);
  paintSky();

  const city = quietly(loadCityConfig());
  const gate = (doc) => learnAllowed({
    reviewed: doc.review?.status === 'reviewed', dev: import.meta.env.DEV === true, host: location.hostname, params: new URLSearchParams(location.search), open: CITY.show_unreviewed === true,
  });
  const gated = (file) => quietly(city.then(() => readJson(dataPath(file))).then((doc) => ({ doc, ...gate(doc) }))).then((found) => (found?.start ? found : null));
  const once = (load) => {
    let kept = null;
    return () => (kept ??= load().then((found) => {
      if (!found) kept = null;
      return found;
    }));
  };
  const games = once(() => gated('rodovia.json').then((found) => found && {
    mark: found.mark,
    list: describeGames(found.doc, { azulejo: { [language]: t('Азулежу') }, history: { [language]: t('Исторические маршруты') } }),
    ui: found.doc.ui,
  }));
  const words = once(() => gated('learn.json'));
  const dayBook = once(() => quietly(city.then(() => readJson(dataPath('calendar.json')))));
  const calendar = () => dayBook().then((doc) => {
    const ymd = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(now()).replaceAll('-', ''));
    return listAt(doc?.entries, ymd);
  });

  const dates = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const dateOf = (ymd) => dates.format(new Date(`${ymd}T12:00:00Z`));
  const festive = ({ current }) => current.some(({ id }) => id === 'braga-e-natal');
  const badge = () => el('span', 'hm-badge', t('Не проверено'));
  const unreviewed = (...texts) => language !== 'ru' && texts.some((text) => !text?.reviewed);
  const unavailable = () => el('p', 'hm-done', t('Не получилось загрузить. Попробуйте ещё раз.'));

  async function fillPlay(body) {
    const [found, days] = await Promise.all([games(), calendar()]);
    if (!found) return body.replaceChildren(unavailable());
    const group = (name, ids) => {
      const list = el('ul', 'hm-games');
      for (const id of ids) {
        const game = found.list[id];
        if (!game) continue;
        const row = button('hm-game', [icon(GAME_ICONS[id]), el('span', 'hm-game-words', [el('span', 'hm-game-name', line(game.name)), el('span', 'hm-game-about', line(game.about))])], () => leave({ kind: 'play', game: id, name: line(game.name) }));
        row.dataset.game = id;
        list.append(el('li', '', [row]));
      }
      return [el('h3', 'hm-h', name), list];
    };
    body.replaceChildren(...group(line(found.ui.elsewhere), [...(festive(days) ? [FESTIVE_GAME] : []), ...CITY_GAMES]), ...group(line(found.ui.title), PARK_GAMES));
    if (found.mark) body.append(el('p', 'hm-mark', t('Текст ещё не проверен носителем языка')));
    return null;
  }
  async function fillLearn(body) {
    const found = await words();
    if (!body.isConnected) return;
    if (!found) {
      body.replaceChildren(unavailable());
      return;
    }
    const { panel, stop } = wordsPanel({ doc: found.doc, mark: found.mark, storage });
    sheet.stop = stop;
    body.replaceChildren(panel);
  }
  async function fillToday(body) {
    const { current, upcoming } = await calendar();
    const cards = [...current, ...upcoming].map((entry) => el('article', 'hm-day', [
      el('p', 'hm-day-when', entry.start === entry.end ? dateOf(entry.start) : `${dateOf(entry.start)} – ${dateOf(entry.end)}`),
      el('h3', 'hm-day-name', line(entry.name)),
      el('p', 'hm-day-about', line(entry.blurb)),
      ...(entry.status === 'verified' ? [] : [el('p', 'hm-mark', t('Дата ещё не подтверждена на официальном сайте'))]),
      ...(unreviewed(entry.name, entry.blurb) ? [el('p', 'hm-mark', t('Текст ещё не проверен носителем языка'))] : []),
    ]));
    body.replaceChildren(...(cards.length ? cards : [unavailable()]));
  }
  const SHEETS = {
    play: { name: t('Играть'), fill: fillPlay },
    learn: { name: t('Учить'), fill: fillLearn },
    today: { name: t('В городе'), fill: fillToday },
  };

  function closeSheet() {
    if (!sheet) return;
    const { node, opener, stop } = sheet;
    sheet = null;
    stop?.();
    node.close();
    node.remove();
    opener?.focus({ preventScroll: true });
  }
  function openSheet(id) {
    if (sheet || leaving) return;
    const { name, fill } = SHEETS[id];
    const node = el('dialog', 'hm-sheet');
    node.dataset.sheet = id;
    const heading = el('h2', 'hm-sheet-title', name);
    heading.id = 'hm-sheet-title';
    node.setAttribute('aria-labelledby', heading.id);
    const close = button('hm-close', '×', closeSheet);
    close.setAttribute('aria-label', t('Закрыть'));
    const body = el('div', 'hm-sheet-body', [el('p', 'hm-done', t('Загрузка'))]);
    node.append(el('div', 'hm-sheet-head', [heading, close]), body);
    node.addEventListener('cancel', (e) => {
      e.preventDefault();
      closeSheet();
    });
    node.addEventListener('click', (e) => {
      if (e.target === node) closeSheet();
    });
    sheet = { node, opener: document.activeElement };
    root.append(node);
    node.showModal();
    fill(body);
  }

  function finish() {
    if (handoff.over) return;
    handoff.over = true;
    app.inert = false;
    document.body.classList.remove('has-home');
    root.classList.add('is-gone');
    setTimeout(() => root.remove(), reduced ? 0 : FADE_MS);
  }
  function watchCity(start) {
    const began = performance.now();
    const watch = setInterval(() => {
      if (handoff.over) return clearInterval(watch);
      const loader = document.getElementById('loader');
      const timing = window.__braga?.timing;
      const failed = loader?.classList.contains('is-error') || (loader?.classList.contains('is-done') && !timing?.firstFrame);
      if (failed || performance.now() - began > GIVE_UP_MS) {
        clearInterval(watch);
        return finish();
      }
      bar.style.transform = `scaleX(${progressOf(timing, start)})`;
      return null;
    }, 200);
    return () => clearInterval(watch);
  }
  function leave({ kind, game = null, name = null }) {
    if (leaving) return;
    leaving = true;
    closeSheet();
    if (storage) saveLast(storage, { kind, game });
    const place = { walk: t('Спускаемся на улицу'), map: t('Город оживает') }[kind] ?? name;
    statusText.textContent = place;
    root.dataset.leaving = kind;
    foot.inert = true;
    arc.inert = true;
    top.inert = true;
    const chosenSky = skyMoved ? skyName(sky) : null;
    history.pushState(null, '', startAddress({ kind, game, sky: chosenSky, search: location.search }));
    handoff.start = { kind, game, sky: skyName(sky), chosenSky };
    handoff.arrived = finish;
    const unwatch = watchCity({ kind, game });
    loadCity().catch((e) => {
      console.error('[braga] the city did not load', e);
      unwatch();
      statusText.textContent = t('Не получилось загрузить. Попробуйте ещё раз.');
      status.append(button('hm-strong', t('Попробовать ещё раз'), () => location.reload()));
    });
  }

  function offerAgain() {
    const last = storage && readLast(storage);
    if (!last) return;
    const show = (name, mark = false) => {
      const words = el('span', 'hm-continue-word', t('Дальше с того же места'));
      const label = el('span', 'hm-continue-name', name);
      if (mark) label.append(badge());
      again.replaceChildren(button('hm-continue', [icon(GO_SVG), words, label], () => leave({ ...last, name })));
    };
    if (last.kind === 'walk') show(t('Пешком'));
    else if (last.kind === 'map') show(t('Карта'));
    else Promise.all([games(), calendar()]).then(([found, days]) => {
      const name = found?.list[last.game]?.name;
      if (name && (last.game !== FESTIVE_GAME || festive(days))) show(line(name), found.mark);
    });
  }
  offerAgain();
  calendar().then(({ current, upcoming }) => {
    const entry = current[0] ?? upcoming[0];
    if (!entry) return;
    event.textContent = current[0] ? t('{event} · до {date}').replace('{event}', line(entry.name)).replace('{date}', dateOf(entry.end)) : `${line(entry.name)} · ${dateOf(entry.start)}`;
    if (unreviewed(entry.name)) hello.append(badge());
    event.hidden = false;
  });

  const shown = layers[SKIES.indexOf(skyName(sky))];
  const ready = () => {
    root.classList.add('is-ready');
    (window.requestIdleCallback ?? ((f) => setTimeout(f, 600)))(() => layers.forEach((_, i) => loadSky(i)));
  };
  if (shown.complete && shown.naturalWidth) ready();
  else {
    shown.addEventListener('load', ready, { once: true });
    shown.addEventListener('error', ready, { once: true });
  }}
