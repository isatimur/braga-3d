const LOCAL_HOSTS = ['localhost', '127.0.0.1'];
const SERVER = LOCAL_HOSTS.includes(location.hostname) ? 'http://127.0.0.1:8877' : 'https://braga-corrida.isatimur-it.workers.dev';
const SEND_EVERY_MS = 8000;
const MOST_WAITING = 400;
const key = location.hash.slice(1);
const byId = (id) => document.getElementById(id);
const say = (line) => { byId('state').textContent = line; };
let waiting = [];
let watching = null;
let lock = null;
let isSending = false;

const post = async (message) => {
  const reply = await fetch(`${SERVER}/send`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify(message) });
  if (reply.status === 401) throw new Error('Ключ не подошёл. Открой ссылку целиком.');
  if (!reply.ok) throw new Error('Сервер не ответил.');
  return reply.json();
};

const FREE_REPLIES = { kept: 'Точка принята.', old: 'Точка принята.', vague: 'GPS пока неточный, точка не принята.', jump: 'Точка слишком далеко от прошлой, не принята.' };
const describe = (result) => {
  if (!result.open) return `Связь есть. Свободный режим. ${FREE_REPLIES[result.free] ?? 'Точек пока нет.'}`;
  if (result.finished) return 'Эфир окончен.';
  if (result.last === 'away') return 'Связь есть, но ты далеко от трассы.';
  return `Связь есть. На трассе: ${(result.d / 1000).toFixed(2)} км.`;
};

const toPoint = ({ coords, timestamp }) => ({ t: timestamp / 1000, lat: coords.latitude, lon: coords.longitude, acc: coords.accuracy });

const flush = async () => {
  if (isSending || !waiting.length) return;
  isSending = true;
  const batch = waiting;
  waiting = [];
  try {
    const result = await post({ points: batch });
    say(describe(result));
    if (result.open && result.finished) halt();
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

const gpsTrouble = (error) => say(error.code === 1 ? 'Доступ к геопозиции закрыт. iPhone: Настройки → Конфиденциальность → Службы геолокации → Сайты Safari → «При использовании». Android: Настройки → Приложения → Chrome → Разрешения → Местоположение. Потом обнови страницу.' : 'GPS пока не видит спутники.');

byId('test').addEventListener('click', () => {
  say('Проверяю.');
  navigator.geolocation.getCurrentPosition(async (position) => {
    try {
      const result = await post({ points: [toPoint(position)] });
      say(`${describe(result)} Точность GPS ${Math.round(position.coords.accuracy)} м.`);
    } catch (error) {
      say(error.message);
    }
  }, gpsTrouble, { enableHighAccuracy: true, timeout: 20000 });
});

byId('go').addEventListener('click', () => {
  byId('go').hidden = true;
  say('Ищу спутники.');
  keepAwake();
  watching = navigator.geolocation.watchPosition((position) => { waiting.push(toPoint(position)); }, gpsTrouble, { enableHighAccuracy: true, maximumAge: 0 });
  timer = setInterval(flush, SEND_EVERY_MS);
});

byId('stop').addEventListener('click', async () => {
  if (!confirm('Остановить? Во время забега начать эфир снова не получится.')) return;
  try {
    const result = await post({ stop: true });
    if (result.finished || !result.open) halt();
    say(!result.open ? 'Отправка остановлена.' : !result.finished ? 'Забег ещё не начался, эфир не тронут.' : describe(result));
  } catch (error) {
    say(`Эфир не остановлен. ${error.message} Нажми ещё раз.`);
  }
});

document.addEventListener('visibilitychange', () => { if (!document.hidden && watching !== null) keepAwake(); });

const settings = {
  _type: 'configuration', mode: 3, url: `${SERVER}/send`, auth: true, usePassword: true, username: 'run', password: key,
  tid: 'TI', deviceId: 'phone', monitoring: 2, locatorInterval: 10, locatorDisplacement: 10, cmd: false, ranging: false,
};
byId('app').href = `owntracks:///config?inline=${encodeURIComponent(btoa(JSON.stringify(settings)))}`;
if (!key) say('В ссылке нет ключа.');
