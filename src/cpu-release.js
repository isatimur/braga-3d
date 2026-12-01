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

// one pass: the quantised copy, or null when a value falls outside lo..hi
// (the attribute then keeps its Float32 form)
const quant = (a, k, lo, hi) => {
  const out = new (k === 127 ? Int8Array : Uint8Array)(a.length);
  for (let i = 0; i < a.length; i++) {
    const v = a[i];
    if (!(v >= lo && v <= hi)) return null;
    out[i] = Math.round(v * k);
  }
  return out;
};
const wholeInt16 = (a) => {
  const out = new Int16Array(a.length);
  for (let i = 0; i < a.length; i++) {
    const v = a[i];
    if (v !== Math.round(v) || v < -32768 || v > 32767) return null;
    out[i] = v;
  }
  return out;
};

export function compactGeometry(root) {
  eachGeometry(root, (g) => {
    if (g.isInstancedBufferGeometry || g.__compact) return;
    g.__compact = true;
    const at = g.attributes;
    const f32 = (a) => a && !a.isInterleavedBufferAttribute && !a.normalized && a.array instanceof Float32Array;
    const swap = (name, q, size, normalized) => q && g.setAttribute(name, new THREE.BufferAttribute(q, size, normalized));
    if (f32(at.normal)) swap('normal', quant(at.normal.array, 127, -1, 1), at.normal.itemSize, true);
    if (f32(at.color) && at.color.itemSize === 3) swap('color', quant(at.color.array, 255, 0, 1), 3, true);
    for (const name of ['aMat', 'aLid']) if (f32(at[name])) swap(name, wholeInt16(at[name].array), 1, false);
    if (f32(at.aEmit)) swap('aEmit', quant(at.aEmit.array, 255, 0, 1), 1, true);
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
