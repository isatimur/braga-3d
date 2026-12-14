// A route may carry its own text for a language in r.translations[lang] (the
// route editor writes it). That text wins over the locale file's entry, field
// by field; an empty field falls back to the locale file, then to *_ru (that
// last step is localizeRoute in i18n.js). The result has the shape of a
// routes[id] entry in src/locales/<lang>.js. No DOM and no vite: node tests
// import it.
export function mergeRouteTr(r, lang, tr = {}) {
  const own = r?.translations?.[lang];
  if (!own || typeof own !== 'object') return tr;
  const s = (v) => (typeof v === 'string' && v ? v : undefined);
  const list = (key, source, fields) => (source || []).map((_, i) => {
    const base = tr?.[key]?.[i] || {};
    const mine = own[key]?.[i] || {};
    return fields.reduce((o, f) => ({ ...o, [f]: s(mine[f]) ?? base[f] }), { ...base });
  });
  return {
    ...tr,
    name: s(own.name) ?? tr?.name,
    subtitle: s(own.subtitle) ?? tr?.subtitle,
    duration: s(own.duration) ?? tr?.duration,
    description: s(own.description) ?? tr?.description,
    stops: list('stops', r.stops, ['time', 'note']),
    legs: list('legs', r.legs, ['note']),
  };
}
