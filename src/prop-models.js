import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { farGeometry, loadFarWords } from './prop-far.js';
import { bakedGeometry, turnHeadToFront, standOnGround, backTopY, squareToAxes, fitFootprint } from './prop-models-core.js';

const loader = new GLTFLoader();
const cache = new Map();

function firstMaterial(root) {
  let found = null;
  root.traverse((o) => { if (!found && o.isMesh) found = o.material; });
  return found;
}

export function loadPropModel(url, { heightM, widthM, depthM, quarterTurns = 0, withFar = false }) {
  const key = `${url}@${heightM}@${widthM}@${depthM}@${quarterTurns}@${withFar}`;
  if (!cache.has(key)) {
    const farWords = withFar && loadFarWords(url).catch((e) => { console.warn('[braga] a far model is off', e); return null; });
    cache.set(key, Promise.all([loader.loadAsync(url), farWords]).then(([gltf, words]) => {
      const baked = bakedGeometry(gltf.scene);
      const geometry = widthM ? fitFootprint(squareToAxes(baked, quarterTurns), widthM, depthM) : standOnGround(turnHeadToFront(baked), heightM);
      const source = firstMaterial(gltf.scene);
      const material = new THREE.MeshStandardMaterial({ map: source?.map ?? null, color: source?.color ?? 0xffffff, roughness: 0.7, metalness: 0 });
      return { geometry, far: words ? farGeometry(geometry, words) : null, material, heightM: geometry.boundingBox.max.y, backY: backTopY(geometry) };
    }));
  }
  return cache.get(key);
}
