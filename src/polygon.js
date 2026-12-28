export function pip(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

export const nearEdge = (poly, x, z, reach) => reach > 0 && poly.some((a, i) => {
  const b = poly[(i + 1) % poly.length];
  const [ex, ez] = [b.x - a.x, b.z - a.z];
  const along = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1)));
  return Math.hypot(a.x + ex * along - x, a.z + ez * along - z) < reach;
});

export const withinReach = (poly, x, z, reach) => pip(poly, x, z) || nearEdge(poly, x, z, reach);
