export const DOOR_REACH_M = 8;
const DOOR_SEARCH_M = 14;
const DOOR_KEY = 'I';
const DOOR_LABEL = { pt: 'Entrar', en: 'Enter', ru: 'Войти' };

export function createCafeDoor({ at, name, language, walk, hud, metre, open }) {
  let shown = false;

  function hide() {
    if (!shown) return;
    shown = false;
    hud.action.clear('cafe-door');
  }

  function update() {
    const busy = !walk.active || walk.riding || walk.seated;
    const metres = busy ? Infinity : Math.hypot(at.x - walk.position.x, at.z - walk.position.z) / metre;
    if (metres > DOOR_REACH_M) return hide();
    shown = true;
    hud.action.set({ id: 'cafe-door', label: DOOR_LABEL[language] ?? DOOR_LABEL.pt, name, kbd: DOOR_KEY, priority: 28, dist: Math.round(metres * 10) / 10, onPress: open });
  }

  function visit() {
    const spot = walk.freeNear(at.x, at.z, DOOR_SEARCH_M);
    if (!spot) return false;
    if (walk.riding) walk.dismount();
    if (walk.seated) walk.standUp();
    if (!walk.teleport(spot.x, spot.z)) return false;
    walk.turn(Math.atan2(at.x - spot.x, spot.z - at.z), 0);
    return true;
  }

  return { update, visit };
}
