// Street missions data (src/street-missions.js): the people, the missions,
// the parked scooters and the save key. Pure: no three.js, no DOM, so node
// scripts (check-festas, check-social) and the Caderneta can import it
// without the missions chunk.

export const MISSIONS_SAVE = 'braga-street-missions-v1';

// [lat, lon] spots on the street (data/roads.json, Rua Dom Diogo de Sousa and Rua do Souto)
export const PEOPLE = [
  { id: 'pasteleira', at: [41.55052, -8.42661], name: 'Dona Rosa', role: { pt: 'pastelaria do Souto', en: 'pastry shop owner', ru: 'хозяйка пастелария' },
    line: { pt: 'Os pastéis saem do forno às dez. Quem chega tarde, fica a ver!', en: 'The pastéis come out of the oven at ten. Late ones just watch!', ru: 'Паштейш выходят из печи в десять. Кто опоздал — только смотрит!' } },
  { id: 'pescador', at: [41.55021, -8.42962], name: 'Sr. Joaquim', role: { pt: 'pescador da Póvoa', en: 'fisherman from Póvoa', ru: 'рыбак из Повуа' },
    line: { pt: 'Venho a Braga pela Sé e pelos pastéis. O mar espera.', en: 'I come to Braga for the cathedral and the pastéis. The sea can wait.', ru: 'Я приезжаю в Брагу ради собора и пирожных. Море подождёт.' } },
  { id: 'estudante', at: [41.55036, -8.42815], name: 'Inês', role: { pt: 'estudante da Universidade do Minho', en: 'University of Minho student', ru: 'студентка Университета Минью' },
    line: { pt: 'Esta capa já viu três Enterros da Gata!', en: 'This cape has seen three Enterro da Gata festivals!', ru: 'Эта мантия видела три праздника Энтерру да Гата!' } },
  { id: 'taxista', at: [41.55065, -8.4254], name: 'Sr. Armando', role: { pt: 'taxista', en: 'taxi driver', ru: 'таксист' },
    line: { pt: 'Trinta anos ao volante. Conheço cada pedra desta cidade.', en: 'Thirty years at the wheel. I know every stone of this city.', ru: 'Тридцать лет за рулём. Знаю каждый камень в этом городе.' } },
  { id: 'musico', at: [41.55041, -8.42767], name: 'Tiago', role: { pt: 'músico de rua', en: 'street musician', ru: 'уличный музыкант' },
    line: { pt: 'A guitarra portuguesa tem doze cordas e uma saudade em cada uma.', en: 'The Portuguese guitar has twelve strings and a saudade in each one.', ru: 'У португальской гитары двенадцать струн и в каждой — саудаде.' } },
  { id: 'fadista', at: [41.55002, -8.42722], name: 'Amélia', role: { pt: 'fadista', en: 'fado singer', ru: 'исполнительница фаду' },
    line: { pt: 'Hoje à noite canto perto da Sé. Apareça!', en: 'Tonight I sing near the cathedral. Come by!', ru: 'Сегодня вечером пою у собора. Приходите!' } },
  { id: 'futebolista', at: [41.55079, -8.42411], name: 'Rúben', role: { pt: 'avançado do clube do bairro', en: 'striker of the local club', ru: 'нападающий местного клуба' },
    line: { pt: 'Domingo há jogo. Treino a correr nestas ruas.', en: 'Match on Sunday. I train by running these streets.', ru: 'В воскресенье матч. Тренируюсь, бегая по этим улицам.' } },
  { id: 'avo-minhota', at: [41.55027, -8.42905], name: 'Avó Conceição', role: { pt: 'avó minhota', en: 'grandmother from Minho', ru: 'бабушка из Минью' },
    line: { pt: 'Este ouro é filigrana de Póvoa de Lanhoso. Foi da minha mãe.', en: 'This gold is filigree from Póvoa de Lanhoso. It was my mother\'s.', ru: 'Это золото — филигрань из Повуа-ди-Ланьозу. Оно было маминым.' } },
];

// A mission: who gives it, the stops in order (person ids or [lat, lon]), the time, the points.
// The time fits the walkable route, not the straight line: about 3 m/s of
// running with the turns and the crowd (pasteis 340 m, corrida 700 m, guitarra
// 230 m), and about 6 m/s on a scooter for chave (860 m).
export const MISSIONS = [
  { id: 'pasteis', giver: 'pasteleira', stops: ['pescador'], seconds: 130, points: 300,
    title: { pt: 'Pastéis quentes', en: 'Hot pastéis', ru: 'Горячие паштейш' },
    ask: { pt: 'O Sr. Joaquim encomendou uma caixa de pastéis e está no Arco da Porta Nova. Leva-lhos antes que arrefeçam!', en: 'Sr. Joaquim ordered a box of pastéis and he is at the Arco da Porta Nova. Take them before they go cold!', ru: 'Сеньор Жоаким заказал коробку паштейш и ждёт у Арки Порта-Нова. Отнеси, пока не остыли!' },
    goal: { pt: 'Leva os pastéis ao Sr. Joaquim', en: 'Take the pastéis to Sr. Joaquim', ru: 'Отнеси паштейш сеньору Жоакиму' },
    done: { pt: 'Ainda quentinhos! Obrigado.', en: 'Still warm! Thank you.', ru: 'Ещё тёплые! Спасибо.' } },
  { id: 'corrida', giver: 'estudante', stops: ['futebolista', 'estudante'], seconds: 240, points: 400,
    title: { pt: 'Corrida académica', en: 'The academic race', ru: 'Студенческий забег' },
    ask: { pt: 'Aposto que não tocas no Rúben, ao fundo da Rua do Souto, e voltas aqui antes de eu acabar o café!', en: 'Bet you can\'t tag Rúben at the far end of Rua do Souto and get back before I finish my coffee!', ru: 'Спорим, не успеешь добежать до Рубена в конце Руа-ду-Соуту и вернуться, пока я пью кофе!' },
    goal: { pt: 'Toca no Rúben e volta à Inês', en: 'Tag Rúben and run back to Inês', ru: 'Добеги до Рубена и вернись к Инеш' },
    done: { pt: 'Não acredito! Pago eu o próximo café.', en: 'No way! The next coffee is on me.', ru: 'Не может быть! Следующий кофе за мной.' } },
  { id: 'guitarra', giver: 'taxista', stops: ['musico', 'fadista'], seconds: 110, points: 500,
    title: { pt: 'A guitarra esquecida', en: 'The forgotten guitar', ru: 'Забытая гитара' },
    ask: { pt: 'A Amélia deixou a guitarra no meu táxi e canta já a seguir na Sé. O Tiago tem-na guardada. Vai buscá-la e leva-lha!', en: 'Amélia left her guitar in my taxi and she sings at the cathedral soon. Tiago is keeping it. Fetch it and take it to her!', ru: 'Амелия забыла гитару в моём такси, а скоро ей петь у собора. Гитара у Тиагу. Забери и отнеси ей!' },
    goal: { pt: 'Busca a guitarra ao Tiago e leva-a à Amélia', en: 'Get the guitar from Tiago and take it to Amélia', ru: 'Забери гитару у Тиагу и отнеси Амелии' },
    done: { pt: 'Chegou mesmo a tempo. Esta canção é para ti.', en: 'Just in time. This song is for you.', ru: 'Как раз вовремя. Эта песня — для тебя.' } },
  { id: 'chave', giver: 'avo-minhota', stops: ['futebolista', 'avo-minhota'], seconds: 180, points: 600,
    title: { pt: 'A chave da avó', en: 'Grandma\'s key', ru: 'Бабушкин ключ' },
    ask: { pt: 'O meu neto Rúben levou a chave de casa e está lá no fundo da Rua do Souto. A pé não chegas a tempo — apanha uma trotinete!', en: 'My grandson Rúben took the house key and he is at the far end of Rua do Souto. On foot you will never make it — grab a scooter!', ru: 'Мой внук Рубен унёс ключ от дома, он в самом конце Руа-ду-Соуту. Пешком не успеешь — бери самокат!' },
    goal: { pt: 'Busca a chave ao Rúben e volta à avó', en: 'Get the key from Rúben and bring it back to grandma', ru: 'Забери ключ у Рубена и вернись к бабушке' },
    done: { pt: 'Ai, que rapaz tão rápido! Toma, um beijinho.', en: 'Oh, what a quick lad! Here, a little kiss.', ru: 'Ох, какой быстрый! Держи, поцелуйчик.' } },
];

// parked e-scooters: [lat, lon] next to these people
export const SCOOTERS = ['pasteleira', 'estudante', 'taxista', 'avo-minhota'];
