// The stand-point search of the Phase 4 gates (docs/specs/play-mobile-v3-phase-4.md, Gates 3).
// Pure, node only, imports nothing. check-hud.mjs and play3-walk.test.mjs both import it.
// places: [{ id, x, z, r }] in metres. Bearing 0 is north: x = X.x + d sin b, z = X.z - d cos b.
export const BEARINGS = [0, 30, -30, 60, -60, 90, -90, 120, -120, 150, -150, 180];

// mode 'in': the probe must grant X (0 < d <= r - 2); tries d, r - 2, r / 2, never passes r - 2.
// mode 'out': the probe must not grant X (d > r + 2); tries d, d + 5, d + 10.
// A candidate lies on the right side of X's circle and clear (by 2 m) of every other place's radius.
export function standCandidates(places, id, d, mode) {
  const X = places.find((p) => p.id === id);
  if (!X) throw new RangeError(`standCandidates: no place ${id}`);
  if (mode === 'in') {
    if (!(d > 0 && d <= X.r - 2)) throw new RangeError(`standCandidates: 'in' needs 0 < d <= ${X.r - 2}, got ${d}`);
  } else if (mode === 'out') {
    if (!(d > X.r + 2)) throw new RangeError(`standCandidates: 'out' needs d > ${X.r + 2}, got ${d}`);
  } else throw new RangeError(`standCandidates: mode ${mode}`);
  const ds = mode === 'in' ? [d, X.r - 2, X.r / 2] : [d, d + 5, d + 10];
  const dists = ds.filter((v, i) => ds.indexOf(v) === i);
  const out = [];
  for (const dist of dists) {
    for (const bearing of BEARINGS) {
      const b = (bearing * Math.PI) / 180;
      const x = X.x + dist * Math.sin(b), z = X.z - dist * Math.cos(b);
      const dx = Math.hypot(x - X.x, z - X.z);
      if (mode === 'in' ? dx > X.r - 2 : dx <= X.r + 2) continue;
      if (places.some((Y) => Y.id !== id && Math.hypot(x - Y.x, z - Y.z) <= Y.r + 2)) continue;
      out.push({ x, z, d: dist, bearing });
    }
  }
  return out;
}
