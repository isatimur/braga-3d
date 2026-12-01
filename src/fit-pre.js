// Precomputed landmark fits (docs/specs/mobile-app-v1.md, Part 2).
//
// fitLandmark() builds the model, places it and measures it. Building the
// model is most of the boot's CPU time on a phone (3.4 s of 3.7 s at 4x), but
// everything the boot needs *before* the models exist (the pad under each
// landmark, the box the label and the pin stand on, the plan that masks the
// houses) depends only on the data and the builders. scripts/precompute-fits.mjs
// runs the fits at build time and writes data/landmark-fits.json: packFit()
// of every landmark, plus a hash of the inputs (scripts/fits-hash.mjs).
//
// At run time liteFit() rebuilds a fit-shaped object from one entry: the same
// numbers, the site (frame, footprint, pad level) from fitSite(), and an
// empty stand-in for the geometry. The real model comes later, through
// fitModel(), landmark by landmark. A file whose hash differs from the build's
// (`__FITS_V__`) is ignored and the boot fits everything, as before.
import * as THREE from 'three';
import { fitSite, padLevelOf } from './fit.js';

const arr3 = (v) => [v.x, v.y, v.z];
const boxA = (b) => [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z];
const boxOf = (a) => new THREE.Box3(new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(a[3], a[4], a[5]));

// The numbers of a full fit, as plain JSON (what the file holds).
export function packFit(fit) {
  const markers = fit.markers || [];
  const packed = {
    id: fit.id,
    heightSource: fit.heightSource,
    fallback: !!fit.fallback,
    legacy: !!fit.legacy,
    modelType: fit.geometry?.userData?.type ?? null,
    fountains: markers.filter((m) => m.name === 'fountain').length,
    pivot: arr3(fit.pivot),
    yaw: fit.yaw,
    sx: fit.sx,
    sy: fit.sy,
    sz: fit.sz,
    uniform: fit.uniform,
    mismatch: fit.mismatch,
    target: fit.target,
    base: fit.base,
    baseM: fit.baseM,
    rise: fit.rise,
    box: boxA(fit.box),
    frameBox: boxA(fit.frameBox),
    plan: fit.plan,
    padPlan: fit.padPlan,
    draped: fit.draped,
    sizeM: fit.sizeM,
    extentM: fit.extentM,
    mainM: fit.mainM,
    deviation: fit.deviation,
    worst: fit.worst,
    frontDeg: fit.frontDeg,
    viewBearing: fit.viewBearing,
  };
  return JSON.parse(JSON.stringify(packed));
}

// A fit without a model: every number of the real one, the site, and a
// stand-in geometry (`lite: true`). fit.geometry is an empty buffer until
// the model is built.
export function liteFit(l, ctx, pre) {
  const site = fitSite(l, ctx);
  const fit = site.fit;
  const { pivot, box, frameBox, modelType, fountains, ...rest } = pre;
  Object.assign(fit, rest, { pivot: new THREE.Vector3(...pivot), box: boxOf(box), frameBox: boxOf(frameBox) });
  fit.frame = site.frame;
  fit.footprint = site.footprint;
  fit.padLevel = padLevelOf(site);
  fit.fountains = fountains;
  // empty, but with a position attribute: code that counts the scene's
  // triangles reads it. Nothing is drawn, nothing is walked on.
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0);
  geometry.boundingBox = new THREE.Box3(new THREE.Vector3(), new THREE.Vector3());
  geometry.userData.type = modelType;
  Object.assign(fit, { geometry, glass: null, pieces: [], markers: [], lite: true });
  return fit;
}

// The file's entries by landmark id, or null when it does not match this build.
export function usablePre(file, hash) {
  if (!file || typeof file !== 'object' || !hash || file.hash !== hash || !file.fits) return null;
  return file.fits;
}
