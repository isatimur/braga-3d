// Seasonal dressing in the scene (docs/specs/play-mobile-v3.md, Part `dress`):
// the city wears the festival of the scene date. A lazy chunk behind
// ?play3=dress; it shows no text and needs no HUD. A two-anchor prop (dx2,
// dz2: the market gate) stands on two ground points, each with its own level
// base, blocker and state entry. Once a second it reads the
// scene clock, takes the sets that are on (setsAt), the props that are on
// (onProps) and the sites near the walker (sitesNear: one on `lite`, two
// else). At most one site builds per tick, nearest first, synchronously. A
// site is two merged meshes in the landmarks' material: the body
// (`dress-<site id>`) and the bulbs (`dress-<site id>-lights`), the second
// drawn only while the set's lights are on (D26); a Kit with no parts never
// builds. So a site is 1 draw call by day and 2 at night (1 with no bulb).
// Nothing casts or receives a shadow. Solid props block the walker
// (walk.addBlocker). Outside walk mode the group is hidden and draw is zero.
//
// createDressing({ scene, project, heightAt, material, walk, entries,
//   sceneClock, lite, reducedMotion, debug }) -> { update(dt), state, placement(), dispose() }
import * as THREE from 'three';
import { S } from './geo.js';
import { Kit } from './models/kit.js';
import { assetUrl } from './data.js';
import { setsAt, onProps, lightsOn, litStalls, propAt, anchorsOf, sitesNear, footprintPoints, levelBase } from './dressing-core.js';
import { BUILD, SKIRT } from './dressing-kit.js';
import { givesFestiveLight } from './festive-light.js';

const TICK_S = 1;
const COVER_M = 11; // the radius of the stage drum, which covers a fountain basin (state.covers)
const GROUND_RING_M = 12.5; // where an over_fountain prop reads the paving: clear of the fountain's outer step
const LAT0 = 41.5503; // the origin latitude of Braga (cities/braga.json), the plane of planeM

export async function createDressing({ scene, project, walk, material, entries, sceneClock, lite = false, modelKinds = [] }) {
  const drawnByModel = new Set(modelKinds);
  const res = await fetch(assetUrl('data/dressing.json'));
  if (!res.ok) throw new Error(`dressing.json ${res.status}`);
  const doc = await res.json();
  const group = new THREE.Group();
  group.name = 'dressing';
  group.visible = false;
  scene.add(group);

  let calendar = null; // until the calendar resolves nothing draws, as festas do
  Promise.resolve(entries).then((e) => { calendar = Array.isArray(e) ? e : []; });

  // every site of the doc once: its origin on the scene plane (scene units and metres)
  const placed = new Map();
  for (const set of doc.sets || []) {
    for (const site of set.sites || []) {
      const c = project(site.at[0], site.at[1]);
      placed.set(site.id, { site, set, xm: c.x / S, zm: c.z / S });
    }
  }
  const shown = new Map(); // site id -> { key, set, entry, body, lights, offs: [fn], props: [] }
  // siteAt: the scene-unit point of every site of the data, on or not, so a gate can walk to a site before it shows
  const siteAt = {};
  for (const [id, p] of placed) siteAt[id] = { x: p.xm * S, z: p.zm * S };
  const state = { sets: [], sites: [], siteAt, props: [], blockers: 0, draw: { calls: 0, tris: 0 }, siteTris: {}, covers: [], lit: [], stalls: [], buildMs: 0, lite };
  let clock = TICK_S;

  // a prop's place: scene units, and the turn of the prop about y (its +z along heading + ry)
  function put(site, prop) {
    const c = project(...propAt(site, prop, LAT0));
    return { x: c.x, z: c.z, ry: Math.PI - (((site.heading_deg || 0) + (prop.ry || 0)) * Math.PI) / 180 };
  }
  // the blocker shape of a solid prop, scene units, or null
  function shapeOf(prop, p) {
    if (prop.solid_r > 0) return { x: p.x, z: p.z, r: prop.solid_r * S };
    if (Array.isArray(prop.solid_wd)) return { x: p.x, z: p.z, w: prop.solid_wd[0] * S, d: prop.solid_wd[1] * S, ry: p.ry };
    return null;
  }

  // a Kit as a mesh at the origin in the landmarks' material (the buildWayside pattern); null for an empty Kit
  function mesh(kit, name) {
    if (!kit.parts.length) return null;
    const g = kit.build();
    g.scale(S, S, S);
    g.setAttribute('aLid', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(-1), 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, material);
    m.name = name;
    m.matrixAutoUpdate = false;
    m.userData.tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
    group.add(m);
    return m;
  }

  function build(p, idx, key, entry) {
    const t0 = performance.now();
    const body = new Kit(7), bulbs = new Kit(8);
    const offs = [], props = [];
    for (const i of idx) {
      const prop = p.site.props[i];
      const at = put(p.site, prop);
      // each prop stands on the drawn ground under its footprint, not under
      // one point: a level base at the highest ground, a skirt to the lowest
      const shape = shapeOf(prop, at);
      // a prop over a fountain (over_fountain) reads the paving on a ring outside the whole fountain: the basin,
      // its coping and its outer step stand up to 0.44 m above the paving out to 11.5 m on one side, and the cover
      // (src/fountain-cover.js) takes them away once the stage shows, after this build has read the ground
      const pts = prop.over_fountain
        ? Array.from({ length: 16 }, (_, i) => [at.x + Math.cos((i * Math.PI) / 8) * GROUND_RING_M * S, at.z + Math.sin((i * Math.PI) / 8) * GROUND_RING_M * S])
        : footprintPoints(shape, at);
      const { top: y, dropM } = levelBase(pts.map(([x, z]) => walk.standAt(x, z).y), S);
      let o = { x: at.x / S, y: y / S, z: at.z / S, ry: at.ry };
      const opts = { lite, drop: dropM };
      let b = null; // the second anchor of a two-anchor prop (rule 19): its own ground and skirt
      if (prop.dx2 != null) {
        const c = project(...propAt(p.site, { dx: prop.dx2, dz: prop.dz2 }, LAT0));
        const bAt = { x: c.x, z: c.z, ry: at.ry };
        const bShape = shapeOf(prop, bAt);
        const lb = levelBase(footprintPoints(bShape, bAt).map(([x, z]) => walk.standAt(x, z).y), S);
        b = { at: bAt, shape: bShape, y: lb.top, dropM: lb.dropM };
        // the Kit frame: origin at A, local +x runs A to B, local +z is the front
        o = { x: at.x / S, y: y / S, z: at.z / S, ry: Math.atan2(-(c.z - at.z), c.x - at.x) };
        opts.span = { len: Math.hypot(c.x - at.x, c.z - at.z) / S, dy: (lb.top - y) / S, dropB: lb.dropM };
      }
      body.push(o);
      bulbs.push(o);
      if (!drawnByModel.has(prop.kind)) BUILD[prop.kind](body, bulbs, prop, opts);
      else if (Array.isArray(prop.solid_wd) && dropM > 0) body.box(prop.solid_wd[0], SKIRT + dropM, prop.solid_wd[1], 'wood', 0, -SKIRT - dropM, 0);
      body.pop();
      bulbs.pop();
      props.push({ site: p.site.id, kind: prop.kind, x: at.x, z: at.z, y, dropM, ry: o.ry, coat: prop.coat });
      if (shape) offs.push(walk.addBlocker(shape));
      if (b) {
        props.push({ site: p.site.id, kind: prop.kind, x: b.at.x, z: b.at.z, y: b.y, dropM: b.dropM });
        if (b.shape) offs.push(walk.addBlocker(b.shape));
      }
    }
    shown.set(p.site.id, { key, set: p.set, entry, offs, props, body: mesh(body, `dress-${p.site.id}`), lights: mesh(bulbs, `dress-${p.site.id}-lights`) });
    state.buildMs = +(performance.now() - t0).toFixed(1);
  }

  function drop(id) {
    const one = shown.get(id);
    if (!one) return;
    for (const off of one.offs) off();
    for (const m of [one.body, one.lights]) {
      if (!m) continue;
      group.remove(m);
      m.geometry.dispose();
    }
    shown.delete(id);
  }

  // draw, props, blockers and the site list, from the visible objects
  function count() {
    let calls = 0, tris = 0;
    const siteTris = {};
    const props = [];
    let blockers = 0;
    for (const [id, one] of shown) {
      siteTris[id] = 0;
      for (const m of [one.body, one.lights]) {
        if (!m || !m.visible || !group.visible) continue;
        calls++;
        tris += m.userData.tris;
        siteTris[id] += m.userData.tris;
      }
      props.push(...one.props);
      blockers += one.offs.length;
    }
    state.draw = { calls, tris };
    state.siteTris = siteTris;
    state.sites = [...shown.keys()];
    state.props = props;
    state.blockers = blockers;
    // the discs that cover a fountain basin (the Natal stage, r 11 m): main.js hides the fountain under them
    // the lit props of festive-light.js: main.js warms the night light near them (scene units)
    state.lit = group.visible ? [...shown.values()].filter((one) => one.lights?.visible).flatMap((one) => one.props.filter((p) => givesFestiveLight(p.kind)).map((p) => ({ kind: p.kind, x: p.x, z: p.z }))) : [];
    state.covers = group.visible ? props.filter((p) => p.kind === 'palco-arvore').map((p) => ({ x: p.x, z: p.z, r: COVER_M * S })) : [];
  }

  const propCache = new Map();
  function propPoints(p) {
    let pts = propCache.get(p.site.id);
    if (!pts) {
      pts = (p.site.props || []).filter((prop) => prop.solid_r || prop.solid_wd).map((prop) => {
        const at = put(p.site, prop);
        return { xm: at.x / S, zm: at.z / S };
      });
      propCache.set(p.site.id, pts);
    }
    return pts;
  }

  function tick(focus = null) {
    const clk = sceneClock?.();
    const on = clk && calendar ? setsAt(doc, calendar, clk.ymd) : [];
    state.sets = on.map((x) => x.set.id);
    state.stalls = clk ? litStalls(on, clk.ymd, clk.hour).map(({ site, prop }) => put(site, prop)) : [];
    // the sites with at least one prop that is on at the scene clock
    const live = new Map(); // site id -> { idx, entry }
    for (const { set, entry } of on) {
      for (const site of set.sites || []) {
        const idx = onProps(site, entry, clk.ymd, clk.hour).filter((i) => BUILD[site.props[i].kind]);
        if (idx.length) live.set(site.id, { idx, entry });
      }
    }
    const pos = focus || walk.position;
    const here = { x: pos.x / S, z: pos.z / S };
    const nearestPoint = (p) => {
      let best = p, bestD = Math.hypot(p.xm - here.x, p.zm - here.z);
      for (const pt of propPoints(p)) {
        const d = Math.hypot(pt.xm - here.x, pt.zm - here.z);
        if (d < bestD) { bestD = d; best = pt; }
      }
      return { ...p, xm: best.xm, zm: best.zm };
    };
    const want = sitesNear([...live.keys()].map((id) => nearestPoint(placed.get(id))), here, [...shown.keys()], { max: focus ? (lite ? 2 : 4) : lite ? 1 : 2 });
    const wantIds = new Set(want.map((s) => s.id));
    // (2) leave: a shown site that is out of range or has no prop on is disposed, no limit per tick
    for (const id of [...shown.keys()]) if (!wantIds.has(id)) drop(id);
    // (3) rebuild first: the nearest shown site whose set of on props changed (old meshes go before the new ones)
    // (4) new: only when (3) built nothing, the nearest wanted site that is not shown. At most one build per tick.
    const keyOf = (id) => live.get(id).idx.join();
    const stale = want.find((s) => shown.has(s.id) && shown.get(s.id).key !== keyOf(s.id));
    const next = stale || want.find((s) => !shown.has(s.id));
    if (next) {
      drop(next.id);
      build(placed.get(next.id), live.get(next.id).idx, keyOf(next.id), live.get(next.id).entry);
    }
    for (const [id, one] of shown) if (one.lights) one.lights.visible = lightsOn(one.set.lights, one.entry, clk.ymd, clk.hour);
    count();
  }

  return {
    update(dt, focus = null) {
      if (!walk?.active && !focus) {
        if (group.visible) { group.visible = false; count(); }
        clock = TICK_S;
        return;
      }
      if (!(walk.state?.lanes > 0)) return;
      const wasVisible = group.visible;
      group.visible = true;
      clock += dt;
      if (clock < TICK_S && wasVisible) return;
      if (!walk.active && !walk.prepareGround(focus.x, focus.z)) return;
      clock = 0;
      tick(walk.active ? null : focus);
    },
    state,
    // tests only: the solid props of every site of every set, on or not, in
    // scene units, with no mesh built (the placement gate of the spec)
    placement() {
      const out = [];
      for (const set of doc.sets || []) {
        for (const site of set.sites || []) {
          for (const prop of site.props || []) {
            for (const a of anchorsOf(prop)) {
              const at = put(site, { ...prop, dx: a.dx, dz: a.dz });
              const shape = shapeOf(prop, at);
              if (!shape) continue;
              out.push({ site: site.id, kind: prop.kind, x: shape.x, z: shape.z, r: shape.r ?? null, w: shape.w ?? null, d: shape.d ?? null, ry: at.ry, overFountain: !!prop.over_fountain });
            }
          }
        }
      }
      return out;
    },
    dispose() {
      for (const id of [...shown.keys()]) drop(id);
      scene.remove(group);
    },
  };
}
