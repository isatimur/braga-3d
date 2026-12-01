// Phone geometry memory (docs/specs/mobile-app-v1.md, Stage 1).
//
// compactGeometry(root): smaller vertex formats. Normals go to Int8 (unit
// vectors, 1/127 steps), colours that sit in 0..1 to Uint8 (1/255 steps),
// whole-number ids (aMat, aLid) to Int16. Positions stay Float32: the walker
// reads them (walk.js buildSurface). A vertex of 48 bytes becomes about 32.
//
// releaseOnUpload(root): free the CPU copy of a buffer once three.js has
// uploaded it (iOS counts the JS-side typed arrays as well as the GPU ones).
// Use it only for geometry nothing reads or edits later: the walker's ground
// reads the roads, the ground and the landmark models, so those stay. A lost
// WebGL context cannot upload a freed buffer: main.js reloads the page then
// (`released()` tells it). The bounding sphere and box are made first.
import * as THREE from 'three';

let count = 0;
export const released = () => count;

// every geometry under root, also the ones a mesh keeps beside the drawn one
// (buildings: userData.full, userData.roofs)
function eachGeometry(root, fn) {
  const seen = new Set();
  const take = (g) => {
    if (g && !seen.has(g)) {
      seen.add(g);
      fn(g);
    }
  };
  root.traverse((o) => {
    take(o.geometry);
    take(o.userData?.full);
    take(o.userData?.roofs);
  });
}

const within = (a, lo, hi) => {
  for (let i = 0; i < a.length; i++) if (!(a[i] >= lo && a[i] <= hi)) return false;
  return true;
};
const whole = (a) => {
  for (let i = 0; i < a.length; i++) if (a[i] !== Math.round(a[i]) || a[i] < -32768 || a[i] > 32767) return false;
  return true;
};
const quant = (a, k) => {
  const out = new (k === 127 ? Int8Array : Uint8Array)(a.length);
  for (let i = 0; i < a.length; i++) out[i] = Math.round(a[i] * k);
  return out;
};

export function compactGeometry(root) {
  eachGeometry(root, (g) => {
    if (g.isInstancedBufferGeometry || g.__compact) return;
    g.__compact = true;
    const at = g.attributes;
    const f32 = (a) => a && !a.isInterleavedBufferAttribute && !a.normalized && a.array instanceof Float32Array;
    if (f32(at.normal) && within(at.normal.array, -1, 1)) {
      g.setAttribute('normal', new THREE.BufferAttribute(quant(at.normal.array, 127), at.normal.itemSize, true));
    }
    if (f32(at.color) && at.color.itemSize === 3 && within(at.color.array, 0, 1)) {
      g.setAttribute('color', new THREE.BufferAttribute(quant(at.color.array, 255), 3, true));
    }
    for (const name of ['aMat', 'aLid']) {
      if (f32(at[name]) && whole(at[name].array)) g.setAttribute(name, new THREE.BufferAttribute(Int16Array.from(at[name].array), 1));
    }
    if (f32(at.aEmit) && within(at.aEmit.array, 0, 1)) g.setAttribute('aEmit', new THREE.BufferAttribute(quant(at.aEmit.array, 255), 1, true));
  });
}

function hook(attr) {
  if (!attr) return;
  const buf = attr.isInterleavedBufferAttribute ? attr.data : attr;
  if (buf.__release) return;
  buf.__release = true;
  const prev = buf.onUploadCallback;
  buf.onUpload(function () {
    prev?.call(this);
    if (this.array) {
      this.array = null;
      count++;
    }
  });
}

export function releaseOnUpload(root) {
  eachGeometry(root, (g) => {
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (!g.boundingBox) g.computeBoundingBox();
    for (const a of Object.values(g.attributes)) hook(a);
    hook(g.index);
  });
}
