// Fallback glyphs of the Mochila sheet (docs/specs/play-mobile-v3-phase-3.md, Icons).
export const GLYPHS = {   // 24 x 24, one path each; the svg element carries
  // fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"
  souvenir: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5l-5.4 3 1.2-6-4.5-4.2 6.1-.7z',  // a star
  find:     'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v8M8 12h8',                       // a token with a plus
  stamp:    'M8 14h8l1 4H7zM5 18h14v2H5zM10 14v-3a2 2 0 1 1 4 0v3',                       // a rubber stamp
  badge:    'M12 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM8.5 15 7 21l5-2.5 5 2.5-1.5-6',        // a medal
  book:     'M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h10',             // a book
  postcard: 'M3 6h18v12H3zM3 7l9 6 9-6',                                                  // a postcard
};
export function glyphFor(id) {
  if (id.startsWith('find')) return 'find';          // find, find-alho-porro, ...
  if (id.startsWith('badge-')) return 'badge';
  if (id.startsWith('book-')) return 'book';
  return { stamp: 'stamp', postcard: 'postcard' }[id] ?? 'souvenir';   // souvenir ids, martelinho, cat, dog, any unknown id
}
export const BAG_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6h8l.7 8H3.3zM6 6V4.8a2 2 0 0 1 4 0V6" /></svg>';
