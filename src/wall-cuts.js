const STEP = 0.125;

function distanceToLine(p, points) {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t));
  }
  return best;
}

const boxOf = (points, margin) => ({
  x0: Math.min(...points.map((p) => p.x)) - margin,
  x1: Math.max(...points.map((p) => p.x)) + margin,
  z0: Math.min(...points.map((p) => p.z)) - margin,
  z1: Math.max(...points.map((p) => p.z)) + margin,
});
const overlap = (a, b) => a.x0 <= b.x1 && b.x0 <= a.x1 && a.z0 <= b.z1 && b.z0 <= a.z1;

export function stripsOfFits(fits, unitsPerMetre) {
  return fits.flatMap((fit) => (fit.rule?.ownGround ?? []).map(({ points, widthM }) => {
    const line = points.map(([x, z]) => {
      const [wx, wz] = fit.frame.toWorldM(x, z);
      return { x: wx * unitsPerMetre, z: wz * unitsPerMetre };
    });
    const half = (widthM / 2) * unitsPerMetre;
    return { line, half, box: boxOf(line, half) };
  }));
}

const placed = (fit, polygons, unitsPerMetre) => polygons.map((polygon) => polygon.map((at) => {
  const [x, z] = fit.frame.toWorldM(...at);
  return { x: x * unitsPerMetre, z: z * unitsPerMetre };
}));

export function pavedGardens(fits, outlines, unitsPerMetre) {
  return fits.flatMap((fit, i) => (!fit.rule?.paved || !outlines[i] ? [] : [{ outline: outlines[i], squares: placed(fit, fit.rule.paved, unitsPerMetre) }]));
}

export const terracesOfFits = (fits, unitsPerMetre) => fits.map((fit) => placed(fit, fit?.rule?.terraces ?? [], unitsPerMetre));

export function solidsOfFit(fit, unitsPerMetre) {
  return stripsOfFits([{ rule: { ownGround: fit.rule?.solidSides }, frame: fit.frame }], unitsPerMetre).flatMap(({ line, half }) => line.slice(1).map((b, i) => {
    const a = line[i];
    const long = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = ((b.z - a.z) / long) * half;
    const nz = (-(b.x - a.x) / long) * half;
    return [{ x: a.x + nx, z: a.z + nz }, { x: b.x + nx, z: b.z + nz }, { x: b.x - nx, z: b.z - nz }, { x: a.x - nx, z: a.z - nz }];
  }));
}

export function outsideStrips(points, strips) {
  const near = strips.filter((strip) => overlap(strip.box, boxOf(points, 0)));
  if (!near.length) return [points];
  const free = (p) => near.every((strip) => distanceToLine(p, strip.line) > strip.half);
  const runs = [];
  let run = [];
  const close = () => {
    if (run.length > 1) runs.push(run);
    run = [];
  };
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / STEP));
    for (let k = 0; k <= steps; k++) {
      const p = { x: a.x + ((b.x - a.x) * k) / steps, z: a.z + ((b.z - a.z) * k) / steps };
      if (!free(p)) {
        close();
        continue;
      }
      const corner = k === 0 || k === steps;
      if (run.length > 1 && !run[run.length - 1].corner) run.pop();
      if (!run.length || corner || k > 0) run.push({ ...p, corner });
    }
  }
  close();
  return runs.map((r) => r.filter((p, i) => i === 0 || Math.hypot(p.x - r[i - 1].x, p.z - r[i - 1].z) > 1e-6).map(({ x, z }) => ({ x, z }))).filter((r) => r.length > 1);
}
