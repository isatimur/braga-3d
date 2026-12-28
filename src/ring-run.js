import * as THREE from 'three';
import { beam as makeBeam } from './beam.js';
import { createGameAudio } from './game-audio.js';
import { createGameVfx } from './game-vfx.js';
import { METRES_PER_UNIT } from './geo.js';
import { createTrial, GAME, gapText, GHOST_KEY, ghostAt, keepFaster, LOST_M, PASS_M, readGhost, RING_ROUTE } from './ring-run-core.js';
import { medalOf, MEDALS } from './scores-core.js';

const M = 1 / METRES_PER_UNIT;
const RING_RADIUS_M = 1.7;
const RING_TUBE_M = 0.14;
const RING_UP_M = 1.9;
const START_BACK_M = 7;
const START_SEARCH_M = 10;
const RING_FREE_SEARCH_M = 6;
const NEXT_COLOR = 0xffc43d;
const LATER_COLOR = 0x7fd3ff;
const FINISH_COLOR = 0x6fe39a;
const GHOST_COLOR = 0x9fe8ff;
const GHOST_OPACITY = 0.42;
const BOB = 1.6;
const BOB_M = 0.12;
const PULSE = 6;
const SAY = { priority: 3, ms: 2200 };
const FINISH_BEAM = { radiusM: 2.2, heightM: 55 };

const text = (line, language, vars = {}) => (line[language] ?? line.en).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
const seconds = (s) => s.toFixed(1);

function ringMesh(color) {
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, fog: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(RING_RADIUS_M * M, RING_TUBE_M * M, 12, 48), mat);
  ring.renderOrder = 20;
  return ring;
}

function ghostFigure() {
  const mat = new THREE.MeshBasicMaterial({ color: GHOST_COLOR, transparent: true, opacity: GHOST_OPACITY, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const figure = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24 * M, 0.95 * M, 4, 10), mat);
  body.position.y = 0.85 * M;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17 * M, 12, 10), mat);
  head.position.y = 1.62 * M;
  figure.add(body, head);
  figure.name = 'aneis-ghost';
  return figure;
}

function readStoredGhost(count) {
  try {
    return readGhost(globalThis.localStorage.getItem(GHOST_KEY), count);
  } catch {
    return null;
  }
}

function storeGhost(ghost) {
  try {
    globalThis.localStorage.setItem(GHOST_KEY, JSON.stringify(ghost));
  } catch {
    return false;
  }
  return true;
}

export function createRingRun({ scene, project, walk, hud, lines, language, reducedMotion = false, tell = () => {} }) {
  const group = new THREE.Group();
  group.name = 'aneis';
  group.visible = false;
  scene.add(group);
  const audio = createGameAudio();
  const vfx = createGameVfx({ scene: group, scale: M });
  const say = (line, vars) => text(line, language, vars);
  const play = (sound) => {
    audio.setMuted(!!walk.audio?.sfxMuted);
    audio.resume();
    sound();
  };

  const rings = RING_ROUTE.map(([lat, lon], index) => {
    const { x, z } = project(lat, lon);
    return { x, z, homeX: x, homeZ: z, index };
  });
  rings.forEach((ring, index) => {
    const from = rings[Math.max(0, index - 1)], to = rings[Math.min(rings.length - 1, index + 1)];
    ring.facing = Math.atan2(to.x - from.x, to.z - from.z);
    ring.mesh = ringMesh(index === rings.length - 1 ? FINISH_COLOR : LATER_COLOR);
    group.add(ring.mesh);
  });
  const finishBeam = makeBeam(FINISH_COLOR, FINISH_BEAM.radiusM, FINISH_BEAM.heightM);
  const ghostMesh = ghostFigure();
  group.add(finishBeam, ghostMesh);

  let trial = null, ghost = null, spin = 0, factTimer = 0;

  function dropFact() {
    clearTimeout(factTimer);
    factTimer = 0;
  }

  function fitRing(ring) {
    const open = walk.free(ring.homeX, ring.homeZ) ? null : walk.freeNear(ring.homeX, ring.homeZ, RING_FREE_SEARCH_M);
    ring.x = open?.x ?? ring.homeX;
    ring.z = open?.z ?? ring.homeZ;
    ring.y = walk.standAt(ring.x, ring.z).y + RING_UP_M * M;
    ring.mesh.position.set(ring.x, ring.y, ring.z);
    if (ring.index === rings.length - 1) finishBeam.position.set(ring.x, ring.y - RING_UP_M * M, ring.z);
  }

  function placeRings() {
    for (const ring of rings) {
      fitRing(ring);
      ring.mesh.rotation.set(0, ring.facing, 0);
      ring.mesh.visible = true;
      ring.mesh.scale.setScalar(1);
    }
  }

  function paintRings() {
    for (const ring of rings) {
      if (ring.index < trial.state.next) continue;
      const next = ring.index === trial.state.next;
      const resting = ring.index === rings.length - 1 ? FINISH_COLOR : LATER_COLOR;
      ring.mesh.material.color.setHex(next ? NEXT_COLOR : resting);
      ring.mesh.material.opacity = next ? 0.95 : 0.45;
    }
  }

  function clear() {
    trial = null;
    for (const ring of rings) ring.mesh.visible = false;
    finishBeam.visible = false;
    ghostMesh.visible = false;
    hud.objective.clear(GAME);
    hud.status(GAME, null);
  }

  function start() {
    if (!walk.active) return false;
    dropFact();
    if (walk.riding) walk.dismount();
    if (walk.seated) walk.standUp();
    const [first, second] = rings;
    const back = Math.hypot(second.x - first.x, second.z - first.z) || 1;
    const spot = walk.freeNear(first.x - ((second.x - first.x) / back) * START_BACK_M * M, first.z - ((second.z - first.z) / back) * START_BACK_M * M, START_SEARCH_M);
    if (!spot || !walk.teleport(spot.x, spot.z)) return false;
    walk.turn(Math.atan2(first.x - spot.x, spot.z - first.z), 0);
    ghost = readStoredGhost(rings.length);
    trial = createTrial(rings, { ghost });
    placeRings();
    paintRings();
    group.visible = true;
    ghostMesh.visible = false;
    finishBeam.visible = true;
    hud.objective.set({ id: GAME, kind: 'mission', text: say(lines.help), order: -1 });
    hud.banner(say(lines.ready), say(lines.goal), { s: 3 });
    if (ghost) hud.say(say(lines.ghost, { time: seconds(ghost.time) }), SAY);
    hud.status(GAME, say(lines.status, { time: seconds(0), n: 1, total: rings.length }), { first: true });
    return true;
  }

  function passRing(passed) {
    const ring = rings[passed.index];
    ring.mesh.visible = false;
    vfx.burst(ring.x, ring.y, ring.z, { count: reducedMotion ? 0 : 40, color: passed.last ? FINISH_COLOR : NEXT_COLOR, spread: 10, up: 8 });
    play(() => audio.ring(passed.index + 1));
    if (passed.index === 0) hud.banner(say(lines.go), '', { s: 1.1 });
    else if (passed.gap !== null && !passed.last) hud.say(say(lines.gap, { gap: gapText(passed.gap) }), SAY);
    if (!passed.last) fitRing(rings[passed.index + 1]);
    paintRings();
  }

  function finish() {
    const time = trial.result();
    const better = keepFaster(ghost, trial);
    if (better) storeGhost(better);
    const medal = medalOf(GAME, time);
    const stars = '★'.repeat(MEDALS.indexOf(medal) + 1).padEnd(MEDALS.length, '☆');
    const head = better && ghost ? say(lines.record, { time: seconds(time) }) : say(lines.done);
    hud.banner(head, `${stars} ${say(lines.time, { time: seconds(time) })}`, { s: 4, kind: medal ? 'win' : 'fail' });
    const { x, z } = walk.position;
    const y = walk.standAt(x, z).y;
    if (!reducedMotion) for (const color of [0xf2c14e, 0xe3001b, 0x6fcf97, 0x7fd3ff]) vfx.burst(x, y + 2.2 * M, z, { count: 50, color });
    play(() => audio.complete());
    if (medal) play(() => audio.medal(medal));
    dropFact();
    factTimer = setTimeout(() => {
      factTimer = 0;
      if (walk.active) hud.say(say(lines.fact), { priority: 2, ms: 7000 });
    }, 4200);
    tell(GAME, time);
    clear();
  }

  function lose() {
    hud.banner(say(lines.lost), say(lines.again), { s: 3, kind: 'fail' });
    play(() => audio.nudge());
    clear();
  }

  function moveGhost() {
    if (!ghost || !trial.state.started) return;
    const at = ghostAt(ghost, trial.state.time);
    ghostMesh.visible = !!at && !at.done;
    if (!ghostMesh.visible) return;
    ghostMesh.position.set(at.x, walk.standAt(at.x, at.z).y, at.z);
    ghostMesh.rotation.y = -at.yaw;
  }

  function animate(dt) {
    vfx.update(dt);
    if (reducedMotion || !trial) return;
    spin += dt;
    const next = rings[trial.state.next];
    if (next) next.mesh.scale.setScalar(1 + Math.sin(spin * PULSE) * 0.06);
    for (const ring of rings) if (ring.index > trial.state.next) ring.mesh.position.y = ring.y + Math.sin(spin * BOB + ring.index) * BOB_M * M;
    finishBeam.material.uniforms.uTime.value += dt;
  }

  function update(dt) {
    if (!group.visible && !trial) return;
    animate(dt);
    if (!trial) {
      group.visible = vfx.points.visible;
      return;
    }
    if (!walk.active) {
      clear();
      return;
    }
    const { x, z } = walk.position;
    if (!trial.state.started && (walk.riding || Math.hypot(rings[0].x - x, rings[0].z - z) > LOST_M * M)) {
      clear();
      return;
    }
    trial.step(dt, x, z);
    const passed = trial.pass(x, z, PASS_M * M);
    if (passed) passRing(passed);
    if (trial.state.over === 'finish') {
      finish();
      return;
    }
    if (trial.lost(x, z, LOST_M * M) || walk.riding) {
      lose();
      return;
    }
    moveGhost();
    hud.status(GAME, say(lines.status, { time: seconds(trial.state.time), n: trial.state.next + 1, total: rings.length }), { first: true });
  }

  return {
    start,
    update,
    dispose() {
      dropFact();
      if (trial) clear();
      scene.remove(group);
      group.traverse((node) => { node.geometry?.dispose(); node.material?.dispose(); });
    },
    get state() {
      return trial ? { ...trial.state, trail: undefined, ghost: ghost?.time ?? null, rings: rings.map(({ x, z }) => ({ x, z })) } : null;
    },
  };
}
