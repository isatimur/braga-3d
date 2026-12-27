export const GAME = 'passas';
export const CHIMES = 12;
export const CHIME_EVERY_S = 2;
export const PERFECT_S = 0.17;
export const GOOD_S = 0.42;
export const PERFECT_POINTS = 100;
export const GOOD_POINTS = 60;
export const MOST_POINTS = CHIMES * PERFECT_POINTS;
export const FULL_MOUTH_S = 0.9;
export const RISE_LEAD_S = 0.9;
export const REHEARSAL_COUNT_S = 5;
export const EVE_OPENS_S = 600;
export const BIG_COUNT_S = 10;
export const CHIMES_END_S = (CHIMES - 1) * CHIME_EVERY_S + GOOD_S;
export const SKY_FROM_S = CHIMES * CHIME_EVERY_S;
const SKY_LONG_S = 46;
const SKY_SHORT_S = 16;
export const YEAR_LASTS_S = 11;
const FINALE_EVERY_S = 0.42;
const TRUST_CLOCK_MS = 1500;
export const SLOW_ANSWER_MS = 2000;
export const NOTICES_S = [EVE_OPENS_S, 60];
const NOTICE_LASTS_S = 5;
export const LAST_CALL_S = 120;
export const SHELL_COLOURS = [0xffc14a, 0xff3b4d, 0x3f9bff, 0x35d67a, 0xff5fc0, 0xb58cff, 0xfff1d0];
const GOLD = 0xffc14a;
const KINDS = ['peony', 'willow', 'ring', 'peony', 'heart', 'palm'];

export const newYearAt = (year) => Date.UTC(year, 0, 1);

export function showYear(now) {
  const date = new Date(now);
  return date.getUTCMonth() < 6 ? date.getUTCFullYear() : date.getUTCFullYear() + 1;
}

export const noticeAt = (time) => NOTICES_S.find((before) => time >= -before && time < NOTICE_LASTS_S - before) ?? null;

export const sinceMidnight = (now) => (now - newYearAt(showYear(now))) / 1000;

export function clockShift(sentAt, gotAt, serverDate) {
  const server = Date.parse(serverDate ?? '');
  if (!Number.isFinite(server)) return 0;
  const shift = server + 500 - (sentAt + gotAt) / 2;
  return Math.abs(shift) < TRUST_CLOCK_MS + (gotAt - sentAt) / 2 ? 0 : shift;
}

export function countdown(seconds) {
  const left = Math.max(0, Math.ceil(seconds));
  const pair = (n) => String(n).padStart(2, '0');
  return { days: Math.floor(left / 86400), clock: [left / 3600 % 24, left / 60 % 60, left % 60].map((n) => pair(Math.floor(n))).join(':') };
}

export const chimeAt = (index) => index * CHIME_EVERY_S;

export function createRaisins() {
  const state = { eaten: Array(CHIMES).fill(null), points: 0, wasted: 0 };
  let fullUntil = -Infinity;
  return {
    state,
    press(time) {
      if (time < fullUntil) return { did: 'full' };
      const index = Math.min(CHIMES - 1, Math.max(0, Math.round(time / CHIME_EVERY_S)));
      const off = Math.abs(time - chimeAt(index));
      if (off > GOOD_S || state.eaten[index]) {
        fullUntil = time + FULL_MOUTH_S;
        state.wasted++;
        return { did: 'early' };
      }
      const did = off <= PERFECT_S ? 'perfect' : 'good';
      state.eaten[index] = did;
      state.points += did === 'perfect' ? PERFECT_POINTS : GOOD_POINTS;
      return { did, index };
    },
    count: () => state.eaten.filter(Boolean).length,
  };
}

export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const greetingShell = (index, kind) => ({
  at: chimeAt(index) + RISE_LEAD_S,
  kind: kind === 'perfect' ? 'willow' : 'peony',
  colour: kind === 'perfect' ? GOLD : SHELL_COLOURS[index % SHELL_COLOURS.length],
  x: (index % 2 ? 1 : -1) * (12 + (index % 4) * 9),
  y: 82 + (index % 3) * 13,
  size: kind === 'perfect' ? 30 : 21,
});

export function skyProgramme(year, share = 1) {
  const random = seeded(year);
  const long = SKY_SHORT_S + (SKY_LONG_S - SKY_SHORT_S) * Math.min(1, Math.max(0, share));
  const shells = [];
  let at = 0;
  while (at < long) {
    const done = at / long;
    const kind = KINDS[Math.floor(random() * KINDS.length)];
    const pair = random() < 0.35 && kind !== 'heart';
    const x = (random() * 2 - 1) * 58, y = 82 + random() * 44, size = 23 + random() * 15;
    const colour = SHELL_COLOURS[Math.floor(random() * SHELL_COLOURS.length)];
    shells.push({ at: SKY_FROM_S + at, kind, colour, x, y, size });
    if (pair) shells.push({ at: SKY_FROM_S + at, kind, colour, x: -x, y, size });
    at += 1.15 - done * 0.6 + random() * 0.4;
  }
  const yearAt = SKY_FROM_S + long + 1.5;
  shells.push({ at: yearAt, kind: 'year', text: String(year), colour: GOLD, x: 0, y: 104, size: 27 });
  for (let n = 0; n < 8; n++) shells.push({ at: yearAt + 5.2 + n * FINALE_EVERY_S, kind: 'willow', colour: n % 2 ? GOLD : 0xfff1d0, x: (n % 2 ? 1 : -1) * (12 + n * 7), y: 122 + (n % 3) * 12, size: 38 });
  return { shells, endS: yearAt + YEAR_LASTS_S };
}

export const wholeShow = (year) => {
  const { shells, endS } = skyProgramme(year);
  return { shells: [...Array.from({ length: CHIMES }, (_, index) => greetingShell(index, 'perfect')), ...shells], endS };
};

const FLASH_FALLS = 3.6;
const FLASH_LASTS_S = 1.4;
const FLASH_MOST = 0.55;
export function flashAt(shells, time) {
  const light = [0, 0, 0];
  for (const { at, colour, size } of shells) {
    const age = time - at;
    if (age < 0 || age > FLASH_LASTS_S) continue;
    const strong = Math.min(1, age * 12) * Math.exp(-FLASH_FALLS * age) * (size / 38);
    [16, 8, 0].forEach((shift, k) => { light[k] += (((colour >> shift) & 255) / 255) * strong; });
  }
  return light.map((k) => Math.min(FLASH_MOST, k * FLASH_MOST));
}
