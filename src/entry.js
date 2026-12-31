import './style.css';
import { CITY_ID } from './city.js';
import { opensHome, PHONE } from './home/home-core.js';

const phone = window.matchMedia(PHONE).matches;
const embedded = window.self !== window.top;
const wantsHome = (hash = location.hash) => opensHome({ pathname: location.pathname, search: location.search, hash, phone, embedded, city: CITY_ID });
const loadCity = () => import('./main.js');
function stayInCity() {
  const url = new URL(location.href);
  url.searchParams.set('view', 'city');
  history.replaceState(history.state, '', url);
}
function dropHome() {
  document.getElementById('home')?.remove();
  document.getElementById('app').inert = false;
  document.body.classList.remove('has-home');
}

window.addEventListener('popstate', () => {
  const home = document.getElementById('home');
  const atHome = !!home && !home.dataset.leaving;
  if (wantsHome() && !atHome) location.replace(location.href);
  else if (!wantsHome() && atHome) location.reload();
});

if (wantsHome()) {
  import('./home/home.js').then(({ openHome }) => openHome({ loadCity })).catch((e) => {
    console.warn('[braga] home off', e);
    dropHome();
    stayInCity();
    return loadCity();
  });
} else {
  if (wantsHome('')) stayInCity();
  loadCity();
}
