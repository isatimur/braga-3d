// Small photo variant: assets/img/<id>.jpg has assets/img/<id>.sm.webp next to it.
// scripts/make-photo-variants.mjs writes the files; src/net-adapt.js picks one.
// Shared by the browser and the build script, so it imports nothing.
export const SMALL_MAX_WIDTH = 480;
export const SMALL_MAX_BYTES = 60 * 1024;

// '.../a.jpg?v=1' -> '.../a.sm.webp?v=1'. Returns null for a URL with no
// raster extension, and for a URL that already is a variant.
export function smallVariantUrl(url) {
  const m = /^([^?#]*?)\.(jpe?g|png)([?#].*)?$/i.exec(String(url || ''));
  return m ? `${m[1]}.sm.webp${m[3] || ''}` : null;
}

// What an <img> loads for a photo on a network profile ({ photos: 'auto' | 'tap' }).
// 'tap': the small file at once, the original on a tap (full is the original).
// Otherwise the original, as before. No variant name: the old tap-to-load rule.
export function photoPlan(url, profile) {
  if (profile?.photos !== 'tap') return { mode: 'full', src: url, full: url };
  const sm = smallVariantUrl(url);
  return sm ? { mode: 'small', src: sm, full: url } : { mode: 'tap', src: null, full: url };
}
