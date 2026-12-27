import { language, t } from './i18n.js';
import { CRUX_ROUTES } from './rodovia-play-core.js';
import { starsFor, WORKOUTS } from './workout-core.js';
import './games-menu.css';

const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" /></svg>`;
export const GAMES_SVG = svg('M7.5 7h9a5 5 0 0 1 4.9 4l1 4.6a2.6 2.6 0 0 1-4.6 2.1L15.6 15H8.4l-2.2 2.7a2.6 2.6 0 0 1-4.6-2.1l1-4.6a5 5 0 0 1 4.9-4zM8 9.4v3.4M6.3 11.1h3.4M15.4 12.2h.01M17.6 10h.01');
const ICONS = {
  climb: svg('M9 21 7 9l3-6h5l2 5-1 13M11 8h.01M14 11h.01M10.5 14h.01M14 17h.01'),
  crux: svg('M4 20 10 9l3 4 3-6 5 13zM10 9V3l5 2-5 2'),
  workout: svg('M4 21V4M20 21V4M4 5h16M9.5 5v4M14.5 5v4M9.5 9l1 3v5M14.5 9l-1 3v5M12 8.2a1.3 1.3 0 1 0 .01 0M10.5 12h3'),
  skate: svg('M3 9c1.5 2 2.5 2.5 4.5 2.5h9c2 0 3-.5 4.5-2.5M8 15.5a1.5 1.5 0 1 0 .01 0M16 15.5a1.5 1.5 0 1 0 .01 0M8 11.5v3M16 11.5v3'),
  tree: svg('M12 2.5 7.5 9h2L6 14h2.5L5 18.5h14L15.5 14H18l-3.5-5h2zM12 18.5v3'),
  carousel: svg('M3 9c2-3.5 5.5-5 9-6 3.5 1 7 2.5 9 6zM12 9v12M6.5 9v8M17.5 9v8M4 21h16M5 14.5h3M16 13h3'),
  wheel: svg('M12 3.5a8 8 0 1 0 .01 0M12 3.5v16M4 11.5h16M6.3 5.8l11.4 11.4M17.7 5.8 6.3 17.2M12 11.5 8 21.5M12 11.5l4 10'),
  penalty: svg('M12 3a9 9 0 1 0 .01 0M12 8.2l3.6 2.6-1.4 4.2H9.8l-1.4-4.2zM12 8.2V3.2M15.6 10.8l4.9-1.5M14.2 15l3 4.2M9.8 15l-3 4.2M8.4 10.8 3.5 9.3'),
};
const text = (line) => line[language] ?? line.en;
const el = (tag, cls, content) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (content != null) n.textContent = content;
  return n;
};
const button = (cls, press) => {
  const b = el('button', cls);
  b.type = 'button';
  b.addEventListener('click', press);
  return b;
};
const stars = (won) => '★'.repeat(won).padEnd(3, '☆');

export function installGamesMenu({ hud, mountTool, doc, mark, readSave, visit, natal = null, others, boards }) {
  const title = text(doc.ui.games);
  let lastTap = 0;
  let festive = false;

  function bestLine(id, save) {
    const best = save.best[id];
    if (best === null) return '';
    return text(doc.ui.best).replace('{n}', id === 'climb' ? text(doc.ui.seconds).replace('{n}', best) : best);
  }
  async function go(id, pressed, panel, visitor = visit, closed = doc.ui.closed) {
    const tap = ++lastTap;
    for (const b of panel.querySelectorAll('[aria-busy]')) b.removeAttribute('aria-busy');
    pressed.setAttribute('aria-busy', 'true');
    const wanted = () => tap === lastTap;
    const came = await visitor(id, wanted);
    if (!wanted()) return;
    if (came === false) hud.say(text(closed), { priority: 2, ms: 4000 });
    if (hud.openId === 'games') hud.close('games');
  }
  function sheetClosed() {
    boards.unwatch();
    if (hud.mode === 'walk') lastTap++;
  }
  function head(icon, name, about, best) {
    const words = el('span', 'gm-words');
    words.append(el('span', 'gm-name', name), el('span', 'gm-about', about));
    if (best) words.append(el('span', 'gm-best', best));
    const pic = el('span', 'gm-icon');
    pic.innerHTML = icon;
    return [pic, words];
  }
  function christmas(panel) {
    const lines = doc.natal;
    const finished = natal.finished();
    const section = el('section', 'gm-christmas');
    const list = el('ul', 'gm-list');
    for (const [id, stop] of Object.entries(lines.stops)) {
      const b = button('gm-row gm-natal', () => go(id, b, panel, natal.visit, lines.closed));
      b.dataset.game = `natal-${id}`;
      b.append(...head(ICONS[id], text(stop.name), text(stop.about), finished.has(id) ? `✓ ${text(lines.done)}` : ''));
      const item = el('li');
      item.append(b);
      list.append(item);
    }
    section.append(
      el('h3', 'gm-h', text(lines.title)),
      el('p', 'gm-goal', text(lines.goal).replace('{n}', finished.size)),
      list,
    );
    panel.prepend(section);
  }
  function showChristmas(panel) {
    const shown = panel.querySelector('.gm-christmas');
    if (!festive) shown?.remove();
    else if (!shown) christmas(panel);
  }
  async function askSeason(panel) {
    festive = await natal.isOn().catch(() => false);
    if (panel.isConnected) showChristmas(panel);
  }
  function build() {
    const save = readSave();
    const panel = el('div', 'gm');
    panel.append(el('h3', 'gm-h', text(doc.ui.title)));
    const park = el('ul', 'gm-list');
    const doors = {
      crux: CRUX_ROUTES.map((route, level) => ({ route, won: save.crux[level]?.stars ?? 0 })),
      workout: WORKOUTS.map((route, level) => ({ route, won: starsFor(save.workout[level] ?? 0) })),
    };
    for (const id of ['climb', 'crux', 'workout', 'skate', 'penalty']) {
      const lines = doc.games[id];
      if (!lines) continue;
      const item = el('li');
      if (doors[id]) {
        const box = el('div', 'gm-row gm-box');
        box.append(...head(ICONS[id], text(lines.name), text(lines.about)));
        const routes = el('div', 'gm-routes');
        for (const { route, won } of doors[id]) {
          const b = button('gm-route', () => go(`${id}-${route}`, b, panel));
          b.dataset.game = `${id}-${route}`;
          b.append(el('span', '', text(lines.routes[route])), el('span', 'gm-stars', stars(won)));
          b.setAttribute('aria-label', `${text(lines.routes[route])}, ★ ${won}/3`);
          routes.append(b);
        }
        box.append(routes);
        item.append(box);
      } else {
        const b = button('gm-row', () => go(id, b, panel));
        b.dataset.game = id;
        b.append(...head(ICONS[id], text(lines.name), text(lines.about), bestLine(id, save)));
        item.append(b);
      }
      item.append(boards.under(doors[id] ? doors[id].map(({ route }) => `${id}-${route}`) : [id]));
      park.append(item);
    }
    panel.append(park);
    if (others.length) {
      panel.append(el('h3', 'gm-h', text(doc.ui.elsewhere)));
      const list = el('ul', 'gm-list');
      for (const { id, label, about, icon, press, scored = [], inSeason = null, best = null } of others) {
        const b = button('gm-row', () => {
          hud.close('games');
          press();
        });
        b.dataset.game = id;
        b.append(...head(icon, label, text(about), best?.()));
        const item = el('li');
        item.append(b);
        if (scored.length) item.append(boards.under(scored));
        if (inSeason) {
          item.hidden = true;
          inSeason().then((on) => { item.hidden = !on; }, () => {});
        }
        list.append(item);
      }
      panel.append(list);
    }
    if (mark) panel.append(el('p', 'gm-mark', t('Текст ещё не проверен носителем языка')));
    return panel;
  }
  function open() {
    if (hud.openId === 'games') { hud.close('games'); return; }
    const panel = build();
    showChristmas(panel);
    hud.open('games', panel, { height: 'full', title, focus: true, onClose: sheetClosed });
    boards.watch();
    return { panel, settled: natal ? askSeason(panel) : Promise.resolve() };
  }
  function challenge(duel) {
    const line = boards.welcome(duel);
    if (hud.openId === 'games') hud.close('games');
    const { panel, settled } = open();
    const box = panel.querySelector(`.gb[data-board~="${duel.id}"]`);
    const met = el('p', 'gm-met', line);
    met.id = 'gm-met';
    met.setAttribute('role', 'status');
    if (!box) {
      panel.prepend(met);
      return;
    }
    box.before(met);
    box.open = true;
    const summary = box.querySelector('summary');
    summary.setAttribute('aria-describedby', met.id);
    const show = () => {
      summary.focus({ preventScroll: true });
      box.parentElement.scrollIntoView({ block: 'start' });
    };
    show();
    settled.then(show);
  }

  hud.menu.add({ id: 'games', label: title, icon: GAMES_SVG, group: 'play', order: 4, kbd: 'J', modes: ['walk'], onPress: open });
  const tool = button('tool mode-btn', open);
  tool.id = 'games-toggle';
  tool.title = title;
  tool.innerHTML = `${GAMES_SVG}<span class="mode-label"></span>`;
  tool.querySelector('.mode-label').textContent = title;
  mountTool(tool, 'modes', { closes: true });
  const walkButton = button('hud-games', open);
  walkButton.dataset.hudMode = 'walk';
  walkButton.title = title;
  walkButton.setAttribute('aria-label', title);
  walkButton.innerHTML = `${GAMES_SVG}<span class="hud-games-label"></span>`;
  walkButton.querySelector('.hud-games-label').textContent = title;
  const placeButton = () => {
    const { hud: size, hudAny } = document.documentElement.dataset;
    const slot = hud.slot(size === 'desktop' && hudAny === 'fine' ? 'tl' : 'br');
    if (walkButton.parentNode !== slot) slot.append(walkButton);
  };
  placeButton();
  window.addEventListener('resize', placeButton);
  hud.onLayout(placeButton);
  matchMedia('(any-pointer: coarse)').addEventListener('change', placeButton);
  return { open, challenge };
}
