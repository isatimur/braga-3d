// The calendar of traditions and events in the browser (docs/specs/calendar.md
// section 4): loads <data dir>/calendar.json once and answers the crowd
// question for streetscape.js. The rules live in calendar-core.js (pure).
//
//   loadCalendar()               -> Promise<Entry[]>, never rejects
//   calendarCrowdAt(ymd, hour)   -> 'festival-night' | null
//   mountCalendar(ctx)           -> { close({ focus }) }: the "In the city"
//                                   tool, its list and its cards (4.2)
import { crowdAt, listAt } from './calendar-core.js';
import { dataPath, cityT } from './city.js';
import { assetUrl } from './data.js';
import { t, language, locale } from './i18n.js';
import { mountTool } from './ui.js';
import { lisbonClock } from './traffic-model.js';
import './calendar.css';

let entries = [];
let load = null;

// Fetches once (as preloadQuest does); a missing file (404, or the SPA
// fallback's HTML), a rejected fetch or a bad body resolves to [].
export function loadCalendar() {
  load ??= (async () => {
    const file = dataPath('calendar.json');
    let res;
    try {
      res = await fetch(assetUrl(file), { cache: 'no-cache' });
    } catch (e) {
      console.info(`[braga] ${file} unavailable (${e.message}); no calendar.`);
      return [];
    }
    if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) {
      console.info(`[braga] ${file} unavailable (HTTP ${res.status}); no calendar.`);
      return [];
    }
    try {
      const doc = await res.json();
      if (!Array.isArray(doc?.entries)) {
        console.warn(`[braga] ${file}: no entries array; no calendar.`);
        return [];
      }
      entries = doc.entries;
      return entries;
    } catch (e) {
      console.warn(`[braga] ${file} does not parse (${e.message}); no calendar.`);
      return [];
    }
  })();
  return load;
}

// the crowd for the scene date and the crowd's hour; null before the load
export function calendarCrowdAt(ymd, hour) {
  return crowdAt(entries, ymd, hour);
}

// ------------------------------------------------------------ the tool and panel
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const ymdNum = (s) => Number(String(s).slice(0, 10).replaceAll('-', ''));
const utcOf = (s) => {
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
const hostOf = (url) => {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return url;
  }
};

// a calendar page with two rings: the tool and the walk menu item
const CAL = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.2" y="3.2" width="11.6" height="10.6" rx="1.6" /><path d="M2.2 6.6h11.6M5.4 1.8v2.8M10.6 1.8v2.8" /></svg>';

// ctx: { entries, now: () => Date (the scene clock), onGo: (entry) =>
// Promise<boolean>, onOpen: () => void, toast: ui.toast, hud, getMode }.
// Without hud the panel is never shown in walk mode: main.js closes it in
// startMode and on walk entry. Under hud (docs/specs/hud-one-v1.md, The
// calendar) the list and cards open as the HUD sheet 'calendar', from the
// map tool and from the walk menu; "Go there" shows in map mode only.
export function mountCalendar({ entries: list, now, onGo, onOpen, toast, hud = null, getMode = () => 'map' }) {
  const fmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const range = (e) => {
    try {
      return fmt.formatRange(utcOf(e.start), utcOf(e.end));
    } catch {
      return `${fmt.format(utcOf(e.start))} – ${fmt.format(utcOf(e.end))}`;
    }
  };
  const fine = matchMedia('(pointer: fine)');
  const toolsToggle = () => document.getElementById('tools-toggle');

  const btn = el('button', 'tool mode-btn');
  btn.type = 'button';
  btn.id = 'calendar-toggle';
  btn.title = cityT('Праздники и события: {city}');
  btn.setAttribute('aria-controls', 'calendar');
  btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML = CAL;
  btn.append(el('span', 'mode-label', t('В городе')));
  mountTool(btn, 'modes', { closes: true });

  const panel = el('section', 'calendar glass');
  panel.id = 'calendar';
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-labelledby', 'calendar-title');
  panel.hidden = true;
  const head = el('div', 'calendar-head');
  const title = el('h2', null, t('В городе'));
  title.id = 'calendar-title';
  const closeBtn = el('button', 'calendar-close', '×');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', t('Закрыть'));
  head.append(title, closeBtn);
  const body = el('div', 'calendar-body');
  // under hud this node is the sheet's content (the .calendar-sheet rules)
  if (hud) body.classList.add('calendar-sheet');
  panel.append(head, body);
  document.body.append(panel);

  let open = false;
  let opener = null; // the list item that opened the card

  function renderList() {
    body.replaceChildren();
    const ymd = lisbonClock(now()).ymd;
    const { current, upcoming, toVerify } = listAt(list, ymd);
    const groups = [
      ['current', t('Сейчас'), current],
      ['upcoming', t('Скоро'), upcoming],
      ['to-verify', t('Даты уточняются'), toVerify],
    ];
    for (const [key, label, rows] of groups) {
      if (!rows.length) continue;
      const g = el('div', 'calendar-group');
      g.dataset.group = key;
      g.append(el('h3', null, label));
      for (const e of rows) {
        const item = el('button', 'calendar-item');
        item.type = 'button';
        item.dataset.id = e.id;
        item.dataset.year = String(e.year);
        item.append(el('span', 'calendar-item-name', e.name?.[language] ?? e.id));
        if (e.start && e.end) item.append(el('span', 'calendar-item-date', range(e)));
        item.addEventListener('click', () => renderCard(e, item));
        g.append(item);
      }
      body.append(g);
    }
    body.scrollTop = 0;
  }

  function sourceLine(e) {
    const p = el('p', 'calendar-source');
    const [before, after = ''] = t('Источник: {source}, проверено {date}').split('{source}');
    p.append(document.createTextNode(before));
    const host = hostOf(e.source_url);
    if (typeof e.source_url === 'string' && e.source_url.startsWith('https://')) {
      const a = el('a', null, host);
      a.href = e.source_url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      p.append(a);
    } else p.append(document.createTextNode(host));
    p.append(document.createTextNode(after.replace('{date}', fmt.format(utcOf(e.verified_on)))));
    return p;
  }

  function renderCard(e, item) {
    opener = item;
    body.replaceChildren();
    const card = el('article', 'calendar-card');
    card.dataset.id = e.id;
    card.dataset.year = String(e.year);
    const back = el('button', 'calendar-to-list', t('К списку'));
    back.type = 'button';
    back.addEventListener('click', () => {
      const id = e.id, year = String(e.year);
      renderList();
      if (fine.matches) body.querySelector(`.calendar-item[data-id="${CSS.escape(id)}"][data-year="${year}"]`)?.focus({ preventScroll: true });
    });
    card.append(back, el('h3', null, e.name?.[language] ?? e.id));
    const dated = !!(e.start && e.end);
    if (dated) card.append(el('p', 'calendar-card-date', range(e)));
    card.append(el('p', 'calendar-blurb', e.blurb?.[language] ?? ''));
    // "Go there" in map mode only (hud-one-v1 D9); without hud getMode is 'map'
    if (dated && e.visit && getMode() === 'map') {
      const go = el('button', null, t('Перенестись туда'));
      go.type = 'button';
      go.id = 'calendar-go';
      go.addEventListener('click', async () => {
        go.disabled = true;
        // the panel closes on the click, whatever the result (round 5 readiness-5-10)
        close({ focus: false });
        let began = false;
        try {
          began = await onGo(e);
        } catch (err) {
          console.warn('[braga] calendar: the visit failed', err);
        }
        go.disabled = false;
        if (began) toast(t('Сцена показывает день события: {date}. Выход из прогулки вернёт сегодня.').replace('{date}', fmt.format(utcOf(e.visit.at))), 6000);
      });
      card.append(go);
    }
    card.append(sourceLine(e));
    if (e.status === 'press' || e.status === 'computed') card.append(el('p', 'calendar-unconfirmed', t('Дата ещё не подтверждена на официальном сайте')));
    if (language !== 'ru' && !(e.name?.reviewed && e.blurb?.reviewed)) card.append(el('p', 'calendar-unreviewed hud-foot', t('Текст ещё не проверен носителем языка')));
    body.append(card);
    body.scrollTop = 0;
    if (fine.matches) back.focus({ preventScroll: true });
  }

  // under hud: the bookkeeping of close(); the shell calls it on ×, Esc, the
  // one-sheet rule and setMode, so the next tap opens the sheet again
  function onClose() {
    if (!open) return;
    open = false;
    btn.setAttribute('aria-expanded', 'false');
    opener = null;
  }
  function show() {
    if (hud) {
      // the map exclusion rule (main.js onSheet) closes the legacy panels
      open = true;
      btn.setAttribute('aria-expanded', 'true');
      renderList();
      hud.open('calendar', body, { height: 'peek', title: t('В городе'), onClose, focus: fine.matches ? (body.querySelector('.calendar-item') ?? false) : false });
      return;
    }
    onOpen?.();
    open = true;
    panel.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    renderList(); // opening always shows the list
    if (fine.matches) (body.querySelector('.calendar-item') || closeBtn).focus({ preventScroll: true });
  }
  function close({ focus = true } = {}) {
    if (!open) return;
    if (hud) {
      onClose();
      hud.close('calendar'); // its onClose returns at once: open is false
      return;
    }
    const inside = panel.contains(document.activeElement);
    open = false;
    panel.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    opener = null;
    if (focus && inside) toolsToggle()?.focus({ preventScroll: true });
  }
  btn.addEventListener('click', () => (open ? close() : show()));
  closeBtn.addEventListener('click', () => close());
  // the walk menu item (hud-one-v1, The calendar)
  hud?.menu.add({ id: 'calendar', label: t('В городе'), group: 'city', order: 10, icon: CAL, modes: ['walk'], onPress: () => (open ? close() : show()) });
  // Esc closes the panel before main.js sees the key (as guide.js does);
  // under hud the shell's Esc closes the sheet
  window.addEventListener(
    'keydown',
    (e) => {
      if (hud || e.key !== 'Escape' || !open || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    },
    true,
  );
  return {
    close,
    get open() {
      return open;
    },
  };
}
