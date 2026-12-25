import * as THREE from 'three';
import { beam as makeBeam } from './beam.js';
import { crashed, createRun, createStreets, CUSTOMERS, DELIVER_M, EMBER_REACH_M, GAME, heatBar, nearestOf, SELLER } from './castanhas-core.js';
import { arrowMesh, crateMesh, emberCloud, tiltToCamera } from './castanhas-props.js';
import { METRES_PER_UNIT } from './geo.js';
import { text } from './locals-talk.js';
import { RIDES } from './rides-core.js';
import { medalOf, MEDALS } from './scores-core.js';

const M = 1 / METRES_PER_UNIT;
const FIRST_RIDE = 'ebike';
const START_M = 3.2;
const START_SEARCH_M = 8;
const BEAM = { color: 0xff9a3c, radiusM: 1.8, heightM: 60 };
const ARROW_M = 2.3;
const ARROW_GONE_M = 9;
const ARROW_TURN = 9;
const ROAD_STEP_M = 0.8;
const ROAD_HALF_M = 0.7;
const ROAD_WIDENS = 0.3;
const WAY_EVERY_S = 0.12;
const ROW_S = 4;
const EMBER_COLOR = 0xffb066;
const SAY = { priority: 3, ms: 2400 };

export function createDelivery({ scene, camera, project, ways, walk, hud, rides, locals, lines, sound, vfx, reducedMotion = false, tell = () => {} }) {
  const group = new THREE.Group();
  group.name = 'castanhas';
  group.visible = false;
  const arrow = arrowMesh();
  const crate = crateMesh(CUSTOMERS.length);
  const flat = ([lat, lon]) => { const { x, z } = project(lat, lon); return [x, z]; };
  const streets = createStreets(Object.fromEntries(Object.entries(ways).map(([id, way]) => [id, way.map(flat)])), M);
  const embers = emberCloud(streets.embers([SELLER, ...CUSTOMERS].map((id) => locals().places().find((place) => place.id === id))).map(({ x, z }) => ({ x, y: walk.standAt(x, z).y, z })));
  const beams = new Map(CUSTOMERS.map((id) => [id, makeBeam(BEAM.color, BEAM.radiusM, BEAM.heightM)]));
  group.add(arrow, embers.mesh, ...beams.values());
  scene.add(group);
  let run = null, way = null, wayAt = 0, speed = 0, row = 0, rowAt = 0, heading = 0, starting = false, disposed = false;

  const openRoad = (from, to, narrow = false) => {
    const dx = to.x - from.x, dz = to.z - from.z, long = Math.hypot(dx, dz) || 1, steps = Math.ceil(long / (ROAD_STEP_M * M));
    for (let n = 1; n < steps; n++) {
      const x = from.x + (dx * n) / steps, z = from.z + (dz * n) / steps;
      const half = narrow ? 0 : Math.min(ROAD_HALF_M, n * ROAD_STEP_M * ROAD_WIDENS) * M;
      if (!walk.free(x + (dz / long) * half, z - (dx / long) * half) || !walk.free(x - (dz / long) * half, z + (dx / long) * half)) return false;
    }
    return true;
  };
  const placeOf = (id) => locals().places().find((place) => place.id === id);
  const waiting = () => run.state.left.map(placeOf);
  const status = () => text(lines.status, { heat: heatBar(run.state.heat), left: run.state.left.length, n: run.state.points });

  function clear() {
    run = null;
    group.visible = false;
    crate.group.removeFromParent();
    rides.showSpeed(true);
    hud.objective.clear(GAME);
    hud.status(GAME, null);
  }

  function finish() {
    const { points, left, heat } = run.state;
    clear();
    if (!points) {
      hud.banner(text(heat ? lines.some : lines.cold), text(lines.again), { s: 3, kind: 'fail' });
      sound.miss();
      return;
    }
    const medal = medalOf(GAME, points);
    const stars = '★'.repeat(MEDALS.indexOf(medal) + 1).padEnd(MEDALS.length, '☆');
    hud.banner(text(left.length ? lines.some : lines.all), `${stars} ${text(lines.points, { n: points })}`, { s: 3.6, kind: medal ? 'win' : 'fail' });
    if (medal) sound.party();
    else sound.miss();
    tell(GAME, points);
  }

  async function start() {
    if (starting || !walk.active) return false;
    starting = true;
    try {
      locals().goHome();
      const seller = placeOf(SELLER);
      const known = RIDES.some(({ id }) => id === walk.riding?.kind);
      const kind = known ? walk.riding.kind : FIRST_RIDE;
      if (run) clear();
      if (walk.riding) walk.dismount();
      if (walk.seated) walk.standUp();
      const spot = walk.freeNear(seller.x - Math.sin(seller.turn) * START_M * M, seller.z - Math.cos(seller.turn) * START_M * M, START_SEARCH_M);
      if (!spot || !walk.teleport(spot.x, spot.z)) return false;
      const { ahead } = streets.guide(spot, CUSTOMERS.map(placeOf), openRoad);
      heading = Math.atan2(ahead.x - spot.x, spot.z - ahead.z);
      walk.turn(heading, 0);
      if ((await rides.take(kind)) !== 'riding' || disposed) return false;
      begin();
      return true;
    } finally {
      starting = false;
    }
  }

  function begin() {
    run = createRun();
    way = null;
    speed = row = rowAt = wayAt = 0;
    group.visible = true;
    embers.light();
    crate.fill(CUSTOMERS.length);
    crate.putOn(walk.rideMesh, walk.riding.kind);
    rides.showSpeed(false);
    hud.objective.set({ id: GAME, kind: 'mission', text: text(lines.help), order: -1 });
    hud.banner(text(lines.go), text(lines.goal), { s: 2.4 });
    locals().tellAloud(SELLER, lines.send);
    for (const [id, column] of beams) {
      const { x, z } = placeOf(id);
      column.position.set(x, walk.standAt(x, z).y, z);
      column.visible = true;
    }
  }

  function handOver({ id, name }) {
    const given = run.deliver(id);
    beams.get(id).visible = false;
    crate.fill(run.state.left.length);
    locals().tellAloud(id, lines.thanks[id], BEAM.color);
    hud.say(`+${given}  ${text(name)}: ${text(lines.thanks[id])}`, SAY);
    sound.win();
  }

  function pointArrow(dt, { ahead, place }) {
    const { x, z, yaw } = walk.position;
    const turn = Math.atan2(ahead.x - x, z - ahead.z);
    heading += Math.atan2(Math.sin(turn - heading), Math.cos(turn - heading)) * Math.min(1, dt * ARROW_TURN);
    const bob = reducedMotion ? 0 : Math.sin(run.state.time * 5) * 0.08;
    arrow.position.set(x + Math.sin(yaw) * 0.6 * M, walk.standAt(x, z).y + (ARROW_M + bob) * M, z - Math.cos(yaw) * 0.6 * M);
    tiltToCamera(arrow, camera, heading);
    arrow.visible = Math.hypot(place.x - x, place.z - z) > ARROW_GONE_M * M;
  }

  function pickEmber() {
    const taken = embers.take(walk.position, EMBER_REACH_M * M);
    if (!taken || !run.warm()) return;
    row = run.state.time - rowAt < ROW_S ? row + 1 : 1;
    rowAt = run.state.time;
    sound.ember(row);
    vfx.burst(taken.x, taken.y + 0.8 * M, taken.z, { count: reducedMotion ? 0 : 6, color: EMBER_COLOR });
  }

  function update(dt) {
    if (!run) return;
    if (!walk.active) {
      clear();
      return;
    }
    if (!walk.riding) {
      finish();
      return;
    }
    if (crate.group.parent !== walk.rideMesh) crate.putOn(walk.rideMesh, walk.riding.kind);
    const now = walk.riding.speedKmh;
    if (run.state.time > 0 || Math.abs(now) > 1) run.step(dt);
    if (crashed(speed, now) && run.spill()) {
      hud.say(text(lines.spill), SAY);
      const { x, z } = walk.position;
      vfx.burst(x, walk.standAt(x, z).y + M, z, { count: reducedMotion ? 0 : 24, color: 0xb9764a });
    }
    speed = now;
    pickEmber();
    const near = nearestOf(waiting(), walk.position);
    if (near && near.away < DELIVER_M * M) handOver(near.place);
    if (run.state.over) {
      finish();
      return;
    }
    if (!way || !run.state.left.includes(way.place.id) || run.state.time - wayAt > WAY_EVERY_S) {
      way = streets.guide(walk.position, waiting(), openRoad, way?.place.id);
      wayAt = run.state.time;
    }
    pointArrow(dt, way);
    if (!reducedMotion) embers.glow(dt);
    if (!reducedMotion) for (const column of beams.values()) column.material.uniforms.uTime.value += dt;
    hud.status(GAME, status(), { first: true });
  }

  return {
    start,
    update,
    dispose() {
      disposed = true;
      if (run) clear();
      scene.remove(group);
      for (const root of [group, crate.group]) root.traverse((node) => { node.geometry?.dispose(); node.material?.dispose(); });
    },
    get state() {
      return run ? { ...run.state, left: [...run.state.left], next: way && { id: way.place.id, ...way.ahead } } : null;
    },
  };
}
