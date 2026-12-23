export const PAD_BUTTONS = { cross: 0, circle: 1, square: 2, triangle: 3, l1: 4, r1: 5, l2: 6, r2: 7, options: 9, l3: 10, up: 12, down: 13, left: 14, right: 15 };

export function installPad(plugged) {
  const pad = {
    id: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
    index: 0, connected: true, mapping: 'standard', timestamp: 1, axes: [0.05, -0.04, 0.03, 0.02],
    buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })),
    vibrationActuator: { playEffect: (kind) => { window.__rumbles.push(kind); return Promise.resolve('complete'); } },
  };
  window.__rumbles = [];
  window.__pad = pad;
  window.__padIn = plugged;
  navigator.getGamepads = () => [window.__padIn ? pad : null, null, null, null];
}

export function padHands(page) {
  const sticks = (axes) => page.evaluate((a) => { window.__pad.axes = a; }, axes);
  const button = (name, down) => page.evaluate(([i, on]) => { window.__pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; }, [PAD_BUTTONS[name], down]);
  const frames = (count) => page.evaluate((n) => new Promise((done) => {
    const tick = () => (n-- > 0 ? requestAnimationFrame(tick) : done());
    tick();
  }), count);
  const press = async (name) => {
    await button(name, true);
    await frames(4);
    await button(name, false);
    await frames(4);
  };
  return { sticks, button, frames, press };
}
