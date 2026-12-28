import { loadOf } from './funicular-bell.js';
import { createMidnightSound } from './midnight-sound.js';

const HEARD_M = 160;
const SEEN_M = 45;

export function createFunicularNotice({ metre, getWalk, say, t }) {
  const sound = createMidnightSound(() => {
    const audio = getWalk()?.audio;
    return { context: audio?.context, out: audio?.out, muted: audio?.sfxMuted };
  });
  return ({ rings, rung, stations }) => {
    const walk = getWalk();
    if (!walk?.active) return;
    const { x, z } = walk.position;
    const away = Math.min(...stations.map((spot) => Math.hypot(spot.x - x, spot.z - z))) / metre;
    if (away > HEARD_M) return;
    sound.handBell(1 - away / HEARD_M);
    if (rung !== rings || away > SEEN_M) return;
    const { people, litres } = loadOf(rings);
    say(t('Звонков: {rings}. Пассажиров: {people}, значит {litres} л воды в верхний вагон.')
      .replace('{rings}', rings).replace('{people}', people).replace('{litres}', litres));
  };
}
