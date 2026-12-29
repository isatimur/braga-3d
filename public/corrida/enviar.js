const LOCAL_HOSTS = ['localhost', '127.0.0.1'];
const SERVER = LOCAL_HOSTS.includes(location.hostname) ? 'http://127.0.0.1:8877' : 'https://braga-corrida.isatimur-it.workers.dev';
const SEND_EVERY_MS = 8000;
const MOST_WAITING = 400;
const key = location.hash.slice(1);
const IS_FREE = new URLSearchParams(location.search).has('free');
const PATH = IS_FREE ? '/free' : '/send';
const byId = (id) => document.getElementById(id);
const say = (line) => { byId('state').textContent = line; };
let waiting = [];
let watching = null;
let lock = null;
let isSending = false;

const post = async (message) => {
  const reply = await fetch(`${SERVER}${PATH}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify(message) });
  if (reply.status === 401) throw new Error('Ключ не подошёл. Открой ссылку целиком.');
  if (!reply.ok) throw new Error('Сервер не ответил.');
  return reply.json();
};

const time = (at) => new Date(at * 1000).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Lisbon' });
const NOT_KEPT = { soon: 'Жду следующую точку.', vague: 'GPS пока неточный, точка не принята.', jump: 'Точка далеко от прошлой. Жду следующую.', old: 'Эта точка уже есть.', broken: 'Точка без координат.' };
const STOPPED = 'Показ остановлен. Нажми «Начать показ и проверить GPS», чтобы начать снова.';
const describeFree = (result) => (result.stopped ? STOPPED : result.kept ? `Связь есть. Принято точек: ${result.kept}.` : `Связь есть. ${NOT_KEPT[result.last] ?? 'Точек пока нет.'}`);
const describeRace = (result) => {
  if (result.over) return 'Эфир окончен.';
  if (!result.open) return `Связь есть. Эфир откроется в ${time(result.opensAt)}.`;
  if (result.finished) return 'Эфир окончен.';
  if (result.last === 'away') return 'Связь есть, но ты далеко от трассы.';
  return `Связь есть. На трассе: ${(result.d / 1000).toFixed(2)} км.`;
};

const describe = IS_FREE ? describeFree : describeRace;

const toPoint = ({ coords, timestamp }) => ({ t: timestamp / 1000, lat: coords.latitude, lon: coords.longitude, acc: coords.accuracy });

const flush = async () => {
  if (isSending || !waiting.length) return;
  isSending = true;
  const batch = waiting;
  waiting = [];
  try {
    const result = await post({ points: batch });
    say(describe(result));
    if (result.finished || result.over) halt();
  } catch (error) {
    waiting = [...batch, ...waiting].slice(-MOST_WAITING);
    say(`${error.message} Точек в очереди: ${waiting.length}.`);
  }
  isSending = false;
};

const keepAwake = async () => {
  try {
    lock = await navigator.wakeLock?.request('screen');
  } catch {
    lock = null;
  }
};

let timer = null;
const halt = () => {
  if (watching !== null) navigator.geolocation.clearWatch(watching);
  watching = null;
  clearInterval(timer);
  lock?.release();
  byId('go').hidden = false;
};

const HOW_TO_ALLOW = 'Доступ к геопозиции закрыт. iPhone: Настройки → Конфиденциальность → Службы геолокации → Сайты Safari → «При использовании». Android: Настройки → Приложения → Chrome → Разрешения → Местоположение. Потом обнови страницу.';
const gpsTrouble = (error) => say(error.code === 1 ? HOW_TO_ALLOW : 'GPS пока не видит спутники.');

byId('test').addEventListener('click', () => {
  say('Проверяю.');
  navigator.geolocation.getCurrentPosition(async (position) => {
    try {
      const result = await post({ start: IS_FREE, points: [toPoint(position)] });
      say(`${describe(result)} Точность GPS ${Math.round(position.coords.accuracy)} м.`);
    } catch (error) {
      say(error.message);
    }
  }, gpsTrouble, { enableHighAccuracy: true, timeout: 20000 });
});

byId('go').addEventListener('click', async () => {
  byId('go').hidden = true;
  waiting = [];
  if (IS_FREE) {
    try {
      await post({ start: true });
    } catch (error) {
      byId('go').hidden = false;
      say(`Показ не начат. ${error.message} Нажми ещё раз.`);
      return;
    }
  }
  say('Ищу спутники.');
  keepAwake();
  watching = navigator.geolocation.watchPosition((position) => { waiting.push(toPoint(position)); }, gpsTrouble, { enableHighAccuracy: true, maximumAge: 0 });
  timer = setInterval(flush, SEND_EVERY_MS);
});

byId('stop').addEventListener('click', async () => {
  if (!confirm(IS_FREE ? 'Остановить и удалить след?' : 'Остановить эфир? Начать его снова не получится.')) return;
  try {
    const result = await post({ stop: true });
    if (result.stopped) {
      halt();
      waiting = [];
      say('Показ остановлен, след удалён. OwnTracks может слать дальше: сервер не примет точки, пока ты не начнёшь снова.');
      return;
    }
    if (result.finished || result.over) halt();
    say(result.open && !result.finished ? 'Забег ещё не начался, эфир не тронут.' : describe(result));
  } catch (error) {
    say(`Эфир не остановлен. ${error.message} Нажми ещё раз.`);
  }
});

document.addEventListener('visibilitychange', () => { if (!document.hidden && watching !== null) keepAwake(); });

const settings = {
  _type: 'configuration', mode: 3, url: `${SERVER}${PATH}`, auth: true, usePassword: true, username: 'run', password: key,
  tid: 'TI', deviceId: 'phone', monitoring: 2, locatorInterval: 10, locatorDisplacement: 10, cmd: false, ranging: false,
};
byId('app').href = `owntracks:///config?inline=${encodeURIComponent(btoa(JSON.stringify(settings)))}`;
if (IS_FREE) {
  document.title = 'Где я сейчас';
  document.querySelector('h1').textContent = 'Где я сейчас';
  byId('stop').textContent = 'Остановить и удалить след';
  byId('test').textContent = 'Начать показ и проверить GPS';
}
if (!key) say('В ссылке нет ключа.');
