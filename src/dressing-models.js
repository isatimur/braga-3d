import * as THREE from 'three';
import { METRES_PER_UNIT } from './geo.js';
import { loadPropModel } from './prop-models.js';
import { drawInstancesInView } from './instances-in-view.js';

const S = 1 / METRES_PER_UNIT;
const MAX_PER_VARIANT = 24;

export const MODEL_KINDS = {
  rena: {
    variants: { white: 'assets/props/rena-white.glb', brown: 'assets/props/rena-brown.glb' },
    variantOf: (p) => (p.coat === 'brown' ? 'brown' : 'white'),
    fit: { heightM: 1.9 },
  },
  banca: {
    variants: { stall: 'assets/props/banca.glb' },
    fit: { widthM: 3.0 },
  },
  'casa-pai-natal': {
    variants: { house: 'assets/props/casa-pai-natal.glb' },
    fit: { widthM: 4.0, depthM: 3.2 },
  },
};

async function loadKind(kind, spec) {
  const entries = await Promise.all(Object.entries(spec.variants).map(async ([variant, url]) => [variant, await loadPropModel(url, spec.fit)]));
  return [kind, { spec, models: Object.fromEntries(entries) }];
}

export async function loadDressingModels(kinds = MODEL_KINDS) {
  const settled = await Promise.allSettled(Object.entries(kinds).map(([kind, spec]) => loadKind(kind, spec)));
  for (const r of settled) if (r.status === 'rejected') console.warn('[braga] a dressing model is off', r.reason);
  return Object.fromEntries(settled.filter((r) => r.status === 'fulfilled').map((r) => r.value));
}

export function createDressingModels({ scene, dressing, models }) {
  const group = new THREE.Group();
  group.name = 'dressing-models';
  scene.add(group);
  const meshes = {};
  const views = new Map();
  for (const [kind, { models: variants }] of Object.entries(models)) {
    meshes[kind] = {};
    for (const [variant, model] of Object.entries(variants)) {
      const m = new THREE.InstancedMesh(model.geometry, model.material, MAX_PER_VARIANT);
      m.count = 0;
      m.visible = false;
      m.castShadow = true;
      m.receiveShadow = true;
      m.name = `${kind}-${variant}`;
      group.add(m);
      views.set(m, drawInstancesInView(m));
      meshes[kind][variant] = m;
    }
  }
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const at = new THREE.Vector3();
  const size = new THREE.Vector3(S, S, S);
  let seen = null;
  let checkClock = 0;

  function place(props) {
    const fill = new Map();
    for (const p of props) {
      const kind = models[p.kind];
      if (!kind) continue;
      const variant = kind.spec.variantOf ? kind.spec.variantOf(p) : Object.keys(kind.models)[0];
      const mesh = meshes[p.kind][variant];
      if (!fill.has(mesh)) fill.set(mesh, []);
      const placed = fill.get(mesh);
      if (!mesh || placed.length >= MAX_PER_VARIANT) continue;
      q.setFromAxisAngle(up, p.ry ?? 0);
      at.set(p.x, p.y, p.z);
      placed.push(new THREE.Matrix4().compose(at, q, size));
    }
    for (const variants of Object.values(meshes)) {
      for (const m of Object.values(variants)) {
        const placed = fill.get(m) ?? [];
        m.visible = placed.length > 0;
        views.get(m).place(placed);
      }
    }
  }

  const all = () => Object.values(meshes).flatMap((v) => Object.values(v));
  return {
    kinds: Object.keys(models),
    update(dt) {
      checkClock -= dt;
      if (checkClock > 0) return;
      checkClock = 0.5;
      const dress = scene.getObjectByName('dressing');
      group.visible = !!dress?.visible;
      const props = dressing?.state?.props ?? [];
      if (props !== seen) {
        seen = props;
        place(props);
      }
    },
    cull(camera) {
      if (group.visible) for (const view of views.values()) view.cull(camera);
    },
    get state() {
      return { drawn: [...views.values()].reduce((n, view) => n + view.total, 0), visible: group.visible, kinds: Object.keys(models) };
    },
    dispose() {
      scene.remove(group);
      for (const m of all()) m.dispose();
    },
  };
}
