// Fallback glyphs of the Mochila sheet (docs/specs/play-mobile-v3-phase-3.md, Icons).
export const GLYPHS = {   // 24 x 24, one path each; the svg element carries
  // fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"
  souvenir: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5l-5.4 3 1.2-6-4.5-4.2 6.1-.7z',  // a star
  find:     'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v8M8 12h8',                       // a token with a plus
  stamp:    'M8 14h8l1 4H7zM5 18h14v2H5zM10 14v-3a2 2 0 1 1 4 0v3',                       // a rubber stamp
  badge:    'M12 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM8.5 15 7 21l5-2.5 5 2.5-1.5-6',        // a medal
  book:     'M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h10',             // a book
  postcard: 'M3 6h18v12H3zM3 7l9 6 9-6',                                                  // a postcard
  'park-magnesio': 'M7 9h10l1.5 10.5h-13zM8 9V7.5a4 1.8 0 0 1 8 0V9M9.5 13.5h5M10 16.5h4',
  'park-skate': 'M3 9.5 5.5 12h13L21 9.5M7 12v2M17 12v2M7 14.2a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2M17 14.2a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2',
  'park-bola': 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8l3.8 2.8-1.5 4.4H9.7l-1.5-4.4zM12 8V3.2M15.8 10.8l4.6-1.6M14.3 15.2l2.8 4M9.7 15.2l-2.8 4M8.2 10.8 3.6 9.2',
  'park-caderno': 'M7 3.5h11v17H7zM5 7h4M5 12h4M5 17h4M11.5 8h4M11.5 12h4',
  'park-folha': 'M5 19C4 10 10 4 20 4c0 10-6 16-15 15M5 19 14 10M9 15V11M9 15h4',
  'park-medalha': 'M8 3l4 7 4-7M12 10a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11M12 13l.9 1.8 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z',
};
export function glyphFor(id) {
  if (id.startsWith('park-') && id in GLYPHS) return id;
  if (id.startsWith('find')) return 'find';          // find, find-alho-porro, ...
  if (id.startsWith('badge-')) return 'badge';
  if (id.startsWith('book-')) return 'book';
  return { stamp: 'stamp', postcard: 'postcard' }[id] ?? 'souvenir';   // souvenir ids, martelinho, cat, dog, any unknown id
}
export const BAG_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 4V3.2a2 2 0 0 1 4 0V4M3.5 14V7.5A3.5 3.5 0 0 1 7 4h2a3.5 3.5 0 0 1 3.5 3.5V14zM5.5 14v-3.5h5V14M6.5 7.3h3" /></svg>';
