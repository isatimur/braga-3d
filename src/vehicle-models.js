// The street vehicles as small textured models (assets/vehicles/, made from
// text-to-3D meshes by scripts/optimise-vehicle.py; sources in
// data/CREDITS.md). Each file is one mesh with one colour map, in metres,
// standing on y = 0, front to +z. A bike's origin is under its saddle.
//
// The models load after the map is up: the traffic (life.js) draws its boxes
// and the cyclists (people.js) their plain bike until a model has arrived.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { S } from './geo.js';
import { anisotropy } from './aniso.js';
import { netProfile } from './net-adapt.js';

const DIR = 'assets/vehicles/';
export const VEHICLE_FILES = { hatchback: 'hatchback.glb', van: 'van.glb', bicycle: 'bicycle.glb', ebike: 'ebike.glb', cargo: 'cargo-ebike.glb' };

const cache = new Map();
let loader = null;

// -> Promise<{ geometry (world units), map }>; rejects when the file fails
export function loadVehicle(name) {
  let p = cache.get(name);
  if (p) return p;
  loader ||= new GLTFLoader();
  p = loader.loadAsync(DIR + VEHICLE_FILES[name]).then((gltf) => {
    let mesh = null;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (o.isMesh && !mesh) mesh = o;
    });
    if (!mesh) throw new Error(`vehicle ${name}: no mesh`);
    const src = mesh.geometry;
    const geometry = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'uv']) if (src.attributes[k]) geometry.setAttribute(k, src.attributes[k]);
    geometry.setIndex(src.index);
    geometry.applyMatrix4(mesh.matrixWorld);
    geometry.scale(S, S, S);
    geometry.computeBoundingSphere();
    const map = mesh.material.map || null;
    if (map) map.anisotropy = anisotropy(4);
    return { geometry, map };
  });
  cache.set(name, p);
  p.catch(() => cache.delete(name));
  return p;
}

// Bikes under the cyclists: one instanced draw per bike type, at most `cap`
// each. begin() every frame, add() per cyclist, end() uploads. `ready`: the
// models stand in for the plain bike (people.js then hides it).
// A frame colour comes from the map; hue 1 or 2 turns its channels (red to
// blue or green, teal to mustard), so one model gives several bikes.
// lift: how far (metres) the rider of people.js sits above its plain saddle.
export const BIKE_TYPES = [
  { name: 'bicycle', share: 0.5, hues: 3, lift: 0.14 }, // a city bike; blue and green: the same frame repainted
  { name: 'ebike', share: 0.35, hues: 2, lift: 0.07 },
  { name: 'cargo', share: 0.15, hues: 1, lift: 0.22 }, // the wooden box keeps its colour
];
// the rider's hips are this far (metres) behind the rider's origin: the saddle goes there
const SADDLE_BACK = 0.12;

function bikeMaterial(map) {
  const mat = new THREE.MeshLambertMaterial({ map, color: 0xffffff });
  mat.customProgramCacheKey = () => 'vehicle-bike';
  mat.onBeforeCompile = (sh) => {
    // the instance colour's red is the hue code, not a tint
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <color_fragment>',
      `#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR )
  diffuseColor.rgb = vColor.r < 0.25 ? diffuseColor.rgb : vColor.r < 0.75 ? diffuseColor.gbr : diffuseColor.brg;
#endif`,
    );
  };
  return mat;
}

export function createBikes(group, { cap = 64, shadows = false } = {}) {
  const pools = BIKE_TYPES.map(() => null);
  let state = 'idle'; // idle | loading | done
  const hue = new THREE.Color();
  function want() {
    if (state !== 'idle' || !netProfile().models) return; // slow network: the plain bike stays, asked again later
    state = 'loading';
    Promise.allSettled(
      BIKE_TYPES.map(async (t, k) => {
        const { geometry, map } = await loadVehicle(t.name);
        const mesh = new THREE.InstancedMesh(geometry, bikeMaterial(map), cap);
        mesh.name = `bike-${t.name}`;
        mesh.frustumCulled = false; // culled per cyclist by people.js
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        mesh.count = 0;
        mesh.visible = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.setColorAt(0, hue.setRGB(0, 0, 0));
        mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
        group.add(mesh);
        pools[k] = { mesh, n: 0 };
      }),
    ).then((rs) => {
      state = 'done';
      for (const r of rs) if (r.status === 'rejected') console.warn('[braga] bikes:', r.reason);
    });
  }
  // cyclist i always rides the same bike
  const frac = (i) => ((i * 2654435761) >>> 0) / 4294967296;
  function typeOf(i) {
    let r = frac(i);
    let k = 0;
    for (; k < BIKE_TYPES.length - 1; k++) {
      if (r < BIKE_TYPES[k].share) break;
      r -= BIKE_TYPES[k].share;
    }
    // a type whose file failed: the first one that loaded
    return pools[k] ? k : pools.findIndex(Boolean);
  }
  return {
    want,
    get ready() {
      return state === 'done' && pools.some(Boolean);
    },
    begin() {
      for (const p of pools) if (p) p.n = 0;
    },
    // at (x, y, z), front along (hx, hz), scale sc. Returns the rider's lift
    // (metres); -1: no bike drawn (not ready, or the cap is reached)
    add(i, x, y, z, hx, hz, sc) {
      if (state !== 'done') return -1;
      const k = typeOf(i);
      const p = pools[k];
      if (!p || p.n >= cap) return -1;
      const e = p.mesh.instanceMatrix.array;
      const o = p.n * 16;
      e[o] = hz * sc;
      e[o + 1] = 0;
      e[o + 2] = -hx * sc;
      e[o + 3] = 0;
      e[o + 4] = 0;
      e[o + 5] = sc;
      e[o + 6] = 0;
      e[o + 7] = 0;
      e[o + 8] = hx * sc;
      e[o + 9] = 0;
      e[o + 10] = hz * sc;
      e[o + 11] = 0;
      e[o + 12] = x - hx * SADDLE_BACK * S * sc;
      e[o + 13] = y;
      e[o + 14] = z - hz * SADDLE_BACK * S * sc;
      e[o + 15] = 1;
      p.mesh.instanceColor.array[p.n * 3] = ((i >>> 3) % BIKE_TYPES[k].hues) * 0.5;
      p.n++;
      return BIKE_TYPES[k].lift;
    },
    end(camDist) {
      for (const p of pools) {
        if (!p) continue;
        p.mesh.count = p.n;
        p.mesh.visible = p.n > 0;
        if (!p.n) continue;
        p.mesh.instanceMatrix.clearUpdateRanges();
        p.mesh.instanceMatrix.addUpdateRange(0, p.n * 16);
        p.mesh.instanceMatrix.needsUpdate = true;
        p.mesh.instanceColor.clearUpdateRanges();
        p.mesh.instanceColor.addUpdateRange(0, p.n * 3);
        p.mesh.instanceColor.needsUpdate = true;
        p.mesh.castShadow = shadows && camDist < 160;
      }
    },
    hide() {
      for (const p of pools) if (p) p.mesh.visible = false;
    },
    get shown() {
      return pools.reduce((s, p) => s + (p ? p.n : 0), 0);
    },
    get state() {
      return state;
    },
  };
}
