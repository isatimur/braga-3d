import { language, t } from './i18n.js';
import { HEROES } from './heroes-core.js';
import './heroes.css';

const HERO_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3.5a4 4 0 1 0 .01 0M4.5 21c.4-4.6 3.3-7 7.5-7s7.1 2.4 7.5 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function installHeroes({ hud, walk, assetUrl }) {
  let picks = [];
  const note = document.createElement('p');
  note.className = 'hero-note';
  note.setAttribute('role', 'status');
  function mark() {
    for (const { hero, button } of picks) {
      button.setAttribute('aria-pressed', String(hero.id === walk.hero));
      if (hero.id === walk.heroComing) button.setAttribute('aria-busy', 'true');
      else button.removeAttribute('aria-busy');
    }
  }
  async function pick(hero) {
    note.textContent = '';
    const change = walk.chooseHero(hero);
    mark();
    const outcome = await change;
    mark();
    if (outcome !== 'failed') return;
    note.textContent = t('Не удалось загрузить персонажа');
    hud.say(note.textContent, { priority: 3, ms: 5000 });
  }
  function build() {
    const list = document.createElement('ul');
    list.className = 'hero-list';
    picks = HEROES.map((hero) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'hero-pick';
      button.dataset.hero = hero.id;
      const face = document.createElement('img');
      face.src = assetUrl(hero.portrait);
      face.alt = '';
      face.width = 80;
      face.height = 96;
      button.append(face, hero.name[language] ?? hero.name.en);
      button.addEventListener('click', () => pick(hero));
      const item = document.createElement('li');
      item.append(button);
      list.append(item);
      return { hero, button };
    });
    mark();
    note.textContent = '';
    const panel = document.createElement('div');
    panel.append(note, list);
    return panel;
  }
  function open() {
    if (hud.openId === 'heroes') {
      hud.close('heroes');
      return;
    }
    hud.open('heroes', build(), { height: 'full', title: t('Выбери персонажа'), focus: true });
  }
  walk.onHero(mark);
  hud.menu.add({ id: 'heroes', label: t('Персонаж'), icon: HERO_SVG, group: 'play', order: 6, modes: ['walk'], onPress: open });
  return { open };
}
