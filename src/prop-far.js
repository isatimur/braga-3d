import * as THREE from 'three';

const TURN_BACK = 0.9;
const eye = new THREE.Vector3();
const LENS_60 = 1 / Math.tan(Math.PI / 6);

export const farUrl = (url) => url.replace(/\.glb$/, '-far.bin');

export function farGeometry(geometry, words) {
  const vertices = geometry.attributes.position.count;
  const [madeFor, ...index] = words;
  if (madeFor !== vertices || !index.length || index.length % 3 || index.some((i) => i >= vertices)) return null;
  const far = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) far.setAttribute(name, attribute);
  far.setIndex(new THREE.BufferAttribute(new Uint16Array(index), 1));
  far.boundingBox = geometry.boundingBox;
  far.boundingSphere = geometry.boundingSphere;
  return far;
}

export async function loadFarWords(url) {
  const answer = await fetch(farUrl(url));
  if (!answer.ok) throw new Error(`${answer.status} ${farUrl(url)}`);
  const bytes = await answer.arrayBuffer();
  if (bytes.byteLength % 2) throw new Error(`odd length ${farUrl(url)}`);
  return new Uint16Array(bytes);
}

export function looksFar(camera, centre, farAt, wasFar) {
  const zoom = camera.projectionMatrix.elements[5] / LENS_60;
  const distance = eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(centre) / zoom;
  return distance > farAt * (wasFar ? TURN_BACK : 1);
}

export function pickByDistance(mesh, { near, far }, camera, centre, farAt) {
  if (!far) return;
  mesh.geometry = looksFar(camera, centre, farAt, mesh.geometry === far) ? far : near;
}
