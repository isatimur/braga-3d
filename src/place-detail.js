import * as THREE from 'three';
import { S } from './geo.js';
import { Kit } from './models/kit.js';
import { carvedFigure } from './models/carved-figure.js';
import { CLUMP_FLOATS, createSiteMask, plantGrove } from './grove.js';
import { createRoofShutters } from './roof-shutter.js';
import { createBloom } from './place-bloom.js';
import { metresToBox, metresToOutline } from './subject-distance.js';

export const PLACES = {
  'bom-jesus': () => import('./places/bom-jesus.js'),
  'se-braga': () => import('./places/se-braga.js'),
  'termas-romanas': () => import('./places/termas-romanas.js'),
  'fonte-idolo': () => import('./places/fonte-idolo.js'),
  'torre-menagem': () => import('./places/torre-menagem.js'),
  'santa-barbara': () => import('./places/santa-barbara.js'),
  'avenida-central': () => import('./places/avenida-central.js'),
  'praca-republica': () => import('./places/praca-republica.js'),
};
const WOODED = new Set(['bom-jesus']);

const WOODS_M = { show: 1200, hide: 1600 };
const CARVING_M = { show: 140, hide: 200 };
const SWITCH_SHARE = 0.8;
const CARVING_MS_PER_FRAME = 5;
const MASK_CELL_M = 1;
const ROAD_VERGE_M = { primary: 14, secondary: 10, minor: 7, rail: 8, water: 8 };

export function toWorldGeometry(geometry, { ex, ez }) {
  const basis = new THREE.Matrix4().set(
    ex.x * S, 0, ez.x * S, 0,
    0, S, 0, 0,
    ex.z * S, 0, ez.z * S, 0,
    0, 0, 0, 1,
  );
  geometry.applyMatrix4(basis);
  geometry.computeBoundingSphere();
  return geometry;
}

export function createNearestSlot({ items, range, metresTo, metresFrom = metresTo, open }) {
  const failed = new Set();
  let current = null;
  let opening = false;

  function leave() {
    current?.close();
    current = null;
  }

  async function enter(item) {
    opening = true;
    try {
      const { close, isStale } = await open(item);
      leave();
      current = { item, close, isStale };
    } catch (error) {
      console.warn(`[braga] close detail of ${item.data.id} off`, error);
      failed.add(item);
    } finally {
      opening = false;
    }
  }

  return {
    get shown() { return current?.item.data.id ?? null; },
    update(eye, focus = eye) {
      if (opening) return null;
      if (current && metresTo(current.item, eye) > range.hide) leave();
      let nearest = null;
      let best = current ? metresFrom(current.item, focus) * SWITCH_SHARE : Infinity;
      for (const item of items) {
        if (!item.ready || item === current?.item) continue;
        const away = metresTo(item, eye);
        if (away > range.hide) failed.delete(item);
        if (failed.has(item) || away >= range.show) continue;
        const metres = metresFrom(item, focus);
        if (metres < best) {
          best = metres;
          nearest = item;
        }
      }
      if (nearest) return enter(nearest);
      return current?.isStale?.() && !failed.has(current.item) ? enter(current.item) : null;
    },
  };
}

function siteMask({ item, grove, centre, radius, buildings, roads, project }) {
  const { frame, pivot } = item.fit;
  const mask = createSiteMask({ x0: centre.x - radius, z0: centre.z - radius, x1: centre.x + radius, z1: centre.z + radius }, MASK_CELL_M * S);
  const { geometry } = item.fit;
  mask.stampModel(geometry.attributes.position.array, geometry.index?.array ?? null, pivot);
  const nearCentre = (points) => points.some((p) => Math.hypot(p.x - centre.x, p.z - centre.z) < radius * 1.5);
  for (const ring of buildings) if (nearCentre(ring)) mask.stampPolygon(ring, 1.5 * S);
  for (const road of roads) {
    const verge = ROAD_VERGE_M[road.kind];
    if (!verge || !Array.isArray(road.pts)) continue;
    const line = road.pts.map((q) => project(q[0], q[1]));
    if (nearCentre(line)) mask.stampLine(line, verge * S);
  }
  for (const { points, widthM } of grove.openings ?? []) {
    mask.stampLine(points.map(([x, z]) => {
      const [wx, wz] = frame.toWorldM(x, z);
      return { x: wx * S, z: wz * S };
    }), widthM * S);
  }
  return mask;
}

export function growGrove({ item, grove, woods, buildings, roads, project, heightAt, cap }) {
  const toWorld = (at) => {
    const [x, z] = item.fit.frame.toWorldM(...at);
    return { x: x * S, z: z * S };
  };
  const centre = toWorld(grove.centre);
  const radius = grove.radiusM * S;
  const mask = siteMask({ item, grove, centre, radius, buildings, roads, project });
  const plant = (areas, room) => plantGrove({
    mask,
    woods: areas,
    centre,
    radius,
    spacing: grove.spacingM * S,
    cap: room,
    species: grove.species,
    heightAt,
    seed: grove.seed,
    unitsPerMetre: S,
  });
  const gardens = (grove.gardens ?? []).map((ring) => ring.map(toWorld));
  const parkTrees = plant(gardens.map((ring) => [ring]), cap);
  for (const ring of gardens) mask.stampPolygon(ring);
  const wood = plant(woods, cap - parkTrees.length / CLUMP_FLOATS);
  const trees = new Float32Array(parkTrees.length + wood.length);
  trees.set(parkTrees);
  trees.set(wood, parkTrees.length);
  return trees;
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

export async function carveDetail({ figures = [], carvings = [] }, { sides, carvers = {}, pause = nextFrame }) {
  const kit = new Kit(figures.length);
  const jobs = [
    ...figures.map((figure, seed) => () => carvedFigure(kit, figure, { sides, seed })),
    ...carvings.map(({ kind, data, matrix }) => () => {
      kit.stack.push(matrix);
      carvers[kind](kit, data);
      kit.pop();
    }),
  ];
  let started = performance.now();
  for (const job of jobs) {
    job();
    if (performance.now() - started < CARVING_MS_PER_FRAME) continue;
    await pause();
    started = performance.now();
  }
  return kit.build();
}

export function createPlaceDetails({ items, material, nature, heightAt, project, buildings, roads, lite, reducedMotion, debug }) {
  const roofs = createRoofShutters({ items, reducedMotion });
  const state = (debug.places = { woods: null, trees: 0, carving: null, tris: 0 });
  const carvingsOf = ({ fit: { geometry: { userData: { carvings = [] } } } }) => (lite ? carvings.filter(({ data }) => data.onPhones) : carvings);
  const hasDetail = (item) => Boolean(item.fit.geometry.userData.figures?.length || carvingsOf(item).length);

  const woods = createNearestSlot({
    items: items.filter((item) => WOODED.has(item.data.id)),
    range: WOODS_M,
    metresTo: metresToBox,
    async open(item) {
      const { grove } = await PLACES[item.data.id]();
      const trees = growGrove({ item, grove, woods: nature.woods, buildings, roads, project, heightAt, cap: nature.placeCap });
      nature.setPlaceTrees([trees]);
      Object.assign(state, { woods: item.data.id, trees: trees.length / CLUMP_FLOATS });
      return {
        close() {
          nature.setPlaceTrees([]);
          Object.assign(state, { woods: null, trees: 0 });
        },
      };
    },
  });

  let flowering = null;
  let latest = null;
  const carving = createNearestSlot({
    items: items.filter((item) => !item.ready || hasDetail(item)),
    range: CARVING_M,
    metresTo: metresToBox,
    metresFrom: metresToOutline,
    async open(item) {
      if (!hasDetail(item)) return { close() {} };
      const { figures } = item.fit.geometry.userData;
      const { carvers, look } = PLACES[item.data.id] ? await PLACES[item.data.id]() : {};
      const carvedLook = look?.();
      const carved = await carveDetail({ figures, carvings: carvingsOf(item) }, { sides: lite ? 9 : 18, carvers });
      const { pieces = [] } = carved.userData;
      const [body, ...growing] = [{ name: 'carving', geometry: carved }, ...pieces].map(({ name, data, geometry }) => {
        toWorldGeometry(geometry, item.fit.frame);
        geometry.setAttribute('aLid', new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count).fill(item.index), 1));
        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = `${name}-${item.data.id}`;
        mesh.receiveShadow = true;
        Object.assign(mesh.userData, data);
        return mesh;
      });
      const awake = flowering?.item === item && flowering.bloom.started;
      const bloom = growing.length ? createBloom({ meshes: growing, reducedMotion, awake }) : null;
      const shown = [body, ...growing];
      item.meshes[0].add(...shown);
      flowering = bloom && { item, bloom, centre: growing[0].geometry.boundingSphere.center.clone().add(item.meshes[0].position) };
      Object.assign(state, { carving: item.data.id, tris: shown.reduce((sum, { geometry }) => sum + geometry.attributes.position.count / 3, 0) });
      latest = shown;
      return {
        isStale: () => !lite && look?.() !== carvedLook,
        close() {
          for (const mesh of shown) {
            mesh.removeFromParent();
            mesh.geometry.dispose();
          }
          if (latest !== shown) return;
          latest = null;
          flowering = null;
          Object.assign(state, { carving: null, tris: 0 });
        },
      };
    },
  });

  return {
    update(eye, dt, walking, focus = eye) {
      woods.update(eye);
      carving.update(eye, focus);
      flowering?.bloom.update(eye.distanceTo(flowering.centre) / S, dt, walking);
      roofs.update(eye, dt, walking);
    },
  };
}
