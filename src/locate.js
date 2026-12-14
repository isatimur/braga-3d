// "You are here": a button that shows the visitor's position on the map.
// Privacy: the position is read only after a tap, used in memory to place one
// marker, and dropped when the marker goes. It is not stored, not logged and
// not sent. The one product event, locate_used, carries inside/outside only.
// Rules and texts: locate-core.js. Walk mode: not offered (the button hides
// with the header, and "start walking here" needs the walkable-area test).
import * as THREE from 'three';
import { S } from './geo.js';
import { areaOf, isInside, kmFromCentre, ringRadius, step, OFF, watching, text, distanceMessage } from './locate-core.js';

const BLUE = 0x2f7df6;
const FLY_DIST = 45; // world units (180 m) from the point, like a landmark framing
const FLY_ELEV = 0.95;
const PIN = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="2.4" /><circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" stroke-width="1.4" /></svg>';

export function installLocate({ scene, camera, rig, project, heightAt, city, origin, toast, lang, emit, geolocation = globalThis.navigator?.geolocation }) {
  const bbox = areaOf(city);
  let state = OFF;
  let watchId = null;
  let marker = null;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'hbtn locate-btn';
  btn.id = 'locate-btn';
  btn.setAttribute('aria-pressed', 'false');
  btn.setAttribute('aria-label', text('aria', lang));
  btn.title = text('aria', lang);
  btn.innerHTML = PIN; // static icon markup only
  const label = document.createElement('span');
  label.className = 'hbtn-label';
  label.textContent = text('label', lang);
  btn.append(label);
  // next to the cinema button; phone-v2 moves it into the right column
  const modes = document.querySelector('.modes');
  if (modes) modes.append(btn);
  else document.querySelector('.topbar')?.append(btn);

  function buildMarker() {
    const g = new THREE.Group();
    const mat = (o) => new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, ...o });
    const flat = (geo, m) => { const mesh = new THREE.Mesh(geo, m); mesh.rotation.x = -Math.PI / 2; mesh.renderOrder = 999; mesh.frustumCulled = false; return mesh; };
    const dot = flat(new THREE.CircleGeometry(1, 32), mat({ opacity: 1 }));
    dot.scale.setScalar(0.9);
    const white = flat(new THREE.RingGeometry(0.9, 1.25, 32), mat({ color: 0xffffff, opacity: 1 }));
    const accuracy = flat(new THREE.CircleGeometry(1, 64), mat({ opacity: 0.14 }));
    const accuracyEdge = flat(new THREE.RingGeometry(0.97, 1, 64), mat({ opacity: 0.6 }));
    const pulse = flat(new THREE.RingGeometry(0.9, 1, 32), mat({ opacity: 0.5 }));
    // the pulse grows and fades about once a second; the clock is the page's
    pulse.onBeforeRender = () => {
      const k = (performance.now() % 1400) / 1400;
      pulse.scale.setScalar(1.2 + k * 3.2);
      pulse.material.opacity = 0.55 * (1 - k);
    };
    g.add(accuracy, accuracyEdge, pulse, white, dot);
    g.userData = { accuracy, accuracyEdge };
    g.position.y = 0.4; // a little above the ground; depthTest is off anyway
    const root = new THREE.Group();
    root.add(g);
    root.userData.inner = g;
    return root;
  }

  function place(lat, lon, accuracyM, fly) {
    const p = project(lat, lon);
    const y = heightAt(p.x, p.z);
    if (!marker) { marker = buildMarker(); scene.add(marker); }
    marker.position.set(p.x, y, p.z);
    const r = ringRadius(accuracyM, S);
    const { accuracy, accuracyEdge } = marker.userData.inner.userData;
    accuracy.scale.setScalar(r);
    accuracyEdge.scale.setScalar(r);
    // never fly the camera while a walk, cinema or story owns it
    const cl = document.body?.classList;
    if (fly && !cl?.contains('is-walk') && !cl?.contains('is-cinema')) {
      const tgt = new THREE.Vector3(p.x, y, p.z);
      const dir = new THREE.Vector3().subVectors(camera.position, rig.controls.target).setY(0);
      if (dir.lengthSq() < 1) dir.set(0, 0, 1);
      dir.normalize();
      const dist = Math.max(FLY_DIST, r * 2.2); // a wide ring still fits
      const pos = tgt.clone().addScaledVector(dir, Math.cos(FLY_ELEV) * dist);
      pos.y += Math.sin(FLY_ELEV) * dist;
      rig.flyTo(pos, tgt, 1.4);
    }
  }

  function clearMarker() {
    if (!marker) return;
    scene.remove(marker);
    marker.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    marker = null;
  }

  function stopWatch() {
    if (watchId !== null) geolocation?.clearWatch(watchId);
    watchId = null;
  }

  function apply(next) {
    const before = state;
    state = next;
    if (!watching(state)) stopWatch();
    if (state.phase !== 'on') clearMarker();
    btn.setAttribute('aria-pressed', String(state.phase === 'on' || state.phase === 'locating'));
    btn.classList.toggle('is-on', state.phase === 'on');
    btn.classList.toggle('is-busy', state.phase === 'locating');
    if (state.phase === 'outside') toast(distanceMessage(state.km, city, lang), 5000);
    if (state.phase === 'error') toast(text(state.kind, lang), 5000);
    return before;
  }

  function onFix(pos) {
    if (state.phase === 'off') return; // a late answer after the visitor turned it off
    const { latitude: lat, longitude: lon, accuracy } = pos.coords;
    const inside = isInside(lat, lon, bbox);
    const first = state.phase === 'locating';
    apply(step(state, { type: 'fix', inside, km: kmFromCentre(lat, lon, origin) }));
    // one event per tap that got a first fix; no coordinates in it
    if (first) emit?.('locate_used', { type: inside ? 'inside' : 'outside' });
    if (state.phase === 'on') place(lat, lon, accuracy, first);
  }

  function onError(err) {
    apply(step(state, { type: 'error', code: err?.code }));
  }

  function startWatch() {
    watchId = geolocation.watchPosition(onFix, onError, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
  }

  btn.addEventListener('click', () => {
    const next = step(state, { type: 'tap' });
    apply(next);
    if (next.phase !== 'locating') return;
    if (!geolocation) { onError({ code: 2 }); return; }
    startWatch();
  });

  // a hidden page stops the watch (battery); it resumes when the page is back
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopWatch();
    else if (watching(state) && watchId === null && geolocation) startWatch();
  });

  // Walk, cinema and story take over the screen and hide the button: turn it off.
  function stop() {
    apply(OFF);
  }

  return { button: btn, stop, get state() { return state; }, get marker() { return marker; } };
}
