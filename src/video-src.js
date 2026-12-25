import { IN_APP } from './app-build.js';
import { apiOrigin } from './api-origin.js';

export function playerUrl(id, { inApp = IN_APP, site = apiOrigin() } = {}) {
  const video = encodeURIComponent(id);
  return inApp && site ? `${site}/video?id=${video}` : `https://www.youtube-nocookie.com/embed/${video}?autoplay=1&rel=0`;
}
