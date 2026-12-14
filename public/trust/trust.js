// Shows one language of a trust page. Without this script every language
// shows, one under the other, so the page works with JavaScript off.
// Language: ?lang=pt|en|ru, else the app's saved choice, else the browser, else pt.
import { pickLang, supportTarget, STORAGE_KEY } from './lang.js';

let saved = null;
try { saved = localStorage.getItem(STORAGE_KEY); } catch (e) { /* storage may be blocked */ }
const lang = pickLang(new URLSearchParams(location.search).get('lang'), saved, navigator.languages);

document.querySelectorAll('[data-l]').forEach((el) => { el.hidden = el.getAttribute('data-l') !== lang; });
document.documentElement.lang = lang === 'pt' ? 'pt-PT' : lang;
document.querySelectorAll('[data-lang-link]').forEach((a) => {
  a.setAttribute('aria-current', String(a.getAttribute('data-lang-link') === lang));
});
// keep the chosen language on the links between trust pages
document.querySelectorAll('a[data-keep-lang]').forEach((a) => {
  a.href = a.getAttribute('href').split('?')[0] + '?lang=' + lang;
});
// #support, #apoio and #podderzhka all lead to the support heading of the chosen language
const target = supportTarget(location.hash, lang);
if (target) document.getElementById(target)?.scrollIntoView();
