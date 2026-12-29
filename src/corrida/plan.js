const seconds = (pace) => pace.split(':').reduce((total, part) => total * 60 + Number(part), 0);
const SHAPE = ['5:35', '5:30', '5:20', '5:15', '5:30', '5:30', '5:30', '5:40', '6:10', '5:00'].map(seconds);

export const finishTime = (splits) => splits.reduce((total, split) => total + split, 0);
export const PLAN_MINUTES = [45, 50, 55, 60, 70];
export const splitsFor = (minutes) => SHAPE.map((split) => (split * minutes * 60) / finishTime(SHAPE));

export function distanceAt(splits, time) {
  let left = time;
  for (let km = 0; km < splits.length; km++) {
    if (left <= splits[km]) return (km + left / splits[km]) * 1000;
    left -= splits[km];
  }
  return splits.length * 1000;
}

export function timeAt(splits, distance) {
  const km = Math.min(splits.length - 1, Math.floor(distance / 1000));
  return finishTime(splits.slice(0, km)) + splits[km] * (distance / 1000 - km);
}

export function clock(total) {
  const whole = Math.round(total);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = String(whole % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}

const text = (pt, en, ru) => ({ pt, en, ru });

export const CUES = [
  { km: 0, place: text('Partida, Avenida Central', 'Start, Avenida Central', 'Старт, Avenida Central'), act: text('Liga o relógio. A multidão arranca depressa, tu não.', 'Start your watch. The crowd will go fast. You will not.', 'Включи часы. Толпа рванёт, ты нет.'), feel: text('Ombros em baixo, expira. O primeiro quilómetro é calmo.', 'Shoulders down, breathe out. The first kilometre is calm.', 'Плечи вниз, выдох. Первый километр спокойный.') },
  { km: 0.12, place: 'Rua dos Chãos', act: text('Rua estreita. Mantém o teu lugar, sem ziguezagues.', 'A narrow street. Hold your place, no zigzags.', 'Улица узкая. Держи место, не петляй.'), feel: text('A tua corrida começa mais tarde.', 'Your race begins later.', 'Твой забег начнётся позже.') },
  { km: 0.58, place: 'Rua do Carmo', act: text('Desce até à praça. Olha para o chão.', 'Down to the square. Watch the ground.', 'Вниз к площади. Смотри под ноги.'), feel: text('Passo curto e leve.', 'Short, quiet steps.', 'Шаг короткий и тихий.') },
  { km: 1.06, place: 'Rua Dom Frei Caetano Brandão', act: text('Em frente pelo centro histórico. A Sé fica ao lado.', 'Straight through the old town. The cathedral is close by.', 'Прямо через старый город. Собор Се рядом.'), feel: text('Respiração regular. Ainda consegues falar.', 'Even breathing. You can still talk.', 'Дыхание ровное. Ты ещё можешь говорить.') },
  { km: 1.52, place: 'Largo Paulo Orósio', act: text('Várias curvas seguidas. Faz cada uma com calma.', 'A few turns in a row. Take each one smoothly.', 'Несколько поворотов подряд. Проходи их плавно.'), feel: text('Cara e mãos soltas.', 'Loose face, loose hands.', 'Лицо и руки расслаблены.') },
  { km: 1.84, place: 'Rua Dom Afonso Henriques', act: text('Última parte estreita do centro.', 'The last narrow part of the centre.', 'Последний узкий кусок центра.'), feel: text('A avenida está perto. Sem pressa.', 'The avenue is near. No hurry.', 'Скоро проспект. Не торопись.') },
  { km: 2.38, place: 'Avenida da Liberdade', act: text('Começa a descida. Inclina-te um pouco para a frente.', 'The descent begins. Lean forward a little.', 'Начинается спуск. Лёгкий наклон вперёд.'), feel: text('Deixa a descida trabalhar por ti.', 'Let the slope do the work.', 'Пусть работает уклон.') },
  { km: 2.76, place: 'Avenida da Imaculada Conceição', act: text('Passos rápidos. Não traves com os calcanhares.', 'Quick steps. Do not brake with your heels.', 'Частый шаг. Не тормози пятками.'), feel: text('Vais depressa e respiras bem.', 'You are fast and you breathe easily.', 'Быстро, но дышится легко.') },
  { km: 3.65, place: 'Rotunda Santos da Cunha', act: text('Primeiro retorno. Abranda antes, abre a curva, sai com três passos fortes.', 'First turn. Slow down early, go wide, leave with three strong steps.', 'Первый разворот. Сбавь заранее, зайди шире, выйди на три бодрых шага.'), feel: text('É o ponto mais baixo do percurso.', 'This is the lowest point of the course.', 'Это самая низкая точка трассы.'), slow: true },
  { km: 3.95, place: 'Avenida da Imaculada Conceição', act: text('Agora sobe um pouco. O ritmo baixa, o esforço não muda.', 'Slightly uphill now. The pace drops, the effort stays.', 'Теперь слегка вверх. Темп ниже, усилие то же.'), feel: text('Outros vêm em sentido contrário. Tu segues o teu ritmo.', 'Others come the other way. You keep your own pace.', 'Навстречу бегут люди. Ты держишь свой темп.') },
  { km: 4.85, place: text('Km 5, água', 'Km 5, water', '5 км, вода'), act: text('Bebe uns goles. Está fácil, normal ou difícil?', 'Take a few sips. Is it easy, normal or hard?', 'Пара глотков. Легко, нормально или тяжело?'), feel: text('Decide aqui o ritmo da segunda metade.', 'Choose your pace for the second half here.', 'Здесь ты решаешь, как бежать вторую половину.'), slow: true },
  { km: 5.15, place: 'Largo São João da Ponte', act: text('Segundo retorno. Abranda, vira, acelera.', 'Second turn. Slow down, turn, speed up.', 'Второй разворот. Сбавил, повернул, разогнался.'), feel: text('Metade já está feita.', 'Half is behind you.', 'Половина позади.'), slow: true },
  { km: 5.72, place: 'Avenida João XXI', act: text('Larga e plana. Segue alguém com o teu ritmo.', 'Wide and flat. Follow someone at your pace.', 'Широко и ровно. Беги за кем-то в своём темпе.'), feel: text('Paciência. Aqui guardas forças.', 'Patience. You save strength here.', 'Терпение. Здесь ты бережёшь силы.') },
  { km: 6.64, place: 'Avenida João Paulo II', act: text('O último retorno está perto. Não aceleres.', 'The last turn is near. Do not speed up.', 'Скоро последний разворот. Не ускоряйся.'), feel: text('Passo leve.', 'Light steps.', 'Шаг лёгкий.') },
  { km: 6.95, place: text('Último retorno', 'The last turn', 'Последний разворот'), act: text('Curva larga, três passos fortes.', 'A wide turn, three strong steps.', 'Широкая дуга, три бодрых шага.'), feel: text('Agora começa a tua corrida.', 'Now your race begins.', 'Теперь начинается твой забег.'), slow: true },
  { km: 7.9, place: 'Avenida 31 de Janeiro', act: text('Começa a subida. Passo curto, braços ativos.', 'The climb begins. Short steps, active arms.', 'Начинается подъём. Шаг короче, руки активнее.'), feel: text('O esforço é o mesmo. Já esperavas isto.', 'The effort is the same. You expected this.', 'Усилие то же. Ты этого ждал.'), slow: true },
  { km: 8.15, place: 'Rua de Santa Margarida', act: text('A parte mais dura. Conta vinte passos e recomeça.', 'The hardest part. Count twenty steps, then start again.', 'Самое трудное место. Считай до двадцати шагов и снова.'), feel: text('Custa a todos. É curta.', 'It is hard for everyone. It is short.', 'Тяжело всем. Подъём короткий.'), slow: true },
  { km: 8.7, place: text('O topo', 'The top', 'Вершина'), act: text('Não pares. Expira fundo duas vezes e solta as pernas.', 'Do not stop. Breathe out twice and let your legs go.', 'Не останавливайся. Два глубоких выдоха, отпускай ноги.'), feel: text('A subida acabou.', 'The climb is over.', 'Подъём закончился.'), slow: true },
  { km: 9.05, place: 'Rua Gabriel Pereira de Castro', act: text('Desce. Alonga o passo e acelera.', 'Downhill. Lengthen your stride and speed up.', 'Вниз. Удлиняй шаг и разгоняйся.'), feel: text('Passa um corredor de cada vez.', 'Pass one runner at a time.', 'Обгоняй по одному.') },
  { km: 9.55, place: 'Rua dos Chãos', act: text('A mesma rua da partida. Dá tudo.', 'The same street as at the start. Give everything.', 'Та же улица, что на старте. Теперь можно всё.'), feel: text('Braços mais rápidos, as pernas seguem.', 'Faster arms, the legs will follow.', 'Руки быстрее, ноги догонят.') },
  { km: 9.88, place: text('Meta', 'Finish', 'Финиш'), act: text('Corre para lá da linha, não até à linha.', 'Run through the line, not to the line.', 'Беги за линию, не до неё.'), feel: text('Luzes, barulho, braços no ar. Conseguiste.', 'Lights, noise, arms up. You did it.', 'Огни, шум, руки вверх. У тебя получилось.'), slow: true },
];

export const BREATHS = [
  text('Senta-te bem. Respira pelo nariz.', 'Sit comfortably. Breathe through your nose.', 'Сядь удобно. Дыши носом.'),
  text('Inspira e conta até quatro. Os ombros descem.', 'Breathe in and count to four. Your shoulders drop.', 'Вдох на четыре счёта. Плечи опускаются.'),
  text('Expira e conta até seis. As pernas estão leves.', 'Breathe out and count to six. Your legs are light.', 'Выдох на шесть. Ноги лёгкие.'),
  text('É de noite em Braga. O ar está fresco.', 'It is evening in Braga. The air is cool.', 'Вечер в Браге. Воздух прохладный.'),
  text('Estás na Avenida Central. Falta pouco para a partida.', 'You stand on Avenida Central. The start is near.', 'Ты стоишь на Avenida Central. Скоро старт.'),
];

export const WORDS = {
  km: text('km', 'km', 'км'),
  time: text('tempo', 'time', 'время'),
  pace: text('ritmo /km', 'pace /km', 'темп /км'),
  slope: text('inclinação', 'slope', 'уклон'),
  position: text('Lugar no percurso', 'Place on the course', 'Место на трассе'),
  title: text('São Silvestre de Braga em 3D', 'São Silvestre de Braga in 3D', 'São Silvestre de Braga в 3D'),
  intro: text('Os 10 km da corrida, quilómetro a quilómetro, à noite. Corre o percurso na tua cabeça antes de o correres na rua.', 'All 10 km of the race, at night. Run the course in your mind before you run it on the street.', 'Все 10 км забега, вечером. Пробеги трассу в голове, прежде чем бежать по улицам.'),
  breathe: text('Treino mental', 'Mental training', 'Мысленная тренировка'),
  run: text('Correr já', 'Run now', 'Сразу бежать'),
  fly: text('Sobrevoar o percurso', 'See it from above', 'Облёт трассы'),
  note: text('Página não oficial. O percurso segue as ruas do regulamento. A partida, a meta e o último retorno são aproximados.', 'Not an official page. The course follows the streets in the race rules. The start, the finish and the last turn are approximate.', 'Неофициальная страница. Трасса построена по улицам из регламента. Старт, финиш и последний разворот примерные.'),
  back: text('Mapa de Braga', 'Map of Braga', 'Карта Браги'),
  pause: text('Pausa', 'Pause', 'Пауза'),
  resume: text('Continuar', 'Continue', 'Продолжить'),
  again: text('Outra vez', 'Again', 'Ещё раз'),
  above: text('Ver de cima', 'From above', 'Сверху'),
  eyes: text('Olhos do corredor', 'Runner view', 'Глазами бегуна'),
  voice: text('Voz', 'Voice', 'Голос'),
  skip: text('Saltar', 'Skip', 'Пропустить'),
  speed: text('Velocidade', 'Speed', 'Скорость'),
  goal: text('Tempo final em minutos', 'Finish time in minutes', 'Время на финише в минутах'),
  minutes: text('min', 'min', 'мин'),
  start: text('PARTIDA', 'START', 'СТАРТ'),
  finish: text('META', 'FINISH', 'ФИНИШ'),
  live: text('Em direto', 'Live', 'В эфире'),
  liveIntro: text('{name} corre hoje a São Silvestre. Segue a corrida aqui.', '{name} runs the São Silvestre today. Follow the race here.', '{name} сегодня бежит São Silvestre. Следи за забегом здесь.'),
  watch: text('Ver em direto', 'Watch live', 'Смотреть эфир'),
  before: text('A corrida começa às 19h00, hora de Lisboa. Faltam {time}.', 'The race starts at 19:00 Lisbon time. {time} to go.', 'Старт в 19:00 по Лиссабону. Осталось {time}.'),
  waiting: text('À espera do primeiro sinal do telemóvel.', 'Waiting for the first signal from the phone.', 'Ждём первый сигнал с телефона.'),
  moving: text('Último sinal há {time}. A imagem tem um atraso de 15 segundos.', 'Last signal {time} ago. The picture is 15 seconds late.', 'Последний сигнал {time} назад. Картинка отстаёт на 15 секунд.'),
  quiet: text('Sem sinal há {time}. O corredor continua, só falta a rede.', 'No signal for {time}. The runner goes on, only the network is missing.', 'Нет сигнала {time}. Бегун бежит дальше, пропала только связь.'),
  finished: text('O direto terminou. Obrigado por estares aí!', 'The live run is over. Thank you for being there!', 'Эфир окончен. Спасибо за поддержку!'),
  over: text('O direto terminou.', 'The live run is over.', 'Эфир окончен.'),
  loading: text('A ligar ao direto.', 'Connecting to the live run.', 'Подключаемся к эфиру.'),
  missing: text('Esta ligação não abre nenhum direto. Pede-a outra vez.', 'This link opens no live run. Ask for it again.', 'По этой ссылке эфира нет. Попроси прислать её ещё раз.'),
  follow: text('Seguir', 'Follow', 'Следить'),
  freeMoving: text('Último sinal há {time}. A imagem tem um atraso de 12 segundos.', 'Last signal {time} ago. The picture is 12 seconds late.', 'Последний сигнал {time} назад. Картинка отстаёт на 12 секунд.'),
  freeQuiet: text('Sem sinal há {time}. A marca fica no último lugar conhecido.', 'No signal for {time}. The marker stays at the last known place.', 'Нет сигнала {time}. Метка стоит на последнем известном месте.'),
  freeOutside: text('{name} está agora fora do mapa de Braga.', '{name} is outside the Braga map now.', '{name} сейчас за пределами карты Браги.'),
  offline: text('Sem ligação ao direto. Vamos tentar outra vez.', 'No connection to the live run. We will try again.', 'Нет связи с эфиром. Пробуем ещё раз.'),
};
