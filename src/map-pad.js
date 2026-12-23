import { createPadReader, isPadBusy, padMarks } from './gamepad.js';
import { pressInPanel } from './pad-panel.js';

const TURN_RAD_S = 1.7;
const TILT_RAD_S = 1.1;
const GREET_AFTER_S = 1;
const IN_PANEL = new Set(['up', 'down', 'left', 'right', 'cross']);
const SIDE_PANELS = ['#atmo', '.share-pop', '#quest', '#detail', '#callout', '#route-panel'];

const pressEscape = () => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));

const STORY_KEYS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', cross: ' ' };
const tapKey = (key) => {
  for (const type of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true }));
};

function sidePanel() {
  const list = document.activeElement?.closest('.side');
  if (list) return { el: list, close: () => document.activeElement.blur() };
  const el = SIDE_PANELS.map((selector) => document.querySelector(selector)).find((panel) => panel && !panel.hidden && panel.getClientRects().length);
  return el ? { el, close: pressEscape } : null;
}

export function createMapPad({ hud, rig, fly, canFly, isMap, greet, actions, reader = createPadReader(), side = sidePanel, escape = pressEscape, tap = tapKey }) {
  let flying = false, greetIn = 0;

  function rest() {
    if (flying) fly({ x: 0, y: 0, z: 0 });
    flying = false;
  }

  function press(name) {
    if (hud.padPress(name)) return;
    const panel = side();
    if (name === 'circle') return void (panel ? panel.close() : escape());
    if (panel && IN_PANEL.has(name)) return void pressInPanel(panel, name);
    if (isMap()) actions[name]?.();
    else if (!canFly() && STORY_KEYS[name]) tap(STORY_KEYS[name]);
  }

  function move({ move: stick, look, rise }, dt) {
    if (!canFly()) return rest();
    if (stick.x || stick.y || rise) {
      flying = true;
      fly({ x: stick.x, y: rise, z: -stick.y });
    } else rest();
    if (look.x || look.y) rig.turn(look.x * TURN_RAD_S * dt, look.y * TILT_RAD_S * dt);
  }

  return {
    update(dt) {
      const now = reader.read();
      if (!now || now.lost) {
        if (now) hud.setPad(null);
        return rest();
      }
      if (isPadBusy(now)) hud.setPad(padMarks(now.playstation));
      if (now.joined) greetIn = GREET_AFTER_S;
      if (greetIn > 0 && isMap()) {
        greetIn -= dt;
        if (greetIn <= 0) greet();
      }
      for (const name of now.pressed) press(name);
      const panel = side(), small = panel?.el.id === 'callout';
      if (hud.marks && hud.padFrame(now, dt, { beside: small ? null : panel, help: !!panel })) return rest();
      move(now, dt);
    },
  };
}
