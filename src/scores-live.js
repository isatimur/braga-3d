import { LEAGUE } from './scores-core.js';

export const KEY_NAME = 'braga-scores-key';
export const LEFT_NAME = 'braga-scores-left';
const LIVE_URLS = { braga: 'wss://braga-scores.isatimur-it.workers.dev/braga/live' };
const LOCAL_HOSTS = ['localhost', '127.0.0.1'];
const LINGER_MS = 45000;
const RETRY_FIRST_MS = 2000;
const RETRY_MOST_MS = 60000;
const TOO_FAST_MS = 3000;

export function liveUrl(city, { search, hostname }) {
  if (!LOCAL_HOSTS.includes(hostname)) return LIVE_URLS[city] ?? null;
  return new URLSearchParams(search).get('scoresUrl');
}

const isBetter = (game, a, b) => (LEAGUE[game].lowWins ? a < b : a > b);
const markOf = ({ game, n, ymd = '' }) => `${game} ${n} ${ymd}`;
const newKey = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

function keeper(storage, place) {
  let blocked = false, memory = null;
  return {
    read() {
      try {
        return blocked ? memory : storage().getItem(place);
      } catch {
        return memory;
      }
    },
    write(value) {
      memory = value;
      try {
        if (value) storage().setItem(place, value);
        else storage().removeItem(place);
      } catch {
        blocked = true;
      }
    },
  };
}
function listKeeper(storage, place) {
  const kept = keeper(storage, place);
  const all = () => (kept.read() ?? '').split(' ').filter(Boolean);
  return {
    all,
    add: (value) => kept.write([...all(), value].join(' ')),
    remove: (value) => kept.write(all().filter((other) => other !== value).join(' ') || null),
  };
}

export function createScoresLive({ url, results, name, today, storage = () => globalThis.localStorage, Socket = globalThis.WebSocket, onChange, onKept, onPassed, onFull, onForgotten }) {
  const state = { open: false, boards: null, mine: {}, name: null, full: false };
  const key = keeper(storage, KEY_NAME);
  const left = listKeeper(storage, LEFT_NAME);
  const sent = new Set();
  let socket = null, watched = false, busyUntil = 0, hereOn = null, retryMs = RETRY_FIRST_MS, retryTimer = null, closeTimer = null, syncTimer = null;
  let greetedAs = null, awaitsGreeting = false;

  const send = (message) => socket?.readyState === 1 && (socket.send(JSON.stringify(message)), true);
  const needed = () => watched || Date.now() < busyUntil;
  function greet() {
    greetedAs = key.read();
    awaitsGreeting = send({ t: 'hello', key: greetedAs });
    return awaitsGreeting;
  }
  function serverKnowsMe() {
    if (!state.open || awaitsGreeting) return false;
    if (key.read() === greetedAs) return true;
    greet();
    return false;
  }
  function mineIn(game) {
    const mine = state.mine[game];
    return mine && !(LEAGUE[game].daily && mine.day !== today()) ? mine : null;
  }

  function sync() {
    clearTimeout(syncTimer);
    if (!serverKnowsMe() || !key.read()) return;
    const runs = results().filter((run) => !sent.has(markOf(run)) && (!mineIn(run.game) || isBetter(run.game, run.n, mineIn(run.game).n)));
    if (!runs.length) return;
    for (const run of runs) sent.add(markOf(run));
    send({ t: 'scores', name: name(), runs });
  }
  function sayHere() {
    if (!key.read() || Date.now() >= busyUntil || hereOn === today() || !serverKnowsMe()) return;
    if (send({ t: 'here' })) hereOn = today();
  }
  function takeBoard(game, board, { by, n, old, place }) {
    state.boards[game] = board;
    const mine = state.mine[game];
    if (by === state.name) {
      if (n === null) delete state.mine[game];
      else state.mine[game] = { place, n, day: board.day };
    } else if (mine && mine.day === board.day) {
      const isAhead = n !== null && isBetter(game, n, mine.n), wasAhead = old !== null && isBetter(game, old, mine.n);
      mine.place += Number(isAhead) - Number(wasAhead);
      if (isAhead && !wasAhead) onPassed(game, by);
    }
    onChange(game);
  }
  const HEAR = {
    boards(m) {
      awaitsGreeting = false;
      sent.clear();
      Object.assign(state, { open: true, boards: m.boards, mine: m.mine, name: m.name, full: false });
      onChange(null);
      sync();
      sayHere();
    },
    board({ game, board, change }) {
      if (state.boards) takeBoard(game, board, change);
    },
    kept(m) {
      if (awaitsGreeting) return;
      Object.assign(state, { name: m.name, full: false });
      state.mine[m.game] = { place: m.place, n: m.n, day: m.day };
      onKept(m);
      onChange(m.game);
    },
    refused({ why }) {
      if (why === 'full' && !state.full) {
        state.full = true;
        onFull();
        onChange(null);
      }
      if (why !== 'fast') return;
      sent.clear();
      clearTimeout(syncTimer);
      syncTimer = setTimeout(sync, TOO_FAST_MS);
    },
    forgotten(m) {
      left.remove(m.key);
      onForgotten();
    },
  };
  function connect() {
    if (socket || !url || !Socket) return;
    clearTimeout(retryTimer);
    let opened;
    try {
      opened = new Socket(url);
    } catch (e) {
      console.info('[braga] live scores off', e.message);
      return;
    }
    socket = opened;
    opened.onopen = () => {
      for (const old of left.all()) send({ t: 'forget', key: old });
      greet();
    };
    opened.onmessage = ({ data }) => {
      let m;
      try {
        m = JSON.parse(data);
      } catch {
        return;
      }
      retryMs = RETRY_FIRST_MS;
      if (Object.hasOwn(HEAR, m?.t)) HEAR[m.t](m);
    };
    opened.onclose = () => {
      if (socket !== opened) return;
      socket = null;
      awaitsGreeting = false;
      sent.clear();
      const was = state.open;
      state.open = false;
      if (was) onChange(null);
      if (!needed()) return;
      retryTimer = setTimeout(connect, retryMs);
      retryMs = Math.min(RETRY_MOST_MS, retryMs * 2);
    };
  }
  function rest() {
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      if (watched) return;
      clearTimeout(retryTimer);
      socket?.close();
    }, LINGER_MS);
  }

  return {
    state,
    mineIn,
    get joined() { return !!key.read(); },
    watch() {
      watched = true;
      clearTimeout(closeTimer);
      connect();
    },
    unwatch() {
      watched = false;
      rest();
    },
    played() {
      if (!key.read()) return;
      busyUntil = Date.now() + LINGER_MS;
      connect();
      sync();
      sayHere();
      if (!watched) rest();
    },
    join() {
      if (!key.read()) key.write(newKey());
      if (state.open) serverKnowsMe();
      else connect();
    },
    forget() {
      const mine = key.read();
      if (!mine) return;
      left.add(mine);
      key.write(null);
      sent.clear();
      Object.assign(state, { mine: {}, name: null, full: false });
      if (!send({ t: 'forget', key: mine })) connect();
      serverKnowsMe();
      onChange(null);
    },
    finishLeaving() {
      if (!left.all().length) return;
      busyUntil = Date.now() + LINGER_MS;
      connect();
      rest();
    },
    keyChanged() {
      serverKnowsMe();
      onChange(null);
    },
  };
}
