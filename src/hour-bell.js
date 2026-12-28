import { createMidnightSound } from './midnight-sound.js';

const SQUARE_M = 260;
const ARRIVED_M = 90;
const LOUDNESS_ACROSS_TOWN = 0.3;
const STRIKE_GAP_S = 2.4;
const CLOCK_CHECK_S = 1;
const ABSENT_S = 10;
const JUST_STRUCK_S = 300;

export const strikesAt = (hour) => ((Math.floor(hour) + 11) % 12) + 1;

export function createHourBell({ tower, metre, getWalk, hourNow, quiet = () => false, say, t, seconds = () => performance.now() / 1000 }) {
  const outlet = () => {
    const audio = getWalk()?.audio;
    return { context: audio?.context, out: audio?.out, muted: audio?.sfxMuted };
  };
  const sound = createMidnightSound(outlet);
  const canBeHeard = () => {
    const { context, muted } = outlet();
    return context?.state === 'running' && !muted;
  };
  let lastHour = null;
  let greeted = false;
  let strikesLeft = 0;
  let nextStrike = 0;
  let checkedAt = -Infinity;
  let struckAt = -Infinity;

  function readClock(away, now) {
    if (now - checkedAt > ABSENT_S) {
      lastHour = null;
      strikesLeft = 0;
    }
    checkedAt = now;
    const shown = hourNow();
    if (quiet()) strikesLeft = 0;
    if (shown === null || strikesLeft > 0) return;
    const hour = Math.floor(shown);
    const turned = lastHour !== null && hour === (lastHour + 1) % 24;
    lastHour = hour;
    const arrived = !greeted && away <= ARRIVED_M && now - struckAt > JUST_STRUCK_S;
    if (!(turned || arrived) || quiet() || !canBeHeard()) return;
    strikesLeft = strikesAt(hour);
    nextStrike = now;
    struckAt = now;
    if (away > SQUARE_M) return;
    greeted = true;
    say(t('Собор бьёт час, ударов: {hours}. В карильоне башен 23 колокола.').replace('{hours}', strikesLeft));
  }

  return {
    update() {
      const walk = getWalk();
      if (!walk?.active) {
        strikesLeft = 0;
        lastHour = null;
        return;
      }
      const now = seconds();
      const away = Math.hypot(tower.x - walk.position.x, tower.z - walk.position.z) / metre;
      if (now - checkedAt >= CLOCK_CHECK_S) readClock(away, now);
      if (strikesLeft === 0 || now < nextStrike) return;
      nextStrike = now + STRIKE_GAP_S;
      strikesLeft--;
      sound.bell(Math.max(LOUDNESS_ACROSS_TOWN, 1 - away / SQUARE_M));
    },
  };
}
