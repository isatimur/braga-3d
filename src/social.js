// Walk together (docs/specs/social-v1.md 6b, 6d, 7, 9, 11d, 11e): other
// visitors in walk mode, live, through the room server
// (worker/src/room-core.js behind the p3d-social Worker, or
// scripts/social-dev-server.mjs locally).
//
// Gate: only with ?social=1 and a server URL (11d). Without it installSocial()
// returns null: no socket, no DOM, no draw call. With it, nothing happens
// until the first walk start: then the social root joins the page after the
// walk HUD, the figure pool joins the scene, and the socket opens.
//
// Phase 2: the connection and its lifecycle (11d), the presence store and
// its interpolation (9b), the pose sender (9a), the column with the People
// button and the count line, and the People panel (names, count line,
// "Try again", privacy line).
// Phase 3: the Chat button and panel (log, phrase chips, reactions, free text
// where welcome.caps.text, the 16+ text consent), bubbles over the name tags,
// the People panel row actions (Mute, Block, Report, and "Go there" in invite
// rooms), the report sheet, and the invite flows of 7b (invite a friend,
// join by link, leave the room).
// Phase 4: the mic button (where welcome.caps.voice), the M key, the voice
// consent sheet, and the call lifecycle of 3d and 3g. The calls themselves
// live in src/social-voice.js, a lazy chunk imported on the first mic tap.
import { t } from './i18n.js';
import { messages } from './locales/ui.js';
import { createAvatars } from './social-avatars.js';
import { PHRASES, REACTIONS } from '../worker/src/phrases.js';
import { CONTROL, FORMAT } from '../api/_coder-core.js';
import './social.css';

const V = 1;
const STORE = 'braga-social-v1';
const CODE_RE = /^[a-hj-km-np-z2-9]{21}$/;
const ID_RE = /^[a-hj-km-np-z2-9]{6}$/;
const BACKOFF = [1, 2, 4, 8, 16, 30]; // s, then stop (about 1 minute)
const WELCOME_MS = 5000;
const LINGER_MS = 30000;
const HIDDEN_MS = 30000;
const HIDDEN_CLOSE_MS = 5 * 60000;
const SEND_MS = 250; // 4 Hz
const KEEPALIVE_MS = 60000;
const DELAY_MS = 350; // render time behind the server clock (9b)
const EXTRA_MS = 250; // extrapolate at most this, then hold
const SNAP_M = 10;
const TOAST_MS = 4500;
const GO_MS = 10000; // the "Go there" timer (7b)
const OWN_MS = 450; // my own line waits this long for a refusing notice
const LOG_MAX = 40;
const REASONS = ['abuse', 'sexual', 'spam', 'child', 'other'];

const LINE = {
  off: 'Совместная прогулка сейчас недоступна.',
  full: 'Сейчас здесь слишком много людей. Вы гуляете один.',
  ended: 'Приглашение больше не действует.',
  removed: 'Вас убрали из комнаты.',
  filtered: 'Не отправлено: такие слова, ссылки и номера здесь нельзя.',
  slow: 'Слишком часто. Подождите немного.',
  settling: 'Вы только что пришли. Подождите пару секунд.',
  blocked: 'Вы больше не видите и не слышите друг друга.',
  thanks: 'Спасибо. Автор карты получит жалобу.',
  street: 'Здесь нет улицы рядом. Выберите другое место.',
  copied: 'Ссылка скопирована:',
  copy: 'Скопируйте ссылку:',
  voiceOff: 'Голос не подключился.',
  voiceStopped: 'Голос выключен. Нажмите на микрофон, чтобы включить снова.',
  micDenied: 'Нет доступа к микрофону',
};
const SAFETY_LINES = new Set(['blocked', 'thanks', 'ended', 'removed', 'voiceOff', 'voiceStopped', 'micDenied']);
const VOICE_TEXT = 'Вас слышат люди, чьи герои стоят рядом с вашим (до 25 м). Чем ближе, тем громче. Мы не записываем и не храним голос. Он идёт через зашифрованный ретранслятор Cloudflare. Лучше в наушниках.';
const MIC = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }; // 3d
const ICE_REMINT_MS = 25 * 60000; // ask for a fresh TURN set (3b)
const NO_PAIR_MS = 10 * 60000; // the mic turns off after this long with no pair (3f)
const DIRS = { n: 'север', ne: 'северо-восток', e: 'восток', se: 'юго-восток', s: 'юг', sw: 'юго-запад', w: 'запад', nw: 'северо-запад' };
const REASON = { abuse: 'Оскорбления', sexual: 'Сексуальное содержание', spam: 'Спам', child: 'Угроза ребёнку', other: 'Другое' };
const PRIVACY = 'Совместная прогулка показывает вашего героя, случайное имя и то, что вы говорите людям рядом. Мы не храним чат и голос. Если на вас пожалуются, автор карты получит ваши последние строки чата. Чтобы останавливать нарушения, мы храним закодированный адрес вашей сети, пока вы на связи, и не больше часа после. Связать его с адресом можем только мы, с нашим ключом.';

const LOCAL = new Set(['localhost', '127.0.0.1']);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const r2 = (n) => Math.round(n * 100) / 100;
const shortArc = (a, b, k) => {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * k;
};
// the first n code points of s
const cut = (s, n) => Array.from(s).slice(0, n).join('');
// the delivered form of a line (6b), as delivered() of
// worker/src/text-filter.js builds it; that module is not imported here,
// because it would bring the word lists into the page
const MAX_TEXT = 140;
const delivered = (raw) => String(raw).normalize('NFC').replace(CONTROL, ' ').replace(FORMAT, '').replace(/\s+/gu, ' ').trim();

// the server URL (11d): null when the gate is closed
export function socialUrl(search, host, city) {
  const q = new URLSearchParams(search);
  if (q.get('social') !== '1') return null;
  const prod = city?.social?.url || null;
  if (!LOCAL.has(host)) return prod;
  const o = q.get('socialUrl');
  if (o === 'prod') return prod;
  if (o && /^ws:\/\/(localhost|127\.0\.0\.1):\d{2,5}$/.test(o)) return o;
  return 'ws://localhost:8787';
}

function readStore() {
  try {
    const s = JSON.parse(sessionStorage.getItem(STORE) || '{}');
    const ids = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string' && ID_RE.test(x)).slice(-20) : []);
    return { resume: s.resume && typeof s.resume === 'object' ? s.resume : {}, ack16: s.ack16 === true, voice: s.voice === true, muted: ids(s.muted), blocked: ids(s.blocked) };
  } catch {
    return { resume: {}, ack16: false, voice: false, muted: [], blocked: [] };
  }
}

// the lines a said shows (7c display rule): main in the reader's language,
// and the pt-PT form under it for en and ru readers
function saidLines(m, language) {
  if (typeof m.phrase === 'string' && Object.hasOwn(PHRASES, m.phrase)) {
    const p = PHRASES[m.phrase];
    return { main: language === 'ru' ? p.said : t(p.chip), sub: language === 'pt' ? null : messages[p.chip]?.[0] ?? null };
  }
  if (typeof m.react === 'string' && Object.hasOwn(REACTIONS, m.react)) return { main: REACTIONS[m.react], sub: null };
  if (typeof m.text === 'string' && m.text) return { main: m.text, sub: null };
  return null;
}

// city: CITY (cities/<id>.json); scene, camera: three.js; getWalk(): the walk
// mode or null; language: 'ru' | 'pt' | 'en'; lite: the perf class.
// hud (HUD v2, ?hud=2; play-mobile-v1 3.6, 4.3): the column mounts in the
// `rc` slot, the People and Chat panels open as HUD sheets, toasts go to the
// HUD toast line, and the HUD owns --vvh.
export function installSocial({ city, scene, camera, getWalk, language, lite, hud = null, inviteParams = () => ({}), invitePlace = () => 'walk', arrived = () => true }) {
  const base = socialUrl(location.search, location.hostname, city);
  if (!base) return null;
  const q = new URLSearchParams(location.search);
  const noStats = q.get('stats') === '0';
  let room = CODE_RE.test(q.get('room') || '') ? q.get('room') : null;
  const store = readStore();
  const save = () => {
    try {
      sessionStorage.setItem(STORE, JSON.stringify(store));
    } catch {
      /* storage may be blocked */
    }
  };

  const state = {
    conn: 'idle',
    code: null,
    url: null,
    room,
    id: null,
    name: null,
    caps: { text: false, voice: false },
    climb: false,
    view: lite ? 16 : 24,
    inviteUrl: null,
    n: 0,
    near: null,
    mic: 'off',
    track: null,
    notices: [],
  };

  let ws = null;
  let mine = null; // the socket I am closing (its close starts no retry)
  let welcomed = false;
  let mpu = city?.social?.mpu || 4;
  let tries = 0; // attempts in this backoff series
  let retryT = 0;
  let welcomeT = 0;
  let lingerT = 0;
  let hiddenT = 0;
  let voiceEndedHidden = false;
  let hiddenCloseT = 0;
  let stopped = false; // a series ended: only "Try again" connects
  let canRetry = false; // the panel offers "Try again"
  let dead = false; // 4004 in the open room, 4008, another v: none this session
  let once4001 = false;
  let once4029 = false;
  let autoNext = false; // connect at the next walk start or visible tab (4012, my own close)
  let line = null; // the panel's status line (a key of LINE)
  let toastT = 0;
  let wasActive = false;
  let isHidden = document.visibilityState === 'hidden';
  let ackSent = false; // ack16 went with a text say on this socket (6g)
  let goUntil = 0; // performance.now() when the "Go there" timer ends (7b)
  let inviteLine = null; // 'copied' | 'copy': how the invite link was handed over
  let peopleOnWelcome = false; // open the People panel at the next welcome (an invite made)

  // voice (3d-3g): the context and the mic start in the user's gesture
  let audioCtx = null;
  let micStream = null;
  let voice = null; // the createVoice() of social-voice.js while the mic is on
  let voiceMod = null; // the import() of social-voice.js, from the first mic tap
  let micGen = 0; // a mic start that resolves after an off is dropped
  let micBusy = false;
  let lastIce = null; // the last `ice` message on this socket
  let iceAt = 0; // performance.now() of lastIce
  let iceAsked = false; // the re-mint request went out for this set
  let pairAt = 0; // the last moment with a call, or the mic start
  let lastAsk = 'text'; // the action an `ack16` notice refers to
  let camDir = null; // a Vector3 for camera.getWorldDirection

  // presence store: id -> { name, voice, ring: [{ at, x, z, yaw, ride }], ... }
  const peers = new Map();
  const climbFns = new Set();
  const live = {
    place: null,
    get open() { return state.conn === 'open' && state.climb; },
    get id() { return state.id; },
    name: (id) => peers.get(id)?.name ?? null,
    send: (m) => send({ t: 'climb', ...m }),
    on(fn) {
      climbFns.add(fn);
      return () => climbFns.delete(fn);
    },
  };
  const offsets = [];
  let offset = null; // server ms - performance.now(), the smallest of the last 20

  // chat log: [{ id, from, name, main, sub, mine }]
  const log = [];
  let logSeq = 0;
  let unread = false;
  let own = null; // { main, timer }: my last line, waiting for a refusing notice

  // pose sender
  let last = null; // { x, z, yaw, ride, at }
  let lastMoveAt = 0;

  // ---- DOM, made at the first walk start (7a)
  let root = null;
  let col = null;
  let peopleBtn = null;
  let chatBtn = null;
  let badge = null;
  let dot = null;
  let countEl = null;
  let toast = null;
  let panel = null; // People
  let chat = null; // Chat
  let listEl = null;
  let panelCount = null;
  let panelLine = null;
  let retryBtn = null;
  let roomBtn = null;
  let offLayout = null; // HUD: the phrase-row edge listener
  let phraseEdges = () => {};
  let inviteEl = null;
  let logEl = null;
  let form = null;
  let input = null;
  let sendBtn = null;
  let consent = null;
  let report = null;
  let micBtn = null;
  let voiceSheet = null;
  let avatars = null;
  let open = null; // null | 'people' | 'chat'
  let focusId = null;
  let reportId = null;
  let noteT = 0;
  let shownNote = null;

  // one chip per distinct label: in en "thanks-m" and "thanks-f" both read
  // "Thank you!", so only the first shows; pt-PT keeps Obrigado!/Obrigada!
  const phrasesHtml = () =>
    Object.entries(PHRASES)
      .filter(([id, p], i, all) => all.findIndex(([, q]) => t(q.chip) === t(p.chip)) === i)
      .map(([id, p]) => `<button type="button" class="social-chip" data-phrase="${esc(id)}">${esc(t(p.chip))}</button>`)
      .join('') +
    Object.entries(REACTIONS)
      .map(([id, e]) => `<button type="button" class="social-chip social-react" data-react="${esc(id)}">${e}</button>`)
      .join('');

  function build() {
    if (root) return;
    avatars = createAvatars({ scene, camera, lite, mpu, onTag: hud ? null : (id) => openPanel(id) });
    state.view = Math.min(lite ? 16 : 24, avatars.cap);
    root = document.createElement('div');
    root.className = 'social-root';
    const close = `<button type="button" class="social-close">${esc(t('Закрыть'))}</button>`;
    const sure = `<label class="social-check"><input type="checkbox" class="social-ack"> <span>${esc(t('Мне 16 лет или больше'))}</span></label>`;
    root.innerHTML = `
      <div class="social-col" role="group" aria-label="${esc(t('Гулять вместе'))}" hidden>
        <button type="button" class="social-btn social-people" aria-expanded="false" aria-controls="social-people-panel" title="${esc(t('Люди рядом'))}" aria-label="${esc(t('Люди рядом'))}">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3.2 19c.6-3.4 2.9-5.4 5.8-5.4s5.2 2 5.8 5.4"/><circle cx="16.6" cy="9.2" r="2.5"/><path d="M15.4 13.7c2.6-.2 4.6 1.5 5.3 4.6"/></svg>
          <span class="social-badge" hidden></span>
        </button>
        <button type="button" class="social-btn social-chat" aria-expanded="false" aria-controls="social-chat-panel" title="${esc(t('Чат'))}" aria-label="${esc(t('Чат'))}" hidden>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M3 4.5h11v7H8l-3 3v-3H3z"/><path d="M17 8.5h4v7h-2v3l-3-3h-5v-2"/></svg>
          <span class="social-dot" hidden></span>
        </button>
        <button type="button" class="social-btn social-mic" aria-pressed="false" title="${esc(t('Голос'))}: ${esc(t('Включить микрофон'))} (M)" aria-label="${esc(t('Включить микрофон'))}" hidden>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.8 11.5a6.2 6.2 0 0 0 12.4 0M12 17.7v3"/><path class="social-mic-slash" d="M4.5 4.5l15 15"/></svg>
          <span class="social-mic-on">${esc(t('Микрофон включён'))}</span>
        </button>
      </div>
      <p class="social-count" hidden></p>
      <p class="social-toast" role="status" hidden></p>
      <section class="social-panel social-people-panel" id="social-people-panel" role="dialog" aria-modal="false" aria-labelledby="social-people-title" hidden>
        <header class="social-panel-head">
          <h2 id="social-people-title">${esc(t('Люди рядом'))}</h2>
          ${close}
        </header>
        <div class="social-panel-body">
          <p class="social-note" role="status" hidden></p>
          <p class="social-panel-count"></p>
          <ul class="social-list"></ul>
          <p class="social-line" hidden></p>
          <button type="button" class="social-retry" hidden>${esc(t('Попробовать снова'))}</button>
          <button type="button" class="social-room" hidden></button>
          <p class="social-invite" hidden></p>
          <p class="social-privacy">${esc(t(PRIVACY))}</p>
        </div>
      </section>
      <section class="social-panel social-chat-panel" id="social-chat-panel" role="dialog" aria-modal="false" aria-labelledby="social-chat-title" hidden>
        <header class="social-panel-head">
          <h2 id="social-chat-title">${esc(t('Чат'))}</h2>
          ${close}
        </header>
        <ol class="social-log" aria-live="polite"></ol>
        <p class="social-note" role="status" hidden></p>
        <div class="social-phrases" role="group" aria-label="${esc(t('Фразы'))}">${phrasesHtml()}</div>
        <form class="social-form" hidden>
          <input class="social-input" type="text" enterkeyhint="send" autocomplete="off" spellcheck="true" placeholder="${esc(t('Написать…'))}" aria-label="${esc(t('Написать…'))}" readonly>
          <button type="submit" class="social-send" disabled>${esc(t('Отправить'))}</button>
        </form>
      </section>
      <dialog class="social-sheet social-consent" aria-labelledby="social-consent-title">
        <form method="dialog">
          <h2 id="social-consent-title">${esc(t('Писать людям рядом'))}</h2>
          <p class="social-privacy">${esc(t(PRIVACY))}</p>
          ${sure}
          <div class="social-sheet-actions">
            <button type="button" class="social-cancel">${esc(t('Отмена'))}</button>
            <button type="submit" class="social-ok" value="ok" disabled>${esc(t('Далее'))}</button>
          </div>
        </form>
      </dialog>
      <dialog class="social-sheet social-voice" aria-labelledby="social-voice-title">
        <form method="dialog">
          <h2 id="social-voice-title">${esc(t('Голос рядом'))}</h2>
          <p class="social-voice-text">${esc(t(VOICE_TEXT))}</p>
          <p class="social-privacy">${esc(t(PRIVACY))}</p>
          ${sure}
          <div class="social-sheet-actions">
            <button type="button" class="social-cancel">${esc(t('Отмена'))}</button>
            <button type="submit" class="social-ok" value="ok" disabled>${esc(t('Включить микрофон'))}</button>
          </div>
        </form>
      </dialog>
      <dialog class="social-sheet social-report" aria-labelledby="social-report-title">
        <form method="dialog">
          <h2 id="social-report-title">${esc(t('Что случилось?'))}</h2>
          <p class="social-report-who"></p>
          <div class="social-reasons" role="radiogroup">
            ${REASONS.map((r) => `<label class="social-reason"><input type="radio" name="social-reason" value="${r}"> <span>${esc(t(REASON[r]))}</span></label>`).join('')}
          </div>
          <div class="social-sheet-actions">
            <button type="button" class="social-cancel">${esc(t('Отмена'))}</button>
            <button type="submit" class="social-ok" value="ok" disabled>${esc(t('Пожаловаться'))}</button>
          </div>
        </form>
      </dialog>`;
    document.body.appendChild(root);
    document.body.classList.add('is-social');
    const $ = (s) => root.querySelector(s);
    col = $('.social-col');
    peopleBtn = $('.social-people');
    chatBtn = $('.social-chat');
    badge = $('.social-badge');
    dot = $('.social-dot');
    countEl = $('.social-count');
    toast = $('.social-toast');
    panel = $('.social-people-panel');
    chat = $('.social-chat-panel');
    listEl = $('.social-list');
    panelCount = $('.social-panel-count');
    panelLine = $('.social-line');
    retryBtn = $('.social-retry');
    roomBtn = $('.social-room');
    inviteEl = $('.social-invite');
    logEl = $('.social-log');
    form = $('.social-form');
    input = $('.social-input');
    sendBtn = $('.social-send');
    consent = $('.social-consent');
    report = $('.social-report');
    micBtn = $('.social-mic');
    voiceSheet = $('.social-voice');
    // HUD: the column lives in the rc slot (after every lookup above)
    if (hud) {
      col.dataset.hudMode = 'walk';
      hud.slot('rc').appendChild(col);
      // F17: fade the edge of the phrase row that has more to scroll; "Invite a friend" tops People
      const ph = chat.querySelector('.social-phrases');
      phraseEdges = () => {
        const can = ph.scrollWidth > ph.clientWidth + 1;
        ph.classList.toggle('is-scroll-start', can && ph.scrollLeft > 1);
        ph.classList.toggle('is-scroll-end', can && ph.scrollLeft + ph.clientWidth < ph.scrollWidth - 1);
      };
      ph.addEventListener('scroll', phraseEdges, { passive: true });
      offLayout = hud.onLayout(phraseEdges);
      roomBtn.parentElement.prepend(roomBtn, inviteEl);
    }
    micBtn.addEventListener('click', () => toggleMic());
    peopleBtn.addEventListener('click', () => (open === 'people' ? closePanel() : openPanel()));
    chatBtn.addEventListener('click', () => (open === 'chat' ? closePanel() : openChat()));
    for (const b of root.querySelectorAll('.social-panel .social-close')) b.addEventListener('click', () => closePanel());
    retryBtn.addEventListener('click', () => tryAgain());
    roomBtn.addEventListener('click', () => (room ? leaveRoom() : askInvite()));
    listEl.addEventListener('click', onRowClick);
    chat.querySelector('.social-phrases').addEventListener('click', (e) => {
      const b = e.target.closest('.social-chip');
      if (!b) return;
      if (b.dataset.phrase) say({ phrase: b.dataset.phrase });
      else if (b.dataset.react) say({ react: b.dataset.react });
    });
    // free text (6b): the field opens after the 16+ text consent (7b)
    const askConsent = (e) => {
      if (store.ack16 || !state.caps.text) return;
      e?.preventDefault();
      input.blur();
      openConsent();
    };
    input.addEventListener('focus', askConsent);
    input.addEventListener('pointerdown', askConsent);
    input.addEventListener('input', () => {
      // the field holds at most 140 code points of the delivered form
      const d = delivered(input.value);
      if (Array.from(d).length > MAX_TEXT) input.value = cut(d, MAX_TEXT);
      sendBtn.disabled = !delivered(input.value);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        input.blur();
        closePanel();
      }
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = delivered(input.value);
      if (!text || !store.ack16) return;
      const msg = { text };
      if (!ackSent) msg.ack16 = true;
      lastAsk = 'text';
      if (say(msg)) {
        ackSent = true;
        input.value = '';
        sendBtn.disabled = true;
      }
    });
    // the consent and report sheets: native dialogs (7a); a checkbox or a
    // reason enables the primary button
    for (const d of [consent, report, voiceSheet]) {
      d.querySelector('.social-cancel').addEventListener('click', () => d.close('cancel'));
      d.addEventListener('change', () => {
        d.querySelector('.social-ok').disabled = d === report ? !report.querySelector('input[name="social-reason"]:checked') : !d.querySelector('.social-ack').checked;
      });
    }
    // voice consent (7b): the confirm click itself starts the mic, so
    // getUserMedia and the AudioContext run inside the gesture (3d)
    voiceSheet.querySelector('form').addEventListener('submit', (e) => {
      if (e.submitter?.value !== 'ok' || !voiceSheet.querySelector('.social-ack').checked) return;
      store.voice = true;
      store.ack16 = true;
      save();
      renderChat();
      startMic();
    });
    consent.addEventListener('close', () => {
      if (consent.returnValue !== 'ok') return;
      store.ack16 = true;
      ackSent = false;
      save();
      renderChat();
      openChat();
      input.focus();
    });
    report.addEventListener('close', () => {
      const r = report.querySelector('input[name="social-reason"]:checked')?.value;
      const id = reportId;
      reportId = null;
      if (report.returnValue !== 'ok' || !r || !id) return;
      send({ t: 'report', id, reason: r });
      showToast('thanks');
    });
    const vv = window.visualViewport;
    // the phone sheet is min(60dvh, --vvh - 186 px) tall (7a). It keeps the
    // header (45 px) and the field (58 px with its gap); the log takes the
    // rest down to 64 px (78 px with its gaps), below that the log hides,
    // then the phrase chips (48 px with their gap)
    const setVvh = () => {
      if (hud) {
        fitSheet();
        return;
      }
      const h = Math.round(vv ? vv.height : window.innerHeight);
      document.documentElement.style.setProperty('--vvh', `${h}px`);
      const sheet = Math.min(0.6 * window.innerHeight, h - 186);
      root.classList.toggle('is-short', sheet < 45 + 58 + 48 + 78);
      root.classList.toggle('is-tiny', sheet < 45 + 58 + 48);
    };
    setVvh();
    (vv || window).addEventListener('resize', setVvh);
    hud?.onInset(() => fitSheet());
  }
  // HUD: the HUD writes --vvh; .is-short and .is-tiny keep their thresholds
  // but read the open sheet body's height (3.6). Never in the frame loop.
  function fitSheet() {
    const el = open === 'chat' ? chat : open === 'people' ? panel : null;
    const body = el && hud?.openId === open ? el.parentElement : null;
    const sheet = body ? body.clientHeight : Infinity;
    for (const n of [root, panel, chat]) {
      n.classList.toggle('is-short', sheet < 45 + 58 + 48 + 78);
      n.classList.toggle('is-tiny', sheet < 45 + 58 + 48);
    }
  }

  const phone = () => matchMedia('(pointer: coarse), (max-width: 600px)').matches;

  // one panel open at a time (7a)
  function show(kind) {
    const kept = kind === open ? null : shownNote;
    if (kept) hideNotes();
    open = kind;
    panel.hidden = kind !== 'people';
    chat.hidden = kind !== 'chat';
    peopleBtn.setAttribute('aria-expanded', String(kind === 'people'));
    chatBtn.setAttribute('aria-expanded', String(kind === 'chat'));
    // under the HUD the sheet rules hide the slots; no body class (4.3)
    if (!hud) document.body.classList.toggle('is-social-sheet', !!kind && phone());
    if (kept) showToast(kept.key, kept.extra);
  }
  // HUD: hud.open first (a People → Chat switch closes People through its
  // onClose), then show, then focus (4.3)
  function openSheet(kind) {
    const el = kind === 'chat' ? chat : panel;
    const title = t(kind === 'chat' ? 'Чат' : 'Люди рядом');
    hud.open(kind, el, { height: kind === 'chat' ? 'full' : 'peek', title, focus: false, onClose: closePanel });
    if (kind === 'chat') phraseEdges();
  }
  function openPanel(id = null) {
    if (!root) return;
    focusId = id;
    if (hud) openSheet('people');
    show('people');
    renderHud();
    if (hud) {
      fitSheet();
      if (getWalk()?.active) panel.querySelector('button:not([hidden]):not([disabled])')?.focus({ preventScroll: true });
    }
    if (id) listEl.querySelector(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' });
  }
  function openChat() {
    if (!root || state.conn !== 'open') return;
    focusId = null;
    unread = false;
    if (hud) openSheet('chat');
    show('chat');
    renderHud();
    renderChat();
    logEl.scrollTop = logEl.scrollHeight;
    if (hud) {
      fitSheet();
      // the field only after the 16+ consent: focusing it before would open the consent sheet
      (state.caps.text && store.ack16 ? input : chat.querySelector('.social-chip'))?.focus({ preventScroll: true });
    }
  }
  function closePanel() {
    if (!root || !open) return;
    const a = document.activeElement;
    if (a && (root.contains(a) || panel.contains(a) || chat.contains(a))) a.blur();
    focusId = null;
    if (hud && hud.openId === open) {
      // the sheet's onClose runs this function again and finishes the close
      hud.close(open);
      return;
    }
    show(null);
    renderHud();
    if (hud) fitSheet();
  }

  function countText() {
    let s = t('Сейчас гуляют: {n}').replace('{n}', String(state.n));
    if (state.near && DIRS[state.near.dir]) {
      s += ` · ${t('ближайший — в {m} м, {dir}').replace('{m}', String(state.near.m)).replace('{dir}', t(DIRS[state.near.dir]))}`;
    }
    return s;
  }

  function showToast(key, extra = '') {
    if (!root) build();
    const text = t(LINE[key]) + (extra ? ` ${extra}` : '');
    if (open) {
      const line = (open === 'chat' ? chat : panel).querySelector('.social-note');
      line.textContent = text;
      line.hidden = false;
      shownNote = { key, extra };
      clearTimeout(noteT);
      noteT = setTimeout(hideNotes, TOAST_MS);
      return;
    }
    if (hud) {
      hud.say(text, { ms: TOAST_MS, priority: SAFETY_LINES.has(key) ? 3 : 0 });
      return;
    }
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(() => {
      toast.hidden = true;
    }, TOAST_MS);
  }
  function hideNotes() {
    clearTimeout(noteT);
    shownNote = null;
    for (const el of [chat, panel]) el.querySelector('.social-note').hidden = true;
  }

  // the column, the badge and the count line follow the state (7a)
  function renderHud() {
    if (!root) return;
    const active = !!getWalk()?.active;
    const isOpen = state.conn === 'open';
    const failed = !isOpen && !!line && (stopped || dead);
    const visible = active && (isOpen || failed);
    col.hidden = !visible;
    chatBtn.hidden = !isOpen;
    // the mic (3f, 7a): only where the room allows voice; a red ring and
    // "Microphone on" while it is on
    const on = state.mic === 'on';
    micBtn.hidden = !isOpen || !state.caps.voice;
    micBtn.classList.toggle('is-on', on);
    micBtn.classList.toggle('is-panel', !!open);
    micBtn.setAttribute('aria-pressed', String(on));
    const ml = t(on ? 'Выключить микрофон' : 'Включить микрофон');
    if (micBtn.getAttribute('aria-label') !== ml) {
      micBtn.setAttribute('aria-label', ml);
      micBtn.title = `${t('Голос')}: ${ml} (M)`;
    }
    if (!visible && open) closePanel();
    if (!isOpen && open === 'chat') closePanel();
    root.classList.toggle('is-failed', failed);
    if (hud) col.classList.toggle('is-failed', failed); // the column is in the rc slot
    const others = peers.size;
    badge.hidden = !isOpen || others === 0;
    badge.textContent = String(others);
    dot.hidden = !unread || open === 'chat';
    // under the HUD the count line has no slot; the People sheet shows the count
    countEl.hidden = !!hud || !visible || !isOpen || !!open;
    if (isOpen) countEl.textContent = countText();
    if (open === 'people') renderPanel();
  }

  // ---- People panel: rows keyed by id, so a tap never lands on a rebuilt button
  const rowEls = new Map();
  function rowEl(id) {
    let r = rowEls.get(id);
    if (r) return r;
    const li = document.createElement('li');
    li.className = 'social-row';
    li.dataset.id = id;
    li.innerHTML = `<div class="social-row-top"><span class="social-row-name"></span><span class="social-row-d"></span></div>
      <div class="social-row-acts">
        <button type="button" class="social-act" data-act="mute"></button>
        <button type="button" class="social-act" data-act="block">${esc(t('Заблокировать'))}</button>
        <button type="button" class="social-act" data-act="report">${esc(t('Пожаловаться'))}</button>
        <button type="button" class="social-act social-go" data-act="go" hidden>${esc(t('Подойти'))}</button>
      </div>`;
    r = { li, name: li.querySelector('.social-row-name'), d: li.querySelector('.social-row-d'), mute: li.querySelector('[data-act="mute"]'), go: li.querySelector('[data-act="go"]'), key: '' };
    rowEls.set(id, r);
    return r;
  }

  function renderPanel() {
    if (!panel || panel.hidden) return;
    const isOpen = state.conn === 'open';
    panelCount.hidden = !isOpen;
    if (isOpen) panelCount.textContent = countText();
    const me = getWalk()?.position;
    const rows = [];
    for (const [id, p] of peers) {
      const d = me && p.cx != null ? Math.round(Math.hypot(p.cx - me.x, p.cz - me.z) * mpu) : null;
      rows.push({ id, name: p.name, d });
    }
    rows.sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9));
    const goOff = performance.now() < goUntil;
    const keep = new Set();
    let prev = null;
    for (const row of rows) {
      const r = rowEl(row.id);
      keep.add(row.id);
      if (r.name.textContent !== row.name) r.name.textContent = row.name;
      const dt = row.d != null ? `${row.d} m` : '';
      if (r.d.textContent !== dt) r.d.textContent = dt;
      const muted = store.muted.includes(row.id);
      const ml = t(muted ? 'Вернуть звук' : 'Без звука');
      if (r.mute.textContent !== ml) r.mute.textContent = ml;
      r.mute.setAttribute('aria-pressed', String(muted));
      r.go.hidden = !room;
      r.go.disabled = goOff;
      r.li.classList.toggle('is-focus', row.id === focusId);
      r.li.classList.toggle('is-muted', muted);
      // keep the order by distance without rebuilding the rows
      const at = prev ? prev.nextSibling : listEl.firstChild;
      if (at !== r.li) listEl.insertBefore(r.li, at);
      prev = r.li;
    }
    for (const [id, r] of rowEls) {
      if (keep.has(id)) continue;
      r.li.remove();
      rowEls.delete(id);
    }
    listEl.hidden = !isOpen || rows.length === 0;
    panelLine.hidden = !line || isOpen;
    if (line) panelLine.textContent = t(LINE[line]);
    retryBtn.hidden = isOpen || !canRetry;
    // the room button: "Invite a friend" in the open room, "Leave the room" in an invite room
    roomBtn.hidden = !isOpen;
    const rl = t(room ? 'Выйти из комнаты' : 'Пригласить друга');
    if (roomBtn.textContent !== rl) roomBtn.textContent = rl;
    const link = room && state.inviteUrl && state.inviteUrl.includes(`room=${room}`) ? state.inviteUrl : null;
    inviteEl.hidden = !isOpen || !link;
    if (link) {
      const s = `${t(LINE[inviteLine || 'copy'])} ${link}`;
      if (inviteEl.textContent !== s) inviteEl.textContent = s;
    }
  }

  function onRowClick(e) {
    const b = e.target.closest('.social-act');
    const id = b?.closest('.social-row')?.dataset.id;
    if (!b || !id || b.disabled) return;
    if (b.dataset.act === 'mute') toggleMute(id);
    else if (b.dataset.act === 'block') block(id);
    else if (b.dataset.act === 'report') openReport(id);
    else if (b.dataset.act === 'go') goThere(id);
  }

  // ---- Mute, Block, Report (6d)
  function toggleMute(id) {
    const i = store.muted.indexOf(id);
    if (i >= 0) store.muted.splice(i, 1);
    else {
      store.muted.push(id);
      if (store.muted.length > 20) store.muted.shift();
      avatars?.hush(id);
    }
    save();
    renderPanel();
    renderChat();
  }

  function block(id) {
    if (!store.blocked.includes(id)) {
      store.blocked.push(id);
      if (store.blocked.length > 20) store.blocked.shift();
      save();
    }
    send({ t: 'block', id });
    // the server sends leave and unpair too; the walker goes from my view
    // and my ears at once
    voice?.close(id);
    peers.delete(id);
    avatars?.hush(id);
    renderHud();
    renderChat();
    showToast('blocked');
  }

  function openReport(id) {
    const p = peers.get(id);
    if (!p || !report) return;
    reportId = id;
    for (const r of report.querySelectorAll('input[name="social-reason"]')) r.checked = false;
    report.querySelector('.social-ok').disabled = true;
    report.querySelector('.social-report-who').textContent = p.name;
    report.returnValue = '';
    report.showModal();
  }

  function openConsent() {
    if (!consent || consent.open) return;
    consent.querySelector('.social-ack').checked = false;
    consent.querySelector('.social-ok').disabled = true;
    consent.returnValue = '';
    consent.showModal();
  }

  // ---- the mic (3d, 3f, 3g)
  function openVoiceConsent() {
    if (!voiceSheet || voiceSheet.open) return;
    voiceSheet.querySelector('.social-ack').checked = false;
    voiceSheet.querySelector('.social-ok').disabled = true;
    voiceSheet.returnValue = '';
    voiceSheet.showModal();
  }

  // the mic button and M: off -> the consent sheet the first time in the
  // session, else the mic at once; on -> off
  function toggleMic() {
    if (state.mic === 'on' || micBusy) return micOff(false);
    if (state.conn !== 'open' || !state.caps.voice || !getWalk()?.active) return;
    // the chunk loads from the first tap, never before (Phases: lazy)
    voiceMod ||= import('./social-voice.js');
    if (!store.voice || !store.ack16) return openVoiceConsent();
    startMic();
  }

  // runs inside the gesture: the AudioContext is created or resumed and
  // getUserMedia is asked in the same handler (3d steps 1-2)
  function startMic() {
    if (micBusy || state.mic === 'on' || state.conn !== 'open' || !state.caps.voice) return;
    const gen = ++micGen;
    micBusy = true;
    const AC = window.AudioContext || window.webkitAudioContext;
    try {
      if (!audioCtx && AC) audioCtx = new AC();
      if (audioCtx?.state === 'suspended') audioCtx.resume();
    } catch {
      audioCtx = null;
    }
    let ask;
    try {
      ask = navigator.mediaDevices.getUserMedia({ audio: MIC });
    } catch (e) {
      ask = Promise.reject(e);
    }
    voiceMod ||= import('./social-voice.js');
    renderHud();
    ask.then(
      (stream) =>
        voiceMod.then(
          (mod) => {
            const stale = gen !== micGen || state.conn !== 'open' || !getWalk()?.active || !audioCtx;
            if (stale) {
              for (const tr of stream.getTracks()) tr.stop();
              if (gen === micGen) micBusy = false;
              renderHud();
              return;
            }
            micBusy = false;
            micStream = stream;
            const track = stream.getAudioTracks()[0];
            state.mic = 'on';
            state.track = track ? 'live' : 'ended';
            track?.addEventListener('ended', () => {
              if (micStream === stream) micOff(true);
            });
            voice = mod.createVoice({
              ctx: audioCtx,
              stream,
              send,
              ice: lastIce,
              lite,
              mpu,
              isMuted: (id) => store.muted.includes(id) || store.blocked.includes(id),
            });
            pairAt = performance.now();
            lastAsk = 'voice';
            send({ t: 'voice', on: true, ack16: true });
            renderHud();
          },
          () => {
            for (const tr of stream.getTracks()) tr.stop();
            if (gen !== micGen) return;
            micBusy = false;
            showToast('voiceOff');
            renderHud();
          },
        ),
      () => {
        if (gen !== micGen) return;
        micBusy = false;
        state.mic = 'denied';
        showToast('micDenied');
        renderHud();
      },
    );
  }

  // close every call and stop the mic track (3g). auto: a 3g event, not the
  // visitor's tap; then the line "Voice stopped…" shows once, in walk mode
  function micOff(auto) {
    micGen += 1;
    micBusy = false;
    const was = state.mic === 'on';
    voice?.stop();
    voice = null;
    if (micStream) {
      for (const tr of micStream.getTracks()) tr.stop();
      micStream = null;
      state.track = 'ended';
    }
    if (was) {
      state.mic = 'off';
      send({ t: 'voice', on: false });
      if (auto && getWalk()?.active) showToast('voiceStopped');
    }
    iceAsked = false;
    if (root) renderHud();
  }

  // every frame while open: panners, the ring, the 10-minute rule, re-mint
  function updateVoice(w) {
    if (!voice) return;
    const now = performance.now();
    camDir ||= camera.position.clone();
    camera.getWorldDirection(camDir);
    voice.update(camera, camDir, w.position, (id) => {
      const p = peers.get(id);
      return p && p.cx != null ? { x: p.cx, y: p.y ?? 0, z: p.cz } : null;
    });
    if (voice.size > 0) pairAt = now;
    else if (now - pairAt > NO_PAIR_MS) return micOff(true);
    // 25 minutes after the last set, with a live call: ask once (3b)
    if (lastIce && !iceAsked && voice.live > 0 && now - iceAt > ICE_REMINT_MS) {
      iceAsked = send({ t: 'ice' });
    }
  }

  // ---- "Go there" (7b, invite rooms only): 2 m behind the walker, on a free point
  function goThere(id) {
    const w = getWalk();
    const p = peers.get(id);
    if (!room || !w?.active || !p || p.cx == null || performance.now() < goUntil) return;
    if (w.riding) w.dismount();
    const x = p.cx - (2 * Math.sin(p.cyaw)) / mpu;
    const z = p.cz + (2 * Math.cos(p.cyaw)) / mpu;
    const at = w.freeNear(x, z, 4);
    if (!at) return showToast('street');
    w.teleport(at.x, at.z);
    w.turn?.(p.cyaw, 0);
    goUntil = performance.now() + GO_MS;
    closePanel();
  }

  // ---- invite rooms (4d, 7b)
  function askInvite() {
    if (room || state.conn !== 'open') return;
    send({ t: 'invite' });
  }

  function onInvite(m) {
    if (room || typeof m.code !== 'string' || !CODE_RE.test(m.code)) return;
    const query = new URLSearchParams({ social: '1', room: m.code, lang: language, ...inviteParams() });
    const url = `${location.origin}/play?${query}#${invitePlace()}`;
    state.inviteUrl = url;
    inviteLine = 'copy';
    const copy = navigator.clipboard?.writeText ? navigator.clipboard.writeText(url).then(() => true, () => false) : Promise.resolve(false);
    // the People panel opens on the invite room's welcome and shows the
    // line with the link (a toast over the panel would repeat it)
    copy.then((done) => {
      inviteLine = done ? 'copied' : 'copy';
      renderPanel();
    });
    switchRoom(m.code, null);
    // the People panel shows the link once the invite room welcomes me
    peopleOnWelcome = true;
  }

  function leaveRoom() {
    if (!room) return;
    switchRoom(null, null);
  }

  // ---- chat (6b, 7a, 7c)
  function say(body) {
    if (state.conn !== 'open') return false;
    const lines = saidLines(body, language);
    if (!lines) return false;
    if (!send({ t: 'say', ...body })) return false;
    // my own line shows when no refusing notice came (6b: a refused line
    // goes nowhere, my own log included)
    clearTimeout(own?.timer);
    const entry = { from: state.id, name: state.name, ...lines, mine: true };
    own = { timer: setTimeout(() => {
      own = null;
      addLine(entry);
    }, OWN_MS) };
    return true;
  }

  function dropOwn() {
    if (!own) return;
    clearTimeout(own.timer);
    own = null;
  }

  function addLine(e) {
    e.id = ++logSeq;
    log.push(e);
    if (log.length > LOG_MAX) log.shift();
    if (open !== 'chat') unread = true;
    renderChat();
    renderHud();
  }

  function renderChat() {
    if (!chat) return;
    form.hidden = !state.caps.text;
    input.readOnly = !store.ack16;
    if (chat.hidden) return;
    const shown = log.filter((e) => e.mine || (!store.muted.includes(e.from) && !store.blocked.includes(e.from)));
    const key = shown.map((e) => e.id).join(',');
    if (logEl.dataset.key === key) return;
    logEl.dataset.key = key;
    logEl.textContent = '';
    for (const e of shown) {
      const li = document.createElement('li');
      li.className = `social-msg${e.mine ? ' is-mine' : ''}`;
      const who = document.createElement('b');
      who.textContent = e.name || '';
      const main = document.createElement('span');
      main.className = 'social-msg-main';
      main.textContent = e.main;
      li.append(who, ' ', main);
      if (e.sub) {
        const sub = document.createElement('span');
        sub.className = 'social-msg-sub';
        sub.lang = 'pt-PT';
        sub.textContent = e.sub;
        li.append(sub);
      }
      logEl.append(li);
    }
    logEl.scrollTop = logEl.scrollHeight;
  }

  function onSaid(m) {
    if (typeof m.from !== 'string' || store.blocked.includes(m.from)) return;
    const lines = saidLines(m, language);
    if (!lines) return;
    const p = peers.get(m.from);
    const muted = store.muted.includes(m.from);
    if (!muted) avatars?.say(m.from, lines.main, lines.sub);
    addLine({ from: m.from, name: p?.name || '', ...lines, mine: false });
  }

  // ---- connection
  const roomKey = () => room || 'open';
  const urlFor = () => `${base}/ws/${encodeURIComponent(city.id)}${room ? `/${room}` : ''}`;

  function clearTimers() {
    clearTimeout(retryT);
    clearTimeout(welcomeT);
    retryT = welcomeT = 0;
  }

  function connect() {
    clearTimers();
    if (dead) return;
    stopped = false;
    canRetry = false;
    autoNext = false;
    welcomed = false;
    ackSent = false;
    state.conn = 'connecting';
    state.url = urlFor();
    state.room = room;
    let sock;
    try {
      sock = new WebSocket(state.url);
    } catch {
      failed(null);
      return;
    }
    ws = sock;
    sock.onopen = () => {
      if (ws !== sock) return;
      const hello = { v: V, t: 'hello', city: city.id, room, lang: language, resume: store.resume[roomKey()] || null, view: state.view, blocks: store.blocked.slice(-20), ack16: store.ack16 };
      if (noStats) hello.stats = false;
      sock.send(JSON.stringify(hello));
    };
    sock.onmessage = (ev) => {
      if (ws !== sock || typeof ev.data !== 'string') return;
      let m;
      try {
        m = JSON.parse(ev.data);
      } catch {
        return;
      }
      onMessage(m);
    };
    sock.onclose = (ev) => {
      if (mine === sock) {
        mine = null;
        return;
      }
      if (ws !== sock) return;
      ws = null;
      onClosed(ev.code);
    };
    // a refused upgrade gives error, then close 1006 (11d): the close decides
    sock.onerror = () => {};
    // open but no welcome within 5 s: the same failure as a refusal
    welcomeT = setTimeout(() => {
      if (ws !== sock || welcomed) return;
      closeMine(1000);
      failed(null);
    }, WELCOME_MS);
  }

  // I close the socket: no retry follows
  function closeMine(code = 1000) {
    const sock = ws;
    ws = null;
    clearTimeout(welcomeT);
    if (!sock) return;
    mine = sock;
    try {
      sock.close(code);
    } catch {
      /* already closed */
    }
  }

  function teardown({ quiet = false } = {}) {
    // 3g: every call closes and the mic stops, at once, before any retry
    micOff(!quiet);
    lastIce = null;
    iceAt = 0;
    peers.clear();
    offsets.length = 0;
    offset = null;
    last = null;
    dropOwn();
    log.length = 0;
    unread = false;
    avatars?.clear();
    renderChat();
  }

  function retryIn(s) {
    clearTimeout(retryT);
    retryT = setTimeout(() => {
      retryT = 0;
      if (!getWalk()?.active || isHidden) {
        autoNext = true;
        return;
      }
      connect();
    }, s * 1000);
  }

  function backoff() {
    if (tries >= BACKOFF.length) {
      stopped = true;
      canRetry = true;
      if (!line) line = 'off';
      renderHud();
      return;
    }
    retryIn(BACKOFF[tries]);
    tries += 1;
  }

  // a failure before welcome: refused, unreachable, or no welcome in 5 s
  function failed(code) {
    teardown();
    state.conn = 'closed';
    state.code = code;
    if (tries === 0) showToast('off');
    line = 'off';
    backoff();
    renderHud();
  }

  // the switching state of 11d: an invite made or left (key null), or an
  // invite room that ended or removed me (key 'ended' | 'removed')
  function switchRoom(next, key) {
    if (ws) closeMine(1000);
    teardown({ quiet: !!key });
    if (key) {
      showToast(key);
      line = key;
    }
    room = next;
    const url = new URL(location.href);
    if (next) url.searchParams.set('room', next);
    else url.searchParams.delete('room');
    history.replaceState(history.state, '', url);
    state.conn = 'switching';
    tries = 0;
    goUntil = performance.now() + GO_MS;
    connect();
    renderHud();
  }

  function onClosed(code) {
    clearTimeout(welcomeT);
    const had = welcomed;
    welcomed = false;
    state.code = code;
    if (code === 4011 && room) return switchRoom(null, 'ended');
    if (code === 4004 && room) return switchRoom(null, 'removed');
    teardown();
    state.conn = 'closed';
    if (code === 4003) {
      line = 'full';
      stopped = true;
      canRetry = true;
      showToast('full');
    } else if (code === 4004 || code === 4008) {
      line = 'off';
      dead = true;
      showToast('off');
    } else if (code === 4001) {
      if (!once4001) {
        once4001 = true;
        retryIn(2);
      } else {
        line = 'off';
        stopped = true;
        canRetry = true;
      }
    } else if (code === 4012) {
      autoNext = true;
    } else if (code === 4029) {
      line = 'off';
      showToast('off');
      if (!once4029) {
        once4029 = true;
        retryIn(60);
      } else {
        stopped = true;
        canRetry = true;
      }
    } else if (!had) {
      // refused before open, or closed before welcome
      if (tries === 0) showToast('off');
      line = 'off';
      backoff();
    } else {
      // network, deploy, restart, or any other code: backoff, silent
      tries = 0;
      backoff();
    }
    renderHud();
  }

  function tryAgain() {
    if (dead) return;
    tries = 0;
    once4001 = once4029 = false;
    line = null;
    closeMine(1000);
    connect();
    renderHud();
  }

  function send(msg) {
    if (ws && ws.readyState === 1 && welcomed) {
      ws.send(JSON.stringify(msg));
      return true;
    }
    return false;
  }

  // ---- messages
  function snap(p, at, x, z, yaw, ride) {
    const ring = p.ring;
    ring.push({ at, x, z, yaw, ride });
    if (ring.length > 4) ring.shift();
  }

  function onMessage(m) {
    switch (m.t) {
      case 'welcome': {
        if (m.v !== V) {
          closeMine(1000);
          teardown();
          state.conn = 'closed';
          line = 'off';
          dead = true;
          showToast('off');
          renderHud();
          return;
        }
        clearTimeout(welcomeT);
        welcomed = true;
        tries = 0;
        once4001 = false;
        stopped = false;
        canRetry = false;
        line = null;
        state.id = m.id;
        state.name = m.name;
        state.caps = { text: !!m.caps?.text, voice: !!m.caps?.voice };
        state.climb = m.climb === 1;
        if (Number.isFinite(m.mpu) && m.mpu > 0) mpu = m.mpu;
        state.n = m.count?.n ?? 0;
        state.near = m.count?.near ?? null;
        store.resume[roomKey()] = m.resume;
        save();
        peers.clear();
        if (getWalk()?.active && !isHidden) {
          state.conn = 'open';
          sendPose(true);
        } else {
          state.conn = 'lingering';
          startLinger();
        }
        renderChat();
        renderHud();
        if (peopleOnWelcome && state.conn === 'open') openPanel();
        peopleOnWelcome = false;
        return;
      }
      case 'join': {
        if (typeof m.id !== 'string' || store.blocked.includes(m.id)) return;
        const p = peers.get(m.id) || { name: '', voice: false, ring: [], cx: null, cz: null, cyaw: 0, ride: 0, y: null, yx: null, yz: null, speed: 0 };
        p.name = String(m.name || '');
        p.voice = !!m.voice;
        p.ring = [];
        // no server time comes with join: it holds until the next ps
        snap(p, offset != null ? performance.now() + offset - DELAY_MS : -Infinity, +m.x, +m.z, +m.yaw, m.ride ? 1 : 0);
        p.cx = +m.x;
        p.cz = +m.z;
        p.cyaw = +m.yaw;
        peers.set(m.id, p);
        renderHud();
        return;
      }
      case 'leave':
        voice?.close(m.id);
        if (peers.delete(m.id)) renderHud();
        return;
      case 'mic': {
        const p = peers.get(m.id);
        if (p) p.voice = !!m.on;
        return;
      }
      case 'ps': {
        if (!Array.isArray(m.list) || !Number.isFinite(m.at)) return;
        offsets.push(m.at - performance.now());
        if (offsets.length > 20) offsets.shift();
        offset = Math.min(...offsets);
        const seen = m.full ? new Set() : null;
        for (const e of m.list) {
          if (!Array.isArray(e)) continue;
          const [id, x, z, yaw, ride] = e;
          seen?.add(id);
          const p = peers.get(id);
          if (!p) continue;
          // a join snapshot waits for the first server time
          if (p.ring.length === 1 && p.ring[0].at === -Infinity) p.ring[0].at = m.at - SEND_MS;
          snap(p, m.at, +x, +z, +yaw, ride ? 1 : 0);
        }
        if (seen) {
          for (const id of [...peers.keys()]) if (!seen.has(id)) peers.delete(id);
          renderHud();
        }
        return;
      }
      case 'count':
        state.n = m.n ?? state.n;
        state.near = m.near ?? null;
        renderHud();
        return;
      case 'said':
        onSaid(m);
        return;
      case 'invite':
        onInvite(m);
        return;
      case 'notice': {
        const code = String(m.code);
        state.notices.push(code);
        if (state.notices.length > 10) state.notices.shift();
        if (code === 'filtered' || code === 'slow' || code === 'settling') {
          dropOwn();
          showToast(code);
        } else if (code === 'ack16') {
          // the declaration did not reach the server: ask again (6g), in
          // the sheet of the action it refused
          dropOwn();
          store.ack16 = false;
          ackSent = false;
          save();
          renderChat();
          if (lastAsk === 'voice') {
            micOff(false);
            openVoiceConsent();
          } else openConsent();
        } else if (code === 'voice-off') {
          // no TURN, or a mint limit (3b): this pair did not form
          showToast('voiceOff');
        }
        return;
      }
      case 'climb':
        if (typeof m.id === 'string' && !store.blocked.includes(m.id)) for (const fn of climbFns) fn(m);
        return;
      case 'ice':
        // a TURN set (3b): kept for the next pair; live calls restart ICE
        if (!Array.isArray(m.servers)) return;
        lastIce = { servers: m.servers, policy: m.policy };
        iceAt = performance.now();
        iceAsked = false;
        voice?.setIce(lastIce);
        return;
      case 'pair':
        if (typeof m.with !== 'string' || !voice) return;
        // a pair with a blocked walker cannot form on the server; a stale
        // one is closed by the unpair that follows the block
        if (store.blocked.includes(m.with)) return;
        voice.pair(m.with, m.polite === true);
        pairAt = performance.now();
        return;
      case 'unpair':
        if (typeof m.with === 'string') voice?.unpair(m.with);
        return;
      case 'sig':
        if (typeof m.from === 'string') voice?.sig(m);
        return;
      default:
        return;
    }
  }

  // ---- pose sender (9a)
  function sendPose(force) {
    const w = getWalk();
    if (!w?.active || state.conn !== 'open') return;
    const p = w.position;
    const ride = w.riding ? 1 : 0;
    const now = performance.now();
    const cur = { x: r2(p.x), z: r2(p.z), yaw: r2(p.yaw), ride };
    if (!force && last) {
      const moved = Math.hypot(cur.x - last.x, cur.z - last.z) * mpu > 0.05 || Math.abs(shortArc(0, cur.yaw - last.yaw, 1)) > 0.05 || ride !== last.ride;
      const differs = cur.x !== last.x || cur.z !== last.z || cur.yaw !== last.yaw;
      if (moved) lastMoveAt = now;
      const due = now - last.at >= SEND_MS;
      // moving: 4 Hz; stopped: one final pose; still: one every 60 s
      if (!((moved && due) || (differs && due && now - lastMoveAt >= SEND_MS) || now - last.at >= KEEPALIVE_MS)) return;
    }
    send({ t: 'p', ...cur });
    last = { ...cur, at: now };
  }

  // ---- interpolation (9b)
  function sample(p, rt) {
    const ring = p.ring;
    const n = ring.length;
    if (!n) return;
    let a = ring[0], b = null;
    if (rt <= a.at || n === 1) {
      set(p, a, 0);
      return;
    }
    for (let i = 1; i < n; i++) {
      if (ring[i].at >= rt) {
        a = ring[i - 1];
        b = ring[i];
        break;
      }
    }
    if (!b) {
      // past the newest: extrapolate at most 250 ms, then hold
      const s1 = ring[n - 1], s0 = ring[n - 2];
      const span = s1.at - s0.at;
      const far = Math.hypot(s1.x - s0.x, s1.z - s0.z) * mpu > SNAP_M;
      if (span <= 0 || far || !Number.isFinite(span)) {
        set(p, s1, 0);
        return;
      }
      const k = Math.min(rt - s1.at, EXTRA_MS) / span;
      const speed = rt - s1.at < EXTRA_MS ? (Math.hypot(s1.x - s0.x, s1.z - s0.z) * mpu) / (span / 1000) : 0;
      p.cx = s1.x + (s1.x - s0.x) * k;
      p.cz = s1.z + (s1.z - s0.z) * k;
      p.cyaw = shortArc(s0.yaw, s1.yaw, 1 + k);
      p.ride = s1.ride;
      p.speed = speed;
      return;
    }
    const span = b.at - a.at;
    if (!Number.isFinite(span) || span <= 0 || Math.hypot(b.x - a.x, b.z - a.z) * mpu > SNAP_M) {
      // a jump over 10 m snaps, no slide through buildings
      set(p, rt >= b.at ? b : a, 0);
      return;
    }
    const k = (rt - a.at) / span;
    p.cx = a.x + (b.x - a.x) * k;
    p.cz = a.z + (b.z - a.z) * k;
    p.cyaw = shortArc(a.yaw, b.yaw, k);
    p.ride = b.ride;
    p.speed = (Math.hypot(b.x - a.x, b.z - a.z) * mpu) / (span / 1000);
  }
  function set(p, s, speed) {
    p.cx = s.x;
    p.cz = s.z;
    p.cyaw = s.yaw;
    p.ride = s.ride;
    p.speed = speed;
  }

  const drawList = [];
  function drawPeers(dt, w) {
    if (!avatars) return;
    const rt = offset != null ? performance.now() + offset - DELAY_MS : Infinity;
    drawList.length = 0;
    for (const [id, p] of peers) {
      sample(p, rt);
      // feet on the drawn ground (9b); the height is cached per 10 cm
      if (p.y == null || Math.abs(p.cx - p.yx) + Math.abs(p.cz - p.yz) > 0.025) {
        p.y = w.standAt(p.cx, p.cz).y;
        p.yx = p.cx;
        p.yz = p.cz;
      }
      const speaking = !!voice && !store.muted.includes(id) && voice.speaking(id);
      drawList.push({ id, name: p.name, voice: p.voice, speaking, x: p.cx, y: p.y, z: p.cz, yaw: p.cyaw, speedMs: Math.min(p.speed, 12), ...live.place?.(id) });
    }
    const tagged = avatars.sync(drawList, w.position, dt);
    for (const [id, p] of peers) p.tag = tagged.has(id);
  }

  // ---- lifecycle (11d)
  function startLinger() {
    clearTimeout(lingerT);
    lingerT = setTimeout(() => {
      lingerT = 0;
      if (state.conn !== 'lingering') return;
      closeMine(1000);
      teardown();
      state.conn = 'idle';
      autoNext = true;
    }, LINGER_MS);
  }

  function onWalkStart() {
    build();
    avatars.setVisible(true);
    clearTimeout(lingerT);
    goUntil = performance.now() + GO_MS;
    if (ws && welcomed && (state.conn === 'lingering' || state.conn === 'hidden')) {
      state.conn = 'open';
      last = null;
      sendPose(true);
    } else if (!ws && !retryT && (state.conn === 'idle' || autoNext)) {
      tries = 0;
      connect();
    }
    renderHud();
  }

  function onWalkEnd() {
    closePanel();
    for (const d of [consent, report, voiceSheet]) if (d?.open) d.close('cancel');
    // walk end (3g): close all, stop the mic
    micOff(true);
    avatars?.setVisible(false);
    if (state.conn === 'open') {
      state.conn = 'lingering';
      startLinger();
    }
    renderHud();
  }

  function onVisibility() {
    isHidden = document.visibilityState === 'hidden';
    clearTimeout(hiddenT);
    clearTimeout(hiddenCloseT);
    if (!isHidden && voiceEndedHidden) {
      voiceEndedHidden = false;
      if (getWalk()?.active) showToast('voiceStopped');
    }
    if (isHidden) {
      hiddenT = setTimeout(() => {
        if (state.conn !== 'open' && state.conn !== 'lingering') return;
        // hidden for over 30 s (3g): close all, stop the mic; the socket stays
        voiceEndedHidden = state.mic === 'on';
        micOff(false);
        clearTimeout(lingerT);
        state.conn = 'hidden';
        renderHud();
      }, HIDDEN_MS);
      hiddenCloseT = setTimeout(() => {
        if (state.conn !== 'hidden') return;
        closeMine(1000);
        teardown();
        state.conn = 'idle';
        autoNext = true;
      }, HIDDEN_CLOSE_MS);
      return;
    }
    const active = !!getWalk()?.active;
    if (state.conn === 'hidden') {
      if (active) {
        state.conn = 'open';
        last = null;
        sendPose(true);
      } else {
        state.conn = 'lingering';
        startLinger();
      }
    } else if (active && !ws && !retryT && (state.conn === 'idle' || autoNext)) {
      connect();
    }
    renderHud();
  }
  document.addEventListener('visibilitychange', onVisibility);

  // keys (7a): this listener is added before main.js's dispatcher, so it
  // sees each key first. Enter opens the chat, Escape closes a social panel
  // (the walk does not end), M toggles the mic where the room allows voice.
  const onKey = (e) => {
    if (e.defaultPrevented || document.querySelector('dialog[open]')) return;
    const el = document.activeElement;
    if (el && (el.matches?.('input, textarea, select') || el.isContentEditable)) return;
    if (!getWalk()?.active) return;
    // by e.code: KeyM on every layout (ru gives "ь"), the HUD key rule
    if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (state.conn !== 'open' || !state.caps.voice || !root) return;
      e.preventDefault();
      toggleMic();
    } else if (e.key === 'Escape' && open) {
      closePanel();
      e.preventDefault();
    } else if (e.key === 'Enter' && state.conn === 'open' && root) {
      // on a button or a link the native click runs
      if (el && el.matches?.('button, a')) return;
      e.preventDefault();
      openChat();
      if (state.caps.text) input.focus();
      else chat.querySelector('.social-chip')?.focus();
    }
  };
  window.addEventListener('keydown', onKey);

  let hudClock = 0;
  function update(dt) {
    const w = getWalk();
    const active = !!w?.active && arrived();
    if (active !== wasActive) {
      wasActive = active;
      if (active) onWalkStart();
      else onWalkEnd();
    }
    if (!active || state.conn !== 'open') return;
    sendPose(false);
    drawPeers(dt, w);
    updateVoice(w);
    // the panel's distances and the "Go there" timer, a few times a second
    hudClock += dt;
    if (hudClock > 0.5) {
      hudClock = 0;
      if (open === 'people') renderPanel();
    }
  }

  return {
    update,
    get state() {
      const out = {};
      for (const [id, p] of peers) out[id] = { name: p.name, x: p.cx, z: p.cz, yaw: p.cyaw, ride: p.ride, tier: 'figure', tag: !!p.tag, mic: !!p.voice, voice: voice?.info(id) ?? null };
      return {
        ...state,
        room,
        caps: { ...state.caps },
        near: state.near && { ...state.near },
        notices: [...state.notices],
        peers: out,
        // beyond 11e, for the checks: the status line, figures drawn, the
        // open panel, the chat log, the bubbles on screen, mutes and blocks
        line: line && LINE[line],
        shown: avatars?.shown ?? 0,
        panel: open,
        chat: log.map((e) => ({ from: e.from, main: e.main, sub: e.sub, mine: e.mine })),
        bubbles: avatars?.bubbles ?? {},
        muted: [...store.muted],
        blocked: [...store.blocked],
        ack16: store.ack16,
        // the open peer connections (ids), and whether the voice chunk loaded
        calls: voice ? voice.ids() : [],
        voiceLoaded: !!voiceMod,
      };
    },
    send,
    live,
    openPanel,
    openChat,
    closePanel,
    dispose() {
      clearTimers();
      clearTimeout(lingerT);
      clearTimeout(hiddenT);
      clearTimeout(hiddenCloseT);
      clearTimeout(toastT);
      clearTimeout(noteT);
      closeMine(1000);
      teardown();
      audioCtx?.close().catch(() => {});
      audioCtx = null;
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVisibility);
      avatars?.dispose();
      offLayout?.();
      offLayout = null;
      if (hud && open) hud.close(open);
      col?.remove(); // in the rc slot under the HUD
      root?.remove();
      document.body.classList.remove('is-social', 'is-social-sheet');
    },
  };
}
