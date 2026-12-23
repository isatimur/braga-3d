export const NATAL_KEY = 'braga-natal-v1';
export const NATAL_STOPS = {
  tree: { prop: 'arvore-natal', standM: 15 },
  carousel: { prop: 'carrossel', standM: 7 },
  wheel: { prop: 'roda-gigante', standM: 8 },
};
const STOP_COUNT = Object.keys(NATAL_STOPS).length;
const SHOWN = 'shown';
const WAIT_S = 20;
const ROCKETS = 14;
const ROCKET_EVERY_MS = 380;
const LAST_SPARKS_S = 1.6;
const ROCKET_COLOURS = [0xffb000, 0xff1f2d, 0x1478ff, 0x00b84a, 0xff2fa8];

export const seasonOf = (ymd) => Math.floor(ymd / 10000) - (Math.floor(ymd / 100) % 100 < 7 ? 1 : 0);

export function everyStopOpen({ setsAt, onProps }, dressing, entries, { ymd, hour }) {
  const open = new Set(setsAt(dressing, entries, ymd)
    .flatMap(({ set, entry }) => set.sites.flatMap((site) => onProps(site, entry, ymd, hour).map((i) => site.props[i].kind))));
  return Object.values(NATAL_STOPS).every(({ prop }) => open.has(prop));
}

export function openNatalStore(getStorage) {
  let memory = {};
  const readAll = () => {
    try {
      const saved = JSON.parse(getStorage().getItem(NATAL_KEY));
      return saved && typeof saved === 'object' ? saved : memory;
    } catch {
      return memory;
    }
  };
  const marks = (season) => {
    const list = readAll()[season];
    return new Set(Array.isArray(list) ? list : []);
  };
  function add(season, mark) {
    memory = { ...readAll(), [season]: [...marks(season).add(mark)] };
    try {
      getStorage().setItem(NATAL_KEY, JSON.stringify(memory));
    } catch {
      return;
    }
  }
  return {
    add,
    read: (season) => new Set([...marks(season)].filter((id) => Object.hasOwn(NATAL_STOPS, id))),
    wasShown: (season) => marks(season).has(SHOWN),
    markShown: (season) => add(season, SHOWN),
  };
}

export function createNatalGames({ store, season, isOn, square, getWalk, startWalk, loadDressing, propOf, activities, metre, celebrate, watch, burst, pause = (ms) => new Promise((done) => setTimeout(done, ms)) }) {
  let showing = false;

  async function visit(id, wanted) {
    if (!getWalk()?.active && !(await startWalk(square))) return null;
    const walk = getWalk();
    if (walk.riding) walk.dismount();
    if (walk.seated) walk.standUp();
    if (!propOf(NATAL_STOPS[id].prop)) walk.teleport(square.x, square.z);
    loadDressing();
    const { prop: kind, standM } = NATAL_STOPS[id];
    for (let waited = 0; !(propOf(kind) && activities[id].ready()); waited += 0.2) {
      if (waited > WAIT_S) return false;
      await pause(200);
      if (!wanted() || !walk.active) return null;
    }
    if (!wanted() || !walk.active || walk.riding) return null;
    const prop = propOf(kind);
    const side = Math.SQRT1_2 * standM * metre;
    const spot = walk.freeNear(prop.x + side, prop.z + side, 8 * metre);
    if (!spot || !walk.teleport(spot.x, spot.z)) return false;
    walk.turn(Math.atan2(prop.x - spot.x, -(prop.z - spot.z)), 0);
    return activities[id].start() !== false;
  }

  async function fireworks(year) {
    const tree = propOf(NATAL_STOPS.tree.prop);
    while (getWalk()?.active && (getWalk().seated || getWalk().riding)) await pause(ROCKET_EVERY_MS);
    store.markShown(year);
    celebrate();
    if (!tree) return;
    if (getWalk()?.active) watch(tree, (ROCKETS * ROCKET_EVERY_MS) / 1000 + LAST_SPARKS_S);
    const from = getWalk()?.active ? getWalk().position : square;
    const ahead = Math.atan2(tree.x - from.x, from.z - tree.z);
    for (let n = 0; n < ROCKETS; n++) {
      const aside = (n % 2 ? 1 : -1) * (10 + (n % 3) * 3) * metre;
      burst(tree.x + Math.cos(ahead) * aside, tree.y + (15 + ((n * 2) % 5) * 2.5) * metre, tree.z + Math.sin(ahead) * aside, ROCKET_COLOURS[n % ROCKET_COLOURS.length]);
      await pause(ROCKET_EVERY_MS);
    }
  }

  function done(id) {
    const year = season();
    store.add(year, id);
    if (showing || store.wasShown(year) || store.read(year).size < STOP_COUNT) return;
    showing = true;
    fireworks(year).finally(() => { showing = false; });
  }

  return { visit, done, isOn, finished: () => store.read(season()) };
}
