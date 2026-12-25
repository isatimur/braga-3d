export function leastFamiliar(models, seed, shown, x, z) {
  let best = -1;
  let bestAway = -1;
  for (let t = 0; t < models.length; t++) {
    const m = models[(seed + t) % models.length];
    let away = Infinity;
    for (const o of shown) if (o.m === m) away = Math.min(away, Math.hypot(o.x - x, o.z - z));
    if (away > bestAway) {
      best = m;
      bestAway = away;
    }
  }
  return best;
}
