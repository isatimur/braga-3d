// Kiosk mode (?kiosk=1) for a tourist-information screen or a fair stand.
//
// The cinema film loops. Any touch, click or key hands the visitor the map;
// after the idle time without input the page closes what is open, returns
// the camera and starts the film again. The URL parsing, the idle state
// machine and the link lock decision live in kiosk-core.js. This file does
// the DOM: the attract line, the locks (no selection, no menu, no outbound
// links) and the wake lock.
import { createKioskController, isLeavingLink } from './kiosk-core.js';
import { t } from './i18n.js';

// A dialog that no owner closed: ask it to cancel (its owner may veto or
// clean up on 'cancel'), then close it if it is still open.
function closeStrayDialogs() {
  for (const d of document.querySelectorAll('dialog[open]')) {
    d.dispatchEvent(new Event('cancel', { cancelable: true }));
    if (d.open) d.close();
  }
}

// startLoop: begins the film. stopFilm: ends it. goHome: closes panels (each
// through its owner) and flies the camera back; returns the milliseconds that
// flight needs.
export function installKiosk({ config, startLoop, stopFilm, goHome }) {
  const body = document.body;
  body.classList.add('is-kiosk');

  const line = document.createElement('p');
  line.className = 'kiosk-attract';
  line.setAttribute('role', 'status');
  line.textContent = t('Коснитесь, чтобы исследовать');
  body.append(line);

  const ctl = createKioskController({
    idleSec: config.idleSec,
    now: () => performance.now(),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (id) => clearTimeout(id),
    startLoop,
    stopFilm,
    goHome: () => {
      const ms = goHome();
      closeStrayDialogs();
      document.activeElement?.blur?.();
      return ms;
    },
    onMode: (mode) => body.classList.toggle('is-kiosk-loop', mode === 'loop'),
  });
  // capture phase: the film's own handlers and the map see the tap after this
  for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'pad-used']) {
    window.addEventListener(type, ctl.onInput, { capture: true, passive: true });
  }
  setInterval(ctl.tick, 1000);
  // a hidden tab does not count as idle time
  document.addEventListener('visibilitychange', () => ctl.setHidden(document.visibilityState === 'hidden'));

  // locks: a public screen keeps no selection, no menu and no way out
  for (const type of ['contextmenu', 'selectstart', 'dragstart']) {
    document.addEventListener(type, (e) => {
      // a text field keeps its own selection and menu
      if (e.target instanceof Element && e.target.closest('input, textarea')) return;
      e.preventDefault();
    });
  }
  // a link that changes anything but the hash would leave the page. The
  // attribute, not .href: an SVG <a> has no string href.
  function lockLinks(e) {
    const a = e.target instanceof Element ? e.target.closest('a') : null;
    const href = a && (a.getAttribute('href') ?? a.getAttribute('xlink:href'));
    if (href != null && isLeavingLink(href, location)) e.preventDefault();
  }
  document.addEventListener('click', lockLinks, true);
  document.addEventListener('auxclick', lockLinks, true);
  window.addEventListener('beforeinstallprompt', (e) => e.preventDefault());

  // keep the screen awake; the browser drops the lock when the tab hides
  let lock = null;
  let pending = false;
  async function keepAwake() {
    if (pending || lock || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
    pending = true;
    try {
      const mine = await navigator.wakeLock.request('screen');
      lock = mine;
      // release only clears its own lock, not a newer one
      mine.addEventListener('release', () => {
        if (lock === mine) lock = null;
      });
    } catch {
      // refused (low battery, no permission): the screen may sleep
    } finally {
      pending = false;
    }
  }
  keepAwake();
  document.addEventListener('visibilitychange', keepAwake);

  ctl.enterLoop();
  return { idle: ctl.idle, filmEnded: ctl.filmEnded };
}
