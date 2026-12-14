// The one-tap choices at the top of the offline panel (src/offline-ui.js).
// Pure: no DOM, so scripts/offline-presets.test.mjs runs it in node.
//
// Standard is what the panel ticked before (city, ring, small photos).
// Ultra adds the full-size photos. Every other file of the build is already in
// core or ring, so Ultra is "all four packs" and needs no pack of its own
// (docs/specs/mobile-app-v1.md, "Offline pack").
export const PRESETS = [
  { id: 'standard', packs: ['core', 'ring', 'photos'] },
  { id: 'ultra', packs: ['core', 'ring', 'photos', 'photosFull'] },
];

// Above this many bytes the panel asks the user to prefer Wi-Fi.
export const WIFI_BYTES = 50e6;

export const presetPacks = (id) => PRESETS.find((p) => p.id === id)?.packs || [];

// Total size of a preset, from info().packs ({ core: { bytes, missingBytes }, ... }).
// missing: only what is not on the device yet. A pack the manifest lacks counts 0.
export function presetBytes(packs, id, { missing = false } = {}) {
  return presetPacks(id).reduce((sum, n) => sum + ((missing ? packs?.[n]?.missingBytes : packs?.[n]?.bytes) || 0), 0);
}

// The preset whose packs are exactly the ticked ones, or null (a custom mix).
export function presetOf(selected) {
  const have = new Set(selected);
  return PRESETS.find((p) => p.packs.length === have.size && p.packs.every((n) => have.has(n)))?.id || null;
}

export const needsWifi = (bytes) => bytes > WIFI_BYTES;
