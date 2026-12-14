// White-label brand: the "brand" block of cities/<id>.json (docs/branding.md).
//
// Pure helpers first (no DOM, no imports, so scripts/check-brand.mjs and the
// unit test load this file under node), then applyBrand(), which sets the CSS
// custom properties, the tile mark, the theme colour and the credit links.
// The CSS keeps the Braga values as defaults, so a city without a brand block
// looks as before.

const HEX_RE = /^#[0-9a-f]{6}$/i;
const LANGS = ['pt', 'en', 'ru'];
export const REQUIRED_COLORS = ['primary', 'primary_press', 'on_primary', 'accent'];
export const OPTIONAL_COLORS = ['deep', 'highlight', 'paper', 'mist'];
export const MIN_CONTRAST = 4.5;

export function parseHex(hex) {
  if (!HEX_RE.test(hex || '')) return null;
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

// WCAG 2.x relative luminance and contrast ratio.
export function luminance(hex) {
  const rgb = parseHex(hex);
  if (!rgb) return NaN;
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Returns a list of error strings; an empty list means the block is valid.
export function validateBrand(brand) {
  const errors = [];
  if (!brand || typeof brand !== 'object') return ['brand: missing'];

  for (const l of LANGS) {
    if (typeof brand.name?.[l] !== 'string' || !brand.name[l].trim()) errors.push(`brand.name.${l}: required text`);
  }

  const c = brand.colors;
  if (!c || typeof c !== 'object') {
    errors.push('brand.colors: required');
  } else {
    for (const k of REQUIRED_COLORS) if (!(k in c)) errors.push(`brand.colors.${k}: required`);
    for (const [k, v] of Object.entries(c)) {
      if (![...REQUIRED_COLORS, ...OPTIONAL_COLORS].includes(k)) errors.push(`brand.colors.${k}: unknown key`);
      else if (!HEX_RE.test(v)) errors.push(`brand.colors.${k}: "${v}" is not a #rrggbb colour`);
    }
    for (const bg of ['primary', 'primary_press']) {
      if (HEX_RE.test(c[bg]) && HEX_RE.test(c.on_primary)) {
        const ratio = contrastRatio(c[bg], c.on_primary);
        if (ratio < MIN_CONTRAST) errors.push(`brand.colors: on_primary on ${bg} has contrast ${ratio.toFixed(2)}:1, need ${MIN_CONTRAST}:1`);
      }
    }
    // White text sits on accent and deep (.hint, .compass, .thumb-tag, .back-globe:hover).
    for (const bg of ['deep', 'accent']) {
      if (HEX_RE.test(c[bg])) {
        const ratio = contrastRatio(c[bg], '#ffffff');
        if (ratio < MIN_CONTRAST) errors.push(`brand.colors: white text on ${bg} has contrast ${ratio.toFixed(2)}:1, need ${MIN_CONTRAST}:1`);
      }
    }
  }

  const logo = brand.logo;
  if (!logo || typeof logo !== 'object') errors.push('brand.logo: required');
  else if (logo.type === 'builtin') {
    if (typeof logo.mark !== 'string' || !logo.mark.trim() || [...logo.mark].length > 2) errors.push('brand.logo.mark: one or two characters');
  } else if (logo.type === 'image') {
    const s = logo.src;
    const okStart = typeof s === 'string' && (/^\/(?!\/)/.test(s) || /^https:\/\//.test(s));
    if (!okStart || /["'()\\<>\s]/.test(s)) errors.push('brand.logo.src: a path starting with / (not //) or an https URL, with no quotes, brackets, spaces or backslashes');
  } else errors.push('brand.logo.type: "builtin" or "image"');

  if (brand.domain !== undefined && !/^https:\/\/[a-z0-9.-]+$/i.test(brand.domain)) errors.push('brand.domain: https://host with no trailing slash');

  if (brand.links !== undefined) {
    if (!Array.isArray(brand.links)) errors.push('brand.links: must be a list');
    else brand.links.forEach((l, i) => {
      if (!/^https:\/\//.test(l?.href || '')) errors.push(`brand.links[${i}].href: https URL required`);
      for (const lang of LANGS) if (typeof l?.label?.[lang] !== 'string' || !l.label[lang].trim()) errors.push(`brand.links[${i}].label.${lang}: required text`);
    });
  }
  return errors;
}

// The CSS custom properties a brand block sets (only the keys it gives).
export function brandVars(brand) {
  const c = brand?.colors || {};
  const v = {};
  if (c.primary) {
    v['--brand-primary'] = c.primary;
    v['--brand-primary-rgb'] = (parseHex(c.primary) || []).join(', ');
  }
  if (c.primary_press) v['--brand-primary-press'] = c.primary_press;
  if (c.on_primary) v['--brand-on-primary'] = c.on_primary;
  if (c.accent) v['--brand-accent'] = c.accent;
  if (c.deep) v['--brand-deep-rgb'] = (parseHex(c.deep) || []).join(', ');
  if (c.highlight) {
    v['--brand-highlight'] = c.highlight;
    v['--brand-highlight-rgb'] = (parseHex(c.highlight) || []).join(', ');
  }
  if (c.paper) v['--brand-paper'] = c.paper;
  if (c.mist) v['--brand-mist'] = c.mist;
  if (brand?.logo?.type === 'image') v['--brand-logo'] = `url("${brand.logo.src}")`;
  return v;
}

// The display name in a language: the brand name, else the given fallback.
export function brandName(brand, lang, fallback = '') {
  return brand?.name?.[lang] || brand?.name?.en || fallback;
}

// Dev only: ?brand=demo swaps in a teal test palette (src/brand-demo.js is
// imported only when import.meta.env.DEV, so production builds drop it).
export async function resolveBrand(cityBrand) {
  if (import.meta.env.DEV && new URLSearchParams(globalThis.location?.search).get('brand') === 'demo') {
    return (await import('./brand-demo.js')).DEMO_BRAND;
  }
  return cityBrand;
}

export function applyBrand(brand, lang) {
  if (!brand || typeof document === 'undefined') return;
  const root = document.documentElement;
  for (const [k, val] of Object.entries(brandVars(brand))) root.style.setProperty(k, val);
  if (brand.colors?.primary) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', brand.colors.primary);
  const mark = document.querySelector('.brand-tile > span');
  if (mark) mark.textContent = brand.logo?.type === 'image' ? '' : brand.logo?.mark || mark.textContent;
  if (brand.links?.length) {
    const credits = document.getElementById('attribution');
    if (credits) {
      for (const l of brand.links) {
        if (!/^https:\/\//.test(l?.href || '')) continue;
        credits.append(' · ');
        const a = document.createElement('a');
        a.href = l.href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = l.label[lang] || l.label.en;
        credits.append(a);
      }
    }
  }
}
