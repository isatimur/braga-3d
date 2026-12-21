import { t, language } from './i18n.js';
import { CITY } from './city.js';
import { lisbonClock } from './traffic-model.js';
import { nudgeEvent, nudgeKey, shouldNudge, markNudged } from './event-nudge-core.js';
import './event-nudge.css';

const WAIT_LIMIT_MS = 60000;
const POLL_MS = 500;

const el = (tag, className, text) => {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
};
const localized = (o) => o?.[language] ?? o?.en ?? '';

export function initEventNudge({ entries, now = () => new Date(), onGo, kiosk = false, play = false, isBusy = () => false }) {
  const api = { active: false, entry: null, close: () => {} };
  let storage = null;
  try { storage = localStorage; } catch { return api; }
  const entry = nudgeEvent(entries, lisbonClock(now()).ymd);
  if (!entry) return api;
  const key = nudgeKey(CITY.id, entry);
  const automated = !!navigator.webdriver && new URLSearchParams(location.search).get('nudge') !== '1';
  if (!shouldNudge({ storage, key, hash: location.hash, kiosk, play, automated })) return api;
  api.entry = entry;

  let card = null;
  function close() {
    if (!card) return;
    markNudged(storage, key);
    card.remove();
    card = null;
    api.active = false;
  }
  api.close = close;

  function open() {
    if (card || location.hash) return;
    card = el('aside', 'event-nudge');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-labelledby', 'event-nudge-title');
    card.lang = language === 'pt' ? 'pt-PT' : language;
    const eyebrow = el('p', 'event-nudge-eyebrow', t('Сейчас в городе'));
    const title = el('h2', 'event-nudge-title', localized(entry.name));
    title.id = 'event-nudge-title';
    const body = el('p', 'event-nudge-body', localized(entry.blurb));
    const actions = el('div', 'event-nudge-actions');
    const later = el('button', 'event-nudge-later', t('Позже'));
    later.type = 'button';
    const go = el('button', 'event-nudge-go', t('Пойти туда пешком'));
    go.type = 'button';
    actions.append(later, go);
    card.append(eyebrow, title, body, actions);
    later.addEventListener('click', () => close());
    go.addEventListener('click', () => {
      close();
      onGo(entry);
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
    });
    document.body.append(card);
    api.active = true;
    go.focus({ preventScroll: true });
  }

  const t0 = performance.now();
  const poll = setInterval(() => {
    if (location.hash || performance.now() - t0 > WAIT_LIMIT_MS) { clearInterval(poll); return; }
    if (isBusy()) return;
    clearInterval(poll);
    (window.requestIdleCallback || ((f) => setTimeout(f, 200)))(open);
  }, POLL_MS);
  return api;
}
