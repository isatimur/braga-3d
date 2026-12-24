export const HERO_KEY = 'braga-hero';
const DIR = 'assets/characters/3d/';
const CLIPS = { idle: `${DIR}heroi-idle.glb`, walk: 'own', run: `${DIR}heroi-run.glb` };
const hero = (id, file, heightM, pt, ru) => ({ id, url: `${DIR}${file}.glb`, portrait: `assets/characters/portraits/${id}.webp`, heightM, clips: CLIPS, name: { pt, en: pt, ru } });

export const HEROES = [
  hero('miguel', 'heroi', 1.75, 'Miguel', 'Мигел'),
  hero('clara', 'crowd/passante-1', 1.65, 'Clara', 'Клара'),
  hero('sofia', 'crowd/passante-6', 1.65, 'Sofia', 'София'),
  hero('nuno', 'crowd/passante-5', 1.8, 'Nuno', 'Нуну'),
  hero('vasco', 'crowd/passante-2', 1.78, 'Vasco', 'Вашку'),
  hero('martim', 'crowd/passante-8', 1.8, 'Martim', 'Мартин'),
  hero('olivia', 'crowd/passante-4', 1.58, 'Olívia', 'Оливия'),
  hero('abilio', 'crowd/passante-3', 1.68, 'Abílio', 'Абилиу'),
  hero('tomas', 'crowd/passante-7', 1.4, 'Tomás', 'Томаш'),
];
export const FIRST_HERO = HEROES[0];

export function openHeroStore(storage = () => globalThis.localStorage) {
  let kept = null;
  return {
    read() {
      try {
        kept ??= storage().getItem(HERO_KEY);
      } catch {
        kept ??= FIRST_HERO.id;
      }
      return HEROES.find(({ id }) => id === kept) ?? FIRST_HERO;
    },
    write(id) {
      kept = id;
      try {
        storage().setItem(HERO_KEY, id);
      } catch {
        return false;
      }
      return true;
    },
  };
}

export function createWardrobe({ load, dress }) {
  let worn = null, pending = null;
  async function change(hero, mine) {
    let figure = null;
    try {
      figure = await load(hero);
    } catch {
      if (pending !== mine) return 'replaced';
      pending = null;
      return 'failed';
    }
    if (pending !== mine) {
      figure.dispose();
      return 'replaced';
    }
    pending = null;
    worn = hero.id;
    dress(figure);
    return 'worn';
  }
  return {
    get worn() { return worn; },
    get coming() { return pending?.id ?? null; },
    wear(hero) {
      if (pending?.id === hero.id) return pending.done;
      pending = null;
      if (worn === hero.id) return Promise.resolve('worn');
      const mine = { id: hero.id, done: null };
      pending = mine;
      mine.done = change(hero, mine);
      return mine.done;
    },
  };
}
