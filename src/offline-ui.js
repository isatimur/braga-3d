// "Download Braga for offline": the panel and its two entry points (the header
// menu sheet, and the HUD v2 menu). Docs: docs/specs/mobile-app-v1.md, "Offline pack".
// Nothing here downloads by itself: the user taps Download. canOfferOfflinePack()
// (src/net-adapt.js) only adds a hint and a dot when the line is good.
import './offline.css';
import { t } from './i18n.js';
import { canOfferOfflinePack } from './net-adapt.js';
import { createPackClient, formatBytes } from './pack-client.js';
import { apiOrigin } from './api-origin.js';
import { presetPacks, presetBytes, presetOf, needsWifi } from './offline-presets.js';

// The Russian text is the source key of src/locales/ui.js; t() turns it into pt-PT or English.
const PRESET_TEXT = {
  standard: ['Стандарт', 'Город, карта и малые фото'],
  ultra: ['Ultra', 'Всё, лучшее качество'],
};
const PACK_LABELS = [
  ['core', 'Город: здания, улицы, модели'],
  ['ring', 'Окрестности: плитки карты'],
  ['photos', 'Фото: малые'],
  ['photosFull', 'Фото: полный размер'],
];
const DEFAULT_ON = new Set(['core', 'ring', 'photos']);

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const fill = (s, vars) => Object.entries(vars).reduce((a, [k, v]) => a.replace(`{${k}}`, v), s);

export function installOffline({ hud = null, mountTool = null, client = createPackClient({ origin: apiOrigin() || '' }), canOffer = canOfferOfflinePack } = {}) {
  let root = null;
  let last = null; // info()
  const checks = new Map(); // pack -> checkbox
  const ui = {};

  const selected = () => PACK_LABELS.map(([n]) => n).filter((n) => checks.get(n)?.checked);

  async function refresh() {
    last = await client.info().catch((e) => ({ available: false, error: String(e) }));
    render();
    publish();
  }

  // The state of the pack on the menu button (data-pack-state: idle | downloading | saved,
  // data-pack-pct 0-100) for the phone action row (src/phone-v2.js), which has no panel open.
  function publish() {
    if (!btn) return;
    const st = client.status;
    const busy = st.phase === 'downloading' || st.phase === 'checking';
    const core = last?.packs?.core;
    const saved = !busy && !!core && core.installed && core.missingCount === 0 && !last.update;
    btn.dataset.packState = busy ? 'downloading' : saved ? 'saved' : 'idle';
    btn.dataset.packPct = String(st.totalBytes ? Math.round(Math.min(1, st.bytes / st.totalBytes) * 100) : 0);
  }

  function render() {
    if (!root || !last) return;
    const st = client.status;
    const busy = st.phase === 'downloading' || st.phase === 'checking';
    const installed = new Set(last.installed || []);
    // sizes and ticks
    let total = 0;
    for (const [n] of PACK_LABELS) {
      const p = last.packs?.[n];
      const box = checks.get(n);
      const row = ui.rows.get(n);
      row.hidden = !p && !installed.has(n);
      if (!p) continue;
      const done = p.installed && p.missingCount === 0;
      box.disabled = busy || n === 'core' || done;
      if (done) box.checked = true;
      row.querySelector('.pk-size').textContent = formatBytes(p.bytes);
      row.querySelector('.pk-done').textContent = done ? `✓ ${t('скачано')}` : '';
      if (box.checked && !done) total += p.missingBytes;
    }
    ui.offer.hidden = !(canOffer() && !installed.size && !busy);
    ui.total.textContent = fill(t('Размер загрузки: {size}'), { size: formatBytes(total) });
    ui.total.hidden = busy || (!total && !last.update);
    // the one-tap choices: each shows the full size of its packs
    const now = presetOf(selected());
    for (const [id, b] of ui.presets) {
      b.querySelector('.pk-preset-size').textContent = formatBytes(presetBytes(last.packs, id));
      b.setAttribute('aria-checked', String(id === now));
      b.disabled = busy;
    }
    ui.presetBox.hidden = !last.packs || !Object.keys(last.packs).length;
    // Wi-Fi note: the bytes still to fetch, or the whole run while it goes
    ui.wifi.hidden = !needsWifi(busy ? st.totalBytes : total + (last.update?.bytes || 0));

    // progress and status line
    const frac = st.totalBytes ? Math.min(1, st.bytes / st.totalBytes) : st.phase === 'done' ? 1 : 0;
    ui.bar.firstChild.style.width = `${Math.round(frac * 100)}%`;
    ui.bar.setAttribute('aria-valuenow', String(Math.round(frac * 100)));
    ui.bar.hidden = !busy && st.phase !== 'paused' && st.phase !== 'done';
    let line = '';
    if (st.phase === 'checking') line = t('Проверяем');
    else if (st.phase === 'downloading') line = `${fill(t('Скачано {done} из {total}'), { done: formatBytes(st.bytes), total: formatBytes(st.totalBytes) })} · ${Math.round(frac * 100)}%`;
    else if (st.phase === 'paused') line = t('Пауза: скачивание остановлено.');
    else if (st.phase === 'done') line = t('Готово: город откроется без сети.');
    else if (st.phase === 'error') line = st.error === 'offline' ? t('Нет связи. Скачивание остановлено; продолжите, когда сеть вернётся.') : fill(t('Не удалось скачать: {e}'), { e: st.error });
    else if (!last.available) line = t('Скачивание недоступно в этой сборке.');
    else if (last.update) line = fill(t('Есть обновление: {size}'), { size: formatBytes(last.update.bytes) });
    else if (installed.size) line = t('Готово: город откроется без сети.');
    ui.status.textContent = line;
    root.dataset.phase = st.phase;

    // buttons
    const partial = st.phase === 'paused' || st.phase === 'error';
    const canStart = last.available && last.online !== false && !busy;
    ui.start.hidden = !(canStart && (!installed.size || partial || total > 0) && !last.update);
    ui.start.textContent = partial ? t('Продолжить') : t('Скачать');
    ui.update.hidden = !(canStart && last.update && !partial);
    ui.pause.hidden = !busy;
    ui.remove.hidden = busy || !(installed.size || partial);

    // storage
    const s = last.storage;
    ui.use.textContent = s?.usage != null && s?.quota != null ? fill(t('Память: занято {used} из {total}'), { used: formatBytes(s.usage), total: formatBytes(s.quota) }) : '';
    ui.persist.textContent = s ? (s.persisted ? t('Хранение закреплено') : installed.size || busy ? t('Хранение не закреплено: систему можно очистить') : '') : '';
  }

  function build() {
    root = el('section', 'pk');
    root.id = 'offline-panel';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-labelledby', 'offline-title');
    const head = el('div', 'pk-head');
    const h = el('h2', 'pk-title', t('Брага без сети'));
    h.id = 'offline-title';
    const x = el('button', 'pk-x', '×');
    x.type = 'button';
    x.setAttribute('aria-label', t('Закрыть'));
    x.addEventListener('click', close);
    head.append(h, x);
    ui.offer = el('p', 'pk-offer', t('Хорошая связь: самое время скачать.'));
    ui.offer.hidden = true;
    ui.presetBox = el('div', 'pk-presets');
    ui.presetBox.setAttribute('role', 'radiogroup');
    ui.presetBox.setAttribute('aria-label', t('Выберите набор'));
    ui.presetBox.hidden = true;
    ui.presets = new Map();
    for (const id of ['standard', 'ultra']) {
      const b = el('button', 'pk-preset');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.dataset.preset = id;
      b.append(el('b', 'pk-preset-name', t(PRESET_TEXT[id][0])), el('span', 'pk-preset-desc', t(PRESET_TEXT[id][1])), el('span', 'pk-preset-size'));
      b.addEventListener('click', () => {
        const want = new Set(presetPacks(id));
        for (const [n, box] of checks) if (!box.disabled) box.checked = want.has(n);
        render();
      });
      ui.presets.set(id, b);
      ui.presetBox.append(b);
    }
    const list = el('ul', 'pk-list');
    ui.rows = new Map();
    for (const [n, label] of PACK_LABELS) {
      const li = el('li');
      const lab = el('label');
      const box = el('input');
      box.type = 'checkbox';
      box.checked = DEFAULT_ON.has(n);
      box.dataset.pack = n;
      box.addEventListener('change', render);
      checks.set(n, box);
      lab.append(box, el('span', 'pk-name', t(label)), el('span', 'pk-size'));
      li.append(lab, el('span', 'pk-done'));
      ui.rows.set(n, li);
      list.append(li);
    }
    ui.total = el('p', 'pk-total');
    ui.wifi = el('p', 'pk-wifi', t('Рекомендуем Wi-Fi: загрузка больше 50 МБ.'));
    ui.wifi.hidden = true;
    ui.bar = el('div', 'pk-bar');
    ui.bar.append(el('i'));
    ui.bar.setAttribute('role', 'progressbar');
    ui.bar.setAttribute('aria-valuemin', '0');
    ui.bar.setAttribute('aria-valuemax', '100');
    ui.bar.hidden = true;
    ui.status = el('p', 'pk-status');
    ui.status.setAttribute('aria-live', 'polite');
    const actions = el('div', 'pk-actions');
    const btn = (id, label, main) => {
      const b = el('button', `pk-btn${main ? ' is-main' : ''}`, label);
      b.type = 'button';
      b.dataset.act = id;
      return b;
    };
    ui.start = btn('start', t('Скачать'), true);
    ui.update = btn('update', t('Обновить'), true);
    ui.pause = btn('pause', t('Приостановить'));
    ui.remove = btn('remove', t('Удалить офлайн-данные'));
    ui.start.addEventListener('click', () => client.start(selected()));
    ui.update.addEventListener('click', () => client.start(last.installed || selected()));
    ui.pause.addEventListener('click', () => client.pause());
    ui.remove.addEventListener('click', async () => {
      await client.remove();
      for (const [n, box] of checks) box.checked = DEFAULT_ON.has(n);
      await refresh();
    });
    actions.append(ui.start, ui.update, ui.pause, ui.remove);
    const stor = el('div', 'pk-storage');
    ui.use = el('span', 'pk-use');
    ui.persist = el('span', 'pk-persist');
    stor.append(ui.use, ui.persist);
    root.append(head, el('p', null, t('Скачайте город, и он откроется без интернета.')), ui.offer, ui.presetBox, list, ui.total, ui.wifi, ui.bar, ui.status, actions, stor);
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    });
    document.body.append(root);
    client.subscribe((s) => {
      render();
      if (s.phase === 'done' || s.phase === 'idle') refresh();
    });
  }

  let opener = null;
  function open() {
    if (!root) build();
    opener = document.activeElement;
    try { localStorage.setItem('braga-offline-seen', '1'); } catch { /* optional */ }
    btn?.classList.remove('is-offer');
    root.hidden = false;
    refresh().then(() => root.querySelector('button:not([hidden]):not(.pk-x)')?.focus({ preventScroll: true }));
  }
  function close() {
    if (root) root.hidden = true;
    opener?.focus?.({ preventScroll: true });
  }

  const label = t('Скачать Брагу для офлайна');
  let btn = null;
  let dotTimer = 0;
  if (mountTool) {
    btn = el('button', 'tool', label);
    btn.type = 'button';
    btn.id = 'offline-open';
    btn.dataset.closesTools = '';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.addEventListener('click', open);
    mountTool(btn, 'display', { closes: true });
    // a dot, never a download: the line is good, the user decides
    const dot = () => {
      let seen = false;
      try { seen = !!localStorage.getItem('braga-offline-seen'); } catch { /* optional */ }
      btn.classList.toggle('is-offer', canOffer() && !seen);
    };
    dot();
    dotTimer = setInterval(dot, 15000);
    // learn once, after the first frames, whether the pack is installed; then follow the download
    client.subscribe(publish);
    setTimeout(() => refresh().catch(() => {}), 3000);
  }
  const offHud = hud?.menu.add({ id: 'offline', label, group: 'settings', order: 40, modes: ['map', 'walk'], onPress: open });

  return { open, close, client, destroy: () => { clearInterval(dotTimer); offHud?.(); btn?.remove(); root?.remove(); } };
}
