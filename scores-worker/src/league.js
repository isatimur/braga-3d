import { lisbonDay } from '../../src/festas-core.js';
import { isName, isScore, LEAGUE } from '../../src/scores-core.js';
import { MOVE_MS } from '../../worker/src/climb-judge.js';
import { ANIMALS, COLOURS } from '../../worker/src/names.js';

export const TOP = 10;
export const JOINS_A_DAY = { place: 30, network: 100, city: 1000 };
export const RECORDS_A_DAY = { player: 100, place: 300, network: 1000, city: 8000 };
const PLACE_GROUPS = 4;
const NETWORK_GROUPS = 3;
export const MESSAGES_AT_ONCE = 8;
const MESSAGE_EVERY_MS = 1000;
const SCORE_EVERY_MS = 2500;
const FORGET_AFTER_DAYS = 365;
const DAY_MS = 86_400_000;
const MOVES_MAX = 400;
const NAME_TRIES = 20;
const KEY_RE = /^[0-9a-f]{32}$/;
const ALL_TIME = 0;

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, seen INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS players_by_seen ON players (seen)',
  'CREATE TABLE IF NOT EXISTS runs (game TEXT NOT NULL, period INTEGER NOT NULL, player TEXT NOT NULL, n REAL NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (game, period, player))',
  'CREATE INDEX IF NOT EXISTS runs_by_result ON runs (game, period, n, at)',
  'CREATE INDEX IF NOT EXISTS runs_by_player ON runs (player)',
  'CREATE TABLE IF NOT EXISTS sizes (game TEXT NOT NULL, period INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (game, period))',
  'CREATE TRIGGER IF NOT EXISTS runs_added AFTER INSERT ON runs BEGIN INSERT INTO sizes (game, period, n) VALUES (NEW.game, NEW.period, 1) ON CONFLICT (game, period) DO UPDATE SET n = n + 1; END',
  'CREATE TRIGGER IF NOT EXISTS runs_removed AFTER DELETE ON runs BEGIN UPDATE sizes SET n = n - 1 WHERE game = OLD.game AND period = OLD.period; END',
  'CREATE TABLE IF NOT EXISTS banned (id TEXT PRIMARY KEY)',
  'CREATE TABLE IF NOT EXISTS days (number INTEGER PRIMARY KEY, salt TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS counts (who TEXT PRIMARY KEY, n INTEGER NOT NULL)',
];

const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
const hashOf = async (value) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
export const isKey = (key) => typeof key === 'string' && KEY_RE.test(key);
export const playerId = (key) => hashOf(`braga-scores:${key}`);

export function placeOf(address, groups = PLACE_GROUPS) {
  if (!address.includes(':') || address.includes('.')) return address;
  const [head, tail] = address.toLowerCase().split('::');
  const first = head ? head.split(':') : [], last = tail ? tail.split(':') : [];
  const gap = tail === undefined ? 0 : 8 - first.length - last.length;
  return [...first, ...Array(Math.max(0, gap)).fill('0'), ...last].slice(0, groups).map((group) => parseInt(group, 16).toString(16)).join(':');
}

export function createLeague({ sql, judge, now = Date.now, random = (n) => crypto.getRandomValues(new Uint8Array(n)) }) {
  for (const statement of SCHEMA) sql(statement);
  const boards = new Map();

  const dayNumber = () => Math.floor(now() / DAY_MS);
  const today = () => lisbonDay(new Date(now())).ymd;
  const periodOf = (game) => (LEAGUE[game].daily ? today() : ALL_TIME);
  const order = (game) => (LEAGUE[game].lowWins ? 'ASC' : 'DESC');
  const ahead = (game) => (LEAGUE[game].lowWins ? '<' : '>');
  const better = (game, a, b) => (LEAGUE[game].lowWins ? a < b : a > b);

  const counted = (who) => sql('SELECT n FROM counts WHERE who = ?', who)[0]?.n ?? 0;
  const count = (who) => sql('INSERT INTO counts (who, n) VALUES (?, 1) ON CONFLICT (who) DO UPDATE SET n = n + 1', who);
  const joinLimits = ({ place, network }) => [[`joins place ${place}`, JOINS_A_DAY.place], [`joins network ${network}`, JOINS_A_DAY.network], ['joins', JOINS_A_DAY.city]];
  const recordLimits = (player, { place, network }) => [[`records player ${player}`, RECORDS_A_DAY.player], [`records place ${place}`, RECORDS_A_DAY.place], [`records network ${network}`, RECORDS_A_DAY.network], ['records', RECORDS_A_DAY.city]];
  const usedUp = (limits) => limits.some(([who, most]) => counted(who) >= most);
  const use = (limits) => limits.forEach(([who]) => count(who));

  function openDay() {
    const day = dayNumber();
    const [known] = sql('SELECT salt FROM days WHERE number = ?', day);
    if (known) return known.salt;
    const salt = hex(random(16));
    const tooOld = day - FORGET_AFTER_DAYS;
    sql('DELETE FROM days');
    sql('DELETE FROM counts');
    sql('INSERT INTO days (number, salt) VALUES (?, ?)', day, salt);
    sql('DELETE FROM runs WHERE period != ? AND period < ?', ALL_TIME, today());
    sql('DELETE FROM sizes WHERE period != ? AND period < ?', ALL_TIME, today());
    sql('DELETE FROM runs WHERE player IN (SELECT id FROM players WHERE seen < ?)', tooOld);
    sql('DELETE FROM players WHERE seen < ?', tooOld);
    boards.clear();
    return salt;
  }

  function readBoard(game, period) {
    const rows = sql(`SELECT p.name AS name, r.n AS n FROM runs r JOIN players p ON p.id = r.player WHERE r.game = ? AND r.period = ? ORDER BY r.n ${order(game)}, r.at LIMIT ${TOP}`, game, period);
    const players = sql('SELECT n FROM sizes WHERE game = ? AND period = ?', game, period)[0]?.n ?? 0;
    return { day: period, players, rows: rows.map((row) => ({ place: 1 + rows.filter((other) => better(game, other.n, row.n)).length, name: row.name, n: row.n })) };
  }
  function board(game) {
    const period = periodOf(game);
    if (boards.get(game)?.day !== period) boards.set(game, Object.defineProperty(readBoard(game, period), 'standings', { value: new Map() }));
    return boards.get(game);
  }
  const runOf = (game, player) => sql('SELECT n FROM runs WHERE game = ? AND period = ? AND player = ?', game, periodOf(game), player)[0]?.n ?? null;
  function standing(game, player) {
    const n = runOf(game, player);
    if (n === null) return null;
    const [{ before }] = sql(`SELECT COUNT(*) AS before FROM runs WHERE game = ? AND period = ? AND n ${ahead(game)} ?`, game, periodOf(game), n);
    return { place: before + 1, n, day: periodOf(game) };
  }
  function knownStanding(game, player) {
    const { standings } = board(game);
    if (!standings.has(player)) standings.set(player, standing(game, player));
    return standings.get(player);
  }
  const nameOf = (player) => sql('SELECT name FROM players WHERE id = ?', player)[0]?.name ?? null;
  const isTaken = (name) => sql('SELECT 1 AS yes FROM players WHERE name = ?', name).length > 0;
  const isBanned = (player) => sql('SELECT 1 AS yes FROM banned WHERE id = ?', player).length > 0;
  const seen = (player) => sql('UPDATE players SET seen = ? WHERE id = ? AND seen != ?', dayNumber(), player, dayNumber());

  function freeName(wish) {
    if (isName(wish) && !isTaken(wish)) return wish;
    for (let i = 0; i < NAME_TRIES; i++) {
      const [animal, colour, high, low] = random(4);
      const name = `${ANIMALS[animal % ANIMALS.length]} ${COLOURS[colour % COLOURS.length]} ${10 + ((high * 256 + low) % 9990)}`;
      if (!isTaken(name)) return name;
    }
    return null;
  }
  function join(player, wish, origin) {
    const known = nameOf(player);
    if (known) {
      seen(player);
      return known;
    }
    if (isBanned(player) || usedUp(joinLimits(origin))) return null;
    const name = freeName(wish);
    if (!name) return null;
    sql('INSERT INTO players (id, name, seen) VALUES (?, ?, ?)', player, name, dayNumber());
    use(joinLimits(origin));
    return name;
  }

  function climbTime(ymd, trail) {
    if (ymd !== today() || !Array.isArray(trail) || trail.length < 2 || trail.length > MOVES_MAX) return null;
    const climb = judge.start(ymd);
    if (!climb || trail[0]?.[1] !== climb.hold) return null;
    for (const step of trail.slice(1)) {
      if (!Array.isArray(step) || !Number.isFinite(step[0]) || !Number.isInteger(step[1]) || climb.over) return null;
      if (!judge.move(climb, step[1], Math.round(step[0] * 1000))) return null;
    }
    return climb.over === 'top' ? Math.round((climb.ms + MOVE_MS) / 100) / 10 : null;
  }

  function forget(player) {
    const name = nameOf(player);
    const shown = sql('SELECT game, period, n FROM runs WHERE player = ?', player).filter(({ game, period }) => Object.hasOwn(LEAGUE, game) && period === periodOf(game));
    sql('DELETE FROM runs WHERE player = ?', player);
    sql('DELETE FROM players WHERE id = ?', player);
    for (const { game } of shown) boards.delete(game);
    return shown.map(({ game, n }) => ({ game, by: name, old: n, n: null, place: null }));
  }

  return {
    today,
    openDay,
    board,
    standing,
    nameOf,
    seen,
    forget,
    async originOf(address) {
      const salt = openDay();
      return { place: await hashOf(`${salt}:${placeOf(address)}`), network: await hashOf(`${salt}:${placeOf(address, NETWORK_GROUPS)}`) };
    },
    boards() {
      openDay();
      return Object.fromEntries(Object.keys(LEAGUE).map((game) => [game, board(game)]));
    },
    standings: (player) => Object.fromEntries(Object.keys(LEAGUE).map((game) => [game, knownStanding(game, player)]).filter(([, at]) => at)),
    score(player, { game, n, ymd, trail, name: wish }, origin = {}) {
      if (!Object.hasOwn(LEAGUE, game)) return { refused: 'game' };
      const value = game === 'climb' ? climbTime(ymd, trail) : n;
      if (!isScore(game, value)) return { refused: 'score' };
      openDay();
      const old = runOf(game, player);
      const record = old === null || better(game, value, old);
      const limits = recordLimits(player, origin);
      if (record && usedUp(limits)) return { refused: 'full' };
      const name = join(player, wish, origin);
      if (!name) return { refused: 'full' };
      if (record) {
        sql('INSERT INTO runs (game, period, player, n, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (game, period, player) DO UPDATE SET n = excluded.n, at = excluded.at', game, periodOf(game), player, value, now());
        use(limits);
        boards.delete(game);
      }
      return { name, record, old, players: board(game).players, ...standing(game, player) };
    },
    ban(name) {
      const player = sql('SELECT id FROM players WHERE name = ?', name)[0]?.id;
      if (!player) return null;
      sql('INSERT OR IGNORE INTO banned (id) VALUES (?)', player);
      return forget(player);
    },
  };
}

export function createDesk({ league, send, everyone, seatOf, setSeat, now = Date.now }) {
  const tabsOf = (player) => [...everyone()].filter((socket) => seatOf(socket)?.player === player);
  function announce({ game, ...change }) {
    const board = league.board(game);
    for (const socket of everyone()) send(socket, { t: 'board', game, board, change });
  }
  function spend(seat) {
    const rested = (now() - (seat.heard ?? now())) / MESSAGE_EVERY_MS;
    return { ...seat, heard: now(), free: Math.min(MESSAGES_AT_ONCE, (seat.free ?? MESSAGES_AT_ONCE) + rested) - 1 };
  }
  async function greet(socket, seat, key) {
    const player = isKey(key) ? await playerId(key) : null;
    send(socket, { t: 'boards', day: league.today(), boards: league.boards(), name: player && league.nameOf(player), mine: player ? league.standings(player) : {} });
    return { ...seat, player, greeted: true };
  }
  function keep(socket, seat, { runs, name }) {
    if (now() - (seat.at ?? 0) < SCORE_EVERY_MS) {
      send(socket, { t: 'refused', why: 'fast' });
      return seat;
    }
    const oneForEachGame = new Map(runs.slice(0, Object.keys(LEAGUE).length).map((run) => [run?.game, run]));
    for (const run of oneForEachGame.values()) {
      const { refused, ...kept } = league.score(seat.player, { ...run, name }, seat.origin);
      if (refused) {
        send(socket, { t: 'refused', why: refused, game: run?.game });
        continue;
      }
      for (const tab of new Set([socket, ...tabsOf(seat.player)])) send(tab, { t: 'kept', game: run.game, ...kept });
      if (kept.record) announce({ game: run.game, by: kept.name, old: kept.old, n: kept.n, place: kept.place });
    }
    return { ...seat, at: now() };
  }
  async function leave(socket, seat, key) {
    const player = await playerId(key);
    const changes = league.forget(player);
    for (const tab of tabsOf(player)) setSeat(tab, { ...seatOf(tab), player: null });
    send(socket, { t: 'forgotten', key });
    changes.forEach(announce);
    return seat.player === player ? { ...seat, player: null } : seat;
  }
  return {
    announce,
    async hear(socket, before, raw) {
      const seat = spend(before);
      if (seat.free < 0) return null;
      let m;
      try {
        m = JSON.parse(raw);
      } catch {
        return seat;
      }
      if (m?.t === 'hello') return greet(socket, seat, m.key);
      if (m?.t === 'forget' && isKey(m.key)) return leave(socket, seat, m.key);
      if (!seat.player) return seat;
      if (m?.t === 'here') league.seen(seat.player);
      if (m?.t === 'scores' && Array.isArray(m.runs)) return keep(socket, seat, m);
      return seat;
    },
  };
}
