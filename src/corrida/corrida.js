import * as THREE from 'three';
import './corrida.css';
import { createCourse } from './course.js';
import { createLive } from './live.js';
import { BREATHS, CUES, PLAN_MINUTES, WORDS, clock, distanceAt, finishTime, splitsFor, timeAt } from './plan.js';
import { language, locale } from '../i18n.js';

const EYE_M = 2.6;
const LOOK_AHEAD_M = 30;
const RUN_FOV = 62;
const BIRD_FOV = 48;
const BIRD_SECONDS = 100;
const BIRD_UP_M = 110;
const BIRD_BACK_M = 170;
const SLOW_ZONE_M = 130;
const BREATH_SECONDS = 9;
const PROFILE = { width: 1000, height: 90 };

const LIVE_CATCH_UP_S = 3;
const say3 = (text) => (typeof text === 'string' ? text : text[language]);
const word = (name, values = {}) => Object.entries(values).reduce((line, [key, value]) => line.replace(`{${key}}`, value), say3(WORDS[name]));
const decimal = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const TEMPLATE = `
  <div class="cr-top">
    <div class="cr-stat"><b data-at="km">0</b><span>${word('km')}</span></div>
    <div class="cr-stat"><b data-at="time">0:00</b><span>${word('time')}</span></div>
    <div class="cr-stat"><b data-at="pace">5:35</b><span>${word('pace')}</span></div>
    <div class="cr-stat"><b data-at="grade">0%</b><span>${word('slope')}</span></div>
  </div>
  <section class="cr-cue" aria-live="polite"><h2 data-place></h2><p data-act></p><p class="cr-feel" data-feel></p></section>
  <div class="cr-bottom">
    <svg class="cr-profile" viewBox="0 0 1000 110" preserveAspectRatio="none" role="slider" aria-label="${word('position')}" aria-valuemin="0" aria-valuemax="10" aria-valuenow="0" tabindex="0"><path class="cr-area"/><path class="cr-done"/><line class="cr-pin" y1="0" y2="110"/></svg>
    <div class="cr-km"></div>
    <div class="cr-row">
      <button data-play class="cr-main">${word('pause')}</button>
      <span class="cr-set" role="group" aria-label="${word('speed')}" data-speeds></span>
      <span class="cr-set" role="group" aria-label="${word('goal')}" data-plans></span>
      <button data-view></button>
      <button data-voice aria-pressed="true">${word('voice')}</button>
    </div>
  </div>
  <div class="cr-intro">
    <h1>${word('title')}</h1>
    <p data-lead>${word('intro')}</p>
    <p class="cr-status" data-status hidden></p>
    <div class="cr-row">
      <button data-start="live" class="cr-main" hidden>${word('watch')}</button>
      <button data-start="breathe" class="cr-main">${word('breathe')}</button>
      <button data-start="run">${word('run')}</button>
      <button data-start="bird">${word('fly')}</button>
      <a href="/">${word('back')}</a>
    </div>
    <small>${word('note')}</small>
  </div>
  <div class="cr-breath" hidden><i></i><p></p><button data-skip>${word('skip')}</button></div>`;

export function createCorrida({ scene, camera, rig, project, heightAt, atmosphere, walkProfile, metre, liveId = null }) {
  const course = createCourse({ project, heightAt, metre, startSign: word('start'), finishSign: word('finish'), km: word('km') });
  const live = liveId ? createLive(liveId) : null;
  scene.add(course.group);
  document.body.classList.add('corrida');
  atmosphere.setTime('night', { animate: false });

  const root = document.createElement('div');
  root.className = 'cr';
  root.innerHTML = TEMPLATE;
  document.body.append(root);
  const $ = (selector) => root.querySelector(selector);

  let view = 'bird';
  let started = false;
  let playing = false;
  let speed = 8;
  let splits = splitsFor(55);
  let following = false;
  let statusShown = '';
  let time = 0;
  let distance = 0;
  let cue = null;
  let voiced = true;
  let breathing = null;
  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();

  function say(text) {
    if (!voiced || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    const line = new SpeechSynthesisUtterance(text);
    line.lang = locale;
    line.rate = 0.98;
    speechSynthesis.speak(line);
  }

  const cueAt = (metres) => CUES.findLast((item) => item.km * 1000 <= metres) ?? CUES[0];
  const inSlowZone = () => CUES.some((item) => item.slow && Math.abs(distance - item.km * 1000 - SLOW_ZONE_M / 2) < SLOW_ZONE_M);
  const heightOf = (metres) => course.heights[Math.min(course.heights.length - 1, Math.max(0, Math.round(metres / 10)))];

  function pose() {
    course.moveRunner(distance);
    if (view === 'run') course.showAhead(distance);
    const p = course.sample(distance);
    const forwardX = Math.sin(p.yaw);
    const forwardZ = Math.cos(p.yaw);
    if (view === 'run') {
      const bob = playing ? Math.abs(Math.sin(distance * 1.25)) * 0.05 : 0;
      const ahead = course.sample(distance + LOOK_AHEAD_M);
      pos.set(p.x, p.y + (EYE_M + bob) * metre, p.z);
      look.set(p.x + forwardX * LOOK_AHEAD_M * metre, THREE.MathUtils.lerp(p.y, ahead.y, 0.7) + 2.2 * metre, p.z + forwardZ * LOOK_AHEAD_M * metre);
    } else {
      pos.set(p.x - forwardX * BIRD_BACK_M * metre, p.y + BIRD_UP_M * metre, p.z - forwardZ * BIRD_BACK_M * metre);
      look.set(p.x + forwardX * 60 * metre, p.y, p.z + forwardZ * 60 * metre);
    }
    return { pos, look, cut: view === 'run' };
  }

  function advance(dt) {
    if (breathing) breathe(dt);
    if (live) showStatus();
    if (following) return follow(dt);
    if (!playing) return;
    if (view === 'run') {
      time = Math.min(finishTime(splits), time + dt * speed * (inSlowZone() ? 0.5 : 1));
      distance = distanceAt(splits, time);
    } else {
      distance = Math.min(course.length, distance + (dt * course.length) / BIRD_SECONDS);
      time = timeAt(splits, distance);
    }
    if (distance >= course.length - 0.5) setPlaying(false);
    paint();
  }

  function follow(dt) {
    const gap = live.distance - distance;
    distance = Math.abs(gap) > 400 ? live.distance : distance + gap * (1 - Math.exp(-dt / LIVE_CATCH_UP_S));
    time = live.elapsed;
    paint();
  }

  function showStatus() {
    const status = live.status();
    const values = { before: { time: clock(live.untilStart) }, live: { time: clock(live.heardAgo ?? 0) }, quiet: { time: clock(live.heardAgo ?? 0) } }[status];
    const line = word(status === 'live' ? 'moving' : status, values);
    if (line === statusShown) return;
    statusShown = line;
    $('[data-status]').textContent = line;
    if (live.runner) $('[data-lead]').textContent = word('liveIntro', { name: live.runner });
    if (!following) return;
    $('[data-place]').textContent = `${live.runner}, ${say3(cueAt(distance).place)}`;
    $('[data-act]').textContent = line;
    $('[data-feel]').textContent = '';
  }

  const driver = { advance, pose, floor: 0.4, introDur: 0, damp: 0.5, done: false };

  function setView(next) {
    view = next;
    const onFoot = view === 'run';
    camera.fov = onFoot ? RUN_FOV : BIRD_FOV;
    camera.updateProjectionMatrix();
    course.scaleSigns(onFoot ? 5 : 30);
    course.setWidth(onFoot ? 0.7 : 7);
    if (!onFoot) course.showAll();
    rig.drive(driver);
    const p = pose();
    camera.position.copy(p.pos);
    if (onFoot) walkProfile.apply();
    else walkProfile.revert();
    $('[data-view]').textContent = word(onFoot ? 'above' : 'eyes');
    root.dataset.mode = view;
  }

  function setPlaying(on) {
    playing = on;
    if (on && !rig.touring) rig.drive(driver);
    if (!on) window.speechSynthesis?.pause();
    else window.speechSynthesis?.resume();
    $('[data-play]').textContent = word(on ? 'pause' : distance >= course.length - 0.5 ? 'again' : 'resume');
  }

  function seek(metres) {
    distance = THREE.MathUtils.clamp(metres, 0, course.length);
    time = timeAt(splits, distance);
    cue = null;
    if (!rig.touring) rig.drive(driver);
    paint();
  }

  const curve = course.heights.map((h) => h);
  const low = Math.min(...curve);
  const high = Math.max(...curve);
  const profileLine = curve.map((h, i) => `${((i / (curve.length - 1)) * PROFILE.width).toFixed(1)},${(100 - ((h - low) / (high - low)) * PROFILE.height).toFixed(1)}`);
  const area = `M0,110 L${profileLine.join(' L')} L1000,110 Z`;
  $('.cr-area').setAttribute('d', area);
  $('.cr-done').setAttribute('d', area);
  $('.cr-km').innerHTML = Array.from({ length: 11 }, (_, km) => `<span>${km}</span>`).join('');

  function paint() {
    const part = distance / course.length;
    const grade = ((heightOf(distance + 60) - heightOf(distance - 60)) / 120) * 100;
    $('[data-at="km"]').textContent = decimal.format(distance / 1000);
    $('.cr-profile').setAttribute('aria-valuenow', (distance / 1000).toFixed(1));
    $('[data-at="time"]').textContent = clock(time);
    $('[data-at="pace"]').textContent = following ? (distance > 200 ? clock((time / distance) * 1000) : '–') : clock(splits[Math.min(9, Math.floor(distance / 1000))]);
    $('[data-at="grade"]').textContent = `${grade > 0.5 ? '↑' : grade < -0.5 ? '↓' : ''} ${Math.abs(grade).toFixed(0)}%`;
    $('.cr-pin').setAttribute('x1', part * 1000);
    $('.cr-pin').setAttribute('x2', part * 1000);
    $('.cr-done').style.clipPath = `inset(0 ${(1 - part) * 100}% 0 0)`;
    const next = cueAt(distance);
    if (next === cue) return;
    cue = next;
    if (following) {
      statusShown = '';
      return;
    }
    $('[data-place]').textContent = say3(cue.place);
    $('[data-act]').textContent = say3(cue.act);
    $('[data-feel]').textContent = say3(cue.feel);
    if (started && view === 'run') say(`${say3(cue.act)} ${say3(cue.feel)}`);
  }

  function breathe(dt) {
    breathing.left -= dt;
    if (breathing.left > 0) return;
    breathing.step++;
    if (breathing.step >= BREATHS.length) return begin('run');
    breathing.left = BREATH_SECONDS;
    $('.cr-breath p').textContent = say3(BREATHS[breathing.step]);
    say(say3(BREATHS[breathing.step]));
  }

  function begin(mode) {
    started = true;
    breathing = null;
    $('.cr-breath').hidden = true;
    $('.cr-intro').hidden = true;
    root.classList.add('is-on');
    following = mode === 'live';
    root.dataset.live = String(following);
    course.setRunner(following ? live.runner : null);
    setView(mode === 'bird' || following ? 'bird' : 'run');
    seek(following ? live.distance : 0);
    if (following) {
      statusShown = '';
      return;
    }
    if (mode === 'breathe') {
      breathing = { step: -1, left: 0 };
      $('.cr-breath').hidden = false;
      setPlaying(false);
      window.speechSynthesis?.resume();
    } else setPlaying(true);
  }

  function choices(holder, values, label, current, pick) {
    for (const value of values) {
      const button = document.createElement('button');
      button.textContent = label(value);
      button.setAttribute('aria-pressed', String(value === current));
      button.addEventListener('click', () => {
        for (const other of holder.children) other.setAttribute('aria-pressed', String(other === button));
        pick(value);
      });
      holder.append(button);
    }
  }
  choices($('[data-speeds]'), [1, 4, 8, 16], (v) => `${v}×`, speed, (v) => { speed = v; });
  choices($('[data-plans]'), PLAN_MINUTES, (v) => `${v} ${word('minutes')}`, 55, (v) => { splits = splitsFor(v); time = timeAt(splits, distance); paint(); });

  for (const button of root.querySelectorAll('[data-start]')) button.addEventListener('click', () => begin(button.dataset.start));
  $('[data-skip]').addEventListener('click', () => begin('run'));
  $('[data-play]').addEventListener('click', () => {
    if (!playing && distance >= course.length - 0.5) seek(0);
    setPlaying(!playing);
  });
  root.addEventListener('click', (event) => { if (event.target === root && started && !breathing && !following) setPlaying(!playing); });
  $('[data-view]').addEventListener('click', () => setView(view === 'run' ? 'bird' : 'run'));
  $('[data-voice]').addEventListener('click', (event) => {
    voiced = !voiced;
    event.currentTarget.setAttribute('aria-pressed', String(voiced));
    if (!voiced) window.speechSynthesis?.cancel();
  });
  const profile = $('.cr-profile');
  profile.addEventListener('pointerdown', (event) => {
    if (following) return;
    const box = profile.getBoundingClientRect();
    seek(((event.clientX - box.left) / box.width) * course.length);
  });
  window.addEventListener('keydown', (event) => {
    if (!started || following || breathing) return;
    const jump = { ArrowRight: 200, ArrowLeft: -200 }[event.key];
    if (jump) seek(distance + jump);
    else if (event.code === 'Space' && !event.target.closest?.('button, a')) setPlaying(!playing);
    else return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  if (live) {
    $('[data-start="live"]').hidden = false;
    $('[data-status]').hidden = false;
    $('[data-start="breathe"]').classList.remove('cr-main');
  }
  setView('bird');
  seek(0);

  return {
    get onFoot() { return view === 'run'; },
    get distance() { return distance; },
    heights: course.heights,
    begin,
    seek,
    setView,
    setPlaying,
    advance,
  };
}
