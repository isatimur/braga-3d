const CONTROLS = 'button, a[href], input, select, summary';
const DIRECTIONS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const SIDEWAYS_COST = 2.5;
const STICK_ON = 0.55;
const FIRST_REPEAT_S = 0.38;
const NEXT_REPEAT_S = 0.13;
const SCROLL_PX_S = 900;

const centre = (box) => [box.left + box.width / 2, box.top + box.height / 2];
const overlaps = (a, b, start, size) => a[start] < b[start] + b[size] - 1 && b[start] < a[start] + a[size] - 1;

export function nextBox(boxes, at, direction) {
  const [dx, dy] = DIRECTIONS[direction];
  const from = boxes[at];
  const [fx, fy] = centre(from);
  let best = -1, bestCost = Infinity;
  boxes.forEach((box, i) => {
    if (i === at) return;
    const [x, y] = centre(box);
    const ahead = (x - fx) * dx + (y - fy) * dy;
    if (ahead < 1) return;
    const sameLine = dx ? overlaps(from, box, 'top', 'height') : overlaps(from, box, 'left', 'width');
    if (dx && !sameLine) return;
    const aside = Math.abs((x - fx) * dy) + Math.abs((y - fy) * dx);
    const cost = ahead + (sameLine ? aside * 0.01 : aside * SIDEWAYS_COST);
    if (cost < bestCost) [best, bestCost] = [i, cost];
  });
  return best;
}

export function createStickSteps() {
  let held = null, wait = 0;
  return ({ x, y }, dt) => {
    const strong = Math.max(Math.abs(x), Math.abs(y)) >= STICK_ON;
    const now = !strong ? null : Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up';
    if (now !== held) {
      held = now;
      wait = FIRST_REPEAT_S;
      return now;
    }
    if (!now) return null;
    wait -= dt;
    if (wait > 0) return null;
    wait = NEXT_REPEAT_S;
    return now;
  };
}

const usable = (root) => [...root.querySelectorAll(CONTROLS)].filter((el) => !el.disabled && el.getClientRects().length);

function scroller(root) {
  for (let el = document.activeElement; el && root.contains(el); el = el.parentElement) if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return el;
  return [root, ...root.querySelectorAll('*')].find((el) => el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) ?? null;
}

function nextOption(select) {
  select.selectedIndex = (select.selectedIndex + 1) % select.options.length;
  for (const type of ['input', 'change']) select.dispatchEvent(new Event(type, { bubbles: true }));
}

export function pressInPanel({ el: root, close }, name) {
  if (name === 'circle' || name === 'options') return void close();
  const controls = usable(root);
  const at = controls.indexOf(document.activeElement);
  if (name === 'cross' && controls[at] instanceof HTMLSelectElement) return void nextOption(controls[at]);
  if (name === 'cross' && at >= 0) return void controls[at].click();
  if (!controls.length || (!DIRECTIONS[name] && name !== 'cross')) return;
  const first = Math.max(0, controls.findIndex((control) => control.matches('.btn-primary')));
  const next = at < 0 ? first : nextBox(controls.map((control) => control.getBoundingClientRect()), at, name);
  if (next < 0) return;
  controls[next].focus({ preventScroll: true });
  controls[next].scrollIntoView({ block: 'nearest' });
}

export function scrollPanel({ el: root }, amount, dt) {
  if (amount) scroller(root)?.scrollBy(0, amount * SCROLL_PX_S * dt);
}
