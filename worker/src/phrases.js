// Preset phrases and reactions (docs/specs/social-v1.md 7c). A phrase travels
// as its id; each client reads it in its own language (src/locales/ui.js,
// under the ru `chip` key). `said` is what a ru bubble shows; `en` is the
// line a report carries (6d: phrases are logged as their English text).

export const PHRASES = {
  hello: { chip: 'Привет!', said: 'Привет!', en: 'Hello!' },
  morning: { chip: 'Доброе утро!', said: 'Доброе утро!', en: 'Good morning!' },
  afternoon: { chip: 'Добрый день!', said: 'Добрый день!', en: 'Good afternoon!' },
  evening: { chip: 'Добрый вечер!', said: 'Добрый вечер!', en: 'Good evening!' },
  'thanks-m': { chip: 'Спасибо! (м.)', said: 'Спасибо!', en: 'Thank you!' },
  'thanks-f': { chip: 'Спасибо! (ж.)', said: 'Спасибо!', en: 'Thank you!' },
  together: { chip: 'Пойдём вместе?', said: 'Пойдём вместе?', en: 'Shall we walk together?' },
  follow: { chip: 'Иди за мной!', said: 'Иди за мной!', en: 'Follow me!' },
  wait: { chip: 'Подожди меня!', said: 'Подожди меня!', en: 'Wait for me!' },
  look: { chip: 'Посмотри!', said: 'Посмотри!', en: 'Look at this!' },
  beautiful: { chip: 'Как красиво!', said: 'Как красиво!', en: 'How beautiful!' },
  sorry: { chip: 'Извини!', said: 'Извини!', en: 'Sorry!' },
  yes: { chip: 'Да', said: 'Да', en: 'Yes' },
  no: { chip: 'Нет', said: 'Нет', en: 'No' },
  bye: { chip: 'До встречи!', said: 'До встречи!', en: 'See you later!' },
};

export const REACTIONS = { wave: '👋', ok: '👍', heart: '❤️', laugh: '😄' };
