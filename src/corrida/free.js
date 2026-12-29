import * as THREE from 'three';
import './corrida.css';
import { sign } from './course.js';
import { serverUrl } from './live.js';
import { WORDS, clock } from './plan.js';
import { walked, whereAt } from './trail.js';
import { isInside } from '../locate-core.js';
import { language, locale } from '../i18n.js';

const ASK_EVERY_MS = 5000;
const DELAY_S = 12;
const QUIET_S = 90;
const PACE_OVER_S = 60;
const SLOWEST_PACED = 0.5;
const UP_M = 95;
const BACK_M = 150;
const TALL_SCREEN_FURTHER = 1.7;
const DOT_M = 3;
const BOARD_M = 22;
const BOARD_UP_M = 17;
const TURN_S = 4;
const TURNS_AFTER_M = 6;
const LINE_UP_M = 0.6;
const MOST_DRAWN = 720;

const say = (name, values = {}) => Object.entries(values).reduce((line, [key, value]) => line.replace(`{${key}}`, value), typeof WORDS[name] === 'string' ? WORDS[name] : WORDS[name][language]);
const decimal = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const TEMPLATE = `
  <div class="cr-top">
    <div class="cr-stat"><b data-at="km">0</b><span>${say('km')}</span></div>
    <div class="cr-stat"><b data-at="pace">–</b><span>${say('pace')}</span></div>
  </div>
  <section class="cr-cue" aria-live="polite"><h2 data-name>${say('live')}</h2><p data-status></p></section>
  <div class="cr-bottom cr-free"><div class="cr-row"><button data-follow class="cr-main" hidden>${say('follow')}</button><a href="/">${say('back')}</a></div></div>`;

export function createFree({ scene, camera, rig, project, heightAt, metre, bbox, id }) {
  const base = serverUrl(location);
  document.body.classList.add('corrida');
  const root = document.createElement('div');
  root.className = 'cr is-on cr-loose';
  root.dataset.live = 'true';
  root.innerHTML = TEMPLATE;
  document.body.append(root);
  const $ = (selector) => root.querySelector(selector);

  const group = new THREE.Group();
  group.name = 'corrida-free';
  const dot = new THREE.Mesh(
    new THREE.SphereGeometry(DOT_M * metre, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, fog: false }),
  );
  dot.renderOrder = 8;
  const line = new THREE.Line(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(MOST_DRAWN * 3), 3)),
    new THREE.LineBasicMaterial({ color: 0xff5a1f, depthTest: false, transparent: true, fog: false }),
  );
  line.frustumCulled = false;
  line.renderOrder = 7;
  line.geometry.setDrawRange(0, 0);
  group.add(line, dot);
  group.visible = false;
  scene.add(group);
  let board = null;

  let info = null;
  let points = [];
  let shift = 0;
  let failed = false;
  let missing = false;
  let following = false;
  let hasFollowed = false;
  let shown = '';
  let yaw = 0;
  let turnedAt = null;
  const here = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();
  const now = () => Date.now() / 1000 + shift;

  async function ask() {
    try {
      const reply = await fetch(`${base}/trail/${encodeURIComponent(id)}?after=${points.at(-1)?.[0] ?? 0}`);
      missing = reply.status === 404;
      if (!reply.ok) throw new Error(String(reply.status));
      const news = await reply.json();
      shift = news.now - Date.now() / 1000;
      const newest = points.at(-1)?.[0] ?? 0;
      const fresh = news.points.filter(([t]) => t > newest);
      points = points.concat(fresh).slice(-MOST_DRAWN);
      if (!info?.runner && news.runner) name(news.runner);
      info = news;
      failed = false;
      if (fresh.length) draw();
    } catch {
      failed = true;
    }
  }

  function name(runner) {
    $('[data-name]').textContent = runner;
    board = sign(runner, '#ffffff');
    board.renderOrder = 9;
    board.scale.set(BOARD_M * metre, BOARD_M * 0.5 * metre, 1);
    group.add(board);
  }

  function place(lat, lon) {
    const { x, z } = project(lat, lon);
    return { x, z, y: heightAt(x, z) };
  }

  function draw() {
    const positions = line.geometry.attributes.position;
    points.forEach(([, lat, lon], i) => {
      const p = place(lat, lon);
      positions.setXYZ(i, p.x, p.y + LINE_UP_M * metre, p.z);
    });
    positions.needsUpdate = true;
  }

  function status() {
    if (!info) return missing ? 'missing' : failed ? 'offline' : 'loading';
    if (!points.length) return 'waiting';
    const { lat, lon } = whereAt(points, now() - DELAY_S);
    if (!isInside(lat, lon, bbox)) return 'freeOutside';
    return now() - info.heardAt > QUIET_S ? 'freeQuiet' : 'freeMoving';
  }

  function pace() {
    const t = now() - DELAY_S;
    const recent = points.filter(([at]) => at > t - PACE_OVER_S && at <= t);
    if (recent.length < 2) return '–';
    const speed = walked(recent) / (recent.at(-1)[0] - recent[0][0]);
    return speed < SLOWEST_PACED ? '–' : clock(1000 / speed);
  }

  function paint() {
    const state = status();
    const words = say(state, { time: clock(Math.max(0, now() - (info?.heardAt ?? now()))), name: info?.runner ?? '' });
    if (words !== shown) {
      shown = words;
      $('[data-status]').textContent = words;
    }
    $('[data-at="km"]').textContent = decimal.format(walked(points) / 1000);
    $('[data-at="pace"]').textContent = pace();
  }

  function advance(dt) {
    paint();
    const spot = points.length ? whereAt(points, now() - DELAY_S) : null;
    const visible = !!spot && isInside(spot.lat, spot.lon, bbox);
    group.visible = visible;
    if (!visible) return;
    const p = place(spot.lat, spot.lon);
    here.set(p.x, p.y, p.z);
    dot.position.set(p.x, p.y + DOT_M * metre, p.z);
    board?.position.set(p.x, p.y + BOARD_UP_M * metre, p.z);
    line.geometry.setDrawRange(0, Math.max(0, points.findLastIndex(([at]) => at <= now() - DELAY_S) + 1));
    if (!turnedAt) turnedAt = here.clone();
    const moved = Math.hypot(here.x - turnedAt.x, here.z - turnedAt.z);
    if (moved > TURNS_AFTER_M * metre) {
      const wanted = Math.atan2(here.x - turnedAt.x, here.z - turnedAt.z);
      const gap = Math.atan2(Math.sin(wanted - yaw), Math.cos(wanted - yaw));
      yaw += gap * (1 - Math.exp(-dt / TURN_S));
      turnedAt.lerp(here, 1 - Math.exp(-dt / TURN_S));
    }
    if (hasFollowed) return;
    hasFollowed = true;
    follow();
  }

  function pose() {
    const far = (camera.aspect < 1 ? TALL_SCREEN_FURTHER : 1) * metre;
    pos.set(here.x - Math.sin(yaw) * BACK_M * far, here.y + UP_M * far, here.z - Math.cos(yaw) * BACK_M * far);
    look.copy(here);
    return { pos, look, cut: false };
  }

  const driver = { advance() {}, pose, floor: 0.4, introDur: 1.2, damp: 0.5, done: false };

  function follow() {
    following = true;
    $('[data-follow]').hidden = true;
    rig.drive(driver);
  }

  function release() {
    if (!following || rig.touring) return;
    following = false;
    $('[data-follow]').hidden = false;
  }

  $('[data-follow]').addEventListener('click', follow);
  ask();
  const timer = setInterval(() => { if (!document.hidden) ask(); }, ASK_EVERY_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) ask(); });

  let before = performance.now();
  let frame = requestAnimationFrame(function tick(at) {
    release();
    advance(Math.min(0.1, (at - before) / 1000));
    before = at;
    frame = requestAnimationFrame(tick);
  });

  return {
    get onFoot() { return false; },
    get points() { return points; },
    get status() { return status(); },
    get following() { return following; },
    get metresFromCamera() { return points.length ? camera.position.distanceTo(here) / metre : null; },
    stop() {
      clearInterval(timer);
      cancelAnimationFrame(frame);
    },
  };
}
