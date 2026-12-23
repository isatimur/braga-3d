import { isNativeShell } from '../api-origin.js';

export const CAFE_ID = 'maria-luisa';

export const cafeHref = (language, native = isNativeShell(), fromWalk = false) => `/maria-luisa/${native ? 'index.html' : ''}?lang=${encodeURIComponent(language)}${fromWalk ? '&from=walk' : ''}`;

const fromWalk = (search) => new URLSearchParams(search).get('from') === 'walk';

export const streetHash = (search) => (fromWalk(search) ? `walk=${CAFE_ID}` : `place=${CAFE_ID}`);

export function doorAddress({ pathname, search }, hash) {
  const query = new URLSearchParams(search);
  query.delete('meet');
  return `${pathname}${query.size ? `?${query}` : ''}#${hash.replace(/^walk(?=&|$)/, `walk=${CAFE_ID}`)}`;
}

export const cameThroughTheDoor = ({ search, origin }, referrer, entries) => fromWalk(search) && entries > 1 && referrer.startsWith(`${origin}/`);
