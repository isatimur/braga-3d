import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { bakedGeometry, turnHeadToFront, standOnGround, backTopY, squareToAxes, fitFootprint } from './prop-models-core.js';

const loader = new GLTFLoader();
const cache = new Map();

function firstMaterial(root) {
  let found = null;
  root.traverse((o) => { if (!found && o.isMesh) found = o.material; });
  return found;
}

export function loadPropModel(url, { heightM, widthM, depthM, quarterTurns = 0 }) {
  const key = `${url}@${heightM}@${widthM}@${depthM}@${quarterTurns}`;
  if (!cache.has(key)) {
    cache.set(key, loader.loadAsync(url).then((gltf) => {
      const baked = bakedGeometry(gltf.scene);
      const geometry = widthM ? fitFootprint(squareToAxes(baked, quarterTurns), widthM, depthM) : standOnGround(turnHeadToFront(baked), heightM);
      const source = firstMaterial(gltf.scene);
      const material = new THREE.MeshStandardMaterial({ map: source?.map ?? null, color: source?.color ?? 0xffffff, roughness: 0.7, metalness: 0 });
      return { geometry, material, heightM: geometry.boundingBox.max.y, backY: backTopY(geometry) };
    }));
  }
  return cache.get(key);
}
