export const DEAD_ZONE = 0.16;
const TRIGGER_START = 0.12;
const NAMES = ['cross', 'circle', 'square', 'triangle', 'l1', 'r1', 'l2', 'r2', 'create', 'options', 'l3', 'r3', 'up', 'down', 'left', 'right'];
const PLAYSTATION = /054c|dualsense|dualshock|playstation/i;

export const isPlayStation = (id) => PLAYSTATION.test(id || '');

export function stickOf(x = 0, y = 0) {
  const length = Math.hypot(x, y);
  if (!(length > DEAD_ZONE)) return { x: 0, y: 0 };
  const scale = Math.min(1, (length - DEAD_ZONE) / (1 - DEAD_ZONE)) / length;
  return { x: x * scale, y: y * scale };
}

export function pickPad(pads) {
  let best = null;
  for (const pad of pads || []) {
    if (!pad || pad.connected === false || pad.mapping !== 'standard') continue;
    if (!best || (pad.timestamp || 0) > (best.timestamp || 0)) best = pad;
  }
  return best;
}

const heldNames = (pad) => new Set(NAMES.filter((_, i) => pad.buttons[i]?.pressed));

const triggerOf = (button) => {
  const value = button?.value ?? 0;
  return value <= TRIGGER_START ? 0 : (value - TRIGGER_START) / (1 - TRIGGER_START);
};

const browserPads = () => {
  try {
    return navigator.getGamepads?.() ?? [];
  } catch {
    return [];
  }
};

export function createPadReader(getPads = browserPads) {
  let current = null;
  let before = new Set();
  let runLatched = false;

  function read() {
    const pad = pickPad(getPads());
    if (!pad) {
      const lost = current !== null;
      current = null;
      before = new Set();
      runLatched = false;
      return lost ? { lost } : null;
    }
    const joined = !current || current.index !== pad.index || current.id !== pad.id;
    const held = heldNames(pad);
    const pressed = joined ? [] : [...held].filter((name) => !before.has(name));
    current = pad;
    before = held;
    const move = stickOf(pad.axes[0], pad.axes[1]);
    if (pressed.includes('l3')) runLatched = !runLatched;
    if (!move.x && !move.y) runLatched = false;
    return {
      joined,
      playstation: isPlayStation(pad.id),
      move,
      look: stickOf(pad.axes[2], pad.axes[3]),
      run: runLatched ? 1 : triggerOf(pad.buttons[7]),
      zoom: (held.has('l1') ? 1 : 0) - (held.has('r1') ? 1 : 0),
      pressed,
    };
  }

  function rumble(strength, ms = 120) {
    const force = Math.min(1, Math.max(0, strength));
    if (!force) return;
    try {
      current?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: force, weakMagnitude: force * 0.6 })?.catch?.(() => {});
    } catch {
      return;
    }
  }

  return { read, rumble };
}
