export function createSkateBot(toPlan) {
  const LINE = [
    { to: [50, 4], jumpAt: 57.6 },
    { to: [40, 4.5], jumpAt: 47.6 },
    { to: [33.5, 7], jumpAt: 38, press: { x: 0, z: 1 } },
    { to: [27.5, 13.6], jumpAt: 30.5, press: { x: 0, z: -1 } },
    { to: [18, 14] },
  ];
  let leg = 0, jumped = false, tricked = false;
  return {
    get leg() { return leg; },
    next(body) {
      const [s, t] = toPlan(body.x, body.z);
      if (body.vert) leg = LINE.length;
      const plan = LINE[leg];
      if (!plan) return { x: 0, z: 0, press: false };
      if (s <= plan.to[0] + 0.6 && body.mode === 'roll') {
        leg++;
        jumped = tricked = false;
        return this.next(body);
      }
      const ds = plan.to[0] - s, dt = plan.to[1] - t;
      const want = Math.atan2(0.223 * ds + 0.975 * dt, -(0.975 * ds - 0.223 * dt));
      const off = Math.atan2(Math.sin(want - body.heading), Math.cos(want - body.heading));
      if (body.mode === 'air') {
        const press = !!plan.press && !tricked && body.air > 0.06;
        if (press) tricked = true;
        return { x: 0, z: press ? plan.press.z : 0, press };
      }
      const press = body.mode === 'roll' && !jumped && !!plan.jumpAt && s <= plan.jumpAt;
      if (press) jumped = true;
      return { x: body.mode === 'roll' ? Math.max(-1, Math.min(1, off * 3)) : 0, z: 1, press };
    },
  };
}
