// Other visitors in walk mode (docs/specs/social-v1.md 7a, 9b, 10): far
// figures and name tags. Phase 2 draws every remote walker as one instance
// of createFigurePool (src/people.js), 0-120 m, and puts a DOM name tag over
// the 8 nearest within 40 m. Tags and the figure pool add no draw call
// beyond the one instanced mesh. Phase 3 adds chat bubbles over the tags
// (6 s, at most one per tag, so at most 8 on screen). The rigged tier
// (phase 5) joins here later.
import * as THREE from 'three';
import { createFigurePool } from './people.js';

const CAP_DESKTOP = 24;
const CAP_LITE = 16;
// section 10: the added triangles stay under these
const TRIS_DESKTOP = 150000;
const TRIS_PHONE = 120000;
const TAGS = 8;
const TAG_M = 40;
const HEAD_M = 2.05; // the tag's anchor above the feet
const BUBBLE_MS = 6000;

// the id hashed to [0, 1)
export function idSeed(id) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100000) / 100000;
}

// scene, camera: three.js; lite: the perf class; mpu: metres per world unit;
// onTag(id): a tap on a name tag
export function createAvatars({ scene, camera, lite, mpu = 4, onTag }) {
  const want = lite ? CAP_LITE : CAP_DESKTOP;
  const budget = lite ? TRIS_PHONE : TRIS_DESKTOP;
  let pool = createFigurePool({ cap: want, lite });
  let cap = Math.min(want, Math.floor(budget / pool.trianglesEach));
  if (cap < 12 && !lite) {
    // the full build is too heavy for 12 figures: the lite build on desktop too
    pool.dispose();
    pool = createFigurePool({ cap: want, lite: true });
    cap = Math.min(want, Math.floor(budget / pool.trianglesEach));
  }
  scene.add(pool.mesh);

  // the tag layer: DOM, under every HUD button (z-index 29, social.css)
  const layer = document.createElement('div');
  layer.className = 'social-tags';
  const tags = [];
  for (let i = 0; i < TAGS; i++) {
    const el = document.createElement(onTag ? 'button' : 'div');
    if (onTag) el.type = 'button';
    el.className = 'social-tag';
    el.hidden = true;
    el.innerHTML = '<span class="social-bubble" role="status" hidden><span class="social-bubble-main"></span><span class="social-bubble-sub" hidden></span></span><span class="social-tag-name"></span><span class="social-tag-mic" aria-hidden="true" hidden>🎙</span>';
    if (onTag) el.addEventListener('click', () => el.dataset.id && onTag(el.dataset.id));
    layer.appendChild(el);
    const [bubble, name, mic] = el.children;
    tags.push({ el, name, mic, bubble, main: bubble.firstChild, sub: bubble.lastChild, shown: null, id: null });
  }

  // bubbles (7a): over the speaker's tag for 6 s; one per walker, the newest
  // line wins. id -> { main, sub, until } (performance.now() ms)
  const bubbles = new Map();
  function say(id, main, sub = null) {
    bubbles.set(id, { main, sub, until: performance.now() + BUBBLE_MS });
  }
  function drawBubble(t, id, now) {
    let b = bubbles.get(id) || null;
    if (b && b.until <= now) {
      bubbles.delete(id);
      b = null;
    }
    if (t.shown === b) return;
    t.shown = b;
    t.bubble.hidden = !b;
    if (!b) return;
    t.main.textContent = b.main;
    t.sub.textContent = b.sub || '';
    t.sub.hidden = !b.sub;
  }
  document.body.appendChild(layer);

  const v = new THREE.Vector3();
  const order = [];

  // list: [{ id, name, voice, x, y, z, yaw, speedMs }] in world units, the
  // feet height already on the ground; me: { x, z } of the walker.
  // Returns the ids that got a tag.
  function sync(list, me, dt) {
    pool.update(dt);
    order.length = 0;
    for (const p of list) {
      p.d = Math.hypot(p.x - me.x, p.z - me.z) * mpu;
      order.push(p);
    }
    order.sort((a, b) => a.d - b.d);
    const n = Math.min(cap, order.length);
    let drawn = 0;
    for (let i = 0; i < n; i++) {
      const p = order[i];
      if (p.hidden) continue;
      pool.set(drawn, p.x, p.y, p.z, p.yaw, p.speedMs, idSeed(p.id));
      drawn += 1;
    }
    pool.count = drawn;

    // tags: the 8 nearest within 40 m, in front of the camera
    camera.updateMatrixWorld();
    const W = window.innerWidth, H = window.innerHeight;
    const tagged = new Set();
    const now = performance.now();
    let k = 0;
    for (let i = 0; i < n && k < TAGS; i++) {
      const p = order[i];
      if (p.d > TAG_M) break;
      v.set(p.x, p.y + HEAD_M / mpu, p.z).project(camera);
      if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) continue;
      const t = tags[k++];
      if (t.id !== p.id) {
        t.id = p.id;
        t.el.dataset.id = p.id;
        t.name.textContent = p.name;
      }
      t.mic.hidden = !p.voice;
      // the speaking ring (3e, 7a)
      if (t.el.classList.contains('is-speaking') !== !!p.speaking) t.el.classList.toggle('is-speaking', !!p.speaking);
      drawBubble(t, p.id, now);
      const x = ((v.x + 1) / 2) * W, y = ((1 - v.y) / 2) * H;
      t.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      t.el.style.opacity = String(p.d < 15 ? 1 : Math.max(0.35, 1 - ((p.d - 15) / (TAG_M - 15)) * 0.65));
      t.el.hidden = false;
      tagged.add(p.id);
    }
    for (; k < TAGS; k++) {
      const t = tags[k];
      if (!t.el.hidden) t.el.hidden = true;
      t.id = null;
    }
    return tagged;
  }

  function clear() {
    pool.count = 0;
    bubbles.clear();
    for (const t of tags) {
      t.el.hidden = true;
      t.el.classList.remove('is-speaking');
      t.id = null;
      drawBubble(t, null, 0);
    }
  }

  return {
    cap,
    trianglesEach: pool.trianglesEach,
    sync,
    clear,
    say,
    // a muted or blocked walker: its bubble goes at once
    hush(id) {
      bubbles.delete(id);
    },
    // the bubbles on screen now, for the debug state
    get bubbles() {
      const out = {};
      for (const t of tags) if (t.id && t.shown && !t.el.hidden) out[t.id] = t.shown.main;
      return out;
    },
    get shown() {
      return pool.count;
    },
    setVisible(on) {
      layer.hidden = !on;
      if (!on) clear();
    },
    dispose() {
      pool.dispose();
      layer.remove();
    },
  };
}
