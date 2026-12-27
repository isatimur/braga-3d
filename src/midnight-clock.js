import { BIG_COUNT_S, CHIME_EVERY_S, CHIMES, chimeAt, countdown, GOOD_S } from './midnight-core.js';
import { text } from './locals-talk.js';
import './midnight.css';

const RADIUS = 43;
const RING_WIDE = 0.9;

const el = (tag, cls, parent) => {
  const node = document.createElement(tag);
  node.className = cls;
  parent.append(node);
  return node;
};

export function createClockFace({ words, onPress, onStop, stopWord, reducedMotion }) {
  const root = el('div', 'mn', document.body);
  root.hidden = true;
  const wish = el('p', 'mn-wish', root);
  wish.setAttribute('role', 'status');
  const button = el('button', 'mn-face', root);
  button.type = 'button';
  button.setAttribute('aria-label', text(words.eat));
  const ring = el('span', 'mn-ring', button);
  const raisins = Array.from({ length: CHIMES }, (_, n) => {
    const dot = el('span', 'mn-raisin', button), turn = ((n + 1) / CHIMES) * Math.PI * 2;
    dot.style.left = `${50 + Math.sin(turn) * RADIUS}%`;
    dot.style.top = `${50 - Math.cos(turn) * RADIUS}%`;
    return dot;
  });
  const middle = el('span', 'mn-middle', button);
  const under = el('span', 'mn-under', button);
  const stop = el('button', 'mn-stop', root);
  stop.type = 'button';
  stop.textContent = stopWord;
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    onPress();
  });
  button.addEventListener('click', (event) => { if (event.detail === 0) onPress(); });
  stop.addEventListener('click', onStop);
  const put = (node, value) => { if (node.textContent !== value) node.textContent = value; };

  return {
    show(stage) {
      if (stage === 'chimes' && root.hidden) {
        put(wish, text(words.ready));
        for (const dot of raisins) dot.dataset.did = '';
        button.dataset.did = '';
      }
      root.hidden = !stage;
      root.dataset.stage = stage ?? '';
      if (stage === 'sky') put(wish, '');
      if (stage) document.documentElement.dataset.midnight = stage;
      else delete document.documentElement.dataset.midnight;
    },
    say(big, small) {
      wish.replaceChildren(big, el('small', '', wish));
      wish.lastChild.textContent = small;
    },
    judge(did, index) {
      button.dataset.did = did;
      put(wish, did === 'early' ? text(words.early) : `${index + 1}. ${text(words.wishes[index])}`);
      if (did !== 'early') raisins[index].dataset.did = did;
      if (!reducedMotion) button.animate([{ scale: did === 'early' ? 0.94 : 1.1 }, { scale: 1 }], { duration: 220, easing: 'ease-out' });
    },
    draw(time, { eaten, points }) {
      const left = Math.ceil(-time);
      const next = time < 0 ? 0 : Math.min(CHIMES - 1, Math.floor((time + CHIME_EVERY_S - GOOD_S) / CHIME_EVERY_S));
      const wait = chimeAt(next) - time;
      const big = left > BIG_COUNT_S;
      put(middle, big ? countdown(-time).clock.slice(3) : String(time < 0 ? left : next + 1));
      put(under, time < 0 ? '' : String(points));
      middle.classList.toggle('is-clock', big);
      raisins.forEach((dot, n) => {
        dot.classList.toggle('is-next', time > -CHIME_EVERY_S && n === next && !eaten[n]);
        if (!eaten[n] && time > chimeAt(n) + GOOD_S) dot.dataset.did = 'missed';
      });
      const closing = wait > 0 && wait < CHIME_EVERY_S && !eaten[next];
      ring.style.opacity = closing ? 0.95 : 0;
      ring.style.transform = `scale(${1 + Math.max(0, wait / CHIME_EVERY_S) * RING_WIDE})`;
      button.classList.toggle('is-now', Math.abs(wait) < GOOD_S && !eaten[next]);
    },
    dispose() {
      this.show(null);
      root.remove();
    },
  };
}
