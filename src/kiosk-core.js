// Kiosk mode, the parts with no DOM: the URL parameters, the idle state
// machine, the controller that drives it and the link lock decision.
//
// ?kiosk=1 turns it on (a bare ?kiosk too; 0, false, off and no turn it off).
// &places=id1,id2 limits and orders the film; &idle=N is the seconds without
// input before the reset. Everything here takes the clock, the timers and the
// side effects as arguments, so a test never waits.

export const DEFAULT_IDLE_SEC = 90;
const MIN_IDLE_SEC = 5; // a shorter wait resets under a visitor who is still reading
const MAX_IDLE_SEC = 3600;
// the camera's fly-home on a reset: main.js flies for HOME_FLY_SEC, the
// controller waits homeDelayMs() before it starts the film again
export const HOME_FLY_SEC = 1.2;
export const homeDelayMs = () => HOME_FLY_SEC * 1000 + 100;

// search: location.search. known: the ids a place may name (landmarks); when
// it is missing, every id passes. Returns null when kiosk mode is off.
export function parseKiosk(search, known) {
  const q = new URLSearchParams(search || '');
  const on = q.get('kiosk');
  // a present parameter means on, unless it says no
  if (on === null || ['0', 'false', 'off', 'no'].includes(on.trim().toLowerCase())) return null;
  const ids = new Set(known || []);
  const places = [];
  for (const raw of (q.get('places') || '').split(',')) {
    const id = raw.trim();
    // unknown ids drop out; a repeated id keeps its first place
    if (!id || places.includes(id) || (known && !ids.has(id))) continue;
    places.push(id);
  }
  const idle = Number(q.get('idle'));
  // Infinity clamps to the longest wait; NaN, zero and negatives fall back
  const idleSec = idle > 0 ? Math.min(MAX_IDLE_SEC, Math.max(MIN_IDLE_SEC, idle)) : DEFAULT_IDLE_SEC;
  return { places, idleSec };
}

// Two states. 'loop': the film plays and the attract line shows. 'explore':
// the visitor has the map. Every call returns the action the caller does:
// 'explore' (stop the film), 'reset' (close panels, restart the film) or null.
export function createIdle(idleSec, now = 0) {
  let state = 'loop';
  let last = now;
  return {
    get state() {
      return state;
    },
    // any touch, click or key
    input(at) {
      last = at;
      if (state === 'loop') {
        state = 'explore';
        return 'explore';
      }
      return null;
    },
    // call on a timer
    tick(at) {
      if (state === 'explore' && at - last >= idleSec * 1000) {
        state = 'loop';
        last = at;
        return 'reset';
      }
      return null;
    },
    // the tab was hidden: count from now, so a wake from sleep does not reset at once
    resume(at) {
      last = at;
    },
    // the film restarts for another reason: put the machine back in the loop
    loop(at) {
      state = 'loop';
      last = at;
    },
  };
}

// The film order for ?places=: the named places in the given order, unknown
// ids and repeats dropped; a place with no authored shot gets a plain orbit by
// day. known: anything with has(id). Nothing usable: the whole authored film.
export function pickOrder(places, known, cinemaOrder) {
  const authored = new Map(cinemaOrder.map((o) => [o.id, o]));
  const seen = new Set();
  const chosen = [];
  for (const id of places || []) {
    if (!known.has(id) || seen.has(id)) continue;
    seen.add(id);
    chosen.push(authored.get(id) || { id, shot: 'orbit', dur: 10, time: 'day' });
  }
  return chosen.length ? chosen : cinemaOrder.filter((o) => known.has(o.id));
}

// True when following this link would leave the page: anything that differs
// from the current URL in more than the hash (scheme, host, path or query),
// and any link that does not parse. href: the attribute as written (an SVG
// <a> has no .href string); loc: location.
export function isLeavingLink(href, loc) {
  if (href == null) return false;
  let to;
  let here;
  try {
    here = new URL(loc.href);
    to = new URL(href, here);
  } catch {
    return true;
  }
  return to.protocol !== here.protocol || to.host !== here.host || to.pathname !== here.pathname || to.search !== here.search;
}

// The kiosk orchestration, with no DOM. now(): the clock in ms. setTimer and
// clearTimer: setTimeout and clearTimeout. startLoop: begins the film;
// stopFilm: ends it; goHome: closes what the visitor opened, flies the camera
// back and returns the ms that takes; onMode('loop' | 'explore'): the page
// shows the attract line or not.
export function createKioskController({ idleSec, now, setTimer, clearTimer, startLoop, stopFilm, goHome, onMode }) {
  const idle = createIdle(idleSec, now());
  let startTimer = 0;
  let hidden = false;

  function enterLoop(delay = 0) {
    idle.loop(now());
    onMode('loop');
    clearTimer(startTimer);
    // an input in the meantime leaves the loop: the film then must not start
    startTimer = setTimer(() => idle.state === 'loop' && startLoop(), delay);
  }
  return {
    idle,
    enterLoop,
    // any touch, click or key
    onInput() {
      if (idle.input(now()) !== 'explore') return;
      clearTimer(startTimer);
      onMode('explore');
      stopFilm();
    },
    // call about once a second; a hidden tab does not count
    tick() {
      if (hidden || idle.tick(now()) !== 'reset') return;
      enterLoop(goHome());
    },
    setHidden(h) {
      hidden = h;
      if (!h) idle.resume(now());
    },
    // the film reached its last chapter: play it again. In explore it is not
    // the kiosk's film (the visitor started a film of their own): leave it.
    filmEnded() {
      if (idle.state === 'loop') enterLoop(50); // not in the rig's own update
    },
  };
}
