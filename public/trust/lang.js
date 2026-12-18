// Pure helpers for the trust pages (About, Privacy, Accessibility).
// No window access, so node can import and test them (scripts/trust-pages.test.mjs).
export const SUPPORTED = ['pt', 'en', 'ru'];

// The app saves the language under this key. It must match src/i18n.js;
// scripts/trust-pages.test.mjs reads that file and fails when the two differ.
export const STORAGE_KEY = 'braga-language';

// The Support URL in the App Store listing is /privacy#support, in every language.
// Each language keeps its own heading id; any of these hashes leads to the right one.
export const SUPPORT_IDS = { pt: 'apoio', en: 'support', ru: 'podderzhka' };

// -> 'pt' | 'en' | 'ru'. A valid ?lang= wins, then the saved choice,
// then the first supported browser language ("pt-BR" counts as "pt"), else 'pt'.
export const pickLang = (query, saved, browserList = []) => {
  if (SUPPORTED.includes(query)) return query;
  if (SUPPORTED.includes(saved)) return saved;
  const browser = (browserList || []).map((l) => String(l).toLowerCase().split('-')[0]);
  return browser.find((l) => SUPPORTED.includes(l)) || 'pt';
};

// -> the id of the chosen language's support heading when the hash names
// support in any language, else null.
export const supportTarget = (hash, lang) => {
  const id = String(hash || '').replace(/^#/, '');
  return Object.values(SUPPORT_IDS).includes(id) ? SUPPORT_IDS[lang] || null : null;
};
