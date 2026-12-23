import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildCafe } from './cafe.js';
import { cameThroughTheDoor, streetHash } from './link.js';
import { createCafePad } from './pad.js';
import './visit.css';

const byId = (id) => document.getElementById(id);
const sceneHost = byId('scene');
const enter = byId('enter');
const nav = byId('views');
function savedLanguage() {
  try { return localStorage.getItem('braga-language'); } catch { return null; }
}
const language = [new URLSearchParams(location.search).get('lang'), savedLanguage(), ...navigator.languages.map((l) => l.toLowerCase().split('-')[0])]
  .find((l) => ['pt', 'en', 'ru'].includes(l)) ?? 'pt';
const translations = {
  en: ['Braga · Rua do Raio', '3D VISIT', 'From the pavement to the first cup.', 'Enter the café', 'Seating', 'Counter', 'Exit', 'Reconstruction from photographs', '3D is unavailable on this device.'],
  ru: ['Брага · Rua do Raio', '3D-ВИЗИТ', 'От брусчатки до первой чашки.', 'Войти в кофейню', 'Зал', 'Стойка', 'Выйти', 'Реконструкция по фотографиям', '3D недоступно на этом устройстве.'],
  pt: ['Braga · Rua do Raio', 'VISITA EM 3D', 'Da calçada à primeira chávena.', 'Entrar no café', 'Sala', 'Balcão', 'Sair', 'Reconstrução a partir de fotografias', '3D indisponível neste dispositivo.'],
};
const copy = Object.hasOwn(translations, language) ? translations[language] : translations.pt;
document.documentElement.lang = language && translations[language] ? language : 'pt-PT';
document.querySelector('.eyebrow').textContent = copy[0];
byId('subtitle').textContent = copy[2];
enter.firstChild.textContent = copy[3] + ' ';
nav.setAttribute('aria-label', language === 'ru' ? 'Точки обзора' : language === 'en' ? 'Views' : 'Pontos de vista');
const buttons = [...nav.querySelectorAll('button')];
const labels = {room: copy[4], window: language === 'ru' ? 'У окна' : language === 'en' ? 'Window' : 'À janela', bar: copy[5], street: copy[6]};
buttons.forEach(button => { button.textContent = labels[button.dataset.view]; });
byId('caption').textContent = copy[7];
const back = new URL('../', location.href);
if (language && translations[language]) back.searchParams.set('lang', language);
back.hash = streetHash(location.search);
byId('back').href = back;
byId('back').addEventListener('click', (event) => {
  const newTab = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
  if (newTab || !cameThroughTheDoor(location, document.referrer, history.length)) return;
  event.preventDefault();
  history.back();
});


function batchOpaque(scene, door) {
  scene.updateMatrixWorld(true);
  const groups = new Map();
  scene.traverse((object) => {
    if (!object.isMesh || object.isInstancedMesh || object.material.transparent || object.parent === door) return;
    const list = groups.get(object.material) ?? [];
    list.push(object);
    groups.set(object.material, list);
  });
  for (const [material, objects] of groups) {
    if (objects.length < 2) continue;
    const world = objects.map((object) => {
      const source = object.geometry;
      const geometry = source.index ? source.toNonIndexed() : source.clone();
      return geometry.applyMatrix4(object.matrixWorld);
    });
    const geometry = mergeGeometries(world);
    world.forEach((g) => g.dispose());
    if (!geometry) continue;
    objects.forEach((object) => object.removeFromParent());
    scene.add(new T.Mesh(geometry, material));
  }
}

function start() {
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  } catch {
    const files = {street:2484, room:2514, window:2515, bar:2496};
    const image = document.createElement('img');
    sceneHost.append(image);
    byId('caption').textContent = copy[8];
    function change(view) {
      image.src = '/maria-luisa/braga-' + files[view] + '.webp';
      byId('intro').hidden = view !== 'street';
      nav.hidden = view === 'street';
      buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
    }
    enter.addEventListener('click', () => { change('room'); buttons[0].focus(); });
    buttons.forEach(b => b.addEventListener('click', () => {
      change(b.dataset.view);
      if (b.dataset.view === 'street') enter.focus();
    }));
    change(buttons.find(b => '#' + b.dataset.view === location.hash)?.dataset.view ?? 'street');
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  sceneHost.append(renderer.domElement);
  const scene = new T.Scene();
  scene.background = new T.Color('#afc1ba');
  scene.fog = new T.Fog('#afc1ba', 28, 62);
  scene.add(new T.HemisphereLight('#d5e5ff', '#edbd9e', .92));
  const sun = new T.DirectionalLight('#fff0df', 1.24);
  sun.position.set(-3, 5, 5);
  sun.target.position.set(0, 1, -7);
  scene.add(sun, sun.target);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  sun.castShadow = true;
  const size = innerWidth < 820 ? 1024 : 2048;
  sun.shadow.mapSize.set(size, size);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 7, bottom: -7, far: 26 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = .009;
  sun.shadow.bias = -.00025;
  sun.shadow.radius = 5;
  const fill = new T.DirectionalLight('#e5f4ff', .74);
  fill.position.set(1,3,7);
  scene.add(fill);
  const door = buildCafe(scene, requestPaint);
  batchOpaque(scene, door);
  scene.traverse(obj => {
    if (!obj.isMesh || obj.material.transparent || obj.material.isMeshBasicMaterial) return;
    obj.castShadow = obj.parent !== door && !obj.material.userData.noCast;
    obj.receiveShadow = !obj.material.userData.noCast;
  });

  const camera = new T.PerspectiveCamera(54, 1, .035, 85);
  const aim = new T.Vector3();
  const focus = new T.Vector3();
  const ray = new T.Raycaster();
  const pointer = new T.Vector2();
  let yaw = 0;
  let pitch = 0;
  let active = buttons.find(button => '#' + button.dataset.view === location.hash)?.dataset.view ?? 'street';
  let sequence = null;
  let pendingView = null;
  let frame = 0;
  let drag = null;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const spin = byId('spin');
  const turn = Math.PI * 2;
  let sweep = null;
  spin.title = {ru:'Круговой обзор на 360°',en:'360° panorama',pt:'Vista panorâmica de 360°'}[language] || 'Vista panorâmica de 360°';
  spin.setAttribute('aria-label', spin.title);
  function stopSpin() {
    if (!sweep) return;
    sweep = null;
    spin.textContent = '↻ 360°';
    spin.setAttribute('aria-pressed','false');
  }
  spin.addEventListener('click', () => {
    if (sweep) return stopSpin();
    if (sequence || active === 'street') return;
    updateControls();
    sweep = {start: performance.now(), yaw};
    spin.textContent = 'Ⅱ 360°';
    spin.setAttribute('aria-pressed','true');
    requestPaint();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopSpin();
  });
  const views = {
    street: [[.09, 1.67, 6.05], [0, 2.31, .04]],
    approach: [[0, 1.52, .98], [0, 1.45, -2.5]],
    threshold: [[0, 1.52, -.71], [.05, 1.59, -6.8]],
    room: [[-1.60, 1.37, -1.82], [.96, 1.37, -12.8]],
    aisle: [[-1.10, 1.53, -9.69], [2.1, 1.4, -11.8]],
    corner: [[1.03, 1.53, -9.66], [2.55, 1.35, -10.97]],
    crossing: [[.74, 1.52, -1.96], [3.1, 1.36, -1.45]],
    windowAisle: [[2.93, 1.51, -2.04], [4.1, 1.3, -1.7]],
    window: [[2.24, 1.42, -1.25], [2.77, 1.08, .12]],
    bar: [[3.01, 1.48, -7.93], [2.8, 1.22, -10.58]],
  };
  function applyPose([position, target]) {
    camera.position.fromArray(position);
    focus.fromArray(target);
  }
  function updateControls() {
    spin.hidden = active === 'street' || !!sequence;
    sceneHost.toggleAttribute('data-look', !spin.hidden);
  }
  function paint() {
    frame = 0;
    if (sweep) {
      const progress = Math.min(1, (performance.now() - sweep.start) / 24000);
      yaw = sweep.yaw - turn * progress;
      if (progress === 1) {
        yaw = sweep.yaw;
        stopSpin();
      } else requestPaint();
    }
    if (sequence) {
      const { path, start: started, duration, doorFrom, doorTo } = sequence;
      const progress = Math.min(1, (performance.now() - started) / duration);
      const cursor = progress * (path.length - 1);
      const segment = Math.min(path.length - 2, Math.floor(cursor));
      const step = cursor - segment;
      const [from, to] = [path[segment], path[segment + 1]];
      const u = step * step * (3 - 2 * step);
      camera.position.fromArray(from[0]).lerp(new T.Vector3(...to[0]), u);
      focus.fromArray(from[1]).lerp(new T.Vector3(...to[1]), u);
      const doorProgress = active === 'street' ? Math.max(0, progress * 4 - 3) : Math.min(1, progress * 4);
      door.rotation.y = T.MathUtils.lerp(doorFrom, doorTo, doorProgress);
      if (progress === 1) {
        sequence = null;
        updateControls();
        if (pendingView) {
          const next = pendingView;
          pendingView = null;
          go(next);
        }
      }
      else requestPaint();
    }
    aim.copy(focus).sub(camera.position).applyAxisAngle(T.Object3D.DEFAULT_UP, yaw);
    aim.y += pitch * aim.length();
    camera.lookAt(aim.add(camera.position));
    const zoom = Math.max(0,1-Math.abs(camera.position.z+1.82)/1.11);
    const portraitFov = T.MathUtils.clamp(T.MathUtils.radToDeg(2*Math.atan(.269/camera.aspect)),44,69);
    camera.fov = camera.aspect < 1 ? T.MathUtils.lerp(64,portraitFov,zoom) : 54 - 15*zoom;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  function requestPaint() {
    if (!frame) frame = requestAnimationFrame(paint);
  }
  function resize() {
    const { clientWidth: width, clientHeight: height } = sceneHost;
    camera.aspect = width / Math.max(1, height);
    renderer.setSize(width, height, false);
    requestPaint();
  }
  function go(view) {
    const previous = active;
    if (sequence) {
      pendingView = view;
      return;
    }
    stopSpin();
    drag = null;
    if (view === previous) {
      yaw = pitch = 0;
      requestPaint();
      return;
    }
    active = view;
    history.replaceState(null, '', '#' + view);
    yaw = 0;
    pitch = 0;
    const exitPath = { bar: ['corner', 'aisle', 'room'], room: [], window: ['crossing', 'room'] };
    const route = [previous, view];
    let stops;
    if (previous === 'street') stops = ['approach', 'threshold', view];
    else if (view === 'street') stops = [...exitPath[previous], 'threshold', 'approach', view];
    else if (route.includes('window')) stops = [route.includes('bar') ? 'windowAisle' : 'crossing', view];
    else stops = view === 'bar' ? ['aisle', 'corner', view] : ['corner', 'aisle', view];
    byId('intro').hidden = view !== 'street';
    nav.hidden = view === 'street';
    buttons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.view === view)));
    if (view === 'street') enter.focus({ preventScroll: true });
    else if (previous === 'street') buttons[0].focus({ preventScroll: true });
    if (reduce.matches) {
      applyPose(views[view]);
      door.rotation.y = view === 'street' ? 0 : Math.PI * .54;
    } else {
      sequence = {
        start: performance.now(),
        duration: stops.length * 620,
        doorFrom: door.rotation.y,
        doorTo: view === 'street' ? 0 : Math.PI * .54,
        path: [[camera.position.toArray(), focus.toArray()], ...stops.map((stop) => views[stop])],
      };
    }
    updateControls();
    requestPaint();
  }
  enter.addEventListener('click', () => go('room'));
  buttons.forEach((button) => button.addEventListener('click', () => go(button.dataset.view)));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') return sweep ? stopSpin() : go('street');
    if (sequence || active === 'street' || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    updateControls();
    stopSpin();
    yaw = (yaw + ({ ArrowLeft: Math.PI / 30, ArrowRight: -Math.PI / 30 }[event.key] || 0)) % turn;
    pitch = T.MathUtils.clamp(pitch + ({ ArrowUp: .065, ArrowDown: -.065 }[event.key] || 0), -.35, .35);
    requestPaint();
  });
  sceneHost.addEventListener('pointerdown', (event) => {
    if (active === 'street' || sequence || !event.isPrimary) return;
    stopSpin();
    drag = { x: event.clientX, y: event.clientY, id: event.pointerId };
    sceneHost.setPointerCapture(event.pointerId);
  });
  sceneHost.addEventListener('pointermove', (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    if (event.clientX === drag.x && event.clientY === drag.y) return;
    updateControls();
    const sensitivity = Math.PI / T.MathUtils.clamp(sceneHost.clientWidth, 380, 820);
    yaw = (yaw + (event.clientX - drag.x) * sensitivity) % turn;
    pitch = T.MathUtils.clamp(pitch + (event.clientY - drag.y) * .003, -.35, .35);
    drag.x = event.clientX;
    drag.y = event.clientY;
    requestPaint();
  });
  sceneHost.addEventListener('click', (event) => {
    if (active !== 'street' || sequence) return;
    const bounds = sceneHost.getBoundingClientRect();
    pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, 1 - (event.clientY - bounds.top) / bounds.height * 2);
    ray.setFromCamera(pointer, camera);
    if (ray.intersectObject(door, true).length) go('room');
  });
  sceneHost.addEventListener('lostpointercapture', () => { drag = null; });
  if (active !== 'street') {
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === active)));
    byId('intro').hidden = true;
    nav.hidden = false;
    door.rotation.y = Math.PI * .54;
  }
  if (navigator.getGamepads) {
    const pad = createCafePad({
      hint: byId('pad-hint'),
      language,
      inside: () => active !== 'street',
      busy: () => !!sequence,
      next: (step) => {
        const seats = buttons.filter((button) => button.dataset.view !== 'street');
        const at = seats.findIndex((button) => button.dataset.view === active);
        const button = seats[(at + step + seats.length) % seats.length];
        button.focus({ preventScroll: true });
        go(button.dataset.view);
      },
      enter: () => go('room'),
      outside: () => go('street'),
      leave: () => byId('back').click(),
      spin: () => spin.click(),
      look: (x, y) => {
        stopSpin();
        yaw = (yaw - x) % turn;
        pitch = T.MathUtils.clamp(pitch - y, -.35, .35);
        requestPaint();
      },
    });
    let last = 0;
    const watch = (now) => {
      pad.update(Math.min(.05, (now - last) / 1000));
      last = now;
      requestAnimationFrame(watch);
    };
    const begin = () => {
      window.removeEventListener('gamepadconnected', begin);
      requestAnimationFrame(watch);
    };
    if ([...navigator.getGamepads()].some(Boolean)) begin();
    else window.addEventListener('gamepadconnected', begin);
  }
  applyPose(views[active]);
  updateControls();
  new ResizeObserver(resize).observe(sceneHost);
  resize();
}

start();
