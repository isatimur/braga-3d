import { hexLinear } from './facades.js';

const UNKNOWN = 255;

export function seenRoofs({ roofs, roofPalette } = {}) {
  if (!roofs || !roofPalette) return () => null;
  const bytes = atob(roofs);
  const colours = roofPalette.map(hexLinear);
  return (i) => {
    const index = bytes.charCodeAt(i);
    return index === UNKNOWN ? null : colours[index] ?? null;
  };
}
