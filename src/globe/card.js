export const NAME_MAX = 24;

export const WISHES = [
  { pt: 'Feliz Natal', en: 'Merry Christmas', ru: 'С Рождеством' },
  { pt: 'Boas Festas', en: 'Happy holidays', ru: 'С праздниками' },
  { pt: 'Feliz Ano Novo', en: 'Happy New Year', ru: 'С Новым годом' },
  { pt: 'Tenho saudades tuas', en: 'I miss you', ru: 'Скучаю по тебе' },
  { pt: 'Um abraço de Braga', en: 'A hug from Braga', ru: 'Обнимаю из Браги' },
];

export const LANGUAGES = ['pt', 'en', 'ru'];

export const pickLanguage = (search, wanted = []) => {
  const asked = new URLSearchParams(search).get('lang');
  if (LANGUAGES.includes(asked)) return asked;
  return wanted.map((tag) => tag.slice(0, 2).toLowerCase()).find((tag) => LANGUAGES.includes(tag)) ?? 'en';
};

export const cleanName = (raw) => [...String(raw ?? '').normalize('NFC').replace(/[^\p{L}\p{M}\p{N}\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\ufe0f\u200d '’&+-]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('').trim();

export function readCard(hash) {
  const said = new URLSearchParams(hash.replace(/^#/, ''));
  const wish = Number(said.get('w') ?? 0);
  const card = { to: cleanName(said.get('to')), from: cleanName(said.get('from')), wish: WISHES[wish] ? wish : 0 };
  return card.to || card.from ? card : null;
}

export function cardLink(card, language, site) {
  const said = new URLSearchParams();
  const to = cleanName(card.to);
  const from = cleanName(card.from);
  if (to) said.set('to', to);
  if (from) said.set('from', from);
  if (card.wish) said.set('w', String(card.wish));
  const url = new URL('/globe', site);
  url.searchParams.set('lang', language);
  url.hash = said.toString();
  return url.href;
}

const LINES = {
  pt: { to: (n) => `para ${n}`, from: (n) => `de ${n}` },
  en: { to: (n) => `for ${n}`, from: (n) => `from ${n}` },
  ru: { to: (n) => `кому: ${n}`, from: (n) => `от: ${n}` },
};

export function plateLines(card, language) {
  const names = card && [card.to && LINES[language].to(card.to), card.from && LINES[language].from(card.from)].filter(Boolean).join(' · ');
  return [WISHES[card?.wish ?? 0][language], names || 'Braga, Portugal'];
}
