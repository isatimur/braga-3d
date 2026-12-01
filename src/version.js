// The data version: a content hash of data/ and cities/ made at build time
// (vite.config.js dataVersion). Every data URL carries it as ?v=<hash>, so the
// browser cache and the service worker keep a file until its content changes,
// and a repeat visit loads from disk. Empty in the dev server, where Vite
// serves the files with no-cache headers.
export const DATA_V = typeof __DATA_V__ === 'string' ? __DATA_V__ : '';

// url: an already built URL or path of a file under data/ or cities/
export function versioned(url) {
  if (!DATA_V || !/(^|\/)(data|cities)\//.test(url) || /[?&]v=/.test(url)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}v=${DATA_V}`;
}
