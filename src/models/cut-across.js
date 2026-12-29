function crossing([ax, az], [bx, bz], [cx, cz], [dx, dz]) {
  const [rx, rz, sx, sz] = [bx - ax, bz - az, dx - cx, dz - cz];
  const cross = rx * sz - rz * sx;
  if (Math.abs(cross) < 1e-9) return null;
  const t = ((cx - ax) * sz - (cz - az) * sx) / cross;
  const u = ((cx - ax) * rz - (cz - az) * rx) / cross;
  return t >= 0 && t < 1 && u >= 0 && u < 1 ? { t, u, at: [ax + rx * t, az + rz * t] } : null;
}

export function cutAcross(ring, line) {
  const hits = line.slice(1).flatMap((to, step) => ring.flatMap((from, edge) => {
    const hit = crossing(line[step], to, from, ring[(edge + 1) % ring.length]);
    return hit ? [{ at: hit.at, along: step + hit.t, around: edge + hit.u }] : [];
  })).sort((a, b) => a.along - b.along);
  if (hits.length !== 2) throw new Error(`a cut must cross the outline twice, not ${hits.length} times`);
  const [enter, leave] = hits;
  const inner = line.filter((_, i) => i > enter.along && i < leave.along);
  const path = [enter.at, ...inner, leave.at];
  const walk = (from, to) => {
    const end = to > from ? to : to + ring.length;
    const points = [];
    for (let i = Math.floor(from) + 1; i <= end; i++) points.push(ring[i % ring.length]);
    return points;
  };
  return [
    [...path, ...walk(leave.around, enter.around)],
    [...path.slice().reverse(), ...walk(enter.around, leave.around)],
  ];
}
